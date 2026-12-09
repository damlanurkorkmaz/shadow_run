import { type IncomingMessage, request, type ServerResponse } from 'node:http';
import { connect } from 'node:net';
import type { Duplex } from 'node:stream';

/**
 * Passes LiveKit's signalling (/rtc…) through the game server, so phones reach the radio over
 * the same HTTPS address as the game and the reverse proxy in front needs no new route.
 * Audio itself does not come through here: it flows straight to LiveKit's own UDP/TCP ports.
 */
export const isSignalPath = (url: string | undefined) => !!url && (url === '/rtc' || url.startsWith('/rtc/') || url.startsWith('/rtc?'));

export const proxySignalHttp = (target: URL, req: IncomingMessage, res: ServerResponse) => {
  const up = request(
    { host: target.hostname, port: Number(target.port) || 80, method: req.method, path: req.url, headers: { ...req.headers, host: target.host } },
    (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(res);
    },
  );
  up.on('error', () => {
    if (!res.headersSent) res.writeHead(502);
    res.end();
  });
  req.pipe(up);
};

export const proxySignalUpgrade = (target: URL, req: IncomingMessage, socket: Duplex, head: Buffer) => {
  const up = connect(Number(target.port) || 80, target.hostname, () => {
    const lines = [`${req.method} ${req.url} HTTP/1.1`, `Host: ${target.host}`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      if (req.rawHeaders[i].toLowerCase() === 'host') continue;
      lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
    }
    up.write(`${lines.join('\r\n')}\r\n\r\n`);
    if (head.length) up.write(head);
    socket.pipe(up).pipe(socket);
  });
  up.on('error', () => socket.destroy());
  socket.on('error', () => up.destroy());
  socket.on('close', () => up.destroy());
};
