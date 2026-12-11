// PixelFX art for the Brawler's forward Final Fist.
export function authorFinalFist(add, { hex, rand, TAU }) {
  const fire = ['#251c2b', '#48293a', '#773741', '#ac4839', '#e06c3e', '#ff9d51',
    '#ffd079', '#fff0ad', '#fffbe2'].map(hex);
  const ash = ['#211d2c', '#342a37', '#574044'].map(hex);
  const directionOrder = ['se', 'sw', 'nw', 'ne'];
  const directions = { directionOrder };
  const axes = [[1, 1], [-1, 1], [-1, -1], [1, -1]];

  function view(row) {
    const [x, y] = axes[row];
    return (f, s, z = 0) => [x * f - y * s, (y * f + x * s) * .5 - z];
  }

  function ring(p, at, radius, phase, tone) {
    for (let j = 0; j < 8; j++) {
      const a = j * TAU / 8 + phase;
      p.polyline(Array.from({ length: 18 }, (_, k) => {
        const t = a + k * .036;
        return at(Math.cos(t) * radius, Math.sin(t) * radius);
      }), fire[tone + (j % 3 === 0 ? 1 : 0)]);
    }
  }

  function pointFlash(p, x, y, r, c) {
    p.line(x - r, y, x + r, y, fire[c]);
    p.line(x, y - r, x, y + r, fire[c + 1]);
    p.dot(x, y, fire[8]);
  }

  function feet(p, i, _u, _t, row) {
    const at = view(row);
    ring(p, at, 11 + i * 1.25, i * -.12, i < 5 ? 2 : 3);
    for (let j = 0; j < 19; j++) {
      const a = rand(j, 11) * TAU + i * .13;
      const r = 10 + rand(j, 13) * (8 + i);
      p.dot(...at(Math.cos(a) * r, Math.sin(a) * r, (i + j) % 4), fire[2 + (j + i) % 3]);
    }
  }

  function charge(p, i, _u, _t, row) {
    const [x, y] = axes[row];
    const r = [3, 5, 7, 8, 9, 11, 12, 13][i];
    for (let j = 0; j < 3; j++) {
      const a = i * .51 + j * TAU / 3;
      const trace = Array.from({ length: 23 }, (_, k) => {
        const t = k / 22, angle = a + t * 1.62;
        return [x * Math.cos(angle) * (r + 8 * (1 - t)),
          Math.sin(angle) * (.72 + j * .07) * r + y * Math.cos(angle) * r * .15];
      });
      p.polyline(trace, fire[2 + j]);
      p.polyline(trace.slice(5, 19).map(([x, y]) => [x, y - 1]), fire[i > 3 ? 5 + j % 2 : 4]);
      if (i > 3) p.polyline(trace.slice(13, 20), fire[7]);
      if (i > 1) pointFlash(p, ...trace[17], 1 + Number(i > 5), 5);
    }
    for (let j = 0; j < 11; j++) {
      const a = rand(j, 22) * TAU + i * .29;
      const scatter = r + 4 + rand(j, 5) * 5;
      p.dot(x * Math.cos(a) * scatter, Math.sin(a) * scatter * .8 - i * .25, fire[3 + (i + j) % 4]);
    }
    if (i >= 4) pointFlash(p, 0, 0, [2, 3, 6, 5][i - 4], i > 5 ? 7 : 5);
    else p.dot(0, 0, fire[5]);
  }

  function fist(p, i, _u, _t, row) {
    const at = view(row);
    const reach = [52, 62, 70, 74, 77, 81, 85][i];
    const bodyX = [13, 15, 14, 13, 11, 7, 4][i];
    const gain = [8, 8, 7, 6, 5, 4, 3][i];
    for (let j = 0; j < 11; j++) {
      const s = (j - 5) * [3, 4, 4.3, 4.5, 4.4, 4, 3][i];
      const z = (rand(j, 31) - .5) * (14 + i * 3);
      const end = reach - rand(j, 11) * 13;
      const back = Math.min(end - 2, -9 + i * 7 + rand(j, 40) * 35);
      const trail = [at(back, s * .65, z), at(end - 15, s, z + 2), at(end, s * .68, z), at(end - 8, s * 1.14, z - 2)];
      p.poly(trail, fire[Math.min(gain, 2 + j % 3)]);
      p.polyline(trail.slice(0, 3), fire[Math.min(gain, j % 3 === 0 ? 7 : 4 + j % 2)]);
    }
    const [x, y] = axes[row];
    const point = ([a, b]) => at(reach + a * bodyX / 13, x * b * bodyX / 13, b * -.64 + y * a * .13);
    const hand = [[-29, -7], [-18, -11], [-9, -12], [-6, -10], [-2, -12], [3, -11], [7, -9], [12, -7],
      [15, -2], [14, 5], [10, 9], [5, 11], [0, 10], [-4, 15], [-10, 14], [-16, 9], [-24, 7], [-29, 3]];
    if (i < 5) {
      const facet = (shape, tone) => p.poly(shape.map(point), fire[Math.min(gain, tone)]);
      const line = (shape, tone) => p.polyline(shape.map(point), fire[Math.min(gain, tone)]);
      facet(hand, 3);
      line([...hand, hand[0]], 1);
      facet([[-24,-6],[-9,-9],[-6,-7],[-1,-9],[8,-7],[13,-3],[9,2],[0,4],[-8,2],[-20,2]], 5);
      facet([[-24,3],[-11,4],[3,5],[12,1],[11,7],[4,9],[-7,9],[-20,6]], 4);
      facet([[-15,6],[-9,3],[-3,6],[2,9],[-4,14],[-9,13]], 5);
      line([[-13,7],[-9,5],[-4,7],[0,9]], 7);
      line([[0,9],[-4,13],[-10,12],[-14,9]], 2);
      for (const b of [-7, -2, 3, 7]) {
        facet([[1,b-2],[8,b-2],[13,b],[9,b+2],[4,b+2]], b < 3 ? 7 : 6);
        line([[7,b-1],[12,b],[10,b+1]], 8);
        if (b < 7) line([[5,b+2],[10,b+2],[12,b+1]], 3);
      }
      line([[-14,-8],[-11,-4],[-11,5],[-14,7]], 6);
      line([[-9,-8],[-6,-4],[-6,6]], 3);
    }
    for (let j = 0; j < 31; j++) {
      if (i >= 4 && rand(j, 17) < (i - 3) * .16) continue;
      const f = 15 + rand(j, 56) * (reach + 2) + i * 1.1;
      const s = (rand(j, 95) - .5) * (36 + i * 2);
      const tip = at(f, s, (rand(j, 58) - .5) * (27 + i * 4));
      if (i < 4 && j % 4 === 0) p.polyline([at(f - 5 - i, s, 0), tip], fire[4]);
      p.dot(...tip, fire[Math.min(gain, i < 4 ? 6 + j % 2 : 3)]);
    }
  }

  function impact(p, i, _u, _t, row) {
    const at = view(row);
    const r = [12, 21, 29, 37, 42, 47, 50, 52][i];
    ring(p, at, r, .10, Math.max(1, 6 - i));
    if (i < 3) pointFlash(p, ...at(0, 0, 15), [21, 15, 7][i], [7, 6, 5][i]);
    for (let j = 0; j < 34; j++) {
      if (i > 3 && rand(j, 15) < (i - 3) * .14) continue;
      const a = rand(j, 46) * TAU;
      const u = r * (.40 + rand(j, 80) * .56);
      const f = Math.cos(a) * u;
      const s = Math.sin(a) * u;
      const z = Math.max(0, rand(j, 71) * (11 + i * 5) - i * i * .62);
      const [x, y] = at(f, s, z);
      if (i >= 2 && j % 5 === 0) {
        p.poly([[x-3,y],[x-2,y-3],[x+2,y-4],[x+4,y-1],[x+2,y+2]], ash[i < 5 ? 2 : 1]);
      } else {
        if (i < 3 && j % 3 === 0) p.polyline([at(f * .55, s * .62, z * .40), [x, y]], fire[4]);
        p.dot(x, y, fire[i < 2 ? 7 : i < 5 ? 5 : 2]);
      }
    }
  }

  add('ground-shadow', [96, 56], [48, 29], 8, 75, 'below', 'caster-feet', feet, directions);
  add('cast-flare', [64, 64], [32, 32], 8, 75, 'above', 'brawler-fist', charge, directions);
  add('spirit-fist', [296, 192], [148, 96], 7, [35, 40, 55, 65, 80, 95, 120],
    'above', 'brawler-launch-fist', fist, { ...directions, hitFrame: 0 });
  add('ground-slam', [168, 112], [84, 63], 8, [45, 55, 70, 85, 105, 125, 145, 165],
    'below', 'target-ground', impact, { ...directions, hitFrame: 0 });
}
