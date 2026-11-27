// Token Launch Radar — the page. Reads window.RADAR (data.js, written by
// main.ts from the same board board.json carries) and renders three views:
// the ranked board, one protocol's detail, the already-trading contrast set,
// plus a Model tab that states the value model and the peer multiples it
// derived from the snapshot. No network: every byte shown ships in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('app');
  var stamp = document.getElementById('stamp');
  if (!DATA || !app) return;

  var state = { tab: 'board', q: '', cat: 'all', chain: 'all', wl: false, sort: 'rank', dir: 1, slug: null };
  (function fromHash() {
    var h = new URLSearchParams(location.hash.replace(/^#/, ''));
    if (h.get('tab')) state.tab = h.get('tab');
    if (h.get('q')) state.q = h.get('q');
    if (h.get('cat')) state.cat = h.get('cat');
    if (h.get('chain')) state.chain = h.get('chain');
    if (h.get('wl')) state.wl = h.get('wl') === '1';
    if (h.get('sort')) state.sort = h.get('sort');
    if (h.get('p')) state.slug = h.get('p');
  })();

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function usd(n) {
    if (n === null || n === undefined) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + n;
  }
  function pct(n) {
    if (n === null || n === undefined) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function age(n) {
    if (n === null || n === undefined) return 'unknown';
    if (n >= 365) return (n / 365).toFixed(1) + ' yrs';
    return n + ' days';
  }

  var meta = DATA.meta;
  stamp.innerHTML = 'Sealed snapshot<br><b>' + esc(meta.as_of) + '</b> · ' + meta.protocols +
    ' protocols<br>' + meta.watchlist + ' on the house watchlist';

  var maxImplied = DATA.rows.length ? DATA.rows[0].implied_value_usd : 1;

  function statsHtml() {
    var wl = DATA.rows.filter(function (r) { return r.on_watchlist; }).length;
    var tvl = DATA.rows.reduce(function (a, r) { return a + r.tvl_usd; }, 0);
    return '<section class="stats">' +
      '<div class="stat"><div class="k">Candidates ranked</div><div class="v">' + DATA.rows.length + '</div><div class="s">record no token, not a wrapped or staked product</div></div>' +
      '<div class="stat"><div class="k">Watchlist covered</div><div class="v">' + wl + ' / ' + meta.watchlist + '</div><div class="s">every protocol over the $50M floor</div></div>' +
      '<div class="stat"><div class="k">Combined TVL</div><div class="v">' + usd(tvl) + '</div><div class="s">locked in protocols with no token yet</div></div>' +
      '<div class="stat"><div class="k">Top implied launch</div><div class="v">' + usd(maxImplied) + '</div><div class="s">' + esc(DATA.rows[0].name) + ', rank 1 below</div></div>' +
      '</section>';
  }

  function tabsHtml() {
    function tab(id, label) {
      return '<button class="tab" data-tab="' + id + '" aria-selected="' + (state.tab === id && !state.slug ? 'true' : 'false') + '">' + label + '</button>';
    }
    return '<nav class="tabs">' + tab('board', 'Pre-token board') + tab('live', 'Already trading') + tab('model', 'The model') + '</nav>';
  }

  function filteredRows() {
    var rows = DATA.rows.filter(function (r) {
      if (state.wl && !r.on_watchlist) return false;
      if (state.cat !== 'all' && (r.category || '(uncategorised)') !== state.cat) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) === -1) return false;
      if (state.q && (r.name + ' ' + r.slug).toLowerCase().indexOf(state.q.toLowerCase()) === -1) return false;
      return true;
    });
    var key = state.sort;
    rows.sort(function (a, b) {
      var va, vb;
      if (key === 'name') { va = a.name.toLowerCase(); vb = b.name.toLowerCase(); return va < vb ? -state.dir : va > vb ? state.dir : a.rank - b.rank; }
      va = key === 'tvl' ? a.tvl_usd : key === 'change' ? (a.change_7d === null ? -1e9 : a.change_7d) : key === 'age' ? (a.age_days === null ? -1 : a.age_days) : key === 'implied' ? a.implied_value_usd : a.rank;
      vb = key === 'tvl' ? b.tvl_usd : key === 'change' ? (b.change_7d === null ? -1e9 : b.change_7d) : key === 'age' ? (b.age_days === null ? -1 : b.age_days) : key === 'implied' ? b.implied_value_usd : b.rank;
      return (vb - va) * (key === 'rank' ? -state.dir : state.dir) || (a.rank - b.rank);
    });
    return rows;
  }

  function boardHtml() {
    var cats = [], chains = [], seenC = {}, seenCh = {};
    DATA.rows.forEach(function (r) {
      var c = r.category || '(uncategorised)';
      if (!seenC[c]) { seenC[c] = 1; cats.push(c); }
      r.chains.forEach(function (ch) { if (!seenCh[ch]) { seenCh[ch] = 1; chains.push(ch); } });
    });
    cats.sort(); chains.sort();
    function opts(list, cur) {
      return list.map(function (x) { return '<option value="' + esc(x) + '"' + (x === cur ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('');
    }
    var rows = filteredRows();
    var head = '<tr>' +
      '<th class="num"><button data-sort="rank">#</button></th>' +
      '<th><button data-sort="name">Protocol</button></th>' +
      '<th class="hide-s">Category</th>' +
      '<th class="num"><button data-sort="tvl">TVL</button></th>' +
      '<th class="num"><button data-sort="change">7d</button></th>' +
      '<th class="num hide-s"><button data-sort="age">Tokenless for</button></th>' +
      '<th class="num"><button data-sort="implied">Implied value</button></th></tr>';
    var body = rows.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '"><td class="num rank">' + r.rank + '</td>' +
        '<td><span class="pname">' + esc(r.name) + '</span>' + (r.on_watchlist ? '<span class="wl">watchlist</span>' : '') +
        '<div class="sub">' + esc(r.chains.join(' · ')) + '</div></td>' +
        '<td class="hide-s">' + esc(r.category || '—') + '</td>' +
        '<td class="num">' + usd(r.tvl_usd) + '</td>' +
        '<td class="num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg') + '">' + pct(r.change_7d) + '</td>' +
        '<td class="num hide-s">' + age(r.age_days) + '</td>' +
        '<td class="num"><b>' + usd(r.implied_value_usd) + '</b><div class="bar" style="width:' + Math.max(2, Math.round(100 * r.implied_value_usd / maxImplied)) + '%"></div></td></tr>';
    }).join('');
    return statsHtml() + tabsHtml() +
      '<section class="controls">' +
      '<label>Search <input type="search" id="q" value="' + esc(state.q) + '" placeholder="name or slug"></label>' +
      '<label>Category <select id="cat"><option value="all">all</option>' + opts(cats, state.cat) + '</select></label>' +
      '<label>Chain <select id="chain"><option value="all">all</option>' + opts(chains, state.chain) + '</select></label>' +
      '<label><input type="checkbox" id="wl"' + (state.wl ? ' checked' : '') + '> watchlist only</label>' +
      '<span class="spacer"></span><span class="count"><b>' + rows.length + '</b> shown — click a row for its farm plan</span>' +
      '</section>' +
      (rows.length ? '<table><thead>' + head + '</thead><tbody>' + body + '</tbody></table>'
        : '<div class="empty">No protocol matches that filter. Loosen it — the radar holds ' + DATA.rows.length + ' candidates.</div>');
  }

  function detailHtml(r) {
    var cells = [
      ['TVL', usd(r.tvl_usd)], ['7-day change', pct(r.change_7d)],
      ['Tokenless for', age(r.age_days)], ['Category', r.category || 'uncategorised'],
    ].map(function (c) { return '<div class="cell"><div class="k">' + c[0] + '</div><div class="v">' + esc(c[1]) + '</div></div>'; }).join('');
    var steps = r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    return '<button class="back" id="back">← Back to the board</button>' +
      '<article class="detail"><h2>' + esc(r.name) + (r.on_watchlist ? '<span class="wl">watchlist</span>' : '') + '</h2>' +
      '<div class="sub">Rank #' + r.rank + ' of ' + DATA.rows.length + ' · ' + esc(r.chains.join(' · ')) + ' · DefiLlama slug <code>' + esc(r.slug) + '</code></div>' +
      '<div class="grid">' + cells + '</div>' +
      '<h3 class="section">Why this implied value</h3>' +
      '<div class="equation">TVL <b>' + usd(r.tvl_usd) + '</b> × peer multiple <b>' + r.multiple.toFixed(3) + '</b> × momentum <b>' + r.momentum.toFixed(3) + '</b> × maturity <b>' + r.maturity.toFixed(3) + '</b> = <b>' + usd(r.implied_value_usd) + '</b></div>' +
      '<p class="model-note">The multiple is what tokened ' + esc(r.category || 'uncategorised') + ' protocols actually fetch per dollar of TVL in this snapshot (median, shrunk toward the global median of ' + meta.global_multiple.toFixed(3) + '). Momentum reads the 7-day TVL change; maturity reads how long the protocol has run with no token. The Model tab shows every input.</p>' +
      '<h3 class="section">How to farm it</h3><ol class="steps">' + steps + '</ol></article>';
  }

  function liveHtml() {
    var body = DATA.live.map(function (r) {
      return '<tr><td><span class="pname">' + esc(r.name) + '</span><div class="sub">' + esc(r.symbol || '') + '</div></td>' +
        '<td>' + esc(r.category || '—') + '</td><td class="num">' + usd(r.tvl_usd) + '</td>' +
        '<td class="num">' + usd(r.mcap_usd) + '</td><td class="num">' + r.ratio.toFixed(3) + '</td></tr>';
    }).join('');
    return tabsHtml() +
      '<p class="model-note">These protocols already have a token that trades, so the radar never ranks them — they are the evidence instead: the board\'s implied values are priced from what these peers fetch per dollar of TVL. Top ' + DATA.live.length + ' by market cap in the snapshot.</p>' +
      '<table class="plain"><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Cap / TVL</th></tr></thead><tbody>' + body + '</tbody></table>';
  }

  function modelHtml() {
    var body = DATA.multiples.map(function (m) {
      return '<tr><td>' + esc(m.category) + '</td><td class="num">' + m.peers + '</td><td class="num">' + m.median.toFixed(3) + '</td><td class="num"><b>' + m.used.toFixed(3) + '</b></td></tr>';
    }).join('');
    return tabsHtml() +
      '<article class="detail"><h2>The value model</h2>' +
      '<p>Implied value = <b>TVL × peer multiple × momentum × maturity</b>. The peer multiple is learned from the snapshot itself: for every protocol whose token trades, take market cap ÷ TVL, group by category, and use the median — shrunk toward the global median (' + meta.global_multiple.toFixed(3) + ') by six phantom peers so a thin category cannot dominate, and held between 0.02 and 1.5. Momentum is 1 + (7-day TVL change, clamped to ±40%) × 0.9. Maturity runs from 0.75 to 1.25 across the first three years a protocol has run with no token (180 days assumed when no listing date is recorded). No protocol name appears anywhere in the model: rename every protocol in the snapshot and the ranking is unchanged.</p>' +
      '<p>A protocol joins the board when it records no token (both token identifiers null) and is not a wrapped, staked or bridged product of one that trades: its category is not Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC or CEX, its name carries no version suffix and no whole word wrapped, staked or staking, and it does not begin with an exchange\'s name. All ' + meta.watchlist + ' watchlist protocols qualify, and the board ranks every qualifier — ' + DATA.rows.length + ' in this snapshot, most of them below the $50M floor, because finding them early is the radar\'s job.</p>' +
      '<h3 class="section">Peer multiples derived from this snapshot</h3>' +
      '<table class="plain"><thead><tr><th>Category</th><th class="num">Trading peers</th><th class="num">Median cap / TVL</th><th class="num">Multiple used</th></tr></thead><tbody>' + body + '</tbody></table></article>';
  }

  function render() {
    var row = state.slug ? DATA.rows.find(function (r) { return r.slug === state.slug; }) : null;
    if (row) app.innerHTML = detailHtml(row);
    else if (state.tab === 'live') app.innerHTML = liveHtml();
    else if (state.tab === 'model') app.innerHTML = modelHtml();
    else app.innerHTML = boardHtml();
    app.setAttribute('aria-busy', 'false');
    wire();
  }

  function wire() {
    app.querySelectorAll('.tab').forEach(function (b) {
      b.addEventListener('click', function () { state.tab = b.getAttribute('data-tab'); state.slug = null; render(); });
    });
    var back = document.getElementById('back');
    if (back) back.addEventListener('click', function () { state.slug = null; render(); });
    app.querySelectorAll('tbody tr[data-slug]').forEach(function (tr) {
      tr.addEventListener('click', function () { state.slug = tr.getAttribute('data-slug'); render(); window.scrollTo(0, 0); });
    });
    app.querySelectorAll('th button[data-sort]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-sort');
        if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = 1; }
        render();
      });
    });
    var q = document.getElementById('q');
    if (q) q.addEventListener('input', function () { state.q = q.value; var pos = q.selectionStart; render(); var nq = document.getElementById('q'); nq.focus(); nq.setSelectionRange(pos, pos); });
    var cat = document.getElementById('cat');
    if (cat) cat.addEventListener('change', function () { state.cat = cat.value; render(); });
    var chain = document.getElementById('chain');
    if (chain) chain.addEventListener('change', function () { state.chain = chain.value; render(); });
    var wl = document.getElementById('wl');
    if (wl) wl.addEventListener('change', function () { state.wl = wl.checked; render(); });
  }

  render();
})();
