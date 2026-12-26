import http from "node:http";

// How our server treats connections from the reverse proxy in front of it (Caddy). The proxy keeps
// them open and sends the next visitor's request over the same one, so both sides have to agree on
// when a connection is finished. Imported by entry.server.tsx, before the server starts to listen.

/** The proxy lets go of an idle connection after two minutes. If we were first, a request that is just on its way would be lost. */
const IDLE_MS = 150_000;

const KEY = Symbol.for("brainbox.connections");
const proto = http.ServerResponse.prototype as http.ServerResponse & { [KEY]?: true };

if (!proto[KEY]) {
  proto[KEY] = true;

  // When we answer before a request has fully arrived (an upload that is too big, for example), the
  // rest of it is still in the pipe and Node drops the connection. Say so, or the proxy sends the
  // next visitor's request into it, and that one is lost.
  const writeHead = proto.writeHead;
  proto.writeHead = function (this: http.ServerResponse, ...args: Parameters<typeof writeHead>) {
    if (this.req && !this.req.complete && !this.headersSent) this.setHeader("Connection", "close");
    return writeHead.apply(this, args);
  } as typeof writeHead;

  const listen = http.Server.prototype.listen;
  http.Server.prototype.listen = function (this: http.Server, ...args: Parameters<typeof listen>) {
    this.keepAliveTimeout = IDLE_MS;
    this.headersTimeout = IDLE_MS + 5_000;
    return listen.apply(this, args);
  } as typeof listen;
}
