import { useDeferredValue, useMemo, useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { FiFileText } from "react-icons/fi";
import Layout from "@/components/Layout";
import {
  AccessCheck,
  Chips,
  EmptyBox,
  ReportBody,
  ReportHeader,
  SearchBox,
  StatCard,
  StickyPanel,
  StickyTable,
} from "@/components/ReportParts";
import {
  pickRows,
  requestJson,
  useReport,
  useStaffAccess,
} from "@/hooks/useReport";
import { formatAmount, formatDMY, toNumber } from "@/utils/reportFormat";

const LIST_PATH = "/laporan/hutangsupplier";

/**
 * Kode supplier bisa berisi garis miring (mis. "SNS/GARUDA"). Server membacanya
 * sebagai pemisah alamat (404), jadi dicoba lagi dengan sandi ganda.
 */
async function fetchInvoices(kdSp: string, signal: AbortSignal) {
  const code = encodeURIComponent(kdSp);
  const get = async (part: string) =>
    pickRows(await requestJson(`/hutang-supplier/${part}/details`, { signal }));
  try {
    return await get(code);
  } catch (err: any) {
    if (err?.status !== 404 || !kdSp.includes("/")) throw err;
  }
  const rows = await get(encodeURIComponent(code)).catch((err: any) => {
    if (err?.status === 404) return [];
    throw err;
  });
  // Kosong di sini berarti server tidak mengenali kodenya, bukan tanpa hutang.
  if (rows.length === 0) {
    throw new Error(
      `Faktur ${kdSp} belum bisa dibuka karena kode suppliernya memakai garis miring (/). Program di server perlu disesuaikan.`
    );
  }
  return rows;
}

/** Sisa hari sampai jatuh tempo; null bila faktur tidak punya tempo. */
const daysLeft = (item: any): number | null => {
  const tempo = toNumber(item.tempo);
  if (tempo <= 0 || toNumber(item.saldo_hutang) <= 0) return null;
  if (item.umur_faktur === null || item.umur_faktur === undefined) return null;
  return tempo - toNumber(item.umur_faktur);
};

const isLate = (item: any) => (daysLeft(item) ?? 0) < 0;

function DueBadge({ item }: { item: any }) {
  const left = daysLeft(item);
  if (left === null) return <span className="text-slate-400">-</span>;
  const [text, style] =
    left < 0
      ? [`Lewat ${-left} hari`, "border-red-200 bg-red-50 text-red-700"]
      : left === 0
      ? ["Jatuh tempo hari ini", "border-amber-200 bg-amber-50 text-amber-800"]
      : [`${left} hari lagi`, "border-slate-200 bg-slate-50 text-slate-600"];
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold ${style}`}
    >
      {text}
    </span>
  );
}

export default function DetailHutangSupplierPage() {
  const router = useRouter();
  const allowed = useStaffAccess();
  const kdSp = router.isReady ? String(router.query.kd_sp || "") : "";
  const nama = router.isReady ? String(router.query.nama || "") : "";
  const report = useReport(
    allowed && kdSp
      ? `/hutang-supplier/${encodeURIComponent(kdSp)}/details`
      : null,
    { load: (signal) => fetchInvoices(kdSp, signal) }
  );
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"semua" | "lewat">("semua");
  const query = useDeferredValue(search.trim().toLowerCase());

  const all = useMemo(() => report.data || [], [report.data]);
  const late = useMemo(() => all.filter(isLate), [all]);
  const rows = useMemo(
    () =>
      (filter === "lewat" ? late : all).filter(
        (item) =>
          !query || String(item.no_hutang || "").toLowerCase().includes(query)
      ),
    [all, late, filter, query]
  );
  const sum = (list: any[]) =>
    list.reduce((acc, item) => acc + toNumber(item.saldo_hutang), 0);

  if (!allowed) {
    return (
      <Layout>
        <AccessCheck />
      </Layout>
    );
  }

  const ready = report.data !== null;

  // Datang dari daftar supplier: mundur satu langkah. Membuka halaman daftar
  // sekali lagi membuat tombol Kembali di sana berputar ke rincian ini.
  const goBack = () =>
    nama && window.history.length > 1
      ? router.back()
      : router.replace(LIST_PATH);

  return (
    <Layout>
      <Head>
        <title>{`Hutang ${nama || kdSp} - Naripo`}</title>
      </Head>
      <div className="min-h-screen bg-slate-50/70 px-2.5 pb-20 pt-2.5 sm:px-4 sm:py-6">
        <div className="space-y-3 sm:space-y-4">
          <div className="overflow-hidden rounded-t-2xl border border-b-0 border-slate-100 bg-white">
            <ReportHeader
              icon={<FiFileText className="h-5 w-5" />}
              title={nama || kdSp || "Rincian Hutang"}
              subtitle={`Faktur hutang supplier${nama ? ` • Kode ${kdSp}` : ""}`}
              busy={kdSp ? report.busy : false}
              onReload={report.reload}
              onBack={goBack}
            />
          </div>

          <StickyPanel
            resetKey={`${query}|${filter}`}
            className="rounded-b-2xl border border-t-0 border-slate-100 bg-white p-3 shadow-md sm:px-5 sm:py-4"
          >
              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                <StatCard
                  compact
                  label="Total Sisa Hutang"
                  value={ready ? formatAmount(sum(all)) : "-"}
                  note={ready ? `${all.length} faktur` : undefined}
                  tone="rose"
                />
                <StatCard
                  compact
                  label="Lewat Jatuh Tempo"
                  value={ready ? formatAmount(sum(late)) : "-"}
                  note={ready ? `${late.length} faktur` : undefined}
                  tone="amber"
                />
              </div>
              <SearchBox
                value={search}
                onChange={setSearch}
                placeholder="Cari nomor faktur"
              />
              <Chips
                value={filter}
                onChange={setFilter}
                options={[
                  { id: "semua", label: "Semua faktur", count: ready ? all.length : undefined },
                  { id: "lewat", label: "Lewat tempo", count: ready ? late.length : undefined },
                ]}
              />
          </StickyPanel>

          {router.isReady && !kdSp ? (
            <EmptyBox>
              Supplier belum dipilih. Tekan Kembali lalu pilih supplier.
            </EmptyBox>
          ) : (
            <ReportBody report={report}>
              {() =>
                rows.length === 0 ? (
                  <EmptyBox>
                    {query || filter === "lewat"
                      ? "Tidak ada faktur yang cocok."
                      : "Tidak ada faktur hutang untuk supplier ini."}
                  </EmptyBox>
                ) : (
                  <>
                    {/* HP */}
                    <div className="space-y-2 md:hidden">
                      {rows.map((item, index) => (
                        <div
                          key={`${item.no_hutang}-${index}`}
                          className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3 text-xs [contain-intrinsic-size:auto_92px] [content-visibility:auto]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="break-all font-extrabold text-slate-800">
                              {item.no_hutang || "-"}
                            </span>
                            <span className="shrink-0 font-extrabold tabular-nums text-rose-600">
                              {formatAmount(item.saldo_hutang)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                            <span>
                              Tanggal {formatDMY(item.tgl_hutang)}
                              {item.tempo ? ` • tempo ${item.tempo} hari` : ""}
                            </span>
                            <DueBadge item={item} />
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                            <span>
                              Nilai awal {formatAmount(item.d)}
                            </span>
                            {item.tgl_lunas && (
                              <span>Lunas {formatDMY(item.tgl_lunas)}</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* PC */}
                    <div className="hidden rounded-2xl border border-slate-200 bg-white md:block">
                      <StickyTable resetKey={`${query}|${filter}`}>
                      <table className="w-full border-collapse text-sm">
                        <thead className="border-b border-slate-200 bg-slate-100 text-xs text-slate-700">
                          <tr>
                            <th className="px-3 py-3 text-left">No. Faktur</th>
                            <th className="px-3 py-3 text-left">Tanggal</th>
                            <th className="px-3 py-3 text-right">Nilai Awal</th>
                            <th className="px-3 py-3 text-right">Sisa Hutang</th>
                            <th className="px-3 py-3 text-center">Umur</th>
                            <th className="px-3 py-3 text-center">Tempo</th>
                            <th className="px-3 py-3 text-center">Jatuh Tempo</th>
                            <th className="px-3 py-3 text-left">Tgl Lunas</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 tabular-nums text-slate-700">
                          {rows.map((item, index) => (
                            <tr
                              key={`${item.no_hutang}-${index}`}
                              className="whitespace-nowrap hover:bg-blue-50/50"
                            >
                              <td className="px-3 py-2.5 font-bold text-slate-800">
                                {item.no_hutang || "-"}
                              </td>
                              <td className="px-3 py-2.5">
                                {formatDMY(item.tgl_hutang)}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                {formatAmount(item.d)}
                              </td>
                              <td className="px-3 py-2.5 text-right font-bold text-rose-600">
                                {formatAmount(item.saldo_hutang)}
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                {item.umur_faktur ?? 0} hari
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                {item.tempo ?? 0} hari
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                <DueBadge item={item} />
                              </td>
                              <td className="px-3 py-2.5">
                                {formatDMY(item.tgl_lunas)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      </StickyTable>
                    </div>
                    <p className="pt-1 text-center text-xs text-slate-500">
                      Semua {rows.length} faktur sudah tampil •{" "}
                      {formatAmount(sum(rows))}
                    </p>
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
