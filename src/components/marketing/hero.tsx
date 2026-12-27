"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import {
  getBeatAtTime,
  HERO_CINEMATIC_BEATS,
  HERO_VIDEO_DURATION_SEC,
  type CinematicBeat,
} from "./hero/workflow-timeline";

export default function Hero() {
  const videoRefs = useRef<Record<number, HTMLVideoElement | null>>({});
  const [failedVideos, setFailedVideos] = useState<Record<number, boolean>>({});
  const [activeBeat, setActiveBeat] = useState<CinematicBeat>(
    HERO_CINEMATIC_BEATS[0]
  );

  // Advance through the 5 synchronized scenes continuously
  useEffect(() => {
    let elapsed = 0;
    const interval = setInterval(() => {
      elapsed = (elapsed + 0.5) % HERO_VIDEO_DURATION_SEC;
      const nextBeat = getBeatAtTime(elapsed);
      setActiveBeat((prev) => (prev.id === nextBeat.id ? prev : nextBeat));
    }, 500);
    return () => clearInterval(interval);
  }, []);

  // Ensure the active scene's <video> starts from 0 when transitioning
  useEffect(() => {
    const activeVideo = videoRefs.current[activeBeat.id];
    if (activeVideo && !failedVideos[activeBeat.id]) {
      activeVideo.currentTime = 0;
      activeVideo.play().catch(() => null);
    }
  }, [activeBeat.id, failedVideos]);

  return (
    <section
      aria-label="StockPilot 360 Hero"
      className="relative h-[calc(100svh-5rem)] min-h-[580px] w-full overflow-hidden bg-[#1A120B] text-[#FAF8F2]"
    >
      {/* Synchronized Per-Scene Video / Photorealistic Scene Layers (Preloaded, Cross-Faded) */}
      {HERO_CINEMATIC_BEATS.map((beat) => {
        const isActive = beat.id === activeBeat.id;
        const usePosterFallback = Boolean(failedVideos[beat.id]);

        return (
          <div
            key={beat.id}
            aria-hidden={!isActive}
            className={`absolute inset-0 h-full w-full transition-opacity duration-1000 ease-in-out ${
              isActive ? "opacity-100" : "pointer-events-none opacity-0"
            }`}
          >
            {!usePosterFallback ? (
              <video
                ref={(el) => {
                  videoRefs.current[beat.id] = el;
                }}
                className="h-full w-full object-cover"
                src={beat.videoSrc}
                poster={beat.posterSrc}
                autoPlay
                muted
                loop
                playsInline
                preload="auto"
                onError={() =>
                  setFailedVideos((prev) => ({ ...prev, [beat.id]: true }))
                }
              />
            ) : (
              <div
                key={`${beat.id}-${isActive ? "active" : "idle"}`}
                role="img"
                aria-label={beat.headline}
                className={`h-full w-full bg-cover bg-center ${
                  isActive ? beat.motionClass : ""
                }`}
                style={{ backgroundImage: `url('${beat.posterSrc}')` }}
              />
            )}
          </div>
        );
      })}

      {/* Subtle Cinematic Vignette for Typography Readability */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1A120B]/85 via-[#1A120B]/25 to-[#1A120B]/35" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#1A120B]/55 via-transparent to-transparent" />

      {/* Synchronized Cinematic Typography Overlay (Preserved Design) */}
      {activeBeat.isFinalFrame ? (
        <div className="relative z-10 mx-auto flex h-full max-w-4xl flex-col items-center justify-center px-6 text-center sm:px-10">
          <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#D5CEA3]">
            StockPilot 360
          </p>

          <h1 className="mt-4 text-4xl font-bold leading-[1.08] tracking-tight text-[#FAF8F2] drop-shadow-lg sm:text-5xl lg:text-6xl">
            {activeBeat.headline}
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#E5E5CB]/90 sm:text-lg">
            {activeBeat.subheadline}
          </p>

          <div className="mt-8 flex flex-col gap-3.5 sm:flex-row">
            <Link
              href="/register"
              className="group inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#D5CEA3] px-7 py-3.5 text-sm font-semibold text-[#1A120B] shadow-xl transition hover:-translate-y-0.5 hover:bg-[#FAF8F2]"
            >
              Get Started
              <ArrowRight
                size={16}
                className="transition-transform group-hover:translate-x-1"
              />
            </Link>

            <Link
              href="/features"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#D5CEA3]/55 bg-[#1A120B]/60 px-7 py-3.5 text-sm font-semibold text-[#FAF8F2] backdrop-blur-md transition hover:border-[#D5CEA3] hover:bg-[#3C2A21]/80"
            >
              Explore Features
              <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
      ) : (
        <div className="relative z-10 mx-auto flex h-full max-w-7xl flex-col justify-end px-6 pb-14 sm:px-10 sm:pb-16 lg:px-12 lg:pb-20">
          <div key={activeBeat.id} className="max-w-2xl">
            <h1 className="text-3xl font-bold leading-[1.1] tracking-tight text-[#FAF8F2] drop-shadow-lg sm:text-5xl lg:text-[54px]">
              {activeBeat.headline}
            </h1>
            <p className="mt-3.5 max-w-xl text-sm leading-relaxed text-[#E5E5CB]/90 drop-shadow-sm sm:text-base lg:text-lg">
              {activeBeat.subheadline}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-[#D5CEA3] px-5 py-2.5 text-xs font-semibold text-[#1A120B] shadow-lg transition hover:bg-[#FAF8F2] sm:text-sm"
              >
                Get Started
                <ArrowRight size={15} />
              </Link>
              <Link
                href="/features"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5CEA3]/45 bg-[#1A120B]/55 px-5 py-2.5 text-xs font-semibold text-[#FAF8F2] backdrop-blur-md transition hover:border-[#D5CEA3] sm:text-sm"
              >
                Explore Features
                <ArrowUpRight size={15} />
              </Link>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
