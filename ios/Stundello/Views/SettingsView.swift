import SwiftUI
import UIKit

/// Mehr: Konto, weitere Bereiche, Sprache, Darstellung, Standort,
/// Rechtliches, eigene Daten, Konto löschen, Abmelden, Version.
struct ProfileResponse: Decodable {
    struct Me: Decodable { var name: String?; var avatarUrl: String? }
    var me: Me?
}

struct SettingsView: View {
    @EnvironmentObject private var state: AppState
    @EnvironmentObject private var language: L10n
    @Environment(\.openURL) private var openURL

    @State private var showAvatarPicker = false
    @State private var showEditAccount = false
    @State private var privacy: PrivacyOverview?
    @State private var exporting = false
    @State private var showLook = false
    @State private var sharedFile: SharedFile?
    @State private var showDelete = false
    @State private var showImport = false
    @State private var confirmSignOut = false
    @State private var signingOut = false
    @State private var cancelling = false

    /// Die Rolle, die der Server vergeben hat, nicht die gewählte Ansicht: wer die Firma führt, bleibt hier Inhaber oder Leitung.
    private var roleLabel: String { EmployerWords.realRole(state) }
    @ObservedObject private var rewards = RewardsGate.shared

    private var accountLine: String {
        // Nur die Rolle, ohne Firmennamen (Stefan, 17.12.2026, 13:41 Uhr).
        roleLabel
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Metrics.headingGap) {
                    accountCard
                    // Der eine Ort für den Wechsel der Ansicht: nur wer die Firma führt, und immer mit dem Stand, der gerade gilt.
                    LensSwitch()
                    if state.lens == .worker, state.company?.company?.id != nil { MyPlanCard() }
                    // Schnellzugriff steht auch hier (Stefan, 22.12.2026: „wo sind die Schnellzugriffe bei Mehr hin?").
                    if state.lens == .worker, state.company?.company?.id != nil {
                        SectionTitle(text: T("Schnellzugriff")).padding(.top, Metrics.sectionGap - Metrics.headingGap)
                        QuickAccessStrip(isLead: false, asList: true, rowsBelow: true, skip: ["punkte", "abwesenheit", "plan"])
                    }
                    areasCard

                    SectionTitle(text: T("Einstellungen")).padding(.top, Metrics.sectionGap - Metrics.headingGap)
                    appearanceRow
                    PushSettingsRow()

                    // Auftraggeber haben keine Schichten, also auch keinen Standort dabei.
                    if state.lens != .client {
                        SectionTitle(text: T("Standort")).padding(.top, Metrics.sectionGap - Metrics.headingGap)
                        LocationSettingCard(location: state.location)
                    }
                    if state.company?.isOwner == true, state.lens == .admin { PlanSection() }

                    SectionTitle(text: T("Rechtliches und Hilfe")).padding(.top, Metrics.sectionGap - Metrics.headingGap)
                    legalCard

                    SectionTitle(text: T("Deine Daten")).padding(.top, Metrics.sectionGap - Metrics.headingGap)
                    if state.lens == .admin {
                        Card(rows: true) {
                            Button { showImport = true } label: {
                                RowLabel(symbol: "doc.text.fill", title: T("Aus anderer App übernehmen"), showsChevron: true)
                                    .padding(.horizontal, 12)
                            }
                            .buttonStyle(PressStyle())
                        }
                    }
                    dataCard

                    Card(rows: true) {
                        Button {
                            confirmSignOut = true
                        } label: {
                            RowLabel(symbol: "rectangle.portrait.and.arrow.right", title: T("Abmelden"))
                                .padding(.horizontal, 12)
                        }
                        .buttonStyle(PressStyle())
                        .disabled(signingOut)
                    }

                    Text("\(AppConfig.brandName) \(AppConfig.versionLabel)")
                        .font(Typo.rowSmall)
                        .foregroundStyle(Palette.faint)
                        .frame(maxWidth: .infinity)
                        .padding(.top, 4)
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 8)
                .padding(.bottom, 32)
                // Nie breiter als der Bildschirm: war eine einzige Zeile zu lang, schob sie vorher die ganze Seite über beide Ränder,
                // und der Abstand links und rechts war kleiner als auf „Heute" (Stefan, 31.12.2026, 11:22).
                .containerRelativeFrame(.horizontal, alignment: .leading)
            }
            .avenPullAtEnd(state.lens != .client)
            .pageBackground()
            .pageTitle(T("Mehr"))
            .toolbar { MenuToolbar(); PlusToolbar(place: .more) }
            .task { await loadPrivacy() }
            .task(id: state.company?.company?.id) { await rewards.load(state) }
            .sheet(isPresented: $showAvatarPicker) { FaceSheet().fittedSheet() }
            .sheet(isPresented: $showEditAccount) { EditAccountSheet().presentationDetents([.medium, .large]).schiftaSheet() }
            .onChange(of: state.pickAvatarRequest) { _, on in if on { showAvatarPicker = true; state.pickAvatarRequest = false } }
            .onChange(of: state.editAccountRequest) { _, on in if on { showEditAccount = true; state.editAccountRequest = false } }
            .onAppear {
                if state.pickAvatarRequest { showAvatarPicker = true; state.pickAvatarRequest = false }
                if state.editAccountRequest { showEditAccount = true; state.editAccountRequest = false }
            }
        }
        .sheet(isPresented: $showImport) {
            ImportFlow().presentationDetents(Metrics.tall).schiftaSheet()
        }
        .sheet(item: $sharedFile) { file in
            ShareSheet(items: [file.url])
        }
        .sheet(isPresented: $showDelete, onDismiss: { Task { await loadPrivacy() } }) {
            DeleteAccountSheet(isCompanyOwner: privacy?.isCompanyOwner ?? (state.company?.isOwner ?? false))
                .presentationDetents(Metrics.tall).schiftaSheet()
        }
        .confirmationDialog(T("Abmelden?"), isPresented: $confirmSignOut, titleVisibility: .visible) {
            Button(T("Abmelden"), role: .destructive) {
                signingOut = true
                Task {
                    await state.signOut()
                    signingOut = false
                }
            }
            Button(T("Abbrechen"), role: .cancel) {}
        }
    }

    // MARK: Karten

    private var accountCard: some View {
        let mail = state.me?.email
        let who = state.me?.name ?? mail ?? ""
        let tarif = state.lens != .client ? state.company?.company?.mine : nil
        let seen = state.lens != .client && !state.isFree && !state.needsWay
        // Deine Karte im Markenverlauf wie die Tageskarte auf „Heute" (Stefan, 26.12.2026, 08:38): Bild, Name und Rolle groß,
        // Tarif daneben, darunter die ganze Adresse und der Weg zur eigenen Karte. Nichts fällt weg.
        return Button { Haptics.tap(); state.profileOpen = true } label: {
            // Aufbau wie die Marktplatz-Karte (Stefan, 26.12.2026, 10:49): links Name, Rolle und Tasten, rechts groß das eigene Bild.
            // Ist kein Bild da, stehen dort die Anfangsbuchstaben.
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(state.me?.name ?? "").font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)
                    // Tarif und Rolle als Marken, Ultra in Himmelblau (Stefan, 26.12.2026, 23:50).
                    HStack(spacing: 6) { if let tarif { TarifTag(tarif: tarif) }; if !accountLine.isEmpty { SoftTag(text: accountLine) } }.padding(.top, 4).padding(.bottom, 5)
                    // Leitung in der Mitarbeitersicht: steht bei der Rolle, damit immer klar ist, welche Ansicht gerade gilt.
                    if state.leads, state.lens == .worker { ViewTag().padding(.bottom, 5) }
                    Text(mail ?? "").font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).truncationMode(.middle)
                    if state.isDemo { Text(T("Demo mit Beispiel-Daten")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1) }
                    if seen {
                        HStack(spacing: 7) {
                            Image(systemName: "person.text.rectangle").font(.mark(14, .semibold))
                            Text(T("Meine Karte ansehen")).font(.pt(15, .semibold)).lineLimit(1).minimumScaleFactor(0.8)
                        }
                        .foregroundStyle(Palette.ink)
                        .padding(.horizontal, 14).frame(height: 38)
                        .background(Palette.wellKey, in: Capsule())
                        .padding(.top, 10)
                    }
                }
                .layoutPriority(1)
                Spacer(minLength: 0)
                Avatar(name: who, size: 84, email: mail, opens: false, ring: false)
            }
            .multilineTextAlignment(.leading)
            .padding(20)
            .frame(maxWidth: .infinity, alignment: .leading)
            // Ein Hauch vom Tarif auf dem Grund: bei Plus zart, bei Ultra leicht gefärbt mit wandernder Lichtkante (Stefan, 02.01.2027).
            .background { SunkGround(radius: Metrics.cardRadius).planSheen(tarif) }
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .accessibilityHint(T("Öffnet deine Daten"))
    }

    @ViewBuilder
    private var areasCard: some View {
        if state.lens == .admin {
            NavigationLink {
                ConnectorsNativeView()
            } label: {
                // Erst sagen, was es ist, dann die Zeichen (Stefan, 25.12.2026, 18:33: „KI verbinden sieht komisch aus"):
                // Titel und ein Satz links, Pfeil rechts, darunter die Logos kleiner in einer Reihe.
                Card(padding: 18) {
                    VStack(alignment: .leading, spacing: 14) {
                        HStack(alignment: .center, spacing: 12) {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(T("KI verbinden")).font(Typo.section).foregroundStyle(Palette.ink)
                                Text(T("Claude, ChatGPT oder Gemini arbeiten über den Konnektor mit Stundello."))
                                    .font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                            }
                            Spacer(minLength: 0)
                            RowArrow()
                        }
                        BrandCircles(size: 46)
                    }
                    .multilineTextAlignment(.leading)
                }
            }
            .buttonStyle(PressStyle())
            NavigationLink {
                AdminHubView()
            } label: {
                // Das Zeichen liegt groß in der Karte eingelassen, daneben steht, was drin ist (Stefan, 26.12.2026, 12:34).
                HStack(spacing: 10) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(T("Verwaltung")).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink).lineLimit(1)
                        Text(T("Verträge, Rechnungen, Löhne und alles zur Firma.")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                    }
                    .multilineTextAlignment(.leading)
                    Spacer(minLength: 92)
                }
                .padding(20).frame(maxWidth: .infinity, minHeight: 112, alignment: .leading)
                .background { Color.clear.cutMark(118, radius: Metrics.cardRadius) { SunkIcon(name: "einstellungen", size: 118) } }
                .cardGround()
                .contentShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
            }
            .buttonStyle(PressStyle())
        }
        if state.lens != .client, !state.isFree, !state.needsWay {
            // „Meine Karte“ ist keine eigene Zeile mehr (Stefan, 19.12.2026): sie steckt im Profil, das sich über die Karte ganz oben öffnet.
            // Wieder als farbige Karte (Stefan, 26.12.2026, 08:58), im Verlauf der App mit warmem Licht.
            if state.marketOn { NavigationLink { MarketView() } label: { MarketTeaser(lead: state.lens == .admin) }.buttonStyle(PressStyle()) }
            else if state.marketAllowed {
                // Ohne Bild und ohne Zeichen, nur ein ruhiger Einstieg: erst ansehen, dann einschalten.
                Card(rows: true) {
                    NavigationLink { MarketIntro() } label: {
                        HStack {
                            Text(T("Marktplatz ansehen")).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                            Spacer(minLength: 8)
                            Image(systemName: "chevron.right").font(.mark(14, .semibold)).foregroundStyle(Palette.faint)
                        }
                        .padding(.horizontal, 16).frame(minHeight: 56).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            Card(rows: true) {
                VStack(spacing: 0) {
                    NavigationLink {
                        InboxView()
                    } label: {
                        RowLabel(symbol: "tray.fill", title: T("Nachrichten"), showsChevron: true, badge: state.inboxUnread)
                            .padding(.horizontal, 12)
                    }
                    NavigationLink {
                        TimesheetView()
                    } label: {
                        RowLabel(symbol: "clock.fill", title: T("Stundenzettel"), showsChevron: true)
                            .padding(.horizontal, 12)
                    }
                    // Die Leitung entscheidet, ob es Punkte gibt (Stefan, 02.01.2027). Sind sie aus, sieht das Team nichts davon;
                    // die Leitung behält die Zeile, dort schaltet sie ein.
                    if rewards.shows(state) {
                        NavigationLink {
                            RewardsView()
                        } label: {
                            RowLabel(symbol: "star.circle.fill", title: T("Punkte und Belohnungen"), showsChevron: true)
                                .padding(.horizontal, 12)
                        }
                    }
                    NavigationLink {
                        EarningsView()
                    } label: {
                        RowLabel(symbol: "eurosign.circle", title: T("Verdienst"), showsChevron: true)
                            .padding(.horizontal, 12)
                    }
                    NavigationLink {
                        StaffView()
                    } label: {
                        RowLabel(symbol: "checkmark.shield", title: T("Versicherung und Lohndaten"), showsChevron: true, image: "i3d-kontrolle")
                            .padding(.horizontal, 12)
                    }
                    NavigationLink {
                        KeysView()
                    } label: {
                        RowLabel(symbol: "key", title: T("Schlüssel"), showsChevron: true)
                            .padding(.horizontal, 12)
                    }
                    NavigationLink {
                        AbsencesView()
                    } label: {
                        RowLabel(symbol: "airplane", title: T("Abwesenheiten"), showsChevron: true)
                            .padding(.horizontal, 12)
                    }
                    if state.lens == .admin {
                        NavigationLink {
                            PayrollAdminView()
                        } label: {
                            RowLabel(symbol: "banknote", title: T("Löhne"), showsChevron: true)
                                .padding(.horizontal, 12)
                        }
                        NavigationLink {
                            LiveView(embedded: true)
                        } label: {
                            RowLabel(symbol: "dot.radiowaves.left.and.right", title: T("Team live"), showsChevron: true)
                                .padding(.horizontal, 12)
                        }
                    } else {
                        // Objekte stehen auf „Heute" und in der Leiste, hier nicht noch einmal (Stefan, 31.12.2026, 11:23).
                        // Auch Mitarbeitende tragen über ihre eigene KI ein: mit ihren Rechten, nur für sich (26.12.2026, 10:13).
                        NavigationLink {
                            ConnectorsNativeView()
                        } label: {
                            RowLabel(symbol: "powerplug.fill", title: T("KI verbinden"), showsChevron: true)
                                .padding(.horizontal, 12)
                        }
                    }
                }
                .buttonStyle(PressStyle())
            }
        }
    }

    /// Eine Zeile statt einer ganzen Karte; alles Weitere steht im Fenster (Stefan, 26.12.2026, 12:50).
    private var appearanceRow: some View {
        VStack(spacing: 10) {
            Card(rows: true) {
                Button { Haptics.tap(); showLook = true } label: {
                    RowLabel(symbol: "circle.lefthalf.filled", title: T("Darstellung"), value: state.theme.label + ", " + (L10n.supported.first { $0.code == language.code }?.name ?? ""), showsChevron: true)
                        .padding(.horizontal, 12)
                }
                .buttonStyle(PressStyle())
            }
            // Der Wechsel der Ansicht steht seit 02.01.2027 oben unter der eigenen Karte (`LensSwitch`), nicht mehr als lose Zeile hier.
        }
        .sheet(isPresented: $showLook) { AppearanceSheet().schiftaSheet() }
    }

    private var legalCard: some View {
        Card(rows: true) {
            VStack(spacing: 0) {
                #if DEBUG
                // Nur in der Entwickler-Fassung: jeden Zustand der Heute-Karte ansehen (Views/Szenen.swift).
                NavigationLink { SzenenListe() } label: {
                    RowLabel(symbol: "rectangle.stack", title: "Zustände von Heute", showsChevron: true).padding(.horizontal, 12)
                }
                #endif
                Link(destination: AppConfig.privacyURL) {
                    RowLabel(symbol: "hand.raised.fill", title: T("Datenschutz"), showsChevron: true)
                        .padding(.horizontal, 12)
                }
                Link(destination: AppConfig.imprintURL) {
                    RowLabel(symbol: "doc.text.fill", title: T("Impressum"), showsChevron: true)
                        .padding(.horizontal, 12)
                }
                NavigationLink {
                    IdeasView(kind: .idea)
                } label: {
                    RowLabel(symbol: "lightbulb.fill", title: T("Ideen und Anregungen"), showsChevron: true)
                        .padding(.horizontal, 12)
                }
                NavigationLink {
                    IdeasView(kind: .support)
                } label: {
                    RowLabel(symbol: "lifepreserver.fill", title: T("Hilfe und Kontakt"), value: AppConfig.supportEmail)
                        .padding(.horizontal, 12)
                }
            }
            .buttonStyle(PressStyle())
        }
    }

    private var dataCard: some View {
        Card(rows: true) {
            VStack(alignment: .leading, spacing: 0) {
                // Schalter und Erklärung stehen auf einer eigenen Seite (Stefan, 26.12.2026, 06:46: „Text raus, Untermenü").
                NavigationLink { NelloModelPage() } label: {
                    RowLabel(symbol: "checkmark.shield", title: T("Nello und Sprachmodell"), showsChevron: true).padding(.horizontal, 12)
                }
                .buttonStyle(PressStyle())
                // Was über mich gespeichert ist, gab es nur im Browser (Prüfung 31.12.2026, 7.11).
                NavigationLink { MyDataPage() } label: {
                    RowLabel(symbol: "list.bullet.rectangle", title: T("Gespeicherte Daten"), showsChevron: true).padding(.horizontal, 12)
                }
                .buttonStyle(PressStyle())
                AllPdfButton(row: true)
                Button {
                    exportData()
                } label: {
                    HStack {
                        RowLabel(symbol: "square.and.arrow.up", title: T("Meine Daten exportieren"))
                        if exporting { ProgressView().tint(Palette.ink) }
                    }
                    .padding(.horizontal, 12)
                }
                .disabled(exporting)

                if let dueBy = privacy?.deletionDueBy, let date = ISODate.parse(dueBy) {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(T("Die Löschung von Konto und Firma ist beantragt und wird bis zum %@ erledigt.", Fmt.date(date)))
                            .font(Typo.row)
                            .foregroundStyle(Palette.soft)
                        Button {
                            cancelDeletion()
                        } label: {
                            HStack(spacing: 8) {
                                if cancelling { ProgressView().tint(Palette.primary) }
                                Text(T("Antrag zurücknehmen"))
                                    .font(Typo.rowStrong)
                                    .foregroundStyle(Palette.primary)
                            }
                        }
                        .disabled(cancelling)
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 12)
                } else {
                    Button {
                        showDelete = true
                    } label: {
                        RowLabel(symbol: "trash.fill", title: T("Konto löschen"), tint: Palette.danger)
                            .padding(.horizontal, 12)
                    }
                }
            }
            .buttonStyle(PressStyle())
        }
    }

    // MARK: Aktionen

    /// `GET /api/privacy`: Stand eines Lösch-Antrags, und ob ich eine Firma führe.
    private func loadPrivacy() async {
        // Einen Löschantrag gibt es nur bei der Inhaberin; alle anderen fragen gar nicht erst.
        guard !state.isDemo, state.company?.isOwner == true else { return }
        if let res: PrivacyOverview = try? await state.api.get("api/privacy", query: ["kurz": "1"]) {
            privacy = res
        }
    }

    /// `POST /api/privacy` mit `action: "export"`: alle eigenen Daten als Datei.
    private func exportData() {
        guard !exporting else { return }
        exporting = true
        Task {
            do {
                let url = try await state.api.download("POST", "api/privacy", body: ["action": "export"], fallbackName: "stundello-meine-daten.json")
                sharedFile = SharedFile(url: url)
            } catch {
                state.notice = state.handle(error)
            }
            exporting = false
        }
    }

    /// `POST /api/privacy` mit `action: "cancelDeletion"`.
    private func cancelDeletion() {
        guard !cancelling else { return }
        cancelling = true
        Task {
            do {
                let _: OKResponse = try await state.api.request("POST", "api/privacy", body: ["action": "cancelDeletion"])
                await loadPrivacy()
                state.notice = T("Der Antrag ist zurückgenommen.")
            } catch {
                state.notice = state.handle(error)
            }
            cancelling = false
        }
    }

    private func openSupportMail() {
        var components = URLComponents()
        components.scheme = "mailto"
        components.path = AppConfig.supportEmail
        components.queryItems = [URLQueryItem(name: "subject", value: "Stundello iOS \(AppConfig.versionLabel)")]
        guard let url = components.url else { return }
        openURL(url) { accepted in
            if !accepted {
                UIPasteboard.general.string = AppConfig.supportEmail
                state.notice = T("Die Adresse ist kopiert: %@", AppConfig.supportEmail)
            }
        }
    }
}

/// Standort: zeigt den Stand und führt zur passenden Stelle.
/// Noch nicht gefragt: erst die Erklärung, dann die System-Frage.
/// Schon entschieden: die Einstellungen des Geräts.
struct LocationSettingCard: View {
    @ObservedObject var location: LocationManager
    @State private var showSheet = false
    @EnvironmentObject private var state: AppState
    @State private var required = true

    /// Scheitert das Speichern, springt der Schalter zurück und es steht da, warum. Vorher blieb er still auf dem falschen Stand.
    private func save(_ on: Bool) async {
        do {
            _ = try await state.api.raw("POST", "api/company", body: ["action": "update", "locationRequired": on])
            await state.refreshCompany()
        } catch {
            required = !on
            state.notice = state.handle(error)
        }
    }

    private var value: String {
        if location.isAllowed { return T("Erlaubt") }
        if location.isUndecided { return T("Noch nicht gefragt") }
        return T("Aus")
    }

    var body: some View {
        Card(rows: true) {
            VStack(alignment: .leading, spacing: 0) {
                // Eine Zeile, alles Weitere im eigenen Fenster (Stefan, 26.12.2026, 23:04; LocationSheet.swift).
                Button { Haptics.tap(); showSheet = true } label: {
                    RowLabel(symbol: "location.fill", title: T("Standort bei Schichten"), value: value, showsChevron: true).padding(.horizontal, 12)
                }
                .buttonStyle(PressStyle())
            }
        }
        .sheet(isPresented: $showSheet) {
            LocationSheet(location: location, required: $required) { on in Task { await save(on) } }.environmentObject(state).presentationDetents([.large]).schiftaSheet()
        }
        .task { required = state.company?.company?.locationRequired ?? true }
    }
}

/// Tarif steht unter seiner eigenen Überschrift; vorher hingen Buchen und Kündigen unter „Standort" (31.12.2026).
struct PlanSection: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var shop = PlanShop.shared
    private var paid: Bool { (state.company?.company?.tarif ?? "free") != "free" }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            // Die Inhaberin hat immer einen Ort für den Tarif: „Tarif verwalten" (Stefan, 02.01.2027).
            SectionTitle(text: T("Tarif")).padding(.top, Metrics.sectionGap - Metrics.headingGap)
            PlanBookCard()
            PlanCancelCard()
        }
    }
}

/// Tarif kündigen direkt in der App (Stefan, 30.12.2026, 03:01: „Kündigen in der App muss gehen"). Nur für die Inhaberin einer Firma mit
/// Plus oder Ultra. Gebucht wird in der App weiterhin nichts, gekündigt über denselben Weg wie im Web (`PATCH api/company/tarif`).
struct PlanCancelCard: View {
    @EnvironmentObject private var state: AppState
    @State private var asking: ApproveAsk?
    @State private var busy = false
    private struct Answer: Decodable { var endet: Bool?; var tarif: String? }

    private var plan: String { state.company?.company?.tarif ?? "free" }
    private var planName: String { plan == "ultra" ? "Ultra" : "Plus" }
    private var show: Bool { state.company?.isOwner == true && plan != "free" && state.lens == .admin }

    var body: some View {
        if show {
            Card(rows: true) {
                Button { Haptics.tap(); asking = ask } label: {
                    RowLabel(symbol: "xmark.circle", title: T("%@ kündigen", planName), value: nil, showsChevron: true).padding(.horizontal, 12)
                }
                .buttonStyle(PressStyle()).disabled(busy)
            }
            .approveSheet($asking)
        }
    }

    private var ask: ApproveAsk {
        ApproveAsk(title: T("%@ kündigen?", planName), name: nil, email: nil,
                   line: T("Die Kündigung gilt für die ganze Firma."),
                   rows: [(T("Tarif"), planName), (T("Firma"), state.company?.company?.name ?? "")],
                   effects: [T("Ein bezahlter Zeitraum läuft noch bis zu seinem Ende, es wird nichts mehr abgebucht."),
                             T("Danach gilt Free für dich und dein ganzes Team."),
                             T("Bis dahin kannst du die Kündigung im Web unter Tarif zurücknehmen.")],
                   button: T("Kündigen")) { Task { await cancel() } }
    }

    private func cancel() async {
        busy = true; defer { busy = false }
        do {
            let r: Answer = try await state.api.request("PATCH", "api/company/tarif", body: ["tarif": "free"])
            Haptics.notify(.success)
            state.notice = r.endet == true ? T("Gekündigt. Dein Tarif läuft bis zum Ende des bezahlten Zeitraums.") : T("Gekündigt. Ab jetzt gilt Free.")
            await state.refreshCompany()
        } catch { state.notice = state.handle(error) }
    }
}

/// Konto löschen, in der App: Erklärung, Bestätigung mit der eigenen
/// E-Mail, dann `POST /api/privacy` mit `action: "deleteAccount"`, `confirm`.
/// Wer eine Firma führt, stellt einen Antrag (30 Tage, zurücknehmbar),
/// alle anderen werden sofort gelöscht und abgemeldet.
struct DeleteAccountSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let isCompanyOwner: Bool

    @State private var confirmText = ""
    @State private var working = false
    @State private var error: String?
    @State private var pendingUntil: String?
    @State private var askFinal = false

    private var email: String { state.me?.email.lowercased() ?? "" }
    private var matches: Bool {
        !email.isEmpty && confirmText.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() == email
    }

    var body: some View {
        NavigationStack {
            // Die Taste steht fest unten, auch wenn der Text kurz ist (Regel vom 26.12.2026).
            FootScroll {
                VStack(alignment: .leading, spacing: 18) {
                    if let pendingUntil {
                        Text(T("Die Löschung ist beantragt")).sheetTitle()
                        Text(T("Wir löschen dein Konto und deine Firma bis zum %@. Bis dahin kannst du den Antrag unter „Deine Daten“ zurücknehmen.", pendingUntil))
                            .font(Typo.row)
                            .foregroundStyle(Palette.soft)
                    } else {
                        Text(T("Konto löschen")).sheetTitle()
                        Text(explanation)
                            .font(Typo.row)
                            .foregroundStyle(Palette.soft)
                        if !state.isDemo {
                            Text(T("Gib zur Bestätigung deine E-Mail ein: %@", email))
                                .font(Typo.row)
                                .foregroundStyle(Palette.ink)
                            TextField(T("Deine E-Mail"), text: $confirmText)
                                .keyboardType(.emailAddress)
                                .textContentType(.emailAddress)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .fieldStyle()
                        }
                        if let error {
                            Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                                .frame(maxWidth: .infinity, alignment: .leading).padding(16).background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 12)
                .padding(.bottom, 32)
            } foot: {
                if pendingUntil != nil { PrimaryButton(title: T("Fertig"), solid: true) { dismiss() } } else { deleteKey }
            }
            .scrollDismissesKeyboard(.interactively)
            .pageBackground()
            .toolbar {
                HeadItem(.topBarTrailing) {
                    Button {
                        dismiss()
                    } label: {
                        HeadIcon("xmark")
                    }
                    .accessibilityLabel(T("Schließen"))
                }
            }
        }
        .confirmationDialog(
            state.isDemo ? T("Demo beenden?") : T("Wirklich löschen?"),
            isPresented: $askFinal,
            titleVisibility: .visible
        ) {
            Button(state.isDemo ? T("Demo beenden") : T("Konto endgültig löschen"), role: .destructive) { run() }
            Button(T("Abbrechen"), role: .cancel) {}
        }
    }

    private var deleteKey: some View {
        let ready = state.isDemo || matches
        return Button { askFinal = true } label: {
            HStack(spacing: 10) {
                if working { ProgressView().tint(.white) }
                Text(state.isDemo ? T("Demo beenden") : T("Konto endgültig löschen")).font(Typo.strong)
            }
            .foregroundStyle(ready ? .white : Palette.soft).frame(maxWidth: .infinity, minHeight: 48)
            .background(ready ? Color(light: 0xC62020, dark: 0xB3261E) : Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle()).disabled(working || !ready)
    }

    private var explanation: String {
        if state.isDemo {
            return T("Du siehst gerade die Demo. Das Demo-Konto teilen sich alle, darum wird hier nichts gelöscht. In einem eigenen Konto löschst du an dieser Stelle dein Konto: Du bestätigst mit deiner E-Mail, danach ist es entfernt und du bist abgemeldet.")
        }
        if isCompanyOwner {
            return T("Du führst eine Firma. Wir löschen dein Konto und deine Firma innerhalb von 30 Tagen, weil für die Arbeitszeiten deines Teams Aufbewahrungsfristen gelten. Bis dahin kannst du den Antrag zurücknehmen.")
        }
        return T("Dein Konto, deine Hinweise und deine Anmeldung werden sofort gelöscht. Das lässt sich nicht rückgängig machen. Arbeitszeiten, die du für eine Firma erfasst hast, bleiben bei der Firma, weil sie gesetzlich aufbewahrt werden müssen.")
    }

    private func run() {
        guard !working else { return }
        if state.isDemo {
            working = true
            Task {
                await state.signOut()
                working = false
            }
            return
        }
        guard matches else { return }
        working = true
        error = nil
        Task {
            do {
                let res: OKResponse = try await state.api.request("POST", "api/privacy", body: ["action": "deleteAccount", "confirm": email])
                if res.pending == true {
                    let date = ISODate.parse(res.dueBy) ?? Date().addingTimeInterval(30 * 86_400)
                    pendingUntil = Fmt.date(date)
                } else {
                    state.leaveAfterDeletion()
                    state.notice = T("Dein Konto ist gelöscht.")
                }
            } catch {
                self.error = state.handle(error)
            }
            working = false
        }
    }
}

/// Der Marktplatz in „Mehr": Verlauf der App mit warmem Licht, rechts der Marktstand in 3D (Stefan, 26.12.2026, 10:11).
struct MarketTeaser: View {
    let lead: Bool
    /// Eigene Worte, z. B. auf der Seite „Vergeben" (Stefan, 26.12.2026, 10:54: dieselbe blaue Karte mit dem Stand auch dort).
    var title: String? = nil
    var text: String? = nil
    var key: String? = nil
    @Environment(\.accessibilityReduceMotion) private var still
    @Environment(\.colorScheme) private var scheme
    private var dark: Bool { scheme == .dark }
    @State private var on = false
    var body: some View {
        // Der Stand steht groß in der Karte, der Grund glänzt wie
        // geputzte Fliesen, wie die Profil- und die Team-Karte (Stefan, 26.12.2026, 12:34).
        VStack(alignment: .leading, spacing: 4) {
            if title == nil { BetaTag().padding(.bottom, 5) }
            Text(title ?? T("Marktplatz")).font(.pt(22, .heavy)).tracking(-0.4).lineLimit(title == nil ? 1 : 2).fixedSize(horizontal: false, vertical: true)
            Text(text ?? (lead ? T("Fehlt jemand? Aufträge an Selbstständige vergeben.") : T("Aufträge in deiner Nähe, sofort annehmen.")))
                .font(.pt(15, .medium)).opacity(0.86).fixedSize(horizontal: false, vertical: true)
            // In „Mehr" ohne Taste: die ganze Karte öffnet den Marktplatz (Stefan, 27.12.2026, 00:54).
            if let key {
                Text(key).font(.pt(15, .semibold)).foregroundStyle(Palette.keyGlyph).lineLimit(1)
                    .padding(.horizontal, 16).frame(height: 38).background(Palette.action, in: Capsule()).padding(.top, 12)
            }
        }
        .foregroundStyle(Palette.ink).multilineTextAlignment(.leading)
        .padding(.leading, 20).padding(.vertical, 20).padding(.trailing, 184)
        .frame(maxWidth: .infinity, minHeight: 184, alignment: .leading)
        .background {
            ZStack(alignment: .bottomTrailing) {
                SunkGround(tone: PageTone.keys)
                // Die Farben der App: Hellblau, unten ein Hauch Sand (Stefan, 26.12.2026, 23:04: „unser neuer Theme").
                LinearGradient(stops: [.init(color: Palette.calm.opacity(0), location: 0.25), .init(color: Palette.calm.opacity(dark ? (on ? 0.13 : 0.09) : (on ? 0.26 : 0.18)), location: 1)], startPoint: .leading, endPoint: .topTrailing)
                RadialGradient(colors: [Color(hex: 0xEBD3A2).opacity(dark ? (on ? 0.12 : 0.07) : (on ? 0.5 : 0.34)), Color(hex: 0xEBD3A2).opacity(0)], center: UnitPoint(x: 0.9, y: 1.05), startRadius: 0, endRadius: 170)
            }
            // Groß und rechts wie unten von der Karte angeschnitten, nichts ragt mehr heraus (Stefan, 27.12.2026, 00:54). Als Auflage, damit
            // seine Höhe den Grund nicht verschiebt.
            .overlay(alignment: .bottomTrailing) { Image("figur-markt").resizable().scaledToFit().frame(width: 238)
                // Im Dunkeln läuft der Stand unten in die Karte aus, statt hart abzuschneiden (Stefan, 27.12.2026, 14:27: „eingebettet").
                .mask { LinearGradient(stops: [.init(color: .black, location: 0.6), .init(color: .black.opacity(dark ? 0.3 : 1), location: 0.86)], startPoint: .top, endPoint: .bottom) }
                .offset(x: 58, y: on ? 29 : 32).accessibilityHidden(true) }
        }
        .clipShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
        .contentShape(Rectangle())
        .onAppear { guard !still else { return }; withAnimation(.easeInOut(duration: 5).repeatForever(autoreverses: true)) { on = true } }
        .accessibilityElement(children: .combine)
    }
}
