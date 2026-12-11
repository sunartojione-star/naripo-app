// src/pages/opname/halamanopname.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import Layout from "@/components/Layout";
import {
  FiPlus,
  FiSave,
  FiSearch,
  FiClipboard,
  FiMinus,
  FiTrash2,
  FiEdit2,
  FiCheckCircle,
  FiX,
  FiCamera,
  FiAlertTriangle,
  FiDownload,
  FiInfo,
  FiLayers,
  FiRefreshCw,
  FiFolder,
  FiBox,
} from "react-icons/fi";

interface Barang {
  kd_br: string;
  nama: string;
  satuan: string;
  hpp_terakhir?: number | string;
  hpp_akhir?: number | string;
  h_beli?: number | string;
  harga_beli?: number | string;
  hpp?: number | string;
  h_anggota?: number | string;
  barcode?: string;
  foto?: string | null;
  gambar?: string | null;
  image?: string | null;
  image_url?: string | null;
  foto_url?: string | null;
  url_foto?: string | null;
  thumbnail?: string | null;
}

interface DetailItem {
  no_urut: number;
  kd_br: string;
  nama_br: string;
  satuan: string;
  hpp: number;
  qty: number;
  sub_total: number;
}

interface SaveFeedbackModal {
  type: "success" | "error" | "warning";
  title: string;
  message: string;
}

interface P1BookOption {
  no_buku: string;
  tgl: string;
  alreadyInP2: boolean;
}

interface SavedOpnameSummary {
  no_buku: string;
  tgl_opname: string;
  penulis: string;
  penghitung: string;
  pengawas: string;
  ket: string;
  total: number;
  status: string;
}

interface PendingAccTransfer {
  no_buku: string;
  items: {
    kd_br: string;
    nama_br: string;
    satuan: string;
    hpp: number;
    qty: number;
  }[];
}

type OpnameStage = 1 | 2;
type FormMode = "create" | "edit";

const QUICK_PAGE_STEP = 5;
const PENDING_ACC_STORAGE_KEY = "rekonsiliasi_pending_acc_p2";

const stripDisallowedSlash = (val: string): string =>
  val.replace(/[\/\\]/g, "");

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

const formatShortDate = (raw: string): string => {
  const s = String(raw || "").trim();
  if (!s) return "";
  const datePart = s.split("T")[0].split(" ")[0];
  const parts = datePart.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return datePart;
};

const getDraftStorageKey = (stage: OpnameStage) =>
  stage === 1 ? "opname_draft_data_p1" : "opname_draft_data_p2";

// Proses 1 -> master-opname-2, Proses 2 -> master-opname
const getStageEndpoint = (stage: OpnameStage) =>
  stage === 1 ? "master-opname-2" : "master-opname";

const getBarangHppTerakhir = (barang: Barang): number => {
  const raw =
    barang.hpp_terakhir ??
    barang.hpp_akhir ??
    barang.h_beli ??
    barang.harga_beli ??
    barang.hpp ??
    0;
  const num = typeof raw === "string" ? parseFloat(raw) : Number(raw);
  return Number.isFinite(num) ? num : 0;
};

const getDuplicateNameQtyKey = (item: DetailItem): string =>
  `${(item.nama_br || "").trim().toUpperCase()}||${item.qty || 0}`;

const getBarangImageCandidates = (
  barang: Barang,
  baseServerUrl: string
): string[] => {
  const raw =
    barang.foto_url ||
    barang.image_url ||
    barang.url_foto ||
    barang.foto ||
    barang.gambar ||
    barang.image ||
    barang.thumbnail ||
    "";

  const trimmed = String(raw || "").trim();
  if (!trimmed || trimmed === "-" || trimmed.toLowerCase() === "null") {
    return [];
  }

  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:")
  ) {
    return [trimmed];
  }

  const cleanBase = baseServerUrl.replace(/\/$/, "");
  if (trimmed.startsWith("/")) {
    return [`${cleanBase}${trimmed}`];
  }

  if (
    trimmed.startsWith("uploads/") ||
    trimmed.startsWith("storage/") ||
    trimmed.startsWith("images/")
  ) {
    return [`${cleanBase}/${trimmed}`];
  }

  return [
    `${cleanBase}/uploads/${trimmed}`,
    `${cleanBase}/images/${trimmed}`,
  ];
};

function BarangThumb({
  barang,
  baseServerUrl,
}: {
  barang: Barang;
  baseServerUrl: string;
}) {
  const candidates = getBarangImageCandidates(barang, baseServerUrl);
  const [idx, setIdx] = useState<number>(0);

  useEffect(() => {
    setIdx(0);
  }, [barang.kd_br]);

  const currentSrc = candidates[idx];

  if (!currentSrc) {
    return (
      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl border border-slate-200 bg-slate-100 flex items-center justify-center shrink-0 text-slate-400">
        <FiBox className="w-5 h-5" />
      </div>
    );
  }

  return (
    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center p-0.5">
      <img
        src={currentSrc}
        alt={barang.nama}
        loading="lazy"
        onError={() => setIdx((prev) => prev + 1)}
        className="w-full h-full object-contain rounded-lg"
      />
    </div>
  );
}

export default function HalamanOpname() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [canAccessRekonsiliasi, setCanAccessRekonsiliasi] =
    useState<boolean>(false);
  const [isKaryawan, setIsKaryawan] = useState<boolean>(false);
  const [isMounted, setIsMounted] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);

  // Tahap Opname: Proses 1 (/master-opname-2) atau Proses 2 (/master-opname)
  const [opnameStage, setOpnameStage] = useState<OpnameStage>(1);

  // Mode Form: Input Baru (create) atau Edit Opname Tersimpan (Proses 1 & Proses 2)
  const [formMode, setFormMode] = useState<FormMode>("create");
  const [editingNoBuku, setEditingNoBuku] = useState<string | null>(null);

  // Modal Riwayat / Pilih Buku untuk Edit (dan Hapus khusus Proses 1)
  const [showEditPickerModal, setShowEditPickerModal] =
    useState<boolean>(false);
  const [editBookList, setEditBookList] = useState<SavedOpnameSummary[]>([]);
  const [editBookSearch, setEditBookSearch] = useState<string>("");
  const [loadingEditBooks, setLoadingEditBooks] = useState<boolean>(false);
  const [loadingEditDetails, setLoadingEditDetails] = useState<boolean>(false);
  const [deleteBookTarget, setDeleteBookTarget] =
    useState<SavedOpnameSummary | null>(null);
  const [deletingBook, setDeletingBook] = useState<boolean>(false);

  // Header State
  const [noBuku, setNoBuku] = useState<string>("");
  const [noBukuExists, setNoBukuExists] = useState<boolean>(false);
  const [stage1ExistsForP2, setStage1ExistsForP2] = useState<boolean | null>(
    null
  );
  const [checkingNoBuku, setCheckingNoBuku] = useState<boolean>(false);
  const [p1BookOptions, setP1BookOptions] = useState<P1BookOption[]>([]);
  const [loadingP1Books, setLoadingP1Books] = useState<boolean>(false);
  const [tanggal, setTanggal] = useState<string>(() => getTodayLocalDate());
  const [penulis, setPenulis] = useState<string>("");
  const [penghitung, setPenghitung] = useState<string>("");
  const [pengawas, setPengawas] = useState<string>("");
  const [catatan, setCatatan] = useState<string>("-");
  const [slashWarning, setSlashWarning] = useState<boolean>(false);

  // Detail / Grid Items State
  const [items, setItems] = useState<DetailItem[]>([]);
  const [itemListSearch, setItemListSearch] = useState<string>("");

  // Ref Tabel & Input
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const quickInputRef = useRef<HTMLInputElement>(null);
  const modalQuickInputRef = useRef<HTMLInputElement>(null);
  const editSearchInputRef = useRef<HTMLInputElement>(null);
  const itemSearchInputRef = useRef<HTMLInputElement>(null);
  const handledQueryEditRef = useRef<string>("");
  const slashWarnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mobileQtyInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const desktopQtyInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const quickOptionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const quickSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const quickAbortRef = useRef<AbortController | null>(null);

  // Input Cepat / Barcode Scanner State
  const [quickKeyword, setQuickKeyword] = useState<string>("");
  const [quickResults, setQuickResults] = useState<Barang[]>([]);
  const [quickSearching, setQuickSearching] = useState<boolean>(false);
  const [showQuickDropdown, setShowQuickDropdown] = useState<boolean>(false);
  const [quickHighlight, setQuickHighlight] = useState<number>(0);

  // Kamera Barcode Scanner State (Khusus HP)
  const [showCameraModal, setShowCameraModal] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string>("");
  const html5QrCodeRef = useRef<any>(null);

  // Modal Popup Edit & Hapus Item saat baris diklik
  const [selectedItemIndex, setSelectedItemIndex] = useState<number | null>(
    null
  );
  const [showActionModal, setShowActionModal] = useState<boolean>(false);

  // Modal Konfirmasi & Hasil Simpan (In-App Popup)
  const [showSaveConfirmModal, setShowSaveConfirmModal] =
    useState<boolean>(false);
  const [saveFeedbackModal, setSaveFeedbackModal] =
    useState<SaveFeedbackModal | null>(null);

  const rawApiUrl =
    process.env.NEXT_PUBLIC_API_URL || "http://103.125.42.217:8081/api";
  const apiUrl = rawApiUrl.replace(/\/$/, "");
  const baseServerUrl = apiUrl.replace(/\/api\/?$/, "");

  const triggerSlashWarning = () => {
    setSlashWarning(true);
    if (slashWarnTimerRef.current) {
      clearTimeout(slashWarnTimerRef.current);
    }
    slashWarnTimerRef.current = setTimeout(() => {
      setSlashWarning(false);
    }, 3500);
  };

  const handleSafeHeaderChange = (
    rawValue: string,
    setter: (v: string) => void
  ) => {
    if (/[\/\\]/.test(rawValue)) {
      triggerSlashWarning();
    }
    setter(stripDisallowedSlash(rawValue));
  };

  const handleBlockSlashKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === "/" || e.key === "\\") {
      e.preventDefault();
      triggerSlashWarning();
    }
  };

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
    if (immediate) {
      run();
    } else {
      setTimeout(run, 50);
    }
  };

  const applyDraftFromStorage = (stage: OpnameStage) => {
    const today = getTodayLocalDate();
    const savedData = localStorage.getItem(getDraftStorageKey(stage));
    if (!savedData) {
      setNoBuku("");
      setTanggal(today);
      setPenulis("");
      setPenghitung("");
      setPengawas("");
      setCatatan("-");
      setItems([]);
      return;
    }

    try {
      const parsed = JSON.parse(savedData);
      setNoBuku(stripDisallowedSlash(parsed.noBuku || ""));
      setTanggal(today);
      setPenulis(stripDisallowedSlash(parsed.penulis || ""));
      setPenghitung(stripDisallowedSlash(parsed.penghitung || ""));
      setPengawas(stripDisallowedSlash(parsed.pengawas || ""));
      setCatatan(parsed.catatan || "-");
      if (parsed.items && Array.isArray(parsed.items)) {
        const filledOnly = parsed.items
          .filter((it: DetailItem) => it.kd_br && it.kd_br.trim() !== "")
          .map((it: DetailItem, idx: number) => ({
            ...it,
            no_urut: idx + 1,
          }));
        setItems(filledOnly);
      } else {
        setItems([]);
      }
    } catch (e) {
      console.error("Gagal parsing localStorage draft:", e);
      setTanggal(today);
    }
  };

  const saveCurrentCreateDraft = (stage: OpnameStage) => {
    if (formMode !== "create") return;
    const draftData = {
      noBuku,
      tanggal,
      penulis,
      penghitung,
      pengawas,
      catatan,
      items,
    };
    localStorage.setItem(getDraftStorageKey(stage), JSON.stringify(draftData));
  };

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

        const isAdminOrPengurus =
          role === "admin" ||
          role === "pengurus" ||
          role === "super admin" ||
          role === "superadmin" ||
          Number(u.level_user) === 1 ||
          u.is_admin === true ||
          u.is_admin === 1;

        setCanAccessRekonsiliasi(isAdminOrPengurus);
        setIsKaryawan(role === "karyawan");
      }
    } catch (e) {
      console.error("Gagal membaca data user:", e);
    }

    setAuthChecked(true);
  }, [router]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        showActionModal ||
        showCameraModal ||
        showQuickDropdown ||
        showSaveConfirmModal ||
        showEditPickerModal ||
        deleteBookTarget !== null ||
        saveFeedbackModal !== null
      ) {
        return;
      }

      if (e.key === "PageDown") {
        e.preventDefault();
        tableContainerRef.current?.scrollBy({ top: 350, behavior: "smooth" });
      } else if (e.key === "PageUp") {
        e.preventDefault();
        tableContainerRef.current?.scrollBy({ top: -350, behavior: "smooth" });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    showActionModal,
    showCameraModal,
    showQuickDropdown,
    showSaveConfirmModal,
    showEditPickerModal,
    deleteBookTarget,
    saveFeedbackModal,
  ]);

  useEffect(() => {
    setQuickHighlight(0);
  }, [quickResults]);

  useEffect(() => {
    if (!showQuickDropdown) return;
    const el = quickOptionRefs.current[quickHighlight];
    if (el) {
      el.scrollIntoView({ block: "nearest" });
    }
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
      if (quickSearchTimerRef.current) {
        clearTimeout(quickSearchTimerRef.current);
      }
      if (slashWarnTimerRef.current) {
        clearTimeout(slashWarnTimerRef.current);
      }
      quickAbortRef.current?.abort();
      if (html5QrCodeRef.current) {
        try {
          html5QrCodeRef.current.stop();
        } catch (e) {}
      }
    };
  }, []);

  useEffect(() => {
    const legacyDraft = localStorage.getItem("opname_draft_data");
    if (legacyDraft && !localStorage.getItem(getDraftStorageKey(1))) {
      localStorage.setItem(getDraftStorageKey(1), legacyDraft);
      localStorage.removeItem("opname_draft_data");
    }

    applyDraftFromStorage(1);
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isMounted || formMode !== "create") return;
    const draftData = {
      noBuku,
      tanggal,
      penulis,
      penghitung,
      pengawas,
      catatan,
      items,
    };
    localStorage.setItem(
      getDraftStorageKey(opnameStage),
      JSON.stringify(draftData)
    );
  }, [
    noBuku,
    tanggal,
    penulis,
    penghitung,
    pengawas,
    catatan,
    items,
    opnameStage,
    formMode,
    isMounted,
  ]);

  const loadP1BookOptions = async () => {
    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    if (!token) return;

    setLoadingP1Books(true);
    try {
      const headers = {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      };

      const [resP1, resP2] = await Promise.all([
        fetch(
          `${apiUrl}/master-opname-2?status=${encodeURIComponent(
            "BELUM GABUNG"
          )}&sort=no_buku_asc&limit=100`,
          { headers }
        ),
        fetch(`${apiUrl}/master-opname?limit=100`, { headers }),
      ]);

      const [jsonP1, jsonP2] = await Promise.all([
        resP1.ok ? resP1.json().catch(() => null) : null,
        resP2.ok ? resP2.json().catch(() => null) : null,
      ]);

      const listP1 = Array.isArray(jsonP1?.data)
        ? jsonP1.data
        : Array.isArray(jsonP1)
        ? jsonP1
        : [];
      const listP2 = Array.isArray(jsonP2?.data)
        ? jsonP2.data
        : Array.isArray(jsonP2)
        ? jsonP2
        : [];

      const p2Set = new Set(
        listP2.map((r: any) => String(r?.no_buku || "").trim().toUpperCase())
      );

      const options: P1BookOption[] = listP1
        .filter((r: any) => {
          const st = String(r?.status ?? r?.STATUS ?? "")
            .trim()
            .toUpperCase();
          return st === "" || st === "BELUM GABUNG";
        })
        .map((r: any) => {
          const nb = String(r?.no_buku || "").trim().toUpperCase();
          return {
            no_buku: nb,
            tgl: formatShortDate(String(r?.tgl_opname || r?.tanggal || "")),
            alreadyInP2: p2Set.has(nb),
          };
        })
        .filter((o: P1BookOption) => o.no_buku !== "")
        .sort((a: P1BookOption, b: P1BookOption) =>
          a.no_buku.localeCompare(b.no_buku)
        );

      setP1BookOptions(options);
    } catch (err) {
      console.error("Gagal memuat daftar No Buku Proses 1:", err);
    } finally {
      setLoadingP1Books(false);
    }
  };

  useEffect(() => {
    if (isMounted && authChecked && opnameStage === 2) {
      loadP1BookOptions();
    }
  }, [isMounted, authChecked, opnameStage]);

  // Ambil daftar Riwayat Master Opname (Proses 1 atau Proses 2) yang bisa diedit
  const loadEditableBooks = async (
    keyword = "",
    stage: OpnameStage = opnameStage
  ) => {
    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    if (!token) return;

    setLoadingEditBooks(true);
    try {
      const endpoint = getStageEndpoint(stage);
      const params = new URLSearchParams({
        status: "BELUM GABUNG",
        limit: "100",
      });
      if (keyword.trim()) {
        params.set("search", keyword.trim());
      }

      const res = await fetch(`${apiUrl}/${endpoint}?${params.toString()}`, {
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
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

      const mapped: SavedOpnameSummary[] = rawList.map((r: any) => ({
        no_buku: String(r?.no_buku || "").trim().toUpperCase(),
        tgl_opname: String(r?.tgl_opname || r?.tanggal || ""),
        penulis: String(r?.penulis || "").trim().toUpperCase(),
        penghitung: String(r?.penghitung || "").trim().toUpperCase(),
        pengawas: String(r?.pengawas || "").trim().toUpperCase(),
        ket: String(r?.Ket ?? r?.ket ?? "-"),
        total: Number(r?.total ?? 0) || 0,
        status: String(r?.status ?? r?.STATUS ?? "BELUM GABUNG").trim(),
      }));

      setEditBookList(mapped.filter((b) => b.no_buku !== ""));
    } catch (err) {
      console.error("Gagal memuat riwayat buku opname:", err);
      setEditBookList([]);
    } finally {
      setLoadingEditBooks(false);
    }
  };

  // Buka Modal Riwayat / Pilih Buku Edit (Proses 1 & Proses 2)
  const handleOpenEditMode = () => {
    if (isKaryawan || loading || loadingEditDetails || deletingBook) return;
    saveCurrentCreateDraft(opnameStage);
    setEditBookSearch("");
    setShowEditPickerModal(true);
    loadEditableBooks("", opnameStage);
  };

  // Kembali ke mode Input Baru
  const handleSwitchToCreateMode = () => {
    if (loading || loadingEditDetails || deletingBook) return;
    setFormMode("create");
    setEditingNoBuku(null);
    setNoBukuExists(false);
    setStage1ExistsForP2(null);
    setQuickKeyword("");
    setQuickResults([]);
    setShowQuickDropdown(false);
    setItemListSearch("");
    applyDraftFromStorage(opnameStage);
    focusQuickInput();
  };

  // Muat detail buku (Proses 1 atau Proses 2) untuk diedit
  const loadBookForEditByNoBuku = async (
    targetNoBuku: string,
    fallbackBook?: SavedOpnameSummary,
    applyPendingAcc = false,
    targetStage: OpnameStage = opnameStage
  ) => {
    const cleanNoBuku = targetNoBuku.trim().toUpperCase();
    if (!cleanNoBuku) return;

    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    if (!token) return;

    const endpoint = getStageEndpoint(targetStage);
    setLoadingEditDetails(true);
    try {
      const headers = {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      };
      const hasSlash = cleanNoBuku.includes("/");
      const queryUrl = `${apiUrl}/${endpoint}/details?no_buku=${encodeURIComponent(
        cleanNoBuku
      )}`;
      const pathUrl = `${apiUrl}/${endpoint}/${encodeURIComponent(
        cleanNoBuku
      )}/details`;

      let res: Response;
      try {
        res = await fetch(hasSlash ? queryUrl : pathUrl, { headers });
        if (!res.ok && res.status === 404) {
          res = await fetch(hasSlash ? pathUrl : queryUrl, { headers });
        }
      } catch (primaryErr) {
        if (!hasSlash) {
          res = await fetch(queryUrl, { headers });
        } else {
          throw primaryErr;
        }
      }

      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setSaveFeedbackModal({
          type: "error",
          title: "Gagal Memuat Data",
          message:
            json?.message ||
            `Gagal mengambil detail opname Proses ${targetStage} No. Buku "${cleanNoBuku}" (HTTP ${res.status}).`,
        });
        return;
      }

      const header = json?.header || fallbackBook || {};
      const rawDetails = Array.isArray(json?.data) ? json.data : [];

      let loadedItems: DetailItem[] = rawDetails.map(
        (d: any, idx: number) => {
          const hppVal = Number(d?.nilai ?? d?.harga ?? d?.hpp ?? 0) || 0;
          const qtyVal = Number(d?.qty ?? d?.QTY ?? 0) || 0;
          const subVal =
            Number(d?.subtotal ?? d?.sub_total ?? hppVal * qtyVal) || 0;
          return {
            no_urut: idx + 1,
            kd_br: String(d?.kd_br ?? d?.KD_BR ?? "").trim(),
            nama_br: String(
              d?.nama_br ?? d?.nama ?? d?.barang?.nama ?? "-"
            ).trim(),
            satuan: String(
              d?.satuan ?? d?.SAT ?? d?.barang?.satuan ?? "-"
            ).trim(),
            hpp: hppVal,
            qty: qtyVal,
            sub_total: subVal,
          };
        }
      );

      let appliedAccCount = 0;
      if (applyPendingAcc && targetStage === 2) {
        try {
          const rawPending = localStorage.getItem(PENDING_ACC_STORAGE_KEY);
          if (rawPending) {
            const parsed: PendingAccTransfer = JSON.parse(rawPending);
            if (
              parsed &&
              String(parsed.no_buku || "").trim().toUpperCase() ===
                cleanNoBuku &&
              Array.isArray(parsed.items)
            ) {
              const accByCode = new Map(
                parsed.items.map((it) => [it.kd_br.trim(), it])
              );
              const seenCodes = new Set<string>();

              loadedItems = loadedItems.map((item) => {
                const code = item.kd_br.trim();
                seenCodes.add(code);
                const accEntry = accByCode.get(code);
                if (!accEntry) return item;
                appliedAccCount += 1;
                return {
                  ...item,
                  qty: accEntry.qty,
                  sub_total: item.hpp * accEntry.qty,
                };
              });

              for (const accEntry of parsed.items) {
                const code = accEntry.kd_br.trim();
                if (!code || seenCodes.has(code)) continue;
                appliedAccCount += 1;
                loadedItems.push({
                  no_urut: loadedItems.length + 1,
                  kd_br: code,
                  nama_br: accEntry.nama_br,
                  satuan: accEntry.satuan,
                  hpp: accEntry.hpp,
                  qty: accEntry.qty,
                  sub_total: accEntry.hpp * accEntry.qty,
                });
              }

              localStorage.removeItem(PENDING_ACC_STORAGE_KEY);
            }
          }
        } catch (err) {
          console.error("Gagal menerapkan nilai ACC:", err);
        }
      }

      setOpnameStage(targetStage);
      setFormMode("edit");
      setEditingNoBuku(cleanNoBuku);
      setNoBuku(cleanNoBuku);
      setNoBukuExists(false);
      setStage1ExistsForP2(null);
      setTanggal(
        normalizeDateInput(
          header?.tgl_opname || header?.tanggal || fallbackBook?.tgl_opname
        )
      );
      setPenulis(
        stripDisallowedSlash(
          String(header?.penulis ?? fallbackBook?.penulis ?? "").toUpperCase()
        )
      );
      setPenghitung(
        stripDisallowedSlash(
          String(
            header?.penghitung ?? fallbackBook?.penghitung ?? ""
          ).toUpperCase()
        )
      );
      setPengawas(
        stripDisallowedSlash(
          String(header?.pengawas ?? fallbackBook?.pengawas ?? "").toUpperCase()
        )
      );
      setCatatan(
        String(header?.Ket ?? header?.ket ?? fallbackBook?.ket ?? "-") || "-"
      );
      setItems(loadedItems);
      setItemListSearch("");
      setShowEditPickerModal(false);

      if (appliedAccCount > 0) {
        setSaveFeedbackModal({
          type: "success",
          title: "Nilai ACC Diterapkan ke Edit",
          message: `${appliedAccCount} item dari Cek Analisa berhasil dimasukkan ke Edit Proses 2 (${cleanNoBuku}). Periksa kembali lalu klik "Simpan Perubahan (Proses 2)".`,
        });
      } else {
        focusQuickInput();
      }
    } catch (err) {
      console.error("Error muat detail edit:", err);
      setSaveFeedbackModal({
        type: "error",
        title: "Gagal Memuat Data",
        message:
          "Koneksi/CORS terblokir saat mengambil detail opname (pastikan backend mendukung endpoint ?no_buku= untuk nomor buku yang memakai '/').",
      });
    } finally {
      setLoadingEditDetails(false);
    }
  };

  const handleSelectBookForEdit = async (book: SavedOpnameSummary) => {
    await loadBookForEditByNoBuku(book.no_buku, book, false, opnameStage);
  };

  // Hapus data opname tersimpan dari Riwayat (khusus Proses 1)
  const executeDeleteBook = async () => {
    if (!deleteBookTarget || deletingBook || opnameStage !== 1) return;
    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    if (!token) return;

    const cleanNoBuku = deleteBookTarget.no_buku.trim().toUpperCase();
    const endpoint = getStageEndpoint(opnameStage);
    const hasSlash = cleanNoBuku.includes("/");
    const queryUrl = `${apiUrl}/${endpoint}?no_buku=${encodeURIComponent(
      cleanNoBuku
    )}`;
    const pathUrl = `${apiUrl}/${endpoint}/${encodeURIComponent(cleanNoBuku)}`;

    setDeletingBook(true);
    try {
      const headers = {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      };

      let res: Response;
      try {
        res = await fetch(hasSlash ? queryUrl : pathUrl, {
          method: "DELETE",
          headers,
        });
        if (!res.ok && res.status === 404) {
          res = await fetch(hasSlash ? pathUrl : queryUrl, {
            method: "DELETE",
            headers,
          });
        }
      } catch (primaryErr) {
        if (!hasSlash) {
          res = await fetch(queryUrl, { method: "DELETE", headers });
        } else {
          throw primaryErr;
        }
      }

      const json = await res.json().catch(() => null);
      if (res.ok && json?.success !== false) {
        setEditBookList((prev) =>
          prev.filter((b) => b.no_buku !== cleanNoBuku)
        );
        if (formMode === "edit" && editingNoBuku === cleanNoBuku) {
          setFormMode("create");
          setEditingNoBuku(null);
          applyDraftFromStorage(opnameStage);
        }
        setDeleteBookTarget(null);
        setSaveFeedbackModal({
          type: "success",
          title: `Riwayat Proses ${opnameStage} Dihapus`,
          message: `Data opname Proses ${opnameStage} No. Buku "${cleanNoBuku}" berhasil dihapus.`,
        });
      } else {
        setDeleteBookTarget(null);
        setSaveFeedbackModal({
          type: "error",
          title: "Gagal Menghapus",
          message:
            json?.message ||
            `Gagal menghapus No. Buku "${cleanNoBuku}" di Proses ${opnameStage} (HTTP ${res.status}).`,
        });
      }
    } catch (err) {
      console.error("Error hapus opname:", err);
      setDeleteBookTarget(null);
      setSaveFeedbackModal({
        type: "error",
        title: "Gagal Menghapus",
        message: "Terjadi kesalahan koneksi ke server saat menghapus data.",
      });
    } finally {
      setDeletingBook(false);
    }
  };

  // Otomatis masuk ke Mode Edit Proses 2 jika dibuka dari Cek Analisa (?edit_no_buku=...&apply_acc=1)
  useEffect(() => {
    if (!isMounted || !authChecked || isKaryawan || !router.isReady) return;
    const rawEditNoBuku =
      typeof router.query.edit_no_buku === "string"
        ? router.query.edit_no_buku.trim()
        : "";
    if (!rawEditNoBuku) return;

    const applyAcc = router.query.apply_acc === "1";
    const key = `${rawEditNoBuku}|${applyAcc ? "1" : "0"}`;
    if (handledQueryEditRef.current === key) return;
    handledQueryEditRef.current = key;

    saveCurrentCreateDraft(opnameStage);
    void loadBookForEditByNoBuku(rawEditNoBuku, undefined, applyAcc, 2);
  }, [isMounted, authChecked, isKaryawan, router.isReady, router.query]);

  const handleStageChange = (nextStage: OpnameStage) => {
    if (nextStage === opnameStage || loading || loadingEditDetails) return;

    saveCurrentCreateDraft(opnameStage);

    setFormMode("create");
    setEditingNoBuku(null);
    setShowEditPickerModal(false);
    setDeleteBookTarget(null);
    setNoBukuExists(false);
    setStage1ExistsForP2(null);
    setQuickKeyword("");
    setQuickResults([]);
    setShowQuickDropdown(false);
    setItemListSearch("");

    applyDraftFromStorage(nextStage);
    setOpnameStage(nextStage);
  };

  const fetchNoBukuExistsOnEndpoint = async (
    endpoint: string,
    normalized: string,
    token: string
  ): Promise<boolean> => {
    const res = await fetch(
      `${apiUrl}/${endpoint}?no_buku=${encodeURIComponent(normalized)}`,
      {
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!res.ok) return false;

    const json = await res.json().catch(() => null);
    const list = json?.data ?? json;

    if (typeof json?.exists === "boolean") {
      return json.exists;
    }
    if (Array.isArray(list)) {
      return list.some(
        (row: any) =>
          String(row?.no_buku || "")
            .trim()
            .toUpperCase() === normalized
      );
    }
    return false;
  };

  const checkDuplicateNoBuku = async (
    rawVal: string,
    stage: OpnameStage = opnameStage
  ): Promise<boolean> => {
    if (formMode === "edit") {
      setNoBukuExists(false);
      return false;
    }

    const normalized = rawVal.trim().toUpperCase();
    if (!normalized) {
      setNoBukuExists(false);
      setStage1ExistsForP2(null);
      return false;
    }

    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    if (!token) return false;

    setCheckingNoBuku(true);
    try {
      const endpoint = getStageEndpoint(stage);

      if (stage === 2) {
        const [existsP2, existsP1] = await Promise.all([
          fetchNoBukuExistsOnEndpoint(endpoint, normalized, token),
          fetchNoBukuExistsOnEndpoint("master-opname-2", normalized, token),
        ]);
        setNoBukuExists(existsP2);
        setStage1ExistsForP2(existsP1);
        return existsP2;
      }

      const existsP1 = await fetchNoBukuExistsOnEndpoint(
        endpoint,
        normalized,
        token
      );
      setNoBukuExists(existsP1);
      setStage1ExistsForP2(null);
      return existsP1;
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
      setStage1ExistsForP2(null);
      return;
    }

    const timer = setTimeout(() => {
      checkDuplicateNoBuku(normalized, opnameStage);
    }, 450);

    return () => clearTimeout(timer);
  }, [noBuku, opnameStage, formMode, isMounted]);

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
    } catch (e) {}
  };

  const addItemToKeranjang = (barang: Barang) => {
    if (quickSearchTimerRef.current) {
      clearTimeout(quickSearchTimerRef.current);
    }
    quickAbortRef.current?.abort();

    const targetIndex = items.length;
    const hpp = getBarangHppTerakhir(barang);

    const newItem: DetailItem = {
      no_urut: targetIndex + 1,
      kd_br: barang.kd_br,
      nama_br: barang.nama,
      satuan: barang.satuan,
      hpp: hpp,
      qty: 1,
      sub_total: hpp * 1,
    };

    setItems((prev) => [...prev, newItem]);
    setItemListSearch("");
    setQuickKeyword("");
    setQuickResults([]);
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
        try {
          inputEl.setSelectionRange(0, String(inputEl.value || "").length);
        } catch {}
        inputEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 60);
  };

  const fetchAllMatchingBarangs = async (
    keyword: string,
    signal?: AbortSignal
  ): Promise<Barang[]> => {
    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    const perPage = 200;
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };

    const firstRes = await fetch(
      `${apiUrl}/barangs?search=${encodeURIComponent(
        keyword
      )}&page=1&limit=${perPage}`,
      { headers, signal }
    );

    if (firstRes.status === 401) {
      router.replace("/login");
      return [];
    }

    const firstJson = await firstRes.json();
    if (!firstRes.ok) return [];

    const firstList: Barang[] = Array.isArray(firstJson)
      ? firstJson
      : Array.isArray(firstJson?.data)
      ? firstJson.data
      : [];

    const totalPages =
      Number(
        firstJson?.pagination?.total_pages ??
          firstJson?.meta?.last_page ??
          firstJson?.last_page ??
          1
      ) || 1;

    if (totalPages <= 1) {
      return firstList;
    }

    const pageNumbers = Array.from(
      { length: totalPages - 1 },
      (_, idx) => idx + 2
    );

    const restPages = await Promise.all(
      pageNumbers.map(async (page) => {
        try {
          const res = await fetch(
            `${apiUrl}/barangs?search=${encodeURIComponent(
              keyword
            )}&page=${page}&limit=${perPage}`,
            { headers, signal }
          );
          if (!res.ok) return [];
          const json = await res.json();
          return Array.isArray(json)
            ? json
            : Array.isArray(json?.data)
            ? json.data
            : [];
        } catch {
          return [];
        }
      })
    );

    const combined = [...firstList, ...restPages.flat()];
    const seen = new Set<string>();
    return combined.filter((b) => {
      const key = String(b?.kd_br || "").trim();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  const handleQuickSearchChange = (keyword: string) => {
    setQuickKeyword(keyword);
    const trimmed = keyword.trim();

    if (quickSearchTimerRef.current) {
      clearTimeout(quickSearchTimerRef.current);
    }
    quickAbortRef.current?.abort();

    if (!trimmed) {
      setQuickResults([]);
      setShowQuickDropdown(false);
      setQuickSearching(false);
      return;
    }

    const localMatch = quickResults.find(
      (b) =>
        b.barcode?.toLowerCase() === trimmed.toLowerCase() ||
        b.kd_br.toLowerCase() === trimmed.toLowerCase()
    );

    if (localMatch) {
      addItemToKeranjang(localMatch);
      return;
    }

    setQuickSearching(true);
    setShowQuickDropdown(true);

    quickSearchTimerRef.current = setTimeout(async () => {
      const controller = new AbortController();
      quickAbortRef.current = controller;

      try {
        const list = await fetchAllMatchingBarangs(trimmed, controller.signal);
        if (controller.signal.aborted) return;

        setQuickResults(list);

        const exactMatch = list.find(
          (b) =>
            b.barcode?.toLowerCase() === trimmed.toLowerCase() ||
            b.kd_br.toLowerCase() === trimmed.toLowerCase()
        );

        if (exactMatch) {
          addItemToKeranjang(exactMatch);
        }
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          console.error("Gagal cari barang cepat:", err);
        }
      } finally {
        if (!controller.signal.aborted) {
          setQuickSearching(false);
        }
      }
    }, 150);
  };

  const handleQuickSearchKeyDown = async (
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    const total = quickResults.length;

    if (showQuickDropdown && total > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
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
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      const kw = quickKeyword.trim();
      if (!kw) return;

      const exact = quickResults.find(
        (b) =>
          b.barcode?.toLowerCase() === kw.toLowerCase() ||
          b.kd_br.toLowerCase() === kw.toLowerCase()
      );

      if (exact) {
        addItemToKeranjang(exact);
        return;
      }

      if (showQuickDropdown && quickResults[quickHighlight]) {
        addItemToKeranjang(quickResults[quickHighlight]);
        return;
      }

      try {
        const list = await fetchAllMatchingBarangs(kw);
        if (list.length > 0) {
          const matched =
            list.find(
              (b) =>
                b.barcode?.toLowerCase() === kw.toLowerCase() ||
                b.kd_br.toLowerCase() === kw.toLowerCase()
            ) || list[0];
          addItemToKeranjang(matched);
        } else {
          setSaveFeedbackModal({
            type: "warning",
            title: "Barang Tidak Ditemukan",
            message: `Barang dengan barcode/kode "${kw}" tidak ditemukan.`,
          });
        }
      } catch (err) {
        console.error(err);
      }
    }
  };

  const startCamera = async () => {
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
      const html5QrCode = new Html5Qrcode("camera-reader");
      html5QrCodeRef.current = html5QrCode;

      html5QrCode
        .start(
          { facingMode: "environment" },
          {
            fps: 10,
            qrbox: { width: 250, height: 160 },
          },
          (decodedText: string) => {
            playBeep();
            stopCamera();
            handleQuickSearchChange(decodedText);
          },
          () => {}
        )
        .catch((err: any) => {
          console.error(err);
          setCameraError("Izin kamera ditolak atau kamera tidak ditemukan.");
        });
    } catch (err) {
      console.error(err);
    }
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
          .catch(() => {
            setShowCameraModal(false);
          });
      } catch {
        setShowCameraModal(false);
      }
    } else {
      setShowCameraModal(false);
    }
  };

  const handleOpenActionModal = (index: number) => {
    setSelectedItemIndex(index);
    setShowActionModal(true);
  };

  const handleClearCurrentRow = () => {
    if (selectedItemIndex === null) return;
    setItems((prev) =>
      prev
        .filter((_, idx) => idx !== selectedItemIndex)
        .map((item, idx) => ({ ...item, no_urut: idx + 1 }))
    );
    setShowActionModal(false);
    setSelectedItemIndex(null);
    focusQuickInput(true);
  };

  const handleQtyChange = (index: number, val: string) => {
    const cleanedVal = val.replace(/\D/g, "");
    if (cleanedVal.length > 4) return;

    const qty = cleanedVal === "" ? 0 : parseInt(cleanedVal, 10);
    setItems((prev) => {
      const updated = [...prev];
      const item = updated[index];
      updated[index] = {
        ...item,
        qty: qty,
        sub_total: item.hpp * qty,
      };
      return updated;
    });
  };

  const handleQtyAdjust = (index: number, delta: number) => {
    setItems((prev) => {
      const updated = [...prev];
      const item = updated[index];
      const newQty = Math.max(0, Math.min(9999, (item.qty || 0) + delta));
      updated[index] = {
        ...item,
        qty: newQty,
        sub_total: item.hpp * newQty,
      };
      return updated;
    });
  };

  const grandTotal = items.reduce((acc, curr) => acc + curr.sub_total, 0);
  const totalQty = items.reduce((acc, item) => acc + (item.qty || 0), 0);

  // Deteksi baris duplikat (Nama Barang dan Qty sama persis)
  const duplicateNameQtyCounts = items.reduce<Record<string, number>>(
    (acc, item) => {
      const cleanName = (item.nama_br || "").trim();
      if (!cleanName) return acc;
      const key = getDuplicateNameQtyKey(item);
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    },
    {}
  );

  const duplicateRowCount = items.reduce((count, item) => {
    const cleanName = (item.nama_br || "").trim();
    if (!cleanName) return count;
    const key = getDuplicateNameQtyKey(item);
    return (duplicateNameQtyCounts[key] || 0) > 1 ? count + 1 : count;
  }, 0);

  const trimmedItemListSearch = itemListSearch.trim().toLowerCase();
  const indexedItems = items.map((item, originalIndex) => ({
    item,
    originalIndex,
  }));
  const filteredIndexedItems = trimmedItemListSearch
    ? indexedItems.filter(({ item }) => {
        const kd = (item.kd_br || "").toLowerCase();
        const nama = (item.nama_br || "").toLowerCase();
        const sat = (item.satuan || "").toLowerCase();
        return (
          kd.includes(trimmedItemListSearch) ||
          nama.includes(trimmedItemListSearch) ||
          sat.includes(trimmedItemListSearch)
        );
      })
    : indexedItems;

  const handleDownloadPdf = () => {
    if (items.length === 0) {
      setSaveFeedbackModal({
        type: "warning",
        title: "Belum Ada Data",
        message: "Belum ada item barang untuk diunduh sebagai PDF.",
      });
      return;
    }
    const prevTitle = document.title;
    const safeNoBuku = (noBuku.trim().toUpperCase() || "DRAFT").replace(
      /\s+/g,
      "_"
    );
    document.title = `Opname_P${opnameStage}_${safeNoBuku}_${tanggal}`;
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
    }, 500);
  };

  const handleRequestSimpan = () => {
    if (loading) return;

    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    if (!token) {
      setSaveFeedbackModal({
        type: "error",
        title: "Belum Login",
        message: "Silakan login terlebih dahulu.",
      });
      return;
    }

    const cleanNoBuku = stripDisallowedSlash(noBuku).trim().toUpperCase();
    if (!cleanNoBuku) {
      setSaveFeedbackModal({
        type: "warning",
        title: "Nomor Buku Kosong",
        message: "Nomor Buku wajib diisi sebelum menyimpan opname!",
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

    if (formMode === "create" && noBukuExists) {
      setSaveFeedbackModal({
        type: "error",
        title: "Nomor Buku Duplikat",
        message: `Nomor Buku "${cleanNoBuku}" sudah ada di Proses ${opnameStage}! Gunakan menu Riwayat / Edit jika ingin mengubahnya.`,
      });
      return;
    }

    if (items.length === 0) {
      setSaveFeedbackModal({
        type: "warning",
        title: "Keranjang Masih Kosong",
        message: "Belum ada item barang yang diinput pada tabel opname!",
      });
      return;
    }

    setShowSaveConfirmModal(true);
  };

  const executeSimpan = async () => {
    if (loading) return;

    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    if (!token) {
      setShowSaveConfirmModal(false);
      setSaveFeedbackModal({
        type: "error",
        title: "Belum Login",
        message: "Silakan login terlebih dahulu.",
      });
      return;
    }

    const isEdit = formMode === "edit" && editingNoBuku !== null;
    const cleanNoBuku = isEdit
      ? editingNoBuku
      : stripDisallowedSlash(noBuku).trim().toUpperCase();

    if (!cleanNoBuku || items.length === 0) {
      setShowSaveConfirmModal(false);
      return;
    }

    setShowSaveConfirmModal(false);
    setLoading(true);
    try {
      if (!isEdit) {
        const isDup =
          noBukuExists ||
          (await checkDuplicateNoBuku(cleanNoBuku, opnameStage));
        if (isDup) {
          setSaveFeedbackModal({
            type: "error",
            title: "Nomor Buku Duplikat",
            message: `Nomor Buku "${cleanNoBuku}" sudah ada di Proses ${opnameStage}!`,
          });
          return;
        }
      }

      const payload = {
        no_buku: cleanNoBuku,
        tanggal: tanggal,
        tgl_opname: tanggal,
        penulis: stripDisallowedSlash(penulis).trim().toUpperCase(),
        penghitung: stripDisallowedSlash(penghitung).trim().toUpperCase(),
        pengawas: stripDisallowedSlash(pengawas).trim().toUpperCase(),
        ket: catatan,
        items: items.map((item, idx) => ({
          no_urut: idx + 1,
          kd_br: item.kd_br,
          nama_br: item.nama_br,
          satuan: item.satuan,
          hpp: item.hpp,
          nilai: item.hpp,
          qty: item.qty,
          sub_total: item.sub_total,
        })),
      };

      const endpoint = getStageEndpoint(opnameStage);
      const hasSlash = cleanNoBuku.includes("/");
      const editQueryUrl = `${apiUrl}/${endpoint}?no_buku=${encodeURIComponent(
        cleanNoBuku
      )}`;
      const editPathUrl = `${apiUrl}/${endpoint}/${encodeURIComponent(
        cleanNoBuku
      )}`;
      const url = isEdit
        ? hasSlash
          ? editQueryUrl
          : editPathUrl
        : `${apiUrl}/${endpoint}`;
      const method = isEdit ? "PUT" : "POST";

      const reqInit: RequestInit = {
        method,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      };

      let res: Response;
      try {
        res = await fetch(url, reqInit);
        if (isEdit && !res.ok && res.status === 404) {
          res = await fetch(hasSlash ? editPathUrl : editQueryUrl, reqInit);
        }
      } catch (primaryErr) {
        if (isEdit && !hasSlash) {
          res = await fetch(editQueryUrl, reqInit);
        } else {
          throw primaryErr;
        }
      }

      const result = await res.json().catch(() => null);

      if (res.ok && result?.success) {
        const savedItemCount = items.length;
        const savedTotalQty = totalQty;

        if (isEdit) {
          setFormMode("create");
          setEditingNoBuku(null);
          applyDraftFromStorage(opnameStage);
        } else {
          localStorage.removeItem(getDraftStorageKey(opnameStage));
          setItems([]);
          setNoBuku("");
          setTanggal(getTodayLocalDate());
          setNoBukuExists(false);
          setStage1ExistsForP2(null);
          setCatatan("-");
        }
        setItemListSearch("");

        if (opnameStage === 2) {
          loadP1BookOptions();
        }

        setSaveFeedbackModal({
          type: "success",
          title: isEdit
            ? `Opname Proses ${opnameStage} Diperbarui`
            : `Stok Opname Proses ${opnameStage} Tersimpan`,
          message: isEdit
            ? `Perubahan opname Proses ${opnameStage} No. Buku "${cleanNoBuku}" (${savedItemCount} item, ${formatAngka(
                savedTotalQty
              )} qty) berhasil disimpan.`
            : `Data opname Proses ${opnameStage} No. Buku "${cleanNoBuku}" (${savedItemCount} item, ${formatAngka(
                savedTotalQty
              )} qty) berhasil disimpan ke server.`,
        });
      } else {
        if (!isEdit && (res.status === 409 || res.status === 422)) {
          const msg = String(result?.message || "");
          if (
            msg.toLowerCase().includes("buku") ||
            msg.toLowerCase().includes("taken")
          ) {
            setNoBukuExists(true);
          }
        }
        setSaveFeedbackModal({
          type: "error",
          title: isEdit ? "Gagal Memperbarui" : "Gagal Menyimpan",
          message:
            result?.message ||
            (isEdit
              ? `Gagal memperbarui data opname Proses ${opnameStage} (HTTP ${res.status}).`
              : `Gagal menyimpan data opname Proses ${opnameStage} (HTTP ${res.status}).`),
        });
      }
    } catch (err: any) {
      console.error("Error simpan opname:", err);
      setSaveFeedbackModal({
        type: "error",
        title: isEdit ? "Gagal Memperbarui" : "Gagal Menyimpan",
        message: "Terjadi kesalahan koneksi ke server.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCloseFeedbackModal = () => {
    const wasSuccess = saveFeedbackModal?.type === "success";
    setSaveFeedbackModal(null);
    if (wasSuccess) {
      focusQuickInput();
    }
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

  const rekonsiliasiHref = noBuku.trim()
    ? `/opname/rekonsiliasi?no_buku=${encodeURIComponent(
        noBuku.trim().toUpperCase()
      )}`
    : "/opname/rekonsiliasi";

  const isEditMode = !isKaryawan && formMode === "edit" && editingNoBuku !== null;

  const normalizedNoBuku = noBuku.trim().toUpperCase();
  const isNoBukuInP1Options = p1BookOptions.some(
    (o) => o.no_buku === normalizedNoBuku
  );

  // Tema warna pembeda antara Proses 1 (Teal), Proses 2 (Indigo), dan Mode Edit (Amber)
  const stageTheme = isEditMode
    ? {
        pageBg: "bg-amber-50/50 border-amber-200",
        stickyBg: "bg-amber-50/95",
        headerBorder: "border-amber-200 border-t-4 border-t-amber-500",
        badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
        badgeText: `PROSES ${opnameStage} • MODE EDIT`,
        formBorder: "border-amber-200",
        inputFocus: "focus:border-amber-600",
        scanBoxBorder: "border-amber-300",
        scanIcon: "text-amber-600",
        scanInputBorder:
          "border-amber-500 focus:border-amber-600 focus:ring-amber-500/20",
        cameraBtn:
          "from-amber-600 to-orange-500 hover:from-amber-700 hover:to-orange-600",
        accentText: "text-amber-700",
        tableHeadBg: "bg-amber-50/90 text-amber-950",
        totalBoxBorder: "border-amber-300",
        totalText: "text-amber-700",
        modalHeaderBg: "bg-amber-600",
      }
    : opnameStage === 1
    ? {
        pageBg: "bg-emerald-50/45 border-emerald-200",
        stickyBg: "bg-emerald-50/95",
        headerBorder: "border-emerald-200 border-t-4 border-t-teal-600",
        badgeClass: "bg-teal-600 text-white border-teal-600",
        badgeText: "PROSES 1 • HITUNG AWAL",
        formBorder: "border-emerald-200",
        inputFocus: "focus:border-teal-600",
        scanBoxBorder: "border-teal-300",
        scanIcon: "text-teal-600",
        scanInputBorder:
          "border-teal-500 focus:border-teal-600 focus:ring-teal-500/20",
        cameraBtn:
          "from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700",
        accentText: "text-teal-700",
        tableHeadBg: "bg-teal-50/80 text-teal-950",
        totalBoxBorder: "border-teal-300",
        totalText: "text-teal-700",
        modalHeaderBg: "bg-teal-700",
      }
    : {
        pageBg: "bg-indigo-50/55 border-indigo-200",
        stickyBg: "bg-indigo-50/95",
        headerBorder: "border-indigo-200 border-t-4 border-t-indigo-600",
        badgeClass: "bg-indigo-600 text-white border-indigo-600",
        badgeText: "PROSES 2 • HITUNG ULANG",
        formBorder: "border-indigo-200",
        inputFocus: "focus:border-indigo-600",
        scanBoxBorder: "border-indigo-300",
        scanIcon: "text-indigo-600",
        scanInputBorder:
          "border-indigo-500 focus:border-indigo-600 focus:ring-indigo-500/20",
        cameraBtn:
          "from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700",
        accentText: "text-indigo-700",
        tableHeadBg: "bg-indigo-50/90 text-indigo-950",
        totalBoxBorder: "border-indigo-300",
        totalText: "text-indigo-700",
        modalHeaderBg: "bg-indigo-700",
      };

  return (
    <Layout>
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

      {/* TAMPILAN LAYAR NORMAL (TEMA TERANG SESUAI PROSES 1 / PROSES 2 / EDIT) */}
      <div
        className={`no-print w-full max-w-none px-2 sm:px-4 py-3 sm:py-6 pb-24 lg:pb-8 text-slate-800 rounded-2xl shadow-sm border overflow-x-hidden transition-colors duration-200 ${stageTheme.pageBg}`}
      >
        {/* Header Title & Pemilih Proses 1 / Proses 2 + Riwayat / Edit */}
        <div
          className={`bg-white border rounded-xl p-3 sm:p-4 mb-2.5 sm:mb-4 shadow-xs ${stageTheme.headerBorder}`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`p-2 sm:p-2.5 rounded-lg text-white shadow-sm shrink-0 ${
                  isEditMode
                    ? "bg-gradient-to-tr from-amber-600 to-orange-500"
                    : opnameStage === 1
                    ? "bg-gradient-to-tr from-teal-700 to-emerald-500"
                    : "bg-gradient-to-tr from-indigo-700 to-blue-500"
                }`}
              >
                {isEditMode ? (
                  <FiEdit2 className="w-5 h-5 sm:w-6 sm:h-6" />
                ) : (
                  <FiClipboard className="w-5 h-5 sm:w-6 sm:h-6" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base sm:text-xl font-bold tracking-wide text-slate-900 leading-tight truncate">
                    {isEditMode
                      ? `Edit Stok Opname (${editingNoBuku})`
                      : "Proses Stok Opname Master"}
                  </h1>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-extrabold tracking-wider border shadow-2xs ${stageTheme.badgeClass}`}
                  >
                    {stageTheme.badgeText}
                  </span>
                </div>
                <p
                  className={`text-[11px] sm:text-xs font-semibold tracking-wider mt-0.5 ${stageTheme.accentText}`}
                >
                  {isEditMode
                    ? `Mengubah Data Tersimpan Proses ${opnameStage} (${editingNoBuku})`
                    : opnameStage === 1
                    ? "Tahap 1: Pencatatan & Penghitungan Awal Barang"
                    : "Tahap 2: Penghitungan Ulang & Verifikasi No Buku Proses 1"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => handleStageChange(1)}
                  disabled={loading || loadingEditDetails}
                  className={`px-3 py-1 rounded-md text-[11px] sm:text-xs font-bold transition flex items-center gap-1.5 ${
                    opnameStage === 1
                      ? "bg-teal-600 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      opnameStage === 1 ? "bg-emerald-200" : "bg-teal-500"
                    }`}
                  ></span>
                  Proses 1
                </button>
                <button
                  type="button"
                  onClick={() => handleStageChange(2)}
                  disabled={loading || loadingEditDetails}
                  className={`px-3 py-1 rounded-md text-[11px] sm:text-xs font-bold transition flex items-center gap-1.5 ${
                    opnameStage === 2
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      opnameStage === 2 ? "bg-indigo-200" : "bg-indigo-500"
                    }`}
                  ></span>
                  Proses 2
                </button>
              </div>

              {/* Menu Input Baru & Riwayat / Edit (disembunyikan untuk role karyawan) */}
              {!isKaryawan && (
                <div className="inline-flex rounded-lg border border-amber-200 bg-amber-50/70 p-0.5">
                  <button
                    type="button"
                    onClick={handleSwitchToCreateMode}
                    disabled={loading || loadingEditDetails}
                    className={`px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-bold transition flex items-center gap-1 ${
                      !isEditMode
                        ? "bg-white text-slate-900 shadow-xs border border-slate-200"
                        : "text-amber-800 hover:text-amber-950"
                    }`}
                  >
                    <FiPlus className="w-3.5 h-3.5" />
                    Input Baru
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenEditMode}
                    disabled={loading || loadingEditDetails}
                    className={`px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-bold transition flex items-center gap-1 ${
                      isEditMode
                        ? "bg-amber-600 text-white shadow-xs"
                        : "text-amber-800 hover:bg-amber-100"
                    }`}
                  >
                    <FiFolder className="w-3.5 h-3.5" />
                    {isEditMode ? "Pilih Buku Lain" : `Riwayat P${opnameStage}`}
                  </button>
                </div>
              )}

              <Link
                href="/opname/so-bs"
                className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-3 py-1.5 rounded-lg transition"
              >
                <FiBox className="w-3.5 h-3.5" />
                SO BS
              </Link>

              {canAccessRekonsiliasi && (
                <Link
                  href={rekonsiliasiHref}
                  className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-3 py-1.5 rounded-lg transition"
                >
                  <FiLayers className="w-3.5 h-3.5" />
                  CEK ANALISA
                </Link>
              )}

              {isEditMode ? (
                <button
                  type="button"
                  onClick={handleSwitchToCreateMode}
                  className="inline-flex items-center gap-1 text-[10px] sm:text-xs text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-full font-semibold transition"
                >
                  <FiX className="w-3 h-3" />
                  Batal Edit
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  Draft P{opnameStage} Tersimpan Otomatis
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
                Sedang mengedit data tersimpan{" "}
                <strong className="font-mono">{editingNoBuku}</strong> (Proses{" "}
                {opnameStage}). Draft Input Baru Anda tetap aman tersimpan.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleOpenEditMode}
                className="text-amber-900 hover:text-amber-950 font-bold underline"
              >
                Ganti No. Buku
              </button>
              <button
                type="button"
                onClick={handleSwitchToCreateMode}
                className="text-slate-700 hover:text-slate-900 font-semibold"
              >
                Kembali ke Input Baru
              </button>
            </div>
          </div>
        )}

        {/* Peringatan jika mencoba mengetik garis miring '/' */}
        {slashWarning && (
          <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl px-3 py-2 mb-2.5 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <FiAlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Karakter garis miring (<strong>/</strong>) tidak diperbolehkan.
                Gunakan tanda hubung (<strong>-</strong>) untuk No Buku (contoh:{" "}
                <code className="font-mono bg-amber-100 px-1 rounded">
                  BK 07-12-2026
                </code>
                ) atau koma (<strong>,</strong>) untuk nama petugas.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSlashWarning(false)}
              className="text-amber-700 hover:text-amber-950 p-0.5 shrink-0"
            >
              <FiX className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* STICKY WRAPPER: FORM HEADER + SCAN BARCODE */}
        <div
          className={`sticky top-14 sm:top-16 z-30 backdrop-blur-xs pt-1 pb-2 -mx-2 px-2 sm:-mx-4 sm:px-4 transition-colors duration-200 ${stageTheme.stickyBg}`}
        >
          <div
            className={`grid grid-cols-1 md:grid-cols-2 gap-1.5 sm:gap-5 bg-white p-2.5 sm:p-4 rounded-xl border mb-2 sm:mb-3 shadow-xs ${stageTheme.formBorder}`}
          >
            <div className="space-y-1.5 sm:space-y-3 min-w-0">
              <div>
                <div className="flex items-center gap-2 sm:gap-4">
                  <label className="w-20 sm:w-28 font-semibold text-[11px] sm:text-sm text-slate-600 shrink-0">
                    No Buku :
                  </label>

                  {/* Proses 2 (Input Baru): Hanya pilih dari daftar No Buku Proses 1 */}
                  {!isEditMode && opnameStage === 2 ? (
                    <div className="flex-1 min-w-0 flex items-center gap-1.5">
                      <select
                        value={normalizedNoBuku}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNoBuku(val);
                          if (val) {
                            checkDuplicateNoBuku(val, 2);
                          } else {
                            setNoBukuExists(false);
                            setStage1ExistsForP2(null);
                          }
                        }}
                        disabled={loading || loadingP1Books}
                        className={`flex-1 min-w-0 w-full truncate border rounded-lg px-2.5 py-1.5 text-xs sm:text-sm font-semibold focus:outline-none ${
                          noBukuExists
                            ? "bg-red-50/50 border-red-500 text-red-900"
                            : "bg-indigo-50/70 border-indigo-200 focus:border-indigo-500 text-indigo-950"
                        }`}
                      >
                        <option value="">
                          {loadingP1Books
                            ? "Memuat daftar No Buku..."
                            : p1BookOptions.length === 0
                            ? "-- Belum ada No Buku P1 --"
                            : "-- Pilih No Buku Proses 1 --"}
                        </option>
                        {normalizedNoBuku !== "" && !isNoBukuInP1Options && (
                          <option value={normalizedNoBuku}>
                            {normalizedNoBuku}
                          </option>
                        )}
                        {p1BookOptions.map((opt) => (
                          <option
                            key={opt.no_buku}
                            value={opt.no_buku}
                            disabled={opt.alreadyInP2}
                          >
                            {opt.no_buku}
                            {opt.alreadyInP2 ? " — ✓ Sudah di P2" : ""}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={loadP1BookOptions}
                        disabled={loadingP1Books}
                        title="Refresh daftar No Buku Proses 1"
                        className="p-1.5 sm:p-2 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition shrink-0"
                      >
                        <FiRefreshCw
                          className={`w-3.5 h-3.5 ${
                            loadingP1Books ? "animate-spin" : ""
                          }`}
                        />
                      </button>
                    </div>
                  ) : (
                    <div className="flex-1 min-w-0 flex items-center gap-1.5">
                      <input
                        type="text"
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="characters"
                        value={noBuku}
                        readOnly={isEditMode}
                        onKeyDown={handleBlockSlashKeyDown}
                        onChange={(e) => {
                          if (!isEditMode) {
                            handleSafeHeaderChange(e.target.value, setNoBuku);
                          }
                        }}
                        onBlur={() => {
                          if (!isEditMode)
                            checkDuplicateNoBuku(noBuku, opnameStage);
                        }}
                        disabled={loading}
                        placeholder="BK 01-12-2026..."
                        className={`flex-1 min-w-0 w-full uppercase border rounded-lg px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none font-semibold ${
                          isEditMode
                            ? "bg-amber-50/70 border-amber-300 text-amber-950 cursor-not-allowed"
                            : noBukuExists
                            ? "bg-red-50/50 border-red-500 focus:border-red-500 text-slate-900"
                            : `bg-slate-50 border-slate-300 ${stageTheme.inputFocus} focus:bg-white text-slate-900`
                        }`}
                      />
                    </div>
                  )}
                </div>

                {!isEditMode && checkingNoBuku && (
                  <p className="text-[10px] text-slate-500 mt-0.5 ml-22 sm:ml-32">
                    Mengecek nomor buku di Proses {opnameStage}...
                  </p>
                )}
                {!isEditMode && noBukuExists && (
                  <p className="text-[10px] text-red-600 font-semibold mt-0.5 flex items-center gap-1 ml-22 sm:ml-32">
                    <FiAlertTriangle className="w-3 h-3 shrink-0" />
                    Nomor buku &quot;{normalizedNoBuku}&quot; sudah terdaftar di Proses {opnameStage}!
                  </p>
                )}
                {!isEditMode &&
                  !noBukuExists &&
                  !checkingNoBuku &&
                  opnameStage === 2 &&
                  normalizedNoBuku !== "" &&
                  stage1ExistsForP2 !== null && (
                    <p
                      className={`text-[10px] font-semibold mt-0.5 flex items-center gap-1 ml-22 sm:ml-32 ${
                        stage1ExistsForP2 ? "text-emerald-700" : "text-amber-600"
                      }`}
                    >
                      <FiInfo className="w-3 h-3 shrink-0" />
                      {stage1ExistsForP2
                        ? `No. Buku "${normalizedNoBuku}" sudah ada di Proses 1 — siap diinput untuk Proses 2.`
                        : `Info: No. Buku "${normalizedNoBuku}" belum tercatat di Proses 1.`}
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
                  className={`flex-1 min-w-0 w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:bg-white text-slate-900 ${stageTheme.inputFocus}`}
                />
              </div>
              <div className="flex items-center gap-2 sm:gap-4">
                <label className="w-20 sm:w-28 font-semibold text-[11px] sm:text-sm text-slate-600 shrink-0">
                  Penulis :
                </label>
                <input
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  value={penulis}
                  onKeyDown={handleBlockSlashKeyDown}
                  onChange={(e) =>
                    handleSafeHeaderChange(e.target.value, setPenulis)
                  }
                  placeholder="NAMA PENULIS..."
                  className={`flex-1 min-w-0 w-full uppercase bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:bg-white text-slate-900 font-medium ${stageTheme.inputFocus}`}
                />
              </div>
            </div>

            <div className="space-y-1.5 sm:space-y-3 min-w-0">
              <div className="flex items-center gap-2 sm:gap-4">
                <label className="w-20 sm:w-28 font-semibold text-[11px] sm:text-sm text-slate-600 shrink-0">
                  Penghitung :
                </label>
                <input
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  value={penghitung}
                  onKeyDown={handleBlockSlashKeyDown}
                  onChange={(e) =>
                    handleSafeHeaderChange(e.target.value, setPenghitung)
                  }
                  placeholder="NAMA PENGHITUNG..."
                  className={`flex-1 min-w-0 w-full uppercase bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:bg-white text-slate-900 font-medium ${stageTheme.inputFocus}`}
                />
              </div>
              <div className="flex items-center gap-2 sm:gap-4">
                <label className="w-20 sm:w-28 font-semibold text-[11px] sm:text-sm text-slate-600 shrink-0">
                  Pengawas :
                </label>
                <input
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  value={pengawas}
                  onKeyDown={handleBlockSlashKeyDown}
                  onChange={(e) =>
                    handleSafeHeaderChange(e.target.value, setPengawas)
                  }
                  placeholder="NAMA PENGAWAS..."
                  className={`flex-1 min-w-0 w-full uppercase bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:bg-white text-slate-900 font-medium ${stageTheme.inputFocus}`}
                />
              </div>
            </div>
          </div>

          {/* SCAN BARCODE */}
          <div
            className={`relative bg-white p-2 sm:p-3 rounded-xl border shadow-sm ${stageTheme.scanBoxBorder}`}
          >
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <FiSearch
                  className={`w-3.5 h-3.5 sm:w-4 sm:h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${stageTheme.scanIcon}`}
                />
                <input
                  ref={quickInputRef}
                  type="text"
                  enterKeyHint="search"
                  value={quickKeyword}
                  onChange={(e) => handleQuickSearchChange(e.target.value)}
                  onKeyDown={handleQuickSearchKeyDown}
                  placeholder={`Scan Barcode / Ketik Nama Barang (Proses ${opnameStage})`}
                  className={`w-full bg-slate-50 border-2 rounded-lg pl-8 sm:pl-9 pr-8 py-1.5 sm:py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 ${stageTheme.scanInputBorder}`}
                />
                {quickKeyword && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickKeyword("");
                      setQuickResults([]);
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
                className={`bg-gradient-to-r text-white px-3 py-1.5 sm:py-2 rounded-lg font-bold flex items-center gap-1.5 shadow-xs active:scale-95 transition shrink-0 text-xs sm:text-sm ${stageTheme.cameraBtn}`}
                title="Buka Kamera Barcode Scanner (HP)"
              >
                <FiCamera className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="hidden sm:inline">Kamera</span>
              </button>
            </div>
          </div>
        </div>

        {/* Info Jumlah Barang Dihitung & Pencarian di Daftar Barang Dihitung */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1 mb-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">
                Daftar Barang Dihitung (Proses {opnameStage}
                {isEditMode ? ` • Edit ${editingNoBuku}` : ""})
              </span>
              {duplicateRowCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 border border-red-300">
                  <FiAlertTriangle className="w-3 h-3 shrink-0" />
                  {duplicateRowCount} Baris Nama &amp; Qty Sama
                </span>
              )}
            </div>
            <span className={`font-bold sm:hidden ${stageTheme.accentText}`}>
              {trimmedItemListSearch
                ? `${filteredIndexedItems.length}/${items.length} Item`
                : `${items.length} Item (${formatAngka(totalQty)} Qty)`}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {items.length > 0 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  itemSearchInputRef.current?.blur();
                }}
                className="relative flex-1 sm:w-64 md:w-72"
              >
                <FiSearch className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={itemSearchInputRef}
                  type="text"
                  enterKeyHint="search"
                  value={itemListSearch}
                  onChange={(e) => setItemListSearch(e.target.value)}
                  placeholder="Cari di daftar dihitung..."
                  className={`w-full bg-white border border-slate-300 rounded-lg pl-8 pr-7 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none ${stageTheme.inputFocus}`}
                />
                {itemListSearch && (
                  <button
                    type="button"
                    onClick={() => setItemListSearch("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    title="Reset pencarian daftar"
                  >
                    <FiX className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>
            )}

            <span
              className={`hidden sm:inline font-bold text-xs shrink-0 ${stageTheme.accentText}`}
            >
              {trimmedItemListSearch
                ? `Tampil ${filteredIndexedItems.length} dari ${items.length} Item`
                : `${items.length} Item (${formatAngka(totalQty)} Qty)`}
            </span>
          </div>
        </div>

        {/* TAMPILAN HP: Daftar Kartu Opname */}
        <div className="md:hidden space-y-2 mb-4">
          {items.length === 0 ? (
            <div
              className={`rounded-xl border bg-white p-5 text-center text-xs text-slate-500 ${stageTheme.formBorder}`}
            >
              Belum ada barang. Scan barcode atau ketik nama/kode di atas.
            </div>
          ) : filteredIndexedItems.length === 0 ? (
            <div
              className={`rounded-xl border bg-white p-5 text-center text-xs text-slate-500 ${stageTheme.formBorder}`}
            >
              Tidak ada barang di daftar yang cocok dengan &quot;{itemListSearch}&quot;.
            </div>
          ) : (
            filteredIndexedItems.map(({ item, originalIndex }) => {
              const isDupNameQty =
                (item.nama_br || "").trim() !== "" &&
                (duplicateNameQtyCounts[getDuplicateNameQtyKey(item)] || 0) > 1;

              return (
                <div
                  key={`m-${item.kd_br}-${originalIndex}`}
                  onClick={() => handleOpenActionModal(originalIndex)}
                  className={`rounded-xl border p-2.5 space-y-2 shadow-xs ${
                    isDupNameQty
                      ? "bg-red-50 border-red-400 active:bg-red-100"
                      : `bg-white active:bg-slate-50 ${stageTheme.formBorder}`
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                        <span
                          className={`font-bold ${
                            isDupNameQty ? "text-red-700" : stageTheme.accentText
                          }`}
                        >
                          #{originalIndex + 1}
                        </span>
                        <span
                          className={`font-semibold ${
                            isDupNameQty ? "text-red-700" : "text-blue-700"
                          }`}
                        >
                          {item.kd_br}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600 border border-slate-200">
                          {item.satuan || "-"}
                        </span>
                        {isDupNameQty && (
                          <span className="rounded bg-red-600 text-white px-1.5 py-0.5 font-sans font-bold text-[9px]">
                            Duplikat
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-xs leading-snug mt-0.5 break-words ${
                          isDupNameQty
                            ? "text-red-700 font-bold"
                            : "text-slate-900 font-semibold"
                        }`}
                      >
                        {item.nama_br}
                      </p>
                    </div>
                    <FiEdit2
                      className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                        isDupNameQty ? "text-red-500" : "text-slate-400"
                      }`}
                    />
                  </div>

                  <div
                    className={`flex items-center justify-between gap-2 pt-1.5 border-t ${
                      isDupNameQty ? "border-red-200" : "border-slate-100"
                    }`}
                  >
                    <div className="text-[11px]">
                      <span className="text-slate-400 block text-[9px]">HPP</span>
                      <span className="font-mono font-bold text-cyan-700">
                        {formatAngka(item.hpp)}
                      </span>
                    </div>

                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleQtyAdjust(originalIndex, -1)}
                        className="bg-fuchsia-50 hover:bg-fuchsia-100 text-fuchsia-700 border border-fuchsia-300 rounded w-6 h-7 flex items-center justify-center"
                      >
                        <FiMinus className="w-3 h-3" />
                      </button>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          focusQuickInput(true);
                        }}
                        className="inline-block"
                      >
                        <input
                          ref={(el) => {
                            mobileQtyInputRefs.current[originalIndex] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          enterKeyHint="done"
                          maxLength={4}
                          value={item.qty}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            handleQtyChange(originalIndex, e.target.value)
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.keyCode === 13) {
                              e.preventDefault();
                              focusQuickInput(true);
                            }
                          }}
                          className={`w-11 h-7 bg-white text-center rounded border focus:outline-none focus:border-teal-600 font-mono text-xs font-bold ${
                            isDupNameQty
                              ? "border-red-500 text-red-700"
                              : "border-fuchsia-400 text-slate-900"
                          }`}
                        />
                      </form>
                      <button
                        type="button"
                        onClick={() => handleQtyAdjust(originalIndex, 1)}
                        className="bg-fuchsia-50 hover:bg-fuchsia-100 text-fuchsia-700 border border-fuchsia-300 rounded w-6 h-7 flex items-center justify-center"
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
              );
            })
          )}
        </div>

        {/* TAMPILAN TABLET & PC: Tabel Grid Detail Opname */}
        <div
          ref={tableContainerRef}
          tabIndex={0}
          className={`hidden md:block overflow-x-auto border bg-white rounded-xl mb-4 max-h-[550px] overflow-y-auto focus:outline-none shadow-xs ${stageTheme.formBorder}`}
        >
          <table className="w-full text-left border-collapse text-xs md:text-sm">
            <thead className="sticky top-0 z-10">
              <tr className={stageTheme.tableHeadBg}>
                <th className="p-2.5 border-b border-r border-slate-200 w-14 text-center">
                  NO
                </th>
                <th className="p-2.5 border-b border-r border-slate-200 w-28">
                  KODE
                </th>
                <th className="p-2.5 border-b border-r border-slate-200 min-w-[160px]">
                  NAMA BARANG
                </th>
                <th className="p-2.5 border-b border-r border-slate-200 w-16 text-center">
                  SAT
                </th>
                <th className="p-2.5 border-b border-r border-slate-200 w-28 bg-cyan-50 text-cyan-800 text-right">
                  HPP
                </th>
                <th className="p-2.5 border-b border-r border-slate-200 w-32 bg-fuchsia-50 text-fuchsia-800 text-center">
                  QTY
                </th>
                <th className="p-2.5 border-b border-slate-200 w-28 text-right">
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
                    Belum ada barang. Scan barcode atau ketik nama/kode di atas.
                  </td>
                </tr>
              ) : filteredIndexedItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="p-6 text-center text-slate-500 text-xs md:text-sm"
                  >
                    Tidak ada barang di daftar yang cocok dengan &quot;{itemListSearch}&quot;.
                  </td>
                </tr>
              ) : (
                filteredIndexedItems.map(({ item, originalIndex }) => {
                  const isDupNameQty =
                    (item.nama_br || "").trim() !== "" &&
                    (duplicateNameQtyCounts[getDuplicateNameQtyKey(item)] || 0) >
                      1;

                  return (
                    <tr
                      key={`${item.kd_br}-${originalIndex}`}
                      onClick={() => handleOpenActionModal(originalIndex)}
                      className={`cursor-pointer transition-colors border-b ${
                        isDupNameQty
                          ? "bg-red-50 hover:bg-red-100/80 border-red-200"
                          : "hover:bg-slate-50 border-slate-100"
                      }`}
                    >
                      <td
                        className={`p-2 border-r text-center font-bold ${
                          isDupNameQty
                            ? "border-red-200 bg-red-100 text-red-700"
                            : `border-slate-100 bg-slate-50 ${stageTheme.accentText}`
                        }`}
                      >
                        {originalIndex + 1}
                      </td>
                      <td
                        className={`p-2 border-r font-mono font-medium ${
                          isDupNameQty
                            ? "border-red-200 text-red-700"
                            : "border-slate-100 text-blue-700"
                        }`}
                        title="Klik untuk edit/hapus"
                      >
                        {item.kd_br}
                      </td>
                      <td
                        className={`p-2 border-r max-w-xs ${
                          isDupNameQty
                            ? "border-red-200 text-red-700 font-bold"
                            : "border-slate-100 text-slate-900 font-medium"
                        }`}
                        title={item.nama_br}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="truncate">{item.nama_br}</span>
                          {isDupNameQty && (
                            <span className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-600 text-white">
                              Duplikat
                            </span>
                          )}
                        </div>
                      </td>
                      <td
                        className={`p-2 border-r text-center ${
                          isDupNameQty
                            ? "border-red-200 text-red-700"
                            : "border-slate-100 text-slate-600"
                        }`}
                      >
                        {item.satuan || "-"}
                      </td>
                      <td
                        className={`p-2 border-r text-right font-mono ${
                          isDupNameQty
                            ? "border-red-200 bg-red-50/70 text-red-700"
                            : "border-slate-100 bg-cyan-50/40 text-cyan-800"
                        }`}
                      >
                        {formatAngka(item.hpp)}
                      </td>
                      <td
                        className={`p-1.5 border-r text-center ${
                          isDupNameQty
                            ? "border-red-200 bg-red-100/60"
                            : "border-slate-100 bg-fuchsia-50/40"
                        }`}
                      >
                        <div className="flex items-center justify-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleQtyAdjust(originalIndex, -1);
                            }}
                            className="bg-white hover:bg-fuchsia-100 text-fuchsia-700 border border-fuchsia-300 rounded w-6 h-7 flex items-center justify-center text-[10px] shrink-0"
                            title="Kurangi 1"
                          >
                            <FiMinus className="w-3 h-3" />
                          </button>

                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              focusQuickInput(true);
                            }}
                            className="inline-block"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              ref={(el) => {
                                desktopQtyInputRefs.current[originalIndex] = el;
                              }}
                              type="text"
                              inputMode="numeric"
                              enterKeyHint="done"
                              maxLength={4}
                              value={item.qty}
                              onClick={(e) => e.stopPropagation()}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) =>
                                handleQtyChange(originalIndex, e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.keyCode === 13) {
                                  e.preventDefault();
                                  focusQuickInput(true);
                                }
                              }}
                              className={`w-12 bg-white text-center py-0.5 rounded border focus:outline-none focus:border-teal-600 font-mono text-sm font-bold [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                                isDupNameQty
                                  ? "border-red-500 text-red-700"
                                  : "border-fuchsia-400 text-slate-900"
                              }`}
                              placeholder="0"
                            />
                          </form>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleQtyAdjust(originalIndex, 1);
                            }}
                            className="bg-white hover:bg-fuchsia-100 text-fuchsia-700 border border-fuchsia-300 rounded w-6 h-7 flex items-center justify-center text-[10px] shrink-0"
                            title="Tambah 1"
                          >
                            <FiPlus className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td
                        className={`p-2 text-right font-mono font-bold ${
                          isDupNameQty ? "text-red-700" : "text-emerald-700"
                        }`}
                      >
                        {formatAngka(item.sub_total)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Catatan & Grand Total */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-6 items-center mb-5">
          <div className="lg:col-span-2 space-y-1">
            <label className="text-xs sm:text-sm font-semibold text-slate-600">
              Catatan :
            </label>
            <input
              type="text"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              className={`w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs sm:text-sm focus:outline-none text-slate-900 ${stageTheme.inputFocus}`}
            />
          </div>
          <div
            className={`bg-white border-2 p-2.5 sm:p-4 rounded-xl text-right shadow-xs ${stageTheme.totalBoxBorder}`}
          >
            <span className="text-[10px] sm:text-xs text-slate-500 font-bold block mb-0.5">
              {items.length} ITEM ({formatAngka(totalQty)} QTY) • GRAND TOTAL (Rp) :
            </span>
            <span
              className={`text-xl sm:text-3xl font-extrabold font-mono ${stageTheme.totalText}`}
            >
              {formatAngka(grandTotal)}
            </span>
          </div>
        </div>

        {/* Tombol Simpan / Update & Download PDF */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={handleRequestSimpan}
            disabled={loading || (!isEditMode && noBukuExists)}
            className={`w-full sm:w-auto disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white px-6 py-2.5 rounded-lg font-bold flex items-center justify-center gap-2 shadow-xs transition text-sm sm:text-base ${
              isEditMode
                ? "bg-amber-600 hover:bg-amber-700"
                : opnameStage === 1
                ? "bg-teal-600 hover:bg-teal-700"
                : "bg-indigo-600 hover:bg-indigo-700"
            }`}
          >
            <FiSave className="w-4 h-4 sm:w-5 sm:h-5" />
            {loading
              ? isEditMode
                ? "Memperbarui..."
                : "Menyimpan..."
              : isEditMode
              ? `Simpan Perubahan (Proses ${opnameStage})`
              : `Simpan Opname (Proses ${opnameStage})`}
          </button>

          {isEditMode && (
            <button
              type="button"
              onClick={handleSwitchToCreateMode}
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
            className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white px-5 py-2.5 rounded-lg font-bold flex items-center justify-center gap-2 shadow-xs transition text-sm sm:text-base"
          >
            <FiDownload className="w-4 h-4 sm:w-5 sm:h-5" />
            Download PDF
          </button>
        </div>

        {/* MODAL PENCARIAN BARANG MELAYANG FULL (HP / TAB / PC) */}
        {showQuickDropdown && (
          <div
            onClick={() => setShowQuickDropdown(false)}
            className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs z-[80] flex items-center justify-center p-2 sm:p-4 md:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl h-[92dvh] sm:h-[86vh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            >
              {/* Header Modal Pencarian */}
              <div
                className={`px-3.5 py-2.5 sm:px-4 sm:py-3 text-white flex items-center justify-between gap-2 shrink-0 ${stageTheme.modalHeaderBg}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FiSearch className="w-4 h-4 sm:w-5 sm:h-5 text-white/80 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm sm:text-base leading-tight truncate">
                      Cari Barang Opname (Proses {opnameStage})
                    </h3>
                    <p className="text-[11px] text-white/80">
                      {quickSearching
                        ? "Sedang mencari barang..."
                        : `Ditemukan ${quickResults.length} barang`}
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
              <div className="p-2.5 sm:p-3 bg-slate-50 border-b border-slate-200 shrink-0">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <FiSearch
                      className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${stageTheme.scanIcon}`}
                    />
                    <input
                      ref={modalQuickInputRef}
                      type="text"
                      enterKeyHint="search"
                      value={quickKeyword}
                      onChange={(e) => handleQuickSearchChange(e.target.value)}
                      onKeyDown={handleQuickSearchKeyDown}
                      placeholder="Ketik nama barang, kode, atau scan barcode..."
                      className={`w-full bg-white border-2 rounded-xl pl-9 pr-9 py-2 sm:py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${stageTheme.scanInputBorder}`}
                    />
                    {quickKeyword && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuickKeyword("");
                          setQuickResults([]);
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
                    className={`bg-gradient-to-r text-white px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl font-bold flex items-center gap-1.5 shadow-xs active:scale-95 transition shrink-0 text-xs sm:text-sm ${stageTheme.cameraBtn}`}
                    title="Buka Kamera Barcode Scanner"
                  >
                    <FiCamera className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span className="hidden sm:inline">Kamera</span>
                  </button>
                </div>
              </div>

              {/* Daftar Hasil Pencarian (Scrollable Penuh) */}
              <div className="flex-1 overflow-y-auto p-2.5 sm:p-3 space-y-1.5 bg-white">
                {quickSearching ? (
                  <div className="py-12 text-center text-slate-500 text-xs sm:text-sm">
                    Mencari semua barang...
                  </div>
                ) : quickResults.length === 0 ? (
                  <div className="py-12 text-center text-slate-500 text-xs sm:text-sm">
                    Barang tidak ditemukan. Coba kata kunci lain.
                  </div>
                ) : (
                  quickResults.map((b, idx) => {
                    const isHighlighted = idx === quickHighlight;
                    return (
                      <div
                        key={b.kd_br}
                        ref={(el) => {
                          quickOptionRefs.current[idx] = el;
                        }}
                        onMouseEnter={() => setQuickHighlight(idx)}
                        onClick={() => addItemToKeranjang(b)}
                        className={`p-2.5 sm:p-3 rounded-xl cursor-pointer flex justify-between items-center gap-3 transition border ${
                          isHighlighted
                            ? "bg-teal-50 border-teal-500 ring-1 ring-teal-500"
                            : "bg-slate-50/80 hover:bg-teal-50/60 border-slate-200 hover:border-teal-300"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                          <BarangThumb
                            barang={b}
                            baseServerUrl={baseServerUrl}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-mono text-teal-700 text-xs flex flex-wrap items-center gap-1.5 mb-0.5">
                              <span className="font-bold">{b.kd_br}</span>
                              {b.barcode && (
                                <span className="text-[10px] text-slate-600 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                                  Barcode: {b.barcode}
                                </span>
                              )}
                            </div>
                            <div className="text-slate-900 font-semibold text-xs sm:text-sm break-words">
                              {b.nama}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[10px] sm:text-xs text-slate-500">
                            Sat: <span className="font-semibold">{b.satuan}</span>
                          </div>
                          <div className="text-cyan-700 font-mono text-xs sm:text-sm font-bold">
                            {formatAngka(getBarangHppTerakhir(b))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Footer Modal Pencarian */}
              <div className="px-3 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] text-slate-500 hidden sm:inline">
                  Gunakan ↑↓ / PgUp PgDn • Enter untuk pilih • Esc untuk tutup
                </span>
                <span className="text-[11px] text-slate-500 sm:hidden">
                  Ketuk barang untuk pilih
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

        {/* MODAL RIWAYAT BUKU OPNAME (PROSES 1: EDIT & HAPUS | PROSES 2: EDIT SAJA) */}
        {!isKaryawan && showEditPickerModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[65] p-3 sm:p-4">
            <div className="bg-white border border-slate-200 w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-150">
              <div
                className={`p-3.5 sm:p-4 text-white flex items-center justify-between ${
                  opnameStage === 1 ? "bg-teal-700" : "bg-amber-600"
                }`}
              >
                <div className="flex items-center gap-2">
                  <FiFolder className="w-5 h-5" />
                  <div>
                    <h3 className="font-bold text-sm sm:text-base leading-tight">
                      Riwayat Opname (Proses {opnameStage})
                    </h3>
                    <p className="text-[11px] text-white/85">
                      {opnameStage === 1
                        ? "Edit atau hapus data opname berstatus BELUM GABUNG"
                        : "Pilih dan edit data opname berstatus BELUM GABUNG"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEditPickerModal(false)}
                  className="text-white/80 hover:text-white p-1 rounded-lg"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 border-b border-slate-200 bg-slate-50">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    editSearchInputRef.current?.blur();
                    loadEditableBooks(editBookSearch, opnameStage);
                  }}
                  className="flex items-center gap-2"
                >
                  <div className="relative flex-1">
                    <FiSearch className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={editSearchInputRef}
                      type="text"
                      enterKeyHint="search"
                      value={editBookSearch}
                      onChange={(e) => setEditBookSearch(e.target.value)}
                      placeholder="Cari No Buku, Penulis, Penghitung..."
                      className="w-full bg-white border border-slate-300 rounded-lg pl-9 pr-3 py-1.5 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loadingEditBooks}
                    className="bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold shrink-0"
                  >
                    Cari
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditBookSearch("");
                      loadEditableBooks("", opnameStage);
                    }}
                    disabled={loadingEditBooks}
                    title="Refresh"
                    className="p-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 shrink-0"
                  >
                    <FiRefreshCw
                      className={`w-3.5 h-3.5 ${
                        loadingEditBooks ? "animate-spin" : ""
                      }`}
                    />
                  </button>
                </form>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {loadingEditBooks || loadingEditDetails ? (
                  <div className="py-10 text-center text-xs sm:text-sm text-slate-500">
                    {loadingEditDetails
                      ? "Memuat detail item opname..."
                      : "Memuat riwayat buku opname..."}
                  </div>
                ) : editBookList.length === 0 ? (
                  <div className="py-10 text-center text-xs sm:text-sm text-slate-500">
                    Tidak ada data opname BELUM GABUNG pada Proses{" "}
                    {opnameStage}.
                  </div>
                ) : (
                  editBookList
                    .filter((b) => {
                      const q = editBookSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        b.no_buku.toLowerCase().includes(q) ||
                        b.penulis.toLowerCase().includes(q) ||
                        b.penghitung.toLowerCase().includes(q) ||
                        b.pengawas.toLowerCase().includes(q)
                      );
                    })
                    .map((book) => (
                      <div
                        key={book.no_buku}
                        className="w-full bg-white hover:bg-amber-50/50 border border-slate-200 hover:border-amber-300 rounded-xl p-3 transition shadow-2xs flex items-center justify-between gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectBookForEdit(book)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="font-mono font-extrabold text-sm text-amber-800">
                              {book.no_buku}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                              {formatShortDate(book.tgl_opname) || "-"}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 truncate">
                            Penulis: <strong>{book.penulis || "-"}</strong> •
                            Hitung: <strong>{book.penghitung || "-"}</strong>
                          </div>
                          <div className="font-mono font-bold text-xs text-teal-700 mt-0.5">
                            Rp {formatAngka(book.total)}
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSelectBookForEdit(book)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[11px] transition"
                            title="Edit Opname"
                          >
                            <FiEdit2 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          {opnameStage === 1 && (
                            <button
                              type="button"
                              onClick={() => setDeleteBookTarget(book)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 font-bold text-[11px] transition"
                              title="Hapus Opname"
                            >
                              <FiTrash2 className="w-3.5 h-3.5" />
                              Hapus
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                )}
              </div>

              <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowEditPickerModal(false)}
                  className="bg-slate-200 hover:bg-slate-300 text-slate-800 px-5 py-1.5 rounded-lg text-xs font-bold"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL KONFIRMASI HAPUS RIWAYAT BUKU (KHUSUS PROSES 1) */}
        {!isKaryawan && deleteBookTarget && opnameStage === 1 && (
          <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center z-[72] p-4">
            <div className="bg-white border border-slate-200 w-full max-w-sm rounded-2xl overflow-hidden shadow-2xl flex flex-col animate-in fade-in zoom-in-95 duration-150">
              <div className="p-4 bg-red-600 text-white flex items-center gap-2.5">
                <FiTrash2 className="w-5 h-5 shrink-0" />
                <h3 className="font-bold text-sm sm:text-base">
                  Hapus Opname Proses {opnameStage}?
                </h3>
              </div>
              <div className="p-4 text-xs sm:text-sm text-slate-700 space-y-2">
                <p>
                  Apakah Anda yakin ingin menghapus data opname Proses{" "}
                  <strong>{opnameStage}</strong> untuk No. Buku{" "}
                  <strong className="font-mono text-red-700">
                    {deleteBookTarget.no_buku}
                  </strong>
                  ?
                </p>
                <p className="text-[11px] text-slate-500">
                  Tindakan ini akan menghapus data buku beserta daftar barangnya
                  di server.
                </p>
              </div>
              <div className="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setDeleteBookTarget(null)}
                  disabled={deletingBook}
                  className="flex-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 py-2 rounded-xl font-bold text-xs sm:text-sm"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={executeDeleteBook}
                  disabled={deletingBook}
                  className="flex-1 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white py-2 rounded-xl font-bold text-xs sm:text-sm"
                >
                  {deletingBook ? "Menghapus..." : "Ya, Hapus"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL KONFIRMASI SIMPAN / UPDATE OPNAME */}
        {showSaveConfirmModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[70] p-4">
            <div className="bg-white border border-slate-200 w-full max-w-md rounded-2xl overflow-hidden shadow-2xl flex flex-col animate-in fade-in zoom-in-95 duration-150">
              <div
                className={`p-4 text-white flex items-center justify-between ${stageTheme.modalHeaderBg}`}
              >
                <div className="flex items-center gap-2">
                  <FiSave className="w-5 h-5 text-emerald-200" />
                  <h3 className="font-bold text-sm sm:text-base">
                    {isEditMode
                      ? `Konfirmasi Update Opname (Proses ${opnameStage})`
                      : `Konfirmasi Simpan Opname (Proses ${opnameStage})`}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSaveConfirmModal(false)}
                  className="text-white/80 hover:text-white p-1 rounded-lg"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 space-y-3 text-xs sm:text-sm text-slate-700">
                <p className="font-medium text-slate-800">
                  {isEditMode ? (
                    <>
                      Apakah Anda yakin ingin memperbarui data stok opname{" "}
                      <span className="font-bold">Proses {opnameStage}</span>{" "}
                      berikut?
                    </>
                  ) : (
                    <>
                      Apakah Anda yakin ingin menyimpan data stok opname{" "}
                      <span className="font-bold">Proses {opnameStage}</span>{" "}
                      berikut?
                    </>
                  )}
                </p>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Tahap Opname</span>
                    <span className={`font-bold ${stageTheme.accentText}`}>
                      Proses {opnameStage} {isEditMode ? "(Edit)" : "(Baru)"}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">No Buku</span>
                    <span className="font-bold text-slate-900 font-mono">
                      {normalizedNoBuku}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Tanggal</span>
                    <span className="font-semibold text-slate-900">
                      {formatShortDate(tanggal)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Total Item / Qty</span>
                    <span className="font-semibold text-slate-900">
                      {items.length} Item ({formatAngka(totalQty)} Qty)
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 pt-1.5 border-t border-slate-200">
                    <span className="text-slate-600 font-semibold">
                      Grand Total
                    </span>
                    <span
                      className={`font-extrabold font-mono ${stageTheme.totalText}`}
                    >
                      Rp {formatAngka(grandTotal)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowSaveConfirmModal(false)}
                  className="flex-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition active:scale-95"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={executeSimpan}
                  disabled={loading}
                  className={`flex-1 disabled:bg-slate-300 text-white py-2.5 rounded-xl font-bold flex items-center justify-center gap-1.5 text-xs sm:text-sm shadow-xs transition active:scale-95 ${
                    isEditMode
                      ? "bg-amber-600 hover:bg-amber-700"
                      : opnameStage === 1
                      ? "bg-teal-600 hover:bg-teal-700"
                      : "bg-indigo-600 hover:bg-indigo-700"
                  }`}
                >
                  <FiCheckCircle className="w-4 h-4" />
                  OK, Lanjutkan
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL NOTIFIKASI / HASIL SIMPAN */}
        {saveFeedbackModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[75] p-4">
            <div className="bg-white border border-slate-200 w-full max-w-sm rounded-2xl overflow-hidden shadow-2xl flex flex-col animate-in fade-in zoom-in-95 duration-150">
              <div
                className={`p-4 flex items-center gap-2.5 text-white ${
                  saveFeedbackModal.type === "success"
                    ? "bg-emerald-600"
                    : saveFeedbackModal.type === "warning"
                    ? "bg-amber-500"
                    : "bg-red-600"
                }`}
              >
                {saveFeedbackModal.type === "success" ? (
                  <FiCheckCircle className="w-5 h-5 shrink-0" />
                ) : (
                  <FiAlertTriangle className="w-5 h-5 shrink-0" />
                )}
                <h3 className="font-bold text-sm sm:text-base">
                  {saveFeedbackModal.title}
                </h3>
              </div>

              <div className="p-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
                {saveFeedbackModal.message}
              </div>

              <div className="p-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
                <button
                  type="button"
                  onClick={handleCloseFeedbackModal}
                  className={`w-full sm:w-auto px-6 py-2 rounded-xl font-bold text-xs sm:text-sm text-white transition active:scale-95 ${
                    saveFeedbackModal.type === "success"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : saveFeedbackModal.type === "warning"
                      ? "bg-amber-500 hover:bg-amber-600"
                      : "bg-red-600 hover:bg-red-700"
                  }`}
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL KAMERA BARCODE SCANNER (KHUSUS HP) */}
        {showCameraModal && (
          <div className="fixed inset-0 bg-slate-900/75 flex items-center justify-center z-[60] p-4">
            <div className="bg-white border border-slate-200 w-full max-w-sm rounded-2xl overflow-hidden shadow-2xl flex flex-col animate-in fade-in zoom-in-95 duration-150">
              <div
                className={`p-3 text-white flex items-center justify-between ${stageTheme.modalHeaderBg}`}
              >
                <div className="flex items-center gap-2 font-bold text-sm">
                  <FiCamera className="text-white/80 w-4 h-4" />
                  <span>Arahkan Kamera ke Barcode</span>
                </div>
                <button
                  onClick={stopCamera}
                  className="text-white/80 hover:text-white p-1"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 flex flex-col items-center">
                {cameraError ? (
                  <div className="text-red-600 text-xs text-center py-8 px-2">
                    {cameraError}
                  </div>
                ) : (
                  <div className="w-full relative rounded-xl overflow-hidden bg-slate-900 flex items-center justify-center border-2 border-teal-500">
                    <div id="camera-reader" className="w-full h-64"></div>
                  </div>
                )}
                <p className="text-[11px] text-slate-500 text-center mt-3">
                  Pastikan barcode berada di dalam kotak pemindai dan pencahayaan cukup.
                </p>
              </div>

              <div className="p-3 bg-slate-50 border-t border-slate-200 text-center">
                <button
                  type="button"
                  onClick={stopCamera}
                  className="bg-slate-200 hover:bg-slate-300 text-slate-800 px-5 py-1.5 rounded-lg text-xs font-semibold"
                >
                  Tutup Kamera
                </button>
              </div>
            </div>
          </div>
        )}

        {/* POPUP MODAL: EDIT & HAPUS BARANG DARI BARIS TABEL */}
        {showActionModal && currentSelectedItem && selectedItemIndex !== null && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
            <div className="bg-white border border-slate-200 w-full max-w-md rounded-2xl overflow-hidden shadow-2xl flex flex-col animate-in fade-in zoom-in-95 duration-150">
              <div className="p-4 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FiEdit2 className={`w-5 h-5 ${stageTheme.accentText}`} />
                  <h3 className="font-bold text-base text-slate-900">
                    Edit / Hapus Barang
                  </h3>
                </div>
                <button
                  onClick={() => setShowActionModal(false)}
                  className="text-slate-500 hover:text-slate-800 p-1 rounded-lg"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 space-y-4">
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                  <div className="flex items-center justify-between text-xs text-blue-700 font-mono mb-1">
                    <span className="font-bold">
                      KODE: {currentSelectedItem.kd_br}
                    </span>
                    <span className="text-slate-500">
                      SAT: {currentSelectedItem.satuan}
                    </span>
                  </div>
                  <h4 className="font-semibold text-slate-900 text-sm mb-2">
                    {currentSelectedItem.nama_br}
                  </h4>
                  <div className="flex items-center justify-between text-xs border-t border-slate-200 pt-2 font-mono">
                    <span className="text-slate-500">Harga Pokok (HPP):</span>
                    <span className="text-cyan-700 font-bold">
                      Rp {formatAngka(currentSelectedItem.hpp)}
                    </span>
                  </div>
                </div>

                <div className="bg-fuchsia-50/50 p-3.5 rounded-xl border border-fuchsia-200">
                  <label className="block text-xs font-bold text-fuchsia-800 mb-2 text-center uppercase tracking-wider">
                    Jumlah Qty Opname
                  </label>
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleQtyAdjust(selectedItemIndex, -1)}
                      className="w-12 h-12 bg-white hover:bg-fuchsia-100 text-fuchsia-700 border border-fuchsia-300 rounded-xl flex items-center justify-center font-bold text-lg transition active:scale-95"
                    >
                      <FiMinus className="w-5 h-5" />
                    </button>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        setShowActionModal(false);
                        focusQuickInput(true);
                      }}
                      className="inline-block"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="text"
                        inputMode="numeric"
                        enterKeyHint="done"
                        maxLength={4}
                        value={currentSelectedItem.qty}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          handleQtyChange(selectedItemIndex, e.target.value)
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.keyCode === 13) {
                            e.preventDefault();
                            setShowActionModal(false);
                            focusQuickInput(true);
                          }
                        }}
                        className="w-24 h-12 bg-white text-center text-slate-900 rounded-xl border-2 border-fuchsia-400 focus:outline-none focus:border-teal-600 font-mono text-xl font-bold"
                      />
                    </form>
                    <button
                      type="button"
                      onClick={() => handleQtyAdjust(selectedItemIndex, 1)}
                      className="w-12 h-12 bg-white hover:bg-fuchsia-100 text-fuchsia-700 border border-fuchsia-300 rounded-xl flex items-center justify-center font-bold text-lg transition active:scale-95"
                    >
                      <FiPlus className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="mt-3 text-center text-xs font-mono">
                    <span className="text-slate-500">Subtotal: </span>
                    <span className="text-emerald-700 font-bold text-sm">
                      Rp {formatAngka(currentSelectedItem.sub_total)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleClearCurrentRow}
                  className="flex-1 bg-red-50 hover:bg-red-600 border border-red-300 text-red-700 hover:text-white py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 transition text-sm active:scale-95"
                >
                  <FiTrash2 className="w-4 h-4" />
                  Hapus Baris
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowActionModal(false);
                    focusQuickInput(true);
                  }}
                  className="flex-1 bg-teal-600 hover:bg-teal-700 text-white py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 transition text-sm shadow-xs active:scale-95"
                >
                  <FiCheckCircle className="w-4 h-4" />
                  Selesai
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* TAMPILAN KHUSUS DOWNLOAD PDF / CETAK A4 */}
      <div className="hidden print:block bg-white text-black p-2 text-xs">
        <div className="border-b-2 border-black pb-2 mb-3 flex justify-between items-start">
          <div>
            <h1 className="text-base font-bold uppercase tracking-wide">
              KOPERASI NIAGA ABADI RIDHOTULLAH
            </h1>
            <p className="text-xs font-semibold">
              LAPORAN STOK OPNAME MASTER BARANG (PROSES {opnameStage})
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
                KODE
              </th>
              <th className="border border-black px-1.5 py-1 text-left">
                NAMA BARANG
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
            {items.map((item, idx) => (
              <tr key={`print-${item.kd_br}-${idx}`}>
                <td className="border border-black px-1.5 py-1 text-center">
                  {idx + 1}
                </td>
                <td className="border border-black px-1.5 py-1 font-mono">
                  {item.kd_br}
                </td>
                <td className="border border-black px-1.5 py-1">
                  {item.nama_br}
                </td>
                <td className="border border-black px-1.5 py-1 text-center">
                  {item.satuan || "-"}
                </td>
                <td className="border border-black px-1.5 py-1 text-right font-mono">
                  {formatAngka(item.hpp)}
                </td>
                <td className="border border-black px-1.5 py-1 text-center font-mono">
                  {item.qty}
                </td>
                <td className="border border-black px-1.5 py-1 text-right font-mono font-semibold">
                  {formatAngka(item.sub_total)}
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