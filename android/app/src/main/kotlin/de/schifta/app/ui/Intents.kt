package de.schifta.app.ui

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.appcompat.app.AlertDialog
import androidx.core.content.FileProvider
import de.schifta.app.BuildConfig
import de.schifta.app.R
import java.io.File

/** Wege aus der App hinaus: Browser, PDF-Anzeige, Teilen, Mail, System-Einstellungen. */
object Intents {
    val PRIVACY_URL = BuildConfig.BASE_URL + "/datenschutz"
    val TERMS_URL = BuildConfig.BASE_URL + "/agb"
    val IMPRINT_URL = BuildConfig.BASE_URL + "/impressum"
    val DELETE_URL = BuildConfig.BASE_URL + "/konto-loeschen"

    private fun start(context: Context, intent: Intent): Boolean = try {
        context.startActivity(intent)
        true
    } catch (e: ActivityNotFoundException) {
        false
    } catch (e: SecurityException) {
        false
    }

    /**
     * Jeder Verweis ins Internet fragt erst nach (Stefan, 30.12.2026, 02:57): „Du verlässt Stundello", Adresse,
     * „Abbrechen" und „Weiter". Karten-App, Play Store und die Anmeldung öffnen wie bisher ohne Frage (`ask = false`).
     */
    fun openUrl(context: Context, url: String, ask: Boolean = true): Boolean {
        val uri = Uri.parse(url)
        val web = uri.scheme.equals("http", true) || uri.scheme.equals("https", true)
        val activity = activityOf(context)
        if (!ask || !web || activity == null || activity.isFinishing) return start(context, Intent(Intent.ACTION_VIEW, uri))
        val host = uri.host.orEmpty().removePrefix("www.")
        val path = uri.path.orEmpty().let { if (it == "/") "" else it }
        AlertDialog.Builder(activity)
            .setTitle(R.string.leave_title)
            .setMessage(activity.getString(R.string.leave_text) + "\n" + host + path)
            .setNegativeButton(R.string.cancel, null)
            .setPositiveButton(R.string.leave_go) { _, _ -> start(activity, Intent(Intent.ACTION_VIEW, uri)) }
            .show()
        return true
    }

    /**
     * Vor der Kamera fragt die App selbst und sagt, was mit dem Foto geschieht (Stefan, 31.12.2026, 05:24: „Kamera muss davor fragen,
     * Datenschutz streng beachten"). Erst nach „Kamera öffnen" läuft [open]. Die Antwort gilt auf diesem Gerät weiter.
     */
    fun askCamera(context: Context, denied: () -> Unit = {}, open: () -> Unit) {
        val prefs = context.getSharedPreferences("privat", Context.MODE_PRIVATE)
        val activity = activityOf(context)
        if (prefs.getBoolean("kamera-foto", false) || activity == null || activity.isFinishing) return open()
        AlertDialog.Builder(activity)
            .setTitle(R.string.camera_ask_title)
            .setMessage(R.string.camera_ask_text)
            .setNegativeButton(R.string.cancel) { _, _ -> denied() }
            .setOnCancelListener { denied() }
            .setPositiveButton(R.string.camera_ask_go) { _, _ ->
                prefs.edit().putBoolean("kamera-foto", true).apply()
                open()
            }
            .show()
    }

    private tailrec fun activityOf(context: Context?): Activity? = when (context) {
        is Activity -> context
        is ContextWrapper -> activityOf(context.baseContext)
        else -> null
    }

    /** Ziel in der Karten-App zeigen, ohne Karten-App im Browser. */
    fun route(context: Context, goal: String): Boolean =
        start(context, Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=" + Uri.encode(goal)))) ||
            openUrl(context, "https://www.google.com/maps/dir/?api=1&destination=" + Uri.encode(goal), ask = false)

    fun uriFor(context: Context, file: File): Uri =
        FileProvider.getUriForFile(context, context.packageName + ".files", file)

    /** Datei in einer passenden App öffnen (z. B. PDF-Anzeige). */
    fun openFile(context: Context, file: File, mime: String): Boolean {
        val uri = uriFor(context, file)
        val intent = Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, mime)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        return start(context, intent)
    }

    /** Datei über das Teilen-Menü des Geräts weitergeben. */
    fun shareFile(context: Context, file: File, mime: String, title: String): Boolean {
        val uri = uriFor(context, file)
        val send = Intent(Intent.ACTION_SEND)
            .setType(mime)
            .putExtra(Intent.EXTRA_STREAM, uri)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        send.clipData = ClipData.newRawUri(file.name, uri)
        return start(context, Intent.createChooser(send, title))
    }

    /** Text oder Link über das Teilen-Menü des Geräts weitergeben. */
    fun shareText(context: Context, text: String): Boolean =
        start(context, Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null))

    /** Vorbereitete Mail an den Support (z. B. „Nachricht melden"). */
    fun mailSupport(context: Context, subject: String, body: String): Boolean {
        val uri = Uri.parse(
            "mailto:" + BuildConfig.SUPPORT_EMAIL +
                "?subject=" + Uri.encode(subject) + "&body=" + Uri.encode(body),
        )
        return start(context, Intent(Intent.ACTION_SENDTO, uri))
    }

    /** Seite der App in den System-Einstellungen (Berechtigungen ändern). */
    fun openAppSettings(context: Context): Boolean =
        start(
            context,
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null)),
        )
}
