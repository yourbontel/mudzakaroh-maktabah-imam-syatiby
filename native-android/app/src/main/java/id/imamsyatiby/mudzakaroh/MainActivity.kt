package id.imamsyatiby.mudzakaroh

import android.app.Activity
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.animation.Crossfade
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import id.imamsyatiby.mudzakaroh.model.AppScreen
import id.imamsyatiby.mudzakaroh.model.AudioPlaybackStatus
import id.imamsyatiby.mudzakaroh.model.ReaderMode
import id.imamsyatiby.mudzakaroh.ui.components.AdminBanner
import id.imamsyatiby.mudzakaroh.ui.components.AdminLoginDialog
import id.imamsyatiby.mudzakaroh.ui.components.ThemeSwitcherPill
import id.imamsyatiby.mudzakaroh.ui.screens.*
import id.imamsyatiby.mudzakaroh.ui.theme.ArabicFonts
import id.imamsyatiby.mudzakaroh.ui.theme.LocalEditorialPalette
import id.imamsyatiby.mudzakaroh.ui.theme.MudzakarohTheme
import id.imamsyatiby.mudzakaroh.viewmodel.MainUiState
import id.imamsyatiby.mudzakaroh.viewmodel.MainViewModel

class MainActivity : ComponentActivity() {
    private val vm: MainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val state by vm.uiState.collectAsState()
            MudzakarohTheme(appTheme = state.appTheme) {
                SyncSystemBars(isDark = state.appTheme.name == "DARK")
                MudzakarohAppRoot(state = state, vm = vm)
            }
        }
    }

    override fun onResume() {
        super.onResume()
        vm.refreshAccessConfig(force = true)
    }
}

@Composable
private fun SyncSystemBars(isDark: Boolean) {
    val p = LocalEditorialPalette.current
    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as Activity).window
            @Suppress("DEPRECATION")
            window.statusBarColor = p.bgApp.toArgb()
            @Suppress("DEPRECATION")
            window.navigationBarColor = p.bgCard.toArgb()
            val controller = WindowCompat.getInsetsController(window, view)
            controller.isAppearanceLightStatusBars = !isDark
            controller.isAppearanceLightNavigationBars = !isDark
        }
    }
}

@Composable
fun MudzakarohAppRoot(
    state: MainUiState,
    vm: MainViewModel
) {
    val p = LocalEditorialPalette.current
    val config = LocalConfiguration.current
    val isTablet = config.screenWidthDp >= 600
    val isCompactLandscape = config.screenHeightDp < 480 && config.screenWidthDp > config.screenHeightDp
    val useNavigationRail = isTablet || isCompactLandscape

    BackHandler(enabled = state.currentUser != null && (state.showAdminModal || state.screen != AppScreen.LIBRARY)) {
        vm.handleHardwareBack()
    }

    when {
        state.isInitializing -> {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(p.bgApp),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    CircularProgressIndicator(color = p.accent)
                    Text("Memuat Mudzakaroh Maktabah Imam Syatiby...", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = p.textMain)
                    Text("Mengambil katalog library.json", fontSize = 11.sp, color = p.textLight)
                }
            }
        }
        state.loadError.isNotBlank() && state.catalog == null -> {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(p.bgApp)
                    .padding(24.dp),
                contentAlignment = Alignment.Center
            ) {
                Text("Gagal memuat perpustakaan: ${state.loadError}", color = p.errorText, fontSize = 13.sp)
            }
        }
        state.currentUser == null -> {
            LoginScreen(
                state = state,
                onSelectTheme = { vm.setTheme(it) },
                onLoginStudent = { u, pass -> vm.loginStudent(u, pass) },
                onRegisterStudent = { n, u, c, pass -> vm.registerStudent(n, u, c, pass) },
                onLoginAdmin = { pin -> vm.loginAdmin(pin, fromModal = false) }
            )
        }
        else -> {
            val primarySelected = state.screen != AppScreen.PROGRESS
            val primaryLabel = if (state.screen == AppScreen.LIBRARY) "Perpustakaan" else "Daftar Isi"
            val onPrimaryNavClick: () -> Unit = {
                when (state.screen) {
                    AppScreen.READER, AppScreen.QUIZ -> vm.switchScreen(AppScreen.TOC)
                    AppScreen.PROGRESS -> vm.switchScreen(
                        if (state.booksData.containsKey(state.currentBookId)) AppScreen.TOC else AppScreen.LIBRARY
                    )
                    else -> vm.switchScreen(AppScreen.LIBRARY)
                }
            }

            val maxHeaderWidth = when {
                state.screen == AppScreen.READER && state.readerMode == ReaderMode.BILINGUAL && config.screenWidthDp >= 700 -> 1152.dp
                state.screen == AppScreen.READER || state.screen == AppScreen.QUIZ -> 820.dp
                else -> 1040.dp
            }

            Scaffold(
                containerColor = p.bgApp,
                topBar = {
                    Surface(color = p.bgApp, shadowElevation = 0.dp) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .statusBarsPadding()
                        ) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 16.dp, vertical = if (isCompactLandscape) 6.dp else 10.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Box(modifier = Modifier.widthIn(max = maxHeaderWidth).fillMaxWidth()) {
                                    DynamicTopHeader(
                                        state = state,
                                        vm = vm,
                                        compactLandscape = isCompactLandscape
                                    )
                                }
                            }
                            HorizontalDivider(color = p.border)
                        }
                    }
                },
                bottomBar = {
                    Surface(color = p.bgCard) {
                        Column(modifier = if (useNavigationRail) Modifier.navigationBarsPadding() else Modifier) {
                            MiniAudioPlayerDock(state = state, vm = vm, maxWidth = maxHeaderWidth)
                            if (!useNavigationRail) {
                                HorizontalDivider(color = p.border)
                                NavigationBar(
                                    containerColor = p.bgCard,
                                    tonalElevation = 0.dp
                                ) {
                                    NavigationBarItem(
                                        selected = primarySelected,
                                        onClick = onPrimaryNavClick,
                                        icon = { Icon(Icons.Rounded.MenuBook, contentDescription = primaryLabel) },
                                        label = { Text(primaryLabel, fontSize = 11.sp, fontWeight = FontWeight.Medium) },
                                        colors = NavigationBarItemDefaults.colors(
                                            selectedIconColor = p.accentText,
                                            selectedTextColor = p.accentText,
                                            indicatorColor = p.accentSoft,
                                            unselectedIconColor = p.textLight,
                                            unselectedTextColor = p.textLight
                                        )
                                    )
                                    NavigationBarItem(
                                        selected = state.screen == AppScreen.PROGRESS,
                                        onClick = { vm.switchScreen(AppScreen.PROGRESS) },
                                        icon = { Icon(Icons.Rounded.BarChart, contentDescription = "Progres") },
                                        label = { Text("Progres", fontSize = 11.sp, fontWeight = FontWeight.Medium) },
                                        colors = NavigationBarItemDefaults.colors(
                                            selectedIconColor = p.accentText,
                                            selectedTextColor = p.accentText,
                                            indicatorColor = p.accentSoft,
                                            unselectedIconColor = p.textLight,
                                            unselectedTextColor = p.textLight
                                        )
                                    )
                                }
                            }
                        }
                    }
                }
            ) { innerPadding ->
                Row(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding)
                ) {
                    if (useNavigationRail) {
                        NavigationRail(
                            containerColor = p.bgCard,
                            modifier = Modifier.fillMaxHeight()
                        ) {
                            Spacer(Modifier.weight(1f))
                            NavigationRailItem(
                                selected = primarySelected,
                                onClick = onPrimaryNavClick,
                                icon = { Icon(Icons.Rounded.MenuBook, contentDescription = primaryLabel) },
                                label = { Text(primaryLabel, fontSize = 11.sp, fontWeight = FontWeight.Medium) },
                                colors = NavigationRailItemDefaults.colors(
                                    selectedIconColor = p.accentText,
                                    selectedTextColor = p.accentText,
                                    indicatorColor = p.accentSoft,
                                    unselectedIconColor = p.textLight,
                                    unselectedTextColor = p.textLight
                                )
                            )
                            Spacer(Modifier.height(8.dp))
                            NavigationRailItem(
                                selected = state.screen == AppScreen.PROGRESS,
                                onClick = { vm.switchScreen(AppScreen.PROGRESS) },
                                icon = { Icon(Icons.Rounded.BarChart, contentDescription = "Progres") },
                                label = { Text("Progres", fontSize = 11.sp, fontWeight = FontWeight.Medium) },
                                colors = NavigationRailItemDefaults.colors(
                                    selectedIconColor = p.accentText,
                                    selectedTextColor = p.accentText,
                                    indicatorColor = p.accentSoft,
                                    unselectedIconColor = p.textLight,
                                    unselectedTextColor = p.textLight
                                )
                            )
                            Spacer(Modifier.weight(1f))
                        }
                        VerticalDivider(color = p.border)
                    }

                    Box(modifier = Modifier.weight(1f).fillMaxHeight()) {
                        Crossfade(targetState = state.screen, label = "screen_crossfade") { screen ->
                            when (screen) {
                                AppScreen.LIBRARY -> LibraryScreen(state = state, vm = vm)
                                AppScreen.TOC -> TocScreen(state = state, vm = vm)
                                AppScreen.READER -> ReaderScreen(state = state, vm = vm)
                                AppScreen.QUIZ -> QuizScreen(state = state, vm = vm)
                                AppScreen.PROGRESS -> ProgressScreen(state = state, vm = vm)
                            }
                        }
                    }
                }
            }
        }
    }

    if (state.showAdminModal) {
        AdminLoginDialog(
            errorText = state.adminPinError,
            loading = state.authLoading,
            onDismiss = { vm.closeAdminModal() },
            onSubmit = { pin -> vm.loginAdmin(pin, fromModal = true) }
        )
    }
}

@Composable
private fun MiniAudioPlayerDock(
    state: MainUiState,
    vm: MainViewModel,
    maxWidth: androidx.compose.ui.unit.Dp
) {
    val p = LocalEditorialPalette.current
    val audioState = state.audioPlayerState
    val showMiniPlayer = run {
        val track = audioState.track
        if (track == null || audioState.status == AudioPlaybackStatus.IDLE) {
            false
        } else if (state.screen == AppScreen.READER) {
            val curU = state.booksData[state.currentBookId]?.units?.get(state.currentUnitId)
            val curP = curU?.pages?.getOrNull(state.currentPageIdx) ?: curU?.pages?.firstOrNull()
            if (curU != null && curP != null) {
                val (aIdx, _) = vm.resolveActiveSubtopicInfo(curU, curP.bookPage, state.selectedSubtopicIdx)
                !(aIdx >= 0 && vm.subtopicAudioKey(state.currentBookId, curU.unitId, aIdx) == track.audioKey)
            } else {
                true
            }
        } else {
            true
        }
    }

    if (showMiniPlayer && audioState.track != null) {
        val track = audioState.track
        val isPlaying = audioState.status == AudioPlaybackStatus.PLAYING
        val isLoading = audioState.status == AudioPlaybackStatus.LOADING
        val progress = if (audioState.durationMs > 0L) {
            (audioState.currentPositionMs.toFloat() / audioState.durationMs.toFloat()).coerceIn(0f, 1f)
        } else {
            0f
        }
        HorizontalDivider(color = p.border)
        LinearProgressIndicator(
            progress = { progress },
            modifier = Modifier.fillMaxWidth().height(2.dp),
            color = p.accent,
            trackColor = p.bgApp
        )
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(p.bgCard),
            contentAlignment = Alignment.Center
        ) {
            Row(
                modifier = Modifier
                    .widthIn(max = maxWidth)
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .background(p.accent)
                        .clickable { vm.toggleActiveAudioPlayPause() },
                    contentAlignment = Alignment.Center
                ) {
                    if (isLoading) {
                        CircularProgressIndicator(
                            color = Color.White,
                            strokeWidth = 2.dp,
                            modifier = Modifier.size(18.dp)
                        )
                    } else {
                        Icon(
                            if (isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                            contentDescription = if (isPlaying) "Jeda" else "Putar",
                            tint = Color.White,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                }
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .clickable { vm.jumpToActiveAudioSubtopic() }
                ) {
                    Text(
                        track.subtopicTitleId,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = p.textMain,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    val timeTxt = if (audioState.durationMs > 0L) {
                        "${vm.formatAudioTimeMs(audioState.currentPositionMs)} / ${vm.formatAudioTimeMs(audioState.durationMs)}"
                    } else {
                        vm.formatAudioTimeMs(audioState.currentPositionMs)
                    }
                    Text(
                        "Unit ${track.unitNumber} • hlm. ${track.bookPage} • $timeTxt",
                        fontSize = 11.sp,
                        color = p.textMuted,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = p.bgApp,
                    border = BorderStroke(1.dp, p.border),
                    modifier = Modifier.clickable { vm.cycleAudioSpeed() }
                ) {
                    val spd = audioState.playbackSpeed
                    val spdLabel = if (spd == 1.0f) "1x" else "${spd}x"
                    Text(
                        spdLabel,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = p.textMain,
                        modifier = Modifier.padding(horizontal = 9.dp, vertical = 6.dp)
                    )
                }
                IconButton(
                    onClick = { vm.stopAudio() },
                    modifier = Modifier.size(38.dp)
                ) {
                    Icon(Icons.Rounded.Close, contentDescription = "Tutup", tint = p.textLight, modifier = Modifier.size(18.dp))
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DynamicTopHeader(
    state: MainUiState,
    vm: MainViewModel,
    compactLandscape: Boolean
) {
    val p = LocalEditorialPalette.current
    val isAdmin = state.currentUser?.isAdmin == true

    when (state.screen) {
        AppScreen.LIBRARY -> {
            Column(verticalArrangement = Arrangement.spacedBy(if (compactLandscape) 4.dp else 6.dp)) {
                if (isAdmin && !compactLandscape) {
                    AdminBanner(onLogoutAdmin = { vm.logoutSuperAdmin() })
                }
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        "PERPUSTAKAAN DIGITAL",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        color = p.gold,
                        modifier = Modifier.align(Alignment.CenterVertically)
                    )
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = p.bgCard,
                            border = BorderStroke(1.dp, p.border),
                            modifier = Modifier.clickable { vm.checkForAppUpdate(silent = false) }
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(Icons.Rounded.Refresh, contentDescription = "Cek Update", tint = p.accentText, modifier = Modifier.size(14.dp))
                                Text("Update", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = p.accentText)
                            }
                        }
                        if (state.currentUser?.canAdmin == true && !isAdmin) {
                            Surface(
                                shape = RoundedCornerShape(999.dp),
                                color = p.bgCard,
                                border = BorderStroke(1.dp, p.border),
                                modifier = Modifier.clickable { vm.openAdminModal() }
                            ) {
                                Icon(Icons.Outlined.Shield, contentDescription = "Super Admin", tint = p.textMuted, modifier = Modifier.padding(7.dp).size(16.dp))
                            }
                        }
                        ThemeSwitcherPill(current = state.appTheme, onSelect = { vm.setTheme(it) })
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Image(
                        painter = painterResource(id = R.drawable.app_logo),
                        contentDescription = "Logo",
                        modifier = Modifier
                            .size(28.dp)
                            .clip(RoundedCornerShape(7.dp))
                    )
                    Text(
                        "Mudzakaroh Maktabah Imam Syatiby",
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        color = p.textMain,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false)
                    )
                    Surface(
                        shape = RoundedCornerShape(6.dp),
                        color = p.bgSubtle,
                        border = BorderStroke(1.dp, p.border)
                    ) {
                        Text(
                            "v${state.appVersion}",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = p.textMuted,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }
                }
                if (!compactLandscape) {
                    Text(
                        text = "Ahlan, ${state.currentUser?.name ?: "Pelajar"} • ${state.currentUser?.classCode ?: ""}",
                        fontSize = 11.sp,
                        color = p.textMuted
                    )
                }
            }
        }

        AppScreen.TOC -> {
            val bm = state.catalog?.books?.find { it.bookId == state.currentBookId }
            Column(verticalArrangement = Arrangement.spacedBy(if (compactLandscape) 4.dp else 6.dp)) {
                if (isAdmin && !compactLandscape) {
                    AdminBanner(onLogoutAdmin = { vm.logoutSuperAdmin() })
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .clickable { vm.switchScreen(AppScreen.LIBRARY) }
                            .padding(horizontal = 4.dp, vertical = 4.dp)
                    ) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = null, tint = p.accentText, modifier = Modifier.size(18.dp))
                        Text("Perpustakaan", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = p.accentText)
                    }
                    ThemeSwitcherPill(current = state.appTheme, onSelect = { vm.setTheme(it) })
                }
                if (!compactLandscape) {
                    Text((bm?.category ?: "").uppercase(), fontSize = 10.sp, fontWeight = FontWeight.Bold, color = p.gold)
                }
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                    Text(
                        bm?.titleAr ?: "",
                        fontFamily = ArabicFonts.Naskh,
                        fontSize = if (compactLandscape) 15.sp else 17.sp,
                        fontWeight = FontWeight.Bold,
                        color = p.textMain,
                        maxLines = if (compactLandscape) 1 else 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
                if (!compactLandscape) {
                    Text(bm?.authorId ?: "", fontSize = 11.sp, color = p.textMuted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }

        AppScreen.READER, AppScreen.QUIZ -> {
            val unit = state.booksData[state.currentBookId]?.units?.get(state.currentUnitId) ?: return
            val done = state.completedUnits.contains(vm.uKey(state.currentBookId, unit.unitId))
            val (qTotal, qAns, qCor) = vm.getUnitQuizStats(state.currentBookId, unit.unitId)
            val isReader = state.screen == AppScreen.READER
            val quizLocked = vm.isQuizLocked(state.currentBookId, unit.unitId)

            Column(verticalArrangement = Arrangement.spacedBy(if (compactLandscape) 6.dp else 10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(onClick = { vm.switchScreen(AppScreen.TOC) }, modifier = Modifier.size(40.dp)) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Daftar Isi", tint = p.textMain)
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            "UNIT ${unit.unitNumber} • hlm. ${unit.bookPageStart}–${unit.bookPageEnd}",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = p.gold
                        )
                        Text(unit.titleId, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = p.textMain, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = if (done) p.accent else p.bgCard,
                        border = BorderStroke(1.dp, if (done) p.accent else p.border),
                        modifier = Modifier.clickable { vm.toggleUnitComplete(unit.unitId) }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Icon(
                                if (done) Icons.Rounded.CheckCircle else Icons.Rounded.RadioButtonUnchecked,
                                contentDescription = null,
                                tint = if (done) Color.White else p.textMuted,
                                modifier = Modifier.size(15.dp)
                            )
                            Text(if (done) "Selesai" else "Tandai", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = if (done) Color.White else p.textMuted)
                        }
                    }
                }

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(p.bgCard)
                        .border(1.dp, p.border, RoundedCornerShape(12.dp))
                        .padding(4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(9.dp))
                            .background(if (isReader) p.accent else Color.Transparent)
                            .clickable { vm.switchScreen(AppScreen.READER) }
                            .padding(vertical = if (compactLandscape) 5.dp else 8.dp),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Rounded.MenuBook, contentDescription = null, tint = if (isReader) Color.White else p.textMuted, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Materi (${unit.pages.size} hlm)", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = if (isReader) Color.White else p.textMuted)
                    }

                    Row(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(9.dp))
                            .background(if (!isReader && !quizLocked) p.accent else Color.Transparent)
                            .clickable(enabled = !quizLocked) { vm.openUnitQuiz(unit.unitId) }
                            .padding(vertical = if (compactLandscape) 5.dp else 8.dp),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            if (quizLocked) Icons.Rounded.Lock else Icons.Rounded.AssignmentTurnedIn,
                            contentDescription = null,
                            tint = when {
                                quizLocked -> p.textLight
                                !isReader -> Color.White
                                else -> p.textMuted
                            },
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(
                            when {
                                quizLocked -> "Latihan Terkunci"
                                qAns > 0 -> "Latihan ($qCor/$qTotal)"
                                else -> "Latihan (${unit.exercises.size} Soal)"
                            },
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = when {
                                quizLocked -> p.textLight
                                !isReader -> Color.White
                                else -> p.textMuted
                            }
                        )
                    }
                }
            }
        }

        AppScreen.PROGRESS -> {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text("STATISTIK BELAJAR", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = p.gold)
                    Text("Progres Seluruh Kitab", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = p.textMain)
                }
                ThemeSwitcherPill(current = state.appTheme, onSelect = { vm.setTheme(it) })
            }
        }
    }
}
