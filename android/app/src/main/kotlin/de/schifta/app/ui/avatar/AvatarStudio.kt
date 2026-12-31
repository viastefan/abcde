package de.schifta.app.ui.avatar

import android.graphics.Bitmap
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.LocalPhotos
import de.schifta.app.ui.components.NavRow
import de.schifta.app.ui.components.Pill
import androidx.compose.ui.res.painterResource
import de.schifta.app.ui.components.Figures
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.theme.Schifta
import kotlinx.coroutines.launch

typealias Make = Map<String, String>

private fun address(m: Make, extra: String, without: String? = null): String =
    "/api/avatar?" + (m.filter { (k, v) -> k != without && AvatarLists.start[k] != v }.toSortedMap().map { (k, v) -> "$k=$v" } + extra).joinToString("&")

private fun tone(hex: String?): Color = Color(0xFF000000 or (hex ?: "e1e9fe").toLong(16))

private val LONG = setOf("bob", "bobPart", "fringe", "long", "wavy", "halfUp", "ponytail", "braid", "twinBraids", "lowBun", "topKnot", "spaceBuns", "curly", "curlyBob", "puffs", "boxBraids", "capLong", "beanieLong", "bucketHatBob", "sunHat", "headscarf")
private val HATS = setOf("headband", "headscarf", "headwrap", "turban", "cap", "capLong", "beanie", "beanieLong", "beret", "bucketHat", "bucketHatBob", "sunHat")

/** Zufällig, aber stimmig: Extras bleiben selten, das Gesicht freundlich. Gleich wie auf dem iPhone. */
fun randomMake(): Make {
    val m = (AvatarLists.parts + AvatarLists.colors).mapValues { it.value.random() }.toMutableMap()
    fun some(k: String, n: Int, from: Map<String, List<String>> = AvatarLists.parts) = from.getValue(k).take(n).random()
    m["hairColor"] = some("hairColor", 12, AvatarLists.colors)
    m["background"] = some("background", 8, AvatarLists.colors)
    m["mouth"] = some("mouth", 8)
    m["eyes"] = some("eyes", 6)
    m["brows"] = listOf("soft", "lifted", "raised", "none").random()
    if (m["hair"] in LONG || (0..2).random() > 0) m["beard"] = "none"
    m["glasses"] = if ((0..2).random() == 0) listOf("panto", "square", "browline", "catEye").random() else "none"
    m["details"] = if ((0..3).random() == 0) listOf("freckles", "dimples", "blush").random() else "none"
    m["earrings"] = if ((0..3).random() == 0) "stud" else "none"
    m["hearing"] = "none"
    return m
}

/** Beim Ändern bleibt das alte Bild stehen, bis das neue da ist. */
@Composable
private fun AvatarFace(make: Make, modifier: Modifier = Modifier, size: Int = 512) {
    val photos = LocalPhotos.current
    val url = address(make, "size=$size")
    var shown by remember { mutableStateOf<Bitmap?>(null) }
    LaunchedEffect(url) { photos?.load(url)?.let { shown = it } }
    Box(modifier.background(tone(make["background"]))) {
        shown?.let { Image(it.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()) }
    }
}

/** Das eigene Bild: Foto, eigener Avatar, Avatar aus dem Foto oder nur die Anfangsbuchstaben (Stefan, 26.12.2026, 13:52). */
@Composable
fun FaceSheet(vm: MainViewModel, name: String, photo: String?, lead: Boolean = false, email: String? = null, onDismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var studio by remember { mutableStateOf<Make?>(null) }
    var ideas by remember { mutableStateOf(List(6) { randomMake() }) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? ->
        if (uri != null) scope.launch {
            busy = true
            vm.setAvatarPhoto(uri)
            busy = false
        }
    }
    val twin = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? ->
        if (uri != null) scope.launch {
            busy = true
            val found = vm.readPhoto(uri)?.let { AvatarFromPhoto.read(it) }
            busy = false
            if (found != null) studio = found else vm.say(UiText.Res(R.string.av_no_face))
        }
    }
    val images = PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
    SchiftaSheet(onDismiss = onDismiss, title = stringResource(R.string.av_yours)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(contentAlignment = Alignment.Center) {
                Avatar(name, size = 96.dp, photo = photo, email = email, tap = false)
                if (busy) CircularProgressIndicator(color = Schifta.colors.accent, strokeWidth = 3.dp, modifier = Modifier.size(34.dp))
            }
            Spacer(Modifier.width(16.dp))
            Text(stringResource(R.string.av_private), style = MaterialTheme.typography.bodyMedium, color = Schifta.colors.soft, modifier = Modifier.weight(1f))
        }
        VSpace(16.dp)
        RowGroup {
            NavRow(stringResource(R.string.av_twin), { runCatching { twin.launch(images) } })
            NavRow(stringResource(R.string.av_make), {
                scope.launch { studio = vm.avatarMake() ?: randomMake() }
            })
            NavRow(stringResource(R.string.av_photo), { runCatching { pick.launch(images) } })
            if (!photo.isNullOrBlank()) NavRow(stringResource(R.string.photo_none), {
                scope.launch {
                    busy = true
                    vm.clearAvatar()
                    busy = false
                }
            }, showArrow = false)
        }
        // Figuren als Bild (Stefan, 31.12.2026, 02:39), frei ohne Kreis darum. Ein Tipp nimmt die Figur.
        SectionTitle(stringResource(R.string.av_figures), Modifier.padding(top = 20.dp, bottom = 10.dp))
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Figures.choice(lead).chunked(4).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    row.forEach { res ->
                        Box(
                            Modifier.weight(1f).aspectRatio(1f).clip(RoundedCornerShape(22.dp)).background(Schifta.colors.fill)
                                .clickable(role = Role.Button, enabled = !busy) {
                                    scope.launch {
                                        busy = true
                                        val ok = vm.setAvatarFigure(res)
                                        busy = false
                                        if (ok) onDismiss()
                                    }
                                },
                            contentAlignment = Alignment.Center,
                        ) { Image(painterResource(res), null, Modifier.fillMaxSize().padding(8.dp), contentScale = ContentScale.Fit) }
                    }
                    repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 20.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            SectionTitle(stringResource(R.string.av_ideas), Modifier.weight(1f))
            Pill(stringResource(R.string.av_new), false, { ideas = List(6) { randomMake() } })
        }
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            ideas.chunked(3).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    row.forEach { m -> AvatarFace(m, Modifier.weight(1f).aspectRatio(1f).clip(RoundedCornerShape(26.dp)).clickable(role = Role.Button) { studio = m }, size = 256) }
                }
            }
        }
    }
    studio?.let { start ->
        AvatarStudio(start, onDismiss = { studio = null }) { m ->
            if (vm.saveAvatar(m)) {
                studio = null
                onDismiss()
            }
        }
    }
}

private enum class Tab(val label: Int, val rows: List<Triple<String, Int, Boolean>>) {
    HAIR(R.string.av_hair_tab, listOf(Triple("hairColor", R.string.av_haircolor, true), Triple("hair", R.string.av_hair, false), Triple("headwear", R.string.av_headwear, true))),
    FACE(R.string.av_face, listOf(Triple("skin", R.string.av_skin, true), Triple("head", R.string.av_head, false), Triple("nose", R.string.av_nose, false), Triple("details", R.string.av_details, false))),
    EYES(R.string.av_eyes, listOf(Triple("eyes", R.string.av_eyes, false), Triple("brows", R.string.av_brows, false), Triple("glasses", R.string.av_glasses, false), Triple("glassesColor", R.string.av_glassescolor, true))),
    MOUTH(R.string.av_mouth_tab, listOf(Triple("mouth", R.string.av_mouth, false), Triple("beard", R.string.av_beard, false))),
    CLOTHES(R.string.av_clothes, listOf(Triple("clothesColor", R.string.av_color, true), Triple("clothes", R.string.av_clothes, false), Triple("accent", R.string.av_accent, true), Triple("bust", R.string.av_bust, false))),
    EXTRAS(R.string.av_extras, listOf(Triple("background", R.string.av_background, true), Triple("earrings", R.string.av_earrings, false), Triple("hearing", R.string.av_hearing, false))),
}

/** Selbst gestalten: oben das Bild, darunter die Merkmale am eigenen Gesicht. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AvatarStudio(start: Make, onDismiss: () -> Unit, onDone: suspend (Make) -> Unit) {
    val c = Schifta.colors
    val scope = rememberCoroutineScope()
    var make by remember { mutableStateOf(AvatarLists.start + start) }
    var past by remember { mutableStateOf(listOf<Make>()) }
    var tab by remember { mutableStateOf(Tab.HAIR) }
    var busy by remember { mutableStateOf(false) }
    fun set(m: Make) {
        past = past.takeLast(39) + make
        make = m
    }
    SchiftaSheet(onDismiss = onDismiss, title = stringResource(R.string.av_make), onBack = onDismiss, foot = {
        PrimaryButton(stringResource(R.string.av_use), {
            if (!busy) {
                busy = true
                scope.launch {
                    onDone(make)
                    busy = false
                }
            }
        }, loading = busy)
    }) {
        Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(28.dp)).background(tone(make["background"]))) {
            AvatarFace(make, Modifier.align(Alignment.Center).size(210.dp))
            Row(Modifier.align(Alignment.BottomEnd).padding(12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (past.isNotEmpty()) Chip(stringResource(R.string.av_undo)) {
                    make = past.last()
                    past = past.dropLast(1)
                }
                Chip(stringResource(R.string.av_shuffle)) { set(randomMake()) }
            }
        }
        Row(Modifier.fillMaxWidth().padding(vertical = 14.dp).horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Tab.entries.forEach { t -> Pill(stringResource(t.label), tab == t, { tab = t }) }
        }
        tab.rows.filter { (k) -> if (k == "headwear") make["hair"] in HATS else if (k == "glassesColor") make["glasses"] != "none" else true }.forEach { (part, label, color) ->
            val title = stringResource(label)
            SectionTitle(title, Modifier.padding(top = 8.dp, bottom = 10.dp))
            if (color) FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                AvatarLists.colors.getValue(part).forEach { hex ->
                    val on = make[part] == hex
                    Box(
                        Modifier.size(44.dp).then(if (on) Modifier.border(2.5.dp, c.ink, CircleShape).padding(5.dp) else Modifier).clip(CircleShape).background(tone(hex)).border(1.dp, c.ink.copy(alpha = 0.10f), CircleShape)
                            .clickable(role = Role.RadioButton) { set(make + (part to hex)) }.semantics { contentDescription = title; selected = on },
                    )
                }
            } else Tiles(part, title, make) { set(make + (part to it)) }
            VSpace(10.dp)
        }
    }
}

@Composable
private fun Chip(text: String, onClick: () -> Unit) {
    Box(Modifier.clip(CircleShape).background(Color.White).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 16.dp, vertical = 11.dp)) {
        Text(text, style = MaterialTheme.typography.titleSmall, color = Color(0xFF141414), maxLines = 1)
    }
}

/** Alle Möglichkeiten eines Merkmals: der Server schickt sie als ein Bild, vier nebeneinander, hier wird es zerschnitten. */
@Composable
private fun Tiles(part: String, title: String, make: Make, onPick: (String) -> Unit) {
    val c = Schifta.colors
    val photos = LocalPhotos.current
    val list = AvatarLists.parts.getValue(part)
    val url = address(make, "sheet=$part", part)
    var tiles by remember(part) { mutableStateOf<List<Bitmap>>(emptyList()) }
    LaunchedEffect(url) {
        val sheet = photos?.load(url, 4000) ?: return@LaunchedEffect
        val cell = sheet.width / 4
        tiles = list.indices.map { i -> Bitmap.createBitmap(sheet, i % 4 * cell, i / 4 * cell, cell, cell) }
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        list.chunked(4).forEachIndexed { y, row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEachIndexed { x, v ->
                    val on = make[part] == v
                    val shape = RoundedCornerShape(18.dp)
                    Box(
                        Modifier.weight(1f).aspectRatio(1f).then(if (on) Modifier.border(3.dp, c.accent, shape).padding(4.dp) else Modifier).clip(if (on) RoundedCornerShape(14.dp) else shape).background(tone(make["background"]))
                            .clickable(role = Role.RadioButton) { onPick(v) }.semantics { contentDescription = "$title ${y * 4 + x + 1}"; selected = on },
                    ) {
                        tiles.getOrNull(y * 4 + x)?.let { Image(it.asImageBitmap(), contentDescription = null, modifier = Modifier.fillMaxSize()) }
                    }
                }
                repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}
