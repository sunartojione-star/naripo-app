import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { fetchRetry, loadErrorMessage } from "@/utils/fetchRetry";

export const REPORT_API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://103.125.42.217:8081/api"
).replace(/\/$/, "");

const MAX_CACHE = 30;
type Method = "GET" | "POST";

// Data terakhir disimpan di memori saja (hilang saat aplikasi ditutup) supaya
// halaman yang dibuka lagi langsung tampil sambil diperbarui di belakang.
const cache = new Map<string, { data: any; at: number }>();
let cacheOwner = "";

export const getToken = (): string =>
  localStorage.getItem("token") || localStorage.getItem("auth_token") || "";

const cacheFor = (token: string) => {
  // Ganti akun = data akun sebelumnya dibuang.
  if (cacheOwner !== token) {
    cache.clear();
    cacheOwner = token;
  }
  return cache;
};

export class RequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function requestJson(
  path: string,
  options: { method?: Method; signal?: AbortSignal } = {}
): Promise<any> {
  let res: Response;
  try {
    const url = `${REPORT_API_URL}${path}`;
    const init = {
      headers: {
        Authorization: `Bearer ${getToken()}`,
        Accept: "application/json",
      },
      signal: options.signal,
    };
    res =
      options.method === "POST"
        ? await fetch(url, { ...init, method: "POST" })
        : await fetchRetry(url, init);
  } catch (err: any) {
    if (err?.name === "AbortError") throw err;
    throw new RequestError(
      "Tidak bisa terhubung ke server. Periksa internet lalu coba lagi.",
      0
    );
  }
  const json = await res.json().catch(() => undefined);
  if (!res.ok || json === undefined || json?.success === false) {
    throw new RequestError(
      json?.message || loadErrorMessage(res.status),
      res.status
    );
  }
  return json;
}

/** Ambil daftar baris dari berbagai bentuk jawaban server. */
export function pickRows(json: any): any[] {
  const rows = [json, json?.data, json?.data?.data].find(Array.isArray);
  if (!rows) {
    throw new RequestError("Format data dari server tidak sesuai.", 0);
  }
  return rows as any[];
}

interface ReportState {
  path: string;
  data: any;
  at: number;
  busy: boolean;
  error: string | null;
}

/**
 * Ambil data laporan. `path` null = belum boleh mengambil.
 * Jawaban lama yang datang terlambat selalu diabaikan.
 */
export function useReport<T = any[]>(
  path: string | null,
  options: {
    method?: Method;
    parse?: (json: any) => T;
    /** Pengambil data khusus; `path` lalu hanya menjadi penanda datanya */
    load?: (signal: AbortSignal) => Promise<T>;
    /** Perbarui sendiri tiap sekian milidetik selama halaman terlihat */
    refreshMs?: number;
  } = {}
) {
  const router = useRouter();
  const method = options.method || "GET";
  const routerRef = useRef(router);
  routerRef.current = router;
  const parseRef = useRef(options.parse);
  parseRef.current = options.parse;
  const loadRef = useRef(options.load);
  loadRef.current = options.load;
  const runId = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const loadingRef = useRef(false);
  const changeCount = useRef(0);
  const refreshMs = options.refreshMs || 0;

  const [state, setState] = useState<ReportState>({
    path: "",
    data: null,
    at: 0,
    busy: true,
    error: null,
  });

  const fetchData = useCallback(
    async (signal: AbortSignal): Promise<T> =>
      loadRef.current
        ? loadRef.current(signal)
        : ((parseRef.current || pickRows)(
            await requestJson(path as string, { method, signal })
          ) as T),
    [path, method]
  );

  const reload = useCallback(async () => {
    if (!path) return;
    loadingRef.current = true;
    const id = ++runId.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const token = getToken();
    const key = `${method} ${path}`;
    const saved = cacheFor(token).get(key);
    setState({
      path,
      data: saved?.data ?? null,
      at: saved?.at ?? 0,
      busy: true,
      error: null,
    });

    try {
      const data = await fetchData(controller.signal);
      if (id !== runId.current) return;
      const at = Date.now();
      const store = cacheFor(token);
      store.delete(key);
      store.set(key, { data, at });
      if (store.size > MAX_CACHE) {
        store.delete(store.keys().next().value as string);
      }
      setState({ path, data, at, busy: false, error: null });
    } catch (err: any) {
      if (id !== runId.current) return;
      if (err?.status === 401) {
        routerRef.current.replace("/login");
        return;
      }
      setState((prev) => ({
        ...prev,
        busy: false,
        error: err?.message || "Data gagal dimuat.",
      }));
    } finally {
      if (id === runId.current) loadingRef.current = false;
    }
  }, [path, method, fetchData]);

  useEffect(() => {
    void reload();
    return () => {
      runId.current++;
      abortRef.current?.abort();
    };
  }, [reload]);

  // Pembaruan diam-diam: tanpa tanda memuat, dan gagalnya tidak mengganggu.
  useEffect(() => {
    if (!path || !refreshMs) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;

    const refresh = async () => {
      clearTimeout(timer);
      if (running || controller.signal.aborted) return;
      if (document.hidden) return; // dilanjutkan saat halaman terlihat lagi
      let wait = refreshMs;
      if (!loadingRef.current) {
        running = true;
        const id = runId.current;
        const changes = changeCount.current;
        try {
          const data = await fetchData(controller.signal);
          // Abaikan bila sementara itu dimuat ulang atau baru saja disimpan
          if (id === runId.current && changes === changeCount.current) {
            const at = Date.now();
            setState((prev) => {
              if (prev.path !== path) return prev;
              const same = JSON.stringify(prev.data) === JSON.stringify(data);
              const next = same ? prev.data : data;
              cacheFor(getToken()).set(`${method} ${path}`, { data: next, at });
              return { ...prev, data: next, at, error: null };
            });
          }
        } catch (err: any) {
          if (controller.signal.aborted) return;
          if (err?.status === 401) {
            routerRef.current.replace("/login");
            return;
          }
          wait = refreshMs * 3; // server sedang terganggu, jangan dibebani
        } finally {
          running = false;
        }
      }
      if (!controller.signal.aborted) timer = setTimeout(refresh, wait);
    };
    const onShow = () => {
      if (!document.hidden) void refresh();
    };

    timer = setTimeout(refresh, refreshMs);
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("focus", onShow);
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("focus", onShow);
    };
  }, [path, method, refreshMs, fetchData]);

  /** Ubah data di layar setelah berhasil disimpan ke server. */
  const mutate = useCallback(
    (change: (data: T) => T) => {
      changeCount.current++;
      setState((prev) => {
        if (prev.data === null) return prev;
        const data = change(prev.data);
        const saved = cache.get(`${method} ${prev.path}`);
        if (saved) saved.data = data;
        return { ...prev, data };
      });
    },
    [method]
  );

  const fresh = state.path === path;
  return {
    data: (fresh ? state.data : null) as T | null,
    updatedAt: fresh ? state.at : 0,
    busy: fresh ? state.busy : true,
    error: fresh ? state.error : null,
    reload,
    mutate,
  };
}

/** Pemeriksaan hak akses menu admin. true = halaman boleh ditampilkan. */
export function useStaffAccess(allowKasir = true): boolean {
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      routerRef.current.replace("/login");
      return;
    }
    try {
      const stored = localStorage.getItem("user");
      if (stored) {
        const u = JSON.parse(stored);
        const role = String(u.role || u.Hak || u.level_user || "")
          .trim()
          .toLowerCase();
        if (role === "karyawan") {
          routerRef.current.replace("/opname");
          return;
        }
        const ok =
          ["admin", "pengurus", "super admin", "superadmin"].includes(role) ||
          (allowKasir && role === "kasir") ||
          Number(u.level_user) === 1 ||
          u.is_admin === true ||
          u.is_admin === 1;
        if (!ok) {
          routerRef.current.replace("/");
          return;
        }
      }
    } catch (e) {
      console.error("Gagal membaca data user:", e);
    }
    setAllowed(true);
  }, [allowKasir]);

  return allowed;
}
