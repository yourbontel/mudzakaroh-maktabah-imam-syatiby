package id.imamsyatiby.mudzakaroh.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.rounded.AssignmentTurnedIn
import androidx.compose.material.icons.rounded.Bookmark
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Event
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.imamsyatiby.mudzakaroh.model.ArabicFontChoice
import id.imamsyatiby.mudzakaroh.model.KajianMarkerEntry
import id.imamsyatiby.mudzakaroh.model.KajianMarkerKind
import id.imamsyatiby.mudzakaroh.model.ReaderMode
import id.imamsyatiby.mudzakaroh.ui.components.EditorialCard
import id.imamsyatiby.mudzakaroh.ui.components.ThemeSwitcherPill
import id.imamsyatiby.mudzakaroh.ui.theme.ArabicFonts
import id.imamsyatiby.mudzakaroh.ui.theme.EditorialPalette
import id.imamsyatiby.mudzakaroh.ui.theme.LocalEditorialPalette
import id.imamsyatiby.mudzakaroh.util.ArabicFormatter
import id.imamsyatiby.mudzakaroh.viewmodel.MainUiState
import id.imamsyatiby.mudzakaroh.viewmodel.MainViewModel
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

@Composable
fun ReaderScreen(
    state: MainUiState,
    vm: MainViewModel
) {
    val p = LocalEditorialPalette.current
    val unit = state.booksData[state.currentBookId]?.units?.get(state.currentUnitId)
    val page = unit?.pages?.getOrNull(state.currentPageIdx) ?: unit?.pages?.firstOrNull()

    if (unit == null || page == null) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text("Halaman materi tidak tersedia.", color = p.textMuted)
        }
        return
    }

    val scrollState = rememberScrollState()
    val coroutineScope = rememberCoroutineScope()
    var scrollRootY by remember { mutableFloatStateOf(0f) }
    var hasScrollRoot by remember { mutableStateOf(false) }
    val sentenceYPositions = remember(
        unit.unitId,
        page.bookPage,
        state.readerMode,
        state.arabicFontSize,
        state.arabicFont,
        state.showHarakat,
        state.kajianSelectionKind
    ) { mutableStateMapOf<String, Float>() }

    LaunchedEffect(state.currentUnitId, state.currentPageIdx) {
        val pending = state.pendingScrollSentence
        val visibleForPending = pending != null && when (state.readerMode) {
            ReaderMode.BILINGUAL -> true
            ReaderMode.ARABIC -> pending.lang == "ar"
            ReaderMode.INDONESIAN -> pending.lang == "id"
        }
        if (!visibleForPending) {
            scrollState.scrollTo(0)
            if (pending != null) vm.consumePendingScrollSentence()
        }
    }

    val pendingTarget = state.pendingScrollSentence
    val pendingTargetKey = pendingTarget?.let { "${it.lang}:${it.index}" }
    val pendingTargetY = if (pendingTargetKey != null) sentenceYPositions[pendingTargetKey] else null
    LaunchedEffect(pendingTargetKey, pendingTargetY) {
        if (pendingTarget != null && pendingTargetY != null) {
            scrollState.animateScrollTo((pendingTargetY - 120f).roundToInt().coerceAtLeast(0))
            vm.consumePendingScrollSentence()
        }
    }

    val bookmarked = state.bookmarks.containsKey(vm.bmKey(state.currentBookId, unit.unitId, page.bookPage))
    val quizLocked = vm.isQuizLocked(state.currentBookId, unit.unitId)
    val isAdmin = state.currentUser?.isAdmin == true
    val bookKajian = state.accessConfig.kajianMarkers[state.currentBookId]
    val isPlannedHere = bookKajian?.planned?.let { it.unitId == unit.unitId && it.bookPage == page.bookPage } == true
    val isCompletedHere = bookKajian?.completed?.let { it.unitId == unit.unitId && it.bookPage == page.bookPage } == true
    val hasAnyKajian = bookKajian?.planned != null || bookKajian?.completed != null
    val plannedArIdx = if (isPlannedHere && bookKajian?.planned?.sentenceLang != "id") bookKajian?.planned?.sentenceIndex else null
    val plannedIdIdx = if (isPlannedHere && bookKajian?.planned?.sentenceLang == "id") bookKajian?.planned?.sentenceIndex else null
    val completedArIdx = if (isCompletedHere && bookKajian?.completed?.sentenceLang != "id") bookKajian?.completed?.sentenceIndex else null
    val completedIdIdx = if (isCompletedHere && bookKajian?.completed?.sentenceLang == "id") bookKajian?.completed?.sentenceIndex else null
    val isSelectingKajian = isAdmin && state.kajianSelectionKind != null

    var editingKajianKind by remember { mutableStateOf<KajianMarkerKind?>(null) }
    LaunchedEffect(state.kajianSelectionKind) {
        if (state.kajianSelectionKind == null) {
            editingKajianKind = null
        }
    }
    var draftKajianNote by remember { mutableStateOf("") }
    var draftSentenceIdx by remember { mutableStateOf<Int?>(null) }
    var draftSentenceLang by remember { mutableStateOf("ar") }
    var draftSentenceText by remember { mutableStateOf("") }
    val arabicFont = ArabicFonts.resolve(state.arabicFont)
    val parsedArabic = remember(page.textAr, state.showHarakat) {
        ArabicFormatter.parseKitabPage(page.textAr, "ar", state.showHarakat)
    }
    val parsedIndo = remember(page.textId) {
        ArabicFormatter.parseKitabPage(page.textId, "id", true)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(p.bgApp)
            .onGloballyPositioned {
                scrollRootY = it.positionInRoot().y
                hasScrollRoot = true
            }
            .verticalScroll(scrollState)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        EditorialCard {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                Text(
                    text = unit.titleAr,
                    fontFamily = ArabicFonts.Naskh,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Bold,
                    color = p.textMain,
                    modifier = Modifier.fillMaxWidth()
                )
            }
            Text(unit.titleId, fontSize = 12.sp, color = p.textMuted)

            HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp), color = p.border)

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(p.bgApp)
                        .border(1.dp, p.border, RoundedCornerShape(10.dp))
                        .padding(3.dp)
                ) {
                    ReaderMode.entries.forEach { mode ->
                        val active = state.readerMode == mode
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(7.dp))
                                .background(if (active) p.accent else Color.Transparent)
                                .clickable { vm.setReaderMode(mode) }
                                .padding(horizontal = 10.dp, vertical = 5.dp)
                        ) {
                            Text(mode.label, fontSize = 11.sp, fontWeight = FontWeight.Medium, color = if (active) Color.White else p.textMuted)
                        }
                    }
                }

                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(p.bgApp)
                        .border(1.dp, p.border, RoundedCornerShape(10.dp))
                        .padding(horizontal = 6.dp, vertical = 3.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        "A-",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = p.textMuted,
                        modifier = Modifier.clickable { vm.adjustFontSize(-2) }.padding(horizontal = 4.dp, vertical = 2.dp)
                    )
                    Text("${state.arabicFontSize}", fontSize = 11.sp, color = p.textLight)
                    Text(
                        "A+",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = p.textMuted,
                        modifier = Modifier.clickable { vm.adjustFontSize(2) }.padding(horizontal = 4.dp, vertical = 2.dp)
                    )
                }
            }

            HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp), color = p.border.copy(alpha = 0.7f))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    ArabicFontChoice.entries.forEach { font ->
                        val active = state.arabicFont == font
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = if (active) p.accentSoft else p.bgApp,
                            border = BorderStroke(1.dp, if (active) p.accentText else p.border),
                            modifier = Modifier.clickable { vm.setArabicFont(font) }
                        ) {
                            Text(
                                font.label,
                                fontSize = 10.sp,
                                fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal,
                                color = if (active) p.accentText else p.textMuted,
                                modifier = Modifier.padding(horizontal = 7.dp, vertical = 4.dp)
                            )
                        }
                    }

                    Surface(
                        shape = RoundedCornerShape(6.dp),
                        color = if (state.showHarakat) p.goldSoft else p.bgApp,
                        border = BorderStroke(1.dp, if (state.showHarakat) p.gold else p.border),
                        modifier = Modifier.clickable { vm.toggleHarakat() }
                    ) {
                        Text(
                            if (state.showHarakat) "Harakat" else "Gundul",
                            fontSize = 10.sp,
                            fontWeight = if (state.showHarakat) FontWeight.SemiBold else FontWeight.Normal,
                            color = if (state.showHarakat) p.textMain else p.textMuted,
                            modifier = Modifier.padding(horizontal = 7.dp, vertical = 4.dp)
                        )
                    }
                }

                Spacer(Modifier.width(6.dp))
                ThemeSwitcherPill(current = state.appTheme, onSelect = { vm.setTheme(it) })
            }
        }

        if (unit.subtopics.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("LOMPAT KE SUB-BAB", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = p.textLight)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    unit.subtopics.forEach { sub ->
                        val isActive = page.bookPage == sub.bookPage
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = if (isActive) p.accentSoft else p.bgCard,
                            border = BorderStroke(1.dp, if (isActive) p.accentText else p.border),
                            modifier = Modifier.widthIn(max = 185.dp).clickable { vm.jumpToBookPage(sub.bookPage) }
                        ) {
                            Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)) {
                                Text("hlm. ${sub.bookPage}", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = p.gold)
                                Text(
                                    sub.titleId,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Medium,
                                    color = if (isActive) p.accentText else p.textMuted,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }
            }
        }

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
                        .background(p.bgSubtle)
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Halaman Kitab ${page.bookPage}", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = p.accentText)
                        Text("• ص ${ArabicFormatter.toArabicDigits(page.bookPage)}", fontFamily = ArabicFonts.Naskh, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = p.gold)
                    }

                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = if (bookmarked) p.goldSoft else p.bgCard,
                        border = BorderStroke(1.dp, if (bookmarked) p.gold else p.border),
                        modifier = Modifier.clickable { vm.togglePageBookmark() }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                if (bookmarked) Icons.Rounded.Bookmark else Icons.Outlined.BookmarkBorder,
                                contentDescription = null,
                                tint = if (bookmarked) p.gold else p.textMuted,
                                modifier = Modifier.size(14.dp)
                            )
                            Text(
                                if (bookmarked) "Ditandai" else "Tanda Baca",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = if (bookmarked) p.textMain else p.textMuted
                            )
                        }
                    }
                }
                HorizontalDivider(color = p.border)

                if (isPlannedHere || isCompletedHere || isAdmin) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(p.bgSubtle.copy(alpha = 0.5f))
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        if (isPlannedHere && bookKajian?.planned != null) {
                            KajianBannerCard(
                                marker = bookKajian.planned,
                                kind = KajianMarkerKind.PLANNED,
                                readerMode = state.readerMode,
                                p = p,
                                onScrollToSentence = { lang, idx ->
                                    val targetY = sentenceYPositions["$lang:$idx"]
                                    if (targetY != null) {
                                        coroutineScope.launch {
                                            scrollState.animateScrollTo((targetY - 120f).roundToInt().coerceAtLeast(0))
                                        }
                                    }
                                },
                                onViewInBilingual = { lang, idx -> vm.viewKajianInBilingual(lang, idx) },
                                onShareWa = { vm.shareKajianToWhatsApp(state.currentBookId) }
                            )
                        }

                        if (isCompletedHere && bookKajian?.completed != null) {
                            KajianBannerCard(
                                marker = bookKajian.completed,
                                kind = KajianMarkerKind.COMPLETED,
                                readerMode = state.readerMode,
                                p = p,
                                onScrollToSentence = { lang, idx ->
                                    val targetY = sentenceYPositions["$lang:$idx"]
                                    if (targetY != null) {
                                        coroutineScope.launch {
                                            scrollState.animateScrollTo((targetY - 120f).roundToInt().coerceAtLeast(0))
                                        }
                                    }
                                },
                                onViewInBilingual = { lang, idx -> vm.viewKajianInBilingual(lang, idx) },
                                onShareWa = { vm.shareKajianToWhatsApp(state.currentBookId) }
                            )
                        }

                        if (isAdmin) {
                            val activeSelection = state.kajianSelectionKind
                            if (activeSelection != null) {
                                val isSelPlanned = activeSelection == KajianMarkerKind.PLANNED
                                val isSamePageForSel = if (isSelPlanned) isPlannedHere else isCompletedHere
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(p.accentSoft)
                                        .border(1.dp, p.accent.copy(alpha = 0.4f), RoundedCornerShape(10.dp))
                                        .padding(10.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(
                                        "Mode Pilih Kalimat • ${if (isSelPlanned) "Akan Dibahas" else "Batas Selesai"}",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = p.accentText
                                    )
                                    Text(
                                        "Ketuk kalimat mana saja pada teks di bawah ini, atau tandai seluruh halaman.",
                                        fontSize = 10.sp,
                                        color = p.textMuted
                                    )
                                    Row(
                                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Surface(
                                            shape = RoundedCornerShape(8.dp),
                                            color = p.accent,
                                            modifier = Modifier.clickable {
                                                val existing = if (isSelPlanned) bookKajian?.planned else bookKajian?.completed
                                                draftKajianNote = if (isSamePageForSel) existing?.note.orEmpty() else ""
                                                draftSentenceIdx = null
                                                draftSentenceLang = "ar"
                                                draftSentenceText = ""
                                                editingKajianKind = activeSelection
                                            }
                                        ) {
                                            Text(
                                                "Tandai Seluruh Halaman",
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = Color.White,
                                                modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp)
                                            )
                                        }
                                        if (isSamePageForSel) {
                                            Surface(
                                                shape = RoundedCornerShape(8.dp),
                                                color = p.bgCard,
                                                border = BorderStroke(1.dp, p.errorText.copy(alpha = 0.45f)),
                                                modifier = Modifier.clickable {
                                                    vm.clearKajianMarker(state.currentBookId, activeSelection)
                                                }
                                            ) {
                                                Text(
                                                    "Hapus Penanda",
                                                    fontSize = 10.sp,
                                                    fontWeight = FontWeight.SemiBold,
                                                    color = p.errorText,
                                                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp)
                                                )
                                            }
                                        }
                                        Surface(
                                            shape = RoundedCornerShape(8.dp),
                                            color = p.bgCard,
                                            border = BorderStroke(1.dp, p.border),
                                            modifier = Modifier.clickable { vm.cancelKajianSelection() }
                                        ) {
                                            Text(
                                                "Batal",
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = p.textMuted,
                                                modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp)
                                            )
                                        }
                                    }
                                }
                            } else {
                                Row(
                                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Surface(
                                        shape = RoundedCornerShape(8.dp),
                                        color = if (isPlannedHere) p.accent else p.bgCard,
                                        border = BorderStroke(1.dp, if (isPlannedHere) p.accent else p.border),
                                        modifier = Modifier.clickable {
                                            vm.startKajianSelection(KajianMarkerKind.PLANNED)
                                        }
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                                        ) {
                                            Icon(Icons.Rounded.Event, contentDescription = null, tint = if (isPlannedHere) Color.White else p.accentText, modifier = Modifier.size(13.dp))
                                            Text(
                                                if (isPlannedHere) "Edit Akan Dibahas" else "Tandai Akan Dibahas",
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = if (isPlannedHere) Color.White else p.textMain
                                            )
                                        }
                                    }

                                    Surface(
                                        shape = RoundedCornerShape(8.dp),
                                        color = if (isCompletedHere) p.gold else p.bgCard,
                                        border = BorderStroke(1.dp, if (isCompletedHere) p.gold else p.border),
                                        modifier = Modifier.clickable {
                                            vm.startKajianSelection(KajianMarkerKind.COMPLETED)
                                        }
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                                        ) {
                                            Icon(Icons.Rounded.Flag, contentDescription = null, tint = if (isCompletedHere) Color.White else p.gold, modifier = Modifier.size(13.dp))
                                            Text(
                                                if (isCompletedHere) "Edit Batas Selesai" else "Tandai Batas Selesai",
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = if (isCompletedHere) Color.White else p.textMain
                                            )
                                        }
                                    }

                                    if (hasAnyKajian) {
                                        Surface(
                                            shape = RoundedCornerShape(8.dp),
                                            color = p.accentSoft,
                                            border = BorderStroke(1.dp, p.accent.copy(alpha = 0.25f)),
                                            modifier = Modifier.clickable { vm.shareKajianToWhatsApp(state.currentBookId) }
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                                            ) {
                                                Icon(Icons.Rounded.Share, contentDescription = null, tint = p.accentText, modifier = Modifier.size(13.dp))
                                                Text("Share WA", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = p.accentText)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    HorizontalDivider(color = p.border)
                }

                val onSentenceTap: (String, Int) -> Unit = { lang, sIdx ->
                    val activeKind = state.kajianSelectionKind
                    if (activeKind != null) {
                        val parsedPage = if (lang == "id") parsedIndo else parsedArabic
                        val sentence = parsedPage.sentencesByIndex[sIdx]
                        if (sentence != null) {
                            val existing = if (activeKind == KajianMarkerKind.PLANNED) bookKajian?.planned else bookKajian?.completed
                            val sameSentence = existing != null &&
                                existing.unitId == unit.unitId &&
                                existing.bookPage == page.bookPage &&
                                existing.sentenceIndex == sIdx &&
                                existing.sentenceLang == lang
                            draftSentenceIdx = sIdx
                            draftSentenceLang = lang
                            draftSentenceText = sentence.rawText
                            draftKajianNote = if (sameSentence) existing?.note.orEmpty() else ""
                            editingKajianKind = activeKind
                        }
                    }
                }

                val pageBodyContent: @Composable () -> Unit = {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        if (state.readerMode != ReaderMode.INDONESIAN) {
                            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                                Column(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    if (parsedArabic.bodyBlocks.isEmpty() && parsedArabic.footnoteBlocks.isEmpty()) {
                                        Text(
                                            "Halaman pemisah kitab (kosong pada cetakan asli).",
                                            fontSize = 12.sp,
                                            fontStyle = FontStyle.Italic,
                                            color = p.textLight,
                                            textAlign = TextAlign.Center,
                                            modifier = Modifier.fillMaxWidth().padding(vertical = 20.dp)
                                        )
                                    } else {
                                        parsedArabic.bodyBlocks.forEach { block ->
                                            KitabSentenceBlockText(
                                                block = block,
                                                lang = "ar",
                                                plannedSentenceIdx = plannedArIdx,
                                                completedSentenceIdx = completedArIdx,
                                                isSelecting = isSelectingKajian,
                                                fontFamily = arabicFont,
                                                fontSize = if (block.isHeading) (state.arabicFontSize + 1).sp else state.arabicFontSize.sp,
                                                fontWeight = if (block.isHeading) FontWeight.Bold else FontWeight.Normal,
                                                textColor = if (block.isHeading) p.heading else p.textMain,
                                                lineHeight = (state.arabicFontSize * 2.05f).sp,
                                                p = p,
                                                scrollRootY = scrollRootY,
                                                hasScrollRoot = hasScrollRoot,
                                                getScrollValue = { scrollState.value },
                                                onReportSentenceY = { sIdx, yPos -> sentenceYPositions["ar:$sIdx"] = yPos },
                                                onSelectSentence = { sIdx -> onSentenceTap("ar", sIdx) }
                                            )
                                        }
                                        if (parsedArabic.footnoteBlocks.isNotEmpty()) {
                                            HorizontalDivider(color = p.border)
                                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                                parsedArabic.footnoteBlocks.forEach { footBlock ->
                                                    KitabSentenceBlockText(
                                                        block = footBlock,
                                                        lang = "ar",
                                                        plannedSentenceIdx = plannedArIdx,
                                                        completedSentenceIdx = completedArIdx,
                                                        isSelecting = isSelectingKajian,
                                                        fontFamily = arabicFont,
                                                        fontSize = (state.arabicFontSize * 0.76f).sp,
                                                        fontWeight = FontWeight.Normal,
                                                        textColor = p.textMuted,
                                                        lineHeight = (state.arabicFontSize * 1.45f).sp,
                                                        p = p,
                                                        scrollRootY = scrollRootY,
                                                        hasScrollRoot = hasScrollRoot,
                                                        getScrollValue = { scrollState.value },
                                                        onReportSentenceY = { sIdx, yPos -> sentenceYPositions["ar:$sIdx"] = yPos },
                                                        onSelectSentence = { sIdx -> onSentenceTap("ar", sIdx) }
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        if (state.readerMode == ReaderMode.BILINGUAL) {
                            HorizontalDivider(color = p.gold.copy(alpha = 0.35f))
                            Text("TERJEMAHAN INDONESIA", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = p.gold)
                        }

                        if (state.readerMode != ReaderMode.ARABIC) {
                            val idSize = (state.arabicFontSize * 0.72f).coerceAtLeast(14f)
                            val allIndoBlocks = parsedIndo.bodyBlocks + parsedIndo.footnoteBlocks
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                if (allIndoBlocks.isEmpty()) {
                                    Text(
                                        "Halaman pemisah kitab (kosong pada cetakan asli).",
                                        fontSize = 12.sp,
                                        fontStyle = FontStyle.Italic,
                                        color = p.textLight,
                                        textAlign = TextAlign.Center,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                } else {
                                    allIndoBlocks.forEach { block ->
                                        KitabSentenceBlockText(
                                            block = block,
                                            lang = "id",
                                            plannedSentenceIdx = plannedIdIdx,
                                            completedSentenceIdx = completedIdIdx,
                                            isSelecting = isSelectingKajian,
                                            fontFamily = null,
                                            fontSize = if (block.isHeading) (idSize + 1f).sp else idSize.sp,
                                            fontWeight = if (block.isHeading) FontWeight.Bold else FontWeight.Normal,
                                            textColor = if (block.isHeading) p.heading else p.textMain,
                                            lineHeight = (idSize * 1.65f).sp,
                                            p = p,
                                            scrollRootY = scrollRootY,
                                            hasScrollRoot = hasScrollRoot,
                                            getScrollValue = { scrollState.value },
                                            onReportSentenceY = { sIdx, yPos -> sentenceYPositions["id:$sIdx"] = yPos },
                                            onSelectSentence = { sIdx -> onSentenceTap("id", sIdx) }
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                if (isSelectingKajian) {
                    pageBodyContent()
                } else {
                    SelectionContainer {
                        pageBodyContent()
                    }
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            OutlinedButton(
                onClick = { vm.changePage(-1) },
                enabled = state.currentPageIdx > 0,
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.outlinedButtonColors(containerColor = p.bgCard),
                border = BorderStroke(1.dp, p.border)
            ) {
                Icon(Icons.AutoMirrored.Rounded.KeyboardArrowLeft, contentDescription = null)
                Text("Sebelumnya", fontSize = 12.sp)
            }

            Text("${state.currentPageIdx + 1} / ${unit.pages.size}", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = p.textMuted)

            OutlinedButton(
                onClick = { vm.changePage(1) },
                enabled = state.currentPageIdx < unit.pages.size - 1,
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.outlinedButtonColors(containerColor = p.bgCard),
                border = BorderStroke(1.dp, p.border)
            ) {
                Text("Berikutnya", fontSize = 12.sp)
                Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, contentDescription = null)
            }
        }

        Button(
            onClick = { vm.openUnitQuiz(unit.unitId) },
            enabled = !quizLocked,
            shape = RoundedCornerShape(12.dp),
            colors = ButtonDefaults.buttonColors(containerColor = if (quizLocked) p.bgSubtle else p.accent),
            modifier = Modifier.fillMaxWidth().height(48.dp)
        ) {
            Icon(
                if (quizLocked) Icons.Rounded.Lock else Icons.Rounded.AssignmentTurnedIn,
                contentDescription = null,
                tint = if (quizLocked) p.textLight else Color.White,
                modifier = Modifier.size(18.dp)
            )
            Spacer(Modifier.width(8.dp))
            Text(
                if (quizLocked) "Latihan Unit ${unit.unitNumber} Sedang Dikunci Admin"
                else "Kerjakan Latihan Bahasa Arab Unit ${unit.unitNumber} (${unit.exercises.size} Soal)",
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = if (quizLocked) p.textLight else Color.White
            )
        }
    }

    editingKajianKind?.let { kind ->
        val isPlanned = kind == KajianMarkerKind.PLANNED
        val samePage = if (isPlanned) isPlannedHere else isCompletedHere
        val hasSentence = draftSentenceIdx != null && (draftSentenceIdx ?: 0) >= 1
        val langLabel = if (draftSentenceLang == "id") "Terjemahan Indonesia" else "Teks Arab"
        AlertDialog(
            onDismissRequest = { editingKajianKind = null },
            containerColor = p.bgCard,
            title = {
                Text(
                    if (isPlanned) "Tandai Akan Dibahas (Kajian)" else "Tandai Batas Selesai Kajian",
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                    color = p.textMain
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "Halaman Kitab ${page.bookPage} • Unit ${unit.unitNumber}: ${unit.titleId}",
                        fontSize = 12.sp,
                        color = p.textMuted
                    )
                    if (hasSentence) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(p.bgSubtle)
                                .border(1.dp, p.border, RoundedCornerShape(10.dp))
                                .padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Text(
                                "Kalimat ke-${draftSentenceIdx} ($langLabel)",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = p.accentText
                            )
                            if (draftSentenceText.isNotBlank()) {
                                val isId = draftSentenceLang == "id"
                                CompositionLocalProvider(LocalLayoutDirection provides if (isId) LayoutDirection.Ltr else LayoutDirection.Rtl) {
                                    Text(
                                        "“${ArabicFormatter.truncateSnippet(draftSentenceText, 180)}”",
                                        fontFamily = if (isId) null else ArabicFonts.Naskh,
                                        fontSize = 12.sp,
                                        color = p.textMain,
                                        maxLines = 3,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                            }
                        }
                    } else {
                        Text(
                            "Posisi: Seluruh Halaman ${page.bookPage}",
                            fontSize = 11.sp,
                            color = p.textLight
                        )
                    }
                    OutlinedTextField(
                        value = draftKajianNote,
                        onValueChange = { draftKajianNote = it },
                        label = { Text("Catatan Kajian (Opsional)", fontSize = 12.sp) },
                        placeholder = {
                            Text(
                                if (isPlanned) "Contoh: Kajian pekan depan..." else "Contoh: Selesai sampai pembahasan ke-3...",
                                fontSize = 12.sp
                            )
                        },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        vm.saveKajianMarkerOnCurrentPage(
                            kind = kind,
                            note = draftKajianNote,
                            sentenceIndex = draftSentenceIdx,
                            sentenceLang = draftSentenceLang,
                            sentenceText = draftSentenceText
                        )
                        editingKajianKind = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = p.accent)
                ) {
                    Text("Simpan", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                }
            },
            dismissButton = {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (samePage) {
                        TextButton(onClick = {
                            vm.clearKajianMarker(state.currentBookId, kind)
                            editingKajianKind = null
                        }) {
                            Text("Hapus", color = p.errorText, fontSize = 12.sp)
                        }
                    }
                    TextButton(onClick = { editingKajianKind = null }) {
                        Text("Batal", color = p.textMuted, fontSize = 12.sp)
                    }
                }
            }
        )
    }
}

@Composable
private fun KajianBannerCard(
    marker: KajianMarkerEntry,
    kind: KajianMarkerKind,
    readerMode: ReaderMode,
    p: EditorialPalette,
    onScrollToSentence: (String, Int) -> Unit,
    onViewInBilingual: (String, Int) -> Unit,
    onShareWa: () -> Unit
) {
    val isPlanned = kind == KajianMarkerKind.PLANNED
    val hasSentence = marker.sentenceIndex != null && marker.sentenceIndex >= 1
    val lang = if (marker.sentenceLang == "id") "id" else "ar"
    val langLabel = if (lang == "id") "Indo" else "Arab"
    val isVisibleHere = when (readerMode) {
        ReaderMode.BILINGUAL -> true
        ReaderMode.ARABIC -> lang == "ar"
        ReaderMode.INDONESIAN -> lang == "id"
    }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(if (isPlanned) p.accentSoft else p.goldSoft)
            .border(
                1.dp,
                if (isPlanned) p.accent.copy(alpha = 0.25f) else p.gold.copy(alpha = 0.4f),
                RoundedCornerShape(10.dp)
            )
            .padding(horizontal = 10.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.Top
    ) {
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Icon(
                    if (isPlanned) Icons.Rounded.Event else Icons.Rounded.Flag,
                    contentDescription = null,
                    tint = if (isPlanned) p.accentText else p.gold,
                    modifier = Modifier.size(14.dp)
                )
                Text(
                    if (isPlanned) "Akan Dibahas di Kajian" else "Batas Selesai Kajian",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (isPlanned) p.accentText else p.textMain
                )
                if (hasSentence) {
                    Surface(
                        shape = RoundedCornerShape(6.dp),
                        color = p.bgCard.copy(alpha = 0.85f),
                        border = BorderStroke(1.dp, p.border)
                    ) {
                        Text(
                            "Kal. ${marker.sentenceIndex} ($langLabel)",
                            fontSize = 9.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = p.textMain,
                            modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp)
                        )
                    }
                }
            }
            if (marker.sentenceText.isNotBlank()) {
                val isId = lang == "id"
                CompositionLocalProvider(LocalLayoutDirection provides if (isId) LayoutDirection.Ltr else LayoutDirection.Rtl) {
                    Text(
                        "“${ArabicFormatter.truncateSnippet(marker.sentenceText, 160)}”",
                        fontFamily = if (isId) null else ArabicFonts.Naskh,
                        fontSize = 11.sp,
                        color = p.textMain,
                        maxLines = 3,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
            if (marker.note.isNotBlank()) {
                Text(marker.note, fontSize = 10.sp, color = p.textMuted)
            }
        }
        Spacer(Modifier.width(8.dp))
        Column(
            horizontalAlignment = Alignment.End,
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(8.dp),
                color = p.accent,
                modifier = Modifier.clickable { onShareWa() }
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(Icons.Rounded.Share, contentDescription = "Share WA", tint = Color.White, modifier = Modifier.size(13.dp))
                    Text("WA", fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
                }
            }
            if (hasSentence) {
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = p.bgCard,
                    border = BorderStroke(1.dp, p.border),
                    modifier = Modifier.clickable {
                        val sIdx = marker.sentenceIndex ?: return@clickable
                        if (isVisibleHere) onScrollToSentence(lang, sIdx) else onViewInBilingual(lang, sIdx)
                    }
                ) {
                    Text(
                        if (isVisibleHere) "Ke Kalimat" else "Dwibahasa",
                        fontSize = 9.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = p.accentText,
                        modifier = Modifier.padding(horizontal = 7.dp, vertical = 4.dp)
                    )
                }
            }
        }
    }
}

@Composable
private fun KitabSentenceBlockText(
    block: ArabicFormatter.ParsedKitabBlock,
    lang: String,
    plannedSentenceIdx: Int?,
    completedSentenceIdx: Int?,
    isSelecting: Boolean,
    fontFamily: FontFamily?,
    fontSize: TextUnit,
    fontWeight: FontWeight,
    textColor: Color,
    lineHeight: TextUnit,
    p: EditorialPalette,
    scrollRootY: Float,
    hasScrollRoot: Boolean,
    getScrollValue: () -> Int,
    onReportSentenceY: (Int, Float) -> Unit,
    onSelectSentence: (Int) -> Unit
) {
    val built = remember(
        block,
        lang,
        plannedSentenceIdx,
        completedSentenceIdx,
        isSelecting,
        p
    ) {
        ArabicFormatter.buildBlockAnnotated(
            block = block,
            lang = lang,
            plannedSentenceIdx = plannedSentenceIdx,
            completedSentenceIdx = completedSentenceIdx,
            isSelecting = isSelecting,
            quranColor = p.quran,
            accentColor = p.accent,
            accentSoftColor = p.accentSoft,
            goldColor = p.gold,
            goldSoftColor = p.goldSoft,
            subtleBgColor = p.bgSubtle,
            mutedTextColor = p.textMuted
        )
    }

    var blockTopInRoot by remember { mutableFloatStateOf(0f) }
    var hasBlockPos by remember { mutableStateOf(false) }
    var textLayout by remember { mutableStateOf<TextLayoutResult?>(null) }

    LaunchedEffect(hasScrollRoot, hasBlockPos, blockTopInRoot, scrollRootY, textLayout, built) {
        if (!hasScrollRoot || !hasBlockPos) return@LaunchedEffect
        val lr = textLayout ?: return@LaunchedEffect
        val curScroll = getScrollValue()
        built.sentenceCharOffsets.forEach { (sIdx, charOffset) ->
            if (charOffset in 0 until built.annotated.length) {
                val box = lr.getBoundingBox(charOffset)
                val contentY = (blockTopInRoot - scrollRootY) + curScroll + box.top
                onReportSentenceY(sIdx, contentY)
            }
        }
    }

    Text(
        text = built.annotated,
        fontFamily = fontFamily,
        fontSize = fontSize,
        fontWeight = fontWeight,
        color = textColor,
        lineHeight = lineHeight,
        onTextLayout = { textLayout = it },
        modifier = Modifier
            .fillMaxWidth()
            .onGloballyPositioned {
                blockTopInRoot = it.positionInRoot().y
                hasBlockPos = true
            }
            .then(
                if (isSelecting) {
                    Modifier.pointerInput(isSelecting, built.annotated) {
                        detectTapGestures { offset ->
                            val lr = textLayout ?: return@detectTapGestures
                            val len = built.annotated.length
                            if (len <= 0) return@detectTapGestures
                            val safePos = lr.getOffsetForPosition(offset).coerceIn(0, len - 1)
                            val hit = built.annotated
                                .getStringAnnotations(
                                    ArabicFormatter.SENTENCE_ANNOTATION_TAG,
                                    safePos,
                                    (safePos + 1).coerceAtMost(len)
                                )
                                .firstOrNull()
                                ?: built.annotated
                                    .getStringAnnotations(
                                        ArabicFormatter.SENTENCE_ANNOTATION_TAG,
                                        (safePos - 1).coerceAtLeast(0),
                                        (safePos + 2).coerceAtMost(len)
                                    )
                                    .firstOrNull()
                            val hitIdx = hit?.item?.toIntOrNull()
                            if (hitIdx != null) {
                                onSelectSentence(hitIdx)
                            }
                        }
                    }
                } else {
                    Modifier
                }
            )
    )
}
