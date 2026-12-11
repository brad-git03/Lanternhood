// Original PixelFX art for the Wizard's directional Thunderstorm.
export function authorThunderstorm(add, { hex, rand, TAU }) {
  const c = ['#172439', '#253957', '#2e587d', '#367ea4', '#51b5cf', '#87e0ee',
    '#bbf8fc', '#f0ffff', '#778edc', '#a0addf'].map(hex);
  const directions = ['se', 'sw', 'nw', 'ne'];
  const axis = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const four = { directionOrder: directions };
  const outline = (p, pts, accent) => p.polyline([...pts, pts[0]], accent);
  const mix = (a, b, k) => a + (b - a) * k;

  function view(row) {
    const [x, y] = axis[row];
    return (f, s, z = 0) => [x * f - y * s, (y * f + x * s) * .5 - z];
  }

  function ring(p, project, start, span, radius, z, tone, rough = 0, seed = 0) {
    const count = Math.max(3, Math.ceil(radius * span / (rough ? 4 : 1.6)));
    const trace = Array.from({ length: count + 1 }, (_, i) => {
      const a = start + span * i / count;
      const r = radius + (rand(i, seed, 147) * 2 - 1) * rough;
      return project(Math.cos(a) * r, Math.sin(a) * r, z);
    });
    p.polyline(trace, c[tone]);
    return trace;
  }

  function stars(p, x, y, radius, tone) {
    p.line(x - radius, y, x + radius, y, c[tone - 1]);
    p.line(x, y - radius, x, y + radius, c[tone]);
    p.dot(x, y, c[Math.min(7, tone + 1)]);
  }

  function seal(p, i, _u, _t, row) {
    const project = view(row);
    const wave = Math.sin(i * TAU / 8);
    const bounds = [[-47, -47], [47, -47], [47, 47], [-47, 47]];
    outline(p, bounds.map(([f, s]) => project(f, s)), c[1]);
    for (const [f, s] of bounds) {
      p.polyline([project(f * .73, s), project(f, s), project(f, s * .73)], c[3]);
      p.polyline([project(f * .92, s * .78), project(f * .78, s * .78), project(f * .78, s * .92)], c[2]);
    }
    ring(p, project, 0, TAU, 46, 0, 2);
    ring(p, project, 0, TAU, 42, 0, 3);
    ring(p, project, 0, TAU, 25, 0, 2);
    for (let j = 0; j < 12; j++) {
      const a = j * TAU / 12 + .08;
      const at = (a, r) => project(Math.cos(a) * r, Math.sin(a) * r);
      const pips = [at(a - .073, 43), at(a, 49), at(a + .072, 43), at(a, 39)];
      if (j % 3 === 0) p.poly(pips, c[2]);
      outline(p, pips, c[(i + j) % 4 === 0 ? 5 : 3]);
      ring(p, project, a + i * TAU / 24, .24, 46, 1, j % 3 ? 4 : 6);
      if (j % 2 === 0) {
        p.polyline([at(a, 25), at(a + .28, 14), at(a + .61, 25)], c[wave > .5 ? 3 : 2]);
        p.polyline([at(a + .11, 35), at(a, 38), at(a - .11, 35)], c[j % 3 ? 3 : 4]);
      }
    }
    const pointer = [project(47, 0), project(40, -4), project(34, 0), project(40, 4)];
    p.poly(pointer, c[2]);
    outline(p, pointer, c[5]);
    p.dot(...project(41, 0), c[6]);
  }

  function canopy(p, i, _u, _t, row) {
    const project = view(row);
    for (let j = 0; j < 8; j++) {
      const a = j * TAU / 8 + i * TAU / 32;
      const z = 4 + Math.sin(j + i * TAU / 8) * 3;
      const outer = ring(p, project, a, .65, 43, z, 2);
      p.polyline(outer.map(([x, y]) => [x, y - 2]), c[1]);
      ring(p, project, a + .09, .48, 43, z, j % 3 ? 4 : 5, 1.6, i + j);
      ring(p, project, a + .02, .51, 35, z + 9, j % 2 ? 3 : 2);
    }
    for (let j = 0; j < 48; j++) {
      const age = (i / 8 + rand(j, 31)) % 1;
      if (age < .12 || age > .89) continue;
      const a = rand(j, 40) * TAU + age * .4;
      const r = 23 + rand(j, 44) * 25;
      const [x, y] = project(Math.cos(a) * r, Math.sin(a) * r, age * (12 + rand(j, 77) * 18));
      p.dot(x, y, c[j % 3 === 0 ? 5 : 3]);
      if (j % 11 === 1 && age > .35 && age < .68) stars(p, x, y, 2, 5);
    }
  }

  const trunk = [[-13, 5, 82], [-11, 4, 73], [-17, 0, 65], [-8, -1, 56], [-13, -6, 45],
    [-4, -3, 32], [-8, -6, 22], [1, -2, 12], [-2, 1, 6], [0, 0, 0]];
  function bolt(p, i, _u, _t, row) {
    const project = view(row);
    const vertices = trunk.map(([f, s, z], j) => project(f + (j % 3 - 1) * (i > 1 ? 2 : 0), s, z));
    const top = [0, 0, 1, 2, 4][i], bottom = [7, 10, 10, 10, 9][i];
    const run = vertices.slice(top, bottom);
    const w = [1.25, 4.5, 2.6, 1.3, .85][i];
    const band = [...run.map(([x, y]) => [x - w, y]), ...run.map(([x, y]) => [x + w, y]).reverse()];
    p.poly(band, c[i === 1 ? 3 : 1]);
    p.polyline(run.map(([x, y]) => [x + 1, y]), c[i < 3 ? 4 : 2]);
    p.polyline(run, c[[4, 7, 6, 4, 3][i]]);
    if (i < 4) {
      for (const [j, f, s, z] of [[3, 5, 9, 43], [5, -21, -10, 17], [6, 8, -11, 16]]) {
        p.polyline([vertices[j], project(f * .5 - 3, s * .45, z + 8), project(f, s, z)], c[i === 1 ? 5 : 3]);
      }
    }
    if (i === 1 || i === 2) {
      const h = i === 1 ? 14 : 6;
      p.poly([[0, -h], [2, -3], [10, 0], [2, 2], [0, 5], [-2, 2], [-10, 0], [-2, -3]], c[i === 1 ? 5 : 4]);
      stars(p, 0, 0, i === 1 ? 6 : 3, i === 1 ? 6 : 5);
    }
  }

  function residue(p, i, _u, _t, row) {
    const project = view(row);
    for (let j = 0; j < 7; j++) {
      const a = j * TAU / 7;
      const d = 7 + rand(j, 23) * 8 + i;
      const at = (a, r) => project(Math.cos(a) * r, Math.sin(a) * r, 0);
      const path = [at(a, 1), at(a + .05, d * .43), at(a - .23, d * .70), at(a, d)];
      p.polyline(path.map(([x, y]) => [x, y + 1]), c[0]);
      if (i < 4 || j % 3 === 0) p.polyline(path, c[[6, 5, 4, 3, 2, 1][i]]);
      if (i < 4) {
        const [x, y] = at(a + .07, d + 2);
        p.dot(x, y - 2 - i * 2, c[i < 2 ? 6 : 4]);
        p.dot(x, y + 1, c[3]);
      }
    }
  }

  function pulse(p, i, _u, _t, row) {
    const project = view(row);
    const radius = [18, 32, 47, 54, 58, 60][i];
    for (let j = 0; j < 12; j++) {
      const a = j * TAU / 12 + .1;
      if (i > 3 && rand(j, 91) < (i - 3) * .25) continue;
      ring(p, project, a, i < 4 ? .49 : .32, radius, 1, [5, 6, 5, 4, 3, 2][i], 2.4, i + j);
      if (i < 4) {
        ring(p, project, a + .08, .25, radius - 4, 0, [3, 5, 4, 3][i], 1.6, i + j);
        const [x, y] = project(Math.cos(a) * radius, Math.sin(a) * radius, 3 + rand(j, 8) * (i + 3));
        if (j % 2 === 0) stars(p, x, y, i < 2 ? 3 : 2, i < 2 ? 6 : 4);
      }
    }
  }

  function fade(p, i, _u, _t, row) {
    const project = view(row);
    for (let j = 0; j < 24; j++) {
      if (rand(j, 22) < i * .11) continue;
      const a = rand(j, 2) * TAU + .06 * i;
      const r = 25 + rand(j, 52) * 22 + i;
      const [x, y] = project(Math.cos(a) * r, Math.sin(a) * r, 2 + i * (2 + rand(j, 10) * 3));
      p.dot(x, y, c[i < 3 ? 4 : 2]);
      if (i < 4 && j % 3 === 0) p.line(x, y, x, y + 2 + i, c[2]);
    }
    for (let j = 0; j < 11; j++) {
      if (rand(j, 33) > i * .13) ring(p, project, j * TAU / 11, .39 - .035 * i, 43 + i * 1.5,
        3 + i * 1.7, i < 2 ? 4 : 2, 1.8, i + j);
    }
  }

  add('ground-runes', [208, 120], [104, 60], 8, 90, 'below', 'field-center', seal, { ...four, playback: 'loop' });
  add('cloud-ring', [184, 120], [92, 67], 8, 85, 'above', 'field-center', canopy, { ...four, playback: 'loop' });
  add('lightning-bolt', [96, 112], [48, 93], 5, [40, 45, 55, 70, 90], 'above', 'strike-cell', bolt,
    { ...four, hitFrame: 1, leadMs: 40 });
  add('scorch-spark', [72, 56], [36, 29], 6, [45, 60, 70, 85, 95, 120], 'below', 'impact-cell', residue,
    { ...four, hitFrame: 0 });
  add('field-pulse', [200, 128], [100, 64], 6, [45, 55, 65, 75, 90, 105], 'below', 'field-center', pulse,
    { ...four, hitFrame: 0 });
  add('cloud-dissipate', [184, 128], [92, 79], 7, [55, 65, 80, 95, 115, 135, 150], 'above', 'field-center', fade, four);
}
