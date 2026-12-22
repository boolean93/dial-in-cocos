import { AudioClip, AudioSource, Node, resources } from 'cc';
import { WxBridge } from './WxBridge';

/**
 * Low-latency Cocos Creator 3.8 audio pool loading lean 22.05kHz synthesized coffee foley WAVs.
 */
export class SoundFX {
    static readonly I = new SoundFX();
    enabled = true;

    private clips = new Map<string, AudioClip>();
    private pool: AudioSource[] = [];
    private poolIdx = 0;
    private grindSrc: AudioSource | null = null;
    private brewSrc: AudioSource | null = null;

    init(host: Node): void {
        if (this.pool.length) return;
        for (let i = 0; i < 6; i++) {
            this.pool.push(host.addComponent(AudioSource));
        }
        this.grindSrc = host.addComponent(AudioSource);
        this.grindSrc.loop = true;
        this.grindSrc.volume = 0.45;
        this.brewSrc = host.addComponent(AudioSource);
        this.brewSrc.loop = true;
        this.brewSrc.volume = 0.42;

        const keys = [
            'bean_ceramic_0', 'bean_ceramic_1', 'bean_ceramic_2', 'bean_ceramic_3',
            'bean_metal_0', 'bean_metal_1', 'bean_metal_2', 'bean_metal_3',
            'grind_loop', 'brew_loop', 'channel_spit', 'powder_rustle',
            'tamp_thump', 'ui_click', 'cash_chime',
        ];
        keys.forEach((k) => {
            resources.load(`audio/${k}`, AudioClip, (err, clip) => {
                if (!err && clip) {
                    this.clips.set(k, clip);
                    if (k === 'grind_loop' && this.grindSrc) this.grindSrc.clip = clip;
                    if (k === 'brew_loop' && this.brewSrc) this.brewSrc.clip = clip;
                }
            });
        });
    }

    toggle(): boolean {
        this.enabled = !this.enabled;
        if (!this.enabled) { this.stopGrind(); this.stopBrew(); }
        return this.enabled;
    }

    private playOne(key: string, vol = 0.6): void {
        if (!this.enabled || !this.pool.length) return;
        const clip = this.clips.get(key);
        if (!clip) return;
        const src = this.pool[this.poolIdx++ % this.pool.length];
        src.playOneShot(clip, vol);
    }

    playClack(surface: 'ceramic' | 'metal' = 'ceramic', vol = 0.55): void {
        const i = Math.floor(Math.random() * 4);
        this.playOne(`bean_${surface}_${i}`, vol);
        if (Math.random() < 0.35) WxBridge.vibrate('light');
    }

    playClick(): void { this.playOne('ui_click', 0.35); WxBridge.vibrate('light'); }
    playChime(): void { this.playOne('cash_chime', 0.55); WxBridge.vibrate('medium'); }
    playTamp(): void { this.playOne('tamp_thump', 0.72); WxBridge.vibrate('heavy'); }
    playRustle(): void { this.playOne('powder_rustle', 0.38); }
    playSpit(): void { this.playOne('channel_spit', 0.55); WxBridge.vibrate('light'); }

    startGrind(): void {
        if (!this.enabled || !this.grindSrc || !this.grindSrc.clip) return;
        if (!this.grindSrc.playing) this.grindSrc.play();
    }
    stopGrind(): void { this.grindSrc?.stop(); }

    startBrew(): void {
        if (!this.enabled || !this.brewSrc || !this.brewSrc.clip) return;
        if (!this.brewSrc.playing) this.brewSrc.play();
    }
    stopBrew(): void { this.brewSrc?.stop(); }
}
