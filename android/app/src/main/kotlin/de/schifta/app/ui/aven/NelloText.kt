package de.schifta.app.ui.aven

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.cardGround

/**
 * Nellos Antworten lesbar machen (Stefan, 28.12.2026, 13:21): Das Sprachmodell schreibt Fettdruck, Listen und kleine Tabellen als Markdown.
 * Dieselben Regeln wie im Web (`lib/ai/md.ts`) und auf dem iPhone (`NelloText.swift`).
 */
object NelloText {
    sealed interface Block
    data class Body(val text: AnnotatedString, val head: Boolean = false) : Block
    data class Item(val mark: String, val inner: Boolean, val text: AnnotatedString) : Block
    data class Table(val rows: List<List<AnnotatedString>>) : Block

    private val INLINE = Regex("""\*\*(.+?)\*\*|__(.+?)__|`([^`]+)`|\[([^\]]+)]\(https?://[^\s)]+\)|(?<![*\w])\*([^*\s][^*]*?)\*(?![*\w])""")
    private val RULE = Regex("""^([-*_])\1{2,}$""")
    private val SPLIT = Regex("""^\s*\|?[\s:|-]+\|?\s*$""")
    private val HEAD = Regex("""^#{1,6}\s+(.+?)\s*#*$""")
    private val ITEM = Regex("""^(\s*)(?:([-*•])|(\d{1,3})[.)](?!\s+(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\b))\s+(.+)$""")

    private fun spans(s: String): AnnotatedString = buildAnnotatedString {
        var at = 0
        for (m in INLINE.findAll(s)) {
            append(s.substring(at, m.range.first))
            val g = m.groupValues
            val bold = g[1].ifEmpty { g[2] }
            if (bold.isNotEmpty()) withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(bold) } else append(g[3].ifEmpty { g[4].ifEmpty { g[5] } })
            at = m.range.last + 1
        }
        append(s.substring(at))
    }

    private fun isRow(s: String) = s.length > 1 && s.startsWith("|") && s.endsWith("|")
    private fun cells(s: String) = s.trim().trim('|').split("|").map { spans(it.trim()) }

    fun blocks(text: String): List<Block> {
        val out = mutableListOf<Block>()
        val lines = text.replace("\r", "").split("\n")
        var open = false
        var i = 0
        while (i < lines.size) {
            val raw = lines[i++]
            val l = raw.trim()
            if (l.isEmpty() || l.startsWith("```") || RULE.matches(l)) {
                open = false
                continue
            }
            if (isRow(l) && i < lines.size && lines[i].contains("-") && SPLIT.matches(lines[i])) {
                val rows = mutableListOf(cells(l))
                i++
                while (i < lines.size && isRow(lines[i].trim())) rows += cells(lines[i++])
                out += Table(rows)
                open = false
                continue
            }
            val head = HEAD.find(l)
            val item = ITEM.find(raw)
            val last = out.lastOrNull()
            when {
                head != null -> out += Body(spans(head.groupValues[1]), head = true)
                item != null -> out += Item(item.groupValues[3].let { if (it.isEmpty()) "" else "$it." }, item.groupValues[1].length >= 2, spans(item.groupValues[4]))
                open && last is Body -> out[out.size - 1] = Body(last.text + AnnotatedString("\n") + spans(l))
                else -> out += Body(spans(l))
            }
            open = head == null && item == null
        }
        return out
    }

    /** Die Antwort als reiner Text: zum Kopieren und Vorlesen. */
    fun plain(text: String): String = blocks(text).joinToString("\n") { b ->
        when (b) {
            is Body -> b.text.text
            is Item -> (if (b.inner) "   " else "") + b.mark.ifEmpty { "•" } + " " + b.text.text
            is Table -> b.rows.joinToString("\n") { r -> r.joinToString(", ") { it.text } }
        }
    }
}

/** Die Antwort frei auf der Seite. */
@Composable
fun NelloAnswerText(text: String, modifier: Modifier = Modifier) {
    val c = Schifta.colors
    val blocks = remember(text) { NelloText.blocks(text) }
    val type = MaterialTheme.typography
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(9.dp)) {
        blocks.forEach { b ->
            when (b) {
                is NelloText.Body -> Text(b.text, style = if (b.head) type.titleMedium else type.bodyLarge, color = c.ink)
                is NelloText.Item -> Row(Modifier.padding(start = if (b.inner) 20.dp else 2.dp)) {
                    if (b.mark.isEmpty()) Box(Modifier.offset(y = 9.dp).size(6.dp).clip(CircleShape).background(c.live)) else Text(b.mark, style = type.titleMedium, color = c.soft)
                    Text(b.text, style = type.bodyLarge, color = c.ink, modifier = Modifier.padding(start = if (b.mark.isEmpty()) 12.dp else 8.dp))
                }
                is NelloText.Table -> Row(Modifier.fillMaxWidth().cardGround(RoundedCornerShape(22.dp)).horizontalScroll(rememberScrollState()).padding(16.dp), horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                    repeat(b.rows.maxOf { it.size }) { col ->
                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            b.rows.forEachIndexed { r, row ->
                                Text(row.getOrNull(col) ?: AnnotatedString(""), style = if (r == 0) type.labelMedium else if (col == 0) type.titleSmall else type.bodyMedium, color = if (r == 0) c.soft else c.ink, maxLines = 1)
                            }
                        }
                    }
                }
            }
        }
    }
}
