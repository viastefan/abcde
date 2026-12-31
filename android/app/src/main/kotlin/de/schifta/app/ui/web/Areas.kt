package de.schifta.app.ui.web

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import de.schifta.app.R

/**
 * Bereiche, die aus der Web-App kommen (`/app?embed=1&…`, siehe AppShell.tsx).
 * Was man jeden Tag braucht (Schicht, Aufgaben, Plan, Chat, Eingang), ist nativ;
 * hier steht alles Weitere, immer auf demselben Stand wie Web und iPhone.
 */
enum class Area(
    val key: String,
    @StringRes val title: Int,
    @DrawableRes val icon: Int,
    /** Ziel für die Leitung, null = gibt es dort nicht. */
    val lead: String?,
    /** Ziel für Mitarbeitende, null = gibt es dort nicht. */
    val worker: String?,
) {
    OBJECTS("objects", R.string.sites_title, R.drawable.i3d_objekte, "ansicht=objekte", "section=objects"),
    WALK("walk", R.string.area_walk, R.drawable.i3d_rundgang, "section=walk", null),
    INSPECTIONS("inspections", R.string.area_inspections, R.drawable.i3d_kontrolle, "section=inspections", null),
    /** Bewertungen vom Raum-Schild und vom Auftraggeber (28.12.2026, Regeln: src/lib/ratings.ts). */
    RATINGS("ratings", R.string.area_ratings, R.drawable.i3d_bewertung, "section=ratings", null),
    KEYS("keys", R.string.area_keys, R.drawable.i3d_schluessel, "section=keys", "section=keys"),
    DEVICES("devices", R.string.area_devices, R.drawable.i3d_wischmop, "section=devices", "section=devices"),
    MATERIALS("materials", R.string.area_materials, R.drawable.i3d_putzmittel, "section=materials", "section=materials"),
    FORMS("forms", R.string.area_forms, R.drawable.i3d_formular, "section=forms", "section=forms"),
    INCIDENTS("incidents", R.string.area_incidents, R.drawable.i3d_unfall, "section=incidents", "section=incidents"),
    /** Beanstandungen: etwas ist am Objekt nicht in Ordnung; Leitung gibt es zum Nachbessern, Team meldet es der Leitung (23.12.2026). */
    COMPLAINTS("complaints", R.string.area_complaints, R.drawable.i3d_beanstandung, "section=complaints", "section=complaints"),
    /** Besonderes melden: Dreck, Schaden, Gefahr, Fund, mit Foto oder Video, an die laufende Schicht (nur über die Schichtkarte, nicht in der Übersicht). */
    SPECIAL("special", R.string.area_special, R.drawable.i3d_glocke, "section=special", "section=special"),

    APPROVALS("approvals", R.string.area_approvals, R.drawable.i3d_uhr, "tab=admin&view=zeiten", null),
    PLANNING("planning", R.string.area_planning, R.drawable.i3d_kalender, "tab=admin&view=plan", null),
    ABSENCES("absences", R.string.area_absences, R.drawable.i3d_sanduhr, "section=absences", "section=absences"),
    EARNINGS("earnings", R.string.area_earnings, R.drawable.i3d_geld, "section=earnings", "section=earnings"),
    /** Lohndaten der Person und Versicherungen der Firma (27.12.2026). */
    STAFF("staff", R.string.area_staff, R.drawable.i3d_vertrag, "section=staff", "section=staff"),
    LEARN("learn", R.string.area_learn, R.drawable.i3d_wunsch, "section=learn", "section=learn"),
    PROGRESS("progress", R.string.area_progress, R.drawable.i3d_pokal, "section=fortschritt", "section=fortschritt"),

    MARKET("market", R.string.area_market, R.drawable.i3d_markt, "section=market", "section=market"),
    CONTRACTS("contracts", R.string.area_contracts, R.drawable.i3d_vertrag, "section=contracts", null),
    INVOICES("invoices", R.string.area_invoices, R.drawable.i3d_rechnung, "section=invoices", null),
    DOCUMENTS("documents", R.string.area_documents, R.drawable.i3d_dokumente, "section=documents", "section=documents"),
    PROTOCOL("protocol", R.string.area_protocol, R.drawable.i3d_glocke, "section=protokoll", null),
    COMPANY("company", R.string.area_company, R.drawable.i3d_einstellungen, "tab=admin&view=firma", null),
    ;

    fun query(isLead: Boolean): String? = if (this == MARKET && (!MARKET_IN_APP || !marketOn)) null else if (isLead) lead else worker

    companion object {
        /**
         * Der Marktplatz ist aus der App heraus (Stefan, 31.12.2026, 03:33: „Marktplatz gehört raus, aber speichern").
         * Seiten, Texte und Server bleiben, wie sie sind. Zum Wiedereinschalten diesen einen Wert auf true stellen.
         */
        const val MARKET_IN_APP = false

        /** Vom Server (CompanyResponse.market), gesetzt beim Laden der Firma in MainViewModel. */
        var marketOn by mutableStateOf(true)

        /** Gruppen der Übersicht: Überschrift und Bereiche. */
        val groups: List<Pair<Int, List<Area>>> = listOf(
            R.string.group_work to listOf(OBJECTS, WALK, INSPECTIONS, RATINGS, KEYS, DEVICES, MATERIALS, FORMS, INCIDENTS, COMPLAINTS),
            R.string.group_team to listOf(APPROVALS, PLANNING, ABSENCES, EARNINGS, STAFF, LEARN, PROGRESS),
            R.string.group_office to listOf(MARKET, CONTRACTS, INVOICES, DOCUMENTS, PROTOCOL, COMPANY),
        )

        fun byKey(key: String?): Area? = entries.firstOrNull { it.key == key }

        /** Wohin ein Hinweis aus dem Eingang führt (wie NoteRouting.swift). */
        fun forNotification(kind: String?, isLead: Boolean): Area? {
            val k = kind.orEmpty()
            val area = when {
                k == "wage.change" || k.startsWith("wage") -> EARNINGS
                k.startsWith("absence") || k.startsWith("vacation") || k.startsWith("sick") -> ABSENCES
                k.startsWith("correction") -> APPROVALS
                k.startsWith("material") -> MATERIALS
                k == "staff.data" || k == "insurance.due" -> STAFF
                k == "contract.deadline" -> CONTRACTS
                k == "inspection" -> INSPECTIONS
                k == "form.submitted" -> FORMS
                k.startsWith("incident") -> INCIDENTS
                k == "report" || k == "agreement" -> DOCUMENTS
                k == "device.due" || k == "note.damage" -> DEVICES
                k.startsWith("invoice") -> INVOICES
                k.startsWith("market") -> MARKET
                k == "room.done" || k == "service.due" || k == "handover.note" -> OBJECTS
                else -> null
            }
            return area?.takeIf { it.query(isLead) != null }
        }
    }
}
