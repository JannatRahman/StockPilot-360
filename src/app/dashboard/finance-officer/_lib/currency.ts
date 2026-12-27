export function formatTaka(minorUnits: number): string {
  const major = minorUnits / 100;
  return `৳${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(major)}`;
}

export function formatTakaCompact(minorUnits: number): string {
  const major = minorUnits / 100;
  if (Math.abs(major) >= 1_000_000) {
    return `৳${(major / 1_000_000).toFixed(2)}M`;
  }
  if (Math.abs(major) >= 1_000) {
    return `৳${(major / 1_000).toFixed(1)}k`;
  }
  return formatTaka(minorUnits);
}

export function exportFinanceCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const escape = (cell: string | number) => {
    const str = String(cell ?? "");
    return str.includes(",") || str.includes('"') || str.includes("\n")
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  };
  const csv = [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
