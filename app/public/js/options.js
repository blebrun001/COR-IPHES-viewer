/**
 * Handles the “Options” dialog interactions (open/close).
 */
const optionsButton = document.getElementById('optionsButton');
const optionsDialog = document.getElementById('optionsDialog');
const closeOptions = document.getElementById('closeOptions');

const canUseDialog = optionsDialog && typeof optionsDialog.showModal === 'function';

if (optionsButton && canUseDialog) {
  optionsButton.addEventListener('click', () => {
    if (!optionsDialog.open) {
      optionsDialog.showModal();
    }
  });
}

if (closeOptions && optionsDialog) {
  closeOptions.addEventListener('click', () => {
    optionsDialog.close();
  });
}

if (optionsDialog) {
  optionsDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    optionsDialog.close();
  });
}

const THEME_STORAGE_KEY = 'viewer.theme';
const DEFAULT_THEME = 'cyberpunk';
const themes = [
  'light', 'dark', 'cupcake', 'bumblebee', 'emerald', 'corporate', 'synthwave',
  'retro', 'cyberpunk', 'valentine', 'halloween', 'garden', 'forest', 'aqua',
  'lofi', 'pastel', 'fantasy', 'wireframe', 'black', 'luxury', 'dracula',
  'cmyk', 'autumn', 'business', 'acid', 'lemonade', 'night', 'coffee',
  'winter', 'dim', 'nord', 'sunset', 'caramellatte', 'abyss', 'silk',
];
const themeSelect = document.getElementById('themeSelect');
const header = document.querySelector('.top-bar');
const headerLogo = header?.querySelector('.top-bar__logo');
const whiteLogoSrc = headerLogo?.getAttribute('src');

function updateHeaderLogo() {
  if (!headerLogo) return;

  // Sample the rendered CSS color in sRGB, including colors declared in OKLCH.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.fillStyle = getComputedStyle(header).backgroundColor;
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue] = Array.from(context.getImageData(0, 0, 1, 1).data, (channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  const whiteContrast = 1.05 / (luminance + 0.05);
  const logoSrc = whiteContrast < 4.5 ? headerLogo.dataset.darkSrc : whiteLogoSrc;
  if (headerLogo.getAttribute('src') !== logoSrc) headerLogo.src = logoSrc;
}

function applyTheme(value) {
  const theme = themes.includes(value) ? value : DEFAULT_THEME;
  document.documentElement.dataset.theme = theme;
  updateHeaderLogo();
  if (themeSelect) themeSelect.value = theme;
  window.dispatchEvent(new CustomEvent('themechange', { detail: { theme } }));
}

if (themeSelect) {
  themes.forEach((theme) => {
    const option = document.createElement('option');
    option.value = theme;
    option.textContent = theme.charAt(0).toUpperCase() + theme.slice(1);
    themeSelect.appendChild(option);
  });
  themeSelect.addEventListener('change', () => {
    applyTheme(themeSelect.value);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeSelect.value);
    } catch (error) {
      /* The theme still applies when storage is unavailable. */
    }
  });
}

let storedTheme = null;
try {
  storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
} catch (error) {
  /* Use the default theme when storage is unavailable. */
}
applyTheme(storedTheme);

const getViewerApi = () => (typeof window !== 'undefined' ? window.viewerApi : null);

const screenshotBgToggle = document.getElementById('screenshot-bg-toggle');
if (screenshotBgToggle) {
  const viewerApi = getViewerApi();
  if (viewerApi && typeof viewerApi.isScreenshotBackgroundTransparent === 'function') {
    screenshotBgToggle.checked = !viewerApi.isScreenshotBackgroundTransparent();
  } else {
    screenshotBgToggle.disabled = true;
  }
  screenshotBgToggle.addEventListener('change', (event) => {
    const api = getViewerApi();
    if (api && typeof api.setScreenshotBackgroundTransparent === 'function') {
      api.setScreenshotBackgroundTransparent(!event.target.checked);
    } else {
      event.target.checked = true;
    }
  });
}

const anaglyphRangeInput = document.getElementById('anaglyphEyeSeparation');
const anaglyphRangeValue = document.getElementById('anaglyphEyeSeparationValue');
const ANAGLYPH_STORAGE_KEY = 'viewer.anaglyphEyeSeparation';

const formatEyeSeparation = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return '–';
  }
  return parsed.toFixed(3);
};

const syncAnaglyphUI = (value) => {
  if (!anaglyphRangeInput || !anaglyphRangeValue) {
    return;
  }
  anaglyphRangeInput.value = String(value);
  anaglyphRangeValue.textContent = formatEyeSeparation(value);
};

const applyStoredAnaglyphSeparation = () => {
  const viewerApi = getViewerApi();
  if (!viewerApi || typeof viewerApi.setAnaglyphEyeSeparation !== 'function') {
    if (anaglyphRangeInput) {
      anaglyphRangeInput.disabled = true;
    }
    if (anaglyphRangeValue) {
      anaglyphRangeValue.textContent = '–';
    }
    return;
  }

  const limits =
    typeof viewerApi.getAnaglyphEyeSeparationRange === 'function'
      ? viewerApi.getAnaglyphEyeSeparationRange()
      : { min: 0.01, max: 0.2 };

  if (anaglyphRangeInput) {
    anaglyphRangeInput.min = String(limits.min);
    anaglyphRangeInput.max = String(limits.max);
  }

  let initial = typeof viewerApi.getAnaglyphEyeSeparation === 'function'
    ? viewerApi.getAnaglyphEyeSeparation()
    : limits.min;
  try {
    const stored = window.localStorage.getItem(ANAGLYPH_STORAGE_KEY);
    if (stored !== null) {
      const parsed = Number(stored);
      if (Number.isFinite(parsed)) {
        initial = viewerApi.setAnaglyphEyeSeparation(parsed);
      }
    }
  } catch (error) {
    /* Ignore storage access issues */
  }

  syncAnaglyphUI(initial);

  if (anaglyphRangeInput) {
    anaglyphRangeInput.disabled = false;
    anaglyphRangeInput.addEventListener('input', (event) => {
      const nextValue = Number(event.target.value);
      const applied = viewerApi.setAnaglyphEyeSeparation(nextValue);
      syncAnaglyphUI(applied);
      try {
        window.localStorage.setItem(ANAGLYPH_STORAGE_KEY, String(applied));
      } catch (error) {
        /* Ignore storage access issues */
      }
    });
  }
};

applyStoredAnaglyphSeparation();

window.addEventListener('storage', (event) => {
  if (event.key === THEME_STORAGE_KEY) {
    applyTheme(event.newValue);
  }
  if (event.key === ANAGLYPH_STORAGE_KEY) {
    const viewerApi = getViewerApi();
    if (viewerApi && typeof viewerApi.setAnaglyphEyeSeparation === 'function') {
      const parsed = Number(event.newValue);
      if (Number.isFinite(parsed)) {
        const applied = viewerApi.setAnaglyphEyeSeparation(parsed);
        syncAnaglyphUI(applied);
      }
    }
  }
});
