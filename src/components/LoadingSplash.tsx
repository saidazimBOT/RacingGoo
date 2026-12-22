"use client";

import React, { useEffect, useState } from "react";

interface LoadingSplashProps {
  isReady: boolean;
  minDurationMs?: number;
}

export default function LoadingSplash({
  isReady,
  minDurationMs = 2800,
}: LoadingSplashProps) {
  const [minElapsed, setMinElapsed] = useState(false);
  const [fading, setFading] = useState(false);
  const [unmounted, setUnmounted] = useState(false);

  // Enforce minimum display time so the 3D scene settles smoothly with zero lag spikes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setMinElapsed(true);
    }, minDurationMs);
    return () => window.clearTimeout(timer);
  }, [minDurationMs]);

  // Begin smooth fade-out once both min duration and 3D scene readiness are satisfied
  useEffect(() => {
    if (!minElapsed || !isReady || fading) return;
    setFading(true);
  }, [minElapsed, isReady, fading]);

  // Completely unmount after the 700ms fade-out completes
  useEffect(() => {
    if (!fading) return;
    const timer = window.setTimeout(() => {
      setUnmounted(true);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [fading]);

  if (unmounted) return null;

  return (
    <div
      aria-hidden={fading}
      className={`fixed inset-0 z-50 bg-[#05070b] transition-opacity duration-700 ease-out ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <img
        src="/images/loading.jpg"
        alt="RacingGoo Loading"
        draggable={false}
        className="w-full h-full object-cover select-none"
      />
    </div>
  );
}
