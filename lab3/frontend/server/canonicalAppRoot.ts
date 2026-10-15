import type { IncomingMessage, ServerResponse } from "node:http";

/** Run before Vite's base-path rejection; preserve callback/query parameters. */
export function canonicalAppRoot(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
) {
  const url = req.url ?? "";
  if (
    (req.method === "GET" || req.method === "HEAD") &&
    url.split("?")[0] === "/app"
  ) {
    res.statusCode = 308;
    res.setHeader("Location", "/app/" + url.slice(4));
    res.end();
    return;
  }
  next();
}
