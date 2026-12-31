package de.schifta.app.ui.components

import androidx.compose.runtime.key
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.rememberUpdatedState
import kotlinx.coroutines.launch
import de.schifta.app.ui.theme.Schifta
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.runtime.setValue
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.material3.MaterialTheme
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.KeyboardActions
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.Image
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Check
import androidx.compose.material3.Icon
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextAlign
import de.schifta.app.ui.theme.LiveDot
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.schifta.app.R
import de.schifta.app.core.ProfileCardData
import de.schifta.app.ui.MainViewModel
import java.time.OffsetDateTime
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * Profilkarte, hell und ruhig wie auf dem iPhone (Stefan, 26.12.2026, 22:41: „viel moderner, Bild kleiner"): rundes Bild, Name, Rolle
 * und Firma, darunter drei einzelne Kästen und die Tasten. Kein Foto über die ganze Fläche, kein dunkler Verlauf.
 */
@Composable
fun ProfileCard(
    vm: MainViewModel,
    email: String?,
    name: String,
    modifier: Modifier = Modifier,
    photo: String? = null,
    actions: @Composable RowScope.(ProfileCardData?) -> Unit = {},
) {
    val card by produceState<ProfileCardData?>(null, email, photo, name) { value = vm.profileCard(email) }
    val shown = card?.name?.takeIf { it.isNotBlank() } ?: name
    val url = card?.avatarUrl ?: photo
    val photos = LocalPhotos.current
    // Das Bild gehört zur Adresse, nicht zur Zeile: rückt jemand anderes nach, darf nie das alte Gesicht stehen bleiben.
    val picture = key(url) { produceState(url?.let { photos?.now(it) }, url) { if (value == null && url != null) value = photos?.load(url) }.value }
    val lead = card?.let { it.role != "worker" } ?: false
    val since = card?.since?.let { raw ->
        runCatching {
            val day = if (raw.length > 10) OffsetDateTime.parse(raw).toLocalDate() else LocalDate.parse(raw)
            day.format(DateTimeFormatter.ofPattern("LLL yyyy", Locale.getDefault()))
        }.getOrNull()
    } ?: "–"

    val c = Schifta.colors
    Column(modifier.fillMaxWidth().widthIn(max = 440.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        val bitmap = picture
        val tone = card?.tone?.toLongOrNull(16)
        // Ohne eigenes Bild die Figur zur Rolle, frei ohne Kreis; nur ein gestalteter Avatar bringt seine Farbe als Grund mit.
        if (bitmap != null && tone != null) Box(Modifier.size(116.dp).clip(CircleShape).background(Color(0xFF000000 or tone)), contentAlignment = Alignment.Center) {
            Image(bitmap.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        } else Avatar(shown, size = 116.dp, photo = url, email = card?.email ?: email, tap = false)
        Row(Modifier.padding(top = 14.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(shown, color = c.ink, fontSize = 26.sp, lineHeight = 31.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
            if (lead) {
                Spacer(Modifier.width(7.dp))
                Box(Modifier.size(20.dp).clip(CircleShape).background(c.buttonBg), contentAlignment = Alignment.Center) {
                    Icon(Icons.Filled.Check, contentDescription = stringResource(R.string.role_lead), tint = Color.White, modifier = Modifier.size(13.dp))
                }
            }
        }
        Text(
            card?.let { stringResource(if (lead) R.string.role_lead else R.string.role_worker) + " · " + it.company } ?: " ",
            style = MaterialTheme.typography.bodyLarge, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 2.dp),
        )
        if (card?.working == true) {
            Row(Modifier.padding(top = 10.dp).clip(CircleShape).background(c.ink.copy(alpha = 0.06f)).height(32.dp).padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                LiveDot(size = 8.dp)
                Spacer(Modifier.width(8.dp))
                Text(stringResource(R.string.pk_working), color = c.ink, fontSize = 14.sp, lineHeight = 18.sp, fontWeight = FontWeight.SemiBold)
            }
        }
        card?.about?.takeIf { it.isNotBlank() }?.let {
            Text(it, style = MaterialTheme.typography.bodyLarge, color = c.ink, textAlign = TextAlign.Center, maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 12.dp, start = 8.dp, end = 8.dp))
        }
        Row(Modifier.fillMaxWidth().padding(top = 20.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Stat(card?.let { "${it.monthMinutes / 60} h" } ?: "–", stringResource(R.string.pk_month))
            val stars = card?.stars
            if (stars != null) Stat("★ " + String.format(Locale.getDefault(), "%.1f", stars), stringResource(R.string.pk_rating))
            else Stat(card?.shifts?.toString() ?: "–", stringResource(R.string.pk_shifts))
            Stat(since, stringResource(R.string.pk_since))
        }
        Row(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) { actions(card) }
    }
}

@Composable
private fun RowScope.Stat(value: String, label: String) {
    val c = Schifta.colors
    Column(
        Modifier.weight(1f).clip(RoundedCornerShape(20.dp)).background(c.fill).padding(horizontal = 6.dp, vertical = 14.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(value, color = c.ink, fontSize = 18.sp, lineHeight = 23.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(label, color = c.soft, fontSize = 14.sp, lineHeight = 18.sp, fontWeight = FontWeight.Medium, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

/** Taste auf der Profilkarte: mit Wort die Haupttaste in Blau, mit Zeichen eine ruhige runde. */
@Composable
fun RowScope.ProfileCardKey(title: String, icon: ImageVector? = null, onClick: () -> Unit) {
    val c = Schifta.colors
    Box(
        (if (icon == null) Modifier.weight(1f).heightIn(min = 48.dp) else Modifier.size(48.dp))
            .clip(CircleShape)
            .background(if (icon == null) c.buttonBg else c.fill)
            .clickable(role = Role.Button, onClickLabel = title, onClick = onClick)
            .padding(horizontal = if (icon == null) 16.dp else 0.dp),
        contentAlignment = Alignment.Center,
    ) {
        if (icon == null) Text(title, color = Color.White, fontSize = 16.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
        else Icon(icon, contentDescription = title, tint = c.ink, modifier = Modifier.size(20.dp))
    }
}

/** Profil einer Kollegin oder eines Kollegen als Blatt: die Karte, darauf Nachricht und Anruf. */
@Composable
fun PersonSheet(vm: MainViewModel, email: String, name: String, photo: String?, onChat: () -> Unit, onDismiss: () -> Unit) {
    val context = LocalContext.current
    SchiftaSheet(onDismiss = onDismiss) {
        ProfileCard(vm, email, name, photo = photo) { card ->
            ProfileCardKey(stringResource(R.string.pk_message)) { onDismiss(); onChat() }
            card?.phone?.takeIf { it.isNotBlank() }?.let { phone ->
                ProfileCardKey(stringResource(R.string.pk_call), Icons.Filled.Call) {
                    runCatching { context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + phone.filter { it.isDigit() || it == '+' }))) }
                }
            }
        }
        VSpace(20.dp)
    }
}

/**
 * Meine Karte bearbeiten (wie im Profil auf dem iPhone): Name und ein Satz über sich. Gespeichert wird beim
 * Verlassen des Feldes oder mit „Fertig"; die Karte darüber zeigt sofort, wie andere einen sehen.
 */
@Composable
fun ProfileEdit(vm: MainViewModel, name: String, about: String, quiet: Boolean = false, onFace: () -> Unit) {
    val c = Schifta.colors
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current
    var nameNow by rememberSaveable(name) { mutableStateOf(name) }
    var aboutNow by rememberSaveable(about) { mutableStateOf(about) }
    var failed by remember { mutableStateOf(false) }
    fun save(field: String, now: String, before: String) {
        val value = now.trim()
        if (value == before.trim() || (field == "name" && value.isEmpty())) return
        scope.launch { failed = !vm.saveProfile(field, value) }
    }
    // Blatt gleich mit dem X geschlossen: der Cursor stand noch im Feld, gespeichert wird trotzdem.
    val last by rememberUpdatedState(Triple(nameNow.trim(), aboutNow.trim(), name.trim() to about.trim()))
    DisposableEffect(Unit) {
        onDispose {
            val (n, a, old) = last
            if (n.isNotEmpty() && n != old.first) vm.keepProfile("name", n)
            if (a != old.second) vm.keepProfile("about", a)
        }
    }
    if (quiet) QuietButton(stringResource(R.string.av_change), onFace, Modifier.fillMaxWidth()) else PrimaryButton(stringResource(R.string.av_change), onFace)
    VSpace(12.dp)
    SoftCard {
        SchiftaField(
            nameNow, { nameNow = it.take(80) }, stringResource(R.string.pk_name),
            modifier = Modifier.onFocusChanged { if (!it.isFocused) save("name", nameNow, name) },
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { focus.clearFocus() }),
        )
        VSpace(10.dp)
        SchiftaField(
            aboutNow, { aboutNow = it.take(140).replace("\n", "") }, stringResource(R.string.pk_about), singleLine = false,
            modifier = Modifier.onFocusChanged { if (!it.isFocused) save("about", aboutNow, about) },
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { focus.clearFocus() }),
        )
        VSpace(10.dp)
        Text(
            stringResource(if (failed) R.string.error_network else R.string.pk_preview),
            style = MaterialTheme.typography.bodyMedium, color = if (failed) c.danger else c.soft,
        )
    }
}
