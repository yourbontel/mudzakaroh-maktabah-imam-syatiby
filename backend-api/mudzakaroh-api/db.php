<?php
declare(strict_types=1);

function getDb(array $config): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $driver = $config['driver'] ?? 'sqlite';

    if ($driver === 'mysql') {
        $m = $config['mysql'];
        $dsn = sprintf(
            'mysql:host=%s;port=%d;dbname=%s;charset=%s',
            $m['host'],
            (int) ($m['port'] ?? 3306),
            $m['dbname'],
            $m['charset'] ?? 'utf8mb4'
        );
        $pdo = new PDO($dsn, $m['username'], $m['password'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    } else {
        $sqlitePath = $config['sqlite_path'] ?? (__DIR__ . '/storage/mudzakaroh.sqlite');
        $dir = dirname($sqlitePath);
        if (!is_dir($dir)) {
            mkdir($dir, 0750, true);
        }
        $pdo = new PDO('sqlite:' . $sqlitePath, null, null, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        $pdo->exec('PRAGMA foreign_keys = ON;');
        $pdo->exec('PRAGMA journal_mode = WAL;');
    }

    ensureSchemaUpToDate($pdo, $driver);
    return $pdo;
}

function ensureSchemaUpToDate(PDO $pdo, string $driver): void
{
    $schemaVersion = 'v2_sec_hardening';
    try {
        $chk = $pdo->prepare('SELECT setting_value FROM mudzakaroh_settings WHERE setting_key = ? LIMIT 1');
        $chk->execute(['schema_version']);
        $row = $chk->fetch();
        if ($row && $row['setting_value'] === $schemaVersion) {
            return;
        }
    } catch (Throwable $e) {
        // Tabel belum ada; lanjutkan pembuatan skema
    }

    if ($driver === 'mysql') {
        initMysqlTables($pdo);
    } else {
        initSqliteTables($pdo);
    }

    seedInitialData($pdo);

    // Revokasi sesi lama plaintext saat migrasi ke token tersimpan SHA-256
    $pdo->exec('DELETE FROM mudzakaroh_sessions');

    $chk = $pdo->prepare('SELECT setting_key FROM mudzakaroh_settings WHERE setting_key = ? LIMIT 1');
    $chk->execute(['schema_version']);
    if ($chk->fetch()) {
        $upd = $pdo->prepare('UPDATE mudzakaroh_settings SET setting_value = ? WHERE setting_key = ?');
        $upd->execute([$schemaVersion, 'schema_version']);
    } else {
        $ins = $pdo->prepare('INSERT INTO mudzakaroh_settings (setting_key, setting_value) VALUES (?, ?)');
        $ins->execute(['schema_version', $schemaVersion]);
    }
}

function initMysqlTables(PDO $pdo): void
{
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `mudzakaroh_users` (
          `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
          `username` VARCHAR(100) NOT NULL,
          `password_hash` VARCHAR(255) NOT NULL,
          `name` VARCHAR(150) NOT NULL,
          `class_code` VARCHAR(100) NOT NULL DEFAULT 'Pelajar Umum',
          `is_admin` TINYINT(1) NOT NULL DEFAULT 0,
          `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          UNIQUE KEY `uniq_mudzakaroh_username` (`username`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `mudzakaroh_sessions` (
          `token` VARCHAR(128) NOT NULL,
          `user_id` INT UNSIGNED NOT NULL,
          `is_admin_session` TINYINT(1) NOT NULL DEFAULT 0,
          `expires_at` DATETIME NOT NULL,
          `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`token`),
          KEY `idx_mudzakaroh_session_user` (`user_id`),
          CONSTRAINT `fk_mudzakaroh_session_user` FOREIGN KEY (`user_id`) REFERENCES `mudzakaroh_users` (`id`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `mudzakaroh_progress` (
          `user_id` INT UNSIGNED NOT NULL,
          `completed_units_json` LONGTEXT NOT NULL,
          `quiz_answers_json` LONGTEXT NOT NULL,
          `bookmarks_json` LONGTEXT NOT NULL,
          `flagged_questions_json` LONGTEXT NOT NULL,
          `preferences_json` TEXT NOT NULL,
          `client_updated_at` BIGINT NOT NULL DEFAULT 0,
          `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (`user_id`),
          CONSTRAINT `fk_mudzakaroh_progress_user` FOREIGN KEY (`user_id`) REFERENCES `mudzakaroh_users` (`id`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `mudzakaroh_access_config` (
          `id` TINYINT UNSIGNED NOT NULL,
          `config_json` LONGTEXT NOT NULL,
          `updated_by` VARCHAR(100) DEFAULT NULL,
          `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `mudzakaroh_settings` (
          `setting_key` VARCHAR(100) NOT NULL,
          `setting_value` TEXT NOT NULL,
          `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (`setting_key`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `mudzakaroh_rate_limits` (
          `rate_key` VARCHAR(128) NOT NULL,
          `attempts` INT UNSIGNED NOT NULL DEFAULT 0,
          `first_attempt_at` BIGINT UNSIGNED NOT NULL DEFAULT 0,
          `blocked_until` BIGINT UNSIGNED NOT NULL DEFAULT 0,
          PRIMARY KEY (`rate_key`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    ");
}

function initSqliteTables(PDO $pdo): void
{
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS mudzakaroh_users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            name TEXT NOT NULL,
            class_code TEXT NOT NULL DEFAULT 'Pelajar Umum',
            is_admin INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS mudzakaroh_sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            is_admin_session INTEGER NOT NULL DEFAULT 0,
            expires_at TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES mudzakaroh_users(id) ON DELETE CASCADE
        );
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS mudzakaroh_progress (
            user_id INTEGER PRIMARY KEY,
            completed_units_json TEXT NOT NULL,
            quiz_answers_json TEXT NOT NULL,
            bookmarks_json TEXT NOT NULL,
            flagged_questions_json TEXT NOT NULL,
            preferences_json TEXT NOT NULL,
            client_updated_at INTEGER NOT NULL DEFAULT 0,
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES mudzakaroh_users(id) ON DELETE CASCADE
        );
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS mudzakaroh_access_config (
            id INTEGER PRIMARY KEY,
            config_json TEXT NOT NULL,
            updated_by TEXT DEFAULT NULL,
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS mudzakaroh_settings (
            setting_key TEXT PRIMARY KEY,
            setting_value TEXT NOT NULL,
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS mudzakaroh_rate_limits (
            rate_key TEXT PRIMARY KEY,
            attempts INTEGER NOT NULL DEFAULT 0,
            first_attempt_at INTEGER NOT NULL DEFAULT 0,
            blocked_until INTEGER NOT NULL DEFAULT 0
        );
    ");
}

function seedInitialData(PDO $pdo): void
{
    // Hapus akun demo bawaan (ahmad / 1234) jika masih ada
    $demoStmt = $pdo->prepare('SELECT id, password_hash FROM mudzakaroh_users WHERE username = ? AND name = ? AND is_admin = 0 LIMIT 1');
    $demoStmt->execute(['ahmad', 'Ahmad Fauzi']);
    $demoRow = $demoStmt->fetch();
    if ($demoRow && password_verify('1234', (string) $demoRow['password_hash'])) {
        $delDemo = $pdo->prepare('DELETE FROM mudzakaroh_users WHERE id = ?');
        $delDemo->execute([(int) $demoRow['id']]);
    }

    // Pastikan tersedia akun Super Admin Azhar Hajid hanya jika belum ada akun admin sama sekali
    $admStmt = $pdo->query('SELECT id FROM mudzakaroh_users WHERE is_admin = 1 LIMIT 1');
    if (!$admStmt->fetch()) {
        $chkAzhar = $pdo->prepare('SELECT id FROM mudzakaroh_users WHERE username = ? LIMIT 1');
        $chkAzhar->execute(['azhar']);
        if (!$chkAzhar->fetch()) {
            $ins = $pdo->prepare('INSERT INTO mudzakaroh_users (username, password_hash, name, class_code, is_admin) VALUES (?, ?, ?, ?, 1)');
            $ins->execute(['azhar', password_hash(bin2hex(random_bytes(16)), PASSWORD_DEFAULT), 'Azhar Hajid', 'Maktabah Imam Syatiby']);
        }
    }

    $cfgStmt = $pdo->query('SELECT id FROM mudzakaroh_access_config WHERE id = 1 LIMIT 1');
    if (!$cfgStmt->fetch()) {
        $defaultCfg = json_encode([
            'updated_at' => gmdate('Y-m-d'),
            'locked_books' => [],
            'locked_materials' => [],
            'locked_quizzes' => [],
            'kajian_markers' => new stdClass(),
        ], JSON_UNESCAPED_UNICODE);
        $insCfg = $pdo->prepare('INSERT INTO mudzakaroh_access_config (id, config_json, updated_by) VALUES (1, ?, ?)');
        $insCfg->execute([$defaultCfg, 'system']);
    }
}
