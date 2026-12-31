package de.schifta.app.ui.components

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import de.schifta.app.R

/**
 * Figuren als Profilbild (Stefan, 31.12.2026, 02:39), wie `Design/Figures.swift` am iPhone: wer noch kein Bild hat, bekommt eine
 * Figur passend zur Rolle. Mitarbeit eine aus der Reinigung, Leitung eine im Anzug. Welche, entscheidet die Adresse, mit derselben
 * Rechnung wie am iPhone, damit jede Person auf jedem Gerät dieselbe Figur hat. Reihenfolge der Listen nie ändern.
 */
object Figures {
    private val clean = listOf(
        R.drawable.fig_schuerze, R.drawable.fig_wagen,
        R.drawable.fig_b20, R.drawable.fig_b21, R.drawable.fig_b22, R.drawable.fig_b23, R.drawable.fig_b24,
        R.drawable.fig_b25, R.drawable.fig_b26, R.drawable.fig_b27, R.drawable.fig_b28, R.drawable.fig_b29,
    )
    private val office = listOf(
        R.drawable.fig_anzug,
        R.drawable.fig_b30, R.drawable.fig_b31, R.drawable.fig_b32, R.drawable.fig_b33, R.drawable.fig_b34,
        R.drawable.fig_b35, R.drawable.fig_b36, R.drawable.fig_b37, R.drawable.fig_b38, R.drawable.fig_b39,
    )

    /** Zur Auswahl im eigenen Bild: die Leitung sieht die Figuren im Anzug zuerst, alle anderen die aus der Reinigung. */
    fun choice(lead: Boolean): List<Int> = if (lead) office + clean else clean + office

    /** Adressen der Leitung (klein geschrieben), gesetzt beim Laden der Firma in MainViewModel. */
    var leads by mutableStateOf(emptySet<String>())

    fun standard(email: String): Int {
        val mail = email.lowercase()
        val set = if (mail in leads) office else clean
        var h = 0x811C9DC5.toInt()
        for (b in mail.toByteArray(Charsets.UTF_8)) h = (h xor (b.toInt() and 0xFF)) * 16777619
        return set[((h.toLong() and 0xFFFFFFFFL) % set.size).toInt()]
    }
}
