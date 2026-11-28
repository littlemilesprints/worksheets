/* LittleMilesPrints — free name tracing worksheet generator.
   Dotted letters are typeset from precomputed centerline paths (assets/letters-*.json),
   extracted offline from the openly licensed Comic Neue and Andika fonts.
   The site does no heavy compute: it scales paths and samples dots along them. */
(function () {
  "use strict";
  var PAGE_W = 816, PAGE_H = 1056;         // US Letter at 96 dpi
  var MARGIN_X = 54, CONTENT_W = PAGE_W - 2 * MARGIN_X;
  var SIZES = { big: 86, medium: 68, small: 54 };   // cap height, sheet px
  var FONT_CSS = { comicneue: "'Comic Neue', cursive", andika: "'Andika', sans-serif" };
  var fonts = {};                           // styleKey -> letter data
  var els = {
    name: document.getElementById("nameInput"),
    style: document.getElementById("styleSelect"),
    size: document.getElementById("sizeSelect"),
    rows: document.getElementById("rowsSelect"),
    guides: document.getElementById("guidesCheck"),
    sheet: document.getElementById("sheet"),
    print: document.getElementById("printBtn")
  };

  function loadFont(key, file) {
    return fetch("assets/" + file).then(function (r) { return r.json(); }).then(function (data) {
      fonts[key] = data;
    });
  }

  function cleanName(raw) {
    var ok = raw.replace(/[^A-Za-z0-9'’.\- ]/g, "").replace(/\s+/g, " ").trim();
    return ok.slice(0, 16);
  }

  function wordWidth(F, text, s) {
    var w = 0;
    for (var i = 0; i < text.length; i++) {
      var g = F.glyphs[text[i]] || F.glyphs[" "];
      if (g) w += g.adv * s;
    }
    return w;
  }

  /* Sample dots along one glyph's paths. x0 = pen x (sheet px), baseY = baseline y. */
  function glyphDots(F, ch, x0, baseY, s, cap) {
    var g = F.glyphs[ch];
    if (!g) return "";
    var spacing = cap * 0.063, r = Math.max(1.1, cap * 0.0195);
    var out = "";
    g.paths.forEach(function (path) {
      var dist = spacing; // drop a dot at the path start
      for (var i = 0; i < path.length - 1; i++) {
        var x1 = path[i][0] * s, y1 = -path[i][1] * s;
        var x2 = path[i + 1][0] * s, y2 = -path[i + 1][1] * s;
        var seg = Math.hypot(x2 - x1, y2 - y1);
        var t = 0;
        while (t < seg) {
          if (dist >= spacing) {
            var fx = x1 + (x2 - x1) * (seg ? t / seg : 0);
            var fy = y1 + (y2 - y1) * (seg ? t / seg : 0);
            out += '<circle cx="' + (x0 + fx).toFixed(1) + '" cy="' + (baseY + fy).toFixed(1) + '" r="' + r.toFixed(2) + '"/>';
            dist = 0;
          }
          var step = Math.min(Math.max(spacing - dist, 0), seg - t) || (seg - t);
          t += step; dist += step;
        }
      }
    });
    return out;
  }

  function dottedWord(F, text, x0, baseY, s, cap) {
    var out = "", x = x0;
    for (var i = 0; i < text.length; i++) {
      out += glyphDots(F, text[i], x, baseY, s, cap);
      var g = F.glyphs[text[i]] || F.glyphs[" "];
      if (g) x += g.adv * s;
    }
    return out;
  }

  function guideLines(F, baseY, s, cap, show) {
    if (!show) return "";
    var top = baseY - cap, mid = baseY - F.xHeight * s;
    return '<line x1="' + MARGIN_X + '" y1="' + top.toFixed(1) + '" x2="' + (PAGE_W - MARGIN_X) + '" y2="' + top.toFixed(1) + '" stroke="#6E96BE" stroke-width="2"/>' +
      '<line x1="' + MARGIN_X + '" y1="' + mid.toFixed(1) + '" x2="' + (PAGE_W - MARGIN_X) + '" y2="' + mid.toFixed(1) + '" stroke="#E08282" stroke-width="1.6" stroke-dasharray="10 8"/>' +
      '<line x1="' + MARGIN_X + '" y1="' + baseY.toFixed(1) + '" x2="' + (PAGE_W - MARGIN_X) + '" y2="' + baseY.toFixed(1) + '" stroke="#6E96BE" stroke-width="2.4"/>';
  }

  function render() {
    var styleKey = els.style.value;
    var F = fonts[styleKey];
    if (!F) return;
    var name = cleanName(els.name.value) || "Bruce";
    var cap = SIZES[els.size.value] || SIZES.big;
    var s = cap / F.cap;
    var showGuides = els.guides.checked;
    var rowsWanted = parseInt(els.rows.value, 10) || 4;
    var parts = [];

    // Header
    parts.push('<text x="' + MARGIN_X + '" y="64" font-family="\'Comic Neue\', cursive" font-weight="700" font-size="31" fill="#2D2A26">Trace your name!</text>');
    parts.push('<text x="' + (PAGE_W - MARGIN_X) + '" y="64" text-anchor="end" font-family="\'Nunito\', sans-serif" font-size="13.5" fill="#9A9186">LittleMilesPrints</text>');

    // Model line: the name in solid letters
    var modelBase = 96 + cap;
    parts.push('<text x="' + MARGIN_X + '" y="' + (modelBase - cap - 12) + '" font-family="\'Nunito\', sans-serif" font-size="15" fill="#9A9186">My name is</text>');
    var modelSize = cap * (F.upem / F.cap);
    parts.push('<text x="' + MARGIN_X + '" y="' + modelBase + '" font-family="' + FONT_CSS[styleKey] + '" font-size="' + modelSize.toFixed(1) + '" fill="#2D2A26">' +
      name.replace(/&/g, "&amp;").replace(/</g, "&lt;") + '</text>');
    parts.push(guideLines(F, modelBase, s, cap, showGuides));

    // Tracing rows
    var rowH = cap * 1.85;
    var y = modelBase + rowH;
    var wW = wordWidth(F, name, s);
    var gap = cap * 0.55;
    var reps = Math.max(1, Math.min(4, Math.floor((CONTENT_W + gap) / (wW + gap))));
    var bottomLimit = PAGE_H - 52;
    var rowsDone = 0;
    while (rowsDone < rowsWanted && y <= bottomLimit) {
      parts.push(guideLines(F, y, s, cap, showGuides));
      parts.push('<g fill="#3C3C3C">');
      for (var rIdx = 0; rIdx < reps; rIdx++) {
        parts.push(dottedWord(F, name, MARGIN_X + rIdx * (wW + gap), y, s, cap));
      }
      parts.push('</g>');
      y += rowH;
      rowsDone++;
    }
    // Blank practice rows (up to 2, while they fit)
    var blanks = 0;
    while (blanks < 2 && y <= bottomLimit) {
      parts.push(guideLines(F, y, s, cap, true));
      y += rowH;
      blanks++;
    }

    // Footer printed on every sheet
    parts.push('<text x="' + (PAGE_W / 2) + '" y="' + (PAGE_H - 20) + '" text-anchor="middle" font-family="\'Nunito\', sans-serif" font-size="11.5" fill="#B4AA9E">Made with the free name tracing generator from LittleMilesPrints · Full busy packs on Etsy: littlemilesprints.etsy.com</text>');

    els.sheet.innerHTML = parts.join("");
  }

  ["input", "change"].forEach(function (evt) {
    [els.name, els.style, els.size, els.rows, els.guides].forEach(function (el) {
      el.addEventListener(evt, render);
    });
  });
  els.print.addEventListener("click", function () { window.print(); });

  Promise.all([loadFont("comicneue", "letters-comicneue.json"), loadFont("andika", "letters-andika.json")])
    .then(render)
    .catch(function () {
      els.sheet.innerHTML = '<text x="60" y="120" font-family="sans-serif" font-size="18" fill="#B00">Could not load the letter data. Please check your connection and reload.</text>';
    });
})();
