package id.imamsyatiby.mudzakaroh.util

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle

object ArabicFormatter {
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

    fun toArabicDigits(num: Int): String {
        val s = num.toString()
        val sb = StringBuilder(s.length)
        for (ch in s) {
            if (ch in '0'..'9') sb.append(ARABIC_DIGITS[ch - '0'])
            else sb.append(ch)
        }
        return sb.toString()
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

    data class ArabicParagraph(
        val text: String,
        val isHeading: Boolean,
        val isFootnote: Boolean
    )

    data class ParsedArabicPage(
        val bodyParagraphs: List<ArabicParagraph>,
        val footnotes: List<String>
    )

    fun parseArabicPage(rawText: String, showHarakat: Boolean): ParsedArabicPage {
        val parts = rawText.split(Regex("\\n\\n+")).map { it.trim() }.filter { it.isNotEmpty() }
        val body = mutableListOf<ArabicParagraph>()
        val footnotes = mutableListOf<String>()

        parts.forEachIndexed { idx, raw ->
            val isFoot = FOOTNOTE_REGEX.containsMatchIn(raw)
            val processed = if (showHarakat) raw else stripHarakatOutsideQuran(raw)
            if (isFoot) {
                footnotes.add(processed)
            } else {
                val isShortHeading = raw.length <= 64 &&
                    !raw.endsWith(".") && !raw.endsWith("؟") && !raw.endsWith("!") &&
                    (raw.endsWith(":") || idx == 0 || HEADING_PREFIX_REGEX.containsMatchIn(raw))
                body.add(ArabicParagraph(processed, isHeading = isShortHeading, isFootnote = false))
            }
        }
        return ParsedArabicPage(body, footnotes)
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

    data class IndonesianParagraph(
        val text: String,
        val isHeading: Boolean
    )

    fun parseIndonesianPage(rawText: String): List<IndonesianParagraph> {
        val parts = rawText.split(Regex("\\n\\n+")).map { it.trim() }.filter { it.isNotEmpty() }
        return parts.mapIndexed { idx, raw ->
            val isHeading = raw.length <= 76 &&
                !raw.endsWith(".") && !raw.endsWith("?") && !raw.endsWith("!") &&
                (raw.endsWith(":") || idx == 0)
            IndonesianParagraph(raw, isHeading)
        }
    }
}
