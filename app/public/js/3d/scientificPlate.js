import * as THREE from 'three';

// The camera's screen axes define the reference frame selected by the user.
export function plateViews(cameraQuaternion) {
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cameraQuaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cameraQuaternion);
  const front = new THREE.Vector3(0, 0, 1).applyQuaternion(cameraQuaternion);
  return [
    ['bottom', 1, 0, up.clone().negate(), front],
    ['right', 0, 1, right, up],
    ['front', 1, 1, front, up],
    ['left', 2, 1, right.clone().negate(), up],
    ['back', 3, 1, front.clone().negate(), up],
    ['top', 1, 2, up, front.clone().negate()],
  ];
}

export function niceScale(max) {
  if (!(max > 0) || !Number.isFinite(max)) return 0;
  const base = 10 ** Math.floor(Math.log10(max));
  return [5, 2, 1].map(n => n * base).find(n => n <= max) || base;
}

export async function renderScientificPlate(viewer, { orientation, model, width = 1200, unit = '', labels = {} }) {
  if (!model || viewer.currentModelGroup !== model || viewer.comparisonMode) throw new Error('Model changed');
  model.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(model, true);
  const center = box.getCenter(new THREE.Vector3());
  const span = box.getSize(new THREE.Vector3()).length() * 1.12;
  if (!(span > 0) || !Number.isFinite(span)) throw new Error('Invalid model dimensions');
  const canvas = document.createElement('canvas');
  canvas.width = width * 4; canvas.height = width * 3;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, width, false);
  renderer.outputColorSpace = viewer.renderer.outputColorSpace;
  renderer.toneMapping = viewer.renderer.toneMapping;
  renderer.toneMappingExposure = viewer.renderer.toneMappingExposure;
  renderer.setClearColor(0, 0);
  const scene = new THREE.Scene();
  const copy = model.clone(true);
  model.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale);
  scene.add(copy);
  for (const light of viewer.lights || []) scene.add(light.clone());
  const text = (value, x, y, size, align = 'left') => {
    ctx.font = `600 ${size}px sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = Math.max(2, size / 8); ctx.strokeStyle = 'white'; ctx.lineJoin = 'round';
    ctx.strokeText(value, x, y); ctx.fillStyle = '#171717'; ctx.fillText(value, x, y);
  };
  try {
    for (const [name, column, row, direction, up] of plateViews(orientation)) {
      const camera = new THREE.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, span * 0.001, span * 5);
      camera.position.copy(center).addScaledVector(direction, span * 2);
      camera.up.copy(up); camera.lookAt(center); camera.updateMatrixWorld();
      renderer.render(scene, camera);
      ctx.drawImage(renderer.domElement, column * width, row * width);
      text(labels[name] || name, column * width + width * 0.04, row * width + width * 0.065, width * 0.035);
    }
    if (unit) {
      const distance = niceScale(span / 5);
      const length = distance * width / span;
      const x = width * 0.1, y = canvas.height - width * 0.12;
      ctx.lineWidth = Math.max(3, width * 0.012); ctx.strokeStyle = 'white';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + length, y); ctx.stroke();
      ctx.lineWidth = Math.max(1, width * 0.006); ctx.strokeStyle = '#171717'; ctx.stroke();
      text(`${Number(distance.toPrecision(3))} ${unit}`, x + length / 2, y - width * 0.025, width * 0.035, 'center');
    }
    const logo = new Image();
    await new Promise((resolve, reject) => { logo.onload = resolve; logo.onerror = reject; logo.src = './public/ressources/cc.png'; });
    const logoWidth = width * 0.42, logoHeight = logoWidth * logo.height / logo.width;
    ctx.drawImage(logo, canvas.width - logoWidth - width * 0.06, canvas.height - logoHeight - width * 0.035, logoWidth, logoHeight);
    return canvas.toDataURL('image/png');
  } finally { renderer.dispose(); renderer.forceContextLoss(); }
}
