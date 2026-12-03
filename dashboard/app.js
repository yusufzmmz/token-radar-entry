// Token Launch Radar — the page. Reads window.RADAR (data.js, written by
// main.ts from the same board board.json carries) and renders five views:
// the ranked board, one protocol's detail, the already-trading contrast set,
// the coverage ledger for all 758 protocols, plus a Model tab that states
// the value model, its held-out test, and the peer multiples it derived
// from the snapshot. No network: every byte shown ships in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('app');
  var stamp = document.getElementById('stamp');
  if (!DATA || !app) return;

  var state = { tab: 'board', q: '', cat: 'all', chain: 'all', wl: false, sort: 'rank', dir: 1, slug: null, cov: 'all', covq: '' };
  (function fromHash() {
    var h = new URLSearchParams(location.hash.replace(/^#/, ''));
    if (h.get('tab')) state.tab = h.get('tab');
    if (h.get('q')) state.q = h.get('q');
    if (h.get('cat')) state.cat = h.get('cat');
    if (h.get('chain')) state.chain = h.get('chain');
    if (h.get('wl')) state.wl = h.get('wl') === '1';
    if (h.get('sort')) state.sort = h.get('sort');
    if (h.get('p')) state.slug = h.get('p');
    if (h.get('cov')) state.cov = h.get('cov');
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
    return (n > 0 ? '+' : '') + (n * 100).toFixed(1) + '%';
  }
  // Odds are a share, not a change: no leading plus.
  function pctPlain(n) {
    if (n === null || n === undefined) return 'n/a';
    return (n * 100).toFixed(1) + '%';
  }
  function pct7d(n) {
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

  // The integrity strip: every claim on it is a number this program computed
  // from the snapshot and printed again on the Model tab — 758/758 accounted,
  // 40/40 watchlist, N/N self-checks. It rides on every view.
  function stripHtml() {
    var c = DATA.coverage;
    var h = DATA.held_out;
    return '<section class="strip" role="status">' +
      '<span class="strip-ok">✓ ' + meta.checks_passed + '/' + meta.checks_total + ' checks pass</span>' +
      '<span><b>' + c.total + '/' + c.total + '</b> protocols accounted</span>' +
      '<span><b>' + c.ranked + '</b> ranked pre-token</span>' +
      '<span><b>' + c.trading + '</b> already trading</span>' +
      '<span><b>' + c.excluded + '</b> excluded as derivatives</span>' +
      '<span>watchlist <b>' + meta.watchlist + '/' + meta.watchlist + '</b></span>' +
      '<span>held-out log error <b>' + h.mean_log_error_full + '</b> (multiple-only ' + h.mean_log_error_multiple_only + ')</span>' +
      '</section>';
  }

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

  function coverageSummaryHtml() {
    var c = DATA.coverage;
    var reasons = c.excluded_by_reason.map(function (r) {
      return '<li><b>' + r.count + '</b> — ' + esc(r.reason) + '</li>';
    }).join('');
    return '<section class="ledger"><h3>Every protocol in the snapshot, accounted for — ' + c.total + '/' + c.total + '</h3>' +
      '<p>The board ranks ' + c.ranked + ' pre-token qualifiers. The other ' + (c.total - c.ranked) + ' are not missing: ' +
      c.trading + ' record a token that trades (see the Already trading tab — all ' + c.trading + ' of them, with the model\'s own value beside their real market cap), and ' +
      c.excluded + ' record no token but are derivative products of one that trades, so the radar leaves them out:</p>' +
      '<ul>' + reasons + '</ul>' +
      '<p><button class="linklike" id="goto-coverage">Open the full 758-row ledger →</button></p></section>';
  }

  function tabsHtml() {
    function tab(id, label) {
      return '<button class="tab" data-tab="' + id + '" aria-selected="' + (state.tab === id && !state.slug ? 'true' : 'false') + '">' + label + '</button>';
    }
    return '<nav class="tabs">' + tab('board', 'Pre-token board') + tab('live', 'Already trading') + tab('coverage', 'Coverage · 758') + tab('model', 'The model') + '</nav>';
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
        '<div class="sub">' + esc(r.chains.join(' · ')) + ' · token odds ' + pctPlain(r.token_odds) + '</div></td>' +
        '<td class="hide-s">' + esc(r.category || '—') + '</td>' +
        '<td class="num">' + usd(r.tvl_usd) + '</td>' +
        '<td class="num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg') + '">' + pct7d(r.change_7d) + '</td>' +
        '<td class="num hide-s">' + age(r.age_days) + '</td>' +
        '<td class="num"><b>' + usd(r.implied_value_usd) + '</b><div class="bar" style="width:' + Math.max(2, Math.round(100 * r.implied_value_usd / maxImplied)) + '%"></div></td></tr>';
    }).join('');
    return stripHtml() + statsHtml() + tabsHtml() +
      '<section class="controls">' +
      '<label>Search <input type="search" id="q" value="' + esc(state.q) + '" placeholder="name or slug"></label>' +
      '<label>Category <select id="cat"><option value="all">all</option>' + opts(cats, state.cat) + '</select></label>' +
      '<label>Chain <select id="chain"><option value="all">all</option>' + opts(chains, state.chain) + '</select></label>' +
      '<label><input type="checkbox" id="wl"' + (state.wl ? ' checked' : '') + '> watchlist only</label>' +
      '<span class="spacer"></span><span class="count"><b>' + rows.length + '</b> shown — click a row for its farm plan</span>' +
      '</section>' +
      (rows.length ? '<table><thead>' + head + '</thead><tbody>' + body + '</tbody></table>'
        : '<div class="empty">No protocol matches that filter. Loosen it — the radar holds ' + DATA.rows.length + ' candidates.</div>') +
      coverageSummaryHtml();
  }

  function detailHtml(r) {
    var cells = [
      ['TVL', usd(r.tvl_usd)], ['7-day change', pct7d(r.change_7d)],
      ['Tokenless for', age(r.age_days)], ['Category', r.category || 'uncategorised'],
    ].map(function (c) { return '<div class="cell"><div class="k">' + c[0] + '</div><div class="v">' + esc(c[1]) + '</div></div>'; }).join('');
    var steps = r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    var oddsScope = r.token_odds_peers === DATA.odds.global.listed ? 'across all protocols' : 'in this category';
    return stripHtml() + '<button class="back" id="back">← Back to the board</button>' +
      '<article class="detail"><h2>' + esc(r.name) + (r.on_watchlist ? '<span class="wl">watchlist</span>' : '') + '</h2>' +
      '<div class="sub">Rank #' + r.rank + ' of ' + DATA.rows.length + ' · ' + esc(r.chains.join(' · ')) + ' · DefiLlama slug <code>' + esc(r.slug) + '</code></div>' +
      '<div class="grid">' + cells + '</div>' +
      '<h3 class="section">Why this implied value</h3>' +
      '<div class="equation">TVL <b>' + usd(r.tvl_usd) + '</b> × peer multiple <b>' + r.multiple.toFixed(3) + '</b> × momentum <b>' + r.momentum.toFixed(3) + '</b> × maturity <b>' + r.maturity.toFixed(3) + '</b> = <b>' + usd(r.implied_value_usd) + '</b></div>' +
      '<p class="model-note">The multiple is what tokened ' + esc(r.category || 'uncategorised') + ' protocols actually fetch per dollar of TVL in this snapshot (median, shrunk toward the global median of ' + meta.global_multiple.toFixed(3) + '). Momentum reads the 7-day TVL change; maturity reads how long the protocol has run with no token. The Model tab shows every input — and the held-out test that keeps these terms honest.</p>' +
      '<p class="model-note"><b>Token odds ' + pctPlain(r.token_odds) + ':</b> among protocols listed at least two years ' + oddsScope + ', ' + pctPlain(r.token_odds) + ' record a token (' + r.token_odds_peers + ' long-listed peers). A base rate from the snapshot\'s own record — not a prediction this protocol will issue one.</p>' +
      '<h3 class="section">How to farm it</h3>' +
      '<div class="verdict"><b>' + esc(r.farm_verdict) + '</b></div>' +
      '<ol class="steps">' + steps + '</ol>' +
      '<p class="model-note">Every step above states its own cost and time; the verdict totals them. Capital is not a cost — only network fees are. Implied value is the model\'s own claim about a launch that may never happen, not a prediction or advice.</p></article>';
  }

  function liveHtml() {
    var withMcap = DATA.live.filter(function (r) { return r.mcap_usd !== null; }).length;
    var body = DATA.live.map(function (r) {
      return '<tr><td><span class="pname">' + esc(r.name) + '</span><div class="sub">' + esc(r.symbol || 'no symbol recorded') + '</div></td>' +
        '<td>' + esc(r.category || '—') + '</td><td class="num">' + usd(r.tvl_usd) + '</td>' +
        '<td class="num">' + (r.mcap_usd === null ? 'not recorded' : usd(r.mcap_usd)) + '</td>' +
        '<td class="num">' + (r.ratio === null ? '—' : r.ratio.toFixed(3)) + '</td>' +
        '<td class="num">' + usd(r.model_implied_usd) + '</td>' +
        '<td class="num">' + (r.model_vs_actual === null ? '—' : '×' + r.model_vs_actual.toFixed(2)) + '</td></tr>';
    }).join('');
    return stripHtml() + tabsHtml() +
      '<p class="model-note">These ' + DATA.live.length + ' protocols already record a token, so the radar never ranks them — they are the evidence instead: the board\'s implied values are priced from what these peers fetch per dollar of TVL. The last two columns check the model against reality: what the same formula would value each one at, and how many times its real market cap that is. ' + withMcap + ' of them have a recorded market cap; the rest record a token with no cap on file.</p>' +
      '<table class="plain"><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Cap / TVL</th><th class="num">Model value</th><th class="num">Model ÷ actual</th></tr></thead><tbody>' + body + '</tbody></table>';
  }

  function coverageHtml() {
    var c = DATA.coverage;
    var rows = c.ledger.filter(function (r) {
      if (state.cov !== 'all' && r.status !== state.cov) return false;
      if (state.covq && (r.name + ' ' + r.slug).toLowerCase().indexOf(state.covq.toLowerCase()) === -1) return false;
      return true;
    });
    var body = rows.map(function (r) {
      return '<tr><td><span class="pname">' + esc(r.name) + '</span><div class="sub">' + esc(r.slug) + '</div></td>' +
        '<td><span class="badge ' + r.status + '">' + r.status + '</span></td>' +
        '<td>' + esc(r.reason) + '</td><td class="num">' + usd(r.tvl_usd) + '</td></tr>';
    }).join('');
    function opt(v, label) {
      return '<option value="' + v + '"' + (state.cov === v ? ' selected' : '') + '>' + label + '</option>';
    }
    return stripHtml() + tabsHtml() +
      '<p class="model-note">One row per protocol in the sealed snapshot — ' + c.total + ' in all. Nothing is left out: ' + c.ranked + ' ranked on the board, ' + c.trading + ' already trading, ' + c.excluded + ' excluded as derivative products, each with its reason.</p>' +
      '<section class="controls">' +
      '<label>Search <input type="search" id="covq" value="' + esc(state.covq) + '" placeholder="name or slug"></label>' +
      '<label>Status <select id="cov">' + opt('all', 'all statuses') + opt('ranked', 'ranked') + opt('trading', 'already trading') + opt('excluded', 'excluded') + '</select></label>' +
      '<span class="spacer"></span><span class="count"><b>' + rows.length + '</b> shown of ' + c.total + '</span>' +
      '</section>' +
      '<table class="plain"><thead><tr><th>Protocol</th><th>Status</th><th>Why</th><th class="num">TVL</th></tr></thead><tbody>' + body + '</tbody></table>';
  }

  function modelHtml() {
    var body = DATA.multiples.map(function (m) {
      return '<tr><td>' + esc(m.category) + '</td><td class="num">' + m.peers + '</td><td class="num">' + m.median.toFixed(3) + '</td><td class="num"><b>' + m.used.toFixed(3) + '</b></td></tr>';
    }).join('');
    var h = DATA.held_out;
    var folds = h.folds.map(function (f, i) {
      return '<tr><td>Fold ' + (i + 1) + ' (' + f.train + ' fit → ' + f.test + ' tested)</td><td class="num">' + f.median_log_error_full.toFixed(3) + '</td><td class="num">' + f.median_log_error_multiple_only.toFixed(3) + '</td><td class="num">' + Math.round(f.within_2x_full * 100) + '%</td><td class="num">' + Math.round(f.within_2x_multiple_only * 100) + '%</td></tr>';
    }).join('');
    var oddsRows = DATA.odds.byCategory.slice(0, 12).map(function (o) {
      return '<tr><td>' + esc(o.category) + '</td><td class="num">' + o.listed + '</td><td class="num">' + o.with_token + '</td><td class="num"><b>' + pctPlain(o.odds) + '</b></td></tr>';
    }).join('');
    var checkRows = DATA.checks.map(function (c) {
      return '<tr><td>' + (c.pass ? '✓' : '✗') + ' ' + esc(c.name) + '</td><td>' + esc(c.detail) + '</td></tr>';
    }).join('');
    return stripHtml() + tabsHtml() +
      '<article class="detail"><h2>The value model</h2>' +
      '<p>Implied value = <b>TVL × peer multiple × momentum × maturity</b>. The peer multiple is learned from the snapshot itself: for every protocol whose token trades, take market cap ÷ TVL, group by category, and use the median — shrunk toward the global median (' + meta.global_multiple.toFixed(3) + ') by six phantom peers so a thin category cannot dominate, and held between 0.02 and 1.5. Momentum is 1 + (7-day TVL change, clamped to ±40%) × 0.9. Maturity runs from 0.75 to 1.25 across the first three years a protocol has run with no token (180 days assumed when no listing date is recorded). No protocol name appears anywhere in the model: rename every protocol in the snapshot and the ranking is unchanged.</p>' +
      '<p>A protocol joins the board when it records no token (both token identifiers null) and is not a wrapped, staked or bridged product of one that trades: its category is not Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC or CEX, its name carries no version suffix and no whole word wrapped, staked or staking, and it does not begin with an exchange\'s name. All ' + meta.watchlist + ' watchlist protocols qualify, and the board ranks every qualifier — ' + DATA.rows.length + ' in this snapshot, most of them below the $50M floor, because finding them early is the radar\'s job. The other ' + (DATA.coverage.total - DATA.rows.length) + ' protocols are accounted for on the Coverage tab, each with its reason.</p>' +
      '<h3 class="section">Held-out test — every term fitted and tested twice</h3>' +
      '<p>The 128 tokened peers with a recorded market cap are split in two by a rule that reads nothing but the slug (character-code parity), the multiples are fitted on one half and used to predict the other half\'s market cap, then the halves swap. Error is the median absolute log error — 1.0 means the typical prediction is off by a factor of about 2.7×. Read it plainly: the model ranks, it does not price — the full formula beats the multiple alone on both folds and on the two-fold mean (' + h.mean_log_error_full + ' vs ' + h.mean_log_error_multiple_only + '), but only about a fifth of predictions land within 2× of the real cap, and the within-2× rate is essentially tied. The terms stay because the bounty asks the value to follow TVL, seven-day growth and tokenless tenure — and because they help on both folds, if only by a hair on the first, not because they predict prices.</p>' +
      '<table class="plain"><thead><tr><th>Fold</th><th class="num">Log error, full formula</th><th class="num">Log error, multiple only</th><th class="num">Within 2×, full</th><th class="num">Within 2×, multiple only</th></tr></thead><tbody>' + folds + '</tbody></table>' +
      '<h3 class="section">Token odds — the peers\' own record</h3>' +
      '<p>Among protocols listed at least two years, ' + pctPlain(DATA.odds.global.odds) + ' record a token (' + DATA.odds.global.with_token + ' of ' + DATA.odds.global.listed + '). A candidate\'s odds are its category\'s share when that category has at least ten such peers, else this global share. Largest categories:</p>' +
      '<table class="plain"><thead><tr><th>Category</th><th class="num">Listed 2+ yrs</th><th class="num">With token</th><th class="num">Odds</th></tr></thead><tbody>' + oddsRows + '</tbody></table>' +
      '<h3 class="section">Peer multiples derived from this snapshot</h3>' +
      '<table class="plain"><thead><tr><th>Category</th><th class="num">Trading peers</th><th class="num">Median cap / TVL</th><th class="num">Multiple used</th></tr></thead><tbody>' + body + '</tbody></table>' +
      '<h3 class="section">Self-checks — ' + meta.checks_passed + '/' + meta.checks_total + ' pass</h3>' +
      '<table class="plain"><thead><tr><th>Check</th><th>Detail</th></tr></thead><tbody>' + checkRows + '</tbody></table></article>';
  }

  function render() {
    var row = state.slug ? DATA.rows.find(function (r) { return r.slug === state.slug; }) : null;
    if (row) app.innerHTML = detailHtml(row);
    else if (state.tab === 'live') app.innerHTML = liveHtml();
    else if (state.tab === 'coverage') app.innerHTML = coverageHtml();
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
    var goto = document.getElementById('goto-coverage');
    if (goto) goto.addEventListener('click', function () { state.tab = 'coverage'; render(); window.scrollTo(0, 0); });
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
    var cov = document.getElementById('cov');
    if (cov) cov.addEventListener('change', function () { state.cov = cov.value; render(); });
    var covq = document.getElementById('covq');
    if (covq) covq.addEventListener('input', function () { state.covq = covq.value; var pos = covq.selectionStart; render(); var nq = document.getElementById('covq'); nq.focus(); nq.setSelectionRange(pos, pos); });
  }

  render();
})();
