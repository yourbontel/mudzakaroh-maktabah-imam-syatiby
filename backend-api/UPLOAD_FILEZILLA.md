# Panduan Upload Backend ke elmumtaz.web-id.id via FileZilla

Folder `mudzakaroh-api/` ini dirancang **100% terisolasi** agar **tidak menimpa atau merusak data website lain** yang sudah ada di hosting Anda.

## Langkah Upload via FileZilla (2 Menit)
1. Buka **FileZilla** dan login ke FTP hosting `elmumtaz.web-id.id`.
2. Di panel kanan (Server), masuk ke folder web root Anda (biasanya `public_html/` atau `htdocs/`).
3. **Drag-and-drop** seluruh folder `mudzakaroh-api/` dari komputer Anda ke dalam `public_html/` sehingga posisinya menjadi:
   `public_html/mudzakaroh-api/`
4. Pastikan folder `public_html/mudzakaroh-api/storage/` memiliki izin tulis PHP (biasanya otomatis `755`).
5. Uji di browser dengan membuka:
   `https://elmumtaz.web-id.id/mudzakaroh-api/index.php?action=health`
   Jika muncul JSON `{"ok":true,"service":"mudzakaroh-maktabah-api",...}`, API sudah aktif!

## Opsi Database (Pilih Salah Satu)
- **Mode Default (SQLite — Nol Risiko & Langsung Jalan):**
  Tidak perlu ubah apa pun. Data tersimpan aman di `mudzakaroh-api/storage/mudzakaroh.sqlite` (diblokir dari akses browser via `.htaccess`) dan sama sekali tidak menyentuh database MySQL website lain.
- **Mode MySQL (Jika ingin memakai MySQL cPanel):**
  1. Buat database MySQL baru di cPanel (atau pakai database yang sudah ada — seluruh tabel memakai prefix `mudzakaroh_` sehingga tidak bentrok).
  2. Edit `mudzakaroh-api/config.php`: ubah `'driver' => 'mysql'` lalu isi `dbname`, `username`, dan `password`.
  3. Tabel (`mudzakaroh_users`, `mudzakaroh_sessions`, `mudzakaroh_progress`, `mudzakaroh_access_config`) akan dibuat otomatis saat API pertama kali diakses (atau Anda bisa import `schema.sql` lewat phpMyAdmin).

## Keamanan Penting
- Segera ubah nilai `'admin_pin' => '1443'` di `mudzakaroh-api/config.php` menjadi PIN khusus pengurus Anda setelah selesai uji coba.
