package de.schifta.app.ui.admin

import androidx.compose.runtime.key
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.JobSite
import de.schifta.app.core.OverviewMember
import de.schifta.app.core.Task
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.LocalPhotos
import de.schifta.app.ui.components.NameLine
import de.schifta.app.ui.components.NavRow
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.components.Zeichen
import de.schifta.app.ui.home.LocalSites
import de.schifta.app.ui.home.stockPhotos
import de.schifta.app.ui.theme.LiveGreen
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.cardGround
import kotlinx.coroutines.launch

/** Ein Bild aus dem Netz, weich eingeblendet. Solange nichts da ist, steht [empty]. */
@Composable
private fun Picture(address: String?, modifier: Modifier = Modifier, empty: @Composable () -> Unit = {}) {
    val photos = LocalPhotos.current
    val shot = key(address) { produceState(address?.let { photos?.now(it) }, address) { value = address?.let { photos?.load(it) } }.value }
    Crossfade(shot, modifier, label = "bild") { b ->
        if (b == null) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { if (address == null) empty() }
        } else {
            Image(b.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        }
    }
}

/**
 * Objektkarte wie auf dem iPhone (Stefan, 27.12.2026, 00:05: „höher, nicht gequetscht"): links das Bild über die ganze Höhe, daneben Name, Straße
 * und Ort untereinander, unten wer da ist und was heute offen ist. Der kleine Stift ändert das Bild.
 */
@Composable
fun SiteCard(site: JobSite, live: List<OverviewMember>, tasks: List<Task>, myEmail: String, onOpen: () -> Unit, onPhoto: () -> Unit) {
    val c = Schifta.colors
    val photo = LocalSites.current.photo(site.name)
    val change = stringResource(R.string.site_photo)
    val green = LiveGreen
    Row(Modifier.fillMaxWidth().cardGround(RoundedCornerShape(28.dp)).clickable(onClick = onOpen).height(IntrinsicSize.Min).padding(10.dp)) {
        Box(Modifier.width(116.dp).heightIn(min = 156.dp).fillMaxHeight().clip(RoundedCornerShape(22.dp)).background(c.fill)) {
            Picture(photo, Modifier.matchParentSize()) { Zeichen(R.drawable.i3d_objekte, size = 74.dp) }
            Box(
                Modifier.align(Alignment.BottomEnd).size(48.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onPhoto).semantics { contentDescription = change },
                contentAlignment = Alignment.Center,
            ) {
                Box(Modifier.size(30.dp).clip(CircleShape).background(Color.Black.copy(alpha = 0.42f)), contentAlignment = Alignment.Center) {
                    Icon(Icons.Filled.Edit, contentDescription = null, tint = Color.White, modifier = Modifier.size(15.dp))
                }
            }
        }
        Spacer(Modifier.width(16.dp))
        Column(Modifier.weight(1f).fillMaxHeight().padding(vertical = 7.dp)) {
            NameLine(site.name, MaterialTheme.typography.titleLarge, c.ink)
            Text(
                site.address?.takeIf { it.isNotBlank() }?.replaceFirst(", ", "\n") ?: stringResource(R.string.address_missing),
                style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 3.dp),
            )
            Spacer(Modifier.heightIn(min = 12.dp).weight(1f))
            val first = live.firstOrNull()
            if (first != null) {
                val name = first.name.ifBlank { first.email }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.drawBehind {
                        if (first.active?.status != "paused") {
                            val r = size.minDimension * 0.76f
                            drawCircle(Brush.radialGradient(listOf(green.copy(alpha = 0.6f), green.copy(alpha = 0.4f), green.copy(alpha = 0f)), radius = r), radius = r)
                        }
                    }) { Avatar(name, size = 28.dp, photo = first.avatarUrl, email = first.email) }
                    Spacer(Modifier.width(10.dp))
                    Text(
                        if (live.size > 1) stringResource(R.string.n_here, live.size) else if (first.email.equals(myEmail, ignoreCase = true)) stringResource(R.string.you_here) else stringResource(R.string.is_here, name.trim().substringBefore(' ')),
                        style = MaterialTheme.typography.bodyMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                }
            } else Text(stringResource(R.string.nobody_yet), style = MaterialTheme.typography.bodyMedium, color = c.faint, maxLines = 1)
            val open = tasks.count { it.completedAt == null && !it.isComplete }
            if (open > 0) {
                val part = if (tasks.isEmpty()) 0f else (tasks.size - open) / tasks.size.toFloat()
                Row(Modifier.padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.width(28.dp), contentAlignment = Alignment.Center) { TaskRing(part, 20.dp) }
                    Spacer(Modifier.width(10.dp))
                    Text(if (open == 1) stringResource(R.string.tasks_one) else stringResource(R.string.tasks_n, open), style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1)
                }
            }
        }
    }
}

/** Der Kreis einer Aufgabe ist ihr Fortschritt (wie `TaskCheck` auf dem iPhone): er füllt sich hellblau, fertig ist er voll mit Haken. */
@Composable
fun TaskRing(part: Float, size: Dp = 24.dp, late: Boolean = false) {
    val c = Schifta.colors
    val at by animateFloatAsState(part.coerceIn(0f, 1f), label = "ring")
    Canvas(Modifier.size(size)) {
        val w = 2.dp.toPx()
        if (at >= 0.999f) {
            drawCircle(c.buttonBg)
            val p = Path().apply {
                moveTo(this@Canvas.size.width * 0.29f, this@Canvas.size.height * 0.52f)
                lineTo(this@Canvas.size.width * 0.44f, this@Canvas.size.height * 0.67f)
                lineTo(this@Canvas.size.width * 0.72f, this@Canvas.size.height * 0.36f)
            }
            drawPath(p, Color.White, style = Stroke(this.size.width * 0.095f, cap = StrokeCap.Round, join = StrokeJoin.Round))
            return@Canvas
        }
        drawCircle(if (late) c.danger.copy(alpha = 0.5f) else c.faint.copy(alpha = 0.42f), radius = this.size.minDimension / 2 - w, style = Stroke(w))
        if (at > 0f) drawArc(c.buttonBg, -90f, 360f * at, false, topLeft = Offset(w, w), size = Size(this.size.width - 2 * w, this.size.height - 2 * w), style = Stroke(2.4.dp.toPx(), cap = StrokeCap.Round))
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
                        Intents.askCamera(context) { camera.launch(uri) }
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
                            .background(if (on) c.buttonBg else c.card)
                            .clickable(enabled = !busy, role = Role.Button) { save(image = "stock:$key") }
                            .semantics { contentDescription = "Bild $key" }
                            .padding(if (on) 4.dp else 0.dp),
                    ) { Picture(address, Modifier.fillMaxSize().clip(RoundedCornerShape(if (on) 18.dp else 22.dp))) }
                }
                // Die letzte Reihe hat dieselben Kacheln wie die anderen.
                repeat(3 - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
        VSpace(8.dp)
        RowGroup {
            NavRow(stringResource(R.string.photo_auto), { save(image = "auto") }, showArrow = false)
            if (looks.photo(name) != null) NavRow(stringResource(R.string.photo_none), { save(image = "none") }, showArrow = false)
        }
    }
}
