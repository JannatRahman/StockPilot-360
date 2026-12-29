"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "framer-motion";

/**
 * Global Framer Motion configuration for all StockPilot 360 dashboards.
 * Respects the user's OS `prefers-reduced-motion` setting automatically.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
