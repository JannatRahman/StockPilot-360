import type { ReactNode } from "react";
import { FinanceProvider } from "./_components/FinanceContext";
import { FinanceShell } from "./_components/FinanceShell";

export default function FinanceOfficerLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <FinanceProvider>
      <FinanceShell>{children}</FinanceShell>
    </FinanceProvider>
  );
}
