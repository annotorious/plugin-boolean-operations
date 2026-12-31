import OpenSeadragon from 'openseadragon';
import { createOpenSeadragonAnnotator } from '@annotorious/openseadragon';
import type { DrawingStyleExpression } from '@annotorious/core';
import { boundsFromPoints, type ImageAnnotation, type Shape } from '@annotorious/core-image';
import { BooleanOperations } from '../src';
import {
  createIcons,
  Move,
  Pencil,
  Pentagon,
  RectangleHorizontal,
  SquaresSubtract,
  SquaresUnite
} from 'lucide';

import '@annotorious/openseadragon/style.css';

const IMAGE = 'https://iiif.bodleian.ox.ac.uk/iiif/image/79bf8325-22fa-4696-afe5-7d827d84f393/info.json';

const HINT = 'Shift-click to select multiple annotations';

const element = <T extends HTMLElement>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found)
    throw new Error(`Missing playground element: ${selector}`);
  return found;
};

// Replaces all <i data-lucide="..."> placeholders in the page
createIcons({
  icons: {
    Move,
    Pencil,
    Pentagon,
    RectangleHorizontal,
    SquaresSubtract,
    SquaresUnite
  }
});

const annotationControls = element<HTMLFieldSetElement>('#annotation-controls');
const booleanControls = element<HTMLFieldSetElement>('#boolean-controls');
const moveOrDraw = element<HTMLButtonElement>('#move-or-draw');
const modeLabel = element<HTMLSpanElement>('#mode-label');
const tools = element<HTMLDivElement>('#tools');
const merge = element<HTMLButtonElement>('#merge');
const subtract = element<HTMLButtonElement>('#subtract');
const undo = element<HTMLButtonElement>('#undo');
const redo = element<HTMLButtonElement>('#redo');
const reset = element<HTMLButtonElement>('#reset');
const annotationTotal = element<HTMLSpanElement>('#annotation-total');
const selectionTotal = element<HTMLSpanElement>('#selection-total');
const status = element<HTMLOutputElement>('#status');

const BASE_STYLE: DrawingStyleExpression<ImageAnnotation> = (_annotation, state) => ({
  fill: state.hovered ? 'rgba(180, 0, 60, 0.7)' : 'rgba(180, 0, 60, 0.5)',
  stroke: '#ff0000',
  strokeOpacity: 0.9,
  strokeWidth: 3
});

const viewer = OpenSeadragon({
  element: element<HTMLDivElement>('#viewer'),
  tileSources: IMAGE,
  crossOriginPolicy: 'Anonymous',
  showNavigationControl: false,
  gestureSettingsMouse: { clickToZoom: false },
  minZoomLevel: 0.1,
  maxZoomLevel: 100
});

// Boolean operations need multi-selection!
const annotator = createOpenSeadragonAnnotator(viewer, {
  drawingEnabled: false,
  drawingMode: 'click',
  multiSelect: true,
  style: BASE_STYLE
});

const booleanOps = annotator.addPlugin(BooleanOperations);

/** Samples: overlapping rectangles and a polygon, relative to image size **/

const makeSamples = (): ImageAnnotation[] => {
  const { x: width, y: height } = viewer.world.getItemAt(0).getContentSize();

  const rectangle = (x: number, y: number, w: number, h: number, rot = 0): Shape => ({
    type: 'RECTANGLE',
    geometry: { x, y, w, h, rot, bounds: { minX: x, minY: y, maxX: x + w, maxY: y + h } }
  });

  const polygon = (...points: [number, number][]): Shape => ({
    type: 'POLYGON',
    geometry: { points, bounds: boundsFromPoints(points) }
  });

  const shapes = [
    rectangle(0.2 * width, 0.3 * height, 0.2 * width, 0.2 * height),
    rectangle(0.3 * width, 0.4 * height, 0.2 * width, 0.2 * height),
    polygon([0.6 * width, 0.3 * height], [0.8 * width, 0.4 * height], [0.65 * width, 0.6 * height])
  ];

  return shapes.map((selector, idx) => ({ id: `sample-${idx + 1}`, bodies: [], target: { selector } }));
};

/** Status **/

const updateStatus = () => {
  annotationTotal.textContent = `${annotator.store.getAnnotations().length} annotations`;
  selectionTotal.textContent = `${annotator.state.selection.selected.length} selected`;

  merge.disabled = !booleanOps.canMergeSelected();
  subtract.disabled = !booleanOps.canSubtractSelected();

  undo.disabled = !annotator.canUndo();
  redo.disabled = !annotator.canRedo();
};

// Deferred, because the undo stack only moves its pointer after the store has
// changed. Annotation changes only: draft updates fire on every pointer move.
annotator.store.observe(() => queueMicrotask(updateStatus), { scope: 'annotations' });
annotator.state.selection.subscribe(updateStatus);

viewer.addHandler('open', () => {
  annotator.setAnnotations(makeSamples());
  status.value = HINT;
  annotationControls.disabled = false;
  booleanControls.disabled = false;
});

viewer.addHandler('open-failed', event => {
  status.value = `Image failed to load: ${event.message}`;
});

/** Controls **/

const setDrawing = (enabled: boolean) => {
  annotator.setDrawingEnabled(enabled);
  moveOrDraw.dataset.mode = enabled ? 'draw' : 'move';
  moveOrDraw.title = `Switch to ${enabled ? 'Move' : 'Draw'}`;
  modeLabel.textContent = enabled ? 'Draw' : 'Move';
};

moveOrDraw.addEventListener('click', () => setDrawing(!annotator.isDrawingEnabled()));

tools.addEventListener('change', event =>
  annotator.setDrawingTool((event.target as HTMLInputElement).value));

merge.addEventListener('click', () => booleanOps.mergeSelected());

subtract.addEventListener('click', () => booleanOps.subtractSelected());

undo.addEventListener('click', () => annotator.undo());

redo.addEventListener('click', () => annotator.redo());

reset.addEventListener('click', () => {
  annotator.cancelDrawing();
  annotator.setAnnotations(makeSamples());
});

// Browsers may restore form state on reload: sync the annotator with the UI
annotator.setDrawingTool(element<HTMLInputElement>('#tools input:checked').value);
setDrawing(false);

// For poking around in the console
Object.assign(window, { annotator, booleanOps });
