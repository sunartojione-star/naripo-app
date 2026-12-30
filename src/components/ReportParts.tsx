import { ReactNode, useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import {
  FiAlertCircle,
  FiArrowLeft,
  FiCalendar,
  FiChevronLeft,
  FiChevronRight,
  FiRefreshCw,
  FiSearch,
  FiX,
} from "react-icons/fi";
import {
  DateRange,
  formatDMY,
  PRESET_LABEL,
  presetRange,
  RangePreset,
} from "@/utils/reportFormat";

/** Kembali ke halaman sebelumnya; ke Beranda bila halaman dibuka langsung. */
export function useGoBack(fallback = "/") {
  const router = useRouter();
  return () =>
    window.history.length > 1 ? router.back() : router.replace(fallback);
}

export function AccessCheck() {
  return (
    <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
      Memeriksa hak akses...
    </div>
  );
}

export function ReportHeader({
  icon,
  title,
  subtitle,
  green = false,
  busy,
  onReload,
  onBack,
}: {
  icon: ReactNode;
  title: ReactNode;
  subtitle: ReactNode;
  green?: boolean;
  busy?: boolean;
  onReload?: () => void;
  onBack?: () => void;
}) {
  const goBack = useGoBack();
  const pill =
    "inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-white/15 px-3 text-[11px] font-semibold text-white transition hover:bg-white/25 disabled:opacity-60";
  return (
    <div
      className={`flex items-center justify-between gap-2 bg-gradient-to-r px-3.5 py-3.5 text-white sm:p-5 ${
        green
          ? "from-emerald-600 via-emerald-700 to-teal-800"
          : "from-blue-600 via-blue-700 to-indigo-800"
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/15 sm:flex">
          {icon}
        </div>
        <div className="min-w-0">
          <h1 className="break-words text-sm font-extrabold leading-tight sm:text-lg">
            {title}
          </h1>
          <p className="text-[11px] leading-snug text-white/80">{subtitle}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {onReload && (
          <button
            type="button"
            onClick={onReload}
            disabled={busy}
            className={pill}
            title="Muat ulang"
            aria-label="Muat ulang"
          >
            <FiRefreshCw
              className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Muat Ulang</span>
          </button>
        )}
        <button type="button" onClick={onBack || goBack} className={pill}>
          <FiArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali</span>
        </button>
      </div>
    </div>
  );
}

/**
 * Bagian yang tetap diam di bawah kepala halaman saat daftar digulir; dilepas
 * bila layar terlalu pendek. `resetKey` berubah = hasil dibaca dari atas lagi.
 */
export function StickyPanel({
  resetKey,
  className = "border-x border-slate-100 bg-white p-3 shadow-sm sm:px-5 sm:py-4",
  children,
}: {
  resetKey: string;
  className?: string;
  children: ReactNode;
}) {
  const topRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // Batas bawah bagian ini dipakai StickyTable untuk menempelkan judul kolom.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const root = document.documentElement.style;
    const measure = () => {
      const css = getComputedStyle(panel);
      const height = css.position === "sticky" ? panel.offsetHeight : 0;
      root.setProperty("--panel-bottom", `${(parseFloat(css.top) || 0) + height}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      root.removeProperty("--panel-bottom");
    };
  }, []);
  useEffect(() => {
    const top = topRef.current;
    const panel = panelRef.current;
    if (!top || !panel) return;
    // Sudah menempel = baris pertama bisa tertutup, walau baru sedikit.
    const stuckAt = parseFloat(getComputedStyle(panel).top) || 0;
    if (top.getBoundingClientRect().top < stuckAt) top.scrollIntoView();
  }, [resetKey]);
  return (
    <>
      <div ref={topRef} className="!mt-0 scroll-mt-14 sm:scroll-mt-16" />
      <div
        ref={panelRef}
        data-sticky
        className={`sticky top-14 z-30 !mt-0 space-y-2.5 sm:top-16 [@media(max-height:480px)]:static ${className}`}
      >
        {children}
      </div>
    </>
  );
}

/**
 * Kotak tabel untuk PC. Bila tabel muat, ikut gulir halaman dan judul kolomnya
 * berhenti di bawah StickyPanel. Bila tabel lebih lebar dari layar, digulir di
 * dalam kotak supaya tetap bisa digeser ke samping.
 */
export function StickyTable({
  resetKey = "",
  children,
}: {
  resetKey?: string;
  children: ReactNode;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(true);
  useEffect(() => {
    const box = boxRef.current;
    const table = box?.querySelector("table");
    if (!box || !table) return;
    const measure = () => setFits(table.offsetWidth <= box.clientWidth + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(table);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = 0;
  }, [resetKey]);
  return (
    <div
      ref={boxRef}
      data-table={fits ? "halaman" : "kotak"}
      className={`[&_thead]:sticky [&_thead]:z-20 [&_thead]:shadow-sm ${
        fits
          ? "[&_thead]:top-[var(--panel-bottom,0px)]"
          : "max-h-[max(320px,calc(100dvh-var(--panel-bottom,8rem)-14rem))] overflow-auto lg:max-h-[max(320px,calc(100dvh-var(--panel-bottom,8rem)-10rem))] [&_thead]:top-0"
      }`}
    >
      {children}
    </div>
  );
}

const TONES = {
  blue: "border-blue-100 text-blue-700",
  rose: "border-rose-100 text-rose-600",
  emerald: "border-emerald-100 text-emerald-600",
  amber: "border-amber-100 text-amber-600",
  slate: "border-slate-200 text-slate-800",
};

export function StatCard({
  label,
  value,
  note,
  tone = "slate",
  compact = false,
}: {
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
  tone?: keyof typeof TONES;
  /** Rapat, untuk rupiah berdampingan di HP kecil tanpa turun baris */
  compact?: boolean;
}) {
  return (
    <div className={`min-w-0 rounded-xl border bg-white ${
        compact ? "px-2 py-2 sm:p-3" : "p-3"
      } ${TONES[tone]}`}>
      <p className="text-[11px] font-semibold leading-tight text-slate-500">
        {label}
      </p>
      <p
        className={`break-words font-extrabold tabular-nums sm:text-lg ${
          compact ? "mt-0.5 text-[clamp(10px,3.5vw,14px)] tracking-tight sm:tracking-normal" : "mt-1 text-sm"
        }`}
      >
        {value}
      </p>
      {note && (
        <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{note}</p>
      )}
    </div>
  );
}

export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative w-full">
      <FiSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-9 pr-10 text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 sm:text-sm"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Hapus pencarian"
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-400 hover:text-slate-600"
        >
          <FiX className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          aria-pressed={value === opt.id}
          onClick={() => onChange(opt.id)}
          className={`h-9 shrink-0 whitespace-nowrap rounded-full border px-3 text-[11px] font-bold transition sm:text-xs ${
            value === opt.id
              ? "border-blue-600 bg-blue-600 text-white"
              : "border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          {opt.label}
          {opt.count !== undefined && (
            <span className="ml-1 opacity-75">{opt.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[11px] font-bold text-slate-700">
        {label}
      </span>
      <span className="relative flex w-full items-center justify-between rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2.5 text-xs font-semibold text-slate-800 focus-within:ring-2 focus-within:ring-blue-500 sm:text-sm">
        <span className="truncate">{formatDMY(value)}</span>
        <FiCalendar className="h-3.5 w-3.5 shrink-0 text-blue-600" />
        <input
          type="date"
          value={value}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          onClick={(e) => {
            try {
              (e.currentTarget as any).showPicker?.();
            } catch {}
          }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </span>
    </label>
  );
}

/**
 * Pilihan periode. Tombol cepat langsung menampilkan data; tanggal manual
 * baru dipakai setelah "Tampilkan" ditekan, jadi isi laporan selalu sesuai
 * dengan periode yang tertulis.
 */
export function DateRangeBar({
  range,
  onApply,
  onReload,
  busy,
  lock = false,
  presets = ["hari", "7hari", "bulan", "bulanlalu"],
  children,
}: {
  range: DateRange;
  onApply: (range: DateRange) => void;
  /** Dipanggil bila periode yang sama dipilih lagi */
  onReload: () => void;
  busy: boolean;
  /** true = tombol dikunci selama proses berjalan */
  lock?: boolean;
  presets?: RangePreset[];
  children?: ReactNode;
}) {
  const [draft, setDraft] = useState(range);
  useEffect(() => setDraft(range), [range]);

  const same = (a: DateRange, b: DateRange) =>
    a.dari === b.dari && a.sampai === b.sampai;
  const changed = !same(draft, range);
  const invalid = draft.dari > draft.sampai;
  const apply = (next: DateRange) =>
    same(next, range) ? onReload() : onApply(next);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-1.5">
        {presets.map((id) => {
          const target = presetRange(id);
          const active = same(target, range);
          return (
            <button
              key={id}
              type="button"
              disabled={lock && busy}
              aria-pressed={active}
              onClick={() => {
                setDraft(target);
                apply(target);
              }}
              className={`h-9 shrink-0 whitespace-nowrap rounded-full border px-3 text-[11px] font-bold transition disabled:opacity-60 sm:text-xs ${
                active
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {PRESET_LABEL[id]}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 items-end gap-2.5 sm:grid-cols-3">
        <DateField
          label="Dari Tanggal"
          value={draft.dari}
          onChange={(dari) => setDraft((d) => ({ ...d, dari }))}
        />
        <DateField
          label="Sampai Tanggal"
          value={draft.sampai}
          onChange={(sampai) => setDraft((d) => ({ ...d, sampai }))}
        />
        <button
          type="button"
          onClick={() => apply({ ...draft })}
          disabled={(busy && (lock || !changed)) || invalid}
          className={`col-span-2 rounded-xl px-3 py-2.5 text-xs font-bold text-white transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 sm:col-span-1 sm:text-sm ${
            changed ? "bg-orange-600 hover:bg-orange-700" : "bg-blue-600 hover:bg-blue-700"
          }`}
        >
          {busy ? "Memuat..." : "Tampilkan"}
        </button>
      </div>
      {(invalid || changed) && (
        <p
          className={`text-[11px] font-semibold ${
            invalid ? "text-red-600" : "text-orange-700"
          }`}
        >
          {invalid
            ? "Tanggal awal tidak boleh melewati tanggal akhir."
            : "Tanggal sudah diganti. Tekan Tampilkan untuk melihat datanya."}
        </p>
      )}
      {children}
    </div>
  );
}

export function ErrorBox({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-center text-red-700">
      <p className="mb-3 text-xs sm:text-sm">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-700"
        >
          Coba Lagi
        </button>
      )}
    </div>
  );
}

/** Peringatan singkat, mis. data yang tampil belum yang terbaru. */
export function Notice({
  children,
  onRetry,
}: {
  children: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
      <span className="flex items-start gap-2">
        <FiAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{children}</span>
      </span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 font-bold text-white hover:bg-amber-700"
        >
          Coba Lagi
        </button>
      )}
    </div>
  );
}

export function EmptyBox({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 sm:text-sm">
      {children}
    </div>
  );
}

export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Memuat data" className="space-y-2">
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="flex animate-pulse items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-3.5"
        >
          <div className="flex-1 space-y-2">
            <div className="h-3 w-2/3 rounded bg-slate-200" />
            <div className="h-2.5 w-1/3 rounded bg-slate-100" />
          </div>
          <div className="h-3.5 w-20 rounded bg-slate-200" />
        </div>
      ))}
    </div>
  );
}

/** Tampilan standar: memuat → gagal → (data lama + peringatan) → isi. */
export function ReportBody({
  report,
  children,
}: {
  report: {
    data: any;
    busy: boolean;
    error: string | null;
    updatedAt: number;
    reload: () => void;
  };
  children: () => ReactNode;
}) {
  if (report.data === null) {
    return report.error ? (
      <ErrorBox message={report.error} onRetry={report.reload} />
    ) : (
      <ListSkeleton />
    );
  }
  return (
    <>
      {report.error && (
        <Notice onRetry={report.reload}>
          Data belum bisa diperbarui. Yang tampil adalah data jam{" "}
          {new Date(report.updatedAt).toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
          })}
          .
        </Notice>
      )}
      {children()}
    </>
  );
}

export function Pager({
  page,
  totalPages,
  onPage,
  info,
}: {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
  info: ReactNode;
}) {
  const button =
    "flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700 transition hover:bg-slate-200 disabled:opacity-40";
  const go = (next: number) => {
    onPage(next);
    window.scrollTo({ top: 0 });
  };
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3">
      <span className="text-xs text-slate-600">{info}</span>
      {totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className={button}
            disabled={page <= 1}
            onClick={() => go(page - 1)}
            aria-label="Halaman sebelumnya"
          >
            <FiChevronLeft className="h-4 w-4" />
          </button>
          <span className="whitespace-nowrap px-1 text-xs font-semibold text-slate-700">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            className={button}
            disabled={page >= totalPages}
            onClick={() => go(page + 1)}
            aria-label="Halaman berikutnya"
          >
            <FiChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
