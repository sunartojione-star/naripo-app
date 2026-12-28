import { create } from "zustand";
import { persist } from "zustand/middleware";

const getProductId = (item: any): string =>
  String(
    item.product?.kd_br || item.product?.id || item.kd_br || item.id || "",
  ).trim();

const getRasa = (item: any): string =>
  String(
    item.rasa || (item.variant && item.variant !== "-" ? item.variant : ""),
  ).trim();

const sameRasa = (a: string, b: string): boolean =>
  a.toLowerCase() === b.toLowerCase();

export const createLineId = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const useCartStore = create()(
  persist(
    (set, get): any => ({
      items: [],
      catatan: "",

      setCatatan: (catatan: string) => set({ catatan }),

      // Satu baris keranjang = satu barang + satu varian/rasa.
      // Barang sama dengan rasa berbeda menjadi baris terpisah.
      addToCart: (product: any, quantity = 1, rasa = "") => {
        const currentItems = get().items || [];
        const productId = getProductId(product);
        const cleanRasa = String(rasa || product.rasa || "").trim();

        const existingIndex = currentItems.findIndex(
          (item: any) =>
            getProductId(item) === productId &&
            sameRasa(getRasa(item), cleanRasa),
        );

        if (existingIndex > -1) {
          const updatedItems = [...currentItems];
          const currentItem = updatedItems[existingIndex];
          const nextQty =
            (currentItem.quantity || currentItem.qty || 1) + quantity;

          updatedItems[existingIndex] = {
            ...currentItem,
            quantity: nextQty,
            qty: nextQty,
          };
          set({ items: updatedItems });
        } else {
          set({
            items: [
              ...currentItems,
              {
                lineId: createLineId(),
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
      updateQuantity: (lineId: string, newQty: number) => {
        set({
          items: (get().items || []).map((item: any) =>
            item.lineId === lineId
              ? { ...item, quantity: newQty, qty: newQty }
              : item,
          ),
        });
      },

      // Update Varian Rasa
      updateVariant: (lineId: string, variant: string) => {
        set({
          items: (get().items || []).map((item: any) =>
            item.lineId === lineId
              ? { ...item, variant: variant || "-", rasa: variant }
              : item,
          ),
        });
      },

      // Hapus Baris
      removeFromCart: (lineId: string) => {
        set({
          items: (get().items || []).filter(
            (item: any) => item.lineId !== lineId,
          ),
        });
      },

      // Kembalikan baris yang baru dihapus ke posisi semula
      restoreItem: (item: any, index: number) => {
        const items = [...(get().items || [])];
        if (items.some((row: any) => row.lineId === item.lineId)) return;
        items.splice(index, 0, item);
        set({ items });
      },

      // Baris baru untuk barang yang sama dengan rasa berbeda
      addVariantLine: (lineId: string): string => {
        const newLineId = createLineId();
        set({
          items: (get().items || []).flatMap((item: any) =>
            item.lineId === lineId
              ? [
                  item,
                  {
                    ...item,
                    lineId: newLineId,
                    quantity: 1,
                    qty: 1,
                    rasa: "",
                    variant: "-",
                  },
                ]
              : [item],
          ),
        });
        return newLineId;
      },

      getItemCount: () => {
        const items = get().items || [];
        return items.reduce(
          (acc: number, item: any) => acc + (item.quantity || item.qty || 1),
          0,
        );
      },

      clearCart: () => set({ items: [], catatan: "" }),
    }),
    {
      name: "cart-storage",
      version: 1,
      // Keranjang lama belum punya lineId per baris
      migrate: (persisted: any) => ({
        ...persisted,
        items: (persisted?.items || []).map((item: any) => ({
          ...item,
          rasa: getRasa(item),
          lineId: item.lineId || createLineId(),
        })),
      }),
    },
  ),
);