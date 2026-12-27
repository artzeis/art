# ArtZ Designs — Portfolio Website

Live at **https://artzeis.github.io/art/** (redeploys automatically on every push to `master`).

A static portfolio site (no build step) with a home page and four gallery pages:

| Page | File | Image folder | Data key |
|---|---|---|---|
| Stages & Installations | `stages-installations.html` | `images/installations/` | `installations` |
| Landscape Design | `landscape-design.html` | `images/landscape/` | `landscape` |
| Interior Design | `interior-design.html` | `images/interiors/` | `interiors` |
| Indoors Outdoors | `indoors-outdoors.html` | `images/indoors-outdoors/` | `indoorsoutdoors` |

The pages are plain HTML: the header and footer are repeated in each file, so change them in every page.

## Adding images
1. Put the image in the right folder under `images/`.
2. Add an entry in `js/projects.js`:
   ```js
   { src: "images/stages/main-stage.jpg", title: "Main Stage", caption: "Short description", year: "2025" },
   ```
3. Optionally set `cover` for a category to choose its image on the home page. The same image shows inside
   that page's arch in the 3D garden.

Until a category has images it shows "Image coming soon" placeholders. Clicking an image opens a full-screen
viewer (arrow keys / swipe to move between images, Esc to close).

## The 3D garden

The home page is a walk through a 3D garden (`js/garden3d.js`, built on three.js r170 from the jsDelivr CDN):
a stone plaza with one arch per portfolio page, each showing that page's cover photo. Scrolling moves the camera
from the hero to the overview, to each arch in turn, then to About and Contact, while the light goes from morning
to dusk. Clicking an arch or its card flies through it to the page. On each portfolio page the first screen
frames that page's arch, and scrolling carries you through it into the projects. Project photos tilt toward the
mouse.

- Camera stops come from the `data-cam` attributes in `index.html` (`hero`, `overview`, `arch-0`…`arch-3`,
  `about`, `contact`). Their poses, time of day and sun position are in `FIXED` and `buildKeys()` in `garden3d.js`.
- It is an enhancement only. The page gets `class="has-3d"` before it paints, and the 3D layout rules in
  `css/style.css` hang off that class. If WebGL is missing, the CDN can't be reached or the script fails, the
  class is removed and the regular 2D site shows.
- People who ask their device for reduced motion get still camera stops, no fly-throughs and no ambient motion.
- Phones and slower machines get a lighter scene: no shadows, fewer plants.

## Contact details
Edit the placeholder email, Instagram and location in the Contact section of `index.html`.

## Preview locally
```bash
cd artz-designs
python3 -m http.server 8000   # open http://localhost:8000
```

## Client proposals (3D model, estimate, rendering)

1. A client sends photos of their space, a description and reference photos from **Start a Project**.
2. Model the design in your 3D tool (SketchUp, Blender, Rhino, Fusion…) and export it as `.glb` into `models/`.
3. Put their photos and your renderings in `images/proposals/<id>/`. The rendering should match the angle of one of their photos so the before/after slider lines up.
4. Add an entry to `js/proposals.js` (copy the `sample` block) with the cost lines. Subtotals, contingency, tax and total are calculated for you.
5. Send them `proposal.html?p=<id>`. They can turn the model, place it in their space with AR on a phone, print the estimate as a PDF, and approve or ask for changes.

Proposal links are unlisted and hidden from search engines, but anyone with the link can open them. Use ids that are hard to guess.
The 3D viewer is Google's model-viewer 3.5.0 (BSD-3-Clause), bundled in `js/vendor/`.
