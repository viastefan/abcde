package de.schifta.app.core

import android.content.Context
import androidx.appcompat.app.AppCompatDelegate

/**
 * Kleine Geräte-Einstellungen (keine persönlichen Daten): Darstellung,
 * Standort-Entscheidung, Demo-Kennzeichen. Bewusst SharedPreferences —
 * synchron lesbar, damit beim Start nichts umspringt.
 */
class Settings(context: Context) {
    private val prefs = context.getSharedPreferences("settings", Context.MODE_PRIVATE)

    /** Zeichen-Stil: Linie (Standard) oder 3D. Gilt sofort (`IconStyle`). */
    var icons3d: Boolean
        get() = prefs.getBoolean("icons3d", false)
        set(v) {
            prefs.edit().putBoolean("icons3d", v).apply()
            de.schifta.app.ui.theme.IconStyle.is3d = v
        }

    init { de.schifta.app.ui.theme.IconStyle.is3d = prefs.getBoolean("icons3d", false) }

    /** "system" | "light" | "dark". Hell ist der Standard (Stefan, 17.12.2026). */
    var theme: String
        get() = prefs.getString("theme", "light") ?: "light"
        set(v) {
            prefs.edit().putString("theme", v).apply()
            applyTheme()
        }

    fun applyTheme() {
        AppCompatDelegate.setDefaultNightMode(
            when (theme) {
                "light" -> AppCompatDelegate.MODE_NIGHT_NO
                "dark" -> AppCompatDelegate.MODE_NIGHT_YES
                else -> AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM
            },
        )
    }

    /**
     * Standort-Entscheidung in der App (vor dem System-Dialog):
     * "unset" = noch nie gefragt · "yes" = einverstanden · "no" = ohne Standort.
     */
    var locationChoice: String
        get() = prefs.getString("location", "unset") ?: "unset"
        set(v) = prefs.edit().putString("location", v).apply()

    /** Countdown auf dem Sperrbildschirm (Countdown.kt). Erst nach dem Einschalten in „Mehr". */
    var countdown: Boolean
        get() = prefs.getBoolean("countdown", false)
        set(v) = prefs.edit().putBoolean("countdown", v).apply()

    /** Sitzung stammt aus „Demo ansehen" (Beispieldaten). */
    var demo: Boolean
        get() = prefs.getBoolean("demo", false)
        set(v) = prefs.edit().putBoolean("demo", v).apply()

    /** Zuletzt gewähltes Objekt für den Start. */
    var lastLabel: String?
        get() = prefs.getString("label", null)
        set(v) = prefs.edit().putString("label", v).apply()

    /** Problem-Nachrichten, die ohne Netz geschrieben wurden (je eine JSON-Zeile). Gehen mit dem Konto. */
    var problems: List<String>
        get() = prefs.getString("problems", null)?.split('\n')?.filter { it.isNotBlank() }.orEmpty()
        set(v) = prefs.edit().putString("problems", v.joinToString("\n")).apply()

    fun clearAccount() {
        prefs.edit().remove("problems").remove("demo").remove("label").apply()
    }
}
