import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  CAR_TARGET_LENGTH,
  DEFAULT_PLATE_CONFIG,
  getPlayerCarConfig,
  POLICE_PLATE_CONFIG,
  POLICE_TARGET_LENGTH,
  RIVAL_PLATE_CONFIG,
  RivalPaintOption,
  TRAFFIC_COLORS,
  TRUCK_COLORS,
  TRUCK_MAX_WIDTH,
  TRUCK_MODEL_PATH,
  TRUCK_TARGET_LENGTH,
  TRUCK_YAW_OFFSET,
} from "./constants";
import { attachLicensePlate, MountedCarPlate } from "./licensePlate";
import { createSoftGlowTexture } from "./textures";
import { getBodyColorPreset, getWheelColorPreset } from "./tuning";
import { BodyColorId, CarPlateConfig, PlayerCarConfig, PlayerCarId, WheelColorId } from "./types";

export interface NormalizedPlayerCar {
  id: PlayerCarId;
  root: THREE.Group;
  bodyTilt: THREE.Group;
  wheelSpinPivots: { pivot: THREE.Group; radius: number }[];
  wheelSteerPivots: THREE.Group[];
  headlightSpots: THREE.SpotLight[];
  nitroFlames: THREE.Group;
  revFlames: THREE.Group;
  size: THREE.Vector3;
  spinWheels: (dist: number) => void;
  applyBodyColor: (colorId: BodyColorId) => void;
  applyWheelColor: (colorId: WheelColorId) => void;
  applyPlate: (config: CarPlateConfig) => void;
  dispose: () => void;
}

export interface NormalizedTrafficCar {
  kind: "car" | "truck";
  root: THREE.Group;
  wheelSpinPivots: { pivot: THREE.Group; radius: number }[];
  wheelSpinDir: 1 | -1;
  chassisMaterials: THREE.MeshStandardMaterial[];
  blinkerLeftMat: THREE.MeshStandardMaterial | null;
  blinkerRightMat: THREE.MeshStandardMaterial | null;
  restBlinkerColor: number;
  restBlinkerEmissive: number;
  restBlinkerEmissiveIntensity: number;
  activeBlinkerColor: number;
  activeBlinkerEmissive: number;
  size: THREE.Vector3;
  halfWidth: number;
  halfLength: number;
  dispose: () => void;
}

export interface TrafficTemplate {
  normalizedRoot: THREE.Group;
  wheelNames: string[];
  wheelRadii: Record<string, number>;
  size: THREE.Vector3;
  halfWidth: number;
  halfLength: number;
  sharedHeadlightMat: THREE.MeshStandardMaterial;
  sharedTaillightMat: THREE.MeshStandardMaterial;
  sharedGlassMat: THREE.MeshStandardMaterial;
  sharedRimMat: THREE.MeshStandardMaterial;
  sharedTireMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export interface TruckTemplate {
  normalizedRoot: THREE.Group;
  wheelNames: string[];
  wheelRadii: Record<string, number>;
  size: THREE.Vector3;
  halfWidth: number;
  halfLength: number;
  sharedHeadlightMat: THREE.MeshStandardMaterial;
  sharedTaillightMat: THREE.MeshStandardMaterial;
  sharedWindowsMat: THREE.MeshStandardMaterial;
  sharedBlackMat: THREE.MeshStandardMaterial;
  sharedMetalLightMat: THREE.MeshStandardMaterial;
  sharedMetalDarkMat: THREE.MeshStandardMaterial;
  sharedTrimMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

const defaultLoader = new GLTFLoader();

function normalizeModelToRoad(model: THREE.Object3D, targetLength: number): {
  wrapper: THREE.Group;
  scale: number;
  size: THREE.Vector3;
} {
  // Both player.glb (Lamborghini Aventador) and traffic.glb (Nissan GTR) natively face +Z.
  // Rotate by PI around Y so both face forward along -Z down the highway.
  model.rotation.set(0, Math.PI, 0);
  model.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(model);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const maxHoriz = Math.max(rawSize.z, rawSize.x, 0.001);
  const scale = targetLength / maxHoriz;

  model.scale.setScalar(scale);
  model.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(model);
  const center = scaledBox.getCenter(new THREE.Vector3());

  // Center horizontally (X = 0, Z = 0) and rest bottom exactly on road surface (y = 0)
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= scaledBox.min.y;
  model.updateMatrixWorld(true);

  const wrapper = new THREE.Group();
  wrapper.add(model);

  const finalBox = new THREE.Box3().setFromObject(wrapper);
  const size = finalBox.getSize(new THREE.Vector3());

  return { wrapper, scale, size };
}

// Re-center a mesh's baked vertices into a dedicated pivot group located at its axle center
// Optionally split wheel triangles into rim (group 0) and rubber tire (group 1) along the rim lip radius
function setupWheelPivotFromMesh(
  mesh: THREE.Mesh,
  modelScale: number,
  addSteerPivot: boolean,
  wheelMaterials?: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial]
): { spinPivot: THREE.Group; steerPivot?: THREE.Group; radius: number } {
  const geo = mesh.geometry;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const center = bb.getCenter(new THREE.Vector3());
  const localRadius = Math.max((bb.max.y - bb.min.y) * 0.5, (bb.max.z - bb.min.z) * 0.5);
  const worldRadius = Math.max(0.22, localRadius * modelScale);

  const centeredGeo = geo.clone();
  centeredGeo.translate(-center.x, -center.y, -center.z);

  if (wheelMaterials && centeredGeo.index) {
    const pos = centeredGeo.getAttribute("position");
    const idx = centeredGeo.index;
    const rimIndices: number[] = [];
    const tireIndices: number[] = [];
    // Measured seam on player.glb wheels: rim lip ends ~0.72..0.75, tire sidewall starts ~0.78
    const rimCutoff = localRadius * 0.76;

    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i);
      const b = idx.getX(i + 1);
      const c = idx.getX(i + 2);
      const ra = Math.hypot(pos.getY(a), pos.getZ(a));
      const rb = Math.hypot(pos.getY(b), pos.getZ(b));
      const rc = Math.hypot(pos.getY(c), pos.getZ(c));
      const avgR = (ra + rb + rc) / 3;
      if (avgR < rimCutoff) {
        rimIndices.push(a, b, c);
      } else {
        tireIndices.push(a, b, c);
      }
    }

    if (rimIndices.length > 0 && tireIndices.length > 0) {
      const combined = new (idx.count > 65535 ? Uint32Array : Uint16Array)(
        rimIndices.length + tireIndices.length
      );
      combined.set(rimIndices, 0);
      combined.set(tireIndices, rimIndices.length);
      centeredGeo.setIndex(new THREE.BufferAttribute(combined, 1));
      centeredGeo.clearGroups();
      centeredGeo.addGroup(0, rimIndices.length, 0);
      centeredGeo.addGroup(rimIndices.length, tireIndices.length, 1);
      mesh.material = wheelMaterials;
    } else {
      mesh.material = wheelMaterials[0];
    }
  }

  mesh.geometry = centeredGeo;

  const spinPivot = new THREE.Group();
  spinPivot.name = `${mesh.name}_spin`;

  const parent = mesh.parent!;
  parent.remove(mesh);
  mesh.position.set(0, 0, 0);
  spinPivot.add(mesh);

  if (addSteerPivot) {
    const steerPivot = new THREE.Group();
    steerPivot.name = `${mesh.name}_steer`;
    steerPivot.position.copy(center);
    steerPivot.add(spinPivot);
    parent.add(steerPivot);
    return { spinPivot, steerPivot, radius: worldRadius };
  } else {
    spinPivot.position.copy(center);
    parent.add(spinPivot);
    return { spinPivot, radius: worldRadius };
  }
}

// Selectively recolor ONLY the yellow/amber body paint on player.glb's diffuse atlas
// while preserving carbon vents, grilles, taillights, headlights, and the Lamborghini emblem.
function buildRecoloredBodyTextureFromHex(
  sourceTex: THREE.Texture,
  hex: number,
  brightness: number
): THREE.CanvasTexture | null {
  const img = sourceTex.image as CanvasImageSource & { width?: number; height?: number };
  if (!img || !img.width || !img.height || typeof document === "undefined") return null;

  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const d = imageData.data;

  const targetR = (hex >> 16) & 0xff;
  const targetG = (hex >> 8) & 0xff;
  const targetB = hex & 0xff;
  const bright = brightness;

  // Keep the small Lamborghini nose bull emblem untouched
  const emblemMinX = w * 0.222;
  const emblemMaxX = w * 0.258;
  const emblemMinY = h * 0.032;
  const emblemMaxY = h * 0.068;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];

    const max = r > g ? (r > b ? r : b) : g > b ? g : b;
    const min = r < g ? (r < b ? r : b) : g < b ? g : b;
    const delta = max - min;
    if (max < 85 || delta < 42) continue;

    // Fast saturation check (HSV saturation)
    const sat = delta / max;
    if (sat < 0.42) continue;

    // Fast hue check for the Aventador's warm yellow/amber paint (~28°..62°)
    let hue = 0;
    if (max === r) {
      hue = ((g - b) / delta + (g < b ? 6 : 0)) * 60;
    } else if (max === g) {
      hue = ((b - r) / delta + 2) * 60;
    } else {
      hue = ((r - g) / delta + 4) * 60;
    }
    if (hue < 24 || hue > 66) continue;

    // Preserve the small Lamborghini nose emblem
    const px = (i >> 2) % w;
    const py = Math.floor((i >> 2) / w);
    if (px >= emblemMinX && px <= emblemMaxX && py >= emblemMinY && py <= emblemMaxY) {
      continue;
    }

    // Soft feather at the edges of the yellow hue range so transitions stay silky smooth
    const lum = Math.min(1.22, Math.max(0.35, (0.299 * r + 0.587 * g + 0.114 * b) / 192));
    const nr = Math.min(255, Math.max(0, targetR * lum * bright));
    const ng = Math.min(255, Math.max(0, targetG * lum * bright));
    const nb = Math.min(255, Math.max(0, targetB * lum * bright));

    let blend = 1.0;
    if (hue < 31) blend = (hue - 24) / 7;
    else if (hue > 58) blend = (66 - hue) / 8;
    if (sat < 0.52) blend *= (sat - 0.42) / 0.1;

    d[i] = Math.round(r + (nr - r) * blend);
    d[i + 1] = Math.round(g + (ng - g) * blend);
    d[i + 2] = Math.round(b + (nb - b) * blend);
  }

  ctx.putImageData(imageData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = sourceTex.flipY;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = sourceTex.wrapS;
  tex.wrapT = sourceTex.wrapT;
  tex.anisotropy = sourceTex.anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildRecoloredBodyTexture(
  sourceTex: THREE.Texture,
  colorId: BodyColorId
): THREE.CanvasTexture | null {
  const preset = getBodyColorPreset(colorId);
  return buildRecoloredBodyTextureFromHex(sourceTex, preset.hex, preset.brightness);
}

// Re-center a multi-mesh wheel group (like traffic.glb Circle/Circle.001/Circle.002/Circle.003)
function setupWheelPivotFromObject(
  obj: THREE.Object3D,
  modelScale: number
): { pivot: THREE.Group; radius: number } {
  obj.updateMatrixWorld(true);
  const bb = new THREE.Box3();
  const meshes: THREE.Mesh[] = [];
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.computeBoundingBox();
      if (child.geometry.boundingBox) {
        bb.union(child.geometry.boundingBox);
      }
      meshes.push(child);
    }
  });
  const center = bb.getCenter(new THREE.Vector3());
  const localRadius = Math.max((bb.max.y - bb.min.y) * 0.5, (bb.max.z - bb.min.z) * 0.5);
  const worldRadius = Math.max(0.22, localRadius * modelScale);

  for (const m of meshes) {
    const centeredGeo = m.geometry.clone();
    centeredGeo.translate(-center.x, -center.y, -center.z);
    m.geometry = centeredGeo;
  }

  const parent = obj.parent!;
  parent.remove(obj);
  const pivot = new THREE.Group();
  pivot.name = `${obj.name}_pivot`;
  pivot.position.copy(center);
  obj.position.set(0, 0, 0);
  pivot.add(obj);
  parent.add(pivot);

  return { pivot, radius: worldRadius };
}

// Cached raw clone of /models/player.glb so Race Mode spawns a Rival Lamborghini
// instantly with ZERO extra network downloads!
let cachedRawLamboScene: THREE.Group | null = null;

export function disposeCachedRivalTemplate(): void {
  cachedRawLamboScene = null;
}

function buildLamboCarFromScene(
  model: THREE.Group,
  options?: {
    isRival?: boolean;
    initialPlate?: CarPlateConfig;
    rivalPaint?: RivalPaintOption;
  }
): NormalizedPlayerCar {
  const wheelMeshes: { mesh: THREE.Mesh; isFront: boolean }[] = [];
  let bodyMat: THREE.MeshStandardMaterial | null = null;
  let originalBodyMap: THREE.Texture | null = null;
  let originalBodyMetalRoughMap: THREE.Texture | null = null;
  let wheelRimMat: THREE.MeshStandardMaterial | null = null;
  let wheelTireMat: THREE.MeshStandardMaterial | null = null;
  let originalWheelMap: THREE.Texture | null = null;
  let originalWheelMetalRoughMap: THREE.Texture | null = null;

  model.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;

      const name = child.name;
      const isWheel =
        name === "Lamborghini_Aventador_Wheel_FL" ||
        name === "Lamborghini_Aventador_Wheel_FR" ||
        name === "Lamborghini_Aventador_Wheel_RL" ||
        name === "Lamborghini_Aventador_Wheel_RR";
      const isBody = name === "Lamborghini_Aventador_Body";

      // Clone materials separately for body vs wheels because player.glb shares one material for both!
      if (isBody && child.material instanceof THREE.MeshStandardMaterial) {
        const clonedBody = child.material.clone();
        clonedBody.metalness = 0.68;
        clonedBody.roughness = 0.22;
        clonedBody.envMapIntensity = 1.5;
        clonedBody.needsUpdate = true;
        child.material = clonedBody;
        bodyMat = clonedBody;
        originalBodyMap = clonedBody.map;
        originalBodyMetalRoughMap = clonedBody.metalnessMap ?? clonedBody.roughnessMap ?? null;
      } else if (isWheel && child.material instanceof THREE.MeshStandardMaterial) {
        if (!wheelRimMat || !wheelTireMat) {
          wheelRimMat = child.material.clone();
          wheelRimMat.name = options?.isRival ? "Rival_Wheel_Rim" : "Aventador_Wheel_Rim";
          wheelRimMat.metalness = 0.68;
          wheelRimMat.roughness = 0.28;
          wheelRimMat.envMapIntensity = 1.4;
          wheelRimMat.needsUpdate = true;
          originalWheelMap = wheelRimMat.map;
          originalWheelMetalRoughMap = wheelRimMat.metalnessMap ?? wheelRimMat.roughnessMap ?? null;

          wheelTireMat = child.material.clone();
          wheelTireMat.name = options?.isRival ? "Rival_Wheel_Tire" : "Aventador_Wheel_Tire";
          wheelTireMat.metalness = 0.08;
          wheelTireMat.roughness = 0.88;
          wheelTireMat.envMapIntensity = 0.45;
          wheelTireMat.needsUpdate = true;
        }
        wheelMeshes.push({ mesh: child, isFront: name.endsWith("_FL") || name.endsWith("_FR") });
      } else {
        // Enhance glass & any other materials
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          if (m instanceof THREE.MeshStandardMaterial) {
            if (m.name.toLowerCase().includes("glass")) {
              m.color.setHex(0x0b1220);
              m.metalness = 0.92;
              m.roughness = 0.08;
              m.transparent = true;
              m.opacity = 0.88;
              m.envMapIntensity = 1.8;
            } else {
              m.metalness = Math.min(0.82, Math.max(0.55, m.metalness));
              m.roughness = Math.min(0.32, m.roughness * 0.38);
              m.envMapIntensity = 1.45;
            }
            m.needsUpdate = true;
          }
        });
      }
    }
  });

  const { wrapper, scale, size } = normalizeModelToRoad(model, CAR_TARGET_LENGTH);

  // Set up wheel pivots cleanly AFTER scaling (local geometry coords are pre-scale)
  // Also split rim/spoke vs rubber tire triangles so rim colors stay crisp and tires stay black.
  const wheelSpinPivots: { pivot: THREE.Group; radius: number }[] = [];
  const wheelSteerPivots: THREE.Group[] = [];
  const wheelMatPair: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial] | undefined =
    wheelRimMat && wheelTireMat ? [wheelRimMat, wheelTireMat] : undefined;

  for (const wm of wheelMeshes) {
    const res = setupWheelPivotFromMesh(wm.mesh, scale, wm.isFront, wheelMatPair);
    wheelSpinPivots.push({ pivot: res.spinPivot, radius: res.radius });
    if (res.steerPivot) wheelSteerPivots.push(res.steerPivot);
  }

  // Cache recolored body textures so switching swatches is instantaneous
  const bodyTexCache = new Map<BodyColorId, THREE.CanvasTexture>();
  let rivalCustomTex: THREE.CanvasTexture | null = null;

  const applyBodyColor = (colorId: BodyColorId): void => {
    if (!bodyMat) return;
    const preset = getBodyColorPreset(colorId);
    if (preset.isOriginal || !originalBodyMap) {
      bodyMat.map = originalBodyMap;
      bodyMat.color.setHex(0xffffff);
      bodyMat.metalnessMap = originalBodyMetalRoughMap;
      bodyMat.roughnessMap = originalBodyMetalRoughMap;
    } else {
      let cached = bodyTexCache.get(colorId);
      if (!cached) {
        const built = buildRecoloredBodyTexture(originalBodyMap, colorId);
        if (built) {
          bodyTexCache.set(colorId, built);
          cached = built;
        }
      }
      if (cached) {
        bodyMat.map = cached;
        bodyMat.color.setHex(0xffffff);
      } else {
        bodyMat.map = null;
        bodyMat.color.setHex(preset.hex);
      }
      bodyMat.metalnessMap = null;
      bodyMat.roughnessMap = null;
    }
    bodyMat.metalness = preset.metalness;
    bodyMat.roughness = preset.roughness;
    bodyMat.envMapIntensity = preset.envMapIntensity;
    bodyMat.needsUpdate = true;
  };

  const applyWheelColor = (colorId: WheelColorId): void => {
    if (!wheelRimMat) return;
    const preset = getWheelColorPreset(colorId);
    if (preset.isOriginal) {
      wheelRimMat.map = originalWheelMap;
      wheelRimMat.color.setHex(0xffffff);
      wheelRimMat.metalnessMap = originalWheelMetalRoughMap;
      wheelRimMat.roughnessMap = originalWheelMetalRoughMap;
    } else {
      wheelRimMat.map = null;
      wheelRimMat.metalnessMap = null;
      wheelRimMat.roughnessMap = null;
      wheelRimMat.color.setHex(preset.hex);
    }
    wheelRimMat.metalness = preset.metalness;
    wheelRimMat.roughness = preset.roughness;
    wheelRimMat.envMapIntensity = preset.envMapIntensity;
    wheelRimMat.needsUpdate = true;
  };

  // Apply custom rival contrasting paint & rim styling if spawning as AI rival
  if (options?.rivalPaint) {
    const paint = options.rivalPaint;
    if (bodyMat) {
      const bm = bodyMat as THREE.MeshStandardMaterial;
      if (originalBodyMap) {
        const built = buildRecoloredBodyTextureFromHex(originalBodyMap, paint.hex, paint.brightness);
        if (built) {
          rivalCustomTex = built;
          bm.map = built;
          bm.color.setHex(0xffffff);
        } else {
          bm.map = null;
          bm.color.setHex(paint.hex);
        }
      } else {
        bm.map = null;
        bm.color.setHex(paint.hex);
      }
      bm.metalnessMap = null;
      bm.roughnessMap = null;
      bm.metalness = paint.metalness;
      bm.roughness = paint.roughness;
      bm.envMapIntensity = paint.envMapIntensity;
      bm.needsUpdate = true;
    }
    if (wheelRimMat) {
      const wm = wheelRimMat as THREE.MeshStandardMaterial;
      wm.map = null;
      wm.metalnessMap = null;
      wm.roughnessMap = null;
      wm.color.setHex(paint.wheelHex);
      wm.metalness = paint.wheelMetalness;
      wm.roughness = paint.wheelRoughness;
      wm.envMapIntensity = paint.wheelMetalness > 0.75 ? 1.75 : 1.15;
      wm.needsUpdate = true;
    }
  }

  // Build hierarchical root -> bodyTilt -> wrapper so steering tilts/rolls car cleanly
  const root = new THREE.Group();
  root.name = options?.isRival ? "RivalCarRoot" : "PlayerCarRoot";
  const bodyTilt = new THREE.Group();
  bodyTilt.name = options?.isRival ? "RivalCarTilt" : "PlayerCarTilt";
  bodyTilt.add(wrapper);
  root.add(bodyTilt);

  // Ground contact shadow blob under car for extra grounding even on fast mobile GPUs
  const shadowGeo = new THREE.PlaneGeometry(size.x * 1.15, size.z * 1.1);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const shadowTex = createSoftGlowTexture("rgba(0,0,0,0.88)", "rgba(0,0,0,0.45)");
  shadowMat.map = shadowTex;
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.02, 0);
  root.add(contactShadow);

  // Invisible SpotLights only on the player car (saves light slots on mobile for the rival)
  const headlightSpots: THREE.SpotLight[] = [];
  if (!options?.isRival) {
    const frontZ = -size.z * 0.47;
    const hlY = size.y * 0.56;
    const hlX = size.x * 0.34;
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xedf6ff, 0, 52, Math.PI * 0.21, 0.58, 1.25);
      spot.position.set(side * hlX, hlY + 0.12, frontZ - 0.1);
      spot.target.position.set(side * hlX * 0.9, 0.0, frontZ - 28);
      bodyTilt.add(spot);
      bodyTilt.add(spot.target);
      headlightSpots.push(spot);
    }
  }

  // Dual electric-blue Nitro exhaust flames (also powers rival surge bursts!)
  const nitroFlames = new THREE.Group();
  nitroFlames.visible = false;
  const flameOuterGeo = new THREE.ConeGeometry(0.14, 1.35, 10);
  flameOuterGeo.rotateX(Math.PI / 2); // point backward (+Z)
  const flameInnerGeo = new THREE.ConeGeometry(0.08, 0.9, 8);
  flameInnerGeo.rotateX(Math.PI / 2);
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: options?.isRival ? 0xf97316 : 0x0ea5e9,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: options?.isRival ? 0xffedd5 : 0xe0f2fe,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (const offset of [-0.22, -0.07, 0.07, 0.22]) {
    const f = new THREE.Group();
    const outer = new THREE.Mesh(flameOuterGeo, flameOuterMat);
    outer.position.z = 0.65;
    const inner = new THREE.Mesh(flameInnerGeo, flameInnerMat);
    inner.position.z = 0.42;
    f.add(outer, inner);
    f.position.set(offset, 0.34, size.z * 0.48);
    nitroFlames.add(f);
  }
  bodyTilt.add(nitroFlames);

  // Subtle amber/orange exhaust backfire flames for Tuning panel "Gaz berib ko'rish" rev pops
  const revFlames = new THREE.Group();
  revFlames.visible = false;
  const revOuterGeo = new THREE.ConeGeometry(0.1, 0.72, 10);
  revOuterGeo.rotateX(Math.PI / 2);
  const revInnerGeo = new THREE.ConeGeometry(0.055, 0.45, 8);
  revInnerGeo.rotateX(Math.PI / 2);
  const revOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff6a00,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const revInnerMat = new THREE.MeshBasicMaterial({
    color: 0xfff3b0,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const offset of [-0.18, -0.06, 0.06, 0.18]) {
    const rf = new THREE.Group();
    const outer = new THREE.Mesh(revOuterGeo, revOuterMat);
    outer.position.z = 0.35;
    const inner = new THREE.Mesh(revInnerGeo, revInnerMat);
    inner.position.z = 0.22;
    rf.add(outer, inner);
    rf.position.set(offset, 0.34, size.z * 0.49);
    revFlames.add(rf);
  }
  bodyTilt.add(revFlames);

  // Mount authentic rear (+Z facing) Uzbekistan 3D license plate onto bodyTilt
  const plate: MountedCarPlate = attachLicensePlate(
    bodyTilt,
    "lambo",
    options?.initialPlate ?? DEFAULT_PLATE_CONFIG
  );
  const applyPlate = (config: CarPlateConfig): void => {
    plate.update(config);
  };

  const dispose = () => {
    plate.dispose();
    bodyTexCache.forEach((t) => t.dispose());
    bodyTexCache.clear();
    rivalCustomTex?.dispose();
    rivalCustomTex = null;
    bodyMat?.dispose();
    wheelRimMat?.dispose();
    wheelTireMat?.dispose();
    shadowGeo.dispose();
    shadowMat.dispose();
    shadowTex.dispose();
    flameOuterGeo.dispose();
    flameInnerGeo.dispose();
    flameOuterMat.dispose();
    flameInnerMat.dispose();
    revOuterGeo.dispose();
    revInnerGeo.dispose();
    revOuterMat.dispose();
    revInnerMat.dispose();
  };

  const spinWheels = (dist: number) => {
    // Inside the Y-PI rotated wrapper, local +X faces world -X, so +rotation.x rolls forward toward world -Z.
    for (const w of wheelSpinPivots) {
      w.pivot.rotation.x += dist / w.radius;
    }
  };

  return {
    id: "lambo",
    root,
    bodyTilt,
    wheelSpinPivots,
    wheelSteerPivots,
    headlightSpots,
    nitroFlames,
    revFlames,
    size,
    spinWheels,
    applyBodyColor,
    applyWheelColor,
    applyPlate,
    dispose,
  };
}

export async function loadPlayerCar(
  onProgress?: (pct: number) => void,
  manager?: THREE.LoadingManager
): Promise<NormalizedPlayerCar> {
  const gltfLoader = manager ? new GLTFLoader(manager) : defaultLoader;
  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    gltfLoader.load(
      "/models/player.glb",
      (data) => resolve(data),
      (evt) => {
        if (evt.total > 0 && onProgress) onProgress(Math.min(1, evt.loaded / evt.total));
      },
      (err) => reject(err)
    );
  });

  // Cache pristine unmutated clone for Rival Lamborghini in Race Mode (zero extra network downloads!)
  if (!cachedRawLamboScene) {
    cachedRawLamboScene = gltf.scene.clone(true);
  }

  return buildLamboCarFromScene(gltf.scene);
}

/**
 * Spawns an independent AI Rival Lamborghini Aventador directly from the preloaded
 * /models/player.glb cache with a contrasting paint, sleek rims, and custom UZ plate.
 */
export function createRivalLamboFromCache(
  paint: RivalPaintOption
): NormalizedPlayerCar | null {
  if (!cachedRawLamboScene) return null;
  const cloned = cachedRawLamboScene.clone(true);
  return buildLamboCarFromScene(cloned, {
    isRival: true,
    rivalPaint: paint,
    initialPlate: RIVAL_PLATE_CONFIG,
  });
}

// Compute a tight vertex-level bounding box of `obj` in `space`'s local coordinate frame.
// Essential for models with baked quaternion rotations where AABB corners inflate bounds.
function computeTightBoxInSpace(obj: THREE.Object3D, space: THREE.Object3D): THREE.Box3 {
  space.updateMatrixWorld(true);
  obj.updateMatrixWorld(true);
  const invSpace = new THREE.Matrix4().copy(space.matrixWorld).invert();
  const relMatrix = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const box = new THREE.Box3();

  obj.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const pos = child.geometry.getAttribute("position");
    if (!pos) return;
    relMatrix.multiplyMatrices(invSpace, child.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(relMatrix);
      box.expandByPoint(v);
    }
  });

  return box;
}

// Shared helper to attach grounding shadow, invisible weather SpotLights, Nitro flames, and Rev flames
function buildPlayerCarRig(
  carId: PlayerCarId,
  wrapper: THREE.Group,
  size: THREE.Vector3
): {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  headlightSpots: THREE.SpotLight[];
  nitroFlames: THREE.Group;
  revFlames: THREE.Group;
  applyPlate: (config: CarPlateConfig) => void;
  disposeRig: () => void;
} {
  const root = new THREE.Group();
  root.name = `PlayerCarRoot_${carId}`;
  const bodyTilt = new THREE.Group();
  bodyTilt.name = `PlayerCarTilt_${carId}`;
  bodyTilt.add(wrapper);
  root.add(bodyTilt);

  // Ground contact shadow blob under car for extra grounding even on fast mobile GPUs
  const shadowGeo = new THREE.PlaneGeometry(size.x * 1.15, size.z * 1.1);
  const shadowTex = createSoftGlowTexture("rgba(0,0,0,0.88)", "rgba(0,0,0,0.45)");
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    map: shadowTex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.02, 0);
  root.add(contactShadow);

  // Invisible SpotLights only to illuminate the road ahead in Rainy/Snowy weather
  // (zero visible placeholder meshes attached to the car)
  const headlightSpots: THREE.SpotLight[] = [];
  const frontZ = -size.z * 0.47;
  const hlY = size.y * 0.56;
  const hlX = size.x * 0.34;

  for (const side of [-1, 1]) {
    const spot = new THREE.SpotLight(0xedf6ff, 0, 52, Math.PI * 0.21, 0.58, 1.25);
    spot.position.set(side * hlX, hlY + 0.12, frontZ - 0.1);
    spot.target.position.set(side * hlX * 0.9, 0.0, frontZ - 28);
    bodyTilt.add(spot);
    bodyTilt.add(spot.target);
    headlightSpots.push(spot);
  }

  // Dual electric-blue Nitro exhaust flames
  const nitroFlames = new THREE.Group();
  nitroFlames.visible = false;
  const flameOuterGeo = new THREE.ConeGeometry(0.14, 1.35, 10);
  flameOuterGeo.rotateX(Math.PI / 2);
  const flameInnerGeo = new THREE.ConeGeometry(0.08, 0.9, 8);
  flameInnerGeo.rotateX(Math.PI / 2);
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const pipeSpread = Math.min(0.42, size.x * 0.22);
  for (const frac of [-1, -0.32, 0.32, 1]) {
    const f = new THREE.Group();
    const outer = new THREE.Mesh(flameOuterGeo, flameOuterMat);
    outer.position.z = 0.65;
    const inner = new THREE.Mesh(flameInnerGeo, flameInnerMat);
    inner.position.z = 0.42;
    f.add(outer, inner);
    f.position.set(frac * pipeSpread, Math.max(0.24, size.y * 0.26), size.z * 0.48);
    nitroFlames.add(f);
  }
  bodyTilt.add(nitroFlames);

  // Amber/orange exhaust backfire flames for Tuning panel "Gaz berib ko'rish" rev pops
  const revFlames = new THREE.Group();
  revFlames.visible = false;
  const revOuterGeo = new THREE.ConeGeometry(0.1, 0.72, 10);
  revOuterGeo.rotateX(Math.PI / 2);
  const revInnerGeo = new THREE.ConeGeometry(0.055, 0.45, 8);
  revInnerGeo.rotateX(Math.PI / 2);
  const revOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff6a00,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const revInnerMat = new THREE.MeshBasicMaterial({
    color: 0xfff3b0,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const frac of [-1, -0.32, 0.32, 1]) {
    const rf = new THREE.Group();
    const outer = new THREE.Mesh(revOuterGeo, revOuterMat);
    outer.position.z = 0.35;
    const inner = new THREE.Mesh(revInnerGeo, revInnerMat);
    inner.position.z = 0.22;
    rf.add(outer, inner);
    rf.position.set(frac * pipeSpread * 0.85, Math.max(0.24, size.y * 0.26), size.z * 0.49);
    revFlames.add(rf);
  }
  bodyTilt.add(revFlames);

  // Mount authentic rear (+Z facing) Uzbekistan 3D license plate onto bodyTilt
  const plate: MountedCarPlate = attachLicensePlate(bodyTilt, carId, DEFAULT_PLATE_CONFIG);
  const applyPlate = (config: CarPlateConfig): void => {
    plate.update(config);
  };

  const disposeRig = () => {
    plate.dispose();
    shadowGeo.dispose();
    shadowMat.dispose();
    shadowTex.dispose();
    flameOuterGeo.dispose();
    flameInnerGeo.dispose();
    flameOuterMat.dispose();
    flameInnerMat.dispose();
    revOuterGeo.dispose();
    revInnerGeo.dispose();
    revOuterMat.dispose();
    revInnerMat.dispose();
  };

  return { root, bodyTilt, headlightSpots, nitroFlames, revFlames, applyPlate, disposeRig };
}

// Wrap each wheel object (Mesh or multi-primitive Group) in an axis-aligned pivot THREE.Group
// centered at its tight Box3 center in normalized car-local space (-Z forward, +X right, +Y up)
// so rotating around X never wobbles.
function wrapWheelsInCarSpace(
  wrapper: THREE.Group,
  wheelObjects: THREE.Object3D[]
): {
  wheelSpinPivots: { pivot: THREE.Group; radius: number }[];
  wheelSteerPivots: THREE.Group[];
} {
  const wheelSpinPivots: { pivot: THREE.Group; radius: number }[] = [];
  const wheelSteerPivots: THREE.Group[] = [];

  wrapper.updateMatrixWorld(true);

  const wheelInfos = wheelObjects.map((obj) => {
    const box = computeTightBoxInSpace(obj, wrapper);
    const center = box.getCenter(new THREE.Vector3());
    const sz = box.getSize(new THREE.Vector3());
    const radius = Math.max(0.22, Math.max(sz.y, sz.z) * 0.5);
    // In normalized -Z-facing space, front wheels have negative Z
    const isFront = center.z < 0;
    return { obj, center, radius, isFront };
  });

  for (const info of wheelInfos) {
    const spinPivot = new THREE.Group();
    spinPivot.name = `${info.obj.name}_spin`;

    if (info.isFront) {
      const steerPivot = new THREE.Group();
      steerPivot.name = `${info.obj.name}_steer`;
      steerPivot.position.copy(info.center);
      steerPivot.add(spinPivot);
      wrapper.add(steerPivot);
      wheelSteerPivots.push(steerPivot);
    } else {
      spinPivot.position.copy(info.center);
      wrapper.add(spinPivot);
    }

    wrapper.updateMatrixWorld(true);
    spinPivot.attach(info.obj);
    wheelSpinPivots.push({ pivot: spinPivot, radius: info.radius });
  }

  return { wheelSpinPivots, wheelSteerPivots };
}

// Normalize a model using precise vertex bounds so longest horizontal axis lies along Z,
// facing -Z, scaled to CAR_TARGET_LENGTH, horizontally centered, bottom resting cleanly at y = 0.
function normalizeModelTight(
  model: THREE.Object3D,
  yawOffset: number,
  autoAlignToZ: boolean
): { wrapper: THREE.Group; size: THREE.Vector3 } {
  const wrapper = new THREE.Group();
  wrapper.add(model);

  model.rotation.set(0, yawOffset, 0);
  model.position.set(0, 0, 0);
  model.scale.setScalar(1);
  wrapper.updateMatrixWorld(true);

  let box = computeTightBoxInSpace(model, wrapper);
  let rawSize = box.getSize(new THREE.Vector3());

  // Safety check: if caller asked to auto-align longest horizontal axis to Z and X is still longer
  if (autoAlignToZ && rawSize.x > rawSize.z) {
    model.rotation.set(0, yawOffset + Math.PI / 2, 0);
    wrapper.updateMatrixWorld(true);
    box = computeTightBoxInSpace(model, wrapper);
    rawSize = box.getSize(new THREE.Vector3());
  }

  const maxHoriz = Math.max(rawSize.z, rawSize.x, 0.001);
  const scale = CAR_TARGET_LENGTH / maxHoriz;
  model.scale.setScalar(scale);
  wrapper.updateMatrixWorld(true);

  const scaledBox = computeTightBoxInSpace(model, wrapper);
  const center = scaledBox.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= scaledBox.min.y;
  wrapper.updateMatrixWorld(true);

  const finalBox = computeTightBoxInSpace(model, wrapper);
  const size = finalBox.getSize(new THREE.Vector3());
  return { wrapper, size };
}

// Load Car 2 (/models/player2.glb) — single shared texture-atlas material ("Material" / PCC_TextureAtlas.png)
async function loadAtlasPlayerCar(
  config: PlayerCarConfig,
  onProgress?: (pct: number) => void,
  manager?: THREE.LoadingManager
): Promise<NormalizedPlayerCar> {
  const gltfLoader = manager ? new GLTFLoader(manager) : defaultLoader;
  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    gltfLoader.load(
      config.path,
      (data) => resolve(data),
      (evt) => {
        if (evt.total > 0 && onProgress) onProgress(Math.min(1, evt.loaded / evt.total));
      },
      (err) => reject(err)
    );
  });

  const model = gltf.scene;
  const wheelMeshes: THREE.Mesh[] = [];
  let bodyMat: THREE.MeshStandardMaterial | null = null;
  let wheelMat: THREE.MeshStandardMaterial | null = null;

  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;

    const normalizedName = child.name.replace(/\./g, "");
    const isWheel =
      normalizedName === "Cylinder001" ||
      normalizedName === "Cylinder002" ||
      normalizedName === "Cylinder003" ||
      normalizedName === "Cylinder004";
    const isBody = normalizedName === "Cylinder";

    const srcMat = child.material;
    if (isBody && srcMat instanceof THREE.MeshStandardMaterial) {
      const cloned = srcMat.clone();
      cloned.name = "Car2_Body_Atlas";
      cloned.color.setHex(0xffffff);
      cloned.metalness = 0.56;
      cloned.roughness = 0.28;
      cloned.envMapIntensity = 1.45;
      cloned.needsUpdate = true;
      child.material = cloned;
      bodyMat = cloned;
    } else if (isWheel && srcMat instanceof THREE.MeshStandardMaterial) {
      if (!wheelMat) {
        wheelMat = srcMat.clone();
        wheelMat.name = "Car2_Wheel_Atlas";
        wheelMat.color.setHex(0xffffff);
        wheelMat.metalness = 0.45;
        wheelMat.roughness = 0.42;
        wheelMat.envMapIntensity = 1.25;
        wheelMat.needsUpdate = true;
      }
      child.material = wheelMat;
      wheelMeshes.push(child);
    }
  });

  const { wrapper, size } = normalizeModelTight(model, config.yawOffset, true);
  const { wheelSpinPivots, wheelSteerPivots } = wrapWheelsInCarSpace(wrapper, wheelMeshes);
  const rig = buildPlayerCarRig(config.id, wrapper, size);

  const applyBodyColor = (colorId: BodyColorId): void => {
    if (!bodyMat) return;
    const preset = getBodyColorPreset(colorId);
    if (preset.isOriginal) {
      bodyMat.color.setHex(0xffffff);
      bodyMat.metalness = 0.56;
      bodyMat.roughness = 0.28;
      bodyMat.envMapIntensity = 1.45;
    } else {
      bodyMat.color.setHex(preset.hex);
      bodyMat.metalness = Math.min(0.76, preset.metalness);
      bodyMat.roughness = Math.max(0.18, preset.roughness);
      bodyMat.envMapIntensity = preset.envMapIntensity;
    }
    bodyMat.needsUpdate = true;
  };

  const applyWheelColor = (colorId: WheelColorId): void => {
    if (!wheelMat) return;
    const preset = getWheelColorPreset(colorId);
    if (preset.isOriginal) {
      wheelMat.color.setHex(0xffffff);
      wheelMat.metalness = 0.45;
      wheelMat.roughness = 0.42;
      wheelMat.envMapIntensity = 1.25;
    } else {
      wheelMat.color.setHex(preset.hex);
      wheelMat.metalness = Math.min(0.85, preset.metalness);
      wheelMat.roughness = Math.max(0.18, preset.roughness);
      wheelMat.envMapIntensity = preset.envMapIntensity;
    }
    wheelMat.needsUpdate = true;
  };

  const spinWheels = (dist: number) => {
    // In unrotated car-local space (-Z forward, +X right), negative rotation.x rolls top of wheel forward toward -Z.
    for (const w of wheelSpinPivots) {
      w.pivot.rotation.x -= dist / w.radius;
    }
  };

  const dispose = () => {
    rig.disposeRig();
    bodyMat?.dispose();
    wheelMat?.dispose();
  };

  return {
    id: config.id,
    root: rig.root,
    bodyTilt: rig.bodyTilt,
    wheelSpinPivots,
    wheelSteerPivots,
    headlightSpots: rig.headlightSpots,
    nitroFlames: rig.nitroFlames,
    revFlames: rig.revFlames,
    size,
    spinWheels,
    applyBodyColor,
    applyWheelColor,
    applyPlate: rig.applyPlate,
    dispose,
  };
}

// Cached raw clone of /models/player3.glb (2015 Dodge Challenger) so Police Chase Mode
// spawns a YPX Police Interceptor instantly with ZERO extra network downloads!
let cachedRawDodgeScene: THREE.Group | null = null;

export function disposeCachedPoliceTemplate(): void {
  cachedRawDodgeScene = null;
}

export interface PoliceCarInstance {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  wheelSpinPivots: { pivot: THREE.Group; radius: number }[];
  wheelSteerPivots: THREE.Group[];
  size: THREE.Vector3;
  spinWheels: (dist: number) => void;
  updateStrobe: (time: number, intensityScale?: number) => void;
  dispose: () => void;
}

// Load Car 3 (/models/player3.glb) — multi-material 2015 Dodge Challenger
// Strips embedded KHR_lights_punctual Light and Camera nodes so scene lighting/camera stay untouched.
async function loadMultiMatPlayerCar(
  config: PlayerCarConfig,
  onProgress?: (pct: number) => void,
  manager?: THREE.LoadingManager
): Promise<NormalizedPlayerCar> {
  const gltfLoader = manager ? new GLTFLoader(manager) : defaultLoader;
  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    gltfLoader.load(
      config.path,
      (data) => resolve(data),
      (evt) => {
        if (evt.total > 0 && onProgress) onProgress(Math.min(1, evt.loaded / evt.total));
      },
      (err) => reject(err)
    );
  });

  // Cache pristine unmutated clone for YPX Police Dodge Challenger in Police Chase Mode!
  if (!cachedRawDodgeScene) {
    cachedRawDodgeScene = gltf.scene.clone(true);
  }

  const model = gltf.scene;

  // Strip embedded Light and Camera nodes BEFORE normalization or adding to scene
  const nodesToRemove: THREE.Object3D[] = [];
  model.traverse((child) => {
    const isLightNode =
      child instanceof THREE.Light ||
      child.name === "Light" ||
      child.name.toLowerCase().includes("punctual");
    const isCameraNode =
      child instanceof THREE.Camera ||
      child.name === "Camera";
    if (isLightNode || isCameraNode) {
      nodesToRemove.push(child);
    }
  });
  for (const node of nodesToRemove) {
    node.parent?.remove(node);
  }

  // GLTFLoader strips dots via PropertyBinding.sanitizeNodeName (e.g. "Wheel.001" -> "Wheel001")
  const WHEEL_NODE_NAMES = new Set([
    "Wheel.001", "Wheel.002", "Wheel.003", "Wheel.004",
    "Wheel001", "Wheel002", "Wheel003", "Wheel004",
  ]);
  const wheelObjects: THREE.Object3D[] = [];
  const bodyMats: THREE.MeshStandardMaterial[] = [];
  const wheelRimMats: THREE.MeshStandardMaterial[] = [];
  let clonedBodyMat: THREE.MeshStandardMaterial | null = null;
  let originalBodyColor: THREE.Color | null = null;
  let clonedWheelRimMat: THREE.MeshStandardMaterial | null = null;
  let originalWheelColor: THREE.Color | null = null;

  const isInsideWheel = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== model) {
      if (WHEEL_NODE_NAMES.has(cur.name)) return true;
      cur = cur.parent;
    }
    return false;
  };

  // Collect exact wheel node objects (GLTFLoader creates Groups for multi-primitive meshes!)
  model.traverse((child) => {
    if (WHEEL_NODE_NAMES.has(child.name)) {
      wheelObjects.push(child);
    }
  });

  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;

    const inWheel = isInsideWheel(child);
    const isMulti = Array.isArray(child.material);
    const mats = isMulti ? (child.material as THREE.Material[]) : [child.material];
    const nextMats = mats.map((m) => {
      if (!(m instanceof THREE.MeshStandardMaterial)) return m;

      // Recolor ONLY the "Body" material (shared across Plane, Hood_0.001, Cube.001)
      if (m.name === "Body") {
        if (!clonedBodyMat) {
          clonedBodyMat = m.clone();
          clonedBodyMat.name = "Car3_Body";
          originalBodyColor = clonedBodyMat.color.clone();
          clonedBodyMat.metalness = 0.68;
          clonedBodyMat.roughness = 0.2;
          clonedBodyMat.envMapIntensity = 1.55;
          clonedBodyMat.needsUpdate = true;
          bodyMats.push(clonedBodyMat);
        }
        return clonedBodyMat;
      }

      // Recolor ONLY the "Middle" material on Wheel.001–Wheel.004 (keeps Tire 0 / Tire 1 black rubber)
      if (inWheel && m.name === "Middle") {
        if (!clonedWheelRimMat) {
          clonedWheelRimMat = m.clone();
          clonedWheelRimMat.name = "Car3_Wheel_Middle";
          originalWheelColor = clonedWheelRimMat.color.clone();
          clonedWheelRimMat.metalness = 0.72;
          clonedWheelRimMat.roughness = 0.26;
          clonedWheelRimMat.envMapIntensity = 1.45;
          clonedWheelRimMat.needsUpdate = true;
          wheelRimMats.push(clonedWheelRimMat);
        }
        return clonedWheelRimMat;
      }

      // Keep all other materials' native colors untouched; tune surface sheen cleanly
      if (m.name === "Tire 0" || m.name === "Tire 1") {
        m.roughness = 0.9;
        m.metalness = 0.04;
        m.envMapIntensity = 0.4;
      } else if (m.name === "Windows.002") {
        m.roughness = 0.08;
        m.metalness = 0.88;
        m.envMapIntensity = 1.75;
      }
      return m;
    });

    child.material = isMulti ? nextMats : nextMats[0];
  });

  const { wrapper, size } = normalizeModelTight(model, config.yawOffset, false);
  const { wheelSpinPivots, wheelSteerPivots } = wrapWheelsInCarSpace(wrapper, wheelObjects);
  const rig = buildPlayerCarRig(config.id, wrapper, size);

  const applyBodyColor = (colorId: BodyColorId): void => {
    const preset = getBodyColorPreset(colorId);
    for (const mat of bodyMats) {
      if (preset.isOriginal && originalBodyColor) {
        mat.color.copy(originalBodyColor);
        mat.metalness = 0.68;
        mat.roughness = 0.2;
        mat.envMapIntensity = 1.55;
      } else {
        mat.color.setHex(preset.hex);
        mat.metalness = preset.metalness;
        mat.roughness = preset.roughness;
        mat.envMapIntensity = preset.envMapIntensity;
      }
      mat.needsUpdate = true;
    }
  };

  const applyWheelColor = (colorId: WheelColorId): void => {
    const preset = getWheelColorPreset(colorId);
    for (const mat of wheelRimMats) {
      if (preset.isOriginal && originalWheelColor) {
        mat.color.copy(originalWheelColor);
        mat.metalness = 0.72;
        mat.roughness = 0.26;
        mat.envMapIntensity = 1.45;
      } else {
        mat.color.setHex(preset.hex);
        mat.metalness = preset.metalness;
        mat.roughness = preset.roughness;
        mat.envMapIntensity = preset.envMapIntensity;
      }
      mat.needsUpdate = true;
    }
  };

  const spinWheels = (dist: number) => {
    // In unrotated car-local space (-Z forward, +X right), negative rotation.x rolls top of wheel forward toward -Z.
    for (const w of wheelSpinPivots) {
      w.pivot.rotation.x -= dist / w.radius;
    }
  };

  const dispose = () => {
    rig.disposeRig();
    bodyMats.forEach((m) => m.dispose());
    wheelRimMats.forEach((m) => m.dispose());
  };

  return {
    id: config.id,
    root: rig.root,
    bodyTilt: rig.bodyTilt,
    wheelSpinPivots,
    wheelSteerPivots,
    headlightSpots: rig.headlightSpots,
    nitroFlames: rig.nitroFlames,
    revFlames: rig.revFlames,
    size,
    spinWheels,
    applyBodyColor,
    applyWheelColor,
    applyPlate: rig.applyPlate,
    dispose,
  };
}

export async function loadPlayerCarByConfig(
  config: PlayerCarConfig,
  onProgress?: (pct: number) => void,
  manager?: THREE.LoadingManager
): Promise<NormalizedPlayerCar> {
  if (config.loaderType === "atlas") {
    return loadAtlasPlayerCar(config, onProgress, manager);
  }
  if (config.loaderType === "multimat") {
    return loadMultiMatPlayerCar(config, onProgress, manager);
  }
  return loadPlayerCar(onProgress, manager);
}

export { getPlayerCarConfig };

/**
 * Spawns an independent YPX Police Dodge Challenger directly from the preloaded
 * /models/player3.glb cache with crisp police white livery, flush flashing red/blue
 * roof lightbar, dynamic strobe PointLight, and rear-only YPX Uzbekistan license plate.
 */
export function createPoliceDodgeFromCache(): PoliceCarInstance | null {
  if (!cachedRawDodgeScene) return null;
  const model = cachedRawDodgeScene.clone(true);
  const config = getPlayerCarConfig("car3");

  // Strip embedded Light and Camera nodes BEFORE normalization
  const nodesToRemove: THREE.Object3D[] = [];
  model.traverse((child) => {
    const isLightNode =
      child instanceof THREE.Light ||
      child.name === "Light" ||
      child.name.toLowerCase().includes("punctual");
    const isCameraNode =
      child instanceof THREE.Camera ||
      child.name === "Camera";
    if (isLightNode || isCameraNode) {
      nodesToRemove.push(child);
    }
  });
  for (const node of nodesToRemove) {
    node.parent?.remove(node);
  }

  const WHEEL_NODE_NAMES = new Set([
    "Wheel.001", "Wheel.002", "Wheel.003", "Wheel.004",
    "Wheel001", "Wheel002", "Wheel003", "Wheel004",
  ]);
  const wheelObjects: THREE.Object3D[] = [];
  const clonedMats: THREE.Material[] = [];
  let policeBodyMat: THREE.MeshStandardMaterial | null = null;
  let policeRimMat: THREE.MeshStandardMaterial | null = null;

  const isInsideWheel = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== model) {
      if (WHEEL_NODE_NAMES.has(cur.name)) return true;
      cur = cur.parent;
    }
    return false;
  };

  model.traverse((child) => {
    if (WHEEL_NODE_NAMES.has(child.name)) {
      wheelObjects.push(child);
    }
  });

  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;

    const inWheel = isInsideWheel(child);
    const isMulti = Array.isArray(child.material);
    const mats = isMulti ? (child.material as THREE.Material[]) : [child.material];
    const nextMats = mats.map((m) => {
      if (!(m instanceof THREE.MeshStandardMaterial)) return m;

      if (m.name === "Body") {
        if (!policeBodyMat) {
          policeBodyMat = m.clone();
          policeBodyMat.name = "Police_Dodge_Body";
          // Crisp YPX police white gloss
          policeBodyMat.color.setHex(0xf1f5f9);
          policeBodyMat.metalness = 0.44;
          policeBodyMat.roughness = 0.2;
          policeBodyMat.envMapIntensity = 1.55;
          policeBodyMat.needsUpdate = true;
          clonedMats.push(policeBodyMat);
        }
        return policeBodyMat;
      }

      if (inWheel && m.name === "Middle") {
        if (!policeRimMat) {
          policeRimMat = m.clone();
          policeRimMat.name = "Police_Dodge_Rim";
          policeRimMat.color.setHex(0x181c24); // tactical matte black rims
          policeRimMat.metalness = 0.62;
          policeRimMat.roughness = 0.34;
          policeRimMat.envMapIntensity = 1.25;
          policeRimMat.needsUpdate = true;
          clonedMats.push(policeRimMat);
        }
        return policeRimMat;
      }

      // Clone headlight material so we can keep crisp bright headlights without affecting player Car 3
      if (m.name.toLowerCase().includes("light") || m.name.toLowerCase().includes("head")) {
        const lm = m.clone();
        lm.needsUpdate = true;
        clonedMats.push(lm);
        return lm;
      }

      return m;
    });

    child.material = isMulti ? nextMats : nextMats[0];
  });

  // Normalize to POLICE_TARGET_LENGTH (~4.6m), facing -Z, bottom at y = 0
  const wrapper = new THREE.Group();
  wrapper.add(model);
  model.rotation.set(0, config.yawOffset, 0);
  model.position.set(0, 0, 0);
  model.scale.setScalar(1);
  wrapper.updateMatrixWorld(true);

  const rawBox = computeTightBoxInSpace(model, wrapper);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const maxHoriz = Math.max(rawSize.z, rawSize.x, 0.001);
  const scale = POLICE_TARGET_LENGTH / maxHoriz;
  model.scale.setScalar(scale);
  wrapper.updateMatrixWorld(true);

  const scaledBox = computeTightBoxInSpace(model, wrapper);
  const center = scaledBox.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= scaledBox.min.y;
  wrapper.updateMatrixWorld(true);

  const finalBox = computeTightBoxInSpace(model, wrapper);
  const size = finalBox.getSize(new THREE.Vector3());

  const { wheelSpinPivots, wheelSteerPivots } = wrapWheelsInCarSpace(wrapper, wheelObjects);

  const root = new THREE.Group();
  root.name = "PoliceDodgeRoot";
  const bodyTilt = new THREE.Group();
  bodyTilt.name = "PoliceDodgeTilt";
  bodyTilt.add(wrapper);
  root.add(bodyTilt);

  // Raycast downward to seat the Police Roof Lightbar 100% flush onto the roof center
  wrapper.updateMatrixWorld(true);
  const raycaster = new THREE.Raycaster(
    new THREE.Vector3(0, size.y + 1.0, 0.08),
    new THREE.Vector3(0, -1, 0)
  );
  const hits = raycaster.intersectObject(wrapper, true);
  const roofY = hits.length > 0 ? Math.max(size.y * 0.78, hits[0].point.y) : size.y * 0.99;

  // Sleek Police Roof Lightbar (width ~1.06m, dark base + red/blue emissive lenses + center pod)
  const lightbarGroup = new THREE.Group();
  lightbarGroup.name = "PoliceLightbar";
  lightbarGroup.position.set(0, roofY - 0.012, 0.08);

  const baseGeo = new THREE.BoxGeometry(1.06, 0.068, 0.24);
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.78,
    roughness: 0.32,
  });
  const lensGeo = new THREE.BoxGeometry(0.41, 0.088, 0.19);
  const redLightMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xff1122,
    emissiveIntensity: 0.2,
    roughness: 0.18,
    metalness: 0.12,
  });
  const blueLightMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    emissive: 0x0077ff,
    emissiveIntensity: 0.2,
    roughness: 0.18,
    metalness: 0.12,
  });
  const centerPodGeo = new THREE.BoxGeometry(0.18, 0.105, 0.21);
  const centerPodMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.65,
    roughness: 0.28,
  });

  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.position.y = 0.034;
  const redMesh = new THREE.Mesh(lensGeo, redLightMat);
  redMesh.position.set(-0.305, 0.082, 0);
  const blueMesh = new THREE.Mesh(lensGeo, blueLightMat);
  blueMesh.position.set(0.305, 0.082, 0);
  const centerPod = new THREE.Mesh(centerPodGeo, centerPodMat);
  centerPod.position.set(0, 0.085, 0);
  lightbarGroup.add(baseMesh, redMesh, blueMesh, centerPod);

  // Dynamic alternating red/blue strobe bounce light casting onto road, cars & buildings
  const strobeLight = new THREE.PointLight(0xff1e33, 0, 18, 1.75);
  strobeLight.position.set(0, 0.34, 0);
  lightbarGroup.add(strobeLight);

  bodyTilt.add(lightbarGroup);

  // Contact AO shadow quad underneath police car
  const shadowGeo = new THREE.PlaneGeometry(size.x * 1.15, size.z * 1.1);
  const shadowTex = createSoftGlowTexture("rgba(0,0,0,0.88)", "rgba(0,0,0,0.45)");
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    map: shadowTex,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.02, 0);
  root.add(contactShadow);

  // Mount rear-only Uzbekistan YPX plate scaled slightly to match 4.6m police car length
  const plate: MountedCarPlate = attachLicensePlate(bodyTilt, "car3", POLICE_PLATE_CONFIG);
  const plateRatio = POLICE_TARGET_LENGTH / CAR_TARGET_LENGTH;
  plate.group.position.multiplyScalar(plateRatio);

  const spinWheels = (dist: number) => {
    for (const w of wheelSpinPivots) {
      w.pivot.rotation.x -= dist / w.radius;
    }
  };

  const updateStrobe = (time: number, intensityScale = 1): void => {
    // Crisp police double-flash pattern alternating Red (left) and Blue (right)
    const cycle = (time * 3.4) % 2;
    const redSide = cycle < 1.0;
    const subPulse = (cycle % 1.0) < 0.24 || ((cycle % 1.0) > 0.34 && (cycle % 1.0) < 0.58);
    const redOn = redSide && subPulse;
    const blueOn = !redSide && subPulse;

    redLightMat.emissiveIntensity = redOn ? 4.8 * intensityScale : 0.25;
    blueLightMat.emissiveIntensity = blueOn ? 4.8 * intensityScale : 0.25;
    redLightMat.color.setHex(redOn ? 0xff4d5a : 0x5c1118);
    blueLightMat.color.setHex(blueOn ? 0x4da6ff : 0x102857);

    if (redOn) {
      strobeLight.color.setHex(0xff1e33);
      strobeLight.intensity = 22 * intensityScale;
      strobeLight.position.x = -0.35;
    } else if (blueOn) {
      strobeLight.color.setHex(0x0077ff);
      strobeLight.intensity = 22 * intensityScale;
      strobeLight.position.x = 0.35;
    } else {
      strobeLight.intensity = 0;
    }
  };

  const dispose = () => {
    plate.dispose();
    clonedMats.forEach((m) => m.dispose());
    baseGeo.dispose();
    baseMat.dispose();
    lensGeo.dispose();
    redLightMat.dispose();
    blueLightMat.dispose();
    centerPodGeo.dispose();
    centerPodMat.dispose();
    shadowGeo.dispose();
    shadowMat.dispose();
    shadowTex.dispose();
  };

  return {
    root,
    bodyTilt,
    wheelSpinPivots,
    wheelSteerPivots,
    size,
    spinWheels,
    updateStrobe,
    dispose,
  };
}

export async function loadTrafficTemplate(
  onProgress?: (pct: number) => void,
  manager?: THREE.LoadingManager
): Promise<TrafficTemplate> {
  const gltfLoader = manager ? new GLTFLoader(manager) : defaultLoader;
  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    gltfLoader.load(
      "/models/traffic.glb",
      (data) => resolve(data),
      (evt) => {
        if (evt.total > 0 && onProgress) onProgress(Math.min(1, evt.loaded / evt.total));
      },
      (err) => reject(err)
    );
  });

  const model = gltf.scene;

  // Shared upgraded materials for GTR non-chassis parts (super fast O(1) weather toggling!)
  const sharedHeadlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e7,
    emissive: 0xfff0c8,
    emissiveIntensity: 0.25,
    roughness: 0.15,
    metalness: 0.3,
  });
  const sharedTaillightMat = new THREE.MeshStandardMaterial({
    color: 0x990a14,
    emissive: 0xff1122,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.2,
  });
  const sharedGlassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.92,
    roughness: 0.08,
    transparent: true,
    opacity: 0.88,
    envMapIntensity: 1.6,
  });
  const sharedRimMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    metalness: 0.88,
    roughness: 0.2,
    envMapIntensity: 1.4,
  });
  const sharedTireMat = new THREE.MeshStandardMaterial({
    color: 0x171717,
    metalness: 0.05,
    roughness: 0.88,
  });

  const wheelObjects: THREE.Object3D[] = [];
  model.children.forEach((child) => {
    if (child.name.startsWith("Circle")) {
      wheelObjects.push(child);
    }
  });

  model.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      const mat = child.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        const mn = mat.name;
        if (mn === "light") child.material = sharedHeadlightMat;
        else if (mn === "redlight") child.material = sharedTaillightMat;
        else if (mn === "glass") child.material = sharedGlassMat;
        else if (mn === "rim") child.material = sharedRimMat;
        else if (mn === "tire") child.material = sharedTireMat;
        else if (mn === "black") {
          mat.roughness = 0.5;
          mat.metalness = 0.25;
        } else if (mn === "grey") {
          mat.roughness = 0.35;
          mat.metalness = 0.7;
        }
      }
    }
  });

  const { wrapper, scale, size } = normalizeModelToRoad(model, CAR_TARGET_LENGTH);

  // Split built-in "ambar" mesh (Plane-Mesh_3) into left (normX < 0) and right (normX >= 0)
  // turn signal material groups in the normalized -Z-facing coordinate space.
  // Zero floating placeholder meshes!
  wrapper.updateMatrixWorld(true);
  const invWrapperWorld = wrapper.matrixWorld.clone().invert();
  const tmpCentroid = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  let splitAmbarCount = 0;

  wrapper.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const mat = child.material;
    if (!(mat instanceof THREE.MeshStandardMaterial) || mat.name !== "ambar") return;

    const geo = child.geometry.clone();
    const pos = geo.getAttribute("position");
    const idx = geo.index;
    if (!pos || !idx) {
      console.warn(`[RacingGoo] "ambar" mesh (${child.name}) has no indexed geometry for L/R split.`);
      return;
    }

    const toWrapper = invWrapperWorld.clone().multiply(child.matrixWorld);
    const leftIndices: number[] = [];
    const rightIndices: number[] = [];

    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i);
      const b = idx.getX(i + 1);
      const c = idx.getX(i + 2);
      tmpCentroid.set(0, 0, 0);
      tmpV.fromBufferAttribute(pos, a).applyMatrix4(toWrapper);
      tmpCentroid.add(tmpV);
      tmpV.fromBufferAttribute(pos, b).applyMatrix4(toWrapper);
      tmpCentroid.add(tmpV);
      tmpV.fromBufferAttribute(pos, c).applyMatrix4(toWrapper);
      tmpCentroid.add(tmpV);
      tmpCentroid.multiplyScalar(1 / 3);

      // In normalized -Z-facing space, -X is driver's LEFT and +X is driver's RIGHT
      if (tmpCentroid.x < 0) {
        leftIndices.push(a, b, c);
      } else {
        rightIndices.push(a, b, c);
      }
    }

    if (leftIndices.length > 0 && rightIndices.length > 0) {
      const combined = new (idx.count > 65535 ? Uint32Array : Uint16Array)(
        leftIndices.length + rightIndices.length
      );
      combined.set(leftIndices, 0);
      combined.set(rightIndices, leftIndices.length);
      geo.setIndex(new THREE.BufferAttribute(combined, 1));
      geo.clearGroups();
      geo.addGroup(0, leftIndices.length, 0);
      geo.addGroup(leftIndices.length, rightIndices.length, 1);
      child.geometry = geo;

      const leftTemplateMat = mat.clone();
      leftTemplateMat.name = "ambar_left";
      leftTemplateMat.color.setHex(0x8a4600);
      leftTemplateMat.emissive.setHex(0xff8c00);
      leftTemplateMat.emissiveIntensity = 0;
      leftTemplateMat.roughness = 0.28;
      leftTemplateMat.metalness = 0.1;

      const rightTemplateMat = mat.clone();
      rightTemplateMat.name = "ambar_right";
      rightTemplateMat.color.setHex(0x8a4600);
      rightTemplateMat.emissive.setHex(0xff8c00);
      rightTemplateMat.emissiveIntensity = 0;
      rightTemplateMat.roughness = 0.28;
      rightTemplateMat.metalness = 0.1;

      child.material = [leftTemplateMat, rightTemplateMat];
      child.userData.isAmbarBlinker = true;
      splitAmbarCount += 1;
    } else {
      console.warn(
        `[RacingGoo] "ambar" mesh (${child.name}) could not be cleanly split into left/right signals ` +
          `(left=${leftIndices.length}, right=${rightIndices.length}).`
      );
    }
  });

  if (splitAmbarCount === 0) {
    console.warn('[RacingGoo] No "ambar" turn-signal mesh was split in /models/traffic.glb.');
  }

  const wheelNames: string[] = [];
  const wheelRadii: Record<string, number> = {};
  for (const wo of wheelObjects) {
    const res = setupWheelPivotFromObject(wo, scale);
    wheelNames.push(res.pivot.name);
    wheelRadii[res.pivot.name] = res.radius;
  }

  const halfWidth = size.x * 0.5;
  const halfLength = size.z * 0.5;

  const dispose = () => {
    sharedHeadlightMat.dispose();
    sharedTaillightMat.dispose();
    sharedGlassMat.dispose();
    sharedRimMat.dispose();
    sharedTireMat.dispose();
    wrapper.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry?.dispose();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (
            m &&
            m !== sharedHeadlightMat &&
            m !== sharedTaillightMat &&
            m !== sharedGlassMat &&
            m !== sharedRimMat &&
            m !== sharedTireMat
          ) {
            m.dispose();
          }
        }
      }
    });
  };

  return {
    normalizedRoot: wrapper,
    wheelNames,
    wheelRadii,
    size,
    halfWidth,
    halfLength,
    sharedHeadlightMat,
    sharedTaillightMat,
    sharedGlassMat,
    sharedRimMat,
    sharedTireMat,
    dispose,
  };
}

let sharedTrafficShadowTex: THREE.CanvasTexture | null = null;

function disposeSharedTrafficShadowTex(): void {
  if (sharedTrafficShadowTex) {
    sharedTrafficShadowTex.dispose();
    sharedTrafficShadowTex = null;
  }
}

export function createTrafficCarInstance(template: TrafficTemplate): NormalizedTrafficCar {
  const clone = template.normalizedRoot.clone(true);
  const chassisMaterials: THREE.MeshStandardMaterial[] = [];
  const wheelSpinPivots: { pivot: THREE.Group; radius: number }[] = [];

  // Clone materials named "chasis" and "chasis_NONE" so every spawned traffic car gets its own vibrant color!
  // Also clone "ambar_left" and "ambar_right" per instance so each car blinks independently!
  const clonedMatCache = new Map<string, THREE.MeshStandardMaterial>();
  let blinkerLeftMat: THREE.MeshStandardMaterial | null = null;
  let blinkerRightMat: THREE.MeshStandardMaterial | null = null;
  const initialColor = TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)];

  clone.traverse((child) => {
    if (template.wheelNames.includes(child.name) && child instanceof THREE.Group) {
      wheelSpinPivots.push({
        pivot: child,
        radius: template.wheelRadii[child.name] ?? 0.32,
      });
    }

    if (child instanceof THREE.Mesh) {
      if (child.userData.isAmbarBlinker && Array.isArray(child.material) && child.material.length >= 2) {
        const lMat = child.material[0];
        const rMat = child.material[1];
        if (lMat instanceof THREE.MeshStandardMaterial && rMat instanceof THREE.MeshStandardMaterial) {
          blinkerLeftMat = lMat.clone();
          blinkerLeftMat.emissive.setHex(0xff8c00);
          blinkerLeftMat.emissiveIntensity = 0;
          blinkerRightMat = rMat.clone();
          blinkerRightMat.emissive.setHex(0xff8c00);
          blinkerRightMat.emissiveIntensity = 0;
          child.material = [blinkerLeftMat, blinkerRightMat];
        }
        return;
      }

      const m = child.material;
      if (m instanceof THREE.MeshStandardMaterial) {
        if (m.name === "chasis" || m.name === "chasis_NONE") {
          let cloned = clonedMatCache.get(m.name);
          if (!cloned) {
            cloned = m.clone();
            cloned.color.setHex(initialColor);
            cloned.metalness = 0.62;
            cloned.roughness = 0.22;
            cloned.envMapIntensity = 1.35;
            clonedMatCache.set(m.name, cloned);
            chassisMaterials.push(cloned);
          }
          child.material = cloned;
        }
      }
    }
  });

  const root = new THREE.Group();
  root.add(clone);

  // Contact shadow blob
  if (!sharedTrafficShadowTex) {
    sharedTrafficShadowTex = createSoftGlowTexture("rgba(0,0,0,0.85)", "rgba(0,0,0,0.4)");
  }
  const shadowGeo = new THREE.PlaneGeometry(template.size.x * 1.12, template.size.z * 1.08);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: sharedTrafficShadowTex,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.018, 0);
  root.add(contactShadow);

  const dispose = () => {
    chassisMaterials.forEach((m) => m.dispose());
    blinkerLeftMat?.dispose();
    blinkerRightMat?.dispose();
    shadowGeo.dispose();
    shadowMat.dispose();
  };

  return {
    kind: "car",
    root,
    wheelSpinPivots,
    wheelSpinDir: 1,
    chassisMaterials,
    blinkerLeftMat,
    blinkerRightMat,
    restBlinkerColor: 0x8a4600,
    restBlinkerEmissive: 0xff8c00,
    restBlinkerEmissiveIntensity: 0,
    activeBlinkerColor: 0xffa629,
    activeBlinkerEmissive: 0xff8c00,
    size: template.size,
    halfWidth: template.halfWidth,
    halfLength: template.halfLength,
    dispose,
  };
}

const TRUCK_AXLE_NAMES: readonly string[] = [
  "FrontTires",
  "TruckTiresBack1",
  "TruckTiresBack2",
  "CargoTires01",
  "CargoTires02",
];

function isInsideNodeNamed(obj: THREE.Object3D, targetName: string, stopAt: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur && cur !== stopAt) {
    if (cur.name === targetName) return true;
    cur = cur.parent;
  }
  return false;
}

export async function loadTruckTemplate(
  onProgress?: (pct: number) => void,
  manager?: THREE.LoadingManager
): Promise<TruckTemplate> {
  const gltfLoader = manager ? new GLTFLoader(manager) : defaultLoader;
  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    gltfLoader.load(
      TRUCK_MODEL_PATH,
      (data) => resolve(data),
      (evt) => {
        if (evt.total > 0 && onProgress) onProgress(Math.min(1, evt.loaded / evt.total));
      },
      (err) => reject(err)
    );
  });

  const model = gltf.scene;

  // Shared PBR materials tuned for GTA 6 Golden Hour / Rainy / Snowy lighting
  const sharedHeadlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff5d6,
    emissive: 0xffd28a,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.15,
  });
  const sharedTaillightMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0xff1f1f,
    emissiveIntensity: 1.7,
    roughness: 0.22,
    metalness: 0.15,
  });
  const sharedWindowsMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.88,
    roughness: 0.12,
    envMapIntensity: 1.65,
  });
  const sharedBlackMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    metalness: 0.14,
    roughness: 0.85,
    envMapIntensity: 0.5,
  });
  const sharedMetalLightMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    metalness: 0.72,
    roughness: 0.3,
    envMapIntensity: 1.3,
  });
  const sharedMetalDarkMat = new THREE.MeshStandardMaterial({
    color: 0x374151,
    metalness: 0.68,
    roughness: 0.38,
    envMapIntensity: 1.15,
  });
  const sharedTrimMat = new THREE.MeshStandardMaterial({
    color: 0x52525b,
    metalness: 0.38,
    roughness: 0.42,
    envMapIntensity: 1.15,
  });

  const splitTemplateMats: THREE.MeshStandardMaterial[] = [];
  const baseBodyTemplateMat = new THREE.MeshStandardMaterial({
    name: "truck_base_colour",
    color: 0xe8ecf0,
    metalness: 0.36,
    roughness: 0.34,
    envMapIntensity: 1.25,
  });
  splitTemplateMats.push(baseBodyTemplateMat);

  // Assign clean shared materials (keep CargoHoldThing's truck_backlight distinct so we split it L/R)
  let rearBacklightMesh: THREE.Mesh | null = null;
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;

    const m = child.material;
    if (!(m instanceof THREE.MeshStandardMaterial)) return;

    const mn = m.name;
    if (mn === "truck_base_colour") {
      child.material = baseBodyTemplateMat;
    } else if (mn === "truck_headlight") {
      child.material = sharedHeadlightMat;
    } else if (mn === "truck_backlight") {
      if (isInsideNodeNamed(child, "CargoHoldThing", model)) {
        rearBacklightMesh = child;
      } else {
        child.material = sharedTaillightMat;
      }
    } else if (mn === "truck_windows") {
      child.material = sharedWindowsMat;
    } else if (mn === "truck_black_colour") {
      child.material = sharedBlackMat;
    } else if (mn === "truck_metal_light") {
      child.material = sharedMetalLightMat;
    } else if (mn === "truck_metal_colour") {
      child.material = sharedMetalDarkMat;
    } else if (mn === "truck_bc_colour2") {
      child.material = sharedTrimMat;
    }
  });

  // Normalize orientation using editable TRUCK_YAW_OFFSET so cab faces -Z and trailer trails +Z
  const wrapper = new THREE.Group();
  wrapper.add(model);

  model.rotation.set(0, TRUCK_YAW_OFFSET, 0);
  model.position.set(0, 0, 0);
  model.scale.setScalar(1);
  wrapper.updateMatrixWorld(true);

  const rawBox = computeTightBoxInSpace(model, wrapper);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const lengthScale = TRUCK_TARGET_LENGTH / Math.max(rawSize.z, 0.001);
  const widthClampScale = TRUCK_MAX_WIDTH / Math.max(rawSize.x, 0.001);
  const scale = Math.min(lengthScale, widthClampScale);

  model.scale.setScalar(scale);
  wrapper.updateMatrixWorld(true);

  const scaledBox = computeTightBoxInSpace(model, wrapper);
  const center = scaledBox.getCenter(new THREE.Vector3());
  // Center horizontally (x = 0, z = 0) and rest tire bottoms flush at y = 0
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= scaledBox.min.y;
  wrapper.updateMatrixWorld(true);

  const finalBox = computeTightBoxInSpace(model, wrapper);
  const size = finalBox.getSize(new THREE.Vector3());
  const halfWidth = size.x * 0.5;
  const halfLength = size.z * 0.5;

  // Split CargoHoldThing's truck_backlight triangles into left (x < 0) and right (x >= 0)
  // in normalized -Z-facing space so turn signals pulse natively without floating boxes.
  if (rearBacklightMesh) {
    const rMesh = rearBacklightMesh as THREE.Mesh;
    const geo = rMesh.geometry.clone();
    const pos = geo.getAttribute("position");
    const idx = geo.index;

    if (pos && idx) {
      wrapper.updateMatrixWorld(true);
      const invWrapper = new THREE.Matrix4().copy(wrapper.matrixWorld).invert();
      const toWrapper = new THREE.Matrix4().multiplyMatrices(invWrapper, rMesh.matrixWorld);
      const tmpCentroid = new THREE.Vector3();
      const tmpV = new THREE.Vector3();
      const leftIndices: number[] = [];
      const rightIndices: number[] = [];

      for (let i = 0; i < idx.count; i += 3) {
        const a = idx.getX(i);
        const b = idx.getX(i + 1);
        const c = idx.getX(i + 2);
        tmpCentroid.set(0, 0, 0);
        tmpV.fromBufferAttribute(pos, a).applyMatrix4(toWrapper);
        tmpCentroid.add(tmpV);
        tmpV.fromBufferAttribute(pos, b).applyMatrix4(toWrapper);
        tmpCentroid.add(tmpV);
        tmpV.fromBufferAttribute(pos, c).applyMatrix4(toWrapper);
        tmpCentroid.add(tmpV);
        tmpCentroid.multiplyScalar(1 / 3);

        if (tmpCentroid.x < 0) {
          leftIndices.push(a, b, c);
        } else {
          rightIndices.push(a, b, c);
        }
      }

      if (leftIndices.length > 0 && rightIndices.length > 0) {
        const combined = new (idx.count > 65535 ? Uint32Array : Uint16Array)(
          leftIndices.length + rightIndices.length
        );
        combined.set(leftIndices, 0);
        combined.set(rightIndices, leftIndices.length);
        geo.setIndex(new THREE.BufferAttribute(combined, 1));
        geo.clearGroups();
        geo.addGroup(0, leftIndices.length, 0);
        geo.addGroup(leftIndices.length, rightIndices.length, 1);
        rMesh.geometry = geo;

        const leftMat = sharedTaillightMat.clone();
        leftMat.name = "truck_backlight_left";
        const rightMat = sharedTaillightMat.clone();
        rightMat.name = "truck_backlight_right";
        splitTemplateMats.push(leftMat, rightMat);

        rMesh.material = [leftMat, rightMat];
        rMesh.userData.isTruckBlinker = true;
      } else {
        rMesh.material = sharedTaillightMat;
      }
    } else {
      rMesh.material = sharedTaillightMat;
    }
  }

  // Wrap all 5 axle groups in pivot THREE.Groups centered on each axle's tight Box3 center
  // in normalized wrapper space (-Z forward, +X right, +Y up) so rotating around X rolls cleanly.
  const wheelNames: string[] = [];
  const wheelRadii: Record<string, number> = {};
  const axleObjects: THREE.Object3D[] = [];

  model.traverse((child) => {
    if (TRUCK_AXLE_NAMES.includes(child.name)) {
      axleObjects.push(child);
    }
  });

  wrapper.updateMatrixWorld(true);
  for (const axleObj of axleObjects) {
    const axleBox = computeTightBoxInSpace(axleObj, wrapper);
    const axleCenter = axleBox.getCenter(new THREE.Vector3());
    const axleSize = axleBox.getSize(new THREE.Vector3());
    const radius = Math.max(0.28, Math.max(axleSize.y, axleSize.z) * 0.5);

    const pivot = new THREE.Group();
    pivot.name = `${axleObj.name}_pivot`;
    pivot.position.copy(axleCenter);
    wrapper.add(pivot);
    wrapper.updateMatrixWorld(true);
    pivot.attach(axleObj);

    wheelNames.push(pivot.name);
    wheelRadii[pivot.name] = radius;
  }

  const dispose = () => {
    sharedHeadlightMat.dispose();
    sharedTaillightMat.dispose();
    sharedWindowsMat.dispose();
    sharedBlackMat.dispose();
    sharedMetalLightMat.dispose();
    sharedMetalDarkMat.dispose();
    sharedTrimMat.dispose();
    splitTemplateMats.forEach((m) => m.dispose());
    wrapper.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry?.dispose();
      }
    });
  };

  return {
    normalizedRoot: wrapper,
    wheelNames,
    wheelRadii,
    size,
    halfWidth,
    halfLength,
    sharedHeadlightMat,
    sharedTaillightMat,
    sharedWindowsMat,
    sharedBlackMat,
    sharedMetalLightMat,
    sharedMetalDarkMat,
    sharedTrimMat,
    dispose,
  };
}

export function createTruckInstance(template: TruckTemplate): NormalizedTrafficCar {
  const clone = template.normalizedRoot.clone(true);
  const chassisMaterials: THREE.MeshStandardMaterial[] = [];
  const wheelSpinPivots: { pivot: THREE.Group; radius: number }[] = [];

  let bodyMat: THREE.MeshStandardMaterial | null = null;
  let blinkerLeftMat: THREE.MeshStandardMaterial | null = null;
  let blinkerRightMat: THREE.MeshStandardMaterial | null = null;
  const initialColor = TRUCK_COLORS[Math.floor(Math.random() * TRUCK_COLORS.length)];

  clone.traverse((child) => {
    if (template.wheelNames.includes(child.name) && child instanceof THREE.Group) {
      wheelSpinPivots.push({
        pivot: child,
        radius: template.wheelRadii[child.name] ?? 0.48,
      });
    }

    if (!(child instanceof THREE.Mesh)) return;

    if (child.userData.isTruckBlinker && Array.isArray(child.material) && child.material.length >= 2) {
      const lMat = child.material[0];
      const rMat = child.material[1];
      if (lMat instanceof THREE.MeshStandardMaterial && rMat instanceof THREE.MeshStandardMaterial) {
        blinkerLeftMat = lMat.clone();
        blinkerRightMat = rMat.clone();
        child.material = [blinkerLeftMat, blinkerRightMat];
      }
      return;
    }

    const m = child.material;
    if (m instanceof THREE.MeshStandardMaterial && m.name === "truck_base_colour") {
      if (!bodyMat) {
        bodyMat = m.clone();
        bodyMat.color.setHex(initialColor);
        chassisMaterials.push(bodyMat);
      }
      child.material = bodyMat;
    }
  });

  const root = new THREE.Group();
  root.name = "TrafficSemiTruck";
  root.add(clone);

  // Full-footprint contact AO shadow quad under both cab and cargo trailer
  if (!sharedTrafficShadowTex) {
    sharedTrafficShadowTex = createSoftGlowTexture("rgba(0,0,0,0.85)", "rgba(0,0,0,0.4)");
  }
  const shadowGeo = new THREE.PlaneGeometry(template.size.x * 1.16, template.size.z * 1.07);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: sharedTrafficShadowTex,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.018, 0);
  root.add(contactShadow);

  const dispose = () => {
    chassisMaterials.forEach((m) => m.dispose());
    blinkerLeftMat?.dispose();
    blinkerRightMat?.dispose();
    shadowGeo.dispose();
    shadowMat.dispose();
  };

  return {
    kind: "truck",
    root,
    wheelSpinPivots,
    wheelSpinDir: -1,
    chassisMaterials,
    blinkerLeftMat,
    blinkerRightMat,
    restBlinkerColor: 0xb91c1c,
    restBlinkerEmissive: 0xff1f1f,
    restBlinkerEmissiveIntensity: 1.7,
    activeBlinkerColor: 0xffa629,
    activeBlinkerEmissive: 0xff7b00,
    size: template.size,
    halfWidth: template.halfWidth,
    halfLength: template.halfLength,
    dispose,
  };
}

export function assignRandomTrafficColor(car: NormalizedTrafficCar): void {
  const palette = car.kind === "truck" ? TRUCK_COLORS : TRAFFIC_COLORS;
  const colorHex = palette[Math.floor(Math.random() * palette.length)];
  for (const mat of car.chassisMaterials) {
    mat.color.setHex(colorHex);
  }
}

export { disposeSharedTrafficShadowTex };
