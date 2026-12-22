import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getActiveVendor,
  hydrateActiveVendor,
  selectActiveVendor,
  subscribeActiveVendor,
  VENDOR_STORAGE_KEY,
} from '../src/vendor-selection.js'

function memoryStorage(): { value: string | null; setItem(key: string, value: string): void; getItem(key: string): string | null } {
  return {
    value: null,
    getItem(_key: string) { return this.value },
    setItem(_key: string, value: string) { this.value = value },
  }
}

test('shared vendor selection emits once per change and validates ids', () => {
  selectActiveVendor('deepseek')
  const seen: string[] = []
  const stop = subscribeActiveVendor(() => seen.push(getActiveVendor()))
  try {
    selectActiveVendor('zhipu')
    assert.equal(getActiveVendor(), 'zhipu')
    assert.deepEqual(seen, ['zhipu'])
    selectActiveVendor('zhipu')
    assert.deepEqual(seen, ['zhipu'])
    assert.throws(() => selectActiveVendor('nope' as never), /unknown website vendor/)
    const unsubscribe = subscribeActiveVendor(() => seen.push('second'))
    unsubscribe()
    selectActiveVendor('kimi')
    assert.deepEqual(seen, ['zhipu', 'kimi'])
  } finally {
    stop()
    selectActiveVendor('deepseek')
  }
})

test('hydrateActiveVendor restores valid storage, rewrites invalid storage and does not emit no-ops', () => {
  selectActiveVendor('deepseek')
  const storage = memoryStorage()
  const seen: string[] = []
  const stop = subscribeActiveVendor(() => seen.push(getActiveVendor()))
  try {
    hydrateActiveVendor(storage)
    assert.equal(storage.value, 'deepseek')
    assert.deepEqual(seen, [])
    storage.value = 'not-a-vendor'
    hydrateActiveVendor(storage)
    assert.equal(storage.value, 'deepseek')
    assert.equal(getActiveVendor(), 'deepseek')
    assert.equal(VENDOR_STORAGE_KEY, 'dsh-deepseek-chat-entry:last-vendor')
    storage.value = 'qianwen'
    hydrateActiveVendor(storage)
    assert.equal(getActiveVendor(), 'qianwen')
    assert.deepEqual(seen, ['qianwen'])
    hydrateActiveVendor(storage)
    assert.deepEqual(seen, ['qianwen'])
    hydrateActiveVendor(null)
    assert.equal(getActiveVendor(), 'qianwen')
  } finally {
    stop()
    selectActiveVendor('deepseek')
  }
})

test('selectActiveVendor persists through browser localStorage and tolerates storage errors', () => {
  selectActiveVendor('deepseek')
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window')
  const previousWindow = (globalThis as { window?: unknown }).window
  const storage = memoryStorage()
  try {
    Object.defineProperty(globalThis, 'window', { value: { localStorage: storage }, configurable: true, writable: true })
    selectActiveVendor('qianwen')
    assert.equal(getActiveVendor(), 'qianwen')
    assert.equal(storage.value, 'qianwen')
    storage.setItem = () => { throw new Error('quota') }
    selectActiveVendor('kimi')
    assert.equal(getActiveVendor(), 'kimi')
    Object.defineProperty(globalThis, 'window', { value: { get localStorage(): never { throw new Error('blocked') } }, configurable: true, writable: true })
    selectActiveVendor('zhipu')
    assert.equal(getActiveVendor(), 'zhipu')
  } finally {
    if (hadWindow) (globalThis as { window?: unknown }).window = previousWindow
    else delete (globalThis as { window?: unknown }).window
    selectActiveVendor('deepseek')
  }
})
