package de.schifta.app.core

import android.content.Context
import kotlinx.serialization.KSerializer
import java.io.File

/**
 * Letzter Stand je Ansicht als JSON-Datei im privaten App-Ordner: die App
 * zeigt ihn sofort und lädt dahinter frisch (kein Flackern). Wird beim
 * Abmelden und beim Löschen des Kontos vollständig entfernt.
 */
class Cache(context: Context) {
    private val dir = File(context.filesDir, "state")

    fun <T> read(key: String, serializer: KSerializer<T>): T? = runCatching {
        val file = File(dir, "$key.json")
        if (!file.exists()) null else ApiClient.json.decodeFromString(serializer, file.readText())
    }.getOrNull()

    fun <T> write(key: String, serializer: KSerializer<T>, value: T) {
        runCatching {
            dir.mkdirs()
            File(dir, "$key.json").writeText(ApiClient.json.encodeToString(serializer, value))
        }
    }

    fun clear() {
        runCatching { dir.deleteRecursively() }
    }
}
