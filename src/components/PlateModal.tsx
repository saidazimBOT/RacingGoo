"use client";

import React, { useMemo } from "react";
import { Check, Eye, EyeOff, X } from "lucide-react";
import {
  sanitizePlateRegion,
  sanitizePlateText,
  UZ_BADGE_BLUE,
  UZ_BLUE,
  UZ_GREEN,
  UZ_RED,
  UZ_WHITE,
} from "@/game/licensePlate";
import { CarPlateConfig, PlayerCarConfig } from "@/game/types";

interface PlateModalProps {
  plate: CarPlateConfig;
  selectedCar: PlayerCarConfig;
  isShortScreen?: boolean;
  onChange: (next: CarPlateConfig) => void;
  onClose: () => void;
}

/** Generate a five-pointed star SVG polygon centered at (cx, cy). */
function starPoints(cx: number, cy: number, outerR: number, innerR: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push(`${(cx + Math.cos(angle) * r).toFixed(2)},${(cy + Math.sin(angle) * r).toFixed(2)}`);
  }
  return pts.join(" ");
}

/**
 * Exact authentic Uzbekistan national flag vector SVG (no Unicode emojis).
 * Official horizontal stripes: blue (#0099B5), thin red (#CE1126), white (#FFFFFF),
 * thin red (#CE1126), green (#1EB53A), white crescent, and 12 five-pointed stars (3-4-5).
 */
export function UzbekistanFlagSvg({ className = "" }: { className?: string }) {
  const stars = useMemo(() => {
    const list: { key: string; points: string }[] = [];
    // ViewBox 100 x 50 -> blue stripe y = 0..16, red = 16..17, white = 17..33, red = 33..34, green = 34..50
    const rowYs = [3.6, 8.0, 12.4];
    const rowCounts = [3, 4, 5];
    const startRightX = 76;
    const colStep = 10.8;
    const outerR = 1.68;
    const innerR = 0.70;
    for (let r = 0; r < 3; r++) {
      const count = rowCounts[r];
      const ry = rowYs[r];
      for (let c = 0; c < count; c++) {
        const cx = startRightX - (count - 1 - c) * colStep;
        list.push({
          key: `${r}-${c}`,
          points: starPoints(cx, ry, outerR, innerR),
        });
      }
    }
    return list;
  }, []);

  return (
    <svg
      viewBox="0 0 100 50"
      aria-label="O'zbekiston bayrog'i"
      role="img"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Top blue stripe */}
      <rect x="0" y="0" width="100" height="16" fill={UZ_BLUE} />
      {/* Thin red fimbriation */}
      <rect x="0" y="16" width="100" height="1" fill={UZ_RED} />
      {/* Center white stripe */}
      <rect x="0" y="17" width="100" height="16" fill={UZ_WHITE} />
      {/* Thin red fimbriation */}
      <rect x="0" y="33" width="100" height="1" fill={UZ_RED} />
      {/* Bottom green stripe */}
      <rect x="0" y="34" width="100" height="16" fill={UZ_GREEN} />

      {/* White crescent moon (solid white circle overlaid with shifted blue cutout) */}
      <circle cx="16" cy="8" r="5.7" fill={UZ_WHITE} />
      <circle cx="18" cy="8" r="4.8" fill={UZ_BLUE} />

      {/* 12 five-pointed white stars arranged in 3-4-5 rows */}
      <g fill={UZ_WHITE}>
        {stars.map((s) => (
          <polygon key={s.key} points={s.points} />
        ))}
      </g>
    </svg>
  );
}

/** Clean mini license plate icon for the Start Screen "Nomer" button. */
export function MiniPlateIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 14"
      fill="none"
      aria-hidden="true"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect x="0.9" y="0.9" width="26.2" height="12.2" rx="2.4" fill="white" stroke="currentColor" strokeWidth="1.4" />
      <line x1="6.4" y1="1.6" x2="6.4" y2="12.4" stroke="#0f172a" strokeWidth="1.2" />
      <rect x="2.2" y="4.5" width="3" height="5" rx="0.5" fill="#0f172a" />
      <rect x="8.2" y="4.7" width="12.2" height="4.6" rx="0.8" fill="#0f172a" />
      {/* Mini authentic tricolor strip + UZ dot on right */}
      <rect x="21.9" y="2.6" width="3.8" height="1.5" fill={UZ_BLUE} />
      <rect x="21.9" y="4.1" width="3.8" height="1.4" fill={UZ_WHITE} />
      <rect x="21.9" y="5.5" width="3.8" height="1.5" fill={UZ_GREEN} />
      <rect x="21.9" y="8.2" width="3.8" height="3.1" rx="0.5" fill={UZ_BADGE_BLUE} />
    </svg>
  );
}

export default function PlateModal({
  plate,
  selectedCar,
  isShortScreen = false,
  onChange,
  onClose,
}: PlateModalProps) {
  const cleanRegion = sanitizePlateRegion(plate.region);
  const cleanText = sanitizePlateText(plate.text);

  // Smooth font sizing so 8 wide characters never clip or crowd dividers
  const textFontClass =
    cleanText.length <= 5
      ? "text-[28px] sm:text-[34px] tracking-[0.06em]"
      : cleanText.length === 6
      ? "text-[24px] sm:text-[30px] tracking-[0.05em]"
      : cleanText.length === 7
      ? "text-[22px] sm:text-[26px] tracking-[0.03em]"
      : "text-[19px] sm:text-[22px] tracking-[0.015em]";

  const stopKeyBubble = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      e.currentTarget.blur();
      onClose();
      return;
    }
    e.stopPropagation();
  };

  return (
    <aside
      aria-label="Avtomobil nomer muharriri"
      className={`pointer-events-auto fixed z-30 flex flex-col bg-slate-950/76 backdrop-blur-xl border border-white/15 shadow-[0_-12px_40px_rgba(0,0,0,0.55),0_20px_60px_rgba(0,0,0,0.6)] overflow-hidden ${
        isShortScreen
          ? "right-2 top-12 bottom-2 w-[310px] max-h-[82dvh] rounded-2xl text-xs"
          : "bottom-0 inset-x-0 md:inset-x-auto md:right-4 md:top-16 md:bottom-auto md:w-[372px] max-h-[56dvh] md:max-h-[calc(100dvh-5rem)] rounded-t-3xl md:rounded-3xl"
      }`}
    >
      {/* Mobile drag indicator */}
      <div className="md:hidden flex justify-center pt-2 pb-1">
        <span className="w-10 h-1 rounded-full bg-white/25" />
      </div>

      {/* Header */}
      <div className="flex items-center justify-between px-4 sm:px-5 pt-2 md:pt-4 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-8 rounded-xl bg-[#0099B5]/20 border border-[#0099B5]/50 flex items-center justify-center text-[#38bdf8]">
            <MiniPlateIcon className="w-6 h-3" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black italic tracking-wide leading-none text-white">
              NOMER
            </h2>
            <p className="text-[10px] font-semibold tracking-widest uppercase text-white/50 mt-0.5">
              {selectedCar.subtitle}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Nomer oynasini yopish"
          className="p-2 rounded-xl bg-white/5 border border-white/10 text-white/75 hover:text-white hover:bg-white/15 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto tuning-scroll px-4 sm:px-5 py-4 space-y-4">
        {/* Live Authentic Uzbekistan License Plate Preview */}
        <div className="relative">
          <div
            className={`relative w-full aspect-[520/112] rounded-xl p-[3px] bg-gradient-to-b from-slate-700 via-slate-900 to-black shadow-[0_10px_28px_rgba(0,0,0,0.6),0_0_24px_rgba(0,153,181,0.18)] transition-opacity duration-200 ${
              plate.enabled ? "opacity-100" : "opacity-40 grayscale-[40%]"
            }`}
          >
            <div className="relative w-full h-full rounded-[9px] bg-gradient-to-b from-white via-[#f3f6fa] to-[#e2e8f0] border-[2.5px] border-slate-950 flex items-stretch overflow-hidden">
              {/* Subtle metallic sheen overlay */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[44%] bg-gradient-to-b from-white/55 to-transparent" />

              {/* Subtle mounting bolts */}
              <span className="pointer-events-none absolute top-1.5 left-1.5 w-1.5 h-1.5 rounded-full bg-slate-300 border border-slate-500/70" />
              <span className="pointer-events-none absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-slate-300 border border-slate-500/70" />

              {/* Left Region Box */}
              <div className="w-[17.5%] shrink-0 border-r-[2.5px] border-slate-950 flex items-center justify-center">
                <span className="font-black text-[#0b0f19] text-[24px] sm:text-[30px] leading-none tracking-tight select-none tabular-nums [font-family:'Arial_Narrow','Roboto_Condensed','Bahnschrift',system-ui,sans-serif]">
                  {cleanRegion || "\u00A0"}
                </span>
              </div>

              {/* Center Free-Form Text Box */}
              <div className="flex-1 min-w-0 px-1.5 flex items-center justify-center">
                <span
                  className={`font-black text-[#0b0f19] leading-none whitespace-pre select-none [font-family:'Arial_Narrow','Roboto_Condensed','Bahnschrift',system-ui,sans-serif] ${textFontClass}`}
                >
                  {cleanText || "\u00A0"}
                </span>
              </div>

              {/* Right Authentic Uzbekistan Flag + Blue UZ Badge */}
              <div className="w-[15%] shrink-0 flex flex-col items-center justify-center pr-1.5 pl-0.5 py-1 gap-0.5">
                <UzbekistanFlagSvg className="w-full max-w-[44px] aspect-[2/1] border border-slate-900/35 shadow-[0_1px_1px_rgba(0,0,0,0.15)]" />
                <span
                  className="font-black text-[13px] sm:text-[15px] leading-none tracking-tight select-none [font-family:'Arial_Narrow','Roboto_Condensed','Bahnschrift',system-ui,sans-serif]"
                  style={{ color: UZ_BADGE_BLUE }}
                >
                  UZ
                </span>
              </div>
            </div>
          </div>

          {!plate.enabled && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="px-3 py-1 rounded-full bg-slate-950/85 border border-white/20 text-[11px] font-black uppercase tracking-wider text-white/90 shadow-lg">
                Nomer o&apos;chirilgan
              </span>
            </div>
          )}
        </div>

        {/* Enable / Disable Toggle */}
        <button
          type="button"
          role="switch"
          aria-checked={plate.enabled}
          onClick={() => onChange({ ...plate, enabled: !plate.enabled })}
          className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 transition cursor-pointer text-left"
        >
          <span className="flex items-center gap-2.5">
            {plate.enabled ? (
              <Eye className="w-4 h-4 text-[#38bdf8]" />
            ) : (
              <EyeOff className="w-4 h-4 text-white/45" />
            )}
            <span className="text-xs sm:text-[13px] font-bold text-white/90">
              Mashinada nomer ko&apos;rsatish
            </span>
          </span>
          <span
            aria-hidden="true"
            className={`relative shrink-0 w-10 h-5 rounded-full transition-colors duration-200 ${
              plate.enabled ? "bg-[#0099B5]" : "bg-white/20"
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${
                plate.enabled ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </span>
        </button>

        {/* Free-Form Region & Text Inputs */}
        <div className="grid grid-cols-[92px_1fr] gap-2.5">
          {/* Left Box: Region (max 2 chars) */}
          <label className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-white/75">
              <span>Hudud</span>
              <span className="font-[family-name:var(--font-mono)] text-white/45">
                {plate.region.length}/2
              </span>
            </div>
            <input
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={2}
              value={plate.region}
              onKeyDown={stopKeyBubble}
              onKeyUp={stopKeyBubble}
              onChange={(e) =>
                onChange({
                  ...plate,
                  region: sanitizePlateRegion(e.target.value),
                })
              }
              placeholder="01"
              className="w-full h-11 px-2.5 rounded-xl bg-white/[0.06] border border-white/15 focus:border-[#38bdf8] focus:bg-white/[0.1] focus:outline-none text-center font-black text-lg tracking-wider text-white placeholder:text-white/25 transition select-text [user-select:text] [-webkit-user-select:text] [touch-action:manipulation]"
            />
          </label>

          {/* Center Box: Free-Form Text (max 8 chars, any A-Z, 0-9, spaces) */}
          <label className="flex flex-col gap-1.5 min-w-0">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-white/75">
              <span>Matn (ixtiyoriy)</span>
              <span className="font-[family-name:var(--font-mono)] text-white/45">
                {plate.text.length}/8
              </span>
            </div>
            <input
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={8}
              value={plate.text}
              onKeyDown={stopKeyBubble}
              onKeyUp={stopKeyBubble}
              onChange={(e) =>
                onChange({
                  ...plate,
                  text: sanitizePlateText(e.target.value),
                })
              }
              placeholder="777 AAA"
              className="w-full h-11 px-3 rounded-xl bg-white/[0.06] border border-white/15 focus:border-[#38bdf8] focus:bg-white/[0.1] focus:outline-none text-center font-black text-lg tracking-widest text-white placeholder:text-white/25 transition select-text [user-select:text] [-webkit-user-select:text] [touch-action:manipulation]"
            />
          </label>
        </div>

        <p className="text-[11px] text-white/45 leading-relaxed">
          Istalgan harf, raqam va bo&apos;sh joy kiritish mumkin (A–Z, 0–9). O&apos;zgarishlar darhol orqa 3D nomerda yangilanadi.
        </p>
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
