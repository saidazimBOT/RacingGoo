"use client";

import React, { useState } from "react";
import {
  Check,
  CircleDot,
  Flame,
  Gauge,
  Palette,
  Volume2,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import {
  BODY_COLOR_PRESETS,
  ENGINE_UPGRADES,
  EXHAUST_UPGRADES,
  getBodyColorPreset,
  getWheelColorPreset,
  WHEEL_COLOR_PRESETS,
} from "@/game/tuning";
import { SPEED_TO_KMH } from "@/game/constants";
import { CarTuningConfig, PlayerCarConfig, UpgradeLevel } from "@/game/types";

interface TuningPanelProps {
  tuning: CarTuningConfig;
  selectedCar: PlayerCarConfig;
  isShortScreen?: boolean;
  onChange: (next: CarTuningConfig) => void;
  onRevEngine: () => void;
  onClose: () => void;
}

const LEVELS: readonly UpgradeLevel[] = [1, 2, 3, 4];

function isLightHex(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 155;
}

export default function TuningPanel({
  tuning,
  selectedCar,
  isShortScreen = false,
  onChange,
  onRevEngine,
  onClose,
}: TuningPanelProps) {
  const [revPulse, setRevPulse] = useState(false);

  const activeBodyBase = getBodyColorPreset(tuning.bodyColor);
  const activeBody = activeBodyBase.isOriginal
    ? {
        ...activeBodyBase,
        label: selectedCar.originalBodyLabel,
        subLabel: selectedCar.originalBodySubLabel,
        swatch: selectedCar.originalBodySwatch,
      }
    : activeBodyBase;
  const activeWheelBase = getWheelColorPreset(tuning.wheelColor);
  const activeWheel = activeWheelBase.isOriginal
    ? {
        ...activeWheelBase,
        swatch: selectedCar.originalWheelSwatch,
      }
    : activeWheelBase;
  const engineSpec = ENGINE_UPGRADES[tuning.engineLevel];
  const exhaustSpec = EXHAUST_UPGRADES[tuning.exhaustLevel];

  const handleRev = () => {
    onRevEngine();
    setRevPulse(true);
    window.setTimeout(() => setRevPulse(false), 650);
  };

  const maxKmh = Math.round(engineSpec.maxSpeedMps * SPEED_TO_KMH);
  const nitroKmh = Math.round(engineSpec.nitroMaxSpeedMps * SPEED_TO_KMH);

  return (
    <aside
      aria-label="Avtomobil tyuning paneli"
      className={`pointer-events-auto fixed z-30 flex flex-col bg-slate-950/72 backdrop-blur-xl border border-white/15 shadow-[0_-12px_40px_rgba(0,0,0,0.55),0_20px_60px_rgba(0,0,0,0.6)] overflow-hidden ${
        isShortScreen
          ? "right-2 top-12 bottom-2 w-[300px] max-h-[82dvh] rounded-2xl text-xs"
          : "bottom-0 inset-x-0 md:inset-x-auto md:right-4 md:top-16 md:bottom-4 md:w-[348px] max-h-[56dvh] md:max-h-none rounded-t-3xl md:rounded-3xl"
      }`}
    >
      {/* Mobile drag indicator */}
      <div className="md:hidden flex justify-center pt-2 pb-1">
        <span className="w-10 h-1 rounded-full bg-white/25" />
      </div>

      {/* Header */}
      <div className="flex items-center justify-between px-4 sm:px-5 pt-2 md:pt-4 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#00a2ff]/20 border border-[#00a2ff]/45 flex items-center justify-center text-[#38bdf8]">
            <Wrench className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black italic tracking-wide leading-none text-white">
              TYUNING
            </h2>
            <p className="text-[10px] font-semibold tracking-widest uppercase text-white/50 mt-0.5">
              {selectedCar.subtitle}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tyuning panelini yopish"
          className="p-2 rounded-xl bg-white/5 border border-white/10 text-white/75 hover:text-white hover:bg-white/15 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto tuning-scroll px-4 sm:px-5 py-3.5 space-y-4">
        {/* 1. Car Body Color (Kuzov Rangi) */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/90">
              <Palette className="w-3.5 h-3.5 text-[#38bdf8]" />
              <span>Kuzov Rangi</span>
            </div>
            <span className="text-[11px] font-semibold text-[#7dd3fc]">
              {activeBody.label}
            </span>
          </div>
          <div className="grid grid-cols-9 md:grid-cols-5 gap-1.5 md:gap-2">
            {BODY_COLOR_PRESETS.map((preset) => {
              const selected = tuning.bodyColor === preset.id;
              const swatchHex = preset.isOriginal
                ? selectedCar.originalBodySwatch
                : preset.swatch;
              const label = preset.isOriginal
                ? selectedCar.originalBodyLabel
                : preset.label;
              const subLabel = preset.isOriginal
                ? selectedCar.originalBodySubLabel
                : preset.subLabel;
              const useDarkCheck =
                preset.id === "white" ||
                preset.id === "silver" ||
                preset.id === "green" ||
                (preset.isOriginal && isLightHex(swatchHex));
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={`${label} (${subLabel})`}
                  aria-label={`${label} (${subLabel})`}
                  onClick={() => onChange({ ...tuning, bodyColor: preset.id })}
                  className={`relative aspect-square rounded-xl border-2 transition-all duration-150 cursor-pointer flex items-center justify-center ${
                    selected
                      ? "border-white scale-105 shadow-[0_0_16px_rgba(56,189,248,0.65)]"
                      : "border-white/15 hover:border-white/55 hover:scale-105"
                  }`}
                  style={{
                    background:
                      preset.id === "black"
                        ? "linear-gradient(135deg, #27272a 0%, #09090b 100%)"
                        : preset.id === "white"
                        ? "linear-gradient(135deg, #ffffff 0%, #cbd5e1 100%)"
                        : preset.id === "silver"
                        ? "linear-gradient(135deg, #f8fafc 0%, #94a3b8 100%)"
                        : swatchHex,
                  }}
                >
                  {/* Gloss reflection dot */}
                  <span className="pointer-events-none absolute top-1 left-1 w-2 h-2 rounded-full bg-white/35 blur-[1px]" />
                  {selected && (
                    <Check
                      className={`w-3.5 h-3.5 stroke-[3] drop-shadow ${
                        useDarkCheck ? "text-slate-950" : "text-white"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Wheel / Rim Color (Diska Rangi) */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/90">
              <CircleDot className="w-3.5 h-3.5 text-[#38bdf8]" />
              <span>Diska Rangi</span>
            </div>
            <span className="text-[11px] font-semibold text-[#7dd3fc]">
              {activeWheel.label} ({activeWheel.subLabel})
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1.5 md:gap-2">
            {WHEEL_COLOR_PRESETS.map((preset) => {
              const selected = tuning.wheelColor === preset.id;
              const swatchHex = preset.isOriginal
                ? selectedCar.originalWheelSwatch
                : preset.swatch;
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={`${preset.label} (${preset.subLabel})`}
                  aria-label={`${preset.label} (${preset.subLabel})`}
                  onClick={() => onChange({ ...tuning, wheelColor: preset.id })}
                  className={`relative aspect-square rounded-full border-2 transition-all duration-150 cursor-pointer flex items-center justify-center ${
                    selected
                      ? "border-white scale-110 shadow-[0_0_16px_rgba(56,189,248,0.7)]"
                      : "border-white/20 hover:border-white/60 hover:scale-105"
                  }`}
                  style={{
                    background:
                      preset.id === "gold"
                        ? "radial-gradient(circle at 35% 30%, #fef08a 0%, #d4a017 55%, #78550a 100%)"
                        : preset.id === "silver"
                        ? "radial-gradient(circle at 35% 30%, #ffffff 0%, #cbd5e1 55%, #64748b 100%)"
                        : swatchHex,
                  }}
                >
                  {selected && (
                    <Check
                      className={`w-3.5 h-3.5 stroke-[3] drop-shadow ${
                        preset.id === "white" ||
                        preset.id === "silver" ||
                        preset.id === "gold" ||
                        (preset.isOriginal && isLightHex(swatchHex))
                          ? "text-slate-950"
                          : "text-white"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <div className="h-[1px] bg-white/10" />

        {/* 3. Engine Upgrade (Motor) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/90">
              <Gauge className="w-3.5 h-3.5 text-[#38bdf8]" />
              <span>Motor (Engine)</span>
            </div>
            <span className="font-[family-name:var(--font-mono)] text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#00a2ff]/20 border border-[#00a2ff]/40 text-[#7dd3fc]">
              {maxKmh} KM/H • NOS {nitroKmh}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {LEVELS.map((lvl) => {
              const spec = ENGINE_UPGRADES[lvl];
              const active = tuning.engineLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onChange({ ...tuning, engineLevel: lvl })}
                  className={`py-2 px-1 rounded-xl border text-center transition-all duration-150 cursor-pointer ${
                    active
                      ? lvl === 4
                        ? "bg-gradient-to-b from-amber-400 to-orange-500 text-slate-950 border-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.55)]"
                        : "bg-[#00a2ff] text-white border-[#7dd3fc] shadow-[0_0_16px_rgba(0,162,255,0.5)]"
                      : "bg-white/5 text-white/75 border-white/10 hover:bg-white/12 hover:text-white"
                  }`}
                >
                  <div className="text-[10px] font-extrabold leading-none">
                    L{lvl}
                  </div>
                  <div className="text-[10px] font-bold mt-1 leading-none truncate">
                    {spec.name}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Animated Visual Stat Bars */}
          <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 space-y-2">
            <StatBar
              label="Tezlik (Speed)"
              value={engineSpec.speedStat}
              icon={<Gauge className="w-3 h-3 text-[#38bdf8]" />}
              barClass="from-blue-500 via-[#00a2ff] to-cyan-300"
            />
            <StatBar
              label="Tezlanish (Accel)"
              value={engineSpec.accelStat}
              icon={<Zap className="w-3 h-3 text-amber-300" />}
              barClass="from-amber-500 via-yellow-400 to-amber-200"
            />
          </div>
        </section>

        {/* 4. Exhaust & Sound Upgrade (Glushitel & Ovoz) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/90">
              <Flame className="w-3.5 h-3.5 text-orange-400" />
              <span>Glushitel &amp; Ovoz</span>
            </div>
            <span className="text-[10px] font-semibold text-white/60">
              {exhaustSpec.description}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {LEVELS.map((lvl) => {
              const spec = EXHAUST_UPGRADES[lvl];
              const active = tuning.exhaustLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onChange({ ...tuning, exhaustLevel: lvl })}
                  className={`py-2 px-1 rounded-xl border text-center transition-all duration-150 cursor-pointer ${
                    active
                      ? lvl === 4
                        ? "bg-gradient-to-b from-orange-400 to-red-600 text-white border-orange-200 shadow-[0_0_16px_rgba(249,115,22,0.6)]"
                        : "bg-orange-500 text-white border-orange-300 shadow-[0_0_16px_rgba(249,115,22,0.45)]"
                      : "bg-white/5 text-white/75 border-white/10 hover:bg-white/12 hover:text-white"
                  }`}
                >
                  <div className="text-[10px] font-extrabold leading-none">
                    L{lvl}
                  </div>
                  <div className="text-[10px] font-bold mt-1 leading-none truncate">
                    {spec.name}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex-1">
              <StatBar
                label="Ovoz kuchi"
                value={exhaustSpec.soundStat}
                icon={<Volume2 className="w-3 h-3 text-orange-400" />}
                barClass="from-orange-600 via-orange-400 to-amber-300"
              />
            </div>
            <button
              type="button"
              onClick={handleRev}
              className={`shrink-0 flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-black italic tracking-wide uppercase transition-all duration-150 cursor-pointer ${
                revPulse
                  ? "bg-orange-500 border-amber-200 text-white scale-95 shadow-[0_0_24px_rgba(249,115,22,0.85)]"
                  : "bg-orange-500/20 border-orange-400/50 text-orange-200 hover:bg-orange-500 hover:text-white hover:border-orange-200"
              }`}
            >
              <Flame className={`w-3.5 h-3.5 ${revPulse ? "fill-current animate-pulse" : ""}`} />
              <span>Gaz berib ko&apos;rish</span>
            </button>
          </div>
        </section>
      </div>

      {/* Footer Save / Done Button */}
      <div
        className="px-4 sm:px-5 pt-3 border-t border-white/10 bg-black/35"
        style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}
      >
        <button
          type="button"
          onClick={onClose}
          className="w-full py-3 rounded-2xl bg-white text-slate-950 font-black italic text-sm sm:text-base tracking-wider uppercase flex items-center justify-center gap-2 hover:bg-[#00a2ff] hover:text-white transition-all duration-200 shadow-[0_6px_24px_rgba(0,162,255,0.35)] active:scale-95 cursor-pointer"
        >
          <Check className="w-4 h-4 stroke-[3]" />
          <span>Saqlash / Tayyor</span>
        </button>
      </div>
    </aside>
  );
}

function StatBar({
  label,
  value,
  icon,
  barClass,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  barClass: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px] font-bold tracking-wider uppercase text-white/75">
        <span className="flex items-center gap-1">
          {icon}
          <span>{label}</span>
        </span>
        <span className="font-[family-name:var(--font-mono)] text-white">
          {value}%
        </span>
      </div>
      <div className="w-full h-2 rounded-full bg-white/12 overflow-hidden">
        <div
          className={`h-full rounded-full bg-gradient-to-r ${barClass} transition-all duration-300 ease-out`}
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}
