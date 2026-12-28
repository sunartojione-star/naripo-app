import { useEffect } from "react";
import { FiMinus, FiPlus, FiTrash2 } from "react-icons/fi";

export interface CartRow {
  lineId: string;
  kd_br: string;
  nama: string;
  satuan: string;
  harga: number;
  qty: number;
  rasa: string;
}

interface CartItemListProps {
  rows: CartRow[];
  onQtyChange: (lineId: string, qty: number) => void;
  onRasaChange: (lineId: string, rasa: string) => void;
  onAddRasa: (lineId: string) => void;
  onRemove: (lineId: string) => void;
  onQtyDone?: () => void;
  qtyRef?: (lineId: string, el: HTMLInputElement | null) => void;
  rasaRef?: (lineId: string, el: HTMLInputElement | null) => void;
}

const DESKTOP_COLUMNS =
  "lg:grid-cols-[2rem_minmax(0,1fr)_13rem_7rem_11rem_8rem] lg:gap-x-4";

/** Daftar barang keranjang: kartu di HP/tablet, baris berkolom di PC. */
export default function CartItemList({
  rows,
  onQtyChange,
  onRasaChange,
  onAddRasa,
  onRemove,
  onQtyDone,
  qtyRef,
  rasaRef,
}: CartItemListProps) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div
        className={`hidden lg:grid ${DESKTOP_COLUMNS} px-4 py-2.5 bg-slate-100 border-b border-slate-200 text-xs font-semibold text-slate-700`}
      >
        <span className="text-center">No</span>
        <span>Nama Barang</span>
        <span>Varian / Rasa</span>
        <span className="text-right">Harga</span>
        <span className="text-right">Jumlah</span>
        <span className="text-right">Subtotal</span>
      </div>

      <ul className="divide-y divide-slate-200">
        {rows.map((row, idx) => (
          <li
            key={row.lineId}
            data-cart-row
            className={`grid grid-cols-[1.5rem_minmax(0,1fr)_auto] gap-x-2 gap-y-2 p-3 lg:px-4 lg:items-center ${DESKTOP_COLUMNS}`}
          >
            <span className="text-xs text-center tabular-nums text-slate-500 pt-0.5 lg:pt-0">
              {idx + 1}
            </span>

            <div className="col-span-2 lg:col-span-1 min-w-0">
              <p className="font-bold text-slate-800 text-[13px] leading-snug break-words">
                {row.nama}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {row.kd_br} • {row.satuan}
              </p>
            </div>

            <div className="col-start-2 row-start-3 lg:col-start-3 lg:row-start-1 min-w-0">
              <input
                ref={(el) => rasaRef?.(row.lineId, el)}
                type="text"
                maxLength={60}
                value={row.rasa}
                onChange={(e) => onRasaChange(row.lineId, e.target.value)}
                placeholder="Varian..."
                aria-label={`Varian atau rasa ${row.nama}`}
                className="w-full h-9 px-2.5 text-xs text-slate-800 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => onAddRasa(row.lineId)}
                className="mt-1 py-1 inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-600 hover:underline whitespace-nowrap"
              >
                <FiPlus className="w-3 h-3" /> Rasa lain
              </button>
            </div>

            <p className="col-start-2 row-start-2 lg:col-start-4 lg:row-start-1 text-xs tabular-nums text-slate-600 lg:text-right">
              Rp {row.harga.toLocaleString("id-ID")}
            </p>

            <div className="col-start-3 row-start-3 lg:col-start-5 lg:row-start-1 self-start lg:self-center flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => onRemove(row.lineId)}
                aria-label={`Hapus ${row.nama}`}
                title="Hapus"
                className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 active:scale-95 transition"
              >
                <FiTrash2 className="w-[18px] h-[18px]" />
              </button>
              <div className="flex items-center h-9 border border-slate-300 rounded-lg bg-white overflow-hidden">
                <button
                  type="button"
                  disabled={row.qty <= 1}
                  onClick={() => onQtyChange(row.lineId, row.qty - 1)}
                  aria-label="Kurangi jumlah"
                  className="w-8 h-full flex items-center justify-center text-blue-700 hover:bg-slate-100 disabled:text-slate-300"
                >
                  <FiMinus className="w-3.5 h-3.5" />
                </button>
                <input
                  ref={(el) => qtyRef?.(row.lineId, el)}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  enterKeyHint="done"
                  maxLength={4}
                  value={row.qty}
                  aria-label={`Jumlah ${row.nama}`}
                  onFocus={(e) => e.target.select()}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    if (onQtyDone) onQtyDone();
                    else e.currentTarget.blur();
                  }}
                  onChange={(e) =>
                    onQtyChange(
                      row.lineId,
                      parseInt(e.target.value.replace(/\D/g, ""), 10) || 1
                    )
                  }
                  className="w-11 h-full text-center text-sm font-bold tabular-nums text-slate-800 focus:bg-blue-50 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={row.qty >= 9999}
                  onClick={() => onQtyChange(row.lineId, row.qty + 1)}
                  aria-label="Tambah jumlah"
                  className="w-8 h-full flex items-center justify-center text-blue-700 hover:bg-slate-100 disabled:text-slate-300"
                >
                  <FiPlus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <p className="col-start-3 row-start-2 lg:col-start-6 lg:row-start-1 text-right text-[13px] font-bold tabular-nums text-slate-900">
              Rp {(row.harga * row.qty).toLocaleString("id-ID")}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface UndoInfo {
  id: string;
  nama: string;
  undo: () => void;
}

/** Pemberitahuan setelah hapus, dengan tombol Urungkan selama 5 detik. */
export function UndoToast({
  info,
  onClose,
}: {
  info: UndoInfo | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!info) return;
    const timer = setTimeout(onClose, 5000);
    return () => clearTimeout(timer);
  }, [info, onClose]);

  if (!info) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-6 z-50 mx-auto max-w-md bg-slate-900 text-white rounded-xl pl-4 pr-2 py-2 shadow-lg flex items-center justify-between gap-3 text-xs"
    >
      <span className="min-w-0">
        <span className="block font-bold">Barang dihapus</span>
        <span className="block truncate text-slate-300">{info.nama}</span>
      </span>
      <button
        type="button"
        onClick={() => {
          info.undo();
          onClose();
        }}
        className="shrink-0 px-3 py-2 rounded-lg font-bold text-emerald-300 hover:bg-white/10"
      >
        Urungkan
      </button>
    </div>
  );
}

export interface SaveProgress {
  saved: number;
  total: number;
}

/** Menutup layar selama pesanan dikirim supaya isi keranjang tidak berubah. */
export function SavingOverlay({ progress }: { progress: SaveProgress | null }) {
  const percent = progress
    ? Math.round((progress.saved / progress.total) * 100)
    : 0;
  return (
    <div className="fixed inset-0 z-[70] bg-black/60 flex items-center justify-center p-4">
      <div
        role="status"
        className="bg-white rounded-2xl w-full max-w-xs p-5 text-center space-y-3"
      >
        <p className="font-bold text-slate-800 text-sm">Menyimpan pesanan...</p>
        <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-600 transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="text-xs text-slate-600 tabular-nums">
          {progress
            ? `${progress.saved} dari ${progress.total} barang terkirim`
            : "Membuat nomor transaksi"}
        </p>
        <p className="text-[11px] text-slate-500">Jangan tutup halaman ini.</p>
      </div>
    </div>
  );
}
