package de.schifta.app

import android.app.LocaleManager
import android.content.Intent
import android.content.res.Configuration
import android.os.Build
import android.os.LocaleList
import androidx.annotation.StringRes
import androidx.appcompat.app.AppCompatDelegate
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.Until
import de.schifta.app.ui.web.Area
import org.junit.After
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.util.Locale
import java.util.regex.Pattern

/**
 * Geht die App einmal ganz durch, mit dem Demo-Konto gegen den echten Server:
 * Schicht starten, pausieren, beenden, alle Reiter, alle Bereiche, drehen.
 * Läuft auf GitHub auf mehreren Android-Versionen (.github/workflows/android.yml).
 */
@RunWith(AndroidJUnit4::class)
class RundgangTest {
    private val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val problems = mutableListOf<String>()
    private var shot = 0

    /** Ab Android 13 auf Deutsch, davon kommen die Bilder für den Play Store. */
    private val german = Build.VERSION.SDK_INT >= 33
    private val words by lazy {
        if (!german) context else context.createConfigurationContext(Configuration(context.resources.configuration).apply { setLocale(Locale.GERMANY) })
    }

    private fun s(@StringRes id: Int): String = words.getString(id)

    /** Ab Android 14 merkt sich das Testwerkzeug alte Bildschirme. Vor jedem Suchen vergessen. */
    private fun fresh() {
        if (Build.VERSION.SDK_INT >= 34) InstrumentationRegistry.getInstrumentation().uiAutomation.clearCache()
    }

    private fun look(text: String): UiObject2? {
        fresh()
        return device.findObject(By.text(text)) ?: device.findObject(By.desc(text))
    }

    private fun find(text: String, wait: Long = 20_000): UiObject2? {
        val end = System.currentTimeMillis() + wait
        while (true) {
            look(text)?.let { return it }
            if (System.currentTimeMillis() > end) return null
            Thread.sleep(300)
        }
    }

    /** Der Emulator selbst hängt manchmal („System UI reagiert nicht"): warten, nicht schließen. */
    private fun calm() {
        device.findObject(By.res("android:id/aerr_wait"))?.let {
            it.click()
            Thread.sleep(3_000)
        }
    }

    private fun need(text: String, wait: Long = 20_000): UiObject2 {
        find(text, wait)?.let { return it }
        calm()
        find(text, 10_000)?.let { return it }
        photo("fehlt")
        val seen = device.findObjects(By.text(Pattern.compile("(?s).*\\S.*"))).mapNotNull { runCatching { it.text }.getOrNull() }
        fail("Nicht gefunden: $text. Zu sehen: $seen (${device.currentPackageName})")
        throw IllegalStateException()
    }

    private fun photo(name: String) {
        val dir = File(context.filesDir, "bilder").apply { mkdirs() }
        // Android 14 liefert die Bilder für den Play Store in voller Größe.
        device.takeScreenshot(File(dir, "%02d-%s.png".format(shot++, name)), if (Build.VERSION.SDK_INT == 34) 1f else 0.5f, 90)
    }

    /** Nach unten suchen. Was unter der Leiste liegt, zählt noch nicht. */
    private fun reach(text: String, above: Double = 0.9): UiObject2? {
        find(text, 4_000)
        repeat(12) {
            fresh()
            (device.findObjects(By.text(text)) + device.findObjects(By.desc(text))).firstOrNull { o ->
                runCatching { o.visibleCenter.y }.getOrDefault(Int.MAX_VALUE) < device.displayHeight * above
            }?.let { return it }
            // Einfache Wischgeste: klappt in Listen, Seiten und Fenstern gleich.
            val x = device.displayWidth / 2
            device.swipe(x, device.displayHeight * 7 / 10, x, device.displayHeight * 4 / 10, 25)
            Thread.sleep(700)
        }
        return look(text)
    }

    /** Antippen, bis es wirkt: ein Tipp mitten im Drehen oder Neuzeichnen geht auch beim Menschen ins Leere. */
    private fun tapUntil(tap: String, then: String) {
        repeat(3) {
            runCatching { (device.findObject(By.desc(tap)) ?: need(tap)).click() }
            if (find(then, 12_000) != null) return
        }
        need(then)
    }

    @Before
    fun start() {
        if (Build.VERSION.SDK_INT >= 33) context.getSystemService(LocaleManager::class.java).applicationLocales = LocaleList.forLanguageTags("de-DE")
        Thread.sleep(1_500)
        val home = device.launcherPackageName
        device.pressHome()
        if (home != null) device.wait(Until.hasObject(By.pkg(home).depth(0)), 10_000)
        val intent = context.packageManager.getLaunchIntentForPackage(context.packageName)!!
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
        assertTrue("App startet", device.wait(Until.hasObject(By.pkg(context.packageName).depth(0)), 30_000))
    }

    @After
    fun rest() {
        runCatching { device.setOrientationNatural() }
        runCatching { device.unfreezeRotation() }
    }

    private fun demo(@StringRes role: Int) {
        // Ein früherer Lauf kann noch angemeldet sein.
        if (find(s(R.string.demo_view), 15_000) == null) {
            signOut()
        }
        photo("start")
        need(s(R.string.demo_view)).click()
        need(s(role)).click()
        need(s(R.string.tab_plan), 60_000)
        device.waitForIdle(3_000)
    }

    private fun signOut() {
        need(s(R.string.settings_title)).click()
        reach(s(R.string.sign_out))?.click()
        find(s(R.string.demo_view), 20_000)
    }

    private fun tabs(prefix: String, isLead: Boolean) {
        val list = if (isLead) listOf(R.string.team_title, R.string.sites_title, R.string.tab_plan) else listOf(R.string.tab_tasks, R.string.tab_plan, R.string.tab_chat)
        (list + listOf(R.string.settings_title, R.string.tab_today)).forEach { id ->
            bar(id)
            Thread.sleep(1_500)
            photo("$prefix-" + context.resources.getResourceEntryName(id))
            if (device.hasObject(By.text(s(R.string.error_generic)))) problems += "$prefix: Fehler in ${s(id)}"
        }
    }

    private fun areas(prefix: String, isLead: Boolean) {
        bar(R.string.settings_title)
        reach(s(R.string.timesheet_title), 0.78) ?: need(s(R.string.timesheet_title))
        // Die Leitung findet alle Bereiche hinter „Verwaltung", Mitarbeitende direkt in „Mehr".
        if (isLead) {
            top()
            (reach(s(R.string.hub_title), 0.78) ?: need(s(R.string.hub_title))).click()
            Thread.sleep(1_500)
            photo("$prefix-verwaltung")
        }
        Area.entries.filter { it != Area.SPECIAL && it.query(isLead) != null }.forEach { area ->
            // Über der Leiste suchen: dort heißt ein Reiter genauso. Steht der Bereich weiter oben, noch einmal von vorn.
            // Der Marktplatz steht bei Mitarbeitenden als ruhige Zeile „Marktplatz ansehen" oben in „Mehr" (30.12.2026).
            val title = if (area == Area.MARKET && !isLead) s(R.string.market_look) else s(area.title)
            val row = reach(title, 0.78) ?: run { top(); reach(title, 0.78) }
            if (row == null) {
                problems += "$prefix: ${area.key} nicht in der Liste"
                return@forEach
            }
            row.click()
            Thread.sleep(1_000)
            // Die Seite zählt erst als da, wenn echter Inhalt steht.
            var texts = 0
            for (i in 0 until 25) {
                if (device.hasObject(By.text(s(R.string.web_missing))) || device.hasObject(By.text(s(R.string.error_network)))) break
                fresh()
                texts = device.findObject(By.clazz("android.webkit.WebView"))?.findObjects(By.text(Pattern.compile("(?s).*\\S.*")))?.size ?: 0
                if (texts >= 3) break
                // Der eigene Hinweis zum Standort kommt vor jeder Frage des Systems.
                if (look(s(R.string.location_title)) != null) reach(s(R.string.location_decline), 0.97)?.click()
                Thread.sleep(1_000)
            }
            Thread.sleep(1_500)
            photo("$prefix-${area.key}")
            val old = device.hasObject(By.text(s(R.string.web_missing)))
            // Nur alte Android-Abbilder ohne Play Store haben eine veraltete WebView.
            if (old && Build.VERSION.SDK_INT >= 34) problems += "$prefix: ${area.key} meldet alte WebView"
            if (!old && texts < 1) problems += "$prefix: ${area.key} bleibt leer"
            if (device.currentPackageName != context.packageName) {
                problems += "$prefix: ${area.key} hat die App verlassen (${device.currentPackageName})"
                device.pressBack()
                Thread.sleep(1_500)
            }
            // Der Hinweis zum Standort kann spät kommen, dann gilt das erste Zurück ihm.
            look(s(R.string.location_decline))?.let { it.click(); Thread.sleep(1_200) }
            device.pressBack()
            if (find(s(R.string.tab_plan), 6_000) == null) device.pressBack()
            if (find(s(R.string.tab_plan), 8_000) == null) problems += "$prefix: zurück aus ${area.key} geht nicht"
        }
        if (isLead) { device.pressBack(); Thread.sleep(1_000) }
    }

    /** Ein Reiter der unteren Leiste: derselbe Name kann auch weiter oben stehen. */
    /** Ganz nach oben: der Einstieg zu Aven steht über der Schicht. */
    private fun top() = repeat(8) {
        val x = device.displayWidth / 2
        device.swipe(x, device.displayHeight * 3 / 10, x, device.displayHeight * 8 / 10, 12)
        Thread.sleep(350)
    }

    private fun bar(@StringRes id: Int) {
        // Liegt noch ein Blatt über der Leiste (zum Beispiel das Objektbild), erst schließen.
        if (find(s(id), 2_500) == null) { device.pressBack(); Thread.sleep(700) }
        need(s(id))
        fresh()
        // Die Leiste zeigt nur Zeichen, der Name steht in der Beschreibung (26.12.2026).
        (device.findObjects(By.desc(s(id))).ifEmpty { device.findObjects(By.text(s(id))) }).maxByOrNull { runCatching { it.visibleCenter.y }.getOrDefault(0) }?.click()
        Thread.sleep(1_200)
    }

    private fun finish(shot: String? = null) {
        tapUntil(s(R.string.end_shift), s(R.string.end_now))
        // Das Fenster fährt noch hoch: ein Tipp jetzt träfe das Notizfeld.
        Thread.sleep(1_500)
        if (shot != null) photo(shot)
        if (device.executeShellCommand("dumpsys input_method").contains("mInputShown=true")) device.pressBack()
        // Viel früher als geplant: dann fragt das Blatt nach dem Grund.
        if (find(s(R.string.end_early_title), 500) != null) find(s(R.string.end_why_done), 2_000)?.click()
        (reach(s(R.string.end_now)) ?: need(s(R.string.end_now))).click()
        if (find(s(R.string.location_title), 2_500) != null) reach(s(R.string.location_decline))?.click()
    }

    /** Ohne Netz pausieren: Es muss das Problem-Pop-up kommen, mit Nachricht an uns und Nello. */
    private fun trouble() {
        try {
            device.executeShellCommand("svc wifi disable")
            device.executeShellCommand("svc data disable")
            Thread.sleep(3_000)
            look(s(R.string.pause))?.click()
            // Manche Emulatoren bleiben trotzdem verbunden: dann hat die Pause einfach geklappt.
            val until = System.currentTimeMillis() + 45_000
            while (System.currentTimeMillis() < until && look(s(R.string.problem_send)) == null && look(s(R.string.resume)) == null) Thread.sleep(500)
            if (look(s(R.string.problem_send)) == null && look(s(R.string.resume)) == null) problems += "Ohne Netz kommt kein Problem-Pop-up"
            Thread.sleep(1_200)
            photo("ma-problem")
            if (look(s(R.string.problem_send)) != null) device.pressBack()
        } finally {
            device.executeShellCommand("svc wifi enable")
            device.executeShellCommand("svc data enable")
        }
        Thread.sleep(10_000)
        // Kam die Pause doch noch an, geht es hier weiter.
        look(s(R.string.resume))?.click()
        find(s(R.string.pause), 15_000)
    }

    /** Steht die Karte „Für heute fertig" da? */
    private fun finished(): Boolean = look(s(R.string.hours_worked)) != null || look(s(R.string.minutes_worked)) != null

    @Test
    fun mitarbeiter() {
        demo(R.string.demo_as_worker)
        Thread.sleep(3_000)
        photo("ma-heute")
        // Schicht: starten ohne Standort, Pause, weiter, beenden.
        // Im geteilten Demo-Raum kann noch eine Schicht laufen: erst beenden.
        if (find(s(R.string.start_shift), 6_000) == null && reach(s(R.string.end_shift), 0.8) != null) finish()
        // Das Suchen nach „Beenden“ hat gescrollt, die Taste steht ganz oben.
        top()
        // Ein frisch vergebener Demo-Raum kann kurz ohne Objekte zurückkommen („Es gibt noch
        // kein Objekt“). Das ist ein Wartezustand, kein Fehler: bis etwa 90 Sekunden immer
        // wieder über den Plan-Reiter auf „Heute“ wechseln (das lädt die Firma neu) und erneut
        // nach „Schicht starten“ oder „Objekt wählen“ suchen, statt gleich zu scheitern.
        if (look(s(R.string.no_site_yet)) != null) photo("ma-noch-kein-objekt")
        val siteWaitEnd = System.currentTimeMillis() + 90_000
        while (System.currentTimeMillis() < siteWaitEnd &&
            find(s(R.string.start_shift), 2_000) == null &&
            find(s(R.string.choose_site), 2_000) == null &&
            find(s(R.string.end_shift), 2_000) == null &&
            !finished()
        ) {
            bar(R.string.tab_plan)
            bar(R.string.tab_today)
            top()
            Thread.sleep(2_000)
        }
        // Kommt die Firma erst während des Wartens an und läuft dort noch eine Schicht (gemeinsamer Beispiel-Raum,
        // andere Geräte testen zugleich), steht „Beenden" da und weder „Schicht starten" noch „Objekt wählen".
        // Dann erst beenden, sonst sucht der Test unten eine Taste, die es in diesem Zustand nicht gibt (22.12.2026).
        // Auf langsamen Geräten (Android 8, Nexus 5) lädt die Firma länger: so lange steht nur der Platzhalter der
        // Karte da und keine Taste. Geduldig warten, bis eine der Tasten da ist, auch knapp unter der Falz (23.12.2026).
        run {
            val keys = listOf(R.string.start_shift, R.string.end_shift, R.string.choose_site, R.string.start_elsewhere).map { s(it) }
            val until = System.currentTimeMillis() + 75_000
            while (System.currentTimeMillis() < until) {
                if (finished() || keys.any { look(it) != null }) break
                val x = device.displayWidth / 2
                device.swipe(x, device.displayHeight * 7 / 10, x, device.displayHeight * 4 / 10, 25)
                Thread.sleep(700)
                val seen = keys.any { look(it) != null }
                top()
                if (seen) break
                Thread.sleep(3_000)
            }
        }
        // Die Suche nach „Beenden" wischt bis ans Seitenende. Auf kleinen Geräten liegt „Schicht starten" unter der
        // Falz: danach also immer wieder nach oben, sonst sucht der Test die Taste nur noch unterhalb (23.12.2026).
        if (find(s(R.string.start_shift), 2_000) == null) {
            if (reach(s(R.string.end_shift), 0.8) != null) finish()
            top()
        }
        // Für heute fertig: da steht keine Taste mehr (Stefan, 31.12.2026, 23:10). Gestartet wird dann wie vom Sperrbildschirm.
        val fromLock = finished()
        if (fromLock) {
            photo("ma-tagesende")
            context.startActivity(android.content.Intent(context, MainActivity::class.java).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK or android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra(de.schifta.app.core.Countdown.START, "Büro am Stadtpark"))
            Thread.sleep(1_500)
        }
        // Ohne Plan und ohne letztes Objekt fragt die App zuerst, wo gearbeitet wird.
        else if (find(s(R.string.start_shift), 8_000) == null && reach(s(R.string.start_shift), 0.8) == null) {
            top()
            (reach(s(R.string.choose_site), 0.8) ?: run { top(); reach(s(R.string.start_elsewhere), 0.8) } ?: need(s(R.string.choose_site))).click()
            Thread.sleep(1_200)
            photo("ma-objekt")
            need("Büro am Stadtpark").click()
            Thread.sleep(1_000)
            top()
        }
        if (!fromLock) (reach(s(R.string.start_shift), 0.8) ?: need(s(R.string.start_shift))).click()
        // Neu: Bestätigungs-Pop-up „Schicht starten?"
        need(s(R.string.start_now), 8_000).click()
        if (find(s(R.string.location_title), 8_000) != null) {
            photo("ma-standort")
            reach(s(R.string.location_decline))?.click()
        }
        find(s(R.string.pause), 15_000)
        // Auf kleinen Bildschirmen steht die Taste unter der Leiste.
        reach(s(R.string.pause), 0.8) ?: need(s(R.string.pause), 15_000)
        Thread.sleep(1_500)
        photo("ma-laeuft")
        tapUntil(s(R.string.pause), s(R.string.resume))
        photo("ma-pause")
        tapUntil(s(R.string.resume), s(R.string.pause))
        trouble()
        // Drehen darf nichts verlieren.
        device.setOrientationLeft()
        Thread.sleep(2_000)
        photo("ma-quer")
        device.setOrientationNatural()
        Thread.sleep(1_500)
        finish("ma-ende")
        // Ist damit alles für heute erledigt, steht die Tages-Zusammenfassung da, ohne Taste (31.12.2026, 23:10).
        val over = System.currentTimeMillis() + 30_000
        while (System.currentTimeMillis() < over && !finished() && look(s(R.string.start_shift)) == null) Thread.sleep(1_000)
        assertTrue("Nach dem Beenden: weder Tageskarte noch nächster Einsatz", finished() || look(s(R.string.start_shift)) != null)
        photo("ma-fertig")
        tabs("ma", isLead = false)
        chat("ma")
        aven("ma")
        card("ma")
        inbox("ma")
        areas("ma", isLead = false)
        signOut()
        assertTrue(problems.joinToString("\n"), problems.isEmpty())
    }

    @Test
    fun leitung() {
        demo(R.string.demo_as_lead)
        Thread.sleep(6_000)
        photo("le-heute")
        tabs("le", isLead = true)
        sitePhoto()
        aven("le")
        connect()
        card("le")
        inbox("le")
        areas("le", isLead = true)
        dark("le")
        signOut()
        assertTrue(problems.joinToString("\n"), problems.isEmpty())
    }

    /** Aven fragen: Vorschlag antippen, Antwort abwarten. */
    private fun aven(prefix: String) {
        bar(R.string.tab_today)
        top()
        val entry = reach(s(R.string.aven_ask), 0.8)
        if (entry == null) {
            problems += "$prefix: Aven fehlt"
            return
        }
        entry.click()
        Thread.sleep(3_500)
        photo("$prefix-aven")
        // Die Karten zeigen seit dem 28.12. ihren Titel, nicht mehr die ganze Frage.
        val idea = reach(s(if (prefix == "le") R.string.nello_t_who else R.string.nello_t_todo), 0.8)
        if (idea == null) problems += "$prefix: Aven ohne Vorschläge" else idea.click()
        if (find(s(R.string.aven_report), 45_000) == null && reach(s(R.string.aven_report)) == null) problems += "$prefix: Aven antwortet nicht"
        Thread.sleep(1_500)
        photo("$prefix-aven-antwort")
        device.pressBack()
        need(s(R.string.tab_plan))
    }

    /** Meine Karte: Vorderseite, umdrehen zum Archiv, wieder schließen. Das Archiv wird nicht eingeschaltet. */
    private fun card(prefix: String) {
        bar(R.string.settings_title)
        top()
        need(s(R.string.card_view)).click()
        val turn = find(s(R.string.archive_qr), 10_000)
        Thread.sleep(1_500)
        photo("$prefix-karte")
        if (turn == null) problems += "$prefix: Karte lässt sich nicht drehen" else {
            turn.click()
            if (find(s(R.string.archive_title), 6_000) == null) problems += "$prefix: Rückseite der Karte fehlt"
            Thread.sleep(1_500)
            photo("$prefix-karte-hinten")
        }
        need(s(R.string.preview)).click()
        Thread.sleep(2_500)
        photo("$prefix-karte-vorschau")
        device.pressBack()
        if (find(s(R.string.tab_plan), 6_000) == null) device.pressBack()
        need(s(R.string.tab_plan))
    }

    private fun inbox(prefix: String) {
        bar(R.string.settings_title)
        top()
        (reach(s(R.string.tab_inbox), 0.78) ?: need(s(R.string.tab_inbox))).click()
        Thread.sleep(3_000)
        photo("$prefix-nachrichten")
        device.pressBack()
        need(s(R.string.tab_plan))
    }

    /** Die wichtigsten Seiten im dunklen Aussehen und Heute weiter unten. Einmal genügt, auf dem Gerät für die Store-Bilder. */
    private fun dark(prefix: String) {
        if (Build.VERSION.SDK_INT != 34) return
        bar(R.string.tab_today)
        val x = device.displayWidth / 2
        val down = { repeat(5) { device.swipe(x, device.displayHeight * 7 / 10, x, device.displayHeight * 3 / 10, 25); Thread.sleep(600) } }
        down()
        Thread.sleep(1_000)
        photo("$prefix-heute-unten")
        InstrumentationRegistry.getInstrumentation().runOnMainSync { AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_YES) }
        Thread.sleep(4_000)
        listOf(R.string.tab_today, R.string.team_title, R.string.sites_title, R.string.settings_title).forEach { id ->
            bar(id)
            top()
            Thread.sleep(1_500)
            photo("$prefix-dunkel-" + context.resources.getResourceEntryName(id))
        }
        need(s(R.string.card_view)).click()
        Thread.sleep(2_500)
        photo("$prefix-dunkel-karte")
        device.pressBack()
        need(s(R.string.tab_plan))
        bar(R.string.tab_today)
        down()
        Thread.sleep(1_000)
        photo("$prefix-dunkel-heute-unten")
        InstrumentationRegistry.getInstrumentation().runOnMainSync { AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_NO) }
        Thread.sleep(3_000)
    }

    /** KI verbinden: Adresse, KIs und Zugänge sind da. */
    private fun connect() {
        bar(R.string.settings_title)
        val row = reach(s(R.string.connect_title), 0.78)
        if (row == null) {
            problems += "le: KI verbinden fehlt"
            return
        }
        row.click()
        if (find(s(R.string.connect_copy), 15_000) == null) problems += "le: Konnektor-Adresse fehlt"
        photo("le-verbinden")
        device.pressBack()
        need(s(R.string.tab_plan))
    }

    /** Bild eines Objekts aus den Vorschlägen wählen: danach zeigt die Karte es an. */
    private fun sitePhoto() {
        bar(R.string.sites_title)
        Thread.sleep(2_500)
        val pen = find(s(R.string.site_photo), 10_000)
        if (pen == null) {
            problems += "le: Bild lässt sich nicht ändern"
            return
        }
        pen.click()
        need(s(R.string.photo_take))
        Thread.sleep(4_000)
        photo("le-bild")
        reach("Bild praxis-raum-1", 0.95)?.click() ?: run { problems += "le: keine Vorschläge" } // seit 22.12.2026 nur Räume ohne Menschen
        Thread.sleep(5_000)
        photo("le-bild-neu")
        if (device.hasObject(By.text(s(R.string.error_generic)))) problems += "le: Bild speichern"
        look(s(R.string.close))?.click() ?: device.pressBack()
        Thread.sleep(1_500)
        photo("le-objekte-bild")
    }

    /** Erstes Gespräch öffnen, Regeln bestätigen, schreiben. */
    private fun chat(prefix: String) {
        bar(R.string.tab_chat)
        Thread.sleep(2_000)
        fresh()
        // Die erste Zeile kann „Ansagen" sein: die ist kein Gespräch und hat für Mitarbeitende kein Eingabefeld.
        val ann = s(R.string.ann_title)
        val row = device.findObjects(By.clickable(true)).firstOrNull { o ->
            val box = runCatching { o.visibleBounds }.getOrNull()
            val isAnn = runCatching { o.text.orEmpty().startsWith(ann) || o.hasObject(By.text(ann)) }.getOrDefault(false)
            box != null && box.top > device.displayHeight / 10 && box.width() > device.displayWidth / 2 && !isAnn
        }
        if (row == null) {
            problems += "$prefix: kein Gespräch"
            return
        }
        row.click()
        Thread.sleep(2_500)
        photo("$prefix-gespraech")
        // „Einverstanden" antippen, bis die Regeln wirklich weg sind: ein Tipp mitten im Aufbau geht ins Leere,
        // dann liegt die Karte über dem Eingabefeld und „Senden" fehlt (Android 11, 23.12.2026).
        if (find(s(R.string.rules_ok), 5_000) != null) {
            repeat(4) {
                look(s(R.string.rules_ok))?.let { runCatching { it.click() } } ?: return@repeat
                Thread.sleep(1_500)
            }
        }
        val field = device.wait(Until.findObject(By.clazz("android.widget.EditText")), 40_000)
        if (field == null) {
            photo("$prefix-kein-feld")
            problems += "$prefix: kein Eingabefeld"
        } else {
            field.click()
            field.text = "Danke euch, bis morgen"
            val send = device.wait(Until.findObject(By.desc(s(R.string.send))), 5_000)
            if (send == null) problems += "$prefix: Senden fehlt" else send.click()
            Thread.sleep(3_000)
            photo("$prefix-geschrieben")
            if (!device.hasObject(By.text("Danke euch, bis morgen"))) problems += "$prefix: Nachricht nicht zu sehen"
        }
        device.findObject(By.desc(s(R.string.close)))?.click()
        find(s(R.string.tab_today), 8_000)
    }
}
