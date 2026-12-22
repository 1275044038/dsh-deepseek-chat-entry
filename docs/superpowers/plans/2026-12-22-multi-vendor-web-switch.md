# 多厂商 AI 网页切换 — 可行性与实现方案

日期：2026-12-22
状态：**调研完成，方案待确认（尚未改代码）**

## 结论

**可行。** 现有 DSH 桌面版的侧边栏浏览器桥接已经提供通用 webview 能力，插件不需要改 DSH 外壳就能在同一面板内嵌入并切换多个厂商的官网。

建议第一阶段（Phase 1）只做 **网页嵌入 + 厂商切换**：面板顶部放厂商 tab（DeepSeek / 智谱清言 / 千问 / Kimi），DeepSeek 保留现有全部能力，其他三家只加载官网网页、刷新、显示加载/失败状态。

必须提前接受的三个限制：

1. 非 DeepSeek 厂商的登录状态只在当前 DSH 进程内保留；**重启 DSH 后需要重新登录**（DeepSeek 的登录记忆功能不变）。
2. DSH 外壳拒绝 `window.open`，依赖弹窗的登录方式（如部分微信扫码/第三方授权）可能无法完成；需要逐家实机冒烟验证。
3. 第一阶段非 DeepSeek 厂商**不支持 @ 引用官网对话**；该能力绑定 DeepSeek 的内部 API 与 token，需要逐家单独评估，另立项。

---

## 1. 调研证据

### 1.1 DSH 外壳能力（只读源码核验）

从当前安装包 `D:/DSH Desktop/resources/app.asar` 解包核对，关键在 `lib/main.js`：

| 能力 | 结论 | 位置 |
| --- | --- | --- |
| 每个 workspace 的 partition | 进程内缓存，`partition = \`dsh-sidebar-browser-${randomUUID()}\``，`session.fromPartition(partition)`；无 `persist:` 前缀，属于内存 session | `main.js:24362-24383` |
| 切换/释放后的登录状态 | `release` 只关闭 guest、删除 lease，不删除 partitions map；同一进程重新 `acquire` 同一 workspace 仍拿到同一 partition → 切 tab 回来登录还在；重启进程丢失 | `main.js:24396-24416` |
| 多 lease | 允许同一 workspace 多 lease 并发，单个 lease 只能 attach 一次 | `main.js:24362-24424` |
| webview 安全属性 | 强制 `nodeIntegration=false`、`contextIsolation=true`、`sandbox=true`、`webSecurity=true`、`webviewTag=false`；src 必须是以 `about:blank#<lease>` 开头、partition 必须匹配 | `main.js:24424-24449` |
| 弹窗/外链 | `setWindowOpenHandler` 一律 `{action:'deny'}`，并向 owner 发 `browserOpenRequested`；插件不订阅 `onOpenRequested` 就无法打开任何弹窗 | `main.js:24468-24478`；现有插件 `src/web-surface.tsx:282-284` |
| 导航 | 主 frame 的 http/https 导航允许（排除 app host），同一 webview 内跳转正常 | `main.js:24479-24491` |
| 权限与下载 | 全部 permission、下载、display media 都被拒绝；会话级拦截只允许无凭据的 http/https/ws/wss 请求 | `main.js:24504-24537` |
| UA | 没有改写，使用 Electron 默认 UA；厂商是否拦截尚未实测 | `main.js` 配置处 |

**结论：** 现有 API 足以实现多厂商网页嵌入与切换，不需要 fork 或修改 DSH。

### 1.2 现有插件结构（0.1.1，HEAD 4c4ec8e）

仓库：`D:/desktop dsh/dsh-deepseek-chat-entry`。

- `src/web-surface.tsx:12-13` 硬编码 DeepSeek 官网 URL/origin；`:23-32` 内部 `getDesktopBrowserBridge()`；`:36-38` `websiteWorkspaceKey(accountId) = 'dsh-deepseek-chat-entry:' + accountId`；`:40-54` `websiteGuestAttributes(reservation)` 生成 webview 属性。
- `WebsiteSurface`（`web-surface.tsx:62` 起）负责 acquire/release、DeepSeek 三键登录记忆恢复、状态上报；仅在 `authorization.status === 'authorized' && accountId !== null` 时 acquire；unmount 立刻 release（`:95-107`，避免 webview 抢占 F12）。
- `src/chat-panel.tsx` 41 行：工具栏标题 `DeepSeek 聊天`、状态点、刷新按钮，下方直接渲染 `<WebsiteSurface bridge={bridge} />`。
- `src/client.ts:354` 侧栏名、`:356` 主面板 key（`CHAT_PANEL`）、`:362` 设置区 section 名都使用 `DeepSeek 聊天`；`:341-347` 注册 DeepSeek 专用 @ 引用源 `createChatReferenceSource`。
- `src/identity.ts`：`CHAT_PANEL='dsh-deepseek-chat-entry.chat'`、`HOST_ENTRY_ID='deepseek-chat-entry'`、`REMOTE_SERVICE_KEY='dshDeepseekChatEntry'`。
- DeepSeek 专属模块：`website-api.ts`、`website-summary.ts`、`chat-reference.ts`、`website-session*.ts`、Host 端 `server.ts`/`protocol.ts` 的会话 API。新厂商不得复用这些模块，也不得读取其 cookie/localStorage 或写入其 vault。
- `src/i18n.ts` + `locale/zh-CN.json`、`locale/en.json`：所有界面文案通过 `translate(language, key)`；`meta.title` 目前是 `DeepSeek 聊天` / `DeepSeek Chat`。
- `src/styles.ts`：所有样式以静态 CSS 字符串注入，没有 Tailwind/构建时 CSS 流程。
- 测试：`scripts/test.mjs` 自动发现 `tests/*.test.ts`，esbuild 打包后 `node --test` 运行；注意它对 `src/client.ts` 的导入 `./chat-panel.js`、`./icons.js`、`./settings-section.js` 做了测试替身（stub）。

### 1.3 三个新厂商站点可达性（HTTP 探测，2026-12-22）

| 厂商 | 入口 | HTTP 探测结果 | 备注 |
| --- | --- | --- | --- |
| DeepSeek | `https://chat.deepseek.com/` | 200；CSP `frame-ancestors 'none'` | 现有 webview 已正常，作为既有基线 |
| 智谱清言 | `https://chatglm.cn/` | 200；title「AgentMore - 智谱清言 \| 多 Agent 云端协作平台」 | HTML 引 `wxLogin.js`，有微信登录/弹窗风险，需要冒烟 |
| 千问 | `https://www.qianwen.com/` | 200；title「千问-阿里 AI 助手」 | 旧入口 `https://tongyi.aliyun.com/qianwen/` 301 到 `http://www.qianwen.com/qianwen/`，不要用旧入口 |
| Kimi | `https://www.kimi.com/` | 200；title「Kimi AI 官网：K3.1 Pro 上线，编程与智能体任务全面升级」 | `https://kimi.moonshot.cn/` 302 到 `https://www.kimi.com/`，用新域名 |
| 千问国际版（可选） | `https://chat.qwen.ai/` | 200；title Qwen；`X-Frame-Options: SAMEORIGIN` | 顶层 webview 不受 frame 来源限制（与现有 DeepSeek 的 `frame-ancestors 'none'` 同理）；建议列为可选第五入口，不在默认列表 |

**探测边界（必须如实说明）：** 以上只是未登录状态的 HTTP 探测；`agent-browser` 尝试超时（120s），Python playwright 模块不存在。**尚未验证**：扫码/手机/微信/第三方登录能否在 DSH webview 内完成、Electron UA 是否被拦、真实发消息、消息接口是否需要弹窗或额外权限。

### 1.4 可行性判断

- 嵌入与切换：**高可信可行**（DSH 桥接机制 + 站点可访问）。
- 登录与完整聊天：**需实机冒烟确认**，主要风险是弹窗被拒、厂商对 Electron UA 的限制、权限被禁。
- 非 DeepSeek @ 引用/摘要：**不在本次可行性结论内**，属独立的大工程。

---

## 2. 推荐方案（Phase 1：多厂商网页嵌入/切换）

### 2.1 范围

**做：**

- 一个侧栏入口、一个主面板（`CHAT_PANEL` 不变）内的厂商 tab：**DeepSeek（默认）/ 智谱清言 / 千问 / Kimi**。
- 每个厂商使用自己独立的 workspace key / partition，互不串 cookie；同一进程切换保留登录；重启后非 DeepSeek 重新登录。
- 非 DeepSeek 通用状态：加载中 / 就绪 / 离线（以及加载失败提示）；刷新按钮。
- DeepSeek tab 完全复用现有 `WebsiteSurface`、登录记忆和 @ 引用能力，不做行为改动。
- 展示名建议改为「AI 聊天」/「AI Chat」，但包名、`HOST_ENTRY_ID`、`REMOTE_SERVICE_KEY`、`CHAT_PANEL`、设置存储 key 保持不变，避免升级破坏旧数据和外部引用。

**不做（明确后置）：**

- 非 DeepSeek 的 `@` 官网对话引用/摘要；
- 非 DeepSeek 的登录记忆/安全恢复（需要 DSH 上游支持持久 partition，或逐家逆向会话存储，风险和成本高）；
- 打开弹窗/外链、下载、系统通知、权限申请；
- 修改 DSH 外壳；
- 默认加入 `chat.qwen.ai` 国际版（列为可选项）。

### 2.2 组件结构

```text
ChatPanel（src/chat-panel.tsx）
├─ 工具栏：标题（AI 聊天）+ 厂商 tabs + 状态点 + 刷新
│   └─ activeVendor: 'deepseek' | 'zhipu' | 'qianwen' | 'kimi'
├─ activeVendor === 'deepseek' → WebsiteSurface（现有实现，不动）
└─ 其他 vendor → VendorWebsiteSurface（新增）
        └─ <webview>（仅渲染一个，绑定当前 vendor）
```

### 2.3 新增 `src/vendors.ts`（静态 registry）

建议导出：

```ts
export type VendorId = 'deepseek' | 'zhipu' | 'qianwen' | 'kimi'

export interface VendorDefinition {
  readonly id: VendorId
  readonly labelKey: string
  readonly url: string
  readonly origin: string
}

export const DEFAULT_VENDOR_ID: VendorId = 'deepseek'
export const WEBSITE_VENDORS: readonly VendorDefinition[] = [
  { id: 'deepseek', labelKey: 'DeepSeek', url: 'https://chat.deepseek.com/', origin: 'https://chat.deepseek.com' },
  { id: 'zhipu', labelKey: '智谱清言', url: 'https://chatglm.cn/', origin: 'https://chatglm.cn' },
  { id: 'qianwen', labelKey: '千问', url: 'https://www.qianwen.com/', origin: 'https://www.qianwen.com' },
  { id: 'kimi', labelKey: 'Kimi', url: 'https://www.kimi.com/', origin: 'https://www.kimi.com' },
]
export function findVendor(id: string | null | undefined): VendorDefinition | undefined
export function getVendor(id: VendorId): VendorDefinition
export function vendorWorkspaceKey(vendorId: VendorId, accountId: string): string
```

**workspace key 规则（关键）：**

```ts
// DeepSeek 保持旧 key（向后兼容，登录记忆分区不变）
vendorWorkspaceKey('deepseek', accountId) === 'dsh-deepseek-chat-entry:' + accountId
// 其他厂商按厂商+profile 隔离
vendorWorkspaceKey('kimi', accountId) === 'dsh-deepseek-chat-entry:kimi:' + accountId
```

同时保留 `src/web-surface.tsx` 的 `websiteWorkspaceKey(accountId)` 导出，行为不变（可委托给 `vendorWorkspaceKey('deepseek', accountId)`，但导出名和返回值不能变，现有测试依赖它）。

### 2.4 新增通用页面组件 `src/vendor-surface.tsx`

复用现有能力：

- 将 `src/web-surface.tsx` 里的 `getDesktopBrowserBridge()` 导出（目前是模块私有），或抽到临时/新增的共享模块；`websiteGuestAttributes(reservation)` 已经导出，直接复用。
- 从 `bridge`（`ChatEntryBridge`）用 `useSyncExternalStore` 取 `authorization.accountId`、`authorization.status`、`authorizationGeneration`、`language`。

行为：

1. 仅当 `authorization.status === 'authorized' && accountId !== null` 时 `nativeBrowser.acquire(vendorWorkspaceKey(vendor.id, accountId))`；否则显示不可用/离线状态（与现有门控一致）。
2. 依赖变化或 unmount 时释放 lease；切换 tab 导致 unmount，当前 webview 立刻销毁；重新切回时新 acquire 会拿到进程内缓存的原 partition（登录仍在）。
3. 渲染 `<webview {...websiteGuestAttributes(reservation)} className="dsh-chat-entry-webview" />`；挂载后监听：
   - `dom-ready` 首次：`loadURL(vendor.url)`；
   - `did-start-loading` → loading；`did-stop-loading` → ready；
   - `did-fail-load`：仅主 frame 且 `errorCode !== -3`（ERR_ABORTED 忽略）→ error/offline；
   - `render-process-gone` → error，并递增 `recoveryRevision` 重新 acquire；
   - 监听用 `AbortController`，在 cleanup 中 abort；组件 unmount 时清空事件与 ref。
4. 刷新：收到 `reloadRevision` 变化时调用当前 guest 的 `reload()`；guest 还没有就重建。不要在通用组件中调用 `executeJavaScript`。
5. **安全边界：** 不调用 `executeJavaScript`；不读 cookies/localStorage；不调用 Host 会话 API；不写 vault；不订阅 `onOpenRequested`；不修改 `bridge.reportWebsiteState`（那是 DeepSeek 专用状态）。
6. 状态以本地 state 维护，通过可选 prop `onStatus(status: 'loading' | 'ready' | 'offline')` 回调给 ChatPanel 显示。不给 `ChatEntryViewState` 增加字段，不改 `bridge.ts`/`protocol.ts`/`server.ts`。

### 2.5 修改 `src/chat-panel.tsx`

- `activeVendor` 使用 state；初始值一律 `DEFAULT_VENDOR_ID`（`deepseek`），避免 SSR/水合不一致；mount 后 `useEffect` 读取 localStorage 并在有效时 `setActiveVendor`；变更时写回。key 建议 `dsh-deepseek-chat-entry:last-vendor`，全部读写包 `try/catch`，只存厂商 id，不存任何凭据。
- 工具栏：标题文案改为 `AI 聊天`（可选，见待确认点），新增 `role="tablist"` 的厂商 tab 按钮（`role="tab"`、`aria-selected`、`data-vendor`），点击切换 `activeVendor`；保留状态点与刷新按钮。
- 当 `activeVendor === 'deepseek'`：保留现有 `websiteStatus(state)` 与 `bridge.reloadWebsite()`；渲染现有 `<WebsiteSurface bridge={bridge} />`。
- 其他 vendor：状态由通用组件回调；刷新改为递增本地 `reloadRevision`；渲染 `<VendorWebsiteSurface key={vendor.id} bridge={bridge} vendor={vendor} reloadRevision={reloadRevision} onStatus={...} />`。
- 切换时先卸载旧组件（React 自动触发 release），再挂新组件；不要同时渲染多个 webview。
- 错误文案：DeepSeek 保留现有 `connectionError`/`websiteSessionError`；通用厂商加载失败使用已有键 `网页加载失败。请检查网络后点击刷新。` 或新键 `正在加载网页…`。

### 2.6 国际化、样式、文档与版本

- `locale/zh-CN.json` / `locale/en.json` 新增 UI keys：
  - `AI 聊天` → `AI Chat`
  - 厂商展示名：`DeepSeek` → `DeepSeek`；`智谱清言` → `Zhipu Qingyan`；`千问` → `Qwen`；`Kimi` → `Kimi`
  - `正在加载网页…` → `Loading the website…`
  - （如改 meta.title）`meta.title` = `AI 聊天` / `AI Chat`
  - `DeepSeek 官网聊天`、登录记忆、@ 引用等所有现有 DeepSeek 专属文案保持不变。
- `src/client.ts` 侧栏 `label` 改为 translate `AI 聊天`；`settings.section` 的标题**建议保持 `DeepSeek 聊天`**（该设置只管理 DeepSeek 登录记忆，避免误导），其描述已有 DeepSeek 说明。
- `src/styles.ts` 新增（仅样式，不改结构）：`.dsh-chat-entry-vendors`（横向 toolbar 行）、`.dsh-chat-entry-vendor`（tab 按钮）、`.dsh-chat-entry-vendor[aria-selected="true"]`（选中态）；保证窄侧栏可横向滚动或换行，不挤压现有状态/刷新按钮。
- `README.md` 增加多厂商说明、支持列表、限制（重启需重新登录、弹窗/下载不支持、@ 仅 DeepSeek）。
- `package.json`：description 更新；版本建议 `0.2.0`（minor）；package name、service key、entry id 不变。

### 2.7 生命周期流程（切换示例）

```text
当前 DeepSeek tab 已登录
  → 点击 Kimi tab
  → activeVendor = 'kimi'
  → ChatPanel 卸载 WebsiteSurface
     → cleanup: abort 事件、native.release(deepseek lease)
     → 主进程 partitions map 保留 deepseek 的 partition
  → 挂载 VendorWebsiteSurface(kimi)
     → acquire('dsh-deepseek-chat-entry:kimi:' + accountId)
     → 新 partition（若首次）→ dom-ready → loadURL('https://www.kimi.com/')
  → 用户登录 Kimi（若需要）
  → 点击直回 DeepSeek tab
     → 卸载 Kimi surface，release Kimi lease（partition 保留）
     → 重新 acquire DeepSeek workspace → 同一 partition → DeepSeek 登录仍在
```

---

## 3. 分步实施计划

### Task 1：厂商 registry 与 workspace key

**文件：** 新增 `src/vendors.ts`、`tests/vendors.test.ts`。

- 实现 §2.3 的导出；`WEBSITE_VENDORS` 顺序固定 DeepSeek 第一。
- 测试：4 个厂商、URLs、默认 DeepSeek、`vendorWorkspaceKey` 互相不同、DeepSeek 旧 key 精确等于 `dsh-deepseek-chat-entry:<accountId>`、未知 id 安全处理。

**验证：** `pnpm typecheck`、目标测试通过。

### Task 2：通用网页 surface

**文件：** `src/web-surface.tsx`（只导出 `getDesktopBrowserBridge` 或抽取共享 helper，DeepSeek 行为不变）、新增 `src/vendor-surface.tsx`、`tests/vendor-surface.test.ts`。

- 实现 §2.4 的 acquire/release、webview 属性、事件、加载状态、刷新与 recovery。
- SSR 测试（`react-dom/server` renderToString）：未连接 bridge 时渲染加载/占位文案，不访问 `window`；测试 `websiteGuestAttributes` 复用结果。
- 保留/更新现有 `web-surface` 测试对 DeepSeek key 与属性的断言。

**验证：** `pnpm typecheck`、`pnpm test`。

### Task 3：ChatPanel tabs 与状态

**文件：** `src/chat-panel.tsx`、`src/styles.ts`、`tests/chat-panel.test.ts`。

- 实现 §2.5 的 tabs、activeVendor/localStorage、通用状态/刷新；仅在非 DeepSeek 渲染通用 surface。
- 导出可测试的纯函数（例如 `readStoredVendor(storage)`）；初始 state 固定 deepseek，mount 后从 localStorage 恢复（避免 SSR 不一致）；更新现有 chat-panel SSR 测试（4 个 tab、默认选中 DeepSeek、标题文案按最终确认的命名）。
- 验证切换时 DOM 只有一个厂商页面（可用 renderToString / 单元测试辅助函数；真实 webview 由人工冒烟）。

**验证：** `pnpm typecheck`、`pnpm test`。

### Task 4：品牌文案、文档与版本

**文件：** `locale/zh-CN.json`、`locale/en.json`、`src/client.ts`（仅 label）、`README.md`、`package.json`。

- 按 §2.6 新增/更新文案；检查所有现有 DeepSeek 文案和 @ 引用行为不变。
- 更新 README、package description、版本 0.2.0。

### Task 5：自动化验证

在插件根执行：

```bash
pnpm typecheck
pnpm test
pnpm release:prepare
pnpm check:distribution
pnpm check:artifact
```

全部门禁通过，并检查 `lib/` 与源码一致（`release:prepare` 会构建并写 manifest）。

### Task 6：人工实机冒烟（必须做，不在自动化范围）

逐厂商执行并记录结果；任何需要弹窗才能完成的登录步骤单独标注为阻塞：

| 项 | DeepSeek | 智谱清言 | 千问 | Kimi |
| --- | --- | --- | --- | --- |
| 页面加载到登录/聊天首页（Electron UA 下） | 回归 | | | |
| 扫码/手机验证码等登录方式完成登录 | 回归 | | | |
| 发送一条消息并收到回复 | 回归 | | | |
| 切到其他 tab 再切回，进程内登录保持 | 必须 | 必须 | 必须 | 必须 |
| 重启 DSH：DeepSeek 登录记忆保持 | 必须 | — | — | — |
| 重启 DSH：非 DeepSeek 重新登录（预期行为） | — | 记录 | 记录 | 记录 |
| 刷新按钮有效 | 必须 | 必须 | 必须 | 必须 |
| 弹窗/外链被拦时不影响主页面 | — | 记录 | 记录 | 记录 |
| 原 DeepSeek @ 对话引用、摘要、设置登录记忆回归 | 必须 | — | — | — |
| 窄侧栏/宽屏下 tabs 不溢出、webview 正常 | 必须 | 必须 | 必须 | 必须 |

若某厂商登录必须依赖被 DSH 拒绝的弹窗/权限，则在 Phase 1 结论里明确列出并讨论替代方案（例如调整 DSH 上游策略，或放弃该厂商）。

---

## 4. 验收标准

- 默认 tab 为 DeepSeek，原功能（登录记忆、@ 引用、摘要、设置保存）零回归。
- 4 个 tab 可切换，每次只挂一个 webview；切换后主进程保留原 partition，进程内登录态可保持。
- 非 DeepSeek 不读取/写入任何 DeepSeek 专属状态、cookie、vault 或 Host API。
- 类型检查、单测、构建、分发/产物门禁全部通过；新增/更新测试覆盖 registry、tabs、workspace key 隔离和 SSR。
- 人工冒烟矩阵至少给出各厂商加载、登录、发消息的实测结果；不可用项如实记录。

## 5. 待用户确认

1. 默认厂商列表是否就按 **DeepSeek + 智谱清言 + 千问 + Kimi**？是否还要加 `https://chat.qwen.ai/` 国际版？
2. 侧栏/面板展示名是否改为 **AI 聊天 / AI Chat**（包名、服务 key、面板 id 不变）？
3. 是否接受 Phase 1 的三项限制：非 DeepSeek 重启需重新登录、不处理弹窗、@ 引用仅 DeepSeek？
4. 是否按 0.2.0 版本推进，确认后再开始实现？

## 6. 参考路径

- 插件：`D:/desktop dsh/dsh-deepseek-chat-entry`
- 现有面板：`src/chat-panel.tsx`；网页壳：`src/web-surface.tsx`；客户端注册：`src/client.ts`；样式：`src/styles.ts`；文案：`locale/zh-CN.json`、`locale/en.json`
- DSH 外壳取证：`D:/DSH Desktop/resources/app.asar` 内 `lib/main.js:24362-24537`
