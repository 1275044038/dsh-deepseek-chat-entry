import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { KeyboardEvent } from 'react'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type { ChatEntryBridge, ChatEntryViewState } from './bridge.js'
import { translate } from './i18n.js'
import { ensureChatEntryStyles } from './styles.js'
import { WebsiteSurface } from './web-surface.js'
import { VendorWebsiteSurface, type VendorWebsiteStatus } from './vendor-surface.js'
import { DEFAULT_VENDOR_ID, WEBSITE_VENDORS, findVendor, type VendorId } from './vendors.js'
import {
  getActiveVendor,
  hydrateActiveVendor,
  selectActiveVendor,
  subscribeActiveVendor,
} from './vendor-selection.js'

export { VENDOR_STORAGE_KEY, readStoredVendor, writeStoredVendor } from './vendor-selection.js'
export type { VendorStorage } from './vendor-selection.js'

interface PanelStatus {
  readonly kind: 'loading' | 'ready' | 'signed-out' | 'offline'
  readonly label: string
}

function websiteStatus(state: ChatEntryViewState): PanelStatus {
  if (state.websiteError || state.authorization.status === 'unavailable') {
    return { kind: 'offline', label: translate(state.language, '离线') }
  }
  if (state.websiteLoading) return { kind: 'loading', label: translate(state.language, '加载中') }
  if (state.websiteSignedIn) return { kind: 'ready', label: translate(state.language, '就绪') }
  return { kind: 'signed-out', label: translate(state.language, '未登录') }
}

function genericWebsiteStatus(state: ChatEntryViewState, vendorStatus: VendorWebsiteStatus): PanelStatus {
  if (state.authorization.status === 'unavailable' || state.authorization.status === 'unauthorized'
    || (state.authorization.status === 'authorized' && state.authorization.accountId === null)) {
    return { kind: 'offline', label: translate(state.language, '离线') }
  }
  if (state.authorization.status === 'pending') {
    return { kind: 'loading', label: translate(state.language, '加载中') }
  }
  if (vendorStatus === 'offline') return { kind: 'offline', label: translate(state.language, '离线') }
  if (vendorStatus === 'ready') return { kind: 'ready', label: translate(state.language, '就绪') }
  return { kind: 'loading', label: translate(state.language, '加载中') }
}

const serverVendorSnapshot = (): VendorId => DEFAULT_VENDOR_ID

/** Pure tab keyboard mapping: roving focus wraps in both directions. */
export function vendorTabForKey(current: VendorId, key: string): VendorId | null {
  const index = WEBSITE_VENDORS.findIndex(item => item.id === current)
  if (index < 0) return null
  const length = WEBSITE_VENDORS.length
  let next: typeof WEBSITE_VENDORS[number] | undefined
  if (key === 'ArrowRight' || key === 'ArrowDown') next = WEBSITE_VENDORS[(index + 1) % length]
  else if (key === 'ArrowLeft' || key === 'ArrowUp') next = WEBSITE_VENDORS[(index - 1 + length) % length]
  else if (key === 'Home') next = WEBSITE_VENDORS[0]
  else if (key === 'End') next = WEBSITE_VENDORS[length - 1]
  return next?.id ?? null
}

export function ChatPanel({ bridge }: PropsRuntime<'main'> & { readonly bridge: ChatEntryBridge }) {
  const state = useSyncExternalStore(bridge.subscribe, bridge.getSnapshot, bridge.getSnapshot)
  const activeVendor = useSyncExternalStore(subscribeActiveVendor, getActiveVendor, serverVendorSnapshot)
  const [hydrated, setHydrated] = useState(false)
  const [vendorStatus, setVendorStatus] = useState<VendorWebsiteStatus>('loading')
  const [reloadRevision, setReloadRevision] = useState(0)
  const tabRefs = useRef<Partial<Record<VendorId, HTMLButtonElement | null>>>({})

  useEffect(() => {
    ensureChatEntryStyles(document)
    hydrateActiveVendor()
    setHydrated(true)
  }, [])

  const vendor = findVendor(activeVendor) ?? findVendor(DEFAULT_VENDOR_ID)
  if (vendor === undefined) throw new Error('missing default website vendor')
  const isDeepSeek = vendor.id === DEFAULT_VENDOR_ID
  const status = isDeepSeek ? websiteStatus(state) : genericWebsiteStatus(state, vendorStatus)
  const deepSeekError = state.websiteSessionError !== null
    ? translate(state.language, state.websiteSessionError)
    : state.connectionError
  const genericError = state.connectionError ?? (
    state.authorization.status === 'authorized' && vendorStatus === 'offline'
      ? translate(state.language, '网页加载失败。请检查网络后点击刷新。')
      : null
  )
  const errorText = isDeepSeek ? deepSeekError : genericError
  const canRefresh = isDeepSeek || (state.authorization.status === 'authorized' && state.authorization.accountId !== null)

  const selectVendor = (id: VendorId) => {
    if (id === activeVendor) return
    selectActiveVendor(id)
    setVendorStatus('loading')
    setReloadRevision(0)
  }
  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentId: VendorId) => {
    const next = vendorTabForKey(currentId, event.key)
    if (next === null) return
    event.preventDefault()
    selectVendor(next)
    tabRefs.current[next]?.focus()
  }
  const refresh = () => {
    if (isDeepSeek) bridge.reloadWebsite()
    else setReloadRevision(value => value + 1)
  }

  return (
    <div className="dsh-chat-entry-panel">
      <div className="dsh-chat-entry-toolbar">
        <span className="dsh-chat-entry-title">{translate(state.language, 'AI 聊天')}</span>
        <div className="dsh-chat-entry-vendors" role="tablist" aria-orientation="horizontal" aria-label={translate(state.language, 'AI 聊天')}>
          {WEBSITE_VENDORS.map(item => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={'dsh-chat-entry-vendor-tab-' + item.id}
              className="dsh-chat-entry-vendor"
              data-vendor={item.id}
              aria-selected={item.id === activeVendor}
              aria-controls="dsh-chat-entry-vendor-panel"
              tabIndex={item.id === activeVendor ? 0 : -1}
              ref={element => { tabRefs.current[item.id] = element }}
              onClick={() => selectVendor(item.id)}
              onKeyDown={event => onTabKeyDown(event, item.id)}
            >
              {translate(state.language, item.labelKey)}
            </button>
          ))}
        </div>
        <span className="dsh-chat-entry-status" data-state={status.kind} role="status">
          <span className="dsh-chat-entry-dot" aria-hidden="true" />
          {status.label}
        </span>
        <button type="button" className="dsh-chat-entry-refresh" onClick={refresh} disabled={!canRefresh}>
          {translate(state.language, '刷新')}
        </button>
      </div>
      {errorText !== null && <p className="dsh-chat-entry-error" role="alert">{errorText}</p>}
      <div
        id="dsh-chat-entry-vendor-panel"
        className="dsh-chat-entry-vendor-panel"
        role="tabpanel"
        aria-labelledby={'dsh-chat-entry-vendor-tab-' + vendor.id}
      >
        {!hydrated
          ? <div className="dsh-chat-entry-web-status" role="status">{translate(state.language, '正在加载网页…')}</div>
          : isDeepSeek
            ? <WebsiteSurface bridge={bridge} />
            : <VendorWebsiteSurface
                key={vendor.id}
                bridge={bridge}
                vendor={vendor}
                reloadRevision={reloadRevision}
                onStatus={setVendorStatus}
              />}
      </div>
    </div>
  )
}
