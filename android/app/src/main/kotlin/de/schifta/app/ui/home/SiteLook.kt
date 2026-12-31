package de.schifta.app.ui.home

import androidx.compose.runtime.key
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
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import de.schifta.app.ui.theme.painterResource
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

    /** Branche: gewähltes Zeichen, sonst aus dem Namen. */
    fun kind(name: String): String =
        byName[name.trim().lowercase()]?.icon?.takeIf { it in KINDS } ?: kindOf(name.lowercase()) ?: "sonst"

    fun photo(name: String): String? = byName[name.trim().lowercase()]?.imageUrl?.takeIf { it.isNotBlank() }

    private fun parse(hex: String?): Color? {
        if (hex == null || hex.length != 7 || hex[0] != '#') return null
        return hex.drop(1).toLongOrNull(16)?.let { Color(0xFF000000 or it) }
    }

    private companion object {
        val KINDS = mapOf(
            "praxis" to 0xFF1F7AF0, "klinik" to 0xFF2F7FD6, "buero" to 0xFF1F7AF0, "fitness" to 0xFF1F7AF0, "schule" to 0xFF5B5BD6,
            "kita" to 0xFFE25C9B, "hotel" to 0xFF8E5CE6, "gastro" to 0xFFD69A1E, "laden" to 0xFF18A3A3, "lager" to 0xFF5F6F86,
            "wohnen" to 0xFF2FA36B, "treppenhaus" to 0xFF6B7280, "bank" to 0xFF3C8D5A, "auto" to 0xFF1F7AF0, "werkstatt" to 0xFF4A5568,
            "kirche" to 0xFF8A7A64, "sonst" to 0xFF1F7AF0,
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

        fun kindOf(n: String): String? = WORDS.firstOrNull { (_, words) -> words.any { it in n } }?.first

        fun guess(name: String): Long {
            val n = name.lowercase()
            kindOf(n)?.let { return KINDS.getValue(it) }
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

private val SIGNS = mapOf(
    "praxis" to R.drawable.site_praxis, "klinik" to R.drawable.site_klinik, "buero" to R.drawable.site_buero, "fitness" to R.drawable.site_fitness,
    "schule" to R.drawable.site_schule, "kita" to R.drawable.site_kita, "hotel" to R.drawable.site_hotel, "gastro" to R.drawable.site_gastro,
    "laden" to R.drawable.site_laden, "lager" to R.drawable.site_lager, "wohnen" to R.drawable.site_wohnen, "treppenhaus" to R.drawable.site_treppenhaus,
    "bank" to R.drawable.site_bank, "auto" to R.drawable.site_auto, "werkstatt" to R.drawable.site_werkstatt, "kirche" to R.drawable.site_kirche,
)

/** Beispielbilder je Branche (public/photos), dieselbe Liste wie SiteCover.swift. */
private val STOCK = mapOf(
    "praxis" to listOf("praxis-raum-1"), "klinik" to listOf("praxis-raum-1"), "schule" to listOf("schule-raum-1"), "kita" to listOf("schule-raum-1"),
    "fitness" to listOf("gym-schifta", "studio-putzfee", "handy-arbeit"), "hotel" to listOf("hotel-reinigung-1", "hotel-reinigung-2"),
    "gastro" to listOf("restaurant-reinigung-1", "restaurant-reinigung-2", "gastro-kueche"), "treppenhaus" to listOf("reinigung-treppenhaus"),
    "wohnen" to listOf("boden-reinigung-1", "boden-reinigung-2", "objekt-bad"), "buero" to listOf("buero-raum-1", "team-buero", "glas-reinigung-2"), "bank" to listOf("team-buero", "glas-reinigung-2"),
    "laden" to listOf("fenster-reinigung-1"), "lager" to listOf("reinigungswagen-1"),
)

/** Passende zuerst, dann der Rest zum Auswählen. */
/** Nur echte Räume ohne Menschen (Stefan, 22.12.2026), wie `STOCK_NO_PEOPLE` in lib/sites.ts. */
private val NO_PEOPLE = setOf("praxis-raum-1", "schule-raum-1", "gastro-kueche", "objekt-bad", "buero-raum-1")
fun stockPhotos(kind: String): List<String> = (STOCK[kind].orEmpty() + STOCK.values.flatten()).distinct().filter { it in NO_PEOPLE }

/** Zeichen der Branche in der Objektfarbe auf ruhigem Grund, keine farbige Kachel (Stefan, 26.12.2026, 22:16). */
@Composable
fun SiteMark(name: String, size: Dp = 44.dp, onColor: Boolean = false) {
    val looks = LocalSites.current
    val color = looks.color(name)
    val shape = RoundedCornerShape(size * 0.32f)
    Box(Modifier.size(size).clip(shape).background(if (onColor) Color.White else de.schifta.app.ui.theme.Schifta.colors.fill), contentAlignment = Alignment.Center) {
        Icon(painterResource(SIGNS[looks.kind(name)] ?: R.drawable.site_sonst), contentDescription = null, tint = color, modifier = Modifier.size(size * 0.54f))
    }
}

/** Bild des Objekts, ohne Bild das Zeichen. */
@Composable
fun SiteThumb(name: String, size: Dp = 64.dp) {
    val photos = LocalPhotos.current
    val address = LocalSites.current.photo(name)
    // Das Bild gehört zur Adresse, nicht zur Zeile: rückt jemand anderes nach, darf nie das alte Gesicht stehen bleiben.
    val picture = key(address) { produceState(address?.let { photos?.now(it) }, address) { value = address?.let { photos?.load(it) } }.value }
    val shot = picture
    if (shot == null) SiteMark(name, size) else Image(shot.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.size(size).clip(RoundedCornerShape(size * 0.32f)))
}
