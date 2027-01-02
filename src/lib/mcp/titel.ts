/** Wie die Aktionen der KI in Worten heißen: beim Bestätigen in der App, beim Freigeben und im Verlauf. */
export const MORE_TITLES: Record<string, string> = {
  schifta_schedule_cancel: "Einsatz absagen", schifta_schedule_update: "Einsatz ändern", schifta_schedule_request: "Wunsch zum Einsatz", schifta_schedule_request_decide: "Über Absage oder Wunsch entscheiden",
  schifta_task_update: "Aufgabe ändern", schifta_task_delete: "Aufgabe löschen", schifta_task_done: "Aufgabe abhaken", schifta_device_save: "Gerät speichern", schifta_device_defect: "Defekt melden",
  schifta_key: "Schlüssel", schifta_complaint_update: "Beanstandung bearbeiten", schifta_material_status: "Material bearbeiten", schifta_absence_cancel: "Antrag zurückziehen",
  schifta_site_update: "Objekt ändern", schifta_contract_save: "Kundenvertrag speichern", schifta_invoice_create: "Rechnung schreiben", schifta_invoice_status: "Rechnung bearbeiten",
  schifta_week_plan: "Wochenplan vorschlagen", schifta_week_plan_change: "Wochenplan ändern", schifta_week_plan_confirm: "Wochenplan eintragen", schifta_schedule_cancel_many: "Einsätze absagen",
  stundello_visit_request: "Termin", stundello_message: "Nachricht an die Leitung", stundello_rate: "Bewertung abgeben",
};
/** Ab Plus, weil sie für das Team planen oder entscheiden. Alles andere geht in jedem Tarif, wie von Hand. */
export const MORE_TEAM = ["schifta_schedule_update", "schifta_schedule_request_decide", "schifta_device_save", "schifta_key", "schifta_material_status", "schifta_site_update", "schifta_contract_save", "schifta_invoice_create", "schifta_invoice_status", "schifta_rating_act", "schifta_note_resolve", "schifta_week_plan", "schifta_week_plan_change", "schifta_week_plan_confirm"];
export const MORE_BASE = ["schifta_schedule_cancel", "schifta_schedule_request", "schifta_task_update", "schifta_task_delete", "schifta_task_done", "schifta_device_defect", "schifta_complaint_update", "schifta_absence_cancel", "schifta_schedule_cancel_many"];
export const MORE_READ = ["schifta_weather", "schifta_chat_read", "schifta_devices_list", "schifta_keys_list", "schifta_complaints_list", "schifta_materials_list", "schifta_documents_list", "schifta_contracts_list", "schifta_invoices_list", "schifta_inspections_list", "schifta_ratings_list", "schifta_notes_list", "schifta_invites_list", "schifta_requests_list", "schifta_vacation"];
