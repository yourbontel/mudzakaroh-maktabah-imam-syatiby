# Mudzakaroh Maktabah Imam Syatiby

Aplikasi pembelajaran kitab Islam klasik berbasis **Vite + TypeScript + Tailwind CSS + Capacitor Android** dengan arsitektur unduhan kitab **On-Demand** (seperti Maktabah Syamilah Mobile).

---

## Fitur Utama

- **Arsitektur Kitab On-Demand (`library.json` + `.zip`):**
  - Aplikasi hanya memuat katalog ringan `public/data/library.json` saat dibuka.
  - Paket kitab `.zip` (`toc.json` + `units/unit_XX.json`) diunduh sesuai kebutuhan, diekstrak langsung di perangkat dengan `JSZip`, lalu disimpan offline di **IndexedDB** (Web/PWA) dan **`@capacitor/filesystem`** (Android).
  - Setelah selesai diunduh, kartu kitab berubah menjadi **Tersimpan Offline** + tombol **Buka Kitab** tanpa memaksa berpindah halaman.
  - Penambahan kitab baru di masa depan cukup dengan menambahkan entri pada `library.json` dan mengunggah file `.zip` kitab tanpa build ulang APK.
- **Pembaca Kitab Nyaman:**
  - Teks Arab rata kanan dengan pilihan font `Noto Naskh Arabic`, `IBM Plex Sans Arabic`, dan `Tajawal`.
  - Pengaturan ukuran huruf `A- / A+`, mode `Arab | Dwibahasa | Indo`, serta toggle **Harakat / Gundul** (tetap menjaga harakat ayat Al-Qur'an `﴿...﴾`).
  - Sorotan ayat Al-Qur'an, catatan kaki terpisah, lompat sub-bab, dan **Tanda Baca (Bookmark Halaman)**.
- **Latihan Pilihan Ganda Arab-First:**
  - Terintegrasi sebagai tab `Materi | Latihan` di bagian atas tiap unit.
  - Tombol `ترجمة • Terjemah` per soal maupun global, pembahasan dwibahasa, serta tombol **Tandai Masalah Soal** dengan ekspor/salin laporan di tab **Progres**.
- **3 Tema Penuh:** **Terang | Krem | Gelap** di seluruh layar.
- **Portal Masuk & Super Admin (`Super Admin • Pelajar`):**
  - Mendukung masuk/daftar pelajar baru serta mode `Super Admin` (PIN demo: `1443`) untuk mengunci/membuka akses per kitab, per modul, materi unit, dan soal unit secara terpisah + ekspor `access_config.json`.
- **Versi & Auto-Update:**
  - Menampilkan versi aplikasi (`v2.1.0`) serta dukungan pemeriksaan `version.json` dan pembaruan OTA melalui `@capgo/capacitor-updater`.

---

## Struktur Proyek

```text
├── public/
│   ├── manifest.json            # Konfigurasi PWA
│   ├── version.json             # Manifest versi & OTA bundle
│   ├── icons/icon.svg           # Ikon aplikasi
│   └── data/
│       ├── library.json         # Katalog pusat kitab On-Demand
│       ├── ushul_fiqh_app_data_v2.1.zip
│       └── taqrib_dar_taarudh_app_data_v2.1.zip
├── src/
│   ├── main.ts                  # Entry point & binding aksi UI
│   ├── styles/app.css           # Tailwind + tema Terang/Krem/Gelap
│   ├── types/library.ts         # Tipe data katalog, kitab, unit, & state
│   ├── state/store.ts           # State manajemen & persistensi progres
│   ├── services/
│   │   ├── bookStorage.ts       # Penyimpanan offline IndexedDB & @capacitor/filesystem
│   │   ├── libraryService.ts    # Fetch katalog & ekstraksi .zip via JSZip
│   │   └── updaterService.ts    # Cek version.json & OTA @capgo/capacitor-updater
│   ├── utils/formatters.ts      # Pemformatan teks Arab, harakat/gundul, & angka Arab
│   └── ui/                      # Komponen layar (Login, Rak Kitab, Daftar Isi, Pembaca, Kuis, Progres)
├── capacitor.config.ts          # appId: id.imamsyatiby.mudzakaroh
├── vite.config.ts
└── package.json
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
> Jika Anda menghosting `library.json` dan `version.json` di CDN/GitHub Pages/Cloudflare R2 terpisah agar APK Android dapat mengambil kitab baru tanpa build ulang, atur variabel lingkungan sebelum build:
> ```bash
> VITE_LIBRARY_URL=https://domain-anda.com/data/library.json
> VITE_VERSION_URL=https://domain-anda.com/version.json
> ```

---

## Panduan Build Android APK via GitHub Actions (Tanpa Install Android SDK)

Proyek ini sudah dilengkapi workflow otomatis di `.github/workflows/build-apk.yml`:

1. **Push proyek ke GitHub** (branch `main` atau `master`):
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Mudzakaroh Maktabah Imam Syatiby v2.1.0"
   git branch -M main
   git remote add origin https://github.com/<username>/<repo>.git
   git push -u origin main
   ```
2. Buka tab **Actions** di repository GitHub Anda → pilih workflow **Build Android APK** → unduh file APK pada bagian **Artifacts** (`mudzakaroh-syatiby-debug.apk`).
3. **(Opsional) Build Release APK Bertanda Tangan di GitHub:**
   Tambahkan 4 *Repository Secrets* di **Settings → Secrets and variables → Actions** agar APK rilis bisa ditandatangani dan **menimpa versi lama saat update**:
   - `ANDROID_KEYSTORE_BASE64`: isi file `.jks` yang sudah di-encode base64 (`base64 -w0 mudzakaroh-release.jks`)
   - `ANDROID_KEYSTORE_PASSWORD`: password keystore
   - `ANDROID_KEY_ALIAS`: alias key (mis. `mudzakaroh`)
   - `ANDROID_KEY_PASSWORD`: password key alias

   Lalu jalankan **Run workflow** dengan pilihan `release` atau `both`, atau push tag versi (mis. `git tag v2.1.0 && git push origin v2.1.0`) untuk otomatis menerbitkan GitHub Release beserta file `.apk`-nya.

---

## Panduan Build Android APK Secara Lokal (Capacitor)

### 1. Inisialisasi Proyek Android (sekali di awal)
```bash
npm run build
npx cap add android
npx cap sync android
```

### 2. Build APK Debug (untuk pengujian langsung)
```bash
npm run cap:sync
cd android
./gradlew assembleDebug
```
Hasil APK debug berada di:
`android/app/build/outputs/apk/debug/app-debug.apk`

### 3. Build APK Release (untuk distribusi / menimpa versi lama)
Agar APK versi baru **dapat menimpa (update in-place)** versi lama tanpa menghapus data progres & kitab offline santri:
1. Pertahankan **`applicationId`** (`id.imamsyatiby.mudzakaroh`) di `capacitor.config.ts` dan `android/app/build.gradle`.
2. Naikkan **`versionCode`** setiap rilis baru (misalnya `1` → `2` → `3`) dan perbarui `versionName` (misalnya `"2.1.0"` → `"2.2.0"`).
3. Gunakan **file keystore yang sama** untuk menandatangani setiap rilis APK:

```bash
# Buat keystore sekali saja (simpan baik-baik file .jks dan kata sandinya)
keytool -genkey -v -keystore mudzakaroh-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias mudzakaroh

# Build release APK/AAB via Gradle atau Android Studio:
cd android
./gradlew assembleRelease
```

Atau buka langsung di Android Studio dengan:
```bash
npm run cap:open
```
lalu pilih **Build → Generate Signed Bundle / APK**.
