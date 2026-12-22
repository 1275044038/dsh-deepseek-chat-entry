import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_VENDOR_ID, WEBSITE_VENDORS, findVendor, getVendor, vendorWorkspaceKey } from '../src/vendors.js'

test('registered vendors are exactly the four supported Chinese websites', () => {
  assert.equal(DEFAULT_VENDOR_ID, 'deepseek')
  assert.deepEqual(WEBSITE_VENDORS.map(vendor => vendor.id), ['deepseek', 'zhipu', 'qianwen', 'kimi'])
  assert.equal(getVendor('deepseek').url, 'https://chat.deepseek.com/')
  assert.equal(getVendor('zhipu').url, 'https://chatglm.cn/')
  assert.equal(getVendor('qianwen').url, 'https://www.qianwen.com/')
  assert.equal(getVendor('kimi').url, 'https://www.kimi.com/')
  for (const vendor of WEBSITE_VENDORS) {
    assert.equal(new URL(vendor.url).origin, vendor.origin)
    assert.ok(vendor.labelKey.length > 0)
  }
  assert.equal(WEBSITE_VENDORS.some(vendor => vendor.url.includes('chat.qwen.ai')), false)
})

test('lookup rejects unknown and missing vendor identifiers', () => {
  assert.equal(findVendor(null), undefined)
  assert.equal(findVendor(undefined), undefined)
  assert.equal(findVendor(''), undefined)
  assert.equal(findVendor('qwen-international'), undefined)
  assert.equal(findVendor('Kimi'), undefined)
  assert.throws(() => getVendor('unknown' as never), /unknown website vendor/)
})

test('workspace keys preserve DeepSeek history and isolate other vendors per account', () => {
  const account = 'chat-profile:abc'
  assert.equal(vendorWorkspaceKey('deepseek', account), 'dsh-deepseek-chat-entry:' + account)
  assert.equal(vendorWorkspaceKey('zhipu', account), 'dsh-deepseek-chat-entry:zhipu:' + account)
  assert.equal(vendorWorkspaceKey('qianwen', account), 'dsh-deepseek-chat-entry:qianwen:' + account)
  assert.equal(vendorWorkspaceKey('kimi', account), 'dsh-deepseek-chat-entry:kimi:' + account)
  const keys = new Set(WEBSITE_VENDORS.map(vendor => vendorWorkspaceKey(vendor.id, account)))
  assert.equal(keys.size, WEBSITE_VENDORS.length)
  assert.notEqual(vendorWorkspaceKey('kimi', 'account-a'), vendorWorkspaceKey('kimi', 'account-b'))
})
