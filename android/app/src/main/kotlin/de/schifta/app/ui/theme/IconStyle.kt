package de.schifta.app.ui.theme

import androidx.annotation.DrawableRes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.painter.Painter
import de.schifta.app.R

/**
 * Zeichen-Stil (Stefan, 22.12.2026): Standard sind die ruhigen Linien-Zeichen (`i3d_*`). Wer mag, stellt in den
 * Einstellungen auf die 3D-Zeichen um (`g3d_*`, dieselben Namen). Web: `lib/icon-style.ts`, iPhone: `IconStyle.swift`.
 */
object IconStyle {
    var is3d by mutableStateOf(false)
    private val glas: Map<Int, Int> = mapOf(
        R.drawable.i3d_aufgaben to R.drawable.g3d_aufgaben,
        R.drawable.i3d_chat to R.drawable.g3d_chat,
        R.drawable.i3d_dokumente to R.drawable.g3d_dokumente,
        R.drawable.i3d_einstellungen to R.drawable.g3d_einstellungen,
        R.drawable.i3d_formular to R.drawable.g3d_formular,
        R.drawable.i3d_freigabe to R.drawable.g3d_freigabe,
        R.drawable.i3d_geld to R.drawable.g3d_geld,
        R.drawable.i3d_geraet to R.drawable.g3d_geraet,
        R.drawable.i3d_glocke to R.drawable.g3d_glocke,
        R.drawable.i3d_home to R.drawable.g3d_home,
        R.drawable.i3d_kalender to R.drawable.g3d_kalender,
        R.drawable.i3d_kontrolle to R.drawable.g3d_kontrolle,
        R.drawable.i3d_krank to R.drawable.g3d_krank,
        R.drawable.i3d_objekte to R.drawable.g3d_objekte,
        R.drawable.i3d_pokal to R.drawable.g3d_pokal,
        R.drawable.i3d_preise to R.drawable.g3d_preise,
        R.drawable.i3d_putzmittel to R.drawable.g3d_putzmittel,
        R.drawable.i3d_rechnung to R.drawable.g3d_rechnung,
        R.drawable.i3d_rolle_betrieb to R.drawable.g3d_rolle_betrieb,
        R.drawable.i3d_rolle_frei to R.drawable.g3d_rolle_frei,
        R.drawable.i3d_rolle_team to R.drawable.g3d_rolle_team,
        R.drawable.i3d_rundgang to R.drawable.g3d_rundgang,
        R.drawable.i3d_sanduhr to R.drawable.g3d_sanduhr,
        R.drawable.i3d_schluessel to R.drawable.g3d_schluessel,
        R.drawable.i3d_team to R.drawable.g3d_team,
        R.drawable.i3d_uhr to R.drawable.g3d_uhr,
        R.drawable.i3d_vertrag to R.drawable.g3d_vertrag,
        R.drawable.i3d_wischmop to R.drawable.g3d_wischmop,
        R.drawable.i3d_wunsch to R.drawable.g3d_wunsch,
        R.drawable.i3d_zauber to R.drawable.g3d_zauber,
    )
    fun resolve(@DrawableRes id: Int): Int = if (is3d) glas[id] ?: id else id
}

/** Wie `painterResource`, nur mit dem gewählten Zeichen-Stil. Alle Bildschirme holen ihre Bilder hierüber. */
@Composable
fun painterResource(@DrawableRes id: Int): Painter = androidx.compose.ui.res.painterResource(IconStyle.resolve(id))
