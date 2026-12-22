import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { ChatPanel, VENDOR_STORAGE_KEY, readStoredVendor, vendorTabForKey, writeStoredVendor } from '../src/chat-panel.js'
import { ChatEntryPanelIcon, ChatEntrySettingsIcon } from '../src/icons.js'
import { ChatEntrySettingsSection } from '../src/settings-section.js'
import type { ChatEntryBridge, ChatEntryViewState } from '../src/bridge.js'

function viewState(overrides: Partial<ChatEntryViewState> = {}): ChatEntryViewState {
  return {
    authorization: { status: 'authorized', accountId: 'chat-profile:abc', epoch: 'e1', error: null },
    authorizationGeneration: 1,
    connectionError: null,
    websiteLoading: false,
    websiteError: false,
    websiteSignedIn: false,
    websiteReloadRevision: 0,
    websiteSessionError: null,
    language: null,
    ...overrides,
  }
}

function stubBridge(state: ChatEntryViewState): ChatEntryBridge {
  return {
    getSnapshot: () => state,
    subscribe: () => () => {},
    refreshAuthorization: () => {},
    reloadWebsite: () => {},
    reportWebsiteState: () => {},
    reportWebsiteSessionError: () => {},
    loadWebsiteSession: async () => null,
    saveWebsiteSession: async () => true,
    clearWebsiteSession: async () => true,
    inspectWebsiteSession: async () => 'empty',
  }
}

function stubForm(status: 'loading' | 'ready' | 'unavailable') {
  return {
    getSnapshot: () => ({ status, value: {}, base: {}, user: {}, revision: 0, writable: true }),
    subscribe: () => () => {},
    mutate: async () => true,
    set: async () => true,
    unset: async () => true,
  }
}

test('ChatPanel renders the toolbar with title, status and refresh, and no open-in-new-window control', () => {
  const html = renderToString(createElement(ChatPanel, { bridge: stubBridge(viewState()) }))
  assert.match(html, /AI 聊天/)
  assert.match(html, /role="tablist"/)
  assert.match(html, /role="tab"/)
  assert.match(html, /data-vendor="deepseek"/)
  assert.match(html, /data-vendor="zhipu"/)
  assert.match(html, /data-vendor="qianwen"/)
  assert.match(html, /data-vendor="kimi"/)
  assert.match(html, /aria-selected="true"/)
  assert.match(html, /刷新/)
  assert.match(html, /aria-orientation="horizontal"/)
  assert.match(html, /tabindex="0"/)
  assert.match(html, /tabindex="-1"/)
  assert.match(html, /aria-controls="dsh-chat-entry-vendor-panel"/)
  assert.match(html, /id="dsh-chat-entry-vendor-panel"/)
  assert.match(html, /role="status"/)
  assert.match(html, /正在加载网页…/)
  assert.doesNotMatch(html, /正在加载 DeepSeek 官网…/)
  assert.doesNotMatch(html, /在新窗口打开/)
  assert.doesNotMatch(html, /New window/)
})

test('ChatPanel derives the ready status dot from a signed-in website', () => {
  const html = renderToString(createElement(ChatPanel, { bridge: stubBridge(viewState({ websiteSignedIn: true })) }))
  assert.match(html, /data-state="ready"/)
  assert.match(html, /就绪/)
})

test('vendor tab keyboard mapping wraps and supports Home/End', () => {
  assert.equal(vendorTabForKey('deepseek', 'ArrowRight'), 'zhipu')
  assert.equal(vendorTabForKey('deepseek', 'ArrowLeft'), 'kimi')
  assert.equal(vendorTabForKey('kimi', 'ArrowRight'), 'deepseek')
  assert.equal(vendorTabForKey('zhipu', 'Home'), 'deepseek')
  assert.equal(vendorTabForKey('zhipu', 'End'), 'kimi')
  assert.equal(vendorTabForKey('zhipu', 'Escape'), null)
  assert.equal(vendorTabForKey('zhipu', 'ArrowDown'), 'qianwen')
  assert.equal(vendorTabForKey('zhipu', 'ArrowUp'), 'deepseek')
})

test('remembered vendor storage validates ids and tolerates failing storage', () => {
  const entries = new Map<string, string>()
  const storage = {
    getItem(key: string) { return entries.get(key) ?? null },
    setItem(key: string, value: string) { entries.set(key, value) },
  }
  assert.equal(readStoredVendor(storage), null)
  writeStoredVendor(storage, 'kimi')
  assert.equal(entries.get(VENDOR_STORAGE_KEY), 'kimi')
  assert.equal(readStoredVendor(storage), 'kimi')
  entries.set(VENDOR_STORAGE_KEY, 'qwen-international')
  assert.equal(readStoredVendor(storage), null)
  const broken = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.equal(readStoredVendor(broken), null)
  assert.doesNotThrow(() => writeStoredVendor(broken, 'zhipu'))
  assert.equal(readStoredVendor(null), null)
})

test('ChatPanel localizes the AI Chat title and vendor tab labels for English hosts', () => {
  const html = renderToString(createElement(ChatPanel, { bridge: stubBridge(viewState({ language: 'en' })) }))
  assert.match(html, /AI Chat/)
  assert.match(html, /Zhipu Qingyan/)
  assert.match(html, /Qwen/)
  assert.match(html, /Kimi/)
})

test('ChatPanel shows no generic load failure before the website reports offline', () => {
  const html = renderToString(createElement(ChatPanel, { bridge: stubBridge(viewState({ language: 'en' })) }))
  assert.doesNotMatch(html, /The page failed to load/)
})

test('ChatPanel keeps the settings section label in the DeepSeek-specific locale', () => {
  const html = renderToString(createElement(ChatEntrySettingsSection, {
    bridge: stubBridge(viewState()), close: () => {}, form: stubForm('ready'),
  }))
  assert.match(html, /DeepSeek 聊天/)
})

test('ChatPanel derives the offline status dot from a website error', () => {
  const html = renderToString(createElement(ChatPanel, { bridge: stubBridge(viewState({ websiteError: true })) }))
  assert.match(html, /data-state="offline"/)
  assert.match(html, /离线/)
})

test('panel and settings icons render sized currentColor SVGs', () => {
  const panel = renderToString(createElement(ChatEntryPanelIcon, { size: 18, active: false }))
  assert.match(panel, /width="18"/)
  assert.match(panel, /stroke="currentColor"/)
  const settings = renderToString(createElement(ChatEntrySettingsIcon, { size: 16, active: true }))
  assert.match(settings, /width="16"/)
  assert.match(settings, /stroke="currentColor"/)
})

test('ChatEntrySettingsSection shows the sign-in memory row and clear button when settings are ready', () => {
  const html = renderToString(createElement(ChatEntrySettingsSection, {
    bridge: stubBridge(viewState()), close: () => {}, form: stubForm('ready'),
  }))
  assert.match(html, /官网登录记忆/)
  assert.match(html, /清除登录/)
  assert.match(html, /读取中…/)
})

test('ChatEntrySettingsSection reports unavailable settings without a clear button', () => {
  const html = renderToString(createElement(ChatEntrySettingsSection, {
    bridge: stubBridge(viewState()), close: () => {}, form: stubForm('unavailable'),
  }))
  assert.match(html, /设置不可用/)
  assert.doesNotMatch(html, /清除登录/)
})
