// src/utils/poDetails.ts

export type DetailRow = Record<string, unknown>;

/** Alamat API dan nama kolom rincian: PO biasa atau BS. */
interface DetailSource {
  bulkPath: string;
  readPath: (tran: string) => string;
  tranKey: string;
  numberKey: string;
  codeKey: string;
}

const PO_SOURCE: DetailSource = {
  bulkPath: "/detail-po-plg/bulk",
  readPath: (tran) => `/detail-po-plg?no_tran=${encodeURIComponent(tran)}`,
  tranKey: "no_tran",
  numberKey: "NO_URUT",
  codeKey: "KD_BR",
};

const BS_SOURCE: DetailSource = {
  bulkPath: "/detail-bs-cus/bulk",
  readPath: (tran) => `/BS_Cus/${encodeURIComponent(tran)}/details`,
  tranKey: "kd_tran",
  numberKey: "no_urut",
  codeKey: "kd_bs",
};

/** Ambil kolom tanpa membedakan huruf besar/kecil. */
function pick(row: any, key: string): unknown {
  if (!row || typeof row !== "object") return undefined;
  const found = Object.keys(row).find(
    (name) => name.toLowerCase() === key.toLowerCase()
  );
  return found ? row[found] : undefined;
}

const text = (value: unknown) => String(value ?? "").trim();

// Pesanan besar dikirim bertahap supaya server tidak kehabisan waktu
const BATCH_SIZE = 25;
const MAX_ATTEMPTS = 3;
const REQUEST_TIMEOUT_MS = 90_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Baca JSON tanpa error bila server membalas halaman HTML (mis. 502/504). */
export async function readJsonSafe(res: Response): Promise<any> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

/** Alasan gagal yang bisa dibaca pengguna. */
export function serverErrorMessage(res: Response, json: any, fallback: string) {
  const firstError = json?.errors
    ? Object.values(json.errors as Record<string, unknown>).flat()[0]
    : null;
  return String(
    firstError || json?.message || `${fallback} (kode ${res.status}).`
  );
}

interface SavedRows {
  count: number;
  /** Nomor urut yang tersimpan; null bila server tidak mengirimkannya */
  numbers: number[] | null;
  /** Kode barang yang tersimpan */
  codes: string[];
}

interface SaveDetailsParams {
  apiUrl: string;
  token: string;
  rows: DetailRow[];
  /** Nama barang per baris, untuk pesan error */
  names: string[];
  onProgress?: (saved: number, total: number) => void;
}

/**
 * Simpan rincian pesanan untuk berapa pun jumlah barang.
 *
 * - Lebih dari 25 barang dikirim per 25 baris.
 * - Sebelum mengirim ulang, isi server dicek dulu agar baris tidak dobel.
 * - Bila ada barang yang ditolak, kiriman dipecah sampai barangnya ketemu.
 *
 * Mengembalikan true bila rincian tersimpan lewat lebih dari satu kiriman.
 * Melempar Error bila rincian tidak bisa dipastikan lengkap; pemanggil harus
 * membatalkan atau melaporkan header-nya.
 */
async function saveDetails(
  source: DetailSource,
  { apiUrl, token, rows, names, onProgress }: SaveDetailsParams
): Promise<boolean> {
  const tran = text(rows[0][source.tranKey]);
  const numberOf = (row: DetailRow) => Number(row[source.numberKey]);
  const codeOf = (row: DetailRow) => text(row[source.codeKey]);
  let savedCount = 0;
  let successfulPosts = 0;
  // Terisi bila jumlah dari server terbukti tidak bisa dipakai (daftarnya dibatasi)
  let listIsCapped = false;

  const request = async (path: string, init: RequestInit = {}) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(`${apiUrl}${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      return { res, json: await readJsonSafe(res) };
    } catch {
      return null; // koneksi putus atau waktu habis
    } finally {
      clearTimeout(timer);
    }
  };

  const post = (batch: DetailRow[]) =>
    request(source.bulkPath, {
      method: "POST",
      body: JSON.stringify({ items: batch }),
    });

  const readSaved = async (): Promise<SavedRows | null> => {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const reply = await request(source.readPath(tran));
      if (reply?.res.status === 404) return { count: 0, numbers: [], codes: [] };
      const json = reply?.json;
      const data = json?.data ?? json;
      const list = Array.isArray(data)
        ? data
        : data?.items ?? data?.details ?? data?.barang ?? data?.list;
      if (reply?.res.ok && Array.isArray(list)) {
        const own = list.filter((row: any) => {
          const rowTran = pick(row, source.tranKey);
          return rowTran === undefined || text(rowTran) === tran;
        });
        // "total" tanpa per_page bisa berarti nilai rupiah, jadi diabaikan
        const total = Number(
          json?.pagination?.total ??
            json?.meta?.total ??
            (json?.per_page ? json.total : undefined)
        );
        const numbers = own.map((row: any) =>
          Number(pick(row, source.numberKey))
        );
        return {
          count:
            own.length === list.length && Number.isInteger(total)
              ? Math.max(total, own.length)
              : own.length,
          numbers: numbers.every((n: number) => Number.isInteger(n) && n > 0)
            ? numbers
            : null,
          codes: own.map((row: any) => text(pick(row, source.codeKey))),
        };
      }
      if (attempt < MAX_ATTEMPTS) await sleep(1000 * attempt);
    }
    return null;
  };

  /** Baris yang belum ada di server, atau null bila tidak bisa dipastikan. */
  const findMissing = async (batch: DetailRow[]) => {
    if (listIsCapped) return null;
    const saved = await readSaved();
    if (!saved) return null;
    const extra = saved.count - savedCount;
    if (extra === 0) return batch;
    if (extra === batch.length) return [];
    if (!saved.numbers) return null;
    const existing = new Set(saved.numbers);
    return batch.filter((row) => !existing.has(numberOf(row)));
  };

  const markSaved = (count: number) => {
    savedCount += count;
    onProgress?.(savedCount, rows.length);
  };

  const sendBatch = async (batch: DetailRow[], isSplit = false) => {
    let pending = batch;
    let reason = "";
    let canSplit = false;
    const attempts = isSplit ? 1 : MAX_ATTEMPTS;

    for (let attempt = 1; attempt <= attempts; attempt++) {
      const reply = await post(pending);
      if (reply?.res.ok && reply.json && reply.json.success !== false) {
        successfulPosts += 1;
        markSaved(pending.length);
        return;
      }
      if (reply?.res.status === 401) {
        throw new Error("Sesi login berakhir. Silakan login ulang.");
      }

      reason = reply
        ? serverErrorMessage(reply.res, reply.json, "Server gagal menyimpan rincian")
        : "Koneksi ke server terputus.";
      canSplit = Boolean(reply);
      const isRejected =
        reply &&
        reply.res.status >= 400 &&
        reply.res.status < 500 &&
        ![408, 429].includes(reply.res.status);

      if (!isRejected) await sleep(1000 * attempt);

      const missing = await findMissing(pending);
      if (!missing) throw new Error(reason);
      if (missing.length < pending.length) {
        successfulPosts += 1;
        markSaved(pending.length - missing.length);
        pending = missing;
        if (pending.length === 0) return;
      }
      if (isRejected) break;
    }

    if (!canSplit) throw new Error(reason);
    if (pending.length === 1) {
      throw new Error(
        rows.length === 1
          ? reason
          : `Barang "${names[rows.indexOf(pending[0])]}" (${codeOf(pending[0])}) ditolak server: ${reason}`
      );
    }
    const middle = Math.ceil(pending.length / 2);
    await sendBatch(pending.slice(0, middle), true);
    await sendBatch(pending.slice(middle), true);
  };

  const sendAllAtOnce = async () => {
    const reply = await post(rows);
    if (!reply?.res.ok || !reply.json || reply.json.success === false) {
      throw new Error(
        reply
          ? serverErrorMessage(reply.res, reply.json, "Server gagal menyimpan rincian")
          : "Koneksi ke server terputus."
      );
    }
    savedCount = rows.length;
    onProgress?.(savedCount, rows.length);
  };

  onProgress?.(0, rows.length);

  // Bertahap hanya aman bila isi server bisa dicek
  if (rows.length > BATCH_SIZE && !(await readSaved())) {
    await sendAllAtOnce();
    return false;
  }

  for (let start = 0; start < rows.length; start += BATCH_SIZE) {
    await sendBatch(rows.slice(start, start + BATCH_SIZE));

    // Setelah kiriman kedua, pastikan server menambah baris, bukan menimpanya
    if (start === BATCH_SIZE) {
      const saved = await readSaved();
      if (!saved) {
        throw new Error("Rincian pesanan belum bisa dipastikan lengkap.");
      }
      if (saved.count !== savedCount) {
        const secondCodes = new Set(rows.slice(start, start + BATCH_SIZE).map(codeOf));
        const firstOnlyCodes = new Set(
          rows.slice(0, start).map(codeOf).filter((code) => !secondCodes.has(code))
        );
        const firstBatchKept = saved.codes.some((code) => firstOnlyCodes.has(code));
        if (firstBatchKept) {
          listIsCapped = true;
        } else if (saved.count === savedCount - BATCH_SIZE) {
          // Server menimpa rincian lama: kirim semuanya sekaligus
          await sendAllAtOnce();
          break;
        } else {
          throw new Error("Rincian pesanan belum bisa dipastikan lengkap.");
        }
      }
    }
  }

  // Satu kiriman yang langsung berhasil sudah pasti lengkap
  if (successfulPosts <= 1 && rows.length <= BATCH_SIZE) return false;

  const saved = await readSaved();
  // Nomor urut boleh diatur ulang server, asalkan kode barangnya cocok semua
  const sortedCodes = (codes: string[]) => [...codes].sort().join("|");
  const isDuplicated =
    saved &&
    (saved.count > rows.length ||
      (saved.numbers &&
        new Set(saved.numbers).size < saved.numbers.length &&
        sortedCodes(saved.codes) !== sortedCodes(rows.map(codeOf))));
  if (
    !saved ||
    isDuplicated ||
    (saved.count < rows.length && !listIsCapped)
  ) {
    throw new Error(
      `Rincian pesanan tidak lengkap (${saved?.count ?? "?"} dari ${rows.length} barang).`
    );
  }
  return true;
}

export const savePODetails = (params: SaveDetailsParams) =>
  saveDetails(PO_SOURCE, params);

export const saveBSDetails = (params: SaveDetailsParams) =>
  saveDetails(BS_SOURCE, params);
