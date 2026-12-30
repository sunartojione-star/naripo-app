import { useCallback, useEffect, useRef, useState } from "react";
import { savedPoTotal, sumPoLines } from "@/utils/orderTotal";

/**
 * Sejak tanggal ini pesanan besar dari aplikasi dikirim bertahap, sehingga
 * total di server bisa hanya berisi kiriman terakhir.
 */
const CHECK_FROM = "2026-12-28";
const STORE_KEY = "naripo_po_totals";
const MAX_STORED = 1500;
const WORKERS = 3;
const SETTLED_MS = 10 * 60_000;

type Totals = Record<string, number>;

const poNumber = (po: any) => String(po?.no_tran ?? po?.kd_tran ?? po?.id ?? "");
// Total ikut jadi kunci: bila total di server berubah, PO dihitung lagi.
const keyOf = (po: any) => `${poNumber(po)}:${savedPoTotal(po)}`;

/** PO dari Keranjang / Order Kasir; catatannya selalu diawali "Kirim:". */
const needsCheck = (po: any) =>
  /^\s*kirim:/i.test(String(po?.ket || "")) &&
  String(po?.tgl || "").slice(0, 10) >= CHECK_FROM;

/** false bila PO baru dibuat; barangnya mungkin masih sedang dikirim. */
const isSettled = (po: any) => {
  const [y, m, d] = String(po?.tgl || "").slice(0, 10).split("-").map(Number);
  const [h, min] = String(po?.jam || "").split(/[.:]/).map(Number);
  const time = new Date(y, m - 1, d, h, min).getTime();
  return Number.isFinite(time) && Date.now() - time > SETTLED_MS;
};

const readStore = (): Totals => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
};

const addToStore = (key: string, total: number) => {
  try {
    const entries = Object.entries({ ...readStore(), [key]: total });
    localStorage.setItem(
      STORE_KEY,
      JSON.stringify(Object.fromEntries(entries.slice(-MAX_STORED)))
    );
  } catch {}
};

/**
 * Total PO menurut jumlah barangnya. PO dari aplikasi dihitung di belakang
 * layar; hasilnya diingat supaya tidak dihitung lagi saat halaman dibuka ulang.
 *
 * onWrong menerima PO yang total di servernya berbeda dari jumlah barangnya.
 */
export function usePoTotals(
  orders: any[],
  loadRows: (noTran: string, signal: AbortSignal) => Promise<any[]>,
  onWrong?: (orders: any[]) => void
) {
  const [totals, setTotals] = useState<Totals>({});
  const [checking, setChecking] = useState(false);
  const loadRef = useRef(loadRows);
  const wrongRef = useRef(onWrong);
  loadRef.current = loadRows;
  wrongRef.current = onWrong;
  const knownRef = useRef<Totals>({});
  // Dihitung saat PO masih baru; barangnya mungkin belum terkirim semua
  const earlyRef = useRef(new Set<string>());
  // Popupnya sudah dibuka: kartu harus sama persis dengan popup
  const openedRef = useRef(new Set<string>());

  const remember = useCallback((po: any, rows: any[], opened = true) => {
    if (rows.length === 0) return;
    const key = keyOf(po);
    if (opened) openedRef.current.add(key);
    else openedRef.current.delete(key);
    const total = sumPoLines(rows);
    knownRef.current = { ...knownRef.current, [key]: total };
    setTotals(knownRef.current);
    if (isSettled(po)) {
      earlyRef.current.delete(key);
      addToStore(key, total);
    } else {
      earlyRef.current.add(key);
    }
  }, []);

  useEffect(() => {
    const candidates = orders.filter(needsCheck);
    if (candidates.length === 0) return;
    knownRef.current = { ...readStore(), ...knownRef.current };
    setTotals(knownRef.current);

    const abort = new AbortController();
    const queue = candidates.filter((po) => {
      const key = keyOf(po);
      return (
        !(key in knownRef.current) ||
        (earlyRef.current.has(key) && isSettled(po))
      );
    });
    const work = async () => {
      while (queue.length > 0 && !abort.signal.aborted) {
        const po = queue.shift();
        try {
          const rows = await loadRef.current(poNumber(po), abort.signal);
          if (!abort.signal.aborted) remember(po, rows, false);
        } catch {
          // Gagal dihitung: kartu memakai total dari server
        }
      }
    };
    setChecking(queue.length > 0);
    void Promise.all(Array.from({ length: WORKERS }, work)).then(() => {
      if (abort.signal.aborted) return;
      setChecking(false);
      const wrong = candidates.filter((po) => {
        const total = knownRef.current[keyOf(po)];
        return (
          total > 0 && Math.abs(total - savedPoTotal(po)) >= 1 && isSettled(po)
        );
      });
      if (wrong.length > 0) wrongRef.current?.(wrong);
    });
    return () => abort.abort();
  }, [orders, remember]);

  return {
    remember,
    totalOf: (po: any): number => {
      const key = keyOf(po);
      const saved = savedPoTotal(po);
      const counted = totals[key] ?? saved;
      return earlyRef.current.has(key) && !openedRef.current.has(key)
        ? Math.max(counted, saved)
        : counted;
    },
    isChecking: (po: any): boolean =>
      checking && needsCheck(po) && !(keyOf(po) in totals),
  };
}
