package de.schifta.app.ui.settings

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.os.PersistableBundle
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.common.BitMatrix
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import de.schifta.app.R
import de.schifta.app.core.ArchiveState
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.theme.Schifta
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val CardForm = RoundedCornerShape(30.dp)

/**
 * Die eigene Karte wie ein echter Ausweis (wie `IdentityCard` auf dem iPhone): vorn Bild, Name, Firma, Tarif und Kontonummer, hinten QR und
 * Code zum Archiv. Ein Tipp auf das QR-Zeichen dreht sie um. Himmelblaues Licht zieht langsam über die Fläche.
 */
@Composable
fun IdentityCard(vm: MainViewModel, name: String, role: String, company: String?, tarif: String?, photo: String?, email: String, turned: Boolean, onTurned: (Boolean) -> Unit, onFace: () -> Unit) {
    val scope = rememberCoroutineScope()
    var archive by remember { mutableStateOf<ArchiveState?>(null) }
    var busy by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { archive = vm.archive() }
    val act: (String) -> Unit = { action ->
        if (!busy) {
            busy = true
            scope.launch {
                val next = vm.archive(action)
                if (next != null) archive = next else vm.say(UiText.Res(R.string.error_generic))
                busy = false
            }
        }
    }
    val angle by animateFloatAsState(if (turned) 180f else 0f, spring(dampingRatio = 0.78f, stiffness = 90f), label = "drehen")
    val far = 14f * LocalDensity.current.density
    Box(Modifier.fillMaxWidth().height(232.dp).graphicsLayer { rotationY = angle; cameraDistance = far }) {
        if (angle <= 90f) Front(name, role, company, tarif, photo, email, archive, onFace) { onTurned(true) }
        else Box(Modifier.fillMaxSize().graphicsLayer { rotationY = 180f }) { Back(archive, busy, tarif == "ultra", act) { onTurned(false) } }
    }
}

/** Himmelblaues Licht auf Weiß mit einem Hauch Sand, das langsam wandert. */
@Composable
private fun Modifier.skyLight(strong: Boolean): Modifier {
    val dark = Schifta.colors.isDark
    val run = rememberInfiniteTransition(label = "himmel")
    val at by run.animateFloat(0f, 1f, infiniteRepeatable(tween(9_000), RepeatMode.Reverse), label = "licht")
    val f = if (strong) 1f else 0.55f
    val base = if (dark) Color(0xFF15181C) else Color.White
    val sky = lerp(base, Color(0xFF1F7AF0), (if (dark) 0.42f else 0.52f) * f)
    val soft = lerp(base, Color(0xFF7DC1FC), (if (dark) 0.30f else 0.34f) * f)
    val sand = lerp(base, Color(0xFFF1DBAE), (if (dark) 0.10f else 0.42f) * f)
    return drawBehind {
        drawRect(base)
        drawRect(Brush.radialGradient(listOf(sand, sand.copy(alpha = 0f)), center = Offset(size.width * (0.36f + 0.14f * at), size.height * 1.02f), radius = size.width * 0.5f))
        drawRect(Brush.radialGradient(listOf(soft, soft.copy(alpha = 0f)), center = Offset(size.width * (0.62f - 0.12f * at), size.height * (0.24f + 0.2f * at)), radius = size.width * 0.52f))
        drawRect(Brush.radialGradient(listOf(sky, sky.copy(alpha = 0f)), center = Offset(size.width * 1.02f, size.height * (0.04f + 0.24f * at)), radius = size.width * 0.66f))
    }
}

@Composable
private fun Front(name: String, role: String, company: String?, tarif: String?, photo: String?, email: String, archive: ArchiveState?, onFace: () -> Unit, onTurn: () -> Unit) {
    val c = Schifta.colors
    val change = stringResource(R.string.av_change)
    val show = stringResource(R.string.archive_qr)
    Column(Modifier.fillMaxSize().clip(CardForm).skyLight(tarif == "ultra").border(1.dp, if (c.isDark) Color.White.copy(alpha = 0.10f) else c.edge, CardForm).padding(20.dp)) {
        Row(Modifier.fillMaxWidth()) {
            // Bilder tragen nie einen weißen Rand (Stefan, 30.12.2026, 14:24).
            Box(Modifier.clip(RoundedCornerShape(28.dp)).clickable(role = Role.Button, onClick = onFace).semantics { contentDescription = change }) { Avatar(name, size = 92.dp, photo = photo, email = email, tap = false) }
            Spacer(Modifier.weight(1f))
            if (tarif != null) TarifTag(tarif)
        }
        Spacer(Modifier.weight(1f))
        Row(verticalAlignment = Alignment.Bottom) {
            Column(Modifier.weight(1f)) {
                Text(name, style = MaterialTheme.typography.headlineSmall.copy(fontSize = 25.sp, lineHeight = 30.sp), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(listOfNotNull(role, company).joinToString(", "), style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 2, overflow = TextOverflow.Ellipsis)
                val number = archive?.number.orEmpty()
                val spoken = stringResource(R.string.account_no, number)
                Text(number.ifEmpty { " " }, fontFamily = FontFamily.Monospace, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold, color = c.ink.copy(alpha = 0.62f), maxLines = 1, modifier = Modifier.padding(top = 6.dp).semantics { contentDescription = spoken })
            }
            Spacer(Modifier.width(12.dp))
            Box(
                Modifier.size(50.dp).clip(RoundedCornerShape(17.dp)).background((if (c.isDark) Color(0xFF3A3F47) else Color.White).copy(alpha = 0.6f)).clickable(role = Role.Button, onClick = onTurn).semantics { contentDescription = show },
                contentAlignment = Alignment.Center,
            ) { QrGlyph(c.ink) }
        }
    }
}

@Composable
private fun Back(archive: ArchiveState?, busy: Boolean, strong: Boolean, act: (String) -> Unit, onTurn: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var asking by remember { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    var copied by remember { mutableStateOf(false) }
    val flip = stringResource(R.string.archive_flip)
    val qr = stringResource(R.string.archive_qr)
    Row(Modifier.fillMaxSize().clip(CardForm).skyLight(strong).border(1.dp, if (c.isDark) Color.White.copy(alpha = 0.10f) else c.edge, CardForm).padding(20.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(140.dp).clip(RoundedCornerShape(24.dp)).background(Color.White).clickable(role = Role.Button, onClickLabel = flip, onClick = onTurn).semantics { contentDescription = qr }, contentAlignment = Alignment.Center) {
            val url = archive?.takeIf { it.on }?.url
            val code = remember(url) { url?.let { qrOf(it) } }
            if (code != null) Canvas(Modifier.size(114.dp)) {
                val step = size.width / code.width
                for (y in 0 until code.height) for (x in 0 until code.width) if (code.get(x, y)) drawRect(Color(0xFF141414), topLeft = Offset(x * step, y * step), size = Size(step + 0.4f, step + 0.4f))
            } else Icon(Icons.Filled.Lock, contentDescription = null, tint = Color(0xFFB6BCC5), modifier = Modifier.size(34.dp))
        }
        Spacer(Modifier.width(18.dp))
        Column(Modifier.weight(1f).fillMaxHeight()) {
            Text(stringResource(R.string.archive_title), style = MaterialTheme.typography.titleLarge, color = c.ink, maxLines = 1)
            val code = archive?.code
            if (archive != null && archive.on && code != null) {
                Text(archive.number, fontFamily = FontFamily.Monospace, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold, color = c.ink, maxLines = 1, modifier = Modifier.padding(top = 5.dp))
                Text(if (code.length > 10) code.take(9) + "\n" + code.drop(10) else code, fontFamily = FontFamily.Monospace, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold, color = c.soft, maxLines = 2)
                Spacer(Modifier.weight(1f))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.clip(CircleShape).background(c.buttonBg).clickable(role = Role.Button) {
                        secretCopy(context, archive.number + "\n" + code)
                        copied = true
                        scope.launch { delay(1_600); copied = false }
                    }.heightIn(min = 40.dp).padding(horizontal = 15.dp), contentAlignment = Alignment.Center) {
                        Text(stringResource(if (copied) R.string.copied_word else R.string.copy), style = MaterialTheme.typography.titleSmall, color = Color.White, maxLines = 1)
                    }
                    val share = stringResource(R.string.share_word)
                    archive.url?.let { u ->
                        Round(share, { Intents.shareText(context, u) }) { Icon(Icons.Filled.Share, contentDescription = null, tint = c.ink, modifier = Modifier.size(18.dp)) }
                    }
                    Box {
                        Round(stringResource(R.string.site_menu), { menu = true }) {
                            Canvas(Modifier.size(20.dp)) { for (i in -1..1) drawCircle(c.ink, 1.9.dp.toPx(), Offset(size.width / 2 + i * 6.dp.toPx(), size.height / 2)) }
                        }
                        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, shape = RoundedCornerShape(20.dp), containerColor = c.card) {
                            DropdownMenuItem(text = { Text(stringResource(R.string.archive_new), style = MaterialTheme.typography.bodyLarge, color = c.ink) }, onClick = { menu = false; asking = true })
                            DropdownMenuItem(text = { Text(stringResource(R.string.archive_off), style = MaterialTheme.typography.bodyLarge, color = c.danger) }, onClick = { menu = false; act("off") })
                        }
                    }
                }
            } else {
                Text(stringResource(R.string.archive_text), style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(top = 4.dp))
                Spacer(Modifier.weight(1f))
                Box(Modifier.clip(CircleShape).background(c.buttonBg).clickable(enabled = archive != null && !busy, role = Role.Button) { act("on") }.heightIn(min = 40.dp).padding(horizontal = 18.dp), contentAlignment = Alignment.Center) {
                    if (busy) CircularProgressIndicator(Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
                    else Text(stringResource(R.string.archive_on), style = MaterialTheme.typography.titleSmall, color = Color.White, maxLines = 1)
                }
            }
        }
    }
    if (asking) AlertDialog(
        onDismissRequest = { asking = false }, containerColor = c.card,
        title = { Text(stringResource(R.string.archive_new) + "?", color = c.ink) }, text = { Text(stringResource(R.string.archive_new_text), color = c.soft) },
        confirmButton = { TextKey(stringResource(R.string.archive_new), { asking = false; act("new") }, color = c.accent) },
        dismissButton = { TextKey(stringResource(R.string.cancel), { asking = false }) },
    )
}

@Composable
private fun Round(label: String, onClick: () -> Unit, icon: @Composable () -> Unit) {
    val c = Schifta.colors
    Box(
        Modifier.size(40.dp).clip(CircleShape).background((if (c.isDark) Color(0xFF3A3F47) else Color.White).copy(alpha = 0.6f)).clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) { icon() }
}

/** Kleines QR-Zeichen aus drei Ecken und ein paar Punkten. */
@Composable
private fun QrGlyph(tone: Color) = Canvas(Modifier.size(24.dp)) {
    val u = size.width / 9
    val dot: (Int, Int, Int) -> Unit = { x, y, s -> drawRect(tone, topLeft = Offset(x * u, y * u), size = Size(s * u, s * u)) }
    listOf(0 to 0, 5 to 0, 0 to 5).forEach { (x, y) ->
        for (i in 0 until 4) { dot(x + i, y, 1); dot(x + i, y + 3, 1); dot(x, y + i, 1); dot(x + 3, y + i, 1) }
    }
    listOf(5 to 5, 7 to 5, 6 to 6, 8 to 6, 5 to 7, 7 to 7, 8 to 8, 6 to 8).forEach { (x, y) -> dot(x, y, 1) }
}

private fun qrOf(text: String): BitMatrix? = runCatching {
    QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0, mapOf(EncodeHintType.MARGIN to 0, EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M))
}.getOrNull()

/** Der Code ist ein Schlüssel: Android soll ihn in der Zwischenablage nicht anzeigen. */
private fun secretCopy(context: Context, text: String) {
    val clip = ClipData.newPlainText("Stundello", text)
    if (Build.VERSION.SDK_INT >= 33) clip.description.extras = PersistableBundle().apply { putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true) }
    context.getSystemService(ClipboardManager::class.java)?.setPrimaryClip(clip)
}
