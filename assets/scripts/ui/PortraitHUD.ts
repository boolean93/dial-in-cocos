import {
    _decorator, Button, Color, Component, Graphics, Label, Layers, Node,
    ResolutionPolicy, resources, screen, Sprite, SpriteFrame, Texture2D,
    UITransform, view, Widget,
} from 'cc';
import { BEANS, MICRA_COLORS, STEPS, UPGRADE_LIST } from '../core/GameData';
import { GameState } from '../core/GameState';
import { SoundFX } from '../core/SoundFX';
import { WxBridge } from '../core/WxBridge';
import { EspressoBarController } from '../scene/EspressoBarController';

const { ccclass, property } = _decorator;

/**
 * Full-featured Specialty Café HUD for Cocos Creator 3.8.8.
 * - Responsive resolution policy: FIXED_WIDTH on portrait phone, FIXED_HEIGHT on desktop landscape!
 * - Real Nano Banana customer portraits, patience bar, 8-step progress strip
 * - Complete visual gauges: weigh sweet-spot bar, grind/dose progress, WDT X-ray heatmap,
 *   tamp 2D bubble level + force meter, live brew pressure/flow/yield bars + extraction chart,
 *   serve flavor radar with Chinese labels + receipt breakdown + coach advice, Shop modal!
 */
@ccclass('PortraitHUD')
export class PortraitHUD extends Component {
    @property(EspressoBarController)
    barCtrl: EspressoBarController | null = null;

    private portraitCache = new Map<string, SpriteFrame>();

    // Header & order card
    private topLbl: Label | null = null;
    private stepGfx: Graphics | null = null;
    private stepLabels: Label[] = [];
    private custSprite: Sprite | null = null;
    private custNameLbl: Label | null = null;
    private custDescLbl: Label | null = null;
    private patGfx: Graphics | null = null;
    private toastLbl: Label | null = null;
    private toastBg: Node | null = null;
    private toastT = 0;
    private muteLbl: Label | null = null;

    // Bottom dock
    private dock: Node | null = null;
    private primaryLbl: Label | null = null;
    private subLbl: Label | null = null;
    private meterGfx: Graphics | null = null;
    private bubbleGfx: Graphics | null = null;
    private chartGfx: Graphics | null = null;
    private radarGfx: Graphics | null = null;
    private radarLabels = new Node('RadarLabels');
    private inspectorRow = new Node('InspectorRow');
    private actionRow = new Node('ActionRow');

    // Shop modal
    private shopModal = new Node('ShopModal');
    private shopList = new Node('ShopList');
    private shopMoneyLbl: Label | null = null;

    private lastPortraitKey = '';

    onLoad(): void {
        WxBridge.init();
        this.applyResponsivePolicy();
        view.setResizeCallback(() => this.applyResponsivePolicy());
        this.preloadPortraits();
        this.buildLayout();

        GameState.I.listeners.push(() => this.refresh());
        GameState.I.toastCb = (msg, kind) => {
            if (!this.toastLbl || !this.toastBg) return;
            this.toastLbl.string = msg;
            this.toastLbl.color = new Color().fromHEX(kind === 'bad' ? '#f59b8a' : kind === 'warn' ? '#f5d292' : '#8ee3a2');
            this.toastBg.active = true;
            this.toastT = 2.4;
        };
        this.refresh();
    }

    private applyResponsivePolicy(): void {
        const ws = screen.windowSize;
        if (ws.width >= ws.height) {
            // Desktop landscape: keep full 720×1280 UI visible inside height without cropping!
            view.setDesignResolutionSize(720, 1280, ResolutionPolicy.FIXED_HEIGHT);
        } else {
            // Portrait mobile / WeChat Mini Game
            view.setDesignResolutionSize(720, 1280, ResolutionPolicy.FIXED_WIDTH);
        }
    }

    private preloadPortraits(): void {
        for (const key of ['portraits/cust_worker', 'portraits/cust_coder', 'portraits/cust_artist', 'portraits/cust_oldman']) {
            resources.load(`${key}/texture`, Texture2D, (err, tex) => {
                if (!err && tex) {
                    const f = new SpriteFrame();
                    f.texture = tex;
                    this.portraitCache.set(key, f);
                    if (key === GameState.I.currentCustomer().portraitKey) this.syncPortrait();
                } else {
                    console.warn('portrait load failed:', key, err);
                }
            });
        }
    }

    private syncPortrait(): void {
        if (!this.custSprite) return;
        const key = GameState.I.currentCustomer().portraitKey;
        const sf = this.portraitCache.get(key);
        if (sf && key !== this.lastPortraitKey) {
            this.custSprite.spriteFrame = sf;
            this.lastPortraitKey = key;
        } else if (sf && !this.custSprite.spriteFrame) {
            this.custSprite.spriteFrame = sf;
        }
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

    private addPanel(parent: Node, w: number, h: number, y: number, hex: string, alpha = 220, radius = 18): Node {
        const n = new Node('Panel');
        this.ensureUI(n, w, h);
        const g = n.addComponent(Graphics);
        const c = new Color().fromHEX(hex);
        c.a = alpha;
        g.fillColor = c;
        g.roundRect(-w / 2, -h / 2, w, h, radius);
        g.fill();
        g.strokeColor = new Color(216, 165, 93, 95);
        g.lineWidth = 1.8;
        g.roundRect(-w / 2, -h / 2, w, h, radius);
        g.stroke();
        n.setPosition(0, y, 0);
        parent.addChild(n);
        return n;
    }

    private addLabel(parent: Node, txt: string, size: number, hex: string, posY = 0, posX = 0, w = 640): Label {
        const n = new Node('Label');
        this.ensureUI(n, w, size + 16);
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

    private addButton(
        parent: Node, txt: string, w: number, h: number, x: number, y: number,
        accent: boolean, onClick: () => void, onHold?: (down: boolean) => void, fontSize = 22,
    ): Node {
        const n = new Node('Btn');
        this.ensureUI(n, w, h);
        const g = n.addComponent(Graphics);
        g.fillColor = new Color().fromHEX(accent ? '#d8a55d' : '#241c16');
        g.roundRect(-w / 2, -h / 2, w, h, 14);
        g.fill();
        g.strokeColor = new Color().fromHEX(accent ? '#f5d292' : '#584839');
        g.lineWidth = 1.8;
        g.roundRect(-w / 2, -h / 2, w, h, 14);
        g.stroke();
        const lbl = this.addLabel(n, txt, fontSize, accent ? '#171008' : '#f4eee4', 0, 0, w - 10);
        this.ensureUI(lbl.node, w - 10, h - 4);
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
        const safeTop = Math.max(18, WxBridge.getTopSafePx(1280) - 36);

        // 1. Top status bar (Day / Money / Hearts / Rent / Shop / Sound / Restart)
        const topPanel = this.addPanel(this.node, 696, 62, 600, '#130f0c', 232, 16);
        const tw = topPanel.addComponent(Widget);
        tw.isAlignTop = true; tw.top = safeTop;
        this.topLbl = this.addLabel(topPanel, 'Day 1 · ¥0 · ♥♥♥', 20, '#f0c988', 0, -96, 440);
        this.topLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.addButton(topPanel, '商店', 72, 42, 166, 0, false, () => this.openShop(), undefined, 19);
        const muteBtn = this.addButton(topPanel, '声', 54, 42, 236, 0, false, () => {
            const on = SoundFX.I.toggle();
            if (this.muteLbl) this.muteLbl.string = on ? '声' : '静';
        }, undefined, 19);
        this.muteLbl = muteBtn.getChildByName('Label')?.getComponent(Label) || null;
        this.addButton(topPanel, '重开', 66, 42, 302, 0, false, () => {
            GameState.I.restartCareer();
            this.barCtrl?.snapCameraForStep(0);
        }, undefined, 18);

        // 2. Compact 8-step progress strip (8 individually aligned labels!)
        const stepBar = this.addPanel(this.node, 696, 36, 540, '#16110d', 200, 12);
        const sw = stepBar.addComponent(Widget);
        sw.isAlignTop = true; sw.top = safeTop + 68;
        const sgN = new Node('StepGfx');
        this.ensureUI(sgN, 668, 28);
        this.stepGfx = sgN.addComponent(Graphics);
        stepBar.addChild(sgN);
        const bw = 668 / STEPS.length;
        this.stepLabels = STEPS.map((s, i) => {
            return this.addLabel(stepBar, s.short, 16, '#dfd3c3', 0, -334 + (i + 0.5) * bw, bw - 4);
        });

        // 3. Customer order card with REAL Nano Banana illustrated portrait + patience bar!
        const orderCard = this.addPanel(this.node, 696, 86, 470, '#1a140f', 222, 16);
        const ow = orderCard.addComponent(Widget);
        ow.isAlignTop = true; ow.top = safeTop + 110;
        const avBg = this.addPanel(orderCard, 66, 66, 0, '#2c221b', 255, 14);
        avBg.setPosition(-300, 0, 0);
        const avNode = new Node('Avatar');
        this.ensureUI(avNode, 62, 62);
        this.custSprite = avNode.addComponent(Sprite);
        this.custSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        avBg.addChild(avNode);
        this.custNameLbl = this.addLabel(orderCard, '', 20, '#f0c988', 16, 42, 570);
        this.custNameLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.custDescLbl = this.addLabel(orderCard, '', 18, '#ece4d8', -12, 42, 570);
        this.custDescLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        const patN = new Node('PatBar');
        this.ensureUI(patN, 570, 8);
        this.patGfx = patN.addComponent(Graphics);
        patN.setPosition(42, -32, 0);
        orderCard.addChild(patN);

        // 4. Toast banner
        this.toastBg = this.addPanel(this.node, 560, 48, 360, '#130f0c', 238, 14);
        const tbw = this.toastBg.addComponent(Widget);
        tbw.isAlignTop = true; tbw.top = safeTop + 206;
        this.toastLbl = this.addLabel(this.toastBg, '', 20, '#8ee3a2', 0, 0, 530);
        this.toastBg.active = false;

        // 5. Bottom Thumb Dock (fits cleanly on 720×1280 portrait AND desktop!)
        const dock = this.addPanel(this.node, 696, 408, -424, '#130f0c', 238, 20);
        const w = dock.addComponent(Widget);
        w.isAlignBottom = true; w.bottom = 18;
        this.dock = dock;

        this.primaryLbl = this.addLabel(dock, '01 · WEIGH · 称量咖啡豆', 26, '#f0c988', 164, 0, 650);
        this.subLbl = this.addLabel(dock, '', 19, '#c7b8a6', 128, 0, 650);

        const mN = new Node('MeterGfx');
        this.ensureUI(mN, 620, 32);
        this.meterGfx = mN.addComponent(Graphics);
        mN.setPosition(0, 88, 0);
        dock.addChild(mN);

        const bN = new Node('BubbleGfx');
        this.ensureUI(bN, 128, 128);
        this.bubbleGfx = bN.addComponent(Graphics);
        bN.setPosition(-210, 4, 0);
        bN.active = false;
        dock.addChild(bN);

        const cN = new Node('ChartGfx');
        this.ensureUI(cN, 620, 108);
        this.chartGfx = cN.addComponent(Graphics);
        cN.setPosition(0, 18, 0);
        cN.active = false;
        dock.addChild(cN);

        const rN = new Node('RadarGfx');
        this.ensureUI(rN, 220, 150);
        this.radarGfx = rN.addComponent(Graphics);
        rN.setPosition(-195, 16, 0);
        rN.active = false;
        dock.addChild(rN);

        this.radarLabels.setPosition(-195, 16, 0);
        this.radarLabels.active = false;
        dock.addChild(this.radarLabels);
        const rKeys = ['甜', '醇', '苦', '净', '酸'];
        rKeys.forEach((lbl, i) => {
            const a = Math.PI / 2 - (i / 5) * Math.PI * 2;
            this.addLabel(this.radarLabels, lbl, 16, '#f0c988', Math.sin(a) * 66, Math.cos(a) * 66, 44);
        });

        this.inspectorRow.setPosition(0, 18, 0);
        dock.addChild(this.inspectorRow);

        this.actionRow.setPosition(0, -124, 0);
        dock.addChild(this.actionRow);

        // 6. Shop Modal Overlay
        this.buildShopModal();
        this.setUILayer(this.node);
    }

    private buildShopModal(): void {
        this.ensureUI(this.shopModal, 720, 1280);
        const bg = new Node('ShopBg');
        this.ensureUI(bg, 720, 1280);
        const g = bg.addComponent(Graphics);
        g.fillColor = new Color(8, 6, 4, 210);
        g.rect(-360, -640, 720, 1280);
        g.fill();
        this.shopModal.addChild(bg);

        const card = this.addPanel(this.shopModal, 640, 780, 0, '#18130f', 250, 22);
        this.addLabel(card, '器具与豆单商店', 28, '#f0c988', 330, -80, 360);
        this.shopMoneyLbl = this.addLabel(card, '¥0', 26, '#8ee3a2', 330, 150, 180);
        this.shopList.setPosition(0, -10, 0);
        card.addChild(this.shopList);
        this.addButton(card, '关闭', 220, 60, 0, -330, false, () => { this.shopModal.active = false; });

        this.shopModal.active = false;
        this.node.addChild(this.shopModal);
    }

    private openShop(): void {
        const gs = GameState.I;
        if (this.shopMoneyLbl) this.shopMoneyLbl.string = `¥${gs.money}`;
        this.shopList.removeAllChildren();
        let y = 250;
        UPGRADE_LIST.forEach((u) => {
            const owned = !!gs.upgrades[u.id];
            const row = this.addPanel(this.shopList, 580, 64, y, '#241c16', 235, 12);
            const t = this.addLabel(row, `${u.name}  (${u.desc})`, 17, owned ? '#8ee3a2' : '#f4eee4', 0, -70, 400);
            t.horizontalAlign = Label.HorizontalAlign.LEFT;
            this.addButton(row, owned ? '已拥有' : `¥${u.cost}`, 120, 44, 210, 0, !owned && gs.money >= u.cost, () => {
                if (owned) return;
                if (gs.money < u.cost) { gs.toast(`余额不足，需 ¥${u.cost}`, 'bad'); return; }
                gs.money -= u.cost;
                gs.upgrades[u.id] = true;
                if (u.id === 'ring') gs.useDosingRing = true;
                if (u.id === 'screen') gs.usePuckScreen = true;
                if (u.id === 'rdt') gs.rdtSpray = true;
                SoundFX.I.playChime();
                gs.toast(`已购入 ${u.name}`, 'good');
                this.openShop();
                gs.emit();
            }, undefined, 18);
            y -= 74;
        });
        BEANS.filter((b) => b.unlockCost > 0).slice(0, 2).forEach((b) => {
            const owned = gs.meta.ownedBeans.includes(b.id);
            const row = this.addPanel(this.shopList, 580, 64, y, '#241c16', 235, 12);
            const t = this.addLabel(row, `${b.name}  (小费 +¥${b.tipBonus})`, 17, owned ? '#8ee3a2' : '#f4eee4', 0, -70, 400);
            t.horizontalAlign = Label.HorizontalAlign.LEFT;
            this.addButton(row, owned ? '已解锁' : `¥${b.unlockCost}`, 120, 44, 210, 0, !owned && gs.money >= b.unlockCost, () => {
                if (owned) return;
                if (gs.money < b.unlockCost) { gs.toast(`余额不足，需 ¥${b.unlockCost}`, 'bad'); return; }
                gs.money -= b.unlockCost;
                gs.meta.ownedBeans.push(b.id);
                gs.beanId = b.id;
                gs.saveMeta();
                SoundFX.I.playChime();
                gs.toast(`解锁 ${b.name}`, 'good');
                this.openShop();
                gs.emit();
            }, undefined, 18);
            y -= 74;
        });
        this.setUILayer(this.shopModal);
        this.shopModal.active = true;
    }

    refresh(): void {
        const gs = GameState.I;
        const st = STEPS[gs.step];
        const ord = gs.currentCustomer();
        const ep = gs.estimateOrderPayout();

        if (this.topLbl) {
            this.topLbl.string = `D${gs.day} (${gs.dayCups}/3)  ¥${gs.money}  ${'♥'.repeat(Math.max(0, gs.hearts))}  房租 ${gs.dayEarnings}/${gs.rentForDay(gs.day)}`;
        }
        if (this.custNameLbl) {
            this.custNameLbl.string = `${ord.name}  ·  预估 ¥${ep.low}–${ep.hi}  ·  ${gs.currentWeather().name}`;
        }
        if (this.custDescLbl) {
            this.custDescLbl.string = ord.desc;
        }
        this.syncPortrait();
        this.drawStepStrip();
        this.drawPatienceBar();

        if (this.primaryLbl) this.primaryLbl.string = `${st.en}  ·  ${st.title}`;
        this.inspectorRow.removeAllChildren();
        this.actionRow.removeAllChildren();
        if (this.chartGfx) this.chartGfx.node.active = gs.step === 6 && (gs.brewing || gs.brewDone);
        if (this.bubbleGfx) this.bubbleGfx.node.active = gs.step === 5;
        if (this.radarGfx) this.radarGfx.node.active = gs.step === 7;
        this.radarLabels.active = gs.step === 7;
        if (this.meterGfx) this.meterGfx.node.active = gs.step !== 6 || (!gs.brewing && !gs.brewDone);

        if (gs.step === 0) {
            this.updateSubLbl();
            const ownedBeans = BEANS.filter((b) => gs.meta.ownedBeans.includes(b.id)).slice(0, 4);
            const bw = Math.floor(600 / ownedBeans.length) - 10;
            ownedBeans.forEach((b, i) => {
                const x = (i - (ownedBeans.length - 1) / 2) * (bw + 10);
                this.addButton(this.inspectorRow, b.roast + (b.tipBonus ? ` +¥${b.tipBonus}` : ''), bw, 56, x, 0, gs.beanId === b.id, () => {
                    gs.beanId = b.id; gs.brewTemp = b.idealTemp; gs.emit();
                }, undefined, 19);
            });
            this.addButton(this.actionRow, '按住倒豆', 280, 82, -172, 0, true, () => {}, (down) => {
                if (!down && gs.pouringBeans && Math.abs(gs.beanWeight - gs.targetDose) <= 0.35 && !gs.perfectWeigh) {
                    gs.perfectWeigh = true; SoundFX.I.playChime(); gs.toast('精准称豆！小费 ×1.15', 'good');
                }
                gs.pouringBeans = down;
            }, 24);
            this.addButton(this.actionRow, '重称 -¥5', 142, 82, 54, 0, false, () => {
                gs.paidRedo(5, 0.05, '重称豆子', () => { gs.beanWeight = 0; gs.perfectWeigh = false; });
            }, undefined, 19);
            this.addButton(this.actionRow, '磨粉 →', 176, 82, 224, 0, false, () => {
                if (gs.beanWeight < 8) { gs.toast('先按住倒豆！', 'warn'); return; }
                this.go(1);
            }, undefined, 22);
        } else if (gs.step === 1) {
            this.updateSubLbl();
            this.addButton(this.inspectorRow, '左 100mm 锥刀', 216, 52, -186, 20, gs.burrMode === 'conical', () => { gs.burrMode = 'conical'; gs.emit(); }, undefined, 19);
            this.addButton(this.inspectorRow, '右 102mm 平刀', 216, 52, 46, 20, gs.burrMode === 'flat', () => { gs.burrMode = 'flat'; gs.emit(); }, undefined, 19);
            this.addButton(this.inspectorRow, gs.rdtSpray ? '✓ RDT' : 'RDT 喷水', 120, 52, 232, 20, gs.rdtSpray, () => {
                gs.rdtSpray = !gs.rdtSpray; gs.clumpBase = gs.rdtSpray ? 0.22 : 0.45; gs.emit();
            }, undefined, 18);
            this.addButton(this.inspectorRow, '细 -2', 132, 48, -220, -40, false, () => { gs.grindSetting = Math.max(1, +(gs.grindSetting - 2).toFixed(1)); gs.emit(); }, undefined, 19);
            this.addButton(this.inspectorRow, '细 -0.5', 132, 48, -74, -40, false, () => { gs.grindSetting = Math.max(1, +(gs.grindSetting - 0.5).toFixed(1)); gs.emit(); }, undefined, 19);
            this.addButton(this.inspectorRow, '粗 +0.5', 132, 48, 74, -40, false, () => { gs.grindSetting = Math.min(40, +(gs.grindSetting + 0.5).toFixed(1)); gs.emit(); }, undefined, 19);
            this.addButton(this.inspectorRow, '粗 +2', 132, 48, 220, -40, false, () => { gs.grindSetting = Math.min(40, +(gs.grindSetting + 2).toFixed(1)); gs.emit(); }, undefined, 19);

            if (!gs.hopperLoaded && gs.grindProgress < 1) {
                this.addButton(this.actionRow, '① 倒豆进仓', 580, 82, 0, 0, true, () => { gs.pouringToHopper = true; }, undefined, 24);
            } else if (gs.grindProgress < 1) {
                this.addButton(this.actionRow, '② 开始研磨', 580, 82, 0, 0, true, () => { gs.isGrinding = true; SoundFX.I.startGrind(); }, undefined, 24);
            } else {
                this.addButton(this.actionRow, '✓ 拿去接粉 →', 580, 82, 0, 0, true, () => this.go(2), undefined, 24);
            }
        } else if (gs.step === 2) {
            this.updateSubLbl();
            this.addButton(this.inspectorRow, gs.useDosingRing ? '✓ 已装磁吸接粉环' : '装上磁吸接粉环', 320, 58, 0, 0, gs.useDosingRing, () => {
                gs.useDosingRing = !gs.useDosingRing; gs.emit();
            }, undefined, 20);
            this.addButton(this.actionRow, gs.dosedProgress < 1 ? '倒入 58mm 粉碗' : '✓ 用布粉针打散 →', 580, 82, 0, 0, true, () => {
                if (gs.dosedProgress < 1) gs.pouringGrounds = true;
                else this.go(3);
            }, undefined, 24);
        } else if (gs.step === 3) {
            this.updateSubLbl();
            this.addButton(this.inspectorRow, gs.wdtXray ? '✓ 退出透视热力图' : '开启透视热力图', 260, 56, -142, 0, gs.wdtXray, () => {
                gs.wdtXray = !gs.wdtXray; gs.emit();
            }, undefined, 19);
            this.addButton(this.inspectorRow, '一键细布粉', 220, 56, 142, 0, false, () => {
                for (let k = 0; k < 6; k++) gs.applyWdtAt(Math.cos(k) * 0.45, Math.sin(k) * 0.45, 0.9);
                SoundFX.I.playRustle();
                gs.emit();
            }, undefined, 19);
            this.addButton(this.actionRow, '✓ 上布粉器整平 →', 580, 82, 0, 0, true, () => this.go(4), undefined, 24);
        } else if (gs.step === 4) {
            this.updateSubLbl();
            this.addButton(this.inspectorRow, '轻旋整平 +25%', 320, 58, 0, 0, false, () => {
                gs.applyDistributor(0.28); SoundFX.I.playRustle(); gs.emit();
            }, undefined, 20);
            this.addButton(this.actionRow, '✓ 去垂直压粉 →', 580, 82, 0, 0, true, () => this.go(5), undefined, 24);
        } else if (gs.step === 5) {
            this.updateSubLbl();
            this.addButton(this.inspectorRow, gs.usePuckScreen ? '✓ 已放二次分水网' : '放上二次分水网', 270, 56, 110, 12, gs.usePuckScreen, () => {
                gs.usePuckScreen = !gs.usePuckScreen; gs.emit();
            }, undefined, 19);
            if (!gs.tampDone) {
                this.addButton(this.actionRow, '按住垂直压粉 (12–16 kg)', 580, 82, 0, 0, true, () => {}, (down) => {
                    if (down) gs.tampActive = true;
                    else if (gs.tampActive) {
                        gs.tampActive = false; gs.tampDone = true; SoundFX.I.playTamp();
                        const tilt = Math.hypot(gs.tampTiltX, gs.tampTiltY);
                        if (gs.tampForceKg >= 11.5 && gs.tampForceKg <= 16.5 && tilt <= 2.4) {
                            gs.perfectTamp = true; gs.toast('水平垂直压粉！小费 ×1.20', 'good');
                        } else if (tilt > 2.4) {
                            gs.toast(`略偏 (${tilt.toFixed(1)}°)，小心通道！`, 'warn');
                        }
                        gs.emit();
                    }
                }, 23);
            } else {
                this.addButton(this.actionRow, '✓ 扣上 Linea Micra 去萃取 →', 580, 82, 0, 0, true, () => this.go(6), undefined, 23);
            }
        } else if (gs.step === 6) {
            this.updateSubLbl();
            if (!gs.brewing && !gs.brewDone) {
                this.addButton(this.inspectorRow, '无底特写', 148, 44, -170, 22, gs.brewCamMode === 'low', () => {
                    gs.brewCamMode = 'low'; this.barCtrl?.snapCameraForStep(6); gs.emit();
                }, undefined, 18);
                this.addButton(this.inspectorRow, '俯视', 120, 44, 0, 22, gs.brewCamMode === 'top', () => {
                    gs.brewCamMode = 'top'; this.barCtrl?.snapCameraForStep(6); gs.emit();
                }, undefined, 18);
                this.addButton(this.inspectorRow, '全景', 120, 44, 155, 22, gs.brewCamMode === 'hero', () => {
                    gs.brewCamMode = 'hero'; this.barCtrl?.snapCameraForStep(6); gs.emit();
                }, undefined, 18);
                MICRA_COLORS.forEach((mc, i) => {
                    this.addButton(this.inspectorRow, mc.name, 114, 46, (i - 2) * 124, -36, gs.meta.micraColor === mc.id, () => {
                        gs.meta.micraColor = mc.id; gs.saveMeta(); this.barCtrl?.applyMicraColor(); gs.emit();
                    }, undefined, 18);
                });
                this.addButton(this.actionRow, '▶ 拨动 Micra 萃取杆', 580, 82, 0, 0, true, () => {
                    gs.resetBrewState(); gs.brewing = true; gs.livePressure = gs.maxPressure; SoundFX.I.startBrew(); gs.emit();
                }, undefined, 24);
            } else if (gs.brewing) {
                this.addButton(this.actionRow, '救场 5.5', 148, 82, -225, 0, gs.livePressure < 7, () => { gs.livePressure = 5.5; gs.emit(); }, undefined, 20);
                this.addButton(this.actionRow, '标准 9.0', 148, 82, -65, 0, gs.livePressure >= 7 && gs.livePressure <= 9.5, () => { gs.livePressure = 9.0; gs.emit(); }, undefined, 20);
                this.addButton(this.actionRow, '■ 截流!', 260, 82, 155, 0, true, () => {
                    gs.brewing = false; gs.brewDone = true; SoundFX.I.stopBrew();
                    if (Math.abs(gs.yieldWeight - gs.targetYield) <= 1.8) {
                        gs.perfectCut = true; gs.toast('卡点截流！小费 ×1.25', 'good');
                    }
                    gs.emit();
                }, undefined, 24);
            } else {
                this.addButton(this.actionRow, '重萃 -¥12', 165, 82, -210, 0, false, () => {
                    gs.paidRedo(12, 0.08, '重新萃取', () => gs.resetBrewState());
                }, undefined, 20);
                this.addButton(this.actionRow, '端上吧台结算 →', 395, 82, 95, 0, true, () => this.go(7), undefined, 23);
            }
        } else {
            const rep = gs.lastReport;
            if (rep) {
                this.drawRadar(rep.flavor);
                const status = rep.okOrder ? `成交 +¥${rep.earn}` : `未达标 (${rep.fails.join('/')})`;
                if (this.subLbl) {
                    this.subLbl.string = `${rep.score} 分 (${rep.grade}) · 1:${rep.ratio} · EY ${rep.ey}% · ${status}`;
                }
                const lines = [...rep.lines.slice(0, 3), rep.advice].join('\n');
                const txt = this.addLabel(this.inspectorRow, lines, 17, '#ece2d5', 0, 128, 360);
                txt.horizontalAlign = Label.HorizontalAlign.LEFT;
                this.ensureUI(txt.node, 360, 130);
            }
            const nextLabel = gs.gameOver ? '生意歇业 · 重开生涯' : (gs.dayCups >= 3 ? (gs.dayEarnings >= gs.rentForDay(gs.day) ? `房租达标！进入 Day ${gs.day + 1}` : '房租未够 · 重开') : '接待下一位客人 →');
            this.addButton(this.actionRow, gs.orderMode ? nextLabel : '再来一杯 →', 580, 82, 0, 0, true, () => {
                if (gs.orderMode) {
                    if (gs.gameOver) gs.restartCareer();
                    else if (gs.dayCups >= 3) {
                        if (gs.dayEarnings >= gs.rentForDay(gs.day)) {
                            gs.day++; gs.dayCups = 0; gs.dayEarnings = 0; gs.rollSecretGrind();
                            gs.toast(`Day ${gs.day} 开门营业！`, 'good');
                        } else gs.restartCareer();
                    }
                    gs.nextCustomer(true);
                }
                gs.startNextShot(0);
                this.barCtrl?.snapCameraForStep(0);
            }, undefined, 23);
        }

        if (this.dock) this.setUILayer(this.dock);
        this.drawMeters();
        this.drawBubbleLevel();
        if (gs.step === 6 && (gs.brewing || gs.brewDone)) this.drawChart();
    }

    private go(st: number): void {
        const gs = GameState.I;
        gs.step = st;
        if (st === 7) gs.computeCupReport();
        this.barCtrl?.snapCameraForStep(st);
        gs.emit();
    }

    private updateSubLbl(): void {
        if (!this.subLbl) return;
        const gs = GameState.I;
        if (gs.step === 0) this.subLbl.string = `${gs.currentBean().name} · 目标 ${gs.targetDose.toFixed(1)}g · 当前 ${gs.beanWeight.toFixed(1)}g`;
        else if (gs.step === 1) this.subLbl.string = gs.isGrinding ? `研磨中 ${Math.round(gs.grindProgress * 100)}% · 刻度 ${gs.grindSetting.toFixed(1)}` : `LAGOM GDS · ${gs.burrMode === 'conical' ? '左 100mm 锥刀' : '右 102mm 平刀'} · 刻度 ${gs.grindSetting.toFixed(1)}`;
        else if (gs.step === 2) this.subLbl.string = gs.dosedProgress < 1 ? `接粉入 58mm 粉碗 · ${Math.round(gs.dosedProgress * 100)}%` : `入碗 ${gs.basketDose.toFixed(1)}g`;
        else if (gs.step === 3) this.subLbl.string = `在上方粉碗画圈破块 · 结块 ${gs.wdtClumpPct}% · 均匀 ${gs.wdtEvennessPct}%`;
        else if (gs.step === 4) this.subLbl.string = `拖动旋平表面 · 平整度 ${gs.levelnessPct}%`;
        else if (gs.step === 5) this.subLbl.string = `按住压到 12–16 kg · 当前 ${gs.tampForceKg.toFixed(1)} kg · 倾角 ${Math.hypot(gs.tampTiltX, gs.tampTiltY).toFixed(1)}°`;
        else if (gs.step === 6) this.subLbl.string = `${gs.pressure.toFixed(1)} bar · ${gs.yieldWeight.toFixed(1)}/${gs.targetYield}g · ${gs.flowRate.toFixed(2)} g/s · ${gs.lastStatus}`;
    }

    private drawStepStrip(): void {
        const g = this.stepGfx;
        if (!g) return;
        const gs = GameState.I;
        g.clear();
        const bw = 668 / STEPS.length;
        STEPS.forEach((s, i) => {
            const x = -334 + i * bw + 3;
            g.fillColor = new Color().fromHEX(i === gs.step ? '#d8a55d' : i < gs.step ? '#355c3e' : '#261f19');
            g.roundRect(x, -11, bw - 6, 22, 6);
            g.fill();
            const lb = this.stepLabels[i];
            if (lb) {
                lb.string = s.short;
                lb.color = new Color().fromHEX(i === gs.step ? '#171008' : i < gs.step ? '#a9e6b8' : '#b7a999');
            }
        });
    }

    private drawPatienceBar(): void {
        const g = this.patGfx;
        if (!g) return;
        const p = Math.max(0, Math.min(1, GameState.I.patience));
        g.clear();
        g.fillColor = new Color(255, 255, 255, 28);
        g.roundRect(-285, -3.5, 570, 7, 3.5);
        g.fill();
        g.fillColor = new Color().fromHEX(p > 0.5 ? '#6dc287' : p > 0.25 ? '#e4a94f' : '#e05b4d');
        g.roundRect(-285, -3.5, 570 * p, 7, 3.5);
        g.fill();
    }

    private drawMeters(): void {
        const g = this.meterGfx;
        if (!g || !g.node.active) return;
        const gs = GameState.I;
        g.clear();
        const bar = (val: number, max: number, sweetMin?: number, sweetMax?: number) => {
            g.fillColor = new Color(34, 28, 22, 235);
            g.roundRect(-290, -10, 580, 20, 10);
            g.fill();
            if (sweetMin !== undefined && sweetMax !== undefined) {
                const sx = -290 + (sweetMin / max) * 580;
                const sw = ((sweetMax - sweetMin) / max) * 580;
                g.fillColor = new Color(109, 194, 135, 110);
                g.rect(sx, -10, sw, 20);
                g.fill();
            }
            const pct = Math.max(0, Math.min(1, val / max));
            const inSweet = sweetMin !== undefined && sweetMax !== undefined && val >= sweetMin && val <= sweetMax;
            g.fillColor = new Color().fromHEX(inSweet ? '#7fe09a' : '#d8a55d');
            g.roundRect(-290, -10, Math.max(10, 580 * pct), 20, 10);
            g.fill();
        };
        if (gs.step === 0) bar(gs.beanWeight, 24, gs.targetDose - 0.35, gs.targetDose + 0.35);
        else if (gs.step === 1) bar(gs.grindProgress * 100, 100);
        else if (gs.step === 2) bar(gs.dosedProgress * 100, 100);
        else if (gs.step === 3) bar(100 - gs.wdtClumpPct, 100, 82, 100);
        else if (gs.step === 4) bar(gs.levelnessPct, 100, 85, 100);
        else if (gs.step === 5) bar(gs.tampForceKg, 22, 12, 16);
    }

    private drawBubbleLevel(): void {
        const g = this.bubbleGfx;
        if (!g || !g.node.active) return;
        const gs = GameState.I;
        g.clear();
        g.fillColor = new Color(20, 16, 13, 235);
        g.circle(0, 0, 52); g.fill();
        g.strokeColor = new Color(109, 194, 135, 140); g.lineWidth = 2;
        g.circle(0, 0, 18); g.stroke();
        g.strokeColor = new Color(255, 255, 255, 45); g.lineWidth = 1.2;
        g.moveTo(-48, 0); g.lineTo(48, 0); g.stroke();
        g.moveTo(0, -48); g.lineTo(0, 48); g.stroke();
        const bx = (gs.tampDone ? gs.tampTiltX / 5.8 : gs.bubbleX) * 34;
        const by = (gs.tampDone ? gs.tampTiltY / 4.8 : gs.bubbleY) * 34;
        const ok = Math.hypot(bx, by) <= 18;
        g.fillColor = new Color().fromHEX(ok ? '#7fe09a' : '#f2927d');
        g.circle(bx, by, 9); g.fill();
    }

    private drawChart(): void {
        const g = this.chartGfx;
        if (!g || !g.node.active) return;
        const gs = GameState.I;
        const ord = gs.currentCustomer();
        g.clear();
        g.fillColor = new Color(16, 13, 10, 220);
        g.roundRect(-310, -54, 620, 108, 12);
        g.fill();
        // Shaded customer target yield band (white/green)
        const yMin = -44 + Math.max(0, Math.min(1, ord.minYield / 55)) * 88;
        const yMax = -44 + Math.max(0, Math.min(1, ord.maxYield / 55)) * 88;
        g.fillColor = new Color(109, 194, 135, 42);
        g.rect(-298, yMin, 596, Math.max(4, yMax - yMin));
        g.fill();

        const curve = gs.shotCurve;
        if (curve.length < 2) return;
        const maxT = Math.max(30, curve[curve.length - 1].t + 1);
        const line = (col: string, fn: (p: any) => number) => {
            g.strokeColor = new Color().fromHEX(col);
            g.lineWidth = 3;
            curve.forEach((pt, idx) => {
                const x = -298 + (pt.t / maxT) * 596;
                const y = -44 + Math.max(0, Math.min(1, fn(pt))) * 88;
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
        const rad = 50;
        g.strokeColor = new Color(255, 255, 255, 45); g.lineWidth = 1.4;
        for (let i = 0; i < 5; i++) {
            const a = Math.PI / 2 - (i / 5) * Math.PI * 2;
            const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
            if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.close(); g.stroke();
        g.fillColor = new Color(216, 165, 93, 98); g.strokeColor = new Color(240, 201, 136, 255); g.lineWidth = 2.4;
        keys.forEach((k, i) => {
            const a = Math.PI / 2 - (i / 5) * Math.PI * 2;
            const v = Math.max(0.12, Math.min(1, (flavor[k] || 50) / 100));
            const x = Math.cos(a) * rad * v, y = Math.sin(a) * rad * v;
            if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        });
        g.close(); g.fill(); g.stroke();
    }

    update(dt: number): void {
        if (this.toastT > 0) {
            this.toastT -= dt;
            if (this.toastT <= 0 && this.toastBg) this.toastBg.active = false;
        }
        this.drawPatienceBar();
        this.updateSubLbl();
        const gs = GameState.I;
        if (gs.step !== 6) this.drawMeters();
        if (gs.step === 5) this.drawBubbleLevel();
        if (gs.step === 6 && gs.brewing) this.drawChart();
    }
}
