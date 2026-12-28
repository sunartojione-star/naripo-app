"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/router";
import { useCartStore } from "@/store/cartStore";
import { Barang } from "@/components/ProductCard";
import { flyToCartAnimation } from "@/utils/flyToCart";
import {
  FiArrowLeft,
  FiShoppingCart,
  FiCheck,
  FiPackage,
  FiTag,
  FiLayers,
  FiRefreshCw,
  FiAlertTriangle,
  FiX,
  FiMinus,
  FiPlus,
} from "react-icons/fi";

interface ProductDetailModalProps {
  product: Barang | null;
  onClose: () => void;
  onSelectProduct: (product: Barang) => void;
}

export default function ProductDetailModal({
  product,
  onClose,
  onSelectProduct,
}: ProductDetailModalProps) {
  const router = useRouter();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const qtyFieldRef = useRef<HTMLInputElement>(null);
  const modalImgRef = useRef<HTMLDivElement>(null);
  const headerCartBtnRef = useRef<HTMLButtonElement>(null);

  const [qtyInput, setQtyInput] = useState<string>("1");
  const [rasaInput, setRasaInput] = useState<string>("");
  const [isAdded, setIsAdded] = useState<boolean>(false);
  const [showQtyModal, setShowQtyModal] = useState<boolean>(false);
  const [showDuplicatePopup, setShowDuplicatePopup] = useState<boolean>(false);
  const [recommendations, setRecommendations] = useState<Barang[]>([]);
  const [loadingRecs, setLoadingRecs] = useState<boolean>(false);

  const addToCart = useCartStore(
    (state: any) => state.addToCart || state.addItem || state.add
  );
  const cartItems = useCartStore(
    (state: any) => state.items || state.cart || state.cartItems || []
  );
  const totalCartCount = Array.isArray(cartItems) ? cartItems.length : 0;

  const rawApiUrl = process.env.NEXT_PUBLIC_API_URL || "/api";
  const apiUrl = rawApiUrl.replace(/\/$/, "");

  const getImageUrl = (gambar: string | null) => {
    if (!gambar) return null;
    if (gambar.includes("/uploads/")) {
      return `/uploads/${gambar.split("/uploads/").pop()}`;
    }
    if (gambar.includes("/images/")) {
      return `/images/${gambar.split("/images/").pop()}`;
    }
    if (gambar.startsWith("http://") || gambar.startsWith("https://")) {
      return gambar;
    }
    return `/uploads/${gambar.replace(/^\/+/, "")}`;
  };

  // Reset qty, prefill varian jika sudah ada di keranjang, & scroll ke atas saat produk berubah
  useEffect(() => {
    if (!product) return;
    setQtyInput("1");
    const found = Array.isArray(cartItems)
      ? cartItems.find((item: any) => {
          const p = item?.product || item;
          return (
            String(p?.kd_br || item?.kd_br || "").trim() ===
            String(product.kd_br || "").trim()
          );
        })
      : null;
    const existingRasaRaw =
      found?.rasa ||
      (found?.variant && found.variant !== "-" ? found.variant : "") ||
      "";
    setRasaInput(String(existingRasaRaw));
    setIsAdded(false);
    setShowQtyModal(false);
    setShowDuplicatePopup(false);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [product]);

  // Ambil rekomendasi Produk Baru (ket = BARU)
  useEffect(() => {
    if (!product) return;

    const fetchRecommendations = async () => {
      setLoadingRecs(true);
      const token = localStorage.getItem("token");
      try {
        const endpoint = `${apiUrl}/barangs?ket=BARU&page=1&limit=10`;

        const res = await fetch(endpoint, {
          headers: {
            Accept: "application/json",
            Authorization: token ? `Bearer ${token}` : "",
          },
        });

        if (res.ok) {
          const json = await res.json();
          const list: Barang[] = Array.isArray(json)
            ? json
            : Array.isArray(json.data)
            ? json.data
            : [];
          setRecommendations(
            list.filter((item) => item.kd_br !== product.kd_br).slice(0, 8)
          );
        } else {
          setRecommendations([]);
        }
      } catch (err) {
        console.error("Gagal memuat rekomendasi produk baru:", err);
        setRecommendations([]);
      } finally {
        setLoadingRecs(false);
      }
    };

    fetchRecommendations();
  }, [product, apiUrl]);

  // Kunci scroll halaman utama saat modal terbuka
  useEffect(() => {
    if (!product) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [product]);

  if (!product) return null;

  const parsedQty = Math.max(1, parseInt(qtyInput, 10) || 1);
  const hargaNum = Number(product.h_anggota) || 0;
  const imgSrc = getImageUrl(product.gambar);

  const existingCartItem = Array.isArray(cartItems)
    ? cartItems.find((item: any) => {
        const p = item?.product || item;
        return (
          String(p?.kd_br || item?.kd_br || "").trim() ===
          String(product.kd_br || "").trim()
        );
      })
    : null;

  // Jumlah semua varian barang ini di keranjang
  const existingCartQty = Array.isArray(cartItems)
    ? cartItems.reduce((sum: number, item: any) => {
        const p = item?.product || item;
        return String(p?.kd_br || "").trim() ===
          String(product.kd_br || "").trim()
          ? sum + (item.quantity || item.qty || 1)
          : sum;
      }, 0)
    : 0;

  const handleOpenQtyModal = () => {
    setQtyInput("1");
    const existingRasaRaw =
      existingCartItem?.rasa ||
      (existingCartItem?.variant && existingCartItem.variant !== "-"
        ? existingCartItem.variant
        : "");
    setRasaInput(String(existingRasaRaw || ""));

    if (existingCartItem) {
      setShowDuplicatePopup(true);
      return;
    }
    setShowQtyModal(true);
  };

  const handleConfirmAddToCart = (
    e: React.FormEvent | React.MouseEvent,
    goToCart: boolean = false
  ) => {
    e.preventDefault();
    e.stopPropagation();

    if (!goToCart) {
      flyToCartAnimation(modalImgRef.current, imgSrc, headerCartBtnRef.current);
    }

    if (typeof addToCart === "function") {
      addToCart(
        {
          ...product,
          kd_br: product.kd_br,
          nama: product.nama,
          harga: hargaNum,
          h_anggota: product.h_anggota,
          satuan: product.satuan,
          gambar: product.gambar,
        },
        parsedQty,
        rasaInput.trim()
      );
      setIsAdded(true);
      setTimeout(() => setIsAdded(false), 1500);
    }

    setShowQtyModal(false);
    if (goToCart) {
      onClose();
      router.push("/cart");
    }
  };

  const handleBuyNow = () => {
    if (!existingCartItem && typeof addToCart === "function") {
      addToCart(
        {
          ...product,
          kd_br: product.kd_br,
          nama: product.nama,
          harga: hargaNum,
          h_anggota: product.h_anggota,
          satuan: product.satuan,
          gambar: product.gambar,
        },
        parsedQty,
        rasaInput.trim()
      );
    }
    onClose();
    router.push("/cart");
  };

  const getKetBadgeStyle = (ket: string) => {
    switch ((ket || "").toUpperCase()) {
      case "BARU":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "NAIK":
        return "bg-rose-50 text-rose-700 border-rose-200";
      case "TURUN":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      default:
        return "bg-slate-100 text-slate-600 border-slate-200";
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      <div
        className="relative bg-white w-full sm:max-w-lg h-[92dvh] sm:h-[85vh] rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER MODAL + ICON KERANJANG DENGAN BADGE ANGKA */}
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-gray-100 bg-white shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail produk"
            className="p-2 text-gray-700 hover:bg-gray-100 rounded-full transition"
          >
            <FiArrowLeft className="w-5 h-5" />
          </button>

          <h2 className="text-sm sm:text-base font-bold text-gray-900">
            Detail Produk
          </h2>

          <button
            ref={headerCartBtnRef}
            type="button"
            onClick={() => {
              onClose();
              router.push("/cart");
            }}
            aria-label="Lihat Keranjang"
            className="relative p-2 text-gray-700 hover:bg-gray-100 rounded-full transition"
          >
            <FiShoppingCart className="w-5 h-5" />
            {totalCartCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-blue-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center shadow-xs">
                {totalCartCount > 99 ? "99+" : totalCartCount}
              </span>
            )}
          </button>
        </div>

        {/* KONTEN SCROLLABLE */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto bg-gray-50"
        >
          {/* Gambar Produk Besar */}
          <div className="bg-white p-4 flex items-center justify-center border-b border-gray-100">
            <div className="w-full max-w-[280px] aspect-square rounded-xl bg-gray-50 flex items-center justify-center overflow-hidden border border-gray-100">
              {imgSrc ? (
                <img
                  src={imgSrc}
                  alt={product.nama}
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
              ) : (
                <div className="flex flex-col items-center text-gray-300">
                  <FiPackage className="w-12 h-12 mb-1" />
                  <span className="text-xs">Belum ada foto</span>
                </div>
              )}
            </div>
          </div>

          {/* Info Utama Produk */}
          <div className="bg-white p-4 space-y-2.5 border-b border-gray-100">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-xl sm:text-2xl font-extrabold text-blue-600">
                Rp {hargaNum.toLocaleString("id-ID")}
              </p>
              {product.ket && (
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getKetBadgeStyle(
                    product.ket
                  )}`}
                >
                  {product.ket}
                </span>
              )}
            </div>

            <h3 className="text-sm sm:text-base font-bold text-gray-900 leading-snug">
              {product.nama}
            </h3>

            {/* Metadata Badge */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-gray-100 text-gray-700 px-2.5 py-1 rounded-lg">
                <FiLayers className="w-3 h-3 text-gray-500" />
                KD: {product.kd || "-"}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-blue-50 text-blue-700 px-2.5 py-1 rounded-lg">
                <FiTag className="w-3 h-3" />
                {product.satuan || "-"}
              </span>
              {product.barcode && (
                <span className="inline-flex items-center gap-1 text-[11px] font-mono bg-slate-100 text-slate-600 px-2.5 py-1 rounded-lg">
                  {product.barcode}
                </span>
              )}
            </div>
          </div>

          {/* Rekomendasi Produk Baru */}
          <div className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs sm:text-sm font-bold text-gray-800">
                Rekomendasi Produk Lainnya
              </h4>
              <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                Produk Baru
              </span>
            </div>

            {loadingRecs ? (
              <div className="flex justify-center py-6">
                <FiRefreshCw className="w-5 h-5 text-blue-600 animate-spin" />
              </div>
            ) : recommendations.length === 0 ? (
              <p className="text-xs text-gray-400 text-center py-4">
                Belum ada produk baru saat ini.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {recommendations.map((rec) => {
                  const recImg = getImageUrl(rec.gambar);
                  return (
                    <button
                      key={rec.kd_br}
                      type="button"
                      onClick={() => onSelectProduct(rec)}
                      className="bg-white border border-gray-200/80 rounded-xl p-2 text-left hover:border-blue-400 transition active:scale-[0.98] flex flex-col relative"
                    >
                      <span className="absolute top-2 left-2 z-10 text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200">
                        BARU
                      </span>
                      <div className="w-full aspect-square bg-gray-50 rounded-lg overflow-hidden mb-2 flex items-center justify-center">
                        {recImg ? (
                          <img
                            src={recImg}
                            alt={rec.nama}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-contain"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = "none";
                            }}
                          />
                        ) : (
                          <FiPackage className="w-6 h-6 text-gray-300" />
                        )}
                      </div>
                      <p className="text-[11px] font-semibold text-gray-800 line-clamp-2 leading-tight mb-1 flex-1">
                        {rec.nama}
                      </p>
                      <p className="text-xs font-extrabold text-blue-600">
                        Rp {(Number(rec.h_anggota) || 0).toLocaleString("id-ID")}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* BAR AKSI STICKY DI BAWAH */}
        <div className="bg-white border-t border-gray-200 px-3 py-2.5 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleBuyNow}
            className="flex-1 py-2.5 rounded-xl border border-blue-600 text-blue-600 font-bold text-xs sm:text-sm hover:bg-blue-50 transition active:scale-[0.98]"
          >
            Beli Langsung
          </button>

          <button
            type="button"
            onClick={handleOpenQtyModal}
            className={`flex-1 py-2.5 rounded-xl font-bold text-xs sm:text-sm text-white flex items-center justify-center gap-1.5 transition active:scale-[0.98] ${
              isAdded
                ? "bg-emerald-600 hover:bg-emerald-700"
                : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            {isAdded ? (
              <>
                <FiCheck className="w-4 h-4" />
                <span>Ditambahkan</span>
              </>
            ) : (
              <>
                <FiShoppingCart className="w-4 h-4" />
                <span>+ Keranjang</span>
              </>
            )}
          </button>
        </div>

        {/* POPUP BOTTOM-SHEET ATUR JUMLAH & VARIAN/RASA SAMA SEPERTI PRODUCTCARD */}
        {showQtyModal && (
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center z-[60] p-0 sm:p-4"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setShowQtyModal(false);
            }}
          >
            <form
              onSubmit={(e) => handleConfirmAddToCart(e, false)}
              onClick={(e) => e.stopPropagation()}
              className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-150"
            >
              {/* Handle bar atas */}
              <div className="pt-2.5 pb-1 flex justify-center sm:hidden">
                <div className="w-10 h-1 rounded-full bg-slate-300" />
              </div>

              <div className="px-4 pt-2 pb-4 sm:p-5 space-y-4 overflow-y-auto">
                {/* Info Produk + Thumbnail Gambar */}
                <div className="flex items-start gap-3">
                  <div
                    ref={modalImgRef}
                    className="w-20 h-20 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center"
                  >
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={product.nama}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <FiShoppingCart className="w-6 h-6 text-slate-400" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 pr-1">
                    <h4 className="font-bold text-slate-800 text-xs sm:text-sm leading-snug line-clamp-2">
                      {product.nama}
                    </h4>
                    <p className="text-base sm:text-lg font-extrabold text-orange-600 font-mono mt-1">
                      Rp {hargaNum.toLocaleString("id-ID")}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                        Satuan: {product.satuan || "DUS"}
                      </span>
                      {product.kd && (
                        <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                          KD: {product.kd}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowQtyModal(false)}
                    className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 shrink-0 transition"
                    title="Tutup"
                  >
                    <FiX className="w-5 h-5" />
                  </button>
                </div>

                <div className="border-t border-slate-100 pt-3.5 space-y-3">
                  {/* Input Varian / Rasa (Opsional) */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-800">
                      Varian / Rasa{" "}
                      <span className="text-slate-400 font-normal">
                        (Opsional)
                      </span>
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      enterKeyHint="done"
                      value={rasaInput}
                      onChange={(e) => setRasaInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          e.currentTarget.blur();
                        }
                      }}
                      placeholder="Ketik varian / rasa jika ada (cth: Coklat, Keju)..."
                      className="w-full px-3 py-2 text-xs sm:text-sm text-slate-800 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-orange-500 focus:outline-none"
                    />
                  </div>

                  {/* Baris Atur Jumlah */}
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-bold text-slate-800 text-xs sm:text-sm">
                      Atur Jumlah
                    </span>

                    <div className="inline-flex items-center border border-slate-300 rounded-xl overflow-hidden bg-white shadow-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setQtyInput((prev) =>
                            String(Math.max(1, (parseInt(prev, 10) || 1) - 1))
                          )
                        }
                        className="w-10 h-10 bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center active:scale-95 transition"
                        aria-label="Kurangi jumlah"
                      >
                        <FiMinus className="w-4 h-4" />
                      </button>

                      <input
                        ref={qtyFieldRef}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        enterKeyHint="done"
                        maxLength={4}
                        value={qtyInput}
                        onFocus={(e) => e.target.select()}
                        onBlur={() => {
                          const n = parseInt(qtyInput, 10);
                          setQtyInput(String(!n || n < 1 ? 1 : n));
                        }}
                        onChange={(e) => {
                          const cleaned = e.target.value.replace(/\D/g, "");
                          setQtyInput(cleaned);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            qtyFieldRef.current?.blur();
                          }
                        }}
                        className="w-16 h-10 text-center text-sm sm:text-base font-extrabold font-mono text-slate-900 bg-white focus:bg-orange-50/40 focus:outline-none border-x border-slate-200"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setQtyInput((prev) =>
                            String((parseInt(prev, 10) || 0) + 1)
                          )
                        }
                        className="w-10 h-10 bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center active:scale-95 transition"
                        aria-label="Tambah jumlah"
                      >
                        <FiPlus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Subtotal */}
                  <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <span className="text-slate-600 font-semibold">
                      Subtotal ({parsedQty} {product.satuan || "DUS"}):
                    </span>
                    <span className="font-extrabold text-blue-700 font-mono text-sm">
                      Rp {(hargaNum * parsedQty).toLocaleString("id-ID")}
                    </span>
                  </div>
                </div>

                {/* Tombol Aksi */}
                <div className="flex items-center gap-2.5 pt-1 pb-2 sm:pb-0">
                  <button
                    type="button"
                    onClick={(e) => handleConfirmAddToCart(e, true)}
                    className="flex-1 py-3 px-4 rounded-xl border-2 border-orange-500 text-orange-600 hover:bg-orange-50 font-bold text-xs sm:text-sm active:scale-95 transition"
                  >
                    Beli Sekarang
                  </button>
                  <button
                    type="submit"
                    className="py-3 px-5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition shrink-0"
                  >
                    <FiPlus className="w-4 h-4" />
                    <FiShoppingCart className="w-4 h-4" />
                    <span>Keranjang</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {/* POPUP PERINGATAN: BARANG WES NANG KERANJANG */}
        {showDuplicatePopup && (
          <div
            className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setShowDuplicatePopup(false)}
          >
            <div
              className="bg-white w-full max-w-xs sm:max-w-sm rounded-3xl overflow-hidden shadow-2xl border border-amber-200 animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header Gradasi Kuning-Oranye */}
              <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 px-4 py-4 text-center relative">
                <button
                  type="button"
                  onClick={() => setShowDuplicatePopup(false)}
                  className="absolute top-3 right-3 text-white/80 hover:text-white p-1 rounded-full hover:bg-white/15 transition"
                >
                  <FiX className="w-4 h-4" />
                </button>
                <div className="w-14 h-14 mx-auto rounded-2xl bg-white/20 border border-white/30 flex items-center justify-center shadow-lg mb-2">
                  <FiAlertTriangle className="w-8 h-8 text-white animate-bounce" />
                </div>
                <h3 className="text-base sm:text-lg font-extrabold text-white tracking-wide">
                  Barang Wes Nang Keranjang!
                </h3>
              </div>

              {/* Isi Info Barang */}
              <div className="p-4 text-center space-y-3">
                <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-3">
                  <p className="text-xs font-bold text-gray-800 line-clamp-2 leading-snug">
                    {product.nama}
                  </p>
                  <div className="mt-1.5 inline-flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-full border border-amber-200 text-[11px] font-semibold text-amber-700">
                    <FiShoppingCart className="w-3.5 h-3.5" />
                    <span>
                      Sudah ada di keranjang (Qty: {existingCartQty})
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-gray-500 leading-relaxed">
                  Barang ini sudah masuk keranjang Anda. Mau lihat keranjang atau tetap tambah jumlahnya?
                </p>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDuplicatePopup(false);
                      setShowQtyModal(true);
                    }}
                    className="py-2.5 px-3 rounded-xl border border-gray-300 text-gray-700 font-bold text-xs hover:bg-gray-50 active:scale-95 transition"
                  >
                    Tetap Tambah
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDuplicatePopup(false);
                      onClose();
                      router.push("/cart");
                    }}
                    className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-xs shadow-md active:scale-95 transition flex items-center justify-center gap-1.5"
                  >
                    <FiShoppingCart className="w-3.5 h-3.5" />
                    Lihat Keranjang
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowDuplicatePopup(false)}
                  className="w-full py-2 text-[11px] font-semibold text-gray-400 hover:text-gray-600 transition"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}