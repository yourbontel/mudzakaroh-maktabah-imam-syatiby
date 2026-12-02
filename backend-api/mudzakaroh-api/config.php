<?php
/**
 * Konfigurasi Backend Mudzakaroh Maktabah Imam Syatiby
 *
 * Aman & terisolasi:
 * - Default menggunakan SQLite di folder storage/ (terproteksi .htaccess) agar
 *   langsung berjalan setelah upload via FileZilla tanpa menyentuh database lain.
 * - Untuk memakai MySQL di cPanel/hosting Anda, ubah 'driver' => 'mysql'
 *   dan isi kredensial database di bawah ini (seluruh tabel memakai prefix mudzakaroh_).
 */

return [
    // Pilihan: 'sqlite' atau 'mysql'
    'driver' => 'sqlite',

    // Lokasi file SQLite (dipakai jika driver === 'sqlite')
    'sqlite_path' => __DIR__ . '/storage/mudzakaroh.sqlite',

    // Kredensial MySQL (dipakai jika driver === 'mysql')
    'mysql' => [
        'host' => '127.0.0.1',
        'port' => 3306,
        'dbname' => 'GANTI_NAMA_DATABASE',
        'username' => 'GANTI_USER_DATABASE',
        'password' => 'GANTI_PASSWORD_DATABASE',
        'charset' => 'utf8mb4',
    ],

    // PIN Super Admin default: 1443 (segera ubah setelah deploy!)
    // Anda dapat mengganti dengan hash baru dari PHP: password_hash('PIN_BARU', PASSWORD_DEFAULT)
    'admin_pin' => '1443',

    // Masa berlaku token sesi (hari)
    'session_ttl_days' => 60,

    // Daftar origin yang diizinkan (CORS)
    'allowed_origins' => [
        'https://localhost',
        'http://localhost',
        'capacitor://localhost',
        'http://localhost:5173',
        'https://elmumtaz.web-id.id',
        'https://yourbontel.github.io',
    ],
];
