-- Skema MySQL (opsional jika memilih driver = 'mysql' di config.php)
-- Seluruh tabel menggunakan prefix mudzakaroh_ sehingga aman dan tidak mengganggu tabel lain.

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

CREATE TABLE IF NOT EXISTS `mudzakaroh_access_config` (
  `id` TINYINT UNSIGNED NOT NULL,
  `config_json` LONGTEXT NOT NULL,
  `updated_by` VARCHAR(100) DEFAULT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `mudzakaroh_settings` (
  `setting_key` VARCHAR(100) NOT NULL,
  `setting_value` TEXT NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `mudzakaroh_rate_limits` (
  `rate_key` VARCHAR(128) NOT NULL,
  `attempts` INT UNSIGNED NOT NULL DEFAULT 0,
  `first_attempt_at` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `blocked_until` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`rate_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
