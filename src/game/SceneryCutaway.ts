import Phaser from 'phaser';

const PIPELINE = 'scenery-cutaway';
const INNER_RADIUS = 24;
const OUTER_RADIUS = 34;
const BODY_CENTER_Y = 20;

const vertexShader = `
precision mediump float;
uniform mat4 uProjectionMatrix;
attribute vec2 inPosition;
attribute vec2 inTexCoord;
attribute vec4 inTint;
varying vec2 position;
varying vec2 uv;
varying vec4 tint;
void main() {
  gl_Position = uProjectionMatrix * vec4(inPosition, 1.0, 1.0);
  position = inPosition;
  uv = inTexCoord;
  tint = inTint;
}`;

const fragmentShader = `
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec2 center;
uniform vec2 radii;
varying vec2 position;
varying vec2 uv;
varying vec4 tint;
void main() {
  float opacity = smoothstep(radii.x, radii.y, distance(position, center));
  gl_FragColor = texture2D(uMainSampler, uv) * vec4(tint.bgr * tint.a, tint.a) * opacity;
}`;

type ScenerySprite = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
type Camera = Phaser.Cameras.Scene2D.Camera;

function screenCenter(camera: Camera, center: Phaser.Math.Vector2, output: Phaser.Math.Vector2): void {
  // Phaser uses this transform to batch scenery, but omits it from its Camera declarations.
  const { matrix } = camera as Camera & { matrix: Phaser.GameObjects.Components.TransformMatrix };
  matrix.transformPoint(center.x - camera.scrollX, center.y - camera.scrollY, output);
}

class CutawayPipeline extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline {
  private readonly screen = new Phaser.Math.Vector2();

  constructor(game: Phaser.Game, private readonly camera: Camera, private readonly center: Phaser.Math.Vector2) {
    super({ game, vertShader: vertexShader, fragShader: fragmentShader });
  }

  override onBind(): void {
    screenCenter(this.camera, this.center, this.screen);
    const zoom = this.camera.zoom;
    this.set2f('center', this.screen.x, this.screen.y);
    this.set2f('radii', INNER_RADIUS * zoom, OUTER_RADIUS * zoom);
  }
}

/** Canvas clips out the same area when WebGL is unavailable. */
class CanvasCutawayMask extends Phaser.Display.Masks.GeometryMask {
  private readonly screen = new Phaser.Math.Vector2();

  constructor(scene: Phaser.Scene, private readonly center: Phaser.Math.Vector2) {
    super(scene, new Phaser.GameObjects.Graphics(scene));
  }

  override preRenderCanvas(renderer: Phaser.Renderer.Canvas.CanvasRenderer, _object: Phaser.GameObjects.GameObject, camera: Camera): void {
    screenCenter(camera, this.center, this.screen);
    const ctx = renderer.currentContext;
    const transform = ctx.getTransform();
    ctx.save();
    ctx.resetTransform();
    ctx.beginPath();
    ctx.rect(camera.x, camera.y, camera.width, camera.height);
    const radius = (INNER_RADIUS + OUTER_RADIUS) / 2 * camera.zoom;
    ctx.moveTo(this.screen.x + radius, this.screen.y);
    ctx.arc(this.screen.x, this.screen.y, radius, 0, 2 * Math.PI);
    ctx.clip('evenodd');
    ctx.setTransform(transform);
  }

  override destroy(): void {
    this.geometryMask.destroy();
    super.destroy();
  }
}

/** Apply the cutaway only to scene artwork drawn in front of the focused character. */
export class SceneryCutaway {
  private readonly center = new Phaser.Math.Vector2();
  private readonly bounds = new Phaser.Geom.Rectangle();
  private readonly masked = new Set<ScenerySprite>();
  private readonly overlapping = new Set<ScenerySprite>();
  private readonly pipeline?: CutawayPipeline;
  private readonly canvasMask?: CanvasCutawayMask;

  constructor(private readonly scene: Phaser.Scene, private readonly camera: Camera) {
    const renderer = scene.game.renderer;
    if (renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      this.pipeline = new CutawayPipeline(scene.game, camera, this.center);
      renderer.pipelines.add(PIPELINE, this.pipeline);
    } else {
      this.canvasMask = new CanvasCutawayMask(scene, this.center);
    }
  }

  update(character: Phaser.GameObjects.Container | undefined, ...scenery: readonly (readonly object[])[]): void {
    if (character?.willRender(this.camera)) {
      this.center.set(character.x, character.y - BODY_CENTER_Y);
      for (const group of scenery) {
        for (const object of group) {
          if (!(object instanceof Phaser.GameObjects.Image || object instanceof Phaser.GameObjects.Sprite)) continue;
          if (object.depth <= character.depth || !object.willRender(this.camera) || object.texture.key === 'town-herb') continue;
          if (object.mask && object.mask !== this.canvasMask) continue;
          const bounds = object.getBounds(this.bounds);
          // Check the space occupied by the body. The cutaway itself extends past it.
          if (bounds.left > this.center.x + 9 || bounds.right < this.center.x - 9
            || bounds.top > character.y || bounds.bottom < this.center.y - 14) continue;
          this.overlapping.add(object);
          if (this.masked.has(object)) continue;
          if (this.pipeline) object.setPipeline(this.pipeline);
          else if (this.canvasMask) object.setMask(this.canvasMask);
          this.masked.add(object);
        }
      }
    }
    for (const object of this.masked) {
      if (this.overlapping.has(object)) continue;
      if (object.scene && this.pipeline && object.pipeline === this.pipeline) object.resetPipeline();
      if (object.scene && this.canvasMask && object.mask === this.canvasMask) object.clearMask();
      this.masked.delete(object);
    }
    this.overlapping.clear();
  }

  destroy(): void {
    this.update(undefined);
    const renderer = this.scene.game.renderer;
    if (this.pipeline && renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      renderer.pipelines.remove(PIPELINE);
      this.pipeline.destroy();
    }
    this.canvasMask?.destroy();
  }
}
