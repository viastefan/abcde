package de.schifta.app.ui.home

import de.schifta.app.ui.components.NameLine
import androidx.compose.runtime.key
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.foundation.Image
import de.schifta.app.ui.theme.SunkGround
import de.schifta.app.ui.theme.SunkCheck
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.height
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.sp
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.core.JobSite
import de.schifta.app.core.CrewFace
import de.schifta.app.core.ScheduleEntry
import de.schifta.app.core.ServerClock
import de.schifta.app.core.Shift
import de.schifta.app.ui.Intents
import de.schifta.app.ui.components.LocalPhotos
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.theme.LiveGreen
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.cardGround

/** Der Inhalt steht direkt auf der weißen Karte, ohne graue Fläche darin (wie auf dem iPhone, 26.12.2026). */
@Composable
private fun ColorCard(content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().padding(9.dp), content = content)
}

/** Taste auf der Karte: gefüllt in Tinte oder ruhig grau. [tint] bleibt für Aufrufer, färbt aber nichts mehr. */
@Composable
private fun CardKey(text: String, tint: Color, onClick: () -> Unit, modifier: Modifier = Modifier, filled: Boolean = true, enabled: Boolean = true, loading: Boolean = false, leading: @Composable (RowScope.(Color) -> Unit)? = null) {
    // Haupttaste in Tinte, Nebentaste als ruhige graue Fläche; die Objektfarbe färbt keine Tasten mehr.
    val c = Schifta.colors
    val fg = if (filled) c.buttonFg else c.ink
    Row(
        modifier
            .clip(CircleShape)
            .background(if (filled) c.buttonBg else c.ink.copy(alpha = 0.06f))
            .clickable(enabled = enabled && !loading, role = Role.Button, onClick = onClick)
            .heightIn(min = 50.dp)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (loading) {
            CircularProgressIndicator(Modifier.size(24.dp), color = fg, strokeWidth = 2.5.dp)
        } else {
            if (leading != null) {
                leading(fg)
                Spacer(Modifier.width(8.dp))
            }
            Text(text, style = MaterialTheme.typography.titleMedium, color = fg, textAlign = TextAlign.Center, maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** Bild vom Objekt, ein Tipp auf „Route" öffnet die Karten-App. Ohne Bild bleibt nur die Route. */
@Composable
internal fun SitePlace(name: String, site: JobSite?, distanceM: Double? = null, picture: Boolean = true) {
    // Entfernung zum Objekt („Route · 850 m" oder „Am Objekt"): nur auf dem Gerät gerechnet, nie gesendet.
    val there = distanceM != null && distanceM <= (site?.radiusM ?: 150.0) + 50
    val far = distanceM?.let { m ->
        if (m < 1000) "${maxOf(10, (Math.round(m / 10) * 10).toInt())} m"
        else String.format(java.util.Locale.getDefault(), if (m < 10_000) "%.1f km" else "%.0f km", m / 1000)
    }
    val context = LocalContext.current
    val photos = LocalPhotos.current
    val address = LocalSites.current.photo(name)
    // Das Bild gehört zur Adresse, nicht zur Zeile: rückt jemand anderes nach, darf nie das alte Gesicht stehen bleiben.
    val loaded = key(address) { produceState(address?.let { photos?.now(it) }, address) { value = address?.let { photos?.load(it) } }.value }
    val goal = site?.address?.takeIf { it.isNotBlank() } ?: site?.takeIf { it.lat != null && it.lng != null }?.let { "${it.lat},${it.lng}" }
    val shot = loaded.takeIf { picture }
    if (shot != null) {
        Image(
            shot.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Crop,
            modifier = Modifier.padding(top = 14.dp).fillMaxWidth().aspectRatio(2.2f).clip(RoundedCornerShape(20.dp)),
        )
    }
    // Adresse und Entfernung links, die Route als kleine Taste rechts, alles in einer Zeile unter dem Bild (wie auf dem iPhone).
    val line = site?.address?.takeIf { it.isNotBlank() }
    val c = Schifta.colors
    if (line != null || goal != null) {
        Row(Modifier.padding(top = if (picture) 12.dp else 0.dp).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                if (line != null) Text(line, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
                val where = if (there) stringResource(R.string.lw_here) else far?.let { stringResource(R.string.meters_away, it) }
                if (where != null) Text(where, style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 1)
            }
            if (goal != null) {
                Spacer(Modifier.width(10.dp))
                Row(
                    Modifier.clip(CircleShape).background(c.fill).clickable(role = Role.Button) { Intents.route(context, goal) }.heightIn(min = 40.dp).padding(horizontal = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Filled.LocationOn, contentDescription = null, tint = c.ink, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(stringResource(R.string.route), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1)
                }
            }
        }
    }
}

/** Kopf der Schichtkarte wie auf dem iPhone: links das Bild, daneben Name und eine ruhige Zeile, rechts das Menü für Ort und Kalender. */
@Composable
private fun CardHead(name: String, line: String?, onPlace: (() -> Unit)? = null, onPlan: (() -> Unit)? = null, onClose: (() -> Unit)? = null) {
    val c = Schifta.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        SiteThumb(name, size = 54.dp)
        Spacer(Modifier.width(13.dp))
        Column(Modifier.weight(1f)) {
            NameLine(name, MaterialTheme.typography.titleLarge.copy(fontSize = 21.sp, lineHeight = 26.sp), c.ink)
            if (!line.isNullOrBlank()) Text(line, style = MaterialTheme.typography.bodyMedium.copy(fontFeatureSettings = "tnum"), color = c.soft, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
        if (onPlace != null || onPlan != null || onClose != null) HeadMenu(onPlace, onPlan, onClose)
    }
}

/** Drei Punkte rechts oben: Ort, Kalender und Zuklappen liegen im Menü des Systems. */
@Composable
private fun HeadMenu(onPlace: (() -> Unit)?, onPlan: (() -> Unit)?, onClose: (() -> Unit)?) {
    val c = Schifta.colors
    val label = stringResource(R.string.site_menu)
    var open by remember { mutableStateOf(false) }
    Box {
        Box(
            Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button) { open = true }.semantics { contentDescription = label }.drawBehind {
                val r = 2.1.dp.toPx()
                for (i in -1..1) drawCircle(c.soft, r, Offset(size.width / 2 + i * 7.dp.toPx(), size.height / 2))
            },
        )
        DropdownMenu(expanded = open, onDismissRequest = { open = false }, shape = RoundedCornerShape(20.dp), containerColor = c.card) {
            val entry: @Composable (Int, () -> Unit) -> Unit = { text, run ->
                DropdownMenuItem(text = { Text(stringResource(text), style = MaterialTheme.typography.bodyLarge, color = c.ink) }, onClick = { open = false; run() })
            }
            if (onPlace != null) entry(R.string.start_elsewhere, onPlace)
            if (onPlan != null) entry(R.string.plan_open, onPlan)
            if (onClose != null) entry(R.string.collapse, onClose)
        }
    }
}

/** Die nächste Schicht: Kopf, blaue Taste mit dem Tag, der erste Raum, darunter Bild, Adresse und Route. */
@Composable
fun NextShiftCard(name: String, entry: ScheduleEntry?, site: JobSite?, busy: Boolean, rooms: de.schifta.app.core.RoomsTodaySite? = null, onRooms: (() -> Unit)? = null, distanceM: Double? = null, onPlace: (() -> Unit)? = null, onPlan: (() -> Unit)? = null, onClose: (() -> Unit)? = null, late: (@Composable () -> Unit)? = null, onStart: () -> Unit) {
    ColorCard {
        val total = entry?.let { minutesBetween(it.startTime, it.endTime) }
        val line = entry?.let { e ->
            listOfNotNull(
                stringResource(R.string.tomorrow).takeIf { e.date == Fmt.dayKey(Fmt.today().plusDays(1)) },
                listOfNotNull(e.startTime.takeIf { it.isNotBlank() }, e.endTime?.takeIf { it.isNotBlank() }).joinToString(" – ").takeIf { it.isNotBlank() },
                total?.let { briefSpan(it) },
            ).joinToString(", ")
        }
        CardHead(name, line ?: stringResource(R.string.ready), onPlace, onPlan, onClose)
        Spacer(Modifier.size(16.dp))
        StartKey(entry, busy, onStart)
        // Schon zu spät: hier sagt die Person mit einem Tipp Bescheid.
        late?.invoke()
        rooms?.let { RoomChips(it, onRooms) }
        SitePlace(name, site, distanceM)
    }
}

/** Läuft die Schicht, trägt die Karte einen zarten grünen Rand, dessen Licht langsam wandert (wie auf dem iPhone). In der Pause steht er blass. */
@Composable
private fun ActiveRing(paused: Boolean, content: @Composable ColumnScope.() -> Unit) {
    val run = rememberInfiniteTransition(label = "rand")
    val at by run.animateFloat(0f, 1f, infiniteRepeatable(tween(5_000), RepeatMode.Reverse), label = "lauf")
    val green = LiveGreen
    Column(
        Modifier.fillMaxWidth().drawBehind {
            val w = 2.5.dp.toPx()
            val tones = listOf(green.copy(alpha = 0.55f), green.copy(alpha = 0.14f), green.copy(alpha = 0.42f), green.copy(alpha = 0.10f), green.copy(alpha = 0.55f))
            val move = size.height * (at - 0.5f)
            drawRoundRect(
                Brush.linearGradient(tones, start = Offset(0f, move), end = Offset(size.width, size.height + move)),
                topLeft = Offset(w / 2, w / 2), size = Size(size.width - w, size.height - w), cornerRadius = CornerRadius(27.dp.toPx()),
                style = Stroke(w), alpha = if (paused) 0.4f else 1f,
            )
        }.padding(18.dp),
        content = content,
    )
}

/** Laufende Schicht: derselbe Kopf, darunter rund die Pause und die Uhr mit „Beenden", dann Ort und „Besonderes melden". */
@Composable
fun ActiveCard(shift: Shift, busy: Boolean, site: JobSite?, distanceM: Double?, onPause: () -> Unit, onResume: () -> Unit, onStop: () -> Unit, onSpecial: () -> Unit = {}, onPlan: (() -> Unit)? = null) {
    val name = shift.label.orEmpty().trim()
    ActiveRing(shift.isPaused) {
        // Die gemachte Pause steht im Kopf, in der Taste ist nur Platz für die laufende Zeit.
        val rest = (shift.breakMs() / 60_000L).toInt()
        CardHead(name.ifBlank { stringResource(R.string.my_shift) }, if (rest >= 1) stringResource(R.string.break_total, briefSpan(rest)) else null, onPlan = onPlan)
        Spacer(Modifier.size(16.dp))
        RunningKeys(shift, busy, onPause, onResume, onStop)
        if (name.isNotBlank()) SitePlace(name, site, distanceM)
        Spacer(Modifier.size(14.dp))
        CardKey(stringResource(R.string.report_special), Color.Unspecified, onSpecial, Modifier.fillMaxWidth(), filled = false, enabled = !busy)
    }
}

@Composable
fun ScheduleEntry.span(): String =
    if (endTime.isNullOrBlank()) stringResource(R.string.time_from, startTime) else stringResource(R.string.time_range, startTime, endTime)

/** Ein Einsatz: links Tag oder Bild, Name einzeilig, die Zeit darunter (wie `DayTile`-Zeile auf dem iPhone). [onStart]: startet genau diesen Einsatz, [onOpen]: holt ihn in die große Karte. */
@Composable
fun PlanCard(entry: ScheduleEntry, onStart: (() -> Unit)? = null, onOpen: (() -> Unit)? = null, plate: Color = Schifta.colors.card, who: String? = null, photo: String? = null, crew: List<CrewFace> = emptyList(), day: Boolean = false, email: String? = null) {
    val c = Schifta.colors
    val inner = if (plate == c.fill) c.card else c.fill
    Column(
        Modifier.fillMaxWidth().cardGround(RoundedCornerShape(24.dp), plate)
            .then(if (onOpen != null) Modifier.clickable(role = Role.Button, onClick = onOpen) else Modifier).padding(8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            val date = Fmt.parseDay(entry.date)
            if (day && date != null) DayTile(date, ground = inner) else SiteThumb(entry.place, size = 50.dp)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(entry.place, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                val total = minutesBetween(entry.startTime, entry.endTime)
                val time = listOfNotNull(entry.startTime.takeIf { it.isNotBlank() }, entry.endTime?.takeIf { it.isNotBlank() }).joinToString(" – ")
                Text(listOfNotNull(time.takeIf { it.isNotBlank() }, total?.let { briefSpan(it) }).joinToString(", "), style = MaterialTheme.typography.bodyMedium.copy(fontFeatureSettings = "tnum"), color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
                entry.title.trim().takeIf { it.isNotBlank() && it != entry.place }?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            if (onStart != null) {
                Box(
                    Modifier.padding(start = 10.dp, end = 3.dp).size(44.dp).clip(CircleShape).background(inner).clickable(role = Role.Button, onClick = onStart),
                    contentAlignment = Alignment.Center,
                ) { Icon(Icons.Filled.PlayArrow, contentDescription = stringResource(R.string.start_named, entry.place), tint = c.ink, modifier = Modifier.size(20.dp)) }
            }
        }
        if (who != null) {
            Row(Modifier.padding(top = 10.dp, start = 6.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Avatar(who, size = 26.dp, photo = photo, email = email)
                Spacer(Modifier.width(9.dp))
                Text(who, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        // Mit wem ich dort bin (Stefan, 31.12.2026, 12:06).
        if (crew.isNotEmpty()) {
            Row(Modifier.padding(top = 10.dp, start = 6.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Row(horizontalArrangement = Arrangement.spacedBy((-8).dp)) { crew.take(3).forEach { Avatar(it.name.ifBlank { it.email }, size = 26.dp, photo = it.avatarUrl, email = it.email) } }
                Spacer(Modifier.width(9.dp))
                Text(stringResource(R.string.plan_with, crew.joinToString(", ") { it.name.ifBlank { it.email }.substringBefore(' ') }), style = MaterialTheme.typography.bodyMedium, color = c.soft)
            }
        }
        entry.note?.takeIf { it.isNotBlank() }?.let {
            Text(
                it, style = MaterialTheme.typography.bodySmall, color = c.soft,
                modifier = Modifier.padding(top = 8.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(inner).padding(horizontal = 12.dp, vertical = 9.dp),
            )
        }
    }
}

/** Eine beendete Schicht. */
@Composable
fun ShiftCard(shift: Shift, showDay: String? = null) {
    val c = Schifta.colors
    val name = shift.label?.trim()?.takeIf { it.isNotBlank() }
    Row(
        Modifier.fillMaxWidth().cardGround(RoundedCornerShape(22.dp)).padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (name != null) {
            SiteThumb(name, size = 50.dp)
            Spacer(Modifier.width(14.dp))
        }
        Column(Modifier.weight(1f)) {
            Text(name ?: stringResource(R.string.my_shift), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(if (showDay != null) showDay + ", " + Fmt.time(shift.startAt) + " – " + Fmt.time(shift.endAt) else stringResource(R.string.time_range, Fmt.time(shift.startAt), Fmt.time(shift.endAt)), style = MaterialTheme.typography.bodyMedium, color = c.soft)
        }
        Text(Fmt.duration(shift.netMs()), style = MaterialTheme.typography.titleSmall, color = c.ink, modifier = Modifier.padding(start = 12.dp))
    }
}


/** Buchstabe der Raum-Priorität, A bis F, wie `PrioTag` auf dem iPhone: A volles Hellblau, danach immer heller. */
@Composable
fun PrioTag(index: Int, size: Dp = 26.dp, name: String? = null) {
    val i = index.coerceIn(0, 5)
    val label = stringResource(R.string.prio_of, "ABCDEF"[i].toString()) + name?.let { ", $it" }.orEmpty()
    Box(
        Modifier.size(size).clip(RoundedCornerShape(size * 0.32f)).background(PRIO[i]).semantics(mergeDescendants = true) { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) {
        Text("ABCDEF"[i].toString(), style = MaterialTheme.typography.labelMedium, color = if (i == 0) Color.White else Color(0xFF141518), modifier = Modifier.clearAndSetSemantics { })
    }
}
private val PRIO = listOf(Color(0xFF1F7AF0), Color(0xFFA9D0F9), Color(0xFFCBE2FB), Color(0xFFE0EDFC), Color(0xFFEAF1F9), Color(0xFFEFF1F4))

/** Die wichtigsten offenen Räume des Objekts als kleine Marken mit Prioritäts-Buchstaben; ein Tipp öffnet alle (ohne Überschrift, 26.12.2026, 12:48). */
@Composable
fun RoomChips(rooms: de.schifta.app.core.RoomsTodaySite, onAll: (() -> Unit)?) {
    val c = Schifta.colors
    val open = rooms.rooms.filter { !it.done }.take(6)
    if (open.isEmpty()) return
    // Eine Zeile so breit wie die Taste darunter (Stefan, 26.12.2026, 20:16): der erste Raum mit Namen, die anderen als kleine Marken.
    Row(
        Modifier.padding(top = 10.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable(enabled = onAll != null, role = Role.Button) { onAll?.invoke() }.heightIn(min = 44.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        PrioTag(open.first().index, 26.dp)
        Text(open.first().name, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(start = 9.dp, end = 9.dp).weight(1f, fill = false))
        // Leise hinter dem Namen, wie viele noch folgen (Stefan, 26.12.2026, 23:23).
        if (open.size > 1) Text(stringResource(R.string.rooms_more, open.size - 1), style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1)
    }
}

/** "HH:mm" bis "HH:mm" in Minuten; null, wenn eine Zeit fehlt oder das Ende nicht nach dem Beginn liegt. */
fun minutesBetween(start: String?, end: String?): Int? {
    fun m(hm: String?): Int? = hm?.split(":")?.mapNotNull { it.toIntOrNull() }?.takeIf { it.size == 2 }?.let { it[0] * 60 + it[1] }
    val a = m(start) ?: return null
    val b = m(end) ?: return null
    return (b - a).takeIf { it > 0 }
}

/** 80 → „1 Std. 20 Min.", 120 → „2 Std.", 45 → „45 Min." */
@Composable
fun spanText(minutes: Int): String {
    val h = minutes / 60
    val r = minutes % 60
    return when {
        h > 0 && r > 0 -> stringResource(R.string.span_hm, h, r)
        h > 0 -> stringResource(R.string.span_h, h)
        else -> stringResource(R.string.span_m, r)
    }
}

/**
 * Alles erledigt, wie auf dem iPhone (26.12.2026, 12:15): der blaue Teil füllt die Karte bis an den Rand, der Haken ist groß in
 * den Verlauf eingelassen, und die Objekte des Tages stehen als Glas-Zeilen im selben Bild. Darunter, was noch offen ist.
 */
@Composable
fun DayDoneCard(shifts: List<Shift>, openTasks: Int, onTasks: () -> Unit, onPlace: (() -> Unit)?) {
    val c = Schifta.colors
    val now = ServerClock.now()
    val total = ((shifts.sumOf { it.netMs(now) } + 30_000L) / 60_000L).toInt().coerceAtLeast(1)
    val done = stringResource(R.string.day_done) + ", " + stringResource(R.string.day_reported)
    val own = stringResource(R.string.my_shift)
    Column {
        Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp))) {
            SunkGround(Modifier.matchParentSize())
            SunkCheck(Modifier.align(Alignment.TopEnd).offset(x = 28.dp, y = (-20).dp).size(width = 140.dp, height = 104.dp).semantics { contentDescription = done })
            Column(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 20.dp, bottom = 16.dp)) {
                Column {
                    Text(
                        stringResource(R.string.today) + ", " + Fmt.dayShort(Fmt.today(), appLocale()), style = MaterialTheme.typography.bodyMedium, color = c.soft,
                        maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                    if (shifts.isNotEmpty()) Row {
                        Text(
                            if (total >= 60) String.format(java.util.Locale.ROOT, "%d:%02d", total / 60, total % 60) else "$total",
                            style = MaterialTheme.typography.displayMedium.copy(fontSize = 40.sp, lineHeight = 46.sp, fontFeatureSettings = "tnum"), color = c.ink, maxLines = 1,
                            modifier = Modifier.alignByBaseline(),
                        )
                        Spacer(Modifier.width(7.dp))
                        Text(
                            stringResource(if (total >= 60) R.string.hours_worked else R.string.minutes_worked),
                            style = MaterialTheme.typography.titleLarge, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.alignByBaseline(),
                        )
                    }
                }
                // Je Objekt eine Zeile: Bild, Name einzeilig, Dauer.
                val groups = shifts.sortedBy { it.startAt }.groupBy { it.label?.trim()?.takeIf { n -> n.isNotBlank() } ?: own }
                if (groups.isNotEmpty()) {
                    Column(
                        Modifier.padding(top = 18.dp).fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(c.ink.copy(alpha = 0.07f)).padding(start = 10.dp, end = 16.dp, top = 10.dp, bottom = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        groups.forEach { (name, list) ->
                            val mins = ((list.sumOf { it.netMs(now) } + 30_000L) / 60_000L).toInt().coerceAtLeast(1)
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                SiteThumb(name, size = 32.dp)
                                Spacer(Modifier.width(10.dp))
                                Text(name, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    if (mins >= 60) String.format(java.util.Locale.ROOT, "%d:%02d", mins / 60, mins % 60) + " " + stringResource(R.string.hours_short) else stringResource(R.string.span_m, mins),
                                    style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1,
                                )
                            }
                        }
                    }
                }
            }
        }
        if (openTasks > 0 || onPlace != null) {
            Row(Modifier.padding(9.dp), verticalAlignment = Alignment.CenterVertically) {
                if (openTasks > 0) {
                    Row(
                        Modifier.weight(1f).clip(CircleShape).background(c.fill).clickable(role = Role.Button, onClick = onTasks).heightIn(min = 48.dp).padding(start = 8.dp, end = 14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        // Die Zahl weiß im farbigen Kreis ganz links, wie auf dem iPhone.
                        Box(
                            Modifier.defaultMinSize(minWidth = 32.dp, minHeight = 32.dp).clip(CircleShape).background(c.buttonBg).padding(horizontal = 8.dp),
                            contentAlignment = Alignment.Center,
                        ) { Text("$openTasks", style = MaterialTheme.typography.titleSmall, color = c.buttonFg, maxLines = 1) }
                        Spacer(Modifier.width(10.dp))
                        Text(pluralStringResource(R.plurals.open_tasks, openTasks), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                } else {
                    Spacer(Modifier.weight(1f))
                }
                if (onPlace != null) {
                    Row(
                        Modifier.clip(CircleShape).clickable(role = Role.Button, onClick = onPlace).heightIn(min = 48.dp).padding(horizontal = 14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.Filled.LocationOn, contentDescription = null, tint = c.ink, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(5.dp))
                        Text(stringResource(R.string.start_elsewhere), style = MaterialTheme.typography.labelMedium, color = c.ink, maxLines = 1)
                    }
                }
            }
        }
    }
}
