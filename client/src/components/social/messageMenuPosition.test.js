import test from 'node:test';
import assert from 'node:assert/strict';
import { messageMenuPosition } from './messageMenuPosition.js';

test('message menus open beside the trigger and flip above it at the bottom edge', () => {
  const viewport = { width: 1280, height: 720 }, size = { width: 216, height: 220 };
  assert.deepEqual(messageMenuPosition({ x: 1220, y: 160, top: 120, align: 'end' }, size, viewport), { left: 1004, top: 160, maxHeight: 704 });
  assert.equal(messageMenuPosition({ x: 1220, y: 660, top: 620, align: 'end' }, size, viewport).top, 400);
});

test('pointer menus stay inside desktop and phone edges without moving their anchor', () => {
  for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    for (const anchor of [{ x: 0, y: 0 }, { x: viewport.width - 1, y: 1 }, { x: 1, y: viewport.height - 1 }, { x: viewport.width - 1, y: viewport.height - 1 }]) {
      const initial = { ...anchor }, size = { width: 216, height: 265 };
      const result = messageMenuPosition(anchor, size, viewport);
      assert.deepEqual(anchor, initial);
      assert.ok(result.left >= 8 && result.left + size.width <= viewport.width - 8);
      assert.ok(result.top >= 8 && result.top + size.height <= viewport.height - 8);
    }
  }
});

test('a short visual viewport bounds the menu height and accounts for keyboard or zoom offsets', () => {
  const result = messageMenuPosition({ x: 360, y: 580 }, { width: 216, height: 265 }, { left: 20, top: 250, width: 370, height: 220 });
  assert.equal(result.maxHeight, 204); assert.equal(result.top, 258);
  assert.ok(result.left >= 28 && result.left + 216 <= 382);
});
