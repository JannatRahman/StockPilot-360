import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "StockPilot 360 | Inventory clarity, built for growth", template: "%s | StockPilot 360" },
  description: "A clear, connected workspace for inventory, procurement, sales, and business insight.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return <html lang="en" className="h-full antialiased"><body className="min-h-full">{children}</body></html>;
}
