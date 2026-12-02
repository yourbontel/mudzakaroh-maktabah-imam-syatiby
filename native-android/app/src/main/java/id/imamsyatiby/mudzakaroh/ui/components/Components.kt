package id.imamsyatiby.mudzakaroh.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.text.KeyboardOptions
import id.imamsyatiby.mudzakaroh.model.AppTheme
import id.imamsyatiby.mudzakaroh.ui.theme.LocalEditorialPalette

@Composable
fun ThemeSwitcherPill(
    current: AppTheme,
    onSelect: (AppTheme) -> Unit,
    modifier: Modifier = Modifier
) {
    val p = LocalEditorialPalette.current
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(999.dp))
            .background(p.bgCard)
            .border(1.dp, p.border, RoundedCornerShape(999.dp))
            .padding(2.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        AppTheme.entries.forEach { theme ->
            val selected = theme == current
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .background(if (selected) p.accent else Color.Transparent)
                    .clickable { onSelect(theme) }
                    .padding(horizontal = 9.dp, vertical = 4.dp)
            ) {
                Text(
                    text = theme.label,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (selected) Color.White else p.textMuted
                )
            }
        }
    }
}

@Composable
fun AdminBanner(onLogoutAdmin: () -> Unit) {
    val p = LocalEditorialPalette.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(p.goldSoft)
            .border(1.dp, p.gold.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Icon(Icons.Rounded.VerifiedUser, contentDescription = null, tint = p.gold, modifier = Modifier.size(16.dp))
            Text("Super Admin • Pelajar", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = p.textMain)
        }
        Surface(
            shape = RoundedCornerShape(999.dp),
            color = p.bgCard,
            border = BorderStroke(1.dp, p.border),
            modifier = Modifier.clickable { onLogoutAdmin() }
        ) {
            Text(
                text = "Mode Santri",
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                color = p.textMain,
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
            )
        }
    }
}

@Composable
fun EditorialCard(
    modifier: Modifier = Modifier,
    borderColor: Color? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    val p = LocalEditorialPalette.current
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        color = p.bgCard,
        border = BorderStroke(1.dp, borderColor ?: p.border)
    ) {
        Column(modifier = Modifier.padding(14.dp), content = content)
    }
}

@Composable
fun AdminLoginDialog(
    errorText: String,
    loading: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (String) -> Unit
) {
    val p = LocalEditorialPalette.current
    var pin by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = p.bgCard,
        title = {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Outlined.Shield, contentDescription = null, tint = p.gold)
                Text("Masuk Super Admin", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = p.textMain)
            }
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    "Akun Super Admin dapat mengunci atau membuka akses kitab, materi pelajaran, serta soal latihan bagi santri.",
                    fontSize = 12.sp,
                    color = p.textMuted
                )
                OutlinedTextField(
                    value = pin,
                    onValueChange = { pin = it },
                    label = { Text("PIN Super Admin (Demo: 1443)", fontSize = 12.sp) },
                    singleLine = true,
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                    modifier = Modifier.fillMaxWidth()
                )
                if (errorText.isNotBlank()) {
                    Text(errorText, fontSize = 12.sp, color = p.errorText, fontWeight = FontWeight.Medium)
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onSubmit(pin) },
                enabled = !loading,
                colors = ButtonDefaults.buttonColors(containerColor = p.accent)
            ) {
                Text(if (loading) "Memeriksa..." else "Masuk Admin", color = Color.White)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Batal", color = p.textMuted)
            }
        }
    )
}
