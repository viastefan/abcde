package de.schifta.app.core

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.provider.OpenableColumns
import android.util.LruCache
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.math.max

/** Foto oder Datei, fertig zum Hochladen. */
class Attachment(val name: String, val type: String, val data: ByteArray)

object Attachments {
    private const val MAX_FILE = 25 * 1024 * 1024
    private const val MAX_SIDE = 2000

    /** Liest die gewählte Datei; null = nicht lesbar oder größer als 25 MB. Nicht auf dem Haupt-Thread rufen. */
    fun read(context: Context, uri: Uri): Attachment? = runCatching {
        val resolver = context.contentResolver
        var name = "Datei"
        var size = -1L
        resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { c ->
            if (c.moveToFirst()) {
                if (!c.isNull(0)) name = c.getString(0)
                if (!c.isNull(1)) size = c.getLong(1)
            }
        }
        val type = resolver.getType(uri) ?: "application/octet-stream"
        val photo = type.startsWith("image/") && type != "image/gif"
        // Fotos werden ohnehin kleiner gerechnet, alles andere darf höchstens 25 MB haben.
        if (size > (if (photo) 4L * MAX_FILE else MAX_FILE.toLong())) return null
        val raw = resolver.openInputStream(uri)?.use { it.readBytes() } ?: return null
        if (photo) {
            val jpeg = shrink(raw)
            if (jpeg != null) return Attachment(name.substringBeforeLast('.') + ".jpg", "image/jpeg", jpeg)
        }
        if (raw.isEmpty() || raw.size > MAX_FILE) null else Attachment(name, type, raw)
    }.getOrNull()

    /** Objektbild: quer zugeschnitten (7:4) und klein genug für eine Anfrage. */
    fun cover(raw: ByteArray): ByteArray? {
        val b = decode(raw, 1400) ?: return null
        val w = minOf(b.width, b.height * 7 / 4)
        val h = w * 4 / 7
        val cut = Bitmap.createBitmap(b, (b.width - w) / 2, (b.height - h) / 2, max(1, w), max(1, h))
        val small = if (w > 1400) Bitmap.createScaledBitmap(cut, 1400, 800, true) else cut
        return ByteArrayOutputStream().also { small.compress(Bitmap.CompressFormat.JPEG, 82, it) }.toByteArray()
    }

    /** Profilbild: quadratisch, oben etwas mehr als unten, damit kein Kopf angeschnitten wird. */
    fun face(raw: ByteArray): ByteArray? {
        val b = decode(raw, 1200) ?: return null
        val s = minOf(b.width, b.height)
        val cut = Bitmap.createBitmap(b, (b.width - s) / 2, (b.height - s) / 5, max(1, s), max(1, s))
        val small = if (s > 1000) Bitmap.createScaledBitmap(cut, 1000, 1000, true) else cut
        return ByteArrayOutputStream().also { small.compress(Bitmap.CompressFormat.JPEG, 86, it) }.toByteArray()
    }

    private fun shrink(raw: ByteArray): ByteArray? {
        val bitmap = decode(raw, MAX_SIDE) ?: return null
        val side = max(bitmap.width, bitmap.height)
        val small = if (side > MAX_SIDE) {
            val k = MAX_SIDE.toFloat() / side
            Bitmap.createScaledBitmap(bitmap, max(1, (bitmap.width * k).toInt()), max(1, (bitmap.height * k).toInt()), true)
        } else {
            bitmap
        }
        return ByteArrayOutputStream().also { small.compress(Bitmap.CompressFormat.JPEG, 82, it) }.toByteArray()
    }

    /** Speicherschonend lesen und so drehen, wie das Foto aufgenommen wurde. */
    fun decode(raw: ByteArray, wanted: Int): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(raw, 0, raw.size, bounds)
        val side = max(bounds.outWidth, bounds.outHeight)
        if (side <= 0) return null
        var sample = 1
        while (side / (sample * 2) >= wanted) sample *= 2
        val bitmap = BitmapFactory.decodeByteArray(raw, 0, raw.size, BitmapFactory.Options().apply { inSampleSize = sample }) ?: return null
        val turn = runCatching {
            when (ExifInterface(ByteArrayInputStream(raw)).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                else -> 0f
            }
        }.getOrDefault(0f)
        if (turn == 0f) return bitmap
        return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, Matrix().apply { postRotate(turn) }, true)
    }
}

/** Fotos aus Chat und Profil: erst Arbeitsspeicher, dann Ablage auf dem Gerät, dann Server. */
class ChatImages(context: Context, private val api: ApiClient) {
    private val dir = File(context.cacheDir, "chat")
    private val memory = object : LruCache<String, Bitmap>((Runtime.getRuntime().maxMemory() / 8).coerceAtMost(48L * 1024 * 1024).toInt()) {
        override fun sizeOf(key: String, value: Bitmap): Int = value.byteCount
    }

    fun now(id: String): Bitmap? = memory.get(id)

    /** [side]: so groß wird es höchstens gelesen. */
    suspend fun load(id: String, side: Int = 900): Bitmap? = now(id) ?: withContext(Dispatchers.IO) {
        // Eine Adresse (Profilbild) oder die Nummer eines Chat-Fotos.
        val address = if (id.contains('/')) id else "/api/chat/file?id=$id"
        val file = File(dir, if (id.contains('/')) "p" + Integer.toHexString(id.hashCode()) + id.length else id.filter { it.isLetterOrDigit() || it == '-' })
        runCatching {
            if (file.length() == 0L) {
                // Erst ganz laden, dann umbenennen: ein Abbruch lässt kein halbes Bild zurück.
                val part = File(dir, file.name + ".teil")
                api.image(address, part)
                part.renameTo(file)
            }
            Attachments.decode(file.readBytes(), side)?.also { memory.put(id, it) }
        }.getOrNull()
    }

    fun clear() {
        memory.evictAll()
        runCatching { dir.deleteRecursively() }
    }
}
