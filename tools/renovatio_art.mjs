// Original PixelFX art for the Priest's directional Renovatio.
export function authorRenovatio(add, { hex, rand, TAU }) {
  const bark = ['#192b2d', '#26423d', '#3c6555', '#598b68', '#84b677', '#c0d58b', '#f4edb2'].map(hex);
  const leaf = ['#122e32', '#1a4842', '#236857', '#2d9273', '#46be8d', '#80e4ad', '#bcf3c9', '#e9ffe3'].map(hex);
  const light = ['#3c6553', '#75a976', '#9ddaa0', '#c5f4b4', '#fff1af', '#faffdb'].map(hex);
  const directions = ['se', 'sw', 'nw', 'ne'];
  const axis = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const four = { directionOrder: directions };

  function view(row) {
    const [x, y] = axis[row];
    return ([f, s, z]) => [x * f - y * s, (y * f + x * s) * .5 - z];
  }

  const ground = (project, a, r, z = 0) => project([Math.cos(a) * r, Math.sin(a) * r, z]);
  function ring(p, project, a, width, radius, rise, color) {
    const count = Math.max(2, Math.ceil(width * radius / 3));
    p.polyline(Array.from({ length: count + 1 }, (_, i) => ground(project, a + width * i / count, radius, rise)), color);
  }

  function star(p, x, y, w, h, hot = true) {
    p.poly([[x, y - h], [x + 1, y - 1], [x + w, y], [x + 1, y + 1],
      [x, y + h], [x - 1, y + 1], [x - w, y], [x - 1, y - 1]], light[hot ? 3 : 1]);
    p.line(x, y - h + 1, x, y + 1, light[hot ? 5 : 3]);
    p.dot(x + 1, y, light[4]);
  }

  const limbs = [
    [[0, 0, 2], [2, 2, 23], [-3, 3, 42], [4, 4, 62], [8, 1, 85], [12, 4, 106]],
    [[-2, 2, 33], [-11, 3, 43], [-16, 5, 55], [-27, 8, 65], [-34, 11, 71]],
    [[-12, 4, 44], [-13, 12, 56], [-19, 21, 66], [-23, 25, 79]],
    [[3, 3, 51], [12, -3, 60], [23, -5, 68], [35, -9, 78]],
    [[7, 2, 72], [16, 11, 80], [21, 22, 84], [28, 26, 96]],
    [[8, 3, 80], [4, -6, 93], [-3, -13, 101], [-11, -18, 115]],
    [[20, -4, 67], [18, -15, 76], [22, -27, 86], [28, -30, 94]],
  ];
  const crowns = [
    [-31, 10, 74, 17], [-20, 23, 81, 16], [-19, 7, 92, 20], [0, 24, 100, 16],
    [30, -9, 82, 18], [25, 20, 99, 19], [24, -23, 93, 16], [11, 3, 108, 22],
    [-8, -18, 111, 17], [3, -8, 123, 17], [12, -9, 100, 20], [8, 12, 90, 19],
  ];

  function tree(p, i, row, size, time, decay = 0) {
    const base = view(row);
    const drift = Math.sin(time * TAU) * 2.4;
    const project = ([f, s, z]) => base([f * size + drift * (z / 125) ** 2, s * size, z * size * (1 - decay * .52)]);
    const shell = decay < .35 ? bark : ['#21242a', '#312d34', '#4c3d43', '#6d5151', '#897055', '#a58a6b', '#c8ab89'].map(hex);
    for (let j = 0; j < 9; j++) {
      const a = j * TAU / 9, far = 18 + rand(j, 23) * 12;
      const path = [ground(base, a, 3), ground(base, a + .18, (far - 7) * size, 2),
        ground(base, a - .11, far * size), ground(base, a + .04, (far + 3) * size)];
      p.polyline(path.map(([x, y]) => [x, y + 2]), shell[0]);
      p.polyline(path, shell[decay > .5 ? 2 : j % 2 ? 4 : 3]);
      if (decay < .4) p.polyline(path.slice(1, 3), j % 3 ? light[1] : light[3]);
    }
    if (decay < .90) {
      for (const [j, limb] of limbs.entries()) {
        const height = (j === 0 ? 11 : 7) * size * (1 - decay * .7);
        const line = limb.map(project);
        const trunk = (side) => line.map(([x, y], k) => [x + side * height * (1 - k / line.length) ** 1.4, y]);
        const left = trunk(-.62), right = trunk(.82);
        p.poly([...left, ...[...right].reverse()], shell[j === 0 ? 2 : 1]);
        p.polyline(right, shell[0]);
        p.polyline(left, shell[3]);
        if (j === 0 || j % 2 === 0) p.polyline(line.map(([x, y], k) => [x - (k % 2) * 2, y]), shell[decay < .4 ? 5 : 3]);
      }
    }
    const order = crowns.map((node, j) => ({ node, j, y: base([node[0], node[1], 0])[1] })).sort((a, b) => a.y - b.y);
    for (const { node, j } of order) {
      if (rand(j, 92) < decay * 1.15 || size * 127 < node[2] - 41) continue;
      const [x, y] = project(node);
      const sizeX = node[3] * size * (1 - decay * .65);
      const rim = Array.from({ length: 15 }, (_, k) => {
        const a = k * TAU / 15;
        const r = sizeX * (.71 + rand(j, k, 12) * .38);
        return [x + Math.cos(a) * r, y + Math.sin(a) * r * .60];
      });
      p.poly(rim, decay > .38 ? shell[1] : leaf[j % 3 ? 1 : 2]);
      p.poly([[x - sizeX * .7, y], ...rim.slice(8, 15), [x + sizeX * .49, y + sizeX * .09],
        [x + sizeX * .04, y + sizeX * .22]], decay > .38 ? shell[2] : leaf[j % 3 ? 3 : 4]);
      for (let k = 0; k < 16; k++) {
        const a = rand(j, k, 7) * TAU;
        const r = sizeX * Math.sqrt(rand(j, k, 8)) * .81;
        const u = x + Math.cos(a) * r, v = y + Math.sin(a) * r * .53 - 1;
        const cu = v < y ? 4 + (j + k) % 3 : 2 + (j + k) % 3;
        const color = decay > .38 ? shell[2 + k % 3] : leaf[cu];
        p.poly([[u - 2 * size, v], [u, v - 2 * size], [u + 3 * size, v - 1], [u + size, v + 2 * size]], color);
        if (k % 7 === 0 && decay === 0) p.dot(u, v - 1, leaf[6 + ((i + j) % 5 === 0 ? 1 : 0)]);
      }
    }
    if (decay < .28) {
      for (let k = 0; k < 39; k++) {
        const a = rand(k, 72) * TAU + time * TAU * 1.3;
        const travel = (time + rand(k, 43)) % 1;
        if (travel < .08 || travel > .93) continue;
        const r = 8 + rand(k, 84) * 27;
        const [x, y] = project([Math.cos(a) * r, Math.sin(a) * r, 8 + travel * 108]);
        if (k % 11 === 0) star(p, x, y, 2, 3);
        else p.dot(x, y, k % 3 ? leaf[5] : light[4]);
      }
    }
    if (decay > 0) {
      for (let k = 0; k < 38; k++) {
        if (rand(k, 3) < decay * .71) continue;
        const a = rand(k, 36) * TAU + decay * .72;
        const r = (12 + rand(k, 12) * 32) * (1 + decay * .37);
        const [x, y] = base([Math.cos(a) * r, Math.sin(a) * r, Math.max(3, 16 + rand(k, 78) * 104 - decay * 59)]);
        p.poly([[x - 2, y], [x + 1, y - 2], [x + 3, y], [x, y + 1]], leaf[decay > .72 ? 2 : 4 + k % 2]);
      }
    }
  }

  function halo(p, i, _u, _t, row) {
    const project = view(row);
    ring(p, project, 0, TAU, 72, 0, leaf[1]);
    ring(p, project, 0, TAU, 68, 0, leaf[2]);
    for (let j = 0; j < 16; j++) {
      const a = j * TAU / 16 + .07;
      ring(p, project, a, .27, 71, 0, leaf[(i + j) % 4 === 0 ? 5 : 3]);
      if (j % 2 === 0) {
        const b = a + .13;
        const points = [ground(project, b, 72), ground(project, b + .055, 66), ground(project, b, 63), ground(project, b - .055, 66)];
        p.polyline([...points, points[0]], leaf[j % 3 ? 4 : 5]);
        if ((i + j) % 3 === 0) star(p, ...ground(project, b, 67, 2), 2, 3, false);
      }
    }
    for (let j = 0; j < 5; j++) {
      const a = j * TAU / 5 + i * TAU / 40;
      ring(p, project, a, .82, 48, 0, leaf[2]);
      ring(p, project, a + .33, .33, 53, 1, leaf[3]);
    }
  }

  function pulse(p, i, _u, _t, row) {
    const project = view(row);
    const r = [17, 27, 41, 57, 67, 71][i];
    for (let j = 0; j < 12; j++) {
      if (i === 5 && j % 3 === 0) continue;
      const a = j * TAU / 12 + .018 * i;
      ring(p, project, a, i < 4 ? .36 : .23, r, 1, leaf[[4, 5, 5, 4, 3, 2][i]]);
      ring(p, project, a + .03, .19, r - 4, 0, leaf[i < 4 ? 3 : 2]);
      if (i < 4 && j % 2 === 0) star(p, ...ground(project, a + .20, r, 2), 2, 3, i < 2);
    }
  }

  function mote(p, i, row, holy) {
    const project = view(row);
    const lift = (holy ? 17 : 11) + i * (holy ? 3 : 7);
    if (i < 4) {
      const at = project([0, 0, lift]);
      star(p, ...at, (holy ? 8 : 4) - i, (holy ? 12 : 7) - i, i < 2);
      if (!holy) {
        p.line(at[0] - 4, at[1], at[0] + 4, at[1], leaf[6]);
        p.line(at[0], at[1] - 4, at[0], at[1] + 4, leaf[7]);
      }
    }
    for (let j = 0; j < 20; j++) {
      if (rand(j, 47) < i * .15) continue;
      const a = rand(j, 33) * TAU + .19 * i;
      const r = 3 + rand(j, 28) * (9 + i * 2);
      const [x, y] = ground(project, a, r, lift * (.35 + rand(j, 49) * .67));
      p.dot(x, y, holy ? light[i < 3 ? 4 : 1] : leaf[i < 3 ? 5 : 3]);
      if (j % 5 === 0 && i < 2) p.line(x, y + 2, x, y, holy ? light[4] : leaf[4]);
    }
  }

  const treeCell = [192, 208], treeAnchor = [96, 157];
  add('tree-growth', treeCell, treeAnchor, 6, 100, 'groundY', 'field-center',
    (p, i, _u, _t, row) => tree(p, i, row, [.21, .36, .53, .71, .88, 1][i], i === 5 ? 0 : i / 10), four);
  add('tree-sway', treeCell, treeAnchor, 8, 100, 'groundY', 'field-center',
    (p, i, u, _t, row) => tree(p, i, row, 1, u), { ...four, playback: 'loop' });
  add('tree-wither', treeCell, treeAnchor, 6, [60, 75, 95, 120, 145, 175], 'groundY', 'field-center',
    (p, i, _u, _t, row) => tree(p, i, row, 1, 0, [.12, .28, .48, .66, .83, .96][i]), four);
  add('ground-halo', [224, 128], [112, 64], 8, 100, 'below', 'field-center', halo, { ...four, playback: 'loop', radiusTiles: 2.25 });
  add('healing-pulse', [224, 128], [112, 64], 6, [45, 55, 65, 80, 95, 110], 'below', 'field-center', pulse, { ...four, hitFrame: 0 });
  add('healing-mote', [72, 72], [36, 59], 6, [55, 65, 75, 90, 110, 130], 'above', 'healed-target',
    (p, i, _u, _t, row) => mote(p, i, row, false), { ...four, cueFrame: 0, cue: 'healing-tick' });
  add('undead-flare', [72, 72], [36, 59], 6, [45, 55, 70, 85, 105, 125], 'above', 'damaged-target',
    (p, i, _u, _t, row) => mote(p, i, row, true), { ...four, hitFrame: 0, cue: 'holy-damage-tick' });
}
