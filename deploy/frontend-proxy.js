import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const forwarded = ['accept', 'authorization', 'content-type', 'cookie', 'if-none-match', 'origin', 'sec-fetch-site',
  'user-agent', 'x-csrf-token', 'x-upwatch'];
const hopByHop = new Set(['connection', 'content-encoding', 'content-length', 'keep-alive', 'set-cookie',
  'transfer-encoding', 'upgrade']);

function backendOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Expected a backend HTTPS origin');
  }
  return url.origin;
}

export default async function proxy(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const rewritten = url.searchParams.get('__upwatch_path');
  const path = url.pathname === '/api/index' && rewritten ? rewritten : url.pathname.replace(/^\/api\//, '');
  if (!/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/i.test(path)) {
    return res.status(404).json({ error: 'Endpoint not found' });
  }
  url.searchParams.delete('__upwatch_path');
  let origin;
  try { origin = backendOrigin(process.env.UPWATCH_BACKEND_ORIGIN); }
  catch { return res.status(503).json({ error: 'UpWatch backend origin is not configured' }); }
  const headers = new Headers();
  for (const key of forwarded) if (req.headers[key]) headers.set(key, req.headers[key]);
  try {
    const chunks = [];
    let bytes = 0;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > 32768) return res.status(413).json({ error: 'Request is too large' });
        chunks.push(chunk);
      }
    }
    const result = await fetch(origin + '/api/' + path + url.search, {
      method: req.method, headers, redirect: 'manual',
      signal: AbortSignal.timeout(28000), ...(bytes && { body: Buffer.concat(chunks) }),
    });
    res.statusCode = result.status;
    for (const [key, value] of result.headers) if (!hopByHop.has(key)) res.setHeader(key, value);
    const cookies = result.headers.getSetCookie();
    if (cookies.length) res.setHeader('Set-Cookie', cookies);
    if (!result.body) return res.end();
    await pipeline(Readable.fromWeb(result.body), res);
  } catch {
    if (res.headersSent) return res.destroy();
    res.status(502).json({ error: 'UpWatch backend did not respond' });
  }
}
