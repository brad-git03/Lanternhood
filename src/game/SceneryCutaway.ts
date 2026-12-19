import Phaser from 'phaser';
import { MAX_ACTIVE_PARTY } from '../sim/shop';

const PIPELINE = 'scenery-cutaway';
const INNER_RADIUS = 24;
const OUTER_RADIUS = 34;
const BODY_CENTER_Y = 20;

const vertexShader = `
precision mediump float;
uniform mat4 uProjectionMatrix;
attribute vec2 inPosition;
attribute vec2 inTexCoord;
attribute float inTexId;
attribute float inTintEffect;
attribute vec4 inTint;
varying vec2 position;
varying vec2 uv;
varying float textureId;
varying float tintEffect;
varying vec4 tint;
void main() {
  gl_Position = uProjectionMatrix * vec4(inPosition, 1.0, 1.0);
  position = inPosition;
  uv = inTexCoord;
  textureId = inTexId;
  tintEffect = inTintEffect;
  tint = inTint;
}`;

const fragmentShader = `
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec2 centers[${MAX_ACTIVE_PARTY}];
uniform int centerCount;
uniform vec2 radii;
varying vec2 position;
varying vec2 uv;
varying float textureId;
varying float tintEffect;
varying vec4 tint;
void main() {
  // SinglePipeline binds its texture to unit zero. Keep its full vertex layout active.
  if (textureId != 0.0) discard;
  float opacity = 1.0;
  for (int i = 0; i < ${MAX_ACTIVE_PARTY}; i++) {
    if (i < centerCount) {
      opacity = min(opacity, smoothstep(radii.x, radii.y, distance(position, centers[i])));
    }
  }
  vec4 texel = texture2D(uMainSampler, uv);
  vec4 tintColor = vec4(tint.bgr * tint.a, tint.a);
  vec4 color = texel * tintColor;
  if (tintEffect == 1.0) {
    color.rgb = mix(texel.rgb, tintColor.rgb, texel.a);
  } else if (tintEffect == 2.0) {
    color = tintColor;
  }
  gl_FragColor = color * opacity;
}`;

type ScenerySprite = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
type Camera = Phaser.Cameras.Scene2D.Camera;
type Character = Phaser.GameObjects.Container;
type SpriteCutaways = ReadonlyMap<Phaser.GameObjects.GameObject, readonly Character[]>;

function screenCenter(camera: Camera, character: Character, output: Phaser.Math.Vector2): void {
  // Phaser uses this transform to batch scenery, but omits it from its Camera declarations.
  const { matrix } = camera as Camera & { matrix: Phaser.GameObjects.Components.TransformMatrix };
  matrix.transformPoint(character.x - camera.scrollX, character.y - BODY_CENTER_Y - camera.scrollY, output);
}

class CutawayPipeline extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline {
  private readonly screen = new Phaser.Math.Vector2();
  private readonly centers = new Float32Array(MAX_ACTIVE_PARTY * 2);

  constructor(game: Phaser.Game, private readonly camera: Camera, private readonly cutaways: SpriteCutaways) {
    super({ game, vertShader: vertexShader, fragShader: fragmentShader });
  }

  override onBind(object?: Phaser.GameObjects.GameObject): void {
    const characters = object ? this.cutaways.get(object) : undefined;
    if (!characters) return;

    // Each prop has its own circles. Draw the prior batch before changing its uniforms.
    this.flush();
    const count = Math.min(characters.length, MAX_ACTIVE_PARTY);
    for (let i = 0; i < count; i++) {
      screenCenter(this.camera, characters[i], this.screen);
      this.centers[i * 2] = this.screen.x;
      this.centers[i * 2 + 1] = this.screen.y;
    }
    const zoom = this.camera.zoom;
    this.set2fv('centers', this.centers);
    this.set1i('centerCount', count);
    this.set2f('radii', INNER_RADIUS * zoom, OUTER_RADIUS * zoom);
  }
}

/** Canvas clips out the same area when WebGL is unavailable. */
class CanvasCutawayMask extends Phaser.Display.Masks.GeometryMask {
  private readonly screen = new Phaser.Math.Vector2();

  constructor(scene: Phaser.Scene, private readonly cutaways: SpriteCutaways) {
    super(scene, new Phaser.GameObjects.Graphics(scene));
  }

  override preRenderCanvas(renderer: Phaser.Renderer.Canvas.CanvasRenderer, object: Phaser.GameObjects.GameObject, camera: Camera): void {
    const ctx = renderer.currentContext;
    const transform = ctx.getTransform();
    ctx.save();
    ctx.resetTransform();
    const radius = (INNER_RADIUS + OUTER_RADIUS) / 2 * camera.zoom;
    for (const character of this.cutaways.get(object) ?? []) {
      screenCenter(camera, character, this.screen);
      ctx.beginPath();
      ctx.rect(camera.x, camera.y, camera.width, camera.height);
      ctx.moveTo(this.screen.x + radius, this.screen.y);
      ctx.arc(this.screen.x, this.screen.y, radius, 0, 2 * Math.PI);
      // Clip each exterior in turn so overlapping circles also stay transparent.
      ctx.clip('evenodd');
    }
    ctx.setTransform(transform);
  }

  override destroy(): void {
    this.geometryMask.destroy();
    super.destroy();
  }
}

/** Apply each character's cutaway only to scene artwork drawn in front of them. */
export class SceneryCutaway {
  private readonly bounds = new Phaser.Geom.Rectangle();
  private readonly masked = new Set<ScenerySprite>();
  private readonly cutaways = new Map<Phaser.GameObjects.GameObject, Character[]>();
  private readonly pipeline?: CutawayPipeline;
  private readonly canvasMask?: CanvasCutawayMask;

  constructor(private readonly scene: Phaser.Scene, private readonly camera: Camera) {
    const renderer = scene.game.renderer;
    if (renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      this.pipeline = new CutawayPipeline(scene.game, camera, this.cutaways);
      renderer.pipelines.add(PIPELINE, this.pipeline);
    } else {
      this.canvasMask = new CanvasCutawayMask(scene, this.cutaways);
    }
  }

  update(targets: readonly Character[], ...scenery: readonly (readonly object[])[]): void {
    const characters = targets.filter((character) => character.willRender(this.camera));
    this.cutaways.clear();
    if (characters.length) {
      const backDepth = Math.min(...characters.map((character) => character.depth));
      for (const group of scenery) {
        for (const object of group) {
          if (!(object instanceof Phaser.GameObjects.Image || object instanceof Phaser.GameObjects.Sprite)) continue;
          if (object.depth <= backDepth || !object.willRender(this.camera) || object.texture.key === 'town-herb') continue;
          if (object.mask && object.mask !== this.canvasMask) continue;
          const bounds = object.getBounds(this.bounds);
          for (const character of characters) {
            // Check the space occupied by the body. The cutaway itself extends past it.
            if (object.depth <= character.depth || bounds.left > character.x + 9 || bounds.right < character.x - 9
              || bounds.top > character.y || bounds.bottom < character.y - BODY_CENTER_Y - 14) continue;
            const overlaps = this.cutaways.get(object);
            if (overlaps) overlaps.push(character);
            else this.cutaways.set(object, [character]);
          }
          if (!this.cutaways.has(object)) continue;
          if (this.masked.has(object)) continue;
          if (this.pipeline) object.setPipeline(this.pipeline);
          else if (this.canvasMask) object.setMask(this.canvasMask);
          this.masked.add(object);
        }
      }
    }
    for (const object of this.masked) {
      if (this.cutaways.has(object)) continue;
      if (object.scene && this.pipeline && object.pipeline === this.pipeline) object.resetPipeline();
      if (object.scene && this.canvasMask && object.mask === this.canvasMask) object.clearMask();
      this.masked.delete(object);
    }
  }

  destroy(): void {
    this.update([]);
    const renderer = this.scene.game.renderer;
    if (this.pipeline && renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      renderer.pipelines.remove(PIPELINE);
      this.pipeline.destroy();
    }
    this.canvasMask?.destroy();
  }
}
