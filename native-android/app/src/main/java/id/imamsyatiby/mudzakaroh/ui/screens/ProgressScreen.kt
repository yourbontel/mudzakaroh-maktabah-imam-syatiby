package id.imamsyatiby.mudzakaroh.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.imamsyatiby.mudzakaroh.model.SyncStatus
import id.imamsyatiby.mudzakaroh.model.UpdateStatus
import id.imamsyatiby.mudzakaroh.ui.components.EditorialCard
import id.imamsyatiby.mudzakaroh.ui.theme.LocalEditorialPalette
import id.imamsyatiby.mudzakaroh.viewmodel.MainUiState
import id.imamsyatiby.mudzakaroh.viewmodel.MainViewModel

@Composable
fun ProgressScreen(
    state: MainUiState,
    vm: MainViewModel
) {
    val p = LocalEditorialPalette.current
    val context = LocalContext.current
    val g = vm.getAllBooksStats()
    val readPct = ((g.completed * 100f) / g.totalUnits.coerceAtLeast(1)).toInt()
    val accPct = if (g.answered > 0) (g.correct * 100) / g.answered else 0
    var confirmReset by remember { mutableStateOf(false) }

    fun copyToClipboard(label: String, text: String) {
        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText(label, text))
        Toast.makeText(context, "$label disalin ke clipboard", Toast.LENGTH_SHORT).show()
    }

    val syncLabel = when (state.syncStatus) {
        SyncStatus.SYNCING -> "Menyinkronkan ke elmumtaz.web-id.id..."
        SyncStatus.SYNCED -> "Tersinkron ke elmumtaz.web-id.id${if (state.lastSyncAt.isNotBlank()) " (${state.lastSyncAt})" else ""}"
        SyncStatus.ERROR -> state.syncMessage.ifBlank { "Gagal sinkronisasi" }
        else -> state.syncMessage.ifBlank { "Mode Offline (tersimpan lokal)" }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(p.bgApp),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            EditorialCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(
                            when {
                                state.currentUser?.isAdmin == true -> Icons.Rounded.VerifiedUser
                                state.currentUser?.canAdmin == true -> Icons.Rounded.Shield
                                else -> Icons.Rounded.School
                            },
                            contentDescription = null,
                            tint = if (state.currentUser?.isAdmin == true || state.currentUser?.canAdmin == true) p.gold else p.accentText,
                            modifier = Modifier.size(18.dp)
                        )
                        Column {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(state.currentUser?.name ?: "Pelajar", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = p.textMain)
                                if (state.currentUser?.isAdmin == true) {
                                    Box(modifier = Modifier.clip(RoundedCornerShape(4.dp)).background(p.goldSoft).padding(horizontal = 5.dp, vertical = 1.dp)) {
                                        Text("SUPER ADMIN", fontSize = 9.sp, fontWeight = FontWeight.Bold, color = p.gold)
                                    }
                                }
                            }
                            Text(
                                buildString {
                                    append(state.currentUser?.classCode ?: "Pelajar")
                                    if (state.currentUser?.isAdmin == true) {
                                        append(" • ${state.accessConfig.lockedBooks.size} kitab, ${state.accessConfig.lockedMaterials.size} materi, ${state.accessConfig.lockedQuizzes.size} soal dikunci")
                                    }
                                },
                                fontSize = 11.sp,
                                color = p.textLight
                            )
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        if (state.currentUser?.isAdmin == true) {
                            OutlinedButton(
                                onClick = { vm.logoutSuperAdmin() },
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                                modifier = Modifier.height(30.dp)
                            ) {
                                Text("Mode Santri", fontSize = 11.sp, color = p.textMain)
                            }
                        } else if (state.currentUser?.canAdmin == true) {
                            Button(
                                onClick = { vm.openAdminModal() },
                                colors = ButtonDefaults.buttonColors(containerColor = p.accent),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                                modifier = Modifier.height(30.dp)
                            ) {
                                Text("Super Admin", fontSize = 11.sp, color = Color.White)
                            }
                        }
                        OutlinedButton(
                            onClick = { vm.logoutAccount() },
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                            modifier = Modifier.height(30.dp)
                        ) {
                            Text("Keluar", fontSize = 11.sp, color = p.errorText)
                        }
                    }
                }

                HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp), color = p.border.copy(alpha = 0.7f))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(
                            if (state.syncStatus == SyncStatus.SYNCED) Icons.Rounded.CloudDone else Icons.Rounded.Sync,
                            contentDescription = null,
                            tint = if (state.syncStatus == SyncStatus.SYNCED) p.accentText else if (state.syncStatus == SyncStatus.ERROR) p.errorText else p.textLight,
                            modifier = Modifier.size(15.dp)
                        )
                        Text(syncLabel, fontSize = 11.sp, color = if (state.syncStatus == SyncStatus.SYNCED) p.accentText else p.textMuted)
                    }
                    OutlinedButton(
                        onClick = { vm.syncProgressNow(forcePull = true) },
                        enabled = state.syncStatus != SyncStatus.SYNCING,
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                        modifier = Modifier.height(28.dp)
                    ) {
                        Text(if (state.syncStatus == SyncStatus.SYNCING) "Menyimpan..." else "Sinkronkan", fontSize = 11.sp, color = p.textMain)
                    }
                }

                if (state.currentUser?.isAdmin == true) {
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        OutlinedButton(
                            onClick = { vm.openChangeAdminPinDialog() },
                            colors = ButtonDefaults.outlinedButtonColors(containerColor = p.accentSoft),
                            border = BorderStroke(1.dp, p.accent.copy(alpha = 0.35f)),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Rounded.Key, contentDescription = null, tint = p.accentText, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(5.dp))
                            Text("Ganti Sandi Admin", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = p.accentText)
                        }
                        OutlinedButton(
                            onClick = { copyToClipboard("access_config.json", vm.buildAccessConfigJson()) },
                            colors = ButtonDefaults.outlinedButtonColors(containerColor = p.goldSoft),
                            border = BorderStroke(1.dp, p.gold.copy(alpha = 0.35f)),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Salin Kunci JSON", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = p.textMain)
                        }
                    }
                }
            }
        }

        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                EditorialCard(modifier = Modifier.weight(1f)) {
                    Text("TOTAL UNIT SELESAI", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = p.textLight)
                    Spacer(Modifier.height(4.dp))
                    Text("${g.completed} / ${g.totalUnits}", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = p.accentText)
                    Text("$readPct% selesai", fontSize = 11.sp, color = p.textMuted)
                }
                EditorialCard(modifier = Modifier.weight(1f)) {
                    Text("TOTAL LATIHAN ARAB", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = p.textLight)
                    Spacer(Modifier.height(4.dp))
                    Text("${g.correct} / ${g.totalEx}", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = p.gold)
                    Text("Akurasi $accPct%", fontSize = 11.sp, color = p.textMuted)
                }
            }
        }

        item {
            EditorialCard {
                Text("PROGRES PER KITAB", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = p.textLight)
                Spacer(Modifier.height(10.dp))
                val books = state.catalog?.books.orEmpty()
                books.forEachIndexed { idx, b ->
                    val s = vm.getBookStats(b.bookId)
                    val isDl = state.downloadedBooks.contains(b.bookId)
                    if (idx > 0) HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp), color = p.border)
                    Column {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(b.titleId, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = p.textMain, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                            Spacer(Modifier.width(8.dp))
                            Text("${s.completed}/${s.totalUnits}", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = p.accentText)
                        }
                        Spacer(Modifier.height(6.dp))
                        LinearProgressIndicator(
                            progress = { (s.completed.toFloat() / s.totalUnits.coerceAtLeast(1)).coerceIn(0f, 1f) },
                            modifier = Modifier.fillMaxWidth().height(5.dp).clip(RoundedCornerShape(999.dp)),
                            color = p.accent,
                            trackColor = p.bgApp
                        )
                        Spacer(Modifier.height(6.dp))
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("${b.category} • Latihan: ${s.correct}/${s.totalEx} benar", fontSize = 11.sp, color = p.textLight)
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                if (isDl) {
                                    Text("Hapus Cache", fontSize = 11.sp, color = p.textLight, modifier = Modifier.clickable { vm.removeOfflineBook(b.bookId) })
                                }
                                Text(
                                    if (isDl) "Buka →" else "Unduh →",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = p.accentText,
                                    modifier = Modifier.clickable { vm.openBook(b.bookId) }
                                )
                            }
                        }
                    }
                }
            }
        }

        item {
            EditorialCard {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Rounded.Bookmark, contentDescription = null, tint = p.gold, modifier = Modifier.size(16.dp))
                    Text("TANDA BACA TERSIMPAN (${state.bookmarks.size})", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = p.textLight)
                }
                Spacer(Modifier.height(10.dp))
                if (state.bookmarks.isEmpty()) {
                    Text(
                        "Belum ada halaman yang ditandai. Ketuk tombol Tanda Baca saat membaca kitab untuk menyimpan posisi bacaan Anda.",
                        fontSize = 12.sp,
                        color = p.textMuted
                    )
                } else {
                    state.bookmarks.entries.forEachIndexed { idx, (bk, it) ->
                        if (idx > 0) HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = p.border)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("${it.category} • Unit ${it.unitNumber} (hlm. ${it.bookPage})", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = p.textMain)
                                Text(it.unitTitle, fontSize = 11.sp, color = p.textMuted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                Text("Lanjut →", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = p.accentText, modifier = Modifier.clickable { vm.openBookmark(it) })
                                Text("Hapus", fontSize = 11.sp, color = p.textLight, modifier = Modifier.clickable { vm.removeBookmark(bk) })
                            }
                        }
                    }
                }
            }
        }

        item {
            EditorialCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Icon(Icons.Rounded.Flag, contentDescription = null, tint = p.errorText, modifier = Modifier.size(16.dp))
                        Text("SOAL DITANDAI (${state.flaggedQuestions.size})", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = p.textLight)
                    }
                    if (state.flaggedQuestions.isNotEmpty()) {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = p.accentSoft,
                            modifier = Modifier.clickable { copyToClipboard("Laporan Soal", vm.buildFlaggedReportText()) }
                        ) {
                            Text("Salin Laporan", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = p.accentText, modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp))
                        }
                    }
                }
                Spacer(Modifier.height(10.dp))
                if (state.flaggedQuestions.isEmpty()) {
                    Text(
                        "Belum ada soal yang ditandai. Ketuk tombol Tandai di pojok kanan atas soal jika menemukan kekeliruan.",
                        fontSize = 12.sp,
                        color = p.textMuted
                    )
                } else {
                    state.flaggedQuestions.entries.forEachIndexed { idx, (fk, it) ->
                        if (idx > 0) HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = p.border)
                        val bm = state.catalog?.books?.find { b -> b.bookId == it.bookId }
                        val u = state.booksData[it.bookId]?.units?.get(it.unitId)
                        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(
                                    "${bm?.category ?: ""} • ${if (u != null) "Unit ${u.unitNumber}" else it.unitId} • Soal #${it.exIdx + 1}",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = p.textMain
                                )
                                Text("Hapus", fontSize = 11.sp, color = p.textLight, modifier = Modifier.clickable { vm.removeQuestionFlag(fk) })
                            }
                            Text("${it.reason}${if (it.note.isNotBlank()) " — ${it.note}" else ""}", fontSize = 12.sp, color = p.errorText)
                            Text("Buka Soal →", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = p.accentText, modifier = Modifier.clickable { vm.jumpToFlaggedQuestion(it) })
                        }
                    }
                }
            }
        }

        item {
            EditorialCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(Icons.Rounded.Refresh, contentDescription = null, tint = p.accentText, modifier = Modifier.size(18.dp))
                        Column {
                            Text("Auto-Update & Katalog", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = p.textMain)
                            Text("Versi terpasang: v${state.appVersion} • library.json", fontSize = 11.sp, color = p.textLight)
                        }
                    }
                    Switch(
                        checked = state.autoUpdateEnabled,
                        onCheckedChange = { vm.toggleAutoUpdate() },
                        colors = SwitchDefaults.colors(checkedTrackColor = p.accent)
                    )
                }

                Spacer(Modifier.height(10.dp))

                when (state.updateStatus) {
                    UpdateStatus.UPDATING -> {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("Mengunduh APK v${state.remoteVersion?.version ?: ""}...", fontSize = 11.sp, color = p.textMuted)
                                Text("${state.updateProgress}%", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = p.accentText)
                            }
                            LinearProgressIndicator(
                                progress = { (state.updateProgress / 100f).coerceIn(0f, 1f) },
                                modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(999.dp)),
                                color = p.accent,
                                trackColor = p.bgApp
                            )
                        }
                    }
                    UpdateStatus.AVAILABLE -> {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(p.goldSoft)
                                .border(1.dp, p.gold.copy(alpha = 0.35f), RoundedCornerShape(12.dp))
                                .padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text("Pembaruan v${state.remoteVersion?.version ?: ""} siap dipasang", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = p.textMain)
                            Text(
                                state.remoteVersion?.notes?.ifBlank { "Pembaruan aplikasi & sinkronisasi katalog terbaru." } ?: "",
                                fontSize = 11.sp,
                                color = p.textMuted
                            )
                            Button(
                                onClick = { vm.installAppUpdate() },
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = p.accent),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text("Perbarui Sekarang ke v${state.remoteVersion?.version ?: ""}", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
                            }
                        }
                    }
                    else -> {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = when (state.updateStatus) {
                                    UpdateStatus.CHECKING -> "Memeriksa pembaruan di server..."
                                    UpdateStatus.UP_TO_DATE -> "Aplikasi & katalog sudah terbaru (v${state.appVersion})."
                                    UpdateStatus.ERROR -> state.updateMessage.ifBlank { "Gagal memeriksa pembaruan." }
                                    else -> if (state.autoUpdateEnabled) "Pemeriksaan otomatis aktif." else "Pemeriksaan otomatis mati."
                                },
                                fontSize = 11.sp,
                                color = if (state.updateStatus == UpdateStatus.ERROR) p.errorText else p.textMuted,
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedButton(
                                onClick = { vm.checkForAppUpdate(silent = false) },
                                enabled = state.updateStatus != UpdateStatus.CHECKING,
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 0.dp),
                                modifier = Modifier.height(32.dp)
                            ) {
                                Text(if (state.updateStatus == UpdateStatus.CHECKING) "Mengecek..." else "Cek Update", fontSize = 11.sp, color = p.textMain)
                            }
                        }
                    }
                }
            }
        }

        item {
            EditorialCard {
                if (!confirmReset) {
                    OutlinedButton(
                        onClick = { confirmReset = true },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Reset Semua Progres Belajar", fontSize = 12.sp, color = p.textMuted)
                    }
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Hapus semua progres bacaan dan skor latihan seluruh kitab?", fontSize = 12.sp, color = p.textMain)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = { confirmReset = false }, modifier = Modifier.weight(1f)) {
                                Text("Batal", fontSize = 12.sp, color = p.textMain)
                            }
                            Button(
                                onClick = {
                                    vm.resetAllProgress()
                                    confirmReset = false
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = p.errorText),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("Ya, Reset", fontSize = 12.sp, color = Color.White)
                            }
                        }
                    }
                }
            }
        }

        item {
            Text(
                "Mudzakaroh Maktabah Imam Syatiby • Versi v${state.appVersion}",
                fontSize = 11.sp,
                color = p.textLight,
                modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp),
                textAlign = androidx.compose.ui.text.style.TextAlign.Center
            )
        }
    }

    if (state.showChangeAdminPinDialog) {
        var curPin by remember { mutableStateOf("") }
        var newPin by remember { mutableStateOf("") }
        var confPin by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { if (!state.changePinLoading) vm.closeChangeAdminPinDialog() },
            containerColor = p.bgCard,
            title = {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Rounded.Key, contentDescription = null, tint = p.gold)
                    Text("Ganti Sandi Super Admin", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = p.textMain)
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        "Sandi baru akan disimpan secara terenkripsi ke database server elmumtaz.web-id.id.",
                        fontSize = 12.sp,
                        color = p.textMuted
                    )
                    OutlinedTextField(
                        value = curPin,
                        onValueChange = { curPin = it },
                        label = { Text("Sandi / PIN Lama", fontSize = 12.sp) },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = newPin,
                        onValueChange = { newPin = it },
                        label = { Text("Sandi / PIN Baru (min. 4 karakter)", fontSize = 12.sp) },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = confPin,
                        onValueChange = { confPin = it },
                        label = { Text("Konfirmasi Sandi Baru", fontSize = 12.sp) },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (state.changePinError.isNotBlank()) {
                        Text(state.changePinError, fontSize = 12.sp, color = p.errorText, fontWeight = FontWeight.Medium)
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = { vm.changeAdminPin(curPin, newPin, confPin) },
                    enabled = !state.changePinLoading,
                    colors = ButtonDefaults.buttonColors(containerColor = p.accent)
                ) {
                    Text(if (state.changePinLoading) "Menyimpan..." else "Simpan Sandi", color = Color.White)
                }
            },
            dismissButton = {
                TextButton(
                    onClick = { vm.closeChangeAdminPinDialog() },
                    enabled = !state.changePinLoading
                ) {
                    Text("Batal", color = p.textMuted)
                }
            }
        )
    }
}
