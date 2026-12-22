import {
    _decorator, assetManager, Camera, Color, Component, DirectionalLight,
    EffectAsset, EventTouch, gfx, input, Input, instantiate, Layers, Material,
    MeshRenderer, Node, Prefab, primitives, utils, Vec3,
} from 'cc';
import { MICRA_COLORS } from '../core/GameData';
import { GameState, GRID, GRID_C, GRID_R } from '../core/GameState';
import { SoundFX } from '../core/SoundFX';
import { BookooDisplay } from '../core/BookooDisplay';
import { ProceduralTextures, PuckSurfaceTex } from '../core/ProceduralTextures';

const { ccclass, property } = _decorator;

interface Drop {
    node: Node;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    active: boolean;
}

/**
 * Full-featured 3D Espresso Bar Controller for Cocos Creator 3.8.8 (Portrait Mobile + Desktop Responsive).
 * - Warm specialty-café lighting (fixes LDR default cyan sky!)
 * - Exact dynamic anchors from La Marzocco Linea Micra GLB (bottomless portafilter, gauge needle, grate)
 * - Live 18×18 textured espresso puck (clumps, X-ray heatmap, wet/tiger/channeling basket underside)
 * - Falling roasted beans, hopper fill, falling coffee grounds, channeling spray jets, crema ripple, ice cubes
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
    private puckTex = new PuckSurfaceTex();
    private basketTex = new PuckSurfaceTex();

    // Mounted GLB hero models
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
    private gearBrewPF: Node | null = null;
    private gearScaleBrew: Node | null = null;
    private gearCupBrew: Node | null = null;
    private gearServeEsp: Node | null = null;
    private gearServeIced: Node | null = null;

    private micraPaintMats: Material[] = [];
    private brewPaddleNodes: Node[] = [];
    private gaugeNeedle: Node | null = null;

    // Real dynamic Micra anchors (computed from loaded GLB bounds!)
    private micraA = { gx: 0, gz: 13.25, gMinY: 20.47, grateY: 11.40 };

    // Weigh FX
    private beanPool: Node[] = [];
    private fallBeans: Drop[] = [];

    // Grind FX
    private hopperBeanPile: Node | null = null;
    private grindFallPool: Drop[] = [];
    private cupGroundsPile: Node | null = null;

    // Prep FX
    private puckMesh: Node | null = null;
    private puckTopDisc: Node | null = null;
    private puckTopMat: Material | null = null;
    private clumpDots: Node[] = [];
    private wdtRing: Node | null = null;
    private dosingRing: Node | null = null;
    private puckScreen: Node | null = null;
    private doseFallPool: Drop[] = [];
    private prepCupFill: Node | null = null;

    // Brew FX (bottomless basket underside, stream, sprays, rising liquid, crema ripple)
    private brewFxRoot = new Node('BrewFxRoot');
    private basketDisc: Node | null = null;
    private basketBeads: Node[] = [];
    private streamCone: Node | null = null;
    private streamTail: Node | null = null;
    private streamMat: Material | null = null;
    private sprayPool: Drop[] = [];
    private cupLiquid: Node | null = null;
    private cupCrema: Node | null = null;
    private cremaRipple: Node | null = null;
    private cremaRippleMat: Material | null = null;
    private brewGlow: Node | null = null;

    // Serve FX
    private serveLiq: Node | null = null;
    private serveLiqMat: Material | null = null;
    private serveCrema: Node | null = null;
    private iceGroup = new Node('IceGroup');

    // Camera state
    private camTgt = new Vec3(0, 1.4, 0.2);
    private camGoalTgt = new Vec3(0, 1.4, 0.2);
    private camDist = 40;
    private camGoalDist = 40;
    private camYaw = 0.22;
    private camGoalYaw = 0.22;
    private camPitch = 0.48;
    private camGoalPitch = 0.48;
    private userOrbiting = false;

    private clackCd = 0;
    private timeS = 0;
    private builtScene = false;
    private puckDirty = true;
    private texTimer = 0;
    private beanSpawnT = 0;
    private grindSpawnT = 0;
    private doseSpawnT = 0;
    private spraySpawnT = 0;

    onLoad(): void {
        SoundFX.I.init(this.node);
        for (const st of [this.stageWeigh, this.stageGrind, this.stagePrep, this.stageBrew, this.stageServe]) {
            st.layer = Layers.Enum.DEFAULT;
            this.node.addChild(st);
        }
        this.stageBrew.addChild(this.brewFxRoot);
        this.stageServe.addChild(this.iceGroup);

        // Enforce warm specialty-café LDR+HDR ambient light programmatically (never cyan default!)
        this.forceWarmAmbient();

        GameState.I.listeners.push(() => {
            this.applyMicraColor();
            this.puckDirty = true;
            this.syncVisibility();
        });
        input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
        this.snapCameraForStep(0, true);
        this.loadModelsSubpackage();
    }

    onDestroy(): void {
        input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
    }

    private forceWarmAmbient(): void {
        const scene = this.node.scene;
        const amb = scene?.globals?.ambient as any;
        if (!amb) return;
        try {
            if (amb.skyColorHDR?.set) amb.skyColorHDR.set(0.85, 0.68, 0.48, 1.0);
            if (amb.groundAlbedoHDR?.set) amb.groundAlbedoHDR.set(0.36, 0.23, 0.14, 1.0);
            amb.skyIllumHDR = 28000;
            if (amb.skyColorLDR?.set) amb.skyColorLDR.set(0.85, 0.68, 0.48, 1.0);
            if (amb.groundAlbedoLDR?.set) amb.groundAlbedoLDR.set(0.36, 0.23, 0.14, 1.0);
            amb.skyIllumLDR = 0.9;
        } catch (_) {}
    }

    private onTouchMove(e: EventTouch): void {
        const uiLoc = e.getUILocation();
        if (uiLoc.y < 430) return;
        const d = e.getUIDelta();
        const gs = GameState.I;
        if (gs.step === 3) {
            const nx = Math.max(-0.9, Math.min(0.9, (uiLoc.x - 360) / 145));
            const ny = Math.max(-0.9, Math.min(0.9, (uiLoc.y - 760) / 145));
            const broke = gs.applyWdtAt(nx, ny, 0.65);
            if (broke > 0) {
                this.puckDirty = true;
                if (Math.random() < 0.25) SoundFX.I.playRustle();
            }
            this.gearWdt?.setPosition(nx * 2.35, 2.05, ny * 2.35);
            this.wdtRing?.setPosition(nx * 2.35, 2.78, ny * 2.35);
        } else if (gs.step === 4) {
            gs.applyDistributor(Math.min(0.08, Math.hypot(d.x, d.y) * 0.0024));
            this.puckDirty = true;
            if (this.gearDist) this.gearDist.setRotationFromEuler(0, (gs.distAngle * 180) / Math.PI, 0);
            if (Math.random() < 0.16) SoundFX.I.playRustle();
        } else {
            this.userOrbiting = true;
            this.camGoalYaw -= d.x * 0.007;
            this.camGoalPitch = Math.max(-0.02, Math.min(1.42, this.camGoalPitch + d.y * 0.006));
        }
    }

    private makeStdMat(hex: string, metallic = 0.0, roughness = 0.5, alpha = 1.0): Material {
        const m = new Material();
        const c = new Color().fromHEX(hex);
        c.a = Math.round(alpha * 255);
        const transparent = alpha < 0.99;
        if (EffectAsset.get('builtin-standard')) {
            m.initialize({
                effectName: 'builtin-standard',
                technique: transparent ? 1 : 0, // 1 = transparent technique in Cocos 3.8!
                defines: transparent ? { USE_ALPHA_TEST: false } : {},
                states: transparent ? {
                    blendState: {
                        targets: [{
                            blend: true,
                            blendSrc: gfx.BlendFactor.SRC_ALPHA,
                            blendDst: gfx.BlendFactor.ONE_MINUS_SRC_ALPHA,
                        }],
                    },
                    depthStencilState: { depthWrite: false },
                } : {},
            });
            m.setProperty('mainColor', c);
            m.setProperty('metallic', metallic);
            m.setProperty('roughness', roughness);
        } else {
            m.initialize({ effectName: 'builtin-unlit', technique: transparent ? 1 : 0 });
            m.setProperty('mainColor', c);
        }
        return m;
    }

    private makeTexUnlitMat(tex: any, alpha = false): Material {
        const m = new Material();
        m.initialize({
            effectName: 'builtin-unlit',
            technique: alpha ? 1 : 0, // 1 = transparent technique in Cocos 3.8!
            defines: { USE_TEXTURE: true },
            states: alpha ? {
                blendState: {
                    targets: [{
                        blend: true,
                        blendSrc: gfx.BlendFactor.SRC_ALPHA,
                        blendDst: gfx.BlendFactor.ONE_MINUS_SRC_ALPHA,
                    }],
                },
                depthStencilState: { depthWrite: false },
            } : {},
        });
        m.setProperty('mainTexture', tex);
        m.setProperty('mainColor', new Color(255, 255, 255, 255));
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

    private addCyl(parent: Node, rt: number, rb: number, h: number, pos: Vec3, mat: Material, seg = 32): Node {
        const n = new Node('Cyl');
        const mr = n.addComponent(MeshRenderer);
        mr.mesh = utils.MeshUtils.createMesh(primitives.cylinder(rt, rb, h, { radialSegments: seg }));
        mr.material = mat;
        n.setPosition(pos);
        parent.addChild(n);
        return n;
    }

    private addContactShadow(parent: Node, w: number, d: number, x: number, y: number, z: number, mat: Material): void {
        const q = new Node('AOShadow');
        const mr = q.addComponent(MeshRenderer);
        mr.mesh = utils.MeshUtils.createMesh(primitives.quad());
        mr.material = mat;
        q.setScale(w, d, 1);
        q.setRotationFromEuler(-90, 0, 0);
        q.setPosition(x, y, z);
        parent.addChild(q);
    }

    private buildCafeBackdrop(): void {
        // Warm specialty-café studio lighting
        const keyNode = new Node('KeyLight');
        const key = keyNode.addComponent(DirectionalLight);
        key.color = new Color().fromHEX('#fff0d2');
        key.illuminance = 85000;
        keyNode.setRotationFromEuler(-42, 24, 0);
        this.node.addChild(keyNode);

        const rimNode = new Node('RimLight');
        const rim = rimNode.addComponent(DirectionalLight);
        rim.color = new Color().fromHEX('#ffca88');
        rim.illuminance = 38000;
        rimNode.setRotationFromEuler(-26, 152, 0);
        this.node.addChild(rimNode);

        const fillNode = new Node('FillLight');
        const fill = fillNode.addComponent(DirectionalLight);
        fill.color = new Color().fromHEX('#ffe2b8');
        fill.illuminance = 28000;
        fillNode.setRotationFromEuler(-18, -32, 0);
        this.node.addChild(fillNode);

        // Textured walnut wood countertop
        const woodTex = ProceduralTextures.makeWalnutWood(256, 256);
        const walnut = new Material();
        if (EffectAsset.get('builtin-standard')) {
            walnut.initialize({ effectName: 'builtin-standard', defines: { USE_ALBEDO_MAP: true } });
            walnut.setProperty('albedoMap', woodTex);
            walnut.setProperty('mainColor', new Color(255, 242, 224, 255));
            walnut.setProperty('metallic', 0.04);
            walnut.setProperty('roughness', 0.44);
        } else {
            walnut.initialize({ effectName: 'builtin-unlit', defines: { USE_TEXTURE: true } });
            walnut.setProperty('mainTexture', woodTex);
        }
        const slatMat = this.makeStdMat('#4c2e19', 0.02, 0.62);
        const backWall = this.makeStdMat('#2d2017', 0.0, 0.85);
        const brass = this.makeStdMat('#d4a359', 0.92, 0.24);
        const shelfMat = this.makeStdMat('#5d371e', 0.04, 0.54);
        const shadowMat = this.makeTexUnlitMat(ProceduralTextures.makeContactShadow(128), true);
        const haloMat = this.makeTexUnlitMat(ProceduralTextures.makeGlowHalo(128), true);

        // Wide walnut espresso counter (covers desktop ultrawide view cleanly!)
        this.addBox(this.node, 340, 4, 120, new Vec3(0, -2, 8), walnut);
        this.addBox(this.node, 340, 0.35, 0.4, new Vec3(0, -0.15, 68), brass);

        // Dusk café wall, fluted oak slats, floating shelf & warm Edison pendant glows
        this.addBox(this.node, 280, 140, 2, new Vec3(0, 36, -68), backWall);
        for (let i = 0; i < 46; i++) {
            this.addBox(this.node, 2.0, 108, 1.4, new Vec3((i - 22.5) * 3.8, 24, -64), slatMat);
        }
        this.addBox(this.node, 118, 1.3, 10, new Vec3(0, 30, -56), shelfMat);
        this.addBox(this.node, 118, 0.25, 0.25, new Vec3(0, 29.2, -51), brass);

        // Pendant Edison lamp shades + warm bokeh glow halos
        const lampCordMat = this.makeStdMat('#1a1614', 0.4, 0.5);
        for (const lx of [-28, 0, 28]) {
            this.addCyl(this.node, 0.18, 0.18, 42, new Vec3(lx, 54, -46), lampCordMat, 8);
            this.addCyl(this.node, 1.6, 4.2, 2.8, new Vec3(lx, 33, -46), brass, 20);
            const halo = new Node('Halo');
            const hmr = halo.addComponent(MeshRenderer);
            hmr.mesh = utils.MeshUtils.createMesh(primitives.quad());
            hmr.material = haloMat;
            halo.setScale(24, 24, 1);
            halo.setPosition(lx, 29, -45);
            this.node.addChild(halo);
        }

        // Grounded AO contact shadows under hero equipment
        this.addContactShadow(this.stageWeigh, 16.5, 14.5, 0, 0.03, 0, shadowMat);
        this.addContactShadow(this.stageGrind, 31.0, 22.0, 0, 0.03, 0.2, shadowMat);
        this.addContactShadow(this.stagePrep, 13.0, 13.0, 0, 0.03, 0, shadowMat);
        this.addContactShadow(this.stageServe, 13.0, 13.0, 0, 0.03, 0, shadowMat);
    }

    private buildProceduralProps(): void {
        const quadMesh = utils.MeshUtils.createMesh(primitives.quad());
        const beanMesh = utils.MeshUtils.createMesh(primitives.sphere(0.29, { segments: 8 }));
        const dropMesh = utils.MeshUtils.createMesh(primitives.sphere(0.18, { segments: 6 }));
        const beanMat = this.makeStdMat('#3e2110', 0.05, 0.42);
        const groundsMat = this.makeStdMat('#2f190c', 0.0, 0.96);

        // 1. WEIGH: Roasted coffee bean heap pool + falling stream pool
        for (let i = 0; i < 84; i++) {
            const b = new Node(`Bean_${i}`);
            const mr = b.addComponent(MeshRenderer);
            mr.mesh = beanMesh;
            mr.material = beanMat;
            b.setScale(1.24, 0.70, 0.86);
            b.active = false;
            this.stageWeigh.addChild(b);
            this.beanPool.push(b);
        }
        for (let i = 0; i < 18; i++) {
            const n = new Node(`FallBean_${i}`);
            const mr = n.addComponent(MeshRenderer);
            mr.mesh = beanMesh;
            mr.material = beanMat;
            n.setScale(1.18, 0.68, 0.84);
            n.active = false;
            this.stageWeigh.addChild(n);
            this.fallBeans.push({ node: n, vx: 0, vy: 0, vz: 0, life: 0, active: false });
        }

        // Flush BOOKOO Themis Ultra top-deck glass displays (Weigh)
        const dw = new Node('BookooTopW');
        const mrW = dw.addComponent(MeshRenderer);
        mrW.mesh = quadMesh;
        mrW.material = this.makeTexUnlitMat(this.bookooWeigh.texture, false);
        dw.setScale(10.1, 8.95, 1);
        dw.setRotationFromEuler(-90, 0, 0);
        dw.setPosition(0, 1.815, 0);
        this.stageWeigh.addChild(dw);

        // 2. GRIND: Hopper bean pile + falling grounds stream + dosing cup fill
        this.hopperBeanPile = this.addCyl(this.stageGrind, 3.6, 3.3, 1.8, new Vec3(6.1, 30.8, 0.6), beanMat, 20);
        this.hopperBeanPile.active = false;
        this.cupGroundsPile = this.addCyl(this.stageGrind, 2.0, 1.75, 2.2, new Vec3(6.1, 13.0, 10.9), groundsMat, 20);
        this.cupGroundsPile.active = false;
        for (let i = 0; i < 20; i++) {
            const n = new Node(`GrindDrop_${i}`);
            const mr = n.addComponent(MeshRenderer);
            mr.mesh = dropMesh;
            mr.material = groundsMat;
            n.setScale(0.75, 1.35, 0.75);
            n.active = false;
            this.stageGrind.addChild(n);
            this.grindFallPool.push({ node: n, vx: 0, vy: 0, vz: 0, life: 0, active: false });
        }

        // 3. PREP: Textured 18×18 puck + visible 3D clump bumps + WDT ring + dosing ring + puck screen + falling grounds
        this.puckMesh = this.addCyl(this.stagePrep, 2.86, 2.82, 1.65, new Vec3(0, 1.88, 0), groundsMat, 36);
        this.puckTopMat = this.makeTexUnlitMat(this.puckTex.texture, true);
        const pTop = new Node('PuckTopDisc');
        const ptMr = pTop.addComponent(MeshRenderer);
        ptMr.mesh = quadMesh;
        ptMr.material = this.puckTopMat;
        pTop.setScale(5.68, 5.68, 1);
        pTop.setRotationFromEuler(-90, 0, 0);
        pTop.setPosition(0, 2.72, 0);
        this.stagePrep.addChild(pTop);
        this.puckTopDisc = pTop;

        const clumpMat = this.makeStdMat('#5b321a', 0.0, 0.94);
        const clumpMesh = utils.MeshUtils.createMesh(primitives.sphere(0.18, { segments: 8 }));
        for (let i = 0; i < 36; i++) {
            const cl = new Node(`Clump_${i}`);
            const mr = cl.addComponent(MeshRenderer);
            mr.mesh = clumpMesh;
            mr.material = clumpMat;
            cl.active = false;
            this.stagePrep.addChild(cl);
            this.clumpDots.push(cl);
        }

        // Brass WDT cursor indicator ring
        this.wdtRing = this.addCyl(this.stagePrep, 0.65, 0.65, 0.05, new Vec3(0, 2.78, 0), this.makeStdMat('#f2b85c', 0.6, 0.3, 0.72), 24);
        this.dosingRing = this.addCyl(this.stagePrep, 3.22, 3.05, 1.8, new Vec3(0, 3.88, 0), this.makeStdMat('#242529', 0.85, 0.28), 36);
        this.puckScreen = this.addCyl(this.stagePrep, 2.84, 2.84, 0.16, new Vec3(0, 2.84, 0), this.makeStdMat('#b8bcc2', 0.95, 0.30), 36);
        this.gearPrepCupPivot.setPosition(0, 6.4, 0);
        this.stagePrep.addChild(this.gearPrepCupPivot);
        this.prepCupFill = this.addCyl(this.gearPrepCupPivot, 2.05, 1.85, 2.8, new Vec3(0, -2.6, 0), groundsMat, 20);
        for (let i = 0; i < 20; i++) {
            const n = new Node(`DoseDrop_${i}`);
            const mr = n.addComponent(MeshRenderer);
            mr.mesh = dropMesh;
            mr.material = groundsMat;
            n.setScale(0.7, 1.3, 0.7);
            n.active = false;
            this.stagePrep.addChild(n);
            this.doseFallPool.push({ node: n, vx: 0, vy: 0, vz: 0, life: 0, active: false });
        }

        // 4. BREW: Perforated bottomless basket underside + beads + wobbling golden stream + channeling spray droplets
        const bDisc = new Node('BasketUnderside');
        const bdMr = bDisc.addComponent(MeshRenderer);
        bdMr.mesh = quadMesh;
        bdMr.material = this.makeTexUnlitMat(this.basketTex.texture, true);
        bDisc.setScale(5.55, 5.55, 1);
        bDisc.setRotationFromEuler(90, 0, 0); // face straight DOWN so low-angle cam sees holes!
        bDisc.setPosition(0, -0.04, 0);
        this.brewFxRoot.addChild(bDisc);
        this.basketDisc = bDisc;

        const beadMat = this.makeStdMat('#5b240b', 0.08, 0.14);
        for (let i = 0; i < 24; i++) {
            const b = new Node(`Bead_${i}`);
            const mr = b.addComponent(MeshRenderer);
            mr.mesh = dropMesh;
            mr.material = beadMat;
            b.active = false;
            this.brewFxRoot.addChild(b);
            this.basketBeads.push(b);
        }

        this.streamMat = this.makeStdMat('#6b2808', 0.04, 0.08);
        this.streamCone = this.addCyl(this.brewFxRoot, 2.05, 0.22, 0.92, new Vec3(0, -0.45, 0), this.streamMat, 24);
        this.streamTail = this.addCyl(this.brewFxRoot, 0.20, 0.13, 1.0, new Vec3(0, -2.5, 0), this.streamMat, 16);
        this.streamCone.active = false;
        this.streamTail.active = false;

        // Warm golden backlight glow right behind the espresso stream
        const glow = new Node('BrewGlow');
        const gmr = glow.addComponent(MeshRenderer);
        gmr.mesh = quadMesh;
        gmr.material = this.makeTexUnlitMat(ProceduralTextures.makeGlowHalo(128), true);
        glow.setScale(10, 10, 1);
        glow.setPosition(0, -3.2, -3.2);
        glow.active = false;
        this.brewFxRoot.addChild(glow);
        this.brewGlow = glow;

        // Parabolic channeling spray droplets (呲液飞溅!)
        const sprayMat = this.makeStdMat('#b96a22', 0.05, 0.18);
        for (let i = 0; i < 28; i++) {
            const n = new Node(`Spray_${i}`);
            const mr = n.addComponent(MeshRenderer);
            mr.mesh = dropMesh;
            mr.material = sprayMat;
            n.active = false;
            this.brewFxRoot.addChild(n);
            this.sprayPool.push({ node: n, vx: 0, vy: 0, vz: 0, life: 0, active: false });
        }

        // Rising espresso liquid & crema inside cup on scale
        this.cupLiquid = this.addCyl(this.stageBrew, 2.38, 1.98, 1.0, new Vec3(0, 14, 12.53), this.makeStdMat('#170702', 0.0, 0.18), 28);
        this.cupCrema = this.addCyl(this.stageBrew, 2.40, 2.40, 0.10, new Vec3(0, 14.5, 12.53), this.makeStdMat('#c1762c', 0.02, 0.44), 28);
        this.cremaRippleMat = this.makeStdMat('#e5b46e', 0.0, 0.35, 0.42);
        this.cremaRipple = this.addCyl(this.stageBrew, 0.75, 0.75, 0.03, new Vec3(0, 14.6, 12.53), this.cremaRippleMat, 24);
        this.cupLiquid.active = false;
        this.cupCrema.active = false;
        this.cremaRipple.active = false;

        // 5. SERVE: Finished drink liquid + crema + floating crystal ice cubes
        this.serveLiqMat = this.makeStdMat('#180702', 0.0, 0.16);
        this.serveLiq = this.addCyl(this.stageServe, 2.45, 2.02, 3.6, new Vec3(0, 2.7, 0), this.serveLiqMat, 28);
        this.serveCrema = this.addCyl(this.stageServe, 2.47, 2.47, 0.18, new Vec3(0, 4.55, 0), this.makeStdMat('#c57b30', 0.02, 0.45), 28);
        const iceMat = this.makeStdMat('#e6f4ff', 0.05, 0.08, 0.56);
        for (let i = 0; i < 6; i++) {
            const ic = this.addBox(this.iceGroup, 1.35, 1.15, 1.35, new Vec3(Math.cos(i * 1.1) * 1.0, 3.0 + i * 0.85, Math.sin(i * 1.1) * 1.0), iceMat);
            ic.setRotationFromEuler(i * 22, i * 47, i * 19);
        }
    }

    private findNode(root: Node, name: string): Node | null {
        if (root.name === name) return root;
        for (const c of root.children) {
            const h = this.findNode(c, name);
            if (h) return h;
        }
        return null;
    }

    private hideByName(root: Node, name: string): void {
        if (root.name === name) root.active = false;
        for (const c of root.children) this.hideByName(c, name);
    }

    private fixClearMaterials(root: Node): void {
        const mr = root.getComponent(MeshRenderer);
        if (mr) {
            const rn = (root.name || '').toLowerCase();
            if (rn === 'espressoglass' || rn === 'icedglass' || rn === 'cuphandle' || rn === '柱体' || rn === '环体') {
                // Match node name (material.name is stripped in release builds!)
                // Only replace glass meshes (not wood/metal coasters)
                if (rn === 'espressoglass' || rn === 'icedglass' || rn === 'cuphandle' || mr.materials.some((m) => m && m.passes[0]?.blendState?.targets[0]?.blend)) {
                    const gm = this.makeStdMat('#fffaf4', 0.04, 0.08, 0.16);
                    for (let i = 0; i < mr.materials.length; i++) mr.setMaterial(gm, i);
                }
            } else if (rn === 'bookoooutershell') {
                const sm = this.makeStdMat('#1a1c20', 0.08, 0.14, 0.30);
                for (let i = 0; i < mr.materials.length; i++) mr.setMaterial(sm, i);
            }
        }
        for (const c of root.children) this.fixClearMaterials(c);
    }

    private loadModelsSubpackage(): void {
        assetManager.loadBundle('bundle_models', (err, bundle) => {
            if (err || !bundle) {
                console.warn('bundle_models not ready:', err);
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
                this.ensureSceneBuilt();
                const mount = (name: string, parent: Node, cb?: (n: Node) => void) => {
                    bundle.load(findKey(name), Prefab, (e2, prefab) => {
                        if (e2 || !prefab) { console.warn('GLB load failed:', name, e2); return; }
                        const n = instantiate(prefab);
                        this.fixClearMaterials(n);
                        parent.addChild(n);
                        this.collectMaterials(n);
                        if (cb) cb(n);
                        this.syncVisibility();
                    });
                };

                mount('scale', this.stageWeigh, (n) => { this.gearScaleW = n; });
                mount('dosing_boat', this.stageWeigh, (n) => { this.gearBoat = n; n.setPosition(0, 1.82, -0.95); });
                mount('grinder', this.stageGrind, (n) => { this.gearGrinder = n; });
                mount('dosing_cup', this.stageGrind, (n) => { this.gearDosingCup = n; n.setPosition(GameState.I.activeBurrX(), 11.68, 10.9); });
                mount('portafilter', this.stagePrep, (n) => { this.gearPfPrep = n; n.setPosition(0, 0.28, 0); });
                mount('dosing_cup', this.gearPrepCupPivot, (n) => { n.setPosition(0, -6.56, 0); });
                mount('wdt_tool', this.stagePrep, (n) => { this.gearWdt = n; n.setPosition(5.4, 0.02, -2.2); });
                mount('distributor', this.stagePrep, (n) => { this.gearDist = n; n.setPosition(0, 2.75, 0); });
                mount('tamper', this.stagePrep, (n) => { this.gearTamper = n; n.setPosition(0, 6.0, 0); });

                // BREW: Mount Linea Micra, compute exact positions for naked PF, BOOKOO scale, espresso glass & gauge needle!
                mount('machine', this.stageBrew, (n) => {
                    this.gearMicra = n;
                    const grip = this.findNode(n, 'Brew_Paddle_Grip');
                    const stem = this.findNode(n, 'Brew_Paddle_Stem');
                    if (grip) this.brewPaddleNodes.push(grip);
                    if (stem) this.brewPaddleNodes.push(stem);

                    const gNode = this.findNode(n, 'Group_And_Basket');
                    const grateNode = this.findNode(n, 'Drip_Tray_Wire_Grate');
                    const dialLeft = this.findNode(n, 'Gauge_Dial_Brew_Left');

                    // Use real mesh worldBounds when vertices are baked at origin (falls back to verified Micra coords!)
                    const getBounds = (nd: Node | null) => {
                        const mr = nd?.getComponent(MeshRenderer);
                        const wb = mr?.model?.worldBounds;
                        if (wb && (Math.abs(wb.center.z) > 0.5 || Math.abs(wb.center.y) > 0.5)) return wb;
                        return null;
                    };
                    const gb = getBounds(gNode);
                    const grb = getBounds(grateNode);
                    const dlb = getBounds(dialLeft);

                    const gx = gb ? gb.center.x : 0;
                    const gz = gb ? gb.center.z : 13.25;
                    const gMinY = gb ? (gb.center.y - gb.halfExtents.y) : 20.47;
                    const grateY = grb ? (grb.center.y + grb.halfExtents.y) : 11.40;
                    this.micraA = { gx, gz, gMinY, grateY };

                    // Position bottomless extraction FX directly under the naked portafilter basket!
                    this.brewFxRoot.setPosition(gx, gMinY - 2.28, gz);

                    // Real animated red pressure gauge needle on Micra's left brew gauge
                    if (dlb) {
                        const needle = new Node('GaugeNeedle');
                        const nmr = needle.addComponent(MeshRenderer);
                        nmr.mesh = utils.MeshUtils.createMesh(primitives.box({ width: 0.14, height: 1.28, length: 0.08 }));
                        nmr.material = this.makeStdMat('#d62b22', 0.1, 0.3);
                        needle.setPosition(dlb.center.x, dlb.center.y, dlb.center.z + dlb.halfExtents.z + 0.12);
                        this.stageBrew.addChild(needle);
                        this.gaugeNeedle = needle;
                    }

                    // Flush BOOKOO top-deck glass display on Micra drip tray scale
                    const db = new Node('BookooTopB');
                    const mrB = db.addComponent(MeshRenderer);
                    mrB.mesh = utils.MeshUtils.createMesh(primitives.quad());
                    mrB.material = this.makeTexUnlitMat(this.bookooBrew.texture, false);
                    db.setScale(10.1 * 0.84, 8.95 * 0.84, 1);
                    db.setRotationFromEuler(-90, 0, 0);
                    db.setPosition(gx, grateY + 0.02 + 1.815 * 0.84, gz);
                    this.stageBrew.addChild(db);

                    // Mount interactive Bottomless Portafilter RIGHT under Micra's real grouphead (handle left!)
                    mount('portafilter', this.stageBrew, (pf) => {
                        this.gearBrewPF = pf;
                        pf.setPosition(gx, gMinY - 2.35, gz);
                        pf.setRotationFromEuler(0, -80, 0);
                    });

                    mount('scale', this.stageBrew, (sc) => {
                        this.gearScaleBrew = sc;
                        sc.setScale(0.84, 0.84, 0.84);
                        sc.setPosition(gx, grateY + 0.02, gz);
                    });

                    mount('cup_espresso', this.stageBrew, (cup) => {
                        this.gearCupBrew = cup;
                        this.hideByName(cup, 'Coaster'); // CRITICAL: hide coaster so BOOKOO digits shine cleanly!
                        cup.setPosition(gx, grateY + 1.54, gz - 0.95);
                    });

                    this.applyMicraColor();
                });

                mount('cup_espresso', this.stageServe, (n) => { this.gearServeEsp = n; });
                mount('cup_iced', this.stageServe, (n) => { this.gearServeIced = n; });
                this.syncVisibility();
            };

            bundle.load(findKey('dosing_boat'), Prefab, () => finishMounts());
        });
    }

    private ensureSceneBuilt(): void {
        if (this.builtScene) return;
        this.builtScene = true;
        this.forceWarmAmbient();
        this.buildCafeBackdrop();
        this.buildProceduralProps();
        this.syncVisibility();
    }

    private collectMaterials(root: Node): void {
        const mr = root.getComponent(MeshRenderer);
        if (mr) {
            mr.materials.forEach((m) => {
                if (m && (m.name || '').toLowerCase().includes('body_paint')) this.micraPaintMats.push(m);
            });
        }
        root.children.forEach((c) => this.collectMaterials(c));
    }

    applyMicraColor(): void {
        const hex = MICRA_COLORS.find((c) => c.id === GameState.I.meta.micraColor)?.hex || '#eee9e0';
        const col = new Color().fromHEX(hex);
        this.micraPaintMats.forEach((m) => {
            try {
                m.setProperty('mainColor', col);
                m.setProperty('albedoScale', new Vec3(col.r / 255, col.g / 255, col.b / 255));
            } catch (_) {}
        });
    }

    syncVisibility(): void {
        const st = GameState.I.step;
        const gs = GameState.I;
        this.stageWeigh.active = st === 0;
        this.stageGrind.active = st === 1;
        this.stagePrep.active = st >= 2 && st <= 5;
        this.stageBrew.active = st === 6;
        this.stageServe.active = st === 7;
        this.gearPrepCupPivot.active = st === 2;
        if (this.gearWdt) this.gearWdt.active = st === 3;
        if (this.wdtRing) this.wdtRing.active = st === 3;
        if (this.gearDist) this.gearDist.active = st === 4;
        if (this.gearTamper) this.gearTamper.active = st === 5;
        if (this.dosingRing) this.dosingRing.active = st === 2 && gs.useDosingRing;
        if (this.puckScreen) this.puckScreen.active = st === 5 && gs.usePuckScreen;
        const showPuck = st >= 2 && st <= 5 && (st > 2 || gs.dosedProgress > 0.05);
        if (this.puckMesh) this.puckMesh.active = showPuck;
        if (this.puckTopDisc) this.puckTopDisc.active = showPuck;
        if (st !== 3) this.clumpDots.forEach((c) => (c.active = false));
        if (this.gearServeEsp) this.gearServeEsp.active = st === 7 && gs.drinkType === 'espresso';
        if (this.gearServeIced) this.gearServeIced.active = st === 7 && gs.drinkType !== 'espresso';
        this.iceGroup.active = st === 7 && gs.drinkType !== 'espresso' && gs.waterTemp === 'ice';
    }

    snapCameraForStep(st: number, immediate = false): void {
        this.userOrbiting = false;
        const a = this.micraA;
        switch (st) {
            case 0: this.camGoalTgt.set(0, 1.3, 0.2); this.camGoalDist = 39; this.camGoalYaw = 0.22; this.camGoalPitch = 0.50; break;
            case 1: this.camGoalTgt.set(0, 14.8, 1.5); this.camGoalDist = 96; this.camGoalYaw = 0.22; this.camGoalPitch = 0.22; break;
            case 2: this.camGoalTgt.set(0, 3.0, 0); this.camGoalDist = 38; this.camGoalYaw = 0.42; this.camGoalPitch = 0.34; break;
            case 3: this.camGoalTgt.set(0, 1.4, 0); this.camGoalDist = 28; this.camGoalYaw = 0; this.camGoalPitch = 1.40; break;
            case 4: this.camGoalTgt.set(0, 1.8, 0); this.camGoalDist = 28; this.camGoalYaw = 0; this.camGoalPitch = 0.96; break;
            case 5: this.camGoalTgt.set(0, 3.8, 0); this.camGoalDist = 44; this.camGoalYaw = 0.56; this.camGoalPitch = 0.26; break;
            case 6:
                if (GameState.I.brewCamMode === 'hero') { this.camGoalTgt.set(a.gx, a.grateY + 11.5, a.gz - 8); this.camGoalDist = 86; this.camGoalYaw = 0.38; this.camGoalPitch = 0.24; }
                else if (GameState.I.brewCamMode === 'top') { this.camGoalTgt.set(a.gx, a.grateY + 3.5, a.gz); this.camGoalDist = 34; this.camGoalYaw = 0.32; this.camGoalPitch = 0.88; }
                else { this.camGoalTgt.set(a.gx, a.grateY + 4.8, a.gz); this.camGoalDist = 33; this.camGoalYaw = 0.36; this.camGoalPitch = 0.14; }
                break;
            default: this.camGoalTgt.set(0, 3.4, 0); this.camGoalDist = 34; this.camGoalYaw = 0.42; this.camGoalPitch = 0.28; break;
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

    private spawnDrop(pool: Drop[], x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number): void {
        const d = pool.find((p) => !p.active);
        if (!d) return;
        d.active = true; d.life = life; d.vx = vx; d.vy = vy; d.vz = vz;
        d.node.active = true; d.node.setPosition(x, y, z);
    }

    private stepDrops(pool: Drop[], dt: number, grav: number, minY: number): void {
        for (const d of pool) {
            if (!d.active) continue;
            d.vy += grav * dt; d.life -= dt;
            const p = d.node.position;
            const ny = p.y + d.vy * dt;
            if (ny < minY || d.life <= 0) { d.active = false; d.node.active = false; continue; }
            d.node.setPosition(p.x + d.vx * dt, ny, p.z + d.vz * dt);
        }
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
        else if (gs.step === 3 || gs.step === 4) this.updatePuckSurface(dt);
        else if (gs.step === 5) this.updateTamp(dt);
        else if (gs.step === 6) this.updateBrew(dt);
        else if (gs.step === 7) this.updateServe(dt);
    }

    private updateWeigh(dt: number): void {
        const gs = GameState.I;
        if (gs.pouringBeans && gs.beanWeight < 26) {
            const rate = gs.beanWeight < gs.targetDose - 2.2 ? 4.8 : 1.75;
            gs.beanWeight = Math.min(26, +(gs.beanWeight + rate * dt).toFixed(2));
            this.beanSpawnT -= dt;
            if (this.beanSpawnT <= 0) {
                this.spawnDrop(this.fallBeans, (Math.random() - 0.5) * 0.9, 10.5, -0.95 + (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 1.4, -3.5, (Math.random() - 0.5) * 1.2, 0.85);
                this.beanSpawnT = rate > 3 ? 0.045 : 0.095;
            }
            if (this.clackCd <= 0) {
                SoundFX.I.playClack('ceramic', 0.55 + Math.random() * 0.35);
                this.clackCd = rate > 3 ? 0.06 + Math.random() * 0.05 : 0.12 + Math.random() * 0.08;
            }
        }
        this.stepDrops(this.fallBeans, dt, -36, 2.75);

        // Exact dosing_boat.glb inner-bowl golden-angle spiral scatter (ZERO clipping!)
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
        const bx = gs.activeBurrX();
        if (this.gearDosingCup) {
            const p = this.gearDosingCup.position;
            this.gearDosingCup.setPosition(p.x + (bx - p.x) * Math.min(1, dt * 10), 11.68, 10.9);
        }
        if (this.hopperBeanPile) {
            this.hopperBeanPile.active = gs.hopperFill > 0.03;
            this.hopperBeanPile.setPosition(bx, 30.2 + gs.hopperFill * 1.1, 0.6);
            this.hopperBeanPile.setScale(1, Math.max(0.15, gs.hopperFill), 1);
        }
        if (this.cupGroundsPile) {
            this.cupGroundsPile.active = gs.grindProgress > 0.05;
            this.cupGroundsPile.setPosition(bx, 12.2 + gs.grindProgress * 1.5, 10.9);
            this.cupGroundsPile.setScale(1, Math.max(0.12, gs.grindProgress), 1);
        }
        if (gs.pouringToHopper) {
            gs.hopperFill = Math.min(1, gs.hopperFill + dt * 1.25);
            this.grindSpawnT -= dt;
            if (this.grindSpawnT <= 0) {
                this.spawnDrop(this.grindFallPool, bx + (Math.random() - 0.5) * 1.4, 38, 0.6 + (Math.random() - 0.5) * 1.0, (Math.random() - 0.5) * 1.2, -6, (Math.random() - 0.5) * 1.0, 0.65);
                this.grindSpawnT = 0.04;
            }
            if (this.clackCd <= 0) { SoundFX.I.playClack('metal', 0.6); this.clackCd = 0.07; }
            if (gs.hopperFill >= 1) {
                gs.pouringToHopper = false; gs.hopperLoaded = true;
                gs.toast(`咖啡豆已倒入 ${gs.burrMode === 'conical' ? '100mm 锥刀' : '102mm 平刀'}`, 'good');
                gs.emit();
            }
        }
        if (gs.isGrinding) {
            const fin01 = 1 - (gs.grindSetting - 1) / 39;
            gs.grindProgress = Math.min(1, gs.grindProgress + dt * (0.30 + (1 - fin01) * 0.25));
            gs.hopperFill = Math.max(0, 1 - gs.grindProgress);
            this.grindSpawnT -= dt;
            if (this.grindSpawnT <= 0) {
                this.spawnDrop(this.grindFallPool, bx + (Math.random() - 0.5) * 0.55, 19.6, 10.9 + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.6, -4, (Math.random() - 0.5) * 0.6, 0.7);
                this.grindSpawnT = 0.035;
            }
            if (gs.grindProgress >= 1) {
                gs.isGrinding = false; gs.grindProgress = 1; gs.hopperLoaded = true;
                gs.groundWeight = Math.max(10, +(gs.beanWeight - 0.25).toFixed(1));
                SoundFX.I.stopGrind(); SoundFX.I.playChime();
                gs.toast(`磨粉完成 · ${gs.groundWeight.toFixed(1)}g`, 'good');
                gs.emit();
            }
        }
        this.stepDrops(this.grindFallPool, dt, -34, gs.isGrinding ? 13.0 : 30.2);
    }

    private updateDose(dt: number): void {
        const gs = GameState.I;
        const tilt = gs.pouringGrounds ? -105 * Math.min(1, gs.dosedProgress * 1.55) : 0;
        this.gearPrepCupPivot.setRotationFromEuler(0, 0, tilt);
        if (this.prepCupFill) {
            const rem = Math.max(0, 1 - gs.dosedProgress);
            this.prepCupFill.active = rem > 0.05;
            this.prepCupFill.setScale(1, Math.max(0.1, rem), 1);
        }
        if (gs.pouringGrounds && gs.dosedProgress < 1) {
            gs.dosedProgress = Math.min(1, gs.dosedProgress + dt * 0.68);
            this.doseSpawnT -= dt;
            if (this.doseSpawnT <= 0) {
                this.spawnDrop(this.doseFallPool, (Math.random() - 0.5) * 0.85, 6.2, (Math.random() - 0.5) * 0.85, (Math.random() - 0.5) * 0.8, -4.5, (Math.random() - 0.5) * 0.8, 0.75);
                this.doseSpawnT = 0.03;
            }
            if (Math.random() < dt * 8) SoundFX.I.playRustle();
            if (gs.dosedProgress >= 1) {
                gs.pouringGrounds = false;
                gs.basketDose = Math.max(10, +(gs.groundWeight || gs.targetDose).toFixed(1));
                this.puckDirty = true;
                gs.toast(`接粉完成 · ${gs.basketDose.toFixed(1)}g 入碗`, 'good');
                gs.emit();
            }
        }
        this.stepDrops(this.doseFallPool, dt, -30, 2.5);
        const s = Math.max(0.12, gs.dosedProgress);
        this.puckMesh?.setScale(1, s, 1);
        this.puckMesh?.active && (this.puckMesh.active = gs.dosedProgress > 0.05);
        if (this.puckTopDisc) {
            this.puckTopDisc.active = gs.dosedProgress > 0.05;
            this.puckTopDisc.setPosition(0, 1.05 + 1.66 * s, 0);
        }
    }

    private updatePuckSurface(dt: number): void {
        const gs = GameState.I;
        this.texTimer -= dt;
        if (this.puckDirty && this.texTimer <= 0) {
            this.puckTex.updatePuck(gs.step === 3 && gs.wdtXray);
            this.puckDirty = false;
            this.texTimer = 0.08;
        }
        // Show 3D clump bumps on puck surface during WDT (step 3) when not in X-ray mode
        let ci = 0;
        if (gs.step === 3 && !gs.wdtXray) {
            for (let y = 0; y < GRID && ci < this.clumpDots.length; y += 2) {
                for (let x = 0; x < GRID && ci < this.clumpDots.length; x += 2) {
                    const c = gs.grid[y][x];
                    if (!c.inside || c.clump < 0.28) continue;
                    const cl = this.clumpDots[ci++];
                    cl.active = true;
                    const nx = (x - GRID_C) / GRID_R;
                    const nz = (y - GRID_C) / GRID_R;
                    cl.setPosition(nx * 2.35, 2.74, nz * 2.35);
                    cl.setScale(0.7 + c.clump * 0.9, 0.55 + c.clump * 0.65, 0.7 + c.clump * 0.9);
                }
            }
        }
        for (let i = ci; i < this.clumpDots.length; i++) this.clumpDots[i].active = false;
        if (this.puckTopDisc) this.puckTopDisc.setPosition(0, 2.72, 0);
        this.puckMesh?.setScale(1, 1, 1);
    }

    private updateTamp(dt: number): void {
        const gs = GameState.I;
        gs.bubblePhase += dt * 2.1;
        if (!gs.tampDone && !gs.tampActive) {
            const amp = gs.upgrades.tamper ? 0.16 : 0.72;
            gs.bubbleX = Math.sin(gs.bubblePhase) * amp;
            gs.bubbleY = Math.cos(gs.bubblePhase * 0.82) * amp * 0.72;
        }
        if (gs.tampActive && !gs.tampDone) {
            gs.tampDepth = Math.min(1, gs.tampDepth + dt * 0.88);
            gs.tampForceKg = Math.min(22, gs.tampForceKg + dt * 11.2);
            gs.tampTiltX = gs.upgrades.tamper ? 0.4 : gs.bubbleX * 5.8;
            gs.tampTiltY = gs.upgrades.tamper ? 0.3 : gs.bubbleY * 4.8;
        }
        if (this.gearTamper) {
            this.gearTamper.setPosition(0, 6.0 - gs.tampDepth * 3.55, 0);
            const rx = (gs.tampActive || gs.tampDone ? gs.tampTiltY : gs.bubbleY * 4.5);
            const rz = -(gs.tampActive || gs.tampDone ? gs.tampTiltX : gs.bubbleX * 4.5);
            this.gearTamper.setRotationFromEuler(rx, 0, rz);
        }
        const ph = Math.max(0.55, 1 - gs.tampForceKg / 48);
        this.puckMesh?.setScale(1, ph, 1);
        if (this.puckTopDisc) this.puckTopDisc.setPosition(0, 1.05 + 1.66 * ph, 0);
    }

    private updateBrew(dt: number): void {
        const gs = GameState.I;
        const a = this.micraA;
        if (gs.brewing) {
            gs.stepExtractionPhysics(dt, () => SoundFX.I.playSpit());
            if (!gs.orderMode && gs.yieldWeight >= gs.targetYield) {
                gs.brewing = false; gs.brewDone = true; SoundFX.I.stopBrew(); gs.emit();
            }
        }
        // Animate brew paddle + red pressure gauge needle
        this.brewPaddleNodes.forEach((p) => {
            const tx = gs.brewing ? -1.1 : 0;
            p.setPosition(p.position.x + (tx - p.position.x) * Math.min(1, dt * 8), p.position.y, p.position.z);
        });
        if (this.gaugeNeedle) {
            const deg = 130 - (Math.min(12, gs.pressure) / 12) * 260;
            this.gaugeNeedle.setRotationFromEuler(0, 0, deg);
        }
        this.bookooBrew.update(gs.yieldWeight, gs.flowRate, gs.brewTime);

        // Update perforated basket underside texture periodically (~10Hz)
        this.texTimer -= dt;
        if (this.texTimer <= 0) {
            this.basketTex.updateBasketUnderside();
            this.texTimer = 0.09;
        }

        // Emerging beads across failing / active holes
        let bi = 0;
        if (gs.brewing && gs.flowRate > 0.06) {
            for (let y = 0; y < GRID && bi < this.basketBeads.length; y += 3) {
                for (let x = 0; x < GRID && bi < this.basketBeads.length; x += 3) {
                    const c = gs.grid[y][x];
                    if (!c.inside || c.wet < 0.25) continue;
                    const bd = this.basketBeads[bi++];
                    bd.active = true;
                    const nx = (x - GRID_C) / GRID_R;
                    const nz = (y - GRID_C) / GRID_R;
                    const drop = Math.min(0.42, c.flow * 0.14) + Math.sin(this.timeS * 12 + bi) * 0.04;
                    bd.setPosition(nx * 2.4, -0.14 - drop, nz * 2.4);
                    const sc = Math.max(0.5, Math.min(1.45, 0.55 + c.flow * 0.35));
                    bd.setScale(sc, sc * 1.35, sc);
                }
            }
        }
        for (let i = bi; i < this.basketBeads.length; i++) this.basketBeads[i].active = false;

        // Parabolic channeling sprays (呲液飞溅!)
        if (gs.brewing && gs.channelIndex > 0.24 && gs.flowRate > 0.4) {
            this.spraySpawnT -= dt;
            if (this.spraySpawnT <= 0) {
                const ang = Math.random() * Math.PI * 2;
                const spd = 2.8 + gs.channelIndex * 7.5;
                this.spawnDrop(this.sprayPool, Math.cos(ang) * 1.1, -0.22, Math.sin(ang) * 1.1, Math.cos(ang) * spd, -2.5, Math.sin(ang) * spd, 0.65);
                this.spraySpawnT = Math.max(0.03, 0.14 - gs.channelIndex * 0.1);
            }
        }
        this.stepDrops(this.sprayPool, dt, -26, -8.0);

        // Coalescing rat-tail cone + wobbling stream shifting cocoa -> honey -> blonde
        const show = gs.brewing && gs.flowRate > 0.14;
        if (this.streamCone) this.streamCone.active = show;
        if (this.streamTail) this.streamTail.active = show;
        if (this.brewGlow) this.brewGlow.active = show;
        if (show && this.streamTail && this.streamCone) {
            const bl = Math.max(0, Math.min(1, gs.blondAmount));
            const sr = Math.round(92 + bl * 112);
            const sg = Math.round(36 + bl * 78);
            const sb = Math.round(12 + bl * 36);
            this.streamMat?.setProperty('mainColor', new Color(sr, sg, sb, 255));

            const cScl = Math.max(0.32, Math.min(1.0, gs.flowRate * 0.52));
            this.streamCone.setScale(cScl, 0.72 + Math.min(0.45, gs.flowRate * 0.18), cScl);
            const liqWorldY = a.grateY + 2.0 + Math.min(3.8, (gs.yieldWeight / 60) * 3.8);
            const slen = Math.max(0.6, (a.gMinY - 2.95) - liqWorldY);
            const thick = Math.max(0.55, Math.min(2.2, gs.flowRate * 0.92));
            const wobX = Math.sin(this.timeS * 22) * (0.04 + gs.channelIndex * 0.36);
            const wobZ = Math.cos(this.timeS * 19) * gs.channelIndex * 0.24;
            this.streamTail.setScale(thick, slen, thick);
            this.streamTail.setPosition(wobX, -0.82 - slen * 0.5, wobZ);
        }

        const hasLiq = gs.yieldWeight > 0.25;
        if (this.cupLiquid) {
            this.cupLiquid.active = hasLiq;
            if (hasLiq) {
                const fh = Math.max(0.15, Math.min(3.8, (gs.yieldWeight / 60) * 3.8));
                const baseY = a.grateY + 2.0;
                const rScl = 0.84 + fh * 0.04;
                this.cupLiquid.setScale(rScl, fh, rScl);
                this.cupLiquid.setPosition(a.gx, baseY + fh * 0.5, a.gz - 0.95);
                if (this.cupCrema) {
                    this.cupCrema.active = true;
                    this.cupCrema.setScale(rScl, 1, rScl);
                    this.cupCrema.setPosition(a.gx, baseY + fh + 0.05, a.gz - 0.95);
                }
                if (this.cremaRipple) {
                    this.cremaRipple.active = gs.brewing && gs.flowRate > 0.22;
                    const rp = (this.timeS * 1.4) % 1;
                    this.cremaRipple.setPosition(a.gx, baseY + fh + 0.08, a.gz - 0.72);
                    this.cremaRipple.setScale(0.55 + rp * 2.4, 1, 0.55 + rp * 2.4);
                    this.cremaRippleMat?.setProperty('mainColor', new Color(229, 180, 110, Math.round((1 - rp) * 140)));
                }
            } else {
                if (this.cupCrema) this.cupCrema.active = false;
                if (this.cremaRipple) this.cremaRipple.active = false;
            }
        }
    }

    private updateServe(dt: number): void {
        const gs = GameState.I;
        const isEsp = gs.drinkType === 'espresso';
        const fh = isEsp ? 3.1 : 7.0;
        const sc = isEsp ? 0.88 : 1.06;
        if (this.serveLiq) {
            this.serveLiq.setScale(sc, fh / 3.6, sc);
            this.serveLiq.setPosition(0, 1.05 + fh * 0.5, 0);
        }
        if (this.serveCrema) {
            this.serveCrema.setScale(sc, 1, sc);
            this.serveCrema.setPosition(0, 1.05 + fh + 0.08, 0);
        }
        if (this.iceGroup.active) {
            this.iceGroup.children.forEach((ic, idx) => {
                ic.setPosition(Math.cos(idx * 1.1) * 1.0, 3.0 + idx * 0.8 + Math.sin(this.timeS * 2.0 + idx) * 0.14, Math.sin(idx * 1.1) * 1.0);
                ic.setRotationFromEuler(idx * 22, idx * 47 + this.timeS * 12, idx * 19);
            });
        }
        if (!this.userOrbiting) this.camGoalYaw += dt * 0.12;
    }
}
