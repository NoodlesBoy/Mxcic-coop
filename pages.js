const fs = require("node:fs");
const read = (file) => fs.readFileSync(file, "utf8");
fs.mkdirSync("docs", { recursive: true });
const server = read("server.js");
const sim = server.slice(
  server.indexOf("const S ="),
  server.indexOf('io.on("connection"'),
);
const local = read("local.js").replace("// PHYSICS", () => sim);
const game = read("public/game.js")
  .replace("socket = io()", "socket = couch()")
  .replace(
    /function input\(jump = false\) \{[\s\S]*?\n\}/,
    "function input(jump=false){socket.control(keys,jump)}",
  )
  .replace(
    'input(down && ["ArrowUp", "KeyW", "Space"].includes(k));',
    "input(down ? k : null);",
  );
const html = read("public/index.html")
  .replace(
    /    <link rel="stylesheet"[\s\S]*?<\/head>/,
    () =>
      "<style>" +
      read("public/style.css") +
      " :root{font-family:Arial,sans-serif}#panel p{line-height:1.6;margin:15px 0}#swap{background:#ffcf48}</style></head>",
  )
  .replace(
    /<div class="flex items-center justify-between mb-6">[\s\S]*?<\/form>/,
    read("couch.html"),
  )
  .replace('id="reset"', 'id="swap">Mèo 1 ⇄</button><button id="reset"')
  .replace('data-key="ArrowLeft"', 'data-key="Left"')
  .replace('data-key="ArrowRight"', 'data-key="Right"')
  .replace(
    /Tạo phòng và gửi mã[\s\S]*?<\/p>/,
    "Mèo 1 dùng A/D/W và mèo 2 dùng ←/→/↑. Trên điện thoại bấm ⇄ để đổi mèo.</p>",
  )
  .replace(
    /<script src="\/socket.io[\s\S]*?<\/body>/,
    () =>
      "<script>" +
      local +
      "\n" +
      game.replaceAll("Về sảnh phòng", "Chơi lại") +
      '\n$("swap").onclick=()=>{stopKeys();socket.swap()}<\/script></body>',
  );
fs.writeFileSync("docs/index.html", html);
