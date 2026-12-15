// Flowingo front end. No framework: state + render functions + fetch to the local API.
const $ = s => document.querySelector(s);
let NICHES = ['food', 'fashion', 'beauty', 'fitness', 'tech', 'comedy', 'travel', 'finance', 'parenting', 'business']; // replaced by config.json niches at boot
const MIN_RELIABLE = 1000; // under this, a few likes swing engagement wildly: muted, left out of comparisons
const state = { q: '', size: '', er: '', risk: '', lang: '', tier: '', niches: new Set(), sort: 'er_median', open: null, rows: [],
                selected: new Set(), lists: [], saved: new Set(), stages: [], list: null, camp: null, sugg: [], suggSel: new Set() };
const RING = `<svg class="ring" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="M52 3C80 2 98 22 97 51C96 79 74 98 47 97C20 96 3 76 4 48C5 22 25 5 57 6"/></svg>`;

// ---------- helpers ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const compact = n => n == null ? '–' : n < 10000 ? Math.round(n).toLocaleString('en-IN') : Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
const lakh = n => n >= 1e7 ? +(n / 1e7).toFixed(1) + 'Cr' : n >= 1e5 ? +(n / 1e5).toFixed(1) + 'L' : n >= 1e3 ? +(n / 1e3).toFixed(1) + 'K' : String(Math.round(n));
const inr = n => n == null ? '–' : '₹' + lakh(n); // Indian units: K, L (lakh), Cr (crore)
const pct = x => x == null ? '–' : (x * 100).toFixed(Math.abs(x) >= 0.1 ? 1 : 2) + '%';
const med = xs => { const a = xs.filter(x => x != null).sort((p, q) => p - q); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const ago = d => { if (!d) return '–'; const days = Math.round((Date.now() - new Date(d)) / 864e5); return days <= 0 ? 'today' : days === 1 ? '1 day ago' : days < 30 ? `${days} days ago` : `${Math.round(days / 30)} mo ago`; };
const img = (src, cls, alt = '') => src ? `<img class="${cls}" src="${esc('/img?u=' + encodeURIComponent(src))}" alt="${esc(alt)}" referrerpolicy="no-referrer" loading="lazy" decoding="async" onerror="this.style.visibility='hidden'">` : `<span class="${cls}"></span>`;
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const reliable = r => (r.followers ?? 0) >= MIN_RELIABLE;
const icon = (id, size = 16) => `<svg class="icon" style="width:${size}px;height:${size}px"><use href="#i-${id}"/></svg>`;
const riskBadge = r => `<span class="badge risk-${r?.band || 'unknown'}">${r?.band === 'unknown' || !r ? 'Unknown' : cap(r.band) + ' risk'}</span>`;
const costText = c => !c ? '–' : c.small ? 'Under ₹1K' : `${inr(c.low)}–${lakh(c.high)}`;
async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { 'Content-Type': 'application/json' }, body: opts.body && JSON.stringify(opts.body) });
  return res.json();
}
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2400); }

// ---------- shared tooltip: value leads, label follows; text via textContent (labels are untrusted) ----------
const tip = Object.assign(document.createElement('div'), { className: 'tip', role: 'tooltip' });
document.body.append(tip);
function showTip(at, title, rows) {
  tip.replaceChildren();
  const t = document.createElement('div'); t.className = 'tip-t'; t.textContent = title; tip.append(t);
  for (const [label, value, key] of rows) {
    const r = document.createElement('div'); r.className = 'tip-r';
    if (key) { const k = document.createElement('i'); k.style.background = key; r.append(k); }
    const v = document.createElement('b'); v.textContent = value;
    const l = document.createElement('span'); l.textContent = label;
    r.append(v, l); tip.append(r);
  }
  tip.classList.add('on');
  const box = at.getBoundingClientRect ? at.getBoundingClientRect() : null; // element (keyboard focus) or pointer event
  const cx = box ? box.left + box.width / 2 : at.clientX, cy = box ? box.top : at.clientY;
  const w = tip.offsetWidth, h = tip.offsetHeight, pad = 14;
  let x = cx + pad, y = cy + pad;
  if (x + w > innerWidth - 8) x = cx - w - pad;
  if (y + h > innerHeight - 8) y = cy - h - pad;
  tip.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`;
}
const hideTip = () => tip.classList.remove('on');
// bar rows anywhere (audience, splits, interactions): hover or focus shows value and share
document.addEventListener('pointerover', e => { const r = e.target.closest('[data-tk]'); if (r) showTip(e, r.dataset.tk, [['of ' + r.dataset.tt + ' total', r.dataset.tv], [r.dataset.tg || 'share', r.dataset.ts]]); });
document.addEventListener('pointermove', e => { const r = e.target.closest('[data-tk]'); if (r && tip.classList.contains('on')) showTip(e, r.dataset.tk, [['of ' + r.dataset.tt + ' total', r.dataset.tv], [r.dataset.tg || 'share', r.dataset.ts]]); });
document.addEventListener('pointerout', e => { if (e.target.closest('[data-tk]') && !e.relatedTarget?.closest?.('[data-tk]')) hideTip(); });
document.addEventListener('focusin', e => { const r = e.target.closest?.('[data-tk]'); if (r) showTip(r, r.dataset.tk, [['of ' + r.dataset.tt + ' total', r.dataset.tv], ['share', r.dataset.ts]]); });
document.addEventListener('focusout', e => { if (e.target.closest?.('[data-tk], .chart-svg')) hideTip(); });
window.addEventListener('scroll', hideTip, true);

// ---------- shared creator table ----------
function creatorTable(rows, { selectable = true, sortable = true, removeFrom = null } = {}) {
  if (!rows.length) return `<div class="empty"><h3>No creators here yet</h3><p>Loosen a filter, or add handles from Add creators</p></div>`;
  const head = (key, label, right) => sortable
    ? `<button class="${state.sort === key ? 'on' : ''}${right ? ' r' : ''}" data-sort="${key}">${label}${state.sort === key ? icon('down', 14) : ''}</button>`
    : `<span class="${right ? 'r' : ''}">${label}</span>`;
  const ok = rows.filter(reliable);
  const maxEr = Math.max(...ok.map(x => x.er_median ?? 0)) || 1;
  const topEr = ok.reduce((m, x) => Math.max(m, x.er_median ?? 0), 0);
  const allOn = selectable && rows.every(r => state.selected.has(r.username));
  return `<div class="table v2">
    <div class="thead">${selectable ? `<input type="checkbox" class="check" data-all ${allOn ? 'checked' : ''} aria-label="Select all">` : '<span></span>'}
      <span>Creator</span><span>Niche</span>${head('followers', 'Followers', 1)}${head('er_median', 'Median engagement')}<span class="r">Reels</span><span>Risk</span>${head('views_median', 'Est. cost / post', 1)}</div>
    ${rows.map(x => `
      <div class="row${state.open === x.username ? ' sel' : ''}" data-user="${esc(x.username)}" tabindex="0">
        ${selectable ? `<input type="checkbox" class="check" data-pick="${esc(x.username)}" ${state.selected.has(x.username) ? 'checked' : ''} aria-label="Select @${esc(x.username)}">`
                     : removeFrom ? `<button class="icon-btn" data-remove="${esc(x.username)}" title="Remove from list">${icon('x', 14)}</button>` : '<span></span>'}
        <div class="who">${img(x.picture, 'ava')}<div style="min-width:0"><div class="who-name">${esc(x.name || x.username)}</div><div class="who-handle">@${esc(x.username)}</div></div></div>
        <div class="tags">${(x.niches || []).slice(0, 2).map(n => `<span class="tag">${n}</span>`).join('') || '<span class="muted">–</span>'}</div>
        <div class="num r">${compact(x.followers)}</div>
        ${reliable(x)
          ? `<div class="erbar"><div class="track"><div class="fill${x.er_median === topEr ? ' top' : ''}" style="width:${Math.max(2, Math.min(100, (x.er_median ?? 0) / maxEr * 100))}%"></div></div><span class="num">${pct(x.er_median)}</span></div>`
          : `<div class="erbar muted" title="Under ${compact(MIN_RELIABLE)} followers: too few to compare fairly"><span style="flex:1;font-size:12px">Too small to compare</span><span class="num">${pct(x.er_median)}</span></div>`}
        <div class="num r">${pct(x.by_kind?.reel?.er)}</div>
        <div>${riskBadge(x.risk)}</div>
        <div class="num r" style="font-size:13px">${costText(x.cost)}</div>
      </div>`).join('')}</div>`;
}

// ---------- Discover ----------
function chips() {
  $('#niche-chips').innerHTML = NICHES.map(n => `<button class="chip${state.niches.has(n) ? ' on' : ''}" data-niche="${n}">${cap(n)}</button>`).join('');
}

let timer;
async function load() {
  const [minF, maxF] = state.size.split('-');
  const p = new URLSearchParams({ q: state.q, sort: state.sort });
  if (minF) p.set('min_f', minF);
  if (maxF) p.set('max_f', maxF);
  for (const k of ['er', 'risk', 'lang', 'tier']) if (state[k]) p.set(k === 'er' ? 'min_er' : k, state[k]);
  if (state.niches.size) p.set('niche', [...state.niches].join(','));
  const res = await api('/api/creators?' + p);
  state.rows = state.sort === 'er_median' ? [...res.results].sort((a, b) => reliable(b) - reliable(a)) : res.results;
  $('#export-all').href = '/api/export.csv?' + new URLSearchParams({ q: state.q, name: 'flowingo-search' });
  parsed(res.filters);
  stats();
  renderDiscover();
}

function parsed(f) {
  if (!state.q.trim()) return $('#parsed').innerHTML = '';
  const bits = [];
  if (f.niches?.length) bits.push(f.niches.join(', '));
  if (f.cities?.length) bits.push(f.cities.map(cap).join(', '));
  if (f.min_followers && f.max_followers) bits.push(`${compact(f.min_followers)}–${compact(f.max_followers)} followers`);
  else if (f.min_followers) bits.push(`${compact(f.min_followers)}+ followers`);
  else if (f.max_followers) bits.push(`under ${compact(f.max_followers)} followers`);
  if (f.min_er) bits.push(`${pct(f.min_er)}+ engagement`);
  if (f.languages?.length) bits.push(f.languages.map(cap).join(', '));
  if (f.city_tier) bits.push('tier 2 and 3 cities');
  if (f.max_risk) bits.push('low risk');
  if (f.brands?.length) bits.push('tagged ' + f.brands.map(b => '@' + b).join(', '));
  $('#parsed').innerHTML = bits.length ? `Reading this as <b>${esc(bits.join(' · '))}</b>` : 'No filters found in that sentence, showing everyone';
}

function stats() {
  const all = state.rows, r = all.filter(reliable);
  const best = [...r].sort((a, b) => (b.er_median ?? 0) - (a.er_median ?? 0))[0];
  const lowRisk = r.filter(x => x.risk?.band === 'low').length;
  const cards = [
    ['Creators', all.length.toLocaleString('en-IN'), state.q || state.niches.size || state.size || state.er || state.risk || state.lang || state.tier ? 'Matching your search' : 'Saved in your database'],
    ['Median engagement', pct(med(r.map(x => x.er_median))), `Accounts with ${compact(MIN_RELIABLE)}+ followers`],
    ['Low risk', r.length ? `${lowRisk} of ${r.length}` : '–', 'No warning signs in public numbers'],
    ['Highest engagement', best ? pct(best.er_median) : '–', best ? '@' + best.username : '—'],
  ];
  $('#stats').innerHTML = cards.map(([l, f, n]) => `<div class="stat"><div class="stat-label">${l}</div><div class="stat-fig">${esc(f)}</div><div class="stat-note">${esc(n)}</div></div>`).join('');
}

function selectionBar() {
  const n = state.selected.size;
  if (!n) return '';
  return `<div class="panel" style="display:flex;gap:8px;align-items:center;padding:10px 12px;margin-bottom:12px">
    <span style="flex:1"><b class="strong">${n}</b> selected</span>
    <select class="select" id="sel-list"><option value="">Add to shortlist…</option>${state.lists.map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('')}<option value="new">+ New list</option></select>
    <button class="btn btn-ghost btn-sm" id="sel-pipe">${icon('columns')}Add to pipeline</button>
    <a class="btn btn-ghost btn-sm" id="sel-csv">${icon('file')}CSV</a>
    <button class="icon-btn" id="sel-clear" title="Clear selection">${icon('x')}</button></div>`;
}

function renderDiscover() {
  $('#table').outerHTML = `<div id="table">${selectionBar()}${creatorTable(state.rows)}</div>`;
  const csv = $('#sel-csv');
  if (csv) csv.onclick = () => { const rows = state.rows.filter(r => state.selected.has(r.username)); download('flowingo-selection.csv', toCsv(rows)); };
}

function toCsv(rows) {
  const cols = ['username', 'name', 'followers', 'er_median', 'views_median', 'risk', 'cost_low', 'cost_high', 'niches', 'languages', 'contact_email'];
  const val = r => [r.username, r.name, r.followers, r.er_median, r.views_median, r.risk?.band, r.cost?.low, r.cost?.high, (r.niches || []).join(' '), (r.languages || []).join(' '), r.contact_email];
  return [cols, ...rows.map(val)].map(a => a.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
}
function download(name, text) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'text/csv' })), download: name });
  a.click(); URL.revokeObjectURL(a.href);
}

async function addToList(listId, users) {
  if (listId === 'new') {
    const name = prompt('Name for the new shortlist');
    if (!name) return;
    listId = (await api('/api/lists', { method: 'POST', body: { name } })).id;
  }
  for (const u of users) await api(`/api/lists/${listId}/items`, { method: 'POST', body: { username: u } });
  await refreshLists();
  toast(`${users.length} added to ${state.lists.find(l => l.id == listId)?.name || 'list'}`);
}
async function addToPipeline(users) {
  for (const u of users) await api('/api/pipeline/' + u, { method: 'POST', body: {} });
  toast(`${users.length} added to the pipeline`);
  counts();
}

// ---------- Profile sheet ----------
async function openProfile(u) {
  state.open = u;
  document.querySelectorAll('.row').forEach(r => r.classList.toggle('sel', r.dataset.user === u));
  const c = await api('/api/creators/' + encodeURIComponent(u));
  if (c.error) return toast('Creator not found');
  const m = c.metrics, posts = m.posts || [];
  const kinds = Object.entries(m.by_kind || {}).sort((a, b) => (b[1].er ?? 0) - (a[1].er ?? 0));
  const maxK = Math.max(...kinds.map(([, v]) => v.er ?? 0)) || 1;
  const loc = [...(m.city?.tier1 || []), ...(m.city?.tier2 || [])].map(cap).join(', ');
  const growth = m.growth_30d != null ? `${m.growth_30d >= 0 ? '+' : ''}${pct(m.growth_30d)}` : `${c.history?.length || 0} snapshot${c.history?.length === 1 ? '' : 's'}`;
  $('#sheet-in').innerHTML = `
    <div class="sheet-top rise">
      ${img(c.profile_picture_url, 'ava')}
      <div style="min-width:0"><h2>${esc(c.name || c.username)}</h2><div class="who-handle">@${esc(c.username)} · ${(m.niches || []).join(', ') || 'no niche detected'}</div>
        ${m.sub_niche ? `<div style="font-size:13px;color:var(--text-2);margin-top:2px">${esc(cap(m.sub_niche))}${m.content_style ? ' · ' + esc(m.content_style) : ''}${m.content_language ? ' · ' + esc(m.content_language) : ''}${m.brand_safe === false ? ` · <span style="color:var(--marker-ink)">Not brand safe: ${esc(m.safety_note || '')}</span>` : ''}</div>` : ''}</div>
      <a class="btn btn-ghost" style="margin-left:auto" href="https://instagram.com/${esc(c.username)}" target="_blank" rel="noopener">Instagram${icon('out')}</a>
      <button class="close" id="close" aria-label="Close">${icon('x', 18)}</button>
    </div>
    <div class="sheet-actions">
      <select class="select" id="p-list"><option value="">${c.lists?.length ? `In ${c.lists.length} shortlist${c.lists.length > 1 ? 's' : ''}` : 'Add to shortlist…'}</option>${state.lists.map(l => `<option value="${l.id}">${c.lists?.includes(l.id) ? '✓ ' : ''}${esc(l.name)}</option>`).join('')}<option value="new">+ New list</option></select>
      <select class="select" id="p-stage"><option value="">${c.pipeline ? 'Stage: ' + c.pipeline.stage : 'Add to pipeline…'}</option>${state.stages.map(s => `<option value="${s}">${cap(s)}</option>`).join('')}</select>
      <button class="btn btn-ghost btn-sm" id="p-refresh">${icon('refresh')}Refresh</button>
      <button class="btn btn-ghost btn-sm" id="p-niche-edit">Edit niche</button>
      <span class="muted" style="font-size:12px">Niche by ${m.niche_source === 'gemini' ? 'Gemini' : m.niche_source === 'manual' ? 'you' : 'keywords'}</span>
    </div>
    <div class="panel" id="p-niche-box" hidden style="margin-top:12px;padding:12px">
      <div style="display:flex;flex-wrap:wrap;gap:6px">${NICHES.map(n => `<button class="chip${(m.niches || []).includes(n) ? ' on' : ''}" data-nchip="${n}">${cap(n)}</button>`).join('')}</div>
      <div style="display:flex;gap:8px;margin-top:10px"><button class="btn btn-primary btn-sm" id="p-niche-save">Save, up to 3</button><button class="btn btn-ghost btn-sm" id="p-niche-reset">Use automatic</button></div>
    </div>
    ${c.biography ? `<p class="bio">${esc(c.biography)}</p>` : '<div style="height:16px"></div>'}
    <div class="figs">
      <div class="fig"><div class="stat-label">Followers</div><div class="stat-fig">${compact(m.followers)}</div><div class="stat-note">${compact(m.total_posts)} posts · ${cap(m.tier || '')}</div></div>
      <div class="fig"><div class="stat-label">Median engagement</div><div class="stat-fig">${pct(m.er_median)}${reliable(m) ? RING : ''}</div><div class="stat-note">Average ${pct(m.er_avg)}</div></div>
      <div class="fig"><div class="stat-label">Median views</div><div class="stat-fig">${compact(m.views_median)}</div><div class="stat-note">Reels and videos</div></div>
      <div class="fig"><div class="stat-label">Posts per week</div><div class="stat-fig">${m.posts_per_week ?? '–'}</div><div class="stat-note">Last post ${ago(m.last_post)}</div></div>
    </div>
    <div class="facts">
      <div class="fact"><div class="stat-label">Est. cost per post</div><div class="v num">${costText(m.cost)}</div></div>
      <div class="fact"><div class="stat-label">Follower growth, 30 days</div><div class="v num">${growth}</div></div>
      <div class="fact"><div class="stat-label">Sponsored posts</div><div class="v num">${Math.round((m.sponsored_share || 0) * 100)}%</div></div>
      <div class="fact"><div class="stat-label">Language</div><div class="v">${(m.languages || []).map(cap).join(', ') || '–'}</div></div>
      <div class="fact"><div class="stat-label">Location in bio</div><div class="v">${loc || '–'}${m.city?.tier ? ` <span class="muted">· ${m.city.tier}</span>` : ''}</div></div>
      <div class="fact"><div class="stat-label">Public contact</div><div class="v" style="font-size:13px;word-break:break-all">${esc(m.contact_email || m.contact_phone || '–')}</div></div>
    </div>

    <div class="section-h"><h3>Authenticity</h3>${riskBadge(m.risk)}</div>
    <div class="risk-card"><ul>${(m.risk?.reasons || []).map(r => `<li>${esc(r)}</li>`).join('')}</ul>
      <p class="muted" style="font-size:12px;margin-top:10px">Signals from public numbers, not proof. Audience data needs the creator's own login</p></div>

    <div class="section-h"><h3>Last ${posts.length} posts</h3><span class="muted" style="font-size:13px">${m.sponsored_share ? Math.round(m.sponsored_share * 100) + '% look sponsored' : 'No sponsored captions found'}</span></div>
    <div class="contact">
      <div class="contact-strip"><span>@${esc(c.username).toUpperCase()}</span><span>${posts.at(-1)?.date ?? ''} → ${posts[0]?.date ?? ''}</span></div>
      <div class="frames">${posts.map((p, i) => `
        <a class="frame${p.age_h < 48 ? ' fresh' : ''}${p.thumb ? '' : ' none'}" href="${esc(p.url)}" target="_blank" rel="noopener" title="${esc(p.caption.slice(0, 200))}">
          ${p.thumb ? img(p.thumb, '') : p.kind}
          <span class="kind">${String(i + 1).padStart(2, '0')}</span>
          <span class="lbl">${p.age_h < 48 ? 'new' : pct(p.er)}</span>
          ${p.id === m.best_post ? RING : ''}
        </a>`).join('')}</div>
      <div class="contact-foot"><span><i></i>Best post by engagement</span>${posts.some(p => p.age_h < 48) ? '<span>Faded: under 48 hours old, still counting</span>' : ''}</div>
    </div>

    <div class="section-h"><h3>Per post</h3><div class="filters" id="chart-metric" role="group" aria-label="Chart metric" style="margin:0">${Object.entries(CHART_METRICS).map(([k, [l]]) => `<button class="chip${(state.chartMetric || 'er') === k ? ' on' : ''}" data-cm="${k}" aria-pressed="${(state.chartMetric || 'er') === k}">${l}</button>`).join('')}</div></div>
    <div class="chart"><div id="post-chart">${chart(posts, m.best_post)}</div>
      <div class="legend"><span><i style="background:#57534c"></i>One bar per post, oldest left</span><span><i style="background:var(--marker)"></i>Best post by engagement</span><span>Dashed: no data from Instagram</span><span>Hover for details · click to open</span></div>
    </div>

    <div class="section-h"><h3>By format</h3><span class="muted" style="font-size:13px">Median engagement · median views</span></div>
    <div class="kinds">${kinds.map(([k, v], i) => `
      <div class="kind-row${i === 0 ? ' lead' : ''}"><span style="text-transform:capitalize">${k}s <span class="muted num" style="font-size:12px">${v.posts}</span></span>
      <div class="track"><div class="fill" style="width:${Math.max(3, (v.er ?? 0) / maxK * 100)}%"></div></div>
      <span class="num r">${pct(v.er)}</span><span class="num r muted">${v.views ? compact(v.views) + ' views' : '–'}</span></div>`).join('') || '<p class="muted">Not enough settled posts yet</p>'}
    </div>

    <div class="section-h"><h3>YouTube</h3><span class="muted" style="font-size:13px">${c.youtube ? 'Linked channel' : 'Same creator on YouTube'}</span></div>
    ${c.youtube ? `<div class="facts" style="margin-top:0">
        <div class="fact"><div class="stat-label">Channel</div><div class="v"><a href="https://youtube.com/${esc(c.youtube.handle || 'channel/' + c.youtube.id)}" target="_blank" rel="noopener">${esc(c.youtube.title)}</a></div></div>
        <div class="fact"><div class="stat-label">Subscribers</div><div class="v num">${compact(c.youtube.subscribers)}</div></div>
        <div class="fact"><div class="stat-label">Median views, last 15</div><div class="v num">${compact(c.youtube.median_views)}</div></div></div>`
      : c.youtube_enabled ? `<form class="field-row" id="yt-form"><input class="input" name="handle" value="${esc(c.youtube_hint || '')}" placeholder="YouTube handle, like @channelname"><button class="btn btn-ghost btn-sm">Link channel</button></form>`
      : `<p class="muted" style="font-size:13px">Add a free YOUTUBE_API_KEY to .env to see this creator's YouTube numbers</p>`}

    <div class="section-h"><h3>Tagged accounts</h3><span class="muted" style="font-size:13px">From captions · ★ in a sponsored post</span></div>
    <div class="collabs">${(m.collabs || []).map(x => `
      <div class="collab"><a class="h" href="https://instagram.com/${esc(x.handle)}" target="_blank" rel="noopener">@${esc(x.handle)}${x.sponsored ? ' <span style="color:var(--marker-ink)">★</span>' : ''}</a>
        <span class="muted num" style="font-size:12px">${x.posts} post${x.posts > 1 ? 's' : ''} · ${x.last}</span>
        ${state.saved.has(x.handle) ? `<button class="btn btn-ghost btn-sm" data-open="${esc(x.handle)}">Open</button>` : `<button class="btn btn-ghost btn-sm" data-fetch="${esc(x.handle)}">Fetch</button>`}</div>`).join('') || '<p class="muted">No tagged accounts detected</p>'}
    </div>
    <p class="muted" style="font-size:12px;margin-top:24px">Fetched ${esc((c.fetched_at || '').replace('T', ' ').slice(0, 16))} UTC${m.likes_hidden ? ' · this creator hides like counts' : ''}</p>`;
  $('#sheet').classList.add('open');
  $('#scrim').classList.add('open');
  $('#sheet').scrollTop = 0;
  $('#close').onclick = closeProfile;
  bindBars($('#post-chart'));
  $('#chart-metric').onclick = e => {
    const b = e.target.closest('[data-cm]');
    if (!b) return;
    $('#post-chart').innerHTML = chart(posts, m.best_post, b.dataset.cm);
    bindBars($('#post-chart'));
    $('#chart-metric').querySelectorAll('.chip').forEach(c => { c.classList.toggle('on', c === b); c.setAttribute('aria-pressed', c === b); });
  };
  $('#p-list').onchange = async e => { if (e.target.value) { await addToList(e.target.value, [u]); openProfile(u); } };
  $('#p-stage').onchange = async e => { if (e.target.value) { await api('/api/pipeline/' + u, { method: 'POST', body: { stage: e.target.value } }); toast('Pipeline updated'); counts(); openProfile(u); } };
  const yt = $('#yt-form');
  if (yt) yt.onsubmit = async e => {
    e.preventDefault();
    const r = await api('/api/youtube/' + u, { method: 'POST', body: { handle: new FormData(yt).get('handle') } });
    toast(r.error ? r.error.message : 'YouTube channel linked');
    if (!r.error) openProfile(u);
  };
  $('#p-niche-edit').onclick = () => { $('#p-niche-box').hidden = !$('#p-niche-box').hidden; };
  $('#p-niche-box').onclick = e => { const b = e.target.closest('[data-nchip]'); if (b) b.classList.toggle('on'); };
  const saveNiche = async list => { await api('/api/niche/' + u, { method: 'POST', body: { niches: list } }); toast(list.length ? 'Niche saved' : 'Back to automatic niche'); openProfile(u); load(); };
  $('#p-niche-save').onclick = () => saveNiche([...document.querySelectorAll('#p-niche-box .chip.on')].map(b => b.dataset.nchip).slice(0, 3));
  $('#p-niche-reset').onclick = () => saveNiche([]);
  $('#p-refresh').onclick = async () => { toast('Refreshing…'); await api('/api/fetch', { method: 'POST', body: { handles: u } }); openProfile(u); load(); };
}

$('#sheet').addEventListener('click', async e => {
  const f = e.target.closest('[data-fetch]'), o = e.target.closest('[data-open]');
  if (o) return openProfile(o.dataset.open);
  if (!f) return;
  f.disabled = true; f.textContent = 'Fetching…';
  const [r] = await api('/api/fetch', { method: 'POST', body: { handles: f.dataset.fetch } });
  if (r.ok) { state.saved.add(r.handle); f.outerHTML = `<button class="btn btn-ghost btn-sm" data-open="${esc(r.handle)}">Open</button>`; toast('@' + r.handle + ' added'); load(); }
  else { f.textContent = 'Not public'; f.title = r.message; }
});

const CHART_METRICS = { er: ['Engagement', pct], views: ['Views', compact], likes: ['Likes', compact], comments: ['Comments', compact] };
function chart(posts, bestId, metric = state.chartMetric || 'er') {
  const [mlabel, mfmt] = CHART_METRICS[metric];
  const ps = [...posts].reverse().filter(p => p.er != null);
  state.chartPosts = ps;
  state.chartMetric = metric;
  const val = p => p[metric];
  if (!ps.length) return '<p class="muted">No posts</p>';
  const W = 680, H = 220, pad = { l: 40, r: 8, t: 12, b: 24 };
  const vals = ps.map(val).filter(v => v != null);
  if (!vals.length) return `<p class="muted" style="padding:24px 0">Instagram gives no ${mlabel.toLowerCase()} for these posts (views come only for reels and videos)</p>`;
  const raw = Math.max(...vals) || (metric === 'er' ? 0.01 : 1);
  const steps = metric === 'er' ? [0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1] : [1, 2, 5].flatMap(b => [1, 10, 100, 1e3, 1e4, 1e5, 1e6, 1e7].map(m => b * m)).sort((a, b) => a - b);
  const step = steps.find(s => raw / s <= 4) || raw;
  const max = Math.ceil(raw / step) * step;
  const bw = (W - pad.l - pad.r) / ps.length;
  const y = v => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const ticks = [0, max / 2, max].map(v => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(28,26,23,.08)"/><text x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#75706a" font-family="Geist Mono">${mfmt(v)}</text>`).join('');
  const marks = ps.map((p, i) => {
    const bx = pad.l + i * bw;
    if (val(p) == null) return `<g class="bar none" data-i="${i}" tabindex="0" role="button" aria-label="${esc(p.date)} ${esc(p.kind)}, no ${mlabel.toLowerCase()} data"><rect class="hit" x="${bx}" y="${pad.t}" width="${bw}" height="${H - pad.t - pad.b}" fill="transparent"/><line x1="${bx + bw * 0.3}" x2="${bx + bw * 0.7}" y1="${H - pad.b - 1}" y2="${H - pad.b - 1}" stroke="#b3ada3" stroke-width="2" stroke-dasharray="2 2"/></g>`;
    const h = Math.max(1, H - pad.b - y(val(p)));
    return `<g class="bar${p.id === bestId ? ' best' : ''}${p.age_h < 48 ? ' fresh' : ''}" data-i="${i}" tabindex="0" role="button" aria-label="${esc(p.date)} ${esc(p.kind)}, ${mlabel.toLowerCase()} ${mfmt(val(p))}">
      <rect class="hit" x="${bx}" y="${pad.t}" width="${bw}" height="${H - pad.t - pad.b}" fill="transparent"/>
      <path class="mark" d="M${bx + bw * 0.18},${H - pad.b} v${-(h - Math.min(4, h))} q0,${-Math.min(4, h)} ${Math.min(4, bw * 0.32)},${-Math.min(4, h)} h${bw * 0.64 - 2 * Math.min(4, bw * 0.32)} q${Math.min(4, bw * 0.32)},0 ${Math.min(4, bw * 0.32)},${Math.min(4, h)} v${h - Math.min(4, h)} z"/></g>`;
  }).join('');
  return `<svg class="chart-svg bars" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="group" aria-label="${mlabel} per post, oldest to newest">${ticks}${marks}
    <text x="${pad.l}" y="${H - 6}" font-size="11" fill="#75706a" font-family="Geist Mono">${ps[0].date}</text>
    <text x="${W - pad.r}" y="${H - 6}" font-size="11" fill="#75706a" text-anchor="end" font-family="Geist Mono">${ps.at(-1).date}</text></svg>`;
}

function bindBars(root) {
  const svg = root?.querySelector('svg.bars');
  if (!svg) return;
  const show = (g, at) => {
    const p = state.chartPosts[+g.dataset.i];
    svg.querySelectorAll('.bar.on').forEach(x => x.classList.remove('on'));
    g.classList.add('on');
    const m = state.chartMetric, rows = [['engagement', pct(p.er)], ['likes', compact(p.likes)], ['comments', compact(p.comments)],
      ['views', p.views != null ? compact(p.views) : (p.kind === 'reel' || p.kind === 'video' ? 'not shared' : 'n/a for ' + p.kind + 's')]];
    const lead = rows.findIndex(r => r[0] === CHART_METRICS[m][0].toLowerCase());
    if (lead > 0) rows.unshift(rows.splice(lead, 1)[0]);
    rows[0][2] = g.classList.contains('best') ? '#d93a52' : '#57534c';
    showTip(at, `${p.date} · ${cap(p.kind)}${p.sponsored ? ' · sponsored' : ''}${p.age_h < 48 ? ' · still counting' : ''}`, rows);
  };
  const off = () => { svg.querySelectorAll('.bar.on').forEach(x => x.classList.remove('on')); hideTip(); };
  svg.addEventListener('pointermove', e => { const g = e.target.closest('.bar'); g ? show(g, e) : off(); });
  svg.addEventListener('pointerleave', off);
  svg.addEventListener('focusin', e => { const g = e.target.closest('.bar'); if (g) show(g, g); });
  const open = g => { const p = state.chartPosts[+g.dataset.i]; if (p?.url) window.open(p.url, '_blank', 'noopener'); };
  svg.addEventListener('click', e => { const g = e.target.closest('.bar'); if (g) open(g); });
  svg.addEventListener('keydown', e => { const g = e.target.closest('.bar'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(g); } });
}

function closeProfile() {
  state.open = null;
  $('#sheet').classList.remove('open');
  $('#scrim').classList.remove('open');
  document.querySelectorAll('.row.sel').forEach(r => r.classList.remove('sel'));
}

// ---------- Suggestions ----------
async function loadSuggestions() {
  state.sugg = await api('/api/suggestions');
  $('#nav-sugg').textContent = state.sugg.length || '';
  const t = $('#sugg-table');
  if (!state.sugg.length) { t.innerHTML = `<div class="empty"><h3>No suggestions yet</h3><p>Add more creators: the accounts they tag show up here</p></div>`; return; }
  t.innerHTML = `<div class="table"><div class="thead" style="grid-template-columns:28px 1.4fr 2fr 0.6fr 0.6fr"><span></span><span>Account</span><span>Tagged by</span><span class="r">Posts</span><span class="r">Sponsored</span></div>
    ${state.sugg.map(s => `<div class="row" style="grid-template-columns:28px 1.4fr 2fr 0.6fr 0.6fr;cursor:default">
      <input type="checkbox" class="check" data-s="${esc(s.handle)}" ${state.suggSel.has(s.handle) ? 'checked' : ''}>
      <a class="who-handle" style="font-size:14px;color:var(--text)" href="https://instagram.com/${esc(s.handle)}" target="_blank" rel="noopener">@${esc(s.handle)}</a>
      <span class="muted" style="font-size:13px">${s.tagged_by.map(u => '@' + esc(u)).join(', ')}</span>
      <span class="num r">${s.posts}</span><span class="num r">${s.sponsored || '–'}</span></div>`).join('')}</div>`;
}
$('#sugg-table').addEventListener('change', e => { const h = e.target.dataset.s; if (h) e.target.checked ? state.suggSel.add(h) : state.suggSel.delete(h); });
$('#sugg-fetch').onclick = async () => {
  if (!state.suggSel.size) return toast('Tick the accounts to fetch first');
  const n = state.suggSel.size;
  toast(`Fetching ${n}…`);
  const res = await api('/api/fetch', { method: 'POST', body: { handles: [...state.suggSel].join(' ') } });
  state.suggSel.clear();
  toast(`${res.filter(r => r.ok).length} of ${n} added; others are personal, private or not found`);
  await boot(false); loadSuggestions();
};

// ---------- Add ----------
async function fetchHandles() {
  const handles = $('#handles').value.trim(), sheet = $('#sheet-url').value.trim();
  if (!handles && !sheet) return;
  const btn = $('#fetch-btn');
  btn.disabled = true;
  $('#fetch-state').textContent = 'Fetching, about one second per creator';
  try {
    const res = await api('/api/fetch', { method: 'POST', body: { handles, sheet } });
    if (res.error) { $('#fetch-state').textContent = res.error; return; }
    $('#log').innerHTML = res.map(x => `<div><span class="${x.ok ? 'ok' : 'fail'}">${x.ok ? 'Added' : 'Failed'}</span> @${esc(x.handle)} <span class="muted">${esc(x.ok ? '' : x.message)}</span></div>`).join('');
    $('#fetch-state').textContent = `${res.filter(x => x.ok).length} of ${res.length} added`;
    boot(false);
  } finally { btn.disabled = false; }
}
$('#csvfile').onchange = async e => { const f = e.target.files[0]; if (f) $('#handles').value += (await f.text()) + '\n'; };

// ---------- Lists ----------
async function refreshLists() {
  state.lists = await api('/api/lists');
  $('#nav-lists').textContent = state.lists.length || '';
}
async function renderLists() {
  await refreshLists();
  $('#list-nav').innerHTML = state.lists.map(l => `<a class="${state.list == l.id ? 'on' : ''}" href="#lists/${l.id}"><span>${esc(l.name)}<span class="lc">${esc(l.client || 'No client')}</span></span><small>${l.count}</small></a>`).join('') || '<p class="muted" style="font-size:13px;padding:8px 4px">No shortlists yet</p>';
  const l = state.lists.find(x => x.id == state.list);
  if (!l) { $('#list-detail').innerHTML = `<div class="empty panel"><h3>Pick or create a shortlist</h3><p>Select creators in Discover and add them here</p></div>`; return; }
  const rows = (await api('/api/creators?list=' + l.id)).results;
  const reach = rows.reduce((s, r) => s + (r.views_median || 0), 0), costLo = rows.reduce((s, r) => s + (r.cost?.low || 0), 0), costHi = rows.reduce((s, r) => s + (r.cost?.high || 0), 0);
  $('#list-detail').innerHTML = `
    <div class="detail-head"><div><h2>${esc(l.name)}</h2><div class="muted" style="font-size:13px">${esc(l.client || 'No client')} · ${rows.length} creators</div></div>
      <div class="actions"><a class="btn btn-ghost btn-sm" href="/api/export.csv?list=${l.id}&name=${encodeURIComponent(l.name)}">${icon('file')}CSV for Sheets</a>
        <a class="btn btn-primary btn-sm" href="report.html?list=${l.id}" target="_blank">${icon('file')}Client report</a>
        <button class="icon-btn" id="list-del" title="Delete list">${icon('trash')}</button></div></div>
    <div class="stats" style="grid-template-columns:repeat(3,1fr)">
      <div class="stat"><div class="stat-label">Combined followers</div><div class="stat-fig">${compact(rows.reduce((s, r) => s + r.followers, 0))}</div><div class="stat-note">Before overlap</div></div>
      <div class="stat"><div class="stat-label">Est. views per round</div><div class="stat-fig">${compact(reach)}</div><div class="stat-note">One post each, median views</div></div>
      <div class="stat"><div class="stat-label">Est. budget</div><div class="stat-fig">${rows.length ? `${inr(costLo)}–${lakh(costHi)}` : '–'}</div><div class="stat-note">From config.json rates</div></div>
    </div>
    ${creatorTable(rows, { selectable: false, sortable: false, removeFrom: l.id })}`;
  $('#list-del').onclick = async () => { if (!confirm(`Delete “${l.name}”? Creators stay saved.`)) return; await api('/api/lists/' + l.id, { method: 'DELETE' }); state.list = null; location.hash = '#lists'; };
}
$('#list-form').onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const { id } = await api('/api/lists', { method: 'POST', body: { name: f.get('name'), client: f.get('client') } });
  e.target.reset();
  location.hash = '#lists/' + id;
};
$('#list-detail').addEventListener('click', async e => {
  const rm = e.target.closest('[data-remove]');
  if (rm) { e.stopPropagation(); await api(`/api/lists/${state.list}/items`, { method: 'POST', body: { username: rm.dataset.remove, on: false } }); return renderLists(); }
  const r = e.target.closest('[data-user]');
  if (r) openProfile(r.dataset.user);
});

// ---------- Pipeline ----------
async function renderPipeline() {
  const { stages, items } = await api('/api/pipeline');
  state.stages = stages;
  $('#nav-pipe').textContent = items.length || '';
  const msg = u => `Hi! I'm reaching out from our agency about a paid Instagram collaboration. We loved your recent posts, @${u}. Could you share your rates and availability?`;
  $('#board').innerHTML = stages.map(s => {
    const cards = items.filter(i => i.stage === s);
    return `<div class="col"><div class="col-h"><span>${s}</span><small>${cards.length}</small></div>
      ${cards.map(i => {
        const phone = (i.phone || '').replace(/\D/g, '').replace(/^(?!91)(\d{10})$/, '91$1');
        return `<div class="card">
          <div class="who" data-open-p="${esc(i.username)}">${img(i.picture, 'ava')}<div style="min-width:0"><div class="who-name">${esc(i.name || i.username)}</div><div class="who-handle">@${esc(i.username)}</div></div></div>
          <div class="card-meta"><span>${compact(i.followers)}</span><span>${pct(i.er_median)}</span><span>${costText(i.cost)}</span></div>
          <div class="card-row">
            <select class="select" data-stage="${esc(i.username)}">${stages.map(x => `<option ${x === s ? 'selected' : ''}>${x}</option>`).join('')}</select>
            ${i.email ? `<a class="icon-btn" title="Email" href="mailto:${esc(i.email)}?subject=${encodeURIComponent('Collaboration enquiry')}&body=${encodeURIComponent(msg(i.username))}">${icon('mail')}</a>` : ''}
            ${phone ? `<a class="icon-btn" title="WhatsApp" target="_blank" rel="noopener" href="https://wa.me/${phone}?text=${encodeURIComponent(msg(i.username))}">${icon('chat')}</a>` : ''}
            <button class="icon-btn" title="Remove" data-unpipe="${esc(i.username)}">${icon('x', 14)}</button>
          </div></div>`; }).join('') || '<div class="empty-col">Nobody here</div>'}</div>`;
  }).join('');
}
$('#board').addEventListener('change', async e => { const u = e.target.dataset.stage; if (u) { await api('/api/pipeline/' + u, { method: 'POST', body: { stage: e.target.value } }); renderPipeline(); } });
$('#board').addEventListener('click', async e => {
  const rm = e.target.closest('[data-unpipe]'), o = e.target.closest('[data-open-p]');
  if (rm) { await api('/api/pipeline/' + rm.dataset.unpipe, { method: 'DELETE' }); renderPipeline(); }
  if (o) openProfile(o.dataset.openP);
});

// ---------- Campaigns ----------
async function renderCampaigns() {
  const camps = await api('/api/campaigns');
  $('#nav-camps').textContent = camps.length || '';
  $('#camp-nav').innerHTML = camps.map(c => `<a class="${state.camp == c.id ? 'on' : ''}" href="#campaigns/${c.id}"><span>${esc(c.name)}<span class="lc">${esc(c.client || (c.brand ? '@' + c.brand : 'No client'))}</span></span><small>${c.posts}</small></a>`).join('') || '<p class="muted" style="font-size:13px;padding:8px 4px">No campaigns yet</p>';
  if (!state.camp || !camps.some(c => c.id == state.camp)) { $('#camp-detail').innerHTML = `<div class="empty panel"><h3>Pick or create a campaign</h3><p>Then paste the links of live posts to track them</p></div>`; return; }
  drawCampaign(await api('/api/campaigns/' + state.camp));
}
function drawCampaign(c) {
  const t = c.totals;
  const creators = [...new Set(c.posts.map(p => p.username))];
  $('#camp-detail').innerHTML = `
    <div class="detail-head"><div><h2>${esc(c.name)}</h2><div class="muted" style="font-size:13px">${esc(c.client || 'No client')}${c.brand ? ' · @' + esc(c.brand) : ''}${c.budget ? ' · budget ' + inr(c.budget) : ''}</div></div>
      <div class="actions"><button class="btn btn-ghost btn-sm" id="camp-refresh">${icon('refresh')}Refresh numbers</button>
        <a class="btn btn-primary btn-sm" href="report.html?campaign=${c.id}" target="_blank">${icon('file')}Client report</a></div></div>
    <div class="stats six">
      <div class="stat"><div class="stat-label">Views</div><div class="stat-fig">${t.views ? compact(t.views) : "–"}</div><div class="stat-note">${c.posts.length} posts, ${creators.length} creators</div></div>
      <div class="stat"><div class="stat-label">Engagements</div><div class="stat-fig">${compact(t.engagements)}</div><div class="stat-note">${compact(t.likes)} likes · ${compact(t.comments)} comments</div></div>
      <div class="stat"><div class="stat-label">Est. media value</div><div class="stat-fig">${inr(t.emv)}</div><div class="stat-note">From config.json rates</div></div>
      <div class="stat"><div class="stat-label">Spend</div><div class="stat-fig">${t.cost ? inr(t.cost) : '–'}</div><div class="stat-note">${c.budget ? pct(t.cost / c.budget) + ' of budget' : 'Add costs per post'}</div></div>
      <div class="stat"><div class="stat-label">Cost per engagement</div><div class="stat-fig">${t.cpe ? '₹' + t.cpe : '–'}</div><div class="stat-note">Spend ÷ likes and comments</div></div>
      <div class="stat"><div class="stat-label">Cost per 1,000 views</div><div class="stat-fig">${t.cpm ? '₹' + t.cpm : '–'}</div><div class="stat-note">Spend ÷ views × 1,000</div></div>
    </div>
    <form class="add-post" id="post-form">
      <input class="input" name="url" placeholder="Post or reel link, like instagram.com/reel/…" required>
      <input class="input" name="username" placeholder="@creator" required>
      <input class="input" name="cost" type="number" min="0" placeholder="Cost ₹">
      <button class="btn btn-primary">${icon('plus')}Track post</button>
    </form>
    ${c.posts.length ? `<div class="table posts-table"><div class="thead"><span></span><span>Creator</span><span class="r">Views</span><span class="r">Likes</span><span class="r">Comments</span><span class="r">Engagement</span><span class="r">Media value</span><span class="r">Cost</span></div>
      ${c.posts.map(p => `<div class="row"><a href="${esc(p.url)}" target="_blank" rel="noopener">${p.thumb ? img(p.thumb, 'thumb') : '<span class="thumb"></span>'}</a>
        <div><div class="who-name">@${esc(p.username)}</div><div class="who-handle">${esc(p.kind || '')} ${esc(p.date || '')} · ${p.snapshots.length} snapshot${p.snapshots.length === 1 ? '' : 's'}</div></div>
        <span class="num r">${compact(p.views)}</span><span class="num r">${compact(p.likes)}</span><span class="num r">${compact(p.comments)}</span>
        <span class="num r">${pct(p.er)}</span><span class="num r">${inr(p.emv)}</span><span class="num r">${p.cost ? inr(p.cost) : '–'}</span></div>`).join('')}</div>`
      : `<div class="empty panel"><h3>No posts tracked yet</h3><p>Paste a live post link and the creator's handle above</p></div>`}
    <div class="section-h"><h3>Tracking links</h3><span class="muted" style="font-size:13px">One UTM link per creator, for Google Analytics</span></div>
    <div class="panel"><form class="utm" id="utm-form"><input class="input" name="url" placeholder="Landing page, like yourbrand.in/diwali" required><button class="btn btn-ghost">${icon('link')}Make links</button></form>
      <div class="utm-out" id="utm-out"></div></div>`;
  $('#camp-refresh').onclick = async () => { toast('Refreshing creators…'); drawCampaign(await api(`/api/campaigns/${c.id}/refresh`, { method: 'POST' })); toast('Numbers updated'); };
  $('#post-form').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    toast('Fetching the post…');
    const r = await api(`/api/campaigns/${c.id}/posts`, { method: 'POST', body: { url: f.get('url'), username: f.get('username').replace('@', ''), cost: Number(f.get('cost')) || null } });
    toast(r.message);
    renderCampaigns();
  };
  $('#utm-form').onsubmit = async e => {
    e.preventDefault();
    const url = new FormData(e.target).get('url');
    const list = creators.length ? creators : ['creator'];
    const links = await Promise.all(list.map(u => api('/api/utm?' + new URLSearchParams({ url, campaign: c.name, creator: u })).then(r => [u, r.url])));
    $('#utm-out').innerHTML = links.map(([u, l]) => `<div><b class="strong">@${esc(u)}</b> ${esc(l)}</div>`).join('');
  };
}
$('#camp-form').onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const { id } = await api('/api/campaigns', { method: 'POST', body: Object.fromEntries(f) });
  e.target.reset();
  location.hash = '#campaigns/' + id;
};

// ---------- My account (insights, read-only, interactive) ----------
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LABELS = { REEL: 'Reels', STORY: 'Stories', POST: 'Posts', CAROUSEL_CONTAINER: 'Carousels', AD: 'Ads', FOLLOWER: 'Followers', NON_FOLLOWER: 'Non-followers', UNKNOWN: 'Unknown', M: 'Men', F: 'Women', U: 'Not shared' };
const acc = { days: 30, metric: 'reach', a: null, p: null, sort: { key: 'date', dir: -1 } };
const bars = (rows, group = 'share') => {
  const max = Math.max(...rows.map(r => r.value || 0), 1), total = rows.reduce((s, r) => s + (r.value || 0), 0);
  return rows.map(r => `<div class="kind-row brow" tabindex="0" data-tk="${esc(r.key)}" data-tv="${compact(r.value)}" data-tt="${compact(total)}" data-ts="${total ? pct((r.value || 0) / total) : '–'}" data-tg="${esc(group)}">
    <span class="brow-k">${esc(r.key)}</span><div class="track"><div class="fill" style="width:${(r.value || 0) / max * 100}%"></div></div><span class="num r" style="font-size:12px">${compact(r.value)}</span></div>`).join('');
};

function lineChart(series, label) {
  if (!series.length) return '<p class="muted">No data for this range</p>';
  const W = 640, H = 220, pad = { l: 40, r: 12, t: 14, b: 24 };
  const max = Math.max(...series.map(d => d.value), 1);
  const x = i => pad.l + (W - pad.l - pad.r) * (series.length === 1 ? 0.5 : i / (series.length - 1));
  const y = v => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const pts = series.map((d, i) => `${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ');
  const peak = series.reduce((b, d, i) => d.value > series[b].value ? i : b, 0);
  acc.line = { series, x, y, W, H, pad, label };
  return `<svg class="chart-svg line" viewBox="0 0 ${W} ${H}" tabindex="0" role="img" aria-label="${esc(label)} per day. Use left and right arrow keys to read each day">
    ${[0, max / 2, max].map(v => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(28,26,23,.08)"/><text x="${pad.l - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#75706a" font-family="Geist Mono">${compact(Math.round(v))}</text>`).join('')}
    <polyline points="${x(0)},${H - pad.b} ${pts} ${x(series.length - 1)},${H - pad.b}" fill="rgba(87,83,76,.08)" stroke="none"/>
    <polyline points="${pts}" fill="none" stroke="#57534c" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x(peak)}" cy="${y(series[peak].value)}" r="4" fill="#d93a52" stroke="#fff" stroke-width="2"/>
    <line class="xhair" x1="0" x2="0" y1="${pad.t}" y2="${H - pad.b}" stroke="#1c1a17" stroke-opacity=".35" stroke-width="1" visibility="hidden"/>
    <circle class="xdot" r="5" fill="#1c1a17" stroke="#fff" stroke-width="2" visibility="hidden"/>
    <text x="${pad.l}" y="${H - 6}" font-size="11" fill="#75706a" font-family="Geist Mono">${series[0].date.slice(5)}</text>
    <text x="${W - pad.r}" y="${H - 6}" font-size="11" fill="#75706a" text-anchor="end" font-family="Geist Mono">${series.at(-1).date.slice(5)}</text>
    <rect class="hit" x="${pad.l}" y="0" width="${W - pad.l - pad.r}" height="${H}" fill="transparent"/></svg>`;
}

function bindLine(root) {
  const svg = root?.querySelector('svg.line');
  if (!svg) return;
  const { series, x, y, label } = acc.line;
  let idx = series.length - 1;
  const at = i => {
    idx = Math.max(0, Math.min(series.length - 1, i));
    const d = series[idx], h = svg.querySelector('.xhair'), dot = svg.querySelector('.xdot');
    h.setAttribute('x1', x(idx)); h.setAttribute('x2', x(idx)); h.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', x(idx)); dot.setAttribute('cy', y(d.value)); dot.setAttribute('visibility', 'visible');
    const prev = series[idx - 1];
    return [new Date(d.date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }),
            [[label.toLowerCase(), compact(d.value), '#57534c'], ...(prev ? [['vs day before', (d.value - prev.value >= 0 ? '+' : '') + compact(d.value - prev.value)]] : [])]];
  };
  const toIdx = e => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const v = p.matrixTransform(svg.getScreenCTM().inverse());
    let best = 0; series.forEach((_, i) => { if (Math.abs(x(i) - v.x) < Math.abs(x(best) - v.x)) best = i; }); return best; };
  const off = () => { svg.querySelector('.xhair').setAttribute('visibility', 'hidden'); svg.querySelector('.xdot').setAttribute('visibility', 'hidden'); hideTip(); };
  svg.addEventListener('pointermove', e => { const [t, rows] = at(toIdx(e)); showTip(e, t, rows); });
  svg.addEventListener('pointerleave', off);
  svg.addEventListener('blur', off);
  svg.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const [t, rows] = at(e.key === 'Home' ? 0 : e.key === 'End' ? series.length - 1 : idx + (e.key === 'ArrowLeft' ? -1 : 1));
    showTip(svg.querySelector('.xdot'), t, rows);
  });
}

async function renderAccount() {
  const frame = $('#view-account');
  frame.style.opacity = acc.a ? '.55' : '';  // refetch keeps the frame, no skeleton jump
  if (!acc.a) $('#acc-stats').innerHTML = '<div class="stat"><div class="stat-label">Loading insights…</div></div>';
  const [a, p] = await Promise.all([api('/api/account?days=' + acc.days), acc.p ? Promise.resolve(acc.p) : api('/api/account/posts')]);
  acc.a = a; acc.p = p;
  frame.style.opacity = '';
  drawAccount();
}

function drawAccount() {
  const { a, p } = acc;
  const pr = a.profile || {};
  if (pr.error) { $('#acc-stats').innerHTML = `<div class="stat"><div class="stat-label">Could not read the account</div><div class="stat-note">${esc(pr.error.message)}</div></div>`; return; }
  const ins = a.insights || {}, t = ins.totals || {};
  $('#acc-sub').textContent = `@${pr.username} · ${compact(pr.followers_count)} followers · ${compact(pr.media_count)} posts`;
  $('#acc-range').innerHTML = [7, 14, 30].map(d => `<button class="chip${acc.days === d ? ' on' : ''}" data-days="${d}" aria-pressed="${acc.days === d}">Last ${d} days</button>`).join('');
  const followerDays = (ins.new_followers_daily || []).filter(d => d.value < 0.9 * (pr.followers_count || Infinity)); // Instagram sometimes returns the total count for a day
  const gained = followerDays.reduce((s, d) => s + d.value, 0);
  const cards = [
    ['views', 'Views', t.views, `${compact(t.reach)} accounts reached`, false],
    ['reach', 'Reach', t.reach, 'Click to chart per day', true],
    ['engaged', 'Accounts engaged', t.accounts_engaged, t.reach ? `${pct(t.accounts_engaged / t.reach)} of reach` : '', false],
    ['inter', 'Interactions', t.total_interactions, `${compact(t.likes)} likes · ${compact(t.saves)} saves`, false],
    ['visits', 'Profile visits', t.profile_views, `${compact(t.website_clicks)} website clicks`, false],
    ['followers', 'New followers', gained, 'Click to chart per day', true],
  ];
  $('#acc-stats').innerHTML = cards.map(([k, l, v, n, chartable]) => chartable
    ? `<button class="stat pick${acc.metric === k ? ' on' : ''}" data-metric="${k}" aria-pressed="${acc.metric === k}"><div class="stat-label">${l}</div><div class="stat-fig">${compact(v)}</div><div class="stat-note">${esc(acc.metric === k ? 'Shown in the chart' : n)}</div></button>`
    : `<div class="stat"><div class="stat-label">${l}</div><div class="stat-fig">${compact(v)}</div><div class="stat-note">${esc(n || '')}</div></div>`).join('');
  const series = acc.metric === 'followers' ? followerDays : (ins.reach_daily || []);
  const label = acc.metric === 'followers' ? 'New followers' : 'Reach';
  $('#reach-title').textContent = `Daily ${label.toLowerCase()}`;
  $('#reach-note').textContent = `Last ${acc.days} days · hover or use arrow keys · peak in red`;
  $('#acc-reach').innerHTML = lineChart(series, label);
  bindLine($('#acc-reach'));
  $('#acc-split').innerHTML = `<div class="stat-label" style="margin-bottom:4px">By format</div>${bars((ins.views_by_format || []).map(r => ({ key: LABELS[r.key] || r.key, value: r.value })).sort((x, y) => y.value - x.value), 'of views')}
    <div class="stat-label" style="margin:12px 0 4px">By audience</div>${bars((ins.views_by_audience || []).filter(r => r.key !== 'UNKNOWN').map(r => ({ key: LABELS[r.key] || r.key, value: r.value })), 'of views')}`;
  $('#acc-inter-note').textContent = `Last ${acc.days} days`;
  $('#acc-inter').innerHTML = bars([['Likes', t.likes], ['Saves', t.saves], ['Shares', t.shares], ['Comments', t.comments], ['Story replies', t.replies]].map(([key, value]) => ({ key, value })), 'of interactions');
  const g = a.audience || {};
  $('#acc-aud').innerHTML = ['age', 'gender', 'city'].map(k => `<div class="stat-label" style="margin:${k === 'age' ? 0 : 12}px 0 4px">${cap(k)}</div>${bars((g[k] || []).slice(0, k === 'gender' ? 3 : 4).map(r => ({ key: LABELS[r.key] && k === 'gender' ? LABELS[r.key] : r.key, value: r.value })), 'of followers')}`).join('');
  const b = p.best_times || {};
  $('#acc-best').innerHTML = (b.slots || []).length
    ? `${b.enough ? '' : `<p class="muted" style="font-size:13px;margin-bottom:8px">Based on ${b.posts_analysed} posts. Post 10+ for a reliable answer</p>`}
       ${bars(b.slots.map(s => ({ key: `${DAYS[s.weekday]} ${String(s.block * 3).padStart(2, '0')}–${String(s.block * 3 + 3).padStart(2, '0')}h`, value: Math.round(s.median_engagement) })), 'of interactions')}`
    : '<p class="muted">No posts yet</p>';
  drawPosts();
}

function drawPosts() {
  const ps = [...(acc.p.posts || [])], sm = acc.p.summary || {}, { key, dir } = acc.sort;
  const val = x => key === 'eng' ? ((x.reach || 0) < 50 ? -1 : x.engagement_on_reach) : key === 'date' ? x.timestamp : x[key];
  ps.sort((m, n) => { const a = val(m) ?? -1, b = val(n) ?? -1; return (a > b ? 1 : a < b ? -1 : 0) * dir; });
  $('#posts-note').textContent = `${ps.length} posts · median ${compact(sm.median_views)} views · ${pct(sm.median_engagement_on_reach)} engagement on reach · click a column to sort`;
  const cols = 'grid-template-columns:56px 1.3fr repeat(8, minmax(56px, .7fr))';
  const h = (k, l, r = true) => `<button class="${acc.sort.key === k ? 'on' : ''}${r ? ' r' : ''}" data-psort="${k}" aria-sort="${acc.sort.key === k ? (dir > 0 ? 'ascending' : 'descending') : 'none'}">${l}${acc.sort.key === k ? `<svg class="icon" style="width:14px;height:14px;${dir > 0 ? 'transform:rotate(180deg)' : ''}"><use href="#i-down"/></svg>` : ''}</button>`;
  $('#acc-posts').innerHTML = ps.length ? `<div class="table"><div class="thead" style="${cols}"><span></span>${h('date', 'Post', false)}${h('views', 'Views')}${h('reach', 'Reach')}${h('likes', 'Likes')}${h('comments', 'Comments')}${h('shares', 'Shares')}${h('saves', 'Saves')}${h('watch_s', 'Watch')}${h('eng', 'Eng. on reach')}</div>
    ${ps.map(x => `<div class="row" style="${cols};height:76px;cursor:default">
      <a href="${esc(x.url)}" target="_blank" rel="noopener" style="position:relative;display:block;width:44px">${x.thumb ? img(x.thumb, 'thumb') : '<span class="thumb"></span>'}${x.id === sm.best_post ? RING : ''}</a>
      <div style="min-width:0"><div class="who-name" style="font-size:13px">${esc(x.caption || '(no caption)')}</div><div class="who-handle">${esc(x.kind)} · ${esc(x.date)}</div></div>
      <span class="num r">${compact(x.views)}</span><span class="num r">${compact(x.reach)}</span><span class="num r">${compact(x.likes)}</span><span class="num r">${compact(x.comments)}</span>
      <span class="num r">${compact(x.shares)}</span><span class="num r">${compact(x.saves)}</span><span class="num r">${x.watch_s != null ? x.watch_s + 's' : '–'}</span><span class="num r${(x.reach || 0) < 50 ? ' muted' : ''}" title="${(x.reach || 0) < 50 ? 'Reach under 50 is too small for a fair rate' : ''}">${(x.reach || 0) < 50 ? '–' : pct(x.engagement_on_reach)}</span></div>`).join('')}</div>`
    : '<div class="empty panel"><h3>No posts yet</h3></div>';
}

$('#view-account').addEventListener('click', e => {
  const d = e.target.closest('[data-days]'), m = e.target.closest('[data-metric]'), s = e.target.closest('[data-psort]');
  if (d && +d.dataset.days !== acc.days) { acc.days = +d.dataset.days; renderAccount(); }
  if (m && m.dataset.metric !== acc.metric) { acc.metric = m.dataset.metric; drawAccount(); }
  if (s) { acc.sort = { key: s.dataset.psort, dir: acc.sort.key === s.dataset.psort ? -acc.sort.dir : -1 }; drawPosts(); }
});

// ---------- routing + events ----------
async function route() {
  const [v, id] = (location.hash.slice(1) || 'discover').split('/');
  const view = ['discover', 'suggestions', 'add', 'lists', 'pipeline', 'campaigns', 'account'].includes(v) ? v : 'discover';
  document.querySelectorAll('[data-section]').forEach(s => s.hidden = s.id !== 'view-' + view);
  document.querySelectorAll('.nav a[data-view]').forEach(a => a.classList.toggle('on', a.dataset.view === view));
  closeProfile();
  if (view === 'suggestions') loadSuggestions();
  if (view === 'lists') { state.list = id || null; renderLists(); }
  if (view === 'pipeline') renderPipeline();
  if (view === 'campaigns') { state.camp = id || null; renderCampaigns(); }
  if (view === 'account') renderAccount();
}

const setF = (id, key) => $(id).onchange = e => { state[key] = e.target.value; load(); };
setF('#f-size', 'size'); setF('#f-er', 'er'); setF('#f-risk', 'risk'); setF('#f-lang', 'lang'); setF('#f-tier', 'tier');
$('#q').addEventListener('input', e => { state.q = e.target.value; clearTimeout(timer); timer = setTimeout(load, 220); });
$('#filters').addEventListener('click', e => {
  const b = e.target.closest('[data-niche]');
  if (!b) return;
  state.niches.has(b.dataset.niche) ? state.niches.delete(b.dataset.niche) : state.niches.add(b.dataset.niche);
  chips(); load();
});
$('#view-discover').addEventListener('click', e => {
  if (e.target.closest('.check, select, #sel-csv')) return;
  if (e.target.closest('#sel-clear')) { state.selected.clear(); return renderDiscover(); }
  if (e.target.closest('#sel-pipe')) return addToPipeline([...state.selected]);
  const s = e.target.closest('[data-sort]');
  if (s) { state.sort = s.dataset.sort; return load(); }
  const r = e.target.closest('[data-user]');
  if (r) openProfile(r.dataset.user);
});
$('#view-discover').addEventListener('change', async e => {
  if (e.target.matches('[data-all]')) { state.rows.forEach(r => e.target.checked ? state.selected.add(r.username) : state.selected.delete(r.username)); return renderDiscover(); }
  if (e.target.dataset.pick) { e.target.checked ? state.selected.add(e.target.dataset.pick) : state.selected.delete(e.target.dataset.pick); return renderDiscover(); }
  if (e.target.id === 'sel-list' && e.target.value) { await addToList(e.target.value, [...state.selected]); state.selected.clear(); renderDiscover(); }
});
$('#view-discover').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset?.user) openProfile(e.target.dataset.user); });
$('#scrim').onclick = closeProfile;
$('#fetch-btn').onclick = fetchHandles;
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeProfile();
  if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) { e.preventDefault(); location.hash = '#discover'; $('#q').focus(); }
});
window.addEventListener('hashchange', route);

async function counts() {
  const [p, c, s] = await Promise.all([api('/api/pipeline'), api('/api/campaigns'), api('/api/suggestions')]);
  state.stages = p.stages;
  $('#nav-pipe').textContent = p.items.length || '';
  $('#nav-camps').textContent = c.length || '';
  $('#nav-sugg').textContent = s.length || '';
}

async function boot(first = true) {
  const all = (await api('/api/creators')).results;
  state.saved = new Set(all.map(r => r.username));
  $('#nav-count').textContent = all.length;
  const latest = all.map(r => r.fetched_at).sort().at(-1);
  $('#foot-sync').textContent = latest ? 'Synced ' + ago(latest) : 'No creators yet';
  await Promise.all([refreshLists(), counts()]);
  if (first) { const cfg = await api('/api/config'); if (cfg.niches?.length) NICHES = cfg.niches; chips(); route(); }
  load();
}
boot();
