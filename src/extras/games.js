// Játékok, amelyeknek a képernyője maga a billentyűzet.
// Mindegyik: { press(id, now), colors(now) => Map(id -> [r, g, b]), score, over, text }
const ROWS = [[22, 23, 24, 25, 26, 27, 28, 29, 30, 31], [43, 44, 45, 46, 47, 48, 49, 50, 51, 52], [64, 65, 66, 67, 68, 69, 70, 71, 72, 73], [85, 86, 87, 88, 89, 90, 91, 92, 93, 94]];
const CELLS = ROWS.flat();
const W = 10, H = 4;
const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];
const fill = (color) => new Map(CELLS.map((id) => [id, color]));

function snake(rnd) {
  const dirs = { 96: [0, -1], 113: [-1, 0], 114: [0, 1], 115: [1, 0], 44: [0, -1], 64: [-1, 0], 65: [0, 1], 66: [1, 0] };
  let body = [[3, 1], [2, 1], [1, 1]], dir = [1, 0], turns = [], food, next = 0;
  const at = (x, y) => body.some((b) => b[0] === x && b[1] === y);
  const place = () => { const free = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!at(x, y)) free.push([x, y]); food = free.length ? pick(free, rnd) : null; };
  place();
  const game = {
    score: 0, over: false, text: 'Irányítás: nyilak vagy WASD. A pályáról kiérve a túloldalon folytatod.',
    press(id) { const d = dirs[id], last = turns.at(-1) ?? dir; if (d && turns.length < 3 && (d[0] !== -last[0] || d[1] !== -last[1]) && (d[0] !== last[0] || d[1] !== last[1])) turns.push(d); },
    colors(now) {
      if (!next) next = now + 700;
      while (!game.over && now >= next) {
        next += Math.max(130, 330 - game.score * 9);
        dir = turns.shift() ?? dir;
        const head = [(body[0][0] + dir[0] + W) % W, (body[0][1] + dir[1] + H) % H], eats = food && head[0] === food[0] && head[1] === food[1];
        if (!eats) body.pop();
        if (at(...head)) { game.over = true; break; }
        body.unshift(head);
        if (eats) { game.score++; place(); if (!food) game.over = true; }
      }
      const m = fill([0, 6, 14]);
      if (food) m.set(ROWS[food[1]][food[0]], [255, 40 + 40 * Math.sin(now / 120), 40]);
      body.forEach(([x, y], i) => m.set(ROWS[y][x], i ? [0, Math.max(70, 230 - i * 9), 60] : [190, 255, 120]));
      for (const id of [96, 113, 114, 115]) m.set(id, [40, 60, 120]);
      return m;
    },
  };
  return game;
}

function catchIt(rnd) {
  let target = null, born = 0, life = 1700, lives = 3, flash = null;
  const game = {
    score: 0, over: false, text: 'Üsd le a felvillanó billentyűt, mielőtt kialszik. Három hibád lehet.',
    press(id, now) {
      if (game.over || target === null || !CELLS.includes(id)) return;
      if (id === target) { game.score++; life = Math.max(520, life * 0.965); flash = { id, now, c: [60, 255, 90] }; target = null; } else miss(id, now);
    },
    colors(now) {
      if (!game.over && target !== null && now - born > life) { const old = target; target = null; miss(old, now); }
      if (!game.over && target === null && now - (flash?.now ?? 0) > 180) { target = pick(CELLS.filter((c) => c !== flash?.id), rnd); born = now; }
      const m = fill([5, 4, 12]);
      if (target !== null) { const left = Math.max(0, 1 - (now - born) / life); m.set(target, [Math.min(255, 255 * (1 - left) + 40), 210 * left + 30, 255 * left]); }
      if (flash && now - flash.now < 180) m.set(flash.id, flash.c);
      for (let i = 0; i < 3; i++) m.set(1 + i, i < lives ? [255, 30, 60] : [15, 10, 15]);
      return m;
    },
  };
  function miss(id, now) { lives--; flash = { id, now, c: [255, 0, 0] }; target = null; if (lives <= 0) game.over = true; }
  Object.defineProperty(game, 'lives', { get: () => lives });
  return game;
}

function memory(rnd) {
  const zones = [[0, 1, 2], [3, 4], [5, 6], [7, 8, 9]].map((cols) => ROWS.flatMap((r) => cols.map((c) => r[c])));
  const tones = [[255, 40, 60], [255, 200, 0], [0, 220, 90], [40, 120, 255]];
  let seq = [Math.floor(rnd() * 4)], step = 0, showFrom = 0, lit = null;
  const slot = () => Math.max(260, 620 - seq.length * 22);
  const showing = (now) => now < showFrom + 700 + seq.length * slot();
  const game = {
    score: 0, over: false, text: 'Jegyezd meg a felvillanó színek sorrendjét, aztán ismételd meg: bármelyik billentyű jó az adott színű sávból.',
    press(id, now) {
      const z = zones.findIndex((list) => list.includes(id));
      if (z < 0 || game.over || !showFrom || showing(now)) return;
      lit = { z, now };
      if (seq[step] !== z) { game.over = true; return; }
      if (++step === seq.length) { game.score = seq.length; seq.push(Math.floor(rnd() * 4)); step = 0; showFrom = now + 500; }
    },
    colors(now) {
      if (!showFrom) showFrom = now;
      let on = lit && now - lit.now < 220 ? lit.z : -1;
      const t = now - showFrom - 700;
      if (t >= 0 && t < seq.length * slot() && (t % slot()) < slot() * 0.65) on = seq[Math.floor(t / slot())];
      const m = new Map();
      zones.forEach((ids, z) => ids.forEach((id) => m.set(id, tones[z].map((v) => v * (z === on ? 1 : 0.1)))));
      return m;
    },
  };
  return game;
}

export const GAMES = { snake: ['Kígyó', snake], catch: ['Kapd el', catchIt], memory: ['Színmemória', memory] };
export const startGame = (id, rnd = Math.random) => GAMES[id][1](rnd);
