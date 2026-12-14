"use client";

/** „Frage stellen" am Ende der Docs: öffnet den Website-Chat. */
export default function DocsAsk() {
  return (
    <div className="docs-ask">
      <p className="docs-ask-h">
        Nichts Passendes dabei? <span className="lead-soft">Frag uns direkt, wir antworten persönlich.</span>
      </p>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent("schifta:open-chat", { detail: {} }))}
        className="bk-next mt-6"
      >
        Frage stellen
      </button>
    </div>
  );
}
