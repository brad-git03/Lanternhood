// PixelFX art for the Merchant's directional Power Swing.
export function authorPowerSwing(add, { hex, rand, TAU }) {
  const ramp = (...values) => values.map(hex);
  const bronze = ramp('#201621', '#481f2c', '#783239', '#aa4a35', '#d5723e',
    '#f5a34a', '#ffd270', '#fff1aa', '#fff8de');
  const soot = ramp('#261d29', '#3a2832', '#583831', '#80523d', '#b06d40');
  const directions = ['se', 'sw', 'nw', 'ne'];
  const vectors = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const outline = (p, shape, color) => p.polyline([...shape, shape[0]], color);
  const project = (row, f, s, z) => {
    const [x, y] = vectors[row];
    return [x * f - y * s, (y * f + x * s) * .5 - z];
  };

  function axe(p, row, f, z, rotation, size, strength) {
    const [cx, cy] = project(row, f, 0, z);
    const [sign, depth] = vectors[row];
    const cs = Math.cos(rotation), sn = Math.sin(rotation);
    const place = ([x, y]) => [cx + sign * (x * cs - y * sn) * size, cy + (x * sn + y * cs) * size];
    const poly = (shape, tone) => p.poly(shape.map(place), bronze[Math.min(tone, strength)]);
    const line = (shape, tone) => p.polyline(shape.map(place), bronze[Math.min(tone, strength)]);
    const bordered = (shape, tone) => {
      poly(shape, tone);
      outline(p, shape.map(place), bronze[0]);
    };
    const shaft = [[-29, -3], [4, -3], [8, 0], [4, 3], [-29, 4], [-34, 1], [-33, -2]];
    bordered(shaft, 2);
    line([[-30, -2], [2, -2], [5, 0]], 5);
    line([[-27, 2], [-3, 1]], 3);
    for (const x of [-30, -25, -20, -15, 0]) line([[x, -2], [x + 2, 2]], x < -12 ? 4 : 6);

    const blade = [[-3, -6], [1, -10], [7, -10], [13, -15], [19, -18], [22, -16],
      [21, -11], [23, -5], [23, 2], [20, 9], [15, 15], [8, 19], [2, 19],
      [4, 14], [5, 9], [1, 7], [-4, 6]];
    bordered(blade, depth > 0 ? 3 : 2);
    const edge = [[19, -17], [19, -12], [20, -6], [20, 3], [17, 9], [12, 14], [5, 17]];
    poly([...edge, [3, 19], [9, 18], [15, 14], [20, 9], [23, 2], [22, -6], [21, -12], [22, -16]], 5);
    line(edge, 7);
    poly([[3, -7], [9, -7], [17, -12], [15, -4], [11, 1], [9, 8], [7, 13], [6, 5]], 4);
    poly([[3, -4], [7, -6], [11, -4], [10, 2], [6, 5], [2, 3]], 1);
    line([[3, 0], [7, -3], [9, 0], [7, 3]], 6);
    p.dot(...place([7, 0]), bronze[Math.min(8, strength)]);
    line([[11, 3], [15, 0], [16, -4]], 5);
    line([[13, 8], [16, 5]], 6);
  }

  function arc(p, row, radius, start, span, heightAt, tone) {
    const steps = Math.ceil(span * radius / 2);
    const points = Array.from({ length: steps + 1 }, (_, i) => {
      const u = i / steps, a = start + span * u;
      return project(row, Math.cos(a) * radius, Math.sin(a) * radius, heightAt(u));
    });
    p.polyline(points, bronze[tone]);
  }

  function swing(p, i, _u, _t, row) {
    const angle = [-1.44, -1.18, -.64, .55, 1.10, 1.30, 1.41, 1.5][i];
    const pos = [-6, 3, 13, 20, 23, 25, 25, 25][i];
    const lift = [59, 62, 53, 20, 15, 12, 10, 9][i];
    if (i < 6) {
      for (let k = 0; k < 3; k++) {
        const lo = [17, 28, 42, 51, 49, 44][i];
        const span = [.75, 1.14, 1.60, 2.12, 1.50, .76][i];
        const z = lift + 5 - k * 6;
        if (k === 0 && i >= 1 && i <= 4) {
          const rim = [], inside = [];
          for (let j = 0; j <= 26; j++) {
            const u = j / 26, theta = -.85 - span + span * u;
            const tilt = Math.max(2, z + 14 * Math.sin(u * 2.8) - 20 * u * u);
            const inner = lo - Math.sin(Math.PI * u) * (i === 3 ? 10 : 6);
            rim.push(project(row, Math.cos(theta) * lo, Math.sin(theta) * lo, tilt));
            inside.push(project(row, Math.cos(theta) * inner, Math.sin(theta) * inner, tilt - 2));
          }
          p.poly([...rim, ...inside.reverse()], bronze[i === 3 ? 3 : 2]);
          p.polyline(rim.slice(9, 24), bronze[i === 3 ? 5 : 4]);
        }
        arc(p, row, lo - k * 5, -.85 - span, span,
          u => Math.max(2, z + 14 * Math.sin(u * 2.8) - 20 * u * u), i < 5 ? 3 + k : 2 + k);
      }
      const [x, y] = project(row, pos + 14, 0, lift + 8);
      for (let j = 0; j < 6; j++) {
        const dx = (rand(j, i, 20) - .5) * 20;
        p.line(x + dx, y - 17 - j, x + dx + 1, y - 7, bronze[j % 3 === 0 ? 5 : 3]);
      }
      axe(p, row, pos, lift, angle, [0.82, .95, 1, 1, .88, .65][i], [6, 7, 7, 8, 6, 4][i]);
    }
    if (i === 3 || i === 4) {
      const [x, y] = project(row, 25, 0, 6);
      const span = i === 3 ? 19 : 10, height = i === 3 ? 21 : 9;
      const shape = [[x - span, y], [x - 3, y - 3], [x + 1, y - height], [x + 4, y - 2],
        [x + span, y], [x + 4, y + 3], [x, y + height / 2], [x - 4, y + 3]];
      p.poly(shape, bronze[i === 3 ? 5 : 4]);
      p.line(x - span + 5, y, x + span - 5, y, bronze[7]);
      p.line(x, y - height + 5, x, y + 5, bronze[8]);
    }
    for (let j = 0; j < 33; j++) {
      const age = i - 2 - rand(j, 6) * 1.5;
      if (age < 0 || age > 2.2 + 2.9 * rand(j, 72)) continue;
      const a = TAU * rand(j, 17);
      const f = 14 + Math.cos(a) * (7 + age * 5);
      const s = Math.sin(a) * (7 + age * 7);
      const z = Math.max(1, 10 + (3 + rand(j, 4) * 9) * age - age * age * 2);
      const [x, y] = project(row, f, s, z);
      if (i < 6 && j % 4 === 0) p.line(x, y, x - vectors[row][0] * 3, y - 4, bronze[4]);
      p.dot(x, y, bronze[i < 5 ? 7 : 3]);
    }
    if (i >= 6) {
      const [x, y] = project(row, 24, -11, 5 + (7 - i) * 3);
      p.dot(x, y, bronze[i === 6 ? 5 : 2]);
    }
  }

  function ground(p, i, _u, _t, row) {
    for (let k = 0; k < 8; k++) {
      const a = k * TAU / 8 + .18;
      const r = [22, 30, 36, 39, 41, 43, 45, 46][i];
      if (i < 5) {
        arc(p, row, r, a - .11, .49 - i * .06, () => 1, 6 - i);
        arc(p, row, r - 4, a, .35, () => 0, Math.max(1, 4 - i));
      }
      const at = (angle, distance) => project(row, Math.cos(angle) * distance, Math.sin(angle) * distance, 0);
      if (i < 4) {
        const spike = at(a + .12, r + 5);
        p.poly([at(a - .05, r - 5), spike, at(a + .24, r - 2), at(a + .19, r - 7)], bronze[i < 2 ? 4 : 2]);
        p.polyline([at(a + .07, r - 4), spike], bronze[i < 2 ? 7 : 4]);
      }
      const crack = [at(a, 3), at(a - .20, 14), at(a + .14, 22), at(a - .06, 32 + rand(k, 1) * 9)];
      p.polyline(crack.map(([x, y]) => [x, y + 1]), soot[0]);
      p.polyline(crack, bronze[i < 2 ? 5 : i < 5 ? 3 : 1]);
      p.polyline([crack[2], at(a + .34, 26), at(a + .44, 32)], bronze[i < 3 ? 4 : 1]);
    }
    for (let k = 0; k < 20; k++) {
      if (i >= 3 && rand(k, 8) < (i - 2) / 6) continue;
      const angle = rand(k, 45) * TAU;
      const r = 9 + rand(k, 83) * (18 + i * 3);
      const [x, y] = project(row, Math.cos(angle) * r, Math.sin(angle) * r, 1 + i * (1 + rand(k, 42) * 2.2));
      const h = (1 + rand(k, 27) * 8) * (i < 2 ? 1.45 : Math.max(.24, 1 - (i - 1) / 7));
      const w = h * .55 + 1;
      const plume = [[x - w, y], [x - w * .7, y - h * .7], [x, y - h], [x + w * .45, y - h * .63],
        [x + w, y - h * .35], [x + w * .60, y + 1]];
      p.poly(plume, soot[i < 3 ? 2 : 1]);
      p.polyline(plume.slice(1, 5), i < 2 ? bronze[4] : soot[i < 6 ? 3 : 2]);
      if (i < 4 && k % 3 === 0) p.dot(x, y - h - 3, bronze[i === 0 ? 8 : 5]);
    }
  }

  add('greataxe-spin', [192, 144], [96, 104], 8, [60, 60, 60, 45, 55, 70, 90, 115],
    'above', 'caster-feet', swing, { hitFrame: 3, directionOrder: directions });
  add('coin-crack', [160, 112], [80, 68], 8, [45, 55, 70, 85, 100, 115, 135, 155],
    'below', 'caster-feet', ground, { hitFrame: 0, directionOrder: directions });
}
