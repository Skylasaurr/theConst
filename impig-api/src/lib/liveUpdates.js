const subscribers = new Set();
const MAX_CONNECTION_MS = 5 * 60 * 1000;

export function publishDataUpdate() {
  for (const response of subscribers) {
    if (response.destroyed || response.writableEnded) {
      subscribers.delete(response);
      continue;
    }
    response.write("event: update\ndata: {}\n\n");
  }
}

export function streamDataUpdates(req, res) {
  res.status(200).set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  subscribers.add(res);

  const cleanup = () => {
    clearInterval(heartbeat);
    clearTimeout(revalidate);
    subscribers.delete(res);
  };
  const heartbeat = setInterval(() => res.write(": keep-alive\n\n"), 20_000);
  const tokenExpiry = Number(req.user?.exp) * 1000;
  const revalidateAfter = Number.isFinite(tokenExpiry)
    ? Math.max(1, Math.min(MAX_CONNECTION_MS, tokenExpiry - Date.now()))
    : MAX_CONNECTION_MS;
  const revalidate = setTimeout(() => res.end(), revalidateAfter);

  res.on("close", cleanup);
  res.on("finish", cleanup);
  res.write("event: ready\ndata: {}\n\n");
}
