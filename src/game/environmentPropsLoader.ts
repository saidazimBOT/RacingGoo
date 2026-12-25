import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import {
  BENCH_MODEL_PATH,
  BENCH_TARGET_LENGTH,
  BENCH_YAW_OFFSET,
  PEDESTRIAN_HAIR_PALETTE,
  PEDESTRIAN_HEIGHT_BASE,
  PEDESTRIAN_HEIGHT_JITTER,
  PEDESTRIAN_HOODIE_PALETTE,
  PEDESTRIAN_MODEL_PATH,
  PEDESTRIAN_PANTS_PALETTE,
  PEDESTRIAN_SHOE_PALETTE,
  PEDESTRIAN_TIME_SCALE_MAX,
  PEDESTRIAN_TIME_SCALE_MIN,
  PEDESTRIAN_YAW_OFFSET,
  TRASHCAN_MODEL_PATH,
  TRASHCAN_OFFSET_FROM_BENCH_EDGE,
  TRASHCAN_TARGET_HEIGHT,
} from "./constants";
import { createSoftGlowTexture } from "./textures";

export interface BenchTemplate {
  normalizedRoot: THREE.Group;
  size: THREE.Vector3;
}

export interface TrashcanTemplate {
  normalizedRoot: THREE.Group;
  size: THREE.Vector3;
}

export interface PedestrianTemplate {
  scene: THREE.Group;
  walkClip: THREE.AnimationClip | null;
}

export interface EnvironmentPropTemplates {
  bench: BenchTemplate;
  trashcan: TrashcanTemplate;
  pedestrian: PedestrianTemplate;
  dispose: () => void;
}

export interface PedestrianInstance {
  root: THREE.Group;
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  action: THREE.AnimationAction | null;
  clonedMaterials: THREE.Material[];
  hoodieMats: THREE.MeshStandardMaterial[];
  pantsMats: THREE.MeshStandardMaterial[];
  shoeMainMats: THREE.MeshStandardMaterial[];
  shoeAccentMats: THREE.MeshStandardMaterial[];
  hairMats: THREE.MeshStandardMaterial[];
  randomizeAppearance: () => void;
  setFacingDirection: (dirZ: -1 | 1) => void;
  dispose: () => void;
}

function pickRandom<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

function loadGltfWithProgress(
  url: string,
  loader: GLTFLoader,
  onProgress?: (ratio: number) => void
) {
  return new Promise<import("three/examples/jsm/loaders/GLTFLoader.js").GLTF>(
    (resolve, reject) => {
      loader.load(
        url,
        (gltf) => {
          onProgress?.(1);
          resolve(gltf);
        },
        (evt) => {
          if (evt.lengthComputable && evt.total > 0) {
            onProgress?.(Math.min(1, evt.loaded / evt.total));
          }
        },
        (err) => {
          reject(err instanceof Error ? err : new Error(`Failed to load ${url}`));
        }
      );
    }
  );
}

function enableShadows(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

function collectObjectResources(
  root: THREE.Object3D,
  geometries: Set<THREE.BufferGeometry>,
  materials: Set<THREE.Material>,
  textures: Set<THREE.Texture>
): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const matList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of matList) {
      if (!mat) continue;
      materials.add(mat);
      const std = mat as THREE.MeshStandardMaterial;
      const texKeys: (keyof THREE.MeshStandardMaterial)[] = [
        "map",
        "normalMap",
        "roughnessMap",
        "metalnessMap",
        "aoMap",
        "emissiveMap",
      ];
      for (const k of texKeys) {
        const val = std[k];
        if (val && (val as THREE.Texture).isTexture) {
          textures.add(val as THREE.Texture);
        }
      }
    }
  });
}

/**
 * Normalize /models/bench.glb:
 * - Contains Node-Mesh with mat20 (wood slats) and mat23 (dark metal frame).
 * - Raw length ~0.72 along Z, height ~0.47, bottom y ≈ -0.267.
 * - Scales uniformly to ~2.0 units length, centers horizontally, bottom flush at y = 0.
 * - Raw backrest sits on +X (seat faces -X).
 */
function buildBenchTemplate(scene: THREE.Group): BenchTemplate {
  const wrapper = new THREE.Group();
  const model = scene.clone(true);

  model.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const tuneMat = (mat: THREE.Material) => {
      if (mat instanceof THREE.MeshStandardMaterial) {
        if (mat.name === "mat20") {
          // Warm matte painted/stained wood slats
          mat.roughness = 0.78;
          mat.metalness = 0.04;
        } else if (mat.name === "mat23") {
          // Dark satin wrought-iron frame
          mat.roughness = 0.48;
          mat.metalness = 0.65;
        }
        mat.needsUpdate = true;
      }
    };

    if (Array.isArray(mesh.material)) {
      mesh.material.forEach(tuneMat);
    } else if (mesh.material) {
      tuneMat(mesh.material);
    }
  });

  model.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(model);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawLengthZ = Math.max(rawSize.z, 0.001);
  const scale = BENCH_TARGET_LENGTH / rawLengthZ;

  model.scale.setScalar(scale);
  model.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(model);
  const center = scaledBox.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= scaledBox.min.y;
  model.updateMatrixWorld(true);

  wrapper.add(model);
  const finalBox = new THREE.Box3().setFromObject(wrapper);
  const size = finalBox.getSize(new THREE.Vector3());

  return { normalizedRoot: wrapper, size };
}

/**
 * Normalize /models/trashcan.glb dynamically without hardcoding mesh/material names:
 * - Preserves all embedded materials & textures untouched.
 * - Scales uniformly to ~1.0 unit tall, centers horizontally, bottom flush at y = 0.
 */
function buildTrashcanTemplate(scene: THREE.Group): TrashcanTemplate {
  const wrapper = new THREE.Group();
  const model = scene.clone(true);
  enableShadows(model);

  model.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(model);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawHeight = Math.max(rawSize.y, 0.001);
  const scale = TRASHCAN_TARGET_HEIGHT / rawHeight;

  model.scale.setScalar(scale);
  model.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(model);
  const center = scaledBox.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= scaledBox.min.y;
  model.updateMatrixWorld(true);

  wrapper.add(model);
  const finalBox = new THREE.Box3().setFromObject(wrapper);
  const size = finalBox.getSize(new THREE.Vector3());

  return { normalizedRoot: wrapper, size };
}

/**
 * Load bench.glb, trashcan.glb, and pedestrian.glb concurrently via the shared THREE.LoadingManager.
 */
export async function loadEnvironmentPropTemplates(
  manager: THREE.LoadingManager,
  onProgress?: (key: "bench" | "trashcan" | "pedestrian", ratio: number) => void
): Promise<EnvironmentPropTemplates> {
  const loader = new GLTFLoader(manager);

  const [benchGltf, trashcanGltf, pedestrianGltf] = await Promise.all([
    loadGltfWithProgress(BENCH_MODEL_PATH, loader, (r) => onProgress?.("bench", r)),
    loadGltfWithProgress(TRASHCAN_MODEL_PATH, loader, (r) => onProgress?.("trashcan", r)),
    loadGltfWithProgress(PEDESTRIAN_MODEL_PATH, loader, (r) => onProgress?.("pedestrian", r)),
  ]);

  const bench = buildBenchTemplate(benchGltf.scene);
  const trashcan = buildTrashcanTemplate(trashcanGltf.scene);

  const walkClip =
    pedestrianGltf.animations.find((c) => c.name === "CharacterArmature|Walk") ??
    pedestrianGltf.animations.find((c) => c.name.toLowerCase().includes("walk")) ??
    null;

  const pedestrian: PedestrianTemplate = {
    scene: pedestrianGltf.scene,
    walkClip,
  };

  const dispose = () => {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    collectObjectResources(bench.normalizedRoot, geometries, materials, textures);
    collectObjectResources(trashcan.normalizedRoot, geometries, materials, textures);
    collectObjectResources(pedestrian.scene, geometries, materials, textures);
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { bench, trashcan, pedestrian, dispose };
}

let sharedPropShadowTex: THREE.CanvasTexture | null = null;
let sharedPropShadowMat: THREE.MeshBasicMaterial | null = null;

function getSharedPropShadowMat(): THREE.MeshBasicMaterial {
  if (!sharedPropShadowTex) {
    sharedPropShadowTex = createSoftGlowTexture("rgba(0,0,0,0.85)", "rgba(0,0,0,0.38)");
  }
  if (!sharedPropShadowMat) {
    sharedPropShadowMat = new THREE.MeshBasicMaterial({
      map: sharedPropShadowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
  }
  return sharedPropShadowMat;
}

/**
 * Create a paired roadside Bench + Trashcan group with bottom at local y = 0.
 * Place the returned group at y = SIDEWALK_TOP_Y.
 * Includes soft grounding contact AO shadow quads underneath both props.
 * `side`: -1 (left sidewalk, bench faces +X toward road) or +1 (right sidewalk, bench faces -X toward road).
 */
export function createBenchTrashcanPair(
  benchTpl: BenchTemplate,
  trashcanTpl: TrashcanTemplate,
  side: -1 | 1
): THREE.Group {
  const pair = new THREE.Group();
  const aoMat = getSharedPropShadowMat();

  const bench = benchTpl.normalizedRoot.clone(true);
  // Raw bench.glb backrest is on +X (seat faces -X).
  // Right side (side=+1) faces road (-X) with yaw = 0; left side (side=-1) faces road (+X) with yaw = Math.PI.
  const baseYaw = side === -1 ? Math.PI : 0;
  bench.rotation.y = baseYaw + BENCH_YAW_OFFSET;
  enableShadows(bench);
  pair.add(bench);

  // Subtle grounding contact AO quad under bench
  const benchAO = new THREE.Mesh(
    new THREE.PlaneGeometry(benchTpl.size.x * 1.45, benchTpl.size.z * 1.18),
    aoMat
  );
  benchAO.rotation.x = -Math.PI / 2;
  benchAO.position.set(0, 0.012, 0);
  pair.add(benchAO);

  const trashcan = trashcanTpl.normalizedRoot.clone(true);
  const benchHalfLen = benchTpl.size.z * 0.5;
  // Alternate trashcan placement slightly ahead/behind the bench by side for a natural look
  const trashOffsetSign = side === -1 ? 1 : -1;
  const trashZ = trashOffsetSign * (benchHalfLen + TRASHCAN_OFFSET_FROM_BENCH_EDGE);
  trashcan.position.set(0, 0, trashZ);
  trashcan.rotation.y = Math.random() * Math.PI * 2;
  enableShadows(trashcan);
  pair.add(trashcan);

  // Subtle grounding contact AO quad under trashcan
  const trashAO = new THREE.Mesh(
    new THREE.PlaneGeometry(trashcanTpl.size.x * 1.55, trashcanTpl.size.z * 1.55),
    aoMat
  );
  trashAO.rotation.x = -Math.PI / 2;
  trashAO.position.set(0, 0.012, trashZ);
  pair.add(trashAO);

  return pair;
}

function getLogicalPartName(mesh: THREE.Object3D): string {
  const selfName = mesh.name || "";
  const parentName = mesh.parent?.name || "";
  if (selfName.startsWith("Casual_Body") || parentName === "Casual_Body") {
    return "Casual_Body";
  }
  if (selfName.startsWith("Casual_Legs") || parentName === "Casual_Legs") {
    return "Casual_Legs";
  }
  if (selfName.startsWith("Casual_Feet") || parentName === "Casual_Feet") {
    return "Casual_Feet";
  }
  if (selfName.startsWith("Casual_Head") || parentName === "Casual_Head") {
    return "Casual_Head";
  }
  return selfName;
}

export interface PoliceOfficerInstance {
  root: THREE.Group;
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  action: THREE.AnimationAction | null;
  setWalking: (walking: boolean) => void;
  dispose: () => void;
}

/**
 * Create a YPX Police Officer instance reusing the preloaded /models/pedestrian.glb skeleton.
 * Dressed in dark navy/blue uniform shirt, dark trousers, black boots, and high-visibility yellow accent.
 */
export function createPoliceOfficerInstance(
  template: PedestrianTemplate
): PoliceOfficerInstance {
  const model = SkeletonUtils.clone(template.scene);
  const clonedMaterials: THREE.Material[] = [];

  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    const partName = getLogicalPartName(mesh);

    const cloneAndStyle = (origMat: THREE.Material): THREE.Material => {
      const mat = origMat.clone();
      clonedMaterials.push(mat);

      if (mat instanceof THREE.MeshStandardMaterial) {
        const matName = mat.name || "";
        mat.metalness = 0.08;
        mat.roughness = 0.82;

        if (partName === "Casual_Body" && matName === "Purple") {
          // Crisp dark YPX police uniform shirt
          mat.color.setHex(0x1e3a8a);
          mat.roughness = 0.76;
        } else if (partName === "Casual_Legs" && matName === "LightBlue") {
          // Dark navy/slate police trousers
          mat.color.setHex(0x0f172a);
        } else if (partName === "Casual_Feet" && matName === "White") {
          // Black polished duty boots
          mat.color.setHex(0x111827);
          mat.roughness = 0.42;
        } else if (partName === "Casual_Feet" && matName === "Purple") {
          // Tasteful high-visibility yellow YPX accent stripe
          mat.color.setHex(0xeab308);
          mat.emissive.setHex(0x422f00);
          mat.emissiveIntensity = 0.3;
        } else if (partName === "Casual_Head" && matName === "Hair") {
          mat.color.setHex(0x1c1917);
        }
        mat.needsUpdate = true;
      }
      return mat;
    };

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(cloneAndStyle);
    } else if (mesh.material) {
      mesh.material = cloneAndStyle(mesh.material);
    }
  });

  const root = new THREE.Group();
  root.name = "PoliceOfficerRoot";
  root.add(model);

  model.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(model);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const scale = 1.82 / Math.max(rawSize.y, 0.001);
  model.scale.setScalar(scale);
  model.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(model);
  const center = scaledBox.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= scaledBox.min.y;
  model.updateMatrixWorld(true);

  const mixer = new THREE.AnimationMixer(model);
  let action: THREE.AnimationAction | null = null;
  if (template.walkClip) {
    action = mixer.clipAction(template.walkClip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.timeScale = 1.05;
    action.play();
  }

  let isWalking = true;
  const setWalking = (walking: boolean) => {
    if (isWalking === walking) return;
    isWalking = walking;
    if (!action) return;
    if (walking) {
      action.paused = false;
      action.timeScale = 1.05;
    } else {
      action.paused = true;
      mixer.setTime(0);
    }
  };

  const dispose = () => {
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    clonedMaterials.forEach((m) => m.dispose());
    clonedMaterials.length = 0;
  };

  return { root, model, mixer, action, setWalking, dispose };
}

/**
 * Create an independently rigged, animated walking pedestrian clone using SkeletonUtils.clone.
 * Clones materials per instance and applies vibrant, matte clothing palettes strictly by mesh + material name.
 */
export function createPedestrianInstance(
  template: PedestrianTemplate,
  dirZ: -1 | 1
): PedestrianInstance {
  const model = SkeletonUtils.clone(template.scene);

  const clonedMaterials: THREE.Material[] = [];
  const hoodieMats: THREE.MeshStandardMaterial[] = [];
  const pantsMats: THREE.MeshStandardMaterial[] = [];
  const shoeMainMats: THREE.MeshStandardMaterial[] = [];
  const shoeAccentMats: THREE.MeshStandardMaterial[] = [];
  const hairMats: THREE.MeshStandardMaterial[] = [];

  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // Prevent premature frustum culling when bones animate near screen edges
    mesh.frustumCulled = false;

    const partName = getLogicalPartName(mesh);

    const cloneAndClassify = (origMat: THREE.Material): THREE.Material => {
      const mat = origMat.clone();
      clonedMaterials.push(mat);

      if (mat instanceof THREE.MeshStandardMaterial) {
        // Fix FBX2glTF glossy defaults (metallicFactor 0.4, roughnessFactor ~0.415) -> natural matte finish
        mat.metalness = 0.05;
        mat.roughness = 0.85;

        const matName = mat.name || "";
        if (partName === "Casual_Body" && matName === "Purple") {
          hoodieMats.push(mat);
        } else if (partName === "Casual_Legs" && matName === "LightBlue") {
          pantsMats.push(mat);
        } else if (partName === "Casual_Feet" && matName === "White") {
          shoeMainMats.push(mat);
        } else if (partName === "Casual_Feet" && matName === "Purple") {
          shoeAccentMats.push(mat);
        } else if (partName === "Casual_Head" && matName === "Hair") {
          hairMats.push(mat);
        }
        // Keep Skin, Eyebrows, and Eye natural and untouched (only matte roughness/metalness fix applied)
        mat.needsUpdate = true;
      }

      return mat;
    };

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(cloneAndClassify);
    } else if (mesh.material) {
      mesh.material = cloneAndClassify(mesh.material);
    }
  });

  // Normalize scale via Box3 to realistic human height (~1.75–1.85m ± small natural jitter)
  const targetHeight =
    PEDESTRIAN_HEIGHT_BASE + (Math.random() * 2 - 1) * PEDESTRIAN_HEIGHT_JITTER;

  const root = new THREE.Group();
  root.add(model);

  // Measure & normalize in clean bind pose first so feet always align evenly on y = 0
  model.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(model);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawHeight = Math.max(rawSize.y, 0.001);
  const scale = targetHeight / rawHeight;

  model.scale.setScalar(scale);
  model.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(model);
  const center = scaledBox.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.z -= center.z;
  // Rest feet cleanly on local y = 0 (root sits at y = SIDEWALK_TOP_Y)
  model.position.y -= scaledBox.min.y;
  model.updateMatrixWorld(true);

  const mixer = new THREE.AnimationMixer(model);
  let action: THREE.AnimationAction | null = null;
  if (template.walkClip) {
    action = mixer.clipAction(template.walkClip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    const timeScale =
      PEDESTRIAN_TIME_SCALE_MIN +
      Math.random() * (PEDESTRIAN_TIME_SCALE_MAX - PEDESTRIAN_TIME_SCALE_MIN);
    action.timeScale = timeScale;
    action.play();
    // Stagger initial clip frame so pedestrians never walk in robotic sync
    const duration = Math.max(0.1, template.walkClip.duration);
    mixer.setTime(Math.random() * duration);
  }

  const randomizeAppearance = () => {
    const hoodieHex = pickRandom(PEDESTRIAN_HOODIE_PALETTE);
    const pantsHex = pickRandom(PEDESTRIAN_PANTS_PALETTE);
    const shoeHex = pickRandom(PEDESTRIAN_SHOE_PALETTE);
    const hairHex = pickRandom(PEDESTRIAN_HAIR_PALETTE);
    // Shoe trim matches hoodie half the time, dark/neutral the rest of the time
    const accentHex =
      Math.random() < 0.5 ? hoodieHex : Math.random() < 0.5 ? "#1f2937" : "#374151";

    for (const m of hoodieMats) m.color.set(hoodieHex);
    for (const m of pantsMats) m.color.set(pantsHex);
    for (const m of shoeMainMats) m.color.set(shoeHex);
    for (const m of shoeAccentMats) m.color.set(accentHex);
    for (const m of hairMats) m.color.set(hairHex);
  };

  randomizeAppearance();

  const setFacingDirection = (facingDirZ: -1 | 1) => {
    // Raw model faces +Z (after CharacterArmature -90° X rotation).
    // +1 walks toward camera (+Z -> yaw 0); -1 walks forward along highway (-Z -> yaw Math.PI).
    root.rotation.y = (facingDirZ === -1 ? Math.PI : 0) + PEDESTRIAN_YAW_OFFSET;
  };

  setFacingDirection(dirZ);

  const dispose = () => {
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    for (const m of clonedMaterials) {
      m.dispose();
    }
    clonedMaterials.length = 0;
  };

  return {
    root,
    model,
    mixer,
    action,
    clonedMaterials,
    hoodieMats,
    pantsMats,
    shoeMainMats,
    shoeAccentMats,
    hairMats,
    randomizeAppearance,
    setFacingDirection,
    dispose,
  };
}
