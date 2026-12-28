const test = require("node:test"),
  assert = require("node:assert/strict");
const { step, reset, run, io } = require("./server");
const client = require("socket.io-client").io;
function room(n = 2) {
  const r = {
    code: "TEST",
    level: 0,
    epoch: 0,
    players: Array.from({ length: n }, (_, i) => ({ id: "p" + i })),
  };
  reset(r);
  return r;
}
test("Two cats complete all three islands using only controls", () => {
  const r = room(),
    [a, b] = r.players;
  function frames(n) {
    while (n-- > 0) step(r);
  }
  function walk(p, x) {
    let limit = 310;
    while (Math.abs(p.x - x) > 2 && limit-- > 0 && !p.inDoor) {
      p.dir = Math.sign(x - p.x);
      frames(1);
    }
    p.dir = 0;
    assert.ok(limit > 0, JSON.stringify({ target: x, r }));
  }
  function jumpTo(p, x) {
    p.jump = 7;
    frames(1);
    walk(p, x);
    for (let i = 0; i < 45 && !p.ground && !p.inDoor; i++) frames(1);
  }
  function tower(x) {
    walk(b, x);
    walk(a, x - 86);
    jumpTo(a, x);
    assert.equal(a.y + 38, b.y);
    a.jump = 7;
    frames(18);
    assert.equal(r.owner, a.id);
  }
  tower(590);
  walk(a, 734);
  jumpTo(a, 890);
  walk(a, 970);
  assert.ok(a.inDoor && !b.inDoor && r.open);
  walk(b, 734);
  jumpTo(b, 890);
  walk(b, 970);
  frames(75);
  assert.equal(r.level, 1);
  walk(b, 415);
  frames(65);
  assert.equal(r.charge, 0);
  walk(a, 344);
  frames(60);
  assert.equal(r.charge, 60);
  walk(b, 980);
  walk(a, 980);
  frames(75);
  assert.equal(r.level, 2);
  function climb(p) {
    walk(p, 308);
    jumpTo(p, 430);
    while (r.tick % 270 !== 0) frames(1);
    jumpTo(p, 535);
    while (r.tick % 270 !== 130) frames(1);
    jumpTo(p, 830);
    jumpTo(p, 922);
  }
  climb(b);
  walk(b, 935);
  climb(a);
  // The last jump lands on the upper ledge beside the teammate.
  if (a.y === b.y) jumpTo(a, 935);
  assert.equal(a.y + 38, b.y);
  a.jump = 7;
  frames(18);
  assert.equal(r.owner, a.id);
  walk(a, 1030);
  frames(25);
  walk(b, 1030);
  assert.equal(r.phase, "won");
});
test("Push chain, hard collision, fall and shared reset", () => {
  const r = room(8);
  r.players[0].dir = 1;
  for (let i = 0; i < 70; i++) step(r);
  for (let i = 1; i < 8; i++)
    assert.equal(r.players[i].x - r.players[i - 1].x, 38);
  for (let i = 0; i < 200 && r.epoch === 1; i++) step(r);
  assert.equal(r.epoch, 2);
  assert.equal(r.players[0].x, 12);
});
test("WebSocket lobby, capacity, host privileges, shared reset", async (t) => {
  const srv = run(0),
    sockets = [];
  t.after(() => {
    sockets.forEach((s) => s.disconnect());
    io.close();
  });
  function event(s, name = "state", match = () => true) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(Error("Timed out " + name)),
        3000,
      );
      function handler(data) {
        if (!match(data)) return;
        clearTimeout(timeout);
        s.off(name, handler);
        resolve(data);
      }
      s.on(name, handler);
    });
  }
  let code;
  for (let i = 0; i < 9; i++) {
    const s = client("http://localhost:" + srv.address().port, {
      transports: ["websocket"],
    });
    sockets.push(s);
    const got = event(s, i === 8 ? "notice" : "state");
    s.emit("join", { create: i === 0, code });
    const reply = await got;
    if (i === 8) {
      assert.match(reply, /8/);
      break;
    }
    code = reply.code;
    assert.equal(code.length, 4);
    assert.equal(new Set(reply.players.map((p) => p.slot)).size, i + 1);
  }
  const [a, b] = sockets;
  b.emit("start");
  const started = event(b, "state", (r) => r.phase === "play");
  a.emit("start");
  const epoch = (await started).epoch;
  const resetAll = sockets
    .slice(0, 8)
    .map((s) => event(s, "state", (r) => r.epoch > epoch));
  b.emit("reset");
  for (const r of await Promise.all(resetAll)) assert.equal(r.epoch, epoch + 1);
});
