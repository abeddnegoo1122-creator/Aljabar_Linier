# Laju Saham

Kalkulator simulasi investasi saham berbasis data historis dan grafik real-time Yahoo Finance.

## Menjalankan di Lokal

```bash
npm install
npm run dev
```

Aplikasi akan berjalan di `http://localhost:3000`.

## Push ke GitHub

```bash
git init
git add .
git commit -m "Initial commit: Laju Saham"
git branch -M main
git remote add origin https://github.com/<username>/<repo>.git
git push -u origin main
```

## Deploy ke Vercel

1. Masuk ke [Vercel](https://vercel.com) dan pilih **Add New Project**.
2. Impor repositori GitHub Anda.
3. Pastikan di **Project Settings -> Build & Development Settings**:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run vercel-build` (atau `npm run build`)
   - **Output Directory**: `dist`
   - **Root Directory**: kosongkan jika `package.json` dan `vercel.json` berada di root repo (atau arahkan ke subfolder jika Anda mengunggah proyek ke dalam folder).
4. Klik **Deploy**. Tidak ada environment variable wajib karena data pasar diambil langsung oleh serverless API (`/api/index.ts`).

## Menjalankan di Google Colab

Repositori ini sudah dilengkapi notebook `Laju_Saham_Colab.ipynb` dan backend Python `colab_server.py` (berbasis `yfinance` + `Flask`):

1. Buka [Google Colab](https://colab.research.google.com), pilih **File -> Upload notebook** (atau tab **GitHub**), lalu buka `Laju_Saham_Colab.ipynb`.
2. Masukkan URL repositori GitHub Anda di parameter `REPO_URL` pada Sel 1, lalu jalankan Sel 1 untuk menginstal `yfinance`, `flask`, dan membangun frontend (`dist/`).
3. Jalankan Sel 2 untuk menyalakan server dan menampilkan aplikasi grafik real-time langsung di dalam output sel Colab (tanpa perlu ngrok).
