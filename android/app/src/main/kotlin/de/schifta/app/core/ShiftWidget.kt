package de.schifta.app.core

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import androidx.appcompat.app.AppCompatDelegate
import de.schifta.app.MainActivity
import de.schifta.app.R
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.TextStyle
import java.util.Locale

/**
 * Widget „Schicht" für den Startbildschirm (Stefan, 30.12.2026, 03:52 und 04:06: „je nach Konto mit Logik, aktuelle Schicht, sofort starten,
 * echtes Logo"), dieselbe Logik wie auf dem iPhone. Läuft die eigene Schicht, zählt es die Zeit. Sonst sieht die Kraft ihren nächsten Einsatz,
 * am Tag selbst mit „Schicht starten", und die Leitung, wer gerade arbeitet. „Schicht starten" öffnet die App, die dann noch einmal fragt:
 * gestartet wird immer von einem Menschen, nie vom Widget aus.
 *
 * Die App schreibt den Stand in einen kleinen eigenen Speicher ([save]), das Widget liest nur ihn: kein Netz, kein Konto im Widget. Der Plan
 * liegt für zwei Wochen darin, damit ein vergangener Einsatz von selbst dem nächsten weicht, auch wenn die App zu bleibt.
 */
class ShiftWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val views = views(context)
        ids.forEach { manager.updateAppWidget(it, views) }
    }

    /** Ein Einsatz: Objekt, Beginn und Ende nach der Uhr des Handys. */
    @Serializable
    data class Slot(val site: String = "", val begin: Long = 0L, val end: Long = 0L)

    companion object {
        private const val PREFS = "widget"
        private val slots = ListSerializer(Slot.serializer())

        /**
         * Bringt das Widget auf den Stand der App. [on] = angemeldet und keine Auftraggeber-Sicht.
         * [team] nur für die Leitung: wer gerade arbeitet, mit Vornamen.
         */
        fun save(context: Context, on: Boolean, shifts: List<Shift>?, schedule: List<ScheduleEntry>?, team: List<String>? = null) {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            if (!on) {
                prefs.edit().clear().apply()
                return refresh(context)
            }
            // Beim Öffnen sind die Daten einen Moment leer: dann nichts wegnehmen, was noch stimmt.
            if (shifts == null || schedule == null) return
            val now = ServerClock.now()
            val offset = System.currentTimeMillis() - now
            val edit = prefs.edit().clear()
            val active = shifts.firstOrNull { it.isActive }
            if (active != null) {
                edit.putString("mode", if (active.isPaused) "pause" else "run")
                    .putString("site", active.label.orEmpty().trim())
                    .putLong("net", active.netMs(now))
                    .putLong("at", System.currentTimeMillis())
            } else if (team != null) {
                edit.putString("mode", "team").putInt("count", team.size).putString("names", team.take(3).joinToString(", ")).putLong("at", System.currentTimeMillis())
            } else {
                edit.putString("mode", "plan").putString("plan", ApiClient.json.encodeToString(slots, coming(schedule, shifts, now, offset)))
            }
            edit.apply()
            refresh(context)
        }

        /** Was noch kommt, ohne Einsätze, für die heute schon gearbeitet wurde. */
        internal fun coming(schedule: List<ScheduleEntry>, shifts: List<Shift>, now: Long, offset: Long): List<Slot> = schedule.mapNotNull { e ->
            val begin = at(e.date, e.startTime) ?: return@mapNotNull null
            val until = at(e.date, e.endTime)?.let { if (it > begin) it else it + 86_400_000L } ?: (begin + 4 * 3_600_000L)
            // Wer in der Zeit schon gearbeitet hat, ist mit diesem Einsatz fertig.
            val worked = shifts.any { s -> s.label.orEmpty().trim().equals(e.place, ignoreCase = true) && (Fmt.millis(s.startAt) ?: 0L).let { it >= begin - 3_600_000L && it < until } }
            if (until <= now || begin > now + 14 * 86_400_000L || worked) null else Slot(e.place, begin + offset, until + offset)
        }.sortedBy { it.begin }.take(12)

        private fun refresh(context: Context) {
            val manager = AppWidgetManager.getInstance(context) ?: return
            val ids = manager.getAppWidgetIds(ComponentName(context, ShiftWidget::class.java))
            if (ids.isEmpty()) return
            val views = views(context)
            ids.forEach { manager.updateAppWidget(it, views) }
        }

        private fun at(day: String, time: String?): Long? =
            if (time.isNullOrBlank()) null else runCatching { LocalDateTime.of(LocalDate.parse(day), LocalTime.parse(time)).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli() }.getOrNull()

        /** Die Sprache der App, nicht die des Geräts. */
        private fun localized(context: Context): Context {
            val locale = AppCompatDelegate.getApplicationLocales().takeIf { !it.isEmpty }?.get(0) ?: return context
            return context.createConfigurationContext(Configuration(context.resources.configuration).apply { setLocale(locale) })
        }

        private fun clock(ms: Long): String = Instant.ofEpochMilli(ms).atZone(ZoneId.systemDefault()).toLocalTime().format(DateTimeFormatter.ofPattern("HH:mm"))

        private fun views(context: Context): RemoteViews {
            val words = localized(context)
            val locale: Locale = words.resources.configuration.locales[0]
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val site = prefs.getString("site", "").orEmpty()
            val views = RemoteViews(context.packageName, R.layout.widget_shift)
            // Kopf leise, darunter groß, worum es geht, dann eine leise Zeile.
            var head = ""
            var title = "Stundello"
            var line = words.getString(R.string.widget_open)
            var runs = false
            // Objekt, das ein Tipp startet; die App fragt vorher noch einmal.
            var start: String? = null
            when (prefs.getString("mode", null)) {
                "run" -> {
                    head = words.getString(R.string.count_running)
                    title = site.ifBlank { words.getString(R.string.my_shift) }
                    line = ""
                    runs = true
                    // Die Zeit läuft im Widget von selbst weiter: Stand beim Speichern plus die Zeit seither.
                    val net = prefs.getLong("net", 0L) + (System.currentTimeMillis() - prefs.getLong("at", System.currentTimeMillis())).coerceAtLeast(0L)
                    views.setChronometer(R.id.widget_clock, SystemClock.elapsedRealtime() - net, null, true)
                }
                "pause" -> {
                    head = words.getString(R.string.pause)
                    title = site.ifBlank { words.getString(R.string.my_shift) }
                    line = Fmt.duration(prefs.getLong("net", 0L))
                }
                "team" -> {
                    val count = prefs.getInt("count", 0)
                    head = words.getString(R.string.widget_state, clock(prefs.getLong("at", 0L)))
                    title = if (count == 0) words.getString(R.string.nobody_on_duty) else words.getString(R.string.widget_team, count)
                    line = prefs.getString("names", "").orEmpty()
                }
                "plan" -> {
                    val now = System.currentTimeMillis()
                    val next = runCatching { ApiClient.json.decodeFromString(slots, prefs.getString("plan", "[]").orEmpty()) }.getOrDefault(emptyList()).firstOrNull { it.end > now }
                    head = words.getString(R.string.widget_next)
                    if (next == null) {
                        title = words.getString(R.string.widget_free)
                        line = ""
                    } else {
                        val day = Instant.ofEpochMilli(next.begin).atZone(ZoneId.systemDefault()).toLocalDate()
                        val hours = clock(next.begin) + " – " + clock(next.end)
                        title = next.site.ifBlank { words.getString(R.string.my_shift) }
                        line = when (day) {
                            LocalDate.now() -> words.getString(R.string.widget_today, hours)
                            LocalDate.now().plusDays(1) -> words.getString(R.string.tomorrow) + ", " + hours
                            else -> words.getString(R.string.widget_day, day.dayOfWeek.getDisplayName(TextStyle.SHORT, locale), hours)
                        }
                        if (day == LocalDate.now() && next.site.isNotBlank()) start = next.site
                    }
                }
            }
            if (!runs) views.setChronometer(R.id.widget_clock, SystemClock.elapsedRealtime(), null, false)
            views.setViewVisibility(R.id.widget_clock, if (runs) View.VISIBLE else View.GONE)
            views.setTextViewText(R.id.widget_head, head)
            views.setTextViewText(R.id.widget_title, title)
            views.setTextViewText(R.id.widget_line, line)
            views.setViewVisibility(R.id.widget_line, if (line.isEmpty()) View.GONE else View.VISIBLE)
            views.setTextViewText(R.id.widget_key, words.getString(R.string.start_shift))
            views.setViewVisibility(R.id.widget_key, if (start != null) View.VISIBLE else View.GONE)
            views.setOnClickPendingIntent(R.id.widget_root, open(context, 4, null))
            views.setOnClickPendingIntent(R.id.widget_key, open(context, 5, start))
            return views
        }

        private fun open(context: Context, code: Int, start: String?): PendingIntent = PendingIntent.getActivity(
            context, code,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .apply { if (start != null) putExtra(Countdown.START, start) },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }
}
