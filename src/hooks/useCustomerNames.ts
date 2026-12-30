import { useCallback, useEffect, useMemo, useState } from "react";
import { getToken, pickRows, requestJson, useReport } from "@/hooks/useReport";

export interface CustomerName {
  name: string;
  code: string;
  /** data = data pelanggan, akun = nama akun login, kosong = tidak ketemu */
  source: "data" | "akun" | "kosong" | "memuat";
  /** Jumlah akun login yang memakai kode ini */
  accounts: number;
}

const WORKERS = 4;

const text = (value: unknown) => String(value ?? "").trim();
const normalize = (value: unknown) => text(value).toUpperCase();
/** Harus persis: kode 12 dan 0012 adalah dua pelanggan berbeda. */
const codeOf = (row: any) => normalize(row?.kd_cus ?? row?.KD_CUS);

type Names = Record<string, string>;

const buildMap = (rows: any[] | null, nameOf: (row: any) => string): Names => {
  const map: Names = {};
  for (const row of rows || []) {
    const code = codeOf(row);
    const name = nameOf(row);
    // Nama yang isinya cuma kode tidak berguna
    if (code && name && normalize(name) !== code && !map[code]) map[code] = name;
  }
  return map;
};

// Hasil pencarian per kode selama aplikasi terbuka; "" = tidak ketemu
let found: Names = {};
let foundOwner = "";
/** Server cabang yang belum diperbarui tidak punya /customers. */
let hasCustomerApi = true;

/** Ambil kolom tanpa membedakan huruf besar/kecil. */
const pickField = (row: any, names: string[]): string => {
  const keys = Object.keys(row || {});
  for (const name of names) {
    const key = keys.find((k) => k.toLowerCase() === name);
    if (key && text(row[key])) return text(row[key]);
  }
  return "";
};

const masterName = (row: any, code: string): string => {
  const name = pickField(row, [
    "nama",
    "nama_cus",
    "nm_cus",
    "nama_customer",
    "nama_pelanggan",
    "name",
  ]);
  return normalize(name) === code ? "" : name;
};

export type CustomerMaster = Record<string, { nama: string; alamat: string }>;
const MAX_PAGES = 50;

/** Seluruh data pelanggan per kode; kosong bila cabang belum punya /customers. */
export async function loadCustomers(
  signal: AbortSignal
): Promise<CustomerMaster> {
  const master: CustomerMaster = {};
  let unsafeCodes = 0;
  const addRows = (json: any) => {
    for (const row of pickRows(json)) {
      const key = Object.keys(row || {}).find(
        (k) => k.toLowerCase() === "kd_cus"
      );
      // Kode berupa angka sudah kehilangan nol di depannya, bisa salah orang
      if (!key) continue;
      if (typeof row[key] !== "string") {
        unsafeCodes++;
        continue;
      }
      const code = normalize(row[key]);
      const nama = masterName(row, code);
      if (code && nama && !master[code]) {
        master[code] = { nama, alamat: pickField(row, ["alamat"]) };
      }
    }
  };
  const load = (page: number) =>
    requestJson(`/customers?per_page=1000&limit=1000&page=${page}`, { signal });

  let first: any;
  try {
    first = await load(1);
  } catch (err: any) {
    if (err?.status === 404) return master;
    throw err;
  }
  addRows(first);
  const info = [first, first?.data, first?.meta, first?.pagination].find(
    (part) => part && !Array.isArray(part) && Number(part.total) > 0
  );
  const pages =
    Number(info?.last_page ?? info?.total_pages) ||
    Math.ceil(Number(info?.total) / Number(info?.per_page ?? info?.limit));
  const last = Math.min(MAX_PAGES, pages || 1);
  let next = 2;
  const work = async () => {
    while (next <= last) addRows(await load(next++));
  };
  await Promise.all(Array.from({ length: WORKERS }, work));
  if (unsafeCodes > 0 && Object.keys(master).length === 0) {
    throw new Error("Server mengirim kode pelanggan tanpa nol di depan.");
  }
  return master;
}

/** Nama dari master pelanggan; "" bila tidak ada. */
const fromCustomers = async (
  code: string,
  signal: AbortSignal
): Promise<string> => {
  if (!hasCustomerApi) return "";
  try {
    const json = await requestJson(`/customers/${encodeURIComponent(code)}`, {
      signal,
    });
    const data = json?.data ?? json;
    for (const row of Array.isArray(data) ? data : [data]) {
      if (normalize(pickField(row, ["kd_cus"])) !== code) continue;
      const name = masterName(row, code);
      if (name) return name;
    }
    return "";
  } catch (err: any) {
    if (err?.status !== 404) throw err;
    if (/route .*could not be found/i.test(err.message)) hasCustomerApi = false;
    return "";
  }
};

/**
 * Cadangan untuk cabang tanpa /customers: laporan barang kosong membawa
 * nama_cus, juga untuk pelanggan yang tidak ada di /lap-piutang.
 */
const fromReport = async (
  code: string,
  date: string,
  signal: AbortSignal
): Promise<string> => {
  const params = new URLSearchParams({
    tgl_awal: date,
    tgl_akhir: date,
    kode_cus: code,
    hari_toleransi_faktur: "0",
  });
  const json = await requestJson(`/lap-barang-kosong-faktur?${params}`, {
    signal,
  });
  const rows = Array.isArray(json?.data) ? json.data : [];
  return buildMap(rows, (row) => text(row?.nama_cus))[code] || "";
};

/** Nama pelanggan PO, diutamakan dari data pelanggan, bukan nama akun. */
export function useCustomerNames(orders: any[], allowed: boolean) {
  const debts = useReport(allowed ? "/lap-piutang" : null);
  const users = useReport(allowed ? "/users" : null);
  const [looked, setLooked] = useState<Names>({});

  const official = useMemo(
    () =>
      buildMap(debts.data, (row) =>
        text(row?.nama ?? row?.NAMA ?? row?.nama_cus ?? row?.nama_pelanggan)
      ),
    [debts.data]
  );
  const accounts = useMemo(
    () => buildMap(users.data, (row) => text(row?.name || row?.nama || row?.NAMA)),
    [users.data]
  );
  const accountCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const row of users.data || []) {
      const code = codeOf(row);
      if (code) counts[code] = (counts[code] || 0) + 1;
    }
    return counts;
  }, [users.data]);
  const settled = debts.data !== null || Boolean(debts.error);

  const loading = !settled || (users.data === null && !users.error);

  useEffect(() => {
    if (!settled) return;
    if (foundOwner !== getToken()) {
      foundOwner = getToken();
      found = {};
      hasCustomerApi = true;
    }
    const codes = new Map<string, string>();
    for (const order of orders) {
      const code = codeOf(order);
      if (code && !text(order.nama_cus)) {
        codes.set(code, text(order.tgl).slice(0, 10));
      }
    }
    setLooked({ ...found });
    const queue = Array.from(codes).filter(([code]) => !(code in found));
    const abort = new AbortController();
    const work = async () => {
      while (queue.length > 0 && !abort.signal.aborted) {
        const [code, date] = queue.shift() as [string, string];
        let name = "";
        try {
          name = await fromCustomers(code, abort.signal);
          if (!name && !official[code]) {
            name = await fromReport(code, date, abort.signal);
          }
        } catch {
          continue; // server terganggu: dicoba lagi pada pembaruan berikutnya
        }
        if (abort.signal.aborted) return;
        found[code] = name;
        if (name) setLooked({ ...found });
      }
    };
    void Promise.all(Array.from({ length: WORKERS }, work));
    return () => abort.abort();
  }, [orders, official, settled]);

  return useCallback(
    (order: any): CustomerName => {
      const code = codeOf(order);
      const accountCount = accountCounts[code] || 0;
      const result = (name: string, source: CustomerName["source"]) => ({
        name: name || code || "-",
        code,
        source,
        accounts: accountCount,
      });
      const data = text(order?.nama_cus) || looked[code] || official[code];
      if (data) return result(data, "data");
      const account = text(order?.nama_pelanggan) || accounts[code] || "";
      if (loading) return result(account, "memuat");
      return result(account, account ? "akun" : "kosong");
    },
    [official, accounts, accountCounts, looked, loading]
  );
}
