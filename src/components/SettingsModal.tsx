"use client";

import React from "react";
import {
  Activity,
  CloudFog,
  Gauge,
  Palette,
  Settings,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { GRAPHICS_PRESET_CONFIGS } from "@/game/constants";
import { GraphicsPreset, GraphicsSettings } from "@/game/types";
import InstallPromptButton from "./InstallPromptButton";

interface SettingsModalProps {
  settings: GraphicsSettings;
  autoGas: boolean;
  isShortScreen?: boolean;
  onChange: (next: GraphicsSettings) => void;
  onToggleAutoGas: () => void;
  onClose: () => void;
}

const PRESETS: { id: GraphicsPreset; label: string; sub: string; badgeClass: string }[] = [
  {
    id: "low",
    label: "Past",
    sub: "Tez FPS",
    badgeClass: "bg-slate-200 text-slate-950 border-white shadow-[0_0_16px_rgba(226,232,240,0.45)]",
  },
  {
    id: "medium",
    label: "O'rta",
    sub: "Balans",
    badgeClass: "bg-[#00a2ff] text-white border-[#7dd3fc] shadow-[0_0_18px_rgba(0,162,255,0.5)]",
  },
  {
    id: "high",
    label: "Yuqori",
    sub: "GTA 6",
    badgeClass:
      "bg-gradient-to-r from-amber-400 via-orange-500 to-pink-500 text-slate-950 border-amber-200 shadow-[0_0_20px_rgba(255,140,66,0.55)]",
  },
];

export default function SettingsModal({
  settings,
  autoGas,
  isShortScreen = false,
  onChange,
  onToggleAutoGas,
  onClose,
}: SettingsModalProps) {
  const selectPreset = (preset: GraphicsPreset) => {
    onChange({
      ...settings,
      ...GRAPHICS_PRESET_CONFIGS[preset],
    });
  };

  const toggleField = (
    key: Exclude<keyof GraphicsSettings, "preset">
  ) => {
    onChange({
      ...settings,
      [key]: !settings[key],
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sozlamalar"
      className={`fixed inset-0 z-50 flex justify-center bg-black/40 md:bg-black/50 md:backdrop-blur-xs pointer-events-auto ${
        isShortScreen ? "items-center p-2" : "items-end md:items-center"
      }`}
      onClick={onClose}
    >
      <div
        className={`flex flex-col bg-[#0b1020]/86 backdrop-blur-xl border border-white/15 shadow-[0_-12px_40px_rgba(0,0,0,0.55),0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden ${
          isShortScreen
            ? "w-full max-w-[440px] max-h-[84dvh] rounded-2xl text-xs"
            : "w-full md:w-[390px] max-h-[60dvh] md:max-h-[85dvh] rounded-t-3xl md:rounded-3xl"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag pill */}
        <div className="md:hidden flex justify-center pt-2 pb-1">
          <span className="w-10 h-1 rounded-full bg-white/25" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 pt-2 md:pt-4 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-300/45 flex items-center justify-center text-amber-300">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black italic tracking-wide leading-none text-white uppercase">
                Sozlamalar
              </h2>
              <p className="text-[10px] font-semibold tracking-widest uppercase text-white/50 mt-0.5">
                Grafika &amp; Ilova
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sozlamalarni yopish"
            className="p-2 rounded-xl bg-white/5 border border-white/10 text-white/75 hover:text-white hover:bg-white/15 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto tuning-scroll px-4 sm:px-5 py-3.5 space-y-4">
          {/* Graphics Quality Presets */}
          <section className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-white/80">
              Grafika sifati
            </div>
            <div className="grid grid-cols-3 gap-2">
              {PRESETS.map((p) => {
                const active = settings.preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectPreset(p.id)}
                    className={`py-2.5 px-2 rounded-xl border text-center transition-all duration-150 cursor-pointer ${
                      active
                        ? p.badgeClass
                        : "bg-white/5 text-white/80 border-white/10 hover:bg-white/12 hover:text-white"
                    }`}
                  >
                    <div className="text-xs sm:text-sm font-black italic leading-none">
                      {p.label}
                    </div>
                    <div
                      className={`text-[10px] font-bold mt-1 leading-none ${
                        active ? "opacity-80" : "text-white/50"
                      }`}
                    >
                      {p.sub}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="h-[1px] bg-white/10" />

          {/* Individual Live Toggles */}
          <section className="space-y-2">
            <ToggleRow
              icon={<Sparkles className="w-4 h-4 text-amber-300" />}
              label="Bloom va quyosh nuri"
              checked={settings.bloomAndRays}
              onToggle={() => toggleField("bloomAndRays")}
            />
            <ToggleRow
              icon={<Sun className="w-4 h-4 text-orange-300" />}
              label="Soyalar"
              checked={settings.shadows}
              onToggle={() => toggleField("shadows")}
            />
            <ToggleRow
              icon={<CloudFog className="w-4 h-4 text-sky-300" />}
              label="G'ildirak effekti (chang / suv)"
              checked={settings.tireEffects}
              onToggle={() => toggleField("tireEffects")}
            />
            <ToggleRow
              icon={<Palette className="w-4 h-4 text-pink-300" />}
              label="GTA 6 rang filtri"
              checked={settings.colorGrading}
              onToggle={() => toggleField("colorGrading")}
            />
            <ToggleRow
              icon={<Gauge className="w-4 h-4 text-emerald-300" />}
              label="Avto-gaz (telefon)"
              checked={autoGas}
              onToggle={onToggleAutoGas}
            />
            <ToggleRow
              icon={<Activity className="w-4 h-4 text-cyan-300" />}
              label="FPS ko'rsatish"
              checked={settings.showFps}
              onToggle={() => toggleField("showFps")}
            />
          </section>

          <div className="h-[1px] bg-white/10" />

          {/* PWA Install Section */}
          <section className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-white/80">
              Ilova (PWA)
            </div>
            <InstallPromptButton variant="modal" />
          </section>
        </div>

        {/* Footer */}
        <div
          className="px-4 sm:px-5 pt-3 border-t border-white/10 bg-black/35"
          style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}
        >
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-white text-slate-950 font-black italic text-sm tracking-wider uppercase hover:bg-[#00a2ff] hover:text-white transition cursor-pointer active:scale-95"
          >
            Tayyor
          </button>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  icon,
  label,
  checked,
  onToggle,
}: {
  icon: React.ReactNode;
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 transition cursor-pointer text-left"
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <span className="shrink-0">{icon}</span>
        <span className="text-xs sm:text-[13px] font-bold text-white/90 truncate">
          {label}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={`relative shrink-0 w-10 h-5 rounded-full transition-colors duration-200 ${
          checked ? "bg-emerald-400" : "bg-white/20"
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </span>
    </button>
  );
}
