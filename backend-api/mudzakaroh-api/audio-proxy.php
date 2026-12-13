<?php
/**
 * audio-proxy.php — Proxy CORS-Free & Cache Lokal Terversi untuk Paket Audio Google Drive (v2 Studio Male Charon)
 * Letakkan di: backend-api/mudzakaroh-api/audio-proxy.php
 *
 * Pemakaian dari Web/PWA & Android:
 *   GET /audio-proxy.php?manifest=1
 *   GET /audio-proxy.php?id=1Gk7M8x2RAycqSd4arqZXdZieo817fV_W
 *   GET /audio-proxy.php?book=taqrib_dar_taarudh&unit=1&sub=1
 */

declare(strict_types=1);

const AUDIO_CACHE_VERSION = 'v2_male_studio';
const MANIFEST_ID = '1nnbJWvhWBQxp8m42sBcTA8y6UxQ9tjoZ';
const MANIFEST_CACHE_TTL_SEC = 3600;
const PACK_CACHE_TTL_SEC = 604800;
const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024;

// Whitelist ketat file_id Google Drive resmi (v2 Studio Male Charon, 203 sub-bab)
const ALLOWED_FILES = [
    '1nnbJWvhWBQxp8m42sBcTA8y6UxQ9tjoZ' => [
        'name' => 'audio_manifest_male_studio.json',
        'mime' => 'application/json; charset=utf-8',
        'kind' => 'json',
    ],
    '1Gk7M8x2RAycqSd4arqZXdZieo817fV_W' => [
        'name' => 'taqrib_audio_male_studio_part1_u01_u05.zip',
        'mime' => 'application/zip',
        'kind' => 'zip',
        'book_id' => 'taqrib_dar_taarudh',
        'units' => [1, 5],
    ],
    '1Zp9jcqv_E2-rw2Hba-bU0IXHn6jt7znJ' => [
        'name' => 'taqrib_audio_male_studio_part2_u06_u11.zip',
        'mime' => 'application/zip',
        'kind' => 'zip',
        'book_id' => 'taqrib_dar_taarudh',
        'units' => [6, 11],
    ],
    '1URE2T9pKigu-s7d8VK9kRDveshVZcKQR' => [
        'name' => 'ushul_audio_male_studio_part1_u01_u05.zip',
        'mime' => 'application/zip',
        'kind' => 'zip',
        'book_id' => 'ushul_fiqh_sulami',
        'units' => [1, 5],
    ],
    '1CT1Wj1Gj5n-PC2nVmHAz3_ihBEYy0ueQ' => [
        'name' => 'ushul_audio_male_studio_part2_u06_u10.zip',
        'mime' => 'application/zip',
        'kind' => 'zip',
        'book_id' => 'ushul_fiqh_sulami',
        'units' => [6, 10],
    ],
    '1g-QOkJrsrKZTDonZDuith3xrOHr9jeGs' => [
        'name' => 'ushul_audio_male_studio_part3_u11_u13.zip',
        'mime' => 'application/zip',
        'kind' => 'zip',
        'book_id' => 'ushul_fiqh_sulami',
        'units' => [11, 13],
    ],
    '1baVqdDYXQV6Vco2G-TyhR6Z909kFuJRJ' => [
        'name' => 'ushul_audio_male_studio_part4_u14_u17.zip',
        'mime' => 'application/zip',
        'kind' => 'zip',
        'book_id' => 'ushul_fiqh_sulami',
        'units' => [14, 17],
    ],
    '1B7MtgYxRf1p5tRiDyOamK6VyS298rZpv' => [
        'name' => 'ushul_audio_male_studio_part5_u18_u20.zip',
        'mime' => 'application/zip',
        'kind' => 'zip',
        'book_id' => 'ushul_fiqh_sulami',
        'units' => [18, 20],
    ],
    '1Za3mH4K8RdA3AEc-jn8Ut28jNHNshz_Y' => [
        'name' => 'ushul_audio_male_studio_part6_u21_u25.zip',
        'mime' => 'application/zip',
        'kind' => 'zip',
        'book_id' => 'ushul_fiqh_sulami',
        'units' => [21, 25],
    ],
    '1WbcBQFkepJ9B6AM1HkI408u7ojJAanXR' => [
        'name' => 'ushul_audio_male_studio_part7_u26_u31.zip',
        'mime' => 'application/zip',
        'kind' => 'zip',
        'book_id' => 'ushul_fiqh_sulami',
        'units' => [26, 31],
    ],
];

// Header CORS (bebas blokir browser pada Web/PWA)
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, HEAD, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, Range');
header('Access-Control-Expose-Headers: Content-Length, Content-Range, Accept-Ranges, Content-Type, X-Audio-Version');
header('X-Content-Type-Options: nosniff');
header('X-Audio-Version: ' . AUDIO_CACHE_VERSION);

$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}
if ($method !== 'GET' && $method !== 'HEAD') {
    respondJsonError(405, 'Metode HTTP harus GET atau HEAD.');
}
$isHead = ($method === 'HEAD');

function respondJsonError(int $status, string $message, array $extra = []): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    echo json_encode(array_merge(['ok' => false, 'error' => $message], $extra), JSON_UNESCAPED_UNICODE);
    exit;
}

function isAllowedDriveHostUrl(string $url): bool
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

function getVersionedCacheBaseDir(): string
{
    $rootDir = __DIR__ . '/storage/audio_cache';
    $versionedDir = $rootDir . '/' . AUDIO_CACHE_VERSION;
    if (!is_dir($versionedDir)) {
        @mkdir($versionedDir, 0755, true);
    }

    // Bersihkan file cache v1 lama di root storage/audio_cache/ sekali saja agar tidak bentrok / memenuhi disk
    $markerFile = $versionedDir . '/.cleaned_legacy_v1';
    if (!is_file($markerFile) && is_dir($rootDir)) {
        $entries = @scandir($rootDir);
        if (is_array($entries)) {
            foreach ($entries as $entry) {
                if ($entry === '.' || $entry === '..' || $entry === AUDIO_CACHE_VERSION || $entry === '.htaccess') {
                    continue;
                }
                $full = $rootDir . '/' . $entry;
                if (is_file($full)) {
                    @unlink($full);
                }
            }
        }
        @file_put_contents($markerFile, gmdate('c'));
    }

    return $versionedDir;
}

function isValidCachedFile(string $path, string $kind): bool
{
    if (!is_file($path)) {
        return false;
    }
    $size = filesize($path);
    if ($size === false || $size < 100) {
        return false;
    }
    if ($kind === 'zip') {
        $sig = @file_get_contents($path, false, null, 0, 4);
        return $sig === "PK\x03\x04";
    }
    if ($kind === 'json') {
        $raw = @file_get_contents($path);
        if ($raw === false) {
            return false;
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) && isset($decoded['books']) && is_array($decoded['books']);
    }
    return true;
}

function ensureCachedDriveFile(string $fileId, array $meta): string
{
    if (!function_exists('curl_init')) {
        respondJsonError(500, 'Ekstensi PHP cURL tidak tersedia di server.');
    }

    $cacheDir = getVersionedCacheBaseDir();
    $safeName = preg_replace('/[^a-zA-Z0-9._-]/', '_', (string) $meta['name']);
    $cachePath = $cacheDir . '/' . $fileId . '_' . $safeName;
    $kind = (string) ($meta['kind'] ?? 'zip');
    $ttl = ($kind === 'json') ? MANIFEST_CACHE_TTL_SEC : PACK_CACHE_TTL_SEC;

    if (is_file($cachePath) && (time() - (int) @filemtime($cachePath)) < $ttl) {
        if (isValidCachedFile($cachePath, $kind)) {
            return $cachePath;
        }
        @unlink($cachePath);
    }

    $lockPath = $cachePath . '.lock';
    $lockFp = @fopen($lockPath, 'cb');
    if ($lockFp) {
        @flock($lockFp, LOCK_EX);
        clearstatcache(true, $cachePath);
        if (is_file($cachePath) && (time() - (int) @filemtime($cachePath)) < $ttl && isValidCachedFile($cachePath, $kind)) {
            @flock($lockFp, LOCK_UN);
            @fclose($lockFp);
            return $cachePath;
        }
    }

    $candidates = [
        'https://drive.usercontent.google.com/download?id=' . rawurlencode($fileId) . '&export=download&confirm=t',
        'https://drive.google.com/uc?export=download&confirm=t&id=' . rawurlencode($fileId),
    ];

    $lastError = 'Gagal mengunduh dari Google Drive. Pastikan izin folder disetel Viewer publik.';

    foreach ($candidates as $url) {
        $tmpPath = $cachePath . '.' . bin2hex(random_bytes(6)) . '.tmp';
        $fp = @fopen($tmpPath, 'wb');
        if (!$fp) {
            respondJsonError(500, 'Folder storage/audio_cache tidak dapat ditulisi.');
        }

        $bytesWritten = 0;
        $aborted = '';
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_MAXREDIRS => 6,
            CURLOPT_CONNECTTIMEOUT => 15,
            CURLOPT_TIMEOUT => 120,
            CURLOPT_USERAGENT => 'MudzakarohMaktabahProxy/2.0',
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_RETURNTRANSFER => false,
            CURLOPT_WRITEFUNCTION => function ($curl, string $chunk) use ($fp, &$bytesWritten, &$aborted, $kind): int {
                $len = strlen($chunk);
                if ($bytesWritten === 0) {
                    $eff = (string) curl_getinfo($curl, CURLINFO_EFFECTIVE_URL);
                    if (!isAllowedDriveHostUrl($eff)) {
                        $aborted = 'Redirect host Google Drive tidak diizinkan.';
                        return 0;
                    }
                    if ($kind === 'zip' && $len >= 4 && substr($chunk, 0, 4) !== "PK\x03\x04") {
                        $aborted = 'File Google Drive bukan arsip ZIP yang valid (kemungkinan HTML/izin publik belum aktif).';
                        return 0;
                    }
                    if ($kind === 'json') {
                        $sample = ltrim(substr($chunk, 0, 120));
                        if (stripos($sample, '<!doctype') === 0 || stripos($sample, '<html') === 0) {
                            $aborted = 'Manifest Google Drive mengembalikan HTML. Pastikan izin file disetel Viewer publik.';
                            return 0;
                        }
                    }
                }
                $bytesWritten += $len;
                if ($bytesWritten > MAX_DOWNLOAD_BYTES) {
                    $aborted = 'Ukuran paket audio melebihi batas maksimum 25 MB.';
                    return 0;
                }
                $written = fwrite($fp, $chunk);
                return $written === false ? 0 : $written;
            },
        ]);
        if (defined('CURLOPT_PROTOCOLS') && defined('CURLPROTO_HTTPS')) {
            curl_setopt($ch, CURLOPT_PROTOCOLS, CURLPROTO_HTTPS);
        }
        if (defined('CURLOPT_REDIR_PROTOCOLS') && defined('CURLPROTO_HTTPS')) {
            curl_setopt($ch, CURLOPT_REDIR_PROTOCOLS, CURLPROTO_HTTPS);
        }

        $ok = curl_exec($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr = curl_error($ch);
        $effectiveUrl = (string) curl_getinfo($ch, CURLINFO_EFFECTIVE_URL);
        curl_close($ch);
        fclose($fp);

        if (
            $ok &&
            $aborted === '' &&
            $httpCode >= 200 &&
            $httpCode < 300 &&
            isAllowedDriveHostUrl($effectiveUrl) &&
            isValidCachedFile($tmpPath, $kind)
        ) {
            if (@rename($tmpPath, $cachePath)) {
                if ($lockFp) {
                    @flock($lockFp, LOCK_UN);
                    @fclose($lockFp);
                }
                return $cachePath;
            }
        }
        @unlink($tmpPath);
        $lastError = $aborted !== '' ? $aborted : ($curlErr !== '' ? $curlErr : 'HTTP ' . $httpCode);
    }

    if ($lockFp) {
        @flock($lockFp, LOCK_UN);
        @fclose($lockFp);
    }

    // Jika refresh gagal tetapi cache lama yang valid masih ada, tetap layani agar tidak downtime
    if (isValidCachedFile($cachePath, $kind)) {
        return $cachePath;
    }

    respondJsonError(502, $lastError);
}

function serveFileWithRange(string $filePath, string $contentType, string $downloadName, int $maxAge, bool $isHead): void
{
    $size = filesize($filePath);
    if ($size === false || $size <= 0) {
        respondJsonError(404, 'File audio cache tidak ditemukan atau kosong.');
    }

    $rangeHeader = trim((string) ($_SERVER['HTTP_RANGE'] ?? ''));
    $start = 0;
    $end = $size - 1;
    $status = 200;

    if ($rangeHeader !== '' && preg_match('/^bytes=(\d*)-(\d*)$/i', $rangeHeader, $m) === 1) {
        $rStart = $m[1];
        $rEnd = $m[2];
        if ($rStart === '' && $rEnd !== '') {
            $suffix = (int) $rEnd;
            if ($suffix > 0) {
                $start = max(0, $size - $suffix);
                $end = $size - 1;
                $status = 206;
            }
        } elseif ($rStart !== '') {
            $start = (int) $rStart;
            $end = ($rEnd !== '') ? min($size - 1, (int) $rEnd) : ($size - 1);
            if ($start >= $size || $start > $end) {
                http_response_code(416);
                header('Content-Range: bytes */' . $size);
                exit;
            }
            $status = 206;
        }
    }

    $length = $end - $start + 1;
    while (ob_get_level() > 0) {
        @ob_end_clean();
    }

    http_response_code($status);
    header('Content-Type: ' . $contentType);
    header('Accept-Ranges: bytes');
    header('Content-Length: ' . (string) $length);
    header('Cache-Control: public, max-age=' . $maxAge);
    header('Pragma: public');
    if ($downloadName !== '') {
        $safeDl = preg_replace('/[^a-zA-Z0-9._-]/', '_', $downloadName);
        header('Content-Disposition: inline; filename="' . $safeDl . '"');
    }
    if ($status === 206) {
        header('Content-Range: bytes ' . $start . '-' . $end . '/' . $size);
    }

    if ($isHead) {
        exit;
    }

    $fp = fopen($filePath, 'rb');
    if (!$fp) {
        exit;
    }
    if ($start > 0) {
        fseek($fp, $start);
    }
    $remaining = $length;
    while ($remaining > 0 && !feof($fp)) {
        $chunkSize = min(65536, $remaining);
        $buf = fread($fp, $chunkSize);
        if ($buf === false || $buf === '') {
            break;
        }
        echo $buf;
        flush();
        $remaining -= strlen($buf);
    }
    fclose($fp);
    exit;
}

// Mode 1: Streaming cepat 1 track MP3 per sub-bab (?book=<book_id>&unit=<1..99>&sub=<1..99>)
if (isset($_GET['book']) && isset($_GET['unit']) && isset($_GET['sub'])) {
    $bookId = trim((string) $_GET['book']);
    $unitNum = (int) $_GET['unit'];
    $subNum = (int) $_GET['sub'];

    if ($bookId === '' || $unitNum < 1 || $unitNum > 99 || $subNum < 1 || $subNum > 99) {
        respondJsonError(400, 'Parameter audio sub-bab tidak valid.');
    }

    $matchedId = '';
    $matchedMeta = null;
    foreach (ALLOWED_FILES as $fid => $item) {
        if (($item['kind'] ?? '') !== 'zip') {
            continue;
        }
        if (($item['book_id'] ?? '') === $bookId) {
            $uRange = $item['units'] ?? [0, 0];
            if ($unitNum >= (int) $uRange[0] && $unitNum <= (int) $uRange[1]) {
                $matchedId = $fid;
                $matchedMeta = $item;
                break;
            }
        }
    }

    if ($matchedId === '' || $matchedMeta === null) {
        respondJsonError(404, 'Paket audio v2 untuk unit tersebut tidak ditemukan.');
    }

    $uPad = str_pad((string) $unitNum, 2, '0', STR_PAD_LEFT);
    $sPad = str_pad((string) $subNum, 2, '0', STR_PAD_LEFT);
    $entryName = 'audio/' . $bookId . '/u' . $uPad . '_s' . $sPad . '.mp3';
    $shortName = 'u' . $uPad . '_s' . $sPad . '.mp3';

    $extractDir = getVersionedCacheBaseDir() . '/extracted';
    if (!is_dir($extractDir)) {
        @mkdir($extractDir, 0755, true);
    }
    $extractedPath = $extractDir . '/' . $bookId . '_u' . $uPad . '_s' . $sPad . '.mp3';

    if (is_file($extractedPath) && filesize($extractedPath) > 500 && (time() - (int) @filemtime($extractedPath)) < PACK_CACHE_TTL_SEC) {
        serveFileWithRange($extractedPath, 'audio/mpeg', $shortName, PACK_CACHE_TTL_SEC, $isHead);
    }

    if (!class_exists('ZipArchive')) {
        respondJsonError(501, 'zip_ext_missing', ['packId' => $matchedId]);
    }

    $zipPath = ensureCachedDriveFile($matchedId, $matchedMeta);
    $zip = new ZipArchive();
    if ($zip->open($zipPath) !== true) {
        @unlink($zipPath);
        respondJsonError(502, 'Arsip paket audio v2 rusak, silakan coba lagi.');
    }

    $data = $zip->getFromName($entryName);
    if ($data === false) {
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $statName = (string) $zip->getNameIndex($i);
            if (str_ends_with($statName, '/' . $shortName) || $statName === $shortName) {
                $data = $zip->getFromIndex($i);
                break;
            }
        }
    }
    $zip->close();

    if ($data === false || strlen($data) < 500) {
        respondJsonError(404, 'Track audio sub-bab tidak ditemukan di dalam paket v2.');
    }

    $tmpMp3 = $extractedPath . '.' . bin2hex(random_bytes(6)) . '.tmp';
    if (@file_put_contents($tmpMp3, $data) !== false) {
        @rename($tmpMp3, $extractedPath);
    } else {
        @unlink($tmpMp3);
    }

    if (is_file($extractedPath) && filesize($extractedPath) > 500) {
        serveFileWithRange($extractedPath, 'audio/mpeg', $shortName, PACK_CACHE_TTL_SEC, $isHead);
    }

    while (ob_get_level() > 0) {
        @ob_end_clean();
    }
    http_response_code(200);
    header('Content-Type: audio/mpeg');
    header('Content-Length: ' . (string) strlen($data));
    header('Cache-Control: public, max-age=' . PACK_CACHE_TTL_SEC);
    if (!$isHead) {
        echo $data;
    }
    exit;
}

// Mode 2: Manifest (?manifest=1) atau Paket ZIP (?id=<drive_file_id>)
$fileId = isset($_GET['manifest']) ? MANIFEST_ID : trim((string) ($_GET['id'] ?? ''));

if ($fileId === '' || !isset(ALLOWED_FILES[$fileId])) {
    respondJsonError(400, 'Invalid or unauthorized audio package id');
}

$meta = ALLOWED_FILES[$fileId];
$cachePath = ensureCachedDriveFile($fileId, $meta);
$maxAge = (($meta['kind'] ?? '') === 'json') ? MANIFEST_CACHE_TTL_SEC : 86400;
serveFileWithRange($cachePath, (string) $meta['mime'], (string) $meta['name'], $maxAge, $isHead);
