import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CAR_TARGET_LENGTH, TRAFFIC_COLORS } from "./constants";
import { createSoftGlowTexture } from "./textures";

export interface NormalizedPlayerCar {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  wheelSpinPivots: { pivot: THREE.Group; radius: number }[];
  wheelSteerPivots: THREE.Group[];
  headlightSpots: THREE.SpotLight[];
  nitroFlames: THREE.Group;
  size: THREE.Vector3;
}

export interface NormalizedTrafficCar {
  root: THREE.Group;
  wheelSpinPivots: { pivot: THREE.Group; radius: number }[];
  chassisMaterials: THREE.MeshStandardMaterial[];
  size: THREE.Vector3;
}

export interface TrafficTemplate {
  normalizedRoot: THREE.Group;
  wheelNames: string[];
  wheelRadii: Record<string, number>;
  size: THREE.Vector3;
  sharedHeadlightMat: THREE.MeshStandardMaterial;
  sharedTaillightMat: THREE.MeshStandardMaterial;
  sharedGlassMat: THREE.MeshStandardMaterial;
  sharedRimMat: THREE.MeshStandardMaterial;
  sharedTireMat: THREE.MeshStandardMaterial;
}

const loader = new GLTFLoader();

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
function setupWheelPivotFromMesh(
  mesh: THREE.Mesh,
  modelScale: number,
  addSteerPivot: boolean
): { spinPivot: THREE.Group; steerPivot?: THREE.Group; radius: number } {
  const geo = mesh.geometry;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const center = bb.getCenter(new THREE.Vector3());
  const localRadius = Math.max((bb.max.y - bb.min.y) * 0.5, (bb.max.z - bb.min.z) * 0.5);
  const worldRadius = Math.max(0.22, localRadius * modelScale);

  const centeredGeo = geo.clone();
  centeredGeo.translate(-center.x, -center.y, -center.z);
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

export async function loadPlayerCar(
  onProgress?: (pct: number) => void
): Promise<NormalizedPlayerCar> {
  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    loader.load(
      "/models/player.glb",
      (data) => resolve(data),
      (evt) => {
        if (evt.total > 0 && onProgress) onProgress(Math.min(1, evt.loaded / evt.total));
      },
      (err) => reject(err)
    );
  });

  const model = gltf.scene;
  const wheelMeshes: { mesh: THREE.Mesh; isFront: boolean }[] = [];

  model.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;

      // Enhance materials for crisp automotive paint & glossy dark tinted glass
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
            // Preserve embedded Lamborghini textures, sharpen clearcoat-like specular response
            m.metalness = Math.min(0.82, Math.max(0.55, m.metalness));
            m.roughness = Math.min(0.32, m.roughness * 0.38);
            m.envMapIntensity = 1.45;
          }
          m.needsUpdate = true;
        }
      });

      const name = child.name;
      if (
        name === "Lamborghini_Aventador_Wheel_FL" ||
        name === "Lamborghini_Aventador_Wheel_FR" ||
        name === "Lamborghini_Aventador_Wheel_RL" ||
        name === "Lamborghini_Aventador_Wheel_RR"
      ) {
        wheelMeshes.push({ mesh: child, isFront: name.endsWith("_FL") || name.endsWith("_FR") });
      }
    }
  });

  const { wrapper, scale, size } = normalizeModelToRoad(model, CAR_TARGET_LENGTH);

  // Set up wheel pivots cleanly AFTER scaling (local geometry coords are pre-scale)
  const wheelSpinPivots: { pivot: THREE.Group; radius: number }[] = [];
  const wheelSteerPivots: THREE.Group[] = [];
  for (const wm of wheelMeshes) {
    const res = setupWheelPivotFromMesh(wm.mesh, scale, wm.isFront);
    wheelSpinPivots.push({ pivot: res.spinPivot, radius: res.radius });
    if (res.steerPivot) wheelSteerPivots.push(res.steerPivot);
  }

  // Build hierarchical root -> bodyTilt -> wrapper so steering tilts/rolls car cleanly
  const root = new THREE.Group();
  root.name = "PlayerCarRoot";
  const bodyTilt = new THREE.Group();
  bodyTilt.name = "PlayerCarTilt";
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

  // Invisible SpotLights only to illuminate the road ahead in Rainy/Snowy weather
  // (zero visible placeholder meshes attached to the car; the GLB has its own lights)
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
  flameOuterGeo.rotateX(Math.PI / 2); // point backward (+Z)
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

  return {
    root,
    bodyTilt,
    wheelSpinPivots,
    wheelSteerPivots,
    headlightSpots,
    nitroFlames,
    size,
  };
}

export async function loadTrafficTemplate(
  onProgress?: (pct: number) => void
): Promise<TrafficTemplate> {
  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    loader.load(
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

  const wheelNames: string[] = [];
  const wheelRadii: Record<string, number> = {};
  for (const wo of wheelObjects) {
    const res = setupWheelPivotFromObject(wo, scale);
    wheelNames.push(res.pivot.name);
    wheelRadii[res.pivot.name] = res.radius;
  }

  return {
    normalizedRoot: wrapper,
    wheelNames,
    wheelRadii,
    size,
    sharedHeadlightMat,
    sharedTaillightMat,
    sharedGlassMat,
    sharedRimMat,
    sharedTireMat,
  };
}

let sharedTrafficShadowTex: THREE.CanvasTexture | null = null;

export function createTrafficCarInstance(template: TrafficTemplate): NormalizedTrafficCar {
  const clone = template.normalizedRoot.clone(true);
  const chassisMaterials: THREE.MeshStandardMaterial[] = [];
  const wheelSpinPivots: { pivot: THREE.Group; radius: number }[] = [];

  // Clone materials named "chasis" and "chasis_NONE" so every spawned traffic car gets its own vibrant color!
  const clonedMatCache = new Map<string, THREE.MeshStandardMaterial>();
  const initialColor = TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)];

  clone.traverse((child) => {
    if (template.wheelNames.includes(child.name) && child instanceof THREE.Group) {
      wheelSpinPivots.push({
        pivot: child,
        radius: template.wheelRadii[child.name] ?? 0.32,
      });
    }

    if (child instanceof THREE.Mesh) {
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
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(template.size.x * 1.12, template.size.z * 1.08),
    new THREE.MeshBasicMaterial({
      map: sharedTrafficShadowTex,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.018, 0);
  root.add(contactShadow);

  return {
    root,
    wheelSpinPivots,
    chassisMaterials,
    size: template.size,
  };
}

export function assignRandomTrafficColor(car: NormalizedTrafficCar): void {
  const colorHex = TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)];
  for (const mat of car.chassisMaterials) {
    mat.color.setHex(colorHex);
  }
}
