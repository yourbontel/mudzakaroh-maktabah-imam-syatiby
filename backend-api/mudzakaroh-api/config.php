<?php
/**
 * Konfigurasi Backend Mudzakaroh Maktabah Imam Syatiby
 *
 * Aman & terisolasi:
 * - Default menggunakan SQLite di folder storage/ (terproteksi .htaccess) agar
 *   langsung berjalan setelah upload via FileZilla tanpa menyentuh database lain.
 * - Sangat disarankan memindahkan sqlite_path & konfigurasi sensitif ke luar web root
 *   (mis. di atas public_html/) bila hosting mendukung.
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

    // Hash kata sandi/PIN Super Admin (opsional jika sudah disimpan di tabel mudzakaroh_settings).
    // Buat hash dengan PHP: php -r "echo password_hash('SANDI_KUAT_ANDA', PASSWORD_DEFAULT);"
    // Jika kosong dan belum ada di database, login Super Admin dinonaktifkan (fail-closed).
    'admin_pin_hash' => getenv('MUDZAKAROH_ADMIN_PIN_HASH') ?: '',

    // Masa berlaku token sesi pelajar (hari) & sesi Super Admin (jam)
    'session_ttl_days' => 14,
    'admin_session_ttl_hours' => 12,

    // Daftar origin yang diizinkan (CORS)
    'allowed_origins' => [
        'https://localhost',
        'http://localhost',
        'http://localhost:5173',
        'https://elmumtaz.web-id.id',
        'https://yourbontel.github.io',
    ],
];
