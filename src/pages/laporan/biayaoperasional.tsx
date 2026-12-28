import RekapTransaksi from "@/components/RekapTransaksi";

export default function BiayaOperasionalPage() {
  return (
    <RekapTransaksi
      title="Biaya Operasional"
      noun="Biaya"
      endpoint="/rekap-biaya"
    />
  );
}
