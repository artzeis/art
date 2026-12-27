---
name: frontenddesign
description: Design and polish front-end pages so they look distinctive and finished rather than generic. Use when asked to design, restyle, polish or redesign a web page, section or component, especially the ArtZ Designs site in artz-designs/.
---

# Front-end design

Make pages that look deliberately designed, with a clear point of view, and that work on every screen size.

## 1. Understand before styling
- Read the page's HTML, CSS and JS first. For the ArtZ site, the pages are plain HTML with the header and footer repeated in each file: change shared parts in every page, and keep `js/projects.js` as the data source.
- The ArtZ site has a 3D layer (`js/garden3d.js`) that switches on with `<html class="has-3d">`. Check changes both with WebGL and without it (the regular layout must still work), and with reduced motion.
- Name the goal in one line: who looks at this page, and what they should feel or do.
- If the request is vague ("make it nicer"), pick the weakest part of the page and fix that first.

## 2. Keep to the house style (ArtZ Designs)
- Look: modern organic, solarpunk meets elegant ornament. Natural materials, sunlight, vines, fine linework, arches.
- Colors: use the CSS tokens in `css/style.css` (`--bg`, `--paper`, `--ink`, `--gold`, `--landscape`, `--stages`, `--interiors`, `--festival`). Add a new token rather than a one-off hex value.
- Type: Fraunces for headings, Jost for body text, Cinzel for small uppercase labels. Never more than these three.
- Texture: the faded greyscale stone and moss layers stay subtle. Never let them reduce text contrast.
- Ornament: reuse the existing SVG dividers, sun rosette and arch shapes before inventing new ones.

## 3. Design principles
- **Hierarchy:** one clear focal point per section. Size, weight and space do the work before color does.
- **Spacing:** use a consistent scale (for example 8, 12, 16, 24, 36, 56, 84 px) and `clamp()` for fluid section padding.
- **Rhythm:** alternate dense and airy sections. Photos should get room to breathe.
- **Restraint:** pick one or two memorable touches per page (a reveal, an arch frame, a hover). Don't animate everything.
- **Photos first:** this is a portfolio. Crops, aspect ratios and image quality matter more than decoration.
- **Copy:** short, warm, concrete. Labels are nouns, buttons are verbs.

## 4. Motion
- Use transforms and opacity only, with ease-out curves of 0.3 to 0.9 s.
- Always respect `prefers-reduced-motion`.

## 5. Accessibility and responsiveness
- Text contrast at least 4.5:1 (3:1 for large headings). Visible focus styles on every control.
- Semantic HTML: real buttons, labels on form fields, alt text on images, one `h1` per page.
- Check at 390 px (phone), about 1100 px (tablet or small laptop) and 1400 px (desktop). No horizontal scroll and a 16 px minimum side gutter.
- Tap targets at least 44 px.

## 6. Verify
- Serve the site locally (`python3 -m http.server` in `artz-designs/`) and screenshot each changed page at the three widths with Playwright.
- Look at the screenshots yourself before calling the work done, and check the browser console for errors.
- Keep the change focused: list what changed and why in a few short lines.
