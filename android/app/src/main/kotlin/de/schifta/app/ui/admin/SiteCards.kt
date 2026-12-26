package de.schifta.app.ui.admin

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.Crossfade
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.core.JobSite
import de.schifta.app.core.OverviewMember
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.Zeichen
import de.schifta.app.ui.components.LocalPhotos
import de.schifta.app.ui.components.NavRow
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.StatusDot
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.home.LocalSites
import de.schifta.app.ui.home.SiteMark
import de.schifta.app.ui.home.stockPhotos
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.cardGround
import kotlinx.coroutines.launch

/** Ein Bild aus dem Netz, weich eingeblendet. Solange nichts da ist, steht [empty]. */
@Composable
private fun Picture(address: String?, modifier: Modifier = Modifier, empty: @Composable () -> Unit = {}) {
    val photos = LocalPhotos.current
    val shot by produceState(address?.let { photos?.now(it) }, address) { value = address?.let { photos?.load(it) } }
    Crossfade(shot, modifier, label = "bild") { b ->
        if (b == null) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { if (address == null) empty() }
        } else {
            Image(b.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        }
    }
}

/** Objekt mit großem Bild: wer gerade da ist, Name, Adresse. Der Stift ändert das Bild. */
@Composable
fun SiteCard(site: JobSite, live: List<OverviewMember>, onOpen: () -> Unit, onPhoto: () -> Unit) {
    val c = Schifta.colors
    val photo = LocalSites.current.photo(site.name)
    val change = stringResource(R.string.site_photo)
    Column(Modifier.fillMaxWidth().cardGround(RoundedCornerShape(26.dp)).clickable(onClick = onOpen)) {
        Box(Modifier.fillMaxWidth().aspectRatio(1.9f).background(c.fill)) {
            Picture(photo, Modifier.fillMaxSize()) { Zeichen(R.drawable.i3d_objekte, size = 120.dp) }
            if (live.isNotEmpty()) {
                Row(
                    Modifier.padding(14.dp).clip(CircleShape).background(Color.White).padding(horizontal = 13.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    de.schifta.app.ui.theme.LiveDot(size = 9.dp)
                    Spacer(Modifier.width(7.dp))
                    Text(stringResource(R.string.live_count, live.size), style = MaterialTheme.typography.labelMedium, color = Color(0xFF0A132A))
                }
            }
            Box(
                Modifier
                    .align(Alignment.BottomEnd)
                    .padding(12.dp)
                    .size(48.dp)
                    .clip(CircleShape)
                    .background(Color.Black.copy(alpha = 0.45f))
                    .clickable(role = Role.Button, onClick = onPhoto)
                    .semantics { contentDescription = change },
                contentAlignment = Alignment.Center,
            ) { Icon(Icons.Filled.Edit, contentDescription = null, tint = Color.White, modifier = Modifier.size(21.dp)) }
        }
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            SiteMark(site.name, size = 46.dp)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(site.name, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                site.address?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 2, overflow = TextOverflow.Ellipsis) }
            }
        }
        live.take(3).forEach { m ->
            Row(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                Avatar(m.name.ifBlank { m.email }, size = 38.dp, photo = m.avatarUrl)
                Spacer(Modifier.width(12.dp))
                Text(m.name.ifBlank { m.email }, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                Text(
                    if (m.active?.status == "paused") stringResource(R.string.pause) else stringResource(R.string.since_time, Fmt.time(m.active?.startAt)),
                    style = MaterialTheme.typography.bodyMedium,
                    color = c.soft,
                )
            }
        }
    }
}

/** Bild anlegen: Kamera, Galerie, Vorschläge, Bild vom Ort oder keins. Braucht keine Rechte. */
@Composable
fun SitePhotoSheet(vm: MainViewModel, name: String, onDismiss: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val looks = LocalSites.current
    var busy by remember { mutableStateOf(false) }
    var target by rememberSaveable { mutableStateOf<String?>(null) }

    fun save(uri: Uri? = null, image: String? = null) {
        if (busy) return
        busy = true
        scope.launch {
            val ok = vm.setSitePhoto(name, uri, image)
            busy = false
            // Vorschläge darf man in Ruhe durchprobieren, ein eigenes Foto ist die Entscheidung.
            if (ok && uri != null) onDismiss()
        }
    }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok -> if (ok) target?.let { save(Uri.parse(it)) } }
    val gallery = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { it?.let { uri -> save(uri) } }

    SchiftaSheet(onDismiss = { if (!busy) onDismiss() }, title = stringResource(R.string.site_photo)) {
        Box(Modifier.fillMaxWidth().aspectRatio(1.75f).cardGround(RoundedCornerShape(28.dp))) {
            Picture(looks.photo(name), Modifier.fillMaxSize()) { Zeichen(R.drawable.i3d_objekte, size = 130.dp) }
            if (busy) {
                Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.35f)), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(Modifier.size(36.dp), color = Color.White, strokeWidth = 3.dp)
                }
            }
        }
        VSpace(14.dp)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            QuietButton(
                stringResource(R.string.photo_take),
                {
                    runCatching {
                        val uri = Intents.uriFor(context, vm.cameraFile())
                        target = uri.toString()
                        camera.launch(uri)
                    }.onFailure { vm.say(UiText.Res(R.string.error_generic)) }
                },
                Modifier.weight(1f).heightIn(min = 48.dp),
                enabled = !busy,
            )
            QuietButton(
                stringResource(R.string.photo_pick),
                { runCatching { gallery.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }.onFailure { vm.say(UiText.Res(R.string.error_generic)) } },
                Modifier.weight(1f).heightIn(min = 48.dp),
                enabled = !busy,
            )
        }
        // Ohne Beispielbilder (vorerst aus) steht auch keine Überschrift dafür da.
        val ideas = stockPhotos(looks.kind(name)).take(6)
        if (ideas.isNotEmpty()) Text(stringResource(R.string.photo_ideas), style = MaterialTheme.typography.titleLarge, color = c.ink, modifier = Modifier.padding(top = 24.dp, bottom = 12.dp))
        ideas.chunked(3).forEach { row ->
            Row(Modifier.padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                row.forEach { key ->
                    val address = "/photos/$key.jpg"
                    val on = looks.photo(name) == address
                    Box(
                        Modifier
                            .weight(1f)
                            .aspectRatio(1f)
                            .clip(RoundedCornerShape(22.dp))
                            .background(if (on) c.ink else c.card)
                            .clickable(enabled = !busy, role = Role.Button) { save(image = "stock:$key") }
                            .semantics { contentDescription = "Bild $key" }
                            .padding(if (on) 4.dp else 0.dp),
                    ) { Picture(address, Modifier.fillMaxSize().clip(RoundedCornerShape(if (on) 18.dp else 22.dp))) }
                }
            }
        }
        VSpace(8.dp)
        RowGroup {
            NavRow(stringResource(R.string.photo_auto), { save(image = "auto") }, showArrow = false)
            if (looks.photo(name) != null) NavRow(stringResource(R.string.photo_none), { save(image = "none") }, showArrow = false)
        }
    }
}
