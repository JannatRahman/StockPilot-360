export interface CinematicBeat {
  id: number;
  startSec: number;
  endSec: number;
  headline: string;
  subheadline: string;
  videoSrc: string;
  posterSrc: string;
  motionClass: "sp-scene-motion-in" | "sp-scene-motion-pan";
  isFinalFrame?: boolean;
}

export const HERO_VIDEO_DURATION_SEC = 28;

export const HERO_CINEMATIC_BEATS: CinematicBeat[] = [
  {
    id: 1,
    startSec: 0,
    endSec: 5.0,
    headline: "Every Order. Under Control.",
    subheadline:
      "Keep your sales and inventory operations connected with StockPilot 360.",
    videoSrc: "/videos/scene-1-orders.mp4",
    posterSrc: "/images/landing/scene-1-orders.jpg",
    motionClass: "sp-scene-motion-in",
  },
  {
    id: 2,
    startSec: 5.0,
    endSec: 10.5,
    headline: "Fulfillment Without the Complexity.",
    subheadline:
      "Manage orders, products, and packing workflows without losing track of inventory.",
    videoSrc: "/videos/scene-2-packing.mp4",
    posterSrc: "/images/landing/scene-2-packing.jpg",
    motionClass: "sp-scene-motion-pan",
  },
  {
    id: 3,
    startSec: 10.5,
    endSec: 16.0,
    headline: "From Warehouse to Delivery.",
    subheadline:
      "Coordinate loading dock handoffs and outbound shipments from one platform.",
    videoSrc: "/videos/scene-3-delivery.mp4",
    posterSrc: "/images/landing/scene-3-delivery.jpg",
    motionClass: "sp-scene-motion-pan",
  },
  {
    id: 4,
    startSec: 16.0,
    endSec: 21.5,
    headline: "Your Entire Warehouse. One Intelligent Platform.",
    subheadline:
      "Organize stock, guide warehouse teams, and monitor inventory in real time.",
    videoSrc: "/videos/scene-4-warehouse.mp4",
    posterSrc: "/images/landing/scene-4-warehouse.jpg",
    motionClass: "sp-scene-motion-in",
  },
  {
    id: 5,
    startSec: 21.5,
    endSec: 28.0,
    headline: "Take Control of Your Entire Inventory Workflow.",
    subheadline:
      "Manage inventory, orders, warehouses, and business operations from one powerful platform.",
    videoSrc: "/videos/scene-5-inventory.mp4",
    posterSrc: "/images/landing/scene-5-inventory.jpg",
    motionClass: "sp-scene-motion-in",
    isFinalFrame: true,
  },
];

export function getBeatAtTime(seconds: number): CinematicBeat {
  const t =
    ((seconds % HERO_VIDEO_DURATION_SEC) + HERO_VIDEO_DURATION_SEC) %
    HERO_VIDEO_DURATION_SEC;
  return (
    HERO_CINEMATIC_BEATS.find((b) => t >= b.startSec && t < b.endSec) ??
    HERO_CINEMATIC_BEATS[0]
  );
}
