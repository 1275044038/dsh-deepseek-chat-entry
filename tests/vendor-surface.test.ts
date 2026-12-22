import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import type { ChatEntryBridge, ChatEntryViewState } from '../src/bridge.js'
import { VendorWebsiteSurface, INITIAL_VENDOR_LOAD_STATE, reduceVendorLoadState } from '../src/vendor-surface.js'
import { getVendor } from '../src/vendors.js'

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

test('generic vendor surface renders the loading status in SSR before a reservation exists', () => {
  const html = renderToString(createElement(VendorWebsiteSurface, { bridge: stubBridge(viewState()), vendor: getVendor('kimi') }))
  assert.match(html, /role="status"/)
  assert.match(html, /正在加载网页…/)
  assert.doesNotMatch(html, /DeepSeek 官网/)
  assert.doesNotMatch(html, /<webview/)
})

test('generic vendor surface translates loading status for English hosts', () => {
  const html = renderToString(createElement(VendorWebsiteSurface, { bridge: stubBridge(viewState({ language: 'en' })), vendor: getVendor('qianwen') }))
  assert.match(html, /Loading the website…/)
})

test('generic vendor surface source does not touch DeepSeek-only bridge or content APIs', () => {
  const source = readFileSync(path.join(process.cwd(), 'src', 'vendor-surface.tsx'), 'utf8')
  for (const forbidden of [
    'executeJavaScript',
    'reportWebsiteState',
    'reportWebsiteSessionError',
    'loadWebsiteSession',
    'saveWebsiteSession',
    'clearWebsiteSession',
    'inspectWebsiteSession',
    'onOpenRequested',
    'websiteSessionRestoreScript',
    'websiteSessionCaptureScript',
  ]) {
    assert.equal(source.includes(forbidden), false, 'forbidden API: ' + forbidden)
  }
})

test('generic vendor surface does not show a load failure when authorization is unavailable', () => {
  const state = viewState({ authorization: { status: 'unavailable', accountId: null, epoch: 'e1', error: null } })
  const html = renderToString(createElement(VendorWebsiteSurface, { bridge: stubBridge(state), vendor: getVendor('kimi') }))
  assert.match(html, /未连接 DSH 服务。/)
  assert.doesNotMatch(html, /网页加载失败/)
  const english = viewState({ language: 'en', authorization: { status: 'unavailable', accountId: null, epoch: 'e1', error: null } })
  assert.match(renderToString(createElement(VendorWebsiteSurface, { bridge: stubBridge(english), vendor: getVendor('kimi') })), /Not connected to the DSH service\./)
})

test('vendor load reducer keeps a failure sticky through did-stop-loading until a new navigation starts', () => {
  let state = reduceVendorLoadState(INITIAL_VENDOR_LOAD_STATE, { type: 'start-loading' })
  assert.equal(state.status, 'loading')
  state = reduceVendorLoadState(state, { type: 'fail', mainFrame: true, errorCode: -106 })
  assert.deepEqual(state, { status: 'offline', failed: true })
  const afterStop = reduceVendorLoadState(state, { type: 'stop-loading', httpUrl: true })
  assert.deepEqual(afterStop, { status: 'offline', failed: true })
  state = reduceVendorLoadState(afterStop, { type: 'restart' })
  assert.deepEqual(state, { status: 'loading', failed: false })
  state = reduceVendorLoadState(state, { type: 'start-loading' })
  state = reduceVendorLoadState(state, { type: 'stop-loading', httpUrl: true })
  assert.deepEqual(state, { status: 'ready', failed: false })
  // Sub-frame failures and ERR_ABORTED (-3) are not real load failures.
  assert.equal(reduceVendorLoadState(state, { type: 'fail', mainFrame: false, errorCode: -106 }).status, 'ready')
  assert.equal(reduceVendorLoadState(state, { type: 'fail', mainFrame: true, errorCode: -3 }).status, 'ready')
  assert.equal(reduceVendorLoadState(state, { type: 'load-rejected', aborted: true }).status, 'ready')
  assert.deepEqual(reduceVendorLoadState(state, { type: 'load-rejected', aborted: false }), { status: 'offline', failed: true })
  assert.deepEqual(reduceVendorLoadState(INITIAL_VENDOR_LOAD_STATE, { type: 'render-gone' }), { status: 'offline', failed: true })
})

test('vendor registry never registers the international Qwen site', () => {
  const source = readFileSync(path.join(process.cwd(), 'src', 'vendors.ts'), 'utf8')
  assert.equal(source.includes('chat.qwen.ai'), false)
  assert.equal(source.includes('qwen.ai'), false)
})
