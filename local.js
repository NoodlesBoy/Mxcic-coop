// Offline transport for the GitHub Pages preview. Reuses the server simulation.
function couch() {
  const listeners = {},
    io = {
      to: () => ({ emit: (k, data) => listeners[k]?.(structuredClone(data)) }),
    };
  // PHYSICS
  let active = 0,
    r = null,
    last = 0,
    acc = 0;
  function launch() {
    active = 0;
    r = {
      code: "LOCAL",
      level: 0,
      epoch: 0,
      players: [
        { id: "one", slot: 0, name: "Mèo 1" },
        { id: "two", slot: 1, name: "Mèo 2" },
      ],
    };
    reset(r);
    send(r);
    document.getElementById("swap").textContent = "Mèo 1 ⇄";
  }
  function frame(now) {
    acc += Math.min(100, now - last);
    last = now;
    while (acc >= 1000 / 60) {
      acc -= 1000 / 60;
      if (r && ["play", "clear"].includes(r.phase)) {
        step(r);
        send(r);
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return {
    id: "one",
    connected: true,
    on(k, f) {
      listeners[k] = f;
    },
    emit(k) {
      if (k === "join" || k === "start") launch();
      if (k === "leave") r = null;
      if (k === "reset" && r && r.phase === "play") {
        reset(r);
        send(r);
        sound(r, "reset");
      }
    },
    control(keys, jump) {
      if (!r) return;
      r.players.forEach((p, i) => {
        if (p.inDoor) return;
        const right = i ? "ArrowRight" : "KeyD",
          left = i ? "ArrowLeft" : "KeyA";
        p.dir =
          Number(keys.has(right) || (active === i && keys.has("Right"))) -
          Number(keys.has(left) || (active === i && keys.has("Left")));
        if (p.dir) p.face = p.dir;
        if (
          jump === (i ? "ArrowUp" : "KeyW") ||
          (jump === "Space" && active === i)
        )
          p.jump = 7;
      });
    },
    swap() {
      active = 1 - active;
      document.getElementById("swap").textContent =
        "Mèo " + (active + 1) + " ⇄";
    },
  };
}
