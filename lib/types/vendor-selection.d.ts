import { type VendorId } from './vendors.js';
export declare const VENDOR_STORAGE_KEY = "dsh-deepseek-chat-entry:last-vendor";
export interface VendorStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}
export declare function readStoredVendor(storage: VendorStorage | null | undefined): VendorId | null;
export declare function writeStoredVendor(storage: VendorStorage | null | undefined, vendorId: VendorId): void;
export declare function getActiveVendor(): VendorId;
export declare function subscribeActiveVendor(listener: () => void): () => void;
export declare function selectActiveVendor(vendorId: VendorId): void;
export declare function hydrateActiveVendor(storage?: VendorStorage | null): void;
