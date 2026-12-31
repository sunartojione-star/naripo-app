import { useDeferredValue, useMemo, useState } from "react";
import Head from "next/head";
import { FiAward, FiPrinter } from "react-icons/fi";
import Layout from "@/components/Layout";
import {
  AccessCheck,
  Chips,
  DateRangeBar,
  EmptyBox,
  Notice,
  ReportBody,
  ReportHeader,
  SearchBox,
  StatCard,
  StickyPanel,
  StickyTable,
} from "@/components/ReportParts";
import { useReport, useStaffAccess } from "@/hooks/useReport";
import {
  DateRange,
  presetRange,
  rangeLabel,
  toNumber,
} from "@/utils/reportFormat";

interface Column {
  key: string;
  label: string;
  /** false = tidak masuk akal dijumlahkan */
  sum?: boolean;
}

// Arti kolom lap_untung_br menurut stored procedure INSENTIF_ALL_ANGGOTA_NEW;
// nama kolom di databasenya tidak menggambarkan isinya.
const COLUMNS: Column[] = [
  { key: "n_agg", label: "Omset Bruto" },
  { key: "n_to", label: "Rata-rata Hutang", sum: false },
  { key: "sembako", label: "Sembako" },
  { key: "n_nonagg", label: "Omset Net" },
  { key: "untung", label: "Insentif Kotor" },
  { key: "n_royan", label: "ZIS" },
  { key: "n_cab", label: "Insentif Bersih" },
  { key: "n_boman", label: "Saldo Hutang" },
  { key: "qty_royan", label: "Kupon" },
  { key: "qty_cab", label: "BS" },
  { key: "p_non", label: "Kekurangan Omset", sum: false },
];

/** Server tidak mengirim sembako (p_cab); net = bruto - rata-rata hutang - sembako. */
const withSembako = (row: any) => ({
  ...row,
  sembako:
    row.p_cab ?? toNumber(row.n_agg) - toNumber(row.n_to) - toNumber(row.n_nonagg),
});

/**
 * Warna baris menurut omset net, dari yang terkecil. `rate` hanya keterangan;
 * insentifnya sendiri dihitung server dari tabel setting.
 */
const LEVELS = [
  {
    id: "merah",
    label: "0 s/d di bawah 70 juta",
    rate: "0%",
    match: (net: number) => net < 70_000_000,
    print: "#fca5a5",
    badge: "bg-red-300 text-red-950",
    row: "bg-red-300 text-red-950 hover:bg-red-400",
    card: "border-red-500 bg-red-300 text-red-950",
  },
  {
    id: "hijau",
    label: "70.000.000 s/d 200.000.000",
    rate: "0,30%",
    match: (net: number) => net <= 200_000_000,
    print: "#86efac",
    badge: "bg-green-300 text-green-950",
    row: "bg-green-300 text-green-950 hover:bg-green-400",
    card: "border-green-500 bg-green-300 text-green-950",
  },
  {
    id: "kuning",
    label: "200.000.001 s/d 400.000.000",
    rate: "0,50%",
    match: (net: number) => net <= 400_000_000,
    print: "#fde047",
    badge: "bg-yellow-300 text-yellow-950",
    row: "bg-yellow-300 text-yellow-950 hover:bg-yellow-400",
    card: "border-yellow-500 bg-yellow-300 text-yellow-950",
  },
  {
    id: "biru",
    label: "400.000.001 ke atas",
    rate: "0,75%",
    match: () => true,
    print: "#93c5fd",
    badge: "bg-blue-300 text-blue-950",
    row: "bg-blue-300 text-blue-950 hover:bg-blue-400",
    card: "border-blue-500 bg-blue-300 text-blue-950",
  },
];
const levelOf = (row: any) => {
  const net = toNumber(row.n_nonagg);
  return LEVELS.find((level) => level.match(net)) || LEVELS[0];
};
const countLevel = (rows: any[], id: string) =>
  rows.filter((row) => levelOf(row).id === id).length;

type Filter = "semua" | "berisi";
type Sort = "nama" | "besar";

const formatNumber = (value: unknown): string =>
  value === null || value === undefined || value === ""
    ? "-"
    : toNumber(value).toLocaleString("id-ID", { maximumFractionDigits: 2 });

const escapeHtml = (value: unknown): string =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const PRINT_FRAME_ID = "print-insentif-anggota";

/** Buka jendela cetak; di sana pengguna memilih "Simpan sebagai PDF". */
function printReport(
  rows: any[],
  totals: Record<string, number>,
  jenis: string,
  range: DateRange,
  note: string
) {
  const title = `Omset Insentif ${jenis} ${range.dari} sd ${range.sampai}`;
  const body = rows
    .map(
      (row, index) => `<tr class="${levelOf(row).id}">
        <td class="no">${index + 1}</td>
        <td class="nama">${escapeHtml(row.nama || "-")}<small>${escapeHtml(row.kd_br)}</small></td>
        ${COLUMNS.map((col) => `<td>${formatNumber(row[col.key])}</td>`).join("")}
      </tr>`
    )
    .join("");
  const html = `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8" /><title>${escapeHtml(title)}</title>
<style>
  @page { size: A4 landscape; margin: 8mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 8px; color: #0f172a; }
  h1 { margin: 0 0 3px; font-size: 14px; }
  p { margin: 0 0 3px; font-size: 9px; }
  .ket span { display: inline-block; margin-right: 6px; padding: 3px 8px; font-weight: bold; }
  table { width: 100%; margin-top: 6px; border-collapse: collapse; }
  th, td { border: 1px solid #64748b; padding: 3px 4px; text-align: right; white-space: nowrap; }
  th { background: #1e3a8a; color: #fff; white-space: normal; }
  th.nama, td.nama { text-align: left; white-space: normal; }
  td.nama { font-weight: bold; }
  td.nama small { display: block; font-size: 7px; font-weight: normal; }
  .no { text-align: center; }
  tr { break-inside: avoid; }
  ${LEVELS.map((level) => `.${level.id} { background: ${level.print}; }`).join("\n  ")}
  .total td { background: #e2e8f0; font-weight: bold; }
</style></head><body>
  <h1>Omset Insentif Anggota</h1>
  <p>Periode ${rangeLabel(range)} &nbsp;|&nbsp; Jenis: ${escapeHtml(jenis)} &nbsp;|&nbsp; ${rows.length} anggota${escapeHtml(note)}</p>
  <p><b>Keterangan omset net:</b></p><p class="ket">${LEVELS.map((level) => `<span class="${level.id}">${level.label}<br />Insentif ${level.rate} &nbsp;|&nbsp; ${countLevel(rows, level.id)} anggota</span>`).join("")}</p>
  <table>
    <thead><tr><th class="no">No</th><th class="nama">Anggota</th>${COLUMNS.map((col) => `<th>${col.label}</th>`).join("")}</tr></thead>
    <tbody>${body}
      <tr class="total"><td></td><td class="nama">TOTAL</td>${COLUMNS.map((col) => `<td>${col.sum === false ? "" : formatNumber(totals[col.key])}</td>`).join("")}</tr>
    </tbody>
  </table>
</body></html>`;

  // Bingkai lama baru dibuang di cetakan berikutnya: di HP, jendela cetak masih
  // membacanya setelah print() selesai.
  document.getElementById(PRINT_FRAME_ID)?.remove();
  const frame = document.createElement("iframe");
  frame.id = PRINT_FRAME_ID;
  frame.style.cssText =
    "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  frame.onload = () => {
    const pageTitle = document.title;
    document.title = title; // dipakai browser sebagai nama file PDF
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => {
      document.title = pageTitle;
    }, 1000);
  };
  frame.srcdoc = html;
  document.body.appendChild(frame);
}

export default function InsentifAnggotaPage() {
  const allowed = useStaffAccess(false);
  const [range, setRange] = useState<DateRange>(() => presetRange("bulan"));
  // Wajib dipilih: tanpa jenis, server tidak menghitung siapa pun. Server juga
  // mengisi ulang tabel laporannya, jadi tidak dihitung saat halaman dibuka.
  const [jenis, setJenis] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("semua");
  const [sort, setSort] = useState<Sort>("nama");
  const query = useDeferredValue(search.trim().toLowerCase());

  const params = new URLSearchParams({ ...range, jenis_cus: jenis });
  const report = useReport(
    allowed && jenis ? `/insentif/hitung?${params}` : null,
    { method: "POST" }
  );
  const busy = jenis !== "" && report.busy;

  // Pilihan jenis diambil dari data pelanggan
  const customers = useReport(allowed ? "/lap-piutang" : null);
  const jenisOptions = useMemo(
    () =>
      Array.from(
        new Set(
          (customers.data || [])
            .map((item) => String(item.status_2 || "").trim())
            .filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b, "id")),
    [customers.data]
  );

  const rows = useMemo(() => {
    const list = (report.data || []).map(withSembako).filter(
      (item) =>
        (filter === "semua" || toNumber(item.n_agg) !== 0) &&
        (!query ||
          [item.nama, item.kd_br].some((v) =>
            String(v || "").toLowerCase().includes(query)
          ))
    );
    return list.sort((a, b) =>
      sort === "besar"
        ? toNumber(b.n_agg) - toNumber(a.n_agg)
        : String(a.nama || "").localeCompare(String(b.nama || ""), "id")
    );
  }, [report.data, query, filter, sort]);

  const totals = useMemo(() => {
    const result: Record<string, number> = {};
    for (const { key, sum } of COLUMNS) {
      if (sum === false) continue;
      result[key] = rows.reduce((total, row) => total + toNumber(row[key]), 0);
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
  const stat = (key: string) => (ready ? formatNumber(totals[key]) : "-");

  return (
    <Layout>
      <Head>
        <title>Omset Insentif Anggota - Naripo</title>
      </Head>
      <div className="min-h-screen bg-slate-50/70 px-2.5 pb-20 pt-2.5 sm:px-4 sm:py-6">
        <div className="space-y-3 sm:space-y-4">
          <div className="overflow-hidden rounded-t-2xl border border-b-0 border-slate-100 bg-white">
            <ReportHeader
              icon={<FiAward className="h-5 w-5" />}
              title="Omset Insentif Anggota"
              subtitle={`Periode ${rangeLabel(range)}`}
              busy={busy}
              onReload={jenis ? report.reload : undefined}
            />
            <div className="p-3 pb-0 sm:p-5 sm:pb-0">
              <DateRangeBar
                range={range}
                onApply={setRange}
                onReload={report.reload}
                busy={busy}
                lock
              >
                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold text-slate-700">
                    Jenis Pelanggan
                  </span>
                  <select
                    value={jenis}
                    disabled={busy}
                    onChange={(e) => setJenis(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60 sm:text-sm"
                  >
                    <option value="" disabled>
                      {customers.data === null && !customers.error
                        ? "Memuat jenis..."
                        : "Pilih jenis pelanggan"}
                    </option>
                    {jenisOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                {customers.data === null && customers.error && (
                  <Notice onRetry={customers.reload}>
                    Daftar jenis pelanggan gagal dimuat.
                  </Notice>
                )}
              </DateRangeBar>
            </div>
          </div>

          <StickyPanel
            resetKey={`${range.dari}|${range.sampai}|${jenis}|${query}|${filter}|${sort}`}
            className="rounded-b-2xl border border-t-0 border-slate-100 bg-white p-3 shadow-md sm:px-5 sm:py-4"
          >
            <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
              <StatCard compact label="Total Omset Bruto" value={stat("n_agg")} tone="blue" />
              <StatCard compact label="Total Omset Net" value={stat("n_nonagg")} tone="amber" />
              <StatCard compact label="Total Insentif Bersih" value={stat("n_cab")} tone="emerald" />
              <StatCard
                compact
                label="Jumlah Anggota"
                value={ready ? rows.length.toLocaleString("id-ID") : "-"}
              />
            </div>
            {ready && (
              <>
                <SearchBox
                  value={search}
                  onChange={setSearch}
                  placeholder="Cari nama atau kode anggota"
                />
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  <Chips
                    value={filter}
                    onChange={setFilter}
                    options={[
                      { id: "semua", label: "Semua" },
                      { id: "berisi", label: "Ada omset" },
                    ]}
                  />
                  <Chips
                    value={sort}
                    onChange={setSort}
                    options={[
                      { id: "nama", label: "Nama A–Z" },
                      { id: "besar", label: "Omset terbesar" },
                    ]}
                  />
                  <button
                    type="button"
                    disabled={rows.length === 0 || busy}
                    onClick={() =>
                      printReport(
                        rows,
                        totals,
                        jenis,
                        range,
                        `${filter === "berisi" ? " yang ada omset" : ""}${
                          query ? ` (pencarian: ${search.trim()})` : ""
                        }`
                      )
                    }
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-slate-800 px-4 text-[11px] font-bold text-white transition hover:bg-slate-900 disabled:opacity-50 sm:ml-auto sm:text-xs"
                  >
                    <FiPrinter className="h-3.5 w-3.5" />
                    Cetak / PDF
                  </button>
                </div>
              </>
            )}
          </StickyPanel>

          {!jenis ? (
            <EmptyBox>
              Pilih jenis pelanggan untuk mulai menghitung.
            </EmptyBox>
          ) : (
            <ReportBody report={report}>
              {() =>
                rows.length === 0 ? (
                  <EmptyBox>
                    {query
                      ? `Anggota "${search}" tidak ditemukan.`
                      : `Belum ada data ${jenis} pada ${rangeLabel(range)}.`}
                  </EmptyBox>
                ) : (
                  <>
                    <div>
                      <p className="mb-1.5 text-[11px] font-bold text-slate-600 sm:text-xs">
                        Keterangan omset net
                      </p>
                      <ul className="grid grid-cols-2 gap-2 text-[11px] sm:text-xs lg:grid-cols-4">
                        {LEVELS.map((level) => (
                          <li
                            key={level.id}
                            className={`rounded-lg px-2.5 py-1.5 ${level.badge}`}
                          >
                            <span className="block font-semibold">
                              {level.label}
                            </span>
                            <span className="block font-extrabold">
                              Insentif {level.rate}
                            </span>
                            <span className="block">
                              {countLevel(rows, level.id)} anggota
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* HP: satu kartu per anggota */}
                    <ul className="space-y-2.5 md:hidden">
                      {rows.map((row, index) => (
                        <li
                          key={`${row.kd_br}-${index}`}
                          className={`rounded-xl border p-3 [contain-intrinsic-size:auto_190px] [content-visibility:auto] ${levelOf(row).card}`}
                        >
                          <p className="break-words text-xs font-extrabold">
                            {row.nama || "-"}
                          </p>
                          <p className="mb-1.5 border-b border-black/15 pb-1.5 text-[11px]">
                            Kode {row.kd_br}
                          </p>
                          <dl className="grid grid-cols-2 gap-x-4">
                            {COLUMNS.map((col) => (
                              <div
                                key={col.key}
                                className="flex flex-wrap justify-between gap-x-2 py-0.5 text-[11px]"
                              >
                                <dt>{col.label}</dt>
                                <dd className="font-bold tabular-nums">
                                  {formatNumber(row[col.key])}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </li>
                      ))}
                    </ul>

                    {/* PC: tabel */}
                    <div className="hidden rounded-2xl border border-slate-200 bg-white md:block">
                      <StickyTable>
                        <table className="w-full min-w-max border-collapse text-xs">
                          <thead className="bg-slate-100 text-slate-700">
                            <tr className="border-b border-slate-200">
                              <th className="sticky left-0 z-10 border-r border-slate-200 bg-slate-100 px-3 py-2.5 text-left font-bold">
                                Anggota
                              </th>
                              {COLUMNS.map((col) => (
                                <th
                                  key={col.key}
                                  className="whitespace-nowrap px-3 py-2.5 text-right font-bold"
                                >
                                  {col.label}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white">
                            {rows.map((row, index) => (
                              <tr
                                key={`${row.kd_br}-${index}`}
                                className={levelOf(row).row}
                              >
                                <td className="sticky left-0 border-r border-white/60 bg-inherit px-3 py-2">
                                  <span className="block font-bold">
                                    {row.nama || "-"}
                                  </span>
                                  <span className="block text-[11px]">
                                    {row.kd_br}
                                  </span>
                                </td>
                                {COLUMNS.map((col) => (
                                  <td
                                    key={col.key}
                                    className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums"
                                  >
                                    {formatNumber(row[col.key])}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                          <tfoot className="border-t-2 border-slate-300 bg-slate-50 font-extrabold text-slate-900">
                            <tr>
                              <td className="sticky left-0 border-r border-slate-200 bg-slate-50 px-3 py-2.5">
                                TOTAL
                              </td>
                              {COLUMNS.map((col) => (
                                <td
                                  key={col.key}
                                  className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums"
                                >
                                  {col.sum === false
                                    ? ""
                                    : formatNumber(totals[col.key])}
                                </td>
                              ))}
                            </tr>
                          </tfoot>
                        </table>
                      </StickyTable>
                    </div>
                  </>
                )
              }
            </ReportBody>
          )}
        </div>
      </div>
    </Layout>
  );
}
