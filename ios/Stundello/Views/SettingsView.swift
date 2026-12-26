import SwiftUI
import UIKit
import PhotosUI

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

    @AppStorage(Haptics.key) private var haptics = true
    @AppStorage(IconStyle.key) private var icons3D = false
    @State private var avatarPick: PhotosPickerItem?
    @State private var showAvatarPicker = false
    @State private var showEditAccount = false
    @State private var avatarBusy = false
    @State private var editing: EditableImage?
    @State private var privacy: PrivacyOverview?
    @State private var exporting = false
    @State private var showAccent = false
    @State private var sharedFile: SharedFile?
    @State private var showDelete = false
    @State private var showImport = false
    @State private var confirmSignOut = false
    @State private var signingOut = false
    @State private var cancelling = false

    private var roleLabel: String {
        switch state.lens {
        // Klar, wer man in der Firma ist (Stefan, 26.12.2026): Inhaber, eingeladener Admin, Mitarbeiter oder Auftraggeber.
        case .admin: return state.company?.isOwner == true ? T("Inhaber") : state.company?.company != nil ? T("Admin") : T("Leitung")
        case .client: return T("Auftraggeber")
        case .worker: return workerWord(state.company?.company?.industry)
        }
    }

    private var accountLine: String {
        // Nur die Rolle, ohne Firmennamen (Stefan, 17.12.2026, 13:41 Uhr).
        roleLabel
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Metrics.headingGap) {
                    accountCard
                    if state.lens == .worker, state.company?.company?.id != nil { MyPlanCard() }
                    // Schnellzugriff steht auch hier (Stefan, 22.12.2026: „wo sind die Schnellzugriffe bei Mehr hin?").
                    if state.lens == .worker, state.company?.company?.id != nil {
                        SectionTitle(text: T("Schnellzugriff")).padding(.top, Metrics.sectionGap - Metrics.headingGap)
                        QuickAccessStrip(isLead: false, asList: true, rowsBelow: true, skip: ["punkte", "abwesenheit"])
                    }
                    areasCard

                    SectionTitle(text: T("Darstellung")).padding(.top, Metrics.sectionGap - Metrics.headingGap)
                    appearanceCard

                    PushSettingsRow()

                    SectionTitle(text: T("Standort")).padding(.top, Metrics.sectionGap - Metrics.headingGap)
                    LocationSettingCard(location: state.location)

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
            }
            .avenPullAtEnd(state.lens != .client)
            .pageBackground()
            .pageTitle(T("Mehr"))
            .toolbar { MenuToolbar(); PlusToolbar(place: .more) }
            .task { await loadPrivacy() }
            .photosPicker(isPresented: $showAvatarPicker, selection: $avatarPick, matching: .images)
            .sheet(isPresented: $showEditAccount) { EditAccountSheet().presentationDetents([.medium, .large]).schiftaSheet() }
            .onChange(of: state.pickAvatarRequest) { _, on in if on { showAvatarPicker = true; state.pickAvatarRequest = false } }
            .onChange(of: state.editAccountRequest) { _, on in if on { showEditAccount = true; state.editAccountRequest = false } }
            .onAppear {
                if state.pickAvatarRequest { showAvatarPicker = true; state.pickAvatarRequest = false }
                if state.editAccountRequest { showEditAccount = true; state.editAccountRequest = false }
            }
            .onChange(of: avatarPick) { _, item in
                guard let item else { return }
                // Erst bearbeiten (Ausschnitt, Filter, Drehen), dann hochladen.
                Task {
                    if let data = try? await item.loadTransferable(type: Data.self), let img = UIImage(data: data) {
                        editing = EditableImage(image: img.thumb(1800))
                    } else { state.notice = T("Das Foto konnte nicht gelesen werden.") }
                    avatarPick = nil
                }
            }
            .sheet(item: $editing) { e in
                AvatarEditorSheet(image: e.image) { out in Task { await uploadEdited(out) } }
                    .presentationDetents(Metrics.tall).schiftaSheet()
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
                .schiftaSheet()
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

    // MARK: Profilfoto

    private func uploadEdited(_ img: UIImage) async {
        avatarBusy = true
        defer { avatarBusy = false }
        // Erst als JPEG fassen: das zugeschnittene Bild misst in Punkten nur 300, in Pixeln 1600.
        guard let data = img.jpegData(compressionQuality: 0.92),
              let url = PhotoEncoder.dataURL(from: data, maxSide: 1600, quality: 0.88) else {
            state.notice = T("Das Foto konnte nicht gelesen werden.")
            return
        }
        do {
            let res: ProfileResponse = try await state.api.request("PATCH", "api/profile", body: ["avatar": url])
            if var me = state.me { me.avatarUrl = res.me?.avatarUrl; state.me = me }
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            await state.refreshCompany()
        } catch { state.notice = state.handle(error) }
    }

    private func uploadAvatar(_ item: PhotosPickerItem) async {
        avatarBusy = true
        defer { avatarBusy = false; avatarPick = nil }
        guard let data = try? await item.loadTransferable(type: Data.self),
              let url = PhotoEncoder.dataURL(from: data, maxSide: 1600, quality: 0.9) else {
            state.notice = T("Das Foto konnte nicht gelesen werden.")
            return
        }
        do {
            let res: ProfileResponse = try await state.api.request("PATCH", "api/profile", body: ["avatar": url])
            if var me = state.me {
                me.avatarUrl = res.me?.avatarUrl
                state.me = me
            }
            await state.refreshCompany()
        } catch {
            state.notice = state.handle(error)
        }
    }

    // MARK: Karten

    private var accountCard: some View {
        let mail = state.me?.email
        let who = state.me?.name ?? mail ?? ""
        let tarif = state.lens != .client ? state.company?.company?.mine : nil
        let seen = state.lens != .client && !state.isFree && !state.needsWay
        // Deine Karte im Markenverlauf wie die Tageskarte auf „Heute" (Stefan, 26.12.2026, 08:38): Bild, Name und Rolle groß,
        // Tarif als Glasmarke, darunter die ganze Adresse und der Weg zur eigenen Karte. Nichts fällt weg.
        return Button { Haptics.tap(); state.profileOpen = true } label: {
            // Aufbau wie die Marktplatz-Karte (Stefan, 26.12.2026, 10:49): links Name, Rolle und Tasten, rechts groß das eigene Bild.
            // Ist kein Bild da, stehen dort die Anfangsbuchstaben.
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(state.me?.name ?? "").font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7)
                    HStack(spacing: 8) {
                        Text(accountLine).font(.pt(15, .medium)).foregroundStyle(.white.opacity(0.9)).lineLimit(1)
                        if let tarif { TarifTag(tarif: tarif, onBlue: true).fixedSize() }
                    }
                    Text(mail ?? "").font(.pt(14, .medium)).foregroundStyle(.white.opacity(0.75)).lineLimit(1).truncationMode(.middle)
                    if state.isDemo { Text(T("Demo mit Beispiel-Daten")).font(.pt(14, .medium)).foregroundStyle(.white.opacity(0.7)).lineLimit(1) }
                    if seen {
                        HStack(spacing: 7) {
                            Image(systemName: "person.text.rectangle").font(.mark(14, .semibold))
                            Text(T("Meine Karte ansehen")).font(.pt(15, .semibold)).lineLimit(1).fixedSize()
                        }
                        .foregroundStyle(.white)
                        .padding(.horizontal, 14).frame(height: 38)
                        .background(Color.white.opacity(0.2), in: Capsule())
                        .padding(.top, 10)
                    }
                }
                .layoutPriority(1)
                Spacer(minLength: 0)
                Avatar(name: who, size: 92, email: mail, ring: false)
                    .overlay(Circle().strokeBorder(.white.opacity(0.9), lineWidth: 3))
                    .shadow(color: Color(hex: 0x0A132A).opacity(0.35), radius: 10, y: 6)
            }
            .multilineTextAlignment(.leading)
            .padding(20)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background { DoneGlow().clipShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)) }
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
                Card(padding: 18) {
                    HStack(spacing: 14) {
                        Image("i3d-einstellungen").resizable().scaledToFit().frame(width: 42, height: 42)
                        Text(T("Verwaltung")).font(Typo.section).foregroundStyle(Palette.ink)
                        Spacer(minLength: 0)
                        RowArrow()
                    }
                }
            }
            .buttonStyle(PressStyle())
        }
        if state.lens != .client, !state.isFree, !state.needsWay {
            // „Meine Karte“ ist keine eigene Zeile mehr (Stefan, 19.12.2026): sie steckt im Profil, das sich über die Karte ganz oben öffnet.
            // Wieder als farbige Karte (Stefan, 26.12.2026, 08:58), im Verlauf der App mit warmem Licht.
            NavigationLink { MarketView() } label: { MarketTeaser(lead: state.lens == .admin) }.buttonStyle(PressStyle())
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
                    NavigationLink {
                        RewardsView()
                    } label: {
                        RowLabel(symbol: "star.circle.fill", title: T("Punkte und Belohnungen"), showsChevron: true)
                            .padding(.horizontal, 12)
                    }
                    NavigationLink {
                        EarningsView()
                    } label: {
                        RowLabel(symbol: "eurosign.circle", title: T("Verdienst"), showsChevron: true)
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
                        NavigationLink {
                            SitesView(embedded: true)
                        } label: {
                            RowLabel(symbol: "building.2.fill", title: T("Objekte"), showsChevron: true)
                                .padding(.horizontal, 12)
                        }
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

    private var appearanceCard: some View {
        Card(padding: 16) {
            VStack(alignment: .leading, spacing: 14) {
                Picker(T("Darstellung"), selection: Binding(get: { state.theme }, set: { state.setTheme($0) })) {
                    ForEach(AppTheme.allCases, id: \.self) { theme in
                        Text(theme.label).tag(theme)
                    }
                }
                .pickerStyle(.segmented)

                // Zeichen-Stil: Linie (Standard) oder die 3D-Zeichen.
                HStack(spacing: 14) {
                    Text(T("Zeichen")).font(Typo.row).foregroundStyle(Palette.ink)
                    Spacer(minLength: 8)
                    Picker(T("Zeichen"), selection: $icons3D) {
                        Text(T("Linie")).tag(false)
                        Text(T("3D")).tag(true)
                    }
                    .pickerStyle(.segmented).frame(width: 170)
                }
                .padding(.horizontal, 4).frame(minHeight: 44)

                Button { Haptics.tap(); showAccent = true } label: {
                    HStack(spacing: 14) {
                        Circle().fill(Palette.live).frame(width: 30, height: 30)
                        Text(T("Farbe")).font(Typo.row).foregroundStyle(Palette.ink)
                        Spacer(minLength: 8)
                        Text(Accent.choices.first { $0.hex == Accent.hex }?.name ?? T("Eigene Farbe")).font(Typo.row).foregroundStyle(Palette.soft).lineLimit(1)
                        RowArrow()
                    }
                    .padding(.horizontal, 4).frame(minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
                .sheet(isPresented: $showAccent) { AccentSheet().presentationDetents(Metrics.tall).schiftaSheet() }

                HStack(spacing: 14) {
                    Image(RowLabel.image3D["globe"] ?? "").resizable().scaledToFit().frame(width: 30, height: 30)
                    Text(T("Sprache"))
                        .font(Typo.row)
                        .foregroundStyle(Palette.ink)
                    Spacer(minLength: 8)
                    Picker(T("Sprache"), selection: Binding(get: { language.code }, set: { language.set($0) })) {
                        ForEach(L10n.supported, id: \.code) { item in
                            Text(item.name).tag(item.code)
                        }
                    }
                    .pickerStyle(.menu)
                    .tint(Palette.primary)
                }
                .padding(.horizontal, 4)

                HStack(spacing: 14) {
                    Image(RowLabel.image3D["hand.tap.fill"] ?? "").resizable().scaledToFit().frame(width: 30, height: 30)
                    Toggle(isOn: $haptics) { Text(T("Haptik")).font(Typo.row).foregroundStyle(Palette.ink) }
                        .tint(Palette.switchOn)
                }
                .padding(.horizontal, 4)
            }
        }
    }

    private var legalCard: some View {
        Card(rows: true) {
            VStack(spacing: 0) {
                #if DEBUG
                // Nur in der Entwickler-Fassung: jeden Zustand der Heute-Karte ansehen (Views/Szenen.swift).
                NavigationLink { SzenenListe() } label: {
                    RowLabel(symbol: "rectangle.stack.fill", title: "Zustände von Heute", showsChevron: true).padding(.horizontal, 12)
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
        guard !state.isDemo else { return }
        if let res: PrivacyOverview = try? await state.api.get("api/privacy") {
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
    @Environment(\.openURL) private var openURL
    @State private var showIntro = false
    @State private var showLocInfo = false
    @EnvironmentObject private var state: AppState
    @State private var required = true

    private func save(_ on: Bool) async {
        _ = try? await state.api.raw("POST", "api/company", body: ["action": "update", "locationRequired": on])
        await state.refreshCompany()
    }

    private var value: String {
        if location.isAllowed { return T("Erlaubt") }
        if location.isUndecided { return T("Noch nicht gefragt") }
        return T("Aus")
    }

    var body: some View {
        Card(rows: true) {
            VStack(alignment: .leading, spacing: 0) {
                Button {
                    if location.isUndecided { showIntro = true } else { showLocInfo = true }
                } label: {
                    // Nur die Zeile wie überall sonst; die Erklärung kommt beim Antippen (Stefan, 26.12.2026, 07:39).
                    RowLabel(symbol: "location.fill", title: T("Standort bei Schichten"), value: value, showsChevron: true).padding(.horizontal, 12)
                }
                .buttonStyle(PressStyle())
                .confirmationDialog(T("Standort bei Schichten"), isPresented: $showLocInfo, titleVisibility: .visible) {
                    Button(T("Einstellungen öffnen")) { if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) } }
                    Button(T("Abbrechen"), role: .cancel) {}
                } message: {
                    if state.lens == .admin { Text(T("Angestellte starten eine Schicht nur mit erlaubtem Standort. Erfasst wird ein Punkt beim Start und einer beim Ende.")) } else {
                    Text(state.mustLocate
                         ? T("Nur in diesem Moment, nie im Hintergrund. Deine Firma verlangt den Standort beim Schichtstart.")
                         : T("Nur in diesem Moment, nie im Hintergrund. Ohne Standort arbeitet die App genauso."))
                    }
                }
                // Leitung: Standort beim Schichtstart von Angestellten verlangen (Vorgabe an).
                if state.lens == .admin, state.company?.company != nil {
                    Toggle(isOn: Binding(get: { required }, set: { on in required = on; Task { await save(on) } })) {
                        Text(T("Standort beim Schichtstart verlangen")).font(Typo.row).foregroundStyle(Palette.ink)
                    }
                    // Nur Titel und Schalter; was der Schalter bewirkt, steht beim Tipp auf die Zeile darüber (Stefan, 26.12.2026, 10:50).
                    .tint(Palette.switchOn)
                    .padding(.horizontal, 12).padding(.vertical, 9)
                }
            }
        }
        .task { required = state.company?.company?.locationRequired ?? true }
        .sheet(isPresented: $showIntro) {
            LocationIntroSheet {
                showIntro = false
                Task { await location.requestAuthorization() }
            }
        }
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
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    if let pendingUntil {
                        Text(T("Die Löschung ist beantragt"))
                            .font(Typo.largeTitle)
                            .foregroundStyle(Palette.ink)
                        Text(T("Wir löschen dein Konto und deine Firma bis zum %@. Bis dahin kannst du den Antrag unter „Deine Daten“ zurücknehmen.", pendingUntil))
                            .font(Typo.row)
                            .foregroundStyle(Palette.soft)
                        PrimaryButton(title: T("Fertig")) { dismiss() }
                            .padding(.top, 8)
                    } else {
                        Text(T("Konto löschen"))
                            .font(Typo.largeTitle)
                            .foregroundStyle(Palette.ink)
                        Text(explanation)
                            .font(Typo.row)
                            .foregroundStyle(Palette.soft)
                        if !state.isDemo {
                            Text(T("Gib zur Bestätigung deine E-Mail ein: %@", email))
                                .font(Typo.row)
                                .foregroundStyle(Palette.ink)
                            TextField(T("Deine E-Mail"), text: $confirmText)
                                .keyboardType(.emailAddress)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .fieldStyle()
                        }
                        if let error {
                            Text(error)
                                .font(.pt(16, .semibold))
                                .foregroundStyle(Palette.danger)
                        }
                        Button {
                            askFinal = true
                        } label: {
                            HStack(spacing: 10) {
                                if working { ProgressView().tint(.white) }
                                Text(state.isDemo ? T("Demo beenden") : T("Konto endgültig löschen"))
                                    .font(Typo.rowStrong)
                            }
                            .foregroundStyle(.white)
                            .padding(.horizontal, 24)
                            .padding(.vertical, 16)
                            .frame(maxWidth: .infinity, minHeight: 54)
                            .background(Color(light: 0xC62020, dark: 0xB3261E).opacity(state.isDemo || matches ? 1 : 0.35), in: Capsule())
                        }
                        .buttonStyle(PressStyle())
                        .disabled(working || !(state.isDemo || matches))
                        .padding(.top, 4)
                    }
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 12)
                .padding(.bottom, 32)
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
    @State private var on = false
    var body: some View {
        HStack(spacing: 8) {
            VStack(alignment: .leading, spacing: 4) {
                Text(title ?? T("Marktplatz")).font(.pt(22, .heavy)).tracking(-0.4).lineLimit(title == nil ? 1 : 2).fixedSize(horizontal: false, vertical: true)
                Text(text ?? (lead ? T("Fehlt jemand? Aufträge an Selbstständige vergeben.") : T("Aufträge in deiner Nähe, sofort annehmen.")))
                    .font(.pt(15, .medium)).opacity(0.86).fixedSize(horizontal: false, vertical: true)
                Text(key ?? (lead ? T("Auftrag einstellen") : T("Aufträge ansehen"))).font(.pt(15, .semibold)).lineLimit(1).allowsTightening(true)
                    .padding(.horizontal, 16).frame(height: 38).background(.white.opacity(0.2), in: Capsule()).padding(.top, 10)
            }
            .foregroundStyle(.white).multilineTextAlignment(.leading)
            .layoutPriority(1)
            Spacer(minLength: 0)
            Image("figur-markt").resizable().scaledToFit().frame(width: 136)
                .padding(.trailing, -8)
        }
        .padding(20)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            ZStack {
                LinearGradient(colors: [Color(hex: 0x23426A), Color(hex: 0x4376A8), Color(hex: 0x6FA6D8)], startPoint: .topLeading, endPoint: .bottomTrailing)
                GeometryReader { g in
                    RadialGradient(colors: [Color(hex: 0xF3D9A6).opacity(0.55), Color(hex: 0xF3D9A6).opacity(0)], center: .center, startRadius: 0, endRadius: g.size.width * 0.34)
                        .frame(width: g.size.width * 0.68, height: g.size.width * 0.68)
                        .position(x: g.size.width * (on ? 0.98 : 0.8), y: g.size.height * (on ? 0.95 : 0.1))
                }
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
        .contentShape(Rectangle())
        .onAppear { guard !still else { return }; withAnimation(.easeInOut(duration: 8).repeatForever(autoreverses: true)) { on = true } }
        .accessibilityElement(children: .combine)
    }
}
