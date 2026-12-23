package de.schifta.app.ui.home

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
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
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.lerp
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
import de.schifta.app.core.ScheduleEntry
import de.schifta.app.core.ServerClock
import de.schifta.app.core.Shift
import de.schifta.app.ui.Intents
import de.schifta.app.ui.components.LocalPhotos
import de.schifta.app.ui.components.PauseGlyph
import de.schifta.app.ui.theme.Schifta
import kotlinx.coroutines.delay
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState

private val CardCorner = RoundedCornerShape(30.dp)

/**
 * Ruhige Karte (Stefan, 19.12.2026): helle Fläche mit Tinte statt einer ganz gefärbten Karte, wie im Web und
 * auf dem iPhone. Die Farbe des Objekts ist nur ein Schein in der Ecke; läuft die Schicht, trägt der Rand die Farbe.
 */
@Composable
private fun ColorCard(color: Color, calm: Boolean = false, live: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    val c = Schifta.colors
    val glow = color.copy(alpha = if (live) 0.24f else 0.15f)
    val edge = color.copy(alpha = if (!live) 0f else if (calm) 0.3f else 0.72f)
    Column(
        Modifier
            .fillMaxWidth()
            .clip(CardCorner)
            .background(c.paper)
            .drawBehind { drawRect(Brush.radialGradient(listOf(glow, Color.Transparent), center = Offset(size.width, 0f), radius = size.width * 0.9f)) }
            .border(2.dp, edge, CardCorner)
            .padding(20.dp),
        content = content,
    )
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
            .background(if (filled) c.buttonBg else c.fill)
            .clickable(enabled = enabled && !loading, role = Role.Button, onClick = onClick)
            .heightIn(min = 60.dp)
            .padding(horizontal = 18.dp, vertical = 12.dp),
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
            Text(text, style = MaterialTheme.typography.titleMedium, color = fg, textAlign = TextAlign.Center)
        }
    }
}

/** Bild vom Objekt, ein Tipp auf „Route" öffnet die Karten-App. Ohne Bild bleibt nur die Route. */
@Composable
private fun SitePlace(name: String, site: JobSite?, distanceM: Double? = null) {
    // Entfernung zum Objekt („Route · 850 m" oder „Am Objekt"): nur auf dem Gerät gerechnet, nie gesendet.
    val there = distanceM != null && distanceM <= (site?.radiusM ?: 150.0) + 50
    val far = distanceM?.let { m ->
        if (m < 1000) "${maxOf(10, (Math.round(m / 10) * 10).toInt())} m"
        else String.format(java.util.Locale.getDefault(), if (m < 10_000) "%.1f km" else "%.0f km", m / 1000)
    }
    val context = LocalContext.current
    val photos = LocalPhotos.current
    val address = LocalSites.current.photo(name)
    val picture by produceState(address?.let { photos?.now(it) }, address) { value = address?.let { photos?.load(it) } }
    val goal = site?.address?.takeIf { it.isNotBlank() } ?: site?.takeIf { it.lat != null && it.lng != null }?.let { "${it.lat},${it.lng}" }
    val shot = picture
    if (shot == null) return
    Box(Modifier.padding(top = 18.dp).fillMaxWidth().aspectRatio(2f).clip(RoundedCornerShape(22.dp))) {
        Image(shot.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        if (goal != null) {
            Row(
                Modifier
                    .align(Alignment.BottomEnd)
                    .padding(10.dp)
                    .clip(CircleShape)
                    .background(Color.White)
                    .clickable(role = Role.Button) { Intents.route(context, goal) }
                    .heightIn(min = 44.dp)
                    .padding(start = 12.dp, end = 16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Filled.LocationOn, contentDescription = null, tint = Color(0xFF0D1742), modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(6.dp))
                Text(
                    if (there) stringResource(R.string.lw_here) else if (far != null) stringResource(R.string.route) + " · " + far else stringResource(R.string.route),
                    style = MaterialTheme.typography.labelMedium, color = Color(0xFF0D1742), maxLines = 1,
                )
            }
        }
    }
}

@Composable
private fun CardHead(name: String, sub: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        val c = Schifta.colors
        SiteMark(name, size = 58.dp)
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(name, style = MaterialTheme.typography.headlineSmall, color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(sub, style = MaterialTheme.typography.titleSmall, color = c.soft)
        }
    }
}

/** Die nächste Schicht in der Farbe ihres Objekts. */
@Composable
fun NextShiftCard(name: String, entry: ScheduleEntry?, site: JobSite?, busy: Boolean, rooms: de.schifta.app.core.RoomsTodaySite? = null, onRooms: (() -> Unit)? = null, startsIn: Int? = null, distanceM: Double? = null, onStart: () -> Unit) {
    val color = LocalSites.current.color(name)
    ColorCard(color) {
        CardHead(name, if (entry != null) stringResource(R.string.up_next) + ", " + entry.span() else stringResource(R.string.ready))
        // „Beginnt in 1 Std. 20 Min." mit der Dauer daneben: nur heute und nur, solange der Beginn bevorsteht.
        if (startsIn != null && entry != null) StartsSoon(startsIn, minutesBetween(entry.startTime, entry.endTime))
        SitePlace(name, site, distanceM)
        // Was zuerst dran ist, steht direkt bei der Schicht (wie auf dem iPhone, 23.12.2026).
        rooms?.let { RoomChips(it, onRooms) }
        Spacer(Modifier.size(18.dp))
        CardKey(stringResource(R.string.start_shift), lerp(color, Color.Black, 0.22f), onStart, Modifier.fillMaxWidth(), loading = busy) { Icon(Icons.Filled.PlayArrow, contentDescription = null, tint = it, modifier = Modifier.size(26.dp)) }
    }
}

/** Laufende Schicht: Objekt, große Uhr, Pause und Ende. In der Pause wird die Karte dunkler. */
@Composable
fun ActiveCard(shift: Shift, busy: Boolean, onPause: () -> Unit, onResume: () -> Unit, onStop: () -> Unit, onSpecial: () -> Unit = {}) {
    var now by remember { mutableLongStateOf(ServerClock.now()) }
    LaunchedEffect(shift.id, shift.status) {
        while (true) {
            now = ServerClock.now()
            delay(1000)
        }
    }
    val name = shift.label.orEmpty().trim()
    val paused = shift.isPaused
    val color = LocalSites.current.color(name)
    val c = Schifta.colors
    ColorCard(color, calm = paused, live = true) {
        CardHead(
            name.ifBlank { stringResource(R.string.my_shift) },
            if (paused) stringResource(R.string.paused_since, Fmt.time(shift.openBreakStart)) else stringResource(R.string.running_since, Fmt.time(shift.startAt)),
        )
        Text(
            Fmt.clock(shift.netMs(now)),
            style = MaterialTheme.typography.displayLarge.copy(fontFeatureSettings = "tnum"),
            color = c.ink.copy(alpha = if (paused) 0.55f else 1f),
            maxLines = 1,
            modifier = Modifier.padding(top = 16.dp),
        )
        shift.breakMs(now).takeIf { it >= 60_000 }?.let {
            Text(stringResource(R.string.break_total, Fmt.duration(it)), style = MaterialTheme.typography.titleSmall, color = c.soft)
        }
        Spacer(Modifier.size(18.dp))
        CardKey(stringResource(R.string.report_special), color, onSpecial, Modifier.fillMaxWidth(), filled = false, enabled = !busy)
        Spacer(Modifier.size(10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            CardKey(stringResource(if (paused) R.string.resume else R.string.pause), color, if (paused) onResume else onPause, Modifier.weight(1f), filled = false, enabled = !busy) {
                if (paused) Icon(Icons.Filled.PlayArrow, contentDescription = null, tint = it, modifier = Modifier.size(22.dp)) else PauseGlyph(it)
            }
            CardKey(stringResource(R.string.end_shift), lerp(color, Color.Black, 0.22f), onStop, Modifier.weight(1f), enabled = !busy)
        }
    }
}

@Composable
fun ScheduleEntry.span(): String =
    if (endTime.isNullOrBlank()) stringResource(R.string.time_from, startTime) else stringResource(R.string.time_range, startTime, endTime)

/** Ein Einsatz im Plan, leicht in der Farbe des Objekts. [onStart]: startet genau diesen Einsatz. */
@Composable
fun PlanCard(entry: ScheduleEntry, onStart: (() -> Unit)? = null) {
    val c = Schifta.colors
    val color = LocalSites.current.color(entry.place)
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp)).background(color.copy(alpha = if (c.isDark) 0.2f else 0.1f)).padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        SiteThumb(entry.place, size = 54.dp)
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(entry.place, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(entry.span(), style = MaterialTheme.typography.titleSmall, color = c.ink)
            val extra = listOfNotNull(entry.title.takeIf { it.isNotBlank() && it.trim() != entry.place }, entry.note?.takeIf { it.isNotBlank() })
            if (extra.isNotEmpty()) Text(extra.joinToString("\n"), style = MaterialTheme.typography.bodyMedium, color = c.soft)
        }
        if (onStart != null) {
            Box(
                Modifier.padding(start = 10.dp).size(48.dp).clip(CircleShape).background(color).clickable(role = Role.Button, onClick = onStart),
                contentAlignment = Alignment.Center,
            ) { Icon(Icons.Filled.PlayArrow, contentDescription = stringResource(R.string.start_named, entry.place), tint = Color.White, modifier = Modifier.size(24.dp)) }
        }
    }
}

/** Eine beendete Schicht. */
@Composable
fun ShiftCard(shift: Shift, showDay: String? = null) {
    val c = Schifta.colors
    val name = shift.label?.trim()?.takeIf { it.isNotBlank() }
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp)).background(c.card).padding(horizontal = 14.dp, vertical = 13.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (name != null) {
            SiteThumb(name, size = 50.dp)
            Spacer(Modifier.width(14.dp))
        }
        Column(Modifier.weight(1f)) {
            Text(name ?: stringResource(R.string.my_shift), style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(listOfNotNull(showDay, stringResource(R.string.time_range, Fmt.time(shift.startAt), Fmt.time(shift.endAt))).joinToString(", "), style = MaterialTheme.typography.bodyMedium, color = c.soft)
        }
        Text(Fmt.duration(shift.netMs()), style = MaterialTheme.typography.titleMedium, color = c.ink, modifier = Modifier.padding(start = 12.dp))
    }
}


/** „Zuerst dran" in der Schicht-Karte: die wichtigsten offenen Räume des Objekts als kleine Marken mit Prioritäts-Buchstaben. */
@Composable
fun RoomChips(rooms: de.schifta.app.core.RoomsTodaySite, onAll: (() -> Unit)?) {
    val c = Schifta.colors
    val open = rooms.rooms.filter { !it.done }.take(3)
    if (open.isEmpty()) return
    val tones = listOf(0xFFD4462B, 0xFFD9527A, 0xFFE6AE36, 0xFF7FA653, 0xFF5590B5, 0xFF8F8A86)
    Column(Modifier.padding(top = 16.dp)) {
        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).clickable(enabled = onAll != null, role = Role.Button) { onAll?.invoke() },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(stringResource(R.string.first_up), style = MaterialTheme.typography.labelLarge, color = c.soft, modifier = Modifier.weight(1f))
            Text(stringResource(R.string.all_rooms, rooms.total), style = MaterialTheme.typography.labelLarge, color = c.soft, maxLines = 1)
        }
        Spacer(Modifier.size(9.dp))
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            open.forEach { r ->
                val i = r.index.coerceIn(0, 5)
                Row(
                    Modifier.clip(CircleShape).background(c.card.copy(alpha = 0.72f)).padding(start = 6.dp, end = 14.dp, top = 6.dp, bottom = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(Modifier.size(26.dp).clip(RoundedCornerShape(8.dp)).background(Color(tones[i])), contentAlignment = Alignment.Center) {
                        Text("ABCDEF"[i].toString(), style = MaterialTheme.typography.labelLarge, color = Color.White)
                    }
                    Spacer(Modifier.width(8.dp))
                    Text(r.name, style = MaterialTheme.typography.labelLarge, color = c.ink, maxLines = 1)
                }
            }
        }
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

@Composable
private fun StartsSoon(left: Int, total: Int?) {
    val c = Schifta.colors
    Row(
        Modifier.padding(top = 14.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.accent.copy(alpha = 0.10f)).heightIn(min = 42.dp).padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            if (left <= 0) stringResource(R.string.starts_now) else stringResource(R.string.starts_in, spanText(left)),
            style = MaterialTheme.typography.titleSmall, color = c.accent, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f),
        )
        if (total != null) Text(spanText(total), style = MaterialTheme.typography.titleSmall, color = c.accent, maxLines = 1)
    }
}

/**
 * Alles erledigt (wie auf dem iPhone, 23.12.2026): die Arbeitszeit des Tages als große Zahl, eine kurze Zeile zum
 * Stand, darunter die Objekte des Tages in einer ruhigen Karte. Kein Haken neben einer Überschrift, kein langer Satz.
 */
@Composable
fun DayDoneCard(shifts: List<Shift>) {
    val c = Schifta.colors
    val now = ServerClock.now()
    val total = ((shifts.sumOf { it.netMs(now) } + 30_000L) / 60_000L).toInt().coerceAtLeast(1)
    Column {
        Text(
            if (shifts.isEmpty()) stringResource(R.string.day_done) else spanText(total),
            style = MaterialTheme.typography.displaySmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(horizontal = 12.dp),
        )
        Row(Modifier.padding(start = 12.dp, end = 12.dp, top = 2.dp)) {
            if (shifts.isNotEmpty()) Text(stringResource(R.string.day_done) + " · ", style = MaterialTheme.typography.titleSmall, color = c.accent, maxLines = 1)
            Text(stringResource(R.string.day_reported), style = MaterialTheme.typography.titleSmall, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (shifts.isNotEmpty()) {
            Column(
                Modifier.padding(top = 14.dp).fillMaxWidth().clip(RoundedCornerShape(26.dp)).background(c.card).padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                shifts.sortedBy { it.startAt }.forEach { s ->
                    val name = s.label?.trim()?.takeIf { it.isNotBlank() } ?: stringResource(R.string.my_shift)
                    val mins = ((s.netMs(now) + 30_000L) / 60_000L).toInt().coerceAtLeast(1)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        SiteThumb(name, size = 44.dp)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(name, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(Fmt.time(s.startAt) + " – " + Fmt.time(s.endAt), style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1)
                        }
                        Spacer(Modifier.width(8.dp))
                        Text(
                            if (mins >= 60) String.format(java.util.Locale.ROOT, "%d:%02d", mins / 60, mins % 60) + " " + stringResource(R.string.hours_short) else stringResource(R.string.span_m, mins),
                            style = MaterialTheme.typography.titleSmall, color = c.soft, maxLines = 1,
                        )
                    }
                }
            }
        }
    }
}
