# Restored koi — historical asset provenance

The original two-fish atlas and rig are reused in this combined E0 preview. The record below describes their earlier generation and research; its historical layout notes do not describe the current combined composition. No new fish image was generated for the restoration.

# Koi artwork and research

Created 2026-11-18 with the built-in ImageGen tool. No downloaded tutorial illustrations or source code are shipped.

Generated original: `exec-8ec80230-ba43-44fc-b890-145c09bbf4a8.png` (local generation ID)
Runtime asset: koi-atlas.png. The two sprites share a transparent atlas; each half is sampled by the WebGL mesh. Original image retained unchanged.

## Exact generation prompt

Use case: stylized-concept. Asset type: a precise two-character sprite atlas for an animated luxury editorial website. On a genuinely transparent background, render exactly TWO separate full-body butterfly koi fish in strict orthographic TOP VIEW, side by side, each vertical and straight, head at top, tail at bottom. Left fish is muted cornflower/cobalt BLUE with subtle silver blue natural scale detail. Right fish is luminous ivory PEARL WHITE with a very delicate slate-blue edge and silver-blue shading, visible on off-white. Both have the SAME position and proportions: left centered at 25% canvas width, right centered at 75%; noses at 10% image height, tail tips at 90%; no overlap or crossing the vertical center. Each complete silhouette fits within its own half with generous transparent padding. Anatomically refined rounded koi heads, small lateral eyes, tiny barbels, substantial tapering bodies, elegant long translucent trailing butterfly pectoral fins and caudal fins with flowing curved edges and very fine fin rays. The caudal fin should feel like delicate silk, with distinct graceful lobes, NOT a rigid geometric triangle or fan. A calm blue-and-ivory fine art natural history illustration, dimensional soft lighting, beautifully subtle skin texture, no aggressive black ink outline, not cartoon, not clipart, not a logo. Body is gently straight for skeletal deformation, not bent into a circle. Highly detailed enough to look exquisite at 350 pixels tall. Exactly two fish, full bodies, no water, no pond, no ripples, no cast shadow outside silhouettes, no bubbles, no objects, no text, no watermark, no background. IMPORTANT transparent alpha, preserve semitransparent fins.

## Research sources

- Argonaut, A simple procedural animation technique, fish chapter at 04:24: https://www.youtube.com/watch?v=qlfh_rv6khY&t=264s . Principles studied: chained body geometry, local orientation and attachment of fins.
- Raymond Bian, Building a Procedural Koi Pond in WebGL: https://raybb.dev/blog/hello-koi . Principles studied: smooth contours and efficient textured mesh rendering. The implementation here does not reproduce the author's code or shader.
- Margherita Cole, Learn How to Draw Koi Fish: https://mymodernmet.com/how-to-draw-koi-fish/ . Visual study: butterfly-koi silhouette, flowing fins and fine texture. Article images were not downloaded or copied into the prototype.
- Argonaut's source project reviewed: https://github.com/argonautcode/animal-proc-anim (MIT). No source lines copied or translated into this prototype; independent mesh implementation.

## Implementation and limits

Original WebGL mesh: 20x100 cells per fish, one atlas texture, two indexed draw calls. Heading moves along an orbit with mild speed modulation; body curvature follows the route with a growing travelling wave; fin-edge deformation uses a delayed phase. This is art-directed motion, not a physically validated hydrodynamics simulation. Original Canvas renderer retained as previous iteration in fish.js, not loaded by the page.


## Pond environment — 2026-11-18

Generated with the built-in ImageGen tool. Original: `exec-e401c1f8-a65b-4162-b646-f68455e48961.png` (local generation ID) . Copied unchanged as pond-overhead.png; runtime JPEG pond-overhead.jpg is a format/compression derivative made with sips (quality 88, approximately 532 KB). No image content was manually painted or composited into the source. CSS supplies the dynamic focus treatment separately.

### Exact pond generation prompt

Use case: stylized-concept. Asset type: photographic/painterly pond-floor texture for a refined light website background, square composition. Primary request: a quiet shallow koi pond seen EXACTLY STRAIGHT DOWN from overhead, orthographic flat-lay, zero horizon, zero perspective tilt. NO FISH OR ANIMALS; fish will be animated separately over this background. Clear still water above a natural bed of smooth small rounded river pebbles and softly worn larger stones, restrained sparse aquatic moss near outer edges, barely visible soft water caustics and fine delicate ripples. Very low saturation, pale stone gray, cool blue-gray, subtle sage, ivory; soft diffuse daylight. The CENTER should be open water with small pale softly detailed pebbles beneath it, sufficiently quiet for a pair of fish to remain the focal point. No dark rocks or high-contrast busy texture in the center. Crisp fine detail at source resolution; depth of field will be added separately on the website. Elegant natural materials, sophisticated gentle atmosphere, believable translucent water, editorial fine-art realism that suits pearl-white and cornflower-blue koi. Fill the entire frame with the pond water and underwater bottom; no pond rim, no shore, no buildings, no lily flowers, no floating leaves, no typography, no borders, no graphic circle, no vignette, no giant focal object. Perfectly overhead, not an oblique landscape view. Background must remain very light and muted, with soft tonal variation but sufficient material detail to read as a real pond.

### Integration

pond.css adds a fixed, muted, blurred full-viewport pond environment behind every section. Two progressively feathered local image layers beneath the fish give sharp detail near the orbit and a softer transition outward. The masks alter alpha, not the artwork. There is no hard disk edge and no additional background motion. Existing fish geometry and timing are unchanged. All existing strings remain unchanged. Prototype only; no production tokens or app files changed.
