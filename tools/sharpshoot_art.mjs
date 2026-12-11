// Original PixelFX art for the Archer's directional Sharpshoot.
export function authorSharpshoot(add, { hex, rand, TAU }) {
  const gold = ['#37232c', '#694336', '#a47039', '#d6a448', '#ffcb66',
    '#ffe39b', '#fff3c8', '#fffcef'].map(hex);
  const directions = ['se', 'sw', 'nw', 'ne'];
  const axes = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const four = { directionOrder: directions };

  function view(row) {
    const [x, y] = axes[row];
    return (f, l, z = 0) => [x * f - y * l, (y * f + x * l) * .5 - z];
  }

  const ellipse = (project, a, r, z = 0) => project(Math.cos(a) * r, Math.sin(a) * r, z);
  function arc(p, project, a, span, r, z, tone) {
    const n = Math.ceil(r * span / 1.6);
    p.polyline(Array.from({ length: n + 1 }, (_, i) => ellipse(project, a + span * i / n, r, z)), gold[tone]);
  }

  function spark(p, [x, y], w, h, tone) {
    p.poly([[x, y - h], [x + 1, y - 1], [x + w, y], [x + 1, y + 1],
      [x, y + h], [x - 1, y + 1], [x - w, y], [x - 1, y - 1]], gold[tone]);
    p.line(x, y - h + 1, x, y + 1, gold[Math.min(7, tone + 2)]);
    p.dot(x + 1, y, gold[Math.min(7, tone + 1)]);
  }

  function charge(p, frame, _u, _t, row) {
    const project = view(row);
    const theta = frame / 8 * TAU;
    arc(p, project, 0, TAU, 23, 0, 2);
    arc(p, project, 0, TAU, 17, 0, 3);
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      arc(p, project, a + theta, .37, 23, 1, i % 2 ? 4 : 5);
      p.polyline([ellipse(project, a, 18), ellipse(project, a, 22)], gold[2]);
    }
    for (let i = 0; i < 4; i++) {
      const a = theta + i * TAU / 4;
      const shape = [ellipse(project, a - .11, 23), ellipse(project, a, 29), ellipse(project, a + .11, 23), ellipse(project, a, 21)];
      p.poly(shape, gold[2]);
      p.polyline([...shape, shape[0]], gold[i === 0 ? 6 : 4]);
    }
    for (let i = 0; i < 16; i++) {
      const rise = (frame / 8 + rand(i, 38)) % 1;
      if (rise > .84) continue;
      const angle = rand(i, 10) * TAU + .45 * rise;
      const r = 13 + rand(i, 26) * 13 - rise * 3;
      const at = ellipse(project, angle, r, rise * (9 + rand(i, 18) * 15));
      if (i % 5 === 0 && rise > .2 && rise < .67) spark(p, at, 2, 3, 4);
      else p.dot(...at, gold[rise < .5 ? 4 : 2]);
    }
  }

  function reticle(p, i, _u, _t, row) {
    const project = view(row);
    const step = i / 8 * TAU;
    const z = 3;
    const r = 28 + Math.sin(step) * 1.4;
    arc(p, project, 0, TAU, r, z, 1);
    for (let j = 0; j < 16; j++) {
      const a = j * TAU / 16;
      const tone = (j + i * 2) % 16 < 5 ? 6 : 3;
      arc(p, project, a + .04, .245, r - 2, z, tone);
      if (j % 4 === 0) {
        const tip = ellipse(project, a, r - 5, z);
        const stroke = [ellipse(project, a - .09, r + 5, z), tip, ellipse(project, a + .09, r + 5, z)];
        p.poly(stroke, gold[j === 2 ? 5 : 3]);
        p.polyline(stroke, gold[j === 2 ? 6 : 5]);
      }
    }
    spark(p, ellipse(project, step + .15, r, z), 2, 3, 5);
  }

  function launch(p, i, _u, _t, row) {
    const project = view(row);
    const r = [4, 7, 10, 14, 18, 21][i];
    for (let j = 0; j < 3; j++) {
      const trace = Array.from({ length: 32 }, (_, k) => {
        const a = k / 31 * 1.7 + (j * TAU / 3);
        return project(-3 - j * 4, Math.cos(a) * r, Math.sin(a) * r);
      });
      p.polyline(trace, gold[i < 3 ? 5 + j % 2 : 5 - (i - 3)]);
      p.polyline(trace.map(([x, y]) => [x - axes[row][0], y + 1]), gold[i < 4 ? 2 : 1]);
    }
    if (i < 3) spark(p, project(4, 0), [11, 8, 5][i], [15, 10, 6][i], 5);
    for (let j = 0; j < 11; j++) {
      const f = -3 - i * (3 + rand(j, 31) * 4);
      const l = (rand(j, 43) - .5) * (6 + i * 5);
      const at = project(f, l, rand(j, 3) * i * 3);
      p.dot(...at, gold[i < 3 ? 5 : 3]);
    }
  }

  function arrow(p, i, _u, _t, row) {
    const project = view(row);
    const tip = project(4, 0);
    const tail = -38 - i * 6;
    const wings = [tip, project(-13, 3, 1), project(tail, 0), project(-11, -3, -1)];
    p.poly(wings, gold[2]);
    p.poly([tip, project(-11, 2, 0), project(tail + 14, 0), project(-8, -1, 0)], gold[4]);
    p.polyline([project(tail + 18, 0), project(-9, 0), tip], gold[6]);
    const arrowhead = [tip, project(-4, 3, .7), project(-3, 0), project(-4, -3, -.7)];
    p.poly(arrowhead, gold[5]);
    p.polyline([arrowhead[3], tip, arrowhead[1]], gold[7]);
    for (let j = 0; j < 9; j++) {
      const f = tail + rand(j, i, 92) * 36;
      const [x, y] = project(f, (rand(j, 18) - .5) * 14, rand(j, 29) * 5);
      p.dot(x, y, gold[3 + j % 3]);
    }
  }

  function impact(p, i, _u, _t, row) {
    const project = view(row);
    const r = [9, 14, 20, 26, 31, 34, 36][i];
    for (let j = 0; j < 8; j++) {
      const a = j * TAU / 8;
      if (i < 5 || j % 2 === 0) arc(p, project, a + .1, .56 - .05 * i, r, -8,
        [6, 5, 4, 4, 3, 2, 1][i]);
      if (i < 3) {
        const f = j % 2 ? r * 1.3 : r;
        const a0 = ellipse(project, a + .13, 6, 1), a1 = ellipse(project, a, f, j % 2 ? 10 - i * 2 : -3);
        const a2 = ellipse(project, a - .13, 6, -1);
        p.poly([a0, a1, a2], gold[5 - i]);
        p.polyline([[0, 0], a1], gold[6 - i]);
      }
    }
    if (i < 3) spark(p, [0, 0], [15, 12, 6][i], [20, 12, 8][i], 5 - i);
    for (let j = 0; j < 26; j++) {
      if (i > 3 && rand(j, 34) < (i - 3) * .20) continue;
      const a = TAU * rand(j, 37), d = r * (.55 + rand(j, 7) * .62);
      const [x, y] = ellipse(project, a, d, 4 + i * (1 + rand(j, 30) * 3) - i * i * .31);
      if (j % 5 === 0 && i < 3) p.line(x, y, x + axes[row][0] * 2, y - 4, gold[4]);
      p.dot(x, y, gold[i < 2 ? 6 : i < 4 ? 4 : 2]);
    }
  }

  add('bow-charge', [112, 88], [56, 52], 8, 100, 'below', 'caster-feet', charge, { ...four, playback: 'loop' });
  add('target-lock', [112, 80], [56, 42], 8, 100, 'below', 'target-feet', reticle, { ...four, playback: 'loop' });
  add('release-shock', [112, 112], [56, 55], 6, [40, 45, 55, 65, 80, 100], 'above', 'bow-socket', launch, four);
  add('aimed-arrow', [152, 104], [76, 54], 4, 45, 'above', 'projectile', arrow, { ...four, playback: 'loop' });
  add('impact-star', [144, 128], [72, 63], 7, [45, 55, 65, 80, 100, 125, 150], 'above', 'target-torso',
    impact, { ...four, hitFrame: 0 });
}
