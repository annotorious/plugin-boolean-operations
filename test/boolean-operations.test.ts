import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPluginManager, parseW3CBodies, serializeW3CBodies } from '@annotorious/core';
import { computeArea, type ImageAnnotation, type RuntimeImageAnnotation, type W3CImageAnnotation } from '@annotorious/core-image';
import type { OpenSeadragonAnnotator } from '@annotorious/openseadragon';
import { BooleanOperations, type BooleanOperationsInstance } from '../src';
import { annotation, createAnnotator, ellipse, point, polygon, polyline, rectangle, USER } from './fixtures';

// Compile-time check: real annotators must accept the plugin, with or without format adapter
export const typecheck = (
  anno: OpenSeadragonAnnotator,
  w3c: OpenSeadragonAnnotator<ImageAnnotation, W3CImageAnnotation>
): BooleanOperationsInstance[] => [
  anno.addPlugin(BooleanOperations),
  w3c.addPlugin(BooleanOperations)
];

const setup = (annotations: RuntimeImageAnnotation[], selected?: string[]) => {
  const anno = createAnnotator(annotations, selected);
  const selectorOf = (id: string) => anno.store.getAnnotation(id)!.target.selector;
  const ids = () => anno.store.getAnnotations().map(a => a.id).sort();
  return { ...anno, plugin: BooleanOperations(anno), selectorOf, ids };
}

// Two 10x10 squares, overlapping by 5x10
const overlapping = () => [
  annotation('a', rectangle(0, 0, 10, 10)),
  annotation('b', rectangle(5, 0, 10, 10))
];

const warn = vi.spyOn(console, 'warn');

beforeEach(() => { warn.mockReset(); });

afterEach(() => { vi.useRealTimers(); });

it('can be added and removed through the plugin manager', () => {
  const anno = createAnnotator(overlapping());
  const plugins = createPluginManager();

  const plugin = plugins.add(anno, BooleanOperations);
  plugin.mergeSelected();
  expect(anno.store.getAnnotations().map(a => a.id)).toEqual(['a']);

  expect(() => { plugin.destroy(); plugins.destroy(); }).not.toThrow();
});

describe('mergeSelected', () => {

  it('merges overlapping shapes into the first annotation', () => {
    const { plugin, selectorOf, ids, state } = setup(overlapping());
    plugin.mergeSelected();

    expect(ids()).toEqual(['a']);
    expect(selectorOf('a').type).toBe('POLYGON');
    expect(selectorOf('a').geometry.bounds).toEqual({ minX: 0, minY: 0, maxX: 15, maxY: 10 });
    expect(computeArea(selectorOf('a'))).toBeCloseTo(150);
    expect(state.selection.selected.map(s => s.id)).toEqual(['a']);
  });

  it('keeps the first annotation in selection order, not store order', () => {
    const { plugin, ids } = setup(overlapping(), ['b', 'a']);
    plugin.mergeSelected();
    expect(ids()).toEqual(['b']);
  });

  it('leaves unselected annotations alone', () => {
    const { plugin, ids } = setup([...overlapping(), annotation('c', rectangle(0, 0, 5, 5))], ['a', 'b']);
    plugin.mergeSelected();
    expect(ids()).toEqual(['a', 'c']);
  });

  it('creates a MultiPolygon from disjoint shapes, which can be merged again', () => {
    const { plugin, selectorOf, state } = setup([
      annotation('a', rectangle(0, 0, 10, 10)),
      annotation('b', rectangle(20, 0, 10, 10)),
      annotation('c', rectangle(10, 0, 10, 10))
    ], ['a', 'b']);

    plugin.mergeSelected();
    expect(selectorOf('a').type).toBe('MULTIPOLYGON');
    expect(selectorOf('a').geometry.bounds).toEqual({ minX: 0, minY: 0, maxX: 30, maxY: 10 });

    state.selection.setSelected(['a', 'c']);
    plugin.mergeSelected();
    expect(selectorOf('a').type).toBe('POLYGON');
    expect(computeArea(selectorOf('a'))).toBeCloseTo(300);
  });

  it('respects rectangle rotation', () => {
    // 20x10 rotated by 90° covers x 5..15, y -5..15
    const { plugin, selectorOf } = setup([
      annotation('a', rectangle(0, 0, 20, 10, Math.PI / 2)),
      annotation('b', rectangle(6, 0, 2, 2))
    ]);

    plugin.mergeSelected();

    const { minX, minY, maxX, maxY } = selectorOf('a').geometry.bounds;
    expect(minX).toBeCloseTo(5);
    expect(minY).toBeCloseTo(-5);
    expect(maxX).toBeCloseTo(15);
    expect(maxY).toBeCloseTo(15);
  });

  it('merges ellipses, polygons and closed polylines', () => {
    const { plugin, selectorOf, ids } = setup([
      annotation('a', ellipse(0, 0, 100, 50)),
      annotation('b', polygon([200, 0], [300, 0], [300, 100])),
      annotation('c', polyline(true, [400, 0], [500, 0], [500, 100]))
    ]);

    plugin.mergeSelected();

    expect(ids()).toEqual(['a']);
    const expected = Math.PI * 100 * 50 + 5000 + 5000;
    expect(Math.abs(computeArea(selectorOf('a')) - expected) / expected).toBeLessThan(0.01);
  });

  it('merges bodies by default, with new IDs for those from deleted annotations', () => {
    const { plugin, store } = setup(overlapping());
    plugin.mergeSelected();

    const { bodies } = store.getAnnotation('a')!;
    expect(bodies.map(b => b.value)).toEqual(['a', 'b']);
    expect(bodies.every(b => b.annotationId === 'a')).toBe(true);
    expect(bodies[0]!.id).toBe('a-body');
    expect(bodies[1]!.id).not.toBe('b-body');
    expect(store.getBody(bodies[1]!.id)?.value).toBe('b');
  });

  it('keeps merged bodies in the store index after undo and redo', () => {
    const { plugin, store, undoStack } = setup(overlapping());
    plugin.mergeSelected();
    const mergedId = store.getAnnotation('a')!.bodies[1]!.id;

    undoStack.undo();
    expect(store.getBody('b-body')?.annotationId).toBe('b');

    undoStack.redo();
    expect(store.getAnnotation('a')!.bodies.map(b => b.id)).toEqual(['a-body', mergedId]);
    expect(store.getBody(mergedId)).toMatchObject({ value: 'b', annotationId: 'a' });
  });

  it('does not add IDs to exported W3C bodies that had none', () => {
    const [a, b] = overlapping() as [RuntimeImageAnnotation, RuntimeImageAnnotation];
    const [body] = parseW3CBodies({ value: 'b' }, 'b');
    const { plugin, store } = setup([a, { ...b, bodies: [{ ...body!, annotationId: 'b' }] }]);
    plugin.mergeSelected();

    const { bodies } = store.getAnnotation('a')!;
    expect(bodies[1]!.id).not.toBe(body!.id);
    expect(store.getBody(bodies[1]!.id)?.value).toBe('b');
    expect(serializeW3CBodies(bodies)).toEqual([{ id: 'a-body', value: 'a' }, { value: 'b' }]);
  });

  it('supports the other body merge options', () => {
    const merge = (options: Parameters<ReturnType<typeof BooleanOperations>['mergeSelected']>[0]) => {
      const { plugin, store } = setup(overlapping());
      plugin.mergeSelected(options);
      return store.getAnnotation('a')!.bodies;
    }

    expect(merge({ strategy: 'keep_first_bodies' }).map(b => b.id)).toEqual(['a-body']);
    expect(merge({ bodies: [{ id: 'custom' }] }).map(b => b.id)).toEqual(['custom']);

    const fromDeleted = merge({ bodies: selected => selected[1]!.bodies });
    expect(fromDeleted.map(b => b.value)).toEqual(['b']);
    expect(fromDeleted[0]!.id).not.toBe('b-body');
  });

});

describe('subtractSelected', () => {

  it('clips the first annotation and deletes the others', () => {
    const { plugin, selectorOf, ids, store } = setup(overlapping());
    expect(plugin.canSubtractSelected()).toBe(true);
    plugin.subtractSelected();

    expect(ids()).toEqual(['a']);
    expect(selectorOf('a').geometry.bounds).toEqual({ minX: 0, minY: 0, maxX: 5, maxY: 10 });
    expect(store.getAnnotation('a')!.bodies.map(b => b.id)).toEqual(['a-body']);
  });

  it('cuts holes', () => {
    const { plugin, selectorOf } = setup([
      annotation('a', rectangle(0, 0, 10, 10)),
      annotation('b', rectangle(4, 4, 2, 2))
    ]);

    plugin.subtractSelected();
    expect(selectorOf('a').type).toBe('MULTIPOLYGON');
    expect(computeArea(selectorOf('a'))).toBeCloseTo(96);
  });

  it('refuses if nothing would be left', () => {
    const { plugin, ids } = setup(overlapping().reverse().concat(annotation('c', rectangle(-5, -5, 50, 50))));
    expect(plugin.canMergeSelected()).toBe(true);
    expect(plugin.canSubtractSelected()).toBe(false);

    plugin.subtractSelected();
    expect(ids()).toEqual(['a', 'b', 'c']);
    expect(warn).toHaveBeenCalledOnce();
  });

});

describe('selections that cannot be combined', () => {

  const square = () => annotation('a', rectangle(0, 0, 10, 10), 'image-1');

  it.each([
    ['a point', annotation('b', point(5, 5))],
    ['an open polyline', annotation('b', polyline(false, [0, 0], [5, 0], [5, 5]))],
    ['an annotation on another image', annotation('b', rectangle(5, 0, 10, 10), 'image-2')]
  ])('refuses %s', (_, other) => {
    const { plugin, store } = setup([square(), other]);
    const before = store.getAnnotations();

    expect(plugin.canMergeSelected()).toBe(false);
    expect(plugin.canSubtractSelected()).toBe(false);

    plugin.mergeSelected();
    plugin.subtractSelected();

    expect(store.getAnnotations()).toEqual(before);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('accepts a mix of annotations with and without source', () => {
    const { plugin } = setup([square(), annotation('b', rectangle(5, 0, 10, 10))]);
    expect(plugin.canMergeSelected()).toBe(true);
  });

  it('ignores selections of less than two', () => {
    const { plugin, store } = setup(overlapping(), ['a']);
    const before = store.getAnnotations();

    expect(plugin.canMergeSelected()).toBe(false);
    expect(plugin.canSubtractSelected()).toBe(false);

    plugin.mergeSelected();
    plugin.subtractSelected();
    expect(store.getAnnotations()).toEqual(before);
    expect(warn).not.toHaveBeenCalled();
  });

});

describe.each(['mergeSelected', 'subtractSelected'] as const)('%s', operation => {

  it('sets modified and modifiedBy, and keeps creator and created', () => {
    vi.useFakeTimers({ now: new Date('2026-12-29T12:00:00.000Z'), toFake: ['Date'] });

    const [a, b] = overlapping() as [RuntimeImageAnnotation, RuntimeImageAnnotation];
    const provenance = { creator: { id: 'bob' }, created: '2026-01-01T00:00:00.000Z' };
    const { plugin, store } = setup([{ ...a, target: { ...a.target, ...provenance } }, b]);

    plugin[operation]();

    expect(store.getAnnotation('a')!.target).toMatchObject({
      ...provenance,
      modified: '2026-12-29T12:00:00.000Z',
      modifiedBy: USER
    });
  });

  it('is a single undo step', () => {
    const { plugin, store, undoStack } = setup(overlapping());
    const before = store.getAnnotations();

    plugin[operation]();
    const after = store.getAnnotations();

    undoStack.undo();
    expect(store.getAnnotations()).toEqual(before);
    expect(undoStack.canUndo()).toBe(false);

    undoStack.redo();
    expect(store.getAnnotations()).toEqual(after);
  });

});
