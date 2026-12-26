package de.schifta.app.ui.home

import androidx.compose.foundation.Image
import de.schifta.app.ui.theme.HeroBrush
import androidx.compose.ui.unit.sp
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.foundation.Canvas
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.Animatable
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
import androidx.compose.foundation.layout.fillMaxSize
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
import androidx.compose.material.icons.filled.KeyboardArrowUp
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

private val CardCorner = RoundedCornerShape(26.dp)

/** Ruhige Fläche in der weißen Karte, ohne Schein und ohne Rand (wie auf dem iPhone, 26.12.2026). */
@Composable
private fun ColorCard(content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().clip(CardCorner).background(Schifta.colors.fill).padding(18.dp), content = content)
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
    Box(Modifier.padding(top = 14.dp).fillMaxWidth().aspectRatio(2.2f).clip(RoundedCornerShape(22.dp))) {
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
                Icon(Icons.Filled.LocationOn, contentDescription = null, tint = Color(0xFF0A132A), modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(6.dp))
                Text(
                    if (there) stringResource(R.string.lw_here) else if (far != null) stringResource(R.string.route) + " · " + far else stringResource(R.string.route),
                    style = MaterialTheme.typography.labelMedium, color = Color(0xFF0A132A), maxLines = 1,
                )
            }
        }
    }
}

@Composable
private fun CardHead(name: String, sub: String, now: Boolean = false, onPlace: (() -> Unit)? = null, onClose: (() -> Unit)? = null) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        val c = Schifta.colors
        SiteThumb(name, size = 52.dp)
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            // „Ort ändern" steht leise beim Objekt statt als eigene Taste, wie auf dem iPhone (26.12.2026, 10:16).
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (now) {
                    Text(
                        stringResource(R.string.now_tag), style = MaterialTheme.typography.labelMedium, color = c.buttonFg, maxLines = 1,
                        modifier = Modifier.clip(CircleShape).background(c.buttonBg).padding(horizontal = 9.dp, vertical = 2.dp),
                    )
                }
                Spacer(Modifier.weight(1f))
                if (onPlace != null) {
                    Text(
                        stringResource(R.string.start_elsewhere), style = MaterialTheme.typography.labelMedium, color = c.accent, maxLines = 1,
                        modifier = Modifier.clip(CircleShape).clickable(role = Role.Button, onClick = onPlace).padding(horizontal = 6.dp, vertical = 8.dp),
                    )
                }
                if (onClose != null) {
                    Box(
                        Modifier.size(36.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onClose),
                        contentAlignment = Alignment.Center,
                    ) { Icon(Icons.Filled.KeyboardArrowUp, contentDescription = stringResource(R.string.collapse), tint = c.soft, modifier = Modifier.size(24.dp)) }
                }
            }
            Text(name, style = MaterialTheme.typography.titleLarge, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(sub, style = MaterialTheme.typography.titleSmall, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** Die nächste Schicht in der Farbe ihres Objekts. */
@Composable
fun NextShiftCard(name: String, entry: ScheduleEntry?, site: JobSite?, busy: Boolean, rooms: de.schifta.app.core.RoomsTodaySite? = null, onRooms: (() -> Unit)? = null, startsIn: Int? = null, distanceM: Double? = null, now: Boolean = false, onPlace: (() -> Unit)? = null, onClose: (() -> Unit)? = null, onStart: () -> Unit) {
    val color = LocalSites.current.color(name)
    ColorCard {
        CardHead(name, entry?.span() ?: stringResource(R.string.ready), now, onPlace, onClose)
        // „Beginnt in 1 Std. 20 Min." mit der Dauer daneben: nur heute und nur, solange der Beginn bevorsteht.
        if (startsIn != null && entry != null) StartsSoon(startsIn, minutesBetween(entry.startTime, entry.endTime))
        SitePlace(name, site, distanceM)
        // Was zuerst dran ist, steht direkt bei der Schicht (wie auf dem iPhone, 23.12.2026).
        rooms?.let { RoomChips(it, onRooms) }
        Spacer(Modifier.size(14.dp))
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
    ColorCard {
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
        Spacer(Modifier.size(14.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            CardKey(stringResource(if (paused) R.string.resume else R.string.pause), color, if (paused) onResume else onPause, Modifier.weight(1f), filled = false, enabled = !busy) {
                if (paused) Icon(Icons.Filled.PlayArrow, contentDescription = null, tint = it, modifier = Modifier.size(22.dp)) else PauseGlyph(it)
            }
            CardKey(stringResource(R.string.end_shift), lerp(color, Color.Black, 0.22f), onStop, Modifier.weight(1f), enabled = !busy)
        }
        // Pause und Ende direkt unter der Uhr, „Besonderes" darunter (wie auf dem iPhone).
        Spacer(Modifier.size(10.dp))
        CardKey(stringResource(R.string.report_special), color, onSpecial, Modifier.fillMaxWidth(), filled = false, enabled = !busy)
    }
}

@Composable
fun ScheduleEntry.span(): String =
    if (endTime.isNullOrBlank()) stringResource(R.string.time_from, startTime) else stringResource(R.string.time_range, startTime, endTime)

/** Ein Einsatz im Plan: weiße Karte, Bild, Name einzeilig, Zeit rechts, Hinweis leise darunter. [onStart]: startet genau diesen Einsatz, [onOpen]: holt ihn in die große Karte. */
@Composable
fun PlanCard(entry: ScheduleEntry, onStart: (() -> Unit)? = null, onOpen: (() -> Unit)? = null, plate: Color = Schifta.colors.card) {
    val c = Schifta.colors
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(plate)
            .then(if (onOpen != null) Modifier.clickable(role = Role.Button, onClick = onOpen) else Modifier).padding(12.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            SiteThumb(entry.place, size = 50.dp)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(entry.place, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                entry.title.trim().takeIf { it.isNotBlank() && it != entry.place }?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            Column(Modifier.padding(start = 10.dp, end = if (onStart == null) 4.dp else 0.dp), horizontalAlignment = Alignment.End) {
                Text(entry.startTime, style = MaterialTheme.typography.titleSmall.copy(fontFeatureSettings = "tnum"), color = c.ink, maxLines = 1)
                entry.endTime?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodySmall.copy(fontFeatureSettings = "tnum"), color = c.soft, maxLines = 1) }
            }
            if (onStart != null) {
                Box(
                    Modifier.padding(start = 10.dp).size(44.dp).clip(CircleShape).background(if (plate == c.fill) c.card else c.fill).clickable(role = Role.Button, onClick = onStart),
                    contentAlignment = Alignment.Center,
                ) { Icon(Icons.Filled.PlayArrow, contentDescription = stringResource(R.string.start_named, entry.place), tint = c.ink, modifier = Modifier.size(20.dp)) }
            }
        }
        entry.note?.takeIf { it.isNotBlank() }?.let {
            Text(
                it, style = MaterialTheme.typography.bodySmall, color = c.soft,
                modifier = Modifier.padding(top = 10.dp).fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(if (plate == c.fill) c.card else c.fill).padding(horizontal = 12.dp, vertical = 9.dp),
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
        Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(c.card).padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (name != null) {
            SiteThumb(name, size = 50.dp)
            Spacer(Modifier.width(14.dp))
        }
        Column(Modifier.weight(1f)) {
            Text(name ?: stringResource(R.string.my_shift), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(listOfNotNull(showDay, stringResource(R.string.time_range, Fmt.time(shift.startAt), Fmt.time(shift.endAt))).joinToString(", "), style = MaterialTheme.typography.bodyMedium, color = c.soft)
        }
        Text(Fmt.duration(shift.netMs()), style = MaterialTheme.typography.titleSmall, color = c.ink, modifier = Modifier.padding(start = 12.dp))
    }
}


/** „Zuerst dran" in der Schicht-Karte: die wichtigsten offenen Räume des Objekts als kleine Marken mit Prioritäts-Buchstaben. */
@Composable
fun RoomChips(rooms: de.schifta.app.core.RoomsTodaySite, onAll: (() -> Unit)?) {
    val c = Schifta.colors
    val open = rooms.rooms.filter { !it.done }.take(3)
    if (open.isEmpty()) return
    // Eine Reihe wie auf dem iPhone (RoomPriority): warm heißt zuerst, dann das Graublau der Marke, danach immer ruhiger.
    val tones = listOf(0xFFBE4B2A, 0xFFC87A1E, 0xFF5D7A98, 0xFF8DA3BA, 0xFFB3C1CF, 0xFFCFD4DA)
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
                    Modifier.clip(CircleShape).background(c.fill).padding(start = 6.dp, end = 14.dp, top = 6.dp, bottom = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(Modifier.size(26.dp).clip(RoundedCornerShape(8.dp)).background(Color(tones[i])), contentAlignment = Alignment.Center) {
                        Text("ABCDEF"[i].toString(), style = MaterialTheme.typography.labelLarge, color = if (i < 3) Color.White else Color(0xFF0A132A))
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
 * Alles erledigt, wie auf dem iPhone (26.12.2026): eine Karte im Markenverlauf mit Datum, Haken-Münze und der
 * Arbeitszeit groß, darunter je Objekt eine Zeile und zuletzt „2 offene Aufgaben" neben „Ort ändern".
 */
@Composable
fun DayDoneCard(shifts: List<Shift>, openTasks: Int, onTasks: () -> Unit, onPlace: (() -> Unit)?) {
    val c = Schifta.colors
    val now = ServerClock.now()
    val total = ((shifts.sumOf { it.netMs(now) } + 30_000L) / 60_000L).toInt().coerceAtLeast(1)
    val done = stringResource(R.string.day_done) + ", " + stringResource(R.string.day_reported)
    val own = stringResource(R.string.my_shift)
    Column {
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(HeroBrush)
                .drawBehind { drawRect(Brush.radialGradient(listOf(Color(0x8C7AC3FF), Color(0x007AC3FF)), center = Offset(size.width * 0.62f, size.height * 1.15f), radius = size.width * 0.42f)) }
                .padding(start = 18.dp, end = 14.dp, top = 14.dp, bottom = 12.dp),
        ) {
            Text(
                Fmt.dayLong(Fmt.today(), appLocale()), style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.85f),
                maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
            // Der Haken sitzt unten rechts, auf Höhe der Stunden, wie auf dem iPhone.
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                if (shifts.isNotEmpty()) Row(Modifier.weight(1f)) {
                    Text(
                        if (total >= 60) String.format(java.util.Locale.ROOT, "%d:%02d", total / 60, total % 60) else "$total",
                        style = MaterialTheme.typography.displayMedium.copy(fontSize = 38.sp, lineHeight = 44.sp, fontFeatureSettings = "tnum"), color = Color.White, maxLines = 1,
                        modifier = Modifier.alignByBaseline(),
                    )
                    Spacer(Modifier.width(7.dp))
                    Text(
                        stringResource(if (total >= 60) R.string.hours_worked else R.string.minutes_worked),
                        style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.85f), maxLines = 1, modifier = Modifier.alignByBaseline(),
                    )
                }
                if (shifts.isEmpty()) Spacer(Modifier.weight(1f))
                DoneCoin(Modifier.semantics { contentDescription = done })
            }
        }
        // Je Objekt eine Zeile: Bild, Name einzeilig, Dauer.
        val groups = shifts.sortedBy { it.startAt }.groupBy { it.label?.trim()?.takeIf { n -> n.isNotBlank() } ?: own }
        if (groups.isNotEmpty()) {
            Column(Modifier.padding(start = 14.dp, end = 16.dp, top = 18.dp, bottom = 10.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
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
        if (openTasks > 0 || onPlace != null) {
            Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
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

/** Kleine weiße Münze: dreht sich beim Erscheinen einmal in 3D, dann zeichnet sich der Haken. Danach ist Ruhe. */
@Composable
private fun DoneCoin(modifier: Modifier = Modifier) {
    val turn = remember { Animatable(0f) }
    val pen = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        turn.animateTo(1f, spring(dampingRatio = 0.72f, stiffness = 45f))
    }
    LaunchedEffect(Unit) {
        delay(550)
        pen.animateTo(1f, tween(480))
    }
    Canvas(
        modifier.size(24.dp).graphicsLayer {
            rotationY = -360f * (1f - turn.value)
            cameraDistance = 9f * density
            val k = 0.6f + 0.4f * turn.value.coerceAtMost(1.05f)
            scaleX = k
            scaleY = k
        },
    ) {
        val r = size.minDimension / 2
        drawCircle(Brush.verticalGradient(listOf(Color(0xFFB9CCDF), Color(0xFF8FA9C4))), r, center + Offset(0f, 1.5.dp.toPx()))
        drawCircle(Brush.linearGradient(listOf(Color.White, Color(0xFFE6EEF6))), r, center)
        val a = Offset(size.width * 0.30f, size.height * 0.52f)
        val b = Offset(size.width * 0.445f, size.height * 0.655f)
        val e = Offset(size.width * 0.71f, size.height * 0.355f)
        val first = (pen.value / 0.35f).coerceIn(0f, 1f)
        val second = ((pen.value - 0.35f) / 0.65f).coerceIn(0f, 1f)
        val tone = Color(0xFF3D5C80)
        val w = 2.6.dp.toPx()
        if (first > 0f) drawLine(tone, a, a + (b - a) * first, w, StrokeCap.Round)
        if (second > 0f) drawLine(tone, b, b + (e - b) * second, w, StrokeCap.Round)
    }
}
