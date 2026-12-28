const express = require("express");
const http = require("node:http");
const { Server } = require("socket.io");
const { randomInt } = require("node:crypto");
const path = require("node:path");
const app = express(),
  server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 4096 });
app.use(express.static(path.join(__dirname, "public")));
app.use(
  "/fonts",
  express.static(
    path.join(__dirname, "node_modules/@fontsource/be-vietnam-pro"),
  ),
);
const rooms = new Map();
const S = 38,
  W = 1080,
  H = 540;
const block = (x, y, w, h = 600) => ({ x, y, w, h });
const levels = [
  {
    title: "Chạm tới sao",
    hint: "Đứng lên đầu bạn rồi nhảy lấy chìa khóa.",
    floor: 440,
    blocks: [
      block(0, 440, 780),
      block(860, 440, 220),
      { ...block(565, 310, 90, 21), oneWay: true },
    ],
    key: [610, 275],
    door: [988, 440],
  },
  {
    title: "Cầu đôi",
    hint: "Hai mèo cùng đứng trên đĩa vàng trong 1 giây để khóa cầu.",
    floor: 440,
    blocks: [block(0, 440, 500), block(790, 440, 290)],
    plate: [330, 470],
    key: [840, 400],
    door: [993, 440],
  },
  {
    title: "Chuyến mây cuối",
    hint: "Nhảy theo mây, leo bậc rồi xếp chồng trên đỉnh.",
    floor: 478,
    blocks: [
      block(0, 478, 358),
      block(358, 405, 126),
      block(790, 333, 100),
      block(890, 260, 190),
    ],
    key: [947, 95],
    door: [1042, 260],
  },
];
function reset(r, phase = "play") {
  r.phase = phase;
  r.epoch++;
  r.tick = r.charge = 0;
  r.owner = null;
  r.open = false;
  r.platform = r.level === 2 ? block(484, 367, 112, 22) : null;
  r.players.forEach((p, i) =>
    Object.assign(p, {
      x: 12 + i * 43,
      y: levels[r.level].floor - S,
      vy: 0,
      dir: 0,
      face: 1,
      ground: true,
      jump: 0,
      grace: 0,
      inDoor: false,
    }),
  );
}
function snapshot(r) {
  const {
    code,
    phase,
    epoch,
    tick,
    charge,
    owner,
    open,
    level,
    platform,
    players,
  } = r;
  return {
    code,
    phase,
    epoch,
    tick,
    charge,
    owner,
    open,
    level,
    platform,
    players,
    map: levels[level],
  };
}
function send(r) {
  io.to(r.code).emit("state", snapshot(r));
}
function sound(r, name) {
  io.to(r.code).emit("fx", name);
}
const across = (p, b) => p.x < b.x + b.w && p.x + S > b.x;
const beside = (p, b) => p.y < b.y + b.h && p.y + S > b.y;
function step(r) {
  if (r.phase === "clear") {
    if (++r.tick >= 75) {
      r.level++;
      reset(r);
    }
    return;
  }
  if (r.phase !== "play") return;
  r.tick++;
  const m = levels[r.level],
    cats = r.players.filter((p) => !p.inDoor);
  const walls = m.blocks.slice();
  if (r.charge === 60) walls.push(block(500, 440, 290, 24));
  let drift = 0;
  if (r.platform) {
    const x = 581 - 97 * Math.cos((r.tick * Math.PI) / 135);
    drift = x - r.platform.x;
    r.platform.x = x;
    walls.push(r.platform);
  }
  // Process the leading edge first. A blocked chain transmits only the free distance.
  function move(p, d) {
    if (!d) return 0;
    let dx = Math.min(W - S - p.x, Math.max(-p.x, d));
    for (const b of walls)
      if (!b.oneWay && b !== r.platform && beside(p, b)) {
        if (dx > 0 && p.x + S <= b.x) dx = Math.min(dx, b.x - p.x - S);
        if (dx < 0 && p.x >= b.x + b.w) dx = Math.max(dx, b.x + b.w - p.x);
      }
    for (const q of cats)
      if (q !== p && Math.abs(p.y - q.y) < S) {
        if (dx > 0 && q.x >= p.x + S && q.x < p.x + S + dx) {
          const gap = q.x - p.x - S;
          dx = gap + move(q, dx - gap);
        } else if (dx < 0 && p.x >= q.x + S && q.x + S > p.x + dx) {
          const gap = q.x + S - p.x;
          dx = gap + move(q, dx - gap);
        }
      }
    p.x += dx;
    return dx;
  }
  // Carry the passengers of the moving platform, including stacked cats.
  const riders = new Set();
  for (const p of cats.slice().sort((a, b) => b.y - a.y)) {
    if (
      r.platform &&
      ((p.y + S === r.platform.y && across(p, r.platform)) ||
        [...riders].some((q) => q.y === p.y + S && Math.abs(p.x - q.x) < S))
    )
      riders.add(p);
  }
  for (const p of [...riders].sort((a, b) => drift * (b.x - a.x)))
    move(p, drift);
  for (const sign of [1, -1]) {
    for (const p of cats
      .filter((c) => c.dir === sign)
      .sort((a, b) => sign * (b.x - a.x)))
      move(p, sign * 4);
  }
  for (const p of cats) {
    if (p.ground) p.grace = 5;
    else if (p.grace) p.grace--;
    if (p.jump && p.grace) {
      p.vy = -13;
      p.grace = p.jump = 0;
      sound(r, "jump");
    }
    if (p.jump) p.jump--;
    p.vy = Math.min(18, p.vy + 0.75);
    p.ground = false;
  }
  // Resolve upwards top-first and downwards bottom-first.
  const order = cats.slice().sort((a, b) => a.y - b.y);
  for (const p of [
    ...order.filter((c) => c.vy < 0),
    ...order.reverse().filter((c) => c.vy >= 0),
  ]) {
    let dy = Math.max(-p.y, p.vy);
    function clamp(y, h) {
      if (dy >= 0 && p.y + S <= y && p.y + S + dy >= y) {
        dy = y - S - p.y;
        p.ground = true;
      }
      if (dy < 0 && p.y >= y + h && p.y + dy < y + h) dy = y + h - p.y;
    }
    for (const b of walls)
      if (across(p, b) && ((b !== r.platform && !b.oneWay) || dy >= 0))
        clamp(b.y, b.h);
    for (const q of cats) if (q !== p && Math.abs(p.x - q.x) < S) clamp(q.y, S);
    p.y += dy;
    if (p.ground || dy !== p.vy) p.vy = 0;
    if (p.y > H) {
      reset(r);
      sound(r, "reset");
      return;
    }
  }
  if (m.plate && r.charge < 60) {
    const on = cats.filter(
      (p) => p.y + S === 440 && p.x + S / 2 >= 330 && p.x + S / 2 <= 470,
    );
    r.charge = on.length >= 2 ? r.charge + 1 : 0;
    if (r.charge === 60) {
      // No player can be caught inside the newly formed bridge.
      if (
        cats.some(
          (p) => p.x + S > 500 && p.x < 790 && p.y + S > 440 && p.y < 464,
        )
      )
        r.charge = 59;
      else sound(r, "bridge");
    }
  }
  for (const p of cats) {
    if (
      !r.owner &&
      !r.open &&
      Math.abs(p.x + 19 - m.key[0]) <= 30 &&
      Math.abs(p.y + 19 - m.key[1]) <= 29
    ) {
      r.owner = p.id;
      sound(r, "key");
    }
  }
  const atDoor = (p) =>
    Math.abs(p.x + 19 - m.door[0]) < 32 &&
    p.y + S <= m.door[1] &&
    p.y + S > m.door[1] - 58;
  if (cats.some((p) => p.id === r.owner && atDoor(p))) {
    r.open = true;
    r.owner = null;
    sound(r, "door");
  }
  if (r.open)
    for (const p of cats)
      if (atDoor(p)) {
        p.inDoor = true;
        p.dir = 0;
        sound(r, "enter");
      }
  if (r.players.every((p) => p.inDoor)) {
    r.phase = r.level === 2 ? "won" : "clear";
    r.tick = 0;
    sound(r, "win");
  }
}
io.on("connection", (s) => {
  let room,
    lastReset = 0;
  function leave() {
    if (!room) return;
    const r = room;
    room = null;
    s.leave(r.code);
    r.players = r.players.filter((p) => p.id !== s.id);
    if (!r.players.length) {
      rooms.delete(r.code);
      return;
    }
    if (r.phase !== "won")
      reset(
        r,
        r.players.length < 2 ? "wait" : r.phase === "wait" ? "wait" : "play",
      );
    send(r);
  }
  s.on("leave", leave);
  s.on("disconnect", leave);
  s.on("join", (data) => {
    if (room || !data) return;
    let code = String(data.code || "")
      .trim()
      .toUpperCase();
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    if (data.create === true) {
      do {
        code = Array.from(
          { length: 4 },
          () => alphabet[randomInt(alphabet.length)],
        ).join("");
      } while (rooms.has(code));
      rooms.set(code, { code, players: [], level: 0, phase: "wait", epoch: 0 });
    }
    const r = rooms.get(code);
    if (!r)
      return s.emit("notice", "Không tìm thấy phòng. Kiểm tra lại mã nhé!");
    if (r.players.length >= 8) return s.emit("notice", "Phòng đã đủ 8 mèo.");
    if (r.phase !== "wait")
      return s.emit("notice", "Phòng đang chơi. Hãy đợi cả đội về sảnh.");
    room = r;
    s.join(code);
    const slot = Array.from({ length: 8 }, (_, i) => i).find(
      (i) => !r.players.some((p) => p.slot === i),
    );
    const name =
      Array.from(String(data.name || "").trim())
        .slice(0, 12)
        .join("") || "Mèo " + (slot + 1);
    r.players.push({ id: s.id, slot, name });
    reset(r, "wait");
    send(r);
  });
  s.on("start", () => {
    if (!room || room.players[0].id !== s.id) return;
    if (room.phase === "won") {
      room.level = 0;
      reset(room, "wait");
    } else if (room.phase === "wait" && room.players.length >= 2) reset(room);
    send(room);
  });
  s.on("input", (data) => {
    if (room?.phase !== "play" || room.epoch !== data?.epoch) return;
    const p = room.players.find((p) => p.id === s.id);
    if (p.inDoor) return;
    p.dir = [-1, 1].includes(data.dir) ? data.dir : 0;
    if (p.dir) p.face = p.dir;
    if (data.jump === true) p.jump = 7;
  });
  s.on("reset", () => {
    if (room?.phase === "play" && Date.now() - lastReset > 350) {
      lastReset = Date.now();
      reset(room);
      sound(room, "reset");
      send(room);
    }
  });
});
function run(port = 3000) {
  let last = performance.now(),
    acc = 0,
    frame = 0;
  const timer = setInterval(() => {
    const now = performance.now();
    acc += Math.min(100, now - last);
    last = now;
    while (acc >= 1000 / 60) {
      acc -= 1000 / 60;
      frame++;
      for (const r of rooms.values())
        if (["play", "clear"].includes(r.phase)) {
          step(r);
          if (frame % 2 === 0 || r.phase === "won") send(r);
        }
    }
  }, 8);
  server.once("close", () => clearInterval(timer));
  return server.listen(port, () =>
    console.log("http://localhost:" + server.address().port),
  );
}
if (require.main === module) run(Number(process.env.PORT || 3000));
module.exports = { run, io, step, reset, levels };
