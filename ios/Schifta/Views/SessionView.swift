import PhotosUI
import SwiftUI

/// SESSION: großer runder Timer, Start/Pause/Stopp, Standort beim Stempel,
/// darunter die Session-Story (Momente mit Foto/Notiz/Zeit).
/// Ohne laufende Schicht zeigt der Screen den ruhigen Start-Zustand.
struct SessionView: View {
    @EnvironmentObject private var state: AppState
    @StateObject private var location = LocationManager()
    @State private var label = ""
    @State private var showCloseout = false
    @State private var showMoment = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 24) {
                    if state.isPreview { PreviewBanner() }

                    if let active = state.activeShift {
                        timerCard(active)
                        storySection(active)
                    } else {
                        startCard
                        if let last = state.todayShifts.first(where: { $0.status == "done" }) {
                            storySection(last)
                        }
                    }
                }
                .padding(.horizontal, 20)
                .padding(.top, 16)
                .padding(.bottom, 24)
            }
            .background(SchiftaTheme.paper)
            .navigationTitle("Session")
            .navigationBarTitleDisplayMode(.large)
            .safeAreaInset(edge: .bottom) { ComposerView() }
            .sheet(isPresented: $showCloseout) {
                if let active = state.activeShift {
                    CloseoutView(shift: active, mode: .stopActive)
                }
            }
            .sheet(isPresented: $showMoment) {
                AddMomentView()
            }
        }
    }

    // MARK: Start-Zustand

    private var startCard: some View {
        SchiftaCard {
            VStack(spacing: 20) {
                ZStack {
                    Circle().stroke(SchiftaTheme.line, lineWidth: 10)
                    Text("Bereit")
                        .font(.system(size: 30, weight: .bold))
                        .foregroundStyle(SchiftaTheme.ink)
                }
                .frame(width: 190, height: 190)
                .padding(.top, 8)

                TextField("Ort oder Kunde (optional)", text: $label)
                    .font(.system(size: 17))
                    .padding(.horizontal, 18)
                    .frame(height: 52)
                    .background(SchiftaTheme.fill, in: RoundedRectangle(cornerRadius: 16, style: .continuous))

                SchiftaPrimaryButton(title: "Schicht starten", systemImage: "play.fill", isLoading: state.isBusy) {
                    Task {
                        let geo = await location.requestPoint()
                        await state.startShift(label: label.isEmpty ? nil : label, geo: geo)
                        label = ""
                    }
                }
            }
            .frame(maxWidth: .infinity)
        }
    }

    // MARK: Laufende Session

    private func timerCard(_ shift: Shift) -> some View {
        SchiftaCard {
            VStack(spacing: 20) {
                TimelineView(.periodic(from: .now, by: 1)) { context in
                    ZStack {
                        Circle().stroke(SchiftaTheme.line, lineWidth: 10)
                        VStack(spacing: 6) {
                            Text(elapsedLabel(shift, now: context.date))
                                .font(.system(size: 44, weight: .bold, design: .rounded))
                                .monospacedDigit()
                                .foregroundStyle(SchiftaTheme.ink)
                            HStack(spacing: 7) {
                                StatusDot(color: shift.status == "paused" ? SchiftaTheme.pause : SchiftaTheme.live)
                                Text(shift.status == "paused" ? "Pause" : "Läuft")
                                    .font(.system(size: 15, weight: .semibold))
                                    .foregroundStyle(SchiftaTheme.soft)
                            }
                        }
                    }
                    .frame(width: 220, height: 220)
                }
                .frame(maxWidth: .infinity)

                VStack(spacing: 4) {
                    if let label = shift.label {
                        Text(label).schiftaSection().foregroundStyle(SchiftaTheme.ink)
                    }
                    Text("Seit \(ISODate.timeLabel(shift.startAt)) Uhr eingestempelt")
                        .schiftaCaption()
                        .foregroundStyle(SchiftaTheme.soft)
                    if shift.startGeo != nil {
                        Label("Standort erfasst", systemImage: "location.fill")
                            .font(.system(size: 13, weight: .medium))
                            .foregroundStyle(SchiftaTheme.live)
                    }
                    if let flag = shift.geoFlag {
                        Label("Stempel \(Int(flag.distanceM)) m vom Einsatzort entfernt", systemImage: "exclamationmark.triangle")
                            .font(.system(size: 13, weight: .medium))
                            .foregroundStyle(SchiftaTheme.warn)
                    }
                }

                HStack(spacing: 12) {
                    if shift.status == "running" {
                        SchiftaSecondaryButton(title: "Pause", systemImage: "pause.fill") {
                            Task { await state.pauseShift() }
                        }
                    } else {
                        SchiftaSecondaryButton(title: "Weiter", systemImage: "play.fill") {
                            Task { await state.resumeShift() }
                        }
                    }
                    SchiftaSecondaryButton(title: "Moment", systemImage: "camera") {
                        showMoment = true
                    }
                }
                SchiftaPrimaryButton(title: "Ausstempeln", systemImage: "stop.fill", isLoading: state.isBusy) {
                    showCloseout = true
                }
            }
        }
    }

    private func elapsedLabel(_ shift: Shift, now: Date) -> String {
        let totalSeconds = Int(shift.netMs(now: now) / 1000)
        let h = totalSeconds / 3600
        let m = (totalSeconds % 3600) / 60
        let s = totalSeconds % 60
        return String(format: "%d:%02d:%02d", h, m, s)
    }

    // MARK: Session-Story

    private func storySection(_ shift: Shift) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("Session-Story")
                    .schiftaSection()
                    .foregroundStyle(SchiftaTheme.ink)
                Spacer()
                if shift.isActive {
                    Button {
                        showMoment = true
                    } label: {
                        Label("Moment", systemImage: "plus")
                            .font(.system(size: 15, weight: .semibold))
                    }
                    .foregroundStyle(SchiftaTheme.ink)
                }
            }

            if let story = shift.story, !story.isEmpty {
                let sorted = story.sorted { $0.at < $1.at }
                SchiftaCard {
                    VStack(spacing: 0) {
                        ForEach(sorted) { moment in
                            momentRow(moment)
                            if moment.id != sorted.last?.id {
                                Divider().padding(.leading, 30)
                            }
                        }
                    }
                }
            } else {
                EmptyState(symbol: "photo.on.rectangle.angled", title: "Noch keine Momente festgehalten.")
            }

            if shift.status == "done", let closeout = shift.closeout {
                SchiftaCard {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 8) {
                            StatusDot(color: closeout.condition.dotColor)
                            Text("Abschluss: \(closeout.condition.label)")
                                .font(.system(size: 16, weight: .semibold))
                                .foregroundStyle(SchiftaTheme.ink)
                        }
                        if let note = closeout.note {
                            Text(note).schiftaBody().foregroundStyle(SchiftaTheme.soft)
                        }
                    }
                }
            }
        }
    }

    private func momentRow(_ moment: StoryMoment) -> some View {
        HStack(alignment: .top, spacing: 14) {
            VStack(spacing: 0) {
                Circle()
                    .fill(SchiftaTheme.accent)
                    .frame(width: 10, height: 10)
                    .padding(.top, 6)
            }
            .frame(width: 10)
            VStack(alignment: .leading, spacing: 6) {
                Text(ISODate.timeLabel(moment.at) + " Uhr")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(SchiftaTheme.faint)
                if let note = moment.note {
                    Text(note).schiftaBody().foregroundStyle(SchiftaTheme.ink)
                }
                if let photoUrl = moment.photoUrl {
                    if let uiImage = ImagePrep.image(fromDataURL: photoUrl) {
                        Image(uiImage: uiImage)
                            .resizable()
                            .scaledToFill()
                            .frame(maxWidth: .infinity)
                            .frame(height: 150)
                            .clipped()
                            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    } else {
                        AsyncImage(url: URL(string: photoUrl)) { image in
                            image.resizable().scaledToFill()
                        } placeholder: {
                            SchiftaTheme.fill
                        }
                        .frame(maxWidth: .infinity)
                        .frame(height: 150)
                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                }
                if moment.geo != nil {
                    Label("Standort dabei", systemImage: "location.fill")
                        .font(.system(size: 12, weight: .medium))
                        .foregroundStyle(SchiftaTheme.faint)
                }
            }
            Spacer()
        }
        .padding(.vertical, 10)
    }
}

/// Moment festhalten: Notiz und/oder Foto, Standort auf Wunsch dazu.
/// Fließt in die Session-Story und damit in den Bericht (wie im Web).
struct AddMomentView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @StateObject private var location = LocationManager()
    @State private var note = ""
    @State private var photoItem: PhotosPickerItem?
    @State private var photoDataURL: String?
    @State private var withLocation = true

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    Text("Moment festhalten")
                        .schiftaHeadline()
                        .foregroundStyle(SchiftaTheme.ink)

                    TextField("Was ist passiert oder fertig?", text: $note, axis: .vertical)
                        .lineLimit(2...5)
                        .font(.system(size: 17))
                        .padding(16)
                        .background(SchiftaTheme.fill, in: RoundedRectangle(cornerRadius: 18, style: .continuous))

                    if let photoDataURL, let uiImage = ImagePrep.image(fromDataURL: photoDataURL) {
                        Image(uiImage: uiImage)
                            .resizable()
                            .scaledToFill()
                            .frame(maxWidth: .infinity)
                            .frame(height: 190)
                            .clipped()
                            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                    }

                    PhotosPicker(selection: $photoItem, matching: .images) {
                        HStack(spacing: 8) {
                            Image(systemName: "photo")
                            Text(photoDataURL == nil ? "Foto hinzufügen" : "Foto ändern")
                                .font(.system(size: 16, weight: .semibold))
                        }
                        .foregroundStyle(SchiftaTheme.ink)
                        .padding(.horizontal, 18)
                        .frame(height: 50)
                        .background(SchiftaTheme.fill, in: Capsule())
                    }
                    .onChange(of: photoItem) { _, newItem in
                        Task {
                            if let data = try? await newItem?.loadTransferable(type: Data.self) {
                                photoDataURL = ImagePrep.dataURL(from: data)
                            }
                        }
                    }

                    Toggle(isOn: $withLocation) {
                        Text("Standort hinzufügen").schiftaBody().foregroundStyle(SchiftaTheme.ink)
                    }
                    .tint(SchiftaTheme.live)

                    SchiftaPrimaryButton(title: "Speichern", isLoading: state.isBusy) {
                        Task {
                            let geo = withLocation ? await location.requestPoint() : nil
                            await state.addMoment(
                                note: note.isEmpty ? nil : note,
                                photoDataURL: photoDataURL,
                                geo: geo
                            )
                            dismiss()
                        }
                    }
                    .disabled(note.isEmpty && photoDataURL == nil)
                    .opacity(note.isEmpty && photoDataURL == nil ? 0.4 : 1)
                }
                .padding(24)
            }
            .background(SchiftaTheme.paper)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                }
            }
        }
    }
}
