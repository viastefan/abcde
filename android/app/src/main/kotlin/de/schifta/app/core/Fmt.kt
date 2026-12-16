package de.schifta.app.core

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

/** Zeit- und Datums-Anzeige. Uhrzeiten immer 24 Stunden („08:00"), nie AM/PM. */
object Fmt {
    private val hm: DateTimeFormatter = DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT)
    private val isoDay: DateTimeFormatter = DateTimeFormatter.ISO_LOCAL_DATE

    fun instant(iso: String?): Instant? =
        if (iso.isNullOrBlank()) null else runCatching { Instant.parse(iso) }.getOrNull()

    fun millis(iso: String?): Long? = instant(iso)?.toEpochMilli()

    /** „07:12" aus einem ISO-Zeitpunkt, in der Zeitzone des Geräts. */
    fun time(iso: String?): String =
        instant(iso)?.atZone(ZoneId.systemDefault())?.format(hm) ?: "–"

    fun localDate(iso: String?): LocalDate? = instant(iso)?.atZone(ZoneId.systemDefault())?.toLocalDate()

    fun parseDay(day: String?): LocalDate? =
        if (day.isNullOrBlank()) null else runCatching { LocalDate.parse(day, isoDay) }.getOrNull()

    fun today(): LocalDate = LocalDate.now()

    fun dayKey(date: LocalDate): String = date.format(isoDay)

    /** Den Punkt hinter dem Tag gibt es nur im Deutschen. */
    private fun dot(locale: Locale): String = if (locale.language == "de") "." else ""

    /** „Mo., 15. Dez." in der Sprache der App. */
    fun dayShort(date: LocalDate, locale: Locale): String =
        date.format(DateTimeFormatter.ofPattern("EEE, d${dot(locale)} MMM", locale))

    /** „Montag, 15. Dezember" in der Sprache der App. */
    fun dayLong(date: LocalDate, locale: Locale): String =
        date.format(DateTimeFormatter.ofPattern("EEEE, d${dot(locale)} MMMM", locale))

    fun dateMedium(date: LocalDate, locale: Locale): String =
        date.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM).withLocale(locale))

    fun month(date: LocalDate, locale: Locale): String =
        date.format(DateTimeFormatter.ofPattern("LLLL yyyy", locale)).replaceFirstChar { it.titlecase(locale) }

    /** Laufende Uhr „1:07:42" bzw. „07:42". */
    fun clock(ms: Long): String {
        val total = (ms / 1000).coerceAtLeast(0)
        val h = total / 3600
        val m = (total % 3600) / 60
        val s = total % 60
        return if (h > 0) String.format(Locale.ROOT, "%d:%02d:%02d", h, m, s)
        else String.format(Locale.ROOT, "%02d:%02d", m, s)
    }

    /** „7 h 23 min" / „42 min" — wie `formatDuration` im Web. */
    fun duration(ms: Long): String {
        val minutes = Math.round(ms / 60000.0)
        val h = minutes / 60
        val m = minutes % 60
        return if (h <= 0) "$m min" else String.format(Locale.ROOT, "%d h %02d min", h, m)
    }

    /** Anfangsbuchstaben für das runde Namens-Zeichen. */
    fun initials(name: String): String {
        val parts = name.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
        val first = parts.firstOrNull()?.firstOrNull()?.uppercaseChar() ?: return "?"
        val second = if (parts.size > 1) parts.last().firstOrNull()?.uppercaseChar() else null
        return if (second != null) "$first$second" else first.toString()
    }
}
