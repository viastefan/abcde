package de.schifta.app

import android.content.Intent
import android.os.Build
import androidx.annotation.StringRes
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

    private fun s(@StringRes id: Int): String = context.getString(id)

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
        device.takeScreenshot(File(dir, "%02d-%s.png".format(shot++, name)), 0.5f, 70)
    }

    /** Nach unten suchen. Was unter der Leiste liegt, zählt noch nicht. */
    private fun reach(text: String): UiObject2? {
        find(text, 4_000)
        repeat(12) {
            look(text)?.let { o ->
                val y = runCatching { o.visibleCenter.y }.getOrDefault(Int.MAX_VALUE)
                if (y < device.displayHeight * 0.9) return o
            }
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
        need(s(R.string.timesheet_title))
        Area.entries.filter { it.query(isLead) != null }.forEach { area ->
            val row = reach(s(area.title))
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
                Thread.sleep(1_000)
            }
            Thread.sleep(1_500)
            photo("$prefix-${area.key}")
            // Fragt ein Bereich nach dem Standort, sagt der Test nein.
            if (device.currentPackageName != context.packageName) {
                device.findObject(By.res(Pattern.compile(".*permission_deny.*button.*")))?.click() ?: device.pressBack()
                Thread.sleep(1_500)
            }
            val old = device.hasObject(By.text(s(R.string.web_missing)))
            // Nur alte Android-Abbilder ohne Play Store haben eine veraltete WebView.
            if (old && Build.VERSION.SDK_INT >= 34) problems += "$prefix: ${area.key} meldet alte WebView"
            if (!old && texts < 3) problems += "$prefix: ${area.key} bleibt leer"
            if (device.currentPackageName != context.packageName) problems += "$prefix: ${area.key} hat die App verlassen"
            device.pressBack()
            if (find(s(R.string.tab_plan), 8_000) == null) problems += "$prefix: zurück aus ${area.key} geht nicht"
        }
    }

    /** Ein Reiter der unteren Leiste: derselbe Name kann auch weiter oben stehen. */
    private fun bar(@StringRes id: Int) {
        need(s(id))
        fresh()
        device.findObjects(By.text(s(id))).maxByOrNull { runCatching { it.visibleCenter.y }.getOrDefault(0) }?.click()
        Thread.sleep(1_200)
    }

    @Test
    fun mitarbeiter() {
        demo(R.string.demo_as_worker)
        // Schicht: starten ohne Standort, Pause, weiter, beenden.
        // Im geteilten Demo-Raum kann noch eine Schicht laufen: erst beenden.
        if (find(s(R.string.start_shift), 6_000) == null && look(s(R.string.end_shift)) != null) {
            tapUntil(s(R.string.end_shift), s(R.string.end_shift_title))
            reach(s(R.string.end_now))?.click()
            if (find(s(R.string.location_title), 5_000) != null) reach(s(R.string.location_decline))?.click()
        }
        need(s(R.string.start_shift), 30_000).click()
        // Ohne gewähltes Objekt fragt die App zuerst, wo gearbeitet wird.
        if (find(s(R.string.location_title), 4_000) == null) {
            if (look("Büro am Stadtpark") == null) tapUntil(s(R.string.start_shift), "Büro am Stadtpark")
            need("Büro am Stadtpark").click()
            Thread.sleep(1_200)
            photo("ma-objekt")
            need(s(R.string.start_shift)).click()
        }
        // Auf kleinen Bildschirmen steht die Taste weiter unten.
        if (find(s(R.string.location_title), 8_000) != null) reach(s(R.string.location_decline))?.click()
        need(s(R.string.pause), 30_000)
        photo("ma-laeuft")
        tapUntil(s(R.string.pause), s(R.string.resume))
        photo("ma-pause")
        tapUntil(s(R.string.resume), s(R.string.pause))
        // Drehen darf nichts verlieren.
        device.setOrientationLeft()
        Thread.sleep(2_000)
        photo("ma-quer")
        device.setOrientationNatural()
        Thread.sleep(1_500)
        tapUntil(s(R.string.end_shift), s(R.string.end_shift_title))
        photo("ma-ende")
        if (find(s(R.string.end_now), 4_000) == null && device.executeShellCommand("dumpsys input_method").contains("mInputShown=true")) device.pressBack()
        (reach(s(R.string.end_now)) ?: need(s(R.string.end_now))).click()
        need(s(R.string.start_shift), 30_000)
        photo("ma-fertig")
        tabs("ma", isLead = false)
        chat("ma")
        areas("ma", isLead = false)
        signOut()
        assertTrue(problems.joinToString("\n"), problems.isEmpty())
    }

    @Test
    fun leitung() {
        demo(R.string.demo_as_lead)
        photo("le-heute")
        tabs("le", isLead = true)
        areas("le", isLead = true)
        signOut()
        assertTrue(problems.joinToString("\n"), problems.isEmpty())
    }

    /** Erstes Gespräch öffnen, Regeln bestätigen, schreiben. */
    private fun chat(prefix: String) {
        bar(R.string.tab_chat)
        Thread.sleep(2_000)
        fresh()
        val row = device.findObjects(By.clickable(true)).firstOrNull { o ->
            val box = runCatching { o.visibleBounds }.getOrNull()
            box != null && box.top > device.displayHeight / 10 && box.width() > device.displayWidth / 2
        }
        if (row == null) {
            problems += "$prefix: kein Gespräch"
            return
        }
        row.click()
        Thread.sleep(2_500)
        photo("$prefix-gespraech")
        find(s(R.string.rules_ok), 5_000)?.click()
        val field = device.wait(Until.findObject(By.clazz("android.widget.EditText")), 15_000)
        if (field == null) {
            problems += "$prefix: kein Eingabefeld"
        } else {
            field.click()
            field.text = "Hallo vom Prüfstand"
            val send = device.wait(Until.findObject(By.desc(s(R.string.send))), 5_000)
            if (send == null) problems += "$prefix: Senden fehlt" else send.click()
            Thread.sleep(3_000)
            photo("$prefix-geschrieben")
            if (!device.hasObject(By.text("Hallo vom Prüfstand"))) problems += "$prefix: Nachricht nicht zu sehen"
        }
        device.findObject(By.desc(s(R.string.close)))?.click()
        find(s(R.string.tab_today), 8_000)
    }
}
