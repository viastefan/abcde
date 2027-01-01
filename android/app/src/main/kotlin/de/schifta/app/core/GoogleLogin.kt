package de.schifta.app.core

import android.content.Context
import android.net.Uri
import android.util.Base64
import de.schifta.app.BuildConfig
import de.schifta.app.ui.Intents
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.security.MessageDigest
import java.security.SecureRandom

/**
 * Anmelden mit Google wie auf dem iPhone: Der Anbieter läuft im Browser des Geräts, zurück kommt
 * ein Einmal-Code über `schifta://auth`. Den Schlüssel dazu kennt nur diese App; er liegt kurz auf
 * dem Gerät, falls Android die App währenddessen beendet.
 */
object GoogleLogin {
    sealed interface Result {
        data class Code(val code: String, val verifier: String) : Result
        data object Failed : Result
    }

    private val _result = MutableStateFlow<Result?>(null)
    val result: StateFlow<Result?> = _result.asStateFlow()

    private fun b64(bytes: ByteArray) = Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)

    /** Öffnet die Anmeldung von Google oder Apple im Browser. */
    fun start(context: Context, provider: String = "google"): Boolean {
        val bytes = ByteArray(32).also { SecureRandom().nextBytes(it) }
        val verifier = b64(bytes)
        val challenge = b64(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray()))
        context.getSharedPreferences("google_login", Context.MODE_PRIVATE).edit().putString("v", verifier).apply()
        val url = Uri.parse(BuildConfig.BASE_URL + "/api/auth/oauth/$provider").buildUpon()
            .appendQueryParameter("from", "app")
            .appendQueryParameter("ch", challenge)
            .build()
        return Intents.openUrl(context, url.toString(), ask = false)
    }

    /** Rückweg aus dem Browser (`schifta://auth?code=…`). Liefert true, wenn die Adresse dazugehört. */
    fun handle(context: Context, data: Uri?): Boolean {
        if (data == null || data.scheme != "schifta" || data.host != "auth") return false
        val prefs = context.getSharedPreferences("google_login", Context.MODE_PRIVATE)
        val verifier = prefs.getString("v", null)
        val code = data.getQueryParameter("code")
        prefs.edit().remove("v").apply()
        _result.value = if (!code.isNullOrBlank() && !verifier.isNullOrBlank()) Result.Code(code, verifier) else Result.Failed
        return true
    }

    fun consume() {
        _result.value = null
    }
}
