export type WeatherMode = "sunny" | "rainy" | "snowy";

export type GamePhase = "menu" | "playing" | "paused" | "gameover";

export interface HudSnapshot {
  phase: GamePhase;
  weather: WeatherMode;
  speedKmh: number;
  score: number;
  bestScore: number;
  distanceM: number;
  nitro: number; // 0..100
  isNitroActive: boolean;
  combo: number;
  comboTimer: number; // 0..1
  nearMissCount: number;
  loadingProgress: number; // 0..1
  modelsReady: boolean;
  loadError: string | null;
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
