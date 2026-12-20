/* AeroMetric · aplicación del entrenador
   Datos guardados en el teléfono (localStorage), sin internet.
   Sensores por Bluetooth (Web Bluetooth): Chrome en Android, Bluefy en iPhone. */
'use strict';

// ======================= Constantes =======================
const VERSION = '2.0';
const KEY = 'aerometric_v1';
const SVC = 'a7e10001-5e1a-4b8a-9c3d-6d2f1a0a0001';
const JUMP = 'a7e10002-5e1a-4b8a-9c3d-6d2f1a0a0001';
const STATUS = 'a7e10003-5e1a-4b8a-9c3d-6d2f1a0a0001';
const CTRL = 'a7e10004-5e1a-4b8a-9c3d-6d2f1a0a0001';
const POS = ['Armador', 'Punta', 'Opuesto', 'Central', 'Líbero'];
const POS_PL = { Armador: 'Armadores', Punta: 'Puntas', Opuesto: 'Opuestos', Central: 'Centrales', 'Líbero': 'Líberos' };
const INST = ['Universidad', 'Colegio', 'Club'];
// Datos que el entrenador puede mostrar u ocultar (Ajustes → Datos que se ven)
const DATA = [
  ['ia', 'Índice AeroMetric', 'Nota de 0 a 12 que combina la cantidad de saltos con su altura. 10 = el mismo trabajo de salto que en una sesión habitual.', 'En vivo, tarjetas, ficha, gráfico «Índice y cómo se siente», resumen e historial'],
  ['feel', 'Cómo se siente', 'Lo que el jugador responde de 1 (muy cansado) a 10 (muy bien) al ponerse el peto, para compararlo con el Índice.', 'En vivo, ficha, pantalla «¿Cómo se sienten hoy?» y gráfico «Índice y cómo se siente»'],
  ['carga', 'Carga', 'Saltos de hoy frente a su carga habitual (promedio de sus últimas 4 sesiones del mismo tipo).', 'En vivo (con barra), tarjetas, ficha, gráficos «Saltos acumulados» y «Carga por sesión», resumen e historial'],
  ['n', 'Saltos', 'Cantidad de saltos detectados en la sesión.', 'En vivo, tarjetas, ficha y resumen'],
  ['vs', '% vs habitual', 'Saltos de hoy frente a los que suele llevar a este mismo minuto.', 'En vivo, tarjetas y ficha'],
  ['pmax', '% salto máx.', 'Su salto más alto de hoy frente a su mejor salto registrado.', 'En vivo, tarjetas y ficha'],
  ['l10', 'Altura últ. 10 saltos', 'Altura promedio de sus últimos 10 saltos y su diferencia con la altura habitual.', 'En vivo, tarjetas, ficha y gráficos «Altura de los saltos en la sesión» y «Altura de todos sus saltos de hoy»'],
  ['avg', 'Altura promedio', 'Altura promedio de todos sus saltos de la sesión.', 'En vivo, ficha, gráfico «Altura promedio por sesión», resumen e historial'],
  ['bat', 'Batería', 'Batería del sensor de cada jugador.', 'En vivo y ficha (en pequeño, junto al nombre)']
];
const COLS = DATA.map(d => [d[0], d[1]]);
const on = k => S().cols[k] !== false;
const GREEN_MAX = 90;
const DAY = 86400000;

// ======================= Datos =======================
let db = load();
function blank() {
  const t = newTeam('Mi equipo');
  return {
    v: 1,
    settings: { threshold: 110, theme: 'claro', coach: 'Profe', vibrate: true, demo: false, demoSpeed: 10, view: 'Lista', show: 'Todos', sort: 'Carga', guide: true, cols: { ia: true, feel: true, carga: true, pmax: true, vs: true, n: true, l10: true, avg: true, bat: true }, defView: 'Lista', defSort: 'Índice', alertCarga: true, alertAltura: true, autosave: true },
    teams: [t], team: t.id, sensors: [], sessions: [], live: null
  };
}
function newTeam(name) { return { id: uid(), name, inst: 'Universidad', cat: '', sport: 'Vóleibol', photo: null, players: [] }; }
function load() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!d || d.v !== 1) d = blank();
  // migración de datos guardados antes
  const b = blank().settings; d.settings = Object.assign({}, b, d.settings || {}); d.settings.cols = Object.assign({}, b.cols, d.settings.cols || {});
  for (const t of d.teams) { t.inst = t.inst || 'Universidad'; t.sport = t.sport || 'Vóleibol'; if (t.cat == null) t.cat = ''; }
  if (!d.teams.find(t => t.id === d.team)) d.team = d.teams[0].id;
  d.settings.view = d.settings.defView || 'Lista'; d.settings.sort = d.settings.defSort || 'Índice'; // al abrir la app, vista predeterminada
  return d;
}
let saveT = null;
function save(now) {
  clearTimeout(saveT);
  const f = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { toast('No se pudo guardar: memoria llena. Exporta y borra sesiones antiguas.'); } };
  if (now) f(); else saveT = setTimeout(f, 800);
}
function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }
const team = () => db.teams.find(t => t.id === db.team) || db.teams[0];
const liveTeam = () => (db.live && db.teams.find(t => t.id === db.live.teamId)) || team();
const S = () => db.settings;
function pname(p) { return '#' + p.num + ' ' + (p.last || p.first || ''); }
function fullName(p) { return ((p.first || '') + ' ' + (p.last || '')).trim(); }
function shortName(p) { return (p.first ? p.first[0] + '. ' : '') + (p.last || ''); }
function initials(s) { const a = String(s || '').trim().split(/\s+/); return ((a[0] || '?')[0] + (a[1] ? a[1][0] : '')).toUpperCase(); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
const fmt = (x, d = 0) => (x == null || isNaN(x)) ? '—' : Number(x).toLocaleString('es-CL', { minimumFractionDigits: d, maximumFractionDigits: d });
const sgn = (x, u = '') => (x == null || isNaN(x)) ? '—' : (x > 0.5 ? '+' : x < -0.5 ? '−' : '') + fmt(Math.abs(x)) + u;
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
function dstr(ms) { const d = new Date(ms), z = n => (n < 10 ? '0' : '') + n; return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(-2); }
function dlong(ms) { return dstr(ms); }
function hhmm(ms) { return new Date(ms).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }); }
function mmss(sec) { sec = Math.max(0, Math.floor(sec)); const m = Math.floor(sec / 60), s = sec % 60; return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }
function dur(sec) { const m = Math.round(sec / 60); return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min'; }
function ago(ms) {
  const d0 = new Date(); d0.setHours(0, 0, 0, 0); const d = new Date(ms); d.setHours(0, 0, 0, 0);
  const n = Math.round((d0 - d) / DAY);
  return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : n < 7 ? ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][d.getDay()] : 'hace ' + n + ' días';
}
const f1 = x => (x == null || isNaN(x)) ? '—' : Number(x).toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const typeTx = t => t === 'partido' ? 'Partido' : 'Entrenamiento';

// ======================= Cálculos (Tabla Nº14) =======================
function refFor(pid, type, at) {
  const list = db.sessions
    .filter(s => s.type === type && s.start < at && at - s.start <= 28 * DAY && s.players[pid] && s.players[pid].complete)
    .sort((a, b) => b.start - a.start).slice(0, 4);
  if (list.length < 3) return { ok: false, n: list.length, list };
  const finals = list.map(s => s.players[pid].jumps.length);
  const hs = list.map(s => mean(s.players[pid].jumps.map(j => j[1]))).filter(x => x != null);
  return { ok: true, n: list.length, list, ch: mean(finals), hab: hs.length ? mean(hs) : null, finals };
}
function curveAt(ref, pid, sec) { return mean(ref.list.map(s => s.players[pid].jumps.filter(j => j[0] <= sec).length)); }
function bestOf(pid, before) {
  let b = 0;
  for (const s of db.sessions) { if (before && s.start >= before) continue; const r = s.players[pid]; if (r) for (const j of r.jumps) b = Math.max(b, j[1]); }
  return b || null;
}
function stateOf(icr) {
  if (icr == null) return { k: 'grey', t: 'Sin referencia', s: 'sin ref.' };
  if (icr <= GREEN_MAX) return { k: 'green', t: 'Menos que lo habitual', s: '▼ menos' };
  if (icr <= S().threshold) return { k: 'yellow', t: 'Lo habitual', s: '= habitual' };
  return { k: 'red', t: 'Más que lo habitual', s: '▲ más' };
}
function metrics(p, ses, sec) {
  const r = ses.players[p.id] || { jumps: [] };
  const jumps = r.jumps.filter(j => j[0] <= sec);
  const n = jumps.length;
  const ref = refFor(p.id, ses.type, ses.start);
  const off = ses === db.live && isOff(p, r);
  const icr = ref.ok && ref.ch > 0 ? n / ref.ch * 100 : null;
  const curve = ref.ok ? curveAt(ref, p.id, sec) : null;
  const vs = (curve != null && curve >= 3) ? (n - curve) / curve * 100 : null;
  const last10 = jumps.slice(-10).map(j => j[1]);
  const l10 = mean(last10);
  const dl10 = (l10 != null && ref.ok && ref.hab != null) ? l10 - ref.hab : null;
  const maxT = n ? Math.max(...jumps.map(j => j[1])) : null;
  let best = bestOf(p.id, ses.start); if (maxT != null) best = Math.max(best || 0, maxT);
  const pmax = (maxT != null && best) ? maxT / best * 100 : null;
  const drop = (last10.length >= 10 && l10 != null && ref.ok && ref.hab) ? l10 <= ref.hab * 0.9 : false;
  const st = off ? { k: 'grey', t: 'Sin señal', s: 'sin señal' } : stateOf(icr);
  // Índice AeroMetric: suma de las alturas de hoy ÷ suma habitual (carga habitual × altura habitual) × 100
  const sumH = jumps.reduce((a, j) => a + j[1], 0);
  const ia = (ref.ok && ref.hab && ref.ch) ? sumH / (ref.ch * ref.hab) * 100 : null;
  const qual = (n && ref.ok && ref.hab) ? mean(jumps.map(j => j[1])) / ref.hab * 100 : null;
  const iaSt = off ? st : stateOf(ia);
  const ia10 = ia == null ? null : Math.min(12, ia / 10);      // escala 0 a 12 (10 = habitual)
  const feel = r.feel != null ? r.feel : null;
  return { p, n, ref, icr, drop, off, ia, ia10, feel, qual, iaSt, sumH, curve, vs, l10, dl10, maxT, best, pmax, st, jumps, avgH: mean(jumps.map(j => j[1])), bat: batOf(p), sensor: sensorOf(p) };
}
function sensorOf(p) { return db.sensors.find(s => s.playerId === p.id) || null; }
function senName(s) { return (s && (s.alias || s.name.replace('AeroMetric-', 'Sensor '))) || ''; }
function sensorLabel(p) { const s = sensorOf(p); return s ? senName(s) : (p.demoSensor || null); }
function batOf(p) { const s = sensorOf(p); if (s && s.battery != null) return s.battery; return S().demo && p.demoBat != null ? p.demoBat : null; }
function isOff(p, r) {
  if (r && r.offSince != null) return true;           // escenario: sin señal
  if (S().demo) return false;
  const s = sensorOf(p); return !(s && BT[s.name] && BT[s.name].connected);
}

// ======================= Sesión en curso =======================
function liveSec() {
  const L = db.live; if (!L) return 0;
  const now = L.pausedAt || Date.now();
  return (now - L.start - (L.pausedMs || 0)) / 1000 * (L.demo ? (L.speed || 1) : 1) + (L.baseSec || 0);
}
function startSession(type) {
  const t = team();
  const L = { id: uid(), teamId: t.id, type, start: Date.now(), players: {}, pausedMs: 0, pausedAt: null, demo: !!S().demo, speed: S().demo ? S().demoSpeed : 1, baseSec: 0, alerted: [], altAlerted: [] };
  for (const p of t.players) L.players[p.id] = { jumps: [], recSec: 0, seen: {}, feel: (db.preFeel || {})[p.id] != null ? db.preFeel[p.id] : null };
  db.preFeel = {};
  db.live = L; save(true);
  for (const name in BT) { BT[name].offset = 0; if (BT[name].connected) sendCtrl(name, 1, 0); }
  go('vivo');
}
function finishLive() { // pasa a Resumen: congela el tiempo
  const L = db.live; if (!L) return;
  if (!L.pausedAt) L.pausedAt = Date.now();
  L.ending = true; save(true); go('resumen');
}
function resumeLive() { const L = db.live; if (!L) return; L.ending = false; if (L.pausedAt && !L.userPaused) { L.pausedMs += Date.now() - L.pausedAt; L.pausedAt = null; } save(true); go('vivo'); }
function saveSession(name, notes) {
  const L = db.live; if (!L) return;
  const d = liveSec();
  const ses = { id: L.id, teamId: L.teamId, type: L.type, start: L.start - (L.baseSec || 0) * 1000, durSec: Math.round(d), demo: L.demo, name: name || '', notes: notes || '', players: {} };
  for (const pid in L.players) {
    const r = L.players[pid];
    ses.players[pid] = { jumps: r.jumps, feel: r.feel != null ? r.feel : null, complete: d > 0 && r.recSec / d >= 0.8 && r.offSince == null, recSec: Math.round(r.recSec) };
  }
  db.sessions.push(ses); db.live = null; save(true);
  for (const nm in BT) if (BT[nm].connected) sendCtrl(nm, 2);
  return ses;
}
function discardSession() { db.live = null; save(true); for (const nm in BT) if (BT[nm].connected) sendCtrl(nm, 2); toast('Sesión descartada.'); go('sesion'); }
function togglePause() {
  const L = db.live; if (!L) return;
  if (L.pausedAt) { L.pausedMs += Date.now() - L.pausedAt; L.pausedAt = null; L.userPaused = false; }
  else { L.pausedAt = Date.now(); L.userPaused = true; }
  save(); render();
}
function addJump(pid, sec, hCm, flightMs, key, hvCm) {
  const L = db.live; if (!L || L.pausedAt) return;
  const r = L.players[pid]; if (!r) return;
  if (key != null) { if (r.seen[key]) return; r.seen[key] = 1; }
  r.jumps.push([Math.round(sec * 10) / 10, Math.round(hCm * 10) / 10, flightMs || null, hvCm ? Math.round(hvCm * 10) / 10 : null]);
  r.jumps.sort((a, b) => a[0] - b[0]);
  checkAlert(pid); save(); scheduleRender();
}
function checkAlert(pid) {
  const L = db.live; const p = liveTeam().players.find(x => x.id === pid); if (!p) return;
  const m = metrics(p, L, liveSec());
  L.altAlerted = L.altAlerted || [];
  if (S().alertAltura !== false && m.drop && !L.altAlerted.includes(pid)) {
    L.altAlerted.push(pid);
    toast(pname(p) + ': sus últimos 10 saltos promedian ' + fmt(m.l10) + ' cm, ' + fmt((1 - m.l10 / m.ref.hab) * 100) + ' % bajo su altura habitual (' + fmt(m.ref.hab) + ' cm).', 'red', 6000);
    if (S().vibrate && navigator.vibrate) navigator.vibrate([120, 80, 120]);
  }
  if (L.alerted.includes(pid)) return;
  if (S().alertCarga !== false && m.icr != null && m.icr > S().threshold) {
    L.alerted.push(pid);
    toast(pname(p) + ' lleva ' + m.n + ' saltos, ' + fmt(m.icr - 100) + ' % más que el promedio de sus últimas sesiones (' + fmt(m.ref.ch) + ').', 'red', 6000);
    if (S().vibrate && navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }
}
setInterval(() => {
  const L = db.live; if (!L || L.pausedAt) return;
  const k = L.demo ? (L.speed || 1) : 1;
  for (const p of liveTeam().players) {
    const r = L.players[p.id]; if (!r) continue;
    if (L.demo ? r.offSince == null : !isOff(p, r)) r.recSec += k;
  }
  if (L.demo) demoTick(k);
  save();
  if (['vivo', 'inicio', 'sesion', 'ficha'].includes(route.name)) scheduleRender();
}, 1000);

// ======================= Modo demostración =======================
function demoTick(k) {
  const L = db.live; const sec = liveSec();
  for (const p of liveTeam().players) {
    const r = L.players[p.id]; if (!r || r.offSince != null) continue;
    const ref = refFor(p.id, L.type, L.start);
    const ch = ref.ok ? ref.ch : ({ Central: 100, Punta: 74, Armador: 64, Opuesto: 59, 'Líbero': 7 }[p.pos] || 60);
    const boost = { 11: 1.25, 9: 1.12, 10: 1.08 }[p.num] || (0.85 + ((p.num * 37) % 25) / 100);
    const rate = ch * boost / (90 * 60);
    const hab = (ref.ok && ref.hab) ? ref.hab : 45;
    for (let i = 0; i < k; i++) if (Math.random() < rate) {
      const fatigue = Math.min(6, (r.jumps.length / Math.max(ch, 1)) * 4);
      addJump(p.id, sec - k + i + Math.random(), Math.max(10, hab + 2 - fatigue + (Math.random() - 0.5) * 6), null);
    }
  }
}

// ======================= Escenarios de prueba (como en Figma) =======================
// [nombre, apellido, nº, posición, saltos hoy (min 47), carga %, altura cm, últ.10 vs habitual, batería, sensor, estatura, alcance]
// Datos simulados realistas: los centrales son los que más saltan, después puntas, armadores y opuestos; el líbero casi no salta.
// [nombre, apellido, nº, posición, carga habitual (saltos por entrenamiento), carga hoy %, altura cm, últ.10 vs habitual, batería, sensor, estatura, alcance, cómo se siente]
const EX = [
  ['Joaquín', 'Pérez', 9, 'Central', 100, 111, 53, -4, 92, '08', 198, 342, 6], ['Vicente', 'Araya', 4, 'Central', 104, 104, 55, -2, 87, '11', 196, 340, 7],
  ['Cristóbal', 'Torres', 14, 'Central', 98, 98, 52, -2, 91, '03', 195, 337, 8], ['Sebastián', 'Vera', 13, 'Central', 96, 86, 54, 0, 76, '13', 197, 339, 8],
  ['Nicolás', 'Fuentes', 7, 'Punta', 78, 96, 51, -1, 57, '09', 188, 330, 7], ['Lucas', 'Contreras', 12, 'Punta', 74, 92, 50, -1, 59, '01', 187, 328, 9],
  ['Martín', 'Herrera', 8, 'Punta', 72, 84, 49, 0, 89, '04', 186, 326, 8], ['Gaspar', 'Silva', 6, 'Punta', 70, 74, 50, -1, 18, '06', 185, 325, 9],
  ['Diego', 'Muñoz', 1, 'Armador', 66, 88, 46, -1, 59, '07', 184, 315, 8], ['Felipe', 'Soto', 5, 'Armador', 62, 79, 44, -2, 70, '12', 181, 310, 7],
  ['Matías', 'Rivas', 11, 'Opuesto', 60, 122, 48, -5, 92, '05', 193, 338, 5], ['Ignacio', 'Lagos', 10, 'Opuesto', 58, 108, 47, -4, 61, '02', 190, 333, 6],
  ['Agustín', 'Rojas', 3, 'Líbero', 8, 68, 38, 0, 22, '10', 176, 295, 9], ['Maximiliano', 'Díaz', 2, 'Líbero', 6, 61, 36, 0, 80, '14', 174, 292, 8]
];
function rng(seed) { let x = seed % 2147483647; if (x <= 0) x += 2147483646; return () => (x = x * 16807 % 2147483647) / 2147483647; }
const SHAPE = m => 1 - Math.exp(-m / 30);              // ritmo de saltos: sube rápido al inicio
function jumpTimes(n, minutes, upto, r) {            // n saltos hasta el minuto 'upto' de una sesión de 'minutes'
  const top = SHAPE(upto), out = [];
  for (let i = 0; i < n; i++) { const u = (i + r()) / n * top; out.push(Math.round(-30 * Math.log(1 - u) * 60)); }
  return out.sort((a, b) => a - b);
}
function loadScenario(n) {
  const r = rng(1234 + n);
  // equipos de la pantalla de inicio
  const mk = (name, inst, cat) => Object.assign(newTeam(name), { inst, cat });
  const t = mk('Vóleibol Varones', 'Universidad', 'Selección');
  const others = [mk('Vóleibol Damas', 'Universidad', 'Selección'), mk('Selección Sub-16', 'Colegio', 'Damas'), mk('Adultos mixto', 'Club', 'Recreativo')];
  for (const e of EX) t.players.push({ id: uid(), first: e[0], last: e[1], num: e[2], pos: e[3], est: e[10], alc: e[11], demoBat: e[8], demoSensor: 'Sensor ' + e[9], _e: e });
  if (n === 2) t.players.push({ id: uid(), first: 'Bruno', last: 'Cáceres', num: 15, pos: 'Punta', est: 183, alc: 318, demoBat: 95, demoSensor: 'Sensor 15', _new: true });
  const now = Date.now(), base = new Date(); base.setHours(18, 30, 0, 0);
  const hist = [[26, 'entrenamiento', 1.02], [24, 'entrenamiento', 0.98], [21, 'entrenamiento', 1.01], [19, 'partido', 1.2], [17, 'entrenamiento', 0.99], [14, 'entrenamiento', 1.03], [12, 'entrenamiento', 0.97], [10, 'entrenamiento', 1.02], [7, 'partido', 1.15], [5, 'entrenamiento', 0.98], [3, 'entrenamiento', 1.00]];
  const sessions = [];
  hist.forEach(([d, type, f], k) => {
    const ses = { id: uid(), teamId: t.id, type, start: base.getTime() - d * DAY, durSec: type === 'partido' ? 125 * 60 : 92 * 60, demo: true, name: '', notes: '', players: {} };
    for (const p of t.players) {
      if (p._new) continue;
      const e = p._e; const ch = e[4];
      const cnt = Math.round(ch * f);
      let h = e[6];
      if (n === 3 && e[2] === 7) h = [52, 51, 51, 50, 51, 51, 48, 46, 47, 45, 45][k];
      const times = jumpTimes(cnt, 90, 90, r);
      ses.players[p.id] = { jumps: times.map(tt => [tt, Math.round((h + (r() - 0.5) * 6 + (r() < 0.04 ? 3 + r() * 5 : 0)) * 10) / 10, null]), feel: Math.max(1, Math.min(10, e[12] + Math.round((r() - 0.5) * 3))), complete: true, recSec: ses.durSec };
    }
    sessions.push(ses);
  });
  // sesión de hoy, en pausa en el minuto 47:12
  const L = { id: uid(), teamId: t.id, type: 'entrenamiento', start: now - 2832 * 1000, players: {}, pausedMs: 0, pausedAt: now, userPaused: true, demo: true, speed: 1, baseSec: 0, alerted: [], altAlerted: [], scenario: n };
  for (const p of t.players) {
    const e = p._e;
    const cnt = p._new ? 40 : Math.round(e[4] * e[5] / 100);
    let h = p._new ? 47 : e[6], d10 = p._new ? 0 : e[7];
    if (n === 3 && e && e[2] === 7) { h = 47; d10 = -4; }
    const times = jumpTimes(cnt, 90, 47, r);
    const js = times.map((tt, i) => { const last = i >= cnt - 10; return [tt, Math.round((h + (last ? d10 : 0) + (r() - 0.5) * 4) * 10) / 10, null]; });
    L.players[p.id] = { jumps: js, recSec: 2832, seen: {}, feel: p._new ? null : e[12] };
    if (n === 2 && e && e[2] === 8) { L.players[p.id].offSince = 3; L.players[p.id].jumps = js.filter(j => j[0] <= 44 * 60); }
    L.alerted.push(p.id);
    delete p._e; delete p._new;
  }
  // reemplaza los datos del ejemplo anterior
  const old = db.teams.filter(x => x.example || (!x.players.length && !db.sessions.some(q => q.teamId === x.id) && !(db.live && db.live.teamId === x.id))).map(x => x.id);
  db.teams = db.teams.filter(x => !old.includes(x.id)); db.sessions = db.sessions.filter(s => !old.includes(s.teamId));
  for (const x of [t].concat(others)) { x.example = true; db.teams.push(x); }
  db.sessions.push(...sessions);
  db.team = t.id; db.live = L; S().demo = true; S().view = S().defView || 'Lista'; S().sort = S().defSort || 'Índice'; save(true);
  toast('Escenario ' + n + ' cargado: la sesión está en pausa en el minuto 47.');
  go('vivo');
}

// ======================= Sonidos del sensor =======================
// Tonos generados por el teléfono (sin archivos de audio) + vibración. Se activan en Ajustes → Sensores.
let AC = null;
function audioCtx() { try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) { AC = null; } return AC; }
document.addEventListener('pointerdown', () => audioCtx(), { passive: true });
const SOUNDS = {
  conectado:    { n: [[660, .12], [990, .18]], v: [60, 40, 60] },
  reconectado:  { n: [[660, .1], [880, .1], [990, .16]], v: [60, 40, 60] },
  desconectado: { n: [[880, .14], [440, .26]], v: [300] },
  bateriaBaja:  { n: [[440, .16], [0, .08], [440, .16], [0, .08], [440, .16]], v: [200, 100, 200, 100, 200] },
  bateriaLlena: { n: [[523, .12], [659, .12], [784, .24]], v: [80, 60, 80] },
  salto:        { n: [[1250, .05]], v: [25] },
  error:        { n: [[220, .35]], v: [400] },
};
let lastJumpBeep = 0;
function beep(kind) {
  const s = SOUNDS[kind]; if (!s) return;
  if (kind === 'salto') { if (S().sndJump === false) return; const now = Date.now(); if (now - lastJumpBeep < 300) return; lastJumpBeep = now; }
  else if (S().sndSensor === false) return;
  const ac = audioCtx();
  if (ac) { let t = ac.currentTime + 0.02;
    for (const [f, d] of s.n) { if (f) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d + 0.03); } t += d + 0.03; } }
  if (S().vibrate !== false && navigator.vibrate) { try { navigator.vibrate(s.v); } catch (e) {} }
}

// ======================= Bluetooth =======================
const BT = {};
const hasBT = () => !!(navigator.bluetooth && navigator.bluetooth.requestDevice);
async function scanSensor() {
  if (!hasBT()) return btHelp();
  try {
    const dev = await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'AeroMetric' }], optionalServices: [SVC] });
    const name = dev.name || ('Sensor ' + dev.id.slice(0, 4));
    let s = db.sensors.find(x => x.name === name);
    if (!s) { s = { name, playerId: null, battery: null }; db.sensors.push(s); save(); }
    await connectDev(dev);
    go('sensor', { name, nuevo: !s.playerId });
  } catch (e) { if (e && e.name !== 'NotFoundError') { beep('error'); toast('No se pudo conectar: ' + e.message); } }
}
async function connectDev(dev) {
  const name = dev.name;
  const b = BT[name] = BT[name] || { offset: 0 };
  b.device = dev;
  if (!b.listen) { dev.addEventListener('gattserverdisconnected', () => onDisc(name)); b.listen = true; }
  // Al aire libre la conexión puede quedarse "colgada": si no conecta en 12 s se corta y se reintenta.
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('tiempo agotado')), ms))]);
  let server;
  try { server = await withTimeout(dev.gatt.connect(), 12000); }
  catch (e) { try { dev.gatt.disconnect(); } catch (_) {} throw e; }
  const svc = await server.getPrimaryService(SVC);
  b.jumpC = await svc.getCharacteristic(JUMP);
  b.statC = await svc.getCharacteristic(STATUS);
  b.ctrlC = await svc.getCharacteristic(CTRL);
  // Tras una reconexión el navegador entrega características NUEVAS: hay que volver a escucharlas
  // (antes solo se escuchaban las de la primera conexión y por eso dejaban de llegar los saltos).
  if (b.hookedJ !== b.jumpC) { b.jumpC.addEventListener('characteristicvaluechanged', e => onJump(name, e.target.value)); b.hookedJ = b.jumpC; }
  if (b.hookedS !== b.statC) { b.statC.addEventListener('characteristicvaluechanged', e => onStatus(name, e.target.value)); b.hookedS = b.statC; }
  b.lastRx = Date.now();
  try { onStatus(name, await b.statC.readValue()); } catch (e) {}
  await b.statC.startNotifications();
  b.connected = true;
  beep(b.wasConnected ? 'reconectado' : 'conectado'); b.wasConnected = true;
  const L = db.live;
  if (L && !L.ending && (!b.sessionId || b.sessionId !== L.id)) { await sendCtrl(name, 1, liveSec()); }
  await b.jumpC.startNotifications();
  render();
}
function onDisc(name) {
  const b = BT[name]; if (!b) return;
  b.connected = false; beep('desconectado'); render();
  if (b.manual) return;
  toast(name.replace('AeroMetric-', 'Sensor ') + ' se desconectó. Reintentando…');
  clearTimeout(b.retry);
  const again = async () => { if (b.connected || b.manual) return; try { await connectDev(b.device); toast(name.replace('AeroMetric-', 'Sensor ') + ' reconectado.'); } catch (e) { b.retry = setTimeout(again, 4000); } };
  b.retry = setTimeout(again, 1500);
}
async function sendCtrl(name, cmd, offset) {
  const b = BT[name]; if (!b || !b.ctrlC) return;
  if (cmd === 1) { b.offset = offset || 0; b.sessionId = db.live ? db.live.id : null; b.epoch = Date.now(); /* único aunque se recargue la app */ b.rx = new Set(); b.seen = new Set(); }
  try { await b.ctrlC.writeValue(new Uint8Array([cmd])); } catch (e) {}
}
function onStatus(name, dv) {
  if (BT[name]) BT[name].lastRx = Date.now();
  const s = db.sensors.find(x => x.name === name); if (!s) return; const v = dv.getUint8(0);
  const prev = s.battery; s.battery = v === 255 ? null : v;
  const nm = name.replace('AeroMetric-', 'Sensor ');
  if (s.battery != null && s.battery <= 15 && (prev == null || prev > 15)) { beep('bateriaBaja'); toast(nm + ': batería baja (' + s.battery + ' %). Cárgalo pronto.'); }
  if (s.battery != null && prev != null && prev < 100 && s.battery >= 100) { beep('bateriaLlena'); toast(nm + ': carga completa.'); }
  syncSensor(name, dv);
  save(); scheduleRender();
}
// Revisa que no falten saltos: el sensor informa cada 5 s si tiene la sesión activa y cuántos saltos guarda.
function syncSensor(name, dv) {
  const b = BT[name], L = db.live; if (!b || !b.connected || dv.byteLength < 4) return;
  const active = dv.getUint8(1), n = dv.getUint16(2, true), now = Date.now();
  if (b.syncAt && now - b.syncAt < 8000) return;
  // Sin entrenamiento en la app pero el sensor sigue con una sesión abierta (de antes): se cierra,
  // para que deje de guardar saltos y no los reenvíe al reconectarse.
  if (!L || L.demo) { if (active === 1) { b.syncAt = now; sendCtrl(name, 2); } return; }
  if (L.ending) return;
  if (b.sessionId === L.id && active === 0) { b.syncAt = now; sendCtrl(name, 1, liveSec()); return; }   // el sensor se reinició: retomar la sesión
  if (b.sessionId === L.id && n > (b.rx ? b.rx.size : 0)) { b.syncAt = now; sendCtrl(name, 3); }          // faltan saltos: pedir que los reenvíe
}
// Altura mínima para que un salto cuente (el sensor manda todos desde ~2 cm; la app filtra)
function minH() { const v = parseFloat(S().minH); return isNaN(v) ? 7.5 : v; }
// Cálculo de la altura: 'vuelo' = solo tiempo de vuelo (h = g·t²/8) · 'prom' = promedio con la altura por
// velocidad de despegue cuando el sensor la entrega · 'verif' = además descarta el salto si las dos difieren
// más que la tolerancia (S().hTol, 30 % por defecto). Sin dato de despegue (p. ej. ataque con carrera) se usa el vuelo.
function hMode() { return S().hMode || 'vuelo'; }
function jumpHeight(hf, hv) {
  if (!hv || hMode() === 'vuelo') return { h: hf, ok: true };
  const tol = (parseFloat(S().hTol) || 30) / 100;
  const ok = Math.abs(hf - hv) / Math.max(hf, hv) <= tol;
  if (hMode() === 'verif' && !ok) return { h: hf, ok: false };
  return { h: (hf + hv) / 2, ok: true };
}
function onJump(name, dv) {
  const seq = dv.getUint16(0, true), flight = dv.getUint16(2, true), hmm = dv.getUint16(4, true), tms = dv.getUint32(6, true);
  const hv = dv.byteLength >= 12 ? dv.getUint16(10, true) / 10 : 0;   // altura por velocidad de despegue (sensor v5)
  const s = db.sensors.find(x => x.name === name); if (!s) return;
  const b = BT[name]; if (b) b.lastRx = Date.now();
  const L = db.live;
  // Cada salto se cuenta una sola vez: si el sensor lo reenvía (al reconectarse), se reconoce por su
  // número, su momento y su vuelo, y se ignora, haya o no un entrenamiento en curso.
  const key = seq + '|' + tms + '|' + flight + '|' + hmm;
  if (b) { if (!b.seen) b.seen = new Set(); if (b.seen.has(key)) return; b.seen.add(key); }
  // Al reconectarse, el sensor reenvía TODOS los saltos de la sesión: los que ya llegaron se ignoran
  // (sin pitido ni conteo), solo se agregan los que faltaban.
  if (L && b && b.sessionId === L.id && tms > 0 && b.rx && b.rx.has(seq)) return;
  const jh = jumpHeight(hmm / 10, hv);
  if (hmm / 10 < minH() || !jh.ok) {   // bajo el mínimo o las dos alturas no coinciden: se descarta, pero se marca como recibido
    if (L && b && b.sessionId === L.id && tms > 0) { if (!b.rx) b.rx = new Set(); b.rx.add(seq); }
    s.lowCount = (s.lowCount || 0) + 1; s.lastLow = hmm / 10; if (!jh.ok) s.mismatch = (s.mismatch || 0) + 1;
    return scheduleRender();
  }
  s.lastH = jh.h; s.lastAt = Date.now(); s.count = (s.count || 0) + 1;
  beep('salto');
  if (L && s.playerId && b && b.sessionId === L.id && tms > 0) { if (!b.rx) b.rx = new Set(); b.rx.add(seq); addJump(s.playerId, b.offset + tms / 1000, jh.h, flight, name + ':' + (b.epoch || 0) + ':' + seq, hv); }
  else scheduleRender();
}
// Vigilante de señal: el sensor manda su estado cada 5 s. Si pasan 15 s sin noticias aunque figure
// "conectado", la conexión quedó muerta (típico al aire libre): se corta y se reconecta sola.
setInterval(() => {
  for (const name in BT) {
    const b = BT[name];
    if (b.connected && !b.manual && b.lastRx && Date.now() - b.lastRx > 15000) {
      b.lastRx = Date.now();
      toast(name.replace('AeroMetric-', 'Sensor ') + ': sin señal. Reconectando…');
      try { b.device.gatt.disconnect(); } catch (e) {}
      setTimeout(() => { if (b.connected) onDisc(name); }, 2000);   // por si el navegador no avisa el corte
    }
  }
}, 5000);
async function reconnectKnown() {
  if (!navigator.bluetooth || !navigator.bluetooth.getDevices) return;
  try {
    const devs = await navigator.bluetooth.getDevices();
    for (const d of devs) if (d.name && db.sensors.find(s => s.name === d.name) && !(BT[d.name] && BT[d.name].connected)) { BT[d.name] = BT[d.name] || { offset: 0 }; BT[d.name].device = d; connectDev(d).catch(() => {}); }
  } catch (e) {}
}
async function connectSensor(name) { const b = BT[name]; if (b && b.device) { b.manual = false; try { await connectDev(b.device); return; } catch (e) {} } scanSensor(); }
function disconnectSensor(name) { const b = BT[name]; if (b && b.device) { b.manual = true; b.device.gatt.disconnect(); } }
function sensorConnected(sen) { return !!(sen && BT[sen.name] && BT[sen.name].connected); }
function btHelp() {
  modal('<h2>Bluetooth no disponible</h2><p>Este navegador no permite conectar sensores por Bluetooth.</p><ul><li><b>Android:</b> abre la app en <b>Chrome</b> y activa el Bluetooth y la ubicación.</li><li><b>iPhone o iPad:</b> descarga la app gratis <b>Bluefy – Web BLE Browser</b> y abre el enlace desde ahí.</li><li><b>Computador:</b> Chrome o Edge, desde el enlace https.</li></ul><p class="muted small">Sin sensores puedes usar el modo demostración o un escenario de prueba (Ajustes).</p><button class="btn" data-a="close">Entendido</button>');
}

// ======================= Navegación =======================
let route = { name: 'splash', arg: {} };
const stack = [];
function go(name, arg, noPush) {
  if (!noPush && route.name !== 'splash' && !(route.name === name && JSON.stringify(route.arg) === JSON.stringify(arg || {}))) stack.push(route);
  if (stack.length > 30) stack.shift();
  route = { name, arg: arg || {} }; render(); window.scrollTo(0, 0);
}
function back(fallback) { const r = stack.pop(); if (r) { route = r; render(); window.scrollTo(0, 0); } else go(fallback || 'inicio', {}, true); }
let rT = null;
function scheduleRender() {
  if (rT) return;
  rT = setTimeout(() => {
    rT = null; const a = document.activeElement;
    if (document.querySelector('.modal')) return;
    if (a && (a.tagName === 'SELECT' || a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) { scheduleRender(); return; }
    if (['vivo', 'inicio', 'sesion', 'ficha', 'dispositivos', 'sensor'].includes(route.name)) render();
  }, 250);
}
const IC = {
  inicio: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  sesion: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5l5.5 3.5-5.5 3.5z"/>',
  vivo: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  historial: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  ajustes: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  sensor: '<path d="M7 7l10 10-5 5V2l5 5L7 17"/>',
  jugadores: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.2c3 .2 5.5 2.6 5.5 5.8"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  grafico: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  altura: '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>',
  carga: '<rect x="4" y="12" width="3.5" height="8" rx="1"/><rect x="10.25" y="7" width="3.5" height="13" rx="1"/><rect x="16.5" y="3" width="3.5" height="17" rx="1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  camara: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  bt: '<path d="M7 7l10 10-5 5V2l5 5L7 17"/>',
  bateria: '<rect x="2" y="7" width="18" height="10" rx="2"/><path d="M22 11v2"/>'
};
const ico = (n, s) => '<svg class="ico" width="' + (s || 20) + '" height="' + (s || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + IC[n] + '</svg>';
const LOGO = '<svg viewBox="0 0 120 90" width="120" height="90" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"><path d="M14 80 Q60 -8 106 80"/><circle cx="60" cy="14" r="9" fill="#fff" stroke="none"/></svg>';
const TABS = [['inicio', 'Inicio'], ['sesion', 'Sesión'], ['vivo', 'En vivo'], ['historial', 'Historial'], ['ajustes', 'Ajustes']];
const TAB_OF = { inicio: 'inicio', equipo: 'inicio', sesion: 'sesion', resumen: 'sesion', guardar: 'sesion', guardada: 'sesion', vivo: 'vivo', animo: 'vivo', ficha: 'vivo', jugador: 'vivo', historial: 'historial', sesdet: 'historial', ajustes: 'ajustes', ajx: 'ajustes', plantel: 'ajustes', dispositivos: 'ajustes', buscar: 'ajustes', sensor: 'ajustes' };
function renderTabs() {
  const tb = document.querySelector('.tabbar');
  if (route.name === 'splash') { tb.style.display = 'none'; return; } tb.style.display = '';
  const cur = route.name === 'jugador' && route.arg.id === 'nuevo' ? 'ajustes' : TAB_OF[route.name];
  const red = db.live && liveTeam().players.some(p => metrics(p, db.live, liveSec()).st.k === 'red');
  document.getElementById('tabs').innerHTML = TABS.map(t => '<button data-tab="' + t[0] + '" class="' + (cur === t[0] ? 'on' : '') + '"><span class="ic">' + ico(t[0], 24) + (t[0] === 'vivo' && red && cur !== 'vivo' ? '<i class="tabdot"></i>' : '') + '</span>' + t[1] + '</button>').join('');
}
function statusLine() {
  const t = liveTeam(); const assigned = db.sensors.filter(s => s.playerId && t.players.some(p => p.id === s.playerId));
  const con = assigned.filter(sensorConnected).length;
  const sens = S().demo ? t.players.length + ' sensores (demostración)' : con + ' de ' + assigned.length + ' sensores';
  return '<div class="status"><span>' + hhmm(Date.now()) + '</span><span>' + (navigator.onLine ? 'Con internet' : 'Sin internet') + ' · ' + sens + '</span></div>';
}
function render() {
  document.documentElement.dataset.theme = S().theme;
  const V = { animo: vAnimo, ajx: vAjx, splash: vSplash, inicio: vInicio, equipo: vEquipo, sesion: vSesion, vivo: vVivo, ficha: vFicha, jugador: vJugador, plantel: vPlantel, resumen: vResumen, guardar: vGuardar, guardada: vGuardada, historial: vHistorial, sesdet: vSesDet, ajustes: vAjustes, dispositivos: vDispositivos, buscar: vBuscar, sensor: vSensor };
  const f = V[route.name] || vInicio;
  document.getElementById('app').className = route.name === 'splash' ? 'splash' : '';
  document.getElementById('app').innerHTML = (route.name === 'splash' ? '' : statusLine()) + f();
  renderTabs();
  if (route.name === 'splash') bindSlider();
}

// ======================= Piezas =======================
const backLink = (txt, fb) => '<button class="link backl" data-back="' + (fb || '') + '">← ' + esc(txt || 'Volver') + '</button>';
const head = (title, chip) => '<div class="between head"><h1>' + esc(title) + '</h1>' + (chip ? '<span class="pill">' + chip + '</span>' : '') + '</div>';
const label = t => '<div class="glabel">' + esc(t) + '</div>';
function rowItem(title, sub, right, attrs, icon) {
  return '<div class="ritem" ' + (attrs || '') + '>' + (icon ? '<span class="ricon">' + ico(icon, 20) + '</span>' : '') + '<div class="rtx"><b>' + title + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</div>' + (right != null ? '<span class="rright">' + right + '</span>' : '') + '<span class="chev">›</span></div>';
}
function toggleRow(title, sub, on, attrs) {
  return '<label class="ritem"><div class="rtx"><b>' + title + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</div><input type="checkbox" class="sw" ' + (on ? 'checked ' : '') + (attrs || '') + '></label>';
}
function infoGroup(rows) { return '<div class="group">' + rows.map(r => '<div class="ritem static"><div class="rtx"><span>' + esc(r[0]) + '</span></div><b class="rright strong">' + esc(r[1]) + '</b></div>').join('') + '</div>'; }
function teamPhoto(t, size) {
  const s = size || 56;
  return t.photo ? '<img class="tphoto" src="' + t.photo + '" style="width:' + s + 'px;height:' + s + 'px">' : '<div class="tphoto" style="width:' + s + 'px;height:' + s + 'px;font-size:' + Math.round(s / 3.2) + 'px">' + esc(initials(t.name)) + '</div>';
}
function avatar(p, size) {
  const s = size || 44;
  return p.photo ? '<img class="avatar" src="' + p.photo + '" style="width:' + s + 'px;height:' + s + 'px">' : '<div class="avatar" style="width:' + s + 'px;height:' + s + 'px;font-size:' + Math.round(s / 2.8) + 'px">' + esc(initials(fullName(p) || String(p.num))) + '</div>';
}
function barHtml(icr, k) {
  const w = icr == null ? 0 : Math.min(icr, 150) / 150 * 100;
  return '<div class="bar"><i class="bg-' + k + '" style="width:' + w + '%"></i><b style="left:' + (100 / 150 * 100) + '%"></b></div>';
}
function legendBox() {
  return '<div class="legend"><span><i class="bg-green"></i>Menos que lo habitual</span><span><i class="bg-yellow"></i>Lo habitual</span><span><i class="bg-red"></i>Más que lo habitual</span>' +
    '<div class="note"><div class="nt">' + ico('info', 14) + ' ' + (on('ia') ? 'El círculo es el <b>Índice AeroMetric</b> (0 a 12; 10 = sesión habitual), que combina cantidad y altura; la barra es la <b>Carga</b>, solo la cantidad. Ambos comparan con su propio promedio y' : 'Compara con su propio promedio y') + ' no indican cansancio ni lesión.</div><button class="link" data-a="legend">Ver más ›</button></div></div>';
}
function distBar(ms) {
  const c = { green: 0, yellow: 0, red: 0, grey: 0 }; ms.forEach(m => c[m.st.k]++);
  const tot = ms.length || 1;
  return { html: '<div class="dist">' + ['green', 'yellow', 'red', 'grey'].filter(k => c[k]).map(k => '<i class="bg-' + k + '" style="flex:' + c[k] / tot + '"></i>').join('') + '</div>', c };
}
function summaryHtml(ses, sec, t) {
  const ms = t.players.filter(p => ses.players[p.id]).map(p => metrics(p, ses, sec)).sort((a, b) => (b.icr == null ? -1 : b.icr) - (a.icr == null ? -1 : a.icr));
  const total = ms.reduce((a, m) => a + m.n, 0), red = ms.filter(m => m.st.k === 'red').length;
  const d = distBar(ms);
  let h = '<div class="kpis"><div class="kpi"><b>' + total + '</b><span>saltos</span></div><div class="kpi"><b>' + ms.length + '</b><span>jugadores</span></div><div class="kpi"><b class="c-red">' + red + '</b><span>más que lo habitual</span></div></div>';
  h += '<div class="card"><b>Carga del plantel</b>' + d.html + '<div class="muted small">' + (d.c.green + d.c.yellow + d.c.red ? d.c.green + ' menos que lo habitual · ' + d.c.yellow + ' lo habitual · ' + d.c.red + ' más que lo habitual' + (d.c.grey ? ' · ' + d.c.grey + ' sin referencia' : '') : 'Sin referencia de carga: hace falta un mínimo de 3 sesiones del mismo tipo.') + '</div></div>';
  const alt = ms.filter(m => m.avgH != null);
  if (alt.length) h += '<div class="muted small" style="margin:-2px 2px 8px">Altura promedio del plantel: <b>' + fmt(mean(alt.map(m => m.avgH))) + ' cm</b></div>';
  h += label('Todos los jugadores · toca uno para ver su ficha');
  const cols = [['ia', 'Índice', m => iaBadge(m, 'sm')], ['carga', 'Carga', m => '<span class="scarga c-' + m.st.k + '"><i class="dot bg-' + m.st.k + '"></i>' + (m.icr == null ? '—' : fmt(m.icr) + '%') + '</span>'], ['n', 'Saltos', m => m.n], ['avg', 'Altura', m => m.avgH == null ? '—' : fmt(m.avgH) + '<small class="muted">&nbsp;cm</small>'], ['feel', 'Se siente', m => m.feel == null ? '—' : '<b class="c-' + FEEL_COL(m.feel) + '">' + m.feel + '</b><small class="muted">/10</small>']].filter(c => on(c[0]));
  const tpl = 'grid-template-columns:minmax(0,1fr)' + cols.map(c => ' var(--w' + c[0] + ')').join('');
  if (on('ia')) ms.sort((a, b) => (b.ia == null ? -1 : b.ia) - (a.ia == null ? -1 : a.ia));
  h += '<div class="group"><div class="srow shead" style="' + tpl + '"><span>Jugador</span>' + cols.map(c => '<span>' + c[1] + '</span>').join('') + '</div>';
  for (const m of ms) h += '<div class="srow" style="' + tpl + '" data-p="' + m.p.id + '" data-ses="' + (ses === db.live ? '' : ses.id) + '"><span><b>' + esc(pname(m.p)) + '</b><small>' + esc(m.p.pos) + '</small></span>' + cols.map(c => '<span>' + c[2](m) + '</span>').join('') + '</div>';
  return h + '</div>';
}

// ======================= 0. Pantalla de inicio (desbloqueo) =======================
function vSplash() {
  return '<div class="splashin">' + '<div class="logo">' + LOGO + '<div class="brand">AEROMETRIC</div><div class="tag">Monitoreo del salto para cuerpos técnicos</div></div>' +
    '<div class="slider" id="slider"><div class="knob" id="knob"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></div><span>Desliza para desbloquear ›››</span></div></div>';
}
function bindSlider() {
  const sl = document.getElementById('slider'), k = document.getElementById('knob'); if (!sl) return;
  let x0 = null, dx = 0; const max = () => sl.clientWidth - k.offsetWidth - 12;
  const done = () => { k.style.transform = 'translateX(' + max() + 'px)'; sl.classList.add('ok'); setTimeout(() => go(db.live ? 'vivo' : 'inicio', {}, true), 250); };
  k.addEventListener('pointerdown', e => { x0 = e.clientX; k.setPointerCapture(e.pointerId); k.style.transition = 'none'; });
  k.addEventListener('pointermove', e => { if (x0 == null) return; dx = Math.max(0, Math.min(max(), e.clientX - x0)); k.style.transform = 'translateX(' + dx + 'px)'; });
  k.addEventListener('pointerup', () => { if (x0 == null) return; x0 = null; k.style.transition = ''; if (dx > max() * 0.6 || dx < 4) done(); else k.style.transform = ''; dx = 0; });
}

// ======================= 1. Inicio · equipos =======================
function vInicio() {
  const other = S().theme === 'claro' ? 'oscuro' : 'claro';
  let h = '<div class="between head"><h1 data-a="coach" style="cursor:pointer">Hola, ' + esc(S().coach) + ' <span class="pen">✎</span></h1><button class="pill" data-settheme="' + other + '">' + (other === 'claro' ? '☀ Modo claro' : '☾ Modo oscuro') + '</button></div>';
  h += '<p class="muted">¿Con qué equipo trabajas hoy? Toca un equipo para preparar la sesión.</p>';
  for (const inst of INST) {
    const ts = db.teams.filter(t => t.inst === inst); if (!ts.length) continue;
    h += label(inst);
    for (const t of ts) {
      const live = db.live && db.live.teamId === t.id;
      const last = db.sessions.filter(s => s.teamId === t.id).sort((a, b) => b.start - a.start)[0];
      h += '<div class="tcard' + (live ? ' live' : '') + '" data-team="' + t.id + '"><label class="photoPick" title="Cambiar foto">' + teamPhoto(t, 56) + '<span class="cam">' + ico('camara', 14) + '</span><input type="file" accept="image/*" data-photo="tfast" data-tid="' + t.id + '" hidden></label><div class="rtx"><b>' + esc(t.name) + '</b><span>' + esc([t.inst, t.cat, t.players.length + ' jugadores'].filter(Boolean).join(' · ')) + '</span>' +
        (live ? '<span class="livepill blink">● EN CURSO · VER ›</span>' : '<span class="acc">' + (last ? 'Última sesión: ' + ago(last.start) : 'Sin sesiones aún') + '</span>') + '</div><button class="chip" data-editteam="' + t.id + '">Editar</button></div>';
    }
  }
  h += '<button class="btn ghost" data-a="newTeam">+ Agregar equipo</button>';
  if (!team().players.length && !db.sessions.length) h += '<div class="card small" style="margin-top:14px"><b>¿Primera vez?</b><p class="muted" style="margin:6px 0 10px">Crea tu equipo y agrega a tus jugadores, o carga el escenario de ejemplo para ver la app funcionando.</p><button class="btn sm" data-scen="1">Cargar escenario de ejemplo</button></div>';
  return h;
}
function vEquipo() {
  const isNew = route.arg.id === 'nuevo';
  const t = isNew ? (route.arg.draft || (route.arg.draft = newTeam(''))) : db.teams.find(x => x.id === route.arg.id);
  if (!t) return vInicio();
  let h = backLink('Equipos') + head(isNew ? 'Nuevo equipo' : 'Editar equipo');
  h += '<div class="row photoRow">' + '<label class="photoPick">' + teamPhoto(t, 72) + '<input type="file" accept="image/*" data-photo="team" hidden></label><div><b>Foto del equipo</b><br><label class="link">' + (t.photo ? 'Cambiar foto' : 'Agregar foto') + '<input type="file" accept="image/*" data-photo="team" hidden></label>' + (t.photo ? ' · <button class="link red" data-a="rmTeamPhoto">Quitar</button>' : '') + '</div></div>';
  h += '<div class="field"><label>Nombre del equipo</label><input id="t-name" value="' + esc(t.name) + '" placeholder="Ej.: Vóleibol Varones"></div>';
  h += '<div class="field"><label>Dónde haces las clases</label><div class="seg">' + INST.map(i => '<button data-inst="' + i + '" class="' + (t.inst === i ? 'on' : '') + '">' + i + '</button>').join('') + '</div></div>';
  h += '<div class="field"><label>Categoría</label><input id="t-cat" value="' + esc(t.cat) + '" placeholder="Ej.: Selección, Sub-16, Damas"></div>';
  h += '<div class="field"><label>Deporte</label><input id="t-sport" value="' + esc(t.sport) + '"></div>';
  if (!isNew) h += '<div class="group">' + rowItem('Jugadores', t.players.length + ' fichas · nombre, foto, posición y sensor', null, 'data-plantel="' + t.id + '"', 'jugadores') + '</div>';
  h += '<button class="btn" data-a="saveTeam">Guardar equipo</button><button class="btn ghost" data-back="">Cancelar</button>';
  if (!isNew && db.teams.length > 1) h += '<button class="link red center" data-a="delTeam">Eliminar equipo</button>';
  return h;
}

// ======================= 2. Sesión =======================
function vSesion() {
  const t = team(), L = db.live;
  let h = head('Sesión', 'Hoy · ' + hhmm(Date.now()));
  if (L) {
    const lt = liveTeam();
    h += '<div class="golive" data-tab="vivo">' + ico('vivo', 28) + '<div class="rtx"><span class="livepill white blink">● EN VIVO</span><b>Ver a los jugadores en vivo</b><span>' + typeTx(L.type) + ' · ' + mmss(liveSec()) + (L.pausedAt ? ' · en pausa' : '') + ' · ' + esc(lt.name) + '</span></div><span class="big">›</span></div>';
    h += '<div class="grid2"><button class="btn ghost" data-a="pause">' + (L.pausedAt ? '▶ Reanudar' : '⏸ Pausar') + '</button><button class="btn ghost" data-a="finish">■ Terminar sesión</button></div>';
    if (L.pausedAt) h += '<p class="muted small">En pausa: los saltos no se cuentan hasta reanudar.</p>';
    h += checklist(lt);
    return h;
  }
  if (S().guide) h += '<div class="guide"><b>Cómo usar AeroMetric</b><ol><li>Inicio: elige tu equipo.</li><li>Sesión: revisa los sensores e inicia el entrenamiento o el partido.</li><li>En vivo: ves a cada jugador. El color compara sus saltos de hoy con lo que salta normalmente; no indica cansancio ni lesión.</li></ol><button class="btn sm ghost" data-a="hideGuide">Entendido</button></div>';
  h += '<div class="tcard">' + teamPhoto(t, 48) + '<div class="rtx"><b>' + esc(t.name) + '</b><span>' + esc(t.inst + ' · ' + t.players.length + ' jugadores') + '</span></div><button class="chip" data-tab="inicio">Cambiar</button></div>';
  const type = route.arg.type || 'entrenamiento';
  h += label('Tipo de sesión') + '<div class="chips">' + ['entrenamiento', 'partido'].map(x => '<button class="chip' + (type === x ? ' on' : '') + '" data-type="' + x + '">' + typeTx(x) + '</button>').join('') + '</div>';
  h += '<p class="muted small">La carga habitual se calcula solo con sesiones del mismo tipo (' + (type === 'partido' ? 'partidos' : 'entrenamientos') + ').</p>';
  h += checklist(t);
  h += '<button class="btn" data-a="start" data-v="' + type + '"' + (t.players.length ? '' : ' disabled') + '>Iniciar ' + (type === 'partido' ? 'partido' : 'entrenamiento') + '</button>';
  h += '<p class="muted small">Los datos se guardan en la ficha de cada jugador, aunque hoy use un sensor distinto.</p>';
  return h;
}
function checklist(t) {
  const assigned = db.sensors.filter(s => t.players.some(p => p.id === s.playerId));
  const con = assigned.filter(sensorConnected).length, low = assigned.filter(s => s.battery != null && s.battery < 25).length;
  const demoLow = t.players.filter(p => p.demoBat != null && p.demoBat < 25).length;
  const sub = S().demo ? t.players.length + ' simulados (modo demostración)' + (demoLow ? ' · ' + demoLow + ' con batería baja' : '') : con + ' de ' + assigned.length + ' conectados' + (low ? ' · ' + low + ' con batería baja' : '') + (t.players.length > assigned.length ? ' · ' + (t.players.length - assigned.length) + ' jugadores sin sensor' : '');
  return label('Antes de empezar') + '<div class="group">' + rowItem('Sensores', sub, null, 'data-go="dispositivos"', 'sensor') + rowItem('Jugadores de hoy', t.players.length + ' fichas · cada uno con su sensor', null, 'data-plantel="' + t.id + '"', 'jugadores') + (on('feel') ? rowItem('¿Cómo se sienten hoy?', t.players.filter(p => feelOf(p.id) != null).length + ' de ' + t.players.length + ' respondieron · escala de 1 a 10', null, 'data-go="animo"', 'jugadores') : '') + '</div>';
}

function chartBox(id, icon, title, sentence, svg, legend) {
  return '<h3 class="row acc" style="gap:6px">' + ico(icon, 18) + '<span style="color:var(--tx)">' + title + '</span></h3><div class="card chart"><div style="margin-bottom:8px">' + sentence + '</div>' + svg + '<div class="foot"><div class="lg">' + legend + '</div><button class="link" data-a="more" data-v="' + id + '">Ver más ›</button></div></div>';
}
const SW = (c, dash, txt) => '<span><span class="sw' + (dash ? ' d' : '') + '" style="border-color:' + c + '"></span>' + txt + '</span>';
const CV = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim() || '#888';
function chartCum(m, ses, sec) {
  const W = 340, H = 150, P = 26;
  const maxSec = Math.max(sec, 60, ...(m.ref.ok ? m.ref.list.map(s => s.durSec || 0) : [0]));
  const pts = [[0, 0]]; let c = 0; for (const j of m.jumps) { c++; pts.push([j[0], c]); } pts.push([sec, c]);
  const hab = []; if (m.ref.ok) for (let s = 0; s <= maxSec; s += maxSec / 40) hab.push([s, curveAt(m.ref, m.p.id, s)]);
  const maxY = Math.max(10, c, ...hab.map(x => x[1])) * 1.1;
  const X = s => P + s / maxSec * (W - P - 8), Y = v => H - 18 - v / maxY * (H - 30);
  const path = a => a.map((q, i) => (i ? 'L' : 'M') + X(q[0]).toFixed(1) + ' ' + Y(q[1]).toFixed(1)).join(' ');
  const col = CV('--' + (m.st.k === 'grey' ? 'purple' : m.st.k));
  let g = '';
  for (let i = 0; i <= 2; i++) { const v = maxY / 1.1 * i / 2; g += '<line x1="' + P + '" x2="' + (W - 8) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="' + CV('--line') + '"/><text x="' + (P - 4) + '" y="' + (Y(v) + 4) + '" font-size="10" text-anchor="end" fill="' + CV('--tx2') + '">' + Math.round(v) + '</text>'; }
  g += '<text x="' + P + '" y="' + (H - 3) + '" font-size="10" fill="' + CV('--tx2') + '">0 min</text><text x="' + (W - 8) + '" y="' + (H - 3) + '" font-size="10" text-anchor="end" fill="' + CV('--tx2') + '">' + Math.round(maxSec / 60) + ' min</text>';
  if (hab.length) g += '<path d="' + path(hab) + '" fill="none" stroke="' + CV('--tx2') + '" stroke-width="2" stroke-dasharray="5 4"/>';
  g += '<path d="' + path(pts) + '" fill="none" stroke="' + col + '" stroke-width="3" stroke-linejoin="round"/><circle cx="' + X(sec) + '" cy="' + Y(c) + '" r="5" fill="' + col + '"/><text x="' + Math.min(X(sec), W - 20) + '" y="' + (Y(c) - 9) + '" font-size="12" text-anchor="middle" fill="' + CV('--tx') + '">' + c + '</text>';
  const sentence = 'Minuto ' + Math.floor(sec / 60) + ': lleva ' + m.n + ' saltos.' + (m.curve != null ? ' A esta altura de sus sesiones suele llevar ' + fmt(m.curve) + ' (' + sgn(m.vs, ' %') + ').' : ' Aún no tiene sesiones suficientes para comparar.');
  return chartBox('cum', 'grafico', 'Saltos acumulados en la sesión', sentence, '<svg viewBox="0 0 ' + W + ' ' + H + '">' + g + '</svg>', SW(col, false, 'Hoy') + (hab.length ? SW(CV('--tx2'), true, 'Lo habitual a cada minuto') : ''));
}
function chartHeights(m) {
  const W = 340, H = 140, P = 26; const js = m.jumps.slice(-40);
  const maxY = Math.max(60, ...js.map(j => j[1]), m.ref.hab || 0) * 1.1;
  const Y = v => H - 16 - v / maxY * (H - 26); const bw = (W - P - 8) / Math.max(js.length, 10);
  let g = '';
  for (const v of [0, Math.round(maxY / 2.2), Math.round(maxY / 1.1)]) g += '<line x1="' + P + '" x2="' + (W - 8) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="' + CV('--line') + '"/><text x="' + (P - 4) + '" y="' + (Y(v) + 4) + '" font-size="10" text-anchor="end" fill="' + CV('--tx2') + '">' + v + '</text>';
  js.forEach((j, i) => { const last = i >= js.length - 10; g += '<rect x="' + (P + i * bw + 1).toFixed(1) + '" y="' + Y(j[1]).toFixed(1) + '" width="' + Math.max(bw - 2, 1).toFixed(1) + '" height="' + (Y(0) - Y(j[1])).toFixed(1) + '" rx="2" fill="' + CV(m.drop && last ? '--red' : '--purple') + '" opacity="' + (last ? 1 : .35) + '"/>'; });
  if (m.ref.hab != null) g += '<line x1="' + P + '" x2="' + (W - 8) + '" y1="' + Y(m.ref.hab) + '" y2="' + Y(m.ref.hab) + '" stroke="' + CV('--tx') + '" stroke-width="2" stroke-dasharray="5 4"/>';
  const sentence = m.l10 == null ? 'Aún no hay saltos en esta sesión.' : 'Últimos 10 saltos: ' + fmt(m.l10) + ' cm' + (m.dl10 != null ? ', ' + (Math.abs(m.dl10) < 0.5 ? 'igual a' : fmt(Math.abs(m.dl10)) + ' cm ' + (m.dl10 < 0 ? 'menos' : 'más') + ' que') + ' su altura habitual (' + fmt(m.ref.hab) + ' cm).' : '.');
  return chartBox('alt', 'altura', 'Altura de los saltos en la sesión', sentence, '<svg viewBox="0 0 ' + W + ' ' + H + '">' + g + '</svg>', SW(CV('--purple'), false, 'Cada salto (fuerte: últimos 10)') + (m.ref.hab != null ? SW(CV('--tx'), true, 'Altura habitual') : ''));
}
function pastSessions(p, ses) { return db.sessions.filter(s => s.players[p.id] && s.start < ses.start && ses.start - s.start <= 28 * DAY).sort((a, b) => a.start - b.start).slice(-5); }
function xlab(x, yb, it) { return '<text x="' + x + '" y="' + (yb - 11) + '" font-size="9.5" text-anchor="middle" fill="' + CV(it.now ? '--tx' : '--tx2') + '"' + (it.now ? ' font-weight="700"' : '') + '>' + it.lb + (it.P ? '<tspan x="' + x + '" dy="11">(P)</tspan>' : '') + '</text>'; }
function chartLoad(p, ses, m) {
  const W = 340, H = 172, P = 30;
  const items = pastSessions(p, ses).map(s => { const mm = metrics(p, s, s.durSec); return { lb: dstr(s.start), P: s.type === 'partido', v: mm.icr, k: mm.st.k }; });
  items.push({ lb: ses === db.live ? 'Hoy' : dstr(ses.start), v: m.icr, k: m.st.k, now: true });
  const maxY = Math.max(150, ...items.map(i => i.v || 0));
  const Y = v => H - 30 - v / maxY * (H - 42); const bw = (W - P - 8) / items.length;
  let g = '';
  for (const v of [0, 50, 100, 150]) g += '<line x1="' + P + '" x2="' + (W - 8) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="' + (v === 100 ? CV('--tx2') : CV('--line')) + '" stroke-width="' + (v === 100 ? 2 : 1) + '"/><text x="' + (P - 4) + '" y="' + (Y(v) + 4) + '" font-size="10" text-anchor="end" fill="' + CV('--tx2') + '">' + v + '%</text>';
  items.forEach((it, i) => {
    const x = P + i * bw + bw * .2, w = bw * .6;
    if (it.v != null) g += '<rect x="' + x.toFixed(1) + '" y="' + Y(it.v).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (Y(0) - Y(it.v)).toFixed(1) + '" rx="3" fill="' + CV('--' + it.k) + '" opacity="' + (it.now ? 1 : .55) + '"/><text x="' + (x + w / 2) + '" y="' + (Y(it.v) - 4) + '" font-size="10" text-anchor="middle" fill="' + CV('--tx') + '">' + Math.round(it.v) + '%</text>';
    else g += '<text x="' + (x + w / 2) + '" y="' + (Y(0) - 6) + '" font-size="9" text-anchor="middle" fill="' + CV('--tx2') + '">sin ref.</text>';
    g += xlab(x + w / 2, H - 3, it);
  });
  const prev = items.filter(i => !i.now && i.v != null).map(i => i.v);
  const sentence = (m.icr == null ? 'Hoy no hay referencia para calcular la carga.' : (ses === db.live ? 'Hoy va en ' : 'Terminó en ') + fmt(m.icr) + ' %.') + (prev.length ? ' Sus sesiones anteriores terminaron entre ' + fmt(Math.min(...prev)) + ' % y ' + fmt(Math.max(...prev)) + ' %.' : '');
  return chartBox('carga', 'carga', 'Carga en las últimas sesiones', sentence, '<svg viewBox="0 0 ' + W + ' ' + H + '">' + g + '</svg>', SW(CV('--tx2'), false, '100 % = su carga habitual') + '<span>(P) = partido</span>');
}
function chartAvgH(p, ses, m) {
  const W = 340, H = 168, P = 26;
  const items = pastSessions(p, ses).map(s => ({ lb: dstr(s.start), P: s.type === 'partido', v: mean(s.players[p.id].jumps.map(j => j[1])) }));
  items.push({ lb: ses === db.live ? 'Hoy' : dstr(ses.start), v: m.avgH, now: true });
  const vals = items.map(i => i.v).filter(v => v != null).concat(m.ref.hab != null ? [m.ref.hab] : []);
  if (!vals.length) return '';
  const lo = Math.floor(Math.min(...vals) - 5), hi = Math.ceil(Math.max(...vals) + 5);
  const Y = v => H - 32 - (v - lo) / (hi - lo) * (H - 50); const step = (W - P - 30) / Math.max(items.length - 1, 1); const X = i => P + 16 + i * step;
  let g = '';
  for (const v of [lo, Math.round((lo + hi) / 2), hi]) g += '<line x1="' + P + '" x2="' + (W - 8) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="' + CV('--line') + '"/><text x="' + (P - 4) + '" y="' + (Y(v) + 4) + '" font-size="10" text-anchor="end" fill="' + CV('--tx2') + '">' + v + '</text>';
  if (m.ref.hab != null) g += '<line x1="' + P + '" x2="' + (W - 8) + '" y1="' + Y(m.ref.hab) + '" y2="' + Y(m.ref.hab) + '" stroke="' + CV('--tx') + '" stroke-width="2" stroke-dasharray="5 4"/>';
  const pts = items.map((it, i) => it.v != null ? [X(i), Y(it.v)] : null).filter(Boolean);
  if (pts.length > 1) g += '<path d="' + pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ') + '" fill="none" stroke="' + CV('--purple') + '" stroke-width="2.5"/>';
  items.forEach((it, i) => { if (it.v != null) g += '<circle cx="' + X(i) + '" cy="' + Y(it.v) + '" r="' + (it.now ? 6 : 4) + '" fill="' + CV('--purple') + '"/><text x="' + X(i) + '" y="' + (Y(it.v) - (it.now ? 11 : 9)) + '" font-size="' + (it.now ? 12 : 10.5) + '" font-weight="700" text-anchor="middle" fill="' + CV(it.now ? '--purpleTx' : '--tx') + '">' + fmt(it.v) + '</text>'; g += xlab(X(i), H - 3, it); });
  const sentence = m.avgH == null ? 'Hoy aún no salta.' : 'Hoy salta en promedio ' + fmt(m.avgH) + ' cm' + (m.ref.hab != null ? (Math.abs(m.avgH - m.ref.hab) < 0.5 ? ', igual a su habitual (' : ' y su habitual es ') + fmt(m.ref.hab) + ' cm' + (Math.abs(m.avgH - m.ref.hab) < 0.5 ? ').' : '.') : '.');
  return chartBox('altses', 'altura', 'Altura promedio por sesión', sentence, '<svg viewBox="0 0 ' + W + ' ' + H + '">' + g + '</svg>', SW(CV('--purple'), false, 'Promedio de cada sesión') + (m.ref.hab != null ? SW(CV('--tx'), true, 'Altura habitual') : ''));
}
const MORE = {
  cum: ['Saltos acumulados en la sesión', 'La línea de color muestra cuántos saltos lleva el jugador desde que empezó la sesión. La línea punteada muestra cuántos saltos suele llevar a cada minuto, según el promedio de sus últimas sesiones comparables (mismo tipo, completas y de los últimos 28 días). Si la línea de hoy va sobre la punteada, está saltando más de lo que suele saltar a esta hora.'],
  alt: ['Altura de los saltos en la sesión', 'La línea delgada muestra la altura de cada salto, en orden, estimada con el tiempo de vuelo que mide el sensor (h = g·t²/8). La línea gruesa es la tendencia: el promedio de cada 5 saltos; se ve en rojo si los últimos 10 saltos bajan un 10 % o más de su altura habitual. La línea punteada es su altura habitual y la marca de la derecha indica cuánto cambió al final. La altura es una estimación, no una medición de laboratorio.'],
  carga: ['Carga en las últimas sesiones', 'Cada barra es la carga con que terminó una sesión: los saltos de esa sesión divididos por su carga habitual. 100 % = su promedio de las últimas 4 sesiones del mismo tipo. Verde: 90 % o menos; amarillo: hasta el umbral de alerta; rojo: sobre el umbral (hoy {U} %). Los partidos se comparan solo con partidos.'],
  ia: ['Índice AeroMetric y cómo se siente', 'El Índice AeroMetric es una nota de 0 a 12 que combina la cantidad y la altura de los saltos, como propuso un entrenador en la revisión del prototipo (E2): 130 saltos de 20 cm no son lo mismo que 130 saltos máximos. Se calcula como la suma de las alturas de todos los saltos de hoy dividida por su suma habitual (carga habitual × altura habitual), multiplicada por 10. 10 = hoy hizo el mismo trabajo de salto que en una sesión habitual completa; sobre 12 se muestra 12. La línea naranja es cómo dice sentirse el jugador (1 = muy cansado, 10 = muy bien), para comparar ambas. Es una propuesta de este proyecto, no un indicador validado, y no mide fatiga ni riesgo de lesión.'],
  todos: ['Altura de todos sus saltos de hoy', 'Cada barra es uno de sus últimos 20 saltos de la sesión, estimado con el tiempo de vuelo que mide el sensor. La línea morada es la altura promedio de todos sus saltos de hoy. La altura es una estimación, no una medición de laboratorio.'],
  altses: ['Altura promedio por sesión', 'Cada punto es la altura promedio de todos sus saltos en una sesión. La línea punteada es su altura habitual. Sirve para ver si su salto se mantiene, sube o baja de una sesión a otra.']
};

// ======================= 4b. Editar / nuevo jugador =======================
function vJugador() {
  const t = db.teams.find(x => x.id === route.arg.team) || team();
  const isNew = route.arg.id === 'nuevo';
  const p = isNew ? (route.arg.draft || (route.arg.draft = { id: 'nuevo', first: '', last: '', num: '', pos: 'Punta', est: '', alc: '', photo: null })) : t.players.find(x => x.id === route.arg.id);
  if (!p) return vPlantel();
  const s = sensorOf(p);
  let h = backLink(isNew ? 'Plantel' : 'Ficha') + head(isNew ? 'Nuevo jugador' : 'Editar ficha');
  h += '<div class="row photoRow"><label class="photoPick">' + avatar(p, 72) + '<span class="cam">' + ico('camara', 16) + '</span><input type="file" accept="image/*" data-photo="player" hidden></label><div><b>Foto del jugador</b><br><label class="link">' + (p.photo ? 'Cambiar foto' : 'Agregar foto') + '<input type="file" accept="image/*" data-photo="player" hidden></label>' + (p.photo ? ' · <button class="link red" data-a="rmPlayerPhoto">Quitar</button>' : '') + '</div></div>';
  h += '<div class="grid2"><div class="field"><label>Nombre</label><input id="f-first" value="' + esc(p.first) + '" placeholder="Nombre"></div><div class="field"><label>Apellido</label><input id="f-last" value="' + esc(p.last) + '" placeholder="Apellido"></div></div>';
  h += '<div class="grid2"><div class="field"><label>Número de camiseta</label><input id="f-num" type="number" inputmode="numeric" value="' + esc(p.num) + '" placeholder="Ej.: 15"></div><div class="field"><label>Posición</label><select id="f-pos">' + POS.map(x => '<option' + (p.pos === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></div></div>';
  h += '<div class="grid2"><div class="field"><label>Estatura (cm)</label><input id="f-est" type="number" inputmode="numeric" value="' + esc(p.est || '') + '" placeholder="Opcional"></div><div class="field"><label>Alcance de ataque (cm)</label><input id="f-alc" type="number" inputmode="numeric" value="' + esc(p.alc || '') + '" placeholder="Opcional"></div></div>';
  h += '<div class="field"><label>Sensor de hoy</label><select id="f-sen"><option value="">' + (p.demoSensor && S().demo ? esc(p.demoSensor) + ' (simulado)' : 'Sin sensor') + '</option>' + db.sensors.map(x => { const o = x.playerId && x.playerId !== p.id ? t.players.find(q => q.id === x.playerId) : null; return '<option value="' + esc(x.name) + '"' + (s && s.name === x.name ? ' selected' : '') + '>' + esc(senName(x)) + (o ? ' · en uso por ' + esc(pname(o)) : ' · libre') + '</option>'; }).join('') + '</select></div>';
  h += '<p class="muted small">El sensor se puede cambiar en cualquier momento. La ficha y el historial quedan guardados en el jugador.' + (db.sensors.length ? '' : ' Aún no hay sensores: agrégalos en Ajustes → Dispositivos.') + '</p>';
  h += '<button class="btn" data-a="savePlayer">' + (isNew ? 'Guardar jugador' : 'Guardar cambios') + '</button><button class="btn ghost" data-back="">Cancelar</button>';
  if (!isNew) h += '<button class="link red center" data-a="delPlayer">Quitar del plantel</button>';
  return h;
}

// ======================= 5. Plantel =======================
function vPlantel() {
  const t = db.teams.find(x => x.id === route.arg.team) || team();
  let h = backLink('Volver') + head('Plantel', t.players.length + ' jugadores');
  h += '<p class="muted small">' + esc(t.name) + '. Cada jugador tiene su ficha y su historial. El sensor se le asigna en cada sesión.</p>';
  for (const pos of POS) {
    const ps = t.players.filter(p => p.pos === pos).sort((a, b) => a.num - b.num); if (!ps.length) continue;
    h += label(POS_PL[pos]) + '<div class="group">' + ps.map(p => '<div class="ritem" data-p="' + p.id + '">' + avatar(p, 40) + '<div class="rtx"><b>' + esc(fullName(p) || pname(p)) + '</b><span>#' + p.num + ' · ' + esc(p.pos) + ' · ' + (sensorLabel(p) ? 'hoy con ' + esc(sensorLabel(p)) : 'sin sensor') + '</span></div><button class="chip" data-editp="' + p.id + '">Editar</button></div>').join('') + '</div>';
  }
  if (!t.players.length) h += '<div class="empty">Todavía no hay jugadores.</div>';
  h += '<button class="btn ghost" data-newp="' + t.id + '">+ Agregar jugador</button>';
  return h;
}

// ======================= 3. En vivo =======================
const SORTS = ['Índice', 'Carga', 'Nombre', 'Saltos', '% salto máx.', 'Últ. 10 saltos'];
function rowState(m) { return on('ia') ? m.iaSt : on('carga') ? m.st : stateOf(null); }
const difCol = d => d == null ? 'grey' : Math.abs(d) < 0.5 ? 'yellow' : d < 0 ? 'red' : 'green';
const difHtml = (m, cls) => '<div class="dif ' + (cls || '') + '"><b class="c-' + difCol(m.dl10) + '">' + (m.dl10 == null ? '—' : sgn(m.dl10, ' cm')) + '</b><small>' + (m.l10 == null ? '' : fmt(m.l10) + ' cm') + '</small></div>';
const FEEL_COL = v => v == null ? 'grey' : v <= 4 ? 'red' : v <= 6 ? 'yellow' : 'green';
function iaBadge(m, size) { // insignia redonda con el Índice (0 a 12)
  const k = m.off ? 'grey' : m.iaSt.k;
  return '<span class="iab iab-' + k + (size ? ' ' + size : '') + '" title="Índice AeroMetric"><b>' + (m.off || m.ia10 == null ? '—' : f1(m.ia10)) + '</b></span>';
}
function vVivo() {
  const L = db.live, st = S();
  if (!L) {
    const last = db.sessions.filter(s => s.teamId === team().id).sort((a, b) => b.start - a.start)[0];
    return head('En vivo') + '<div class="empty">No hay una sesión en curso.<br><br><button class="btn sm" data-tab="sesion">Ir a Sesión</button>' + (last ? '<br><br><button class="link" data-ses="' + last.id + '" data-go="sesdet">Ver la última sesión ›</button>' : '') + '</div>';
  }
  const t = liveTeam(), sec = liveSec();
  let ms = t.players.map(p => metrics(p, L, sec));
  const counts = {}; ms.forEach(m => counts[m.p.pos] = (counts[m.p.pos] || 0) + 1);
  if (st.show !== 'Todos') ms = ms.filter(m => m.p.pos === st.show);
  const sorts = SORTS.filter(s => ({ 'Índice': on('ia'), Carga: on('carga'), Saltos: on('n'), '% salto máx.': on('pmax'), 'Últ. 10 saltos': on('l10') })[s] !== false);
  const sort = sorts.includes(st.sort) ? st.sort : sorts[0];
  const key = { 'Índice': m => -(m.ia == null ? -1 : m.ia), Carga: m => -(m.icr == null ? -1 : m.icr), Nombre: m => (m.p.last || '') + (m.p.first || ''), Saltos: m => -m.n, '% salto máx.': m => -(m.pmax || 0), 'Últ. 10 saltos': m => (m.dl10 == null ? 99 : m.dl10) }[sort] || (m => 0);
  ms.sort((a, b) => { const x = key(a), y = key(b); return typeof x === 'string' ? x.localeCompare(y) : x - y; });
  ms.sort((a, b) => (a.off ? 1 : 0) - (b.off ? 1 : 0));
  let h = '<div class="between head"><h1>En vivo</h1><span class="pill">' + (L.pausedAt ? '⏸ En pausa · ' : typeTx(L.type) + ' · ') + mmss(sec) + '</span></div>';
  h += '<div class="ctrls"><div class="row"><span class="lbl">Mostrar</span><span class="sel"><select data-ch="show"><option value="Todos">Todos (' + t.players.length + ')</option>' + POS.filter(p => counts[p]).map(p => '<option value="' + p + '"' + (st.show === p ? ' selected' : '') + '>' + POS_PL[p] + ' (' + counts[p] + ')</option>').join('') + '</select></span></div>' +
    '<div class="row"><span class="lbl">Vista</span><span class="sel"><select data-ch="view"><option' + (st.view === 'Lista' ? ' selected' : '') + '>Lista</option><option' + (st.view === 'Íconos' ? ' selected' : '') + '>Íconos</option></select></span></div></div>';
  h += legendBox();
  h += '<div class="ctrls" style="margin:12px 0 6px"><b class="row" style="font-size:18px;white-space:nowrap;gap:6px"><span class="acc">' + ico('jugadores', 20) + '</span>Jugadores (' + ms.length + ')</b><div class="row"><span class="lbl">Ordenar por</span><span class="sel"><select data-ch="sort">' + sorts.map(o => '<option' + (sort === o ? ' selected' : '') + '>' + o + '</option>').join('') + '</select></span></div></div>';
  if (on('feel')) { const nf = t.players.filter(p => L.players[p.id] && L.players[p.id].feel != null).length; if (nf < t.players.length) h += '<div class="feelbar" data-go="animo">' + ico('jugadores', 16) + '<span>¿Cómo se sienten hoy? <b>' + nf + ' de ' + t.players.length + '</b> respondieron</span><span class="link">Anotar ›</span></div>'; }
  if (!ms.length) return h + '<div class="empty">No hay jugadores en este grupo.</div>';
  const offTx = m => (m.sensor || S().demo || L.players[m.p.id].offSince != null) ? 'sin señal' + (L.players[m.p.id].offSince != null ? ' hace ' + L.players[m.p.id].offSince + ' min' : '') : 'sin sensor';
  const batHtml = m => on('bat') && !m.off && m.bat != null ? '<span class="bat ' + (m.bat < 25 ? 'c-red' : '') + '">' + ico('bateria', 12) + ' ' + m.bat + '%</span>' : '';
  // datos secundarios de cada jugador (todos visibles, sin deslizar)
  const chips = m => {
    const c = [];
    if (on('n')) c.push(['Saltos', m.n]);
    if (on('vs')) c.push(['Vs. hab.', sgn(m.vs, ' %')]);
    if (on('pmax')) c.push(['Salto máx.', m.pmax == null ? '—' : fmt(m.pmax) + ' %']);
    if (on('l10')) c.push(['Últ. 10', '<span class="c-' + difCol(m.dl10) + '">' + (m.dl10 == null ? '—' : sgn(m.dl10, ' cm')) + '</span> <small class="muted">' + (m.l10 == null ? '' : fmt(m.l10) + ' cm') + '</small>']);
    if (on('avg')) c.push(['Prom.', m.avgH == null ? '—' : fmt(m.avgH) + ' cm']);
    if (on('feel')) c.push(['Se siente', m.feel == null ? '—' : m.feel + '/10', 'c-' + FEEL_COL(m.feel)]);
    return c.length ? '<div class="pchips">' + c.map(x => '<span class="pc"><i>' + x[0] + '</i><b class="' + (x[2] || '') + '">' + x[1] + '</b></span>').join('') + '</div>' : '';
  };
  if (st.view === 'Lista') {
    // tabla como antes: una fila por jugador, columnas según Ajustes → Datos que se ven
    const colDefs = [
      ['ia', 'Índice', '.8fr', m => '<div class="ld" style="text-align:center">' + iaBadge(m, 'sm') + '</div>'],
      ['carga', 'Carga', '1.1fr', m => '<div class="ld">' + (m.off ? '<span class="c-grey">—</span>' : m.icr == null ? '<span class="c-grey">sin ref.</span>' : '<span class="c-' + m.st.k + '">' + fmt(m.icr) + '%</span>') + barHtml(m.off ? null : m.icr, m.st.k) + '</div>'],
      ['n', 'Saltos', '.6fr', m => '<div>' + m.n + '</div>'],
      ['vs', '% vs habitual', '.9fr', m => '<div>' + sgn(m.vs, '%') + '</div>'],
      ['pmax', '% salto máx.', '.8fr', m => '<div>' + (m.pmax == null ? '—' : fmt(m.pmax) + '%') + '</div>'],
      ['l10', 'Últ. 10 saltos', '.95fr', m => difHtml(m)],
      ['avg', 'Altura prom.', '.85fr', m => '<div>' + (m.avgH == null ? '—' : fmt(m.avgH) + ' cm') + '</div>'],

    ].filter(c => on(c[0]));
    const tpl = 'minmax(104px,1.55fr) ' + colDefs.map(c => c[2]).join(' ');
    const minW = 120 + colDefs.length * 64;
    h += '<div class="tscroll"><div style="min-width:' + minW + 'px"><div class="thead" style="grid-template-columns:' + tpl + '"><div>Jugador</div>' + colDefs.map(c => '<div' + (c[0] === 'ia' ? ' style="text-align:center"' : '') + '>' + c[1] + '</div>').join('') + '</div>';
    for (const m of ms) {
      const rs = rowState(m);
      h += '<div class="trow' + (rs.k === 'red' ? ' alert' : '') + (m.off ? ' off' : '') + '" data-p="' + m.p.id + '" style="grid-template-columns:' + tpl + '"><div class="nm"><span class="row" style="gap:6px">' + (m.p.photo ? avatar(m.p, 24) : '') + esc(pname(m.p)) + '</span><div class="sub ' + (m.off || (m.bat != null && m.bat < 25) ? 'c-red' : '') + '">' + esc(m.p.pos) + (m.off ? ' · ' + offTx(m) : on('bat') && m.bat != null ? ' · ' + m.bat + '% bat.' : '') + '</div></div>' + colDefs.map(c => c[3](m)).join('') + '</div>';
    }
    h += '</div></div>';
    if (colDefs.length > 4) h += '<p class="muted tiny" style="text-align:right;margin-top:0">Desliza la tabla hacia el lado para ver todas las columnas · Elige qué columnas ver en Ajustes → Datos que se ven</p>';
  } else {
    h += '<div class="grid2">';
    for (const m of ms) {
      h += '<div class="tile' + (rowState(m).k === 'red' ? ' alert' : '') + (m.off ? ' off' : '') + '" data-p="' + m.p.id + '"><div class="row" style="gap:8px;min-width:0">' + avatar(m.p, 30) + '<b style="font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(pname(m.p)) + '</b></div><div class="muted small">' + esc(m.p.pos) + (m.off ? ' · <span class="c-red">' + offTx(m) + '</span>' : '') + ' ' + batHtml(m) + '</div>' +
        '<div class="row" style="gap:10px;margin:8px 0 4px">' + (on('ia') ? '<div class="pia"><i>Índice</i>' + iaBadge(m) + '</div>' : '') + (on('carga') ? '<div class="pload" style="flex:1"><i>Carga</i><b class="c-' + m.st.k + '">' + (m.off || m.icr == null ? '—' : fmt(m.icr) + '%') + '</b>' + barHtml(m.off ? null : m.icr, m.st.k) + '</div>' : '') + '</div>' +
        chips(m) + '</div>';
    }
    h += '</div>';
  }
  if (L.scenario) h += '<p class="muted small">Escenario de prueba ' + L.scenario + (L.pausedAt ? ' en pausa: los datos no cambian. Se reanuda en Sesión o en Ajustes → Pruebas con usuarios.' : '.') + '</p>';
  h += '<button class="btn" data-a="finish" style="margin-top:10px">Terminar sesión</button>';
  return h;
}

// ======================= ¿Cómo se sienten hoy? (escala 1 a 10) =======================
function feelOf(pid) { return db.live ? (db.live.players[pid] || {}).feel : (db.preFeel || {})[pid]; }
function feelPicker(pid, cur, compact) {
  if (cur != null && route.arg.editFeel !== pid) return '<div class="feelsaved"><span class="ok">✓ Guardado</span><button class="link tiny" data-feeledit="' + pid + '">Corregir</button></div>';
  let h = '<div class="feelpick' + (compact ? ' c' : '') + '">';
  for (let i = 1; i <= 10; i++) h += '<button class="fp fp-' + FEEL_COL(i) + (cur === i ? ' on' : '') + '" data-feel="' + i + '" data-pid="' + pid + '">' + i + '</button>';
  return h + '</div>' + (compact ? '' : '<div class="feelscale"><span>1 · muy cansado</span><span>10 · muy bien</span></div>');
}
function vAnimo() {
  const t = db.live ? liveTeam() : team();
  let h = backLink('Volver') + head('¿Cómo se sienten hoy?');
  h += '<p class="muted small">Pregúntale a cada jugador al ponerse el peto: «Del 1 al 10, ¿cómo te sientes hoy?» (1 = muy cansado, 10 = muy bien). Se guarda en su ficha y se compara con su Índice AeroMetric.' + (db.live ? '' : ' Lo que anotes ahora se guarda en la próxima sesión.') + '</p>';
  for (const pos of POS) {
    const ps = t.players.filter(p => p.pos === pos).sort((a, b) => a.num - b.num); if (!ps.length) continue;
    h += label(POS_PL[pos]) + '<div class="group">' + ps.map(p => { const f = feelOf(p.id); return '<div class="ritem static" style="flex-direction:column;align-items:stretch;gap:6px"><div class="between"><b>' + esc(pname(p)) + '</b><span class="small c-' + FEEL_COL(f) + '">' + (f == null ? 'sin responder' : f + '/10') + '</span></div>' + feelPicker(p.id, f) + '</div>'; }).join('') + '</div>';
  }
  return h + '<button class="btn" data-back="">Listo</button>';
}

// ======================= 4. Ficha del jugador =======================
function iaReading(m) {
  if (m.off) return 'El sensor no envía datos ahora.';
  if (m.ia == null) return 'Sin referencia: hacen falta al menos 3 sesiones del mismo tipo para calcular el Índice.';
  const q = m.qual == null ? '' : m.qual < 95 ? 'más bajos que lo habitual' : m.qual > 105 ? 'más altos que lo habitual' : 'de altura habitual';
  return 'Lleva ' + fmt(m.icr) + ' % de sus saltos habituales' + (q ? ' y son ' + q : '') + '. 10 = una sesión habitual completa.';
}
const calcLink = (k, pid) => '<span class="calc" data-a="calcK" data-k="' + k + '" data-v="' + pid + '">¿Cómo se calcula?</span>';
function vFicha() {
  const ses = route.arg.ses ? db.sessions.find(s => s.id === route.arg.ses) : db.live;
  const t = ses ? (db.teams.find(x => x.id === ses.teamId) || team()) : team();
  const p = t.players.find(x => x.id === route.arg.p) || team().players.find(x => x.id === route.arg.p); if (!p) return vPlantel();
  const sl = sensorLabel(p), bat = batOf(p);
  let h = backLink('Volver');
  h += '<div class="row" style="margin:12px 0 6px;gap:14px"><label class="photoPick" title="Cambiar foto">' + avatar(p, 60) + '<span class="cam">' + ico('camara', 15) + '</span><input type="file" accept="image/*" data-photo="pfast" data-pid="' + p.id + '" hidden></label><div style="flex:1;cursor:pointer;min-width:0" data-editp="' + p.id + '"><div style="font-size:23px;font-weight:800">' + esc(fullName(p) || pname(p)) + ' <span class="pen">✎</span></div><div class="muted small">#' + esc(p.num) + ' · ' + esc(p.pos) + (sl ? ' · ' + esc(sl) : '') + (on('bat') && bat != null ? ' · <span class="' + (bat < 25 ? 'c-red' : '') + '">' + ico('bateria', 12) + ' ' + bat + '%</span>' : '') + '</div></div><button class="link" data-editp="' + p.id + '">Editar</button></div>';
  if (ses && ses.players[p.id]) {
    const sec = ses === db.live ? liveSec() : ses.durSec;
    const m = metrics(p, ses, sec);
    h += '<h3 class="row acc" style="gap:6px;margin-top:10px">' + ico('calendario', 18) + '<span style="color:var(--tx)">' + (ses === db.live ? 'Datos de hoy · minuto ' + Math.floor(sec / 60) : 'Datos de la sesión · ' + dlong(ses.start)) + '</span></h3>';
    // Índice AeroMetric (compacto) + cómo se siente
    if (on('ia') || on('feel')) {
      h += '<div class="iapair' + (on('ia') && on('feel') ? '' : ' one') + '">';
      if (on('ia')) h += '<div class="iamini' + (m.iaSt.k === 'red' ? ' alert' : '') + '"><div class="k">Índice AeroMetric</div><div class="row" style="gap:8px;margin:4px 0 2px">' + iaBadge(m, 'md') + '<div style="min-width:0"><div class="tiny c-' + m.iaSt.k + '" style="font-weight:700">' + (m.ia10 == null ? 'Sin referencia' : m.iaSt.t) + '</div><div class="tiny muted">de 0 a 12 · 10 = habitual</div></div></div>' + barHtml(m.off ? null : m.ia, m.iaSt.k) + '<div class="tiny muted" style="margin-top:3px">Cantidad ' + (m.icr == null ? '—' : fmt(m.icr) + '%') + ' × Altura ' + (m.qual == null ? '—' : fmt(m.qual) + '%') + '</div>' + calcLink('ia', p.id) + '</div>';
      if (on('feel')) {
        h += '<div class="iamini"><div class="k">¿Cómo se siente hoy?</div><div class="row" style="gap:6px;margin:4px 0 2px"><span class="fbig c-' + FEEL_COL(m.feel) + '">' + (m.feel == null ? '—' : m.feel) + '</span><span class="tiny muted">de 1 a 10<br>1 cansado · 10 muy bien</span></div>';
        if (ses === db.live) h += feelPicker(p.id, m.feel, true);
        else h += '<div class="tiny muted">' + (m.feel == null ? 'No se anotó en esta sesión.' : 'Respondió al ponerse el peto.') + '</div>';
        h += calcLink('feel', p.id) + '</div>';
      }
      h += '</div>';
      if (on('ia') && on('feel') && m.feel != null && m.ia10 != null) { const dif = m.ia10 - m.feel; h += '<div class="cmpmini"><span>Diferencia entre el Índice y cómo se siente: <b>' + (dif > 0.05 ? '+' : dif < -0.05 ? '−' : '') + f1(Math.abs(dif)) + '</b></span><span class="tiny muted">' + (Math.abs(dif) <= 1.5 ? 'Van parecidos.' : dif > 0 ? 'Lleva más trabajo de salto del que dice sentir.' : 'Lleva menos trabajo de salto del que dice sentir.') + ' Es solo una comparación.</span></div>'; }
    }
    const tiles = [];
    if (on('carga')) tiles.push('<div class="dt' + (m.st.k === 'red' ? ' alert' : '') + '"><div class="k">Carga</div><div class="v c-' + m.st.k + '">' + (m.icr == null ? '—' : fmt(m.icr) + '%') + '</div>' + barHtml(m.icr, m.st.k) + '<div class="d" style="margin-top:3px">' + (m.off ? 'sin señal del sensor' : m.ref.ok ? 'de lo habitual (' + fmt(m.ref.ch) + ')' : 'sin ref.: ' + m.ref.n + ' de 3 sesiones') + '</div>' + calcLink('carga', p.id) + '</div>');
    if (on('n')) tiles.push('<div class="dt"><div class="k">Saltos</div><div class="v">' + m.n + '</div><div class="d">en la sesión</div></div>');
    if (on('vs')) tiles.push('<div class="dt"><div class="k">% vs habitual</div><div class="v">' + sgn(m.vs, '%') + '</div><div class="d">' + (m.curve != null ? 'suele llevar ' + fmt(m.curve) + ' a esta hora' : 'sin referencia') + '</div>' + calcLink('vs', p.id) + '</div>');
    if (on('pmax')) tiles.push('<div class="dt"><div class="k">% salto máx.</div><div class="v">' + (m.pmax == null ? '—' : fmt(m.pmax) + '%') + '</div><div class="d">' + (m.maxT == null ? 'sin saltos' : !bestOf(p.id, ses.start) ? fmt(m.maxT) + ' cm · sin registro previo' : fmt(m.maxT) + ' de ' + fmt(m.best) + ' cm') + '</div>' + calcLink('pmax', p.id) + '</div>');
    if (on('l10')) tiles.push('<div class="dt' + (m.drop ? ' alert' : '') + '"><div class="k">Últ. 10 saltos</div><div class="v c-' + difCol(m.dl10) + '">' + (m.dl10 == null ? '—' : sgn(m.dl10, ' cm')) + '</div><div class="d">' + (m.l10 == null ? 'sin saltos' : fmt(m.l10) + ' cm' + (m.ref.hab != null ? ' · habitual ' + fmt(m.ref.hab) + ' cm' : '')) + '</div>' + calcLink('l10', p.id) + '</div>');
    if (on('avg')) tiles.push('<div class="dt"><div class="k">Altura prom.</div><div class="v">' + (m.avgH == null ? '—' : fmt(m.avgH) + ' cm') + '</div><div class="d">todos los saltos de hoy</div>' + calcLink('avg', p.id) + '</div>');
    if (tiles.length) h += '<div class="tiles3 sm">' + tiles.join('') + '</div>';
    const hasHist = m.ref.n || pastSessions(p, ses).length;
    if (on('ia') || on('feel')) h += chartIA(p, ses, m);
    if (on('carga')) h += chartCum(m, ses, sec);
    if (on('l10')) h += chartHeightLine(m);
    if (on('carga') && hasHist) h += chartLoad(p, ses, m);
    if (on('l10')) h += chartAllToday(m);
    if (on('avg') && hasHist) h += chartAvgH(p, ses, m);
  } else h += '<p class="muted">' + (db.live ? 'Este jugador no está en la sesión en curso.' : 'No hay una sesión en curso.') + '</p>';
  h += '<div class="group">' + rowItem('Sensor de hoy: ' + (sl ? esc(sl) : 'sin sensor'), 'Se puede cambiar por cualquier sensor libre', 'Cambiar', 'data-editp="' + p.id + '"', 'sensor') + '</div>';
  h += '<h3 class="row acc" style="gap:6px">' + ico('calendario', 18) + '<span style="color:var(--tx)">Historial del jugador</span></h3>';
  const hist = db.sessions.filter(s => s.players[p.id]).sort((a, b) => b.start - a.start);
  if (!hist.length) h += '<p class="muted small">Todavía no tiene sesiones guardadas.</p>';
  else {
    const hc = [['ia', 'Índice', mm => iaBadge(mm, 'sm')], ['carga', 'Carga', mm => '<span class="scarga c-' + mm.st.k + '"><i class="dot bg-' + mm.st.k + '"></i>' + (mm.icr == null ? '—' : fmt(mm.icr) + '%') + '</span>'], ['n', 'Saltos', mm => mm.n], ['avg', 'Altura', mm => mm.avgH == null ? '—' : fmt(mm.avgH) + '<small class="muted">&nbsp;cm</small>'], ['feel', 'Se sintió', mm => mm.feel == null ? '—' : '<b class="c-' + FEEL_COL(mm.feel) + '">' + mm.feel + '</b><small class="muted">/10</small>']].filter(c => on(c[0]));
    const tpl = 'grid-template-columns:minmax(0,1fr)' + hc.map(c => ' var(--w' + c[0] + ')').join('');
    h += '<div class="group"><div class="srow shead" style="' + tpl + '"><span>Fecha</span>' + hc.map(c => '<span>' + c[1] + '</span>').join('') + '</div>' +
      hist.slice(0, 12).map(s => { const mm = metrics(p, s, s.durSec); return '<div class="srow" style="' + tpl + '" data-go="sesdet" data-ses="' + s.id + '"><span><b>' + dstr(s.start) + '</b><small>' + typeTx(s.type) + ' · ' + dur(s.durSec) + '</small></span>' + hc.map(c => '<span>' + c[2](mm) + '</span>').join('') + '</div>'; }).join('') + '</div>';
  }
  const r0 = refFor(p.id, 'entrenamiento', Date.now() + 1);
  h += '<p class="muted small">' + (r0.ok ? 'Habitual en entrenamiento: ' + fmt(r0.ch) + ' saltos de ' + fmt(r0.hab) + ' cm en promedio (últimas ' + r0.n + ' sesiones).' : 'Sin carga habitual todavía: se calcula desde su 3ª sesión de entrenamiento.') + ' Estos datos pertenecen al jugador: si mañana usa otro sensor, su historial sigue aquí.</p>';
  h += label('Ficha personal') + infoGroup([['Nombre', fullName(p) || '—'], ['Número', '#' + p.num], ['Posición', p.pos], ['Estatura', p.est ? p.est + ' cm' : '—'], ['Alcance de ataque', p.alc ? p.alc + ' cm' : '—'], ['Sensor', sl || 'Sin sensor']]);
  h += '<button class="btn" data-editp="' + p.id + '">Editar ficha</button>';
  return h;
}

// ---------- Gráfico 1: Índice AeroMetric y cómo se siente (0 a 12) ----------
function chartIA(p, ses, m) {
  const W = 340, H = 180, L0 = 26, R0 = 10, T0 = 12, B0 = 24;
  const items = pastSessions(p, ses).filter(s => s.type === ses.type).map(s => { const mm = metrics(p, s, s.durSec); return { lb: dstr(s.start), ia: mm.ia10, f: mm.feel }; });
  items.push({ lb: ses === db.live ? 'Hoy' : dstr(ses.start), ia: m.ia10, f: m.feel, now: true });
  const n = items.length; const X = i => L0 + 14 + i * (W - L0 - R0 - 28) / Math.max(n - 1, 1), Y = v => T0 + (12 - v) / 12 * (H - T0 - B0);
  let g = '';
  for (const v of [0, 4, 8, 10, 12]) g += '<line x1="' + L0 + '" x2="' + (W - R0) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="' + (v === 10 ? CV('--tx2') : CV('--line')) + '"' + (v === 10 ? ' stroke-dasharray="4 3"' : '') + '/><text x="' + (L0 - 4) + '" y="' + (Y(v) + 4) + '" font-size="10" text-anchor="end" fill="' + CV('--tx2') + '">' + v + '</text>';
  const line = (k, col, dash) => { const pts = items.map((it, i) => it[k] != null ? [X(i), Y(it[k])] : null).filter(Boolean); return pts.length > 1 ? '<path d="' + pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ') + '" fill="none" stroke="' + col + '" stroke-width="2.5"' + (dash ? ' stroke-dasharray="6 4"' : '') + '/>' : ''; };
  const cIA = CV('--purple'), cF = '#F28C28';
  if (on('ia')) g += line('ia', cIA);
  if (on('feel')) g += line('f', cF, true);
  items.forEach((it, i) => {
    if (on('ia') && it.ia != null) g += '<circle cx="' + X(i) + '" cy="' + Y(it.ia) + '" r="' + (it.now ? 6 : 4) + '" fill="' + cIA + '"/>' + (it.now ? '<text x="' + X(i) + '" y="' + (Y(it.ia) - 10) + '" font-size="11" font-weight="700" text-anchor="middle" fill="' + cIA + '">' + f1(it.ia) + '</text>' : '');
    if (on('feel') && it.f != null) g += '<rect x="' + (X(i) - 4) + '" y="' + (Y(it.f) - 4) + '" width="8" height="8" rx="2" fill="' + cF + '"/>' + (it.now ? '<text x="' + (X(i) + 10) + '" y="' + (Y(it.f) + 4) + '" font-size="11" font-weight="700" fill="' + cF + '">' + it.f + '</text>' : '');
    g += xlab(X(i), H + 6, it);
  });
  const sentence = (m.ia10 == null ? 'Aún no hay Índice para hoy.' : 'Índice de hoy: <b>' + f1(m.ia10) + '</b>.') + (m.feel != null ? ' Se siente <b>' + m.feel + '</b>.' : ' Aún no anota cómo se siente.') + ' La línea punteada gris marca 10, una sesión habitual completa.';
  return chartBox('ia', 'carga', 'Índice AeroMetric y cómo se siente', sentence, '<svg viewBox="0 0 ' + W + ' ' + H + '">' + g + '</svg>', (on('ia') ? SW(cIA, false, 'Índice AeroMetric (0 a 12)') : '') + (on('feel') ? SW(cF, true, 'Cómo se siente (1 a 10)') : ''));
}
function chartHeightLine(m) {
  const W = 340, H = 160, L0 = 34, R0 = 40, T0 = 8, B0 = 22;
  const vals = m.jumps.map(j => j[1]); const n = vals.length;
  if (n < 2) return chartBox('alt', 'altura', 'Altura de los saltos en la sesión', 'Aún no hay saltos suficientes en esta sesión.', '', '');
  const base = m.ref.hab != null ? m.ref.hab : mean(vals.slice(0, 10));
  const lo = Math.floor((Math.min(...vals, base) - 3) / 5) * 5, hi = Math.ceil((Math.max(...vals, base) + 3) / 5) * 5;
  const X = i => L0 + i / (n - 1) * (W - L0 - R0), Y = v => T0 + (hi - v) / (hi - lo) * (H - T0 - B0);
  let g = '';
  for (let v = lo; v <= hi; v += 5) g += '<line x1="' + L0 + '" x2="' + (W - R0) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="' + CV('--line') + '"/><text x="' + (L0 - 4) + '" y="' + (Y(v) + 4) + '" font-size="10" text-anchor="end" fill="' + CV('--tx2') + '">' + v + '</text>';
  for (const k of [1, Math.round(n / 2), n]) g += '<text x="' + X(k - 1) + '" y="' + (H - 6) + '" font-size="10" text-anchor="middle" fill="' + CV('--tx2') + '">salto ' + k + '</text>';
  const path = a => a.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ');
  g += '<path d="' + path(vals.map((v, i) => [X(i), Y(v)])) + '" fill="none" stroke="' + CV('--purple') + '" stroke-width="1.2" opacity=".35"/>';
  const ma = vals.map((v, i) => { const a = vals.slice(Math.max(0, i - 4), i + 1); return [X(i), Y(mean(a))]; });
  g += '<path d="' + path(ma) + '" fill="none" stroke="' + CV(m.drop ? '--red' : '--purple') + '" stroke-width="3" stroke-linejoin="round"/>';
  if (m.ref.hab != null) g += '<line x1="' + L0 + '" x2="' + (W - R0) + '" y1="' + Y(m.ref.hab) + '" y2="' + Y(m.ref.hab) + '" stroke="' + CV('--tx') + '" stroke-width="2" stroke-dasharray="5 4"/>';
  const lastAvg = m.l10 != null ? m.l10 : mean(vals.slice(-10)); const dif = lastAvg - base;
  const bx = W - R0 + 6, y1 = Y(base), y2 = Y(lastAvg), col = CV(m.drop ? '--red' : '--tx2');
  g += '<rect x="' + bx + '" y="' + Math.min(y1, y2) + '" width="2.5" height="' + Math.max(2, Math.abs(y2 - y1)) + '" fill="' + col + '"/><text x="' + (bx + 6) + '" y="' + ((y1 + y2) / 2 + 4) + '" font-size="10" fill="' + col + '">' + sgn(dif) + '</text>';
  const sentence = 'Últimos 10 saltos: ' + fmt(lastAvg) + ' cm' + (m.ref.hab != null ? ', ' + (Math.abs(dif) < 0.5 ? 'igual a' : fmt(Math.abs(dif)) + ' cm ' + (dif < 0 ? 'menos que' : 'más que')) + ' su altura habitual (' + fmt(m.ref.hab) + ' cm).' : ', frente a sus primeros 10 saltos de hoy.');
  return chartBox('alt', 'altura', 'Altura de los saltos en la sesión', sentence, '<svg viewBox="0 0 ' + W + ' ' + H + '">' + g + '</svg>', SW(CV('--purple'), false, 'Tendencia (promedio de 5 saltos)') + '<span><span class="sw" style="border-color:' + CV('--purple') + ';opacity:.4;border-top-width:2px"></span>Cada salto</span>' + (m.ref.hab != null ? SW(CV('--tx'), true, 'Altura habitual') : ''));
}
// ---------- Gráfico 5: altura de todos sus saltos de hoy (barras con su promedio) ----------
function chartAllToday(m) {
  const W = 340, H = 160, L0 = 36, R0 = 34; const js = m.jumps.slice(-20);
  if (!js.length) return '';
  const vals = js.map(j => j[1]), avg = mean(m.jumps.map(j => j[1]));
  const lo = Math.floor((Math.min(...vals, avg) - 8) / 5) * 5, hi = Math.ceil((Math.max(...vals, avg) + 4) / 5) * 5;
  const Y = v => 6 + (hi - v) / (hi - lo) * (H - 16); const bw = (W - L0 - R0) / Math.max(vals.length, 10);
  let g = '';
  for (let v = lo; v <= hi; v += 5) g += '<line x1="' + L0 + '" x2="' + (W - R0) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="' + CV('--line') + '"/><text x="' + (W - R0 + 4) + '" y="' + (Y(v) + 4) + '" font-size="10" fill="' + CV('--tx2') + '">' + v + ' cm</text>';
  vals.forEach((v, i) => { g += '<rect x="' + (L0 + i * bw + 2).toFixed(1) + '" y="' + Y(v).toFixed(1) + '" width="' + Math.max(bw - 4, 2).toFixed(1) + '" height="' + (Y(lo) - Y(v)).toFixed(1) + '" rx="3" fill="' + CV('--purple') + '" opacity=".4"/>'; });
  g += '<rect x="' + (L0 - 6) + '" y="' + (Y(avg) - 2) + '" width="' + (W - L0 - R0 + 6) + '" height="4" rx="2" fill="' + CV('--purple') + '" stroke="' + CV('--card') + '" stroke-width="1.5"/>';
  g += '<text x="2" y="' + (Y(avg) - 8) + '" font-size="9" fill="' + CV('--tx2') + '">Prom.</text><text x="2" y="' + (Y(avg) + 14) + '" font-size="10" font-weight="700" fill="' + CV('--purpleTx') + '">' + fmt(avg) + ' cm</text>';
  return chartBox('todos', 'altura', 'Altura de todos sus saltos de hoy', 'Altura promedio de hoy: ' + fmt(avg) + ' cm' + (m.jumps.length > 20 ? ' (se ven los últimos 20 saltos).' : '.'), '<svg viewBox="0 0 ' + W + ' ' + H + '">' + g + '</svg>', '<span><i class="ldot sq" style="background:' + CV('--purple') + ';opacity:.4"></i>Cada salto</span>' + SW(CV('--purple'), false, 'Promedio de hoy'));
}

// ======================= 8. Ajustes (menú + pantallas) =======================
function vAjustes() {
  const t = team(), st = S();
  const shown = DATA.filter(d => on(d[0])).length;
  const con = db.sensors.filter(sensorConnected).length;
  let h = head('Ajustes');
  h += label('General') + '<div class="group">' +
    rowItem('Apariencia', (st.theme === 'oscuro' ? 'Modo oscuro' : 'Modo claro') + ' · saludo «Hola, ' + esc(st.coach) + '»', null, 'data-ajx="apariencia"', 'ajustes') +
    rowItem('Equipo y jugadores', esc(t.name) + ' · ' + t.players.length + ' jugadores', null, 'data-ajx="equipo"', 'jugadores') + '</div>';
  h += label('Lo que ves') + '<div class="group">' +
    rowItem('Datos que se ven', shown + ' de ' + DATA.length + ' datos activos · se aplica a En vivo, fichas y resúmenes', null, 'data-ajx="datos"', 'grafico') +
    rowItem('Pantalla En vivo', 'Vista ' + st.defView + ' · ordenada por ' + st.defSort, null, 'data-ajx="envivo"', 'vivo') +
    rowItem('Alertas', 'Umbral ' + st.threshold + ' % · ' + [st.alertCarga !== false ? 'carga' : null, st.alertAltura !== false ? 'altura' : null].filter(Boolean).join(' y ') + (st.vibrate ? ' · vibración' : ''), null, 'data-ajx="alertas"', 'info') + '</div>';
  h += label('Sensores') + '<div class="group">' + rowItem('Dispositivos', con + ' de ' + db.sensors.length + ' conectados · asignar a jugadores', null, 'data-go="dispositivos"', 'sensor') + rowItem('Buscar dispositivos', 'Agregar un sensor nuevo', null, 'data-go="buscar"', 'bt') +
    '<div class="ritem static"><div class="rtx"><b>Altura mínima del salto</b><span>Los saltos más bajos no se cuentan (evita amortiguaciones y pasos)</span></div><span class="sel"><select data-ch="minH">' + [0, 5, 7.5, 10, 15].map(v => '<option value="' + v + '"' + (minH() === v ? ' selected' : '') + '>' + (v === 0 ? 'Sin mínimo' : String(v).replace('.', ',') + ' cm') + '</option>').join('') + '</select></span></div>' +
    '<div class="ritem static"><div class="rtx"><b>Cálculo de la altura</b><span>Tiempo de vuelo, o también la velocidad de despegue (sensor v5)</span></div><span class="sel"><select data-ch="hMode">' + [['vuelo', 'Solo tiempo de vuelo'], ['prom', 'Promedio de ambos'], ['verif', 'Promedio y descarta si no coinciden']].map(o => '<option value="' + o[0] + '"' + (hMode() === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></span></div></div>' +
    label('Sonidos del sensor') + '<div class="group">' + toggleRow('Sonidos del sensor', 'Al conectar, desconectar, reconectar, batería baja (15 %) y carga completa', S().sndSensor !== false, 'data-chk="sndSensor"') + toggleRow('Sonido en cada salto', 'Un pitido corto cada vez que llega un salto', S().sndJump !== false, 'data-chk="sndJump"') + rowItem('Probar sonidos', 'Toca para escuchar el de conexión', null, 'data-a="testSnd"', 'bt') + '</div>';
  h += label('Datos') + '<div class="group">' + rowItem('Exportar y respaldo', 'CSV para el preparador físico · copia de seguridad', null, 'data-ajx="respaldo"', 'calendario') +
    rowItem('Pruebas con usuarios', 'Escenarios 1, 2 y 3 · modo demostración · pausa', null, 'data-ajx="pruebas"', 'jugadores') + '</div>';
  h += label('Información') + '<div class="group">' + rowItem('Acerca de AeroMetric', 'Qué es y cómo se calculan los datos', null, 'data-ajx="acerca"', 'info') + '</div>';
  return h;
}
function vAjx() {
  const sec = route.arg.sec, st = S(), t = team();
  const back = backLink('Ajustes');
  if (sec === 'apariencia') {
    return back + head('Apariencia') + label('Tema') + '<div class="seg big"><button data-settheme="oscuro" class="' + (st.theme === 'oscuro' ? 'on' : '') + '">☾ Oscuro</button><button data-settheme="claro" class="' + (st.theme === 'claro' ? 'on' : '') + '">☀ Claro</button></div>' +
      '<p class="muted small">El modo oscuro gasta menos batería y cansa menos la vista en gimnasios con poca luz; el claro se lee mejor al aire libre.</p>' +
      '<div class="field"><label>Cómo te saluda la app</label><input data-in="coach" value="' + esc(st.coach) + '"></div>' + '<div class="card small muted">Vista previa: <b style="color:var(--tx)">Hola, ' + esc(st.coach) + '</b></div>';
  }
  if (sec === 'equipo') {
    return back + head('Equipo y jugadores') + '<div class="tcard" data-editteam="' + t.id + '">' + teamPhoto(t, 56) + '<div class="rtx"><b>' + esc(t.name) + '</b><span>' + esc([t.inst, t.cat, t.sport].filter(Boolean).join(' · ')) + '</span></div><span class="chip">Editar</span></div>' +
      '<div class="group">' + rowItem('Jugadores y fichas', 'Nombre, foto, posición, estatura y sensor', t.players.length, 'data-plantel="' + t.id + '"', 'jugadores') + rowItem('+ Agregar jugador', 'Crear una ficha nueva', null, 'data-newp="' + t.id + '"', 'jugadores') + rowItem('Cambiar de equipo', db.teams.length + ' equipos en este teléfono', null, 'data-tab="inicio"', 'inicio') + rowItem('+ Agregar equipo', 'Otro plantel, colegio o club', null, 'data-a="newTeam"', 'inicio') + '</div>';
  }
  if (sec === 'datos') {
    let h = back + head('Datos que se ven') + '<p class="muted small">Elige qué datos quieres ver. Un dato apagado desaparece de <b>todas</b> las pantallas: la lista y las tarjetas de En vivo, la ficha de cada jugador con sus gráficos, el resumen y el historial. Los datos se siguen registrando y vuelven a aparecer al encenderlo.</p>';
    h += '<div class="group">' + DATA.map(d => '<div class="ritem"><div class="rtx" data-ajx="dato" data-k="' + d[0] + '" style="cursor:pointer"><b>' + d[1] + (d[0] === 'ia' ? ' <span class="badge ok">nuevo</span>' : '') + '</b><span>' + d[2] + '</span></div><input type="checkbox" class="sw" data-col="' + d[0] + '"' + (on(d[0]) ? ' checked' : '') + '><span class="chev" data-ajx="dato" data-k="' + d[0] + '" style="cursor:pointer">›</span></div>').join('') + '</div>';
    h += '<div class="grid2"><button class="btn ghost sm" data-a="colsAll">Mostrar todos</button><button class="btn ghost sm" data-a="colsMin">Solo lo esencial</button></div><p class="muted tiny">«Solo lo esencial» deja el Índice, cómo se siente, la carga, los saltos y la altura de los últimos 10 saltos.</p>';
    return h;
  }
  if (sec === 'dato') {
    const d = DATA.find(x => x[0] === route.arg.k); if (!d) return vAjustes();
    let h = backLink('Datos que se ven') + head(d[1]);
    h += '<div class="group">' + toggleRow('Mostrar «' + d[1] + '»', on(d[0]) ? 'Visible en todas las pantallas' : 'Oculto en todas las pantallas', on(d[0]), 'data-col="' + d[0] + '"') + '</div>';
    h += label('Qué es') + '<div class="card">' + d[2] + '</div>';
    h += label('Dónde aparece') + '<div class="card small">' + d[3] + '.</div>';
    const ex = { ia: 'Índice = (suma de alturas de hoy) ÷ (carga habitual × altura habitual) × 10, con tope 12.<br>Ejemplo: 64 saltos de 50 cm = 3.200 cm; su habitual es 74 saltos de 50 cm = 3.700 cm → 3.200 ÷ 3.700 × 10 = 8,6.<br>10 = una sesión habitual completa.', feel: 'Respuesta del jugador de 1 (muy cansado) a 10 (muy bien). Se anota en «¿Cómo se sienten hoy?» o en su ficha.', carga: 'Carga = saltos de hoy ÷ carga habitual × 100.<br>Ejemplo: 84 ÷ 69 × 100 = 122 %.', pmax: '% salto máx. = salto más alto de hoy ÷ mejor salto registrado × 100.', vs: '% vs habitual = (saltos de hoy − saltos que suele llevar a este minuto) ÷ saltos que suele llevar × 100.', n: 'Cantidad de saltos válidos: vuelo entre 0,15 y 1,00 s.', l10: 'Promedio de los últimos 10 saltos. En rojo si baja un 10 % o más de su altura habitual.', avg: 'Promedio de la altura de todos los saltos de la sesión.', bat: 'Porcentaje que informa el sensor cada 30 segundos.' }[d[0]];
    h += label('Cómo se calcula') + '<div class="card small">' + ex + '</div>';
    if (d[0] === 'carga') h += '<p class="muted small">Colores: verde hasta 90 %, amarillo hasta el umbral (' + st.threshold + ' %) y rojo sobre el umbral. No indican cansancio ni lesión.</p>';
    if (d[0] === 'ia') h += '<p class="muted small">Colores: verde hasta 9, amarillo hasta ' + f1(st.threshold / 10) + ' y rojo sobre ' + f1(st.threshold / 10) + '. No indica cansancio ni lesión.</p>';
    return h;
  }
  if (sec === 'envivo') {
    const sorts = SORTS.filter(s => ({ 'Índice': on('ia'), Carga: on('carga'), Saltos: on('n'), '% salto máx.': on('pmax'), 'Últ. 10 saltos': on('l10') })[s] !== false);
    return back + head('Pantalla En vivo') + label('Vista al abrir la app') + '<div class="seg big">' + ['Lista', 'Íconos'].map(v => '<button data-defview="' + v + '" class="' + (st.defView === v ? 'on' : '') + '">' + (v === 'Lista' ? '☰ Lista' : '▦ Íconos') + '</button>').join('') + '</div>' +
      '<p class="muted small">La lista muestra a todo el plantel en filas para comparar de un vistazo; los íconos, una tarjeta por jugador. Durante la sesión puedes cambiarla con el menú «Vista».</p>' +
      label('Orden al abrir la app') + '<div class="group">' + sorts.map(s => '<label class="ritem"><div class="rtx"><b>' + s + '</b><span>' + ({ 'Índice': 'De mayor a menor Índice AeroMetric', Carga: 'De mayor a menor carga', Nombre: 'Por apellido, de la A a la Z', Saltos: 'De más a menos saltos', '% salto máx.': 'De mayor a menor % de salto máximo', 'Últ. 10 saltos': 'Primero los que más bajaron su altura' })[s] + '</span></div><input type="radio" name="defsort" data-defsort="' + s + '"' + (st.defSort === s ? ' checked' : '') + '></label>').join('') + '</div>' +
      label('Datos de cada jugador') + '<div class="group">' + rowItem('Datos que se ven', 'Elige las columnas de la lista y los datos de las tarjetas', null, 'data-ajx="datos"', 'grafico') + '</div>';
  }
  if (sec === 'alertas') {
    return back + head('Alertas') + '<div class="group"><div class="ritem static"><div class="rtx"><b>Umbral de alerta</b><span>Rojo y aviso cuando un jugador supera</span></div><span class="sel"><select data-ch="threshold">' + [100, 110, 120].map(v => '<option value="' + v + '"' + (st.threshold === v ? ' selected' : '') + '>' + v + ' %' + (v === 110 ? ' (recomendado)' : '') + '</option>').join('') + '</select></span></div></div>' +
      '<p class="muted small">Verde hasta 90 %, amarillo hasta el umbral y rojo sobre el umbral. Se aplica al Índice AeroMetric y a la carga.</p>' +
      label('Avisos durante la sesión') + '<div class="group">' + toggleRow('Aviso de carga', 'Cuando la carga de un jugador supera el umbral', st.alertCarga !== false, 'data-chk="alertCarga"') + toggleRow('Aviso de altura', 'Cuando sus últimos 10 saltos bajan un 10 % o más de su altura habitual', st.alertAltura !== false, 'data-chk="alertAltura"') + toggleRow('Vibración', 'El teléfono vibra al aparecer un aviso', st.vibrate, 'data-chk="vibrate"') + '</div>' +
      '<p class="muted small">Cada aviso aparece una sola vez por jugador y sesión. La decisión siempre es del entrenador.</p>';
  }
  if (sec === 'respaldo') {
    return back + head('Exportar y respaldo') + '<p class="muted small">Todo se guarda en este teléfono, sin internet.</p>' + label('Exportar para el preparador físico') + '<div class="group">' + rowItem('CSV · resumen', 'Una fila por jugador y sesión, con Índice, carga y alturas', null, 'data-a="csvAll"') + rowItem('CSV · cada salto', 'Con el tiempo de vuelo, para la prueba técnica', null, 'data-a="csvJumps"') + '</div>' +
      label('Copia de seguridad') + '<div class="group">' + rowItem('Guardar respaldo', 'Archivo con todos los equipos, fotos y sesiones', null, 'data-a="backup"') + rowItem('Cargar respaldo', 'Reemplaza los datos de este teléfono', null, 'data-a="restore"') + '</div>' +
      label('Zona peligrosa') + '<div class="group">' + rowItem('<span class="c-red">Borrar todos los datos</span>', 'Equipos, jugadores y sesiones de este teléfono', null, 'data-a="wipe"') + '</div>';
  }
  if (sec === 'pruebas') {
    return back + head('Pruebas con usuarios') + '<div class="group">' + rowItem('Cargar escenario de prueba', 'Sesión de ejemplo o escenarios de comprensión, como en Figma', null, 'data-a="scenarios"') + toggleRow('Pausar la sesión en vivo', 'Los datos quedan fijos para comparar respuestas', !!(db.live && db.live.pausedAt), 'data-a2="pause"' + (db.live ? '' : ' disabled')) + '</div>' +
      label('Modo demostración') + '<div class="group">' + toggleRow('Simular sensores', 'Para mostrar la app sin sensores', st.demo, 'data-chk="demo"') + '<div class="ritem static"><div class="rtx"><b>Velocidad</b><span>Cuánto más rápido corre el tiempo</span></div><span class="sel"><select data-ch="demoSpeed">' + [1, 10, 30].map(v => '<option value="' + v + '"' + (st.demoSpeed === v ? ' selected' : '') + '>x' + v + '</option>').join('') + '</select></span></div></div>' +
      '<div class="group">' + rowItem('Mostrar guía de inicio', 'Aparece en la pantalla Sesión', null, 'data-a="guide"') + '</div>';
  }
  if (sec === 'acerca') {
    return back + '<div style="text-align:center;margin:18px 0 6px"><div class="logochip">' + LOGO + '</div><h1 style="margin:12px 0 2px">AeroMetric</h1><div class="muted">Monitoreo del salto para cuerpos técnicos</div></div>' +
      '<div class="card">Aplicación para que entrenadores de vóleibol monitoreen los saltos y la carga de cada jugador en entrenamientos y partidos, con un sensor inercial en el peto.</div>' +
      label('Cómo se calculan los datos') + '<div class="group">' + DATA.filter(d => d[0] !== 'bat').map(d => rowItem(d[1], d[2], null, 'data-ajx="dato" data-k="' + d[0] + '"')).join('') + '</div>' +
      '<div class="group"><div class="ritem static"><div class="rtx"><b>Unidades</b><span>Altura de salto</span></div><span class="rright">cm</span></div></div>' +
      '<p class="muted small">Memoria de titulación, Ingeniería en Diseño de Productos, USM. Los datos se guardan solo en este teléfono. Los colores y el Índice no indican cansancio ni lesión; la decisión siempre es del entrenador.</p>';
  }
  return vAjustes();
}

// ======================= 6. Resumen, guardar y confirmación =======================
function vResumen() {
  const L = db.live; if (!L) return vSesion();
  const t = liveTeam();
  let h = head('Resumen') + '<p class="muted" style="margin-top:-4px">' + esc(t.name) + ' · ' + typeTx(L.type) + ' · ' + dur(liveSec()) + '</p>';
  h += summaryHtml(L, liveSec(), t);
  h += '<div class="grid2"><button class="btn ghost" data-a="csvLive">Exportar CSV</button><button class="btn ghost" data-a="print">Exportar PDF</button></div>';
  h += '<button class="btn" data-go="guardar">Guardar sesión</button><button class="btn ghost" data-a="resume">← Volver a la sesión</button>';
  return h;
}
function vGuardar() {
  const L = db.live; if (!L) return vSesion();
  const t = liveTeam(); const total = t.players.reduce((a, p) => a + (L.players[p.id] ? L.players[p.id].jumps.length : 0), 0);
  let h = backLink('Resumen') + head('Guardar sesión');
  h += '<p class="muted">' + esc(t.name) + ' · ' + typeTx(L.type) + ' · ' + dur(liveSec()) + ' · ' + total + ' saltos</p>';
  h += '<div class="field"><label>Nombre de la sesión</label><input id="s-name" value="' + esc(typeTx(L.type) + ' de hoy') + '"></div>';
  h += '<div class="field"><label>Notas</label><textarea id="s-notes" rows="3" placeholder="Ej.: bloque de ataque al final."></textarea></div>';
  h += '<div class="group">' + toggleRow('Guardar en este teléfono', 'Disponible sin conexión', true, 'disabled') + toggleRow('Descargar CSV al guardar', 'Para el preparador físico', false, 'id="s-csv"') + '</div>';
  h += '<p class="muted small">Cada dato se guarda en la ficha del jugador, no en el sensor.</p>';
  h += '<button class="btn" data-a="saveSes">Guardar sesión</button><button class="btn ghost red" data-a="discard">Descartar sesión</button>';
  return h;
}
function vGuardada() {
  const s = db.sessions.find(x => x.id === route.arg.ses); if (!s) return vSesion();
  const t = db.teams.find(x => x.id === s.teamId) || team();
  const ms = t.players.filter(p => s.players[p.id]).map(p => metrics(p, s, s.durSec));
  return '<div class="okscreen"><svg width="84" height="84" viewBox="0 0 84 84"><circle cx="42" cy="42" r="40" fill="var(--green)"/><path d="M25 43l11 11 23-25" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><h1>Sesión guardada</h1><p class="muted">Los datos quedaron en la ficha de cada jugador, en este teléfono.</p>' +
    '<div class="kpis"><div class="kpi"><b>' + ms.reduce((a, m) => a + m.n, 0) + '</b><span>saltos</span></div><div class="kpi"><b>' + ms.length + '</b><span>jugadores</span></div><div class="kpi"><b class="c-red">' + ms.filter(m => m.st.k === 'red').length + '</b><span>más que lo habitual</span></div></div>' +
    '<button class="btn ghost" data-go="sesdet" data-ses="' + s.id + '">Ver en historial</button><button class="btn" data-tab="sesion">Nueva sesión</button></div>';
}

// ======================= 7. Historial =======================
function vHistorial() {
  const t = team(); const tab = route.arg.tab || 'ses';
  const list = db.sessions.filter(s => s.teamId === t.id).sort((a, b) => b.start - a.start);
  let h = head('Historial', list.length + ' sesiones');
  h += '<p class="muted small">' + esc(t.name) + '. Toca una sesión para ver el resumen de todos los jugadores. Para ver a un jugador en el tiempo, abre su ficha.</p>';
  h += '<div class="group">' + rowItem('Ver por jugador', 'Fichas con el historial de cada uno', null, 'data-plantel="' + t.id + '"', 'jugadores') + '</div>';
  h += '<div class="seg" style="margin:6px 0 12px"><button data-htab="ses" class="' + (tab === 'ses' ? 'on' : '') + '">Sesiones</button><button data-htab="sem" class="' + (tab === 'sem' ? 'on' : '') + '">Semana a semana</button></div>';
  if (!list.length) return h + '<div class="empty">Todavía no hay sesiones guardadas.</div>';
  if (tab === 'ses') {
    for (const s of list) {
      const ms = t.players.filter(p => s.players[p.id]).map(p => metrics(p, s, s.durSec)); const over = ms.filter(m => m.st.k === 'red');
      const noref = !ms.some(m => m.icr != null); const d = distBar(ms);
      h += '<div class="card click" data-go="sesdet" data-ses="' + s.id + '"><div class="between"><b class="row" style="gap:8px"><span class="acc">' + ico('calendario', 18) + '</span>' + dlong(s.start) + '</b><span class="chev">›</span></div><div class="muted small" style="margin:4px 0 8px">' + esc(s.name ? s.name + ' · ' : '') + typeTx(s.type) + ' · ' + dur(s.durSec) + ' · ' + ms.reduce((a, m) => a + m.n, 0) + ' saltos</div>' + (() => { const ia = ms.filter(m => m.ia10 != null), hh = ms.filter(m => m.avgH != null), ff = ms.filter(m => m.feel != null); const st = []; if (on('ia') && ia.length) st.push(['Índice prom.', f1(mean(ia.map(m => m.ia10)))]); if (on('carga') && ms.some(m => m.icr != null)) st.push(['Carga prom.', fmt(mean(ms.filter(m => m.icr != null).map(m => m.icr))) + '%']); if (on('avg') && hh.length) st.push(['Altura prom.', fmt(mean(hh.map(m => m.avgH))) + ' cm']); if (on('feel') && ff.length) st.push(['Se sintieron', f1(mean(ff.map(m => m.feel))) + '/10']); return st.length ? '<div class="hstats">' + st.map(x => '<span><i>' + x[0] + '</i><b>' + x[1] + '</b></span>').join('') + '</div>' : ''; })() + d.html +
        '<div class="small ' + (over.length ? 'c-red' : noref ? 'muted' : 'c-green') + '">' + (over.length ? over.map(m => esc('#' + m.p.num + ' ' + shortName(m.p))).join(', ') + ' saltaron más que lo habitual' : noref ? 'Sin referencia de carga' : 'Nadie saltó más que lo habitual') + '</div></div>';
    }
  } else {
    const wk = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
    const weeks = [...new Set(list.map(s => wk(s.start)))].sort((a, b) => b - a).slice(0, 4);
    h += '<div class="card"><p class="muted small" style="margin-top:0">Saltos totales por semana (lunes a domingo), entrenamientos y partidos.</p><table class="t"><tr><th>Jugador</th>' + weeks.map(w => '<th>' + dstr(w) + '</th>').join('') + '</tr>';
    for (const p of t.players.slice().sort((a, b) => a.num - b.num)) h += '<tr><td>' + esc(pname(p)) + '</td>' + weeks.map(w => '<td>' + list.filter(s => wk(s.start) === w && s.players[p.id]).reduce((a, s) => a + s.players[p.id].jumps.length, 0) + '</td>').join('') + '</tr>';
    h += '<tr><td><b>Promedio de altura</b></td>' + weeks.map(w => { const hs = []; list.filter(s => wk(s.start) === w).forEach(s => Object.values(s.players).forEach(r => r.jumps.forEach(j => hs.push(j[1])))); return '<td>' + (hs.length ? fmt(mean(hs)) + ' cm' : '—') + '</td>'; }).join('') + '</tr></table></div>';
  }
  return h;
}
function vSesDet() {
  const s = db.sessions.find(x => x.id === route.arg.ses); if (!s) return vHistorial();
  const t = db.teams.find(x => x.id === s.teamId) || team();
  let h = backLink('Volver') + head(dlong(s.start)) + '<p class="muted" style="margin-top:-4px">' + esc(t.name) + ' · ' + esc(s.name ? s.name + ' · ' : '') + typeTx(s.type) + ' · ' + dur(s.durSec) + (s.demo ? ' · datos de ejemplo' : '') + '</p>';
  if (s.notes) h += '<div class="card small"><b>Notas</b><br>' + esc(s.notes) + '</div>';
  h += legendBox() + summaryHtml(s, s.durSec, t);
  const inc = t.players.filter(p => s.players[p.id] && !s.players[p.id].complete);
  if (inc.length) h += '<p class="small c-red">Registro incompleto (menos del 80 % de la sesión): ' + inc.map(p => esc(pname(p))).join(', ') + '. No se usa para la carga habitual.</p>';
  h += '<button class="btn ghost" data-a="editSes" data-v="' + s.id + '">✎ Editar nombre, tipo y notas</button>';
  h += '<div class="grid2"><button class="btn ghost" data-a="csvSes" data-v="' + s.id + '">Exportar CSV</button><button class="btn ghost" data-a="print">Exportar PDF</button></div><button class="link red center" data-a="delSes" data-v="' + s.id + '">Eliminar sesión</button>';
  return h;
}

// ======================= 8. Ajustes =======================
// ======================= 9. Dispositivos =======================
function vDispositivos() {
  const t = team(); const con = db.sensors.filter(sensorConnected).length;
  let h = backLink('Volver') + head('Dispositivos', con + ' de ' + db.sensors.length);
  h += '<div class="group"><div class="ritem static"><div class="rtx"><b>Bluetooth</b><span>' + (hasBT() ? 'Disponible en este navegador · funciona sin internet' : '<span class="c-red">No disponible en este navegador</span>') + '</span></div>' + (hasBT() ? '<span class="badge ok">Activado</span>' : '<button class="link" data-a="btHelp">¿Cómo?</button>') + '</div></div>';
  h += '<p class="muted small">Toca un sensor para asignarlo a un jugador, conectarlo o desconectarlo.</p>' + label('Sensores de salto · jugador de hoy');
  if (!db.sensors.length) h += '<div class="empty small">Aún no hay sensores. Enciende uno y toca «Buscar dispositivos».' + (S().demo ? '<br>En modo demostración los sensores se simulan.' : '') + '</div>';
  else h += '<div class="group">' + db.sensors.slice().sort((a, b) => a.name.localeCompare(b.name)).map(s => {
    const p = db.teams.flatMap(x => x.players).find(x => x.id === s.playerId); const c = sensorConnected(s);
    const stx = !c ? '<span class="c-red">Desconectado</span>' : s.battery != null && s.battery < 25 ? '<span class="c-yellow">Batería baja</span>' : '<span class="c-green">Conectado</span>';
    return '<div class="ritem" data-go="sensor" data-name="' + esc(s.name) + '"><span class="ricon">' + ico('bt', 20) + '</span><div class="rtx"><b>' + esc(senName(s)) + ' → ' + (p ? esc('#' + p.num + ' ' + shortName(p)) : 'sin jugador') + '</b><span>' + (p ? esc(p.pos) + ' · ' : '') + 'peto' + (s.battery != null ? ' · ' + s.battery + ' %' : '') + '</span></div><span class="rright small">' + stx + '</span><span class="chev">›</span></div>';
  }).join('') + '</div>';
  const sim = S().demo ? t.players.filter(p => p.demoSensor && !sensorOf(p)) : [];
  if (sim.length) h += label('Sensores simulados (modo demostración)') + '<div class="group">' + sim.slice().sort((a, b) => a.demoSensor.localeCompare(b.demoSensor)).map(p => '<div class="ritem" data-editp="' + p.id + '"><span class="ricon">' + ico('bt', 20) + '</span><div class="rtx"><b>' + esc(p.demoSensor) + ' → ' + esc('#' + p.num + ' ' + shortName(p)) + '</b><span>' + esc(p.pos) + ' · peto' + (p.demoBat != null ? ' · ' + p.demoBat + ' %' : '') + '</span></div><span class="rright small">' + (p.demoBat != null && p.demoBat < 25 ? '<span class="c-yellow">Batería baja</span>' : '<span class="c-green">Simulado</span>') + '</span><span class="chev">›</span></div>').join('') + '</div>';
  h += '<button class="btn" data-go="buscar">Buscar dispositivos</button>';
  return h;
}
function vBuscar() {
  let h = backLink('Dispositivos') + head('Buscar dispositivos');
  h += '<div class="card"><b>Cómo agregar un sensor</b><ol class="small" style="padding-left:18px;margin:8px 0"><li>Enciende el sensor: el LED verde parpadea al detectar movimiento.</li><li>Acércalo a menos de 2 m del teléfono.</li><li>Toca «Buscar sensor cercano» y elige <b>AeroMetric-XX</b> en la lista del teléfono.</li><li>Asígnalo a un jugador. Al conectarse, el LED queda azul.</li></ol></div>';
  h += hasBT() ? '<button class="btn" data-a="scan">' + ico('bt', 18) + ' Buscar sensor cercano</button>' : '<p class="small c-red">Este navegador no permite Bluetooth.</p><button class="btn ghost" data-a="btHelp">¿Cómo lo uso?</button>';
  h += '<button class="btn ghost" data-back="">Detener búsqueda</button>';
  return h;
}
function vSensor() {
  const s = db.sensors.find(x => x.name === route.arg.name); if (!s) return vDispositivos();
  const c = sensorConnected(s); const t = team();
  let h = backLink('Dispositivos') + head(senName(s), c ? 'Conectado' : 'Desconectado');
  h += '<div class="field"><label>Nombre del sensor</label><input data-alias="' + esc(s.name) + '" value="' + esc(senName(s)) + '" placeholder="Ej.: Sensor 01"><small class="muted">En el Bluetooth aparece como ' + esc(s.name) + '.</small></div>';
  h += '<div class="field"><label>Asignar a jugador</label><select data-assign="' + esc(s.name) + '"><option value="">Sin jugador</option>' + t.players.slice().sort((a, b) => a.num - b.num).map(p => { const u = db.sensors.find(x => x.playerId === p.id && x.name !== s.name); return '<option value="' + p.id + '"' + (s.playerId === p.id ? ' selected' : '') + '>' + esc(pname(p) + ' · ' + p.pos) + (u ? ' (tiene ' + esc(senName(u)) + ')' : '') + '</option>'; }).join('') + '</select></div>';
  h += infoGroup([['Batería', s.battery != null ? s.battery + ' %' : '—'], ['Último salto', s.lastAt ? fmt(s.lastH) + ' cm, hace ' + Math.round((Date.now() - s.lastAt) / 1000) + ' s' : 'sin saltos aún'], ['Saltos detectados', String(s.count || 0)], ['Ubicación', 'Peto, entre las escápulas']]);
  h += '<div class="group">' + toggleRow('Sensor conectado', c ? 'Desactívalo para desconectar' : 'Actívalo para conectar', c, 'data-sencon="' + esc(s.name) + '"') + '</div>';
  h += '<p class="muted small">El sensor se puede prestar a cualquier jugador. Los datos se guardan en la ficha del jugador, no en el sensor. Para probarlo, salta con él: el último salto aparece arriba.</p>';
  h += '<button class="btn" data-go="dispositivos">' + (route.arg.nuevo ? 'Conectar y guardar' : 'Listo') + '</button><button class="link red center" data-a="forget" data-v="' + esc(s.name) + '">Olvidar sensor</button>';
  return h;
}

// ======================= Ventanas =======================
function modal(html) { document.getElementById('layer').innerHTML = '<div class="modal" data-a="closeBg"><div class="sheet">' + html + '</div></div>'; }
function closeModal() { document.getElementById('layer').innerHTML = ''; render(); }
let toastT = null;
function toast(msg, cls, ms) {
  let e = document.querySelector('.toast'); if (!e) { e = document.createElement('div'); document.body.appendChild(e); }
  e.className = 'toast ' + (cls || ''); e.textContent = msg; clearTimeout(toastT); toastT = setTimeout(() => e.remove(), ms || 3200);
}
function calcModal(pid) {
  const ses = route.arg.ses ? db.sessions.find(s => s.id === route.arg.ses) : db.live;
  const p = (db.teams.find(x => x.id === ses.teamId) || team()).players.find(x => x.id === pid);
  const m = metrics(p, ses, ses === db.live ? liveSec() : ses.durSec);
  let b = '<h2>¿Cómo se calcula la carga?</h2><p>La carga compara los saltos de hoy con su <b>carga habitual</b>: el promedio de saltos con que terminó sus últimas 4 sesiones del mismo tipo (' + (ses.type === 'partido' ? 'partidos' : 'entrenamientos') + '), completas y de los últimos 28 días.</p>';
  if (m.ref.ok) b += '<div class="card" style="background:var(--soft)"><div>Sesiones usadas: ' + m.ref.list.map(s => dstr(s.start) + ' (' + s.players[pid].jumps.length + ')').join(', ') + '</div><div style="margin-top:6px">Carga habitual = ' + fmt(m.ref.ch, 1) + ' saltos</div><div style="margin-top:6px"><b>Carga = ' + m.n + ' / ' + fmt(m.ref.ch, 1) + ' × 100 = ' + fmt(m.icr) + ' %</b></div></div>';
  else b += '<p class="c-red">Tiene ' + m.ref.n + ' sesión(es) comparable(s); se necesitan al menos 3 para calcular la carga. Mientras tanto la tarjeta se ve gris.</p>';
  if (m.off) b += '<p class="c-red">El sensor no envía datos ahora: la sesión de este jugador quedará incompleta y no se usará como referencia.</p>';
  b += '<p class="muted small">Verde: 90 % o menos · Amarillo: hasta ' + S().threshold + ' % · Rojo: sobre ' + S().threshold + ' %. El color no indica cansancio ni lesión; la decisión siempre es del entrenador.</p><button class="btn" data-a="close">Entendido</button>';
  modal(b);
}
function legendModal() {
  modal('<h2>¿Qué significan los colores y los datos?</h2><p>Comparan los saltos de hoy con la carga habitual del jugador: el promedio de sus últimas 4 sesiones parecidas.</p><div class="lgrows">' +
    [['green', 'Verde · menos que lo habitual', 'Hasta 90 %: va por debajo de lo que salta normalmente.'], ['yellow', 'Amarillo · lo habitual', 'De 91 % a ' + S().threshold + ' %: alcanzó lo que salta normalmente.'], ['red', 'Rojo · más que lo habitual', 'Sobre ' + S().threshold + ' %: ya saltó más de lo habitual. Aparece una alerta.'], ['grey', 'Gris', 'Sin referencia (menos de 3 sesiones) o sin señal del sensor: no se compara.']].map(r => '<div><i class="bg-' + r[0] + '"></i><span><b>' + r[1] + '</b><br>' + r[2] + '</span></div>').join('') +
    '</div><p><b>No indica cansancio ni lesión</b>, solo cuánto ha saltado frente a su propio promedio.</p><ul class="small"><li><b>Carga:</b> saltos de hoy ÷ su promedio × 100. La marca de la barra es el 100 %.</li><li><b>% salto máx.:</b> su salto más alto de hoy frente a su mejor salto registrado.</li><li><b>% vs habitual:</b> saltos de hoy frente a los que suele llevar a este mismo minuto.</li><li><b>Últ. 10 saltos:</b> altura promedio de sus últimos 10 saltos y, abajo, la diferencia con su altura habitual. En rojo si baja un 10 % o más.</li></ul><button class="btn" data-a="close">Entendido</button>');
}

// ======================= Exportar =======================
function download(name, text, type) {
  const blob = new Blob([text], { type: type || 'text/csv;charset=utf-8' }); const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
const csvRow = a => a.map(x => { x = x == null ? '' : String(x); return /[;"\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(';');
function csvSummary(list) {
  const rows = [['Fecha', 'Sesión', 'Tipo', 'Duración (min)', 'Número', 'Jugador', 'Posición', 'Saltos', 'Carga habitual', 'Carga (%)', 'Estado', 'Índice AeroMetric (0-12)', 'Cómo se siente (1-10)', 'Altura media (cm)', 'Últ. 10 saltos (cm)', 'Salto máx. (cm)', 'Registro']];
  for (const s of list) { const t = db.teams.find(x => x.id === s.teamId) || team(); const sec = s === db.live ? liveSec() : s.durSec;
    for (const p of t.players) { if (!s.players[p.id]) continue; const m = metrics(p, s, sec);
      rows.push([new Date(s.start).toLocaleString('es-CL'), s.name || '', s.type, Math.round(sec / 60), p.num, fullName(p), p.pos, m.n, m.ref.ok ? fmt(m.ref.ch, 1) : '', m.icr == null ? '' : fmt(m.icr, 1), m.st.t, m.ia10 == null ? '' : f1(m.ia10), m.feel == null ? '' : m.feel, m.avgH == null ? '' : fmt(m.avgH, 1), m.l10 == null ? '' : fmt(m.l10, 1), m.maxT == null ? '' : fmt(m.maxT, 1), s === db.live ? 'en curso' : s.players[p.id].complete ? 'completo' : 'incompleto']); } }
  return '﻿' + rows.map(csvRow).join('\n');
}
function csvJumps() {
  const rows = [['Fecha sesión', 'Tipo', 'Número', 'Jugador', 'Segundo', 'Altura (cm)', 'Tiempo de vuelo (ms)', 'Altura por vuelo (cm)', 'Altura por despegue (cm)']];
  for (const s of db.sessions) { const t = db.teams.find(x => x.id === s.teamId) || team();
    for (const p of t.players) { const r = s.players[p.id]; if (!r) continue; for (const j of r.jumps) rows.push([new Date(s.start).toLocaleString('es-CL'), s.type, p.num, fullName(p), j[0], fmt(j[1], 1), j[2] || '', j[2] ? fmt(9.81 * Math.pow(j[2] / 1000, 2) / 8 * 100, 1) : '', j[3] != null ? fmt(j[3], 1) : '']); } }
  return '﻿' + rows.map(csvRow).join('\n');
}
function restore() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = () => { const f = inp.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { const d = JSON.parse(r.result); if (d.v !== 1) throw 0; localStorage.setItem(KEY, JSON.stringify(d)); db = load(); toast('Respaldo cargado.'); go('inicio', {}, true); } catch (e) { toast('El archivo no es un respaldo de AeroMetric.'); } }; r.readAsText(f); };
  inp.click();
}
function readPhoto(file, cb) {
  const fr = new FileReader();
  fr.onload = () => { const img = new Image(); img.onload = () => { const S2 = 240, c = document.createElement('canvas'); c.width = c.height = S2; const k = Math.max(S2 / img.width, S2 / img.height); const w = img.width * k, h = img.height * k; c.getContext('2d').drawImage(img, (S2 - w) / 2, (S2 - h) / 2, w, h); cb(c.toDataURL('image/jpeg', 0.8)); }; img.src = fr.result; };
  fr.readAsDataURL(file);
}

// ======================= Acciones =======================
function readTeamForm(t) { const v = id => (document.getElementById(id) || {}).value; if (v('t-name') != null) { t.name = v('t-name').trim(); t.cat = v('t-cat').trim(); t.sport = v('t-sport').trim() || 'Vóleibol'; } }
function readPlayerForm(p) { const v = id => (document.getElementById('f-' + id) || {}).value; if (v('first') == null) return; p.first = v('first').trim(); p.last = v('last').trim(); p.num = v('num'); p.pos = v('pos'); p.est = v('est'); p.alc = v('alc'); p._sen = v('sen'); }
function act(a, d, el) {
  switch (a) {
    case 'close': return closeModal();
    case 'start': return startSession(d.v);
    case 'pause': return togglePause();
    case 'finish': return finishLive();
    case 'resume': return resumeLive();
    case 'discard': return modal('<h2>¿Descartar la sesión?</h2><p>Se perderán los saltos registrados hoy. No se puede deshacer.</p><button class="btn red" data-a="discardOk">Descartar</button><button class="btn ghost" data-a="close">Volver</button>');
    case 'discardOk': document.getElementById('layer').innerHTML = ''; return discardSession();
    case 'saveSes': { const nm = document.getElementById('s-name').value.trim(), nt = document.getElementById('s-notes').value.trim(), csv = document.getElementById('s-csv').checked; const s = saveSession(nm, nt); if (csv) download('aerometric_sesion.csv', csvSummary([s])); stack.length = 0; return go('guardada', { ses: s.id }, true); }
    case 'legend': return legendModal();
    case 'calc': return calcModal(d.v);
    case 'more': { const x = MORE[d.v]; return modal('<h2>' + x[0] + '</h2><p>' + x[1].replace('{U}', S().threshold) + '</p><button class="btn" data-a="close">Entendido</button>'); }
    case 'scan': return scanSensor();
    case 'testSnd': { const k = ['conectado', 'salto', 'desconectado', 'bateriaBaja', 'bateriaLlena']; let i = 0; const nx = () => { if (i < k.length) { const was = S().sndSensor, wj = S().sndJump; S().sndSensor = true; S().sndJump = true; lastJumpBeep = 0; beep(k[i++]); S().sndSensor = was; S().sndJump = wj; setTimeout(nx, 900); } }; nx(); return toast('Conectar · salto · desconectar · batería baja · carga completa'); }
    case 'btHelp': return btHelp();
    case 'hideGuide': S().guide = false; save(); return render();
    case 'guide': S().guide = true; save(); return go('sesion');
    case 'newTeam': return go('equipo', { id: 'nuevo' });
    case 'saveTeam': {
      const isNew = route.arg.id === 'nuevo'; const t = isNew ? route.arg.draft : db.teams.find(x => x.id === route.arg.id);
      readTeamForm(t); if (!t.name) return toast('Escribe el nombre del equipo.');
      if (isNew) { db.teams.push(t); db.team = t.id; save(true); toast('Equipo creado. Ahora agrega a sus jugadores.'); stack.length = 0; route = { name: 'inicio', arg: {} }; return go('plantel', { team: t.id }); }
      save(true); toast('Equipo guardado.'); return back('inicio');
    }
    case 'delTeam': return modal('<h2>¿Eliminar el equipo?</h2><p>Se borran sus jugadores y sus sesiones de este teléfono.</p><button class="btn red" data-a="delTeamOk">Eliminar equipo</button><button class="btn ghost" data-a="close">Cancelar</button>');
    case 'delTeamOk': { const id = route.arg.id; if (db.live && db.live.teamId === id) db.live = null; db.teams = db.teams.filter(x => x.id !== id); db.sessions = db.sessions.filter(s => s.teamId !== id); db.team = db.teams[0].id; save(true); document.getElementById('layer').innerHTML = ''; stack.length = 0; return go('inicio', {}, true); }
    case 'rmTeamPhoto': { const t = route.arg.id === 'nuevo' ? route.arg.draft : db.teams.find(x => x.id === route.arg.id); readTeamForm(t); t.photo = null; save(); return render(); }
    case 'rmPlayerPhoto': { const p = curPlayer(); readPlayerForm(p); p.photo = null; save(); return render(); }
    case 'savePlayer': {
      const t = db.teams.find(x => x.id === route.arg.team) || team(); const isNew = route.arg.id === 'nuevo'; const p = curPlayer();
      readPlayerForm(p); const num = parseInt(p.num, 10); if (isNaN(num)) return toast('Escribe el número de camiseta.');
      if (!p.first && !p.last) return toast('Escribe el nombre del jugador.');
      p.num = num; p.est = p.est ? +p.est : ''; p.alc = p.alc ? +p.alc : '';
      if (isNew) { p.id = uid(); t.players.push(p); if (db.live && db.live.teamId === t.id) db.live.players[p.id] = { jumps: [], recSec: 0, seen: {} }; }
      db.sensors.forEach(s => { if (s.playerId === p.id) s.playerId = null; }); if (p._sen) { const s = db.sensors.find(x => x.name === p._sen); if (s) s.playerId = p.id; } delete p._sen;
      save(true); toast(isNew ? 'Jugador agregado.' : 'Ficha guardada.'); return back('plantel');
    }
    case 'delPlayer': return modal('<h2>¿Quitar del plantel?</h2><p>Sus datos de sesiones anteriores quedan en el historial del equipo.</p><button class="btn red" data-a="delPlayerOk">Quitar</button><button class="btn ghost" data-a="close">Cancelar</button>');
    case 'delPlayerOk': { const t = db.teams.find(x => x.id === route.arg.team) || team(); const id = route.arg.id; t.players = t.players.filter(p => p.id !== id); db.sensors.forEach(s => { if (s.playerId === id) s.playerId = null; }); save(true); document.getElementById('layer').innerHTML = ''; stack.length = 0; return go('plantel', { team: t.id }, true); }
    case 'scenarios': return modal('<h2>Cargar escenario de prueba</h2><p class="muted small">Crea el equipo de ejemplo «Vóleibol Varones» con su historial y deja la sesión en pausa en el minuto 47, igual que en Figma.</p><div class="group">' + rowItem('Escenario 1 · sesión de ejemplo', '#11 al 122 %, #9 al 111 % y #10 al 108 %', null, 'data-scen="1"') + rowItem('Escenario 2 · datos insuficientes', '#8 sin señal hace 3 min y #15 sin referencia', null, 'data-scen="2"') + rowItem('Escenario 3 · altura que baja', 'La altura del #7 baja sesión a sesión', null, 'data-scen="3"') + '</div><button class="btn ghost" data-a="close">Cancelar</button>');
    case 'about': return modal('<h2>Acerca de</h2><div style="text-align:center;margin:6px 0 10px"><div class="logochip">' + LOGO + '</div></div><p>AeroMetric. Aplicación para monitorear los saltos y la carga de cada jugador en entrenamientos y partidos de vóleibol, con un sensor inercial en el peto.</p><p class="muted small">Memoria de titulación, Ingeniería en Diseño de Productos, USM. Los datos se guardan solo en este teléfono.</p><button class="btn" data-a="close">Cerrar</button>');
    case 'coach': return modal('<h2>¿Cómo te saluda la app?</h2><div class="field"><label>Tu nombre</label><input id="m-coach" value="' + esc(S().coach) + '"></div><button class="btn" data-a="coachOk">Guardar</button><button class="btn ghost" data-a="close">Cancelar</button>');
    case 'coachOk': S().coach = document.getElementById('m-coach').value.trim() || 'Profe'; save(true); return closeModal();
    case 'editSes': { const s = db.sessions.find(x => x.id === d.v); return modal('<h2>Editar sesión</h2><div class="field"><label>Nombre de la sesión</label><input id="m-sname" value="' + esc(s.name || '') + '" placeholder="Ej.: Entrenamiento de ataque"></div><div class="field"><label>Tipo</label><div class="chips">' + ['entrenamiento', 'partido'].map(x => '<button class="chip' + (s.type === x ? ' on' : '') + '" data-a="sesType" data-v="' + x + '">' + typeTx(x) + '</button>').join('') + '</div><small class="muted">Al cambiar el tipo, la sesión se compara con las de ese tipo.</small></div><div class="field"><label>Notas</label><textarea id="m-snotes" rows="3">' + esc(s.notes || '') + '</textarea></div><button class="btn" data-a="editSesOk" data-v="' + s.id + '">Guardar</button><button class="btn ghost" data-a="close">Cancelar</button>'); }
    case 'sesType': document.querySelectorAll('[data-a="sesType"]').forEach(b => b.classList.toggle('on', b === el)); return;
    case 'editSesOk': { const s = db.sessions.find(x => x.id === d.v); s.name = document.getElementById('m-sname').value.trim(); s.notes = document.getElementById('m-snotes').value.trim(); const on = document.querySelector('[data-a="sesType"].on'); if (on) s.type = on.dataset.v; save(true); toast('Sesión actualizada.'); return closeModal(); }
    case 'colsAll': DATA.forEach(x => S().cols[x[0]] = true); save(); return render();
    case 'colsMin': DATA.forEach(x => S().cols[x[0]] = ['ia', 'feel', 'carga', 'n', 'l10'].includes(x[0])); save(); return render();
    case 'calcK': {
      const ses = route.arg.ses ? db.sessions.find(s => s.id === route.arg.ses) : db.live;
      const p = (db.teams.find(x => x.id === ses.teamId) || team()).players.find(x => x.id === d.v);
      const sec = ses === db.live ? liveSec() : ses.durSec; const m = metrics(p, ses, sec);
      const box = x => '<div class="card" style="background:var(--soft)">' + x + '</div>';
      let t2 = '', b2 = '';
      if (d.k === 'ia') return act('calcIA', d, el);
      if (d.k === 'carga') return calcModal(d.v);
      if (d.k === 'vs') { t2 = '% vs habitual'; b2 = '<p>Compara los saltos de hoy con los que <b>suele llevar a este mismo minuto</b> en sus sesiones anteriores del mismo tipo.</p>' + (m.curve != null ? box('Minuto ' + Math.floor(sec / 60) + ': hoy lleva <b>' + m.n + '</b>; suele llevar <b>' + fmt(m.curve, 1) + '</b>.<br><b>(' + m.n + ' − ' + fmt(m.curve, 1) + ') ÷ ' + fmt(m.curve, 1) + ' × 100 = ' + sgn(m.vs, ' %') + '</b>') : '<p class="c-red">Sin referencia: se necesitan al menos 3 sesiones del mismo tipo.</p>') + '<p class="muted small">Sirve para saber si va más rápido o más lento que de costumbre, aunque la sesión no haya terminado.</p>'; }
      if (d.k === 'pmax') { t2 = '% salto máx.'; b2 = '<p>Compara su <b>salto más alto de hoy</b> con su <b>mejor salto registrado</b> en todas sus sesiones.</p>' + (m.maxT != null ? box('Salto más alto hoy: <b>' + fmt(m.maxT, 1) + ' cm</b><br>Mejor salto registrado: <b>' + fmt(m.best, 1) + ' cm</b><br><b>' + fmt(m.maxT, 1) + ' ÷ ' + fmt(m.best, 1) + ' × 100 = ' + fmt(m.pmax) + ' %</b>') : '<p>Aún no hay saltos hoy.</p>') + '<p class="muted small">Un valor cercano a 100 % indica que hoy alcanzó su mejor nivel de salto.</p>'; }
      if (d.k === 'l10') { const l = m.jumps.slice(-10).map(j => fmt(j[1])); t2 = 'Altura de los últimos 10 saltos'; b2 = '<p>Promedio de la altura de sus <b>últimos 10 saltos</b>, comparado con su <b>altura habitual</b> (promedio de sus últimas sesiones).</p>' + (l.length ? box('Últimos saltos: ' + l.join(' · ') + ' cm<br>Promedio: <b>' + fmt(m.l10, 1) + ' cm</b>' + (m.ref.hab != null ? '<br>Habitual: <b>' + fmt(m.ref.hab, 1) + ' cm</b><br><b>Diferencia: ' + sgn(m.dl10, ' cm') + '</b>' : '')) : '<p>Aún no hay saltos hoy.</p>') + '<p class="muted small">Se marca en rojo y avisa si baja un 10 % o más de su altura habitual. La altura se estima con el tiempo de vuelo: h = g·t²/8.</p>'; }
      if (d.k === 'avg') { t2 = 'Altura promedio'; b2 = '<p>Promedio de la altura de <b>todos sus saltos</b> de la sesión.</p>' + (m.n ? box(m.n + ' saltos · suma ' + fmt(m.sumH) + ' cm<br><b>' + fmt(m.sumH) + ' ÷ ' + m.n + ' = ' + fmt(m.avgH, 1) + ' cm</b>' + (m.ref.hab != null ? '<br>Su habitual: ' + fmt(m.ref.hab, 1) + ' cm' : '')) : '<p>Aún no hay saltos hoy.</p>') + '<p class="muted small">La altura se estima con el tiempo de vuelo que mide el sensor (h = g·t²/8).</p>'; }
      if (d.k === 'feel') { t2 = '¿Cómo se siente hoy?'; b2 = '<p>Es lo que el jugador responde al ponerse el peto: <b>«Del 1 al 10, ¿cómo te sientes hoy?»</b> (1 = muy cansado, 10 = muy bien). Es una escala de percepción simple, propuesta por E1 y E2 en la revisión del prototipo.</p>' + (m.feel != null && m.ia10 != null ? box('Se siente: <b>' + m.feel + '</b> · Índice AeroMetric: <b>' + f1(m.ia10) + '</b><br>Diferencia: <b>' + f1(m.ia10 - m.feel) + '</b>') : '') + '<p class="muted small">Se compara con el Índice para ver si lo que siente coincide con el trabajo de salto que lleva. No es un diagnóstico; la decisión es del entrenador.</p>'; }
      return modal('<h2>' + t2 + '</h2>' + b2 + '<button class="btn" data-a="close">Entendido</button>');
    }
    case 'calcIA': {
      const ses = route.arg.ses ? db.sessions.find(s => s.id === route.arg.ses) : db.live;
      const p = (db.teams.find(x => x.id === ses.teamId) || team()).players.find(x => x.id === d.v);
      const m = metrics(p, ses, ses === db.live ? liveSec() : ses.durSec);
      let b2 = '<h2>¿Cómo se calcula el Índice AeroMetric?</h2><p>Combina la <b>cantidad</b> de saltos con su <b>altura</b>: 130 saltos de 20 cm no son lo mismo que 130 saltos máximos.</p>';
      if (m.ia != null) b2 += '<div class="card" style="background:var(--soft)"><div>Hoy: ' + m.n + ' saltos de ' + fmt(m.avgH, 1) + ' cm en promedio = ' + fmt(m.sumH) + ' cm de salto</div><div style="margin-top:6px">Habitual: ' + fmt(m.ref.ch, 1) + ' saltos de ' + fmt(m.ref.hab, 1) + ' cm = ' + fmt(m.ref.ch * m.ref.hab) + ' cm</div><div style="margin-top:6px"><b>Índice = ' + fmt(m.sumH) + ' ÷ ' + fmt(m.ref.ch * m.ref.hab) + ' × 100 = ' + fmt(m.ia) + ' %</b></div><div class="muted small" style="margin-top:6px">Es lo mismo que Cantidad (' + fmt(m.icr) + ' %) × Altura (' + fmt(m.qual) + ' %).</div></div>';
      else b2 += '<p class="c-red">Sin referencia: se necesitan al menos 3 sesiones del mismo tipo.</p>';
      b2 += '<p class="muted small">Escala de 0 a 12: <b>10 = el mismo trabajo de salto que una sesión habitual completa</b>; sobre 12 se muestra 12. Verde hasta 9, amarillo hasta ' + f1(S().threshold / 10) + ' y rojo sobre ' + f1(S().threshold / 10) + '. Se puede comparar con cómo dice sentirse el jugador (1 a 10). Es una propuesta de este proyecto, no un indicador validado, y no mide fatiga ni riesgo de lesión.</p><button class="btn" data-a="close">Entendido</button>';
      return modal(b2);
    }
    case 'csvAll': return download('aerometric_sesiones.csv', csvSummary(db.sessions.slice().sort((a, b) => a.start - b.start)));
    case 'csvJumps': return download('aerometric_saltos.csv', csvJumps());
    case 'csvSes': return download('aerometric_sesion.csv', csvSummary(db.sessions.filter(s => s.id === d.v)));
    case 'csvLive': return download('aerometric_sesion.csv', csvSummary([db.live]));
    case 'print': return window.print();
    case 'delSes': return modal('<h2>¿Eliminar esta sesión?</h2><p>No se puede deshacer.</p><button class="btn red" data-a="delSesOk" data-v="' + d.v + '">Eliminar</button><button class="btn ghost" data-a="close">Cancelar</button>');
    case 'delSesOk': db.sessions = db.sessions.filter(s => s.id !== d.v); save(true); document.getElementById('layer').innerHTML = ''; stack.length = 0; return go('historial', {}, true);
    case 'backup': return download('aerometric_respaldo_' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(db), 'application/json');
    case 'restore': return restore();
    case 'forget': return modal('<h2>¿Olvidar el sensor?</h2><p>Se desconecta y se quita de la lista. Puedes volver a agregarlo con «Buscar dispositivos».</p><button class="btn red" data-a="forgetOk" data-v="' + esc(d.v) + '">Olvidar sensor</button><button class="btn ghost" data-a="close">Cancelar</button>');
    case 'forgetOk': disconnectSensor(d.v); db.sensors = db.sensors.filter(s => s.name !== d.v); save(true); document.getElementById('layer').innerHTML = ''; stack.length = 0; return go('dispositivos', {}, true);
    case 'wipe': return modal('<h2>¿Borrar todos los datos?</h2><p>Se borran todos los equipos, jugadores y sesiones de este teléfono. Exporta un respaldo antes si lo necesitas.</p><button class="btn red" data-a="wipeOk">Borrar todo</button><button class="btn ghost" data-a="close">Cancelar</button>');
    case 'wipeOk': localStorage.removeItem(KEY); db = load(); document.getElementById('layer').innerHTML = ''; stack.length = 0; return go('inicio', {}, true);
  }
}
function curPlayer() { const t = db.teams.find(x => x.id === route.arg.team) || team(); return route.arg.id === 'nuevo' ? route.arg.draft : t.players.find(x => x.id === route.arg.id); }

// ======================= Eventos =======================
document.addEventListener('click', e => {
  if (e.target.closest('label.photoPick')) { e.stopPropagation(); return; }
  const el = e.target.closest('[data-feel],[data-feeledit],[data-ajx],[data-defview],[data-a],[data-go],[data-tab],[data-back],[data-p],[data-team],[data-editteam],[data-editp],[data-newp],[data-plantel],[data-type],[data-htab],[data-settheme],[data-inst],[data-scen],[data-ses]');
  if (!el) return;
  const d = el.dataset;
  if (d.a === 'closeBg') { if (e.target === el) closeModal(); return; }
  if (d.editteam) { e.stopPropagation(); return go('equipo', { id: d.editteam }); }
  if (d.feel) { const v = +d.feel, pid = d.pid; if (db.live && db.live.players[pid]) db.live.players[pid].feel = v; else { db.preFeel = db.preFeel || {}; db.preFeel[pid] = v; } delete route.arg.editFeel; save(true); return render(); }
  if (d.feeledit) { route.arg.editFeel = d.feeledit; return render(); }
  if (d.ajx) return go('ajx', { sec: d.ajx, k: d.k });
  if (d.defview) { S().defView = S().view = d.defview; save(); return render(); }
  if (d.scen) { document.getElementById('layer').innerHTML = ''; return loadScenario(+d.scen); }
  if (d.a) return act(d.a, d, el);
  if (d.tab) { stack.length = 0; const r = d.tab === 'vivo' ? 'vivo' : d.tab; return go(r, {}, true); }
  if (d.back !== undefined) return back(d.back || 'inicio');
  if (d.go === 'sesdet' || (d.ses && !d.p && !d.go)) return go('sesdet', { ses: d.ses });
  if (d.go === 'sensor') return go('sensor', { name: d.name });
  if (d.go) return go(d.go);
  if (d.p) return go('ficha', { p: d.p, ses: d.ses || null });
  if (d.team) { db.team = d.team; save(); return go(db.live && db.live.teamId === d.team ? 'vivo' : 'sesion'); }
  if (d.editp) { const t = db.teams.find(x => x.players.some(p => p.id === d.editp)) || team(); return go('jugador', { id: d.editp, team: t.id }); }
  if (d.newp) return go('jugador', { id: 'nuevo', team: d.newp });
  if (d.plantel) return go('plantel', { team: d.plantel });
  if (d.type) { route.arg.type = d.type; return render(); }
  if (d.htab) { route.arg.tab = d.htab; return render(); }
  if (d.settheme) { S().theme = d.settheme; save(); return render(); }
  if (d.inst) { const t = route.arg.id === 'nuevo' ? route.arg.draft : db.teams.find(x => x.id === route.arg.id); readTeamForm(t); t.inst = d.inst; if (route.arg.id !== 'nuevo') save(); return render(); }
});
document.addEventListener('change', e => {
  const el = e.target, d = el.dataset;
  if (d.photo) { const f = el.files[0]; if (!f) return; readPhoto(f, url => {
      if (d.photo === 'tfast') { const t = db.teams.find(x => x.id === d.tid); if (t) t.photo = url; toast('Foto del equipo actualizada.'); }
      else if (d.photo === 'pfast') { const p = db.teams.flatMap(x => x.players).find(x => x.id === d.pid); if (p) p.photo = url; toast('Foto del jugador actualizada.'); }
      else if (d.photo === 'team') { const t = route.arg.id === 'nuevo' ? route.arg.draft : db.teams.find(x => x.id === route.arg.id); readTeamForm(t); t.photo = url; }
      else { const p = curPlayer(); readPlayerForm(p); p.photo = url; }
      save(); render(); }); return; }
  if (d.ch) {
    const v = el.value;
    if (d.ch === 'threshold' || d.ch === 'demoSpeed') S()[d.ch] = parseInt(v, 10); else if (d.ch === 'minH') S().minH = parseFloat(v); else S()[d.ch] = v;
    if (d.ch === 'demoSpeed' && db.live && db.live.demo) db.live.speed = S().demoSpeed;
    save(); render();
  } else if (d.chk) {
    if (d.chk === 'demo' && db.live && !el.checked && db.live.demo) { el.checked = true; return toast('Termina la sesión de demostración antes de desactivar el modo.'); }
    S()[d.chk] = el.checked; save(); render();
  } else if (d.defsort) { S().defSort = S().sort = d.defsort; save(); render();
  } else if (d.col) { S().cols[d.col] = el.checked; save(); render(); }
  else if (d.a2 === 'pause') togglePause();
  else if (d.sencon) { if (el.checked) connectSensor(d.sencon); else disconnectSensor(d.sencon); }
  else if (d.assign !== undefined) {
    const s = db.sensors.find(x => x.name === d.assign); if (!s) return;
    if (el.value) db.sensors.forEach(x => { if (x.playerId === el.value) x.playerId = null; });
    s.playerId = el.value || null; save(true); render();
  } else if (d.alias !== undefined) { const s = db.sensors.find(x => x.name === d.alias); if (s) { s.alias = el.value.trim() || null; save(true); toast('Nombre del sensor guardado.'); render(); }
  } else if (d.in) { S()[d.in] = el.value.trim() || 'Profe'; save(); render(); }
});
window.addEventListener('online', render); window.addEventListener('offline', render);
window.addEventListener('popstate', () => {});

// ======================= Inicio =======================
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
render();
reconnectKnown();
