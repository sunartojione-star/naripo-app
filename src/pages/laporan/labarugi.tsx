import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Head from "next/head";
import { FiBarChart2, FiChevronDown, FiChevronUp } from "react-icons/fi";
import Layout from "@/components/Layout";
import {
  AccessCheck,
  Chips,
  DateRangeBar,
  EmptyBox,
  ReportBody,
  ReportHeader,
  StatCard,
  StickyPanel,
  StickyTable,
} from "@/components/ReportParts";
import { useReport, useStaffAccess } from "@/hooks/useReport";
import {
  DateRange,
  formatAmount,
  formatDMY,
  presetRange,
  rangeLabel,
} from "@/utils/reportFormat";

// Grafik cukup berat, jadi dimuat terpisah agar angka tampil lebih dulu.
const LabaRugiChart = dynamic(() => import("@/components/LabaRugiChart"), {
  ssr: false,
  loading: () => <div className="h-full animate-pulse rounded-xl bg-slate-100" />,
});

interface Column {
  key: string;
  label: string;
  /** Saldo/posisi per hari: tidak dijumlahkan, dipakai angka hari terakhir */
  balance?: boolean;
}

const GROUPS: { title: string; columns: Column[] }[] = [
  {
    title: "Penjualan & Laba",
    columns: [
      { key: "saldo_awal", label: "Penjualan" },
      { key: "omset", label: "Omset Cash" },
      { key: "uang_masuk", label: "HPP Terjual" },
      { key: "setor_kasir", label: "Keuntungan" },
      { key: "biaya_lain2", label: "Biaya Operasional" },
      { key: "pendt_lain2", label: "Pendapatan Lain" },
      { key: "saldo_akhir", label: "Gross Profit" },
      { key: "pembelian", label: "Pembelian" },
    ],
  },
  {
    title: "Saldo Akhir Hari",
    columns: [
      { key: "stok_brg", label: "Stok Barang", balance: true },
      { key: "stok_bs", label: "Stok BS", balance: true },
      { key: "stok_kupon", label: "Stok Kupon", balance: true },
      { key: "piutang", label: "Saldo Piutang", balance: true },
      { key: "saldo_hutang", label: "Saldo Hutang", balance: true },
    ],
  },
  {
    title: "BS & Kupon Pelanggan",
    columns: [
      { key: "bs_plg_dari", label: "BS Dari" },
      { key: "bs_plg_pot", label: "BS Pot" },
      { key: "kupon_plg_dari", label: "Kupon Dari" },
      { key: "kupon_plg_pot", label: "Kupon Pot" },
    ],
  },
  {
    title: "BS & Kupon Supplier",
    columns: [
      { key: "bs_sup_dari", label: "BS Dari" },
      { key: "bs_sup_pot_real", label: "BS Pot Real" },
      { key: "kupon_sup_dari", label: "Kupon Dari" },
      { key: "kupon_sup_pot_real", label: "Kupon Pot Real" },
    ],
  },
  {
    title: "Selisih",
    columns: [
      { key: "selisih", label: "Selisih" },
      { key: "selisih_omset", label: "Selisih Omset" },
    ],
  },
];

const isFilled = (value: unknown) =>
  value !== null &&
  value !== undefined &&
  value !== "" &&
  Number.isFinite(Number(value));

export default function LaporanLabaRugiPage() {
  const allowed = useStaffAccess();
  const [range, setRange] = useState<DateRange>(() => presetRange("bulan"));
  const [view, setView] = useState<"ringkas" | "lengkap">("ringkas");
  const [openDay, setOpenDay] = useState<string | null>(null);

  const report = useReport(
    allowed
      ? `/rekap-penjualan?dari=${range.dari}&sampai=${range.sampai}`
      : null,
    { method: "POST" }
  );

  useEffect(() => {
    setOpenDay(null);
  }, [range]);

  const rows = useMemo(() => {
    const seen = new Set<string>();
    return (report.data || []).filter((item) => {
      const tgl = String(item.tgl || "").slice(0, 10);
      if (!tgl || tgl < range.dari || tgl > range.sampai) return false;
      if (seen.has(tgl)) return false;
      seen.add(tgl);
      return true;
    });
  }, [report.data, range]);

  const totals = useMemo(() => {
    const byDate = [...rows].sort((a, b) =>
      String(b.tgl).localeCompare(String(a.tgl))
    );
    const result: Record<string, number | null> = {};
    for (const { columns } of GROUPS) {
      for (const { key, balance } of columns) {
        const last = byDate.find((row) => isFilled(row[key]));
        result[key] = balance
          ? last
            ? Number(last[key])
            : null
          : rows.reduce(
              (sum, row) => sum + (isFilled(row[key]) ? Number(row[key]) : 0),
              0
            );
      }
    }
    return result;
  }, [rows]);

  if (!allowed) {
    return (
      <Layout>
        <AccessCheck />
      </Layout>
    );
  }

  const ready = report.data !== null;
  const groups = view === "ringkas" ? GROUPS.slice(0, 1) : GROUPS;
  const stat = (key: string) => (ready ? formatAmount(totals[key]) : "-");

  return (
    <Layout>
      <Head>
        <title>Rekap Penjualan &amp; Laba Rugi - Naripo</title>
      </Head>
      <div className="min-h-screen bg-slate-50/70 px-2.5 pb-20 pt-2.5 sm:px-4 sm:py-6">
        <div className="space-y-3 sm:space-y-4">
          <div className="overflow-hidden rounded-t-2xl border border-b-0 border-slate-100 bg-white">
            <ReportHeader
              icon={<FiBarChart2 className="h-5 w-5" />}
              title="Rekap Penjualan & Laba Rugi"
              subtitle={`Periode ${rangeLabel(range)}`}
              busy={report.busy}
              onReload={report.reload}
            />
            <div className="p-3 pb-0 sm:p-5 sm:pb-0">
              <DateRangeBar
                range={range}
                onApply={setRange}
                onReload={report.reload}
                busy={report.busy}
                lock
              />
            </div>
          </div>

          <StickyPanel
            resetKey={`${range.dari}|${range.sampai}`}
            className="rounded-b-2xl border border-t-0 border-slate-100 bg-white p-3 shadow-md sm:px-5 sm:py-4"
          >
            <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
              <StatCard compact label="Total Penjualan" value={stat("saldo_awal")} tone="blue" />
              <StatCard compact label="Total Omset Cash" value={stat("omset")} tone="emerald" />
              <StatCard compact label="Total Keuntungan" value={stat("setor_kasir")} tone="amber" />
              <StatCard compact label="Gross Profit" value={stat("saldo_akhir")} tone="blue" />
            </div>
          </StickyPanel>

          <ReportBody report={report}>
            {() =>
              rows.length === 0 ? (
                <EmptyBox>Belum ada data pada {rangeLabel(range)}.</EmptyBox>
              ) : (
                <>
                  <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5">
                    <h2 className="mb-3 text-xs font-bold text-slate-800 sm:text-base">
                      Grafik Penjualan, Omset Cash, dan Keuntungan
                    </h2>
                    <div className="h-[240px] w-full sm:h-[340px]">
                      <LabaRugiChart rows={rows} />
                    </div>
                  </div>

                  {/* HP: satu kartu per hari */}
                  <div className="space-y-2.5 md:hidden">
                    {[
                      { id: "total", title: "TOTAL PERIODE", row: totals },
                      ...rows.map((row) => ({
                        id: String(row.tgl),
                        title: formatDMY(row.tgl),
                        row,
                      })),
                    ].map(({ id, title, row }) => {
                      const open = openDay === id;
                      return (
                        <div
                          key={id}
                          className={`rounded-xl border bg-white p-3 [contain-intrinsic-size:auto_162px] [content-visibility:auto] ${
                            id === "total" ? "border-blue-300" : "border-slate-200"
                          }`}
                        >
                          <p className="mb-1.5 border-b border-slate-100 pb-1.5 text-xs font-extrabold text-slate-800">
                            {title}
                          </p>
                          {(open ? GROUPS : [{ title: "", columns: GROUPS[0].columns.filter((c) => ["saldo_awal", "setor_kasir", "biaya_lain2", "saldo_akhir"].includes(c.key)) }]).map(
                            (group) => (
                              <div key={group.title} className="mb-1.5">
                                {group.title && (
                                  <p className="mt-2 text-[11px] font-bold text-blue-700">
                                    {group.title}
                                    {id === "total" &&
                                      group.columns[0].balance &&
                                      " (hari terakhir)"}
                                  </p>
                                )}
                                {group.columns.map((col) => (
                                  <div
                                    key={col.key}
                                    className="flex justify-between gap-3 py-0.5 text-xs"
                                  >
                                    <span className="text-slate-500">{col.label}</span>
                                    <span className="font-bold tabular-nums text-slate-800">
                                      {formatAmount(row[col.key])}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )
                          )}
                          <button
                            type="button"
                            aria-expanded={open}
                            onClick={() => setOpenDay(open ? null : id)}
                            className="flex h-9 w-full items-center justify-center gap-1 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700"
                          >
                            {open ? "Tutup Rincian" : "Lihat Rincian Lengkap"}
                            {open ? <FiChevronUp /> : <FiChevronDown />}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* PC: tabel */}
                  <div className="hidden rounded-2xl border border-slate-200 bg-white md:block">
                    <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-3">
                      <h2 className="text-sm font-bold text-slate-800">
                        Rincian per Hari
                      </h2>
                      <Chips
                        value={view}
                        onChange={setView}
                        options={[
                          { id: "ringkas", label: "Kolom utama" },
                          { id: "lengkap", label: "Semua kolom" },
                        ]}
                      />
                    </div>
                    <StickyTable>
                      <table className="w-full min-w-max border-collapse text-xs">
                        <thead className="bg-slate-100 text-slate-700">
                          {view === "lengkap" && (
                            <tr>
                              <th className="sticky left-0 z-10 border-r border-slate-200 bg-slate-100" />
                              {groups.map((group) => (
                                <th
                                  key={group.title}
                                  colSpan={group.columns.length}
                                  className="border-r border-slate-200 px-3 pt-2.5 text-center font-bold text-blue-700"
                                >
                                  {group.title}
                                </th>
                              ))}
                            </tr>
                          )}
                          <tr className="border-b border-slate-200">
                            <th className="sticky left-0 z-10 border-r border-slate-200 bg-slate-100 px-3 py-2.5 text-left font-bold">
                              Tanggal
                            </th>
                            {groups.flatMap((g) =>
                              g.columns.map((col) => (
                                <th
                                  key={col.key}
                                  className="whitespace-nowrap px-3 py-2.5 text-right font-bold"
                                >
                                  {col.label}
                                </th>
                              ))
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {rows.map((row) => (
                            <tr key={String(row.tgl)} className="hover:bg-blue-50/50">
                              <td className="sticky left-0 whitespace-nowrap border-r border-slate-200 bg-white px-3 py-2.5 font-semibold text-slate-800">
                                {formatDMY(row.tgl)}
                              </td>
                              {groups.flatMap((g) =>
                                g.columns.map((col) => (
                                  <td
                                    key={col.key}
                                    className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-700"
                                  >
                                    {formatAmount(row[col.key])}
                                  </td>
                                ))
                              )}
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                          <tr>
                            <td className="sticky left-0 whitespace-nowrap border-r border-slate-200 bg-slate-50 px-3 py-3">
                              TOTAL
                            </td>
                            {groups.flatMap((g) =>
                              g.columns.map((col) => (
                                <td
                                  key={col.key}
                                  className="whitespace-nowrap px-3 py-3 text-right tabular-nums"
                                >
                                  {formatAmount(totals[col.key])}
                                  {col.balance && (
                                    <span className="block text-[10px] font-medium text-slate-500">
                                      hari terakhir
                                    </span>
                                  )}
                                </td>
                              ))
                            )}
                          </tr>
                        </tfoot>
                      </table>
                    </StickyTable>
                  </div>

                  <p className="pt-1 text-center text-xs text-slate-500">
                    Semua {rows.length} hari sudah tampil
                  </p>
                </>
              )
            }
          </ReportBody>
        </div>
      </div>
    </Layout>
  );
}
