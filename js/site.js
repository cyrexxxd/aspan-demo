/* Сайт пациента. Вся логика записи в window.Aspan, здесь только экран и состояние формы.
   Введённое людьми выводится через textContent (функция h), innerHTML не используется. */
(function () {
  'use strict';
  const A = window.Aspan, D = window.ASPAN_DATA, I = window.ASPAN_I18N, Sky = window.AspanSky, C = D.clinic;
  const $ = id => document.getElementById(id), qs = new URLSearchParams(location.search);
  const m0 = /^(\d{4}-\d\d-\d\d)T(\d\d:\d\d)$/.exec(qs.get('now') || ''); if (m0) A.setNow(m0[1], m0[2]);
  const store = { get(k) { try { return localStorage.getItem(k) } catch { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch { /* приватный режим */ } } };

  /* Язык */
  const pickLang = () => { const q = qs.get('lang'); if (q === 'kz' || q === 'ru') { store.set('aspan-lang', q); return q } return store.get('aspan-lang') === 'kz' ? 'kz' : 'ru' };
  let lang = pickLang();
  const L = () => lang === 'kz' ? 1 : 0;
  const t = (k, v) => I.ui[k][L()].replace(/\{(\w+)\}/g, (_, x) => v && v[x] != null ? v[x] : '');
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const nb = s => s.replace(/ /g, '\u00a0'), money = n => nb(A.money(n));

  /* DOM */
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v; else e.setAttribute(k, v === true ? '' : v) }
    e.append(...kids.flat(3).filter(x => x != null && x !== false)); return e;
  }
  function icon(id) { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use'); s.setAttribute('class', 'ico'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#' + id); s.append(u); return s }
  /* Перерисовка без потери фокуса и прокрутки внутренних лент */
  function redraw(box, nodes) {
    const a = document.activeElement, key = a && box.contains(a) && a.dataset.k, sc = [...box.querySelectorAll('[data-scroll]')].map(e => [e.dataset.scroll, e.scrollLeft]), opened = !!box.querySelector('.msg[open]');
    box.replaceChildren(...[nodes].flat(3).filter(Boolean));
    for (const [k, x] of sc) { const e = box.querySelector(`[data-scroll="${k}"]`); if (e) e.scrollLeft = x }
    if (opened) { const e = box.querySelector('.msg'); if (e) e.open = true }
    if (key) { const e = box.querySelector(`[data-k="${key}"]`); if (e && !e.disabled) e.focus({ preventScroll: true }) }
  }
  const say = s => { const e = $('live'); e.textContent = ''; setTimeout(() => { e.textContent = s }, 60) };
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scrollTo = el => { const y = el.getBoundingClientRect().top; if (y < 60 || y > (innerWidth < 1000 ? 130 : innerHeight * .5)) window.scrollBy({ top: y - 84, behavior: reduced() ? 'auto' : 'smooth' }) };

  /* Даты и названия */
  const toMin = x => +x.slice(0, 2) * 60 + +x.slice(3), toTime = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const wd = d => new Date(d + 'T00:00:00Z').getUTCDay();
  const dateText = d => `${+d.slice(8)}\u00a0${I.months[L()][+d.slice(5, 7) - 1]}`;
  const dayText = d => { const n = A.now().date; return d === n ? t('today') : d === A.addDays(n, 1) ? t('tomorrow') : dateText(d) };
  /* Окна после полуночи люди относят к разным суткам, поэтому ночь всегда называем обеими датами */
  function nightText(d, x) {
    if (x >= '08:00') return ''; if (x >= '06:00') return t('early', { d: dateText(d) });
    const p = A.addDays(d, -1), a = +p.slice(8), b = +d.slice(8), ma = +p.slice(5, 7) - 1, mb = +d.slice(5, 7) - 1, N = '\u00a0', M = I.months[0];
    if (lang === 'kz') return `${ma === mb ? `${a}-${I.kzFrom[a % 10 || a]}` : `${a}${N}${I.kzMonthFrom[ma]}`} ${b}${N}${I.kzMonthTo[mb]} қараған түні`;
    return `в${N}ночь с${N}${a}${ma === mb ? '' : N + M[ma]} на${N}${b}${N}${M[mb]}`;
  }
  /* Короткая форма для липкой панели: «02:00, ночь на 26 декабря» */
  const whenBar = (d, x) => x < '06:00' ? t('barNight', { t: x, d: lang === 'kz' ? `${+d.slice(8)}\u00a0${I.kzMonthTo[+d.slice(5, 7) - 1]}` : dateText(d) }) : t('at', { d: dayText(d), t: x });
  const whenPlain = (d, x) => t('at', { d: dayText(d), t: x });
  const whenAs = f => (d, x) => x < '08:00' ? `${x}, ${nightText(d, x)}` : t('at', { d: f(d), t: x });
  const whenShort = whenAs(dayText), whenFull = whenAs(dateText);
  const sName = id => D.byId[id][lang], hasContrast = ids => ids.some(i => D.byId[i].contrast);
  const address = () => lang === 'kz' ? C.addressKz : C.address;
  const contactLinks = () => h('div', { class: 'row' }, h('a', { class: 'btn btn-main', href: 'tel:' + C.phones[0].replace(/ /g, '') }, t('call')), h('a', { class: 'btn btn-line', href: 'https://wa.me/' + C.whatsapp, target: '_blank', rel: 'noopener' }, t('wa')));
  function studyOptions(sel, value) {
    sel.replaceChildren(...D.groups.map(g => h('optgroup', { label: g[lang] }, D.studies.filter(s => s.group === g.id).map(s => h('option', { value: s.id }, s[lang]))))); sel.value = value; showPick(sel);
  }
  /* Родной список не умеет переносить строки, поэтому название показывает подпись под прозрачным select */
  function showPick(sel) { $(sel.id + '-text').textContent = D.byId[sel.value][lang] }

  /* ---------- Небо и первый экран ---------- */
  const H = { id: 'lumbar', pos: 0, slot: null, cells: [] };
  const hero = $('hero'), track = $('track'), handle = $('handle'), flag = $('flag'), ringHit = $('ring-hit');
  let geo = null;
  function layout() {
    const hr = hero.getBoundingClientRect(), tr = track.getBoundingClientRect(), gr = $('ground').getBoundingClientRect(), cr = $('hero-copy').getBoundingClientRect(), h1 = $('h-hero').getBoundingClientRect();
    const w = hr.width, wide = w >= 900, ground = gr.top - hr.top, copyB = cr.bottom - hr.top, r = wide ? Math.min(76, ground * .125) : Math.min(34, (ground - copyB) * .19);
    const mountain = wide ? Math.min(300, ground * .47) : Math.min(140, (ground - copyB) * .60);
    geo = { w, h: hr.height, wide, ground, r, mountain, tw: tr.width, x0: wide ? w * .565 : tr.left - hr.left, xw: wide ? w * .37 : tr.width, hi: wide ? Math.max(84 + r, ground * .24) : copyB + r + 10, lo: ground - mountain * (wide ? .42 : .5),
      calm: [h1.left - hr.left + h1.width * .42, (h1.top + cr.bottom) / 2 - hr.top, h1.width * .62, cr.height * .95] };
  }
  const ringAt = hours => { const a = Sky.altitude(hours); return { x: Math.max(geo.r + 6, Math.min(geo.w - geo.r - 6, geo.x0 + geo.xw * hours / 24)), y: geo.lo - (geo.lo - geo.hi) * a } };
  const sky = Sky.create($('sky-canvas'), hours => ({ w: geo.w, h: geo.h, ground: geo.ground, mountain: geo.mountain, r: geo.r, calm: geo.calm, ...ringAt(hours) }));
  const snap = p => Math.max(0, Math.min(1410, Math.round(p / 30) * 30));

  function readCells() {
    const n = A.now(), nm = toMin(n.time), d0 = A.day(n.date, [H.id]), d1 = A.day(A.addDays(n.date, 1), [H.id]);
    H.cells = d0.map((c, i) => i * 30 > nm ? { ...c, date: n.date } : { ...d1[i], date: A.addDays(n.date, 1) });
  }
  /* Свободное окно в выбранный час или первое после него */
  function slotFrom(min) {
    const c = H.cells[min / 30]; if (c.free) return c; const last = A.addDays(A.now().date, A.HORIZON - 1);
    for (let d = c.date; d <= last; d = A.addDays(d, 1)) { const s = A.day(d, [H.id]).find(x => x.free && (d > c.date || toMin(x.time) > min)); if (s) return { ...s, date: d } }
    return A.next([H.id]);
  }
  function drawBars() {
    const out = []; let run = null;
    H.cells.forEach((c, i) => { if (c.free) { run = null; out.push(h('i', { class: 'open', style: `left:${i / 48 * 100}%` })) } else if (run) run.n++; else { run = { i, n: 1 }; out.push(run) } });
    $('bars').replaceChildren(...out.map(x => x instanceof Node ? x : h('i', { class: 'cloud', style: `left:${x.i / 48 * 100}%;width:${x.n / 48 * 100}%` })));
    const s = D.byId[H.id]; $('zones').replaceChildren(...[['0:00', s.night, 8], ['8:00', s.day, 12], ['20:00', s.night, 4]].map(([a, p, n]) => h('span', { style: `flex-basis:${n / 24 * 100}%` }, h('b', {}, a), money(p))), h('b', { class: 'zone-end' }, '24:00'));
  }
  let shown = -1;
  function paintHero(force) {
    const hours = H.pos / 60, min = snap(H.pos), x = (H.pos + 15) / 1440 * geo.tw;
    flag.textContent = H.cells[min / 30].time; handle.style.transform = `translateX(${x}px)`; const half = flag.offsetWidth / 2, over = Math.min(0, x + 12 - half) + Math.max(0, x + half - geo.tw - 12); flag.style.transform = `translateX(calc(-50% - ${over}px))`;
    const r = ringAt(hours); ringHit.style.transform = `translate(${r.x}px,${r.y}px)`; ringHit.style.setProperty('--r', geo.r + 'px'); sky.draw(hours);
    if (min === shown && !force) return; shown = min;
    const cell = H.cells[min / 30], s = D.byId[H.id], slot = H.slot = slotFrom(min), book = $('hero-book');
    handle.classList.toggle('is-busy', !cell.free);
    handle.setAttribute('aria-valuenow', min); handle.setAttribute('aria-valuetext', `${whenPlain(cell.date, cell.time)}, ${cell.time < '08:00' ? nightText(cell.date, cell.time) + ', ' : ''}${t(cell.free ? 'free' : 'busy')}, ${A.money(cell.price)}`);
    document.querySelector('meta[name=theme-color]').content = Sky.css(hours).match(/rgb\([^)]+\)/)[0];
    const pn = $('dock-price-note'), save = s.day - s.night;
    if (!slot) { $('dock-price').textContent = money(cell.price); pn.textContent = ''; $('dock-when').textContent = t('heroNone'); $('dock-when-note').textContent = t('heroNoneNote'); book.disabled = true; book.textContent = t('heroBook'); return }
    $('dock-price').textContent = money(slot.price);
    if (!save) pn.textContent = t('samePrice'); else if (slot.night) pn.textContent = t('nightSave', { p: money(save) }); else pn.replaceChildren(h('button', { type: 'button', class: 'link', onclick: toNight }, t('nightTo', { p: money(s.night) })));
    const same = slot.time === cell.time && slot.date === cell.date, n = A.next([H.id]);
    $('dock-when').textContent = cap(t('heroAt', { d: dayText(slot.date), t: slot.time }));
    const night = nightText(slot.date, slot.time);
    $('dock-when-note').textContent = night ? (same ? '' : t('heroShift', { t: cell.time }) + ', ') + (same ? cap(night) : night) : !same ? t('heroShift', { t: cell.time }) : n && n.date === slot.date && n.time === slot.time ? t('heroNearest') : t('heroChosen');
    book.disabled = false; book.textContent = same ? t('heroBook') : t('heroBookAt', { t: slot.time });
  }
  let anim = 0;
  function moveTo(pos, animate) {
    cancelAnimationFrame(anim); pos = Math.max(0, Math.min(1410, pos)); if (!animate || reduced()) { H.pos = pos; paintHero(); return }
    const from = H.pos, t0 = performance.now(); (function step(now) { const k = Math.min(1, Math.max(0, (now - t0) / 280)); H.pos = from + (pos - from) * (1 - Math.pow(1 - k, 4)); paintHero(); if (k < 1) anim = requestAnimationFrame(step) })(t0);
  }
  function toNight(e) { const n = A.next([H.id], { night: true }); if (!n) return; const tapped = e.detail > 0; const c = H.cells.find(x => x.free && x.night && toMin(x.time) >= 1200) || H.cells.find(x => x.free && x.night) || n; moveTo(toMin(c.time), tapped); $('hero-book').focus({ preventScroll: true }) }
  /* Перетаскивание 1:1. Вертикальный жест остаётся прокруткой страницы (touch-action: pan-y). */
  function drag(el, width, jump) {
    let g = null; const at = x => { const r = track.getBoundingClientRect(); return (x - r.left) / r.width * 1440 - 15 };
    el.addEventListener('pointerdown', e => { if (g || e.button) return; const onHandle = !jump || handle.contains(e.target); g = { id: e.pointerId, x: e.clientX, start: H.pos, from: onHandle ? H.pos : at(e.clientX), on: false, onHandle }; cancelAnimationFrame(anim); el.setPointerCapture(e.pointerId) });
    el.addEventListener('pointermove', e => { if (!g || e.pointerId !== g.id) return; const dx = e.clientX - g.x; if (!g.on) { if (Math.abs(dx) < 4) return; g.on = true; hero.classList.add('is-drag') } H.pos = Math.max(0, Math.min(1410, g.from + dx / width() * 1440)); paintHero() });
    const end = e => { if (!g || e.pointerId !== g.id) return; const was = g; g = null; hero.classList.remove('is-drag'); if (e.type === 'pointercancel') return moveTo(was.start, was.on); if (was.on) moveTo(snap(H.pos), true); else if (e.type === 'pointerup' && !was.onHandle) moveTo(snap(was.from), true); if (jump && e.type === 'pointerup') handle.focus({ preventScroll: true }) };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  function initHero() {
    drag(track, () => geo.tw, true); drag(ringHit, () => geo.xw, false);
    handle.addEventListener('keydown', e => { const p = snap(H.pos), to = { ArrowRight: p + 30, ArrowUp: p + 30, ArrowLeft: p - 30, ArrowDown: p - 30, PageUp: p + 120, PageDown: p - 120, Home: 0, End: 1410 }[e.key]; if (to == null) return; e.preventDefault(); moveTo(to) });
    $('hero-study').addEventListener('change', e => { H.id = e.target.value; showPick(e.target); $('prep-study').value = H.id; drawPrep(); refreshHero() });
    $('hero-book').addEventListener('click', () => { if (H.slot) startWith(H.id, H.slot) });
    readCells(); const n = A.next([H.id]); H.pos = n ? toMin(n.time) : 720; layout(); drawBars(); paintHero(true);
    new ResizeObserver(() => { layout(); paintHero(true) }).observe(hero);
  }
  function refreshHero() { readCells(); drawBars(); paintHero(true) }

  /* ---------- Запись ---------- */
  const blank = () => ({ sid: Math.random().toString(36).slice(2, 9), reask: false, step: 1, max: 1, studies: [], group: 'spine', q: '', safety: { weight: '' }, date: null, time: null, name: '', phone: '', earlier: false, err: {}, note: null, booked: null });
  let S = blank();
  const sheet = $('sheet'), CHECKS = ['pacemaker', 'metal', 'pregnant', 'claustro', 'child'], CCHECKS = ['allergy', 'kidney'];
  const safetyData = () => { const o = { weight: Number(String(S.safety.weight).replace(',', '.')) }; for (const k of [...CHECKS, ...(hasContrast(S.studies) ? CCHECKS : [])]) if (S.safety[k]) o[k] = true; return o };
  const weightOk = () => { const w = safetyData().weight; return S.safety.weight !== '' && w >= 1 && w <= 400 };
  const slotFree = () => !!(S.date && S.time && S.studies.length && A.day(S.date, S.studies).find(x => x.time === S.time)?.free);
  const safeOk = () => weightOk() && A.safety(safetyData(), S.studies).ok;
  /* Дальше вопросов о безопасности нельзя пройти ни кнопкой, ни историей браузера */
  const allowed = n => n > 1 && !S.studies.length ? 1 : n > 2 && !safeOk() ? 2 : n > 3 && !slotFree() ? 3 : n;
  /* Черновик живёт до закрытия вкладки. Вес и отметки о здоровье намеренно не сохраняем: после обновления спросим снова. */
  const DRAFT = 'aspan-draft', KEEP = ['sid', 'step', 'studies', 'group', 'date', 'time', 'name', 'phone', 'earlier', 'booked'];
  function persist() { try { sessionStorage.setItem(DRAFT, JSON.stringify(Object.fromEntries(KEEP.map(k => [k, S[k]])))) } catch { /* приватный режим */ } }
  function restore() {
    let d; try { d = JSON.parse(sessionStorage.getItem(DRAFT)) } catch { /* повреждён */ } if (!d || typeof d !== 'object' || !Array.isArray(d.studies)) return;
    const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
    if (d.booked) { try { A.get(d.booked); S.booked = d.booked; S.sid = str(d.sid, 12) || S.sid; return } catch { return } }
    S.sid = str(d.sid, 12) || S.sid; S.studies = [...new Set(d.studies)].filter(x => D.byId[x]).slice(0, A.MAX_STUDIES); if (D.groups.some(g => g.id === d.group)) S.group = d.group;
    S.name = str(d.name, 60); S.phone = str(d.phone, 24); S.earlier = d.earlier === true; const n = A.now().date;
    if (/^\d{4}-\d\d-\d\d$/.test(d.date) && d.date >= n && d.date < A.addDays(n, A.HORIZON)) S.date = d.date;
    if (S.date && /^\d\d:\d\d$/.test(d.time)) { S.time = d.time; if (!slotFree()) { S.time = null; S.note = { kind: 'bad', text: t('gone', { t: d.time }), near: true } } }
    S.step = S.max = allowed(Math.min(4, Math.max(1, Number(d.step) || 1))); S.reask = S.step === 2 && d.step >= 2;
  }
  const nearest = () => { const n = S.studies.length && A.next(S.studies); return n || null };

  function startWith(ids, slot) { ids = [].concat(ids); const keep = S.booked ? blank() : S; S = { ...keep, studies: ids, group: D.byId[ids[0]].group, q: '', err: {}, note: null, date: slot ? slot.date : null, time: slot ? slot.time : null, booked: null }; go(2) }
  function go(n, opt = {}) {
    n = allowed(n); if (n > 2) S.reask = false;
    if (n === 3 && !S.date) { const x = nearest(); S.date = x ? x.date : A.now().date }
    S.step = n; S.max = Math.max(S.max, n); S.err = opt.err || {}; if (!opt.keepNote) S.note = null; if (!opt.pop) try { history.pushState({ step: n, sid: S.sid }, '') } catch { /* file:// в старых браузерах */ }
    drawSheet(); drawSum(); const t0 = sheet.querySelector('[data-head]'); if (t0) t0.focus({ preventScroll: true }); scrollTo(sheet);
    if (S.note) say(S.note.text);
  }
  const fail = (err, id) => { S.err = err; drawSheet(); const e = $(id); if (e) e.focus() };
  function next() {
    if (S.step === 1) return S.studies.length ? go(2, { keepNote: true }) : fail({ study: t('e_study') }, 'search');
    if (S.step === 2) { if (!weightOk()) return fail({ weight: t('e_weight') }, 'weight'); if (!A.safety(safetyData(), S.studies).ok) { const o = $('safety-out'); o.focus({ preventScroll: true }); return o.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }) } return go(slotFree() ? 4 : 3, { keepNote: true }) }
    if (S.step === 3) return slotFree() ? go(4) : (S.err = { slot: t('e_slot') }, drawSheet(), say(t('e_slot')));
    submit();
  }
  function submit() {
    if (S.booked) return; if (allowed(4) < 4) return S.time && !slotFree() && safeOk() ? lostSlot() : go(allowed(4), { keepNote: true });
    const err = {}; if (S.name.trim().length < 2) err.name = t('e_name'); if (!A.normPhone(S.phone)) err.phone = t('e_phone');
    if (err.name || err.phone) return fail(err, err.name ? 'name' : 'phone');
    try { const b = A.create({ studyIds: S.studies, date: S.date, time: S.time, name: S.name, phone: S.phone, lang, wantEarlier: S.earlier, safety: safetyData(), source: 'site' }); S.booked = b.id; S.safety = { weight: '' }; $('l-code').value = b.code; $('l-phone').value = b.phone.slice(-5).replace(/\D/g, ''); drawSheet(); drawSum(); sheet.querySelector('[data-head]').focus({ preventScroll: true }); scrollTo(sheet) }
    catch (e) {
      if (e.code === 'TAKEN') return lostSlot();
      if (e.code === 'BAD_NAME') return fail({ name: t('e_name') }, 'name'); if (e.code === 'BAD_PHONE') return fail({ phone: t('e_phone') }, 'phone'); if (e.code === 'UNSAFE') return go(2);
      S.err = { any: t('e_any') }; drawSheet();
    }
  }
  function lostSlot() { const was = S.time; S.time = null; S.note = { kind: 'bad', text: t('taken', { t: was }), near: true }; go(3, { keepNote: true }) }
  function setStudies(ids) { S.studies = ids; S.err = {}; if (S.time && ids.length && !slotFree()) { S.time = null; S.note = { kind: 'bad', text: t('fit', { n: A.minutes(ids) }), near: true } } }

  const errP = (id, text) => h('p', { class: 'err', id }, text || '');
  const noteBox = () => S.note && h('div', { class: 'note note-' + S.note.kind, role: 'alert' }, h('p', {}, S.note.text), S.note.near && nearest() && h('button', { type: 'button', class: 'btn btn-line', onclick: () => { const n = nearest(); S.date = n.date; S.time = n.time; S.note = null; drawSheet(); drawSum() } }, t('takeNear', { w: whenShort(nearest().date, nearest().time) })));
  function stepHead(title, text) { return [h('h3', { class: 'step-h', tabindex: '-1', 'data-head': true }, title), text && h('p', { class: 'step-p' }, text)] }
  function stepsNav() {
    const names = t('steps').split('|');
    return h('ol', { class: 'steps', 'aria-label': t('stepOf', { n: S.step }) }, names.map((x, i) => { const n = i + 1, on = n === S.step, can = n < S.step || (n <= S.max && S.studies.length && allowed(n) === n); return h('li', { class: on ? 'on' : n < S.step ? 'past' : null }, h('button', { type: 'button', 'data-k': 'st' + n, 'aria-current': on ? 'step' : null, disabled: !can && !on, onclick: () => { if (!on) go(n) } }, x)) }));
  }
  function bar(label) {
    const ids = S.studies, p = !ids.length ? '' : S.time ? money(A.price(ids, S.time)) : A.price(ids, '12:00') === A.price(ids, '02:00') ? money(A.price(ids, '02:00')) : t('from', { p: money(A.price(ids, '02:00')) });
    return h('div', { class: 'bar' + (ids.length ? '' : ' bar-free') + (S.step === 4 ? ' bar-last' : '') }, S.step > 1 && h('button', { type: 'button', class: 'btn btn-line bar-back', 'data-k': 'back', 'aria-label': t('back'), onclick: () => go(S.step - 1) }, icon('i-back'), h('span', {}, t('back'))), h('p', { class: 'bar-sum' }, h('b', {}, p), S.time && S.step < 4 && h('span', {}, whenBar(S.date, S.time))), h('button', { type: 'button', class: 'btn btn-main', 'data-k': 'next', 'data-testid': S.step === 4 ? 'submit' : 'next', id: 'step-next', onclick: next }, label));
  }

  /* Шаг 1 */
  /* «мрт» без уточнения не запрос: показываем раздел, а не пустой ответ */
  const query = () => { const q = S.q.trim(); return /^м(р(т)?)?$/i.test(q) ? '' : q };
  function studyRow(s) {
    const on = S.studies.includes(s.id), full = !on && S.studies.length >= A.MAX_STUDIES;
    return h('li', {}, h('button', { type: 'button', class: 'pick', 'data-testid': 'study-' + s.id, 'data-k': 'p-' + s.id, 'aria-pressed': String(on), disabled: full, onclick: () => { setStudies(on ? S.studies.filter(x => x !== s.id) : [...S.studies, s.id]); drawStudies(); drawSum() } },
      h('span', { class: 'tick' }, icon(on ? 'i-check' : 'i-plus')), h('span', { class: 'pick-name' }, s[lang]), h('span', { class: 'pick-price' }, s.day === s.night ? h('b', {}, money(s.day)) : [h('b', {}, money(s.day)), h('small', {}, `${t('night')} ${money(s.night)}`)])));
  }
  function drawStudies() {
    persist();
    const box = $('results'), chosen = $('chosen'), q = query(), list = q ? A.search(q, lang) : D.studies.filter(s => s.group === S.group);
    redraw(chosen, S.studies.length ? [h('p', { class: 'mini' }, t('chosen')), h('ul', { class: 'chips' }, S.studies.map(id => h('li', {}, h('span', {}, sName(id)), h('button', { type: 'button', 'aria-label': t('remove', { s: sName(id) }), onclick: () => { setStudies(S.studies.filter(x => x !== id)); drawStudies(); drawSum(); $('search').focus({ preventScroll: true }) } }, icon('i-close'))))), S.studies.length >= A.MAX_STUDIES && h('p', { class: 'hint' }, t('max'))] : []);
    const ct = /(^|[^а-яәғқңөұүһі])(кт|мскт|узи|уздг|удз|уддг)([^а-яәғқңөұүһі]|$)/i.test(q);
    redraw(box, list.length ? [q && h('p', { class: 'mini' }, t('found', { n: list.length })), h('ul', { class: 'picks' }, list.map(studyRow))] : h('div', { class: 'none' }, h('p', { class: 'none-h' }, ct ? t('noneCt') : t('none', { q })), h('p', {}, ct ? t('noneCtP') : t('noneP')), contactLinks()));
    const g = $('groups'); redraw(g, D.groups.map(x => h('button', { type: 'button', class: 'tab', 'data-k': 'g-' + x.id, 'aria-pressed': String(!q && x.id === S.group), onclick: () => { S.group = x.id; S.q = ''; $('search').value = ''; $('search-x').hidden = true; drawStudies() } }, x[lang])));
    const b = $('e-study'); if (b && S.studies.length) b.textContent = ''; const old = sheet.querySelector('.bar'); if (old) old.replaceWith(bar(t('toSafety')));
  }
  let sayT = 0;
  function step1() {
    return [...stepHead(t('s1'), t('s1p')), h('div', { class: 'search' }, h('label', { class: 'sr', for: 'search' }, t('search')), icon('i-search'), h('input', { id: 'search', 'data-testid': 'search', 'data-k': 'search', type: 'search', enterkeyhint: 'search', autocomplete: 'off', placeholder: t('searchPh'), value: S.q, 'aria-describedby': 'e-study', oninput: e => { S.q = e.target.value; $('search-x').hidden = !S.q; drawStudies(); clearTimeout(sayT); sayT = setTimeout(() => { const q = query(), n = q ? A.search(q, lang).length : 0; if (q) say(n ? t('found', { n }) : t('none', { q })) }, 600) } }),
      h('button', { type: 'button', id: 'search-x', class: 'search-x', hidden: !S.q, 'aria-label': t('searchClear'), onclick: () => { S.q = ''; $('search').value = ''; $('search-x').hidden = true; drawStudies(); $('search').focus() } }, icon('i-close'))),
    errP('e-study', S.err.study), h('div', { id: 'chosen' }), h('div', { id: 'groups', class: 'tabs', role: 'group' }), h('div', { class: 'flow' }, h('div', { id: 'results' }), bar(t('toSafety')))];
  }

  /* Шаг 2 */
  function safetyOut() {
    const box = $('safety-out'), r = A.safety(safetyData(), S.studies), any = [...CHECKS, ...CCHECKS].some(k => safetyData()[k]), btn = $('step-next');
    const stop = r.stop.map(k => h('div', { class: 'note note-stop' }, h('p', { class: 'note-h' }, t('stop_' + k)), h('p', {}, k === 'weight' && safetyData().weight > C.ct.maxKg ? t('stop_weight170P') : t(`stop_${k}P`))));
    box.replaceChildren(...stop, ...(r.stop.length ? [contactLinks()] : r.ask.length ? [h('div', { class: 'note note-ask' }, h('p', {}, t('askNote', { l: r.ask.map(k => t('a_' + k)).join(', ') })))] : []));
    btn.textContent = any || !r.ok ? t('next') : t('nothing');
  }
  function step2() {
    const check = k => h('label', { class: 'check' }, h('input', { type: 'checkbox', 'data-k': 'c-' + k, 'data-testid': 'safety-' + k, checked: !!S.safety[k], onchange: e => { S.safety[k] = e.target.checked; safetyOut() } }), h('span', { class: 'box' }, icon('i-check')), h('span', {}, t(k)));
    return [...stepHead(t('s2'), t('s2p')), S.reask && h('div', { class: 'note note-ask' }, h('p', {}, t('reask'))), h('div', { class: 'field field-s' }, h('label', { for: 'weight' }, t('weight')), h('input', { id: 'weight', 'data-testid': 'safety-weight', 'data-k': 'weight', inputmode: 'decimal', autocomplete: 'off', maxlength: '5', value: S.safety.weight, 'aria-invalid': S.err.weight ? 'true' : null, 'aria-describedby': 'e-weight h-weight', oninput: e => { S.safety.weight = e.target.value.trim(); if (S.err.weight && weightOk()) { S.err = {}; $('e-weight').textContent = ''; e.target.removeAttribute('aria-invalid') } safetyOut() } }), h('p', { class: 'hint', id: 'h-weight' }, t('weightHint')), errP('e-weight', S.err.weight)),
      h('div', { class: 'flow' }, h('fieldset', { class: 'checks' }, h('legend', {}, t('ticks')), CHECKS.map(check)), hasContrast(S.studies) && h('fieldset', { class: 'checks' }, h('legend', {}, t('forContrast')), CCHECKS.map(check)), h('div', { id: 'safety-out', 'aria-live': 'polite', tabindex: '-1' }), bar(t('nothing')))];
  }

  const windows = n => t('windows', { n }).split('|')[n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 1 : 2];
  /* Выбор дня и окна: общий для записи и переноса */
  const PARTS = [['partNight', 0, 480, 3], ['partDay', 480, 1200, 12.5], ['partEve', 1200, 1440, 21.5]];
  function picker(ids, sel, skip, on) {
    const n = A.now(), days = Array.from({ length: A.HORIZON }, (_, i) => A.addDays(n.date, i)), slots = A.day(sel.date, ids, skip).filter(x => sel.date !== n.date || toMin(x.time) > toMin(n.time)), near = A.next(ids);
    return [h('div', { class: 'days', 'data-scroll': 'days', role: 'group', 'aria-label': t('pickDay') }, days.map((d, i) => { const c = A.day(d, ids, skip).filter(x => x.free).length; return h('button', { type: 'button', class: 'day', 'data-testid': 'day-' + d, 'data-k': 'd-' + d, 'aria-pressed': String(d === sel.date), 'aria-label': `${dateText(d)}, ${I.days[L()][wd(d)]}, ${t('windowsAria', { n: c })}`, onclick: () => on(d, d === sel.date ? sel.time : null) }, h('span', {}, i < 2 ? t(i ? 'tomorrow' : 'today') : I.daysShort[L()][wd(d)]), h('b', {}, +d.slice(8)), h('small', {}, windows(c))) })),
      !slots.some(x => x.free) && h('div', { class: 'note note-ask' }, h('p', { class: 'note-h' }, t('noDay')), near && h('p', {}, t('noDayP', { w: whenShort(near.date, near.time) }))),
      h('div', { class: 'daysky' }, PARTS.map(([k, a, b, hour]) => { const l = slots.filter(x => toMin(x.time) >= a && toMin(x.time) < b); if (!l.length) return null; return h('section', { class: 'part ' + (l[0].night ? 'part-night' : 'part-day'), 'aria-label': t(k), 'data-part': k }, h('header', {}, h('h4', {}, t(k), ' ', h('span', {}, t('range', { a: a / 60 + ':00', b: b / 60 + ':00' }))), h('b', {}, money(l[0].price)), !a && h('p', {}, cap(nightText(sel.date, '00:00')))),
        h('div', { class: 'slots' }, l.map(x => h('button', { type: 'button', class: 'slot', 'data-testid': 'slot-' + x.time, 'data-k': 's-' + x.time, disabled: !x.free, 'aria-pressed': x.free ? String(sel.time === x.time) : null, 'aria-label': `${whenFull(sel.date, x.time)}, ${x.free ? money(x.price) : t('busy')}`, onclick: () => on(sel.date, x.time) }, x.time)))) }))];
  }
  function showDay(box) { const d = box.querySelector('.day[aria-pressed=true]'), s = box.querySelector('.days'); if (d && s) s.scrollLeft = d.offsetLeft - s.clientWidth / 2 + d.clientWidth / 2 }
  function step3() {
    const [days, ...sky] = picker(S.studies, S, null, (d, x) => { S.date = d; S.time = x; S.err = {}; S.note = null; drawSheet(); drawSum() });
    return [...stepHead(t('s3'), t('s3p')), noteBox(), days, h('div', { class: 'flow' }, sky, errP('e-slot', S.err.slot), bar(t('toContacts')))];
  }

  /* Шаг 4 */
  function step4() {
    const f = (id, type, extra, hint) => h('div', { class: 'field' }, h('label', { for: id }, t(id)), h('input', { id, 'data-testid': id, 'data-k': id, type, value: S[id], 'aria-invalid': S.err[id] ? 'true' : null, 'aria-describedby': `e-${id}` + (hint ? ` h-${id}` : ''), ...extra, oninput: e => { S[id] = e.target.value; persist(); if (S.err[id]) { S.err[id] = ''; $('e-' + id).textContent = ''; e.target.removeAttribute('aria-invalid') } } }), hint && h('p', { class: 'hint', id: 'h-' + id }, hint), errP('e-' + id, S.err[id]));
    return h('form', { novalidate: true, onsubmit: e => { e.preventDefault(); submit() } }, stepHead(t('s4')), h('div', { class: 'flow' }, f('name', 'text', { autocomplete: 'name', maxlength: '60', enterkeyhint: 'next' }), f('phone', 'tel', { autocomplete: 'tel', inputmode: 'tel', maxlength: '24', placeholder: '8 701 234 56 78', enterkeyhint: 'done', onblur: e => { const p = A.normPhone(e.target.value); if (p) { S.phone = e.target.value = p; persist() } } }, t('phoneHint')),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', 'data-testid': 'earlier', 'data-k': 'earlier', checked: S.earlier, onchange: e => { S.earlier = e.target.checked; persist() } }), h('span', { class: 'box' }, icon('i-check')), h('span', {}, t('earlier'), h('small', {}, t('earlierP')))), h('p', { class: 'err', role: 'alert' }, S.err.any || ''), bar(t('submit', { w: whenFull(S.date, S.time) }))));
  }
  function drawSheet() {
    persist();
    $('book').classList.toggle('is-done', !!S.booked); if (S.booked) return redraw(sheet, ticket(A.get(S.booked)));
    const had = sheet.querySelector('.days'); redraw(sheet, [stepsNav(), h('div', { class: 'step' }, [step1, step2, step3, step4][S.step - 1]())]);
    if (S.step === 1) drawStudies(); if (S.step === 2) safetyOut(); if (S.step === 3 && !had) showDay(sheet);
  }

  /* Сводка */
  function drawSum() {
    const box = $('sum'); if (S.booked) return box.replaceChildren(); const ids = S.studies, row = (a, b) => h('div', {}, h('dt', {}, a), h('dd', {}, b)), head = h('h3', { id: 'h-sum' }, t('sumH'));
    box.classList.toggle('is-empty', !ids.length); if (!ids.length) { const w = o => { const x = A.next(['lumbar'], o); return x ? cap(whenShort(x.date, x.time)) : t('heroNone') }; return box.replaceChildren(head, h('p', {}, t('sumEmpty')), h('dl', {}, row(t('sumDay'), w({ day: true })), row(t('sumNight'), w({ night: true })))) }
    const d = A.price(ids, '12:00'), n = A.price(ids, '02:00');
    redraw(box, [head, h('ul', { class: 'sum-list' }, ids.map(i => h('li', {}, sName(i)))), h('dl', {}, S.time && row(t('sumTime'), whenFull(S.date, S.time)), row(t('sumDur'), t('about', { n: A.minutes(ids) }))), h('p', { class: 'sum-price' }, S.time ? h('b', {}, money(A.price(ids, S.time))) : d === n ? h('b', {}, money(d)) : t('priceBoth', { d: money(d), n: money(n) })), S.time && h('p', { class: 'hint' }, t(hasContrast(ids) ? 'fixedC' : 'fixed')), hasContrast(ids) && h('p', { class: 'hint' }, t('vial', { p: money(D.contrastVial.price) }))]);
  }

  /* ---------- Билет ---------- */
  const prepList = ids => [ids.some(i => D.byId[i].fasting) ? t('pFast') : t('pNoFast'), hasContrast(ids) && t('pContrast'), t('pDur', { n: A.minutes(ids) })].filter(Boolean);
  function save(name, type, text) { const u = URL.createObjectURL(new Blob([text], { type })), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000) }
  function ics(b) {
    const stamp = ms => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, ''), start = Date.parse(`${b.date}T${b.time}:00+05:00`), esc = s => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n'), enc = new TextEncoder();
    const fold = l => { let out = '', n = 0; for (const ch of l) { const k = enc.encode(ch).length; if (n + k > 73) { out += '\r\n '; n = 1 } out += ch; n += k } return out };
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Aspan Diagnostic//Demo//RU', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT', `UID:${b.code}@aspan-demo`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(start + b.min * 60000)}`, `SUMMARY:${esc(t('icsWhat'))}`, `DESCRIPTION:${esc(b.studyIds.map(sName).join(', ') + '. ' + t('icsCode', { c: b.code, p: A.money(b.price) }))}`, `LOCATION:${esc(address())}`, `GEO:${C.lat};${C.lon}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT3H', `DESCRIPTION:${esc(t('icsWhat'))}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
  }
  const msgBox = b => { const m = A.outbox().find(x => x.bookingId === b.id); return m && h('details', { class: 'msg', 'data-testid': 'message' }, h('summary', {}, t('msg')), h('p', { class: 'bubble' }, m.text), h('p', { class: 'hint' }, t('msgP', { p: b.phone }))) };
  const stub = (b, title, dead) => h('div', { class: 'stub' + (dead ? ' is-dead' : ''), style: `background-image:${Sky.css(toMin(b.time) / 60)}` }, h('p', {}, title), h('strong', {}, b.time), h('span', {}, `${dateText(b.date)}, ${I.days[L()][wd(b.date)]}`), b.time < '08:00' && h('span', {}, cap(nightText(b.date, b.time))), icon('ring'));
  const facts = (b, dead) => h('dl', { class: 'facts' }, [[t('code'), h('b', { class: 'code', 'data-testid': 'ticket-code' }, b.code)], [t(dead ? 'sumPrice' : hasContrast(b.studyIds) ? 'priceC' : 'price'), [h('b', {}, money(b.price)), !dead && hasContrast(b.studyIds) && h('small', {}, t('priceAsk'))]], [t('what'), b.studyIds.map(sName).join(', ')], [t('who'), b.name], !dead && [t('where'), h('a', { href: C.gis, target: '_blank', rel: 'noopener' }, address())]].filter(Boolean).map(([a, x]) => h('div', {}, h('dt', {}, a), h('dd', {}, x))));
  const shiftNote = b => ['booked', 'confirmed', 'arrived'].includes(b.status) && b.shift && h('div', { class: 'note note-ask', 'data-testid': 'shifted' }, h('p', {}, t('shifted', { w: whenFull(b.shift.date, b.shift.time) })));
  function ticket(b) {
    const open = b.status === 'booked' || b.status === 'confirmed', ask = open && b.ask || [], title = t(open ? 'done' : 'st_' + b.status), dead = b.status === 'cancelled' || b.status === 'no_show';
    return [h('div', { class: 'ticket' }, stub(b, title, dead), h('div', { class: 'ticket-in' }, h('h3', { class: 'sr', tabindex: '-1', 'data-head': true }, `${title}: ${whenFull(b.date, b.time)}`), dead && h('p', {}, t(`st_${b.status}P`)), shiftNote(b), facts(b, dead), ask.length > 0 && h('div', { class: 'note note-ask' }, h('p', {}, t('askNote', { l: ask.map(k => t('a_' + k)).join(', ') }))),
      h('div', { class: 'row' }, dead && h('button', { type: 'button', class: 'btn btn-main', 'data-testid': 'ticket-rebook', onclick: () => startWith(b.studyIds) }, t('pBook')), open && h('button', { type: 'button', class: 'btn btn-main', 'data-testid': 'ics', onclick: () => save(`aspan-${b.code}.ics`, 'text/calendar;charset=utf-8', ics(b)) }, t('ics')), h('button', { type: 'button', class: 'btn btn-line', 'data-testid': 'open-my', onclick: () => { openMy(b.id); scrollTo($('my')) } }, t('openMy'))),
      open && [h('h4', {}, t('prepH')), h('p', { class: 'hint' }, t('prepGen')), h('ul', { class: 'dots' }, prepList(b.studyIds).map(x => h('li', {}, x)), hasContrast(b.studyIds) && h('li', {}, t('vial', { p: money(D.contrastVial.price) })))], msgBox(b), h('button', { type: 'button', class: 'link', onclick: () => { S = blank(); go(1) } }, t('again'))))];
  }

  /* ---------- Моя запись ---------- */
  const MY = { id: null, mode: null, date: null, time: null, note: null };
  const PATH = ['booked', 'confirmed', 'arrived', 'scanned', 'ready'], LOOK = { 'А': 'A', 'С': 'C', 'Е': 'E', 'Н': 'H', 'К': 'K', 'М': 'M', 'Р': 'P', 'Т': 'T', 'Х': 'X' };
  /* Номер часто набирают русской раскладкой: похожие буквы приводим к латинице */
  const fixCode = v => { const x = v.toUpperCase().replace(/[АСЕНКМРТХ]/g, c => LOOK[c]).replace(/[^A-Z0-9]/g, ''); return x ? 'A-' + (x.length === 5 && x[0] === 'A' ? x.slice(1) : x) : '' };
  function openMy(id) { Object.assign(MY, { id, mode: null, note: null }); drawMy(); const e = $('my-card').querySelector('[data-head]'); if (e) e.focus({ preventScroll: true }) }
  function act(fn, ok) { try { fn(); MY.mode = null; MY.note = { kind: 'ok', text: ok() } } catch (e) { if (e.code === 'TAKEN') { MY.note = { kind: 'bad', text: MY.mode === 'move' ? t('taken', { t: MY.time }) : t('offerGone') }; if (MY.mode === 'move') MY.time = null } else { MY.mode = null; MY.note = { kind: 'bad', text: e.code === 'LOCKED' ? t('locked') : t('e_any') } } } drawMy(); say(MY.note.text) }
  function drawMy() {
    const box = $('my-card'); let b = null; if (MY.id) try { b = A.get(MY.id) } catch { MY.id = null }
    box.classList.toggle('is-empty', !b); if (!b) return redraw(box, [h('h3', {}, t('myEmpty')), h('ol', { class: 'path path-info' }, PATH.map(s => h('li', {}, h('span', { class: 'mark' }), h('span', {}, h('b', {}, t('st_' + s)), h('small', {}, t('d_' + s)))))), h('p', { class: 'hint' }, t('myWhere'))]);
    const at = PATH.indexOf(b.status), open = b.status === 'booked' || b.status === 'confirmed', dead = at < 0, w = whenFull(b.date, b.time), btn = (cls, text, fn, id) => h('button', { type: 'button', class: 'btn ' + cls, 'data-testid': id, 'data-k': id, onclick: fn }, text);
    const had = box.querySelector('.days');
    redraw(box, [stub(b, t('st_' + b.status), dead), h('div', { class: 'ticket-in' }, h('h3', { class: 'sr', tabindex: '-1', 'data-head': true }, `${t('st_' + b.status)}: ${w}`), MY.note && h('div', { class: 'note note-' + MY.note.kind }, h('p', {}, MY.note.text)),
      open && b.offer && h('div', { class: 'offer', 'data-testid': 'offer' }, h('p', { class: 'note-h' }, t('offerH')), h('p', {}, t('offerP', { w: cap(whenShort(b.offer.date, b.offer.time)), p: money(b.offer.price), o: w })), h('div', { class: 'row' }, btn('btn-main', t('accept'), () => { let gone = false; act(() => { try { A.accept(b.id) } catch (e) { gone = e.code === 'TAKEN'; if (gone) A.decline(b.id); throw e } }, () => t('moved', { w: whenFull(A.get(b.id).date, A.get(b.id).time) })) }, 'offer-accept'), btn('btn-line', t('decline'), () => act(() => A.decline(b.id), () => t('declined')), 'offer-decline'))),
      shiftNote(b), open && b.status === 'booked' && b.reminded && !MY.mode && h('div', { class: 'offer', 'data-testid': 'come' }, h('p', { class: 'note-h' }, t('comeH')), h('p', {}, w), h('div', { class: 'row' }, btn('btn-main', t('comeYes'), () => act(() => A.reply(b.id, 'yes'), () => t('comeOk')), 'come-yes'))),
      dead ? h('p', {}, t(`st_${b.status}P`)) : h('ol', { class: 'path', 'data-testid': 'path' }, PATH.map((s, i) => h('li', { class: i < at ? 'past' : i === at ? 'on' : null, 'aria-current': i === at ? 'step' : null }, h('span', { class: 'mark' }, i < at || b.status === 'ready' ? icon('i-check') : null), h('span', {}, t('st_' + s), i === at && s !== 'ready' && h('small', {}, s === 'scanned' ? t('d_scanned').toLowerCase() : t('now')))))),
      b.status === 'ready' && h('div', { class: 'file' }, h('div', {}, h('b', {}, t('file')), h('p', {}, t('fileP'))), btn('btn-main', t('fileGet'), () => { A.opened(b.id); save(`primer-${b.code}.txt`, 'text/plain;charset=utf-8', '\ufeff' + t('fileText', { c: b.code })) }, 'file')),
      facts(b, dead),
      open && !MY.mode && h('div', { class: 'row' }, btn('btn-line', t('move'), () => { MY.mode = 'move'; MY.note = null; MY.date = b.date; MY.time = null; drawMy() }, 'move'), btn('btn-quiet', t('cancel'), () => { MY.mode = 'cancel'; MY.note = null; drawMy() }, 'cancel')),
      open && MY.mode === 'cancel' && h('div', { class: 'note note-stop', role: 'group' }, h('p', { class: 'note-h' }, t('cancelQ', { w })), h('div', { class: 'row' }, btn('btn-red', t('cancelYes'), () => act(() => A.cancel(b.id), () => t('cancelled')), 'cancel-yes'), btn('btn-line', t('cancelNo'), () => { MY.mode = null; drawMy() }, 'cancel-no'))),
      open && MY.mode === 'move' && h('div', { class: 'mover' }, h('h4', {}, t('moveH')), picker(b.studyIds, MY, b.id, (d, x) => { MY.date = d; MY.time = x; MY.note = null; drawMy() }), h('div', { class: 'row mover-bar' }, MY.time && btn('btn-main', t('moveTo', { w: whenShort(MY.date, MY.time), p: money(A.price(b.studyIds, MY.time)) }), () => act(() => A.move(b.id, MY.date, MY.time), () => t('moved', { w: whenFull(MY.date, MY.time) })), 'move-go'), btn('btn-line', t('moveClose'), () => { MY.mode = null; drawMy() }, 'move-close'))),
      dead && btn('btn-main', t('pBook'), () => startWith(b.studyIds), 'rebook'), msgBox(b))]);
    if (MY.mode === 'move' && !had) showDay(box);
  }
  function initMy() {
    $('lookup').addEventListener('submit', e => {
      e.preventDefault(); const code = $('l-code'), ph = $('l-phone'), out = $('l-err'), c = fixCode(code.value), p = ph.value.replace(/\D/g, ''); code.removeAttribute('aria-invalid'); ph.removeAttribute('aria-invalid'); out.textContent = '';
      const bad = (el, k) => { out.textContent = t(k); if (el) { el.setAttribute('aria-invalid', 'true'); el.focus() } };
      if (c.length < 6) return bad(code, 'e_code'); if (p.length !== 4) return bad(ph, 'e_last4'); const b = A.lookup(c, p); if (!b) { MY.id = null; drawMy(); return bad(null, 'e_lookup') } code.value = c; openMy(b.id); scrollTo($('my-card'));
    });
  }

  /* ---------- Прайс и подготовка ---------- */
  function drawPrice() {
    const col = gs => h('div', {}, gs.map(id => { const g = D.groups.find(x => x.id === id); return h('table', { role: 'table' }, h('caption', {}, g[lang]), h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, ['thName', 'thDay', 'thNight'].map(k => h('th', { scope: 'col', role: 'columnheader' }, t(k))))), h('tbody', { role: 'rowgroup' }, D.studies.filter(s => s.group === id).map(s => h('tr', { role: 'row' }, h('th', { scope: 'row', role: 'rowheader' }, h('button', { type: 'button', class: 'p-name', onclick: () => startWith(s.id) }, s[lang])), h('td', { role: 'cell' }, money(s.day)), h('td', { role: 'cell', class: s.night < s.day ? 'less' : null }, money(s.night)))))) }));
    $('price-tables').replaceChildren(col(['spine', 'belly', 'neck']), col(['head', 'joints'])); $('vial-name').textContent = D.contrastVial[lang]; $('vial-price').textContent = money(D.contrastVial.price);
  }
  function drawPrep() { const id = $('prep-study').value || H.id; showPick($('prep-study')); $('prep-out').replaceChildren(h('ul', { class: 'prep-list' }, prepList([id]).map(x => h('li', {}, x))), h('button', { type: 'button', class: 'btn btn-line', onclick: () => startWith(id) }, t('pBook'))) }

  /* ---------- Язык и запуск ---------- */
  const RU = {}; const each = (sel, f) => document.querySelectorAll(sel).forEach(f);
  function applyStatic() {
    const put = (key, cur, set) => { if (!(key in RU)) RU[key] = cur; set(lang === 'kz' ? I.page[key] : RU[key]) };
    each('[data-i18n]', e => put(e.dataset.i18n, e.textContent, v => { e.textContent = v })); each('[data-i18n-aria]', e => put(e.dataset.i18nAria, e.getAttribute('aria-label'), v => e.setAttribute('aria-label', v))); each('[data-i18n-alt]', e => put(e.dataset.i18nAlt, e.alt, v => { e.alt = v }));
    document.documentElement.lang = lang === 'kz' ? 'kk' : 'ru'; document.title = I.title[L()]; document.querySelector('meta[name=description]').content = I.desc[L()];
    each('[data-lang]', b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang))); $('way-addr').textContent = $('foot-addr').textContent = address();
  }
  function setLang(l) { lang = l; store.set('aspan-lang', l); S.err = {}; S.note = null; MY.note = null; $('l-err').textContent = ''; const p = $('prep-study').value; applyStatic(); studyOptions($('hero-study'), H.id); studyOptions($('prep-study'), p); layout(); drawBars(); paintHero(true); drawSheet(); drawSum(); drawPrice(); drawPrep(); drawMy() }

  restore(); applyStatic(); studyOptions($('hero-study'), H.id); studyOptions($('prep-study'), H.id); initHero(); drawSheet(); drawSum(); drawPrice(); drawPrep(); initMy(); drawMy();
  each('[data-lang]', b => b.addEventListener('click', () => { if (b.dataset.lang !== lang) setLang(b.dataset.lang) }));
  $('prep-study').addEventListener('change', drawPrep);
  try { history.replaceState({ step: S.step, sid: S.sid }, '') } catch { /* file:// */ }
  window.addEventListener('popstate', e => { const n = e.state && e.state.step; if (!n || S.booked || e.state.sid !== S.sid) return; if (allowed(n) !== S.step) go(n, { pop: true }) });

  /* Другая вкладка или администратор изменили журнал */
  A.subscribe(() => {
    refreshHero(); if (S.booked) { try { A.get(S.booked) } catch { S = blank(); drawSum() } drawSheet() }
    else if (S.time && !slotFree()) { if (S.step >= 3) lostSlot(); else { S.time = null; drawSheet(); drawSum() } } else if (S.step === 3) drawSheet();
    if (!S.studies.length) drawSum(); drawMy();
  });
  let tick = A.now().time.slice(0, 4); setInterval(() => { const n = A.now().time, k = n.slice(0, 3) + (n[3] < '3' ? 0 : 3); if (k !== tick) { tick = k; refreshHero(); if (S.step === 3 && !S.booked) drawSheet() } }, 20000);

  /* Шапка, меню, нижняя панель телефона */
  const top = $('top'), burger = $('burger'), menu = v => { top.classList.toggle('is-open', v); burger.setAttribute('aria-expanded', String(v)) };
  const onScroll = () => top.classList.toggle('is-solid', scrollY > 12); addEventListener('scroll', onScroll, { passive: true }); onScroll();
  burger.addEventListener('click', () => menu(!top.classList.contains('is-open'))); $('nav').addEventListener('click', e => { if (e.target.closest('a')) menu(false) });
  addEventListener('keydown', e => { if (e.key === 'Escape' && top.classList.contains('is-open')) { menu(false); burger.focus() } }); document.addEventListener('pointerdown', e => { if (!top.contains(e.target)) menu(false) });
  const seen = new Set(), io = new IntersectionObserver(es => { es.forEach(e => e.isIntersecting ? seen.add(e.target.id) : seen.delete(e.target.id)); $('quick').hidden = seen.size > 0 }); ['hero', 'booking', 'my', 'contacts'].forEach(x => io.observe($(x)));
})();
