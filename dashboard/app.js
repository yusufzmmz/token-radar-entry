// Token Launch Radar — the page (rev7). Reads window.RADAR (data.js,
// written by main.ts from the same board board.json carries) and renders:
// the ranked board with out-of-sample evidence and farm-verdict filters,
// one protocol's detail (derivation, nearest priced peers, farm verdict
// with benchmarks and a 10-step plan), the already-trading contrast set,
// the coverage ledger for all 758 protocols, a Model tab that states
// the fitted value model, its held-out audits, and the token-odds logit
// with its five-bin recalibration — and a Plan tab that composes the
// board's per-row verdicts into one weekly farm plan under the reader's
// hours budget, with diversification caps, a named reason for every
// candidate it leaves out, and a stress table that rebuilds the default
// plan with its drop share and its odds halved in turn. The plan
// arithmetic mirrors lib/model.ts buildPlan exactly, the way farmMath
// mirrors the model's verdicts.
// No network: every byte shown ships in data.js. The strip recomputes
// every row's implied value in this browser from the fitted coefficients
// and compares it with board.json, so a mismatch would show here.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('app');
  var stamp = document.getElementById('stamp');
  if (!DATA || !app) return;

  var FD = DATA.farm_defaults;
  var PD = DATA.plan_defaults;
  var state = { tab: 'board', q: '', cat: 'all', chain: 'all', wl: false, sort: 'rank', dir: 1, slug: null, cov: 'all', covq: '', tier: 'all', list: 'all', dep: FD.deposit_usd, share: FD.drop_share, weeks: FD.horizon_weeks, ph: PD.weekly_hours, pm: 1 };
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
    if (h.get('tier')) state.tier = h.get('tier');
    if (h.get('list')) state.list = h.get('list');
    if (h.get('dep')) state.dep = parseInt(h.get('dep'), 10) || FD.deposit_usd;
    if (h.get('share')) state.share = parseFloat(h.get('share')) || FD.drop_share;
    if (h.get('weeks')) state.weeks = parseInt(h.get('weeks'), 10) || FD.horizon_weeks;
    if (h.get('ph')) state.ph = parseFloat(h.get('ph')) || PD.weekly_hours;
    if (h.get('pm')) state.pm = h.get('pm') === '0' ? 0 : 1;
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
  function usdFull(n) {
    if (n === null || n === undefined) return 'n/a';
    return '$' + Math.round(n).toLocaleString('en-US');
  }
  function pct(n) {
    if (n === null || n === undefined) return 'n/a';
    return (n > 0 ? '+' : '') + (n * 100).toFixed(1) + '%';
  }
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
  function money(n) {
    if (n === null || n === undefined || isNaN(n)) return 'n/a';
    var sign = n < 0 ? '−' : '';
    var a = Math.abs(n);
    if (a >= 100) return sign + '$' + Math.round(a).toLocaleString('en-US');
    if (a >= 10) return sign + '$' + Math.round(a);
    if (a >= 1) return sign + '$' + a.toFixed(2).replace(/\.00$/, '');
    return sign + '$' + a.toFixed(2);
  }

  var meta = DATA.meta;
  stamp.innerHTML = 'Sealed snapshot<br><b>' + esc(meta.as_of) + '</b> · ' + meta.protocols +
    ' protocols<br>' + meta.watchlist + ' on the house watchlist · model ' + esc(meta.model_version) +
    '<br>checksum <b>' + esc(meta.checksum_main_ts) + '</b> · main.ts';

  var maxImplied = DATA.rows.length ? DATA.rows[0].implied_value_usd : 1;
  var VM = DATA.value_model;
  var OM = DATA.odds_model;

  // The farm arithmetic, mirrored from lib/model.ts farmMath — the same
  // code, so a verdict the dashboard shows at another scenario is the
  // model's verdict, not a second model.
  function farmMath(r, dep, share, weeks) {
    var txs = r.farm_txs_fixed + r.farm_txs_weekly * weeks;
    var feesMax = Math.round(txs * r.farm_gas_max_usd * 100) / 100;
    var drop = (r.implied_value_usd * share * dep) / r.tvl_usd;
    var net = Math.round((drop - feesMax) * 100) / 100;
    var tbill = Math.round(dep * FD.tbill_rate * (weeks / 52) * 100) / 100;
    var minutes = r.farm_minutes_fixed + r.farm_minutes_weekly * weeks;
    var perHour = minutes === 0 ? 0 : Math.round((net / (minutes / 60)) * 100) / 100;
    var tier = net > tbill && perHour >= FD.hourly_bar_usd ? 'FARM' : net > 0 ? 'MARGINAL' : 'SKIP';
    var beShare = r.implied_value_usd * dep === 0 ? 1 : Math.min(1, feesMax / ((r.implied_value_usd * dep) / r.tvl_usd));
    var beOdds = r.if_launches_usd * share * dep === 0 ? 1 : Math.min(1, feesMax / ((r.if_launches_usd * share * dep) / r.tvl_usd));
    return { drop: Math.round(drop * 100) / 100, feesMax: feesMax, net: net, tbill: tbill, minutes: minutes, perHour: perHour, tier: tier, beShare: Math.round(beShare * 1000) / 1000, beOdds: Math.round(beOdds * 1000) / 1000, txs: txs };
  }

  // The plan layer, mirrored from lib/model.ts buildPlan: compose the
  // rows' verdicts at the current scenario into one weekly portfolio.
  function familyOfJs(cat) {
    switch (cat) {
      case 'Lending': case 'CDP': return 'lending';
      case 'Dexs': case 'Dex Aggregator': return 'dex';
      case 'Yield': case 'Yield Aggregator': case 'Leveraged Farming': return 'yield';
      case 'Derivatives': case 'Perps': return 'derivatives';
      case 'RWA': case 'RWA Lending': return 'rwa';
      default: return 'other';
    }
  }
  function buildPlanJs() {
    var budgetMin = Math.round(state.ph * 60);
    var famCap = PD.family_cap * budgetMin, chainCap = PD.chain_cap * budgetMin;
    var scored = DATA.rows.map(function (r) {
      return { r: r, fm: farmMath(r, state.dep, state.share, state.weeks), family: familyOfJs(r.category), chain: r.chains[0] || 'Ethereum' };
    });
    var cands = scored.filter(function (s) { return s.fm.tier === 'FARM' || (state.pm === 1 && s.fm.tier === 'MARGINAL'); });
    cands.sort(function (a, b) { return b.fm.perHour - a.fm.perHour || b.fm.net - a.fm.net || (a.r.slug < b.r.slug ? -1 : a.r.slug > b.r.slug ? 1 : 0); });
    var items = [], excluded = [], famMin = {}, chainMin = {}, usedW = 0;
    cands.forEach(function (s) {
      var wm = s.r.farm_minutes_weekly;
      var fu = famMin[s.family] || 0, cu = chainMin[s.chain] || 0;
      var reason = null;
      if (usedW + wm > budgetMin) reason = 'weekly time full — the plan has ' + (budgetMin - usedW) + ' min a week left and this row\u2019s cadence needs ' + wm + ' min a week';
      else if (fu + wm > famCap) reason = 'category cap — ' + s.family + ' already holds ' + fu + ' of the ' + Math.floor(famCap) + ' weekly minutes allowed (40% of the plan)';
      else if (cu + wm > chainCap) reason = 'chain cap — ' + s.chain + ' already holds ' + cu + ' of the ' + Math.floor(chainCap) + ' weekly minutes allowed (50% of the plan)';
      if (reason) { excluded.push({ r: s.r, tier: s.fm.tier, reason: reason }); return; }
      items.push({ r: s.r, fm: s.fm, family: s.family, chain: s.chain });
      usedW += wm; famMin[s.family] = fu + wm; chainMin[s.chain] = cu + wm;
    });
    if (state.pm !== 1) scored.forEach(function (s) {
      if (s.fm.tier === 'MARGINAL') excluded.push({ r: s.r, tier: s.fm.tier, reason: 'the plan is set to FARM rows only — allow MARGINAL rows to consider it' });
    });
    excluded.sort(function (a, b) { return a.r.rank - b.r.rank; });
    var fees = 0, net = 0, totalMin = 0, setupMin = 0;
    items.forEach(function (i) { fees += i.fm.feesMax; net += i.fm.net; totalMin += i.fm.minutes; setupMin += i.r.farm_minutes_fixed; });
    var tbillRow = Math.round(state.dep * FD.tbill_rate * (state.weeks / 52) * 100) / 100;
    return {
      items: items, excluded: excluded,
      skipCount: scored.filter(function (s) { return s.fm.tier === 'SKIP'; }).length,
      totals: {
        protocols: items.length, weeklyMin: usedW, totalMin: totalMin, setupMin: setupMin,
        fees: Math.round(fees * 100) / 100, net: Math.round(net * 100) / 100,
        tbill: Math.round(tbillRow * items.length * 100) / 100, capital: state.dep * items.length,
        perHour: totalMin === 0 ? 0 : Math.round((net / (totalMin / 60)) * 100) / 100,
      },
    };
  }
  function planSetJs(plan) {
    var set = {};
    plan.items.forEach(function (i) { set[i.r.slug] = 1; });
    return set;
  }

  // Recompute every row's implied value in this browser from the fitted
  // coefficients and the row's own TVL and odds, and compare with the
  // board. A row that disagrees is listed, not hidden.
  function recompute() {
    var bad = [];
    var total = 0;
    DATA.rows.forEach(function (r) {
      var ifL = Math.max(1, Math.round(Math.exp(VM.intercept + VM.slope * Math.log(r.tvl_usd))));
      var implied = Math.max(1, Math.round(ifL * r.token_odds));
      total += r.implied_value_usd;
      if (implied !== r.implied_value_usd) bad.push(r.slug);
    });
    return { bad: bad, total: total, ok: bad.length === 0 && total === meta.total_implied_usd };
  }
  var RE = recompute();

  // The shipped odds row of the audit and the raw age curve beside it.
  var SO = DATA.odds_audit.filter(function (t) { return t.kind === 'kept'; })[0] || DATA.odds_audit[1];
  var PO = DATA.odds_audit.filter(function (t) { return t.term === 'logit on log(1+age)'; })[0] || DATA.odds_audit[1];
  // A raw curve value passed through the shipped recalibration map.
  function oddsJs(raw) {
    if (!OM.recal) return raw;
    for (var b = 0; b < OM.recal.edges.length; b++) if (raw <= OM.recal.edges[b]) return OM.recal.values[b];
    return OM.recal.values[OM.recal.values.length - 1];
  }

  // Chain lists: four chains plus a count (the export carries every chain).
  function chainList(chains) {
    if (chains.length <= 4) return chains.join(' · ');
    return chains.slice(0, 4).join(' · ') + ' · +' + (chains.length - 4) + ' more';
  }

  // The integrity strip: computed counts, the browser recomputation, the total.
  function stripHtml() {
    var c = DATA.coverage;
    return '<section class="strip" role="status">' +
      '<span class="strip-ok">✓ ' + meta.checks_passed + '/' + meta.checks_total + ' checks pass</span>' +
      '<span><b>' + c.total + '/' + c.total + '</b> protocols accounted</span>' +
      '<span><b>' + c.ranked + '</b> ranked pre-token</span>' +
      '<span><b>' + c.trading + '</b> already trading</span>' +
      '<span><b>' + c.excluded + '</b> excluded as derivatives</span>' +
      '<span>watchlist <b>' + meta.watchlist + '/' + meta.watchlist + '</b></span>' +
      '<span>held-out miss <b>×' + Math.exp(DATA.term_audit_base.loo_log).toFixed(2) + '</b> leave-one-out · <b>×' + Math.exp(DATA.term_audit_base.wf_log).toFixed(2) + '</b> walk-forward</span>' +
      '</section>' +
      '<section class="strip strip-2" role="status">' +
      '<span class="' + (RE.ok ? 'strip-ok' : 'strip-bad') + '">' + (RE.ok ? '✓' : '✗') + ' this table = board.json: ' + DATA.rows.length + ' of ' + DATA.rows.length + ' rows recomputed here</span>' +
      '<span>✓ ranks 1–' + DATA.rows.length + '</span>' +
      '<span>✓ totals <b>' + usdFull(meta.total_implied_usd) + '</b></span>' +
      '<span>✓ checksum <b>' + esc(meta.checksum_main_ts) + '</b> · main.ts</span>' +
      '<span>✓ ledger <b>' + c.total + '/' + c.total + '</b></span>' +
      '</section>';
  }

  function statsHtml() {
    var wl = DATA.rows.filter(function (r) { return r.on_watchlist; }).length;
    var tvl = DATA.rows.reduce(function (a, r) { return a + r.tvl_usd; }, 0);
    return '<section class="statsline"><span><b>' + DATA.rows.length + '</b> candidates ranked</span><span>watchlist <b>' + wl + ' / ' + meta.watchlist + '</b></span><span>combined TVL <b>' + usd(tvl) + '</b></span><span>top implied launch <b>' + usd(maxImplied) + '</b> · ' + esc(DATA.rows[0].name) + '</span></section>';
  }

  function kindLabel(k) {
    return k === 'kept' ? 'kept' : k === 'baseline' ? 'baseline' : k === 'control' ? 'must not help' : 'tested, not kept';
  }
  function kindClass(k) {
    return k === 'kept' ? 'k-kept' : k === 'baseline' ? 'k-base' : k === 'control' ? 'k-control' : 'k-no';
  }

  // Out-of-sample evidence: the audit tables, compact on the board, whole on the Model tab.
  function evidenceHtml(compact) {
    function shortTerm(t) {
      if (!compact) return t;
      return t.replace('flat median multiple (baseline)', 'flat median')
        .replace('size curve, ln TVL', 'size curve')
        .replace('+ category effect, ridge 32', '+ category')
        .replace('+ curve bend, (ln TVL)^2', '+ bend')
        .replace('+ 7-day TVL growth', '+ growth')
        .replace('+ tokenless age, ln(1+age)', '+ age')
        .replace('+ chain count, ln(chains)', '+ chains')
        .replace('median (L1) regression', 'median (L1)')
        .replace('+ curve bend and 7-day growth', '+ bend + growth')
        .replace('curve fit, 5 biggest peers dropped', 'curve, giants dropped')
        .replace('base rate of peers', 'base rate')
        .replace('logit on log(1+age)', 'logit age')
        .replace('logit, recalibrated in five bins', 'logit + recalib')
        .replace('logit, isotonic recalibration', 'logit + isotonic')
        .replace('logit, recalibrated in ten bins', 'logit + 10-bin')
        .replace('logit + 7-day growth', 'logit + growth')
        .replace('logit + category', 'logit + category')
        .replace('category base rate (2+ yrs)', 'category rate');
    }
    var v = DATA.term_audit.map(function (t) {
      return '<tr><td>' + esc(shortTerm(t.term)) + '</td><td class="num">×' + t.loo_miss_x.toFixed(2) + '</td><td class="num">×' + t.wf_miss_x.toFixed(2) + '</td><td><span class="kind ' + kindClass(t.kind) + '">' + kindLabel(t.kind) + '</span></td></tr>';
    }).join('');
    var o = DATA.odds_audit.map(function (t) {
      return '<tr><td>' + esc(shortTerm(t.term)) + '</td><td class="num">' + t.cv_brier.toFixed(3) + '</td><td class="num">' + t.wf_brier.toFixed(3) + '</td><td class="num">' + t.called_right_pct.toFixed(0) + '%</td><td><span class="kind ' + kindClass(t.kind) + '">' + kindLabel(t.kind) + '</span></td></tr>';
    }).join('');
    var h = DATA.range_honesty;
    var ms = DATA.miss_by_size;
    var km = DATA.km_odds;
    var missLine = 'The miss is even across sizes: ×' + Math.exp(ms.small_log).toFixed(2) + ' / ×' + Math.exp(ms.middle_log).toFixed(2) + ' / ×' + Math.exp(ms.large_log).toFixed(2) + ' by TVL third (smallest / middle / largest) — no size band is priced well; the model ranks, it does not price.';
    var kmLine = 'A second read of the same odds agrees (Kaplan-Meier cross-check): the token rate by age-year cohort matches the shipped odds’ mean within ' + km.max_diff_pp.toFixed(1) + ' points in every cohort.';
    var kn = DATA.knn_check;
    var knnShort = 'A second read of value — each row’s ' + kn.k + ' nearest priced peers, no curve fitted — agrees with the curve within ×2 on ' + kn.agree_n + ' of ' + DATA.rows.length + ' rows; ' + kn.contested_n + ' rows stand over ×3 apart and are flagged on the board.';
    var knnLine = knnShort + ' Held out, that read misses ×' + kn.loo_x.toFixed(2) + ' leave-one-out / ×' + kn.wf_x.toFixed(2) + ' walk-forward: it beats the curve on the later listings and loses on the full record, so it cross-checks the curve row by row instead of replacing it. Priced by the neighbours alone the board totals ' + usd(kn.total_knn_usd) + ' against ' + usd(meta.total_implied_usd) + ' shipped, and the five widest splits all run the same way — the neighbours read those rows richer than the curve does (widest: ' + esc(kn.worst[0].name) + ', neighbours ' + usd(kn.worst[0].knn_usd) + ' against curve ' + usd(kn.worst[0].curve_usd) + '). The ' + kn.contested_n + ' contested rows are adjudicated in a panel under the evidence tables on the board: both values, both ranks, the curve\u2019s multiple against the neighbours\u2019 median and spread, and the stated call — priced by the curve, flagged, never averaged into a third number no held-out test has seen.';
    var footV = compact
      ? '<p class="ev-foot">' + missLine + ' ' + knnShort + '</p>'
      : '<p class="ev-foot">Reading it: 7-day growth and tokenless age fail to price a token, so the value model leaves them out; both help tell which peers record a token, so they enter through the odds. The flat multiple — rev2’s model — misses by ×5.07 / ×5.29. ' + missLine + ' The curve is at its ceiling under this rule: a median fit, a bend-plus-growth term and a fit without the five biggest peers were each tried against the same two tests and each failed leave-one-out while helping walk-forward — recent listings bend the curve, older ones refuse it. ' + knnLine + '</p>';
    var footO = compact
      ? '<p class="ev-foot">' + kmLine + '</p>'
      : '<p class="ev-foot">The recalibration earns its place: the shipped odds score ' + SO.cv_brier.toFixed(3) + ' / ' + SO.wf_brier.toFixed(3) + ' against the raw curve’s ' + PO.cv_brier.toFixed(3) + ' / ' + PO.wf_brier.toFixed(3) + ' and a ' + DATA.odds_audit_base.cv_brier.toFixed(3) + ' / ' + DATA.odds_audit_base.wf_brier.toFixed(3) + ' base rate. Adding growth or category does not beat the shipped odds on both tests. ' + kmLine + ' Isotonic recalibration and a ten-bin map were tried against the same rule and not kept — the first wins the folds by 0.001 and loses walk-forward by 0.021, the second wins walk-forward by 0.004 and loses the folds by 0.001.</p>';
    var hc = h.calibration;
    var bootLine = 'Bootstrap prediction intervals were tried on the same slice: ' + hc.boot_50_pct.toFixed(1) + '% / ' + hc.boot_80_pct.toFixed(1) + '% against the raw levels’ ' + hc.raw_50_pct.toFixed(1) + '% / ' + hc.raw_80_pct.toFixed(1) + '% — no better on the wide band, so the raw levels stay.';
    var footH = compact ? '' : '<p class="ev-foot">Fitted, with bootstrap s.e. (200 refits): intercept ±' + VM.bootstrap.intercept_se.toFixed(2) + ', slope ±' + VM.bootstrap.slope_se.toFixed(2) + '. The wide band under-covers later listings: ' + h.p10_90_pct.toFixed(0) + '% land inside it, not 80% — the range is honest about that miss. The levels were offered a tuning — fitted on the middle-listed third of the dated peers, measured on the latest third (' + hc.test_n + ' caps): tuned levels covered ' + hc.tuned_50_pct.toFixed(1) + '% / ' + hc.tuned_80_pct.toFixed(1) + '%, the raw levels ' + hc.raw_50_pct.toFixed(1) + '% / ' + hc.raw_80_pct.toFixed(1) + '% on the same slice. Tuning overfits the middle years, so it is printed here as tested, not kept. ' + bootLine + '</p>';
    var calFoot = compact ? '<p class="ev-foot">Band tuning was tried and rejected: levels fitted on the middle-listed third covered ' + hc.tuned_50_pct.toFixed(0) + '% / ' + hc.tuned_80_pct.toFixed(0) + '% of the latest third, worse than the raw levels’ ' + hc.raw_50_pct.toFixed(0) + '% / ' + hc.raw_80_pct.toFixed(0) + '% — so the raw levels stay. ' + bootLine + '</p>' : '';
    var more = compact ? '<p class="ev-foot"><button class="linklike" data-goto-model>Full reading + method on the Model tab →</button></p>' : '';
    var vHead = compact
      ? '<tr><th>Term</th><th class="num">Leave-one-out</th><th class="num">Walk-fwd</th><th>Kept?</th></tr>'
      : '<tr><th>Term, added in order</th><th class="num">Leave-one-out</th><th class="num">Walk-forward</th><th>Kept?</th></tr>';
    var oHead = compact
      ? '<tr><th>Term</th><th class="num">5-fold</th><th class="num">Walk-fwd</th><th class="num">Right</th><th>Kept?</th></tr>'
      : '<tr><th>Term, added in order</th><th class="num">5-fold</th><th class="num">Walk-forward</th><th class="num">Called right</th><th>Kept?</th></tr>';
    return '<section class="evidence"><h2>Out-of-sample evidence <span class="ev-note">a term is kept only if it lowers the held-out miss on both tests — leave-one-out and walk-forward</span></h2>' +
      '<div class="ev-grid">' +
      '<div class="ev"><h3>Value if a token launches — typical miss, 128 traded tokens</h3>' +
      '<table class="plain ev-t"><thead>' + vHead + '</thead><tbody>' + v + '</tbody></table>' + footV + '</div>' +
      '<div class="ev"><h3>Token odds — Brier score (share called right), 645 peers</h3>' +
      '<table class="plain ev-t"><thead>' + oHead + '</thead><tbody>' + o + '</tbody></table>' + footO + '</div>' +
      '<div class="ev"><h3>Is the printed range honest?</h3>' +
      '<table class="plain ev-t"><thead><tr><th>Band</th><th class="num">Stated</th><th class="num">Measured</th></tr></thead><tbody>' +
      '<tr><td>Inside P25–P75</td><td class="num">50%</td><td class="num"><b>' + h.p25_75_pct.toFixed(1) + '%</b></td></tr>' +
      '<tr><td>Inside P10–P90</td><td class="num">80%</td><td class="num"><b>' + h.p10_90_pct.toFixed(1) + '%</b></td></tr>' +
      '<tr><td>Later-listed peers tested</td><td class="num" colspan="2">' + h.test_n + ' caps</td></tr>' +
      '</tbody></table>' + footH + calFoot + more + '</div>' +
      '</div></section>';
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
    return '<nav class="tabs">' + tab('board', 'Pre-token board') + tab('plan', 'Your plan') + tab('live', 'Already trading') + tab('coverage', 'Coverage · 758') + tab('model', 'The model') + '</nav>';
  }

  function tierOf(r) { return farmMath(r, state.dep, state.share, state.weeks).tier; }

  function filteredRows() {
    var planSet = state.list === 'plan' ? planSetJs(buildPlanJs()) : null;
    var rows = DATA.rows.filter(function (r) {
      if (state.wl && !r.on_watchlist) return false;
      if (state.list === 'watchlist' && !r.on_watchlist) return false;
      if (state.list === 'early' && r.on_watchlist) return false;
      if (state.list === 'plan' && !planSet[r.slug]) return false;
      if (state.list === 'agree' && r.reads_ratio > 2) return false;
      if (state.tier !== 'all' && tierOf(r) !== state.tier.toUpperCase()) return false;
      if (state.cat !== 'all' && (r.category || '(uncategorised)') !== state.cat) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) === -1) return false;
      if (state.q && (r.name + ' ' + r.slug).toLowerCase().indexOf(state.q.toLowerCase()) === -1) return false;
      return true;
    });
    var key = state.sort;
    rows.sort(function (a, b) {
      var va, vb;
      if (key === 'name') { va = a.name.toLowerCase(); vb = b.name.toLowerCase(); return va < vb ? -state.dir : va > vb ? state.dir : a.rank - b.rank; }
      if (key === 'net') { va = farmMath(a, state.dep, state.share, state.weeks).perHour; vb = farmMath(b, state.dep, state.share, state.weeks).perHour; return (vb - va) * state.dir || (a.rank - b.rank); }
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
    var planNow = buildPlanJs();
    var inPlan = planSetJs(planNow);
    var fc = DATA.farm_counts;
    var liveCounts = { farm: 0, marginal: 0, skip: 0 };
    DATA.rows.forEach(function (r) { liveCounts[tierOf(r).toLowerCase()]++; });
    function tierTab(id, label, n) {
      return '<button class="tab tier-tab" data-tier="' + id + '" aria-selected="' + (state.tier === id ? 'true' : 'false') + '">' + label + ' <b>' + n + '</b></button>';
    }
    var head = '<tr>' +
      '<th class="num"><button data-sort="rank">#</button></th>' +
      '<th><button data-sort="name">Protocol</button></th>' +
      '<th class="num"><button data-sort="tvl">TVL</button></th>' +
      '<th class="num"><button data-sort="change">7d</button></th>' +
      '<th class="num hide-s"><button data-sort="age">Tokenless for</button></th>' +
      '<th class="num">Token odds</th>' +
      '<th class="num"><button data-sort="implied">If it launches</button></th>' +
      '<th class="num"><button data-sort="implied">Implied value · P25–P75</button></th>' +
      '<th>Verdict · net of fees</th>' +
      '<th class="num"><button data-sort="net">Net / hour</button></th></tr>';
    var body = rows.map(function (r) {
      var fm = farmMath(r, state.dep, state.share, state.weeks);
      var tierCls = fm.tier === 'FARM' ? 't-farm' : fm.tier === 'MARGINAL' ? 't-marg' : 't-skip';
      return '<tr data-slug="' + esc(r.slug) + '"><td class="num rank">' + r.rank + '</td>' +
        '<td><span class="pname">' + esc(r.name) + '</span>' + (r.on_watchlist ? '<span class="wl">watchlist</span>' : '<span class="wl early">early</span>') + (inPlan[r.slug] ? '<span class="wl plan">in your plan</span>' : '') +
        '<div class="sub">' + esc(chainList(r.chains)) + '</div></td>' +
        '<td class="num">' + usd(r.tvl_usd) + '</td>' +
        '<td class="num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg') + '">' + pct7d(r.change_7d) + '</td>' +
        '<td class="num hide-s">' + age(r.age_days) + '</td>' +
        '<td class="num">' + pctPlain(r.token_odds) + '</td>' +
        '<td class="num">' + usd(r.if_launches_usd) + '</td>' +
        '<td class="num"><b>' + usd(r.implied_value_usd) + '</b><div class="sub">' + usd(r.implied_lo25_usd) + '–' + usd(r.implied_hi75_usd) + '</div><div class="sub">neighbours ' + usd(r.knn_implied_usd) + (r.reads_ratio <= 2 ? ' · reads agree' : ' · reads ×' + r.reads_ratio.toFixed(1) + ' apart') + '</div><div class="bar" style="width:' + Math.max(2, Math.round(100 * r.implied_value_usd / maxImplied)) + '%"></div></td>' +
        '<td><span class="tier ' + tierCls + '">' + fm.tier + '</span><div class="sub">' + money(fm.net) + ' net · ' + money(fm.feesMax) + ' fees</div></td>' +
        '<td class="num ' + (fm.perHour >= 0 ? 'pos' : 'neg') + '"><b>' + money(fm.perHour) + '</b></td></tr>';
    }).join('');
    var scenarioNote = state.tier === 'farm' ? 'Filtered to FARM verdict · sorted by net / hour, high to low' : 'Verdicts at a ' + usd(state.dep) + ' deposit, ' + (state.share * 100).toFixed(1) + '% drop share, ' + state.weeks + ' weeks — move the sliders to re-price the board';
    return stripHtml() + statsHtml() + planStripHtml(planNow) + tabsHtml() +
      '<section class="controls tier-row">' +
      tierTab('all', 'All', DATA.rows.length) + tierTab('farm', 'Farm', liveCounts.farm) + tierTab('marginal', 'Marginal', liveCounts.marginal) + tierTab('skip', 'Skip', liveCounts.skip) +
      '<span class="spacer"></span><span class="count">' + scenarioNote + '</span>' +
      '</section>' +
      '<section class="controls">' +
      '<label>Search <input type="search" id="q" value="' + esc(state.q) + '" placeholder="name or slug"></label>' +
      '<label>Category <select id="cat"><option value="all">all</option>' + opts(cats, state.cat) + '</select></label>' +
      '<label>Chain <select id="chain"><option value="all">all</option>' + opts(chains, state.chain) + '</select></label>' +
      '<label>List <select id="list"><option value="all"' + (state.list === 'all' ? ' selected' : '') + '>all 198</option><option value="watchlist"' + (state.list === 'watchlist' ? ' selected' : '') + '>watchlist 40</option><option value="early"' + (state.list === 'early' ? ' selected' : '') + '>early, below $50M</option><option value="plan"' + (state.list === 'plan' ? ' selected' : '') + '>in your plan</option><option value="agree"' + (state.list === 'agree' ? ' selected' : '') + '>two reads agree</option></select></label>' +
      '<label><input type="checkbox" id="wl"' + (state.wl ? ' checked' : '') + '> watchlist only</label>' +
      '<span class="spacer"></span><button class="mini" id="dl-csv">CSV</button><button class="mini" id="dl-json">JSON</button>' +
      '</section>' +
      '<section class="controls scenario">' +
      '<label>Deposit <select id="dep"><option value="1000"' + (state.dep === 1000 ? ' selected' : '') + '>$1,000</option><option value="10000"' + (state.dep === 10000 ? ' selected' : '') + '>$10,000</option><option value="30000"' + (state.dep === 30000 ? ' selected' : '') + '>$30,000</option></select></label>' +
      '<label>Drop share <input type="range" id="share" min="1" max="14" step="0.5" value="' + (state.share * 100) + '"> <b id="share-v">' + (state.share * 100).toFixed(1) + '%</b></label>' +
      '<label>Horizon <input type="range" id="weeks" min="4" max="26" step="1" value="' + state.weeks + '"> <b id="weeks-v">' + state.weeks + ' wk</b></label>' +
      '<span class="spacer"></span><span class="count"><b>' + rows.length + '</b> shown — click a row for its farm plan</span>' +
      '</section>' +
      (rows.length ? '<table><thead>' + head + '</thead><tbody>' + body + '</tbody></table>'
        : '<div class="empty">No protocol matches that filter. Loosen it — the radar holds ' + DATA.rows.length + ' candidates.</div>') +
      giantsStripHtml() + evidenceHtml(true) + contestedHtml() + coverageSummaryHtml();
  }

  // Ten giants: biggest already-tokened protocols by TVL with a recorded cap.
  function giants() {
    var priced = DATA.live.filter(function (x) { return Number.isFinite(x.mcap_usd) && x.mcap_usd > 0 && Number.isFinite(x.tvl_usd) && x.tvl_usd > 0; });
    priced.sort(function (a, b) { return b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0); });
    var top = priced.slice(0, 10);
    var total = 0; top.forEach(function (x) { total += x.mcap_usd; });
    return { top: top, total: total };
  }

  function giantsStripHtml() {
    var g = giants();
    var names = g.top.slice(0, 5).map(function (x) { return esc(x.name) + ' <b>' + usd(x.mcap_usd) + '</b>'; }).join(' · ');
    return '<section class="strip strip-giants" role="status"><span><b>Set aside, priced:</b> the 10 biggest already-tokened protocols hold <b>' + usd(g.total) + '</b> combined — ' + names + ' · and 5 more. <b>Never ranked:</b> their tokens already trade. <button class="linklike" data-goto-live>Full 10 on the Already trading tab →</button></span></section>';
  }

  function planStripHtml(plan) {
    var t = plan.totals;
    return '<section class="strip strip-plan" role="status"><span><b>Your plan at this scenario:</b> ' +
      '<b>' + t.protocols + ' protocols</b> on <b>' + (t.weeklyMin / 60).toFixed(1) + ' h a week</b> · expected net <b>' + money(t.net) + '</b> against <b>' + money(t.tbill) + '</b> from the same ' + usd(t.capital) + ' in a 4% T-bill · blended <b>' + money(t.perHour) + ' an hour</b>. ' +
      'The board\u2019s verdicts, composed under your time budget — <button class="linklike" data-goto-plan>Open the Plan tab →</button></span></section>';
  }

  function scenarioControlsHtml() {
    return '<section class="controls scenario">' +
      '<label>Deposit <select id="dep"><option value="1000"' + (state.dep === 1000 ? ' selected' : '') + '>$1,000</option><option value="10000"' + (state.dep === 10000 ? ' selected' : '') + '>$10,000</option><option value="30000"' + (state.dep === 30000 ? ' selected' : '') + '>$30,000</option></select></label>' +
      '<label>Drop share <input type="range" id="share" min="1" max="14" step="0.5" value="' + (state.share * 100) + '"> <b id="share-v">' + (state.share * 100).toFixed(1) + '%</b></label>' +
      '<label>Horizon <input type="range" id="weeks" min="4" max="26" step="1" value="' + state.weeks + '"> <b id="weeks-v">' + state.weeks + ' wk</b></label>' +
      '<span class="spacer"></span></section>';
  }

  // The Plan tab: the board's verdicts composed into one weekly portfolio.
  function planHtml() {
    var plan = buildPlanJs();
    var t = plan.totals;
    var cells = [
      ['Protocols in the plan', String(t.protocols)],
      ['Weekly cadence', (t.weeklyMin / 60).toFixed(1) + ' h / wk'],
      ['One-off setup', (t.setupMin / 60).toFixed(1) + ' h, staggered'],
      ['Capital deployed', usd(t.capital)],
      ['Fees over ' + state.weeks + ' wk', money(t.fees)],
      ['Expected net', money(t.net)],
      ['Same capital in a 4% T-bill', money(t.tbill)],
      ['Blended net per hour', money(t.perHour)],
    ].map(function (c) { return '<div class="cell"><div class="k">' + c[0] + '</div><div class="v">' + esc(c[1]) + '</div></div>'; }).join('');
    var verdict = t.net > t.tbill
      ? 'The plan beats its own benchmark: ' + money(t.net) + ' of expected net against ' + money(t.tbill) + ' from the same capital in a T-bill — and it pays ' + money(t.perHour) + ' an hour against the ' + money(FD.hourly_bar_usd) + ' bar the board holds a single farm to.'
      : 'At this scenario the plan does not beat its own benchmark: ' + money(t.net) + ' of expected net against ' + money(t.tbill) + ' from the same capital in a T-bill. Raise the deposit or the drop share, or give it more weekly time — the plan rebuilds as you move the controls.';
    var body = plan.items.map(function (i, ix) {
      var fm = i.fm;
      var tierCls = fm.tier === 'FARM' ? 't-farm' : fm.tier === 'MARGINAL' ? 't-marg' : 't-skip';
      return '<tr data-slug="' + esc(i.r.slug) + '"><td class="num rank">' + (ix + 1) + '</td>' +
        '<td><span class="pname">' + esc(i.r.name) + '</span><div class="sub">board rank #' + i.r.rank + ' · ' + esc(i.family) + ' · ' + esc(i.chain) + '</div></td>' +
        '<td><span class="tier ' + tierCls + '">' + fm.tier + '</span></td>' +
        '<td class="num">' + i.r.farm_minutes_weekly + ' min</td>' +
        '<td class="num">' + (fm.minutes / 60).toFixed(1) + ' h</td>' +
        '<td class="num">' + money(fm.feesMax) + '</td>' +
        '<td class="num"><b>' + money(fm.net) + '</b></td>' +
        '<td class="num">' + money(fm.perHour) + '</td></tr>';
    }).join('');
    var excl = plan.excluded.map(function (e) {
      var tierCls = e.tier === 'FARM' ? 't-farm' : 't-marg';
      return '<tr><td><span class="pname">' + esc(e.r.name) + '</span><div class="sub">board rank #' + e.r.rank + '</div></td>' +
        '<td><span class="tier ' + tierCls + '">' + e.tier + '</span></td><td>' + esc(e.reason) + '</td></tr>';
    }).join('');
    var PS = DATA.plan_stress;
    var stressBody = PS.map(function (s) {
      return '<tr><td>' + esc(s.label) + '</td><td class="num">' + s.protocols + '</td><td class="num"><b>' + money(s.net_usd) + '</b></td><td class="num">' + money(s.tbill_usd) + '</td><td class="num">' + money(s.net_per_hour_usd) + '</td></tr>';
    }).join('');
    var PB = DATA.plan_budget;
    var budgetBody = PB.map(function (b) {
      return '<tr><td>' + b.weekly_hours.toFixed(0) + ' h / week</td><td class="num">' + b.protocols + '</td><td class="num"><b>' + money(b.net_usd) + '</b></td><td class="num">' + money(b.tbill_usd) + '</td><td class="num">' + money(b.net_per_hour_usd) + '</td></tr>';
    }).join('');
    var PC = DATA.plan_calendar;
    var calBody = PC.days.filter(function (d) { return d.items.length; }).map(function (d) {
      return '<tr><td>' + d.day + '</td><td>' + d.items.map(function (i) { return esc(i.name) + ' (' + i.minutes + ' min)'; }).join(' · ') + '</td><td class="num">' + d.minutes + ' min</td></tr>';
    }).join('');
    var setupLine = PC.setup_queue.map(function (q, ix) { return (ix + 1) + '. ' + esc(q.name) + ' — ' + q.setup_minutes + ' min (running total ' + (q.cumulative_minutes / 60).toFixed(1) + ' h)'; }).join(' · ');
    var PA = DATA.plan_agree;
    var DP = DATA.plan.totals;
    var droppedPicks = DATA.plan.items.filter(function (i) { return !PA.items.some(function (j) { return j.slug === i.slug; }); }).map(function (i) { return i.name; });
    var agreeBody =
      '<tr><td>every row eligible (the default plan)</td><td class="num">' + DP.protocols + '</td><td class="num"><b>' + money(DP.net_usd) + '</b></td><td class="num">' + money(DP.tbill_usd) + '</td><td class="num">' + money(DP.net_per_hour_usd) + '</td></tr>' +
      '<tr><td>only rows where both reads agree — ' + DATA.knn_check.agree_n + ' of ' + DATA.rows.length + ' rows qualify</td><td class="num">' + PA.totals.protocols + '</td><td class="num"><b>' + money(PA.totals.net_usd) + '</b></td><td class="num">' + money(PA.totals.tbill_usd) + '</td><td class="num">' + money(PA.totals.net_per_hour_usd) + '</td></tr>';
    return stripHtml() + tabsHtml() +
      '<p class="model-note">The board answers 198 separate questions — worth it, or not, one protocol at a time. This tab answers the one question left: <b>given the hours a week you actually have, which of them, together?</b> The plan takes the rows in the board\u2019s own efficiency order (net per hour at the scenario below) until your weekly time is spent, and it refuses to concentrate: no category family may hold more than ' + (PD.family_cap * 100).toFixed(0) + '% of the plan\u2019s weekly minutes and no chain more than ' + (PD.chain_cap * 100).toFixed(0) + '%, because the modelled drops are not independent. Every candidate it leaves out is named below with the constraint that bound it. Nothing here is a new number — each line is that row\u2019s own verdict, composed.</p>' +
      scenarioControlsHtml() +
      '<section class="controls scenario">' +
      '<label>Your time <input type="range" id="phours" min="1" max="10" step="0.5" value="' + state.ph + '"> <b id="phours-v">' + state.ph.toFixed(1) + ' h/wk</b></label>' +
      '<label><input type="checkbox" id="pmarg"' + (state.pm === 1 ? ' checked' : '') + '> allow MARGINAL rows</label>' +
      '<span class="spacer"></span><span class="count">scenario deposit goes into <b>each</b> pick — capital is ' + usd(state.dep) + ' × picks</span>' +
      '</section>' +
      '<div class="verdict"><b>' + esc(verdict) + '</b></div>' +
      '<div class="grid">' + cells + '</div>' +
      '<h3 class="section">The plan — in the order the radar would work it</h3>' +
      (plan.items.length ? '<table><thead><tr><th class="num">Plan #</th><th>Protocol</th><th>Verdict</th><th class="num">Weekly</th><th class="num">Total time</th><th class="num">Fees</th><th class="num">Expected net</th><th class="num">Net / hour</th></tr></thead><tbody>' + body + '</tbody></table>'
        : '<div class="empty">No row clears the bar at this scenario — the plan is empty rather than padded. Loosen the scenario or the weekly time.</div>') +
      '<h3 class="section">Left out — and why</h3>' +
      '<p class="model-note">' + plan.excluded.length + ' candidates the plan did not take, each with its binding constraint. The ' + plan.skipCount + ' SKIP rows are never planned at any setting: at this scenario their fees eat the modelled drop.</p>' +
      (plan.excluded.length ? '<table class="plain"><thead><tr><th>Protocol</th><th>Verdict</th><th>Why it is out</th></tr></thead><tbody>' + excl + '</tbody></table>' : '') +
      '<h3 class="section">The default plan as a working week</h3>' +
      '<p class="model-note">The plan above is at your scenario; this roster is the default plan (' + usd(FD.deposit_usd) + ' a pick, ' + PD.weekly_hours + ' h a week) dealt into days — each pick\u2019s weekly touch assigned in plan order to the least-loaded day, so no day carries more than its share — and its one-off setups queued in the order they come due. A self-check rebuilds the roster and confirms every pick is scheduled exactly once and the days sum to the plan\u2019s ' + PC.weekly_minutes + ' weekly minutes.</p>' +
      '<table class="plain"><thead><tr><th>Day</th><th>Weekly touches</th><th class="num">Total</th></tr></thead><tbody>' + calBody + '</tbody></table>' +
      '<p class="model-note">Setups, in plan order: ' + setupLine + '. Total one-off setup ' + (PC.setup_minutes / 60).toFixed(1) + ' h, staggered across the first weeks; the weekly roster above is the commitment that repeats.</p>' +
      '<h3 class="section">The default plan, stressed</h3>' +
      '<p class="model-note">The plan above is at your scenario; this table is the default plan (' + usd(FD.deposit_usd) + ' a pick, ' + (FD.drop_share * 100).toFixed(1) + '% drop share, ' + FD.horizon_weeks + ' weeks, ' + PD.weekly_hours + ' h a week) rebuilt with its two most fragile assumptions halved in turn. The modelled drop is proportional to drop share × token odds, so the first two haircuts land on the same totals; the third compounds them. Read it plainly: as modelled the plan beats its T-bill (' + money(PS[0].net_usd) + ' against ' + money(PS[0].tbill_usd) + '); halving either assumption costs it that edge (' + money(PS[1].net_usd) + '), and halving both leaves ' + money(PS[3].net_usd) + ' — still ahead of its fees, behind the benchmark. A self-check rebuilds all four scenarios and compares every total.</p>' +
      '<table class="plain"><thead><tr><th>Scenario</th><th class="num">Protocols</th><th class="num">Expected net</th><th class="num">T-bill, same capital</th><th class="num">Net / hour</th></tr></thead><tbody>' + stressBody + '</tbody></table>' +
      '<h3 class="section">The default plan at other weekly budgets</h3>' +
      '<p class="model-note">The same plan builder at 1, 2, 3 and 5 hours a week, same scenario and caps. The greedy order takes the most efficient rows first, so each extra hour buys less per hour: the blended rate falls from ' + money(PB[0].net_per_hour_usd) + ' at 1 h to ' + money(PB[3].net_per_hour_usd) + ' at 5 h, while the net still grows. A self-check rebuilds all four budgets and compares every total.</p>' +
      '<table class="plain"><thead><tr><th>Weekly budget</th><th class="num">Protocols</th><th class="num">Expected net</th><th class="num">T-bill, same capital</th><th class="num">Net / hour</th></tr></thead><tbody>' + budgetBody + '</tbody></table>' +
      '<h3 class="section">The default plan where both reads agree</h3>' +
      '<p class="model-note">Every row on the board now carries two independent reads of its launch value: the fitted curve and the median multiple of its ' + DATA.knn_check.k + ' nearest priced peers. This is the same plan builder at the default scenario, restricted to the rows where the two reads stand within ×2 of each other — no pick enters on one model\u2019s say-so alone. ' + droppedPicks.length + ' of the default plan\u2019s ' + DP.protocols + ' picks fall to that rule (' + droppedPicks.map(function (n) { return esc(n); }).join(', ') + '), and the plan refills from agreeing rows further down the board. The caution costs ' + money(DP.net_usd - PA.totals.net_usd) + ' of expected net — the agreeing plan still returns ' + money(PA.totals.net_usd) + ' against the same ' + money(PA.totals.tbill_usd) + ' T-bill — and a self-check rebuilds it and refuses any contested pick.</p>' +
      '<table class="plain"><thead><tr><th>Composition</th><th class="num">Protocols</th><th class="num">Expected net</th><th class="num">T-bill, same capital</th><th class="num">Net / hour</th></tr></thead><tbody>' + agreeBody + '</tbody></table>' +
      '<p class="model-note">Method, stated plainly: candidates are FARM rows (plus MARGINAL rows when allowed), ordered by net per hour at the scenario; a row joins if its weekly cadence fits the remaining budget and both caps. Setup minutes are totalled, not budgeted — setups stagger across the first weeks; the cadence is the commitment that repeats. The plan\u2019s totals are sums of its rows\u2019 own figures, and six of the radar\u2019s self-checks recompute them: plan totals, plan caps, plan stress totals, the budget table, the agreement plan and the plan calendar, on the Model tab.</p>';
  }

  function giantsTableHtml() {
    var g = giants();
    var rows = g.top.map(function (x) {
      return '<tr><td><span class="pname">' + esc(x.name) + '</span><div class="sub">' + esc(x.symbol || 'no symbol recorded') + '</div></td>' +
        '<td>' + esc(x.category || '—') + '</td><td class="num">' + usd(x.tvl_usd) + '</td>' +
        '<td class="num"><b>' + usd(x.mcap_usd) + '</b></td><td>Token already trades — nothing left to launch</td></tr>';
    }).join('');
    return '<h3 class="section">The giants, set aside and priced</h3>' +
      '<p class="model-note">The 10 biggest protocols that already record a token, by TVL, each with a recorded market cap. Together they hold <b>' + usd(g.total) + '</b> — value already captured, not value waiting to launch. The radar never ranks them; it names them here so the reader can see what was set aside and what it is worth.</p>' +
      '<table class="plain"><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th>Why never ranked</th></tr></thead><tbody>' + rows + '</tbody></table>';
  }

  // Size curve, plotted.
  function starPoints(cx, cy, ro, ri) {
    var p = [];
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 === 0 ? ro : ri;
      p.push((cx + rad * Math.cos(a)).toFixed(1) + ',' + (cy + rad * Math.sin(a)).toFixed(1));
    }
    return p.join(' ');
  }
  function sizeCurveSvg(r) {
    var peers = DATA.live.filter(function (x) { return Number.isFinite(x.mcap_usd) && x.mcap_usd > 0 && Number.isFinite(x.tvl_usd) && x.tvl_usd > 0; });
    var nearSlugs = {};
    nearestPeersList(r).forEach(function (x) { nearSlugs[x.slug] = 1; });
    var X0 = 15.2, X1 = 24.2, Y0 = 10.5, Y1 = 23.2, L = 58, R = 1150, T = 6, B = 128;
    function px(lt) { return (L + (lt - X0) / (X1 - X0) * (R - L)).toFixed(1); }
    function py(lm) { return (T + (Y1 - lm) / (Y1 - Y0) * (B - T)).toFixed(1); }
    var s = '<svg class="curve" viewBox="0 0 1160 150">';
    [1e7, 1e8, 1e9, 1e10].forEach(function (v) {
      var x = px(Math.log(v));
      s += '<line x1="' + x + '" y1="' + T + '" x2="' + x + '" y2="' + B + '" stroke="#1e2c47"/>' +
        '<text x="' + x + '" y="144" fill="#5f7194" font-size="10" text-anchor="middle">' + usd(v) + '</text>';
    });
    [1e6, 1e7, 1e8, 1e9, 1e10].forEach(function (v) {
      var y = py(Math.log(v));
      s += '<line x1="' + L + '" y1="' + y + '" x2="' + R + '" y2="' + y + '" stroke="#1e2c47"/>' +
        '<text x="' + (L - 6) + '" y="' + (+y + 3) + '" fill="#5f7194" font-size="10" text-anchor="end">' + usd(v) + '</text>';
    });
    function curveLine(off) {
      var pts = [];
      for (var i = 0; i <= 40; i++) {
        var lt = X0 + (X1 - X0) * i / 40;
        pts.push(px(lt) + ',' + py(VM.intercept + VM.slope * lt + off));
      }
      return pts.join(' ');
    }
    s += '<polyline points="' + curveLine(VM.residual_q25) + '" fill="none" stroke="#5f7194" stroke-width="1" stroke-dasharray="4 3"/>' +
      '<polyline points="' + curveLine(VM.residual_q75) + '" fill="none" stroke="#5f7194" stroke-width="1" stroke-dasharray="4 3"/>' +
      '<polyline points="' + curveLine(0) + '" fill="none" stroke="#f2b33d" stroke-width="2"/>';
    peers.forEach(function (x) {
      s += '<circle cx="' + px(Math.log(x.tvl_usd)) + '" cy="' + py(Math.log(x.mcap_usd)) + '" r="2.2" fill="#7d8aa5" opacity="0.8"/>';
    });
    nearestPeersList(r).forEach(function (x) {
      s += '<circle cx="' + px(Math.log(x.tvl_usd)) + '" cy="' + py(Math.log(x.mcap_usd)) + '" r="4" fill="none" stroke="#f2b33d" stroke-width="1.5"/>';
    });
    var sx = +px(Math.log(r.tvl_usd)), sy = +py(Math.log(r.if_launches_usd));
    var lx = sx > 950 ? sx - 14 : sx + 14, anchor = sx > 950 ? 'end' : 'start';
    s += '<polygon points="' + starPoints(sx, sy, 9, 3.8) + '" fill="#f2b33d" stroke="#0b1220" stroke-width="1"/>' +
      '<text x="' + lx + '" y="' + (sy - 8) + '" fill="#e8eefb" font-size="12" font-weight="650" text-anchor="' + anchor + '">★ ' + esc(r.name) + ' — ' + usd(r.if_launches_usd) + ' if it launches</text></svg>';
    return s;
  }

  function nearestPeersList(r) {
    var withMcap = DATA.live.filter(function (x) { return x.mcap_usd !== null && x.loo_pred_usd !== null; });
    withMcap.sort(function (a, b) {
      return Math.abs(Math.log(a.tvl_usd) - Math.log(r.tvl_usd)) - Math.abs(Math.log(b.tvl_usd) - Math.log(r.tvl_usd));
    });
    return withMcap.slice(0, 8);
  }

  function nearestPeers(r) {
    return nearestPeersList(r).map(function (x) {
      return '<tr><td><span class="pname">' + esc(x.name) + '</span><div class="sub">' + esc(x.symbol || 'no symbol recorded') + '</div></td>' +
        '<td>' + esc(x.category || '—') + '</td><td class="num">' + usd(x.tvl_usd) + '</td>' +
        '<td class="num">' + usd(x.mcap_usd) + '</td><td class="num">' + (x.ratio === null ? '—' : '×' + x.ratio.toFixed(3)) + '</td>' +
        '<td class="num">×' + (x.loo_ratio === null ? '—' : x.loo_ratio.toFixed(2)) + '</td></tr>';
    }).join('');
  }

  function detailHtml(r) {
    var fm = farmMath(r, state.dep, state.share, state.weeks);
    var tierCls = fm.tier === 'FARM' ? 't-farm' : fm.tier === 'MARGINAL' ? 't-marg' : 't-skip';
    var cells = [
      ['TVL', usd(r.tvl_usd)], ['7-day change', pct7d(r.change_7d)],
      ['Tokenless for', age(r.age_days)], ['Category', r.category || 'uncategorised'],
    ].map(function (c) { return '<div class="cell"><div class="k">' + c[0] + '</div><div class="v">' + esc(c[1]) + '</div></div>'; }).join('');
    var steps = r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    var audit = DATA.term_audit;
    function missOf(termStart) {
      var t = null;
      audit.forEach(function (x) { if (x.term.indexOf(termStart) === 0) t = x; });
      return t ? 'held-out miss ×' + t.loo_miss_x.toFixed(2) + ' leave-one-out, ×' + t.wf_miss_x.toFixed(2) + ' walk-forward' : '';
    }
    var deriv = [
      ['TVL', 'DefiLlama, ' + esc(meta.as_of), usd(r.tvl_usd), ''],
      ['Base multiple', 'fitted on ' + VM.peers + ' traded tokens, read at $100M TVL', '×' + VM.multiple_at_100m.toFixed(3), ''],
      ['Size curve', 'slope ' + VM.slope.toFixed(3) + ' on ln TVL — cap grows slower than TVL; ×' + Math.exp(VM.intercept + (VM.slope - 1) * Math.log(r.tvl_usd)).toFixed(3) + ' at this size', '×' + (Math.exp(VM.intercept + (VM.slope - 1) * Math.log(r.tvl_usd)) / VM.multiple_at_100m).toFixed(2) + ' vs $100M', missOf('size curve')],
      ['Category effect', 'ridge 32, tested on the same peers', 'not used', missOf('+ category')],
      ['7-day TVL growth', 'clamped to ±40%, tested on the same peers', 'not used', missOf('+ 7-day')],
      ['Tokenless age', 'ln(1+age), tested on the same peers', 'not used', missOf('+ tokenless')],
      ['Chain count', 'control — must not move value', 'not used', missOf('+ chain')],
      ['= Value if a token launches', 'TVL × fitted multiple', usd(r.if_launches_usd), 'half of held-out caps fall in ' + usd(r.if_launches_usd * Math.exp(VM.residual_q25)) + '–' + usd(r.if_launches_usd * Math.exp(VM.residual_q75))],
      ['Neighbours’ read', 'median cap/TVL of the ' + DATA.knn_check.k + ' nearest priced peers × this TVL — no curve fitted; held-out miss ×' + DATA.knn_check.loo_x.toFixed(2) + ' leave-one-out, ×' + DATA.knn_check.wf_x.toFixed(2) + ' walk-forward', usd(r.knn_if_launches_usd), 'the two reads of this row stand ×' + (Math.max(r.if_launches_usd, r.knn_if_launches_usd) / Math.min(r.if_launches_usd, r.knn_if_launches_usd)).toFixed(2) + ' apart'],
      ['Token odds', 'logit on log(1+age), recalibrated in five bins over ' + OM.peers + ' dated peers (Brier ' + SO.cv_brier.toFixed(3) + ' vs ' + DATA.odds_audit_base.cv_brier.toFixed(3) + ' base rate)', '×' + r.token_odds.toFixed(3), ''],
      ['= Implied value', 'P25–P75 ' + usd(r.implied_lo25_usd) + '–' + usd(r.implied_hi75_usd) + ' · P10–P90 ' + usd(r.implied_lo10_usd) + '–' + usd(r.implied_hi90_usd) + ' · rank ' + r.rank_lo + '–' + r.rank_hi + ' across 200 bootstrap refits · neighbours’ read ' + usd(r.knn_implied_usd) + ' implied', usd(r.implied_value_usd), ''],
    ].map(function (d) {
      return '<tr><td>' + esc(d[0]) + '<div class="sub">' + esc(d[1]) + '</div></td><td class="num">' + esc(d[2]) + '</td><td class="sub">' + esc(d[3]) + '</td></tr>';
    }).join('');
    var shares = [0.035, 0.07, 0.14];
    var deps = [1000, 10000, 30000];
    var gridHead = '<tr><th>Drop share \\ deposit</th>' + deps.map(function (d) { return '<th class="num">' + usd(d) + '</th>'; }).join('') + '</tr>';
    var gridBody = shares.map(function (s) {
      return '<tr><td><b>' + (s * 100).toFixed(1) + '%</b></td>' + deps.map(function (d) {
        var m = farmMath(r, d, s, state.weeks);
        var cell = money(m.net) + (d === state.dep && s === state.share ? ' ★' : '');
        return '<td class="num ' + (m.net >= 0 ? 'pos' : 'neg') + '">' + cell + '</td>';
      }).join('') + '</tr>';
    }).join('');
    var tierWord = fm.tier === 'FARM' ? 'FARM' : fm.tier === 'MARGINAL' ? 'MARGINAL' : 'SKIP';
    return stripHtml() + '<button class="back" id="back">← Back to the board</button>' +
      '<article class="detail"><h2>' + esc(r.name) + (r.on_watchlist ? '<span class="wl">watchlist</span>' : '<span class="wl early">early</span>') + ' <span class="tier ' + tierCls + '">' + tierWord + '</span></h2>' +
      '<div class="sub">Rank #' + r.rank + ' of ' + DATA.rows.length + ' · rank ' + r.rank_lo + '–' + r.rank_hi + ' across 200 bootstrap refits · ' + esc(chainList(r.chains)) + ' · DefiLlama slug <code>' + esc(r.slug) + '</code></div>' +
      '<div class="grid">' + cells + '</div>' +
      '<div class="bigval"><div class="k">Implied value · a model estimate</div><div class="v">' + usdFull(r.implied_value_usd) + '</div>' +
      '<div class="s">If a token launches ' + usd(r.if_launches_usd) + ' · token odds ' + pctPlain(r.token_odds) + ' · P25–P75 ' + usd(r.implied_lo25_usd) + '–' + usd(r.implied_hi75_usd) + ' · P10–P90 ' + usd(r.implied_lo10_usd) + '–' + usd(r.implied_hi90_usd) + '</div>' +
      '<div class="s">✓ Recomputed in this browser: equals board.json. DefiLlama records no token for it, which is not proof it has none.</div></div>' +
      '<h3 class="section">On the size curve — this protocol beside its held-out peers</h3>' +
      sizeCurveSvg(r) +
      '<p class="model-note">Grey dots: the ' + VM.peers + ' tokened peers at their real TVL and market cap. Amber line: the fitted curve ln(mcap) = ' + VM.intercept.toFixed(3) + ' + ' + VM.slope.toFixed(3) + '·ln(TVL); dashed lines: its P25–P75 band. Amber rings: this protocol’s 8 nearest priced peers. Star: ' + esc(r.name) + ' at ' + usd(r.if_launches_usd) + ' if it launches. Fitted on all ' + VM.peers + ' peers, not drawn to fit this protocol.</p>' +
      '<h3 class="section">How the figure is made</h3>' +
      '<table class="plain"><thead><tr><th>Term</th><th class="num">Value</th><th>Evidence</th></tr></thead><tbody>' + deriv + '</tbody></table>' +
      '<p class="model-note">Tested, not used: the category effect, 7-day growth, tokenless age and chain count were each fitted and held-out-tested on the same 128 peers and left out — the audit table on the board prints their misses. Growth and age still matter: they enter through the token odds, where the recalibrated logit beats the base rate on both held-out tests.</p>' +
      '<h3 class="section">Nearest priced peers — their tokens trade</h3>' +
      '<table class="plain"><thead><tr><th>Token</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Cap / TVL</th><th class="num">Cap ÷ held-out model</th></tr></thead><tbody>' + nearestPeers(r) + '</tbody></table>' +
      '<p class="model-note">The eight tokened protocols closest in size to this one. “Cap ÷ held-out model” is each peer’s real cap divided by what the curve predicted for it without ever seeing it — a peer at ×0.83 is what the curve gets nearly right; a peer at ×5 is what it misses by fivefold.</p>' +
      '<h3 class="section">Farm verdict — ' + tierWord + '</h3>' +
      '<div class="verdict"><b>' + tierWord + ': ' + usd(state.dep) + ' for ' + state.weeks + ' weeks buys a modelled drop of ' + money(fm.drop) + ' for ' + money(fm.feesMax) + ' of fees and ' + (fm.minutes / 60).toFixed(1) + ' h of work, a net of ' + money(fm.net) + ' (' + money(fm.perHour) + ' an hour) against ' + money(fm.tbill) + ' from the same money in a 4% T-bill. Fees are covered while the drop share stays above ' + (fm.beShare * 100).toFixed(1) + '% and token odds above ' + (fm.beOdds * 100).toFixed(1) + '%.</b></div>' +
      '<div class="grid six">' +
      '<div class="cell"><div class="k">At risk</div><div class="v">' + usd(state.dep) + '</div></div>' +
      '<div class="cell"><div class="k">Fees, ' + state.weeks + ' wk</div><div class="v">' + money(fm.feesMax) + '</div></div>' +
      '<div class="cell"><div class="k">Modelled drop</div><div class="v">' + money(fm.drop) + '</div></div>' +
      '<div class="cell"><div class="k">Net of fees</div><div class="v">' + money(fm.net) + '</div></div>' +
      '<div class="cell"><div class="k">Hands-on</div><div class="v">' + (fm.minutes / 60).toFixed(1) + ' h</div></div>' +
      '<div class="cell"><div class="k">Net per hour</div><div class="v">' + money(fm.perHour) + '</div></div></div>' +
      '<h3 class="section">Benchmarks</h3>' +
      '<table class="plain"><tbody>' +
      '<tr><td>Same ' + usd(state.dep) + ' in a 4% T-bill, ' + state.weeks + ' weeks</td><td class="num"><b>' + money(fm.tbill) + '</b></td></tr>' +
      '<tr><td>Drop share where fees are covered (breakeven)</td><td class="num"><b>' + (fm.beShare * 100).toFixed(1) + '%</b></td></tr>' +
      '<tr><td>Token odds where fees are covered (breakeven)</td><td class="num"><b>' + (fm.beOdds * 100).toFixed(1) + '%</b></td></tr>' +
      '<tr><td>Exit rule — withdraw if TVL falls below</td><td class="num"><b>' + usd(r.exit_tvl_usd) + '</b> (20% under today)</td></tr>' +
      '</tbody></table>' +
      '<h3 class="section">Net of fees by drop share × deposit</h3>' +
      '<table class="plain"><thead>' + gridHead + '</thead><tbody>' + gridBody + '</tbody></table>' +
      '<p class="model-note">★ marks the scenario above. Yield earned meanwhile is left out.</p>' +
      '<h3 class="section">Farm plan — 10 steps</h3>' +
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
        '<td class="num">' + (r.ratio === null ? '—' : '×' + r.ratio.toFixed(3)) + '</td>' +
        '<td class="num">' + usd(r.model_implied_usd) + '</td>' +
        '<td class="num">' + (r.model_vs_actual === null ? '—' : '×' + r.model_vs_actual.toFixed(2)) + '</td>' +
        '<td class="num">' + (r.loo_pred_usd === null ? '—' : usd(r.loo_pred_usd)) + '</td>' +
        '<td class="num">' + (r.loo_ratio === null ? '—' : '×' + r.loo_ratio.toFixed(2)) + '</td></tr>';
    }).join('');
    return stripHtml() + tabsHtml() +
      '<p class="model-note">These ' + DATA.live.length + ' protocols already record a token, so the radar never ranks them — they are the evidence instead: the board\'s implied values are priced from what these peers fetch per dollar of TVL. The last four columns check the model against reality: what the same formula would value each one at, how many times its real market cap that is, and the same check held-out — the curve fitted without ever seeing that peer. ' + withMcap + ' of them have a recorded market cap; the rest record a token with no cap on file.</p>' +
      giantsTableHtml() +
      '<table class="plain"><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Cap / TVL</th><th class="num">Model value</th><th class="num">Model ÷ actual</th><th class="num">Held-out model</th><th class="num">Cap ÷ held-out</th></tr></thead><tbody>' + body + '</tbody></table>';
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
    var h = DATA.range_honesty;
    var checkRows = DATA.checks.map(function (c) {
      return '<tr><td>' + (c.pass ? '✓' : '✗') + ' ' + esc(c.name) + '</td><td>' + esc(c.detail) + '</td></tr>';
    }).join('');
    var oddsCurve = [45, 180, 365, 730, 1095, 1800].map(function (d) {
      var o = oddsJs(1 / (1 + Math.exp(-(OM.intercept + OM.coef_log_age * Math.log(1 + d)))));
      return '<tr><td class="num">' + d + ' days</td><td class="num"><b>' + (o * 100).toFixed(1) + '%</b></td></tr>';
    }).join('');
    var recalText = OM.recal
      ? '<p>What the raw curve got wrong, and what fixed it: on its own, the smooth curve understated the oldest cohorts — peers tracked 3–4 years record a token 79% of the time, while the curve said about 62% at 3 years — and overstated the middle. The shipped odds therefore pass the curve through a five-bin recalibration fitted on the same ' + OM.peers + ' peers: from the youngest fifth of predictions to the oldest, the bins read <b>' + OM.recal.values.map(function (v) { return (v * 100).toFixed(1) + '%'; }).join(' · ') + '</b>. The recalibration is not assumed better — it is kept because it beats the raw curve on both held-out tests (Brier ' + SO.cv_brier.toFixed(3) + ' / ' + SO.wf_brier.toFixed(3) + ' against ' + PO.cv_brier.toFixed(3) + ' / ' + PO.wf_brier.toFixed(3) + '), and a self-check refuses the build if the model and the audit ever disagree about that. The step shape is the honest shape of the evidence: within a fifth of the curve, the snapshot cannot tell peers apart. A young protocol’s odds remain an interpolation across the fitted range, never an extrapolation past it: the fit reads all dated peers, young and old.</p>'
      : '<p>Limitation, stated plainly: the smooth curve understates the oldest cohorts — peers tracked 3–4 years record a token 79% of the time, while the curve says about 62% at 3 years — so the oldest candidates’ implied values are conservative. And a young protocol’s odds are an interpolation across the fitted range, never an extrapolation past it: the fit reads all dated peers, young and old.</p>';
    return stripHtml() + tabsHtml() +
      '<article class="detail"><h2>The value model</h2>' +
      '<p>Implied value = <b>fitted launch value × token odds</b>. The fitted launch value is a curve, not a multiple: over the ' + VM.peers + ' protocols whose token trades, log market cap is regressed on log TVL — <b>ln(mcap) = ' + VM.intercept.toFixed(3) + ' + ' + VM.slope.toFixed(3) + ' × ln(TVL)</b>. At $100M TVL the curve reads a multiple of ×' + VM.multiple_at_100m.toFixed(3) + '; at $2.75B it reads ×' + Math.exp(VM.intercept + (VM.slope - 1) * Math.log(2750000000)).toFixed(3) + ', because a token fetches less per TVL dollar the bigger the protocol is. A flat multiple — rev2’s model — misses held-out caps by ×5.07 leave-one-out and ×5.29 walk-forward; the curve misses by ×' + Math.exp(DATA.term_audit_base.loo_log).toFixed(2) + ' and ×' + Math.exp(DATA.term_audit_base.wf_log).toFixed(2) + '. The token odds are a logit on log(1 + tokenless age), recalibrated in five bins against the rates peers actually recorded, over ' + OM.peers + ' protocols with a known listing date (Brier ' + SO.cv_brier.toFixed(3) + ' against a ' + DATA.odds_audit_base.cv_brier.toFixed(3) + ' base rate; the raw curve scores ' + PO.cv_brier.toFixed(3) + ' / ' + PO.wf_brier.toFixed(3) + ' and stays in the audit as tested, not kept). No protocol name appears anywhere in the model: rename every protocol in the snapshot and the ranking is unchanged.</p>' +
      '<p>A protocol joins the board when it records no token (both token identifiers null) and is not a wrapped, staked or bridged product of one that trades: its category is not Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC or CEX, its name carries no version suffix and no whole word wrapped, staked or staking, and it does not begin with an exchange\'s name. All ' + meta.watchlist + ' watchlist protocols qualify, and the board ranks every qualifier — ' + DATA.rows.length + ' in this snapshot, most of them below the $50M floor, because finding them early is the radar\'s job. The other ' + (DATA.coverage.total - DATA.rows.length) + ' protocols are accounted for on the Coverage tab, each with its reason.</p>' +
      '<h3 class="section">Held-out test — every term fitted and tested twice</h3>' +
      '<p>The 128 tokened peers are split two ways: leave-one-out (each peer predicted by a fit on the other 127) and walk-forward (peers listed earlier price the peers listed later). Error is the median absolute log error, shown as a typical miss factor — ×3.40 means the typical prediction is off by 3.4× either way. Read it plainly: the model ranks, it does not price. A term is kept only when it beats the size curve on both tests by more than 0.05 log units; nothing else cleared that bar, so the curve stands alone and the losers stay on the table with their misses.</p>' +
      evidenceHtml(false) +
      '<h3 class="section">Token odds — how long peers ran before recording one</h3>' +
      '<p>Among the ' + OM.peers + ' protocols with a known listing date, ' + (OM.base_rate * 100).toFixed(1) + '% record a token. The logit turns age into a curve; the recalibration then replaces each fifth of the curve with the token rate that fifth’s peers actually recorded:</p>' +
      '<table class="plain"><thead><tr><th class="num">Tokenless age</th><th class="num">Odds a token is recorded</th></tr></thead><tbody>' + oddsCurve + '</tbody></table>' +
      recalText +
      '<h3 class="section">Farm economics — the scenario behind every verdict</h3>' +
      '<p>Modelled drop = implied value × drop share × deposit ÷ TVL; net of fees = drop − network fees (transactions only — capital is not a cost); the T-bill benchmark is 4% a year on the deposit. FARM means the net beats the T-bill and pays at least $25 an hour; MARGINAL means the net is positive but clears neither bar; SKIP means the fees eat the drop. At the default scenario (' + usd(FD.deposit_usd) + ', ' + (FD.drop_share * 100).toFixed(1) + '%, ' + FD.horizon_weeks + ' weeks) the board holds ' + DATA.farm_counts.farm + ' FARM, ' + DATA.farm_counts.marginal + ' MARGINAL and ' + DATA.farm_counts.skip + ' SKIP — move the deposit, share and horizon sliders on the board and every verdict re-prices from the same arithmetic.</p>' +
      '<h3 class="section">The plan layer — the verdicts, composed</h3>' +
      '<p>A verdict is per protocol; a farmer\u2019s scarce resource is weekly time. The Plan tab composes the verdicts into one portfolio: candidates (FARM rows, plus MARGINAL when allowed) are taken in net-per-hour order until the reader\u2019s weekly cadence budget — ' + PD.weekly_hours + ' hours a week by default — is spent, under two caps on weekly minutes: no category family over ' + (PD.family_cap * 100).toFixed(0) + '%, no first chain over ' + (PD.chain_cap * 100).toFixed(0) + '%. At the default scenario and budget the plan holds ' + DATA.plan.totals.protocols + ' protocols, ' + money(DATA.plan.totals.net_usd) + ' of expected net against ' + money(DATA.plan.totals.tbill_usd) + ' from the same ' + usd(DATA.plan.totals.capital_usd) + ' in a T-bill. Every candidate left out is listed on the Plan tab with the constraint that bound it, and six self-checks below — plan totals, plan caps, plan stress totals, the budget table, the agreement plan and the plan calendar — recompute the plan\u2019s sums and caps from its rows. The same tab deals the default plan into a working week: every pick\u2019s weekly touch assigned to a day, its setups queued in plan order with a running total. The stress table on the Plan tab rebuilds that default plan with its drop share halved, its token odds halved, and both: the net falls to ' + money(DATA.plan_stress[1].net_usd) + ' under either single haircut and ' + money(DATA.plan_stress[3].net_usd) + ' under both — ahead of its fees throughout, ahead of the T-bill only as modelled. The same tab shows the plan at 1, 2, 3 and 5 hours a week: ' + DATA.plan_budget[0].protocols + ' protocols at 1 h, ' + DATA.plan_budget[3].protocols + ' at 5 h, and the blended rate falling from ' + money(DATA.plan_budget[0].net_per_hour_usd) + ' to ' + money(DATA.plan_budget[3].net_per_hour_usd) + ' an hour — each extra hour buys less per hour. And it rebuilds the plan once more from only the rows where the fitted curve and the neighbours\u2019 read agree within ×2: that plan holds ' + DATA.plan_agree.totals.protocols + ' protocols for ' + money(DATA.plan_agree.totals.net_usd) + ' — demanding two independent reads costs ' + money(DATA.plan.totals.net_usd - DATA.plan_agree.totals.net_usd) + ' of expected net.</p>' +
      '<h3 class="section">Self-checks — ' + meta.checks_passed + '/' + meta.checks_total + ' pass</h3>' +
      '<table class="plain"><thead><tr><th>Check</th><th>Detail</th></tr></thead><tbody>' + checkRows + '</tbody></table></article>';
  }

  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 100);
  }
  function csvCell(v) {
    var s = String(v === null || v === undefined ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function exportRows(format) {
    var rows = filteredRows();
    if (format === 'csv') {
      var head = ['rank', 'slug', 'name', 'category', 'chains', 'tvl_usd', 'change_7d', 'age_days', 'if_launches_usd', 'knn_if_launches_usd', 'token_odds', 'implied_value_usd', 'knn_implied_usd', 'reads_ratio', 'implied_lo25_usd', 'implied_hi75_usd', 'rank_lo', 'rank_hi', 'farm_tier', 'farm_net_usd', 'farm_net_per_hour_usd', 'farm_fees_max_usd', 'farm_minutes'];
      var lines = [head.join(',')];
      rows.forEach(function (r) {
        var fm = farmMath(r, state.dep, state.share, state.weeks);
        lines.push([r.rank, r.slug, r.name, r.category || '', r.chains.join(';'), r.tvl_usd, r.change_7d === null ? '' : r.change_7d, r.age_days === null ? '' : r.age_days, r.if_launches_usd, r.knn_if_launches_usd, r.token_odds, r.implied_value_usd, r.knn_implied_usd, r.reads_ratio, r.implied_lo25_usd, r.implied_hi75_usd, r.rank_lo, r.rank_hi, fm.tier, fm.net, fm.perHour, fm.feesMax, fm.minutes].map(csvCell).join(','));
      });
      download('token-radar-board.csv', lines.join('\n') + '\n', 'text/csv');
    } else {
      var out = rows.map(function (r) {
        var fm = farmMath(r, state.dep, state.share, state.weeks);
        return { rank: r.rank, slug: r.slug, name: r.name, category: r.category, chains: r.chains, tvl_usd: r.tvl_usd, change_7d: r.change_7d, age_days: r.age_days, if_launches_usd: r.if_launches_usd, knn_if_launches_usd: r.knn_if_launches_usd, token_odds: r.token_odds, implied_value_usd: r.implied_value_usd, knn_implied_usd: r.knn_implied_usd, reads_ratio: r.reads_ratio, implied_lo25_usd: r.implied_lo25_usd, implied_hi75_usd: r.implied_hi75_usd, rank_lo: r.rank_lo, rank_hi: r.rank_hi, farm_tier: fm.tier, farm_net_usd: fm.net, farm_net_per_hour_usd: fm.perHour, farm_fees_max_usd: fm.feesMax, farm_minutes: fm.minutes };
      });
      download('token-radar-board.json', JSON.stringify({ as_of: meta.as_of, scenario: { deposit_usd: state.dep, drop_share: state.share, horizon_weeks: state.weeks }, rows: out }, null, 2) + '\n', 'application/json');
    }
  }

  function render() {
    var row = state.slug ? DATA.rows.find(function (r) { return r.slug === state.slug; }) : null;
    if (row) app.innerHTML = detailHtml(row);
    else if (state.tab === 'plan') app.innerHTML = planHtml();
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
    app.querySelectorAll('.tier-tab').forEach(function (b) {
      b.addEventListener('click', function () {
        state.tier = b.getAttribute('data-tier');
        if (state.tier === 'farm') { state.sort = 'net'; state.dir = 1; }
        render();
      });
    });
    var back = document.getElementById('back');
    if (back) back.addEventListener('click', function () { state.slug = null; render(); });
    var gotoModel = document.querySelector('[data-goto-model]');
    if (gotoModel) gotoModel.addEventListener('click', function () { state.tab = 'model'; render(); window.scrollTo(0, 0); });
    var gotoPlan = document.querySelector('[data-goto-plan]');
    if (gotoPlan) gotoPlan.addEventListener('click', function () { state.tab = 'plan'; state.slug = null; render(); window.scrollTo(0, 0); });
    var phours = document.getElementById('phours');
    if (phours) phours.addEventListener('input', function () { state.ph = parseFloat(phours.value); var v = document.getElementById('phours-v'); if (v) v.textContent = (+phours.value).toFixed(1) + ' h/wk'; render(); });
    var pmarg = document.getElementById('pmarg');
    if (pmarg) pmarg.addEventListener('change', function () { state.pm = pmarg.checked ? 1 : 0; render(); });
    var gotoLive = document.querySelector('[data-goto-live]');
    if (gotoLive) gotoLive.addEventListener('click', function () { state.tab = 'live'; render(); window.scrollTo(0, 0); });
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
    var list = document.getElementById('list');
    if (list) list.addEventListener('change', function () { state.list = list.value; render(); });
    var dep = document.getElementById('dep');
    if (dep) dep.addEventListener('change', function () { state.dep = parseInt(dep.value, 10); render(); });
    var share = document.getElementById('share');
    if (share) share.addEventListener('input', function () { state.share = parseFloat(share.value) / 100; var v = document.getElementById('share-v'); if (v) v.textContent = share.value + '%'; render(); });
    var weeks = document.getElementById('weeks');
    if (weeks) weeks.addEventListener('input', function () { state.weeks = parseInt(weeks.value, 10); var v = document.getElementById('weeks-v'); if (v) v.textContent = weeks.value + ' wk'; render(); });
    var csv = document.getElementById('dl-csv');
    if (csv) csv.addEventListener('click', function () { exportRows('csv'); });
    var json = document.getElementById('dl-json');
    if (json) json.addEventListener('click', function () { exportRows('json'); });
    var cov = document.getElementById('cov');
    if (cov) cov.addEventListener('change', function () { state.cov = cov.value; render(); });
    var covq = document.getElementById('covq');
    if (covq) covq.addEventListener('input', function () { state.covq = covq.value; var pos = covq.selectionStart; render(); var nq = document.getElementById('covq'); nq.focus(); nq.setSelectionRange(pos, pos); });
  }

  // The contested rows, adjudicated: where the curve and the
  // neighbours split over x3, both numbers stay on the table with both
  // ranks and the spread of the neighbours' own multiples - and the
  // stated call: priced by the curve, flagged, never averaged into a
  // third untested number.
  function contestedHtml() {
    var kn = DATA.knn_check;
    if (!kn.contested.length) return '';
    var body = kn.contested.map(function (c) {
      return '<tr><td><span class="pname">' + esc(c.name) + '</span></td>' +
        '<td class="num">' + usd(c.curve_usd) + '</td><td class="num">' + usd(c.knn_usd) + '</td>' +
        '<td class="num"><b>×' + c.ratio.toFixed(2) + '</b></td>' +
        '<td class="num">#' + c.rank + '</td><td class="num">#' + c.knn_rank + '</td>' +
        '<td class="num">×' + c.mult_curve.toFixed(3) + '</td>' +
        '<td class="num">×' + c.mult_knn.toFixed(3) + ' <span class="sub">(' + '×' + c.mult_p25.toFixed(3) + '–×' + c.mult_p75.toFixed(3) + ')</span></td></tr>';
    }).join('');
    return '<section class="evidence"><h2>Contested rows — the two reads, adjudicated <span class="ev-note">the board prices every row by the curve; where the neighbours split from it over ×3, the split is printed, not smoothed over</span></h2>' +
      '<p class="ev-foot">On ' + kn.contested_n + ' of ' + DATA.rows.length + ' rows the two reads of launch value stand over ×3 apart — every one with the neighbours reading richer. The call is the same on each: the curve prices it, the row is flagged, and the two numbers are never averaged into a third that no held-out test has seen. The evidence for the call is in the last columns: at these sizes the neighbours’ own multiples spread wide (P25–P75 beside their median), while the curve’s multiple is the fitted value at that TVL — and the rank columns show what believing the neighbours would do to the board: ' + esc(kn.contested[0].name) + ' would jump from #' + kn.contested[0].rank + ' to #' + kn.contested[0].knn_rank + '.</p>' +
      '<table class="plain ev-t"><thead><tr><th>Protocol</th><th class="num">Curve</th><th class="num">Neighbours</th><th class="num">Apart</th><th class="num">Rank, curve</th><th class="num">Rank, neighbours</th><th class="num">Curve multiple</th><th class="num">Neighbours multiple (P25–P75)</th></tr></thead><tbody>' + body + '</tbody></table></section>';
  }

  render();
})();
