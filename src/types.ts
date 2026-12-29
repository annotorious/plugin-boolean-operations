import type { AnnotationBody, AnnotationStore, MountedPlugin, SelectedItem, User } from '@annotorious/core';
import type { ImageAnnotation, RuntimeImageAnnotation } from '@annotorious/core-image';

/** The parts of an annotator this plugin relies on. Any Annotorious image annotator qualifies. **/
export interface BooleanOperationsAnnotator {

  store: AnnotationStore<RuntimeImageAnnotation>;

  state: { selection: { readonly selected: SelectedItem[] } };

  getUser(): User;

}

export type MergeOptions =
  | { strategy: 'merge_bodies' | 'keep_first_bodies' }
  | { bodies: AnnotationBody[] | ((selected: ImageAnnotation[]) => AnnotationBody[]) };

export interface BooleanOperationsInstance extends MountedPlugin {

  /** True if at least two annotations are selected, and all of them can be combined **/
  canMergeSelected(): boolean;

  /** Like `canMergeSelected`, but also checks that the subtraction leaves a shape behind **/
  canSubtractSelected(): boolean;

  /** Merges all selected annotations into the first one, and deletes the others **/
  mergeSelected(options?: MergeOptions): void;

  /** Subtracts all other selected annotations from the first one, and deletes them **/
  subtractSelected(): void;

  destroy(): void;

  /**
   * @deprecated Use `destroy`. Only exists because the plugin contract in
   * `@annotorious/core` 4.0.0-preview.1 (and the React bindings) requires it.
   */
  unmount(): void;

}
