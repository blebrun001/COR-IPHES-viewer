import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker.js';

test('relay restricts paths, methods and redirect destinations', async () => {
  const originalFetch = globalThis.fetch;
  try {
    assert.equal((await worker.fetch(new Request('https://relay.example/api/admin'))).status, 404);
    assert.equal((await worker.fetch(new Request('https://relay.example/api/access/datafile/1', { method: 'POST' }))).status, 405);
    globalThis.fetch = async () => new Response(null, { status: 302, headers: { Location: 'https://other.example/file' } });
    assert.equal((await worker.fetch(new Request('https://relay.example/api/access/datafile/1'))).status, 502);
    globalThis.fetch = async (url, options) => {
      assert.equal(url.href, 'https://dataverse.csuc.cat/api/access/datafile/1?format=original');
      assert.equal(options.headers.get('Range'), 'bytes=0-9');
      return new Response('model data', { status: 206, headers: { 'Content-Type': 'model/obj', 'Content-Range': 'bytes 0-9/100' } });
    };
    const response = await worker.fetch(new Request('https://relay.example/api/access/datafile/1?format=original', { headers: { Range: 'bytes=0-9' } }));
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://blebrun001.github.io');
    assert.equal(response.headers.get('Content-Range'), 'bytes 0-9/100');
    assert.equal(await response.text(), 'model data');
  } finally { globalThis.fetch = originalFetch; }
});
