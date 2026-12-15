export function resolveModel(datasets, datasetId, modelKey) {
  const dataset = datasets.find(d => d.value === datasetId || d.identifier === datasetId);
  const model = dataset?.models.find(m => m.key === modelKey);
  return model ? { dataset, model } : null;
}

export function modelUrl(href, { dataset, model }) {
  const url = new URL(href);
  url.hash = '';
  url.search = new URLSearchParams({ dataset: dataset.identifier, model: model.key });
  return url.href;
}

function filenamePart(value) {
  return value.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 48).replace(/^-|-$/g, '');
}

export function screenshotName(models, date = new Date()) {
  const names = models.filter(Boolean).map(({ dataset, model }) => {
    const bone = model.displayName.replace(/^UBERON[:_ ]?\d+[_ -]*/i, '');
    return [filenamePart(dataset.label) || dataset.identifier, filenamePart(bone) || model.key].join('_');
  });
  const timestamp = date.toISOString().replace(/[:.]/g, '-');
  return ['COR-IPHES', ...names, timestamp].join('_') + '.png';
}
