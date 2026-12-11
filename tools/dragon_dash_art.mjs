// PixelFX source for the four-direction Dragon Dash atlases.
export function authorDragonDash(add, { hex, rand, lerp, TAU }) {
  const colors = (...values) => values.map(hex);
  const pointLine = (p, a, b, c) => p.line(a[0], a[1], b[0], b[1], c);
  const outline = (p, shape, c) => shape.forEach((point, i) => pointLine(p, point, shape[(i + 1) % shape.length], c));
  const fire = colors('#28192b', '#503044', '#803644', '#b94a3b', '#ee693b',
    '#ff9a48', '#ffd079', '#fff2b0', '#ffffe6');
  const ash = colors('#242030', '#352634', '#533640', '#75504a');
  const views = [
    { direction: 'se', x: 1, y: 1 }, { direction: 'sw', x: -1, y: 1 },
    { direction: 'nw', x: -1, y: -1 }, { direction: 'ne', x: 1, y: -1 },
  ];
  const dashTimes = [40, 40, 40, 40, 40, 50];

  function projector(view, [ox, oy]) {
    return ([f, s, z]) => [ox + view.x * f - view.y * s, oy + (view.y * f + view.x * s) * .5 - z];
  }

  const panel = (p, project, shape, color) => p.poly(shape.map(project), fire[color]);
  const edge = (p, project, shape, color) => p.polyline(shape.map(project), fire[color]);

  function wing(p, project, side, lift, near) {
    const shoulder = [5, side * 8, 27];
    const elbow = [-4, side * 28, 48 + lift * .65];
    const claw = [0, side * 52, 43 + lift];
    const inner = [-23, side * 39, 40 + lift * .70];
    const outerTip = [-41, side * 56, 32 + lift];
    const scallop = [-37, side * 36, 32 + lift * .57];
    const middleTip = [-51, side * 42, 21 + lift * .60];
    const notch = [-39, side * 24, 24 + lift * .34];
    const root = [-39, side * 8, 17];
    const membrane = [shoulder, elbow, claw, inner, outerTip, scallop, middleTip, notch, root];
    panel(p, project, membrane, near ? 2 : 1);
    panel(p, project, [elbow, claw, inner, [-24, side * 30, 40 + lift * .5]], near ? 4 : 3);
    panel(p, project, [elbow, inner, outerTip, scallop], near ? 3 : 2);
    panel(p, project, [shoulder, elbow, scallop, middleTip, notch], near ? 3 : 2);
    panel(p, project, [shoulder, [-13, side * 21, 37 + lift * .4], notch, root], 2);
    outline(p, membrane.map(project), fire[0]);
    edge(p, project, [shoulder, elbow, claw], near ? 6 : 4);
    edge(p, project, [elbow, inner, outerTip], near ? 5 : 3);
    edge(p, project, [elbow, scallop, middleTip], near ? 4 : 3);
    edge(p, project, [shoulder, [-18, side * 21, 36 + lift * .4], notch], near ? 4 : 3);
    edge(p, project, [elbow, claw], near ? 7 : 5);
  }

  function serpentTail(p, project, frame) {
    const spine = Array.from({ length: 27 }, (_, i) => {
      const k = i / 26;
      return [-9 - 62 * k, Math.sin(k * 7 - frame * .45) * 14 * k, 20 - 14 * k + 6 * Math.sin(k * 6) * k];
    });
    for (let i = spine.length - 1; i >= 0; i--) {
      const [x, y] = project(spine[i]);
      const taper = 1 - i / spine.length;
      const r = 1 + taper * 8;
      p.poly([[x - r, y], [x, y - r * .7], [x + r, y - 1], [x + r * .45, y + r * .7], [x - r * .6, y + r * .65]], fire[i % 3 ? 2 : 3]);
      p.dot(x, y - r * .6, fire[i % 4 === 0 ? 6 : 4]);
    }
    for (let i = 3; i < 20; i += 4) {
      const [f, s, z] = spine[i];
      panel(p, project, [[f + 3, s, z], [f - 5, s, z + 10], [f - 8, s, z]], 4);
      edge(p, project, [[f - 5, s, z + 10], [f + 3, s, z]], 5);
    }
  }

  function dragon(p, view, frame, origin) {
    const project = projector(view, origin);
    const lift = [3, 10, 15, 7, -3, -7][frame];
    const near = view.x;
    serpentTail(p, project, frame);
    wing(p, project, -near, lift, false);
    const neck = [[-22, 0, 20], [-5, 0, 29], [9, 0, 37], [17, 0, 44], [29, 0, 42]];
    const [a, b, c, d, e] = neck;
    const lower = [[26, 0, 31], [16, 0, 29], [5, 0, 20], [-8, 0, 12], [-22, 0, 13]];
    panel(p, project, [...neck, ...lower], 2);
    outline(p, [...neck, ...lower].map(project), fire[0]);
    panel(p, project, [a, b, c, d, e, [18, 0, 34], [4, 0, 25], [-13, 0, 16]], 4);
    edge(p, project, [a, b, c, d], 6);
    for (let j = 0; j < 5; j++) {
      const f = 1 + j * 5, z = 22 + j * 2.7;
      edge(p, project, [[f - 3, near * 3, z + 5], [f + 1, near * 5, z + 2], [f - 1, near * 5, z - 1]], 5);
    }
    wing(p, project, near, lift, true);
    const z = [0, 1, 1, 0, -1, -1][frame];
    const h = (f, s, y) => [f, near * s, y + z];
    const jawDrop = [0, 1, 3, 5, 5, 2][frame];
    const head = [h(17, 2, 35), h(20, 4, 46), h(29, 7, 47), h(35, 8, 42), h(45, 5, 39),
      h(53, 2, 38), h(52, 2, 32), h(43, 7, 32), h(34, 8, 30), h(26, 5, 29)];
    const jaw = [h(24, 4, 34), h(36, 8, 31 - jawDrop), h(49, 3, 31 - jawDrop), h(45, 5, 27 - jawDrop), h(33, 7, 26 - jawDrop), h(24, 4, 28)];
    panel(p, project, jaw, 3);
    outline(p, jaw.map(project), fire[0]);
    edge(p, project, [jaw[3], jaw[4], jaw[5]], 5);
    const horns = [
      [h(24, -4, 45), h(15, -9, 52), h(11, -13, 62), h(22, -10, 53), h(29, -4, 47)],
      [h(25, 5, 45), h(17, 10, 56), h(12, 14, 65), h(23, 13, 58), h(30, 7, 47)],
    ];
    for (const horn of horns) {
      panel(p, project, horn, 4);
      outline(p, horn.map(project), fire[0]);
      edge(p, project, horn.slice(2, 5), 7);
    }
    panel(p, project, head, 4);
    outline(p, head.map(project), fire[0]);
    panel(p, project, [head[1], head[2], head[3], head[4], head[5], h(43, 5, 37), h(32, 5, 40), h(24, 4, 39)], 6);
    panel(p, project, [h(22, 5, 37), h(32, 8, 38), h(41, 7, 34), head[8], head[9]], 3);
    edge(p, project, [h(24, 6, 42), h(31, 8, 42), h(36, 8, 39)], 1);
    edge(p, project, [h(28, 7, 40), h(33, 8, 39)], 8);
    edge(p, project, [h(39, 8, 33), h(46, 6, 33), h(52, 2, 34)], 0);
    for (const f of [39, 45]) edge(p, project, [h(f, 7, 33), h(f - 1, 7, 32 - (jawDrop > 2 ? 2 : 0))], 7);
  }

  function flecks(p, project, frame, count, mode) {
    const t = frame / 7;
    for (let i = 0; i < count; i++) {
      const age = t - rand(i, 77) * .39;
      if (age < -.22 || age > .42 + rand(i, 97) * .55) continue;
      const a = rand(i, 45) * TAU;
      const spread = (8 + rand(i, 46) * 22) * (.37 + t * .70);
      const wake = mode === 'trail' ? -11 - t * 19 : 0;
      const f = Math.cos(a) * spread + wake;
      const s = Math.sin(a) * spread * .60;
      const z = Math.max(1, 3 + rand(i, 47) * (mode === 'hit' ? 26 : 14) + age * 21 - age * age * 33);
      const tip = project([f, s, z]);
      if (frame < 5 && i % 3 === 0) {
        pointLine(p, project([f * .84, s * .86, z - 2]), tip, fire[4]);
        p.dot(tip[0], tip[1], fire[7]);
      } else p.dot(tip[0], tip[1], fire[frame < 4 ? 6 : frame < 6 ? 4 : 2]);
    }
  }

  function trail(p, view, frame, origin) {
    const project = projector(view, origin);
    for (let i = 0; i < 6; i++) {
      const f = 9 - i * 7, s = (i % 2 ? -1 : 1) * (4 + i * .7);
      const length = 13 - frame * 1.3 + i;
      const shape = [[f + 7, s, 1], [f - 5, s - 5, 0], [f - length, s, 0], [f - 5, s + 5, 0]];
      p.poly(shape.map(project), ash[frame < 4 ? 1 : 0]);
      if (frame < 5) {
        const tip = [f - length * .67, s + (i % 3 - 1) * 3, 4 + (5 - frame) * (i % 3 + 1)];
        panel(p, project, [shape[0], [f - 2, s + 3, 1], tip, [f - 7, s - 2, 2]], frame < 3 ? 3 : 2);
        edge(p, project, [shape[0], [f - 3, s, 3], tip], frame < 2 ? 5 : 3);
      }
    }
    flecks(p, project, frame, 33, 'trail');
  }

  function burst(p, view, frame, origin, landing) {
    const project = projector(view, origin);
    const r = 8 + frame * 2.6;
    for (let i = 0; i < 9; i++) {
      const a = i * TAU / 9;
      const at = [Math.cos(a) * r, Math.sin(a) * r * .74, 0];
      const [x, y] = project(at);
      p.poly([[x - 7, y], [x - 3, y - 3], [x + 5, y - 3], [x + 7, y + 1], [x + 1, y + 3]], ash[frame < 4 ? 2 : 0]);
      if (frame < (landing ? 3 : 4)) {
        const tip = [at[0] * 1.4, at[1] * 1.4, (landing ? 10 : 23) * (.55 + rand(i, 64) * .5) / (1 + frame * .3)];
        panel(p, project, [[0, 0, 2], at, tip, [at[0] * 1.05, at[1] * .77, 6]], 3);
        edge(p, project, [at, tip], frame < 2 ? 7 : 4);
      }
    }
    flecks(p, project, frame, 35, landing ? 'land' : 'hit');
  }

  function exportEffect(name, w, h, origin, delays, layer, anchor, draw) {
    add(name, [w, h], origin, delays.length, delays, layer, anchor,
      (p, i, _fraction, _age, row) => draw(p.place(0, 0), views[row], i, origin),
      { ...(name === 'flame-impact' ? { hitFrame: 0 } : {}), directionOrder: views.map(view => view.direction) });
  }

  exportEffect('spectral-dragon', 208, 144, [104, 102], dashTimes, 'above', 'dragoon-motion', dragon);
  exportEffect('fire-streak', 144, 88, [72, 48], [45, 60, 75, 95, 120, 155, 170, 180], 'below', 'dash-path-segment', trail);
  exportEffect('flame-impact', 96, 96, [48, 61], [40, 45, 60, 75, 95, 125, 145, 155], 'above', 'enemy-first-contact',
    (p, view, i, origin) => burst(p, view, i, origin, false));
  exportEffect('landing-embers', 112, 88, [56, 49], [50, 65, 80, 100, 120, 140, 165, 180], 'below', 'landing-or-knockback-end',
    (p, view, i, origin) => burst(p, view, i, origin, true));
}
