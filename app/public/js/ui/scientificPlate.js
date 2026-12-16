export function initScientificPlate({ viewerApi, documentRef, translate }) {
  const button = documentRef.getElementById('scientificPlate');
  if (!button) return { destroy() {} };
  const t = (key, fallback) => translate(`scientificPlate.${key}`, fallback);
  let overlay = null, selection = null, generation = 0;
  const close = () => { generation++; overlay?.remove(); overlay = null; selection = null; button.focus(); };
  const element = (tag, text, className) => {
    const node = documentRef.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const makeButton = (text, action) => {
    const node = element('button', text); node.type = 'button'; node.addEventListener('click', action); return node;
  };
  const showSelection = () => {
    generation++;
    overlay.replaceChildren(); overlay.className = 'plate-selection';
    const message = element('span', t('orient', 'Please orient the model to its front face, including the desired up direction.'));
    const confirm = makeButton(t('confirm', 'Confirm front face'), () => {
      selection = viewerApi.getScientificPlateOrientation();
      if (!selection) { message.textContent = t('modelRequired', 'Select a single model before creating a scientific plate.'); return; }
      showPreview();
    });
    overlay.append(message, confirm, makeButton(t('cancel', 'Cancel'), close));
    confirm.focus();
  };
  const showPreview = () => {
    overlay.replaceChildren(); overlay.className = 'plate-overlay';
    const dialog = element('section', '', 'plate-dialog');
    dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true');
    const title = element('h2', t('title', 'Scientific plate')); title.id = 'plate-dialog-title';
    dialog.setAttribute('aria-labelledby', title.id);
    const note = element('p', t('unitHelp', 'Choose the model unit only if you know it. Otherwise export without a scale bar.'));
    const unitLabel = element('label', t('unit', 'One model unit equals'));
    const unit = element('select');
    for (const [value, label] of [['', t('noScale', 'Unknown — no scale bar')], ['mm', '1 mm'], ['cm', '1 cm'], ['m', '1 m']]) {
      const option = element('option', label); option.value = value; unit.append(option);
    }
    unitLabel.append(unit);
    const resolutionLabel = element('label', t('resolution', 'Pixels per view'));
    const resolution = element('select');
    for (const value of ['1200', '2400']) { const option = element('option', `${value} × ${value}`); option.value = value; resolution.append(option); }
    resolutionLabel.append(resolution);
    const image = element('img', '', 'plate-preview'); image.alt = t('previewAlt', 'Preview of the six-view scientific plate');
    const status = element('p', '', 'plate-status'); status.setAttribute('role', 'status');
    const actions = element('div', '', 'plate-actions');
    const back = makeButton(t('changeFace', 'Change front face'), showSelection);
    const download = makeButton(t('export', 'Export PNG'), async () => {
      const token = ++generation; download.disabled = true; status.textContent = t('rendering', 'Generating plate…');
      try {
        const url = await viewerApi.renderScientificPlate({ ...selection, width: Number(resolution.value), unit: unit.value, labels: viewLabels() });
        if (token !== generation) return;
        const link = element('a'); link.href = url; link.download = 'scientific-plate.png'; documentRef.body.append(link); link.click(); link.remove();
        close();
      } catch (error) { if (token === generation) { console.error(error); status.textContent = t('failed', 'Unable to generate the plate. Check the model and try a lower resolution.'); download.disabled = false; } }
    });
    actions.append(back, makeButton(t('cancel', 'Cancel'), close), download);
    dialog.append(title, note, unitLabel, resolutionLabel, image, status, actions); overlay.append(dialog);
    const preview = async () => {
      const token = ++generation; download.disabled = true; status.textContent = t('rendering', 'Generating plate…');
      try {
        const url = await viewerApi.renderScientificPlate({ ...selection, width: 400, unit: unit.value, labels: viewLabels() });
        if (token !== generation) return;
        image.src = url; status.textContent = ''; download.disabled = false;
      } catch (error) { if (token === generation) { console.error(error); status.textContent = t('failed', 'Unable to generate the plate. Check the model and try a lower resolution.'); } }
    };
    unit.addEventListener('change', preview); back.focus(); preview();
  };
  const viewLabels = () => Object.fromEntries(['front', 'back', 'right', 'left', 'top', 'bottom'].map(key => [key, t(key, key)]));
  const open = () => {
    if (overlay) return;
    overlay = element('div'); documentRef.body.append(overlay);
    if (!viewerApi.getScientificPlateOrientation?.()) {
      overlay.className = 'plate-selection'; overlay.append(element('span', t('modelRequired', 'Select a single model before creating a scientific plate.')), makeButton(t('cancel', 'Cancel'), close));
    } else showSelection();
  };
  const keydown = event => { if (overlay && event.key === 'Escape') close(); };
  button.addEventListener('click', open); documentRef.addEventListener('keydown', keydown);
  return { destroy() { generation++; overlay?.remove(); button.removeEventListener('click', open); documentRef.removeEventListener('keydown', keydown); } };
}
