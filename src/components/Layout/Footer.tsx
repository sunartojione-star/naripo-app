"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import {
  FiFacebook,
  FiTwitter,
  FiInstagram,
  FiLinkedin,
  FiChevronLeft,
  FiCircle,
  FiPower,
  FiX,
} from "react-icons/fi";

export default function Footer() {
  const router = useRouter();
  const [isKaryawan, setIsKaryawan] = useState(false);
  const [exitToast, setExitToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      const storedUser = localStorage.getItem("user");
      if (storedUser) {
        const userObj = JSON.parse(storedUser);
        const role = String(
          userObj.role || userObj.Hak || userObj.level_user || ""
        )
          .trim()
          .toLowerCase();
        setIsKaryawan(role === "karyawan");
      }
    } catch {
      setIsKaryawan(false);
    }
  }, []);

  const showExitInfo = (msg: string) => {
    setExitToast(msg);
    setTimeout(() => {
      setExitToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  // Fungsi Tombol Kiri: Tutup Aplikasi
  const handleCloseApp = () => {
    try {
      window.close();
    } catch {}
    showExitInfo(
      "Browser menahan tutup otomatis. Tekan tombol Back HP atau pilih Keluar."
    );
  };

  // Fungsi Tombol Tengah: Home
  const handleGoHome = () => {
    setExitToast(null);
    if (router.pathname === "/") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      router.push("/");
    }
  };

  // Fungsi Tombol Kanan: Kembali ke halaman sebelumnya (atau tutup jika sudah di /)
  const handleGoBack = () => {
    setExitToast(null);
    if (router.pathname === "/") {
      handleCloseApp();
      return;
    }
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  };

  const handleLogout = () => {
    try {
      const token =
        localStorage.getItem("token") || localStorage.getItem("auth_token");
      if (token) {
        const apiUrl = (process.env.NEXT_PUBLIC_API_URL || "/api").replace(
          /\/$/,
          ""
        );
        // Akhiri sesi di server tanpa menahan pengguna jika sedang offline
        fetch(`${apiUrl}/logout`, {
          method: "POST",
          keepalive: true,
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        }).catch(() => {});
      }
      localStorage.removeItem("kd_cus");
      localStorage.removeItem("token");
      localStorage.removeItem("auth_token");
      localStorage.removeItem("user");
    } catch {}
    setExitToast(null);
    router.push("/login");
  };

  const androidBottomBar = (
    <>
      {exitToast && (
        <div className="md:hidden fixed bottom-12 left-3 right-3 z-50 bg-slate-900/95 text-white text-[11px] rounded-xl px-3 py-2.5 shadow-xl border border-slate-700 flex items-center justify-between gap-2">
          <span className="leading-snug">{exitToast}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleLogout}
              className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-[10px]"
            >
              Keluar
            </button>
            <button
              type="button"
              onClick={() => setExitToast(null)}
              className="p-1 text-slate-400 hover:text-white"
              aria-label="Tutup pesan"
            >
              <FiX className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Bar 3 Tombol Ala Android di Paling Bawah (Khusus Mobile) */}
      <nav
        aria-label="Navigasi Cepat"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 text-slate-300 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-3 h-11 items-center">
          {/* Kiri: Tutup Aplikasi */}
          <button
            type="button"
            onClick={handleCloseApp}
            title="Tutup Aplikasi"
            aria-label="Tutup Aplikasi"
            className="h-full flex items-center justify-center gap-1.5 hover:bg-slate-800/70 active:scale-95 transition text-xs"
          >
            <FiPower className="w-4 h-4 text-rose-400" />
            <span className="text-[10px] font-medium">Tutup</span>
          </button>

          {/* Tengah: Home */}
          <button
            type="button"
            onClick={handleGoHome}
            title="Halaman Utama"
            aria-label="Home"
            className="h-full flex items-center justify-center gap-1.5 hover:bg-slate-800/70 active:scale-95 transition text-xs"
          >
            <FiCircle className="w-4 h-4 text-blue-400" />
            <span className="text-[10px] font-medium">Home</span>
          </button>

          {/* Kanan: Kembali */}
          <button
            type="button"
            onClick={handleGoBack}
            title="Kembali"
            aria-label="Kembali"
            className="h-full flex items-center justify-center gap-1.5 hover:bg-slate-800/70 active:scale-95 transition text-xs"
          >
            <FiChevronLeft className="w-5 h-5 text-emerald-400" />
            <span className="text-[10px] font-medium">Kembali</span>
          </button>
        </div>
      </nav>
    </>
  );

  if (isKaryawan) {
    return (
      <>
        <footer className="bg-gray-900 text-white mt-16 pb-12 md:pb-0">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-gray-400">
            <span>
              &copy; {new Date().getFullYear()} NARIPO. Semua hak dilindungi.
            </span>
            <div className="flex items-center gap-4">
              <Link
                href="/opname"
                className="text-blue-400 hover:text-white font-semibold"
              >
                Menu Stok Opname
              </Link>
              <Link
                href="/order-kasir"
                className="text-cyan-400 hover:text-white font-semibold"
              >
                Order Kasir (PO)
              </Link>
            </div>
          </div>
        </footer>
        {androidBottomBar}
      </>
    );
  }

  return (
    <>
      <footer className="bg-gray-900 text-white mt-16 pb-12 md:pb-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
            {/* About */}
            <div>
              <h3 className="text-lg font-bold mb-4">NARIPO</h3>
              <p className="text-gray-400 text-sm">
                Platform e-commerce terpercaya dengan produk berkualitas dan layanan terbaik.
              </p>
            </div>

            {/* Quick Links */}
            <div>
              <h4 className="text-lg font-bold mb-4">Menu</h4>
              <ul className="space-y-2 text-sm text-gray-400">
                <li>
                  <Link href="/" className="hover:text-white">
                    Home
                  </Link>
                </li>
                <li>
                  <Link href="/products" className="hover:text-white">
                    Produk
                  </Link>
                </li>
                <li>
                  <Link href="/categories" className="hover:text-white">
                    Kategori
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="hover:text-white">
                    Hubungi Kami
                  </Link>
                </li>
              </ul>
            </div>

            {/* Support */}
            <div>
              <h4 className="text-lg font-bold mb-4">Dukungan</h4>
              <ul className="space-y-2 text-sm text-gray-400">
                <li>
                  <Link href="/faq" className="hover:text-white">
                    FAQ
                  </Link>
                </li>
                <li>
                  <Link href="/shipping" className="hover:text-white">
                    Pengiriman
                  </Link>
                </li>
                <li>
                  <Link href="/returns" className="hover:text-white">
                    Pengembalian
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="hover:text-white">
                    Privasi
                  </Link>
                </li>
              </ul>
            </div>

            {/* Contact */}
            <div>
              <h4 className="text-lg font-bold mb-4">Kontak</h4>
              <ul className="space-y-2 text-sm text-gray-400">
                <li>Email: info@naripo.com</li>
                <li>Phone: +62 123 456 7890</li>
                <li className="flex gap-4 mt-4">
                  <a href="#" className="hover:text-white">
                    <FiFacebook size={20} />
                  </a>
                  <a href="#" className="hover:text-white">
                    <FiTwitter size={20} />
                  </a>
                  <a href="#" className="hover:text-white">
                    <FiInstagram size={20} />
                  </a>
                  <a href="#" className="hover:text-white">
                    <FiLinkedin size={20} />
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="border-t border-gray-800 pt-8">
            <p className="text-center text-gray-400 text-sm">
              &copy; {new Date().getFullYear()} NARIPO. Semua hak dilindungi.
            </p>
          </div>
        </div>
      </footer>
      {androidBottomBar}
    </>
  );
}