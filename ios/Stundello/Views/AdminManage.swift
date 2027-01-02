import CoreLocation
import SwiftUI
import PhotosUI
import QuickLook

// MARK: - Objekt anlegen / bearbeiten (`POST /api/sites`, speichert nach Name)

struct SiteEditorSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    var existing: SiteRecord? = nil
    /// Gleich mit dem Aven-Feld öffnen.
    var aven = false
    var onDone: () -> Void = {}

    @State private var telling = false
    /// „Mit Nello": das Gespräch, in dem Nello Feld für Feld fragt (NelloSite.swift).
    @State private var talking = false
    @State private var told = ""
    @State private var reading = false
    @State private var hearing = false
    @State private var importing = false
    @State private var tellPhoto: PhotosPickerItem?
    @FocusState private var tellFocus: Bool
    @State private var name = ""
    @State private var address = ""
    @StateObject private var finder = AddressFinder()
    /// Gewählter Treffer der Suche: sein Punkt auf der Karte geht mit.
    @State private var found: FoundPlace?
    @FocusState private var addressFocus: Bool
    @State private var guests: [SiteGuest] = []
    @State private var guestText = ""
    @State private var links: [SiteGuestLink] = []
    @State private var sentTo: [String] = []
    /// Angelegt: das Fenster zeigt den Erfolg.
    @State private var added = false
    @State private var note = ""
    @State private var icon = ""
    @State private var color: UInt32 = 0
    @State private var cover: SiteCoverPick = .aven(nil)
    @State private var files: [SiteDraftFile] = []
    @State private var looking = false
    @State private var busy = false
    @State private var error: String?
    /// Schon beim Server: ein zweiter Versuch nach einem Fehler ist dann kein doppelter Name.
    @State private var stored = false
    /// Firmen neben dem eigenen Standort, als Vorschlag für den Namen.
    @State private var nearby: [String] = []
    /// Gleicher Name hieße: das vorhandene Objekt überschreiben.
    private var taken: Bool {
        guard existing == nil, !stored else { return false }
        let n = name.trimmingCharacters(in: .whitespaces)
        return state.sites.contains { $0.name.caseInsensitiveCompare(n) == .orderedSame }
    }

    /// Neues Objekt: ohne Reinigungsart geht es nicht weiter (Stefan, 15.12.2026).
    @State private var services: [OnSiteResponse.Service] = []
    @State private var options: OnSiteResponse.Options?
    private var ready: Bool { !name.trimmingCharacters(in: .whitespaces).isEmpty && !taken && (existing != nil || !services.isEmpty || options == nil) }

    private struct Ignore: Decodable {}
    @State private var open = ""

    /// Was für ein Objekt es ist: selbst gewählt, sonst erkannt aus dem Namen und schon beim Tippen aus dem, was man Nello erzählt.
    private var kindNow: SiteIconKind { SiteIconKind.by(icon) ?? SiteIconKind.guess(telling && !told.isEmpty ? told : name) }
    private var serviceText: String {
        if services.isEmpty { return "" }
        if services.count > 1 { return T("%d gewählt", services.count) }
        return options?.services?.items.first { $0.id == services[0].id }?.name ?? T("1 gewählt")
    }

    /// Wo gesucht wird: rund um das letzte eigene Objekt, sonst im ganzen DACH-Raum.
    private var near: CLLocationCoordinate2D? {
        guard let s = state.sites.last(where: { $0.lat != nil && $0.lng != nil }), let lat = s.lat, let lng = s.lng else { return nil }
        return CLLocationCoordinate2D(latitude: lat, longitude: lng)
    }
    private var guestCount: Int { guests.count + (SiteGuest.clean(guestText) == nil ? 0 : 1) }

    var body: some View {
        ZStack {
            if talking {
                NelloSiteSheet(onDone: onDone, back: { withAnimation(.schifta) { talking = false } })
                    .transition(.opacity)
            } else if added {
                SiteAddedView(name: name.trimmingCharacters(in: .whitespaces), fresh: existing == nil, invited: sentTo, links: links)
                    .transition(.opacity.combined(with: .scale(scale: 0.97)))
            } else {
                form.transition(.opacity)
            }
        }
        .animation(.schifta, value: added)
    }

    private var addressField: some View {
        TextField(T("Adresse"), text: $address, prompt: Text(T("Adresse oder Firma suchen")).foregroundStyle(Palette.faint), axis: .vertical)
            .lineLimit(1...3).autocorrectionDisabled().submitLabel(.done)
            .focused($addressFocus)
            .fieldStyle()
            .onChange(of: address) { _, now in
                // Die Eingabetaste schließt die Tastatur, statt eine Zeile anzufangen.
                if now.contains("\n") { address = now.replacingOccurrences(of: "\n", with: ""); addressFocus = false }
                if let f = found, !f.here, f.line != address { found = nil }
            }
            .task(id: "\(addressFocus)|\(address)") {
                guard addressFocus, found == nil else { finder.clear(); return }
                await finder.search(address, name: name, near: near, state: state)
            }
    }

    private func take(_ p: FoundPlace) {
        withAnimation(.schifta) {
            found = p
            if !p.line.isEmpty { address = p.line }
            if existing == nil, name.trimmingCharacters(in: .whitespaces).isEmpty, !p.name.isEmpty { name = p.name }
            finder.clear()
        }
        addressFocus = false
    }

    @State private var standing = false

    /// „Welches davon?": die Firmen am eigenen Standort, ein Tipp setzt den Namen.
    private var nearbyNames: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(nearby, id: \.self) { n in
                    Button { Haptics.select(); withAnimation(.schifta) { name = n; nearby = [] } } label: {
                        Text(n).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                            .padding(.horizontal, 15).frame(height: 40).background(Palette.picked, in: Capsule()).contentShape(Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
            }
        }
        .scrollClipDisabled().transition(.opacity)
    }

    private var takenNote: some View {
        Text(T("Ein Objekt mit diesem Namen gibt es schon. Ändere oben den Namen.")).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading).padding(16)
            .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous)).transition(.opacity)
    }
    /// Ohne Straße sähe man sonst nicht, dass der Punkt gesetzt ist.
    private var pinNote: some View {
        Label(T("Punkt sitzt genau hier"), systemImage: "location.fill").font(.pt(15, .medium)).foregroundStyle(Palette.soft)
            .frame(maxWidth: .infinity, alignment: .leading).transition(.opacity)
    }

    private var hereKey: some View {
        Button { Haptics.tap(); Task { await standHere() } } label: {
            HStack(spacing: 8) {
                if standing { ProgressView().controlSize(.small) } else { Image(systemName: "location.fill").font(.mark(14, .semibold)).foregroundStyle(Palette.ink) }
                Text(T("Ich stehe am Objekt")).font(Typo.strong).lineLimit(1).foregroundStyle(Palette.ink)
            }
            .frame(maxWidth: .infinity, minHeight: 46)
            .background(Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle()).disabled(standing)
        .transition(.opacity)
    }

    /// Misst frisch und sucht Straße und Ort dazu. Der Punkt geht wie ein Treffer der Suche mit.
    private func standHere() async {
        standing = true
        defer { standing = false }
        if state.location.isUndecided { await state.location.requestAuthorization() }
        guard let p = await state.location.currentPoint(fresh: true), let lat = p["lat"] as? Double, let lng = p["lng"] as? Double else {
            error = state.location.isAllowed ? T("Dein Standort kam nicht an. Trag die Adresse ein.") : T("Ohne Standort geht das nicht. Trag die Adresse ein.")
            return
        }
        error = nil
        let place = try? await CLGeocoder().reverseGeocodeLocation(CLLocation(latitude: lat, longitude: lng)).first
        let street = [place?.thoroughfare, place?.subThoroughfare].compactMap { $0 }.joined(separator: " ")
        take(FoundPlace(name: "", street: street, zip: place?.postalCode ?? "", city: place?.locality ?? "", lat: lat, lng: lng, here: true))
        Haptics.notify(.success)
        guard existing == nil, name.trimmingCharacters(in: .whitespaces).isEmpty else { return }
        let names = await AddressFinder.names(at: CLLocationCoordinate2D(latitude: lat, longitude: lng))
        withAnimation(.schifta) { nearby = names }
    }

    private var form: some View {
        FormSheet(title: existing == nil ? T("Neues Objekt") : T("Objekt bearbeiten"), button: T("Speichern"), ready: ready, busy: busy, error: error, quiet: addressFocus || (telling && (hearing || tellFocus)), go: save) {
            if existing == nil, !addressFocus {
                if telling { avenBox } else {
                    HStack(spacing: 10) {
                        quick(T("Mit Nello"), nil) { talking = true }
                        quick(T("Importieren"), "square.and.arrow.down") { importing = true }
                    }
                }
            }
            VStack(spacing: 10) {
                SiteCover(pick: $cover, kind: kindNow, color: color, address: address, building: reading, hold: telling) { looking = true }
                    // Beim Suchen gehört der Platz den Treffern.
                    .frame(height: addressFocus ? 0 : nil).opacity(addressFocus ? 0 : 1).clipped().allowsHitTesting(!addressFocus)
                if !addressFocus { kinds }
                HStack(spacing: 14) {
                    // Weiß geprägt in die Karte, ohne Kachel und ohne Stift (Stefan, 26.12.2026, 23:47). Ein Tipp öffnet Zeichen und Farbe.
                    Button { Haptics.tap(); looking = true } label: {
                        SunkIcon(name: "sf:" + kindNow.symbol, size: 42).id(kindNow.id).transition(.scale(scale: 0.6).combined(with: .opacity))
                            .frame(width: 50, height: 50).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Zeichen und Farbe")).animation(.schifta, value: kindNow.id)
                    TextField(T("Name"), text: $name, prompt: Text(T("Name")).foregroundStyle(Palette.faint))
                        .font(.pt(24, .bold)).tracking(-0.4).foregroundStyle(Palette.ink)
                        .disabled(existing != nil || stored).opacity(existing != nil || stored ? 0.6 : 1)
                }
                .padding(.horizontal, 18).padding(.vertical, 14)
                .cardGround().environment(\.onCard, true)
                if taken { takenNote }
                if !addressFocus, !nearby.isEmpty, name.trimmingCharacters(in: .whitespaces).isEmpty { nearbyNames }
                addressField
                if !addressFocus, found?.here == true { pinNote }
                // Ein Tipp füllt Punkt und Adresse, wenn man gerade dort steht (Stefan, 28.12.2026, 23:36).
                if addressFocus, found == nil { hereKey }
                if addressFocus { FoundPlaces(finder: finder, pick: take) }
            }
            .animation(.schifta, value: addressFocus)
            FormCard {
                if existing == nil, let options {
                    FormRow(id: "service", symbol: "i3d-putzmittel", title: T("Reinigungsart"), value: serviceText, missing: services.isEmpty, open: $open) {
                        ServicePick(options: options, value: $services, plain: true)
                    }
                }
                FormRow(id: "team", symbol: "i3d-team", title: T("Mitarbeiter einladen"), value: guestCount == 0 ? "" : "\(guestCount)", open: $open) {
                    SiteInviteField(guests: $guests, text: $guestText)
                }
                SiteFilesField(site: existing?.name ?? "", drafts: $files)
                FormRow(id: "note", symbol: "i3d-schluessel", title: T("Hinweis fürs Team"), value: note, open: $open) {
                    TextField(T("Schlüssel, Zugang, Besonderheiten"), text: $note, axis: .vertical).lineLimit(2...8).fieldStyle()
                }
            }
        }
        .task {
            struct R: Decodable { var options: OnSiteResponse.Options? }
            if existing == nil, let r: R = try? await state.api.get("api/onsite", query: ["options": "1"]) { withAnimation(.schifta) { options = r.options } }
        }
        .sheet(isPresented: $looking) { SiteLookSheet(symbol: kindNow.symbol, icon: shownIcon, color: shownColor).fittedSheet() }
        .sheet(isPresented: $importing, onDismiss: { if !state.sites.isEmpty { onDone() } }) { ImportFlow().environmentObject(state).presentationDetents(Metrics.tall).schiftaSheet() }
        .onAppear {
            // Neue Objekte starten in Graphit, nicht mehr orange (Stefan, 16.12.2026), auch wenn sich die Branche ändert.
            if existing == nil, color == 0 { color = SiteIconStore.palette[0] }
            if aven, existing == nil { telling = true; tellFocus = true }
            if let e = existing { name = e.name; address = e.address ?? ""; note = e.note ?? ""; icon = e.icon ?? SiteIconStore.shared.icons[e.name.lowercased()] ?? ""; color = SiteIconStore.parse(e.color) ?? SiteIconStore.shared.colors[e.name.lowercased()] ?? 0
                if let u = e.imageUrl, !u.isEmpty { cover = .saved(u) } else if e.imageOff == true { cover = .off }
            }
        }
    }

    /// Was es ist, gleich unter dem Gebäude: ein Tipp, und das passende baut sich auf.
    private var kinds: some View {
        ScrollViewReader { proxy in
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(SiteIconKind.all.filter { $0.id != "sonst" }) { k in
                        let on = kindNow.id == k.id
                        Button { Haptics.select(); withAnimation(.schifta) { icon = k.id } } label: {
                            Text(T(k.title)).font(.pt(15, .semibold)).foregroundStyle(on ? Palette.pickedInk : Palette.ink)
                                .padding(.horizontal, 15).frame(height: 38).background(on ? Palette.picked : Palette.surface, in: Capsule()).contentShape(Capsule())
                        }
                        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : []).id(k.id)
                    }
                }
            }
            .scrollClipDisabled()
            .onChange(of: kindNow.id) { _, id in withAnimation(.schifta) { proxy.scrollTo(id, anchor: .center) } }
        }
    }

    private func quick(_ title: String, _ symbol: String?, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); withAnimation(.schifta) { go() } } label: {
            // Klar sichtbar (Stefan, 26.12.2026: „kaum sichtbar"): helle Kapsel mit feiner Linie, Zeichen in Tinte davor,
            // niedrig gehalten. Vorher sandfarben auf Sand, das ging im Blatt unter.
            HStack(spacing: 8) {
                // Nello trägt immer sein eigenes Zeichen, nie einen Stern (Stefan, 26.12.2026, 12:04).
                if let symbol { Image(systemName: symbol).font(.mark(15, .semibold)).foregroundStyle(Palette.ink) }
                else { AvenIris(size: 24).allowsHitTesting(false).frame(width: 24, height: 24) }
                Text(title).font(Typo.strong).lineLimit(1).minimumScaleFactor(0.92).foregroundStyle(Palette.ink)
            }
            .frame(maxWidth: .infinity, minHeight: 46)
            .background(Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }

    /// Ein Satz oder ein Foto, Aven füllt die Felder darunter aus. Gespeichert wird erst mit der Taste.
    private var avenBox: some View {
        AvenTalkBox(text: $told, hint: T("Praxis Sommer, Hauptstr. 5, Landshut, Schlüssel im Kasten"), button: T("Ausfüllen"), busy: reading, live: $hearing, focus: $tellFocus, go: { tell(nil) }) {
            PhotosPicker(selection: $tellPhoto, matching: .images) {
                Image(systemName: "camera.fill").font(.mark(17, .bold)).foregroundStyle(Palette.ink).frame(width: 50, height: 50).background(Palette.fill, in: Circle())
            }
            .accessibilityLabel(T("Foto"))
        }
        .onChange(of: tellPhoto) { _, item in
            guard let item else { return }
            Task {
                if let d = try? await item.loadTransferable(type: Data.self), let url = PhotoEncoder.dataURL(from: d, maxSide: 1400, quality: 0.75) { tell(url) }
                tellPhoto = nil
            }
        }
    }

    private struct DraftReply: Decodable {
        struct D: Decodable { var name: String?; var address: String?; var note: String?; var services: [String]? }
        var draft: D?
    }

    private func tell(_ photo: String?) {
        guard !reading else { return }
        reading = true; error = nil; tellFocus = false
        Haptics.firm()
        Task {
            defer { reading = false }
            var body: [String: Any] = ["text": told]
            if let photo { body["photo"] = photo }
            do {
                let (data, _) = try await state.api.raw("POST", "api/ai/site", body: body, timeout: 45)
                guard let d = try JSONDecoder().decode(DraftReply.self, from: data).draft else { return }
                withAnimation(.schifta) {
                    if let v = d.name, !v.isEmpty { name = v }
                    if let v = d.address, !v.isEmpty { address = v }
                    // Der Hinweis klappt gleich auf, damit man sieht, wohin Nello ihn geschrieben hat.
                    if let v = d.note, !v.isEmpty { note = v; open = "note" }
                    let known = Set((options?.services?.items ?? []).map(\.id))
                    let found = (d.services ?? []).filter { known.contains($0) }
                    if !found.isEmpty { services = found.map { OnSiteResponse.Service(id: $0) } }
                    telling = false
                }
                Haptics.notify(.success)
            } catch { self.error = state.handle(error) }
        }
    }

    private var shownIcon: Binding<String> {
        // Andere Branche: die Farbe geht mit, außer sie wurde schon selbst gewählt.
        Binding(get: { kindNow.id }, set: { icon = $0 })
    }
    private var shownColor: Binding<UInt32> {
        Binding(get: { color == 0 ? kindNow.color : color }, set: { color = $0 })
    }
    private func save() {
        busy = true; error = nil
        Task {
            defer { busy = false }
            var body: [String: Any] = ["name": name.trimmingCharacters(in: .whitespaces)]
            if !address.trimmingCharacters(in: .whitespaces).isEmpty { body["address"] = address.trimmingCharacters(in: .whitespaces) }
            if let found { body["spot"] = found.spot }
            // Beim Bearbeiten geht auch ein leerer Hinweis mit, sonst ließe er sich nie löschen.
            if existing != nil || !note.trimmingCharacters(in: .whitespaces).isEmpty { body["note"] = note.trimmingCharacters(in: .whitespaces) }
            switch cover {
            case .own(let ui): if let url = PhotoEncoder.dataURL(from: ui, maxSide: 1600, quality: 0.78) { body["imageDataUrl"] = url }
            case .off: body["image"] = "none"
            case .aven(.some(.stock(let n))): body["image"] = "stock:" + n
            case .aven: body["image"] = "auto"
            case .saved: break
            }
            // Unbekannte Branche bleibt offen, sonst würde aus dem Haus ein anderes Zeichen.
            let chosen = icon.isEmpty ? SiteIconKind.guess(name).id : icon
            let known = !(icon.isEmpty && chosen == "sonst")
            if known { body["icon"] = chosen }
            let chosenColor = color == 0 ? kindNow.color : color
            body["color"] = SiteIconStore.hexString(chosenColor)
            do {
                let _: Ignore = try await state.api.request("POST", "api/sites", body: body)
                stored = true
                if existing == nil, !services.isEmpty {
                    let _: Ignore = try await state.api.request("PUT", "api/onsite", body: ["site": name.trimmingCharacters(in: .whitespaces), "services": ServicePick.payload(services)])
                }
                if known { SiteIconStore.shared.set(name.trimmingCharacters(in: .whitespaces), chosen) }
                SiteIconStore.shared.setColor(name.trimmingCharacters(in: .whitespaces), chosenColor)
                PlaceImageCache.shared.forget(name.trimmingCharacters(in: .whitespaces))
                // Was geklappt hat, fällt aus der Liste: ein zweiter Versuch lädt nur den Rest.
                while let next = files.first {
                    try await SiteFiles.upload(next, site: name.trimmingCharacters(in: .whitespaces), api: state.api)
                    files.removeFirst()
                }
                // Einladungen gehen zuletzt raus. Was geklappt hat, fällt aus der Liste.
                if let mail = SiteGuest.clean(guestText), !guests.contains(where: { $0.email == mail }) { guests.append(SiteGuest(email: mail, role: "worker")) }
                guestText = ""
                while let g = guests.first {
                    let a: InviteSheet.InviteAnswer = try await state.api.request("POST", "api/company", body: ["action": "invite", "email": g.email, "role": g.role, "site": name.trimmingCharacters(in: .whitespaces)])
                    if a.mailSent == false, let url = absoluteURL(a.invitePath ?? a.path) { links.append(SiteGuestLink(email: g.email, url: url)) } else { sentTo.append(g.email) }
                    guests.removeFirst()
                }
                await SiteIconStore.shared.load(state, force: true)
                await state.refreshAll()
                onDone()
                if existing == nil || !links.isEmpty { Haptics.notify(.success); added = true } else { dismiss() }
            } catch { self.error = state.handle(error) }
        }
    }
}

// MARK: - Einladen (`POST /api/admin/members`, `POST /api/company`)

/// Einladen (überarbeitet Stefan, 15.12.2026): oben schwebt das Team, in der Mitte entsteht
/// beim Tippen schon die neue Person. Darunter Rolle, Name und E-Mail, unten fest die Taste.
/// Den Link teilt das System-Blatt des iPhones.
struct InviteSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var role = "worker"
    @State private var name = ""
    @State private var email = ""
    @State private var busy = false
    @State private var linking = false
    @State private var error: String?
    @State private var result: InviteAnswer?
    @State private var shared: SharedFile?
    /// Zweiter Schritt nach dem Einladen: Anstellung festlegen (J1).
    @State private var offering = false
    @State private var offered = false
    @FocusState private var focus: Field?
    /// Aus der Objekt-Akte: Die Einladung gilt diesem Objekt, ein Auftraggeber hängt dann gleich daran.
    private let site: String?

    init(site: String? = nil, role: String = "worker") {
        self.site = site
        _role = State(initialValue: role)
    }

    private enum Field { case name, email }
    struct InviteAnswer: Decodable, Equatable {
        var mailSent: Bool?
        var invitePath: String?
        var path: String?
        /// Nur wenn die Person schon ein Konto hat und erst annehmen muss.
        var token: String?
    }

    private var members: [Member] { (state.company?.members?.items ?? []).filter { $0.memberRole != "client" } }
    private var cleanName: String { name.trimmingCharacters(in: .whitespaces) }
    private var cleanEmail: String { email.trimmingCharacters(in: .whitespaces).lowercased() }
    private var valid: Bool {
        let parts = cleanEmail.split(separator: "@")
        return parts.count == 2 && parts[1].contains(".") && !parts[1].hasSuffix(".") && (role != "worker" || !cleanName.isEmpty)
    }
    private var sent: Bool { result != nil }
    private var roles: [(String, String)] {
        [("worker", T("Mitarbeiter"))] + (state.company?.isOwner == true ? [("admin", T("Admin"))] : []) + [("client", T("Kunde"))]
    }
    private var roleText: String {
        switch role {
        case "admin": return T("Verwaltet Objekte, Team und Zeiten mit dir.")
        case "client": return T("Sieht nur die eigenen Objekte und Kontrollen.")
        default: return T("Sieht eigene Schichten, Aufgaben und den Chat.")
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                FloatingFaces(members: members, newName: cleanName.isEmpty ? cleanEmail : cleanName, done: sent)
                    .frame(height: focus == nil ? 124 : 92)
                // Ist die Einladung raus, steht alles mittig: Gesichter, Titel und Satz (Stefan, 30.12.2026, 03:06: „vertikal mittiger").
                VStack(alignment: sent ? .center : .leading, spacing: 6) {
                    Text(title).sheetTitle().lineLimit(2).minimumScaleFactor(0.75)
                        .contentTransition(.opacity)
                    Text(subtitle).id(subtitle).transition(.opacity).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                        .multilineTextAlignment(sent ? .center : .leading)
                }
                .frame(maxWidth: .infinity, alignment: sent ? .center : .leading)
                .padding(.top, 14)
                if !sent { form.padding(.top, 18) }
            }
            // Oben Luft: der weiche Rand des Blatts darf die oberen Gesichter nicht ausblassen (Stefan, 30.12.2026, 20:21).
            .padding(.horizontal, 24).padding(.top, 28).padding(.bottom, 18)
            .modifier(MiddleWhen(on: sent))
        }
        // Nach dem Senden braucht das Blatt nur noch wenig Platz. Wirkt dort, wo der Aufrufer keine eigene Höhe setzt.
        .presentationDetents(sent ? [.height(role == "worker" && !offered ? 484 : 430)] : Metrics.tall)
        .onChange(of: sent) { _, now in InviteLook.shared.sent = now }
        .onDisappear { InviteLook.shared.sent = false }
        .scrollIndicators(.hidden)
        .scrollBounceBehavior(.basedOnSize)
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom, spacing: 0) { actions }
        .pageBackground()
        .animation(.schifta, value: focus)
        .animation(.schifta, value: role)
        .sheet(item: $shared) { ShareSheet(items: [$0.url]).presentationDetents([.medium, .large]) }
        .sheet(isPresented: $offering) {
            EmploymentOfferSheet(email: cleanEmail, name: cleanName.isEmpty ? cleanEmail : cleanName, token: result?.token) { withAnimation(.schifta) { offered = true } }
        }
    }

    private var title: String {
        if sent { return T("Einladung ist raus") }
        return role == "client" ? T("Kunde einladen") : role == "admin" ? T("Admin einladen") : T("Dein Team wartet")
    }
    private var subtitle: String {
        guard let result else { return roleText }
        return result.mailSent == false
            ? T("Die Mail ging nicht raus. Teile den Link direkt.")
            : T("%@ bekommt gleich eine Mail und ist nach dem Anmelden dabei.", cleanName.isEmpty ? cleanEmail : cleanName)
    }

    private var form: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 4) {
                ForEach(roles, id: \.0) { r in
                    let on = role == r.0
                    Button { Haptics.select(); role = r.0 } label: {
                        Text(r.1).font(.pt(16, .bold)).lineLimit(1).minimumScaleFactor(0.92)
                            .foregroundStyle(on ? Palette.ink : Palette.soft)
                            .frame(maxWidth: .infinity, minHeight: 46)
                            .background { if on { Capsule().fill(Palette.lift).shadow(color: .black.opacity(0.06), radius: 5, y: 2) } }
                            .contentShape(Capsule())
                    }
                    .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            .padding(4).background(Palette.fill, in: Capsule())
            VStack(spacing: 10) {
                if role == "worker" {
                    TextField(T("Name"), text: $name).textContentType(.name).submitLabel(.next)
                        .focused($focus, equals: .name).onSubmit { focus = .email }
                        .fieldStyle()
                        .transition(.opacity.combined(with: .scale(scale: 0.96)))
                }
                TextField(T("E-Mail"), text: $email).keyboardType(.emailAddress).textContentType(.emailAddress)
                    .textInputAutocapitalization(.never).autocorrectionDisabled().submitLabel(.send)
                    .focused($focus, equals: .email).onSubmit { if valid { send() } }
                    .fieldStyle()
            }
            .padding(.top, 18)
            if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).padding(.top, 10) }
            // Der Link ist ein eigener Weg und steht als ganze Zeile da, nicht als blasser Text unter der Taste (Stefan, 26.12.2026, 12:12).
            // Admin-Zugang geht nur an eine genaue Adresse, nie über einen offenen Link.
            if role != "admin", focus == nil {
                Text(T("Ohne E-Mail")).sectionHead().padding(.top, 20)
                Button { Haptics.tap(); link() } label: {
                    HStack(spacing: 14) {
                        Image(systemName: "link").font(.mark(18, .medium)).foregroundStyle(Spark.blue).frame(width: 28)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(linking ? T("Link wird erstellt") : T("Link teilen")).font(Typo.strong).foregroundStyle(Palette.ink)
                            Text(T("Per WhatsApp, SMS oder E-Mail")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                        }
                        Spacer(minLength: 0)
                        if linking { ProgressView() } else { Image(systemName: "square.and.arrow.up").font(.mark(16, .semibold)).foregroundStyle(Palette.soft) }
                    }
                    .padding(.horizontal, 18).frame(minHeight: 66).cardGround(22).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).disabled(linking).padding(.top, 10).transition(.opacity)
            }
        }
    }

    private var actions: some View {
        VStack(spacing: 4) {
            if let result {
                if result.mailSent == false {
                    // Neue Leute kommen ohne Link zurück (`api/admin/members`): dann holt die Taste einen. Vorher stand da nur „Fertig".
                    main(T("Link teilen"), busy: linking) { if let p = result.invitePath ?? result.path { open(p) } else { link() } }
                } else {
                    main(T("Fertig"), busy: false) { dismiss() }
                }
                // Mitarbeit: gleich Art, Lohn und Stunden als Angebot hinterherschicken (Stefan, 30.12.2026, J1).
                if role == "worker", !offered {
                    quiet(T("Anstellung festlegen")) { Haptics.tap(); offering = true }
                }
                quiet(T("Noch jemanden einladen")) {
                    withAnimation(.schifta) { self.result = nil; name = ""; email = ""; offered = false }
                }
            } else {
                PrimaryButton(title: T("Einladung senden"), isLoading: busy, isEnabled: valid, solid: true) { send() }
            }
        }
        .padding(.horizontal, 24).padding(.top, 14).padding(.bottom, 8)
    }

    private func main(_ t: String, busy: Bool, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Group { if busy { ProgressView().tint(Palette.keyGlyph) } else { Text(t) } }
                .font(.pt(18, .heavy)).foregroundStyle(Palette.keyGlyph)
                .frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
        }.buttonStyle(PressStyle())
    }
    private func quiet(_ t: String, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Text(t).font(.pt(17, .bold)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 50).contentShape(Rectangle())
        }.buttonStyle(PressStyle())
    }

    private func open(_ path: String) { if let u = absoluteURL(path) { shared = SharedFile(url: u) } }

    private func link() {
        linking = true; error = nil
        Task {
            defer { linking = false }
            do {
                let a: InviteAnswer = try await state.api.request("POST", "api/company", body: ["action": "invite.link", "role": role, "site": site ?? ""])
                if let p = a.path { open(p) }
            } catch {
                // Nach dem Einladen gibt es das Feld mit der Fehlerzeile nicht mehr, dann meldet es sich oben im Blatt.
                if sent { state.notice = state.handle(error) } else { self.error = state.handle(error) }
            }
        }
    }

    private func send() {
        guard valid, !busy else { return }
        busy = true; error = nil; focus = nil
        Task {
            defer { busy = false }
            do {
                let a: InviteAnswer
                if role == "worker" {
                    do {
                        a = try await state.api.request("POST", "api/admin/members", body: ["name": cleanName, "email": cleanEmail, "site": site ?? ""])
                    } catch let APIError.server(_, _, status) where status == 409 && !members.contains(where: { $0.email.lowercased() == cleanEmail }) {
                        // Die Person hat schon ein Konto: dann kommt die Firma als weiterer Arbeitgeber dazu.
                        a = try await state.api.request("POST", "api/company", body: ["action": "invite", "email": cleanEmail, "role": "worker", "site": site ?? ""])
                    }
                } else {
                    a = try await state.api.request("POST", "api/company", body: ["action": "invite", "email": cleanEmail, "role": role, "site": site ?? ""])
                }
                Haptics.notify(.success)
                withAnimation(.schifta) { result = a }
                await state.refreshCompany()
            } catch {
                Haptics.notify(.error)
                self.error = state.handle(error)
            }
        }
    }
}

/// Das Team als enge Gruppe (Stefan, 15.12.2026, 21:57 Uhr): eine Person in der Mitte, die anderen
/// dicht darum, leicht überlappend. Baut sich von innen nach außen auf und dreht sich ganz ruhig,
/// folgt dem Finger. Nur Menschen, die schon dabei sind. Die neue Person nimmt die Mitte ein.
/// Sagt Blättern, die die Einladung in einer Auswahl zeigen und die Höhe selbst setzen, dass sie jetzt niedrig sein dürfen.
final class InviteLook: ObservableObject {
    static let shared = InviteLook()
    @Published var sent = false
}

/// Stellt den Inhalt senkrecht in die Mitte des Blatts.
private struct MiddleWhen: ViewModifier {
    let on: Bool
    func body(content: Content) -> some View {
        if on { content.containerRelativeFrame(.vertical, alignment: .center) { h, _ in max(0, h - 24) } } else { content }
    }
}

/// Haken, der sich zeichnet. Klein, im Markenblau, auf Glas (Stefan, 30.12.2026, 03:06).
private struct DrawnCheck: View {
    let size: CGFloat
    @State private var shown: CGFloat = 0
    @Environment(\.accessibilityReduceMotion) private var calm
    var body: some View {
        Path { p in
            p.move(to: CGPoint(x: size * 0.18, y: size * 0.54))
            p.addLine(to: CGPoint(x: size * 0.42, y: size * 0.76))
            p.addLine(to: CGPoint(x: size * 0.84, y: size * 0.26))
        }
        .trim(from: 0, to: calm ? 1 : shown)
        .stroke(Spark.blue, style: StrokeStyle(lineWidth: max(2.5, size * 0.13), lineCap: .round, lineJoin: .round))
        .frame(width: size, height: size)
        .onAppear { withAnimation(.easeOut(duration: 0.45).delay(0.15)) { shown = 1 } }
    }
}

struct FloatingFaces: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let members: [Member]
    var newName = ""
    var done = false
    @State private var turned: Double = 0
    @GestureState private var drag: Double = 0

    private var hasNew: Bool { done || !initials.isEmpty }
    private var faces: [Member] { Array(members.prefix(hasNew ? 8 : 9)) }
    private var initials: String {
        let l = newName.split(whereSeparator: { " @.".contains($0) }).prefix(newName.contains("@") ? 1 : 2).compactMap(\.first).map(String.init).joined()
        return l.uppercased()
    }

    var body: some View {
        GeometryReader { g in
            let core: CGFloat = g.size.height * 0.5
            TimelineView(.animation(minimumInterval: 1 / 60, paused: reduceMotion)) { ctx in
                let a: Double = angle(at: ctx.date)
                ZStack {
                    ForEach(Array(faces.enumerated()), id: \.element.id) { i, m in
                        let spot = place(i + (hasNew ? 1 : 0), core: core)
                        BuildIn(step: i) {
                            // Ohne Rand (Stefan, 30.12.2026, 14:24: Profilbilder nie mit weißem Rand). Tiefe kommt vom Schatten,
                            // Leben von einem ruhigen Schweben, jedes Gesicht in seinem eigenen Takt.
                            Avatar(name: m.displayName, size: spot.size, email: m.email, opens: false, live: false)
                                .shadow(color: .black.opacity(i == 0 && !hasNew ? 0.16 : 0.10), radius: i == 0 && !hasNew ? 14 : 8, y: i == 0 && !hasNew ? 8 : 4)
                                .scaleEffect(reduceMotion ? 1 : 1 + 0.035 * sin(ctx.date.timeIntervalSinceReferenceDate * 0.9 + Double(i) * 1.7))
                                // Gesichter bleiben aufrecht, während sich der Ring dreht.
                                .rotationEffect(.radians(-a))
                        }
                        .offset(x: spot.x, y: spot.y).zIndex(spot.z)
                    }
                }
                .rotationEffect(.radians(a))
                .frame(width: g.size.width, height: g.size.height)
                .overlay {
                    if hasNew { newcomer(core).transition(.scale(scale: 0.3).combined(with: .opacity)) }
                }
            }
        }
        .animation(.spring(response: 0.45, dampingFraction: 0.7), value: initials)
        .animation(.spring(response: 0.42, dampingFraction: 0.6), value: done)
        .contentShape(Rectangle())
        .gesture(DragGesture(minimumDistance: 6).updating($drag) { v, s, _ in s = Double(v.translation.width) * 0.011 }
            .onEnded { v in
                turned += Double(v.translation.width) * 0.011
                withAnimation(.easeOut(duration: 0.9)) { turned += Double(v.predictedEndTranslation.width - v.translation.width) * 0.006 }
            })
        .accessibilityHidden(true)
    }

    private func angle(at date: Date) -> Double {
        let spin: Double = reduceMotion ? 0 : date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 3600) * 0.1
        return spin + turned + drag
    }

    private struct Spot { var x: CGFloat; var y: CGFloat; var z: Double; var size: CGFloat }
    /// Platz 0 ist die Mitte, 1 bis 8 liegen gleichmäßig dicht darum. Je mehr Leute, desto kleiner der Ring.
    private func place(_ slot: Int, core: CGFloat) -> Spot {
        if slot == 0 { return Spot(x: 0, y: 0, z: 2, size: core) }
        let ring: Int = max(1, faces.count + (hasNew ? 1 : 0) - 1)
        let size: CGFloat = core * (ring > 6 ? 0.56 : 0.68)
        let reach: CGFloat = (core + size) / 2 + 4
        let t: Double = Double(slot - 1) / Double(ring) * 2 * Double.pi
        return Spot(x: CGFloat(cos(t)) * reach, y: CGFloat(sin(t)) * reach, z: 1 - Double(slot) * 0.01, size: size)
    }

    /// Ein Gesicht nach dem anderen, aus der Mitte heraus.
    private struct BuildIn<Face: View>: View {
        let step: Int
        @ViewBuilder let face: Face
        @State private var shown = false
        @Environment(\.accessibilityReduceMotion) private var calm
        var body: some View {
            face
                .scaleEffect(shown || calm ? 1 : 0.1).opacity(shown || calm ? 1 : 0)
                .onAppear { withAnimation(.spring(response: 0.5, dampingFraction: 0.62).delay(0.12 + Double(step) * 0.08)) { shown = true } }
        }
    }

    private func newcomer(_ core: CGFloat) -> some View {
        // Buchstaben kleiner und leichter, passend zur Größe des Kreises (Stefan, 30.12.2026, 03:05). Fertig: Glas statt blauer Fläche,
        // darin ein kleiner Haken, der sich zeichnet.
        ZStack {
            if done {
                Group {
                    if #available(iOS 26.0, *) { Color.clear.glassEffect(.regular, in: .circle) }
                    else { Circle().fill(.ultraThinMaterial) }
                }
                DrawnCheck(size: core * 0.42).transition(.opacity)
            } else {
                Circle().fill(Palette.calm)
                Text(initials).font(.pt(max(15, core * 0.34), .semibold)).foregroundStyle(Palette.startGlyph).contentTransition(.numericText())
            }
        }
        .frame(width: core, height: core)
        .padding(done ? 0 : 3).background(done ? Color.clear : Palette.paper, in: Circle())
        .shadow(color: Color.black.opacity(0.06), radius: 5, y: 2)
    }
}

// MARK: - Löhne (Leitung): `GET/POST /api/wages`

struct PayrollResponse: Decodable {
    var month: String?
    var months: [String]?
    var lines: LossyList<WageLineItem>?
}

struct WageLineItem: Decodable, Identifiable, Equatable {
    var email: String
    var name: String?
    var month: String?
    var status: String?
    var amount: Double?
    var minutes: Int?
    var shifts: Int?
    var shiftsOpen: Int?
    var hourlyRate: Double?
    var changedSinceApproval: Bool?
    var id: String { email }
}

struct PayrollAdminView: View {
    @EnvironmentObject private var state: AppState
    @State private var res: PayrollResponse?
    @State private var month: String?
    @State private var loaded = false
    @State private var busy: String?
    @State private var payFor: WageLineItem?
    @State private var failed = false
    @State private var exportURL: URL?
    @State private var message: String?
    @State private var exporting: String?
    @State private var asking: ApproveAsk?

    private struct Ok: Decodable {}
    private var lines: [WageLineItem] { res?.lines?.items ?? [] }
    private var total: Double { lines.reduce(0) { $0 + ($1.amount ?? 0) } }
    private var minutes: Int { lines.reduce(0) { $0 + ($1.minutes ?? 0) } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                monthBar
                if !failed { sumCard }
                // Wer ist ausgezahlt, wer wartet, wer hat nachgefragt, und „alle als gezahlt vermerken" (PayState.swift, 02.01.2027).
                if !failed { PayoutBoard(month: month ?? res?.month, stamp: lines.map { $0.status ?? "" }.joined(separator: ",")) { await load() } }

                if let message { Text(message).font(.pt(15, .semibold)).foregroundStyle(Palette.live) }

                if !loaded { SkeletonCards(count: 3, height: 110) }
                else if failed { LoadFailed { Task { await load() } }.padding(.vertical, 40) }
                else if lines.isEmpty { Card { Text(T("Für diesen Monat gibt es noch keine Zeiten.")).font(Typo.body).foregroundStyle(Palette.soft) } }
                ForEach(lines) { l in lineCard(l) }
                ProtectionLink()

                NavigationLink { SurchargeView() } label: {
                    HStack(spacing: 10) {
                        Image("i3d-preise").resizable().scaledToFit().frame(width: 26, height: 26)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(T("Zuschläge")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                            Text(T("Nacht, Früh, Sonntag, Feiertag")).font(Typo.body).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                        }
                        Spacer(minLength: 0)
                        Image(systemName: "chevron.right").font(.mark(14, .semibold)).foregroundStyle(Palette.faint)
                    }
                    .padding(.leading, 20).padding(.trailing, 18).frame(minHeight: 68).cardGround().contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())

                HStack(spacing: 10) {
                    Image("i3d-dokumente").resizable().scaledToFit().frame(width: 26, height: 26)
                    Text(T("Lohn-Export")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    Spacer(minLength: 0)
                    exportButton("PDF", "pdf")
                    exportButton("CSV", "csv")
                }
                .padding(.leading, 20).padding(.trailing, 12).frame(minHeight: 62).cardGround()
                Text(T("Freigeben friert den Betrag ein. „Ausgezahlt“ ist nur der Vermerk, dass du gezahlt hast. Die App überweist nichts.")).font(Typo.small).foregroundStyle(Palette.faint)
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 40)
        }
        .pageBackground()
        .pageTitle(T("Löhne"))
        .refreshable { await load() }
        .task { await load() }
        .approveSheet($asking)
        .confirmationDialog(T("Als ausgezahlt vermerken"), isPresented: Binding(get: { payFor != nil }, set: { if !$0 { payFor = nil } }), titleVisibility: .visible) {
            if let l = payFor {
                Button(T("Überweisung")) { act("pay", l, method: "ueberweisung") }
                Button(T("Bar gegen Quittung")) { act("pay", l, method: "bar") }
                Button(T("Über das Lohnbüro")) { act("pay", l, method: "lohnbuero") }
            }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: { Text(T("Die Person bekommt sofort Bescheid, dass ihr Lohn da ist.")) }
        .quickLookPreview($exportURL)
    }

    @ViewBuilder private var monthBar: some View {
        if let months = res?.months, !months.isEmpty {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(months, id: \.self) { m in
                        let on = (month ?? res?.month) == m
                        Button { month = m; Task { await load() } } label: {
                            Text(label(m)).font(Typo.strong).foregroundStyle(on ? Palette.pickedInk : Palette.ink)
                                .padding(.horizontal, 16).padding(.vertical, 10)
                                .background(on ? Palette.picked : Palette.surface, in: Capsule())
                        }.buttonStyle(PressStyle())
                    }
                }
            }
            // Die Reihe läuft bis an den Bildschirmrand, nichts wird mitten im Wort abgeschnitten (Stefan, 26.12.2026, 12:05).
            .scrollClipDisabled()
        }
    }

    private var sumLine: String { (lines.count == 1 ? T("1 Person") : "\(lines.count) \(T("Personen"))") + ", " + hours(minutes) }
    private func hours(_ m: Int) -> String { Fmt.duration(ms: Double(m) * 60_000) }

    private var sumCard: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(T("Lohnsumme")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
            Text(Money.eur(total)).font(.pt(38, .heavy)).tracking(-1).foregroundStyle(Palette.ink)
            Text(sumLine).font(Typo.body).foregroundStyle(Palette.soft)
        }
        .padding(24).frame(maxWidth: .infinity, alignment: .leading)
        .background { SunkGround(radius: Metrics.cardRadius) }
    }

    /// Kurzer Monat in der Sprache der App („Dez. 26"). Vorher standen hier feste deutsche Kürzel.
    private func label(_ m: String) -> String {
        guard let d = Fmt.date(fromDayKey: m + "-01") else { return m }
        return d.formatted(.dateTime.month(.abbreviated).locale(Locale(identifier: L10n.shared.localeIdentifier))) + " " + String(m.prefix(4).suffix(2))
    }

    /// Vor der Freigabe steht da, was eingefroren wird (Regel: ein Blatt vor jeder Zustimmung).
    private func approve(_ l: WageLineItem) -> ApproveAsk {
        let m = month ?? res?.month ?? l.month ?? ""
        return ApproveAsk(title: T("Lohn freigeben?"), name: l.name ?? l.email, email: l.email, line: Say.month(m),
                          rows: [(T("Arbeitszeit"), hours(l.minutes ?? 0)), (T("Betrag"), Money.eur(l.amount))],
                          effects: [T("Der Betrag wird eingefroren."), T("%@ bekommt Bescheid.", l.name ?? l.email)],
                          warning: (l.shiftsOpen ?? 0) > 0 ? T("Noch nicht alle Schichten sind geprüft.") : nil, button: T("Freigeben")) { act("approve", l) }
    }

    private func statusPill(_ s: String?) -> some View {
        let (t, c): (String, Color) = {
            switch s {
            case "ausgezahlt": return (T("Ausgezahlt"), Palette.live)
            case "freigegeben": return (T("Freigegeben"), Palette.link)
            case "ohne-vertrag": return (T("Ohne Stundensatz"), Palette.danger)
            default: return (T("Offen"), Palette.faint)
            }
        }()
        return Text(t).font(.pt(14, .heavy)).foregroundStyle(c).padding(.horizontal, 10).padding(.vertical, 5).background(c.opacity(0.14), in: Capsule())
    }

    /// Eine Person je Karte (neu 26.12.2026, 12:05): Name und Betrag stehen auf einer Linie, Zeiten und Stand darunter. Was noch
    /// fehlt, ist je eine Zeile zum Antippen und führt genau dorthin. Kein Umbruch in einer Marke, kein Strich statt eines Betrags.
    private var mainLine: String? { lines.first { $0.status == "offen" || $0.status == "freigegeben" }?.id }
    private func lineCard(_ l: WageLineItem) -> some View {
        let noRate = l.status == "ohne-vertrag", n = l.shifts ?? 0, open = l.shiftsOpen ?? 0
        let facts = [hours(l.minutes ?? 0), n == 1 ? T("1 Schicht") : "\(n) \(T("Schichten"))"] + (l.hourlyRate.map { [Money.eur($0) + "/h"] } ?? [])
        return VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 12) {
                Avatar(name: l.name ?? l.email, size: 44, email: l.email)
                VStack(alignment: .leading, spacing: 1) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(Who.shown(l.name ?? l.email, l.email)).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                        Spacer(minLength: 0)
                        if !noRate { Text(Money.eur(l.amount)).font(.pt(20, .heavy)).foregroundStyle(Palette.ink).lineLimit(1).fixedSize() }
                    }
                    HStack(spacing: 8) {
                        Text(facts.joined(separator: " · ")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                        Spacer(minLength: 0)
                        if !noRate { statusPill(l.status).fixedSize() }
                    }
                }
            }
            if noRate || open > 0 || l.changedSinceApproval == true {
                VStack(spacing: 0) {
                    if noRate { NavigationLink { ContractsNativeView() } label: { todo("eurosign.circle", T("Stundensatz fehlt"), T("Festlegen")) }.buttonStyle(PressStyle()) }
                    if open > 0 { NavigationLink { ApprovalsView() } label: { todo("clock.badge.checkmark", open == 1 ? T("1 Schicht ungeprüft") : T("%d Schichten ungeprüft", open), T("Prüfen")) }.buttonStyle(PressStyle()) }
                    if l.changedSinceApproval == true { todo("arrow.triangle.2.circlepath", T("Seit der Freigabe geändert"), nil) }
                }
                .padding(.vertical, 4).background(Palette.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            }
            if l.status == "offen" || l.status == "freigegeben" {
                HStack(spacing: 8) {
                    switch l.status {
                    case "offen":
                        action(T("Freigeben"), filled: n == 0 && l.id == mainLine) { asking = approve(l) }
                        if n > 0 { action(T("Ausgezahlt"), filled: l.id == mainLine) { payFor = l } }
                    default:
                        action(T("Zurücknehmen"), filled: false) { act("revoke", l) }
                        action(T("Als ausgezahlt"), filled: l.id == mainLine) { payFor = l }
                    }
                }
            }
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading).cardGround().environment(\.onCard, true)
    }
    private func todo(_ symbol: String, _ text: String, _ go: String?) -> some View {
        HStack(spacing: 10) {
            Image(systemName: symbol).font(.mark(16, .medium)).foregroundStyle(Spark.amber).frame(width: 24)
            Text(text).font(.pt(15, .medium)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
            Spacer(minLength: 4)
            if let go {
                Text(go).font(.pt(15, .semibold)).foregroundStyle(Palette.link).fixedSize()
            }
        }
        .padding(.horizontal, 14).frame(minHeight: 46).contentShape(Rectangle())
    }

    private func action(_ t: String, filled: Bool, _ run: @escaping () -> Void) -> some View {
        Button(action: run) {
            Text(t).font(.pt(15, .heavy)).foregroundStyle(filled ? Palette.pickedInk : Palette.ink)
                .frame(maxWidth: .infinity, minHeight: 44).background(filled ? Palette.picked : Palette.fill, in: Capsule())
        }.buttonStyle(PressStyle()).disabled(busy != nil)
    }

    private func exportButton(_ t: String, _ format: String) -> some View {
        Button {
            Haptics.tap(); exporting = format
            Task {
                defer { exporting = nil }
                do { exportURL = try await state.api.download("GET", "api/admin/payroll/export", query: ["month": month ?? res?.month ?? "", "format": format], fallbackName: "lohn-export.\(format)") }
                catch { state.notice = state.handle(error) }
            }
        } label: {
            Group { if exporting == format { ProgressView().tint(Palette.ink) } else { Text(t) } }.font(.pt(15, .semibold)).foregroundStyle(Palette.smallKeyGlyph)
                .padding(.horizontal, 15).frame(minWidth: 56).frame(height: 38).background(Palette.smallKey, in: Capsule())
        }.buttonStyle(PressStyle()).disabled(exporting != nil).accessibilityLabel(T("Lohn-Export") + " " + t)
    }

    private func act(_ action: String, _ l: WageLineItem, method: String? = nil) {
        busy = l.id
        Task {
            defer { busy = nil }
            var body: [String: Any] = ["action": action, "email": l.email, "month": month ?? res?.month ?? l.month ?? ""]
            if let method { body["method"] = method }
            do {
                let _: Ok = try await state.api.request("POST", "api/wages", body: body)
                message = action == "approve" ? T("Freigegeben. Die Person ist benachrichtigt.") : (action == "pay" ? T("Vermerkt. Die Person bekommt Bescheid: Lohn ist da.") : T("Freigabe zurückgenommen."))
                await load()
            } catch { state.notice = state.handle(error) }
        }
    }

    private func load() async {
        var q: [String: String] = [:]
        if let month { q["month"] = month }
        let asked = month
        do {
            let r: PayrollResponse = try await state.api.get("api/wages", query: q)
            // Inzwischen ein anderer Monat gewählt: diese Antwort gehört nicht mehr hierher.
            guard asked == month else { return }
            res = r; failed = false
            if month == nil { month = r.month }
        } catch is CancellationError { return }
        catch {
            guard asked == month else { return }
            failed = true
            if res != nil { state.notice = state.handle(error) }
        }
        loaded = true
    }
}


struct SiteBadgePreview: View {
    let kind: SiteIconKind
    var color: UInt32 = 0
    var body: some View {
        // Ruhig wie jede andere Kachel. Eine selbst gewählte Farbe trägt das Zeichen, nie die Fläche.
        ToneTile(size: 54, mark: color == 0 ? Palette.ink : Color(hex: color), ground: Palette.lift) { Image(systemName: kind.symbol).font(.mark(22, .bold)) }
            .animation(.schifta, value: kind.id)
    }
}
