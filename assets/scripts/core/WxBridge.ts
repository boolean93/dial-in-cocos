/**
 * Safe WeChat Mini Game runtime bridge (no-op fallback in browser preview / editor).
 */
declare const wx: any;

export class WxBridge {
    static get isWx(): boolean {
        return typeof wx !== 'undefined' && !!wx;
    }

    static init(): void {
        if (!this.isWx) return;
        try {
            if (wx.showShareMenu) {
                wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] });
            }
            if (wx.onShareAppMessage) {
                wx.onShareAppMessage(() => ({
                    title: 'DIAL IN 3D · 你能萃出一杯 90 分的虎斑浓缩吗？',
                }));
            }
        } catch (_) {
            // ignore outside wx
        }
    }

    static vibrate(type: 'light' | 'medium' | 'heavy' = 'light'): void {
        if (!this.isWx || !wx.vibrateShort) return;
        try {
            wx.vibrateShort({ type });
        } catch (_) {}
    }

    /** Returns safe top inset in design-resolution pixels (avoids WeChat capsule button). */
    static getTopSafePx(designHeight = 1280): number {
        if (!this.isWx || !wx.getMenuButtonBoundingClientRect || !wx.getSystemInfoSync) return 56;
        try {
            const info = wx.getSystemInfoSync();
            const rect = wx.getMenuButtonBoundingClientRect();
            const scale = designHeight / Math.max(1, info.windowHeight || 844);
            return Math.max(56, Math.round((rect.bottom + 8) * scale));
        } catch (_) {
            return 88;
        }
    }

    /** Placeholder hook for WeChat Rewarded Video Ad (e.g. free local redo or double tips). */
    static showRewardedAd(onReward: () => void, onSkip?: () => void): void {
        if (!this.isWx) {
            onReward();
            return;
        }
        if (onSkip) onSkip();
    }
}
