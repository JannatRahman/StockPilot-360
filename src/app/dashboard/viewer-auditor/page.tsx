export default function Page() {
  return (
    <main className="sp-card-surface rounded-2xl border border-[#D5CEA3]/75 bg-gradient-to-b from-white to-[#FAF8F2] p-6 dark:border-[#4A382C] dark:from-[#2B2019] dark:to-[#241A14]">
      <div className="flex flex-wrap items-center gap-2.5">
        <h1 className="text-xl font-semibold tracking-tight text-[#1A120B] dark:text-[#F8F5ED] sm:text-2xl">
          Viewer Auditor
        </h1>
        <span className="inline-flex items-center rounded-full border border-[#D5CEA3] bg-[#EFEBD6] px-2.5 py-0.5 text-xs font-medium text-[#3C2A21] dark:border-[#4A382C] dark:bg-[#33261E] dark:text-[#D5CEA3]">
          Read-Only Role
        </span>
      </div>
      <p className="mt-2 text-sm text-[#6E5D53] dark:text-[#BDB5AA]">
        Page scaffold. Feature implementation is pending.
      </p>
    </main>
  );
}
