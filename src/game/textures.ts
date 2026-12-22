import * as THREE from "three";

export interface RoadTextures {
  map: THREE.CanvasTexture;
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

  // Dark asphalt base
  ctx.fillStyle = "#20242a";
  ctx.fillRect(0, 0, w, h);

  // Subtle asphalt roughness base (puddle variations for rainy mode!)
  rCtx.fillStyle = "#c8c8c8";
  rCtx.fillRect(0, 0, w, h);

  // Asphalt micro-noise grain (deterministic pseudo-random for fast startup)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 24000; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const sz = 1 + rand() * 2.2;
    const shade = 24 + Math.floor(rand() * 28);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    ctx.fillRect(x, y, sz, sz);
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
      grad.addColorStop(0.5, "rgba(10,12,15,0.28)");
      grad.addColorStop(1, "rgba(10,12,15,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(cx + dir * trackOffset - 26, 0, 52, h);

      // Slightly smoother tire tracks in roughness map
      const rGrad = rCtx.createLinearGradient(cx + dir * trackOffset - 28, 0, cx + dir * trackOffset + 28, 0);
      rGrad.addColorStop(0, "rgba(80,80,80,0)");
      rGrad.addColorStop(0.5, "rgba(65,65,65,0.55)");
      rGrad.addColorStop(1, "rgba(80,80,80,0)");
      rCtx.fillStyle = rGrad;
      rCtx.fillRect(cx + dir * trackOffset - 28, 0, 56, h);
    }
  }

  // Subtle wet puddle patches in roughness map (visible mostly when rainy)
  for (let i = 0; i < 24; i++) {
    const px = shoulderPx + rand() * laneAreaW;
    const py = rand() * h;
    const rx = 28 + rand() * 75;
    const ry = 60 + rand() * 140;
    const pGrad = rCtx.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    pGrad.addColorStop(0, "rgba(25,25,25,0.75)");
    pGrad.addColorStop(1, "rgba(25,25,25,0)");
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

  // Solid yellow edge lines on both sides
  const edgeLineW = 14;
  ctx.fillStyle = "#f5c518";
  ctx.fillRect(shoulderPx - edgeLineW * 0.4, 0, edgeLineW, h);
  ctx.fillRect(w - shoulderPx - edgeLineW * 0.6, 0, edgeLineW, h);

  // Faint secondary inner edge pinstripe
  ctx.fillStyle = "rgba(245,197,24,0.35)";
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
  ctx.fillStyle = "rgba(8,10,14,0.35)";
  ctx.fillRect(0, 0, w, 3);
  ctx.fillRect(0, h / 2, w, 3);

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

  return {
    map,
    roughnessMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createSidewalkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.fillStyle = "#8a919b";
  ctx.fillRect(0, 0, 256, 256);

  // Concrete paver tiles
  ctx.strokeStyle = "rgba(45,52,62,0.45)";
  ctx.lineWidth = 3;
  const tile = 64;
  for (let y = 0; y < 256; y += tile) {
    for (let x = 0; x < 256; x += tile) {
      const shade = 128 + ((x * 7 + y * 13) % 18) - 9;
      ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 9})`;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      ctx.strokeRect(x, y, tile, tile);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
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
