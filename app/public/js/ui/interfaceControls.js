import { initLoadingOverlay } from './loadingOverlay.js';

/**
 * Creates helpers for viewer toolbar, status banner and resize management.
 *
 * @param {object} deps
 * @param {object} deps.viewerApi - High-level façade around the viewer.
 * @param {(key: string, fallback?: string) => string} deps.translate
 * @param {Window} deps.windowRef
 * @param {HTMLElement} deps.viewerContainer
 * @param {HTMLElement} deps.viewerToolbar
 * @param {HTMLElement|null} deps.statusBanner
 * @param {HTMLElement|null} deps.loadingOverlay
 * @returns {{
 *   destroy: () => void,
 *   resizeViewer: () => void,
 *   renderStatus: () => void,
 *   setStatus: (key: string, type?: string) => void,
 *   setCustomStatus: (message: string, type?: string) => void,
 *   clearStatus: () => void,
 *   reapplyStatus: () => void,
 *   setProgressPercent: (percent: number) => void,
 *   resetProgressPercent: () => void,
 *   getLastStatus: () => { key: string|null, fallback?: string, message?: string, type: string }|null,
 * }}
 */
export function initInterfaceControls({
  viewerApi,
  translate,
  windowRef,
  viewerContainer,
  viewerToolbar,
  statusBanner,
  loadingOverlay,
}) {
  let lastStatus = null;
  let lastProgressPercent = null;
  let loadingOverlayManager = null;

  // Initialize loading overlay if element is provided
  if (loadingOverlay) {
    loadingOverlayManager = initLoadingOverlay({
      overlayElement: loadingOverlay,
      translate,
    });
  }

  // Only one tool group is open. Keep it available for repeated actions
  // until the user returns to the scene or dismisses it with Escape.
  const triggers = viewerToolbar.querySelectorAll('.tool-trigger');
  let activeTrigger = null;
  const showGroup = (next) => {
    activeTrigger = next;
    for (const trigger of triggers) {
      const expanded = trigger === next;
      trigger.setAttribute('aria-expanded', String(expanded));
      trigger.nextElementSibling.hidden = !expanded;
    }
  };
  const handleClick = (event) => {
    const trigger = event.target.closest('.tool-trigger');
    if (trigger) showGroup(trigger === activeTrigger ? null : trigger);
  };
  const closeOutside = (event) => {
    if (activeTrigger && !viewerToolbar.contains(event.target)) showGroup(null);
  };
  const handleEscape = (event) => {
    if (event.key === 'Escape' && activeTrigger) {
      activeTrigger.focus();
      showGroup(null);
    }
  };
  viewerToolbar.addEventListener('click', handleClick);
  windowRef.addEventListener('pointerdown', closeOutside);
  windowRef.addEventListener('focusin', closeOutside);
  windowRef.addEventListener('keydown', handleEscape);

  const renderStatus = () => {
    if (!statusBanner) return;
    if (!lastStatus) {
      statusBanner.className = 'viewer-status';
      statusBanner.textContent = '';
      return;
    }
    
    // Hide status banner when loading overlay is active
    if (lastStatus.type === 'loading' && loadingOverlayManager) {
      statusBanner.className = 'viewer-status';
      statusBanner.textContent = '';
      return;
    }
    
    const baseMessage = lastStatus.key
      ? translate(lastStatus.key, lastStatus.fallback)
      : lastStatus.message || '';
    const suffix = typeof lastProgressPercent === 'number'
      ? ` (${lastProgressPercent}%)`
      : '';
    statusBanner.className = `viewer-status ${lastStatus.type}`;
    statusBanner.textContent = `${baseMessage}${suffix}`;

  };

  const setStatus = (key, type = 'loading') => {
    lastProgressPercent = null;
    lastStatus = { key, fallback: key, message: null, type };
    renderStatus();
    
    // Show centered loading overlay for all loading states
    if (type === 'loading' && loadingOverlayManager) {
      loadingOverlayManager.show(0, key);
    } else if (type !== 'loading' && loadingOverlayManager) {
      loadingOverlayManager.hide();
    }
  };

  const setCustomStatus = (message, type = 'loading') => {
    lastProgressPercent = null;
    lastStatus = { key: null, message, type };
    renderStatus();
  };

  const clearStatus = () => {
    lastStatus = null;
    lastProgressPercent = null;
    renderStatus();
    
    // Hide loading overlay when status is cleared
    if (loadingOverlayManager) {
      loadingOverlayManager.hide();
    }
  };

  const reapplyStatus = () => {
    if (!lastStatus) return;
    renderStatus();
  };

  const setProgressPercent = (percent) => {
    lastProgressPercent = percent;
    renderStatus();
    
    // Update loading overlay progress
    if (loadingOverlayManager && lastStatus?.type === 'loading') {
      loadingOverlayManager.updateProgress(percent, lastStatus?.key);
    }
  };

  const resetProgressPercent = () => {
    lastProgressPercent = null;
  };

  if (!viewerApi) {
    throw new Error('initInterfaceControls requires a viewerApi instance');
  }

  const resizeViewer = () => {
    const { clientWidth, clientHeight } = viewerContainer;
    // The canvas spans the entire window. Centre the lens in the clear
    // area, reserving equal vertical space for the header and bottom tools.
    const bar = viewerContainer.parentElement.querySelector('.model-bar');
    const inset = bar.offsetLeft;
    viewerApi.resizeViewport?.(clientWidth, clientHeight, inset);
  };

  const destroy = () => {
    viewerToolbar.removeEventListener('click', handleClick);
    windowRef.removeEventListener('pointerdown', closeOutside);
    windowRef.removeEventListener('focusin', closeOutside);
    windowRef.removeEventListener('keydown', handleEscape);
  };

  const getLastStatus = () => lastStatus;

  return {
    destroy,
    resizeViewer,
    renderStatus,
    setStatus,
    setCustomStatus,
    clearStatus,
    reapplyStatus,
    setProgressPercent,
    resetProgressPercent,
    getLastStatus,
  };
}
