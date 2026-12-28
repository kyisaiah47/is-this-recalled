# 3D checkout scene

Readable source of `public/stage.js`. To rebuild it:

```sh
cd stage-src
npm install
npm run build
```

## Overlay integration

- Import `createStage` from `public/stage.js` and await it. Use a CSS-sized
  canvas and pass a same-origin model directory as `assets`. Missing models
  use procedural geometry. Rebuild and reload after adding the GLBs.
- The initial view is `cover`. Call `resize()` and `frame(rect)` after layout
  changes, then `view('play')`, `deal(id)` and `pick()`. Await motions to
  sequence them. Superseded motions settle their promises.
- Use viewport CSS pixels, as returned by getBoundingClientRect, for both
  rectangles and hit testing. Pass incremental pointer deltas to `turn`
  and CSS pixels per millisecond to `release`. The label coordinates are
  its center. Its angle is in CSS radians. Read the projection after render.
- Draw the newest line at the top of the printed source region. Call
  `paper(canvas, px, bottom)` after each change. The optional numeric
  bottom is the exclusive source row where the region ends, defaulting
  to px. The slot shows the top of this region. Keep the canvas 640 pixels
  wide. The stage never draws lettering onto it.
- Call `stamp(kind, {on: 'tag', mark, onhit})` with a transparent 640×320
  canvas. The tag stays until `tear()`, `clear(way)` or `deal(id)`.
  Use `on: 'paper'` for receipt contact.
  Subscribe to `on('hit', fn)` or `on('lost', fn)`. The return value
  unsubscribes. Recreate the stage after context loss.
- For deterministic capture use `pause(true)` then advance the stage clock
  with `at(seconds)`. Start each sequence from the same setup. The clock samples the current action on each channel.
  Recreate earlier sequences to replay superseded actions.


## Layout and inspection

The build limit is 800,000 bytes. The Node tests report sRGB estimates
for the unshadowed belt and average brushed rail. The studio uses local
procedural textures and contact shadows, with no shadow map or extra
reflection pass. Low mode skips the blurred reflections and uses smaller
textures and fewer paper segments.
