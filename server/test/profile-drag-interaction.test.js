const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const { transformSync } = require('esbuild');

const directory = path.resolve(__dirname, '../../client/src/components/profile');
function load(file, dependencies, globals = {}) {
  const module = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(path.join(directory, file), 'utf8'), { loader: file.endsWith('jsx') ? 'jsx' : 'js', format: 'cjs', jsx: 'automatic' }).code, {
    module, exports: module.exports, require: name => dependencies[name] || (name === './ProfileTooltip' ? { __esModule: true, default: ({ children }) => children } : require(name)), ...globals,
  });
  return module.exports;
}
function find(node, predicate) {
  if (!node || typeof node !== 'object') return null;
  if (predicate(node)) return node;
  return React.Children.toArray(node.props?.children).map(child => find(child, predicate)).find(Boolean);
}
function fixture() {
  const frames = [], focus = [], writes = [];
  const DndContext = () => null, SortableContext = () => null;
  const geometry = load('dragGeometry.js', {});
  const model = load('boardModel.js', {});
  const Component = load('ProfileDrag.jsx', {
    react: { ...React, useId: () => 'list', useContext: () => null, useRef: value => ({ current: value }), useState: value => [value, () => {}], useEffect: () => {} },
    'react-dom': { createPortal: value => value },
    '@dnd-kit/core': { DndContext, DragOverlay: () => null, useSensor: () => ({}), useSensors: () => [], closestCenter: () => [] },
    '@dnd-kit/sortable': { SortableContext },
    '@dnd-kit/utilities': { CSS: {} },
    './boardModel': model, './dragGeometry': geometry, './ProfileDrag.css': {},
  }, { getComputedStyle: element => ({ overflowY: element.overflowY }), requestAnimationFrame: callback => frames.push(callback) }).ProfileSortableList;
  const items = [{ id: 'a', name: 'Large' }, { id: 'b', name: 'Small' }];
  const tree = Component({ items, isSelf: true, kind: 'widgets', getLabel: item => item.name, onReorder: async next => { writes.push(next); return true; }, children: () => null });
  const scroll = { overflowY: 'auto', scrollHeight: 900, clientHeight: 300, parentElement: null, getBoundingClientRect: () => ({ left: 256, right: 800, top: 90, bottom: 650 }) };
  const bounds = { left: 300, right: 760, top: 100, bottom: 800 };
  find(tree, node => node.type === 'div' && node.ref).ref.current = { parentElement: scroll, getBoundingClientRect: () => bounds };
  const handle = { isConnected: true, focus: options => focus.push(options) };
  const start = () => tree.props.onDragStart({ active: { id: 'a' }, activatorEvent: { target: { closest: () => handle } } });
  const collide = point => tree.props.collisionDetection({ pointerCoordinates: point, droppableContainers: [{ id: 'a' }, { id: 'b' }], droppableRects: new Map([['a', { top: 100, bottom: 480 }], ['b', { top: 494, bottom: 800 }]]) });
  return { tree, start, collide, scroll, writes, frames, focus };
}

test('external grip commits one reorder; only the profile scroller is eligible and refocusing does not scroll', async () => {
  const api = fixture(); api.start();
  assert.equal(api.collide({ x: 280, y: 550 })[0].id, 'b');
  assert.equal(api.tree.props.autoScroll.canScroll(api.scroll), true);
  assert.equal(api.tree.props.autoScroll.canScroll({}), false);
  api.collide({ x: 240, y: 550 });
  assert.equal(api.tree.props.autoScroll.canScroll(api.scroll), false);
  assert.equal(api.tree.props.autoScroll.layoutShiftCompensation, false);
  assert.equal(api.tree.props.accessibility.restoreFocus, false);
  await api.tree.props.onDragEnd({ active: { id: 'a' }, over: { id: 'b' } });
  assert.deepEqual([...api.writes[0]].map(item => item.id), ['b', 'a']);
  api.frames.forEach(callback => callback());
  assert.equal(api.focus[0].preventScroll, true);
});

test('cancel or leaving the widget drop area never writes an order', async () => {
  const api = fixture(); api.start();
  assert.equal(api.collide({ x: 280, y: 850 }).length, 0);
  api.tree.props.onDragCancel();
  assert.equal(api.writes.length, 0);
  api.start();
  await api.tree.props.onDragEnd({ active: { id: 'a' }, over: null });
  assert.equal(api.writes.length, 0);
});
