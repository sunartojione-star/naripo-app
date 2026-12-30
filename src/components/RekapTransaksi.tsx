import { useDeferredValue, useMemo, useState } from "react";
import Head from "next/head";
import { FiFileText } from "react-icons/fi";
import Layout from "@/components/Layout";
import {
  AccessCheck,
  DateRangeBar,
  EmptyBox,
  ReportBody,
  ReportHeader,
  SearchBox,
  StatCard,
  StickyPanel,
} from "@/components/ReportParts";
import { useReport, useStaffAccess } from "@/hooks/useReport";
import {
  DateRange,
  formatAmount,
  formatDMY,
  presetRange,
  rangeLabel,
  toNumber,
} from "@/utils/reportFormat";

interface DayGroup {
  tgl: string;
  total: number;
  count: number;
  trans: { kdTran: string; items: any[]; total: number }[];
}

/** Dipakai halaman Biaya Operasional dan Pendapatan Lain. */
export default function RekapTransaksi({
  title,
  noun,
  endpoint,
  green = false,
}: {
  title: string;
  noun: string;
  endpoint: string;
  green?: boolean;
}) {
  const allowed = useStaffAccess();
  const [range, setRange] = useState<DateRange>(() => presetRange("bulan"));
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search.trim().toLowerCase());

  const report = useReport(
    allowed ? `${endpoint}?dari=${range.dari}&sampai=${range.sampai}` : null
  );

  const rows = useMemo(
    () =>
      (report.data || []).filter(
        (item) =>
          !query ||
          [item.Ket, item.Kode_Akun, item.Kd_Tran].some((v) =>
            String(v || "").toLowerCase().includes(query)
          )
      ),
    [report.data, query]
  );

  const days = useMemo(() => {
    const map = new Map<string, DayGroup & { byTran: Map<string, any> }>();
    for (const item of rows) {
      const tgl = String(item.Tgl || "").slice(0, 10);
      const kdTran = String(item.Kd_Tran || "").trim();
      const jumlah = toNumber(item.Jumlah);
      let day = map.get(tgl);
      if (!day) {
        day = { tgl, total: 0, count: 0, trans: [], byTran: new Map() };
        map.set(tgl, day);
      }
      let tran = day.byTran.get(kdTran);
      if (!tran) {
        tran = { kdTran, items: [], total: 0 };
        day.byTran.set(kdTran, tran);
        day.trans.push(tran);
      }
      tran.items.push(item);
      tran.total += jumlah;
      day.total += jumlah;
      day.count += 1;
    }
    return Array.from(map.values());
  }, [rows]);

  const total = useMemo(
    () => rows.reduce((sum, item) => sum + toNumber(item.Jumlah), 0),
    [rows]
  );

  const amountClass = green ? "text-emerald-700" : "text-rose-600";
  const dayClass = green
    ? "bg-emerald-50 text-emerald-900"
    : "bg-blue-50 text-blue-900";
  const ready = report.data !== null;

  if (!allowed) {
    return (
      <Layout>
        <AccessCheck />
      </Layout>
    );
  }

  return (
    <Layout>
      <Head>
        <title>{`${title} - Naripo`}</title>
      </Head>
      <div className="min-h-screen bg-slate-50/70 px-2.5 pb-20 pt-2.5 sm:px-4 sm:py-6">
        <div className="space-y-3 sm:space-y-4">
          <div className="overflow-hidden rounded-t-2xl border border-b-0 border-slate-100 bg-white">
            <ReportHeader
              green={green}
              icon={<FiFileText className="h-5 w-5" />}
              title={title}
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
              />
            </div>
          </div>
          <StickyPanel
            resetKey={`${query}|${range.dari}|${range.sampai}`}
            className="rounded-b-2xl border border-t-0 border-slate-100 bg-white p-3 shadow-md sm:px-5 sm:py-4"
          >
              <div className="grid grid-cols-[minmax(148px,1.6fr)_minmax(64px,1fr)] gap-2 sm:grid-cols-2 sm:gap-3">
                <StatCard
                  label={`Total ${noun}${query ? " (hasil cari)" : ""}`}
                  value={ready ? formatAmount(total) : "-"}
                  tone={green ? "emerald" : "rose"}
                />
                <StatCard
                  label="Jumlah Catatan"
                  value={ready ? rows.length.toLocaleString("id-ID") : "-"}
                  note={ready ? `dalam ${days.length} hari` : undefined}
                />
              </div>
              <SearchBox
                value={search}
                onChange={setSearch}
                placeholder="Cari keterangan, no. transaksi, atau kode akun"
              />
          </StickyPanel>

          <ReportBody report={report}>
            {() =>
              rows.length === 0 ? (
                <EmptyBox>
                  {query
                    ? `Tidak ada ${noun.toLowerCase()} yang cocok dengan "${search}".`
                    : `Belum ada ${noun.toLowerCase()} pada ${rangeLabel(range)}.`}
                </EmptyBox>
              ) : (
                <>
                  {days.map((day) => (
                    <section
                      key={day.tgl}
                      className="overflow-hidden rounded-2xl border border-slate-200 bg-white [contain-intrinsic-size:auto_500px] [content-visibility:auto]"
                    >
                      <div
                        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs font-extrabold sm:text-sm ${dayClass}`}
                      >
                        <span>{formatDMY(day.tgl)}</span>
                        <span className="tabular-nums">
                          {formatAmount(day.total)}
                        </span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {day.trans.map((tran) => (
                          <div key={tran.kdTran} className="px-3.5 py-2">
                            <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500">
                              <span className="break-all">
                                No. Transaksi {tran.kdTran || "-"}
                              </span>
                              {tran.items.length > 1 && (
                                <span className="shrink-0 font-semibold tabular-nums">
                                  Jumlah {formatAmount(tran.total)}
                                </span>
                              )}
                            </div>
                            {tran.items.map((item, i) => (
                              <div
                                key={i}
                                className="flex items-start justify-between gap-3 py-1"
                              >
                                <div className="min-w-0 text-xs text-slate-800 sm:text-sm">
                                  <span className="break-words font-semibold">
                                    {String(item.Ket || "").trim() ||
                                      "Tanpa keterangan"}
                                  </span>
                                  {String(item.Kode_Akun || "").trim() && (
                                    <span className="ml-1.5 whitespace-nowrap text-[11px] text-slate-500">
                                      Akun {String(item.Kode_Akun).trim()}
                                    </span>
                                  )}
                                </div>
                                <span
                                  className={`shrink-0 text-xs font-bold tabular-nums sm:text-sm ${amountClass}`}
                                >
                                  {formatAmount(item.Jumlah)}
                                </span>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
                  <p className="pt-1 text-center text-xs text-slate-500">
                    {rows.length} catatan, {days.length} hari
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
