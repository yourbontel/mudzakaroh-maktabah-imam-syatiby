<?php
declare(strict_types=1);

$config = require __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';

// CORS Headers (strict origin allowlist)
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowedOrigins = $config['allowed_origins'] ?? [];
$isAllowedOrigin = ($origin !== '' && in_array($origin, $allowedOrigins, true));

if ($isAllowedOrigin) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}

header('Access-Control-Allow-Methods: GET, POST, HEAD, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, Range');
header('Access-Control-Expose-Headers: Content-Length, Content-Range, Accept-Ranges, Content-Type');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");

$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));

if ($method === 'OPTIONS') {
    if ($origin !== '' && !$isAllowedOrigin) {
        http_response_code(403);
        exit;
    }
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
    if (strlen($raw) > 4 * 1024 * 1024) {
        respond(413, ['ok' => false, 'error' => 'Payload terlalu besar']);
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function getClientIp(): string
{
    $ip = trim((string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
    return $ip !== '' ? $ip : 'unknown';
}

function rateKey(string $bucket, string $identifier): string
{
    return hash('sha256', $bucket . '|' . $identifier);
}

function assertNotRateLimited(PDO $pdo, string $key): void
{
    $stmt = $pdo->prepare('SELECT blocked_until FROM mudzakaroh_rate_limits WHERE rate_key = ? LIMIT 1');
    $stmt->execute([$key]);
    $row = $stmt->fetch();
    if ($row && (int) $row['blocked_until'] > time()) {
        respond(429, [
            'ok' => false,
            'error' => 'Terlalu banyak percobaan gagal. Silakan tunggu beberapa menit sebelum mencoba lagi.',
        ]);
    }
}

function recordFailedAttempt(PDO $pdo, string $key, int $maxAttempts, int $windowSec, int $blockSec): void
{
    $now = time();
    $stmt = $pdo->prepare('SELECT attempts, first_attempt_at FROM mudzakaroh_rate_limits WHERE rate_key = ? LIMIT 1');
    $stmt->execute([$key]);
    $row = $stmt->fetch();

    if (!$row || ((int) $row['first_attempt_at'] + $windowSec) < $now) {
        $attempts = 1;
        $firstAt = $now;
    } else {
        $attempts = ((int) $row['attempts']) + 1;
        $firstAt = (int) $row['first_attempt_at'];
    }

    $blockedUntil = $attempts >= $maxAttempts ? ($now + $blockSec) : 0;

    if ($row) {
        $upd = $pdo->prepare('UPDATE mudzakaroh_rate_limits SET attempts = ?, first_attempt_at = ?, blocked_until = ? WHERE rate_key = ?');
        $upd->execute([$attempts, $firstAt, $blockedUntil, $key]);
    } else {
        $ins = $pdo->prepare('INSERT INTO mudzakaroh_rate_limits (rate_key, attempts, first_attempt_at, blocked_until) VALUES (?, ?, ?, ?)');
        $ins->execute([$key, $attempts, $firstAt, $blockedUntil]);
    }
}

function clearRateLimit(PDO $pdo, string $key): void
{
    $del = $pdo->prepare('DELETE FROM mudzakaroh_rate_limits WHERE rate_key = ?');
    $del->execute([$key]);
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

function hashSessionToken(string $rawToken): string
{
    return hash('sha256', $rawToken);
}

function createSession(PDO $pdo, int $userId, bool $isAdminSession, int $ttlDays, int $adminTtlHours): string
{
    // Bersihkan sesi kedaluwarsa secara berkala
    $prune = $pdo->prepare('DELETE FROM mudzakaroh_sessions WHERE expires_at < ?');
    $prune->execute([gmdate('Y-m-d H:i:s')]);

    $rawToken = bin2hex(random_bytes(32));
    $tokenHash = hashSessionToken($rawToken);
    $expiresAt = $isAdminSession
        ? gmdate('Y-m-d H:i:s', time() + (max(1, $adminTtlHours) * 3600))
        : gmdate('Y-m-d H:i:s', time() + (max(1, $ttlDays) * 86400));

    $stmt = $pdo->prepare('INSERT INTO mudzakaroh_sessions (token, user_id, is_admin_session, expires_at) VALUES (?, ?, ?, ?)');
    $stmt->execute([$tokenHash, $userId, $isAdminSession ? 1 : 0, $expiresAt]);
    return $rawToken;
}

function authenticateSession(PDO $pdo): ?array
{
    $rawToken = getBearerToken();
    if (!$rawToken) {
        return null;
    }
    $tokenHash = hashSessionToken($rawToken);
    $stmt = $pdo->prepare('
        SELECT s.token AS token_hash, s.user_id, s.is_admin_session, s.expires_at,
               u.username, u.name, u.class_code, u.is_admin
        FROM mudzakaroh_sessions s
        JOIN mudzakaroh_users u ON u.id = s.user_id
        WHERE s.token = ?
        LIMIT 1
    ');
    $stmt->execute([$tokenHash]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    if (strtotime($row['expires_at'] . ' UTC') < time()) {
        $del = $pdo->prepare('DELETE FROM mudzakaroh_sessions WHERE token = ?');
        $del->execute([$tokenHash]);
        return null;
    }
    return $row;
}

function verifyAdminPin(PDO $pdo, array $config, string $pinInput): bool
{
    if ($pinInput === '') {
        return false;
    }
    $stmt = $pdo->prepare('SELECT setting_value FROM mudzakaroh_settings WHERE setting_key = ? LIMIT 1');
    $stmt->execute(['admin_pin_hash']);
    $row = $stmt->fetch();
    if ($row && !empty($row['setting_value'])) {
        return password_verify($pinInput, (string) $row['setting_value']);
    }

    $pinHash = (string) ($config['admin_pin_hash'] ?? '');
    if ($pinHash !== '') {
        return password_verify($pinInput, $pinHash);
    }

    // Fail-closed: tidak ada fallback PIN default hardcoded
    return false;
}

function truncateSafe(string $val, int $maxLen): string
{
    $clean = trim(str_replace(["\r", "\n", "\0"], ' ', strip_tags($val)));
    if (function_exists('mb_substr')) {
        return mb_substr($clean, 0, $maxLen, 'UTF-8');
    }
    return substr($clean, 0, $maxLen);
}

function isSafeKey(string $key, int $maxLen = 100): bool
{
    return $key !== '' && strlen($key) <= $maxLen && preg_match('/^[a-z0-9_.:@-]+$/i', $key) === 1;
}

function sanitizeScoreSummary($raw): ?array
{
    if (!is_array($raw)) {
        return null;
    }
    $booksOut = [];
    if (is_array($raw['books'] ?? null)) {
        $bookCount = 0;
        foreach ($raw['books'] as $bookId => $b) {
            if ($bookCount >= 100) break;
            $bookIdStr = (string) $bookId;
            if (!isSafeKey($bookIdStr, 80) || !is_array($b)) continue;

            $unitsOut = [];
            if (is_array($b['units'] ?? null)) {
                $unitCount = 0;
                foreach ($b['units'] as $uId => $u) {
                    if ($unitCount >= 300) break;
                    $uIdStr = (string) $uId;
                    if (!isSafeKey($uIdStr, 80) || !is_array($u)) continue;
                    $unitsOut[$uIdStr] = [
                        'unitNumber' => max(0, (int) ($u['unitNumber'] ?? 0)),
                        'unitTitle' => truncateSafe((string) ($u['unitTitle'] ?? ''), 200),
                        'correct' => max(0, (int) ($u['correct'] ?? 0)),
                        'answered' => max(0, (int) ($u['answered'] ?? 0)),
                        'total' => max(0, (int) ($u['total'] ?? 0)),
                        'score' => max(0, min(100, (int) ($u['score'] ?? 0))),
                    ];
                    $unitCount++;
                }
            }

            $booksOut[$bookIdStr] = [
                'bookTitle' => truncateSafe((string) ($b['bookTitle'] ?? $bookIdStr), 200),
                'category' => truncateSafe((string) ($b['category'] ?? ''), 100),
                'correct' => max(0, (int) ($b['correct'] ?? 0)),
                'answered' => max(0, (int) ($b['answered'] ?? 0)),
                'totalQuestions' => max(0, (int) ($b['totalQuestions'] ?? 0)),
                'score' => max(0, min(100, (int) ($b['score'] ?? 0))),
                'completedUnits' => max(0, (int) ($b['completedUnits'] ?? 0)),
                'units' => count($unitsOut) > 0 ? $unitsOut : new stdClass(),
            ];
            $bookCount++;
        }
    }

    return [
        'totalCorrect' => max(0, (int) ($raw['totalCorrect'] ?? 0)),
        'totalAnswered' => max(0, (int) ($raw['totalAnswered'] ?? 0)),
        'totalQuestions' => max(0, (int) ($raw['totalQuestions'] ?? 0)),
        'score' => max(0, min(100, (int) ($raw['score'] ?? 0))),
        'completedUnits' => max(0, (int) ($raw['completedUnits'] ?? 0)),
        'books' => count($booksOut) > 0 ? $booksOut : new stdClass(),
    ];
}

function sanitizeCompletedUnits($raw): array
{
    if (!is_array($raw)) {
        return [];
    }
    $out = [];
    foreach ($raw as $item) {
        if (count($out) >= 2000) break;
        $val = (string) $item;
        if (isSafeKey($val, 160)) {
            $out[$val] = true;
        }
    }
    return array_keys($out);
}

function sanitizeQuizAnswers($raw): array|stdClass
{
    if (!is_array($raw)) {
        return new stdClass();
    }
    $out = [];
    foreach ($raw as $uk => $ansMap) {
        if (count($out) >= 2000) break;
        $ukStr = (string) $uk;
        if (!isSafeKey($ukStr, 160) || !is_array($ansMap)) continue;
        $cleanAns = [];
        foreach ($ansMap as $qIdx => $optIdx) {
            if (count($cleanAns) >= 500) break;
            if (!is_numeric($qIdx) || !is_numeric($optIdx)) continue;
            $qInt = (int) $qIdx;
            $oInt = (int) $optIdx;
            if ($qInt >= 0 && $oInt >= 0 && $oInt <= 20) {
                $cleanAns[(string) $qInt] = $oInt;
            }
        }
        if (count($cleanAns) > 0) {
            $out[$ukStr] = $cleanAns;
        }
    }
    return count($out) > 0 ? $out : new stdClass();
}

function sanitizeBookmarks($raw): array|stdClass
{
    if (!is_array($raw)) {
        return new stdClass();
    }
    $out = [];
    foreach ($raw as $bk => $it) {
        if (count($out) >= 500) break;
        $bkStr = (string) $bk;
        if (!isSafeKey($bkStr, 200) || !is_array($it)) continue;
        $bookId = (string) ($it['bookId'] ?? '');
        $unitId = (string) ($it['unitId'] ?? '');
        if (!isSafeKey($bookId, 80) || !isSafeKey($unitId, 80)) continue;
        $out[$bkStr] = [
            'bookId' => $bookId,
            'unitId' => $unitId,
            'pageIdx' => max(0, (int) ($it['pageIdx'] ?? 0)),
            'bookPage' => max(0, (int) ($it['bookPage'] ?? 1)),
            'unitNumber' => max(0, (int) ($it['unitNumber'] ?? 1)),
            'unitTitle' => truncateSafe((string) ($it['unitTitle'] ?? ''), 200),
            'bookTitle' => truncateSafe((string) ($it['bookTitle'] ?? ''), 200),
            'category' => truncateSafe((string) ($it['category'] ?? ''), 100),
            'savedAt' => truncateSafe((string) ($it['savedAt'] ?? ''), 32),
        ];
    }
    return count($out) > 0 ? $out : new stdClass();
}

function sanitizeFlaggedQuestions($raw): array|stdClass
{
    if (!is_array($raw)) {
        return new stdClass();
    }
    $out = [];
    foreach ($raw as $fk => $it) {
        if (count($out) >= 500) break;
        $fkStr = (string) $fk;
        if (!isSafeKey($fkStr, 220) || !is_array($it)) continue;
        $bookId = (string) ($it['bookId'] ?? '');
        $unitId = (string) ($it['unitId'] ?? '');
        $exId = (string) ($it['exId'] ?? '');
        if (!isSafeKey($bookId, 80) || !isSafeKey($unitId, 80) || !isSafeKey($exId, 80)) continue;
        $out[$fkStr] = [
            'bookId' => $bookId,
            'unitId' => $unitId,
            'exId' => $exId,
            'exIdx' => max(0, (int) ($it['exIdx'] ?? 0)),
            'reason' => truncateSafe((string) ($it['reason'] ?? ''), 120),
            'note' => truncateSafe((string) ($it['note'] ?? ''), 500),
            'createdAt' => truncateSafe((string) ($it['createdAt'] ?? ''), 32),
        ];
    }
    return count($out) > 0 ? $out : new stdClass();
}

function sanitizePreferences($raw): array
{
    if (!is_array($raw)) {
        return [];
    }
    $out = [];
    if (isset($raw['readerMode']) && in_array($raw['readerMode'], ['ar', 'bilingual', 'id'], true)) {
        $out['readerMode'] = $raw['readerMode'];
    }
    if (isset($raw['arabicFontSize']) && is_numeric($raw['arabicFontSize'])) {
        $out['arabicFontSize'] = max(14, min(36, (int) $raw['arabicFontSize']));
    }
    if (isset($raw['readerFont']) && in_array($raw['readerFont'], ['naskh', 'plex', 'tajawal'], true)) {
        $out['readerFont'] = $raw['readerFont'];
    }
    if (isset($raw['readerTheme']) && in_array($raw['readerTheme'], ['light', 'cream', 'dark'], true)) {
        $out['readerTheme'] = $raw['readerTheme'];
    }
    if (isset($raw['showHarakat'])) {
        $out['showHarakat'] = (bool) $raw['showHarakat'];
    }
    return $out;
}

function sanitizeKajianMarkers($raw): array|stdClass
{
    if (!is_array($raw)) {
        return new stdClass();
    }
    $out = [];
    foreach ($raw as $bookId => $bookMarkers) {
        if (count($out) >= 100) break;
        $bookIdStr = (string) $bookId;
        if (!isSafeKey($bookIdStr, 80) || !is_array($bookMarkers)) continue;
        $cleanBook = [];
        foreach (['planned', 'completed'] as $kind) {
            $m = $bookMarkers[$kind] ?? null;
            if (!is_array($m)) continue;
            $unitId = (string) ($m['unitId'] ?? '');
            if (!isSafeKey($unitId, 80)) continue;
            $entry = [
                'unitId' => $unitId,
                'unitNumber' => max(0, (int) ($m['unitNumber'] ?? 1)),
                'unitTitle' => truncateSafe((string) ($m['unitTitle'] ?? ''), 200),
                'unitTitleAr' => truncateSafe((string) ($m['unitTitleAr'] ?? ''), 200),
                'subtopicTitle' => truncateSafe((string) ($m['subtopicTitle'] ?? ''), 200),
                'bookPage' => max(1, (int) ($m['bookPage'] ?? 1)),
                'pageIdx' => max(0, (int) ($m['pageIdx'] ?? 0)),
                'note' => truncateSafe((string) ($m['note'] ?? ''), 400),
                'updatedAt' => truncateSafe((string) ($m['updatedAt'] ?? ''), 32),
                'updatedBy' => 'Super Admin',
            ];
            $rawSentenceIdx = $m['sentenceIndex'] ?? null;
            if (is_numeric($rawSentenceIdx)) {
                $sIdx = (int) $rawSentenceIdx;
                if ($sIdx >= 1 && $sIdx <= 500) {
                    $entry['sentenceIndex'] = $sIdx;
                    $rawLang = (string) ($m['sentenceLang'] ?? 'ar');
                    $entry['sentenceLang'] = $rawLang === 'id' ? 'id' : 'ar';
                    $sText = truncateSafe((string) ($m['sentenceText'] ?? ''), 320);
                    if ($sText !== '') {
                        $entry['sentenceText'] = $sText;
                    }
                }
            }
            $cleanBook[$kind] = $entry;
        }
        if (count($cleanBook) > 0) {
            $out[$bookIdStr] = $cleanBook;
        }
    }
    return count($out) > 0 ? $out : new stdClass();
}

function truncateSafeMultiline(string $val, int $maxLen): string
{
    $clean = str_replace(["\r\n", "\r", "\0"], ["\n", "\n", ''], strip_tags($val));
    $clean = trim($clean);
    if (function_exists('mb_substr')) {
        return mb_substr($clean, 0, $maxLen, 'UTF-8');
    }
    return substr($clean, 0, $maxLen);
}

function extractDriveFileId(string $raw): string
{
    $trimmed = trim($raw);
    if ($trimmed === '') {
        return '';
    }
    if (preg_match('/^[a-zA-Z0-9_-]{10,80}$/', $trimmed) === 1) {
        return $trimmed;
    }
    $parts = @parse_url($trimmed);
    if (!is_array($parts) || empty($parts['host'])) {
        return '';
    }
    $scheme = strtolower((string) ($parts['scheme'] ?? ''));
    $host = strtolower((string) $parts['host']);
    $allowedHosts = ['drive.google.com', 'docs.google.com', 'drive.usercontent.google.com'];
    if (($scheme !== 'https' && $scheme !== 'http') || !in_array($host, $allowedHosts, true)) {
        return '';
    }
    if (preg_match('#/file/d/([a-zA-Z0-9_-]{10,80})#', $trimmed, $m) === 1) {
        return $m[1];
    }
    if (preg_match('#[?&]id=([a-zA-Z0-9_-]{10,80})#', $trimmed, $m) === 1) {
        return $m[1];
    }
    if (preg_match('#/d/([a-zA-Z0-9_-]{10,80})#', $trimmed, $m) === 1) {
        return $m[1];
    }
    return '';
}

function sanitizeSubtopicAudios($raw): array|stdClass
{
    if (!is_array($raw)) {
        return new stdClass();
    }
    $out = [];
    foreach ($raw as $rawKey => $item) {
        if (count($out) >= 2000) break;
        if (!is_array($item)) continue;

        $bookId = (string) ($item['bookId'] ?? '');
        $unitId = (string) ($item['unitId'] ?? '');
        $subIdx = isset($item['subtopicIndex']) && is_numeric($item['subtopicIndex'])
            ? (int) $item['subtopicIndex']
            : -1;

        if (($bookId === '' || $unitId === '' || $subIdx < 0) && is_string($rawKey)) {
            $parts = explode('::', $rawKey);
            if (count($parts) === 3 && is_numeric($parts[2])) {
                if ($bookId === '') $bookId = $parts[0];
                if ($unitId === '') $unitId = $parts[1];
                if ($subIdx < 0) $subIdx = (int) $parts[2];
            }
        }

        if (!isSafeKey($bookId, 80) || !isSafeKey($unitId, 80) || $subIdx < 0 || $subIdx > 500) {
            continue;
        }

        $driveFileId = extractDriveFileId((string) ($item['driveFileId'] ?? ($item['driveUrl'] ?? '')));
        if ($driveFileId === '') {
            continue;
        }

        $canonicalKey = $bookId . '::' . $unitId . '::' . $subIdx;
        $entry = [
            'bookId' => $bookId,
            'unitId' => $unitId,
            'subtopicIndex' => $subIdx,
            'driveFileId' => $driveFileId,
            'driveUrl' => 'https://drive.google.com/file/d/' . $driveFileId . '/view?usp=sharing',
            'titleAr' => truncateSafe((string) ($item['titleAr'] ?? ''), 200),
            'titleId' => truncateSafe((string) ($item['titleId'] ?? ''), 200),
            'updatedAt' => truncateSafe((string) ($item['updatedAt'] ?? gmdate('Y-m-d')), 32),
            'updatedBy' => 'Super Admin',
        ];

        if (isset($item['durationSec']) && is_numeric($item['durationSec'])) {
            $dur = (int) $item['durationSec'];
            if ($dur > 0 && $dur <= 14400) {
                $entry['durationSec'] = $dur;
            }
        }

        $summaryText = truncateSafeMultiline((string) ($item['summaryTextAr'] ?? ''), 6000);
        if ($summaryText !== '') {
            $entry['summaryTextAr'] = $summaryText;
        }

        $out[$canonicalKey] = $entry;
    }
    return count($out) > 0 ? $out : new stdClass();
}

function isAllowedDriveAudioUrl(string $url): bool
{
    $parts = parse_url($url);
    if (!is_array($parts)) {
        return false;
    }
    $scheme = strtolower((string) ($parts['scheme'] ?? ''));
    $host = strtolower((string) ($parts['host'] ?? ''));
    if ($scheme !== 'https' || $host === '') {
        return false;
    }
    if (in_array($host, ['drive.google.com', 'drive.usercontent.google.com', 'docs.google.com'], true)) {
        return true;
    }
    return str_ends_with($host, '.googleusercontent.com');
}

function streamDriveAudioFromUrl(string $targetUrl, string $rangeHeader, bool $isHead): array
{
    if (!function_exists('curl_init')) {
        return ['ok' => false, 'status' => 500, 'error' => 'Ekstensi PHP cURL tidak tersedia di server.'];
    }

    $maxBytes = 50 * 1024 * 1024;
    $upstreamStatus = 0;
    $upstreamHeaders = [];
    $headersSent = false;
    $bytesSent = 0;
    $abortReason = '';

    $ch = curl_init($targetUrl);
    $reqHeaders = [
        'User-Agent: MudzakarohAudioProxy/1.0',
        'Accept: audio/*,application/octet-stream;q=0.9,*/*;q=0.5',
    ];
    if ($rangeHeader !== '' && preg_match('/^bytes=\d*-\d*(,\s*\d*-\d*)*$/i', $rangeHeader) === 1) {
        $reqHeaders[] = 'Range: ' . $rangeHeader;
    }

    curl_setopt_array($ch, [
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS => 6,
        CURLOPT_CONNECTTIMEOUT => 12,
        CURLOPT_TIMEOUT => 180,
        CURLOPT_HTTPHEADER => $reqHeaders,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_NOBODY => $isHead,
        CURLOPT_RETURNTRANSFER => false,
    ]);
    if (defined('CURLOPT_PROTOCOLS') && defined('CURLPROTO_HTTPS')) {
        curl_setopt($ch, CURLOPT_PROTOCOLS, CURLPROTO_HTTPS);
    }
    if (defined('CURLOPT_REDIR_PROTOCOLS') && defined('CURLPROTO_HTTPS')) {
        curl_setopt($ch, CURLOPT_REDIR_PROTOCOLS, CURLPROTO_HTTPS);
    }

    curl_setopt($ch, CURLOPT_HEADERFUNCTION, function ($curl, string $headerLine) use (&$upstreamStatus, &$upstreamHeaders): int {
        $len = strlen($headerLine);
        $trimmed = trim($headerLine);
        if ($trimmed === '') {
            return $len;
        }
        if (preg_match('#^HTTP/\S+\s+(\d{3})#i', $trimmed, $m) === 1) {
            $upstreamStatus = (int) $m[1];
            $upstreamHeaders = [];
            return $len;
        }
        $colon = strpos($trimmed, ':');
        if ($colon !== false) {
            $name = strtolower(trim(substr($trimmed, 0, $colon)));
            $val = trim(substr($trimmed, $colon + 1));
            $upstreamHeaders[$name] = $val;
        }
        return $len;
    });

    if (!$isHead) {
        curl_setopt($ch, CURLOPT_WRITEFUNCTION, function ($curl, string $chunk) use (
            &$upstreamStatus,
            &$upstreamHeaders,
            &$headersSent,
            &$bytesSent,
            &$abortReason,
            $maxBytes
        ): int {
            $chunkLen = strlen($chunk);
            if ($chunkLen === 0) {
                return 0;
            }
            if (!$headersSent) {
                $effectiveUrl = (string) curl_getinfo($curl, CURLINFO_EFFECTIVE_URL);
                if (!isAllowedDriveAudioUrl($effectiveUrl)) {
                    $abortReason = 'Redirect host audio tidak diizinkan.';
                    return 0;
                }
                if ($upstreamStatus !== 200 && $upstreamStatus !== 206) {
                    $abortReason = 'File audio Google Drive mengembalikan HTTP ' . $upstreamStatus . '.';
                    return 0;
                }
                $ct = strtolower((string) ($upstreamHeaders['content-type'] ?? ''));
                $headSample = ltrim(substr($chunk, 0, 200));
                if (
                    str_contains($ct, 'text/html') ||
                    stripos($headSample, '<!doctype html') === 0 ||
                    stripos($headSample, '<html') === 0
                ) {
                    $abortReason = 'File Google Drive mengembalikan HTML. Pastikan akses folder/file diset "Siapa saja yang memiliki link — Pelihat".';
                    return 0;
                }

                $outCt = ($ct !== '' && !str_contains($ct, 'octet-stream'))
                    ? (string) $upstreamHeaders['content-type']
                    : 'audio/mpeg';

                if (str_contains($outCt, ';')) {
                    $outCt = trim(explode(';', $outCt, 2)[0]);
                }

                while (ob_get_level() > 0) {
                    @ob_end_clean();
                }

                http_response_code($upstreamStatus);
                header('Content-Type: ' . $outCt);
                header('Cache-Control: public, max-age=86400');
                header('Pragma: public');
                header('Accept-Ranges: bytes');
                if (isset($upstreamHeaders['content-length']) && ctype_digit($upstreamHeaders['content-length'])) {
                    header('Content-Length: ' . $upstreamHeaders['content-length']);
                }
                if (isset($upstreamHeaders['content-range'])) {
                    header('Content-Range: ' . $upstreamHeaders['content-range']);
                }
                $headersSent = true;
            }

            $bytesSent += $chunkLen;
            if ($bytesSent > $maxBytes) {
                $abortReason = 'Ukuran file audio melebihi batas maksimum 50 MB.';
                return 0;
            }
            echo $chunk;
            flush();
            return $chunkLen;
        });
    }

    $ok = curl_exec($ch);
    $curlErr = curl_error($ch);
    $effectiveUrl = (string) curl_getinfo($ch, CURLINFO_EFFECTIVE_URL);
    curl_close($ch);

    if ($isHead) {
        if (!$ok || !isAllowedDriveAudioUrl($effectiveUrl) || ($upstreamStatus !== 200 && $upstreamStatus !== 206)) {
            return ['ok' => false, 'status' => 502, 'error' => $curlErr ?: 'Gagal memeriksa file audio Google Drive.'];
        }
        $ct = strtolower((string) ($upstreamHeaders['content-type'] ?? ''));
        if (str_contains($ct, 'text/html')) {
            return ['ok' => false, 'status' => 502, 'error' => 'File Google Drive belum diset publik (Anyone with the link - Viewer).'];
        }
        $outCt = ($ct !== '' && !str_contains($ct, 'octet-stream'))
            ? trim(explode(';', (string) $upstreamHeaders['content-type'], 2)[0])
            : 'audio/mpeg';
        http_response_code($upstreamStatus);
        header('Content-Type: ' . $outCt);
        header('Cache-Control: public, max-age=86400');
        header('Pragma: public');
        header('Accept-Ranges: bytes');
        if (isset($upstreamHeaders['content-length']) && ctype_digit($upstreamHeaders['content-length'])) {
            header('Content-Length: ' . $upstreamHeaders['content-length']);
        }
        if (isset($upstreamHeaders['content-range'])) {
            header('Content-Range: ' . $upstreamHeaders['content-range']);
        }
        return ['ok' => true, 'headersSent' => true];
    }

    if ($headersSent) {
        return ['ok' => true, 'headersSent' => true];
    }

    return [
        'ok' => false,
        'status' => ($upstreamStatus === 404 ? 404 : 502),
        'error' => $abortReason !== '' ? $abortReason : ($curlErr !== '' ? 'Gagal mengambil audio: ' . $curlErr : 'Gagal memutar file audio dari Google Drive.'),
    ];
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
        'subtopic_audios' => new stdClass(),
    ];
    if (!$row) {
        return $default;
    }
    $cfg = json_decode($row['config_json'], true);
    if (!is_array($cfg)) {
        return $default;
    }
    $cfg['kajian_markers'] = sanitizeKajianMarkers($cfg['kajian_markers'] ?? null);
    $cfg['subtopic_audios'] = sanitizeSubtopicAudios($cfg['subtopic_audios'] ?? null);
    return $cfg;
}

try {
    $pdo = getDb($config);
} catch (Throwable $e) {
    error_log('Mudzakaroh DB Error: ' . $e->getMessage());
    respond(500, ['ok' => false, 'error' => 'Koneksi database gagal. Silakan coba beberapa saat lagi.']);
}

$action = trim((string) ($_GET['action'] ?? 'health'));
$ttlDays = (int) ($config['session_ttl_days'] ?? 14);
$adminTtlHours = (int) ($config['admin_session_ttl_hours'] ?? 12);

$getActions = ['health', 'get_access_config', 'get_state', 'get_leaderboard', 'admin_list_users'];
$postActions = [
    'register',
    'login',
    'admin_login',
    'admin_demote',
    'logout',
    'save_progress',
    'admin_reset_user_password',
    'save_access_config',
    'change_admin_pin',
];

if ($action === 'stream_audio') {
    if ($method !== 'GET' && $method !== 'HEAD') {
        respond(405, ['ok' => false, 'error' => 'Metode HTTP harus GET atau HEAD untuk stream_audio.']);
    }
} elseif (in_array($action, $getActions, true) && $method !== 'GET') {
    respond(405, ['ok' => false, 'error' => 'Metode HTTP harus GET untuk action ini.']);
}
if (in_array($action, $postActions, true) && $method !== 'POST') {
    respond(405, ['ok' => false, 'error' => 'Metode HTTP harus POST untuk action ini.']);
}

switch ($action) {
    case 'stream_audio': {
        $rawId = trim((string) ($_GET['id'] ?? ''));
        $fileId = extractDriveFileId($rawId);
        if ($fileId === '') {
            respond(400, ['ok' => false, 'error' => 'ID file Google Drive tidak valid.']);
        }

        // Strict allowlist: hanya izinkan File ID yang benar-benar terdaftar di subtopic_audios
        $cfg = loadAccessConfig($pdo);
        $audios = is_array($cfg['subtopic_audios'] ?? null) ? $cfg['subtopic_audios'] : [];
        $registered = false;
        foreach ($audios as $entry) {
            if (is_array($entry) && (($entry['driveFileId'] ?? '') === $fileId)) {
                $registered = true;
                break;
            }
        }
        if (!$registered) {
            respond(404, ['ok' => false, 'error' => 'Audio sub-bab tidak terdaftar pada sistem.']);
        }

        $rangeHeader = trim((string) ($_SERVER['HTTP_RANGE'] ?? ''));
        $isHead = ($method === 'HEAD');
        $candidates = [
            'https://drive.usercontent.google.com/download?id=' . rawurlencode($fileId) . '&export=download&confirm=t',
            'https://drive.google.com/uc?export=download&confirm=t&id=' . rawurlencode($fileId),
        ];

        $lastErr = ['status' => 502, 'error' => 'Gagal memutar file audio dari Google Drive.'];
        foreach ($candidates as $url) {
            $res = streamDriveAudioFromUrl($url, $rangeHeader, $isHead);
            if (!empty($res['ok'])) {
                exit;
            }
            $lastErr = $res;
        }

        respond((int) ($lastErr['status'] ?? 502), [
            'ok' => false,
            'error' => (string) ($lastErr['error'] ?? 'Gagal memutar file audio dari Google Drive.'),
        ]);
        break;
    }

    case 'health':
        respond(200, [
            'ok' => true,
            'service' => 'mudzakaroh-maktabah-api',
            'server_time' => gmdate('c'),
        ]);
        break;

    case 'register': {
        $ipKey = rateKey('register_ip', getClientIp());
        assertNotRateLimited($pdo, $ipKey);

        $body = readJsonBody();
        $name = truncateSafe((string) ($body['name'] ?? ''), 150);
        $username = strtolower(trim((string) ($body['username'] ?? '')));
        $classCode = truncateSafe((string) ($body['classCode'] ?? 'Pelajar Umum'), 100) ?: 'Pelajar Umum';
        $password = (string) ($body['password'] ?? '');

        if ($name === '' || $username === '' || strlen($password) < 8 || strlen($password) > 128) {
            respond(400, ['ok' => false, 'error' => 'Nama, username, dan kata sandi (8–128 karakter) wajib diisi.']);
        }
        if (strlen($username) > 100 || !preg_match('/^[a-z0-9._@+\-]+$/i', $username)) {
            respond(400, ['ok' => false, 'error' => 'Format username/email tidak valid.']);
        }

        $chk = $pdo->prepare('SELECT id FROM mudzakaroh_users WHERE username = ? LIMIT 1');
        $chk->execute([$username]);
        if ($chk->fetch()) {
            recordFailedAttempt($pdo, $ipKey, 20, 3600, 1800);
            respond(409, ['ok' => false, 'error' => 'Username/email ini sudah terdaftar. Silakan masuk.']);
        }

        $ins = $pdo->prepare('INSERT INTO mudzakaroh_users (username, password_hash, name, class_code, is_admin) VALUES (?, ?, ?, ?, 0)');
        $ins->execute([$username, password_hash($password, PASSWORD_DEFAULT), $name, $classCode]);
        $userId = (int) $pdo->lastInsertId();
        $token = createSession($pdo, $userId, false, $ttlDays, $adminTtlHours);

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

        if ($username === '' || $password === '') {
            respond(400, ['ok' => false, 'error' => 'Masukkan username/email dan kata sandi.']);
        }

        $ip = getClientIp();
        $ipKey = rateKey('login_ip', $ip);
        $userKey = rateKey('login_user', $ip . '|' . $username);
        assertNotRateLimited($pdo, $ipKey);
        assertNotRateLimited($pdo, $userKey);

        $stmt = $pdo->prepare('SELECT * FROM mudzakaroh_users WHERE username = ? LIMIT 1');
        $stmt->execute([$username]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password_hash'])) {
            recordFailedAttempt($pdo, $ipKey, 20, 900, 900);
            recordFailedAttempt($pdo, $userKey, 8, 900, 900);
            respond(401, ['ok' => false, 'error' => 'Username atau kata sandi salah.']);
        }

        clearRateLimit($pdo, $userKey);

        $userId = (int) $user['id'];
        $canAdmin = ((int) $user['is_admin']) === 1;
        // Login pelajar tidak langsung membuka hak Super Admin; gunakan admin_login untuk elevasi sesi
        $token = createSession($pdo, $userId, false, $ttlDays, $adminTtlHours);

        respond(200, [
            'ok' => true,
            'token' => $token,
            'user' => [
                'role' => 'student',
                'isAdmin' => false,
                'canAdmin' => $canAdmin,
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
        $ipKey = rateKey('admin_login_ip', getClientIp());
        assertNotRateLimited($pdo, $ipKey);

        $body = readJsonBody();
        $pin = trim((string) ($body['pin'] ?? ''));
        if (!verifyAdminPin($pdo, $config, $pin)) {
            recordFailedAttempt($pdo, $ipKey, 5, 900, 1800);
            respond(401, ['ok' => false, 'error' => 'PIN / kata sandi Super Admin salah.']);
        }

        clearRateLimit($pdo, $ipKey);

        $session = authenticateSession($pdo);
        if ($session) {
            $userId = (int) $session['user_id'];
            // Rotasi token saat elevasi sesi untuk mencegah session fixation
            $delOld = $pdo->prepare('DELETE FROM mudzakaroh_sessions WHERE token = ?');
            $delOld->execute([$session['token_hash']]);
            $token = createSession($pdo, $userId, true, $ttlDays, $adminTtlHours);
            $user = [
                'role' => 'student',
                'isAdmin' => true,
                'canAdmin' => true,
                'username' => $session['username'],
                'name' => $session['name'],
                'classCode' => $session['class_code'],
            ];
        } else {
            $stmt = $pdo->query('SELECT * FROM mudzakaroh_users WHERE is_admin = 1 ORDER BY id ASC LIMIT 1');
            $row = $stmt->fetch();
            if (!$row) {
                respond(403, ['ok' => false, 'error' => 'Akun Super Admin belum tersedia di database.']);
            }
            $userId = (int) $row['id'];
            $token = createSession($pdo, $userId, true, $ttlDays, $adminTtlHours);
            $user = [
                'role' => 'student',
                'isAdmin' => true,
                'canAdmin' => true,
                'username' => $row['username'],
                'name' => $row['name'] ?: 'Azhar Hajid',
                'classCode' => $row['class_code'] ?: 'Maktabah Imam Syatiby',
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

    case 'admin_demote': {
        $session = authenticateSession($pdo);
        if (!$session) {
            respond(401, ['ok' => false, 'error' => 'Sesi tidak valid atau telah berakhir.']);
        }
        $userId = (int) $session['user_id'];
        $delOld = $pdo->prepare('DELETE FROM mudzakaroh_sessions WHERE token = ?');
        $delOld->execute([$session['token_hash']]);
        $newToken = createSession($pdo, $userId, false, $ttlDays, $adminTtlHours);

        respond(200, [
            'ok' => true,
            'token' => $newToken,
            'user' => [
                'role' => 'student',
                'isAdmin' => false,
                'canAdmin' => ((int) $session['is_admin']) === 1,
                'username' => $session['username'],
                'name' => $session['name'],
                'classCode' => $session['class_code'],
            ],
        ]);
        break;
    }

    case 'logout': {
        $rawToken = getBearerToken();
        if ($rawToken) {
            $del = $pdo->prepare('DELETE FROM mudzakaroh_sessions WHERE token = ?');
            $del->execute([hashSessionToken($rawToken)]);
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
        $isAdminSession = ((int) $session['is_admin_session']) === 1;
        respond(200, [
            'ok' => true,
            'user' => [
                'role' => 'student',
                'isAdmin' => $isAdminSession,
                'canAdmin' => ((int) $session['is_admin']) === 1 || $isAdminSession,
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

        $completedUnits = sanitizeCompletedUnits($body['completedUnits'] ?? null);
        $quizAnswers = sanitizeQuizAnswers($body['quizAnswers'] ?? null);
        $bookmarks = sanitizeBookmarks($body['bookmarks'] ?? null);
        $flaggedQuestions = sanitizeFlaggedQuestions($body['flaggedQuestions'] ?? null);
        $preferences = sanitizePreferences($body['preferences'] ?? null);
        $scoreSummary = sanitizeScoreSummary($body['scoreSummary'] ?? null);
        if ($scoreSummary !== null) {
            $preferences['scoreSummary'] = $scoreSummary;
        }
        $preferencesOut = count($preferences) > 0 ? $preferences : new stdClass();
        $clientUpdatedAt = max(0, (int) ($body['clientUpdatedAt'] ?? round(microtime(true) * 1000)));

        $completedJson = json_encode($completedUnits, JSON_UNESCAPED_UNICODE);
        $quizJson = json_encode($quizAnswers, JSON_UNESCAPED_UNICODE);
        $bmJson = json_encode($bookmarks, JSON_UNESCAPED_UNICODE);
        $flagJson = json_encode($flaggedQuestions, JSON_UNESCAPED_UNICODE);
        $prefJson = json_encode($preferencesOut, JSON_UNESCAPED_UNICODE);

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

    case 'get_leaderboard': {
        $session = authenticateSession($pdo);
        if (!$session) {
            respond(401, ['ok' => false, 'error' => 'Sesi tidak valid atau telah berakhir.']);
        }
        $currentUserId = (int) $session['user_id'];
        $stmt = $pdo->query('
            SELECT u.id, u.username, u.name, u.class_code,
                   p.completed_units_json, p.quiz_answers_json, p.preferences_json, p.updated_at
            FROM mudzakaroh_users u
            LEFT JOIN mudzakaroh_progress p ON p.user_id = u.id
        ');
        $entries = [];
        while ($row = $stmt->fetch()) {
            $prefs = json_decode((string) ($row['preferences_json'] ?? ''), true);
            $summary = sanitizeScoreSummary($prefs['scoreSummary'] ?? null);
            $completedArr = json_decode((string) ($row['completed_units_json'] ?? ''), true);
            $completedCount = is_array($completedArr) ? count($completedArr) : 0;
            $quizArr = json_decode((string) ($row['quiz_answers_json'] ?? ''), true);

            $totalCorrect = 0;
            $totalAnswered = 0;
            $totalQuestions = 0;
            $score = 0;
            $books = new stdClass();

            if ($summary !== null) {
                $totalCorrect = $summary['totalCorrect'];
                $totalAnswered = $summary['totalAnswered'];
                $totalQuestions = $summary['totalQuestions'];
                $score = $summary['score'] ?: ($totalAnswered > 0 ? (int) round(($totalCorrect / $totalAnswered) * 100) : 0);
                $completedCount = $summary['completedUnits'];
                $books = $summary['books'];
            } elseif (is_array($quizArr)) {
                foreach ($quizArr as $ansMap) {
                    if (is_array($ansMap)) {
                        $totalAnswered += count($ansMap);
                    }
                }
            }

            if ($totalAnswered > 0 || $completedCount > 0) {
                $entries[] = [
                    'participantKey' => substr(hash('sha256', 'lb:' . $row['id'] . ':' . $row['username']), 0, 16),
                    'isMe' => ((int) $row['id']) === $currentUserId,
                    'name' => (string) $row['name'],
                    'classCode' => (string) $row['class_code'],
                    'totalCorrect' => $totalCorrect,
                    'totalAnswered' => $totalAnswered,
                    'totalQuestions' => $totalQuestions,
                    'score' => $score,
                    'completedUnits' => $completedCount,
                    'books' => $books,
                    'updatedAt' => (string) ($row['updated_at'] ?? ''),
                ];
            }
        }

        usort($entries, function (array $a, array $b): int {
            if ($b['totalCorrect'] !== $a['totalCorrect']) return $b['totalCorrect'] <=> $a['totalCorrect'];
            if ($b['score'] !== $a['score']) return $b['score'] <=> $a['score'];
            if ($b['completedUnits'] !== $a['completedUnits']) return $b['completedUnits'] <=> $a['completedUnits'];
            return strcmp((string) $a['name'], (string) $b['name']);
        });

        respond(200, [
            'ok' => true,
            'leaderboard' => $entries,
        ]);
        break;
    }

    case 'admin_list_users': {
        $session = authenticateSession($pdo);
        if (!$session) {
            respond(401, ['ok' => false, 'error' => 'Sesi tidak valid atau telah berakhir.']);
        }
        if (((int) $session['is_admin_session']) !== 1) {
            respond(403, ['ok' => false, 'error' => 'Akses ditolak. Memerlukan sesi Super Admin.']);
        }
        $stmt = $pdo->query('SELECT id, username, name, class_code, is_admin, created_at FROM mudzakaroh_users ORDER BY name ASC, id ASC');
        $users = [];
        while ($row = $stmt->fetch()) {
            $users[] = [
                'id' => (int) $row['id'],
                'username' => $row['username'],
                'name' => $row['name'],
                'classCode' => $row['class_code'],
                'isAdmin' => ((int) $row['is_admin']) === 1,
                'createdAt' => (string) ($row['created_at'] ?? ''),
            ];
        }
        respond(200, [
            'ok' => true,
            'users' => $users,
        ]);
        break;
    }

    case 'admin_reset_user_password': {
        $session = authenticateSession($pdo);
        if (!$session) {
            respond(401, ['ok' => false, 'error' => 'Sesi tidak valid atau telah berakhir.']);
        }
        if (((int) $session['is_admin_session']) !== 1) {
            respond(403, ['ok' => false, 'error' => 'Akses ditolak. Memerlukan sesi Super Admin.']);
        }
        $body = readJsonBody();
        $targetUsername = strtolower(trim((string) ($body['username'] ?? '')));
        $targetId = (int) ($body['userId'] ?? 0);
        $newPassword = (string) ($body['newPassword'] ?? '');

        if ((!$targetUsername && $targetId <= 0) || strlen($newPassword) < 8 || strlen($newPassword) > 128) {
            respond(400, ['ok' => false, 'error' => 'Pilih akun pelajar dan masukkan kata sandi baru (8–128 karakter).']);
        }

        if ($targetId > 0) {
            $stmt = $pdo->prepare('SELECT id, username, name, is_admin FROM mudzakaroh_users WHERE id = ? LIMIT 1');
            $stmt->execute([$targetId]);
        } else {
            $stmt = $pdo->prepare('SELECT id, username, name, is_admin FROM mudzakaroh_users WHERE username = ? LIMIT 1');
            $stmt->execute([$targetUsername]);
        }
        $target = $stmt->fetch();
        if (!$target) {
            respond(404, ['ok' => false, 'error' => 'Akun pelajar tidak ditemukan.']);
        }
        if (((int) $target['is_admin']) === 1) {
            respond(403, ['ok' => false, 'error' => 'Gunakan menu Ganti Sandi Admin untuk mengubah sandi Super Admin.']);
        }

        $upd = $pdo->prepare('UPDATE mudzakaroh_users SET password_hash = ? WHERE id = ?');
        $upd->execute([password_hash($newPassword, PASSWORD_DEFAULT), (int) $target['id']]);

        // Putuskan semua sesi pelajar agar login ulang dengan sandi baru
        $del = $pdo->prepare('DELETE FROM mudzakaroh_sessions WHERE user_id = ?');
        $del->execute([(int) $target['id']]);

        respond(200, [
            'ok' => true,
            'message' => 'Kata sandi untuk ' . $target['name'] . ' (' . $target['username'] . ') berhasil direset.',
        ]);
        break;
    }

    case 'save_access_config': {
        $session = authenticateSession($pdo);
        if (!$session) {
            respond(401, ['ok' => false, 'error' => 'Sesi tidak valid atau telah berakhir.']);
        }
        if (((int) $session['is_admin_session']) !== 1) {
            respond(403, ['ok' => false, 'error' => 'Akses ditolak. Memerlukan sesi Super Admin.']);
        }
        $body = readJsonBody();
        $existingCfg = loadAccessConfig($pdo);
        $lockedBooks = sanitizeCompletedUnits($body['locked_books'] ?? null);
        $lockedMaterials = sanitizeCompletedUnits($body['locked_materials'] ?? null);
        $lockedQuizzes = sanitizeCompletedUnits($body['locked_quizzes'] ?? null);
        $kajianMarkers = array_key_exists('kajian_markers', $body)
            ? sanitizeKajianMarkers($body['kajian_markers'])
            : $existingCfg['kajian_markers'];
        $subtopicAudios = array_key_exists('subtopic_audios', $body)
            ? sanitizeSubtopicAudios($body['subtopic_audios'])
            : $existingCfg['subtopic_audios'];

        $cfg = [
            'updated_at' => gmdate('Y-m-d'),
            'locked_books' => $lockedBooks,
            'locked_materials' => $lockedMaterials,
            'locked_quizzes' => $lockedQuizzes,
            'kajian_markers' => $kajianMarkers,
            'subtopic_audios' => $subtopicAudios,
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
        if (!$session) {
            respond(401, ['ok' => false, 'error' => 'Sesi tidak valid atau telah berakhir.']);
        }
        if (((int) $session['is_admin_session']) !== 1) {
            respond(403, ['ok' => false, 'error' => 'Akses ditolak. Memerlukan sesi Super Admin.']);
        }

        $ipKey = rateKey('change_admin_pin', getClientIp() . '|' . $session['user_id']);
        assertNotRateLimited($pdo, $ipKey);

        $body = readJsonBody();
        $currentPin = trim((string) ($body['currentPin'] ?? ''));
        $newPin = trim((string) ($body['newPin'] ?? ''));

        if (!verifyAdminPin($pdo, $config, $currentPin)) {
            recordFailedAttempt($pdo, $ipKey, 5, 900, 1800);
            respond(403, ['ok' => false, 'error' => 'PIN / kata sandi Super Admin lama salah.']);
        }
        if (strlen($newPin) < 8 || strlen($newPin) > 128) {
            respond(400, ['ok' => false, 'error' => 'PIN / kata sandi Super Admin baru harus 8–128 karakter.']);
        }

        clearRateLimit($pdo, $ipKey);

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
