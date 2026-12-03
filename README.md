# Mudzakaroh Maktabah Imam Syatiby

Aplikasi pembelajaran kitab Islam klasik berbasis **Web / PWA (Vite + TypeScript + Tailwind CSS)** dan **Android Native (Kotlin + Jetpack Compose)** dengan arsitektur unduhan kitab **On-Demand** (seperti Maktabah Syamilah Mobile).

---

## Fitur Utama

- **Arsitektur Kitab On-Demand (`library.json` + `.zip`):**
  - Aplikasi hanya memuat katalog ringan `public/data/library.json` saat dibuka.
  - Paket kitab `.zip` (`toc.json` + `units/unit_XX.json`) diunduh sesuai kebutuhan, diekstrak langsung di perangkat, lalu disimpan offline di **IndexedDB** (Web/PWA) dan penyimpanan internal aplikasi Android (`native-android/`).
  - Penambahan kitab baru di masa depan cukup dengan menambahkan entri pada `library.json` dan mengunggah file `.zip` kitab tanpa build ulang APK.
- **Pembaca Kitab Nyaman:**
  - Teks Arab rata kanan dengan pilihan font `Noto Naskh Arabic`, `IBM Plex Sans Arabic`, dan `Tajawal`.
  - Pengaturan ukuran huruf `A- / A+`, mode `Arab | Dwibahasa | Indo`, serta toggle **Harakat / Gundul** (tetap menjaga harakat ayat Al-Qur'an `﴿...﴾`).
  - Sorotan ayat Al-Qur'an, catatan kaki terpisah, lompat sub-bab, penanda kajian, dan **Tanda Baca (Bookmark Halaman)**.
- **Latihan Pilihan Ganda Arab-First:**
  - Terintegrasi sebagai tab `Materi | Latihan` di bagian atas tiap unit.
  - Tombol `ترجمة • Terjemah` per soal maupun global, pembahasan dwibahasa, serta tombol **Tandai Masalah Soal** dengan ekspor/salin laporan di tab **Progres**.
- **3 Tema Penuh:** **Terang | Krem | Gelap** di seluruh layar.
- **Portal Masuk & Super Admin (Wajib Online):**
  - Autentikasi pelajar dan Super Admin diverifikasi langsung oleh backend API (`backend-api/mudzakaroh-api/`) dengan token terenkripsi (`AndroidKeyStore` di Android Native).
  - Setelah masuk, kitab yang sudah diunduh tetap dapat dibaca dan dilatih secara offline.

---

## Struktur Proyek

```text
├── public/
│   ├── manifest.json            # Konfigurasi PWA
│   ├── version.json             # Manifest versi
│   ├── icons/icon.svg           # Ikon aplikasi
│   └── data/                    # Katalog library.json & paket kitab .zip
├── src/                         # Aplikasi Web / PWA (Vite + TypeScript)
├── native-android/              # Aplikasi Android Native (Kotlin + Jetpack Compose)
├── backend-api/mudzakaroh-api/  # Backend API PHP (SQLite / MySQL)
└── .github/workflows/           # CI/CD Build & Release APK
```

---

## Pengembangan Web & Deploy (GitHub Pages / Vercel)

```bash
# 1. Install dependensi
npm install

# 2. Jalankan server pengembangan lokal
npm run dev

# 3. Build produksi (output di folder dist/)
npm run build
```

> **Konfigurasi Katalog Remote (Opsional):**  
> Jika menghosting `library.json` dan `version.json` di domain lain yang diizinkan, atur variabel lingkungan sebelum build:
> ```bash
> VITE_USE_REMOTE_ON_WEB=true
> VITE_LIBRARY_URL=https://domain-anda.com/data/library.json
> VITE_VERSION_URL=https://domain-anda.com/version.json
> ```

---

## Panduan Build Android APK via GitHub Actions (`native-android/`)

Proyek ini dilengkapi workflow otomatis di `.github/workflows/build-apk.yml`:

1. Tambahkan 4 *Repository Secrets* di **Settings → Secrets and variables → Actions** agar APK rilis dapat ditandatangani dan **menimpa versi lama saat update**:
   - `ANDROID_KEYSTORE_BASE64`: isi file `.jks` yang sudah di-encode base64 (`base64 -w0 mudzakaroh-release.jks`)
   - `ANDROID_KEYSTORE_PASSWORD`: password keystore
   - `ANDROID_KEY_ALIAS`: alias key (mis. `mudzakaroh`)
   - `ANDROID_KEY_PASSWORD`: password key alias
2. Push tag versi baru (mis. `git tag v2.1.8 && git push origin v2.1.8`) atau perbarui `public/version.json` pada `main` untuk menerbitkan GitHub Release berisi **Signed Release APK**.

---

## Panduan Build Android APK Secara Lokal (`native-android/`)

```bash
cd native-android
./gradlew assembleDebug
# Untuk build release bertanda tangan (atur ANDROID_KEYSTORE_* env vars):
./gradlew assembleRelease
```
