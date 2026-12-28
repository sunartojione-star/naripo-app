// src/utils/fakturMatch.ts
// Mencocokkan barang PO dengan isi faktur asli customer.

export interface InvoiceItems {
  tgl: string;
  items: any[];
}

export interface InvoiceResult {
  invoices: InvoiceItems[];
  /** Bagian yang gagal dibaca; bila > 0 daftar barang kosong bisa berlebih */
  failed: number;
}

const DETAIL_CONCURRENCY = 6;
const LIST_PER_PAGE = 100;

export const normalizeKey = (val: unknown): string =>
  String(val || "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();

const toQty = (val: unknown): number => {
  const num = Number(val);
  return Number.isFinite(num) ? num : 0;
};

/** Jalankan tugas paralel dengan batas, supaya server tidak dibanjiri. */
export async function mapLimit<T, R>(
  list: T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(list.length);
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const index = next++;
      results[index] = await task(list[index], index);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, list.length) }, worker)
  );
  return results;
}

async function getJson(url: string, token: string, signal?: AbortSignal) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        signal,
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      });
      if (res.ok) return await res.json();
      if (res.status < 500 && res.status !== 429) return null;
    } catch {
      if (signal?.aborted) return null;
    }
  }
  return null;
}

/**
 * Ambil isi semua faktur customer pada rentang tanggal.
 * `cache` menyimpan rincian faktur hari-hari sebelumnya agar tidak diambil ulang.
 */
export async function fetchInvoices(params: {
  apiUrl: string;
  token: string;
  kodeCus: string;
  from: string;
  to: string;
  today: string;
  cache: Map<string, any[]>;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}): Promise<InvoiceResult> {
  const { apiUrl, token, kodeCus, from, to, today, cache, signal, onProgress } =
    params;
  let failed = 0;

  const loadPage = (page: number) => {
    const query = new URLSearchParams({
      page: String(page),
      per_page: String(LIST_PER_PAGE),
    });
    if (from) query.set("tgl_mulai", from);
    if (to) query.set("tgl_akhir", to);
    return getJson(`${apiUrl}/faktur-saya?${query.toString()}`, token, signal);
  };
  const listOf = (json: any): any[] =>
    Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];

  const first = await loadPage(1);
  if (!first) return { invoices: [], failed: 1 };
  const lastPage = Number(first?.last_page ?? 1) || 1;
  const restPages = await mapLimit(
    Array.from({ length: Math.max(0, lastPage - 1) }, (_, i) => i + 2),
    DETAIL_CONCURRENCY,
    async (page) => {
      const json = await loadPage(page);
      if (!json) failed += 1;
      return listOf(json);
    }
  );

  const byNumber = new Map<string, any>();
  for (const inv of [listOf(first), ...restPages].flat()) {
    const noJual = String(inv?.no_jual || "").trim();
    const invCus = normalizeKey(inv?.kd_cus);
    if (noJual && (!invCus || invCus === normalizeKey(kodeCus))) {
      byNumber.set(noJual, inv);
    }
  }

  const entries = Array.from(byNumber.entries());
  let done = 0;
  onProgress?.(0, entries.length);
  const invoices = await mapLimit(
    entries,
    DETAIL_CONCURRENCY,
    async ([noJual, inv]) => {
      const tgl = String(inv?.tgl_jual || "").trim().slice(0, 10);
      let items = cache.get(noJual);
      if (!items) {
        const json = await getJson(
          `${apiUrl}/faktur-saya/${encodeURIComponent(noJual)}/detail`,
          token,
          signal
        );
        const list = json?.items ?? json?.data ?? json;
        if (Array.isArray(list)) {
          items = list;
          // Faktur hari ini masih bisa berubah
          if (tgl && tgl < today) cache.set(noJual, list);
        } else {
          failed += 1;
          items = [];
        }
      }
      done += 1;
      onProgress?.(done, entries.length);
      return { tgl, items };
    }
  );

  return { invoices, failed };
}

/**
 * Kurangi barang PO dengan jumlah di faktur asli. Jumlah satu barang dibagi
 * ke barisnya masing-masing, tidak dihitung penuh berulang kali.
 */
export function matchWithInvoices<T extends Record<string, any>>(
  rows: T[],
  invoices: InvoiceItems[]
): { rows: T[]; completedCount: number } {
  const byCode = new Map<string, { qty: number; tgl: string }>();
  const byName = new Map<string, { qty: number; tgl: string }>();
  const add = (map: typeof byCode, key: string, qty: number, tgl: string) => {
    if (!key) return;
    const entry = map.get(key);
    if (entry) entry.qty += qty;
    else map.set(key, { qty, tgl });
  };

  for (const { tgl, items } of invoices) {
    for (const item of items) {
      const qty = toQty(item?.qty);
      if (qty <= 0) continue; // retur tidak membatalkan pengiriman
      add(byCode, normalizeKey(item?.kd_br), qty, tgl);
      add(byName, normalizeKey(item?.nama_br), qty, tgl);
    }
  }

  const used = new Map<string, number>();
  let completedCount = 0;
  const result: T[] = [];

  for (const row of rows) {
    const code = normalizeKey(row.kd_br);
    const name = normalizeKey(row.nama_brg);
    const key = code || name;
    const byCodeEntry = byCode.get(code);
    const byNameEntry = byName.get(name);
    const sent = Math.max(byCodeEntry?.qty || 0, byNameEntry?.qty || 0);
    const remaining = Math.max(0, sent - (used.get(key) || 0));

    const ordered = toQty(row.total_qty_po);
    const reported = toQty(row.total_qty_jual);
    const delivered = Math.max(reported, Math.min(ordered, remaining));
    used.set(key, (used.get(key) || 0) + delivered);

    const missing = Math.max(0, ordered - delivered);
    if (missing <= 0) {
      completedCount += 1;
      continue;
    }
    const tgl =
      delivered > 0 ? byCodeEntry?.tgl || byNameEntry?.tgl || null : null;
    result.push({
      ...row,
      total_qty_jual: delivered,
      qty_kosong: missing,
      tgl_jual_awal: row.tgl_jual_awal || tgl,
      tgl_jual_akhir: row.tgl_jual_akhir || tgl,
    });
  }

  return { rows: result, completedCount };
}
