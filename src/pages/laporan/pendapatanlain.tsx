import RekapTransaksi from "@/components/RekapTransaksi";

export default function PendapatanLainPage() {
  return (
    <RekapTransaksi
      title="Pendapatan Lain"
      noun="Pendapatan"
      endpoint="/rekap-pendapatan"
      green
    />
  );
}
