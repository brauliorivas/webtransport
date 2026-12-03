import { onMessage } from "../runner.ts";

export async function handleWebtransport(listener: any) {
  for await (const incoming of listener) {
    handlePlayer(incoming);
  }
}

async function handlePlayer(incoming: any) {
  const conn = await incoming.accept();
  const transport = await Deno.upgradeWebTransport(conn);

  const datagramWriter = transport.datagrams.writable.getWriter();

  await transport.ready;

  const { done, value: stream } = await transport.incomingBidirectionalStreams
    .getReader().read();
  if (done) return;

  const reader = stream.readable.getReader();
  const writer = stream.writable.getWriter();

  const decoder = new TextDecoder();
  let pending = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    pending += decoder.decode(value, { stream: true });

    let newline = pending.indexOf("\n");
    while (newline !== -1) {
      const message = JSON.parse(pending.slice(0, newline));
      const stream =  {
        kind: "webtransport" as const,
        "writer": {
          "writer": writer,
          "datagramWriter": datagramWriter,
        }
      }
      await onMessage(message, stream);

      pending = pending.slice(newline + 1);
      newline = pending.indexOf("\n");
    }
  }

  await writer.close();
}
