package de.schifta.app.ui.components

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
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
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
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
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
import de.schifta.app.ui.avatar.FaceSheet
import java.time.OffsetDateTime
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

private val Navy = Color(0xFF0A132A)

/**
 * Profilkarte (Stefan, 17.12.2026): so sieht jedes Profil aus, Mitarbeit wie Leitung. Das Foto füllt die Karte,
 * Name, Rolle und drei Kennzahlen des Monats liegen unten auf dem Bild, darunter die Tasten auf Glas. Ohne Foto
 * trägt die Karte den Markenverlauf mit den Anfangsbuchstaben. Gleich wie `ProfilKarte.tsx` und iOS `ProfileCard`.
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
    val picture by produceState(url?.let { photos?.now(it) }, url) { if (value == null && url != null) value = photos?.load(url) }
    val lead = card?.let { it.role != "worker" } ?: false
    val since = card?.since?.let { raw ->
        runCatching {
            val day = if (raw.length > 10) OffsetDateTime.parse(raw).toLocalDate() else LocalDate.parse(raw)
            day.format(DateTimeFormatter.ofPattern("LLL yyyy", Locale.getDefault()))
        }.getOrNull()
    } ?: "–"

    Box(
        modifier
            .fillMaxWidth()
            .widthIn(max = 440.dp)
            .aspectRatio(0.8f)
            .clip(RoundedCornerShape(26.dp))
            .background(Brush.linearGradient(listOf(Color(0xFF0A132A), Color(0xFF2C4A6E), Color(0xFF5D7A98)))),
    ) {
        val bitmap = picture
        val tone = card?.tone?.toLongOrNull(16)
        if (bitmap != null && tone != null) {
            Box(Modifier.fillMaxSize().background(Color(0xFF000000 or tone)))
            Image(bitmap.asImageBitmap(), contentDescription = null, modifier = Modifier.align(Alignment.TopCenter).padding(top = 14.dp).fillMaxHeight(0.5f).aspectRatio(1f, matchHeightConstraintsFirst = true))
        } else if (bitmap != null) {
            Image(bitmap.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Crop, alignment = BiasAlignment(0f, -0.56f), modifier = Modifier.fillMaxSize())
        } else {
            Text(
                shown.trim().split(Regex("\\s+")).take(2).mapNotNull { it.firstOrNull()?.uppercase() }.joinToString(""),
                color = Color.White.copy(alpha = 0.9f), fontSize = 96.sp, fontWeight = FontWeight.ExtraBold,
                modifier = Modifier.align(BiasAlignment(0f, -0.42f)),
            )
        }
        Box(
            Modifier.fillMaxSize().background(
                Brush.verticalGradient(0.3f to Color.Transparent, 0.72f to Navy.copy(alpha = if (bitmap != null) 0.74f else 0.5f), 1f to Navy.copy(alpha = if (bitmap != null) 0.92f else 0.65f)),
            ),
        )
        Column(Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(start = 20.dp, end = 20.dp, bottom = 18.dp)) {
            if (card?.working == true) {
                Row(
                    Modifier.clip(CircleShape).background(Color.White.copy(alpha = 0.2f)).height(28.dp).padding(horizontal = 11.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(Modifier.size(8.dp).clip(CircleShape).background(Color(0xFF7AC3FF)))
                    Spacer(Modifier.width(7.dp))
                    Text(stringResource(R.string.pk_working), color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                }
                Spacer(Modifier.height(10.dp))
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(shown, color = Color.White, fontSize = 27.sp, lineHeight = 31.sp, fontWeight = FontWeight.ExtraBold, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                if (lead) {
                    Spacer(Modifier.width(7.dp))
                    Box(Modifier.size(20.dp).clip(CircleShape).background(Color(0xFF5D7A98)), contentAlignment = Alignment.Center) {
                        Text("✓", color = Color.White, fontSize = 13.sp, lineHeight = 13.sp, fontWeight = FontWeight.Black)
                    }
                }
            }
            Text(
                card?.let { stringResource(if (lead) R.string.role_lead else R.string.role_worker) + " · " + it.company } ?: " ",
                color = Color.White.copy(alpha = 0.82f), fontSize = 16.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(top = 4.dp),
            )
            card?.about?.takeIf { it.isNotBlank() }?.let {
                Text(it, color = Color.White.copy(alpha = 0.9f), fontSize = 15.sp, lineHeight = 20.sp, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 8.dp))
            }
            Row(Modifier.fillMaxWidth().padding(top = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                Stat(card?.let { "${it.monthMinutes / 60} h" } ?: "–", stringResource(R.string.pk_month))
                Box(Modifier.size(width = 1.dp, height = 34.dp).background(Color.White.copy(alpha = 0.22f)))
                val stars = card?.stars
                if (stars != null) Stat("★ " + String.format(Locale.getDefault(), "%.1f", stars), stringResource(R.string.pk_rating))
                else Stat(card?.shifts?.toString() ?: "–", stringResource(R.string.pk_shifts))
                Box(Modifier.size(width = 1.dp, height = 34.dp).background(Color.White.copy(alpha = 0.22f)))
                Stat(since, stringResource(R.string.pk_since))
            }
            Row(Modifier.fillMaxWidth().padding(top = 18.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) { actions(card) }
        }
    }
}

@Composable
private fun RowScope.Stat(value: String, label: String) {
    Column(Modifier.weight(1f).padding(horizontal = 4.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value, color = Color.White, fontSize = 19.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(label, color = Color.White.copy(alpha = 0.72f), fontSize = 14.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** Taste auf der Profilkarte: Glas, weißer Rand, weiße Schrift, mindestens 52 dp hoch. */
@Composable
fun RowScope.ProfileCardKey(title: String, wide: Boolean = true, onClick: () -> Unit) {
    Box(
        (if (wide) Modifier.weight(1f) else Modifier.widthIn(min = 52.dp))
            .heightIn(min = 48.dp)
            .clip(CircleShape)
            .background(Color.White.copy(alpha = 0.18f))
            .border(1.dp, Color.White.copy(alpha = 0.34f), CircleShape)
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(title, color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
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
                ProfileCardKey(stringResource(R.string.pk_call), wide = false) {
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
fun ProfileEdit(vm: MainViewModel, name: String, about: String, photo: String? = null) {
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
    var facing by remember { mutableStateOf(false) }
    if (facing) FaceSheet(vm, name, photo, onDismiss = { facing = false })
    PrimaryButton(stringResource(R.string.av_change), { facing = true })
    VSpace(12.dp)
    SoftCard {
        Text(stringResource(R.string.pk_mine), style = MaterialTheme.typography.titleLarge, color = c.ink)
        VSpace(12.dp)
        SchiftaField(
            nameNow, { nameNow = it.take(80) }, stringResource(R.string.pk_name),
            modifier = Modifier.onFocusChanged { if (!it.isFocused) save("name", nameNow, name) },
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { focus.clearFocus() }),
        )
        VSpace(10.dp)
        SchiftaField(
            aboutNow, { aboutNow = it.take(140).replace("\n", "") }, stringResource(R.string.pk_about),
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
