// Format angka & tanggal untuk halaman laporan.

export const toNumber = (value: unknown): number => {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
};

export const formatAmount = (value: unknown): string => {
  if (value === null || value === undefined || value === "") return "-";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return String(value);
  const text = Math.abs(amount).toLocaleString("id-ID", {
    maximumFractionDigits: 2,
  });
  return `${amount < 0 ? "-" : ""}Rp ${text}`;
};

export const toYMD = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const formatDMY = (value: unknown): string => {
  const clean = String(value || "").slice(0, 10);
  const [y, m, d] = clean.split("-");
  return y && m && d ? `${d}/${m}/${y}` : clean || "-";
};

export interface DateRange {
  dari: string;
  sampai: string;
}

export type RangePreset = "hari" | "7hari" | "bulan" | "bulanlalu" | "tahun";

export const PRESET_LABEL: Record<RangePreset, string> = {
  hari: "Hari ini",
  "7hari": "7 hari",
  bulan: "Bulan ini",
  bulanlalu: "Bulan lalu",
  tahun: "Tahun ini",
};

export const presetRange = (preset: RangePreset): DateRange => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = toYMD(now);
  switch (preset) {
    case "hari":
      return { dari: today, sampai: today };
    case "7hari":
      return { dari: toYMD(new Date(y, m, now.getDate() - 6)), sampai: today };
    case "bulanlalu":
      return {
        dari: toYMD(new Date(y, m - 1, 1)),
        sampai: toYMD(new Date(y, m, 0)),
      };
    case "tahun":
      return { dari: `${y}-01-01`, sampai: today };
    default:
      return { dari: toYMD(new Date(y, m, 1)), sampai: today };
  }
};

export const rangeLabel = ({ dari, sampai }: DateRange): string =>
  dari === sampai ? formatDMY(dari) : `${formatDMY(dari)} – ${formatDMY(sampai)}`;
