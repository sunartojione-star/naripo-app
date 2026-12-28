// src/utils/cartOwner.ts
import { useCartStore } from "@/store/cartStore";
import { useCartStoreBS } from "@/store/cartStoreBS";

export const KASIR_DRAFT_KEY = "naripo_order_kasir_draft";
const CART_OWNER_KEY = "naripo_cart_owner";

const getOwnerId = (user: any): string =>
  String(user?.id || user?.email || user?.username || user?.kd_cus || "")
    .trim()
    .toLowerCase();

/** Catat pemilik keranjang untuk sesi yang sudah login sebelum fitur ini ada. */
export function rememberCartOwner(): void {
  try {
    if (localStorage.getItem(CART_OWNER_KEY)) return;
    const owner = getOwnerId(JSON.parse(localStorage.getItem("user") || "null"));
    if (owner) localStorage.setItem(CART_OWNER_KEY, owner);
  } catch {
    // Data user rusak, akan tercatat saat login berikutnya
  }
}

/**
 * Dipanggil setelah login. Keranjang dan draft kasir dikosongkan hanya jika
 * akunnya berbeda dari pemilik sebelumnya; akun yang sama tetap melanjutkan.
 */
export function claimCartForUser(user: any): void {
  const owner = getOwnerId(user);
  if (!owner) return;
  const previous = localStorage.getItem(CART_OWNER_KEY);
  if (previous && previous !== owner) {
    (useCartStore.getState() as any).clearCart();
    useCartStoreBS.getState().clearCart();
    localStorage.removeItem(KASIR_DRAFT_KEY);
  }
  localStorage.setItem(CART_OWNER_KEY, owner);
}
