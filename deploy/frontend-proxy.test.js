import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import proxy from './frontend-proxy.js';

test('split frontend forwards cookies and binary screenshots through the same-origin proxy', async t => {
  const fetchReal = globalThis.fetch;
  const origin = process.env.UPWATCH_BACKEND_ORIGIN;
  process.env.UPWATCH_BACKEND_ORIGIN = 'https://backend.example';
  const seen = [];
  globalThis.fetch = (url, options) => {
    if (!String(url).startsWith('https://backend.example/')) return fetchReal(url, options);
    seen.push([url, options]);
    return Promise.resolve(new Response(Uint8Array.from([255, 216, 255, 217]), {
      headers: { 'Content-Type': 'image/jpeg', 'Set-Cookie': 'session=abc; Path=/; HttpOnly' },
    }));
  };
  const server = createServer((req, res) => {
    res.status = code => { res.statusCode = code; return res; };
    res.json = data => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); };
    void proxy(req, res);
  });
  t.after(async () => {
    if (origin === undefined) delete process.env.UPWATCH_BACKEND_ORIGIN;
    else process.env.UPWATCH_BACKEND_ORIGIN = origin;
    globalThis.fetch = fetchReal;
    await new Promise(resolve => server.close(resolve));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  const response = await fetch(url + '/api/index?__upwatch_path=websites%2Fabc%2Fscreenshot&v=1', {
    headers: { Cookie: 'session=abc', 'X-UpWatch': '1' },
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/jpeg');
  assert.equal(response.headers.get('set-cookie'), 'session=abc; Path=/; HttpOnly');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), Uint8Array.from([255, 216, 255, 217]));
  assert.equal(seen[0][0], 'https://backend.example/api/websites/abc/screenshot?v=1');
  assert.equal(seen[0][1].headers.get('cookie'), 'session=abc');
  assert.equal(seen[0][1].headers.get('x-upwatch'), '1');
});
