import type { Geom } from 'polyclip-ts';
import { approximateAsPolygon, rotateRectangle } from '@annotorious/core-image';
import type { EllipseGeometry, Shape } from '@annotorious/core-image';

const ELLIPSE_POINTS = 1000;

const ellipseToRing = ({ cx, cy, rx, ry }: EllipseGeometry): [number, number][] =>
  Array.from({ length: ELLIPSE_POINTS }, (_, i) => {
    const angle = (i / ELLIPSE_POINTS) * 2 * Math.PI;
    return [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)];
  });

/** 
 * Returns a polyclip polygon or multipolygon. Note that polyclip doesn't 
 * need rings to be closed explicitly.
 */
export const toPolyclip = (shape: Shape): Geom => {
  switch (shape.type) {
    case 'ELLIPSE':
      return [ellipseToRing(shape.geometry)];
    case 'MULTIPOLYGON':
      return shape.geometry.polygons.map(({ rings }) => rings.map(ring => ring.points));
    case 'POLYGON':
      return [shape.geometry.points];
    case 'POLYLINE':
      return [approximateAsPolygon(shape.geometry.points, shape.geometry.closed)];
    case 'RECTANGLE': {
      const { x, y, w, h, rot } = shape.geometry;
      return [rotateRectangle(x, y, w, h, rot)];
    }
    default:
      throw new Error(`Unsupported shape type: ${shape.type}`);
  }
}
