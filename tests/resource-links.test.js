import test from 'node:test';
import assert from 'node:assert/strict';
import { initMetadata } from '../app/public/js/ui/metadata.js';
import { deriveUberonUrlFromModel } from '../app/public/js/data/modelLabels.js';

test('specimen links use direct records, labelled searches, and clear on deselection', () => {
  const link = () => ({ setAttribute(key, value) { this[key] = value; } });
  const gbifLink = link(), coraLink = link(), uberonLink = link();
  const { updateExternalLinks } = initMetadata({
    gbifLink, coraLink, uberonLink, deriveUberonUrlFromModel, translate: key => key,
  });
  const fields = [
    { typeName: 'dwcScientificName', value: 'Canis lupus' },
    { typeName: 'dwcTaxonID', value: 'https://www.gbif.org/species/5219173' },
  ];
  const detail = { data: {
    persistentUrl: 'https://doi.org/10.34810/DATA2120',
    latestVersion: { metadataBlocks: { darwincore: { fields } } },
  } };
  updateExternalLinks(detail, { displayName: 'cranium' });
  assert.equal(gbifLink.href, fields[1].value);
  assert.equal(coraLink.href, detail.data.persistentUrl);
  assert.equal(uberonLink.href, 'https://www.ebi.ac.uk/ols4/search?q=cranium&ontology=uberon');
  assert.equal(uberonLink['aria-label'], 'sidebar.tooltips.uberonSearch');
  fields.pop();
  updateExternalLinks(detail, { uberonCode: '0003128' });
  assert.equal(uberonLink.href, 'https://purl.obolibrary.org/obo/UBERON_0003128');
  assert.equal(gbifLink.href, 'https://www.gbif.org/species/search?q=Canis%20lupus');
  updateExternalLinks(detail);
  assert.ok(uberonLink.hidden && !gbifLink.hidden && !coraLink.hidden);
  updateExternalLinks(null);
  assert.ok(uberonLink.hidden && gbifLink.hidden && coraLink.hidden);
});
