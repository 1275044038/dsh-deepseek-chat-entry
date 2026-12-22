# dsh-deepseek-chat-entry

在 DSH 桌面版左侧导航添加「AI 聊天」入口：主内容区嵌入真实国内 AI 聊天官网，
保留 DSH 原生会话列表、右栏与输入框。

## 功能
- 左侧导航行 + 主面板工具条（标题 / 厂商切换标签 / 状态点：加载中、就绪、未登录、离线 / 刷新）。
- 首页标签可在四个官网间切换并记住上次选择：DeepSeek（https://chat.deepseek.com/）、
  智谱清言（https://chatglm.cn/）、千问国内版（https://www.qianwen.com/，**不支持国际版 chat.qwen.ai**）、Kimi（https://www.kimi.com/）。
  每次只挂载一个网页，切换标签会释放旧网页的 guest。
- DeepSeek 官网登录记忆：只保存官网授权的三个固定 key（userToken、__appKit_userInfo、deepseek-device-id:chat），
  经 DSH 官方 credentials 按 profile 加密保存；重启 DSH 自动恢复登录。
- 设置页「DeepSeek 聊天」：显示登录记忆状态，一键清除登录。
- 离开入口即释放网页 guest（不占用主窗 F12）；网页分区存储保留，回来免重复登录。
- **@ 引用官网对话**：在 DSH 输入框打 `@` → 「DeepSeek 对话」分组列出你的官网会话标题（可按关键词过滤）；
  选中插入一个会话 chip，发送时自动用**当前会话模型**把该对话压缩成摘要并注入模型上下文，让 DSH agent 带着官网讨论的结论执行任务。

## @ 引用官网对话
1. 先在「DeepSeek 聊天」面板登录官网（捕获授权 token）。
2. 在 DSH 输入框输入 `@`，选择「DeepSeek 对话」分组里的一条会话。
3. 写上你的任务并发送：宿主用已捕获的 token 调官网 API 读取**你选中的那一条**对话正文，
   用当前会话模型生成摘要（保留关键事实/决定/代码/待办，使用原语言），仅把摘要文本注入上下文。
4. 未登录或 token 过期时会优雅报错并阻止发送，提示打开聊天面板刷新登录。
5. 此能力仅支持 DeepSeek 标签；智谱清言、千问、Kimi 暂不支持 @ 引用官网对话。

## 安装
在 DSH 桌面版（0.3.0 线）的插件管理里填入下面任意一种 spec（任选其一）：

| 方式 | 填入内容 |
| --- | --- |
| npm 包 | `dsh-deepseek-chat-entry` |
| Release 压缩包（直链） | `https://github.com/1275044038/dsh-deepseek-chat-entry/releases/download/v0.2.0/dsh-deepseek-chat-entry-0.2.0.tgz` |
| 本地压缩包 | 该 `.tgz` 的**绝对路径**（如 `D:\dsh-deepseek-chat-entry-0.2.0.tgz`） |
| Git 仓库 | `https://github.com/1275044038/dsh-deepseek-chat-entry` |

本地路径会被插件管理器拒绝，除非是绝对路径（相对路径报 `a local path must be absolute`）；
URL 必须以 git 仓库或 `.tgz`/`.tar.gz` 结尾（否则报 `a URL must point at a git repository or a tarball`）。
Git 安装方式需要本机能构建（会跑 `pnpm install` / 构建脚本），Release 压缩包已含预构建产物，开箱即用。

## 限制
- 仅 DSH 桌面版可用；纯 Web 环境不显示入口（运行时门控，官方无安装期拒绝机制）。
- 当前仅支持 DeepSeek、智谱清言、千问（国内版）、Kimi 四家网页的嵌入与切换；不再支持其他厂商或国际版入口。
- 官网原样呈现，不隐藏官网侧栏/顶部；面板最小宽度 1024px。
- **仅 DeepSeek 支持官网登录记忆与 @ 引用**；其他三家没有 cross-restart 登录记忆，重启 DSH 后需要重新登录官网，且没有 @ 引用能力。
- 网页内 window.open 被壳拒绝，本插件不处理外链（不会跳转系统浏览器）；下载与敏感权限被壳禁止。

## 隐私
- 嵌入面板本身不读聊天正文、Cookie、密码或应用私有状态；不注入 preload/IPC；不覆盖网页全局 API。
- 通用网页（智谱清言、千问、Kimi）只加载官网页面，不调用 DeepSeek 专用桥接接口，也不执行页面脚本读取内容。
- 登录记忆只保存官网授权的三个固定 key，经 DSH 官方 credentials 按 profile 加密保存。
- **@ 引用功能**只读取你**主动选中的那一条**官网对话正文用于生成摘要，不读取其它会话；
  注入模型上下文的只有摘要文本。官网 token 仅对宿主可见，**绝不暴露给模型**，也不读 Cookie/密码。

---

# English

Adds an "AI Chat" row to the DSH Desktop sidebar. The main area embeds real Chinese AI chat
websites while keeping the native DSH session list, right bar and composer.

- Tabs switch between four official Chinese websites and remember the last choice: DeepSeek
  (https://chat.deepseek.com/), Zhipu Qingyan (https://chatglm.cn/), Qwen China
  (https://www.qianwen.com/, the international chat.qwen.ai site is **not supported**), and Kimi
  (https://www.kimi.com/). Only one website guest is mounted at a time.
- DeepSeek sign-in memory stores only the three fixed website authorization keys via official DSH credentials,
  scoped per profile; sign-in is restored automatically after a DSH restart.
- Settings section shows sign-in memory status and provides "Clear sign-in".
- Leaving the panel releases the webview guest immediately (no F12 capture); partition storage persists.
- **@-reference official conversations**: type `@` in the DSH composer to list your website conversation
  titles (filterable); picking one inserts a session chip. On send, the Host reads **only that selected**
  conversation via the website API, summarizes it with the **current session model**, and injects just the
  summary text into the model context. Missing/expired sign-in fails gracefully and blocks the send.
- `@` references work only in the DeepSeek tab; Zhipu Qingyan, Qwen and Kimi are not supported yet.
- Desktop only: the entry is hidden in pure Web environments (runtime gate).
- The website is shown as-is (min width 1024px). window.open is denied by the shell; external links,
  downloads and sensitive permissions are not handled by this plugin.
- Phase 1 supports only these four websites; the international Qwen site is not included. Only
  DeepSeek has sign-in memory and `@` references. For the other three vendors you must sign in again
  after restarting DSH.
- The embedded panel never reads chat content, cookies, passwords, or private app state. The optional
  @-reference feature reads only the single conversation you explicitly select to produce a summary; the
  website token stays Host-side and is never exposed to the model.
- Generic vendor surfaces only load their official pages; they do not call DeepSeek-specific bridge
  methods and do not execute scripts to read page content.

Install from the DSH Desktop (0.3.0 line) plugin manager with any one of these specs:

| Form | Spec |
| --- | --- |
| npm package | `dsh-deepseek-chat-entry` |
| Release tarball URL | `https://github.com/1275044038/dsh-deepseek-chat-entry/releases/download/v0.2.0/dsh-deepseek-chat-entry-0.2.0.tgz` |
| Local tarball | the **absolute** path of that `.tgz` |
| Git repository | `https://github.com/1275044038/dsh-deepseek-chat-entry` |

A local path must be absolute, and a URL must point at a git repository or a tarball ending in
`.tgz`/`.tar.gz`. The git form builds on your machine; the release tarball ships prebuilt.

## License
MIT © 1275044038
