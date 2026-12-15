// Provides comparison mode behaviors, enabling dual-model visualization within the viewer.
import * as THREE from 'three';

export function applyComparisonMixin(viewerProto) {
  // Track comparison state and prepare default metadata structures.
  viewerProto.setupComparison = function setupComparison() {
    this.comparisonMode = false;
    this.comparisonLoad = null;
    this.comparisonModelA = null; // {group, metadata}
    this.comparisonModelB = null; // {group, metadata}
    this.modelLabels = [];
    this.modelLabelsEnabled = false;
    this.labelOverlay = null;
    this.normalizeComparisonScale = false;
    this._comparisonOriginalScales = { A: null, B: null };
  };

  // Comparison mode toggle helpers (getters and setters).
  viewerProto.isComparisonModeEnabled = function isComparisonModeEnabled() {
    return this.comparisonMode;
  };

  viewerProto.setComparisonModeEnabled = function setComparisonModeEnabled(enabled) {
    const next = Boolean(enabled);
    console.log('setComparisonModeEnabled called:', {
      enabled: next,
      currentMode: this.comparisonMode,
      hasCurrentModelGroup: !!this.currentModelGroup,
      currentModelMetadata: this.currentModelMetadata,
    });

    if (this.comparisonMode === next) {
      return this.comparisonMode;
    }
    this.comparisonMode = next;

    if (next) {
      if (this.currentModelGroup) {
        this.comparisonModelA = {
          group: this.currentModelGroup,
          metadata: { ...this.currentModelMetadata },
        };
        if (this.comparisonModelA.group) {
          const originalScale = this.comparisonModelA.group.scale.clone();
          this.comparisonModelA.originalScale = originalScale;
          this._comparisonOriginalScales.A = originalScale.clone();
        } else {
          this._comparisonOriginalScales.A = null;
        }
        console.log('Model A stored:', this.comparisonModelA);
      } else {
        console.warn('No currentModelGroup to store as model A!');
        this._comparisonOriginalScales.A = null;
      }
      this.setModelLabelsEnabled(true);
    } else {
      console.log('Exiting comparison mode - cleaning up comparison models');
      this.primaryLoad?.abort();
      this.primaryLoad = null;

      this.clearComparisonModelB();

      this.clearModelLabels();
      this.setModelLabelsEnabled(false);

      if (this.comparisonModelA && this.comparisonModelA.group) {
        console.log('Removing comparisonModelA from scene');
        this.scene.remove(this.comparisonModelA.group);
        if (this.comparisonModelA.group !== this.currentModelGroup) {
          this.disposeGroup(this.comparisonModelA.group);
        }
        this.comparisonModelA = null;
      }
      if (this.normalizeComparisonScale) {
        this.setNormalizeComparisonScale(false);
      } else {
        this.emit('normalizationscale', { enabled: false });
      }
      this.normalizeComparisonScale = false;
      this._comparisonOriginalScales.A = null;
      this._comparisonOriginalScales.B = null;

      if (this.currentModelGroup) {
        console.log('Removing currentModelGroup from scene');
        this.scene.remove(this.currentModelGroup);
        this.disposeGroup(this.currentModelGroup);
        this.currentModelGroup = null;
      }

      this.currentModelMetadata = null;
      this.viewState = null;

      console.log('Comparison mode cleanup completed - ready for model reload');
    }
    this.updateScaleReference();

    this.emit('comparisonmode', { enabled: this.comparisonMode });
    return this.comparisonMode;
  };

  // Manage lifecycle for the secondary comparison model.
  viewerProto.hasComparisonModelB = function hasComparisonModelB() {
    return !!(this.comparisonModelB && this.comparisonModelB.group);
  };

  viewerProto.clearComparisonModelB = function clearComparisonModelB() {
    this.comparisonLoad?.abort();
    this.comparisonLoad = null;
    if (this.comparisonModelB && this.comparisonModelB.group) {
      this.scene.remove(this.comparisonModelB.group);
      this.disposeGroup(this.comparisonModelB.group);
      this.comparisonModelB = null;
      this._comparisonOriginalScales.B = null;
      this.updateScaleReference();
      this.requestRender();
    }
  };

  viewerProto.loadComparisonModel = async function loadComparisonModel(source, metadata) {
    if (!this.comparisonMode) {
      throw new Error('Comparison mode must be enabled before loading a comparison model');
    }
    if (!source?.objUrl) {
      throw new Error('A model source with an objUrl is required');
    }

    this.clearComparisonModelB();
    const load = new AbortController();
    this.comparisonLoad = load;
    const { signal } = load;
    this.emit('comparisonloadstart', { source, metadata });

    try {
      const { model, materials, libraryReferences } = await this._loadModelGeometry(
        source, signal, (progress) => this.emit('comparisonloadprogress', progress)
      );
      if (signal.aborted) {
        this.disposeGroup(model);
        return;
      }

      const originalScaleB = model.scale.clone();
      this._layoutComparisonModels({ modelBOverride: model, originalScaleB });
      this.comparisonModelB = {
        group: model,
        metadata: { ...metadata },
        originalScale: originalScaleB.clone(),
      };
      this._comparisonOriginalScales.B = originalScaleB.clone();
      this.scene.add(model);
      this.updateScaleReference();

      try {
        this.createComparisonLabels();
        this.fitCameraToComparison();
      } catch (error) {
        console.warn('Failed to update comparison presentation', error);
      }

      this.emit('comparisonloadcomplete', { metadata });
      void this._loadModelTextures(source, libraryReferences, materials, signal);
    } catch (error) {
      if (signal.aborted) return;
      this.emit('comparisonloaderror', { error });
      throw error;
    }
  };

  // Camera framing helper ensures both models remain visible after adjustments.
  viewerProto.fitCameraToComparison = function fitCameraToComparison() {
    if (!this.comparisonModelA || !this.comparisonModelB) {
      return;
    }

    const combinedBox = new THREE.Box3();
    combinedBox.expandByObject(this.comparisonModelA.group);
    combinedBox.expandByObject(this.comparisonModelB.group);

    const center = combinedBox.getCenter(new THREE.Vector3());
    const size = combinedBox.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    const radius = maxDim * 0.6;

    this.viewState = { center, radius };
    this.applyViewState();
  };
}
