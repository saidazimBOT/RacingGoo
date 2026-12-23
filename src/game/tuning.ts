import { BodyColorId, CarTuningConfig, UpgradeLevel, WheelColorId } from "./types";

export const TUNING_STORAGE_KEY = "racinggoo_tuning_v1";

export const DEFAULT_TUNING: CarTuningConfig = {
  bodyColor: "original",
  wheelColor: "original",
  engineLevel: 1,
  exhaustLevel: 1,
};

export interface BodyColorPreset {
  id: BodyColorId;
  label: string;
  subLabel: string;
  swatch: string;
  /** Hex tint applied to yellow body panels on the canvas texture (ignored when isOriginal = true) */
  hex: number;
  metalness: number;
  roughness: number;
  envMapIntensity: number;
  /** Brightness multiplier to keep matte black deep & pearl white bright */
  brightness: number;
  isOriginal?: boolean;
}

export const BODY_COLOR_PRESETS: readonly BodyColorPreset[] = [
  {
    id: "original",
    label: "Original Sariq",
    subLabel: "Yellow",
    swatch: "#facc15",
    hex: 0xfacc15,
    metalness: 0.68,
    roughness: 0.22,
    envMapIntensity: 1.5,
    brightness: 1.0,
    isOriginal: true,
  },
  {
    id: "black",
    label: "Qora",
    subLabel: "Matte Black",
    swatch: "#17191d",
    hex: 0x23262d,
    metalness: 0.3,
    roughness: 0.56,
    envMapIntensity: 0.85,
    brightness: 1.0,
  },
  {
    id: "white",
    label: "Oq",
    subLabel: "Pearl White",
    swatch: "#f4f6f9",
    hex: 0xf2f4f8,
    metalness: 0.38,
    roughness: 0.16,
    envMapIntensity: 1.5,
    brightness: 1.05,
  },
  {
    id: "red",
    label: "Qizil",
    subLabel: "Ferrari Red",
    swatch: "#dc2626",
    hex: 0xd91620,
    metalness: 0.66,
    roughness: 0.18,
    envMapIntensity: 1.6,
    brightness: 1.06,
  },
  {
    id: "blue",
    label: "Ko'k",
    subLabel: "Electric Blue",
    swatch: "#1d4ed8",
    hex: 0x1565f5,
    metalness: 0.72,
    roughness: 0.18,
    envMapIntensity: 1.65,
    brightness: 1.08,
  },
  {
    id: "green",
    label: "Yashil",
    subLabel: "Neon Green",
    swatch: "#22c55e",
    hex: 0x24d64a,
    metalness: 0.62,
    roughness: 0.19,
    envMapIntensity: 1.55,
    brightness: 1.08,
  },
  {
    id: "purple",
    label: "Binafsha",
    subLabel: "Purple",
    swatch: "#9333ea",
    hex: 0x8b2cf5,
    metalness: 0.74,
    roughness: 0.18,
    envMapIntensity: 1.65,
    brightness: 1.06,
  },
  {
    id: "silver",
    label: "Kumush",
    subLabel: "Silver",
    swatch: "#cbd5e1",
    hex: 0xd2d8e2,
    metalness: 0.88,
    roughness: 0.15,
    envMapIntensity: 1.8,
    brightness: 1.12,
  },
  {
    id: "orange",
    label: "Olovrang",
    subLabel: "Orange",
    swatch: "#f97316",
    hex: 0xff6208,
    metalness: 0.64,
    roughness: 0.18,
    envMapIntensity: 1.55,
    brightness: 1.08,
  },
];

export interface WheelColorPreset {
  id: WheelColorId;
  label: string;
  subLabel: string;
  swatch: string;
  hex: number;
  metalness: number;
  roughness: number;
  envMapIntensity: number;
  isOriginal?: boolean;
}

export const WHEEL_COLOR_PRESETS: readonly WheelColorPreset[] = [
  {
    id: "original",
    label: "Original",
    subLabel: "Stock",
    swatch: "#3f444e",
    hex: 0x3f444e,
    metalness: 0.68,
    roughness: 0.28,
    envMapIntensity: 1.35,
    isOriginal: true,
  },
  {
    id: "black",
    label: "Qora",
    subLabel: "Black",
    swatch: "#14161a",
    hex: 0x16181d,
    metalness: 0.58,
    roughness: 0.34,
    envMapIntensity: 1.15,
  },
  {
    id: "gold",
    label: "Oltin",
    subLabel: "Gold",
    swatch: "#d4a017",
    hex: 0xdfac24,
    metalness: 0.9,
    roughness: 0.2,
    envMapIntensity: 1.75,
  },
  {
    id: "silver",
    label: "Kumush",
    subLabel: "Chrome",
    swatch: "#e2e8f0",
    hex: 0xe6ecf4,
    metalness: 0.95,
    roughness: 0.12,
    envMapIntensity: 1.9,
  },
  {
    id: "red",
    label: "Qizil",
    subLabel: "Red",
    swatch: "#dc2626",
    hex: 0xdc2626,
    metalness: 0.72,
    roughness: 0.24,
    envMapIntensity: 1.5,
  },
  {
    id: "blue",
    label: "Ko'k",
    subLabel: "Blue",
    swatch: "#2563eb",
    hex: 0x2563eb,
    metalness: 0.76,
    roughness: 0.22,
    envMapIntensity: 1.55,
  },
  {
    id: "white",
    label: "Oq",
    subLabel: "White",
    swatch: "#f8fafc",
    hex: 0xf4f6f9,
    metalness: 0.3,
    roughness: 0.22,
    envMapIntensity: 1.4,
  },
];

export interface EngineUpgradeSpec {
  level: UpgradeLevel;
  name: string;
  badge: string;
  maxSpeedMps: number;
  nitroMaxSpeedMps: number;
  accelMultiplier: number;
  nitroAccelMultiplier: number;
  nitroDrainMultiplier: number;
  /** 0..100 values for UI stat bars */
  speedStat: number;
  accelStat: number;
  nitroStat: number;
}

export const ENGINE_UPGRADES: Record<UpgradeLevel, EngineUpgradeSpec> = {
  1: {
    level: 1,
    name: "Stock",
    badge: "LVL 1",
    maxSpeedMps: 68, // ~245 km/h
    nitroMaxSpeedMps: 92, // ~331 km/h
    accelMultiplier: 1.0,
    nitroAccelMultiplier: 1.0,
    nitroDrainMultiplier: 1.0,
    speedStat: 56,
    accelStat: 52,
    nitroStat: 55,
  },
  2: {
    level: 2,
    name: "Sport",
    badge: "LVL 2",
    maxSpeedMps: 75, // ~270 km/h
    nitroMaxSpeedMps: 100, // ~360 km/h
    accelMultiplier: 1.24,
    nitroAccelMultiplier: 1.2,
    nitroDrainMultiplier: 0.92,
    speedStat: 70,
    accelStat: 68,
    nitroStat: 70,
  },
  3: {
    level: 3,
    name: "Pro",
    badge: "LVL 3",
    maxSpeedMps: 83, // ~299 km/h
    nitroMaxSpeedMps: 109, // ~392 km/h
    accelMultiplier: 1.5,
    nitroAccelMultiplier: 1.42,
    nitroDrainMultiplier: 0.84,
    speedStat: 85,
    accelStat: 84,
    nitroStat: 85,
  },
  4: {
    level: 4,
    name: "Monster",
    badge: "STAGE 3",
    maxSpeedMps: 92, // ~331 km/h
    nitroMaxSpeedMps: 120, // ~432 km/h
    accelMultiplier: 1.8,
    nitroAccelMultiplier: 1.68,
    nitroDrainMultiplier: 0.74,
    speedStat: 100,
    accelStat: 100,
    nitroStat: 100,
  },
};

export interface ExhaustUpgradeSpec {
  level: UpgradeLevel;
  name: string;
  badge: string;
  description: string;
  soundStat: number;
  bassGainDb: number;
  distortionAmount: number;
  volumeMultiplier: number;
  filterBoostHz: number;
  subMix: number;
  turboWhineMix: number;
  backfirePops: number;
}

export const EXHAUST_UPGRADES: Record<UpgradeLevel, ExhaustUpgradeSpec> = {
  1: {
    level: 1,
    name: "Stock",
    badge: "LVL 1",
    description: "Zavod V12 ovozi",
    soundStat: 35,
    bassGainDb: 0,
    distortionAmount: 0,
    volumeMultiplier: 1.0,
    filterBoostHz: 0,
    subMix: 0.35,
    turboWhineMix: 0.0,
    backfirePops: 0,
  },
  2: {
    level: 2,
    name: "Sport",
    badge: "LVL 2",
    description: "Chuqqurroq sport glushitel",
    soundStat: 58,
    bassGainDb: 4,
    distortionAmount: 10,
    volumeMultiplier: 1.24,
    filterBoostHz: 180,
    subMix: 0.55,
    turboWhineMix: 0.08,
    backfirePops: 1,
  },
  3: {
    level: 3,
    name: "Pro",
    badge: "LVL 3",
    description: "Kuchli bass + pop-bang",
    soundStat: 80,
    bassGainDb: 7.5,
    distortionAmount: 22,
    volumeMultiplier: 1.46,
    filterBoostHz: 380,
    subMix: 0.75,
    turboWhineMix: 0.16,
    backfirePops: 2,
  },
  4: {
    level: 4,
    name: "Monster",
    badge: "STAGE 3",
    description: "V12 roar + turbo + olov",
    soundStat: 100,
    bassGainDb: 11,
    distortionAmount: 38,
    volumeMultiplier: 1.7,
    filterBoostHz: 620,
    subMix: 0.95,
    turboWhineMix: 0.25,
    backfirePops: 3,
  },
};

export function getBodyColorPreset(id: BodyColorId): BodyColorPreset {
  return BODY_COLOR_PRESETS.find((p) => p.id === id) ?? BODY_COLOR_PRESETS[0];
}

export function getWheelColorPreset(id: WheelColorId): WheelColorPreset {
  return WHEEL_COLOR_PRESETS.find((p) => p.id === id) ?? WHEEL_COLOR_PRESETS[0];
}

const VALID_LEVELS: readonly UpgradeLevel[] = [1, 2, 3, 4];

export function loadTuning(): CarTuningConfig {
  if (typeof window === "undefined") return { ...DEFAULT_TUNING };
  try {
    const raw = window.localStorage.getItem(TUNING_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TUNING };
    const parsed = JSON.parse(raw) as Partial<CarTuningConfig>;
    const bodyColor = BODY_COLOR_PRESETS.some((p) => p.id === parsed.bodyColor)
      ? (parsed.bodyColor as BodyColorId)
      : DEFAULT_TUNING.bodyColor;
    const wheelColor = WHEEL_COLOR_PRESETS.some((p) => p.id === parsed.wheelColor)
      ? (parsed.wheelColor as WheelColorId)
      : DEFAULT_TUNING.wheelColor;
    const engineLevel = VALID_LEVELS.includes(parsed.engineLevel as UpgradeLevel)
      ? (parsed.engineLevel as UpgradeLevel)
      : DEFAULT_TUNING.engineLevel;
    const exhaustLevel = VALID_LEVELS.includes(parsed.exhaustLevel as UpgradeLevel)
      ? (parsed.exhaustLevel as UpgradeLevel)
      : DEFAULT_TUNING.exhaustLevel;
    return { bodyColor, wheelColor, engineLevel, exhaustLevel };
  } catch {
    return { ...DEFAULT_TUNING };
  }
}

export function saveTuning(config: CarTuningConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TUNING_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors in restricted environments
  }
}
