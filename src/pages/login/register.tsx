"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import Link from "next/link";
import {
  FiUser,
  FiMail,
  FiHash,
  FiLock,
  FiEye,
  FiEyeOff,
  FiArrowRight,
  FiShield,
} from "react-icons/fi";
import { claimCartForUser } from "@/utils/cartOwner";
import { detectBranchBrand, BranchBrand } from "@/components/Layout/Header";

export default function RegisterPage() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    kd_cus: "",
    password: "",
    password_confirmation: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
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

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === "kd_cus" ? value.toUpperCase() : value,
    }));
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setFieldErrors({});

    const rawApiUrl =
      process.env.NEXT_PUBLIC_API_URL || "http://103.125.42.217:8081/api";
    const API_URL = rawApiUrl.replace(/\/$/, "");

    try {
      const deviceId = getOrCreateDeviceId();

      const res = await fetch(`${API_URL}/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          name: formData.name.trim(),
          email: formData.email.trim(),
          kd_cus: formData.kd_cus.trim(),
          password: formData.password,
          password_confirmation: formData.password_confirmation,
          device_id: deviceId,
        }),
      });

      const data = await res.json();

      if (!res.ok || (data.success !== undefined && !data.success)) {
        if (data.errors) {
          setFieldErrors(data.errors);
        }
        throw new Error(
          data.message || "Registrasi gagal, periksa data yang Anda masukkan."
        );
      }

      const token = data.data?.token || data.token;
      const user = data.data?.user || data.user;

      if (!token) {
        throw new Error("Token autentikasi tidak ditemukan dari server.");
      }

      localStorage.setItem("token", token);
      if (user) {
        localStorage.setItem("user", JSON.stringify(user));
        claimCartForUser(user);
        const kdCus = user.kd_cus || formData.kd_cus.trim();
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
            ? `Daftar Akun - ${branchBrand.subtitle}`
            : "Daftar Akun - Naripo"}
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
          <div className="relative animated-aurora-header text-white px-6 pt-8 pb-7 rounded-b-[3rem] text-center shadow-lg shrink-0 overflow-hidden">
            <div className="orb-one absolute -top-12 -left-10 w-44 h-44 rounded-full bg-emerald-300/25 blur-2xl pointer-events-none" />
            <div className="orb-two absolute -bottom-14 -right-10 w-48 h-48 rounded-full bg-cyan-300/25 blur-2xl pointer-events-none" />

            <div className="relative z-10">
              <div className="inline-flex items-center justify-center w-13 h-13 rounded-2xl bg-white/15 border border-white/30 backdrop-blur-md shadow-lg mb-2.5">
                <img
                  src={branchBrand.logo}
                  alt={`Logo ${branchBrand.subtitle || "Niaga"}`}
                  className="w-9 h-9 object-contain drop-shadow"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src =
                      "/Logo_Niaga192X192.png";
                  }}
                />
              </div>

              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white drop-shadow-xs">
                Koperasi Niaga Abadi
              </h1>
              {branchBrand.subtitle && (
                <p className="text-xs font-bold text-cyan-200 tracking-widest uppercase mt-0.5">
                  {branchBrand.subtitle}
                </p>
              )}

              {/* Area Sudah Punya Akun + Tombol Pill Masuk */}
              <div className="mt-4 flex flex-col items-center gap-1.5">
                <span className="text-[11px] font-medium text-white/80">
                  Sudah memiliki akun?
                </span>
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center px-8 py-1.5 rounded-full border border-white/80 bg-white/10 backdrop-blur-xs text-white hover:bg-white/20 font-bold text-xs sm:text-sm transition active:scale-95"
                >
                  Masuk di sini
                </Link>
              </div>
            </div>
          </div>

          {/* Bagian Form Daftar Akun */}
          <div className="flex-1 flex flex-col justify-between px-6 sm:px-8 pt-6 pb-6 bg-white">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-800 text-center mb-5">
                Daftar Akun Baru
              </h2>

              {error && (
                <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs sm:text-sm text-red-600 flex items-center gap-2">
                  <span className="shrink-0 font-bold">⚠️</span>
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleRegister} className="space-y-3.5">
                {/* Nama Lengkap */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nama Lengkap
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      name="name"
                      value={formData.name}
                      onChange={handleChange}
                      required
                      className="w-full pl-4 pr-11 py-3 bg-slate-100 border border-transparent rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-500/20 transition-all"
                      placeholder="Nama Lengkap"
                    />
                    <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-500">
                      <FiUser className="w-4 h-4" />
                    </div>
                  </div>
                  {fieldErrors.name && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.name[0]}
                    </p>
                  )}
                </div>

                {/* Email */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Email
                  </label>
                  <div className="relative">
                    <input
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleChange}
                      required
                      className="w-full pl-4 pr-11 py-3 bg-slate-100 border border-transparent rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-500/20 transition-all"
                      placeholder="contoh@email.com"
                    />
                    <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-500">
                      <FiMail className="w-4 h-4" />
                    </div>
                  </div>
                  {fieldErrors.email && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.email[0]}
                    </p>
                  )}
                </div>

                {/* Kode Customer (kd_cus) */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Kode Customer (KD CUS)
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      name="kd_cus"
                      value={formData.kd_cus}
                      onChange={handleChange}
                      required
                      className="w-full pl-4 pr-11 py-3 uppercase bg-slate-100 border border-transparent rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-500/20 transition-all"
                      placeholder="Masukkan Kode Customer"
                    />
                    <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-500">
                      <FiHash className="w-4 h-4" />
                    </div>
                  </div>
                  {fieldErrors.kd_cus && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.kd_cus[0]}
                    </p>
                  )}
                </div>

                {/* Password */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                      <FiLock className="w-4 h-4" />
                    </div>
                    <input
                      type={showPassword ? "text" : "password"}
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      required
                      minLength={6}
                      className="w-full pl-10 pr-11 py-3 bg-slate-100 border border-transparent rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-500/20 transition-all"
                      placeholder="Minimal 6 karakter"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      tabIndex={-1}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-500 hover:text-slate-700 transition"
                    >
                      {showPassword ? (
                        <FiEyeOff className="w-4 h-4" />
                      ) : (
                        <FiEye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.password[0]}
                    </p>
                  )}
                </div>

                {/* Konfirmasi Password */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Konfirmasi Password
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                      <FiLock className="w-4 h-4" />
                    </div>
                    <input
                      type={showPassword ? "text" : "password"}
                      name="password_confirmation"
                      value={formData.password_confirmation}
                      onChange={handleChange}
                      required
                      className="w-full pl-10 pr-4 py-3 bg-slate-100 border border-transparent rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-500/20 transition-all"
                      placeholder="Ulangi password"
                    />
                  </div>
                </div>

                {/* Tombol Submit Pill Gradasi Bergerak */}
                <button
                  type="submit"
                  disabled={loading}
                  className="animated-aurora-btn w-full mt-2 py-3.5 px-5 rounded-full font-bold text-xs sm:text-sm text-white hover:brightness-110 active:scale-[0.99] transition shadow-lg shadow-teal-600/25 flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      <span>Memproses...</span>
                    </>
                  ) : (
                    <>
                      <span>Daftar Sekarang</span>
                      <FiArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* Footer Keamanan */}
            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <FiShield className="w-3.5 h-3.5 text-emerald-500" />
              <span>Jalur Akses Aman & Terenkripsi</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}