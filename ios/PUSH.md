# Push auf dem iPhone freischalten

Der Code ist fertig (Server: `src/lib/apns.ts`, App: `Stundello/Core/Push.swift`).
Es fehlt nur die Freigabe durch Apple. Sie braucht das **bezahlte Apple Developer
Program** (99 € im Jahr). Mit dem kostenlosen Konto lehnt Xcode die
Push-Berechtigung ab und die App lässt sich nicht mehr bauen. Deshalb ist sie
noch nicht eingeschaltet.

1. developer.apple.com, Keys, neuer Key mit „Apple Push Notifications service
   (APNs)“, Umgebung „Sandbox & Production“. Die `.p8`-Datei gibt es nur einmal.
2. In Vercel beim Projekt `cleum` eintragen: `APNS_KEY_ID` (Key-ID),
   `APNS_TEAM_ID` (Team-ID), `APNS_PRIVATE_KEY` (ganzer Inhalt der `.p8`-Datei).
   Danach neu veröffentlichen.
3. Xcode: Ziel Stundello, Signing & Capabilities, bezahltes Team wählen,
   „+ Capability“, Push Notifications. Xcode trägt die Berechtigung selbst in
   `Stundello.entitlements` ein.
4. App auf das iPhone, Mehr, Push-Benachrichtigungen einschalten. Erscheinen
   darunter die Gruppen (Nachrichten, Einsätze …), ist alles verbunden.

Ein Bau aus Xcode meldet sich bei Apples Testserver an, TestFlight und App Store
beim echten. Das unterscheidet die App selbst.
