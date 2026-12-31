package de.schifta.app.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.schifta.app.ui.theme.Schifta
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Ein Weg von einer leeren Seite aus: was man hier tun kann und was der Tipp öffnet. */
class NelloWay(val title: String, val go: () -> Unit)

/**
 * Leere Seite nur mit Nello (Stefan, 31.12.2026, 22:55 und 23:04: „überall nur noch Nello"). Kein Zeichen, kein Kasten. Ein Weg: groß neben der
 * Kugel, darüber klein, was fehlt. Mehrere Wege: ein Rad um die Kugel ([WayWheel]). Kein Weg: Titel und Satz. Vorbild iPhone, NelloEmpty.swift.
 */
@Composable
fun NelloEmpty(title: String, modifier: Modifier = Modifier, text: String? = null, ways: List<NelloWay> = emptyList()) {
    val c = Schifta.colors
    if (ways.size > 1) return WayWheel(title, ways, modifier)
    val way = ways.firstOrNull()
    Box(modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        Row(
            if (way == null) Modifier else Modifier.clickable(remember { MutableInteractionSource() }, indication = null, role = Role.Button) { way.go() },
            horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically,
        ) {
            NelloOrb(62.dp)
            Column(Modifier.weight(1f, fill = false)) {
                if (way == null) {
                    Text(title, style = big(24), color = c.ink)
                    if (!text.isNullOrBlank()) Text(text, style = MaterialTheme.typography.bodyLarge, color = c.soft, modifier = Modifier.padding(top = 4.dp))
                } else {
                    Text(title, fontSize = 16.sp, fontWeight = FontWeight.Medium, color = c.soft)
                    OneLine(way.title, big(29), c.ink)
                }
            }
        }
    }
}

@Composable
private fun big(size: Int): TextStyle = MaterialTheme.typography.headlineMedium.copy(
    fontSize = size.sp, lineHeight = (size * 1.2f).sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-size * 0.03f).sp,
)

/**
 * Die Wege als Rad um Nello (Stefan, 31.12.2026, 23:03: „die Auswahl immer mittig, eine Kurve nach außen bei der Auswahl und verblassend nach
 * oben und unten"). Ab drei Wegen dreht es endlos. Ein Tipp öffnet den Weg; steht er noch nicht in der Mitte, rollt er erst dorthin.
 */
@Composable
private fun WayWheel(title: String, ways: List<NelloWay>, modifier: Modifier) {
    val c = Schifta.colors
    val calm = isCalm()
    val scope = rememberCoroutineScope()
    val count = ways.size
    val endless = count > 2
    val ids = remember(count) { List(if (endless) count * 60 else count) { it } }
    val start = if (endless) count * 30 else 0
    var at by remember(count) { mutableIntStateOf(if (calm) start else start + (if (endless) 2 else 1)) }
    var turning by remember { mutableStateOf(false) }
    // Beim Öffnen rollt das Rad einmal in seine Mitte: so sieht man, dass es sich drehen lässt.
    LaunchedEffect(count) {
        delay(420)
        at = start
    }
    LaunchedEffect(at) {
        turning = true
        delay(700)
        turning = false
    }
    val open: (Int) -> Unit = { i ->
        val far = at != i
        at = i
        scope.launch {
            if (far) delay(360)
            ways[i % count].go()
        }
    }
    val style = big(30)
    val measure = rememberTextMeasurer()
    val row = 60.dp
    // Nur so viele Nachbarn, dass nie derselbe Weg zweimal zu sehen ist.
    val height = row * (if (count > 4) 5.2f else 3.5f)
    Column(modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        BoxWithConstraints(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            // So breit wie der längste Weg: Kugel und Wort stehen zusammen mittig auf der Seite.
            val widest = with(LocalDensity.current) { ways.maxOf { measure.measure(it.title, style, maxLines = 1).size.width }.toDp() } + 88.dp
            Box(Modifier.width(widest.coerceAtMost(maxWidth)), contentAlignment = Alignment.CenterStart) {
                var stood by remember { mutableIntStateOf(at) }
                LaunchedEffect(at) { stood = at }
                BigWheel(
                    ids = ids, at = at, onAt = { at = it }, name = title, say = { ways[it % count].title }, modifier = Modifier.fillMaxWidth(),
                    rowHeight = row, height = height, bow = 46.dp, tilt = 5f, lead = 82.dp,
                    onTap = { i ->
                        val far = stood != i
                        scope.launch {
                            if (far) delay(360)
                            ways[i % count].go()
                        }
                    },
                ) { i -> OneLine(ways[i % count].title, style, c.ink) }
                Box(Modifier.clickable(remember { MutableInteractionSource() }, indication = null, role = Role.Button) { open(at) }) {
                    NelloOrb(62.dp, mode = if (turning) OrbMode.SEARCHING else OrbMode.IDLE)
                }
            }
        }
        Text(title, style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(top = 18.dp))
    }
}
