/**
 * Google Apps Script — Sinkronisasi Audio Ringkasan Sub-bab Google Drive
 * Akun Google Drive: mazharhajid@gmail.com
 * Proyek: Mudzakaroh Maktabah Imam Syatiby
 *
 * Cara pakai singkat:
 * 1. Buka https://script.google.com dengan akun mazharhajid@gmail.com → New Project.
 * 2. Tempel seluruh skrip ini, ganti ROOT_FOLDER_ID dengan ID folder Drive tempat file audio disimpan.
 * 3. Jalankan fungsi `generateAudioImportManifest()` dan izinkan akses Google Drive saat diminta.
 * 4. Skrip akan membuat/memperbarui file `audio_import_manifest.json` di dalam folder tersebut.
 * 5. Buka `audio_import_manifest.json`, salin seluruh isinya, lalu tempel di menu
 *    Super Admin → "Impor Massal Audio Drive (JSON)" di aplikasi Web atau Android.
 */

const CONFIG = {
  // Ambil ID folder dari URL Google Drive: https://drive.google.com/drive/folders/<FOLDER_ID_INI>
  ROOT_FOLDER_ID: 'TEMPEL_FOLDER_ID_GOOGLE_DRIVE_DI_SINI',

  // Jika true, setiap file audio yang cocok otomatis diatur "Anyone with the link — Viewer"
  // agar bisa langsung diputar & di-cache offline oleh aplikasi Web maupun Android.
  AUTO_SET_PUBLIC_VIEW: true,

  // Nama file JSON hasil pemindaian yang akan dibuat di dalam ROOT_FOLDER_ID
  OUTPUT_MANIFEST_NAME: 'audio_import_manifest.json',

  // Daftar book_id yang dikenal (otomatis juga mendukung kitab baru jika memakai pola {book_id}__{unit_id}__s{01}.mp3
  // atau diletakkan di subfolder bernama {book_id}).
  KNOWN_BOOK_IDS: [
    'ushul_fiqh_sulami',
    'taqrib_dar_taarudh'
  ],

  AUDIO_EXTENSIONS: ['mp3', 'm4a', 'wav', 'ogg', 'aac', 'opus', 'webm']
};

/**
 * Fungsi utama — jalankan fungsi ini dari menu Run di Apps Script Editor.
 */
function generateAudioImportManifest() {
  if (!CONFIG.ROOT_FOLDER_ID || CONFIG.ROOT_FOLDER_ID === 'TEMPEL_FOLDER_ID_GOOGLE_DRIVE_DI_SINI') {
    throw new Error('Silakan isi CONFIG.ROOT_FOLDER_ID terlebih dahulu dengan ID folder Google Drive Anda.');
  }

  const rootFolder = DriveApp.getFolderById(CONFIG.ROOT_FOLDER_ID);
  const subtopicAudios = {};
  const sidecarTranscripts = {};
  const skippedFiles = [];
  const permissionErrors = [];

  // 1. Kumpulkan semua file audio & file .txt transkrip opsional secara rekursif
  const audioRecords = [];
  scanFolderRecursive_(rootFolder, '', audioRecords, sidecarTranscripts);

  // 2. Proses setiap file audio yang ditemukan
  for (let i = 0; i < audioRecords.length; i++) {
    const rec = audioRecords[i];
    const parsed = parseAudioFilename_(rec.fileName, rec.folderBookId);
    if (!parsed) {
      skippedFiles.push(rec.relativePath);
      continue;
    }

    const file = rec.file;
    const fileId = file.getId();

    if (CONFIG.AUTO_SET_PUBLIC_VIEW) {
      try {
        const access = file.getSharingAccess();
        if (access !== DriveApp.Access.ANYONE_WITH_LINK && access !== DriveApp.Access.ANYONE) {
          file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        }
      } catch (err) {
        permissionErrors.push(rec.relativePath + ' -> ' + err.message);
      }
    }

    const key = parsed.bookId + '::' + parsed.unitId + '::' + parsed.subtopicIndex;
    const summaryTextAr = sidecarTranscripts[key] || '';

    const entry = {
      bookId: parsed.bookId,
      unitId: parsed.unitId,
      subtopicIndex: parsed.subtopicIndex,
      driveFileId: fileId,
      driveUrl: 'https://drive.google.com/file/d/' + fileId + '/view'
    };
    if (summaryTextAr) {
      entry.summaryTextAr = summaryTextAr;
    }
    subtopicAudios[key] = entry;
  }

  // 3. Urutkan kunci agar hasil JSON rapi dan mudah dicek
  const sortedKeys = Object.keys(subtopicAudios).sort();
  const orderedMap = {};
  for (let i = 0; i < sortedKeys.length; i++) {
    orderedMap[sortedKeys[i]] = subtopicAudios[sortedKeys[i]];
  }

  const manifestObj = {
    generated_at: new Date().toISOString(),
    source_folder_name: rootFolder.getName(),
    source_folder_id: CONFIG.ROOT_FOLDER_ID,
    total_matched: sortedKeys.length,
    subtopic_audios: orderedMap
  };

  const jsonOutput = JSON.stringify(manifestObj, null, 2);
  saveManifestFile_(rootFolder, CONFIG.OUTPUT_MANIFEST_NAME, jsonOutput);

  Logger.log('=== SELESAI SINKRONISASI AUDIO DRIVE ===');
  Logger.log('Folder sumber   : ' + rootFolder.getName());
  Logger.log('Audio cocok     : ' + sortedKeys.length);
  Logger.log('File dilewati   : ' + skippedFiles.length);
  Logger.log('Error izin      : ' + permissionErrors.length);
  Logger.log('File manifest   : ' + CONFIG.OUTPUT_MANIFEST_NAME + ' (tersimpan di dalam folder sumber)');

  if (skippedFiles.length > 0) {
    Logger.log('Daftar file audio tidak sesuai pola nama:\n - ' + skippedFiles.join('\n - '));
  }
  if (permissionErrors.length > 0) {
    Logger.log('Daftar gagal atur izin publik:\n - ' + permissionErrors.join('\n - '));
  }
}

/**
 * Memindai folder dan subfolder secara rekursif.
 */
function scanFolderRecursive_(folder, pathPrefix, audioRecords, sidecarTranscripts) {
  const folderName = folder.getName().trim();
  const folderBookId = isValidBookId_(folderName) ? folderName : '';
  const files = folder.getFiles();

  while (files.hasNext()) {
    const file = files.next();
    const name = file.getName();
    if (name === CONFIG.OUTPUT_MANIFEST_NAME) continue;

    const dotIdx = name.lastIndexOf('.');
    if (dotIdx <= 0) continue;
    const ext = name.substring(dotIdx + 1).toLowerCase();
    const relPath = pathPrefix ? pathPrefix + '/' + name : name;

    if (CONFIG.AUDIO_EXTENSIONS.indexOf(ext) !== -1) {
      audioRecords.push({
        file: file,
        fileName: name,
        relativePath: relPath,
        folderBookId: folderBookId
      });
    } else if (ext === 'txt') {
      const parsedTxt = parseAudioFilename_(name, folderBookId, true);
      if (parsedTxt) {
        try {
          const text = file.getBlob().getDataAsString('UTF-8').trim();
          if (text) {
            const key = parsedTxt.bookId + '::' + parsedTxt.unitId + '::' + parsedTxt.subtopicIndex;
            sidecarTranscripts[key] = text.substring(0, 6000);
          }
        } catch (err) {
          Logger.log('Gagal membaca transkrip opsional ' + relPath + ': ' + err.message);
        }
      }
    }
  }

  const subFolders = folder.getFolders();
  while (subFolders.hasNext()) {
    const sub = subFolders.next();
    const subName = sub.getName();
    const nextPrefix = pathPrefix ? pathPrefix + '/' + subName : subName;
    scanFolderRecursive_(sub, nextPrefix, audioRecords, sidecarTranscripts);
  }
}

/**
 * Parsing nama file audio menjadi { bookId, unitId, subtopicIndex (0-based) }.
 * Pola yang didukung:
 * 1. Canonical (disarankan): ushul_fiqh_sulami__unit_01__s01.mp3
 * 2. Single underscore + book dikenal: ushul_fiqh_sulami_unit_01_s01.mp3
 * 3. Di dalam subfolder bernama {book_id}: unit_01__s01.mp3 / unit_01_s01.mp3 / u01_s01.mp3
 */
function parseAudioFilename_(fileName, folderBookId, allowTxt) {
  const dotIdx = fileName.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const ext = fileName.substring(dotIdx + 1).toLowerCase();
  if (!allowTxt && CONFIG.AUDIO_EXTENSIONS.indexOf(ext) === -1) return null;

  const base = fileName.substring(0, dotIdx).trim();

  // Pola 1: {book_id}__{unit_id}__s{01}[_catatan_opsional]
  const canonicalMatch = base.match(/^([a-z0-9][a-z0-9_-]{1,63})__(unit_\d{1,3})__s(\d{1,3})(?:__.*|_.*)?$/i);
  if (canonicalMatch) {
    return buildParsedKey_(canonicalMatch[1], canonicalMatch[2], canonicalMatch[3]);
  }

  // Pola 2: {known_book_id}_{unit_id}_s{01}
  const lowerBase = base.toLowerCase();
  for (let i = 0; i < CONFIG.KNOWN_BOOK_IDS.length; i++) {
    const bid = CONFIG.KNOWN_BOOK_IDS[i];
    if (lowerBase.indexOf(bid + '_') === 0) {
      const rest = base.substring(bid.length + 1);
      const restMatch = rest.match(/^(?:unit_|u)(\d{1,3})[_-]+s(\d{1,3})(?:[_-].*)?$/i);
      if (restMatch) {
        return buildParsedKey_(bid, 'unit_' + pad2_(parseInt(restMatch[1], 10)), restMatch[2]);
      }
    }
  }

  // Pola 3: Di dalam subfolder bernama {book_id}, nama file cukup unit_01__s01.mp3 atau u01_s01.mp3
  if (folderBookId) {
    const subMatch = base.match(/^(?:unit_|u)(\d{1,3})(?:__|_+|-)s(\d{1,3})(?:[_-].*)?$/i);
    if (subMatch) {
      return buildParsedKey_(folderBookId, 'unit_' + pad2_(parseInt(subMatch[1], 10)), subMatch[2]);
    }
  }

  return null;
}

function buildParsedKey_(bookIdRaw, unitIdRaw, subNumRaw) {
  const bookId = bookIdRaw.toLowerCase();
  const unitNumMatch = unitIdRaw.match(/(\d+)/);
  if (!unitNumMatch) return null;
  const unitId = 'unit_' + pad2_(parseInt(unitNumMatch[1], 10));
  const subNum = parseInt(subNumRaw, 10);
  if (!isFinite(subNum) || subNum < 1 || subNum > 200) return null;
  return {
    bookId: bookId,
    unitId: unitId,
    subtopicIndex: subNum - 1 // s01 -> index 0
  };
}

function pad2_(n) {
  return n < 10 ? '0' + n : String(n);
}

function isValidBookId_(name) {
  if (!name) return false;
  if (CONFIG.KNOWN_BOOK_IDS.indexOf(name.toLowerCase()) !== -1) return true;
  return /^[a-z][a-z0-9_]{3,63}$/.test(name) && name.indexOf('_') !== -1;
}

function saveManifestFile_(folder, fileName, content) {
  const existing = folder.getFilesByName(fileName);
  if (existing.hasNext()) {
    const file = existing.next();
    file.setContent(content);
    return file;
  }
  return folder.createFile(fileName, content, MimeType.PLAIN_TEXT);
}
