# Mudzakaroh Maktabah Imam Syatiby — Antigravity Handoff & Sync Guide

## 1. Struktur Paket di Google Drive (`Mudzakaroh_Maktabah_Imam_Syatiby_App`)
- `mudzakaroh_maktabah_imam_syatiby_android.html` — Prototipe Android interaktif penuh (single-file HTML + Tailwind + Lucide + dataset 2 kitab terkompresi gzip+base64).
- `library.json` — Katalog pusat *On-Demand* untuk memuat daftar kitab, kategori, dan tautan unduh `.zip`.
- `ushul_fiqh_app_data_v2.1.zip` (806 KB) — Kitab 1 (*Ushul al-Fiqh*, 7 Modul, 31 Unit, 517 hlm, 258 soal dwibahasa, 441 ayat Al-Qur'an tertashih).
- `taqrib_dar_taarudh_app_data_v2.1.zip` (239 KB) — Kitab 2 (*Taqrib Dar' Ta'arudh al-'Aql wa an-Naql*, 5 Modul, 11 Unit, 163 hlm, 82 soal dwibahasa, 54 ayat Al-Qur'an tertashih).

## 2. Fitur Inti yang Sudah Disepakati
1. **Rak Kitab (Perpustakaan):** Filter kategori (`Ushul Fikih`, `Aqidah`), pencarian, status *On-Demand* / *Tersimpan Offline* (tidak otomatis membuka kitab setelah selesai unduh).
2. **Navigasi Minimalis 2 Tab:** `Perpustakaan` / `Daftar Isi` & `Progres`.
3. **Pembaca Kitab Nyaman:** Mode `Arab | Dwibahasa | Indo`, font `Naskh | Plex | Tajawal`, ukuran huruf `A-/A+`, toggle `Harakat / Gundul`, sorotan ayat `﴿...﴾`, dan **Tanda Baca (Bookmark Halaman)**.
4. **Latihan Pilihan Ganda Arab-First:** Jumlah soal proporsional sesuai kepadatan tiap unit, tombol `ترجمة • Terjemah` per soal & global, pembahasan dwibahasa, serta tombol **Tandai Masalah Soal** (terkumpul di `Progres` + ekspor laporan).
5. **Tema Penuh Aplikasi:** `Terang | Krem | Gelap`.
6. **Autentikasi & Peran:** Panel Login + Daftar Pelajar baru; **Super Admin** menyatu dengan akun Pelajar (`Super Admin • Pelajar`, PIN demo `1443`) dengan kontrol kunci per kitab, per modul, materi unit, dan soal unit secara terpisah + ekspor `access_config.json`.
7. **Auto-Update & Versi Aplikasi:** Tampilan versi (`v2.1.0`) + sakelar Auto-Update + pemeriksaan pembaruan katalog/aplikasi.

## 3. Rekomendasi Konversi ke Android APK di Antigravity
- **Opsi Tercepat (Capacitor + Vite/HTML):** Bungkus UI web responsif ini dengan **Capacitor Android** (`npx cap add android`), sambungkan `library.json` ke URL publik (GitHub Pages / Cloudflare R2 / Drive direct link), simpan `.zip` kitab hasil unduhan di `@capacitor/filesystem`, dan aktifkan `@capgo/capacitor-updater` untuk *OTA Auto-Update* nyata.
- **Opsi Native/Cross-Platform (Flutter):** Gunakan skema JSON yang sama persis (`library.json`, `toc.json`, `units/unit_XX.json`) dengan `sqflite` / `hive` untuk penyimpanan offline + progres lokal/Firebase.

## 4. Alur Sinkronisasi Dua Arah (Antigravity ↔ Gemini)
1. **Dari sini ke Antigravity:** Sinkronkan folder Drive `Mudzakaroh_Maktabah_Imam_Syatiby_App` ke komputer (Google Drive for Desktop di Windows atau `rclone` di Ubuntu PRoot/Termux), lalu buka foldernya di Antigravity.
2. **Dari Antigravity kembali ke sini:** Simpan file hasil edit ke folder Drive yang sama (atau unggah file terbarunya ke chat Gemini), lalu minta: *"Baca versi terbaru dari Drive dan lanjutkan edit..."*.
