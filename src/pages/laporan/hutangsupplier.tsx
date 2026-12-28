import { useDeferredValue, useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { FiChevronRight, FiTruck } from "react-icons/fi";
import Layout from "@/components/Layout";
import {
  AccessCheck,
  Chips,
  EmptyBox,
  Pager,
  ReportBody,
  ReportHeader,
  SearchBox,
  StatCard,
} from "@/components/ReportParts";
import { useReport, useStaffAccess } from "@/hooks/useReport";
import { formatAmount, formatDMY, toNumber } from "@/utils/reportFormat";

const PER_PAGE = 50;
type Sort = "besar" | "nama";

export default function HutangSupplierPage() {
  const allowed = useStaffAccess();
  const report = useReport(allowed ? "/lap-hutang" : null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("besar");
  const [page, setPage] = useState(1);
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

  useEffect(() => setPage(1), [query, sort]);

  if (!allowed) {
    return (
      <Layout>
        <AccessCheck />
      </Layout>
    );
  }

  const ready = report.data !== null;
  const totalPages = Math.ceil(rows.length / PER_PAGE) || 1;
  const current = Math.min(page, totalPages);
  const start = (current - 1) * PER_PAGE;

  return (
    <Layout>
      <Head>
        <title>Hutang Supplier - Naripo</title>
      </Head>
      <div className="min-h-screen bg-slate-50/70 px-2.5 pb-20 pt-2.5 sm:px-4 sm:py-6">
        <div className="space-y-3 sm:space-y-4">
          <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-md">
            <ReportHeader
              icon={<FiTruck className="h-5 w-5" />}
              title="Hutang Supplier"
              subtitle="Sisa hutang ke tiap supplier. Pilih supplier untuk melihat fakturnya."
              busy={report.busy}
              onReload={report.reload}
            />
            <div className="space-y-3 p-3 sm:p-5">
              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                <StatCard
                  label={`Total Hutang${query ? " (hasil cari)" : ""}`}
                  value={ready ? formatAmount(total) : "-"}
                  tone="rose"
                />
                <StatCard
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
            </div>
          </div>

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
                    {rows.slice(start, start + PER_PAGE).map((item, index) => (
                      <li key={`${item.kd_sp}-${index}`}>
                        <Link
                          href={{
                            pathname: "/laporan/hutang-supplier-detail",
                            query: {
                              kd_sp: String(item.kd_sp ?? ""),
                              nama: String(item.nama || "").trim(),
                            },
                          }}
                          prefetch={index === 0 ? undefined : false}
                          className="flex items-center gap-3 px-3.5 py-3 transition hover:bg-blue-50/60 active:bg-blue-50"
                        >
                          <span className="w-6 shrink-0 text-[11px] text-slate-400">
                            {start + index + 1}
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
                  <Pager
                    page={current}
                    totalPages={totalPages}
                    onPage={setPage}
                    info={`${rows.length} supplier`}
                  />
                </>
              )
            }
          </ReportBody>
        </div>
      </div>
    </Layout>
  );
}
