"use strict";
const $ = (id) => document.getElementById(id),
  socket = io(),
  ink = "#21334a";
const colors = [
  "#ff8065",
  "#5ac6ff",
  "#ffcf46",
  "#8de495",
  "#c497ff",
  "#ff97c4",
  "#49dfcf",
  "#ffa044",
];
let state,
  prev,
  received = 0,
  ctx,
  clock = 0,
  muted = false,
  audio,
  timer,
  keys = new Set();
function toast(msg) {
  $("notice").textContent = msg;
  $("notice").hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($("notice").hidden = true), 2600);
}
function unlock() {
  audio ??= new AudioContext();
  if (audio.state === "suspended") audio.resume();
}
document.addEventListener("pointerdown", unlock);
function icon() {
  $("sound").innerHTML =
    '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M3 9H7L13 4V20L7 15H3Z ' +
    (muted ? "M17 10l5 5m0-5l-5 5" : "M17 8q4 4 0 8M20 5q6 7 0 14") +
    '"/></svg>';
  $("sound").setAttribute("aria-pressed", String(!muted));
}
icon();
$("sound").onclick = () => {
  muted = !muted;
  icon();
};
socket.on("fx", (kind) => {
  if (muted || !audio) return;
  const [a, b, d] = {
    jump: [270, 570, 0.1],
    key: [850, 1600, 0.24],
    door: [180, 460, 0.3],
    enter: [510, 760, 0.08],
    bridge: [140, 340, 0.35],
    reset: [330, 80, 0.3],
    win: [420, 1680, 0.48],
  }[kind];
  const o = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime;
  o.type = "triangle";
  o.frequency.setValueAtTime(a, t);
  o.frequency.exponentialRampToValueAtTime(b, t + d);
  g.gain.setValueAtTime(0.13, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + d);
});
$("help").onclick = () => {
  stopKeys();
  document.querySelector("dialog").showModal();
};
$("close").onclick = () => document.querySelector("dialog").close();
let accepting = false;
function join(create) {
  if (!socket.connected) return toast("Đang kết nối máy chủ…");
  accepting = true;
  socket.emit("join", { create, code: $("code").value, name: $("name").value });
}
$("create").onclick = () => join(true);
document.querySelector("form").onsubmit = (e) => {
  e.preventDefault();
  join(false);
};
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(state.code);
    toast("Đã sao chép mã phòng");
  } catch {
    toast("Mã phòng " + state.code);
  }
};
$("again").onclick = $("start").onclick = () => socket.emit("start");
$("reset").onclick = () => socket.emit("reset");
function home() {
  accepting = false;
  keys.clear();
  state = prev = null;
  $("home").hidden = $("panel").hidden = false;
  $("waiting").hidden = $("play").hidden = true;
  document.body.classList.remove("playing");
}
$("quit").onclick = $("leave").onclick = () => {
  socket.emit("leave");
  home();
};
socket.on("notice", toast);
socket.on("disconnect", () => {
  home();
  toast("Mất kết nối. Hãy vào lại phòng khi có mạng.");
});
socket.on("state", (s) => {
  if (!accepting) return;
  const fresh = state?.epoch !== s.epoch || state?.phase !== s.phase;
  prev = fresh ? null : state;
  state = s;
  received = performance.now();
  const host = s.players[0].id === socket.id,
    n = s.players.length;
  if (fresh) {
    keys.clear();
    landings.clear();
    const wait = s.phase === "wait";
    document.body.classList.toggle("playing", !wait);
    $("home").hidden = $("waiting").hidden = !wait;
    $("panel").hidden = true;
    $("play").hidden = wait;
    $("end").hidden = s.phase !== "won";
    $("again").disabled = !host;
    $("again").textContent = host ? "Về sảnh phòng" : "Đợi chủ phòng…";
    if (wait) {
      $("copy").textContent = s.code;
      $("count").textContent = n + " / 8 mèo";
      $("list").replaceChildren(
        ...s.players.map((p) => {
          const div = document.createElement("div"),
            i = document.createElement("i");
          i.style.background = colors[p.slot];
          div.append(i, p.name + (p.id === socket.id ? " (bạn)" : ""));
          return div;
        }),
      );
      $("start").disabled = !host || n < 2;
      $("start").textContent = !host
        ? "Chờ chủ phòng…"
        : n < 2
          ? "Chờ thêm một mèo…"
          : "Bắt đầu chơi";
      return;
    }
    $("title").textContent = "0" + (s.level + 1) + " / 03  ·  " + s.map.title;
    $("hint").textContent = s.map.hint;
  }
  const count = s.players.filter((p) => p.inDoor).length;
  const label =
    s.phase === "clear" ? "Qua màn!" : count + " / " + n + " về đích";
  if ($("status").textContent !== label) $("status").textContent = label;
});
function input(jump = false) {
  if (state?.phase !== "play") return;
  const dir =
    Number(keys.has("KeyD") || keys.has("ArrowRight")) -
    Number(keys.has("KeyA") || keys.has("ArrowLeft"));
  socket.emit("input", { dir, jump, epoch: state.epoch });
}
function press(k, down) {
  if (down) keys.add(k);
  else keys.delete(k);
  if (k === "KeyR") {
    if (down) socket.emit("reset");
    return;
  }
  input(down && ["ArrowUp", "KeyW", "Space"].includes(k));
}
function stopKeys() {
  keys.clear();
  input();
}
window.onblur = stopKeys;
window.onkeydown = window.onkeyup = (e) => {
  if (state?.phase !== "play" || document.querySelector("dialog").open) return;
  if (
    ![
      "KeyA",
      "KeyD",
      "KeyW",
      "ArrowUp",
      "ArrowLeft",
      "ArrowRight",
      "KeyR",
      "Space",
    ].includes(e.code)
  )
    return;
  e.preventDefault();
  if (!e.repeat) press(e.code, e.type === "keydown");
};
document.querySelectorAll("[data-key]").forEach((b) => {
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId);
    press(b.dataset.key, true);
  };
  b.onlostpointercapture = () => press(b.dataset.key, false);
});
// Canvas artwork. The same cat shapes are scaled for the cover and the levels.
function use(id, scale = 1) {
  ctx = $(id).getContext("2d");
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.lineJoin = ctx.lineCap = "round";
}
function paint(fill, line, width = 2) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}
function box(x, y, w, h, r, c, l, b) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  paint(c, l, b);
}
function oval(x, y, rx, ry, c, l, b) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, 7);
  paint(c, l, b);
}
function path(points, c, l, b) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  if (c) ctx.closePath();
  paint(c, l, b);
}
function star(x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  path(
    [
      [0, -1],
      [0.29, -0.23],
      [0.81, 0],
      [0.29, 0.23],
      [0, 1],
      [-0.29, 0.23],
      [-0.81, 0],
      [-0.29, -0.23],
    ],
    "#ffe04f",
    ink,
    0.13,
  );
  ctx.restore();
}
function cloud(x, y, k, c) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  box(-78, -25, 156, 35, 18, c);
  oval(-22, -28, 30, 30, c);
  oval(16, -23, 24, 23, c);
  ctx.restore();
}
function sky(w, h, world = false) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#a5e4ff");
  grad.addColorStop(1, "#fff7d7");
  box(0, 0, w, h, 0, grad);
  const k = Math.min(w / 1050, h / 650);
  for (const [x, y, s] of [
    [0.04, 0.32, 1.5],
    [0.51, 0.15, 0.78],
    [0.89, 0.23, 1.32],
    [0.7, 0.55, 1.1],
    [0.19, 0.66, 1.1],
    [0.99, 0.63, 1.8],
  ])
    cloud(x * w, y * h, k * s, "#fffef4");
  for (let i = 0; i < 22; i++)
    oval(
      (w * ((i * 73) % 109)) / 109,
      (h * ((i * 47) % 87)) / 100,
      3 * k,
      3 * k,
      "#ffffffb3",
    );
  for (let i = 0; i < 10; i++) {
    const a = h * (0.14 + 0.14 * Math.cos(i * 1.6) ** 2);
    oval((i * w) / 9, h + 12, w * 0.15, a, world ? "#9eddd3" : "#9edfd4");
    for (let j = 0; j < 3; j++)
      oval(
        (i * w) / 9 + (j - 1) * 16 * k,
        h - a + 45 + 6 * (j % 2),
        4 * k,
        8 * k,
        "#82cfc4",
      );
  }
  for (let i = 0; i <= 16; i++)
    oval(
      (i * w) / 16,
      h + 22,
      w * 0.095,
      h * (0.11 + 0.07 * Math.sin(i) ** 2),
      "#7acfb4",
    );
}
function background() {
  const d = Math.min(devicePixelRatio, 2);
  $("sky").width = innerWidth * d;
  $("sky").height = innerHeight * d;
  use("sky", d);
  sky(innerWidth, innerHeight);
}
window.addEventListener("resize", background);
background();
function cat(x, y, s, color, face = 1, stretch = 1, seed = 0) {
  ctx.save();
  ctx.translate(x + s / 2, y + s);
  ctx.scale(((s / 40) * face) / stretch, (s / 40) * stretch);
  ctx.translate(0, -40);
  ctx.beginPath();
  ctx.moveTo(-14, 32);
  ctx.quadraticCurveTo(-27, 34, -24, 23 + Math.sin(clock * 4 + seed) * 2);
  paint(null, ink, 6);
  paint(null, color, 3);
  const step = Math.sin(clock * 12 + seed);
  for (const a of [-1, 1]) box(a * 11 - 4, 32, 8, 7, 3, color, ink, 1.9);
  ctx.beginPath();
  ctx.moveTo(-18, 14);
  ctx.lineTo(-17, 2);
  ctx.quadraticCurveTo(-17, -1, -14, 1);
  ctx.lineTo(-7, 6);
  ctx.lineTo(7, 6);
  ctx.lineTo(14, 1);
  ctx.quadraticCurveTo(17, -1, 17, 2);
  ctx.lineTo(18, 14);
  ctx.lineTo(18, 29);
  ctx.quadraticCurveTo(18, 36, 11, 36);
  ctx.lineTo(-11, 36);
  ctx.quadraticCurveTo(-18, 36, -18, 29);
  ctx.closePath();
  paint(color, ink, 2);
  for (const a of [-1, 1]) {
    path(
      [
        [a * 14.8, 4],
        [a * 14.8, 9],
        [a * 10, 7],
      ],
      "#fff2c8",
    );
    oval(
      a * 7 + 1,
      18,
      1.55,
      (clock + seed * 0.83) % 3.4 < 0.14 ? 0.4 : 2.65,
      ink,
    );
    oval(a * 12 + 1, 22, 2.7, 1.45, "#fc6d7b99");
  }
  box(-13, 9, 6, 1.6, 1, "#ffffff88");
  ctx.beginPath();
  ctx.moveTo(-2, 22);
  ctx.quadraticCurveTo(-1, 26, 1, 23);
  ctx.quadraticCurveTo(3, 26, 4, 22);
  paint(null, ink, 1.4);
  oval(1, 31, 7, 3.5, "#fff8dd99");
  ctx.restore();
}
function key(x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.scale(s, s);
  path(
    [
      [-7, -4],
      [18, -4],
      [18, 6],
      [13, 6],
      [13, 2],
      [9, 2],
      [9, 6],
      [4, 6],
      [4, 2],
      [-7, 2],
    ],
    "#ffce40",
    ink,
    2.3,
  );
  oval(-9, -1, 9, 9, "#ffce40", ink, 2.3);
  oval(-9, -1, 3, 3, "#fff4c5", ink, 1.7);
  box(-13, -7, 6, 1.7, 1, "#fff");
  ctx.restore();
}
function island(x, y, w, h) {
  box(x, y, w, h, Math.min(20, h / 2), "#f5b478", ink, 3);
  if (h > 30) {
    for (let j = 0; j < Math.min(5, (h - 30) / 22); j++)
      for (let i = 0; i < Math.floor((w - 24) / 35); i++)
        box(
          x + 14 + i * 35 + 8 * (j % 2),
          y + 27 + j * 20,
          15,
          7,
          4,
          (i + j) % 3 ? "#df905f" : "#ffdb9a",
        );
  }
  box(x, y, w, 20, 10, "#7bdf89", ink, 3);
  box(x + 7, y + 3, w - 14, 5, 3, "#c2f59d");
}
function flower(x, y) {
  path(
    [
      [x, y],
      [x, y - 19],
    ],
    null,
    ink,
    3,
  );
  oval(x - 5, y - 7, 6, 3, "#81e489", ink, 1.6);
  for (let i = 0; i < 5; i++)
    oval(
      x + 7 * Math.cos(i * 1.257),
      y - 20 + 7 * Math.sin(i * 1.257),
      5,
      5,
      "#fff",
    );
  oval(x, y - 20, 5, 5, "#ffbc32");
}
function hero() {
  use("hero", 2);
  ctx.clearRect(0, 0, 560, 350);
  oval(278, 322, 174, 10, "#328c9b30");
  island(55, 244, 447, 62);
  flower(84, 244);
  flower(476, 244);
  cat(115, 157, 88, colors[0], 1, 1 + 0.018 * Math.sin(clock * 4), 1);
  cat(214, 145, 100, colors[1], 1, 1, 2);
  cat(221, 61, 88, colors[2], 1, 1 + 0.014 * Math.sin(clock * 3), 3);
  ctx.save();
  ctx.translate(388, 166 + Math.sin(clock * 3) * 9);
  ctx.rotate(0.19);
  cat(-45, -45, 90, colors[4], -1, 1, 4);
  ctx.restore();
  key(389, 52 + Math.sin(clock * 3) * 5, 1.86);
  for (const [x, y, s] of [
    [133, 90, 15],
    [165, 117, 8],
    [442, 73, 11],
    [348, 29, 9],
    [32, 196, 10],
    [519, 174, 14],
  ])
    star(x, y, s + Math.sin(clock * 4 + x) * 1.6);
}
function text(str, x, y, size, c = ink) {
  ctx.textAlign = "center";
  ctx.font = "800 " + size + 'px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = c;
  ctx.fillText(str, x, y);
}
const landings = new Map();
function draw(now) {
  use("game", 1.5);
  sky(1080, 540, true);
  const s = state,
    m = s.map,
    t = Math.min(1, (now - received) / 33.333);
  const mix = (a, b) => a + (b - a) * t;
  for (const b of m.blocks) island(b.x, b.y, b.w, b.h);
  flower(24, m.floor);
  if (m.plate) {
    box(330, 431, 140, 10, 5, s.charge === 60 ? "#69eb99" : "#ffd146", ink, 2);
    box(330, 380, 140, 30, 12, "#fffdf3", ink, 2);
    if (s.charge) box(332, 382, (136 * s.charge) / 60, 26, 10, "#89edb5");
    text(s.charge === 60 ? "Đã khóa cầu" : "2 mèo • 1 giây", 400, 401, 16);
    if (s.charge === 60)
      for (let i = 0; i < 10; i++)
        box(500 + i * 29, 440, 29, 20, 4, "#f9ca86", ink, 2);
  }
  if (s.platform) {
    const b = s.platform,
      x = mix(prev?.platform?.x ?? b.x, b.x);
    box(x, b.y, b.w, 22, 11, "white", ink, 3);
    text("‹   •   •   •   ›", x + 56, b.y + 16, 16);
  }
  const [x, y] = m.door;
  box(x - 31, y - 82, 62, 82, [29, 29, 3, 3], "#fff9db", ink, 3);
  box(x - 24, y - 75, 48, 75, [23, 23, 0, 0], s.open ? ink : "#bb8360", ink, 3);
  if (!s.open) {
    oval(x, y - 43, 7, 7, ink);
    box(x - 3, y - 42, 6, 13, 1, ink);
  } else text("➜", x, y - 29, 23, "#fff");
  if (!s.owner && !s.open) {
    key(m.key[0], m.key[1] + Math.sin(clock * 4) * 3, 1.1);
    star(m.key[0] + 25, m.key[1] - 15, 6);
  }
  for (const p of s.players) {
    if (p.inDoor) continue;
    const old = prev?.players.find((q) => q.id === p.id) || p;
    const xx = mix(old.x, p.x),
      yy = mix(old.y, p.y);
    if (p.ground && !old.ground) landings.set(p.id, now);
    const age = now - (landings.get(p.id) ?? -500);
    cat(
      xx,
      yy,
      38,
      colors[p.slot],
      p.face,
      p.ground
        ? 1 -
            0.15 * Math.max(0, 1 - age / 120) +
            0.015 * Math.sin(clock * 5 + p.slot)
        : 1 + (0.08 * Math.abs(p.vy)) / 18,
      p.slot,
    );
    const stacked = s.players.some(
      (q) =>
        q !== p &&
        !q.inDoor &&
        Math.abs(q.x - p.x) < 38 &&
        q.y < p.y &&
        p.y - q.y < 68,
    );
    if (!stacked) {
      const me = p.id === socket.id;
      const name = String(p.slot + 1);
      const mid = Math.max(14, Math.min(1066, xx + 19));
      box(mid - 12, yy - 27, 24, 21, 10, me ? ink : "#fffdf3", ink, 1.6);
      if (me)
        path(
          [
            [mid - 5, yy - 7],
            [mid + 5, yy - 7],
            [mid, yy - 2],
          ],
          ink,
        );
      text(name, mid, yy - 12, 14, me ? "white" : ink);
    }
    if (p.id === s.owner) key(xx + 19, yy - 46 + Math.sin(clock * 5) * 3, 0.85);
  }
  if (s.phase === "clear") {
    box(400, 180, 280, 72, 24, "#fffdf3", ink, 3);
    text("Qua màn!", 540, 228, 34);
  }
}
function frame(now) {
  clock = now / 1000;
  if (!state || state.phase === "wait") hero();
  else draw(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
