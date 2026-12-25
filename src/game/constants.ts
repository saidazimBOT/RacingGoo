import {
  CarPlateConfig,
  GraphicsPreset,
  GraphicsSettings,
  PlayerCarConfig,
  PlayerCarId,
  WeatherMode,
} from "./types";

export const LANE_WIDTH = 3.6;
export const NUM_LANES = 4;
export const ROAD_WIDTH = LANE_WIDTH * NUM_LANES; // 14.4m
export const ROAD_SHOULDER = 1.4;
export const TOTAL_ASPHALT_WIDTH = ROAD_WIDTH + ROAD_SHOULDER * 2; // 17.2m
export const SIDEWALK_WIDTH = 6.5;

// Lane center X coordinates from left (-X) to right (+X)
export const LANE_CENTERS: readonly number[] = [-5.4, -1.8, 1.8, 5.4];
export const PLAYER_MAX_X = ROAD_WIDTH / 2 - 1.05; // keep car inside guardrails

// Pooling & endless segment constants
export const SEGMENT_LENGTH = 50;
export const SEGMENT_COUNT = 12; // 600m visible highway
export const RECYCLE_BEHIND_Z = 65;

// Target normalized car length (real-world ~4.5m)
export const CAR_TARGET_LENGTH = 4.5;

// Speed & physics (units: world meters per second)
export const MIN_SPEED_MPS = 0; // true manual throttle: car stops completely at 0 km/h
export const CRUISE_SPEED_MPS = 28; // ~100 km/h reference speed
export const MAX_SPEED_MPS = 68; // ~245 km/h
export const NITRO_MAX_SPEED_MPS = 92; // ~331 km/h
export const SPEED_TO_KMH = 3.6;

// Manual throttle & braking physics (m/s²)
export const THROTTLE_ACCEL_MPS2 = 28;
export const COAST_DRAG_MPS2 = 12.5; // natural rolling/aero drag when off throttle
export const COAST_DRAG_LINEAR = 0.28; // stronger aero drag at high speed
export const BRAKE_DECEL_MPS2 = 46; // strong braking down to 0 km/h

export const NITRO_DRAIN_PER_SEC = 34;
export const NITRO_REFILL_PER_SEC = 10;
export const NITRO_NEAR_MISS_BONUS = 22;

// Traffic pool
export const TRAFFIC_POOL_SIZE = 16;
export const TRAFFIC_MIN_SPEED = 16;
export const TRAFFIC_MAX_SPEED = 32;
export const TRAFFIC_SPAWN_MIN_Z = -190;
export const TRAFFIC_SPAWN_MAX_Z = -340;
export const TRAFFIC_DESPAWN_Z = 35;

// Sparse AI semi-truck ("Fura") config
export const TRUCK_MODEL_PATH = "/models/truck.glb";
export const TRUCK_YAW_OFFSET = Math.PI; // cab faces -Z forward, cargo trailer trails toward +Z
export const TRUCK_TARGET_LENGTH = 10.5;
export const TRUCK_MAX_WIDTH = 2.68; // fits cleanly inside 3.6m lane with comfortable side clearance
export const MAX_ACTIVE_TRUCKS = 2;
export const TRUCK_SPAWN_CHANCE = 0.16;
export const TRUCK_SPEED_MULTIPLIER = 0.75; // ~75% of regular traffic car speed

// Clean, realistic semi-truck paint palette (cloned per instance on truck_base_colour)
export const TRUCK_COLORS: readonly number[] = [
  0xe8ecf0, // White
  0xbfc7d1, // Silver
  0x233b5d, // Navy
  0x7f2222, // Dark Red
  0x475569, // Slate
  0x244d38, // Forest Green
  0xc7921e, // Warm Yellow
];

// Vibrant colors for traffic GTR cloning (chasis & chasis_NONE)
export const TRAFFIC_COLORS: readonly number[] = [
  0xe11d48, // Red
  0xfacc15, // Yellow
  0xf8fafc, // White
  0x18181b, // Black
  0x2563eb, // Blue
  0x16a34a, // Green
  0xf97316, // Orange
  0xcbd5e1, // Silver
  0x9333ea, // Purple
];

export interface WeatherConfig {
  skyTop: number;
  skyMid: number;
  skyBottom: number;
  fogColor: number;
  fogDensity: number;
  fogNear: number;
  fogFar: number;
  ambientColor: number;
  ambientIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  roadRoughness: number;
  roadMetalness: number;
  roadEnvIntensity: number;
  roadColorTint: number;
  roadSnowFrostOpacity: number;
  sidewalkSnowOpacity: number;
  roofSnowOpacity: number;
  headlightsOn: boolean;
  headlightSpotIntensity: number;
  streetLightIntensity: number;
  windowGlowMultiplier: number;
  rainVisible: boolean;
  snowVisible: boolean;
  envBrightness: number;
  toneMappingExposure: number;
}

export const WEATHER_CONFIGS: Record<WeatherMode, WeatherConfig> = {
  // Default: GTA 6 Vice City Golden-Hour Sunset!
  sunny: {
    skyTop: 0x132b4f, // Deep twilight teal-blue zenith
    skyMid: 0xe66f7d, // Warm coral / sunset pink
    skyBottom: 0xffa652, // Glowing amber-gold horizon
    fogColor: 0xd98762,
    fogDensity: 0.0029,
    fogNear: 120,
    fogFar: 440,
    ambientColor: 0xa67f9e,
    ambientIntensity: 0.44,
    hemiSky: 0xffb388,
    hemiGround: 0x3b2c40,
    hemiIntensity: 0.78,
    sunColor: 0xffc670,
    sunIntensity: 2.85,
    sunPos: [56, 30, -145],
    roadRoughness: 0.56,
    roadMetalness: 0.16,
    roadEnvIntensity: 1.05,
    roadColorTint: 0xeed9cc,
    roadSnowFrostOpacity: 0,
    sidewalkSnowOpacity: 0,
    roofSnowOpacity: 0,
    headlightsOn: true,
    headlightSpotIntensity: 24,
    streetLightIntensity: 0.92,
    windowGlowMultiplier: 0.72,
    rainVisible: false,
    snowVisible: false,
    envBrightness: 1.05,
    toneMappingExposure: 1.14,
  },
  rainy: {
    skyTop: 0x0b1021,
    skyMid: 0x1f2b42,
    skyBottom: 0x3d4d66,
    fogColor: 0x263246,
    fogDensity: 0.0052,
    fogNear: 55,
    fogFar: 260,
    ambientColor: 0x7c93b5,
    ambientIntensity: 0.48,
    hemiSky: 0x4b5f80,
    hemiGround: 0x18202c,
    hemiIntensity: 0.58,
    sunColor: 0xa9c8f0,
    sunIntensity: 0.95,
    sunPos: [-35, 65, -80],
    roadRoughness: 0.1,
    roadMetalness: 0.62,
    roadEnvIntensity: 2.35,
    roadColorTint: 0x8d9aae,
    roadSnowFrostOpacity: 0,
    sidewalkSnowOpacity: 0,
    roofSnowOpacity: 0,
    headlightsOn: true,
    headlightSpotIntensity: 68,
    streetLightIntensity: 1.95,
    windowGlowMultiplier: 1.45,
    rainVisible: true,
    snowVisible: false,
    envBrightness: 0.72,
    toneMappingExposure: 1.09,
  },
  snowy: {
    skyTop: 0x62739c,
    skyMid: 0x9ea8cc,
    skyBottom: 0xdce2f2,
    fogColor: 0xcbd4e8,
    fogDensity: 0.0046,
    fogNear: 60,
    fogFar: 270,
    ambientColor: 0xd8dff2,
    ambientIntensity: 0.62,
    hemiSky: 0xd5ddf2,
    hemiGround: 0x7b869e,
    hemiIntensity: 0.85,
    sunColor: 0xf4f2ff,
    sunIntensity: 1.38,
    sunPos: [42, 62, -95],
    roadRoughness: 0.42,
    roadMetalness: 0.24,
    roadEnvIntensity: 1.25,
    roadColorTint: 0xc5cedf,
    roadSnowFrostOpacity: 0.78,
    sidewalkSnowOpacity: 1,
    roofSnowOpacity: 1,
    headlightsOn: true,
    headlightSpotIntensity: 36,
    streetLightIntensity: 1.1,
    windowGlowMultiplier: 1.05,
    rainVisible: false,
    snowVisible: true,
    envBrightness: 0.94,
    toneMappingExposure: 1.07,
  },
};

export const BEST_SCORE_KEY = "racinggoo_best_score_v1";
export const RACE_WINS_KEY = "racinggoo_race_wins_v1";
export const POLICE_BEST_DIST_KEY = "racinggoo_police_best_dist_v1";
export const SELECTED_CAR_KEY = "racinggoo_selected_car_v1";
export const AUTO_GAS_KEY = "racinggoo_auto_gas_v2";
export const GRAPHICS_SETTINGS_KEY = "racinggoo_graphics_v1";
export const PLATE_STORAGE_KEY = "racinggoo_plate_v1";

// Police Chase Mode ("POLITSIYADAN QOCHISH") constants
export const POLICE_TARGET_LENGTH = 4.6;
export const POLICE_PLATE_CONFIG: CarPlateConfig = {
  enabled: true,
  region: "01",
  text: "777 YPX",
};
export const POLICE_WARNING_CLIPS: readonly { id: number; url: string; text: string }[] = [
  {
    id: 1,
    url: "/audio/police_warn_1.mp3",
    text: "Hurmatli haydovchi! Mashinani chetga oling!",
  },
  {
    id: 2,
    url: "/audio/police_warn_2.mp3",
    text: "Diqqat! Yo'l patrul xizmati talab qilmoqda, darhol to'xtang!",
  },
  {
    id: 3,
    url: "/audio/police_warn_3.mp3",
    text: "Tezlikni pasaytiring va o'ng tomonga to'xtang!",
  },
];

export const POLICE_BUSTED_CLIP = {
  url: "/audio/police_busted.mp3",
  text: "Siz qo'lga tushdingiz! Hujjatlaringizni ko'rsating.",
} as const;

export const POLICE_WARNING_LINES: readonly string[] = POLICE_WARNING_CLIPS.map((c) => c.text);
export const POLICE_ARREST_CAPTION = POLICE_BUSTED_CLIP.text;

// 1 vs 1 Race Mode ("POYGA") constants
export const RACE_DISTANCE_M = 2500;
export const PLAYER_RACE_START_LANE = 1; // left-center lane (-1.8)
export const RIVAL_RACE_START_LANE = 2; // right-center lane (+1.8)
export const RACE_TRAFFIC_CLEAR_AHEAD = 115;

export const RIVAL_PLATE_CONFIG: CarPlateConfig = {
  enabled: true,
  region: "01",
  text: "R 777 GG",
};

export interface RivalPaintOption {
  name: string;
  hex: number;
  metalness: number;
  roughness: number;
  envMapIntensity: number;
  brightness: number;
  wheelHex: number;
  wheelMetalness: number;
  wheelRoughness: number;
}

export const RIVAL_PAINT_PALETTE: readonly RivalPaintOption[] = [
  {
    name: "Electric Crimson",
    hex: 0xe11d48,
    metalness: 0.68,
    roughness: 0.18,
    envMapIntensity: 1.65,
    brightness: 1.06,
    wheelHex: 0x16181d, // matte black
    wheelMetalness: 0.52,
    wheelRoughness: 0.36,
  },
  {
    name: "Cyber Cyan",
    hex: 0x06b6d4,
    metalness: 0.72,
    roughness: 0.17,
    envMapIntensity: 1.68,
    brightness: 1.08,
    wheelHex: 0x16181d, // matte black
    wheelMetalness: 0.52,
    wheelRoughness: 0.36,
  },
  {
    name: "Neon Acid Green",
    hex: 0x84cc16,
    metalness: 0.64,
    roughness: 0.19,
    envMapIntensity: 1.58,
    brightness: 1.08,
    wheelHex: 0x18181b, // matte black
    wheelMetalness: 0.52,
    wheelRoughness: 0.36,
  },
  {
    name: "Vivid Violet",
    hex: 0x9333ea,
    metalness: 0.74,
    roughness: 0.18,
    envMapIntensity: 1.65,
    brightness: 1.08,
    wheelHex: 0xdfac24, // forged gold
    wheelMetalness: 0.9,
    wheelRoughness: 0.2,
  },
  {
    name: "Solar Orange",
    hex: 0xf97316,
    metalness: 0.66,
    roughness: 0.18,
    envMapIntensity: 1.58,
    brightness: 1.08,
    wheelHex: 0x16181d, // matte black
    wheelMetalness: 0.52,
    wheelRoughness: 0.36,
  },
  {
    name: "Pearl White",
    hex: 0xf8fafc,
    metalness: 0.38,
    roughness: 0.16,
    envMapIntensity: 1.55,
    brightness: 1.05,
    wheelHex: 0xdfac24, // forged gold
    wheelMetalness: 0.9,
    wheelRoughness: 0.2,
  },
];

function colorDistanceSq(hexA: number, hexB: number): number {
  const dr = ((hexA >> 16) & 0xff) - ((hexB >> 16) & 0xff);
  const dg = ((hexA >> 8) & 0xff) - ((hexB >> 8) & 0xff);
  const db = (hexA & 0xff) - (hexB & 0xff);
  // Perceptual RGB weighting
  return dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
}

/**
 * Picks a vibrant Rival Lamborghini paint strictly contrasting with the player's current car paint.
 */
export function pickContrastingRivalPaint(playerColorHex: number): RivalPaintOption {
  const ranked = RIVAL_PAINT_PALETTE.map((opt) => ({
    opt,
    dist: colorDistanceSq(opt.hex, playerColorHex),
  })).sort((a, b) => b.dist - a.dist);

  // Exclude the closest match (and any very similar paint), then choose from top contrasting options
  const candidates = ranked.filter((item) => item.dist > 5500);
  const pool = candidates.length >= 2 ? candidates.slice(0, Math.min(4, candidates.length)) : ranked.slice(0, 3);
  return pool[Math.floor(Math.random() * pool.length)].opt;
}

export const DEFAULT_PLATE_CONFIG: CarPlateConfig = {
  enabled: true,
  region: "01",
  text: "777 AAA",
};

export interface PlateMountTransform {
  position: [number, number, number];
  rotationX: number;
  scale?: number;
}

export interface CarPlateMounts {
  rear: PlateMountTransform;
}

/**
 * Flush rear bumper mount coordinates in normalized car-local space
 * (-Z forward, +Z rear, +Y up, length = 4.5m). Measured via raycast on each GLB.
 */
export const CAR_PLATE_MOUNTS: Record<PlayerCarId, CarPlateMounts> = {
  lambo: {
    rear: { position: [0, 0.69, 2.174], rotationX: 0, scale: 0.96 },
  },
  car2: {
    rear: { position: [0, 0.49, 2.250], rotationX: 0, scale: 0.96 },
  },
  car3: {
    rear: { position: [0, 0.62, 2.264], rotationX: 0, scale: 1.0 },
  },
};

export const GRAPHICS_PRESET_CONFIGS: Record<
  GraphicsPreset,
  Omit<GraphicsSettings, "showFps">
> = {
  low: {
    preset: "low",
    bloomAndRays: false,
    shadows: false,
    tireEffects: false,
    colorGrading: false,
  },
  medium: {
    preset: "medium",
    bloomAndRays: true,
    shadows: true,
    tireEffects: true,
    colorGrading: true,
  },
  high: {
    preset: "high",
    bloomAndRays: true,
    shadows: true,
    tireEffects: true,
    colorGrading: true,
  },
};

export function getDefaultGraphicsSettings(isMobile: boolean): GraphicsSettings {
  const preset: GraphicsPreset = isMobile ? "medium" : "high";
  return {
    ...GRAPHICS_PRESET_CONFIGS[preset],
    showFps: false,
  };
}

export function loadGraphicsSettings(isMobile: boolean): GraphicsSettings {
  const fallback = getDefaultGraphicsSettings(isMobile);
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(GRAPHICS_SETTINGS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<GraphicsSettings>;
    const preset: GraphicsPreset =
      parsed.preset === "low" || parsed.preset === "medium" || parsed.preset === "high"
        ? parsed.preset
        : fallback.preset;
    return {
      preset,
      bloomAndRays:
        typeof parsed.bloomAndRays === "boolean"
          ? parsed.bloomAndRays
          : GRAPHICS_PRESET_CONFIGS[preset].bloomAndRays,
      shadows:
        typeof parsed.shadows === "boolean"
          ? parsed.shadows
          : GRAPHICS_PRESET_CONFIGS[preset].shadows,
      tireEffects:
        typeof parsed.tireEffects === "boolean"
          ? parsed.tireEffects
          : GRAPHICS_PRESET_CONFIGS[preset].tireEffects,
      colorGrading:
        typeof parsed.colorGrading === "boolean"
          ? parsed.colorGrading
          : GRAPHICS_PRESET_CONFIGS[preset].colorGrading,
      showFps: typeof parsed.showFps === "boolean" ? parsed.showFps : false,
    };
  } catch {
    return fallback;
  }
}

export function saveGraphicsSettings(settings: GraphicsSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GRAPHICS_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors in restricted iframes
  }
}

/**
 * Reliable mobile/touch mode detector shared by React UI and the 3D engine.
 * Re-evaluated immediately on load, resize, and orientationchange.
 */
export function detectMobileMode(): boolean {
  if (typeof window === "undefined") return false;
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const touchPoints =
    typeof navigator !== "undefined" ? (navigator.maxTouchPoints ?? 0) > 0 : false;
  const narrow = window.innerWidth <= 900;
  return coarse || touchPoints || narrow;
}

// Sidewalk surface elevation (matches sidewalk BoxGeometry height 0.24 placed at y = 0.12)
export const SIDEWALK_TOP_Y = 0.24;

// Roadside benches + trashcans (sparse placement on both sidewalks)
export const BENCH_MODEL_PATH = "/models/bench.glb";
export const TRASHCAN_MODEL_PATH = "/models/trashcan.glb";
export const PEDESTRIAN_MODEL_PATH = "/models/pedestrian.glb";

export const BENCH_TARGET_LENGTH = 2.0;
export const TRASHCAN_TARGET_HEIGHT = 1.0;
// Editable 1-second yaw tweak if bench backrest appears backwards.
// Raw bench.glb backrest is on +X (seat faces -X), so right side (+X) uses 0 and left side (-X) uses Math.PI.
export const BENCH_YAW_OFFSET = 0;
export const BENCH_SPACING_MIN = 100;
export const BENCH_SPACING_MAX = 160;
export const BENCH_PAIRS_PER_SIDE = 5;
export const BENCH_RECYCLE_BEHIND_Z = 42;
// Offset along Z from bench edge to trashcan center (keeps trashcan neatly beside the bench)
export const TRASHCAN_OFFSET_FROM_BENCH_EDGE = 0.9;
// Lateral X offset from road center (clear of streetlights at ±9.67 and pedestrian lanes at ±12.65..±14.1)
export const BENCH_OFFSET_X = 10.65;

// Walking pedestrians (rigged SkeletonUtils clones on both sidewalks)
export const PEDESTRIANS_PER_SIDE = 7; // 14 total across both sidewalks
export const PEDESTRIAN_RECYCLE_BEHIND_Z = 35;
export const PEDESTRIAN_SPAWN_AHEAD_MIN_Z = -220;
export const PEDESTRIAN_SPAWN_AHEAD_MAX_Z = -290;
export const PEDESTRIAN_MIN_SPACING_Z = 18;
export const PEDESTRIAN_HEIGHT_BASE = 1.8; // scaled inside ~1.75–1.85 with tiny jitter
export const PEDESTRIAN_HEIGHT_JITTER = 0.08;
export const PEDESTRIAN_WALK_SPEED_MIN = 1.4;
export const PEDESTRIAN_WALK_SPEED_MAX = 2.2;
export const PEDESTRIAN_TIME_SCALE_MIN = 0.85;
export const PEDESTRIAN_TIME_SCALE_MAX = 1.2;
// Pedestrian raw eyes/face point toward +Z (after CharacterArmature -90° X rotation)
export const PEDESTRIAN_YAW_OFFSET = 0;
// Two clear sidewalk walking lanes outside the bench/trashcan footprint (10.21..11.09) & clear of buildings (>15.77)
export const PEDESTRIAN_LANE_INNER_X = 12.65;
export const PEDESTRIAN_LANE_OUTER_X = 14.1;

export const PEDESTRIAN_HOODIE_PALETTE: readonly string[] = [
  "#e63946",
  "#2563eb",
  "#16a34a",
  "#f59e0b",
  "#f97316",
  "#8b5cf6",
  "#06b6d4",
  "#ec4899",
  "#1f2937",
  "#e5e7eb",
  "#991b1b",
  "#0f766e",
];

export const PEDESTRIAN_PANTS_PALETTE: readonly string[] = [
  "#1e293b",
  "#1d4ed8",
  "#374151",
  "#4b5563",
  "#57534e",
  "#111827",
  "#78716c",
];

export const PEDESTRIAN_SHOE_PALETTE: readonly string[] = [
  "#f1f5f9",
  "#e2e8f0",
  "#cbd5e1",
  "#334155",
  "#1f2937",
];

export const PEDESTRIAN_HAIR_PALETTE: readonly string[] = [
  "#1c1917",
  "#3b2314",
  "#5c3a21",
  "#8d5b32",
  "#c69c5b",
];

/**
 * Editable player car garage roster.
 * Names, paths, and yawOffset (in radians) can be tweaked here in 1 second.
 */
export const PLAYER_CARS: readonly PlayerCarConfig[] = [
  {
    id: "lambo",
    name: "Aventador",
    subtitle: "Lamborghini Aventador",
    path: "/models/player.glb",
    loaderType: "lambo",
    yawOffset: Math.PI,
    originalBodyLabel: "Original Sariq",
    originalBodySubLabel: "Yellow",
    originalBodySwatch: "#facc15",
    originalWheelSwatch: "#3f444e",
  },
  {
    id: "car2",
    name: "Car 2",
    subtitle: "Street Racer",
    path: "/models/player2.glb",
    loaderType: "atlas",
    // Raw car nose points along -X; -PI/2 rotates -X -> -Z (flip to PI/2 if needed)
    yawOffset: -Math.PI / 2,
    originalBodyLabel: "Original",
    originalBodySubLabel: "Stock",
    originalBodySwatch: "#262a31",
    originalWheelSwatch: "#71767f",
  },
  {
    id: "car3",
    name: "Car 3",
    subtitle: "2015 Dodge Challenger",
    path: "/models/player3.glb",
    loaderType: "multimat",
    // Raw model headlights face +Z; PI rotates +Z -> -Z (flip to 0 if needed)
    yawOffset: Math.PI,
    originalBodyLabel: "Original Qizil",
    originalBodySubLabel: "Dark Red",
    originalBodySwatch: "#5c0400",
    originalWheelSwatch: "#3d3d3d",
  },
];

export const DEFAULT_PLAYER_CAR_ID: PlayerCarId = "lambo";

export function getPlayerCarConfig(id: PlayerCarId): PlayerCarConfig {
  return PLAYER_CARS.find((c) => c.id === id) ?? PLAYER_CARS[0];
}
