package id.imamsyatiby.mudzakaroh.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Login
import androidx.compose.material.icons.rounded.MenuBook
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.School
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.imamsyatiby.mudzakaroh.model.AppTheme
import id.imamsyatiby.mudzakaroh.ui.components.EditorialCard
import id.imamsyatiby.mudzakaroh.ui.components.ThemeSwitcherPill
import id.imamsyatiby.mudzakaroh.ui.theme.ArabicFonts
import id.imamsyatiby.mudzakaroh.ui.theme.LocalEditorialPalette
import id.imamsyatiby.mudzakaroh.viewmodel.MainUiState

@Composable
fun LoginScreen(
    state: MainUiState,
    onSelectTheme: (AppTheme) -> Unit,
    onLoginStudent: (String, String, Boolean) -> Unit,
    onRegisterStudent: (String, String, String, String) -> Unit,
    onLoginAdmin: (String) -> Unit
) {
    val p = LocalEditorialPalette.current
    var isStudentTab by remember { mutableStateOf(true) }
    var isRegisterMode by remember { mutableStateOf(false) }

    var loginUser by remember { mutableStateOf("") }
    var loginPass by remember { mutableStateOf("") }
    var regName by remember { mutableStateOf("") }
    var regUser by remember { mutableStateOf("") }
    var regClass by remember { mutableStateOf("") }
    var regPass by remember { mutableStateOf("") }
    var adminPin by remember { mutableStateOf("") }

    val totalBooks = state.catalog?.books?.size ?: 0
    val totalUnits = state.catalog?.books?.sumOf { it.stats.totalUnits } ?: 0
    val totalEx = state.catalog?.books?.sumOf { it.stats.totalExercises } ?: 0

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(p.bgApp)
            .statusBarsPadding()
            .navigationBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = if (isStudentTab && isRegisterMode) "PENDAFTARAN PELAJAR" else "PORTAL MASUK",
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = p.gold
            )
            ThemeSwitcherPill(current = state.appTheme, onSelect = onSelectTheme)
        }

        Spacer(Modifier.height(16.dp))

        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(56.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(p.accentSoft)
                    .border(1.dp, p.accent.copy(alpha = 0.25f), RoundedCornerShape(16.dp)),
                contentAlignment = Alignment.Center
            ) {
                Icon(Icons.Rounded.MenuBook, contentDescription = null, tint = p.accentText, modifier = Modifier.size(28.dp))
            }

            Text(
                text = "Mudzakaroh Maktabah Imam Syatiby",
                fontSize = 19.sp,
                fontWeight = FontWeight.Bold,
                color = p.textMain,
                textAlign = TextAlign.Center
            )

            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                Text(
                    text = "مذاكرة مكتبة الإمام الشاطبي",
                    fontFamily = ArabicFonts.Naskh,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = p.gold
                )
            }

            Text(
                text = if (isStudentTab && isRegisterMode) {
                    "Buat akun pelajar baru untuk menyimpan progres belajar Anda."
                } else {
                    "Masuk untuk menyimpan progres bacaan & nilai latihan ke cloud."
                },
                fontSize = 12.sp,
                color = p.textMuted,
                textAlign = TextAlign.Center
            )

            EditorialCard {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(p.bgApp)
                        .border(1.dp, p.border, RoundedCornerShape(12.dp))
                        .padding(4.dp)
                ) {
                    listOf(true to "Pelajar", false to "Super Admin").forEach { (tabVal, label) ->
                        val active = isStudentTab == tabVal
                        Row(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(9.dp))
                                .background(if (active) p.accent else Color.Transparent)
                                .clickable { isStudentTab = tabVal }
                                .padding(vertical = 8.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                if (tabVal) Icons.Rounded.School else Icons.Rounded.Shield,
                                contentDescription = null,
                                tint = if (active) Color.White else p.textMuted,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(Modifier.width(6.dp))
                            Text(
                                label,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = if (active) Color.White else p.textMuted
                            )
                        }
                    }
                }

                Spacer(Modifier.height(14.dp))

                if (isStudentTab && !isRegisterMode) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedTextField(
                            value = loginUser,
                            onValueChange = { loginUser = it },
                            label = { Text("Username / Email", fontSize = 12.sp) },
                            placeholder = { Text("Contoh: ahmad") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = loginPass,
                            onValueChange = { loginPass = it },
                            label = { Text("Kata Sandi", fontSize = 12.sp) },
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            modifier = Modifier.fillMaxWidth()
                        )
                        if (state.loginError.isNotBlank()) {
                            Text(state.loginError, fontSize = 12.sp, color = p.errorText)
                        }
                        Button(
                            onClick = { onLoginStudent(loginUser, loginPass, false) },
                            enabled = !state.authLoading,
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = p.accent),
                            modifier = Modifier.fillMaxWidth().height(46.dp)
                        ) {
                            Icon(Icons.Rounded.Login, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(if (state.authLoading) "Menghubungkan..." else "Masuk sebagai Pelajar", color = Color.White, fontWeight = FontWeight.SemiBold)
                        }
                        OutlinedButton(
                            onClick = { isRegisterMode = true },
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, p.gold.copy(alpha = 0.45f)),
                            colors = ButtonDefaults.outlinedButtonColors(containerColor = p.goldSoft),
                            modifier = Modifier.fillMaxWidth().height(44.dp)
                        ) {
                            Icon(Icons.Rounded.PersonAdd, contentDescription = null, tint = p.gold, modifier = Modifier.size(17.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Daftar Akun Pelajar Baru", color = p.textMain, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        }
                        TextButton(
                            onClick = { onLoginStudent("", "", true) },
                            modifier = Modifier.align(Alignment.CenterHorizontally)
                        ) {
                            Text("Coba Cepat dengan Akun Demo (ahmad / 1234)", fontSize = 12.sp, color = p.textMuted)
                        }
                    }
                } else if (isStudentTab) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedTextField(
                            value = regName,
                            onValueChange = { regName = it },
                            label = { Text("Nama Lengkap", fontSize = 12.sp) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = regUser,
                            onValueChange = { regUser = it },
                            label = { Text("Username / Email", fontSize = 12.sp) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = regClass,
                            onValueChange = { regClass = it },
                            label = { Text("Kelas / Halaqah (Opsional)", fontSize = 12.sp) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = regPass,
                            onValueChange = { regPass = it },
                            label = { Text("Buat Kata Sandi (Min. 4 karakter)", fontSize = 12.sp) },
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            modifier = Modifier.fillMaxWidth()
                        )
                        if (state.loginError.isNotBlank()) {
                            Text(state.loginError, fontSize = 12.sp, color = p.errorText)
                        }
                        Button(
                            onClick = { onRegisterStudent(regName, regUser, regClass, regPass) },
                            enabled = !state.authLoading,
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = p.accent),
                            modifier = Modifier.fillMaxWidth().height(46.dp)
                        ) {
                            Text(if (state.authLoading) "Mendaftarkan..." else "Daftar & Masuk", color = Color.White, fontWeight = FontWeight.SemiBold)
                        }
                        OutlinedButton(
                            onClick = { isRegisterMode = false },
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Sudah punya akun? Kembali ke Masuk", fontSize = 12.sp, color = p.textMuted)
                        }
                    }
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedTextField(
                            value = adminPin,
                            onValueChange = { adminPin = it },
                            label = { Text("PIN Super Admin (Demo: 1443)", fontSize = 12.sp) },
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                            modifier = Modifier.fillMaxWidth()
                        )
                        if (state.loginError.isNotBlank()) {
                            Text(state.loginError, fontSize = 12.sp, color = p.errorText)
                        }
                        Button(
                            onClick = { onLoginAdmin(adminPin) },
                            enabled = !state.authLoading,
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = p.accent),
                            modifier = Modifier.fillMaxWidth().height(46.dp)
                        ) {
                            Text(if (state.authLoading) "Memeriksa..." else "Masuk Super Admin", color = Color.White, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }

        Spacer(Modifier.height(16.dp))

        Text(
            text = "Versi v${state.appVersion} • $totalBooks Kitab • $totalUnits Unit • $totalEx Soal",
            fontSize = 11.sp,
            color = p.textLight,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth()
        )
    }
}
