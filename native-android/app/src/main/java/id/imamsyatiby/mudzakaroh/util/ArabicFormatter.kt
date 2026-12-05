package id.imamsyatiby.mudzakaroh.util

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.sp

object ArabicFormatter {
    const val SENTENCE_ANNOTATION_TAG = "KAJIAN_SENTENCE"

    private val ARABIC_DIGITS = charArrayOf('٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩')
    val ARABIC_OPTION_LETTERS = listOf("أ", "ب", "ج", "د")
    val FLAG_REASONS = listOf(
        "Kunci jawaban keliru",
        "Typo / Bahasa Arab",
        "Terjemahan kurang tepat",
        "Tidak sesuai kitab"
    )

    private val TASHKIL_REGEX = Regex("[\u064B-\u065F\u0670]")
    private val QURAN_REGEX = Regex("(﴿[^﴾]+﴾)")
    private val FOOTNOTE_REGEX = Regex("^\\([٠-٩0-9]+\\)")
    private val HEADING_PREFIX_REGEX = Regex("^(المقدمة|التمهيد|الباب|الفصل|المبحث|المطلب|الفرع|تعريف|أقسام|شروط|أنواع|خاتمة|أهم النتائج|النوع|الدليل|الاتجاه|أولاً|ثانياً)")
    private val NUMBER_TOKEN_REGEX = Regex("^[0-9٠-٩]{1,3}$")
    private val SINGLE_LATIN_REGEX = Regex("^[A-Za-z]$")

    private val SENTENCE_END_CHARS = setOf('.', '؟', '?', '!')
    private val CLOSING_PUNCT = setOf('"', '\'', '”', '’', '»', ')', ']', '}', '﴾')
    private val NON_BREAKING_ABBREVS = setOf(
        "dst", "dll", "dkk", "hlm", "hal", "no", "vol", "cet", "terj",
        "qs", "hr", "saw", "swt", "ra", "as", "rh", "prof", "dr", "kh", "ust",
        "إلخ", "هـ", "ص", "ج", "ط"
    )

    fun toArabicDigits(num: Int): String {
        val s = num.toString()
        val sb = StringBuilder(s.length)
        for (ch in s) {
            if (ch in '0'..'9') sb.append(ARABIC_DIGITS[ch - '0'])
            else sb.append(ch)
        }
        return sb.toString()
    }

    fun truncateSnippet(text: String, maxLen: Int = 140): String {
        val clean = text.replace(Regex("\\s+"), " ").trim()
        if (clean.length <= maxLen) return clean
        return clean.substring(0, maxLen).trimEnd() + "…"
    }

    fun stripHarakatOutsideQuran(text: String): String {
        val result = StringBuilder()
        var lastIndex = 0
        for (match in QURAN_REGEX.findAll(text)) {
            if (match.range.first > lastIndex) {
                val plain = text.substring(lastIndex, match.range.first)
                result.append(TASHKIL_REGEX.replace(plain, ""))
            }
            result.append(match.value)
            lastIndex = match.range.last + 1
        }
        if (lastIndex < text.length) {
            result.append(TASHKIL_REGEX.replace(text.substring(lastIndex), ""))
        }
        return result.toString()
    }

    private fun isAnyDigitChar(ch: Char): Boolean {
        return ch in '0'..'9' || ch in '٠'..'٩'
    }

    private fun extractTokenBeforeDot(line: String, dotIdx: Int): String {
        var k = dotIdx - 1
        while (k >= 0 && !line[k].isWhitespace()) {
            k--
        }
        return line.substring(k + 1, dotIdx).trimStart('(', '"', '\'', '«', '[', '{')
    }

    private fun shouldIgnorePeriod(line: String, dotIdx: Int): Boolean {
        if (dotIdx + 1 < line.length && isAnyDigitChar(line[dotIdx + 1])) {
            return true
        }
        val token = extractTokenBeforeDot(line, dotIdx)
        if (token.isEmpty()) return false
        if (NUMBER_TOKEN_REGEX.matches(token)) return true
        if (SINGLE_LATIN_REGEX.matches(token)) return true
        if (token.contains('.') && token.length <= 8) return true
        return NON_BREAKING_ABBREVS.contains(token.lowercase())
    }

    fun splitLineIntoSentences(line: String): List<String> {
        val trimmed = line.trim()
        if (trimmed.isEmpty()) return emptyList()
        val sentences = mutableListOf<String>()
        var inQuran = false
        var start = 0
        var i = 0

        while (i < trimmed.length) {
            val ch = trimmed[i]
            if (ch == '﴿') {
                inQuran = true
                i++
                continue
            }
            if (ch == '﴾') {
                inQuran = false
                i++
                continue
            }

            if (!inQuran && SENTENCE_END_CHARS.contains(ch)) {
                if (ch == '.' && ((i > 0 && trimmed[i - 1] == '.') || (i + 1 < trimmed.length && trimmed[i + 1] == '.'))) {
                    while (i < trimmed.length && trimmed[i] == '.') i++
                    continue
                }
                if (ch == '.' && shouldIgnorePeriod(trimmed, i)) {
                    i++
                    continue
                }
                var j = i + 1
                while (j < trimmed.length && CLOSING_PUNCT.contains(trimmed[j])) {
                    j++
                }
                if (j < trimmed.length && !trimmed[j].isWhitespace()) {
                    i = j
                    continue
                }
                val piece = trimmed.substring(start, j).trim()
                if (piece.isNotEmpty()) sentences.add(piece)
                while (j < trimmed.length && trimmed[j].isWhitespace()) {
                    j++
                }
                start = j
                i = j
                continue
            }
            i++
        }

        if (start < trimmed.length) {
            val tail = trimmed.substring(start).trim()
            if (tail.isNotEmpty()) sentences.add(tail)
        }
        return sentences
    }

    data class ParsedSentence(
        val index: Int,
        val rawText: String,
        val displayText: String
    )

    data class ParsedKitabLine(
        val sentences: List<ParsedSentence>
    )

    data class ParsedKitabBlock(
        val isHeading: Boolean,
        val isFootnote: Boolean,
        val lines: List<ParsedKitabLine>
    )

    data class ParsedKitabPage(
        val bodyBlocks: List<ParsedKitabBlock>,
        val footnoteBlocks: List<ParsedKitabBlock>,
        val sentencesByIndex: Map<Int, ParsedSentence>
    )

    fun parseKitabPage(rawText: String, lang: String, showHarakat: Boolean = true): ParsedKitabPage {
        if (rawText.isBlank()) {
            return ParsedKitabPage(emptyList(), emptyList(), emptyMap())
        }
        val parts = rawText.split(Regex("\\n\\n+")).map { it.trim() }.filter { it.isNotEmpty() }
        val rawBody = mutableListOf<Pair<String, Boolean>>()
        val rawFeet = mutableListOf<String>()

        parts.forEachIndexed { idx, raw ->
            val isFoot = FOOTNOTE_REGEX.containsMatchIn(raw)
            if (isFoot) {
                rawFeet.add(raw)
            } else {
                val isHeading = if (lang == "ar") {
                    raw.length <= 64 &&
                        !raw.endsWith(".") && !raw.endsWith("؟") && !raw.endsWith("!") &&
                        (raw.endsWith(":") || idx == 0 || HEADING_PREFIX_REGEX.containsMatchIn(raw))
                } else {
                    raw.length <= 76 &&
                        !raw.endsWith(".") && !raw.endsWith("?") && !raw.endsWith("!") &&
                        (raw.endsWith(":") || idx == 0)
                }
                rawBody.add(raw to isHeading)
            }
        }

        var counter = 0
        val sentencesByIndex = mutableMapOf<Int, ParsedSentence>()

        fun buildBlock(raw: String, isHeading: Boolean, isFootnote: Boolean): ParsedKitabBlock {
            val rawLines = raw.split(Regex("\\n")).map { it.trim() }.filter { it.isNotEmpty() }
            val lines = rawLines.map { line ->
                val list = splitLineIntoSentences(line).map { rawSentence ->
                    counter += 1
                    val disp = if (lang == "ar" && !showHarakat) {
                        stripHarakatOutsideQuran(rawSentence)
                    } else {
                        rawSentence
                    }
                    val entry = ParsedSentence(index = counter, rawText = rawSentence, displayText = disp)
                    sentencesByIndex[counter] = entry
                    entry
                }
                ParsedKitabLine(list)
            }
            return ParsedKitabBlock(isHeading = isHeading, isFootnote = isFootnote, lines = lines)
        }

        val bodyBlocks = rawBody.map { (raw, isHead) -> buildBlock(raw, isHead, false) }
        val footnoteBlocks = rawFeet.map { raw -> buildBlock(raw, false, true) }
        return ParsedKitabPage(bodyBlocks, footnoteBlocks, sentencesByIndex)
    }

    data class BuiltBlockAnnotated(
        val annotated: AnnotatedString,
        val sentenceCharOffsets: Map<Int, Int>
    )

    fun buildBlockAnnotated(
        block: ParsedKitabBlock,
        lang: String,
        plannedSentenceIdx: Int?,
        completedSentenceIdx: Int?,
        isSelecting: Boolean,
        quranColor: Color,
        accentColor: Color,
        accentSoftColor: Color,
        goldColor: Color,
        goldSoftColor: Color,
        subtleBgColor: Color,
        mutedTextColor: Color
    ): BuiltBlockAnnotated {
        val offsets = mutableMapOf<Int, Int>()
        val annotated = buildAnnotatedString {
            block.lines.forEachIndexed { lineIdx, line ->
                if (lineIdx > 0) append("\n")
                line.sentences.forEachIndexed { sentIdx, s ->
                    if (sentIdx > 0) append(" ")
                    val startPos = length
                    offsets[s.index] = startPos

                    val isPlanned = plannedSentenceIdx == s.index
                    val isCompleted = completedSentenceIdx == s.index

                    pushStringAnnotation(tag = SENTENCE_ANNOTATION_TAG, annotation = s.index.toString())

                    if (isSelecting) {
                        withStyle(
                            SpanStyle(
                                color = mutedTextColor,
                                background = subtleBgColor,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold
                            )
                        ) {
                            append(" [${s.index}] ")
                        }
                    }

                    if (isPlanned && isCompleted) {
                        withStyle(
                            SpanStyle(
                                color = Color.White,
                                background = accentColor,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold
                            )
                        ) {
                            append(" 🏁📌 Batas & Kajian #${s.index} ")
                        }
                        append(" ")
                    } else if (isPlanned) {
                        withStyle(
                            SpanStyle(
                                color = Color.White,
                                background = accentColor,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold
                            )
                        ) {
                            append(" 📌 Akan Dibahas #${s.index} ")
                        }
                        append(" ")
                    } else if (isCompleted) {
                        withStyle(
                            SpanStyle(
                                color = Color.White,
                                background = goldColor,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold
                            )
                        ) {
                            append(" 🏁 Batas Selesai #${s.index} ")
                        }
                        append(" ")
                    }

                    val highlightBg = when {
                        isPlanned && isCompleted -> accentSoftColor
                        isPlanned -> accentSoftColor
                        isCompleted -> goldSoftColor
                        isSelecting -> subtleBgColor.copy(alpha = 0.45f)
                        else -> Color.Unspecified
                    }

                    val spanStyle = if (highlightBg != Color.Unspecified) {
                        SpanStyle(
                            background = highlightBg,
                            textDecoration = if (isSelecting && !isPlanned && !isCompleted) {
                                TextDecoration.Underline
                            } else {
                                TextDecoration.None
                            }
                        )
                    } else {
                        null
                    }

                    val appendBody = {
                        if (lang == "ar") {
                            var lastIndex = 0
                            for (match in QURAN_REGEX.findAll(s.displayText)) {
                                if (match.range.first > lastIndex) {
                                    append(s.displayText.substring(lastIndex, match.range.first))
                                }
                                withStyle(SpanStyle(color = quranColor, fontWeight = FontWeight.SemiBold)) {
                                    append(match.value)
                                }
                                lastIndex = match.range.last + 1
                            }
                            if (lastIndex < s.displayText.length) {
                                append(s.displayText.substring(lastIndex))
                            }
                        } else {
                            append(s.displayText)
                        }
                    }

                    if (spanStyle != null) {
                        withStyle(spanStyle) { appendBody() }
                    } else {
                        appendBody()
                    }

                    pop()
                }
            }
        }
        return BuiltBlockAnnotated(annotated = annotated, sentenceCharOffsets = offsets)
    }

    fun highlightQuranVerses(text: String, quranColor: Color): AnnotatedString {
        return buildAnnotatedString {
            var lastIndex = 0
            for (match in QURAN_REGEX.findAll(text)) {
                if (match.range.first > lastIndex) {
                    append(text.substring(lastIndex, match.range.first))
                }
                withStyle(SpanStyle(color = quranColor, fontWeight = FontWeight.SemiBold)) {
                    append(match.value)
                }
                lastIndex = match.range.last + 1
            }
            if (lastIndex < text.length) {
                append(text.substring(lastIndex))
            }
        }
    }
}
