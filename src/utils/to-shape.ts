import { 
  boundsFromMultiPolygonElements, 
  boundsFromPoints, 
  simplifyPoints 
} from '@annotorious/core-image';
import type { MultiPolygon, MultiPolygonElement, Polygon } from '@annotorious/core-image';

const SIMPLIFY_TOLERANCE = 0.5;

/** Converts polyclip output to a Polygon if possible, or a MultiPolygon otherwise **/
export const toShape = (multipoly: [number, number][][][]): Polygon | MultiPolygon => {
  const polygons: MultiPolygonElement[] = multipoly.map(rings => {
    const simplified = rings.map(points => ({
      // Note that polyclip-ts always duplicates the starting point – remove
      points: simplifyPoints(points.slice(0, -1), SIMPLIFY_TOLERANCE)
    }));

    return {
      rings: simplified,
      // Outer ring bounds
      bounds: boundsFromPoints(simplified[0]?.points ?? [])
    };
  });

  const bounds = boundsFromMultiPolygonElements(polygons);

  // A single element without holes is just a simple polygon
  const [outer, ...holes] = polygons.length === 1 ? polygons[0]!.rings : [];

  return outer && holes.length === 0
    ? { type: 'POLYGON', geometry: { bounds, points: outer.points } }
    : { type: 'MULTIPOLYGON', geometry: { bounds, polygons } };
}
