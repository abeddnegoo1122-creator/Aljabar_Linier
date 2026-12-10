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
3. Vercel akan membaca `vercel.json` secara otomatis (`npm run build`, output `dist`, dan API serverless `/api/index.ts`).
4. Klik **Deploy**. Tidak ada environment variable wajib karena data pasar diambil langsung oleh serverless API.
