import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { validateCatalogue, readCatalogue } from '../app/public/js/data/catalogue.js';

const fixture = (title, files) => ({
  data: {
    latestVersion: {
      files,
      metadataBlocks: {
        citation: { fields: [{ typeName: 'title', value: title }] },
        darwincore: {
          fields: [
            { typeName: 'dwcSex', value: 'female' },
            { typeName: 'dwcGenus', value: 'canis' },
          ],
        },
      },
    },
  },
});
const file = (id, label, directoryLabel) => ({ label, directoryLabel, dataFile: { id } });
const items = ['one', 'two', 'empty', 'unpublished'].map((identifier, id) => ({
  id,
  type: 'dataset',
  protocol: 'doi',
  authority: '10.123',
  identifier,
}));
function execute(target, api) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, ['scripts/build-catalogue.mjs', target], {
      env: {
        ...process.env,
        CATALOGUE_API_ROOT: api,
        CATALOGUE_OLS_ROOT: `${api}/ols`,
        CATALOGUE_TIMEOUT_MS: '1000',
      },
    });
    let output = '';
    child.stdout.on('data', (x) => (output += x));
    child.stderr.on('data', (x) => (output += x));
    child.on('error', reject);
    child.on('close', (code) => resolvePromise({ code, output }));
  });
}

test('publishes a complete catalogue atomically and preserves it on failures', async () => {
  let fail = false,
    olsFail = false,
    change = false;
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.endsWith('/contents')) return res.end(JSON.stringify({ data: items }));
    if (url.pathname === '/datasets/3/versions')
      return res.end(JSON.stringify({ status: 'OK', data: [] }));
    if (url.pathname.includes('/datasets/')) {
      const doi = url.searchParams.get('persistentId');
      if (fail && doi.endsWith('/two')) {
        res.statusCode = 500;
        return res.end('{}');
      }
      const id = doi.split('/').pop();
      if (id === 'unpublished') return res.end(JSON.stringify({ status: 'OK', data: { id: 3 } }));
      const files =
        id === 'empty'
          ? []
          : [
              file(id === 'one' ? 1 : 2, 'bone.obj', 'Femur_UBERON_0000978'),
              file(3, 'bone.mtl', 'Femur_UBERON_0000978'),
              ...(change && id === 'one' ? [file(4, 'other.obj', 'Tibia')] : []),
            ];
      return res.end(JSON.stringify(fixture(change && id === 'one' ? 'Renamed' : id, files)));
    }
    if (url.pathname === '/ols') {
      if (olsFail) {
        res.statusCode = 503;
        return res.end('{}');
      }
      return res.end(
        JSON.stringify({
          _embedded: {
            terms: [{ obo_id: 'UBERON:0000978', label: 'femur', synonyms: ['thigh bone'] }],
          },
        }),
      );
    }
    res.statusCode = 404;
    res.end('{}');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const dir = await mkdtemp(join(tmpdir(), 'catalogue-'));
  const target = join(dir, 'catalogue.json');
  const api = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await execute(target, api)).code, 0);
    let data = validateCatalogue(JSON.parse(await readFile(target, 'utf8')));
    const { initModelController } = await import('../app/public/js/ui/modelController.js');
    const { initSearch } = await import('../app/public/js/ui/search.js');
    const { selectSearchIndex } = await import('../app/public/js/state/selectors.js');
    const search = initSearch({ windowRef: {} });
    let requests = 0;
    const controller = initModelController({
      viewerApi: {},
      searchHandlers: { buildSearchIndex: search.buildSearchIndex },
      windowRef: {
        fetch: async (url) => {
          assert.match(url.pathname, /public\/data\/catalogue\.json$/);
          requests++;
          return { ok: true, json: async () => data };
        },
      },
    });
    await controller.initDatasets();
    assert.equal(requests, 1);
    const matches = selectSearchIndex().elements.filter((element) =>
      element.searchText.includes('thigh bone'),
    );
    assert.deepEqual(
      matches.map((element) => [element.datasetId, element.modelKey]),
      [
        ['doi:10.123/one', '1'],
        ['doi:10.123/two', '2'],
      ],
    );
    assert.equal(data.datasets.length, 2);
    assert.deepEqual(
      data.datasets.map((x) => x.models[0].key),
      ['1', '2'],
    );
    assert.equal(data.datasets[0].specimenSummary.sex, 'Female');
    assert.equal(data.datasets[0].taxonomyPath.genus, 'Canis');
    assert.deepEqual(data.uberonTerms['0000978'].synonyms, ['thigh bone']);
    const original = await readFile(target, 'utf8');
    fail = true;
    assert.equal((await execute(target, api)).code, 1);
    assert.equal(await readFile(target, 'utf8'), original);
    fail = false;
    olsFail = true;
    change = true;
    assert.equal((await execute(target, api)).code, 0);
    data = JSON.parse(await readFile(target, 'utf8'));
    assert.equal(data.datasets.find((x) => x.identifier === 'one').label, 'Renamed');
    assert.equal(data.datasets.find((x) => x.identifier === 'one').models.length, 2);
    assert.deepEqual(data.uberonTerms['0000978'].synonyms, ['thigh bone']);
    change = false;
    olsFail = false;
    assert.equal((await execute(target, api)).code, 0);
    data = validateCatalogue(JSON.parse(await readFile(target, 'utf8')));
    assert.deepEqual(
      data.datasets.flatMap((dataset) => dataset.models.map((model) => model.key)),
      ['1', '2'],
    );
    await writeFile(`${target}.lock`, 'busy');
    const before = await readFile(target, 'utf8');
    assert.equal((await execute(target, api)).code, 1);
    assert.equal(await readFile(target, 'utf8'), before);
  } finally {
    server.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test('reader rejects unsupported or malformed documents and requests revalidation', async () => {
  assert.throws(() => validateCatalogue({ schemaVersion: 2 }));
  assert.throws(() =>
    validateCatalogue({ schemaVersion: 1, generatedAt: 'bad', datasets: [], uberonTerms: {} }),
  );
  await assert.rejects(readCatalogue(async () => new Response('{"schemaVersion":')));
  await assert.rejects(
    readCatalogue(async (_url, options) => {
      assert.equal(options.cache, 'no-cache');
      return { ok: false, status: 404 };
    }),
  );
});
