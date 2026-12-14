{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  get(k, d){ try { const v = localStorage.getItem('mt.' + k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem('mt.' + k, JSON.stringify(v)); } catch(e){} }
};
const bump = k => { const s = store.get('stats', {}); s[k] = (s[k] || 0) + 1; store.set('stats', s); };

let D, idx = {}, state, ride = null, gpsWatch = null, tick = null;

const fmt = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; let h = Math.floor(m / 60), mm = m % 60; const ap = h < 12 ? 'AM' : 'PM'; h = h % 12 || 12; return h + ':' + String(mm).padStart(2, '0') + ' ' + ap; };
const fmtS = m => fmt(m).replace(/ (AM|PM)/, (x, a) => a === 'AM' ? 'a' : 'p');
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const dayOff = s => { const [y, m, d] = s.split('-').map(Number); const [by, bm, bd] = D.base.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(by, bm - 1, bd)) / 864e5); };
const offDate = o => { const [by, bm, bd] = D.base.split('-').map(Number); return new Date(by, bm - 1, bd + o); };
const nowMin = o => (Date.now() - offDate(o).getTime()) / 6e4;
const todayStr = () => ymd(new Date());
const dist = (a, b, c, d) => { const R = 6371e3, r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r; return Math.sqrt(x * x + y * y) * R; };

const FAV = [['New York Penn', 'Princeton Jct', 'Princeton Jct'], ['New York Penn', 'Secaucus Jct', 'Secaucus']];

function pair(){
  if (state.route === 'c') return [state.cf, state.ct];
  const [a, b] = FAV[state.route].map(n => idx[n]);
  return state.dir ? [a, b] : [b, a];
}

function tripsFor(dateStr, f, t){
  const o = dayOff(dateStr), out = [];
  const scan = (so, shift) => {
    D.trips.forEach((tr, ti) => {
      if (!D.svc[tr[1]].includes(so)) return;
      const p = D.pats[tr[0]], i = p.indexOf(f), j = p.indexOf(t);
      if (i < 0 || j <= i) return;
      const dep = tr[4] + tr[5 + i] - shift;
      if (shift && dep < 0) return;
      out.push({ ti, so, i, j, dep, arr: tr[4] + tr[5 + j] - shift, n: j - i - 1, train: tr[3], route: D.routes[tr[2]][0] });
    });
  };
  scan(o, 0); scan(o - 1, 1440);
  out.sort((a, b) => a.dep - b.dep);
  const mx = Math.max(0, ...out.map(x => x.n));
  out.forEach(x => { x.tag = mx >= 4; x.exp = x.tag && x.n <= mx * 0.6; });
  return out;
}

function renderRoutes(){
  $('routes').innerHTML = FAV.map(([a, b, s], k) => {
    const on = state.route === k;
    const lbl = on ? (state.dir ? 'Penn to ' + s : s + ' to Penn') : 'Penn / ' + s;
    return `<button class="route${on ? ' on' : ''}" data-r="${k}"><b>${esc(lbl)}</b><span>${on ? 'Tap again to reverse' : 'Tap to switch'}</span></button>`;
  }).join('');
  $('other').classList.toggle('on', state.route === 'c');
  $('custom').hidden = state.route !== 'c';
}

function renderList(){
  renderRoutes();
  const [f, t] = pair(), L = tripsFor(state.date, f, t), today = state.date === todayStr();
  const nm = today ? nowMin(dayOff(state.date)) : -1;
  let nextK = -1;
  const pick = state.time ? +state.time.slice(0, 2) * 60 + +state.time.slice(3, 5) : (today ? nm - 1 : -1);
  if (pick >= 0) nextK = L.findIndex(x => x.dep >= pick);
  if (pick >= 0 && nextK < 0) nextK = L.length;
  const d = new Date(state.date + 'T12:00');
  const head = `<div class="dir">${esc(D.stops[f][0])} to ${esc(D.stops[t][0])} · ${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</div>`;
  $('list').innerHTML = head + (L.length ? L.map((x, k) => {
    const cls = k === nextK ? ' next' : today && !state.time && k < nextK ? ' past' : '';
    return `<button class="card${cls}" data-k="${k}"><div class="trow"><span class="t">${fmtS(x.dep)} <small>arr ${fmtS(x.arr)} · ${Math.round(x.arr - x.dep)} min</small></span>${x.tag ? `<span class="tag${x.exp ? ' x' : ''}">${x.exp ? 'Express' : 'Local'}</span>` : ''}</div><div class="meta">${x.n ? x.n + (x.n === 1 ? " stop" : " stops") + " between" : "Nonstop"}${today && !state.time && x.dep >= nm ? ' · in ' + Math.round(x.dep - nm) + ' min' : ''} · Train ${esc(x.train)}${x.route !== 'Northeast Corridor' ? ' · ' + esc(x.route) : ''}</div></button>`;
  }).join('') : '<div class="empty">No trains between these stations on this date in the timetable.</div>');
  $('list').onclick = e => { const c = e.target.closest('.card'); if (c) openRide(L[+c.dataset.k]); };
  if (nextK >= L.length && L.length) $('list').insertAdjacentHTML('beforeend', '<div class="empty">No more trains after this time on this date.</div>');
  if (nextK > 0) { const el = $('list').querySelector('.next'); if (el) el.scrollIntoView({ block: 'center' }); }
  else window.scrollTo(0, 0);
}

function show(v){
  ['list', 'ride', 'glance'].forEach(x => $(x).hidden = x !== v);
  document.querySelector('header').hidden = v !== 'list';
  clearInterval(tick); tick = null;
  if (v !== 'list') tick = setInterval(renderRide, 15000);
  if (v === 'list') stopGps();
}

function openRide(x){
  const tr = D.trips[x.ti];
  ride = { ti: x.ti, so: x.so, i: x.i, j: x.j, delay: 0, train: tr[3], t0: tr[4] };
  const pos = calc();
  if (pos.live) { store.set('ride', ride); bump('rides'); }
  show('ride'); renderRide(); window.scrollTo(0, 0);
}

function calc(){
  const tr = D.trips[ride.ti], p = D.pats[tr[0]];
  const T = p.map((_, k) => tr[4] + tr[5 + k] + ride.delay);
  const now = nowMin(ride.so);
  const live = now >= T[0] - 45 && now <= T[T.length - 1] + 20;
  let k = -1; T.forEach((v, n) => { if (v <= now) k = n; });
  const at = k >= 0 && now - T[k] < 1;
  return { p, T, now, live, k, at };
}

function renderRide(){
  if (!ride) return;
  const { p, T, now, live, k, at } = calc(), { i, j } = ride;
  const S = D.stops, dest = S[p[j]][0], from = S[p[i]][0];
  $('rtitle').innerHTML = `<b>${fmtS(T[i] - ride.delay)} ${esc(from)} to ${esc(dest)}</b>Train ${esc(ride.train)} · ${offDate(ride.so).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`;
  let n, l, s, frac = 0, idle = false, g;
  if (!live) {
    idle = true; n = (j - i) + ' stops'; l = Math.round(T[j] - T[i]) + ' min ride, arrives ' + fmt(T[j]);
    s = now < T[0] ? 'Not running yet. Position shows when this train runs' : 'This train has finished its run';
    g = null;
  } else if (k < i) {
    n = (j - i) + ' stops'; const w = Math.round(T[i] - now);
    l = w > 0 ? 'Leaves ' + from + ' in ' + w + ' min' : 'Leaving ' + from + ' now';
    s = k < 0 ? 'Not yet departed ' + S[p[0]][0] : (at ? 'At ' : 'After ') + S[p[k]][0];
    g = [j - i, 'stops to go', 'Leaves ' + fmt(T[i])];
  } else if (k >= j) {
    n = 'Arrived'; l = dest + ' at ' + fmt(T[j]); s = 'Have a good one'; frac = 1;
    g = [0, 'stops left', 'Arrived at ' + dest];
  } else {
    const left = j - k, mins = Math.max(0, Math.round(T[j] - now));
    n = left + (left === 1 ? ' stop' : ' stops'); l = mins + ' min to ' + dest + ', ' + fmt(T[j]);
    s = at ? 'At ' + S[p[k]][0] : 'Next: ' + S[p[k + 1]][0] + ' at ' + fmt(T[k + 1]);
    frac = Math.min(1, Math.max(0, (now - T[i]) / (T[j] - T[i])));
    g = [left, left === 1 ? 'stop left' : 'stops left', s];
  }
  const late = ride.delay ? ' · ' + (ride.delay > 0 ? ride.delay + ' min late' : (-ride.delay) + ' min early') : '';
  $('big').className = 'big' + (idle ? ' idle' : '');
  $('big').innerHTML = `<div class="n">${esc(n)}</div><div class="l">${esc(l)}</div><div class="s">${esc(s + late)}</div><div class="log"><i style="width:${Math.round(frac * 100)}%"></i></div>`;
  $('stops').innerHTML = p.map((sid, m) => {
    let c = m < i || m > j ? 'out' : '';
    if (live && m <= k) c += ' done';
    if (live && m === k && (at || k === j)) c += ' now';
    if (m === j) c += ' end';
    const delayed = ride.delay && live ? `<s>${fmtS(T[m])}</s>` : '';
    const row = `<li class="${c}" data-m="${m}"><span class="d"></span><span class="nm">${esc(S[sid][0])}</span><span class="tm">${fmtS(T[m] - ride.delay)}${delayed}</span></li>`;
    const btw = live && m === k && !at && k < p.length - 1 ? `<li class="btw">Between ${esc(S[sid][0])} and ${esc(S[p[m + 1]][0])}</li>` : '';
    return row + btw;
  }).join('');
  $('hint').hidden = !live;
  $('gps').hidden = !live;
  if (!$('glance').hidden) renderGlance(g, frac);
  ride.g = g; ride.frac = frac;
}

function renderGlance(g, frac){
  if (!g) { show('ride'); return; }
  $('glance').innerHTML = `<div class="n">${g[0]}</div><div class="l">${esc(g[1])}</div><div class="s">${esc(g[2])}</div><div class="log"><i style="width:${Math.round(frac * 100)}%"></i></div><p class="s">Tap to see all stops</p>`;
}

function sheet(html, bind){ $('sheet').innerHTML = html; $('sheet').hidden = false; bind($('sheet')); }
const closeSheet = () => { $('sheet').hidden = true; };

function fixAt(m){
  const { T, now, live } = calc();
  if (!live) return;
  const name = D.stops[D.pats[D.trips[ride.ti][0]][m]][0];
  sheet(`<h3>At ${esc(name)} now?</h3><div class="meta">Later stops shift to match. Scheduled ${fmt(T[m] - ride.delay)}.</div><div class="row"><button class="chip on" id="sy">Yes, I'm here</button><button class="chip" id="sn">Cancel</button></div>${ride.delay ? '<div class="row"><button class="chip" id="sr">Back to schedule</button></div>' : ''}`, el => {
    el.querySelector('#sy').onclick = () => { ride.delay = Math.round(now - (T[m] - ride.delay)); store.set('ride', ride); bump('fixes'); closeSheet(); renderRide(); };
    el.querySelector('#sn').onclick = closeSheet;
    const r = el.querySelector('#sr'); if (r) r.onclick = () => { ride.delay = 0; store.set('ride', ride); closeSheet(); renderRide(); };
  });
}

function stopGps(){ if (gpsWatch != null && navigator.geolocation) navigator.geolocation.clearWatch(gpsWatch); gpsWatch = null; $('gps').textContent = 'GPS off'; $('gps').classList.remove('on'); }
function startGps(){
  if (!navigator.geolocation) { $('gps').textContent = 'No GPS'; return; }
  $('gps').textContent = 'GPS on'; $('gps').classList.add('on');
  gpsWatch = navigator.geolocation.watchPosition(pos => {
    if (!ride) return;
    const { latitude: la, longitude: lo, accuracy: ac } = pos.coords;
    if (ac > 300) { $('gps').textContent = 'GPS weak'; return; }
    const { p, T, now, k } = calc();
    let best = -1, bd = 1e9;
    p.forEach((sid, m) => { const d = dist(la, lo, D.stops[sid][1], D.stops[sid][2]); if (d < bd) { bd = d; best = m; } });
    if (bd > 400) { $('gps').textContent = 'GPS on'; return; }
    $('gps').textContent = 'GPS: ' + D.stops[p[best]][0];
    if (best !== k && best >= k - 2) { ride.delay = Math.round(now - (T[best] - ride.delay)); store.set('ride', ride); bump('gps'); renderRide(); }
  }, () => { $('gps').textContent = 'GPS blocked'; stopGps(); $('gps').textContent = 'GPS blocked'; }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
}

function renderFoot(){
  const e = D.end, end = new Date(+e.slice(0, 4), +e.slice(4, 6) - 1, +e.slice(6));
  const days = Math.round((end - new Date()) / 864e5);
  const warn = days <= 14;
  $('foot').className = warn ? 'warn' : '';
  $('foot').innerHTML = (warn ? `<b>Timetable ends ${end.toLocaleDateString()}. A refresh is due.</b><br>` : '') +
    `NJ Transit timetable, updated ${esc(D.built)}, valid to ${end.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}. Scheduled times, not live. Not an official NJ Transit app.`;
}

function bind(){
  $('routes').onclick = e => { const b = e.target.closest('.route'); if (!b) return; const r = +b.dataset.r; if (state.route === r) state.dir = 1 - state.dir; else state.route = r; save(); renderList(); };
  $('flip').onclick = () => { if (state.route === 'c') [state.cf, state.ct] = [state.ct, state.cf]; else state.dir = 1 - state.dir; save(); syncSel(); renderList(); };
  $('date').onchange = e => { if (e.target.value) { state.date = e.target.value; renderList(); } };
  $('today').onclick = () => { state.date = todayStr(); state.time = ''; $('date').value = state.date; $('time').value = ''; renderList(); };
  $('time').onchange = e => { state.time = e.target.value; renderList(); };
  $('other').onclick = () => { state.route = state.route === 'c' ? 0 : 'c'; save(); renderList(); };
  $('from').onchange = e => { state.cf = +e.target.value; save(); renderList(); };
  $('to').onchange = e => { state.ct = +e.target.value; save(); renderList(); };
  $('back').onclick = () => { store.set('ride', null); ride = null; show('list'); renderList(); };
  $('gps').onclick = () => gpsWatch == null ? startGps() : stopGps();
  $('stops').onclick = e => { const li = e.target.closest('li[data-m]'); if (li) fixAt(+li.dataset.m); };
  $('big').onclick = () => { if (ride && ride.g) { show('glance'); renderGlance(ride.g, ride.frac); } };
  $('glance').onclick = () => { show('ride'); renderRide(); };
  $('foot').onclick = () => { const s = store.get('stats', {}); sheet(`<h3>Your usage</h3><div class="meta">On this phone only. Opens ${s.opens || 0} · Rides ${s.rides || 0} · Stop fixes ${s.fixes || 0} · GPS snaps ${s.gps || 0}</div><div class="row"><button class="chip" id="sc">Close</button></div>`, el => el.querySelector('#sc').onclick = closeSheet); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (ride) renderRide(); else renderList(); } });
}
function save(){ store.set('state', { route: state.route, dir: state.dir, cf: state.cf, ct: state.ct }); }
function syncSel(){ $('from').value = state.cf; $('to').value = state.ct; }

async function load(){
  let res;
  try { res = await fetch('data.json', { cache: 'no-cache' }); } catch(e) { res = await caches.match('data.json'); }
  D = await res.json();
  D.stops.forEach((s, k) => idx[s[0]] = k);
  const h = new Date().getHours();
  const saved = store.get('state', null);
  state = Object.assign({ route: 0, dir: h >= 12 ? 1 : 0, cf: idx['New York Penn'], ct: idx['Princeton Jct'] }, saved || {});
  if (saved) state.dir = h >= 12 ? 1 : 0;
  state.date = todayStr(); state.time = '';
  $('date').value = state.date;
  const opts = D.stops.map((s, k) => [s[0], k]).sort().map(([n, k]) => `<option value="${k}">${esc(n)}</option>`).join('');
  $('from').innerHTML = opts; $('to').innerHTML = opts; syncSel();
  bind(); renderFoot(); bump('opens');
  const r = store.get('ride', null);
  if (r && D.trips[r.ti] && D.trips[r.ti][3] === r.train && D.trips[r.ti][4] === r.t0) {
    ride = r;
    if (calc().live) { show('ride'); renderRide(); return; }
    ride = null; store.set('ride', null);
  }
  show('list'); renderList();
}

load().catch(e => { $('list').innerHTML = '<div class="empty">Could not load the timetable. Connect once to download it.</div>'; console.error(e); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
