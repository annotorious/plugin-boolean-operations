# Annotorious Boolean Operations

Adds functionality to **merge** and **subtract** annotation shapes.

![Demo](/screencast.gif "Demo screenshot")

> **Note:** This version requires Annotorious 4, which is currently available as a preview.
> For Annotorious 3, use version `0.4.0` of this plugin.

The plugin works with `@annotorious/openseadragon` and `@annotorious/image`.

## Installation

```sh
npm install @annotorious/plugin-boolean-operations
```

## Usage

```ts
import OpenSeadragon from 'openseadragon';
import { createOpenSeadragonAnnotator } from '@annotorious/openseadragon';
import { BooleanOperations } from '@annotorious/plugin-boolean-operations';

import '@annotorious/openseadragon/style.css';

const viewer = OpenSeadragon({
  /** Your viewer config **/
});

// Important: the plugin requires multi-select to be enabled!
const anno = createOpenSeadragonAnnotator(viewer, {
  multiSelect: true
});

// Add the plugin
const booleanOps = anno.addPlugin(BooleanOperations);

// Merge example
document.getElementById('merge').addEventListener('click', () => {
  booleanOps.mergeSelected();
});

// Subtract example
document.getElementById('subtract').addEventListener('click', () => {
  booleanOps.subtractSelected();
});
```

## API

| Method | Description |
|--------|-------------|
| canMergeSelected() | Checks if the current selection can be merged. |
| canSubtractSelected() | Checks if the current selection allows subtraction (without producing an empty shape). |
| mergeSelected(opts?: MergeOptions) | Merges all currently selected annotations. Accepts [MergeOptions](#mergeoptions) to control how annotation bodies are handled. |
| subtractSelected() | Keeps the first selected annotation, clipping its geometry by subtracting all others. **All other selected annotations are deleted.** Selection order matters. |
| destroy() | Removes the plugin. Happens automatically when the annotator is destroyed. |

Both operations set `modified` and `modifiedBy` on the resulting annotation, the same way as when a user edits a shape.

### Supported selections

`mergeSelected` and `subtractSelected` need at least two selected annotations. They log a warning and leave all annotations unchanged if the selection includes:

- shapes without an area, i.e. points and open polylines
- annotations on different images (with a different `target.source`)

### MergeOptions

`mergeSelected` can be customized with a `MergeOptions` object that controls **how annotation bodies** are preserved in the merged shape.

You can either choose one of the built-in **strategies** or provide your own explicit override.

#### Built-in Strategies
- `{ strategy: 'merge_bodies' }` _(default)_. Combine bodies from all selected shapes into the merged annotation, in the order of selection.
- `{ strategy: 'keep_first_bodies' }`. Keep only the bodies from the first selected annotation, discard all others.

#### Custom Merge

You can override the merge behavior by passing:
- An explicit array of `AnnotationBody` objects to keep.
- A function that receives the selected annotations and returns the bodies to keep.

```ts
// Keep specific bodies
booleanOps.mergeSelected({
  bodies: [myBody1, myBody2]
});

// Decide dynamically from the selection
booleanOps.mergeSelected({
  bodies: selected => selected.flatMap(a => a.bodies.filter(b => b.purpose === 'tagging'))
});
```

Bodies taken over from the deleted annotations get a new ID. Bodies of the first annotation, and new bodies you pass in, keep theirs.

## Migrating from 0.x

- Replace `mountPlugin(anno)` with `anno.addPlugin(BooleanOperations)`.
- Points, open polylines and annotations on different images are now refused. Previously, points caused an error, and open polylines were closed implicitly.
- Rectangle rotation is now taken into account.
