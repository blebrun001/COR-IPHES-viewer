/**
 * Extracts an UBERON code from free-form text.
 *
 * @param {string} text - Raw text to inspect.
 * @returns {string|null} Zero-padded UBERON code.
 */
export function extractUberonCode(text) {
  if (!text) return null;
  const normalized = String(text).trim();
  if (!normalized) return null;

  const explicit = normalized.match(/uberon[:_ -]?\s*([0-9]+)/i);
  if (explicit) {
    const digits = explicit[1].replace(/\D/g, '');
    if (digits) {
      return digits.padStart(7, '0');
    }
  }

  const leading = normalized.match(/^([0-9]{5,})\b/);
  if (leading) {
    const digits = leading[1].replace(/\D/g, '');
    if (digits) {
      return digits.padStart(7, '0');
    }
  }

  const embedded = normalized.match(/(?:^|[_\s-])([0-9]{5,})(?=[_\s-]|$)/);
  if (embedded) {
    const digits = embedded[1].replace(/\D/g, '');
    if (digits) {
      return digits.padStart(7, '0');
    }
  }

  const trailing = normalized.match(/\b([0-9]{5,})$/);
  if (trailing) {
    const digits = trailing[1].replace(/\D/g, '');
    if (digits) {
      return digits.padStart(7, '0');
    }
  }

  const bracketed = normalized.match(/\(([0-9]{5,})\)/);
  if (bracketed) {
    const digits = bracketed[1].replace(/\D/g, '');
    if (digits) {
      return digits.padStart(7, '0');
    }
  }

  return null;
}

/**
 * Tries to derive an UBERON ontology URL from a model's metadata.
 *
 * @param {object|null} modelInfo - Model descriptor.
 * @returns {string|null} UBERON URL when found.
 */
export function deriveUberonUrlFromModel(modelInfo) {
  if (!modelInfo) {
    return null;
  }

  if (/^\d{7}$/.test(modelInfo.uberonCode)) {
    return `https://purl.obolibrary.org/obo/UBERON_${modelInfo.uberonCode}`;
  }

  const collectCandidates = (value) => {
    if (!value || typeof value !== 'string') return [];
    const trimmed = value.trim();
    if (!trimmed) return [];
    const segments = trimmed.split(/[\\/]/).map((segment) => segment.trim()).filter(Boolean);
    return [trimmed, ...segments];
  };

  const propertyNames = [
    'objDirectory',
    'directory',
    'displayName',
    'objEntryDirectory',
    'objEntryLabel',
    'mtlDirectory',
    'modelDirectory',
  ];

  const candidates = [];

  for (const name of propertyNames) {
    if (name in modelInfo) {
      candidates.push(...collectCandidates(modelInfo[name]));
    }
  }

  if (Array.isArray(modelInfo.additionalDirectories)) {
    modelInfo.additionalDirectories.forEach((value) => {
      candidates.push(...collectCandidates(value));
    });
  }

  if (typeof modelInfo.getPreferredTextureDirectory === 'function') {
    candidates.push(...collectCandidates(modelInfo.getPreferredTextureDirectory()));
  }

  for (const candidate of candidates) {
    const code = extractUberonCode(candidate);
    if (code) {
      return `https://purl.obolibrary.org/obo/UBERON_${code}`;
    }
  }

  return null;
}

/**
 * Resolves the UBERON code associated with a model, when available.
 *
 * @param {object|null} modelInfo - Model descriptor.
 * @returns {string|null} UBERON code.
 */
export function resolveUberonCodeFromModel(modelInfo) {
  const url = deriveUberonUrlFromModel(modelInfo);
  if (!url) {
    return null;
  }
  const match = url.match(/UBERON_(\d+)/i);
  return match ? match[1] : null;
}

/**
 * Builds the option label for a model, appending UBERON code if detected.
 *
 * @param {object|null} modelInfo - Model descriptor.
 * @returns {string} Human readable label.
 */
export function formatModelOptionLabel(modelInfo) {
  const baseLabel = modelInfo?.displayName || '';
  if (!baseLabel) {
    return baseLabel;
  }

  const code = resolveUberonCodeFromModel(modelInfo);
  if (!code) {
    return baseLabel;
  }

  const escapedCode = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const variants = [
    `uberon[:_\\-\\s]*${escapedCode}`,
    `UBERON[_\\-\\s]*${escapedCode}`,
    `\\b${escapedCode}\\b`,
  ];

  let cleaned = baseLabel;
  variants.forEach((fragment) => {
    cleaned = cleaned.replace(
      new RegExp(`\\s*[\\(\\[\\-_]*\\s*${fragment}\\s*[\\)\\]\\-_]*\\s*`, 'ig'),
      ' ',
    );
  });

  cleaned = cleaned.replace(/[_]+/g, ' ');
  cleaned = cleaned.replace(/\s{2,}/g, ' ').trim();
  if (!cleaned) {
    cleaned = baseLabel;
  }

  return `${cleaned} (UBERON:${code})`;
}
