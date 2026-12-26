package de.schifta.app.core

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.Notification
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.os.Build
import androidx.appcompat.app.AppCompatDelegate
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat
import de.schifta.app.MainActivity
import de.schifta.app.R
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

/**
 * Der Countdown auf dem Sperrbildschirm, Gegenstück zur Live-Anzeige auf dem iPhone (Stefan, 26.12.2026, 11:15): zehn Minuten
 * vor der Schicht läuft die Zeit herunter, während der Schicht läuft sie hoch. „Schicht starten" öffnet die App an der richtigen
 * Stelle. Freiwillig, in „Mehr" einzuschalten. Alles rechnet das Gerät aus dem Plan selbst, nichts davon geht an den Server.
 */
object Countdown {
    const val START = "start_objekt"
    private const val CHANNEL = "schicht"
    private const val ID = 7
    private const val LEAD = 10 * 60_000L
    private const val NOTE = "note"
    private const val BEGIN = "begin"

    fun allowed(context: Context): Boolean =
        NotificationManagerCompat.from(context).areNotificationsEnabled() &&
            (Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)

    /** Bringt Anzeige und Wecker auf den Stand der App. [on] = eingeschaltet und angemeldet. */
    fun sync(context: Context, on: Boolean, shifts: List<Shift>?, schedule: List<ScheduleEntry>?) {
        if (!on || !allowed(context)) return clear(context)
        // Beim Öffnen sind die Daten einen Moment leer: dann nichts wegnehmen, was noch stimmt.
        if (shifts == null || schedule == null) return
        val words = localized(context)
        val now = ServerClock.now()
        val offset = System.currentTimeMillis() - now
        val active = shifts.firstOrNull { it.isActive }
        if (active != null) {
            alarm(context, null)?.let { context.getSystemService(AlarmManager::class.java)?.cancel(it) }
            val site = active.label.orEmpty().trim().ifBlank { words.getString(R.string.my_shift) }
            val net = active.netMs(now)
            val note = base(context, words, site)
                .setContentTitle(if (active.isPaused) words.getString(R.string.count_paused, Fmt.duration(net)) else words.getString(R.string.count_running))
                .setSilent(true)
            if (!active.isPaused) note.setWhen(now - net + offset).setShowWhen(true).setUsesChronometer(true)
            post(context, note.build())
            return
        }
        val next = schedule.mapNotNull { e -> begin(e)?.let { e to it } }.filter { it.second > now && it.second < now + 7 * 86_400_000L }.minByOrNull { it.second }
            ?: return clear(context)
        val (entry, at) = next
        val show = at - LEAD
        val site = entry.place.ifBlank { words.getString(R.string.my_shift) }
        val note = base(context, words, site)
            .setContentTitle(words.getString(R.string.count_soon))
            .setWhen(at + offset).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
            .setOnlyAlertOnce(true)
            .addAction(0, words.getString(R.string.start_shift), open(context, site))
            .setTimeoutAfter((at - maxOf(now, show)) + 15 * 60_000L)
            .build()
        val alarms = context.getSystemService(AlarmManager::class.java) ?: return
        if (show <= now) {
            alarm(context, null)?.let(alarms::cancel)
            post(context, note)
        } else {
            NotificationManagerCompat.from(context).cancel(ID)
            // Bewusst ohne das Recht auf minutengenaue Wecker: das Gerät darf ihn im Tiefschlaf etwas später zeigen.
            alarm(context, Intent(context, CountdownReceiver::class.java).putExtra(NOTE, note).putExtra(BEGIN, at + offset))
                ?.let { alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, show + offset, it) }
        }
    }

    fun clear(context: Context) {
        NotificationManagerCompat.from(context).cancel(ID)
        alarm(context, null)?.let { context.getSystemService(AlarmManager::class.java)?.cancel(it) }
    }

    internal fun ring(context: Context, intent: Intent) {
        val note = IntentCompat.getParcelableExtra(intent, NOTE, Notification::class.java) ?: return
        // Ein stark verspäteter Wecker zeigt keine längst vergangene Schicht mehr an.
        if (allowed(context) && System.currentTimeMillis() < intent.getLongExtra(BEGIN, 0)) post(context, note)
    }

    private fun begin(e: ScheduleEntry): Long? =
        runCatching { LocalDate.parse(e.date).atTime(LocalTime.parse(e.startTime)).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli() }.getOrNull()

    private fun base(context: Context, words: Context, site: String): NotificationCompat.Builder {
        NotificationManagerCompat.from(context).createNotificationChannel(
            NotificationChannelCompat.Builder(CHANNEL, NotificationManagerCompat.IMPORTANCE_DEFAULT).setName(words.getString(R.string.count_setting)).build(),
        )
        return NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_note)
            .setColor(ContextCompat.getColor(context, R.color.schifta_blue))
            .setContentText(site)
            .setContentIntent(open(context, null))
            .setCategory(NotificationCompat.CATEGORY_EVENT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            // Ab Android 16 steht die Anzeige als Live-Mitteilung ganz oben und in der Statusleiste.
            .setRequestPromotedOngoing(true)
    }

    private fun open(context: Context, site: String?): PendingIntent = PendingIntent.getActivity(
        context, if (site == null) 1 else 2,
        Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP).apply { if (site != null) putExtra(START, site) },
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    /** Der eine Wecker der App. Ohne [intent] nur nachsehen, ob es ihn gibt. */
    private fun alarm(context: Context, intent: Intent?): PendingIntent? = PendingIntent.getBroadcast(
        context, 3, intent ?: Intent(context, CountdownReceiver::class.java),
        PendingIntent.FLAG_IMMUTABLE or (if (intent == null) PendingIntent.FLAG_NO_CREATE else PendingIntent.FLAG_UPDATE_CURRENT),
    )

    // Die Erlaubnis ist in allowed() geprüft.
    @SuppressLint("MissingPermission")
    private fun post(context: Context, note: Notification) {
        runCatching { NotificationManagerCompat.from(context).notify(ID, note) }
    }

    /** Die in der App gewählte Sprache gilt auch hier, vor Android 13 kennt sie nur die App selbst. */
    private fun localized(context: Context): Context {
        val locale = AppCompatDelegate.getApplicationLocales().takeIf { !it.isEmpty }?.get(0) ?: return context
        return context.createConfigurationContext(Configuration(context.resources.configuration).apply { setLocale(locale) })
    }
}

class CountdownReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = Countdown.ring(context, intent)
}
