package de.schifta.app.core

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import de.schifta.app.BuildConfig
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Hält das Sitzungs-Cookie der Web-API (`tmax_session`) — und nur dieses.
 * Gespeichert wird es verschlüsselt (AES-GCM, Schlüssel im Android Keystore,
 * verlässt das Gerät nie). Der Server erneuert das Cookie von sich aus
 * (Middleware, alle 24 Stunden): jede Antwort darf es ersetzen.
 */
class SessionStore(context: Context, baseUrl: HttpUrl) : CookieJar {
    private val prefs = context.getSharedPreferences("session", Context.MODE_PRIVATE)
    private val host = baseUrl.host
    private val lock = Any()

    @Volatile private var value: String? = null
    @Volatile private var expiresAt: Long = 0L

    init {
        val stored = prefs.getString(KEY_VALUE, null)
        val until = prefs.getLong(KEY_EXPIRES, 0L)
        if (stored != null && until > System.currentTimeMillis()) {
            value = decrypt(stored)
            expiresAt = until
        }
        if (value == null) prefs.edit().clear().apply()
    }

    val hasSession: Boolean get() = value != null && expiresAt > System.currentTimeMillis()

    /** `name=wert` für die eingebetteten Bereiche, sonst null. */
    fun cookiePair(): String? = value?.takeIf { hasSession }?.let { "$COOKIE=$it" }

    fun clear() = synchronized(lock) {
        value = null
        expiresAt = 0L
        prefs.edit().clear().apply()
    }

    /** Nur im Testbau gegen den Prüf-Server auf demselben Rechner (http). In der echten App geht die Sitzung nie ohne https hinaus. */
    private val localTest = BuildConfig.DEBUG && !baseUrl.isHttps

    override fun loadForRequest(url: HttpUrl): List<Cookie> {
        val v = value ?: return emptyList()
        if (url.host != host || (!url.isHttps && !localTest) || expiresAt <= System.currentTimeMillis()) return emptyList()
        return listOf(
            Cookie.Builder().name(COOKIE).value(v).domain(host).path("/").httpOnly().secure().expiresAt(expiresAt).build(),
        )
    }

    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        if (url.host != host) return
        val cookie = cookies.lastOrNull { it.name == COOKIE } ?: return
        synchronized(lock) {
            if (cookie.value.isEmpty() || cookie.expiresAt <= System.currentTimeMillis()) {
                clear()
            } else {
                value = cookie.value
                expiresAt = cookie.expiresAt
                val sealed = encrypt(cookie.value)
                if (sealed != null) {
                    prefs.edit().putString(KEY_VALUE, sealed).putLong(KEY_EXPIRES, cookie.expiresAt).apply()
                }
                // Ohne Keystore bleibt die Sitzung nur im Arbeitsspeicher — nie im Klartext auf der Platte.
            }
        }
    }

    // ── Verschlüsselung ────────────────────────────────────────────────

    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return generator.generateKey()
    }

    private fun encrypt(plain: String): String? = runCatching {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key())
        val iv = cipher.iv
        val data = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
        Base64.encodeToString(iv, Base64.NO_WRAP) + ":" + Base64.encodeToString(data, Base64.NO_WRAP)
    }.getOrNull()

    private fun decrypt(sealed: String): String? = runCatching {
        val (ivPart, dataPart) = sealed.split(":", limit = 2)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, Base64.decode(ivPart, Base64.NO_WRAP)))
        String(cipher.doFinal(Base64.decode(dataPart, Base64.NO_WRAP)), Charsets.UTF_8)
    }.getOrNull()

    private companion object {
        const val COOKIE = "tmax_session"
        const val KEY_ALIAS = "schifta_session"
        const val KEY_VALUE = "v"
        const val KEY_EXPIRES = "e"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
    }
}
