# Swiatlocien - free 3D lighting reference tool for artists (head, skull, sphere)

**Free, open-source 3D lighting reference tool that runs online in your browser.**
A head lighting reference and 3D head reference for drawing and painting: light a head, a skull or a sphere
the way you want, see the light and shadow shapes (chiaroscuro), switch to a value study or to the planes of the head,
pick the colors of light, halftone, core shadow and reflected light, and paste the render straight into Photoshop.

**Live demo: [swiatlocien.czurak.ai](https://swiatlocien.czurak.ai)** - no account, no install, works on desktop, tablet and phone.
Interface in Polish ("swiatlocien" = Polish for chiaroscuro / light and shadow).

![3D head lighting reference: realistic head scan with warm key light and teal reflected light](docs/screenshot-color.jpg)

## What you can use it for

- **Portrait lighting practice** - Rembrandt, loop, butterfly, side light, top light, under light, backlight.
- **Value study (notan)** - 2-5 tone light and shadow shapes before you paint.
- **Planes of the head** - an Asaro-style planar head, or any head turned into flat planes, under any light.
- **Color study** - colors of light, halftone, core shadow, reflected light and cast shadow, ready to pick.
- **Quick reference for a painting** - set the light, export PNG or copy it into Photoshop as a layer.

## Why

Drawing a head from imagination is hard because you have to guess where the light ends and the shadow begins,
and what color the shadow picks up from the surroundings. Photo references never have exactly the light you need.
This tool gives you a 3D head under a light you control, plus a simplified "value study" view of the same pose,
so you can study the big shadow shapes before you paint.

It was built for an illustrator who asked for "a Photoshop plugin or a website with sliders: a head,
a sphere, light and shadow, colored reflected light". Plugins like that cost 30-40 EUR a month, so she got her own
browser tool instead - read the [case study on czurak.ai](https://czurak.ai/projekty/swiatlocien/).

## Features

- **10 models:** realistic head scan, head with open eyes, female and male busts, stylized head,
  head and skull built from simple forms, planar head, skull, sphere.
- **Lights:** key light, reflected (bounce) light with its own color, rim / back light, cast shadows with adjustable softness.
- **Lighting presets:** Rembrandt, loop, butterfly (Paramount), side, top, under, backlight, flat.
- **Value study (notan):** 2-5 tone light and shadow shapes, and a side-by-side view (color + values).
- **Planes of the head 3D model:** turn any head into flat planes with one button (Asaro-head style), with a slider for plane size.
- **Construction lines** on the form.
- **Automatic palette:** light, halftone, core shadow, reflected light, cast shadow - with HEX / RGB / HSB codes.
- **Color picker (eyedropper)** on the render and a custom HSB color wheel.
- **Export:** PNG (optionally transparent, 2x, with the palette strip) or copy to clipboard and paste (Ctrl+V) in Photoshop.
- **Saved setups** in the browser and as JSON files.
- **Private by design:** a static site - no backend, no accounts, no tracking; settings stay in your browser (localStorage).

![Value study tool: color render next to a two-tone light and shadow (notan) study of the same head](docs/screenshot-side-by-side.jpg)

![Planes of the head 3D model: planar head with warm key light and teal reflected light](docs/screenshot-planes.jpg)

## Tech stack

- [three.js](https://threejs.org/) (WebGL) for rendering, lights and shadows.
- [meshoptimizer](https://github.com/zeux/meshoptimizer) (WebAssembly) in a Web Worker for the "planes" simplification.
- [Vite](https://vitejs.dev/) build, plain JavaScript, no framework.
- Models prepared with a Blender script (`tools/bl_export.py`) and `gltfpack` (geometry only, simplified).
- Hosting: static files behind Caddy (`deploy/Caddyfile.swiatlocien`).

## Run locally

Requires Node.js 18+.

    make install
    make dev        # http://127.0.0.1:5180
    make build      # static files in dist/

`make deploy` builds and uploads `dist/` over rsync (`tools/deploy.sh`, host and path via `DEPLOY_HOST` / `DEPLOY_DIR`).

## Licenses

**Code:** [MIT](LICENSE) - Copyright (c) 2026 Kamil Czurak.

**3D models** are third-party works under their own licenses (full text: [`public/THIRD_PARTY_LICENSES.txt`](public/THIRD_PARTY_LICENSES.txt)):

- `LeePerrySmith.glb`, `LeePerrySmith_normal.jpg` - "Infinite, 3D Head Scan" by Lee Perry-Smith ([ir-ltd.net](http://www.ir-ltd.net/)),
  [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), based on a work at triplegangers.com.
  Unmodified files from the [three.js repository](https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/LeePerrySmith).
  The author credit is shown in the app footer and must stay there.
- `skull.glb` - "Skull" by Vladimir Petkovic, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/),
  from [KhronosGroup glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ScatteringSkull);
  geometry only, simplified with gltfpack.
- `head_realistic`, `head_stylized`, `bust_female`, `bust_male`, `planar_head`, `planar_skull` -
  [Human Base Meshes](https://download.blender.org/demo/asset-bundles/human-base-meshes/) v1.4.1 by Blender Studio
  and the Blender community, CC0 1.0 ("All provided assets are public domain under the CC0 license").
  Exported as geometry only with `tools/bl_export.py`, simplified with gltfpack.
  Also credited as a precaution: Blender Foundation | cloud.blender.org.

**Libraries:** three.js (MIT), meshoptimizer (MIT), Vite (MIT, build only).

## Po polsku

**Światłocień** to darmowe narzędzie do nauki światłocienia w przeglądarce i model głowy 3D do rysowania. Ustawiasz światło na głowie, czaszce
albo kuli, widzisz plamy światła i cienia (2-5 tonów), płaszczyzny głowy, światło odbite w kolorze otoczenia
i gotową paletę: światło, półton, cień własny, odbicie, cień rzucany. Obraz zapisujesz jako PNG albo kopiujesz
i wklejasz w Photoshopie. Bez konta i bez instalacji: [swiatlocien.czurak.ai](https://swiatlocien.czurak.ai).
Jak powstało i dlaczego zamiast wtyczki w abonamencie: [case study na czurak.ai](https://czurak.ai/projekty/swiatlocien/).

## Author

Made by **Kamil Czurak** - backend and AI developer (PHP / Laravel, AI integrations, web apps).
Need a custom tool, a 3D view in the browser or an AI feature in your product? [czurak.ai](https://czurak.ai)
