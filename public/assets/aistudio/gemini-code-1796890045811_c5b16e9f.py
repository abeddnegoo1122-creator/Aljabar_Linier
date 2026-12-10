import yfinance as yf


def simulasi_saham_asli():
    print("=== Kalkulator Simulasi Saham Asli (via Yahoo Finance) ===")

    # 1. Input data dari pengguna
    ticker = (
        input("Masukkan kode ticker saham (contoh: BBCA.JK, TLKM.JK, AAPL): ")
        .strip()
        .upper()
    )

    try:
        deposit_awal = float(input("Masukkan jumlah uang deposit awal (Rp/$): "))
        tahun = int(input("Masukkan jangka waktu historis (tahun): "))
        bulan = int(input("Masukkan tambahan jangka waktu (bulan): "))
    except ValueError:
        print(
            "\nError: Pastikan input nominal dan waktu berupa angka yang valid."
        )
        return

    if deposit_awal <= 0 or tahun < 0 or bulan < 0:
        print(
            "\nError: Deposit harus lebih dari 0, dan jangka waktu tidak boleh negatif."
        )
        return

    total_bulan = (tahun * 12) + bulan
    if total_bulan == 0:
        print("\nError: Jangka waktu minimal adalah 1 bulan.")
        return

    print(
        f"\nMengambil data historis {ticker} selama {total_bulan} bulan terakhir..."
    )

    # 2. Mengambil data harga saham bulanan dari Yahoo Finance
    try:
        saham = yf.Ticker(ticker)
        # Mengambil data histori dengan interval 1 bulan ('1mo')
        hist = saham.history(period=f"{total_bulan}mo", interval="1mo")

        if hist.empty or len(hist) < 2:
            print(
                f"Error: Data saham '{ticker}' tidak ditemukan atau riwayat waktunya terlalu pendek."
            )
            print(
                "Tips: Tambahkan '.JK' di belakang kode saham Indonesia (misal: BBRI.JK)."
            )
            return

    except Exception as e:
        print(f"Terjadi kesalahan saat mengambil data: {e}")
        return

    # 3. Menghitung pergerakan harga asli dari awal hingga akhir periode
    harga_awal = hist["Close"].iloc[0]
    harga_akhir = hist["Close"].iloc[-1]

    # Menghitung jumlah lembar/unit saham yang didapat saat deposit awal
    jumlah_unit = deposit_awal / harga_awal
    nilai_akhir = jumlah_unit * harga_akhir

    # Menghitung selisih dan persentase aktual
    selisih_nominal = nilai_akhir - deposit_awal
    persentase_total = ((harga_akhir - harga_awal) / harga_awal) * 100

    # Menghitung rata-rata pertumbuhan bulanan (CAGR bulanan)
    cagr_bulanan = (((harga_akhir / harga_awal) ** (1 / total_bulan)) - 1) * 100

    # 4. Menampilkan hasil analisis
    print("\n" + "=" * 52)
    print(
        f"Hasil Simulasi Saham: {ticker} ({tahun} Tahun, {bulan} Bulan)"
    )
    print("=" * 52)
    print(f"Harga Saham Awal   : {harga_awal:,.2f}")
    print(f"Harga Saham Akhir  : {harga_akhir:,.2f}")
    print(f"Rata-rata / Bulan  : {cagr_bulanan:+.2f}%")
    print("-" * 52)
    print(f"Modal Deposit Awal : {deposit_awal:,.2f}")
    print(f"Nilai Akhir Saham  : {nilai_akhir:,.2f}")

    if selisih_nominal > 0:
        print("Status             : UNTUNG (Profit)")
        print(f"Nominal Keuntungan : +{selisih_nominal:,.2f}")
        print(f"Persentase Untung  : +{persentase_total:.2f}%")
    elif selisih_nominal < 0:
        print("Status             : RUGI (Loss)")
        print(f"Nominal Kerugian   : -{abs(selisih_nominal):,.2f}")
        print(f"Persentase Rugi    : {persentase_total:.2f}%")
    else:
        print("Status             : IMPAS (Break Even)")
        print("Persentase         : 0.00%")
    print("=" * 52)


if __name__ == "__main__":
    simulasi_saham_asli()