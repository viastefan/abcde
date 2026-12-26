package de.schifta.app.ui.home

import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.foundation.Image
import de.schifta.app.ui.theme.SunkGround
import de.schifta.app.ui.theme.SunkCheck
import de.schifta.app.ui.theme.painterResource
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
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.cardGround
import kotlinx.coroutines.delay
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState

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
    if (shot != null) {
        Image(
            shot.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Crop,
            modifier = Modifier.padding(top = 14.dp).fillMaxWidth().aspectRatio(2.2f).clip(RoundedCornerShape(20.dp)),
        )
    }
    // Die Route steht unter dem Bild, nicht mehr darauf, und ist auch ohne Bild da.
    if (goal != null) {
        val c = Schifta.colors
        Row(
            Modifier
                .padding(top = 8.dp)
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(c.fill)
                .clickable(role = Role.Button) { Intents.route(context, goal) }
                .heightIn(min = 46.dp)
                .padding(horizontal = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Filled.LocationOn, contentDescription = null, tint = c.accent, modifier = Modifier.size(19.dp))
            Spacer(Modifier.width(9.dp))
            Text(stringResource(R.string.route), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, modifier = Modifier.weight(1f))
            val where = if (there) stringResource(R.string.lw_here) else far
            if (where != null) Text(where, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1)
        }
    }
}

/** Runde Taste oben auf der Schichtkarte. */
@Composable
private fun HeadKey(label: String, onClick: () -> Unit, icon: @Composable (Color) -> Unit) {
    val c = Schifta.colors
    Box(
        Modifier.padding(start = 8.dp).size(44.dp).clip(CircleShape).background(c.fill).clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) { icon(c.ink) }
}

/** Kopf der Schichtkarte: klein der Tag, darunter das Objekt in einer Zeile, rechts Ort und Kalender als runde Tasten (Stefan, 26.12.2026, 11:15). */
@Composable
private fun CardHead(name: String, sub: String?, line: String? = null, now: Boolean = false, onPlace: (() -> Unit)? = null, onPlan: (() -> Unit)? = null, onClose: (() -> Unit)? = null, day: Boolean = true, photo: Boolean = false, under: (@Composable () -> Unit)? = null) {
    val c = Schifta.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        if (photo) {
            SiteThumb(name, size = 54.dp)
            Spacer(Modifier.width(13.dp))
        }
        Column(Modifier.weight(1f)) {
            if (day) Row(verticalAlignment = Alignment.CenterVertically) {
                Text(line ?: Fmt.dayShort(Fmt.today(), appLocale()), style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (now) {
                    Spacer(Modifier.width(8.dp))
                    Text(
                        stringResource(R.string.now_tag), style = MaterialTheme.typography.labelMedium, color = c.buttonFg, maxLines = 1,
                        modifier = Modifier.clip(CircleShape).background(c.buttonBg).padding(horizontal = 9.dp, vertical = 1.dp),
                    )
                }
            }
            Text(name, style = if (photo) MaterialTheme.typography.titleLarge else MaterialTheme.typography.headlineMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            under?.invoke()
        }
        if (onPlace != null) HeadKey(stringResource(R.string.start_elsewhere), onPlace) { Icon(Icons.Filled.LocationOn, contentDescription = null, tint = it, modifier = Modifier.size(21.dp)) }
        if (onClose != null) HeadKey(stringResource(R.string.collapse), onClose) { Icon(Icons.Filled.KeyboardArrowUp, contentDescription = null, tint = it, modifier = Modifier.size(24.dp)) }
        else if (onPlan != null) HeadKey(stringResource(R.string.plan_open), onPlan) { Icon(painterResource(R.drawable.tab_calendar), contentDescription = null, tint = it, modifier = Modifier.size(20.dp)) }
    }
    if (sub != null) Text(sub, style = MaterialTheme.typography.titleMedium.copy(fontFeatureSettings = "tnum"), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 10.dp))
}

/** Die nächste Schicht in der Farbe ihres Objekts. */
@Composable
fun NextShiftCard(name: String, entry: ScheduleEntry?, site: JobSite?, busy: Boolean, rooms: de.schifta.app.core.RoomsTodaySite? = null, onRooms: (() -> Unit)? = null, startsIn: Int? = null, distanceM: Double? = null, now: Boolean = false, onPlace: (() -> Unit)? = null, onPlan: (() -> Unit)? = null, onClose: (() -> Unit)? = null, onStart: () -> Unit) {
    val color = LocalSites.current.color(name)
    ColorCard {
        // Links das Bild des Objekts, daneben Name und eine ruhige Zeile mit Tag, Zeit und Stand (Stefan, 26.12.2026, 22:15).
        CardHead(name, if (entry == null) stringResource(R.string.ready) else null, null, now, onPlace, onPlan, onClose, photo = true, day = false) {
            val c = Schifta.colors
            val day = entry?.let { e ->
                when (e.date) {
                    Fmt.dayKey(Fmt.today()) -> stringResource(R.string.today) + ", " + Fmt.dayShort(Fmt.today(), appLocale())
                    Fmt.dayKey(Fmt.today().plusDays(1)) -> stringResource(R.string.tomorrow) + ", " + Fmt.dayShort(Fmt.today().plusDays(1), appLocale())
                    else -> runCatching { java.time.LocalDate.parse(e.date) }.getOrNull()?.let { Fmt.dayShort(it, appLocale()) }
                }
            } ?: Fmt.dayShort(Fmt.today(), appLocale())
            Text(day, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        // Die Zeit steht groß in einer eigenen Zeile (Stefan, 26.12.2026, 22:21).
        if (entry != null) ShiftSpan(entry, startsIn)
        SitePlace(name, site, distanceM)
        Spacer(Modifier.size(14.dp))
        CardKey(stringResource(R.string.start_shift), lerp(color, Color.Black, 0.22f), onStart, Modifier.fillMaxWidth(), loading = busy) { Icon(Icons.Filled.PlayArrow, contentDescription = null, tint = it, modifier = Modifier.size(26.dp)) }
        // Was zuerst dran ist, steht unter der Taste (wie auf dem iPhone).
        rooms?.let { RoomChips(it, onRooms) }
    }
}

/** Läuft die Schicht, trägt die Karte einen Rand im Markenverlauf, der langsam wandert (wie auf dem iPhone). In der Pause steht er blass. */
@Composable
private fun ActiveRing(paused: Boolean, content: @Composable ColumnScope.() -> Unit) {
    val run = rememberInfiniteTransition(label = "rand")
    val at by run.animateFloat(0f, 1f, infiniteRepeatable(tween(5_000), RepeatMode.Reverse), label = "lauf")
    Column(
        Modifier.fillMaxWidth().drawBehind {
            val w = 2.5.dp.toPx()
            val tones = listOf(Color(0xFF2C4A6E), Color(0xFF3F6FAE), Color(0xFFA9C8E8), Color(0xFF3F6FAE))
            val move = size.height * (at - 0.5f)
            drawRoundRect(
                Brush.linearGradient(tones, start = Offset(0f, move), end = Offset(size.width, size.height + move)),
                topLeft = Offset(w / 2, w / 2), size = Size(size.width - w, size.height - w), cornerRadius = CornerRadius(20.dp.toPx()),
                style = Stroke(w), alpha = if (paused) 0.35f else 1f,
            )
        }.padding(14.dp),
        content = content,
    )
}

/** Laufende Schicht: Objekt, große Uhr, Pause und Ende. In der Pause wird die Karte dunkler. */
@Composable
fun ActiveCard(shift: Shift, busy: Boolean, onPause: () -> Unit, onResume: () -> Unit, onStop: () -> Unit, onSpecial: () -> Unit = {}, onPlan: (() -> Unit)? = null) {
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
    ActiveRing(paused) {
        CardHead(
            name.ifBlank { stringResource(R.string.my_shift) },
            null,
            if (paused) stringResource(R.string.paused_since, Fmt.time(shift.openBreakStart)) else stringResource(R.string.running_since, Fmt.time(shift.startAt)),
            onPlan = onPlan,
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
fun PlanCard(entry: ScheduleEntry, onStart: (() -> Unit)? = null, onOpen: (() -> Unit)? = null, plate: Color = Schifta.colors.card, who: String? = null, photo: String? = null) {
    val c = Schifta.colors
    Column(
        Modifier.fillMaxWidth().cardGround(RoundedCornerShape(22.dp), plate)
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
        if (who != null) {
            Row(Modifier.padding(top = 10.dp, start = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                Avatar(who, size = 26.dp, photo = photo)
                Spacer(Modifier.width(9.dp))
                Text(who, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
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
        Modifier.fillMaxWidth().cardGround(RoundedCornerShape(22.dp)).padding(12.dp),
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


/** Buchstabe der Raum-Priorität, A bis F, wie `PrioTag` auf dem iPhone: warm heißt zuerst, dann das Graublau der Marke, danach ruhiger. */
@Composable
fun PrioTag(index: Int, size: Dp = 26.dp, name: String? = null) {
    val i = index.coerceIn(0, 5)
    val label = stringResource(R.string.prio_of, "ABCDEF"[i].toString()) + name?.let { ", $it" }.orEmpty()
    Box(
        Modifier.size(size).clip(RoundedCornerShape(size * 0.32f)).background(PRIO[i]).semantics(mergeDescendants = true) { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) {
        Text("ABCDEF"[i].toString(), style = MaterialTheme.typography.labelMedium, color = if (i < 3) Color.White else Color(0xFF0A132A), modifier = Modifier.clearAndSetSemantics { })
    }
}
private val PRIO = listOf(Color(0xFFBE4B2A), Color(0xFFC87A1E), Color(0xFF3F6FAE), Color(0xFF789BCF), Color(0xFFA4BBDE), Color(0xFFCFD4DA))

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
        Text(open.first().name, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(horizontal = 10.dp).weight(1f))
        // Statt einer Reihe bunter Buchstaben nur, wie viele es sind (Stefan, 26.12.2026, 22:15).
        Text(pluralStringResource(R.plurals.rooms_n, open.size, open.size), style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1)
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
 * Von wann bis wann, groß und ohne Kasten oder Balken, wie `ShiftSpan` auf dem iPhone (Stefan, 26.12.2026, 17:10): links die
 * geplante Zeit, rechts in derselben Zeile der Countdown, danach seit wann, sonst die Dauer.
 */
@Composable
private fun ShiftSpan(entry: ScheduleEntry, left: Int?) {
    val c = Schifta.colors
    val total = minutesBetween(entry.startTime, entry.endTime)
    val end = entry.endTime?.takeIf { it.isNotBlank() }
    val start = remember(entry.id, entry.date, entry.startTime) {
        runCatching {
            java.time.LocalDate.parse(entry.date).atTime(java.time.LocalTime.parse(entry.startTime)).atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli()
        }.getOrNull()
    }
    var now by remember { mutableLongStateOf(ServerClock.now()) }
    LaunchedEffect(start) {
        while (true) {
            now = ServerClock.now()
            delay(1000)
        }
    }
    val rest = start?.minus(now) ?: Long.MAX_VALUE
    val soon = left != null && rest > 0
    val past = -rest / 60_000f
    val late = entry.date == Fmt.dayKey(Fmt.today()) && total != null && past >= 1f && past < total
    val over = entry.date == Fmt.dayKey(Fmt.today()) && total != null && past >= total
    // Zeit und Dauer zusammen links unter dem Namen, wie auf dem iPhone (Stefan, 26.12.2026, 20:16).
    val big = MaterialTheme.typography.headlineMedium
    Row(Modifier.padding(top = 12.dp).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
        Text(listOfNotNull(entry.startTime, end).joinToString(" – "), style = big, color = c.ink, maxLines = 1, softWrap = false)
        when {
            soon -> Text(stringResource(R.string.in_time, Fmt.clock(rest)), style = MaterialTheme.typography.titleSmall.copy(fontFeatureSettings = "tnum"), color = c.accent, maxLines = 1, softWrap = false)
            late -> Text(stringResource(R.string.ago, spanText(past.toInt())), style = MaterialTheme.typography.titleSmall, color = c.accent, maxLines = 1, softWrap = false)
            over -> Text(stringResource(R.string.shift_over), style = MaterialTheme.typography.titleSmall, color = c.soft, maxLines = 1, softWrap = false)
            total != null -> Text(spanText(total), style = MaterialTheme.typography.titleSmall, color = c.soft, maxLines = 1, softWrap = false)
        }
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
            Column(Modifier.fillMaxWidth().padding(start = 14.dp, end = 14.dp, top = 20.dp, bottom = 14.dp)) {
                Column(Modifier.padding(start = 6.dp)) {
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
