import * as THREE from "three";
import { RacingAudio } from "./audio";
import {
  bakeSkyEnvironmentPMREM,
  buildPalmTree,
  createPalmTreeGeometryCache,
  createPalmTreeMaterials,
  createPostProcessingRig,
  createProceduralSkySystem,
  getWeatherSunDirection,
  PostProcessingRig,
  SkySystem,
} from "./atmosphere";
import {
  assignRandomTrafficColor,
  createPoliceDodgeFromCache,
  createRivalLamboFromCache,
  createTrafficCarInstance,
  createTruckInstance,
  disposeCachedPoliceTemplate,
  disposeCachedRivalTemplate,
  disposeSharedTrafficShadowTex,
  loadPlayerCarByConfig,
  loadTrafficTemplate,
  loadTruckTemplate,
  NormalizedPlayerCar,
  NormalizedTrafficCar,
  PoliceCarInstance,
  TrafficTemplate,
  TruckTemplate,
} from "./carLoader";
import {
  AUTO_GAS_KEY,
  BENCH_OFFSET_X,
  BENCH_PAIRS_PER_SIDE,
  BENCH_RECYCLE_BEHIND_Z,
  BENCH_SPACING_MAX,
  BENCH_SPACING_MIN,
  BEST_SCORE_KEY,
  BRAKE_DECEL_MPS2,
  CAR_PLATE_MOUNTS,
  COAST_DRAG_LINEAR,
  COAST_DRAG_MPS2,
  DEFAULT_PLATE_CONFIG,
  DEFAULT_PLAYER_CAR_ID,
  detectMobileMode,
  getPlayerCarConfig,
  LANE_CENTERS,
  loadGraphicsSettings,
  MAX_ACTIVE_TRUCKS,
  MIN_SPEED_MPS,
  NITRO_DRAIN_PER_SEC,
  NITRO_NEAR_MISS_BONUS,
  NITRO_REFILL_PER_SEC,
  PEDESTRIAN_LANE_INNER_X,
  PEDESTRIAN_LANE_OUTER_X,
  PEDESTRIAN_MIN_SPACING_Z,
  PEDESTRIAN_RECYCLE_BEHIND_Z,
  PEDESTRIAN_SPAWN_AHEAD_MAX_Z,
  PEDESTRIAN_SPAWN_AHEAD_MIN_Z,
  PEDESTRIAN_WALK_SPEED_MAX,
  PEDESTRIAN_WALK_SPEED_MIN,
  PEDESTRIANS_PER_SIDE,
  pickContrastingRivalPaint,
  PLAYER_CARS,
  PLAYER_MAX_X,
  PLAYER_RACE_START_LANE,
  POLICE_BEST_DIST_KEY,
  RACE_DISTANCE_M,
  RACE_TRAFFIC_CLEAR_AHEAD,
  RACE_WINS_KEY,
  RECYCLE_BEHIND_Z,
  RIVAL_RACE_START_LANE,
  ROAD_WIDTH,
  saveGraphicsSettings,
  SEGMENT_COUNT,
  SEGMENT_LENGTH,
  SELECTED_CAR_KEY,
  SIDEWALK_TOP_Y,
  SIDEWALK_WIDTH,
  SPEED_TO_KMH,
  THROTTLE_ACCEL_MPS2,
  TOTAL_ASPHALT_WIDTH,
  TRAFFIC_DESPAWN_Z,
  TRAFFIC_MAX_SPEED,
  TRAFFIC_MIN_SPEED,
  TRAFFIC_POOL_SIZE,
  TRAFFIC_SPAWN_MAX_Z,
  TRAFFIC_SPAWN_MIN_Z,
  TRUCK_SPAWN_CHANCE,
  TRUCK_SPEED_MULTIPLIER,
  WEATHER_CONFIGS,
} from "./constants";
import {
  createBenchTrashcanPair,
  createPedestrianInstance,
  createPoliceOfficerInstance,
  EnvironmentPropTemplates,
  loadEnvironmentPropTemplates,
  PedestrianInstance,
  PoliceOfficerInstance,
} from "./environmentPropsLoader";
import {
  BuildingFacadeSet,
  createBuildingFacades,
  createRoadTextures,
  createSidewalkTextures,
  createSkylineFacadeTexture,
  createSoftGlowTexture,
  RoadTextures,
  SidewalkTextures,
} from "./textures";
import {
  DEFAULT_TUNING,
  ENGINE_UPGRADES,
  getBodyColorPreset,
  loadTuning,
  saveTuning,
} from "./tuning";
import { loadPlateConfig, savePlateConfig } from "./licensePlate";
import {
  BlinkerMode,
  CarPlateConfig,
  CarTuningConfig,
  GameMode,
  GamePhase,
  GraphicsSettings,
  HudSnapshot,
  InputState,
  NearMissPopup,
  PlayerCarId,
  RaceOutcome,
  RivalMarkerScreenPos,
  TouchInputState,
  WeatherMode,
} from "./types";

interface RoadSegment {
  group: THREE.Group;
  z: number;
}

interface BenchPairActor {
  group: THREE.Group;
  side: -1 | 1;
  z: number;
}

interface PedestrianActor {
  instance: PedestrianInstance;
  side: -1 | 1;
  dirZ: -1 | 1;
  x: number;
  z: number;
  walkSpeed: number;
}

interface TrafficActor {
  car: NormalizedTrafficCar;
  active: boolean;
  laneIndex: number;
  targetLaneIndex: number;
  x: number;
  speed: number;
  speedBoost: number;
  z: number;
  nearMissTriggered: boolean;
  blinker: BlinkerMode;
  blinkerTimer: number;
  blinkerOffDelay: number;
  hazardTimeLeft: number;
  laneChangeDelay: number;
  laneChangeProgress: number;
  laneChangeDuration: number;
  laneChangeStartX: number;
  reactCooldown: number;
}

interface CrashParticle {
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface CrashSmokeParticle {
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface TireSprayParticle {
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface PalmTreeActor {
  group: THREE.Group;
  phase: number;
  baseYaw: number;
  isExtra: boolean;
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

  // Lighting, GTA 6 Atmosphere & Post-Processing
  private ambientLight!: THREE.AmbientLight;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private skySystem!: SkySystem;
  private postRig: PostProcessingRig | null = null;
  private fog!: THREE.FogExp2;
  private currentEnvRT: THREE.WebGLRenderTarget | null = null;
  private envWeatherKey: WeatherMode | null = null;
  private graphics: GraphicsSettings;
  private lightningCooldown = 6.0;
  private lightningIntensity = 0;

  // Shared World Materials & Textures
  private roadTextures!: RoadTextures;
  private sidewalkTextures!: SidewalkTextures;
  private roadMat!: THREE.MeshStandardMaterial;
  private roadFrostMat!: THREE.MeshBasicMaterial;
  private roadStudMat!: THREE.MeshStandardMaterial;
  private sidewalkSnowMats: THREE.MeshStandardMaterial[] = [];
  private roofSnowMats: THREE.MeshStandardMaterial[] = [];
  private buildingMats: THREE.MeshStandardMaterial[] = [];
  private streetLampBulbMat!: THREE.MeshBasicMaterial;
  private streetLampGlowMat!: THREE.SpriteMaterial;
  private streetLampLightMat!: THREE.MeshBasicMaterial;
  private facadeSets: BuildingFacadeSet[] = [];
  private palmGeos: ReturnType<typeof createPalmTreeGeometryCache> | null = null;
  private palmMats: ReturnType<typeof createPalmTreeMaterials> | null = null;
  private palmActors: PalmTreeActor[] = [];
  private skylineGroup: THREE.Group | null = null;
  private skylineMat: THREE.MeshStandardMaterial | null = null;
  private skylineTexSet: ReturnType<typeof createSkylineFacadeTexture> | null = null;

  // Pooled Environment
  private worldSegments: RoadSegment[] = [];
  private envPropTemplates: EnvironmentPropTemplates | null = null;
  private benchPairs: BenchPairActor[] = [];
  private pedestrians: PedestrianActor[] = [];

  // Weather Particles
  private rainLines!: THREE.LineSegments;
  private rainPositions!: Float32Array;
  private snowPoints!: THREE.Points;
  private snowPositions!: Float32Array;
  private snowDrift!: Float32Array;

  // Tire Spray / Dust / Snow Kick-Up Particle Pool
  private tireSprayPoints!: THREE.Points;
  private tireSprayMat!: THREE.PointsMaterial;
  private tireSprayPositions!: Float32Array;
  private tireSprayData: TireSprayParticle[] = [];
  private tireSprayCursor = 0;
  private tireSprayEmitAcc = 0;
  private tireSprayTex!: THREE.CanvasTexture;

  // Crash Sparks & Smoke Particle Systems (lightweight pools, zero floating box meshes)
  private sparkPoints!: THREE.Points;
  private sparkPositions!: Float32Array;
  private sparkData: CrashParticle[] = [];
  private sparkCursor = 0;
  private sparksActive = false;
  private smokePoints!: THREE.Points;
  private smokePositions!: Float32Array;
  private smokeData: CrashSmokeParticle[] = [];
  private smokeCursor = 0;
  private smokeActive = false;
  private smokeEmitAcc = 0;

  // Cars
  private playerCars = new Map<PlayerCarId, NormalizedPlayerCar>();
  private selectedCarId: PlayerCarId = DEFAULT_PLAYER_CAR_ID;
  private playerCar: NormalizedPlayerCar | null = null;
  private carSwitchTimer = 0;
  private readonly carSwitchDuration = 0.28;
  private carSwitchDir = 1;
  private trafficTemplate: TrafficTemplate | null = null;
  private truckTemplate: TruckTemplate | null = null;
  private trafficPool: TrafficActor[] = [];
  // Single reused flush amber glow light for the nearest actively blinking traffic car (zero floating meshes!)
  private blinkerBounceLight!: THREE.PointLight;
  // Single reused rear brake glow bounce light behind player bumper (zero floating meshes!)
  private brakeBounceLight!: THREE.PointLight;

  // Game State
  private phase: GamePhase = "menu";
  private mode: GameMode = "endless";
  private weather: WeatherMode = "sunny";
  private input: InputState = { left: false, right: false, up: false, down: false, nitro: false };
  private isMobile = false;
  private isPortrait = false;
  private autoGas = false;
  private hornAutoReleaseTimer: number | null = null;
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
  private isHornActive = false;
  private hornRetriggerTimer = 0;
  private combo = 1;
  private comboTimeLeft = 0;
  private readonly comboDuration = 4.2;
  private nearMissCount = 0;
  private popupCounter = 0;

  // Race Mode (1 vs 1) State & Track Props
  private raceWins = 0;
  private raceOutcome: RaceOutcome = "none";
  private countdownTimer = 0;
  private countdownLastBeat = 4;
  private goBannerTimer = 0;
  private raceTimeSec = 0;
  private raceTopSpeedKmh = 0;
  private raceFinalGapM = 0;
  private raceFinishTimer = 0;
  private rivalCar: NormalizedPlayerCar | null = null;
  private rivalDistanceM = 0;
  private rivalSpeed = 0;
  private rivalX = LANE_CENTERS[RIVAL_RACE_START_LANE];
  private rivalVelX = 0;
  private rivalTargetLane = RIVAL_RACE_START_LANE;
  private rivalBodyRoll = 0;
  private rivalYaw = 0;
  private rivalSteerAngle = 0;
  private rivalNitroTimer = 0;
  private rivalNitroCooldown = 7.0;
  private rivalBumpCooldown = 0;
  private rivalMarker: RivalMarkerScreenPos = { visible: false, x: 0, y: 0, distanceM: 0 };
  private startStripMesh: THREE.Mesh | null = null;
  private finishGroup: THREE.Group | null = null;
  private checkeredTex: THREE.CanvasTexture | null = null;
  private finishBannerTex: THREE.CanvasTexture | null = null;
  private racePropGeos: THREE.BufferGeometry[] = [];
  private racePropMats: THREE.Material[] = [];

  // Police Chase Mode ("POLITSIYADAN QOCHISH") State
  private policeBestDistanceM = 0;
  private policeCar: PoliceCarInstance | null = null;
  private policeOfficer: PoliceOfficerInstance | null = null;
  private policeRelZ = 14.5; // +Z behind player, -Z ahead
  private policeX = 1.8;
  private policeVelX = 0;
  private policeSpeed = 0;
  private policeTargetLane = 2;
  private policeBodyRoll = 0;
  private policeYaw = 0;
  private policeSteerAngle = 0;
  private policeBumpCooldown = 0;
  private bustedProgress = 0; // 0..100
  private policeTimeSec = 0;
  private policeWarningTimer = 3.5;
  private policeWarningVisibleTimer = 0;
  private policeWarningText: string | null = null;
  private policeWarningIndex = 0;
  private policeIsNewRecord = false;
  private bustedTimer = 0;
  private bustedOverlayReady = false;
  private bustedOfficerPhase: "hidden" | "walking" | "stopped" = "hidden";
  private bustedOfficerPos = new THREE.Vector3();

  // Camera & Feel
  private orbitAngle = 0.55;
  private cameraShake = 0;
  private crashTimer = 0;
  private crashRealTime = 0;
  private crashFlash = 0;
  private crashSide = 1; // -1 hit left, +1 hit right
  private hitActor: TrafficActor | null = null;
  private hitCrashVx = 0;
  private hitCrashFwdSpeed = 0;
  private hitCrashY = 0;
  private hitCrashVy = 0;
  private hitCrashYaw = 0;
  private hitCrashYawVel = 0;
  private hitCrashPitch = 0;
  private hitCrashRoll = 0;
  private hitCrashGuardrailCooldown = 0;
  private playerCrashVx = 0;
  private playerCrashYaw = 0;
  private playerCrashYawTarget = 0;
  private playerCrashPitch = 0;
  private playerCrashRoll = 0;
  private elapsedTime = 0;
  private currentFov = 58;
  private spawnCooldown = 0.4;

  // Car Tuning & Custom License Plate
  private tuning: CarTuningConfig = { ...DEFAULT_TUNING };
  private plateConfig: CarPlateConfig = { ...DEFAULT_PLATE_CONFIG };
  private tuningMode = false;
  private plateMode = false;
  private revVisualTimer = 0;

  // Loading
  private loadingProgress = 0;
  private modelsReady = false;
  private loadError: string | null = null;

  // Loop & FPS tracking
  private rafId = 0;
  private lastTime = 0;
  private hudEmitAcc = 0;
  private fpsFrames = 0;
  private fpsAcc = 0;
  private currentFps = 60;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;

  // Pre-allocated temp vectors
  private tmpVec = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    // Load best score, race wins, selected garage car, auto-gas preference & car tuning from localStorage
    try {
      const saved = window.localStorage.getItem(BEST_SCORE_KEY);
      if (saved) this.bestScore = Math.max(0, parseInt(saved, 10) || 0);
      const savedWins = window.localStorage.getItem(RACE_WINS_KEY);
      if (savedWins) this.raceWins = Math.max(0, parseInt(savedWins, 10) || 0);
      const savedPoliceBest = window.localStorage.getItem(POLICE_BEST_DIST_KEY);
      if (savedPoliceBest) this.policeBestDistanceM = Math.max(0, parseInt(savedPoliceBest, 10) || 0);
      const savedCar = window.localStorage.getItem(SELECTED_CAR_KEY);
      if (savedCar && PLAYER_CARS.some((c) => c.id === savedCar)) {
        this.selectedCarId = savedCar as PlayerCarId;
      }
      const savedAutoGas = window.localStorage.getItem(AUTO_GAS_KEY);
      if (savedAutoGas === "1") {
        this.autoGas = true;
      }
    } catch {
      // ignore storage errors in restricted iframes
    }
    this.isMobile = detectMobileMode();
    this.graphics = loadGraphicsSettings(this.isMobile);
    const initW = container.clientWidth || window.innerWidth;
    const initH = Math.max(1, container.clientHeight || window.innerHeight);
    this.isPortrait = initH > initW;
    this.tuning = loadTuning();
    this.plateConfig = loadPlateConfig();
    this.audio.setExhaustLevel(this.tuning.exhaustLevel);

    // High-FPS WebGL renderer configuration
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isMobile || this.graphics.preset !== "low",
      powerPreference: "high-performance",
      alpha: false,
    });
    const initDpr = this.getTargetPixelRatio();
    this.renderer.setPixelRatio(initDpr);
    this.renderer.setSize(initW, initH);
    this.renderer.shadowMap.enabled = this.graphics.shadows && this.graphics.preset !== "low";
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // Scene & Camera
    this.scene = new THREE.Scene();
    const sunnyCfg = WEATHER_CONFIGS.sunny;
    this.fog = new THREE.FogExp2(sunnyCfg.fogColor, sunnyCfg.fogDensity);
    this.scene.fog = this.fog;

    const aspect = initW / initH;
    this.currentFov = this.computeBasePlayingFov(aspect);
    this.camera = new THREE.PerspectiveCamera(this.currentFov, aspect, 0.2, 540);
    this.camera.position.set(5.6, 2.7, 7.6);

    // Build scene components immediately so the live 3D highway shows before models finish loading
    this.initLightingAndSky();
    this.initWorldSegments();
    this.initDistantSkyline();
    this.initWeatherParticles();
    this.initTireSprayParticles();
    this.initCrashSparks();
    this.initRaceTrackProps();
    this.blinkerBounceLight = new THREE.PointLight(0xff8c00, 0, 9.5, 2.0);
    this.scene.add(this.blinkerBounceLight);
    this.brakeBounceLight = new THREE.PointLight(0xff1a26, 0, 8.5, 1.8);
    this.scene.add(this.brakeBounceLight);

    // Initialize EffectComposer post-processing pipeline
    this.postRig = createPostProcessingRig(this.renderer, this.scene, this.camera, initW, initH);
    this.postRig.resize(initW, initH, initDpr);

    this.applyWeather(this.weather);
    this.applyGraphicsSettings(this.graphics, false);

    // Handle responsive resize, orientation change, visualViewport & tab visibility (desktop, mobile, iframe)
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("orientationchange", this.handleResize);
    window.visualViewport?.addEventListener("resize", this.handleResize);
    document.addEventListener("visibilitychange", this.handleVisibilityChange);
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
      const loadingManager = new THREE.LoadingManager();
      let managerPct = 0;
      const carProgress: Record<PlayerCarId, number> = {
        lambo: 0,
        car2: 0,
        car3: 0,
      };
      const propProgress: Record<"bench" | "trashcan" | "pedestrian", number> = {
        bench: 0,
        trashcan: 0,
        pedestrian: 0,
      };
      let trafficPct = 0;
      let truckPct = 0;
      let stagePct = 0.08; // Initial engine/sky/world geometry ready

      const updatePct = () => {
        // Combine real GLB byte downloads for all 3 player cars + traffic + semi-truck + bench/trashcan/pedestrian,
        // THREE.LoadingManager ratio, and post-load stage
        const downloadPct =
          carProgress.lambo * 0.19 +
          carProgress.car2 * 0.08 +
          carProgress.car3 * 0.13 +
          trafficPct * 0.16 +
          truckPct * 0.06 +
          propProgress.bench * 0.05 +
          propProgress.trashcan * 0.06 +
          propProgress.pedestrian * 0.27;
        const blended = Math.max(stagePct, Math.min(0.95, 0.08 + downloadPct * 0.72 + managerPct * 0.12));
        this.loadingProgress = Math.max(this.loadingProgress, blended);
        this.emitHud();
      };

      loadingManager.onProgress = (_url, itemsLoaded, itemsTotal) => {
        if (itemsTotal > 0) {
          managerPct = Math.min(1, itemsLoaded / itemsTotal);
          updatePct();
        }
      };

      loadingManager.onError = (url) => {
        console.warn(`[RacingGoo] LoadingManager failed to load resource: ${url}`);
      };

      updatePct();

      // Preload ALL 3 player cars + traffic GTR + semi-truck + roadside props & pedestrian concurrently
      // so < / > switching and LoadingSplash 0%–100% progress stay 100% real and smooth!
      const [loadedCars, trafficTemplate, truckTemplate, envProps] = await Promise.all([
        Promise.all(
          PLAYER_CARS.map((cfg) =>
            loadPlayerCarByConfig(
              cfg,
              (p) => {
                carProgress[cfg.id] = p;
                updatePct();
              },
              loadingManager
            )
          )
        ),
        loadTrafficTemplate((p) => {
          trafficPct = p;
          updatePct();
        }, loadingManager),
        loadTruckTemplate((p) => {
          truckPct = p;
          updatePct();
        }, loadingManager),
        loadEnvironmentPropTemplates(loadingManager, (key, r) => {
          propProgress[key] = r;
          updatePct();
        }),
      ]);

      if (this.disposed) {
        loadedCars.forEach((c) => c.dispose());
        trafficTemplate.dispose();
        truckTemplate.dispose();
        envProps.dispose();
        return;
      }

      this.envPropTemplates = envProps;
      this.initRoadsideBenchesAndTrashcans(envProps);
      this.initPedestrians(envProps);

      stagePct = 0.86;
      this.loadingProgress = Math.max(this.loadingProgress, stagePct);
      this.emitHud();

      this.playerCars.clear();
      for (const car of loadedCars) {
        car.root.position.set(this.playerX, 0, 0);
        car.applyBodyColor(this.tuning.bodyColor);
        car.applyWheelColor(this.tuning.wheelColor);
        car.applyPlate(this.plateConfig);
        car.root.visible = car.id === this.selectedCarId;
        this.scene.add(car.root);
        this.playerCars.set(car.id, car);
      }

      this.playerCar =
        this.playerCars.get(this.selectedCarId) ?? loadedCars[0] ?? null;
      if (this.playerCar) {
        this.selectedCarId = this.playerCar.id;
        this.playerCar.root.visible = true;
      }

      this.trafficTemplate = trafficTemplate;
      this.truckTemplate = truckTemplate;
      // Pre-allocate full traffic object pool (zero runtime cloning or GC spikes!)
      for (let i = 0; i < TRAFFIC_POOL_SIZE; i++) {
        const car = createTrafficCarInstance(trafficTemplate);
        car.root.visible = false;
        this.scene.add(car.root);
        this.trafficPool.push({
          car,
          active: false,
          laneIndex: 0,
          targetLaneIndex: 0,
          x: LANE_CENTERS[0],
          speed: 20,
          speedBoost: 0,
          z: 999,
          nearMissTriggered: false,
          blinker: "none",
          blinkerTimer: 0,
          blinkerOffDelay: 0,
          hazardTimeLeft: 0,
          laneChangeDelay: 0,
          laneChangeProgress: 0,
          laneChangeDuration: 1.0,
          laneChangeStartX: LANE_CENTERS[0],
          reactCooldown: 0,
        });
      }
      // Pre-allocate sparse AI semi-truck ("Fura") pool (strictly capped by MAX_ACTIVE_TRUCKS)
      for (let i = 0; i < MAX_ACTIVE_TRUCKS; i++) {
        const truck = createTruckInstance(truckTemplate);
        truck.root.visible = false;
        this.scene.add(truck.root);
        this.trafficPool.push({
          car: truck,
          active: false,
          laneIndex: 3,
          targetLaneIndex: 3,
          x: LANE_CENTERS[3],
          speed: 18,
          speedBoost: 0,
          z: 999,
          nearMissTriggered: false,
          blinker: "none",
          blinkerTimer: 0,
          blinkerOffDelay: 0,
          hazardTimeLeft: 0,
          laneChangeDelay: 0,
          laneChangeProgress: 0,
          laneChangeDuration: 1.8,
          laneChangeStartX: LANE_CENTERS[3],
          reactCooldown: 0,
        });
      }

      // Seed a few stylish background traffic cars right away on the Start Screen
      this.seedInitialTraffic();
      this.applyWeather(this.weather);

      stagePct = 0.94;
      this.loadingProgress = Math.max(this.loadingProgress, stagePct);
      this.emitHud();

      // Pre-compile WebGL shaders and settle GPU pipeline before revealing Start Screen
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // non-fatal on older mobile GPUs
      }

      this.modelsReady = true;
      this.loadingProgress = 1;
      this.emitHud();
    } catch (err) {
      if (this.disposed) return;
      this.loadError = err instanceof Error ? err.message : "Failed to load 3D car models.";
      this.emitHud();
    }
  }

  private initLightingAndSky(): void {
    this.ambientLight = new THREE.AmbientLight(0xa67f9e, 0.44);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xffb388, 0x3b2c40, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffc670, 2.85);
    this.sunLight.position.set(56, 30, -145);
    this.sunLight.castShadow = this.graphics.shadows && this.graphics.preset !== "low";
    const shadowSize = this.graphics.preset === "high" ? 2048 : 1024;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 280;
    const d = 52;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Procedural GTA 6 atmospheric sky dome + volumetric-style clouds + God rays
    this.skySystem = createProceduralSkySystem();
    this.scene.add(this.skySystem.mesh);
    this.scene.add(this.skySystem.sunShaftGroup);

    // Bake initial live PMREM cubemap directly from the procedural sky dome
    this.rebakeEnvironment(this.weather);
  }

  private rebakeEnvironment(mode: WeatherMode): void {
    if (this.envWeatherKey === mode && this.currentEnvRT) return;
    const oldRT = this.currentEnvRT;
    try {
      const nextRT = bakeSkyEnvironmentPMREM(this.renderer, mode);
      this.currentEnvRT = nextRT;
      this.envWeatherKey = mode;
      this.scene.environment = nextRT.texture;
      if (oldRT) oldRT.dispose();
    } catch {
      // keep existing env map on constrained mobile GPUs
    }
  }

  private initWorldSegments(): void {
    const maxAniso = Math.min(this.isMobile ? 4 : 8, this.renderer.capabilities.getMaxAnisotropy());
    this.roadTextures = createRoadTextures(maxAniso);
    this.sidewalkTextures = createSidewalkTextures(maxAniso);
    this.facadeSets = createBuildingFacades(maxAniso);

    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.roadTextures.map,
      roughnessMap: this.roadTextures.roughnessMap,
      bumpMap: this.roadTextures.bumpMap,
      bumpScale: 0.032,
      roughness: 0.56,
      metalness: 0.16,
      envMapIntensity: 1.05,
    });

    // Subtle snowy frost/slush overlay along road shoulders and lane edges
    this.roadFrostMat = new THREE.MeshBasicMaterial({
      map: this.roadTextures.frostMap,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    // Reflective cat's-eye road studs mounted flush on lane dividers (zero floating lights!)
    this.roadStudMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0xffd28a,
      emissiveIntensity: 1.6,
      roughness: 0.2,
      metalness: 0.65,
    });

    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: this.sidewalkTextures.map,
      bumpMap: this.sidewalkTextures.bumpMap,
      bumpScale: 0.024,
      roughnessMap: this.sidewalkTextures.roughnessMap,
      roughness: 0.88,
      metalness: 0.04,
    });

    // Initialize shared palm tree geometry/material cache
    this.palmGeos = createPalmTreeGeometryCache();
    this.palmMats = createPalmTreeMaterials();
    this.palmActors = [];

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

    const studGeo = new THREE.BoxGeometry(0.14, 0.036, 0.24);
    const roadFrostGeo = new THREE.PlaneGeometry(TOTAL_ASPHALT_WIDTH, SEGMENT_LENGTH);
    roadFrostGeo.rotateX(-Math.PI / 2);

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

      // Subtle snowy shoulder frost overlay (visible in Snowy mode)
      const roadFrost = new THREE.Mesh(roadFrostGeo, this.roadFrostMat);
      roadFrost.position.y = 0.014;
      group.add(roadFrost);

      // Reflective cat's-eye road studs mounted flush on lane dividers
      for (const dividerX of [-3.6, 0, 3.6]) {
        for (let sz = -SEGMENT_LENGTH / 2 + 6.25; sz < SEGMENT_LENGTH / 2; sz += 12.5) {
          const stud = new THREE.Mesh(studGeo, this.roadStudMat);
          stud.position.set(dividerX, 0.018, sz);
          group.add(stud);
        }
      }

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

        // Pooled coastal Vice City palm trees positioned safely BEHIND pedestrian lanes
        // (sidewalk ends at ±15.77, building fronts start >= ±17.57, so ±16.55 never clips pedestrians or buildings!)
        if (this.palmGeos && this.palmMats) {
          const palmSlots = [-18, 8];
          for (let pi = 0; pi < palmSlots.length; pi++) {
            const isExtra = pi === 1 && i % 2 === 1;
            const lean = (side === -1 ? -Math.PI * 0.14 : Math.PI * 0.86) + (rand() - 0.5) * 0.45;
            const palm = buildPalmTree(this.palmGeos, this.palmMats, lean);
            const palmX = side * (16.5 + rand() * 0.35);
            const palmZ = palmSlots[pi] + (rand() - 0.5) * 5;
            const s = 0.86 + rand() * 0.34;
            palm.scale.set(s, s, s);
            palm.position.set(palmX, 0, palmZ);
            group.add(palm);
            this.palmActors.push({
              group: palm,
              phase: rand() * Math.PI * 2,
              baseYaw: lean,
              isExtra,
            });
          }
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

  private initDistantSkyline(): void {
    this.skylineTexSet = createSkylineFacadeTexture();
    this.skylineMat = new THREE.MeshStandardMaterial({
      map: this.skylineTexSet.map,
      emissiveMap: this.skylineTexSet.emissiveMap,
      emissive: new THREE.Color(0xffd6a0),
      emissiveIntensity: 0.72,
      roughness: 0.35,
      metalness: 0.65,
      envMapIntensity: 1.4,
    });

    const group = new THREE.Group();
    let seed = 7109;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Vice City-style distant skyscraper horizon arc (follows camera Z with gentle parallax)
    const count = 34;
    for (let i = 0; i < count; i++) {
      const frac = i / (count - 1);
      // Fan from left flank (-145 deg) across far horizon (-Z) to right flank (+145 deg)
      const angle = (frac - 0.5) * Math.PI * 1.15;
      const dist = 335 + rand() * 55;
      const x = Math.sin(angle) * dist;
      const z = -Math.cos(angle) * dist;

      // Keep center directly behind the low golden sun slightly lower so sun shafts shine dramatically!
      const nearSun = Math.abs(Math.sin(angle) - 0.28) < 0.16;
      const w = 18 + rand() * 24;
      const d = 18 + rand() * 20;
      const h = nearSun ? 42 + rand() * 42 : 68 + rand() * 110;

      const geo = new THREE.BoxGeometry(w, h, d);
      const tower = new THREE.Mesh(geo, this.skylineMat);
      tower.position.set(x, h * 0.5 - 6, z);
      group.add(tower);

      // Subtle stepped crown on tallest towers
      if (h > 105) {
        const crownGeo = new THREE.BoxGeometry(w * 0.58, 18 + rand() * 14, d * 0.58);
        const crown = new THREE.Mesh(crownGeo, this.skylineMat);
        crown.position.set(x, h + 3, z);
        group.add(crown);
      }
    }

    this.skylineGroup = group;
    this.scene.add(group);
  }

  private initRaceTrackProps(): void {
    // 1. Crisp checkered asphalt texture (2 rows x 16 cols)
    const ckCanvas = document.createElement("canvas");
    ckCanvas.width = 1024;
    ckCanvas.height = 128;
    const ckCtx = ckCanvas.getContext("2d");
    if (ckCtx) {
      const cols = 16;
      const rows = 2;
      const cw = ckCanvas.width / cols;
      const ch = ckCanvas.height / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ckCtx.fillStyle = (r + c) % 2 === 0 ? "#f8fafc" : "#0f172a";
          ckCtx.fillRect(c * cw, r * ch, cw, ch);
        }
      }
      // Subtle gold border lines along leading & trailing edges
      ckCtx.fillStyle = "#f59e0b";
      ckCtx.fillRect(0, 0, ckCanvas.width, 6);
      ckCtx.fillRect(0, ckCanvas.height - 6, ckCanvas.width, 6);
    }
    this.checkeredTex = new THREE.CanvasTexture(ckCanvas);
    this.checkeredTex.colorSpace = THREE.SRGBColorSpace;
    this.checkeredTex.anisotropy = 4;

    const stripGeo = new THREE.PlaneGeometry(ROAD_WIDTH + 0.35, 2.2);
    stripGeo.rotateX(-Math.PI / 2);
    const stripMat = new THREE.MeshBasicMaterial({
      map: this.checkeredTex,
      transparent: true,
      opacity: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.racePropGeos.push(stripGeo);
    this.racePropMats.push(stripMat);

    this.startStripMesh = new THREE.Mesh(stripGeo, stripMat);
    this.startStripMesh.position.set(0, 0.022, 0);
    this.startStripMesh.visible = false;
    this.scene.add(this.startStripMesh);

    // 2. Grounded Overhead FINISH Gantry Arch (pillars outside road shoulders!)
    const finishGroup = new THREE.Group();
    finishGroup.name = "FinishGantryArch";
    const pillarX = TOTAL_ASPHALT_WIDTH / 2 + 1.2;
    const pillarH = 9.0;
    const spanW = pillarX * 2 + 1.1;

    const pillarGeo = new THREE.BoxGeometry(0.92, pillarH, 0.92);
    const baseGeo = new THREE.BoxGeometry(1.5, 0.55, 1.5);
    const beamGeo = new THREE.BoxGeometry(spanW, 0.42, 0.88);
    const bannerBoxGeo = new THREE.BoxGeometry(spanW - 1.2, 1.95, 0.46);
    const bannerFaceGeo = new THREE.PlaneGeometry(spanW - 1.4, 1.78);
    const accentStripGeo = new THREE.BoxGeometry(spanW - 0.8, 0.14, 0.56);

    const metalDarkMat = new THREE.MeshStandardMaterial({
      color: 0x181c24,
      metalness: 0.82,
      roughness: 0.32,
      envMapIntensity: 1.3,
    });
    const baseConcreteMat = new THREE.MeshStandardMaterial({
      color: 0x3f4756,
      roughness: 0.82,
      metalness: 0.15,
    });
    const accentGoldMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
    });

    // Crisp FINISH overhead canvas banner texture
    const bnCanvas = document.createElement("canvas");
    bnCanvas.width = 1024;
    bnCanvas.height = 256;
    const bCtx = bnCanvas.getContext("2d");
    if (bCtx) {
      const grad = bCtx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, "#0b1120");
      grad.addColorStop(0.5, "#111827");
      grad.addColorStop(1, "#090d16");
      bCtx.fillStyle = grad;
      bCtx.fillRect(0, 0, 1024, 256);

      // Left & right checkered wing stripes
      const sq = 32;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 4; c++) {
          bCtx.fillStyle = (r + c) % 2 === 0 ? "#f8fafc" : "#0f172a";
          bCtx.fillRect(c * sq, r * sq, sq, sq);
          bCtx.fillRect(1024 - (c + 1) * sq, r * sq, sq, sq);
        }
      }

      // Gold & cyan accent trim bars
      bCtx.fillStyle = "#facc15";
      bCtx.fillRect(128, 0, 768, 12);
      bCtx.fillRect(128, 244, 768, 12);

      // Bold FINISH typography
      bCtx.textAlign = "center";
      bCtx.textBaseline = "middle";
      bCtx.font = 'italic 900 144px "Inter", "Segoe UI", Arial, sans-serif';
      bCtx.fillStyle = "rgba(250, 204, 21, 0.25)";
      bCtx.fillText("FINISH", 516, 134);
      bCtx.fillStyle = "#ffffff";
      bCtx.fillText("FINISH", 512, 128);
    }
    this.finishBannerTex = new THREE.CanvasTexture(bnCanvas);
    this.finishBannerTex.colorSpace = THREE.SRGBColorSpace;
    this.finishBannerTex.anisotropy = 4;

    const bannerMat = new THREE.MeshBasicMaterial({
      map: this.finishBannerTex,
    });

    this.racePropGeos.push(pillarGeo, baseGeo, beamGeo, bannerBoxGeo, bannerFaceGeo, accentStripGeo);
    this.racePropMats.push(metalDarkMat, baseConcreteMat, accentGoldMat, bannerMat);

    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(pillarGeo, metalDarkMat);
      pillar.position.set(side * pillarX, pillarH * 0.5, 0);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      finishGroup.add(pillar);

      const base = new THREE.Mesh(baseGeo, baseConcreteMat);
      base.position.set(side * pillarX, 0.275, 0);
      finishGroup.add(base);

      // Subtle vertical gold trim strips mounted flush on pillars
      const vStripGeo = new THREE.BoxGeometry(0.14, pillarH - 1.2, 0.96);
      this.racePropGeos.push(vStripGeo);
      const vStrip = new THREE.Mesh(vStripGeo, accentGoldMat);
      vStrip.position.set(side * (pillarX - side * 0.42), pillarH * 0.5, 0);
      finishGroup.add(vStrip);
    }

    const topBeam = new THREE.Mesh(beamGeo, metalDarkMat);
    topBeam.position.set(0, 8.85, 0);
    finishGroup.add(topBeam);

    const lowBeam = new THREE.Mesh(beamGeo, metalDarkMat);
    lowBeam.position.set(0, 6.75, 0);
    finishGroup.add(lowBeam);

    const bannerBox = new THREE.Mesh(bannerBoxGeo, metalDarkMat);
    bannerBox.position.set(0, 7.8, 0);
    finishGroup.add(bannerBox);

    const frontFace = new THREE.Mesh(bannerFaceGeo, bannerMat);
    frontFace.position.set(0, 7.8, 0.24);
    finishGroup.add(frontFace);

    const backFace = new THREE.Mesh(bannerFaceGeo, bannerMat);
    backFace.position.set(0, 7.8, -0.24);
    backFace.rotation.y = Math.PI;
    finishGroup.add(backFace);

    const topAccent = new THREE.Mesh(accentStripGeo, accentGoldMat);
    topAccent.position.set(0, 8.8, 0);
    finishGroup.add(topAccent);

    const bottomAccent = new THREE.Mesh(accentStripGeo, accentGoldMat);
    bottomAccent.position.set(0, 6.8, 0);
    finishGroup.add(bottomAccent);

    // Checkered asphalt paint strip directly beneath the gantry arch
    const finishStrip = new THREE.Mesh(stripGeo, stripMat);
    finishStrip.position.set(0, 0.022, 0);
    finishGroup.add(finishStrip);

    finishGroup.visible = false;
    this.finishGroup = finishGroup;
    this.scene.add(finishGroup);
  }

  private hideRaceVisuals(): void {
    if (this.startStripMesh) this.startStripMesh.visible = false;
    if (this.finishGroup) this.finishGroup.visible = false;
    if (this.rivalCar) {
      this.rivalCar.root.visible = false;
      this.rivalCar.nitroFlames.visible = false;
    }
    this.rivalMarker = { visible: false, x: 0, y: 0, distanceM: 0 };
    this.countdownTimer = 0;
    this.goBannerTimer = 0;
  }

  private getEffectivePlayerPaintHex(): number {
    const preset = getBodyColorPreset(this.tuning.bodyColor);
    if (preset.isOriginal) {
      const swatch = getPlayerCarConfig(this.selectedCarId).originalBodySwatch;
      return parseInt(swatch.replace("#", ""), 16) || 0xfacc15;
    }
    return preset.hex;
  }

  private seedRaceTraffic(): void {
    this.clearAllTraffic();
    // Place initial traffic strictly >= RACE_TRAFFIC_CLEAR_AHEAD (115m) ahead of the start line!
    const initial = [
      { lane: 0, z: -Math.max(122, RACE_TRAFFIC_CLEAR_AHEAD + 10), speed: 22 },
      { lane: 3, z: -152, speed: 20 },
      { lane: 1, z: -190, speed: 25 },
      { lane: 2, z: -228, speed: 23 },
      { lane: 0, z: -272, speed: 24 },
      { lane: 3, z: -315, speed: 21 },
    ];
    for (const s of initial) {
      const actor = this.trafficPool.find((t) => !t.active && t.car.kind === "car");
      if (!actor) break;
      this.resetTrafficActorState(actor, s.lane, s.z, s.speed);
    }
  }

  private initTireSprayParticles(): void {
    const count = this.isMobile ? 70 : 120;
    this.tireSprayPositions = new Float32Array(count * 3);
    this.tireSprayData = [];
    for (let i = 0; i < count; i++) {
      this.tireSprayData.push({ vx: 0, vy: 0, vz: 0, life: 1, maxLife: 1 });
      this.tireSprayPositions[i * 3 + 1] = -999;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.tireSprayPositions, 3));
    this.tireSprayTex = createSoftGlowTexture(
      "rgba(245,245,250,0.68)",
      "rgba(205,212,222,0.16)"
    );
    this.tireSprayMat = new THREE.PointsMaterial({
      map: this.tireSprayTex,
      color: 0xdcc4aa,
      size: 1.05,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.tireSprayPoints = new THREE.Points(geo, this.tireSprayMat);
    this.tireSprayPoints.frustumCulled = false;
    this.scene.add(this.tireSprayPoints);
  }

  private emitTireSpray(x: number, y: number, z: number, vx: number, vy: number, vz: number, maxLife: number): void {
    const idx = this.tireSprayCursor % this.tireSprayData.length;
    this.tireSprayCursor = (this.tireSprayCursor + 1) % this.tireSprayData.length;
    const p = this.tireSprayData[idx];
    p.life = 0;
    p.maxLife = maxLife;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    this.tireSprayPositions[idx * 3] = x;
    this.tireSprayPositions[idx * 3 + 1] = y;
    this.tireSprayPositions[idx * 3 + 2] = z;
  }

  private updateTireSpray(dt: number): void {
    const enabled = this.graphics.tireEffects && this.graphics.preset !== "low";
    this.tireSprayPoints.visible = enabled;
    if (!enabled) return;

    const turning = Math.abs(this.playerVelX);
    const shouldEmit =
      this.speed > 4 &&
      ((this.phase === "playing" &&
        (this.weather === "rainy" || this.weather === "snowy" || this.speed > 26 || turning > 2.2)) ||
        (this.phase === "menu" && (this.weather === "rainy" || this.weather === "snowy")));

    if (shouldEmit && this.playerCar) {
      const rate =
        this.weather === "rainy" ? 0.024 : this.weather === "snowy" ? 0.028 : 0.048;
      this.tireSprayEmitAcc += dt;
      if (this.tireSprayEmitAcc >= rate) {
        this.tireSprayEmitAcc = 0;
        const speedFactor = Math.min(1.5, this.speed / 45);
        for (const side of [-0.78, 0.78]) {
          const rx = this.playerX + side + (Math.random() - 0.5) * 0.16;
          this.emitTireSpray(
            rx,
            0.14 + Math.random() * 0.1,
            1.75 + Math.random() * 0.25,
            side * (0.45 + Math.random() * 0.65) - this.playerVelX * 0.12,
            0.45 + Math.random() * 0.9 * speedFactor,
            this.speed * 0.22 + 3.0,
            this.weather === "rainy" ? 0.48 : 0.42
          );
        }
      }
    }

    for (let i = 0; i < this.tireSprayData.length; i++) {
      const p = this.tireSprayData[i];
      if (p.life >= p.maxLife) {
        this.tireSprayPositions[i * 3 + 1] = -999;
        continue;
      }
      p.life += dt;
      p.vy -= 1.2 * dt;
      this.tireSprayPositions[i * 3] += p.vx * dt;
      this.tireSprayPositions[i * 3 + 1] = Math.max(0.06, this.tireSprayPositions[i * 3 + 1] + p.vy * dt);
      this.tireSprayPositions[i * 3 + 2] += p.vz * dt;
    }
    (this.tireSprayPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private initWeatherParticles(): void {
    // 1. Rain streaks particle system (fast 3D LineSegments; lighter count on mobile)
    const rainCount = this.isMobile ? 520 : 950;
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

    // 2. Gently falling 3D snow particles (lighter count on mobile)
    const snowCount = this.isMobile ? 500 : 900;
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
    // 1. Bright glowing orange/yellow spark pool
    const sparkCount = 120;
    this.sparkPositions = new Float32Array(sparkCount * 3);
    for (let i = 0; i < sparkCount; i++) {
      this.sparkData.push({ vx: 0, vy: 0, vz: 0, life: 1, maxLife: 1 });
      this.sparkPositions[i * 3 + 1] = -999;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.sparkPositions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffbb33,
      size: 0.4,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkPoints = new THREE.Points(geo, mat);
    this.sparkPoints.frustumCulled = false;
    this.sparkPoints.visible = false;
    this.scene.add(this.sparkPoints);

    // 2. Soft rising white/grey smoke puffs for impact, hood, and tire skids
    const smokeCount = 72;
    this.smokePositions = new Float32Array(smokeCount * 3);
    for (let i = 0; i < smokeCount; i++) {
      this.smokeData.push({ vx: 0, vy: 0, vz: 0, life: 1, maxLife: 1 });
      this.smokePositions[i * 3 + 1] = -999;
    }
    const smokeGeo = new THREE.BufferGeometry();
    smokeGeo.setAttribute("position", new THREE.BufferAttribute(this.smokePositions, 3));
    const smokeTex = createSoftGlowTexture("rgba(235,238,242,0.72)", "rgba(180,188,198,0.22)");
    const smokeMat = new THREE.PointsMaterial({
      map: smokeTex,
      size: 1.9,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.smokePoints = new THREE.Points(smokeGeo, smokeMat);
    this.smokePoints.frustumCulled = false;
    this.smokePoints.visible = false;
    this.scene.add(this.smokePoints);
  }

  private triggerSparkBurst(x: number, y: number, z: number, count: number, spread = 18): void {
    this.sparksActive = true;
    this.sparkPoints.visible = true;
    const total = this.sparkData.length;
    for (let i = 0; i < count; i++) {
      const idx = this.sparkCursor % total;
      this.sparkCursor = (this.sparkCursor + 1) % total;
      const p = this.sparkData[idx];
      p.life = 0;
      p.maxLife = 0.42 + Math.random() * 0.6;
      p.vx = (Math.random() - 0.5) * spread;
      p.vy = 2.8 + Math.random() * 11.5;
      p.vz = (Math.random() - 0.5) * spread - 5;
      this.sparkPositions[idx * 3] = x + (Math.random() - 0.5) * 0.8;
      this.sparkPositions[idx * 3 + 1] = y + Math.random() * 0.45;
      this.sparkPositions[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.8;
    }
    (this.sparkPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private emitSmokePuff(x: number, y: number, z: number, vx: number, vy: number, vz: number, maxLife = 0.95): void {
    this.smokeActive = true;
    this.smokePoints.visible = true;
    const idx = this.smokeCursor % this.smokeData.length;
    this.smokeCursor = (this.smokeCursor + 1) % this.smokeData.length;
    const p = this.smokeData[idx];
    p.life = 0;
    p.maxLife = maxLife;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    this.smokePositions[idx * 3] = x;
    this.smokePositions[idx * 3 + 1] = y;
    this.smokePositions[idx * 3 + 2] = z;
    (this.smokePoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private resetCrashParticles(): void {
    this.sparksActive = false;
    this.sparkPoints.visible = false;
    for (let i = 0; i < this.sparkData.length; i++) {
      this.sparkData[i].life = this.sparkData[i].maxLife;
      this.sparkPositions[i * 3 + 1] = -999;
    }
    this.smokeActive = false;
    this.smokePoints.visible = false;
    for (let i = 0; i < this.smokeData.length; i++) {
      this.smokeData[i].life = this.smokeData[i].maxLife;
      this.smokePositions[i * 3 + 1] = -999;
    }
    this.smokeEmitAcc = 0;
    this.crashFlash = 0;
    this.hitActor = null;
  }

  private resetBlinkerSide(
    mat: THREE.MeshStandardMaterial | null,
    car: NormalizedTrafficCar,
    active: boolean
  ): void {
    if (!mat) return;
    if (active) {
      mat.color.setHex(car.activeBlinkerColor);
      mat.emissive.setHex(car.activeBlinkerEmissive);
      mat.emissiveIntensity = car.kind === "truck" ? 4.4 : 3.8;
    } else {
      mat.color.setHex(car.restBlinkerColor);
      mat.emissive.setHex(car.restBlinkerEmissive);
      mat.emissiveIntensity = car.restBlinkerEmissiveIntensity;
    }
  }

  private resetTrafficActorState(actor: TrafficActor, lane: number, z: number, speed: number): void {
    actor.active = true;
    actor.laneIndex = lane;
    actor.targetLaneIndex = lane;
    actor.x = LANE_CENTERS[lane];
    actor.z = z;
    actor.speed = speed;
    actor.speedBoost = 0;
    actor.nearMissTriggered = false;
    actor.blinker = "none";
    actor.blinkerTimer = 0;
    actor.blinkerOffDelay = 0;
    actor.hazardTimeLeft = 0;
    actor.laneChangeDelay = 0;
    actor.laneChangeProgress = 0;
    actor.laneChangeDuration = actor.car.kind === "truck" ? 1.8 : 1.0;
    actor.laneChangeStartX = LANE_CENTERS[lane];
    actor.reactCooldown = 0;
    actor.car.root.position.set(actor.x, 0, z);
    actor.car.root.rotation.set(0, 0, 0);
    this.resetBlinkerSide(actor.car.blinkerLeftMat, actor.car, false);
    this.resetBlinkerSide(actor.car.blinkerRightMat, actor.car, false);
    assignRandomTrafficColor(actor.car);
    actor.car.root.visible = true;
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
      const actor = this.trafficPool.find((t) => !t.active && t.car.kind === "car");
      if (!actor) break;
      this.resetTrafficActorState(actor, s.lane, s.z, s.speed);
    }
  }

  private clearAllTraffic(): void {
    for (const t of this.trafficPool) {
      t.active = false;
      t.nearMissTriggered = false;
      t.blinker = "none";
      t.hazardTimeLeft = 0;
      t.blinkerOffDelay = 0;
      t.laneChangeDelay = 0;
      t.laneChangeProgress = 0;
      t.reactCooldown = 0;
      t.speedBoost = 0;
      t.car.root.rotation.set(0, 0, 0);
      this.resetBlinkerSide(t.car.blinkerLeftMat, t.car, false);
      this.resetBlinkerSide(t.car.blinkerRightMat, t.car, false);
      t.car.root.visible = false;
    }
    this.blinkerBounceLight.intensity = 0;
  }

  private spawnTrafficCar(): void {
    let activeTrucks = 0;
    for (const t of this.trafficPool) {
      if (t.active && t.car.kind === "truck") activeTrucks += 1;
    }

    const tryTruck =
      activeTrucks < MAX_ACTIVE_TRUCKS && Math.random() < TRUCK_SPAWN_CHANCE;
    let actor = tryTruck
      ? this.trafficPool.find((t) => !t.active && t.car.kind === "truck")
      : undefined;
    if (!actor) {
      actor = this.trafficPool.find((t) => !t.active && t.car.kind === "car");
    }
    if (!actor) return;

    const isTruck = actor.car.kind === "truck";
    const clampedZ = TRAFFIC_SPAWN_MIN_Z + Math.random() * (TRAFFIC_SPAWN_MAX_Z - TRAFFIC_SPAWN_MIN_Z);

    // Prefer slower/outer rightmost lanes for semi-trucks; randomize freely for regular cars
    let candidateLanes: number[];
    if (isTruck) {
      candidateLanes = Math.random() < 0.72 ? [3, 2, 1, 0] : [2, 3, 0, 1];
    } else {
      candidateLanes = [0, 1, 2, 3];
      for (let i = candidateLanes.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [candidateLanes[i], candidateLanes[j]] = [candidateLanes[j], candidateLanes[i]];
      }
    }

    let chosenLane = -1;
    for (const lane of candidateLanes) {
      // Extra longitudinal clearance using actual per-vehicle halfLengths so nothing clips a truck trailer/cab
      const tooCloseSameLane = this.trafficPool.some((t) => {
        if (!t.active) return false;
        if (t.laneIndex !== lane && t.targetLaneIndex !== lane) return false;
        const safeGap =
          actor.car.halfLength + t.car.halfLength + (isTruck || t.car.kind === "truck" ? 20 : 18);
        return Math.abs(t.z - clampedZ) < safeGap;
      });
      if (tooCloseSameLane) continue;

      // Never allow two trucks side-by-side blocking lanes simultaneously
      if (isTruck) {
        const truckBeside = this.trafficPool.some((t) => {
          if (!t.active || t.car.kind !== "truck") return false;
          const overlapZ = actor.car.halfLength + t.car.halfLength + 18;
          return Math.abs(t.z - clampedZ) < overlapZ;
        });
        if (truckBeside) continue;
      }

      // Ensure at least 1-2 lanes stay passable around any truck's Z range (never a 4-lane wall)
      const blockedOtherLanes = new Set<number>();
      for (const t of this.trafficPool) {
        if (!t.active) continue;
        const checkWindowZ = actor.car.halfLength + t.car.halfLength + 12;
        if (Math.abs(t.z - clampedZ) < checkWindowZ) {
          blockedOtherLanes.add(t.laneIndex);
          blockedOtherLanes.add(t.targetLaneIndex);
        }
      }
      if (blockedOtherLanes.size >= (isTruck ? 2 : 3)) continue;

      chosenLane = lane;
      break;
    }

    if (chosenLane === -1) return;

    const baseSpeed = TRAFFIC_MIN_SPEED + Math.random() * (TRAFFIC_MAX_SPEED - TRAFFIC_MIN_SPEED);
    const speed = isTruck ? baseSpeed * TRUCK_SPEED_MULTIPLIER : baseSpeed;
    this.resetTrafficActorState(actor, chosenLane, clampedZ, speed);
  }

  public applyWeather(mode: WeatherMode): void {
    this.weather = mode;
    const cfg = WEATHER_CONFIGS[mode];

    // Procedural Sky Dome & Exponential Horizon Fog
    this.skySystem.setWeather(mode);
    this.fog.color.setHex(cfg.fogColor);
    this.fog.density = cfg.fogDensity;
    this.scene.background = new THREE.Color(cfg.fogColor);

    // Live PMREM IBL baked directly from the procedural sky dome (disposes old RT cleanly!)
    this.rebakeEnvironment(mode);
    this.renderer.toneMappingExposure = cfg.toneMappingExposure;

    // Lights synced cleanly with procedural sun vector
    this.ambientLight.color.setHex(cfg.ambientColor);
    this.ambientLight.intensity = cfg.ambientIntensity;
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;
    this.sunLight.color.setHex(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;
    const sunDir = getWeatherSunDirection(mode);
    this.sunLight.position.copy(sunDir).multiplyScalar(145);

    // Road PBR wetness, puddle reflections & snowy frost overlay
    this.roadMat.roughness = cfg.roadRoughness;
    this.roadMat.metalness = cfg.roadMetalness;
    this.roadMat.envMapIntensity = cfg.roadEnvIntensity;
    this.roadMat.color.setHex(cfg.roadColorTint);
    this.roadMat.needsUpdate = true;

    this.roadFrostMat.opacity = cfg.roadSnowFrostOpacity;
    this.roadFrostMat.visible = cfg.roadSnowFrostOpacity > 0.01;

    // Reflective cat's-eye road studs catch Bloom warmly/coolly per weather
    if (mode === "sunny") {
      this.roadStudMat.emissive.setHex(0xffc970);
      this.roadStudMat.emissiveIntensity = 1.65;
    } else if (mode === "rainy") {
      this.roadStudMat.emissive.setHex(0xffdfa0);
      this.roadStudMat.emissiveIntensity = 2.6;
    } else {
      this.roadStudMat.emissive.setHex(0xa8d8ff);
      this.roadStudMat.emissiveIntensity = 1.75;
    }

    // Sidewalk & rooftop snow blankets
    for (const m of this.sidewalkSnowMats) {
      m.opacity = cfg.sidewalkSnowOpacity;
      m.visible = cfg.sidewalkSnowOpacity > 0.01;
    }
    for (const m of this.roofSnowMats) {
      m.opacity = cfg.roofSnowOpacity;
      m.visible = cfg.roofSnowOpacity > 0.01;
    }

    // Building windows & distant Vice City skyline glow
    for (const bm of this.buildingMats) {
      bm.emissiveIntensity = cfg.windowGlowMultiplier;
    }
    if (this.skylineMat) {
      this.skylineMat.emissiveIntensity =
        this.graphics.preset === "low" ? cfg.windowGlowMultiplier * 0.45 : cfg.windowGlowMultiplier * 1.15;
    }

    // Streetlight glow & asphalt pools (always attached to pole meshes)
    this.streetLampGlowMat.opacity = Math.min(0.88, 0.16 + cfg.streetLightIntensity * 0.42);
    this.streetLampLightMat.opacity = Math.min(0.62, cfg.streetLightIntensity * 0.3);
    this.streetLampBulbMat.color.setHex(mode === "snowy" ? 0xedf6ff : 0xfff0c8);

    // Rain / Snow particles & lightning reset
    this.rainLines.visible = cfg.rainVisible;
    this.snowPoints.visible = cfg.snowVisible;
    if (mode !== "rainy") this.lightningIntensity = 0;

    // Tire spray tint & density per weather
    if (this.tireSprayMat) {
      if (mode === "rainy") {
        this.tireSprayMat.color.setHex(0xcbe0f5);
        this.tireSprayMat.opacity = 0.38;
        this.tireSprayMat.size = 1.25;
      } else if (mode === "snowy") {
        this.tireSprayMat.color.setHex(0xf4f8ff);
        this.tireSprayMat.opacity = 0.46;
        this.tireSprayMat.size = 1.18;
      } else {
        this.tireSprayMat.color.setHex(0xe5b892);
        this.tireSprayMat.opacity = 0.19;
        this.tireSprayMat.size = 0.92;
      }
    }

    // Player cars invisible SpotLights (no floating meshes attached to any car)
    const hlOn = cfg.headlightsOn;
    const spotIntensity = hlOn ? cfg.headlightSpotIntensity : 0;
    this.playerCars.forEach((car) => {
      for (const s of car.headlightSpots) s.intensity = spotIntensity;
    });

    // Traffic car built-in GLB headlight & taillight materials (O(1), no floating meshes)
    if (this.trafficTemplate) {
      this.trafficTemplate.sharedHeadlightMat.emissiveIntensity = cfg.headlightsOn
        ? mode === "rainy"
          ? 4.0
          : mode === "sunny"
          ? 2.2
          : 3.1
        : 0.25;
      this.trafficTemplate.sharedTaillightMat.emissiveIntensity = cfg.headlightsOn
        ? mode === "rainy"
          ? 3.8
          : 2.6
        : 1.5;
    }

    // Semi-truck warm headlights & clean red taillights synced to weather
    if (this.truckTemplate) {
      const truckHead = cfg.headlightsOn
        ? mode === "rainy"
          ? 3.6
          : mode === "snowy"
          ? 2.9
          : 1.85
        : 0.4;
      const truckTail = cfg.headlightsOn
        ? mode === "rainy"
          ? 3.2
          : mode === "snowy"
          ? 2.4
          : 1.9
        : 1.2;
      this.truckTemplate.sharedHeadlightMat.emissiveIntensity = truckHead;
      this.truckTemplate.sharedTaillightMat.emissiveIntensity = truckTail;
      for (const t of this.trafficPool) {
        if (t.car.kind === "truck") {
          t.car.restBlinkerEmissiveIntensity = truckTail;
          if (t.blinker === "none") {
            this.resetBlinkerSide(t.car.blinkerLeftMat, t.car, false);
            this.resetBlinkerSide(t.car.blinkerRightMat, t.car, false);
          }
        }
      }
    }

    this.postRig?.applySettings(this.graphics, mode);
    this.emitHud();
  }

  public getTargetPixelRatio(): number {
    const raw = window.devicePixelRatio || 1;
    if (this.graphics.preset === "low") return 1.0;
    if (this.graphics.preset === "medium") return Math.min(raw, 1.5);
    return Math.min(raw, 2.0);
  }

  public getGraphicsSettings(): GraphicsSettings {
    return { ...this.graphics };
  }

  public applyGraphicsSettings(next: GraphicsSettings, persist = true): void {
    this.graphics = { ...next };
    if (persist) saveGraphicsSettings(this.graphics);

    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const dpr = this.getTargetPixelRatio();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.postRig?.resize(w, h, dpr);

    // Dynamic Shadows (contact AO always remains ON!)
    const shadowsEnabled = this.graphics.shadows && this.graphics.preset !== "low";
    this.renderer.shadowMap.enabled = shadowsEnabled;
    this.sunLight.castShadow = shadowsEnabled;
    if (shadowsEnabled) {
      const targetSize = this.graphics.preset === "high" ? 2048 : 1024;
      if (this.sunLight.shadow.mapSize.x !== targetSize) {
        this.sunLight.shadow.mapSize.set(targetSize, targetSize);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          m.needsUpdate = true;
        }
      }
    });

    // Palm tree density (lighter on Past preset)
    for (const p of this.palmActors) {
      if (p.isExtra) {
        p.group.visible = this.graphics.preset !== "low";
      }
    }

    // Skyline emissive glow
    if (this.skylineMat) {
      const cfg = WEATHER_CONFIGS[this.weather];
      this.skylineMat.emissiveIntensity =
        this.graphics.preset === "low" ? cfg.windowGlowMultiplier * 0.45 : cfg.windowGlowMultiplier * 1.15;
    }

    // Post-processing composer passes
    this.postRig?.applySettings(this.graphics, this.weather);
    this.emitHud();
  }

  private hidePoliceVisuals(): void {
    this.audio.stopPoliceSiren();
    this.audio.cancelPoliceWarning();
    if (this.policeCar) {
      this.policeCar.root.visible = false;
      this.policeCar.updateStrobe(0, 0);
    }
    if (this.policeOfficer) {
      this.policeOfficer.root.visible = false;
      this.policeOfficer.setWalking(false);
    }
    this.bustedProgress = 0;
    this.policeWarningText = null;
    this.policeWarningVisibleTimer = 0;
    this.policeIsNewRecord = false;
    this.bustedTimer = 0;
    this.bustedOverlayReady = false;
    this.bustedOfficerPhase = "hidden";
  }

  private savePoliceBestDistance(): void {
    const dist = Math.floor(this.distanceM);
    if (dist > this.policeBestDistanceM) {
      this.policeBestDistanceM = dist;
      this.policeIsNewRecord = true;
      try {
        window.localStorage.setItem(POLICE_BEST_DIST_KEY, String(this.policeBestDistanceM));
      } catch {
        // ignore storage errors
      }
    }
  }

  public startPoliceChase(): void {
    if (!this.modelsReady) return;
    // Notice: calling unlock() also triggers safe background MP3 preloading
    this.audio.unlock();
    this.audio.preloadPoliceVoiceClips();

    this.mode = "police";
    this.raceOutcome = "none";
    this.hideRaceVisuals();
    this.hidePoliceVisuals();

    // Ensure Police Dodge Challenger is spawned from cached /models/player3.glb (zero extra download)
    if (!this.policeCar) {
      this.policeCar = createPoliceDodgeFromCache();
      if (this.policeCar) {
        this.scene.add(this.policeCar.root);
      }
    }
    // Ensure YPX Police Officer is spawned from cached /models/pedestrian.glb
    if (!this.policeOfficer && this.envPropTemplates) {
      this.policeOfficer = createPoliceOfficerInstance(this.envPropTemplates.pedestrian);
      this.policeOfficer.root.visible = false;
      this.scene.add(this.policeOfficer.root);
    }

    // Line up Player and pursuing Police Dodge right behind
    this.phase = "playing";
    this.speed = 0;
    this.playerX = -1.8;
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
    this.crashRealTime = 0;
    this.resetInputs();
    this.resetCrashParticles();
    this.spawnCooldown = 0.45;
    this.brakeBounceLight.intensity = 0;

    this.policeX = -1.8;
    this.policeRelZ = 14.5;
    this.policeVelX = 0;
    this.policeSpeed = 0;
    this.policeTargetLane = 1;
    this.policeBodyRoll = 0;
    this.policeYaw = 0;
    this.policeSteerAngle = 0;
    this.policeBumpCooldown = 0;
    this.policeTimeSec = 0;
    this.policeWarningTimer = 3.2;
    this.policeWarningVisibleTimer = 0;
    this.policeWarningText = null;
    this.policeIsNewRecord = false;
    this.bustedProgress = 0;
    this.bustedTimer = 0;
    this.bustedOverlayReady = false;
    this.bustedOfficerPhase = "hidden";

    if (this.policeCar) {
      this.policeCar.root.position.set(this.policeX, 0, this.policeRelZ);
      this.policeCar.root.rotation.set(0, 0, 0);
      this.policeCar.bodyTilt.rotation.set(0, 0, 0);
      this.policeCar.bodyTilt.position.set(0, 0, 0);
      this.policeCar.root.visible = true;
      this.policeCar.updateStrobe(this.elapsedTime, 1.0);
    }

    if (this.playerCar) {
      this.playerCar.root.position.set(this.playerX, 0, 0);
      this.playerCar.root.scale.setScalar(1);
      this.playerCar.bodyTilt.rotation.set(0, 0, 0);
      this.playerCar.bodyTilt.position.set(0, 0, 0);
      this.playerCar.nitroFlames.visible = false;
      this.playerCar.revFlames.visible = false;
    }
    this.carSwitchTimer = 0;

    this.seedRaceTraffic();
    this.audio.startPoliceSiren();
    this.emitHud();
  }

  public startGame(): void {
    if (!this.modelsReady) return;
    // Notice: calling unlock() also triggers safe background MP3 preloading
    this.audio.unlock();
    this.audio.preloadPoliceVoiceClips();

    this.mode = "endless";
    this.raceOutcome = "none";
    this.hideRaceVisuals();
    this.hidePoliceVisuals();

    this.phase = "playing";
    this.speed = 0; // Start completely stationary until player presses Gas / W / ArrowUp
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
    this.crashRealTime = 0;
    this.resetInputs();
    this.resetCrashParticles();
    this.spawnCooldown = 0.25;
    this.brakeBounceLight.intensity = 0;

    if (this.playerCar) {
      this.playerCar.root.position.set(this.playerX, 0, 0);
      this.playerCar.root.scale.setScalar(1);
      this.playerCar.bodyTilt.rotation.set(0, 0, 0);
      this.playerCar.bodyTilt.position.set(0, 0, 0);
      this.playerCar.nitroFlames.visible = false;
      this.playerCar.revFlames.visible = false;
    }
    this.carSwitchTimer = 0;

    this.seedInitialTraffic();
    this.emitHud();
  }

  public startRace(): void {
    if (!this.modelsReady) return;
    // Notice: calling unlock() also triggers safe background MP3 preloading
    this.audio.unlock();
    this.audio.preloadPoliceVoiceClips();

    this.mode = "race";
    this.raceOutcome = "none";
    this.hidePoliceVisuals();
    this.raceTimeSec = 0;
    this.raceTopSpeedKmh = 0;
    this.raceFinalGapM = 0;
    this.raceFinishTimer = 0;
    this.rivalBumpCooldown = 0;
    this.rivalMarker = { visible: false, x: 0, y: 0, distanceM: 0 };

    // Spawn/rebuild independent Rival Lamborghini with paint strictly contrasting the player's car!
    if (this.rivalCar) {
      this.scene.remove(this.rivalCar.root);
      this.rivalCar.dispose();
      this.rivalCar = null;
    }
    const rivalPaint = pickContrastingRivalPaint(this.getEffectivePlayerPaintHex());
    this.rivalCar = createRivalLamboFromCache(rivalPaint);

    // Line up Player (left-center) and Rival (right-center) side-by-side at z = 0
    this.playerX = LANE_CENTERS[PLAYER_RACE_START_LANE];
    this.rivalX = LANE_CENTERS[RIVAL_RACE_START_LANE];
    this.rivalTargetLane = RIVAL_RACE_START_LANE;
    this.rivalDistanceM = 0;
    this.rivalSpeed = 0;
    this.rivalVelX = 0;
    this.rivalBodyRoll = 0;
    this.rivalYaw = 0;
    this.rivalSteerAngle = 0;
    this.rivalNitroTimer = 0;
    this.rivalNitroCooldown = 6.5 + Math.random() * 2.5;

    if (this.rivalCar) {
      this.rivalCar.root.position.set(this.rivalX, 0, 0);
      this.rivalCar.root.rotation.set(0, 0, 0);
      this.rivalCar.bodyTilt.rotation.set(0, 0, 0);
      this.rivalCar.bodyTilt.position.set(0, 0, 0);
      this.rivalCar.nitroFlames.visible = false;
      this.rivalCar.revFlames.visible = false;
      this.rivalCar.root.visible = true;
      this.scene.add(this.rivalCar.root);
    }

    // Checkered Start strip flush under both cars, Finish gantry arch hidden until within ~320m
    if (this.startStripMesh) {
      this.startStripMesh.position.set(0, 0.022, 0);
      this.startStripMesh.visible = true;
    }
    if (this.finishGroup) {
      this.finishGroup.position.set(0, 0, -RACE_DISTANCE_M);
      this.finishGroup.visible = false;
    }

    // Reset player physics & HUD
    this.phase = "countdown";
    this.countdownTimer = 3.0;
    this.countdownLastBeat = 4;
    this.goBannerTimer = 0;
    this.speed = 0;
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
    this.crashRealTime = 0;
    this.resetInputs();
    this.resetCrashParticles();
    this.spawnCooldown = 0.7;
    this.brakeBounceLight.intensity = 0;

    if (this.playerCar) {
      this.playerCar.root.position.set(this.playerX, 0, 0);
      this.playerCar.root.scale.setScalar(1);
      this.playerCar.bodyTilt.rotation.set(0, 0, 0);
      this.playerCar.bodyTilt.position.set(0, 0, 0);
      this.playerCar.nitroFlames.visible = false;
      this.playerCar.revFlames.visible = false;
    }
    this.carSwitchTimer = 0;

    this.seedRaceTraffic();

    // Play the opening "3" countdown beep right away
    this.countdownLastBeat = 3;
    this.audio.playCountdownBeep(false);
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.phase === "playing") {
      this.phase = "paused";
      this.resetInputs();
      this.brakeBounceLight.intensity = 0;
      this.audio.updateEngine(0, false, false);
      if (this.mode === "police") {
        this.audio.updatePoliceSiren(999, false);
        this.audio.cancelPoliceWarning();
      }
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
    this.mode = "endless";
    this.raceOutcome = "none";
    this.hideRaceVisuals();
    this.hidePoliceVisuals();
    this.speed = 20;
    this.playerX = 1.8;
    this.playerVelX = 0;
    this.steerAngle = 0;
    this.bodyRoll = 0;
    this.isNitroActive = false;
    this.resetInputs();
    this.cameraShake = 0;
    this.crashTimer = 0;
    this.crashRealTime = 0;
    this.brakeBounceLight.intensity = 0;
    this.resetCrashParticles();
    this.audio.updateEngine(0, false, false);
    if (this.playerCar) {
      this.playerCar.root.position.set(this.playerX, 0, 0);
      this.playerCar.root.scale.setScalar(1);
      this.playerCar.bodyTilt.rotation.set(0, 0, 0);
      this.playerCar.bodyTilt.position.set(0, 0, 0);
      this.playerCar.nitroFlames.visible = false;
      this.playerCar.revFlames.visible = false;
    }
    this.carSwitchTimer = 0;
    this.seedInitialTraffic();
    this.emitHud();
  }

  public setInput(partial: Partial<InputState>): void {
    Object.assign(this.input, partial);
  }

  public setTouchInput(partial: TouchInputState): void {
    if (partial.left !== undefined) this.input.left = partial.left;
    if (partial.right !== undefined) this.input.right = partial.right;
    if (partial.gas !== undefined) this.input.up = partial.gas;
    if (partial.brake !== undefined) this.input.down = partial.brake;
    if (partial.nitro !== undefined) this.input.nitro = partial.nitro;
  }

  public resetInputs(): void {
    this.input.left = false;
    this.input.right = false;
    this.input.up = false;
    this.input.down = false;
    this.input.nitro = false;
    this.isNitroActive = false;
    this.stopHorn();
  }

  public unlockAudio(): void {
    // Notice: calling unlock() also triggers safe background MP3 preloading
    this.audio.unlock();
    this.audio.preloadPoliceVoiceClips();
  }

  public setAutoGas(enabled: boolean): void {
    this.autoGas = enabled;
    try {
      window.localStorage.setItem(AUTO_GAS_KEY, enabled ? "1" : "0");
    } catch {
      // ignore storage errors in restricted iframes
    }
    this.emitHud();
  }

  public getAutoGas(): boolean {
    return this.autoGas;
  }

  public triggerHorn(): void {
    if (this.phase !== "playing" && this.phase !== "menu") return;
    this.startHorn();
    if (this.hornAutoReleaseTimer !== null) {
      window.clearTimeout(this.hornAutoReleaseTimer);
    }
    this.hornAutoReleaseTimer = window.setTimeout(() => {
      this.hornAutoReleaseTimer = null;
      this.stopHorn();
    }, 320);
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public isMuted(): boolean {
    return this.audio.isMuted();
  }

  public getTuning(): CarTuningConfig {
    return { ...this.tuning };
  }

  public getSelectedCarId(): PlayerCarId {
    return this.selectedCarId;
  }

  public selectCar(carId: PlayerCarId, direction: -1 | 1 = 1): void {
    if (!this.playerCars.has(carId)) return;
    if (carId === this.selectedCarId) return;

    const prevCar = this.playerCar;
    const nextCar = this.playerCars.get(carId)!;

    if (prevCar) {
      prevCar.root.visible = false;
      prevCar.root.scale.setScalar(1);
      prevCar.root.position.set(this.playerX, 0, 0);
      prevCar.revFlames.visible = false;
      prevCar.nitroFlames.visible = false;
      prevCar.bodyTilt.rotation.set(0, 0, 0);
      prevCar.bodyTilt.position.set(0, 0, 0);
    }

    this.selectedCarId = carId;
    this.playerCar = nextCar;
    nextCar.applyBodyColor(this.tuning.bodyColor);
    nextCar.applyWheelColor(this.tuning.wheelColor);
    nextCar.applyPlate(this.plateConfig);
    nextCar.root.position.set(this.playerX, 0, 0);
    nextCar.bodyTilt.rotation.set(0, 0, 0);
    nextCar.bodyTilt.position.set(0, 0, 0);
    nextCar.revFlames.visible = false;
    nextCar.nitroFlames.visible = false;
    nextCar.root.visible = true;

    // Trigger subtle slide + pop scale bounce transition
    this.carSwitchDir = direction;
    this.carSwitchTimer = this.carSwitchDuration;

    try {
      window.localStorage.setItem(SELECTED_CAR_KEY, carId);
    } catch {
      // ignore storage errors in restricted iframes
    }

    this.emitHud();
  }

  public cycleCar(direction: -1 | 1): void {
    if (!this.modelsReady || this.playerCars.size <= 1) return;
    const idx = PLAYER_CARS.findIndex((c) => c.id === this.selectedCarId);
    const len = PLAYER_CARS.length;
    const nextIdx = ((idx < 0 ? 0 : idx) + direction + len) % len;
    this.selectCar(PLAYER_CARS[nextIdx].id, direction);
  }

  public applyTuning(config: CarTuningConfig): void {
    this.tuning = { ...config };
    saveTuning(this.tuning);
    this.audio.setExhaustLevel(this.tuning.exhaustLevel);
    // Apply to all pre-built garage cars so instant switching stays 100% synced
    this.playerCars.forEach((car) => {
      car.applyBodyColor(this.tuning.bodyColor);
      car.applyWheelColor(this.tuning.wheelColor);
    });
  }

  public getPlateConfig(): CarPlateConfig {
    return { ...this.plateConfig };
  }

  public applyPlateConfig(config: CarPlateConfig, persist = true): void {
    this.plateConfig = { ...config };
    if (persist) savePlateConfig(this.plateConfig);
    // Sync rear 3D plate across all 3 preloaded garage cars instantly
    this.playerCars.forEach((car) => {
      car.applyPlate(this.plateConfig);
    });
  }

  public setPlateMode(active: boolean): void {
    this.plateMode = active;
  }

  public setTuningMode(active: boolean): void {
    this.tuningMode = active;
    if (!active && this.playerCar) {
      this.playerCar.revFlames.visible = false;
      this.playerCar.bodyTilt.rotation.x = 0;
      this.revVisualTimer = 0;
    }
  }

  public revEngine(): void {
    this.audio.revEngine(this.tuning.exhaustLevel);
    this.revVisualTimer = 1.35;
  }

  public startHorn(): void {
    if (this.phase !== "playing" && this.phase !== "menu") return;
    const started = this.audio.startHorn();
    if (started || !this.isHornActive) {
      this.isHornActive = this.audio.isHornActive();
      this.hornRetriggerTimer = 0.35;
      if (this.phase === "playing") {
        this.notifyTrafficOfHorn();
      }
      this.emitHud();
    }
  }

  public stopHorn(): void {
    this.audio.stopHorn();
    if (this.isHornActive) {
      this.isHornActive = false;
      this.emitHud();
    }
  }

  private isLaneSafeForTraffic(actor: TrafficActor, candidateLane: number): boolean {
    if (candidateLane < 0 || candidateLane >= LANE_CENTERS.length) return false;
    const targetX = LANE_CENTERS[candidateLane];
    const isTruck = actor.car.kind === "truck";
    for (const other of this.trafficPool) {
      if (!other.active || other === actor) continue;
      const extraBuffer = isTruck || other.car.kind === "truck" ? 13.0 : 11.4;
      const safetyGapZ = actor.car.halfLength + other.car.halfLength + extraBuffer;
      if (Math.abs(other.z - actor.z) >= safetyGapZ) continue;
      const minLateralGap = actor.car.halfWidth + other.car.halfWidth + 0.72;
      // Reject if another vehicle is in that lane, targeting that lane, or physically overlapping
      if (
        other.laneIndex === candidateLane ||
        other.targetLaneIndex === candidateLane ||
        Math.abs(other.x - targetX) < minLateralGap
      ) {
        return false;
      }
    }
    return true;
  }

  private notifyTrafficOfHorn(): void {
    // Find the closest traffic vehicle ahead that overlaps horizontally with the player
    const pHalfW = this.playerCar ? this.playerCar.size.x * 0.45 : 0.86;
    let closest: TrafficActor | null = null;
    let closestGap = 56;

    for (const actor of this.trafficPool) {
      if (!actor.active) continue;
      // Distance from player front bumper to vehicle rear bumper (in -Z forward space)
      const rearZ = actor.z + actor.car.halfLength;
      if (rearZ >= 0.4) continue;
      const distAhead = -rearZ;
      const maxRange = actor.car.kind === "truck" ? 56 : 48;
      if (distAhead > maxRange || distAhead >= closestGap) continue;
      // Skip vehicles already changing lanes or still on cooldown
      if (actor.targetLaneIndex !== actor.laneIndex || actor.reactCooldown > 0) continue;

      const lateralDist = Math.abs(actor.x - this.playerX);
      if (lateralDist < pHalfW + actor.car.halfWidth + 0.65) {
        closest = actor;
        closestGap = distAhead;
      }
    }

    if (!closest) return;

    const isTruck = closest.car.kind === "truck";
    // Prefer right lane when both are open, otherwise pick whichever adjacent lane is free
    const rightLane = closest.laneIndex + 1;
    const leftLane = closest.laneIndex - 1;
    const rightSafe = this.isLaneSafeForTraffic(closest, rightLane);
    const leftSafe = this.isLaneSafeForTraffic(closest, leftLane);

    if (rightSafe || leftSafe) {
      const goRight = rightSafe;
      closest.targetLaneIndex = goRight ? rightLane : leftLane;
      closest.blinker = goRight ? "right" : "left";
      closest.blinkerTimer = 0; // start lit immediately for instant visual feedback!
      closest.blinkerOffDelay = 0;
      closest.hazardTimeLeft = 0;
      // Trucks react and change lanes noticeably more gradually and heavily than small cars
      closest.laneChangeDelay = isTruck ? 0.28 + Math.random() * 0.1 : 0.18 + Math.random() * 0.06;
      closest.laneChangeProgress = 0;
      closest.laneChangeDuration = isTruck ? 1.7 + Math.random() * 0.3 : 0.95 + Math.random() * 0.22;
      closest.laneChangeStartX = closest.x;
      closest.reactCooldown = isTruck ? 3.8 : 3.0;
    } else {
      // Both sides blocked: briefly flash both rear lights and stay safely in lane
      closest.blinker = "hazard";
      closest.blinkerTimer = 0;
      closest.hazardTimeLeft = isTruck ? 1.35 : 1.05;
      closest.speedBoost = isTruck ? 1.0 : 4.2;
      closest.reactCooldown = isTruck ? 3.0 : 2.6;
    }
  }

  private getPortraitBlend(aspect: number): number {
    // 0 on landscape/desktop (aspect >= 1.2), 1 on portrait phone (aspect <= 0.85)
    if (aspect >= 1.2) return 0;
    if (aspect <= 0.85) return 1;
    const t = (1.2 - aspect) / (1.2 - 0.85);
    return t * t * (3 - 2 * t);
  }

  private computeBasePlayingFov(aspect: number): number {
    // Keep desktop exact at 58°, widen smoothly to ~76° on portrait phones so all 4 lanes stay visible
    return 58 + this.getPortraitBlend(aspect) * 18;
  }

  public forceResize(): void {
    this.handleResize();
  }

  private handleResize = (): void => {
    const vvW = window.visualViewport?.width;
    const vvH = window.visualViewport?.height;
    const w = this.container.clientWidth || vvW || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || vvH || window.innerHeight);
    this.isMobile = detectMobileMode();
    this.isPortrait = h > w;
    const dpr = this.getTargetPixelRatio();
    this.renderer.setPixelRatio(dpr);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.postRig?.resize(w, h, dpr);
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.resetInputs();
      if (this.phase === "playing") {
        this.pauseGame();
      } else {
        this.audio.updateEngine(0, false, false);
      }
    } else {
      this.lastTime = performance.now();
    }
  };

  private emitHud(): void {
    const countdownValue =
      this.phase === "countdown"
        ? Math.max(1, Math.min(3, Math.ceil(this.countdownTimer)))
        : this.goBannerTimer > 0 && this.mode === "race"
        ? 0
        : -1;
    const liveGap =
      this.phase === "racefinish" || (this.phase === "gameover" && this.mode === "race")
        ? this.raceFinalGapM
        : this.distanceM - this.rivalDistanceM;
    const raceRank: 1 | 2 =
      this.raceOutcome === "win"
        ? 1
        : this.raceOutcome === "lose_finish" || this.raceOutcome === "lose_crash"
        ? 2
        : liveGap >= 0
        ? 1
        : 2;

    this.callbacks.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      weather: this.weather,
      selectedCarId: this.selectedCarId,
      speedKmh: Math.round(this.speed * SPEED_TO_KMH),
      score: Math.floor(this.score),
      bestScore: Math.floor(this.bestScore),
      distanceM: Math.floor(this.distanceM),
      nitro: Math.round(this.nitro),
      isNitroActive: this.isNitroActive,
      isHornActive: this.isHornActive,
      autoGas: this.autoGas,
      crashFlash: this.crashFlash,
      combo: this.combo,
      comboTimer: this.combo > 1 ? Math.max(0, this.comboTimeLeft / this.comboDuration) : 0,
      nearMissCount: this.nearMissCount,
      loadingProgress: this.loadingProgress,
      modelsReady: this.modelsReady,
      loadError: this.loadError,
      fps: this.currentFps,
      raceWins: this.raceWins,
      countdownValue,
      raceDistanceTotal: RACE_DISTANCE_M,
      rivalDistanceM: Math.floor(this.rivalDistanceM),
      raceGapM: Math.round(liveGap),
      raceRank,
      raceTimeSec: this.raceTimeSec,
      raceTopSpeedKmh: Math.round(this.raceTopSpeedKmh),
      raceOutcome: this.raceOutcome,
      rivalMarker: this.rivalMarker,
      policeBestDistanceM: Math.floor(this.policeBestDistanceM),
      policeGapM: Math.round(Math.hypot(this.playerX - this.policeX, this.policeRelZ)),
      bustedProgress: Math.round(this.bustedProgress),
      policeWarningText: this.policeWarningText,
      policeTimeSec: this.policeTimeSec,
      policeIsNewRecord: this.policeIsNewRecord,
      policeBustedOverlayReady: this.bustedOverlayReady,
    });
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05); // clamp dt for rock-solid physics

    // Track smoothed FPS
    this.fpsFrames += 1;
    this.fpsAcc += rawDt;
    if (this.fpsAcc >= 0.45) {
      this.currentFps = Math.max(1, Math.round(this.fpsFrames / this.fpsAcc));
      this.fpsFrames = 0;
      this.fpsAcc = 0;
    }

    if (this.phase !== "paused") {
      this.elapsedTime += dt;
      this.update(dt);
    }

    // Bypass EffectComposer completely on Past preset or when Bloom & Color Grading are both OFF
    if (this.postRig && this.postRig.shouldUseComposer(this.graphics)) {
      const speedPull =
        this.phase === "playing"
          ? Math.max(0, Math.min(1, (this.speed - 45) / 55)) + (this.isNitroActive ? 0.35 : 0)
          : 0;
      this.postRig.setSpeedPull(Math.min(1, speedPull));
      this.postRig.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private update(dt: number): void {
    if (this.phase === "menu") {
      this.updateMenu(dt);
    } else if (this.phase === "countdown") {
      this.updateCountdown(dt);
    } else if (this.phase === "playing") {
      this.updatePlaying(dt);
    } else if (this.phase === "crashing") {
      this.updateCrashing(dt);
    } else if (this.phase === "racefinish") {
      this.updateRaceFinish(dt);
    } else if (this.phase === "busted") {
      this.updateBusted(dt);
    } else if (this.phase === "gameover") {
      this.updateGameOver(dt);
    }

    // Subtle occasional distant sky lightning flash in Rainy mode
    if (this.weather === "rainy") {
      if (this.lightningIntensity > 0) {
        this.lightningIntensity = Math.max(0, this.lightningIntensity - dt * 3.8);
      } else {
        this.lightningCooldown -= dt;
        if (this.lightningCooldown <= 0) {
          this.lightningCooldown = 7 + Math.random() * 11;
          this.lightningIntensity = 0.8 + Math.random() * 0.4;
        }
      }
      this.sunLight.intensity = WEATHER_CONFIGS.rainy.sunIntensity + this.lightningIntensity * 2.2;
    }

    // Keep procedural sky dome + God rays synced to camera position (infinite horizon!)
    const showSunShafts =
      this.graphics.preset === "high" && this.graphics.bloomAndRays && this.weather === "sunny";
    this.skySystem.update(
      this.elapsedTime,
      this.camera.position,
      this.weather,
      this.lightningIntensity,
      showSunShafts,
      this.graphics.preset === "high"
    );

    // Subtle parallax on distant Vice City skyline silhouette
    if (this.skylineGroup) {
      this.skylineGroup.position.set(this.camera.position.x * 0.45, 0, this.camera.position.z);
    }

    // Gentle breeze sway on palm trees (skip extra work on Past preset)
    if (this.graphics.preset !== "low") {
      const swayAmp = this.weather === "rainy" ? 0.055 : 0.024;
      const swaySpeed = this.weather === "rainy" ? 2.4 : 1.15;
      for (const p of this.palmActors) {
        if (!p.group.visible) continue;
        p.group.rotation.z = Math.sin(this.elapsedTime * swaySpeed + p.phase) * swayAmp;
      }
    }

    this.updateWeatherParticles(dt);
    this.updateTireSpray(dt);
    if (this.sparksActive) this.updateCrashSparks(dt);
    if (this.smokeActive) this.updateSmokeParticles(dt);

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
    const scrollDist = menuSpeed * dt;
    this.scrollWorld(scrollDist);
    this.updatePedestrians(dt, scrollDist);
    this.spinPlayerWheels(scrollDist);

    // Smoothly glide distant traffic cars in menu background
    for (const t of this.trafficPool) {
      if (!t.active) continue;
      const rel = menuSpeed - t.speed * 0.7;
      t.z += rel * dt;
      if (t.z > TRAFFIC_DESPAWN_Z) {
        t.z = TRAFFIC_SPAWN_MIN_Z - Math.random() * 80;
        assignRandomTrafficColor(t.car);
      }
      t.car.root.position.set(t.x, 0, t.z);
      for (const w of t.car.wheelSpinPivots) {
        w.pivot.rotation.x += t.car.wheelSpinDir * ((t.speed * dt) / w.radius);
      }
    }

    // Slow dramatic hero orbit around the player's car (pulls back slightly on portrait phones).
    // When Nomer (PlateModal) is open, smoothly swing straight behind the rear bumper (+Z)
    // via shortest-angle wrap so the rear Uzbekistan plate updates clearly in front of the player.
    const portraitBlend = this.getPortraitBlend(this.camera.aspect);
    const isDesktop = (this.container.clientWidth || window.innerWidth) >= 768;
    if (this.plateMode) {
      const targetAngle = Math.sin(this.elapsedTime * 0.35) * 0.08;
      let delta = targetAngle - this.orbitAngle;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      this.orbitAngle += delta * Math.min(1, dt * 5.0);

      const rearMount = CAR_PLATE_MOUNTS[this.selectedCarId].rear;
      const rearDist = (isDesktop ? 2.55 : 2.95) + portraitBlend * 0.7;
      const camX = this.playerX + (isDesktop ? 0.52 : 0) + Math.sin(this.orbitAngle) * rearDist;
      const camZ = rearMount.position[2] + Math.cos(this.orbitAngle) * rearDist;
      const camY = rearMount.position[1] + 0.34 + portraitBlend * 0.16;
      this.camera.position.lerp(this.tmpVec.set(camX, camY, camZ), Math.min(1, dt * 4.5));

      const lookOffsetX = isDesktop ? 0.52 : 0;
      const lookOffsetY = !isDesktop ? -0.32 : 0.04;
      this.camera.lookAt(
        this.playerX + lookOffsetX,
        rearMount.position[1] + lookOffsetY,
        rearMount.position[2]
      );
    } else {
      this.orbitAngle += dt * (this.tuningMode ? 0.34 : 0.24);
      const radius = (this.tuningMode ? 6.15 : 6.9) + portraitBlend * (this.tuningMode ? 1.9 : 2.5);
      const camX = this.playerX + Math.sin(this.orbitAngle) * radius;
      const camZ = Math.cos(this.orbitAngle) * radius * 0.96 + 0.6;
      const camY = (this.tuningMode ? 1.85 : 2.15) + portraitBlend * 0.45 + Math.sin(this.orbitAngle * 1.4) * 0.28;
      this.camera.position.lerp(this.tmpVec.set(camX, camY, camZ), Math.min(1, dt * 4));
      // Shift look target slightly when Tuning panel is open so the car stays unobstructed
      const lookOffsetX = this.tuningMode && isDesktop ? 1.15 : 0;
      const lookOffsetY = this.tuningMode && !isDesktop ? -0.55 : 0;
      this.camera.lookAt(this.playerX + lookOffsetX, 0.72 + lookOffsetY, -0.5);
    }

    // Subtle chassis rev vibration, exhaust flame pops & car-switch pop/slide transition
    if (this.playerCar) {
      if (this.carSwitchTimer > 0) {
        this.carSwitchTimer = Math.max(0, this.carSwitchTimer - dt);
        const progress = 1 - this.carSwitchTimer / this.carSwitchDuration;
        // Ease-out slide toward center + subtle pop overshoot bounce
        const easeOut = 1 - Math.pow(1 - progress, 3);
        const slideOffset = (1 - easeOut) * 1.1 * this.carSwitchDir;
        // Scale: 0.86 -> ~1.045 -> 1.0
        const overshoot = Math.sin(progress * Math.PI) * 0.065 * (1 - progress * 0.35);
        const scale = Math.min(1.06, 0.86 + easeOut * 0.14 + overshoot);
        this.playerCar.root.position.set(this.playerX + slideOffset, 0, 0);
        this.playerCar.root.scale.setScalar(scale);
      } else {
        this.playerCar.root.position.set(this.playerX, 0, 0);
        this.playerCar.root.scale.setScalar(1);
      }

      if (this.revVisualTimer > 0) {
        this.revVisualTimer = Math.max(0, this.revVisualTimer - dt);
        const lvl = this.tuning.exhaustLevel;
        const t = 1.35 - this.revVisualTimer;
        const shake = Math.sin(this.elapsedTime * 58) * (0.004 + lvl * 0.0025) * (this.revVisualTimer / 1.35);
        this.playerCar.bodyTilt.position.y = Math.abs(shake);
        this.playerCar.bodyTilt.rotation.x = t < 0.35 ? 0.012 + lvl * 0.004 : 0;

        // Backfire flame pops on deceleration for Level 2–4 (subtle quick blip on Level 1 too)
        let flameOn = false;
        if (lvl >= 2 && t > 0.56 && t < 0.72) flameOn = true;
        if (lvl >= 3 && t > 0.79 && t < 0.92) flameOn = true;
        if (lvl >= 4 && ((t > 0.32 && t < 0.48) || (t > 0.99 && t < 1.14))) flameOn = true;
        this.playerCar.revFlames.visible = flameOn;
        if (flameOn) {
          const s = 0.72 + lvl * 0.24 + Math.random() * 0.45;
          this.playerCar.revFlames.scale.set(0.95, 0.95, s);
        }
      } else {
        this.playerCar.bodyTilt.position.y *= 0.85;
        this.playerCar.bodyTilt.rotation.x *= 0.85;
        this.playerCar.revFlames.visible = false;
      }
    }

    const targetFov = 50 + portraitBlend * 10;
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 4);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private updateCountdown(dt: number): void {
    // Hold both cars side-by-side at z = 0, speed = 0 during the 3-2-1 countdown
    this.countdownTimer -= dt;
    const beat = Math.ceil(this.countdownTimer);
    if (beat >= 1 && beat < this.countdownLastBeat) {
      this.countdownLastBeat = beat;
      this.audio.playCountdownBeep(false);
      this.emitHud();
    }

    // Subtle idle engine vibration on both cars anticipating launch
    const idleVibe = Math.abs(Math.sin(this.elapsedTime * 38)) * 0.005;
    if (this.playerCar) {
      this.playerCar.root.position.set(this.playerX, 0, 0);
      this.playerCar.bodyTilt.position.y = idleVibe;
      this.playerCar.bodyTilt.rotation.set(0, 0, 0);
    }
    if (this.rivalCar) {
      this.rivalCar.root.position.set(this.rivalX, 0, 0);
      this.rivalCar.bodyTilt.position.y = Math.abs(Math.sin(this.elapsedTime * 41 + 1.1)) * 0.006;
      this.rivalCar.bodyTilt.rotation.set(0, 0, 0);
    }
    this.audio.updateEngine(0.06, true, false);

    // Dramatic slightly lower centered launch camera framing BOTH cars side-by-side!
    const portraitBlend = this.getPortraitBlend(this.camera.aspect);
    const targetFov = 54 + portraitBlend * 14;
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 6);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
    const camX = THREE.MathUtils.lerp(this.playerX, this.rivalX, 0.35);
    const camY = 2.55 + portraitBlend * 0.8 + Math.sin(this.elapsedTime * 1.6) * 0.04;
    const camZ = 7.4 + portraitBlend * 2.1;
    this.camera.position.lerp(this.tmpVec.set(camX, camY, camZ), Math.min(1, dt * 7));
    this.camera.lookAt(camX * 0.9, 0.95, -14);

    if (this.countdownTimer <= 0) {
      this.phase = "playing";
      this.goBannerTimer = 0.85;
      this.countdownLastBeat = 0;
      this.audio.playCountdownBeep(true);
      this.emitHud();
    }
  }

  private updateRaceTrackProps(): void {
    if (this.mode !== "race") {
      if (this.startStripMesh) this.startStripMesh.visible = false;
      if (this.finishGroup) this.finishGroup.visible = false;
      return;
    }

    // Start strip scrolls naturally behind cars as playerDistance grows
    if (this.startStripMesh) {
      const startZ = this.distanceM;
      this.startStripMesh.position.z = startZ;
      this.startStripMesh.visible = startZ <= RECYCLE_BEHIND_Z + 8;
    }

    // Finish gantry arch approaches dynamically from -Z and shows once within ~320m
    if (this.finishGroup) {
      const finishZ = -(RACE_DISTANCE_M - this.distanceM);
      this.finishGroup.position.z = finishZ;
      this.finishGroup.visible = finishZ >= -320 && finishZ <= 85;
    }
  }

  private getRivalObstacleGap(
    laneIndex: number,
    rivalRelZ: number,
    rHalfW: number,
    rHalfL: number
  ): { gap: number; speed: number } {
    const laneX = LANE_CENTERS[laneIndex];
    let minGap = 999;
    let obsSpeed = 999;
    for (const actor of this.trafficPool) {
      if (!actor.active) continue;
      if (Math.abs(actor.x - laneX) >= actor.car.halfWidth + rHalfW + 0.55) continue;
      const rearZ = actor.z + actor.car.halfLength;
      const rivalFrontZ = rivalRelZ - rHalfL;
      // Check vehicles ahead of or overlapping the rival's nose
      const gap = rivalFrontZ - rearZ;
      if (gap < -actor.car.halfLength * 2 - rHalfL * 2 - 2) continue;
      if (gap < minGap) {
        minGap = gap;
        obsSpeed = actor.speed + actor.speedBoost;
      }
    }
    return { gap: minGap, speed: obsSpeed };
  }

  private updateRivalAI(dt: number): void {
    const rival = this.rivalCar;
    if (!rival || this.mode !== "race") return;

    const rHalfW = rival.size.x * 0.45;
    const rHalfL = rival.size.z * 0.455;
    const pHalfW = this.playerCar ? this.playerCar.size.x * 0.45 : 0.86;
    const pHalfL = this.playerCar ? this.playerCar.size.z * 0.455 : 2.05;

    let rivalRelZ = -(this.rivalDistanceM - this.distanceM);

    // 1. Scan ahead in current & target lane for traffic cars AND long semi-trucks
    const curGapInfo = this.getRivalObstacleGap(this.rivalTargetLane, rivalRelZ, rHalfW, rHalfL);
    const lookAheadDist = Math.max(36, Math.min(62, 24 + this.rivalSpeed * 0.52));

    // Also scan current physical lane X footprint directly so cars mid-lane-change don't get clipped
    let directGap = 999;
    let directSpeed = 999;
    for (const actor of this.trafficPool) {
      if (!actor.active) continue;
      if (Math.abs(actor.x - this.rivalX) >= actor.car.halfWidth + rHalfW + 0.35) continue;
      const rearZ = actor.z + actor.car.halfLength;
      const gap = (rivalRelZ - rHalfL) - rearZ;
      if (gap < -actor.car.halfLength * 2 - rHalfL * 2 - 2) continue;
      if (gap < directGap) {
        directGap = gap;
        directSpeed = actor.speed + actor.speedBoost;
      }
    }

    // 2. Smart lane switching when approaching an obstacle
    if (curGapInfo.gap < lookAheadDist) {
      let bestLane = this.rivalTargetLane;
      let bestScore = curGapInfo.gap;

      for (let lane = 0; lane < LANE_CENTERS.length; lane++) {
        if (lane === this.rivalTargetLane) continue;
        // Prefer stepping one lane at a time for natural highway motion
        if (Math.abs(lane - this.rivalTargetLane) > 1) continue;
        const laneX = LANE_CENTERS[lane];

        // Avoid steering directly onto the player's current X/Z footprint
        const hitsPlayer =
          Math.abs(laneX - this.playerX) < pHalfW + rHalfW + 0.5 &&
          Math.abs(rivalRelZ) < pHalfL + rHalfL + 5.5;
        if (hitsPlayer) continue;

        const info = this.getRivalObstacleGap(lane, rivalRelZ, rHalfW, rHalfL);
        // Penalize slightly if there's a vehicle directly alongside the rival
        const clearanceScore = info.gap < 0 ? -120 : info.gap;
        if (clearanceScore > bestScore + 8) {
          bestScore = clearanceScore;
          bestLane = lane;
        }
      }

      if (bestLane !== this.rivalTargetLane) {
        this.rivalTargetLane = bestLane;
      }
    }

    // 3. Competitive pacing with gentle capped rubber-banding + occasional brief nitro bursts
    const gapToPlayer = this.rivalDistanceM - this.distanceM; // + ahead, - behind
    const rubberBand = THREE.MathUtils.clamp(-gapToPlayer * 0.12, -7.0, 6.5);
    const wave = Math.sin(this.elapsedTime * 0.85) * 1.6;

    // Trigger occasional nitro surge burst when road ahead is clear
    if (this.rivalNitroTimer > 0) {
      this.rivalNitroTimer = Math.max(0, this.rivalNitroTimer - dt);
    } else {
      this.rivalNitroCooldown -= dt;
      if (this.rivalNitroCooldown <= 0 && directGap > 44) {
        this.rivalNitroTimer = 1.45 + Math.random() * 0.55;
        this.rivalNitroCooldown = 7.5 + Math.random() * 4.0;
      }
    }
    const nitroBoost = this.rivalNitroTimer > 0 && directGap > 24 ? 10.5 : 0;

    // Base speed roughly comparable to Stage 2–3 player car, winnable with upgrades/nitro/weaving
    let targetSpeed = 68.5 + rubberBand + wave + nitroBoost;

    // Smoothly brake behind obstacle if all lanes are briefly blocked
    if (directGap < 28 && directGap > -3) {
      const safeFollowSpeed = Math.max(12, directSpeed + (directGap - 11) * 1.15);
      targetSpeed = Math.min(targetSpeed, safeFollowSpeed);
      this.rivalNitroTimer = 0;
    }
    targetSpeed = Math.max(14, Math.min(86, targetSpeed));

    if (this.rivalSpeed < targetSpeed) {
      const accel = this.rivalSpeed < 40 ? 35 : nitroBoost > 0 ? 34 : 23;
      this.rivalSpeed = Math.min(targetSpeed, this.rivalSpeed + accel * dt);
    } else {
      const decel = directGap < 18 ? 44 : 19;
      this.rivalSpeed = Math.max(targetSpeed, this.rivalSpeed - decel * dt);
    }

    // 4. Advance Rival distance and position smoothly in player-relative world Z
    this.rivalDistanceM += this.rivalSpeed * dt;
    rivalRelZ = -(this.rivalDistanceM - this.distanceM);

    // 5. Smooth lateral steering with body roll & front wheel angle
    const targetX = LANE_CENTERS[this.rivalTargetLane];
    const latError = targetX - this.rivalX;
    const desiredVelX = THREE.MathUtils.clamp(latError * 5.2, -10.5, 10.5);
    this.rivalVelX += (desiredVelX - this.rivalVelX) * Math.min(1, dt * 10);
    this.rivalX += this.rivalVelX * dt;
    this.rivalX = THREE.MathUtils.clamp(this.rivalX, -PLAYER_MAX_X, PLAYER_MAX_X);

    // 6. Side-by-side Player vs Rival door-rubbing contact (spark burst + lateral push, NO instant crash!)
    if (this.rivalBumpCooldown > 0) {
      this.rivalBumpCooldown = Math.max(0, this.rivalBumpCooldown - dt);
    }
    const dxPR = Math.abs(this.playerX - this.rivalX);
    const dzPR = Math.abs(rivalRelZ);
    if (dxPR < pHalfW + rHalfW && dzPR < pHalfL + rHalfL) {
      const pushSign = this.playerX <= this.rivalX ? -1 : 1;
      const overlap = pHalfW + rHalfW - dxPR;
      this.playerX = THREE.MathUtils.clamp(
        this.playerX + pushSign * overlap * 0.56,
        -PLAYER_MAX_X,
        PLAYER_MAX_X
      );
      this.rivalX = THREE.MathUtils.clamp(
        this.rivalX - pushSign * overlap * 0.56,
        -PLAYER_MAX_X,
        PLAYER_MAX_X
      );
      this.playerVelX += pushSign * 6.8;
      this.rivalVelX -= pushSign * 6.8;
      this.speed = Math.max(MIN_SPEED_MPS, this.speed - 1.2);
      if (this.rivalBumpCooldown <= 0) {
        this.rivalBumpCooldown = 0.28;
        this.cameraShake = Math.max(this.cameraShake, 0.22);
        this.triggerSparkBurst(
          (this.playerX + this.rivalX) * 0.5,
          0.68,
          rivalRelZ * 0.5,
          24,
          14
        );
        this.audio.playBumpSpark();
      }
    }

    // Apply visual transforms, tilt, steer, flames & wheel spin
    const targetRoll = -this.rivalVelX * 0.009;
    const targetYaw = -this.rivalVelX * 0.013;
    const targetSteer = THREE.MathUtils.clamp(this.rivalVelX * -0.025, -0.22, 0.22);
    this.rivalBodyRoll += (targetRoll - this.rivalBodyRoll) * Math.min(1, dt * 11);
    this.rivalYaw += (targetYaw - this.rivalYaw) * Math.min(1, dt * 11);
    this.rivalSteerAngle += (targetSteer - this.rivalSteerAngle) * Math.min(1, dt * 12);

    rival.root.position.set(this.rivalX, 0, rivalRelZ);
    rival.bodyTilt.rotation.z = this.rivalBodyRoll;
    rival.bodyTilt.rotation.y = this.rivalYaw;
    rival.bodyTilt.rotation.x = nitroBoost > 0 ? 0.018 : 0;
    for (const sp of rival.wheelSteerPivots) {
      sp.rotation.y = this.rivalSteerAngle;
    }
    const flameOn = nitroBoost > 0;
    rival.nitroFlames.visible = flameOn;
    if (flameOn) {
      rival.nitroFlames.scale.set(1, 1, 0.85 + Math.random() * 0.55);
    }
    rival.spinWheels(this.rivalSpeed * dt);
    rival.root.visible = rivalRelZ > -360 && rivalRelZ < 75;
  }

  private computeRivalMarker(): void {
    if (
      this.mode !== "race" ||
      this.phase !== "playing" ||
      !this.rivalCar ||
      !this.rivalCar.root.visible
    ) {
      this.rivalMarker = { visible: false, x: 0, y: 0, distanceM: 0 };
      return;
    }

    const distAhead = this.rivalDistanceM - this.distanceM;
    // Show floating 2D marker ONLY when Rival is ahead on-screen within ~155m
    if (distAhead < 4 || distAhead > 155) {
      this.rivalMarker = { visible: false, x: 0, y: 0, distanceM: 0 };
      return;
    }

    const rivalRelZ = -distAhead;
    this.tmpVec.set(this.rivalX, this.rivalCar.size.y + 0.85, rivalRelZ);
    this.tmpVec.project(this.camera);

    // Must be in front of camera
    if (this.tmpVec.z < -1 || this.tmpVec.z > 1) {
      this.rivalMarker = { visible: false, x: 0, y: 0, distanceM: 0 };
      return;
    }

    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const sx = (this.tmpVec.x * 0.5 + 0.5) * w;
    const sy = (-this.tmpVec.y * 0.5 + 0.5) * h;

    if (sx < -24 || sx > w + 24 || sy < 40 || sy > h - 60) {
      this.rivalMarker = { visible: false, x: 0, y: 0, distanceM: 0 };
      return;
    }

    this.rivalMarker = {
      visible: true,
      x: Math.max(54, Math.min(w - 54, sx)),
      y: Math.max(76, Math.min(h - 90, sy)),
      distanceM: Math.round(distAhead),
    };
  }

  private finishRace(winner: "win" | "lose_finish"): void {
    this.phase = "racefinish";
    this.raceOutcome = winner;
    this.raceFinishTimer = 0;
    this.goBannerTimer = 0;
    this.raceFinalGapM = Math.round(this.distanceM - this.rivalDistanceM);
    this.rivalMarker = { visible: false, x: 0, y: 0, distanceM: 0 };
    this.resetInputs();
    this.brakeBounceLight.intensity = 0;
    if (this.playerCar) this.playerCar.nitroFlames.visible = false;
    if (this.rivalCar) this.rivalCar.nitroFlames.visible = false;

    if (winner === "win") {
      this.raceWins += 1;
      try {
        window.localStorage.setItem(RACE_WINS_KEY, String(this.raceWins));
      } catch {
        // ignore storage errors
      }
      this.audio.playVictoryChime();
    } else {
      this.audio.playDefeatTone();
    }
    this.audio.updateEngine(0.15, false, false);
    this.emitHud();
  }

  private updateRaceFinish(dt: number): void {
    this.raceFinishTimer += dt;
    // Coast smoothly down while celebrating!
    this.speed = Math.max(0, this.speed - 20 * dt);
    const forwardDist = this.speed * dt;
    if (forwardDist > 0) {
      this.distanceM += forwardDist;
      this.scrollWorld(forwardDist);
      this.spinPlayerWheels(forwardDist);
    }
    this.updatePedestrians(dt, forwardDist);
    this.updateRaceTrackProps();

    // Rival also coasts smoothly forward
    if (this.rivalCar) {
      this.rivalSpeed = Math.max(0, this.rivalSpeed - 18 * dt);
      this.rivalDistanceM += this.rivalSpeed * dt;
      const rivalRelZ = -(this.rivalDistanceM - this.distanceM);
      this.rivalCar.root.position.set(this.rivalX, 0, rivalRelZ);
      this.rivalCar.spinWheels(this.rivalSpeed * dt);
      this.rivalCar.nitroFlames.visible = false;
      this.rivalCar.root.visible = rivalRelZ > -360 && rivalRelZ < 75;
    }

    // Traffic continues gliding cleanly away
    for (const t of this.trafficPool) {
      if (!t.active) continue;
      const effSpeed = t.speed + t.speedBoost;
      t.z += (this.speed - effSpeed) * dt;
      if (t.z > TRAFFIC_DESPAWN_Z || t.z < TRAFFIC_SPAWN_MAX_Z - 40) {
        t.active = false;
        t.car.root.visible = false;
        continue;
      }
      t.car.root.position.set(t.x, 0, t.z);
      for (const w of t.car.wheelSpinPivots) {
        w.pivot.rotation.x += t.car.wheelSpinDir * ((effSpeed * dt) / w.radius);
      }
    }

    // Smooth celebratory hero camera angle around the player's car
    const portraitBlend = this.getPortraitBlend(this.camera.aspect);
    const angle = this.raceOutcome === "win"
      ? 0.65 + Math.sin(this.raceFinishTimer * 0.45) * 0.45
      : 0.25 + Math.sin(this.raceFinishTimer * 0.35) * 0.25;
    const radius = (this.raceOutcome === "win" ? 6.4 : 7.6) + portraitBlend * 2.0;
    const camX = this.playerX + Math.sin(angle) * radius;
    const camZ = Math.cos(angle) * radius + 1.0;
    const camY = (this.raceOutcome === "win" ? 2.25 : 2.9) + portraitBlend * 0.45;
    this.camera.position.lerp(this.tmpVec.set(camX, camY, camZ), Math.min(1, dt * 2.6));
    this.camera.lookAt(this.playerX, 0.9, -1.2);
  }

  private getPoliceObstacleGap(
    laneIndex: number,
    pHalfW: number,
    pHalfL: number
  ): { gap: number; speed: number } {
    const laneX = LANE_CENTERS[laneIndex];
    let minGap = 999;
    let obsSpeed = 999;
    for (const actor of this.trafficPool) {
      if (!actor.active) continue;
      if (Math.abs(actor.x - laneX) >= actor.car.halfWidth + pHalfW + 0.5) continue;
      const rearZ = actor.z + actor.car.halfLength;
      const policeFrontZ = this.policeRelZ - pHalfL;
      const gap = policeFrontZ - rearZ;
      if (gap < -actor.car.halfLength * 2 - pHalfL * 2 - 2) continue;
      if (gap < minGap) {
        minGap = gap;
        obsSpeed = actor.speed + actor.speedBoost;
      }
    }
    return { gap: minGap, speed: obsSpeed };
  }

  private updatePoliceAI(dt: number): void {
    const police = this.policeCar;
    if (!police || this.mode !== "police") return;

    this.policeTimeSec += dt;
    police.updateStrobe(this.elapsedTime, 1.0);

    const pHalfW = police.size.x * 0.45;
    const pHalfL = police.size.z * 0.455;
    const playerHalfW = this.playerCar ? this.playerCar.size.x * 0.45 : 0.86;
    const playerHalfL = this.playerCar ? this.playerCar.size.z * 0.455 : 2.05;

    // 1. Periodic Uzbek megaphone warnings while pursuing
    if (this.policeWarningVisibleTimer > 0) {
      this.policeWarningVisibleTimer -= dt;
      if (this.policeWarningVisibleTimer <= 0) {
        this.policeWarningText = null;
      }
    }
    this.policeWarningTimer -= dt;
    if (this.policeWarningTimer <= 0) {
      const spokenText = this.audio.playPoliceWarning(this.policeWarningIndex);
      this.policeWarningIndex += 1;
      this.policeWarningText = spokenText;
      this.policeWarningVisibleTimer = 4.6;
      this.policeWarningTimer = 12.5 + Math.random() * 3.5;
      this.emitHud();
    }

    // 2. Smart lane targeting: pursue player's closest lane, dodge traffic/trucks ahead
    let closestPlayerLane = 0;
    let bestLaneDist = Infinity;
    for (let i = 0; i < LANE_CENTERS.length; i++) {
      const d = Math.abs(LANE_CENTERS[i] - this.playerX);
      if (d < bestLaneDist) {
        bestLaneDist = d;
        closestPlayerLane = i;
      }
    }

    const lookAhead = Math.max(32, Math.min(54, 22 + this.policeSpeed * 0.46));
    const playerLaneGap = this.getPoliceObstacleGap(closestPlayerLane, pHalfW, pHalfL);
    if (playerLaneGap.gap > 24) {
      this.policeTargetLane = closestPlayerLane;
    } else {
      // Find safest open adjacent lane to weave around traffic/trucks
      let bestLane = this.policeTargetLane;
      let bestGap = this.getPoliceObstacleGap(this.policeTargetLane, pHalfW, pHalfL).gap;
      for (let lane = 0; lane < LANE_CENTERS.length; lane++) {
        const info = this.getPoliceObstacleGap(lane, pHalfW, pHalfL);
        const bonus = lane === closestPlayerLane ? 6 : -Math.abs(lane - closestPlayerLane) * 3;
        if (info.gap + bonus > bestGap + 6) {
          bestGap = info.gap + bonus;
          bestLane = lane;
        }
      }
      this.policeTargetLane = bestLane;
    }

    // Direct obstacle scan in front of police X footprint
    let directGap = 999;
    let directSpeed = 999;
    for (const actor of this.trafficPool) {
      if (!actor.active) continue;
      if (Math.abs(actor.x - this.policeX) >= actor.car.halfWidth + pHalfW + 0.32) continue;
      const rearZ = actor.z + actor.car.halfLength;
      const gap = (this.policeRelZ - pHalfL) - rearZ;
      if (gap < -actor.car.halfLength * 2 - pHalfL * 2 - 2) continue;
      if (gap < directGap) {
        directGap = gap;
        directSpeed = actor.speed + actor.speedBoost;
      }
    }

    // 3. Aggressive pursuit speed (closes gap if player coasts/brakes; fast escape/nitro holds lead)
    let targetSpeed: number;
    if (this.policeRelZ > 16) {
      targetSpeed = Math.min(82, Math.max(this.speed + 18, 42));
    } else if (this.policeRelZ > 7.5) {
      targetSpeed = Math.min(76, Math.max(this.speed + 8, 32));
    } else if (this.policeRelZ > -2.5) {
      targetSpeed = Math.min(72, Math.max(this.speed + 2.5, 22));
    } else {
      // Slightly ahead trying to box player in
      targetSpeed = Math.max(0, this.speed - 2.2);
    }

    if (this.speed < 8 && this.policeRelZ < 7.5 && this.policeRelZ > -1.5) {
      targetSpeed = Math.min(targetSpeed, this.speed + 2.0);
    }

    // Never clip through traffic cars or trucks directly ahead
    if (directGap < lookAhead * 0.55 && directGap > -3) {
      targetSpeed = Math.min(targetSpeed, Math.max(10, directSpeed + (directGap - 9) * 1.2));
    }

    if (this.policeSpeed < targetSpeed) {
      const accel = this.policeSpeed < 30 ? 34 : 26;
      this.policeSpeed = Math.min(targetSpeed, this.policeSpeed + accel * dt);
    } else {
      const decel = directGap < 16 ? 44 : 26;
      this.policeSpeed = Math.max(targetSpeed, this.policeSpeed - decel * dt);
    }

    this.policeRelZ += (this.speed - this.policeSpeed) * dt;
    this.policeRelZ = THREE.MathUtils.clamp(this.policeRelZ, -11, 58);

    // 4. Smooth lateral pursuit steering
    let targetX = LANE_CENTERS[this.policeTargetLane];
    if (this.policeRelZ < 14 && this.policeRelZ > -3 && playerLaneGap.gap > 22) {
      // Track directly toward player X (pull slightly beside when very close)
      const sideOffset = this.policeRelZ < 4.5 ? (this.playerX >= 0 ? -2.35 : 2.35) : 0;
      targetX = THREE.MathUtils.clamp(this.playerX + sideOffset, -PLAYER_MAX_X, PLAYER_MAX_X);
    }
    const latError = targetX - this.policeX;
    const desiredVelX = THREE.MathUtils.clamp(latError * 5.0, -10.2, 10.2);
    this.policeVelX += (desiredVelX - this.policeVelX) * Math.min(1, dt * 9.5);
    this.policeX = THREE.MathUtils.clamp(
      this.policeX + this.policeVelX * dt,
      -PLAYER_MAX_X,
      PLAYER_MAX_X
    );

    // 5. Door-rubbing side contact with sparks & bump (fills busted meter instead of instant crash)
    if (this.policeBumpCooldown > 0) this.policeBumpCooldown = Math.max(0, this.policeBumpCooldown - dt);
    const dx = Math.abs(this.playerX - this.policeX);
    const dz = Math.abs(this.policeRelZ);
    if (dx < playerHalfW + pHalfW && dz < playerHalfL + pHalfL) {
      const pushSign = this.playerX <= this.policeX ? -1 : 1;
      const overlap = playerHalfW + pHalfW - dx;
      this.playerX = THREE.MathUtils.clamp(this.playerX + pushSign * overlap * 0.55, -PLAYER_MAX_X, PLAYER_MAX_X);
      this.policeX = THREE.MathUtils.clamp(this.policeX - pushSign * overlap * 0.55, -PLAYER_MAX_X, PLAYER_MAX_X);
      this.playerVelX += pushSign * 5.5;
      this.policeVelX -= pushSign * 5.5;
      if (this.policeBumpCooldown <= 0) {
        this.policeBumpCooldown = 0.3;
        this.cameraShake = Math.max(this.cameraShake, 0.24);
        this.triggerSparkBurst((this.playerX + this.policeX) * 0.5, 0.68, this.policeRelZ * 0.5, 22, 14);
        this.audio.playBumpSpark();
      }
    }

    // Apply visual transforms, roll, yaw, wheel steer & spin
    const targetRoll = -this.policeVelX * 0.0085;
    const targetYaw = -this.policeVelX * 0.012;
    const targetSteer = THREE.MathUtils.clamp(this.policeVelX * -0.024, -0.22, 0.22);
    this.policeBodyRoll += (targetRoll - this.policeBodyRoll) * Math.min(1, dt * 10);
    this.policeYaw += (targetYaw - this.policeYaw) * Math.min(1, dt * 10);
    this.policeSteerAngle += (targetSteer - this.policeSteerAngle) * Math.min(1, dt * 12);

    police.root.position.set(this.policeX, 0, this.policeRelZ);
    police.bodyTilt.rotation.set(0, this.policeYaw, this.policeBodyRoll);
    for (const sp of police.wheelSteerPivots) {
      sp.rotation.y = this.policeSteerAngle;
    }
    police.spinWheels(this.policeSpeed * dt);
    police.root.visible = true;

    // 6. Dynamic siren distance attenuation
    const gapDist = Math.hypot(this.playerX - this.policeX, this.policeRelZ);
    this.audio.updatePoliceSiren(gapDist, true, false);

    // 7. Busted ("QO'LGA TUSHISH") progress meter
    const isClose = gapDist < 9.2 && (this.speed < 34 || Math.abs(this.policeRelZ) < 6.0);
    if (isClose) {
      const fillRate = this.speed < 10 ? 52 : this.speed < 22 ? 42 : 33;
      this.bustedProgress = Math.min(100, this.bustedProgress + fillRate * dt);
    } else if (gapDist >= 10.2 || this.isNitroActive) {
      this.bustedProgress = Math.max(0, this.bustedProgress - 28 * dt);
    }

    if (this.bustedProgress >= 100) {
      this.triggerBusted();
    }
  }

  private triggerBusted(): void {
    this.phase = "busted";
    this.bustedTimer = 0;
    this.bustedOverlayReady = false;
    this.bustedOfficerPhase = "hidden";
    this.bustedProgress = 100;
    this.resetInputs();
    this.brakeBounceLight.intensity = 0;
    if (this.playerCar) {
      this.playerCar.nitroFlames.visible = false;
      this.playerCar.revFlames.visible = false;
    }

    this.savePoliceBestDistance();
    this.audio.updateEngine(0.05, false, false);
    this.audio.cancelPoliceWarning();
    this.policeWarningText = null;
    this.policeWarningVisibleTimer = 0;
    this.emitHud();
  }

  private updateBusted(dt: number): void {
    this.bustedTimer += dt;

    // Smoothly pull player car over toward the right shoulder and slow down to 0
    this.speed = Math.max(0, this.speed - 22 * dt);
    const forwardDist = this.speed * dt;
    if (forwardDist > 0) {
      this.scrollWorld(forwardDist);
      this.spinPlayerWheels(forwardDist);
    }
    this.updatePedestrians(dt, forwardDist);

    const playerStopX = 3.2;
    this.playerX += (playerStopX - this.playerX) * Math.min(1, dt * 2.4);
    if (this.playerCar) {
      this.playerCar.root.position.set(this.playerX, 0, 0);
      this.playerCar.bodyTilt.rotation.y += (0.04 - this.playerCar.bodyTilt.rotation.y) * Math.min(1, dt * 3);
      this.playerCar.bodyTilt.rotation.z *= Math.max(0, 1 - dt * 5);
      this.playerCar.bodyTilt.rotation.x *= Math.max(0, 1 - dt * 5);
    }

    // Pull Dodge Challenger Police car ahead & angled diagonally (~20°) blocking the player's hood
    const policeTargetX = 2.0;
    const policeTargetZ = -5.6;
    const policeTargetYaw = -0.36; // diagonal roadblock angle framing the front bumper
    this.policeX += (policeTargetX - this.policeX) * Math.min(1, dt * 2.6);
    this.policeRelZ += (policeTargetZ - this.policeRelZ) * Math.min(1, dt * 2.4);
    this.policeYaw += (policeTargetYaw - this.policeYaw) * Math.min(1, dt * 2.6);

    if (this.policeCar) {
      this.policeCar.root.position.set(this.policeX, 0, this.policeRelZ);
      this.policeCar.bodyTilt.rotation.set(0, this.policeYaw, 0);
      this.policeCar.spinWheels(this.speed * dt * 0.6);
      this.policeCar.updateStrobe(this.elapsedTime, 1.3);
      this.policeCar.root.visible = true;
    }

    // Keep siren softly pulsing on idle strobe
    this.audio.updatePoliceSiren(6, true, true);

    // Clear traffic softly away from the arrest scene
    for (const t of this.trafficPool) {
      if (!t.active) continue;
      const effSpeed = t.speed + t.speedBoost;
      t.z += (this.speed - effSpeed) * dt;
      if (t.z > TRAFFIC_DESPAWN_Z || t.z < TRAFFIC_SPAWN_MAX_Z - 40) {
        t.active = false;
        t.car.root.visible = false;
        continue;
      }
      t.car.root.position.set(t.x, 0, t.z);
      for (const w of t.car.wheelSpinPivots) {
        w.pivot.rotation.x += t.car.wheelSpinDir * ((effSpeed * dt) / w.radius);
      }
    }

    // Animate YPX Police Officer walking from police door right up to player's driver window!
    if (this.policeOfficer) {
      if (this.bustedTimer >= 0.75 && this.bustedOfficerPhase === "hidden") {
        this.bustedOfficerPhase = "walking";
        this.bustedOfficerPos.set(this.policeX - 1.35, 0, this.policeRelZ + 0.6);
        this.policeOfficer.root.position.copy(this.bustedOfficerPos);
        this.policeOfficer.root.visible = true;
        this.policeOfficer.setWalking(true);
      }

      if (this.bustedOfficerPhase === "walking") {
        const targetX = this.playerX - 1.38;
        const targetZ = 0.08;
        const dx = targetX - this.bustedOfficerPos.x;
        const dz = targetZ - this.bustedOfficerPos.z;
        const dist = Math.hypot(dx, dz);

        if (dist > 0.14) {
          const walkSpeed = 2.65;
          const step = Math.min(dist, walkSpeed * dt);
          this.bustedOfficerPos.x += (dx / dist) * step;
          this.bustedOfficerPos.z += (dz / dist) * step;
          this.policeOfficer.root.position.copy(this.bustedOfficerPos);
          // Raw pedestrian model faces +Z, so atan2(dx, dz) turns officer directly along walk path
          this.policeOfficer.root.rotation.y = Math.atan2(dx, dz);
          this.policeOfficer.mixer.update(dt);
        } else {
          this.bustedOfficerPhase = "stopped";
          this.policeOfficer.setWalking(false);
          // Turn smoothly to face the player's driver window (+X)
          this.policeOfficer.root.rotation.y = Math.PI / 2;
          // Trigger native Uzbek arrest voice clip right when officer reaches driver window!
          this.policeWarningText = this.audio.playPoliceBusted();
          this.policeWarningVisibleTimer = 6.0;
          this.emitHud();
        }
      } else if (this.bustedOfficerPhase === "stopped") {
        // Keep standing right beside driver window
        this.policeOfficer.root.position.set(this.playerX - 1.38, 0, 0.08);
        this.policeOfficer.root.rotation.y = Math.PI / 2;
      }
    }

    // Cinematic low side-quarter camera framing player car, officer & flashing Dodge roadblock!
    const portraitBlend = this.getPortraitBlend(this.camera.aspect);
    const camTargetX = this.playerX - 4.7 - portraitBlend * 1.4;
    const camTargetY = 2.05 + portraitBlend * 0.65;
    const camTargetZ = 3.2 + portraitBlend * 1.8;
    this.camera.position.lerp(
      this.tmpVec.set(camTargetX, camTargetY, camTargetZ),
      Math.min(1, dt * 2.2)
    );
    this.camera.lookAt(
      THREE.MathUtils.lerp(this.playerX, this.policeX, 0.35),
      0.92,
      THREE.MathUtils.lerp(0, this.policeRelZ, 0.42)
    );

    // Reveal the sleek "QO'LGA TUSHDINGIZ!" overlay card after officer speaks (~4.8s total)
    if (this.bustedTimer >= 4.8 && !this.bustedOverlayReady) {
      this.bustedOverlayReady = true;
      this.emitHud();
    }
  }

  private updatePlaying(dt: number): void {
    if (this.mode === "race") {
      this.raceTimeSec += dt;
      if (this.goBannerTimer > 0) {
        this.goBannerTimer = Math.max(0, this.goBannerTimer - dt);
      }
    }
    // Combo decay timer
    if (this.combo > 1) {
      this.comboTimeLeft -= dt;
      if (this.comboTimeLeft <= 0) {
        this.combo = 1;
        this.comboTimeLeft = 0;
      }
    }

    // Engine upgrade stats
    const engineSpec = ENGINE_UPGRADES[this.tuning.engineLevel];

    // Nitro logic (braking cancels nitro so brake always wins cleanly)
    const braking = this.input.down;
    const wantNitro = this.input.nitro && !braking && this.nitro > 2;
    this.isNitroActive = wantNitro;
    if (this.isNitroActive) {
      this.nitro = Math.max(0, this.nitro - NITRO_DRAIN_PER_SEC * engineSpec.nitroDrainMultiplier * dt);
    } else {
      this.nitro = Math.min(100, this.nitro + NITRO_REFILL_PER_SEC * dt);
    }

    // True manual throttle physics: ZERO auto-acceleration when gas is not held (unless AVTO-GAZ is ON)
    const difficultyBoost = Math.min(12, this.distanceM * 0.0022);
    const baseMax = engineSpec.maxSpeedMps + difficultyBoost;
    const targetMax = this.isNitroActive
      ? engineSpec.nitroMaxSpeedMps + difficultyBoost * 0.6
      : baseMax;

    const gasPressed = this.input.up || (this.autoGas && !braking);
    if (this.isNitroActive) {
      this.speed += (targetMax - this.speed) * Math.min(1, dt * 3.4 * engineSpec.nitroAccelMultiplier);
    } else if (braking) {
      this.speed -= BRAKE_DECEL_MPS2 * dt;
    } else if (gasPressed) {
      this.speed += THROTTLE_ACCEL_MPS2 * engineSpec.accelMultiplier * dt;
    } else {
      // Natural coasting rolling + aerodynamic drag all the way down to 0 KM/H
      const drag = COAST_DRAG_MPS2 + this.speed * COAST_DRAG_LINEAR;
      this.speed -= drag * dt;
    }
    this.speed = Math.max(MIN_SPEED_MPS, Math.min(targetMax, this.speed));
    if (this.speed < 0.08 && !gasPressed && !this.isNitroActive) {
      this.speed = 0;
    }

    // Scale lateral steering smoothly with forward speed so a stopped car does not crab sideways
    const steerInput = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    const steerSpeedScale = Math.min(1, this.speed / 12);
    const lateralResponsiveness =
      steerSpeedScale * (11.2 + Math.min(4.2, Math.max(0, this.speed - 20) * 0.08));
    const targetVelX = steerInput * lateralResponsiveness;
    this.playerVelX += (targetVelX - this.playerVelX) * Math.min(1, dt * 13);
    if (this.speed === 0 && Math.abs(this.playerVelX) < 0.05) {
      this.playerVelX = 0;
    }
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
      // Slight squat under nitro boost / hard accel, slight nose dive under braking
      const targetPitch = this.isNitroActive
        ? 0.018
        : braking && this.speed > 0.2
        ? -0.028
        : gasPressed && this.speed < baseMax * 0.92
        ? 0.01
        : 0;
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

      // Subtle red brake-light glow bounce on asphalt right behind player bumper when braking
      if (braking) {
        this.brakeBounceLight.position.set(this.playerX, 0.62, this.playerCar.size.z * 0.5 + 0.35);
        this.brakeBounceLight.intensity = this.weather === "rainy" ? 16.5 : 10.5;
      } else {
        this.brakeBounceLight.intensity = 0;
      }
    }

    const forwardDist = this.speed * dt;
    if (forwardDist > 0) {
      this.distanceM += forwardDist;
      // Score only grows while the car is actually driving
      this.score += forwardDist * (0.45 + (this.speed / engineSpec.maxSpeedMps) * 0.55) * (this.isNitroActive ? 1.5 : 1);
      this.scrollWorld(forwardDist);
      this.spinPlayerWheels(forwardDist);
    }
    if (this.mode === "race") {
      const curKmh = this.speed * SPEED_TO_KMH;
      if (curKmh > this.raceTopSpeedKmh) this.raceTopSpeedKmh = curKmh;
    }
    // Pedestrians and traffic keep moving naturally even when player is stopped at 0 KM/H!
    this.updatePedestrians(dt, forwardDist);
    this.updateTraffic(dt);

    // Update Race Mode Rival AI, Start/Finish track props, Finish check & 2D marker projection
    if (this.mode === "race") {
      this.updateRivalAI(dt);
      this.updateRaceTrackProps();
      if (this.distanceM >= RACE_DISTANCE_M || this.rivalDistanceM >= RACE_DISTANCE_M) {
        const playerWon = this.distanceM >= RACE_DISTANCE_M && this.distanceM >= this.rivalDistanceM;
        this.finishRace(playerWon ? "win" : "lose_finish");
        return;
      }
    } else if (this.mode === "police") {
      this.updatePoliceAI(dt);
      if ((this.phase as GamePhase) === "busted") return;
    }

    // Update engine audio (settles cleanly to calm low idle purr at 0 KM/H)
    const audioSpeedRatio = Math.max(0, Math.min(1, this.speed / engineSpec.maxSpeedMps));
    this.audio.updateEngine(audioSpeedRatio, true, this.isNitroActive);

    // Adaptive chase camera FOV & pullback (rests cleanly at baseFov when stopped)
    const portraitBlend = this.getPortraitBlend(this.camera.aspect);
    const baseFov = this.computeBasePlayingFov(this.camera.aspect);
    const speedRatio = Math.max(0, this.speed / engineSpec.maxSpeedMps);
    const targetFov = baseFov + speedRatio * (11 - portraitBlend * 3) + (this.isNitroActive ? 14 - portraitBlend * 6 : 0);
    this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 6);
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();

    const shakeMag = this.cameraShake + (this.isNitroActive ? 0.032 : 0);
    const sx = (Math.random() - 0.5) * shakeMag;
    const sy = (Math.random() - 0.5) * shakeMag;
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.5);

    const desiredCamX = this.playerX * (0.72 + portraitBlend * 0.08) + sx;
    const desiredCamY = 2.75 + portraitBlend * 0.85 + (this.isNitroActive ? -0.18 : 0) + sy;
    const desiredCamZ = 6.9 + portraitBlend * 2.2 + (this.isNitroActive ? 0.85 : 0);
    this.camera.position.x += (desiredCamX - this.camera.position.x) * Math.min(1, dt * 10);
    this.camera.position.y += (desiredCamY - this.camera.position.y) * Math.min(1, dt * 8);
    this.camera.position.z += (desiredCamZ - this.camera.position.z) * Math.min(1, dt * 8);
    this.camera.lookAt(this.playerX * 0.88, 1.05 + portraitBlend * 0.25, -16 - portraitBlend * 4);

    if (this.mode === "race") {
      this.computeRivalMarker();
    }
  }

  private updateCrashing(dt: number): void {
    this.crashRealTime += dt;
    this.crashFlash = Math.max(0, this.crashFlash - dt * 2.6);

    // Punchy brief hit-stop (~0.06s), then smooth slow-motion ramp from 0.35 -> 0.88 over ~0.9s
    let timeScale = 0.88;
    if (this.crashRealTime < 0.06) {
      timeScale = 0.04;
    } else if (this.crashRealTime < 0.96) {
      const u = (this.crashRealTime - 0.06) / 0.9;
      const eased = 1 - (1 - u) * (1 - u);
      timeScale = 0.35 + eased * 0.53;
    }
    const simDt = dt * timeScale;

    // 1. Player car slides forward with momentum while rapidly decelerating
    this.speed = Math.max(0, this.speed - 21 * simDt);
    const forwardDist = this.speed * simDt;
    this.scrollWorld(forwardDist);
    this.updatePedestrians(simDt, forwardDist);
    this.spinPlayerWheels(forwardDist * 0.72); // partially locked wheels skidding

    // Player lateral push & containment
    this.playerX += this.playerCrashVx * simDt;
    this.playerCrashVx *= Math.max(0, 1 - 3.1 * simDt);
    if (this.playerX < -PLAYER_MAX_X) {
      this.playerX = -PLAYER_MAX_X;
      this.playerCrashVx = Math.abs(this.playerCrashVx) * 0.45;
      this.triggerSparkBurst(-PLAYER_MAX_X - 0.5, 0.5, 0, 10, 11);
    } else if (this.playerX > PLAYER_MAX_X) {
      this.playerX = PLAYER_MAX_X;
      this.playerCrashVx = -Math.abs(this.playerCrashVx) * 0.45;
      this.triggerSparkBurst(PLAYER_MAX_X + 0.5, 0.5, 0, 10, 11);
    }

    // Player nose dip, body roll, and gentle fishtail yaw as it skids to a stop
    this.playerCrashPitch += (0 - this.playerCrashPitch) * Math.min(1, simDt * 3.8);
    this.playerCrashRoll += (0 - this.playerCrashRoll) * Math.min(1, simDt * 3.2);
    this.playerCrashYaw += (this.playerCrashYawTarget - this.playerCrashYaw) * Math.min(1, simDt * 4.5);

    if (this.playerCar) {
      this.playerCar.root.position.x = this.playerX;
      this.playerCar.bodyTilt.rotation.x = this.playerCrashPitch;
      this.playerCar.bodyTilt.rotation.z = this.playerCrashRoll;
      this.playerCar.bodyTilt.rotation.y = this.playerCrashYaw;
      this.playerCar.nitroFlames.visible = false;
    }

    // 2. Hit traffic car shoots forward ahead of the player, spins, hops, and bounces off guardrails
    if (this.hitActor && this.hitActor.active) {
      const ha = this.hitActor;
      this.hitCrashGuardrailCooldown = Math.max(0, this.hitCrashGuardrailCooldown - dt);

      // Decelerate hit car smoothly via skid friction, staying ahead of player on impact
      this.hitCrashFwdSpeed = Math.max(0, this.hitCrashFwdSpeed - 12.5 * simDt);
      const relZ = (this.speed - this.hitCrashFwdSpeed) * simDt;
      ha.z += relZ;

      ha.x += this.hitCrashVx * simDt;
      this.hitCrashVx *= Math.max(0, 1 - 1.65 * simDt);

      // Guardrail bounce with burst of sparks and subtle metallic clank
      const railLimit = PLAYER_MAX_X + 0.1;
      if (ha.x < -railLimit) {
        ha.x = -railLimit;
        this.hitCrashVx = Math.max(3.2, Math.abs(this.hitCrashVx) * 0.6);
        this.hitCrashYawVel = -this.hitCrashYawVel * 0.65;
        this.hitCrashRoll += 0.14;
        if (this.hitCrashGuardrailCooldown <= 0) {
          this.hitCrashGuardrailCooldown = 0.25;
          this.cameraShake = Math.max(this.cameraShake, 0.26);
          this.triggerSparkBurst(-railLimit - 0.5, 0.65, ha.z, 26, 15);
          this.audio.playGuardrailBounce();
        }
      } else if (ha.x > railLimit) {
        ha.x = railLimit;
        this.hitCrashVx = -Math.max(3.2, Math.abs(this.hitCrashVx) * 0.6);
        this.hitCrashYawVel = -this.hitCrashYawVel * 0.65;
        this.hitCrashRoll -= 0.14;
        if (this.hitCrashGuardrailCooldown <= 0) {
          this.hitCrashGuardrailCooldown = 0.25;
          this.cameraShake = Math.max(this.cameraShake, 0.26);
          this.triggerSparkBurst(railLimit + 0.5, 0.65, ha.z, 26, 15);
          this.audio.playGuardrailBounce();
        }
      }

      // Vertical hop + damped landing bounce
      this.hitCrashVy -= 18 * simDt;
      this.hitCrashY += this.hitCrashVy * simDt;
      if (this.hitCrashY <= 0) {
        this.hitCrashY = 0;
        if (Math.abs(this.hitCrashVy) > 1.2) {
          this.hitCrashVy = -this.hitCrashVy * 0.34;
          this.hitCrashPitch *= 0.65;
          this.triggerSparkBurst(ha.x, 0.15, ha.z, 8, 9);
        } else {
          this.hitCrashVy = 0;
        }
      }

      // Spinning yaw + damped pitch/roll bounce
      this.hitCrashYaw += this.hitCrashYawVel * simDt;
      this.hitCrashYawVel *= Math.max(0, 1 - 1.45 * simDt);
      this.hitCrashPitch *= Math.max(0, 1 - 3.6 * simDt);
      this.hitCrashRoll *= Math.max(0, 1 - 3.2 * simDt);

      ha.car.root.position.set(ha.x, this.hitCrashY, ha.z);
      ha.car.root.rotation.set(this.hitCrashPitch, this.hitCrashYaw, this.hitCrashRoll);

      for (const w of ha.car.wheelSpinPivots) {
        const spinFactor = ha.car.kind === "truck" ? 0.9 : 0.6;
        w.pivot.rotation.x += ha.car.wheelSpinDir * ((this.hitCrashFwdSpeed * simDt * spinFactor) / w.radius);
      }
    }

    // 3. Keep other active traffic cars gliding along naturally (avoid frozen world)
    for (const t of this.trafficPool) {
      if (!t.active || t === this.hitActor) continue;
      const effSpeed = t.speed + t.speedBoost;
      t.z += (this.speed - effSpeed) * simDt;
      if (t.z > TRAFFIC_DESPAWN_Z || t.z < TRAFFIC_SPAWN_MAX_Z - 40) {
        t.active = false;
        t.car.root.visible = false;
        continue;
      }
      t.car.root.position.set(t.x, 0, t.z);
      for (const w of t.car.wheelSpinPivots) {
        w.pivot.rotation.x += t.car.wheelSpinDir * ((effSpeed * simDt) / w.radius);
      }
    }

    // Keep Rival Lamborghini driving forward naturally past the crash in Race Mode
    if (this.mode === "race" && this.rivalCar) {
      this.distanceM += forwardDist;
      this.rivalDistanceM += this.rivalSpeed * simDt;
      const rivalRelZ = -(this.rivalDistanceM - this.distanceM);
      this.rivalCar.root.position.set(this.rivalX, 0, rivalRelZ);
      this.rivalCar.spinWheels(this.rivalSpeed * simDt);
      this.rivalCar.root.visible = rivalRelZ > -360 && rivalRelZ < 75;
      this.updateRaceTrackProps();
    }

    // Keep Police Dodge flashing lights and rolling closer in Police Mode crash
    if (this.mode === "police" && this.policeCar) {
      this.policeCar.updateStrobe(this.elapsedTime, 1.2);
      const targetZ = 6.2;
      this.policeRelZ += (targetZ - this.policeRelZ) * Math.min(1, simDt * 2.2);
      this.policeCar.root.position.set(this.policeX, 0, this.policeRelZ);
      this.policeCar.spinWheels(this.speed * simDt * 0.65);
    }

    // 4. Rising hood smoke & tire skid smoke while both cars slide
    this.smokeEmitAcc += dt;
    if (this.smokeEmitAcc >= 0.055) {
      this.smokeEmitAcc = 0;
      // Player hood smoke
      this.emitSmokePuff(
        this.playerX + (Math.random() - 0.5) * 0.9,
        0.72,
        -1.35 + (Math.random() - 0.5) * 0.5,
        (Math.random() - 0.5) * 1.4,
        1.8 + Math.random() * 1.2,
        this.speed * 0.25,
        1.15
      );
      // Player rear tire skid smoke
      if (this.speed > 4) {
        this.emitSmokePuff(
          this.playerX + (Math.random() < 0.5 ? -0.75 : 0.75),
          0.18,
          1.45,
          -this.playerCrashVx * 0.25 + (Math.random() - 0.5) * 0.8,
          0.55 + Math.random() * 0.5,
          this.speed * 0.3,
          0.8
        );
      }
      // Hit traffic car skid / impact smoke
      if (this.hitActor && this.hitActor.active && this.hitCrashFwdSpeed > 3) {
        const smokeZ =
          this.hitActor.car.kind === "truck"
            ? this.hitActor.z + this.hitActor.car.halfLength * 0.85
            : this.hitActor.z + 1.2;
        this.emitSmokePuff(
          this.hitActor.x + (Math.random() - 0.5) * 1.0,
          0.25 + this.hitCrashY,
          smokeZ,
          -this.hitCrashVx * 0.2 + (Math.random() - 0.5) * 1.0,
          0.9 + Math.random() * 0.8,
          (this.speed - this.hitCrashFwdSpeed) * 0.3,
          0.9
        );
      }
    }

    // 5. Cinematic crash camera: strong decaying shake, higher/side pullback, relaxed FOV
    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.55);
    const sx = (Math.random() - 0.5) * this.cameraShake;
    const sy = (Math.random() - 0.5) * this.cameraShake;

    const targetFov = 55;
    this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 3.5);
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();

    const sideSign = -this.crashSide; // drift slightly opposite the hit car for dramatic framing
    const camTargetX = this.playerX + sideSign * (2.6 + Math.min(2.0, this.crashRealTime * 1.1)) + sx;
    const camTargetY = 3.55 + Math.min(0.65, this.crashRealTime * 0.4) + sy;
    const camTargetZ = 8.4 + Math.min(1.6, this.crashRealTime * 0.9);
    this.camera.position.lerp(this.tmpVec.set(camTargetX, camTargetY, camTargetZ), Math.min(1, dt * 3.2));

    // Look slightly ahead of the player so the spinning hit car shooting forward stays clearly in frame!
    const lookX = this.hitActor ? THREE.MathUtils.lerp(this.playerX, this.hitActor.x, 0.35) : this.playerX;
    const lookZ = this.hitActor ? Math.max(-22, THREE.MathUtils.lerp(-2, this.hitActor.z, 0.45)) : -8;
    this.camera.lookAt(lookX, 0.85, lookZ);

    // Transition cleanly to Game Over screen after ~2.0 seconds of crash drama
    if (this.crashRealTime >= 2.0) {
      this.phase = "gameover";
      this.crashTimer = 0;
      this.crashFlash = 0;
      this.emitHud();
    }
  }

  private updateGameOver(dt: number): void {
    this.crashTimer += dt;
    this.speed = Math.max(0, this.speed - 24 * dt);
    const overScroll = this.speed * dt;
    this.scrollWorld(overScroll);
    this.updatePedestrians(dt, overScroll);
    this.spinPlayerWheels(overScroll * 0.7);

    // Keep hit traffic car drifting softly to rest in the background
    if (this.hitActor && this.hitActor.active) {
      this.hitCrashFwdSpeed = Math.max(0, this.hitCrashFwdSpeed - 12 * dt);
      this.hitActor.z += (this.speed - this.hitCrashFwdSpeed) * dt;
      this.hitActor.x += this.hitCrashVx * dt;
      this.hitCrashVx *= Math.max(0, 1 - 2.2 * dt);
      this.hitCrashYaw += this.hitCrashYawVel * dt;
      this.hitCrashYawVel *= Math.max(0, 1 - 2.2 * dt);
      this.hitActor.car.root.position.set(this.hitActor.x, 0, this.hitActor.z);
      this.hitActor.car.root.rotation.y = this.hitCrashYaw;
    }

    // Gentle continuing smoke from player hood
    this.smokeEmitAcc += dt;
    if (this.smokeEmitAcc >= 0.14) {
      this.smokeEmitAcc = 0;
      this.emitSmokePuff(
        this.playerX + (Math.random() - 0.5) * 0.7,
        0.72,
        -1.35,
        (Math.random() - 0.5) * 0.9,
        1.7 + Math.random() * 0.8,
        0,
        1.3
      );
    }

    // Smooth slow orbit around the wrecked Lamborghini
    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.6);
    const sx = (Math.random() - 0.5) * this.cameraShake;
    const sy = (Math.random() - 0.5) * this.cameraShake;

    const targetX = this.playerX + Math.sin(this.crashTimer * 0.42 + this.crashSide * 0.8) * 5.2 + sx;
    const targetY = 3.4 + sy;
    const targetZ = 8.9;
    this.camera.position.lerp(this.tmpVec.set(targetX, targetY, targetZ), Math.min(1, dt * 2.4));
    this.camera.lookAt(this.playerX, 0.85, -2.5);
  }

  private initRoadsideBenchesAndTrashcans(props: EnvironmentPropTemplates): void {
    this.benchPairs = [];
    const sides: (-1 | 1)[] = [-1, 1];
    for (const side of sides) {
      // Stagger left and right starting Z so sides never mirror symmetrically
      let cursorZ = side === -1 ? -22 : -76;
      for (let i = 0; i < BENCH_PAIRS_PER_SIDE; i++) {
        const group = createBenchTrashcanPair(props.bench, props.trashcan, side);
        group.position.set(side * BENCH_OFFSET_X, SIDEWALK_TOP_Y, cursorZ);
        this.scene.add(group);
        this.benchPairs.push({ group, side, z: cursorZ });
        const gap =
          BENCH_SPACING_MIN + Math.random() * (BENCH_SPACING_MAX - BENCH_SPACING_MIN);
        cursorZ -= gap;
      }
    }
  }

  private pickPedestrianLaneX(side: -1 | 1, dirZ: -1 | 1): number {
    // Separate forward (-Z) and oncoming (+Z) pedestrians cleanly into two sidewalk sub-lanes
    const laneBase = dirZ === -1 ? PEDESTRIAN_LANE_INNER_X : PEDESTRIAN_LANE_OUTER_X;
    const jitter = (Math.random() - 0.5) * 0.36;
    return side * (laneBase + jitter);
  }

  private initPedestrians(props: EnvironmentPropTemplates): void {
    this.pedestrians = [];
    const sides: (-1 | 1)[] = [-1, 1];
    const span = Math.abs(PEDESTRIAN_SPAWN_AHEAD_MAX_Z) + 18;
    const step = span / Math.max(1, PEDESTRIANS_PER_SIDE);

    for (const side of sides) {
      // Stagger initial pedestrian placement across left vs right sidewalks
      const startOffset = side === -1 ? -10 : -24;
      for (let i = 0; i < PEDESTRIANS_PER_SIDE; i++) {
        const dirZ: -1 | 1 = (i + (side === 1 ? 1 : 0)) % 2 === 0 ? -1 : 1;
        const instance = createPedestrianInstance(props.pedestrian, dirZ);
        const x = this.pickPedestrianLaneX(side, dirZ);
        const z = startOffset - i * step + (Math.random() - 0.5) * 9;
        const walkSpeed =
          PEDESTRIAN_WALK_SPEED_MIN +
          Math.random() * (PEDESTRIAN_WALK_SPEED_MAX - PEDESTRIAN_WALK_SPEED_MIN);

        instance.root.position.set(x, SIDEWALK_TOP_Y, z);
        this.scene.add(instance.root);
        this.pedestrians.push({ instance, side, dirZ, x, z, walkSpeed });
      }
    }
  }

  private findSafePedestrianRespawnZ(actor: PedestrianActor): number {
    let candidate =
      PEDESTRIAN_SPAWN_AHEAD_MIN_Z +
      Math.random() * (PEDESTRIAN_SPAWN_AHEAD_MAX_Z - PEDESTRIAN_SPAWN_AHEAD_MIN_Z);

    for (let attempt = 0; attempt < 8; attempt++) {
      const tooClose = this.pedestrians.some(
        (other) =>
          other !== actor &&
          other.side === actor.side &&
          Math.abs(other.z - candidate) < PEDESTRIAN_MIN_SPACING_Z
      );
      if (!tooClose) return candidate;
      candidate -= PEDESTRIAN_MIN_SPACING_Z * (0.8 + Math.random() * 0.6);
    }
    return candidate;
  }

  private updatePedestrians(dt: number, scrollDist: number): void {
    if (this.pedestrians.length === 0) return;

    for (const actor of this.pedestrians) {
      actor.instance.mixer.update(dt);
      // Highway scrolls +scrollDist toward camera (+Z);
      // dirZ = +1 walks toward camera (+Z), dirZ = -1 walks forward down highway (-Z)
      actor.z += scrollDist + actor.dirZ * actor.walkSpeed * dt;

      if (
        actor.z > PEDESTRIAN_RECYCLE_BEHIND_Z ||
        actor.z < PEDESTRIAN_SPAWN_AHEAD_MAX_Z - 60
      ) {
        actor.z = this.findSafePedestrianRespawnZ(actor);
        actor.dirZ = Math.random() < 0.5 ? -1 : 1;
        actor.x = this.pickPedestrianLaneX(actor.side, actor.dirZ);
        actor.walkSpeed =
          PEDESTRIAN_WALK_SPEED_MIN +
          Math.random() * (PEDESTRIAN_WALK_SPEED_MAX - PEDESTRIAN_WALK_SPEED_MIN);
        actor.instance.setFacingDirection(actor.dirZ);
        actor.instance.randomizeAppearance();
        if (actor.instance.action) {
          actor.instance.action.timeScale = 0.85 + Math.random() * 0.35;
        }
      }

      actor.instance.root.position.set(actor.x, SIDEWALK_TOP_Y, actor.z);
    }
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

    // Recycle sparse roadside bench + trashcan pairs with fresh staggered spacing per side
    if (this.benchPairs.length > 0) {
      for (const pair of this.benchPairs) {
        pair.z += dist;
        if (pair.z > BENCH_RECYCLE_BEHIND_Z) {
          let furthestZ = pair.z;
          for (const other of this.benchPairs) {
            if (other.side === pair.side && other !== pair && other.z < furthestZ) {
              furthestZ = other.z;
            }
          }
          const gap =
            BENCH_SPACING_MIN + Math.random() * (BENCH_SPACING_MAX - BENCH_SPACING_MIN);
          pair.z = Math.min(furthestZ, -220) - gap;
        }
        pair.group.position.z = pair.z;
      }
    }
  }

  private spinPlayerWheels(dist: number): void {
    if (!this.playerCar) return;
    this.playerCar.spinWheels(dist);
  }

  private updateTraffic(dt: number): void {
    // Dynamic spawn pacing increases smoothly with distance
    const paceFactor = Math.max(0.42, 1.0 - this.distanceM * 0.00018);
    this.spawnCooldown -= dt;
    if (this.spawnCooldown <= 0) {
      this.spawnTrafficCar();
      this.spawnCooldown = (0.58 + Math.random() * 0.58) * paceFactor;
    }

    // Re-trigger horn check smoothly if player holds H / horn button approaching a car
    if (this.isHornActive) {
      this.hornRetriggerTimer -= dt;
      if (this.hornRetriggerTimer <= 0) {
        this.hornRetriggerTimer = 0.32;
        this.notifyTrafficOfHorn();
      }
    }

    const pHalfW = this.playerCar ? this.playerCar.size.x * 0.45 : 0.86;
    const pHalfL = this.playerCar ? this.playerCar.size.z * 0.455 : 2.05;

    // Track nearest blinking traffic vehicle for one subtle shared asphalt bounce light
    let nearestBlinkActor: TrafficActor | null = null;
    let nearestBlinkDist = 48;
    let nearestBlinkSideX = 0;
    const blinkCycleSec = 0.36; // ~2.78 Hz authentic turn-signal cadence

    for (const t of this.trafficPool) {
      if (!t.active) continue;
      const isTruck = t.car.kind === "truck";
      // Dynamic per-vehicle hitbox using real normalized Box3 dimensions (slight forgiving bevel)
      const tHalfW = t.car.halfWidth * (isTruck ? 0.94 : 0.92);
      const tHalfL = t.car.halfLength * (isTruck ? 0.97 : 0.95);

      // Decay reaction cooldown & temporary hazard speed nudge
      if (t.reactCooldown > 0) t.reactCooldown = Math.max(0, t.reactCooldown - dt);
      if (t.speedBoost > 0) t.speedBoost = Math.max(0, t.speedBoost - dt * 2.2);

      // Update lane-change AI maneuver with natural reaction delay & smooth yaw
      let targetYaw = 0;
      if (t.targetLaneIndex !== t.laneIndex) {
        if (t.laneChangeDelay > 0) {
          t.laneChangeDelay -= dt;
        } else {
          t.laneChangeProgress = Math.min(1, t.laneChangeProgress + dt / t.laneChangeDuration);
          const p = t.laneChangeProgress;
          // Smoothstep ease-in-out
          const eased = p * p * (3 - 2 * p);
          const targetX = LANE_CENTERS[t.targetLaneIndex];
          t.x = t.laneChangeStartX + (targetX - t.laneChangeStartX) * eased;

          // Gentler steering yaw for heavy semi-trucks vs nimble sedans
          const dir = targetX > t.laneChangeStartX ? -1 : 1; // +rotation.y turns left (-X) in -Z-facing space
          const maxYaw = isTruck ? 0.068 : 0.145;
          targetYaw = dir * Math.sin(p * Math.PI) * maxYaw;

          if (p >= 1) {
            t.x = targetX;
            t.laneIndex = t.targetLaneIndex;
            t.laneChangeProgress = 0;
            t.blinkerOffDelay = isTruck ? 0.48 : 0.35; // Keep blinker on briefly after settling in new lane
          }
        }
      } else if (t.blinkerOffDelay > 0) {
        t.blinkerOffDelay -= dt;
        if (t.blinkerOffDelay <= 0 && t.blinker !== "hazard") {
          t.blinker = "none";
        }
      }

      // Update hazard flash timer
      if (t.blinker === "hazard") {
        t.hazardTimeLeft -= dt;
        if (t.hazardTimeLeft <= 0) {
          t.blinker = "none";
        }
      }

      // Update built-in left/right turn signal emissive pulsing
      const isBlinking = t.blinker !== "none";
      if (isBlinking) {
        t.blinkerTimer += dt;
        const lit = Math.floor(t.blinkerTimer / (blinkCycleSec * 0.5)) % 2 === 0;
        const leftOn = lit && (t.blinker === "left" || t.blinker === "hazard");
        const rightOn = lit && (t.blinker === "right" || t.blinker === "hazard");
        this.resetBlinkerSide(t.car.blinkerLeftMat, t.car, leftOn);
        this.resetBlinkerSide(t.car.blinkerRightMat, t.car, rightOn);

        if ((leftOn || rightOn) && t.z < tHalfL + 4 && t.z - tHalfL > -nearestBlinkDist) {
          nearestBlinkActor = t;
          nearestBlinkDist = Math.abs(t.z - tHalfL);
          const sideOffset = isTruck ? t.car.halfWidth * 0.72 : 0.95;
          nearestBlinkSideX = t.blinker === "left" ? -sideOffset : t.blinker === "right" ? sideOffset : 0;
        }
      } else {
        if (t.car.blinkerLeftMat && t.car.blinkerLeftMat.emissiveIntensity !== t.car.restBlinkerEmissiveIntensity) {
          this.resetBlinkerSide(t.car.blinkerLeftMat, t.car, false);
        }
        if (t.car.blinkerRightMat && t.car.blinkerRightMat.emissiveIntensity !== t.car.restBlinkerEmissiveIntensity) {
          this.resetBlinkerSide(t.car.blinkerRightMat, t.car, false);
        }
      }

      const effectiveSpeed = t.speed + t.speedBoost;
      const relSpeed = this.speed - effectiveSpeed;
      t.z += relSpeed * dt;

      if (t.z > TRAFFIC_DESPAWN_Z + (isTruck ? t.car.halfLength : 0) || t.z < TRAFFIC_SPAWN_MAX_Z - 40) {
        t.active = false;
        t.blinker = "none";
        t.car.root.visible = false;
        continue;
      }

      t.car.root.position.set(t.x, 0, t.z);
      t.car.root.rotation.y += (targetYaw - t.car.root.rotation.y) * Math.min(1, dt * (isTruck ? 6.5 : 12));

      // Spin all wheels smoothly based on forward speed and wheel orientation
      const tDist = effectiveSpeed * dt;
      for (const w of t.car.wheelSpinPivots) {
        w.pivot.rotation.x += t.car.wheelSpinDir * (tDist / w.radius);
      }

      // Dynamic per-vehicle collision check against player car
      const dx = Math.abs(this.playerX - t.x);
      const dz = Math.abs(0 - t.z);

      if (dx < pHalfW + tHalfW && dz < pHalfL + tHalfL) {
        this.handleCrash(t);
        return;
      }

      // Near-miss bonus check: passing close laterally past the vehicle (works smoothly for long semi-trucks!)
      if (
        !t.nearMissTriggered &&
        this.speed >= 26 &&
        t.z > 0.6 &&
        t.z < tHalfL + pHalfL + 1.2 &&
        dx < pHalfW + tHalfW + 1.15
      ) {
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

    if (nearestBlinkActor) {
      this.blinkerBounceLight.position.set(
        nearestBlinkActor.x + nearestBlinkSideX,
        0.72,
        nearestBlinkActor.z + nearestBlinkActor.car.halfLength + 0.15
      );
      this.blinkerBounceLight.intensity = 6.5;
    } else {
      this.blinkerBounceLight.intensity = 0;
    }
  }

  private handleCrash(hitActor: TrafficActor): void {
    // Enter cinematic 'crashing' sequence instead of instantly freezing into Game Over
    this.phase = "crashing";
    this.resetInputs();
    this.brakeBounceLight.intensity = 0;
    this.cameraShake = 0.88;
    this.crashTimer = 0;
    this.crashRealTime = 0;
    this.crashFlash = 1.0;
    this.smokeEmitAcc = 0;

    // Horizontal offset determines which side was struck
    const dx = hitActor.x - this.playerX;
    this.crashSide = dx >= 0 ? 1 : -1;
    const impactSpeed = Math.max(24, this.speed);
    const isTruck = hitActor.car.kind === "truck";

    // Player car keeps sliding forward with momentum (stronger rebound off a heavy semi-truck!)
    this.speed = isTruck ? Math.max(11, impactSpeed * 0.48) : Math.max(16, impactSpeed * 0.62);
    this.playerCrashVx = isTruck
      ? -this.crashSide * (5.2 + Math.min(4.2, Math.abs(dx) * 1.6))
      : -this.crashSide * (3.2 + Math.min(3.5, Math.abs(dx) * 1.8));
    this.playerCrashPitch = isTruck ? -0.13 : -0.095; // harder nose dive against heavy trailer
    this.playerCrashRoll = this.crashSide * (isTruck ? 0.22 : 0.16);
    this.playerCrashYaw = this.bodyRoll * 0.5;
    this.playerCrashYawTarget = -this.crashSide * (isTruck ? 0.46 + Math.random() * 0.22 : 0.28 + Math.random() * 0.14);

    // Heavy semi-truck carries huge inertia (smaller knockback, slighter sway, no vertical hop);
    // light sedan shoots forward, hops, and spins out cleanly.
    this.hitActor = hitActor;
    hitActor.blinker = "hazard";
    hitActor.hazardTimeLeft = 2.5;
    hitActor.blinkerTimer = 0;
    if (isTruck) {
      this.hitCrashFwdSpeed = Math.max(hitActor.speed * 0.94, impactSpeed * 0.38);
      this.hitCrashVx = this.crashSide * 1.45;
      this.hitCrashY = 0;
      this.hitCrashVy = 0;
      this.hitCrashYaw = hitActor.car.root.rotation.y;
      this.hitCrashYawVel = -this.crashSide * 0.28;
      this.hitCrashPitch = 0.014;
      this.hitCrashRoll = -this.crashSide * 0.036;
    } else {
      this.hitCrashFwdSpeed = impactSpeed * 0.96 + 15;
      this.hitCrashVx = this.crashSide * (5.6 + Math.min(4.8, (1.8 - Math.abs(dx)) * 2.2 + Math.random() * 2.0));
      this.hitCrashY = 0.08;
      this.hitCrashVy = 3.1 + Math.random() * 1.3;
      this.hitCrashYaw = hitActor.car.root.rotation.y;
      this.hitCrashYawVel = -this.crashSide * (3.6 + Math.random() * 2.2);
      this.hitCrashPitch = 0.11; // rear lift from rear-end shunt
      this.hitCrashRoll = -this.crashSide * 0.2;
    }
    this.hitCrashGuardrailCooldown = 0.1;

    if (this.playerCar) {
      this.playerCar.nitroFlames.visible = false;
    }

    // Burst glowing orange/yellow sparks + initial smoke puffs at exact collision contact point
    const impactX = (this.playerX + hitActor.x) * 0.5;
    const impactZ = isTruck
      ? Math.max(-2.6, Math.min(-1.4, hitActor.z + hitActor.car.halfLength * 0.85))
      : hitActor.z * 0.52;
    this.triggerSparkBurst(impactX, 0.78, impactZ, isTruck ? 76 : 64, 21);
    for (let i = 0; i < 12; i++) {
      this.emitSmokePuff(
        impactX + (Math.random() - 0.5) * 1.4,
        0.55 + Math.random() * 0.6,
        impactZ + (Math.random() - 0.5) * 1.2,
        (Math.random() - 0.5) * 3.8,
        1.4 + Math.random() * 2.2,
        (Math.random() - 0.5) * 3.0,
        1.05 + Math.random() * 0.35
      );
    }

    this.audio.playCrash();
    this.audio.updateEngine(0, false, false);

    if (this.mode === "race") {
      this.raceOutcome = "lose_crash";
      this.raceFinalGapM = Math.round(this.distanceM - this.rivalDistanceM);
      this.goBannerTimer = 0;
      this.rivalMarker = { visible: false, x: 0, y: 0, distanceM: 0 };
      if (this.rivalCar) this.rivalCar.nitroFlames.visible = false;
    } else if (this.mode === "police") {
      this.savePoliceBestDistance();
      this.audio.stopPoliceSiren();
      this.audio.cancelPoliceWarning();
      this.policeWarningText = null;
      this.bustedProgress = 0;
      if (this.policeCar) this.policeCar.updateStrobe(this.elapsedTime, 1.0);
    } else {
      // Persist best score immediately in Endless mode so progress is never lost
      const finalScore = Math.floor(this.score);
      if (finalScore > this.bestScore) {
        this.bestScore = finalScore;
        try {
          window.localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
        } catch {
          // ignore storage errors
        }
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

  private updateSmokeParticles(dt: number): void {
    let anyAlive = false;
    for (let i = 0; i < this.smokeData.length; i++) {
      const p = this.smokeData[i];
      if (p.life >= p.maxLife) {
        this.smokePositions[i * 3 + 1] = -999;
        continue;
      }
      anyAlive = true;
      p.life += dt;
      p.vx *= Math.max(0, 1 - 1.4 * dt);
      p.vz *= Math.max(0, 1 - 1.1 * dt);
      this.smokePositions[i * 3] += p.vx * dt;
      this.smokePositions[i * 3 + 1] += p.vy * dt;
      this.smokePositions[i * 3 + 2] += p.vz * dt;
    }
    (this.smokePoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    if (!anyAlive) {
      this.smokeActive = false;
      this.smokePoints.visible = false;
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    if (this.hornAutoReleaseTimer !== null) {
      window.clearTimeout(this.hornAutoReleaseTimer);
      this.hornAutoReleaseTimer = null;
    }
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("orientationchange", this.handleResize);
    window.visualViewport?.removeEventListener("resize", this.handleResize);
    document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    this.resizeObserver?.disconnect();
    this.audio.dispose();
    if (this.policeCar) {
      this.scene.remove(this.policeCar.root);
      this.policeCar.dispose();
      this.policeCar = null;
    }
    if (this.policeOfficer) {
      this.scene.remove(this.policeOfficer.root);
      this.policeOfficer.dispose();
      this.policeOfficer = null;
    }
    disposeCachedPoliceTemplate();
    if (this.rivalCar) {
      this.scene.remove(this.rivalCar.root);
      this.rivalCar.dispose();
      this.rivalCar = null;
    }
    disposeCachedRivalTemplate();
    if (this.startStripMesh) {
      this.scene.remove(this.startStripMesh);
      this.startStripMesh = null;
    }
    if (this.finishGroup) {
      this.scene.remove(this.finishGroup);
      this.finishGroup = null;
    }
    this.racePropGeos.forEach((g) => g.dispose());
    this.racePropGeos = [];
    this.racePropMats.forEach((m) => m.dispose());
    this.racePropMats = [];
    this.checkeredTex?.dispose();
    this.checkeredTex = null;
    this.finishBannerTex?.dispose();
    this.finishBannerTex = null;
    this.playerCars.forEach((car) => car.dispose());
    this.playerCars.clear();
    this.playerCar = null;
    for (const t of this.trafficPool) {
      this.scene.remove(t.car.root);
      t.car.dispose();
    }
    this.trafficPool = [];
    this.trafficTemplate?.dispose();
    this.trafficTemplate = null;
    this.truckTemplate?.dispose();
    this.truckTemplate = null;
    disposeSharedTrafficShadowTex();
    for (const p of this.pedestrians) {
      this.scene.remove(p.instance.root);
      p.instance.dispose();
    }
    this.pedestrians = [];
    for (const bp of this.benchPairs) {
      this.scene.remove(bp.group);
    }
    this.benchPairs = [];
    this.envPropTemplates?.dispose();
    this.envPropTemplates = null;
    this.roadTextures?.dispose();
    this.sidewalkTextures?.dispose();
    this.roadMat?.dispose();
    this.roadFrostMat?.dispose();
    this.roadStudMat?.dispose();
    this.palmGeos?.dispose();
    this.palmMats?.dispose();
    this.skylineTexSet?.dispose();
    this.skylineMat?.dispose();
    this.tireSprayTex?.dispose();
    this.tireSprayMat?.dispose();
    this.skySystem?.dispose();
    this.postRig?.dispose();
    this.postRig = null;
    if (this.currentEnvRT) {
      this.currentEnvRT.dispose();
      this.currentEnvRT = null;
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
