package de.schifta.app.ui.components

import android.os.Build
import android.text.format.DateFormat
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.snapping.rememberSnapFlingBehavior
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.BlurEffect
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.Velocity
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.core.Land
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch
import java.text.Collator
import java.text.Normalizer
import java.time.LocalDate
import java.time.Month
import java.time.Period
import java.time.YearMonth
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt

// Große Schrift statt kleiner Räder, wie `Views/BigWheels.swift` am iPhone (Stefan, 28.12.2026, 17:16 und 31.12.2026, 13:33:
// Geburtsdatum und Land „in dem neuen Design"). Die Mitte ist scharf, alles andere tritt auf einem Bogen zurück.

/** Was über das Ende des Rades hinausgeht, bekommt das Blatt darunter nicht: sonst zöge man es beim Drehen zu. */
private object Hold : NestedScrollConnection {
    override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset = available
    override suspend fun onPostFling(consumed: Velocity, available: Velocity): Velocity = available
}

/** Stand des Rades in Einträgen: 2.5 heißt, es steht zwischen dem dritten und dem vierten. */
private fun LazyListState.spot(step: Float): Float = firstVisibleItemIndex + firstVisibleItemScrollOffset / step

/** Dreht der Finger (oder läuft das Rad davon noch aus), bestimmt das Rad die Auswahl, sonst umgekehrt. */
@Composable
private fun <T : Any> WheelDrive(state: LazyListState, ids: List<T>, at: T, step: Float, onAt: (T) -> Unit) {
    val haptic = LocalHapticFeedback.current
    val now by rememberUpdatedState(at)
    val tell by rememberUpdatedState(onAt)
    var own by remember { mutableStateOf(false) }
    LaunchedEffect(state, ids, step) {
        snapshotFlow { state.spot(step).roundToInt() to state.isScrollInProgress }.distinctUntilChanged().collect { (i, _) ->
            val id = ids.getOrNull(i)
            if (id != null && id != now && !own && state.isScrollInProgress) {
                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                tell(id)
            }
        }
    }
    LaunchedEffect(at, ids) {
        val i = ids.indexOf(at)
        if (i >= 0 && !state.isScrollInProgress && state.spot(step) != i.toFloat()) {
            own = true
            try {
                state.animateScrollToItem(i)
            } finally {
                own = false
            }
        }
    }
}

/** Große Wörter auf einem Bogen. [name] ist, was gewählt wird, [say] sagt den Eintrag an. Ein Tipp auf einen Nachbarn holt ihn in die Mitte. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun <T : Any> BigWheel(
    ids: List<T>,
    at: T,
    onAt: (T) -> Unit,
    name: String,
    say: (T) -> String,
    modifier: Modifier = Modifier,
    rowHeight: Dp = 64.dp,
    height: Dp = 384.dp,
    /** Wie weit die Nachbarn zurücktreten und wie stark sie sich neigen. */
    bow: Dp = 12.dp,
    tilt: Float = 0f,
    /** Pfeil vor der Mitte; er neigt sich dorthin, wo es hingeht. */
    arrow: Boolean = false,
    lead: Dp = 38.dp,
    onTap: ((T) -> Unit)? = null,
    row: @Composable (T) -> Unit,
) {
    val density = LocalDensity.current
    val step = with(density) { rowHeight.roundToPx() }.toFloat()
    val back = with(density) { bow.toPx() }
    val soft = with(density) { 1.3.dp.toPx() }
    val calm = isCalm()
    val state = rememberLazyListState(ids.indexOf(at).coerceAtLeast(0))
    WheelDrive(state, ids, at, step, onAt)
    val index = ids.indexOf(at).coerceAtLeast(0)
    val spoken = say(at)
    Box(
        modifier.height(height).nestedScroll(Hold).clearAndSetSemantics {
            contentDescription = name
            stateDescription = spoken
            progressBarRangeInfo = ProgressBarRangeInfo(index.toFloat(), 0f..(ids.size - 1).coerceAtLeast(1).toFloat(), (ids.size - 2).coerceAtLeast(0))
            setProgress { v ->
                ids.getOrNull(v.roundToInt())?.let { onAt(it); true } ?: false
            }
        },
        contentAlignment = Alignment.CenterStart,
    ) {
        LazyColumn(
            state = state,
            flingBehavior = rememberSnapFlingBehavior(state),
            contentPadding = PaddingValues(vertical = (height - rowHeight) / 2),
            // Oben und unten läuft es weich aus statt an einer Kante abzuschneiden.
            modifier = Modifier.fillMaxSize().graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }.drawWithContent {
                drawContent()
                drawRect(Brush.verticalGradient(0f to Color.Transparent, 0.14f to Color.Black, 0.86f to Color.Black, 1f to Color.Transparent), blendMode = BlendMode.DstIn)
            },
        ) {
            items(ids.size) { i ->
                Box(
                    Modifier.fillMaxWidth().height(rowHeight)
                        .clickable(remember { MutableInteractionSource() }, null, role = Role.Button) {
                            ids.getOrNull(i)?.let { id ->
                                onAt(id)
                                onTap?.invoke(id)
                            }
                        }
                        .padding(start = lead)
                        .graphicsLayer {
                            val d = i - state.spot(step)
                            val far = abs(d).coerceAtMost(4f)
                            transformOrigin = TransformOrigin(0f, 0.5f)
                            scaleX = 1f - far * 0.07f
                            scaleY = 1f - far * 0.07f
                            rotationZ = if (calm) 0f else d.coerceIn(-3f, 3f) * tilt
                            translationX = -far * far * back * 0.32f
                            alpha = (1f - far * 0.34f).coerceIn(0f, 1f)
                            val blur = if (calm) 0f else (far - 0.8f).coerceAtLeast(0f) * soft
                            renderEffect = if (Build.VERSION.SDK_INT >= 31 && blur > 0.5f) BlurEffect(blur, blur, TileMode.Decal) else null
                        },
                    contentAlignment = Alignment.CenterStart,
                ) { ids.getOrNull(i)?.let { row(it) } }
            }
        }
        if (arrow) Icon(
            Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null, tint = Schifta.colors.ink,
            modifier = Modifier.size(22.dp).graphicsLayer {
                val at0 = state.spot(step)
                rotationZ = (at0 - at0.roundToInt()) * 46f
            },
        )
    }
}

/** Schrift in fester Größe: im Rad zählt der Platz, nicht die Schriftgröße des Geräts. */
@Composable
private fun wheelType(size: Dp, tight: Double): TextStyle {
    val sp = with(LocalDensity.current) { size.toSp() }
    return MaterialTheme.typography.displayLarge.copy(fontSize = sp, lineHeight = sp * 1.18f, letterSpacing = tight.em, fontFeatureSettings = "tnum")
}

/** Eine Zeile, die nie abgeschnitten wird: passt das Wort nicht, wird es sofort in passender Größe gesetzt. */
@Composable
fun FitLine(text: String, style: TextStyle, color: Color, modifier: Modifier = Modifier, least: Float = 0.42f) {
    val measurer = rememberTextMeasurer()
    BoxWithConstraints(modifier) {
        val room = constraints.maxWidth
        val k = remember(text, style, room) {
            val wide = measurer.measure(text, style, softWrap = false, maxLines = 1).size.width
            if (wide <= room || wide == 0) 1f else (room / wide.toFloat() * 0.985f).coerceAtLeast(least)
        }
        Text(text, style = style.copy(fontSize = style.fontSize * k, lineHeight = style.lineHeight * k), color = color, maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis)
    }
}

// ── Geburtsdatum ────────────────────────────────────────────────

private enum class Part { DAY, MONTH, YEAR }

/** Geburtsdatum mit großen Rädern: links Tag, Monat, Jahr, rechts das Rad zum gewählten Teil. [day] ist „1990-05-12" oder leer. */
@Composable
fun BirthSheet(day: String, onDismiss: () -> Unit, onDone: (String) -> Unit) {
    val locale = appLocale()
    val today = Fmt.today()
    val start = remember { Fmt.parseDay(day) }
    // Reihenfolge wie in der Sprache der App: Tag, Monat, Jahr oder Monat zuerst.
    val order = remember(locale) {
        val p = DateFormat.getBestDateTimePattern(locale, "dMMMy")
        fun spot(vararg c: Char) = p.indexOfFirst { it in c }.let { if (it < 0) p.length else it }
        listOf(Part.DAY to spot('d'), Part.MONTH to spot('M', 'L'), Part.YEAR to spot('y')).sortedBy { it.second }.map { it.first }
    }
    var d by rememberSaveable { mutableIntStateOf(start?.dayOfMonth ?: 1) }
    var m by rememberSaveable { mutableIntStateOf(start?.monthValue ?: 1) }
    var y by rememberSaveable { mutableIntStateOf((start?.year ?: (today.year - 30)).coerceIn(today.year - 100, today.year)) }
    var part by rememberSaveable { mutableStateOf(order.first()) }
    // Schon angesehen: solange etwas fehlt, führt die Taste zum nächsten Teil.
    var seen by rememberSaveable { mutableIntStateOf(if (start != null) 7 else 1 shl order.first().ordinal) }
    val missing = order.firstOrNull { seen and (1 shl it.ordinal) == 0 }
    val days = YearMonth.of(y, m).lengthOfMonth()
    val date = LocalDate.of(y, m, d.coerceAtMost(days))
    val age = if (date.isAfter(today)) null else Period.between(date, today).years
    val months = remember(locale) { Month.entries.map { it.getDisplayName(java.time.format.TextStyle.SHORT_STANDALONE, locale).trimEnd('.').replaceFirstChar { x -> x.titlecase(locale) } } }
    val show: (Part) -> Unit = {
        seen = seen or (1 shl it.ordinal)
        part = it
    }
    val names = mapOf(Part.DAY to stringResource(R.string.wheel_day), Part.MONTH to stringResource(R.string.wheel_month), Part.YEAR to stringResource(R.string.wheel_year))
    val word: (Part) -> String = { if (it == Part.DAY) "${date.dayOfMonth}" else if (it == Part.MONTH) months[m - 1] else "$y" }

    SchiftaSheet(onDismiss = onDismiss, title = stringResource(R.string.wheel_birth), foot = {
        PrimaryButton(
            stringResource(if (missing == null) R.string.wheel_take else R.string.wheel_next),
            { if (missing != null) show(missing) else onDone(Fmt.dayKey(date)) },
            enabled = missing != null || age != null,
        )
    }) {
        val c = Schifta.colors
        Row(Modifier.fillMaxWidth().height(348.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                order.forEach { p ->
                    val label = names.getValue(p) + ", " + word(p)
                    Box(
                        Modifier.fillMaxWidth().height(76.dp).clickable(remember { MutableInteractionSource() }, null, role = Role.Tab) { show(p) }
                            .clearAndSetSemantics { contentDescription = label; selected = part == p },
                        contentAlignment = Alignment.CenterStart,
                    ) { FitLine(word(p), wheelType(60.dp, -0.04), if (part == p) c.ink else c.faint.copy(alpha = 0.55f)) }
                }
                Text(
                    if (age == null) stringResource(R.string.wheel_future) else if (age == 1) stringResource(R.string.wheel_age_one) else stringResource(R.string.wheel_age, age),
                    style = MaterialTheme.typography.bodyLarge, color = if (age == null) c.danger else c.soft, modifier = Modifier.padding(top = 8.dp),
                )
            }
            Box(Modifier.width(150.dp)) {
                AnimatedContent(part, transitionSpec = { fadeIn(tween(180)) togetherWith fadeOut(tween(120)) }, label = "rad") { p ->
                    val ids = when (p) {
                        Part.DAY -> remember(days) { (1..days).toList() }
                        Part.MONTH -> remember { (1..12).toList() }
                        Part.YEAR -> remember { ((today.year - 100)..today.year).toList() }
                    }
                    val at = when (p) { Part.DAY -> date.dayOfMonth; Part.MONTH -> m; Part.YEAR -> y }
                    val say: (Int) -> String = { if (p == Part.MONTH) months[it - 1] else "$it" }
                    BigWheel(
                        ids, at,
                        onAt = {
                            when (p) { Part.DAY -> { d = it }; Part.MONTH -> { m = it }; Part.YEAR -> { y = it } }
                        },
                        name = names.getValue(p), say = say, modifier = Modifier.fillMaxWidth(), rowHeight = 58.dp, height = 348.dp, tilt = 5f,
                    ) { FitLine(say(it), wheelType(36.dp, -0.03), c.ink) }
                }
            }
        }
    }
}

// ── Land der Welt ───────────────────────────────────────────────

object WorldPlace {
    /** Kürzel ohne Bewohner. */
    private val out = setOf("AQ", "BV", "GS", "HM", "IO", "TF", "UM")
    val codes: List<String> = (Locale.getISOCountries().filter { it !in out } + "XK").distinct()
    fun name(code: String, locale: Locale): String = runCatching { Locale.Builder().setRegion(code).build().getDisplayCountry(locale) }.getOrNull()?.takeIf { it.isNotBlank() } ?: code
    /** So steht es in den Unterlagen: immer deutsch. */
    fun german(code: String): String = name(code, Locale.GERMANY)
    fun codeOf(text: String, locale: Locale): String? {
        val t = text.trim()
        return if (t.isEmpty()) null else codes.firstOrNull { german(it).equals(t, ignoreCase = true) || name(it, locale).equals(t, ignoreCase = true) }
    }
    fun flag(code: String): String = code.uppercase(Locale.ROOT).map { String(Character.toChars(0x1F1E6 + (it - 'A'))) }.joinToString("")
}

private fun plain(text: String): String = Normalizer.normalize(text, Normalizer.Form.NFD).replace(Regex("\\p{Mn}+"), "").lowercase()

/** Jedes Land zum Drehen, mit Suche. [country] und die Antwort sind der deutsche Name, wie er in den Unterlagen steht. */
@Composable
fun CountrySheet(title: String, country: String, onDismiss: () -> Unit, onDone: (String) -> Unit) {
    val locale = appLocale()
    val focus = LocalFocusManager.current
    val all = remember(locale) {
        val order = Collator.getInstance(locale)
        WorldPlace.codes.map { it to WorldPlace.name(it, locale) }.sortedWith { a, b -> order.compare(a.second, b.second) }
    }
    val names = remember(all) { all.toMap() }
    var at by rememberSaveable { mutableStateOf(WorldPlace.codeOf(country, locale) ?: "DE") }
    var query by rememberSaveable { mutableStateOf("") }
    val found = remember(all, query) {
        val q = plain(query.trim())
        if (q.isEmpty()) all.map { it.first } else {
            val (starts, rest) = all.partition { plain(it.second).startsWith(q) }
            (starts + rest.filter { plain(it.second).contains(q) }).map { it.first }
        }
    }
    val done: () -> Unit = { onDone(if (found.isEmpty()) query.trim() else WorldPlace.german(at)) }
    SchiftaSheet(onDismiss = onDismiss, title = title, foot = {
        PrimaryButton(if (found.isEmpty()) stringResource(R.string.wheel_own, query.trim()) else stringResource(R.string.wheel_take), done)
    }) {
        val c = Schifta.colors
        SchiftaField(
            query,
            { text ->
                query = text.take(60)
                val q = plain(query.trim())
                if (q.isNotEmpty()) (all.firstOrNull { plain(it.second).startsWith(q) } ?: all.firstOrNull { plain(it.second).contains(q) })?.let { at = it.first }
            },
            stringResource(R.string.wheel_search), keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done), keyboardActions = KeyboardActions(onDone = { focus.clearFocus() }),
        )
        VSpace(8.dp)
        Box(Modifier.fillMaxWidth().height(330.dp), contentAlignment = Alignment.Center) {
            if (found.isEmpty()) Text(stringResource(R.string.wheel_unknown), style = MaterialTheme.typography.bodyLarge, color = c.soft, textAlign = TextAlign.Center)
            else key(query) {
                BigWheel(found, if (at in found) at else found.first(), { at = it }, name = title, say = { names[it] ?: it }, modifier = Modifier.fillMaxWidth(), rowHeight = 66.dp, height = 330.dp, arrow = true) { code ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        RoundFlag(code, 42.dp)
                        Spacer(Modifier.width(14.dp))
                        FitLine(names[code] ?: code, wheelType(33.dp, -0.03), c.ink, Modifier.weight(1f))
                    }
                }
            }
        }
    }
}

/** Runde Flagge. Deutschland, Österreich und Schweiz flach gezeichnet, alle anderen aus der Schrift des Geräts. */
@Composable
fun RoundFlag(code: String, size: Dp, modifier: Modifier = Modifier) {
    val stripes = LandTones.of(code)
    Box(modifier.size(size).clip(CircleShape).border(1.dp, Color.Black.copy(alpha = 0.08f), CircleShape), contentAlignment = Alignment.Center) {
        if (stripes != null) LandDisc(stripes)
        else if (code == "CH") Canvas(Modifier.fillMaxSize()) {
            val w = this.size.width
            drawRect(Color(0xFFC8313D))
            drawRect(Color(0xFFFAFAFA), Offset(w * 0.22f, w * 0.41f), Size(w * 0.56f, w * 0.18f))
            drawRect(Color(0xFFFAFAFA), Offset(w * 0.41f, w * 0.22f), Size(w * 0.18f, w * 0.56f))
        } else {
            val sp = with(LocalDensity.current) { (size * 1.5f).toSp() }
            Text(WorldPlace.flag(code), style = TextStyle(fontSize = sp, lineHeight = sp), maxLines = 1, softWrap = false, modifier = Modifier.wrapContentSize(unbounded = true).clearAndSetSemantics { })
        }
    }
}

/** Streifen von oben nach unten. */
@Composable
private fun LandDisc(stripes: List<Pair<Color, Int>>) = Canvas(Modifier.fillMaxSize()) {
    val sum = stripes.sumOf { it.second }.coerceAtLeast(1)
    var top = 0f
    stripes.forEach { (tone, part) ->
        val high = size.height * part / sum
        // Einen halben Punkt überlappen, damit zwischen den Streifen kein Spalt steht.
        drawRect(tone, Offset(0f, top), Size(size.width, high + 0.5f))
        top += high
    }
}

/** Landesfarben ohne Wappen, dazu die Hauptstadt. Dieselben Werte wie `LandTones` am iPhone. */
private object LandTones {
    private val ink = mapOf(
        's' to Color(0xFF1F1F1F), 'r' to Color(0xFFC8313D), 'g' to Color(0xFFF2C230), 'w' to Color(0xFFFAFAFA), 'b' to Color(0xFF2C6FC4),
        'h' to Color(0xFF6FB4E8), 'n' to Color(0xFF2E8B57), 'a' to Color(0xFF9AA0A8),
    )

    /** Ein Buchstabe je Streifen, doppelt heißt doppelt so breit. */
    private val map = mapOf(
        "DE" to "srg", "AT" to "rwr",
        "DE-BW" to "sg", "DE-BY" to "wh", "DE-BY-N" to "wh", "DE-BY-A" to "wh", "DE-BE" to "rwwwr", "DE-BB" to "rw", "DE-HB" to "rwrwrwrw", "DE-HH" to "wr", "DE-HE" to "rw", "DE-MV" to "bbbbwwwgwwwrrrr", "DE-NI" to "srg", "DE-NW" to "nwr",
        "DE-RP" to "srg", "DE-SL" to "srg", "DE-SN" to "wn", "DE-ST" to "gs", "DE-SH" to "bwr", "DE-TH" to "wr",
        "AT-1" to "rg", "AT-2" to "grw", "AT-3" to "bg", "AT-4" to "wr", "AT-5" to "rw", "AT-6" to "wn", "AT-7" to "wr", "AT-8" to "rw", "AT-9" to "rw",
        "CH-AG" to "sb", "CH-AI" to "ws", "CH-AR" to "ws", "CH-BE" to "rs", "CH-BL" to "wr", "CH-BS" to "ws", "CH-FR" to "sw", "CH-GE" to "gr", "CH-GL" to "rsw", "CH-GR" to "awb", "CH-JU" to "wr", "CH-LU" to "bw",
        "CH-NE" to "nwr", "CH-NW" to "rw", "CH-OW" to "rw", "CH-SG" to "nw", "CH-SH" to "ns", "CH-SO" to "rw", "CH-SZ" to "r", "CH-TG" to "nw", "CH-TI" to "rb", "CH-UR" to "gs", "CH-VD" to "wn", "CH-VS" to "wr",
        "CH-ZG" to "wbw", "CH-ZH" to "bw",
    )

    fun of(key: String): List<Pair<Color, Int>>? {
        val s = map[key] ?: return null
        val out = mutableListOf<Pair<Char, Int>>()
        s.forEach { ch -> if (out.lastOrNull()?.first == ch) out[out.lastIndex] = ch to out.last().second + 1 else out.add(ch to 1) }
        return out.map { (ink[it.first] ?: Color.Gray) to it.second }
    }

    private val capitals = mapOf(
        "DE-BW" to "Stuttgart", "DE-BY" to "München", "DE-BB" to "Potsdam", "DE-HE" to "Wiesbaden", "DE-MV" to "Schwerin", "DE-NI" to "Hannover", "DE-NW" to "Düsseldorf", "DE-RP" to "Mainz",
        "DE-SL" to "Saarbrücken", "DE-SN" to "Dresden", "DE-ST" to "Magdeburg", "DE-SH" to "Kiel", "DE-TH" to "Erfurt",
        "AT-1" to "Eisenstadt", "AT-2" to "Klagenfurt", "AT-3" to "St. Pölten", "AT-4" to "Linz", "AT-5" to "Salzburg", "AT-6" to "Graz", "AT-7" to "Innsbruck", "AT-8" to "Bregenz",
        "CH-AG" to "Aarau", "CH-AI" to "Appenzell", "CH-AR" to "Herisau", "CH-BE" to "Bern", "CH-BL" to "Liestal", "CH-BS" to "Basel", "CH-FR" to "Freiburg", "CH-GE" to "Genf", "CH-GL" to "Glarus", "CH-GR" to "Chur",
        "CH-JU" to "Delsberg", "CH-LU" to "Luzern", "CH-NE" to "Neuenburg", "CH-NW" to "Stans", "CH-OW" to "Sarnen", "CH-SG" to "St. Gallen", "CH-SH" to "Schaffhausen", "CH-SO" to "Solothurn", "CH-SZ" to "Schwyz",
        "CH-TG" to "Frauenfeld", "CH-TI" to "Bellinzona", "CH-UR" to "Altdorf", "CH-VD" to "Lausanne", "CH-VS" to "Sitten", "CH-ZG" to "Zug", "CH-ZH" to "Zürich",
    )

    /** Hauptstadt; wo Stadt und Land dasselbe sind, steht das statt desselben Namens noch einmal. */
    @Composable
    fun line(country: String, state: String): String {
        val key = "$country-$state"
        if (key in setOf("DE-BE", "DE-HB", "DE-HH", "AT-9")) return stringResource(R.string.wheel_city_state)
        if (key == "DE-BY-N") return stringResource(R.string.land_by_n)
        if (key == "DE-BY-A") return stringResource(R.string.land_by_a)
        val city = capitals[key] ?: return " "
        return stringResource(if (country == "CH") R.string.wheel_main_town else R.string.wheel_capital, city)
    }
}

// ── Land und Bundesland der Firma ───────────────────────────────

/** Üblicher Anfang je Land, solange niemand gewählt hat. */
private fun firstState(l: Land): String {
    val usual = when (l.id) { "DE" -> "BY"; "AT" -> "9"; else -> "ZH" }
    return (l.states.firstOrNull { it.id == usual } ?: l.states.firstOrNull())?.id.orEmpty()
}

/** Erst das Land groß zum Drehen, dann Bundesland oder Kanton auf dem Bogen. */
@Composable
fun RegionWheel(lands: List<Land>, country: String, region: String, onPick: (String, String) -> Unit) {
    val c = Schifta.colors
    val scope = rememberCoroutineScope()
    val land = lands.firstOrNull { it.id == country }
    var choosing by rememberSaveable { mutableStateOf(false) }
    var turning by rememberSaveable { mutableStateOf(country.ifBlank { lands.firstOrNull()?.id.orEmpty() }) }
    LaunchedEffect(country, region, lands) { if (land != null && land.states.none { it.id == region }) onPick(land.id, firstState(land)) }
    val take: (String) -> Unit = { id ->
        lands.firstOrNull { it.id == id }?.let { l -> if (id != country) onPick(id, firstState(l)) }
        choosing = false
    }
    if (choosing || land == null) {
        Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(stringResource(R.string.wheel_land), style = MaterialTheme.typography.bodyLarge, color = c.soft, modifier = Modifier.weight(1f))
            WheelKey(stringResource(R.string.invite_done)) { take(turning) }
        }
        if (lands.any { it.id == turning }) BigWheel(
            lands.map { it.id }, turning, { turning = it }, name = stringResource(R.string.wheel_land), say = { id -> lands.firstOrNull { it.id == id }?.name ?: id },
            modifier = Modifier.fillMaxWidth(), rowHeight = 70.dp, height = 320.dp, arrow = true,
            onTap = { id -> scope.launch { delay(320); take(id) } },
        ) { id ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                RoundFlag(id, 50.dp)
                Spacer(Modifier.width(16.dp))
                FitLine(lands.firstOrNull { it.id == id }?.name ?: id, wheelType(38.dp, -0.034), c.ink, Modifier.weight(1f))
            }
        }
        return
    }
    val place = land.states.firstOrNull { it.id == region }
    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
        RoundFlag(land.id, 44.dp)
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(stringResource(R.string.wheel_land), style = MaterialTheme.typography.bodySmall, color = c.soft)
            Text(land.name, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (lands.size > 1) WheelKey(stringResource(R.string.wheel_change)) { turning = land.id; choosing = true }
    }
    Text(land.stateWord, style = MaterialTheme.typography.bodyLarge, color = c.soft, modifier = Modifier.padding(top = 20.dp))
    FitLine(place?.name ?: " ", wheelType(44.dp, -0.036), c.ink, Modifier.fillMaxWidth())
    Text(LandTones.line(land.id, region), style = MaterialTheme.typography.bodyLarge, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
    if (place != null) key(land.id) { StateDial(land, region) { onPick(land.id, it) } }
}

@Composable
private fun WheelKey(text: String, onClick: () -> Unit) {
    val c = Schifta.colors
    Box(Modifier.clip(CircleShape).background(c.fill).clickable(role = Role.Button, onClick = onClick).heightIn(min = 40.dp).padding(horizontal = 16.dp), contentAlignment = Alignment.Center) {
        Text(text, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1)
    }
}

/** Runde Landesfarben auf einem Bogen, darunter eine Skala, die mitläuft. Die Mitte zählt. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun StateDial(land: Land, at: String, onAt: (String) -> Unit) {
    val c = Schifta.colors
    val ids = remember(land) { land.states.map { it.id } }
    val gap = 118.dp
    val step = with(LocalDensity.current) { gap.roundToPx() }.toFloat()
    val state = rememberLazyListState(ids.indexOf(at).coerceAtLeast(0))
    WheelDrive(state, ids, at, step, onAt)
    val index = ids.indexOf(at).coerceAtLeast(0)
    val spoken = land.states.firstOrNull { it.id == at }?.name.orEmpty()
    // Der Bogen läuft in jeder Sprache von links nach rechts.
    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
        Column(
            Modifier.fillMaxWidth().padding(top = 14.dp).nestedScroll(Hold).clearAndSetSemantics {
                contentDescription = land.stateWord
                stateDescription = spoken
                progressBarRangeInfo = ProgressBarRangeInfo(index.toFloat(), 0f..(ids.size - 1).coerceAtLeast(1).toFloat(), (ids.size - 2).coerceAtLeast(0))
                setProgress { v -> ids.getOrNull(v.roundToInt())?.let { onAt(it); true } ?: false }
            },
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Box(Modifier.width(3.dp).height(20.dp).clip(CircleShape).background(c.ink))
            BoxWithConstraints(Modifier.fillMaxWidth().height(182.dp)) {
                LazyRow(
                    state = state, flingBehavior = rememberSnapFlingBehavior(state),
                    contentPadding = PaddingValues(horizontal = ((maxWidth - gap) / 2).coerceAtLeast(0.dp)), modifier = Modifier.fillMaxSize(),
                ) {
                    items(ids.size) { i ->
                        val s = land.states[i]
                        Column(
                            Modifier.width(gap).padding(top = 10.dp).clickable(remember { MutableInteractionSource() }, null, role = Role.Button) { onAt(s.id) }.graphicsLayer {
                                val d = i - state.spot(step)
                                val far = abs(d).coerceAtMost(2.4f)
                                val k = 1f - far.coerceAtMost(1f) * 0.2f
                                scaleX = k
                                scaleY = k
                                rotationZ = d.coerceIn(-2.4f, 2.4f) * 7f
                                translationY = far * far * 15.dp.toPx()
                                alpha = 1f - far.coerceAtMost(1.6f) * 0.42f
                            },
                            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Box(Modifier.size(100.dp).clip(CircleShape).background(c.fill).border(1.dp, Color.Black.copy(alpha = 0.08f), CircleShape)) { LandTones.of(land.id + "-" + s.id)?.let { LandDisc(it) } }
                            // In der Mitte steht der Name schon groß oben: dort blendet er aus.
                            Text(
                                s.name, style = MaterialTheme.typography.labelMedium, color = c.ink, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.width(gap - 6.dp).height(40.dp).graphicsLayer { alpha = (abs(i - state.spot(step)) * 2f - 0.6f).coerceIn(0f, 1f) },
                            )
                        }
                    }
                }
            }
            Canvas(Modifier.fillMaxWidth().height(44.dp)) {
                val now = state.spot(step) * step
                val mid = size.width / 2
                val tick = step / 6f
                val two = 2.dp.toPx()
                for (k in 0..((ids.size - 1).coerceAtLeast(0) * 6)) {
                    val x = mid + k * tick - now
                    if (x <= 0f || x >= size.width) continue
                    val main = k % 6 == 0
                    val high = (if (main) 24.dp else 12.dp).toPx()
                    val near = 1f - abs(x - mid) / mid
                    drawRoundRect(c.ink.copy(alpha = (if (main) 0.5f else 0.26f) * near), Offset(x - two / 2, (size.height - high) / 2), Size(two, high), CornerRadius(two / 2))
                }
                val three = 3.dp.toPx()
                drawRoundRect(c.ink, Offset(mid - three / 2, 0f), Size(three, size.height), CornerRadius(three / 2))
            }
        }
    }
}
