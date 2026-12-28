// Ukuran grid & kerangka kartu disamakan dengan ProductCard supaya layar tidak bergeser
export const PRODUCT_GRID_CLASS =
  "w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-3 lg:gap-4";

export default function ProductGridSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div className={PRODUCT_GRID_CLASS} role="status" aria-label="Memuat produk">
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          className="bg-white rounded-xl border border-gray-200 p-2 sm:p-3 animate-pulse"
        >
          <div className="w-full aspect-square bg-gray-100 rounded-lg mb-2" />
          <div className="h-3 w-1/2 bg-gray-100 rounded mb-2" />
          <div className="h-3 w-full bg-gray-100 rounded mb-1.5" />
          <div className="h-3 w-2/3 bg-gray-100 rounded mb-4" />
          <div className="flex items-center justify-between">
            <div className="h-4 w-1/2 bg-gray-100 rounded" />
            <div className="h-9 w-9 bg-gray-100 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}
