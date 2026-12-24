import * as THREE from "three";

export interface RoadTextures {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  frostMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface SidewalkTextures {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface BuildingFacadeSet {
  diffuse: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  return [canvas, ctx];
}

export function createRoadTextures(maxAnisotropy: number): RoadTextures {
  const w = 1024;
  const h = 1024;
  const [canvas, ctx] = createCanvas(w, h);
  const [rCanvas, rCtx] = createCanvas(w, h);
  const [bCanvas, bCtx] = createCanvas(w, h);
  const [fCanvas, fCtx] = createCanvas(w, h);

  // Dark aggregate asphalt base
  ctx.fillStyle = "#20242a";
  ctx.fillRect(0, 0, w, h);

  // Subtle asphalt roughness base (puddle variations for rainy mode!)
  rCtx.fillStyle = "#c8c8c8";
  rCtx.fillRect(0, 0, w, h);

  // Neutral mid-grey bump base
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, w, h);

  // Asphalt micro-noise aggregate grain (deterministic pseudo-random for fast startup)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 32000; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const sz = 1 + rand() * 2.2;
    const shade = 22 + Math.floor(rand() * 32);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    ctx.fillRect(x, y, sz, sz);

    const bShade = 95 + Math.floor(rand() * 68);
    bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    bCtx.fillRect(x, y, sz, sz);
  }

  // Subtle tar-patched hairline cracks for photorealistic highway surface wear
  for (let i = 0; i < 16; i++) {
    let cx = 80 + rand() * (w - 160);
    let cy = rand() * h;
    const segs = 5 + Math.floor(rand() * 6);
    ctx.strokeStyle = "rgba(10,12,16,0.55)";
    ctx.lineWidth = 1.6 + rand() * 1.4;
    rCtx.strokeStyle = "rgba(42,42,42,0.72)";
    rCtx.lineWidth = 2.6;
    bCtx.strokeStyle = "rgba(50,50,50,0.6)";
    bCtx.lineWidth = 2.0;

    ctx.beginPath();
    rCtx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(cx, cy);
    rCtx.moveTo(cx, cy);
    bCtx.moveTo(cx, cy);
    for (let s = 0; s < segs; s++) {
      cx += (rand() - 0.5) * 44;
      cy += 22 + rand() * 48;
      ctx.lineTo(cx, cy);
      rCtx.lineTo(cx, cy);
      bCtx.lineTo(cx, cy);
    }
    ctx.stroke();
    rCtx.stroke();
    bCtx.stroke();
  }

  // Tire wear tracks in each of the 4 lanes
  const shoulderPx = (1.4 / 17.2) * w;
  const laneAreaW = w - shoulderPx * 2;
  const lanePx = laneAreaW / 4;

  for (let lane = 0; lane < 4; lane++) {
    const cx = shoulderPx + lanePx * (lane + 0.5);
    const trackOffset = lanePx * 0.24;
    for (const dir of [-1, 1]) {
      const grad = ctx.createLinearGradient(cx + dir * trackOffset - 26, 0, cx + dir * trackOffset + 26, 0);
      grad.addColorStop(0, "rgba(10,12,15,0)");
      grad.addColorStop(0.5, "rgba(10,12,15,0.32)");
      grad.addColorStop(1, "rgba(10,12,15,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(cx + dir * trackOffset - 26, 0, 52, h);

      // Slightly smoother worn tire tracks in roughness map
      const rGrad = rCtx.createLinearGradient(cx + dir * trackOffset - 28, 0, cx + dir * trackOffset + 28, 0);
      rGrad.addColorStop(0, "rgba(75,75,75,0)");
      rGrad.addColorStop(0.5, "rgba(58,58,58,0.6)");
      rGrad.addColorStop(1, "rgba(75,75,75,0)");
      rCtx.fillStyle = rGrad;
      rCtx.fillRect(cx + dir * trackOffset - 28, 0, 56, h);
    }
  }

  // Subtle puddle / damp oil sheen patches in roughness map (gleams during sunset & especially rainy mode!)
  for (let i = 0; i < 30; i++) {
    const px = shoulderPx + rand() * laneAreaW;
    const py = rand() * h;
    const rx = 28 + rand() * 82;
    const ry = 60 + rand() * 155;
    const pGrad = rCtx.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    pGrad.addColorStop(0, "rgba(16,16,16,0.88)");
    pGrad.addColorStop(0.55, "rgba(42,42,42,0.52)");
    pGrad.addColorStop(1, "rgba(42,42,42,0)");
    rCtx.save();
    rCtx.translate(px, py);
    rCtx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    rCtx.translate(-px, -py);
    rCtx.fillStyle = pGrad;
    rCtx.fillRect(px - Math.max(rx, ry), py - Math.max(rx, ry), Math.max(rx, ry) * 2, Math.max(rx, ry) * 2);
    rCtx.restore();
  }

  // Crisp shoulder rumble edge strips
  ctx.fillStyle = "#171a1f";
  ctx.fillRect(0, 0, shoulderPx, h);
  ctx.fillRect(w - shoulderPx, 0, shoulderPx, h);

  // Solid golden-amber edge lines on both sides
  const edgeLineW = 14;
  ctx.fillStyle = "#f5c518";
  ctx.fillRect(shoulderPx - edgeLineW * 0.4, 0, edgeLineW, h);
  ctx.fillRect(w - shoulderPx - edgeLineW * 0.6, 0, edgeLineW, h);

  // Faint secondary inner edge pinstripe
  ctx.fillStyle = "rgba(245,197,24,0.38)";
  ctx.fillRect(shoulderPx + edgeLineW * 0.9, 0, 3, h);
  ctx.fillRect(w - shoulderPx - edgeLineW * 0.9 - 3, 0, 3, h);

  // Crisp white dashed lane markings between the 4 lanes
  const dashCount = 4;
  const step = h / dashCount;
  const dashLen = step * 0.48;
  const dashW = 10;
  ctx.fillStyle = "#f1f5f9";
  for (let i = 1; i < 4; i++) {
    const x = shoulderPx + lanePx * i - dashW / 2;
    for (let d = 0; d < dashCount; d++) {
      ctx.fillRect(x, d * step + (step - dashLen) * 0.5, dashW, dashLen);
    }
  }

  // Subtle asphalt expansion seam across road
  ctx.fillStyle = "rgba(8,10,14,0.38)";
  ctx.fillRect(0, 0, w, 3);
  ctx.fillRect(0, h / 2, w, 3);

  // Frost/slush dusting texture for Snowy mode (shoulders + faint lane-edge streaks)
  fCtx.clearRect(0, 0, w, h);
  const leftFrost = fCtx.createLinearGradient(0, 0, shoulderPx * 2.1, 0);
  leftFrost.addColorStop(0.0, "rgba(232,240,250,0.88)");
  leftFrost.addColorStop(0.55, "rgba(220,232,246,0.42)");
  leftFrost.addColorStop(1.0, "rgba(220,232,246,0)");
  fCtx.fillStyle = leftFrost;
  fCtx.fillRect(0, 0, shoulderPx * 2.1, h);

  const rightFrost = fCtx.createLinearGradient(w, 0, w - shoulderPx * 2.1, 0);
  rightFrost.addColorStop(0.0, "rgba(232,240,250,0.88)");
  rightFrost.addColorStop(0.55, "rgba(220,232,246,0.42)");
  rightFrost.addColorStop(1.0, "rgba(220,232,246,0)");
  fCtx.fillStyle = rightFrost;
  fCtx.fillRect(w - shoulderPx * 2.1, 0, shoulderPx * 2.1, h);

  // Faint slush wisps between lane dividers
  for (let i = 1; i < 4; i++) {
    const cx = shoulderPx + lanePx * i;
    const slushGrad = fCtx.createLinearGradient(cx - 24, 0, cx + 24, 0);
    slushGrad.addColorStop(0, "rgba(230,238,248,0)");
    slushGrad.addColorStop(0.5, "rgba(230,238,248,0.28)");
    slushGrad.addColorStop(1, "rgba(230,238,248,0)");
    fCtx.fillStyle = slushGrad;
    fCtx.fillRect(cx - 24, 0, 48, h);
  }
  for (let i = 0; i < 1800; i++) {
    const fx = rand() * w;
    const edgeFactor = Math.max(0, 1 - Math.min(fx, w - fx) / (shoulderPx * 2.6));
    if (edgeFactor < 0.05 && rand() > 0.08) continue;
    const fy = rand() * h;
    const r = 1.5 + rand() * 5.0;
    fCtx.fillStyle = `rgba(240,246,255,${(0.18 + edgeFactor * 0.45).toFixed(2)})`;
    fCtx.fillRect(fx, fy, r, r * 1.4);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 2);
  roughnessMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 2);
  bumpMap.anisotropy = maxAnisotropy;

  const frostMap = new THREE.CanvasTexture(fCanvas);
  frostMap.wrapS = THREE.ClampToEdgeWrapping;
  frostMap.wrapT = THREE.RepeatWrapping;
  frostMap.repeat.set(1, 2);
  frostMap.colorSpace = THREE.SRGBColorSpace;
  frostMap.anisotropy = maxAnisotropy;

  return {
    map,
    roughnessMap,
    bumpMap,
    frostMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
      frostMap.dispose();
    },
  };
}

export function createSidewalkTextures(maxAnisotropy: number): SidewalkTextures {
  const [canvas, ctx] = createCanvas(256, 256);
  const [bCanvas, bCtx] = createCanvas(256, 256);
  const [rCanvas, rCtx] = createCanvas(256, 256);

  ctx.fillStyle = "#8a919b";
  ctx.fillRect(0, 0, 256, 256);
  bCtx.fillStyle = "#909090";
  bCtx.fillRect(0, 0, 256, 256);
  rCtx.fillStyle = "#d8d8d8";
  rCtx.fillRect(0, 0, 256, 256);

  // Concrete paver tiles with crisp beveled joints
  const tile = 64;
  for (let y = 0; y < 256; y += tile) {
    for (let x = 0; x < 256; x += tile) {
      const shade = 126 + ((x * 7 + y * 13) % 20) - 10;
      ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 8})`;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      ctx.strokeStyle = "rgba(42,48,58,0.55)";
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, tile, tile);

      bCtx.fillStyle = "#b8b8b8";
      bCtx.fillRect(x + 3, y + 3, tile - 6, tile - 6);
      bCtx.strokeStyle = "#404040";
      bCtx.lineWidth = 3;
      bCtx.strokeRect(x, y, tile, tile);
    }
  }

  // Subtle speckle grain
  for (let i = 0; i < 1200; i++) {
    const px = (i * 73) % 256;
    const py = (i * 151) % 256;
    const d = i % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.08)";
    ctx.fillStyle = d;
    ctx.fillRect(px, py, 2, 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 10);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 10);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 10);
  roughnessMap.anisotropy = maxAnisotropy;

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Distant Vice City glass skyscraper silhouette facade with warm golden & cyan lit window strips.
 */
export function createSkylineFacadeTexture(): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const [canvas, ctx] = createCanvas(256, 512);
  const [eCanvas, eCtx] = createCanvas(256, 512);

  // Dark blue-violet tinted reflective glass facade
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, "#24344d");
  grad.addColorStop(0.6, "#192238");
  grad.addColorStop(1, "#121526");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  eCtx.fillStyle = "#000000";
  eCtx.fillRect(0, 0, 256, 512);

  let seed = 8821;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 16; y < 500; y += 16) {
    if (rand() < 0.25) continue;
    const isBand = rand() < 0.35;
    const warm = rand() < 0.68 ? "#ffca7a" : "#7ee0ff";
    if (isBand) {
      eCtx.fillStyle = warm;
      eCtx.globalAlpha = 0.55 + rand() * 0.35;
      eCtx.fillRect(10, y, 236, 5);
      ctx.fillStyle = warm;
      ctx.globalAlpha = 0.6;
      ctx.fillRect(10, y, 236, 5);
    } else {
      for (let x = 12; x < 244; x += 22) {
        if (rand() < 0.42) {
          const wCol = rand() < 0.72 ? "#ffd596" : "#8ee5ff";
          eCtx.fillStyle = wCol;
          eCtx.globalAlpha = 0.5 + rand() * 0.4;
          eCtx.fillRect(x, y, 12, 6);
          ctx.fillStyle = wCol;
          ctx.globalAlpha = 0.55;
          ctx.fillRect(x, y, 12, 6);
        }
      }
    }
  }
  ctx.globalAlpha = 1;
  eCtx.globalAlpha = 1;

  // Subtle vertical structural mullions
  ctx.fillStyle = "rgba(8,10,18,0.45)";
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 2, 512);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const emissiveMap = new THREE.CanvasTexture(eCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  return {
    map,
    emissiveMap,
    dispose: () => {
      map.dispose();
      emissiveMap.dispose();
    },
  };
}

// Create several stylish residential apartment ("domlar") facade sets with lit windows
export function createBuildingFacades(maxAnisotropy: number): BuildingFacadeSet[] {
  const palettes = [
    { wall: "#d7d2c9", accent: "#b8b1a4", frame: "#5e646e", lit: "#ffe09a", dark: "#2a3c4d" },
    { wall: "#cbd4de", accent: "#9fb0c2", frame: "#4c5766", lit: "#ffdca8", dark: "#223447" },
    { wall: "#dfd3c3", accent: "#c5b39b", frame: "#665c50", lit: "#ffdf91", dark: "#2e3d4c" },
    { wall: "#b8c0c9", accent: "#8d98a5", frame: "#3f4954", lit: "#cfe8ff", dark: "#1d2d3d" },
    { wall: "#d4c3b8", accent: "#b0998a", frame: "#594b44", lit: "#ffe2a6", dark: "#283746" },
  ];

  return palettes.map((pal, idx) => {
    const w = 512;
    const h = 512;
    const [dCanvas, dCtx] = createCanvas(w, h);
    const [eCanvas, eCtx] = createCanvas(w, h);

    // Base concrete/plaster wall
    dCtx.fillStyle = pal.wall;
    dCtx.fillRect(0, 0, w, h);
    eCtx.fillStyle = "#000000";
    eCtx.fillRect(0, 0, w, h);

    // Subtle horizontal floor bands (modern Uzbek/urban "domlar" apartment aesthetic)
    const floors = 8;
    const cols = 4;
    const floorH = h / floors;
    const colW = w / cols;

    let seed = (idx + 1) * 9973;
    const rand = () => {
      seed = (seed * 48271) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let f = 0; f < floors; f++) {
      const y = f * floorH;
      // Accent horizontal cornice stripe
      dCtx.fillStyle = pal.accent;
      dCtx.fillRect(0, y, w, 6);

      // Subtle vertical pilasters
      for (let c = 0; c < cols; c++) {
        const x = c * colW;
        dCtx.fillStyle = "rgba(0,0,0,0.06)";
        dCtx.fillRect(x, y, 6, floorH);

        // Window or balcony block
        const padX = 18;
        const padY = 14;
        const winW = colW - padX * 2;
        const winH = floorH - padY * 2;

        // Window frame
        dCtx.fillStyle = pal.frame;
        dCtx.fillRect(x + padX - 4, y + padY - 3, winW + 8, winH + 6);

        // Lit or unlit glass
        const isLit = rand() < 0.42;
        if (isLit) {
          const warm = rand() < 0.78 ? pal.lit : "#c7ecff";
          dCtx.fillStyle = warm;
          dCtx.fillRect(x + padX, y + padY, winW, winH);
          eCtx.fillStyle = warm;
          eCtx.fillRect(x + padX, y + padY, winW, winH);
        } else {
          dCtx.fillStyle = pal.dark;
          dCtx.fillRect(x + padX, y + padY, winW, winH);
          // Slight sky reflection diagonal inside unlit window
          dCtx.fillStyle = "rgba(180,210,240,0.16)";
          dCtx.fillRect(x + padX, y + padY, winW * 0.45, winH);
        }

        // Window mullions
        dCtx.fillStyle = pal.frame;
        dCtx.fillRect(x + padX + winW * 0.5 - 2, y + padY, 4, winH);
        dCtx.fillRect(x + padX, y + padY + winH * 0.55, winW, 3);
        eCtx.fillStyle = "#000000";
        eCtx.fillRect(x + padX + winW * 0.5 - 2, y + padY, 4, winH);
        eCtx.fillRect(x + padX, y + padY + winH * 0.55, winW, 3);

        // Balcony railing strip on alternating columns
        if ((c + idx) % 2 === 0 && f < floors - 1) {
          dCtx.fillStyle = pal.accent;
          dCtx.fillRect(x + 8, y + floorH - 18, colW - 16, 12);
          eCtx.fillStyle = "#000000";
          eCtx.fillRect(x + 8, y + floorH - 18, colW - 16, 12);
        }
      }
    }

    const diffuse = new THREE.CanvasTexture(dCanvas);
    diffuse.wrapS = THREE.RepeatWrapping;
    diffuse.wrapT = THREE.RepeatWrapping;
    diffuse.colorSpace = THREE.SRGBColorSpace;
    diffuse.anisotropy = maxAnisotropy;

    const emissive = new THREE.CanvasTexture(eCanvas);
    emissive.wrapS = THREE.RepeatWrapping;
    emissive.wrapT = THREE.RepeatWrapping;
    emissive.colorSpace = THREE.SRGBColorSpace;
    emissive.anisotropy = maxAnisotropy;

    return { diffuse, emissive };
  });
}

export function createSoftGlowTexture(colorInner: string, colorOuter: string): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, colorInner);
  grad.addColorStop(0.35, colorOuter);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyGradientTexture(topHex: number, midHex: number, bottomHex: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(4, 256);
  const top = "#" + new THREE.Color(topHex).getHexString();
  const mid = "#" + new THREE.Color(midHex).getHexString();
  const bot = "#" + new THREE.Color(bottomHex).getHexString();
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, top);
  grad.addColorStop(0.48, mid);
  grad.addColorStop(0.75, bot);
  grad.addColorStop(1.0, bot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Create a crisp procedural PMREM environment map for glossy car paint & wet road reflections
export function createEnvironmentTexture(renderer: THREE.WebGLRenderer, brightness: number): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const skyColor = new THREE.Color(0x9bc4f2).multiplyScalar(brightness);
  const groundColor = new THREE.Color(0x28303b).multiplyScalar(brightness);
  envScene.background = skyColor;

  // Overhead studio/sky light strip for sleek longitudinal supercar reflections
  const stripGeo = new THREE.PlaneGeometry(36, 120);
  const stripMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xffffff).multiplyScalar(1.6 * brightness),
    side: THREE.DoubleSide,
  });
  const topStrip = new THREE.Mesh(stripGeo, stripMat);
  topStrip.position.set(0, 28, 0);
  topStrip.rotation.x = Math.PI / 2;
  envScene.add(topStrip);

  // Side accent light panels (gives crisp reflections on car fenders)
  const sideMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xdbeafe).multiplyScalar(1.1 * brightness),
    side: THREE.DoubleSide,
  });
  const leftPanel = new THREE.Mesh(new THREE.PlaneGeometry(90, 12), sideMat);
  leftPanel.position.set(-28, 10, 0);
  leftPanel.rotation.y = Math.PI / 2;
  envScene.add(leftPanel);

  const rightPanel = new THREE.Mesh(new THREE.PlaneGeometry(90, 12), sideMat);
  rightPanel.position.set(28, 10, 0);
  rightPanel.rotation.y = -Math.PI / 2;
  envScene.add(rightPanel);

  // Ground dark plane
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 160),
    new THREE.MeshBasicMaterial({ color: groundColor, side: THREE.DoubleSide })
  );
  ground.position.set(0, -10, 0);
  ground.rotation.x = -Math.PI / 2;
  envScene.add(ground);

  const envRT = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  stripGeo.dispose();
  stripMat.dispose();
  sideMat.dispose();

  return envRT.texture;
}
