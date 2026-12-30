import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { FiChevronRight, FiTruck } from "react-icons/fi";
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
} from "@/components/ReportParts";
import { useReport, useStaffAccess } from "@/hooks/useReport";
import { formatAmount, formatDMY, toNumber } from "@/utils/reportFormat";

type Sort = "besar" | "nama";

/** Posisi daftar saat rincian dibuka, dipakai lagi bila pengguna menekan Kembali. */
let lastVisit: { key: string; y: number; search: string; sort: Sort } | null =
  null;
const historyKey = (): string =>
  typeof window === "undefined" ? "" : String(window.history.state?.key || "");

export default function HutangSupplierPage() {
  const allowed = useStaffAccess();
  const report = useReport(allowed ? "/lap-hutang" : null);
  const [back] = useState(() =>
    lastVisit && lastVisit.key === historyKey() ? lastVisit : null
  );
  const [search, setSearch] = useState(back?.search ?? "");
  const [sort, setSort] = useState<Sort>(back?.sort ?? "besar");
  const query = useDeferredValue(search.trim().toLowerCase());

  const rows = useMemo(() => {
    const list = (report.data || []).filter(
      (item) =>
        !query ||
        [item.nama, item.kd_sp].some((v) =>
          String(v || "").toLowerCase().includes(query)
        )
    );
    return list.sort((a, b) =>
      sort === "besar"
        ? toNumber(b.saldo_piutang) - toNumber(a.saldo_piutang)
        : String(a.nama || "").localeCompare(String(b.nama || ""), "id")
    );
  }, [report.data, query, sort]);

  const total = useMemo(
    () => rows.reduce((sum, item) => sum + toNumber(item.saldo_piutang), 0),
    [rows]
  );

  const ready = report.data !== null;
  const restored = useRef(false);
  useEffect(() => {
    if (!back || !allowed || !ready || restored.current) return;
    restored.current = true;
    window.scrollTo(0, back.y);
  }, [back, allowed, ready]);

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
        <title>Hutang Supplier - Naripo</title>
      </Head>
      <div className="min-h-screen bg-slate-50/70 px-2.5 pb-20 pt-2.5 sm:px-4 sm:py-6">
        <div className="space-y-3 sm:space-y-4">
          <div className="overflow-hidden rounded-t-2xl border border-b-0 border-slate-100 bg-white">
            <ReportHeader
              icon={<FiTruck className="h-5 w-5" />}
              title="Hutang Supplier"
              subtitle="Sisa hutang ke tiap supplier. Pilih supplier untuk melihat fakturnya."
              busy={report.busy}
              onReload={report.reload}
            />
          </div>

          <StickyPanel
            resetKey={`${query}|${sort}`}
            className="rounded-b-2xl border border-t-0 border-slate-100 bg-white p-3 shadow-md sm:px-5 sm:py-4"
          >
              <div className="grid grid-cols-[minmax(148px,1.6fr)_minmax(64px,1fr)] gap-2 sm:grid-cols-2 sm:gap-3">
                <StatCard
                  compact
                  label={`Total Hutang${query ? " (hasil cari)" : ""}`}
                  value={ready ? formatAmount(total) : "-"}
                  tone="rose"
                />
                <StatCard
                  compact
                  label="Jumlah Supplier"
                  value={ready ? rows.length.toLocaleString("id-ID") : "-"}
                />
              </div>
              <SearchBox
                value={search}
                onChange={setSearch}
                placeholder="Cari nama atau kode supplier"
              />
              <Chips
                value={sort}
                onChange={setSort}
                options={[
                  { id: "besar", label: "Hutang terbesar" },
                  { id: "nama", label: "Nama A–Z" },
                ]}
              />
          </StickyPanel>

          <ReportBody report={report}>
            {() =>
              rows.length === 0 ? (
                <EmptyBox>
                  {query
                    ? `Supplier "${search}" tidak ditemukan.`
                    : "Belum ada hutang supplier."}
                </EmptyBox>
              ) : (
                <>
                  <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                    {rows.map((item, index) => (
                      <li key={`${item.kd_sp}-${index}`}>
                        <Link
                          href={{
                            pathname: "/laporan/hutang-supplier-detail",
                            query: {
                              kd_sp: String(item.kd_sp ?? ""),
                              nama: String(item.nama || "").trim(),
                            },
                          }}
                          onClick={() => {
                            const key = historyKey();
                            lastVisit = key
                              ? { key, y: window.scrollY, search, sort }
                              : null;
                          }}
                          prefetch={index === 0 ? undefined : false}
                          className="flex items-center gap-3 px-3.5 py-3 transition hover:bg-blue-50/60 active:bg-blue-50"
                        >
                          <span className="w-6 shrink-0 text-[11px] text-slate-400">
                            {index + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block break-words text-xs font-bold text-slate-800 sm:text-sm">
                              {item.nama || item.kd_sp || "-"}
                            </span>
                            <span className="block text-[11px] text-slate-500">
                              Transaksi terakhir {formatDMY(item.tgl_akhir)}
                            </span>
                          </span>
                          <span className="shrink-0 text-xs font-extrabold tabular-nums text-rose-600 sm:text-sm">
                            {formatAmount(item.saldo_piutang)}
                          </span>
                          <FiChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <p className="pt-1 text-center text-xs text-slate-500">
                    Semua {rows.length} supplier sudah tampil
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
