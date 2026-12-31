import { useDeferredValue, useMemo, useState } from "react";
import Head from "next/head";
import { FiAward } from "react-icons/fi";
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

type Filter = "semua" | "berisi";
type Sort = "nama" | "besar";

const formatNumber = (value: unknown): string =>
  value === null || value === undefined || value === ""
    ? "-"
    : toNumber(value).toLocaleString("id-ID", { maximumFractionDigits: 2 });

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
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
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
                    {/* HP: satu kartu per anggota */}
                    <ul className="space-y-2.5 md:hidden">
                      {rows.map((row, index) => (
                        <li
                          key={`${row.kd_br}-${index}`}
                          className="rounded-xl border border-slate-200 bg-white p-3 [contain-intrinsic-size:auto_190px] [content-visibility:auto]"
                        >
                          <p className="break-words text-xs font-extrabold text-slate-800">
                            {row.nama || "-"}
                          </p>
                          <p className="mb-1.5 border-b border-slate-100 pb-1.5 text-[11px] text-slate-500">
                            Kode {row.kd_br}
                          </p>
                          <dl className="grid grid-cols-2 gap-x-4">
                            {COLUMNS.map((col) => (
                              <div
                                key={col.key}
                                className="flex flex-wrap justify-between gap-x-2 py-0.5 text-[11px]"
                              >
                                <dt className="text-slate-500">{col.label}</dt>
                                <dd className="font-bold tabular-nums text-slate-800">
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
                          <tbody className="divide-y divide-slate-100">
                            {rows.map((row, index) => (
                              <tr
                                key={`${row.kd_br}-${index}`}
                                className="hover:bg-blue-50/50"
                              >
                                <td className="sticky left-0 border-r border-slate-200 bg-white px-3 py-2">
                                  <span className="block font-semibold text-slate-800">
                                    {row.nama || "-"}
                                  </span>
                                  <span className="block text-[11px] text-slate-500">
                                    {row.kd_br}
                                  </span>
                                </td>
                                {COLUMNS.map((col) => (
                                  <td
                                    key={col.key}
                                    className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-700"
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
