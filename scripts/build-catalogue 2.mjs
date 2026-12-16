#!/usr/bin/env node
import { open, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { resolve, dirname, basename, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  buildModelIndex,
  extractTitle,
  extractSpecimenSummary,
  extractTaxonomyPath,
} from '../app/public/js/data/dataverseClient.js';
import {
  formatModelOptionLabel,
  resolveUberonCodeFromModel,
} from '../app/public/js/data/modelLabels.js';
import { UberonSynonymsClient } from '../app/public/js/data/uberonSynonymsClient.js';
import { validateCatalogue } from '../app/public/js/data/catalogue.js';

const API = process.env.CATALOGUE_API_ROOT || 'https://dataverse.csuc.cat/api';
const OLS =
  process.env.CATALOGUE_OLS_ROOT || 'https://www.ebi.ac.uk/ols4/api/ontologies/uberon/terms';
const timeout = Number(process.env.CATALOGUE_TIMEOUT_MS || 20000);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function fetchJson(url) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(timeout) });
      if (!response.ok) {
        const error = new Error(`HTTP ${response.status}: ${url}`);
        error.transient = response.status === 429 || response.status >= 500;
        throw error;
      }
      return await response.json();
    } catch (error) {
      if (attempt >= 2 || error instanceof SyntaxError || error.transient === false) throw error;
      await sleep(250 * 2 ** attempt);
    }
  }
}
async function mapLimit(values, limit, fn) {
  const result = Array(values.length);
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, values.length) }, async () => {
      while (cursor < values.length) {
        const i = cursor++;
        result[i] = await fn(values[i]);
      }
    }),
  );
  return result;
}
export async function buildCatalogue(previous = null) {
  const listing = await fetchJson(`${API}/dataverses/cor-iphes/contents`);
  if (listing?.status && listing.status !== 'OK')
    throw new Error('Collection API reported an error');
  if (!Array.isArray(listing?.data)) throw new Error('Malformed collection inventory');
  const items = listing.data.filter((x) => x.type === 'dataset');
  if (!items.length) throw new Error('Empty dataset inventory; refusing publication');
  const seen = new Set();
  const datasets = (
    await mapLimit(items, 4, async (item) => {
      if (!item.protocol || !item.authority || !item.identifier)
        throw new Error('Missing dataset identifier');
      const value = `${item.protocol}:${item.authority}/${item.identifier}`;
      if (seen.has(value)) throw new Error(`Duplicate DOI: ${value}`);
      seen.add(value);
      const detail = await fetchJson(
        `${API}/datasets/:persistentId/?persistentId=${encodeURIComponent(value)}`,
      );
      if (detail?.status && detail.status !== 'OK')
        throw new Error(`Dataset API reported an error for ${value}`);
      if (
        !detail?.data?.latestVersion &&
        Number.isSafeInteger(item.id) &&
        detail?.data?.id === item.id
      ) {
        const versions = await fetchJson(`${API}/datasets/${item.id}/versions`);
        if (
          versions?.status === 'OK' &&
          Array.isArray(versions.data) &&
          versions.data.length === 0
        ) {
          console.info(`No publicly accessible version for ${value}`);
          return null;
        }
      }
      const files = detail?.data?.latestVersion?.files;
      if (!Array.isArray(files)) throw new Error(`Missing files for ${value}`);
      const models = buildModelIndex(files).models.map((model) => ({
        key: model.key,
        displayName: model.displayName,
        optionLabel: formatModelOptionLabel(model),
        uberonCode: resolveUberonCodeFromModel(model),
      }));
      if (!models.length) return null;
      return {
        value,
        identifier: item.identifier,
        label: extractTitle(detail) || item.identifier,
        taxonomyPath: extractTaxonomyPath(detail),
        specimenSummary: extractSpecimenSummary(detail),
        models,
      };
    })
  ).filter(Boolean);
  if (!datasets.length) throw new Error('No datasets with models; refusing publication');
  datasets.sort((a, b) => a.label.localeCompare(b.label, 'en', { sensitivity: 'base' }));
  const codes = [
    ...new Set(datasets.flatMap((d) => d.models.map((m) => m.uberonCode).filter(Boolean))),
  ];
  const client = new UberonSynonymsClient({ apiRoot: OLS });
  const terms = await mapLimit(codes, 4, async (code) => {
    try {
      const payload = await fetchJson(`${OLS}?obo_id=UBERON:${code}`);
      if (
        !payload ||
        typeof payload !== 'object' ||
        (!Array.isArray(payload?._embedded?.terms) && payload.page?.totalElements !== 0)
      )
        throw new Error(`Malformed OLS response for ${code}`);
      const term = client.parseSynonymPayload(payload, code);
      return [code, { label: term?.label || null, synonyms: term?.synonyms || [] }];
    } catch (error) {
      if (previous?.uberonTerms?.[code]) {
        console.warn(`Using previous UBERON ${code}: ${error.message}`);
        return [code, previous.uberonTerms[code]];
      }
      throw error;
    }
  });
  const catalogue = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    datasets,
    uberonTerms: Object.fromEntries(terms),
  };
  validateCatalogue(catalogue);
  return { catalogue, examined: items.length };
}
async function main() {
  const destination = process.argv[2];
  if (!destination)
    throw new Error('Usage: node scripts/build-catalogue.mjs /absolute/path/catalogue.json');
  const target = resolve(destination),
    lockPath = `${target}.lock`,
    tmp = join(dirname(target), `.${basename(target)}.${randomUUID()}.tmp`);
  let lock;
  const started = Date.now();
  try {
    lock = await open(lockPath, 'wx');
    await lock.writeFile(`${process.pid}\n`);
    let previous = null;
    try {
      previous = validateCatalogue(JSON.parse(await readFile(target, 'utf8')));
    } catch (error) {
      if (error.code && error.code !== 'ENOENT') throw error;
      if (!error.code)
        console.warn(`Rebuilding without invalid previous catalogue: ${error.message}`);
    }
    const { catalogue, examined } = await buildCatalogue(previous);
    await writeFile(tmp, `${JSON.stringify(catalogue)}\n`, { flag: 'wx' });
    validateCatalogue(JSON.parse(await readFile(tmp, 'utf8')));
    await rename(tmp, target);
    console.log(
      JSON.stringify({
        date: new Date().toISOString(),
        durationMs: Date.now() - started,
        examined,
        retained: catalogue.datasets.length,
        models: catalogue.datasets.reduce((n, d) => n + d.models.length, 0),
        exitCode: 0,
      }),
    );
  } finally {
    await unlink(tmp).catch(() => {});
    if (lock) {
      await lock.close();
      await unlink(lockPath);
    }
  }
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url)))
  main().catch((error) => {
    console.error(
      JSON.stringify({ date: new Date().toISOString(), error: error.message, exitCode: 1 }),
    );
    process.exitCode = 1;
  });
