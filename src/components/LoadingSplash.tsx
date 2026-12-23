"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

interface LoadingSplashProps {
  /** Real 0..1 progress reported by Three.js LoadingManager + GLB downloads + shader compile */
  progress: number;
  isReady: boolean;
  error?: string | null;
  minDurationMs?: number;
  onComplete?: () => void;
}

function getStageText(pct: number): string {
  if (pct >= 100) return "TAYYOR! O'YINGA KIRISH...";
  if (pct >= 90) return `Grafika va kesh optimallashtirilmoqda... ${pct}%`;
  if (pct >= 75) return `Audio effektlar va yo'l teksturalari yuklanmoqda... ${pct}%`;
  if (pct >= 45) return `Trafik Nissan GT-R va trassa modellari yuklanmoqda... ${pct}%`;
  if (pct >= 15) return `Garaj va 3 ta avtomobil 3D modellari yuklanmoqda... ${pct}%`;
  return `Dvigatel va resurslar tayyorlanmoqda... ${pct}%`;
}

export default function LoadingSplash({
  progress,
  isReady,
  error = null,
  minDurationMs = 4000,
  onComplete,
}: LoadingSplashProps) {
  const [displayPct, setDisplayPct] = useState(0);
  const [fading, setFading] = useState(false);
  const [unmounted, setUnmounted] = useState(false);

  const realProgressRef = useRef(0);
  const isReadyRef = useRef(false);
  const startTimeRef = useRef<number | null>(null);
  const smoothPctRef = useRef(0);
  const completedRef = useRef(false);

  realProgressRef.current = progress;
  isReadyRef.current = isReady;

  // Smooth 0% -> 100% animation driven by BOTH real Three.js progress and minimum GPU settle duration
  useEffect(() => {
    if (error) return;
    let rafId = 0;
    let pauseTimer: number | null = null;
    let fadeTimer: number | null = null;

    const tick = (now: number) => {
      if (startTimeRef.current === null) startTimeRef.current = now;
      const elapsed = now - startTimeRef.current;

      // Minimum smooth duration (~4.0s) so textures upload and shaders compile with zero lag
      const timeRatio = Math.min(1, elapsed / minDurationMs);
      const timeEased = timeRatio < 1 ? 1 - Math.pow(1 - timeRatio, 1.45) : 1;

      const assetRatio = isReadyRef.current ? 1 : Math.min(0.95, realProgressRef.current);
      // Combine smoothly so real progress always keeps advancing without getting stuck
      const target = Math.min(1, Math.min(timeEased, assetRatio * 0.92 + 0.08 * timeEased));

      const current = smoothPctRef.current;
      const next = current + (target - current) * 0.12;
      smoothPctRef.current = Math.max(current, Math.min(target, next));

      const readyToFinish = isReadyRef.current && elapsed >= minDurationMs;
      if (readyToFinish && smoothPctRef.current >= 0.985) {
        smoothPctRef.current = 1;
        setDisplayPct(100);
        if (!completedRef.current) {
          completedRef.current = true;
          // Pause for exactly 500ms so the user clearly sees "100% • TAYYOR!"
          pauseTimer = window.setTimeout(() => {
            setFading(true);
            onComplete?.();
            // Unmount after the 800ms smooth fade-out completes
            fadeTimer = window.setTimeout(() => {
              setUnmounted(true);
            }, 800);
          }, 500);
        }
        return;
      }

      const rounded = Math.min(99, Math.floor(smoothPctRef.current * 100));
      setDisplayPct((prev) => (rounded !== prev ? rounded : prev));
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      if (pauseTimer !== null) window.clearTimeout(pauseTimer);
      if (fadeTimer !== null) window.clearTimeout(fadeTimer);
    };
  }, [error, minDurationMs, onComplete]);

  if (unmounted) return null;

  const isDone = displayPct >= 100;
  const stageText = error ? error : getStageText(displayPct);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={stageText}
      aria-hidden={fading}
      className={`fixed inset-0 z-50 bg-[#050811] overflow-hidden touch-none select-none transition-opacity duration-[800ms] ease-out ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      {/* Full-screen Loading Artwork */}
      <img
        src="/images/loading.jpg"
        alt="RacingGoo Loading"
        draggable={false}
        className="fixed inset-0 w-full h-full object-cover select-none"
      />

      {/* Seamless Dark Scrim Covering the Exact Printed Static Bottom Bar (~bottom 22%) */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 h-[32%] sm:h-[30%]"
        style={{
          background:
            "linear-gradient(to bottom, rgba(5,10,20,0) 0%, rgba(5,10,20,0.88) 26%, rgba(5,10,20,0.985) 38%, rgba(4,8,16,1) 100%)",
        }}
      />

      {/* Live Responsive HTML/CSS Loading Overlay */}
      <div
        className="fixed inset-x-0 bottom-0 flex flex-col items-center justify-end px-4 pt-6 gap-2 sm:gap-2.5 h-[30%] sm:h-[24%] max-w-full overflow-hidden"
        style={{
          paddingBottom: "max(14px, env(safe-area-inset-bottom))",
          paddingLeft: "max(16px, env(safe-area-inset-left))",
          paddingRight: "max(16px, env(safe-area-inset-right))",
        }}
      >
        {/* Subtle solid dark-navy backing band to guarantee zero bleed-through on any aspect ratio */}
        <div className="relative w-full max-w-2xl flex flex-col items-center gap-1.5 sm:gap-2">
          {/* Primary LOADING... {progress}% Row + Active Spinning Circle */}
          <div className="flex items-center justify-center gap-2.5 sm:gap-3">
            <span className="font-black italic tracking-[0.14em] uppercase text-xl sm:text-3xl leading-none text-white drop-shadow-[0_0_18px_rgba(56,189,248,0.65)]">
              {isDone ? (
                <span className="text-[#38bdf8]">100% • TAYYOR!</span>
              ) : (
                <>
                  LOADING...{" "}
                  <span className="font-[family-name:var(--font-mono)] not-italic text-[#38bdf8] tabular-nums">
                    {displayPct}%
                  </span>
                </>
              )}
            </span>

            {isDone ? (
              <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-cyan-400/20 border-2 border-[#38bdf8] flex items-center justify-center text-[#fde047] shadow-[0_0_16px_rgba(56,189,248,0.85)]">
                <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[3]" />
              </span>
            ) : (
              <span
                aria-hidden="true"
                className="w-5 h-5 sm:w-7 sm:h-7 rounded-full border-[2.5px] sm:border-[3px] border-cyan-400/25 border-t-[#38bdf8] border-r-[#fde047]/80 animate-spin drop-shadow-[0_0_10px_rgba(56,189,248,0.75)]"
              />
            )}
          </div>

          {/* Dynamic Real-Time Stage Subtext */}
          <p
            className={`text-xs sm:text-sm font-semibold tracking-wide text-center leading-tight min-h-[1.25rem] transition-colors ${
              error
                ? "text-red-300"
                : isDone
                ? "text-[#fde047] font-bold tracking-widest uppercase drop-shadow-[0_0_12px_rgba(253,224,71,0.55)]"
                : "text-sky-100/90"
            }`}
          >
            {stageText}
          </p>

          {/* Real Glowing Cyan-to-Yellow Gradient Progress Bar */}
          <div className="relative w-[92%] sm:w-[76%] h-3.5 sm:h-4 rounded-full bg-[#071225] border border-cyan-400/40 shadow-[inset_0_2px_8px_rgba(0,0,0,0.9),0_0_20px_rgba(0,162,255,0.22)] p-[2px] overflow-hidden">
            <div
              className="relative h-full rounded-full transition-[width] duration-75 ease-linear"
              style={{
                width: `${displayPct}%`,
                background:
                  "linear-gradient(90deg, #0284c7 0%, #00c8ff 42%, #7ef2ff 72%, #fde047 100%)",
                boxShadow:
                  displayPct > 2
                    ? "0 0 14px rgba(56,189,248,0.85), 0 0 22px rgba(253,224,71,0.45)"
                    : "none",
              }}
            >
              {/* Animated Glowing Pulse Tip */}
              {displayPct > 0 && displayPct < 100 && (
                <span className="pointer-events-none absolute right-[-3px] top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_14px_#fde047,0_0_22px_#38bdf8] animate-pulse" />
              )}
              {/* Crisp glossy top highlight */}
              <span className="pointer-events-none absolute inset-x-1 top-[1px] h-[35%] rounded-full bg-white/35" />
            </div>
          </div>

          {/* Bottom Tip Box */}
          <div className="mt-1 px-3 sm:px-5 py-1.5 sm:py-2 rounded-lg bg-[#081326]/90 border border-cyan-400/20 backdrop-blur-sm shadow-lg max-w-full">
            <p className="text-[10px] sm:text-xs font-medium tracking-wide text-slate-200/95 text-center leading-snug">
              <span className="font-black text-[#fde047]">MASLAHAT:</span> Trafik
              orasidan yaqindan o&#x02BB;tish Near-Miss bonus beradi!{" "}
              <span className="text-cyan-300/70 mx-1">&bull;</span>{" "}
              <span className="font-bold text-[#7dd3fc]">NITRO</span> uchun{" "}
              <span className="font-[family-name:var(--font-mono)] font-bold text-white">
                SPACE
              </span>{" "}
              ni bosing!
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
