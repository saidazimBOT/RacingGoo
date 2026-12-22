import * as THREE from "three";
import { RacingAudio } from "./audio";
import {
  assignRandomTrafficColor,
  createTrafficCarInstance,
  loadPlayerCar,
  loadTrafficTemplate,
  NormalizedPlayerCar,
  NormalizedTrafficCar,
  TrafficTemplate,
} from "./carLoader";
import {
  BEST_SCORE_KEY,
  CRUISE_SPEED_MPS,
  LANE_CENTERS,
  MAX_SPEED_MPS,
  MIN_SPEED_MPS,
  NITRO_DRAIN_PER_SEC,
  NITRO_MAX_SPEED_MPS,
  NITRO_NEAR_MISS_BONUS,
  NITRO_REFILL_PER_SEC,
  PLAYER_MAX_X,
  RECYCLE_BEHIND_Z,
  ROAD_WIDTH,
  SEGMENT_COUNT,
  SEGMENT_LENGTH,
  SIDEWALK_WIDTH,
  SPEED_TO_KMH,
  TOTAL_ASPHALT_WIDTH,
  TRAFFIC_DESPAWN_Z,
  TRAFFIC_MAX_SPEED,
  TRAFFIC_MIN_SPEED,
  TRAFFIC_POOL_SIZE,
  TRAFFIC_SPAWN_MAX_Z,
  TRAFFIC_SPAWN_MIN_Z,
  WEATHER_CONFIGS,
} from "./constants";
import {
  BuildingFacadeSet,
  createBuildingFacades,
  createEnvironmentTexture,
  createRoadTextures,
  createSidewalkTexture,
  createSkyGradientTexture,
  createSoftGlowTexture,
  RoadTextures,
} from "./textures";
import { GamePhase, HudSnapshot, InputState, NearMissPopup, WeatherMode } from "./types";

interface RoadSegment {
  group: THREE.Group;
  z: number;
}

interface TrafficActor {
  car: NormalizedTrafficCar;
  active: boolean;
  lane: number;
  speed: number;
  z: number;
  nearMissTriggered: boolean;
}

interface CrashParticle {
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onNearMiss: (popup: NearMissPopup) => void;
}

export class RacingGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private audio = new RacingAudio();

  // Lighting & Atmosphere
  private ambientLight!: THREE.AmbientLight;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private skyMesh!: THREE.Mesh;
  private skyMat!: THREE.MeshBasicMaterial;
  private fog!: THREE.Fog;
  private envTextures = new Map<WeatherMode, THREE.Texture>();
  private skyTextures = new Map<WeatherMode, THREE.CanvasTexture>();

  // Shared World Materials & Textures
  private roadTextures!: RoadTextures;
  private roadMat!: THREE.MeshStandardMaterial;
  private sidewalkSnowMats: THREE.MeshStandardMaterial[] = [];
  private roofSnowMats: THREE.MeshStandardMaterial[] = [];
  private buildingMats: THREE.MeshStandardMaterial[] = [];
  private streetLampBulbMat!: THREE.MeshBasicMaterial;
  private streetLampGlowMat!: THREE.SpriteMaterial;
  private streetLampLightMat!: THREE.MeshBasicMaterial;
  private facadeSets: BuildingFacadeSet[] = [];

  // Pooled Environment
  private worldSegments: RoadSegment[] = [];

  // Weather Particles
  private rainLines!: THREE.LineSegments;
  private rainPositions!: Float32Array;
  private snowPoints!: THREE.Points;
  private snowPositions!: Float32Array;
  private snowDrift!: Float32Array;

  // Crash Sparks Particle System
  private sparkPoints!: THREE.Points;
  private sparkPositions!: Float32Array;
  private sparkData: CrashParticle[] = [];
  private sparksActive = false;

  // Cars
  private playerCar: NormalizedPlayerCar | null = null;
  private trafficTemplate: TrafficTemplate | null = null;
  private trafficPool: TrafficActor[] = [];

  // Game State
  private phase: GamePhase = "menu";
  private weather: WeatherMode = "sunny";
  private input: InputState = { left: false, right: false, up: false, down: false, nitro: false };
  private speed = 20; // m/s
  private playerX = 1.8; // start neatly in inner-right lane
  private playerVelX = 0;
  private steerAngle = 0;
  private bodyRoll = 0;
  private distanceM = 0;
  private score = 0;
  private bestScore = 0;
  private nitro = 100;
  private isNitroActive = false;
  private combo = 1;
  private comboTimeLeft = 0;
  private readonly comboDuration = 4.2;
  private nearMissCount = 0;
  private popupCounter = 0;

  // Camera & Feel
  private orbitAngle = 0.55;
  private cameraShake = 0;
  private crashTimer = 0;
  private elapsedTime = 0;
  private currentFov = 58;
  private spawnCooldown = 0.4;

  // Loading
  private loadingProgress = 0;
  private modelsReady = false;
  private loadError: string | null = null;

  // Loop
  private rafId = 0;
  private lastTime = 0;
  private hudEmitAcc = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;

  // Pre-allocated temp vectors
  private tmpVec = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    // Load best score from localStorage
    try {
      const saved = window.localStorage.getItem(BEST_SCORE_KEY);
      if (saved) this.bestScore = Math.max(0, parseInt(saved, 10) || 0);
    } catch {
      // ignore storage errors in restricted iframes
    }

    // High-FPS WebGL renderer configuration
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.fog = new THREE.Fog(0xc2def7, 110, 420);
    this.scene.fog = this.fog;

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.2, 520);
    this.camera.position.set(5.6, 2.7, 7.6);

    // Build scene components immediately so the live 3D highway shows before models finish loading
    this.initLightingAndSky();
    this.initWorldSegments();
    this.initWeatherParticles();
    this.initCrashSparks();
    this.applyWeather(this.weather);

    // Handle responsive resize (desktop, mobile, iframe resize)
    window.addEventListener("resize", this.handleResize);
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(container);
    }

    // Start animation loop
    this.lastTime = performance.now();
    this.emitHud();
    this.loop(this.lastTime);

    // Load both GLB car models asynchronously
    this.loadAssets();
  }

  private async loadAssets(): Promise<void> {
    try {
      let playerPct = 0;
      let trafficPct = 0;
      const updatePct = () => {
        this.loadingProgress = playerPct * 0.65 + trafficPct * 0.35;
        this.emitHud();
      };

      const [playerCar, trafficTemplate] = await Promise.all([
        loadPlayerCar((p) => {
          playerPct = p;
          updatePct();
        }),
        loadTrafficTemplate((p) => {
          trafficPct = p;
          updatePct();
        }),
      ]);

      if (this.disposed) return;

      this.playerCar = playerCar;
      this.playerCar.root.position.set(this.playerX, 0, 0);
      this.scene.add(this.playerCar.root);

      this.trafficTemplate = trafficTemplate;
      // Pre-allocate full traffic object pool (zero runtime cloning!)
      for (let i = 0; i < TRAFFIC_POOL_SIZE; i++) {
        const car = createTrafficCarInstance(trafficTemplate);
        car.root.visible = false;
        this.scene.add(car.root);
        this.trafficPool.push({
          car,
          active: false,
          lane: 0,
          speed: 20,
          z: 999,
          nearMissTriggered: false,
        });
      }

      // Seed a few stylish background traffic cars right away on the Start Screen
      this.seedInitialTraffic();

      this.modelsReady = true;
      this.loadingProgress = 1;
      this.applyWeather(this.weather);
      this.emitHud();
    } catch (err) {
      if (this.disposed) return;
      this.loadError = err instanceof Error ? err.message : "Failed to load 3D car models.";
      this.emitHud();
    }
  }

  private initLightingAndSky(): void {
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.45);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x9cd1ff, 0x5c5346, 0.7);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 2.3);
    this.sunLight.position.set(55, 85, 45);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Pre-generate crisp sky dome gradient textures & PMREM reflections per weather
    (["sunny", "rainy", "snowy"] as WeatherMode[]).forEach((mode) => {
      const cfg = WEATHER_CONFIGS[mode];
      this.skyTextures.set(mode, createSkyGradientTexture(cfg.skyTop, cfg.skyMid, cfg.skyBottom));
      this.envTextures.set(mode, createEnvironmentTexture(this.renderer, cfg.envBrightness));
    });

    const skyGeo = new THREE.SphereGeometry(460, 24, 16);
    this.skyMat = new THREE.MeshBasicMaterial({
      map: this.skyTextures.get("sunny")!,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyMesh);
  }

  private initWorldSegments(): void {
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.roadTextures = createRoadTextures(maxAniso);
    const sidewalkTex = createSidewalkTexture(maxAniso);
    this.facadeSets = createBuildingFacades(maxAniso);

    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.roadTextures.map,
      roughnessMap: this.roadTextures.roughnessMap,
      roughness: 0.76,
      metalness: 0.08,
      envMapIntensity: 0.6,
    });

    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      roughness: 0.88,
      metalness: 0.04,
    });

    const curbMat = new THREE.MeshStandardMaterial({
      color: 0xbec5ce,
      roughness: 0.82,
      metalness: 0.05,
    });

    const guardrailMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.82,
      roughness: 0.28,
      envMapIntensity: 1.2,
    });

    const postMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.72,
      roughness: 0.42,
    });

    const snowMatSidewalk = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.92,
      metalness: 0.02,
      transparent: true,
      opacity: 0,
    });
    this.sidewalkSnowMats.push(snowMatSidewalk);

    const snowMatRoof = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.9,
      metalness: 0.02,
      transparent: true,
      opacity: 0,
    });
    this.roofSnowMats.push(snowMatRoof);

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x2f3b32,
      roughness: 1.0,
      metalness: 0.0,
    });

    // Building facade materials pool
    this.buildingMats = this.facadeSets.map(
      (fs) =>
        new THREE.MeshStandardMaterial({
          map: fs.diffuse,
          emissiveMap: fs.emissive,
          emissive: new THREE.Color(0xffdfa0),
          emissiveIntensity: 0.25,
          roughness: 0.78,
          metalness: 0.08,
        })
    );

    const roofTrimMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.7,
      metalness: 0.15,
    });

    // Streetlight shared materials
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.78,
      roughness: 0.35,
    });
    this.streetLampBulbMat = new THREE.MeshBasicMaterial({ color: 0xfff5d6 });
    const glowTex = createSoftGlowTexture("rgba(255,232,165,0.95)", "rgba(255,205,120,0.32)");
    this.streetLampGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const roadLampPoolTex = createSoftGlowTexture("rgba(255,235,175,0.45)", "rgba(255,220,150,0.14)");
    this.streetLampLightMat = new THREE.MeshBasicMaterial({
      map: roadLampPoolTex,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Reusable geometries
    const roadGeo = new THREE.PlaneGeometry(TOTAL_ASPHALT_WIDTH, SEGMENT_LENGTH);
    roadGeo.rotateX(-Math.PI / 2);

    const sideGroundGeo = new THREE.PlaneGeometry(140, SEGMENT_LENGTH);
    sideGroundGeo.rotateX(-Math.PI / 2);

    const sidewalkGeo = new THREE.BoxGeometry(SIDEWALK_WIDTH, 0.24, SEGMENT_LENGTH);
    const curbGeo = new THREE.BoxGeometry(0.28, 0.28, SEGMENT_LENGTH);
    const railGeo = new THREE.BoxGeometry(0.14, 0.36, SEGMENT_LENGTH);
    const postGeo = new THREE.BoxGeometry(0.16, 0.92, 0.16);
    const snowWalkGeo = new THREE.PlaneGeometry(SIDEWALK_WIDTH + 0.1, SEGMENT_LENGTH);
    snowWalkGeo.rotateX(-Math.PI / 2);

    const guardrailX = TOTAL_ASPHALT_WIDTH / 2 + 0.22;
    const sidewalkX = guardrailX + 0.45 + SIDEWALK_WIDTH / 2;

    const poleGeo = new THREE.CylinderGeometry(0.09, 0.13, 8.2, 8);
    const armGeo = new THREE.BoxGeometry(2.6, 0.14, 0.14);
    const lampHeadGeo = new THREE.BoxGeometry(0.95, 0.14, 0.36);
    const lampPoolGeo = new THREE.PlaneGeometry(9.5, 9.5);
    lampPoolGeo.rotateX(-Math.PI / 2);

    // Deterministic apartment generator so skyline looks richly curated and balanced
    let seed = 4201;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < SEGMENT_COUNT; i++) {
      const group = new THREE.Group();
      const segZ = RECYCLE_BEHIND_Z - (i + 0.5) * SEGMENT_LENGTH;
      group.position.z = segZ;

      // Asphalt highway surface
      const roadMesh = new THREE.Mesh(roadGeo, this.roadMat);
      roadMesh.receiveShadow = true;
      group.add(roadMesh);

      // Extended outer urban ground plane
      for (const side of [-1, 1]) {
        const gMesh = new THREE.Mesh(sideGroundGeo, groundMat);
        gMesh.position.set(side * (TOTAL_ASPHALT_WIDTH / 2 + 70), -0.04, 0);
        gMesh.receiveShadow = true;
        group.add(gMesh);

        // Raised concrete sidewalk
        const sw = new THREE.Mesh(sidewalkGeo, sidewalkMat);
        sw.position.set(side * sidewalkX, 0.12, 0);
        sw.receiveShadow = true;
        group.add(sw);

        // Snow blanket over sidewalk (visible in Snowy mode)
        const swSnow = new THREE.Mesh(snowWalkGeo, snowMatSidewalk);
        swSnow.position.set(side * sidewalkX, 0.255, 0);
        group.add(swSnow);

        // Curb
        const curb = new THREE.Mesh(curbGeo, curbMat);
        curb.position.set(side * (guardrailX + 0.32), 0.14, 0);
        curb.receiveShadow = true;
        group.add(curb);

        // Metallic guardrail beam
        const rail = new THREE.Mesh(railGeo, guardrailMat);
        rail.position.set(side * guardrailX, 0.68, 0);
        rail.castShadow = true;
        rail.receiveShadow = true;
        group.add(rail);

        // Guardrail lower lip
        const railLow = new THREE.Mesh(railGeo, guardrailMat);
        railLow.scale.y = 0.45;
        railLow.position.set(side * (guardrailX - side * 0.04), 0.34, 0);
        group.add(railLow);

        // Guardrail support posts every 5m
        for (let p = -SEGMENT_LENGTH / 2 + 2.5; p < SEGMENT_LENGTH / 2; p += 5) {
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(side * (guardrailX + side * 0.08), 0.46, p);
          group.add(post);
        }

        // Tall modern curved streetlights (2 per side per 50m segment)
        for (const lz of [-12.5, 12.5]) {
          const poleX = side * (guardrailX + 0.85);
          const pole = new THREE.Mesh(poleGeo, poleMat);
          pole.position.set(poleX, 4.1, lz);
          pole.castShadow = false;
          group.add(pole);

          const arm = new THREE.Mesh(armGeo, poleMat);
          arm.position.set(poleX - side * 1.2, 8.15, lz);
          group.add(arm);

          const head = new THREE.Mesh(lampHeadGeo, this.streetLampBulbMat);
          head.position.set(poleX - side * 2.25, 8.05, lz);
          group.add(head);

          const glow = new THREE.Sprite(this.streetLampGlowMat);
          glow.position.set(poleX - side * 2.25, 7.9, lz);
          glow.scale.set(4.2, 4.2, 1);
          group.add(glow);

          const roadPool = new THREE.Mesh(lampPoolGeo, this.streetLampLightMat);
          roadPool.position.set(poleX - side * 3.1, 0.025, lz);
          group.add(roadPool);
        }

        // Rows of tall residential apartment buildings ("domlar") on both sides
        // Front row (close to sidewalk) + back skyline row for lush city depth
        const bCount = 2;
        const slotLen = SEGMENT_LENGTH / bCount;
        for (let b = 0; b < bCount; b++) {
          const bWidth = 10 + rand() * 7;
          const bDepth = 15 + rand() * 6.5;
          const bHeight = 20 + Math.floor(rand() * 5) * 6.5; // 20m to 46m tall apartment towers!
          const bMat = this.buildingMats[Math.floor(rand() * this.buildingMats.length)];

          const bGroup = new THREE.Group();
          const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bWidth, bHeight, bDepth), bMat);
          bMesh.position.y = bHeight / 2;
          bMesh.castShadow = i % 2 === 0;
          bMesh.receiveShadow = true;
          bGroup.add(bMesh);

          // Rooftop parapet trim
          const parapet = new THREE.Mesh(new THREE.BoxGeometry(bWidth + 0.5, 0.7, bDepth + 0.5), roofTrimMat);
          parapet.position.y = bHeight + 0.35;
          bGroup.add(parapet);

          // Rooftop snow cap (visible in Snowy mode)
          const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(bWidth + 0.6, 0.45, bDepth + 0.6), snowMatRoof);
          roofSnow.position.y = bHeight + 0.78;
          bGroup.add(roofSnow);

          // Small rooftop mechanical penthouse for authentic "domlar" silhouette
          const pentH = 2.2 + rand() * 1.8;
          const pent = new THREE.Mesh(
            new THREE.BoxGeometry(bWidth * 0.42, pentH, bDepth * 0.32),
            roofTrimMat
          );
          pent.position.set((rand() - 0.5) * bWidth * 0.25, bHeight + pentH / 2 + 0.3, (rand() - 0.5) * bDepth * 0.25);
          bGroup.add(pent);

          const pentSnow = new THREE.Mesh(
            new THREE.BoxGeometry(bWidth * 0.45, 0.35, bDepth * 0.35),
            snowMatRoof
          );
          pentSnow.position.set(pent.position.x, bHeight + pentH + 0.42, pent.position.z);
          bGroup.add(pentSnow);

          const bZ = -SEGMENT_LENGTH / 2 + b * slotLen + slotLen * 0.5 + (rand() - 0.5) * 2.2;
          const bX = side * (sidewalkX + SIDEWALK_WIDTH / 2 + bWidth / 2 + 1.8 + rand() * 2.8);
          bGroup.position.set(bX, 0, bZ);
          group.add(bGroup);
        }

        // Secondary taller skyline tower further back for depth
        const tWidth = 14 + rand() * 10;
        const tDepth = 18 + rand() * 10;
        const tHeight = 36 + rand() * 34;
        const tMat = this.buildingMats[Math.floor(rand() * this.buildingMats.length)];
        const tower = new THREE.Mesh(new THREE.BoxGeometry(tWidth, tHeight, tDepth), tMat);
        tower.position.set(
          side * (sidewalkX + SIDEWALK_WIDTH / 2 + 24 + rand() * 18),
          tHeight / 2,
          (rand() - 0.5) * 20
        );
        group.add(tower);

        const towerSnow = new THREE.Mesh(new THREE.BoxGeometry(tWidth + 0.4, 0.6, tDepth + 0.4), snowMatRoof);
        towerSnow.position.set(tower.position.x, tHeight + 0.3, tower.position.z);
        group.add(towerSnow);
      }

      this.scene.add(group);
      this.worldSegments.push({ group, z: segZ });
    }
  }

  private initWeatherParticles(): void {
    // 1. Rain streaks particle system (fast 3D LineSegments)
    const rainCount = 950;
    this.rainPositions = new Float32Array(rainCount * 6); // 2 vertices per streak
    for (let i = 0; i < rainCount; i++) {
      const x = (Math.random() - 0.5) * 58;
      const y = Math.random() * 28;
      const z = Math.random() * 90 - 70;
      const idx = i * 6;
      this.rainPositions[idx] = x;
      this.rainPositions[idx + 1] = y;
      this.rainPositions[idx + 2] = z;
      this.rainPositions[idx + 3] = x;
      this.rainPositions[idx + 4] = y - 1.35;
      this.rainPositions[idx + 5] = z + 0.4;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute("position", new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xcbe2fa,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);

    // 2. Gently falling 3D snow particles
    const snowCount = 900;
    this.snowPositions = new Float32Array(snowCount * 3);
    this.snowDrift = new Float32Array(snowCount);
    for (let i = 0; i < snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 62;
      this.snowPositions[i * 3 + 1] = Math.random() * 26;
      this.snowPositions[i * 3 + 2] = Math.random() * 95 - 75;
      this.snowDrift[i] = Math.random() * Math.PI * 2;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute("position", new THREE.BufferAttribute(this.snowPositions, 3));
    const snowTex = createSoftGlowTexture("rgba(255,255,255,1)", "rgba(235,245,255,0.45)");
    const snowMat = new THREE.PointsMaterial({
      map: snowTex,
      size: 0.34,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.frustumCulled = false;
    this.snowPoints.visible = false;
    this.scene.add(this.snowPoints);
  }

  private initCrashSparks(): void {
    const count = 90;
    this.sparkPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.sparkData.push({ vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1 });
      this.sparkPositions[i * 3 + 1] = -999;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.sparkPositions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffaa33,
      size: 0.36,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkPoints = new THREE.Points(geo, mat);
    this.sparkPoints.frustumCulled = false;
    this.sparkPoints.visible = false;
    this.scene.add(this.sparkPoints);
  }

  private triggerCrashSparks(x: number, y: number, z: number): void {
    this.sparksActive = true;
    this.sparkPoints.visible = true;
    for (let i = 0; i < this.sparkData.length; i++) {
      const p = this.sparkData[i];
      p.life = 0;
      p.maxLife = 0.45 + Math.random() * 0.55;
      p.vx = (Math.random() - 0.5) * 18;
      p.vy = 3 + Math.random() * 11;
      p.vz = (Math.random() - 0.5) * 16 - 4;
      this.sparkPositions[i * 3] = x + (Math.random() - 0.5) * 1.2;
      this.sparkPositions[i * 3 + 1] = y + Math.random() * 0.6;
      this.sparkPositions[i * 3 + 2] = z + (Math.random() - 0.5) * 1.2;
    }
    (this.sparkPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private seedInitialTraffic(): void {
    this.clearAllTraffic();
    const initial = [
      { lane: 0, z: -38, speed: 21 },
      { lane: 2, z: -64, speed: 24 },
      { lane: 3, z: -92, speed: 19 },
      { lane: 1, z: -128, speed: 25 },
      { lane: 0, z: -162, speed: 23 },
      { lane: 2, z: -205, speed: 22 },
    ];
    for (const s of initial) {
      const actor = this.trafficPool.find((t) => !t.active);
      if (!actor) break;
      actor.active = true;
      actor.lane = s.lane;
      actor.z = s.z;
      actor.speed = s.speed;
      actor.nearMissTriggered = false;
      assignRandomTrafficColor(actor.car);
      actor.car.root.position.set(LANE_CENTERS[s.lane], 0, s.z);
      actor.car.root.visible = true;
    }
  }

  private clearAllTraffic(): void {
    for (const t of this.trafficPool) {
      t.active = false;
      t.nearMissTriggered = false;
      t.car.root.visible = false;
    }
  }

  private spawnTrafficCar(): void {
    const actor = this.trafficPool.find((t) => !t.active);
    if (!actor) return;

    // Smart lane selection: ensure at least 1 lane always remains clear at spawn band!
    const clampedZ = TRAFFIC_SPAWN_MIN_Z + Math.random() * (TRAFFIC_SPAWN_MAX_Z - TRAFFIC_SPAWN_MIN_Z);
    const candidateLanes = [0, 1, 2, 3];
    for (let i = candidateLanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidateLanes[i], candidateLanes[j]] = [candidateLanes[j], candidateLanes[i]];
    }

    let chosenLane = -1;
    for (const lane of candidateLanes) {
      // Avoid overlapping same lane car
      const tooCloseSameLane = this.trafficPool.some(
        (t) => t.active && t.lane === lane && Math.abs(t.z - clampedZ) < 28
      );
      if (tooCloseSameLane) continue;

      // Avoid 4-lane impassable wall
      const blockedOtherLanes = new Set<number>();
      for (const t of this.trafficPool) {
        if (t.active && Math.abs(t.z - clampedZ) < 16) {
          blockedOtherLanes.add(t.lane);
        }
      }
      if (blockedOtherLanes.size >= 3) continue;

      chosenLane = lane;
      break;
    }

    if (chosenLane === -1) return;

    actor.active = true;
    actor.lane = chosenLane;
    actor.z = clampedZ;
    actor.speed = TRAFFIC_MIN_SPEED + Math.random() * (TRAFFIC_MAX_SPEED - TRAFFIC_MIN_SPEED);
    actor.nearMissTriggered = false;
    assignRandomTrafficColor(actor.car);
    actor.car.root.position.set(LANE_CENTERS[chosenLane], 0, clampedZ);
    actor.car.root.visible = true;
  }

  public applyWeather(mode: WeatherMode): void {
    this.weather = mode;
    const cfg = WEATHER_CONFIGS[mode];

    // Sky & Fog
    const skyTex = this.skyTextures.get(mode);
    if (skyTex) {
      this.skyMat.map = skyTex;
      this.skyMat.needsUpdate = true;
    }
    this.fog.color.setHex(cfg.fogColor);
    this.fog.near = cfg.fogNear;
    this.fog.far = cfg.fogFar;
    this.scene.background = new THREE.Color(cfg.fogColor);

    // Crisp IBL reflections (makes cars pop & wet road glisten in Rainy mode!)
    const envTex = this.envTextures.get(mode);
    if (envTex) this.scene.environment = envTex;
    this.renderer.toneMappingExposure = cfg.toneMappingExposure;

    // Lights
    this.ambientLight.color.setHex(cfg.ambientColor);
    this.ambientLight.intensity = cfg.ambientIntensity;
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;
    this.sunLight.color.setHex(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;
    this.sunLight.position.set(cfg.sunPos[0], cfg.sunPos[1], cfg.sunPos[2]);

    // Road surface wetness & reflection
    this.roadMat.roughness = cfg.roadRoughness;
    this.roadMat.metalness = cfg.roadMetalness;
    this.roadMat.envMapIntensity = cfg.roadEnvIntensity;
    this.roadMat.color.setHex(cfg.roadColorTint);
    this.roadMat.needsUpdate = true;

    // Sidewalk & rooftop snow blankets
    for (const m of this.sidewalkSnowMats) {
      m.opacity = cfg.sidewalkSnowOpacity;
      m.visible = cfg.sidewalkSnowOpacity > 0.01;
    }
    for (const m of this.roofSnowMats) {
      m.opacity = cfg.roofSnowOpacity;
      m.visible = cfg.roofSnowOpacity > 0.01;
    }

    // Building windows glow warmly in Rainy/Snowy weather
    for (const bm of this.buildingMats) {
      bm.emissiveIntensity = cfg.windowGlowMultiplier;
    }

    // Streetlight glow & asphalt pools
    this.streetLampGlowMat.opacity = Math.min(0.85, 0.14 + cfg.streetLightIntensity * 0.4);
    this.streetLampLightMat.opacity = Math.min(0.55, cfg.streetLightIntensity * 0.28);

    // Rain / Snow particles
    this.rainLines.visible = cfg.rainVisible;
    this.snowPoints.visible = cfg.snowVisible;

    // Player car invisible SpotLights (no floating meshes attached to car)
    if (this.playerCar) {
      const hlOn = cfg.headlightsOn;
      for (const s of this.playerCar.headlightSpots) s.intensity = hlOn ? (mode === "rainy" ? 56 : 28) : 0;
    }

    // Traffic car built-in GLB headlight & taillight materials (O(1), no floating meshes)
    if (this.trafficTemplate) {
      this.trafficTemplate.sharedHeadlightMat.emissiveIntensity = cfg.headlightsOn ? 3.2 : 0.25;
      this.trafficTemplate.sharedTaillightMat.emissiveIntensity = cfg.headlightsOn ? 3.0 : 1.5;
    }

    this.emitHud();
  }

  public startGame(): void {
    if (!this.modelsReady) return;
    this.audio.unlock();

    this.phase = "playing";
    this.speed = CRUISE_SPEED_MPS;
    this.playerX = 1.8;
    this.playerVelX = 0;
    this.steerAngle = 0;
    this.bodyRoll = 0;
    this.distanceM = 0;
    this.score = 0;
    this.nitro = 100;
    this.isNitroActive = false;
    this.combo = 1;
    this.comboTimeLeft = 0;
    this.nearMissCount = 0;
    this.cameraShake = 0;
    this.crashTimer = 0;
    this.sparksActive = false;
    this.sparkPoints.visible = false;
    this.spawnCooldown = 0.25;

    if (this.playerCar) {
      this.playerCar.root.position.set(this.playerX, 0, 0);
      this.playerCar.bodyTilt.rotation.set(0, 0, 0);
      this.playerCar.bodyTilt.position.set(0, 0, 0);
      this.playerCar.nitroFlames.visible = false;
    }

    this.seedInitialTraffic();
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.phase === "playing") {
      this.phase = "paused";
      this.audio.updateEngine(0, false, false);
      this.emitHud();
    }
  }

  public resumeGame(): void {
    if (this.phase === "paused") {
      this.phase = "playing";
      this.lastTime = performance.now();
      this.emitHud();
    }
  }

  public returnToMenu(): void {
    this.phase = "menu";
    this.speed = 20;
    this.playerX = 1.8;
    this.playerVelX = 0;
    this.steerAngle = 0;
    this.bodyRoll = 0;
    this.isNitroActive = false;
    this.cameraShake = 0;
    this.sparksActive = false;
    this.sparkPoints.visible = false;
    this.audio.updateEngine(0, false, false);
    if (this.playerCar) {
      this.playerCar.root.position.set(this.playerX, 0, 0);
      this.playerCar.bodyTilt.rotation.set(0, 0, 0);
      this.playerCar.nitroFlames.visible = false;
    }
    this.seedInitialTraffic();
    this.emitHud();
  }

  public setInput(partial: Partial<InputState>): void {
    Object.assign(this.input, partial);
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public isMuted(): boolean {
    return this.audio.isMuted();
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private emitHud(): void {
    this.callbacks.onHudUpdate({
      phase: this.phase,
      weather: this.weather,
      speedKmh: Math.round(this.speed * SPEED_TO_KMH),
      score: Math.floor(this.score),
      bestScore: Math.floor(this.bestScore),
      distanceM: Math.floor(this.distanceM),
      nitro: Math.round(this.nitro),
      isNitroActive: this.isNitroActive,
      combo: this.combo,
      comboTimer: this.combo > 1 ? Math.max(0, this.comboTimeLeft / this.comboDuration) : 0,
      nearMissCount: this.nearMissCount,
      loadingProgress: this.loadingProgress,
      modelsReady: this.modelsReady,
      loadError: this.loadError,
    });
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05); // clamp dt for rock-solid physics

    if (this.phase !== "paused") {
      this.elapsedTime += dt;
      this.update(dt);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private update(dt: number): void {
    if (this.phase === "menu") {
      this.updateMenu(dt);
    } else if (this.phase === "playing") {
      this.updatePlaying(dt);
    } else if (this.phase === "gameover") {
      this.updateGameOver(dt);
    }

    this.updateWeatherParticles(dt);
    if (this.sparksActive) this.updateCrashSparks(dt);

    // Emit HUD at ~20 Hz so React never causes frame drops
    this.hudEmitAcc += dt;
    if (this.hudEmitAcc >= 0.05) {
      this.hudEmitAcc = 0;
      this.emitHud();
    }
  }

  private updateMenu(dt: number): void {
    // Gentle endless highway cruise on Start Screen while camera orbits the Lamborghini
    const menuSpeed = 16;
    this.speed = menuSpeed;
    this.scrollWorld(menuSpeed * dt);
    this.spinPlayerWheels(menuSpeed * dt);

    // Smoothly glide distant traffic cars in menu background
    for (const t of this.trafficPool) {
      if (!t.active) continue;
      const rel = menuSpeed - t.speed * 0.7;
      t.z += rel * dt;
      if (t.z > TRAFFIC_DESPAWN_Z) {
        t.z = TRAFFIC_SPAWN_MIN_Z - Math.random() * 80;
        assignRandomTrafficColor(t.car);
      }
      t.car.root.position.set(LANE_CENTERS[t.lane], 0, t.z);
      for (const w of t.car.wheelSpinPivots) {
        w.pivot.rotation.x += (t.speed * dt) / w.radius;
      }
    }

    // Slow dramatic hero orbit around the player's Lamborghini Aventador
    this.orbitAngle += dt * 0.24;
    const radius = 6.9;
    const camX = this.playerX + Math.sin(this.orbitAngle) * radius;
    const camZ = Math.cos(this.orbitAngle) * radius * 0.96 + 0.6;
    const camY = 2.15 + Math.sin(this.orbitAngle * 1.4) * 0.35;
    this.camera.position.lerp(this.tmpVec.set(camX, camY, camZ), Math.min(1, dt * 4));
    this.camera.lookAt(this.playerX, 0.72, -0.8);

    const targetFov = 50;
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 4);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private updatePlaying(dt: number): void {
    // Combo decay timer
    if (this.combo > 1) {
      this.comboTimeLeft -= dt;
      if (this.comboTimeLeft <= 0) {
        this.combo = 1;
        this.comboTimeLeft = 0;
      }
    }

    // Nitro logic
    const wantNitro = this.input.nitro && this.nitro > 2;
    this.isNitroActive = wantNitro;
    if (this.isNitroActive) {
      this.nitro = Math.max(0, this.nitro - NITRO_DRAIN_PER_SEC * dt);
    } else {
      this.nitro = Math.min(100, this.nitro + NITRO_REFILL_PER_SEC * dt);
    }

    // Smooth forward acceleration, braking, and progressive top-speed ramp
    const difficultyBoost = Math.min(12, this.distanceM * 0.0022);
    const baseMax = MAX_SPEED_MPS + difficultyBoost;
    const targetMax = this.isNitroActive ? NITRO_MAX_SPEED_MPS + difficultyBoost * 0.6 : baseMax;

    if (this.isNitroActive) {
      this.speed += (targetMax - this.speed) * Math.min(1, dt * 3.4);
    } else if (this.input.up) {
      this.speed += 28 * dt;
    } else if (this.input.down) {
      this.speed -= 42 * dt;
    } else {
      // Gentle cruising inertia toward dynamic floor so traffic always feels exciting
      const cruiseTarget = Math.min(baseMax * 0.62, CRUISE_SPEED_MPS + 12 + difficultyBoost * 0.5);
      this.speed += (cruiseTarget - this.speed) * Math.min(1, dt * 0.9);
    }
    this.speed = Math.max(MIN_SPEED_MPS, Math.min(targetMax, this.speed));

    // Responsive steering with crisp inertia & body roll
    const steerInput = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    const lateralResponsiveness = 11.2 + Math.min(4.2, (this.speed - 20) * 0.08);
    const targetVelX = steerInput * lateralResponsiveness;
    this.playerVelX += (targetVelX - this.playerVelX) * Math.min(1, dt * 13);
    this.playerX += this.playerVelX * dt;

    // Guardrail containment with subtle bump
    if (this.playerX < -PLAYER_MAX_X) {
      this.playerX = -PLAYER_MAX_X;
      this.playerVelX = Math.max(0, this.playerVelX);
    } else if (this.playerX > PLAYER_MAX_X) {
      this.playerX = PLAYER_MAX_X;
      this.playerVelX = Math.min(0, this.playerVelX);
    }

    // Visual body tilt, yaw, and front-wheel steer
    const targetRoll = -this.playerVelX * 0.0085;
    const targetYaw = -this.playerVelX * 0.011;
    const targetSteer = -steerInput * 0.24;
    this.bodyRoll += (targetRoll - this.bodyRoll) * Math.min(1, dt * 12);
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * 14);

    if (this.playerCar) {
      this.playerCar.root.position.x = this.playerX;
      this.playerCar.bodyTilt.rotation.z = this.bodyRoll;
      this.playerCar.bodyTilt.rotation.y = targetYaw;
      // Slight squat under nitro boost, slight nose dive under braking
      const targetPitch = this.isNitroActive ? 0.018 : this.input.down ? -0.022 : 0;
      this.playerCar.bodyTilt.rotation.x += (targetPitch - this.playerCar.bodyTilt.rotation.x) * Math.min(1, dt * 10);

      for (const sp of this.playerCar.wheelSteerPivots) {
        sp.rotation.y = this.steerAngle;
      }

      // Dynamic animated nitro exhaust flames
      this.playerCar.nitroFlames.visible = this.isNitroActive;
      if (this.isNitroActive) {
        const flicker = 0.85 + Math.random() * 0.55;
        this.playerCar.nitroFlames.scale.set(1, 1, flicker);
      }
    }

    const forwardDist = this.speed * dt;
    this.distanceM += forwardDist;
    // Score scales with speed and combo multiplier
    this.score += forwardDist * (0.45 + (this.speed / MAX_SPEED_MPS) * 0.55) * (this.isNitroActive ? 1.5 : 1);

    this.scrollWorld(forwardDist);
    this.spinPlayerWheels(forwardDist);
    this.updateTraffic(dt);

    // Update engine audio
    this.audio.updateEngine(
      Math.min(1, (this.speed - MIN_SPEED_MPS) / (MAX_SPEED_MPS - MIN_SPEED_MPS)),
      true,
      this.isNitroActive
    );

    // Chase camera with dynamic FOV zoom during high speed & Nitro boost
    const targetFov = 58 + ((this.speed - CRUISE_SPEED_MPS) / (MAX_SPEED_MPS - CRUISE_SPEED_MPS)) * 11 + (this.isNitroActive ? 14 : 0);
    this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 6);
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();

    const shakeMag = this.cameraShake + (this.isNitroActive ? 0.032 : 0);
    const sx = (Math.random() - 0.5) * shakeMag;
    const sy = (Math.random() - 0.5) * shakeMag;
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.5);

    const desiredCamX = this.playerX * 0.72 + sx;
    const desiredCamY = 2.75 + (this.isNitroActive ? -0.18 : 0) + sy;
    const desiredCamZ = 6.9 + (this.isNitroActive ? 0.85 : 0);
    this.camera.position.x += (desiredCamX - this.camera.position.x) * Math.min(1, dt * 10);
    this.camera.position.y += (desiredCamY - this.camera.position.y) * Math.min(1, dt * 8);
    this.camera.position.z += (desiredCamZ - this.camera.position.z) * Math.min(1, dt * 8);
    this.camera.lookAt(this.playerX * 0.88, 1.05, -16);
  }

  private updateGameOver(dt: number): void {
    this.crashTimer += dt;
    this.speed = Math.max(0, this.speed - 28 * dt);
    this.scrollWorld(this.speed * dt);
    this.spinPlayerWheels(this.speed * dt);

    // Camera shake decay & dramatic pullback angle
    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.6);
    const sx = (Math.random() - 0.5) * this.cameraShake;
    const sy = (Math.random() - 0.5) * this.cameraShake;

    const targetX = this.playerX + Math.sin(this.crashTimer * 0.55) * 4.5 + sx;
    const targetY = 3.2 + sy;
    const targetZ = 8.4;
    this.camera.position.lerp(this.tmpVec.set(targetX, targetY, targetZ), Math.min(1, dt * 3));
    this.camera.lookAt(this.playerX, 0.85, -1.5);
  }

  private scrollWorld(dist: number): void {
    const totalSpan = SEGMENT_COUNT * SEGMENT_LENGTH;
    for (const seg of this.worldSegments) {
      seg.z += dist;
      if (seg.z > RECYCLE_BEHIND_Z + SEGMENT_LENGTH * 0.5) {
        seg.z -= totalSpan;
      }
      seg.group.position.z = seg.z;
    }
  }

  private spinPlayerWheels(dist: number): void {
    if (!this.playerCar) return;
    // Inside the Y-PI rotated wrapper, local +X faces world -X, so +rotation.x rolls forward toward world -Z.
    for (const w of this.playerCar.wheelSpinPivots) {
      w.pivot.rotation.x += dist / w.radius;
    }
  }

  private updateTraffic(dt: number): void {
    // Dynamic spawn pacing increases smoothly with distance
    const paceFactor = Math.max(0.42, 1.0 - this.distanceM * 0.00018);
    this.spawnCooldown -= dt;
    if (this.spawnCooldown <= 0) {
      this.spawnTrafficCar();
      this.spawnCooldown = (0.58 + Math.random() * 0.58) * paceFactor;
    }

    const pHalfW = 0.86;
    const pHalfL = 2.05;
    const tHalfW = 0.86;
    const tHalfL = 2.02;

    for (const t of this.trafficPool) {
      if (!t.active) continue;

      const relSpeed = this.speed - t.speed;
      t.z += relSpeed * dt;

      if (t.z > TRAFFIC_DESPAWN_Z || t.z < TRAFFIC_SPAWN_MAX_Z - 40) {
        t.active = false;
        t.car.root.visible = false;
        continue;
      }

      const tx = LANE_CENTERS[t.lane];
      t.car.root.position.set(tx, 0, t.z);

      // Spin traffic GTR wheels smoothly based on its forward speed
      const tDist = t.speed * dt;
      for (const w of t.car.wheelSpinPivots) {
        w.pivot.rotation.x += tDist / w.radius;
      }

      // Collision check against player Lamborghini
      const dx = Math.abs(this.playerX - tx);
      const dz = Math.abs(0 - t.z);

      if (dx < pHalfW + tHalfW && dz < pHalfL + tHalfL) {
        this.handleCrash(t);
        return;
      }

      // Near-miss bonus check: passing close laterally at high speed
      if (!t.nearMissTriggered && this.speed >= 26 && t.z > 0.6 && t.z < 5.0 && dx < pHalfW + tHalfW + 1.15) {
        t.nearMissTriggered = true;
        this.nearMissCount += 1;
        this.combo = Math.min(10, this.combo + (this.comboTimeLeft > 0 ? 1 : 0));
        this.comboTimeLeft = this.comboDuration;
        const pts = 100 * this.combo;
        this.score += pts;
        this.nitro = Math.min(100, this.nitro + NITRO_NEAR_MISS_BONUS);
        this.audio.playNearMiss(this.combo);
        this.callbacks.onNearMiss({
          id: ++this.popupCounter,
          points: pts,
          combo: this.combo,
          label: this.combo > 1 ? `+${pts} NEAR MISS! x${this.combo}` : `+${pts} NEAR MISS!`,
        });
      }
    }
  }

  private handleCrash(hitActor: TrafficActor): void {
    this.phase = "gameover";
    this.isNitroActive = false;
    this.cameraShake = 0.72;
    this.crashTimer = 0;

    if (this.playerCar) {
      this.playerCar.nitroFlames.visible = false;
      this.playerCar.bodyTilt.rotation.z = this.playerX < LANE_CENTERS[hitActor.lane] ? 0.14 : -0.14;
      this.playerCar.bodyTilt.rotation.y = this.playerX < LANE_CENTERS[hitActor.lane] ? 0.18 : -0.18;
    }

    const impactX = (this.playerX + LANE_CENTERS[hitActor.lane]) * 0.5;
    this.triggerCrashSparks(impactX, 0.9, hitActor.z * 0.5);
    this.audio.playCrash();
    this.audio.updateEngine(0, false, false);

    // Persist best score
    const finalScore = Math.floor(this.score);
    if (finalScore > this.bestScore) {
      this.bestScore = finalScore;
      try {
        window.localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
      } catch {
        // ignore storage errors
      }
    }

    this.emitHud();
  }

  private updateWeatherParticles(dt: number): void {
    const cfg = WEATHER_CONFIGS[this.weather];

    if (cfg.rainVisible) {
      const pos = this.rainPositions;
      const streakVelZ = this.speed * 0.85;
      const fallSpeed = 38;
      for (let i = 0; i < pos.length; i += 6) {
        pos[i + 1] -= fallSpeed * dt;
        pos[i + 2] += streakVelZ * dt;
        pos[i + 4] -= fallSpeed * dt;
        pos[i + 5] += streakVelZ * dt;
        if (pos[i + 1] < 0 || pos[i + 2] > 24) {
          const x = (Math.random() - 0.5) * 58 + this.playerX * 0.5;
          const y = 20 + Math.random() * 12;
          const z = Math.random() * 88 - 68;
          pos[i] = x;
          pos[i + 1] = y;
          pos[i + 2] = z;
          pos[i + 3] = x;
          pos[i + 4] = y - 1.45;
          pos[i + 5] = z + 0.35 + this.speed * 0.015;
        }
      }
      (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    if (cfg.snowVisible) {
      const pos = this.snowPositions;
      const driftVelZ = this.speed * 0.48;
      for (let i = 0; i < this.snowDrift.length; i++) {
        const idx = i * 3;
        const phase = this.snowDrift[i] + this.elapsedTime * 1.4;
        pos[idx] += Math.sin(phase) * 1.2 * dt;
        pos[idx + 1] -= (2.8 + (i % 5) * 0.35) * dt;
        pos[idx + 2] += driftVelZ * dt;
        if (pos[idx + 1] < 0 || pos[idx + 2] > 22) {
          pos[idx] = (Math.random() - 0.5) * 62 + this.playerX * 0.5;
          pos[idx + 1] = 20 + Math.random() * 10;
          pos[idx + 2] = Math.random() * 90 - 72;
        }
      }
      (this.snowPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  private updateCrashSparks(dt: number): void {
    let anyAlive = false;
    for (let i = 0; i < this.sparkData.length; i++) {
      const p = this.sparkData[i];
      if (p.life >= p.maxLife) {
        this.sparkPositions[i * 3 + 1] = -999;
        continue;
      }
      anyAlive = true;
      p.life += dt;
      p.vy -= 22 * dt;
      this.sparkPositions[i * 3] += p.vx * dt;
      this.sparkPositions[i * 3 + 1] = Math.max(0.05, this.sparkPositions[i * 3 + 1] + p.vy * dt);
      this.sparkPositions[i * 3 + 2] += p.vz * dt;
    }
    (this.sparkPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    if (!anyAlive) {
      this.sparksActive = false;
      this.sparkPoints.visible = false;
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.handleResize);
    this.resizeObserver?.disconnect();
    this.audio.dispose();
    this.roadTextures?.dispose();
    this.skyTextures.forEach((t) => t.dispose());
    this.envTextures.forEach((t) => t.dispose());
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
