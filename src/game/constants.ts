import { WeatherMode } from "./types";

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
