// src/hooks/useQuickSearch.ts
import { useCallback, useEffect, useRef, useState } from "react";
import { mapLimit } from "@/utils/fakturMatch";

export interface SearchPage<T> {
  list: T[];
  totalPages: number;
  total: number | null;
}

interface QuickSearchOptions<T> {
  /** Ambil satu halaman; keyword kosong = semua barang. Lempar error bila gagal. */
  fetchPage: (
    keyword: string,
    page: number,
    limit: number,
    signal: AbortSignal
  ) => Promise<SearchPage<T>>;
  getCode: (item: T) => string;
  getName: (item: T) => string;
  /** Dipanggil otomatis saat barcode/kode yang di-scan cocok tepat */
  onPick: (item: T) => void;
  /** Mulai menyiapkan daftar barang di latar belakang */
  enabled: boolean;
}

const PAGE_SIZE = 50;
const CATALOG_PAGE_SIZE = 200;
const MAX_CATALOG_PAGES = 40;
const CATALOG_MAX_AGE_MS = 10 * 60 * 1000;
const DEBOUNCE_MS = 200;

const lower = (val: unknown) => String(val ?? "").trim().toLowerCase();

/** Baca bentuk halaman dari berbagai format jawaban server. */
export function parseSearchPage<T>(json: any): SearchPage<T> {
  const list = Array.isArray(json)
    ? json
    : Array.isArray(json?.data)
      ? json.data
      : [];
  const total = Number(
    json?.pagination?.total ?? json?.meta?.total ?? json?.total ?? NaN
  );
  return {
    list,
    totalPages:
      Number(
        json?.pagination?.total_pages ??
          json?.meta?.last_page ??
          json?.last_page ??
          1
      ) || 1,
    total: Number.isFinite(total) ? total : null,
  };
}

/**
 * Pencarian barang cepat: hasil langsung diambil dari daftar yang sudah
 * disiapkan di perangkat, lalu dilengkapi jawaban server.
 */
export function useQuickSearch<T extends { barcode?: string | null }>(
  options: QuickSearchOptions<T>
) {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const catalogRef = useRef(new Map<string, { item: T; text: string }>());
  const catalogCompleteRef = useRef(false);
  const catalogLoadedAtRef = useRef(0);
  const catalogAbortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const serverPageRef = useRef({ page: 0, totalPages: 0 });
  const loadingMoreRef = useRef(false);

  const [keyword, setKeyword] = useState("");
  const [results, setResults] = useState<T[]>([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [searching, setSearching] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasServerMore, setHasServerMore] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [error, setError] = useState(false);

  const remember = (items: T[]) => {
    const { getCode, getName } = optionsRef.current;
    for (const item of items) {
      const code = lower(getCode(item));
      if (!code) continue;
      catalogRef.current.set(code, {
        item,
        text: `${lower(getName(item))} ${code} ${lower(item.barcode)}`,
      });
    }
  };

  const loadCatalog = useCallback(async () => {
    if (catalogAbortRef.current) return;
    const controller = new AbortController();
    catalogAbortRef.current = controller;
    try {
      const load = (page: number) =>
        optionsRef.current.fetchPage(
          "",
          page,
          CATALOG_PAGE_SIZE,
          controller.signal
        );
      const first = await load(1);
      remember(first.list);
      // Daftar terlalu besar: cukup andalkan pencarian server
      if (first.totalPages > MAX_CATALOG_PAGES) return;
      await mapLimit(
        Array.from({ length: first.totalPages - 1 }, (_, i) => i + 2),
        2,
        async (page) => remember((await load(page)).list)
      );
      catalogCompleteRef.current = catalogRef.current.size > 0;
    } catch {
      // Pencarian server tetap berjalan tanpa daftar ini
    } finally {
      if (!controller.signal.aborted) {
        catalogLoadedAtRef.current = Date.now();
        catalogAbortRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    if (!options.enabled) return;
    void loadCatalog();
    return () => {
      catalogAbortRef.current?.abort();
      catalogAbortRef.current = null;
    };
  }, [options.enabled, loadCatalog]);

  const cancel = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    abortRef.current?.abort();
    loadingMoreRef.current = false;
    setLoadingMore(false);
  }, []);

  useEffect(() => cancel, [cancel]);

  const clear = useCallback(() => {
    cancel();
    setKeyword("");
    setResults([]);
    setSearching(false);
    setHasServerMore(false);
    setTotal(null);
    setError(false);
  }, [cancel]);

  const isExact = (item: T, key: string) =>
    lower(item.barcode) === key || lower(optionsRef.current.getCode(item)) === key;

  /** Barang yang tepat cocok, hanya bila tidak ada kemungkinan barang lain. */
  const findOnlyExact = (list: T[], key: string): T | null => {
    const exact = list.filter((item) => isExact(item, key));
    if (exact.length !== 1) return null;
    const couldBeLonger = list.some(
      (item) =>
        item !== exact[0] &&
        (lower(item.barcode).startsWith(key) ||
          lower(optionsRef.current.getCode(item)).startsWith(key))
    );
    return couldBeLonger ? null : exact[0];
  };

  const searchLocal = (key: string): T[] => {
    const words = key.split(/\s+/);
    const found: T[] = [];
    const exact: T[] = [];
    catalogRef.current.forEach(({ item, text }) => {
      if (!words.every((word) => text.includes(word))) return;
      (isExact(item, key) ? exact : found).push(item);
    });
    return [...exact, ...found];
  };

  // Urutan yang sudah tampil tidak diubah, supaya tidak salah ketuk
  const merge = (current: T[], incoming: T[]): T[] => {
    const { getCode } = optionsRef.current;
    const byCode = new Map(incoming.map((item) => [lower(getCode(item)), item]));
    byCode.delete("");
    const updated = current.map((item) => {
      const code = lower(getCode(item));
      const fresh = byCode.get(code);
      byCode.delete(code);
      return fresh || item;
    });
    return [...updated, ...Array.from(byCode.values())];
  };

  const change = (value: string) => {
    cancel();
    const key = lower(value);
    if (!key) {
      clear();
      return;
    }

    if (
      optionsRef.current.enabled &&
      catalogLoadedAtRef.current &&
      Date.now() - catalogLoadedAtRef.current > CATALOG_MAX_AGE_MS
    ) {
      void loadCatalog();
    }

    const local = searchLocal(key);
    setKeyword(value);
    setResults(local);
    setVisibleCount(PAGE_SIZE);
    setSearching(local.length === 0);
    setHasServerMore(false);
    setTotal(null);
    setError(false);

    const controller = new AbortController();
    abortRef.current = controller;

    // Menunggu jeda ketik; scanner mengirim huruf satu per satu dengan cepat
    timerRef.current = setTimeout(async () => {
      if (catalogCompleteRef.current) {
        const exact = findOnlyExact(local, key);
        if (exact) {
          optionsRef.current.onPick(exact);
          return;
        }
      }

      try {
        const page = await optionsRef.current.fetchPage(
          value.trim(),
          1,
          PAGE_SIZE,
          controller.signal
        );
        if (controller.signal.aborted) return;
        remember(page.list);
        const merged = merge(local, page.list);
        serverPageRef.current = { page: 1, totalPages: page.totalPages };
        setResults(merged);
        // Daftar lokal yang lengkap tidak perlu halaman server berikutnya
        const localIsEnough = catalogCompleteRef.current && local.length > 0;
        setHasServerMore(!localIsEnough && page.totalPages > 1);
        setTotal(localIsEnough ? null : page.total);

        const exact = findOnlyExact(merged, key);
        if (exact) optionsRef.current.onPick(exact);
      } catch {
        if (!controller.signal.aborted) setError(local.length === 0);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, DEBOUNCE_MS);
  };

  const loadMore = async () => {
    if (visibleCount < results.length) {
      setVisibleCount((count) => count + PAGE_SIZE);
      return;
    }
    const controller = abortRef.current;
    if (!hasServerMore || loadingMoreRef.current || !controller) return;

    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const nextPage = serverPageRef.current.page + 1;
      const page = await optionsRef.current.fetchPage(
        keyword.trim(),
        nextPage,
        PAGE_SIZE,
        controller.signal
      );
      if (controller.signal.aborted) return;
      remember(page.list);
      serverPageRef.current.page = nextPage;
      setResults((prev) => merge(prev, page.list));
      setVisibleCount((count) => count + PAGE_SIZE);
      setHasServerMore(nextPage < serverPageRef.current.totalPages);
    } catch {
      // Tombol tetap ada untuk dicoba lagi
    } finally {
      if (!controller.signal.aborted) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  };

  /**
   * Untuk tombol Enter saat belum ada hasil. undefined = dibatalkan,
   * null = tidak ditemukan.
   */
  const lookup = async (): Promise<T | null | undefined> => {
    cancel();
    const controller = new AbortController();
    abortRef.current = controller;
    setSearching(true);
    setError(false);
    try {
      const key = lower(keyword);
      const { list } = await optionsRef.current.fetchPage(
        keyword.trim(),
        1,
        PAGE_SIZE,
        controller.signal
      );
      if (controller.signal.aborted) return undefined;
      remember(list);
      setResults(list);
      return list.find((item) => isExact(item, key)) || list[0] || null;
    } catch {
      if (!controller.signal.aborted) setError(true);
      return undefined;
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  };

  return {
    keyword,
    results: results.slice(0, visibleCount),
    totalFound: Math.max(total ?? 0, results.length),
    searching,
    error,
    hasMore: visibleCount < results.length || hasServerMore,
    loadingMore,
    loadMore,
    change,
    clear,
    lookup,
  };
}
