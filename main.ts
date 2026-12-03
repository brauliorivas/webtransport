import { createHash, X509Certificate } from "node:crypto";
import { serveDir, serveFile } from "jsr:@std/http@1.1.3/file-server";
import { handleWebsocket } from "./src/network/websocket.ts";
import { handleGamesView } from "./src/runner.ts";
import { handleWebtransport } from "./src/network/webtransport.ts";
import { createGame } from "./src/runner.ts";

const cert = Deno.readTextFileSync("./dev-wt.crt");
const key = Deno.readTextFileSync("./dev-wt.key");
const certificateHash = createHash("sha256")
  .update(new X509Certificate(cert).raw)
  .digest("base64");

const frontend = "./src/frontend";
const gameRoute = new URLPattern({ pathname: "/game/:gameId" });

async function servePage(file: string, view: string, title: string) {
  const layout = await Deno.readTextFile(`${frontend}/layout.html`);
  const content = await Deno.readTextFile(`${frontend}/${file}`);
  const html = layout.replace("{{ title }}", title)
    .replace("{{page}}", view)
    .replace("<!-- page content -->", () => content);
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

Deno.serve({ port: 8080 }, async (req) => {
  const url = new URL(req.url);
  const isWebSocket = req.headers.get("upgrade") === "websocket";

  if (url.pathname === "/games" && isWebSocket) return handleGamesView(req);
  if (url.pathname === "/play" && isWebSocket) return handleWebsocket(req);

  if (req.method === "POST" && url.pathname === "/new-game") {
    const { protocol } = await req.json();
    const game = createGame(protocol)

    return Response.json({
      gameId: game.id
    });
  }

  if (req.method !== "GET") {
    return new Response("Not found", { status: 404 });
  }

  switch (url.pathname) {
    case "/":
      return servePage("index.html", "home", "Asteroid Slalom");
    case "/play":
      return servePage("lobby.html", "lobby", "Flight Lobby");
    case "/games":
      return servePage("create.html", "create", "New Game");
    case "/frontend/style.css":
      return serveFile(req, `${frontend}/style.css`);
    case "/webtransport-fingerprint":
      return new Response(certificateHash, {
        headers: { "cache-control": "no-store" },
      });
  }

  if (gameRoute.test(url)) return servePage("game.html", "game", "Flight Room");

  return serveDir(req, {
    fsRoot: "./assets",
    urlRoot: "assets",
    showDirListing: false,
    quiet: true,
  });
});

const endpoint = new Deno.QuicEndpoint({ hostname: "127.0.0.1", port: 9443 });
const listener = endpoint.listen({ cert, key, alpnProtocols: ["h3"] });
handleWebtransport(listener);
