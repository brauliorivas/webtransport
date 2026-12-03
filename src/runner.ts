import { isDirection } from "./game/player.ts";
import { GameStore } from "./game/store.ts";

type WebtransportWriteStream = {
  writer: any;
  datagramWriter: any;
};
type WebsocketWriteStream = {
  socket: any;
};

type Stream =
  | { kind: "webtransport"; writer: WebtransportWriteStream }
  | { kind: "websocket"; writer: WebsocketWriteStream };

type Action = "joingame" | "registeruser" | "startgame" | "update";

type RoomProtocol = Stream["kind"];
const roomsProtocol = new Map<string, RoomProtocol>();

const games = new GameStore();
const encoder = new TextEncoder();

export function createGame(protocol: Stream["kind"]) {
  const game = games.createGame();
  roomsProtocol.set(game.id, protocol);
  return game;
}

export function handleGamesView(req: any) {
  if (req.headers.get("upgrade") != "websocket") {
    return new Response(null, { status: 426 });
  }

  const { socket, response } = Deno.upgradeWebSocket(req);

  let loop: any;
  let lastList = "";

  socket.addEventListener("open", () => {
    console.log("a client connected to the websocket!");
    loop = setInterval(() => {
      const list = games.listGames().map((game) => {
        const { id, status, players } = game.getSnapshot();
        return {
          id,
          status,
          protocol: roomsProtocol.get(id),
          players: players.map(({ userId }) => userId),
        };
      });
      const message = JSON.stringify(list);
      if (message === lastList) return;
      lastList = message;
      socket.send(message);
    }, 50);
  });

  socket.addEventListener("close", () => {
    clearInterval(loop);
  });

  return response;
}

function attachGameLoop(gameId: string, stream: any) {
  const game = games.getGame(gameId);
  if (!game) return;
  const gameProtocol = roomsProtocol.get(gameId);
  if (!gameProtocol) return;

  const loop = setInterval(async () => {
    const snapshot = game.tick();
    const jsonSnapshot = JSON.stringify(snapshot);

    if (snapshot.status == "finished" && gameProtocol === "webtransport") {
      const { writer } = stream.writer;
      await writer.write(encoder.encode(jsonSnapshot));
    } else if (
      snapshot.status != "finished" && gameProtocol === "webtransport"
    ) {
      const { datagramWriter } = stream.writer;
      await datagramWriter.write(encoder.encode(jsonSnapshot));
    } else {
      const { socket } = stream.writer;
      socket.send(jsonSnapshot);
    }

    if (snapshot.status == "finished") {
      games.deleteGame(gameId);
      clearInterval(loop);
    }
  }, 50);
}

type InMessage = {
  action: Action;
  data: {
    gameId: string | undefined;
    userName: string | undefined;
    userId: string | undefined;
    movement: string | undefined;
  };
};
type OutMessage = any;

export type ClientOuput = InMessage;
export type ClientInput = OutMessage;

async function sendMessage(message: OutMessage, stream: Stream) {
  message = JSON.stringify(message);

  if (stream.kind == "webtransport") {
    const { writer } = stream.writer;
    await writer.write(encoder.encode(message));
  } else {
    const { socket } = stream.writer;
    socket.send(message);
  }
}

export async function onMessage(message: InMessage, stream: Stream) {
  const { action, data } = message;

  if (action == "joingame") {
    const { gameId } = data;
    if (!gameId) return;
    const game = games.getGame(gameId);
    if (!game) return;
    attachGameLoop(game.id, stream);
  } else if (action == "registeruser") {
    const { userId, gameId } = data;
    if (!gameId) return;
    const roomProtocol = roomsProtocol.get(gameId);
    if (stream.kind != roomProtocol) return;
    const game = games.getGame(gameId);
    if (!game || !userId) return;
    const player = game.createPlayer(userId);
    const playerSnapshot = player.getSnapshot();
    await sendMessage(playerSnapshot, stream);
  } else if (action == "startgame") {
    const { gameId } = data;
    if (!gameId) return;
    const game = games.getGame(gameId);
    if (!game) return;
    game.start();
  } else if (action === "update") {
    const { userId, movement } = data;
    const { gameId } = data;
    if (!gameId || !userId || !movement) return;
    const game = games.getGame(gameId);
    if (!game) return;
    const direction = parseInt(movement);
    if (!isDirection(direction)) return;
    game.setDirection(userId, direction);
  }
}
