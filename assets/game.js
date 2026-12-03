const assets = "/assets";
const byId = (id) => document.getElementById(id);
const encoder = new TextEncoder();

function websocketUrl(path) {
  const scheme = location.protocol === "https:" ? "wss:" : "ws:";
  return `${scheme}//${location.host}${path}`;
}

function connectViaWebSocket(onMessage, gameId, url = websocketUrl("/play")) {
  const socket = new WebSocket(url);

  socket.addEventListener("open", () => {
    socket.send(JSON.stringify({
      action: "joingame",
      data: {
        gameId,
      },
    }));
  }, { once: true });

  socket.addEventListener(
    "message",
    (event) => onMessage(JSON.parse(event.data)),
  );

  return {
    send: (message) => socket.send(JSON.stringify(message)),
    close: () => socket.close(),
  };
}

async function connectViaWebTransport(
  onMessage,
  gameId,
  url = "https://localhost:9443",
  options,
) {
  const transport = new WebTransport(url, options);
  void transport.closed.catch(console.error);
  await transport.ready;

  const stream = await transport.createBidirectionalStream();
  const writer = stream.writable.getWriter();

  void readJsonObjects(stream.readable, onMessage).catch(console.error);
  void (async () => {
    const decoder = new TextDecoder();
    for await (const packet of transport.datagrams.readable) {
      onMessage(JSON.parse(decoder.decode(packet)));
    }
  })().catch(console.error);

  await writer.write(encoder.encode(
    JSON.stringify({
      action: "joingame",
      data: {
        gameId,
      },
    }) + "\n",
  ));

  return {
    send: (message) =>
      writer.write(encoder.encode(JSON.stringify(message) + "\n")),
    close: () => transport.close(),
  };
}

export async function readJsonObjects(readable, onMessage) {
  let json = "";
  let depth = 0;
  let quoted = false;
  let escaped = false;

  for await (const chunk of readable.pipeThrough(new TextDecoderStream())) {
    for (const character of chunk) {
      if (depth === 0 && character !== "{") continue;
      json += character;

      if (quoted) {
        if (escaped) escaped = false;
        else if (character === "\\") escaped = true;
        else if (character === '"') quoted = false;
      } else if (character === '"') {
        quoted = true;
      } else if (character === "{") {
        depth++;
      } else if (character === "}" && --depth === 0) {
        onMessage(JSON.parse(json));
        json = "";
      }
    }
  }
}

export function startGame({ gameId, send }) {
  send({
    action: "startgame",
    data: {
      gameId,
    },
  });
}

async function openGamePage(gameId) {
  byId("room-id").textContent = gameId;
  const connection = new Map();
  const protocol = localStorage.getItem(gameId);

  const onMessage = (message) => {
    renderGameSnapshot(message);
  };

  if (protocol == "websocket") {
    const { send, close } = connectViaWebSocket(onMessage, gameId);
    connection.set(gameId, {
      send,
      close,
    });
  } else if (protocol == "webtransport") {
    const response = await fetch("/webtransport-fingerprint");
    const fingerprint = await response.text();
    const { send, close } = await connectViaWebTransport(
      onMessage,
      gameId,
      "https://127.0.0.1:9443",
      {
        serverCertificateHashes: [{
          algorithm: "sha-256",
          value: Uint8Array.from(
            atob(fingerprint),
            (character) => character.charCodeAt(0),
          ),
        }],
      },
    );
    connection.set(gameId, {
      send,
      close,
    });
  }

  const { send, close } = connection.get(gameId);

  byId("pilot-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const userName = byId("pilot-name").value;
    send({
      action: "registeruser",
      data: {
        gameId,
        userId: userName,
      },
    });
  });

  byId("start-game").addEventListener(
    "click",
    () => {
      startGame({ gameId, send });
    },
  );

  const steer = (direction) => {
    if (byId("controls").hidden || byId("match-view").hidden) return;
    send({
      action: "update",
      data: {
        gameId,
        userId: byId("pilot-name").value,
        movement: String(direction),
      },
    });
  };

  const validKeys = ["ArrowLeft", "ArrowRight"];
  const isValidKey = (key) => {
    return validKeys.includes(key);
  };

  window.addEventListener("keydown", (event) => {
    if (byId("match-view").hidden || !isValidKey(event.key)) return;
    event.preventDefault();
    if (!event.repeat) steer(event.key === "ArrowLeft" ? -1 : 1);
  });
  window.addEventListener("keyup", (event) => {
    if (isValidKey(event.key)) steer(0);
  });
  window.addEventListener("blur", () => steer(0));

  for (const button of document.querySelectorAll("[data-direction]")) {
    button.addEventListener("pointerdown", (event) => {
      button.setPointerCapture(event.pointerId);
      steer(Number(button.dataset.direction));
    });
    button.addEventListener("lostpointercapture", () => steer(0));
  }
}

let arena;
const pilotNames = ["Cyan", "Orange"];

export async function renderGameSnapshot(snapshot) {
  const playing = snapshot.status !== "waiting";
  const finished = snapshot.status === "finished";
  byId("waiting-view").hidden = playing;
  byId("match-view").hidden = !playing;
  byId("controls").hidden = finished;
  byId("finish").hidden = !finished;
  document.body.dataset.playing = String(playing);

  const { players, asteroids } = snapshot;
  byId("player-count").textContent = `${players.length} / 2 pilots`;

  for (let lane = 0; lane < 2; lane++) {
    const player = players[lane];
    const name = player?.userId;
    byId(`pilot-${lane}`).textContent = name ?? "Waiting for pilot";
    byId(`hud-name-${lane}`).textContent = name ?? pilotNames[lane];
    byId(`hud-score-${lane}`).textContent = player?.score ?? 0;
  }

  if (!playing) return;

  byId("match-status").textContent = finished ? "Finished" : "Time";
  byId("match-time").textContent = finished
    ? "—"
    : Math.max(0, Math.ceil(45 - snapshot.tick / 20));
  arena ??= createArena();
  (await arena)(players, asteroids);
  showGameOver(snapshot);
}

async function createArena() {
  const { Application, Assets, Container, Sprite } = await import(
    `${assets}/pixi.min.mjs`
  );
  const app = new Application();
  await app.init({
    width: 600,
    height: 600,
    backgroundAlpha: 0,
    antialias: false,
  });

  const textures = await Promise.all(
    ["ship-cyan.png", "ship-orange.png", "asteroid.png"].map((name) =>
      Assets.load(`${assets}/${name}`)
    ),
  );
  for (const texture of textures) texture.source.scaleMode = "nearest";

  const lanes = pilotNames.map((_, index) => {
    const lane = new Container();
    const rocks = new Container();
    const ship = new Sprite(textures[index]);
    lane.x = index * 300;
    ship.anchor.set(0.5);
    ship.width = ship.height = 66;
    lane.addChild(rocks, ship);
    app.stage.addChild(lane);
    return { ship, rocks };
  });
  byId("arena").append(app.canvas);

  return (players, asteroids) => {
    for (let index = 0; index < lanes.length; index++) {
      const { ship, rocks } = lanes[index];
      const player = players[index];
      ship.visible = Boolean(player);
      if (player) ship.position.set(player.x, player.y);

      for (let i = 0; i < asteroids.length; i++) {
        let sprite = rocks.children[i];
        if (!sprite) {
          sprite = new Sprite(textures[2]);
          sprite.anchor.set(0.5);
          sprite.width = sprite.height = 65;
          rocks.addChild(sprite);
        }
        sprite.position.set(asteroids[i].x, asteroids[i].y);
        sprite.visible = true;
      }
      for (let i = asteroids.length; i < rocks.children.length; i++) {
        rocks.children[i].visible = false;
      }
    }
  };
}

const gameId = location.pathname.split("/")[2];
void openGamePage(decodeURIComponent(gameId));

function showGameOver({ status, players }) {
  if (status !== "finished" || byId("game-over")) return;

  const scores = players.toSorted((a, b) => b.score - a.score);
  const [first, second] = scores;
  const winner = first && first.score !== second?.score ? first : null;
  const youWon = winner && winner.userId === byId("pilot-name").value;

  const overlay = document.createElement("section");
  overlay.id = "game-over";
  overlay.setAttribute("role", "status");
  Object.assign(overlay.style, {
    position: "absolute",
    inset: "0",
    zIndex: "1",
    display: "grid",
    placeItems: "center",
    padding: "16px",
    textAlign: "center",
    background: "#100b18d9",
  });

  overlay.innerHTML = `
    <div class="panel" style="
      display: grid; gap: 13px; width: min(100%, 390px);
      padding: clamp(18px, 5vw, 32px); border-color: #a87550;
      box-shadow: 0 5px #0f0a16, inset 0 2px #6e4653;
    ">
      <p style="font: 700 12px var(--pixel); color: var(--gold)">Final score</p>
      <h2 style="
        font: 700 clamp(23px, 6vw, 40px)/1.1 var(--pixel);
        color: var(--paper); overflow-wrap: anywhere;
      "></h2>
      <p style="color: var(--gold); overflow-wrap: anywhere"></p>
      <p style="color: var(--muted); overflow-wrap: anywhere"></p>
    </div>
  `;
  const card = overlay.firstElementChild;
  const [, title, winnerName, score] = card.children;
  title.textContent = youWon ? "You won!" : winner ? "Match over" : "Draw";
  winnerName.textContent = winner ? `${winner.userId} wins` : "";
  winnerName.hidden = !winner;
  score.textContent = scores.map(({ userId, score }) => `${userId} ${score}`)
    .join("  ·  ");

  byId("arena").append(overlay);
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    card.animate(
      [{ opacity: 0, transform: "translateY(10px)" }, {
        opacity: 1,
        transform: "translateY(0)",
      }],
      { duration: 320, easing: "ease-out" },
    );
  }
}
