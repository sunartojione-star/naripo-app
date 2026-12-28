// Sambungan ke backend cabang kadang putus sesaat (502/503/504).
const TEMPORARY = [502, 503, 504];
const WAITS_MS = [700, 2000];

const isAbort = (err: any) => err?.name === "AbortError";

/**
 * fetch khusus MEMBACA data: dicoba ulang bila server putus sesaat.
 * Jangan dipakai untuk menyimpan data, karena bisa tersimpan dua kali.
 */
export async function fetchRetry(
  url: string,
  init: Omit<RequestInit, "method" | "body"> = {}
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const last = attempt >= WAITS_MS.length;
    try {
      const res = await fetch(url, init);
      if (last || !TEMPORARY.includes(res.status)) return res;
    } catch (err) {
      if (last || isAbort(err) || init.signal?.aborted) throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, WAITS_MS[attempt]));
    if (init.signal?.aborted) {
      throw new DOMException("Dibatalkan", "AbortError");
    }
  }
}

export const loadErrorMessage = (status: number): string =>
  TEMPORARY.includes(status)
    ? "Server cabang sedang tidak bisa dihubungi. Coba lagi sebentar."
    : `Data gagal dimuat dari server (${status}).`;
