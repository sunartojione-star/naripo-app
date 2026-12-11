import { create } from "zustand";
import { persist } from "zustand/middleware";

export const useCartStore = create()(
  persist(
    (set, get): any => ({
      items: [],

      // Tambah produk ke keranjang (mendukung varian/rasa opsional)
      addToCart: (product: any, quantity = 1, rasa = "") => {
        const currentItems = get().items || [];
        const productId = product.kd_br || product.id;
        const cleanRasa = String(rasa || "").trim();

        const existingIndex = currentItems.findIndex((item: any) => {
          const itemId =
            item.product?.kd_br || item.product?.id || item.kd_br || item.id;
          return itemId === productId;
        });

        if (existingIndex > -1) {
          const updatedItems = [...currentItems];
          const currentItem = updatedItems[existingIndex];
          const currentQty = currentItem.quantity || currentItem.qty || 1;
          const nextRasa =
            cleanRasa !== ""
              ? cleanRasa
              : currentItem.rasa ||
                (currentItem.variant && currentItem.variant !== "-"
                  ? currentItem.variant
                  : "");

          updatedItems[existingIndex] = {
            ...currentItem,
            quantity: currentQty + quantity,
            qty: currentQty + quantity,
            rasa: nextRasa,
            variant: nextRasa || "-",
          };
          set({ items: updatedItems });
        } else {
          set({
            items: [
              ...currentItems,
              {
                product,
                quantity,
                qty: quantity,
                rasa: cleanRasa,
                variant: cleanRasa || "-",
              },
            ],
          });
        }
      },

      // Update Kuantitas
      updateQuantity: (id: string | number, newQty: number) => {
        const currentItems = get().items || [];
        const updatedItems = currentItems.map((item: any) => {
          const itemId =
            item.product?.kd_br || item.product?.id || item.kd_br || item.id;
          if (itemId === id) {
            return { ...item, quantity: newQty, qty: newQty };
          }
          return item;
        });
        set({ items: updatedItems });
      },

      // Update Varian Rasa
      updateVariant: (id: string | number, variant: string) => {
        const currentItems = get().items || [];
        const updatedItems = currentItems.map((item: any) => {
          const itemId =
            item.product?.kd_br || item.product?.id || item.kd_br || item.id;
          if (itemId === id) {
            return {
              ...item,
              variant: variant || "-",
              rasa: variant,
            };
          }
          return item;
        });
        set({ items: updatedItems });
      },

      // Hapus Produk
      removeFromCart: (id: string | number) => {
        const currentItems = get().items || [];
        const updatedItems = currentItems.filter((item: any) => {
          const itemId =
            item.product?.kd_br || item.product?.id || item.kd_br || item.id;
          return itemId !== id;
        });
        set({ items: updatedItems });
      },

      getItemCount: () => {
        const items = get().items || [];
        return items.reduce(
          (acc: number, item: any) => acc + (item.quantity || item.qty || 1),
          0,
        );
      },

      clearCart: () => set({ items: [] }),
    }),
    {
      name: "cart-storage",
    },
  ),
);