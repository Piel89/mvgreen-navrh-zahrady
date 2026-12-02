/*
 * Výstup ročního plánu po zaplacení (2026-11-20, Martin: „hezký, přehledný, hravý, interaktivní, originální“; schválený prototyp „Trávníkový rok“).
 * Jen vykreslení: všechna čísla přicházejí z brain.js (decide) a z odpovědí zákazníka. Žádné načítání z cizích serverů.
 * Použití (plan-page.js): MVGreenPlanOutput.html(ctx) vrátí kostru, MVGreenPlanOutput.mount(ctx) ji naplní a zapojí ovládání.
 * ctx = { r, rows, climate, prof, area, kg:function }
 */
(function () {
  'use strict';
  var MON = ['Led', 'Úno', 'Bře', 'Dub', 'Kvě', 'Čvn', 'Čvc', 'Srp', 'Zář', 'Říj', 'Lis', 'Pro'];
  var MONF = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
  var KNAME = { K: 'Draslíkové', N: 'Rychlé dusíkaté', C: 'Celoroční vyvážené', D: 'Dusíkaté bez P a K' };
  var KLOOK = { K: 'draslíkové', N: 'rychlé dusíkaté', C: 'vyvážené', D: 'dusíkaté bez P a K' };
  var S = { month: new Date().getMonth(), wk: (function () { var mm = new Date().getMonth(); return mm >= 5 && mm <= 7 ? 'summer' : 'spring'; })(), tbl: false, mow: null, done: {}, dates: {} };
  try { var sv = JSON.parse(localStorage.getItem('mvgSeasonDone') || '{}'); if (sv && typeof sv === 'object') S.done = sv; } catch (e) {}
  try { var sd = JSON.parse(localStorage.getItem('mvgSeasonDates') || '{}'); if (sd && typeof sd === 'object') S.dates = sd; } catch (e) {}
  var X = null; // poslední kontext

  // 2026-12-01 (Martin: „hnojiva podle mojí tabulky, když tam není složka N P K, bude tam nula, třeba 22-0-5 30 g na m²“):
  // hnojivo se všude píše složením N-P-K (+ vedlejší živiny) a dávkou, typ hnojiva je jen doplněk.
  function nf(d) { return String((d && d.npk) || '').replace(/\s*\(.*?\)/, '').trim(); }
  function fl(d) { return 'Hnojivo ' + nf(d); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n, d) { d = d == null ? 1 : d; return Number(n).toLocaleString('cs-CZ', { minimumFractionDigits: 0, maximumFractionDigits: d }); }
  function $(id) { return document.getElementById(id); }
  function dm(d) { return Math.floor(d.half / 2); }
  function kgOf(d) { return d.totalKg != null ? d.totalKg : d.doseG * X.area / 1000; }
  function nOf(d) { return Number(d.nGPerM2) || 0; }
  function doy(n) { var d = new Date(2025, 0, 1 + Math.round(n)); return d.getDate() + '. ' + (d.getMonth() + 1) + '.'; }

  function html(ctx) {
    return '<div class="pv" id="pvRoot">' +
      '<div class="pv-top" style="--hero-def:url(&quot;' + ((window.MVGreenPlanPage || {}).img || '') + '../hero-venkovska-zahrada.jpg&quot;)"><div class="pv-hero"><span class="eyebrow">Váš plán · zaplaceno</span><h2>Váš <em>trávníkový rok</em></h2><p class="lead" id="pvLead"></p><p class="pv-edit"><button type="button" id="pvEditQ">Změnit odpovědi</button></p></div><div class="pv-cal" id="pvCal"></div><div class="pv-pass" id="pvPass"></div></div>' +
      '<div class="pv-score" id="pvScore"></div>' +
      '<div class="pv-card pv-intro"><div class="pv-ih"><span class="eyebrow">Úvod do vašeho plánu</span><h3>Nemusíte číst všechno. Začněte čtyřmi kroky.</h3><p class="muted" id="pvIntroP"></p></div>' +
      '<ol class="pv-steps" id="pvSteps"></ol>' +
      '<div class="pv-rules" id="pvRules"><b>Vždy platí</b><span>Hnojte jen na suchou trávu.</span><span>Po hnojení vždy zalijte (déšť nebo hadice, bez vody hrozí spálení).</span><span>Nesekejte najednou víc než třetinu stébla.</span></div>' +
      '<nav class="pv-jump" aria-label="Obsah plánu"><a href="#pv-rok">Rok na pruhu</a><a href="#pv-n">Hnojení v číslech</a><a href="#pv-shop">Nákup</a><a href="#pv-w">Voda</a><a href="#pv-m">Sečení</a><a href="#pv-s">Moje sezóna</a><a href="#p-drn">Návody</a><a href="#p-problemy">Problémy</a></nav></div>' +
      '<div class="pv-now" id="pvNow" aria-live="polite"></div>' +
      '<div class="pv-card pv-stage" id="pv-wheel"><div class="pv-sg"><div class="pv-wheel"><svg id="pvWheel" viewBox="-260 -260 520 520" role="group" aria-label="Kruh celého roku: hnojení a zásahy do trávníku"></svg><div class="pv-hubw" id="pvHubW"></div></div><div class="pv-wdet" id="pvWDet" aria-live="polite"></div></div><div class="pv-wleg" id="pvWLeg"></div></div>' +
      '<div class="pv-card" id="pv-rok"><div><span class="eyebrow">Rok na jednom pruhu</span><h3>Co kdy dělat</h3><p class="muted pv-small">Klikněte na měsíc, ukáže se, co v něm vás čeká.</p></div>' +
      '<div class="pv-ribbon" id="pvRibbon"></div><div class="pv-clim" id="pvClim" aria-hidden="true"></div><div class="pv-legend" id="pvLegend"></div><div class="pv-detail" id="pvDetail"></div></div>' +
      '<div class="pv-card" id="pv-n"><div class="pv-hd"><div><span class="eyebrow">Hnojení v číslech</span><h3>Kolik dusíku dostane trávník</h3><p class="muted pv-small" id="pvNSub"></p></div><button class="pv-link" type="button" id="pvTblBtn" aria-pressed="false">Zobrazit tabulku</button></div>' +
      '<svg id="pvChart" role="img" aria-label="Sloupcový graf: dusík na jednu dávku po měsících"></svg><div class="pv-tablewrap" id="pvTable" hidden></div></div>' +
      '<div class="pv-card" id="pv-shop"><div><span class="eyebrow">Nákup</span><h3>Co koupit na celý rok</h3><p class="muted pv-small">Značku a obchod si vyberete sami, rozhoduje složení na obalu.</p></div><div id="pvShop" class="pv-shop"></div></div>' +
      '<div class="pv-card" id="pv-w"><div class="pv-hd"><div><span class="eyebrow">Voda</span><h3>Kolik zalévat</h3></div><div class="pv-segs" role="group" aria-label="Období"><button class="pv-tog" type="button" data-wk="spring" aria-pressed="false"><i></i>Jaro a podzim</button><button class="pv-tog" type="button" data-wk="summer" aria-pressed="false"><i></i>Léto</button><button class="pv-tog" type="button" data-wk="heat" aria-pressed="false"><i></i>Tropické vedro</button></div></div>' +
      '<div class="pv-water"><div><div class="pv-tank" id="pvTank"></div><p class="muted pv-small">Pruh ukazuje týdenní množství vody v litrech na m² (včetně deště). Šrafovaná oblast je rozpětí, které uvádějí zdroje.</p></div><div class="pv-facts" id="pvWFacts"></div></div></div>' +
      '<div class="pv-card" id="pv-m"><div><span class="eyebrow">Sečení</span><h3>Kdy sekat a kolik ukrojit</h3></div>' +
      '<div class="pv-mow"><div><label for="pvMowH" class="pv-lab">Výška, na kterou chcete trávník mít</label><div class="pv-range"><input id="pvMowH" type="range" min="1.5" max="8" step="0.1"><span class="pv-val" id="pvMowVal"></span></div><div class="pv-facts" id="pvMowFacts" style="margin-top:12px"></div></div><svg id="pvBlades" viewBox="0 0 320 260" role="img" aria-label="Schéma stébla a výšky sečení"></svg></div></div>' +
      '<div class="pv-card" id="pv-s"><div><span class="eyebrow">Moje sezóna</span><h3>Odškrtávejte, co už je hotové</h3></div><div class="pv-season"><div class="pv-ring" id="pvRing"></div><div><div class="pv-tasks" id="pvTasks"></div><p class="pv-win" id="pvWin"></p></div></div></div>' +
      '<div class="pv-tip" id="pvTip" role="status"></div></div>';
  }

  function drawTop() {
    var p = X.prof, r = X.r, rows = X.rows;
    var kg = rows.reduce(function (t, d) { return t + kgOf(d); }, 0);
    var nYear = rows.reduce(function (t, d) { return t + nOf(d); }, 0);
    $('pvLead').textContent = 'Plán sestavený z vašich odpovědí: ' + String(r.tierLabel).toLowerCase() + ' na ' + fmt(X.area, 0) + ' m²' + (p.place ? ' v obci ' + p.place : '') + '. Všechna čísla níže platí pro vaši zahradu.';
    var val = function (x) { return x ? esc(x) : '<span class="muted">neuvedeno</span>'; };
    // 2026-12-01: nevyplněné odpovědi se v pasu neukazují (působily jako prázdná místa)
    var cell = function (lab, x) { return x ? '<div><dt>' + lab + '</dt><dd>' + esc(x) + '</dd></div>' : ''; };
    $('pvPass').innerHTML = '<div class="pv-band"></div><span class="pv-stamp">PLÁN NA MÍRU</span><div class="pv-pb">' +
      '<div><span class="eyebrow">Pas vašeho trávníku</span><div class="pv-place">' + (p.place ? esc(p.place) : 'Váš trávník') + '</div><div class="pv-sub">' + (p.alt ? fmt(p.alt, 0) + ' m n. m.' : '') + (p.alt && X.climate ? ' · ' : '') + (X.climate ? 'podnebí z průměru ' + esc(X.climate.years || 5) + ' let' : '') + '</div></div>' +
      '<dl class="pv-grid"><div><dt>Plocha</dt><dd class="pv-area">' + fmt(X.area, 0) + ' m²</dd></div><div><dt>Péče</dt><dd>' + esc(r.tierLabel) + '</dd></div>' +
      '' + cell('Půda', p.soil) + '' + cell('Slunce', p.sun) + '' +
      '' + cell('Zálivka', p.irr) + '' + cell('Sečení', p.mow) + '' +
      '' + cell('Travní směs', p.grass) + '<div><dt>Co trávník trápí</dt><dd>' + (p.probs.length ? '<span class="pv-chips">' + p.probs.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</span>' : 'nic zvláštního') + '</dd></div></dl></div>';
    $('pvScore').innerHTML = '<div><b>' + rows.length + '×</b><span>hnojení za rok</span></div><div><b>' + fmt(kg, 1) + ' kg</b><span>hnojiva na vašich ' + fmt(X.area, 0) + ' m²</span></div><div><b>' + fmt(nYear, 0) + ' g</b><span>dusíku na m² za rok</span></div>';
    var m = new Date().getMonth(), nx = rows.filter(function (d) { return dm(d) >= m; })[0] || rows[0];
    var types = {}; rows.forEach(function (d) { types[d.key || 'C'] = 1; });
    var m3s = fmt(20 * X.area / 1000, 1) + '–' + fmt(25 * X.area / 1000, 1);
    $('pvIntroP').textContent = 'Tento plán je sestavený jen pro vaši zahradu' + (p.place ? ' v obci ' + p.place : '') + ' (' + fmt(X.area, 0) + ' m², ' + String(r.tierLabel).toLowerCase() + '). Odpovědi, ze kterých vychází, vidíte v pasu trávníku. Nemusíte nic počítat, všechna čísla jsou přepočítaná na vaši plochu.';
    var it = [
      ['Zjistěte, co je na řadě', 'Karta Tento týden vám řekne, co dělat právě teď. Nejbližší hnojení: <b>' + MONF[dm(nx)] + '</b>, ' + esc(KLOOK[nx.key || 'C']) + ', ' + fmt(nx.doseG, 0) + ' g/m².'],
      ['Nakupte hnojivo', 'Na celý rok asi <b>' + fmt(kg, 1) + ' kg</b> ' + (Object.keys(types).length === 1 ? 'v 1 typu' : 've ' + Object.keys(types).length + ' typech') + '. Značku si vyberete sami, rozhoduje složení na obalu.'],
      ['Nastavte zálivku', 'Na jaře a na podzim <b>10–15 l/m² týdně</b> v 1–2 zálivkách, v létě <b>20–25 l/m²</b> ve 2–3 zálivkách, vždy brzy ráno. V létě je to na vašich ' + fmt(X.area, 0) + ' m² asi ' + m3s + ' m³ vody týdně. Hlavní je trávník pozorovat: sytě zelený = dost.'],
      ['Odškrtávejte', 'Dole je seznam úkolů pro vaši sezónu. Hotové odškrtnete a kroužek ukáže, kolik už máte za sebou.']];
    $('pvSteps').innerHTML = it.map(function (x) { return '<li><b>' + x[0] + '</b><span>' + x[1] + '</span></li>'; }).join('');
  }

  function drawNow() {
    var now = new Date(), m = now.getMonth(), items = [];
    X.rows.filter(function (d) { return dm(d) === m; }).forEach(function (d) {
      items.push('<b>Hnojení:</b> ' + esc(fl(d)) + ', ' + fmt(d.doseG, 0) + ' g/m² (' + fmt(kgOf(d), 1) + ' kg na vaši plochu). Jen na suchou trávu, potom zalít.');
    });
    ((X.r.months[m] && X.r.months[m].items) || []).filter(function (i) { return i.type !== 'fert'; }).slice(0, 3).forEach(function (i) {
      items.push('<b>' + esc(i.title) + '</b>' + (i.detail ? ': ' + esc(i.detail) : ''));
    });
    if (!items.length) items.push('Klidový měsíc. Trávník nesekat, nehnojit a nechodit po zmrzlém.');
    $('pvNow').innerHTML = '<div class="pv-date"><small>' + MON[m] + '</small><b>' + now.getDate() + '</b></div><div><span class="eyebrow">Tento týden</span><h3>Co s trávníkem právě teď</h3><ul>' + items.map(function (t) { return '<li><span>' + t + '</span></li>'; }).join('') + '</ul></div>';
  }

  function drawRibbon() {
    var rows = X.rows, h = '';
    for (var m = 0; m < 12; m++) {
      var ds = rows.filter(function (d) { return dm(d) === m; });
      var pegs = ds.map(function (d) { var k = d.key || 'C'; return '<span class="pv-peg ' + k + '" title="' + esc(fl(d)) + '"><span>' + k + '</span></span>'; }).join('');
      var cares = ((X.r.months[m] && X.r.months[m].items) || []).filter(function (i) { return i.type === 'care'; }).map(function (i) { return i.title.replace(/ \(.*\)/, ''); }).slice(0, 2).join(' · ');
      h += '<button class="pv-mon" type="button" data-m="' + m + '" aria-pressed="' + (m === S.month) + '" aria-label="' + MONF[m] + ': ' + ds.length + ' hnojení"><span class="pv-mn">' + MON[m] + '</span><span class="pv-pegs">' + pegs + '</span><span class="pv-cares">' + esc(cares) + '</span></button>';
    }
    var t = new Date(), pos = ((t.getMonth() + (t.getDate() - 1) / 31) / 12) * 100;
    var rb = $('pvRibbon'); rb.innerHTML = h + '<span class="pv-today" style="left:' + pos + '%"></span>';
    Array.prototype.forEach.call(rb.querySelectorAll('.pv-mon'), function (b) { b.onclick = function () { S.month = +b.getAttribute('data-m'); drawRibbon(); drawDetail(); }; });
    var c = X.climate, cl = $('pvClim');
    if (c && c.soil10 && c.soilBelow10) {
      var pct = function (n) { return n / 365 * 100; };
      cl.style.display = '';
      cl.innerHTML = '<div class="pv-track"></div><div class="pv-grow" style="left:' + pct(c.soil10) + '%;width:' + pct(c.soilBelow10 - c.soil10) + '%"></div><div class="pv-tick" style="left:' + pct(c.soil10) + '%"></div><div class="pv-tick" style="left:' + pct(c.soilBelow10) + '%"></div>' +
        '<span class="pv-cl" style="left:' + pct(c.soil10) + '%">půda 10 °C ≈ ' + doy(c.soil10) + '</span><span class="pv-cl" style="left:' + pct(c.soilBelow10) + '%">pod 10 °C ≈ ' + doy(c.soilBelow10) + '</span>';
      $('pvLegend').innerHTML = legend() + '<span class="muted">Zelený proužek pod pruhem: půda alespoň 10 °C (průměr 5 let, ERA5)</span>';
    } else { cl.style.display = 'none'; $('pvLegend').innerHTML = legend(); }
  }
  function legend() {
    var seen = {}; X.rows.forEach(function (d) { seen[d.key || 'C'] = 1; });
    return ['K', 'N', 'C', 'D'].filter(function (k) { return seen[k]; }).map(function (k) { return '<span><i class="pv-lg ' + k + '"></i>' + k + ' ' + esc(KLOOK[k]) + '</span>'; }).join('');
  }

  function drawDetail() {
    var m = S.month, ds = X.rows.filter(function (d) { return dm(d) === m; });
    var h = '<div class="pv-dh"><h4>' + MONF[m].charAt(0).toUpperCase() + MONF[m].slice(1) + '</h4><span class="muted pv-small">' + (ds.length ? ds.length + ' hnojení' : 'bez hnojení') + ' · klikněte na jiný měsíc v pruhu</span></div>';
    ds.forEach(function (d) {
      var k = d.key || 'C';
      h += '<div class="pv-item"><div class="pv-badge ' + k + '"><span>' + k + '</span></div><div class="pv-body"><b>' + (d.half % 2 ? 'Konec' : 'Začátek') + ' měsíce: ' + esc(fl(d)) + '</b>' +
        '<span>' + fmt(d.doseG, 0) + ' g/m² · ' + fmt(kgOf(d), 1) + ' kg na vašich ' + fmt(X.area, 0) + ' m² · ' + fmt(nOf(d), 1) + ' g dusíku na m²</span>' +
        '<span class="pv-note">' + esc(d.look) + '</span>' + (d.note ? '<span class="pv-note w">' + esc(d.note) + '</span>' : '') + (d.warn ? '<span class="pv-note w">⚠ ' + esc(d.warn) + '</span>' : '') + (d.condition ? '<span class="pv-note w">' + esc(d.condition) + '</span>' : '') + '</div></div>';
    });
    ((X.r.months[m] && X.r.months[m].items) || []).filter(function (i) { return i.type !== 'fert'; }).forEach(function (i) {
      h += '<div class="pv-item"><div class="pv-badge ' + i.type + '"><span>' + (i.type === 'care' ? '⚒' : 'i') + '</span></div><div class="pv-body"><b>' + esc(i.title) + '</b>' + (i.detail ? '<span>' + esc(i.detail) + '</span>' : '') + (i.proc ? '<a class="pv-howto" href="#n-' + esc(i.proc) + '">Jak na to krok za krokem →</a>' : '') + '</div></div>';
    });
    if (!ds.length && !((X.r.months[m] && X.r.months[m].items) || []).filter(function (i) { return i.type !== 'fert'; }).length) h += '<p class="muted">V tomto měsíci trávník odpočívá.</p>';
    $('pvDetail').innerHTML = h;
  }

  function drawChart() {
    var rows = X.rows, host = $('pvChart');
    var W = Math.max(300, (host.parentElement.clientWidth || 620) - 36), H = 300, L = 34, Rr = 10, T = 26, B = 34;
    var mx = 6; rows.forEach(function (d) { if (nOf(d) > mx) mx = Math.ceil(nOf(d)); });
    var step = (W - L - Rr) / 12, bw = Math.min(30, step * 0.72), narrow = W < 520;
    host.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    var y = function (v) { return T + (H - T - B) * (1 - v / mx); }, s = '';
    for (var t = 0; t <= mx; t += 2) s += '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + y(t) + '" y2="' + y(t) + '" class="pv-grid-l"/><text x="' + (L - 8) + '" y="' + (y(t) + 4) + '" text-anchor="end">' + t + '</text>';
    s += '<text x="' + L + '" y="12">' + (narrow ? 'g N na m²' : 'g dusíku na m² a dávku') + '</text>';
    for (var m = 0; m < 12; m++) {
      var cx = L + step * m + step / 2;
      s += '<text x="' + cx + '" y="' + (H - 12) + '" text-anchor="middle">' + (narrow ? MON[m].charAt(0) : MON[m]) + '</text>';
      rows.filter(function (d) { return dm(d) === m; }).forEach(function (d) {
        var k = d.key || 'C', top = y(nOf(d)), bh = y(0) - top, x = cx - bw / 2;
        s += '<g class="pv-bar" data-m="' + m + '" tabindex="0" role="img" aria-label="' + MONF[m] + ', ' + esc(fl(d)) + ', ' + fmt(nOf(d), 1) + ' g dusíku na m²">' +
          '<rect x="' + x + '" y="' + top + '" width="' + bw + '" height="' + bh + '" rx="4" fill="var(--' + k + ')"/><rect x="' + x + '" y="' + (y(0) - 4) + '" width="' + bw + '" height="4" fill="var(--' + k + ')"/>' +
          '<rect x="' + (x - 6) + '" y="' + T + '" width="' + (bw + 12) + '" height="' + (H - T - B) + '" fill="transparent"/>' +
          '<text class="pv-vlab" x="' + cx + '" y="' + (top - 6) + '" text-anchor="middle">' + fmt(nOf(d), 1) + '</text><text class="pv-klab" x="' + cx + '" y="' + (y(0) - 9) + '" text-anchor="middle">' + k + '</text></g>';
      });
    }
    s += '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + y(4.9) + '" y2="' + y(4.9) + '" class="pv-cap"/><text x="' + (L + 6) + '" y="' + (y(4.9) - 6) + '" class="pv-captx">' + (narrow ? 'strop 4,9' : 'strop 4,9 g N na jednu dávku (univerzity)') + '</text>';
    host.innerHTML = s;
    var nYear = rows.reduce(function (t2, d) { return t2 + nOf(d); }, 0);
    $('pvNSub').textContent = X.r.tierLabel + ': ' + rows.length + ' dávek, dohromady ' + fmt(nYear, 0) + ' g dusíku na m² za rok. Najeďte na sloupec.';
    var tip = $('pvTip');
    Array.prototype.forEach.call(host.querySelectorAll('.pv-bar'), function (g) {
      var m2 = +g.getAttribute('data-m'), d = rows.filter(function (x) { return dm(x) === m2; })[0], k = d.key || 'C';
      var show = function () { var rc = g.getBoundingClientRect(); tip.style.display = 'block'; tip.innerHTML = '<b>' + MONF[m2] + '</b><br>' + esc(fl(d)) + '<br>' + fmt(d.doseG, 0) + ' g/m² · ' + fmt(kgOf(d), 1) + ' kg<br>' + fmt(nOf(d), 1) + ' g dusíku na m²';
        tip.style.left = Math.min(innerWidth - 250, Math.max(8, rc.left + rc.width / 2 - 100)) + 'px'; tip.style.top = Math.max(8, rc.top - tip.offsetHeight - 8) + 'px'; };
      g.onmouseenter = show; g.onfocus = show; g.onmouseleave = g.onblur = function () { tip.style.display = 'none'; };
      g.onclick = function () { S.month = m2; drawRibbon(); drawDetail(); };
    });
    var tb = '<table><thead><tr><th>Měsíc</th><th>Hnojivo</th><th class="r">g/m²</th><th class="r">kg</th><th class="r">g N/m²</th></tr></thead><tbody>';
    rows.forEach(function (d) { tb += '<tr><td>' + MONF[dm(d)] + '</td><td>' + esc(nf(d)) + '</td><td class="r">' + fmt(d.doseG, 0) + '</td><td class="r">' + fmt(kgOf(d), 1) + '</td><td class="r">' + fmt(nOf(d), 1) + '</td></tr>'; });
    $('pvTable').innerHTML = tb + '</tbody></table>';
  }

  function drawShop() {
    var by = {}, order = [];
    X.rows.forEach(function (d) { var k = d.key || 'C'; if (!by[k]) { by[k] = { kg: 0, n: 0, look: d.look, npk: nf(d), dose: {} }; order.push(k); } by[k].kg += kgOf(d); by[k].n++; by[k].dose[fmt(d.doseG, 0)] = 1; });
    var mx = Math.max.apply(null, order.map(function (k) { return by[k].kg; }).concat([1]));
    var h = order.map(function (k) {
      return '<div><div class="pv-bagrow"><span><b>Hnojivo ' + esc(by[k].npk) + '</b><br><span class="muted pv-small">' + esc(KLOOK[k]) + ' · ' + by[k].n + '× za rok · ' + Object.keys(by[k].dose).join(' / ') + ' g/m²</span></span><div class="pv-bagbar"><i style="width:' + (by[k].kg / mx * 100) + '%;background:var(--' + k + ')"></i></div><b class="pv-bagkg">' + fmt(by[k].kg, 1) + ' kg</b></div>' +
        '<details class="pv-what"><summary>Co hledat na obalu</summary><p>' + esc(by[k].look) + '</p></details></div>';
    }).join('');
    var B = window.MVGreenBrain, PR = B.PROC;
    ['pisek', 'dosev'].forEach(function (k) {
      if (X.r.care.program.some(function (p) { return p.proc === k; })) { var am = X.r.amount(k); if (am) h += '<div class="pv-bagrow pv-extra"><span><b>' + esc(PR[k].title) + '</b><br><span class="muted pv-small">' + esc(am) + '</span></span></div>'; }
    });
    h += '<p><button type="button" class="btn" id="icsBtn">Přidat připomínky do kalendáře v mobilu</button></p><p class="muted pv-small">Stáhne se soubor kalendáře s připomínkami hnojení i údržby trávníku. Telefon upozorní den předem v 8:00. Nic se nikam neodesílá.</p><p><button type="button" class="btn ghost" id="prtBtn">Vytisknout nebo uložit jako PDF</button></p>';
    $('pvShop').innerHTML = h;
  }

  function drawWater() {
    // Martin 2026-12-01 (vlastní praxe): jaro a podzim 10–15 l/m² týdně v 1–2 zálivkách, léto 20–25 l ve 2–3, tropy i víc; vždy sledovat trávník.
    var W = { spring: { lo: 10, hi: 15, n: '1–2×', note: 'týdně, déšť se počítá' }, summer: { lo: 20, hi: 25, n: '2–3×', note: 'týdně, déšť se počítá' }, heat: { lo: 30, hi: 30, n: '2–3×', note: 'týdně, v extrému obden, menšími dávkami po 10–15 l/m²' } }[S.wk] || { lo: 10, hi: 15, n: '1–2×', note: 'týdně' };
    var max = 45, pc = function (x) { return x / max * 100; }, lab = W.lo === W.hi ? W.lo + ' l/m²' : W.lo + '–' + W.hi + ' l/m²';
    $('pvTank').innerHTML = '<div class="pv-scale">' + (W.lo !== W.hi ? '<div class="pv-band2" style="left:' + pc(W.lo) + '%;width:' + pc(W.hi - W.lo) + '%"></div>' : '') + '<div class="pv-fill" data-l="' + lab + '" style="width:' + pc(W.hi) + '%"></div></div>' +
      [0, 10, 20, 30, 40].map(function (t) { return '<span class="pv-t" style="left:' + pc(t) + '%">' + t + '</span>'; }).join('');
    var irr = X.prof.irrKey, tot = W.lo === W.hi ? fmt(W.lo * X.area / 1000, 1) : fmt(W.lo * X.area / 1000, 1) + '–' + fmt(W.hi * X.area / 1000, 1);
    $('pvWFacts').innerHTML = '<div class="pv-fact"><b>' + tot + ' m³</b><span>vody týdně na ' + fmt(X.area, 0) + ' m²</span></div>' +
      '<div class="pv-fact"><b>' + W.n + '</b><span>' + W.note + '</span></div>' +
      '<div class="pv-fact"><b>5–7 h</b><span>brzy ráno. Večer podporuje plísně.</span></div>' +
      '<div class="pv-fact"><b>10–15 cm</b><span>vlhká půda po zálivce = dost (vykopněte kousek trávníku)</span></div>' +
      '<p class="pv-note">Jsou to doporučení. Trávník pozorujte: sytě zelený je v pořádku, když žloutne, přidejte vodu, a když se objevují plísně nebo je pořád mokro, ubírejte. Každý trávník a půda jsou jiné.</p>' +
      (irr === 'none' ? '<p class="pv-note w">Uvedli jste, že nezaléváte. Bez vody v suchu trávník žloutne a hnojení v létě vynechejte (viz dávky v kalendáři).</p>' : '');
  }

  function drawMow() {
    var h = S.mow, trig = h * 1.5, cut = h * 0.5, k = Math.min(22, 196 / trig); // 2026-12-01: u výšky nad 6 cm se popisek „sekejte při“ ztrácel nad okrajem, měřítko se teď přizpůsobí $('pvMowVal').textContent = fmt(h, 1) + ' cm';
    var base = 230, top = base - trig * k, hy = base - h * k, b = '';
    for (var i = 0; i < 9; i++) { var x = 40 + i * 30, jig = (i % 3) * 4; b += '<path d="M' + x + ' ' + base + ' Q ' + (x + 6) + ' ' + (top + 10 + jig) + ' ' + (x + 2) + ' ' + (top + jig) + '" class="pv-blade"/>'; }
    $('pvBlades').innerHTML = '<rect x="0" y="' + base + '" width="320" height="30" class="pv-soil" rx="6"/>' + b +
      '<rect x="20" y="' + top + '" width="280" height="' + (hy - top) + '" class="pv-cutzone"/>' +
      '<line x1="20" x2="300" y1="' + top + '" y2="' + top + '" class="pv-trig"/><text x="24" y="' + (top - 6) + '" class="pv-t1">sekejte při ' + fmt(trig, 1) + ' cm</text>' +
      '<line x1="20" x2="300" y1="' + hy + '" y2="' + hy + '" class="pv-goal"/><text x="24" y="' + (hy + 16) + '" class="pv-t2">cílová výška ' + fmt(h, 1) + ' cm</text>' +
      '<text x="300" y="' + ((top + hy) / 2 + 4) + '" text-anchor="end" class="pv-t3">ukrojíte ' + fmt(cut, 1) + ' cm</text>';
    $('pvMowFacts').innerHTML = '<div class="pv-fact"><b>' + fmt(trig, 1) + ' cm</b><span>tak vysoká má být tráva, než sekáte</span></div><div class="pv-fact"><b>≤ ⅓</b><span>stébla najednou. Víc trávník stresuje.</span></div>' +
      '<div class="pv-fact"><b>+1–2 cm</b><span>v horku nechte trávu vyšší (u vás ' + fmt(h + 1, 0) + '–' + fmt(h + 2, 0) + ' cm)</span></div>';
  }


  // 2026-12-01: kruh celého roku (Martin: „originální vizuál, ke kterému si každý zákazník sedne na zadek“). Vše se počítá z plánu zákazníka:
  // dávky hnojení (X.rows), zásahy do trávníku (X.r.months) a sezóna růstu z podnebí obce (půda 10 °C). Nic se nikam neposílá.
  var CAREG = { vycesani: 'V', vertikutace: 'T', dute: 'A', pisek: 'P', dosev: 'D', scalping: 'S' };
  function drawWheel() {
    var svg = $('pvWheel'); if (!svg || !X) return;
    var NS = 'http://www.w3.org/2000/svg', c = X.climate || {}, rows = X.rows || [], months = X.r.months || [], PR = window.MVGreenBrain.PROC;
    function el(t, a) { var e = document.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); return e; }
    function pt(r, d) { var a = (d - 90) * Math.PI / 180; return [r * Math.cos(a), r * Math.sin(a)]; }
    function arc(r0, r1, d0, d1, cls) { var p0 = pt(r1, d0), p1 = pt(r1, d1), p2 = pt(r0, d1), p3 = pt(r0, d0), L = (d1 - d0) > 180 ? 1 : 0; return el('path', { d: 'M' + p0.join(' ') + ' A' + r1 + ' ' + r1 + ' 0 ' + L + ' 1 ' + p1.join(' ') + ' L' + p2.join(' ') + ' A' + r0 + ' ' + r0 + ' 0 ' + L + ' 0 ' + p3.join(' ') + 'Z', 'class': cls }); }
    var dA = function (doy) { return doy / 365 * 360; };
    svg.innerHTML = '';
    svg.appendChild(el('circle', { r: 252, 'class': 'pw-bg' }));
    var grow = c.soil10 && c.soilBelow10;
    for (var m = 0; m < 12; m++) {
      var d0 = m * 30, mid = d0 + 15, on = grow ? (m * 30.4 + 15 >= c.soil10 && m * 30.4 + 15 <= c.soilBelow10) : (m >= 3 && m <= 9);
      svg.appendChild(arc(200, 236, d0 + 0.8, d0 + 29.2, 'pw-m' + (on ? ' on' : '')));
      var tp = pt(218, mid), t = el('text', { x: tp[0], y: tp[1] + 4, 'text-anchor': 'middle', 'class': 'pw-mt' + (on ? ' on' : '') }); t.textContent = MON[m].toLowerCase(); svg.appendChild(t);
    }
    if (grow) svg.appendChild(arc(172, 192, dA(c.soil10), dA(c.soilBelow10), 'pw-grow'));
    var hasProp = {}; months.forEach(function (mo) { (mo.items || []).forEach(function (i) { if (i.type === 'care' && i.proc === 'propich') hasProp[mo.m] = 1; }); });
    Object.keys(hasProp).forEach(function (m) { svg.appendChild(arc(93, 97, m * 30 + 1, m * 30 + 29, 'pw-prop')); });
    svg.appendChild(el('circle', { r: 90, 'class': 'pw-core' }));
    var td = new Date(), tdoy = Math.floor((td - new Date(td.getFullYear(), 0, 0)) / 86400000), ta = dA(tdoy);
    var l0 = pt(98, ta), l1 = pt(246, ta); svg.appendChild(el('line', { x1: l0[0], y1: l0[1], x2: l1[0], y2: l1[1], 'class': 'pw-today' }));
    var items = [];
    rows.forEach(function (d, i) { items.push({ kind: 'fert', i: i, ang: d.half * 15 + 7.5, d: d }); });
    var byM = {};
    months.forEach(function (mo) { (mo.items || []).forEach(function (it) { if (it.type === 'care' && CAREG[it.proc]) { (byM[mo.m] = byM[mo.m] || []).push(it.proc); } }); });
    Object.keys(byM).forEach(function (m) { var arr = byM[m], n = arr.length; arr.forEach(function (pr, k) { items.push({ kind: 'care', proc: pr, ang: m * 30 + 15 + (k - (n - 1) / 2) * 9, rr: 112 + (k % 2) * 18 }); }); });
    function openTo(id) { if (S.openTo) S.openTo(id); else { var e = document.getElementById(id); if (e && e.tagName === 'DETAILS') e.open = true; if (e) e.scrollIntoView(); } }
    function select(it, g) {
      Array.prototype.forEach.call(svg.querySelectorAll('.pw-pt'), function (x) { x.classList.remove('sel'); }); g.classList.add('sel');
      var h;
      if (it.kind === 'fert') {
        var d = it.d, k = d.key || 'C';
        h = '<span class="eyebrow">' + (it.i + 1) + '. dávka · ' + esc(d.when || '') + '</span><h4>' + esc(fl(d)) + '</h4><div class="pw-big"><b>' + fmt(d.doseG, 0) + ' g/m²</b>' + (d.totalKg ? '<span>= ' + fmt(d.totalKg, 1) + ' kg na vaši plochu</span>' : '') + '</div><p class="muted">' + esc(d.condition || 'Jen na suchou trávu, bez mrazu a sněhu.') + '</p>';
      } else {
        var pr = PR[it.proc], cp = (X.r.care.program.filter(function (q) { return q.proc === it.proc; })[0]) || {};
        h = '<span class="eyebrow">Zásah do trávníku</span><h4>' + esc(pr.title) + '</h4><div class="pw-big"><b>' + esc(cp.freq || '') + '</b><span>' + esc(cp.when || '') + '</span></div><p class="muted">' + esc(pr.why) + '</p><a class="pv-link" href="#n-' + it.proc + '" data-open="n-' + it.proc + '">Postup krok za krokem →</a>';
      }
      $('pvWDet').innerHTML = h;
      var a = $('pvWDet').querySelector('[data-open]'); if (a) a.onclick = function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); openTo(a.getAttribute('data-open')); };
    }
    items.forEach(function (it) {
      var r = it.kind === 'fert' ? 157 : it.rr, p = pt(r, it.ang), g = el('g', { 'class': 'pw-pt ' + (it.kind === 'fert' ? (it.d.key || 'C') : 'care'), tabindex: 0, role: 'button', 'aria-label': it.kind === 'fert' ? (it.i + 1) + '. dávka hnojení' : PR[it.proc].title });
      g.appendChild(el('circle', { cx: p[0], cy: p[1], r: it.kind === 'fert' ? 24 : 17, 'class': 'pw-hit' }));
      g.appendChild(el('circle', { cx: p[0], cy: p[1], r: it.kind === 'fert' ? 16 : 12.5 }));
      var t = el('text', { x: p[0], y: p[1] + 4, 'text-anchor': 'middle' }); t.textContent = it.kind === 'fert' ? it.i + 1 : CAREG[it.proc]; g.appendChild(t);
      g.onclick = function () { select(it, g); }; g.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(it, g); } };
      svg.appendChild(g);
    });
    var nowIn = grow ? (tdoy >= c.soil10 && tdoy <= c.soilBelow10) : (td.getMonth() >= 3 && td.getMonth() <= 9), nxt = null;
    var ferts = items.filter(function (x) { return x.kind === 'fert'; });
    ferts.forEach(function (x) { if (!nxt && x.ang >= ta) nxt = x; });
    if (!nxt) nxt = ferts[0];
    $('pvHubW').innerHTML = '<div><small>dnes</small><b>' + td.getDate() + '. ' + (td.getMonth() + 1) + '.</b><span>' + (nowIn ? 'sezóna běží: půda nad 10 °C' : 'zimní klid') + '</span>' + (nxt ? '<em>další hnojení: ' + esc(nxt.d.when || '') + '</em>' : '') + '</div>';
    var legend = '<span><i class="pw-lg K"></i>' + KLOOK.K + '</span><span><i class="pw-lg N"></i>' + KLOOK.N + '</span><span><i class="pw-lg C"></i>' + KLOOK.C + '</span><span><i class="pw-lg D"></i>' + KLOOK.D + '</span>';
    var used = {}; items.forEach(function (x) { if (x.kind === 'care') used[x.proc] = 1; });
    Object.keys(used).forEach(function (k) { legend += '<span><b class="pw-gl">' + CAREG[k] + '</b>' + esc(PR[k].title) + '</span>'; });
    if (Object.keys(hasProp).length) legend += '<span><i class="pw-lg prop"></i>propichování</span>';
    if (grow) legend += '<span><i class="pw-lg grow"></i>půda nad 10 °C: smí se do trávníku</span>';
    $('pvWLeg').innerHTML = legend;
    $('pvWDet').innerHTML = '<span class="eyebrow">Váš rok na kruhu</span><h4>Klikněte na kterýkoli bod</h4><p class="muted">Čísla jsou hnojení, písmena zásahy do trávníku. Zelený oblouk je doba, kdy u vás půda drží nad 10 °C. Bílá čára je dnešek.</p>';
  }

  function taskList() {
    var t = [], tier = X.r.tier || 'x';
    X.rows.forEach(function (d) { var k = d.key || 'C'; t.push({ fert: true, id: 'd-' + tier + '-' + d.half + '-' + k, title: MONF[dm(d)].charAt(0).toUpperCase() + MONF[dm(d)].slice(1) + ': hnojení', sub: fl(d) + ', ' + fmt(d.doseG, 0) + ' g/m²' }); });
    var PR = window.MVGreenBrain.PROC;
    X.r.care.program.forEach(function (c) { t.push({ id: 'c-' + tier + '-' + c.proc, title: PR[c.proc].title, sub: c.freq + ', ' + c.when }); });
    return t;
  }
  function drawSeason() {
    var t = taskList(), n = t.filter(function (x) { return S.done[x.id]; }).length, pct = t.length ? n / t.length : 0, C = 2 * Math.PI * 58;
    $('pvRing').innerHTML = '<svg viewBox="0 0 140 140"><circle cx="70" cy="70" r="58" class="pv-rb"/><circle cx="70" cy="70" r="58" class="pv-rf" stroke-dasharray="' + C + '" stroke-dashoffset="' + C * (1 - pct) + '"/></svg><div class="pv-rc"><b>' + n + '/' + t.length + '</b><span>hotovo</span></div>';
    // 2026-12-01 (Martin 25. 11.: „další dávka vždy za 4 týdny od skutečné aplikace“): zákazník u hotové dávky zapíše datum
    // a plán spočítá nejdřívější termín další dávky. Data zůstávají jen v prohlížeči.
    var DAY = 86400000, dfmt = function (ms) { var d = new Date(ms); return d.getDate() + '. ' + (d.getMonth() + 1) + '.'; }, lastMs = 0, nextNote = {};
    t.forEach(function (x) {
      if (!x.fert) return;
      if (lastMs) nextNote[x.id] = lastMs + 28 * DAY;
      var iso = S.dates[x.id]; if (S.done[x.id] && iso) { var ms = Date.parse(iso + 'T12:00:00'); if (ms) lastMs = ms; }
    });
    $('pvTasks').innerHTML = t.map(function (x) {
      var row = '<button type="button" class="pv-task" data-id="' + esc(x.id) + '" aria-pressed="' + !!S.done[x.id] + '"><span class="pv-box">✓</span><span class="pv-tt"><span>' + esc(x.title) + '</span><small>' + esc(x.sub) + '</small></span></button>';
      if (x.fert && S.done[x.id]) {
        var iso = S.dates[x.id] || '', ms = iso ? Date.parse(iso + 'T12:00:00') : 0;
        row += '<div class="pv-dt"><label>Kdy jste hnojili <input type="date" data-did="' + esc(x.id) + '" value="' + esc(iso) + '"></label>' + (ms ? '<small>Další dávka nejdřív ' + dfmt(ms + 28 * DAY) + ' (4 týdny po skutečné aplikaci)</small>' : '<small>Zadejte datum a spočítám, kdy hnojit příště.</small>') + '</div>';
      } else if (x.fert && nextNote[x.id]) {
        row += '<div class="pv-dt"><small>Podle vaší poslední aplikace nejdřív ' + dfmt(nextNote[x.id]) + ' Dřív nehnojte.</small></div>';
      }
      return '<div class="pv-trow">' + row + '</div>';
    }).join('');
    Array.prototype.forEach.call($('pvTasks').querySelectorAll('.pv-task'), function (b) {
      b.onclick = function () { var id = b.getAttribute('data-id'); S.done[id] = !S.done[id]; try { localStorage.setItem('mvgSeasonDone', JSON.stringify(S.done)); } catch (e) {} drawSeason(); };
    });
    Array.prototype.forEach.call($('pvTasks').querySelectorAll('input[data-did]'), function (i) {
      i.onchange = function () { S.dates[i.getAttribute('data-did')] = i.value; try { localStorage.setItem('mvgSeasonDates', JSON.stringify(S.dates)); } catch (e) {} drawSeason(); };
    });
    $('pvWin').textContent = t.length && n === t.length ? 'Sezóna je splněná. Trávník poděkuje na jaře.' : (n ? 'Dobrá práce, pokračujte.' : '');
  }


  // 2026-12-01 (Martin: „celý plán sjednoť, použij kolo, aby si zákazník vybral, jakou kartu chce ukázat“, „udělej to kolo propracovaný“):
  // kolo je nabídka. Osm výsečí (Rok, Hnojení, Trávník, Sečení, Zálivka, Sezóna, Choroby, Podnebí); vybraná výseč vysune příslušnou část plánu,
  // ostatní jsou skryté. Existující karty se jen přesouvají do panelů (ID zůstávají, kreslení se tím nemění).
  var MN_IC = {
    cal: '<rect x="7" y="9" width="26" height="24" rx="3"/><path d="M7 16h26M14 6v6M26 6v6"/>',
    bag: '<path d="M10 14h20l2 20H8zM15 14c0-6 2-8 5-8s5 2 5 8M14 24h12"/>',
    drn: '<path d="M6 20h28M10 20v9M16 20v9M22 20v9M28 20v9M8 13l4 4M20 11l4 4M30 13l4 4"/>',
    mower: '<path d="M6 33h28M10 33c0-8 2-14 4-18M18 33c0-10 2-18 2-22M26 33c0-8 0-12 4-16M4 22h32"/>',
    drop: '<path d="M20 6C20 6 10 18 10 25a10 10 0 0020 0C30 18 20 6 20 6z"/><path d="M15 26a5 5 0 004 4"/>',
    check: '<circle cx="20" cy="20" r="13"/><path d="M13 20l5 5 9-10"/>',
    leaf: '<path d="M8 32C8 18 16 8 32 8c0 16-8 24-22 24zM8 32l14-14"/>',
    cloud: '<path d="M12 29a7 7 0 01-1-14 9 9 0 0117 3 6 6 0 01-1 11z"/>'
  };
  var MN_TOPICS = [
    { k: 'rok', l: 'Rok', i: 'cal', ids: ['pvRules', 'pvNow', 'pv-rok', 'pvTip'], b: '#1d4a33', a: '#3f9a5e' },
    { k: 'hnoj', l: 'Hnojení', i: 'bag', ids: ['pv-n', 'pv-shop'], b: '#4a3a1c', a: '#d9a441' },
    { k: 'drn', l: 'Trávník', i: 'drn', ids: ['p-drn'], b: '#1b4547', a: '#3fa6a8' },
    { k: 'sec', l: 'Sečení', i: 'mower', ids: ['pv-m', 'p-seceni'], b: '#2a4a1d', a: '#7cc24f' },
    { k: 'zal', l: 'Zálivka', i: 'drop', ids: ['pv-w', 'p-zalivka'], b: '#1c3a58', a: '#4f9be0' },
    { k: 'sez', l: 'Sezóna', i: 'check', ids: ['pv-s'], b: '#3b4a1d', a: '#b5d65a' },
    { k: 'prob', l: 'Choroby', i: 'leaf', ids: ['p-problemy'], b: '#55302a', a: '#e4806a' },
    { k: 'pod', l: 'Podnebí', i: 'cloud', ids: ['p-souhrn', 'p-zdroje'], b: '#34384a', a: '#8d96c6' }
  ];
  // všechny odkazy „Návod“ / „Jak na to“ (#n-…) otevřou správný panel i kartu
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href^="#n-"]') : null;
    if (a && S.openTo) { ev.preventDefault(); S.openTo(a.getAttribute('href').slice(1)); }
  });

  // ---- Kalendář na tisk (Martin 2026-12-02): datum + co se dělá, bez popisků, k vytištění do garáže nebo do mobilu ----
  function calEvents() {
    var r = X.r, rows = X.rows || [], PRC = window.MVGreenBrain.PROC, out = [];
    var now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    function put(m, day, o2) { var d = new Date(today.getFullYear(), m, day); if (d < today) d = new Date(today.getFullYear() + 1, m, day); o2.date = d; out.push(o2); }
    rows.forEach(function (d) {
      if (typeof d.half !== 'number') return;
      var m = Math.floor(d.half / 2), season = m <= 4 ? 'jarní' : m <= 7 ? 'letní' : 'podzimní';
      put(m, d.half % 2 ? 16 : 1, { t: 'fert', k: d.key || 'C', what: 'Hnojení: ' + season + ' hnojivo ' + nf(d), qty: fmt(d.doseG, 1) + ' g/m² · ' + fmt(kgOf(d), 1) + ' kg' });
    });
    var care = r.care || {}, sp = care.spring || { month: 3, day: 16 };
    (care.program || []).forEach(function (p) {
      var t = PRC[p.proc] ? PRC[p.proc].title : p.proc;
      if (p.proc === 'propich' && /měsíc/.test(p.freq)) [3, 4, 5, 6, 7, 8, 9].forEach(function (m) { put(m, 10, { t: 'care', k: 'P', what: t, qty: '' }); });
      else if (p.proc === 'vycesani' && /měsíc/.test(p.freq)) [4, 5, 6, 7, 8, 9].forEach(function (m) { put(m, 20, { t: 'care', k: 'V', what: t, qty: '' }); });
      else if (p.proc === 'vycesani' && /5×/.test(p.freq)) [sp.month, 6, 7, 8, 9].forEach(function (m) { put(m, 20, { t: 'care', k: 'V', what: t, qty: '' }); });
      else if (p.proc === 'vertikutace') { put(sp.month, sp.day, { t: 'care', k: 'T', what: t + ' (jaro)', qty: '' }); if (/2×|2–3×|1–2×/.test(p.freq)) put(7, 25, { t: 'care', k: 'T', what: t + ' (podzim)', qty: '' }); }
      else if (p.proc === 'dute') put(8, 1, { t: 'care', k: 'A', what: 'Aerifikace, pískování, dosev', qty: '' });
      else if (p.proc === 'dosev' && !(care.program || []).some(function (q) { return q.proc === 'dute' || q.proc === 'scalping'; })) put(8, 1, { t: 'care', k: 'D', what: 'Dosev holých míst', qty: '' });
      else if (p.proc === 'regen') put(7, 25, { t: 'care', k: 'S', what: 'Regenerace trávníku: vertikutace, dosev', qty: '' });
      else if (p.proc === 'scalping' && !(care.program || []).some(function (q) { return q.proc === 'dute'; })) put(8, 1, { t: 'care', k: 'S', what: 'Scalping, vertikutace, dosev, pískování', qty: '' });
    });
    // Údržba sekačky (Martin 2026-12-02: „ostření nože, lapování vřetene“): před sezónou, týden po prvním sečení a v polovině sezóny
    var pr = X.prof || {}, mw = pr.mower, cl = X.climate || {};
    var eng = r.tier === 'representative';
    if (eng) {
      // anglický trávník: ostření nože / lapování vřetene každé 4 týdny po celou sezónu (od 15. 3. po 28 dnech do konce září)
      var nm = mw === 'reel' ? 'Lapování vřetene a naostření nože (každé 4 týdny)' : mw === 'robot' ? 'Výměna nožů robotické sekačky (podle výrobce, u anglického trávníku častěji)' : 'Naostřit nůž sekačky (každé 4 týdny)';
      for (var wk = 0; wk < 9; wk++) { var md = new Date(today.getFullYear(), 2, 15 + wk * 28); if (md.getMonth() > 8 && md.getDate() > 1) break; put(md.getMonth(), md.getDate(), { t: 'care', k: 'M', what: nm, qty: '', note: wk === 0 ? (mw === 'reel' ? 'Zkouška: proužek papíru se musí čistě přeříznout (ne otrhat ani skousnout). ' : '') + 'Před sezónou a pak každé 4 týdny. Třepí se tráva a žloutnou konce stébel? Nůž je tupý, ostřete hned.' : '' }); }
    } else if (mw === 'reel') {
      put(2, 15, { t: 'care', k: 'M', what: 'Lapování vřetene a seřízení spodního nože', qty: '', note: 'Zkouška: proužek papíru mezi vřeteno a spodní nůž se musí čistě přeříznout. Špatně: nepřereže se celý, je otrhaný nebo se do něj vřeteno jen zakousne.' });
      put(6, 1, { t: 'care', k: 'M', what: 'Zkontrolovat lapování vřetene a nůž', qty: '', note: 'Zkouška papírem: musí se čistě přeříznout. Třepí se špičky stébel? Seřiďte nebo lapujte hned.' });
    } else if (mw === 'robot') {
      put(2, 15, { t: 'care', k: 'M', what: 'Výměna nožů robotické sekačky', qty: '', note: 'Podle návodu výrobce, obvykle každých několik týdnů provozu.' });
      put(6, 1, { t: 'care', k: 'M', what: 'Zkontrolovat nože robotické sekačky', qty: '', note: 'V polovině sezóny.' });
    } else {
      put(2, 15, { t: 'care', k: 'M', what: 'Naostřit nůž sekačky', qty: '', note: 'Před sezónou. Třepí se tráva a žloutnou konce stébel? Nůž je tupý, ostřete hned.' });
      put(6, 1, { t: 'care', k: 'M', what: 'Znovu naostřit nůž sekačky', qty: '', note: 'V polovině sezóny.' });
    }
    // Zálivka: pravidelné zhodnocení (jaro a podzim 10–15 l/m² týdně, léto 20–25 l/m² týdně včetně deště)
    var irr = pr.irrKey;
    [[4, '10–15 l/m² týdně'], [5, '20–25 l/m² týdně'], [6, '20–25 l/m² týdně'], [7, '20–25 l/m² týdně'], [8, '10–15 l/m² týdně']].forEach(function (w) {
      put(w[0], 1, { t: 'care', k: 'W', what: irr === 'none' ? 'Zhodnotit sucho (bez zálivky)' : 'Zhodnotit zálivku', qty: irr === 'none' ? '' : w[1], note: 'Sytě zelený trávník má dost. Žloutne: přidat. Plíseň nebo stálé mokro: ubrat. Po zálivce propíchnout půdu: vlhká do 10–15 cm.' });
    });
    // Tropy: průměr z podnebí obce, ne předpověď (prohlížeč zákazníka se k třetím stranám nepřipojuje)
    put(5, 15, { t: 'care', k: 'H', what: 'Blíží se období vedra', qty: cl.hotDays != null ? 'u vás ≈ ' + Math.round(cl.hotDays) + ' tropických dnů ročně' : '', note: 'Sekejte o 1–2 cm výš, v horku nehnojte, zalévejte hlouběji a méně často (kolem 30 l/m² týdně včetně deště). Sledujte předpověď.' });
    out.sort(function (a, b) { return a.date - b.date; });
    return out;
  }
  function drawCalView() {
    var host = $('pvCalView'); if (!host || !X) return;
    var ev = calEvents(), p = X.prof || {}, lastM = '', h = '';
    ev.forEach(function (e) {
      var mk = e.date.getFullYear() + '-' + e.date.getMonth();
      if (mk !== lastM) { lastM = mk; h += '<h4 class="cv-m">' + MONF[e.date.getMonth()].charAt(0).toUpperCase() + MONF[e.date.getMonth()].slice(1) + ' ' + e.date.getFullYear() + '</h4>'; }
      h += '<div class="cv-r k-' + e.k + '"><span class="cv-box" aria-hidden="true"></span><b class="cv-d">' + e.date.getDate() + '. ' + (e.date.getMonth() + 1) + '.</b><span class="cv-w">' + (e.k === 'H' ? '<i class="cv-warn">Upozornění</i> ' : '') + esc(e.what) + (e.note ? '<small class="cv-n">' + esc(e.note) + '</small>' : '') + '</span><span class="cv-q">' + esc(e.qty) + '</span></div>';
    });
    host.innerHTML = '<div class="cv-head"><div><span class="eyebrow">Kalendář na 12 měsíců</span><h3>' + esc(p.place || 'Váš trávník') + ' · ' + fmt(X.area, 0) + ' m²</h3></div><div class="cv-act"><button type="button" class="btn" id="cvPrint">Vytisknout</button><button type="button" class="btn ghost" id="cvIcs">Do kalendáře v telefonu</button></div></div>' +
      '<div class="cv-list">' + (h || '<p class="muted">Pro tento plán nejsou naplánované žádné termíny.</p>') + '</div><p class="cv-foot">Hnojte jen na suchou trávu a po hnojení zalijte. Zásahy do trávníku dělejte, až má půda 10 °C.</p>';
    $('cvPrint').onclick = function () { window.print(); };
    $('cvIcs').onclick = function () { var b = $('icsBtn'); if (b) b.click(); };
  }

  function unify() {
    var root = $('pvRoot'); if (!root || !X) return;
    var old = $('pvMenu'); if (old) old.parentNode.removeChild(old);
    var oldP = $('pvPanels'); if (oldP) oldP.parentNode.removeChild(oldP);
    var NS = 'http://www.w3.org/2000/svg', r = X.r, c = X.climate || {};
    function el(t, a) { var e = document.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); return e; }
    function pt(rad, d) { var a = (d - 90) * Math.PI / 180; return [rad * Math.cos(a), rad * Math.sin(a)]; }
    function seg(r0, r1, d0, d1) { var p0 = pt(r1, d0), p1 = pt(r1, d1), p2 = pt(r0, d1), p3 = pt(r0, d0); return 'M' + p0.join(' ') + ' A' + r1 + ' ' + r1 + ' 0 0 1 ' + p1.join(' ') + ' L' + p2.join(' ') + ' A' + r0 + ' ' + r0 + ' 0 0 0 ' + p3.join(' ') + 'Z'; }
    // shrnutí pro střed kola – počítá se z plánu zákazníka
    var rows = X.rows || [], nTot = rows.reduce(function (s, d) { return s + nOf(d); }, 0), kgTot = rows.reduce(function (s, d) { return s + kgOf(d); }, 0);
    var todo = taskList(), done = todo.filter(function (x) { return S.done[x.id]; }).length, mp = r.plan && r.plan.mowHeight;
    var SUM = {
      rok: rows.length ? rows.length + ' hnojení za rok' : 'celý rok na kruhu',
      hnoj: rows.length ? rows.length + '× · ' + fmt(nTot, 0) + ' g N/m² · ' + fmt(kgTot, 0) + ' kg' : 'dávky a nákup',
      drn: r.care.program.length + ' druhů péče o trávník',
      sec: 'výška ' + fmt(S.mow || (mp && mp.min) || 3, 1) + ' cm',
      zal: '10–25 l/m² týdně',
      sez: done + ' z ' + todo.length + ' hotovo',
      prob: (r.knowledge && r.knowledge.myProblems && r.knowledge.myProblems.length ? r.knowledge.myProblems.length + ' vašich problémů' : 'průvodce chorobami'),
      pod: c.place ? c.place : 'podnebí a zdroje'
    };
    // panely: existující karty se přesunou do obalů
    var panels = document.createElement('div'); panels.id = 'pvPanels'; panels.className = 'pv-panels';
    MN_TOPICS.forEach(function (t) {
      var w = document.createElement('div'); w.className = 'pv-tp'; w.setAttribute('data-tp', t.k); w.hidden = true;
      var back = document.createElement('button'); back.type = 'button'; back.className = 'pv-back'; back.textContent = '↑ Zpět na kolo'; back.onclick = function () { $('pvMenu').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      // Jednotná hlavička panelu (Martin 2026-12-02: „je to chaotické, neuspořádané“): ikona, název, krátké shrnutí a návrat na kolo
      var ph = document.createElement('div'); ph.className = 'pv-ph';
      ph.innerHTML = '<span class="pv-pi" style="--a:' + t.a + '"><svg viewBox="0 0 40 40" aria-hidden="true">' + MN_IC[t.i] + '</svg></span><div class="pv-pt"><b>' + esc(t.l) + '</b><small>' + esc(SUM[t.k] || '') + '</small></div>';
      ph.appendChild(back); w.appendChild(ph);
      t.ids.forEach(function (id) { var e = $(id); if (e) w.appendChild(e); });
      panels.appendChild(w);
    });
    var menu = document.createElement('div'); menu.id = 'pvMenu'; menu.className = 'pv-card pv-menu';
    menu.innerHTML = '<div class="pv-mh"><span class="eyebrow">Váš plán</span><h3>Vyberte, co vás zajímá</h3><p class="muted pv-small">Klikněte na výseč kola. Ukáže se jen ta část plánu, kterou chcete vidět.</p></div><div class="pv-mw"><svg id="pvMenuSvg" viewBox="-270 -270 540 540" role="group" aria-label="Nabídka plánu"></svg><div class="pv-mhub" id="pvMenuHub"></div></div>';
    // Přepínač zobrazení (Martin 2026-12-02): kolo / vše pod sebou / kalendář na tisk
    var oldV = $('pvView'); if (oldV) oldV.parentNode.removeChild(oldV);
    var oldC = $('pvCalView'); if (oldC) oldC.parentNode.removeChild(oldC);
    var vw = document.createElement('div'); vw.id = 'pvView'; vw.className = 'pv-view'; vw.setAttribute('role', 'group'); vw.setAttribute('aria-label', 'Zobrazení plánu');
    vw.innerHTML = '<span class="pv-vl">Zobrazení</span><button type="button" data-v="all">Vše pod sebou</button><button type="button" data-v="wheel">Kolo</button><button type="button" data-v="cal">Kalendář na tisk</button>';
    var cvEl = document.createElement('div'); cvEl.id = 'pvCalView'; cvEl.className = 'pv-calv';
    var intro = root.querySelector('.pv-intro') || root.querySelector('#pvScore');

    if (intro && intro.nextSibling) { root.insertBefore(menu, intro.nextSibling); } else { root.appendChild(menu); }
    root.insertBefore(panels, menu.nextSibling);
    root.insertBefore(cvEl, panels.nextSibling);
    var topEl2 = root.querySelector('.pv-top'), scEl = $('pvScore');
    if (topEl2) { topEl2.parentNode.insertBefore(vw, topEl2.nextSibling); if (scEl) vw.parentNode.insertBefore(scEl, vw.nextSibling); } else root.insertBefore(vw, menu);
    var svg = $('pvMenuSvg');
    // dekorace: měsíční značky a bod „dnes“
    for (var m = 0; m < 12; m++) { var a0 = pt(256, m * 30), a1 = pt(262, m * 30); svg.appendChild(el('line', { x1: a0[0], y1: a0[1], x2: a1[0], y2: a1[1], 'class': 'mn-tick' })); }
    var td = new Date(), tdoy = Math.floor((td - new Date(td.getFullYear(), 0, 0)) / 86400000), tp = pt(259, tdoy / 365 * 360);
    svg.appendChild(el('circle', { cx: tp[0], cy: tp[1], r: 5, 'class': 'mn-today' }));
    var cur = S.tp || 'rok', segs = {};
    // Odkaz „Postup krok za krokem“ (Martin 2026-12-02: „na kliknutí nikam to nevede“): karta leží v jiném, skrytém panelu, proto se nejdřív přepne panel
    S.openTo = function (id) {
      var e = $(id); if (!e) return;
      var w = e.closest ? e.closest('.pv-tp') : null; if (w) pick(w.getAttribute('data-tp'), false);
      if (e.tagName === 'DETAILS') e.open = true;
      setTimeout(function () { e.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
    };
    function hub(t) {
      var nowIn = c.soil10 && c.soilBelow10 ? (tdoy >= c.soil10 && tdoy <= c.soilBelow10) : (td.getMonth() >= 3 && td.getMonth() <= 9);
      $('pvMenuHub').innerHTML = '<div><small>' + td.getDate() + '. ' + (td.getMonth() + 1) + '. · ' + (nowIn ? 'sezóna běží' : 'zimní klid') + '</small><b>' + esc(t.l === 'Drn' ? 'Péče o trávník' : t.l) + '</b><span>' + esc(SUM[t.k]) + '</span></div>';
    }
    function pick(k, scroll) {
      cur = k; S.tp = k;
      MN_TOPICS.forEach(function (t) { var g = segs[t.k], on = t.k === k; g.classList.toggle('sel', on); g.setAttribute('aria-pressed', on); if (on) hub(t); });
      Array.prototype.forEach.call(panels.children, function (w) { var on = w.getAttribute('data-tp') === k; w.hidden = !on; if (on) { w.classList.remove('pin'); void w.offsetWidth; w.classList.add('pin'); } });
      if (scroll) panels.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (k === 'rok' && window.requestAnimationFrame) window.requestAnimationFrame(function () { try { drawChart(); } catch (e) {} });
      if (k === 'hnoj' && window.requestAnimationFrame) window.requestAnimationFrame(function () { try { drawChart(); } catch (e) {} });
    }
    function setView(v) {
      S.view = v; try { localStorage.setItem('mvgView2', v); } catch (e) {}
      root.classList.remove('v-wheel', 'v-all', 'v-cal'); root.classList.add('v-' + v);
      Array.prototype.forEach.call(vw.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-v') === v); });
      if (v === 'all') Array.prototype.forEach.call(panels.children, function (w) { w.hidden = false; w.classList.add('pin'); });
      else if (v === 'wheel') pick(cur, false);
      else drawCalView();
      if (v === 'all' && window.requestAnimationFrame) window.requestAnimationFrame(function () { try { drawChart(); } catch (e) {} });
    }
    Array.prototype.forEach.call(vw.querySelectorAll('button'), function (b) { b.onclick = function () { setView(b.getAttribute('data-v')); }; });
    MN_TOPICS.forEach(function (t, i) {
      var cd = i * 45, g = el('g', { 'class': 'mn-seg', tabindex: 0, role: 'button', 'aria-label': t.l, 'aria-pressed': 'false', style: '--b:' + t.b + ';--a:' + t.a + ';--dx:' + (9 * Math.sin(cd * Math.PI / 180)).toFixed(2) + 'px;--dy:' + (-9 * Math.cos(cd * Math.PI / 180)).toFixed(2) + 'px' });
      g.appendChild(el('path', { d: seg(112, 252, cd - 21.5, cd + 21.5), 'class': 'mn-p' }));
      var ip = pt(190, cd), lp = ip;
      var ic = el('g', { transform: 'translate(' + (ip[0] - 22).toFixed(1) + ' ' + (ip[1] - 34).toFixed(1) + ') scale(1.1)', 'class': 'mn-i' }); ic.innerHTML = MN_IC[t.i]; g.appendChild(ic);
      var tx = el('text', { x: lp[0].toFixed(1), y: (lp[1] + 26).toFixed(1), 'text-anchor': 'middle', 'class': 'mn-t' }); tx.textContent = t.l; g.appendChild(tx);
      g.onclick = function () { pick(t.k, true); };
      g.onkeydown = function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(t.k, true); }
        else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); var n = (i + (e.key === 'ArrowRight' ? 1 : MN_TOPICS.length - 1)) % MN_TOPICS.length; pick(MN_TOPICS[n].k, false); segs[MN_TOPICS[n].k].focus(); }
      };
      segs[t.k] = g; svg.appendChild(g);
    });
    svg.appendChild(el('circle', { r: 104, 'class': 'mn-core' }));
    pick(cur, false);
    var sv = 'all'; try { sv = localStorage.getItem('mvgView2') || 'all'; } catch (e) {}
    setView(sv === 'wheel' || sv === 'cal' ? sv : 'all');
  }


  // Trávníkový kalendář (Martin 2026-12-02): majitel nahraje každý měsíc fotku trávníku, vidí datum a měsíc a rozdíl.
  // Fotky zůstávají jen v prohlížeči zákazníka (IndexedDB), nikam se neodesílají a nejsou v repozitáři ani na serveru.
  var CALM = ['Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen', 'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'];
  var CALS = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];
  var CAL = { y: new Date().getFullYear(), sel: null, cmp: false, ph: {}, target: null, mem: false, db: null };
  function calKey(y, m) { return y + '-' + (m < 9 ? '0' : '') + (m + 1); }
  function calDb(cb) {
    if (CAL.db) return cb(CAL.db);
    try {
      var rq = indexedDB.open('mvgLawnCal', 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore('p'); };
      rq.onsuccess = function () { CAL.db = rq.result; cb(CAL.db); };
      rq.onerror = function () { CAL.mem = true; cb(null); };
    } catch (e) { CAL.mem = true; cb(null); }
  }
  function calSave(k, rec) {
    if (rec) CAL.ph[k] = rec; else delete CAL.ph[k];
    calDb(function (db) {
      if (!db) return;
      try { var st = db.transaction('p', 'readwrite').objectStore('p'); if (rec) st.put(rec, k); else st['delete'](k); } catch (e) {}
    });
  }
  function calLoad() {
    calDb(function (db) {
      if (!db) { drawCal(); return; }
      try {
        var out = {}, rq = db.transaction('p').objectStore('p').openCursor();
        rq.onsuccess = function () { var c = rq.result; if (c) { out[c.key] = c.value; c['continue'](); } else { CAL.ph = out; drawCal(); } };
        rq.onerror = function () { drawCal(); };
      } catch (e) { drawCal(); }
    });
  }
  function calShrink(file, cb) {
    var fr = new FileReader();
    fr.onload = function () {
      var im = new Image();
      im.onload = function () {
        var M = 900, r = Math.min(1, M / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.round(im.width * r); c.height = Math.round(im.height * r);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        cb(c.toDataURL('image/jpeg', 0.72));
      };
      im.onerror = function () { cb(null); };
      im.src = fr.result;
    };
    fr.onerror = function () { cb(null); };
    fr.readAsDataURL(file);
  }
  function calLabel(rec, k) {
    var p = k.split('-'), m = +p[1] - 1, d = rec && rec.d ? new Date(rec.d + 'T12:00:00') : null;
    return CALM[m] + ' ' + p[0] + (d && !isNaN(d) ? ' · ' + d.getDate() + '. ' + (d.getMonth() + 1) + '. ' + d.getFullYear() : '');
  }
  function drawCal() {
    var box = $('pvCal'); if (!box) return;
    var keys = Object.keys(CAL.ph).sort(), now = new Date();
    // pozadí hlavního bloku = poslední fotka, kterou zákazník nahrál (Martin 2026-12-02: „ne moje fotka zahrady, ale fotka majitele plánu“)
    var topEl = document.querySelector('#res .pv-top');
    if (topEl) { if (keys.length) topEl.style.setProperty('--hero', 'url("' + CAL.ph[keys[keys.length - 1]].u + '")'); else topEl.style.removeProperty('--hero'); }
    if (!CAL.sel) { var inY = keys.filter(function (k) { return k.indexOf(CAL.y + '-') === 0; }); CAL.sel = inY.length ? inY[inY.length - 1] : calKey(CAL.y, CAL.y === now.getFullYear() ? now.getMonth() : 0); }
    var rec = CAL.ph[CAL.sel], first = keys.length ? keys[0] : null;
    var tiles = '';
    for (var m = 0; m < 12; m++) {
      var k = calKey(CAL.y, m), r = CAL.ph[k];
      tiles += '<button type="button" class="pc-t' + (r ? ' has' : '') + (k === CAL.sel ? ' on' : '') + '" data-k="' + k + '" aria-label="' + CALM[m] + ' ' + CAL.y + (r ? ', fotka uložena' : ', přidat fotku') + '">' +
        (r ? '<img src="' + r.u + '" alt="">' : '<span class="pc-plus">+</span>') + '<span class="pc-m">' + CALS[m] + '</span></button>';
    }
    var view, p = CAL.sel.split('-');
    if (CAL.cmp && rec && first && first !== CAL.sel) {
      var f = CAL.ph[first];
      view = '<div class="pc-two"><figure><img src="' + f.u + '" alt="První fotka"><figcaption>' + esc(calLabel(f, first)) + '</figcaption></figure><figure><img src="' + rec.u + '" alt="Vybraná fotka"><figcaption>' + esc(calLabel(rec, CAL.sel)) + '</figcaption></figure></div>';
    } else if (rec) {
      view = '<figure class="pc-one"><img src="' + rec.u + '" alt="Trávník, ' + CALM[+p[1] - 1] + ' ' + p[0] + '"><figcaption>' + esc(calLabel(rec, CAL.sel)) + '</figcaption></figure>';
    } else {
      view = '<div class="pc-one pc-empty"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 15h8l3-5h14l3 5h8v24H6z"/><circle cx="24" cy="26" r="7"/></svg><b>Tady bude váš trávník</b><span>Vyberte měsíc a nahrajte první fotku. Za pár měsíců uvidíte rozdíl.</span></div>';
    }
    var act = '<button type="button" class="pc-b pc-add" data-a="add">' + (rec ? 'Vyměnit fotku' : 'Přidat fotku za ' + CALM[+p[1] - 1].toLowerCase()) + '</button>';
    if (rec) act += '<label class="pc-d">Datum <input type="date" id="pcDate" value="' + esc(rec.d || '') + '"></label>' + (first && first !== CAL.sel ? '<button type="button" class="pc-b" data-a="cmp" aria-pressed="' + CAL.cmp + '">' + (CAL.cmp ? 'Jedna fotka' : 'Porovnat s první') + '</button>' : '') + '<button type="button" class="pc-b pc-del" data-a="del">Smazat</button>';
    box.innerHTML = '<div class="pc-head"><div><span class="eyebrow">Trávníkový kalendář</span><h3>Jak se váš trávník mění</h3></div><div class="pc-yr"><button type="button" data-y="-1" aria-label="Předchozí rok">‹</button><b>' + CAL.y + '</b><button type="button" data-y="1" aria-label="Další rok">›</button></div></div>' +
      view + '<div class="pc-strip">' + tiles + '</div><div class="pc-act">' + act + '</div>' +
      '<p class="pc-note">Fotky zůstávají jen ve vašem prohlížeči v tomto zařízení, nikam se neodesílají. Po vymazání dat prohlížeče zmizí.' + (CAL.mem ? ' Tento prohlížeč ukládání nepovoluje, fotky vydrží jen do zavření stránky.' : '') + '</p>' +
      '<input type="file" id="pcFile" accept="image/*" hidden>';
    var fi = $('pcFile');
    var pick = function (k) { CAL.target = k; fi.value = ''; fi.click(); };
    Array.prototype.forEach.call(box.querySelectorAll('.pc-t'), function (b) {
      b.onclick = function () { var k = b.getAttribute('data-k'); CAL.sel = k; if (!CAL.ph[k]) { drawCal(); pick(k); } else drawCal(); };
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-y]'), function (b) { b.onclick = function () { CAL.y += +b.getAttribute('data-y'); CAL.sel = null; drawCal(); }; });
    Array.prototype.forEach.call(box.querySelectorAll('[data-a]'), function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-a');
        if (a === 'add') pick(CAL.sel);
        else if (a === 'cmp') { CAL.cmp = !CAL.cmp; drawCal(); }
        else if (a === 'del') { calSave(CAL.sel, null); CAL.cmp = false; drawCal(); }
      };
    });
    var dd = $('pcDate'); if (dd) dd.onchange = function () { var r = CAL.ph[CAL.sel]; if (r) { r.d = dd.value; calSave(CAL.sel, r); drawCal(); } };
    fi.onchange = function () {
      var f = fi.files && fi.files[0], k = CAL.target; if (!f || !k) return;
      calShrink(f, function (u) {
        if (!u) { alert('Fotku se nepodařilo načíst. Zkuste jiný soubor.'); return; }
        var lm = new Date(f.lastModified || Date.now()), mk = calKey(lm.getFullYear(), lm.getMonth()), d = new Date();
        var iso = mk === k ? lm.toISOString().slice(0, 10) : k + '-' + (k === calKey(d.getFullYear(), d.getMonth()) ? ('0' + d.getDate()).slice(-2) : '15');
        calSave(k, { u: u, d: iso }); CAL.sel = k; drawCal();
      });
    };
  }

  var rz;
  function mount(ctx) {
    X = ctx;
    var mh = X.r.plan && X.r.plan.mowHeight && X.r.plan.mowHeight.min; if (!S.mow || ctx.resetMow) S.mow = mh || 3;
    $('pvMowH').value = S.mow;
    drawTop(); drawNow(); drawWheel(); drawRibbon(); drawDetail(); drawChart(); drawShop(); drawWater(); drawMow(); drawSeason(); if (!CAL.loaded) { CAL.loaded = true; calLoad(); } else drawCal();
    Array.prototype.forEach.call(document.querySelectorAll('#pv-w [data-wk]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-wk') === S.wk); b.onclick = function () { S.wk = b.getAttribute('data-wk'); Array.prototype.forEach.call(document.querySelectorAll('#pv-w [data-wk]'), function (x) { x.setAttribute('aria-pressed', x === b); }); drawWater(); }; });
    // Posuvník sečení: krok 0,1 cm a překreslení nejvýš jednou za snímek, aby na mobilu netrhal (Martin 2026-11-24: "na mobilu se to seká, není to plynulé").
    var mowRaf = 0;
    $('pvMowH').oninput = function (e) {
      S.mow = +e.target.value;
      if (mowRaf) return;
      mowRaf = (window.requestAnimationFrame || function (f) { return setTimeout(f, 16); })(function () { mowRaf = 0; drawMow(); });
    };
    // jemné objevování karet při posunu (Skin v3); bez IntersectionObserver nebo při omezeném pohybu zůstane vše hned vidět
    var resEl = document.getElementById('res');
    if (resEl && 'IntersectionObserver' in window && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      resEl.classList.add('rv-on');
      if (!mount.io) mount.io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('rvd'); mount.io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
      Array.prototype.forEach.call(resEl.querySelectorAll('.pv-card,.pcard,.proc,.rc,.prob,.pv-score>div'), function (n) { if (!n.classList.contains('rv')) { n.classList.add('rv'); mount.io.observe(n); } });
    }
    var tb = $('pvTblBtn'); var showTbl = function () { $('pvTable').hidden = !S.tbl; $('pvChart').style.display = S.tbl ? 'none' : 'block'; tb.setAttribute('aria-pressed', S.tbl); tb.textContent = S.tbl ? 'Zobrazit graf' : 'Zobrazit tabulku'; };
    tb.onclick = function () { S.tbl = !S.tbl; showTbl(); }; showTbl();
    if (!mount.rb) { mount.rb = true; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if ($('pvChart') && X) drawChart(); }, 150); }); }
  }
  window.MVGreenPlanOutput = { html: html, mount: mount, unify: unify };
})();
