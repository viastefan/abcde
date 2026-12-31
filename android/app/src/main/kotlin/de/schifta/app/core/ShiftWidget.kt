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
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.TextStyle
import java.util.Locale

/**
 * Widget „Schicht" für den Startbildschirm (Stefan, 30.12.2026, 03:52 und 04:06: „Widget für Stundello, iPhone und Android",
 * „je nach Konto mit Logik, aktuelle Schicht, echtes Logo"). Läuft eine Schicht, zählt es die Zeit. Sonst steht der nächste Einsatz
 * da, sonst „Nichts geplant". Ein Tipp öffnet die App. Gestartet und beendet wird nur in der App, nie vom Widget aus.
 *
 * Die App schreibt den Stand in einen kleinen eigenen Speicher ([save]), das Widget liest nur ihn: kein Netz, kein Konto im Widget.
 */
class ShiftWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val views = views(context)
        ids.forEach { manager.updateAppWidget(it, views) }
    }

    companion object {
        private const val PREFS = "widget"

        /** Bringt das Widget auf den Stand der App. [on] = angemeldet und keine Auftraggeber-Sicht. */
        fun save(context: Context, on: Boolean, shifts: List<Shift>?, schedule: List<ScheduleEntry>?) {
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
            } else {
                val next = schedule.mapNotNull { e -> begin(e)?.let { e to it } }
                    .filter { it.second > now - 15 * 60_000L && it.second < now + 14 * 86_400_000L }
                    .minByOrNull { it.second }
                if (next != null) edit.putString("mode", "next").putString("site", next.first.place.trim()).putLong("begin", next.second + offset)
                else edit.putString("mode", "free")
            }
            edit.apply()
            refresh(context)
        }

        private fun refresh(context: Context) {
            val manager = AppWidgetManager.getInstance(context) ?: return
            val ids = manager.getAppWidgetIds(ComponentName(context, ShiftWidget::class.java))
            if (ids.isEmpty()) return
            val views = views(context)
            ids.forEach { manager.updateAppWidget(it, views) }
        }

        private fun begin(e: ScheduleEntry): Long? =
            runCatching { LocalDate.parse(e.date).atTime(LocalTime.parse(e.startTime)).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli() }.getOrNull()

        /** Die Sprache der App, nicht die des Geräts. */
        private fun localized(context: Context): Context {
            val locale = AppCompatDelegate.getApplicationLocales().takeIf { !it.isEmpty }?.get(0) ?: return context
            return context.createConfigurationContext(Configuration(context.resources.configuration).apply { setLocale(locale) })
        }

        private fun views(context: Context): RemoteViews {
            val words = localized(context)
            val locale: Locale = words.resources.configuration.locales[0]
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val site = prefs.getString("site", "").orEmpty()
            val views = RemoteViews(context.packageName, R.layout.widget_shift)
            var title = "Stundello"
            var line = words.getString(R.string.widget_open)
            var clock = false
            when (prefs.getString("mode", null)) {
                "run" -> {
                    title = words.getString(R.string.count_running)
                    line = site.ifBlank { words.getString(R.string.my_shift) }
                    clock = true
                    // Die Zeit läuft im Widget von selbst weiter: Stand beim Speichern plus die Zeit seither.
                    val net = prefs.getLong("net", 0L) + (System.currentTimeMillis() - prefs.getLong("at", System.currentTimeMillis())).coerceAtLeast(0L)
                    views.setChronometer(R.id.widget_clock, SystemClock.elapsedRealtime() - net, null, true)
                }
                "pause" -> {
                    title = words.getString(R.string.count_paused, Fmt.duration(prefs.getLong("net", 0L)))
                    line = site.ifBlank { words.getString(R.string.my_shift) }
                }
                "next" -> {
                    val at = Instant.ofEpochMilli(prefs.getLong("begin", 0L)).atZone(ZoneId.systemDefault())
                    val time = at.toLocalTime().format(DateTimeFormatter.ofPattern("HH:mm"))
                    title = site.ifBlank { words.getString(R.string.my_shift) }
                    line = if (at.toLocalDate() == LocalDate.now()) words.getString(R.string.widget_today, time)
                    else words.getString(R.string.widget_day, at.dayOfWeek.getDisplayName(TextStyle.SHORT, locale), time)
                }
                "free" -> {
                    title = words.getString(R.string.widget_free)
                    line = words.getString(R.string.start_shift)
                }
            }
            if (!clock) views.setChronometer(R.id.widget_clock, SystemClock.elapsedRealtime(), null, false)
            views.setViewVisibility(R.id.widget_clock, if (clock) View.VISIBLE else View.GONE)
            views.setTextViewText(R.id.widget_title, title)
            views.setTextViewText(R.id.widget_line, line)
            views.setOnClickPendingIntent(
                R.id.widget_root,
                PendingIntent.getActivity(
                    context, 4,
                    Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                ),
            )
            return views
        }
    }
}
