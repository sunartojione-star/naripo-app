// src/utils/orderTotal.ts
// Satu rumus harga untuk Keranjang, Order Kasir, dan Laporan PO.

export const parsePrice = (value: unknown): number => {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    return parseFloat(value.replace(/[^0-9.-]+/g, "")) || 0;
  }
  return 0;
};

/** Harga anggota, dibulatkan ke rupiah sebelum dikali jumlah. */
export const productPrice = (product: any): number =>
  Math.round(
    parsePrice(product?.h_anggota || product?.price || product?.hpp)
  );

/** Total pesanan = jumlah subtotal baris yang benar-benar dikirim. */
export const sumLines = (lines: { harga: number; qty: number }[]): number =>
  lines.reduce((sum, line) => sum + line.harga * line.qty, 0);

const toNumber = (value: unknown): number => {
  const number = parseFloat(String(value ?? ""));
  return Number.isFinite(number) ? number : 0;
};

/** Jumlah, harga, dan subtotal satu baris rincian PO dari server. */
export const readPoLine = (row: any) => {
  const qty = toNumber(row?.QTY ?? row?.qty ?? row?.jumlah ?? 1);
  const harga = toNumber(row?.harga ?? row?.price);
  const saved = row?.subtotal ?? row?.total ?? row?.jumlah_harga;
  return { qty, harga, subtotal: saved == null ? qty * harga : toNumber(saved) };
};

/** Total PO dari rincian barangnya. */
export const sumPoLines = (rows: any[]): number =>
  rows.reduce((sum, row) => sum + readPoLine(row).subtotal, 0);

/** Total PO yang tersimpan saat pesanan dibuat. */
export const savedPoTotal = (po: any): number =>
  toNumber(
    po?.total_po ||
      po?.total ||
      po?.TOTAL ||
      po?.grand_total ||
      po?.jumlah ||
      po?.nilai
  );
