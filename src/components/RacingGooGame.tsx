"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Flag,
  Flame,
  Gauge,
  Home,
  LayoutGrid,
  Maximize2,
  Megaphone,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  ShieldAlert,
  Siren,
  Snowflake,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import {
  DEFAULT_PLATE_CONFIG,
  DEFAULT_PLAYER_CAR_ID,
  detectMobileMode,
  getDefaultGraphicsSettings,
  getPlayerCarConfig,
  loadGraphicsSettings,
  PLAYER_CARS,
  RACE_DISTANCE_M,
} from "@/game/constants";
import { loadPlateConfig } from "@/game/licensePlate";
import { RacingGameEngine } from "@/game/RacingGameEngine";
import { DEFAULT_TUNING, loadTuning } from "@/game/tuning";
import {
  CarPlateConfig,
  CarTuningConfig,
  GraphicsSettings,
  HudSnapshot,
  InputState,
  NearMissPopup,
  PlayerCarId,
  WeatherMode,
} from "@/game/types";
import InstallPromptButton from "./InstallPromptButton";
import LoadingSplash from "./LoadingSplash";
import ModeSelectModal from "./ModeSelectModal";
import PlateModal, { MiniPlateIcon } from "./PlateModal";
import SettingsModal from "./SettingsModal";
import TuningPanel from "./TuningPanel";

const INITIAL_HUD: HudSnapshot = {
  phase: "menu",
  mode: "endless",
  weather: "sunny",
  selectedCarId: DEFAULT_PLAYER_CAR_ID,
  speedKmh: 0,
  score: 0,
  bestScore: 0,
  distanceM: 0,
  nitro: 100,
  isNitroActive: false,
  isHornActive: false,
  autoGas: false,
  crashFlash: 0,
  combo: 1,
  comboTimer: 0,
  nearMissCount: 0,
  loadingProgress: 0,
  modelsReady: false,
  loadError: null,
  fps: 60,
  raceWins: 0,
  countdownValue: -1,
  raceDistanceTotal: RACE_DISTANCE_M,
  rivalDistanceM: 0,
  raceGapM: 0,
  raceRank: 1,
  raceTimeSec: 0,
  raceTopSpeedKmh: 0,
  raceOutcome: "none",
  rivalMarker: { visible: false, x: 0, y: 0, distanceM: 0 },
  policeBestDistanceM: 0,
  policeGapM: 15,
  bustedProgress: 0,
  policeWarningText: null,
  policeTimeSec: 0,
  policeIsNewRecord: false,
  policeBustedOverlayReady: false,
};

function formatRaceTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = clamped - mins * 60;
  const wholeSec = Math.floor(rem);
  const tenths = Math.floor((rem - wholeSec) * 10);
  return `${mins}:${String(wholeSec).padStart(2, "0")}.${tenths}`;
}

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
  const [isMobile, setIsMobile] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const [isShortScreen, setIsShortScreen] = useState(false);
  const [isSmallPortrait, setIsSmallPortrait] = useState(false);
  const isShortLandscape = isShortScreen && !isPortrait;
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenToast, setFullscreenToast] = useState<string | null>(null);
  const fsToastTimerRef = useRef<number | null>(null);
  const [tuningOpen, setTuningOpen] = useState(false);
  const [plateOpen, setPlateOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [modeSelectOpen, setModeSelectOpen] = useState(false);
  const [graphicsSettings, setGraphicsSettings] = useState<GraphicsSettings>(() =>
    getDefaultGraphicsSettings(false)
  );
  const [tuning, setTuning] = useState<CarTuningConfig>(DEFAULT_TUNING);
  const [plate, setPlate] = useState<CarPlateConfig>(DEFAULT_PLATE_CONFIG);
  const [splashComplete, setSplashComplete] = useState(false);

  // True multi-touch active button states & pointer ID trackers (zero stuck buttons)
  const [steerActive, setSteerActive] = useState<"left" | "right" | null>(null);
  const [gasActive, setGasActive] = useState(false);
  const [brakeActive, setBrakeActive] = useState(false);
  const [nitroActiveBtn, setNitroActiveBtn] = useState(false);
  const steerPadRef = useRef<HTMLDivElement | null>(null);
  const steerPointerIdRef = useRef<number | null>(null);
  const gasPointerIdRef = useRef<number | null>(null);
  const brakePointerIdRef = useRef<number | null>(null);
  const hornPointerIdRef = useRef<number | null>(null);
  const nitroPointerIdRef = useRef<number | null>(null);

  const handleSplashComplete = useCallback(() => {
    setSplashComplete(true);
  }, []);

  // Sync persisted tuning, plate & graphics settings on mount
  useEffect(() => {
    setTuning(loadTuning());
    setPlate(loadPlateConfig());
    setGraphicsSettings(loadGraphicsSettings(detectMobileMode()));
  }, []);

  // Register lightweight PWA service worker safely (HTTPS or localhost only, safe in Blobex iframe)
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    try {
      const host = window.location.hostname;
      const isLocal = host === "localhost" || host === "127.0.0.1" || host === "::1";
      const isHttps = window.location.protocol === "https:";
      if (!isHttps && !isLocal) return;

      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Silently ignore if blocked by iframe sandbox / privacy mode
      });
    } catch {
      // Silently ignore inside restricted iframe environments
    }
  }, []);

  // Instant automatic Mobile Mode + orientation + height-aware responsive detection
  const updateViewportFlags = useCallback(() => {
    const mobile = detectMobileMode();
    const vw = window.visualViewport?.width ?? window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const portrait = vh > vw;
    setIsMobile(mobile);
    setIsPortrait(portrait);
    setIsShortScreen(vh <= 540);
    setIsSmallPortrait(vw <= 480 && portrait);
    engineRef.current?.forceResize();
  }, []);

  useEffect(() => {
    updateViewportFlags();
    window.addEventListener("resize", updateViewportFlags);
    window.addEventListener("orientationchange", updateViewportFlags);
    window.visualViewport?.addEventListener("resize", updateViewportFlags);
    return () => {
      window.removeEventListener("resize", updateViewportFlags);
      window.removeEventListener("orientationchange", updateViewportFlags);
      window.visualViewport?.removeEventListener("resize", updateViewportFlags);
    };
  }, [updateViewportFlags]);

  // Track Fullscreen API state (standard + WebKit vendor prefix) & resize engine promptly
  const scheduleEngineResize = useCallback(() => {
    updateViewportFlags();
    window.setTimeout(updateViewportFlags, 100);
    window.setTimeout(updateViewportFlags, 300);
  }, [updateViewportFlags]);

  useEffect(() => {
    const readFsState = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
      scheduleEngineResize();
    };
    readFsState();
    document.addEventListener("fullscreenchange", readFsState);
    document.addEventListener("webkitfullscreenchange", readFsState);
    return () => {
      document.removeEventListener("fullscreenchange", readFsState);
      document.removeEventListener("webkitfullscreenchange", readFsState);
      if (fsToastTimerRef.current !== null) {
        window.clearTimeout(fsToastTimerRef.current);
        fsToastTimerRef.current = null;
      }
    };
  }, [scheduleEngineResize]);

  const showFullscreenFallbackToast = useCallback(() => {
    setFullscreenToast(
      "To'liq ekran uchun tepa-o'ngdagi ⋮ → Chrome'da ochish ni bosing"
    );
    if (fsToastTimerRef.current !== null) {
      window.clearTimeout(fsToastTimerRef.current);
    }
    fsToastTimerRef.current = window.setTimeout(() => {
      fsToastTimerRef.current = null;
      setFullscreenToast(null);
    }, 4000);
  }, []);

  const enterFullscreen = useCallback(
    async (showFallbackOnError = false) => {
      if (typeof document === "undefined") return;
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      if (doc.fullscreenElement || doc.webkitFullscreenElement) return;

      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      const req = el.requestFullscreen ?? el.webkitRequestFullscreen;
      if (!req) {
        if (showFallbackOnError) showFullscreenFallbackToast();
        return;
      }

      try {
        const res = req.call(el);
        if (res && typeof (res as Promise<void>).then === "function") {
          await res;
        }
        try {
          window.scrollTo(0, 1);
        } catch {
          // ignore
        }
        scheduleEngineResize();
      } catch {
        if (showFallbackOnError) showFullscreenFallbackToast();
      }
    },
    [scheduleEngineResize, showFullscreenFallbackToast]
  );

  const exitFullscreen = useCallback(async () => {
    if (typeof document === "undefined") return;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (!doc.fullscreenElement && !doc.webkitFullscreenElement) return;
    const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen;
    if (!exit) return;
    try {
      const res = exit.call(doc);
      if (res && typeof (res as Promise<void>).then === "function") {
        await res;
      }
      scheduleEngineResize();
    } catch {
      // ignore
    }
  }, [scheduleEngineResize]);

  const handleToggleFullscreen = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (isFullscreen) {
        void exitFullscreen();
      } else {
        void enterFullscreen(true);
      }
    },
    [isFullscreen, enterFullscreen, exitFullscreen]
  );

  // Unlock Web Audio on the very first touch / pointer interaction (iOS Safari & mobile Chrome)
  useEffect(() => {
    const unlockOnce = () => {
      engineRef.current?.unlockAudio();
      window.removeEventListener("pointerdown", unlockOnce);
      window.removeEventListener("touchstart", unlockOnce);
    };
    window.addEventListener("pointerdown", unlockOnce, { passive: true });
    window.addEventListener("touchstart", unlockOnce, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlockOnce);
      window.removeEventListener("touchstart", unlockOnce);
    };
  }, []);

  const clearTouchStates = useCallback(() => {
    steerPointerIdRef.current = null;
    gasPointerIdRef.current = null;
    brakePointerIdRef.current = null;
    hornPointerIdRef.current = null;
    nitroPointerIdRef.current = null;
    setSteerActive(null);
    setGasActive(false);
    setBrakeActive(false);
    setNitroActiveBtn(false);
    engineRef.current?.resetInputs();
  }, []);

  // Guarantee zero stuck touch controls when leaving playing state or blurring window
  useEffect(() => {
    if (hud.phase !== "playing") {
      clearTouchStates();
    }
  }, [hud.phase, clearTouchStates]);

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
        case "Space":
          return "down";
        case "ShiftLeft":
        case "ShiftRight":
          return "nitro";
        default:
          return null;
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable === true;

      if (e.code === "Escape" || (!isTyping && e.code === "KeyP")) {
        if (settingsOpen && e.code === "Escape") {
          setSettingsOpen(false);
          return;
        }
        if (modeSelectOpen && e.code === "Escape") {
          setModeSelectOpen(false);
          return;
        }
        if (hud.phase === "menu" && plateOpen && e.code === "Escape") {
          setPlateOpen(false);
          engine.setPlateMode(false);
          return;
        }
        if (hud.phase === "menu" && tuningOpen && e.code === "Escape") {
          setTuningOpen(false);
          engine.setTuningMode(false);
          return;
        }
        if (hud.phase === "playing") engine.pauseGame();
        else if (hud.phase === "paused") engine.resumeGame();
        return;
      }

      if (settingsOpen || plateOpen || modeSelectOpen || isTyping) return;

      if (e.code === "KeyH" && !e.repeat) {
        if (splashComplete && (hud.phase === "playing" || hud.phase === "menu")) {
          e.preventDefault();
          engine.startHorn();
        }
        return;
      }

      if (e.code === "Enter" && splashComplete && !tuningOpen && !plateOpen && hud.modelsReady) {
        if (hud.phase === "menu") {
          setModeSelectOpen(true);
          return;
        }
        if (hud.phase === "gameover" || hud.phase === "racefinish" || (hud.phase === "busted" && hud.policeBustedOverlayReady)) {
          if (hud.mode === "race") engine.startRace();
          else if (hud.mode === "police") engine.startPoliceChase();
          else engine.startGame();
          return;
        }
      }

      // Cycle garage cars with ArrowLeft/ArrowRight or A/D on Start Screen (when Tyuning & Nomer are closed)
      if (hud.phase === "menu" && splashComplete && !tuningOpen && !plateOpen && hud.modelsReady) {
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
      clearTouchStates();
    };

    window.addEventListener("keydown", handleKeyDown, { passive: false });
    window.addEventListener("keyup", handleKeyUp, { passive: false });
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
    };
  }, [hud.phase, hud.mode, hud.modelsReady, hud.policeBustedOverlayReady, tuningOpen, plateOpen, settingsOpen, modeSelectOpen, splashComplete, clearTouchStates]);

  const handleAutoGasToggle = useCallback(() => {
    engineRef.current?.setAutoGas(!hud.autoGas);
  }, [hud.autoGas]);

  // Smooth thumb-slide steering pad handlers (sliding left <-> right switches direction cleanly)
  const applySteerFromClientX = useCallback((clientX: number) => {
    const pad = steerPadRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const dir: "left" | "right" = clientX < rect.left + rect.width * 0.5 ? "left" : "right";
    setSteerActive(dir);
    engineRef.current?.setTouchInput({
      left: dir === "left",
      right: dir === "right",
    });
  }, []);

  const steerPadHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      if (steerPointerIdRef.current !== null && steerPointerIdRef.current !== e.pointerId) {
        return;
      }
      steerPointerIdRef.current = e.pointerId;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      engineRef.current?.unlockAudio();
      applySteerFromClientX(e.clientX);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (steerPointerIdRef.current !== e.pointerId) return;
      e.preventDefault();
      applySteerFromClientX(e.clientX);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (steerPointerIdRef.current !== e.pointerId) return;
      e.preventDefault();
      steerPointerIdRef.current = null;
      setSteerActive(null);
      engineRef.current?.setTouchInput({ left: false, right: false });
    },
    onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => {
      if (steerPointerIdRef.current !== e.pointerId) return;
      steerPointerIdRef.current = null;
      setSteerActive(null);
      engineRef.current?.setTouchInput({ left: false, right: false });
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };

  const makePedalHandlers = (
    pointerRef: React.MutableRefObject<number | null>,
    onChange: (pressed: boolean) => void
  ) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      pointerRef.current = e.pointerId;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      engineRef.current?.unlockAudio();
      onChange(true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (pointerRef.current !== e.pointerId) return;
      e.preventDefault();
      pointerRef.current = null;
      onChange(false);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (pointerRef.current !== e.pointerId) return;
      pointerRef.current = null;
      onChange(false);
    },
    onPointerLeave: (e: React.PointerEvent<HTMLButtonElement>) => {
      // Only clear on leave if pointer capture is unavailable
      if (pointerRef.current !== e.pointerId) return;
      if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        pointerRef.current = null;
        onChange(false);
      }
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const handleWeatherChange = useCallback((mode: WeatherMode) => {
    engineRef.current?.applyWeather(mode);
  }, []);

  const handleOpenModeSelect = useCallback(() => {
    setTuningOpen(false);
    setPlateOpen(false);
    setSettingsOpen(false);
    engineRef.current?.setTuningMode(false);
    engineRef.current?.setPlateMode(false);
    setModeSelectOpen(true);
  }, []);

  const handlePlay = useCallback(() => {
    if (isMobile && !isFullscreen) void enterFullscreen(false);
    setPopups([]);
    setTuningOpen(false);
    setPlateOpen(false);
    setSettingsOpen(false);
    setModeSelectOpen(false);
    engineRef.current?.setTuningMode(false);
    engineRef.current?.setPlateMode(false);
    engineRef.current?.startGame();
  }, [isMobile, isFullscreen, enterFullscreen]);

  const handleStartRace = useCallback(() => {
    if (isMobile && !isFullscreen) void enterFullscreen(false);
    setPopups([]);
    setTuningOpen(false);
    setPlateOpen(false);
    setSettingsOpen(false);
    setModeSelectOpen(false);
    engineRef.current?.setTuningMode(false);
    engineRef.current?.setPlateMode(false);
    engineRef.current?.startRace();
  }, [isMobile, isFullscreen, enterFullscreen]);

  const handleStartPolice = useCallback(() => {
    if (isMobile && !isFullscreen) void enterFullscreen(false);
    setPopups([]);
    setTuningOpen(false);
    setPlateOpen(false);
    setSettingsOpen(false);
    setModeSelectOpen(false);
    engineRef.current?.setTuningMode(false);
    engineRef.current?.setPlateMode(false);
    engineRef.current?.startPoliceChase();
  }, [isMobile, isFullscreen, enterFullscreen]);

  const handleReopenModeSelect = useCallback(() => {
    setPopups([]);
    engineRef.current?.returnToMenu();
    setModeSelectOpen(true);
  }, []);

  const handleGraphicsChange = useCallback((next: GraphicsSettings) => {
    setGraphicsSettings(next);
    engineRef.current?.applyGraphicsSettings(next);
  }, []);

  const handleToggleTuning = useCallback(
    (open: boolean) => {
      setTuningOpen(open);
      if (open) {
        setPlateOpen(false);
        setSettingsOpen(false);
        setModeSelectOpen(false);
        clearTouchStates();
        engineRef.current?.setPlateMode(false);
      }
      engineRef.current?.setTuningMode(open);
    },
    [clearTouchStates]
  );

  const handleTogglePlate = useCallback(
    (open: boolean) => {
      setPlateOpen(open);
      if (open) {
        setTuningOpen(false);
        setSettingsOpen(false);
        setModeSelectOpen(false);
        clearTouchStates();
        engineRef.current?.setTuningMode(false);
      }
      engineRef.current?.setPlateMode(open);
    },
    [clearTouchStates]
  );

  const handleOpenSettings = useCallback(() => {
    setTuningOpen(false);
    setPlateOpen(false);
    setModeSelectOpen(false);
    engineRef.current?.setTuningMode(false);
    engineRef.current?.setPlateMode(false);
    clearTouchStates();
    setSettingsOpen(true);
  }, [clearTouchStates]);

  const handleTuningChange = useCallback((next: CarTuningConfig) => {
    setTuning(next);
    engineRef.current?.applyTuning(next);
  }, []);

  const handlePlateChange = useCallback((next: CarPlateConfig) => {
    setPlate(next);
    engineRef.current?.applyPlateConfig(next);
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

  const hornTouchHandlers = makePedalHandlers(hornPointerIdRef, (pressed) => {
    if (pressed) engineRef.current?.startHorn();
    else engineRef.current?.stopHorn();
  });

  const gasTouchHandlers = makePedalHandlers(gasPointerIdRef, (pressed) => {
    setGasActive(pressed);
    engineRef.current?.setTouchInput({ gas: pressed });
  });

  const brakeTouchHandlers = makePedalHandlers(brakePointerIdRef, (pressed) => {
    setBrakeActive(pressed);
    engineRef.current?.setTouchInput({ brake: pressed });
  });

  const nitroTouchHandlers = makePedalHandlers(nitroPointerIdRef, (pressed) => {
    setNitroActiveBtn(pressed);
    engineRef.current?.setTouchInput({ nitro: pressed });
  });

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

  const isNewRecord =
    hud.mode === "endless" && hud.phase === "gameover" && hud.score > 0 && hud.score >= hud.bestScore;
  const activeCarIndex = Math.max(
    0,
    PLAYER_CARS.findIndex((c) => c.id === hud.selectedCarId)
  );
  const activeCar = getPlayerCarConfig(hud.selectedCarId);
  const showCarSwitcher =
    hud.phase === "menu" &&
    splashComplete &&
    !tuningOpen &&
    !plateOpen &&
    !modeSelectOpen &&
    hud.modelsReady;
  const sidePanelOpen = tuningOpen || plateOpen;
  const showRaceResult =
    hud.mode === "race" && (hud.phase === "racefinish" || hud.phase === "gameover");
  const showPoliceBustedResult =
    hud.mode === "police" &&
    ((hud.phase === "busted" && hud.policeBustedOverlayReady) || hud.phase === "gameover");
  const showPoliceHud =
    hud.mode === "police" && (hud.phase === "playing" || hud.phase === "paused");
  const showRaceHud =
    hud.mode === "race" &&
    (hud.phase === "countdown" || hud.phase === "playing" || hud.phase === "paused");
  const racePlayerPct = Math.min(100, Math.max(0, (hud.distanceM / Math.max(1, hud.raceDistanceTotal)) * 100));
  const raceRivalPct = Math.min(100, Math.max(0, (hud.rivalDistanceM / Math.max(1, hud.raceDistanceTotal)) * 100));
  const raceRemainingM = Math.max(0, hud.raceDistanceTotal - hud.distanceM);

  return (
    <div
      className="fixed inset-0 h-[100dvh] w-[100dvw] overflow-hidden bg-[#05070b] select-none touch-none"
      style={{
        touchAction: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
        WebkitTouchCallout: "none",
        overscrollBehavior: "none",
      }}
    >
      {/* Dismissible Uzbek Fullscreen Fallback Toast (for restricted in-app browsers) */}
      {fullscreenToast && (
        <div
          role="status"
          className="fixed left-1/2 -translate-x-1/2 z-50 max-w-[92vw] px-3.5 py-2 rounded-2xl bg-slate-950/92 backdrop-blur-md border border-amber-400/55 shadow-[0_12px_36px_rgba(0,0,0,0.65)] flex items-center gap-2.5 text-xs font-bold text-amber-100"
          style={{ top: "max(12px, env(safe-area-inset-top))" }}
        >
          <span className="leading-snug">{fullscreenToast}</span>
          <button
            type="button"
            onClick={() => setFullscreenToast(null)}
            aria-label="Yopish"
            className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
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
      {hud.phase === "menu" && splashComplete && !modeSelectOpen && (
        <>
          <div
            className={`pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/60 via-black/22 to-transparent z-10 ${
              isShortScreen ? "h-28" : "h-56"
            }`}
          />
          <div
            className={`pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/72 via-black/26 to-transparent z-10 ${
              isShortScreen ? "h-28" : "h-44"
            }`}
          />
        </>
      )}

      {/* ===================== START SCREEN OVERLAY ===================== */}
      {hud.phase === "menu" && splashComplete && !modeSelectOpen && (
        <div
          className={`pointer-events-none fixed inset-0 h-[100dvh] w-[100dvw] z-20 flex flex-col justify-between overflow-hidden ${
            sidePanelOpen && !isShortScreen ? "items-start md:pl-8 px-4" : "items-center px-3"
          }`}
          style={{
            paddingTop: isShortScreen
              ? "max(8px, env(safe-area-inset-top))"
              : "max(14px, env(safe-area-inset-top))",
            paddingBottom: isShortScreen
              ? "max(8px, env(safe-area-inset-bottom))"
              : "max(14px, env(safe-area-inset-bottom))",
            paddingLeft: isShortScreen
              ? "max(10px, env(safe-area-inset-left))"
              : "max(14px, env(safe-area-inset-left))",
            paddingRight: isShortScreen
              ? "max(10px, env(safe-area-inset-right))"
              : "max(14px, env(safe-area-inset-right))",
          }}
        >
          {/* TOP ZONE: Title + Weather Pill (+ TYUNING/NOMER/BEST only on non-short screens) */}
          <div
            className={`pointer-events-auto flex flex-col transition-all duration-200 ${
              isShortScreen
                ? "items-center gap-1.5 mt-0"
                : isSmallPortrait
                ? "items-center gap-2 mt-10"
                : sidePanelOpen
                ? "items-center md:items-start w-full md:w-auto gap-3 mt-2"
                : "items-center gap-3.5 mt-3"
            }`}
          >
            {/* Sleek Racing Typography Title */}
            <div
              className={`flex flex-col ${
                sidePanelOpen && !isShortScreen ? "items-center md:items-start" : "items-center"
              }`}
            >
              {!isShortScreen && (
                <div className={`flex items-center gap-2 ${isSmallPortrait ? "mb-0.5" : "mb-1"}`}>
                  <span className="h-[2px] w-6 bg-[#00a2ff] rounded-full" />
                  <span
                    className={`font-bold tracking-[0.26em] uppercase text-[#7dd3fc] drop-shadow ${
                      isSmallPortrait ? "text-[9px]" : "text-[11px]"
                    }`}
                  >
                    Endless Highway 3D
                  </span>
                  <span className="h-[2px] w-6 bg-[#00a2ff] rounded-full" />
                </div>
              )}
              <h1
                className={`font-black italic tracking-tighter leading-none text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)] transition-all duration-200 ${
                  isShortScreen
                    ? "text-3xl"
                    : isSmallPortrait
                    ? "text-4xl"
                    : sidePanelOpen
                    ? "text-5xl md:text-6xl"
                    : "text-6xl sm:text-7xl md:text-8xl"
                }`}
              >
                Racing<span className="text-[#00a2ff]">Goo</span>
              </h1>
            </div>

            {/* Weather Selector (+ TYUNING/NOMER buttons inline on Portrait & Desktop only; moved to bottom dock on Short Landscape) */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <div
                role="group"
                aria-label="Weather selector"
                className={`flex items-center rounded-2xl bg-black/48 backdrop-blur-md border border-white/15 shadow-xl ${
                  isShortScreen
                    ? "gap-1 p-1"
                    : isSmallPortrait
                    ? "gap-1 p-1"
                    : "gap-1.5 p-1.5"
                }`}
              >
                {WEATHER_OPTIONS.map((w) => {
                  const Icon = w.icon;
                  const active = hud.weather === w.id;
                  const showEn = !isShortScreen && !isSmallPortrait;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => handleWeatherChange(w.id)}
                      className={`group flex items-center rounded-xl border font-bold transition-all duration-200 cursor-pointer ${
                        isShortScreen
                          ? "gap-1 px-2.5 py-1 text-[11px]"
                          : isSmallPortrait
                          ? "gap-1.5 px-3 py-1.5 text-xs"
                          : "gap-2 px-4 py-2 text-sm"
                      } ${
                        active
                          ? w.activeClass
                          : "bg-white/5 text-white/85 border-transparent hover:bg-white/15 hover:text-white"
                      }`}
                    >
                      <Icon className={isShortScreen ? "w-3.5 h-3.5 shrink-0" : "w-4 h-4 shrink-0"} />
                      <span className="flex items-center gap-1 leading-none">
                        <span>{w.uz}</span>
                        {showEn && (
                          <span
                            className={`hidden sm:inline text-[11px] font-semibold ${
                              active ? "opacity-75" : "text-white/55"
                            }`}
                          >
                            ({w.en})
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Portrait & Desktop: TYUNING & NOMER buttons stay up here */}
              {!isShortScreen && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleTuning(!tuningOpen)}
                    aria-expanded={tuningOpen}
                    className={`group flex items-center gap-1.5 rounded-2xl border backdrop-blur-md font-black italic tracking-wider uppercase transition-all duration-200 cursor-pointer shadow-2xl ${
                      isSmallPortrait
                        ? "px-3.5 py-2 text-xs"
                        : "px-5 py-3 text-sm"
                    } ${
                      tuningOpen
                        ? "bg-[#00a2ff] text-white border-[#7dd3fc] shadow-[0_0_28px_rgba(0,162,255,0.65)]"
                        : "bg-black/50 text-white border-[#00a2ff]/55 hover:bg-[#00a2ff] hover:border-white hover:shadow-[0_0_28px_rgba(0,162,255,0.55)]"
                    }`}
                  >
                    <Wrench className={`${isSmallPortrait ? "w-3.5 h-3.5" : "w-4 h-4"} shrink-0 text-[#38bdf8] group-hover:text-white transition-transform duration-200 group-hover:rotate-12`} />
                    <span>TYUNING</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTogglePlate(!plateOpen)}
                    aria-expanded={plateOpen}
                    className={`group flex items-center gap-1.5 rounded-2xl border backdrop-blur-md font-black italic tracking-wider uppercase transition-all duration-200 cursor-pointer shadow-2xl ${
                      isSmallPortrait
                        ? "px-3.5 py-2 text-xs"
                        : "px-5 py-3 text-sm"
                    } ${
                      plateOpen
                        ? "bg-[#0099B5] text-white border-[#7dd3fc] shadow-[0_0_28px_rgba(0,153,181,0.65)]"
                        : "bg-black/50 text-white border-[#0099B5]/60 hover:bg-[#0099B5] hover:border-white hover:shadow-[0_0_28px_rgba(0,153,181,0.55)]"
                    }`}
                  >
                    <MiniPlateIcon className={`${isSmallPortrait ? "w-5 h-2.5" : "w-6 h-3"} shrink-0 text-[#0f172a] transition-transform duration-200 group-hover:scale-110`} />
                    <span>Nomer</span>
                  </button>
                </div>
              )}
            </div>

            {/* Best Score Badge on Portrait & Desktop (on Short Landscape it sits cleanly in the bottom dock!) */}
            {!isShortScreen && hud.bestScore > 0 && !sidePanelOpen && (
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/42 backdrop-blur-sm border border-white/10 text-xs font-bold text-amber-300">
                <Trophy className="w-3.5 h-3.5" />
                <span className="font-[family-name:var(--font-mono)]">
                  BEST {hud.bestScore.toLocaleString()}
                </span>
              </div>
            )}
          </div>

          {/* BOTTOM DOCK */}
          {!sidePanelOpen && isShortScreen ? (
            /* Short Landscape Bottom Dock: compact info row + horizontal TYUNING | NOMER | PLAY bar */
            <div className="pointer-events-auto flex flex-col items-center gap-1.5 w-full pb-0.5">
              {/* Info Row: Car Badge + BEST Pill side-by-side */}
              <div className="flex items-center justify-center gap-2">
                {hud.modelsReady && (
                  <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-black/52 backdrop-blur-md border border-white/15 shadow">
                    <span className="text-[11px] font-black italic tracking-wider uppercase text-white">
                      {activeCar.name}
                    </span>
                    <div className="flex items-center gap-1" role="tablist" aria-label="Choose car">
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
                                ? "w-3.5 h-1.5 bg-[#00a2ff] shadow-[0_0_8px_rgba(0,162,255,0.9)]"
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

                {hud.bestScore > 0 && (
                  <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/12 text-[11px] font-bold text-amber-300 shadow">
                    <Trophy className="w-3 h-3" />
                    <span className="font-[family-name:var(--font-mono)] tabular-nums">
                      BEST {hud.bestScore.toLocaleString()}
                    </span>
                  </div>
                )}
              </div>

              {/* Compact Horizontal Action Bar */}
              {hud.loadError ? (
                <div className="px-3 py-1.5 rounded-xl bg-red-950/85 border border-red-500/50 text-center text-xs text-red-200">
                  {hud.loadError}
                </div>
              ) : !hud.modelsReady ? (
                <div className="w-56 flex flex-col items-center gap-1">
                  <div className="text-[10px] font-bold tracking-[0.2em] uppercase text-white/90">
                    Loading Garage… {Math.round(hud.loadingProgress * 100)}%
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
                    <div
                      className="h-full bg-[#00a2ff] transition-all duration-150"
                      style={{ width: `${Math.max(8, hud.loadingProgress * 100)}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleTuning(!tuningOpen)}
                    aria-expanded={tuningOpen}
                    className="h-10 px-3 rounded-xl bg-black/58 backdrop-blur-md border border-[#00a2ff]/55 hover:bg-[#00a2ff] text-white text-xs font-black italic tracking-wider uppercase flex items-center gap-1.5 shadow-lg active:scale-95 transition cursor-pointer"
                  >
                    <Wrench className="w-3.5 h-3.5 text-[#38bdf8]" />
                    <span>TYUNING</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTogglePlate(!plateOpen)}
                    aria-expanded={plateOpen}
                    className="h-10 px-3 rounded-xl bg-black/58 backdrop-blur-md border border-[#0099B5]/60 hover:bg-[#0099B5] text-white text-xs font-black italic tracking-wider uppercase flex items-center gap-1.5 shadow-lg active:scale-95 transition cursor-pointer"
                  >
                    <MiniPlateIcon className="w-5 h-2.5 text-[#0f172a]" />
                    <span>NOMER</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenModeSelect}
                    className="group relative h-10 min-w-[140px] px-7 rounded-xl bg-white text-black font-black italic text-sm tracking-wider uppercase flex items-center justify-center gap-2 border-2 border-white shadow-[0_8px_28px_rgba(0,0,0,0.55),0_0_20px_rgba(0,162,255,0.45)] hover:bg-[#00a2ff] hover:text-white active:scale-95 transition cursor-pointer overflow-hidden"
                  >
                    <span className="absolute inset-y-0 left-0 w-1.5 bg-[#00a2ff] group-hover:bg-white transition-colors" />
                    <Play className="w-4 h-4 fill-current" />
                    <span>PLAY</span>
                  </button>
                </div>
              )}
            </div>
          ) : !sidePanelOpen ? (
            /* Portrait & Desktop Bottom Zone */
            <div
              className={`pointer-events-auto flex flex-col items-center w-full max-w-sm ${
                isSmallPortrait ? "gap-2 mb-1" : "gap-3 mb-2"
              }`}
            >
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

              {/* Compact Desktop Controls Hint (hidden in mobile mode) */}
              {!isMobile && (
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
                    <kbd className="px-1.5 py-0.5 rounded bg-white/15 text-white font-[family-name:var(--font-mono)]">
                      SPACE
                    </kbd>{" "}
                    Brake
                  </span>
                  <span className="text-white/30">•</span>
                  <span>
                    <kbd className="px-1.5 py-0.5 rounded bg-[#00a2ff]/30 text-[#7dd3fc] font-[family-name:var(--font-mono)]">
                      SHIFT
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
                  onClick={handleOpenModeSelect}
                  className={`group relative rounded-2xl bg-white text-black font-black italic tracking-wider uppercase flex items-center justify-center gap-3 border-2 border-white shadow-[0_12px_40px_rgba(0,0,0,0.55),0_0_24px_rgba(0,162,255,0.4)] hover:bg-[#00a2ff] hover:text-white hover:border-[#7dd3fc] hover:shadow-[0_12px_42px_rgba(0,162,255,0.6)] active:scale-95 transition-all duration-200 cursor-pointer overflow-hidden ${
                    isSmallPortrait
                      ? "w-56 py-3 px-6 text-xl"
                      : "w-64 sm:w-72 py-4 px-8 text-2xl sm:text-3xl"
                  }`}
                >
                  <span className="absolute inset-y-0 left-0 w-2 bg-[#00a2ff] group-hover:bg-white transition-colors" />
                  <Play className={`${isSmallPortrait ? "w-5 h-5" : "w-7 h-7"} fill-current`} />
                  <span>PLAY</span>
                </button>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* Start Screen Left (<) and Right (>) Garage Car Switcher Buttons */}
      {showCarSwitcher && (
        <>
          <button
            type="button"
            onClick={() => handleCycleCar(-1)}
            aria-label="Previous car"
            className={`fixed top-1/2 -translate-y-1/2 z-30 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-white flex items-center justify-center shadow-[0_8px_28px_rgba(0,0,0,0.45)] hover:bg-[#00a2ff]/25 hover:border-[#38bdf8] hover:shadow-[0_0_24px_rgba(0,162,255,0.65)] active:scale-90 transition-all duration-200 cursor-pointer ${
              isShortScreen
                ? "left-2.5 w-10 h-10"
                : "left-3 md:left-6 w-11 h-11 sm:w-12 sm:h-12 md:w-14 md:h-14"
            }`}
          >
            <ChevronLeft className={`${isShortScreen ? "w-5 h-5" : "w-6 h-6 sm:w-7 sm:h-7"} -ml-0.5`} />
          </button>
          <button
            type="button"
            onClick={() => handleCycleCar(1)}
            aria-label="Next car"
            className={`fixed top-1/2 -translate-y-1/2 z-30 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-white flex items-center justify-center shadow-[0_8px_28px_rgba(0,0,0,0.45)] hover:bg-[#00a2ff]/25 hover:border-[#38bdf8] hover:shadow-[0_0_24px_rgba(0,162,255,0.65)] active:scale-90 transition-all duration-200 cursor-pointer ${
              isShortScreen
                ? "right-2.5 w-10 h-10"
                : "right-3 md:right-6 w-11 h-11 sm:w-12 sm:h-12 md:w-14 md:h-14"
            }`}
          >
            <ChevronRight className={`${isShortScreen ? "w-5 h-5" : "w-6 h-6 sm:w-7 sm:h-7"} ml-0.5`} />
          </button>
        </>
      )}

      {/* Glassmorphic Tuning Panel */}
      {hud.phase === "menu" && splashComplete && tuningOpen && (
        <TuningPanel
          tuning={tuning}
          selectedCar={activeCar}
          isShortScreen={isShortScreen}
          onChange={handleTuningChange}
          onRevEngine={handleRevEngine}
          onClose={() => handleToggleTuning(false)}
        />
      )}

      {/* Glassmorphic Custom Uzbekistan License Plate Editor */}
      {hud.phase === "menu" && splashComplete && plateOpen && (
        <PlateModal
          plate={plate}
          selectedCar={activeCar}
          isShortScreen={isShortScreen}
          onChange={handlePlateChange}
          onClose={() => handleTogglePlate(false)}
        />
      )}

      {/* Top-Left Corner on Start Screen: Sozlamalar + Smart PWA Install Button */}
      {hud.phase === "menu" && splashComplete && !sidePanelOpen && !modeSelectOpen && (
        <div
          className={`fixed z-30 flex items-start ${
            isShortScreen ? "flex-row gap-1.5" : "flex-col gap-2"
          }`}
          style={{
            top: isShortScreen
              ? "max(8px, env(safe-area-inset-top))"
              : "max(14px, env(safe-area-inset-top))",
            left: isShortScreen
              ? "max(10px, env(safe-area-inset-left))"
              : "max(14px, env(safe-area-inset-left))",
          }}
        >
          <button
            type="button"
            onClick={handleOpenSettings}
            aria-label="Sozlamalar"
            className={`inline-flex items-center gap-1.5 rounded-xl bg-black/48 backdrop-blur-md border border-white/15 text-white/90 hover:bg-white/20 hover:border-amber-300/60 transition cursor-pointer shadow-lg ${
              isShortScreen ? "px-2.5 py-1.5 h-9" : "px-3 py-2"
            }`}
          >
            <Settings className={`${isShortScreen ? "w-3.5 h-3.5" : "w-4 h-4"} text-amber-300`} />
            <span
              className={`font-black italic uppercase tracking-wider ${
                isShortScreen ? "text-[11px]" : "hidden sm:inline text-[11px]"
              }`}
            >
              Sozlamalar
            </span>
          </button>
          <InstallPromptButton variant="compact" />
        </div>
      )}

      {/* Top-Right Fullscreen & Mute Buttons on Start Screen */}
      {hud.phase === "menu" && splashComplete && !modeSelectOpen && (
        <div
          className={`fixed z-30 flex items-center ${isShortScreen ? "gap-1.5" : "gap-2"}`}
          style={{
            top: isShortScreen
              ? "max(8px, env(safe-area-inset-top))"
              : "max(14px, env(safe-area-inset-top))",
            right: isShortScreen
              ? "max(10px, env(safe-area-inset-right))"
              : "max(14px, env(safe-area-inset-right))",
          }}
        >
          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? "To'liq ekrandan chiqish" : "To'liq ekran"}
            className={`flex items-center justify-center rounded-xl bg-black/48 backdrop-blur-md border border-white/15 text-white/90 hover:bg-white/20 transition cursor-pointer ${
              isShortScreen ? "w-9 h-9" : "p-2.5"
            }`}
          >
            {isFullscreen ? (
              <Minimize2 className={isShortScreen ? "w-4 h-4" : "w-5 h-5"} />
            ) : (
              <Maximize2 className={isShortScreen ? "w-4 h-4" : "w-5 h-5"} />
            )}
          </button>
          <button
            type="button"
            onClick={handleMuteToggle}
            aria-label={muted ? "Unmute sound" : "Mute sound"}
            className={`flex items-center justify-center rounded-xl bg-black/48 backdrop-blur-md border border-white/15 text-white/90 hover:bg-white/20 transition cursor-pointer ${
              isShortScreen ? "w-9 h-9" : "p-2.5"
            }`}
          >
            {muted ? (
              <VolumeX className={isShortScreen ? "w-4 h-4" : "w-5 h-5"} />
            ) : (
              <Volume2 className={isShortScreen ? "w-4 h-4" : "w-5 h-5"} />
            )}
          </button>
        </div>
      )}

      {/* 3-Card Mode Selector Overlay (ERKIN TRASSA / POYGA 1V1 / POLITSIYADAN QOCHISH) */}
      {hud.phase === "menu" && splashComplete && modeSelectOpen && (
        <ModeSelectModal
          bestScore={hud.bestScore}
          raceWins={hud.raceWins}
          policeBestDistanceM={hud.policeBestDistanceM}
          isShortScreen={isShortScreen}
          onSelectMode={(mode) => {
            if (mode === "race") handleStartRace();
            else if (mode === "police") handleStartPolice();
            else handlePlay();
          }}
          onClose={() => setModeSelectOpen(false)}
        />
      )}

      {/* Race Mode 3-2-1-KETDIK! Animated Countdown Overlay */}
      {hud.mode === "race" && hud.countdownValue >= 0 && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center">
          <div
            key={hud.countdownValue}
            className="animate-countdown-pop flex flex-col items-center"
          >
            {hud.countdownValue > 0 ? (
              <span className="font-black italic text-8xl sm:text-[9.5rem] leading-none tracking-tight text-white drop-shadow-[0_10px_40px_rgba(245,158,11,0.75)] [text-shadow:0_0_48px_rgba(249,115,22,0.85)]">
                {hud.countdownValue}
              </span>
            ) : (
              <span className="font-black italic text-6xl sm:text-8xl leading-none tracking-wider uppercase text-emerald-300 drop-shadow-[0_10px_40px_rgba(16,185,129,0.85)] [text-shadow:0_0_48px_rgba(52,211,153,0.95)]">
                KETDIK!
              </span>
            )}
          </div>
        </div>
      )}

      {/* Crisp 2D Projected Floating Rival Marker (NO 3D boxes!) */}
      {hud.mode === "race" && hud.phase === "playing" && hud.rivalMarker.visible && (
        <div
          className="pointer-events-none fixed z-20 -translate-x-1/2 -translate-y-full flex flex-col items-center"
          style={{
            left: `${hud.rivalMarker.x}px`,
            top: `${hud.rivalMarker.y}px`,
          }}
        >
          <span className="px-2 py-0.5 rounded-full bg-rose-600/90 backdrop-blur-sm border border-rose-200/80 text-white text-[10px] font-black italic tracking-wider uppercase whitespace-nowrap shadow-[0_4px_14px_rgba(225,29,72,0.65)]">
            RAQIB • {hud.rivalMarker.distanceM}m
          </span>
          <span className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[6px] border-l-transparent border-r-transparent border-t-rose-500/95" />
        </div>
      )}

      {/* Race Mode Top-Center Compact Progress Bar & Rank Pill */}
      {showRaceHud && (
        <div
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-30 ${
            isShortLandscape
              ? "w-[calc(100%-340px)] min-w-[210px] max-w-[330px]"
              : "w-[calc(100%-24px)] max-w-[430px] sm:max-w-[460px]"
          }`}
          style={{
            top:
              isMobile && !isShortLandscape
                ? "max(64px, calc(env(safe-area-inset-top) + 54px))"
                : "max(6px, env(safe-area-inset-top))",
          }}
        >
          <div className="flex flex-col gap-1 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-2xl bg-black/58 backdrop-blur-md border border-white/15 shadow-xl">
            <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-black tracking-wider uppercase">
              {/* Live Rank Pill */}
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border leading-none ${
                  hud.raceRank === 1
                    ? "bg-amber-400/20 border-amber-300/70 text-amber-300"
                    : "bg-rose-500/25 border-rose-400/70 text-rose-200"
                }`}
              >
                <Flag className="w-3 h-3" />
                <span>{hud.raceRank} / 2</span>
              </span>

              {/* Live Gap Label */}
              <span
                className={`font-[family-name:var(--font-mono)] text-[10px] sm:text-[11px] font-bold tabular-nums ${
                  hud.raceGapM >= 0 ? "text-emerald-300" : "text-rose-300"
                }`}
              >
                {hud.raceGapM >= 0
                  ? `+${hud.raceGapM} m oldinda`
                  : `${hud.raceGapM} m orqada`}
              </span>

              {/* Remaining Distance */}
              <span className="font-[family-name:var(--font-mono)] text-white/90 tabular-nums">
                {raceRemainingM.toLocaleString("ru-RU")} m
              </span>
            </div>

            {/* Horizontal Progress Track: START -> FINISH */}
            <div className="flex items-center gap-2">
              <span className="text-[8px] font-bold tracking-wider uppercase text-white/45 shrink-0">
                START
              </span>
              <div className="relative flex-1 h-2 rounded-full bg-white/15 overflow-visible">
                {/* Player Fill */}
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#00a2ff] to-amber-300 transition-all duration-75"
                  style={{ width: `${racePlayerPct}%` }}
                />
                {/* Rival Marker Dot (Red) */}
                <span
                  title="Raqib"
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-rose-500 border border-white shadow-[0_0_10px_rgba(244,63,94,0.95)] transition-all duration-75 z-10"
                  style={{ left: `${raceRivalPct}%` }}
                />
                {/* Player Marker Dot (Cyan/Yellow) */}
                <span
                  title="Siz"
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full bg-amber-300 border-2 border-slate-950 shadow-[0_0_12px_rgba(250,204,21,0.95)] transition-all duration-75 z-20"
                  style={{ left: `${racePlayerPct}%` }}
                />
              </div>
              <span className="text-[8px] font-bold tracking-wider uppercase text-amber-300/80 shrink-0">
                FINISH
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Police Mode Top-Center HUD: Busted Meter, Distance & Megaphone Radio Subtitles */}
      {showPoliceHud && (
        <div
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 ${
            isShortLandscape
              ? "w-[calc(100%-340px)] min-w-[210px] max-w-[330px]"
              : "w-[calc(100%-24px)] max-w-[440px]"
          }`}
          style={{
            top:
              isMobile && !isShortLandscape
                ? "max(64px, calc(env(safe-area-inset-top) + 54px))"
                : "max(6px, env(safe-area-inset-top))",
          }}
        >
          {/* Compact YPX Pursuit Status Bar */}
          <div className="w-full flex flex-col gap-1 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-2xl bg-black/58 backdrop-blur-md border border-blue-400/35 shadow-[0_0_24px_rgba(59,130,246,0.2)]">
            <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-black tracking-wider uppercase">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-blue-600/40 to-rose-600/40 border border-rose-400/60 text-white leading-none">
                <Siren className="w-3 h-3 text-rose-400 animate-pulse" />
                <span>YPX • {hud.policeGapM}m</span>
              </span>
              <span className="font-[family-name:var(--font-mono)] text-blue-200 tabular-nums">
                {hud.distanceM.toLocaleString("ru-RU")} m
              </span>
              <span className="font-[family-name:var(--font-mono)] text-white/75 tabular-nums">
                {formatRaceTime(hud.policeTimeSec)}
              </span>
            </div>

            {/* Tense Pulsing Red/Blue QO'LGA TUSHISH Meter */}
            {hud.bustedProgress > 0 && (
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[9px] font-black tracking-widest uppercase text-rose-300 shrink-0 animate-pulse">
                  QO&apos;LGA TUSHISH
                </span>
                <div className="flex-1 h-2 rounded-full bg-white/15 overflow-hidden border border-rose-400/40">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 via-purple-500 to-rose-500 transition-all duration-75"
                    style={{ width: `${hud.bustedProgress}%` }}
                  />
                </div>
                <span className="font-[family-name:var(--font-mono)] text-[9px] font-black text-rose-200 tabular-nums w-8 text-right">
                  {hud.bustedProgress}%
                </span>
              </div>
            )}
          </div>

          {/* Pulsing Red/Blue Radio Megaphone Subtitle Banner */}
          {hud.policeWarningText && (
            <div className="px-3.5 py-1.5 rounded-xl bg-slate-950/85 backdrop-blur-md border border-blue-400/50 shadow-[0_0_24px_rgba(225,29,72,0.35)] flex items-center gap-2 text-[11px] sm:text-xs font-bold text-white animate-pulse">
              <Megaphone className="w-3.5 h-3.5 shrink-0 text-amber-300" />
              <span className="leading-tight">&ldquo;{hud.policeWarningText}&rdquo;</span>
            </div>
          )}
        </div>
      )}

      {/* Brief Arrest Caption during Cinematic Busted Cutscene */}
      {hud.mode === "police" && hud.phase === "busted" && !hud.policeBustedOverlayReady && hud.policeWarningText && (
        <div
          className="pointer-events-none fixed left-1/2 -translate-x-1/2 z-30 max-w-[92vw] px-4 py-2 rounded-2xl bg-slate-950/88 backdrop-blur-md border border-rose-400/60 shadow-[0_0_32px_rgba(225,29,72,0.4)] flex items-center gap-2.5 text-xs sm:text-sm font-black italic tracking-wide text-white"
          style={{ bottom: "max(24px, env(safe-area-inset-bottom))" }}
        >
          <Siren className="w-4 h-4 shrink-0 text-rose-400 animate-pulse" />
          <span>&ldquo;{hud.policeWarningText}&rdquo;</span>
        </div>
      )}

      {/* Optional Translucent FPS Counter Badge during Playing */}
      {hud.phase === "playing" && graphicsSettings.showFps && (
        <div
          className="pointer-events-none fixed left-1/2 -translate-x-1/2 z-30 px-2.5 py-0.5 rounded-full bg-black/45 backdrop-blur-sm border border-white/15 text-[10px] font-[family-name:var(--font-mono)] font-bold text-emerald-300 tabular-nums"
          style={{
            top: showRaceHud || showPoliceHud
              ? isMobile
                ? "max(132px, calc(env(safe-area-inset-top) + 122px))"
                : "max(76px, calc(env(safe-area-inset-top) + 66px))"
              : "max(10px, env(safe-area-inset-top))",
          }}
        >
          {hud.fps} FPS
        </div>
      )}

      {/* ===================== IN-GAME HUD ===================== */}
      {(hud.phase === "playing" || hud.phase === "paused") && (
        <div
          className={`pointer-events-none absolute inset-0 z-20 flex flex-col justify-between ${
            isShortLandscape ? "p-2" : "p-3 sm:p-5"
          }`}
          style={{
            paddingTop: isShortLandscape
              ? "max(6px, env(safe-area-inset-top))"
              : "max(12px, env(safe-area-inset-top))",
            paddingLeft: isShortLandscape
              ? "max(8px, env(safe-area-inset-left))"
              : "max(12px, env(safe-area-inset-left))",
            paddingRight: isShortLandscape
              ? "max(8px, env(safe-area-inset-right))"
              : "max(12px, env(safe-area-inset-right))",
            paddingBottom: isShortLandscape
              ? "max(6px, env(safe-area-inset-bottom))"
              : "max(12px, env(safe-area-inset-bottom))",
          }}
        >
          {/* Top Bar: Compact mobile pills OR full desktop Score/Dist + Fullscreen/Mute/Pause */}
          {isMobile ? (
            <div className="flex items-start justify-between gap-2">
              {/* Compact Translucent Speed / Score / Best Pill + Thin Nitro Strip */}
              <div className={`flex flex-col min-w-0 ${isShortLandscape ? "gap-1" : "gap-1.5"}`}>
                <div
                  className={`flex items-center rounded-2xl bg-black/55 backdrop-blur-md border border-white/15 shadow-lg ${
                    isShortLandscape ? "gap-2 px-2.5 py-1" : "gap-2.5 px-3 py-1.5"
                  }`}
                >
                  <div className="flex items-baseline gap-0.5">
                    <span
                      className={`font-[family-name:var(--font-mono)] font-extrabold leading-none tabular-nums ${
                        isShortLandscape ? "text-base" : "text-xl"
                      } ${
                        hud.isNitroActive ? "text-[#38bdf8]" : "text-white"
                      }`}
                    >
                      {String(hud.speedKmh).padStart(3, "0")}
                    </span>
                    <span className="text-[8px] sm:text-[9px] font-bold uppercase text-white/55 ml-0.5">
                      KM/H
                    </span>
                  </div>
                  <div className={`w-[1px] bg-white/15 ${isShortLandscape ? "h-4" : "h-5"}`} />
                  <div className="flex flex-col leading-none">
                    <span className="text-[7px] sm:text-[8px] font-bold uppercase tracking-wider text-white/55">
                      Score
                    </span>
                    <span
                      className={`font-[family-name:var(--font-mono)] font-extrabold text-white tabular-nums ${
                        isShortLandscape ? "text-xs" : "text-sm"
                      }`}
                    >
                      {hud.score.toLocaleString()}
                    </span>
                  </div>
                  {!isShortLandscape && (
                    <>
                      <div className="h-5 w-[1px] bg-white/15" />
                      <div className="flex flex-col leading-none">
                        <span className="text-[8px] font-bold uppercase tracking-wider text-amber-300/75">
                          Best
                        </span>
                        <span className="font-[family-name:var(--font-mono)] text-sm font-bold text-amber-300 tabular-nums">
                          {hud.bestScore.toLocaleString()}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {/* Thin Nitro Charge Bar + Combo Badge */}
                <div className="flex items-center gap-1.5">
                  <div
                    className={`flex items-center gap-1 rounded-full bg-black/50 backdrop-blur-md border border-white/12 ${
                      isShortLandscape ? "px-2 py-0.5" : "px-2.5 py-1"
                    }`}
                  >
                    <Zap className={`w-3 h-3 ${hud.isNitroActive ? "text-[#38bdf8] fill-current" : "text-[#00a2ff]"}`} />
                    <div className={`rounded-full bg-white/15 overflow-hidden ${isShortLandscape ? "w-14 h-1" : "w-20 h-1.5"}`}>
                      <div
                        className={`h-full rounded-full transition-all duration-75 ${
                          hud.isNitroActive
                            ? "bg-gradient-to-r from-[#00a2ff] via-cyan-300 to-white"
                            : "bg-gradient-to-r from-blue-600 to-[#00a2ff]"
                        }`}
                        style={{ width: `${hud.nitro}%` }}
                      />
                    </div>
                  </div>
                  {hud.combo > 1 && (
                    <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#00a2ff]/90 text-white text-[10px] font-black italic shadow-[0_0_16px_rgba(0,162,255,0.6)]">
                      <Flame className="w-3 h-3 fill-current" />
                      <span>x{hud.combo}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Mobile Top-Right: Auto-Gas Pill, Fullscreen, Mute & Pause (single horizontal row) */}
              <div className={`pointer-events-auto flex items-center shrink-0 z-40 ${isShortLandscape ? "gap-1.5" : "gap-1.5"}`}>
                <button
                  type="button"
                  onClick={handleAutoGasToggle}
                  aria-pressed={hud.autoGas}
                  aria-label="Toggle auto-gas"
                  className={`flex items-center gap-1 rounded-xl border text-[10px] font-black uppercase tracking-wider backdrop-blur-md transition cursor-pointer ${
                    isShortLandscape ? "h-9 px-2" : "px-2.5 py-2"
                  } ${
                    hud.autoGas
                      ? "bg-emerald-500/85 border-emerald-200 text-white shadow-[0_0_16px_rgba(16,185,129,0.55)]"
                      : "bg-black/50 border-white/15 text-white/75"
                  }`}
                >
                  <Gauge className="w-3.5 h-3.5" />
                  <span>{hud.autoGas ? "AVTO" : "GAZ"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  aria-label={isFullscreen ? "To'liq ekrandan chiqish" : "To'liq ekran"}
                  className={`flex items-center justify-center rounded-xl bg-black/50 backdrop-blur-md border border-white/15 text-white cursor-pointer ${
                    isShortLandscape ? "w-9 h-9" : "p-2"
                  }`}
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleMuteToggle}
                  aria-label={muted ? "Unmute sound" : "Mute sound"}
                  className={`flex items-center justify-center rounded-xl bg-black/50 backdrop-blur-md border border-white/15 text-white cursor-pointer ${
                    isShortLandscape ? "w-9 h-9" : "p-2"
                  }`}
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handlePauseToggle}
                  aria-label="Pause game"
                  className={`flex items-center justify-center rounded-xl bg-black/50 backdrop-blur-md border border-white/15 text-white cursor-pointer ${
                    isShortLandscape ? "w-9 h-9" : "p-2"
                  }`}
                >
                  <Pause className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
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

              {/* Fullscreen, Audio & Pause Buttons */}
              <div className="pointer-events-auto flex items-center gap-2 z-40">
                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  aria-label={isFullscreen ? "To'liq ekrandan chiqish" : "To'liq ekran"}
                  className="p-2.5 rounded-xl bg-black/50 backdrop-blur-md border border-white/15 text-white hover:bg-white/20 transition cursor-pointer"
                >
                  {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
                </button>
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
          )}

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

          {/* Bottom Telemetry: Desktop Only (Mobile uses sleek compact top pill so highway & controls stay unobstructed) */}
          {!isMobile && (
            <div className="flex flex-col items-center mb-1">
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
          )}
        </div>
      )}

      {/* ===================== TRUE MULTI-TOUCH MOBILE RACING CONTROLS ===================== */}
      {hud.phase === "playing" && isMobile && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex items-end justify-between select-none touch-none"
          style={{
            paddingBottom: isShortLandscape
              ? "max(8px, env(safe-area-inset-bottom))"
              : "max(14px, env(safe-area-inset-bottom))",
            paddingLeft: isShortLandscape
              ? "max(10px, env(safe-area-inset-left))"
              : "max(14px, env(safe-area-inset-left))",
            paddingRight: isShortLandscape
              ? "max(10px, env(safe-area-inset-right))"
              : "max(14px, env(safe-area-inset-right))",
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {/* Bottom-Left Thumb Zone: Slide-Friendly Steering Pad */}
          <div
            ref={steerPadRef}
            {...steerPadHandlers}
            role="group"
            aria-label="Steering controls"
            className={`pointer-events-auto flex items-center touch-none select-none ${
              isShortLandscape ? "gap-2" : "gap-2.5"
            }`}
            style={{ touchAction: "none" }}
          >
            <div
              aria-hidden="true"
              className={`rounded-2xl backdrop-blur-md border-2 flex items-center justify-center transition-all duration-75 ${
                isShortLandscape
                  ? "w-[58px] h-[58px]"
                  : isPortrait
                  ? "w-[68px] h-[68px]"
                  : "w-[78px] h-[78px]"
              } ${
                steerActive === "left"
                  ? "bg-[#00a2ff]/85 border-white text-white scale-95 shadow-[0_0_26px_rgba(0,162,255,0.85)]"
                  : "bg-black/48 border-white/25 text-white/95 shadow-xl"
              }`}
            >
              <ChevronLeft className={`${isShortLandscape ? "w-7 h-7" : "w-9 h-9"} -ml-0.5 pointer-events-none`} />
            </div>
            <div
              aria-hidden="true"
              className={`rounded-2xl backdrop-blur-md border-2 flex items-center justify-center transition-all duration-75 ${
                isShortLandscape
                  ? "w-[58px] h-[58px]"
                  : isPortrait
                  ? "w-[68px] h-[68px]"
                  : "w-[78px] h-[78px]"
              } ${
                steerActive === "right"
                  ? "bg-[#00a2ff]/85 border-white text-white scale-95 shadow-[0_0_26px_rgba(0,162,255,0.85)]"
                  : "bg-black/48 border-white/25 text-white/95 shadow-xl"
              }`}
            >
              <ChevronRight className={`${isShortLandscape ? "w-7 h-7" : "w-9 h-9"} ml-0.5 pointer-events-none`} />
            </div>
          </div>

          {/* Bottom-Right Thumb Zone: Horn + Nitro strictly anchored above Brake + Gas Pedals */}
          <div
            className={`pointer-events-auto flex flex-col items-end touch-none select-none ${
              isShortLandscape ? "gap-1.5" : "gap-2.5"
            }`}
          >
            {/* Compact Circular Nitro & Horn Row */}
            <div className={`flex items-center mr-0.5 ${isShortLandscape ? "gap-2" : "gap-2.5"}`}>
              <button
                type="button"
                aria-label="Nitro boost"
                {...nitroTouchHandlers}
                className={`rounded-full backdrop-blur-md border-2 flex items-center justify-center transition-all duration-75 ${
                  isShortLandscape
                    ? "w-11 h-11"
                    : isPortrait
                    ? "w-12 h-12"
                    : "w-14 h-14"
                } ${
                  nitroActiveBtn || hud.isNitroActive
                    ? "bg-[#00a2ff] border-white text-white scale-95 shadow-[0_0_26px_rgba(56,189,248,0.95)]"
                    : "bg-black/50 border-[#38bdf8]/65 text-[#38bdf8] shadow-lg"
                }`}
              >
                <Zap className={`${isShortLandscape ? "w-4 h-4" : "w-5 h-5"} fill-current pointer-events-none`} />
              </button>
              <button
                type="button"
                aria-label="Signal horn"
                {...hornTouchHandlers}
                className={`rounded-full backdrop-blur-md border-2 flex items-center justify-center transition-all duration-75 ${
                  isShortLandscape
                    ? "w-11 h-11"
                    : isPortrait
                    ? "w-12 h-12"
                    : "w-14 h-14"
                } ${
                  hud.isHornActive
                    ? "bg-amber-400 border-white text-slate-950 scale-95 shadow-[0_0_26px_rgba(251,191,36,0.95)]"
                    : "bg-black/50 border-amber-400/60 text-amber-300 shadow-lg"
                }`}
              >
                <Megaphone
                  className={`${isShortLandscape ? "w-4 h-4" : "w-5 h-5"} pointer-events-none ${hud.isHornActive ? "animate-pulse" : ""}`}
                />
              </button>
            </div>

            {/* Realistic Vertical Brake & Gas Pedals */}
            <div className={`flex items-end ${isShortLandscape ? "gap-2" : "gap-2.5"}`}>
              {/* Brake Pedal (TORMOZ) */}
              <button
                type="button"
                aria-label="Brake pedal"
                {...brakeTouchHandlers}
                className={`rounded-2xl backdrop-blur-md border-2 flex flex-col items-center justify-between transition-all duration-75 ${
                  isShortLandscape
                    ? "w-[52px] h-[72px] py-2 px-1"
                    : isPortrait
                    ? "w-[60px] h-[88px] py-2.5 px-1.5"
                    : "w-[68px] h-[98px] py-2.5 px-1.5"
                } ${
                  brakeActive
                    ? "bg-red-600/90 border-red-200 text-white scale-95 shadow-[0_0_26px_rgba(239,68,68,0.85)]"
                    : "bg-black/52 border-red-400/55 text-red-200 shadow-xl"
                }`}
              >
                <div className={`w-full flex flex-col px-1.5 pointer-events-none ${isShortLandscape ? "gap-1" : "gap-1.5"}`}>
                  <span className="h-[3px] w-full rounded-full bg-current opacity-40" />
                  <span className="h-[3px] w-full rounded-full bg-current opacity-40" />
                  <span className="h-[3px] w-full rounded-full bg-current opacity-40" />
                </div>
                <span className={`${isShortLandscape ? "text-[8px]" : "text-[9px]"} font-black tracking-wider uppercase pointer-events-none`}>
                  TORMOZ
                </span>
              </button>

              {/* Gas Pedal (GAZ) */}
              <button
                type="button"
                aria-label="Gas pedal"
                {...gasTouchHandlers}
                className={`rounded-2xl backdrop-blur-md border-2 flex flex-col items-center justify-between transition-all duration-75 ${
                  isShortLandscape
                    ? "w-[58px] h-[96px] py-2 px-1"
                    : isPortrait
                    ? "w-[68px] h-[116px] py-3 px-1.5"
                    : "w-[76px] h-[128px] py-3 px-1.5"
                } ${
                  gasActive
                    ? "bg-gradient-to-b from-emerald-400 to-[#00a2ff] border-white text-slate-950 scale-95 shadow-[0_0_30px_rgba(16,185,129,0.85)]"
                    : hud.autoGas
                    ? "bg-emerald-950/65 border-emerald-400/65 text-emerald-200 shadow-xl"
                    : "bg-black/55 border-emerald-300/60 text-emerald-200 shadow-xl"
                }`}
              >
                <div className={`w-full flex flex-col px-1.5 pointer-events-none ${isShortLandscape ? "gap-1.5" : "gap-2"}`}>
                  <span className="h-[3.5px] w-full rounded-full bg-current opacity-45" />
                  <span className="h-[3.5px] w-full rounded-full bg-current opacity-45" />
                  <span className="h-[3.5px] w-full rounded-full bg-current opacity-45" />
                  <span className="h-[3.5px] w-full rounded-full bg-current opacity-45" />
                </div>
                <span className={`${isShortLandscape ? "text-[10px]" : "text-[11px]"} font-black tracking-widest uppercase pointer-events-none`}>
                  {hud.autoGas && !gasActive ? "AVTO" : "GAZ"}
                </span>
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

            {/* Auto-Gas (AVTO-GAZ) Toggle Pill */}
            <button
              type="button"
              onClick={handleAutoGasToggle}
              aria-pressed={hud.autoGas}
              className={`w-full py-2.5 px-4 rounded-xl border text-xs font-black tracking-wider uppercase flex items-center justify-between transition cursor-pointer ${
                hud.autoGas
                  ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-200"
                  : "bg-white/5 border-white/10 text-white/75 hover:bg-white/10"
              }`}
            >
              <span className="flex items-center gap-2">
                <Gauge className="w-4 h-4" />
                <span>AVTO-GAZ</span>
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                  hud.autoGas
                    ? "bg-emerald-400 text-slate-950"
                    : "bg-white/15 text-white/70"
                }`}
              >
                {hud.autoGas ? "ON" : "OFF"}
              </span>
            </button>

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
                onClick={handleOpenSettings}
                className="w-full py-2.5 rounded-xl bg-amber-400/15 text-amber-200 font-bold tracking-wider uppercase flex items-center justify-center gap-2 border border-amber-300/35 hover:bg-amber-400/25 transition cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                Sozlamalar
              </button>
              <button
                type="button"
                onClick={
                  hud.mode === "race"
                    ? handleStartRace
                    : hud.mode === "police"
                    ? handleStartPolice
                    : handlePlay
                }
                className="w-full py-3 rounded-xl bg-white/10 text-white font-bold tracking-wider uppercase flex items-center justify-center gap-2 border border-white/15 hover:bg-white/20 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                {hud.mode === "race"
                  ? "Qayta poyga"
                  : hud.mode === "police"
                  ? "Qayta qochish"
                  : "Restart"}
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

      {/* Live Graphics Settings ("Sozlamalar") Modal */}
      {settingsOpen && (
        <SettingsModal
          settings={graphicsSettings}
          autoGas={hud.autoGas}
          isShortScreen={isShortScreen}
          onChange={handleGraphicsChange}
          onToggleAutoGas={handleAutoGasToggle}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* ===================== RACE RESULT OVERLAY (1 vs 1 POYGA) ===================== */}
      {showRaceResult && (
        <div className="animate-backdrop-in absolute inset-0 z-40 flex items-center justify-center bg-black/58 backdrop-blur-sm p-4">
          <div
            className={`animate-gameover-in w-full max-w-sm rounded-3xl bg-slate-950/92 border p-6 sm:p-7 shadow-2xl flex flex-col items-center gap-4 ${
              hud.raceOutcome === "win"
                ? "border-amber-400/60 shadow-[0_0_50px_rgba(245,158,11,0.28)]"
                : "border-rose-500/50 shadow-[0_0_45px_rgba(225,29,72,0.22)]"
            }`}
          >
            <div className="flex flex-col items-center gap-1 text-center">
              {hud.raceOutcome === "win" ? (
                <>
                  <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-400/50 text-emerald-300 text-[11px] font-black tracking-widest uppercase mb-1">
                    <Trophy className="w-3.5 h-3.5" /> POYGA 1 VS 1
                  </span>
                  <h2 className="text-3xl sm:text-4xl font-black italic tracking-tight text-amber-300 drop-shadow-[0_0_24px_rgba(250,204,21,0.5)]">
                    1-O&apos;RIN • G&apos;ALABA!
                  </h2>
                </>
              ) : hud.raceOutcome === "lose_finish" ? (
                <>
                  <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-orange-500/20 border border-orange-400/50 text-orange-300 text-[11px] font-black tracking-widest uppercase mb-1">
                    <Flag className="w-3.5 h-3.5" /> POYGA 1 VS 1
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black italic tracking-tight text-rose-400">
                    2-O&apos;RIN • YUTQAZDINGIZ
                  </h2>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-red-500/25 border border-red-400/55 text-red-300 text-[11px] font-black tracking-widest uppercase mb-1">
                    <Flag className="w-3.5 h-3.5" /> POYGA TUGADI
                  </span>
                  <h2 className="text-3xl sm:text-4xl font-black italic tracking-tight text-red-400">
                    AVTOHALOKAT
                  </h2>
                </>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 w-full">
              <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center">
                <div className="text-[10px] font-bold tracking-[0.18em] uppercase text-white/55">
                  Vaqt
                </div>
                <div className="font-[family-name:var(--font-mono)] text-xl sm:text-2xl font-extrabold text-white mt-0.5 tabular-nums">
                  {formatRaceTime(hud.raceTimeSec)}
                </div>
              </div>
              <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center">
                <div className="text-[10px] font-bold tracking-[0.18em] uppercase text-[#7dd3fc]/85">
                  Maks. tezlik
                </div>
                <div className="font-[family-name:var(--font-mono)] text-xl sm:text-2xl font-extrabold text-[#7dd3fc] mt-0.5 tabular-nums">
                  {hud.raceTopSpeedKmh}
                  <span className="text-[10px] ml-0.5 text-white/55">KM/H</span>
                </div>
              </div>
              <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center">
                <div className="text-[10px] font-bold tracking-[0.18em] uppercase text-white/55">
                  Farq
                </div>
                <div
                  className={`font-[family-name:var(--font-mono)] text-xl font-bold mt-0.5 tabular-nums ${
                    hud.raceGapM >= 0 ? "text-emerald-300" : "text-rose-300"
                  }`}
                >
                  {hud.raceGapM >= 0 ? `+${hud.raceGapM} m` : `${hud.raceGapM} m`}
                </div>
              </div>
              <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-center">
                <div className="text-[10px] font-bold tracking-[0.18em] uppercase text-amber-300/80">
                  G&apos;alabalar
                </div>
                <div className="font-[family-name:var(--font-mono)] text-xl font-bold text-amber-300 mt-0.5 tabular-nums">
                  {hud.raceWins.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 w-full mt-1">
              <button
                type="button"
                onClick={handleStartRace}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 text-slate-950 hover:from-amber-300 hover:via-orange-400 hover:to-rose-400 font-black italic text-lg tracking-wider uppercase flex items-center justify-center gap-2 transition shadow-[0_0_24px_rgba(249,115,22,0.45)] cursor-pointer active:scale-95"
              >
                <RotateCcw className="w-5 h-5" />
                QAYTA POYGA
              </button>
              <button
                type="button"
                onClick={handleReopenModeSelect}
                className="w-full py-3 rounded-xl bg-white/10 border border-white/15 text-white font-bold text-sm tracking-wider uppercase flex items-center justify-center gap-2 hover:bg-white/20 transition cursor-pointer active:scale-95"
              >
                <LayoutGrid className="w-4 h-4" />
                REJIM TANLASH
              </button>
              <button
                type="button"
                onClick={handleMenu}
                className="w-full py-2.5 rounded-xl bg-white/5 border border-white/10 text-white/80 font-bold text-sm tracking-wider uppercase flex items-center justify-center gap-2 hover:bg-white/15 transition cursor-pointer active:scale-95"
              >
                <Home className="w-4 h-4" />
                GARAJ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== POLICE BUSTED / CRASH OVERLAY ===================== */}
      {showPoliceBustedResult && (
        <div className="animate-backdrop-in absolute inset-0 z-40 flex items-center justify-center bg-black/58 backdrop-blur-sm p-4">
          <div className="animate-gameover-in w-full max-w-sm rounded-3xl bg-slate-950/92 border border-blue-500/55 shadow-[0_0_52px_rgba(225,29,72,0.28),0_0_32px_rgba(59,130,246,0.25)] p-6 sm:p-7 flex flex-col items-center gap-4">
            <div className="flex flex-col items-center gap-1 text-center">
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-gradient-to-r from-blue-600/30 to-rose-600/30 border border-rose-400/55 text-white text-[11px] font-black tracking-widest uppercase mb-1">
                {hud.phase === "busted" ? (
                  <>
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-400" /> YPX • TA&apos;QIB
                  </>
                ) : (
                  <>
                    <Siren className="w-3.5 h-3.5 text-rose-400" /> AVTOHALOKAT
                  </>
                )}
              </span>
              <h2 className="text-3xl sm:text-4xl font-black italic tracking-tight text-white drop-shadow-[0_0_24px_rgba(225,29,72,0.5)]">
                {hud.phase === "busted" ? (
                  <>
                    QO&apos;LGA <span className="text-rose-400">TUSHDINGIZ!</span>
                  </>
                ) : (
                  <>
                    AVTO<span className="text-rose-400">HALOKAT</span>
                  </>
                )}
              </h2>
              {hud.policeIsNewRecord && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 text-[10px] font-black tracking-widest uppercase mt-1">
                  <Trophy className="w-3 h-3" /> Yangi rekord!
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 w-full">
              <div className="rounded-2xl bg-white/5 border border-white/10 p-2.5 text-center">
                <div className="text-[9px] font-bold tracking-[0.16em] uppercase text-white/55">
                  Masofa
                </div>
                <div className="font-[family-name:var(--font-mono)] text-base sm:text-lg font-extrabold text-white mt-0.5 tabular-nums">
                  {hud.distanceM.toLocaleString("ru-RU")}m
                </div>
              </div>
              <div className="rounded-2xl bg-white/5 border border-white/10 p-2.5 text-center">
                <div className="text-[9px] font-bold tracking-[0.16em] uppercase text-[#7dd3fc]/85">
                  Vaqt
                </div>
                <div className="font-[family-name:var(--font-mono)] text-base sm:text-lg font-extrabold text-[#7dd3fc] mt-0.5 tabular-nums">
                  {formatRaceTime(hud.policeTimeSec)}
                </div>
              </div>
              <div className="rounded-2xl bg-white/5 border border-white/10 p-2.5 text-center">
                <div className="text-[9px] font-bold tracking-[0.16em] uppercase text-amber-300/85">
                  Rekord
                </div>
                <div className="font-[family-name:var(--font-mono)] text-base sm:text-lg font-extrabold text-amber-300 mt-0.5 tabular-nums">
                  {hud.policeBestDistanceM.toLocaleString("ru-RU")}m
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 w-full mt-1">
              <button
                type="button"
                onClick={handleStartPolice}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-rose-600 hover:brightness-110 text-white font-black italic text-lg tracking-wider uppercase flex items-center justify-center gap-2 transition shadow-[0_0_24px_rgba(59,130,246,0.45)] cursor-pointer active:scale-95"
              >
                <RotateCcw className="w-5 h-5" />
                QAYTA QOCHISH
              </button>
              <button
                type="button"
                onClick={handleReopenModeSelect}
                className="w-full py-3 rounded-xl bg-white/10 border border-white/15 text-white font-bold text-sm tracking-wider uppercase flex items-center justify-center gap-2 hover:bg-white/20 transition cursor-pointer active:scale-95"
              >
                <LayoutGrid className="w-4 h-4" />
                REJIM TANLASH
              </button>
              <button
                type="button"
                onClick={handleMenu}
                className="w-full py-2.5 rounded-xl bg-white/5 border border-white/10 text-white/80 font-bold text-sm tracking-wider uppercase flex items-center justify-center gap-2 hover:bg-white/15 transition cursor-pointer active:scale-95"
              >
                <Home className="w-4 h-4" />
                GARAJ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== GAME OVER OVERLAY (ENDLESS) ===================== */}
      {hud.mode === "endless" && hud.phase === "gameover" && (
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
                className="w-full py-3.5 rounded-2xl bg-white text-black font-black italic text-lg tracking-wider uppercase flex items-center justify-center gap-2 hover:bg-[#00a2ff] hover:text-white transition shadow-[0_0_24px_rgba(0,162,255,0.45)] cursor-pointer active:scale-95"
              >
                <RotateCcw className="w-5 h-5" />
                {isMobile ? "QAYTA O'YNASH" : "Play Again"}
              </button>
              <button
                type="button"
                onClick={handleMenu}
                className="w-full py-3 rounded-xl bg-white/5 border border-white/10 text-white/85 font-bold text-sm tracking-wider uppercase flex items-center justify-center gap-2 hover:bg-white/15 transition cursor-pointer active:scale-95"
              >
                <Home className="w-4 h-4" />
                {isMobile ? "GARAJ" : "Start Screen"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
