package de.schifta.app

import android.app.LocaleManager
import android.content.Intent
import android.graphics.Rect
import android.os.Build
import android.os.LocaleList
import android.view.accessibility.AccessibilityNodeInfo
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

/**
 * Tippt jede Taste der App an, die es finden kann, wie `ios/StundelloKlick`: gegen einen eigenen Prüf-Server, nie gegen echte Daten.
 * Ergebnis im Ordner „klick" der App: Bilder und klick-ROLLE.txt. Aufruf in .github/workflows/klick.yml.
 */
@RunWith(AndroidJUnit4::class)
class KlickTest {
    private val tools = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(tools)
    private val context = tools.targetContext
    private val dir = File(context.filesDir, "klick").apply { mkdirs() }
    private val minutes = InstrumentationRegistry.getArguments().getString("minuten")?.toDoubleOrNull() ?: 20.0
    private var role = ""
    private var stop = 0L
    private var shots = 0
    private var taps = 0
    private val done = sortedSetOf<String>()
    private val screens = mutableSetOf<String>()
    private val walked = mutableSetOf<String>()
    private var tabs = emptyList<String>()
    private val found = mutableListOf<String>()

    private val never = listOf("Abmelden", "Konto löschen", "Demo beenden", "Demo verlassen", "Anrufen")
    private val back = listOf("Zurück", "Schließen", "Abbrechen", "Fertig", "Später", "Nicht jetzt", "Nein", "Verwerfen", "Überspringen", "OK")
    private val trouble = listOf("hat nicht geklappt", "Hat nicht geklappt", "Keine Verbindung", "keine Verbindung", "Bitte aktualisiere", "nicht erreichbar", "Internal", "undefined", "NaN", "Application error")

    private data class Key(val label: String, val at: Rect)
    private data class Page(val keys: List<Key>, val words: List<String>, val sign: String)

    @Test fun leitung() = run("leitung", "Als Leitung ansehen", listOf("Heute", "Team", "Objekte", "Plan", "Mehr"))
    @Test fun mitarbeit() = run("mitarbeit", "Als Mitarbeiter ansehen", listOf("Heute", "Aufgaben", "Plan", "Chat", "Mehr"))

    private fun run(name: String, door: String, all: List<String>) {
        role = name
        tabs = all
        if (Build.VERSION.SDK_INT >= 33) context.getSystemService(LocaleManager::class.java).applicationLocales = LocaleList.forLanguageTags("de-DE")
        Thread.sleep(1_500)
        launch()
        if (!enter(door)) { note("ABBRUCH", "Die Demo ließ sich nicht öffnen", emptyList()); shot("abbruch"); save(); assertTrue("Demo öffnet nicht", false) }
        val share = (minutes * 60_000 / tabs.size).toLong()
        for (t in tabs) {
            stop = System.currentTimeMillis() + share
            if (!tab(t)) { note("FEHLT", "Reiter $t nicht gefunden", emptyList()); continue }
            walk(listOf(t), 0)
        }
        save()
        assertTrue("Die App ist abgestürzt, siehe klick-$role.txt", found.none { it.startsWith("ABSTURZ") })
    }

    private fun launch() {
        val intent = context.packageManager.getLaunchIntentForPackage(context.packageName)!!
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
        device.wait(Until.hasObject(By.pkg(context.packageName).depth(0)), 30_000)
        Thread.sleep(2_000)
    }

    private fun enter(door: String): Boolean {
        val end = System.currentTimeMillis() + 180_000
        while (System.currentTimeMillis() < end) {
            system()
            val p = page()
            if (p != null) {
                if (p.keys.any { it.label.startsWith("Plan") && it.at.centerY() > device.displayHeight * 0.85 }) return true
                val k = p.keys.firstOrNull { it.label == door } ?: p.keys.firstOrNull { it.label == "Demo ansehen" } ?: p.keys.firstOrNull { it.label in listOf("Überspringen", "Später", "Nicht jetzt") }
                if (k != null) tap(k)
            }
            Thread.sleep(2_000)
        }
        return false
    }

    // Lesen: der ganze Bildschirm in einem Zug

    private fun page(): Page? {
        if (Build.VERSION.SDK_INT >= 34) tools.uiAutomation.clearCache()
        val root = tools.uiAutomation.rootInActiveWindow ?: return null
        if (root.packageName != context.packageName) return null
        val keys = mutableListOf<Key>()
        val words = mutableListOf<String>()
        val room = Rect(0, 0, device.displayWidth, device.displayHeight)
        fun name(n: AccessibilityNodeInfo): String = (n.contentDescription ?: n.text)?.toString()?.trim().orEmpty()
        fun inside(n: AccessibilityNodeInfo, deep: Int): String {
            val own = name(n)
            if (own.isNotEmpty() || deep > 6) return own
            return (0 until n.childCount).mapNotNull { n.getChild(it) }.map { inside(it, deep + 1) }.filter { it.isNotEmpty() }.joinToString(", ").take(120)
        }
        fun visit(n: AccessibilityNodeInfo, deep: Int) {
            if (deep > 60) return
            val r = Rect().also { n.getBoundsInScreen(it) }
            if (n.isVisibleToUser && r.width() > 6 && r.height() > 6 && room.contains(r.centerX(), r.centerY())) {
                if ((n.isClickable || n.isCheckable) && n.isEnabled) inside(n, 0).takeIf { it.isNotEmpty() }?.let { keys += Key(it, r) }
                n.text?.toString()?.trim()?.takeIf { it.isNotEmpty() }?.let { words += it }
            }
            for (i in 0 until n.childCount) n.getChild(i)?.let { visit(it, deep + 1) }
        }
        visit(root, 0)
        val sign = (words.take(14) + keys.take(10).map { it.label }).map { w -> w.filter { it.isLetter() } }.filter { it.length > 2 }.joinToString("|").take(420)
        return Page(keys, words, sign)
    }

    private fun same(a: String, b: String): Boolean {
        if (a == b) return true
        val x = a.split("|").toSet(); val y = b.split("|").toSet()
        if (x.isEmpty() || y.isEmpty()) return false
        return x.intersect(y).size.toDouble() / minOf(x.size, y.size) > 0.8 && kotlin.math.abs(x.size - y.size) < 6
    }

    // Gehen

    private fun walk(path: List<String>, depth: Int) {
        val start = page()?.sign ?: return
        if (screens.add(start.take(160))) shot(path.joinToString(" › "))
        page()?.let { check(it, path) }
        var scrolls = 0
        while (System.currentTimeMillis() < stop) {
            val here = page() ?: return
            // Immer frisch lesen: nach einem Weg hin und zurück liegen die Tasten woanders.
            val k = here.keys.firstOrNull { k ->
                never.none { k.label.contains(it) } && k.label !in back && !(k.at.centerY() > device.displayHeight * 0.88 && bar(here)) && id(path, k) !in done
            }
            if (k == null) {
                if (scrolls++ >= (if (depth == 0) 7 else 4)) return
                val before = here.keys.map { it.label }
                val x = device.displayWidth / 2
                device.swipe(x, device.displayHeight * 72 / 100, x, device.displayHeight * 28 / 100, 20)
                Thread.sleep(700)
                if (!alive(path) || page()?.keys?.map { it.label } == before) return
                continue
            }
            done.add(id(path, k)); tap(k); taps++
            Thread.sleep(1_000); system()
            val way = path + k.label
            if (alive(way)) {
                val now = page() ?: continue
                check(now, way)
                if (same(now.sign, start)) continue
                // Dieselbe Seite über einen anderen Weg: einmal ansehen genügt.
                if (depth < 3 && walked.add(now.sign.take(160))) walk(way, depth + 1) else if (screens.add(now.sign.take(160))) shot(way.joinToString(" › "))
            }
            if (!returnHome(start, path)) return
        }
    }

    private fun id(path: List<String>, k: Key) = path.joinToString("/") + "/" + k.label.filter { !it.isDigit() }

    /** Die Leiste unten ist zu sehen: Hauptseite oder Unterseite, von hier kommt man überall hin. */
    private fun bar(p: Page) = p.keys.count { k -> k.at.centerY() > device.displayHeight * 0.88 && tabs.any { k.label.startsWith(it) } } >= 3

    /** Zurück dorthin, woher der Tipp kam. Ohne die Leiste unten muss die Zurück-Taste aus der Seite führen, sonst ist es eine Sackgasse. */
    private fun returnHome(sign: String, path: List<String>): Boolean {
        repeat(6) {
            if (!alive(path)) return reopen(path)
            val p = page() ?: return false
            if (same(p.sign, sign)) return true
            if (bar(p)) return reopen(path)
            device.pressBack()
            Thread.sleep(900); system()
        }
        if (page()?.let { bar(it) } == true) return reopen(path)
        note("KEIN WEG ZURÜCK", page()?.words?.take(4)?.joinToString(", ").orEmpty(), path); shot("kein-zurueck")
        launch()
        return reopen(path)
    }

    /** Den Weg noch einmal gehen. */
    private fun reopen(path: List<String>): Boolean {
        if (!tab(path[0])) return false
        for (label in path.drop(1)) {
            var k = page()?.keys?.firstOrNull { it.label == label }
            var i = 0
            while (k == null && i++ < 4) {
                val x = device.displayWidth / 2
                device.swipe(x, device.displayHeight * 72 / 100, x, device.displayHeight * 28 / 100, 20); Thread.sleep(700)
                k = page()?.keys?.firstOrNull { it.label == label }
            }
            tap(k ?: return false); Thread.sleep(1_200); system()
        }
        return true
    }

    private fun tab(name: String): Boolean {
        repeat(4) {
            val k = page()?.keys?.filter { it.label.startsWith(name) && it.at.centerY() > device.displayHeight * 0.85 }?.maxByOrNull { it.at.centerY() }
            if (k != null) { tap(k); Thread.sleep(500); tap(k); Thread.sleep(1_800); return true }
            device.pressBack(); Thread.sleep(1_200)
            if (device.currentPackageName != context.packageName) launch()
        }
        return false
    }

    private fun tap(k: Key) { device.click(k.at.centerX(), k.at.centerY()) }

    /** Fragen des Systems beantworten, damit es weitergeht. */
    private fun system() {
        val ids = listOf("com.android.permissioncontroller:id/permission_allow_foreground_only_button", "com.android.permissioncontroller:id/permission_allow_button", "com.android.permissioncontroller:id/permission_allow_one_time_button", "android:id/aerr_wait")
        ids.firstNotNullOfOrNull { device.findObject(By.res(it)) }?.let { it.click(); Thread.sleep(900) }
    }

    private fun alive(path: List<String>): Boolean {
        val crash = device.findObject(By.res("android:id/aerr_close")) ?: device.findObject(By.res("android:id/aerr_restart"))
        if (crash != null) { note("ABSTURZ", "Android meldet: App angehalten", path); shot("absturz"); crash.click(); Thread.sleep(1_500); launch(); return false }
        if (device.currentPackageName == context.packageName) return true
        note("VERLÄSST DIE APP", device.currentPackageName.orEmpty(), path)
        device.pressBack(); Thread.sleep(1_300)
        if (device.currentPackageName == context.packageName) return true
        launch()
        return false
    }

    // Festhalten

    private fun check(p: Page, path: List<String>) {
        p.words.filter { w -> trouble.any { w.contains(it) } }.forEach { w ->
            if (done.add("fehler/" + path.last() + w.take(140))) { note("FEHLER", w.take(140), path); shot("fehler") }
        }
        if (p.words.isEmpty() && p.keys.size < 2 && done.add("leer/" + path.joinToString())) { note("LEER", "Der Bildschirm zeigt nichts", path); shot("leer") }
    }
    private fun note(kind: String, text: String, path: List<String>) { found += "$kind | ${path.joinToString(" › ")} | $text | Bild $role-%03d".format(shots); save() }
    private fun shot(name: String) {
        val clean = name.map { if (it.isLetterOrDigit() || it == ' ' || it == '›') it else '-' }.joinToString("").take(80)
        device.takeScreenshot(File(dir, "$role-%03d $clean.png".format(shots++)), 0.35f, 80)
    }
    private fun save() {
        File(dir, "klick-$role.txt").writeText("Rolle $role: $taps Tasten angetippt, ${screens.size} Bildschirme, ${found.size} Auffälligkeiten\n\n" + found.joinToString("\n") + "\n\nAngetippt:\n" + done.filter { !it.startsWith("fehler/") }.joinToString("\n"))
    }
}
