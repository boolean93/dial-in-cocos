import {
    _decorator, Button, Color, Component, Graphics, Label, Layers, Node,
    UITransform, Widget,
} from 'cc';
import { BEANS, MICRA_COLORS, STEPS, UPGRADE_LIST } from '../core/GameData';
import { GameState } from '../core/GameState';
import { SoundFX } from '../core/SoundFX';
import { WxBridge } from '../core/WxBridge';
import { EspressoBarController } from '../scene/EspressoBarController';

const { ccclass, property } = _decorator;

/**
 * Single-hand vertical WeChat Mini Game HUD (720×1280 portrait).
 * Automatically reserves top safe space for the WeChat capsule button and puts all
 * primary controls inside the bottom thumb zone (zero long-press copy popups).
 */
@ccclass('PortraitHUD')
export class PortraitHUD extends Component {
    @property(EspressoBarController)
    barCtrl: EspressoBarController | null = null;

    private topLbl: Label | null = null;
    private goalLbl: Label | null = null;
    private primaryLbl: Label | null = null;
    private subLbl: Label | null = null;
    private chartGfx: Graphics | null = null;
    private radarGfx: Graphics | null = null;
    private actionRow = new Node('ActionRow');
    private inspectorRow = new Node('InspectorRow');
    private toastLbl: Label | null = null;
    private toastT = 0;

    onLoad(): void {
        WxBridge.init();
        this.buildLayout();
        GameState.I.listeners.push(() => this.refresh());
        GameState.I.toastCb = (msg) => {
            if (!this.toastLbl) return;
            this.toastLbl.string = msg;
            this.toastLbl.node.active = true;
            this.toastT = 2.4;
        };
        this.refresh();
    }

    private setUILayer(n: Node): void {
        n.layer = Layers.Enum.UI_2D;
        for (const c of n.children) this.setUILayer(c);
    }

    private ensureUI(n: Node, w: number, h: number): UITransform {
        n.layer = Layers.Enum.UI_2D;
        const ut = n.getComponent(UITransform) || n.addComponent(UITransform);
        ut.setContentSize(w, h);
        return ut;
    }

    private addPanel(parent: Node, w: number, h: number, y: number, hex: string, alpha = 215): Node {
        const n = new Node('Panel');
        this.ensureUI(n, w, h);
        const g = n.addComponent(Graphics);
        const c = new Color().fromHEX(hex);
        c.a = alpha;
        g.fillColor = c;
        g.roundRect(-w / 2, -h / 2, w, h, 18);
        g.fill();
        g.strokeColor = new Color(216, 165, 93, 95);
        g.lineWidth = 2;
        g.roundRect(-w / 2, -h / 2, w, h, 18);
        g.stroke();
        n.setPosition(0, y, 0);
        parent.addChild(n);
        return n;
    }

    private addLabel(parent: Node, txt: string, size: number, hex: string, posY = 0, posX = 0): Label {
        const n = new Node('Label');
        n.layer = Layers.Enum.UI_2D;
        this.ensureUI(n, 640, size + 16);
        const l = n.addComponent(Label);
        l.string = txt;
        l.fontSize = size;
        l.lineHeight = size + 8;
        l.horizontalAlign = Label.HorizontalAlign.CENTER;
        l.verticalAlign = Label.VerticalAlign.CENTER;
        l.color = new Color().fromHEX(hex);
        n.setPosition(posX, posY, 0);
        parent.addChild(n);
        return l;
    }

    private addButton(parent: Node, txt: string, w: number, h: number, x: number, y: number, accent: boolean, onClick: () => void, onHold?: (down: boolean) => void): Node {
        const n = new Node('Btn');
        this.ensureUI(n, w, h);
        const g = n.addComponent(Graphics);
        g.fillColor = new Color().fromHEX(accent ? '#d8a55d' : '#1f1914');
        g.roundRect(-w / 2, -h / 2, w, h, 16);
        g.fill();
        g.strokeColor = new Color().fromHEX(accent ? '#f5d292' : '#4a3d31');
        g.lineWidth = 2;
        g.roundRect(-w / 2, -h / 2, w, h, 16);
        g.stroke();
        const lbl = this.addLabel(n, txt, 24, accent ? '#171008' : '#f4eee4', 0, 0);
        this.ensureUI(lbl.node, w - 12, h - 4);
        n.setPosition(x, y, 0);
        const btn = n.addComponent(Button);
        btn.transition = Button.Transition.SCALE;
        btn.zoomScale = 0.94;
        if (onHold) {
            n.on(Node.EventType.TOUCH_START, () => onHold(true));
            n.on(Node.EventType.TOUCH_END, () => onHold(false));
            n.on(Node.EventType.TOUCH_CANCEL, () => onHold(false));
        } else {
            n.on(Button.EventType.CLICK, () => { SoundFX.I.playClick(); onClick(); });
        }
        parent.addChild(n);
        return n;
    }

    private buildLayout(): void {
        const safeTop = WxBridge.getTopSafePx(1280);
        // Top header bar (clears WeChat capsule button!)
        const topPanel = this.addPanel(this.node, 684, 72, 640 - safeTop - 22, '#130f0c', 228);
        const tw = topPanel.addComponent(Widget);
        tw.isAlignTop = true; tw.top = Math.max(18, safeTop - 16);
        this.topLbl = this.addLabel(topPanel, 'DIAL IN · Day 1 · ¥0', 24, '#f0c988', 0, 0);

        // Goal / customer requirement pill
        const goalPanel = this.addPanel(this.node, 684, 64, 640 - safeTop - 102, '#18130f', 210);
        const gw = goalPanel.addComponent(Widget);
        gw.isAlignTop = true; gw.top = Math.max(100, safeTop + 66);
        this.goalLbl = this.addLabel(goalPanel, '本单目标', 21, '#f4eee4', 0, 0);

        // Toast label
        this.toastLbl = this.addLabel(this.node, '', 24, '#8ee3a2', 260, 0);
        const toastW = this.toastLbl.node.addComponent(Widget);
        toastW.isAlignTop = true; toastW.top = Math.max(176, safeTop + 142);
        this.toastLbl.node.active = false;

        // Bottom thumb dock (occupies lower ~30% of 720×1280 portrait screen!)
        const dock = this.addPanel(this.node, 696, 372, -424, '#130f0c', 238);
        const w = dock.addComponent(Widget);
        w.isAlignBottom = true; w.bottom = 24;

        this.primaryLbl = this.addLabel(dock, '01 · 称量咖啡豆', 28, '#f0c988', 138, 0);
        this.subLbl = this.addLabel(dock, '', 20, '#b0a292', 98, 0);

        this.inspectorRow.layer = Layers.Enum.UI_2D;
        this.inspectorRow.setPosition(0, 20, 0);
        dock.addChild(this.inspectorRow);

        this.actionRow.layer = Layers.Enum.UI_2D;
        this.actionRow.setPosition(0, -112, 0);
        dock.addChild(this.actionRow);

        // Vector chart node for Brew/Serve steps
        const chartN = new Node('Chart');
        this.ensureUI(chartN, 620, 120);
        this.chartGfx = chartN.addComponent(Graphics);
        chartN.setPosition(0, 20, 0);
        chartN.active = false;
        dock.addChild(chartN);

        const radarN = new Node('Radar');
        this.ensureUI(radarN, 220, 140);
        this.radarGfx = radarN.addComponent(Graphics);
        radarN.setPosition(-170, 20, 0);
        radarN.active = false;
        dock.addChild(radarN);

        this.setUILayer(this.node);
    }

    private clear(n: Node): void {
        n.removeAllChildren();
    }

    refresh(): void {
        const gs = GameState.I;
        const st = STEPS[gs.step];
        const ord = gs.currentCustomer();
        const ep = gs.estimateOrderPayout();

        if (this.topLbl) {
            this.topLbl.string = `Day ${gs.day} (${gs.dayCups}/3)  ·  ¥${gs.money}  ·  ${'♥'.repeat(Math.max(0, gs.hearts))}  ·  房租 ${gs.dayEarnings}/${gs.rentForDay(gs.day)}`;
        }
        if (this.goalLbl) {
            this.goalLbl.string = gs.orderMode
                ? `${ord.name}：${ord.desc}  |  预估 ¥${ep.low}–${ep.hi}`
                : `自由练习 · ${gs.currentWeather().name} ${gs.currentWeather().hum}%`;
        }
        if (this.primaryLbl) this.primaryLbl.string = `${st.en}  ·  ${st.title}`;
        this.clear(this.inspectorRow);
        this.clear(this.actionRow);
        if (this.chartGfx) this.chartGfx.node.active = gs.step === 6;
        if (this.radarGfx) this.radarGfx.node.active = gs.step === 7;

        if (gs.step === 0) {
            if (this.subLbl) this.subLbl.string = `${gs.currentBean().name}  ·  目标 ${gs.targetDose.toFixed(1)}g  ·  当前 ${gs.beanWeight.toFixed(1)}g`;
            BEANS.slice(0, 3).forEach((b, i) => {
                this.addButton(this.inspectorRow, b.roast, 180, 62, (i - 1) * 204, 0, gs.beanId === b.id, () => {
                    gs.beanId = b.id; gs.brewTemp = b.idealTemp; gs.emit();
                });
            });
            this.addButton(this.actionRow, '按住倒豆', 320, 84, -155, 0, true, () => {}, (down) => {
                if (!down && gs.pouringBeans && Math.abs(gs.beanWeight - gs.targetDose) <= 0.35 && !gs.perfectWeigh) {
                    gs.perfectWeigh = true; gs.toast('精准称豆! ×1.15', 'good');
                }
                gs.pouringBeans = down;
            });
            this.addButton(this.actionRow, '去磨粉 →', 260, 84, 165, 0, false, () => this.go(1));
        } else if (gs.step === 1) {
            if (this.subLbl) this.subLbl.string = `LAGOM GDS  ·  ${gs.burrMode === 'conical' ? '左 100mm 锥刀 (厚油脂)' : '右 102mm 平刀 (高纯净)'}  ·  刻度 ${gs.grindSetting.toFixed(1)}`;
            this.addButton(this.inspectorRow, '左 100mm 锥刀', 200, 60, -210, 0, gs.burrMode === 'conical', () => { gs.burrMode = 'conical'; gs.emit(); });
            this.addButton(this.inspectorRow, '右 102mm 平刀', 200, 60, 0, 0, gs.burrMode === 'flat', () => { gs.burrMode = 'flat'; gs.emit(); });
            this.addButton(this.inspectorRow, '细 -1', 88, 60, 160, 0, false, () => { gs.grindSetting = Math.max(1, gs.grindSetting - 1); gs.emit(); });
            this.addButton(this.inspectorRow, '粗 +1', 88, 60, 260, 0, false, () => { gs.grindSetting = Math.min(40, gs.grindSetting + 1); gs.emit(); });

            if (!gs.hopperLoaded && gs.grindProgress < 1) {
                this.addButton(this.actionRow, '① 倒豆进仓', 580, 84, 0, 0, true, () => { gs.pouringToHopper = true; });
            } else if (gs.grindProgress < 1) {
                this.addButton(this.actionRow, '② 开始研磨', 580, 84, 0, 0, true, () => { gs.isGrinding = true; SoundFX.I.startGrind(); });
            } else {
                this.addButton(this.actionRow, '✓ 拿去接粉 →', 580, 84, 0, 0, true, () => this.go(2));
            }
        } else if (gs.step === 2) {
            if (this.subLbl) this.subLbl.string = gs.dosedProgress < 1 ? '将粉倒入 58mm 无底粉碗' : `入碗 ${gs.basketDose.toFixed(1)}g`;
            this.addButton(this.inspectorRow, gs.useDosingRing ? '✓ 已装磁吸接粉环' : '装上磁吸接粉环', 320, 60, 0, 0, gs.useDosingRing, () => { gs.useDosingRing = !gs.useDosingRing; gs.emit(); });
            this.addButton(this.actionRow, gs.dosedProgress < 1 ? '倒入 58mm 粉碗' : '✓ 用布粉针 →', 580, 84, 0, 0, true, () => {
                if (gs.dosedProgress < 1) gs.pouringGrounds = true;
                else this.go(3);
            });
        } else if (gs.step === 3) {
            if (this.subLbl) this.subLbl.string = `手指在上方粉碗画圈破块 · 结块 ${gs.wdtClumpPct}%`;
            this.addButton(this.actionRow, '✓ 上布粉器 →', 580, 84, 0, 0, true, () => this.go(4));
        } else if (gs.step === 4) {
            if (this.subLbl) this.subLbl.string = `手指拖动旋平表面 · 平整度 ${gs.levelnessPct}%`;
            this.addButton(this.actionRow, '✓ 去压粉 →', 580, 84, 0, 0, true, () => this.go(5));
        } else if (gs.step === 5) {
            if (this.subLbl) this.subLbl.string = `按住压到 12–16 kg · 当前 ${gs.tampForceKg.toFixed(1)} kg`;
            if (!gs.tampDone) {
                this.addButton(this.actionRow, '按住垂直压粉', 580, 84, 0, 0, true, () => {}, (down) => {
                    if (down) gs.tampActive = true;
                    else if (gs.tampActive) {
                        gs.tampActive = false; gs.tampDone = true; SoundFX.I.playTamp();
                        const tilt = Math.hypot(gs.tampTiltX, gs.tampTiltY);
                        if (gs.tampForceKg >= 11.5 && gs.tampForceKg <= 16.5 && tilt <= 2.4) gs.perfectTamp = true;
                        gs.emit();
                    }
                });
            } else {
                this.addButton(this.actionRow, '✓ 扣上 Micra 去萃取 →', 580, 84, 0, 0, true, () => this.go(6));
            }
        } else if (gs.step === 6) {
            if (this.subLbl) this.subLbl.string = `${gs.pressure.toFixed(1)} bar · ${gs.yieldWeight.toFixed(1)}g · ${gs.flowRate.toFixed(2)} g/s · 通道 ${Math.round(gs.channelIndex * 100)}%`;
            if (!gs.brewing && !gs.brewDone) {
                this.addButton(this.inspectorRow, '全景', 130, 44, -145, 16, gs.brewCamMode === 'hero', () => {
                    gs.brewCamMode = 'hero'; this.barCtrl?.snapCameraForStep(6); gs.emit();
                });
                this.addButton(this.inspectorRow, '俯视', 130, 44, 0, 16, gs.brewCamMode === 'top', () => {
                    gs.brewCamMode = 'top'; this.barCtrl?.snapCameraForStep(6); gs.emit();
                });
                this.addButton(this.inspectorRow, '无底特写', 130, 44, 145, 16, gs.brewCamMode === 'close', () => {
                    gs.brewCamMode = 'close'; this.barCtrl?.snapCameraForStep(6); gs.emit();
                });
                MICRA_COLORS.forEach((mc, i) => {
                    this.addButton(this.inspectorRow, mc.name, 114, 48, (i - 2) * 124, -40, gs.meta.micraColor === mc.id, () => {
                        gs.meta.micraColor = mc.id; gs.saveMeta(); this.barCtrl?.applyMicraColor(); gs.emit();
                    });
                });
                this.addButton(this.actionRow, '▶ 拨动 Micra 萃取杆', 580, 84, 0, 0, true, () => { gs.resetBrewState(); gs.brewing = true; gs.livePressure = gs.maxPressure; SoundFX.I.startBrew(); gs.emit(); });
            } else if (gs.brewing) {
                this.addButton(this.actionRow, '救场 5.5', 148, 84, -225, 0, gs.livePressure < 7, () => { gs.livePressure = 5.5; });
                this.addButton(this.actionRow, '标准 9.0', 148, 84, -65, 0, gs.livePressure >= 7 && gs.livePressure <= 9.5, () => { gs.livePressure = 9.0; });
                this.addButton(this.actionRow, '■ 截流!', 260, 84, 155, 0, true, () => {
                    gs.brewing = false; gs.brewDone = true; SoundFX.I.stopBrew();
                    if (Math.abs(gs.yieldWeight - gs.targetYield) <= 1.8) gs.perfectCut = true;
                    gs.emit();
                });
            } else {
                this.addButton(this.actionRow, '端上吧台结算 →', 580, 84, 0, 0, true, () => this.go(7));
            }
        } else {
            const rep = gs.lastReport;
            if (this.subLbl && rep) this.subLbl.string = `${rep.score} 分 (${rep.grade}) · 1:${rep.ratio} · EY ${rep.ey}% · ${rep.okOrder ? `+¥${rep.earn}` : '未达标'}`;
            this.drawRadar(rep?.flavor || {});
            this.addButton(this.actionRow, gs.orderMode ? '接待下一位客人 →' : '再来一杯 →', 580, 84, 0, 0, true, () => {
                if (gs.orderMode) {
                    if (gs.gameOver) gs.restartCareer();
                    else if (gs.dayCups >= 3) {
                        if (gs.dayEarnings >= gs.rentForDay(gs.day)) {
                            gs.day++; gs.dayCups = 0; gs.dayEarnings = 0; gs.rollSecretGrind();
                            gs.toast(`Day ${gs.day} 开门！`, 'good');
                        } else gs.restartCareer();
                    }
                    gs.nextCustomer(true);
                }
                gs.startNextShot(0);
                this.barCtrl?.snapCameraForStep(0);
            });
        }
        // Quick upgrade button hint on step 0-7
        void UPGRADE_LIST;
    }

    private go(st: number): void {
        const gs = GameState.I;
        gs.step = st;
        if (st === 7) gs.computeCupReport();
        this.barCtrl?.snapCameraForStep(st);
        gs.emit();
    }

    private drawChart(): void {
        const g = this.chartGfx;
        if (!g || !g.node.active) return;
        g.clear();
        g.fillColor = new Color(16, 13, 10, 210);
        g.roundRect(-310, -60, 620, 120, 12);
        g.fill();
        const curve = GameState.I.shotCurve;
        if (curve.length < 2) return;
        const maxT = Math.max(30, curve[curve.length - 1].t + 1);
        const line = (col: string, fn: (p: any) => number) => {
            g.strokeColor = new Color().fromHEX(col);
            g.lineWidth = 3;
            curve.forEach((pt, idx) => {
                const x = -298 + (pt.t / maxT) * 596;
                const y = -50 + Math.max(0, Math.min(1, fn(pt))) * 100;
                if (idx === 0) g.moveTo(x, y); else g.lineTo(x, y);
            });
            g.stroke();
        };
        line('#e4a94f', (p) => p.p / 12);
        line('#6ec9dd', (p) => p.f / 4.5);
        line('#eae2d6', (p) => p.w / 55);
    }

    private drawRadar(flavor: Record<string, number>): void {
        const g = this.radarGfx;
        if (!g) return;
        g.clear();
        const keys = ['sweetness', 'body', 'bitterness', 'clarity', 'acidity'];
        const rad = 52;
        g.strokeColor = new Color(255, 255, 255, 45); g.lineWidth = 1.5;
        for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
            const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
            if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.close(); g.stroke();
        g.fillColor = new Color(216, 165, 93, 95); g.strokeColor = new Color(240, 201, 136, 255); g.lineWidth = 2.5;
        keys.forEach((k, i) => {
            const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
            const v = Math.max(0.12, Math.min(1, (flavor[k] || 50) / 100));
            const x = Math.cos(a) * rad * v, y = Math.sin(a) * rad * v;
            if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        });
        g.close(); g.fill(); g.stroke();
    }

    update(dt: number): void {
        if (this.toastT > 0) {
            this.toastT -= dt;
            if (this.toastT <= 0 && this.toastLbl) this.toastLbl.node.active = false;
        }
        const gs = GameState.I;
        if (!this.subLbl) return;
        if (gs.step === 0) {
            this.subLbl.string = `${gs.currentBean().name}  ·  目标 ${gs.targetDose.toFixed(1)}g  ·  当前 ${gs.beanWeight.toFixed(1)}g`;
        } else if (gs.step === 1 && gs.isGrinding) {
            this.subLbl.string = `研磨中 ${Math.round(gs.grindProgress * 100)}%  ·  刻度 ${gs.grindSetting.toFixed(1)}`;
        } else if (gs.step === 2 && gs.pouringGrounds) {
            this.subLbl.string = `倒粉入碗 ${Math.round(gs.dosedProgress * 100)}%`;
        } else if (gs.step === 3) {
            this.subLbl.string = `手指在上方粉碗画圈破块 · 结块 ${gs.wdtClumpPct}%`;
        } else if (gs.step === 4) {
            this.subLbl.string = `手指拖动旋平表面 · 平整度 ${gs.levelnessPct}%`;
        } else if (gs.step === 5 && gs.tampActive) {
            this.subLbl.string = `按住压到 12–16 kg · 当前 ${gs.tampForceKg.toFixed(1)} kg`;
        } else if (gs.step === 6 && gs.brewing) {
            this.subLbl.string = `${gs.pressure.toFixed(1)} bar · ${gs.yieldWeight.toFixed(1)}g · ${gs.flowRate.toFixed(2)} g/s · ${gs.lastStatus}`;
            this.drawChart();
        }
    }
}
