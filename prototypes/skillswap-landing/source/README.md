# SkillSwap exchange — model source

This folder holds the editable Blender source for the standalone SkillSwap landing. Web exports live in `../models/`. The initial geometry was reconstructed from the supplied fictional illustration. In the current S01 version Arsen teaches Python and wants to learn Figma, and Aisha teaches Figma and wants to learn Python. The Aisha card retains `profile_aida` as its scene node name for compatibility with the original choreography.

Reference: `../assets/reference.png` (user-supplied existing generated image `exec-f3947596-f930-4741-969d-ed31b43ecca0.png`). No image-to-3D service or copied third-party mesh is used. The reconstruction is original geometry, authored using Blender's Python API. A single image does not determine hidden surfaces; those are approximations.

The web renderer uses a local, pinned subset of Three.js 0.181.2 (MIT) from https://registry.npmjs.org/three/-/three-0.181.2.tgz. Its complete license notice is retained at `../vendor/LICENSE`; package version metadata at `../vendor/package.json`. The library supplies glTF loading, PBR rendering and environment lighting. The standalone pages import the vendored files directly.

For runtime setup, editable assets and integration mappings see [LANDING_HANDOFF.md](../LANDING_HANDOFF.md).
