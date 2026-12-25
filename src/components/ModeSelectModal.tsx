"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  Flag,
  Infinity as InfinityIcon,
  Medal,
  Play,
  ShieldAlert,
  Siren,
  Trophy,
} from "lucide-react";
import { GameMode } from "@/game/types";

interface ModeSelectModalProps {
  bestScore: number;
  raceWins: number;
  policeBestDistanceM: number;
  onSelectMode: (mode: GameMode) => void;
  onClose: () => void;
}

export default function ModeSelectModal({
  bestScore,
  raceWins,
  policeBestDistanceM,
  onSelectMode,
  onClose,
}: ModeSelectModalProps) {
  const [erkinImgError, setErkinImgError] = useState(false);
  const [poygaImgError, setPoygaImgError] = useState(false);
  const [policeImgError, setPoliceImgError] = useState(false);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rejimni tanlang"
      className="animate-backdrop-in fixed inset-0 z-40 flex flex-col items-center justify-center bg-black/65 backdrop-blur-md px-3 sm:px-5 overflow-hidden"
      style={{
        paddingTop: "max(10px, env(safe-area-inset-top))",
        paddingBottom: "max(10px, env(safe-area-inset-bottom))",
        paddingLeft: "max(12px, env(safe-area-inset-left))",
        paddingRight: "max(12px, env(safe-area-inset-right))",
      }}
    >
      {/* Subtle GTA-6 Sunset + Police Ambient Glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-28 left-1/6 w-[400px] h-[400px] rounded-full bg-[#00a2ff]/13 blur-[130px]" />
        <div className="absolute -bottom-28 left-1/2 -translate-x-1/2 w-[420px] h-[420px] rounded-full bg-amber-500/12 blur-[130px]" />
        <div className="absolute -top-24 right-1/6 w-[380px] h-[380px] rounded-full bg-rose-600/14 blur-[130px]" />
      </div>

      <div className="relative w-full max-w-[1160px] flex flex-col gap-2.5 sm:gap-4 landscape:gap-2.5 lg:landscape:gap-5 max-h-full">
        {/* Header Bar with Back Button at Top Left & Centered Title */}
        <div className="relative flex items-center justify-between min-h-[38px] sm:min-h-[50px] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="relative z-10 inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-black/55 hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-bold tracking-wide transition active:scale-95 cursor-pointer backdrop-blur-md"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Orqaga</span>
          </button>

          <div className="pointer-events-none absolute inset-x-0 flex flex-col items-center leading-tight">
            <span className="text-[9px] sm:text-[11px] font-bold tracking-[0.28em] uppercase text-[#7dd3fc]">
              RACINGGOO
            </span>
            <h2 className="text-lg sm:text-3xl landscape:text-xl lg:landscape:text-4xl font-black italic tracking-tight uppercase text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)]">
              REJIMNI <span className="text-[#00a2ff]">TANLANG</span>
            </h2>
          </div>

          <div className="w-[78px] sm:w-[96px] shrink-0" aria-hidden="true" />
        </div>

        {/* 3 Bold Mode Cards (3-column on desktop/landscape; clean compact scrollable stack on narrow portrait phones) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 landscape:grid-cols-3 gap-2.5 sm:gap-4 landscape:gap-2.5 lg:landscape:gap-5 w-full overflow-y-auto sm:overflow-visible landscape:overflow-visible tuning-scroll pr-0.5 sm:pr-0 pb-1">
          {/* Card 1: ERKIN TRASSA (Endless Mode) */}
          <div className="group relative flex flex-col justify-between rounded-2xl sm:rounded-3xl bg-[#0e121d]/94 border border-[#00a2ff]/35 hover:border-[#38bdf8] shadow-[0_14px_40px_rgba(0,0,0,0.58),0_0_22px_rgba(0,162,255,0.12)] hover:shadow-[0_18px_48px_rgba(0,162,255,0.3)] transition-all duration-300 overflow-hidden shrink-0">
            <div className="relative w-full h-[116px] sm:h-[156px] landscape:h-[104px] lg:landscape:h-[172px] rounded-t-2xl sm:rounded-t-3xl overflow-hidden bg-gradient-to-br from-slate-800/90 via-[#0d192b] to-[#0e121d] shrink-0">
              {!erkinImgError ? (
                <img
                  src="/images/mode_erkin.jpg"
                  alt="RacingGoo Erkin Trassa"
                  onError={() => setErkinImgError(true)}
                  className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300 ease-out"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-cyan-950/70 via-slate-900 to-[#0e121d]">
                  <InfinityIcon className="w-11 h-11 text-[#38bdf8]/45" />
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0e121d] via-[#0e121d]/20 to-transparent" />
              <span className="absolute top-2 left-2.5 sm:top-2.5 sm:left-3 inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:py-1 rounded-full bg-black/60 backdrop-blur-sm border border-[#38bdf8]/45 text-[#7dd3fc] text-[9px] sm:text-[10px] font-black tracking-[0.14em] uppercase shadow-lg">
                <InfinityIcon className="w-3 h-3" />
                <span>CHEKSIZ REJIM</span>
              </span>
            </div>

            <div className="flex flex-col flex-1 justify-between p-3 sm:p-4 landscape:p-2.5 lg:landscape:p-5 pt-2 gap-2 sm:gap-3 landscape:gap-1.5 lg:landscape:gap-3.5">
              <div className="flex flex-col gap-1 sm:gap-2">
                <h3 className="text-lg sm:text-2xl landscape:text-base lg:landscape:text-[26px] font-black italic tracking-tight uppercase text-white leading-none [text-shadow:0_0_24px_rgba(56,189,248,0.35)]">
                  ERKIN <span className="text-[#38bdf8]">TRASSA</span>
                </h3>
                <p className="text-[11px] sm:text-xs landscape:text-[10px] lg:landscape:text-[13px] text-white/75 leading-snug line-clamp-2">
                  Cheksiz trassada trafik va furalar orasidan o&apos;tib eng yuqori rekord o&apos;rnating.
                </p>
                <div className="flex items-center justify-between px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-black/40 border border-white/10 backdrop-blur-sm">
                  <span className="flex items-center gap-1 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-amber-300/90">
                    <Trophy className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">ENG YAXSHI NATIJA</span>
                  </span>
                  <span className="font-[family-name:var(--font-mono)] text-xs sm:text-sm font-extrabold text-amber-300 tabular-nums ml-1">
                    {bestScore.toLocaleString("ru-RU")}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectMode("endless")}
                className="w-full py-2.5 sm:py-3 landscape:py-2 lg:landscape:py-3 rounded-xl sm:rounded-2xl bg-white hover:bg-slate-100 text-black font-black italic text-sm sm:text-lg landscape:text-sm lg:landscape:text-lg tracking-wider uppercase flex items-center justify-center gap-1.5 border border-white shadow-[0_8px_22px_rgba(56,189,248,0.3)] hover:shadow-[0_10px_30px_rgba(56,189,248,0.52)] hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>PLAY</span>
              </button>
            </div>
          </div>

          {/* Card 2: POYGA 1V1 (Race Mode) */}
          <div className="group relative flex flex-col justify-between rounded-2xl sm:rounded-3xl bg-[#0e121d]/94 border border-amber-400/40 hover:border-amber-300 shadow-[0_14px_40px_rgba(0,0,0,0.58),0_0_22px_rgba(249,115,22,0.14)] hover:shadow-[0_18px_48px_rgba(249,115,22,0.32)] transition-all duration-300 overflow-hidden shrink-0">
            <div className="relative w-full h-[116px] sm:h-[156px] landscape:h-[104px] lg:landscape:h-[172px] rounded-t-2xl sm:rounded-t-3xl overflow-hidden bg-gradient-to-br from-slate-800/90 via-[#24131a] to-[#0e121d] shrink-0">
              {!poygaImgError ? (
                <img
                  src="/images/mode_poyga.jpg"
                  alt="RacingGoo Poyga 1v1"
                  onError={() => setPoygaImgError(true)}
                  className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300 ease-out"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-rose-950/70 via-slate-900 to-[#0e121d]">
                  <Flag className="w-11 h-11 text-amber-400/45" />
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0e121d] via-[#0e121d]/20 to-transparent" />
              <span className="absolute top-2 left-2.5 sm:top-2.5 sm:left-3 inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:py-1 rounded-full bg-black/60 backdrop-blur-sm border border-amber-400/50 text-amber-300 text-[9px] sm:text-[10px] font-black tracking-[0.14em] uppercase shadow-lg">
                <Flag className="w-3 h-3" />
                <span>1 VS 1 • 2.5 KM</span>
              </span>
            </div>

            <div className="flex flex-col flex-1 justify-between p-3 sm:p-4 landscape:p-2.5 lg:landscape:p-5 pt-2 gap-2 sm:gap-3 landscape:gap-1.5 lg:landscape:gap-3.5">
              <div className="flex flex-col gap-1 sm:gap-2">
                <h3 className="text-lg sm:text-2xl landscape:text-base lg:landscape:text-[26px] font-black italic tracking-tight uppercase text-white leading-none [text-shadow:0_0_24px_rgba(249,115,22,0.42)]">
                  POYGA <span className="text-amber-400">1V1</span>
                </h3>
                <p className="text-[11px] sm:text-xs landscape:text-[10px] lg:landscape:text-[13px] text-white/75 leading-snug line-clamp-2">
                  Raqib Lamborghini bilan yonma-yon start oling va finish chizig&apos;iga birinchi yetib boring!
                </p>
                <div className="flex items-center justify-between px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-black/40 border border-white/10 backdrop-blur-sm">
                  <span className="flex items-center gap-1 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-emerald-300/90">
                    <Medal className="w-3.5 h-3.5 shrink-0" />
                    <span>G&apos;ALABALAR</span>
                  </span>
                  <span className="font-[family-name:var(--font-mono)] text-xs sm:text-sm font-extrabold text-emerald-300 tabular-nums ml-1">
                    {raceWins.toLocaleString("ru-RU")}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectMode("race")}
                className="w-full py-2.5 sm:py-3 landscape:py-2 lg:landscape:py-3 rounded-xl sm:rounded-2xl bg-gradient-to-r from-amber-500 to-rose-600 hover:brightness-110 text-white font-black italic text-sm sm:text-lg landscape:text-sm lg:landscape:text-lg tracking-wider uppercase flex items-center justify-center gap-1.5 border border-amber-200/50 shadow-[0_8px_24px_rgba(244,63,94,0.38)] hover:shadow-[0_10px_32px_rgba(249,115,22,0.58)] hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>PLAY</span>
              </button>
            </div>
          </div>

          {/* Card 3: POLITSIYADAN QOCHISH (Police Chase Mode) */}
          <div className="group relative flex flex-col justify-between rounded-2xl sm:rounded-3xl bg-[#0e121d]/94 border border-blue-500/45 hover:border-rose-400 shadow-[0_14px_40px_rgba(0,0,0,0.58),0_0_24px_rgba(59,130,246,0.16)] hover:shadow-[0_18px_50px_rgba(225,29,72,0.32)] transition-all duration-300 overflow-hidden shrink-0">
            <div className="relative w-full h-[116px] sm:h-[156px] landscape:h-[104px] lg:landscape:h-[172px] rounded-t-2xl sm:rounded-t-3xl overflow-hidden bg-gradient-to-br from-blue-950/90 via-[#1b1024] to-[#0e121d] shrink-0">
              {!policeImgError ? (
                <img
                  src="/images/mode_police.jpg"
                  alt="RacingGoo Politsiyadan Qochish"
                  onError={() => setPoliceImgError(true)}
                  className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300 ease-out"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-950/80 via-slate-900 to-rose-950/80">
                  <Siren className="w-11 h-11 text-rose-400/60" />
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0e121d] via-[#0e121d]/20 to-transparent" />
              <span className="absolute top-2 left-2.5 sm:top-2.5 sm:left-3 inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:py-1 rounded-full bg-black/65 backdrop-blur-sm border border-rose-400/55 text-white text-[9px] sm:text-[10px] font-black tracking-[0.14em] uppercase shadow-lg">
                <Siren className="w-3 h-3 text-rose-400" />
                <span>TA&apos;QIB • <span className="text-blue-300">YPX</span></span>
              </span>
            </div>

            <div className="flex flex-col flex-1 justify-between p-3 sm:p-4 landscape:p-2.5 lg:landscape:p-5 pt-2 gap-2 sm:gap-3 landscape:gap-1.5 lg:landscape:gap-3.5">
              <div className="flex flex-col gap-1 sm:gap-2">
                <h3 className="text-lg sm:text-xl landscape:text-base lg:landscape:text-[23px] font-black italic tracking-tight uppercase text-white leading-tight [text-shadow:0_0_20px_rgba(59,130,246,0.45)]">
                  POLITSIYADAN <span className="text-rose-400">QOCHISH</span>
                </h3>
                <p className="text-[11px] sm:text-xs landscape:text-[10px] lg:landscape:text-[13px] text-white/75 leading-snug line-clamp-2">
                  Politsiya Dodge mashinasidan qoching! Sirena va YPX dan qutulib eng uzoq masofani bosing.
                </p>
                <div className="flex items-center justify-between px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-black/40 border border-white/10 backdrop-blur-sm">
                  <span className="flex items-center gap-1 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-blue-300/90">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                    <span className="truncate">ENG UZOQ QOCHISH</span>
                  </span>
                  <span className="font-[family-name:var(--font-mono)] text-xs sm:text-sm font-extrabold text-blue-200 tabular-nums ml-1">
                    {policeBestDistanceM.toLocaleString("ru-RU")}m
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectMode("police")}
                className="w-full py-2.5 sm:py-3 landscape:py-2 lg:landscape:py-3 rounded-xl sm:rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-rose-600 hover:brightness-110 text-white font-black italic text-sm sm:text-lg landscape:text-sm lg:landscape:text-lg tracking-wider uppercase flex items-center justify-center gap-1.5 border border-blue-300/45 shadow-[0_8px_24px_rgba(59,130,246,0.38)] hover:shadow-[0_10px_32px_rgba(225,29,72,0.55)] hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>PLAY</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
