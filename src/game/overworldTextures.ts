import Phaser from 'phaser';

const MIP_BORDER = 8;

/** Give each frame its own border so zoomed-out sampling cannot pick up the next frame. */
function drawFrame(context: CanvasRenderingContext2D, image: HTMLImageElement, frame: Phaser.Textures.Frame, x: number, y: number): void {
  const { cutX, cutY, cutWidth, cutHeight } = frame;
  const columns = [
    [cutX, 1, x - MIP_BORDER, MIP_BORDER],
    [cutX, cutWidth, x, cutWidth],
    [cutX + cutWidth - 1, 1, x + cutWidth, MIP_BORDER],
  ];
  const rows = [
    [cutY, 1, y - MIP_BORDER, MIP_BORDER],
    [cutY, cutHeight, y, cutHeight],
    [cutY + cutHeight - 1, 1, y + cutHeight, MIP_BORDER],
  ];
  for (const [sx, sw, dx, dw] of columns) {
    for (const [sy, sh, dy, dh] of rows) context.drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh);
  }
}

/**
 * Switch only the magnification filter of a packed overworld texture, keeping its mipmapped
 * minification. Zoomed in, the scene renders at a whole-number zoom with NEAREST so every
 * source pixel covers the same block of canvas pixels; zoomed out, LINEAR blends between mips.
 */
export function setOverworldMagFilter(textures: Phaser.Textures.TextureManager, key: string, nearest: boolean): void {
  const renderer = textures.game.renderer;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
  const wrapper = textures.get(key).source[0]?.glTexture;
  if (!wrapper?.webGLTexture) return;
  const gl = renderer.gl;
  const filter = nearest ? gl.NEAREST : gl.LINEAR;
  if (wrapper.magFilter === filter) return;
  gl.activeTexture(gl.TEXTURE0);
  const current = gl.getParameter(gl.TEXTURE_BINDING_2D);
  gl.bindTexture(gl.TEXTURE_2D, wrapper.webGLTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  wrapper.magFilter = filter;
  if (current) gl.bindTexture(gl.TEXTURE_2D, current);
}

export function filterOverworldTexture(textures: Phaser.Textures.TextureManager, key: string): void {
  const texture = textures.get(key);
  const renderer = textures.game.renderer;
  const image = texture.getSourceImage();
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) {
    texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return;
  }
  if (!(image instanceof HTMLImageElement)) return;

  // WebGL 1 requires power-of-two dimensions for mipmaps.
  const names = texture.getFrameNames();
  const frames = (names.length ? names : ['__BASE']).map((name) => texture.get(name));
  const { cutWidth, cutHeight } = frames[0];
  const columns = Math.max(1, Math.floor(image.width / cutWidth));
  const strideX = cutWidth + MIP_BORDER * 2;
  const strideY = cutHeight + MIP_BORDER * 2;
  const width = 2 ** Math.ceil(Math.log2(columns * strideX));
  const height = 2 ** Math.ceil(Math.log2(Math.ceil(frames.length / columns) * strideY));
  const maxSize = renderer.getMaxTextureSize();
  if (width > maxSize || height > maxSize || frames.some((frame) => frame.cutWidth !== cutWidth || frame.cutHeight !== cutHeight)) {
    texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  context.imageSmoothingEnabled = false;
  const placements = frames.map((frame, index) => {
    const x = (index % columns) * strideX + MIP_BORDER;
    const y = Math.floor(index / columns) * strideY + MIP_BORDER;
    drawFrame(context, image, frame, x, y);
    return { name: frame.name, x, y };
  });

  textures.remove(key);
  const packed = textures.create(key, canvas)!;
  if (names.length) packed.add('__BASE', 0, 0, 0, width, height);
  for (const { name, x, y } of placements) {
    packed.add(name, 0, x, y, cutWidth, cutHeight);
  }
  const gl = renderer.gl;
  packed.source[0].glTexture!.update(canvas, width, height, false,
    gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.RGBA);
}
