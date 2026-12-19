package de.schifta.app.core

/** Uhr des Servers: eine falsch gestellte Geräte-Uhr verfälscht die laufende Zeit nicht (wie lib/servertime im Web). */
object ServerClock {
    @Volatile private var offset = 0L

    fun now(): Long = System.currentTimeMillis() + offset

    fun note(server: Long?, sent: Long, received: Long) {
        // Langsame Antworten sind zu ungenau.
        if (server == null || received - sent > 5_000) return
        val diff = server + 500 - (sent + received) / 2
        // Das Datum im Kopf kennt nur ganze Sekunden: kleine Abweichungen sind keine.
        offset = if (kotlin.math.abs(diff) < 2_000) 0L else diff
    }
}
