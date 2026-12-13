package id.imamsyatiby.mudzakaroh.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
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
import id.imamsyatiby.mudzakaroh.model.AdminManagedUser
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
    val myScore = vm.buildScoreSummary()
    val readPct = ((g.completed * 100f) / g.totalUnits.coerceAtLeast(1)).toInt()
    val accPct = if (g.answered > 0) (g.correct * 100) / g.answered else 0
    var confirmReset by rememberSaveable { mutableStateOf(false) }
    var expandedLbUser by rememberSaveable { mutableStateOf<String?>(null) }
    var adminUserSearch by rememberSaveable { mutableStateOf("") }
    var resetTargetUserId by rememberSaveable { mutableStateOf<Int?>(null) }
    val resetTargetUser: AdminManagedUser? = state.adminUsers.find { it.id == resetTargetUserId }
    var resetPassInput by rememberSaveable { mutableStateOf("") }
    var resetPassError by rememberSaveable { mutableStateOf("") }
    var showBulkAudioDialog by rememberSaveable { mutableStateOf(false) }
    var bulkAudioJsonInput by rememberSaveable { mutableStateOf("") }
    var bulkAudioError by rememberSaveable { mutableStateOf("") }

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

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(p.bgApp),
        contentAlignment = Alignment.TopCenter
    ) {
    LazyColumn(
        modifier = Modifier
            .widthIn(max = 1040.dp)
            .fillMaxSize(),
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
                                        append(" • ${state.accessConfig.lockedBooks.size} kitab, ${state.accessConfig.lockedMaterials.size} materi, ${state.accessConfig.lockedQuizzes.size} soal dikunci • ${vm.getTotalConfiguredAudios()} audio")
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
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 0.dp),
                                modifier = Modifier.height(36.dp)
                            ) {
                                Text("Mode Santri", fontSize = 11.sp, color = p.textMain)
                            }
                        } else if (state.currentUser?.canAdmin == true) {
                            Button(
                                onClick = { vm.openAdminModal() },
                                colors = ButtonDefaults.buttonColors(containerColor = p.accent),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 0.dp),
                                modifier = Modifier.height(36.dp)
                            ) {
                                Text("Super Admin", fontSize = 11.sp, color = Color.White)
                            }
                        }
                        OutlinedButton(
                            onClick = { vm.logoutAccount() },
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 0.dp),
                            modifier = Modifier.height(36.dp)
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
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 0.dp),
                        modifier = Modifier.height(36.dp)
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
                            Text("Salin Config JSON", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = p.textMain)
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    OutlinedButton(
                        onClick = {
                            bulkAudioError = ""
                            showBulkAudioDialog = true
                        },
                        colors = ButtonDefaults.outlinedButtonColors(containerColor = p.accentSoft),
                        border = BorderStroke(1.dp, p.accent.copy(alpha = 0.35f)),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.Upload, contentDescription = null, tint = p.accentText, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(
                            "Impor Massal Audio Drive (JSON • ${vm.getTotalConfiguredAudios()} tersedia)",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = p.accentText
                        )
                    }
                    if (state.bulkAudioMessage.isNotBlank()) {
                        Spacer(Modifier.height(6.dp))
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(p.accentSoft)
                                .border(1.dp, p.accent.copy(alpha = 0.25f), RoundedCornerShape(10.dp))
                                .padding(horizontal = 10.dp, vertical = 7.dp)
                        ) {
                            Text(state.bulkAudioMessage, fontSize = 11.sp, color = p.accentText, fontWeight = FontWeight.Medium)
                        }
                    }
                }
            }
        }

        if (state.currentUser?.isAdmin == true) {
            item {
                val query = adminUserSearch.trim().lowercase()
                val filteredUsers = state.adminUsers.filter { u ->
                    !u.isAdmin && (query.isBlank() ||
                        u.name.contains(query, ignoreCase = true) ||
                        u.username.contains(query, ignoreCase = true) ||
                        u.classCode.contains(query, ignoreCase = true))
                }
                EditorialCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Icon(Icons.Rounded.Group, contentDescription = null, tint = p.gold, modifier = Modifier.size(16.dp))
                            Text("KELOLA & RESET SANDI PELAJAR", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = p.textLight)
                        }
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = p.bgApp,
                            border = BorderStroke(1.dp, p.border),
                            modifier = Modifier.clickable(enabled = !state.adminUsersLoading) { vm.loadAdminUsers() }
                        ) {
                            Text(
                                if (state.adminUsersLoading) "Memuat..." else "Muat Ulang",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = p.textMain,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                            )
                        }
                    }
                    if (state.resetPasswordMessage.isNotBlank()) {
                        Spacer(Modifier.height(8.dp))
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(p.accentSoft)
                                .border(1.dp, p.accent.copy(alpha = 0.25f), RoundedCornerShape(10.dp))
                                .padding(horizontal = 10.dp, vertical = 8.dp)
                        ) {
                            Text(state.resetPasswordMessage, fontSize = 11.sp, color = p.accentText, fontWeight = FontWeight.Medium)
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    when {
                        state.adminUsersError.isNotBlank() -> {
                            Text(state.adminUsersError, fontSize = 11.sp, color = p.errorText)
                        }
                        state.authToken.isBlank() -> {
                            Text(
                                "Hubungkan sesi cloud terlebih dahulu untuk memuat daftar akun pelajar dan mereset kata sandi.",
                                fontSize = 11.sp,
                                color = p.textMuted
                            )
                        }
                        else -> {
                            OutlinedTextField(
                                value = adminUserSearch,
                                onValueChange = { adminUserSearch = it },
                                placeholder = { Text("Cari nama, username, atau halaqah...", fontSize = 12.sp) },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(Modifier.height(8.dp))
                            if (filteredUsers.isEmpty()) {
                                Text(
                                    if (state.adminUsersLoading) "Mengambil daftar pelajar dari server..." else "Tidak ada akun pelajar yang cocok.",
                                    fontSize = 11.sp,
                                    color = p.textMuted
                                )
                            } else {
                                filteredUsers.forEachIndexed { idx, u ->
                                    if (idx > 0) HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = p.border)
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(u.name, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = p.textMain, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            Text("@${u.username} • ${u.classCode}", fontSize = 10.sp, color = p.textLight, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        }
                                        Spacer(Modifier.width(8.dp))
                                        OutlinedButton(
                                            onClick = {
                                                resetTargetUserId = u.id
                                                resetPassInput = ""
                                                resetPassError = ""
                                                vm.clearResetPasswordMessage()
                                            },
                                            colors = ButtonDefaults.outlinedButtonColors(containerColor = p.goldSoft),
                                            border = BorderStroke(1.dp, p.gold.copy(alpha = 0.35f)),
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                            modifier = Modifier.height(36.dp)
                                        ) {
                                            Icon(Icons.Rounded.Key, contentDescription = null, tint = p.gold, modifier = Modifier.size(13.dp))
                                            Spacer(Modifier.width(4.dp))
                                            Text("Reset Sandi", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = p.textMain)
                                        }
                                    }
                                }
                            }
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
                    Text("NILAI LATIHAN ARAB", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = p.textLight)
                    Spacer(Modifier.height(4.dp))
                    Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Nilai ${myScore.score}", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = p.gold)
                        Text("/ 100", fontSize = 11.sp, color = p.textLight, modifier = Modifier.padding(bottom = 2.dp))
                    }
                    Text("${g.correct}/${if (g.answered > 0) g.answered else g.totalEx} benar • Akurasi $accPct%", fontSize = 11.sp, color = p.textMuted)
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
                    val bookScore = if (s.answered > 0) Math.round((s.correct * 100.0) / s.answered).toInt() else 0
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
                            Text(
                                "${b.category} • ${if (s.answered > 0) "Nilai $bookScore • " else ""}Latihan: ${s.correct}/${s.totalEx} benar",
                                fontSize = 11.sp,
                                color = p.textLight
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                if (isDl) {
                                    Text(
                                        "Hapus Cache",
                                        fontSize = 11.sp,
                                        color = p.textLight,
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(6.dp))
                                            .clickable { vm.removeOfflineBook(b.bookId) }
                                            .padding(horizontal = 8.dp, vertical = 5.dp)
                                    )
                                }
                                Text(
                                    if (isDl) "Buka →" else "Unduh →",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = p.accentText,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(6.dp))
                                        .clickable { vm.openBook(b.bookId) }
                                        .padding(horizontal = 8.dp, vertical = 5.dp)
                                )
                            }
                        }
                    }
                }
            }
        }

        item {
            val lbFilter = state.leaderboardBookFilter.ifBlank { "all" }
            data class LbRow(
                val entry: id.imamsyatiby.mudzakaroh.model.LeaderboardEntry,
                val correct: Int,
                val answered: Int,
                val score: Int,
                val completedUnits: Int
            )
            val lbRows = state.leaderboard.map { entry ->
                val bs = if (lbFilter != "all") entry.books[lbFilter] else null
                LbRow(
                    entry = entry,
                    correct = if (lbFilter == "all") entry.totalCorrect else bs?.correct ?: 0,
                    answered = if (lbFilter == "all") entry.totalAnswered else bs?.answered ?: 0,
                    score = if (lbFilter == "all") entry.score else bs?.score ?: 0,
                    completedUnits = if (lbFilter == "all") entry.completedUnits else bs?.completedUnits ?: 0
                )
            }.filter { lbFilter == "all" || it.answered > 0 || it.completedUnits > 0 }
                .sortedWith(
                    compareByDescending<LbRow> { it.correct }
                        .thenByDescending { it.score }
                        .thenByDescending { it.completedUnits }
                        .thenBy { it.entry.name }
                )

            EditorialCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Icon(Icons.Rounded.EmojiEvents, contentDescription = null, tint = p.gold, modifier = Modifier.size(16.dp))
                        Text("PAPAN NILAI PESERTA", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = p.textLight)
                    }
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = p.bgApp,
                        border = BorderStroke(1.dp, p.border),
                        modifier = Modifier.clickable(enabled = !state.leaderboardLoading) { vm.loadLeaderboard() }
                    ) {
                        Text(
                            if (state.leaderboardLoading) "Memuat..." else "Segarkan",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = p.textMain,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                        )
                    }
                }
                Spacer(Modifier.height(10.dp))
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    val allActive = lbFilter == "all"
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = if (allActive) p.accent else p.bgApp,
                        border = BorderStroke(1.dp, if (allActive) p.accent else p.border),
                        modifier = Modifier.clickable { vm.setLeaderboardBookFilter("all") }
                    ) {
                        Text(
                            "Semua Kitab",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = if (allActive) Color.White else p.textMuted,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp)
                        )
                    }
                    state.catalog?.books.orEmpty().forEach { b ->
                        val active = lbFilter == b.bookId
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = if (active) p.accent else p.bgApp,
                            border = BorderStroke(1.dp, if (active) p.accent else p.border),
                            modifier = Modifier.clickable { vm.setLeaderboardBookFilter(b.bookId) }
                        ) {
                            Text(
                                b.titleId,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = if (active) Color.White else p.textMuted,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp)
                            )
                        }
                    }
                }
                Spacer(Modifier.height(10.dp))
                when {
                    state.leaderboardError.isNotBlank() -> {
                        Text(state.leaderboardError, fontSize = 12.sp, color = p.textMuted)
                    }
                    lbRows.isEmpty() -> {
                        Text(
                            if (state.leaderboardLoading) "Memuat papan nilai peserta..." else "Belum ada nilai latihan yang tersinkron untuk pilihan ini.",
                            fontSize = 12.sp,
                            color = p.textMuted
                        )
                    }
                    else -> {
                        lbRows.forEachIndexed { idx, row ->
                            if (idx > 0) HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp), color = p.border)
                            val rank = idx + 1
                            val pKey = row.entry.participantKey.ifBlank { row.entry.username.ifBlank { "p_$idx" } }
                            val isMe = row.entry.isMe || (row.entry.username.isNotBlank() && row.entry.username == state.currentUser?.username)
                            val isExpanded = expandedLbUser == pKey
                            Column {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            expandedLbUser = if (isExpanded) null else pKey
                                        },
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Box(
                                            contentAlignment = Alignment.Center,
                                            modifier = Modifier
                                                .size(28.dp)
                                                .clip(RoundedCornerShape(999.dp))
                                                .background(if (rank == 1) p.goldSoft else p.bgApp)
                                                .border(1.dp, if (rank == 1) p.gold.copy(alpha = 0.45f) else p.border, RoundedCornerShape(999.dp))
                                        ) {
                                            Text(
                                                "#$rank",
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = if (rank == 1) p.gold else p.textMain
                                            )
                                        }
                                        Column(modifier = Modifier.weight(1f)) {
                                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                                                Text(
                                                    row.entry.name,
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.SemiBold,
                                                    color = p.textMain,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                                if (isMe) {
                                                    Surface(shape = RoundedCornerShape(4.dp), color = p.accentSoft) {
                                                        Text(
                                                            "Anda",
                                                            fontSize = 9.sp,
                                                            fontWeight = FontWeight.Bold,
                                                            color = p.accentText,
                                                            modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp)
                                                        )
                                                    }
                                                }
                                            }
                                            Text(
                                                "${row.entry.classCode} • ${row.correct}/${row.answered} benar • ${row.completedUnits} unit",
                                                fontSize = 10.sp,
                                                color = p.textLight,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    }
                                    Spacer(Modifier.width(8.dp))
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text("Nilai ${row.score}", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = p.gold)
                                        Text(if (isExpanded) "Tutup ▲" else "Rincian ▼", fontSize = 9.sp, color = p.textLight)
                                    }
                                }
                                if (isExpanded) {
                                    val detailBooks = row.entry.books.entries.filter { (bId, bs) ->
                                        (lbFilter == "all" || bId == lbFilter) && (bs.answered > 0 || bs.completedUnits > 0)
                                    }
                                    Column(
                                        verticalArrangement = Arrangement.spacedBy(6.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(start = 36.dp, top = 8.dp)
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(p.bgApp)
                                            .border(1.dp, p.border, RoundedCornerShape(10.dp))
                                            .padding(10.dp)
                                    ) {
                                        if (detailBooks.isEmpty()) {
                                            Text("Belum ada rincian per kitab untuk peserta ini.", fontSize = 11.sp, color = p.textMuted)
                                        } else {
                                            detailBooks.forEach { (_, bs) ->
                                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                                    Text(bs.bookTitle, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = p.textMain, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                    Text("Nilai ${bs.score} (${bs.correct}/${bs.answered})", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = p.accentText)
                                                }
                                                val unitList = bs.units.values.sortedBy { it.unitNumber }
                                                if (unitList.isNotEmpty()) {
                                                    Text(
                                                        unitList.joinToString(" • ") { "Unit ${it.unitNumber}: Nilai ${it.score} (${it.correct}/${it.answered})" },
                                                        fontSize = 10.sp,
                                                        color = p.textMuted
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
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
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    "Lanjut →",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = p.accentText,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(6.dp))
                                        .clickable { vm.openBookmark(it) }
                                        .padding(horizontal = 8.dp, vertical = 5.dp)
                                )
                                Text(
                                    "Hapus",
                                    fontSize = 11.sp,
                                    color = p.textLight,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(6.dp))
                                        .clickable { vm.removeBookmark(bk) }
                                        .padding(horizontal = 8.dp, vertical = 5.dp)
                                )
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
                            Text("Salin Laporan", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = p.accentText, modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp))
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
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    "${bm?.category ?: ""} • ${if (u != null) "Unit ${u.unitNumber}" else it.unitId} • Soal #${it.exIdx + 1}",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = p.textMain
                                )
                                Text(
                                    "Hapus",
                                    fontSize = 11.sp,
                                    color = p.textLight,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(6.dp))
                                        .clickable { vm.removeQuestionFlag(fk) }
                                        .padding(horizontal = 8.dp, vertical = 4.dp)
                                )
                            }
                            Text("${it.reason}${if (it.note.isNotBlank()) " — ${it.note}" else ""}", fontSize = 12.sp, color = p.errorText)
                            Text(
                                "Buka Soal →",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = p.accentText,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .clickable { vm.jumpToFlaggedQuestion(it) }
                                    .padding(horizontal = 8.dp, vertical = 5.dp)
                            )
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
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(
                            Icons.Rounded.Headphones,
                            contentDescription = null,
                            tint = p.accentText,
                            modifier = Modifier.size(18.dp)
                        )
                        Column {
                            Text(
                                "Cache Audio Ringkasan Offline",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = p.textMain
                            )
                            Text(
                                if (state.audioCacheCount > 0) {
                                    "${state.audioCacheCount} audio tersimpan (${vm.formatAudioBytes(state.audioCacheBytes)}) • Dapat diputar tanpa internet"
                                } else {
                                    "Belum ada audio tersimpan di perangkat. Audio yang diputar otomatis disimpan offline."
                                },
                                fontSize = 11.sp,
                                color = p.textLight
                            )
                        }
                    }
                    if (state.audioCacheCount > 0) {
                        Spacer(Modifier.width(8.dp))
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = p.errorBg,
                            border = BorderStroke(1.dp, p.errorText.copy(alpha = 0.35f)),
                            modifier = Modifier.clickable { vm.clearAudioCache() }
                        ) {
                            Text(
                                "Hapus Cache",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = p.errorText,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                            )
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
                                modifier = Modifier.height(38.dp)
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
    }

    if (state.showChangeAdminPinDialog) {
        var curPin by rememberSaveable { mutableStateOf("") }
        var newPin by rememberSaveable { mutableStateOf("") }
        var confPin by rememberSaveable { mutableStateOf("") }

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
                        label = { Text("Sandi / PIN Baru (min. 8 karakter)", fontSize = 12.sp) },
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

    resetTargetUser?.let { target ->
        AlertDialog(
            onDismissRequest = { if (!state.resetPasswordLoading) resetTargetUserId = null },
            containerColor = p.bgCard,
            title = {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Rounded.Key, contentDescription = null, tint = p.gold)
                    Text("Reset Sandi Pelajar", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = p.textMain)
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        "Masukkan kata sandi baru untuk ${target.name} (@${target.username}).",
                        fontSize = 12.sp,
                        color = p.textMuted
                    )
                    OutlinedTextField(
                        value = resetPassInput,
                        onValueChange = { resetPassInput = it },
                        label = { Text("Kata Sandi Baru (min. 8 karakter)", fontSize = 12.sp) },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (resetPassError.isNotBlank()) {
                        Text(resetPassError, fontSize = 12.sp, color = p.errorText, fontWeight = FontWeight.Medium)
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        vm.resetStudentPassword(target, resetPassInput) { ok, msg ->
                            if (ok) {
                                resetTargetUserId = null
                                resetPassInput = ""
                                resetPassError = ""
                            } else {
                                resetPassError = msg
                            }
                        }
                    },
                    enabled = !state.resetPasswordLoading,
                    colors = ButtonDefaults.buttonColors(containerColor = p.accent)
                ) {
                    Text(if (state.resetPasswordLoading) "Menyimpan..." else "Simpan Sandi", color = Color.White)
                }
            },
            dismissButton = {
                TextButton(
                    onClick = { resetTargetUserId = null },
                    enabled = !state.resetPasswordLoading
                ) {
                    Text("Batal", color = p.textMuted)
                }
            }
        )
    }

    if (showBulkAudioDialog) {
        AlertDialog(
            onDismissRequest = { showBulkAudioDialog = false },
            containerColor = p.bgCard,
            title = {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        Icons.Rounded.Headphones,
                        contentDescription = null,
                        tint = p.accentText,
                        modifier = Modifier.size(20.dp)
                    )
                    Text(
                        "Impor Massal Audio Drive (JSON)",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = p.textMain
                    )
                }
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        "Tempel isi file audio_import_manifest.json hasil Google Apps Script (folder Google Drive mazharhajid@gmail.com). Mendukung format map subtopic_audios maupun array.",
                        fontSize = 11.sp,
                        color = p.textMuted
                    )
                    OutlinedTextField(
                        value = bulkAudioJsonInput,
                        onValueChange = {
                            bulkAudioJsonInput = it
                            if (bulkAudioError.isNotBlank()) bulkAudioError = ""
                        },
                        label = { Text("JSON Audio Sub-bab", fontSize = 12.sp) },
                        placeholder = {
                            Text(
                                "{\n  \"subtopic_audios\": {\n    \"ushul_fiqh_sulami::unit_01::0\": {\n      \"driveFileId\": \"...\"\n    }\n  }\n}",
                                fontSize = 11.sp
                            )
                        },
                        minLines = 6,
                        maxLines = 10,
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (bulkAudioError.isNotBlank()) {
                        Text(
                            bulkAudioError,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Medium,
                            color = p.errorText
                        )
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val (ok, msg) = vm.importBulkSubtopicAudios(bulkAudioJsonInput)
                        if (ok) {
                            showBulkAudioDialog = false
                            bulkAudioJsonInput = ""
                            bulkAudioError = ""
                        } else {
                            bulkAudioError = msg
                        }
                    },
                    enabled = bulkAudioJsonInput.isNotBlank(),
                    colors = ButtonDefaults.buttonColors(containerColor = p.accent)
                ) {
                    Text("Impor & Simpan", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showBulkAudioDialog = false }) {
                    Text("Batal", color = p.textMuted, fontSize = 12.sp)
                }
            }
        )
    }
}
