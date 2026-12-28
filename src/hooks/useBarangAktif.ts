import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { mapLimit } from "@/utils/fakturMatch";
import { getToken, REPORT_API_URL, requestJson } from "@/hooks/useReport";

export interface BarangAktif {
  kd_br?: string;
  kd?: string;
  nama: string;
  kd_sp?: string;
  satuan?: string;
  hpp?: string | number;
  hpp_beli?: string | number;
  h_anggota?: string | number;
  h_boman?: string | number;
  stok_akhir?: string | number;
  qty?: string | number;
  Qty?: string | number;
  Ket?: string;
  ket?: string;
  tgl_beli?: string;
  tgl_jual?: string;
  Barcode?: string;
  barcode?: string;
  gambar?: string | null;
  aktif?: string | number | boolean;
  is_active?: string | number | boolean;
  status?: string;
}

const CACHE_KEY = `naripo_detail_barang_aktif_${REPORT_API_URL}`;
const FRESH_MS = 5 * 60 * 1000;
const FIRST_LIMIT = 40;
const CONCURRENCY = 6;
const PUBLISH_MS = 400;
const MAX_PAGES = 500;

interface Saved {
  owner: string;
  at: number;
  items: BarangAktif[];
}
let memory: Saved | null = null;

const ownerId = () => getToken().slice(-16);

function readCache(): Saved | null {
  const owner = ownerId();
  if (memory) return memory.owner === owner ? memory : null;
  try {
    const saved = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
    if (saved?.owner === owner && Array.isArray(saved.items)) {
      memory = saved;
      return memory;
    }
  } catch {}
  return null;
}

function writeCache(items: BarangAktif[]) {
  memory = { owner: ownerId(), at: Date.now(), items };
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(memory));
  } catch {
    // Terlalu besar untuk sessionStorage; cukup di memori.
    try {
      sessionStorage.removeItem(CACHE_KEY);
    } catch {}
  }
}

const extractList = (json: any): BarangAktif[] =>
  ([json, json?.data, json?.data?.data, json?.items].find(
    Array.isArray
  ) as any[]) || [];

const metaOf = (json: any) => [
  json,
  json?.meta,
  json?.pagination,
  json?.data,
];

function firstNumber(json: any, names: string[]): number {
  for (const box of metaOf(json)) {
    for (const name of names) {
      const value = Number(box?.[name]);
      if (value > 0) return value;
    }
  }
  return 0;
}

function lastPageOf(json: any): number {
  const last = firstNumber(json, [
    "last_page",
    "lastPage",
    "total_pages",
    "totalPages",
  ]);
  if (last) return last;
  const total = firstNumber(json, ["total"]);
  const perPage = firstNumber(json, ["per_page", "perPage", "limit"]);
  return total && perPage ? Math.ceil(total / perPage) : 0;
}

const hasNext = (json: any) =>
  Boolean(json?.links?.next) ||
  metaOf(json).some((box) => Boolean(box?.next_page_url));

const itemKey = (item: BarangAktif) =>
  `${item.kd_br ?? item.kd ?? ""}|${item.Barcode ?? item.barcode ?? ""}|${
    item.nama ?? ""
  }`;

export function isRecordActive(item: {
  aktif?: string | number | boolean;
  is_active?: string | number | boolean;
  status?: string;
}): boolean {
  if (item.aktif !== undefined && item.aktif !== null) {
    const val = String(item.aktif).trim().toLowerCase();
    if (
      val === "0" ||
      val === "false" ||
      val === "n" ||
      val === "tidak" ||
      val === "nonaktif"
    ) {
      return false;
    }
  }
  if (item.is_active !== undefined && item.is_active !== null) {
    const val = String(item.is_active).trim().toLowerCase();
    if (val === "0" || val === "false") {
      return false;
    }
  }
  if (item.status !== undefined && item.status !== null) {
    const val = String(item.status).trim().toLowerCase();
    if (val === "nonaktif" || val === "inactive" || val === "tidak aktif") {
      return false;
    }
  }
  return true;
}

async function getPage(query: string, signal: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await requestJson(`/barangs/aktif?${query}`, { signal });
    } catch (err: any) {
      const retryable = !err?.status || err.status === 429 || err.status >= 500;
      if (signal.aborted || !retryable || attempt >= 1) throw err;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

/**
 * Semua barang aktif. Halaman kecil pertama tampil secepatnya, sisanya
 * diambil di belakang. `complete` false = daftar belum lengkap, jadi total
 * belum boleh dianggap benar.
 */
export function useBarangAktif(enabled: boolean) {
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;
  const abortRef = useRef<AbortController | null>(null);

  const [items, setItems] = useState<BarangAktif[]>([]);
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [failedPages, setFailedPages] = useState(0);

  const load = useCallback(async (force: boolean) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;

    setError(null);
    setFailedPages(0);
    const saved = readCache();
    if (saved) {
      setItems(saved.items);
      setComplete(true);
      if (!force && Date.now() - saved.at < FRESH_MS) {
        setBusy(false);
        return;
      }
    }
    setBusy(true);

    const pages: BarangAktif[][] = [];
    const collect = () => {
      const seen = new Set<string>();
      return pages.flat().filter((item) => {
        const key = itemKey(item);
        if (!isRecordActive(item) || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };
    // Selama ada data lama yang lengkap, layar baru diganti setelah semua siap.
    let lastPublish = 0;
    const publish = () => {
      if (saved || signal.aborted) return;
      if (Date.now() - lastPublish < PUBLISH_MS) return;
      lastPublish = Date.now();
      setItems(collect());
    };

    let fullArrived = false;
    if (!saved) {
      getPage(`limit=${FIRST_LIMIT}&per_page=${FIRST_LIMIT}&page=1`, signal)
        .then((json) => {
          if (fullArrived || signal.aborted) return;
          setItems(extractList(json).filter(isRecordActive));
        })
        .catch(() => {});
    }

    try {
      const first = await getPage(
        "limit=10000&per_page=10000&all=1&page=1",
        signal
      );
      if (signal.aborted) return;
      fullArrived = true;
      pages[0] = extractList(first);
      publish();

      let failed = 0;
      const pageQuery = (p: number) => `limit=10000&per_page=10000&page=${p}`;
      const lastPage = lastPageOf(first);
      const total = firstNumber(first, ["total"]);

      if (lastPage > 1) {
        const rest = Array.from({ length: lastPage - 1 }, (_, i) => i + 2);
        await mapLimit(rest, CONCURRENCY, async (p) => {
          if (signal.aborted) return;
          try {
            pages[p - 1] = extractList(await getPage(pageQuery(p), signal));
            publish();
          } catch {
            pages[p - 1] = [];
            failed++;
          }
        });
      } else if (
        pages[0].length > 0 &&
        !(total && pages[0].length >= total) &&
        (hasNext(first) || (!lastPage && pages[0].length <= 100))
      ) {
        // Server tidak memberi tahu jumlah halaman: ambil sampai habis.
        let count = collect().length;
        for (let p = 2; p <= MAX_PAGES && !signal.aborted; p += CONCURRENCY - 1) {
          const batch = Array.from({ length: CONCURRENCY - 1 }, (_, i) => p + i);
          let ended = false;
          await Promise.all(
            batch.map(async (n) => {
              try {
                const json = await getPage(pageQuery(n), signal);
                pages[n - 1] = extractList(json);
                if (!pages[n - 1].length) ended = true;
                if (hasNext(first) && !hasNext(json)) ended = true;
              } catch {
                pages[n - 1] = [];
                failed++;
                ended = true;
              }
            })
          );
          const next = collect().length;
          publish();
          if (ended || next === count) break;
          count = next;
        }
      }
      if (signal.aborted) return;

      if (failed && saved) {
        // Jangan mengganti daftar lengkap dengan daftar yang bolong.
        setError("Data terbaru belum lengkap terambil. Yang tampil data sebelumnya.");
      } else {
        const all = collect();
        setItems(all);
        setComplete(failed === 0);
        setFailedPages(failed);
        if (!failed) writeCache(all);
      }
    } catch (err: any) {
      if (signal.aborted) return;
      if (err?.status === 401) {
        routerRef.current.replace("/login");
        return;
      }
      setError(err?.message || "Data barang gagal dimuat.");
    } finally {
      fullArrived = true;
      if (!signal.aborted) setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void load(false);
    return () => abortRef.current?.abort();
  }, [enabled, load]);

  const reload = useCallback(() => void load(true), [load]);
  return { items, complete, busy, error, failedPages, reload };
}
