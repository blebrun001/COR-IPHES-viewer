const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const hasText = (value) => typeof value === 'string' && value.trim().length > 0;
const isCode = (value) => typeof value === 'string' && /^\d{7,}$/.test(value);
const isTextList = (value) => Array.isArray(value) && value.every(hasText);

function validSummary(summary) {
  return (
    summary === null ||
    (isRecord(summary) &&
      Object.entries(summary).every(([key, value]) =>
        key === 'otherCatalogNumbers' ? isTextList(value) : hasText(value),
      ))
  );
}

/** Validate the whole snapshot before it replaces the currently searchable catalogue. */
export function validateCatalogue(catalogue) {
  if (catalogue?.schemaVersion !== 1) throw new Error('Unsupported catalogue schema version');
  if (
    !hasText(catalogue.generatedAt) ||
    !Number.isFinite(Date.parse(catalogue.generatedAt)) ||
    !Array.isArray(catalogue.datasets) ||
    !catalogue.datasets.length ||
    !isRecord(catalogue.uberonTerms)
  ) {
    throw new Error('Invalid catalogue header');
  }
  for (const [code, term] of Object.entries(catalogue.uberonTerms)) {
    if (
      !isCode(code) ||
      !isRecord(term) ||
      !(term.label === null || hasText(term.label)) ||
      !isTextList(term.synonyms)
    )
      throw new Error('Invalid UBERON term');
  }
  const dois = new Set();
  for (const dataset of catalogue.datasets) {
    if (
      !dataset ||
      !hasText(dataset.value) ||
      dois.has(dataset.value) ||
      !hasText(dataset.identifier) ||
      !hasText(dataset.label) ||
      !Array.isArray(dataset.models) ||
      !dataset.models.length ||
      !validSummary(dataset.specimenSummary) ||
      !(
        dataset.taxonomyPath === null ||
        (isRecord(dataset.taxonomyPath) &&
          Object.values(dataset.taxonomyPath).every((v) => v === null || hasText(v)))
      )
    ) {
      throw new Error('Invalid catalogue dataset');
    }
    dois.add(dataset.value);
    const keys = new Set();
    for (const model of dataset.models) {
      if (
        !model ||
        !hasText(model.key) ||
        keys.has(model.key) ||
        !hasText(model.displayName) ||
        !hasText(model.optionLabel) ||
        !(
          model.uberonCode === null ||
          (isCode(model.uberonCode) && Object.hasOwn(catalogue.uberonTerms, model.uberonCode))
        )
      ) {
        throw new Error(`Invalid model in dataset ${dataset.value}`);
      }
      keys.add(model.key);
    }
  }
  return catalogue;
}

export async function readCatalogue(fetchImpl = fetch) {
  const url = new URL('../../data/catalogue.json', import.meta.url);
  const response = await fetchImpl(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Catalogue request failed (${response.status})`);
  return validateCatalogue(await response.json());
}
