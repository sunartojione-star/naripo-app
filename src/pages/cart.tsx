"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/router";
import { productPrice, sumLines } from "@/utils/orderTotal";
import { syncPoTotal } from "@/utils/poTotal";
import Head from "next/head";
import Link from "next/link";
import Layout from "@/components/Layout";
import {
  FiArrowLeft,
  FiSave,
  FiShoppingBag,
  FiCheckCircle,
  FiX,
  FiMessageCircle,
  FiAlertCircle,
  FiMaximize,
  FiUser,
} from "react-icons/fi";
import { useCartStore } from "@/store/cartStore";
import { rollbackPO } from "@/utils/poRollback";
import {
  savePODetails,
  readJsonSafe,
  serverErrorMessage,
} from "@/utils/poDetails";
import CartItemList, {
  CartRow,
  SaveProgress,
  SavingOverlay,
  UndoInfo,
  UndoToast,
} from "@/components/CartItemList";
import {
  fetchAdminWA,
  buildWhatsAppUrl,
  getLocalAdminWA,
  getLocalDateYYYYMMDD,
  formatDateDDMMYYYY,
} from "@/utils/waHelper";

function extractKdTran(res: any): string | number | null {
  if (!res) return null;
  if (typeof res === "number" || (typeof res === "string" && res.trim() !== "")) {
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
    if (res.data !== undefined && res.data !== null) {
      const fromData = extractKdTran(res.data);
      if (fromData) return fromData;
    }
    if (res.result !== undefined && res.result !== null) {
      const fromResult = extractKdTran(res.result);
      if (fromResult) return fromResult;
    }
    for (const key of Object.keys(res)) {
      const lower = key.toLowerCase();
      if ((lower.includes("tran") || lower.includes("po") || lower === "id") && res[key]) {
        if (typeof res[key] === "string" || typeof res[key] === "number") {
          return res[key];
        }
      }
    }
  }
  return null;
}

export default function CartPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [deliveryDate, setDeliveryDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [adminWA, setAdminWA] = useState("");

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    kdTran: string | number;
    total: number;
    totalCocok: boolean;
    waUrl: string;
  } | null>(null);

  const [undoInfo, setUndoInfo] = useState<UndoInfo | null>(null);
  const [saveProgress, setSaveProgress] = useState<SaveProgress | null>(null);
  const rasaInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const closeUndo = useCallback(() => setUndoInfo(null), []);

  const [customerInfo, setCustomerInfo] = useState({
    nama: "CUSTOMER",
    alamat: "-",
    kota: "-",
    telepon: "-",
    kontak: "-",
    dept: "UTM",
    user: "MEMBER",
    kd_cus: "",
    jenis: "MEMBER",
  });

  const items = useCartStore((state: any) => state.items) || [];
  const removeFromCart = useCartStore((state: any) => state.removeFromCart);
  const updateQuantity = useCartStore((state: any) => state.updateQuantity);
  const updateVariant = useCartStore((state: any) => state.updateVariant);
  const clearCart = useCartStore((state: any) => state.clearCart);
  const restoreItem = useCartStore((state: any) => state.restoreItem);
  const addVariantLine = useCartStore((state: any) => state.addVariantLine);
  const catatan: string = useCartStore((state: any) => state.catatan) || "";
  const setCatatan = useCartStore((state: any) => state.setCatatan);

  const rawApiUrl =
    process.env.NEXT_PUBLIC_API_URL || "http://103.125.42.217:8081/api";
  const apiUrl = rawApiUrl.replace(/\/$/, "");

  const getEndpoint = (path: string) => {
    const cleanPath = path.replace(/^\//, "");
    return `${apiUrl}/${cleanPath}`;
  };

  useEffect(() => {
    setDeliveryDate(getLocalDateYYYYMMDD());
    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");

    try {
      const savedUserStr = localStorage.getItem("user");
      const localKdCus =
        localStorage.getItem("kd_cus") ||
        localStorage.getItem("kdCus") ||
        "";

      if (savedUserStr) {
        const savedUser = JSON.parse(savedUserStr);
        const roleRaw = String(
          savedUser?.role || savedUser?.Hak || savedUser?.level_user || ""
        )
          .trim()
          .toLowerCase();

        if (roleRaw === "karyawan") {
          router.replace("/opname");
          return;
        }

        const isStaffAdmin =
          roleRaw === "admin" ||
          roleRaw === "pengurus" ||
          roleRaw === "super admin" ||
          roleRaw === "superadmin" ||
          roleRaw === "kasir";

        setCustomerInfo({
          nama: savedUser?.name || savedUser?.nama || "CUSTOMER",
          alamat: savedUser?.alamat || "-",
          kota: savedUser?.kota || "-",
          telepon: savedUser?.telepon || savedUser?.hp || "-",
          kontak: savedUser?.kontak || "-",
          dept: savedUser?.dept || "UTM",
          user: savedUser?.username || savedUser?.nama || "MEMBER",
          kd_cus: String(
            savedUser?.kd_cus || localKdCus || savedUser?.username || ""
          ).trim(),
          jenis: isStaffAdmin ? "ADMIN" : "MEMBER",
        });
      }
    } catch (err) {
      console.error("Gagal parse user data:", err);
    }

    setAuthChecked(true);
    fetchAdminWA(apiUrl, token).then(setAdminWA);
  }, [apiUrl, router]);

  const totalItemCount = items.reduce((acc: number, item: any) => {
    const qty = item.quantity || item.qty || 1;
    return acc + qty;
  }, 0);

  const getItemRasa = (item: any): string => String(item.rasa ?? "");
  const getItemQty = (item: any): number =>
    Math.round(item.quantity || item.qty || 1);

  const rows: CartRow[] = items.map((item: any) => {
    const product = item.product || item;
    return {
      lineId: item.lineId,
      kd_br: String(product.kd_br || "-").trim(),
      nama: String(product.nama || product.name || product.nama_br || "").trim(),
      satuan: String(product.satuan || "DUS").trim(),
      harga: productPrice(product),
      qty: item.quantity || item.qty || 1,
      rasa: getItemRasa(item),
    };
  });

  // Hanya barang yang ikut dikirim; total layar, WA, dan laporan dari sini
  const validItems = items.filter((item: any) => {
    const product = item.product || item;
    const kdBr = String(product.kd_br || product.kd || product.id || "").trim();
    return kdBr !== "" && getItemQty(item) > 0;
  });
  const subtotal = sumLines(
    validItems.map((item: any) => ({
      harga: productPrice(item.product || item),
      qty: getItemQty(item),
    }))
  );

  const handleRemove = (lineId: string) => {
    const index = items.findIndex((item: any) => item.lineId === lineId);
    if (index < 0) return;
    const removed = items[index];
    removeFromCart(lineId);
    setUndoInfo({
      id: lineId,
      nama: rows[index].nama,
      undo: () => restoreItem(removed, index),
    });
  };

  const handleAddRasa = (lineId: string) => {
    const newLineId = addVariantLine(lineId);
    setTimeout(() => rasaInputRefs.current[newLineId]?.focus(), 60);
  };

  const handleOrder = async () => {
    setErrorMsg(null);
    setUndoInfo(null);

    if (!deliveryDate) {
      setErrorMsg("Pilih tanggal kirim terlebih dahulu.");
      return;
    }

    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    if (!token) {
      router.push("/login");
      return;
    }

    if (items.length === 0) {
      setErrorMsg("Keranjang masih kosong.");
      return;
    }

    const activeKdCus = String(customerInfo.kd_cus || "").trim();
    if (!activeKdCus) {
      setErrorMsg("Kode pelanggan (kd_cus) tidak ditemukan. Silakan login ulang.");
      return;
    }

    setSaveProgress(null);
    setLoading(true);
    // Terisi selama header PO sudah tersimpan tetapi rinciannya belum
    let headerTanpaRincian: string | number | null = null;

    try {
      if (validItems.length === 0) {
        throw new Error("Tidak ada barang valid di keranjang");
      }

      const now = new Date();
      const today = getLocalDateYYYYMMDD(now);
      const jamSekarang = now.toLocaleTimeString("id-ID", { hour12: false });
      const namaUserLogin = customerInfo.nama || customerInfo.user || "MEMBER";
      const jenisOrder = customerInfo.jenis || "MEMBER";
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
        nama_pelanggan: customerInfo.nama,
        NAMA_PELANGGAN: customerInfo.nama,
        status: "PROSES ORDER",
        STATUS: "PROSES ORDER",
        total: subtotal,
        TOTAL: subtotal,
        jumlah: subtotal,
        JUMLAH: subtotal,
        nilai: subtotal,
        NILAI: subtotal,
        rp_total: subtotal,
        RP_TOTAL: subtotal,
        nilai_po: subtotal,
        NILAI_PO: subtotal,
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

      const resHeader = await fetch(getEndpoint("po-note"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(headerPayload),
      });

      const resultHeader = await readJsonSafe(resHeader);
      if (!resHeader.ok || resultHeader?.success === false) {
        throw new Error(
          serverErrorMessage(resHeader, resultHeader, "Gagal membuat nomor PO")
        );
      }

      const createdKdTran = extractKdTran(resultHeader);
      if (!createdKdTran) {
        throw new Error(
          "Nomor transaksi (kd_tran) tidak ditemukan dari server."
        );
      }
      headerTanpaRincian = createdKdTran;

      const detailRows = validItems.map((item: any, idx: number) => {
          const product = item.product || item;
          const harga = productPrice(product);
          const qty = getItemQty(item);
          const kdBr = String(product.kd_br || product.kd || product.id || "").trim();
          const satuan = String(product.satuan || product.SAT || "DUS").trim();
          const namaBr = String(product.nama || product.name || product.nama_br || "").trim();
          const kd = String(product.kd || "").trim();
          const rasaVal = getItemRasa(item).trim();

          return {
            no_tran: parseInt(String(createdKdTran), 10),
            NO_URUT: idx + 1,
            KD_BR: kdBr,
            RASA: rasaVal || "-",
            QTY: qty,
            SAT: satuan,
            harga,
            subtotal: harga * qty,
            kd: kd,
            nama_br: namaBr,
          };
        });

      const bertahap = await savePODetails({
        apiUrl,
        token,
        rows: detailRows,
        names: detailRows.map((row: any) => row.nama_br),
        onProgress: (saved, total) => setSaveProgress({ saved, total }),
      });
      headerTanpaRincian = null;

      const totalCocok =
        !bertahap ||
        (await syncPoTotal({
          apiUrl,
          token,
          noTran: createdKdTran,
          kdCus: activeKdCus,
          total: subtotal,
        }));

      const waMessage = [
        "*INFO PESANAN BARU (PO)*",
        `No PO: *${createdKdTran}*`,
        `Pelanggan: ${customerInfo.nama} (${activeKdCus})`,
        `Tgl Kirim: ${formatDateDDMMYYYY(deliveryDate)}`,
        "",
        `Total Item: ${totalItemCount} item`,
        ...(catatan.trim() ? [`Catatan: ${catatan.trim()}`] : []),
        `*Total Akhir: Rp ${subtotal.toLocaleString("id-ID")}*`,
        "",
        "*Segera Proses*",
      ].join("\n");

      const targetWA =
        (await fetchAdminWA(apiUrl, token)) || adminWA || getLocalAdminWA();
      const waUrl = buildWhatsAppUrl(targetWA, waMessage);

      if (clearCart) clearCart();
      setSuccessInfo({
        kdTran: createdKdTran,
        total: subtotal,
        totalCocok,
        waUrl,
      });

      window.open(waUrl, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      console.error("Error order:", err);
      const reason =
        err.message || "Terjadi kesalahan koneksi saat menyimpan pesanan.";
      setErrorMsg(
        headerTanpaRincian
          ? await rollbackPO(apiUrl, token, headerTanpaRincian, reason)
          : reason
      );
    } finally {
      setLoading(false);
    }
  };

  if (!authChecked) {
    return (
      <Layout>
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          Memeriksa hak akses...
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <Head>
        <title>Keranjang Belanja - Naripo</title>
      </Head>
      {loading && <SavingOverlay progress={saveProgress} />}
      <UndoToast info={undoInfo} onClose={closeUndo} />

      <div className="w-full px-2.5 sm:px-5 lg:px-8 py-3 sm:py-5 text-xs space-y-3">
        <div className="flex items-center justify-between gap-2 bg-slate-900 text-white rounded-2xl px-3.5 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <FiShoppingBag className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h1 className="font-bold text-sm sm:text-base leading-tight">
                Keranjang Belanja
              </h1>
              <p className="text-[11px] text-slate-300 truncate">
                {items.length} barang di keranjang
              </p>
            </div>
          </div>
          <Link
            href="/order-kasir"
            className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-white px-3 py-2 rounded-xl text-[11px] font-semibold border border-slate-700 shrink-0"
          >
            <FiMaximize className="w-3.5 h-3.5" /> Order Kasir
          </Link>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-teal-100 text-teal-700">
              <FiUser className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500">
                Pelanggan • Kode {customerInfo.kd_cus || "-"}
              </p>
              <p className="font-bold text-slate-800 text-[13px] sm:text-sm truncate">
                {customerInfo.nama}
              </p>
            </div>
          </div>
          <Link
            href="/products"
            className="inline-flex items-center gap-1.5 text-blue-700 hover:bg-blue-50 px-3 py-2 rounded-xl font-bold border border-blue-200 text-xs active:scale-95 transition shrink-0"
          >
            <FiShoppingBag className="w-3.5 h-3.5" />
            Belanja Lagi
          </Link>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FiAlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-red-500 hover:text-red-700"
            >
              <FiX className="w-4 h-4" />
            </button>
          </div>
        )}

        {items.length === 0 && !successInfo ? (
          <div className="bg-white rounded-2xl p-8 sm:p-12 text-center border border-slate-200">
            <p className="text-slate-500 text-xs sm:text-sm mb-4">
              Keranjang belanja Anda masih kosong.
            </p>
            <Link
              href="/products"
              className="inline-flex items-center gap-1.5 bg-blue-600 text-white px-5 py-2.5 rounded-lg font-bold hover:bg-blue-700 transition text-xs sm:text-sm shadow-sm"
            >
              <FiArrowLeft /> Mulai Belanja di Daftar Produk
            </Link>
          </div>
        ) : (
          items.length > 0 && (
          <>
            <CartItemList
              rows={rows}
              onQtyChange={(lineId, qty) =>
                updateQuantity(lineId, Math.max(1, Math.min(9999, qty)))
              }
              onRasaChange={updateVariant}
              onAddRasa={handleAddRasa}
              onRemove={handleRemove}
              rasaRef={(lineId, el) => {
                rasaInputRefs.current[lineId] = el;
              }}
            />

            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="block font-bold text-slate-700">
                    Tgl Kirim
                  </span>
                  <input
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-slate-800 bg-white focus:outline-none focus:border-blue-500"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="block font-bold text-slate-700">Catatan</span>
                  <input
                    type="text"
                    maxLength={150}
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder="Catatan pesanan (opsional)..."
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-slate-800 bg-white focus:outline-none focus:border-blue-500"
                  />
                </label>
              </div>

              <div className="bg-slate-900 text-white rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span className="text-xs font-semibold text-slate-300">
                  {items.length} item ({totalItemCount} qty) • Grand Total
                </span>
                <span className="text-xl sm:text-2xl font-extrabold tabular-nums text-pink-400">
                  Rp {subtotal.toLocaleString("id-ID")}
                </span>
              </div>

              <button
                type="button"
                onClick={handleOrder}
                disabled={loading}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.99] transition"
              >
                <FiSave className="w-4 h-4" />
                {loading ? "Menyimpan..." : "SIMPAN PESANAN"}
              </button>
            </div>
          </>
          )
        )}

        {successInfo && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl p-5 space-y-4 text-center">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <FiCheckCircle className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-slate-800 text-base">
                  Pesanan Berhasil Disimpan
                </h3>
                <p className="text-xs text-slate-600">
                  No PO: <span className="font-mono font-bold text-blue-700">{successInfo.kdTran}</span>
                </p>
                <p className="text-sm font-extrabold text-slate-900 font-mono">
                  Rp {successInfo.total.toLocaleString("id-ID")}
                </p>
                {!successInfo.totalCocok && (
                  <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                    Semua barang sudah tersimpan, tetapi total di laporan belum
                    sama. Jangan pesan ulang; total akan dibetulkan saat admin membuka
                    menu PO Pelanggan.
                  </p>
                )}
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
                  onClick={() => router.push("/laporan/laporanpo")}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition"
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