<?php
declare(strict_types=1);

$config = require __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';

// CORS Headers
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowedOrigins = $config['allowed_origins'] ?? [];
if ($origin && in_array($origin, $allowedOrigins, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
} elseif (!$origin) {
    header('Access-Control-Allow-Origin: *');
} else {
    // Izinkan WebView Capacitor / mobile origins
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}

header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function respond(int $status, array $payload): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function readJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if (!$raw) {
        return [];
    }
    if (strlen($raw) > 2 * 1024 * 1024) {
        respond(413, ['ok' => false, 'error' => 'Payload terlalu besar']);
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function getBearerToken(): string
{
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (!$header && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        $header = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    }
    if (preg_match('/Bearer\s+([a-f0-9]{32,128})/i', $header, $m)) {
        return $m[1];
    }
    return '';
}

function createSession(PDO $pdo, int $userId, bool $isAdmin, int $ttlDays): string
{
    $token = bin2hex(random_bytes(32));
    $expiresAt = gmdate('Y-m-d H:i:s', time() + ($ttlDays * 86400));
    $stmt = $pdo->prepare('INSERT INTO mudzakaroh_sessions (token, user_id, is_admin_session, expires_at) VALUES (?, ?, ?, ?)');
    $stmt->execute([$token, $userId, $isAdmin ? 1 : 0, $expiresAt]);
    return $token;
}

function authenticateSession(PDO $pdo): ?array
{
    $token = getBearerToken();
    if (!$token) {
        return null;
    }
    $stmt = $pdo->prepare('
        SELECT s.token, s.user_id, s.is_admin_session, s.expires_at,
               u.username, u.name, u.class_code, u.is_admin
        FROM mudzakaroh_sessions s
        JOIN mudzakaroh_users u ON u.id = s.user_id
        WHERE s.token = ?
        LIMIT 1
    ');
    $stmt->execute([$token]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    if (strtotime($row['expires_at'] . ' UTC') < time()) {
        $del = $pdo->prepare('DELETE FROM mudzakaroh_sessions WHERE token = ?');
        $del->execute([$token]);
        return null;
    }
    return $row;
}

function verifyAdminPin(PDO $pdo, array $config, string $pinInput): bool
{
    $stmt = $pdo->prepare('SELECT setting_value FROM mudzakaroh_settings WHERE setting_key = ? LIMIT 1');
    $stmt->execute(['admin_pin_hash']);
    $row = $stmt->fetch();
    if ($row && !empty($row['setting_value'])) {
        return password_verify($pinInput, (string) $row['setting_value']);
    }

    $pinHash = $config['admin_pin_hash'] ?? '';
    if ($pinHash) {
        return password_verify($pinInput, $pinHash);
    }
    $plainPin = (string) ($config['admin_pin'] ?? '1443');
    return hash_equals($plainPin, $pinInput);
}

function loadUserProgressRow(PDO $pdo, int $userId): array
{
    $stmt = $pdo->prepare('SELECT * FROM mudzakaroh_progress WHERE user_id = ? LIMIT 1');
    $stmt->execute([$userId]);
    $row = $stmt->fetch();
    if (!$row) {
        return [
            'completedUnits' => [],
            'quizAnswers' => new stdClass(),
            'bookmarks' => new stdClass(),
            'flaggedQuestions' => new stdClass(),
            'preferences' => new stdClass(),
            'clientUpdatedAt' => 0,
        ];
    }
    return [
        'completedUnits' => json_decode($row['completed_units_json'], true) ?: [],
        'quizAnswers' => json_decode($row['quiz_answers_json'], true) ?: new stdClass(),
        'bookmarks' => json_decode($row['bookmarks_json'], true) ?: new stdClass(),
        'flaggedQuestions' => json_decode($row['flagged_questions_json'], true) ?: new stdClass(),
        'preferences' => json_decode($row['preferences_json'], true) ?: new stdClass(),
        'clientUpdatedAt' => (int) $row['client_updated_at'],
    ];
}

function loadAccessConfig(PDO $pdo): array
{
    $stmt = $pdo->query('SELECT config_json, updated_at FROM mudzakaroh_access_config WHERE id = 1 LIMIT 1');
    $row = $stmt->fetch();
    $default = [
        'updated_at' => gmdate('Y-m-d'),
        'locked_books' => [],
        'locked_materials' => [],
        'locked_quizzes' => [],
        'kajian_markers' => new stdClass(),
    ];
    if (!$row) {
        return $default;
    }
    $cfg = json_decode($row['config_json'], true);
    if (!is_array($cfg)) {
        return $default;
    }
    if (!isset($cfg['kajian_markers']) || !is_array($cfg['kajian_markers']) || count($cfg['kajian_markers']) === 0) {
        $cfg['kajian_markers'] = new stdClass();
    }
    return $cfg;
}

try {
    $pdo = getDb($config);
} catch (Throwable $e) {
    respond(500, ['ok' => false, 'error' => 'Koneksi database gagal: ' . $e->getMessage()]);
}

$action = trim((string) ($_GET['action'] ?? 'health'));
$ttlDays = (int) ($config['session_ttl_days'] ?? 60);

switch ($action) {
    case 'health':
        respond(200, [
            'ok' => true,
            'service' => 'mudzakaroh-maktabah-api',
            'driver' => $config['driver'] ?? 'sqlite',
            'server_time' => gmdate('c'),
        ]);
        break;

    case 'register': {
        $body = readJsonBody();
        $name = trim((string) ($body['name'] ?? ''));
        $username = strtolower(trim((string) ($body['username'] ?? '')));
        $classCode = trim((string) ($body['classCode'] ?? 'Pelajar Umum')) ?: 'Pelajar Umum';
        $password = (string) ($body['password'] ?? '');

        if (!$name || !$username || strlen($password) < 4) {
            respond(400, ['ok' => false, 'error' => 'Nama, username, dan kata sandi (min. 4 karakter) wajib diisi.']);
        }
        if (strlen($username) > 100 || !preg_match('/^[a-z0-9._@+\-]+$/i', $username)) {
            respond(400, ['ok' => false, 'error' => 'Format username/email tidak valid.']);
        }

        $chk = $pdo->prepare('SELECT id FROM mudzakaroh_users WHERE username = ? LIMIT 1');
        $chk->execute([$username]);
        if ($chk->fetch()) {
            respond(409, ['ok' => false, 'error' => 'Username/email ini sudah terdaftar. Silakan masuk.']);
        }

        $ins = $pdo->prepare('INSERT INTO mudzakaroh_users (username, password_hash, name, class_code, is_admin) VALUES (?, ?, ?, ?, 0)');
        $ins->execute([$username, password_hash($password, PASSWORD_DEFAULT), $name, $classCode]);
        $userId = (int) $pdo->lastInsertId();
        $token = createSession($pdo, $userId, false, $ttlDays);

        respond(201, [
            'ok' => true,
            'token' => $token,
            'user' => [
                'role' => 'student',
                'isAdmin' => false,
                'canAdmin' => false,
                'username' => $username,
                'name' => $name,
                'classCode' => $classCode,
            ],
            'progress' => loadUserProgressRow($pdo, $userId),
            'accessConfig' => loadAccessConfig($pdo),
        ]);
        break;
    }

    case 'login': {
        $body = readJsonBody();
        $username = strtolower(trim((string) ($body['username'] ?? '')));
        $password = (string) ($body['password'] ?? '');

        if (!$username || !$password) {
            respond(400, ['ok' => false, 'error' => 'Masukkan username/email dan kata sandi.']);
        }

        $stmt = $pdo->prepare('SELECT * FROM mudzakaroh_users WHERE username = ? LIMIT 1');
        $stmt->execute([$username]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password_hash'])) {
            respond(401, ['ok' => false, 'error' => 'Username atau kata sandi salah.']);
        }

        $userId = (int) $user['id'];
        $isAdmin = ((int) $user['is_admin']) === 1;
        $token = createSession($pdo, $userId, $isAdmin, $ttlDays);

        respond(200, [
            'ok' => true,
            'token' => $token,
            'user' => [
                'role' => 'student',
                'isAdmin' => $isAdmin,
                'canAdmin' => $isAdmin,
                'username' => $user['username'],
                'name' => $user['name'],
                'classCode' => $user['class_code'],
            ],
            'progress' => loadUserProgressRow($pdo, $userId),
            'accessConfig' => loadAccessConfig($pdo),
        ]);
        break;
    }

    case 'admin_login': {
        $body = readJsonBody();
        $pin = trim((string) ($body['pin'] ?? ''));
        if (!verifyAdminPin($pdo, $config, $pin)) {
            respond(401, ['ok' => false, 'error' => 'PIN Super Admin salah.']);
        }

        $session = authenticateSession($pdo);
        if ($session) {
            $userId = (int) $session['user_id'];
            $upd = $pdo->prepare('UPDATE mudzakaroh_sessions SET is_admin_session = 1 WHERE token = ?');
            $upd->execute([$session['token']]);
            $token = $session['token'];
            $user = [
                'role' => 'student',
                'isAdmin' => true,
                'canAdmin' => true,
                'username' => $session['username'],
                'name' => $session['name'],
                'classCode' => $session['class_code'],
            ];
        } else {
            $stmt = $pdo->prepare('SELECT * FROM mudzakaroh_users WHERE username = ? LIMIT 1');
            $stmt->execute(['ahmad']);
            $row = $stmt->fetch();
            if (!$row) {
                $stmt = $pdo->query('SELECT * FROM mudzakaroh_users ORDER BY id ASC LIMIT 1');
                $row = $stmt->fetch();
            }
            $userId = (int) $row['id'];
            $token = createSession($pdo, $userId, true, $ttlDays);
            $user = [
                'role' => 'student',
                'isAdmin' => true,
                'canAdmin' => true,
                'username' => $row['username'],
                'name' => $row['name'],
                'classCode' => $row['class_code'],
            ];
        }

        respond(200, [
            'ok' => true,
            'token' => $token,
            'user' => $user,
            'progress' => loadUserProgressRow($pdo, $userId),
            'accessConfig' => loadAccessConfig($pdo),
        ]);
        break;
    }

    case 'logout': {
        $token = getBearerToken();
        if ($token) {
            $del = $pdo->prepare('DELETE FROM mudzakaroh_sessions WHERE token = ?');
            $del->execute([$token]);
        }
        respond(200, ['ok' => true]);
        break;
    }

    case 'get_access_config': {
        respond(200, [
            'ok' => true,
            'accessConfig' => loadAccessConfig($pdo),
        ]);
        break;
    }

    case 'get_state': {
        $session = authenticateSession($pdo);
        if (!$session) {
            respond(401, ['ok' => false, 'error' => 'Sesi tidak valid atau telah berakhir.']);
        }
        $userId = (int) $session['user_id'];
        respond(200, [
            'ok' => true,
            'user' => [
                'role' => 'student',
                'isAdmin' => ((int) $session['is_admin_session']) === 1 || ((int) $session['is_admin']) === 1,
                'canAdmin' => ((int) $session['is_admin']) === 1 || ((int) $session['is_admin_session']) === 1,
                'username' => $session['username'],
                'name' => $session['name'],
                'classCode' => $session['class_code'],
            ],
            'progress' => loadUserProgressRow($pdo, $userId),
            'accessConfig' => loadAccessConfig($pdo),
        ]);
        break;
    }

    case 'save_progress': {
        $session = authenticateSession($pdo);
        if (!$session) {
            respond(401, ['ok' => false, 'error' => 'Sesi tidak valid atau telah berakhir.']);
        }
        $body = readJsonBody();
        $userId = (int) $session['user_id'];

        $completedUnits = is_array($body['completedUnits'] ?? null) ? array_values(array_unique($body['completedUnits'])) : [];
        $quizAnswers = is_array($body['quizAnswers'] ?? null) ? $body['quizAnswers'] : new stdClass();
        $bookmarks = is_array($body['bookmarks'] ?? null) ? $body['bookmarks'] : new stdClass();
        $flaggedQuestions = is_array($body['flaggedQuestions'] ?? null) ? $body['flaggedQuestions'] : new stdClass();
        $preferences = is_array($body['preferences'] ?? null) ? $body['preferences'] : new stdClass();
        $clientUpdatedAt = (int) ($body['clientUpdatedAt'] ?? round(microtime(true) * 1000));

        $completedJson = json_encode($completedUnits, JSON_UNESCAPED_UNICODE);
        $quizJson = json_encode($quizAnswers, JSON_UNESCAPED_UNICODE);
        $bmJson = json_encode($bookmarks, JSON_UNESCAPED_UNICODE);
        $flagJson = json_encode($flaggedQuestions, JSON_UNESCAPED_UNICODE);
        $prefJson = json_encode($preferences, JSON_UNESCAPED_UNICODE);

        $chk = $pdo->prepare('SELECT user_id FROM mudzakaroh_progress WHERE user_id = ? LIMIT 1');
        $chk->execute([$userId]);
        if ($chk->fetch()) {
            $upd = $pdo->prepare('
                UPDATE mudzakaroh_progress
                SET completed_units_json = ?,
                    quiz_answers_json = ?,
                    bookmarks_json = ?,
                    flagged_questions_json = ?,
                    preferences_json = ?,
                    client_updated_at = ?
                WHERE user_id = ?
            ');
            $upd->execute([$completedJson, $quizJson, $bmJson, $flagJson, $prefJson, $clientUpdatedAt, $userId]);
        } else {
            $ins = $pdo->prepare('
                INSERT INTO mudzakaroh_progress
                (user_id, completed_units_json, quiz_answers_json, bookmarks_json, flagged_questions_json, preferences_json, client_updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            ');
            $ins->execute([$userId, $completedJson, $quizJson, $bmJson, $flagJson, $prefJson, $clientUpdatedAt]);
        }

        respond(200, [
            'ok' => true,
            'saved_at' => gmdate('c'),
            'clientUpdatedAt' => $clientUpdatedAt,
        ]);
        break;
    }

    case 'save_access_config': {
        $session = authenticateSession($pdo);
        if (!$session || (((int) $session['is_admin_session']) !== 1 && ((int) $session['is_admin']) !== 1)) {
            respond(403, ['ok' => false, 'error' => 'Akses ditolak. Memerlukan sesi Super Admin.']);
        }
        $body = readJsonBody();
        $rawKajian = $body['kajian_markers'] ?? null;
        $kajianMarkers = (is_array($rawKajian) && count($rawKajian) > 0) ? $rawKajian : new stdClass();
        $cfg = [
            'updated_at' => gmdate('Y-m-d'),
            'locked_books' => is_array($body['locked_books'] ?? null) ? array_values($body['locked_books']) : [],
            'locked_materials' => is_array($body['locked_materials'] ?? null) ? array_values($body['locked_materials']) : [],
            'locked_quizzes' => is_array($body['locked_quizzes'] ?? null) ? array_values($body['locked_quizzes']) : [],
            'kajian_markers' => $kajianMarkers,
        ];
        $cfgJson = json_encode($cfg, JSON_UNESCAPED_UNICODE);
        $chk = $pdo->query('SELECT id FROM mudzakaroh_access_config WHERE id = 1 LIMIT 1')->fetch();
        if ($chk) {
            $upd = $pdo->prepare('UPDATE mudzakaroh_access_config SET config_json = ?, updated_by = ? WHERE id = 1');
            $upd->execute([$cfgJson, $session['username']]);
        } else {
            $ins = $pdo->prepare('INSERT INTO mudzakaroh_access_config (id, config_json, updated_by) VALUES (1, ?, ?)');
            $ins->execute([$cfgJson, $session['username']]);
        }

        respond(200, [
            'ok' => true,
            'accessConfig' => $cfg,
        ]);
        break;
    }

    case 'change_admin_pin': {
        $session = authenticateSession($pdo);
        if (!$session || (((int) $session['is_admin_session']) !== 1 && ((int) $session['is_admin']) !== 1)) {
            respond(403, ['ok' => false, 'error' => 'Akses ditolak. Memerlukan sesi Super Admin.']);
        }
        $body = readJsonBody();
        $currentPin = trim((string) ($body['currentPin'] ?? ''));
        $newPin = trim((string) ($body['newPin'] ?? ''));

        if (!verifyAdminPin($pdo, $config, $currentPin)) {
            respond(401, ['ok' => false, 'error' => 'PIN / kata sandi Super Admin lama salah.']);
        }
        if (strlen($newPin) < 4 || strlen($newPin) > 64) {
            respond(400, ['ok' => false, 'error' => 'PIN / kata sandi baru minimal 4 karakter.']);
        }

        $newHash = password_hash($newPin, PASSWORD_DEFAULT);
        $chk = $pdo->prepare('SELECT setting_key FROM mudzakaroh_settings WHERE setting_key = ? LIMIT 1');
        $chk->execute(['admin_pin_hash']);
        if ($chk->fetch()) {
            $upd = $pdo->prepare('UPDATE mudzakaroh_settings SET setting_value = ? WHERE setting_key = ?');
            $upd->execute([$newHash, 'admin_pin_hash']);
        } else {
            $ins = $pdo->prepare('INSERT INTO mudzakaroh_settings (setting_key, setting_value) VALUES (?, ?)');
            $ins->execute(['admin_pin_hash', $newHash]);
        }

        respond(200, [
            'ok' => true,
            'message' => 'PIN / kata sandi Super Admin berhasil diperbarui.',
        ]);
        break;
    }

    default:
        respond(404, ['ok' => false, 'error' => 'Action API tidak dikenal']);
}
