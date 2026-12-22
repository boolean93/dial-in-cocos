export interface BeanDef {
    id: string;
    name: string;
    roast: string;
    roastVal: number;
    sweetGrind: number;
    idealTemp: number;
    cremaFactor: number;
    acidityBase: number;
    bitterBase: number;
    bodyBase: number;
    sweetBase: number;
    color: string;
    groundsColor: string;
    desc: string;
    idealAge: number;
    stamp: string;
    unlockCost: number;
    tipBonus: number;
}

export interface WeatherDef {
    name: string;
    hum: number;
    shift: number;
    note: string;
}

export interface DailyModDef {
    id: string;
    name: string;
    tipMult: number;
    patMult: number;
    tempOff: number;
}

export interface CustomerDef {
    id: string;
    name: string;
    portraitKey: string;
    desc: string;
    quote: string;
    reqs: string[];
    patienceSec: number;
    drink: 'espresso' | 'americano' | 'longblack';
    temp: 'hot' | 'ice';
    minScore: number;
    minYield: number;
    maxYield: number;
    maxCh: number;
    minCrema: number;
}

export const STEPS = [
    { id: 0, short: '称豆', en: '01 · WEIGH', title: '称量咖啡豆' },
    { id: 1, short: '磨粉', en: '02 · GRIND', title: '调节研磨度' },
    { id: 2, short: '接粉', en: '03 · DOSE', title: '接粉入碗' },
    { id: 3, short: '布粉针', en: '04 · WDT', title: '布粉针打散' },
    { id: 4, short: '布粉器', en: '05 · LEVEL', title: '布粉器整平' },
    { id: 5, short: '压粉', en: '06 · TAMP', title: '垂直压粉' },
    { id: 6, short: '萃取', en: '07 · BREW', title: 'Linea Micra 萃取' },
    { id: 7, short: '出杯', en: '08 · SERVE', title: '出杯结算' },
] as const;

export const BEANS: BeanDef[] = [
    { id: 'ethiopia', name: '耶加雪菲 · 浅烘', roast: '浅烘', roastVal: 0.25, sweetGrind: 14.5, idealTemp: 94.0, cremaFactor: 0.74, acidityBase: 0.78, bitterBase: 0.30, bodyBase: 0.56, sweetBase: 0.72, color: '#583721', groundsColor: '#4c2d17', desc: '柑橘 · 白花 · 需更细高温', idealAge: 10, stamp: '佛手柑白花', unlockCost: 0, tipBonus: 0 },
    { id: 'colombia', name: '哥伦比亚 · 中烘', roast: '中烘', roastVal: 0.55, sweetGrind: 18.0, idealTemp: 92.5, cremaFactor: 1.02, acidityBase: 0.50, bitterBase: 0.48, bodyBase: 0.74, sweetBase: 0.80, color: '#3d2414', groundsColor: '#331c0e', desc: '焦糖 · 坚果 · 均衡甜感', idealAge: 7, stamp: '焦糖烤坚果', unlockCost: 0, tipBonus: 0 },
    { id: 'blend', name: '经典拼配 · 深烘', roast: '深烘', roastVal: 0.88, sweetGrind: 21.5, idealTemp: 90.0, cremaFactor: 1.32, acidityBase: 0.26, bitterBase: 0.68, bodyBase: 0.92, sweetBase: 0.66, color: '#26140a', groundsColor: '#1e0f07', desc: '黑巧 · 奶油 · 超厚油脂', idealAge: 5, stamp: '熔岩黑巧', unlockCost: 0, tipBonus: 0 },
    { id: 'brazil', name: '巴西黄波旁 · 中深', roast: '中深', roastVal: 0.70, sweetGrind: 19.8, idealTemp: 91.5, cremaFactor: 1.18, acidityBase: 0.34, bitterBase: 0.50, bodyBase: 0.84, sweetBase: 0.88, color: '#321c0e', groundsColor: '#281509', desc: '太妃 · 榛果 · 高甜暴击', idealAge: 8, stamp: '太妃榛果', unlockCost: 65, tipBonus: 12 },
    { id: 'kenya', name: '肯尼亚 AA · 浅中', roast: '浅中', roastVal: 0.36, sweetGrind: 15.6, idealTemp: 93.8, cremaFactor: 0.82, acidityBase: 0.84, bitterBase: 0.32, bodyBase: 0.68, sweetBase: 0.79, color: '#4f2e19', groundsColor: '#3e2212', desc: '黑加仑 · 西柚 · 果汁感', idealAge: 11, stamp: '黑加仑果汁', unlockCost: 110, tipBonus: 22 },
    { id: 'geisha', name: '巴拿马瑰夏 · 浅烘', roast: '浅烘', roastVal: 0.18, sweetGrind: 13.8, idealTemp: 94.8, cremaFactor: 0.70, acidityBase: 0.88, bitterBase: 0.22, bodyBase: 0.54, sweetBase: 0.92, color: '#643f26', groundsColor: '#4e2f19', desc: '茉莉 · 蜜桃 · VIP高溢价', idealAge: 12, stamp: '茉莉蜜桃', unlockCost: 190, tipBonus: 38 },
    { id: 'jamaica', name: '牙买加蓝山 · 中烘', roast: '中烘', roastVal: 0.50, sweetGrind: 17.5, idealTemp: 92.5, cremaFactor: 1.08, acidityBase: 0.55, bitterBase: 0.40, bodyBase: 0.82, sweetBase: 0.94, color: '#382112', groundsColor: '#2c180c', desc: '奶油坚果 · 丝滑零杂味', idealAge: 9, stamp: '皇家蓝山', unlockCost: 260, tipBonus: 55 },
];

export const WEATHERS: WeatherDef[] = [
    { name: '干冷晴天', hum: 26, shift: -2.6, note: '干燥静电强 · 最佳刻度偏细' },
    { name: '微阴舒适', hum: 48, shift: 0.0, note: '标准湿度' },
    { name: '梅雨高湿', hum: 79, shift: 2.4, note: '高湿易抱团 · 需调粗' },
    { name: '雷雨低压', hum: 84, shift: 3.2, note: '极端高湿 · 需调粗' },
];

export const DAILY_MODS: DailyModDef[] = [
    { id: 'normal', name: '常规营业', tipMult: 1.0, patMult: 1.0, tempOff: 0.0 },
    { id: 'rush', name: '早高峰翻倍', tipMult: 1.35, patMult: 1.25, tempOff: 0.0 },
    { id: 'cold', name: '锅炉偏凉', tipMult: 1.2, patMult: 1.0, tempOff: -1.5 },
    { id: 'vip', name: '评论家日', tipMult: 1.5, patMult: 1.1, tempOff: 0.0 },
];

export const CUSTOMERS: CustomerDef[] = [
    { id: 'worker', name: '赶早八打工人', portraitKey: 'portraits/cust_worker', desc: '热美式 110–140ml · ≥74分', quote: '早高峰地铁挤爆了，快给我来杯热美式续命！110–140ml，≥74 分就行。', reqs: ['热美式', '水量 110–140ml', '评分 ≥ 74'], patienceSec: 135, drink: 'americano', temp: 'hot', minScore: 74, minYield: 28, maxYield: 46, maxCh: 40, minCrema: 0 },
    { id: 'coder', name: '熬夜程序猿', portraitKey: 'portraits/cust_coder', desc: '短萃浓缩 24–32g · ≥74分', quote: 'Bug 改到凌晨四点，整杯短萃 Ristretto！液重控制在 24–32g 够浓就行，≥74 分！', reqs: ['短萃浓缩', '截流 24–32g', '评分 ≥ 74'], patienceSec: 130, drink: 'espresso', temp: 'hot', minScore: 74, minYield: 24, maxYield: 32, maxCh: 35, minCrema: 0 },
    { id: 'artist', name: '澳式长黑控', portraitKey: 'portraits/cust_artist', desc: '热 Long Black · 先水后液 · ≥78分', quote: '要正宗澳式 Long Black，必须先放热水再萃浓缩保留油脂，≥78 分。', reqs: ['Long Black', '先水后液', '评分 ≥ 78'], patienceSec: 145, drink: 'longblack', temp: 'hot', minScore: 78, minYield: 28, maxYield: 44, maxCh: 28, minCrema: 0 },
    { id: 'oldman', name: '重度油脂老饕', portraitKey: 'portraits/cust_oldman', desc: '浓缩 Crema ≥ 5.5mm · ≥78分', quote: '老派意式就要厚实虎斑油脂！建议选左侧 100mm 锥刀，Crema ≥ 5.5mm，≥78 分。', reqs: ['意式浓缩', 'Crema ≥ 5.5mm', '评分 ≥ 78'], patienceSec: 150, drink: 'espresso', temp: 'hot', minScore: 78, minYield: 28, maxYield: 42, maxCh: 26, minCrema: 5.5 },
];

export const MICRA_COLORS = [
    { id: 'white', name: '奶白', hex: '#eee9e0' },
    { id: 'red', name: '法拉利红', hex: '#b82d25' },
    { id: 'blue', name: '天空蓝', hex: '#5f89ac' },
    { id: 'black', name: '曜石黑', hex: '#1d1d20' },
    { id: 'steel', name: '拉丝钢', hex: '#b4b7bc' },
];

export const UPGRADE_LIST = [
    { id: 'rdt', name: '金属 RDT 喷瓶', cost: 45, desc: '自动降低磨粉结块与静电' },
    { id: 'ring', name: '磁吸接粉环', cost: 55, desc: '默认装环，接粉零撒粉' },
    { id: 'screen', name: '58.5mm 二次分水网', cost: 75, desc: '压粉默认启用，显著降低通道效应' },
    { id: 'tamper', name: '定力恒压压粉锤', cost: 95, desc: '自动稳定压粉倾角与力度' },
    { id: 'pid', name: '精密 PID 稳压模块', cost: 120, desc: '评分 +3，甜感与萃取稳定度提升' },
];
