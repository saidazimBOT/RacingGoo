"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Flame,
  Gauge,
  Home,
  Megaphone,
  Pause,
  Play,
  RotateCcw,
  Snowflake,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from "lucide-react";
import {
  DEFAULT_PLAYER_CAR_ID,
  getPlayerCarConfig,
  PLAYER_CARS,
} from "@/game/constants";
import { RacingGameEngine } from "@/game/RacingGameEngine";
import { DEFAULT_TUNING, loadTuning } from "@/game/tuning";
import {
  CarTuningConfig,
  HudSnapshot,
  InputState,
  NearMissPopup,
  PlayerCarId,
  WeatherMode,
} from "@/game/types";
import LoadingSplash from "./LoadingSplash";
import TuningPanel from "./TuningPanel";

const INITIAL_HUD: HudSnapshot = {
  phase: "menu",
  weather: "sunny",
  selectedCarId: DEFAULT_PLAYER_CAR_ID,
  speedKmh: 72,
  score: 0,
  bestScore: 0,
  distanceM: 0,
  nitro: 100,
  isNitroActive: false,
  isHornActive: false,
  crashFlash: 0,
  combo: 1,
  comboTimer: 0,
  nearMissCount: 0,
  loadingProgress: 0,
  modelsReady: false,
  loadError: null,
};

const WEATHER_OPTIONS: {
  id: WeatherMode;
  uz: string;
  en: string;
  icon: React.FC<{ className?: string }>;
  activeClass: string;
}[] = [
  {
    id: "sunny",
    uz: "Quyoshli",
    en: "Sunny",
    icon: Sun,
    activeClass:
      "bg-white text-slate-950 border-white shadow-[0_0_24px_rgba(250,204,21,0.45)]",
  },
  {
    id: "rainy",
    uz: "Yomg'irli",
    en: "Rainy",
    icon: CloudRain,
    activeClass:
      "bg-[#0ea5e9] text-white border-[#38bdf8] shadow-[0_0_24px_rgba(14,165,233,0.55)]",
  },
  {
    id: "snowy",
    uz: "Qorli",
    en: "Snowy",
    icon: Snowflake,
    activeClass:
      "bg-slate-100 text-slate-900 border-white shadow-[0_0_24px_rgba(226,232,240,0.6)]",
  },
];

export default function RacingGooGame() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RacingGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [popups, setPopups] = useState<NearMissPopup[]>([]);
  const [muted, setMuted] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [tuningOpen, setTuningOpen] = useState(false);
  const [tuning, setTuning] = useState<CarTuningConfig>(DEFAULT_TUNING);
  const [splashComplete, setSplashComplete] = useState(false);

  const handleSplashComplete = useCallback(() => {
    setSplashComplete(true);
  }, []);

  // Sync persisted tuning settings on mount
  useEffect(() => {
    setTuning(loadTuning());
  }, []);

  // Detect touch/mobile devices for responsive on-screen controls
  useEffect(() => {
    const checkTouch = () => {
      const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
      const small = window.innerWidth <= 860;
      setIsTouchDevice(coarse || small || "ontouchstart" in window);
    };
    checkTouch();
    window.addEventListener("resize", checkTouch);
    return () => window.removeEventListener("resize", checkTouch);
  }, []);

  // Initialize Three.js engine once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const engine = new RacingGameEngine(container, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onNearMiss: (popup) => {
        setPopups((prev) => [...prev.slice(-3), popup]);
        window.setTimeout(() => {
          setPopups((prev) => prev.filter((p) => p.id !== popup.id));
        }, 1100);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keyboard controls
  useEffect(() => {
    const mapKey = (code: string): keyof InputState | null => {
      switch (code) {
        case "ArrowLeft":
        case "KeyA":
          return "left";
        case "ArrowRight":
        case "KeyD":
          return "right";
        case "ArrowUp":
        case "KeyW":
          return "up";
        case "ArrowDown":
        case "KeyS":
          return "down";
        case "Space":
          return "nitro";
        default:
          return null;
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      if (e.code === "Escape" || e.code === "KeyP") {
        if (hud.phase === "menu" && tuningOpen && e.code === "Escape") {
          setTuningOpen(false);
          engine.setTuningMode(false);
          return;
        }
        if (hud.phase === "playing") engine.pauseGame();
        else if (hud.phase === "paused") engine.resumeGame();
        return;
      }

      if (e.code === "KeyH" && !e.repeat) {
        if (splashComplete && (hud.phase === "playing" || hud.phase === "menu")) {
          e.preventDefault();
          engine.startHorn();
        }
        return;
      }

      if (e.code === "Enter" && splashComplete && !tuningOpen && (hud.phase === "menu" || hud.phase === "gameover") && hud.modelsReady) {
        engine.startGame();
        return;
      }

      // Cycle garage cars with ArrowLeft/ArrowRight or A/D on Start Screen (when Tyuning is closed)
      if (hud.phase === "menu" && splashComplete && !tuningOpen && hud.modelsReady) {
        if ((e.code === "ArrowLeft" || e.code === "KeyA") && !e.repeat) {
          e.preventDefault();
          engine.cycleCar(-1);
          return;
        }
        if ((e.code === "ArrowRight" || e.code === "KeyD") && !e.repeat) {
          e.preventDefault();
          engine.cycleCar(1);
          return;
        }
      }

      const key = mapKey(e.code);
      if (key) {
        e.preventDefault();
        engine.setInput({ [key]: true });
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "KeyH") {
        e.preventDefault();
        engineRef.current?.stopHorn();
        return;
      }
      const key = mapKey(e.code);
      if (key) {
        e.preventDefault();
        engineRef.current?.setInput({ [key]: false });
      }
    };

    const handleBlur = () => {
      engineRef.current?.stopHorn();
      engineRef.current?.setInput({
        left: false,
        right: false,
        up: false,
        down: false,
        nitro: false,
      });
    };

    window.addEventListener("keydown", handleKeyDown, { passive: false });
    window.addEventListener("keyup", handleKeyUp, { passive: false });
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
    };
  }, [hud.phase, hud.modelsReady, tuningOpen, splashComplete]);

  const setControl = useCallback((key: keyof InputState, value: boolean) => {
    engineRef.current?.setInput({ [key]: value });
  }, []);

  const handleWeatherChange = useCallback((mode: WeatherMode) => {
    engineRef.current?.applyWeather(mode);
  }, []);

  const handlePlay = useCallback(() => {
    setPopups([]);
    setTuningOpen(false);
    engineRef.current?.setTuningMode(false);
    engineRef.current?.startGame();
  }, []);

  const handleToggleTuning = useCallback((open: boolean) => {
    setTuningOpen(open);
    engineRef.current?.setTuningMode(open);
  }, []);

  const handleTuningChange = useCallback((next: CarTuningConfig) => {
    setTuning(next);
    engineRef.current?.applyTuning(next);
  }, []);

  const handleRevEngine = useCallback(() => {
    engineRef.current?.revEngine();
  }, []);

  const handleCycleCar = useCallback((dir: -1 | 1) => {
    engineRef.current?.cycleCar(dir);
  }, []);

  const handleSelectCar = useCallback(
    (carId: PlayerCarId) => {
      const curIdx = PLAYER_CARS.findIndex((c) => c.id === hud.selectedCarId);
      const nextIdx = PLAYER_CARS.findIndex((c) => c.id === carId);
      const dir: -1 | 1 = nextIdx < curIdx ? -1 : 1;
      engineRef.current?.selectCar(carId, dir);
    },
    [hud.selectedCarId]
  );

  const hornTouchHandlers = {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      engineRef.current?.startHorn();
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      engineRef.current?.stopHorn();
    },
    onPointerCancel: () => engineRef.current?.stopHorn(),
    onPointerLeave: () => engineRef.current?.stopHorn(),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };

  const handlePauseToggle = useCallback(() => {
    if (!engineRef.current) return;
    if (hud.phase === "playing") engineRef.current.pauseGame();
    else if (hud.phase === "paused") engineRef.current.resumeGame();
  }, [hud.phase]);

  const handleMenu = useCallback(() => {
    setPopups([]);
    engineRef.current?.returnToMenu();
  }, []);

  const handleMuteToggle = useCallback(() => {
    const next = !muted;
    setMuted(next);
    engineRef.current?.setMuted(next);
  }, [muted]);

  const touchBtnHandlers = (key: keyof InputState) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      setControl(key, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      setControl(key, false);
    },
    onPointerCancel: () => setControl(key, false),
    onPointerLeave: () => setControl(key, false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const isNewRecord = hud.phase === "gameover" && hud.score > 0 && hud.score >= hud.bestScore;
  const activeCarIndex = Math.max(
    0,
    PLAYER_CARS.findIndex((c) => c.id === hud.selectedCarId)
  );
  const activeCar = getPlayerCarConfig(hud.selectedCarId);
  const showCarSwitcher =
    hud.phase === "menu" && splashComplete && !tuningOpen && hud.modelsReady;

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#05070b] select-none">
      {/* Real 0% to 100% Dynamic Loading Screen Overlay */}
      <LoadingSplash
        progress={hud.loadingProgress}
        isReady={hud.modelsReady}
        error={hud.loadError}
        minDurationMs={4000}
        onComplete={handleSplashComplete}
      />

      {/* Live 3D Three.js Canvas */}
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      {/* Nitro Speed Edge Vignette */}
      {hud.phase === "playing" && hud.isNitroActive && (
        <div className="pointer-events-none absolute inset-0 speed-vignette z-10" />
      )}

      {/* Brief Impact Flash & Soft Red Edge Vignette on Collision */}
      {hud.crashFlash > 0.01 && (
        <div
          className="pointer-events-none absolute inset-0 z-30"
          style={{
            opacity: Math.min(1, hud.crashFlash),
            background:
              "radial-gradient(ellipse at center, rgba(255,235,215,0.16) 0%, rgba(220,38,38,0.12) 55%, rgba(185,28,28,0.62) 100%)",
          }}
        />
      )}

      {/* Subtle Top & Bottom Atmospheric Contrast Scrims on Start Screen */}
      {hud.phase === "menu" && splashComplete && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-black/60 via-black/25 to-transparent z-10" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/70 via-black/28 to-transparent z-10" />
        </>
      )}

      {/* ===================== START SCREEN OVERLAY ===================== */}
      {hud.phase === "menu" && splashComplete && (
        <div
          className={`pointer-events-none absolute inset-0 z-20 flex flex-col justify-between px-4 py-5 sm:py-8 ${
            tuningOpen ? "items-start md:pl-8" : "items-center"
          }`}
        >
          {/* Top / Upper-Center: Title + Weather Selector + TYUNING Button */}
          <div
            className={`pointer-events-auto flex flex-col gap-3 sm:gap-4 mt-1 sm:mt-3 transition-all duration-300 ${
              tuningOpen ? "items-center md:items-start w-full md:w-auto" : "items-center"
            }`}
          >
            {/* Sleek Racing Typography Title */}
            <div className={`flex flex-col ${tuningOpen ? "items-center md:items-start" : "items-center"}`}>
              <div className="flex items-center gap-2 mb-1">
                <span className="h-[2px] w-7 bg-[#00a2ff] rounded-full" />
                <span className="text-[11px] font-bold tracking-[0.28em] uppercase text-[#7dd3fc] drop-shadow">
                  Endless Highway 3D
                </span>
                <span className="h-[2px] w-7 bg-[#00a2ff] rounded-full" />
              </div>
              <h1
                className={`font-black italic tracking-tighter leading-none text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.65)] transition-all duration-300 ${
                  tuningOpen ? "text-4xl sm:text-5xl md:text-6xl" : "text-5xl sm:text-7xl md:text-8xl"
                }`}
              >
                Racing<span className="text-[#00a2ff]">Goo</span>
              </h1>
            </div>

            {/* Weather Selector + TYUNING Button */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <div
                role="group"
                aria-label="Weather selector"
                className="flex items-center gap-1 sm:gap-2 p-1.5 rounded-2xl bg-black/45 backdrop-blur-md border border-white/15 shadow-2xl"
              >
                {WEATHER_OPTIONS.map((w) => {
                  const Icon = w.icon;
                  const active = hud.weather === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => handleWeatherChange(w.id)}
                      className={`group flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 rounded-xl border text-xs sm:text-sm font-bold transition-all duration-200 cursor-pointer ${
                        active
                          ? w.activeClass
                          : "bg-white/5 text-white/85 border-transparent hover:bg-white/15 hover:text-white"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="flex items-center gap-1 leading-none">
                        <span>{w.uz}</span>
                        <span
                          className={`hidden sm:inline text-[11px] font-semibold ${
                            active ? "opacity-75" : "text-white/55"
                          }`}
                        >
                          ({w.en})
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Stylish TYUNING Button */}
              <button
                type="button"
                onClick={() => handleToggleTuning(!tuningOpen)}
                aria-expanded={tuningOpen}
                className={`group flex items-center gap-2 px-4 sm:px-5 py-3 rounded-2xl border backdrop-blur-md text-xs sm:text-sm font-black italic tracking-wider uppercase transition-all duration-200 cursor-pointer shadow-2xl ${
                  tuningOpen
                    ? "bg-[#00a2ff] text-white border-[#7dd3fc] shadow-[0_0_28px_rgba(0,162,255,0.65)]"
                    : "bg-black/50 text-white border-[#00a2ff]/55 hover:bg-[#00a2ff] hover:border-white hover:shadow-[0_0_28px_rgba(0,162,255,0.55)]"
                }`}
              >
                <Wrench className="w-4 h-4 shrink-0 text-[#38bdf8] group-hover:text-white transition-transform duration-200 group-hover:rotate-12" />
                <span>TYUNING</span>
              </button>
            </div>

            {/* Best Score Badge (only when player has a record and tuning panel closed) */}
            {hud.bestScore > 0 && !tuningOpen && (
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/40 backdrop-blur-sm border border-white/10 text-xs font-bold text-amber-300">
                <Trophy className="w-3.5 h-3.5" />
                <span className="font-[family-name:var(--font-mono)]">
                  BEST {hud.bestScore.toLocaleString()}
                </span>
              </div>
            )}
          </div>

          {/* Very Bottom: Car Badge + Controls Hint + Bold Prominent PLAY Button (hidden while Tuning panel is open) */}
          {!tuningOpen && (
            <div className="pointer-events-auto flex flex-col items-center gap-2.5 sm:gap-3 w-full max-w-sm mb-1 sm:mb-2">
              {/* Compact Minimal Selected Car Badge */}
              {hud.modelsReady && (
                <div className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-black/50 backdrop-blur-md border border-white/15 shadow-lg">
                  <span className="text-xs font-black italic tracking-wider uppercase text-white">
                    {activeCar.name}
                  </span>
                  <div className="flex items-center gap-1.5" role="tablist" aria-label="Choose car">
                    {PLAYER_CARS.map((car) => {
                      const selected = car.id === hud.selectedCarId;
                      return (
                        <button
                          key={car.id}
                          type="button"
                          role="tab"
                          aria-selected={selected}
                          aria-label={car.name}
                          onClick={() => handleSelectCar(car.id)}
                          className={`rounded-full transition-all duration-200 cursor-pointer ${
                            selected
                              ? "w-4 h-1.5 bg-[#00a2ff] shadow-[0_0_10px_rgba(0,162,255,0.9)]"
                              : "w-1.5 h-1.5 bg-white/35 hover:bg-white/70"
                          }`}
                        />
                      );
                    })}
                  </div>
                  <span className="font-[family-name:var(--font-mono)] text-[10px] font-bold text-[#7dd3fc] tabular-nums">
                    {activeCarIndex + 1}/{PLAYER_CARS.length}
                  </span>
                </div>
              )}

              {/* Compact Desktop Controls Hint */}
              {!isTouchDevice && (
                <div className="flex items-center gap-2 text-[11px] font-semibold tracking-wider text-white/80 bg-black/35 backdrop-blur-sm px-3.5 py-1.5 rounded-full border border-white/10">
                  <span>
                    <kbd className="px-1.5 py-0.5 rounded bg-white/15 text-white font-[family-name:var(--font-mono)]">
                      A/D
                    </kbd>{" "}
                    Steer
                  </span>
                  <span className="text-white/30">•</span>
                  <span>
                    <kbd className="px-1.5 py-0.5 rounded bg-white/15 text-white font-[family-name:var(--font-mono)]">
                      W/S
                    </kbd>{" "}
                    Gas/Brake
                  </span>
                  <span className="text-white/30">•</span>
                  <span>
                    <kbd className="px-1.5 py-0.5 rounded bg-[#00a2ff]/30 text-[#7dd3fc] font-[family-name:var(--font-mono)]">
                      SPACE
                    </kbd>{" "}
                    Nitro
                  </span>
                  <span className="text-white/30">•</span>
                  <span>
                    <kbd className="px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-300 font-[family-name:var(--font-mono)]">
                      H
                    </kbd>{" "}
                    Signal
                  </span>
                </div>
              )}

              {hud.loadError ? (
                <div className="w-full px-4 py-3 rounded-xl bg-red-950/80 border border-red-500/50 text-center text-sm text-red-200">
                  {hud.loadError}
                </div>
              ) : !hud.modelsReady ? (
                <div className="w-64 flex flex-col items-center gap-2">
                  <div className="text-xs font-bold tracking-[0.2em] uppercase text-white/90">
                    Loading Garage… {Math.round(hud.loadingProgress * 100)}%
                  </div>
                  <div className="w-full h-2 rounded-full bg-white/20 overflow-hidden">
                    <div
                      className="h-full bg-[#00a2ff] transition-all duration-150"
                      style={{ width: `${Math.max(8, hud.loadingProgress * 100)}%` }}
                    />
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handlePlay}
                  className="group relative w-64 sm:w-72 py-4 px-8 rounded-2xl bg-white text-black font-black italic text-2xl sm:text-3xl tracking-wider uppercase flex items-center justify-center gap-3 border-2 border-white shadow-[0_12px_40px_rgba(0,0,0,0.55),0_0_24px_rgba(0,162,255,0.4)] hover:bg-[#00a2ff] hover:text-white hover:border-[#7dd3fc] hover:shadow-[0_12px_42px_rgba(0,162,255,0.6)] active:scale-95 transition-all duration-200 cursor-pointer overflow-hidden"
                >
                  <span className="absolute inset-y-0 left-0 w-2 bg-[#00a2ff] group-hover:bg-white transition-colors" />
                  <Play className="w-7 h-7 fill-current" />
                  <span>PLAY</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Start Screen Left (<) and Right (>) Garage Car Switcher Buttons */}
      {showCarSwitcher && (
        <>
          <button
            type="button"
            onClick={() => handleCycleCar(-1)}
            aria-label="Previous car"
            className="fixed left-3 md:left-6 top-1/2 -translate-y-1/2 z-30 w-11 h-11 sm:w-12 sm:h-12 md:w-14 md:h-14 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-white flex items-center justify-center shadow-[0_8px_28px_rgba(0,0,0,0.45)] hover:bg-[#00a2ff]/25 hover:border-[#38bdf8] hover:shadow-[0_0_24px_rgba(0,162,255,0.65)] active:scale-90 transition-all duration-200 cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6 sm:w-7 sm:h-7 -ml-0.5" />
          </button>
          <button
            type="button"
            onClick={() => handleCycleCar(1)}
            aria-label="Next car"
            className="fixed right-3 md:right-6 top-1/2 -translate-y-1/2 z-30 w-11 h-11 sm:w-12 sm:h-12 md:w-14 md:h-14 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-white flex items-center justify-center shadow-[0_8px_28px_rgba(0,0,0,0.45)] hover:bg-[#00a2ff]/25 hover:border-[#38bdf8] hover:shadow-[0_0_24px_rgba(0,162,255,0.65)] active:scale-90 transition-all duration-200 cursor-pointer"
          >
            <ChevronRight className="w-6 h-6 sm:w-7 sm:h-7 ml-0.5" />
          </button>
        </>
      )}

      {/* Glassmorphic Tuning Panel */}
      {hud.phase === "menu" && splashComplete && tuningOpen && (
        <TuningPanel
          tuning={tuning}
          selectedCar={activeCar}
          onChange={handleTuningChange}
          onRevEngine={handleRevEngine}
          onClose={() => handleToggleTuning(false)}
        />
      )}

      {/* Top-Right Mute Button on Start Screen */}
      {hud.phase === "menu" && splashComplete && (
        <button
          type="button"
          onClick={handleMuteToggle}
          aria-label={muted ? "Unmute sound" : "Mute sound"}
          className="absolute top-4 right-4 z-30 p-2.5 rounded-xl bg-black/45 backdrop-blur-md border border-white/15 text-white/90 hover:bg-white/20 transition cursor-pointer"
        >
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      )}

      {/* ===================== IN-GAME HUD ===================== */}
      {(hud.phase === "playing" || hud.phase === "paused") && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
          {/* Top Bar: Score/Distance & Pause/Mute */}
          <div className="flex items-start justify-between gap-2">
            {/* Score + Distance + Combo */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-black/50 backdrop-blur-md border border-white/12 shadow-lg">
                <div>
                  <div className="text-[10px] font-bold tracking-[0.18em] uppercase text-white/60">
                    Score
                  </div>
                  <div className="font-[family-name:var(--font-mono)] text-xl sm:text-2xl font-extrabold leading-none text-white">
                    {hud.score.toLocaleString()}
                  </div>
                </div>
                <div className="h-7 w-[1px] bg-white/15" />
                <div>
                  <div className="text-[10px] font-bold tracking-[0.18em] uppercase text-white/60">
                    Dist
                  </div>
                  <div className="font-[family-name:var(--font-mono)] text-lg sm:text-xl font-bold leading-none text-[#7dd3fc]">
                    {hud.distanceM.toLocaleString()}
                    <span className="text-xs font-semibold text-white/65 ml-0.5">m</span>
                  </div>
                </div>
              </div>

              {/* Active Combo Multiplier Badge */}
              {hud.combo > 1 && (
                <div className="w-fit flex flex-col gap-1 px-3 py-1 rounded-xl bg-[#00a2ff]/90 text-white shadow-[0_0_20px_rgba(0,162,255,0.55)]">
                  <div className="flex items-center gap-1 text-xs font-black italic tracking-wider">
                    <Flame className="w-3.5 h-3.5 fill-current" />
                    <span>COMBO x{hud.combo}</span>
                  </div>
                  <div className="w-24 h-1 rounded-full bg-black/25 overflow-hidden">
                    <div
                      className="h-full bg-white"
                      style={{ width: `${hud.comboTimer * 100}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Pause & Audio Buttons */}
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={handleMuteToggle}
                aria-label={muted ? "Unmute sound" : "Mute sound"}
                className="p-2.5 rounded-xl bg-black/50 backdrop-blur-md border border-white/15 text-white hover:bg-white/20 transition cursor-pointer"
              >
                {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
              <button
                type="button"
                onClick={handlePauseToggle}
                aria-label="Pause game"
                className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-black/50 backdrop-blur-md border border-white/15 text-white font-bold text-xs uppercase tracking-wider hover:bg-white/20 transition cursor-pointer"
              >
                <Pause className="w-4 h-4" />
                <span className="hidden sm:inline">Pause</span>
              </button>
            </div>
          </div>

          {/* Near-Miss Floating Popups */}
          <div className="pointer-events-none absolute top-[22%] left-1/2 -translate-x-1/2 w-full flex flex-col items-center">
            {popups.map((p) => (
              <div
                key={p.id}
                className="animate-near-miss absolute px-4 py-1.5 rounded-full bg-gradient-to-r from-[#00a2ff] via-sky-400 to-[#00a2ff] text-white font-black italic text-base sm:text-xl tracking-wide whitespace-nowrap border border-white/40 shadow-[0_0_26px_rgba(0,162,255,0.85)]"
              >
                {p.label}
              </div>
            ))}
          </div>

          {/* Bottom Telemetry: Digital Speedometer + Nitro Bar */}
          <div
            className={`flex flex-col items-center ${
              isTouchDevice ? "mb-[116px] sm:mb-24" : "mb-1"
            }`}
          >
            <div className="flex flex-col items-center gap-2 px-5 py-2.5 rounded-2xl bg-black/55 backdrop-blur-md border border-white/15 shadow-2xl min-w-[200px] sm:min-w-[250px]">
              {/* Digital Speedometer */}
              <div className="flex items-baseline gap-1.5">
                <Gauge className="w-4 h-4 text-[#00a2ff] self-center mr-0.5" />
                <span
                  className={`font-[family-name:var(--font-mono)] text-3xl sm:text-4xl font-extrabold leading-none tabular-nums tracking-tight ${
                    hud.isNitroActive ? "text-[#38bdf8]" : "text-white"
                  }`}
                >
                  {String(hud.speedKmh).padStart(3, "0")}
                </span>
                <span className="text-[11px] font-bold tracking-widest uppercase text-white/60">
                  KM/H
                </span>
              </div>

              {/* Nitro Boost Bar */}
              <div className="w-full flex items-center gap-2">
                <Zap
                  className={`w-3.5 h-3.5 shrink-0 ${
                    hud.isNitroActive
                      ? "text-[#38bdf8] fill-current"
                      : "text-[#00a2ff]"
                  }`}
                />
                <div
                  className={`flex-1 h-2.5 rounded-full bg-white/15 overflow-hidden border border-white/10 ${
                    hud.isNitroActive ? "animate-nitro-pulse" : ""
                  }`}
                >
                  <div
                    className={`h-full rounded-full transition-all duration-75 ${
                      hud.isNitroActive
                        ? "bg-gradient-to-r from-[#00a2ff] via-cyan-300 to-white"
                        : "bg-gradient-to-r from-blue-600 to-[#00a2ff]"
                    }`}
                    style={{ width: `${hud.nitro}%` }}
                  />
                </div>
                <span className="font-[family-name:var(--font-mono)] text-[10px] font-bold text-white/70 w-7 text-right">
                  {hud.nitro}%
                </span>
              </div>

              {/* Subtle HUD Horn Indicator Pulse when Honking */}
              {hud.isHornActive && (
                <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/25 border border-amber-400/60 text-amber-300 text-[10px] font-black tracking-widest uppercase animate-pulse">
                  <Megaphone className="w-3 h-3" />
                  <span>SIGNAL</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================== MOBILE TOUCH CONTROLS ===================== */}
      {hud.phase === "playing" && isTouchDevice && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex items-end justify-between px-4 pb-5 pt-2">
          {/* Bottom-Left: Steering Left / Right */}
          <div className="pointer-events-auto flex items-center gap-3">
            <button
              type="button"
              aria-label="Steer left"
              {...touchBtnHandlers("left")}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-black/50 backdrop-blur-md border-2 border-white/25 text-white flex items-center justify-center active:bg-[#00a2ff] active:border-white active:scale-95 transition-transform"
            >
              <ChevronLeft className="w-9 h-9" />
            </button>
            <button
              type="button"
              aria-label="Steer right"
              {...touchBtnHandlers("right")}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-black/50 backdrop-blur-md border-2 border-white/25 text-white flex items-center justify-center active:bg-[#00a2ff] active:border-white active:scale-95 transition-transform"
            >
              <ChevronRight className="w-9 h-9" />
            </button>
          </div>

          {/* Bottom-Right: Horn + Nitro + Brake + Gas */}
          <div className="pointer-events-auto flex flex-col items-end gap-2">
            <button
              type="button"
              aria-label="Car horn"
              {...hornTouchHandlers}
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl backdrop-blur-md border-2 flex items-center justify-center transition-all ${
                hud.isHornActive
                  ? "bg-amber-400 border-white text-slate-950 scale-95 shadow-[0_0_24px_rgba(251,191,36,0.9)]"
                  : "bg-black/55 border-amber-400/55 text-amber-300 active:bg-amber-400 active:text-slate-950"
              }`}
            >
              <Megaphone className={`w-5 h-5 ${hud.isHornActive ? "animate-pulse" : ""}`} />
            </button>
            <div className="flex items-end gap-2.5">
              <button
                type="button"
                aria-label="Nitro boost"
                {...touchBtnHandlers("nitro")}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#00a2ff]/80 backdrop-blur-md border-2 border-[#7dd3fc] text-white flex flex-col items-center justify-center font-black text-[10px] tracking-wider shadow-[0_0_20px_rgba(0,162,255,0.5)] active:bg-white active:text-[#00a2ff] active:scale-95 transition-transform"
              >
                <Zap className="w-5 h-5 fill-current" />
                <span>NOS</span>
              </button>
              <button
                type="button"
                aria-label="Brake"
                {...touchBtnHandlers("down")}
                className="w-14 h-16 sm:w-16 sm:h-20 rounded-2xl bg-red-600/75 backdrop-blur-md border-2 border-red-300/60 text-white flex items-center justify-center font-black text-[11px] tracking-wider uppercase active:bg-red-500 active:scale-95 transition-transform"
              >
                BRK
              </button>
              <button
                type="button"
                aria-label="Accelerate"
                {...touchBtnHandlers("up")}
                className="w-16 h-20 sm:w-20 sm:h-24 rounded-2xl bg-white/90 backdrop-blur-md border-2 border-white text-slate-950 flex items-center justify-center font-black text-xs tracking-wider uppercase shadow-xl active:bg-[#00a2ff] active:text-white active:scale-95 transition-transform"
              >
                GAS
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== PAUSE OVERLAY ===================== */}
      {hud.phase === "paused" && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-xs rounded-3xl bg-slate-950/90 border border-white/15 p-6 shadow-2xl flex flex-col items-center gap-4">
            <h2 className="text-3xl font-black italic tracking-tight text-white">
              PAUSED
            </h2>

            {/* Quick Weather Switch While Paused */}
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-white/5 border border-white/10 w-full justify-center">
              {WEATHER_OPTIONS.map((w) => {
                const Icon = w.icon;
                const active = hud.weather === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => handleWeatherChange(w.id)}
                    className={`flex-1 flex items-center justify-center gap-1 py-2 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      active ? "bg-[#00a2ff] text-white" : "text-white/70 hover:bg-white/10"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{w.uz}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-2.5 w-full mt-1">
              <button
                type="button"
                onClick={handlePauseToggle}
                className="w-full py-3 rounded-xl bg-white text-black font-black italic tracking-wider uppercase flex items-center justify-center gap-2 hover:bg-[#00a2ff] hover:text-white transition cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Resume
              </button>
              <button
                type="button"
                onClick={handlePlay}
                className="w-full py-3 rounded-xl bg-white/10 text-white font-bold tracking-wider uppercase flex items-center justify-center gap-2 border border-white/15 hover:bg-white/20 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Restart
              </button>
              <button
                type="button"
                onClick={handleMenu}
                className="w-full py-3 rounded-xl bg-transparent text-white/80 font-bold tracking-wider uppercase flex items-center justify-center gap-2 hover:bg-white/10 transition cursor-pointer"
              >
                <Home className="w-4 h-4" />
                Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== GAME OVER OVERLAY ===================== */}
      {hud.phase === "gameover" && (
        <div className="animate-backdrop-in absolute inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="animate-gameover-in w-full max-w-sm rounded-3xl bg-slate-950/92 border border-white/15 p-6 sm:p-7 shadow-2xl flex flex-col items-center gap-5">
            <div className="flex flex-col items-center gap-1">
              {isNewRecord && (
                <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 text-[11px] font-black tracking-widest uppercase mb-1">
                  <Trophy className="w-3 h-3" /> New Best Score!
                </span>
              )}
              <h2 className="text-4xl font-black italic tracking-tight text-white">
                GAME <span className="text-[#00a2ff]">OVER</span>
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 w-full">
              <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center">
                <div className="text-[10px] font-bold tracking-[0.18em] uppercase text-white/55">
                  Score
                </div>
                <div className="font-[family-name:var(--font-mono)] text-2xl font-extrabold text-white mt-0.5">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center">
                <div className="text-[10px] font-bold tracking-[0.18em] uppercase text-amber-300/80">
                  Best Score
                </div>
                <div className="font-[family-name:var(--font-mono)] text-2xl font-extrabold text-amber-300 mt-0.5">
                  {hud.bestScore.toLocaleString()}
                </div>
              </div>
              <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center">
                <div className="text-[10px] font-bold tracking-[0.18em] uppercase text-white/55">
                  Distance
                </div>
                <div className="font-[family-name:var(--font-mono)] text-xl font-bold text-[#7dd3fc] mt-0.5">
                  {hud.distanceM.toLocaleString()}m
                </div>
              </div>
              <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center">
                <div className="text-[10px] font-bold tracking-[0.18em] uppercase text-white/55">
                  Near Misses
                </div>
                <div className="font-[family-name:var(--font-mono)] text-xl font-bold text-white mt-0.5">
                  {hud.nearMissCount}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 w-full">
              <button
                type="button"
                onClick={handlePlay}
                className="w-full py-3.5 rounded-2xl bg-white text-black font-black italic text-lg tracking-wider uppercase flex items-center justify-center gap-2 hover:bg-[#00a2ff] hover:text-white transition shadow-[0_0_24px_rgba(0,162,255,0.45)] cursor-pointer"
              >
                <RotateCcw className="w-5 h-5" />
                Play Again
              </button>
              <button
                type="button"
                onClick={handleMenu}
                className="w-full py-2.5 rounded-xl bg-white/5 border border-white/10 text-white/85 font-bold text-sm tracking-wider uppercase flex items-center justify-center gap-2 hover:bg-white/15 transition cursor-pointer"
              >
                <Home className="w-4 h-4" />
                Start Screen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
