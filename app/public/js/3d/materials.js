// Utility helpers for parsing material definitions and managing texture state.
import * as THREE from 'three';

export function readCssColorVariable(variableName, fallback) {
  if (typeof window === 'undefined' || !window.getComputedStyle) {
    return fallback;
  }
  try {
    const styles = window.getComputedStyle(document.documentElement);
    if (!styles) {
      return fallback;
    }
    const value = styles.getPropertyValue(variableName);
    if (!value) {
      return fallback;
    }
    const trimmed = value.trim();
    return trimmed || fallback;
  } catch (error) {
    return fallback;
  }
}

export function extractMtllibReferences(objText) {
  return Array.from(objText.matchAll(/^[ \t]*mtllib\s+(.+?)\s*$/gim))
    .map((match) => match[1].trim())
    .filter(Boolean);
}

export function parseMapSpec(raw) {
  const result = {
    path: null,
    scale: [1, 1],
    offset: [0, 0],
    clamp: false,
  };

  if (!raw) return result;

  const tokens = raw.trim().split(/\s+/);
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    const lower = token.toLowerCase();

    const readVector = (length) => {
      const values = [];
      for (let j = 1; j <= length && i + j < tokens.length; j += 1) {
        values.push(Number(tokens[i + j]));
      }
      i += length;
      return values;
    };

    if (lower === '-s' || lower === '-scale') {
      const vec = readVector(3);
      result.scale = [vec[0] ?? 1, vec[1] ?? vec[0] ?? 1];
    } else if (lower === '-o' || lower === '-offset' || lower === '-t') {
      const vec = readVector(3);
      result.offset = [vec[0] ?? 0, vec[1] ?? 0];
    } else if (lower === '-clamp') {
      const value = tokens[i + 1] ? tokens[i + 1].toLowerCase() : '';
      result.clamp = value === 'on' || value === '1';
      i += 1;
    } else if (lower.startsWith('-')) {
      const maybeNumber = tokens[i + 1];
      if (maybeNumber && /^-?\d*\.?\d+(e[-+]?\d+)?$/i.test(maybeNumber)) {
        i += 1;
      }
    } else {
      result.path = tokens.slice(i).join(' ');
      break;
    }

    i += 1;
  }

  if (!result.path && tokens.length) {
    result.path = tokens[tokens.length - 1];
  }

  return result;
}

export function parseMtl(content) {
  const materials = new Map();
  let current = null;

  content.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const parts = trimmed.split(/\s+/);
    const keyword = parts.shift();
    if (!keyword) return;
    const lower = keyword.toLowerCase();
    const value = parts.join(' ');

    switch (lower) {
      case 'newmtl': {
        const name = value.trim();
        if (!name) return;
        current = {
          name,
          kd: [1, 1, 1],
          mapKd: null,
          mapAo: null,
          mapRoughness: null,
          mapNormal: null,
        };
        materials.set(name, current);
        break;
      }
      case 'kd':
        if (current && parts.length >= 3) {
          current.kd = parts.slice(0, 3).map((n) => Number(n) || 1);
        }
        break;
      case 'map_kd':
        if (current) current.mapKd = parseMapSpec(value);
        break;
      case 'map_ao':
        if (current) current.mapAo = parseMapSpec(value);
        break;
      case 'map_roughness':
      case 'map_pr':
        if (current) current.mapRoughness = parseMapSpec(value);
        break;
      case 'map_tangentspacenormal':
      case 'map_normal':
      case 'map_bump':
      case 'bump':
      case 'norm':
        if (current) current.mapNormal = parseMapSpec(value);
        break;
      default:
        break;
    }
  });

  return materials;
}

export function applyMaterialTextures(material, texturesEnabled) {
  if (!material) return;
  const original = material.userData && material.userData.originalMaps;
  if (!original) return;

  if (texturesEnabled) {
    material.map = original.map || null;
    material.roughnessMap = original.roughnessMap || null;
    material.aoMap = original.aoMap || null;
    material.normalMap = original.normalMap || null;

    if (material.userData.baseColor) {
      material.color.set(0xffffff);
    }

    if (original.roughnessMap && material.userData.baseRoughness !== undefined) {
      material.roughness = material.userData.baseRoughness;
    }
  } else {
    material.map = null;
    material.roughnessMap = original.roughnessMap || null;
    material.aoMap = original.aoMap || null;
    material.normalMap = original.normalMap || null;

    if (material.userData.baseColor) {
      material.color.copy(material.userData.baseColor);
    } else {
      material.color.set(0xff9300);
    }

    if (material.userData.baseRoughness !== undefined) {
      material.roughness = material.userData.baseRoughness;
    }
  }

  material.needsUpdate = true;
}

export function ensureMaterialTextureState(material, texturesEnabled) {
  if (!material) return;
  material.userData = material.userData || {};
  if (!material.userData.originalMaps) {
    material.userData.originalMaps = {
      map: material.map || null,
      roughnessMap: material.roughnessMap || null,
      aoMap: material.aoMap || null,
      normalMap: material.normalMap || null,
    };
  }
  applyMaterialTextures(material, texturesEnabled);
}

export function applyTextureSpec(descriptor, texture, material) {
  if (!descriptor || !texture) return;

  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;

  if (texture.offset) {
    const [offsetX = 0, offsetY = 0] = descriptor.offset || [];
    if (Number.isFinite(offsetX) && Number.isFinite(offsetY)) {
      texture.offset.set(offsetX, offsetY);
    }
  }

  if (texture.repeat) {
    const [repeatX = 1, repeatY = 1] = descriptor.scale || [];
    if (Number.isFinite(repeatX) && Number.isFinite(repeatY)) {
      texture.repeat.set(repeatX, repeatY);
    }
  }

  if (descriptor.clamp) {
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
  }

  texture.needsUpdate = true;
  material.needsUpdate = true;
}

export function applyMaterialsMixin(viewerProto) {
  viewerProto.loadTexture = async function loadTexture(request, signal) {
    const cacheKey = JSON.stringify([request.cacheKey, request.colorSpace]);
    const cached = this.textureCache.get(cacheKey);
    if (cached) return cached;

    const response = await this.fetchImpl(request.url, { signal });
    if (!response.ok) throw new Error(`Texture request failed (${response.status})`);
    const blob = await response.blob();
    signal.throwIfAborted();

    const url = URL.createObjectURL(blob);
    try {
      const texture = await this.textureLoader.loadAsync(url);
      if (signal.aborted) {
        texture.dispose();
        signal.throwIfAborted();
      }
      texture.colorSpace = request.colorSpace;
      texture.anisotropy = 8;
      this.textureCache.set(cacheKey, texture);
      return texture;
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  viewerProto.applyTexturesToCurrentModel = function applyTexturesToCurrentModel() {
    for (const group of [this.currentModelGroup, this.comparisonModelB?.group]) {
      group?.traverse((child) => {
        if (!child.isMesh) return;
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((material) => ensureMaterialTextureState(material, this.texturesEnabled));
      });
    }
  };

  // Prepare material definitions and enumerate required textures for the current model.
  viewerProto.prepareMaterialDefinitions = function prepareMaterialDefinitions(materialDefs, source, materialLibrary) {
    const prepared = new Map();
    const texturesNeeded = new Map();
    if (!(materialDefs && materialDefs.size)) {
      return { materialDefs: prepared, texturesNeeded };
    }

    materialDefs.forEach((def, name) => {
      const descriptor = {};
      const maps = [
        ['diffuse', def.mapKd],
        ['normal', def.mapNormal],
        ['roughness', def.mapRoughness],
        ['ao', def.mapAo],
      ];

      maps.forEach(([kind, spec]) => {
        if (!spec || !spec.path) return;
        if (typeof source?.resolveTexturePath !== 'function') return;
        const resolved = source.resolveTexturePath(spec.path, {
          textureBaseDir: materialLibrary?.textureBaseDir,
        });
        if (!resolved) return;
        const cacheKey = resolved.cacheKey;
        descriptor[kind] = {
          cacheKey,
          scale: spec.scale,
          offset: spec.offset,
          clamp: spec.clamp,
        };
        if (!texturesNeeded.has(cacheKey)) {
          texturesNeeded.set(cacheKey, {
            cacheKey,
            url: resolved.url,
            kind,
            colorSpace:
              kind === 'diffuse' ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace,
          });
        }
      });

      prepared.set(name, { ...def, descriptor });
    });

    return { materialDefs: prepared, texturesNeeded };
  };

  viewerProto.applyPreviewMaterials = function applyPreviewMaterials(object) {
    const materials = new Map();
    const originalMaterials = new Set();

    const previewMaterial = (original) => {
      if (original) originalMaterials.add(original);
      const name = original?.name || '';
      if (!materials.has(name)) {
        const baseColor = new THREE.Color(0xff9300);
        const material = new THREE.MeshStandardMaterial({
          name,
          color: baseColor,
          roughness: 1,
          wireframe: this.wireframeEnabled,
        });
        material.userData.baseColor = baseColor;
        material.userData.baseRoughness = 1;
        ensureMaterialTextureState(material, this.texturesEnabled);
        materials.set(name, material);
      }
      return materials.get(name);
    };

    object.traverse((child) => {
      const original = child.material;
      if (!child.isMesh) return;
      child.material = Array.isArray(original) ? original.map(previewMaterial) : previewMaterial(original);

      if (child.geometry?.attributes.uv && !child.geometry.attributes.uv2) {
        child.geometry.setAttribute('uv2', child.geometry.attributes.uv);
      }

      child.castShadow = true;
      child.receiveShadow = true;
    });

    originalMaterials.forEach((material) => material.dispose());
    return materials;
  };

  viewerProto.applyModelTexture = function applyModelTexture(materials, definitions, cacheKey, texture) {
    const mapKinds = {
      diffuse: 'map',
      roughness: 'roughnessMap',
      ao: 'aoMap',
      normal: 'normalMap',
    };

    for (const [name, { descriptor }] of definitions) {
      const material = materials.get(name);
      let changed = false;
      for (const [kind, info] of Object.entries(descriptor)) {
        if (info.cacheKey !== cacheKey) continue;

        const map = texture.clone();
        applyTextureSpec(info, map, material);
        material.userData.originalMaps[mapKinds[kind]] = map;
        changed = true;
      }
      if (changed) applyMaterialTextures(material, this.texturesEnabled);
    }
  };
}
