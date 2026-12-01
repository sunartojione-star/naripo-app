import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://103.125.42.217:8081/api";

interface MasterHeader {
  no_buku: string;
  tgl_opname?: string;
  tanggal?: string;
  penulis?: string;
  penghitung?: string;
  pengawas?: string;
  ket?: string;
  Ket?: string;
  status?: string;
  STATUS?: string;
  total?: number | string;
}

interface BarangRef {
  kd_br?: string;
  KD_BR?: string;
  nama?: string;
  nama_br?: string;
  nama_barang?: string;
  satuan?: string;
  SAT?: string;
  hpp?: number | string;
  HPP?: number | string;
  harga_beli?: number | string;
  nilai?: number | string;
}

interface DetailItem {
  kd_br?: string;
  KD_BR?: string;
  nama_br?: string;
  NAMA_BR?: string;
  nama?: string;
  NAMA?: string;
  nama_barang?: string;
  satuan?: string;
  SAT?: string;
  SATUAN?: string;
  sat?: string;
  qty?: number | string;
  QTY?: number | string;
  nilai?: number | string;
  NILAI?: number | string;
  hpp?: number | string;
  HPP?: number | string;
  harga?: number | string;
  HARGA?: number | string;
  subtotal?: number | string;
  SUBTOTAL?: number | string;
  barang?: BarangRef | null;
}

interface BookOption {
  no_buku: string;
  tgl_opname: string;
  status: string;
  hasP1: boolean;
  hasP2: boolean;
}

interface CompareRow {
  kd_br: string;
  nama_br: string;
  satuan: string;
  hpp: number;
  qtyP1: number;
  qtyP2: number;
  nilaiP1: number;
  nilaiP2: number;
  subtotalP1: number;
  subtotalP2: number;
  selisihQty: number;
  selisihRp: number;
  status: "COCOK" | "SELISIH" | "HANYA_P1" | "HANYA_P2";
}

type FilterTab = "ALL" | "MISMATCH" | "COCOK" | "SINGLE";

function formatShortDate(raw?: string | null): string {
  if (!raw) return "-";
  const str = String(raw).trim();
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const d = new Date(str);
  if (!Number.isNaN(d.getTime())) {
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  return str;
}

function formatRupiah(val: number): string {
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(val));
}

function formatQty(val: number): string {
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(val);
}

function normalizeDetails(
  rows: DetailItem[]
): Map<
  string,
  {
    kd_br: string;
    nama_br: string;
    satuan: string;
    qty: number;
    nilai: number;
    subtotal: number;
  }
> {
  const map = new Map<
    string,
    {
      kd_br: string;
      nama_br: string;
      satuan: string;
      qty: number;
      nilai: number;
      subtotal: number;
    }
  >();

  for (const row of rows) {
    const kd = String(row.kd_br ?? row.KD_BR ?? "").trim();
    if (!kd) continue;

    const rawNama =
      row.nama_br ??
      row.NAMA_BR ??
      row.nama_barang ??
      row.nama ??
      row.NAMA ??
      row.barang?.nama_br ??
      row.barang?.nama_barang ??
      row.barang?.nama ??
      "";
    const nama = String(rawNama).trim() || "-";

    const rawSat =
      row.satuan ??
      row.SATUAN ??
      row.SAT ??
      row.sat ??
      row.barang?.satuan ??
      row.barang?.SAT ??
      "";
    const satuan = String(rawSat).trim() || "-";

    const qty = Number(row.qty ?? row.QTY ?? 0) || 0;
    const rawSubtotal = row.subtotal ?? row.SUBTOTAL;
    let nilai =
      Number(
        row.hpp ??
          row.HPP ??
          row.nilai ??
          row.NILAI ??
          row.harga ??
          row.HARGA ??
          row.barang?.hpp ??
          row.barang?.HPP ??
          row.barang?.harga_beli ??
          0
      ) || 0;

    const subtotal =
      rawSubtotal !== undefined && rawSubtotal !== null
        ? Number(rawSubtotal) || 0
        : qty * nilai;

    if (nilai === 0 && qty > 0 && subtotal > 0) {
      nilai = subtotal / qty;
    }

    const existing = map.get(kd);
    if (existing) {
      existing.qty += qty;
      existing.subtotal += subtotal;
      if (existing.nama_br === "-" && nama !== "-") existing.nama_br = nama;
      if (existing.satuan === "-" && satuan !== "-") existing.satuan = satuan;
      if (!existing.nilai && nilai) existing.nilai = nilai;
    } else {
      map.set(kd, {
        kd_br: kd,
        nama_br: nama,
        satuan,
        qty,
        nilai,
        subtotal,
      });
    }
  }

  return map;
}

export default function RekonsiliasiOpnamePage() {
  const router = useRouter();
  const initialQueryLoadedRef = useRef(false);
  const bookDropdownRef = useRef<HTMLDivElement | null>(null);

  const [authChecked, setAuthChecked] = useState(false);
  const [token, setToken] = useState<string>("");
  const [accessDenied, setAccessDenied] = useState(false);

  const [availableBooks, setAvailableBooks] = useState<BookOption[]>([]);
  const [loadingBooks, setLoadingBooks] = useState(false);
  const [bookPopupOpen, setBookPopupOpen] = useState(false);
  const [bookPopupSearch, setBookPopupSearch] = useState("");

  const [noBukuInput, setNoBukuInput] = useState("");
  const [activeNoBuku, setActiveNoBuku] = useState("");
  const [loadingCompare, setLoadingCompare] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);

  const [headerP1, setHeaderP1] = useState<MasterHeader | null>(null);
  const [headerP2, setHeaderP2] = useState<MasterHeader | null>(null);
  const [compareRows, setCompareRows] = useState<CompareRow[]>([]);

  const [filterTab, setFilterTab] = useState<FilterTab>("ALL");
  const [itemSearch, setItemSearch] = useState("");

  // Tutup popup daftar buku saat klik di luar atau tekan Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        bookDropdownRef.current &&
        !bookDropdownRef.current.contains(e.target as Node)
      ) {
        setBookPopupOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setBookPopupOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Cek autentikasi dan role (khusus admin & pengurus)
  useEffect(() => {
    try {
      const storedToken =
        localStorage.getItem("token") ||
        localStorage.getItem("auth_token") ||
        "";
      const rawUser =
        localStorage.getItem("user") ||
        localStorage.getItem("user_data") ||
        "{}";
      const parsedUser = JSON.parse(rawUser);
      const role = String(
        parsedUser?.role || parsedUser?.level || ""
      ).toLowerCase();

      if (!storedToken) {
        router.replace("/login");
        return;
      }

      if (role !== "admin" && role !== "pengurus") {
        setAccessDenied(true);
        setAuthChecked(true);
        router.replace("/opname");
        return;
      }

      setToken(storedToken);
      setAuthChecked(true);
    } catch {
      router.replace("/login");
    }
  }, [router]);

  // Proses 1 = master-opname-2, Proses 2 = master-opname
  // Ambil daftar No Buku dari Proses 1 (khusus STATUS = 'BELUM GABUNG', ORDER BY no_buku ASC)
  const loadAvailableBooks = useCallback(async () => {
    if (!token) return;
    setLoadingBooks(true);
    try {
      const headers: HeadersInit = {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      };

      const [resP1, resP2] = await Promise.all([
        fetch(
          `${API_BASE}/master-opname-2?status=BELUM%20GABUNG&sort=no_buku_asc&limit=100`,
          { headers }
        ),
        fetch(`${API_BASE}/master-opname?limit=100`, { headers }),
      ]);

      const jsonP1 = resP1.ok ? await resP1.json() : { data: [] };
      const jsonP2 = resP2.ok ? await resP2.json() : { data: [] };

      const listP1: MasterHeader[] = Array.isArray(jsonP1?.data)
        ? jsonP1.data
        : [];
      const listP2: MasterHeader[] = Array.isArray(jsonP2?.data)
        ? jsonP2.data
        : [];

      const p2Set = new Set(
        listP2
          .map((item) => String(item.no_buku || "").trim().toUpperCase())
          .filter(Boolean)
      );

      const options: BookOption[] = listP1
        .filter((item) => {
          const st = String(item.status ?? item.STATUS ?? "")
            .trim()
            .toUpperCase();
          return st === "" || st === "BELUM GABUNG";
        })
        .map((item) => {
          const noBuku = String(item.no_buku || "").trim();
          const status = String(
            item.status || item.STATUS || "BELUM GABUNG"
          ).trim();
          const tgl = String(item.tgl_opname || item.tanggal || "");
          return {
            no_buku: noBuku,
            tgl_opname: tgl,
            status,
            hasP1: true,
            hasP2: p2Set.has(noBuku.toUpperCase()),
          };
        })
        .filter((b) => b.no_buku !== "");

      options.sort((a, b) =>
        a.no_buku.localeCompare(b.no_buku, "id", { numeric: true })
      );

      setAvailableBooks(options);
    } catch {
      // Abaikan error daftar buku agar user tetap bisa input manual
    } finally {
      setLoadingBooks(false);
    }
  }, [token]);

  useEffect(() => {
    if (authChecked && token && !accessDenied) {
      loadAvailableBooks();
    }
  }, [authChecked, token, accessDenied, loadAvailableBooks]);

  // Bandingkan data Proses 1 (master-opname-2) vs Proses 2 (master-opname)
  const handleCompare = useCallback(
    async (targetBook?: string) => {
      const noBuku = String(targetBook ?? noBukuInput).trim();
      if (!noBuku) {
        setErrorMsg("Masukkan atau pilih No Buku terlebih dahulu.");
        return;
      }
      if (!token) return;

      setBookPopupOpen(false);
      setNoBukuInput(noBuku);
      setActiveNoBuku(noBuku);
      setLoadingCompare(true);
      setErrorMsg(null);
      setWarningMsg(null);
      setHeaderP1(null);
      setHeaderP2(null);
      setCompareRows([]);

      try {
        const headers: HeadersInit = {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        };
        const encoded = encodeURIComponent(noBuku);

        // Cek dulu keberadaan data via ?no_buku= agar tidak memicu 404 di console
        // Proses 1 = master-opname-2, Proses 2 = master-opname
        const [chkP1, chkP2] = await Promise.all([
          fetch(`${API_BASE}/master-opname-2?no_buku=${encoded}`, { headers }),
          fetch(`${API_BASE}/master-opname?no_buku=${encoded}`, { headers }),
        ]);

        const jChkP1 = chkP1.ok ? await chkP1.json() : null;
        const jChkP2 = chkP2.ok ? await chkP2.json() : null;

        const hasP1Data =
          Array.isArray(jChkP1?.data) && jChkP1.data.length > 0;
        const hasP2Data =
          Array.isArray(jChkP2?.data) && jChkP2.data.length > 0;

        const [resP1, resP2] = await Promise.all([
          hasP1Data
            ? fetch(`${API_BASE}/master-opname-2/${encoded}/details`, {
                headers,
              })
            : Promise.resolve(null),
          hasP2Data
            ? fetch(`${API_BASE}/master-opname/${encoded}/details`, {
                headers,
              })
            : Promise.resolve(null),
        ]);

        const jsonP1 = resP1 && resP1.ok ? await resP1.json() : null;
        const jsonP2 = resP2 && resP2.ok ? await resP2.json() : null;

        // Controller::details() mengembalikan { header, data: [...] }
        const p1Header: MasterHeader | null =
          jsonP1?.header ??
          jsonP1?.data?.header ??
          (hasP1Data ? jChkP1.data[0] : null);
        const p2Header: MasterHeader | null =
          jsonP2?.header ??
          jsonP2?.data?.header ??
          (hasP2Data ? jChkP2.data[0] : null);

        const p1Details: DetailItem[] = Array.isArray(jsonP1?.data)
          ? jsonP1.data
          : Array.isArray(jsonP1?.data?.details)
          ? jsonP1.data.details
          : [];
        const p2Details: DetailItem[] = Array.isArray(jsonP2?.data)
          ? jsonP2.data
          : Array.isArray(jsonP2?.data?.details)
          ? jsonP2.data.details
          : [];

        if (!p1Header && !p2Header) {
          setErrorMsg(
            `Data No Buku "${noBuku}" tidak ditemukan di Proses 1 maupun Proses 2.`
          );
          return;
        }

        if (!p1Header) {
          setWarningMsg(`No. Buku "${noBuku}" belum memiliki data Proses 1.`);
        } else if (!p2Header) {
          setWarningMsg(`No. Buku "${noBuku}" belum memiliki data Proses 2.`);
        }

        setHeaderP1(p1Header);
        setHeaderP2(p2Header);

        const mapP1 = normalizeDetails(p1Details);
        const mapP2 = normalizeDetails(p2Details);

        const allKeys = Array.from(
          new Set([...Array.from(mapP1.keys()), ...Array.from(mapP2.keys())])
        );

        const rows: CompareRow[] = allKeys.map((kd) => {
          const item1 = mapP1.get(kd);
          const item2 = mapP2.get(kd);

          const qtyP1 = item1?.qty ?? 0;
          const qtyP2 = item2?.qty ?? 0;
          const nilaiP1 = item1?.nilai ?? 0;
          const nilaiP2 = item2?.nilai ?? 0;
          const subtotalP1 = item1?.subtotal ?? 0;
          const subtotalP2 = item2?.subtotal ?? 0;
          const hpp =
            nilaiP1 ||
            nilaiP2 ||
            (qtyP1 > 0 && subtotalP1 > 0
              ? subtotalP1 / qtyP1
              : qtyP2 > 0 && subtotalP2 > 0
              ? subtotalP2 / qtyP2
              : 0);
          const selisihQty = qtyP2 - qtyP1;
          const selisihRp = subtotalP2 - subtotalP1;

          let status: CompareRow["status"] = "COCOK";
          if (item1 && !item2) {
            status = "HANYA_P1";
          } else if (!item1 && item2) {
            status = "HANYA_P2";
          } else if (Math.abs(selisihQty) > 0.0001) {
            status = "SELISIH";
          }

          return {
            kd_br: kd,
            nama_br:
              (item1?.nama_br && item1.nama_br !== "-" ? item1.nama_br : "") ||
              (item2?.nama_br && item2.nama_br !== "-" ? item2.nama_br : "") ||
              "-",
            satuan:
              (item1?.satuan && item1.satuan !== "-" ? item1.satuan : "") ||
              (item2?.satuan && item2.satuan !== "-" ? item2.satuan : "") ||
              "-",
            hpp,
            qtyP1,
            qtyP2,
            nilaiP1,
            nilaiP2,
            subtotalP1,
            subtotalP2,
            selisihQty,
            selisihRp,
            status,
          };
        });

        rows.sort((a, b) => {
          const priority = (s: CompareRow["status"]) =>
            s === "SELISIH" ? 0 : s === "HANYA_P1" || s === "HANYA_P2" ? 1 : 2;
          const pDiff = priority(a.status) - priority(b.status);
          if (pDiff !== 0) return pDiff;
          return a.kd_br.localeCompare(b.kd_br);
        });

        setCompareRows(rows);
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : "Gagal mengambil data perbandingan.";
        setErrorMsg(msg);
      } finally {
        setLoadingCompare(false);
      }
    },
    [noBukuInput, token]
  );

  // Auto-load sekali jika ada query ?no_buku=...
  useEffect(() => {
    if (
      initialQueryLoadedRef.current ||
      !authChecked ||
      !token ||
      accessDenied ||
      !router.isReady
    ) {
      return;
    }
    const qNoBuku = router.query.no_buku;
    if (typeof qNoBuku === "string" && qNoBuku.trim() !== "") {
      initialQueryLoadedRef.current = true;
      setNoBukuInput(qNoBuku.trim());
      handleCompare(qNoBuku.trim());
    }
  }, [
    authChecked,
    token,
    accessDenied,
    router.isReady,
    router.query.no_buku,
    handleCompare,
  ]);

  const filteredBooksInPopup = useMemo(() => {
    const q = bookPopupSearch.trim().toLowerCase();
    if (!q) return availableBooks;
    return availableBooks.filter((b) =>
      b.no_buku.toLowerCase().includes(q)
    );
  }, [availableBooks, bookPopupSearch]);

  const summary = useMemo(() => {
    let cocok = 0;
    let selisih = 0;
    let single = 0;
    let totalQtyP1 = 0;
    let totalQtyP2 = 0;
    let totalRpP1 = 0;
    let totalRpP2 = 0;

    for (const r of compareRows) {
      totalQtyP1 += r.qtyP1;
      totalQtyP2 += r.qtyP2;
      totalRpP1 += r.subtotalP1;
      totalRpP2 += r.subtotalP2;

      if (r.status === "COCOK") cocok++;
      else selisih++;

      if (r.status === "HANYA_P1" || r.status === "HANYA_P2") {
        single++;
      }
    }

    return {
      totalItems: compareRows.length,
      cocok,
      selisih,
      single,
      totalQtyP1,
      totalQtyP2,
      totalRpP1,
      totalRpP2,
    };
  }, [compareRows]);

  const filteredRows = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return compareRows.filter((row) => {
      if (filterTab === "COCOK" && row.status !== "COCOK") return false;
      if (filterTab === "MISMATCH" && row.status === "COCOK") return false;
      if (
        filterTab === "SINGLE" &&
        row.status !== "HANYA_P1" &&
        row.status !== "HANYA_P2"
      ) {
        return false;
      }

      if (q) {
        const matchKd = row.kd_br.toLowerCase().includes(q);
        const matchNama = row.nama_br.toLowerCase().includes(q);
        if (!matchKd && !matchNama) return false;
      }
      return true;
    });
  }, [compareRows, filterTab, itemSearch]);

  // Export CSV (UTF-8 BOM agar rapi dibuka di Excel)
  const handleExportCsv = () => {
    if (compareRows.length === 0) return;

    const escapeCsv = (val: string | number) => {
      const s = String(val ?? "");
      if (s.includes(",") || s.includes('"') || s.includes("\n")) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const headers = [
      "No",
      "Kode Barang",
      "Nama Barang",
      "Satuan",
      "HPP (Rp)",
      "Qty Proses 1",
      "Qty Proses 2",
      "Selisih Qty (P2-P1)",
      "Subtotal P1 (Rp)",
      "Subtotal P2 (Rp)",
      "Selisih Rp (P2-P1)",
      "Status",
    ];

    const lines = [
      `CEK ANALISA STOK OPNAME (PROSES 1 VS 2) - NO BUKU: ${activeNoBuku}`,
      `Tanggal Proses 1: ${formatShortDate(
        headerP1?.tgl_opname || headerP1?.tanggal
      )} | Penulis P1: ${headerP1?.penulis || "-"}`,
      `Tanggal Proses 2: ${formatShortDate(
        headerP2?.tgl_opname || headerP2?.tanggal
      )} | Penulis P2: ${headerP2?.penulis || "-"}`,
      "",
      headers.map(escapeCsv).join(","),
      ...filteredRows.map((r, idx) =>
        [
          idx + 1,
          r.kd_br,
          r.nama_br,
          r.satuan,
          Math.round(r.hpp),
          r.qtyP1,
          r.qtyP2,
          r.selisihQty,
          Math.round(r.subtotalP1),
          Math.round(r.subtotalP2),
          Math.round(r.selisihRp),
          r.status,
        ]
          .map(escapeCsv)
          .join(",")
      ),
    ];

    const bom = "\uFEFF";
    const blob = new Blob([bom + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeBook = activeNoBuku.replace(/[^a-zA-Z0-9_-]/g, "_");
    a.href = url;
    a.download = `Cek_Analisa_Opname_${safeBook}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Export PDF via Print Browser
  const handlePrintPdf = () => {
    window.print();
  };

  if (!authChecked || accessDenied) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-sm w-full text-center shadow-sm">
          <svg
            className="w-10 h-10 text-amber-500 mx-auto mb-3"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v2m0 4h.01M12 3l8 4v5c0 5.25-3.5 9.74-8 11-4.5-1.26-8-5.75-8-11V7l8-4z"
            />
          </svg>
          <p className="text-sm font-semibold text-slate-700">
            Memeriksa hak akses halaman Cek Analisa...
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <Head>
        <title>
          CEK ANALISA Stok Opname (Proses 1 vs 2) | Koperasi Niaga Abadi
        </title>
      </Head>

      {/* SCREEN VIEW */}
      <div className="min-h-screen bg-slate-50 text-slate-800 pb-16 print:hidden">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
          {/* Header Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <svg
                  className="w-6 h-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"
                  />
                </svg>
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                  CEK ANALISA Stok Opname (Proses 1 vs 2)
                </h1>
                <p className="text-xs sm:text-sm text-slate-500">
                  Bandingkan hasil hitung Proses 1 dan Proses 2 per No Buku
                  (khusus status BELUM GABUNG)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/opname"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 transition"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15 19l-7-7 7-7"
                  />
                </svg>
                Input Opname
              </Link>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={compareRows.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold transition"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M14 2v6h6M8 13h8M8 17h8M10 9H8"
                  />
                </svg>
                Excel / CSV
              </button>

              <button
                type="button"
                onClick={handlePrintPdf}
                disabled={compareRows.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold transition"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2M6 14h12v8H6v-8z"
                  />
                </svg>
                PDF
              </button>
            </div>
          </div>

          {/* Search Bar + Tombol Popup Daftar Buku */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 sm:p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCompare();
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              {/* Input + Tombol Pilih Daftar Buku di Ujung + Popup Melayang */}
              <div className="relative flex-1" ref={bookDropdownRef}>
                <div className="flex items-center rounded-xl border border-slate-200 focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-500/20 bg-white overflow-hidden">
                  <div className="pl-3.5 pr-2 text-slate-400">
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z"
                      />
                    </svg>
                  </div>

                  <input
                    type="text"
                    value={noBukuInput}
                    onChange={(e) => setNoBukuInput(e.target.value)}
                    placeholder="Ketik atau pilih No Buku (misal: BK A)..."
                    className="flex-1 min-w-0 py-2.5 pr-2 outline-none text-sm font-medium uppercase bg-transparent"
                  />

                  <button
                    type="button"
                    onClick={() => setBookPopupOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 m-1 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 text-xs font-semibold shrink-0 transition"
                    title="Pilih dari Daftar No Buku BELUM GABUNG"
                  >
                    <svg
                      className="w-3.5 h-3.5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M4 6h16M4 12h16M4 18h10"
                      />
                    </svg>
                    <span>Daftar Buku ({availableBooks.length})</span>
                    <svg
                      className={`w-3.5 h-3.5 transition-transform ${
                        bookPopupOpen ? "rotate-180" : ""
                      }`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </button>
                </div>

                {/* POPUP MELAYANG DAFTAR NO BUKU */}
                {bookPopupOpen && (
                  <div className="absolute left-0 right-0 top-full mt-2 z-40 bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
                    <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-slate-800">
                          Daftar No Buku BELUM GABUNG ({availableBooks.length})
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Klik salah satu buku untuk langsung membandingkan
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBookPopupOpen(false)}
                        className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 text-xs font-bold"
                        aria-label="Tutup popup"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="p-2.5 border-b border-slate-100">
                      <input
                        type="text"
                        value={bookPopupSearch}
                        onChange={(e) => setBookPopupSearch(e.target.value)}
                        placeholder="Filter No Buku di dalam daftar..."
                        autoFocus
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 focus:border-teal-500 outline-none text-xs uppercase"
                      />
                    </div>

                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                      {loadingBooks ? (
                        <div className="p-4 text-center text-xs text-slate-400">
                          Memuat daftar No Buku...
                        </div>
                      ) : filteredBooksInPopup.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-400">
                          Tidak ada No Buku BELUM GABUNG yang cocok.
                        </div>
                      ) : (
                        filteredBooksInPopup.map((book) => {
                          const isActive =
                            activeNoBuku.toUpperCase() ===
                            book.no_buku.toUpperCase();
                          return (
                            <button
                              key={book.no_buku}
                              type="button"
                              onClick={() => handleCompare(book.no_buku)}
                              className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition ${
                                isActive
                                  ? "bg-teal-50 text-teal-900"
                                  : "hover:bg-slate-50 text-slate-700"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs sm:text-sm font-bold truncate">
                                  {book.no_buku}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  Tanggal P1: {formatShortDate(book.tgl_opname)}
                                </div>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                  book.hasP2
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-slate-200 text-slate-600"
                                }`}
                              >
                                {book.hasP2 ? "P1 & P2" : "Hanya P1"}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={loadingCompare}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-semibold transition"
                >
                  {loadingCompare ? "Memuat..." : "Bandingkan"}
                </button>
                <button
                  type="button"
                  onClick={loadAvailableBooks}
                  disabled={loadingBooks}
                  title="Muat ulang daftar No Buku BELUM GABUNG"
                  className="inline-flex items-center justify-center p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition"
                >
                  <svg
                    className={`w-4 h-4 ${loadingBooks ? "animate-spin" : ""}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                </button>
              </div>
            </form>
          </div>

          {/* Error / Warning */}
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl p-4 text-sm font-medium flex items-center gap-2.5">
              <svg
                className="w-5 h-5 shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v2m0 4h.01M10.29 3.86l-7.5 13A1 1 0 003.65 18.5h16.7a1 1 0 00.86-1.5l-7.5-13a1 1 0 00-1.72 0z"
                />
              </svg>
              <span>{errorMsg}</span>
            </div>
          )}

          {warningMsg && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl p-3.5 text-sm font-medium flex items-center gap-2.5">
              <svg
                className="w-5 h-5 shrink-0 text-amber-600"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v2m0 4h.01M10.29 3.86l-7.5 13A1 1 0 003.65 18.5h16.7a1 1 0 00.86-1.5l-7.5-13a1 1 0 00-1.72 0z"
                />
              </svg>
              <span>{warningMsg}</span>
            </div>
          )}

          {/* Header Info Proses 1 vs Proses 2 */}
          {(headerP1 || headerP2) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Kartu Proses 1 */}
              <div className="bg-white rounded-2xl border border-teal-200 p-4 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                    PROSES 1 ({activeNoBuku})
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                    {headerP1?.status ||
                      headerP1?.STATUS ||
                      (headerP1 ? "BELUM GABUNG" : "Belum Ada")}
                  </span>
                </div>
                {headerP1 ? (
                  <div className="grid grid-cols-2 gap-y-1.5 gap-x-4 text-xs text-slate-600">
                    <div>
                      <span className="text-slate-400">Tanggal:</span>{" "}
                      <strong className="text-slate-800">
                        {formatShortDate(headerP1.tgl_opname || headerP1.tanggal)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Penulis:</span>{" "}
                      <strong className="text-slate-800">
                        {headerP1.penulis || "-"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Penghitung:</span>{" "}
                      <strong className="text-slate-800">
                        {headerP1.penghitung || "-"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Pengawas:</span>{" "}
                      <strong className="text-slate-800">
                        {headerP1.pengawas || "-"}
                      </strong>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs italic text-slate-400">
                    Belum ada data Proses 1.
                  </p>
                )}
              </div>

              {/* Kartu Proses 2 */}
              <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                    PROSES 2 ({activeNoBuku})
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                    {headerP2?.status ||
                      headerP2?.STATUS ||
                      (headerP2 ? "BELUM GABUNG" : "Belum Ada")}
                  </span>
                </div>
                {headerP2 ? (
                  <div className="grid grid-cols-2 gap-y-1.5 gap-x-4 text-xs text-slate-600">
                    <div>
                      <span className="text-slate-400">Tanggal:</span>{" "}
                      <strong className="text-slate-800">
                        {formatShortDate(headerP2.tgl_opname || headerP2.tanggal)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Penulis:</span>{" "}
                      <strong className="text-slate-800">
                        {headerP2.penulis || "-"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Penghitung:</span>{" "}
                      <strong className="text-slate-800">
                        {headerP2.penghitung || "-"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Pengawas:</span>{" "}
                      <strong className="text-slate-800">
                        {headerP2.pengawas || "-"}
                      </strong>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs italic text-slate-400">
                    Belum ada data Proses 2.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* KPI Summary */}
          {compareRows.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                <div className="text-xs text-slate-500 font-medium">
                  Total Item Unik
                </div>
                <div className="text-2xl font-bold text-slate-900 mt-1">
                  {summary.totalItems}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-sm">
                <div className="text-xs text-emerald-700 font-medium">
                  Cocok (P1 = P2)
                </div>
                <div className="text-2xl font-bold text-emerald-700 mt-1">
                  {summary.cocok}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-rose-200 p-4 shadow-sm">
                <div className="text-xs text-rose-700 font-medium">
                  Selisih / Beda
                </div>
                <div className="text-2xl font-bold text-rose-700 mt-1">
                  {summary.selisih}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                <div className="text-xs text-slate-500 font-medium">
                  Total Qty (P1 vs P2)
                </div>
                <div className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                  {formatQty(summary.totalQtyP1)} vs{" "}
                  {formatQty(summary.totalQtyP2)}
                </div>
              </div>
            </div>
          )}

          {/* Filter & Table / Mobile Cards */}
          {compareRows.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              {/* Filter Bar */}
              <div className="p-3 sm:p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilterTab("ALL")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                      filterTab === "ALL"
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Semua ({summary.totalItems})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterTab("MISMATCH")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                      filterTab === "MISMATCH"
                        ? "bg-rose-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Selisih ({summary.selisih})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterTab("COCOK")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                      filterTab === "COCOK"
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Cocok ({summary.cocok})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterTab("SINGLE")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                      filterTab === "SINGLE"
                        ? "bg-amber-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Hanya 1 Proses ({summary.single})
                  </button>
                </div>

                <div className="relative w-full sm:w-64">
                  <svg
                    className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z"
                    />
                  </svg>
                  <input
                    type="text"
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                    placeholder="Cari kode / nama barang..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:border-teal-500 outline-none"
                  />
                </div>
              </div>

              {/* Mobile View Cards */}
              <div className="block md:hidden divide-y divide-slate-100">
                {filteredRows.map((r, idx) => (
                  <div
                    key={r.kd_br}
                    className={`p-3.5 space-y-2 ${
                      r.status === "COCOK" ? "bg-white" : "bg-rose-50/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-mono text-slate-400">
                          #{idx + 1} • {r.kd_br} • HPP: Rp {formatRupiah(r.hpp)}
                        </div>
                        <div className="text-sm font-bold text-slate-800">
                          {r.nama_br}
                        </div>
                      </div>
                      <StatusBadge status={r.status} />
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 rounded-xl p-2 border border-slate-100">
                      <div>
                        <div className="text-[10px] text-slate-400">Qty P1</div>
                        <div className="font-bold text-teal-700">
                          {formatQty(r.qtyP1)} {r.satuan}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Qty P2</div>
                        <div className="font-bold text-indigo-700">
                          {formatQty(r.qtyP2)} {r.satuan}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">
                          Selisih
                        </div>
                        <div
                          className={`font-bold ${
                            r.selisihQty === 0
                              ? "text-emerald-600"
                              : "text-rose-600"
                          }`}
                        >
                          {r.selisihQty > 0
                            ? `+${formatQty(r.selisihQty)}`
                            : formatQty(r.selisihQty)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop View Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-3 font-bold w-12">NO</th>
                      <th className="py-3 px-3 font-bold">KODE</th>
                      <th className="py-3 px-3 font-bold">NAMA BARANG</th>
                      <th className="py-3 px-3 font-bold">SAT</th>
                      <th className="py-3 px-3 font-bold text-right">
                        HPP (Rp)
                      </th>
                      <th className="py-3 px-3 font-bold text-right bg-teal-50/60 text-teal-800">
                        QTY P1
                      </th>
                      <th className="py-3 px-3 font-bold text-right bg-indigo-50/60 text-indigo-800">
                        QTY P2
                      </th>
                      <th className="py-3 px-3 font-bold text-right">
                        SELISIH
                      </th>
                      <th className="py-3 px-3 font-bold text-right">
                        SELISIH (Rp)
                      </th>
                      <th className="py-3 px-3 font-bold text-center">
                        STATUS
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRows.map((r, idx) => (
                      <tr
                        key={r.kd_br}
                        className={
                          r.status === "COCOK"
                            ? "hover:bg-slate-50"
                            : "bg-rose-50/30 hover:bg-rose-50/60"
                        }
                      >
                        <td className="py-2.5 px-3 text-slate-400 font-mono">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-700">
                          {r.kd_br}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">
                          {r.nama_br}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">
                          {r.satuan}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                          {formatRupiah(r.hpp)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-teal-700 bg-teal-50/20">
                          {formatQty(r.qtyP1)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-indigo-700 bg-indigo-50/20">
                          {formatQty(r.qtyP2)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-bold ${
                            r.selisihQty === 0
                              ? "text-emerald-600"
                              : "text-rose-600"
                          }`}
                        >
                          {r.selisihQty > 0
                            ? `+${formatQty(r.selisihQty)}`
                            : formatQty(r.selisihQty)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-semibold ${
                            r.selisihRp === 0
                              ? "text-slate-500"
                              : "text-rose-600"
                          }`}
                        >
                          {r.selisihRp > 0
                            ? `+${formatRupiah(r.selisihRp)}`
                            : formatRupiah(r.selisihRp)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <StatusBadge status={r.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* PRINT A4 VIEW (PDF) */}
      <div className="hidden print:block p-6 text-black bg-white text-xs">
        <div className="border-b-2 border-black pb-3 mb-4 flex justify-between items-start">
          <div>
            <h1 className="text-base font-bold uppercase">
              LAPORAN CEK ANALISA STOK OPNAME (PROSES 1 VS 2)
            </h1>
            <p className="text-[11px] text-gray-700">
              KOPERASI NIAGA ABADI • No Buku: <strong>{activeNoBuku}</strong>
            </p>
          </div>
          <div className="text-right text-[11px]">
            <div>Dicetak: {formatShortDate(new Date().toISOString())}</div>
            <div>
              Total Item: {summary.totalItems} | Cocok: {summary.cocok} |
              Selisih: {summary.selisih}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-4 text-[11px]">
          <div className="border border-gray-400 p-2 rounded">
            <div className="font-bold mb-1">PROSES 1</div>
            <div>
              Tanggal:{" "}
              {formatShortDate(headerP1?.tgl_opname || headerP1?.tanggal)}
            </div>
            <div>
              Penulis: {headerP1?.penulis || "-"} | Penghitung:{" "}
              {headerP1?.penghitung || "-"} | Pengawas:{" "}
              {headerP1?.pengawas || "-"}
            </div>
          </div>
          <div className="border border-gray-400 p-2 rounded">
            <div className="font-bold mb-1">PROSES 2</div>
            <div>
              Tanggal:{" "}
              {formatShortDate(headerP2?.tgl_opname || headerP2?.tanggal)}
            </div>
            <div>
              Penulis: {headerP2?.penulis || "-"} | Penghitung:{" "}
              {headerP2?.penghitung || "-"} | Pengawas:{" "}
              {headerP2?.pengawas || "-"}
            </div>
          </div>
        </div>

        <table className="w-full border-collapse border border-gray-400 text-[11px]">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-gray-400 p-1.5 text-left">NO</th>
              <th className="border border-gray-400 p-1.5 text-left">KODE</th>
              <th className="border border-gray-400 p-1.5 text-left">
                NAMA BARANG
              </th>
              <th className="border border-gray-400 p-1.5 text-left">SAT</th>
              <th className="border border-gray-400 p-1.5 text-right">HPP</th>
              <th className="border border-gray-400 p-1.5 text-right">
                QTY P1
              </th>
              <th className="border border-gray-400 p-1.5 text-right">
                QTY P2
              </th>
              <th className="border border-gray-400 p-1.5 text-right">
                SELISIH
              </th>
              <th className="border border-gray-400 p-1.5 text-center">
                STATUS
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.map((r, idx) => (
              <tr key={r.kd_br}>
                <td className="border border-gray-400 p-1.5">{idx + 1}</td>
                <td className="border border-gray-400 p-1.5">{r.kd_br}</td>
                <td className="border border-gray-400 p-1.5">{r.nama_br}</td>
                <td className="border border-gray-400 p-1.5">{r.satuan}</td>
                <td className="border border-gray-400 p-1.5 text-right">
                  {formatRupiah(r.hpp)}
                </td>
                <td className="border border-gray-400 p-1.5 text-right">
                  {formatQty(r.qtyP1)}
                </td>
                <td className="border border-gray-400 p-1.5 text-right">
                  {formatQty(r.qtyP2)}
                </td>
                <td className="border border-gray-400 p-1.5 text-right">
                  {r.selisihQty > 0
                    ? `+${formatQty(r.selisihQty)}`
                    : formatQty(r.selisihQty)}
                </td>
                <td className="border border-gray-400 p-1.5 text-center">
                  {r.status}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function StatusBadge({ status }: { status: CompareRow["status"] }) {
  if (status === "COCOK") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">
        <svg
          className="w-3 h-3"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M5 13l4 4L19 7"
          />
        </svg>
        COCOK
      </span>
    );
  }
  if (status === "HANYA_P1") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-700">
        Hanya P1
      </span>
    );
  }
  if (status === "HANYA_P2") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-700">
        Hanya P2
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700">
      <svg
        className="w-3 h-3"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 9v2m0 4h.01M10.29 3.86l-7.5 13A1 1 0 003.65 18.5h16.7a1 1 0 00.86-1.5l-7.5-13a1 1 0 00-1.72 0z"
        />
      </svg>
      SELISIH
    </span>
  );
}