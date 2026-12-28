"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import Head from "next/head";
import Layout from "@/components/Layout";
import { parseSearchPage, useQuickSearch } from "@/hooks/useQuickSearch";
import {
  FiPlus,
  FiSave,
  FiSearch,
  FiBox,
  FiMinus,
  FiTrash2,
  FiEdit2,
  FiCheckCircle,
  FiX,
  FiCamera,
  FiAlertTriangle,
  FiDownload,
  FiRefreshCw,
  FiFolder,
  FiClipboard,
  FiEye,
  FiInfo,
} from "react-icons/fi";

interface BarangBs {
  kd_bs?: string;
  kd_br?: string;
  nama?: string;
  NAMA?: string;
  nama_bs?: string;
  NAMA_BS?: string;
  nama_br?: string;
  merk?: string;
  satuan?: string;
  SATUAN?: string;
  nilai_anggota?: number | string;
  nilai_pcs?: number | string;
  nilai_sp?: number | string;
  hpp_terakhir?: number | string;
  hpp_akhir?: number | string;
  h_beli?: number | string;
  harga_beli?: number | string;
  hpp?: number | string;
  harga?: number | string;
  barcode?: string;
}

interface DetailBsItem {
  no_urut: number;
  kd_bs: string;
  nama_bs: string;
  satuan: string;
  hpp: number;
  qty: number;
  sub_total: number;
}

interface SavedMasterBs {
  no_buku: string;
  tgl?: string;
  Penulis?: string;
  Penghitung?: string;
  Pengawas?: string;
  UserID?: string;
  Ket?: string;
  Jenis?: string;
  status?: string;
  total?: number;
}

interface PreviewRiwayatBs {
  book: SavedMasterBs;
  items: DetailBsItem[];
}

interface SaveFeedbackModal {
  type: "success" | "error" | "warning";
  title: string;
  message: string;
}

type BookStatusFilter = "ALL" | "BELUM GABUNG" | "SUDAH GABUNG";

const QUICK_PAGE_STEP = 5;
const DRAFT_KEY = "opname_bs_draft_data";
// Salinan editan yang belum pasti tersimpan di server, satu kunci per No. Buku
const PENDING_EDIT_PREFIX = "opname_bs_pending_edit_";

interface PendingEditBs {
  noBuku: string;
  tanggal: string;
  penulis: string;
  penghitung: string;
  pengawas: string;
  catatan: string;
  items: DetailBsItem[];
}

const readPendingEdit = (key: string): PendingEditBs | null => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "null");
    return parsed?.noBuku && Array.isArray(parsed.items) ? parsed : null;
  } catch {
    return null;
  }
};

const findPendingEdit = (): PendingEditBs | null => {
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(PENDING_EDIT_PREFIX)) continue;
    const pending = readPendingEdit(key);
    if (pending) return pending;
  }
  return null;
};

const getTodayLocalDate = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const normalizeDateInput = (raw: string | undefined | null): string => {
  const s = String(raw || "").trim();
  if (!s) return getTodayLocalDate();
  const datePart = s.split("T")[0].split(" ")[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return datePart;
  }
  return getTodayLocalDate();
};

const formatShortDate = (raw: string | undefined | null): string => {
  const s = String(raw || "").trim();
  if (!s) return "";
  const datePart = s.split("T")[0].split(" ")[0];
  const parts = datePart.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return datePart;
};

const isEditableStatus = (status: string | undefined | null): boolean => {
  const st = String(status || "").trim().toUpperCase();
  return st === "" || st === "BELUM GABUNG";
};

const getBsCode = (b: BarangBs): string =>
  String(b.kd_bs || b.kd_br || "").trim().toUpperCase();

const getBsName = (b: BarangBs): string =>
  String(b.nama_bs || b.NAMA_BS || b.nama || b.NAMA || b.nama_br || "-").trim();

const getBsHpp = (b: BarangBs): number => {
  const raw =
    b.nilai_sp ??
    b.nilai_pcs ??
    b.nilai_anggota ??
    b.hpp_terakhir ??
    b.hpp_akhir ??
    b.h_beli ??
    b.harga_beli ??
    b.hpp ??
    b.harga ??
    0;
  const num = typeof raw === "string" ? parseFloat(raw) : Number(raw);
  return Number.isFinite(num) ? num : 0;
};

export default function SoBsPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [currentUserId, setCurrentUserId] = useState("ADMIN");

  // Mode Input Baru / Edit Buku Tersimpan
  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [editingNoBuku, setEditingNoBuku] = useState<string | null>(null);

  // Header Form
  const [noBuku, setNoBuku] = useState("");
  const [noBukuExists, setNoBukuExists] = useState(false);
  const [checkingNoBuku, setCheckingNoBuku] = useState(false);
  const [tanggal, setTanggal] = useState(() => getTodayLocalDate());
  const [penulis, setPenulis] = useState("");
  const [penghitung, setPenghitung] = useState("");
  const [pengawas, setPengawas] = useState("");
  const [catatan, setCatatan] = useState("-");

  // Detail Items
  const [items, setItems] = useState<DetailBsItem[]>([]);

  // Modal Riwayat & Daftar Buku SO BS
  const [showBooksModal, setShowBooksModal] = useState(false);
  const [bookList, setBookList] = useState<SavedMasterBs[]>([]);
  const [bookSearch, setBookSearch] = useState("");
  const [bookStatusFilter, setBookStatusFilter] =
    useState<BookStatusFilter>("ALL");
  const [loadingBooks, setLoadingBooks] = useState(false);
  const [loadingBookDetails, setLoadingBookDetails] = useState(false);
  const [previewData, setPreviewData] = useState<PreviewRiwayatBs | null>(null);

  // Ref Tabel & Input
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const noBukuInputRef = useRef<HTMLInputElement>(null);
  const penulisInputRef = useRef<HTMLInputElement>(null);
  const penghitungInputRef = useRef<HTMLInputElement>(null);
  const pengawasInputRef = useRef<HTMLInputElement>(null);
  const quickInputRef = useRef<HTMLInputElement>(null);
  const modalQuickInputRef = useRef<HTMLInputElement>(null);
  const bookSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileQtyInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const desktopQtyInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const quickOptionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const bsEndpointRef = useRef<string>("bs");
  const bsMasterMapRef = useRef<Map<string, BarangBs>>(new Map());
  const hasInitialFocusedRef = useRef(false);

  // Quick Search / Barcode
  const [showQuickDropdown, setShowQuickDropdown] = useState(false);
  const [quickHighlight, setQuickHighlight] = useState(0);

  // Kamera Barcode Scanner
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const html5QrCodeRef = useRef<any>(null);

  // Modal Edit/Hapus Baris & Konfirmasi Simpan
  const [selectedItemIndex, setSelectedItemIndex] = useState<number | null>(
    null
  );
  const [showActionModal, setShowActionModal] = useState(false);
  const [showSaveConfirmModal, setShowSaveConfirmModal] = useState(false);
  const [saveFeedbackModal, setSaveFeedbackModal] =
    useState<SaveFeedbackModal | null>(null);

  const rawApiUrl =
    process.env.NEXT_PUBLIC_API_URL || "http://103.125.42.217:8081/api";
  const apiUrl = rawApiUrl.replace(/\/$/, "");

  const {
    keyword: quickKeyword,
    results: quickResults,
    totalFound: quickTotal,
    searching: quickSearching,
    error: quickError,
    hasMore: quickHasMore,
    loadingMore: quickLoadingMore,
    loadMore: loadMoreQuick,
    change: changeQuickSearch,
    clear: clearQuickSearch,
    lookup: lookupQuick,
  } = useQuickSearch<BarangBs>({
    fetchPage: (...args) => fetchBarangPage(...args),
    getCode: getBsCode,
    getName: getBsName,
    onPick: (barang) => addItemToList(barang),
    enabled: isMounted && authChecked,
  });

  useEffect(() => {
    setQuickHighlight(0);
  }, [quickKeyword]);

  const MASTER_ENDPOINT = `${apiUrl}/master-opname-bs`;
  const DETAIL_ENDPOINT = `${apiUrl}/detail-opname-bs`;

  const formatAngka = (val: number | string | undefined | null) => {
    if (!val && val !== 0) return "0";
    const num = typeof val === "string" ? parseFloat(val) : val;
    if (isNaN(num)) return "0";
    return Math.round(num).toLocaleString("id-ID");
  };

  const focusQuickInput = (immediate = false) => {
    const run = () => {
      if (quickInputRef.current) {
        quickInputRef.current.focus();
        quickInputRef.current.select();
        quickInputRef.current.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }
    };
    if (immediate) run();
    else setTimeout(run, 50);
  };

  const applyDraftFromStorage = () => {
    const savedData = localStorage.getItem(DRAFT_KEY);
    if (!savedData) {
      setNoBuku("");
      setTanggal(getTodayLocalDate());
      setPenulis("");
      setPenghitung("");
      setPengawas("");
      setCatatan("-");
      setItems([]);
      return;
    }

    try {
      const parsed = JSON.parse(savedData);
      setNoBuku(parsed.noBuku || "");
      setTanggal(parsed.tanggal || getTodayLocalDate());
      setPenulis(parsed.penulis || "");
      setPenghitung(parsed.penghitung || "");
      setPengawas(parsed.pengawas || "");
      setCatatan(parsed.catatan || "-");
      if (Array.isArray(parsed.items)) {
        setItems(
          parsed.items.map((it: any, idx: number) => ({
            no_urut: idx + 1,
            kd_bs: String(it.kd_bs || "").trim().toUpperCase(),
            nama_bs: String(it.nama_bs || it.nama_br || "-").trim(),
            satuan: String(it.satuan || "PCS").trim(),
            hpp: Number(it.hpp) || 0,
            qty: Number(it.qty) || 0,
            sub_total: Number(it.sub_total) || 0,
          }))
        );
      } else {
        setItems([]);
      }
    } catch {
      setNoBuku("");
      setTanggal(getTodayLocalDate());
      setItems([]);
    }
  };

  const saveCurrentCreateDraft = () => {
    if (formMode !== "create") return;
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        noBuku,
        tanggal,
        penulis,
        penghitung,
        pengawas,
        catatan,
        items,
      })
    );
  };

  // Cek hak akses (Admin, Pengurus, Karyawan)
  useEffect(() => {
    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    if (!token) {
      router.replace("/login");
      return;
    }

    try {
      const storedUser = localStorage.getItem("user");
      if (storedUser) {
        const u = JSON.parse(storedUser);
        const role = String(u.role || u.Hak || u.level_user || "")
          .trim()
          .toLowerCase();

        const isAllowed =
          role === "admin" ||
          role === "pengurus" ||
          role === "karyawan" ||
          role === "super admin" ||
          role === "superadmin" ||
          role === "kasir" ||
          Number(u.level_user) === 1 ||
          u.is_admin === true ||
          u.is_admin === 1;

        if (!isAllowed) {
          router.replace("/");
          return;
        }
        setCurrentUserId(
          String(u.username || u.name || u.nama || "ADMIN").toUpperCase()
        );
      }
    } catch (e) {
      console.error("Gagal membaca data user:", e);
    }

    setAuthChecked(true);
  }, [router]);

  // Load Draft Otomatis
  useEffect(() => {
    applyDraftFromStorage();
    setIsMounted(true);
  }, []);

  const restorePendingEdit = (pending: PendingEditBs) => {
    setFormMode("edit");
    setEditingNoBuku(pending.noBuku);
    setNoBuku(pending.noBuku);
    setNoBukuExists(false);
    setTanggal(pending.tanggal);
    setPenulis(pending.penulis);
    setPenghitung(pending.penghitung);
    setPengawas(pending.pengawas);
    setCatatan(pending.catatan);
    setItems(pending.items);
    setPreviewData(null);
    setShowBooksModal(false);
    setSaveFeedbackModal({
      type: "warning",
      title: "Ada Editan Belum Tersimpan",
      message: `Perubahan SO BS "${pending.noBuku}" (${pending.items.length} item) sebelumnya gagal tersimpan ke server. Datanya sudah dipulihkan dari perangkat ini. Periksa lalu simpan kembali.`,
    });
  };

  // Pulihkan editan yang gagal tersimpan (mis. koneksi putus di tengah simpan)
  useEffect(() => {
    if (!isMounted || !authChecked) return;
    const pending = findPendingEdit();
    if (pending) restorePendingEdit(pending);
  }, [isMounted, authChecked]);

  // Fokus otomatis ke No Buku saat halaman pertama kali dibuka
  useEffect(() => {
    if (isMounted && authChecked && !hasInitialFocusedRef.current) {
      hasInitialFocusedRef.current = true;
      const timer = setTimeout(() => {
        noBukuInputRef.current?.focus();
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [isMounted, authChecked]);

  // Simpan Draft Otomatis saat mode create
  useEffect(() => {
    if (!isMounted || formMode !== "create") return;
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        noBuku,
        tanggal,
        penulis,
        penghitung,
        pengawas,
        catatan,
        items,
      })
    );
  }, [
    noBuku,
    tanggal,
    penulis,
    penghitung,
    pengawas,
    catatan,
    items,
    formMode,
    isMounted,
  ]);

  useEffect(() => {
    if (!showQuickDropdown) return;
    const el = quickOptionRefs.current[quickHighlight];
    if (el) el.scrollIntoView({ block: "nearest" });
  }, [quickHighlight, showQuickDropdown]);

  // Pindahkan fokus ke input di dalam popup melayang saat popup pencarian terbuka
  useEffect(() => {
    if (showQuickDropdown) {
      const timer = setTimeout(() => {
        const el = modalQuickInputRef.current;
        if (el) {
          el.focus();
          const len = el.value.length;
          try {
            el.setSelectionRange(len, len);
          } catch {}
        }
      }, 20);
      return () => clearTimeout(timer);
    }
  }, [showQuickDropdown]);

  useEffect(() => {
    return () => {
      if (html5QrCodeRef.current) {
        try {
          html5QrCodeRef.current.stop();
        } catch {}
      }
    };
  }, []);

  const getHeaders = () => {
    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    return {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  // Cek duplikat No Buku di mode Input Baru
  const checkDuplicateNoBuku = async (rawVal: string): Promise<boolean> => {
    if (formMode === "edit") {
      setNoBukuExists(false);
      return false;
    }

    const normalized = rawVal.trim().toUpperCase();
    if (!normalized) {
      setNoBukuExists(false);
      return false;
    }

    setCheckingNoBuku(true);
    try {
      const res = await fetch(
        `${MASTER_ENDPOINT}?no_buku=${encodeURIComponent(
          normalized
        )}&search=${encodeURIComponent(normalized)}`,
        { headers: getHeaders() }
      );
      if (!res.ok) return false;

      const json = await res.json().catch(() => null);
      if (typeof json?.exists === "boolean") {
        setNoBukuExists(json.exists);
        return json.exists;
      }

      const list = Array.isArray(json?.data)
        ? json.data
        : Array.isArray(json)
        ? json
        : [];
      const exists = list.some(
        (r: any) =>
          String(r?.no_buku || "")
            .trim()
            .toUpperCase() === normalized
      );
      setNoBukuExists(exists);
      return exists;
    } catch {
      return false;
    } finally {
      setCheckingNoBuku(false);
    }
  };

  useEffect(() => {
    if (!isMounted || formMode === "edit") return;
    const normalized = noBuku.trim();
    if (!normalized) {
      setNoBukuExists(false);
      return;
    }

    const timer = setTimeout(() => {
      checkDuplicateNoBuku(normalized);
    }, 450);

    return () => clearTimeout(timer);
  }, [noBuku, formMode, isMounted]);

  // Fetch helper dengan fallback ?no_buku= <-> /{no_buku} agar aman untuk '/'
  const fetchWithNoBukuFallback = async (
    baseUrl: string,
    targetNoBuku: string,
    init: RequestInit
  ): Promise<Response> => {
    const hasSlash = targetNoBuku.includes("/");
    const queryUrl = `${baseUrl}?no_buku=${encodeURIComponent(targetNoBuku)}`;
    const pathUrl = `${baseUrl}/${encodeURIComponent(targetNoBuku)}`;

    try {
      let res = await fetch(hasSlash ? queryUrl : pathUrl, init);
      if (!res.ok && res.status === 404) {
        res = await fetch(hasSlash ? pathUrl : queryUrl, init);
      }
      return res;
    } catch (primaryErr) {
      if (!hasSlash) {
        return fetch(queryUrl, init);
      }
      throw primaryErr;
    }
  };

  // Muat Daftar Riwayat Buku SO BS Tersimpan
  const loadSavedBooks = async (keyword = "") => {
    setLoadingBooks(true);
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (keyword.trim()) {
        params.set("search", keyword.trim());
      }
      const res = await fetch(`${MASTER_ENDPOINT}?${params.toString()}`, {
        headers: getHeaders(),
      });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const json = await res.json().catch(() => null);
      const rawList = Array.isArray(json?.data)
        ? json.data
        : Array.isArray(json)
        ? json
        : [];

      const mapped: SavedMasterBs[] = rawList
        .map((r: any) => ({
          no_buku: String(r?.no_buku || "").trim().toUpperCase(),
          tgl: String(r?.tgl || r?.tanggal || ""),
          Penulis: String(r?.Penulis ?? r?.penulis ?? "")
            .trim()
            .toUpperCase(),
          Penghitung: String(r?.Penghitung ?? r?.penghitung ?? "")
            .trim()
            .toUpperCase(),
          Pengawas: String(r?.Pengawas ?? r?.pengawas ?? "")
            .trim()
            .toUpperCase(),
          UserID: String(r?.UserID ?? r?.user_id ?? "").trim(),
          Ket: String(r?.Ket ?? r?.ket ?? "-"),
          Jenis: String(r?.Jenis ?? r?.jenis ?? "BS"),
          status: String(r?.status ?? r?.STATUS ?? "BELUM GABUNG")
            .trim()
            .toUpperCase(),
          total: Number(r?.total ?? 0) || 0,
        }))
        .filter((b: SavedMasterBs) => b.no_buku !== "");

      setBookList(mapped);
    } catch (err) {
      console.error("Gagal memuat daftar buku SO BS:", err);
      setBookList([]);
    } finally {
      setLoadingBooks(false);
    }
  };

  // Lengkapi nama barang BS dari master /bs jika detail-opname-bs belum menyertakan nama
  const resolveMissingBsNames = async (
    list: DetailBsItem[]
  ): Promise<DetailBsItem[]> => {
    const getMissingCodes = (rows: DetailBsItem[]) =>
      Array.from(
        new Set(
          rows
            .filter(
              (it) =>
                (!it.nama_bs || it.nama_bs === "-") &&
                !bsMasterMapRef.current.has(it.kd_bs)
            )
            .map((it) => it.kd_bs)
        )
      );

    let missingCodes = getMissingCodes(list);

    if (missingCodes.length > 0) {
      const token =
        localStorage.getItem("token") || localStorage.getItem("auth_token");
      const headers: Record<string, string> = {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      const candidates = Array.from(
        new Set([bsEndpointRef.current, "bs", "bsss"])
      );
      let activeSlug = bsEndpointRef.current;
      let firstRes: Response | null = null;

      for (const slug of candidates) {
        const res = await fetch(`${apiUrl}/${slug}?page=1&limit=500`, {
          headers,
        });
        if (res.status !== 404) {
          activeSlug = slug;
          bsEndpointRef.current = slug;
          firstRes = res;
          break;
        }
      }

      if (firstRes && firstRes.ok) {
        const firstJson = await firstRes.json().catch(() => null);
        const firstRows: BarangBs[] = Array.isArray(firstJson)
          ? firstJson
          : Array.isArray(firstJson?.data)
          ? firstJson.data
          : [];
        firstRows.forEach((b) => {
          const code = getBsCode(b);
          if (code) bsMasterMapRef.current.set(code, b);
        });

        const totalPages = Math.min(
          Number(
            firstJson?.pagination?.total_pages ??
              firstJson?.meta?.last_page ??
              firstJson?.last_page ??
              1
          ) || 1,
          10
        );

        if (totalPages > 1 && getMissingCodes(list).length > 0) {
          const pages = Array.from({ length: totalPages - 1 }, (_, i) => i + 2);
          const rest = await Promise.all(
            pages.map(async (page) => {
              try {
                const r = await fetch(
                  `${apiUrl}/${activeSlug}?page=${page}&limit=500`,
                  { headers }
                );
                if (!r.ok) return [];
                const j = await r.json().catch(() => null);
                return Array.isArray(j)
                  ? j
                  : Array.isArray(j?.data)
                  ? j.data
                  : [];
              } catch {
                return [];
              }
            })
          );
          rest.flat().forEach((b: BarangBs) => {
            const code = getBsCode(b);
            if (code) bsMasterMapRef.current.set(code, b);
          });
        }
      }

      // Fallback per kode jika masih ada yang belum ketemu
      missingCodes = getMissingCodes(list);
      for (let i = 0; i < missingCodes.length; i += 10) {
        const batch = missingCodes.slice(i, i + 10);
        await Promise.all(
          batch.map(async (code) => {
            try {
              const { list: found } = await fetchBarangPage(
                code,
                1,
                50,
                new AbortController().signal
              );
              const exact =
                found.find((b) => getBsCode(b) === code) || found[0];
              if (exact) {
                bsMasterMapRef.current.set(code, exact);
              }
            } catch {}
          })
        );
      }
    }

    return list.map((it) => {
      const master = bsMasterMapRef.current.get(it.kd_bs);
      if (!master) return it;
      const resolvedName = getBsName(master);
      return {
        ...it,
        nama_bs:
          it.nama_bs && it.nama_bs !== "-"
            ? it.nama_bs
            : resolvedName || "-",
        satuan:
          it.satuan && it.satuan !== "-"
            ? it.satuan
            : String(master.satuan || master.SATUAN || "PCS").trim(),
      };
    });
  };

  // Ambil detail item dari server untuk Preview Riwayat atau Edit
  const fetchBookDetailItems = async (
    targetNoBuku: string
  ): Promise<DetailBsItem[]> => {
    const res = await fetchWithNoBukuFallback(DETAIL_ENDPOINT, targetNoBuku, {
      method: "GET",
      headers: getHeaders(),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || json?.status === false) {
      throw new Error(
        json?.message ||
          `Gagal mengambil detail SO BS "${targetNoBuku}" (HTTP ${res.status}).`
      );
    }

    const rawDetails = Array.isArray(json?.data)
      ? json.data
      : Array.isArray(json)
      ? json
      : [];

    const mapped: DetailBsItem[] = rawDetails.map((d: any, idx: number) => {
      const hppVal = Number(d?.nilai ?? d?.hpp ?? d?.harga ?? 0) || 0;
      const qtyVal = Number(d?.qty ?? d?.QTY ?? 0) || 0;
      const subVal =
        Number(d?.subtotal ?? d?.sub_total ?? hppVal * qtyVal) || 0;
      const rawName = String(
        d?.nama_bs ??
          d?.NAMA_BS ??
          d?.nama_barang ??
          d?.nm_bs ??
          d?.bs?.nama_bs ??
          d?.bs?.nama ??
          d?.bs?.NAMA ??
          d?.barang_bs?.nama ??
          d?.barang?.nama ??
          d?.nama ??
          d?.NAMA ??
          d?.nama_br ??
          ""
      ).trim();

      return {
        no_urut: idx + 1,
        kd_bs: String(d?.kd_bs || d?.KD_BS || d?.kd_br || "")
          .trim()
          .toUpperCase(),
        nama_bs: rawName || "-",
        satuan: String(
          d?.satuan || d?.SATUAN || d?.bs?.satuan || "PCS"
        ).trim(),
        hpp: hppVal,
        qty: qtyVal,
        sub_total: subVal,
      };
    });

    return resolveMissingBsNames(mapped);
  };

  // Buka Preview Detail Riwayat (hanya lihat tanpa mengubah mode edit)
  const handlePreviewBook = async (book: SavedMasterBs) => {
    setLoadingBookDetails(true);
    try {
      const loaded = await fetchBookDetailItems(book.no_buku);
      setPreviewData({ book, items: loaded });
    } catch (err: any) {
      setSaveFeedbackModal({
        type: "error",
        title: "Gagal Memuat Riwayat",
        message: err?.message || "Tidak dapat mengambil detail buku SO BS.",
      });
    } finally {
      setLoadingBookDetails(false);
    }
  };

  // Muat buku ke Form Edit (khusus status BELUM GABUNG)
  const handleSelectBookToEdit = async (
    book: SavedMasterBs,
    preloadedItems?: DetailBsItem[]
  ) => {
    if (!isEditableStatus(book.status)) {
      setSaveFeedbackModal({
        type: "warning",
        title: "Tidak Dapat Diedit",
        message: `Buku "${book.no_buku}" berstatus ${book.status}. Hanya buku berstatus BELUM GABUNG yang dapat diedit.`,
      });
      return;
    }

    const pending = readPendingEdit(PENDING_EDIT_PREFIX + book.no_buku);
    if (pending) {
      saveCurrentCreateDraft();
      restorePendingEdit(pending);
      return;
    }

    setLoadingBookDetails(true);
    try {
      const loaded =
        preloadedItems ?? (await fetchBookDetailItems(book.no_buku));

      saveCurrentCreateDraft();

      setFormMode("edit");
      setEditingNoBuku(book.no_buku);
      setNoBuku(book.no_buku);
      setNoBukuExists(false);
      setTanggal(normalizeDateInput(book.tgl));
      setPenulis(String(book.Penulis || "").toUpperCase());
      setPenghitung(String(book.Penghitung || "").toUpperCase());
      setPengawas(String(book.Pengawas || "").toUpperCase());
      setCatatan(String(book.Ket || "-") || "-");
      setItems(loaded);
      setPreviewData(null);
      setShowBooksModal(false);
      focusQuickInput();
    } catch (err: any) {
      setSaveFeedbackModal({
        type: "error",
        title: "Gagal Memuat Edit",
        message: err?.message || "Tidak dapat mengambil detail buku SO BS.",
      });
    } finally {
      setLoadingBookDetails(false);
    }
  };

  const handleCancelEdit = () => {
    if (editingNoBuku) {
      const pendingKey = PENDING_EDIT_PREFIX + editingNoBuku.trim().toUpperCase();
      if (localStorage.getItem(pendingKey)) {
        const discard = window.confirm(
          `Editan "${editingNoBuku}" belum tersimpan dan rinciannya di server mungkin sudah kosong. Yakin ingin membuang salinan di perangkat ini?`
        );
        if (!discard) return;
        localStorage.removeItem(pendingKey);
      }
    }
    setFormMode("create");
    setEditingNoBuku(null);
    setNoBukuExists(false);
    applyDraftFromStorage();
    setTimeout(() => {
      noBukuInputRef.current?.focus();
    }, 50);
  };

  const playBeep = () => {
    try {
      const audioCtx = new (window.AudioContext ||
        (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(800, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.15);
    } catch {}
  };

  const addItemToList = (barang: BarangBs) => {
    const code = getBsCode(barang);
    if (code) {
      bsMasterMapRef.current.set(code, barang);
    }

    const targetIndex = items.length;
    const hpp = getBsHpp(barang);

    const newItem: DetailBsItem = {
      no_urut: targetIndex + 1,
      kd_bs: code,
      nama_bs: getBsName(barang),
      satuan: String(barang.satuan || barang.SATUAN || "PCS").trim(),
      hpp,
      qty: 1,
      sub_total: hpp,
    };

    setItems((prev) => [...prev, newItem]);
    clearQuickSearch();
    setShowQuickDropdown(false);

    setTimeout(() => {
      const isMobile =
        typeof window !== "undefined" && window.innerWidth < 768;
      const inputEl = isMobile
        ? mobileQtyInputRefs.current[targetIndex]
        : desktopQtyInputRefs.current[targetIndex];
      if (inputEl) {
        inputEl.focus();
        inputEl.select();
        inputEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 60);
  };

  // Cari data BS langsung dari BSController (/bs, fallback ke /bsss bila 404)
  const fetchBarangPage = async (
    keyword: string,
    page: number,
    limit: number,
    signal: AbortSignal
  ) => {
    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };

    const candidates = Array.from(
      new Set([bsEndpointRef.current, "bs", "bsss"])
    );
    for (const slug of candidates) {
      const res = await fetch(
        `${apiUrl}/${slug}?search=${encodeURIComponent(
          keyword
        )}&page=${page}&limit=${limit}`,
        { headers, signal }
      );
      if (res.status === 404) continue;
      if (res.status === 401) router.replace("/login");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      bsEndpointRef.current = slug;
      const result = parseSearchPage<BarangBs>(await res.json());
      result.list.forEach((b) => {
        const code = getBsCode(b);
        if (code) bsMasterMapRef.current.set(code, b);
      });
      return result;
    }
    throw new Error("Data BS tidak ditemukan di server");
  };

  const handleQuickSearchChange = (keyword: string) => {
    changeQuickSearch(keyword);
    setShowQuickDropdown(Boolean(keyword.trim()));
  };

  const handleQuickSearchKeyDown = async (
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    const total = quickResults.length;
    if (showQuickDropdown && total > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (quickHighlight >= total - 1 && quickHasMore) void loadMoreQuick();
        setQuickHighlight((prev) => Math.min(total - 1, prev + 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setQuickHighlight((prev) => Math.max(0, prev - 1));
        return;
      }
      if (e.key === "PageDown") {
        e.preventDefault();
        setQuickHighlight((prev) =>
          Math.min(total - 1, prev + QUICK_PAGE_STEP)
        );
        return;
      }
      if (e.key === "PageUp") {
        e.preventDefault();
        setQuickHighlight((prev) => Math.max(0, prev - QUICK_PAGE_STEP));
        return;
      }
      if (e.key === "Home") {
        e.preventDefault();
        setQuickHighlight(0);
        return;
      }
      if (e.key === "End") {
        e.preventDefault();
        setQuickHighlight(total - 1);
        return;
      }
    }

    if (e.key === "Escape") {
      e.preventDefault();
      setShowQuickDropdown(false);
      focusQuickInput(true);
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      const kw = quickKeyword.trim();
      if (!kw) return;
      if (showQuickDropdown && quickResults[quickHighlight]) {
        addItemToList(quickResults[quickHighlight]);
        return;
      }
      const barang = await lookupQuick();
      if (barang) addItemToList(barang);
      else if (barang === null) {
        setSaveFeedbackModal({
          type: "warning",
          title: "Barang Tidak Ditemukan",
          message: `Barang BS "${kw}" tidak ditemukan.`,
        });
      }
    }
  };

  const startCamera = () => {
    setCameraError("");
    setShowCameraModal(true);
    if (!(window as any).Html5Qrcode) {
      const script = document.createElement("script");
      script.src = "https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js";
      script.async = true;
      script.onload = () => initScanner();
      script.onerror = () =>
        setCameraError("Gagal memuat modul kamera scanner.");
      document.body.appendChild(script);
    } else {
      setTimeout(() => initScanner(), 100);
    }
  };

  const initScanner = () => {
    const Html5Qrcode = (window as any).Html5Qrcode;
    if (!Html5Qrcode) return;
    try {
      const html5QrCode = new Html5Qrcode("camera-reader-bs");
      html5QrCodeRef.current = html5QrCode;
      html5QrCode
        .start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 250, height: 160 } },
          (decodedText: string) => {
            playBeep();
            stopCamera();
            handleQuickSearchChange(decodedText);
          },
          () => {}
        )
        .catch(() =>
          setCameraError("Izin kamera ditolak atau kamera tidak ditemukan.")
        );
    } catch {}
  };

  const stopCamera = () => {
    if (html5QrCodeRef.current) {
      try {
        html5QrCodeRef.current
          .stop()
          .then(() => {
            html5QrCodeRef.current?.clear();
            html5QrCodeRef.current = null;
            setShowCameraModal(false);
          })
          .catch(() => setShowCameraModal(false));
      } catch {
        setShowCameraModal(false);
      }
    } else {
      setShowCameraModal(false);
    }
  };

  const handleQtyChange = (index: number, val: string) => {
    const cleaned = val.replace(/\D/g, "");
    if (cleaned.length > 4) return;
    const qty = cleaned === "" ? 0 : parseInt(cleaned, 10);
    setItems((prev) => {
      const updated = [...prev];
      const item = updated[index];
      updated[index] = { ...item, qty, sub_total: item.hpp * qty };
      return updated;
    });
  };

  const handleQtyAdjust = (index: number, delta: number) => {
    setItems((prev) => {
      const updated = [...prev];
      const item = updated[index];
      const newQty = Math.max(0, Math.min(9999, (item.qty || 0) + delta));
      updated[index] = { ...item, qty: newQty, sub_total: item.hpp * newQty };
      return updated;
    });
  };

  const handleQtyKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      focusQuickInput(true);
    }
  };

  const handleClearCurrentRow = () => {
    if (selectedItemIndex === null) return;
    setItems((prev) =>
      prev
        .filter((_, idx) => idx !== selectedItemIndex)
        .map((it, idx) => ({ ...it, no_urut: idx + 1 }))
    );
    setShowActionModal(false);
    setSelectedItemIndex(null);
    focusQuickInput(true);
  };

  const grandTotal = items.reduce((acc, curr) => acc + curr.sub_total, 0);
  const totalQty = items.reduce((acc, item) => acc + (item.qty || 0), 0);

  const handleRequestSimpan = () => {
    if (loading) return;
    const cleanNoBuku = noBuku.trim().toUpperCase();
    if (!cleanNoBuku) {
      setSaveFeedbackModal({
        type: "warning",
        title: "Nomor Buku Kosong",
        message: "Nomor Buku SO BS wajib diisi!",
      });
      return;
    }
    if (formMode === "create" && noBukuExists) {
      setSaveFeedbackModal({
        type: "error",
        title: "Nomor Buku Duplikat",
        message: `Nomor Buku "${cleanNoBuku}" sudah ada! Gunakan menu Riwayat & Edit jika ingin mengubahnya.`,
      });
      return;
    }
    if (!penulis.trim() || !penghitung.trim() || !pengawas.trim()) {
      setSaveFeedbackModal({
        type: "warning",
        title: "Data Petugas Belum Lengkap",
        message: "Penulis, Penghitung, dan Pengawas wajib diisi.",
      });
      return;
    }
    if (items.length === 0) {
      setSaveFeedbackModal({
        type: "warning",
        title: "Daftar Kosong",
        message: "Belum ada item BS yang diinput pada tabel.",
      });
      return;
    }
    setShowSaveConfirmModal(true);
  };

  const executeSimpan = async () => {
    setShowSaveConfirmModal(false);
    setLoading(true);
    const isEdit = formMode === "edit" && editingNoBuku !== null;
    const cleanNoBuku = (isEdit ? editingNoBuku : noBuku).trim().toUpperCase();

    const pendingKey = PENDING_EDIT_PREFIX + cleanNoBuku;

    let masterCreatedInThisRun = false;

    try {
      if (!isEdit) {
        const isDup = noBukuExists || (await checkDuplicateNoBuku(cleanNoBuku));
        if (isDup) {
          throw new Error(`Nomor Buku "${cleanNoBuku}" sudah terdaftar!`);
        }
      }

      const masterPayload = {
        no_buku: cleanNoBuku,
        tgl: tanggal,
        Penulis: penulis.trim().toUpperCase(),
        Penghitung: penghitung.trim().toUpperCase(),
        Pengawas: pengawas.trim().toUpperCase(),
        UserID: currentUserId,
        Ket: catatan || "-",
        Jenis: "BS",
        status: "BELUM GABUNG",
      };

      const masterInit: RequestInit = {
        method: isEdit ? "PUT" : "POST",
        headers: getHeaders(),
        body: JSON.stringify(masterPayload),
      };

      const masterRes = isEdit
        ? await fetchWithNoBukuFallback(MASTER_ENDPOINT, cleanNoBuku, masterInit)
        : await fetch(MASTER_ENDPOINT, masterInit);

      const masterJson = await masterRes.json().catch(() => null);
      if (!masterRes.ok || masterJson?.status === false) {
        throw new Error(
          masterJson?.message || "Gagal menyimpan Master SO BS."
        );
      }

      if (!isEdit) {
        masterCreatedInThisRun = true;
      }

      // Sesuai struktur kolom SQL Server Detail_Opname_BS:
      // no_buku, kd_bs, qty, nilai, subtotal, no_urut
      const detailPayload = items.map((it, idx) => ({
        no_buku: cleanNoBuku,
        kd_bs: it.kd_bs,
        qty: it.qty,
        nilai: it.hpp,
        subtotal: it.sub_total,
        no_urut: idx + 1,
      }));

      const postDetail = async () => {
        const detailRes = await fetch(DETAIL_ENDPOINT, {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify(detailPayload),
        });
        const detailJson = await detailRes.json().catch(() => null);
        if (!detailRes.ok || detailJson?.status === false) {
          throw new Error(
            detailJson?.message || "Gagal menyimpan Detail SO BS."
          );
        }
      };

      if (isEdit) {
        // Rincian lama harus dihapus sebelum yang baru dikirim, jadi simpan
        // salinan di perangkat dulu. Jika ini gagal, penghapusan tidak dijalankan.
        try {
          const pending: PendingEditBs = {
            noBuku: cleanNoBuku,
            tanggal,
            penulis,
            penghitung,
            pengawas,
            catatan,
            items,
          };
          localStorage.setItem(pendingKey, JSON.stringify(pending));
        } catch {
          throw new Error(
            "Memori perangkat penuh, salinan pengaman tidak bisa dibuat. Rincian lama tidak diubah."
          );
        }

        const replaceDetail = async () => {
          const delRes = await fetchWithNoBukuFallback(
            DETAIL_ENDPOINT,
            cleanNoBuku,
            { method: "DELETE", headers: getHeaders() }
          );
          const delJson = await delRes.json().catch(() => null);
          // 404 = rincian sudah kosong, misalnya dari percobaan simpan sebelumnya
          if (
            delRes.status !== 404 &&
            (!delRes.ok || delJson?.status === false)
          ) {
            throw new Error(
              delJson?.message || "Gagal memperbarui detail SO BS lama."
            );
          }
          await postDetail();
        };

        try {
          await replaceDetail();
        } catch (firstErr) {
          console.error("Simpan detail SO BS gagal, mencoba ulang:", firstErr);
          await new Promise((r) => setTimeout(r, 1500));
          await replaceDetail();
        }
        localStorage.removeItem(pendingKey);
      } else {
        await postDetail();
      }

      const savedCount = items.length;
      const savedQty = totalQty;

      if (isEdit) {
        setFormMode("create");
        setEditingNoBuku(null);
        setNoBukuExists(false);
        applyDraftFromStorage();
      } else {
        localStorage.removeItem(DRAFT_KEY);
        setNoBuku("");
        setNoBukuExists(false);
        setCatatan("-");
        setItems([]);
      }

      setSaveFeedbackModal({
        type: "success",
        title: isEdit ? "SO BS Diperbarui" : "SO BS Tersimpan",
        message: isEdit
          ? `Perubahan SO BS "${cleanNoBuku}" (${savedCount} item, ${formatAngka(
              savedQty
            )} qty) berhasil disimpan.`
          : `Data SO BS "${cleanNoBuku}" (${savedCount} item, ${formatAngka(
              savedQty
            )} qty) berhasil disimpan.`,
      });
    } catch (err: any) {
      if (masterCreatedInThisRun) {
        try {
          await fetchWithNoBukuFallback(MASTER_ENDPOINT, cleanNoBuku, {
            method: "DELETE",
            headers: getHeaders(),
          });
        } catch {}
      }

      setSaveFeedbackModal({
        type: "error",
        title: isEdit ? "Gagal Memperbarui" : "Gagal Menyimpan",
        message:
          (err?.message || "Terjadi kesalahan koneksi ke server.") +
          (isEdit && localStorage.getItem(pendingKey)
            ? " Editan Anda aman tersimpan di perangkat ini. Tekan Simpan lagi setelah koneksi normal."
            : ""),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPdf = () => {
    if (items.length === 0) {
      setSaveFeedbackModal({
        type: "warning",
        title: "Belum Ada Data",
        message: "Belum ada item BS untuk diunduh sebagai PDF.",
      });
      return;
    }
    const prevTitle = document.title;
    const safeNoBuku = (noBuku.trim().toUpperCase() || "DRAFT").replace(
      /\s+/g,
      "_"
    );
    document.title = `SO_BS_${safeNoBuku}_${tanggal}`;
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
    }, 500);
  };

  if (!isMounted || !authChecked) {
    return (
      <Layout>
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          Memeriksa hak akses...
        </div>
      </Layout>
    );
  }

  const currentSelectedItem =
    selectedItemIndex !== null ? items[selectedItemIndex] : null;
  const isEditMode = formMode === "edit" && editingNoBuku !== null;
  const normalizedNoBuku = noBuku.trim().toUpperCase();

  const filteredBooks = bookList.filter((b) => {
    if (bookStatusFilter === "BELUM GABUNG" && !isEditableStatus(b.status)) {
      return false;
    }
    if (bookStatusFilter === "SUDAH GABUNG" && isEditableStatus(b.status)) {
      return false;
    }
    const q = bookSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      b.no_buku.toLowerCase().includes(q) ||
      String(b.Penulis || "").toLowerCase().includes(q) ||
      String(b.Penghitung || "").toLowerCase().includes(q) ||
      String(b.Pengawas || "").toLowerCase().includes(q)
    );
  });

  const previewTotalQty = previewData
    ? previewData.items.reduce((acc, it) => acc + (it.qty || 0), 0)
    : 0;
  const previewGrandTotal = previewData
    ? previewData.items.reduce((acc, it) => acc + (it.sub_total || 0), 0)
    : 0;

  return (
    <Layout>
      <Head>
        <title>Proses Stok Opname BS - Naripo</title>
      </Head>

      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
          header,
          nav,
          footer,
          .no-print {
            display: none !important;
          }
          body {
            background: #ffffff !important;
            color: #000000 !important;
          }
        }
      `}</style>

      {/* BACKGROUND DIBEDAKAN: NUANSA AMBER / ORANYE HANGAT */}
      <div className="no-print w-full max-w-none px-2 sm:px-4 py-3 sm:py-6 pb-24 lg:pb-8 bg-amber-50/80 text-slate-800 rounded-2xl shadow-sm border border-amber-200">
        {/* Header Card */}
        <div className="bg-white border border-amber-200 rounded-xl p-3 sm:p-4 mb-2.5 sm:mb-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <div className="p-2 sm:p-2.5 rounded-lg text-white shadow-sm shrink-0 bg-gradient-to-tr from-amber-600 to-orange-500">
                {isEditMode ? (
                  <FiEdit2 className="w-5 h-5 sm:w-6 sm:h-6" />
                ) : (
                  <FiBox className="w-5 h-5 sm:w-6 sm:h-6" />
                )}
              </div>
              <div>
                <h1 className="text-base sm:text-xl font-bold tracking-wide text-slate-900 leading-tight">
                  {isEditMode
                    ? `Edit SO BS (${editingNoBuku})`
                    : "Proses Stok Opname BS"}
                </h1>
                <p className="text-[11px] sm:text-xs font-semibold tracking-wider text-amber-700">
                  -BARANG RUSAK (BS){isEditMode ? " • MODE EDIT" : ""}-
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/opname/halamanopname"
                className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 px-3 py-1.5 rounded-lg transition"
              >
                <FiClipboard className="w-3.5 h-3.5" />
                Stok Opname
              </Link>

              <button
                type="button"
                onClick={() => {
                  setBookSearch("");
                  setBookStatusFilter("ALL");
                  setPreviewData(null);
                  setShowBooksModal(true);
                  loadSavedBooks("");
                }}
                className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-amber-800 bg-amber-100 hover:bg-amber-200 border border-amber-300 px-3 py-1.5 rounded-lg transition"
              >
                <FiFolder className="w-3.5 h-3.5" />
                Riwayat &amp; Edit SO BS
              </button>

              {isEditMode ? (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="inline-flex items-center gap-1 text-[10px] sm:text-xs text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-1 rounded-full font-semibold"
                >
                  <FiX className="w-3 h-3" /> Batal Edit
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-xs text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                  Draft SO BS Tersimpan Otomatis
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Banner Informasi Mode Edit */}
        {isEditMode && (
          <div className="bg-amber-100/80 border border-amber-300 text-amber-950 rounded-xl px-3 py-2 mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <FiInfo className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Sedang mengedit data SO BS{" "}
                <strong className="font-mono">{editingNoBuku}</strong>. Draft
                Input Baru Anda tetap aman tersimpan.
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowBooksModal(true);
                  loadSavedBooks("");
                }}
                className="text-amber-900 hover:text-amber-950 font-bold underline"
              >
                Ganti Buku
              </button>
              <button
                type="button"
                onClick={handleCancelEdit}
                className="text-slate-700 hover:text-slate-900 font-semibold"
              >
                Kembali ke Input Baru
              </button>
            </div>
          </div>
        )}

        {/* Sticky Form Header + Scan Barcode */}
        <div className="sticky top-14 sm:top-16 z-30 bg-amber-50/95 backdrop-blur-xs pt-1 pb-2 -mx-2 px-2 sm:-mx-4 sm:px-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 sm:gap-5 bg-white p-2.5 sm:p-4 rounded-xl border border-amber-200 mb-2 sm:mb-3 shadow-xs">
            <div className="space-y-1.5 sm:space-y-3">
              <div>
                <div className="flex items-center gap-2 sm:gap-4">
                  <label className="w-20 sm:w-28 font-semibold text-[11px] sm:text-sm text-slate-600 shrink-0">
                    No Buku :
                  </label>
                  <input
                    ref={noBukuInputRef}
                    type="text"
                    enterKeyHint="next"
                    value={noBuku}
                    readOnly={isEditMode}
                    onChange={(e) => !isEditMode && setNoBuku(e.target.value)}
                    onBlur={() => {
                      if (!isEditMode) checkDuplicateNoBuku(noBuku);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        penulisInputRef.current?.focus();
                      }
                    }}
                    placeholder="BK BS 01..."
                    className={`flex-1 uppercase border rounded-lg px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none font-semibold ${
                      isEditMode
                        ? "bg-amber-50 border-amber-300 text-amber-950 cursor-not-allowed"
                        : noBukuExists
                        ? "bg-red-50/50 border-red-500 focus:border-red-500 text-slate-900"
                        : "bg-slate-50 border-slate-300 focus:border-amber-500 focus:bg-white text-slate-900"
                    }`}
                  />
                </div>
                {!isEditMode && checkingNoBuku && (
                  <p className="text-[10px] text-slate-500 mt-0.5 ml-22 sm:ml-32">
                    Mengecek nomor buku SO BS...
                  </p>
                )}
                {!isEditMode && noBukuExists && (
                  <p className="text-[10px] text-red-600 font-semibold mt-0.5 flex items-center gap-1 ml-22 sm:ml-32">
                    <FiAlertTriangle className="w-3 h-3 shrink-0" />
                    Nomor buku &quot;{normalizedNoBuku}&quot; sudah terdaftar!
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 sm:gap-4">
                <label className="w-20 sm:w-28 font-semibold text-[11px] sm:text-sm text-slate-600 shrink-0">
                  Tanggal :
                </label>
                <input
                  type="date"
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  className="flex-1 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-amber-500 focus:bg-white text-slate-900"
                />
              </div>

              <div className="flex items-center gap-2 sm:gap-4">
                <label className="w-20 sm:w-28 font-semibold text-[11px] sm:text-sm text-slate-600 shrink-0">
                  Penulis :
                </label>
                <input
                  ref={penulisInputRef}
                  type="text"
                  enterKeyHint="next"
                  value={penulis}
                  onChange={(e) => setPenulis(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      penghitungInputRef.current?.focus();
                    }
                  }}
                  placeholder="NAMA PENULIS..."
                  className="flex-1 uppercase bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-amber-500 focus:bg-white text-slate-900 font-medium"
                />
              </div>
            </div>

            <div className="space-y-1.5 sm:space-y-3">
              <div className="flex items-center gap-2 sm:gap-4">
                <label className="w-20 sm:w-28 font-semibold text-[11px] sm:text-sm text-slate-600 shrink-0">
                  Penghitung :
                </label>
                <input
                  ref={penghitungInputRef}
                  type="text"
                  enterKeyHint="next"
                  value={penghitung}
                  onChange={(e) => setPenghitung(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      pengawasInputRef.current?.focus();
                    }
                  }}
                  placeholder="NAMA PENGHITUNG..."
                  className="flex-1 uppercase bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-amber-500 focus:bg-white text-slate-900 font-medium"
                />
              </div>

              <div className="flex items-center gap-2 sm:gap-4">
                <label className="w-20 sm:w-28 font-semibold text-[11px] sm:text-sm text-slate-600 shrink-0">
                  Pengawas :
                </label>
                <input
                  ref={pengawasInputRef}
                  type="text"
                  enterKeyHint="next"
                  value={pengawas}
                  onChange={(e) => setPengawas(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      focusQuickInput(true);
                    }
                  }}
                  placeholder="NAMA PENGAWAS..."
                  className="flex-1 uppercase bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-amber-500 focus:bg-white text-slate-900 font-medium"
                />
              </div>
            </div>
          </div>

          {/* Scan Barcode BS */}
          <div className="relative bg-white p-2 sm:p-3 rounded-xl border border-amber-300 shadow-sm">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <FiSearch className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={quickInputRef}
                  type="text"
                  enterKeyHint="search"
                  value={quickKeyword}
                  onChange={(e) => handleQuickSearchChange(e.target.value)}
                  onKeyDown={handleQuickSearchKeyDown}
                  placeholder="Scan Barcode / Ketik Nama Barang BS (↑↓ / PgUp PgDn)"
                  className="w-full bg-slate-50 border-2 border-amber-500 rounded-lg pl-8 sm:pl-9 pr-8 py-1.5 sm:py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-amber-600"
                />
                {quickKeyword && (
                  <button
                    type="button"
                    onClick={() => {
                      clearQuickSearch();
                      setShowQuickDropdown(false);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <FiX className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={startCamera}
                className="bg-gradient-to-r from-amber-600 to-orange-500 hover:from-amber-700 hover:to-orange-600 text-white px-3 py-1.5 sm:py-2 rounded-lg font-bold flex items-center gap-1.5 shadow-xs active:scale-95 transition shrink-0 text-xs sm:text-sm"
              >
                <FiCamera className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="hidden sm:inline">Kamera</span>
              </button>
            </div>
          </div>
        </div>

        {/* Info Jumlah */}
        <div className="flex items-center justify-between text-[11px] sm:text-xs text-slate-700 px-1 mb-2">
          <span className="font-semibold">
            Daftar Barang BS Dihitung
            {isEditMode ? ` (Edit ${editingNoBuku})` : ""}
          </span>
          <span className="font-bold text-amber-800">
            {items.length} Item ({formatAngka(totalQty)} Qty)
          </span>
        </div>

        {/* Tampilan HP */}
        <div className="md:hidden space-y-2 mb-4">
          {items.length === 0 ? (
            <div className="rounded-xl border border-amber-200 bg-white p-5 text-center text-xs text-slate-500">
              Belum ada barang BS. Scan barcode atau ketik nama/kode di atas.
            </div>
          ) : (
            items.map((item, idx) => (
              <div
                key={`m-${item.kd_bs}-${idx}`}
                onClick={() => {
                  setSelectedItemIndex(idx);
                  setShowActionModal(true);
                }}
                className="rounded-xl border border-amber-200 bg-white p-2.5 space-y-2 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-mono">
                      <span className="font-bold text-amber-700">
                        #{idx + 1}
                      </span>
                      <span className="text-blue-700 font-semibold">
                        {item.kd_bs}
                      </span>
                      <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800 border border-amber-200">
                        {item.satuan}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-900 mt-0.5 break-words">
                      {item.nama_bs}
                    </p>
                  </div>
                  <FiEdit2 className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                </div>

                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                  <div className="text-[11px]">
                    <span className="text-slate-400 block text-[9px]">HPP</span>
                    <span className="font-mono font-bold text-orange-700">
                      {formatAngka(item.hpp)}
                    </span>
                  </div>

                  <div
                    className="flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleQtyAdjust(idx, -1)}
                      className="bg-amber-50 text-amber-800 border border-amber-300 rounded w-6 h-7 flex items-center justify-center"
                    >
                      <FiMinus className="w-3 h-3" />
                    </button>
                    <input
                      ref={(el) => {
                        mobileQtyInputRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      enterKeyHint="done"
                      maxLength={4}
                      value={item.qty}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => handleQtyChange(idx, e.target.value)}
                      onKeyDown={handleQtyKeyDown}
                      className="w-11 h-7 bg-white text-center text-slate-900 rounded border border-amber-400 font-mono text-xs font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => handleQtyAdjust(idx, 1)}
                      className="bg-amber-50 text-amber-800 border border-amber-300 rounded w-6 h-7 flex items-center justify-center"
                    >
                      <FiPlus className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="text-right text-[11px]">
                    <span className="text-slate-400 block text-[9px]">
                      SUB TOTAL
                    </span>
                    <span className="font-mono font-bold text-emerald-700">
                      {formatAngka(item.sub_total)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Tampilan Tablet & PC */}
        <div
          ref={tableContainerRef}
          className="hidden md:block overflow-x-auto border border-amber-200 bg-white rounded-xl mb-4 max-h-[550px] overflow-y-auto shadow-xs"
        >
          <table className="w-full text-left border-collapse text-xs md:text-sm">
            <thead className="sticky top-0 z-10">
              <tr className="bg-amber-100/80 text-slate-800">
                <th className="p-2.5 border-b border-r border-amber-200 w-14 text-center">
                  NO
                </th>
                <th className="p-2.5 border-b border-r border-amber-200 w-28">
                  KODE BS
                </th>
                <th className="p-2.5 border-b border-r border-amber-200">
                  NAMA BARANG BS
                </th>
                <th className="p-2.5 border-b border-r border-amber-200 w-16 text-center">
                  SAT
                </th>
                <th className="p-2.5 border-b border-r border-amber-200 w-28 text-right">
                  HPP
                </th>
                <th className="p-2.5 border-b border-r border-amber-200 w-32 text-center">
                  QTY
                </th>
                <th className="p-2.5 border-b border-amber-200 w-28 text-right">
                  SUB TOTAL
                </th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="p-6 text-center text-slate-500 text-xs md:text-sm"
                  >
                    Belum ada barang BS. Scan barcode atau ketik nama/kode di atas.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => (
                  <tr
                    key={`${item.kd_bs}-${idx}`}
                    onClick={() => {
                      setSelectedItemIndex(idx);
                      setShowActionModal(true);
                    }}
                    className="hover:bg-amber-50/70 cursor-pointer border-b border-slate-100"
                  >
                    <td className="p-2 border-r border-slate-100 text-center font-bold text-amber-700">
                      {idx + 1}
                    </td>
                    <td className="p-2 border-r border-slate-100 font-mono font-medium text-blue-700">
                      {item.kd_bs}
                    </td>
                    <td className="p-2 border-r border-slate-100 font-medium text-slate-900">
                      {item.nama_bs}
                    </td>
                    <td className="p-2 border-r border-slate-100 text-center text-slate-600">
                      {item.satuan}
                    </td>
                    <td className="p-2 border-r border-slate-100 text-right font-mono text-orange-700">
                      {formatAngka(item.hpp)}
                    </td>
                    <td
                      className="p-1.5 border-r border-slate-100 text-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleQtyAdjust(idx, -1)}
                          className="bg-amber-50 text-amber-800 border border-amber-300 rounded w-6 h-7 flex items-center justify-center"
                        >
                          <FiMinus className="w-3 h-3" />
                        </button>
                        <input
                          ref={(el) => {
                            desktopQtyInputRefs.current[idx] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          enterKeyHint="done"
                          maxLength={4}
                          value={item.qty}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => handleQtyChange(idx, e.target.value)}
                          onKeyDown={handleQtyKeyDown}
                          className="w-12 bg-white text-center text-slate-900 py-0.5 rounded border border-amber-400 font-mono text-sm font-bold"
                        />
                        <button
                          type="button"
                          onClick={() => handleQtyAdjust(idx, 1)}
                          className="bg-amber-50 text-amber-800 border border-amber-300 rounded w-6 h-7 flex items-center justify-center"
                        >
                          <FiPlus className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                    <td className="p-2 text-right font-mono font-bold text-emerald-700">
                      {formatAngka(item.sub_total)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Catatan & Grand Total */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-6 items-center mb-5">
          <div className="lg:col-span-2 space-y-1">
            <label className="text-xs sm:text-sm font-semibold text-slate-700">
              Catatan :
            </label>
            <input
              type="text"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              className="w-full bg-white border border-amber-300 rounded-lg px-3 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-amber-600 text-slate-900"
            />
          </div>
          <div className="bg-white border-2 border-amber-300 p-2.5 sm:p-4 rounded-xl text-right shadow-xs">
            <span className="text-[10px] sm:text-xs text-slate-500 font-bold block mb-0.5">
              {items.length} ITEM ({formatAngka(totalQty)} QTY) • GRAND TOTAL (Rp) :
            </span>
            <span className="text-xl sm:text-3xl font-extrabold text-amber-700 font-mono">
              {formatAngka(grandTotal)}
            </span>
          </div>
        </div>

        {/* Tombol Simpan, Batal Edit & PDF */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={handleRequestSimpan}
            disabled={loading || (!isEditMode && noBukuExists)}
            className="w-full sm:w-auto bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white px-6 py-2.5 rounded-lg font-bold flex items-center justify-center gap-2 shadow-xs transition text-sm sm:text-base"
          >
            <FiSave className="w-4 h-4 sm:w-5 sm:h-5" />
            {loading
              ? isEditMode
                ? "Memperbarui..."
                : "Menyimpan..."
              : isEditMode
              ? "Simpan Perubahan SO BS"
              : "Simpan SO BS"}
          </button>

          {isEditMode && (
            <button
              type="button"
              onClick={handleCancelEdit}
              disabled={loading}
              className="w-full sm:w-auto bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 px-5 py-2.5 rounded-lg font-bold flex items-center justify-center gap-2 shadow-xs transition text-sm sm:text-base"
            >
              <FiX className="w-4 h-4 sm:w-5 sm:h-5" />
              Batal Edit
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={items.length === 0}
            className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white px-5 py-2.5 rounded-lg font-bold flex items-center justify-center gap-2 shadow-xs transition text-sm sm:text-base"
          >
            <FiDownload className="w-4 h-4 sm:w-5 sm:h-5" />
            Download PDF
          </button>
        </div>

        {/* MODAL PENCARIAN BARANG BS MELAYANG FULL (HP / TAB / PC) */}
        {showQuickDropdown && (
          <div
            onClick={() => setShowQuickDropdown(false)}
            className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs z-[80] flex items-center justify-center p-2 sm:p-4 md:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl h-[92dvh] sm:h-[86vh] bg-white border border-amber-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            >
              {/* Header Modal Pencarian BS */}
              <div className="px-3.5 py-2.5 sm:px-4 sm:py-3 bg-amber-600 text-white flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <FiSearch className="w-4 h-4 sm:w-5 sm:h-5 text-amber-100 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm sm:text-base leading-tight truncate">
                      Cari Barang SO BS
                    </h3>
                    <p className="text-[11px] text-amber-100">
                      {quickSearching
                        ? "Sedang mencari data BS..."
                        : `Ditemukan ${quickTotal} barang BS`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQuickDropdown(false)}
                  className="text-white/85 hover:text-white bg-white/10 hover:bg-white/20 p-1.5 rounded-lg transition shrink-0"
                  title="Tutup Pencarian"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>

              {/* Input Pencarian di dalam Modal */}
              <div className="p-2.5 sm:p-3 bg-amber-50/60 border-b border-amber-200 shrink-0">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <FiSearch className="w-4 h-4 text-amber-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={modalQuickInputRef}
                      type="text"
                      enterKeyHint="search"
                      value={quickKeyword}
                      onChange={(e) => handleQuickSearchChange(e.target.value)}
                      onKeyDown={handleQuickSearchKeyDown}
                      placeholder="Ketik nama BS, kode BS, atau merk..."
                      className="w-full bg-white border-2 border-amber-500 rounded-xl pl-9 pr-9 py-2 sm:py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-500/20"
                    />
                    {quickKeyword && (
                      <button
                        type="button"
                        onClick={() => {
                          clearQuickSearch();
                          modalQuickInputRef.current?.focus();
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                        title="Hapus kata kunci"
                      >
                        <FiX className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowQuickDropdown(false);
                      startCamera();
                    }}
                    className="bg-gradient-to-r from-amber-600 to-orange-500 hover:from-amber-700 hover:to-orange-600 text-white px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl font-bold flex items-center gap-1.5 shadow-xs active:scale-95 transition shrink-0 text-xs sm:text-sm"
                    title="Buka Kamera Barcode Scanner"
                  >
                    <FiCamera className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span className="hidden sm:inline">Kamera</span>
                  </button>
                </div>
              </div>

              {/* Daftar Hasil Pencarian (Scrollable Penuh) */}
              <div
                onScroll={(e) => {
                  const el = e.currentTarget;
                  if (
                    quickHasMore &&
                    el.scrollHeight - el.scrollTop - el.clientHeight < 300
                  ) {
                    void loadMoreQuick();
                  }
                }}
                className="flex-1 overflow-y-auto p-2.5 sm:p-3 space-y-1.5 bg-white"
              >
                {quickSearching ? (
                  <div className="py-12 text-center text-slate-500 text-xs sm:text-sm">
                    Mencari barang BS...
                  </div>
                ) : quickError ? (
                  <div className="py-12 text-center text-slate-600 text-xs sm:text-sm space-y-3">
                    <p>Pencarian gagal, koneksi ke server bermasalah.</p>
                    <button
                      type="button"
                      onClick={() => handleQuickSearchChange(quickKeyword)}
                      className="px-4 py-2 rounded-lg bg-slate-800 text-white font-bold"
                    >
                      Coba Lagi
                    </button>
                  </div>
                ) : quickResults.length === 0 ? (
                  <div className="py-12 text-center text-slate-500 text-xs sm:text-sm">
                    Barang BS tidak ditemukan. Coba kata kunci lain.
                  </div>
                ) : (
                  quickResults.map((b, idx) => {
                    const isHighlighted = idx === quickHighlight;
                    return (
                      <div
                        key={`${getBsCode(b)}-${idx}`}
                        ref={(el) => {
                          quickOptionRefs.current[idx] = el;
                        }}
                        onMouseEnter={() => setQuickHighlight(idx)}
                        onClick={() => addItemToList(b)}
                        className={`p-2.5 sm:p-3 rounded-xl cursor-pointer flex justify-between items-center gap-3 transition border ${
                          isHighlighted
                            ? "bg-amber-50 border-amber-500 ring-1 ring-amber-500"
                            : "bg-slate-50/80 hover:bg-amber-50/60 border-slate-200 hover:border-amber-300"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-amber-700 text-xs flex flex-wrap items-center gap-1.5 mb-0.5">
                            <span className="font-bold">{getBsCode(b)}</span>
                            {b.merk && (
                              <span className="text-[10px] text-amber-800 bg-amber-100/80 px-1.5 py-0.5 rounded border border-amber-200 font-sans font-semibold">
                                {b.merk}
                              </span>
                            )}
                          </div>
                          <div className="text-slate-900 font-semibold text-xs sm:text-sm break-words">
                            {getBsName(b)}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[10px] sm:text-xs text-slate-500">
                            Sat:{" "}
                            <span className="font-semibold">
                              {b.satuan || b.SATUAN || "PCS"}
                            </span>
                          </div>
                          <div className="text-orange-700 font-mono text-xs sm:text-sm font-bold">
                            {formatAngka(getBsHpp(b))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                {quickHasMore && !quickSearching && (
                  <button
                    type="button"
                    onClick={() => void loadMoreQuick()}
                    disabled={quickLoadingMore}
                    className="w-full py-3 text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-50 rounded-xl"
                  >
                    {quickLoadingMore ? "Memuat..." : "Tampilkan lebih banyak"}
                  </button>
                )}
              </div>

              {/* Footer Modal Pencarian */}
              <div className="px-3 py-2.5 bg-amber-50/60 border-t border-amber-200 flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] text-slate-600 hidden sm:inline">
                  Gunakan ↑↓ / PgUp PgDn • Enter untuk pilih • Esc untuk tutup
                </span>
                <span className="text-[11px] text-slate-600 sm:hidden">
                  Ketuk barang BS untuk pilih
                </span>
                <button
                  type="button"
                  onClick={() => setShowQuickDropdown(false)}
                  className="bg-slate-200 hover:bg-slate-300 text-slate-800 px-5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition active:scale-95"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL RIWAYAT & EDIT BUKU SO BS */}
        {showBooksModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[65] p-3 sm:p-4">
            <div className="bg-white border border-slate-200 w-full max-w-2xl rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[88vh] animate-in fade-in zoom-in-95 duration-150">
              <div className="p-3.5 sm:p-4 bg-amber-600 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FiFolder className="w-5 h-5" />
                  <div>
                    <h3 className="font-bold text-sm sm:text-base leading-tight">
                      Riwayat &amp; Daftar Buku SO BS
                    </h3>
                    <p className="text-[11px] text-amber-100">
                      Lihat detail riwayat atau edit buku yang masih BELUM GABUNG
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBooksModal(false)}
                  className="text-white/80 hover:text-white p-1 rounded-lg"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>

              {/* Search & Filter Status */}
              <div className="p-3 border-b border-slate-200 bg-slate-50 space-y-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    bookSearchInputRef.current?.blur();
                    loadSavedBooks(bookSearch);
                  }}
                  className="flex gap-2"
                >
                  <div className="relative flex-1">
                    <FiSearch className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={bookSearchInputRef}
                      type="text"
                      enterKeyHint="search"
                      value={bookSearch}
                      onChange={(e) => setBookSearch(e.target.value)}
                      placeholder="Cari No Buku, Penulis, Penghitung, Pengawas..."
                      className="w-full bg-white border border-slate-300 rounded-lg pl-9 pr-3 py-1.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loadingBooks}
                    className="bg-amber-600 hover:bg-amber-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold shrink-0"
                  >
                    Cari
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBookSearch("");
                      loadSavedBooks("");
                    }}
                    disabled={loadingBooks}
                    title="Refresh"
                    className="border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1.5 rounded-lg shrink-0"
                  >
                    <FiRefreshCw
                      className={`w-3.5 h-3.5 ${
                        loadingBooks ? "animate-spin" : ""
                      }`}
                    />
                  </button>
                </form>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { key: "ALL", label: "Semua" },
                      { key: "BELUM GABUNG", label: "Belum Gabung" },
                      { key: "SUDAH GABUNG", label: "Sudah Gabung" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setBookStatusFilter(tab.key)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition border ${
                        bookStatusFilter === tab.key
                          ? "bg-amber-600 text-white border-amber-600"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-amber-50"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                  <span className="ml-auto text-[11px] text-slate-500 font-medium">
                    {filteredBooks.length} buku
                  </span>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {loadingBooks || loadingBookDetails ? (
                  <p className="py-10 text-center text-xs sm:text-sm text-slate-500">
                    {loadingBookDetails
                      ? "Memuat detail item SO BS..."
                      : "Memuat daftar riwayat buku SO BS..."}
                  </p>
                ) : filteredBooks.length === 0 ? (
                  <p className="py-10 text-center text-xs sm:text-sm text-slate-500">
                    Tidak ada buku SO BS yang sesuai.
                  </p>
                ) : (
                  filteredBooks.map((b) => {
                    const editable = isEditableStatus(b.status);
                    return (
                      <div
                        key={b.no_buku}
                        className="bg-white hover:bg-amber-50/40 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-extrabold text-sm text-amber-800">
                              {b.no_buku}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                              {formatShortDate(b.tgl) || "-"}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                editable
                                  ? "bg-amber-50 text-amber-800 border-amber-200"
                                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
                              }`}
                            >
                              {b.status || "BELUM GABUNG"}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 truncate">
                            Penulis: <strong>{b.Penulis || "-"}</strong> • Hitung:{" "}
                            <strong>{b.Penghitung || "-"}</strong> • Pengawas:{" "}
                            <strong>{b.Pengawas || "-"}</strong>
                          </p>
                          {b.Ket && b.Ket !== "-" && (
                            <p className="text-[11px] text-slate-500 truncate">
                              Ket: {b.Ket}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {typeof b.total === "number" && b.total > 0 && (
                            <span className="font-mono font-bold text-xs text-teal-700 mr-1">
                              Rp {formatAngka(b.total)}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handlePreviewBook(b)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition"
                          >
                            <FiEye className="w-3.5 h-3.5" />
                            Lihat
                          </button>
                          {editable && (
                            <button
                              type="button"
                              onClick={() => handleSelectBookToEdit(b)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition"
                            >
                              <FiEdit2 className="w-3.5 h-3.5" />
                              Edit
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowBooksModal(false)}
                  className="bg-slate-200 hover:bg-slate-300 text-slate-800 px-5 py-1.5 rounded-lg text-xs font-bold"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL PREVIEW DETAIL RIWAYAT SO BS */}
        {previewData && (
          <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center z-[70] p-3 sm:p-4">
            <div className="bg-white border border-slate-200 w-full max-w-3xl rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[88vh] animate-in fade-in zoom-in-95 duration-150">
              <div className="p-3.5 sm:p-4 bg-slate-800 text-white flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <FiEye className="w-4 h-4 text-amber-300 shrink-0" />
                    <h3 className="font-bold text-sm sm:text-base truncate">
                      Detail Riwayat SO BS: {previewData.book.no_buku}
                    </h3>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Tanggal: {formatShortDate(previewData.book.tgl) || "-"} •
                    Status: {previewData.book.status || "BELUM GABUNG"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewData(null)}
                  className="text-white/80 hover:text-white p-1 rounded-lg"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 bg-amber-50/60 border-b border-amber-200 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div>
                  <span className="text-slate-500 block text-[10px]">
                    Penulis
                  </span>
                  <strong className="text-slate-900">
                    {previewData.book.Penulis || "-"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">
                    Penghitung
                  </span>
                  <strong className="text-slate-900">
                    {previewData.book.Penghitung || "-"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">
                    Pengawas
                  </span>
                  <strong className="text-slate-900">
                    {previewData.book.Pengawas || "-"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">
                    Catatan
                  </span>
                  <strong className="text-slate-900">
                    {previewData.book.Ket || "-"}
                  </strong>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3">
                {previewData.items.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-500">
                    Tidak ada detail item pada buku ini.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700">
                          <th className="p-2 border-b border-slate-200 text-center w-10">
                            NO
                          </th>
                          <th className="p-2 border-b border-slate-200 w-24">
                            KODE BS
                          </th>
                          <th className="p-2 border-b border-slate-200">
                            NAMA BARANG BS
                          </th>
                          <th className="p-2 border-b border-slate-200 text-center w-14">
                            SAT
                          </th>
                          <th className="p-2 border-b border-slate-200 text-right w-24">
                            HPP
                          </th>
                          <th className="p-2 border-b border-slate-200 text-center w-14">
                            QTY
                          </th>
                          <th className="p-2 border-b border-slate-200 text-right w-28">
                            SUB TOTAL
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {previewData.items.map((it, idx) => (
                          <tr
                            key={`pv-${it.kd_bs}-${idx}`}
                            className="border-b border-slate-100"
                          >
                            <td className="p-2 text-center text-slate-500 font-semibold">
                              {idx + 1}
                            </td>
                            <td className="p-2 font-mono text-blue-700">
                              {it.kd_bs}
                            </td>
                            <td className="p-2 text-slate-900 font-medium">
                              {it.nama_bs}
                            </td>
                            <td className="p-2 text-center text-slate-600">
                              {it.satuan}
                            </td>
                            <td className="p-2 text-right font-mono text-orange-700">
                              {formatAngka(it.hpp)}
                            </td>
                            <td className="p-2 text-center font-mono font-bold">
                              {it.qty}
                            </td>
                            <td className="p-2 text-right font-mono font-bold text-emerald-700">
                              {formatAngka(it.sub_total)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="p-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs">
                  <span className="text-slate-600">
                    Total: <strong>{previewData.items.length} Item</strong> (
                    {formatAngka(previewTotalQty)} Qty) •{" "}
                  </span>
                  <span className="font-mono font-extrabold text-amber-700 text-sm">
                    Rp {formatAngka(previewGrandTotal)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {isEditableStatus(previewData.book.status) && (
                    <button
                      type="button"
                      onClick={() =>
                        handleSelectBookToEdit(
                          previewData.book,
                          previewData.items
                        )
                      }
                      className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <FiEdit2 className="w-3.5 h-3.5" />
                      Edit Buku Ini
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPreviewData(null)}
                    className="bg-slate-200 hover:bg-slate-300 text-slate-800 px-4 py-1.5 rounded-lg text-xs font-bold"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal Konfirmasi Simpan */}
        {showSaveConfirmModal && (
          <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-[70] p-4">
            <div className="bg-white w-full max-w-md rounded-2xl overflow-hidden shadow-2xl">
              <div className="p-4 bg-amber-600 text-white flex justify-between items-center">
                <h3 className="font-bold text-sm sm:text-base">
                  {isEditMode
                    ? "Konfirmasi Update SO BS"
                    : "Konfirmasi Simpan SO BS"}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowSaveConfirmModal(false)}
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>
              <div className="p-4 space-y-2 text-xs sm:text-sm">
                <p>
                  {isEditMode ? "Perbarui" : "Simpan"} data SO BS No. Buku{" "}
                  <strong className="font-mono">
                    {normalizedNoBuku}
                  </strong>{" "}
                  ({items.length} item, {formatAngka(totalQty)} qty)?
                </p>
                <p className="font-bold text-amber-700 font-mono">
                  Grand Total: Rp {formatAngka(grandTotal)}
                </p>
              </div>
              <div className="p-3 bg-slate-50 flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowSaveConfirmModal(false)}
                  className="flex-1 bg-white border border-slate-300 py-2 rounded-xl text-xs font-bold"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={executeSimpan}
                  className="flex-1 bg-amber-600 text-white py-2 rounded-xl text-xs font-bold"
                >
                  {isEditMode ? "OK, Perbarui" : "OK, Simpan"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Feedback */}
        {saveFeedbackModal && (
          <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-[75] p-4">
            <div className="bg-white w-full max-w-sm rounded-2xl overflow-hidden shadow-2xl">
              <div
                className={`p-4 flex items-center gap-2 text-white ${
                  saveFeedbackModal.type === "success"
                    ? "bg-emerald-600"
                    : saveFeedbackModal.type === "warning"
                    ? "bg-amber-500"
                    : "bg-red-600"
                }`}
              >
                {saveFeedbackModal.type === "success" ? (
                  <FiCheckCircle className="w-5 h-5" />
                ) : (
                  <FiAlertTriangle className="w-5 h-5" />
                )}
                <h3 className="font-bold text-sm">
                  {saveFeedbackModal.title}
                </h3>
              </div>
              <div className="p-4 text-xs sm:text-sm text-slate-700">
                {saveFeedbackModal.message}
              </div>
              <div className="p-3 bg-slate-50 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    const wasSuccess = saveFeedbackModal.type === "success";
                    setSaveFeedbackModal(null);
                    if (wasSuccess) {
                      setTimeout(() => {
                        noBukuInputRef.current?.focus();
                      }, 50);
                    }
                  }}
                  className="px-5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold"
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Kamera */}
        {showCameraModal && (
          <div className="fixed inset-0 bg-slate-900/75 flex items-center justify-center z-[60] p-4">
            <div className="bg-white w-full max-w-sm rounded-2xl overflow-hidden shadow-2xl">
              <div className="p-3 bg-amber-600 text-white flex items-center justify-between">
                <span className="font-bold text-sm">Scan Barcode BS</span>
                <button type="button" onClick={stopCamera}>
                  <FiX className="w-5 h-5" />
                </button>
              </div>
              <div className="p-4">
                {cameraError ? (
                  <p className="text-red-600 text-xs text-center py-6">
                    {cameraError}
                  </p>
                ) : (
                  <div
                    id="camera-reader-bs"
                    className="w-full h-64 bg-slate-900 rounded-xl overflow-hidden"
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* Modal Edit / Hapus Baris */}
        {showActionModal && currentSelectedItem && selectedItemIndex !== null && (
          <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white w-full max-w-md rounded-2xl overflow-hidden shadow-2xl">
              <div className="p-4 bg-amber-50 border-b border-amber-200 flex justify-between items-center">
                <h3 className="font-bold text-sm text-slate-900">
                  Edit / Hapus Item BS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowActionModal(false)}
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>
              <div className="p-4 space-y-3">
                <p className="text-xs font-mono font-bold text-blue-700">
                  {currentSelectedItem.kd_bs} • {currentSelectedItem.satuan}
                </p>
                <p className="text-sm font-semibold text-slate-900">
                  {currentSelectedItem.nama_bs}
                </p>
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => handleQtyAdjust(selectedItemIndex, -1)}
                    className="w-10 h-10 border border-amber-300 rounded-xl flex items-center justify-center"
                  >
                    <FiMinus />
                  </button>
                  <input
                    type="text"
                    inputMode="numeric"
                    enterKeyHint="done"
                    value={currentSelectedItem.qty}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      handleQtyChange(selectedItemIndex, e.target.value)
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        setShowActionModal(false);
                        focusQuickInput(true);
                      }
                    }}
                    className="w-20 h-10 text-center border-2 border-amber-400 rounded-xl font-mono font-bold text-lg"
                  />
                  <button
                    type="button"
                    onClick={() => handleQtyAdjust(selectedItemIndex, 1)}
                    className="w-10 h-10 border border-amber-300 rounded-xl flex items-center justify-center"
                  >
                    <FiPlus />
                  </button>
                </div>
              </div>
              <div className="p-4 bg-slate-50 flex gap-2">
                <button
                  type="button"
                  onClick={handleClearCurrentRow}
                  className="flex-1 bg-red-50 text-red-700 border border-red-200 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1"
                >
                  <FiTrash2 className="w-4 h-4" /> Hapus Baris
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowActionModal(false);
                    focusQuickInput(true);
                  }}
                  className="flex-1 bg-amber-600 text-white py-2 rounded-xl text-xs font-bold"
                >
                  Selesai
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Print A4 */}
      <div className="hidden print:block bg-white text-black p-2 text-xs">
        <div className="border-b-2 border-black pb-2 mb-3 flex justify-between items-start">
          <div>
            <h1 className="text-base font-bold uppercase tracking-wide">
              KOPERASI NIAGA ABADI RIDHOTULLAH
            </h1>
            <p className="text-xs font-semibold">
              LAPORAN STOK OPNAME BARANG RUSAK (SO BS)
            </p>
          </div>
          <div className="text-right text-[11px]">
            <div>
              <span className="font-semibold">No Buku:</span>{" "}
              {normalizedNoBuku || "-"}
            </div>
            <div>
              <span className="font-semibold">Tanggal:</span>{" "}
              {formatShortDate(tanggal)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 mb-3 text-[11px]">
          <div>
            <span className="font-semibold">Penulis:</span>{" "}
            {penulis.trim().toUpperCase() || "-"}
          </div>
          <div>
            <span className="font-semibold">Penghitung:</span>{" "}
            {penghitung.trim().toUpperCase() || "-"}
          </div>
          <div>
            <span className="font-semibold">Pengawas:</span>{" "}
            {pengawas.trim().toUpperCase() || "-"}
          </div>
        </div>

        <table className="w-full border-collapse border border-black text-[11px] mb-3">
          <thead>
            <tr className="bg-gray-200">
              <th className="border border-black px-1.5 py-1 text-center w-8">
                NO
              </th>
              <th className="border border-black px-1.5 py-1 text-left w-24">
                KODE BS
              </th>
              <th className="border border-black px-1.5 py-1 text-left">
                NAMA BARANG BS
              </th>
              <th className="border border-black px-1.5 py-1 text-center w-14">
                SAT
              </th>
              <th className="border border-black px-1.5 py-1 text-right w-24">
                HPP
              </th>
              <th className="border border-black px-1.5 py-1 text-center w-14">
                QTY
              </th>
              <th className="border border-black px-1.5 py-1 text-right w-28">
                SUB TOTAL
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={`print-${it.kd_bs}-${i}`}>
                <td className="border border-black px-1.5 py-1 text-center">
                  {i + 1}
                </td>
                <td className="border border-black px-1.5 py-1 font-mono">
                  {it.kd_bs}
                </td>
                <td className="border border-black px-1.5 py-1">
                  {it.nama_bs}
                </td>
                <td className="border border-black px-1.5 py-1 text-center">
                  {it.satuan}
                </td>
                <td className="border border-black px-1.5 py-1 text-right font-mono">
                  {formatAngka(it.hpp)}
                </td>
                <td className="border border-black px-1.5 py-1 text-center font-mono">
                  {it.qty}
                </td>
                <td className="border border-black px-1.5 py-1 text-right font-mono font-semibold">
                  {formatAngka(it.sub_total)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-gray-100 font-bold">
              <td
                colSpan={5}
                className="border border-black px-2 py-1.5 text-right"
              >
                TOTAL ({items.length} Item)
              </td>
              <td className="border border-black px-1.5 py-1.5 text-center font-mono">
                {formatAngka(totalQty)}
              </td>
              <td className="border border-black px-1.5 py-1.5 text-right font-mono">
                Rp {formatAngka(grandTotal)}
              </td>
            </tr>
          </tfoot>
        </table>

        <div className="text-[11px] mb-6">
          <span className="font-semibold">Catatan:</span> {catatan || "-"}
        </div>

        <div className="grid grid-cols-3 gap-4 text-center text-[11px] pt-2">
          <div>
            <p className="mb-12">Penulis,</p>
            <p className="font-semibold border-t border-black pt-1 mx-4">
              {penulis.trim().toUpperCase() || "...................."}
            </p>
          </div>
          <div>
            <p className="mb-12">Penghitung,</p>
            <p className="font-semibold border-t border-black pt-1 mx-4">
              {penghitung.trim().toUpperCase() || "...................."}
            </p>
          </div>
          <div>
            <p className="mb-12">Pengawas,</p>
            <p className="font-semibold border-t border-black pt-1 mx-4">
              {pengawas.trim().toUpperCase() || "...................."}
            </p>
          </div>
        </div>
      </div>
    </Layout>
  );
}