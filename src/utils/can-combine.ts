import type { ImageAnnotation, Shape } from '@annotorious/core-image';

/** Points and open polylines have no area, and therefore can't be merged or subtracted **/
const hasArea = (shape: Shape): boolean => {
  switch (shape.type) {
    case 'ELLIPSE':
    case 'MULTIPOLYGON':
    case 'POLYGON':
    case 'RECTANGLE':
      return true;
    case 'POLYLINE':
      return Boolean(shape.geometry.closed);
    default:
      return false;
  }
}

/**
 * Tests if the shapes of the given annotations can be combined: there must be at
 * least two, all of them must have an area, and they must be on the same image.
 */
export const canCombine = (annotations: ImageAnnotation[]): boolean => {
  if (annotations.length < 2) return false;

  // Annotations without a source belong to the default image. Annotorious only 
  // supports them if there is a single image, so they never indicate a mismatch.
  const sources = new Set(annotations.map(a => a.target.source).filter(s => s !== undefined));

  return sources.size < 2 && annotations.every(a => hasArea(a.target.selector));
}
