// src/pages/order-kasir.tsx
"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import Link from "next/link";
import Layout from "@/components/Layout";
import {
  FiSearch,
  FiCamera,
  FiSave,
  FiTrash2,
  FiMinus,
  FiPlus,
  FiX,
  FiCheckCircle,
  FiMessageCircle,
  FiAlertCircle,
  FiArrowLeft,
  FiShoppingBag,
  FiUsers,
  FiRefreshCw,
} from "react-icons/fi";
import {
  buildWhatsAppUrl,
  fetchAdminWA,
  getLocalAdminWA,
  getLocalDateYYYYMMDD,
  formatDateDDMMYYYY,
} from "@/utils/waHelper";

const KASIR_DRAFT_KEY = "naripo_order_kasir_draft";

interface KasirPOItem {
  kd_br: string;
  kd: string;
  nama: string;
  satuan: string;
  harga: number;
  qty: number;
  rasa: string;
}

interface SelectedCustomer {
  kd_cus: string;
  nama: string;
  alamat?: string;
}

function normalizeRole(u: any): string {
  const raw = String(
    u?.role || u?.Hak || u?.hak || u?.level_user || u?.level || ""
  )
    .trim()
    .toLowerCase();
  if (raw === "karyawan") return "karyawan";
  if (raw === "pengurus") return "pengurus";
  if (raw === "admin" || raw.includes("admin")) return "admin";
  if (raw === "kasir") return "kasir";
  if (raw === "customer" || raw === "pelanggan") return "customer";
  return raw || "customer";
}

function getJenisOrderByRole(role: string): string {
  if (role === "kasir") return "KASIR";
  if (role === "karyawan") return "KARYAWAN";
  if (role === "admin" || role === "pengurus") return "ADMIN";
  if (role === "customer") return "CUSTOMER";
  return "ADMIN";
}

function extractKdTran(res: any): string | number | null {
  if (!res) return null;
  if (
    typeof res === "number" ||
    (typeof res === "string" && res.trim() !== "")
  ) {
    return res;
  }
  if (Array.isArray(res) && res.length > 0) {
    return extractKdTran(res[0]);
  }
  if (typeof res === "object") {
    const candidateKeys = [
      "kd_tran",
      "KD_TRAN",
      "Kd_Tran",
      "no_tran",
      "NO_TRAN",
      "kd_po",
      "KD_PO",
      "no_po",
      "NO_PO",
      "nomor",
      "NOMOR",
      "id",
      "ID",
    ];
    for (const key of candidateKeys) {
      if (res[key] !== undefined && res[key] !== null && res[key] !== "") {
        return res[key];
      }
    }
    if (res.data) return extractKdTran(res.data);
    if (res.result) return extractKdTran(res.result);
  }
  return null;
}

function parseStock(prod: any): number | null {
  const raw =
    prod?.stok_akhir ??
    prod?.STOK_AKHIR ??
    prod?.stok ??
    prod?.STOK ??
    prod?.stock;

  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return null;
  }
  const num = Number(String(raw).replace(/,/g, ""));
  return Number.isFinite(num) ? num : null;
}

function getProductImageCandidates(prod: any, apiUrl: string): string[] {
  const candidateKeys = [
    "gambar_url",
    "GAMBAR_URL",
    "image_url",
    "IMAGE_URL",
    "url_gambar",
    "URL_GAMBAR",
    "gambar",
    "GAMBAR",
    "gambar_barang",
    "GAMBAR_BARANG",
    "gambar_br",
    "GAMBAR_BR",
    "foto",
    "FOTO",
    "foto_barang",
    "FOTO_BARANG",
    "foto_produk",
    "FOTO_PRODUK",
    "image",
    "IMAGE",
    "photo",
    "PHOTO",
    "img",
    "IMG",
    "thumbnail",
    "THUMBNAIL",
    "path_gambar",
    "PATH_GAMBAR",
    "file_gambar",
    "FILE_GAMBAR",
  ];

  let raw = "";
  for (const key of candidateKeys) {
    const val = prod?.[key];
    if (val !== undefined && val !== null) {
      const str = String(val).trim();
      if (str && str !== "-" && str.toLowerCase() !== "null" && str !== "0") {
        raw = str;
        break;
      }
    }
  }

  if (!raw) return [];
  if (/^data:image\//i.test(raw)) return [raw];

  // Potong akhiran /api maupun /api-backend agar path gambar tidak salah
  const origin = apiUrl
    .replace(/\/api(?:-backend)?\/?$/i, "")
    .replace(/\/$/, "");
  const normalized = raw.replace(/\\/g, "/");
  const urls: string[] = [];

  if (/^https?:\/\//i.test(normalized)) {
    urls.push(normalized);
    // Jika backend mengirim URL localhost/127.0.0.1, arahkan ulang ke origin aktif
    try {
      const parsed = new URL(normalized);
      if (
        origin &&
        (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
      ) {
        urls.push(`${origin}${parsed.pathname}`);
      }
    } catch {}
    return Array.from(new Set(urls));
  }

  const clean = normalized.replace(/^\/+/, "").replace(/^public\//i, "");
  const encodedClean = clean
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");

  if (clean.includes("/")) {
    urls.push(`${origin}/${encodedClean}`);
    urls.push(`${origin}/uploads/${encodedClean}`);
    urls.push(`${origin}/images/${encodedClean}`);
    urls.push(`${origin}/storage/${encodedClean}`);
  } else {
    const encodedFile = encodeURIComponent(clean);
    urls.push(`${origin}/uploads/${encodedFile}`);
    urls.push(`${origin}/images/${encodedFile}`);
    urls.push(`${origin}/storage/${encodedFile}`);
    urls.push(`${origin}/uploads/barang/${encodedFile}`);
    urls.push(`${origin}/images/barang/${encodedFile}`);
    urls.push(`${origin}/storage/barang/${encodedFile}`);
  }

  return Array.from(new Set(urls));
}

function ProductThumb({ prod, apiUrl }: { prod: any; apiUrl: string }) {
  const candidates = useMemo(
    () => getProductImageCandidates(prod, apiUrl),
    [prod, apiUrl]
  );
  const [attemptIdx, setAttemptIdx] = useState(0);

  useEffect(() => {
    setAttemptIdx(0);
  }, [candidates.join("|")]);

  const activeSrc = candidates[attemptIdx] || "";

  if (!activeSrc) {
    return (
      <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 shrink-0 flex items-center justify-center text-slate-400">
        <FiShoppingBag className="w-5 h-5" />
      </div>
    );
  }

  return (
    <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
      <img
        src={activeSrc}
        alt={prod?.nama || "Produk"}
        loading="lazy"
        onError={() => setAttemptIdx((prev) => prev + 1)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}

export default function OrderKasirPage() {
  const router = useRouter();

  const [isAuthorized, setIsAuthorized] = useState(false);
  const [userRole, setUserRole] = useState("customer");

  // Pencarian Barang
  const [searchInput, setSearchInput] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [searching, setSearching] = useState(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [items, setItems] = useState<KasirPOItem[]>([]);

  // Pilihan Pelanggan / Anggota (khusus kasir & karyawan wajib, admin/pengurus opsional)
  const [customerList, setCustomerList] = useState<SelectedCustomer[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [customerError, setCustomerError] = useState<string | null>(null);
  const [selectedCustomer, setSelectedCustomer] =
    useState<SelectedCustomer | null>(null);
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerHighlightIdx, setCustomerHighlightIdx] = useState(0);

  const [deliveryDate, setDeliveryDate] = useState("");
  const [catatan, setCatatan] = useState("");
  const [loading, setLoading] = useState(false);
  const [adminWA, setAdminWA] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [successInfo, setSuccessInfo] = useState<{
    kdTran: string | number;
    total: number;
    waUrl: string;
  } | null>(null);

  const [isScannerActive, setIsScannerActive] = useState(false);
  const [scannerStarting, setScannerStarting] = useState(false);
  const html5QrCodeRef = useRef<any>(null);
  const scanHandledRef = useRef<boolean>(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const modalSearchInputRef = useRef<HTMLInputElement>(null);
  const customerSearchInputRef = useRef<HTMLInputElement>(null);
  const searchSeqRef = useRef<number>(0);
  const resultRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const customerResultRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const qtyInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const hasLoadedDraft = useRef(false);
  const hasFetchedCustomersRef = useRef(false);

  const [staffInfo, setStaffInfo] = useState({
    nama: "CUSTOMER",
    user: "ADMIN",
    kd_cus: "",
    jenis: "ADMIN",
  });

  const rawApiUrl =
    process.env.NEXT_PUBLIC_API_URL || "http://103.125.42.217:8081/api";
  const apiUrl = rawApiUrl.replace(/\/$/, "");

  const canSelectCustomer =
    userRole === "kasir" ||
    userRole === "karyawan" ||
    userRole === "admin" ||
    userRole === "pengurus";
  const mustSelectCustomer = userRole === "kasir" || userRole === "karyawan";

  const fetchCustomerList = async (tokenOverride?: string, force = false) => {
    if (!force && hasFetchedCustomersRef.current) return;
    const token =
      tokenOverride ||
      localStorage.getItem("token") ||
      localStorage.getItem("auth_token");
    if (!token) return;

    hasFetchedCustomersRef.current = true;
    setLoadingCustomers(true);
    setCustomerError(null);
    try {
      const headers = {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      };

      const [usersRes, piutangRes] = await Promise.allSettled([
        fetch(`${apiUrl}/users`, { method: "GET", headers }),
        fetch(`${apiUrl}/lap-piutang`, { method: "GET", headers }),
      ]);

      if (
        (usersRes.status === "fulfilled" && usersRes.value.status === 401) ||
        (piutangRes.status === "fulfilled" && piutangRes.value.status === 401)
      ) {
        router.replace("/login");
        return;
      }

      const extractRows = async (
        settled: PromiseSettledResult<Response>
      ): Promise<any[]> => {
        if (settled.status !== "fulfilled" || !settled.value.ok) return [];
        const json = await settled.value.json().catch(() => null);
        if (!json || json?.success === false) return [];
        if (Array.isArray(json)) return json;
        if (Array.isArray(json?.data)) return json.data;
        if (Array.isArray(json?.data?.data)) return json.data.data;
        return [];
      };

      const [userRows, piutangRows] = await Promise.all([
        extractRows(usersRes),
        extractRows(piutangRes),
      ]);

      if (userRows.length === 0 && piutangRows.length === 0) {
        hasFetchedCustomersRef.current = false;
        throw new Error("Gagal memuat daftar pelanggan.");
      }

      const mapped: SelectedCustomer[] = [];
      const seen = new Set<string>();

      // 1. Masukkan data dari /lap-piutang (punya kd_cus, nama, alamat)
      for (const row of piutangRows) {
        const kdCus = String(row?.kd_cus ?? row?.KD_CUS ?? "").trim();
        const nama = String(row?.nama ?? row?.NAMA ?? "").trim();
        if (!kdCus || !nama || seen.has(kdCus)) continue;
        seen.add(kdCus);
        mapped.push({
          kd_cus: kdCus,
          nama,
          alamat: String(row?.alamat ?? row?.ALAMAT ?? "").trim(),
        });
      }

      // 2. Gabungkan semua pelanggan dari /users yang punya kd_cus
      for (const row of userRows) {
        const kdCus = String(row?.kd_cus ?? row?.KD_CUS ?? "").trim();
        const nama = String(row?.name ?? row?.nama ?? row?.NAMA ?? "").trim();
        if (!kdCus || !nama || seen.has(kdCus)) continue;
        seen.add(kdCus);
        mapped.push({
          kd_cus: kdCus,
          nama,
          alamat: String(row?.alamat ?? row?.email ?? row?.username ?? "").trim(),
        });
      }

      mapped.sort((a, b) => a.nama.localeCompare(b.nama, "id"));
      setCustomerList(mapped);
    } catch (err: any) {
      hasFetchedCustomersRef.current = false;
      setCustomerError(err?.message || "Gagal mengambil daftar pelanggan.");
    } finally {
      setLoadingCustomers(false);
    }
  };

  // Cek role, muat draft tersimpan, daftar pelanggan (jika kasir/karyawan/admin/pengurus), & WA admin
  useEffect(() => {
    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    if (!token) {
      router.replace("/login");
      return;
    }

    let localRole = "customer";
    try {
      const savedUserStr = localStorage.getItem("user");
      const localKdCus =
        localStorage.getItem("kd_cus") || localStorage.getItem("kdCus") || "";
      if (savedUserStr) {
        const u = JSON.parse(savedUserStr);
        localRole = normalizeRole(u);

        setUserRole(localRole);
        setStaffInfo({
          nama: u?.name || u?.nama || "CUSTOMER",
          user: u?.username || u?.nama || "ADMIN",
          kd_cus: String(
            u?.kd_cus || localKdCus || u?.username || ""
          ).trim(),
          jenis: getJenisOrderByRole(localRole),
        });
      }
    } catch {}

    setIsAuthorized(true);
    setDeliveryDate(getLocalDateYYYYMMDD());
    setAdminWA(getLocalAdminWA());

    if (
      localRole === "kasir" ||
      localRole === "karyawan" ||
      localRole === "admin" ||
      localRole === "pengurus"
    ) {
      void fetchCustomerList(token);
    }

    // Validasi ulang role & sesi ke /me secara non-blocking
    fetch(`${apiUrl}/me`, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        if (!res.ok) return;
        const json = await res.json();
        const me = json?.user || json?.data || json;
        if (!me || typeof me !== "object") return;

        const serverRole = normalizeRole(me);

        setUserRole(serverRole);
        const localKdCus =
          localStorage.getItem("kd_cus") || localStorage.getItem("kdCus") || "";
        setStaffInfo({
          nama: me?.name || me?.nama || "CUSTOMER",
          user: me?.username || me?.nama || "ADMIN",
          kd_cus: String(
            me?.kd_cus || localKdCus || me?.username || ""
          ).trim(),
          jenis: getJenisOrderByRole(serverRole),
        });

        if (
          serverRole === "kasir" ||
          serverRole === "karyawan" ||
          serverRole === "admin" ||
          serverRole === "pengurus"
        ) {
          void fetchCustomerList(token);
        }
      })
      .catch(() => {});

    fetchAdminWA(apiUrl, token).then((wa) => {
      if (wa) setAdminWA(wa);
    });

    try {
      const savedDraft = localStorage.getItem(KASIR_DRAFT_KEY);
      if (savedDraft) {
        const parsed = JSON.parse(savedDraft);
        if (Array.isArray(parsed.items)) {
          setItems(parsed.items);
        }
        if (typeof parsed.catatan === "string") {
          setCatatan(parsed.catatan);
        }
        if (
          parsed.selectedCustomer &&
          typeof parsed.selectedCustomer.kd_cus === "string" &&
          parsed.selectedCustomer.kd_cus.trim() !== ""
        ) {
          setSelectedCustomer(parsed.selectedCustomer);
        }
      }
    } catch {}
    hasLoadedDraft.current = true;

    return () => {
      void stopScanner();
    };
  }, [apiUrl, router]);

  // Simpan otomatis ke localStorage setiap kali daftar barang / catatan / pelanggan berubah
  useEffect(() => {
    if (!hasLoadedDraft.current) return;
    try {
      localStorage.setItem(
        KASIR_DRAFT_KEY,
        JSON.stringify({
          items,
          catatan,
          selectedCustomer: canSelectCustomer ? selectedCustomer : null,
        })
      );
    } catch {}
  }, [items, catatan, selectedCustomer, canSelectCustomer]);

  // Buka modal cari barang otomatis saat ketik >= 2 karakter
  useEffect(() => {
    const q = searchInput.trim();
    if (q.length < 2) {
      searchSeqRef.current += 1;
      setSearching(false);
      setSearchResults([]);
      setHighlightedIndex(-1);
      return;
    }

    setIsSearchModalOpen(true);

    const timer = setTimeout(() => {
      searchBarang(q, false);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!isSearchModalOpen) return;
    const timer = setTimeout(() => {
      const el = modalSearchInputRef.current;
      if (el && document.activeElement !== el) {
        el.focus();
        const len = el.value.length;
        try {
          el.setSelectionRange(len, len);
        } catch {}
      }
    }, 20);
    return () => clearTimeout(timer);
  }, [isSearchModalOpen]);

  useEffect(() => {
    if (!isCustomerModalOpen) return;
    setCustomerHighlightIdx(0);
    const timer = setTimeout(() => {
      customerSearchInputRef.current?.focus();
    }, 30);
    return () => clearTimeout(timer);
  }, [isCustomerModalOpen]);

  useEffect(() => {
    if (highlightedIndex >= 0 && resultRefs.current[highlightedIndex]) {
      resultRefs.current[highlightedIndex]?.scrollIntoView({
        block: "nearest",
      });
    }
  }, [highlightedIndex]);

  useEffect(() => {
    if (
      customerHighlightIdx >= 0 &&
      customerResultRefs.current[customerHighlightIdx]
    ) {
      customerResultRefs.current[customerHighlightIdx]?.scrollIntoView({
        block: "nearest",
      });
    }
  }, [customerHighlightIdx]);

  // Shortcut Escape global untuk tutup modal barang, modal pelanggan, atau scanner
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isCustomerModalOpen) {
          e.preventDefault();
          setIsCustomerModalOpen(false);
          return;
        }
        if (
          isSearchModalOpen ||
          searchInput ||
          searchResults.length > 0 ||
          searching
        ) {
          e.preventDefault();
          closeSearchModal();
          return;
        }
        if (isScannerActive) {
          e.preventDefault();
          void stopScanner();
        }
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [
    isCustomerModalOpen,
    isSearchModalOpen,
    isScannerActive,
    searchInput,
    searchResults.length,
    searching,
  ]);

  // Tampilkan semua pelanggan tanpa dibatasi 50 baris
  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customerList;
    return customerList.filter(
      (c) =>
        c.nama.toLowerCase().includes(q) ||
        c.kd_cus.toLowerCase().includes(q) ||
        (c.alamat || "").toLowerCase().includes(q)
    );
  }, [customerList, customerSearch]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2200);
  };

  const playBeep = () => {
    try {
      const audioCtx = new (window.AudioContext ||
        (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.12);
    } catch {}
  };

  const parsePrice = (val: any): number => {
    if (typeof val === "number") return val;
    if (typeof val === "string") {
      return parseFloat(val.replace(/[^0-9.-]+/g, "")) || 0;
    }
    return 0;
  };

  const focusSearchBox = () => {
    setTimeout(() => {
      const searchEl = searchInputRef.current;
      if (searchEl) {
        searchEl.focus();
        searchEl.select();
      }
    }, 40);
  };

  const clearInputOnly = () => {
    searchSeqRef.current += 1;
    setSearchInput("");
    setSearchResults([]);
    setHighlightedIndex(-1);
    setSearching(false);
    setTimeout(() => {
      if (isSearchModalOpen) {
        modalSearchInputRef.current?.focus();
      } else {
        searchInputRef.current?.focus();
      }
    }, 20);
  };

  const closeSearchModal = () => {
    searchSeqRef.current += 1;
    setIsSearchModalOpen(false);
    setSearchInput("");
    setSearchResults([]);
    setHighlightedIndex(-1);
    setSearching(false);
    if (isScannerActive) {
      void stopScanner();
    }
    focusSearchBox();
  };

  const selectCustomer = (cust: SelectedCustomer) => {
    setSelectedCustomer(cust);
    setIsCustomerModalOpen(false);
    setCustomerSearch("");
    setErrorMsg(null);
    showToast(`Kpd Yth. ${cust.nama}`);
    focusSearchBox();
  };

  const addProductToKasir = (prod: any) => {
    const kdBr = String(prod.kd_br || prod.kd || prod.id || "").trim();
    if (!kdBr) return;

    const harga = Math.round(
      parsePrice(prod.h_anggota || prod.price || prod.hpp)
    );

    setItems((prev) => {
      const existingIdx = prev.findIndex((i) => i.kd_br === kdBr);
      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          qty: updated[existingIdx].qty + 1,
        };
        return updated;
      }
      return [
        {
          kd_br: kdBr,
          kd: String(prod.kd || "").trim(),
          nama: String(prod.nama || prod.name || "-").trim(),
          satuan: String(prod.satuan || "DUS").trim(),
          harga,
          qty: 1,
          rasa: "",
        },
        ...prev,
      ];
    });

    playBeep();
    showToast(`+ ${prod.nama || kdBr}`);
    searchSeqRef.current += 1;
    setIsSearchModalOpen(false);
    setSearchInput("");
    setSearchResults([]);
    setHighlightedIndex(-1);
    setSearching(false);

    // Fokus langsung ke kolom Qty baik di PC maupun di HP agar langsung ketik angka
    setTimeout(() => {
      const qtyEl = qtyInputRefs.current[kdBr];
      if (qtyEl) {
        qtyEl.focus();
        qtyEl.select();
      }
    }, 60);
  };

  const searchBarang = async (query: string, autoPickExact: boolean) => {
    const seq = ++searchSeqRef.current;
    setSearching(true);
    setErrorMsg(null);
    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");

    try {
      const res = await fetch(
        `${apiUrl}/barangs?search=${encodeURIComponent(query)}&limit=15`,
        {
          headers: {
            Accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        }
      );

      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      if (!res.ok) throw new Error("Gagal mencari barang.");
      const json = await res.json();
      if (seq !== searchSeqRef.current) return;

      const list: any[] = Array.isArray(json)
        ? json
        : Array.isArray(json?.data)
        ? json.data
        : [];

      if (autoPickExact) {
        const qLower = query.trim().toLowerCase();
        const exact = list.find(
          (p) =>
            String(p.barcode || "").trim().toLowerCase() === qLower ||
            String(p.kd_br || "").trim().toLowerCase() === qLower ||
            String(p.kd || "").trim().toLowerCase() === qLower
        );
        if (exact) {
          addProductToKasir(exact);
          return;
        }
        if (list.length === 1) {
          addProductToKasir(list[0]);
          return;
        }
        if (list.length === 0) {
          setErrorMsg(`Barang "${query}" tidak ditemukan.`);
        }
      }

      setSearchResults(list);
      setHighlightedIndex(list.length > 0 ? 0 : -1);
      if (list.length > 0) {
        setIsSearchModalOpen(true);
      }
    } catch (err: any) {
      if (seq === searchSeqRef.current) {
        setErrorMsg(err.message || "Gagal mengambil data barang.");
      }
    } finally {
      if (seq === searchSeqRef.current) {
        setSearching(false);
      }
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "PageDown") {
      if (searchResults.length > 0) {
        e.preventDefault();
        setHighlightedIndex((prev) =>
          prev < searchResults.length - 1 ? prev + 1 : 0
        );
      }
      return;
    }

    if (e.key === "ArrowUp" || e.key === "PageUp") {
      if (searchResults.length > 0) {
        e.preventDefault();
        setHighlightedIndex((prev) =>
          prev > 0 ? prev - 1 : searchResults.length - 1
        );
      }
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeSearchModal();
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      if (searchResults.length > 0 && highlightedIndex >= 0) {
        const chosen = searchResults[highlightedIndex];
        if (chosen) {
          addProductToKasir(chosen);
          return;
        }
      }
      if (searchInput.trim()) {
        searchBarang(searchInput.trim(), true);
      }
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchResults.length > 0 && highlightedIndex >= 0) {
      const chosen = searchResults[highlightedIndex];
      if (chosen) {
        addProductToKasir(chosen);
        return;
      }
    }
    if (searchInput.trim()) {
      searchBarang(searchInput.trim(), true);
    }
  };

  const handleCustomerKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "PageDown") {
      if (filteredCustomers.length > 0) {
        e.preventDefault();
        setCustomerHighlightIdx((prev) =>
          prev < filteredCustomers.length - 1 ? prev + 1 : 0
        );
      }
      return;
    }
    if (e.key === "ArrowUp" || e.key === "PageUp") {
      if (filteredCustomers.length > 0) {
        e.preventDefault();
        setCustomerHighlightIdx((prev) =>
          prev > 0 ? prev - 1 : filteredCustomers.length - 1
        );
      }
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const chosen = filteredCustomers[customerHighlightIdx];
      if (chosen) selectCustomer(chosen);
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setIsCustomerModalOpen(false);
    }
  };

  const loadHtml5QrcodeScript = (): Promise<any> => {
    return new Promise((resolve, reject) => {
      if (typeof window === "undefined") {
        reject(new Error("Browser tidak tersedia."));
        return;
      }
      if ((window as any).Html5Qrcode) {
        resolve((window as any).Html5Qrcode);
        return;
      }

      const existingScript = document.getElementById(
        "html5-qrcode-cdn-script"
      ) as HTMLScriptElement | null;

      if (existingScript) {
        existingScript.addEventListener("load", () => {
          resolve((window as any).Html5Qrcode);
        });
        existingScript.addEventListener("error", () => {
          reject(new Error("Gagal memuat library scanner."));
        });
        return;
      }

      const script = document.createElement("script");
      script.id = "html5-qrcode-cdn-script";
      script.src = "https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js";
      script.async = true;
      script.onload = () => resolve((window as any).Html5Qrcode);
      script.onerror = () =>
        reject(new Error("Gagal memuat library scanner kamera."));
      document.body.appendChild(script);
    });
  };

  const stopScanner = async () => {
    const instance = html5QrCodeRef.current;
    html5QrCodeRef.current = null;

    if (instance) {
      try {
        const state =
          typeof instance.getState === "function" ? instance.getState() : 2;
        if (state === 2 || state === 3) {
          await instance.stop();
        }
      } catch {}
      try {
        instance.clear();
      } catch {}
    }

    setScannerStarting(false);
    setIsScannerActive(false);
  };

  const startScanner = async () => {
    if (scannerStarting) return;
    searchInputRef.current?.blur();
    modalSearchInputRef.current?.blur();
    setErrorMsg(null);

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setErrorMsg(
        "Kamera HP hanya bisa aktif melalui HTTPS (atau localhost)."
      );
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setErrorMsg("Browser HP ini tidak mendukung akses kamera.");
      return;
    }

    scanHandledRef.current = false;
    setIsScannerActive(true);
    setScannerStarting(true);

    try {
      await stopScanner();
      setIsScannerActive(true);
      setScannerStarting(true);

      const Html5Qrcode = await loadHtml5QrcodeScript();
      if (!Html5Qrcode) {
        throw new Error("Library kamera tidak siap.");
      }

      let containerEl: HTMLElement | null = null;
      for (let i = 0; i < 15; i++) {
        containerEl = document.getElementById("kasir-po-scanner-box");
        if (containerEl) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      if (!containerEl) {
        throw new Error("Area kamera belum siap, silakan coba lagi.");
      }

      const Formats = (window as any).Html5QrcodeSupportedFormats;
      const supportedFormats = Formats
        ? [
            Formats.EAN_13,
            Formats.EAN_8,
            Formats.UPC_A,
            Formats.UPC_E,
            Formats.CODE_128,
            Formats.CODE_39,
            Formats.ITF,
            Formats.QR_CODE,
          ].filter((f) => f !== undefined)
        : undefined;

      const html5QrCode = new Html5Qrcode("kasir-po-scanner-box", {
        verbose: false,
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        ...(supportedFormats ? { formatsToSupport: supportedFormats } : {}),
      });
      html5QrCodeRef.current = html5QrCode;

      const scanConfig = {
        fps: 15,
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
          const width = Math.min(Math.floor(viewfinderWidth * 0.85), 320);
          const height = Math.min(Math.floor(viewfinderHeight * 0.55), 180);
          return {
            width: Math.max(width, 160),
            height: Math.max(height, 100),
          };
        },
        disableFlip: false,
      };

      const onScanSuccess = (decodedText: string) => {
        if (scanHandledRef.current) return;
        const cleanCode = String(decodedText || "").trim();
        if (!cleanCode) return;

        scanHandledRef.current = true;
        void stopScanner().then(() => {
          searchBarang(cleanCode, true);
        });
      };

      try {
        await html5QrCode.start(
          { facingMode: "environment" },
          scanConfig,
          onScanSuccess,
          () => {}
        );
      } catch {
        const cameras = await Html5Qrcode.getCameras();
        if (!Array.isArray(cameras) || cameras.length === 0) {
          throw new Error("Kamera tidak ditemukan pada perangkat ini.");
        }
        const backCam =
          cameras.find((c: any) =>
            /back|rear|environment|belakang/i.test(String(c.label || ""))
          ) || cameras[cameras.length - 1];

        await html5QrCode.start(
          backCam.id,
          scanConfig,
          onScanSuccess,
          () => {}
        );
      }
    } catch (err: any) {
      await stopScanner();
      const rawMsg = String(err?.message || err || "");
      if (/NotAllowedError|Permission/i.test(rawMsg)) {
        setErrorMsg(
          "Izin kamera ditolak. Izinkan akses kamera di pengaturan browser HP Anda."
        );
      } else if (/NotFoundError|tidak ditemukan/i.test(rawMsg)) {
        setErrorMsg("Kamera tidak ditemukan di perangkat ini.");
      } else if (/NotReadableError|TrackStartError/i.test(rawMsg)) {
        setErrorMsg(
          "Kamera sedang dipakai aplikasi lain. Tutup aplikasi lain lalu coba lagi."
        );
      } else {
        setErrorMsg(rawMsg || "Gagal membuka kamera scanner.");
      }
    } finally {
      setScannerStarting(false);
    }
  };

  const updateItemQty = (kdBr: string, nextQty: number) => {
    const safeQty = Math.max(1, Math.min(9999, nextQty));
    setItems((prev) =>
      prev.map((item) =>
        item.kd_br === kdBr ? { ...item, qty: safeQty } : item
      )
    );
  };

  const updateItemRasa = (kdBr: string, rasa: string) => {
    setItems((prev) =>
      prev.map((item) => (item.kd_br === kdBr ? { ...item, rasa } : item))
    );
  };

  const removeItem = (kdBr: string) => {
    setItems((prev) => prev.filter((item) => item.kd_br !== kdBr));
  };

  const totalItemCount = items.length;
  const totalQtyCount = items.reduce((acc, item) => acc + item.qty, 0);
  const grandTotal = Math.round(
    items.reduce((acc, item) => acc + item.harga * item.qty, 0)
  );

  // Target pelanggan yang dipakai untuk PO
  const activeCustomer =
    canSelectCustomer && selectedCustomer
      ? selectedCustomer
      : {
          kd_cus: staffInfo.kd_cus,
          nama: staffInfo.nama,
        };

  const handleSimpanPO = async () => {
    setErrorMsg(null);

    if (mustSelectCustomer && !selectedCustomer) {
      setErrorMsg("Wajib memilih pelanggan / anggota terlebih dahulu.");
      setIsCustomerModalOpen(true);
      return;
    }

    if (!deliveryDate) {
      setErrorMsg("Pilih tanggal kirim terlebih dahulu.");
      return;
    }

    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    if (!token) {
      router.replace("/login");
      return;
    }

    if (items.length === 0) {
      setErrorMsg("Belum ada barang yang di-scan atau dipilih.");
      return;
    }

    const activeKdCus = String(activeCustomer.kd_cus || "").trim();
    const activeNamaPelanggan = String(activeCustomer.nama || "CUSTOMER").trim();

    if (!activeKdCus) {
      setErrorMsg(
        canSelectCustomer
          ? "Kode pelanggan (kd_cus) tidak ditemukan. Silakan pilih pelanggan."
          : "Kode pelanggan (kd_cus) tidak ditemukan. Silakan login ulang."
      );
      return;
    }

    setLoading(true);

    try {
      const now = new Date();
      const today = getLocalDateYYYYMMDD(now);
      const jamSekarang = now.toLocaleTimeString("id-ID", { hour12: false });
      const namaUserLogin = staffInfo.nama || staffInfo.user || "ADMIN";
      const jenisOrder = staffInfo.jenis || "ADMIN";
      const ketFinal = catatan.trim()
        ? `Kirim: ${deliveryDate} | ${catatan.trim()}`
        : `Kirim: ${deliveryDate}`;

      const headerPayload = {
        tgl: today,
        TGL: today,
        jam: jamSekarang,
        JAM: jamSekarang,
        tgl_kirim: deliveryDate,
        TGL_KIRIM: deliveryDate,
        ket: ketFinal,
        KET: ketFinal,
        kd_cus: activeKdCus,
        KD_CUS: activeKdCus,
        nama_pelanggan: activeNamaPelanggan,
        NAMA_PELANGGAN: activeNamaPelanggan,
        status: "PROSES ORDER",
        STATUS: "PROSES ORDER",
        total: grandTotal,
        TOTAL: grandTotal,
        jumlah: grandTotal,
        JUMLAH: grandTotal,
        nilai: grandTotal,
        NILAI: grandTotal,
        rp_total: grandTotal,
        RP_TOTAL: grandTotal,
        nilai_po: grandTotal,
        NILAI_PO: grandTotal,
        nama_admin: namaUserLogin,
        NAMA_ADMIN: namaUserLogin,
        nama_adm: namaUserLogin,
        NAMA_ADM: namaUserLogin,
        admin: namaUserLogin,
        ADMIN: namaUserLogin,
        pemesan: namaUserLogin,
        PEMESAN: namaUserLogin,
        user: namaUserLogin,
        USER: namaUserLogin,
        kpb: namaUserLogin,
        KPB: namaUserLogin,
        jenis: jenisOrder,
        JENIS: jenisOrder,
      };

      const resHeader = await fetch(`${apiUrl}/po-note`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(headerPayload),
      });

      if (resHeader.status === 401) {
        router.replace("/login");
        return;
      }

      const resultHeader = await resHeader.json();
      if (
        !resHeader.ok ||
        (resultHeader.success !== undefined && !resultHeader.success)
      ) {
        throw new Error(resultHeader.message || "Gagal membuat Header PO Note");
      }

      const createdKdTran = extractKdTran(resultHeader);
      if (!createdKdTran) {
        throw new Error(
          "Nomor transaksi (kd_tran) tidak ditemukan dari server."
        );
      }

      const bulkPayload = {
        items: items.map((item, idx) => ({
          no_tran: parseInt(String(createdKdTran), 10),
          NO_URUT: idx + 1,
          KD_BR: item.kd_br,
          RASA: item.rasa.trim() || "-",
          QTY: Math.round(item.qty),
          SAT: item.satuan || "DUS",
          harga: Math.round(item.harga),
          subtotal: Math.round(item.harga * item.qty),
          kd: item.kd,
          nama_br: item.nama,
        })),
      };

      const resDetail = await fetch(`${apiUrl}/detail-po-plg/bulk`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(bulkPayload),
      });

      if (resDetail.status === 401) {
        router.replace("/login");
        return;
      }

      const resultDetail = await resDetail.json();
      if (
        !resDetail.ok ||
        (resultDetail.success !== undefined && !resultDetail.success)
      ) {
        throw new Error(
          resultDetail.message || "Gagal menyimpan rincian pesanan PO"
        );
      }

      const waMessage = [
        "*INFO PESANAN BARU (PO)*",
        `No PO: *${createdKdTran}*`,
        `Pelanggan: ${activeNamaPelanggan} (${activeKdCus})`,
        ...(canSelectCustomer && activeNamaPelanggan !== namaUserLogin
          ? [`Kasir / Input: ${namaUserLogin}`]
          : []),
        `Tgl Kirim: ${formatDateDDMMYYYY(deliveryDate)}`,
        "",
        `Total Item: ${totalQtyCount} item`,
        `*Total Akhir: Rp ${grandTotal.toLocaleString("id-ID")}*`,
        "",
        "*Segera Proses*",
      ].join("\n");

      const latestAdminWA = await fetchAdminWA(apiUrl, token);
      const targetWA = latestAdminWA || adminWA || getLocalAdminWA();
      if (latestAdminWA) setAdminWA(latestAdminWA);
      const waUrl = buildWhatsAppUrl(targetWA, waMessage);

      // Hapus draft tersimpan setelah sukses simpan PO
      localStorage.removeItem(KASIR_DRAFT_KEY);
      setItems([]);
      setCatatan("");
      if (canSelectCustomer) {
        setSelectedCustomer(null);
      }
      setSuccessInfo({
        kdTran: createdKdTran,
        total: grandTotal,
        waUrl,
      });

      window.open(waUrl, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      setErrorMsg(
        err.message || "Terjadi kesalahan koneksi saat menyimpan pesanan."
      );
    } finally {
      setLoading(false);
    }
  };

  if (!isAuthorized) {
    return (
      <Layout>
        <Head>
          <title>Order Kasir PO - Naripo</title>
        </Head>
        <div className="min-h-screen flex items-center justify-center text-xs text-slate-500">
          Memeriksa akses...
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <Head>
        <title>Order Kasir PO - Naripo</title>
      </Head>

      <div className="w-full px-2.5 sm:px-5 lg:px-8 py-3 sm:py-5 min-h-screen text-xs space-y-3 pb-24">
        <div className="flex items-center justify-between bg-slate-900 text-white rounded-2xl px-3.5 py-2.5 shadow-sm">
          <div className="flex items-center gap-2 min-w-0">
            <FiShoppingBag className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h1 className="font-bold text-sm sm:text-base leading-tight">
                Order Kasir (PO)
              </h1>
              <p className="text-[10px] text-slate-300 truncate">
                {canSelectCustomer
                  ? selectedCustomer
                    ? `Kpd Yth. ${selectedCustomer.nama} • Kasir: ${staffInfo.nama}`
                    : `Kasir: ${staffInfo.nama}`
                  : staffInfo.nama}
              </p>
            </div>
          </div>

          {userRole !== "karyawan" && (
            <Link
              href="/cart"
              className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-white px-3 py-1.5 rounded-xl text-[11px] font-semibold border border-slate-700 shrink-0"
            >
              <FiArrowLeft className="w-3.5 h-3.5" /> Keranjang Biasa
            </Link>
          )}
        </div>

        {/* PILIH PELANGGAN / ANGGOTA (Hanya tampil untuk kasir, karyawan, admin, pengurus; tersembunyi untuk customer) */}
        {canSelectCustomer && (
          <div
            className={`rounded-2xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs ${
              mustSelectCustomer && !selectedCustomer
                ? "bg-amber-50 border-amber-300"
                : "bg-white border-slate-200"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  selectedCustomer
                    ? "bg-teal-100 text-teal-700"
                    : mustSelectCustomer
                    ? "bg-amber-200 text-amber-800"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                <FiUsers className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Order Untuk Pelanggan / Anggota{" "}
                  {mustSelectCustomer ? "(Wajib)" : "(Opsional)"}
                </p>
                {selectedCustomer ? (
                  <p className="font-bold text-slate-800 text-xs sm:text-sm truncate">
                    Kpd Yth. {selectedCustomer.nama}
                  </p>
                ) : (
                  <p className="text-xs font-semibold text-amber-800">
                    {mustSelectCustomer
                      ? "Belum memilih pelanggan. Klik tombol di samping untuk memilih."
                      : `Default akun sendiri: Kpd Yth. ${staffInfo.nama}`}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {selectedCustomer && !mustSelectCustomer && (
                <button
                  type="button"
                  onClick={() => setSelectedCustomer(null)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsCustomerModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs active:scale-95 transition"
              >
                <FiUsers className="w-3.5 h-3.5" />
                <span>
                  {selectedCustomer ? "Ganti Pelanggan" : "Pilih Pelanggan"}
                </span>
              </button>
            </div>
          </div>
        )}

        {toastMsg && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[60] bg-emerald-600 text-white px-4 py-2 rounded-full shadow-lg text-xs font-bold">
            {toastMsg}
          </div>
        )}

        {/* STICKY SCAN BARCODE & CARI BARANG */}
        <div className="sticky top-14 sm:top-16 z-30 bg-white rounded-2xl border-2 border-blue-500 p-2.5 shadow-sm space-y-2">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <FiSearch className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="search"
                enterKeyHint="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Scan Barcode atau ketik nama / kode... (Esc untuk batal)"
                className="w-full pl-9 pr-20 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:border-blue-500 [&::-webkit-search-cancel-button]:hidden"
              />
              <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {searchInput && (
                  <button
                    type="button"
                    onClick={clearInputOnly}
                    title="Bersihkan pencarian"
                    className="p-1 text-slate-400 hover:text-red-600 transition"
                  >
                    <FiX className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold active:scale-95 transition"
                >
                  Cari
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={scannerStarting}
              onClick={() => {
                if (isScannerActive) {
                  void stopScanner();
                } else {
                  void startScanner();
                }
              }}
              className={`px-3.5 py-2.5 rounded-xl text-white font-bold flex items-center gap-1.5 shadow-xs active:scale-95 transition shrink-0 ${
                isScannerActive
                  ? "bg-red-500 hover:bg-red-600"
                  : "bg-teal-700 hover:bg-teal-800"
              } disabled:opacity-60`}
              title="Scan Barcode Kamera"
            >
              {isScannerActive ? (
                <FiX className="w-4 h-4" />
              ) : (
                <FiCamera className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">
                {scannerStarting
                  ? "Membuka..."
                  : isScannerActive
                  ? "Tutup"
                  : "Kamera"}
              </span>
            </button>
          </form>

          {isScannerActive && !isSearchModalOpen && (
            <div className="rounded-xl overflow-hidden bg-slate-950 border-2 border-emerald-500 p-2 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-emerald-300 px-1">
                <span className="font-semibold">
                  {scannerStarting
                    ? "Menyiapkan kamera belakang..."
                    : "Arahkan barcode ke dalam kotak scan"}
                </span>
                <button
                  type="button"
                  onClick={() => void stopScanner()}
                  className="px-2 py-0.5 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-[10px]"
                >
                  Tutup Kamera
                </button>
              </div>
              <div
                id="kasir-po-scanner-box"
                className="w-full min-h-[220px] rounded-lg overflow-hidden bg-black"
              />
            </div>
          )}
        </div>

        {/* MODAL POPUP PILIH PELANGGAN / ANGGOTA (HANYA NAMA TOKO) */}
        {isCustomerModalOpen && (
          <div
            onClick={() => setIsCustomerModalOpen(false)}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]"
            >
              <div className="bg-teal-700 text-white px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FiUsers className="w-5 h-5 shrink-0 text-teal-100" />
                  <div className="min-w-0">
                    <h2 className="font-bold text-sm sm:text-base leading-tight truncate">
                      Pilih Pelanggan / Anggota
                    </h2>
                    <p className="text-[11px] text-teal-100">
                      {loadingCustomers
                        ? "Memuat daftar pelanggan..."
                        : `Menampilkan ${filteredCustomers.length} dari ${customerList.length} pelanggan`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCustomerModalOpen(false)}
                  title="Tutup (Esc)"
                  className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition shrink-0"
                >
                  <FiX className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 border-b border-slate-200 bg-white flex items-center gap-2">
                <div className="relative flex-1">
                  <FiSearch className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    ref={customerSearchInputRef}
                    type="search"
                    value={customerSearch}
                    onChange={(e) => {
                      setCustomerSearch(e.target.value);
                      setCustomerHighlightIdx(0);
                    }}
                    onKeyDown={handleCustomerKeyDown}
                    placeholder="Cari nama toko / pelanggan..."
                    className="w-full pl-9 pr-9 py-2 bg-white border-2 border-teal-500 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
                  />
                  {customerSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomerSearch("");
                        customerSearchInputRef.current?.focus();
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-red-600 transition"
                    >
                      <FiX className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  disabled={loadingCustomers}
                  onClick={() => void fetchCustomerList(undefined, true)}
                  title="Muat ulang daftar pelanggan"
                  className="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition shrink-0 disabled:opacity-50"
                >
                  <FiRefreshCw
                    className={`w-4 h-4 ${
                      loadingCustomers ? "animate-spin" : ""
                    }`}
                  />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2 min-h-[260px] bg-white">
                {loadingCustomers ? (
                  <p className="py-12 text-center text-slate-400 text-xs">
                    Memuat daftar pelanggan...
                  </p>
                ) : customerError ? (
                  <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs text-center space-y-2">
                    <p>{customerError}</p>
                    <button
                      type="button"
                      onClick={() => void fetchCustomerList(undefined, true)}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold text-xs"
                    >
                      Coba Lagi
                    </button>
                  </div>
                ) : filteredCustomers.length === 0 ? (
                  <p className="py-12 text-center text-slate-400 text-xs">
                    Pelanggan tidak ditemukan.
                  </p>
                ) : (
                  filteredCustomers.map((cust, idx) => {
                    const isHighlighted = idx === customerHighlightIdx;
                    const isSelected = selectedCustomer?.kd_cus === cust.kd_cus;
                    return (
                      <button
                        key={`${cust.kd_cus}-${idx}`}
                        ref={(el) => {
                          customerResultRefs.current[idx] = el;
                        }}
                        type="button"
                        onMouseEnter={() => setCustomerHighlightIdx(idx)}
                        onClick={() => selectCustomer(cust)}
                        className={`w-full text-left px-3.5 py-3 rounded-xl border flex items-center justify-between gap-3 transition ${
                          isHighlighted
                            ? "bg-teal-50/80 border-teal-500 ring-1 ring-teal-500"
                            : "bg-white border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <p className="font-bold text-slate-800 text-xs sm:text-sm truncate">
                            {cust.nama}
                          </p>
                          {isSelected && (
                            <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-bold shrink-0">
                              Dipilih
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-bold text-teal-700 shrink-0">
                          Pilih ›
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  Gunakan ↑↓ • Enter untuk pilih • Esc untuk tutup
                </span>
                <button
                  type="button"
                  onClick={() => setIsCustomerModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs transition shrink-0"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL POPUP PENCARIAN BARANG MELAYANG */}
        {isSearchModalOpen && (
          <div
            onClick={closeSearchModal}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]"
            >
              <div className="bg-teal-700 text-white px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FiSearch className="w-5 h-5 shrink-0 text-teal-100" />
                  <div className="min-w-0">
                    <h2 className="font-bold text-sm sm:text-base leading-tight truncate">
                      Cari Barang Order Kasir
                    </h2>
                    <p className="text-[11px] text-teal-100">
                      {searching
                        ? "Mencari barang..."
                        : `Ditemukan ${searchResults.length} barang`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeSearchModal}
                  title="Tutup pencarian (Esc)"
                  className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition shrink-0"
                >
                  <FiX className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 border-b border-slate-200 bg-white space-y-2">
                <form
                  onSubmit={handleSearchSubmit}
                  className="flex items-center gap-2"
                >
                  <div className="relative flex-1">
                    <FiSearch className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      ref={modalSearchInputRef}
                      type="search"
                      enterKeyHint="search"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      onKeyDown={handleSearchKeyDown}
                      placeholder="Ketik nama barang, kode, atau scan barcode..."
                      className="w-full pl-9 pr-9 py-2 bg-white border-2 border-teal-500 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
                    />
                    {searchInput && (
                      <button
                        type="button"
                        onClick={clearInputOnly}
                        title="Hapus teks pencarian"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-red-600 transition"
                      >
                        <FiX className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={scannerStarting}
                    onClick={() => {
                      if (isScannerActive) {
                        void stopScanner();
                      } else {
                        void startScanner();
                      }
                    }}
                    className={`px-3.5 py-2.5 rounded-xl text-white font-bold flex items-center gap-1.5 shadow-xs active:scale-95 transition shrink-0 ${
                      isScannerActive
                        ? "bg-red-500 hover:bg-red-600"
                        : "bg-teal-700 hover:bg-teal-800"
                    } disabled:opacity-60`}
                    title="Scan Barcode Kamera"
                  >
                    {isScannerActive ? (
                      <FiX className="w-4 h-4" />
                    ) : (
                      <FiCamera className="w-4 h-4" />
                    )}
                    <span>
                      {scannerStarting
                        ? "Membuka..."
                        : isScannerActive
                        ? "Tutup"
                        : "Kamera"}
                    </span>
                  </button>
                </form>

                {isScannerActive && (
                  <div className="rounded-xl overflow-hidden bg-slate-950 border-2 border-emerald-500 p-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-emerald-300 px-1">
                      <span className="font-semibold">
                        {scannerStarting
                          ? "Menyiapkan kamera belakang..."
                          : "Arahkan barcode ke dalam kotak scan"}
                      </span>
                      <button
                        type="button"
                        onClick={() => void stopScanner()}
                        className="px-2 py-0.5 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-[10px]"
                      >
                        Tutup Kamera
                      </button>
                    </div>
                    <div
                      id="kasir-po-scanner-box"
                      className="w-full min-h-[200px] rounded-lg overflow-hidden bg-black"
                    />
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2 min-h-[260px] bg-white">
                {searching ? (
                  <p className="py-12 text-center text-slate-400 text-xs">
                    Mencari barang...
                  </p>
                ) : searchResults.length === 0 ? (
                  <p className="py-12 text-center text-slate-400 text-xs">
                    {searchInput.trim().length < 2
                      ? "Ketik minimal 2 huruf untuk mencari barang."
                      : `Barang "${searchInput.trim()}" tidak ditemukan.`}
                  </p>
                ) : (
                  searchResults.map((prod, idx) => {
                    const isHighlighted = idx === highlightedIndex;
                    const harga = parsePrice(
                      prod.h_anggota || prod.price || prod.hpp
                    );
                    const stokAkhir = parseStock(prod);

                    return (
                      <button
                        key={prod.kd_br}
                        ref={(el) => {
                          resultRefs.current[idx] = el;
                        }}
                        type="button"
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        onClick={() => addProductToKasir(prod)}
                        className={`w-full text-left px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2.5 transition ${
                          isHighlighted
                            ? "bg-teal-50/80 border-teal-500 ring-1 ring-teal-500"
                            : "bg-white border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <ProductThumb prod={prod} apiUrl={apiUrl} />

                          <div className="min-w-0 space-y-1 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono font-bold text-teal-700 text-xs">
                                {prod.kd_br}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] whitespace-nowrap">
                                {prod.barcode && prod.barcode !== "0"
                                  ? prod.barcode
                                  : "No Barcode"}
                              </span>
                            </div>
                            <p className="font-bold text-slate-800 text-xs sm:text-sm leading-snug line-clamp-2">
                              {prod.nama}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0 space-y-1">
                          <p className="text-[10px] text-slate-500 leading-none">
                            Sat: {prod.satuan || "DUS"}
                          </p>
                          <p className="font-mono font-extrabold text-teal-700 text-sm leading-none">
                            {harga.toLocaleString("id-ID")}
                          </p>
                          {stokAkhir !== null && (
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded font-mono font-bold text-[10px] leading-none ${
                                stokAkhir > 0
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-red-100 text-red-700"
                              }`}
                            >
                              Stok: {stokAkhir.toLocaleString("id-ID")}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  Gunakan ↑↓ / PgUp PgDn • Enter untuk pilih • Esc untuk tutup
                </span>
                <button
                  type="button"
                  onClick={closeSearchModal}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs transition shrink-0"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FiAlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-red-500"
            >
              <FiX className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* DAFTAR BARANG KASIR */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          {items.length === 0 ? (
            <div className="py-10 px-4 text-center text-slate-400 text-xs">
              Belum ada barang. Scan barcode atau ketik nama/kode barang di atas.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px] sm:text-xs lg:text-[13px]">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-semibold">
                    <th className="p-2 w-10 text-center">No</th>
                    <th className="p-2 min-w-[160px]">Nama Barang</th>
                    <th className="p-2 w-32 sm:w-44 lg:w-56">Varian / Rasa</th>
                    <th className="p-2 w-28 text-center">Qty</th>
                    <th className="p-2 w-24 text-right">Harga</th>
                    <th className="p-2 w-28 text-right">Subtotal</th>
                    <th className="p-2 w-10 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item, idx) => (
                    <tr key={item.kd_br} className="hover:bg-blue-50/40">
                      <td className="p-2 text-center font-mono text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="p-2">
                        <p className="font-bold text-slate-800 leading-snug">
                          {item.nama}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono">
                          {item.kd_br} • {item.satuan}
                        </p>
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          maxLength={60}
                          value={item.rasa}
                          onChange={(e) =>
                            updateItemRasa(item.kd_br, e.target.value)
                          }
                          placeholder="Varian..."
                          className="w-full px-2 py-1 text-[11px] sm:text-xs bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:border-blue-500 focus:outline-none"
                        />
                      </td>
                      <td className="p-1 text-center">
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            focusSearchBox();
                          }}
                          className="inline-flex items-center border border-slate-300 rounded-lg bg-white overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              updateItemQty(item.kd_br, item.qty - 1)
                            }
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 font-bold"
                          >
                            <FiMinus className="w-3 h-3" />
                          </button>
                          <input
                            ref={(el) => {
                              qtyInputRefs.current[item.kd_br] = el;
                            }}
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            enterKeyHint="done"
                            maxLength={4}
                            value={item.qty}
                            onFocus={(e) => e.target.select()}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                focusSearchBox();
                              }
                            }}
                            onChange={(e) => {
                              const n = parseInt(
                                e.target.value.replace(/\D/g, ""),
                                10
                              );
                              updateItemQty(item.kd_br, isNaN(n) ? 1 : n);
                            }}
                            className="w-10 text-center font-mono font-bold text-slate-800 focus:bg-blue-50 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateItemQty(item.kd_br, item.qty + 1)
                            }
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 font-bold"
                          >
                            <FiPlus className="w-3 h-3" />
                          </button>
                        </form>
                      </td>
                      <td className="p-2 text-right font-mono text-slate-600">
                        {item.harga.toLocaleString("id-ID")}
                      </td>
                      <td className="p-2 text-right font-mono font-bold text-slate-900">
                        {(item.harga * item.qty).toLocaleString("id-ID")}
                      </td>
                      <td className="p-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => removeItem(item.kd_br)}
                          className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                          title="Hapus"
                        >
                          <FiTrash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* TGL KIRIM, CATATAN & GRAND TOTAL */}
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 shadow-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block font-bold text-slate-700 text-xs">
                Tgl Kirim :
              </label>
              <input
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-slate-800 bg-white focus:outline-none focus:border-blue-500 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-bold text-slate-700 text-xs">
                Catatan :
              </label>
              <input
                type="text"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Catatan pesanan (opsional)..."
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-slate-800 bg-white focus:outline-none focus:border-blue-500 text-xs"
              />
            </div>
          </div>

          <div className="bg-slate-900 text-white rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <span className="text-[11px] font-bold tracking-wide text-slate-300 uppercase">
              {totalItemCount} ITEM ({totalQtyCount} QTY) • GRAND TOTAL (Rp) :
            </span>
            <span className="text-xl sm:text-2xl font-extrabold font-mono text-pink-400">
              {grandTotal.toLocaleString("id-ID")}
            </span>
          </div>

          <button
            type="button"
            onClick={handleSimpanPO}
            disabled={
              loading ||
              items.length === 0 ||
              (mustSelectCustomer && !selectedCustomer)
            }
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition"
          >
            <FiSave className="w-4 h-4" />
            <span>
              {loading
                ? "Menyimpan PO..."
                : mustSelectCustomer && !selectedCustomer
                ? "Pilih Pelanggan Terlebih Dahulu"
                : "Simpan Pesanan PO"}
            </span>
          </button>
        </div>

        {/* MODAL SUKSES + KIRIM WA ADMIN */}
        {successInfo && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl p-5 space-y-4 text-center">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <FiCheckCircle className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-slate-800 text-base">
                  Pesanan PO Berhasil Disimpan
                </h3>
                <p className="text-xs text-slate-600">
                  No PO:{" "}
                  <span className="font-mono font-bold text-blue-700">
                    {successInfo.kdTran}
                  </span>
                </p>
                <p className="text-sm font-extrabold text-slate-900 font-mono">
                  Rp {successInfo.total.toLocaleString("id-ID")}
                </p>
              </div>

              <div className="space-y-2 pt-1">
                <a
                  href={successInfo.waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm active:scale-95 transition"
                >
                  <FiMessageCircle className="w-4 h-4" /> Kirim Info ke WA Admin
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setSuccessInfo(null);
                    focusSearchBox();
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs transition"
                >
                  Buat Order Kasir Baru
                </button>
                <button
                  type="button"
                  onClick={() => router.push("/laporan/laporanpo")}
                  className="w-full py-2 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition"
                >
                  Lihat Laporan PO
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}