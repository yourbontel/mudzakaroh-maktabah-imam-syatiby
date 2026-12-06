package id.imamsyatiby.mudzakaroh.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.HelpOutline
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.imamsyatiby.mudzakaroh.model.KajianMarkerKind
import id.imamsyatiby.mudzakaroh.ui.components.EditorialCard
import id.imamsyatiby.mudzakaroh.ui.theme.ArabicFonts
import id.imamsyatiby.mudzakaroh.ui.theme.LocalEditorialPalette
import id.imamsyatiby.mudzakaroh.util.ArabicFormatter
import id.imamsyatiby.mudzakaroh.viewmodel.MainUiState
import id.imamsyatiby.mudzakaroh.viewmodel.MainViewModel

@Composable
fun TocScreen(
    state: MainUiState,
    vm: MainViewModel
) {
    val p = LocalEditorialPalette.current
    val bd = state.booksData[state.currentBookId]
    if (bd == null) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text("Data kitab belum diunduh.", color = p.textMuted)
        }
        return
    }

    val bs = vm.getBookStats(state.currentBookId)
    val pct = ((bs.completed * 100f) / bs.totalUnits.coerceAtLeast(1)).toInt()
    val q = state.tocSearch.trim().lowercase()
    val isAdmin = state.currentUser?.isAdmin == true
    val bookKajian = state.accessConfig.kajianMarkers[state.currentBookId]

    val visibleModules = bd.toc.modules.mapNotNull { mod ->
        val filteredUnits = mod.units.filter { u ->
            if (q.isBlank()) true
            else {
                val inT = listOf(u.titleAr, u.titleId, mod.titleAr, mod.titleId).joinToString(" ").lowercase().contains(q)
                val inS = u.subtopics.any { s -> "${s.titleAr} ${s.titleId}".lowercase().contains(q) }
                inT || inS
            }
        }
        if (filteredUnits.isEmpty()) null else mod to filteredUnits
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
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Progres Kitab Ini", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = p.textMain)
                    Text("${bs.completed}/${bs.totalUnits} Unit ($pct%)", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = p.accentText)
                }
                Spacer(Modifier.height(8.dp))
                LinearProgressIndicator(
                    progress = { (bs.completed.toFloat() / bs.totalUnits.coerceAtLeast(1)).coerceIn(0f, 1f) },
                    modifier = Modifier.fillMaxWidth().height(7.dp).clip(RoundedCornerShape(999.dp)),
                    color = p.accent,
                    trackColor = p.bgApp
                )
                Spacer(Modifier.height(8.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("${bd.toc.stats.totalModules} Modul • ${bd.toc.stats.totalPages} Halaman", fontSize = 11.sp, color = p.textLight)
                    Text("Latihan: ${bs.correct}/${bs.totalEx} Benar", fontSize = 11.sp, color = p.textLight)
                }
            }
        }

        if (bookKajian?.planned != null || bookKajian?.completed != null) {
            item {
                EditorialCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Icon(Icons.Rounded.Event, contentDescription = null, tint = p.accentText, modifier = Modifier.size(16.dp))
                            Text("PENANDA KAJIAN KITAB", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = p.accentText)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = p.bgApp,
                                border = BorderStroke(1.dp, p.border),
                                modifier = Modifier.clickable { vm.copyKajianSummary(state.currentBookId) }
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    Icon(Icons.Rounded.ContentCopy, contentDescription = "Salin", tint = p.textMuted, modifier = Modifier.size(12.dp))
                                    Text("Salin", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = p.textMain)
                                }
                            }
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = p.accent,
                                modifier = Modifier.clickable { vm.shareKajianToWhatsApp(state.currentBookId) }
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    Icon(Icons.Rounded.Share, contentDescription = "Share WA", tint = Color.White, modifier = Modifier.size(12.dp))
                                    Text("Share WA", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
                                }
                            }
                        }
                    }

                    Spacer(Modifier.height(10.dp))

                    bookKajian.completed?.let { c ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(p.goldSoft)
                                .border(1.dp, p.gold.copy(alpha = 0.35f), RoundedCornerShape(10.dp))
                                .padding(10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                val kalLabel = if (c.sentenceIndex != null && c.sentenceIndex >= 1) {
                                    " • Kalimat ke-${c.sentenceIndex} (${if (c.sentenceLang == "id") "Indo" else "Arab"})"
                                } else {
                                    ""
                                }
                                Text("🏁 Batas Selesai Kajian • hlm. ${c.bookPage}$kalLabel", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = p.textMain)
                                Text("Unit ${c.unitNumber}: ${c.unitTitle}", fontSize = 11.sp, color = p.textMuted)
                                if (c.sentenceText.isNotBlank()) {
                                    val isId = c.sentenceLang == "id"
                                    CompositionLocalProvider(LocalLayoutDirection provides if (isId) LayoutDirection.Ltr else LayoutDirection.Rtl) {
                                        Text(
                                            "“${ArabicFormatter.truncateSnippet(c.sentenceText, 120)}”",
                                            fontFamily = if (isId) null else ArabicFonts.Naskh,
                                            fontSize = 11.sp,
                                            color = p.textMain,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.fillMaxWidth()
                                        )
                                    }
                                }
                                if (c.note.isNotBlank()) {
                                    Text(c.note, fontSize = 10.sp, color = p.textLight)
                                }
                            }
                            Spacer(Modifier.width(8.dp))
                            OutlinedButton(
                                onClick = { vm.openKajianMarkerPage(state.currentBookId, KajianMarkerKind.COMPLETED) },
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                                modifier = Modifier.height(30.dp)
                            ) {
                                Text("Buka", fontSize = 11.sp, color = p.textMain)
                            }
                        }
                        if (bookKajian.planned != null) Spacer(Modifier.height(8.dp))
                    }

                    bookKajian.planned?.let { pl ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(p.accentSoft)
                                .border(1.dp, p.accent.copy(alpha = 0.25f), RoundedCornerShape(10.dp))
                                .padding(10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                val kalLabel = if (pl.sentenceIndex != null && pl.sentenceIndex >= 1) {
                                    " • Kalimat ke-${pl.sentenceIndex} (${if (pl.sentenceLang == "id") "Indo" else "Arab"})"
                                } else {
                                    ""
                                }
                                Text("📌 Akan Dibahas • hlm. ${pl.bookPage}$kalLabel", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = p.accentText)
                                Text("Unit ${pl.unitNumber}: ${pl.unitTitle}", fontSize = 11.sp, color = p.textMuted)
                                if (pl.sentenceText.isNotBlank()) {
                                    val isId = pl.sentenceLang == "id"
                                    CompositionLocalProvider(LocalLayoutDirection provides if (isId) LayoutDirection.Ltr else LayoutDirection.Rtl) {
                                        Text(
                                            "“${ArabicFormatter.truncateSnippet(pl.sentenceText, 120)}”",
                                            fontFamily = if (isId) null else ArabicFonts.Naskh,
                                            fontSize = 11.sp,
                                            color = p.textMain,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.fillMaxWidth()
                                        )
                                    }
                                }
                                if (pl.note.isNotBlank()) {
                                    Text(pl.note, fontSize = 10.sp, color = p.textLight)
                                }
                            }
                            Spacer(Modifier.width(8.dp))
                            Button(
                                onClick = { vm.openKajianMarkerPage(state.currentBookId, KajianMarkerKind.PLANNED) },
                                colors = ButtonDefaults.buttonColors(containerColor = p.accent),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                                modifier = Modifier.height(30.dp)
                            ) {
                                Text("Buka", fontSize = 11.sp, color = Color.White)
                            }
                        }
                    }
                }
            }
        }

        item {
            OutlinedTextField(
                value = state.tocSearch,
                onValueChange = { vm.setTocSearch(it) },
                placeholder = { Text("Cari bab atau sub-bab (Arab / Indonesia)...", fontSize = 13.sp) },
                leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = p.textLight) },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth()
            )
        }

        if (visibleModules.isEmpty()) {
            item {
                EditorialCard {
                    Text("Topik tidak ditemukan.", fontSize = 13.sp, color = p.textMuted, modifier = Modifier.align(Alignment.CenterHorizontally))
                }
            }
        } else {
            items(visibleModules, key = { it.first.moduleId }) { (mod, filteredUnits) ->
                val isOpen = q.isNotBlank() || state.expandedModules.contains(mod.moduleId)
                val modDone = mod.units.count { state.completedUnits.contains(vm.uKey(state.currentBookId, it.unitId)) }

                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = p.bgCard,
                    border = BorderStroke(1.dp, p.border),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { vm.toggleModule(mod.moduleId) }
                                .padding(14.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(6.dp))
                                            .background(p.accentSoft)
                                            .padding(horizontal = 8.dp, vertical = 2.dp)
                                    ) {
                                        Text("MODUL ${mod.moduleNumber}", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = p.accentText)
                                    }
                                    Text("$modDone/${mod.unitCount} unit • hlm. ${mod.bookPageStart}–${mod.bookPageEnd}", fontSize = 11.sp, color = p.textLight)
                                }
                                Spacer(Modifier.height(6.dp))
                                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                                    Text(
                                        text = mod.titleAr,
                                        fontFamily = ArabicFonts.Naskh,
                                        fontSize = 16.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = p.textMain,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                                Text(mod.titleId, fontSize = 12.sp, color = p.textMuted)
                            }
                            Icon(
                                if (isOpen) Icons.Rounded.KeyboardArrowUp else Icons.Rounded.KeyboardArrowDown,
                                contentDescription = null,
                                tint = p.textLight
                            )
                        }

                        if (isAdmin) {
                            HorizontalDivider(color = p.border)
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(p.bgSubtle)
                                    .padding(horizontal = 14.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("Kontrol Modul ${mod.moduleNumber}", fontSize = 11.sp, color = p.textMuted)
                                Surface(
                                    shape = RoundedCornerShape(999.dp),
                                    color = p.bgCard,
                                    border = BorderStroke(1.dp, p.border),
                                    modifier = Modifier.clickable { vm.toggleModuleLock(state.currentBookId, mod.moduleId) }
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Icon(Icons.Rounded.Lock, contentDescription = null, tint = p.gold, modifier = Modifier.size(12.dp))
                                        Text("Kunci / Buka Semua Unit", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = p.textMain)
                                    }
                                }
                            }
                        }

                        if (isOpen) {
                            filteredUnits.forEach { u ->
                                val done = state.completedUnits.contains(vm.uKey(state.currentBookId, u.unitId))
                                val (qTotal, qAns, qCor) = vm.getUnitQuizStats(state.currentBookId, u.unitId)
                                val (audioAvail, audioTotal) = vm.getUnitAudioStats(state.currentBookId, u.unitId, u.subtopics.size)
                                val matLocked = vm.isMaterialLocked(state.currentBookId, u.unitId)
                                val quizLocked = vm.isQuizLocked(state.currentBookId, u.unitId)
                                val key = vm.uKey(state.currentBookId, u.unitId)
                                val adminMatLock = state.accessConfig.lockedMaterials.contains(key)
                                val adminQuizLock = state.accessConfig.lockedQuizzes.contains(key)
                                val hasPlanned = bookKajian?.planned?.unitId == u.unitId
                                val hasCompleted = bookKajian?.completed?.unitId == u.unitId

                                HorizontalDivider(color = p.border)
                                Column(modifier = Modifier.padding(14.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            Box(
                                                modifier = Modifier
                                                    .size(24.dp)
                                                    .clip(CircleShape)
                                                    .background(if (done) p.accent else p.bgApp)
                                                    .border(1.dp, if (done) p.accent else p.border, CircleShape),
                                                contentAlignment = Alignment.Center
                                            ) {
                                                Text(
                                                    text = if (done) "✓" else u.unitNumber.toString(),
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = if (done) Color.White else p.textMuted
                                                )
                                            }
                                            Text("hlm. ${u.bookPageStart}–${u.bookPageEnd} • ${u.pageCount} hlm", fontSize = 11.sp, color = p.textLight)
                                        }
                                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                                            if (audioAvail > 0 && !matLocked) {
                                                Row(
                                                    modifier = Modifier
                                                        .clip(RoundedCornerShape(6.dp))
                                                        .background(p.accentSoft)
                                                        .padding(horizontal = 6.dp, vertical = 2.dp),
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(3.dp)
                                                ) {
                                                    Icon(
                                                        Icons.Rounded.Headphones,
                                                        contentDescription = "Ringkasan Audio",
                                                        tint = p.accentText,
                                                        modifier = Modifier.size(10.dp)
                                                    )
                                                    Text(
                                                        "$audioAvail/${audioTotal.coerceAtLeast(audioAvail)}",
                                                        fontSize = 9.sp,
                                                        fontWeight = FontWeight.Bold,
                                                        color = p.accentText
                                                    )
                                                }
                                            }
                                            if (hasPlanned) {
                                                val plKal = bookKajian?.planned?.sentenceIndex?.takeIf { it >= 1 }?.let { " • kal. $it" }.orEmpty()
                                                Box(
                                                    modifier = Modifier
                                                        .clip(RoundedCornerShape(6.dp))
                                                        .background(p.accentSoft)
                                                        .padding(horizontal = 6.dp, vertical = 2.dp)
                                                ) {
                                                    Text("Kajian hlm. ${bookKajian?.planned?.bookPage}$plKal", fontSize = 9.sp, fontWeight = FontWeight.Bold, color = p.accentText)
                                                }
                                            }
                                            if (hasCompleted) {
                                                val cKal = bookKajian?.completed?.sentenceIndex?.takeIf { it >= 1 }?.let { " • kal. $it" }.orEmpty()
                                                Box(
                                                    modifier = Modifier
                                                        .clip(RoundedCornerShape(6.dp))
                                                        .background(p.goldSoft)
                                                        .padding(horizontal = 6.dp, vertical = 2.dp)
                                                ) {
                                                    Text("Selesai hlm. ${bookKajian?.completed?.bookPage}$cKal", fontSize = 9.sp, fontWeight = FontWeight.Bold, color = p.gold)
                                                }
                                            }
                                            if (qAns > 0) {
                                                Box(
                                                    modifier = Modifier
                                                        .clip(RoundedCornerShape(999.dp))
                                                        .background(p.goldSoft)
                                                        .padding(horizontal = 8.dp, vertical = 2.dp)
                                                ) {
                                                    Text("Kuis $qCor/$qTotal", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = p.gold)
                                                }
                                            }
                                        }
                                    }

                                    Spacer(Modifier.height(6.dp))
                                    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                                        Text(
                                            text = u.titleAr,
                                            fontFamily = ArabicFonts.Naskh,
                                            fontSize = 16.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = p.textMain,
                                            modifier = Modifier.fillMaxWidth()
                                        )
                                    }
                                    Text(u.titleId, fontSize = 12.sp, color = p.textMuted)

                                    Spacer(Modifier.height(10.dp))
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Button(
                                            onClick = { vm.openUnitReader(u.unitId, 0) },
                                            enabled = !matLocked,
                                            shape = RoundedCornerShape(10.dp),
                                            colors = ButtonDefaults.buttonColors(containerColor = if (matLocked) p.bgSubtle else p.accent),
                                            modifier = Modifier.weight(1f).height(38.dp)
                                        ) {
                                            Icon(
                                                if (matLocked) Icons.Rounded.Lock else Icons.Rounded.MenuBook,
                                                contentDescription = null,
                                                tint = if (matLocked) p.textLight else Color.White,
                                                modifier = Modifier.size(15.dp)
                                            )
                                            Spacer(Modifier.width(6.dp))
                                            Text(if (matLocked) "Materi Terkunci" else "Baca Materi", fontSize = 12.sp, color = if (matLocked) p.textLight else Color.White)
                                        }

                                        OutlinedButton(
                                            onClick = { vm.openUnitQuiz(u.unitId) },
                                            enabled = !quizLocked,
                                            shape = RoundedCornerShape(10.dp),
                                            colors = ButtonDefaults.outlinedButtonColors(containerColor = p.bgApp),
                                            border = BorderStroke(1.dp, p.border),
                                            modifier = Modifier.height(38.dp)
                                        ) {
                                            Icon(
                                                if (quizLocked) Icons.Rounded.Lock else Icons.AutoMirrored.Rounded.HelpOutline,
                                                contentDescription = null,
                                                tint = if (quizLocked) p.textLight else p.gold,
                                                modifier = Modifier.size(15.dp)
                                            )
                                            Spacer(Modifier.width(5.dp))
                                            Text(
                                                if (quizLocked) "Soal Terkunci" else "Latihan (${u.exerciseCount})",
                                                fontSize = 12.sp,
                                                color = if (quizLocked) p.textLight else p.textMain
                                            )
                                        }
                                    }

                                    if (isAdmin) {
                                        Spacer(Modifier.height(8.dp))
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            OutlinedButton(
                                                onClick = { vm.toggleMaterialLock(state.currentBookId, u.unitId) },
                                                shape = RoundedCornerShape(10.dp),
                                                colors = ButtonDefaults.outlinedButtonColors(containerColor = if (adminMatLock) p.errorBg else p.bgApp),
                                                border = BorderStroke(1.dp, if (adminMatLock) p.errorText.copy(alpha = 0.4f) else p.border),
                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                                                modifier = Modifier.weight(1f).height(32.dp)
                                            ) {
                                                Text(if (adminMatLock) "Materi Dikunci" else "Kunci Materi", fontSize = 11.sp, color = if (adminMatLock) p.errorText else p.textMuted)
                                            }
                                            OutlinedButton(
                                                onClick = { vm.toggleQuizLock(state.currentBookId, u.unitId) },
                                                shape = RoundedCornerShape(10.dp),
                                                colors = ButtonDefaults.outlinedButtonColors(containerColor = if (adminQuizLock) p.errorBg else p.bgApp),
                                                border = BorderStroke(1.dp, if (adminQuizLock) p.errorText.copy(alpha = 0.4f) else p.border),
                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                                                modifier = Modifier.weight(1f).height(32.dp)
                                            ) {
                                                Text(if (adminQuizLock) "Soal Dikunci" else "Kunci Soal", fontSize = 11.sp, color = if (adminQuizLock) p.errorText else p.textMuted)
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
}
