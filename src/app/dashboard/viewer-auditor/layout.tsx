import type { ReactNode } from "react";

export default function ViewerAuditorLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <div className="min-h-screen bg-[#E5E5CB]/45 text-[#1A120B] dark:bg-[#1A120B] dark:text-[#E5E5CB]">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {children}
      </div>
    </div>
  );
}
