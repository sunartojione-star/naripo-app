"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import Link from "next/link";
import {
  FiUser,
  FiLock,
  FiEye,
  FiEyeOff,
  FiArrowRight,
  FiShield,
} from "react-icons/fi";
import { claimCartForUser } from "@/utils/cartOwner";
import { detectBranchBrand, BranchBrand } from "@/components/Layout/Header";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [branchBrand, setBranchBrand] = useState<BranchBrand>(() =>
    detectBranchBrand()
  );
  const router = useRouter();

  useEffect(() => {
    if (typeof window !== "undefined") {
      setBranchBrand(detectBranchBrand(window.location.hostname));
    }
  }, []);

  // Helper ID perangkat unik agar 1 akun bisa aktif di banyak HP sekaligus
  const getOrCreateDeviceId = () => {
    if (typeof window === "undefined") return "web-device";
    let devId = localStorage.getItem("device_id");
    if (!devId) {
      devId =
        "device_" +
        Math.random().toString(36).substring(2, 9) +
        "_" +
        Date.now();
      localStorage.setItem("device_id", devId);
    }
    return devId;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const rawApiUrl =
      process.env.NEXT_PUBLIC_API_URL || "http://103.125.42.217:8081/api";
    const API_URL = rawApiUrl.replace(/\/$/, "");

    try {
      const deviceId = getOrCreateDeviceId();

      const res = await fetch(`${API_URL}/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          email: email.trim(),
          password: password,
          device_id: deviceId,
        }),
      });

      const data = await res.json();

      if (!res.ok || (data.success !== undefined && !data.success)) {
        throw new Error(
          data.message || "Login gagal, periksa kembali email dan password."
        );
      }

      const token = data.data?.token || data.token;
      const user = data.data?.user || data.user || data.data;

      if (!token) {
        throw new Error("Token autentikasi tidak ditemukan dari server.");
      }

      localStorage.setItem("token", token);

      if (user) {
        localStorage.setItem("user", JSON.stringify(user));
        claimCartForUser(user);
        const kdCus = user.kd_cus || user.kdCus || user.username || "";
        if (kdCus) {
          localStorage.setItem("kd_cus", String(kdCus).toUpperCase());
        } else {
          localStorage.removeItem("kd_cus");
        }
      }

      router.push("/");
    } catch (err: any) {
      setError(err.message || "Terjadi kesalahan pada server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Head>
        <title>
          {branchBrand.subtitle
            ? `Login - ${branchBrand.subtitle}`
            : "Login - Koperasi Niaga Abadi"}
        </title>
      </Head>

      <style>{`
        @keyframes gradientFlow {
          0% {
            background-position: 0% 50%;
          }
          50% {
            background-position: 100% 50%;
          }
          100% {
            background-position: 0% 50%;
          }
        }
        @keyframes floatOrbOne {
          0%, 100% {
            transform: translate(0px, 0px) scale(1);
          }
          50% {
            transform: translate(28px, 18px) scale(1.15);
          }
        }
        @keyframes floatOrbTwo {
          0%, 100% {
            transform: translate(0px, 0px) scale(1);
          }
          50% {
            transform: translate(-24px, -16px) scale(1.12);
          }
        }
        .animated-aurora-header {
          background: linear-gradient(
            135deg,
            #064e3b,
            #0f766e,
            #0284c7,
            #1d4ed8,
            #0d9488,
            #065f46
          );
          background-size: 300% 300%;
          animation: gradientFlow 10s ease infinite;
        }
        .animated-aurora-btn {
          background: linear-gradient(
            90deg,
            #065f46,
            #0d9488,
            #0284c7,
            #0d9488,
            #065f46
          );
          background-size: 250% 250%;
          animation: gradientFlow 7s ease infinite;
        }
        .orb-one {
          animation: floatOrbOne 8s ease-in-out infinite;
        }
        .orb-two {
          animation: floatOrbTwo 9s ease-in-out infinite;
        }
      `}</style>

      <div className="min-h-[100dvh] bg-white sm:bg-gradient-to-br sm:from-slate-100 sm:via-cyan-50/40 sm:to-slate-200 flex items-stretch sm:items-center justify-center sm:p-6">
        <div className="w-full min-h-[100dvh] sm:min-h-0 sm:max-w-md bg-white sm:rounded-[2rem] sm:shadow-2xl sm:border sm:border-slate-100 flex flex-col overflow-hidden">
          {/* Header Melengkung Atas dengan Animasi Warna */}
          <div className="relative animated-aurora-header text-white px-6 pt-10 pb-8 sm:pt-9 sm:pb-8 rounded-b-[3rem] text-center shadow-lg shrink-0 overflow-hidden">
            {/* Efek Cahaya Bergerak di Latar Header */}
            <div className="orb-one absolute -top-12 -left-10 w-44 h-44 rounded-full bg-emerald-300/25 blur-2xl pointer-events-none" />
            <div className="orb-two absolute -bottom-14 -right-10 w-48 h-48 rounded-full bg-cyan-300/25 blur-2xl pointer-events-none" />

            <div className="relative z-10">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-white/15 border border-white/30 backdrop-blur-md shadow-lg mb-3">
                <img
                  src={branchBrand.logo}
                  alt={`Logo ${branchBrand.subtitle || "Niaga"}`}
                  className="w-10 h-10 object-contain drop-shadow"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src =
                      "/Logo_Niaga192X192.png";
                  }}
                />
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight text-white drop-shadow-xs">
                Koperasi Niaga Abadi
              </h1>
              {branchBrand.subtitle && (
                <p className="text-xs font-bold text-cyan-200 tracking-widest uppercase mt-1">
                  {branchBrand.subtitle}
                </p>
              )}
              <p className="text-xs sm:text-sm text-white/90 mt-1.5">
                Masuk ke akun Anda untuk mulai bertransaksi
              </p>

              {/* Area Belum Terdaftar + Tombol Pill Daftar */}
              <div className="mt-5 flex flex-col items-center gap-2">
                <span className="text-[11px] font-medium text-white/80">
                  Belum Terdaftar?
                </span>
                <Link
                  href="/login/register"
                  className="inline-flex items-center justify-center px-8 py-2 rounded-full border border-white/80 bg-white/10 backdrop-blur-xs text-white hover:bg-white/20 font-bold text-xs sm:text-sm transition active:scale-95"
                >
                  Daftar Akun Baru
                </Link>
              </div>
            </div>
          </div>

          {/* Bagian Form Login */}
          <div className="flex-1 flex flex-col justify-between px-6 sm:px-8 pt-7 pb-6 bg-white">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-800 text-center mb-6">
                Login
              </h2>

              {/* Kotak Pesan Error */}
              {error && (
                <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs sm:text-sm text-red-600 flex items-center gap-2">
                  <span className="shrink-0 font-bold">⚠️</span>
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                {/* Input Email */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Email
                  </label>
                  <div className="relative">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      placeholder="Masukkan email..."
                      className="w-full pl-4 pr-11 py-3.5 bg-slate-100 border border-transparent rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-500/20 transition-all"
                    />
                    <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-500">
                      <FiUser className="w-4 h-4" />
                    </div>
                  </div>
                </div>

                {/* Input Password */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                      <FiLock className="w-4 h-4" />
                    </div>
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      placeholder="Masukkan kata sandi..."
                      className="w-full pl-10 pr-11 py-3.5 bg-slate-100 border border-transparent rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-500/20 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-500 hover:text-slate-700 transition"
                      tabIndex={-1}
                    >
                      {showPassword ? (
                        <FiEyeOff className="w-4 h-4" />
                      ) : (
                        <FiEye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Tombol Submit Pill Gradasi Bergerak */}
                <button
                  type="submit"
                  disabled={loading}
                  className="animated-aurora-btn w-full mt-3 py-3.5 px-5 rounded-full font-bold text-xs sm:text-sm text-white hover:brightness-110 active:scale-[0.99] transition shadow-lg shadow-teal-600/25 flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      <span>Memproses Masuk...</span>
                    </>
                  ) : (
                    <>
                      <span>Masuk ke Akun</span>
                      <FiArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* Footer Keamanan */}
            <div className="mt-8 pt-4 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <FiShield className="w-3.5 h-3.5 text-emerald-500" />
              <span>Jalur Akses Aman & Terenkripsi</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}