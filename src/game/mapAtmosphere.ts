import Phaser from 'phaser';
import {
  dayNightClock,
  getBiomeAtmosphere,
  isOutdoorMap,
  type BiomeParticleKind,
  type DayNightState,
} from './dayNight';

export const RADIAL_GLOW_KEY = '__atmosphere-radial-glow';
const PARTICLE_POOL_SIZE = 30;

interface LightEntry {
  halo: Phaser.GameObjects.Image;
  groundPool?: Phaser.GameObjects.Image;
  baseScale: number;
  baseAlpha: number;
  phase: number;
}

interface AmbientParticle {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  size: number;
  phase: number;
  speed: number;
}

/** Generate a smooth 64x64 white radial gradient texture once for soft additive light pools & fireflies. */
export function ensureRadialGlowTexture(scene: Phaser.Scene): string {
  if (scene.textures.exists(RADIAL_GLOW_KEY)) return RADIAL_GLOW_KEY;
  if (typeof document === 'undefined') return RADIAL_GLOW_KEY;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.55)');
    grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.14)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  scene.textures.addCanvas(RADIAL_GLOW_KEY, canvas);
  return RADIAL_GLOW_KEY;
}

function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Purely visual outdoor atmosphere layer for OverworldScene:
 * - Screen-space Day/Night color-grade overlay (1 draw call)
 * - Soft additive warm lantern glows (lampposts, braziers, toadstools, party leader lantern)
 * - Pooled camera-viewport biome ambient particles (fireflies, pollen, dust, spores, snow)
 */
export class MapAtmosphereView {
  private readonly scene: Phaser.Scene;
  private readonly overlay: Phaser.GameObjects.Rectangle;
  private readonly leaderGlow: Phaser.GameObjects.Image;
  private readonly particles: AmbientParticle[] = [];
  private lights: LightEntry[] = [];
  private active = false;
  private particleKind: BiomeParticleKind = 'lanternhold';
  private reducedMotion = prefersReducedMotion();

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    ensureRadialGlowTexture(scene);

    // Full-screen color grade above world sprites, below combat popups (5000) & labels (50000).
    this.overlay = scene.add.rectangle(0, 0, scene.scale.width || 1280, scene.scale.height || 720, 0x0e1836, 0)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(4500)
      .setVisible(false);

    // Warm golden aura around the player's party leader / Lantern Warden at dusk & night.
    this.leaderGlow = scene.add.image(0, 0, RADIAL_GLOW_KEY)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xffce6c)
      .setScale(2.8)
      .setDepth(4600)
      .setAlpha(0)
      .setVisible(false);

    const w = scene.scale.width || 1280;
    const h = scene.scale.height || 720;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const sprite = scene.add.image(x, y, RADIAL_GLOW_KEY)
        .setScrollFactor(0)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(4700)
        .setVisible(false);
      this.particles.push({
        sprite,
        x,
        y,
        size: 0.14 + Math.random() * 0.22,
        phase: Math.random() * Math.PI * 2,
        speed: 0.7 + Math.random() * 1.1,
      });
    }
  }

  setMap(mapId: string): void {
    this.clearLights();
    this.reducedMotion = prefersReducedMotion();
    this.active = isOutdoorMap(mapId);
    if (!this.active) {
      this.overlay.setVisible(false);
      this.leaderGlow.setVisible(false);
      for (const p of this.particles) p.sprite.setVisible(false);
      return;
    }
    this.particleKind = getBiomeAtmosphere(mapId).particleKind;
    this.overlay.setVisible(true);
    for (const p of this.particles) {
      p.sprite.setVisible(!this.reducedMotion);
    }
  }

  /** Register a static outdoor light source (lantern post, brazier, glowing toadstools). */
  addLight(x: number, y: number, radiusPx: number, color: number, groundY?: number): void {
    if (!this.active) return;
    const scale = Math.max(0.5, (radiusPx * 2) / 64);
    const halo = this.scene.add.image(Math.round(x), Math.round(y), RADIAL_GLOW_KEY)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(color)
      .setScale(scale)
      .setDepth(4600)
      .setAlpha(0);

    let groundPool: Phaser.GameObjects.Image | undefined;
    if (groundY !== undefined) {
      groundPool = this.scene.add.image(Math.round(x), Math.round(groundY), RADIAL_GLOW_KEY)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(color)
        .setScale(scale * 0.85, scale * 0.4)
        .setDepth(-88)
        .setAlpha(0);
    }

    this.lights.push({
      halo,
      groundPool,
      baseScale: scale,
      baseAlpha: 0.55,
      phase: (x * 0.03 + y * 0.05) % (Math.PI * 2),
    });
  }

  clearLights(): void {
    for (const l of this.lights) {
      l.halo.destroy();
      l.groundPool?.destroy();
    }
    this.lights = [];
  }

  update(
    deltaMs: number,
    nowMs: number,
    leaderPos?: { x: number; y: number } | null,
    castShadowChunks?: readonly Phaser.GameObjects.RenderTexture[],
  ): DayNightState {
    const state = dayNightClock.getState(nowMs);
    if (!this.active) return state;

    const cam = this.scene.cameras.main;
    const w = this.scene.scale.width || cam.width || 1280;
    const h = this.scene.scale.height || cam.height || 720;
    // Keep screen-space overlay sized to viewport even when camera zooms
    const zoom = cam.zoom || 1;
    const coverW = Math.ceil(w / zoom) + 16;
    const coverH = Math.ceil(h / zoom) + 16;
    const ox = Math.floor((w - coverW) / 2);
    const oy = Math.floor((h - coverH) / 2);
    this.overlay.setPosition(ox, oy).setSize(coverW, coverH);
    this.overlay.setFillStyle(state.overlayColor, state.overlayAlpha);
    this.overlay.setVisible(state.overlayAlpha > 0.004);

    // Gently soften directional cast shadow chunks at night while contact shadows stay grounded
    if (castShadowChunks) {
      for (const chunk of castShadowChunks) {
        if (chunk.active && Math.abs(chunk.alpha - state.castShadowFade) > 0.005) {
          chunk.setAlpha(state.castShadowFade);
        }
      }
    }

    // Update static warm light sources (cull off-screen for zero wasted work)
    const nowSec = nowMs / 1000;
    const glowFactor = 0.08 + state.nightIntensity * 0.92;
    const view = cam.worldView;
    for (const l of this.lights) {
      const flicker = 0.93 + 0.07 * Math.sin(nowSec * 4.8 + l.phase);
      const inView = l.halo.x >= view.left - 160 && l.halo.x <= view.right + 160
        && l.halo.y >= view.top - 160 && l.halo.y <= view.bottom + 160;
      const show = inView && glowFactor > 0.09;
      l.halo.setVisible(show);
      if (show) {
        l.halo.setAlpha(l.baseAlpha * glowFactor * flicker);
        l.halo.setScale(l.baseScale * (0.97 + 0.03 * flicker));
      }
      if (l.groundPool) {
        l.groundPool.setVisible(show);
        if (show) l.groundPool.setAlpha(0.28 * glowFactor * flicker);
      }
    }

    // Party leader / Lantern Warden warm lantern glow
    if (leaderPos && state.nightIntensity > 0.12) {
      const flicker = 0.94 + 0.06 * Math.sin(nowSec * 5.1);
      this.leaderGlow
        .setVisible(true)
        .setPosition(Math.round(leaderPos.x), Math.round(leaderPos.y - 24))
        .setAlpha(0.46 * state.nightIntensity * flicker)
        .setScale(2.7 * (0.97 + 0.03 * flicker));
    } else {
      this.leaderGlow.setVisible(false);
    }

    // Update camera-viewport biome ambient particles
    if (!this.reducedMotion) {
      const dt = Math.min(0.05, Math.max(0, deltaMs / 1000));
      const pad = 16;
      const minX = ox - pad;
      const maxX = ox + coverW + pad;
      const minY = oy - pad;
      const maxY = oy + coverH + pad;
      const spanX = Math.max(1, maxX - minX);
      const spanY = Math.max(1, maxY - minY);

      for (const p of this.particles) {
        if (this.particleKind === 'frostveil') {
          p.x += (12 + Math.sin(nowSec * p.speed + p.phase) * 9) * dt;
          p.y += (24 + p.size * 38) * dt;
        } else if (this.particleKind === 'steppe') {
          p.x += (26 + p.size * 28) * dt;
          p.y += Math.sin(nowSec * 1.4 + p.phase) * 6 * dt;
        } else if (this.particleKind === 'mirewood') {
          p.x += Math.sin(nowSec * 0.9 + p.phase) * 8 * dt;
          p.y -= (7 + p.speed * 4) * dt;
        } else if (this.particleKind === 'mining') {
          p.x += Math.sin(nowSec * 0.6 + p.phase) * 5 * dt;
          p.y -= (3 + p.speed * 2) * dt;
        } else {
          // lanternhold / fields / forest: gentle pollen by day, drifting fireflies at dusk/night
          p.x += Math.sin(nowSec * 0.8 + p.phase) * 11 * dt + 4 * dt;
          p.y += Math.cos(nowSec * 0.7 + p.phase) * 8 * dt - 2 * dt;
        }

        if (p.x > maxX) p.x -= spanX;
        if (p.x < minX) p.x += spanX;
        if (p.y > maxY) p.y -= spanY;
        if (p.y < minY) p.y += spanY;

        const pulse = 0.5 + 0.5 * Math.sin(nowSec * 2.4 * p.speed + p.phase);
        p.sprite.setPosition(p.x, p.y).setVisible(true);

        if (this.particleKind === 'frostveil') {
          p.sprite.setTint(0xeaf5ff).setScale(p.size * 0.65).setAlpha(0.28 + pulse * 0.36);
        } else if (this.particleKind === 'steppe') {
          p.sprite.setTint(0xf4d49e).setScale(p.size * 0.7, p.size * 0.42).setAlpha(0.14 + pulse * 0.18);
        } else if (this.particleKind === 'mirewood') {
          p.sprite.setTint(0x7ef8ca).setScale(p.size * 0.9).setAlpha((0.22 + pulse * 0.44) * (0.6 + state.nightIntensity * 0.4));
        } else if (this.particleKind === 'mining') {
          p.sprite.setTint(0xd6d2c8).setScale(p.size * 0.55).setAlpha(0.14 + pulse * 0.18);
        } else if (state.nightIntensity > 0.25) {
          // Warm fireflies at dusk & night
          const a = (0.22 + pulse * 0.62) * Math.min(1, state.nightIntensity * 1.15);
          p.sprite.setTint(0xffdf78).setScale(p.size * 1.35).setAlpha(a);
        } else {
          // Subtle daytime pollen
          p.sprite.setTint(0xf6f0c8).setScale(p.size * 0.55).setAlpha(0.12 + pulse * 0.16);
        }
      }
    }

    return state;
  }

  destroy(): void {
    this.clearLights();
    this.overlay.destroy();
    this.leaderGlow.destroy();
    for (const p of this.particles) p.sprite.destroy();
    this.particles.length = 0;
  }
}
