import { sys } from 'cc';
import { BEANS, BeanDef, CUSTOMERS, CustomerDef, DAILY_MODS, WEATHERS } from './GameData';

export interface PuckCell {
    inside: boolean;
    h: number;
    clump: number;
    density: number;
    erosion: number;
    flow: number;
    wet: number;
}

export interface ShotPoint {
    t: number;
    p: number;
    f: number;
    w: number;
    c: number;
}

export interface CupReport {
    beanName: string;
    score: number;
    grade: string;
    ratio: number;
    ey: number;
    tds: number;
    timeS: number;
    yieldG: number;
    cremaMm: number;
    channelPct: number;
    flavor: Record<string, number>;
    advice: string;
    okOrder: boolean;
    fails: string[];
    earn: number;
    lines: string[];
}

export const GRID = 18;
export const GRID_C = 8.5;
export const GRID_R = 8.2;
const SAVE_KEY = 'dial_in_cocos_save_v1';

export class GameState {
    static readonly I = new GameState();

    meta = {
        bestScore: 0,
        totalCups: 0,
        ownedBeans: ['ethiopia', 'colombia', 'blend'],
        micraColor: 'white',
        codex: [] as string[],
    };

    step = 0;
    orderMode = true;
    day = 1;
    dayCups = 0;
    dayEarnings = 0;
    modIdx = 0;
    weatherIdx = 1;
    money = 0;
    totalMoney = 0;
    hearts = 3;
    streak = 0;
    cupsServed = 0;
    orderIndex = 0;
    patience = 1.0;
    patiencePaused = false;
    gameOver = false;
    upgrades: Record<string, boolean> = { rdt: false, ring: false, screen: false, tamper: false, pid: false };
    secretGrindShift = 2.8;
    lastClue = '';

    // Weigh
    beanId = 'colombia';
    beanAge = 7;
    targetDose = 18.0;
    beanWeight = 0.0;
    pouringBeans = false;
    perfectWeigh = false;

    // Grind (LAGOM GDS: left conical X=-6.1, right flat X=+6.1)
    burrMode: 'conical' | 'flat' = 'flat';
    grindSetting = 18.0;
    rdtSpray = false;
    hopperLoaded = false;
    pouringToHopper = false;
    hopperFill = 0.0;
    grindProgress = 0.0;
    isGrinding = false;
    retention = 0.2;
    groundWeight = 0.0;
    clumpBase = 0.45;

    // Dose
    useDosingRing = false;
    dosedProgress = 0.0;
    pouringGrounds = false;
    cupXNorm = 0.0;
    spilledWeight = 0.0;
    basketDose = 0.0;

    // WDT & Distributor
    grid: PuckCell[][] = [];
    wdtXray = false;
    wdtClumpPct = 100;
    wdtEvennessPct = 40;
    distProgress = 0.0;
    distAngle = 0.0;
    levelnessPct = 45;

    // Tamp
    tampDepth = 0.0;
    tampForceKg = 0.0;
    tampActive = false;
    tampDone = false;
    tampTiltX = 0.0;
    tampTiltY = 0.0;
    bubbleX = 0.0;
    bubbleY = 0.0;
    bubblePhase = 0.0;
    usePuckScreen = false;
    perfectTamp = false;

    // Brew
    brewTemp = 92.5;
    preInfusionSec = 3.0;
    maxPressure = 9.0;
    livePressure = 9.0;
    targetYield = 36.0;
    brewing = false;
    brewDone = false;
    brewTime = 0.0;
    yieldWeight = 0.0;
    pressure = 0.0;
    flowRate = 0.0;
    channelIndex = 0.0;
    avgChannelIndex = 0.0;
    chSamples = 0;
    blondAmount = 0.0;
    cremaHeightMm = 0.0;
    tigerScore = 0.0;
    perfectCut = false;
    shotCurve: ShotPoint[] = [];
    lastStatus = '待萃取';
    brewCamMode: 'low' | 'hero' | 'top' = 'low';

    // Serve
    drinkType: 'espresso' | 'americano' | 'longblack' = 'espresso';
    waterTemp: 'hot' | 'ice' = 'hot';
    waterMl = 120;
    pourOrder: 'waterFirst' | 'shotFirst' = 'waterFirst';
    lastReport: CupReport | null = null;

    listeners: Array<() => void> = [];
    toastCb?: (msg: string, kind: 'good' | 'warn' | 'bad') => void;

    private constructor() {
        this.loadMeta();
        this.makeGrid();
        this.weatherIdx = Math.floor(Math.random() * WEATHERS.length);
        this.rollSecretGrind();
        this.nextCustomer(true);
        this.resetPuck(0.12, -0.08);
    }

    emit(): void {
        this.listeners.forEach((fn) => fn());
    }

    toast(msg: string, kind: 'good' | 'warn' | 'bad' = 'good'): void {
        if (this.toastCb) this.toastCb(msg, kind);
    }

    loadMeta(): void {
        try {
            const raw = sys.localStorage.getItem(SAVE_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') Object.assign(this.meta, parsed);
        } catch (_) {}
    }

    saveMeta(): void {
        try {
            sys.localStorage.setItem(SAVE_KEY, JSON.stringify(this.meta));
        } catch (_) {}
    }

    currentBean(): BeanDef {
        return BEANS.find((b) => b.id === this.beanId) || BEANS[1];
    }

    currentCustomer(): CustomerDef {
        return CUSTOMERS[this.orderIndex % CUSTOMERS.length];
    }

    currentWeather() {
        return WEATHERS[this.weatherIdx % WEATHERS.length];
    }

    currentMod() {
        return DAILY_MODS[this.modIdx % DAILY_MODS.length];
    }

    activeBurrX(): number {
        return this.burrMode === 'conical' ? -6.1 : 6.1;
    }

    rentForDay(d: number): number {
        return 70 + (d - 1) * 35;
    }

    trueSweetGrind(): number {
        const b = this.currentBean();
        if (!this.orderMode) return b.sweetGrind;
        return Math.max(6, Math.min(34, b.sweetGrind + this.currentWeather().shift + this.secretGrindShift));
    }

    estimateOrderPayout(): { low: number; hi: number; needRent: number } {
        const m = this.currentMod();
        const b = this.currentBean();
        const bLow = Math.max(8, Math.round(74 * 0.34)) + b.tipBonus;
        const bHi = Math.round(94 * 0.34) + b.tipBonus;
        const sm = Math.min(2.2, 1 + Math.max(0, this.streak) * 0.25);
        return {
            low: Math.round(bLow * m.tipMult * sm * 0.85),
            hi: Math.round(bHi * 1.15 * 1.2 * 1.2 * 1.25 * m.tipMult * sm),
            needRent: Math.max(0, this.rentForDay(this.day) - this.dayEarnings),
        };
    }

    rollSecretGrind(): void {
        const sign = Math.random() < 0.5 ? -1 : 1;
        this.secretGrindShift = +(sign * (2.4 + Math.random() * 2.8)).toFixed(1);
        const ts = this.trueSweetGrind();
        const off = (Math.random() < 0.5 ? -1 : 1) * (3.5 + Math.random() * 2.5);
        this.grindSetting = Math.max(6, Math.min(34, +(Math.round((ts + off) * 2) / 2).toFixed(1)));
        this.lastClue = '';
    }

    makeGrid(): void {
        this.grid = [];
        for (let y = 0; y < GRID; y++) {
            const row: PuckCell[] = [];
            for (let x = 0; x < GRID; x++) {
                row.push({
                    inside: Math.hypot(x - GRID_C, y - GRID_C) <= GRID_R,
                    h: 1, clump: 0.4, density: 1, erosion: 0, flow: 0, wet: 0,
                });
            }
            this.grid.push(row);
        }
    }

    resetPuck(ox = 0, oy = 0): void {
        this.makeGrid();
        const cb = this.clumpBase;
        for (let y = 0; y < GRID; y++) {
            for (let x = 0; x < GRID; x++) {
                const c = this.grid[y][x];
                if (!c.inside) continue;
                const dx = (x - GRID_C) / GRID_R;
                const dy = (y - GRID_C) / GRID_R;
                c.h = Math.max(0.55, 1.38 - Math.hypot(dx - ox, dy - oy) * 0.62) + (Math.random() - 0.5) * 0.16;
                c.clump = Math.random() < 0.30 + cb * 0.52 ? 0.45 + Math.random() * 0.55 : Math.random() * 0.18 * cb;
                c.density = 0.85 + c.clump * 0.24 + (Math.random() - 0.5) * 0.12;
            }
        }
        this.recalcPuck();
    }

    recalcPuck(): void {
        let n = 0, sc = 0, sh = 0, sd = 0;
        const hs: number[] = [], ds: number[] = [];
        for (let y = 0; y < GRID; y++) {
            for (let x = 0; x < GRID; x++) {
                const c = this.grid[y][x];
                if (!c.inside) continue;
                n++; sc += c.clump; sh += c.h; sd += c.density; hs.push(c.h); ds.push(c.density);
            }
        }
        if (!n) return;
        const mh = sh / n, md = sd / n;
        let vh = 0, vd = 0;
        for (let i = 0; i < n; i++) {
            vh += (hs[i] - mh) ** 2;
            vd += (ds[i] - md) ** 2;
        }
        this.wdtClumpPct = Math.round(Math.max(0, Math.min(100, (sc / n) * 185)));
        this.wdtEvennessPct = Math.round(Math.max(10, Math.min(100, 100 - Math.sqrt(vd / n) * 260 - this.wdtClumpPct * 0.35)));
        this.levelnessPct = Math.round(Math.max(12, Math.min(100, 100 - Math.sqrt(vh / n) * 240)));
    }

    applyWdtAt(nx: number, ny: number, strength = 0.6): number {
        let broke = 0;
        for (let y = 0; y < GRID; y++) {
            for (let x = 0; x < GRID; x++) {
                const c = this.grid[y][x];
                if (!c.inside) continue;
                const d = Math.hypot((x - GRID_C) / GRID_R - nx, (y - GRID_C) / GRID_R - ny);
                if (d < 0.36) {
                    const f = (1 - d / 0.36) * strength;
                    if (c.clump > 0.14) broke++;
                    c.clump = Math.max(0.02, c.clump - 0.14 * f);
                    c.density += (1 - c.density) * 0.22 * f;
                    c.h += (1 - c.h) * 0.18 * f;
                }
            }
        }
        this.recalcPuck();
        return broke;
    }

    applyDistributor(dp: number): void {
        this.distProgress = Math.min(1, this.distProgress + dp);
        this.distAngle += dp * Math.PI * 3.2;
        const f = Math.min(0.55, dp * 2.1);
        for (let y = 0; y < GRID; y++) {
            for (let x = 0; x < GRID; x++) {
                const c = this.grid[y][x];
                if (c.inside) c.h += (1 - c.h) * f;
            }
        }
        this.recalcPuck();
    }

    resetBrewState(): void {
        this.brewing = false; this.brewDone = false; this.brewTime = 0; this.yieldWeight = 0;
        this.pressure = 0; this.flowRate = 0; this.channelIndex = 0; this.avgChannelIndex = 0;
        this.chSamples = 0; this.blondAmount = 0; this.cremaHeightMm = 0; this.tigerScore = 0;
        this.perfectCut = false; this.shotCurve = []; this.lastStatus = '待萃取';
        for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
            const c = this.grid[y][x]; c.erosion = 0; c.flow = 0; c.wet = 0;
        }
    }

    stepExtractionPhysics(dt: number, onSpit?: () => void): void {
        if (!this.brewing) return;
        const bean = this.currentBean();
        const dose = Math.max(12, this.basketDose || this.targetDose);
        this.brewTime += dt;
        const t = this.brewTime;
        const targetP = t < this.preInfusionSec ? 1.4 + Math.min(2.2, (t / Math.max(0.4, this.preInfusionSec)) * 2.2) : this.livePressure;
        const grindRatio = this.grindSetting / Math.max(4, this.trueSweetGrind() + (dose - 18) * 0.95);
        const basePerm = Math.max(0.14, Math.min(5.2, Math.pow(grindRatio, 2.38) * 1.18));
        const comp = Math.max(0.65, Math.min(1.24, 0.72 + (this.tampForceKg / 14) * 0.34));
        const co2 = Math.max(0.32, Math.min(1.35, 1.38 - (this.beanAge / 24) * 0.72));
        const psb = this.usePuckScreen ? 0.50 : 1.0;

        let sumF = 0, sumSq = 0, sumWet = 0, n = 0;
        for (let y = 0; y < GRID; y++) {
            for (let x = 0; x < GRID; x++) {
                const c = this.grid[y][x];
                if (!c.inside) continue;
                n++;
                const dx = (x - GRID_C) / GRID_R, dy = (y - GRID_C) / GRID_R;
                const tiltBias = 1 + ((dx * this.tampTiltX + dy * this.tampTiltY) / 14) * 5.2;
                const weak = Math.max(0, c.clump * 0.92 + (1 - c.density) * 0.85) * psb;
                if (t > this.preInfusionSec && weak > 0.12 && this.pressure > 5.0) {
                    c.erosion = Math.min(2.6, c.erosion + dt * weak * (this.pressure / 8.5) * 0.78);
                }
                const lp = Math.max(0.05, Math.min(8.5, (basePerm / Math.max(0.45, c.density * comp)) * tiltBias * (1 + c.erosion * 1.45)));
                c.wet = Math.min(1, c.wet + dt * (t < this.preInfusionSec ? 0.28 : 0.72) * (0.55 + lp * 0.45) * 1.35);
                sumWet += c.wet;
                const lf = c.wet > 0.25 ? lp * (targetP / 9.0) * c.wet : 0;
                c.flow = lf; sumF += lf; sumSq += lf * lf;
            }
        }
        const avgWet = sumWet / Math.max(1, n);
        const mean = sumF / Math.max(1, n);
        let gSec = mean * 1.22;
        if (avgWet < 0.72) gSec *= Math.pow(avgWet / 0.72, 2.6) * 0.30;
        const desiredP = Math.max(1.4, targetP - (t > this.preInfusionSec ? Math.max(0, (gSec - 2.3) * 1.05) : 0));
        this.pressure += (desiredP - this.pressure) * Math.min(1, dt * 6);
        this.flowRate = Math.max(0, Math.min(9.5, gSec));

        const cv = mean > 0.05 ? Math.sqrt(Math.max(0, sumSq / Math.max(1, n) - mean * mean)) / mean : 0;
        this.channelIndex += (Math.max(0, Math.min(1, (cv - 0.14) / 0.72)) - this.channelIndex) * Math.min(1, dt * 5);
        if (this.flowRate > 0.2) {
            this.chSamples++;
            this.avgChannelIndex = (this.avgChannelIndex * (this.chSamples - 1) + this.channelIndex) / this.chSamples;
        }
        this.yieldWeight += this.flowRate * dt;
        const ratio = this.yieldWeight / dose;
        const bs = bean.roastVal > 0.7 ? 1.85 : bean.roastVal < 0.35 ? 2.45 : 2.15;
        this.blondAmount = Math.max(0, Math.min(1, (ratio - bs) / 0.95 + this.channelIndex * 0.18));
        const burrCrema = this.burrMode === 'conical' ? 1.18 : 0.96;
        const tC = Math.min(11.5, this.yieldWeight * 0.165 * bean.cremaFactor * burrCrema * (0.58 + co2 * 0.52) * (this.pressure >= 7 && this.pressure <= 10.5 ? 1.08 : 0.74) * (1 - this.channelIndex * 0.36));
        this.cremaHeightMm += (tC - this.cremaHeightMm) * Math.min(1, dt * 1.8);
        if (this.flowRate >= 0.7 && this.flowRate <= 2.35 && this.channelIndex < 0.30 && this.pressure >= 6.5) {
            this.tigerScore = Math.min(1, this.tigerScore + dt * 0.11);
        }
        if (this.channelIndex > 0.30 && this.flowRate > 0.5 && Math.random() < dt * 4.5 && onSpit) onSpit();

        this.lastStatus = t < this.preInfusionSec ? '预浸泡焖蒸 · 孔底润湿'
            : this.flowRate < 0.18 && t > this.preInfusionSec + 5 ? '闷粉堵塞！研磨偏细'
            : this.channelIndex > 0.40 && this.flowRate > 0.45 ? '严重呲液！点击 5.5 降压救场'
            : this.flowRate > 2.95 ? '流速过快！研磨偏粗'
            : this.blondAmount > 0.52 ? '尾段发白！准备截流'
            : '老鼠尾巴成型 · 虎斑析出中';

        if (!this.shotCurve.length || t - this.shotCurve[this.shotCurve.length - 1].t >= 0.12) {
            this.shotCurve.push({ t, p: this.pressure, f: this.flowRate, w: this.yieldWeight, c: this.channelIndex });
        }
    }

    computeCupReport(): CupReport {
        const bean = this.currentBean();
        const dose = Math.max(12, this.basketDose || this.targetDose);
        const yieldG = Math.max(1, this.yieldWeight);
        const timeS = Math.max(1, this.brewTime);
        const ratio = yieldG / dose;
        const chPct = Math.round(this.avgChannelIndex * 100);
        const boiler = this.orderMode ? this.currentMod().tempOff : 0;
        const timeF = timeS < 18 ? (timeS / 18) * 0.72 : timeS > 40 ? 1.08 + (timeS - 40) * 0.008 : 1 + (timeS - 27) * 0.008;
        const ey = Math.max(9.5, Math.min(26.5, 20.2 * timeF * Math.min(1.22, Math.pow(ratio / 2, 0.36)) * (1 + (this.brewTemp + boiler - bean.idealTemp) * 0.016) * (1 - Math.min(0.22, this.avgChannelIndex * 0.28))));
        const espTds = Math.max(3.5, Math.min(16.5, (dose * ey / 100) / yieldG * 100));
        const finalLiq = this.drinkType === 'espresso' ? yieldG : yieldG + this.waterMl;
        const tds = Math.max(0.4, Math.min(16.5, (dose * ey / 100) / finalLiq * 100));
        let cremaMm = this.cremaHeightMm;
        if (this.drinkType === 'americano') cremaMm *= 0.42;
        else if (this.drinkType === 'longblack') cremaMm *= this.pourOrder === 'waterFirst' ? 0.88 : 0.45;

        const under = Math.max(0, 18.8 - ey) / 8 + (timeS < 20 ? 0.25 : 0);
        const over = Math.max(0, ey - 21.8) / 5 + this.blondAmount * 0.35;
        const flavor = {
            acidity: Math.round(Math.max(12, Math.min(98, (bean.acidityBase + under * 0.45 - over * 0.25) * 100))),
            bitterness: Math.round(Math.max(10, Math.min(98, (bean.bitterBase + over * 0.52 + this.avgChannelIndex * 0.28) * 100))),
            sweetness: Math.round(Math.max(10, Math.min(98, (bean.sweetBase - Math.abs(ey - 20.4) * 0.08 - this.avgChannelIndex * 0.48 + this.tigerScore * 0.12 + (this.upgrades.pid ? 0.05 : 0)) * 100))),
            body: Math.round(Math.max(12, Math.min(98, (bean.bodyBase * (this.drinkType === 'espresso' ? 1 : 0.62) + Math.min(0.18, (espTds - 8.5) * 0.05) + (this.burrMode === 'conical' ? 0.10 : 0)) * 100))),
            clarity: Math.round(Math.max(12, Math.min(98, (0.86 - Math.min(1, this.avgChannelIndex * 1.15 + over * 0.5) * 0.65 + (this.burrMode === 'flat' ? 0.09 : 0)) * 100))),
        };
        let score = 100 - Math.abs(ey - 20.3) * 5 - Math.abs(ratio - 2) * 12 - this.avgChannelIndex * 42;
        if (timeS < 22) score -= (22 - timeS) * 1.8;
        if (timeS > 35) score -= (timeS - 35) * 1.4;
        if (this.tampForceKg < 8) score -= 8;
        if (Math.hypot(this.tampTiltX, this.tampTiltY) > 3.2) score -= 8;
        if (yieldG < 12) score -= 35;
        score = Math.round(Math.max(18, Math.min(99, score + this.tigerScore * 5 + (this.upgrades.pid ? 3 : 0))));
        const grade = score >= 90 ? 'S' : score >= 80 ? 'A' : score >= 68 ? 'B' : score >= 52 ? 'C' : 'D';

        const ord = this.currentCustomer();
        let okOrder = true;
        const fails: string[] = [];
        if (this.orderMode) {
            if (score < ord.minScore) { okOrder = false; fails.push(`评分 ${score} < ${ord.minScore}`); }
            if (this.drinkType !== ord.drink) { okOrder = false; fails.push('饮品不符'); }
            if (yieldG < ord.minYield || yieldG > ord.maxYield) { okOrder = false; fails.push(`液重 ${yieldG.toFixed(1)}g 超出范围`); }
            if (chPct > ord.maxCh) { okOrder = false; fails.push(`通道 ${chPct}% 过高`); }
            if (cremaMm < ord.minCrema) { okOrder = false; fails.push(`油脂 ${cremaMm.toFixed(1)}mm 不足`); }
        }
        let earn = 0;
        const lines: string[] = [];
        if (this.orderMode) {
            if (okOrder) {
                const base = Math.max(8, Math.round(score * 0.34)) + bean.tipBonus;
                let mult = this.currentMod().tipMult * Math.min(2.2, 1 + this.streak * 0.25);
                lines.push(`基础杯价 ¥${base}`);
                if (this.perfectWeigh) { mult *= 1.15; lines.push('精准称豆 ×1.15'); }
                if (this.wdtClumpPct <= 18) { mult *= 1.2; lines.push('完美布粉 ×1.20'); }
                if (this.perfectTamp) { mult *= 1.2; lines.push('水平压粉 ×1.20'); }
                if (this.perfectCut) { mult *= 1.25; lines.push('卡点截流 ×1.25'); }
                earn = Math.round(base * mult);
                this.streak++; this.money += earn; this.totalMoney += earn; this.dayEarnings += earn;
                this.dayCups++; this.cupsServed++;
            } else {
                this.streak = 0; this.hearts = Math.max(0, this.hearts - 1);
                if (this.hearts <= 0) this.gameOver = true;
                this.dayCups++;
            }
        }
        this.meta.totalCups++;
        if (score > this.meta.bestScore) this.meta.bestScore = score;
        if (score >= 75 && !this.meta.codex.includes(bean.id)) this.meta.codex.push(bean.id);
        this.saveMeta();

        const advice = yieldG < 12 || timeS > 37 ? `阻力偏大，下杯建议调粗 1.5–3 格（当前 ${this.grindSetting.toFixed(1)}）`
            : timeS < 20 ? `流速偏快，下杯建议调细 1.5–3 格（当前 ${this.grindSetting.toFixed(1)}）`
            : chPct >= 20 ? `通道偏重 (${chPct}%)，加强 WDT 破块并注意压粉水平。`
            : `风味均衡！${bean.stamp} 特征风味表现极佳！`;

        this.lastReport = {
            beanName: bean.name, score, grade, ratio: +ratio.toFixed(2), ey: +ey.toFixed(1),
            tds: +tds.toFixed(2), timeS: +timeS.toFixed(1), yieldG: +yieldG.toFixed(1),
            cremaMm: +cremaMm.toFixed(1), channelPct: chPct, flavor, advice, okOrder, fails, earn, lines,
        };
        return this.lastReport;
    }

    nextCustomer(pickNew = true): void {
        if (pickNew) this.orderIndex = (this.orderIndex + 1 + Math.floor(Math.random() * 2)) % CUSTOMERS.length;
        const ord = this.currentCustomer();
        this.drinkType = ord.drink;
        this.waterTemp = ord.temp;
        this.targetYield = Math.round((ord.minYield + ord.maxYield) * 0.5);
        this.patience = 1.0;
        this.patiencePaused = false;
    }

    startNextShot(targetStep = 0): void {
        this.step = targetStep;
        this.beanWeight = targetStep === 0 ? 0 : this.targetDose;
        this.pouringBeans = false; this.perfectWeigh = false;
        this.hopperLoaded = false; this.pouringToHopper = false; this.hopperFill = 0;
        this.grindProgress = 0; this.isGrinding = false;
        this.dosedProgress = 0; this.pouringGrounds = false; this.spilledWeight = 0; this.basketDose = 0;
        this.useDosingRing = !!this.upgrades.ring;
        this.usePuckScreen = !!this.upgrades.screen;
        this.rdtSpray = !!this.upgrades.rdt;
        this.distProgress = 0; this.distAngle = 0;
        this.tampDepth = 0; this.tampForceKg = 0; this.tampActive = false; this.tampDone = false;
        this.tampTiltX = 0; this.tampTiltY = 0; this.perfectTamp = false;
        this.resetPuck(0.14, -0.1);
        this.resetBrewState();
        this.emit();
    }

    paidRedo(cost: number, patPen: number, label: string, fn: () => void): boolean {
        if (this.orderMode) {
            if (this.money < cost && cost > 0) { this.toast(`金币不足，需 ¥${cost}`, 'bad'); return false; }
            this.money -= cost;
            this.patience = Math.max(0.05, this.patience - patPen);
        }
        fn();
        this.toast(`${label} (-¥${cost})`, 'warn');
        this.emit();
        return true;
    }

    restartCareer(): void {
        this.day = 1; this.dayCups = 0; this.dayEarnings = 0; this.money = 0; this.totalMoney = 0;
        this.hearts = 3; this.streak = 0; this.cupsServed = 0; this.gameOver = false;
        this.upgrades = { rdt: false, ring: false, screen: false, tamper: false, pid: false };
        this.modIdx = 0; this.weatherIdx = Math.floor(Math.random() * WEATHERS.length);
        this.rollSecretGrind(); this.nextCustomer(true); this.startNextShot(0);
    }
}
