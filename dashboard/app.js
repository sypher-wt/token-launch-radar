// Token Radar dashboard: renders window.RADAR (written beside dashboard/ by main.ts).
// Static page, no network. Board with search / category filter / sorting, a live-token
// view, and a detail dialog per protocol with the model's inputs and a farm plan.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var root = document.getElementById('app');
  var state = { q: '', category: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function money(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function pct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function age(n) {
    if (n === null || n === undefined) return 'unknown';
    if (n >= 365) return (n / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(n)) + 'd';
  }
  function chainsOf(r) { return (r.chains && r.chains.length) ? r.chains : []; }

  // Recompute a row's implied value from the snapshot figures, same arithmetic as
  // lib/model.ts, so the page can check the number board.json carries.
  function impliedOf(row, m) {
    var g = row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d;
    g = Math.min(m.growth_cap, Math.max(m.growth_floor, g));
    var growthMult = 1 + (g / 100) * m.growth_weight;
    var a = row.age_days === null || row.age_days === undefined ? m.unknown_age_days : row.age_days;
    var maturity = m.maturity_floor + (Math.min(Math.max(a, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    var chainsMult = 1 + Math.min(Math.max(chainsOf(row).length - 1, 0), m.chain_cap) * m.chain_step;
    return Math.max(1, Math.round(row.tvl_usd * m.base_multiple * growthMult * maturity * chainsMult));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // --- farm plan: same derivation as lib/model.ts, from category, chains, TVL, age ---

  function capitalFor(row) {
    if (row.tvl_usd >= 5e9) return 250;
    if (row.tvl_usd >= 1e9) return 150;
    if (row.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdFor(row) {
    if (row.age_days === null || row.age_days === undefined) return 30;
    if (row.age_days < 180) return 60;
    if (row.age_days < 365) return 45;
    return 30;
  }
  function actionFor(row, capital) {
    var c = (row.category || '').toLowerCase();
    var chain = chainsOf(row)[0] || 'its main chain';
    var name = row.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + '\'s main pool on ' + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Stake $' + capital + ' of the chain\'s staking asset through ' + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return 'Mint $' + capital + ' of the protocol\'s yield asset on ' + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function farmSteps(row) {
    var capital = capitalFor(row);
    var hold = holdFor(row);
    var gas = capital >= 150 ? 8 : 4;
    return [
      { action: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', tail: 'Cost: under $3 of gas for the first transaction. Time: 5 minutes.' },
      { action: actionFor(row, capital), tail: 'Cost: $' + capital + ' of capital and about $' + gas + ' of gas. Time: 15 minutes to set up.' },
      { action: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', tail: 'Cost: about $2 of gas a week. Time: 10 minutes a week.' },
      { action: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', tail: 'Cost: the $' + capital + ' stays in the position. Time: ' + hold + ' days.' },
      { action: 'Before you withdraw, open the protocol\'s own points or rewards page and claim only from the link it publishes.', tail: 'Cost: no fee to check, and never pay to claim. Time: 10 minutes.' },
      { action: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', tail: 'Cost: nothing but the log. Time: 5 minutes.' }
    ];
  }

  // --- filtering / sorting ----------------------------------------------------

  function categories() {
    var seen = {};
    DATA.rows.forEach(function (r) { if (r.category) seen[r.category] = true; });
    return Object.keys(seen).sort();
  }
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category || '', chainsOf(r).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
    var key = state.sort;
    var dir = state.dir;
    rows.sort(function (a, b) {
      var av = key === 'implied' ? a.implied_value_usd : key === 'tvl' ? a.tvl_usd : key === 'growth' ? (a.change_7d || 0) : key === 'age' ? (a.age_days === null ? -1 : a.age_days) : a.rank;
      var bv = key === 'implied' ? b.implied_value_usd : key === 'tvl' ? b.tvl_usd : key === 'growth' ? (b.change_7d || 0) : key === 'age' ? (b.age_days === null ? -1 : b.age_days) : b.rank;
      return (av - bv) * dir || (a.slug < b.slug ? -1 : 1);
    });
    return rows;
  }

  // --- rendering ---------------------------------------------------------------

  function sortButton(label, key) {
    var arrow = state.sort === key ? (state.dir === -1 ? ' ↓' : ' ↑') : '';
    return el('button', {
      type: 'button',
      text: label + arrow,
      onclick: function () {
        if (state.sort === key) state.dir = -state.dir;
        else { state.sort = key; state.dir = key === 'rank' ? 1 : -1; }
        render();
      }
    });
  }

  function rowCells(r, maxImplied) {
    var growth = r.change_7d;
    var growthCell = el('td', { class: 'num ' + (growth === null ? '' : growth >= 0 ? 'up' : 'down') }, pct(growth));
    var share = maxImplied > 0 ? Math.max(2, Math.round((r.implied_value_usd / maxImplied) * 100)) : 0;
    return [
      el('td', { class: 'num', text: String(r.rank) }),
      el('td', null, el('div', { class: 'name' },
        el('b', { text: r.name }),
        el('span', { text: (r.category || 'Other') + ' on ' + (chainsOf(r).slice(0, 2).join(', ') || 'an unnamed chain') }))),
      el('td', { class: 'num', text: money(r.tvl_usd) }),
      growthCell,
      el('td', { class: 'num', text: age(r.age_days) }),
      el('td', { class: 'num' },
        el('span', { class: 'bar' }, el('i', { style: 'width:' + share + '%' })),
        el('span', { text: money(r.implied_value_usd) })),
      el('td', null, el('span', { class: 'dot' }), 'no token')
    ];
  }

  function boardTable(rows) {
    var maxImplied = DATA.rows.length ? DATA.rows[0].implied_value_usd : 1;
    var head = el('tr', null,
      el('th', { class: 'num' }, sortButton('Rank', 'rank')),
      el('th', null, 'Protocol'),
      el('th', { class: 'num' }, sortButton('TVL', 'tvl')),
      el('th', { class: 'num' }, sortButton('7d', 'growth')),
      el('th', { class: 'num' }, sortButton('Age', 'age')),
      el('th', { class: 'num' }, sortButton('Implied value', 'implied')),
      el('th', null, 'Token'));
    var body = el('tbody', null);
    rows.forEach(function (r) {
      var tr = el('tr', { onclick: function () { openDetail(r.slug); } }, rowCells(r, maxImplied));
      body.appendChild(tr);
    });
    return el('table', { class: 'board' },
      el('caption', { text: 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.' }),
      el('thead', null, head), body);
  }

  function liveTable() {
    var head = el('tr', null,
      el('th', null, 'Protocol'),
      el('th', { class: 'num', text: 'TVL' }),
      el('th', { class: 'num', text: 'Market cap' }),
      el('th', { class: 'num', text: '7d' }));
    var body = el('tbody', null);
    DATA.live.forEach(function (r) {
      body.appendChild(el('tr', null,
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { text: (r.category || 'Other') + ' on ' + (chainsOf(r).slice(0, 2).join(', ') || 'an unnamed chain') }))),
        el('td', { class: 'num', text: money(r.tvl_usd) }),
        el('td', { class: 'num', text: money(r.mcap_usd) }),
        el('td', { class: 'num ' + ((r.change_7d || 0) >= 0 ? 'up' : 'down'), text: pct(r.change_7d) })));
    });
    return el('table', { class: 'board' },
      el('caption', { text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
      el('thead', null, head), body);
  }

  function modelPanel() {
    var m = DATA.model;
    var formula = 'implied = round( tvl_usd x ' + m.base_multiple +
      ' x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ')' +
      ' x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ')' +
      ' x (1 + min(chains - 1, ' + m.chain_cap + ') x ' + m.chain_step + ') )';
    return el('section', { class: 'panel' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula', text: formula }),
      el('p', { class: 'sub', text: 'TVL and seven-day growth come from the snapshot. Age is the time since the protocol was first listed, the best record of how long it has run with no token; an unlisted age uses ' + m.unknown_age_days + ' days. The chain factor rewards protocols live on more chains: each extra chain adds ' + (m.chain_step * 100) + '% of implied value, up to ' + m.chain_cap + ' extra chains. The early radar is every pre-token protocol below the watchlist floor, by TVL, and the live-token protocols are set aside with their market caps shown.' }));
  }

  var dialog = el('dialog', { class: 'detail' });
  dialog.addEventListener('close', function () { state.selected = null; });

  function openDetail(slug) {
    var row = null;
    DATA.rows.forEach(function (r) { if (r.slug === slug) row = r; });
    if (!row) return;
    state.selected = slug;
    var recomputed = impliedOf(row, DATA.model);
    var match = recomputed === row.implied_value_usd;
    dialog.textContent = '';
    var body = el('div', { class: 'detail-body' },
      el('div', { class: 'detail-head' },
        el('div', null,
          el('span', { class: 'sub', text: 'Rank ' + row.rank + ' of ' + DATA.board_size }),
          el('h2', { text: row.name }),
          el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (chainsOf(row).join(', ') || 'an unnamed chain') })),
        el('button', { class: 'close', type: 'button', text: 'Close', onclick: function () { dialog.close(); } })),
      el('section', null,
        el('h3', { text: 'Implied value' }),
        el('div', { class: 'equation' },
          el('div', null, el('span', { text: 'TVL' }), el('b', { text: money(row.tvl_usd) })),
          el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { text: pct(row.change_7d) })),
          el('div', null, el('span', { text: 'Age with no token' }), el('b', { text: age(row.age_days) })),
          el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { text: String(row.growth_multiplier) })),
          el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { text: String(row.maturity_multiplier) })),
          el('div', null, el('span', { text: 'Chains multiplier (' + chainsOf(row).length + ' chains)' }), el('b', { text: String(row.chains_multiplier) })),
          el('div', null, el('span', { text: 'Implied value' }), el('b', { text: money(row.implied_value_usd) }))),
        el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the same function scores every protocol. The page recomputes this row as ' + money(recomputed) + (match ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.' })),
      el('section', null,
        el('h3', { text: 'Farm plan' }),
        el('ol', { class: 'steps' }, farmSteps(row).map(function (s) {
          return el('li', null, el('b', { text: s.action }), el('span', { class: 'cost', text: s.tail }));
        }))));
    dialog.appendChild(body);
    dialog.showModal();
  }

  function render() {
    root.textContent = '';
    root.setAttribute('aria-busy', 'false');
    var cats = categories();
    var search = el('input', {
      type: 'search', placeholder: 'Search name, category or chain', value: state.q,
      'aria-label': 'Search name, category or chain',
      oninput: function (e) { state.q = e.target.value; render(); var inp = root.querySelector('input[type="search"]'); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } }
    });
    var select = el('select', { 'aria-label': 'Category', onchange: function (e) { state.category = e.target.value; render(); } },
      el('option', { value: 'all', text: 'All categories' }),
      cats.map(function (c) { return el('option', { value: c, text: c, selected: state.category === c ? 'selected' : null }); }));
    var tabs = el('div', { class: 'tabs', role: 'group', 'aria-label': 'Token status' },
      el('button', { type: 'button', text: 'Pre-token', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', onclick: function () { state.tab = 'pre-token'; render(); } }),
      el('button', { type: 'button', text: 'Live token', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', onclick: function () { state.tab = 'live'; render(); } }));
    var rows = state.tab === 'pre-token' ? filteredRows() : DATA.live;
    root.appendChild(el('header', { class: 'brand' },
      el('span', { class: 'logo' }, el('i', {}), 'Token Radar'),
      el('span', { class: 'meta', text: 'Snapshot ' + DATA.as_of + '  ·  DefiLlama protocol index  ·  ' + DATA.model_version + ' model' })));
    root.appendChild(el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by implied value' }));
    root.appendChild(el('p', { class: 'lede', text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The early radar adds ' + DATA.early_size + ' pre-token protocols below that floor. Implied value is a model, not a promise.' }));
    root.appendChild(el('div', { class: 'stats' },
      el('div', { class: 'stat' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
      el('div', { class: 'stat' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
      el('div', { class: 'stat' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
      el('div', { class: 'stat' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) }))));
    root.appendChild(el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { text: 'Category' }), select),
      el('div', { class: 'field' }, el('label', { text: 'Token status' }), tabs),
      el('span', { class: 'count', text: rows.length + ' rows shown' })));
    if (state.tab === 'pre-token') {
      root.appendChild(boardTable(rows));
      root.appendChild(modelPanel());
    } else {
      root.appendChild(liveTable());
    }
    root.appendChild(el('p', { class: 'foot', text: 'Source: ' + DATA.source + '. This board reads the sealed DefiLlama snapshot only.' }));
    root.appendChild(dialog);
  }

  render();
})();
