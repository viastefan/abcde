package de.schifta.app.core

import kotlinx.serialization.Serializable

/** Nicht angetreten (lib/ausfall.ts, Views/Ausfall.swift): rot ohne Absage, gelb mit Ansage. */
@Serializable
data class AusfallAsk(val type: String = "", val id: String = "")

@Serializable
data class AusfallItem(
    val id: String = "",
    val email: String = "",
    val name: String = "",
    val date: String = "",
    val startTime: String = "",
    val endTime: String? = null,
    val site: String = "",
    /** ohne | absage | krank | abwesend | tausch */
    val art: String = "ohne",
    /** wartet | fehlt | kommt | angesagt */
    val state: String = "wartet",
    val status: String? = null,
    val decision: String? = null,
    val comesAt: String? = null,
    val toName: String? = null,
    val byName: String? = null,
    val note: String? = null,
    val lateMin: Int = 0,
    val open: Boolean = false,
    val planned: Boolean = true,
    val ask: AusfallAsk? = null,
) {
    val missing: Boolean get() = state == "fehlt"
    /** Gelb: abgemeldet oder „kommt später". */
    val said: Boolean get() = state == "angesagt" || state == "kommt"
    val first: String get() = name.trim().substringBefore(' ')
    fun mine(me: String): Boolean = email.equals(me, ignoreCase = true)
}

@Serializable
data class AusfallResponse(val lead: Boolean = false, val today: String = "", val items: List<AusfallItem> = emptyList(), val open: Int = 0)

@Serializable
data class CoverPerson(val email: String = "", val name: String = "", val reasons: List<String> = emptyList())

@Serializable
data class CoverResponse(val people: List<CoverPerson> = emptyList())
