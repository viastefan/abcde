package de.schifta.app.ui.components

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.ui.theme.Schifta
import kotlinx.coroutines.delay

/** Öffnet Nello mit einem fertigen Satz im Feld, geschickt wird erst mit dem Tipp. `null`: hier gibt es keinen Nello. */
val LocalNello = staticCompositionLocalOf<((String) -> Unit)?> { null }

/**
 * Eine schmale Kapsel in einer Zeile: Nello, „Sag" und ein Beispiel, das ab und zu wechselt (Stefan, 31.12.2026, 16:43: „überall bei diesen
 * leeren Seiten besser einbauen, cleaner"). Auf leeren Seiten steht sie direkt unter dem Satz (`EmptyState(say = …)`). Vorbild iPhone, AvenGate.swift.
 */
@Composable
fun NelloHint(say: List<String>, modifier: Modifier = Modifier) {
    val open = LocalNello.current ?: return
    if (say.isEmpty()) return
    val c = Schifta.colors
    val calm = isCalm()
    var at by remember(say) { mutableIntStateOf(0) }
    if (say.size > 1 && !calm) LaunchedEffect(say) {
        while (true) {
            delay(4_000)
            at++
        }
    }
    val line = say[at % say.size]
    Box(modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        Row(
            Modifier.clip(CircleShape).background(c.fill).clickable(role = Role.Button) { open(line) }.heightIn(min = 48.dp).padding(start = 10.dp, end = 17.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            NelloOrb(28.dp)
            Row(Modifier.weight(1f, fill = false), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                Text(stringResource(if (line.endsWith("?")) R.string.nello_ask_word else R.string.nello_say_word), style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.SemiBold), color = c.ink, maxLines = 1)
                AnimatedContent(line, transitionSpec = { (fadeIn() + slideInVertically { it / 2 }) togetherWith (fadeOut() + slideOutVertically { -it / 2 }) }, label = "beispiel") { text ->
                    Text(text, style = MaterialTheme.typography.bodyLarge, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            Icon(painterResource(R.drawable.ic_mic), contentDescription = null, tint = c.ink, modifier = Modifier.size(17.dp))
        }
    }
}
