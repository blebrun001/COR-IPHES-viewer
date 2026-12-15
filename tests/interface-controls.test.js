import test from 'node:test';
import assert from 'node:assert/strict';
import { initInterfaceControls } from '../app/public/js/ui/interfaceControls.js';

test('tool groups are exclusive, dismissible and independent of viewport resizing', () => {
  const toolbar = new EventTarget();
  const windowRef = new EventTarget();
  const triggers = ['navigation', 'analysis'].map(name => ({
    name,
    nextElementSibling: { hidden: true },
    setAttribute(key, value) { this[key] = value; },
    focus() { windowRef.focused = this; },
  }));
  let clicked;
  toolbar.querySelectorAll = () => triggers;
  toolbar.closest = () => clicked;
  toolbar.contains = target => target === toolbar;
  const click = trigger => {
    clicked = trigger;
    toolbar.dispatchEvent(new Event('click'));
  };
  const bar = { offsetLeft: 310 };
  const sizes = [];
  const controls = initInterfaceControls({
    viewerToolbar: toolbar, windowRef,
    viewerContainer: {
      clientWidth: 1280, clientHeight: 760,
      parentElement: { querySelector: () => bar },
    },
    viewerApi: { resizeViewport: (...size) => sizes.push(size) },
  });
  const [navigation, analysis] = triggers;
  click(navigation);
  click(analysis);
  assert.equal(navigation.nextElementSibling.hidden, true);
  assert.equal(analysis.nextElementSibling.hidden, false);
  controls.resizeViewer();
  bar.offsetLeft = 0;
  controls.resizeViewer();
  assert.deepEqual(sizes, [[1280, 760, 310], [1280, 760, 0]]);
  assert.equal(analysis['aria-expanded'], 'true');
  windowRef.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' }));
  assert.equal(windowRef.focused, analysis);
  assert.equal(analysis.nextElementSibling.hidden, true);
  click(navigation);
  windowRef.dispatchEvent(new Event('pointerdown'));
  assert.equal(navigation['aria-expanded'], 'false');
  controls.destroy();
  click(navigation);
  assert.equal(navigation.nextElementSibling.hidden, true);
});
