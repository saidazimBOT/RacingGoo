export type WeatherMode = "sunny" | "rainy" | "snowy";

export type GraphicsPreset = "low" | "medium" | "high";

export interface GraphicsSettings {
  preset: GraphicsPreset;
  bloomAndRays: boolean;
  shadows: boolean;
  tireEffects: boolean;
  colorGrading: boolean;
  showFps: boolean;
}

export type GamePhase = "menu" | "playing" | "paused" | "crashing" | "gameover";

export type BodyColorId =
  | "original"
  | "black"
  | "white"
  | "red"
  | "blue"
  | "green"
  | "purple"
  | "silver"
  | "orange";

export type WheelColorId =
  | "original"
  | "black"
  | "gold"
  | "silver"
  | "red"
  | "blue"
  | "white";

export type UpgradeLevel = 1 | 2 | 3 | 4;

export type PlayerCarId = "lambo" | "car2" | "car3";

export interface PlayerCarConfig {
  id: PlayerCarId;
  name: string;
  subtitle: string;
  path: string;
  loaderType: "lambo" | "atlas" | "multimat";
  /** Y-axis yaw correction in radians so the car's front faces -Z down the highway */
  yawOffset: number;
  originalBodyLabel: string;
  originalBodySubLabel: string;
  originalBodySwatch: string;
  originalWheelSwatch: string;
}

export type BlinkerMode = "none" | "left" | "right" | "hazard";

export interface CarTuningConfig {
  bodyColor: BodyColorId;
  wheelColor: WheelColorId;
  engineLevel: UpgradeLevel;
  exhaustLevel: UpgradeLevel;
}

export interface HudSnapshot {
  phase: GamePhase;
  weather: WeatherMode;
  selectedCarId: PlayerCarId;
  speedKmh: number;
  score: number;
  bestScore: number;
  distanceM: number;
  nitro: number; // 0..100
  isNitroActive: boolean;
  isHornActive: boolean;
  autoGas: boolean;
  crashFlash: number; // 0..1 brief red edge vignette & flash intensity on impact
  combo: number;
  comboTimer: number; // 0..1
  nearMissCount: number;
  loadingProgress: number; // 0..1
  modelsReady: boolean;
  loadError: string | null;
  fps: number;
}

export interface NearMissPopup {
  id: number;
  points: number;
  combo: number;
  label: string;
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  nitro: boolean;
}

export interface TouchInputState {
  left?: boolean;
  right?: boolean;
  gas?: boolean;
  brake?: boolean;
  nitro?: boolean;
}
