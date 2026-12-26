/* Karte des Marktplatzes, für Web und iPhone dieselbe (Stefan, 16.12.2026).
 * Echte Google-Karte mit Umkreis und Preisen. Mit Maps-Schlüssel die volle,
 * bewegliche Karte; ohne Schlüssel die freie Google-Einbettung, auf der Umkreis
 * und Preise nach derselben Web-Mercator-Rechnung genau an ihrem Ort liegen.
 * SchiftaMap(el, onPick).update({lat,lng,km,dark,key,avatar,initials,pins:[{id,lat,lng,label,color,top,fresh,title}]}) */
(function () {
  if (window.SchiftaMap) return;
  var css = ".smap{position:relative;overflow:hidden;width:100%;height:100%;background:#e9ebe6;font-family:-apple-system,BlinkMacSystemFont,Inter,system-ui,sans-serif}.smap.is-dark{background:#1c1f22}" +
    ".smap-base,.smap-over,.smap-pins{position:absolute;inset:0}.smap-base iframe{position:absolute;left:50%;top:50%;border:0;pointer-events:none;transform-origin:50% 50%;filter:saturate(.55)}.smap.is-dark .smap-base iframe{filter:invert(.91) hue-rotate(180deg) saturate(.7) brightness(1.06)}" +
    ".smap-over{pointer-events:none}.smap-pins{pointer-events:none}.smap-g .smap-pins{inset:auto;left:0;top:0}" +
    ".smap-pin{position:absolute;display:block;margin:0;padding:0 12px;height:36px;border:0;border-radius:99px;background:var(--c);color:#fff;font:800 15px/36px inherit;font-family:inherit;font-size:15px;font-weight:800;line-height:36px;letter-spacing:-.02em;white-space:nowrap;font-variant-numeric:tabular-nums;transform:translate(-50%,-50%);box-shadow:0 1px 3px rgb(0 0 0/.16);cursor:pointer;pointer-events:auto;outline:0;-webkit-tap-highlight-color:transparent;transition:scale .18s}" +
    ".smap-pin:active{scale:.93}.smap-pin.is-top{box-shadow:0 0 0 3px #fff,0 1px 4px rgb(0 0 0/.18);z-index:2}.smap-pin.is-new:before{content:'';position:absolute;inset:0;border-radius:inherit;box-shadow:0 0 0 3px var(--c);animation:smapPing 1.7s ease-out infinite}@keyframes smapPing{to{opacity:0;transform:scale(1.7)}}" +
    ".smap-me{position:absolute;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:#5d7a98 center/cover;color:#fff;font-size:15px;font-weight:800;transform:translate(-50%,-50%);box-shadow:0 0 0 3px #fff,0 1px 4px rgb(0 0 0/.16)}" +
    "@media (prefers-reduced-motion:reduce){.smap-pin.is-new:before{animation:none}}";
  var CALM = [{ stylers: [{ saturation: -45 }] }, { featureType: "poi", stylers: [{ visibility: "off" }] }, { featureType: "transit", stylers: [{ visibility: "off" }] }, { featureType: "road", elementType: "labels.icon", stylers: [{ visibility: "off" }] }];
  var NIGHT = [{ elementType: "geometry", stylers: [{ color: "#1d2023" }] }, { elementType: "labels.text.fill", stylers: [{ color: "#a3a8b0" }] }, { elementType: "labels.text.stroke", stylers: [{ color: "#14161a" }] }, { featureType: "road", elementType: "geometry", stylers: [{ color: "#2d3138" }] }, { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#3a3f49" }] }, { featureType: "water", elementType: "geometry", stylers: [{ color: "#12171d" }] }].concat(CALM);
  function esc(s) { var e = document.createElement("i"); e.textContent = s == null ? "" : String(s); return e.innerHTML; }
  /* Weltpunkt bei Zoom 0 (256 px). */
  function world(lat, lng) { var s = Math.sin(lat * Math.PI / 180); return { x: 256 * (lng / 360 + 0.5), y: 256 * (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) }; }
  function loadGoogle(key) {
    if (window.google && window.google.maps && window.google.maps.Map) return Promise.resolve(window.google.maps);
    if (!window.__schiftaMapsPromise) window.__schiftaMapsPromise = new Promise(function (ok) {
      var s = document.createElement("script");
      s.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(key) + "&v=weekly"; s.async = true;
      s.onload = function () { ok((window.google && window.google.maps) || null); }; s.onerror = function () { ok(null); };
      document.head.appendChild(s);
    });
    return window.__schiftaMapsPromise;
  }

  window.SchiftaMap = function (el, onPick) {
    if (!document.getElementById("smap-css")) { var st = document.createElement("style"); st.id = "smap-css"; st.textContent = css; document.head.appendChild(st); }
    el.innerHTML = '<div class="smap"><div class="smap-base"></div><svg class="smap-over" width="100%" height="100%" aria-hidden="true"></svg><div class="smap-pins"></div></div>';
    var root = el.firstChild, base = root.children[0], over = root.children[1], layer = root.children[2];
    var d = null, mode = "", map = null, ring = null, pane = null, seen = "", dead = false, wasDark = null;

    /* Wer zu dicht liegt, rückt ein kleines Stück ab. */
    function spread(list, me) {
      for (var n = 0; n < 90; n++) for (var i = 0; i < list.length; i++) {
        var a = list[i];
        a.x += (a.ox - a.x) * 0.05; a.y += (a.oy - a.y) * 0.05;
        for (var j = 0; j < list.length; j++) {
          if (i === j) continue;
          var b = list[j], dx = a.x - b.x || (i - j) * 0.5, dy = a.y - b.y || (i - j) * 0.5, ox = 72 - Math.abs(dx), oy = 42 - Math.abs(dy);
          if (ox > 0 && oy > 0) { a.x += (dx > 0 ? 1 : -1) * ox * 0.1; a.y += (dy > 0 ? 1 : -1) * oy * 0.14; }
        }
        var mx = a.x - me.x || 0.5, my = a.y - me.y || 0.5, px = 60 - Math.abs(mx), py = 45 - Math.abs(my);
        if (px > 0 && py > 0) { if (px < py) a.x += (mx > 0 ? 1 : -1) * px * 0.5; else a.y += (my > 0 ? 1 : -1) * py * 0.5; }
      }
      return list;
    }
    function draw(place, frame) {
      var me = place(d.lat, d.lng), list = d.pins.slice(0, 40).map(function (p) { var q = place(p.lat, p.lng); return { p: p, x: q.x, y: q.y, ox: q.x, oy: q.y }; });
      spread(list, me);
      if (frame) list.forEach(function (q) { q.x = Math.max(44, Math.min(frame.w - 44, q.x)); q.y = Math.max(24, Math.min(frame.h - 34, q.y)); });
      /* Punkt am echten Ort, feine Linie zum Preis. */
      layer.innerHTML = '<svg width="1" height="1" style="position:absolute;left:0;top:0;overflow:visible" aria-hidden="true">' + list.map(function (q) {
        if (Math.abs(q.x - q.ox) + Math.abs(q.y - q.oy) < 12) return "";
        var c = /^#[0-9a-f]{6}$/i.test(q.p.color) ? q.p.color : "#5d7a98";
        return '<line x1="' + q.ox + '" y1="' + q.oy + '" x2="' + q.x + '" y2="' + q.y + '" stroke="' + c + '" stroke-width="2.5"/><circle cx="' + q.ox + '" cy="' + q.oy + '" r="5" fill="' + c + '" stroke="#fff" stroke-width="2"/>';
      }).join("") + "</svg>";
      var m = document.createElement("span"); m.className = "smap-me"; m.style.left = me.x + "px"; m.style.top = me.y + "px";
      if (d.avatar) m.style.backgroundImage = 'url("' + String(d.avatar).replace(/["\\\n]/g, "") + '")'; else m.textContent = d.initials || "";
      layer.appendChild(m);
      list.forEach(function (q) {
        var b = document.createElement("button"); b.type = "button";
        b.className = "smap-pin" + (q.p.top ? " is-top" : "") + (q.p.fresh ? " is-new" : "");
        b.style.left = q.x + "px"; b.style.top = q.y + "px"; b.style.setProperty("--c", /^#[0-9a-f]{6}$/i.test(q.p.color) ? q.p.color : "#5d7a98");
        b.innerHTML = esc(q.p.label); b.setAttribute("aria-label", q.p.title || q.p.label);
        b.addEventListener("click", function (e) { e.stopPropagation(); onPick(q.p.id); });
        layer.appendChild(b);
      });
    }

    function embed() {
      var w = root.clientWidth, h = root.clientHeight;
      if (!w || !h) return;
      var R = Math.min(w, h) * 0.45, mpp = d.km * 1000 / R;
      var z = Math.log(156543.03392 * Math.cos(d.lat * Math.PI / 180) / mpp) / Math.LN2, zi = Math.ceil(z), s = Math.pow(2, z - zi);
      var key = [d.lat.toFixed(4), d.lng.toFixed(4), zi, Math.round(w / s), Math.round(h / s)].join();
      if (key !== seen) {
        seen = key;
        base.innerHTML = '<iframe title="Google Maps" loading="eager" referrerpolicy="no-referrer-when-downgrade" tabindex="-1" src="https://www.google.com/maps?ll=' + d.lat.toFixed(6) + "," + d.lng.toFixed(6) + "&z=" + zi + '&hl=de&output=embed"></iframe>';
        var f = base.firstChild; f.style.width = Math.round(w / s) + "px"; f.style.height = Math.round(h / s) + "px"; f.style.transform = "translate(-50%,-50%) scale(" + s + ")";
      }
      over.style.display = "";
      over.innerHTML = '<defs><mask id="smapm"><rect width="100%" height="100%" fill="#fff"/><circle cx="' + w / 2 + '" cy="' + h / 2 + '" r="' + R + '" fill="#000"/></mask></defs><rect width="100%" height="100%" mask="url(#smapm)" fill="' + (d.dark ? "#0d0e10" : "#fff") + '" fill-opacity="' + (d.dark ? 0.5 : 0.42) + '"/><circle cx="' + w / 2 + '" cy="' + h / 2 + '" r="' + R + '" fill="#5d7a98" fill-opacity=".07" stroke="#5d7a98" stroke-width="2.5"/>';
      var c = world(d.lat, d.lng), k = Math.pow(2, z);
      draw(function (la, ln) { var p = world(la, ln); return { x: w / 2 + (p.x - c.x) * k, y: h / 2 + (p.y - c.y) * k }; }, { w: w, h: h });
    }

    function google(lib) {
      if (!map || wasDark !== d.dark) {
        wasDark = d.dark; base.innerHTML = ""; over.style.display = "none"; root.classList.add("smap-g");
        map = new lib.Map(base, { center: { lat: d.lat, lng: d.lng }, zoom: 10, disableDefaultUI: true, styles: d.dark ? NIGHT : CALM, backgroundColor: d.dark ? "#1c1f22" : "#e9ebe6", gestureHandling: "cooperative", clickableIcons: false, keyboardShortcuts: false, isFractionalZoomEnabled: true });
        ring = new lib.Circle({ map: map, fillColor: "#5d7a98", fillOpacity: 0.08, strokeColor: "#5d7a98", strokeWeight: 1.5, clickable: false });
        pane = new lib.OverlayView();
        pane.onAdd = function () { pane.getPanes().overlayMouseTarget.appendChild(layer); };
        pane.draw = function () { var pr = pane.getProjection(); if (pr) draw(function (la, ln) { return pr.fromLatLngToDivPixel(new lib.LatLng(la, ln)); }, null); };
        pane.onRemove = function () {};
        pane.setMap(map);
      }
      var key = [d.lat.toFixed(4), d.lng.toFixed(4), d.km].join();
      if (key !== seen) { seen = key; ring.setCenter({ lat: d.lat, lng: d.lng }); ring.setRadius(d.km * 1000); map.fitBounds(ring.getBounds(), 6); }
      if (pane.getProjection()) pane.draw();
    }

    function show() {
      if (!d || dead) return;
      root.classList.toggle("is-dark", !!d.dark);
      if (d.key && mode !== "embed") {
        mode = "google";
        loadGoogle(d.key).then(function (lib) { if (dead) return; if (lib && lib.Map) { try { google(lib); return; } catch (e) { /* unten weiter */ } } fall(); });
      } else { mode = "embed"; embed(); }
    }
    function fall() { mode = "embed"; map = null; seen = ""; root.classList.remove("smap-g"); root.appendChild(layer); embed(); }
    /* Google meldet einen gesperrten Schlüssel nur so. */
    var before = window.gm_authFailure;
    window.gm_authFailure = function () { if (before) before(); if (!dead && mode === "google") fall(); };
    var ro = window.ResizeObserver ? new ResizeObserver(function () { if (mode === "embed") embed(); }) : null;
    if (ro) ro.observe(root);
    return { update: function (next) { d = next; show(); }, destroy: function () { dead = true; if (ro) ro.disconnect(); el.innerHTML = ""; } };
  };
})();
