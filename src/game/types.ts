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

export type GameMode = "endless" | "race" | "police";

export type GamePhase =
  | "menu"
  | "countdown"
  | "playing"
  | "paused"
  | "crashing"
  | "racefinish"
  | "busted"
  | "gameover";

export type RaceOutcome = "none" | "win" | "lose_finish" | "lose_crash";

export interface RivalMarkerScreenPos {
  visible: boolean;
  x: number;
  y: number;
  distanceM: number;
}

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

export interface CarPlateConfig {
  enabled: boolean; // default: true
  region: string; // left box, up to 2 chars (e.g. "01", default "01")
  text: string; // center box, up to 8 chars (any A-Z, 0-9, spaces, e.g. "A 123 NN", "777 AAA")
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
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
  // Race Mode (1 vs 1) fields
  raceWins: number;
  countdownValue: number; // 3, 2, 1, or 0 for "KETDIK!", -1 when hidden
  raceDistanceTotal: number;
  rivalDistanceM: number;
  raceGapM: number; // player - rival (+ ahead, - behind)
  raceRank: 1 | 2;
  raceTimeSec: number;
  raceTopSpeedKmh: number;
  raceOutcome: RaceOutcome;
  rivalMarker: RivalMarkerScreenPos;
  // Police Chase Mode ("POLITSIYADAN QOCHISH") fields
  policeBestDistanceM: number;
  policeGapM: number; // distance from police car to player (smaller = closer danger)
  bustedProgress: number; // 0..100
  policeWarningText: string | null;
  policeTimeSec: number;
  policeIsNewRecord: boolean;
  policeBustedOverlayReady: boolean;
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
