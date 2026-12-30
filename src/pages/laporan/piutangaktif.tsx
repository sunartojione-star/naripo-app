import { useDeferredValue, useEffect, useMemo, useState } from "react";
import Head from "next/head";
import { FiChevronRight, FiUsers, FiX } from "react-icons/fi";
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
} from "@/components/ReportParts";
import { useReport, useStaffAccess } from "@/hooks/useReport";
import { CustomerMaster, loadCustomers } from "@/hooks/useCustomerNames";
import {
  DateRange,
  formatAmount,
  formatDMY,
  presetRange,
  rangeLabel,
  toNumber,
} from "@/utils/reportFormat";

type Filter = "semua" | "hutang" | "lunas";
type Sort = "nama" | "besar";

const codeOf = (row: any) =>
  String(row?.kd_cus ?? row?.KD_CUS ?? "").trim().toUpperCase();
const hasDebt = (row: any) => toNumber(row.saldo_piutang) > 0;

const parseSaldo = (json: any): number | null => {
  const value =
    json?.data?.saldo_piutang_terakhir ??
    json?.data?.saldo_piutang ??
    json?.saldo_piutang_terakhir;
  return value === undefined || value === null ? null : Number(value);
};

function CustomerHistory({
  customer,
  onClose,
}: {
  customer: any;
  onClose: () => void;
}) {
  const [range, setRange] = useState<DateRange>(() => presetRange("bulan"));
  const code = encodeURIComponent(codeOf(customer));
  const history = useReport(
    `/piutang/history?kd_cus=${code}&dari=${range.dari}&sampai=${range.sampai}`
  );
  const latest = useReport<number | null>(`/piutang/saldo?kd_cus=${code}`, {
    parse: parseSaldo,
  });
  const saldo = latest.data ?? customer.saldo_piutang;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const rows = useMemo(
    () =>
      (history.data || []).map((row) => ({
        no: row.no_piutang ?? row.NO_PIUTANG ?? "-",
        tgl: formatDMY(row.tgl_piutang ?? row.TGL_PIUTANG),
        ket: String(row.Ket ?? row.ket ?? row.KET ?? "-"),
        hutang: toNumber(row.D ?? row.d),
        bayar: toNumber(row.K ?? row.k),
        bs: toNumber(row.bs ?? row.BS),
        kupon: toNumber(row.kupon ?? row.KUPON),
        saldo: row.saldo_piutang ?? row.SALDO_PIUTANG ?? null,
      })),
    [history.data]
  );
  const blankZero = (value: number) => (value === 0 ? "-" : formatAmount(value));

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Riwayat hutang ${customer.nama || ""}`}
        className="flex h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:h-auto sm:max-h-[90vh] sm:max-w-5xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 bg-slate-900 px-4 py-3 text-white">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold sm:text-base">
              {customer.nama || "-"}
            </h2>
            <p className="truncate text-[11px] text-slate-300">
              Kode {codeOf(customer) || "-"}
              {customer.alamat ? ` • ${customer.alamat}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <FiX className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5">
            <span className="text-xs font-bold text-slate-700">
              Sisa hutang sekarang
            </span>
            <span className="text-base font-extrabold tabular-nums text-rose-600">
              {formatAmount(saldo)}
            </span>
          </div>

          <DateRangeBar
            range={range}
            onApply={setRange}
            onReload={history.reload}
            busy={history.busy}
            presets={["bulan", "bulanlalu", "tahun"]}
          />

          <ReportBody report={history}>
            {() =>
              rows.length === 0 ? (
                <EmptyBox>
                  Tidak ada catatan hutang atau pembayaran pada{" "}
                  {rangeLabel(range)}. Coba pilih &quot;Tahun ini&quot;.
                </EmptyBox>
              ) : (
                <>
                  <div className="space-y-2 md:hidden">
                    {rows.map((row, i) => (
                      <div
                        key={i}
                        className="space-y-1 rounded-xl border border-slate-200 p-2.5 text-xs"
                      >
                        <div className="flex justify-between gap-2 text-[11px] text-slate-500">
                          <span>
                            {row.tgl} • No. {row.no}
                          </span>
                          {row.saldo !== null && (
                            <span className="font-bold text-slate-800">
                              Sisa {formatAmount(row.saldo)}
                            </span>
                          )}
                        </div>
                        <p className="break-words font-semibold text-slate-800">
                          {row.ket}
                        </p>
                        <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] font-bold tabular-nums">
                          {row.hutang !== 0 && (
                            <span className="text-rose-600">
                              Hutang {formatAmount(row.hutang)}
                            </span>
                          )}
                          {row.bayar !== 0 && (
                            <span className="text-emerald-700">
                              Bayar {formatAmount(row.bayar)}
                            </span>
                          )}
                          {row.bs !== 0 && (
                            <span className="text-amber-700">
                              BS {formatAmount(row.bs)}
                            </span>
                          )}
                          {row.kupon !== 0 && (
                            <span className="text-blue-700">
                              Kupon {formatAmount(row.kupon)}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-100 text-slate-700">
                        <tr>
                          <th className="px-3 py-2.5">Tanggal</th>
                          <th className="px-3 py-2.5">No.</th>
                          <th className="px-3 py-2.5">Keterangan</th>
                          <th className="px-3 py-2.5 text-right">Hutang</th>
                          <th className="px-3 py-2.5 text-right">Bayar</th>
                          <th className="px-3 py-2.5 text-right">BS</th>
                          <th className="px-3 py-2.5 text-right">Kupon</th>
                          <th className="px-3 py-2.5 text-right">Sisa Hutang</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {rows.map((row, i) => (
                          <tr key={i} className="hover:bg-blue-50/40">
                            <td className="whitespace-nowrap px-3 py-2">{row.tgl}</td>
                            <td className="whitespace-nowrap px-3 py-2 text-slate-500">{row.no}</td>
                            <td className="px-3 py-2 font-medium text-slate-800">{row.ket}</td>
                            <td className="whitespace-nowrap px-3 py-2 text-right text-rose-600">{blankZero(row.hutang)}</td>
                            <td className="whitespace-nowrap px-3 py-2 text-right text-emerald-700">{blankZero(row.bayar)}</td>
                            <td className="whitespace-nowrap px-3 py-2 text-right text-amber-700">{blankZero(row.bs)}</td>
                            <td className="whitespace-nowrap px-3 py-2 text-right text-blue-700">{blankZero(row.kupon)}</td>
                            <td className="whitespace-nowrap px-3 py-2 text-right font-bold text-slate-900">{formatAmount(row.saldo)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )
            }
          </ReportBody>
        </div>
      </div>
    </div>
  );
}

export default function PiutangAktifPage() {
  const allowed = useStaffAccess();
  const debts = useReport(allowed ? "/lap-piutang" : null);
  // Daftar pelanggan resmi; akun login sengaja tidak dipakai.

  const master = useReport<CustomerMaster>(allowed ? "/customers" : null, {
    load: loadCustomers,
  });

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("semua");
  const [sort, setSort] = useState<Sort>("nama");
  const [selected, setSelected] = useState<any | null>(null);
  const query = useDeferredValue(search.trim().toLowerCase());

  const customers = useMemo(() => {
    if (!debts.data) return [];
    const official = master.data || {};
    const hasMaster = Object.keys(official).length > 0;
    const seen = new Set<string>();
    const merged: any[] = [];
    for (const row of debts.data) {
      const code = codeOf(row);
      if (code && seen.has(code)) continue;
      if (code) seen.add(code);
      // Hutang tanpa nama / tanpa data pelanggan tetap ikut supaya total lengkap
      merged.push({
        ...row,
        nama:
          official[code]?.nama ||
          String(row?.nama ?? row?.NAMA ?? "").trim() ||
          "Tanpa nama",
        alamat: official[code]?.alamat || row?.alamat,
        unregistered: hasMaster && !official[code],
      });
    }
    for (const [code, customer] of Object.entries(official)) {
      if (seen.has(code)) continue;
      merged.push({ ...customer, kd_cus: code, saldo_piutang: 0, unlisted: true });
    }
    return merged;
  }, [debts.data, master.data]);

  const found = useMemo(
    () =>
      customers.filter(
        (item) =>
          !query ||
          [item.nama, item.kd_cus, item.alamat].some((v) =>
            String(v || "").toLowerCase().includes(query)
          )
      ),
    [customers, query]
  );

  const rows = useMemo(
    () =>
      found
        .filter(
          (item) => filter === "semua" || hasDebt(item) === (filter === "hutang")
        )
        .sort((a, b) => {
          const byName = String(a.nama || "").localeCompare(
            String(b.nama || ""),
            "id"
          );
          return sort === "nama"
            ? byName
            : toNumber(b.saldo_piutang) - toNumber(a.saldo_piutang) || byName;
        }),
    [found, filter, sort]
  );

  const total = useMemo(
    () => rows.reduce((sum, item) => sum + toNumber(item.saldo_piutang), 0),
    [rows]
  );
  const overpaid = useMemo(
    () =>
      rows.reduce((sum, r) => sum + Math.min(0, toNumber(r.saldo_piutang)), 0),
    [rows]
  );
  const debtCount = useMemo(() => found.filter(hasDebt).length, [found]);

  if (!allowed) {
    return (
      <Layout>
        <AccessCheck />
      </Layout>
    );
  }

  const ready = debts.data !== null;
  const masterMissing =
    master.data !== null &&
    !master.busy &&
    Object.keys(master.data).length === 0;
  const reloadAll = () => {
    void debts.reload();
    void master.reload();
  };

  return (
    <Layout>
      <Head>
        <title>Piutang Anggota - Naripo</title>
      </Head>
      <div className="min-h-screen bg-slate-50/70 px-2.5 pb-20 pt-2.5 sm:px-4 sm:py-6">
        <div className="space-y-3 sm:space-y-4">
          <div className="overflow-hidden rounded-t-2xl">
            <ReportHeader
              icon={<FiUsers className="h-5 w-5" />}
              title="Piutang Anggota"
              subtitle="Pilih nama untuk melihat riwayat hutang dan pembayaran"
              busy={debts.busy}
              onReload={reloadAll}
            />
          </div>
          <StickyPanel resetKey={`${query}|${filter}|${sort}`}>
              <div className="grid grid-cols-[minmax(148px,1.6fr)_minmax(64px,1fr)] gap-2 sm:grid-cols-2 sm:gap-3">
                <StatCard
                  label="Total Hutang Pelanggan"
                  value={ready ? formatAmount(total) : "-"}
                  note={
                    ready && overpaid < 0
                      ? `sudah dikurangi lebih bayar ${formatAmount(-overpaid)}`
                      : undefined
                  }
                  tone="rose"
                />
                <StatCard
                  label="Pelanggan Berhutang"
                  value={ready ? debtCount.toLocaleString("id-ID") : "-"}
                  note={ready ? `dari ${found.length} pelanggan` : undefined}
                  tone="blue"
                />
              </div>
              <SearchBox
                value={search}
                onChange={setSearch}
                placeholder="Cari nama, kode, atau alamat"
              />
          </StickyPanel>
          <div className="!mt-0 rounded-b-2xl border border-t-0 border-slate-100 bg-white p-3 shadow-md sm:px-5">
              {ready && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <Chips
                    value={filter}
                    onChange={setFilter}
                    options={[
                      { id: "semua", label: "Semua", count: found.length },
                      { id: "hutang", label: "Berhutang", count: debtCount },
                      {
                        id: "lunas",
                        label: "Tidak berhutang",
                        count: found.length - debtCount,
                      },
                    ]}
                  />
                  <Chips
                    value={sort}
                    onChange={setSort}
                    options={[
                      { id: "nama", label: "Nama A–Z" },
                      { id: "besar", label: "Hutang terbesar" },
                    ]}
                  />
                </div>
              )}
          </div>

          <ReportBody
            report={{
              ...debts,
              error: debts.error && `Gagal memuat data piutang. ${debts.error}`,
            }}
          >
            {() => (
              <>
                {(master.error || masterMissing) && (
                  <Notice onRetry={master.reload}>
                    {master.error
                      ? `Data pelanggan belum bisa dimuat. ${master.error}`
                      : "Server cabang ini belum mengirim data pelanggan."}{" "}
                    Yang tampil hanya dari laporan hutang.
                  </Notice>
                )}
                {rows.length === 0 ? (
                  <EmptyBox>
                    {query
                      ? `Pelanggan "${search}" tidak ditemukan.`
                      : "Tidak ada pelanggan pada pilihan ini."}
                  </EmptyBox>
                ) : (
                  <>
                    <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                      {rows.map((item, index) => (
                        <li key={codeOf(item) || `tanpa-kode-${index}`}
                          className="[contain-intrinsic-size:auto_76px] [content-visibility:auto]"
                        >
                          <button
                            type="button"
                            onClick={() => setSelected(item)}
                            className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition hover:bg-blue-50/60 active:bg-blue-50"
                          >
                            <span className="w-7 shrink-0 text-[11px] text-slate-400">
                              {index + 1}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block break-words text-xs font-bold text-slate-800 sm:text-sm">
                                {item.nama ?? item.NAMA}
                              </span>
                              <span className="block truncate text-[11px] text-slate-500">
                                Kode {codeOf(item) || "-"}
                                {item.unregistered && (
                                  <span className="text-amber-700">
                                    {" "}
                                    • tidak ada di data pelanggan
                                  </span>
                                )}
                              </span>
                              <span className="block truncate text-[11px] text-slate-500">
                                {[
                                  item.tgl_akhir &&
                                    `Belanja terakhir ${formatDMY(item.tgl_akhir)}`,
                                  String(item.alamat || "").trim() !== "-" &&
                                    item.alamat,
                                ]
                                  .filter(Boolean)
                                  .join(" • ")}
                              </span>
                            </span>
                            {item.status_2 && (
                              <span className="hidden shrink-0 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700 sm:inline">
                                {item.status_2}
                              </span>
                            )}
                            <span
                              className={`shrink-0 text-xs font-extrabold tabular-nums sm:text-sm ${
                                hasDebt(item) ? "text-rose-600" : "text-emerald-700"
                              }`}
                            >
                              {item.unlisted
                                ? "Tidak ada hutang"
                                : toNumber(item.saldo_piutang) === 0
                                ? "Rp 0"
                                : formatAmount(item.saldo_piutang)}
                            </span>
                            <FiChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                          </button>
                        </li>
                      ))}
                    </ul>
                    <p className="pt-1 text-center text-xs text-slate-500">
                      {rows.length} pelanggan
                    </p>
                  </>
                )}
              </>
            )}
          </ReportBody>
        </div>
      </div>

      {selected && (
        <CustomerHistory
          key={codeOf(selected)}
          customer={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </Layout>
  );
}
