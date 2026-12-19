"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import Head from "next/head";
import { useRouter } from "next/router";
import Layout from "@/components/Layout";
import { detectBranchBrand } from "@/components/Layout/Header";
import {
  FiArrowLeft,
  FiCalendar,
  FiDollarSign,
  FiFileText,
  FiFilter,
  FiSearch,
  FiX,
  FiPrinter,
  FiRefreshCw,
  FiAlertCircle,
  FiChevronLeft,
  FiChevronRight,
  FiCreditCard,
} from "react-icons/fi";

interface FakturItem {
  no_jual: string | number;
  tgl_jual: string;
  kd_cus: string;
  jenis_jual: string;
  memo?: string | null;
  terbilang?: string | null;
  kasir?: string | null;
  waktu?: string | null;
  userID?: string | null;
  total_jual: number;
  saldo_piutang?: number | null;
  bon_sementara?: number | null;
  total_transaksi?: number | null;
  saldo_akhir?: number | null;
  bayar?: number | null;
  kupon?: number | null;
  bs?: number | null;
}

interface DetailBarangFaktur {
  no_jual: string | number;
  no_urut: number;
  kd_br: string;
  nama_br?: string;
  satuan?: string;
  ket_naik?: string;
  target?: string;
  qty: number;
  harga: number;
  diskon: number;
  subtotal: number;
}

interface SummaryFaktur {
  total_faktur: number;
  total_jual: number;
  saldo_akhir: number;
}

type PresetRange = "today" | "7days" | "month" | "all";

const formatAngka = (val: number | string | null | undefined): string => {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return "0";
  const absFormatted = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(Math.abs(Math.round(num)));
  return num < 0 ? `-${absFormatted}` : absFormatted;
};

const formatRupiah = (val: number | string | null | undefined): string => {
  return `Rp ${formatAngka(val)}`;
};

const formatDateID = (raw?: string | null): string => {
  if (!raw) return "-";
  const cleaned = String(raw).trim();
  const match = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const d = new Date(cleaned);
  if (Number.isNaN(d.getTime())) return cleaned;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

const toInputDate = (d: Date): string => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

const getJenisBadgeClass = (jenisRaw?: string | null): string => {
  const j = String(jenisRaw || "").trim().toUpperCase();
  if (j.includes("TUNAI") || j.includes("CASH")) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (j.includes("KREDIT") || j.includes("BON")) {
    return "bg-amber-50 text-amber-700 border-amber-200";
  }
  return "bg-slate-100 text-slate-700 border-slate-200";
};

export default function CekFakturPage() {
  const router = useRouter();
  const rawApiUrl =
    process.env.NEXT_PUBLIC_API_URL || "http://103.125.42.217:8081/api";
  const apiUrl = rawApiUrl.replace(/\/$/, "");

  const [isMounted, setIsMounted] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [userKdCus, setUserKdCus] = useState<string>("");
  const [userName, setUserName] = useState<string>("");
  const [customerName, setCustomerName] = useState<string>("");
  const [kasirName, setKasirName] = useState<string>("");
  const [memoText, setMemoText] = useState<string>("");
  const [branchSubtitle, setBranchSubtitle] = useState<string>(
    "KOPERASI NIAGA ABADI"
  );

  // Default: Tanggal 1 bulan & tahun berjalan s/d tanggal berjalan hari ini
  const [preset, setPreset] = useState<PresetRange>("month");
  const [startDate, setStartDate] = useState<string>(() => {
    const now = new Date();
    return toInputDate(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [endDate, setEndDate] = useState<string>(() => toInputDate(new Date()));
  const [jenisJual, setJenisJual] = useState<string>("");
  const [searchNoJual, setSearchNoJual] = useState<string>("");
  const [appliedSearch, setAppliedSearch] = useState<string>("");

  const [fakturList, setFakturList] = useState<FakturItem[]>([]);
  const [summary, setSummary] = useState<SummaryFaktur | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [lastPage, setLastPage] = useState<number>(1);
  const [totalFaktur, setTotalFaktur] = useState<number>(0);

  const [selectedFaktur, setSelectedFaktur] = useState<FakturItem | null>(null);
  const [detailItems, setDetailItems] = useState<DetailBarangFaktur[]>([]);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string>("");

  const [noticeModal, setNoticeModal] = useState<{
    title: string;
    message: string;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setIsMounted(true);
    const brand = detectBranchBrand(window.location.hostname);
    if (brand.subtitle) {
      setBranchSubtitle(brand.subtitle);
    }

    const savedToken =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    setToken(savedToken);

    const savedUser = localStorage.getItem("user");
    if (savedUser) {
      try {
        const parsed = JSON.parse(savedUser);
        setUserKdCus(String(parsed.kd_cus || "").trim());
        setUserName(
          String(parsed.name || parsed.nama || parsed.username || "").trim()
        );
      } catch {
        setUserKdCus("");
        setUserName("");
      }
    }
  }, []);

  const applyPreset = (nextPreset: PresetRange) => {
    setPreset(nextPreset);
    setCurrentPage(1);
    const now = new Date();
    const todayStr = toInputDate(now);

    if (nextPreset === "today") {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (nextPreset === "7days") {
      const d7 = new Date(now);
      d7.setDate(now.getDate() - 6);
      setStartDate(toInputDate(d7));
      setEndDate(todayStr);
    } else if (nextPreset === "month") {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(toInputDate(firstDay));
      setEndDate(todayStr);
    } else {
      setStartDate("");
      setEndDate("");
    }
  };

  const fetchFaktur = useCallback(
    async (pageToLoad = 1) => {
      if (!token) return;
      setLoading(true);
      setErrorMsg("");

      try {
        const params = new URLSearchParams();
        params.set("page", String(pageToLoad));
        params.set("per_page", "20");

        if (preset !== "all") {
          if (startDate) params.set("tgl_mulai", startDate);
          if (endDate) params.set("tgl_akhir", endDate);
        }
        if (jenisJual) params.set("jenis_jual", jenisJual);
        if (appliedSearch.trim()) params.set("no_jual", appliedSearch.trim());

        const res = await fetch(`${apiUrl}/faktur-saya?${params.toString()}`, {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            json?.message || `Gagal memuat faktur (HTTP ${res.status})`
          );
        }

        const rows: FakturItem[] = Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json)
          ? json
          : [];

        setFakturList(rows);
        setCurrentPage(Number(json?.current_page ?? pageToLoad));
        setLastPage(Number(json?.last_page ?? 1));
        setTotalFaktur(Number(json?.total ?? rows.length));

        if (json?.summary) {
          const hasSummaryTotalJual =
            json.summary.total_jual !== undefined &&
            json.summary.total_jual !== null;
          const sumTotalJual = rows.reduce(
            (acc, row) => acc + Number(row.total_jual ?? 0),
            0
          );
          setSummary({
            total_faktur: Number(json.summary.total_faktur ?? rows.length),
            total_jual: hasSummaryTotalJual
              ? Number(json.summary.total_jual)
              : sumTotalJual,
            saldo_akhir: Number(json.summary.saldo_akhir ?? 0),
          });
        } else {
          setSummary(null);
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : "Terjadi kesalahan memuat data.";
        setErrorMsg(msg);
        setFakturList([]);
        setSummary(null);
      } finally {
        setLoading(false);
      }
    },
    [apiUrl, token, preset, startDate, endDate, jenisJual, appliedSearch]
  );

  useEffect(() => {
    if (isMounted && token) {
      fetchFaktur(currentPage);
    }
  }, [isMounted, token, currentPage, fetchFaktur]);

  const fetchDetailBarang = useCallback(
    async (noJual: string | number) => {
      if (!token) return;
      setLoadingDetail(true);
      setDetailError("");
      setDetailItems([]);

      try {
        const res = await fetch(
          `${apiUrl}/faktur-saya/${encodeURIComponent(String(noJual))}/detail`,
          {
            headers: {
              Accept: "application/json",
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            json?.message || `Gagal memuat detail barang (HTTP ${res.status})`
          );
        }

        if (json?.nama_cus) {
          setCustomerName(String(json.nama_cus).trim());
        }
        if (json?.kasir) {
          setKasirName(String(json.kasir).trim());
        }
        if (json?.memo) {
          setMemoText(String(json.memo).trim());
        }

        const items: DetailBarangFaktur[] = Array.isArray(json?.items)
          ? json.items
          : Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json)
          ? json
          : [];

        setDetailItems(items);
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : "Gagal mengambil rincian barang.";
        setDetailError(msg);
      } finally {
        setLoadingDetail(false);
      }
    },
    [apiUrl, token]
  );

  const handleOpenDetail = (item: FakturItem) => {
    setCustomerName(userName);
    setKasirName(String(item.kasir || item.userID || "").trim());
    setMemoText(String(item.memo || "").trim());
    setSelectedFaktur(item);
    fetchDetailBarang(item.no_jual);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    searchInputRef.current?.blur();
    setCurrentPage(1);
    setAppliedSearch(searchNoJual.trim());
  };

  const qtyBySatuan = detailItems.reduce<Record<string, number>>((acc, row) => {
    const sat = (row.satuan || "PCS").trim().toUpperCase();
    acc[sat] = (acc[sat] || 0) + Number(row.qty || 0);
    return acc;
  }, {});

  const displayMemberName = customerName || userName || "-";
  const displayKasir =
    kasirName || selectedFaktur?.kasir || selectedFaktur?.userID || "-";
  const displayMemo = memoText || selectedFaktur?.memo || "-";

  const handlePrintFaktur = () => {
    if (!selectedFaktur) return;
    const printWin = window.open("", "_blank", "width=900,height=950");
    if (!printWin) {
      setNoticeModal({
        title: "Pop-up Diblokir",
        message:
          "Izinkan pop-up pada browser Anda untuk mencetak atau menyimpan faktur sebagai PDF.",
      });
      return;
    }

    const detailRowsHtml =
      detailItems.length > 0
        ? detailItems
            .map((d, idx) => {
              const ketStatus = String(d.ket_naik || "").trim().toUpperCase();
              const isNaik = ketStatus.includes("NAIK");
              const isTurun = ketStatus.includes("TURUN");
              const rowBg = isNaik
                ? "background:#fee2e2;color:#991b1b;"
                : isTurun
                ? "background:#dcfce7;color:#166534;"
                : "";
              return `
          <tr style="${rowBg}">
            <td style="text-align:center;">${d.no_urut || idx + 1}</td>
            <td style="font-weight:600;">${d.nama_br || d.kd_br || "-"}</td>
            <td style="text-align:right;font-weight:600;">${d.qty}</td>
            <td style="text-align:center;">${d.satuan || "-"}</td>
            <td style="text-align:center;font-weight:700;">${d.ket_naik || "-"}</td>
            <td style="text-align:right;font-weight:700;">${formatAngka(d.harga)}</td>
            <td style="text-align:right;font-weight:700;">${formatAngka(
              d.subtotal
            )}</td>
          </tr>`;
            })
            .join("")
        : `<tr><td colspan="7" style="text-align:center;color:#64748b;padding:12px;">Tidak ada rincian barang untuk faktur ini.</td></tr>`;

    const qtySummaryHtml = Object.entries(qtyBySatuan)
      .map(
        ([sat, total]) =>
          `<span style="margin-right:16px;"><strong>Tot Qty ${sat}</strong> : ${total}</span>`
      )
      .join("");

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Faktur Penjualan #${selectedFaktur.no_jual}</title>
          <style>
            * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            body { font-family: Arial, Helvetica, sans-serif; color: #111827; padding: 24px; font-size: 12px; }
            .bismillah { text-align: center; font-size: 18px; font-weight: 700; margin-bottom: 6px; direction: rtl; }
            .top-brand { font-size: 11px; color: #475569; font-weight: 700; margin-bottom: 4px; text-align: center; }
            .title { text-align: center; font-size: 16px; font-weight: 700; letter-spacing: 0.5px; margin-bottom: 12px; }
            .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 24px; margin-bottom: 14px; font-size: 12px; }
            .meta-row { display: flex; }
            .meta-label { width: 105px; color: #475569; }
            .meta-val { font-weight: 600; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
            th { border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; padding: 6px 6px; font-size: 11px; text-align: left; background: #f8fafc; }
            td { border-bottom: 1px solid #e2e8f0; padding: 5px 6px; vertical-align: top; }
            .bottom-grid { display: grid; grid-template-columns: 1.2fr 1fr; gap: 20px; margin-top: 10px; }
            .qty-bar { font-size: 12px; margin-bottom: 14px; }
            .warning-box { font-size: 11px; font-weight: 700; margin-top: 14px; line-height: 1.4; }
            .terbilang { margin-top: 10px; font-size: 11px; }
            .summary-row { display: flex; justify-content: space-between; padding: 3px 0; }
            .summary-line { border-bottom: 1px solid #0f172a; margin: 4px 0; }
            .sign-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-top: 32px; text-align: center; font-size: 11px; }
            .sign-space { height: 52px; border-bottom: 1px dotted #64748b; }
            @media print { body { padding: 8px; } }
          </style>
        </head>
        <body>
          <div class="bismillah">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>
          <div class="top-brand">KOPERASI NIAGA ABADI • ${branchSubtitle}</div>
          <div class="title">FAKTUR PENJUALAN</div>

          <div class="meta-grid">
            <div>
              <div class="meta-row"><span class="meta-label">No Faktur</span><span class="meta-val">: ${selectedFaktur.no_jual}</span></div>
              <div class="meta-row"><span class="meta-label">Tanggal</span><span class="meta-val">: ${formatDateID(selectedFaktur.tgl_jual)}</span></div>
              <div class="meta-row"><span class="meta-label">Jam</span><span class="meta-val">: ${selectedFaktur.waktu || "-"}</span></div>
              <div class="meta-row"><span class="meta-label">Jenis Tran</span><span class="meta-val">: ${selectedFaktur.jenis_jual || "-"}</span></div>
            </div>
            <div>
              <div class="meta-row"><span class="meta-label">Kepada Yth</span><span class="meta-val">: ${displayMemberName}</span></div>
              <div class="meta-row"><span class="meta-label">Kode Anggota</span><span class="meta-val">: ${selectedFaktur.kd_cus || userKdCus || "-"}</span></div>
              <div class="meta-row"><span class="meta-label">Kasir</span><span class="meta-val">: ${displayKasir}</span></div>
              <div class="meta-row"><span class="meta-label">Memo</span><span class="meta-val">: ${displayMemo}</span></div>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th style="width:34px;text-align:center;">No.</th>
                <th>Nama Barang</th>
                <th style="width:52px;text-align:right;">Qty</th>
                <th style="width:54px;text-align:center;">Sat</th>
                <th style="width:44px;text-align:center;">KET</th>
                <th style="width:88px;text-align:right;">Harga</th>
                <th style="width:98px;text-align:right;">Jumlah</th>
              </tr>
            </thead>
            <tbody>
              ${detailRowsHtml}
            </tbody>
          </table>

          <div class="bottom-grid">
            <div>
              <div class="qty-bar">${qtySummaryHtml || "<span>-</span>"}</div>
              <div class="warning-box">
                KARYAWAN DILARANG MEMINTA DAN MENERIMA DARI PELANGGAN DALAM BENTUK APAPUN.
              </div>
              ${
                selectedFaktur.terbilang
                  ? `<div class="terbilang"><strong>Terbilang :</strong><br/>${selectedFaktur.terbilang}</div>`
                  : ""
              }
            </div>
            <div>
              <div class="summary-row"><span>Grand Total</span><strong>${formatAngka(selectedFaktur.total_jual)}</strong></div>
              <div class="summary-row"><span>S. Hutang L</span><span>${formatAngka(selectedFaktur.saldo_piutang)}</span></div>
              <div class="summary-line"></div>
              <div class="summary-row"><span>Bon Sementara</span><strong>${formatAngka(selectedFaktur.bon_sementara)}</strong></div>
              <div class="summary-row"><span>Potong Kupon</span><span>${formatAngka(selectedFaktur.kupon)}</span></div>
              <div class="summary-row"><span>Potong BS</span><span>${formatAngka(selectedFaktur.bs)}</span></div>
              <div class="summary-line"></div>
              <div class="summary-row"><strong>Total Trans</strong><strong>${formatAngka(selectedFaktur.total_transaksi ?? selectedFaktur.total_jual)}</strong></div>
              <div class="summary-row"><span>Pembayaran</span><span>${formatAngka(selectedFaktur.bayar)}</span></div>
              <div class="summary-row"><strong>S. Hutang A</strong><strong>${formatAngka(selectedFaktur.saldo_akhir)}</strong></div>
            </div>
          </div>

          <div class="sign-grid">
            <div><div>Diperiksa Oleh</div><div class="sign-space"></div></div>
            <div><div>Dikirim Oleh</div><div class="sign-space"></div></div>
            <div><div>Pelanggan</div><div class="sign-space"></div></div>
            <div><div>Kasir</div><div class="sign-space"></div></div>
          </div>

          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  const displayTotalFaktur = summary ? summary.total_faktur : totalFaktur;
  const displayTotalJual = summary
    ? summary.total_jual
    : fakturList.reduce((acc, row) => acc + Number(row.total_jual ?? 0), 0);
  const displaySaldoAkhir = summary
    ? summary.saldo_akhir
    : fakturList.length > 0
    ? Number(fakturList[0].saldo_akhir ?? 0)
    : 0;

  if (!isMounted) {
    return (
      <Layout>
        <div className="p-6 text-center text-slate-500">Memuat halaman...</div>
      </Layout>
    );
  }

  if (!token) {
    return (
      <Layout>
        <div className="max-w-md mx-auto my-12 bg-white rounded-2xl shadow-sm border border-slate-200 p-6 text-center">
          <FiFileText className="w-12 h-12 text-blue-600 mx-auto mb-3" />
          <h1 className="text-lg font-bold text-slate-800 mb-2">
            Login Diperlukan
          </h1>
          <p className="text-sm text-slate-600 mb-5">
            Silakan login terlebih dahulu untuk melihat daftar faktur dan
            rincian penjualan Anda.
          </p>
          <Link
            href="/login"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700"
          >
            Login Sekarang
          </Link>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <Head>
        <title>Cek Faktur - Naripo</title>
      </Head>

      <div className="min-h-screen bg-slate-50/70 px-2.5 pt-2.5 pb-24 sm:px-4 sm:py-6">
        <div className="w-full max-w-none space-y-3 sm:space-y-4">
          {/* Header & Filter Card */}
          <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-md">
            <div className="flex items-start justify-between gap-2 bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-800 px-3.5 py-3.5 text-white sm:items-center sm:p-5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/15 sm:h-10 sm:w-10">
                  <FiFileText className="h-5 w-5 text-white" />
                </div>
                <div className="min-w-0">
                  <h1 className="text-sm font-extrabold leading-tight sm:text-lg">
                    Cek Faktur Penjualan
                  </h1>
                  <p className="text-[11px] text-blue-100 leading-snug">
                    {branchSubtitle} • Klik faktur untuk melihat rincian &amp; cetak
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => router.back()}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-semibold text-blue-50 transition hover:bg-white/25 hover:text-white active:scale-95"
              >
                <FiArrowLeft className="h-3.5 w-3.5" />
                <span>Kembali</span>
              </button>
            </div>

            <div className="p-3 sm:p-5 space-y-3">
              {/* Baris Preset & Muat Ulang */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 mr-1">
                  <FiFilter className="h-3.5 w-3.5 text-blue-600" />
                  Periode:
                </span>

                {(
                  [
                    { id: "today", label: "Hari Ini" },
                    { id: "7days", label: "7 Hari" },
                    { id: "month", label: "Bulan Ini" },
                    { id: "all", label: "Semua" },
                  ] as { id: PresetRange; label: string }[]
                ).map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => applyPreset(btn.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition active:scale-95 ${
                      preset === btn.id
                        ? "bg-blue-600 text-white shadow-sm"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => fetchFaktur(currentPage)}
                  disabled={loading}
                  className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition active:scale-95 disabled:opacity-50"
                >
                  <FiRefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                  <span>{loading ? "Memuat..." : "Muat Ulang"}</span>
                </button>
              </div>

              {/* Filter Tanggal */}
              {preset !== "all" && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Dari Tanggal
                    </label>
                    <div className="relative">
                      <div className="flex w-full items-center justify-between rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800">
                        <span className="truncate">
                          {formatDateID(startDate)}
                        </span>
                        <FiCalendar className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                      </div>
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => {
                          setCurrentPage(1);
                          setStartDate(e.target.value);
                        }}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Sampai Tanggal
                    </label>
                    <div className="relative">
                      <div className="flex w-full items-center justify-between rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800">
                        <span className="truncate">
                          {formatDateID(endDate)}
                        </span>
                        <FiCalendar className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                      </div>
                      <input
                        type="date"
                        value={endDate}
                        onChange={(e) => {
                          setCurrentPage(1);
                          setEndDate(e.target.value);
                        }}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Filter Jenis & Cari */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <select
                  value={jenisJual}
                  onChange={(e) => {
                    setCurrentPage(1);
                    setJenisJual(e.target.value);
                  }}
                  className="sm:w-48 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Semua Jenis</option>
                  <option value="Kredit">Kredit</option>
                  <option value="Tunai">Tunai</option>
                </select>

                <form
                  onSubmit={handleSearchSubmit}
                  className="flex-1 flex items-center gap-2"
                >
                  <div className="relative flex-1">
                    <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      ref={searchInputRef}
                      type="search"
                      enterKeyHint="search"
                      value={searchNoJual}
                      onChange={(e) => setSearchNoJual(e.target.value)}
                      placeholder="Cari No. Faktur..."
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-8 py-2 text-xs sm:text-sm text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    {searchNoJual && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchNoJual("");
                          setAppliedSearch("");
                          setCurrentPage(1);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <FiX className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-xs transition active:scale-95"
                  >
                    Cari
                  </button>
                </form>
              </div>
            </div>
          </div>

          {/* 3 Kartu KPI */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
            <div className="flex items-center justify-between rounded-2xl border border-blue-100 bg-white px-4 py-3 shadow-xs">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Total Faktur
                </p>
                <p className="font-mono text-lg font-extrabold text-blue-700 mt-0.5">
                  {displayTotalFaktur}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <FiFileText className="h-5 w-5" />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-emerald-100 bg-white px-4 py-3 shadow-xs">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Total Jual
                </p>
                <p className="font-mono text-base sm:text-lg font-extrabold text-emerald-600 mt-0.5 truncate">
                  {formatRupiah(displayTotalJual)}
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <FiDollarSign className="h-5 w-5" />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-indigo-100 bg-white px-4 py-3 shadow-xs">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Saldo Akhir
                </p>
                <p className="font-mono text-base sm:text-lg font-extrabold text-indigo-700 mt-0.5 truncate">
                  {formatRupiah(displaySaldoAkhir)}
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <FiCreditCard className="h-5 w-5" />
              </div>
            </div>
          </div>

          {/* Error Banner */}
          {errorMsg && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 flex items-center gap-2.5">
              <FiAlertCircle className="w-5 h-5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* List Faktur */}
          {loading ? (
            <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center shadow-sm">
              <div className="mx-auto mb-2 h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600" />
              <p className="text-xs sm:text-sm text-slate-500">
                Memuat data faktur...
              </p>
            </div>
          ) : fakturList.length === 0 ? (
            <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center text-xs sm:text-sm text-slate-500 shadow-sm">
              Tidak ada faktur ditemukan untuk filter yang dipilih.
            </div>
          ) : (
            <>
              {/* Tampilan HP: Kartu Kompak */}
              <div className="space-y-2.5 md:hidden">
                {fakturList.map((item) => (
                  <button
                    key={String(item.no_jual)}
                    type="button"
                    onClick={() => handleOpenDetail(item)}
                    className="w-full text-left bg-white hover:bg-blue-50/40 rounded-2xl border border-slate-200 p-3.5 shadow-xs transition active:scale-[0.99]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-sm font-extrabold text-blue-700">
                          #{item.no_jual}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {formatDateID(item.tgl_jual)} • {item.waktu || "-"}
                        </div>
                      </div>
                      <div className="text-right">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getJenisBadgeClass(
                            item.jenis_jual
                          )}`}
                        >
                          {item.jenis_jual || "-"}
                        </span>
                        <div className="text-[11px] text-slate-500 mt-1">
                          Kasir: {item.kasir || item.userID || "-"}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-indigo-700">
                        Saldo: {formatRupiah(item.saldo_akhir)}
                      </span>
                      <span className="font-mono font-extrabold text-emerald-700">
                        {formatRupiah(item.total_jual)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              {/* Tampilan PC: Tabel Rapi Full Width */}
              <div className="hidden md:block overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs sm:text-sm">
                    <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 text-left font-bold">
                          No. Faktur
                        </th>
                        <th className="px-4 py-3 text-left font-bold">
                          Tanggal / Jam
                        </th>
                        <th className="px-4 py-3 text-left font-bold">Jenis</th>
                        <th className="px-4 py-3 text-left font-bold">Kasir</th>
                        <th className="px-4 py-3 text-left font-bold">Memo</th>
                        <th className="px-4 py-3 text-right font-bold">
                          Saldo Akhir
                        </th>
                        <th className="px-4 py-3 text-right font-bold">
                          Total Jual
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {fakturList.map((item) => (
                        <tr
                          key={String(item.no_jual)}
                          onClick={() => handleOpenDetail(item)}
                          className="cursor-pointer transition-colors hover:bg-blue-50/70 active:bg-blue-100/60"
                        >
                          <td className="px-4 py-3 font-mono font-bold text-blue-700 whitespace-nowrap">
                            #{item.no_jual}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                            {formatDateID(item.tgl_jual)}
                            <span className="text-slate-400">
                              {item.waktu ? ` • ${item.waktu}` : ""}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getJenisBadgeClass(
                                item.jenis_jual
                              )}`}
                            >
                              {item.jenis_jual || "-"}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-slate-700 font-medium">
                            {item.kasir || item.userID || "-"}
                          </td>
                          <td className="px-4 py-3 text-slate-500 max-w-[260px] truncate">
                            {item.memo || "-"}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-indigo-700 whitespace-nowrap">
                            {formatRupiah(item.saldo_akhir)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-extrabold text-emerald-700 whitespace-nowrap">
                            {formatRupiah(item.total_jual)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* Pagination */}
          {lastPage > 1 && (
            <div className="flex items-center justify-between bg-white rounded-2xl border border-slate-200 px-4 py-2.5 text-xs shadow-xs">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold disabled:opacity-40"
              >
                <FiChevronLeft /> Sebelumnya
              </button>
              <span className="text-slate-600 font-semibold">
                Halaman {currentPage} / {lastPage}
              </span>
              <button
                type="button"
                disabled={currentPage >= lastPage}
                onClick={() => setCurrentPage((p) => Math.min(lastPage, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold disabled:opacity-40"
              >
                Berikutnya <FiChevronRight />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Modal Detail Faktur Penjualan (Full Screen) */}
      {selectedFaktur && (
        <div className="fixed inset-0 z-50 bg-white flex flex-col overflow-hidden">
          {/* Header Modal dengan Basmalah Arab di paling atas */}
          <div className="bg-emerald-700 text-white px-4 py-3 shrink-0">
            <div
              dir="rtl"
              className="text-center text-sm sm:text-base font-bold text-emerald-50 pb-1.5 mb-1.5 border-b border-emerald-600/70"
            >
              بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-emerald-200 font-semibold">
                  {branchSubtitle}
                </div>
                <h2 className="text-base sm:text-lg font-bold leading-tight">
                  Faktur Penjualan #{selectedFaktur.no_jual}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFaktur(null)}
                className="p-1.5 rounded-lg hover:bg-white/15 text-white"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Body Modal */}
          <div className="flex-1 p-3 sm:p-5 overflow-y-auto space-y-3 text-xs sm:text-sm">
            {/* Info Header Faktur 2 Kolom + Nama Anggota, Kasir & Memo */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2 text-[11px] sm:text-xs">
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
                <span className="text-slate-500">Pelanggan / Anggota</span>
                <span className="font-bold text-slate-900 uppercase text-right">
                  {displayMemberName}{" "}
                  <span className="font-normal text-slate-500">
                    ({selectedFaktur.kd_cus || userKdCus || "-"})
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Tanggal</span>
                  <span className="font-semibold text-slate-800">
                    {formatDateID(selectedFaktur.tgl_jual)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Kasir</span>
                  <span className="font-semibold text-slate-800 text-right">
                    {displayKasir}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Jam</span>
                  <span className="font-medium text-slate-800">
                    {selectedFaktur.waktu || "-"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Jenis Tran</span>
                  <span className="font-semibold text-emerald-700">
                    {selectedFaktur.jenis_jual || "-"}
                  </span>
                </div>
              </div>

              <div className="flex justify-between gap-2 pt-1.5 border-t border-slate-200">
                <span className="text-slate-500 shrink-0">Memo</span>
                <span className="font-medium text-slate-800 text-right">
                  {displayMemo}
                </span>
              </div>
            </div>

            {/* Tabel Rincian Barang */}
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              {loadingDetail ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Memuat rincian barang...
                </div>
              ) : detailError ? (
                <div className="p-4 text-center space-y-2">
                  <p className="text-xs text-red-600">{detailError}</p>
                  <button
                    type="button"
                    onClick={() => fetchDetailBarang(selectedFaktur.no_jual)}
                    className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
                  >
                    Coba Lagi
                  </button>
                </div>
              ) : detailItems.length === 0 ? (
                <div className="p-5 text-center text-xs text-slate-500">
                  Tidak ada rincian barang untuk faktur ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
                    <thead>
                      <tr className="bg-emerald-50 text-emerald-900 border-b border-emerald-200">
                        <th className="py-2 px-2 text-center w-8 font-bold">
                          No
                        </th>
                        <th className="py-2 px-2 font-bold">Nama Barang</th>
                        <th className="py-2 px-1.5 text-center w-16 font-bold">
                          Qty
                        </th>
                        <th className="py-2 px-2 text-right w-20 font-bold">
                          Harga
                        </th>
                        <th className="py-2 px-2 text-right w-24 font-bold">
                          Jumlah
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailItems.map((row, idx) => {
                        const isMinus = row.qty < 0 || row.subtotal < 0;
                        const ketStatus = String(row.ket_naik || "")
                          .trim()
                          .toUpperCase();
                        const isNaik = ketStatus.includes("NAIK");
                        const isTurun = ketStatus.includes("TURUN");

                        const rowBgClass = isNaik
                          ? "bg-red-100/90 hover:bg-red-200/75 border-l-4 border-l-red-600"
                          : isTurun
                          ? "bg-emerald-100/90 hover:bg-emerald-200/75 border-l-4 border-l-emerald-600"
                          : "hover:bg-slate-50/80";

                        const ketBadgeClass = isNaik
                          ? "bg-red-600 text-white"
                          : isTurun
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 text-slate-700";

                        return (
                          <tr
                            key={`${row.no_jual}-${row.no_urut}-${idx}`}
                            className={rowBgClass}
                          >
                            <td className="py-2 px-2 text-center text-slate-600 align-top font-semibold">
                              {row.no_urut || idx + 1}
                            </td>
                            <td className="py-2 px-2 align-top">
                              <div
                                className={`font-semibold leading-snug ${
                                  isNaik
                                    ? "text-red-950"
                                    : isTurun
                                    ? "text-emerald-950"
                                    : "text-slate-800"
                                }`}
                              >
                                {row.nama_br || row.kd_br || "-"}
                              </div>
                              {(row.ket_naik || row.diskon > 0) && (
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px] text-slate-500">
                                  {row.ket_naik && (
                                    <span
                                      className={`px-1.5 py-0.5 rounded font-bold ${ketBadgeClass}`}
                                    >
                                      KET: {row.ket_naik}
                                    </span>
                                  )}
                                  {row.diskon > 0 && (
                                    <span className="text-amber-700 font-semibold">
                                      Diskon: {formatAngka(row.diskon)}
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td
                              className={`py-2 px-1.5 text-center align-top font-semibold whitespace-nowrap ${
                                isMinus ? "text-red-700" : "text-slate-800"
                              }`}
                            >
                              {row.qty}{" "}
                              <span className="text-[10px] font-normal text-slate-600">
                                {row.satuan || ""}
                              </span>
                            </td>
                            <td
                              className={`py-2 px-2 text-right align-top whitespace-nowrap ${
                                isNaik
                                  ? "text-red-700 font-bold"
                                  : isTurun
                                  ? "text-emerald-700 font-bold"
                                  : "text-slate-700"
                              }`}
                            >
                              {formatAngka(row.harga)}
                            </td>
                            <td
                              className={`py-2 px-2 text-right align-top font-bold whitespace-nowrap ${
                                isMinus
                                  ? "text-red-700"
                                  : isNaik
                                  ? "text-red-900"
                                  : isTurun
                                  ? "text-emerald-900"
                                  : "text-slate-900"
                              }`}
                            >
                              {formatAngka(row.subtotal)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {/* Total Qty per Satuan */}
                  {Object.keys(qtyBySatuan).length > 0 && (
                    <div className="bg-slate-50 border-t border-slate-200 px-3 py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-semibold text-slate-700">
                      {Object.entries(qtyBySatuan).map(([sat, total]) => (
                        <span key={sat}>
                          Tot Qty {sat}:{" "}
                          <span className="text-emerald-700">{total}</span>
                        </span>
                      ))}
                      <span className="ml-auto text-slate-500 font-normal">
                        {detailItems.length} item
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Ringkasan Keuangan */}
            <div className="rounded-xl border border-slate-200 p-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Grand Total (Jual)</span>
                <span className="font-bold text-slate-800">
                  {formatRupiah(selectedFaktur.total_jual)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">S. Hutang L (Piutang)</span>
                <span className="text-slate-800">
                  {formatRupiah(selectedFaktur.saldo_piutang)}
                </span>
              </div>
              <div className="border-b border-dashed border-slate-300 my-1" />
              <div className="flex justify-between">
                <span className="font-medium text-slate-700">
                  Bon Sementara
                </span>
                <span className="font-semibold text-slate-800">
                  {formatRupiah(selectedFaktur.bon_sementara)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Potong Kupon</span>
                <span className="text-slate-800">
                  {formatRupiah(selectedFaktur.kupon)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Potong BS</span>
                <span className="text-slate-800">
                  {formatRupiah(selectedFaktur.bs)}
                </span>
              </div>
              <div className="border-b border-dashed border-slate-300 my-1" />
              <div className="flex justify-between font-bold">
                <span className="text-slate-800">Total Transaksi</span>
                <span className="text-emerald-700">
                  {formatRupiah(
                    selectedFaktur.total_transaksi ?? selectedFaktur.total_jual
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Pembayaran</span>
                <span className="text-slate-800">
                  {formatRupiah(selectedFaktur.bayar)}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold text-sm">
                <span className="text-slate-900">
                  S. Hutang A (Saldo Akhir)
                </span>
                <span className="text-blue-600">
                  {formatRupiah(selectedFaktur.saldo_akhir)}
                </span>
              </div>
            </div>

            {selectedFaktur.terbilang && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11px] italic text-slate-600">
                <span className="font-semibold not-italic text-slate-700">
                  Terbilang:
                </span>{" "}
                {selectedFaktur.terbilang}
              </div>
            )}
          </div>

          {/* Footer Modal */}
          <div className="p-3 border-t border-slate-200 bg-slate-50 grid grid-cols-2 gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handlePrintFaktur}
              className="inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm"
            >
              <FiPrinter className="w-4 h-4" />
              Cetak / PDF
            </button>
            <button
              type="button"
              onClick={() => setSelectedFaktur(null)}
              className="py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs sm:text-sm"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Modal Notice Pengganti alert() */}
      {noticeModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-3 text-center">
            <h3 className="text-base font-bold text-slate-800">
              {noticeModal.title}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              {noticeModal.message}
            </p>
            <button
              type="button"
              onClick={() => setNoticeModal(null)}
              className="w-full py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </Layout>
  );
}