import type { Metadata } from "next";
import type { ReactNode } from "react";
import { FinanceShell } from "@/components/dashboards/finance-officer/finance-shell";

export const metadata: Metadata = {
  title: {
    default: "Finance Officer",
    template: "%s | Finance Officer | StockPilot 360",
  },
  description:
    "FIFO vs WAC COGS calculator, inventory valuation, profitability, supplier payables, and financial reporting.",
};

export default function FinanceOfficerLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <FinanceShell>{children}</FinanceShell>;
}
