package de.schifta.app.ui.home

import de.schifta.app.ui.components.LocalPhotos
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.runtime.produceState
import androidx.compose.runtime.getValue
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.SiteRecord

/** Aussehen je Objekt: gewählte Farbe und Bild vom Server, sonst aus dem Namen. Dieselben Regeln wie SiteIcons.swift. */
class SiteLooks(records: List<SiteRecord>) {
    private val byName = records.associateBy { it.name.trim().lowercase() }

    fun color(name: String): Color {
        val rec = byName[name.trim().lowercase()]
        parse(rec?.color)?.let { return it }
        return Color(KINDS[rec?.icon] ?: guess(name))
    }

    fun photo(name: String): String? = byName[name.trim().lowercase()]?.imageUrl?.takeIf { it.isNotBlank() }

    private fun parse(hex: String?): Color? {
        if (hex == null || hex.length != 7 || hex[0] != '#') return null
        return hex.drop(1).toLongOrNull(16)?.let { Color(0xFF000000 or it) }
    }

    private companion object {
        val KINDS = mapOf(
            "praxis" to 0xFFE0483A, "klinik" to 0xFFC2364F, "buero" to 0xFF2F7DE1, "fitness" to 0xFF3F6FB5, "schule" to 0xFF5B5BD6,
            "kita" to 0xFFE25C9B, "hotel" to 0xFF8E5CE6, "gastro" to 0xFFD69A1E, "laden" to 0xFF18A3A3, "lager" to 0xFF5F6F86,
            "wohnen" to 0xFF2FA36B, "treppenhaus" to 0xFF6B7280, "bank" to 0xFF3C8D5A, "auto" to 0xFF3A4A5C, "werkstatt" to 0xFF4A5568,
            "kirche" to 0xFF8A7A64, "sonst" to 0xFF3A4A5C,
        )
        val WORDS = listOf(
            "praxis" to listOf("praxis", "arzt", "dr.", "zahn", "physio", "therap"),
            "klinik" to listOf("klinik", "krankenhaus", "pflege", "senioren"),
            "fitness" to listOf("fitness", "gym", "injoy", "sport", "studio", "mcfit"),
            "schule" to listOf("schule", "uni", "akademie", "gymnasium"),
            "kita" to listOf("kita", "kindergarten", "krippe", "hort"),
            "hotel" to listOf("hotel", "pension", "gästehaus", "hostel"),
            "gastro" to listOf("restaurant", "café", "cafe", "gasthof", "bistro", "bar ", "bäckerei", "kantine"),
            "laden" to listOf("laden", "shop", "markt", "boutique", "store", "apotheke"),
            "lager" to listOf("lager", "halle", "logistik", "cargo"),
            "treppenhaus" to listOf("treppenhaus", "stiege"),
            "wohnen" to listOf("wohnung", "haus", "villa", "wohnanlage", "whg"),
            "bank" to listOf("bank", "sparkasse", "versicherung"),
            "auto" to listOf("auto", "kfz"),
            "werkstatt" to listOf("werkstatt", "handwerk"),
            "kirche" to listOf("kirche", "rathaus", "amt", "gemeinde"),
            "buero" to listOf("büro", "buero", "office", "kanzlei", "agentur", "gmbh"),
        )
        val SPREAD = listOf(0xFF2F7DE1, 0xFF8E5CE6, 0xFF18A3A3, 0xFFE25C9B, 0xFFD69A1E, 0xFF2FA36B, 0xFF5B5BD6)

        fun guess(name: String): Long {
            val n = name.lowercase()
            WORDS.firstOrNull { (_, words) -> words.any { it in n } }?.let { return KINDS.getValue(it.first) }
            var h = 0
            n.codePoints().forEach { h = (h * 31 + it) and 0xFFFF }
            return SPREAD[h % SPREAD.size]
        }
    }
}

val LocalSites = compositionLocalOf { SiteLooks(emptyList()) }

/** Verlauf der farbigen Karte (CardWave auf dem iPhone); in der Pause dunkler. */
fun cardWave(color: Color, calm: Boolean = false): Brush = Brush.linearGradient(
    0f to lerp(color, Color.White, if (calm) 0.05f else 0.14f),
    0.5f to color,
    1f to lerp(color, Color.Black, if (calm) 0.42f else 0.24f),
    start = Offset.Zero,
    end = Offset.Infinite,
)

/** Zeichen des Objekts auf ruhiger Kachel: weiß auf der farbigen Karte, sonst ein Hauch der Objektfarbe. */
@Composable
fun SiteMark(name: String, size: Dp = 44.dp, onColor: Boolean = false) {
    Box(
        Modifier.size(size).clip(RoundedCornerShape(size * 0.32f)).background(if (onColor) Color.White else LocalSites.current.color(name).copy(alpha = 0.16f)),
        contentAlignment = Alignment.Center,
    ) {
        Image(painterResource(R.drawable.i3d_objekte), contentDescription = null, modifier = Modifier.size(size * 0.7f))
    }
}

/** Bild des Objekts, ohne Bild das Zeichen. */
@Composable
fun SiteThumb(name: String, size: Dp = 64.dp) {
    val photos = LocalPhotos.current
    val address = LocalSites.current.photo(name)
    val picture by produceState(address?.let { photos?.now(it) }, address) { value = address?.let { photos?.load(it) } }
    val shot = picture
    if (shot == null) SiteMark(name, size) else Image(shot.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.size(size).clip(RoundedCornerShape(size * 0.32f)))
}
