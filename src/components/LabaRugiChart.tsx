import {
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from "chart.js";
import { Line } from "react-chartjs-2";
import { formatAmount, formatDMY } from "@/utils/reportFormat";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend
);

const compact = (value: number) => {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  const short = (n: number) => n.toFixed(1).replace(/\.0$/, "").replace(".", ",");
  if (abs >= 1_000_000_000) return `${sign}Rp ${short(abs / 1_000_000_000)} M`;
  if (abs >= 1_000_000) return `${sign}Rp ${short(abs / 1_000_000)} jt`;
  if (abs >= 1_000) return `${sign}Rp ${(abs / 1_000).toFixed(0)} rb`;
  return `${sign}Rp ${abs}`;
};

const SERIES = [
  { key: "saldo_awal", label: "Penjualan", color: "#06b6d4" },
  { key: "omset", label: "Omset Cash", color: "#10b981" },
  { key: "setor_kasir", label: "Keuntungan", color: "#f59e0b" },
];

const options = {
  responsive: true,
  maintainAspectRatio: false,
  animation: false as const,
  interaction: { mode: "index" as const, intersect: false },
  plugins: {
    legend: {
      position: "top" as const,
      labels: { boxWidth: 12, font: { size: 11 } },
    },
    tooltip: {
      callbacks: {
        label: (ctx: any) =>
          `${ctx.dataset.label}: ${formatAmount(Number(ctx.raw) || 0)}`,
      },
    },
  },
  scales: {
    x: { ticks: { maxRotation: 45, font: { size: 10 } } },
    y: {
      beginAtZero: true,
      ticks: {
        font: { size: 10 },
        callback: (value: any) => compact(Number(value)),
      },
    },
  },
};

export default function LabaRugiChart({ rows }: { rows: any[] }) {
  return (
    <Line
      options={options}
      data={{
        labels: rows.map((row) => formatDMY(row.tgl)),
        datasets: SERIES.map((s) => ({
          label: s.label,
          data: rows.map((row) => Number(row[s.key]) || 0),
          borderColor: s.color,
          backgroundColor: s.color,
          pointRadius: 3,
          pointHoverRadius: 6,
        })),
      }}
    />
  );
}
