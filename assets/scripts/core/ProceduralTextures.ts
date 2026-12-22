import { Texture2D } from 'cc';
import { GameState, GRID, GRID_C, GRID_R } from './GameState';

/**
 * Pure RGBA pixel-buffer Texture2D renderer for:
 *  1) Top-down 18x18 espresso puck (natural coffee bed, clumps, or X-ray density heatmap)
 *  2) Bottomless 58mm perforated portafilter underside (holes darkening, coalescing, tiger striping, channeling spots)
 *  3) Procedural walnut wood grain countertop texture
 */
export class ProceduralTextures {
    static makeWalnutWood(w = 256, h = 256): Texture2D {
        const buf = new Uint8Array(w * h * 4);
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const u = x / w, v = y / h;
                const warp = Math.sin(u * Math.PI * 4 + Math.sin(v * Math.PI * 2) * 1.4) * 0.5 + 0.5;
                const grain = Math.sin((v * 26 + warp * 2.6 + Math.sin(u * 18 + v * 6) * 0.25) * Math.PI) * 0.5 + 0.5;
                const fine = Math.sin((v * 92 + u * 5) * Math.PI) * 0.5 + 0.5;
                const t = grain * 0.7 + fine * 0.3;
                const idx = (y * w + x) * 4;
                buf[idx] = Math.round(58 + t * 48);
                buf[idx + 1] = Math.round(33 + t * 30);
                buf[idx + 2] = Math.round(18 + t * 18);
                buf[idx + 3] = 255;
            }
        }
        const tex = new Texture2D();
        tex.reset({ width: w, height: h, format: Texture2D.PixelFormat.RGBA8888 });
        tex.uploadData(buf);
        return tex;
    }

    static makeContactShadow(size = 128): Texture2D {
        const buf = new Uint8Array(size * size * 4);
        const half = size * 0.5;
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const d = Math.hypot((x - half) / half, (y - half) / half);
                const a = Math.max(0, 1 - d);
                const idx = (y * size + x) * 4;
                buf[idx] = 8; buf[idx + 1] = 5; buf[idx + 2] = 3;
                buf[idx + 3] = Math.round(Math.pow(a, 1.9) * 175);
            }
        }
        const tex = new Texture2D();
        tex.reset({ width: size, height: size, format: Texture2D.PixelFormat.RGBA8888 });
        tex.uploadData(buf);
        return tex;
    }

    static makeGlowHalo(size = 128): Texture2D {
        const buf = new Uint8Array(size * size * 4);
        const half = size * 0.5;
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const d = Math.hypot((x - half) / half, (y - half) / half);
                const a = Math.max(0, 1 - d);
                const idx = (y * size + x) * 4;
                buf[idx] = 255; buf[idx + 1] = 200; buf[idx + 2] = 128;
                buf[idx + 3] = Math.round(Math.pow(a, 2.4) * 190);
            }
        }
        const tex = new Texture2D();
        tex.reset({ width: size, height: size, format: Texture2D.PixelFormat.RGBA8888 });
        tex.uploadData(buf);
        return tex;
    }
}

export class PuckSurfaceTex {
    readonly size = 144;
    readonly texture = new Texture2D();
    private buf: Uint8Array;

    constructor() {
        this.buf = new Uint8Array(this.size * this.size * 4);
        this.texture.reset({ width: this.size, height: this.size, format: Texture2D.PixelFormat.RGBA8888 });
        this.updatePuck(false);
    }

    updatePuck(xray: boolean): void {
        const gs = GameState.I;
        const s = this.size;
        const sample = (gxF: number, gyF: number) => {
            const x0 = Math.max(0, Math.min(GRID - 1, Math.floor(gxF)));
            const y0 = Math.max(0, Math.min(GRID - 1, Math.floor(gyF)));
            const x1 = Math.max(0, Math.min(GRID - 1, x0 + 1));
            const y1 = Math.max(0, Math.min(GRID - 1, y0 + 1));
            const tx = Math.max(0, Math.min(1, gxF - x0));
            const ty = Math.max(0, Math.min(1, gyF - y0));
            const c00 = gs.grid[y0][x0], c10 = gs.grid[y0][x1], c01 = gs.grid[y1][x0], c11 = gs.grid[y1][x1];
            const lerp = (a: number, b: number, c: number, d: number) =>
                (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
            return {
                h: lerp(c00.h, c10.h, c01.h, c11.h),
                clump: lerp(c00.clump, c10.clump, c01.clump, c11.clump),
                density: lerp(c00.density, c10.density, c01.density, c11.density),
            };
        };
        for (let py = 0; py < s; py++) {
            const gyF = (py / s) * (GRID - 1);
            for (let px = 0; px < s; px++) {
                const idx = (py * s + px) * 4;
                const d = Math.hypot(px / s - 0.5, py / s - 0.5);
                if (d > 0.49) {
                    this.buf[idx] = 0; this.buf[idx + 1] = 0; this.buf[idx + 2] = 0; this.buf[idx + 3] = 0;
                    continue;
                }
                const edgeA = d > 0.47 ? Math.round(((0.49 - d) / 0.02) * 255) : 255;
                const gxF = (px / s) * (GRID - 1);
                const c = sample(gxF, gyF);
                const h1 = Math.sin(px * 0.43 + py * 0.71) * Math.cos(px * 0.29 - py * 0.53);
                const h2 = Math.sin(px * 1.13 + py * 0.89);
                const grain = (h1 * 9 + h2 * 5);
                if (xray) {
                    const risk = Math.max(0, Math.min(1, c.clump * 0.95 + Math.max(0, 1.0 - c.density) * 1.4));
                    this.buf[idx] = Math.round(35 + risk * 220);
                    this.buf[idx + 1] = Math.round(210 - risk * 135);
                    this.buf[idx + 2] = Math.round(135 - risk * 95);
                    this.buf[idx + 3] = edgeA;
                } else {
                    const shade = 0.76 + c.h * 0.22 + c.clump * 0.22 - (c.density - 1) * 0.28;
                    this.buf[idx] = Math.max(26, Math.min(148, Math.round(74 * shade + grain)));
                    this.buf[idx + 1] = Math.max(15, Math.min(92, Math.round(43 * shade + grain * 0.55)));
                    this.buf[idx + 2] = Math.max(8, Math.min(54, Math.round(22 * shade + grain * 0.32)));
                    this.buf[idx + 3] = edgeA;
                }
            }
        }
        this.texture.uploadData(this.buf);
    }

    updateBasketUnderside(): void {
        const gs = GameState.I;
        const s = this.size;
        const half = s * 0.5;
        for (let py = 0; py < s; py++) {
            for (let px = 0; px < s; px++) {
                const idx = (py * s + px) * 4;
                const nx = (px - half) / half;
                const ny = (py - half) / half;
                const d = Math.hypot(nx, ny);
                if (d > 0.98) {
                    this.buf[idx] = 0; this.buf[idx + 1] = 0; this.buf[idx + 2] = 0; this.buf[idx + 3] = 0;
                    continue;
                }
                if (d > 0.93) {
                    // Brushed stainless steel rim edge
                    this.buf[idx] = 172; this.buf[idx + 1] = 176; this.buf[idx + 2] = 182; this.buf[idx + 3] = 255;
                    continue;
                }
                const gx = Math.max(0, Math.min(GRID - 1, Math.round(GRID_C + nx * GRID_R)));
                const gy = Math.max(0, Math.min(GRID - 1, Math.round(GRID_C + ny * GRID_R)));
                const c = gs.grid[gy]?.[gx];
                // Perforated micro-hole pattern
                const hx = ((px + 4) % 8) - 4;
                const hy = ((py + 4) % 8) - 4;
                const inHole = (hx * hx + hy * hy) < 4.5;
                if (!gs.brewing && !gs.brewDone) {
                    const v = inHole ? 26 : 158;
                    this.buf[idx] = v; this.buf[idx + 1] = v; this.buf[idx + 2] = v + (inHole ? 0 : 4); this.buf[idx + 3] = 255;
                    continue;
                }
                const wet = c ? c.wet : 0;
                const flow = c ? c.flow : 0;
                const ero = c ? c.erosion : 0;
                if (wet < 0.16) {
                    const v = inHole ? 32 : 148;
                    this.buf[idx] = v; this.buf[idx + 1] = v; this.buf[idx + 2] = v; this.buf[idx + 3] = 255;
                } else {
                    const blond = Math.max(0, Math.min(1, gs.blondAmount + ero * 0.35 + Math.max(0, flow - 1.8) * 0.28));
                    const tiger = Math.sin(d * 18 + Math.atan2(ny, nx) * 5 + gs.brewTime * 3.5) * 0.5 + 0.5;
                    const r = 48 + blond * 155 + (1 - blond) * tiger * 55;
                    const g = 20 + blond * 112 + (1 - blond) * tiger * 26;
                    const b = 8 + blond * 44;
                    const mix = Math.min(1, wet * 1.15);
                    const base = inHole ? 24 : 132;
                    this.buf[idx] = Math.round(base * (1 - mix) + r * mix);
                    this.buf[idx + 1] = Math.round(base * (1 - mix) + g * mix);
                    this.buf[idx + 2] = Math.round(base * (1 - mix) + b * mix);
                    this.buf[idx + 3] = 255;
                }
            }
        }
        this.texture.uploadData(this.buf);
    }
}
