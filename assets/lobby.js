const byId = (id) => document.getElementById(id);

function openLobby() {
  const scheme = location.protocol === "https:" ? "wss:" : "ws:";
  const socket = new WebSocket(`${scheme}//${location.host}/games`);
  const status = byId("lobby-status");

  socket.addEventListener("open", () => {
    status.textContent = "Live";
    status.dataset.live = "true";
  });
  socket.addEventListener("close", () => {
    status.textContent = "Lobby feed offline";
    delete status.dataset.live;
  });
  socket.addEventListener("message", (event) => {
    renderLobby(JSON.parse(event.data));
  });

  window.addEventListener("pagehide", () => socket.close(), { once: true });
}

function renderLobby(games) {
  const rows = [];
  const template = byId("game-row-template");
  for (const game of games) {
    const row = template.content.cloneNode(true);
    row.querySelector(".game-name strong").textContent = game.name ??
      `Game ${game.id.slice(0, 8)}`;
    row.querySelector(".game-name small").textContent =
      `${game.players.length} / 2 pilots · ${game.status}`;
    row.querySelector(".game-protocol").textContent = game.protocol ?? "";
    const join = row.querySelector("a");
    join.href = `/game/${encodeURIComponent(game.id)}`;
    join.addEventListener("click", (event) => {
      event.preventDefault();
      localStorage.setItem(game.id, game.protocol);
      location.assign(join.href);
    });
    rows.push(row);
  }

  byId("game-list").replaceChildren(...rows);
  byId("game-count").textContent = rows.length;
  byId("empty-lobby").hidden = rows.length > 0;
}

openLobby();
