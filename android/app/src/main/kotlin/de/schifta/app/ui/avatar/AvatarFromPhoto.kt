package de.schifta.app.ui.avatar

import android.graphics.Bitmap
import android.graphics.PointF
import android.media.FaceDetector
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Liest aus einem Foto ab, wie der Avatar aussehen soll: Hautton, Haarfarbe, Haarlänge, Bart, Farbe der Kleidung, wie AvatarFromPhoto.swift.
 * Alles auf dem Gerät, das Foto wird dafür nicht verschickt. Erkannt werden nur Farben und Flächen, keine Person.
 */
object AvatarFromPhoto {
    private class C(val r: Double, val g: Double, val b: Double) {
        val light get() = 0.299 * r + 0.587 * g + 0.114 * b
        fun far(o: C): Double {
            val m = (r + o.r) / 2
            return sqrt((2 + m / 256) * (r - o.r) * (r - o.r) + 4 * (g - o.g) * (g - o.g) + (2 + (255 - m) / 256) * (b - o.b) * (b - o.b))
        }
    }
    private fun rgb(hex: String) = hex.toInt(16).let { C((it shr 16 and 255).toDouble(), (it shr 8 and 255).toDouble(), (it and 255).toDouble()) }
    private fun near(c: C, part: String): String = AvatarLists.colors.getValue(part).minBy { rgb(it).far(c) }

    suspend fun read(photo: Bitmap): Map<String, String>? = withContext(Dispatchers.Default) { runCatching { work(photo) }.getOrNull() }

    private fun work(photo: Bitmap): Map<String, String>? {
        val k = min(1f, 720f / max(photo.width, photo.height))
        // Die Gesichtssuche von Android verlangt eine gerade Breite und RGB_565.
        val w = (photo.width * k).toInt() / 2 * 2
        val h = (photo.height * k).toInt()
        val small = Bitmap.createScaledBitmap(photo, w, h, true)
        val found = arrayOfNulls<FaceDetector.Face>(3)
        FaceDetector(w, h, 3).findFaces(small.copy(Bitmap.Config.RGB_565, false), found)
        val face = found.filterNotNull().maxByOrNull { it.eyesDistance() } ?: return null
        val mid = PointF().also(face::getMidPoint)
        val d = face.eyesDistance()
        val fw = d * 2.3f
        val fh = d * 2.5f
        val fx = mid.x - fw / 2
        val fy = mid.y - d * 0.95f

        fun patch(x0: Double, x1: Double, y0: Double, y1: Double): List<C> = buildList {
            for (i in 0 until 18) for (j in 0 until 18) {
                val x = (fx + fw * (x0 + (x1 - x0) * i / 17)).toInt()
                val y = (fy + fh * (y0 + (y1 - y0) * j / 17)).toInt()
                if (x in 0 until w && y in 0 until h) small.getPixel(x, y).let { p -> add(C((p shr 16 and 255).toDouble(), (p shr 8 and 255).toDouble(), (p and 255).toDouble())) }
            }
        }
        fun middle(c: List<C>): C? {
            if (c.size < 13) return null
            val m = c.sortedBy { it.light }.subList(c.size * 3 / 10, c.size * 7 / 10)
            return C(m.sumOf { it.r } / m.size, m.sumOf { it.g } / m.size, m.sumOf { it.b } / m.size)
        }

        val m = AvatarLists.start.toMutableMap()
        val skin = middle(patch(0.18, 0.36, 0.52, 0.68) + patch(0.64, 0.82, 0.52, 0.68)) ?: return null
        m["skin"] = near(C(min(255.0, skin.r * 1.18), min(255.0, skin.g * 1.16), min(255.0, skin.b * 1.14)), "skin")
        val hair = middle(patch(0.25, 0.75, -0.2, -0.04))
        val front = middle(patch(0.3, 0.7, 0.04, 0.16))
        val bald = hair == null || hair.far(skin) < 70 || (front != null && hair.far(front) < 55 && front.far(skin) < 90)
        if (bald) m["hair"] = "bald" else {
            m["hairColor"] = near(hair!!, "hairColor")
            fun like(c: List<C>) = if (c.isEmpty()) 0.0 else c.count { it.far(hair) < 80 && it.far(skin) > 55 }.toDouble() / c.size
            val side = max(like(patch(-0.28, -0.04, 0.7, 1.05)), like(patch(1.04, 1.28, 0.7, 1.05)))
            val down = max(like(patch(-0.3, 0.0, 1.2, 1.6)), like(patch(1.0, 1.3, 1.2, 1.6)))
            m["hair"] = if (down > 0.4 && side > 0.35) "long" else if (side > 0.4) "bobPart" else "sidePart"
        }
        if (m["hair"] == "sidePart" || bald) {
            val chin = middle(patch(0.32, 0.68, 0.9, 1.02))
            val lip = middle(patch(0.38, 0.62, 0.66, 0.72))
            if (chin != null && chin.far(skin) > 62 && chin.light < skin.light - 20) {
                m["beard"] = "full"
                if (bald) m["hairColor"] = near(chin, "hairColor")
            } else if (lip != null && lip.far(skin) > 85 && lip.light < skin.light - 30) m["beard"] = "mustache"
        }
        middle(patch(0.1, 0.9, 1.65, 2.0))?.let {
            m["clothesColor"] = near(it, "clothesColor")
            m["clothes"] = "crew"
        }
        return m
    }
}
