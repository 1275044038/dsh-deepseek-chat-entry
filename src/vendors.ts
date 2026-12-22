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

export function findVendor(id: string | null | undefined): VendorDefinition | undefined {
  if (id === null || id === undefined) return undefined
  return WEBSITE_VENDORS.find(vendor => vendor.id === id)
}

export function getVendor(id: VendorId): VendorDefinition {
  const vendor = findVendor(id)
  if (vendor === undefined) throw new Error('unknown website vendor: ' + id)
  return vendor
}

export function vendorWorkspaceKey(vendorId: VendorId, accountId: string): string {
  const vendor = getVendor(vendorId)
  // DeepSeek keeps its historical workspace key so existing partitions and
  // sign-in memory continue to resolve without a migration.
  return vendor.id === DEFAULT_VENDOR_ID
    ? 'dsh-deepseek-chat-entry:' + accountId
    : 'dsh-deepseek-chat-entry:' + vendor.id + ':' + accountId
}
