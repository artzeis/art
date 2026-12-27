/* ==========================================================
   ArtZ Designs — 3D garden  (three.js r170)

   Home page: a sunlit stone plaza ringed by four arches, one for
   each portfolio page. Every arch is a window into that page's
   work. Scrolling walks from arch to arch and through the day,
   from morning light to lanterns at dusk. Click an arch, or its
   card, to step through it.

   Portfolio pages: the page's own arch fills the first screen and
   scrolling carries you through it into the projects.

   This is an enhancement: <html class="has-3d"> switches on the 3D
   layout, and if WebGL or this script can't run, the class is
   removed and the regular layout comes back.
   ========================================================== */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";

const root = document.documentElement;

function disable(reason) {
  root.classList.remove("has-3d", "scene-ready", "leaving");
  const c = document.querySelector("canvas.garden3d");
  if (c) c.remove();
  if (reason) console.warn("ArtZ 3D garden is off:", reason);
}

try {
  start();
} catch (err) {
  disable(err);
}

function start() {
  const ORDER = ["installations", "landscape", "interiors", "indoorsoutdoors"];
  const PAGES = ["stages-installations.html", "landscape-design.html", "interior-design.html", "indoors-outdoors.html"];
  const ACCENT = [0xc2553a, 0x4f7a3a, 0xa2702f, 0x1f5c5e];

  const grid = document.querySelector(".categories");
  const gallery = document.querySelector(".gallery[data-category]");
  const mode = grid ? "home" : gallery ? "portal" : "";
  const focus = gallery ? ORDER.indexOf(gallery.dataset.category) : -1;
  if (!mode || (mode === "portal" && focus < 0) || !window.WebGLRenderingContext || !root.classList.contains("has-3d")) return disable();

  const media = (q) => !!(window.matchMedia && window.matchMedia(q).matches);
  const reduced = media("(prefers-reduced-motion: reduce)");
  const fine = media("(hover: hover) and (pointer: fine)");
  const low = !fine || (navigator.hardwareConcurrency || 8) <= 4;

  /* ---------- small helpers ---------- */
  let seed = 1226;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rr = (a, b) => a + (b - a) * rand();
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const V2 = (x, y) => new THREE.Vector2(x, y);
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const UP = V3(0, 1, 0);
  const col = (hex) => new THREE.Color(hex);
  const grey = (l) => new THREE.Color().setRGB(l, l, l * 0.985, THREE.SRGBColorSpace);
  const WHITE = new THREE.Color(1, 1, 1);
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const fbm = (x, y) => vnoise(x, y) * 0.5 + vnoise(x * 2.03, y * 2.03) * 0.25 + vnoise(x * 4.1, y * 4.1) * 0.125 + vnoise(x * 8.3, y * 8.3) * 0.0625;
  const groundY = (x, z) => {
    const r = Math.hypot(x, z);
    return (fbm(x * 0.06 + 3.1, z * 0.06 - 7.3) - 0.5) * 5 * smooth(17, 46, r) + smooth(34, 120, r) * 15;
  };

  // Give a geometry a flat vertex colour so many parts can share one mesh
  function paint(geo, color) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    const n = g.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = color.r; arr[i * 3 + 1] = color.g; arr[i * 3 + 2] = color.b; }
    g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    return g;
  }
  function merge(list) {
    let n = 0;
    for (const g of list) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), clr = new Float32Array(n * 3);
    let o = 0;
    for (const g of list) {
      pos.set(g.attributes.position.array, o * 3);
      nor.set(g.attributes.normal.array, o * 3);
      clr.set(g.attributes.color.array, o * 3);
      o += g.attributes.position.count;
      g.dispose();
    }
    const m = new THREE.BufferGeometry();
    m.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    m.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    m.setAttribute("color", new THREE.BufferAttribute(clr, 3));
    m.computeBoundingSphere();
    return m;
  }
  function meshOf(geo, mat, shadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  }
  function lens(r0, r1, half) {   // a pointed petal lying along +x
    const s = new THREE.Shape(), m = (r0 + r1) / 2;
    s.moveTo(r0, 0);
    s.quadraticCurveTo(m, half * 2, r1, 0);
    s.quadraticCurveTo(m, -half * 2, r0, 0);
    return s;
  }
  function pointInPoly(pts, x, y) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }

  /* ---------- renderer, scene, camera ---------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const canvas = renderer.domElement;
  canvas.className = "garden3d";
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.opacity = "0";
  document.body.prepend(canvas);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); alive = false; disable("WebGL context lost"); });

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xf4eedf, 30, 125);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 900);
  const time = { value: 0 };

  /* ---------- textures ---------- */
  function canvasTex(w, h, draw, repeat) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  const glowTex = canvasTex(128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.22, "rgba(255,255,255,.5)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, w);
  });
  const woodTex = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = "#c08a57";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 80; i++) {
      const x0 = rand() * w, amp = rr(2, 9), ph = rand() * 6.28;
      g.strokeStyle = `rgba(86,48,22,${rr(0.05, 0.2).toFixed(2)})`;
      g.lineWidth = rr(0.6, 2.6);
      for (const dx of [-w, 0, w]) {
        g.beginPath();
        for (let y = 0; y <= h; y += 8) {
          const x = x0 + dx + Math.sin(y * ((Math.PI * 2) / h) + ph) * amp + Math.sin(y * ((Math.PI * 8) / h) + ph * 2) * 1.5;
          if (y === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
    }
  }, true);
  woodTex.repeat.set(1.4, 0.7);
  const blankTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  blankTex.needsUpdate = true;

  /* ---------- materials ---------- */
  const sway = (strength) => (shader) => {   // gentle wind for instanced plants
    shader.uniforms.uTime = time;
    shader.vertexShader = "uniform float uTime;\n" + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = vec3(instanceMatrix[3]);
        float sw = sin(uTime * 1.3 + ip.x * 0.37 + ip.z * 0.23);
        transformed.x += sw * ${strength.toFixed(3)} * max(position.y + 1.0, 0.0);
        transformed.z += cos(uTime * 1.1 + ip.z * 0.31) * ${(strength * 0.6).toFixed(3)} * max(position.y + 1.0, 0.0);
      #endif`);
  };
  const MAT = {
    wood: new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTex, roughness: 0.72 }),
    amber: new THREE.MeshStandardMaterial({ color: 0xe6b277, map: woodTex, roughness: 0.6 }),
    teal: new THREE.MeshStandardMaterial({ color: 0x2f6f6b, roughness: 0.55 }),
    spikeDark: new THREE.MeshStandardMaterial({ color: 0x7a4a28, roughness: 0.7 }),
    spikeLight: new THREE.MeshStandardMaterial({ color: 0xdcb07a, roughness: 0.65 }),
    canopy: new THREE.MeshStandardMaterial({ color: 0x6aa08c, metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd8aa45, metalness: 0.7, roughness: 0.3, emissive: 0x3a2406 }),
    stone: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, side: THREE.DoubleSide }),
    flower: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
    vine: new THREE.MeshStandardMaterial({ color: 0x3d5a2c, roughness: 0.85 }),
    cord: new THREE.MeshBasicMaterial({ color: 0x3a3026 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.95 }),
    foliage: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }),
    grass: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }),
  };
  MAT.foliage.onBeforeCompile = sway(0.035);
  MAT.foliage.customProgramCacheKey = () => "sway-foliage";
  MAT.grass.onBeforeCompile = sway(0.09);
  MAT.grass.customProgramCacheKey = () => "sway-grass";
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xf4ead2, toneMapped: false });
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffc66e, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const LAMP_OFF = col(0xc9a96e), LAMP_ON = new THREE.Color(1.6, 1.05, 0.5);

  /* ---------- light & sky ---------- */
  const hemi = new THREE.HemisphereLight(0xfff6e3, 0x6b8a4e, 1.1);
  const sun = new THREE.DirectionalLight(0xfff1cc, 2.6);
  sun.castShadow = renderer.shadowMap.enabled;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 90 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun, sun.target);

  // Soft image-based light from a warm sky, so wood and gold read well
  {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = new THREE.Scene();
    const g = new THREE.SphereGeometry(10, 32, 16), p = g.attributes.position, cols = [];
    const top = col(0xdfeee8), mid = col(0xfff3da), bot = col(0x6f7d52), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 10;
      if (y > 0) c.lerpColors(mid, top, Math.pow(y, 0.6)); else c.lerpColors(mid, bot, Math.min(1, -y * 3));
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    env.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const blob = new THREE.Mesh(new THREE.SphereGeometry(1.3, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.3, 4) }));
    blob.position.set(-5, 6, 4);
    env.add(blob);
    scene.environment = pmrem.fromScene(env, 0.035).texture;
    scene.environmentIntensity = 0.8;
    pmrem.dispose();
  }

  const skyU = {
    uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uBottom: { value: new THREE.Color() },
    uSunDir: { value: V3(0, 0.25, -1).normalize() }, uSunColor: { value: new THREE.Color() },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 48, 24), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uTop, uHorizon, uBottom, uSunColor; uniform vec3 uSunDir; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = d.y >= 0.0 ? mix(uHorizon, uTop, pow(smoothstep(0.0, 0.62, d.y), 0.75)) : mix(uHorizon, uBottom, smoothstep(0.0, 0.2, -d.y));
        float s = max(dot(d, normalize(uSunDir)), 0.0);
        c += uSunColor * (pow(s, 6.0) * 0.22 + pow(s, 40.0) * 0.35);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);

  /* ---------- ground ---------- */
  {
    const size = 300, seg = low ? 110 : 170;
    const g = new THREE.PlaneGeometry(size, size, seg, seg);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, cols = new Float32Array(p.count * 3);
    const moss = col(0x5b7d42), meadow = col(0x93a462), deep = col(0x3f6232), dry = col(0xb3a96d), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
      p.setY(i, groundY(x, z) - (r < 8 ? 0.02 : 0));
      c.copy(moss).lerp(deep, smooth(0.45, 0.75, fbm(x * 0.21, z * 0.21)) * 0.6);
      c.lerp(meadow, smooth(14, 50, r) * 0.75);
      c.lerp(dry, smooth(0.6, 0.85, fbm(x * 0.06 + 3.1, z * 0.06 - 7.3)) * smooth(20, 60, r) * 0.5);
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    g.computeVertexNormals();
    const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    ground.receiveShadow = true;
    scene.add(ground);
  }

  /* ---------- stone plaza (greyscale fieldstone) ---------- */
  function stoneFrom(pts, h, color) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: h, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.022, bevelSegments: 1 });
    g.rotateX(-Math.PI / 2);
    return paint(g, color);
  }
  function sectorStone(r0, r1, a0, a1, h, color) {
    const pts = [], segs = Math.max(2, Math.ceil(((a1 - a0) * r1) / 0.16));
    for (let i = 0; i <= segs; i++) { const a = a0 + ((a1 - a0) * i) / segs, q = r1 + rr(-0.012, 0.012); pts.push(V2(Math.cos(a) * q, Math.sin(a) * q)); }
    for (let i = segs; i >= 0; i--) { const a = a0 + ((a1 - a0) * i) / segs, q = r0 + rr(-0.012, 0.012); pts.push(V2(Math.cos(a) * q, Math.sin(a) * q)); }
    return stoneFrom(pts, h, color);
  }
  function flagstone(x, z, rad, color) {
    const pts = [], a0 = rand() * 6.28;
    for (let i = 0; i < 9; i++) { const a = a0 + (i / 9) * Math.PI * 2, q = rad * rr(0.78, 1.08); pts.push(V2(Math.cos(a) * q, Math.sin(a) * q)); }
    const g = stoneFrom(pts, rr(0.06, 0.09), color);
    g.translate(x, 0, z);
    return g;
  }
  const ARCH_R = 9.2, ANG = [-63, -21, 21, 63].map((d) => (d * Math.PI) / 180);
  {
    const parts = [];
    const med = new THREE.CylinderGeometry(1.12, 1.16, 0.12, 48);
    med.translate(0, 0.06, 0);
    parts.push(paint(med, grey(0.82)));
    let r = 1.22;
    const widths = [0.5, 0.56, 0.6, 0.64, 0.66, 0.68, 0.7, 0.72, 0.74, 0.76];
    for (let k = 0; r < 7.3; k++) {
      const w = widths[Math.min(k, widths.length - 1)], mid = r + w / 2;
      const n = Math.max(10, Math.round((Math.PI * 2 * mid) / rr(0.85, 1.05)));
      const off = rand() * Math.PI * 2, gap = 0.05 / mid;
      for (let i = 0; i < n; i++) {
        const a0 = off + (i / n) * Math.PI * 2 + gap, a1 = off + ((i + 1) / n) * Math.PI * 2 - gap;
        parts.push(sectorStone(r + 0.03, r + w - 0.03, a0, a1, rr(0.07, 0.12), grey(rr(0.46, 0.76))));
      }
      r += w;
    }
    for (let z = 7.9; z < 26; z += rr(0.9, 1.05)) parts.push(flagstone(Math.sin(z * 0.3) * 0.7, z, 0.44, grey(rr(0.5, 0.72))));
    for (const a of ANG) for (const q of [7.85, 8.6]) parts.push(flagstone(q * Math.sin(a), -q * Math.cos(a), 0.36, grey(rr(0.5, 0.72))));
    const plaza = new THREE.Mesh(merge(parts), MAT.stone);
    plaza.receiveShadow = true;
    scene.add(plaza);

    // brass sun inlaid in the centre stone
    const inlay = [];
    const ringG = new THREE.TorusGeometry(0.78, 0.022, 6, 96);
    ringG.rotateX(Math.PI / 2); ringG.translate(0, 0.125, 0);
    inlay.push(paint(ringG, WHITE));
    const dot = new THREE.CylinderGeometry(0.16, 0.16, 0.02, 24);
    dot.translate(0, 0.125, 0);
    inlay.push(paint(dot, WHITE));
    for (let i = 0; i < 16; i++) {
      const b = new THREE.BoxGeometry(0.035, 0.012, i % 2 ? 0.28 : 0.46);
      b.translate(0, 0.126, 0.25 + (i % 2 ? 0.14 : 0.23));
      b.rotateY((i / 16) * Math.PI * 2);
      inlay.push(paint(b, WHITE));
    }
    scene.add(meshOf(merge(inlay), MAT.gold, false));
  }

  /* ---------- arches ---------- */
  const arches = [];
  const lanterns = [];
  const leafGeo = (() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(0.055, 0.07, 0, 0.15);
    s.quadraticCurveTo(-0.055, 0.07, 0, 0);
    return new THREE.ShapeGeometry(s, 5);
  })();
  const flowerGeo = (() => {
    const parts = [];
    for (let k = 0; k < 5; k++) {
      const pe = new THREE.SphereGeometry(1, 7, 5);
      pe.scale(0.032, 0.013, 0.02);
      pe.translate(0.034, 0, 0);
      pe.rotateY((k / 5) * Math.PI * 2);
      parts.push(paint(pe, WHITE));
    }
    const c = new THREE.SphereGeometry(0.019, 8, 6);
    c.translate(0, 0.006, 0);
    parts.push(paint(c, WHITE));
    return merge(parts);
  })();
  const stemGeo = new THREE.CylinderGeometry(0.006, 0.009, 1, 4);
  stemGeo.translate(0, 0.5, 0);
  const blobGeo = (() => {   // a lumpy sphere for canopies, bushes and moss
    const g = new THREE.SphereGeometry(1, 18, 12), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = 1 + 0.16 * Math.sin(x * 3.1 + y * 1.7) * Math.sin(y * 2.3 + z * 2.9) + 0.07 * Math.sin(z * 5.3 + x * 4.1);
      p.setXYZ(i, x * k, y * k, z * k);
    }
    g.computeVertexNormals();
    return g;
  })();
  const LEAF_COLORS = [0x4f7a3a, 0x5f8f45, 0x6f9a4e, 0x3d6a30, 0x86a65a].map(col);
  const GREENS = [0x4f7a3a, 0x5f8f45, 0x6f9a4e, 0x3d6a30, 0x7d9c50, 0x8aa45a, 0x56803f];
  const BLOOMS = [0xf2e3b3, 0xe8c873, 0xc2553a, 0xe9a5a0, 0xfbf7ec];
  const dummy = new THREE.Object3D();

  function arcPts(cx, cy, r, a0, a1, n) {
    const out = [];
    for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; out.push(V2(cx + Math.cos(a) * r, cy + Math.sin(a) * r)); }
    return out;
  }
  // Outline of an arch opening (or its outer edge when off > 0), from the left foot, up and over, to the right foot
  function profile(type, w, hs, off, opt = {}) {
    const h = w / 2, pts = [V2(-h - off, 0)];
    if (type === "round") {
      pts.push(...arcPts(0, hs, h + off, Math.PI, 0, 44));
    } else if (type === "pointed") {
      const R = w * (opt.k || 1), cl = R - h, r = R + off, top = Math.acos(-cl / r);
      pts.push(...arcPts(cl, hs, r, Math.PI, top, 26));
      pts.push(...arcPts(-cl, hs, r, Math.PI - top, 0, 26).slice(1));
    } else {   // ogee: two S-curves meeting in a point
      const rise = (opt.rise || 1.6) + off * 1.3, hw = h + off;
      const bez = (p0, p1, p2, p3) => {
        const out = [];
        for (let i = 0; i <= 30; i++) {
          const t = i / 30, u = 1 - t;
          out.push(V2(u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
            u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y));
        }
        return out;
      };
      const L = bez(V2(-hw, hs), V2(-hw, hs + rise * 0.62), V2(-hw * 0.08, hs + rise * 0.5), V2(0, hs + rise));
      pts.push(...L, ...L.map((p) => V2(-p.x, p.y)).reverse().slice(1));
    }
    pts.push(V2(h + off, 0));
    return pts;
  }
  function topAt(pts, x) {
    let best = 0;
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1];
      if (a.x !== b.x && (a.x - x) * (b.x - x) <= 0) best = Math.max(best, a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x));
    }
    return best;
  }
  function frame(outer, inner, depth, mat) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([...outer, ...inner.slice().reverse()]),
      { depth, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2 });
    g.translate(0, 0, -depth / 2);
    return meshOf(g, mat);
  }
  function trim(pts2D, z, radius) {
    const curve = new THREE.CatmullRomCurve3(pts2D.map((p) => V3(p.x, p.y, z)), false, "centripetal");
    return meshOf(new THREE.TubeGeometry(curve, 180, radius, 6, false), MAT.gold, false);
  }
  function sunFinial(scale) {
    const parts = [];
    const disc = new THREE.CylinderGeometry(0.17, 0.17, 0.05, 28);
    disc.rotateX(Math.PI / 2);
    parts.push(paint(disc, WHITE));
    parts.push(paint(new THREE.TorusGeometry(0.255, 0.016, 6, 40), WHITE));
    for (let k = 0; k < 12; k++) {
      const len = k % 2 ? 0.1 : 0.17, b = new THREE.BoxGeometry(0.03, len, 0.03);
      b.translate(0, 0.3 + len / 2, 0);
      b.rotateZ((k / 12) * Math.PI * 2 - Math.PI / 2);
      parts.push(paint(b, WHITE));
    }
    const m = meshOf(merge(parts), MAT.gold);
    m.scale.setScalar(scale);
    return m;
  }
  function stem(y0, y1) {
    const m = meshOf(new THREE.CylinderGeometry(0.035, 0.05, y1 - y0, 8), MAT.gold);
    m.position.y = (y0 + y1) / 2;
    return m;
  }
  const lampGeo = new THREE.SphereGeometry(0.066, 14, 10).scale(1, 1.25, 1);
  function addLantern(a, x, top, len) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, len, 4), MAT.cord);
    cord.position.set(x, top - len / 2, 0);
    const bulb = new THREE.Mesh(lampGeo, lampMat);
    bulb.position.set(x, top - len - 0.08, 0);
    const glow = new THREE.Sprite(glowMat);
    glow.position.copy(bulb.position);
    glow.scale.setScalar(0.001);
    a.group.add(cord, bulb, glow);
    lanterns.push(glow);
  }
  function addVine(a, pts2D, t0, t1, depth, phase, blooms) {
    const base = new THREE.CatmullRomCurve3(pts2D.map((p) => V3(p.x, p.y, 0)), false, "centripetal");
    const N = 90, pts = [], outs = [];
    for (let i = 0; i <= N; i++) {
      const t = lerp(t0, t1, i / N), p = base.getPointAt(t), tg = base.getTangentAt(t);
      const nx = -tg.y, ny = tg.x;   // points away from the opening for a path drawn left to right
      const z = Math.sin((i / N) * Math.PI * 5 + phase) * (depth / 2 + 0.03);
      pts.push(V3(p.x + nx * 0.035, p.y + ny * 0.035, z));
      outs.push(V3(nx, ny, Math.sign(z) * 0.8).normalize());
    }
    a.group.add(meshOf(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N * 2, 0.022, 5, false), MAT.vine, false));
    for (let i = 2; i <= N; i++) {
      if (rand() < 0.35) continue;
      dummy.position.copy(pts[i]).addScaledVector(outs[i], 0.01);
      dummy.quaternion.setFromUnitVectors(UP, outs[i].clone().add(V3(rr(-0.6, 0.6), rr(-0.3, 0.6), rr(-0.6, 0.6))).normalize());
      dummy.rotateY(rr(0, Math.PI * 2));
      dummy.scale.setScalar(rr(0.75, 1.35));
      dummy.updateMatrix();
      a.leaves.push(dummy.matrix.clone());
      a.leafColors.push(pick(LEAF_COLORS));
      if (blooms && rand() < 0.16) {
        dummy.scale.setScalar(rr(0.7, 1.2));
        dummy.updateMatrix();
        a.flowers.push(dummy.matrix.clone());
        a.flowerColors.push(col(pick(blooms)));
      }
    }
  }
  function plantBed(a, x0, x1, z0, z1, n) {   // leaves and flowers around an arch's feet
    for (let k = 0; k < n; k++) {
      dummy.position.set(rr(x0, x1), rr(0.02, 0.12), rr(z0, z1));
      dummy.quaternion.setFromUnitVectors(UP, V3(rr(-0.7, 0.7), 1, rr(-0.7, 0.7)).normalize());
      dummy.rotateY(rr(0, 6.28));
      dummy.scale.setScalar(rr(1.2, 2.2));
      dummy.updateMatrix();
      a.leaves.push(dummy.matrix.clone());
      a.leafColors.push(pick(LEAF_COLORS));
      if (rand() < 0.45) {
        const fy = rr(0.2, 0.36);
        dummy.position.y = fy;
        dummy.rotation.set(rr(-0.25, 0.25), rr(0, 6.28), rr(-0.25, 0.25));
        dummy.scale.setScalar(rr(0.9, 1.4));
        dummy.updateMatrix();
        a.flowers.push(dummy.matrix.clone());
        a.flowerColors.push(col(pick(BLOOMS)));
        dummy.position.y = 0;
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, fy, 1);
        dummy.updateMatrix();
        a.stems.push(dummy.matrix.clone());
      }
    }
  }
  function finishArch(a) {
    if (a.leaves.length) {
      const m = new THREE.InstancedMesh(leafGeo, MAT.leaf, a.leaves.length);
      a.leaves.forEach((mx, k) => { m.setMatrixAt(k, mx); m.setColorAt(k, a.leafColors[k]); });
      a.group.add(m);
    }
    if (a.flowers.length) {
      const m = new THREE.InstancedMesh(flowerGeo, MAT.flower, a.flowers.length);
      a.flowers.forEach((mx, k) => { m.setMatrixAt(k, mx); m.setColorAt(k, a.flowerColors[k]); });
      a.group.add(m);
    }
    if (a.stems.length) {
      const m = new THREE.InstancedMesh(stemGeo, MAT.vine, a.stems.length);
      a.stems.forEach((mx, k) => m.setMatrixAt(k, mx));
      a.group.add(m);
    }
    if (a.blobs.length) {
      const m = new THREE.InstancedMesh(blobGeo, MAT.foliage, a.blobs.length);
      a.blobs.forEach((b, k) => {
        dummy.position.copy(b.p); dummy.rotation.set(0, rr(0, 6.28), 0); dummy.scale.copy(b.s); dummy.updateMatrix();
        m.setMatrixAt(k, dummy.matrix);
        m.setColorAt(k, col(pick(GREENS)));
      });
      m.castShadow = true;
      a.group.add(m);
    }
  }

  const PORTAL_VS = `
    uniform vec3 uCam;
    varying vec2 vPos;
    varying vec3 vRay;
    void main() {
      vPos = position.xy;
      vRay = position - uCam;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  // The photo sits a little way behind the opening, so it shifts as you move like a real view through a doorway
  const PORTAL_FS = `
    uniform sampler2D uMap;
    uniform vec2 uMin;
    uniform vec2 uSize;
    uniform float uAspect;
    uniform float uDepth;
    uniform float uReady;
    uniform float uHover;
    uniform float uGlow;
    uniform vec3 uTint;
    varying vec2 vPos;
    varying vec3 vRay;
    void main() {
      vec3 r = normalize(vRay);
      vec2 p = vPos + r.xy * (uDepth / max(-r.z, 0.3));
      vec2 uv = (p - uMin) / uSize;
      float box = uSize.x / uSize.y;
      if (uAspect > box) uv.x = (uv.x - 0.5) * box / uAspect + 0.5;
      else uv.y = (uv.y - 0.5) * uAspect / box + 0.5;
      uv = (uv - 0.5) / 1.22 + 0.5;
      vec3 img = texture2D(uMap, clamp(uv, 0.002, 0.998)).rgb;
      vec2 q = (vPos - (uMin + 0.5 * uSize)) / (0.5 * uSize);
      vec3 tint = mix(uTint * 0.7, uTint * 1.15, 0.5 + 0.5 * q.y);
      vec3 c = mix(tint, img, uReady);
      float edge = smoothstep(0.5, 1.08, length(q * vec2(1.0, 0.9)));
      c *= 1.0 - 0.42 * edge;
      c *= 0.95 + 0.2 * uHover + uGlow;
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`;
  function makePortal(shape, i) {
    const geo = new THREE.ShapeGeometry(shape, 24);
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const mat = new THREE.ShaderMaterial({
      vertexShader: PORTAL_VS, fragmentShader: PORTAL_FS,
      uniforms: {
        uMap: { value: blankTex }, uMin: { value: V2(bb.min.x, bb.min.y) }, uSize: { value: V2(bb.max.x - bb.min.x, bb.max.y - bb.min.y) },
        uAspect: { value: 1 }, uDepth: { value: 1.3 }, uReady: { value: 0 }, uHover: { value: 0 }, uGlow: { value: 0 },
        uTint: { value: col(ACCENT[i]) }, uCam: { value: new THREE.Vector3() },
      },
    });
    const m = new THREE.Mesh(geo, mat);
    m.userData.index = i;
    return m;
  }

  function newArch() {
    return { group: new THREE.Group(), leaves: [], leafColors: [], flowers: [], flowerColors: [], stems: [], blobs: [], size: null, center: null, portal: null, light: null, readyAt: 0 };
  }

  function buildArch(i) {
    if (i === 1) return moonGate();
    const a = newArch(), depth = 0.34, f = 0.3, w = 2.3, h = w / 2;
    const type = ["pointed", "", "ogee", "round"][i], hs = [2.05, 0, 2.15, 2.1][i], opt = { k: 1.15, rise: 1.6 };
    const inner = profile(type, w, hs, 0, opt), outer = profile(type, w, hs, f, opt);
    const apexIn = Math.max(...inner.map((p) => p.y)), apexOut = Math.max(...outer.map((p) => p.y));
    a.group.add(frame(outer, inner, depth, [MAT.wood, null, MAT.amber, MAT.teal][i]));
    a.portal = makePortal(new THREE.Shape(profile(type, w, hs, 0.04, opt)), i);
    a.group.add(a.portal);
    const inlay = profile(type, w, hs, 0.085, opt);
    a.group.add(trim(inlay, depth / 2 + 0.03, 0.017), trim(inlay, -depth / 2 - 0.03, 0.017));
    [-0.58, 0, 0.58].forEach((x, k) => addLantern(a, x, topAt(inner, x) - 0.03, [0.32, 0.55, 0.32][k] + (i === 2 ? 0.12 : 0)));
    const blooms = i === 3 ? [0xf2e3b3, 0xe9a5a0] : null;
    addVine(a, outer, 0, 0.5, depth, 0.3, blooms);
    addVine(a, outer, 1, i === 0 ? 0.62 : 0.55, depth, 2.1, blooms);
    plantBed(a, -h - f - 0.6, -h + 0.1, -0.5, 0.7, 22);
    plantBed(a, h - 0.1, h + f + 0.6, -0.5, 0.7, 22);
    let top = apexOut, width = w + 2 * f + 0.4;

    if (i === 0) {   // Stages & Installations: a crown of inlaid spikes, like a festival stage facade
      const crown = outer.filter((p) => p.y >= hs - 1e-6);
      const path = new THREE.CatmullRomCurve3(crown.map((p) => V3(p.x, p.y, 0)), false, "centripetal");
      const dark = [], light = [], N = 15;
      for (let k = 0; k < N; k++) {
        if (k === (N - 1) / 2) continue;   // the sun sits on top
        const t = 0.03 + (0.94 * k) / (N - 1), p = path.getPointAt(t), tg = path.getTangentAt(t), nx = -tg.y, ny = tg.x;
        const len = k % 2 ? 0.55 : 0.95, g = new THREE.ConeGeometry(0.085, len, 4, 1);
        g.scale(1, 1, 0.55);
        g.rotateZ(Math.atan2(ny, nx) - Math.PI / 2);
        g.translate(p.x + nx * (len / 2 - 0.04), p.y + ny * (len / 2 - 0.04), 0);
        (k % 2 ? light : dark).push(paint(g, WHITE));
      }
      a.group.add(meshOf(merge(dark), MAT.spikeDark), meshOf(merge(light), MAT.spikeLight));
      const fin = sunFinial(1.25);
      fin.position.set(0, apexOut + 0.62, 0);
      a.group.add(fin, stem(apexOut - 0.05, apexOut + 0.3));
      top = apexOut + 0.62 + 0.56;
      width = 2 * (h + f + 0.95);
    }
    if (i === 2) {   // Interior Design: a doorway with a transom and a gilded fan light
      const tr = meshOf(new THREE.BoxGeometry(w + 0.04, 0.12, depth * 0.7), MAT.amber);
      tr.position.set(0, hs, 0);
      a.group.add(tr);
      const hub = V2(0, hs + 0.06), rays = [];
      for (let k = 1; k < 10; k++) {
        const ang = (Math.PI * k) / 10, dx = Math.cos(ang), dy = Math.sin(ang);
        let r = 0.25;
        while (r < 3 && pointInPoly(inner, hub.x + dx * r, hub.y + dy * r)) r += 0.01;
        const len = r - 0.24, b = new THREE.BoxGeometry(0.03, len, 0.05);
        b.translate(0, 0.22 + len / 2, 0);
        b.rotateZ(ang - Math.PI / 2);
        b.translate(hub.x, hub.y, 0);
        rays.push(paint(b, WHITE));
      }
      const half = new THREE.CircleGeometry(0.22, 24, 0, Math.PI);
      half.translate(hub.x, hub.y, 0.03);
      rays.push(paint(half, WHITE));
      const halfBack = new THREE.CircleGeometry(0.22, 24, 0, Math.PI);
      halfBack.rotateY(Math.PI); halfBack.translate(hub.x, hub.y, -0.03);
      rays.push(paint(halfBack, WHITE));
      a.group.add(meshOf(merge(rays), MAT.gold, false));
      const fin = sunFinial(1);
      fin.position.set(0, apexOut + 0.45, 0);
      a.group.add(fin, stem(apexOut - 0.05, apexOut + 0.2));
      top = apexOut + 0.9;
    }
    if (i === 3) {   // Indoors Outdoors: a garden-room doorway with a curved canopy and planters
      const R = h + f + 0.22;
      const shell = meshOf(new THREE.CylinderGeometry(R, R, 1.3, 40, 1, true, Math.PI / 2, Math.PI), MAT.canopy);
      shell.rotation.x = Math.PI / 2;
      shell.position.set(0, hs, 0.42);
      a.group.add(shell);
      for (const z of [-0.2, 0.42, 1.04]) {
        const rib = meshOf(new THREE.TorusGeometry(R + 0.012, 0.022, 6, 40, Math.PI), MAT.gold, false);
        rib.position.set(0, hs, z);
        a.group.add(rib);
      }
      for (const s of [-1, 1]) {
        const box = meshOf(new THREE.BoxGeometry(0.72, 0.5, 0.6), MAT.wood);
        box.position.set(s * (h + f + 0.5), 0.25, 0.4);
        a.group.add(box);
        a.blobs.push({ p: V3(s * (h + f + 0.5), 0.66, 0.4), s: V3(0.42, 0.34, 0.36) });
        for (let k = 0; k < 7; k++) {
          dummy.position.set(s * (h + f + 0.5) + rr(-0.3, 0.3), rr(0.75, 0.95), 0.4 + rr(-0.25, 0.25));
          dummy.scale.setScalar(rr(0.9, 1.3));
          dummy.updateMatrix();
          a.flowers.push(dummy.matrix.clone());
          a.flowerColors.push(col(pick([0xf2e3b3, 0xe8c873, 0xe9a5a0])));
        }
      }
      top = hs + R + 0.2;
      width = 2 * (h + f + 0.95);
    }
    a.size = { w: width, h: top };
    a.center = V3(0, apexIn / 2, 0);
    a.light = new THREE.PointLight(0xffc06a, 0, 7, 2);
    a.light.position.set(0, apexIn - 0.6, 0.45);
    a.group.add(a.light);
    finishArch(a);
    return a;
  }

  function moonGate() {   // Landscape Design: a round stone moon gate set in a dry-stone wall
    const a = newArch(), Rin = 1.38, ring = 0.42, cy = 1.79, depth = 0.46, Rout = Rin + ring;
    const parts = [];
    for (let k = 0; k < 22; k++) {
      const a0 = (k / 22) * Math.PI * 2 + 0.011, a1 = ((k + 1) / 22) * Math.PI * 2 - 0.011, pts = [];
      for (let s = 0; s <= 4; s++) { const t = a0 + ((a1 - a0) * s) / 4, q = Rout + rr(-0.012, 0.012); pts.push(V2(Math.cos(t) * q, cy + Math.sin(t) * q)); }
      for (let s = 4; s >= 0; s--) { const t = a0 + ((a1 - a0) * s) / 4; pts.push(V2(Math.cos(t) * Rin, cy + Math.sin(t) * Rin)); }
      const d = depth + rr(-0.03, 0.03);
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: d, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
      g.translate(0, 0, -d / 2);
      parts.push(paint(g, grey(rr(0.56, 0.8))));
    }
    const plinth = new THREE.BoxGeometry(1.4, 0.16, depth + 0.12);
    plinth.translate(0, 0.08, 0);
    parts.push(paint(plinth, grey(0.62)));
    for (const side of [-1, 1]) {   // low dry-stone walls running off each side
      let y = 0;
      for (let row = 0; row < 4; row++) {
        const hgt = rr(0.2, 0.25), ym = y + hgt / 2;
        let x = Math.sqrt(Math.max(0, Rout * Rout - (ym - cy) * (ym - cy))) - 0.06 + (row % 2) * 0.1;
        const end = Rout + 1.15 - row * 0.12;
        while (x < end) {
          const len = Math.min(rr(0.3, 0.52), end - x);
          if (len > 0.12) {
            const g = new THREE.BoxGeometry(len - 0.03, hgt - 0.025, rr(0.4, 0.46));
            g.rotateY(rr(-0.04, 0.04));
            g.translate(side * (x + len / 2), ym, rr(-0.02, 0.02));
            parts.push(paint(g, grey(rr(0.5, 0.74))));
          }
          x += len;
        }
        y += hgt;
      }
      for (let k = 0; k < 4; k++) a.blobs.push({ p: V3(side * (Rout + 0.15 + k * 0.28), 0.98, rr(-0.08, 0.08)), s: V3(rr(0.2, 0.3), rr(0.1, 0.16), 0.24) });
    }
    a.group.add(meshOf(merge(parts), MAT.stone));
    a.portal = makePortal(new THREE.Shape(arcPts(0, cy, Rin + 0.03, 0, Math.PI * 2, 72)), 1);
    a.group.add(a.portal);
    for (const z of [depth / 2 + 0.03, -depth / 2 - 0.03]) {
      const t = meshOf(new THREE.TorusGeometry(Rin + 0.06, 0.017, 6, 110), MAT.gold, false);
      t.position.set(0, cy, z);
      a.group.add(t);
    }
    const key = sunFinial(0.6);
    key.position.set(0, cy + Rin + ring / 2, depth / 2 + 0.04);
    a.group.add(key);
    addLantern(a, 0, cy + Rin - 0.02, 0.45);
    const roses = [0xe9a5a0, 0xf2e3b3, 0xc2553a];
    addVine(a, arcPts(0, cy, Rout, Math.PI * 1.18, Math.PI * 0.42, 40), 0, 1, depth, 0.5, roses);
    addVine(a, arcPts(0, cy, Rout, Math.PI * 0.62, -Math.PI * 0.2, 40), 1, 0, depth, 1.7, roses);
    plantBed(a, -Rout - 1.2, -0.4, 0.3, 0.9, 26);
    plantBed(a, 0.4, Rout + 1.2, 0.3, 0.9, 26);
    a.size = { w: Rout * 2 + 1.1, h: cy + Rout + 0.14 };
    a.center = V3(0, cy, 0);
    a.light = new THREE.PointLight(0xffc06a, 0, 7, 2);
    a.light.position.set(0, cy + 0.6, 0.45);
    a.group.add(a.light);
    finishArch(a);
    return a;
  }

  for (let i = 0; i < 4; i++) {
    const a = buildArch(i);
    a.group.position.set(ARCH_R * Math.sin(ANG[i]), 0, -ARCH_R * Math.cos(ANG[i]));
    a.group.rotation.y = -ANG[i];
    a.normal = V3(-Math.sin(ANG[i]), 0, Math.cos(ANG[i]));
    scene.add(a.group);
    arches.push(a);
  }
  const portals = arches.map((a) => a.portal);

  /* ---------- trees, hedges, grass, flowers ---------- */
  {
    const keepClear = (x, z) => z > 4 && Math.abs(x) < z * 0.75 + 2 && Math.hypot(x, z) < 34;   // the view from the entrance
    const placed = [];
    const roomFor = (x, z, d) => placed.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > d * d);
    const trunks = [], blobs = [], cyps = [];
    for (const deg of [-84, -42, 0, 42, 84]) {
      const an = (deg * Math.PI) / 180, x = 10.1 * Math.sin(an), z = -10.1 * Math.cos(an);
      cyps.push({ x, z, s: rr(0.92, 1.12) });
      placed.push({ x, z });
    }
    const want = low ? 18 : 28;
    for (let tries = 0; trunks.length < want && tries < 900; tries++) {
      const r = rr(14, 40), an = rand() * Math.PI * 2, x = Math.cos(an) * r, z = Math.sin(an) * r;
      if (keepClear(x, z) || !roomFor(x, z, 4.2)) continue;
      placed.push({ x, z });
      const y = groundY(x, z) - 0.1, th = rr(2.4, 3.8);
      trunks.push({ x, y, z, h: th, s: rr(0.9, 1.25) });
      const nb = 4 + Math.floor(rand() * 3), cr = rr(1.5, 2.3);
      for (let k = 0; k < nb; k++) {
        const aa = rand() * 6.28, d = k === 0 ? 0 : rr(0.5, 1.3), s = cr * rr(0.6, 0.95);
        blobs.push({ x: x + Math.cos(aa) * d, y: y + th + rr(0.1, 1.2) + (k === 0 ? 0.6 : 0), z: z + Math.sin(aa) * d, s, sy: s * 0.88 });
      }
    }
    for (let tries = 0, n = 0; n < (low ? 22 : 36) && tries < 700; tries++) {
      const r = rr(10.4, 13.5), an = rand() * 6.28, x = Math.cos(an) * r, z = Math.sin(an) * r;
      if (keepClear(x, z)) continue;
      const s = rr(0.55, 0.95);
      blobs.push({ x, y: 0.1, z, s, sy: s * rr(0.5, 0.75) });
      n++;
    }
    const trunkGeo = new THREE.CylinderGeometry(0.13, 0.24, 1, 7);
    trunkGeo.translate(0, 0.5, 0);
    const tm = new THREE.InstancedMesh(trunkGeo, MAT.trunk, trunks.length);
    trunks.forEach((t, k) => {
      dummy.position.set(t.x, t.y, t.z); dummy.rotation.set(rr(-0.06, 0.06), 0, rr(-0.06, 0.06)); dummy.scale.set(t.s, t.h + 0.8, t.s); dummy.updateMatrix();
      tm.setMatrixAt(k, dummy.matrix);
    });
    tm.castShadow = true;
    const bm = new THREE.InstancedMesh(blobGeo, MAT.foliage, blobs.length);
    blobs.forEach((b, k) => {
      dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(0, rr(0, 6.28), 0); dummy.scale.set(b.s, b.sy, b.s); dummy.updateMatrix();
      bm.setMatrixAt(k, dummy.matrix);
      bm.setColorAt(k, col(pick(GREENS)).multiplyScalar(rr(0.85, 1.1)));
    });
    bm.castShadow = true;
    bm.receiveShadow = true;
    const cypGeo = new THREE.LatheGeometry([V2(0, 0), V2(0.3, 0.08), V2(0.62, 0.45), V2(0.72, 1.3), V2(0.66, 2.4), V2(0.5, 3.5), V2(0.3, 4.5), V2(0.08, 5.2), V2(0, 5.35)], 16);
    const cm = new THREE.InstancedMesh(cypGeo, MAT.foliage, cyps.length);
    cyps.forEach((c, k) => {
      dummy.position.set(c.x, 0, c.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(c.s, c.s * 1.05, c.s); dummy.updateMatrix();
      cm.setMatrixAt(k, dummy.matrix);
      cm.setColorAt(k, col(0x355f38).multiplyScalar(rr(0.9, 1.08)));
    });
    cm.castShadow = true;
    scene.add(tm, bm, cm);

    // grass
    const blade = new THREE.ConeGeometry(0.03, 0.42, 3, 1);
    blade.translate(0, 0.21, 0);
    const count = low ? 1100 : 2600, gm = new THREE.InstancedMesh(blade, MAT.grass, count);
    const grassCols = [0x5f8f45, 0x6f9a4e, 0x7d9c50, 0x4f7a3a, 0x93a462].map(col);
    let n = 0;
    for (let tries = 0; n < count && tries < count * 8; tries++) {
      const r = Math.sqrt(rr(7.7 * 7.7, 22 * 22)), an = rand() * Math.PI * 2, x = Math.cos(an) * r, z = Math.sin(an) * r;
      if (z > 6.5 && Math.abs(x - Math.sin(z * 0.3) * 0.7) < 0.9) continue;
      dummy.position.set(x, groundY(x, z), z);
      dummy.rotation.set(rr(-0.25, 0.25), rr(0, 6.28), rr(-0.25, 0.25));
      const s = rr(0.6, 1.4);
      dummy.scale.set(1, s, 1);
      dummy.updateMatrix();
      gm.setMatrixAt(n, dummy.matrix);
      gm.setColorAt(n, grassCols[n % grassCols.length]);
      n++;
    }
    gm.count = n;
    gm.receiveShadow = true;
    scene.add(gm);

    // meadow flowers
    const fcount = low ? 160 : 320, fm = new THREE.InstancedMesh(flowerGeo, MAT.flower, fcount), sm = new THREE.InstancedMesh(stemGeo, MAT.vine, fcount);
    for (let k = 0; k < fcount; k++) {
      const r = Math.sqrt(rr(8 * 8, 19 * 19)), an = rand() * Math.PI * 2, x = Math.cos(an) * r, z = Math.sin(an) * r, y = groundY(x, z), h = rr(0.24, 0.4);
      dummy.position.set(x, y + h, z); dummy.rotation.set(rr(-0.3, 0.3), rr(0, 6.28), rr(-0.3, 0.3)); dummy.scale.setScalar(rr(1, 1.6)); dummy.updateMatrix();
      fm.setMatrixAt(k, dummy.matrix);
      fm.setColorAt(k, col(pick(BLOOMS)));
      dummy.position.set(x, y, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, h, 1); dummy.updateMatrix();
      sm.setMatrixAt(k, dummy.matrix);
    }
    scene.add(fm, sm);
  }

  /* ---------- the sun rosette in the sky ---------- */
  const emblem = (() => {
    const g = new THREE.Group(), spin = new THREE.Group(), core = new THREE.Group();
    g.add(spin, core);
    const mk = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false, toneMapped: false });
    const goldM = mk(0xe8c873, 1), faintM = mk(0xe8c873, 0.2), coreM = mk(0xe8c873, 0.42), greenM = mk(0x5d8a45, 0.92), paperM = mk(0xfbf1d8, 1);
    const parts = [paint(new THREE.TorusGeometry(7, 0.075, 6, 180), WHITE), paint(new THREE.TorusGeometry(3, 0.06, 6, 120), WHITE)];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, s = new THREE.SphereGeometry(0.14, 8, 6);
      s.translate(Math.cos(a) * 6.7, Math.sin(a) * 6.7, 0);
      parts.push(paint(s, WHITE));
    }
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      let geo;
      if (i % 3 === 0) { geo = new THREE.ShapeGeometry(lens(3.3, 6.35, 0.36), 6); }
      else { geo = new THREE.BoxGeometry(1.95, 0.05, 0.02); geo.translate(4.4, 0, 0); }
      geo.rotateZ(a);
      parts.push(paint(geo, WHITE));
    }
    const rings = new THREE.Mesh(merge(parts), goldM);
    rings.renderOrder = 3;
    const faint = new THREE.Mesh(new THREE.CircleGeometry(2.72, 64), faintM);
    faint.position.z = -0.05;
    faint.renderOrder = 1;
    spin.add(rings, faint);
    const coreDisc = new THREE.Mesh(new THREE.CircleGeometry(2.3, 64), coreM);
    coreDisc.renderOrder = 2;
    const petals = [];
    for (let k = 0; k < 8; k++) {
      const geo = new THREE.ShapeGeometry(lens(0, 2.08, 0.42), 6);
      geo.rotateZ((k / 8) * Math.PI * 2);
      petals.push(paint(geo, WHITE));
    }
    const petalMesh = new THREE.Mesh(merge(petals), greenM);
    petalMesh.position.z = 0.03;
    petalMesh.renderOrder = 4;
    const center = new THREE.Mesh(new THREE.CircleGeometry(0.43, 40), paperM);
    center.position.z = 0.06;
    center.renderOrder = 5;
    const cRing = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.06, 6, 48), goldM);
    cRing.position.z = 0.07;
    cRing.renderOrder = 6;
    core.add(coreDisc, petalMesh, center, cRing);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe7a8, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
    glow.scale.set(34, 34, 1);
    g.add(glow);
    g.position.set(0, 18, -62);
    scene.add(g);
    return { g, spin, core, glow, gold: goldM };
  })();

  /* ---------- drifting motes (pollen by day, fireflies at dusk) ---------- */
  const moteU = { uTime: time, uScale: { value: 400 }, uSize: { value: 0.05 }, uColor: { value: col(0xfff0c0) }, uAlpha: { value: 0.5 } };
  {
    const n = low ? 220 : 420, pos = new Float32Array(n * 3), sd = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt(rand()) * 16, an = rand() * 6.28;
      pos[i * 3] = Math.cos(an) * r; pos[i * 3 + 1] = rr(0.3, 6.5); pos[i * 3 + 2] = Math.sin(an) * r;
      sd[i] = rand();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(sd, 1));
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: moteU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime; uniform float uScale; uniform float uSize;
        attribute float aSeed; varying float vTw;
        void main() {
          vec3 p = position;
          float t = uTime * 0.25 + aSeed * 50.0;
          p.x += sin(t * 0.9 + aSeed * 7.0) * 0.9;
          p.y += sin(t * 1.4 + aSeed * 3.0) * 0.45;
          p.z += cos(t * 0.8 + aSeed * 11.0) * 0.9;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = max(1.0, uSize * uScale / -mv.z);
          vTw = 0.5 + 0.5 * sin(uTime * 2.0 + aSeed * 40.0);
        }`,
      fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying float vTw;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.05, d) * uAlpha * (0.45 + 0.55 * vTw);
          gl_FragColor = vec4(uColor, a);
          #include <colorspace_fragment>
        }`,
    }));
    pts.frustumCulled = false;
    scene.add(pts);
  }

  /* ---------- a few falling leaves ---------- */
  const falling = (() => {
    const n = low ? 18 : 36, geo = leafGeo.clone().scale(1.7, 1.7, 1.7), m = new THREE.InstancedMesh(geo, MAT.leaf, n), st = [];
    for (let i = 0; i < n; i++) {
      st.push({ p: V3(rr(-11, 11), rr(0, 9), rr(-11, 9)), v: rr(0.25, 0.5), ph: rand() * 6.28, axis: V3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), rot: rand() * 6.28 });
      m.setColorAt(i, col(pick([0xc9962e, 0xd9a74a, 0x8aa45a, 0x6f9a4e, 0xc2553a])));
    }
    m.frustumCulled = false;
    scene.add(m);
    return { m, st };
  })();
  function updateFalling(dt, t) {
    falling.st.forEach((s, k) => {
      s.p.y -= s.v * dt;
      s.p.x += (Math.sin(t * 0.8 + s.ph) * 0.35 + 0.12) * dt;
      s.p.z += Math.cos(t * 0.6 + s.ph) * 0.25 * dt;
      s.rot += dt * 1.6;
      if (s.p.y < 0.05) s.p.set(rr(-11, 11), rr(7, 10), rr(-11, 9));
      dummy.position.copy(s.p);
      dummy.quaternion.setFromAxisAngle(s.axis, s.rot);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      falling.m.setMatrixAt(k, dummy.matrix);
    });
    falling.m.instanceMatrix.needsUpdate = true;
  }

  /* ---------- time of day ---------- */
  const PAL = [
    { at: 0, top: 0xc3d9d1, hor: 0xf7efdc, bot: 0xe2d9bf, glow: 0xffe7a8, sunC: 0xfff0cc, sunI: 2.7, sp: [-12, 24, 14], hs: 0xfff7e6, hg: 0x6f8c50, hI: 1.05, env: 0.85, eg: 0xe8c873, lamp: 0, exp: 1 },
    { at: 0.55, top: 0xa7c3c3, hor: 0xf8d9a4, bot: 0xd8c095, glow: 0xffc76e, sunC: 0xffc978, sunI: 2.3, sp: [-20, 9, -8], hs: 0xffe3b5, hg: 0x5e6d3d, hI: 0.9, env: 0.65, eg: 0xf0c060, lamp: 0.15, exp: 1 },
    { at: 1, top: 0x1c2f4a, hor: 0xe39a70, bot: 0x2b303c, glow: 0xff9a52, sunC: 0xff9858, sunI: 0.6, sp: [-6, 3, -30], hs: 0x6d7cab, hg: 0x283222, hI: 0.5, env: 0.28, eg: 0xffa860, lamp: 1, exp: 1.05 },
  ].map((p) => {
    const o = { ...p };
    for (const k of ["top", "hor", "bot", "glow", "sunC", "hs", "hg", "eg"]) o[k] = col(p[k]);
    return o;
  });
  const MOTE_DAY = col(0xfff0c0), MOTE_NIGHT = col(0xe8ff9a);
  function applyTod(t) {
    const [a, b] = t > PAL[1].at ? [PAL[1], PAL[2]] : [PAL[0], PAL[1]];
    const k = clamp01((t - a.at) / (b.at - a.at)), L = (x, y) => lerp(x, y, k);
    skyU.uTop.value.lerpColors(a.top, b.top, k);
    skyU.uHorizon.value.lerpColors(a.hor, b.hor, k);
    skyU.uBottom.value.lerpColors(a.bot, b.bot, k);
    skyU.uSunColor.value.lerpColors(a.glow, b.glow, k);
    scene.fog.color.copy(skyU.uHorizon.value);
    sun.color.lerpColors(a.sunC, b.sunC, k);
    sun.intensity = L(a.sunI, b.sunI);
    sun.position.set(L(a.sp[0], b.sp[0]), L(a.sp[1], b.sp[1]), L(a.sp[2], b.sp[2]));
    hemi.color.lerpColors(a.hs, b.hs, k);
    hemi.groundColor.lerpColors(a.hg, b.hg, k);
    hemi.intensity = L(a.hI, b.hI);
    scene.environmentIntensity = L(a.env, b.env);
    emblem.gold.color.lerpColors(a.eg, b.eg, k);
    emblem.glow.material.color.lerpColors(a.glow, b.glow, k);
    const lamp = L(a.lamp, b.lamp);
    lampMat.color.lerpColors(LAMP_OFF, LAMP_ON, lamp);
    glowMat.opacity = lamp * 0.95;
    lanterns.forEach((g) => g.scale.setScalar(0.05 + lamp * 0.85));
    arches.forEach((A) => { A.light.intensity = lamp * 5; A.portal.material.uniforms.uGlow.value = lamp * 0.12; });
    moteU.uColor.value.lerpColors(MOTE_DAY, MOTE_NIGHT, lamp);
    moteU.uAlpha.value = 0.35 + lamp * 0.65;
    moteU.uSize.value = 0.045 + lamp * 0.06;
    renderer.toneMappingExposure = L(a.exp, b.exp);
  }

  /* ---------- the portal photos ---------- */
  const loader = new THREE.TextureLoader();
  function coverOf(i) {
    const cat = (window.PORTFOLIO || {})[ORDER[i]];
    if (!cat) return "";
    if (cat.cover) return cat.cover;
    const first = cat.items && cat.items[0];
    return first ? first.src || (first.views && first.views[0] && first.views[0].src) || "" : "";
  }
  function loadCover(i) {
    const src = coverOf(i);
    if (!src) return Promise.resolve();
    return new Promise((done) => loader.load(src, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAniso;
      const u = arches[i].portal.material.uniforms;
      u.uMap.value = tex;
      u.uAspect.value = tex.image.width / tex.image.height;
      arches[i].readyAt = performance.now();
      invalidate();
      done();
    }, undefined, () => done()));
  }
  const first = mode === "portal" ? focus : 0;
  loadCover(first).then(() => { for (let i = 0; i < 4; i++) if (i !== first) loadCover(i); });

  scene.updateMatrixWorld(true);

  /* ---------- camera paths ---------- */
  // Each [data-cam] block on the home page has a camera stop; scrolling moves between them.
  // sun: where the sun rosette sits on screen at that stop (y < 0 is above the frame); "set" means below the hills
  const FIXED = {
    hero: { tod: 0.04, sun: { d: [0.8, 0.25], p: [0.5, 0.18] }, d: null, p: { pos: [0, 4.2, 26], aim: [0, 2.6, -6], focal: [0.5, 0.33] } },
    overview: { tod: 0.12, sun: { d: [0.8, -0.45], p: [0.5, -0.45] }, d: { pos: [0, 8.6, 13.5], aim: [0, 1.6, -6.5], focal: [0.5, 0.6] }, p: { pos: [0, 12, 19.5], aim: [0, 1.4, -5.5], focal: [0.5, 0.62] } },
    about: { tod: 0.62, sun: { d: [0.3, 0.3], p: [0.56, 0.2] }, d: { pos: [-7.2, 1.35, 4.2], aim: [1.8, 3.1, -12], focal: [0.34, 0.5] }, p: { pos: [-6, 1.5, 7], aim: [1, 3.4, -12], focal: [0.5, 0.36] } },
    contact: { tod: 0.96, sun: "set", d: { pos: [0.5, 21, 16.5], aim: [0, 0.4, -2.5], focal: [0.68, 0.5] }, p: { pos: [0, 28, 21], aim: [0, 0, -1.5], focal: [0.5, 0.35] } },
  };
  // Hero on wide screens: a raised three-quarter view that keeps all four arches right of the headline.
  // Wider screens have more room, so the camera moves in.
  function heroWide() {
    const z = Math.min(38, Math.max(16, 30 - (camera.aspect - 1.38) * 33));
    return { pos: [-8, 9, z], aim: [-1, 3.5, -6], focal: [0.76, 0.58] };
  }
  let W = 0, H = 0, portrait = false, keys = [], posPath = null, aimPath = null, anchors = [], anchorY = [], heroBottom = 0;
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;left:0;top:0;width:1px;height:100vh;height:100lvh;visibility:hidden;pointer-events:none";
  document.body.appendChild(probe);

  function fixedKey(name) {
    const def = FIXED[name] || FIXED.hero, d = portrait ? def.p : def.d || heroWide();
    return { pos: V3(...d.pos), aim: V3(...d.aim), focal: d.focal.slice(), tod: def.tod, sunAt: def.sun === "set" ? "set" : portrait ? def.sun.p : def.sun.d };
  }
  // The sky direction that lands on screen point (sx, sy) when the camera is at stop k
  const probeCam = new THREE.PerspectiveCamera();
  function skyDir(k) {
    probeCam.fov = camera.fov;
    probeCam.aspect = camera.aspect;
    probeCam.position.copy(k.pos);
    probeCam.lookAt(k.aim);
    probeCam.setViewOffset(W, H, (0.5 - k.focal[0]) * W, (0.5 - k.focal[1]) * H, W, H);
    probeCam.updateMatrixWorld();
    return V3(k.sunAt[0] * 2 - 1, 1 - k.sunAt[1] * 2, 0.5).unproject(probeCam).sub(k.pos).normalize();
  }
  function placeSun() {
    keys.forEach((k, n) => {
      if (k.sunAt !== "set") k.sun = skyDir(k);
      else { k.sun = (n ? keys[n - 1].sun : V3(0, 0.3, -1)).clone(); k.sun.y = -0.14; k.sun.normalize(); }
    });
  }
  function archKey(i, o) {
    const A = arches[i], tanV = Math.tan((camera.fov * Math.PI) / 360);
    const d = Math.max(A.size.h / (o.fy * 2 * tanV), A.size.w / (o.fx * 2 * tanV * camera.aspect)) * 1.04;
    const aim = A.group.position.clone().add(V3(0, A.size.h * 0.48, 0));
    const pos = aim.clone().addScaledVector(A.normal.clone().applyAxisAngle(UP, o.yaw || 0), d);
    pos.y += d * (o.pitch ?? 0.06);
    return { pos, aim, focal: o.focal, tod: o.tod ?? 0.25, sunAt: o.sun || [0.5, -0.5] };
  }
  function closeKey(i) {
    const A = arches[i], c = A.group.localToWorld(A.center.clone());
    return { pos: c.clone().addScaledVector(A.normal, 0.5), aim: c.clone().addScaledVector(A.normal, -2), focal: [0.5, 0.5], tod: 0.1, sunAt: "keep" };
  }
  function measure() {
    if (mode === "home") anchorY = anchors.map((el) => { const r = el.getBoundingClientRect(); return r.top + window.scrollY + r.height / 2; });
    else heroBottom = document.querySelector(".page-hero").getBoundingClientRect().bottom + window.scrollY;
  }
  function buildKeys() {
    if (mode === "home") {
      anchors = [...document.querySelectorAll("[data-cam]")];
      keys = anchors.map((el) => {
        const name = el.dataset.cam;
        if (!name.startsWith("arch-")) return fixedKey(name);
        const i = +name.slice(5), side = i % 2 ? 1 : -1, tod = 0.18 + i * 0.07;
        return archKey(i, portrait
          ? { fx: 0.86, fy: 0.5, focal: [0.5, 0.37], yaw: side * 0.2, tod }
          : { fx: 0.46, fy: 0.74, focal: [0.68, 0.53], yaw: side * 0.26, tod });
      });
      if (keys.length < 2) keys.push(fixedKey("overview"));
      posPath = new THREE.CatmullRomCurve3(keys.map((k) => k.pos), false, "centripetal");
      aimPath = new THREE.CatmullRomCurve3(keys.map((k) => k.aim), false, "centripetal");
      measure();
    } else {   // frame the page's arch under the heading, then fly into it
      const hero = document.querySelector(".page-hero"), text = hero.querySelector("p") || hero;
      const topPx = text.getBoundingClientRect().bottom + window.scrollY + 18;
      const bottomPx = window.innerHeight - (portrait ? 86 : 96);
      const fy = Math.max(0.3, (bottomPx - topPx) / H), cy = clamp01((topPx + bottomPx) / 2 / H);
      keys = [archKey(focus, { fx: portrait ? 0.92 : 0.6, fy, focal: [0.5, cy], yaw: 0, pitch: 0.04, tod: 0.1, sun: portrait ? [0.84, -0.5] : [0.86, 0.2] }), closeKey(focus)];
      keys[1].sunAt = keys[0].sunAt;
      keys[1].sun = null;
      measure();
    }
    placeSun();
    if (mode !== "home") keys[1].sun = keys[0].sun.clone();
  }
  function resize() {
    const w = root.clientWidth, h = Math.max(window.innerHeight, probe.offsetHeight || 0);
    if (w !== W || Math.abs(h - H) > 1) {
      W = w; H = h; portrait = W / H < 1;
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.fov = portrait ? 50 : 40;
      moteU.uScale.value = (H * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    }
    buildKeys();
    invalidate();
  }

  // Portfolio pages: 0 at the top, 1 once the hero's empty lower half has scrolled past (the projects begin).
  // With reduced motion there is no flight, so the scene just fades as the hero leaves.
  function scrollGoal() {
    if (mode !== "home") {
      const span = reduced ? heroBottom - 76 : heroBottom - window.innerHeight;
      return Math.max(0, window.scrollY / Math.max(1, span));
    }
    const mid = window.scrollY + window.innerHeight / 2, n = anchorY.length;
    if (!n || mid <= anchorY[0]) return 0;
    for (let k = 0; k < n - 1; k++) {
      if (mid < anchorY[k + 1]) return k + smooth(0.12, 0.88, (mid - anchorY[k]) / (anchorY[k + 1] - anchorY[k]));
    }
    return n - 1;
  }

  /* ---------- camera rig ---------- */
  const camPos = V3(0, 0, 0), camAim = V3(0, 0, 0), sunDir = V3(0, 0.3, -1).normalize(), view = { fx: 0.5, fy: 0.5, tod: 0 };
  const par = { x: 0, y: 0, tx: 0, ty: 0 };
  let u = 0, uSet = false, fade = 1, flight = null, goal = 0;
  function pose(at) {
    const n = keys.length, k = Math.min(n - 2, Math.max(0, Math.floor(at))), f = clamp01(at - k), A = keys[k], B = keys[k + 1];
    if (mode === "home") {
      posPath.getPoint(at / (n - 1), camPos);
      aimPath.getPoint(at / (n - 1), camAim);
    } else {
      camPos.lerpVectors(A.pos, B.pos, f);
      camAim.lerpVectors(A.aim, B.aim, f);
    }
    view.fx = lerp(A.focal[0], B.focal[0], f);
    view.fy = lerp(A.focal[1], B.focal[1], f);
    view.tod = lerp(A.tod, B.tod, f);
    sunDir.lerpVectors(A.sun, B.sun, f).normalize();
  }
  function updateCamera(dt, now) {
    const g = scrollGoal();
    if (mode === "home") goal = reduced ? Math.round(g) : g;
    else if (reduced) { goal = 0; fade = 1 - smooth(0.5, 0.95, g); }
    else { goal = Math.pow(Math.min(1, g), 1.35); fade = 1 - smooth(0.82, 1.12, g); }
    if (!uSet || reduced) { u = goal; uSet = true; }
    else u += (goal - u) * (1 - Math.exp(-dt * (mode === "home" ? 4 : 8)));
    pose(u);
    if (flight) {
      const e = clamp01((now - flight.t0) / 1000), s = e < 0.5 ? 4 * e * e * e : 1 - Math.pow(-2 * e + 2, 3) / 2;
      camPos.lerpVectors(flight.pos, flight.to.pos, s);
      camAim.lerpVectors(flight.aim, flight.to.aim, s);
      view.fx = lerp(flight.fx, 0.5, s);
      view.fy = lerp(flight.fy, 0.5, s);
      if (e >= 1 && !flight.gone) { flight.gone = true; location.href = flight.href; }
    }
    camera.position.copy(camPos);
    if (fine && !reduced && !flight) {
      par.x += (par.tx - par.x) * (1 - Math.exp(-dt * 2.5));
      par.y += (par.ty - par.y) * (1 - Math.exp(-dt * 2.5));
      const fwd = camAim.clone().sub(camPos).normalize(), right = fwd.clone().cross(UP).normalize(), up = right.clone().cross(fwd);
      camera.position.addScaledVector(right, par.x * 0.3).addScaledVector(up, par.y * 0.18);
    }
    camera.lookAt(camAim);
    camera.setViewOffset(W, H, (0.5 - view.fx) * W, (0.5 - view.fy) * H, W, H);
  }
  function flyTo(i, href) {
    if (flight) return;
    flight = { t0: performance.now(), pos: camera.position.clone(), aim: camAim.clone(), fx: view.fx, fy: view.fy, to: closeKey(i), href, gone: false };
    root.classList.add("leaving");
    setTimeout(() => { if (flight && !flight.gone) { flight.gone = true; location.href = href; } }, 1700);
    invalidate();
  }
  function go(i, href) {
    if (reduced) location.href = href; else flyTo(i, href);
  }

  /* ---------- pointer: hover and click the arches ---------- */
  const ray = new THREE.Raycaster(), ndc = V2(0, 0);
  let hover = -1;
  function pickAt(x, y) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(portals, false)[0];
    return hit ? hit.object.userData.index : -1;
  }
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || flight) return;
    const h = pickAt(e.clientX, e.clientY);
    if (h !== hover) { hover = h; canvas.style.cursor = h >= 0 ? "pointer" : ""; invalidate(); }
  });
  canvas.addEventListener("pointerleave", () => { hover = -1; canvas.style.cursor = ""; invalidate(); });
  canvas.addEventListener("click", (e) => {
    const h = pickAt(e.clientX, e.clientY);
    if (h < 0 || flight) return;
    if (mode === "portal" && h === focus) {
      const g = document.getElementById("gallery");
      if (g) g.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
    } else {
      go(h, PAGES[h]);
    }
  });
  if (mode === "home") {
    document.querySelectorAll(".cat-card[href]").forEach((card) => card.addEventListener("click", (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reduced) return;
      const i = ORDER.indexOf(card.dataset.category);
      if (i < 0) return;
      e.preventDefault();
      flyTo(i, card.href);
    }));
  }
  if (fine && !reduced) {
    window.addEventListener("pointermove", (e) => {
      par.tx = (e.clientX / window.innerWidth) * 2 - 1;
      par.ty = -((e.clientY / window.innerHeight) * 2 - 1);
      invalidate();
    }, { passive: true });
  }
  window.addEventListener("pageshow", (e) => {   // coming back with the back button
    if (e.persisted) { flight = null; root.classList.remove("leaving"); uSet = false; invalidate(); }
  });

  /* ---------- render loop ---------- */
  const clock = new THREE.Clock();
  let raf = 0, alive = true, elapsed = 0, todNow = -1, shownAt = 0;
  function invalidate() {
    if (!raf && alive && !document.hidden) raf = requestAnimationFrame(tick);
  }
  function tick(now) {
    raf = 0;
    if (!alive) return;
    if (!root.classList.contains("has-3d")) { alive = false; disable(); return; }   // the page gave up waiting and went 2D
    const dt = Math.min(clock.getDelta(), 1 / 20);
    if (!reduced) elapsed += dt;
    time.value = elapsed;
    updateCamera(dt, now);
    if (Math.abs(view.tod - todNow) > 0.002) { applyTod(view.tod); todNow = view.tod; }

    let busy = false;
    arches.forEach((A, i) => {
      const U = A.portal.material.uniforms;
      U.uHover.value += ((i === hover ? 1 : 0) - U.uHover.value) * (1 - Math.exp(-dt * 8));
      if (Math.abs((i === hover ? 1 : 0) - U.uHover.value) > 0.01) busy = true;
      if (A.readyAt) { U.uReady.value = clamp01((now - A.readyAt) / 700); if (U.uReady.value < 1) busy = true; }
      A.portal.worldToLocal(U.uCam.value.copy(camera.position));
    });
    emblem.g.position.copy(camera.position).addScaledVector(sunDir, 85);
    emblem.g.lookAt(camera.position);
    if (!reduced) {
      emblem.spin.rotation.z += dt * 0.035;
      emblem.core.rotation.z -= dt * 0.05;
      updateFalling(dt, elapsed);
    }
    sky.position.copy(camera.position);
    skyU.uSunDir.value.copy(sunDir);

    const visible = fade > 0.002;
    if (visible) renderer.render(scene, camera);
    if (!shownAt) { shownAt = now; root.classList.add("scene-ready"); }
    const appear = reduced ? 1 : clamp01((now - shownAt) / 900);
    canvas.style.opacity = (appear * fade).toFixed(3);
    canvas.style.visibility = visible ? "" : "hidden";
    if (appear < 1 || flight || Math.abs(goal - u) > 0.0005) busy = true;
    if ((visible && !reduced) || busy) invalidate();
  }

  window.addEventListener("scroll", invalidate, { passive: true });
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { clock.getDelta(); invalidate(); } });
  window.addEventListener("load", resize);
  if (window.ResizeObserver) new ResizeObserver(() => { buildKeys(); invalidate(); }).observe(document.body);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);
  resize();
}
