export type VendorId = 'deepseek' | 'zhipu' | 'qianwen' | 'kimi';
export interface VendorDefinition {
    readonly id: VendorId;
    readonly labelKey: string;
    readonly url: string;
    readonly origin: string;
}
export declare const DEFAULT_VENDOR_ID: VendorId;
export declare const WEBSITE_VENDORS: readonly VendorDefinition[];
export declare function findVendor(id: string | null | undefined): VendorDefinition | undefined;
export declare function getVendor(id: VendorId): VendorDefinition;
export declare function vendorWorkspaceKey(vendorId: VendorId, accountId: string): string;
