/**
 * Meldet, ob ein Element zu sehen oder gleich zu sehen ist. Wie ein IntersectionObserver, nur ohne dessen Falle: Liegt es in einem Bereich mit
 * `content-visibility: auto`, der gerade ruht, meldet der Browser zuerst „sichtbar" mit Größe null. Dann bauten sich beim Laden alle Szenen der
 * ganzen Seite gleichzeitig auf und die Tropfen im Kopfbereich mussten warten (31.12.2026).
 */
export function nahe(el: Element, dann: (da: boolean) => void, rand = "0px"): () => void {
  const io = new IntersectionObserver((e) => { const x = e[e.length - 1]; dann(x.isIntersecting && x.boundingClientRect.width > 0); }, { rootMargin: rand });
  io.observe(el);
  return () => io.disconnect();
}
