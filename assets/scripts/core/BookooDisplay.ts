import { Texture2D } from 'cc';

const SEG_MAP: Record<string, number[]> = {
    '0': [1, 1, 1, 1, 1, 1, 0], '1': [0, 1, 1, 0, 0, 0, 0], '2': [1, 1, 0, 1, 1, 0, 1],
    '3': [1, 1, 1, 1, 0, 0, 1], '4': [0, 1, 1, 0, 0, 1, 1], '5': [1, 0, 1, 1, 0, 1, 1],
    '6': [1, 0, 1, 1, 1, 1, 1], '7': [1, 1, 1, 0, 0, 0, 0], '8': [1, 1, 1, 1, 1, 1, 1],
    '9': [1, 1, 1, 1, 0, 1, 1], ' ': [0, 0, 0, 0, 0, 0, 0],
};

/**
 * Pure RGBA pixel-buffer Texture2D renderer for BOOKOO Themis Ultra's flush top-edge
 * 7-segment display (works identically on Web, iOS, Android, and WeChat Mini Game).
 */
export class BookooDisplay {
    readonly width = 256;
    readonly height = 224;
    readonly texture = new Texture2D();
    private base: Uint8Array;
    private buf: Uint8Array;
    private lastKey = '';

    constructor() {
        this.base = new Uint8Array(this.width * this.height * 4);
        this.buf = new Uint8Array(this.base.length);
        // Gloss black glass base
        for (let i = 0; i < this.base.length; i += 4) {
            this.base[i] = 8; this.base[i + 1] = 9; this.base[i + 2] = 11; this.base[i + 3] = 255;
        }
        // Subtle inner rim + diagonal tech groove + BOOKOO bar mark + BLE dot
        this.rect(this.base, 5, 5, this.width - 10, 1, 70, 74, 82);
        this.rect(this.base, 5, this.height - 6, this.width - 10, 1, 70, 74, 82);
        for (let x = 6; x < 46; x++) this.rect(this.base, x, Math.floor(124 + (x - 6) * 1.1), 1, 1, 56, 62, 70);
        this.rect(this.base, 46, 168, this.width - 54, 1, 56, 62, 70);
        this.rect(this.base, 23, 152, 2, 9, 72, 78, 86);
        this.rect(this.base, 27, 152, 2, 9, 72, 78, 86);
        this.rect(this.base, 31, 152, 2, 9, 72, 78, 86);
        // BLE blue indicator dot + tiny amber dot
        this.rect(this.base, 178, 178, 3, 3, 96, 188, 255);
        this.rect(this.base, 220, 160, 3, 3, 215, 118, 82);

        this.texture.reset({ width: this.width, height: this.height, format: Texture2D.PixelFormat.RGBA8888 });
        this.update(0, 0, 0);
    }

    update(weightG: number, flowGs = 0, timeS = 0): void {
        const key = `${weightG.toFixed(1)}|${flowGs.toFixed(1)}|${Math.floor(timeS)}`;
        if (key === this.lastKey) return;
        this.lastKey = key;
        this.buf.set(this.base);

        const dy = 186, dh = 22, dw = 10, dt = 2;
        const mm = Math.floor(timeS / 60) % 10;
        const ss = String(Math.floor(timeS) % 60).padStart(2, '0');
        this.seg(String(mm), 26, dy, dw, dh, dt);
        this.rect(this.buf, 39, dy + 1, 1, 4, 250, 252, 255);
        this.seg(ss[0], 42, dy, dw, dh, dt);
        this.seg(ss[1], 55, dy, dw, dh, dt);
        this.rect(this.buf, 67, dy + 1, 1, 4, 250, 252, 255);
        this.rect(this.buf, 70, dy + 1, 1, 4, 250, 252, 255);

        const f = Math.max(0, Math.min(99.9, flowGs)).toFixed(1).split('.');
        const fi = f[0].padStart(2, ' ');
        this.seg(fi[0], 98, dy, dw, dh, dt);
        this.seg(fi[1], 111, dy, dw, dh, dt);
        this.rect(this.buf, 123, dy + dh - 3, 3, 3, 250, 252, 255);
        this.seg(f[1], 128, dy, dw, dh, dt);

        const w = Math.max(0, Math.min(999.9, weightG)).toFixed(1).split('.');
        const wi = w[0].padStart(3, ' ');
        this.seg(wi[0], 178, dy, dw, dh, dt);
        this.seg(wi[1], 191, dy, dw, dh, dt);
        this.seg(wi[2], 204, dy, dw, dh, dt);
        this.rect(this.buf, 216, dy + dh - 3, 3, 3, 250, 252, 255);
        this.seg(w[1], 221, dy, dw, dh, dt);

        this.texture.uploadData(this.buf);
    }

    private rect(b: Uint8Array, x0: number, y0: number, rw: number, rh: number, r: number, g: number, bl: number): void {
        const x1 = Math.min(this.width, x0 + rw);
        const y1 = Math.min(this.height, y0 + rh);
        for (let y = Math.max(0, y0); y < y1; y++) {
            const fy = this.height - 1 - y;
            for (let x = Math.max(0, x0); x < x1; x++) {
                const idx = (fy * this.width + x) * 4;
                b[idx] = r; b[idx + 1] = g; b[idx + 2] = bl; b[idx + 3] = 255;
            }
        }
    }

    private seg(ch: string, x: number, y: number, w: number, h: number, t: number): void {
        const s = SEG_MAP[ch] || SEG_MAP[' '];
        const hh = Math.floor(h / 2);
        if (s[0]) this.rect(this.buf, x + 1, y, w - 2, t, 252, 253, 255);
        if (s[1]) this.rect(this.buf, x + w - t, y + 1, t, hh - 1, 252, 253, 255);
        if (s[2]) this.rect(this.buf, x + w - t, y + hh + 1, t, hh - 1, 252, 253, 255);
        if (s[3]) this.rect(this.buf, x + 1, y + h - t, w - 2, t, 252, 253, 255);
        if (s[4]) this.rect(this.buf, x, y + hh + 1, t, hh - 1, 252, 253, 255);
        if (s[5]) this.rect(this.buf, x, y + 1, t, hh - 1, 252, 253, 255);
        if (s[6]) this.rect(this.buf, x + 1, y + hh - 1, w - 2, t, 252, 253, 255);
    }
}
