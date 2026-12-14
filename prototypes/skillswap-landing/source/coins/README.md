# SkillCoin artwork · Satin Pearl and archived finishes

The coin is a tactile representation of a mutual commitment. Both raised koi use the same `../identity/koi-a.svg` curves as the approved Open Pages mark. The silver lip follows each silhouette. The central opening and fishtail breaks stay clear at product illustration size. The reverse uses the independent `sc-relief.svg` monogram. The broad rolled edge and slim channel convey depth with a continuous surface.

| Finish | Front | Back | Design role |
| --- | --- | --- | --- |
| A · Satin Pearl | [Front](../../site/assets/coins/a-front.webp) | [Back](../../site/assets/coins/a-back.webp) | Slate and silver tooling, cobalt and warm enamel. Approved for the landing exchange. |
| B · Glazed Ink | [Front](b-front.webp) | [Back](b-back.webp) | Dark steel, ice blue and bone enamel. Higher contrast against a pale stage. |
| C · Brushed Honey | [Front](c-front.webp) | [Back](c-back.webp) | Quiet warm alloy and darker enamel. Closest to a conventional medal. |

[Edge detail](a-edge.webp) shows the profile of A at an oblique angle. Plates are transparent WebP at 768 px for A and 576 px for B/C. The front and back use matched studio lighting and mirrored camera attitudes.

## Edit and export

- [skillcoin.blend](../skillcoin.blend) contains the editable Bezier relief, geometry, studio cameras/lights, and all three material sets. The saved scene displays A.
- [skillcoin-materials.json](../skillcoin-materials.json) records palette, metalness and roughness for each finish. [satin-grain.png](satin-grain.png) is the seamless grayscale microtexture used as height, packed into the Blender file for portability. Keep it in the non-color data space.
- [skillcoin.glb](../../site/models/skillcoin.glb) exports A using glTF PBR materials and lower-resolution curves. [Finish B](../model-parts/skillcoin-b.glb) and [finish C](../model-parts/skillcoin-c.glb) use the same mesh with their own material sets. It omits the studio and the microtexture. Key geometry dimensions are `3.302` diameter and `.400` body thickness, with a little extra depth for the relief. The model is centered at the origin, `X` goes right, `Y` up and the obverse faces `+Z`. A half-turn about `Y` shows the upright reverse.
- [skillcoin-flat.svg](../identity/skillcoin-flat.svg) is the wallet variant. Pair it with the visible balance and a text status in the application. [skillcoin-sc.svg](../identity/skillcoin-sc.svg) is the small reverse option.

Rebuild locally with Blender 5.2 from the handoff directory.

```sh
blender --background --factory-startup --python-exit-code 1 --python source/build_skillcoin.py
```

Add `-- --export-only` for the native source, GLB and material settings alone. Add `-- --only a` to recreate the plates for a single finish. The script uses local programmatic geometry and vector imports.
