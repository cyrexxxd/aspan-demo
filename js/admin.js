/* Рабочее место администратора. Вся логика записи в window.Aspan, здесь только экран. */
(function () {
  'use strict';
  const A = window.Aspan, D = window.ASPAN_DATA;
  const q = new URLSearchParams(location.search);
  const nowParam = /^(\d{4}-\d\d-\d\d)T(\d\d:\d\d)$/.exec(q.get('now') || '');
  if (nowParam) A.setNow(nowParam[1], nowParam[2]);

  const $ = id => document.getElementById(id);
  const wide = matchMedia('(min-width:900px)'), calm = matchMedia('(prefers-reduced-motion:reduce)');
  const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const toTime = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const money = n => A.money(Math.round(n)).replace(/ /g, '\u00a0');
  const dm = d => d.slice(8) + '.' + d.slice(5, 7);
  const utc = d => new Date(d + 'T00:00:00Z');
  const fmtDate = (d, o) => new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', ...o }).format(utc(d));
  const stamp = (d, t) => utc(d).getTime() / 60000 + toMin(t);
  const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c;
  const hoursText = min => { const h = min / 60; return String(h).replace('.', ',') + ' ' + (Number.isInteger(h) ? plural(h, 'час', 'часа', 'часов') : 'часа'); };
  const dur = m => m < 60 ? m + '\u00a0мин' : String(m / 60).replace('.', ',') + ' ч';
  const studyNames = b => b.studyIds.map(i => D.byId[i].ru).join(', ');
  const live = b => b.status !== 'cancelled' && b.status !== 'no_show';
  const movable = b => b.status === 'booked' || b.status === 'confirmed';

  /* У записей из журнала нет номера, и store.js оставляет на его месте пустоту. Чиним только показ. */
  const msgText = m => m ? m.text.replace(/^\s*жазбасы/, 'Жазбаңыз').replace(/ {2,}/g, ' ') : '';

  const STATUS = { booked: 'Новая', confirmed: 'Подтверждена', arrived: 'В клинике', scanned: 'Ждёт заключения', ready: 'Заключение готово', no_show: 'Неявка', cancelled: 'Отменена' };
  const STEP_LABEL = { confirmed: 'Подтвердить', arrived: 'Пациент пришёл', scanned: 'Снимок сделан', ready: 'Заключение готово', no_show: 'Не пришёл' };
  const REASON = { delay: 'Задержка', service: 'Обслуживание' };
  const SOURCE = { site: 'с сайта', whatsapp: 'WhatsApp', phone: 'по телефону' };
  const ASK = { metal: 'металл в теле', pregnant: 'беременность', claustro: 'боится закрытых пространств', child: 'ребёнок', allergy: 'аллергия на контраст', kidney: 'болезни почек', pacemaker: 'кардиостимулятор', weight: 'вес выше предела' };
  const FIRST = A.addDays(A.now().date, -1), LAST = A.addDays(A.now().date, A.HORIZON - 1);
  const clampDate = d => d < FIRST ? FIRST : d > LAST ? LAST : d;
  const wanted = q.get('date');
  let date = /^\d{4}-\d\d-\d\d$/.test(wanted || '') && !isNaN(utc(wanted)) ? clampDate(wanted) : A.now().date;
  let showPast = false, showListPast = false;
  const fresh = new Map(); // id -> до какого момента подсвечивать
  const mine = new Set();  // записи, созданные на этом экране
  let known = new Set(A.list().map(b => b.id));

  /* DOM без innerHTML: всё введённое попадает только в текстовые узлы. */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
    return el;
  }
  /* Обновление списка по ключам: неизменённые узлы остаются на месте, фокус возвращается по data-focus. */
  function keyed(box, items) {
    const active = document.activeElement, keep = box.contains(active) ? active.dataset.focus : null;
    const old = new Map([...box.children].map(n => [n.dataset.key, n]));
    items.forEach((it, i) => {
      let node = old.get(it.key);
      if (!node || node.dataset.sig !== it.sig) {
        const next = it.build(); next.dataset.key = it.key; next.dataset.sig = it.sig;
        if (node) node.replaceWith(next);
        node = next;
      }
      old.delete(it.key);
      if (box.children[i] !== node) box.insertBefore(node, box.children[i] || null);
    });
    old.forEach(n => n.remove());
    while (box.children.length > items.length) box.lastElementChild.remove();
    if (keep && !box.contains(document.activeElement)) box.querySelector(`[data-focus="${keep}"]`)?.focus({ preventScroll: true });
  }
  const isFresh = id => (fresh.get(id) || 0) > Date.now();

  /* ---------- данные дня ---------- */
  function segments() {
    const now = A.now(), base = stamp(date, '00:00'), nowMin = stamp(now.date, now.time) - base;
    const out = [];
    for (const b of A.list()) {
      if (!live(b)) continue;
      const start = stamp(b.date, b.time) - base, end = start + b.min;
      if (end <= 0 || start >= 1440) continue;
      out.push({ type: 'book', s: Math.max(0, start), e: Math.min(1440, end), b });
    }
    for (const g of A.gaps(date)) out.push({ type: 'gap', s: toMin(g.from), e: toMin(g.to), gap: g });
    for (const k of A.blocks()) { const s = stamp(k.date, k.time) - base, e = s + k.min; if (e > 0 && s < 1440) out.push({ type: 'block', s: Math.max(0, s), e: Math.min(1440, e), k }); }
    out.sort((a, b) => a.s - b.s);
    const all = [];
    let t = 0;
    const idle = (s, e) => {
      for (const [x, y] of [[s, Math.min(e, Math.max(s, nowMin))], [Math.max(s, nowMin), e]])
        if (y > x) all.push({ type: 'idle', s: x, e: y });
    };
    for (const seg of out) { if (seg.s > t) idle(t, seg.s); all.push(seg); t = Math.max(t, seg.e); }
    if (t < 1440) idle(t, 1440);
    return { list: all, nowMin };
  }
  const offersIn = (from, to) => A.list().filter(b => b.offer && movable(b) && b.offer.date === date && b.offer.time >= from && b.offer.time < to);

  /* ---------- шапка и главная мысль ---------- */
  const shown = new Map();
  function tween(el, value, format) {
    const prev = shown.get(el); shown.set(el, value);
    cancelAnimationFrame(el._raf || 0); clearTimeout(el._end);
    if (prev === undefined || prev === value || calm.matches || el._date !== date) { el._date = date; el.textContent = format(value); return; }
    const t0 = performance.now();
    const frame = t => { const k = Math.min(1, Math.max(0, (t - t0) / 300)), e = 1 - Math.pow(1 - k, 3); el.textContent = format(prev + (value - prev) * e); if (k < 1) el._raf = requestAnimationFrame(frame); };
    el._raf = requestAnimationFrame(frame);
    el._end = setTimeout(() => { cancelAnimationFrame(el._raf); el.textContent = format(value); }, 340);
  }
  const lostEl = h('span', { class: 'sum', 'data-testid': 'lost-sum' });
  let headKey = '';
  function renderHead() {
    const now = A.now(), s = A.stats(date), past = date < now.date, today = date === now.date;
    const rel = today ? 'сегодня' : date === A.addDays(now.date, 1) ? 'завтра' : date === A.addDays(now.date, -1) ? 'вчера' : fmtDate(date, { weekday: 'long' });
    $('date-label').replaceChildren(fmtDate(date, { day: 'numeric', month: 'long' }), h('small', {}, today ? `сегодня, ${fmtDate(date, { weekday: 'long' })}, ${now.time}` : rel));
    $('date-prev').disabled = date <= FIRST; $('date-next').disabled = date >= LAST; $('date-today').disabled = today;

    let minutes, sum, lead;
    if (past) {
      minutes = segments().list.filter(x => x.type === 'idle').reduce((acc, x) => acc + x.e - x.s, 0);
      sum = 0; for (const x of segments().list) if (x.type === 'idle') for (let t = x.s; t < x.e; t += A.STEP) sum += A.price(['lumbar'], toTime(t));
      lead = 'Простояло';
    } else { const gaps = A.gaps(date); minutes = gaps.reduce((acc, g) => acc + g.minutes, 0); sum = s.lost; lead = 'Свободно'; }

    const key = `${date}|${lead}|${minutes}|${sum > 0}`;
    if (key !== headKey) {
      headKey = key;
      if (!minutes) $('headline').replaceChildren(past ? 'Аппарат работал без пустых окон' : today ? 'До конца суток пустых окон нет' : 'Пустых окон нет');
      else $('headline').replaceChildren(`${lead} `, h('span', { class: 'nb' }, hoursText(minutes)), ' ', h('span', { class: 'part' }, 'на сумму до ', lostEl));
    }
    if (minutes) tween(lostEl, sum, money);
    $('how').textContent = (past ? 'Прошедший день. ' : today ? `С ${now.time} до полуночи. ` : 'За все сутки. ') + 'Считаем по цене МРТ поясницы за каждые 30 минут: днём 25 000 ₸, с 20:00 до 08:00 20 000 ₸.' + (past || !minutes ? '' : ' Нажмите на зелёное окно, чтобы предложить его пациенту.');
    $('f-count').textContent = s.count;
    $('f-day').textContent = s.day.load + '%';
    $('f-night').textContent = s.night.load + '%';
    tween($('f-revenue'), s.revenue, money);
    const rec = $('f-recovered'); rec._date = date; tween(rec, s.recovered, money);
  }

  /* ---------- лента ---------- */
  function segLabel(x) {
    if (x.type === 'book') return `${x.b.time}, ${x.b.name}, ${studyNames(x.b)}, ${STATUS[x.b.status].toLowerCase()}`;
    if (x.type === 'block') return `${REASON[x.k.reason]} с ${toTime(x.s)} до ${hhmm(x.e)}`;
    if (x.type === 'gap') return `Свободно с ${x.gap.from} до ${x.gap.to}, до ${money(x.gap.lost)}`;
    return `Пусто с ${toTime(x.s)} до ${x.e === 1440 ? '24:00' : toTime(x.e)}, время прошло`;
  }
  const segKey = x => x.type === 'book' ? 'b' + x.b.id : x.type === 'gap' ? 'g' + x.gap.from : x.type === 'block' ? x.k.id : 'i' + x.s;
  const gapAttrs = (x, from = x.gap.from) => ({ type: 'button', 'data-testid': 'gap-' + from, 'data-focus': 'gap' + from, onclick: e => openPanel({ type: 'gap', date, from: x.gap.from, at: from }, e) });
  const hhmm = m => m === 1440 ? '24:00' : toTime(m);
  const ROW = 240; // строка сетки: 4 часа, поэтому тариф внутри строки один
  const dayRows = Array.from({ length: 1440 / ROW }, (_, i) => i * ROW);
  /* Блок, который переходит из строки в строку, рисуется двумя частями. */
  function rowParts(list, start) {
    const whole = []; // «сейчас» режет пустое время не по сетке, склеиваем обратно
    for (const x of list) { const last = whole[whole.length - 1]; if (x.type === 'idle' && last?.type === 'idle') whole[whole.length - 1] = { ...last, e: x.e }; else whole.push(x); }
    return whole.filter(x => x.s < start + ROW && x.e > start).map(x => {
      const s = Math.max(x.s, start), e = Math.min(x.e, start + ROW);
      let sum = 0;
      if (x.type !== 'book') for (let t = s; t < e; t += A.STEP) sum += A.price(['lumbar'], toTime(t));
      return { x, s, e, sum };
    });
  }
  function gridCell({ x, s, e, sum }, over) {
    const cols = (e - s) / 30, from = toTime(s), range = cols > 1 ? `${from} – ${hhmm(e)}` : from, style = `grid-column:span ${cols}`;
    if (x.type === 'idle') return { key: 'i' + s, sig: range + style, build: () => h('div', { class: 'cell idle', style }, h('b', {}, range), h('span', {}, 'Пусто')) };
    if (x.type === 'block') return { key: 'k' + x.k.id + s, sig: range, build: () => h('button', { type: 'button', class: 'cell shut', style, 'data-testid': 'block', 'data-focus': 'block' + x.k.id + s, 'aria-label': segLabel(x), onclick: ev => openPanel({ type: 'block', id: x.k.id }, ev) }, h('b', {}, range), h('span', {}, REASON[x.k.reason])) };
    if (x.type === 'gap') {
      const asked = offersIn(from, hhmm(e)), wait = asked.length > 0, text = wait ? 'Ждём ответ' + (cols > 1 ? ' на ' + asked[0].offer.time : '') : cols > 1 ? `Свободно, до ${money(sum)}` : 'Свободно';
      return { key: 'g' + s, sig: range + text, build: () => h('button', { ...gapAttrs(x, from), class: 'cell free' + (wait ? ' wait' : ''), style, 'aria-label': `${wait ? 'Ждём ответ пациента' : 'Свободно'} с ${from} до ${hhmm(e)}, до ${money(sum)}` }, h('b', {}, range), h('span', {}, text)) };
    }
    const cls = `cell ${over ? 'done' : 'busy'}${isFresh(x.b.id) ? ' fresh' : ''}`, name = s > x.s ? x.b.name + ', продолжение' : x.b.name;
    return { key: 'b' + x.b.id + s, sig: cls + range + segLabel(x), build: () => h('button', { type: 'button', class: cls, style, 'data-focus': 'seg' + x.b.id + '-' + s, title: segLabel(x), 'aria-label': segLabel(x), onclick: ev => openPanel({ type: 'book', id: x.b.id }, ev) }, h('b', {}, range), h('span', {}, name)) };
  }
  let ribbonMode = '';
  function renderRibbon() {
    const { list, nowMin } = segments(), today = date === A.now().date, mode = wide.matches ? 'h' : 'v', box = $('ribbon');
    if (mode !== ribbonMode) {
      ribbonMode = mode; box.replaceChildren();
      if (mode === 'h') box.append(h('div', { class: 'grid' }, dayRows.map(start => {
        const night = A.isNight(toTime(start));
        return h('div', { class: 'grow' + (night ? ' night' : ''), role: 'group', 'aria-label': `С ${toTime(start)} до ${hhmm(start + ROW)}` },
          h('div', { class: 'grail' }, h('b', {}, `${toTime(start)} – ${hhmm(start + ROW)}`), h('span', {})), h('div', { class: 'gline' }, h('div', { class: 'gnow' }), h('div', { class: 'cells' })));
      })));
      else box.append(h('div', { class: 'vribbon' }, h('button', { class: 'btn past-toggle', type: 'button', onclick: () => { showPast = !showPast; renderRibbon(); } }), h('div', { class: 'vsegs' })));
    }
    if (mode === 'h') {
      [...box.querySelectorAll('.grow')].forEach((row, i) => {
        const start = dayRows[i], here = today && nowMin >= start && nowMin < start + ROW, line = row.querySelector('.gnow');
        row.classList.toggle('here', here);
        row.querySelector('.grail span').textContent = here ? `сейчас ${A.now().time}` : A.isNight(toTime(start)) ? 'ночной тариф' : 'дневной тариф';
        line.hidden = !here; line.style.width = (nowMin - start) / ROW * 100 + '%';
        keyed(row.querySelector('.cells'), rowParts(list, start).map(p => gridCell(p, p.x.e <= nowMin)));
      });
      return;
    }
    const toggle = box.querySelector('.past-toggle');
    const hidden = today ? list.filter(x => x.e <= nowMin) : [];
    toggle.hidden = !hidden.length;
    toggle.textContent = showPast ? 'Свернуть прошедшее' : `Показать прошедшее до ${A.now().time}`;
    toggle.setAttribute('aria-expanded', String(showPast));
    const items = [];
    let marked = false;
    for (const x of list) {
      if (today && !marked && x.e > nowMin) { marked = true; items.push({ key: 'now', sig: A.now().time, build: () => h('div', { class: 'vnow' }, 'сейчас ' + A.now().time) }); }
      if (today && !showPast && x.e <= nowMin) continue;
      const from = toTime(x.s), night = A.isNight(from), wait = x.type === 'gap' && offersIn(x.gap.from, x.gap.to).length > 0;
      const height = x.type === 'idle' ? 36 : x.e - x.s > 30 ? 60 : 48;
      const cls = `vseg${night ? ' night' : ''}`;
      const inner = x.type === 'book' ? `vblock ${x.e <= nowMin ? 'done' : 'busy'}${isFresh(x.b.id) ? ' fresh' : ''}` : x.type === 'gap' ? `vblock free${wait ? ' wait' : ''}` : x.type === 'block' ? 'vblock shut' : 'vblock idle';
      items.push({ key: segKey(x), sig: cls + inner + height + segLabel(x), build: () => h('div', { class: cls, style: `height:${height}px` }, h('time', {}, from),
        x.type === 'book' ? h('button', { type: 'button', class: inner, 'data-focus': 'seg' + x.b.id, onclick: e => openPanel({ type: 'book', id: x.b.id }, e), 'aria-label': segLabel(x) }, h('span', {}, x.b.name), h('span', {}, D.byId[x.b.studyIds[0]].ru.replace('МРТ ', '')))
          : x.type === 'gap' ? h('button', { ...gapAttrs(x), class: inner }, h('span', {}, wait ? 'Ждём ответ пациента' : 'Свободно ' + dur(x.e - x.s)), h('span', {}, 'до ' + money(x.gap.lost)))
          : x.type === 'block' ? h('button', { type: 'button', class: inner, 'data-focus': 'block' + x.k.id, onclick: e => openPanel({ type: 'block', id: x.k.id }, e) }, h('span', {}, REASON[x.k.reason]), h('span', {}, dur(x.e - x.s)))
          : h('div', { class: inner }, h('span', {}, 'пусто, время прошло'))) });
    }
    keyed(box.querySelector('.vsegs'), items);
  }

  /* ---------- списки ---------- */
  const noteTags = b => [b.shift && (movable(b) || b.status === 'arrived') ? h('span', { class: 'tag soft' }, `сдвинуто с ${b.shift.date === b.date ? '' : dm(b.shift.date) + ' '}${b.shift.time}`) : null, b.askMove && movable(b) ? h('span', { class: 'tag soft' }, 'просит перенести') : null];
  const askTags = b => (b.ask || []).map(k => h('span', { class: 'tag' }, ASK[k] || k));
  function nextSteps(b) {
    const today = A.now().date;
    return A.FLOW[b.status].filter(s => (s !== 'arrived' || b.date === today) && (s !== 'no_show' || stamp(b.date, b.time) <= stamp(today, A.now().time)));
  }
  function setStatus(id, s) {
    try { A.setStatus(id, s); if (s === 'ready') toast('Пациенту записано сообщение, что заключение готово'); }
    catch { toast('Статус уже изменился, проверьте запись'); renderAll(); }
  }
  function renderList() {
    const all = A.list(date), now = A.now(), n = all.filter(live).length, missed = all.filter(b => b.status === 'no_show').length, off = all.filter(b => b.status === 'cancelled').length;
    $('list-note').textContent = all.length ? [`${n} ${plural(n, 'запись', 'записи', 'записей')}`, missed ? `не пришли: ${missed}` : '', off ? `отменены: ${off}` : ''].filter(Boolean).join(', ') : '';
    /* Сегодня то, что уже прошло и не требует действий на приёме, свёрнуто: администратору нужно следующее. */
    const done = date === now.date ? all.filter(b => !['booked', 'confirmed', 'arrived'].includes(b.status) && stamp(b.date, b.time) + b.min <= stamp(now.date, now.time) && !isFresh(b.id)) : [];
    const items = showListPast ? all : all.filter(b => !done.includes(b));
    const toggle = done.length ? [{ key: 'past', sig: showListPast + ':' + done.length, build: () => h('li', {}, h('button', { class: 'btn past-toggle', type: 'button', 'data-focus': 'listpast', 'data-testid': 'list-past', 'aria-expanded': String(showListPast), onclick: () => { showListPast = !showListPast; renderList(); } }, showListPast ? 'Свернуть прошедшие' : `Показать прошедшие: ${done.length}`)) }] : [];
    keyed($('list'), toggle.concat(items.length ? items.map(b => {
      const step = nextSteps(b).filter(s => s !== 'no_show')[0];
      return { key: b.id, sig: [b.time, b.status, b.price, b.offer?.time, step, isFresh(b.id), b.askMove, b.shift?.time].join('|'), build: () =>
        h('li', { class: `row${live(b) ? '' : ' off'}${isFresh(b.id) ? ' fresh' : ''}`, 'data-testid': 'booking-' + b.id },
          h('time', {}, b.time, h('small', {}, dur(b.min))),
          h('div', {},
            h('button', { class: 'who', type: 'button', 'data-focus': 'who' + b.id, onclick: e => openPanel({ type: 'book', id: b.id }, e) }, h('b', {}, b.name), h('span', {}, studyNames(b))),
            h('p', { class: 'meta' }, h('span', { class: 'price' }, money(b.price)), h('span', {}, SOURCE[b.source] || b.source), askTags(b), noteTags(b), b.offer ? h('span', { class: 'tag soft' }, `предложено ${dm(b.offer.date)} в ${b.offer.time}`) : null)),
          h('div', { class: 'act' }, h('span', { class: 'status ' + b.status }, STATUS[b.status]),
            step ? h('button', { class: 'btn', type: 'button', 'data-testid': 'next-status', 'data-focus': 'step' + b.id, onclick: () => setStatus(b.id, step) }, STEP_LABEL[step]) : null)) };
    }) : [{ key: 'none', sig: 'none', build: () => h('li', { class: 'empty' }, all.length ? 'Впереди на этот день записей нет.' : 'На этот день записей нет. Запишите пациента по звонку.') }]));
  }
  const span = m => m < 60 ? `${m} мин` : m < 600 && m % 60 ? `${Math.floor(m / 60)} ч ${m % 60} мин` : `${Math.floor(m / 60)} ч`;
  const REPORT_LIMIT = 6;
  function renderWaiting() {
    const { sla, waiting, unopened } = A.reports();
    $('sla').value = sla;
    keyed($('waiting'), waiting.length ? waiting.map(b => {
      const late = b.left < 0, text = late ? `просрочено на ${span(-b.left)}` : `осталось ${span(b.left)}`;
      return { key: b.id, sig: text, build: () => h('li', { class: 'wrow' + (late ? ' late' : ''), 'data-testid': 'report' },
        h('div', {}, h('b', {}, b.name), h('p', { class: 'muted' }, `${studyNames(b)}. Снимок ${dm(b.date)} в ${b.time}`), h('p', { class: 'left' }, text)),
        h('button', { class: 'btn', type: 'button', 'data-testid': 'ready-' + b.id, 'data-focus': 'ready' + b.id, onclick: () => setStatus(b.id, 'ready') }, 'Заключение готово')) };
    }) : [{ key: 'none', sig: 'none', build: () => h('li', { class: 'empty' }, 'Все заключения отданы.') }]);
    $('unopened-box').hidden = !unopened.length;
    const rest = unopened.length - REPORT_LIMIT;
    keyed($('unopened'), unopened.slice(0, REPORT_LIMIT).map(b => {
      const text = (b.ago ? `отправлено ${span(b.ago)} назад` : 'отправлено только что') + (b.nudgedAt ? `, напомнили в ${b.nudgedAt.slice(11)}` : '');
      return { key: b.id, sig: text, build: () => h('li', { class: 'wrow', 'data-testid': 'unopened-row' }, h('div', {}, h('b', {}, b.name), h('p', { class: 'muted' }, text)),
        b.nudgedAt ? null : h('button', { class: 'btn', type: 'button', 'data-testid': 'nudge', 'data-focus': 'nudge' + b.id, onclick: () => { try { A.nudge(b.id); toast(`Напоминание записано: ${b.name}`); } catch { renderAll(); } } }, 'Напомнить')) };
    }).concat(rest > 0 ? [{ key: 'rest', sig: String(rest), build: () => h('li', { class: 'empty' }, `И ещё ${rest}`) }] : []));
  }

  /* ---------- что сделать ---------- */
  const tomorrow = () => A.addDays(A.now().date, 1);
  function confirmState() {
    const day = tomorrow(), all = A.list(day), act = all.filter(live), open = act.filter(b => b.status === 'booked');
    return { day, total: act.length, open, ok: act.length - open.length, unsent: open.filter(b => !b.reminded && !b.askMove), wait: open.filter(b => b.reminded && !b.askMove), ask: act.filter(b => b.askMove && movable(b)),
      freed: all.filter(b => b.status === 'cancelled' && b.reminded && A.day(day, ['lumbar']).find(x => x.time === b.time)?.free) };
  }
  function renderTasks() {
    const c = confirmState(), r = A.reports(), late = r.waiting.filter(b => b.left < 0).length, now = A.now(), at = stamp(now.date, now.time);
    const shut = A.blocks().filter(k => stamp(k.date, k.time) + k.min > at).sort((a, b) => stamp(a.date, a.time) - stamp(b.date, b.time))[0];
    const until = shut && (m => m >= 1440 ? toTime(m - 1440) : toTime(m))(toMin(shut.time) + shut.min);
    const items = [
      { id: 'confirm', n: c.open.length, title: c.open.length ? 'Завтра не подтвердили' : 'На завтра все подтвердили', note: c.ask.length ? `${c.ask.length} ${plural(c.ask.length, 'просит', 'просят', 'просят')} перенести` : c.unsent.length ? `напомнить: ${c.unsent.length} из ${c.total}` : c.wait.length ? `ждём ответ: ${c.wait.length}` : `записей: ${c.total}`, go: e => openPanel({ type: 'confirm' }, e) },
      { id: 'reports', n: late, title: late ? 'Заключения просрочены' : 'Просроченных заключений нет', note: `ждут: ${r.waiting.length}, не открыли: ${r.unopened.length}`, go: () => { const t = $('wait-title'); t.scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' }); t.focus({ preventScroll: true }); } },
      { id: 'delay', title: 'Аппарат задерживается', note: shut ? `${REASON[shut.reason].toLowerCase()} ${dm(shut.date)}, ${shut.time} – ${until}` : 'сдвинуть записи и предупредить', go: e => openPanel({ type: 'delay' }, e) },
    ];
    keyed($('tasks'), items.map(x => ({ key: x.id, sig: [x.n, x.title, x.note].join('|'), build: () => h('button', { type: 'button', class: 'task', 'data-testid': 'task-' + x.id, 'data-focus': 'task-' + x.id, onclick: x.go },
      x.n === undefined ? h('span', { class: 'num plus', 'aria-hidden': 'true' }, '+30') : h('span', { class: 'num' + (x.n ? ' hot' : '') }, String(x.n)), h('span', { class: 'tt' }, h('b', {}, x.title), h('small', {}, x.note))) })));
  }
  const msgNode = m => h('li', { class: 'msg' }, h('header', {}, h('span', {}, `${m.name}, ${m.phone}`), h('span', {}, `${dm(m.at.slice(0, 10))} ${m.at.slice(11)}`)), h('p', {}, msgText(m)));
  function renderLog() {
    const items = A.outbox();
    $('log').tabIndex = items.length ? 0 : -1;
    keyed($('log'), items.length ? items.map(m => ({ key: m.id + m.bookingId + m.type, sig: m.text, build: () => msgNode(m) }))
      : [{ key: 'none', sig: 'none', build: () => h('li', { class: 'empty' }, 'Пока пусто. Сообщения появятся после записи, переноса или предложения окна.') }]);
  }

  /* ---------- панель ---------- */
  const panel = $('panel'), body = $('panel-body'), title = $('panel-title');
  let view = null, viewSig = '', opener = null;
  function openPanel(v, e) {
    if (!panel.open) opener = document.activeElement?.dataset.focus || document.activeElement?.id || null;
    view = v; viewSig = '';
    panel.classList.toggle('anim', !!e && e.detail > 0); // с клавиатуры без анимации
    $('panel-back').hidden = !v.back;
    renderPanel(true);
    if (!panel.open) panel.showModal();
    body.scrollTop = 0; title.focus({ preventScroll: true });
  }
  panel.addEventListener('close', () => {
    view = null; body.replaceChildren();
    const back = opener && (document.querySelector(`[data-focus="${opener}"]`) || $(opener));
    (back || document.querySelector('[data-testid^="gap-"]') || $('quick-open')).focus({ preventScroll: true });
  });
  $('panel-close').addEventListener('click', () => panel.close());
  $('panel-back').addEventListener('click', () => { if (view?.back) openPanel({ type: view.back }); });
  panel.addEventListener('click', e => { if (e.target === panel) panel.close(); });
  function paint(sig, ...nodes) {
    if (sig === viewSig) return;
    viewSig = sig;
    const keep = body.contains(document.activeElement) ? document.activeElement.dataset.focus : null, top = body.scrollTop;
    body.replaceChildren(...nodes.flat().filter(Boolean));
    body.scrollTop = top;
    if (panel.open && !body.contains(document.activeElement)) (keep && body.querySelector(`[data-focus="${keep}"]`) || title).focus({ preventScroll: true });
  }
  function renderPanel(force) {
    if (!view) return;
    if (view.type === 'gap') renderGap();
    else if (view.type === 'book') renderBooking();
    else if (view.type === 'confirm') renderConfirm();
    else if (view.type === 'delay') renderDelay();
    else if (view.type === 'block') renderBlock();
    else if (view.type === 'quick') { if (force) renderQuick(); else view.refresh?.(); }
  }

  /* Кому предложить. Aspan.candidates берёт пятерых с ближайшими записями, поэтому в тот же день они
     часто все сегодняшние: их перенос не уменьшает пустоту дня, а двигает её. Добавляем тех, кто записан
     на другие дни, по тем же правилам (хочет раньше, исследование помещается) и ставим их первыми. */
  function candidatesFor(d, time) {
    const base = A.candidates(d, time), seen = new Set(base.map(b => b.id));
    const extra = A.list().filter(b => !seen.has(b.id) && b.wantEarlier && movable(b) && b.date > d && A.day(d, b.studyIds, b.id).find(x => x.time === time)?.free).slice(0, 4);
    const all = base.concat(extra);
    return all.filter(b => b.date !== d).slice(0, 4).concat(all.filter(b => b.date === d).slice(0, 3));
  }
  const dayLost = d => A.stats(d).lost;
  function renderGap() {
    const d = view.date;
    if (view.done) {
      const r = view.done, rest = A.gaps(d).find(g => toMin(g.from) >= toMin(r.time)) || A.gaps(d)[0];
      title.textContent = `Окно ${r.time} заполнено`;
      return paint('done' + r.id + (rest?.from || ''),
        h('div', { class: 'done-box anim-in', 'data-testid': 'filled', role: 'status' },
          h('h3', {}, `${r.name} придёт ${dm(d)} в ${r.time}`),
          h('div', { class: 'change' }, h('span', {}, 'Пустые окна дня'), h('span', {}, r.lostBefore !== r.lostAfter ? [h('s', {}, money(r.lostBefore)), ' '] : null, h('strong', {}, money(r.lostAfter)))),
          h('div', { class: 'change' }, h('span', {}, 'Заполнено всего'), h('span', {}, h('s', {}, money(r.recBefore)), ' ', h('strong', {}, money(r.recAfter))))),
        h('p', { class: 'muted' }, r.sameDay ? `Освободилось время ${r.oldTime}. Сумма по дню не изменилась, но на это окно есть ещё несколько часов.` : `Освободилось время ${dm(r.oldDate)} в ${r.oldTime}. До него есть запас, чтобы его занять.`),
        h('div', { class: 'bubble' }, r.text),
        h('div', { class: 'btns' },
          rest ? h('button', { class: 'btn primary', type: 'button', 'data-focus': 'more', onclick: e => openPanel({ type: 'gap', date: d, from: rest.from, at: rest.from }, e) }, `Следующее окно ${rest.from}`) : null,
          h('button', { class: 'btn', type: 'button', 'data-testid': 'done-close', 'data-focus': 'close', onclick: () => panel.close() }, 'Вернуться к суткам')));
    }
    const slots = A.day(d, ['lumbar']);
    const waiting = A.list().find(b => b.offer && movable(b) && b.offer.date === d && b.offer.time === view.at);
    if (waiting && !A.day(d, waiting.studyIds, waiting.id).find(x => x.time === view.at).free) {
      title.textContent = `Время ${view.at} уже заняли`;
      return paint('taken' + waiting.id, h('p', { class: 'err', role: 'alert', 'data-testid': 'gap-error' }, `Пока ждали ответ (${waiting.name}), это время заняли. Напишите, что окна больше нет. Прежняя запись на ${dm(waiting.date)} в ${waiting.time} сохраняется.`),
        h('div', { class: 'btns' }, h('button', { class: 'btn primary', type: 'button', 'data-testid': 'taken-ok', onclick: () => { A.decline(waiting.id); panel.close(); } }, 'Снять предложение')));
    }
    const gap = A.gaps(d).find(g => view.at >= g.from && view.at < g.to) || A.gaps(d).find(g => view.from >= g.from && view.from < g.to);
    if (!gap) {
      title.textContent = 'Окно уже занято';
      return paint('gone', h('p', {}, 'Пока вы смотрели, это время заняли или оно прошло.'), h('div', { class: 'btns' }, h('button', { class: 'btn primary', type: 'button', onclick: () => panel.close() }, 'Выбрать другое окно')));
    }
    const inside = slots.filter(x => x.time >= gap.from && x.time < gap.to);
    if (!inside.some(x => x.time === view.at)) view.at = gap.from;
    const at = view.at, night = A.isNight(at);
    title.textContent = `Свободно ${gap.from} – ${gap.to}`;
    const pending = A.list().find(b => b.offer && movable(b) && b.offer.date === d && b.offer.time === at);
    const picker = inside.length > 1 ? h('div', { class: 'block' }, h('h3', {}, 'С какого времени'), h('div', { class: 'times' }, inside.map(x =>
      h('button', { class: 'btn', type: 'button', 'aria-pressed': String(x.time === at), 'data-focus': 't' + x.time, onclick: () => { view.at = x.time; view.error = ''; renderGap(); } }, x.time)))) : null;
    const intro = h('p', { class: 'muted' }, `${fmtDate(d, { day: 'numeric', month: 'long' })}, ${night ? 'ночной' : 'дневной'} тариф. Пустует на сумму до ${money(gap.lost)}.`);
    const error = h('p', { class: 'err', role: 'alert', 'data-testid': 'gap-error' }, view.error || '');
    const phone = h('button', { class: 'btn', type: 'button', 'data-focus': 'phone', 'data-testid': 'gap-quick', onclick: e => openPanel({ type: 'quick', date: d, time: at }, e) }, `Записать на ${at} по звонку`);

    if (pending) {
      const msg = A.outbox().find(m => m.bookingId === pending.id && m.type === 'offer');
      return paint(['pending', at, pending.id, view.error, inside.length].join('|'), intro, picker,
        h('div', { class: 'block anim-in' }, h('h3', {}, `Предложено: ${pending.name}, ${pending.phone}`), pending.lang === 'kz' ? h('p', { class: 'muted' }, 'Пациент выбрал казахский язык.') : null,
          h('div', { class: 'bubble', 'data-testid': 'offer-text' }, msgText(msg)),
          h('p', { class: 'muted' }, 'Это демо: сообщение не отправлено. Ответьте за пациента.'),
          h('div', { class: 'answer' },
            h('button', { class: 'btn primary', type: 'button', 'data-testid': 'accept', 'data-focus': 'accept', onclick: () => accept(pending, d, at) }, 'Пациент согласился'),
            h('button', { class: 'btn', type: 'button', 'data-testid': 'decline', 'data-focus': 'decline', onclick: () => { A.decline(pending.id); view.declined = (view.declined || []).concat(pending.id + at); view.error = ''; renderGap(); } }, 'Отказался')),
          error));
    }
    const cands = candidatesFor(d, at);
    paint(['list', at, view.error, inside.length, gap.lost, (view.declined || []).join(), cands.map(c => c.id + c.date + c.time).join()].join('|'), intro, picker, error,
      cands.length ? h('div', { class: 'block' }, h('h3', {}, 'Просили время пораньше'),
        h('ul', { class: 'cands' }, cands.map(b => {
          const price = A.price(b.studyIds, at), declined = (view.declined || []).includes(b.id + at), same = b.date === d;
          return h('li', { class: 'cand', 'data-testid': 'candidate' },
            h('div', {}, h('b', {}, b.name), h('span', {}, `${studyNames(b)}, ${dur(b.min)}`),
              h('span', {}, `Запись ${same ? 'в этот день' : 'на ' + dm(b.date)} в ${b.time}. ${price === b.price ? 'Цена та же, ' + money(price) : 'Цена станет ' + money(price) + ' вместо ' + money(b.price)}`),
              h('span', { class: same ? 'eff neutral' : 'eff' }, same ? `Освободится ${b.time}: пустота дня не уменьшится` : `Уменьшит пустые окна дня`)),
            declined ? h('span', {}, 'Отказался') : h('button', { class: 'btn primary', type: 'button', 'data-testid': 'offer', 'data-focus': 'offer' + b.id, 'aria-label': `Предложить: ${b.name}`, onclick: () => {
              try { A.offer(b.id, d, at); view.error = ''; } catch { view.error = `Время ${at} уже заняли. Выберите другое.`; }
              renderGap(); body.querySelector('[data-testid="accept"]')?.focus({ preventScroll: true });
            } }, 'Предложить'));
        })))
        : h('p', { 'data-testid': 'no-candidates' }, 'Сейчас некому предложить: никто из записанных позже не просил время пораньше. Окно можно отдать тому, кто позвонит.'),
      h('div', { class: 'btns' }, phone));
  }
  function accept(b, d, at) {
    const lostBefore = dayLost(d), recBefore = A.stats(d).recovered, oldDate = b.date, oldTime = b.time;
    fresh.set(b.id, Date.now() + 2600);
    let moved;
    view.accepting = true;
    try { moved = A.accept(b.id); }
    catch (e) {
      view.accepting = false; fresh.delete(b.id);
      view.error = e.code === 'TAKEN' ? `Пока ждали ответ, время ${at} заняли. Напишите пациенту, что окна больше нет.` : 'Эту запись уже изменили, перенести не получилось.';
      A.decline(b.id); viewSig = ''; return renderGap();
    }
    view.accepting = false;
    view.done = { id: moved.id, name: moved.name, time: at, oldDate, oldTime, sameDay: oldDate === d, lostBefore, lostAfter: dayLost(d), recBefore, recAfter: A.stats(d).recovered, text: msgText(A.outbox().find(m => m.bookingId === moved.id && m.type === 'moved')) };
    renderAll(); body.querySelector('[data-testid="done-close"]')?.focus({ preventScroll: true });
  }

  function renderBooking() {
    const b = A.list().find(x => x.id === view.id);
    if (!b) { title.textContent = 'Записи больше нет'; return paint('nobook', h('p', {}, 'Запись удалена, например после сброса демо.')); }
    title.textContent = b.name;
    const a = b.safety || {}, asked = Object.keys(a).length;
    const rows = [['Дата и время', `${dm(b.date)} в ${b.time}, ${dur(b.min)}`], ['Исследование', studyNames(b)], ['Цена', money(b.price)], ['Телефон', b.phone], ['Язык сообщений', b.lang === 'kz' ? 'казахский' : 'русский'], ['Откуда', SOURCE[b.source] || b.source], ['Номер', b.code || 'из журнала'], ['Статус', STATUS[b.status]]];
    const kv = list => h('dl', { class: 'kv' }, list.map(([k, v, hit]) => h('div', { class: hit ? 'hit' : null }, h('dt', {}, k), h('dd', {}, v))));
    const questions = [['metal', 'Металл в теле'], ['pregnant', 'Беременность'], ['claustro', 'Боязнь закрытых пространств'], ['child', 'Ребёнок']];
    if (b.studyIds.some(i => D.byId[i].contrast)) questions.push(['allergy', 'Аллергия на контраст'], ['kidney', 'Болезни почек']);
    const form = asked ? kv([['Вес', a.weight ? a.weight + ' кг' : 'не указан', Number(a.weight) > D.clinic.mri.maxKg], ['Кардиостимулятор', a.pacemaker ? 'да' : 'нет', a.pacemaker], ...questions.map(([k, label]) => [label, a[k] ? 'да' : 'нет', a[k]])])
      : h('p', { class: 'muted' }, `Анкета не заполнена. Спросите про вес (до ${D.clinic.mri.maxKg} кг), кардиостимулятор и металл в теле.`);

    let moveBox = null;
    if (movable(b)) {
      const md = view.moveDate || (view.moveDate = b.date < A.now().date ? A.now().date : b.date);
      const free = A.day(md, b.studyIds, b.id).filter(x => x.free && !(md === b.date && x.time === b.time));
      if (!free.some(x => x.time === view.moveTime)) view.moveTime = null;
      const select = h('select', { 'data-focus': 'mdate', 'data-testid': 'move-date', onchange: e => { view.moveDate = e.target.value; view.moveTime = null; view.error = ''; renderBooking(); } },
        Array.from({ length: A.HORIZON }, (_, i) => { const x = A.addDays(A.now().date, i); return h('option', { value: x, selected: x === md }, fmtDate(x, { day: 'numeric', month: 'long', weekday: 'short' })); }));
      moveBox = h('div', { class: 'block' }, h('h3', {}, 'Перенести'), h('label', { class: 'field' }, 'День', select),
        free.length ? h('div', { class: 'times' }, free.map(x => h('button', { class: 'btn', type: 'button', 'aria-pressed': String(x.time === view.moveTime), 'data-focus': 'm' + x.time, 'data-testid': 'move-time', onclick: () => { view.moveTime = x.time; view.error = ''; renderBooking(); } }, x.time))) : h('p', { class: 'muted' }, 'В этот день свободного времени нет.'),
        view.moveTime ? h('button', { class: 'btn primary', type: 'button', 'data-testid': 'move-apply', 'data-focus': 'mapply', onclick: () => {
          const to = view.moveDate, at = view.moveTime;
          try { view.moveTime = null; view.error = ''; A.move(b.id, to, at); fresh.set(b.id, Date.now() + 2600); toast(`Перенесено на ${dm(to)} в ${at}`); }
          catch (e) { view.error = e.code === 'TAKEN' ? 'Это время уже заняли, выберите другое.' : 'Эту запись уже нельзя перенести.'; renderBooking(); }
        } }, `Перенести на ${dm(md)} в ${view.moveTime}, ${money(A.price(b.studyIds, view.moveTime))}`) : null);
    }
    const steps = nextSteps(b);
    const cancelBox = !movable(b) ? null : view.confirm
      ? h('div', { class: 'block' }, h('p', {}, 'Отменить запись? Время освободится, пациенту запишется сообщение.'), h('div', { class: 'btns' },
        h('button', { class: 'btn danger solid', type: 'button', 'data-testid': 'cancel-yes', 'data-focus': 'cyes', onclick: () => { view.confirm = false; try { A.cancel(b.id); } catch { view.error = 'Эту запись уже нельзя отменить.'; renderBooking(); } } }, 'Да, отменить'),
        h('button', { class: 'btn', type: 'button', 'data-focus': 'cno', onclick: () => { view.confirm = false; renderBooking(); body.querySelector('[data-testid="cancel"]')?.focus(); } }, 'Оставить запись')))
      : h('div', { class: 'btns' }, h('button', { class: 'btn danger', type: 'button', 'data-testid': 'cancel', 'data-focus': 'cancel', onclick: () => { view.confirm = true; renderBooking(); body.querySelector('[data-focus="cno"]')?.focus(); } }, 'Отменить запись'));
    paint(JSON.stringify([b, view.moveDate, view.moveTime, view.confirm, view.error, moveBox?.textContent, steps]),
      b.ask?.length ? h('p', { class: 'meta' }, h('span', {}, 'Врачу проверить:'), askTags(b)) : null,
      noteTags(b).some(Boolean) ? h('p', { class: 'meta' }, noteTags(b)) : null,
      h('p', { class: 'err', role: 'alert' }, view.error || ''),
      steps.length ? h('div', { class: 'btns' }, steps.map((s, i) => h('button', { class: 'btn' + (i === 0 && s !== 'no_show' ? ' primary' : ''), type: 'button', 'data-focus': 's' + s, onclick: () => setStatus(b.id, s) }, STEP_LABEL[s]))) : null,
      kv(rows), h('div', { class: 'block' }, h('h3', {}, 'Анкета'), form), moveBox, cancelBox);
  }

  /* ---------- подтверждение накануне ---------- */
  let replyTimers = [];
  const stopReplies = () => { replyTimers.forEach(clearTimeout); replyTimers = []; };
  /* Демо: разыгрываем ответы пациентов. Записи, сделанные на сайте вручную, не трогаем: на них отвечает сам показывающий. */
  function playReplies() {
    stopReplies();
    const ids = confirmState().wait.filter(b => b.demo).map(b => b.id), script = ['yes', 'cancel', 'yes', 'move', 'yes', null];
    ids.forEach((id, i) => { const answer = script[i % script.length]; if (answer) replyTimers.push(setTimeout(() => { try { A.reply(id, answer); } catch { /* запись уже изменили вручную */ } }, 350 * (i + 1))); });
    replyTimers.push(setTimeout(() => { replyTimers = []; viewSig = ''; renderAll(); }, 350 * (ids.length + 1)));
    viewSig = ''; renderAll();
  }
  function renderConfirm() {
    const c = confirmState(), name = b => h('div', {}, h('b', {}, `${b.time}  ${b.name}`), h('span', {}, studyNames(b)), h('span', {}, b.phone)), busy = replyTimers.length > 0;
    title.textContent = `Завтра, ${fmtDate(c.day, { day: 'numeric', month: 'long' })}`;
    const answer = (b, a, label) => h('button', { class: 'btn', type: 'button', 'data-testid': 'reply-' + a, 'data-focus': a + b.id, 'aria-label': `${b.name}: ${label.toLowerCase()}`, onclick: () => { try { A.reply(b.id, a); } catch { toast('Эту запись уже изменили'); } } }, label);
    const group = (label, list, row) => list.length ? h('section', { class: 'block' }, h('h3', {}, `${label}: ${list.length}`), h('ul', { class: 'cands' }, list.map(row))) : null;
    const first = c.unsent[0], shown = c.wait.find(b => b.lang === 'ru') || c.wait[0], sample = shown && A.outbox().find(m => m.bookingId === shown.id && m.type === 'remind');
    paint(JSON.stringify([c, busy]),
      h('div', { class: 'meter' }, h('p', {}, h('b', {}, `Подтвердили ${c.ok} из ${c.total}`)), h('div', { class: 'bar-line', 'aria-hidden': 'true' }, h('i', { style: `width:${c.total ? c.ok / c.total * 100 : 0}%` }))),
      first ? h('div', { class: 'block' }, h('button', { class: 'btn primary', type: 'button', 'data-testid': 'remind-all', 'data-focus': 'remind', onclick: () => A.remind(c.unsent.map(b => b.id)) }, `Напомнить всем: ${c.unsent.length}`), h('p', { class: 'muted' }, 'Это демо: сообщения не уйдут, их текст появится в журнале.')) : null,
      group('Отменили, окно свободно', c.freed, b => h('li', { class: 'cand', 'data-testid': 'freed' }, name(b), h('button', { class: 'btn primary', type: 'button', 'data-testid': 'freed-offer', 'data-focus': 'freed' + b.id, onclick: e => openPanel({ type: 'gap', date: c.day, from: (A.gaps(c.day).find(g => toMin(g.from) <= toMin(b.time) && toMin(b.time) < (g.to === '24:00' ? 1440 : toMin(g.to))) || {}).from || b.time, at: b.time, back: 'confirm' }, e) }, 'Предложить другому'))),
      group('Просят перенести', c.ask, b => h('li', { class: 'cand' }, name(b), h('button', { class: 'btn primary', type: 'button', 'data-testid': 'ask-move', 'data-focus': 'askmove' + b.id, onclick: e => openPanel({ type: 'book', id: b.id, back: 'confirm' }, e) }, 'Выбрать время'))),
      c.wait.length ? h('section', { class: 'block' }, h('h3', {}, `Ждём ответ: ${c.wait.length}`), sample ? h('div', { class: 'bubble' }, msgText(sample)) : null,
        c.wait.some(b => b.demo) ? h('button', { class: 'btn', type: 'button', disabled: busy, 'data-testid': 'play', 'data-focus': 'play', onclick: playReplies }, busy ? 'Пациенты отвечают' : 'Демо: показать ответы пациентов') : null,
        h('ul', { class: 'cands' }, c.wait.map(b => h('li', { class: 'cand', 'data-testid': 'wait-reply' }, name(b), h('div', { class: 'btns three' }, answer(b, 'yes', 'Придёт'), answer(b, 'move', 'Перенести'), answer(b, 'cancel', 'Отменить')))))) : null,
      group('Ещё не напоминали', c.unsent, b => h('li', { class: 'cand' }, name(b))),
      !c.open.length && !c.ask.length && !c.freed.length ? h('p', {}, 'Все записи на завтра подтверждены.') : null);
  }

  /* ---------- задержка и обслуживание ---------- */
  const DELAY_ERR = { BUSY_NOW: 'В это время на аппарате уже идёт исследование. Выберите время позже.', BLOCKED: 'Это время уже закрыто. Выберите другое.', PAST: 'Это время прошло. Выберите другое.', TOO_FAR: 'Записи уходят дальше двух недель. Сократите время.', BAD_TIME: 'Проверьте время.' };
  const whenTo = (m, day) => (m.date === day ? '' : dm(m.date) + ' ') + m.time;
  /* Обслуживание можно выбрать заранее, поэтому предлагаем начало, при котором двигать меньше всего людей. */
  let calmKey = '', calmTime = '';
  function calmest(day, times, min) {
    const key = [day, times[0], min, A.list(day).map(b => b.id + b.time + b.status).join(), A.blocks().length].join('|');
    if (key === calmKey) return calmTime;
    let best = Infinity; calmKey = key; calmTime = times[0];
    for (const x of times) { let n; try { n = A.planDelay({ date: day, time: x, min }).moves.length; } catch { continue; } if (n < best) { best = n; calmTime = x; } if (!n) break; }
    return calmTime;
  }
  function renderDelay() {
    const v = view, soon = A.earliest();
    if (v.done) {
      const p = v.done, n = p.moves.length;
      title.textContent = 'Готово';
      return paint('delay-done', h('div', { class: 'done-box anim-in', role: 'status', 'data-testid': 'delay-done' }, h('h3', {}, `Закрыто ${dm(p.date)}, ${p.time} – ${p.end.time}`), h('p', {}, n ? `Сдвинули ${n} ${plural(n, 'запись', 'записи', 'записей')}, каждому пациенту записано сообщение с новым временем.` : 'Записей на это время не было, никого двигать не пришлось.')),
        n ? moveList(p) : null, h('div', { class: 'btns' }, h('button', { class: 'btn primary', type: 'button', 'data-testid': 'delay-close', 'data-focus': 'dclose', onclick: () => { date = clampDate(p.date); panel.close(); renderAll(); } }, 'Вернуться к суткам')));
    }
    v.mode ||= 'delay'; v.min ||= 30;
    const service = v.mode === 'service', set = o => { Object.assign(v, o, { error: '' }); renderDelay(); };
    if (!service) v.date = soon.date; else if (!v.date || v.date < soon.date) v.date = soon.date;
    const from = v.date === soon.date ? toMin(soon.time) : 0, times = Array.from({ length: (1440 - from) / 30 }, (_, i) => toTime(from + i * 30));
    if (service && !v.byHand) v.time = calmest(v.date, times, v.min);
    if (!times.includes(v.time)) v.time = times[0];
    let p = null, problem = '';
    try { p = A.planDelay({ date: v.date, time: v.time, min: v.min }); } catch (e) { problem = DELAY_ERR[e.code] || 'Не получилось посчитать. Выберите другое время.'; }
    title.textContent = service ? 'Закрыть на обслуживание' : 'Аппарат задерживается';
    const pick = (list, value, key, label, testid) => h('div', { class: 'times', role: 'group' }, list.map(x => h('button', { class: 'btn', type: 'button', 'aria-pressed': String(x === value), 'data-focus': key + x, 'data-testid': testid + x, onclick: () => set({ [key]: x }) }, label(x))));
    const select = (label, key, list, text) => h('label', { class: 'field' }, label, h('select', { 'data-focus': 'd-' + key, 'data-testid': 'delay-' + key, onchange: e => set({ [key]: e.target.value, byHand: key === 'time' }) }, list.map(x => h('option', { value: x, selected: x === v[key] }, text(x)))));
    const days = Array.from({ length: A.HORIZON }, (_, i) => A.addDays(A.now().date, i)).filter(x => x >= soon.date), n = p ? p.moves.length : 0, far = p ? Math.max(0, ...p.moves.map(m => m.by)) : 0;
    paint(JSON.stringify([v.mode, v.date, v.time, v.min, v.byHand, v.error, problem, p && p.key, times[0]]),
      h('div', { class: 'times', role: 'group', 'aria-label': 'Что случилось' }, [['delay', 'Задержка сейчас'], ['service', 'Обслуживание']].map(([k, label]) => h('button', { class: 'btn', type: 'button', 'aria-pressed': String(v.mode === k), 'data-focus': 'mode' + k, 'data-testid': 'delay-mode-' + k, onclick: () => set({ mode: k, date: null, time: null, byHand: false, min: k === 'service' ? 120 : 30 }) }, label))),
      service ? h('div', { class: 'two' }, select('День', 'date', days, x => fmtDate(x, { day: 'numeric', month: 'long' })), select('С какого времени', 'time', times, x => x)) : select('С какого времени', 'time', times, x => x),
      service && !v.byHand ? h('p', { class: 'muted' }, 'Подобрали время, где меньше всего сдвигов. Можно выбрать своё.') : null,
      h('div', { class: 'block' }, h('h3', {}, 'На сколько'), pick(service ? [60, 120, 180, 240, 480] : [30, 60, 90, 120], v.min, 'min', dur, 'delay-min-')),
      h('p', { class: 'err', role: 'alert', 'data-testid': 'delay-error' }, v.error || problem),
      p ? h('div', { class: 'block', 'data-testid': 'delay-plan' }, h('h3', {}, n ? `Сдвинутся ${n} ${plural(n, 'запись', 'записи', 'записей')}` : 'Никого не заденет'), h('p', { class: 'muted' }, n ? 'Пустые окна забирают задержку, остальные приходят в своё время. Цена у всех прежняя.' : 'На это время записей нет, оно просто закроется для записи.'),
        far > 120 ? h('p', { class: 'warn' }, `Есть сдвиг на ${dur(far)}. Таким пациентам лучше позвонить.`) : null, n ? moveList(p) : null) : null,
      p ? h('button', { class: 'btn primary', type: 'button', 'data-testid': 'delay-apply', 'data-focus': 'dapply', onclick: () => {
        try { v.accepting = true; const r = A.applyDelay({ date: p.date, time: p.time, min: p.min, reason: v.mode, expect: p.key }); r.moves.forEach(m => fresh.set(m.id, Date.now() + 2600)); v.accepting = false; v.done = r; renderAll(); body.querySelector('[data-testid="delay-close"]')?.focus({ preventScroll: true }); }
        catch (e) { v.accepting = false; v.error = e.code === 'CHANGED' ? 'Пока вы смотрели, расписание изменилось. Проверьте список ещё раз.' : DELAY_ERR[e.code] || 'Не получилось. Попробуйте ещё раз.'; renderDelay(); }
      } }, n ? `Сдвинуть и предупредить: ${n}` : 'Закрыть время') : null,
      n ? h('p', { class: 'muted' }, 'Это демо: сообщения не уйдут, их текст появится в журнале.') : null);
  }
  const moveList = p => h('ul', { class: 'cands' }, p.moves.map(m => h('li', { class: 'cand', 'data-testid': 'delay-move' }, h('div', {}, h('b', {}, m.name), h('span', {}, m.phone)), h('p', { class: 'shift' }, h('s', {}, whenTo(m.from, p.date)), h('span', { class: 'sr' }, ' новое время '), h('strong', {}, whenTo(m.to, p.date))))));
  function renderBlock() {
    const k = A.blocks().find(x => x.id === view.id);
    title.textContent = k ? REASON[k.reason] : 'Время открыто';
    if (!k) return paint('noblock', h('p', {}, 'Это время снова доступно для записи.'));
    const end = toMin(k.time) + k.min, over = stamp(k.date, k.time) + k.min <= stamp(A.now().date, A.now().time);
    paint(JSON.stringify([k, over]), h('p', {}, `Аппарат закрыт ${dm(k.date)} с ${k.time} до ${toTime(end % 1440)}, ${dur(k.min)}.`),
      over ? null : h('div', { class: 'block' }, h('button', { class: 'btn', type: 'button', 'data-testid': 'unblock', 'data-focus': 'unblock', onclick: () => { try { A.unblock(k.id); } catch { /* уже открыли */ } panel.close(); toast('Время снова открыто для записи'); } }, 'Открыть время для записи'), h('p', { class: 'muted' }, 'Сдвинутые записи останутся на новом времени: пациентов уже предупредили.')));
  }

  /* ---------- поиск пациента ---------- */
  const find = $('find'), findList = $('find-list');
  let found = [], picked = -1;
  const FIND_LIMIT = 7;
  function closeFind() { findList.hidden = true; find.setAttribute('aria-expanded', 'false'); find.removeAttribute('aria-activedescendant'); picked = -1; }
  function mark(i) { picked = i; [...findList.querySelectorAll('[role="option"]')].forEach((n, k) => { n.setAttribute('aria-selected', String(k === i)); if (k === i) n.scrollIntoView({ block: 'nearest' }); }); if (i >= 0) find.setAttribute('aria-activedescendant', 'fo' + i); else find.removeAttribute('aria-activedescendant'); }
  function openFound(i) {
    const text = find.value.trim(), b = found[i]; closeFind(); find.value = '';
    if (b) { if (b.date >= FIRST && b.date <= LAST) { date = b.date; renderAll(); } openPanel({ type: 'book', id: b.id }); }
    else openPanel({ type: 'quick', date, ...(/\d{3}/.test(text) ? { phone: text } : { name: text }) });
  }
  function drawFind() {
    const text = find.value.trim(), all = text.length > 1 ? A.patients(text) : [], now = A.now();
    if (text.length < 2) { found = []; return closeFind(); }
    found = all.slice(0, FIND_LIMIT);
    const option = (i, cls, ...kids) => h('li', { role: 'option', id: 'fo' + i, class: cls, 'aria-selected': 'false', 'data-testid': cls ? 'find-new' : 'find-row', onmousedown: e => e.preventDefault(), onmousemove: () => { if (picked !== i) mark(i); }, onclick: () => openFound(i) }, kids);
    findList.replaceChildren(...found.map((b, i) => option(i, null, h('div', {}, h('b', {}, b.name), h('span', {}, `${b.phone}, ${b.code}`)), h('div', {}, h('b', {}, `${b.date === now.date ? 'сегодня' : b.date === A.addDays(now.date, 1) ? 'завтра' : dm(b.date)} в ${b.time}`), h('span', {}, STATUS[b.status])))),
      ...(found.length ? [] : [h('li', { class: 'find-note', role: 'presentation' }, 'В журнале такой записи нет.')]),
      ...(all.length > FIND_LIMIT ? [h('li', { class: 'find-note', role: 'presentation' }, `Ещё ${all.length - FIND_LIMIT}. Допишите имя или телефон.`)] : []),
      option(found.length, 'find-new', 'Записать нового по звонку'));
    findList.hidden = false; find.setAttribute('aria-expanded', 'true'); mark(0);
  }
  find.addEventListener('input', drawFind);
  find.addEventListener('focus', () => { if (find.value.trim().length > 1) drawFind(); });
  find.addEventListener('blur', closeFind);
  find.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (!findList.hidden) { e.preventDefault(); closeFind(); } else find.blur(); return; }
    if (findList.hidden) return;
    const n = found.length + 1;
    if (e.key === 'ArrowDown') { e.preventDefault(); mark((picked + 1) % n); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); mark((picked - 1 + n) % n); }
    else if (e.key === 'Enter') { e.preventDefault(); openFound(picked < 0 ? 0 : picked); }
  });
  document.addEventListener('keydown', e => { if ((e.key === '/' || e.key === '.' && e.code === 'Slash') && !panel.open && !e.ctrlKey && !e.metaKey && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) { e.preventDefault(); find.focus(); } });
  $('sla').addEventListener('change', e => A.setSla(Number(e.target.value)));

  /* ---------- запись по звонку ---------- */
  function renderQuick() {
    title.textContent = 'Запись по звонку';
    const v = view, today = A.now().date;
    let study = null;
    const startDate = v.date && v.date >= today ? v.date : today;
    const field = (label, control) => h('label', { class: 'field' }, label, control);
    const errBox = id => h('p', { class: 'err', id, role: 'alert' });
    const search = h('input', { type: 'search', 'data-testid': 'q-search', autocomplete: 'off', placeholder: 'колено, поясница, тізе', 'aria-describedby': 'e-study' });
    const studies = h('div', { class: 'studies', role: 'group', 'aria-label': 'Исследования' });
    const dateSel = h('select', { 'data-testid': 'q-date' }, Array.from({ length: A.HORIZON }, (_, i) => { const x = A.addDays(today, i); return h('option', { value: x, selected: x === startDate }, fmtDate(x, { day: 'numeric', month: 'long' })); }));
    const timeSel = h('select', { 'data-testid': 'q-time', 'aria-describedby': 'e-time' });
    const name = h('input', { 'data-testid': 'q-name', autocomplete: 'off', maxlength: '60', 'aria-describedby': 'e-name', value: v.name });
    const phone = h('input', { type: 'tel', inputmode: 'tel', 'data-testid': 'q-phone', autocomplete: 'off', placeholder: '8 7__ ___ __ __', 'aria-describedby': 'e-phone', value: v.phone });
    const weight = h('input', { type: 'number', inputmode: 'numeric', min: '1', max: '300', 'data-testid': 'q-weight', 'aria-describedby': 'e-safety' });
    const box = (k, label) => { const i = h('input', { type: 'checkbox', 'data-k': k }); return h('label', { class: 'check' }, i, label); };
    const checks = h('div', {}, box('pacemaker', 'Есть кардиостимулятор'), box('metal', 'Есть металл в теле'), box('pregnant', 'Беременность'), box('claustro', 'Боится закрытых пространств'), box('child', 'Ребёнок'), box('allergy', 'Аллергия на контраст'), box('kidney', 'Болезни почек'));
    const kz = h('input', { type: 'checkbox' }), early = h('input', { type: 'checkbox', checked: true });
    const price = h('p', { class: 'muted', 'aria-live': 'polite' });

    const fillTimes = () => {
      const keep = timeSel.value || (dateSel.value === v.date ? v.time : '');
      const free = A.day(dateSel.value, [study || 'lumbar']).filter(x => x.free);
      timeSel.replaceChildren(...(free.length ? free.map(x => h('option', { value: x.time }, x.time + (x.night ? ', ночной тариф' : ''))) : [h('option', { value: '' }, 'нет свободного времени')]));
      if (free.some(x => x.time === keep)) timeSel.value = keep;
      showPrice();
    };
    const showPrice = () => { price.textContent = study && timeSel.value ? `Назовите пациенту: ${money(A.price([study], timeSel.value))}` + (D.byId[study].fasting ? '. Приходить натощак, уточните у врача' : '') : 'Цена появится после выбора исследования и времени.'; };
    const fillStudies = () => {
      const found = A.search(search.value).slice(0, search.value.trim() ? 8 : 34);
      studies.replaceChildren(...(found.length ? found.map(s => h('button', { class: 'study', type: 'button', 'data-testid': 'q-study-' + s.id, 'aria-pressed': String(s.id === study), onclick: e => {
        study = s.id; [...studies.children].forEach(n => n.setAttribute('aria-pressed', String(n === e.currentTarget))); $('e-study').textContent = ''; fillTimes();
      } }, h('span', {}, s.ru), h('span', {}, `${money(s.day)} / ${money(s.night)}`))) : [h('p', { class: 'muted' }, 'Ничего не нашлось. КТ и УЗИ записывает администратор по своему журналу.')]));
    };
    const show = (id, el, text) => { $(id).textContent = text; if (el) el.setAttribute('aria-invalid', text ? 'true' : 'false'); };
    const submit = e => {
      e.preventDefault();
      for (const [id, el] of [['e-study', search], ['e-time', timeSel], ['e-name', name], ['e-phone', phone], ['e-safety', weight]]) show(id, el, '');
      const safety = {}; if (weight.value) safety.weight = Number(weight.value);
      checks.querySelectorAll('input').forEach(i => { safety[i.dataset.k] = i.checked; });
      const bad = [];
      if (!study) bad.push(['e-study', search, 'Выберите исследование из списка.']);
      if (!timeSel.value) bad.push(['e-time', timeSel, 'На этот день мест нет, выберите другой.']);
      if (name.value.trim().length < 2) bad.push(['e-name', name, 'Напишите имя пациента.']);
      if (!A.normPhone(phone.value)) bad.push(['e-phone', phone, 'Нужен номер Казахстана: 11 цифр, начинается с 8 7 или +7 7.']);
      if (bad.length) { bad.forEach(x => show(...x)); bad[0][1].focus(); return; }
      try {
        mine.add('pending');
        const b = A.create({ studyIds: [study], date: dateSel.value, time: timeSel.value, name: name.value, phone: phone.value, safety, source: 'phone', lang: kz.checked ? 'kz' : 'ru', wantEarlier: early.checked });
        mine.delete('pending'); mine.add(b.id); known.add(b.id); fresh.set(b.id, Date.now() + 2600);
        date = b.date; panel.close(); renderAll(); toast(`Записано: ${b.name}, ${dm(b.date)} в ${b.time}`, 'Открыть', () => openPanel({ type: 'book', id: b.id }));
      } catch (err) {
        mine.delete('pending');
        if (err.code === 'UNSAFE') show('e-safety', weight, `На МРТ так не записываем: вес больше ${D.clinic.mri.maxKg} кг или есть кардиостимулятор. Передайте вопрос врачу.`);
        else if (err.code === 'TAKEN') { fillTimes(); show('e-time', timeSel, 'Это время уже заняли, выберите другое.'); timeSel.focus(); }
        else show('e-name', name, 'Не получилось записать. Проверьте поля.');
      }
    };
    search.addEventListener('input', fillStudies);
    dateSel.addEventListener('change', fillTimes);
    timeSel.addEventListener('change', showPrice);
    const form = h('form', { class: 'block', novalidate: true, onsubmit: submit, 'data-testid': 'quick-form' },
      field('Исследование', search), studies, errBox('e-study'),
      h('div', { class: 'two' }, field('День', dateSel), field('Время', timeSel)), errBox('e-time'), price,
      field('Имя', name), errBox('e-name'), field('Телефон', phone), errBox('e-phone'),
      h('h3', {}, 'Спросите до записи'), field('Вес, кг', weight), checks, errBox('e-safety'),
      h('label', { class: 'check' }, early, 'Предложить, если освободится раньше'), h('label', { class: 'check' }, kz, 'Сообщения на казахском'),
      h('button', { class: 'btn primary', type: 'submit', 'data-testid': 'q-submit' }, 'Записать пациента'));
    viewSig = 'quick'; body.replaceChildren(form); fillStudies(); fillTimes();
    v.refresh = fillTimes;
  }

  /* ---------- уведомление ---------- */
  let toastTimer;
  function toast(text, label, action) {
    const t = $('toast');
    // открытая панель лежит в верхнем слое, уведомление должно быть внутри неё
    (panel.open ? panel : document.body).append(t);
    t.replaceChildren(h('span', {}, text), label ? h('button', { class: 'btn', type: 'button', onclick: () => { t.classList.remove('on'); action(); } }, label) : h('span'));
    t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 5000);
  }

  function renderAll() {
    renderHead(); renderTasks(); renderRibbon(); renderList(); renderWaiting(); renderLog();
    if (view && !view.accepting) renderPanel(false);
  }

  /* новые записи с сайта */
  A.subscribe(() => {
    const all = A.list();
    const added = all.filter(b => !known.has(b.id) && !b.demo && !mine.has(b.id));
    known = new Set(all.map(b => b.id));
    if (mine.has('pending')) return renderAll();
    added.forEach(b => fresh.set(b.id, Date.now() + 2600));
    renderAll();
    if (added.length) { const b = added[added.length - 1]; toast(`Новая запись ${SOURCE[b.source] || ''}: ${b.name}, ${dm(b.date)} в ${b.time}`, 'Показать', () => { date = clampDate(b.date); fresh.set(b.id, Date.now() + 2600); if (panel.open) panel.close(); renderAll(); document.querySelector(`[data-testid="booking-${b.id}"]`)?.scrollIntoView({ block: 'center' }); }); }
  });

  const go = d => { date = clampDate(d); showPast = false; showListPast = false; renderAll(); };
  $('date-prev').addEventListener('click', () => go(A.addDays(date, -1)));
  $('date-next').addEventListener('click', () => go(A.addDays(date, 1)));
  $('date-today').addEventListener('click', () => go(A.now().date));
  for (const id of ['quick-open', 'quick-open-dock']) $(id).addEventListener('click', e => openPanel({ type: 'quick', date }, e));
  $('reset').addEventListener('click', () => { if (panel.open) panel.close(); stopReplies(); fresh.clear(); known = new Set(); mine.add('pending'); A.reset(); mine.clear(); known = new Set(A.list().map(b => b.id)); go(A.now().date); toast('Демо сброшено к начальным данным'); });
  wide.addEventListener('change', renderRibbon);
  setInterval(renderAll, 30000);
  renderAll();
})();
