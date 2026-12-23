import { PlayerCarConfig, PlayerCarId, WeatherMode } from "./types";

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
export const MIN_SPEED_MPS = 14; // ~50 km/h cruising floor during gameplay
export const CRUISE_SPEED_MPS = 28; // ~100 km/h
export const MAX_SPEED_MPS = 68; // ~245 km/h
export const NITRO_MAX_SPEED_MPS = 92; // ~331 km/h
export const SPEED_TO_KMH = 3.6;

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
  sidewalkSnowOpacity: number;
  roofSnowOpacity: number;
  headlightsOn: boolean;
  streetLightIntensity: number;
  windowGlowMultiplier: number;
  rainVisible: boolean;
  snowVisible: boolean;
  envBrightness: number;
  toneMappingExposure: number;
}

export const WEATHER_CONFIGS: Record<WeatherMode, WeatherConfig> = {
  sunny: {
    skyTop: 0x1d6fe2,
    skyMid: 0x62a8f5,
    skyBottom: 0xdbeeff,
    fogColor: 0xc2def7,
    fogNear: 110,
    fogFar: 420,
    ambientColor: 0xffffff,
    ambientIntensity: 0.45,
    hemiSky: 0x9cd1ff,
    hemiGround: 0x5c5346,
    hemiIntensity: 0.7,
    sunColor: 0xfff4d6,
    sunIntensity: 2.3,
    sunPos: [55, 85, 45],
    roadRoughness: 0.76,
    roadMetalness: 0.08,
    roadEnvIntensity: 0.6,
    roadColorTint: 0xffffff,
    sidewalkSnowOpacity: 0,
    roofSnowOpacity: 0,
    headlightsOn: false,
    streetLightIntensity: 0.15,
    windowGlowMultiplier: 0.25,
    rainVisible: false,
    snowVisible: false,
    envBrightness: 1.0,
    toneMappingExposure: 1.12,
  },
  rainy: {
    skyTop: 0x0f172a,
    skyMid: 0x263449,
    skyBottom: 0x475569,
    fogColor: 0x334155,
    fogNear: 55,
    fogFar: 260,
    ambientColor: 0x8ea4c2,
    ambientIntensity: 0.52,
    hemiSky: 0x526582,
    hemiGround: 0x1e2530,
    hemiIntensity: 0.55,
    sunColor: 0xbdd4f2,
    sunIntensity: 0.9,
    sunPos: [-35, 65, 25],
    roadRoughness: 0.16,
    roadMetalness: 0.48,
    roadEnvIntensity: 1.9,
    roadColorTint: 0x9aa6b5,
    sidewalkSnowOpacity: 0,
    roofSnowOpacity: 0,
    headlightsOn: true,
    streetLightIntensity: 1.8,
    windowGlowMultiplier: 1.25,
    rainVisible: true,
    snowVisible: false,
    envBrightness: 0.58,
    toneMappingExposure: 1.08,
  },
  snowy: {
    skyTop: 0x6b829d,
    skyMid: 0xaabcc9,
    skyBottom: 0xe7eff6,
    fogColor: 0xdbe6f0,
    fogNear: 60,
    fogFar: 270,
    ambientColor: 0xe2edf8,
    ambientIntensity: 0.65,
    hemiSky: 0xdde9f5,
    hemiGround: 0x8a97a6,
    hemiIntensity: 0.85,
    sunColor: 0xf4f9ff,
    sunIntensity: 1.3,
    sunPos: [40, 70, 35],
    roadRoughness: 0.48,
    roadMetalness: 0.2,
    roadEnvIntensity: 1.1,
    roadColorTint: 0xc8d2dc,
    sidewalkSnowOpacity: 1,
    roofSnowOpacity: 1,
    headlightsOn: true,
    streetLightIntensity: 0.95,
    windowGlowMultiplier: 0.9,
    rainVisible: false,
    snowVisible: true,
    envBrightness: 0.92,
    toneMappingExposure: 1.06,
  },
};

export const BEST_SCORE_KEY = "racinggoo_best_score_v1";
export const SELECTED_CAR_KEY = "racinggoo_selected_car_v1";
export const AUTO_GAS_KEY = "racinggoo_auto_gas_v1";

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
