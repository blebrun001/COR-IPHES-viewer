import test from 'node:test';
import assert from 'node:assert/strict';
import { initSearch } from '../app/public/js/ui/search.js';
import { selectTaxonomyState } from '../app/public/js/state/selectors.js';

class Element {
  constructor() { this.children = []; this.dataset = {}; this.value = ''; this.listeners = {}; }
  set innerHTML(value) { this.html = value; this.children = []; }
  get innerHTML() { return this.html || ''; }
  appendChild(child) { this.children.push(child); }
  setAttribute() {}
  addEventListener(type, handler) { this.listeners[type] = handler; }
}

test('specimen navigation respects explicit filters and clearing them keeps the selection', async () => {
  const datasets = [
    { value: 'bird', label: 'Bird', taxonomyPath: { class: 'Aves', order: 'Accipitriformes' } },
    { value: 'mammal', label: 'Mammal', taxonomyPath: { class: 'Mammalia', order: 'Carnivora' } },
  ];
  const levels = new Element();
  const specimen = new Element();
  const count = new Element();
  const documentRef = { createElement: () => new Element(), getElementById: () => count };
  const search = initSearch({
    windowRef: {}, documentRef, taxonomyLevelsContainer: levels, datasetSelect: specimen,
    getAllDatasets: () => datasets, escapeHtml: (value) => value, selectDataset: async () => true,
  });
  search.initializeTaxonomySelectors(datasets);
  assert.equal(count.textContent, '(2)');
  assert.equal(selectTaxonomyState().get('class'), null);
  const classSelect = levels.children[0].children[1];
  classSelect.value = 'aves';
  search.handleTaxonomyLevelChange({ target: classSelect });
  assert.equal(count.textContent, '(1)');
  assert.equal(selectTaxonomyState().get('order'), null);
  specimen.value = 'bird';
  await search.selectResult({ type: 'specimen', id: 'mammal' });
  assert.equal(specimen.value, 'mammal');
  assert.equal(selectTaxonomyState().get('class'), 'aves');
  assert.equal(count.textContent, '(2)');
  levels.children.at(-1).listeners.click();
  assert.equal(selectTaxonomyState().get('class'), null);
  assert.equal(count.textContent, '(2)');
  assert.equal(specimen.value, 'mammal');
});
