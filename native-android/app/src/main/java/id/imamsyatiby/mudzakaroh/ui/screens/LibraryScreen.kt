package id.imamsyatiby.mudzakaroh.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.imamsyatiby.mudzakaroh.model.UpdateStatus
import id.imamsyatiby.mudzakaroh.ui.components.EditorialCard
import id.imamsyatiby.mudzakaroh.ui.theme.ArabicFonts
import id.imamsyatiby.mudzakaroh.ui.theme.LocalEditorialPalette
import id.imamsyatiby.mudzakaroh.viewmodel.MainUiState
import id.imamsyatiby.mudzakaroh.viewmodel.MainViewModel

@Composable
fun LibraryScreen(
    state: MainUiState,
    vm: MainViewModel
) {
    val p = LocalEditorialPalette.current
    val catalog = state.catalog ?: return
    val g = vm.getAllBooksStats()
    val pct = ((g.completed * 100f) / g.totalUnits.coerceAtLeast(1)).toInt()
    val cats = listOf("Semua") + catalog.categories
    val q = state.libSearch.trim().lowercase()

    val filteredBooks = catalog.books.filter { b ->
        val catMatch = state.selectedCategory == "Semua" || b.category == state.selectedCategory
        val qMatch = q.isBlank() || listOf(b.titleAr, b.titleId, b.authorAr, b.authorId, b.category)
            .joinToString(" ").lowercase().contains(q)
        catMatch && qMatch
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(p.bgApp),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if ((state.updateStatus == UpdateStatus.AVAILABLE || state.updateStatus == UpdateStatus.UPDATING) && state.remoteVersion != null) {
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(p.goldSoft)
                        .border(1.dp, p.gold.copy(alpha = 0.4f), RoundedCornerShape(14.dp))
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Pembaruan Aplikasi v${state.remoteVersion.version} Tersedia", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = p.textMain)
                            Text(
                                state.remoteVersion.notes.ifBlank { "Sinkronisasi katalog & pembaruan aplikasi." },
                                fontSize = 11.sp,
                                color = p.textMuted,
                                maxLines = 2
                            )
                        }
                        Spacer(Modifier.width(8.dp))
                        Button(
                            onClick = { vm.installAppUpdate() },
                            enabled = state.updateStatus != UpdateStatus.UPDATING,
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = p.accent),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                        ) {
                            Text(
                                if (state.updateStatus == UpdateStatus.UPDATING) "${state.updateProgress}%" else "Perbarui",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Color.White
                            )
                        }
                    }
                    if (state.updateStatus == UpdateStatus.UPDATING) {
                        LinearProgressIndicator(
                            progress = { (state.updateProgress / 100f).coerceIn(0f, 1f) },
                            modifier = Modifier.fillMaxWidth().height(5.dp).clip(RoundedCornerShape(999.dp)),
                            color = p.accent,
                            trackColor = p.bgCard
                        )
                    }
                }
            }
        }

        if (state.downloadError.isNotBlank()) {
            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(p.errorBg)
                        .border(1.dp, p.errorText.copy(alpha = 0.3f), RoundedCornerShape(14.dp))
                        .padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(state.downloadError, fontSize = 12.sp, color = p.errorText, modifier = Modifier.weight(1f))
                    TextButton(onClick = { vm.clearDownloadError() }) {
                        Text("Tutup", fontSize = 11.sp, color = p.errorText)
                    }
                }
            }
        }

        item {
            EditorialCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Progres Perpustakaan", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = p.textMain)
                    Text("${g.completed}/${g.totalUnits} Unit ($pct%)", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = p.accentText)
                }
                Spacer(Modifier.height(8.dp))
                LinearProgressIndicator(
                    progress = { (g.completed.toFloat() / g.totalUnits.coerceAtLeast(1)).coerceIn(0f, 1f) },
                    modifier = Modifier.fillMaxWidth().height(7.dp).clip(RoundedCornerShape(999.dp)),
                    color = p.accent,
                    trackColor = p.bgApp
                )
                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("${catalog.books.size} Kitab Tersedia (library.json)", fontSize = 11.sp, color = p.textLight)
                    Text("Latihan: ${g.correct}/${g.totalEx} Benar", fontSize = 11.sp, color = p.textLight)
                }
            }
        }

        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = state.libSearch,
                    onValueChange = { vm.setLibSearch(it) },
                    placeholder = { Text("Cari judul kitab atau penulis...", fontSize = 13.sp) },
                    leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = p.textLight) },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                )
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    cats.forEach { cat ->
                        val active = state.selectedCategory == cat
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = if (active) p.accent else p.bgCard,
                            border = BorderStroke(1.dp, if (active) p.accent else p.border),
                            modifier = Modifier.clickable { vm.setSelectedCategory(cat) }
                        ) {
                            Text(
                                text = cat,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = if (active) Color.White else p.textMuted,
                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp)
                            )
                        }
                    }
                }
            }
        }

        if (filteredBooks.isEmpty()) {
            item {
                EditorialCard {
                    Text("Kitab tidak ditemukan.", fontSize = 13.sp, color = p.textMuted, modifier = Modifier.align(Alignment.CenterHorizontally))
                }
            }
        } else {
            items(filteredBooks, key = { it.bookId }) { b ->
                val bs = vm.getBookStats(b.bookId)
                val isDl = state.downloadedBooks.contains(b.bookId)
                val hasDataUpdate = vm.hasBookDataUpdate(b)
                val isDownloading = state.downloadingBookId == b.bookId
                val locked = vm.isBookLocked(b.bookId)
                val isAdminLocked = state.accessConfig.lockedBooks.contains(b.bookId)
                val bmKajian = state.accessConfig.kajianMarkers[b.bookId]

                EditorialCard(borderColor = if (hasDataUpdate) p.gold.copy(alpha = 0.55f) else p.border) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .background(p.accentSoft)
                                .padding(horizontal = 8.dp, vertical = 3.dp)
                        ) {
                            Text(b.category.uppercase(), fontSize = 10.sp, fontWeight = FontWeight.Bold, color = p.accentText)
                        }
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            Icon(
                                when {
                                    hasDataUpdate -> Icons.Rounded.Update
                                    isDl -> Icons.Rounded.CheckCircle
                                    else -> Icons.Rounded.CloudDownload
                                },
                                contentDescription = null,
                                tint = if (isDl && !hasDataUpdate) p.accentText else p.gold,
                                modifier = Modifier.size(15.dp)
                            )
                            Text(
                                text = when {
                                    hasDataUpdate -> "Update Data • ${b.pkg.sizeKb} KB"
                                    isDl -> "Tersimpan Offline (${b.pkg.sizeKb} KB)"
                                    else -> "On-Demand • ${b.pkg.sizeKb} KB"
                                },
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = if (isDl && !hasDataUpdate) p.accentText else p.gold
                            )
                        }
                    }

                    Spacer(Modifier.height(10.dp))

                    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                        Text(
                            text = b.titleAr,
                            fontFamily = ArabicFonts.Naskh,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold,
                            color = p.textMain,
                            lineHeight = 28.sp,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    Text(b.titleId, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = p.textMuted)
                    Spacer(Modifier.height(2.dp))
                    Text(b.authorId, fontSize = 11.sp, color = p.textLight)

                    if (bmKajian?.planned != null || bmKajian?.completed != null) {
                        Spacer(Modifier.height(8.dp))
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(p.bgApp)
                                .border(1.dp, p.border, RoundedCornerShape(10.dp))
                                .padding(horizontal = 10.dp, vertical = 6.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                modifier = Modifier.weight(1f),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                bmKajian.completed?.let {
                                    val kal = it.sentenceIndex?.takeIf { idx -> idx >= 1 }?.let { idx -> " • kal. $idx" }.orEmpty()
                                    Text("🏁 Batas hlm. ${it.bookPage}$kal", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = p.gold)
                                }
                                bmKajian.planned?.let {
                                    val kal = it.sentenceIndex?.takeIf { idx -> idx >= 1 }?.let { idx -> " • kal. $idx" }.orEmpty()
                                    Text("📌 Kajian hlm. ${it.bookPage}$kal", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = p.accentText)
                                }
                            }
                            Surface(
                                shape = RoundedCornerShape(6.dp),
                                color = p.accentSoft,
                                modifier = Modifier.clickable { vm.shareKajianToWhatsApp(b.bookId) }
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(3.dp)
                                ) {
                                    Icon(Icons.Rounded.Share, contentDescription = "Share WA", tint = p.accentText, modifier = Modifier.size(11.dp))
                                    Text("WA", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = p.accentText)
                                }
                            }
                        }
                    }

                    Spacer(Modifier.height(10.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("${b.stats.totalModules} Modul • ${b.stats.totalUnits} Unit • ${b.stats.totalPages} hlm", fontSize = 11.sp, color = p.textLight)
                        Text("${b.stats.totalExercises} Soal", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = p.gold)
                    }

                    Spacer(Modifier.height(8.dp))

                    LinearProgressIndicator(
                        progress = { (bs.completed.toFloat() / bs.totalUnits.coerceAtLeast(1)).coerceIn(0f, 1f) },
                        modifier = Modifier.fillMaxWidth().height(5.dp).clip(RoundedCornerShape(999.dp)),
                        color = p.accent,
                        trackColor = p.bgApp
                    )

                    Spacer(Modifier.height(10.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Button(
                            onClick = { vm.openBook(b.bookId) },
                            enabled = !locked && !isDownloading,
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = when {
                                    locked -> p.bgSubtle
                                    isDl -> p.accent
                                    else -> p.goldSoft
                                }
                            ),
                            border = if (!isDl && !locked) BorderStroke(1.dp, p.gold) else null,
                            modifier = Modifier.weight(1f).height(44.dp)
                        ) {
                            when {
                                locked -> {
                                    Icon(Icons.Rounded.Lock, contentDescription = null, tint = p.textLight, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Kitab Dikunci oleh Admin", fontSize = 12.sp, color = p.textLight)
                                }
                                isDownloading -> {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(16.dp),
                                        strokeWidth = 2.dp,
                                        color = p.accent
                                    )
                                    Spacer(Modifier.width(8.dp))
                                    Text("Mengunduh (${state.downloadProgress}%)...", fontSize = 12.sp, color = p.textMain, fontWeight = FontWeight.SemiBold)
                                }
                                isDl -> {
                                    Icon(Icons.Rounded.MenuBook, contentDescription = null, tint = Color.White, modifier = Modifier.size(17.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Buka Kitab (${bs.completed}/${bs.totalUnits} Unit)", fontSize = 12.sp, color = Color.White, fontWeight = FontWeight.SemiBold)
                                }
                                else -> {
                                    Icon(Icons.Rounded.Download, contentDescription = null, tint = p.textMain, modifier = Modifier.size(17.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Unduh Offline (${b.pkg.sizeKb} KB)", fontSize = 12.sp, color = p.textMain, fontWeight = FontWeight.SemiBold)
                                }
                            }
                        }

                        if (hasDataUpdate && !locked && !isDownloading) {
                            OutlinedButton(
                                onClick = { vm.updateBookData(b.bookId) },
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.outlinedButtonColors(containerColor = p.goldSoft),
                                border = BorderStroke(1.dp, p.gold),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 0.dp),
                                modifier = Modifier.height(44.dp)
                            ) {
                                Icon(Icons.Rounded.Refresh, contentDescription = null, tint = p.textMain, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Update", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = p.textMain)
                            }
                        }

                        if (state.currentUser?.isAdmin == true) {
                            OutlinedButton(
                                onClick = { vm.toggleBookLock(b.bookId) },
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.outlinedButtonColors(
                                    containerColor = if (isAdminLocked) p.errorBg else p.bgApp
                                ),
                                border = BorderStroke(1.dp, if (isAdminLocked) p.errorText.copy(alpha = 0.4f) else p.border),
                                modifier = Modifier.height(44.dp)
                            ) {
                                Icon(
                                    if (isAdminLocked) Icons.Rounded.Lock else Icons.Rounded.LockOpen,
                                    contentDescription = null,
                                    tint = if (isAdminLocked) p.errorText else p.textMuted,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(Modifier.width(4.dp))
                                Text(if (isAdminLocked) "Terkunci" else "Kunci", fontSize = 11.sp, color = if (isAdminLocked) p.errorText else p.textMuted)
                            }
                        }
                    }
                }
            }
        }
    }
}
