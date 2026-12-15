import test from 'node:test';
import assert from 'node:assert/strict';
import { modelUrl, resolveModel, screenshotName } from '../app/public/js/ui/modelLinks.js';
import { initSearch } from '../app/public/js/ui/search.js';

const dataset = {
  value: 'doi:10.34810/data2580',
  identifier: 'data2580',
  label: 'Aegypius monachus 397',
  taxonomyPath: { class: 'Aves' },
  models: [{
    key: '361233', displayName: 'UBERON0000981_femur',
    optionLabel: 'femur (UBERON:0000981)', uberonCode: '0000981',
  }],
};

test('shared URLs retain the viewer path and resolve only known dataset/model pairs', () => {
  const target = resolveModel([dataset], dataset.value, '361233');
  const url = new URL(modelUrl('https://example.org/viewer/?old=1#test', target));
  assert.equal(url.href, 'https://example.org/viewer/?dataset=data2580&model=361233');
  assert.deepEqual(resolveModel([dataset], url.searchParams.get('dataset'), url.searchParams.get('model')), target);
  assert.equal(resolveModel([dataset], 'other', '361233'), null);
  assert.equal(resolveModel([dataset], 'data2580', 'other'), null);
});

test('capture names retain specimen numbers, anatomical names and comparison order', () => {
  const first = resolveModel([dataset], dataset.identifier, '361233');
  const second = { dataset: { label: 'Anas / 395' }, model: { displayName: 'left humerus' } };
  const time = new Date('2026-01-02T03:04:05Z');
  assert.equal(screenshotName([first, second], time),
    'COR-IPHES_Aegypius-monachus-397_femur_Anas-395_left-humerus_2026-01-02T03-04-05-000Z.png');
});

test('search returns all matches, supports taxonomy and synonyms and limits fuzzy noise', () => {
  const search = initSearch({ windowRef: {} });
  const datasets = Array.from({ length: 26 }, (_, i) => ({
    ...dataset, value: 'doi:test/' + i, label: 'Aegypius monachus ' + (300 + i),
  }));
  datasets.push({ ...dataset, label: 'Equus ferus 374', models: [] });
  search.buildSearchIndex({ datasets, uberonTerms: { '0000981': { synonyms: ['thigh bone'] } } });
  assert.equal(search.performSearch('fémur').elements.length, 26);
  assert.equal(search.performSearch('femur').specimens.length, 0);
  assert.equal(search.performSearch('aves thigh bone 315').elements.length, 1);
  assert.equal(search.performSearch('femurr').elements.length, 26);
  assert.equal(search.performSearch('999').elements.length, 0);
});
