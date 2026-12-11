// Original PixelFX art for the Rogue's directional Sonic Slash.
export function authorSonicSlash(add, { hex, rand, TAU }) {
  const palette = (...colors) => colors.map(hex);
  const c = palette('#211728', '#432232', '#702839', '#992b40', '#d23847', '#ff554a',
    '#ff8b51', '#ffc66f', '#ffe9ad', '#fff8e7');
  const smoke = palette('#17141f', '#241c2c', '#352536', '#4a3548', '#6b4759');
  const directions = ['se', 'sw', 'nw', 'ne'];
  const vectors = [[1, 1], [-1, 1], [-1, -1], [1, -1]];

  function view(row) {
    const [x, y] = vectors[row];
    return (f, side, z = 0) => [x * f - y * side, (y * f + x * side) * .5 - z];
  }

  function ribbon(p, samples, base, shine, trim = 3) {
    const outside = samples.map(([edge]) => edge);
    const inside = samples.map(([, edge]) => edge);
    p.poly([...outside, ...inside.reverse()], c[base]);
    p.polyline(outside, c[base + 1]);
    if (outside.length > trim * 2) p.polyline(outside.slice(trim, -trim), c[shine]);
  }

  function helix(p, i, _u, _t, row) {
    const project = view(row);
    for (let strand = 0; strand < 2; strand++) {
      const samples = [];
      for (let k = 0; k <= 44; k++) {
        const t = k / 44;
        const a = t * TAU * 1.18 - i * .86 + strand * Math.PI;
        const r = (8 + 10 * Math.sin(Math.PI * t)) * [1, 1, 1, .91, .64][i];
        const f = -33 + t * 58;
        const side = Math.cos(a) * r, z = 18 + Math.sin(a) * r;
        const width = Math.sin(Math.PI * t) * (i === 4 ? 2.5 : 4.4);
        samples.push([project(f, side, z + width), project(f, side - .5, z - width)]);
      }
      ribbon(p, samples, i === 4 ? 1 + strand : 2 + strand, i === 4 ? 4 : 6 + strand, 7);
    }
    const streak = [project(-28, 0, 14), project(20 + i * 1.2, 0, 19), project(2, 3, 14), project(-16, -2, 13)];
    p.poly(streak, c[i === 4 ? 3 : 5]);
    p.polyline(streak.slice(0, 2), c[i === 4 ? 6 : 8]);
    for (let j = 0; j < 21; j++) {
      if (i === 4 && j % 2) continue;
      const f = -30 + rand(j, 51) * 55 - i * 1.4, s = (rand(j, 92) - .5) * 36;
      const [x, y] = project(f, s, 5 + rand(j, 13) * 27);
      p.dot(x, y, c[3 + j % 4]);
    }
  }

  function blade(p, project, angle, radius, phase, offset, tone) {
    const samples = [];
    const reach = [1.3, 2, 2.12][phase];
    for (let j = 0; j <= 31; j++) {
      const u = j / 31, a = angle - reach * (1 - u);
      const f = Math.cos(a) * radius;
      const s = Math.sin(a) * radius;
      const height = Math.sin(u * Math.PI * .91) * (15 + offset) - 6;
      const w = Math.sin(u * Math.PI) ** .8 * (phase === 1 ? 6 : 3);
      samples.push([project(f, s, height), project(f - w * Math.cos(a), s - w * Math.sin(a), height - w * .61)]);
    }
    ribbon(p, samples, tone, phase === 1 ? 9 : phase === 0 ? 6 : 5, 5);
  }

  function cuts(p, frame, _u, _t, row) {
    const project = view(row);
    const variant = Math.floor(frame / 3);
    const phase = frame % 3;
    const step = [-.20, 1.20, .55][variant] + [0, .17, .72][phase];
    const r = [22, 27, 31][variant] + phase * 3;
    blade(p, project, step + Math.PI, r + 1, phase, -4, phase === 1 ? 4 : 2);
    blade(p, project, step, r, phase, 4, phase === 1 ? 5 : 3);
    if (phase !== 0) {
      const span = phase === 1 ? r * 1.25 : r;
      const a = project(-span, -4, -7), b = project(span, 4, 12);
      const d = project(-9, 19, -12), e = project(13, -20, 15);
      p.poly([a, project(0, 0, -3), b, project(0, 0, 4)], c[phase === 1 ? 5 : 2]);
      if (phase === 1) {
        p.polyline([a, [0, 0], b], c[9]);
        p.polyline([d, [0, 0], e], c[7]);
        p.line(-3, 0, 3, 0, c[9]);
      }
    }
    for (let j = 0; j < 17; j++) {
      const a = rand(j, variant, 23) * TAU;
      const d = 7 + rand(j, variant, 29) * (10 + 6 * phase);
      const [x, y] = project(Math.cos(a) * d, Math.sin(a) * d, -8 + rand(j, 24) * 26);
      p.dot(x, y, c[phase === 1 ? 6 + j % 3 : 3 + j % 3]);
      if (phase === 1 && j % 4 === 0) p.line(x, y, x + 3 * vectors[row][0], y - 2, c[5]);
    }
  }

  function finish(p, i, _u, _t, row) {
    const project = view(row);
    for (let j = 0; j < 12; j++) {
      if (i > 3 && rand(j, 59) < (i - 3) / 5) continue;
      const a = rand(j, 65) * TAU;
      const r = (8 + rand(j, 54) * 14) * (.48 + .11 * i);
      const [x, y] = project(Math.cos(a) * r, Math.sin(a) * r, -13 + i * (2 + rand(j, 78) * 4));
      const w = (4 + rand(j, 28) * 8) * (i < 4 ? .90 + .12 * i : 1.4 - .16 * i);
      const h = w * (.9 + rand(j, 72) * .4);
      const puff = [[x - w, y + 1], [x - w * .76, y - h * .6], [x - w * .24, y - h], [x + w * .37, y - h * .83],
        [x + w * .83, y - h * .53], [x + w, y - 1], [x + w * .56, y + h * .23], [x - w * .52, y + h * .31]];
      p.poly(puff, smoke[i < 3 ? 2 : 1]);
      if (i < 6) {
        p.polyline(puff.slice(1, 5), smoke[i < 3 ? 4 : 3]);
        p.poly([puff[1], puff[2], puff[3], [x + w * .24, y - h * .47], [x - w * .33, y - h * .41]], smoke[3]);
      }
    }
    if (i <= 3) {
      const r = 35 + i * 5;
      for (let j = 0; j < 5; j++) {
        const a = (j / 5 + .12) * TAU;
        const pt = (r, a, z) => project(Math.cos(a) * r, Math.sin(a) * r, z);
        const lines = [pt(4, a, 2), pt(r * .39, a + .19, 6), pt(r * .49, a - .16, 15),
          pt(r * .73, a + .07, 8 + i * 3), pt(r, a, i * 2)];
        p.polyline(lines.map(([x, y]) => [x + 1, y + 1]), c[i > 1 ? 1 : 3]);
        p.polyline(lines, c[i > 1 ? 3 : i ? 5 : 7]);
      }
    }
    if (i < 3) {
      blade(p, project, 1.6 + i * .3, 37 + i * 4, i ? 2 : 1, 7, i ? 3 : 5);
      const [x, y] = project(0, 0, 0);
      const h = [33, 23, 12][i];
      const w = [10, 7, 4][i];
      p.poly([[x, y - h], [x + 2, y - 7], [x + w, y + 2], [x + 3, y + 5], [x, y + h * .49],
        [x - 4, y + 6], [x - w, y], [x - 3, y - 7]], c[5 - i]);
      p.line(x, y - h + 5, x, y + h * .40, c[9 - i]);
      p.line(x - w + 2, y + 1, x + w - 2, y + 1, c[9 - i]);
    }
    for (let j = 0; j < 35; j++) {
      if (i > 1 && rand(j, 61) < (i - 1) / 7) continue;
      const a = rand(j, 33) * TAU, r = (7 + rand(j, 15) * 25) * (.66 + Math.min(i, 4) * .22);
      const [x, y] = project(Math.cos(a) * r, Math.sin(a) * r, 2 + i * 3.7 - i * i * .5);
      if (i < 3 && j % 4 === 0) p.line(x, y, x - 3 * vectors[row][0], y - 3, c[5]);
      p.dot(x, y, c[i < 2 ? 8 : i < 5 ? 5 : 3]);
    }
  }

  const four = { directionOrder: directions };
  add('dash-afterimage', [144, 104], [72, 65], 5, 30, 'above', 'dash-path', helix, four);
  add('crescent-atlas', [136, 112], [68, 57], 9, 40, 'above', 'target-torso', cuts,
    { ...four, playback: 'indexed', hitFrame: 1, frameSequences: [[0, 1, 2], [3, 4, 5], [6, 7, 8]] });
  add('finisher', [176, 128], [88, 72], 8, [45, 55, 65, 80, 95, 115, 135, 155], 'above', 'target-torso', finish,
    { ...four, hitFrame: 0, cue: 'slash-9-and-bleed-application' });
}
