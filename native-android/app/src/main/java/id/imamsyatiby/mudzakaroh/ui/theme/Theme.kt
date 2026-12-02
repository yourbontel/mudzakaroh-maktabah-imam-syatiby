package id.imamsyatiby.mudzakaroh.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import id.imamsyatiby.mudzakaroh.R
import id.imamsyatiby.mudzakaroh.model.AppTheme
import id.imamsyatiby.mudzakaroh.model.ArabicFontChoice

data class EditorialPalette(
    val bgApp: Color,
    val bgCard: Color,
    val bgSubtle: Color,
    val border: Color,
    val textMain: Color,
    val textMuted: Color,
    val textLight: Color,
    val accent: Color,
    val accentSoft: Color,
    val accentText: Color,
    val gold: Color,
    val goldSoft: Color,
    val quran: Color,
    val heading: Color,
    val successBg: Color,
    val successText: Color,
    val errorBg: Color,
    val errorText: Color,
    val isDark: Boolean
)

val LightPalette = EditorialPalette(
    bgApp = Color(0xFFF6F7F8),
    bgCard = Color(0xFFFFFFFF),
    bgSubtle = Color(0xFFF1F3F5),
    border = Color(0xFFE2E6EA),
    textMain = Color(0xFF18181B),
    textMuted = Color(0xFF52525B),
    textLight = Color(0xFF71717A),
    accent = Color(0xFF0F5132),
    accentSoft = Color(0xFFE8F3ED),
    accentText = Color(0xFF0F5132),
    gold = Color(0xFF9A7020),
    goldSoft = Color(0xFFFBF4E4),
    quran = Color(0xFF0F5132),
    heading = Color(0xFF0F5132),
    successBg = Color(0xFFECFDF5),
    successText = Color(0xFF15803D),
    errorBg = Color(0xFFFEF2F2),
    errorText = Color(0xFFB91C1C),
    isDark = false
)

val CreamPalette = EditorialPalette(
    bgApp = Color(0xFFF5EFE2),
    bgCard = Color(0xFFFCF8EE),
    bgSubtle = Color(0xFFEFE6D4),
    border = Color(0xFFDFD2B8),
    textMain = Color(0xFF2C2218),
    textMuted = Color(0xFF5C4D3C),
    textLight = Color(0xFF82705B),
    accent = Color(0xFF0F5132),
    accentSoft = Color(0xFFE5EFE8),
    accentText = Color(0xFF0F5132),
    gold = Color(0xFF8F6418),
    goldSoft = Color(0xFFF4E7C8),
    quran = Color(0xFF0E4D2F),
    heading = Color(0xFF7C5817),
    successBg = Color(0xFFECFDF5),
    successText = Color(0xFF15803D),
    errorBg = Color(0xFFFEF2F2),
    errorText = Color(0xFFB91C1C),
    isDark = false
)

val DarkPalette = EditorialPalette(
    bgApp = Color(0xFF121417),
    bgCard = Color(0xFF1B1E23),
    bgSubtle = Color(0xFF242830),
    border = Color(0xFF2F343F),
    textMain = Color(0xFFECEAE4),
    textMuted = Color(0xFFB6B3AC),
    textLight = Color(0xFF8A8985),
    accent = Color(0xFF147A4B),
    accentSoft = Color(0xFF163326),
    accentText = Color(0xFF6EE7B7),
    gold = Color(0xFFE2B857),
    goldSoft = Color(0xFF2E2718),
    quran = Color(0xFF6EE7B7),
    heading = Color(0xFFE2B857),
    successBg = Color(0xFF132B20),
    successText = Color(0xFF6EE7B7),
    errorBg = Color(0xFF2F171A),
    errorText = Color(0xFFFCA5A5),
    isDark = true
)

val LocalEditorialPalette = staticCompositionLocalOf { CreamPalette }

object ArabicFonts {
    val Naskh = FontFamily(
        Font(R.font.noto_naskh_regular, FontWeight.Normal),
        Font(R.font.noto_naskh_regular, FontWeight.SemiBold),
        Font(R.font.noto_naskh_regular, FontWeight.Bold)
    )
    val Plex = FontFamily(
        Font(R.font.ibm_plex_arabic_regular, FontWeight.Normal),
        Font(R.font.ibm_plex_arabic_bold, FontWeight.SemiBold),
        Font(R.font.ibm_plex_arabic_bold, FontWeight.Bold)
    )
    val Tajawal = FontFamily(
        Font(R.font.tajawal_regular, FontWeight.Normal),
        Font(R.font.tajawal_bold, FontWeight.SemiBold),
        Font(R.font.tajawal_bold, FontWeight.Bold)
    )

    fun resolve(choice: ArabicFontChoice): FontFamily = when (choice) {
        ArabicFontChoice.NASKH -> Naskh
        ArabicFontChoice.PLEX -> Plex
        ArabicFontChoice.TAJAWAL -> Tajawal
    }
}

@Composable
fun MudzakarohTheme(
    appTheme: AppTheme,
    content: @Composable () -> Unit
) {
    val palette = when (appTheme) {
        AppTheme.LIGHT -> LightPalette
        AppTheme.CREAM -> CreamPalette
        AppTheme.DARK -> DarkPalette
    }

    val colorScheme = if (palette.isDark) {
        darkColorScheme(
            primary = palette.accent,
            onPrimary = Color.White,
            background = palette.bgApp,
            onBackground = palette.textMain,
            surface = palette.bgCard,
            onSurface = palette.textMain,
            surfaceVariant = palette.bgSubtle,
            outline = palette.border
        )
    } else {
        lightColorScheme(
            primary = palette.accent,
            onPrimary = Color.White,
            background = palette.bgApp,
            onBackground = palette.textMain,
            surface = palette.bgCard,
            onSurface = palette.textMain,
            surfaceVariant = palette.bgSubtle,
            outline = palette.border
        )
    }

    CompositionLocalProvider(LocalEditorialPalette provides palette) {
        MaterialTheme(
            colorScheme = colorScheme,
            content = content
        )
    }
}
