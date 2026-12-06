# Panduan Ringkasan Audio Bahasa Arab per Sub-bab (Google Drive)

> **Folder Resmi Aktif (`203/203 sub-bab` sudah terhubung otomatis sejak v2.1.12):**
> https://drive.google.com/drive/folders/15FPFDm5wB0s1NcZh5GDMOJGZpeJ0f3nh (`Audio_Ringkasan_Subbab`)
>
> Seluruh **203 audio** (9 paket `.zip` untuk *Ushul al-Fiqh* dan *Taqrib Dar' Ta'arudh*) sudah terdaftar di `public/data/audio_manifest.json`, aset Android, dan backend PHP (`action=stream_pack_audio` & `action=audio_pack`). Panduan di bawah tetap berguna bila Super Admin ingin mengganti audio sub-bab tertentu (override) atau menambahkan audio kitab baru.

---

## 1. Struktur Folder Google Drive (`mazharhajid@gmail.com`)

1. Buat satu folder utama di Google Drive, misalnya:
   `Mudzakaroh Audio Ringkasan`
2. Klik kanan folder → **Share / Bagikan** → **General access**:
   - Ubah menjadi **Anyone with the link** (*Siapa saja yang memiliki link*)
   - Peran: **Viewer** (*Pelihat*)
3. (Opsional) Anda dapat membuat subfolder per kitab agar rapi:
   - `ushul_fiqh_sulami/`
   - `taqrib_dar_taarudh/`
   - *(atau langsung menaruh semua file di folder utama)*
4. Catat **Folder ID** dari URL browser:
   `https://drive.google.com/drive/folders/<FOLDER_ID_INI>`

---

## 2. Format Penamaan File Audio

Format yang disarankan (berlaku baik di folder utama maupun di dalam subfolder):

```text
{book_id}__{unit_id}__s{nomor_subbab_2_digit}.mp3
```

- Nomor sub-bab memakai penomoran **1-based** (`s01` = sub-bab pertama / indeks `0`, `s02` = sub-bab kedua / indeks `1`, dst.).
- Format audio yang didukung: **`.mp3`** (disarankan, ukuran kecil & kompatibel penuh Web + Android), `.m4a`, `.wav`, `.ogg`, `.aac`, `.opus`.
- Lihat daftar lengkap **203 nama file sub-bab** pada [daftar_nama_file_subbab.md](./daftar_nama_file_subbab.md).

### Contoh
- `ushul_fiqh_sulami__unit_01__s01.mp3`
- `ushul_fiqh_sulami__unit_01__s02.mp3`
- `taqrib_dar_taarudh__unit_01__s01.mp3`

### Bonus: Teks Ringkasan Arab Opsional (Sidecar `.txt`)
Jika ingin menampilkan teks ringkasan Arab (النص) yang bisa dibuka di bawah pemutar audio, cukup unggah file `.txt` (UTF-8) dengan nama yang sama persis di samping audionya, misalnya:
- `ushul_fiqh_sulami__unit_01__s01.mp3`
- `ushul_fiqh_sulami__unit_01__s01.txt`

Skrip Apps Script akan otomatis membaca isi `.txt` tersebut ke kolom `summaryTextAr`.

---

## 3. Membuat Audio Bahasa Arab via Gemini / Google AI Studio

1. Siapkan ringkasan bahasa Arab fusha untuk sub-bab yang diinginkan (disarankan berharakat agar pelafalan tajam & jelas, durasi ideal 1–3 menit).
2. Buat audionya di **Gemini Web** atau **Google AI Studio** (`gemini-3.8-flash-tts` atau model TTS Arab natural yang tersedia).
3. Unduh hasil audio, ganti namanya sesuai [daftar_nama_file_subbab.md](./daftar_nama_file_subbab.md), lalu unggah ke folder Google Drive `mazharhajid@gmail.com`.

---

## 4. Cara Memasang ke Aplikasi (Pilih Salah Satu)

### Cara A — Impor Massal dengan Google Apps Script (Disarankan untuk banyak sub-bab)
1. Buka [https://script.google.com](https://script.google.com) menggunakan akun **`mazharhajid@gmail.com`**.
2. Klik **New Project**, hapus kode bawaan, lalu salin seluruh isi [sync_drive_audio.gs](./sync_drive_audio.gs).
3. Ganti `ROOT_FOLDER_ID` dengan ID folder Google Drive Anda, lalu tekan **Save** (`Ctrl+S`).
4. Pilih fungsi `generateAudioImportManifest` lalu klik **Run** (pada eksekusi pertama, klik *Review Permissions* → izinkan akses Google Drive untuk akun sendiri).
5. Skrip akan otomatis:
   - Memindai semua audio di folder & subfolder,
   - Mengatur izin file menjadi *Anyone with the link — Viewer* (bila belum),
   - Membuat/memperbarui file **`audio_import_manifest.json`** di folder tersebut.
6. Buka `audio_import_manifest.json`, salin seluruh isinya.
7. Buka aplikasi **Mudzakaroh** (Web atau Android) sebagai **Super Admin** → tab **Progres** → panel **Super Admin** → klik **Impor Massal Audio Drive (JSON)** → tempel JSON → klik **Impor & Simpan**.
8. Selesai! Semua pelajar di Web & Android langsung melihat audio baru setelah menyegarkan aplikasi (otomatis ter-cache offline saat diputar).

### Cara B — Pasang Satuan Langsung di Halaman Bacaan
1. Masuk sebagai **Super Admin** di aplikasi Web atau Android.
2. Buka halaman sub-bab yang ingin diberi audio.
3. Klik tombol **Pasang Audio Drive** (atau **Edit** jika sudah ada) di kartu audio di bawah daftar chip sub-bab.
4. Tempel **Link Share Google Drive** (contoh: `https://drive.google.com/file/d/.../view`) atau **File ID**, isi teks ringkasan Arab (opsional), lalu klik **Simpan**.

---

## 5. Catatan Teknis & Troubleshooting

- **Audio tidak bisa diputar?** Pastikan file Google Drive sudah dibagikan sebagai **Anyone with the link — Viewer** (tidak *Restricted*) dan ukurannya tidak melebihi **45 MB** per file.
- **Lebih dari 1 sub-bab dimulai di halaman kitab yang sama?** Pada Reader akan muncul pemilih sub-bab di halaman tersebut, sehingga tiap sub-bab tetap punya audio sendiri sesuai indeks `s01`, `s02`, dst.
- **Menghapus cache offline di perangkat**: Pelajar bisa membuka tab **Progres** → kartu **Cache Audio Ringkasan Offline** → **Hapus Cache**.
