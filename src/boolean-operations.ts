import * as polyclip from 'polyclip-ts';
import { applyModified } from '@annotorious/core';
import type { AnnotationBody } from '@annotorious/core';
import type { RuntimeImageAnnotation, Shape } from '@annotorious/core-image';
import { canCombine, toPolyclip, toShape } from './utils';
import type { BooleanOperationsAnnotator, BooleanOperationsInstance, MergeOptions } from './types';

// Core gives W3C bodies without an ID a generated `temp-` ID, and removes it again
// on export. The prefix must be kept, or the new ID would show up in the exported body.
const mintBodyId = (originalId: string) =>
  originalId.startsWith('temp-') ? `temp-${crypto.randomUUID()}` : crypto.randomUUID();

/**
 * Merge and subtract the shapes of selected annotations.
 *
 * @example const booleanOps = anno.addPlugin(BooleanOperations);
 */
export const BooleanOperations = (anno: BooleanOperationsAnnotator): BooleanOperationsInstance => {

  const { store, state } = anno;

  const getSelected = () => state.selection.selected
    .map(({ id }) => store.getAnnotation(id))
    .filter(a => a !== undefined);

  /** Computes the combined shape, or undefined if the operation isn't possible **/
  const combine = (
    operation: typeof polyclip.union | typeof polyclip.difference,
    annotations: RuntimeImageAnnotation[]
  ): Shape | undefined => {
    if (!canCombine(annotations)) return;

    const [first, ...others] = annotations.map(a => toPolyclip(a.target.selector));
    if (!first) return;

    const result = operation(first, ...others);
    return result.length > 0 ? toShape(result) : undefined;
  }

  /** Replaces the first annotation with the result, and deletes the others **/
  const applyResult = (
    [first, ...others]: RuntimeImageAnnotation[],
    selector: Shape,
    bodies?: AnnotationBody[]
  ) => {
    if (!first) return;

    // A body belongs to exactly one annotation. Bodies taken over from the
    // deleted annotations are therefore copies, and need an ID of their own.
    const deletedBodyIds = new Set(others.flatMap(a => a.bodies.map(b => b.id)));

    store.deleteAnnotations(others.map(a => a.id));

    store.updateAnnotation({
      ...first,
      bodies: bodies
        ? bodies.map(body => ({
            ...body,
            id: deletedBodyIds.has(body.id) ? mintBodyId(body.id) : body.id,
            annotationId: first.id
          }))
        : first.bodies,
      target: applyModified({ ...first.target, selector }, anno.getUser())
    });
  }

  const mergeBodies = (selected: RuntimeImageAnnotation[], options: MergeOptions): AnnotationBody[] => {
    if ('bodies' in options)
      return typeof options.bodies === 'function' ? options.bodies(selected) : options.bodies;

    return options.strategy === 'keep_first_bodies'
      ? selected[0]?.bodies ?? []
      : selected.flatMap(a => a.bodies);
  }

  const canMergeSelected = () => canCombine(getSelected());

  const canSubtractSelected = () => combine(polyclip.difference, getSelected()) !== undefined;

  const mergeSelected = (options: MergeOptions = { strategy: 'merge_bodies' }) => {
    const selected = getSelected();
    if (selected.length < 2) return;

    const merged = combine(polyclip.union, selected);
    if (!merged) {
      console.warn('[plugin-boolean-operations] Cannot merge: selection includes shapes without an area, or from different images');
      return;
    }

    applyResult(selected, merged, mergeBodies(selected, options));
  }

  const subtractSelected = () => {
    const selected = getSelected();
    if (selected.length < 2) return;

    const difference = combine(polyclip.difference, selected);
    if (!difference) {
      console.warn('[plugin-boolean-operations] Cannot subtract: result is empty, or selection includes shapes without an area, or from different images');
      return;
    }

    applyResult(selected, difference);
  }

  // The plugin holds no listeners or other resources
  const destroy = () => {};

  return {
    canMergeSelected,
    canSubtractSelected,
    mergeSelected,
    subtractSelected,
    destroy
  }

}
