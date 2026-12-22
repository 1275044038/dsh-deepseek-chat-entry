import { DEFAULT_VENDOR_ID, findVendor, type VendorId } from './vendors.js'

export const VENDOR_STORAGE_KEY = 'dsh-deepseek-chat-entry:last-vendor'

export interface VendorStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export function readStoredVendor(storage: VendorStorage | null | undefined): VendorId | null {
  try {
    const value = storage?.getItem(VENDOR_STORAGE_KEY)
    const vendor = findVendor(value)
    return vendor?.id ?? null
  } catch {
    return null
  }
}

export function writeStoredVendor(storage: VendorStorage | null | undefined, vendorId: VendorId): void {
  try { storage?.setItem(VENDOR_STORAGE_KEY, vendorId) } catch {}
}

function browserStorage(): VendorStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

// The selected vendor lives in a client-side store rather than only in ChatPanel
// state: the @-reference source is registered at the client scope and must know
// when the user switches away from DeepSeek, even while the panel is unmounted.
let activeVendor: VendorId = DEFAULT_VENDOR_ID
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of [...listeners]) listener()
}

export function getActiveVendor(): VendorId {
  return activeVendor
}

export function subscribeActiveVendor(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function selectActiveVendor(vendorId: VendorId): void {
  const vendor = findVendor(vendorId)
  if (!vendor) throw new Error('unknown website vendor: ' + String(vendorId))
  if (vendor.id === activeVendor) return
  activeVendor = vendor.id
  writeStoredVendor(browserStorage(), vendor.id)
  emit()
}

export function hydrateActiveVendor(storage?: VendorStorage | null): void {
  const resolved = storage === undefined ? browserStorage() : storage
  if (!resolved) return
  const stored = readStoredVendor(resolved)
  if (stored !== null && stored !== activeVendor) {
    activeVendor = stored
    emit()
  } else if (stored === null) {
    writeStoredVendor(resolved, activeVendor)
  }
}
