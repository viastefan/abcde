package de.schifta.app.ui.aven

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.ui.theme.PlanGround
import de.schifta.app.ui.theme.Schifta

/** Reicht der Tarif [have] für etwas, das ab [need] geht? */
fun planCovers(have: String?, need: String): Boolean = have == "ultra" || have == need

private val WALL = Regex("""(?i)\b(ab|from|od|с)\b( dem| the)?( tarif| plan| planu| тарифа)? ?(plus|ultra)\b""")

/** Sagt die Antwort „geht erst ab Plus", ohne dass der Server die Karte mitschickt? Nur dieser feste Wortlaut zählt. */
fun planWall(answer: String, have: String?): String? {
    val need = WALL.find(answer)?.let { if (it.value.lowercase().endsWith("ultra")) "ultra" else "team" } ?: return null
    return need.takeIf { !planCovers(have, it) }
}

/**
 * Nello kann es, der Tarif noch nicht: dann stehen die Tarife gleich im Chat, farbig wie auf dem iPhone (`PlanChat.swift`, Stefan,
 * 31.12.2026, 12:04). Auf Android wird nichts gebucht und kein Preis gezeigt (android/STORE.md, Abschnitt „Preise"): die Karten sagen
 * nur, was dazukommt. Darum sind sie auch keine Tasten.
 */
@Composable
fun PlanChatCards(need: String, have: String?) {
    val shown = if (have == "team" || need == "ultra") listOf("ultra") else listOf("team", "ultra")
    Column {
        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            shown.forEach { id ->
                Box(Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(26.dp)).semantics(mergeDescendants = true) {}) {
                    PlanGround(id, Modifier.matchParentSize())
                    Column(Modifier.heightIn(min = 118.dp).padding(16.dp)) {
                        Text(if (id == "ultra") "Ultra" else "Plus", style = MaterialTheme.typography.headlineMedium, color = Color.White, maxLines = 1)
                        Text(
                            stringResource(if (id == "ultra") R.string.nello_plan_ultra else R.string.nello_plan_plus),
                            style = MaterialTheme.typography.bodyMedium, color = Color.White, modifier = Modifier.padding(top = 5.dp),
                        )
                    }
                }
            }
        }
        Text(stringResource(R.string.nello_plan_note), style = MaterialTheme.typography.bodySmall, color = Schifta.colors.soft, modifier = Modifier.padding(top = 10.dp))
    }
}
