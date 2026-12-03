# Panduan Upload Backend ke elmumtaz.web-id.id via FileZilla

Folder `mudzakaroh-api/` ini dirancang **100% terisolasi** agar **tidak menimpa atau merusak data website lain** yang sudah ada di hosting Anda.

## Langkah Upload via FileZilla (2 Menit)
1. Buka **FileZilla** dan login ke FTP hosting `elmumtaz.web-id.id`.
2. Di panel kanan (Server), masuk ke folder web root Anda (biasanya `public_html/` atau `htdocs/`).
3. **Drag-and-drop** folder `mudzakaroh-api/` dari komputer Anda ke dalam `public_html/` sehingga posisinya menjadi:
   `public_html/mudzakaroh-api/`
4. Pastikan folder `public_html/mudzakaroh-api/storage/` memiliki izin tulis PHP (biasanya otomatis `755`).
5. **Hapus file `schema.sql` dari server** setelah selesai setup jika tidak memakai MySQL (atau setelah import via phpMyAdmin).
6. Uji di browser dengan membuka:
   `https://elmumtaz.web-id.id/mudzakaroh-api/index.php?action=health`
   Jika muncul JSON `{"ok":true,"service":"mudzakaroh-maktabah-api",...}`, API sudah aktif!

## Opsi Database (Pilih Salah Satu)
- **Mode Default (SQLite — Nol Risiko & Langsung Jalan):**
  Tidak perlu ubah apa pun. Data tersimpan di `mudzakaroh-api/storage/mudzakaroh.sqlite` (diblokir dari akses browser via `.htaccess`) dan sama sekali tidak menyentuh database MySQL website lain.
- **Mode MySQL (Jika ingin memakai MySQL cPanel):**
  1. Buat database MySQL baru di cPanel (atau pakai database yang sudah ada — seluruh tabel memakai prefix `mudzakaroh_` sehingga tidak bentrok).
  2. Edit `mudzakaroh-api/config.php`: ubah `'driver' => 'mysql'` lalu isi `dbname`, `username`, dan `password`.
  3. Tabel (`mudzakaroh_users`, `mudzakaroh_sessions`, `mudzakaroh_progress`, `mudzakaroh_access_config`, `mudzakaroh_settings`, `mudzakaroh_rate_limits`) akan dibuat otomatis saat API pertama kali diakses (atau Anda bisa import `schema.sql` lewat phpMyAdmin).

## Keamanan Penting
- Tidak ada PIN bawaan di `config.php`. Jika Anda baru pertama kali deploy (database masih kosong), buat hash sandi Super Admin via PHP:
  `php -r "echo password_hash('SANDI_KUAT_ANDA', PASSWORD_DEFAULT);"`
  lalu isi ke `'admin_pin_hash'` di `mudzakaroh-api/config.php`.
- Jika Anda sudah pernah mengganti sandi Super Admin sebelumnya melalui aplikasi, hash tersebut sudah tersimpan di tabel `mudzakaroh_settings` (`admin_pin_hash`) dan akan tetap aktif.
- Untuk perlindungan ekstra pada shared hosting/Nginx, pindahkan `sqlite_path` ke luar `public_html/` dan pastikan `config.php` tidak dapat diakses publik.
- Setelah mengunggah pembaruan keamanan ini, token sesi lama akan direset otomatis sehingga pengguna diminta login ulang satu kali.
