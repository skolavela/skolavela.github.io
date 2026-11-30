// Slepá mapa v1.1 - kontrola po úpravě
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const NEW = process.env.B || 'http://127.0.0.1:18234', OLD = process.env.OLD || 'http://127.0.0.1:18235';
const SH = '/workspace/shots/slepa11-';
const sleep = (t) => new Promise(r => setTimeout(r, t));
let bad = 0; const chk = (n, c, extra) => { console.log((c ? 'OK   ' : 'CHYBA ') + n + (extra ? '  ' + extra : '')); if (!c) bad++; };
(async () => {
const br = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errs = [];
async function page(vp, touch) {
  const pg = await br.newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.setRequestInterception(true); pg.on('request', r => /goatcounter|zgo\.at/.test(r.url()) ? r.abort() : r.continue());
  await pg.evaluateOnNewDocument(() => { let a = 987654321; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; });
  await pg.setViewport({ width: vp[0], height: vp[1], hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: 2 });
  return pg;
}
async function open(pg, base, st, hash) {
  await pg.goto(base + '/slepa-mapa/', { waitUntil: 'networkidle0' });
  await pg.evaluate((o) => localStorage.setItem('slepa-mapa.v1', JSON.stringify(o)), st);
  await pg.goto('about:blank');
  await pg.goto(base + '/slepa-mapa/' + (hash || ''), { waitUntil: 'networkidle0' });
}
// bod na obrazovce, kde pickAll vrátí prvek k (volitelně i prvek k2) - hledá kolem prvku
const spot = (pg, k, k2, strict) => pg.evaluate((k, k2, strict) => {
  const it = SlepaMapa.ITEMS.find(i => i.key === k), svg = document.getElementById('map'); svg.scrollIntoView({ block: 'center' }); const m = svg.getScreenCTM();
  const P = (x, y) => { const p = svg.createSVGPoint(); p.x = x; p.y = y; const r = p.matrixTransform(m); return [Math.round(r.x), Math.round(r.y)]; };
  const good = (x, y) => [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].every(([a, b]) => { const l = SlepaMapa.pickAll(x + a, y + b); return (strict ? l[0] === k : l.includes(k)) && (!k2 || l.includes(k2)); });
  const c = P(it.cx ?? it.x, it.cy ?? it.y);
  if (good(...c)) return c;
  for (let r = 2; r < 400; r += 2) for (let a = 0; a < 360; a += 10) { const x = Math.round(c[0] + r * Math.cos(a * Math.PI / 180)), y = Math.round(c[1] + r * Math.sin(a * Math.PI / 180)); if (y > 0 && y < innerHeight && good(x, y)) return [x, y]; }
  return null;
}, k, k2 || null, !!strict);

// ---------- 1 + 2: Kraje + Řeky, 10 otázek, Lehčí / Těžší ----------
async function play(base, diff, shot, mode) {
  mode = mode || 'najdi';
  const pg = await page([1180, 820]);
  await open(pg, base, { mode, layers: { kraje: true, mesta: false, reky: true, pohori: false }, count: '10', diff });
  await pg.click('#start'); await sleep(60);
  const log = []; let step = 0;
  while (step < 80) {
    const st = await pg.evaluate(() => ({ view: SlepaMapa.view, cur: SlepaMapa.Q && SlepaMapa.Q.queue[SlepaMapa.Q.pos], cnt: document.getElementById('count').textContent }));
    if (st.view !== 'quiz') break;
    const wrong = step % 3 === 1;
    let target = st.cur;
    if (wrong) target = await pg.evaluate((k) => { const L = k.split(':')[0]; return SlepaMapa.ITEMS.find(i => i.layer === L && i.key !== k).key; }, st.cur);
    if (mode === 'coto') { await pg.evaluate((cur, wrong) => { const bs = [...document.querySelectorAll('#task .a-choice')]; (wrong ? bs.find(b => b.dataset.k !== cur) : bs.find(b => b.dataset.k === cur)).click(); }, st.cur, wrong); await sleep(40); }
    else { const p = await spot(pg, target, null, true); await pg.mouse.click(...p); await sleep(40); }
    const after = await pg.evaluate(() => ({ fb: document.getElementById('fb').textContent }));
    if (shot && step === 6) await pg.screenshot({ path: SH + 'lehci-po-odpovedi.png' });
    await pg.click('#next'); await sleep(40);
    const states = await pg.evaluate(() => [...document.querySelectorAll('#map .ft[data-s]')].map(e => e.dataset.k + '=' + e.dataset.s).sort());
    const labels = await pg.evaluate(() => [...document.querySelectorAll('#map .lbls text')].map(t => t.textContent));
    const done = await pg.evaluate(() => SlepaMapa.Q ? [...(SlepaMapa.Q.done || [])] : []);
    const vw = await pg.evaluate(() => SlepaMapa.view);
    if (vw !== 'quiz') break;
    log.push({ cur: st.cur, cnt: st.cnt, wrong, fb: after.fb, states, labels, done });
    step++;
  }
  const end = await pg.evaluate(() => document.getElementById('task').innerText);
  if (shot) await pg.screenshot({ path: SH + shot });
  await pg.close();
  return { log, end };
}
const oldR = await play(OLD, 'hard');
const hardR = await play(NEW, 'hard', 'tezsi-konec.png');
const easyR = await play(NEW, 'easy', 'lehci-konec.png');
const oldC = await play(OLD, 'hard', null, 'coto'), hardC = await play(NEW, 'hard', null, 'coto'), easyC = await play(NEW, 'easy', 'lehci-coto-konec.png', 'coto');
const stripC = (r) => JSON.stringify(r.log.map(x => [x.cur, x.cnt, x.wrong, x.fb, x.states]));
chk('Co to je, Těžší: stejné jako v1', stripC(oldC) === stripC(hardC) && oldC.end === hardC.end, hardC.log.length + ' kroků');
chk('Co to je, Lehčí: zvládnuté zůstávají vyznačené', easyC.log.every((x, i) => easyC.log.slice(0, i + 1).filter(y => !y.wrong).every(y => x.states.includes(y.cur + '=ok'))));
const strip = (r) => JSON.stringify(r.log.map(x => [x.cur, x.cnt, x.wrong, x.fb, x.states]));
{ const a = oldR.log, b = hardR.log; for (let i = 0; i < Math.max(a.length, b.length); i++) if (JSON.stringify(a[i] && [a[i].cur, a[i].cnt, a[i].wrong, a[i].fb, a[i].states]) !== JSON.stringify(b[i] && [b[i].cur, b[i].cnt, b[i].wrong, b[i].fb, b[i].states])) { console.log('  rozdíl v kroku', i, JSON.stringify(a[i]), JSON.stringify(b[i])); break; } }
chk('Těžší: stejná posloupnost otázek, počítadla, zpětné vazby a stavů mapy jako v1 (stejná náhoda)', strip(oldR) === strip(hardR), `${hardR.log.length} kroků`);
chk('Těžší: konec stejný jako v1', oldR.end === hardR.end);
chk('Těžší: po Další nic nezůstává vyznačené ani popsané', hardR.log.every(x => x.states.length === 0 && x.labels.length === 0));
// Lehčí: zvládnuté zůstávají (stav ok + popisek), chyby se vracejí
let keep = true, lbl = true; const okSoFar = new Set();
for (const x of easyR.log) {
  if (!x.wrong) okSoFar.add(x.cur);
  for (const k of okSoFar) if (!x.states.includes(k + '=ok')) keep = false;
  if (x.labels.length < okSoFar.size) lbl = false;
}
chk('Lehčí: každá správně zodpovězená položka zůstává zeleně do konce kola', keep, `zvládnuto ${okSoFar.size}`);
chk('Lehčí: zvládnuté mají popisek s názvem', lbl, 'poslední popisky: ' + easyR.log[easyR.log.length - 2].labels.join(', '));
const wrongKeys = easyR.log.filter(x => x.wrong).map(x => x.cur);
chk('Lehčí: špatně zodpovězené se vracejí', wrongKeys.every(k => easyR.log.filter(x => x.cur === k).length >= 2), wrongKeys.join(' '));
const hardWrong = hardR.log.filter(x => x.wrong).map(x => x.cur);
chk('Těžší: špatně zodpovězené se vracejí', hardWrong.every(k => hardR.log.filter(x => x.cur === k).length >= 2));
console.log('  Lehčí konec: ' + easyR.end.replace(/\n+/g, ' | '));

// ---------- 3: Kraje + Pohoří, Najdi: klik do pohoří uvnitř kraje ----------
{
  const pg = await page([1180, 820]);
  await open(pg, NEW, { mode: 'najdi', layers: { kraje: true, pohori: true }, count: '10', diff: 'hard' });
  await pg.click('#start'); await sleep(50);
  const ask = async (k) => pg.evaluate((k) => { const Q = SlepaMapa.Q; Q.queue[Q.pos] = k; Q.answered = false; document.querySelector('#modes button[aria-pressed="true"]'); }, k);
  // otázka na pohoří: klik do Šumavy, která leží v Jihočeském kraji
  await ask('pohori:sumava'); await pg.evaluate(() => { document.getElementById('task').innerHTML = ''; });
  let p = await spot(pg, 'pohori:sumava', 'kraje:jihocesky-kraj');
  await pg.mouse.click(...p); await sleep(50);
  let r = await pg.evaluate(() => ({ ok: SlepaMapa.Q.first.get('pohori:sumava'), s: document.querySelector('[data-k="pohori:sumava"]').dataset.s, bad: !!document.querySelector('#map .ft[data-s="bad"]') }));
  chk('Kraje + Pohoří: otázka na pohoří, klik do Šumavy uvnitř Jihočeského kraje = pohoří, správně', r.ok === true && r.s === 'ok' && !r.bad);
  await pg.screenshot({ path: SH + 'najdi-pohori-v-kraji.png' });
  await pg.click('#next'); await sleep(40);
  // opačně: otázka na kraj, klik do pohoří v kraji = kraj
  await ask('kraje:jihocesky-kraj');
  p = await spot(pg, 'pohori:sumava', 'kraje:jihocesky-kraj');
  await pg.mouse.click(...p); await sleep(50);
  r = await pg.evaluate(() => ({ ok: SlepaMapa.Q.first.get('kraje:jihocesky-kraj'), bad: !!document.querySelector('#map .ft[data-s="bad"]') }));
  chk('Kraje + Pohoří: otázka na kraj, klik do Šumavy = Jihočeský kraj, správně', r.ok === true && !r.bad);
  await pg.click('#next'); await sleep(40);
  // otázka na pohoří, klik do jiného pohoří = chyba s názvem toho pohoří
  await ask('pohori:krkonose');
  p = await spot(pg, 'pohori:brdy'); await pg.mouse.click(...p); await sleep(50);
  r = await pg.evaluate(() => document.getElementById('fb').textContent);
  chk('Kraje + Pohoří: klik do jiného pohoří = chyba, ukáže jméno', r === 'To je Brdy.', r);
  await pg.click('#next'); await sleep(40);
  // otázka na pohoří, klik do kraje mimo pohoří = jen nápověda
  await ask('pohori:krkonose');
  p = await spot(pg, 'kraje:kraj-vysocina'); const inside = await pg.evaluate((p) => SlepaMapa.pickAll(...p).some(k => k.startsWith('pohori:')), p);
  if (inside) { p = await pg.evaluate(() => { const svg = document.getElementById('map'); for (let x = 300; x < 1100; x += 7) for (let y = 100; y < 700; y += 7) { const l = SlepaMapa.pickAll(x, y); if (l.length === 1 && l[0].startsWith('kraje:')) return [x, y]; } }); }
  await pg.mouse.click(...p); await sleep(50);
  r = await pg.evaluate(() => ({ fb: document.getElementById('fb').textContent, ans: SlepaMapa.Q.answered }));
  chk('Kraje + Pohoří: otázka na pohoří, klik do kraje mimo pohoří = nápověda, bez chyby', !r.ans && r.fb === 'Ťukni přímo na pohoří.', r.fb);
  await pg.close();
}
// vrchol ukáže pohoří
{
  const pg = await page([1180, 820]);
  await open(pg, NEW, { mode: 'najdi', layers: { vrcholy: true, kraje: false }, count: '10' });
  await pg.click('#start'); await sleep(50);
  await pg.evaluate(() => { const Q = SlepaMapa.Q; Q.queue[Q.pos] = 'vrcholy:snezka'; });
  const p = await spot(pg, 'vrcholy:snezka'); await pg.mouse.click(...p); await sleep(50);
  const r = await pg.evaluate(() => ({ fb: document.getElementById('fb').textContent, hl: document.querySelector('[data-k="pohori:krkonose"]').dataset.s }));
  chk('Vrchol: správná odpověď ukáže i pohoří', r.fb === 'Správně, to je Sněžka (Krkonoše).' && r.hl === 'hl', r.fb);
  await pg.screenshot({ path: SH + 'vrchol-snezka.png' });
  await pg.close();
}
// ---------- 4: Vodní plochy na tabletu a telefonu: Máchovo jezero prstem ----------
for (const [vp, nm] of [[[820, 1180], 'tablet'], [[390, 844], 'telefon']]) {
  const pg = await page(vp, true);
  await open(pg, NEW, { mode: 'najdi', layers: { kraje: true, vody: true, reky: true }, count: '10' });
  await pg.tap('#start'); await sleep(60);
  const res = [];
  for (const [dx, dy] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9], [7, 7]]) {
    await pg.evaluate(() => { const Q = SlepaMapa.Q; Q.queue[Q.pos] = 'vody:machovo-jezero'; Q.answered = false; Q.first.delete('vody:machovo-jezero'); });
    const c = await pg.evaluate(() => { const it = SlepaMapa.BYKEY['vody:machovo-jezero'], svg = document.getElementById('map'); svg.scrollIntoView({ block: 'center' }); const p = svg.createSVGPoint(); p.x = it.x; p.y = it.y; const r = p.matrixTransform(svg.getScreenCTM()); return [r.x, r.y, svg.getBoundingClientRect().width]; });
    await pg.touchscreen.tap(c[0] + dx, c[1] + dy); await sleep(60);
    res.push(await pg.evaluate(() => SlepaMapa.Q.first.get('vody:machovo-jezero') === true));
    if (dx === 0 && dy === 0) await pg.screenshot({ path: SH + 'vody-machovo-' + nm + '.png' });
    await pg.evaluate(() => { document.querySelectorAll('#map [data-s]').forEach(e => e.removeAttribute('data-s')); });
  }
  const w = await pg.evaluate(() => document.getElementById('map').getBoundingClientRect().width);
  chk(`Vodní plochy ${nm} (mapa ${Math.round(w)} px): Máchovo jezero jde trefit prstem (střed a ±9 px)`, res.every(Boolean), res.join(','));
  await pg.close();
}
// ---------- 5: Pracovní list Pohoří + Řeky + Vodní plochy, 20 otázek ----------
async function sheet(hash, name, st) {
  const pg = await page([1280, 900]);
  await open(pg, NEW, st || { mode: 'najdi', layers: { kraje: true } }, hash);
  await sleep(100);
  const r = await pg.evaluate(() => { const sc = SlepaMapa.sheetScene(); const by = {}; for (const m of sc.marks) by[m.it.layer] = (by[m.it.layer] || 0) + 1; return { n: sc.n, by, ov: SlepaMapa.sheetOverlaps(sc), info: document.getElementById('sheetInfo').textContent, what: document.getElementById('sheetWhat').textContent, hash: location.hash, list: sc.list.map(l => l.n + '. ' + l.it.name), listBottom: Math.max(...sc.list.map(l => l.y)), leads: sc.marks.filter(m => m.lead).length }; });
  await pg.screenshot({ path: SH + name + '.png', fullPage: false });
  await pg.emulateMediaType('print');
  const pdf = await pg.pdf({ path: SH + name + '.pdf', preferCSSPageSize: true, printBackground: true });
  r.pages = +require('child_process').execSync(`pdfinfo ${SH + name}.pdf`).toString().match(/Pages:\s+(\d+)/)[1];
  await pg.emulateMediaType('screen');
  await pg.click('#showSol'); await sleep(50);
  await pg.emulateMediaType('print');
  await pg.pdf({ path: SH + name + '-reseni.pdf', preferCSSPageSize: true, printBackground: true });
  await pg.close();
  return r;
}
let s1 = await sheet('#list&v=pohori.reky.vody&n=20&l=4242', 'list-pohori-reky-vody-20');
console.log('  ' + JSON.stringify({ n: s1.n, by: s1.by, info: s1.info, what: s1.what, hash: s1.hash, leads: s1.leads, pages: s1.pages }));
chk('List P+Ř+V 20: 20 položek ze všech tří kategorií, rovnoměrně', s1.n === 20 && s1.by.pohori >= 6 && s1.by.reky >= 6 && s1.by.vody >= 6 && Object.keys(s1.by).length === 3, JSON.stringify(s1.by));
chk('List P+Ř+V 20: nic se nepřekrývá', s1.ov.length === 0, s1.ov.join(', '));
chk('List P+Ř+V 20: vejde se na jednu stranu A4', s1.pages === 1 && s1.listBottom < 197, 'stran ' + s1.pages);
const s1b = await sheet('#list&v=pohori.reky.vody&n=20&l=4242', 'list-opakovani');
chk('List: stejné číslo listu v adrese = stejný list', JSON.stringify(s1b.list) === JSON.stringify(s1.list));
fs.unlinkSync(SH + 'list-opakovani.png'); fs.unlinkSync(SH + 'list-opakovani.pdf'); fs.unlinkSync(SH + 'list-opakovani-reseni.pdf');
const s2 = await sheet('#list&v=kraje.reky&n=20&l=77', 'list-kraje-reky-20');
chk('List Kraje + Řeky 20: 10 + 10', s2.by.kraje === 10 && s2.by.reky === 10 && s2.ov.length === 0, JSON.stringify(s2.by) + ' ' + s2.ov.join(','));
const s3 = await sheet('#list&v=kraje.mesta.reky.pohori.vrcholy.vody&n=vse&l=5', 'list-vse-6-kategorii');
chk('List Vše + 6 kategorií: omezeno na 30 s upozorněním, bez překryvů, 1 strana', s3.n === 30 && /nejvýš 30/.test(s3.info) && s3.ov.length === 0 && s3.pages === 1, `${JSON.stringify(s3.by)} ${s3.info} ov=${s3.ov.join(',')} stran ${s3.pages}`);
// seedy: překryvy na víc listech
{
  const pg = await page([1280, 900]);
  await open(pg, NEW, { mode: 'najdi', layers: { kraje: true } }, '#list');
  const r = await pg.evaluate(() => {
    const out = []; const combos = [['pohori', 'reky', 'vody'], ['kraje', 'mesta'], ['kraje', 'mesta', 'reky', 'pohori', 'vrcholy', 'vody'], ['vrcholy', 'pohori'], ['kraje', 'pohori', 'vody'], ['mesta', 'vrcholy', 'vody'], ['kraje'], ['vody']];
    let total = 0;
    for (const c of combos) for (const n of ['10', '20', 'all']) for (let s = 1; s <= 25; s++) {
      for (const l of Object.keys(SlepaMapa.S.layers)) SlepaMapa.S.layers[l] = c.includes(l);
      SlepaMapa.S.count = n; SlepaMapa.S.seed = String(s * 137);
      const sc = SlepaMapa.sheetScene(); total++; const ov = SlepaMapa.sheetOverlaps(sc);
      if (ov.length) out.push(c.join('+') + ' ' + n + ' #' + s * 137 + ': ' + ov.join(','));
    }
    return { total, out };
  });
  chk(`Listy: ${r.total} kombinací kategorií, počtů a čísel listu bez překryvů`, r.out.length === 0, r.out.slice(0, 5).join(' | '));
  await pg.close();
}
// staré odkazy
{
  const pg = await page([1280, 900]);
  await open(pg, NEW, { mode: 'najdi', layers: { kraje: true, mesta: false, reky: false, pohori: false }, count: '10', sheet: 'mix', seed: '1234' }, '#list');
  const r = await pg.evaluate(() => ({ vis: !document.getElementById('sheetView').hidden, n: SlepaMapa.sheetScene().n, hash: location.hash }));
  chk('Starý odkaz #list a staré uložené nastavení fungují', r.vis && r.n === 10, JSON.stringify(r));
  await pg.goto(NEW + '/slepa-mapa/', { waitUntil: 'networkidle0' });
  chk('Starý odkaz /slepa-mapa/ otevře mapu', await pg.evaluate(() => !document.getElementById('game').hidden && !!document.getElementById('start')));
  await pg.close();
}
// ---------- 6: telefon - bloky kategorií ----------
for (const [w, h] of [[390, 844], [320, 640], [820, 1180], [1180, 820]]) {
  const pg = await page([w, h], w < 900);
  await open(pg, NEW, { mode: 'najdi', layers: { kraje: true, reky: true, vody: true }, count: '20', diff: 'easy' });
  const r = await pg.evaluate(() => {
    const pills = [...document.querySelectorAll('.sm-pill')].map(b => { const r = b.getBoundingClientRect(), t = b.querySelector('.c-track').getBoundingClientRect(), l = b.querySelector('.sm-pill__t').getBoundingClientRect(); return { r, t, l, on: b.getAttribute('aria-checked') === 'true', bg: getComputedStyle(b).backgroundColor }; });
    const within = (a, b) => a.left >= b.left - .5 && a.right <= b.right + .5 && a.top >= b.top - .5 && a.bottom <= b.bottom + .5;
    let ok = pills.every(p => within(p.t, p.r) && within(p.l, p.r));
    let gap = Infinity; for (let i = 0; i < pills.length; i++) for (let j = i + 1; j < pills.length; j++) { const a = pills[i].r, b = pills[j].r; const dx = Math.max(b.left - a.right, a.left - b.right), dy = Math.max(b.top - a.bottom, a.top - b.bottom); gap = Math.min(gap, Math.max(dx, dy)); }
    const cols = new Set(pills.map(p => Math.round(p.r.left))).size;
    return { ok, gap, cols, n: pills.length, onBg: pills.find(p => p.on).bg, offBg: pills.find(p => !p.on).bg, overflow: document.documentElement.scrollWidth > innerWidth };
  });
  chk(`${w} px: 6 bloků kategorií, popisek i přepínač uvnitř bloku, mezera ${r.gap} px, ${r.cols} sloupce, zapnuté jinak podbarvené, bez vodorovného posuvu`, r.ok && r.n === 6 && r.gap >= 6 && r.onBg !== r.offBg && !r.overflow);
  // klik na popisek (ne na přepínač) přepne
  const before = await pg.evaluate(() => SlepaMapa.S.layers.pohori);
  await pg.evaluate(() => { const b = document.getElementById('ly-pohori'); const t = b.querySelector('.sm-pill__t').getBoundingClientRect(); window.__pt = [t.left + 4, t.top + t.height / 2]; b.scrollIntoView({ block: 'center' }); const t2 = b.querySelector('.sm-pill__t').getBoundingClientRect(); window.__pt = [t2.left + 4, t2.top + t2.height / 2]; });
  const pt = await pg.evaluate(() => window.__pt);
  if (w < 900) await pg.touchscreen.tap(...pt); else await pg.mouse.click(...pt);
  await sleep(50);
  const after = await pg.evaluate(() => SlepaMapa.S.layers.pohori);
  chk(`${w} px: klik na popisek bloku Pohoří přepne kategorii`, before !== after);
  await pg.screenshot({ path: SH + `uvod-${w}.png`, fullPage: true });
  await pg.close();
}
// Prohlížení se všemi kategoriemi
{
  const pg = await page([1180, 820]);
  await open(pg, NEW, { mode: 'prohl', layers: { kraje: true, mesta: true, reky: true, pohori: true, vrcholy: true, vody: true } });
  await pg.screenshot({ path: SH + 'prohlizeni-vse.png' });
  await pg.close();
  const p2 = await page([390, 844], true);
  await open(p2, NEW, { mode: 'najdi', layers: { kraje: true, pohori: true, vody: true }, count: '10', diff: 'easy' });
  await p2.tap('#start'); await sleep(60);
  await p2.screenshot({ path: SH + 'telefon-kviz.png', fullPage: true });
  await p2.close();
}
chk('bez chyb v konzoli ' + JSON.stringify(errs), errs.length === 0);
console.log(bad ? `CHYB: ${bad}` : 'vše OK'); await br.close(); process.exit(bad ? 1 : 0);
})();
