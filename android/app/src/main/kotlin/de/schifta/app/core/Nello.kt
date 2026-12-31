package de.schifta.app.core

import kotlinx.serialization.Serializable
import java.time.LocalDate

// Alles, was Nello und die eigene KI (Konnektor) an Daten brauchen, wie `NelloShift.swift` und `KiLink.swift` auf dem iPhone.

/**
 * „Ich starte jetzt hier in der Praxis": aus dem Satz wird eine Schicht-Karte im Gespräch (Stefan, 28.12.2026, 15:45).
 * Nello bereitet vor, starten und beenden tut immer der Mensch mit einem Tipp. Alles bleibt auf dem Gerät, kein Sprachmodell liest mit.
 */
@Serializable
data class ShiftWish(
    /** start | pause | resume | end */
    val kind: String = "start",
    val site: String? = null,
    /** Nur am selben Tag lässt sich die Karte noch bedienen. */
    val day: String = "",
) {
    companion object {
        private val OTHER_DAY = Regex(" (morgen|übermorgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|tomorrow|jutro|завтра) ")
        private val END = Regex(" (schicht|arbeit) (jetzt |bitte )?(beenden|stoppen|fertig) | (beende|stoppe) (jetzt |bitte )?(die |meine )?(schicht|arbeit) | mache? (jetzt )?feierabend |^ (jetzt |ich mache )?feierabend (machen )?$| ich bin (jetzt |hier )?fertig | (end|stop|finish) (my |the )?shift | i m done (for today )?$| kończę( zmianę| pracę)? | (закончить|завершить) смену | я закончила? ")
        private val RESUME = Regex(" (pause (ist )?(vorbei|beenden|zu ende)|weiter gehts|weiter geht s|ich mache (jetzt )?weiter|weiterarbeiten) | (end|finish) (my )?break | back to work | koniec przerwy | (конец перерыва|продолжаю) ")
        private val PAUSE = Regex(" (ich mache (jetzt |kurz )?(eine )?pause|pause (starten|machen)|mach (jetzt |eine )?pause|starte (eine |meine )?pause) | (take|start) (a |my )?break | (robię|zaczynam) przerwę | (делаю|начинаю) перерыв ")
        private val START = Regex(" (ich (starte|beginne|fange|fang) (jetzt|hier|heute|(die |meine )?schicht|in|im|bei|an|mit der (arbeit|schicht))|schicht (jetzt |bitte )?(starten|beginnen|anfangen)|(starte|beginne) (jetzt |bitte )?(die |meine |eine )?schicht|ich bin (jetzt )?(da|vor ort|angekommen)) | i m (starting|here) | start (my |the )?shift | zaczynam( zmianę| pracę)? | (начинаю|начать смену|я на месте) ")

        /** Nur kurze Sätze über die eigene Schicht. Fragen und Sätze über andere gehen wie immer an Nello. */
        fun read(text: String, sites: List<String>, plan: List<ScheduleEntry>, today: LocalDate = Fmt.today()): ShiftWish? {
            if (text.length > 90 || '?' in text) return null
            val t = " " + text.lowercase().map { if (it.isLetterOrDigit()) it else ' ' }.joinToString("") + " "
            // Morgen oder an einem anderen Tag ist Planung, kein Start.
            if (OTHER_DAY.containsMatchIn(t)) return null
            val kind = when {
                RESUME.containsMatchIn(t) -> "resume"
                PAUSE.containsMatchIn(t) -> "pause"
                END.containsMatchIn(t) -> "end"
                START.containsMatchIn(t) -> "start"
                else -> return null
            }
            val key = Fmt.dayKey(today)
            return ShiftWish(kind, if (kind == "start") place(t, sites, plan, key) else null, key)
        }

        /** Welches Objekt ist gemeint? Erst der Name im Satz, dann der heutige Plan, dann das einzige Objekt. */
        private fun place(t: String, sites: List<String>, plan: List<ScheduleEntry>, today: String): String? {
            val scored = sites.map { name ->
                val words = name.lowercase().split(Regex("[^\\p{L}\\p{N}]+")).filter { it.length > 2 }
                name to words.filter { " $it " in t }.sumOf { it.length }
            }
            val best = scored.maxByOrNull { it.second }
            if (best != null && best.second > 0 && scored.count { it.second == best.second } == 1) return best.first
            val planned = plan.filter { it.date == today }.map { it.place }.filter { it.isNotEmpty() }.distinct()
            return planned.singleOrNull() ?: sites.singleOrNull()
        }
    }
}

// ── Die eigene KI (GET /api/connectors/activity und /wishes) ─────────

/** Worum es ging: Einsatz oder Aufgabe, mit Person und Ort. */
@Serializable
data class AiRef(
    val type: String = "", val id: String = "", val email: String = "", val name: String? = null, val date: String? = null,
    val startTime: String? = null, val endTime: String? = null, val place: String? = null, val told: Boolean? = null,
) {
    val first: String get() = name.orEmpty().trim().substringBefore(' ')
}

/** Nachweis: Nummer im Schichtprotokoll und Prüfsumme. */
@Serializable data class AiProof(val no: Int = 0, val sum: String = "")

/** Eine Verbindung: Zugang der eigenen KI. */
@Serializable
data class AiLink(val id: String = "", val label: String? = null, val client: String? = null, val key: String? = null, val mine: Boolean = true, val lastUsedAt: String? = null)

/** Was die eigene KI eintragen möchte und noch auf ein Ja wartet. */
@Serializable data class AiWish(val id: String = "", val title: String = "", val lines: List<String> = emptyList(), val client: String? = null, val clientKey: String? = null)

@Serializable
data class AiWishes(
    val wishes: List<AiWish> = emptyList(),
    /** „sofort" oder „freigabe": meine Einstellung und die für den ganzen Betrieb. */
    val own: String = "sofort",
    val company: String = "sofort",
    val lead: Boolean = false,
    val message: String? = null,
)
