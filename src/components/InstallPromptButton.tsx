"use client";

import React, { useEffect, useState } from "react";
import { Download, ExternalLink, PlusSquare, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export interface InstallPromptButtonProps {
  /** Compact corner badge on Start Screen vs full-width row inside SettingsModal */
  variant?: "compact" | "modal";
}

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const standaloneMQ =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.matchMedia?.("(display-mode: fullscreen)").matches ||
    false;
  const iosStandalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return Boolean(standaloneMQ || iosStandalone);
}

function detectIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isIPhonePadPod = /iPad|iPhone|iPod/.test(ua);
  const isIPadOS = navigator.platform === "MacIntel" && (navigator.maxTouchPoints ?? 0) > 1;
  return isIPhonePadPod || isIPadOS;
}

function detectInIframe(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export default function InstallPromptButton({
  variant = "compact",
}: InstallPromptButtonProps) {
  const [mounted, setMounted] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [standaloneUrl, setStandaloneUrl] = useState("/");

  useEffect(() => {
    setMounted(true);
    setIsStandalone(detectStandalone());
    setIsIOS(detectIOS());
    setIsInIframe(detectInIframe());
    setStandaloneUrl(window.location.href);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
      setIosGuideOpen(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (!mounted || isStandalone) {
    if (variant === "modal" && mounted && isStandalone) {
      return (
        <div className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold">
          <span>Ilova allaqachon o&apos;rnatilgan</span>
        </div>
      );
    }
    return null;
  }

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setIsStandalone(true);
        }
      } catch {
        // ignore prompt errors
      } finally {
        setDeferredPrompt(null);
      }
      return;
    }
    if (isIOS) {
      setIosGuideOpen(true);
    }
  };

  // Case 1: Inside Blobex (or any) iframe — browser blocks direct iframe installs
  if (isInIframe) {
    if (variant === "modal") {
      return (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-400/30 p-3 flex flex-col gap-2">
          <p className="text-[11px] font-medium text-amber-100/90 leading-snug">
            Ilovani o&apos;rnatish uchun o&apos;yinni alohida oynada oching
          </p>
          <a
            href={standaloneUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-black italic text-xs tracking-wider uppercase flex items-center justify-center gap-2 hover:brightness-110 active:scale-95 transition"
          >
            <ExternalLink className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>ALOHIDA OCHISH</span>
          </a>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-start gap-1 max-w-[205px]">
        <a
          href={standaloneUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/50 backdrop-blur-md border border-amber-400/55 text-amber-200 hover:bg-amber-500 hover:text-slate-950 hover:border-amber-200 text-[11px] font-black italic tracking-wider uppercase shadow-xl transition active:scale-95"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          <span>ALOHIDA OCHISH</span>
        </a>
        <span className="text-[9px] leading-tight font-medium text-white/75 drop-shadow">
          Ilovani o&apos;rnatish uchun o&apos;yinni alohida oynada oching
        </span>
      </div>
    );
  }

  // Case 2: Hide button on compact corner if neither prompt nor iOS is available
  const canAction = Boolean(deferredPrompt) || isIOS;
  if (!canAction) {
    if (variant === "modal") {
      return (
        <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-[11px] text-white/65 text-center leading-snug">
          Brauzer menyusi orqali{" "}
          <span className="text-white font-semibold">&ldquo;Bosh ekranga qo&apos;shish&rdquo;</span>{" "}
          tanlab o&apos;rnatishingiz mumkin.
        </div>
      );
    }
    return null;
  }

  return (
    <>
      {variant === "modal" ? (
        <button
          type="button"
          onClick={handleInstallClick}
          className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#ff8c42] via-[#ff6b6b] to-[#c04dff] text-white font-black italic text-xs tracking-wider uppercase flex items-center justify-center gap-2 border border-white/25 shadow-[0_6px_24px_rgba(255,107,107,0.35)] hover:brightness-110 active:scale-95 transition cursor-pointer"
        >
          <Download className="w-4 h-4 stroke-[2.5]" />
          <span>O&apos;RNATISH</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleInstallClick}
          aria-label="Ilovani o'rnatish"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/50 backdrop-blur-md border border-orange-400/60 text-orange-200 hover:bg-gradient-to-r hover:from-amber-400 hover:to-pink-500 hover:text-slate-950 hover:border-white text-[11px] font-black italic tracking-wider uppercase shadow-[0_4px_20px_rgba(255,130,66,0.28)] transition-all duration-200 active:scale-95 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>O&apos;RNATISH</span>
        </button>
      )}

      {/* Sleek 2-Step iOS Safari Install Guide Modal */}
      {iosGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="iOS Safari o'rnatish yo'riqnomasi"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setIosGuideOpen(false)}
        >
          <div
            className="w-full max-w-xs rounded-3xl bg-[#0d1222]/95 border border-white/15 p-5 shadow-2xl flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black italic tracking-wide text-white uppercase">
                iPhone / iPad ga o&apos;rnatish
              </h3>
              <button
                type="button"
                onClick={() => setIosGuideOpen(false)}
                aria-label="Yopish"
                className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-white/75 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-slate-200">
              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/5 border border-white/10">
                <span className="shrink-0 w-6 h-6 rounded-lg bg-[#00a2ff]/25 border border-[#00a2ff]/45 flex items-center justify-center text-[#7dd3fc] font-black">
                  1
                </span>
                <p className="leading-snug">
                  Pastdagi <strong className="text-white">Ulashish</strong> (
                  <Share className="inline w-3.5 h-3.5 -mt-0.5 text-[#38bdf8]" /> Share)
                  tugmasini bosing.
                </p>
              </div>
              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/5 border border-white/10">
                <span className="shrink-0 w-6 h-6 rounded-lg bg-amber-500/25 border border-amber-400/45 flex items-center justify-center text-amber-200 font-black">
                  2
                </span>
                <p className="leading-snug">
                  <strong className="text-white">Bosh ekranga qo&apos;shish</strong> (
                  <PlusSquare className="inline w-3.5 h-3.5 -mt-0.5 text-amber-300" /> Add to
                  Home Screen) ni tanlang.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIosGuideOpen(false)}
              className="w-full py-2.5 rounded-xl bg-white text-slate-950 font-black italic text-xs uppercase tracking-wider hover:bg-[#00a2ff] hover:text-white transition cursor-pointer"
            >
              Tushunarli
            </button>
          </div>
        </div>
      )}
    </>
  );
}
