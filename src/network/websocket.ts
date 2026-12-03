import { onMessage } from "../runner.ts";

export function handleWebsocket(req: any) {
  if (req.headers.get("upgrade") != "websocket") {
    return new Response(null, { status: 426 });
  }

  const { socket, response } = Deno.upgradeWebSocket(req);

  socket.addEventListener("open", () => {
    console.log("a client connected to the websocket!");
  });

  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);

    const writer = {
      kind: "websocket" as const,
      writer: {
        socket,
      },
    };
    onMessage(message, writer);
  });

  return response;
}
