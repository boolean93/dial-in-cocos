import {
    _decorator, assetManager, Camera, Color, Component, DirectionalLight,
    EffectAsset, EventTouch, input, Input, instantiate, Layers, Material,
    MeshRenderer, Node, Prefab, primitives, utils, Vec3,
} from 'cc';
import { MICRA_COLORS } from '../core/GameData';
import { GameState } from '../core/GameState';
import { SoundFX } from '../core/SoundFX';
import { BookooDisplay } from '../core/BookooDisplay';

const { ccclass, property } = _decorator;

/**
 * Main 3D Espresso Bar Controller for Cocos Creator 3.8 (WeChat Mini Game Portrait-First).
 * Loads all 11 Blender 5.0 .glb models from the `bundle_models` subpackage to keep
 * the WeChat main package strictly under 4 MB.
 */
@ccclass('EspressoBarController')
export class EspressoBarController extends Component {
    @property(Camera)
    mainCam: Camera | null = null;

    private stageWeigh = new Node('StageWeigh');
    private stageGrind = new Node('StageGrind');
    private stagePrep = new Node('StagePrep');
    private stageBrew = new Node('StageBrew');
    private stageServe = new Node('StageServe');

    private bookooWeigh = new BookooDisplay();
    private bookooBrew = new BookooDisplay();

    private gearScaleW: Node | null = null;
    private gearBoat: Node | null = null;
    private gearGrinder: Node | null = null;
    private gearDosingCup: Node | null = null;
    private gearPfPrep: Node | null = null;
    private gearPrepCupPivot = new Node('PrepCupPivot');
    private gearWdt: Node | null = null;
    private gearDist: Node | null = null;
    private gearTamper: Node | null = null;
    private gearMicra: Node | null = null;
    private gearScaleBrew: Node | null = null;
    private gearCupBrew: Node | null = null;
    private gearServeEsp: Node | null = null;
    private gearServeIced: Node | null = null;
    private micraPaintMats: Material[] = [];
    private brewPaddleNodes: Node[] = [];

    private beanPool: Node[] = [];
    private streamCone: Node | null = null;
    private streamTail: Node | null = null;
    private cupLiquid: Node | null = null;
    private cupCrema: Node | null = null;
    private puckMesh: Node | null = null;
    private dosingRing: Node | null = null;
    private puckScreen: Node | null = null;

    // Portrait-tuned orbit camera state
    private camTgt = new Vec3(0, 2.2, 0.2);
    private camGoalTgt = new Vec3(0, 2.2, 0.2);
    private camDist = 28;
    private camGoalDist = 28;
    private camYaw = 0.24;
    private camGoalYaw = 0.24;
    private camPitch = 0.50;
    private camGoalPitch = 0.50;
    private userOrbiting = false;
    private clackCd = 0;
    private timeS = 0;

    private modelsReady = false;
    private builtScene = false;
    private stdMatReady = false;

    onLoad(): void {
        SoundFX.I.init(this.node);
        for (const st of [this.stageWeigh, this.stageGrind, this.stagePrep, this.stageBrew, this.stageServe]) {
            st.layer = Layers.Enum.DEFAULT;
            this.node.addChild(st);
        }

        GameState.I.listeners.push(() => {
            this.applyMicraColor();
            this.syncVisibility();
        });
        input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
        this.snapCameraForStep(0, true);
        // Load bundle_models first so builtin-standard EffectAsset is registered before creating materials!
        this.loadModelsSubpackage();
    }

    onDestroy(): void {
        input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
    }

    private onTouchMove(e: EventTouch): void {
        const uiLoc = e.getUILocation();
        if (uiLoc.y < 430) return; // ignore drags inside bottom HUD dock
        const d = e.getUIDelta();
        const gs = GameState.I;
        if (gs.step === 3) {
            const nx = Math.max(-0.9, Math.min(0.9, (uiLoc.x - 360) / 150));
            const ny = Math.max(-0.9, Math.min(0.9, (uiLoc.y - 780) / 150));
            if (gs.applyWdtAt(nx, ny, 0.55) > 0 && Math.random() < 0.22) SoundFX.I.playRustle();
            this.gearWdt?.setPosition(nx * 2.4, 2.0, ny * 2.4);
        } else if (gs.step === 4) {
            gs.applyDistributor(Math.min(0.08, Math.hypot(d.x, d.y) * 0.002));
            if (this.gearDist) this.gearDist.setRotationFromEuler(0, (gs.distAngle * 180) / Math.PI, 0);
            if (Math.random() < 0.14) SoundFX.I.playRustle();
        } else {
            this.userOrbiting = true;
            this.camGoalYaw -= d.x * 0.007;
            this.camGoalPitch = Math.max(-0.04, Math.min(1.42, this.camGoalPitch + d.y * 0.006));
        }
    }

    private makeStdMat(hex: string, metallic = 0.0, roughness = 0.5, alpha = 1.0): Material {
        const m = new Material();
        const hasStd = !!EffectAsset.get('builtin-standard');
        const c = new Color().fromHEX(hex);
        c.a = Math.round(alpha * 255);
        if (hasStd) {
            m.initialize({
                effectName: 'builtin-standard',
                defines: alpha < 0.99 ? { USE_ALPHA_TEST: false } : {},
                states: alpha < 0.99 ? { blendState: { targets: [{ blend: true }] } } : {},
            });
            m.setProperty('mainColor', c);
            m.setProperty('metallic', metallic);
            m.setProperty('roughness', roughness);
        } else {
            m.initialize({ effectName: 'builtin-unlit' });
            m.setProperty('mainColor', c);
        }
        return m;
    }

    private addBox(parent: Node, w: number, h: number, d: number, pos: Vec3, mat: Material): Node {
        const n = new Node('Box');
        const mr = n.addComponent(MeshRenderer);
        mr.mesh = utils.MeshUtils.createMesh(primitives.box({ width: w, height: h, length: d }));
        mr.material = mat;
        n.setPosition(pos);
        parent.addChild(n);
        return n;
    }

    private addCyl(parent: Node, rt: number, rb: number, h: number, pos: Vec3, mat: Material): Node {
        const n = new Node('Cyl');
        const mr = n.addComponent(MeshRenderer);
        mr.mesh = utils.MeshUtils.createMesh(primitives.cylinder(rt, rb, h, { radialSegments: 32 }));
        mr.material = mat;
        n.setPosition(pos);
        parent.addChild(n);
        return n;
    }

    private buildCafeBackdrop(): void {
        // Warm specialty-café studio lighting (zero cold blue cast!)
        const keyNode = new Node('KeyLight');
        const key = keyNode.addComponent(DirectionalLight);
        key.color = new Color().fromHEX('#fff2d6');
        key.illuminance = 120000;
        keyNode.setRotationFromEuler(-40, 22, 0);
        this.node.addChild(keyNode);

        const rimNode = new Node('RimLight');
        const rim = rimNode.addComponent(DirectionalLight);
        rim.color = new Color().fromHEX('#ffd196');
        rim.illuminance = 52000;
        rimNode.setRotationFromEuler(-26, 152, 0);
        this.node.addChild(rimNode);

        const fillNode = new Node('FillLight');
        const fill = fillNode.addComponent(DirectionalLight);
        fill.color = new Color().fromHEX('#ffe6c4');
        fill.illuminance = 38000;
        fillNode.setRotationFromEuler(-20, -34, 0);
        this.node.addChild(fillNode);

        const walnut = this.makeStdMat('#6b4024', 0.04, 0.48);
        const slatMat = this.makeStdMat('#452917', 0.03, 0.64);
        const backWall = this.makeStdMat('#261b14', 0.0, 0.82);
        const brass = this.makeStdMat('#d4a359', 0.92, 0.24);
        const shelfMat = this.makeStdMat('#58341c', 0.04, 0.54);

        // Walnut espresso counter + brass inlay front lip
        this.addBox(this.node, 160, 4, 86, new Vec3(0, -2, 0), walnut);
        this.addBox(this.node, 160, 0.35, 0.4, new Vec3(0, -0.15, 43), brass);

        // Warm dusk plaster wall behind acoustic oak slats + floating brass shelf
        this.addBox(this.node, 200, 120, 2, new Vec3(0, 32, -65), backWall);
        for (let i = 0; i < 38; i++) {
            this.addBox(this.node, 2.0, 96, 1.4, new Vec3((i - 18.5) * 3.8, 22, -62), slatMat);
        }
        this.addBox(this.node, 96, 1.2, 10, new Vec3(0, 28, -56), shelfMat);
        this.addBox(this.node, 96, 0.22, 0.25, new Vec3(0, 27.3, -51), brass);

        // Sculpted walnut & cognac leather bar stools tucked along far guest side
        const leather = this.makeStdMat('#92542a', 0.0, 0.48);
        for (const sx of [-36, 0, 36]) {
            this.addCyl(this.node, 13.5, 13.0, 3.8, new Vec3(sx, -24, -48), leather);
            this.addBox(this.node, 24, 9, 2.2, new Vec3(sx, 6.5, -60), walnut);
        }
    }

    private buildProceduralProps(): void {
        // Real roasted coffee bean pool (exact inner-bowl dosing_boat curve — zero clipping!)
        const beanMat = this.makeStdMat('#3a2010', 0.04, 0.44);
        const beanMesh = utils.MeshUtils.createMesh(primitives.sphere(0.28, { segments: 8 }));
        for (let i = 0; i < 78; i++) {
            const b = new Node(`Bean_${i}`);
            const mr = b.addComponent(MeshRenderer);
            mr.mesh = beanMesh;
            mr.material = beanMat;
            b.setScale(1.22, 0.68, 0.85);
            b.active = false;
            this.stageWeigh.addChild(b);
            this.beanPool.push(b);
        }

        // Flush BOOKOO Themis Ultra top-deck glass displays (Weigh & Brew)
        // NOTE: builtin-unlit requires USE_TEXTURE=true and primitives.quad() is always 1x1!
        const quadMesh = utils.MeshUtils.createMesh(primitives.quad());
        const dw = new Node('BookooTopW');
        const mrW = dw.addComponent(MeshRenderer);
        mrW.mesh = quadMesh;
        const bmW = new Material();
        bmW.initialize({ effectName: 'builtin-unlit', defines: { USE_TEXTURE: true } });
        bmW.setProperty('mainTexture', this.bookooWeigh.texture);
        bmW.setProperty('mainColor', new Color(255, 255, 255, 255));
        mrW.material = bmW;
        dw.setScale(10.1, 8.95, 1);
        dw.setRotationFromEuler(-90, 0, 0);
        dw.setPosition(0, 1.815, 0);
        this.stageWeigh.addChild(dw);

        const db = new Node('BookooTopB');
        const mrB = db.addComponent(MeshRenderer);
        mrB.mesh = quadMesh;
        const bmB = new Material();
        bmB.initialize({ effectName: 'builtin-unlit', defines: { USE_TEXTURE: true } });
        bmB.setProperty('mainTexture', this.bookooBrew.texture);
        bmB.setProperty('mainColor', new Color(255, 255, 255, 255));
        mrB.material = bmB;
        db.setScale(10.1 * 0.84, 8.95 * 0.84, 1);
        db.setRotationFromEuler(-90, 0, 0);
        db.setPosition(0, 11.42 + 1.815 * 0.84, 13.25);
        this.stageBrew.addChild(db);

        // Prep puck, magnetic dosing ring, puck screen, rim-pivoted dosing cup
        this.puckMesh = this.addCyl(this.stagePrep, 2.86, 2.82, 1.65, new Vec3(0, 1.9, 0), this.makeStdMat('#361d0e', 0, 0.96));
        this.dosingRing = this.addCyl(this.stagePrep, 3.2, 3.0, 1.8, new Vec3(0, 3.85, 0), this.makeStdMat('#202124', 0.85, 0.30));
        this.puckScreen = this.addCyl(this.stagePrep, 2.85, 2.85, 0.16, new Vec3(0, 2.85, 0), this.makeStdMat('#b0b4ba', 0.95, 0.32));
        this.gearPrepCupPivot.setPosition(0, 6.4, 0);
        this.stagePrep.addChild(this.gearPrepCupPivot);

        // Bottomless extraction stream + rising liquid + crema
        const espMat = this.makeStdMat('#6f2e0c', 0.04, 0.08);
        this.streamCone = this.addCyl(this.stageBrew, 2.2, 0.22, 1.15, new Vec3(0, 17.7, 13.25), espMat);
        this.streamTail = this.addCyl(this.stageBrew, 0.20, 0.13, 1.0, new Vec3(0, 15.2, 13.25), espMat);
        this.cupLiquid = this.addCyl(this.stageBrew, 2.5, 2.08, 1.0, new Vec3(0, 13.4, 12.53), this.makeStdMat('#140602', 0, 0.2));
        this.cupCrema = this.addCyl(this.stageBrew, 2.52, 2.52, 0.08, new Vec3(0, 14.0, 12.53), this.makeStdMat('#b97028', 0.02, 0.48));
        this.streamCone.active = false;
        this.streamTail.active = false;
        this.cupLiquid.active = false;
        this.cupCrema.active = false;
    }

    private loadModelsSubpackage(): void {
        assetManager.loadBundle('bundle_models', (err, bundle) => {
            if (err || !bundle) {
                console.warn('bundle_models not ready yet — open project in Cocos Creator 3.8 to auto-import GLBs.', err);
                this.ensureSceneBuilt();
                return;
            }
            const infos = bundle.getDirWithPath('', Prefab);
            const findKey = (name: string) => {
                const exact = infos.find((it) => it.path === `${name}/${name}`);
                if (exact) return exact.path;
                const hit = infos.find((it) => it.path.includes(name));
                return hit ? hit.path : `${name}/${name}`;
            };
            const finishMounts = () => {
                this.stdMatReady = !!EffectAsset.get('builtin-standard');
                this.ensureSceneBuilt();
                const mount = (name: string, parent: Node, cb?: (n: Node) => void) => {
                    const pathKey = findKey(name);
                    bundle.load(pathKey, Prefab, (e2, prefab) => {
                        if (e2 || !prefab) {
                            console.warn('GLB prefab load failed:', name, pathKey, e2);
                            return;
                        }
                        const n = instantiate(prefab);
                        parent.addChild(n);
                        this.collectMaterials(n);
                        if (cb) cb(n);
                        this.syncVisibility();
                    });
                };
                mount('scale', this.stageWeigh, (n) => (this.gearScaleW = n));
                mount('dosing_boat', this.stageWeigh, (n) => { this.gearBoat = n; n.setPosition(0, 1.82, -0.95); });
                mount('grinder', this.stageGrind, (n) => (this.gearGrinder = n));
                mount('dosing_cup', this.stageGrind, (n) => { this.gearDosingCup = n; n.setPosition(GameState.I.activeBurrX(), 11.68, 10.9); });
                mount('portafilter', this.stagePrep, (n) => { this.gearPfPrep = n; n.setPosition(0, 0.28, 0); });
                mount('dosing_cup', this.gearPrepCupPivot, (n) => n.setPosition(0, -6.56, 0));
                mount('wdt_tool', this.stagePrep, (n) => { this.gearWdt = n; n.setPosition(5.4, 0.02, -2.2); });
                mount('distributor', this.stagePrep, (n) => { this.gearDist = n; n.setPosition(0, 2.75, 0); });
                mount('tamper', this.stagePrep, (n) => { this.gearTamper = n; n.setPosition(0, 6.0, 0); });
                mount('machine', this.stageBrew, (n) => {
                    this.gearMicra = n;
                    const grip = n.getChildByName('Brew_Paddle_Grip');
                    const stem = n.getChildByName('Brew_Paddle_Stem');
                    if (grip) this.brewPaddleNodes.push(grip);
                    if (stem) this.brewPaddleNodes.push(stem);
                    this.applyMicraColor();
                });
                mount('scale', this.stageBrew, (n) => { this.gearScaleBrew = n; n.setScale(0.84, 0.84, 0.84); n.setPosition(0, 11.42, 13.25); });
                mount('cup_espresso', this.stageBrew, (n) => { this.gearCupBrew = n; n.setPosition(0, 12.64, 12.53); });
                mount('cup_espresso', this.stageServe, (n) => (this.gearServeEsp = n));
                mount('cup_iced', this.stageServe, (n) => (this.gearServeIced = n));
                this.modelsReady = true;
                this.syncVisibility();
            };

            // Preload dosing_boat first so builtin-standard EffectAsset is guaranteed registered
            // before buildCafeBackdrop() / buildProceduralProps() initialize any standard materials.
            bundle.load(findKey('dosing_boat'), Prefab, () => finishMounts());
        });
    }

    private ensureSceneBuilt(): void {
        if (this.builtScene) return;
        this.builtScene = true;
        this.buildCafeBackdrop();
        this.buildProceduralProps();
        this.syncVisibility();
    }

    private collectMaterials(root: Node): void {
        const mr = root.getComponent(MeshRenderer);
        if (mr) {
            mr.materials.forEach((m) => {
                if (m && m.name.toLowerCase().includes('body_paint')) this.micraPaintMats.push(m);
            });
        }
        root.children.forEach((c) => this.collectMaterials(c));
    }

    applyMicraColor(): void {
        const hex = MICRA_COLORS.find((c) => c.id === GameState.I.meta.micraColor)?.hex || '#eee9e0';
        const col = new Color().fromHEX(hex);
        this.micraPaintMats.forEach((m) => m.setProperty('mainColor', col));
    }

    syncVisibility(): void {
        const st = GameState.I.step;
        this.stageWeigh.active = st === 0;
        this.stageGrind.active = st === 1;
        this.stagePrep.active = st >= 2 && st <= 5;
        this.stageBrew.active = st === 6;
        this.stageServe.active = st === 7;
        this.gearPrepCupPivot.active = st === 2;
        if (this.gearWdt) this.gearWdt.active = st === 3;
        if (this.gearDist) this.gearDist.active = st === 4;
        if (this.gearTamper) this.gearTamper.active = st === 5;
        if (this.dosingRing) this.dosingRing.active = st === 2 && GameState.I.useDosingRing;
        if (this.puckScreen) this.puckScreen.active = st === 5 && GameState.I.usePuckScreen;
        if (this.puckMesh) this.puckMesh.active = st >= 2 && st <= 5 && (st > 2 || GameState.I.dosedProgress > 0.05);
        if (this.gearServeEsp) this.gearServeEsp.active = st === 7 && GameState.I.drinkType === 'espresso';
        if (this.gearServeIced) this.gearServeIced.active = st === 7 && GameState.I.drinkType !== 'espresso';
    }

    snapCameraForStep(st: number, immediate = false): void {
        this.userOrbiting = false;
        // Tuned specifically for 720x1280 vertical phone screen!
        switch (st) {
            case 0: this.camGoalTgt.set(0, 1.3, 0.2); this.camGoalDist = 42; this.camGoalYaw = 0.22; this.camGoalPitch = 0.50; break;
            case 1: this.camGoalTgt.set(0, 14.5, 1.5); this.camGoalDist = 96; this.camGoalYaw = 0.22; this.camGoalPitch = 0.22; break;
            case 2: this.camGoalTgt.set(0, 3.0, 0); this.camGoalDist = 40; this.camGoalYaw = 0.42; this.camGoalPitch = 0.34; break;
            case 3: this.camGoalTgt.set(0, 1.2, 0); this.camGoalDist = 28; this.camGoalYaw = 0; this.camGoalPitch = 1.34; break;
            case 4: this.camGoalTgt.set(0, 1.6, 0); this.camGoalDist = 30; this.camGoalYaw = 0; this.camGoalPitch = 0.96; break;
            case 5: this.camGoalTgt.set(0, 3.8, 0); this.camGoalDist = 48; this.camGoalYaw = 0.56; this.camGoalPitch = 0.26; break;
            case 6:
                if (GameState.I.brewCamMode === 'hero') { this.camGoalTgt.set(0, 20, 4); this.camGoalDist = 96; this.camGoalYaw = 0.36; this.camGoalPitch = 0.22; }
                else if (GameState.I.brewCamMode === 'top') { this.camGoalTgt.set(0, 14.5, 13.0); this.camGoalDist = 38; this.camGoalYaw = 0.32; this.camGoalPitch = 0.85; }
                else { this.camGoalTgt.set(0, 15.8, 13.0); this.camGoalDist = 38; this.camGoalYaw = 0.34; this.camGoalPitch = 0.14; }
                break;
            default: this.camGoalTgt.set(0, 3.2, 0); this.camGoalDist = 36; this.camGoalYaw = 0.42; this.camGoalPitch = 0.28; break;
        }
        if (immediate) {
            this.camTgt.set(this.camGoalTgt); this.camDist = this.camGoalDist;
            this.camYaw = this.camGoalYaw; this.camPitch = this.camGoalPitch;
            this.applyCam();
        }
    }

    private applyCam(): void {
        if (!this.mainCam) return;
        const cp = Math.cos(this.camPitch);
        const pos = new Vec3(
            this.camTgt.x + Math.sin(this.camYaw) * cp * this.camDist,
            this.camTgt.y + Math.sin(this.camPitch) * this.camDist,
            this.camTgt.z + Math.cos(this.camYaw) * cp * this.camDist,
        );
        this.mainCam.node.setPosition(pos);
        this.mainCam.node.lookAt(this.camTgt);
    }

    update(dt: number): void {
        dt = Math.min(0.05, Math.max(0, dt));
        this.timeS += dt;
        this.clackCd = Math.max(0, this.clackCd - dt);
        const gs = GameState.I;

        if (gs.orderMode && !gs.patiencePaused && !gs.gameOver && gs.step < 7) {
            gs.patience = Math.max(0, gs.patience - (dt * gs.currentMod().patMult) / gs.currentCustomer().patienceSec);
        }

        const k = Math.min(1, dt * 5.2);
        Vec3.lerp(this.camTgt, this.camTgt, this.camGoalTgt, k);
        this.camDist += (this.camGoalDist - this.camDist) * k;
        this.camYaw += (this.camGoalYaw - this.camYaw) * k;
        this.camPitch += (this.camGoalPitch - this.camPitch) * k;
        if (!this.userOrbiting) this.camYaw += Math.sin(this.timeS * 0.45) * dt * 0.004;
        this.applyCam();

        if (gs.step === 0) this.updateWeigh(dt);
        else if (gs.step === 1) this.updateGrind(dt);
        else if (gs.step === 2) this.updateDose(dt);
        else if (gs.step === 5) this.updateTamp(dt);
        else if (gs.step === 6) this.updateBrew(dt);
    }

    private updateWeigh(dt: number): void {
        const gs = GameState.I;
        if (gs.pouringBeans && gs.beanWeight < 26) {
            const rate = gs.beanWeight < gs.targetDose - 2.2 ? 4.8 : 1.75;
            gs.beanWeight = Math.min(26, +(gs.beanWeight + rate * dt).toFixed(2));
            if (this.clackCd <= 0) {
                SoundFX.I.playClack('ceramic', 0.55 + Math.random() * 0.35);
                this.clackCd = rate > 3 ? 0.06 + Math.random() * 0.05 : 0.12 + Math.random() * 0.08;
            }
        }
        // Exact dosing_boat.glb inner-bowl formula with golden-angle spiral scatter (ZERO clipping!)
        const piled = Math.min(this.beanPool.length, Math.round(gs.beanWeight * 4.2));
        for (let i = 0; i < this.beanPool.length; i++) {
            const b = this.beanPool[i];
            if (i >= piled) { b.active = false; continue; }
            b.active = true;
            const layer = Math.floor(i / 26);
            const idx = i % 26;
            const a = i * 2.3999632 + layer * 0.85;
            const rn = Math.sqrt((idx + 0.5) / 26) * Math.max(0.42, 0.78 - layer * 0.10);
            const lx = Math.cos(a) * rn * 3.0;
            const lz = Math.sin(a) * rn * 1.88;
            const rnEff = Math.hypot(lx / 3.2, lz / 2.24);
            const y = 1.82 + 0.42 + 0.98 * rnEff * rnEff + 0.24 + layer * 0.26;
            b.setPosition(lx, y, -0.95 + lz);
            b.setRotationFromEuler(((i * 53) % 180) - 90, (i * 137.5) % 360, ((i * 29) % 40) - 20);
        }
        this.bookooWeigh.update(gs.beanWeight, gs.pouringBeans ? 3.2 : 0, 0);
    }

    private updateGrind(dt: number): void {
        const gs = GameState.I;
        if (this.gearDosingCup) {
            const p = this.gearDosingCup.position;
            this.gearDosingCup.setPosition(p.x + (gs.activeBurrX() - p.x) * Math.min(1, dt * 10), 11.68, 10.9);
        }
        if (gs.pouringToHopper) {
            gs.hopperFill = Math.min(1, gs.hopperFill + dt * 1.4);
            if (this.clackCd <= 0) { SoundFX.I.playClack('metal', 0.6); this.clackCd = 0.07; }
            if (gs.hopperFill >= 1) {
                gs.pouringToHopper = false; gs.hopperLoaded = true;
                gs.toast(`咖啡豆已倒入 ${gs.burrMode === 'conical' ? '100mm 锥刀' : '102mm 平刀'}`, 'good');
                gs.emit();
            }
        }
        if (gs.isGrinding) {
            const fin01 = 1 - (gs.grindSetting - 1) / 39;
            gs.grindProgress = Math.min(1, gs.grindProgress + dt * (0.28 + (1 - fin01) * 0.28));
            gs.hopperFill = Math.max(0, 1 - gs.grindProgress);
            if (gs.grindProgress >= 1) {
                gs.isGrinding = false; gs.grindProgress = 1; gs.hopperLoaded = true;
                gs.groundWeight = Math.max(10, +(gs.beanWeight - 0.25).toFixed(1));
                SoundFX.I.stopGrind(); SoundFX.I.playChime();
                gs.toast(`磨粉完成 · ${gs.groundWeight.toFixed(1)}g`, 'good');
                gs.emit();
            }
        }
    }

    private updateDose(dt: number): void {
        const gs = GameState.I;
        const tilt = gs.pouringGrounds ? -105 * Math.min(1, gs.dosedProgress * 1.6) : 0;
        this.gearPrepCupPivot.setRotationFromEuler(0, 0, tilt);
        if (gs.pouringGrounds && gs.dosedProgress < 1) {
            gs.dosedProgress = Math.min(1, gs.dosedProgress + dt * 0.65);
            if (Math.random() < dt * 8) SoundFX.I.playRustle();
            if (gs.dosedProgress >= 1) {
                gs.pouringGrounds = false;
                gs.basketDose = Math.max(10, +(gs.groundWeight || gs.targetDose).toFixed(1));
                gs.toast(`接粉完成 · ${gs.basketDose.toFixed(1)}g 入碗`, 'good');
                gs.emit();
            }
        }
        if (this.puckMesh) this.puckMesh.setScale(1, Math.max(0.12, gs.dosedProgress), 1);
    }

    private updateTamp(dt: number): void {
        const gs = GameState.I;
        gs.bubblePhase += dt * 2.4;
        if (!gs.tampDone && !gs.tampActive) {
            gs.bubbleX = Math.sin(gs.bubblePhase) * 0.55;
            gs.bubbleY = Math.cos(gs.bubblePhase * 1.3) * 0.35;
        }
        if (gs.tampActive && !gs.tampDone) {
            gs.tampDepth = Math.min(1, gs.tampDepth + dt * 0.9);
            gs.tampForceKg = Math.min(22, gs.tampForceKg + dt * 11.5);
            gs.tampTiltX = gs.upgrades.tamper ? 0.4 : gs.bubbleX * 4.5;
            gs.tampTiltY = gs.upgrades.tamper ? 0.3 : gs.bubbleY * 4.5;
        }
        this.gearTamper?.setPosition(0, 6.0 - gs.tampDepth * 3.55, 0);
        if (this.puckMesh) this.puckMesh.setScale(1, Math.max(0.55, 1 - gs.tampForceKg / 48), 1);
    }

    private updateBrew(dt: number): void {
        const gs = GameState.I;
        if (gs.brewing) {
            gs.stepExtractionPhysics(dt, () => SoundFX.I.playSpit());
            if (!gs.orderMode && gs.yieldWeight >= gs.targetYield) {
                gs.brewing = false; gs.brewDone = true; SoundFX.I.stopBrew(); gs.emit();
            }
        }
        this.brewPaddleNodes.forEach((p) => {
            const tx = gs.brewing ? -1.1 : 0;
            p.setPosition(p.position.x + (tx - p.position.x) * Math.min(1, dt * 8), p.position.y, p.position.z);
        });
        this.bookooBrew.update(gs.yieldWeight, gs.flowRate, gs.brewTime);
        const show = gs.brewing && gs.flowRate > 0.14;
        if (this.streamCone) this.streamCone.active = show;
        if (this.streamTail) this.streamTail.active = show;
        if (show && this.streamTail) {
            const fh = Math.max(0.15, Math.min(4.4, (gs.yieldWeight / 60) * 4.4));
            const slen = Math.max(0.6, 17.5 - (13.3 + fh));
            this.streamTail.setScale(Math.max(0.55, Math.min(2.2, gs.flowRate * 0.92)), slen, Math.max(0.55, Math.min(2.2, gs.flowRate * 0.92)));
            this.streamTail.setPosition(0, 17.5 - slen * 0.5, 13.25);
        }
        const hasLiq = gs.yieldWeight > 0.25;
        if (this.cupLiquid) {
            this.cupLiquid.active = hasLiq;
            if (hasLiq) {
                const fh = Math.max(0.15, Math.min(4.4, (gs.yieldWeight / 60) * 4.4));
                this.cupLiquid.setScale(0.84 + fh * 0.04, fh, 0.84 + fh * 0.04);
                this.cupLiquid.setPosition(0, 13.3 + fh * 0.5, 12.53);
                if (this.cupCrema) {
                    this.cupCrema.active = true;
                    this.cupCrema.setScale(0.84 + fh * 0.04, 1, 0.84 + fh * 0.04);
                    this.cupCrema.setPosition(0, 13.3 + fh + 0.04, 12.53);
                }
            }
        }
    }
}
