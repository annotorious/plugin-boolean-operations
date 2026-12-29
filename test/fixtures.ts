import { createAnnotationStateStore, createAnnotationStore, createUndoStack, Origin } from '@annotorious/core';
import { boundsFromPoints } from '@annotorious/core-image';
import type { Ellipse, Point, Polygon, Polyline, Rectangle, RuntimeImageAnnotation, Shape } from '@annotorious/core-image';

export const USER = { id: 'alice' };

/** A headless annotator, using the real store, selection state and undo stack **/
export const createAnnotator = (annotations: RuntimeImageAnnotation[], selected = annotations.map(a => a.id)) => {
  const store = createAnnotationStore<RuntimeImageAnnotation>();
  const state = createAnnotationStateStore<RuntimeImageAnnotation>(store);
  const undoStack = createUndoStack(store);

  store.replaceAnnotations(annotations, Origin.REMOTE);
  state.selection.setSelected(selected);

  return { store, state, undoStack, getUser: () => USER };
}

export const annotation = (id: string, selector: Shape, source?: string): RuntimeImageAnnotation => ({
  id,
  target: { annotationId: id, selector, ...(source ? { source } : {}) },
  bodies: [{ id: `${id}-body`, annotationId: id, value: id }]
});

export const rectangle = (x: number, y: number, w: number, h: number, rot?: number): Rectangle => ({
  type: 'RECTANGLE',
  geometry: {
    x, y, w, h,
    ...(rot === undefined ? {} : { rot }),
    bounds: { minX: x, minY: y, maxX: x + w, maxY: y + h }
  }
});

export const polygon = (...points: [number, number][]): Polygon => ({
  type: 'POLYGON',
  geometry: { points, bounds: boundsFromPoints(points) }
});

export const ellipse = (cx: number, cy: number, rx: number, ry: number): Ellipse => ({
  type: 'ELLIPSE',
  geometry: { cx, cy, rx, ry, bounds: { minX: cx - rx, minY: cy - ry, maxX: cx + rx, maxY: cy + ry } }
});

export const polyline = (closed: boolean, ...points: [number, number][]): Polyline => ({
  type: 'POLYLINE',
  geometry: {
    closed,
    points: points.map(point => ({ type: 'CORNER', point })),
    bounds: boundsFromPoints(points)
  }
});

export const point = (x: number, y: number): Point => ({
  type: 'POINT',
  geometry: { x, y, bounds: { minX: x, minY: y, maxX: x, maxY: y } }
});
