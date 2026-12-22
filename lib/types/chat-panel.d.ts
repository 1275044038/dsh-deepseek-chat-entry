import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { ChatEntryBridge } from './bridge.js';
import { type VendorId } from './vendors.js';
export { VENDOR_STORAGE_KEY, readStoredVendor, writeStoredVendor } from './vendor-selection.js';
export type { VendorStorage } from './vendor-selection.js';
/** Pure tab keyboard mapping: roving focus wraps in both directions. */
export declare function vendorTabForKey(current: VendorId, key: string): VendorId | null;
export declare function ChatPanel({ bridge }: PropsRuntime<'main'> & {
    readonly bridge: ChatEntryBridge;
}): import("react").JSX.Element;
