/* Velappky – společný export pracovního listu do PDF (bez tiskového dialogu).
   List se vykreslí stejně jako při tisku: obsah stránky se zkopíruje do skrytého rámu,
   použijí se pravidla @media print a @page, a z rozložení se vektorově nakreslí PDF
   (text jako text s vloženým písmem, SVG přes svg2pdf). Knihovny se načtou až při kliknutí.
   Použití: VelaPDF.bind(tlačítko, () => ({ filename: 'abaku-list-123.pdf' }));
   Knihovny: jsPDF 4.2.1 (MIT), svg2pdf.js 2.9.0 (MIT); písma Inter a Lexend (SIL OFL 1.1). */
(function () {
  'use strict';
  var BASE = '/assets/', VER = '202611301200';
  var LIBS = [BASE + 'vendor/jspdf/jspdf.umd.min.js?v=4.2.1', BASE + 'vendor/svg2pdf/svg2pdf.umd.min.js?v=2.9.0'];
  var FAMS = {
    VelaSans: { file: 'inter', weights: [400, 500, 600, 700, 800] },
    VelaLexend: { file: 'lexend', weights: [300, 400, 500, 600, 700, 800] }
  };
  var ASC = 0.8;
  var METRICS = { VelaSans: { asc: 0.96875, desc: -0.2412, xh: 0.5459 }, VelaLexend: { asc: 1, desc: -0.25, xh: 0.525 } };             /* ascent / (ascent + descent) u obou písem (hhea) */
  var PX = 0.75;             /* 1 CSS px = 0,75 pt */
  var MM = 72 / 25.4;        /* 1 mm v pt */
  var PAGE = { a4: [210, 297], a5: [148, 210], letter: [215.9, 279.4] };

  var libsP = null, fontBytes = {};

  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.async = false;
      s.onload = res; s.onerror = function () { rej(new Error('Nepodařilo se načíst ' + src)); };
      document.head.appendChild(s);
    });
  }
  function loadLibs() {
    if (window.jspdf && window.jspdf.jsPDF && window.jspdf.jsPDF.API.svg) return Promise.resolve();
    if (!libsP) libsP = LIBS.reduce(function (p, src) { return p.then(function () { return loadScript(src); }); }, Promise.resolve())
      .catch(function (e) { libsP = null; throw e; });
    return libsP;
  }
  function fontKey(fam, w) { return fam + w; }
  function getFont(fam, w) {
    var k = fontKey(fam, w);
    if (!fontBytes[k]) fontBytes[k] = fetch(BASE + 'pdf/fonts/' + FAMS[fam].file + '-' + w + '.ttf?v=' + VER)
      .then(function (r) { if (!r.ok) throw new Error('Písmo se nenačetlo'); return r.arrayBuffer(); })
      .catch(function (e) { delete fontBytes[k]; throw e; });
    return fontBytes[k];
  }
  function b64(buf) {
    var b = new Uint8Array(buf), s = '', i;
    for (i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(s);
  }
  /* výběr řezu jako v CSS (font matching) */
  function pickWeight(fam, want) {
    var ws = FAMS[fam].weights, w = +want || 400, i, up = ws.filter(function (x) { return x >= w; }), dn = ws.filter(function (x) { return x <= w; }).reverse();
    if (ws.indexOf(w) >= 0) return w;
    if (w >= 400 && w <= 500) { for (i = 0; i < up.length; i++) if (up[i] <= 500) return up[i]; return dn.length ? dn[0] : up[0]; }
    if (w < 400) return dn.length ? dn[0] : up[0];
    return up.length ? up[0] : dn[0];
  }
  function famOf(cssFamily) { return /VelaLexend/i.test(cssFamily || '') ? 'VelaLexend' : 'VelaSans'; }
  function mapFamily(v) {
    if (!v || /^\s*(inherit|initial|unset|revert)\s*$/i.test(v)) return null;
    if (/lexend/i.test(v)) return 'VelaLexend';
    return /var\(/.test(v) ? null : 'VelaSans';
  }

  /* ---------- CSS: pravidla pro tisk jako pravidla obrazovky ---------- */
  function isPrintMedia(m) {
    var t = (m.mediaText || '').toLowerCase();
    return /\bprint\b/.test(t) && !/\bnot\s+print\b/.test(t) && !/\bscreen\b/.test(t);
  }
  function isScreenOnly(m) {
    var t = (m.mediaText || '').toLowerCase();
    return (/\bscreen\b/.test(t) && !/\bprint\b/.test(t)) || /\bnot\s+print\b/.test(t);
  }
  function collect(rules, out, page, inPrint) {
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i], name = r.constructor && r.constructor.name;
      if (r.type === 4 /* MEDIA */) {
        if (isPrintMedia(r.media)) collect(r.cssRules, out, page, true);
        else if (!isScreenOnly(r.media)) { var inner = []; collect(r.cssRules, inner, page, inPrint); out.push('@media ' + r.media.mediaText + '{' + inner.join('\n') + '}'); }
      } else if (r.type === 6 /* PAGE */) {
        if (r.selectorText && r.selectorText.trim()) continue; /* :first apod. */
        var st = r.style, sz = st.getPropertyValue('size');
        if (sz) page.size = sz;
        ['top', 'right', 'bottom', 'left'].forEach(function (s) { var v = st.getPropertyValue('margin-' + s); if (v) page.margin[s] = v; });
      } else if (r.type === 5 /* FONT_FACE */) {
        continue;
      } else if (r.type === 3 /* IMPORT */) {
        try { collect(r.styleSheet.cssRules, out, page, inPrint); } catch (e) { }
      } else {
        out.push(r.cssText);
      }
    }
  }
  function cssLen(v, ref) {
    v = String(v || '').trim(); var n = parseFloat(v); if (isNaN(n)) return null;
    if (/mm$/.test(v)) return n; if (/cm$/.test(v)) return n * 10; if (/in$/.test(v)) return n * 25.4;
    if (/pt$/.test(v)) return n / MM; if (/px$/.test(v)) return n * 25.4 / 96; if (/%$/.test(v)) return n / 100 * ref; return n * 25.4 / 96;
  }
  function pageGeometry(page, opts) {
    var size = (opts.size || page.size || 'A4').toLowerCase(), dims = PAGE.a4, m;
    Object.keys(PAGE).forEach(function (k) { if (size.indexOf(k) >= 0) dims = PAGE[k]; });
    m = size.match(/([\d.]+\s*(mm|cm|in|pt|px))\s+([\d.]+\s*(mm|cm|in|pt|px))/);
    if (m) dims = [cssLen(m[1]), cssLen(m[3])];
    var land = opts.orientation ? opts.orientation === 'landscape' : /landscape/.test(size);
    var w = land ? Math.max(dims[0], dims[1]) : Math.min(dims[0], dims[1]), h = land ? Math.min(dims[0], dims[1]) : Math.max(dims[0], dims[1]);
    var mg = opts.margin, def = 10;
    if (typeof mg === 'number') mg = [mg, mg, mg, mg];
    if (!mg) mg = ['top', 'right', 'bottom', 'left'].map(function (s, i) { var v = page.margin[s]; return v == null ? def : cssLen(v, i % 2 ? w : h); });
    return { w: w, h: h, land: land, mt: mg[0], mr: mg[1], mb: mg[2], ml: mg[3] };
  }

  /* ---------- skrytý rám s tiskovým rozložením ---------- */
  function buildFrame(geo, css, faces) {
    var fr = document.createElement('iframe'), mmPx = 96 / 25.4;
    var cw = (geo.w - geo.ml - geo.mr) * mmPx, ch = (geo.h - geo.mt - geo.mb) * mmPx;
    fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1;
    fr.style.cssText = 'position:fixed;left:-20000px;top:0;width:' + cw + 'px;height:' + ch + 'px;border:0;opacity:0;pointer-events:none;';
    document.body.appendChild(fr);
    var d = fr.contentDocument, w = fr.contentWindow;
    var body = document.body.cloneNode(true);
    Array.prototype.forEach.call(body.querySelectorAll('script, iframe, noscript, link[rel="preload"]'), function (n) { n.remove(); });
    var htmlEl = document.documentElement;
    d.open();
    d.write('<!doctype html><html lang="' + (htmlEl.lang || 'cs') + '"><head><meta charset="utf-8"><base href="' + location.href.replace(/"/g, '&quot;') + '">' +
      '<style>html{font-family:VelaSans}</style><style id="vpdf-css"></style>' +
      '<style>*{font-kerning:none!important;font-variant-ligatures:none!important;font-synthesis:none!important;-webkit-text-size-adjust:none!important;text-size-adjust:none!important;transition:none!important;animation:none!important}html,body{margin:0}</style>' +
      '</head><body></body></html>');
    d.close();
    d.getElementById('vpdf-css').textContent = css;
    if (htmlEl.className) d.documentElement.className = htmlEl.className;
    if (htmlEl.getAttribute('style')) d.documentElement.setAttribute('style', htmlEl.getAttribute('style'));
    var nb = d.importNode(body, true);
    d.documentElement.replaceChild(nb, d.body);
    /* písma: vše na VelaSans / VelaLexend */
    var sheet = d.getElementById('vpdf-css').sheet;
    (function fix(rules) {
      for (var i = 0; i < rules.length; i++) {
        var r = rules[i];
        if (r.style) {
          var ff = r.style.getPropertyValue('font-family'), mf = mapFamily(ff);
          if (mf) r.style.setProperty('font-family', mf, r.style.getPropertyPriority('font-family'));
          var fv = r.style.getPropertyValue('--font');
          if (fv) r.style.setProperty('--font', mapFamily(fv) || 'VelaSans');
        }
        if (r.cssRules) fix(r.cssRules);
      }
    })(sheet.cssRules);
    Array.prototype.forEach.call(d.querySelectorAll('[style]'), function (el) {
      var mf = mapFamily(el.style.fontFamily); if (mf) el.style.fontFamily = mf;
    });
    Array.prototype.forEach.call(d.querySelectorAll('[font-family]'), function (el) {
      el.setAttribute('font-family', mapFamily(el.getAttribute('font-family')) || 'VelaSans');
    });
    var loads = faces.map(function (f) { var ff = new w.FontFace(f.fam, f.buf.slice(0), { weight: String(f.w), style: 'normal' }); d.fonts.add(ff); return ff.load(); });
    return { frame: fr, doc: d, win: w, cw: cw, ch: ch, loads: loads };
  }

  /* ---------- barvy ---------- */
  function parseColor(c) {
    if (!c || c === 'transparent' || c === 'none') return null;
    var m = c.match(/rgba?\(([^)]+)\)/);
    if (m) { var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat); var a = p.length > 3 ? p[3] : 1; if (/%/.test(m[1].split(/[\s,\/]+/).filter(Boolean)[3] || '')) a /= 100; return a <= 0 ? null : { r: p[0], g: p[1], b: p[2], a: a }; }
    m = c.match(/color\(srgb\s+([^)]+)\)/);
    if (m) { var q = m[1].split(/[\s\/]+/).filter(Boolean).map(parseFloat); var aa = q.length > 3 ? q[3] : 1; return aa <= 0 ? null : { r: q[0] * 255, g: q[1] * 255, b: q[2] * 255, a: aa }; }
    return null;
  }
  function isWhite(c) { return c && c.r >= 254.5 && c.g >= 254.5 && c.b >= 254.5; }

  /* ---------- sběr kreslených prvků z rozložení ---------- */
  function px(v) { return parseFloat(v) || 0; }
  function scan(fr, svgFonts) {
    var d = fr.doc, w = fr.win, items = [], atoms = [], breaks = [], used = {};
    var sx = w.scrollX || 0, sy = w.scrollY || 0;
    function R(r) { return { x: r.left + sx, y: r.top + sy, w: r.width, h: r.height }; }
    function useFont(fam, wt) { var pw = pickWeight(fam, wt); used[fontKey(fam, pw)] = { fam: fam, w: pw }; return fontKey(fam, pw); }
    function walk(el, alpha) {
      var cs = w.getComputedStyle(el);
      if (cs.display === 'none') return;
      var a = alpha * (parseFloat(cs.opacity) || (cs.opacity === '0' ? 0 : 1));
      if (a <= 0.001) return;
      var tag = el.tagName.toLowerCase(), vis = cs.visibility === 'visible';
      var rect = el.getBoundingClientRect();
      if (cs.breakBefore === 'page' || cs.pageBreakBefore === 'always') breaks.push(rect.top + sy);
      if (tag === 'svg') {
        if (vis && rect.width > 0 && rect.height > 0) { var r0 = R(rect); items.push({ t: 'svg', el: el, r: r0, a: a }); atoms.push(r0); }
      } else if (tag === 'img') {
        if (vis && rect.width > 0 && el.complete && el.naturalWidth) { var r1 = R(rect); items.push({ t: 'img', el: el, r: r1, a: a }); atoms.push(r1); }
      } else {
        if (vis && el !== d.body && el !== d.documentElement && rect.width > 0 && rect.height > 0) {
          var bg = parseColor(cs.backgroundColor), sides = ['Top', 'Right', 'Bottom', 'Left'].map(function (s) {
            var st = cs['border' + s + 'Style'], wd = px(cs['border' + s + 'Width']), col = parseColor(cs['border' + s + 'Color']);
            return (st === 'none' || st === 'hidden' || !wd || !col) ? null : { w: wd, s: st, c: col };
          });
          if (bg || sides.some(Boolean)) {
            var rb = R(rect), rad = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map(function (k) {
              var v = cs['border' + k + 'Radius'] || '0'; var n = parseFloat(v) || 0; if (/%/.test(v.split(' ')[0])) n = n / 100 * Math.min(rect.width, rect.height); return n;
            });
            items.push({ t: 'box', r: rb, bg: bg, sides: sides, rad: rad, a: a });
            atoms.push(rb);
          }
          if (cs.breakInside === 'avoid' || cs.pageBreakInside === 'avoid') atoms.push(R(rect));
        }
        for (var n = el.firstChild; n; n = n.nextSibling) {
          if (n.nodeType === 1) walk(n, a);
          else if (n.nodeType === 3 && vis && /\S/.test(n.nodeValue)) text(n, cs, a);
        }
      }
      if (cs.breakAfter === 'page' || cs.pageBreakAfter === 'always') breaks.push(rect.bottom + sy);
    }
    function text(node, cs, a) {
      var col = parseColor(cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color ? cs.webkitTextFillColor : cs.color); if (!col) return;
      var fam = famOf(cs.fontFamily), font = useFont(fam, cs.fontWeight), size = px(cs.fontSize);
      var tt = cs.textTransform, s = node.nodeValue, re = /\S+/g, m, range = d.createRange();
      var tf = function (str) { return tt === 'uppercase' ? str.toLocaleUpperCase('cs') : tt === 'lowercase' ? str.toLocaleLowerCase('cs') : str; };
      while ((m = re.exec(s))) {
        range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length);
        var rs = Array.prototype.filter.call(range.getClientRects(), function (r) { return r.width > 0.01; });
        if (!rs.length) continue;
        if (rs.length === 1) push(tf(m[0]), rs[0]);
        else for (var k = 0; k < m[0].length; k++) {       /* slovo zalomené na víc řádků: po znacích */
          var ch = m[0][k]; if (/[\uDC00-\uDFFF]/.test(ch)) continue;
          var len = /[\uD800-\uDBFF]/.test(ch) ? 2 : 1;
          range.setStart(node, m.index + k); range.setEnd(node, m.index + k + len);
          var r2 = range.getClientRects()[0]; if (r2 && r2.width > 0.01) push(tf(m[0].substr(k, len)), r2);
        }
      }
      function push(str, r) { var rr = R(r); items.push({ t: 'text', s: str, r: rr, font: font, size: size, c: col, a: a }); atoms.push(rr); }
    }
    walk(d.body, 1);
    return { items: items, atoms: atoms, breaks: breaks, used: used };
  }

  /* ---------- rozdělení na strany ---------- */
  function paginate(sc, H) {
    var tol = 0.75, items = sc.items, atoms = sc.atoms, breaks = sc.breaks.slice().sort(function (a, b) { return a - b; });
    if (!items.length) return [[0, H]];
    var top = Infinity, end = -Infinity;
    items.forEach(function (it) { if (it.t === 'box' && isWhite(it.bg) && !it.sides.some(Boolean)) return; top = Math.min(top, it.r.y); end = Math.max(end, it.r.y + it.r.h); });
    if (!isFinite(top)) return [[0, H]];
    var start = Math.min(0, top), pages = [], guard = 0;
    while (start < end - tol && guard++ < 500) {
      var limit = start + H, cut = null, forced = false;
      for (var i = 0; i < breaks.length; i++) if (breaks[i] > start + tol && breaks[i] <= limit + tol) { cut = breaks[i]; forced = true; break; }
      if (cut == null) {
        if (end <= limit + tol) cut = end;
        else {
          cut = limit;
          for (var changed = true, g = 0; changed && g < 1000; g++) {
            changed = false;
            for (var j = 0; j < atoms.length; j++) {
              var t = atoms[j];
              if (t.h <= H && t.y > start + tol && t.y < cut - tol && t.y + t.h > cut + tol) { cut = t.y; changed = true; }
            }
          }
          if (cut <= start + tol) cut = limit;
        }
      }
      pages.push([start, cut]);
      var next = cut;
      start = next;
    }
    return pages;
  }

  /* ---------- kreslení do PDF ---------- */
  function setAlpha(doc, a) { doc.setGState(new doc.GState({ opacity: a, 'stroke-opacity': a })); }
  function drawBox(doc, it, ox, oy) {
    var x = ox + it.r.x * PX, y = oy + it.r.y * PX, w = it.r.w * PX, h = it.r.h * PX, rad = it.rad.map(function (v) { return Math.min(v * PX, w / 2, h / 2); });
    var r = Math.max.apply(null, rad);
    if (it.bg) {
      var a = it.bg.a * it.a; if (a < 1) setAlpha(doc, a);
      doc.setFillColor(it.bg.r, it.bg.g, it.bg.b);
      if (r > 0.01) doc.roundedRect(x, y, w, h, r, r, 'F'); else doc.rect(x, y, w, h, 'F');
      if (a < 1) setAlpha(doc, 1);
    }
    var S = it.sides, same = S[0] && S.every(function (s) { return s && s.w === S[0].w && s.s === S[0].s && s.c.r === S[0].c.r && s.c.g === S[0].c.g && s.c.b === S[0].c.b && s.c.a === S[0].c.a; });
    if (same) {
      var s0 = S[0], bw = s0.w * PX, aa = s0.c.a * it.a; if (aa < 1) setAlpha(doc, aa);
      doc.setDrawColor(s0.c.r, s0.c.g, s0.c.b); doc.setLineWidth(bw); dash(doc, s0, bw);
      var ri = Math.max(0, r - bw / 2);
      if (ri > 0.01) doc.roundedRect(x + bw / 2, y + bw / 2, w - bw, h - bw, ri, ri, 'S'); else doc.rect(x + bw / 2, y + bw / 2, w - bw, h - bw, 'S');
      doc.setLineDashPattern([], 0); if (aa < 1) setAlpha(doc, 1);
      return;
    }
    S.forEach(function (s, i) {
      if (!s) return;
      var bw = s.w * PX, a2 = s.c.a * it.a; if (a2 < 1) setAlpha(doc, a2);
      if (s.s === 'solid' || s.s === 'double' || s.s === 'groove' || s.s === 'ridge' || s.s === 'inset' || s.s === 'outset') {
        doc.setFillColor(s.c.r, s.c.g, s.c.b);
        if (i === 0) doc.rect(x, y, w, bw, 'F'); else if (i === 2) doc.rect(x, y + h - bw, w, bw, 'F');
        else if (i === 1) doc.rect(x + w - bw, y, bw, h, 'F'); else doc.rect(x, y, bw, h, 'F');
      } else {
        doc.setDrawColor(s.c.r, s.c.g, s.c.b); doc.setLineWidth(bw); dash(doc, s, bw);
        if (i === 0) doc.line(x, y + bw / 2, x + w, y + bw / 2); else if (i === 2) doc.line(x, y + h - bw / 2, x + w, y + h - bw / 2);
        else if (i === 1) doc.line(x + w - bw / 2, y, x + w - bw / 2, y + h); else doc.line(x + bw / 2, y, x + bw / 2, y + h);
        doc.setLineDashPattern([], 0);
      }
      if (a2 < 1) setAlpha(doc, 1);
    });
  }
  function dash(doc, s, bw) {
    if (s.s === 'dashed') doc.setLineDashPattern([bw * 3, bw * 2], 0);
    else if (s.s === 'dotted') { doc.setLineDashPattern([0, bw * 2], 0); doc.setLineCap('round'); }
    else { doc.setLineDashPattern([], 0); doc.setLineCap('butt'); }
  }
  function drawText(doc, it, ox, oy) {
    var a = it.c.a * it.a;
    doc.setFont(it.font, 'normal'); doc.setFontSize(it.size * PX); doc.setTextColor(it.c.r, it.c.g, it.c.b);
    var x = ox + it.r.x * PX, base = oy + (it.r.y + it.r.h * ASC) * PX;
    if (it.r.h > it.size * 1.6) base = oy + (it.r.y + it.r.h / 2 + it.size * 0.3) * PX; /* nečekaně vysoký box (např. inline-block) */
    var want = it.r.w * PX, have = doc.getTextWidth(it.s), n = Array.from(it.s).length, cs = n > 1 ? (want - have) / n : 0;
    if (Math.abs(cs) > it.size * PX * 0.25) cs = 0;
    if (a < 1) setAlpha(doc, a);
    doc.text(it.s, x, base, Math.abs(cs) > 0.005 ? { charSpace: cs, baseline: 'alphabetic' } : { baseline: 'alphabetic' });
    if (a < 1) setAlpha(doc, 1);
  }
  var SVG_PROPS = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'opacity', 'font-size', 'text-anchor', 'dominant-baseline', 'alignment-baseline', 'letter-spacing', 'visibility', 'clip-rule'];
  function svgClone(win, el, used) {
    var cl = el.cloneNode(true);
    (function sync(o, c) {
      if (o.nodeType !== 1) return;
      var cs = win.getComputedStyle(o);
      if (cs.display === 'none') { c.parentNode && c.parentNode.removeChild(c); return; }
      SVG_PROPS.forEach(function (p) {
        var v = cs.getPropertyValue(p); if (!v) return;
        if (p === 'stroke-width' || p === 'font-size' || p === 'stroke-dashoffset' || p === 'letter-spacing') v = String(v).replace(/px/g, '');
        if (p === 'stroke-dasharray') v = v === 'none' ? 'none' : v.replace(/px/g, '').replace(/,/g, ' ');
        if (p === 'letter-spacing' && (v === 'normal' || v === '0')) return;
        if (p === 'dominant-baseline') return;
        if (p === 'alignment-baseline' && v === 'auto') return;
        if ((p === 'fill' || p === 'stroke') && /^url\(/.test(v)) v = v.replace(/^url\(["']?[^#"']*(#[^"')]+)["']?\)$/, 'url($1)');
        c.setAttribute(p, v);
      });
      var tg = o.tagName.toLowerCase();
      if (tg === 'text' || tg === 'tspan' || tg === 'textpath') {
        var fam = famOf(cs.fontFamily), pw = pickWeight(fam, cs.fontWeight); used[fontKey(fam, pw)] = { fam: fam, w: pw };
        c.setAttribute('font-family', fontKey(fam, pw)); c.setAttribute('font-weight', 'normal'); c.setAttribute('font-style', 'normal');
        /* dominant-baseline svg2pdf nepodporuje: posuneme y o rozdíl účaří */
        var db = cs.dominantBaseline, mt = METRICS[fam], k = 0;
        if (db === 'central') k = (mt.asc + mt.desc) / 2; else if (db === 'middle') k = mt.xh / 2;
        else if (db === 'hanging') k = mt.asc * 0.8; else if (db === 'text-before-edge' || db === 'text-top') k = mt.asc;
        else if (db === 'text-after-edge' || db === 'text-bottom' || db === 'ideographic') k = mt.desc;
        var own = tg === 'text' || c.getAttribute('y') != null;
        if (k && own) {
          var dy = k * px(cs.fontSize), ys = c.getAttribute('y');
          if (ys != null && ys !== '') c.setAttribute('y', ys.trim().split(/[\s,]+/).map(function (v) { return (parseFloat(v) || 0) + dy; }).join(' '));
          else if (tg === 'text') c.setAttribute('y', dy);
        }
      }
      c.removeAttribute('class'); c.removeAttribute('style');
      var oc = o.children, cc = Array.prototype.slice.call(c.children);
      for (var i = 0; i < oc.length; i++) if (cc[i]) sync(oc[i], cc[i]);
    })(el, cl);
    /* obrys textu pod výplní (paint-order: stroke) – svg2pdf ho neumí, rozdělíme na dvě kopie */
    Array.prototype.forEach.call(cl.querySelectorAll('text'), function (t, i) {
      var o = el.querySelectorAll('text')[i]; if (!o) return;
      var po = win.getComputedStyle(o).paintOrder || '';
      if (/^stroke/.test(po) && t.getAttribute('stroke') && t.getAttribute('stroke') !== 'none') {
        var under = t.cloneNode(true); under.setAttribute('fill', 'none'); t.setAttribute('stroke', 'none');
        t.parentNode.insertBefore(under, t);
      }
    });
    Array.prototype.forEach.call(cl.querySelectorAll('style, script, title, desc'), function (n) { n.remove(); });
    if (!cl.getAttribute('viewBox')) {
      var r = el.getBoundingClientRect(); cl.setAttribute('viewBox', '0 0 ' + r.width + ' ' + r.height);
    }
    cl.setAttribute('width', el.getBoundingClientRect().width); cl.setAttribute('height', el.getBoundingClientRect().height);
    return cl;
  }

  function download(blob, filename) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = filename; a.rel = 'noopener'; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 60000);
  }

  /* ---------- hlavní funkce ---------- */
  function make(opts) {
    opts = opts || {};
    var page = { size: null, margin: {} }, parts = [];
    Array.prototype.forEach.call(document.styleSheets, function (s) {
      var rules; try { rules = s.cssRules; } catch (e) { return; }
      if (s.media && s.media.mediaText && isScreenOnly(s.media)) return;
      collect(rules, parts, page, false);
    });
    var css = parts.join('\n'), geo = pageGeometry(page, opts);
    var fams = ['VelaSans'].concat(/lexend/i.test(css) ? ['VelaLexend'] : []);
    var list = []; fams.forEach(function (f) { FAMS[f].weights.forEach(function (w) { list.push({ fam: f, w: w }); }); });
    var fr;
    return Promise.all([loadLibs()].concat(list.map(function (f) { return getFont(f.fam, f.w).then(function (b) { f.buf = b; }); })))
      .then(function () {
        fr = buildFrame(geo, css, list);
        return Promise.all(fr.loads.concat([new Promise(function (r) { setTimeout(r, 30); })]).concat(
          Array.prototype.map.call(fr.doc.images, function (im) { return im.complete ? 0 : new Promise(function (r) { im.onload = im.onerror = r; }); })));
      })
      .then(function () {
        var used = {}, sc = scan(fr, used), H = fr.ch;
        var pages = paginate(sc, H);
        var jsPDF = window.jspdf.jsPDF;
        var doc = new jsPDF({ orientation: geo.land ? 'landscape' : 'portrait', unit: 'pt', format: [geo.w * MM, geo.h * MM], compress: true });
        doc.setProperties({ title: opts.title || document.title, creator: 'Velappky (velappky.cz)' });
        var svgs = sc.items.filter(function (it) { return it.t === 'svg'; });
        svgs.forEach(function (it) { it.clone = svgClone(fr.win, it.el, used); });
        Object.keys(sc.used).forEach(function (k) { used[k] = sc.used[k]; });
        return Promise.all(Object.keys(used).map(function (k) { return getFont(used[k].fam, used[k].w).then(function (buf) { doc.addFileToVFS(k + '.ttf', b64(buf)); doc.addFont(k + '.ttf', k, 'normal', 'normal', 'Identity-H'); }); }))
          .then(function () {
            var ox = geo.ml * MM, chain = Promise.resolve();
            pages.forEach(function (pg, pi) {
              chain = chain.then(function () {
                if (pi > 0) doc.addPage([geo.w * MM, geo.h * MM], geo.land ? 'landscape' : 'portrait');
                var oy = geo.mt * MM - pg[0] * PX, tol = 0.75, inner = Promise.resolve();
                sc.items.forEach(function (it) {
                  var y0 = it.r.y, y1 = it.r.y + it.r.h;
                  var on = it.t === 'box' && it.r.h > H + tol ? (y1 > pg[0] + tol && y0 < pg[1] - tol) : ((y0 + y1) / 2 >= pg[0] && (y0 + y1) / 2 < pg[1]);
                  if (!on) return;
                  inner = inner.then(function () {
                    if (it.t === 'box') drawBox(doc, it, ox, oy);
                    else if (it.t === 'text') drawText(doc, it, ox, oy);
                    else if (it.t === 'img') { try { doc.addImage(it.el, ox + it.r.x * PX, oy + it.r.y * PX, it.r.w * PX, it.r.h * PX); } catch (e) { } }
                    else if (it.t === 'svg') {
                      if (it.a < 1) setAlpha(doc, it.a);
                      return doc.svg(it.clone, { x: ox + it.r.x * PX, y: oy + it.r.y * PX, width: it.r.w * PX, height: it.r.h * PX }).then(function () { if (it.a < 1) setAlpha(doc, 1); });
                    }
                  });
                });
                return inner;
              });
            });
            return chain;
          })
          .then(function () { return { doc: doc, pages: pages.length, geo: geo }; });
      })
      .then(function (res) { fr.frame.remove(); return res; }, function (e) { if (fr) fr.frame.remove(); throw e; });
  }

  function save(opts) {
    opts = opts || {};
    return Promise.resolve(opts.before && opts.before()).then(function () { return make(opts); }).then(function (res) {
      var blob = res.doc.output('blob'), name = (opts.filename || 'velappky-list.pdf').replace(/[^\w.\-]+/g, '-');
      VelaPDF.last = { filename: name, size: blob.size, pages: res.pages, w: res.geo.w, h: res.geo.h };
      download(blob, name);
      return VelaPDF.last;
    }).then(function (r) { if (opts.after) opts.after(); return r; }, function (e) { if (opts.after) opts.after(); throw e; });
  }

  /* tlačítko: stav „Připravuji…“, chyba jako jednoduchá hláška */
  function preload() {
    var lex = Array.prototype.some.call(document.styleSheets, function (s) { try { return /lexend/i.test(Array.prototype.map.call(s.cssRules, function (r) { return r.cssText; }).join('')); } catch (e) { return false; } });
    var fams = ['VelaSans'].concat(lex ? ['VelaLexend'] : []);
    return Promise.all([loadLibs()].concat([].concat.apply([], fams.map(function (f) { return FAMS[f].weights.map(function (w) { return getFont(f, w); }); })))).catch(function () { });
  }
  function bind(btn, getOpts) {
    if (!btn) return;
    /* knihovny a písma se začnou načítat už při najetí, dotyku nebo fokusu, aby PDF bylo hned */
    var warm = function () { ['pointerenter', 'touchstart', 'focus'].forEach(function (ev) { btn.removeEventListener(ev, warm); }); preload(); };
    ['pointerenter', 'touchstart', 'focus'].forEach(function (ev) { btn.addEventListener(ev, warm, { passive: true }); });
    btn.addEventListener('click', function () {
      if (btn.disabled) return;
      var lbl = btn.querySelector('span') || btn, old = lbl.textContent, opts = typeof getOpts === 'function' ? getOpts() : (getOpts || {});
      btn.disabled = true; btn.setAttribute('aria-busy', 'true'); lbl.textContent = 'Připravuji PDF…';
      save(opts).catch(function (e) {
        if (window.console) console.warn('VelaPDF:', e);
        alert('PDF se nepodařilo vytvořit. Zkuste to prosím znovu.');
      }).then(function () { btn.disabled = false; btn.removeAttribute('aria-busy'); lbl.textContent = old; });
    });
  }

  var VelaPDF = window.VelaPDF = { save: save, make: make, bind: bind, preload: preload };
})();
