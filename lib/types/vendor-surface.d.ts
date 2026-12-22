import type { ChatEntryBridge } from './bridge.js';
import { type VendorDefinition } from './vendors.js';
export type VendorWebsiteStatus = 'loading' | 'ready' | 'offline';
export interface VendorLoadState {
    readonly status: VendorWebsiteStatus;
    readonly failed: boolean;
}
export type VendorLoadEvent = {
    readonly type: 'restart';
} | {
    readonly type: 'start-loading';
} | {
    readonly type: 'stop-loading';
    readonly httpUrl: boolean;
} | {
    readonly type: 'fail';
    readonly mainFrame: boolean;
    readonly errorCode: number;
} | {
    readonly type: 'load-rejected';
    readonly aborted: boolean;
} | {
    readonly type: 'render-gone';
};
export declare const INITIAL_VENDOR_LOAD_STATE: VendorLoadState;
/** Sticky failure state: did-stop-loading after did-fail-load cannot mask the error. */
export declare function reduceVendorLoadState(state: VendorLoadState, event: VendorLoadEvent): VendorLoadState;
export interface VendorWebsiteSurfaceProps {
    readonly bridge: ChatEntryBridge;
    readonly vendor: VendorDefinition;
    readonly reloadRevision?: number;
    readonly onStatus?: (status: VendorWebsiteStatus) => void;
}
export declare function VendorWebsiteSurface({ bridge, vendor, reloadRevision, onStatus }: VendorWebsiteSurfaceProps): import("react").DetailedReactHTMLElement<{
    className: string;
}, HTMLElement>;
