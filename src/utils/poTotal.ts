// src/utils/poTotal.ts
import { savedPoTotal } from "@/utils/orderTotal";

const WAIT_MS = 30_000;
const ATTEMPTS = 3;

/**
 * KPB untuk disimpan. Program VB error bila kolom ini NULL, jadi:
 * - tidak ikut di balasan server (daftar /po-note): undefined, sehingga tidak
 *   dikirim dan isi di server tidak berubah;
 * - kosong di server: diisi nama admin, sama seperti saat PO dibuat.
 */
const kpbToSave = (po: any): string | null | undefined => {
  if (po.kpb === undefined) return undefined;
  return String(po.kpb ?? "").trim() || po.nama_adm || null;
};

/** Isi lengkap untuk PUT /po-note/{no}, supaya kolom lain tidak terhapus. */
export const poUpdatePayload = (po: any) => ({
  tgl: String(po.tgl || "").slice(0, 10),
  kd_cus: String(po.kd_cus || ""),
  jam: po.jam ?? null,
  nama_adm: po.nama_adm ?? null,
  kpb: kpbToSave(po),
  ket: po.ket ?? null,
  status: po.status,
  total_po: po.total_po == null ? null : Number(po.total_po),
  jenis: po.jenis ?? null,
});

/**
 * Samakan total PO di server dengan total pesanan.
 *
 * Server menghitung total dari satu kiriman barang saja, jadi pesanan yang
 * dikirim bertahap bisa tersimpan dengan total kiriman terakhir.
 *
 * Tidak pernah melempar Error karena barangnya sudah tersimpan; false berarti
 * total di server belum bisa dipastikan sama.
 */
export async function syncPoTotal({
  apiUrl,
  token,
  noTran,
  kdCus,
  total,
}: {
  apiUrl: string;
  token: string;
  noTran: string | number;
  kdCus: string;
  total: number;
}): Promise<boolean> {
  const request = async (path: string, body?: unknown) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), WAIT_MS);
    try {
      const res = await fetch(`${apiUrl}${path}`, {
        method: body ? "PUT" : "GET",
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      const json = await res.json().catch(() => null);
      return res.ok && json?.success !== false ? json : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  const readHeader = async () => {
    const json = await request(`/po-note?kd_cus=${encodeURIComponent(kdCus)}`);
    const rows = [json, json?.data, json?.data?.data].find(Array.isArray);
    return rows?.find((row: any) => String(row?.no_tran) === String(noTran));
  };
  const isSame = (po: any) => Math.abs(savedPoTotal(po) - total) < 1;

  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const po = await readHeader();
    if (po) {
      if (isSame(po)) return true;
      await request(
        `/po-note/${encodeURIComponent(String(noTran))}`,
        poUpdatePayload({ ...po, total_po: total })
      );
      const saved = await readHeader();
      if (saved && isSame(saved)) return true;
    }
    if (attempt < ATTEMPTS) {
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }
  return false;
}
