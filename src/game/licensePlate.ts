import * as THREE from "three";
import {
  CAR_PLATE_MOUNTS,
  DEFAULT_PLATE_CONFIG,
  PLATE_STORAGE_KEY,
} from "./constants";
import { CarPlateConfig, PlayerCarId } from "./types";

export const UZ_BLUE = "#0099B5";
export const UZ_RED = "#CE1126";
export const UZ_GREEN = "#1EB53A";
export const UZ_WHITE = "#FFFFFF";
export const UZ_BADGE_BLUE = "#0082B3";

export const PLATE_WIDTH_M = 0.54;
export const PLATE_HEIGHT_M = 0.116;
export const PLATE_TEX_W = 1024;
export const PLATE_TEX_H = 220;

export function sanitizePlateRegion(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 2);
}

export function sanitizePlateText(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, "")
    .slice(0, 8);
}

export function loadPlateConfig(): CarPlateConfig {
  if (typeof window === "undefined") return { ...DEFAULT_PLATE_CONFIG };
  try {
    const raw = window.localStorage.getItem(PLATE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PLATE_CONFIG };
    const parsed = JSON.parse(raw) as Partial<CarPlateConfig>;
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : DEFAULT_PLATE_CONFIG.enabled,
      region:
        typeof parsed.region === "string"
          ? sanitizePlateRegion(parsed.region)
          : DEFAULT_PLATE_CONFIG.region,
      text:
        typeof parsed.text === "string"
          ? sanitizePlateText(parsed.text)
          : DEFAULT_PLATE_CONFIG.text,
    };
  } catch {
    return { ...DEFAULT_PLATE_CONFIG };
  }
}

export function savePlateConfig(config: CarPlateConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PLATE_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors in restricted iframes
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Draw the exact authentic Uzbekistan national flag vector onto a Canvas 2D rect.
 * Official stripes (blue, thin red fimbriation, white, thin red fimbriation, green),
 * white crescent moon, and 12 five-pointed white stars arranged in 3-4-5 rows.
 * Never uses Unicode flag emojis.
 */
export function drawUzbekistanFlagCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Official proportions: 250 height = 80 blue + 5 red + 80 white + 5 red + 80 green
  const stripeH = h * 0.32;
  const fimbH = h * 0.02;

  ctx.fillStyle = UZ_BLUE;
  ctx.fillRect(x, y, w, stripeH);

  ctx.fillStyle = UZ_RED;
  ctx.fillRect(x, y + stripeH, w, fimbH);

  ctx.fillStyle = UZ_WHITE;
  ctx.fillRect(x, y + stripeH + fimbH, w, stripeH);

  ctx.fillStyle = UZ_RED;
  ctx.fillRect(x, y + stripeH * 2 + fimbH, w, fimbH);

  ctx.fillStyle = UZ_GREEN;
  ctx.fillRect(x, y + stripeH * 2 + fimbH * 2, w, h - (stripeH * 2 + fimbH * 2));

  // White crescent on the blue stripe near hoist (left side)
  const crescentCy = y + stripeH * 0.5;
  const crescentOuterR = stripeH * 0.36;
  const crescentInnerR = stripeH * 0.30;
  const crescentCx = x + w * 0.16;

  // Draw clean crescent using an offscreen clip trick? Even cleaner: fill white circle
  // then overdraw the blue inner cutout shifted right (since background is solid UZ_BLUE!)
  ctx.fillStyle = UZ_WHITE;
  ctx.beginPath();
  ctx.arc(crescentCx, crescentCy, crescentOuterR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = UZ_BLUE;
  ctx.beginPath();
  ctx.arc(crescentCx + crescentOuterR * 0.34, crescentCy, crescentInnerR, 0, Math.PI * 2);
  ctx.fill();

  // 12 five-pointed white stars in 3 rows: top=3, middle=4, bottom=5 (right-aligned)
  ctx.fillStyle = UZ_WHITE;
  const starR = stripeH * 0.105;
  const starInnerR = starR * 0.42;
  const colStep = w * 0.108;
  const startRightX = x + w * 0.76;
  const rowYs = [y + stripeH * 0.22, y + stripeH * 0.50, y + stripeH * 0.78];
  const rowCounts = [3, 4, 5];

  for (let r = 0; r < 3; r++) {
    const count = rowCounts[r];
    const ry = rowYs[r];
    for (let c = 0; c < count; c++) {
      // Right-aligned rows: rightmost column stays lined up vertically across all 3 rows
      const cx = startRightX - (count - 1 - c) * colStep;
      drawFivePointStar(ctx, cx, ry, starR, starInnerR);
    }
  }

  ctx.restore();
}

/**
 * Paint a crisp 1024×220 Uzbekistan license plate onto the provided canvas.
 */
export function renderLicensePlateCanvas(
  canvas: HTMLCanvasElement,
  config: CarPlateConfig
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const W = PLATE_TEX_W;
  const H = PLATE_TEX_H;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;

  const region = sanitizePlateRegion(config.region);
  const text = sanitizePlateText(config.text);

  // Outer dark metallic background (visible cleanly at rounded corners)
  ctx.fillStyle = "#111827";
  ctx.fillRect(0, 0, W, H);

  // Main reflective white plate surface
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, "#ffffff");
  bgGrad.addColorStop(0.55, "#f3f6fa");
  bgGrad.addColorStop(1, "#e2e8f0");

  const pad = 10;
  drawRoundedRectPath(ctx, pad, pad, W - pad * 2, H - pad * 2, 22);
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // Crisp inner black license plate border
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#0f172a";
  ctx.stroke();

  // Region box divider (left side ~16.5% width)
  const regionDividerX = 178;
  // Right UZ + Flag badge area (~14% width)
  const badgeStartX = W - 156;
  const badgeW = W - pad - badgeStartX - 10;

  ctx.fillStyle = "#0f172a";
  ctx.fillRect(regionDividerX, pad + 6, 7, H - (pad + 6) * 2);

  // Subtle vertical mounting screws in top corners (authentic aluminum look)
  const drawBolt = (bx: number, by: number) => {
    ctx.fillStyle = "#cbd5e1";
    ctx.beginPath();
    ctx.arc(bx, by, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 2;
    ctx.stroke();
  };
  drawBolt(34, 34);
  drawBolt(W - 34, 34);

  // 1. Left Box: Region code (up to 2 chars)
  const fontFamily =
    '"Arial Narrow", "Roboto Condensed", "Barlow Condensed", "Bahnschrift", "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (region.length > 0) {
    ctx.font = `900 ${region.length === 1 ? 132 : 114}px ${fontFamily}`;
    // Subtle embossed highlight
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillText(region, (pad + regionDividerX) * 0.5 + 2, H * 0.53 + 2);
    ctx.fillStyle = "#0b0f19";
    ctx.fillText(region, (pad + regionDividerX) * 0.5 + 1, H * 0.53);
  }

  // 2. Center Box: Free-form text (up to 8 chars, any A-Z, 0-9, spaces)
  const centerLeft = regionDividerX + 18;
  const centerRight = badgeStartX - 14;
  const centerW = centerRight - centerLeft;
  const centerX = (centerLeft + centerRight) * 0.5;

  if (text.length > 0) {
    // Auto-size cleanly so even 8 wide characters never touch the border/dividers
    let fontSize = 136;
    ctx.font = `900 ${fontSize}px ${fontFamily}`;
    let measured = ctx.measureText(text).width;
    const maxAllowedW = centerW - 18;
    while (measured > maxAllowedW && fontSize > 56) {
      fontSize -= 4;
      ctx.font = `900 ${fontSize}px ${fontFamily}`;
      measured = ctx.measureText(text).width;
    }

    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillText(text, centerX + 2, H * 0.53 + 2);
    ctx.fillStyle = "#0b0f19";
    ctx.fillText(text, centerX, H * 0.53);
  }

  // 3. Right Side: Authentic Uzbekistan Flag (top) + Blue "UZ" badge (bottom)
  const flagW = badgeW - 6;
  const flagH = Math.round(flagW * 0.52);
  const flagX = badgeStartX + (badgeW - flagW) * 0.5 - 2;
  const flagY = 34;

  drawUzbekistanFlagCanvas(ctx, flagX, flagY, flagW, flagH);

  // Subtle hairline frame around flag so white stripe reads sharply on white plate
  ctx.strokeStyle = "rgba(15, 23, 42, 0.35)";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(flagX, flagY, flagW, flagH);

  // Blue "UZ" lettering directly beneath the flag
  ctx.fillStyle = UZ_BADGE_BLUE;
  ctx.font = `900 72px ${fontFamily}`;
  ctx.fillText("UZ", flagX + flagW * 0.5, flagY + flagH + 46);
}

export interface MountedCarPlate {
  group: THREE.Group;
  update: (config: CarPlateConfig) => void;
  dispose: () => void;
}

/**
 * Create and mount an authentic rear (+Z facing) Uzbekistan 3D license plate onto a normalized car's bodyTilt.
 * Returns handles to live-update the canvas texture whenever the user edits the plate.
 */
export function attachLicensePlate(
  bodyTilt: THREE.Group,
  carId: PlayerCarId,
  initialConfig: CarPlateConfig
): MountedCarPlate {
  const mount = CAR_PLATE_MOUNTS[carId].rear;
  const group = new THREE.Group();
  group.name = `RearPlate_${carId}`;

  const canvas = document.createElement("canvas");
  canvas.width = PLATE_TEX_W;
  canvas.height = PLATE_TEX_H;
  renderLicensePlateCanvas(canvas, initialConfig);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  const frameGeo = new THREE.BoxGeometry(PLATE_WIDTH_M + 0.022, PLATE_HEIGHT_M + 0.020, 0.014);
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x11151d,
    roughness: 0.45,
    metalness: 0.65,
    envMapIntensity: 1.1,
  });

  const faceGeo = new THREE.PlaneGeometry(PLATE_WIDTH_M, PLATE_HEIGHT_M);
  const faceMat = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.30,
    metalness: 0.14,
    envMapIntensity: 1.15,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity: 0.12, // keeps text crisp and readable even at sunset/rainy angles
  });

  const frame = new THREE.Mesh(frameGeo, frameMat);
  frame.castShadow = false;
  frame.receiveShadow = true;
  group.add(frame);

  const face = new THREE.Mesh(faceGeo, faceMat);
  // Slightly proud of the frame face to prevent any Z-fighting
  face.position.z = 0.008;
  group.add(face);

  // Mounted flush on the rear bumper, facing outward along +Z
  group.position.set(mount.position[0], mount.position[1], mount.position[2]);
  group.rotation.set(mount.rotationX, 0, 0);
  if (mount.scale && mount.scale !== 1) {
    group.scale.setScalar(mount.scale);
  }

  group.visible = initialConfig.enabled;
  bodyTilt.add(group);

  const update = (config: CarPlateConfig): void => {
    group.visible = config.enabled;
    if (config.enabled) {
      renderLicensePlateCanvas(canvas, config);
      texture.needsUpdate = true;
    }
  };

  const dispose = (): void => {
    group.parent?.remove(group);
    frameGeo.dispose();
    frameMat.dispose();
    faceGeo.dispose();
    faceMat.dispose();
    texture.dispose();
  };

  return { group, update, dispose };
}
