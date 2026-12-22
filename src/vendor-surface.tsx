import { createElement, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { DesktopBrowserReservation } from '@deepseek-ai/dsh-client-ui-sidebar-browser/types'
import type { ChatEntryBridge } from './bridge.js'
import { translate } from './i18n.js'
import { getDesktopBrowserBridge, websiteGuestAttributes } from './web-surface.js'
import { vendorWorkspaceKey, type VendorDefinition } from './vendors.js'

export type VendorWebsiteStatus = 'loading' | 'ready' | 'offline'

export interface VendorLoadState {
  readonly status: VendorWebsiteStatus
  readonly failed: boolean
}

export type VendorLoadEvent =
  | { readonly type: 'restart' }
  | { readonly type: 'start-loading' }
  | { readonly type: 'stop-loading'; readonly httpUrl: boolean }
  | { readonly type: 'fail'; readonly mainFrame: boolean; readonly errorCode: number }
  | { readonly type: 'load-rejected'; readonly aborted: boolean }
  | { readonly type: 'render-gone' }

export const INITIAL_VENDOR_LOAD_STATE: VendorLoadState = { status: 'loading', failed: false }

/** Sticky failure state: did-stop-loading after did-fail-load cannot mask the error. */
export function reduceVendorLoadState(state: VendorLoadState, event: VendorLoadEvent): VendorLoadState {
  switch (event.type) {
    case 'restart':
    case 'start-loading':
      return { status: 'loading', failed: false }
    case 'stop-loading':
      return event.httpUrl && !state.failed ? { status: 'ready', failed: false } : state
    case 'fail':
      if (!event.mainFrame || event.errorCode === -3) return state
      return { status: 'offline', failed: true }
    case 'load-rejected':
      return event.aborted ? state : { status: 'offline', failed: true }
    case 'render-gone':
      return { status: 'offline', failed: true }
  }
}

interface VendorWebview extends HTMLElement {
  loadURL(url: string): Promise<void>
  getURL(): string
  reload(): void
}

interface GuestReservation {
  native: DesktopBrowserReservation
  generation: number
  workspace: string
}

export interface VendorWebsiteSurfaceProps {
  readonly bridge: ChatEntryBridge
  readonly vendor: VendorDefinition
  readonly reloadRevision?: number
  readonly onStatus?: (status: VendorWebsiteStatus) => void
}

export function VendorWebsiteSurface({ bridge, vendor, reloadRevision = 0, onStatus }: VendorWebsiteSurfaceProps) {
  const state = useSyncExternalStore(bridge.subscribe, bridge.getSnapshot, bridge.getSnapshot)
  const nativeBrowser = getDesktopBrowserBridge()
  const [reservation, setReservation] = useState<GuestReservation | null>(null)
  const [recoveryRevision, setRecoveryRevision] = useState(0)
  const [status, setStatus] = useState<VendorWebsiteStatus>('loading')
  const guest = useRef<VendorWebview | null>(null)
  const guestEvents = useRef<AbortController | null>(null)
  const reloadGuest = useRef<(() => void) | null>(null)
  const lastReload = useRef(reloadRevision)
  const onStatusRef = useRef(onStatus)

  const accountId = state.authorization.accountId
  const authorized = state.authorization.status === 'authorized' && accountId !== null

  useEffect(() => { onStatusRef.current = onStatus })
  useEffect(() => { onStatusRef.current?.(status) }, [status])

  useEffect(() => {
    let stopped = false
    let held: DesktopBrowserReservation | undefined
    setReservation(null)
    if (nativeBrowser === undefined) return
    if (!authorized || accountId === null) {
      setStatus(state.authorization.status === 'pending' ? 'loading' : 'offline')
      return
    }
    setStatus('loading')
    const generation = state.authorizationGeneration
    const workspace = vendorWorkspaceKey(vendor.id, accountId)
    const release = (value: DesktopBrowserReservation) => {
      void nativeBrowser.release(value.lease).catch(() => {
        console.warn('dsh-deepseek-chat-entry: vendor website guest release failed')
      })
    }
    void nativeBrowser.acquire(workspace).then(value => {
      if (stopped) { release(value); return }
      held = value
      setReservation({ native: value, generation, workspace })
    }).catch(() => {
      if (!stopped) setStatus('offline')
    })
    return () => {
      stopped = true
      guestEvents.current?.abort()
      guestEvents.current = null
      guest.current = null
      reloadGuest.current = null
      if (held !== undefined) release(held)
    }
  }, [nativeBrowser, authorized, accountId, state.authorization.status, state.authorizationGeneration, recoveryRevision, vendor.id])

  const attachGuest = useCallback((element: HTMLElement | null) => {
    guestEvents.current?.abort()
    guestEvents.current = null
    guest.current = null
    reloadGuest.current = null
    if (element === null || reservation === null || nativeBrowser === undefined) return
    const current = element as VendorWebview
    const events = new AbortController()
    guestEvents.current = events
    guest.current = current
    let bootstrapped = false
    let loadState = INITIAL_VENDOR_LOAD_STATE
    const update = (next: VendorWebsiteStatus) => { if (!events.signal.aborted) setStatus(next) }
    const apply = (event: VendorLoadEvent) => {
      const next = reduceVendorLoadState(loadState, event)
      if (next.status === loadState.status && next.failed === loadState.failed) return
      loadState = next
      update(next.status)
    }
    const navigate = (url: string) => {
      apply({ type: 'restart' })
      void current.loadURL(url).catch((error: unknown) => {
        if (events.signal.aborted) return
        const aborted = typeof error === 'object' && error !== null && 'code' in error
          && (error as { code?: unknown }).code === 'ERR_ABORTED'
        apply({ type: 'load-rejected', aborted })
      })
    }
    const reloadDocument = () => {
      if (events.signal.aborted) return
      apply({ type: 'restart' })
      let url = ''
      try { url = current.getURL() } catch {}
      if (url === '' || url.startsWith('about:blank')) navigate(vendor.url)
      else current.reload()
    }
    reloadGuest.current = () => {
      try { reloadDocument() } catch { apply({ type: 'load-rejected', aborted: false }) }
    }
    current.addEventListener('dom-ready', () => {
      if (bootstrapped) return
      bootstrapped = true
      navigate(vendor.url)
    }, { signal: events.signal })
    current.addEventListener('did-start-loading', () => { apply({ type: 'start-loading' }) }, { signal: events.signal })
    current.addEventListener('did-stop-loading', () => {
      if (!bootstrapped) return
      let loaded = false
      try {
        const url = current.getURL()
        loaded = url.startsWith('http://') || url.startsWith('https://')
      } catch {}
      apply({ type: 'stop-loading', httpUrl: loaded })
    }, { signal: events.signal })
    current.addEventListener('did-fail-load', event => {
      const failure = event as Event & { readonly isMainFrame?: boolean; readonly errorCode?: number }
      // -3 is ERR_ABORTED (a superseded navigation), not a real load failure.
      apply({
        type: 'fail',
        mainFrame: failure.isMainFrame === true,
        errorCode: typeof failure.errorCode === 'number' ? failure.errorCode : 0,
      })
    }, { signal: events.signal })
    current.addEventListener('render-process-gone', () => {
      apply({ type: 'render-gone' })
      setRecoveryRevision(value => value + 1)
    }, { signal: events.signal })
  }, [nativeBrowser, reservation, vendor.url])

  useEffect(() => {
    if (lastReload.current === reloadRevision) return
    lastReload.current = reloadRevision
    if (guest.current === null || reservation === null) {
      if (nativeBrowser !== undefined && authorized) setRecoveryRevision(value => value + 1)
      return
    }
    setStatus('loading')
    reloadGuest.current?.()
  }, [authorized, nativeBrowser, reloadRevision, reservation])

  useEffect(() => () => { guestEvents.current?.abort() }, [])

  const activeReservation = reservation !== null && reservation.generation === state.authorizationGeneration
    && authorized ? reservation : null
  if (activeReservation === null) {
    const authUnavailable = !authorized && state.authorization.status !== 'pending'
    const message = authUnavailable
      ? '未连接 DSH 服务。'
      : status === 'offline'
        ? '网页加载失败。请检查网络后点击刷新。'
        : '正在加载网页…'
    return createElement('div', { className: 'dsh-chat-entry-web-status', role: 'status' },
      translate(state.language, message))
  }
  return createElement('div', { className: 'dsh-chat-entry-web' },
    createElement('webview', {
      key: activeReservation.native.lease,
      ref: attachGuest,
      className: 'dsh-chat-entry-webview',
      ...websiteGuestAttributes(activeReservation.native),
      'aria-label': translate(state.language, vendor.labelKey),
    }))
}
