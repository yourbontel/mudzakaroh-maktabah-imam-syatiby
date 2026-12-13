package id.imamsyatiby.mudzakaroh.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowDropDown
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Translate
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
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
import id.imamsyatiby.mudzakaroh.ui.components.EditorialCard
import id.imamsyatiby.mudzakaroh.ui.theme.ArabicFonts
import id.imamsyatiby.mudzakaroh.ui.theme.LocalEditorialPalette
import id.imamsyatiby.mudzakaroh.util.ArabicFormatter
import id.imamsyatiby.mudzakaroh.viewmodel.MainUiState
import id.imamsyatiby.mudzakaroh.viewmodel.MainViewModel

@Composable
fun QuizScreen(
    state: MainUiState,
    vm: MainViewModel
) {
    val p = LocalEditorialPalette.current
    val bd = state.booksData[state.currentBookId]
    val unit = bd?.units?.get(state.currentUnitId)
    if (bd == null || unit == null) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text("Latihan tidak tersedia.", color = p.textMuted)
        }
        return
    }

    val uKey = vm.uKey(state.currentBookId, unit.unitId)
    val ans = state.quizAnswers[uKey].orEmpty()
    val (qTotal, qAns, qCor) = vm.getUnitQuizStats(state.currentBookId, unit.unitId)
    val nextUid = vm.getNextUnitId(unit.unitId)
    var unitDropdownExpanded by remember { mutableStateOf(false) }

    var editingFlagKey by rememberSaveable { mutableStateOf<String?>(null) }
    var draftReason by rememberSaveable { mutableStateOf(ArabicFormatter.FLAG_REASONS.first()) }
    var draftNote by rememberSaveable { mutableStateOf("") }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(p.bgApp),
        contentAlignment = Alignment.TopCenter
    ) {
    LazyColumn(
        modifier = Modifier
            .widthIn(max = 820.dp)
            .fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            EditorialCard {
                Text("PILIH UNIT LATIHAN", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = p.textLight)
                Spacer(Modifier.height(6.dp))
                Box {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = p.bgSubtle,
                        border = BorderStroke(1.dp, p.border),
                        modifier = Modifier.fillMaxWidth().clickable { unitDropdownExpanded = true }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                "Unit ${unit.unitNumber} (${unit.exercises.size} soal): ${unit.titleId}",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                                color = p.textMain,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            Icon(Icons.Rounded.ArrowDropDown, contentDescription = null, tint = p.textMuted)
                        }
                    }
                    DropdownMenu(
                        expanded = unitDropdownExpanded,
                        onDismissRequest = { unitDropdownExpanded = false }
                    ) {
                        bd.units.keys.sorted().forEach { uid ->
                            val item = bd.units[uid] ?: return@forEach
                            DropdownMenuItem(
                                text = {
                                    Text("Unit ${item.unitNumber} (${item.exercises.size} soal): ${item.titleId}", fontSize = 12.sp)
                                },
                                onClick = {
                                    unitDropdownExpanded = false
                                    vm.openUnitQuiz(uid)
                                }
                            )
                        }
                    }
                }

                HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp), color = p.border)

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Terjemahkan Semua Soal", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = p.textMain)
                        Text("Tampilkan Bahasa Indonesia di bawah teks Arab", fontSize = 11.sp, color = p.textLight)
                    }
                    Switch(
                        checked = state.translateAllQuiz,
                        onCheckedChange = { vm.toggleTranslateAll() },
                        colors = SwitchDefaults.colors(checkedTrackColor = p.accent)
                    )
                }
            }
        }

        itemsIndexed(unit.exercises, key = { idx, ex -> "${ex.id}_$idx" }) { exIdx, ex ->
            val tKey = "${state.currentBookId}::${unit.unitId}_$exIdx"
            val showTrans = if (state.translateAllQuiz) state.translatedQuestions[tKey] != false else state.translatedQuestions[tKey] == true
            val chosen = ans[exIdx]
            val isAnswered = chosen != null
            val isCorrect = isAnswered && chosen == ex.correctIndex

            val fk = vm.fKey(state.currentBookId, unit.unitId, ex.id)
            val flagObj = state.flaggedQuestions[fk]
            val isEditing = editingFlagKey == fk

            EditorialCard(borderColor = if (flagObj != null) p.errorText.copy(alpha = 0.45f) else p.border) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                        Text(
                            "السؤال ${ArabicFormatter.toArabicDigits(exIdx + 1)} من ${ArabicFormatter.toArabicDigits(unit.exercises.size)}",
                            fontFamily = ArabicFonts.Naskh,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = p.accentText
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = if (flagObj != null) p.errorBg else p.bgApp,
                            border = BorderStroke(1.dp, if (flagObj != null) p.errorText.copy(alpha = 0.4f) else p.border),
                            modifier = Modifier.clickable {
                                if (isEditing) {
                                    editingFlagKey = null
                                } else {
                                    editingFlagKey = fk
                                    draftReason = flagObj?.reason ?: ArabicFormatter.FLAG_REASONS.first()
                                    draftNote = flagObj?.note ?: ""
                                }
                            }
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(Icons.Rounded.Flag, contentDescription = null, tint = if (flagObj != null) p.errorText else p.textMuted, modifier = Modifier.size(13.dp))
                                Text(if (flagObj != null) "Ditandai" else "Tandai", fontSize = 11.sp, color = if (flagObj != null) p.errorText else p.textMuted)
                            }
                        }

                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = if (showTrans) p.goldSoft else p.bgApp,
                            border = BorderStroke(1.dp, if (showTrans) p.gold else p.border),
                            modifier = Modifier.clickable { vm.toggleQuestionTranslation(unit.unitId, exIdx) }
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 11.dp, vertical = 7.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(Icons.Rounded.Translate, contentDescription = null, tint = p.gold, modifier = Modifier.size(13.dp))
                                Text(if (showTrans) "Tutup Terjemah" else "ترجمة • Terjemah", fontSize = 11.sp, color = p.textMain)
                            }
                        }
                    }
                }

                if (flagObj != null && !isEditing) {
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(p.errorBg)
                            .border(1.dp, p.errorText.copy(alpha = 0.25f), RoundedCornerShape(10.dp))
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            "Ditandai: ${flagObj.reason}${if (flagObj.note.isNotBlank()) " — ${flagObj.note}" else ""}",
                            fontSize = 11.sp,
                            color = p.errorText,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        Text(
                            "Ubah",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = p.errorText,
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .clickable {
                                    editingFlagKey = fk
                                    draftReason = flagObj.reason
                                    draftNote = flagObj.note
                                }
                                .padding(horizontal = 8.dp, vertical = 4.dp)
                        )
                    }
                }

                if (isEditing) {
                    Spacer(Modifier.height(10.dp))
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(p.bgSubtle)
                            .border(1.dp, p.border, RoundedCornerShape(12.dp))
                            .padding(10.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text("Tandai Masalah / Kesalahan Soal", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = p.textMain)
                        @OptIn(ExperimentalLayoutApi::class)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            ArabicFormatter.FLAG_REASONS.forEach { reason ->
                                val active = draftReason == reason
                                Surface(
                                    shape = RoundedCornerShape(999.dp),
                                    color = if (active) p.accent else p.bgCard,
                                    border = BorderStroke(1.dp, if (active) p.accent else p.border),
                                    modifier = Modifier.clickable { draftReason = reason }
                                ) {
                                    Text(reason, fontSize = 10.sp, color = if (active) Color.White else p.textMuted, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
                                }
                            }
                        }
                        OutlinedTextField(
                            value = draftNote,
                            onValueChange = { draftNote = it },
                            placeholder = { Text("Catatan perbaikan (opsional)...", fontSize = 12.sp) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = {
                                    vm.saveQuestionFlag(state.currentBookId, unit.unitId, ex.id, exIdx, draftReason, draftNote)
                                    editingFlagKey = null
                                },
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = p.accent),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("Simpan Tanda", fontSize = 12.sp, color = Color.White)
                            }
                            if (flagObj != null) {
                                OutlinedButton(
                                    onClick = {
                                        vm.removeQuestionFlag(fk)
                                        editingFlagKey = null
                                    },
                                    border = BorderStroke(1.dp, p.errorText.copy(alpha = 0.4f))
                                ) {
                                    Text("Hapus", fontSize = 12.sp, color = p.errorText)
                                }
                            }
                            OutlinedButton(onClick = { editingFlagKey = null }) {
                                Text("Batal", fontSize = 12.sp, color = p.textMuted)
                            }
                        }
                    }
                }

                Spacer(Modifier.height(10.dp))
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                    Text(
                        text = ex.questionAr,
                        fontFamily = ArabicFonts.Naskh,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = p.textMain,
                        lineHeight = 32.sp,
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                if (showTrans) {
                    Spacer(Modifier.height(8.dp))
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(p.goldSoft)
                            .border(1.dp, p.gold.copy(alpha = 0.3f), RoundedCornerShape(10.dp))
                            .padding(10.dp)
                    ) {
                        Text("Terjemah: ${ex.questionId}", fontSize = 12.sp, color = p.textMain)
                    }
                }

                Spacer(Modifier.height(10.dp))

                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    ex.optionsAr.forEachIndexed { optIdx, optAr ->
                        val bgColor: Color
                        val borderColor: Color
                        val textColor: Color
                        val badgeBg: Color
                        val badgeText: Color

                        if (isAnswered) {
                            when {
                                optIdx == ex.correctIndex -> {
                                    bgColor = p.successBg
                                    borderColor = p.successText
                                    textColor = p.successText
                                    badgeBg = p.successText
                                    badgeText = Color.White
                                }
                                optIdx == chosen -> {
                                    bgColor = p.errorBg
                                    borderColor = p.errorText
                                    textColor = p.errorText
                                    badgeBg = p.errorText
                                    badgeText = Color.White
                                }
                                else -> {
                                    bgColor = p.bgCard
                                    borderColor = p.border
                                    textColor = p.textLight
                                    badgeBg = p.bgCard
                                    badgeText = p.textLight
                                }
                            }
                        } else {
                            bgColor = p.bgSubtle
                            borderColor = p.border
                            textColor = p.textMain
                            badgeBg = p.bgCard
                            badgeText = p.textMuted
                        }

                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = bgColor,
                            border = BorderStroke(1.dp, borderColor),
                            modifier = Modifier.fillMaxWidth().clickable(enabled = !isAnswered) {
                                vm.answerQuiz(unit.unitId, exIdx, optIdx)
                            }
                        ) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                                        verticalAlignment = Alignment.Top
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(26.dp)
                                                .clip(CircleShape)
                                                .background(badgeBg)
                                                .border(1.dp, borderColor, CircleShape),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Text(
                                                ArabicFormatter.ARABIC_OPTION_LETTERS.getOrElse(optIdx) { "${optIdx + 1}" },
                                                fontFamily = ArabicFonts.Naskh,
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = badgeText
                                            )
                                        }
                                        Text(
                                            optAr,
                                            fontFamily = ArabicFonts.Naskh,
                                            fontSize = 15.sp,
                                            color = textColor,
                                            lineHeight = 25.sp,
                                            modifier = Modifier.weight(1f)
                                        )
                                    }
                                }
                                if (showTrans && optIdx < ex.optionsId.size) {
                                    HorizontalDivider(modifier = Modifier.padding(vertical = 6.dp), color = p.border.copy(alpha = 0.6f))
                                    Text(ex.optionsId[optIdx], fontSize = 12.sp, color = p.textMuted)
                                }
                            }
                        }
                    }
                }

                if (isAnswered) {
                    Spacer(Modifier.height(10.dp))
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(if (isCorrect) p.successBg else p.errorBg)
                            .border(1.dp, (if (isCorrect) p.successText else p.errorText).copy(alpha = 0.3f), RoundedCornerShape(12.dp))
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                if (isCorrect) "إجابة صحيحة • Jawaban Benar" else "إجابة خاطئة • Kurang Tepat",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (isCorrect) p.successText else p.errorText
                            )
                            if (!showTrans) {
                                Text(
                                    "Terjemahkan",
                                    fontSize = 11.sp,
                                    color = p.textMuted,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(6.dp))
                                        .clickable { vm.toggleQuestionTranslation(unit.unitId, exIdx) }
                                        .padding(horizontal = 8.dp, vertical = 4.dp)
                                )
                            }
                        }
                        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                            Text(
                                ex.explanationAr,
                                fontFamily = ArabicFonts.Naskh,
                                fontSize = 14.sp,
                                color = p.textMain,
                                lineHeight = 24.sp,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                        if (showTrans) {
                            HorizontalDivider(color = p.border)
                            Text(ex.explanationId, fontSize = 12.sp, color = p.textMuted)
                        }
                    }
                }
            }
        }

        if (qTotal > 0 && qAns == qTotal) {
            item {
                EditorialCard(borderColor = p.accent.copy(alpha = 0.4f)) {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        val unitScore = (qCor * 100) / qTotal
                        Text("EVALUASI UNIT ${unit.unitNumber}", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = p.gold)
                        Text(
                            "Nilai $unitScore",
                            fontSize = 26.sp,
                            fontWeight = FontWeight.Bold,
                            color = p.accentText
                        )
                        Text(
                            "$qCor / $qTotal Jawaban Benar",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = p.textMuted
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            OutlinedButton(
                                onClick = { vm.resetUnitQuiz(unit.unitId) },
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier.weight(1f).height(44.dp)
                            ) {
                                Text("Ulangi Latihan", fontSize = 12.sp, color = p.textMain)
                            }
                            if (nextUid != null) {
                                Button(
                                    onClick = { vm.openUnitReader(nextUid, 0) },
                                    shape = RoundedCornerShape(10.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = p.accent),
                                    modifier = Modifier.weight(1f).height(44.dp)
                                ) {
                                    Text("Lanjut Unit ${unit.unitNumber + 1}", fontSize = 12.sp, color = Color.White)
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
