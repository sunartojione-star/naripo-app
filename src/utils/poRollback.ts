// src/utils/poRollback.ts

/**
 * Batalkan header PO yang sudah terbentuk tetapi rinciannya gagal disimpan,
 * agar percobaan simpan berikutnya tidak menghasilkan PO dobel.
 * Mengembalikan pesan untuk ditampilkan ke pengguna.
 */
export async function rollbackPO(
  apiUrl: string,
  token: string,
  kdTran: string | number,
  reason: string
): Promise<string> {
  let cancelled = false;
  try {
    const res = await fetch(
      `${apiUrl}/po-note/${encodeURIComponent(String(kdTran))}/abort`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      }
    );
    const json = await res.json().catch(() => null);
    cancelled = res.ok && json?.success !== false;
  } catch (err) {
    console.error("Gagal membatalkan PO:", err);
  }

  return cancelled
    ? `${reason} PO #${kdTran} sudah dibatalkan otomatis, silakan simpan ulang.`
    : `${reason} PO #${kdTran} terlanjur terbentuk dan belum bisa dibatalkan. Jangan kirim ulang dulu, minta Admin mengecek PO #${kdTran}.`;
}
