'use strict';

/* =========================================================
   Entreno — registro de gimnasio con Google Sheets por detrás
   ========================================================= */

/** URL del Apps Script de tu hoja. Sale ya escrita en Ajustes: solo hay que poner la clave. */
const URL_POR_DEFECTO = 'https://script.google.com/macros/s/AKfycbwzLqGpvDea67NrFvLvRKuPgIMNMMQZfFxLCyCTcjy1ynmf-VCua5akg4o8uJXn3iLU/exec';

/* ---------- Utilidades ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID()
  : 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
const ahora = () => new Date().toISOString();
const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);
const parseJSON = (t, def) => { try { return t ? JSON.parse(t) : def; } catch { return def; } };

const NF = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
const NF1 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
const fmtN = n => NF.format(n || 0);
const fmtKg = n => `${fmtN(n)} kg`;
const fmtVol = n => (n >= 1000 ? `${NF1.format(n / 1000)} t` : `${fmtN(Math.round(n))} kg`);
const fmtEje = n => (Math.abs(n) >= 1000 ? `${NF1.format(n / 1000)}k` : NF1.format(n));

/** "22,5" | "22.5" | "1.250,5" -> número (máx. 2 decimales) o null */
function aNum(txt) {
  let t = String(txt ?? '').trim().replace(/\s|kg/gi, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return Math.round(parseFloat(t) * 100) / 100;
}
const aInputNum = n => (n ? String(n).replace('.', ',') : '');
/** Como aNum pero admite negativos ("-5", "−2,5") */
function aNumSigno(txt) {
  const t = String(txt ?? '').trim().replace(/^[−–]/, '-');
  if (t.startsWith('-')) { const n = aNum(t.slice(1)); return n == null ? null : -n; }
  return aNum(t);
}

/* ---------- Fechas (siempre 'AAAA-MM-DD' en hora local) ---------- */
const pad = n => String(n).padStart(2, '0');
const aISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const deISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const hoyISO = () => aISO(new Date());
const masDias = (s, n) => { const d = deISO(s); d.setDate(d.getDate() + n); return aISO(d); };
const lunesDe = s => { const d = deISO(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return aISO(d); };
const diasEntre = (a, b) => Math.round((deISO(b) - deISO(a)) / 864e5);
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
function fechaCorta(s, conAño) {
  const d = deISO(s);
  return `${d.getDate()} ${MES_C[d.getMonth()]}${conAño || d.getFullYear() !== new Date().getFullYear() ? ' ' + String(d.getFullYear()).slice(2) : ''}`;
}
function fechaLarga(s) {
  const d = deISO(s);
  const año = d.getFullYear() !== new Date().getFullYear() ? ` de ${d.getFullYear()}` : '';
  return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}${año}`;
}
function etiquetaDia(s) {
  const h = hoyISO();
  if (s === h) return 'Hoy';
  if (s === masDias(h, -1)) return 'Ayer';
  return mayus(fechaLarga(s));
}
function hace(iso) {
  if (!iso) return 'nunca';
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return 'hace un momento';
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return fechaLarga(aISO(new Date(iso)));
}
function haceDias(s) {
  const n = diasEntre(s, hoyISO());
  return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`;
}

/* ---------- Iconos ---------- */
const svg = (d, extra = '') => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
const I = {
  atras: svg('<path d="M15 18l-6-6 6-6"/>'),
  ajustes: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  mas: svg('<path d="M12 5v14M5 12h14"/>', 'stroke-width="2.5"'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  izq: svg('<path d="M15 18l-6-6 6-6"/>'),
  der: svg('<path d="M9 18l6-6-6-6"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'stroke-width="2.6"'),
  lista: svg('<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>', 'stroke-width="2.4"'),
  asa: '<svg class="ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
  reloj: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>'),
  persona: svg('<circle cx="12" cy="7" r="3.5"/><path d="M5 21v-1.5A5.5 5.5 0 0 1 10.5 14h3a5.5 5.5 0 0 1 5.5 5.5V21"/>'),
  descargar: svg('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
  subir: svg('<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>'),
  copa: svg('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>'),
  inicio: svg('<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'),
  historial: svg('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>'),
  progreso: svg('<path d="M3 20h18M6 16l4-5 3 3 6-8"/>'),
  papelera: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>'),
  desliza: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 6l-6 6 6 6M19 6l-6 6 6 6"/></svg>',
  corona: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>',
  copiar: svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>'),
  lapiz: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
  peso: svg('<path d="M5 7h14l2 13H3z"/><circle cx="12" cy="4" r="2"/><path d="M12 11v4"/>'),
  ejercicios: svg('<path d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12"/>'),
};
const prBadge = (txt, medalla = 'oro') => `<span class="pr ${medalla}"><span aria-label="${{ oro: 'Oro', plata: 'Plata', bronce: 'Bronce' }[medalla]}">${{ oro: '🥇', plata: '🥈', bronce: '🥉' }[medalla]}</span>${esc(txt)}</span>`;

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), 2600);
}

/* ---------- Almacenamiento local (IndexedDB) ---------- */
const DB = (() => {
  let p;
  const abrir = () => p ||= new Promise((res, rej) => {
    const r = indexedDB.open('entreno', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  async function tx(modo, fn) {
    const db = await abrir();
    return new Promise((res, rej) => {
      const t = db.transaction('kv', modo);
      const req = fn(t.objectStore('kv'));
      t.oncomplete = () => res(req ? req.result : undefined);
      t.onerror = () => rej(t.error);
    });
  }
  return {
    get: k => tx('readonly', s => s.get(k)),
    set: (k, v) => tx('readwrite', s => s.put(v, k)),
  };
})();

/* ---------- Estado y esquema de la hoja ---------- */
const TABLAS = ['categorias', 'ejercicios', 'entrenos', 'pesos', 'rutinas'];
const ESQUEMA = {
  categorias: { json: [], num: ['color', 'descanso'] },     // descanso en segundos (0 = el general)
  ejercicios: { json: ['ajustes'], num: ['descanso', 'corporal'] }, // descanso 0 = el de su categoría · corporal 1 = suma el peso corporal
                                                                  // ajustes = { rir: 0..5 | 'u', min, max, inc } (ver ajustesDe)
  entrenos: { json: ['series'], num: [] },
  pesos: { json: [], num: ['kg'] },
  rutinas: { json: ['ejercicios'], num: [] },
};
const S = { categorias: {}, ejercicios: {}, entrenos: {}, pesos: {}, rutinas: {}, pendientes: {}, ultimaSync: null, sembrado: false };
let CONFIG = null;
let VERSION_DATOS = 0;   // sube con cada cambio; invalida cálculos en caché
const guardarEstado = () => DB.set('estado', S);

function marcar(tabla, reg) {
  reg.modificado = ahora();
  S[tabla][reg.id] = reg;
  S.pendientes[`${tabla}:${reg.id}`] = reg.modificado;
  VERSION_DATOS++;
  guardarEstado();
  programarSync(300);
}

function deHoja(tabla, r) {
  const o = { ...r, borrado: r.borrado === '1' };
  for (const k of ESQUEMA[tabla].json) o[k] = parseJSON(r[k], k === 'ajustes' ? {} : []);
  for (const k of ESQUEMA[tabla].num) o[k] = aNum(r[k]) ?? 0;
  return o;
}
function aHoja(tabla, r) {
  const o = { ...r, borrado: r.borrado ? '1' : '' };
  for (const k of ESQUEMA[tabla].json) o[k] = JSON.stringify(r[k]);
  for (const k of ESQUEMA[tabla].num) o[k] = r[k] ? String(r[k]) : '';
  return o;
}

/* ---------- Consultas ---------- */
const vivos = tabla => Object.values(S[tabla]).filter(x => !x.borrado);
/** El orden que eliges arrastrando (categorías, ejercicios, rutinas). Va a la hoja como una fila especial de «rutinas»
 * (id ORDEN_ID), con la lista «ejercicios» = ['c:idCategoria', 'e:idEjercicio', 'r:idRutina', …] en orden. */
const ORDEN_ID = 'orden-listas';
let ordenCache = { v: -1, m: null };
function posOrden(clave) {
  if (ordenCache.v !== VERSION_DATOS || !ordenCache.m) {
    const l = S.rutinas[ORDEN_ID] && !S.rutinas[ORDEN_ID].borrado && Array.isArray(S.rutinas[ORDEN_ID].ejercicios) ? S.rutinas[ORDEN_ID].ejercicios : [];
    ordenCache = { v: VERSION_DATOS, m: new Map(l.map((k, i) => [k, i])) };
  }
  return ordenCache.m.get(clave) ?? 1e9;
}
const porOrden = (pref, a, b) => posOrden(`${pref}:${a.id}`) - posOrden(`${pref}:${b.id}`);
/** Guarda el orden de una lista (pref 'c', 'e' o 'r'); lo de las otras listas se queda igual */
function guardarOrden(pref, ids) {
  const r = S.rutinas[ORDEN_ID];
  const resto = (r && !r.borrado && Array.isArray(r.ejercicios) ? r.ejercicios : []).filter(k => !k.startsWith(`${pref}:`));
  marcar('rutinas', { id: ORDEN_ID, nombre: 'Orden de listas (no borrar)', ejercicios: [...resto, ...ids.map(id => `${pref}:${id}`)], creado: r?.creado || ahora(), borrado: false });
}
const categorias = () => vivos('categorias').sort((a, b) => porOrden('c', a, b) || a.creado.localeCompare(b.creado));
const categoria = id => (S.categorias[id] && !S.categorias[id].borrado ? S.categorias[id] : { id: '', nombre: 'Sin categoría', color: 0 });
const ejercicios = catId => vivos('ejercicios').filter(e => catId === undefined || e.categoriaId === catId)
  .sort((a, b) => porOrden('e', a, b) || nomCorto(a).localeCompare(nomCorto(b), 'es'));
const ejercicio = id => S.ejercicios[id] || { id, nombre: '(ejercicio borrado)', categoriaId: '' };
/** Para mostrar: el grupo muscular delante («Hombros - Mancuernas»). El ejercicio se sigue llamando solo «Mancuernas». */
const nomEj = x => (x.categoriaId && S.categorias[x.categoriaId] && !S.categorias[x.categoriaId].borrado ? `${S.categorias[x.categoriaId].nombre} - ${nomCorto(x)}` : nomCorto(x));
/** El nombre del ejercicio (sin el grupo delante). Las variantes se escriben en el propio nombre. */
const nomCorto = x => x.nombre;
const colorCat = c => (c && c.color ? `var(--c${c.color})` : 'var(--muted)');
const colorEj = id => colorCat(categoria(ejercicio(id).categoriaId));
/** Segundos de descanso de un ejercicio: el suyo, si no el de su categoría, si no el general */
const descansoDe = id => ejercicio(id).descanso || categoria(ejercicio(id).categoriaId).descanso || leerLocal('descanso', 90) || 90;
const fmtSeg = s => (s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${pad(s % 60)}`);
const OPCIONES_DESCANSO = [30, 45, 60, 75, 90, 120, 150, 180, 240, 300];
/** Chips para elegir descanso; 0 = heredar (etiqueta indica de dónde) */
const selectorDescanso = (valor, heredado) => `<div class="chips" id="sel-descanso">
  <button type="button" class="chip ${!valor ? 'on' : ''}" data-desc="0">${esc(heredado)}</button>
  ${OPCIONES_DESCANSO.map(s => `<button type="button" class="chip ${valor === s ? 'on' : ''}" data-desc="${s}">${fmtSeg(s)}</button>`).join('')}</div>`;
function bindSelectorDescanso(alCambiar) {
  $('#sel-descanso').onclick = ev => {
    const b = ev.target.closest('[data-desc]');
    if (!b) return;
    $$('#sel-descanso .chip').forEach(c => c.classList.toggle('on', c === b));
    alCambiar(+b.dataset.desc);
  };
}
/** Entrenos visibles (ni borrados ni de ejercicios borrados) */
const entrenos = () => vivos('entrenos').filter(e => S.ejercicios[e.ejercicioId] && !S.ejercicios[e.ejercicioId].borrado);
const ordenCron = (a, b) => a.fecha.localeCompare(b.fecha) || a.creado.localeCompare(b.creado);
const entrenosDe = ejId => entrenos().filter(e => e.ejercicioId === ejId).sort(ordenCron);
const enRango = (lista, desde, hasta) => lista.filter(e => e.fecha >= desde && e.fecha <= hasta);
const pesos = () => vivos('pesos').sort((a, b) => a.fecha.localeCompare(b.fecha));
const rutinas = () => vivos('rutinas').filter(r => r.id !== PLAN_ID && r.id !== ORDEN_ID).sort((a, b) => porOrden('r', a, b) || a.nombre.localeCompare(b.nombre, 'es'));

/* ---------- Plan semanal ----------
 * Se guarda en la pestaña «rutinas» como una fila especial (id PLAN_ID) cuya lista «ejercicios»
 * son 7 ids de rutina, de lunes a domingo ('' = descanso). Así se sincroniza sin tocar el script. */
const PLAN_ID = 'plan-semanal';
const DIAS_SEM = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const idxDia = f => (deISO(f).getDay() + 6) % 7;
function plan() {
  const p = S.rutinas[PLAN_ID];
  const l = p && !p.borrado && Array.isArray(p.ejercicios) ? p.ejercicios : [];
  return DIAS_SEM.map((_, i) => { const r = S.rutinas[l[i]]; return r && !r.borrado ? r : null; });
}
const rutinaDelDia = f => plan()[idxDia(f)];

/* Plan de partida (una sola vez): rutinas hechas con los ejercicios que ya había en la hoja.
 * Solo se crea si están todos esos ejercicios y nunca ha existido un plan. */
const PLAN_INICIAL = {
  ej: {
    press: '7320ac68-a982-49a9-97bd-49e897954589', cross: '6cca4ae5-c089-40f5-baa9-a3d97db9d717',
    extPolea: '0e26e827-4398-4bbf-9ab9-a3b46d50bbff', tricBaja: '0e26e827-4398-4bbf-9ab9-a3b46d50bbff',
    pullPecho: '6f334e7a-f767-4ea6-a455-bea37d6105c4', pullBiceps: 'ba4bd4bf-5930-45ca-bbdd-2a9536805637',
    remo: '1cfa4a49-d617-49cc-8b6e-a6479f9f2d86', apertura: '7ddb7ee5-d7de-4735-87c8-71fc29033a0c',
    dominadas: '36451d1b-1b80-4e6c-9e6f-f1f4379c23da', bicMancuernas: '633632dd-455b-44cb-88d3-32123a903f60',
    hombMaquina: '6c3f99b6-13d4-4530-a0f7-89540b59d26f', hombMancuernas: 'a56c1277-9dd2-40eb-a6bd-ec3af2cbc185',
    sentadillas: 'f7a6e6a6-dcd6-4487-b321-4f03fda3dabf', zancadas: '53e1c0a7-b122-4df6-ae8f-8ccda30041a7',
    unaPierna: '51d9cc5d-7878-4d88-97a1-6ce04ed2f92e', gemelos: '685b4742-e88b-431d-960c-d6da739329c3',
    abdominales: '51965f2a-7d3a-4237-9c93-6d2df90deb3f',
  },
  // [id, nombre, ejercicios]. La de lunes es tu rutina «Día de Pecho+Tríceps» (se le añade un ejercicio).
  rutinas: [
    ['4347e0d8-a3c8-4d6c-863c-033bcd2081bb', 'Día de Pecho+Tríceps', ['press', 'cross', 'extPolea', 'tricBaja']],
    ['rut-piernas', 'Piernas', ['sentadillas', 'zancadas', 'unaPierna', 'gemelos']],
    ['rut-espalda-biceps', 'Espalda + Bíceps', ['pullPecho', 'remo', 'apertura', 'pullBiceps', 'bicMancuernas']],
    ['rut-hombros-core', 'Hombros + Core', ['hombMaquina', 'hombMancuernas', 'abdominales']],
    ['rut-torso', 'Torso completo', ['press', 'remo', 'cross', 'pullPecho', 'extPolea']],
    ['rut-piernas-core', 'Piernas + Core', ['sentadillas', 'zancadas', 'gemelos', 'abdominales']],
    ['rut-dominadas-brazos', 'Dominadas, bíceps y hombros', ['dominadas', 'bicMancuernas', 'hombMancuernas']],
  ],
};
/** v33: «Extensión en polea» y «Triceps Polea Baja ^ Grip» eran el mismo ejercicio: se quedan en uno, «Polea ^ grip»,
 * con los registros de los dos. Se hace una sola vez (cuando aún existen los dos). */
const POLEA_QUEDA = '0e26e827-4398-4bbf-9ab9-a3b46d50bbff', POLEA_SE_VA = '85ad1128-c05f-4553-8107-160435bcdb96';
function unificarPoleas() {
  const queda = S.ejercicios[POLEA_QUEDA], va = S.ejercicios[POLEA_SE_VA];
  if (!queda || queda.borrado || !va || va.borrado) return false;
  marcar('ejercicios', { ...queda, nombre: 'Polea ^ grip' });
  for (const e of Object.values(S.entrenos)) if (e.ejercicioId === POLEA_SE_VA) marcar('entrenos', { ...e, ejercicioId: POLEA_QUEDA });
  for (const r of Object.values(S.rutinas)) {
    if (r.id === PLAN_ID || r.id === ORDEN_ID || !r.ejercicios?.includes(POLEA_SE_VA)) continue;
    marcar('rutinas', { ...r, ejercicios: [...new Set(r.ejercicios.map(id => (id === POLEA_SE_VA ? POLEA_QUEDA : id)))] });
  }
  marcar('ejercicios', { ...va, borrado: true });
  // Tablas de pesos (de este móvil): si solo tenía tabla el que se va, pasa al que queda
  const m = tablaEjMap();
  if (m[POLEA_SE_VA] && !m[POLEA_QUEDA]) asignarTablas(POLEA_QUEDA, tablasDeEj(POLEA_SE_VA, m));
  // Rutina empezada o registro a medias con el que se va
  const ses = leerLocal('sesion', null);
  if (ses?.items?.some(it => it.ejercicioId === POLEA_SE_VA)) {
    const ya = ses.items.some(it => it.ejercicioId === POLEA_QUEDA);
    ses.items = ya ? ses.items.filter(it => it.ejercicioId !== POLEA_SE_VA) : ses.items.map(it => (it.ejercicioId === POLEA_SE_VA ? { ...it, ejercicioId: POLEA_QUEDA } : it));
    guardarLocal('sesion', ses);
  }
  const b = leerLocal('borrador', null);
  if (b && b.ejercicioId === POLEA_SE_VA) guardarLocal('borrador', { ...b, ejercicioId: POLEA_QUEDA });
  return true;
}
/** v43: sin variantes. Las que había pasan al nombre («Press Máquina · Agarre bajo») y cada una queda como ejercicio normal. */
function quitarVariantes() {
  for (const x of vivos('ejercicios')) {
    const a = x.ajustes && typeof x.ajustes === 'object' && !Array.isArray(x.ajustes) ? x.ajustes : null;
    if (!a || (a.variante === undefined && a.base === undefined)) continue;
    const { variante, base, ...resto } = a;
    const v = String(variante || '').trim();
    const nombre = v && !x.nombre.toLowerCase().includes(v.toLowerCase()) ? `${x.nombre} · ${v}` : x.nombre;
    marcar('ejercicios', { ...x, nombre, ajustes: resto });
  }
}
function sembrarPlan() {
  if (S.rutinas[PLAN_ID] || leerLocal('planSembrado', false)) return false;
  const P = PLAN_INICIAL;
  if (!Object.values(P.ej).every(id => S.ejercicios[id] && !S.ejercicios[id].borrado)) return false;
  for (const [id, nombre, ejs] of P.rutinas) {
    const ya = S.rutinas[id];
    marcar('rutinas', { id, nombre: ya && !ya.borrado ? ya.nombre : nombre, ejercicios: [...new Set(ejs.map(k => P.ej[k]))], creado: ya?.creado || ahora(), borrado: false });
  }
  marcar('rutinas', { id: PLAN_ID, nombre: 'Plan semanal', ejercicios: P.rutinas.map(r => r[0]), creado: ahora(), borrado: false });
  guardarLocal('planSembrado', true);
  return true;
}
const pendiente = (tabla, id) => !!S.pendientes[`${tabla}:${id}`];

/* ---------- Métricas y récords ---------- */
const NOMBRE_METRICA = { pesoMax: 'Peso máximo', rm: '1RM estimado', vol: 'Volumen', serieVol: 'Mejor serie', repsMax: 'Repeticiones', volDia: 'Volumen del día', volSemana: 'Volumen de la semana' };
/* Medallas: oro = mejor marca de siempre; plata = la mejor del último año; bronce = la mejor de los últimos 3 meses */
const MEDALLAS = { oro: { e: '🥇', t: 'Oro', d: 'récord histórico' }, plata: { e: '🥈', t: 'Plata', d: 'mejor del último año' }, bronce: { e: '🥉', t: 'Bronce', d: 'mejor de los últimos 3 meses' } };
const RANGO_MEDALLA = { oro: 3, plata: 2, bronce: 1 };
/** Nombre de un récord: «Peso máximo», «Volumen de pecho en el día»… */
const nombrePR = p => (p.k === 'volDia' ? `Volumen de ${p.cat.toLowerCase()} en el día` : p.k === 'volSemana' ? `Volumen de ${p.cat.toLowerCase()} en la semana` : p.k === 'vol' ? 'Volumen del ejercicio' : NOMBRE_METRICA[p.k]);
/** La mejor medalla de una lista de récords */
const mejorMedalla = prs => (prs || []).reduce((m, p) => (!m || RANGO_MEDALLA[p.medalla] > RANGO_MEDALLA[m] ? p.medalla : m), null);
/** ¿Qué medalla gana «valor» frente a las marcas anteriores [{ f, v }]? { medalla, antes } o null */
function medallaDe(valor, previas, fecha) {
  if (!(valor > 0) || !previas.length) return null;
  const fAnio = masDias(fecha, -365), fTri = masDias(fecha, -91);
  let todo = 0, anio = 0, tri = 0, hayAnio = false, hayTri = false;
  for (const p of previas) {
    if (p.v > todo) todo = p.v;
    if (p.f >= fAnio) { hayAnio = true; if (p.v > anio) anio = p.v; }
    if (p.f >= fTri) { hayTri = true; if (p.v > tri) tri = p.v; }
  }
  if (todo > 0 && valor > todo + 1e-9) return { medalla: 'oro', antes: todo };
  if (hayAnio && anio > 0 && valor > anio + 1e-9) return { medalla: 'plata', antes: anio };
  if (hayTri && tri > 0 && valor > tri + 1e-9) return { medalla: 'bronce', antes: tri };
  return null;
}
/** Fuerza relativa: kilos ÷ peso corporal, p. ej. "1,25×" (levantas 1,25 veces lo que pesas) */
const fmtRel = n => `${NF.format(Math.round(n * 100) / 100)}×`;
/** 1RM (u otra marca) dividida entre el peso corporal de ese día o el más cercano: { v, pc } o null */
const relativa = (kg, fecha) => { const pc = pesoCorporalEn(fecha); return pc && kg > 0 ? { v: kg / pc.kg, pc } : null; };
const FMT_METRICA = { pesoMax: fmtKg, rm: fmtKg, vol: fmtVol, serieVol: fmtVol, repsMax: n => `${fmtN(n)} reps`, volDia: fmtVol, volSemana: fmtVol };

/** Peso corporal registrado más cerca de una fecha (el mismo día si lo hay): { kg, fecha } o null */
let cachePC = { v: -1 };
function pesoCorporalEn(fecha) {
  if (cachePC.v !== VERSION_DATOS) cachePC = { v: VERSION_DATOS, lista: pesos(), memo: {} };
  if (fecha in cachePC.memo) return cachePC.memo[fecha];
  const t = deISO(fecha).getTime();
  let mejor = null, dist = Infinity;
  for (const p of cachePC.lista) {
    const d = Math.abs(deISO(p.fecha).getTime() - t);
    if (d < dist || (d === dist && p.fecha < fecha)) { mejor = p; dist = d; }   // empate: el de antes
  }
  return (cachePC.memo[fecha] = mejor && { kg: mejor.kg, fecha: mejor.fecha });
}
/** Kilos totales de una serie: los escritos (extra, pueden ser negativos) + el peso corporal si está marcado */
const cargaDe = (s, fecha) => (s.kg || 0) + (s.c ? pesoCorporalEn(fecha)?.kg || 0 : 0);
/** Texto del peso de una serie: "22,5", "PC", "PC + 5", "PC − 10" */
const textoKg = s => (!s.c ? fmtN(s.kg) : !s.kg ? 'PC' : `PC ${s.kg > 0 ? '+' : '−'} ${fmtN(Math.abs(s.kg))}`);

/* ---------- Fallo / recámara ----------
 * Cada serie guarda rir: 0 = al fallo, n = guardaste n repeticiones en la recámara (las series antiguas no lo tienen).
 * Cada ejercicio elige qué sale por defecto (ajustes.rir): un número fijo, o 'u' = lo que hiciste la última vez. */
const ajustesDe = id => { const a = ejercicio(id).ajustes; return a && typeof a === 'object' && !Array.isArray(a) ? a : {}; };
function rirInicial(ejId, previas, i) {
  const a = ejId ? ajustesDe(ejId).rir : 0;
  if (a === 'u') return (previas?.[i] || previas?.at(-1))?.rir ?? 0;
  return a ?? 0;
}
const OPCIONES_RIR = [0, 1, 2, 3, 4, 5];
const textoRir = n => (n == null ? '' : n === 0 ? 'fallo' : `R${n}`);   // R2 = 2 en la recámara

function metricas(e) {
  let reps = 0, vol = 0, pesoMax = 0, rm = 0, repsMax = 0, serieVol = 0;
  for (const s of e.series) {
    const r = s.r || 0, kg = Math.max(0, cargaDe(s, e.fecha));
    reps += r; vol += r * kg;
    if (r * kg > serieVol) serieVol = r * kg;
    if (kg > pesoMax) pesoMax = kg;
    if (r > repsMax) repsMax = r;
    if (kg > 0 && r > 0) rm = Math.max(rm, r === 1 ? kg : kg * (1 + r / 30));   // fórmula de Epley
  }
  return { series: e.series.length, reps, vol, pesoMax, rm: Math.round(rm * 10) / 10, repsMax, serieVol };
}

/** Métricas de récord de un ejercicio (con peso o sin peso) */
const METRICAS_PR = sinPeso => (sinPeso ? ['repsMax'] : ['pesoMax', 'serieVol', 'vol', 'rm']);
/** Recorre los entrenos en orden y marca los que batieron un récord, con su medalla.
 *  Por ejercicio: peso máximo, mejor serie (reps × kg), volumen del ejercicio y 1RM (o reps, sin peso).
 *  Por grupo muscular: volumen del día y de la semana (lunes a domingo); cuenta en el entreno que lo supera. */
let cacheRec = { v: -1 };
function records() {
  if (cacheRec.v === VERSION_DATOS) return cacheRec;
  const porEj = {}, prs = {}, hist = {}, diaCat = {}, semCat = {};
  const lista = entrenos().sort(ordenCron);
  const anotar = (e, pr) => (prs[e.id] ||= []).push(pr);
  // Para el grupo: el total de antes y de después de este entreno; solo cuenta si sube de medalla
  const grupo = (e, k, tabla, clave, cat, vol) => {
    const t = tabla[cat] ||= {};
    const previas = Object.entries(t).filter(([f]) => f < clave).map(([f, v]) => ({ f, v }));
    const antes = t[clave] || 0, despues = antes + vol;
    t[clave] = despues;
    const mA = medallaDe(antes, previas, e.fecha), mD = medallaDe(despues, previas, e.fecha);
    if (mD && (!mA || RANGO_MEDALLA[mD.medalla] > RANGO_MEDALLA[mA.medalla])) anotar(e, { k, valor: despues, antes: mD.antes, medalla: mD.medalla, cat: categoria(cat).nombre });
  };
  for (const e of lista) {
    const est = porEj[e.ejercicioId] ||= { mejor: { pesoMax: 0, rm: 0, vol: 0, repsMax: 0, serieVol: 0 }, fechas: {}, n: 0 };
    const h = hist[e.ejercicioId] ||= {};
    const m = metricas(e);
    for (const k of METRICAS_PR(m.pesoMax === 0)) {
      const med = medallaDe(m[k], h[k] || [], e.fecha);
      if (med) anotar(e, { k, valor: m[k], ...med });
    }
    for (const k of ['pesoMax', 'rm', 'vol', 'repsMax', 'serieVol']) {
      (h[k] ||= []).push({ f: e.fecha, v: m[k] });
      if (m[k] > est.mejor[k] + 1e-9) { est.mejor[k] = m[k]; est.fechas[k] = e.fecha; }
    }
    est.n++;
    const cat = ejercicio(e.ejercicioId).categoriaId;
    if (cat && S.categorias[cat] && m.vol > 0) {
      grupo(e, 'volDia', diaCat, e.fecha, cat, m.vol);
      grupo(e, 'volSemana', semCat, lunesDe(e.fecha), cat, m.vol);
    }
  }
  for (const id in prs) prs[id].sort((x, y) => RANGO_MEDALLA[y.medalla] - RANGO_MEDALLA[x.medalla]);
  cacheRec = { v: VERSION_DATOS, porEj, prs, hist };
  return cacheRec;
}
/** Insignias de récord de un entreno; si son muchos, una por medalla («3 récords») */
function badgesPR(id) {
  const l = records().prs[id] || [];
  if (l.length <= 2) return l.map(p => prBadge(nombrePR(p), p.medalla)).join('');
  return ['oro', 'plata', 'bronce'].map(m => { const n = l.filter(p => p.medalla === m).length; return n ? prBadge(n > 1 ? `${n} récords` : nombrePR(l.find(p => p.medalla === m)), m) : ''; }).join('');
}
/** Texto de un récord en una línea: «🥇 Peso máximo: 40 kg» */
const lineaPR = p => `${MEDALLAS[p.medalla].e} ${nombrePR(p)}: ${FMT_METRICA[p.k](p.valor)}`;

/** Hoja con los récords de un entreno: cuál, cuánto, cuánto tenías antes y qué significa cada medalla */
function verPRs(id) {
  const e = S.entrenos[id], l = records().prs[id] || [];
  if (!e || !l.length) return;
  const c = document.createElement('div');
  c.className = 'celebra';
  c.innerHTML = `<div class="caja resumen hoja-prs" role="dialog" aria-label="Récords">
    <h2>${l.length === 1 ? '1 récord' : `${l.length} récords`}</h2><p>${esc(nomEj(ejercicio(e.ejercicioId)))} · ${esc(fechaCorta(e.fecha))}</p>
    <ul class="logros">${l.map(p => `<li><span class="copa medalla" aria-hidden="true">${MEDALLAS[p.medalla].e}</span><div>
      <b>${esc(nombrePR(p))}: ${FMT_METRICA[p.k](p.valor)}</b>
      <small>${p.antes ? `Antes: ${FMT_METRICA[p.k](p.antes)} · ${pctTxt(p.valor, p.antes)}` : 'Primera marca'} · ${MEDALLAS[p.medalla].t}: ${MEDALLAS[p.medalla].d}</small></div></li>`).join('')}</ul>
    <p class="nota">Peso máximo: el más alto de una serie · Mejor serie: reps × kg de tu mejor serie · Volumen: reps × kg de todas las series · 1RM: lo que podrías levantar una vez (fórmula de Epley) · Volumen del grupo: lo de todo el grupo muscular ese día o esa semana.</p>
    <button class="btn primario ancho" type="button">Cerrar</button></div>`;
  c.onclick = ev => { if (ev.target === c || ev.target.closest('button')) c.remove(); };
  document.body.append(c);
}

function resumenSeries(e) {
  const s = e.series;
  if (!s.length) return '';
  const mismoRir = s.every(x => x.rir === s[0].rir);
  const iguales = s.every(x => x.r === s[0].r && x.kg === s[0].kg && !!x.c === !!s[0].c);
  const pc = s.some(x => x.c) && pesoCorporalEn(e.fecha);
  const total = pc && iguales ? ` (${fmtKg(cargaDe(s[0], e.fecha))})` : '';
  // fallo/recámara: "· fallo", "· R2" o, si cambia entre series, "· R2/R1/fallo"
  const rir = s.some(x => x.rir != null) ? ` · ${mismoRir ? textoRir(s[0].rir) : s.map(x => textoRir(x.rir) || '?').join('/')}` : '';
  if (iguales) return `${s.length} × ${fmtN(s[0].r)}${s[0].kg || s[0].c ? ` · ${textoKg(s[0])} kg${total}` : ' reps'}${rir}`;
  const conPeso = s.some(x => x.kg || x.c);
  return s.map(x => (conPeso ? `${fmtN(x.r)}×${textoKg(x)}` : `${fmtN(x.r)}`)).join(' · ') + (conPeso ? ' kg' : ' reps') + rir;
}

/* ---------- Sincronización ---------- */
let sincronizando = false, otraVez = false, estadoSync = 'ok', ultimoError = '', timerSync;

async function api(cuerpo) {
  const r = await fetch(CONFIG.url, { method: 'POST', body: JSON.stringify({ ...cuerpo, clave: CONFIG.clave }) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  let j;
  try { j = await r.json(); } catch { throw new Error('La URL no devuelve datos válidos. ¿Está bien publicada?'); }
  if (!j.ok) throw new Error(j.error || 'Error desconocido');
  return j;
}
function programarSync(ms = 0) { clearTimeout(timerSync); timerSync = setTimeout(sincronizar, ms); }
const numPendientes = () => Object.keys(S.pendientes).length;

async function sincronizar() {
  if (!CONFIG?.url) { estadoSync = 'local'; return pintarEstado(); }
  if (sincronizando) { otraVez = true; return; }
  if (!navigator.onLine) { estadoSync = 'offline'; return pintarEstado(); }
  const errorAntes = estadoSync === 'error';
  sincronizando = true; estadoSync = 'sync'; pintarEstado();
  const antes = JSON.stringify(TABLAS.map(t => S[t]));
  try {
    const enviados = { ...S.pendientes };
    const cambios = Object.keys(enviados).map(k => {
      const [tabla, id] = k.split(':');
      return S[tabla]?.[id] && { tabla, datos: aHoja(tabla, S[tabla][id]) };
    }).filter(Boolean);
    const res = await api({ accion: 'sync', cambios });
    for (const k of Object.keys(enviados)) if (S.pendientes[k] === enviados[k]) delete S.pendientes[k];
    for (const tabla of TABLAS) {
      const nuevo = {};
      for (const r of res[tabla] || []) { const o = deHoja(tabla, r); nuevo[o.id] = o; }
      for (const k of Object.keys(S.pendientes)) {
        const [t, id] = k.split(':');
        if (t === tabla && S[tabla][id]) nuevo[id] = S[tabla][id];
      }
      S[tabla] = nuevo;
    }
    S.ultimaSync = ahora();
    if (sembrar()) { /* la siembra ya programa otra sincronización */ }
    sembrarPlan();
    unificarPoleas();
    quitarVariantes();
    await guardarEstado();
    estadoSync = numPendientes() ? 'pendiente' : 'ok';
    ultimoError = '';
  } catch (e) {
    estadoSync = !navigator.onLine || e instanceof TypeError ? 'offline' : 'error';
    ultimoError = e.message;
    console.warn('Sync:', e);
  } finally {
    sincronizando = false;
    pintarEstado();
    if (JSON.stringify(TABLAS.map(t => S[t])) !== antes) { VERSION_DATOS++; if (!vistaActual.formulario) render(); }
    else if (errorAntes !== (estadoSync === 'error') && !vistaActual.formulario) render();   // mostrar/quitar el aviso
    if (otraVez) { otraVez = false; programarSync(); }
  }
}

function textoEstado() {
  const n = numPendientes();
  const pl = n > 1 ? 's' : '';
  switch (estadoSync) {
    case 'local': return 'Solo en este móvil';
    case 'sync': return 'Sincronizando…';
    case 'offline': return n ? `Sin conexión · ${n} pendiente${pl}` : 'Sin conexión';
    case 'error': return n ? `Error · ${n} pendiente${pl}` : 'Error al sincronizar';
    case 'pendiente': return `${n} pendiente${pl}`;
    default: return 'Sincronizado';
  }
}
function pintarEstado() {
  const el = $('#sync');
  if (!el) return;
  if (estadoSync === 'ok' && numPendientes()) estadoSync = 'pendiente';
  el.className = 'sync e-' + estadoSync;
  el.textContent = textoEstado();
  el.title = ultimoError || '';
}

/* ---------- Datos iniciales ---------- */
const SEMILLA = [
  ['Pecho', ['Press de banca', 'Press inclinado con mancuernas', 'Aperturas con mancuernas']],
  ['Espalda', ['Dominadas', 'Remo con barra', 'Jalón al pecho']],
  ['Hombros', ['Press militar', 'Elevaciones laterales']],
  ['Piernas', ['Sentadilla', 'Peso muerto', 'Prensa de piernas']],
  ['Bíceps', ['Curl con barra', 'Curl martillo']],
  ['Tríceps', ['Fondos', 'Extensión en polea']],
  ['Core', ['Abdominales', 'Rueda abdominal']],
];
/** Crea categorías y ejercicios de ejemplo la primera vez (solo si la hoja está vacía). */
function sembrar(forzar) {
  if (forzar ? vivos('categorias').length : S.sembrado || vivos('categorias').length || Object.keys(S.categorias).length) { S.sembrado = true; return false; }
  const base = Date.now();
  SEMILLA.forEach(([nombre, ejs], i) => {
    const cat = { id: uid(), nombre, color: i + 1, creado: new Date(base + i).toISOString(), borrado: false };
    marcar('categorias', cat);
    ejs.forEach(n => marcar('ejercicios', { id: uid(), nombre: n, categoriaId: cat.id, creado: ahora(), borrado: false }));
  });
  S.sembrado = true;
  return true;
}

/* ---------- Gráficas (SVG propio, sin librerías) ---------- */
function escala(min, max, n = 4) {
  if (min === max) { const d = Math.abs(min) * 0.1 || 1; min -= d; max += d; }
  const paso0 = (max - min) / n;
  const mag = 10 ** Math.floor(Math.log10(paso0));
  const norm = paso0 / mag;
  const paso = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / paso) * paso, hi = Math.ceil(max / paso) * paso;
  const ticks = [];
  for (let v = lo; v <= hi + paso / 2; v += paso) ticks.push(Math.round(v * 1e6) / 1e6);
  return { lo, hi: hi === lo ? lo + paso : hi, ticks };
}
const sinDatos = (msg = 'Todavía no hay datos para esta gráfica.') => `<div class="vacio" style="padding:22px 8px">${msg}</div>`;

function tablaDatos(cabeceras, filas) {
  if (!filas.length) return '';
  return `<details class="datos"><summary>Ver datos</summary><table>
    <tr>${cabeceras.map(c => `<th>${esc(c)}</th>`).join('')}</tr>
    ${filas.map(f => `<tr>${f.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></details>`;
}

/**
 * Línea en el tiempo. puntos: [{x:'AAAA-MM-DD', y, tip?, pr?}]
 */
function graficoLinea({ puntos, color = 'var(--c1)', fmtY = fmtN, cero = false, alto = 190, nombre = '', refs = [] }) {
  if (!puntos.length) return sinDatos();
  const W = 340, H = alto, L = 40, R = 12, T = 12, B = 24;
  const xs = puntos.map(p => deISO(p.x).getTime());
  let x0 = Math.min(...xs), x1 = Math.max(...xs);
  if (x0 === x1) { x0 -= 3 * 864e5; x1 += 3 * 864e5; }
  const ys = puntos.map(p => p.y);
  // Referencias (líneas de puntos): las que caen dentro de tus datos y la más cercana por debajo y por encima
  const rs = refs.slice().sort((a, b) => a.y - b.y), yMin = Math.min(...ys), yMax = Math.max(...ys);
  const visibles = rs.filter((r, i) => (r.y >= yMin && r.y <= yMax) || (r.y < yMin && !(rs[i + 1]?.y < yMin)) || (r.y > yMax && !(rs[i - 1]?.y > yMax)));
  const { lo, hi, ticks } = escala(cero ? 0 : Math.min(...ys, ...visibles.map(r => r.y)), Math.max(...ys, ...visibles.map(r => r.y)));
  const sx = t => L + (t - x0) / (x1 - x0) * (W - L - R);
  const sy = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const pts = puntos.map((p, i) => ({ ...p, cx: sx(xs[i]), cy: sy(p.y) }));
  const camino = pts.map((p, i) => `${i ? 'L' : 'M'}${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join('');
  const marcas = pts.length <= 40;
  const etiquetasX = [pts[0], pts.length > 2 ? pts[Math.floor(pts.length / 2)] : null, pts.length > 1 ? pts.at(-1) : null].filter(Boolean);
  return `<div class="grafico"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(nombre)}">
    ${ticks.map(v => `<line class="${v === lo && cero ? 'baseline' : 'grid'}" x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}"/>
      <text class="eje" x="${L - 6}" y="${sy(v) + 3.5}" text-anchor="end">${fmtEje(v)}</text>`).join('')}
    ${etiquetasX.map((p, i, a) => `<text class="eje" x="${p.cx}" y="${H - 6}" text-anchor="${i === 0 && a.length > 1 ? 'start' : i === a.length - 1 && a.length > 1 ? 'end' : 'middle'}">${fechaCorta(p.x)}</text>`).join('')}
    ${visibles.map((r, i, a) => `<line class="ref" x1="${L}" x2="${W - R}" y1="${sy(r.y)}" y2="${sy(r.y)}"/>
      ${i && Math.abs(sy(r.y) - sy(a[i - 1].y)) < 11 ? '' : `<text class="ref-txt" x="${W - R}" y="${sy(r.y) - 3}" text-anchor="end">${esc(r.nombre)} · ${fmtY(r.y)}</text>`}`).join('')}
    <line class="cruz" y1="${T}" y2="${H - B}" x1="0" x2="0" visibility="hidden"/>
    <path class="linea" d="${camino}" style="stroke:${color}"/>
    ${pts.map((p, i) => (p.pr ? `<circle class="marca-pr" cx="${p.cx}" cy="${p.cy}" r="5.5"/>`
      : marcas || i === pts.length - 1 ? `<circle class="marca" cx="${p.cx}" cy="${p.cy}" r="4" style="fill:${color}"/>` : '')).join('')}
    ${pts.map(p => `<circle class="hit" cx="${p.cx}" cy="${p.cy}" r="14" data-cx="${p.cx}" data-tip="${esc(p.tip || `${fechaCorta(p.x, true)}\n${fmtY(p.y)}`)}"/>`).join('')}
  </svg><div class="tip" hidden></div></div>`;
}

/**
 * Varias líneas en el mismo eje de tiempo. lineas: [{id, nombre, color, discontinua?, puntos:[{x, y, tip}]}]
 * modo 'pct': y = % de cambio (las líneas se comparan entre sí aunque midan cosas distintas); p.pct siempre es el %.
 * modo 'kg': y = kilos (todas las líneas en la misma unidad, un solo eje).
 * modo 'rel': y = veces tu peso corporal (fuerza relativa).
 */
function graficoVarias({ lineas, desde, hasta, alto = 230, nombre = '', modo = 'pct' }) {
  const conDatos = lineas.filter(l => l.puntos.length);
  if (!conDatos.length) return sinDatos('Elige abajo qué quieres ver. Cada ejercicio necesita al menos un registro en el periodo.');
  const W = 340, H = alto, L = 40, R = 12, T = 12, B = 24;
  let x0 = deISO(desde).getTime(), x1 = deISO(hasta).getTime();
  if (x0 === x1) { x0 -= 3 * 864e5; x1 += 3 * 864e5; }
  const ys = conDatos.flatMap(l => l.puntos.map(p => p.y));
  const pct = modo === 'pct';
  const { lo, hi, ticks } = pct ? escala(Math.min(0, ...ys), Math.max(0, ...ys)) : escala(Math.min(...ys), Math.max(...ys));
  const sx = f => L + (deISO(f).getTime() - x0) / (x1 - x0) * (W - L - R);
  const sy = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const fmtPct = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${NF1.format(Math.abs(v))} %`;
  const meses = [desde, masDias(desde, Math.round(diasEntre(desde, hasta) / 2)), hasta];
  const cuerpo = conDatos.map(l => {
    const pts = l.puntos.map(p => ({ ...p, cx: sx(p.x), cy: sy(p.y) }));
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join('');
    const marcas = pts.length <= 30;
    return `<g class="serie-l">${pts.length > 1 ? `<path class="linea ${l.discontinua ? 'disc' : ''}" d="${d}" style="stroke:${l.color}"/>` : ''}
      ${pts.map((p, i) => (marcas || i === pts.length - 1 ? `<circle class="marca" cx="${p.cx}" cy="${p.cy}" r="${pts.length > 1 ? 3.5 : 4.5}" style="fill:${l.color}"/>` : '')).join('')}</g>`;
  }).join('');
  const hits = conDatos.flatMap(l => l.puntos.map(p => `<circle class="hit" cx="${sx(p.x)}" cy="${sy(p.y)}" r="12" data-cx="${sx(p.x)}" data-tip="${esc(`${l.nombre} · ${fechaCorta(p.x, true)}\n${p.tip} (${fmtPct(p.pct)})`)}"/>`)).join('');
  return `<div class="grafico"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(nombre)}">
    ${ticks.map(v => `<line class="${pct && v === 0 ? 'baseline' : 'grid'}" x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}"/>
      <text class="eje" x="${L - 6}" y="${sy(v) + 3.5}" text-anchor="end">${pct ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${NF1.format(Math.abs(v))}%` : fmtEje(v)}</text>`).join('')}
    ${pct ? '' : `<text class="eje" x="${L - 6}" y="${T - 2}" text-anchor="end">${modo === 'rel' ? '× peso' : 'kg'}</text>`}
    ${meses.map((f, i) => `<text class="eje" x="${sx(f)}" y="${H - 6}" text-anchor="${['start', 'middle', 'end'][i]}">${fechaCorta(f)}</text>`).join('')}
    <line class="cruz" y1="${T}" y2="${H - B}" x1="0" x2="0" visibility="hidden"/>
    ${cuerpo}${hits}
  </svg><div class="tip" hidden></div></div>`;
}

/**
 * Barras (apiladas si hay varias series). grupos: [{etiqueta, tip, valores:{serie: v}}], series: [{id, nombre, color}]
 */
function graficoBarras({ grupos, series, fmtY = fmtN, alto = 190, nombre = '' }) {
  if (!grupos.length || grupos.every(g => !Object.values(g.valores).some(v => v > 0))) return sinDatos();
  const W = 340, H = alto, L = 40, R = 8, T = 12, B = 24;
  const totales = grupos.map(g => Object.values(g.valores).reduce((a, v) => a + v, 0));
  const { hi, ticks } = escala(0, Math.max(...totales));
  const sy = v => T + (1 - v / hi) * (H - T - B);
  const banda = (W - L - R) / grupos.length;
  const ancho = Math.max(3, Math.min(26, banda * 0.62));
  const cada = Math.ceil(grupos.length / 6);
  const barras = grupos.map((g, i) => {
    const x = L + banda * i + (banda - ancho) / 2;
    let base = 0;
    const visibles = series.filter(s => g.valores[s.id] > 0);
    const segs = visibles.map((s, j) => {
      const v = g.valores[s.id];
      const y0 = sy(base), y1 = sy(base + v);
      base += v;
      const top = j === visibles.length - 1;
      const h = Math.max(0, y0 - y1 - (j > 0 ? 2 : 0));       // 2px de separación entre segmentos
      const y = y1;
      const r = top ? Math.min(4, h, ancho / 2) : 0;
      const d = `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + ancho - r} Q${x + ancho},${y} ${x + ancho},${y + r} V${y + h} Z`;
      return `<path d="${d}" style="fill:${s.color}"/>`;
    }).join('');
    const tip = g.tip || [g.etiqueta, ...visibles.map(s => `${series.length > 1 ? s.nombre + ': ' : ''}${fmtY(g.valores[s.id])}`),
      ...(visibles.length > 1 ? [`Total: ${fmtY(totales[i])}`] : [])].join('\n');
    return `<g class="col">${segs}</g>
      <rect class="hit" x="${L + banda * i}" y="${T}" width="${banda}" height="${H - T - B}" data-cx="${x + ancho / 2}" data-cy="${sy(totales[i])}" data-tip="${esc(tip)}"/>
      ${i % cada === 0 ? `<text class="eje" x="${x + ancho / 2}" y="${H - 6}" text-anchor="middle">${esc(g.etiqueta)}</text>` : ''}`;
  }).join('');
  const leyenda = series.length > 1
    ? `<div class="leyenda" style="margin:8px 4px 0">${series.filter(s => grupos.some(g => g.valores[s.id] > 0)).map(s => `<span><i class="punto" style="--cat:${s.color}"></i>${esc(s.nombre)}</span>`).join('')}</div>` : '';
  return `<div class="grafico"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(nombre)}">
    ${ticks.map(v => `<line class="${v === 0 ? 'baseline' : 'grid'}" x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}"/>
      <text class="eje" x="${L - 6}" y="${sy(v) + 3.5}" text-anchor="end">${fmtEje(v)}</text>`).join('')}
    ${barras}
  </svg><div class="tip" hidden></div></div>${leyenda}`;
}

/** Barras horizontales HTML con etiqueta directa (p. ej. series por grupo muscular). */
function barrasH(items, fmt = fmtN) {
  const max = Math.max(1, ...items.map(i => i.v));
  return items.map(i => `<div class="hbar" style="--cat:${i.color}">
    <span class="nom"><i class="punto"></i>${esc(i.nombre)}</span>
    <span class="pista"><span class="relleno" style="display:block;width:${(i.v / max) * 100}%"></span></span>
    <span class="v">${fmt(i.v)}</span></div>`).join('');
}

/** Tooltip: al pasar el ratón o tocar cualquier elemento con data-tip */
function mostrarTip(el) {
  const g = el.closest('.grafico');
  if (!g) return;
  const tip = $('.tip', g), svgEl = $('svg', g), cruz = $('.cruz', g);
  const k = svgEl.getBoundingClientRect().width / svgEl.viewBox.baseVal.width;
  const cx = +el.dataset.cx, cy = +(el.dataset.cy || el.getAttribute('cy'));
  tip.textContent = el.dataset.tip;
  tip.hidden = false;
  const ancho = g.getBoundingClientRect().width, medio = tip.offsetWidth / 2;
  tip.style.left = `${Math.min(ancho - medio, Math.max(medio, cx * k))}px`;
  tip.style.top = `${Math.max(16, cy * k)}px`;
  if (cruz) { cruz.setAttribute('x1', cx); cruz.setAttribute('x2', cx); cruz.setAttribute('visibility', 'visible'); }
  $$('.col.activa', g).forEach(c => c.classList.remove('activa'));
  el.previousElementSibling?.classList?.contains('col') && el.previousElementSibling.classList.add('activa');
}
function ocultarTip(el) {
  const g = el.closest('.grafico');
  if (!g) return;
  $('.tip', g).hidden = true;
  const cruz = $('.cruz', g);
  if (cruz) cruz.setAttribute('visibility', 'hidden');
  $$('.col.activa', g).forEach(c => c.classList.remove('activa'));
}
document.addEventListener('pointerover', ev => { const t = ev.target.closest?.('[data-tip]'); if (t) mostrarTip(t); });
document.addEventListener('pointerout', ev => { const t = ev.target.closest?.('[data-tip]'); if (t && ev.pointerType === 'mouse') ocultarTip(t); });
document.addEventListener('click', ev => {
  const t = ev.target.closest?.('[data-tip]');
  if (t) mostrarTip(t);
  else $$('.grafico .tip:not([hidden])').forEach(tp => ocultarTip(tp));
});

/* ---------- Agregados por tiempo ---------- */
/** Cubetas semanales o mensuales entre dos fechas */
function cubetas(desde, hasta, tipo) {
  const out = [];
  if (tipo === 'semana') {
    for (let d = lunesDe(desde); d <= hasta; d = masDias(d, 7)) {
      out.push({ desde: d, hasta: masDias(d, 6), etiqueta: fechaCorta(d), largo: `Semana del ${fechaCorta(d, true)}` });
    }
  } else {
    let [y, m] = desde.split('-').map(Number);
    for (;;) {
      const d = `${y}-${pad(m)}-01`;
      if (d > hasta) break;
      out.push({ desde: d, hasta: aISO(new Date(y, m, 0, 12)), etiqueta: MES_C[m - 1], largo: `${mayus(MESES[m - 1])} ${y}` });
      if (++m > 12) { m = 1; y++; }
    }
  }
  return out;
}
const RANGOS = { '1m': ['1 M', 31], '3m': ['3 M', 92], '6m': ['6 M', 183], '1a': ['1 A', 366], todo: ['Todo', 0] };
function rangoProgreso(clave) {
  const h = hoyISO();
  if (clave === 'todo') {
    const primero = [...entrenos().map(e => e.fecha), ...pesos().map(p => p.fecha)].sort()[0] || masDias(h, -30);
    return { desde: primero, hasta: h };
  }
  return { desde: masDias(h, -RANGOS[clave][1] + 1), hasta: h };
}
const tipoCubeta = r => (diasEntre(r.desde, r.hasta) > 200 ? 'mes' : 'semana');

/* ---------- Vistas comunes ---------- */
const cabecera = (titulo, { atras, derecha = '' } = {}) => `
  <header class="top">
    ${atras ? `<a class="icon-btn" href="${atras}" aria-label="Atrás">${I.atras}</a>` : ''}
    <h1>${esc(titulo)}</h1>
    <button id="sync" class="sync" type="button"></button>
    ${derecha}
  </header>`;
const NAV = [['', 'Inicio', 'inicio'], ['historial', 'Historial', 'historial'], ['progreso', 'Progreso', 'progreso'], ['peso', 'Peso', 'peso'], ['ejercicios', 'Ejercicios', 'ejercicios']];
const nav = activa => `<nav class="nav">${NAV.map(([r, t, i]) => `<a href="#/${r}" class="${activa === r ? 'on' : ''}">${I[i]}${t}</a>`).join('')}</nav>`;
const fab = () => `<a class="fab" href="#/dia/${hoyISO()}">${I.mas} Hoy</a>`;
const tile = (lab, val, sub = '') => `<div class="card tile"><div class="lab">${lab}</div><div class="val">${val}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;

function filaEntreno(e, { conFecha = false } = {}) {
  const ej = ejercicio(e.ejercicioId);
  return `<a class="fila" href="#/dia/${e.fecha}" style="--cat:${colorEj(e.ejercicioId)}">
    <i class="punto"></i>
    <div class="cuerpo"><div class="tit">${esc(nomEj(ej))}${pendiente('entrenos', e.id) ? '<span class="pend" title="Pendiente de sincronizar"></span>' : ''}</div>
      <div class="sub">${esc(resumenSeries(e))}${conFecha ? ` · ${fechaCorta(e.fecha)}` : ''}</div>
      ${records().prs[e.id] ? `<div class="prs">${badgesPR(e.id)}</div>` : ''}</div>
    <div class="der">${metricas(e).vol ? fmtVol(metricas(e).vol) : `${metricas(e).reps} reps`}<small>${esc(categoria(ej.categoriaId).nombre)}</small></div></a>`;
}

function listaPorDia(lista) {
  const porDia = {};
  for (const e of lista) (porDia[e.fecha] ||= []).push(e);
  return Object.keys(porDia).sort().reverse().map(f => `<a class="dia" data-fecha="${f}" href="#/dia/${f}">${etiquetaDia(f)}<span>Ver día ›</span></a>
    <div class="card">${porDia[f].sort((a, b) => a.creado.localeCompare(b.creado)).map(e => filaEntreno(e)).join('')}</div>`).join('');
}

/** logros: [{nombre, prs:[{k, valor, antes}]}] */
function celebrar(logros) {
  const c = document.createElement('div');
  c.className = 'celebra';
  const varios = logros.length > 1, n = logros.reduce((a, l) => a + l.prs.length, 0);
  const med = mejorMedalla(logros.flatMap(l => l.prs)) || 'oro';
  c.innerHTML = `<div class="caja" role="dialog" aria-label="Nuevo récord">
    <div class="medalla-grande" aria-hidden="true">${MEDALLAS[med].e}</div>
    <h2>¡${n > 1 ? `${n} récords nuevos` : 'Nuevo récord'}!</h2>${varios ? '' : `<p>${esc(logros[0].nombre)}</p>`}
    <ul>${logros.flatMap(l => l.prs.map(p => `<li><b>${varios ? esc(l.nombre) + ' · ' : ''}${lineaPR(p)}</b><small>${MEDALLAS[p.medalla].t}: ${MEDALLAS[p.medalla].d}. Antes: ${FMT_METRICA[p.k](p.antes)}</small></li>`)).join('')}</ul>
    <button class="btn primario ancho" type="button">¡A por más!</button></div>`;
  c.onclick = ev => { if (ev.target === c || ev.target.closest('button')) c.remove(); };
  document.body.append(c);
}

/** Resumen al terminar: duración, series, volumen comparado con la última vez de cada ejercicio y récords.
 *  regs = entrenos de la sesión · inicio = ISO de cuando empezó (solo rutinas) */
function mostrarResumen({ titulo, sub, regs, inicio }) {
  const ids = new Set(regs.map(r => r.id));
  const anterior = r => entrenosDe(r.ejercicioId).filter(x => !ids.has(x.id) && ordenCron(x, r) < 0).at(-1) || null;
  let vol = 0, volAhora = 0, volAntes = 0, series = 0;
  const filas = regs.slice().sort(ordenCron).map(r => {
    const m = metricas(r), prev = anterior(r), mp = prev && metricas(prev);
    vol += m.vol; series += m.series;
    let cmp = '<small class="nuevo">Primera vez</small>';
    if (mp) {
      const [a, b] = m.vol && mp.vol ? [m.vol, mp.vol] : [m.reps, mp.reps];   // sin peso: compara reps
      if (m.vol && mp.vol) { volAhora += a; volAntes += b; }
      const pct = b ? Math.round((a - b) / b * 100) : 0;
      cmp = `<small class="${pct > 0 ? 'sube' : pct < 0 ? 'baja' : ''}">${pct > 0 ? '▲ +' : pct < 0 ? '▼ −' : '= '}${pct ? `${Math.abs(pct)} %` : 'igual'}</small>`;
    }
    return `<li><div><b>${esc(nomEj(ejercicio(r.ejercicioId)))}</b><span>${esc(resumenSeries(r))}</span></div>${cmp}</li>`;
  });
  const min = inicio ? Math.round((Date.now() - new Date(inicio)) / 60000) : 0;
  const duracion = min > 0 && min < 300 ? (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${pad(min % 60)}`) : '';
  const pctTotal = volAntes ? Math.round((volAhora - volAntes) / volAntes * 100) : null;
  const logros = regs.filter(r => records().prs[r.id]).map(r => ({ nombre: nomEj(ejercicio(r.ejercicioId)), prs: records().prs[r.id] }));
  const c = document.createElement('div');
  c.className = 'celebra';
  c.innerHTML = `<div class="caja resumen" role="dialog" aria-label="${esc(titulo)}">
    <h2>${esc(titulo)}</h2><p>${esc(sub)}</p>
    <div class="tiles">${duracion ? tile('Duración', duracion) : ''}${tile('Series', series)}${vol ? tile('Volumen', fmtVol(vol), pctTotal == null ? '' : pctTotal ? `${pctTotal > 0 ? '+' : '−'}${Math.abs(pctTotal)} % vs. última` : 'Igual que la última') : ''}</div>
    ${logros.length ? `<ul class="logros">${logros.map(l => `<li><span class="copa medalla" aria-hidden="true">${MEDALLAS[mejorMedalla(l.prs)].e}</span><div><b>Récord en ${esc(l.nombre)}</b>${l.prs.map(p => `<small>${MEDALLAS[p.medalla].e} ${nombrePR(p)}: <b>${FMT_METRICA[p.k](p.valor)}</b> (antes ${FMT_METRICA[p.k](p.antes)})</small>`).join('')}</div></li>`).join('')}</ul>
    <p class="nota">🥇 récord histórico · 🥈 mejor del último año · 🥉 mejor de los últimos 3 meses</p>` : ''}
    <ul class="ejs">${filas.join('')}</ul>
    <p class="nota">▲▼ = volumen frente a la última vez que hiciste cada ejercicio</p>
    <button class="btn primario ancho" type="button">${logros.length ? '¡A por más!' : 'Hecho'}</button></div>`;
  c.onclick = ev => { if (ev.target === c || ev.target.closest('button')) c.remove(); };
  document.body.append(c);
}


/* ---------- Calendario con puntos de colores ----------
 * Cada día: un punto por grupo muscular. Opaco = entrenado; translúcido = lo que toca según el plan
 * (solo hoy y días futuros, y solo lo que aún no se ha hecho). */
let cacheCatsDia = { v: -1 };
/** fecha → Set de categorías entrenadas ese día (en caché hasta que cambien los datos) */
function catsPorDia() {
  if (cacheCatsDia.v === VERSION_DATOS) return cacheCatsDia.m;
  const m = {};
  for (const e of entrenos()) (m[e.fecha] ||= new Set()).add(ejercicio(e.ejercicioId).categoriaId);
  cacheCatsDia = { v: VERSION_DATOS, m };
  return m;
}
/** Los ejercicios que te quedan por hacer un día (hoy o más adelante): lo que apuntaste en ese día
 * (si quitaste o añadiste ejercicios, manda eso) y lo del plan que no hayas quitado. Igual que al abrir el día. */
function tocanEnDia(f, dl = diasLocal()) {
  const vale = id => S.ejercicios[id] && !S.ejercicios[id].borrado;
  const D0 = dl[f] || {}, quitados = D0.quitados || [], ids = [];
  for (const it of D0.items || []) {
    const e = it.guardadoId && S.entrenos[it.guardadoId];
    const pend = !(e && !e.borrado) && it.series.some(x => !x.hecha);   // lo ya guardado cuenta como hecho
    if (vale(it.ejercicioId) && pend) ids.push(it.ejercicioId);
  }
  const r = rutinaDelDia(f);
  if (r) for (const id of r.ejercicios) if (vale(id) && !quitados.includes(id) && !(D0.items || []).some(it => it.ejercicioId === id)) ids.push(id);
  return [...new Set(ids)];
}
function puntosDia(f, hoy, cat = '', dl) {
  const hechas = catsPorDia()[f] || new Set();
  // Días pasados: solo lo que hiciste. Hoy y lo que viene: lo hecho y lo que queda en ese día.
  const tocan = new Set(f >= hoy ? tocanEnDia(f, dl).map(id => ejercicio(id).categoriaId) : []);
  return categorias().filter(c => !cat || c.id === cat).flatMap(c => hechas.has(c.id) ? [{ c, hecho: true }] : tocan.has(c.id) ? [{ c, hecho: false }] : []);
}
const CAB_CAL = ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<div class="cal-cab">${d}</div>`).join('');
/** Las casillas de los días entre desde y hasta (rellena hasta lunes y domingo). usadas: Set de categorías que salen */
function celdasCal(desde, hasta, { cat = '', pulsable = false, mini = false }, usadas) {
  const hoy = hoyISO(), celdas = [], dl = diasLocal();
  for (let f = lunesDe(desde); f <= hasta || idxDia(f) !== 0; f = masDias(f, 1)) {
    if (f < desde || f > hasta) { celdas.push('<div class="cal-dia fuera"></div>'); continue; }
    const ps = puntosDia(f, hoy, cat, dl), hecho = ps.some(x => x.hecho);
    ps.forEach(x => usadas.add(x.c));
    const pts = `<span class="pts">${ps.map(x => `<i class="${x.hecho ? '' : 'toca'}" style="--cat:${colorCat(x.c)}"></i>`).join('')}</span>`;
    if (mini) { celdas.push(`<div class="cal-dia ${f === hoy ? 'hoy' : ''} ${hecho ? 'si' : ''}"><span class="n">${deISO(f).getDate()}</span>${pts}</div>`); continue; }
    const titulo = `${mayus(DIAS[deISO(f).getDay()])} ${deISO(f).getDate()}: ${ps.length ? ps.map(x => x.c.nombre + (x.hecho ? '' : ' (toca)')).join(', ') : 'nada'}`;
    const tag = pulsable ? `button type="button" data-dia="${f}"` : 'div';
    celdas.push(`<${tag} class="cal-dia ${f === hoy ? 'hoy' : ''} ${hecho ? 'si' : ''}" title="${esc(titulo)}" aria-label="${esc(titulo)}">
      <span class="n">${deISO(f).getDate()}</span>${pts}</${pulsable ? 'button' : 'div'}>`);
  }
  return celdas.join('');
}
const leyendaCal = usadas => (usadas.size ? `<div class="leyenda cal-ley">${categorias().filter(c => usadas.has(c)).map(c => `<span><i class="punto" style="--cat:${colorCat(c)}"></i>${esc(c.nombre)}</span>`).join('')}
  <span class="cal-nota"><i class="punto"></i>hecho <i class="punto toca"></i>toca</span></div>` : '');
function calendario(desde, hasta, { cat = '', mes = false, pulsable = false } = {}) {
  const usadas = new Set();
  const celdas = celdasCal(desde, hasta, { cat, pulsable }, usadas);
  return `<div class="card cal ${mes ? 'mes' : ''}"><div class="cal-grid">${CAB_CAL}${celdas}</div>${leyendaCal(usadas)}</div>`;
}
/** Año: los 12 meses en filas de 3. Tocar un mes lo abre. */
function calendarioAnual(y, cat = '') {
  const usadas = new Set();
  const meses = MES_C.map((m, i) => {
    const desde = `${y}-${pad(i + 1)}-01`, hasta = aISO(new Date(y, i + 1, 0, 12));
    return `<button type="button" class="cal-mini ${hoyISO().slice(0, 7) === desde.slice(0, 7) ? 'actual' : ''}" data-mes="${desde}" aria-label="${mayus(MESES[i])} ${y}">
      <b>${mayus(m)}</b><div class="cal-grid">${celdasCal(desde, hasta, { cat, mini: true }, usadas)}</div></button>`;
  }).join('');
  return `<div class="card cal anio"><div class="cal-meses">${meses}</div>${leyendaCal(usadas)}</div>`;
}

/* ---------- Calendario común: el mismo en Inicio y en Historial ----------
 * st = { tipo: 'semana'|'mes'|'anio'|'todo', ref: fecha }. Tocar un día abre ese día; tocar un mes del año, ese mes. */
const TIPOS_CAL = [['semana', 'Semana'], ['mes', 'Mes'], ['anio', 'Año'], ['todo', 'Todo']];
function bloqueCal(st, { todo = false, cat = '' } = {}) {
  st.ref ||= hoyISO();
  if (!todo && st.tipo === 'todo') st.tipo = 'mes';
  const p = periodo(st.tipo, st.ref);
  const html = `<div class="seg">${TIPOS_CAL.filter(([k]) => todo || k !== 'todo').map(([k, t]) => `<button type="button" data-tipo="${k}" class="${st.tipo === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div class="periodo">
      ${p.mover ? `<button class="icon-btn" type="button" data-mover="-1" aria-label="Anterior">${I.izq}</button>` : '<span></span>'}
      <b>${esc(p.titulo)}</b>
      ${p.mover ? `<button class="icon-btn" type="button" data-mover="1" aria-label="Siguiente">${I.der}</button>` : '<span></span>'}
    </div>
    ${st.tipo === 'semana' || st.tipo === 'mes' ? calendario(p.desde, p.hasta, { cat, mes: st.tipo === 'mes', pulsable: true })
      : st.tipo === 'anio' ? calendarioAnual(+p.desde.slice(0, 4), cat) : ''}`;
  return { p, html };
}
function bindCal(st, p, alCambiar = render) {
  $$('[data-tipo]').forEach(b => b.onclick = () => { st.tipo = b.dataset.tipo; st.ref = hoyISO(); alCambiar(); });
  $$('[data-mover]').forEach(b => b.onclick = () => { st.ref = p.mover(+b.dataset.mover); alCambiar(); });
  $$('[data-mes]').forEach(b => b.onclick = () => { st.tipo = 'mes'; st.ref = b.dataset.mes; alCambiar(); });
  $$('[data-dia]').forEach(b => b.onclick = () => { location.hash = `#/dia/${b.dataset.dia}`; });
}
// De dónde vienes al abrir un día (para que «atrás» y la barra de abajo vuelvan ahí)
let volverDia = '#/', hashAnterior = '';

/* ---------- Tu progreso: este periodo frente al anterior ----------
 * Ventanas móviles: los últimos N días frente a los N anteriores. Tres cosas: récords, volumen total y 1RM. */
const PERIODOS_PROG = [['sem', 7, 'Semana'], ['mes', 30, 'Mes'], ['m2', 60, '2 meses'], ['m3', 91, '3 meses'], ['m6', 182, '6 meses'], ['ano', 365, 'Año']];
function datosProgreso(dias) {
  const h = hoyISO(), desde = masDias(h, -dias + 1), antesH = masDias(desde, -1), antesD = masDias(desde, -dias);
  const todos = entrenos(), ahora = enRango(todos, desde, h), antes = enRango(todos, antesD, antesH);
  // Récords: uno por ejercicio y tipo (o por grupo y tipo), con lo que subió en el periodo: de «antes» al mejor valor
  const prsDe = l => {
    const m = {};
    for (const e of l.slice().sort(ordenCron)) for (const pr of records().prs[e.id] || []) {
      const grupo = pr.k === 'volDia' || pr.k === 'volSemana';
      const clave = `${grupo ? ejercicio(e.ejercicioId).categoriaId : e.ejercicioId}/${pr.k}`;
      const x = m[clave];
      if (!x) m[clave] = { ...pr, e, grupo };
      else {
        if (pr.valor > x.valor) { x.valor = pr.valor; x.e = e; }
        if (RANGO_MEDALLA[pr.medalla] > RANGO_MEDALLA[x.medalla]) x.medalla = pr.medalla;
      }
    }
    return Object.values(m);
  };
  const prA = prsDe(ahora), prB = prsDe(antes);
  const porMed = l => Object.fromEntries(Object.keys(MEDALLAS).map(m => [m, l.filter(x => x.medalla === m).length]));
  // Volumen, total y por grupo
  const vol = l => l.reduce((a, e) => a + metricas(e).vol, 0);
  const grupos = categorias().map(c => {
    const de = l => vol(l.filter(e => ejercicio(e.ejercicioId).categoriaId === c.id));
    return { c, a: de(ahora), b: de(antes) };
  }).filter(g => g.a || g.b);
  // 1RM por ejercicio: el mejor del periodo frente al mejor del anterior (o, si no lo hiciste, el último de antes)
  const mejorRM = l => l.reduce((m, e) => Math.max(m, metricas(e).rm), 0);
  const ids = [...new Set(ahora.map(e => e.ejercicioId))];
  const rms = ids.map(id => {
    const a = mejorRM(ahora.filter(e => e.ejercicioId === id));
    let b = mejorRM(antes.filter(e => e.ejercicioId === id));
    if (!b) { const u = entrenosDe(id).filter(e => e.fecha < desde).at(-1); b = u ? metricas(u).rm : 0; }
    return { id, a, b, pct: a && b ? (a - b) / b * 100 : null };
  }).filter(x => x.pct != null).sort((x, y) => y.pct - x.pct);
  const media = rms.length ? rms.reduce((t, x) => t + x.pct, 0) / rms.length : null;
  return { desde, ahora, antes, prA, prB, medA: porMed(prA), volA: vol(ahora), volB: vol(antes), grupos, rms, media };
}
const pctTxt = (a, b) => {
  if (!b) return a ? '<span class="sube">nuevo</span>' : '<span>—</span>';
  const p = Math.round((a - b) / b * 100);
  return `<span class="${p > 0 ? 'sube' : p < 0 ? 'baja' : ''}">${p > 0 ? '▲ +' : p < 0 ? '▼ −' : '= '}${Math.abs(p)} %</span>`;
};
function bloqueProgreso() {
  const per = leerLocal('progPer', 'mes'), P = PERIODOS_PROG.find(x => x[0] === per) || PERIODOS_PROG[1], dias = P[1];
  const D = datosProgreso(dias);
  if (!D.ahora.length && !D.antes.length) return '';
  const nA = D.prA.length, nB = D.prB.length, dif = nA - nB;
  const medTxt = Object.entries(D.medA).filter(([, n]) => n).map(([m, n]) => `${MEDALLAS[m].e}${n}`).join(' ') || 'ninguno';
  const sig = x => (x > 0 ? '+' : x < 0 ? '−' : '±') + fmtN(Math.abs(Math.round(x * 10) / 10));
  return `<section class="card pad progreso-ini">
    <div class="prog-cab"><h2>Tu progreso</h2><span class="nota">Últimos ${dias} días frente a los ${dias} anteriores</span></div>
    <div class="chips desliza prog-per">${PERIODOS_PROG.map(([k, , t]) => `<button type="button" class="chip ${k === P[0] ? 'on' : ''}" data-prog-per="${k}">${t}</button>`).join('')}</div>
    <div class="prog-tres">
      <div class="prog-caja"><small>Récords</small><b>${nA}</b>
        <span class="${dif > 0 ? 'sube' : dif < 0 ? 'baja' : ''}">${dif > 0 ? `▲ ${dif} más` : dif < 0 ? `▼ ${-dif} menos` : '= igual'}</span><em>${medTxt}</em></div>
      <div class="prog-caja"><small>Volumen</small><b>${fmtVol(D.volA)}</b>${pctTxt(D.volA, D.volB)}<em>antes ${fmtVol(D.volB)}</em></div>
      <div class="prog-caja"><small>1RM medio</small><b>${D.media == null ? '—' : `${sig(D.media)} %`}</b>
        <span class="${D.media > 0 ? 'sube' : D.media < 0 ? 'baja' : ''}">${D.media == null ? 'sin datos' : D.media > 0 ? '▲ sube' : D.media < 0 ? '▼ baja' : '= igual'}</span><em>${D.rms.length} ejercicio${D.rms.length === 1 ? '' : 's'}</em></div>
    </div>
    <details class="prog-det"><summary>Ver el detalle</summary>
      <h3>Récords del periodo (antes → ahora)</h3>
      ${D.prA.length ? `<ul>${D.prA.slice().sort((x, y) => RANGO_MEDALLA[y.medalla] - RANGO_MEDALLA[x.medalla] || (y.antes ? y.valor / y.antes : 0) - (x.antes ? x.valor / x.antes : 0)).slice(0, 8).map(x =>
        `<li><b>${MEDALLAS[x.medalla].e} ${esc(x.grupo ? nombrePR(x) : `${nomEj(ejercicio(x.e.ejercicioId))} · ${nombrePR(x)}`)}</b><span>${x.antes ? `${FMT_METRICA[x.k](x.antes)} → ` : ''}<b>${FMT_METRICA[x.k](x.valor)}</b>${x.antes ? ` ${pctTxt(x.valor, x.antes)}` : ''}</span></li>`).join('')}</ul>${D.prA.length > 8 ? `<p class="nota">y ${D.prA.length - 8} más</p>` : ''}` : '<p class="nota">Ningún récord en este periodo.</p>'}
      <h3>Volumen por grupo</h3>
      ${D.grupos.length ? `<ul>${D.grupos.map(g => `<li style="--cat:${colorCat(g.c)}"><b><i class="punto"></i>${esc(g.c.nombre)}</b><span>${fmtVol(g.a)} ${pctTxt(g.a, g.b)}</span></li>`).join('')}</ul>` : '<p class="nota">Sin datos.</p>'}
      <h3>1RM estimado por ejercicio</h3>
      ${D.rms.length ? `<ul>${D.rms.map(x => `<li><b>${esc(nomEj(ejercicio(x.id)))}</b><span>${fmtKg(x.b)} → ${fmtKg(x.a)} ${pctTxt(x.a, x.b)}</span></li>`).join('')}</ul>` : '<p class="nota">Hace falta haber hecho el ejercicio antes del periodo para comparar.</p>'}
      <p class="nota">1RM estimado con la fórmula de Epley (peso × (1 + reps / 30)), con la mejor serie de cada periodo.</p>
    </details>
  </section>`;
}

/* ---------- Inicio ---------- */
const CI = { tipo: leerLocal('calInicio', 'mes'), ref: null };
function tarjetaHoyToca(h, dias) {
  const r = rutinaDelDia(h);
  // Lo que tiene hoy el día: lo hecho y lo que queda (si quitaste o añadiste ejercicios, cuenta eso y no el plan)
  const hechosHoy = entrenos().filter(e => e.fecha === h).sort((a, b) => a.creado.localeCompare(b.creado)).map(e => e.ejercicioId);
  const ejs = [...new Set([...hechosHoy, ...tocanEnDia(h)])];
  if (!ejs.length) return r || plan().some(Boolean) ? '' : `<a class="card fila enlace-plan" href="#/plan">${I.lista}<div class="cuerpo"><div class="tit">Planifica tu semana</div><div class="sub">Elige qué rutina toca cada día</div></div></a>`;
  const nombre = r ? r.nombre : 'Lo de hoy';
  const hechos = ejs.filter(id => hechosHoy.includes(id)), todo = ejs.length && hechos.length === ejs.length;
  return `<section class="card pad hoy-toca">
    <p class="sub">Hoy, ${DIAS_SEM[idxDia(h)].toLowerCase()}, toca${todo ? ' · <b>✓ hecho</b>' : hechos.length ? ` · <b>${hechos.length} de ${ejs.length} hechos</b>` : dias.has(h) ? ' · <b>ya has entrenado</b>' : ''}</p>
    <h2>${esc(nombre)}</h2>
    <ul>${ejs.map(id => `<li style="--cat:${colorEj(id)}" class="${hechos.includes(id) ? 'hecho' : ''}"><i class="punto"></i>${esc(nomEj(ejercicio(id)))}${hechos.includes(id) ? ' <span class="ok" aria-label="hecho">✓</span>' : ''}</li>`).join('')}</ul>
    <a class="btn ${todo ? '' : 'primario'} grande ancho" href="#/dia/${h}">${todo ? `Ver o editar «${esc(nombre)}»` : hechos.length ? `Seguir con «${esc(nombre)}»` : `Empezar «${esc(nombre)}»`}</a></section>`;
}
function bloquePlan(h, lunes, dias) {
  const pl = plan();
  if (!pl.some(Boolean)) return '';
  return `<h2 class="sec">Plan de la semana <a href="#/plan">Cambiar</a></h2>
    <div class="card">${pl.map((r, i) => {
      const f = masDias(lunes, i);
      return `<${r ? `a href="#/rutina/${r.id}"` : 'div'} class="fila plan-dia ${f === h ? 'hoy' : ''}">
        <span class="dia">${DIAS_SEM[i].slice(0, 3)}</span>
        <div class="cuerpo"><div class="tit">${r ? esc(r.nombre) : 'Descanso'}</div></div>
        ${dias.has(f) ? `<span class="hecho" aria-label="Entrenado">✓</span>` : ''}</${r ? 'a' : 'div'}>`;
    }).join('')}</div>`;
}

/* Elegir qué rutina toca cada día */
function vistaPlan() {
  const pl = plan(), rs = rutinas();
  const html = `
    ${cabecera('Plan semanal', { atras: '#/' })}
    <main class="wrap"><form id="f" novalidate>
      <p class="nota">Elige qué rutina toca cada día. En Inicio verás la de hoy lista para empezar.</p>
      <div class="card pad">${DIAS_SEM.map((d, i) => `<label class="campo plan-sel"><span>${d}</span>
        <select name="d${i}"><option value="">Descanso</option>${rs.map(r => `<option value="${r.id}" ${pl[i]?.id === r.id ? 'selected' : ''}>${esc(r.nombre)}</option>`).join('')}</select></label>`).join('')}</div>
      <button class="btn primario ancho" type="submit">Guardar plan</button>
      <a class="btn ancho" href="#/ejercicios">Crear o editar rutinas</a>
    </form></main>`;
  return {
    html, formulario: true,
    bind() {
      const f = $('#f');
      f.onsubmit = ev => {
        ev.preventDefault();
        const ya = S.rutinas[PLAN_ID];
        marcar('rutinas', { id: PLAN_ID, nombre: 'Plan semanal', ejercicios: DIAS_SEM.map((_, i) => f['d' + i].value), creado: ya?.creado || ahora(), borrado: false });
        toast('Plan guardado');
        location.replace('#/');
      };
    },
  };
}

/* ---------- Series efectivas de la semana por grupo muscular (lunes a domingo) ----------
 * Cuenta las series a 2 o menos del fallo; las de calentamiento (3+ en la recámara) no cuentan. */
const OBJETIVO_SEMANA = 14;
/** Las filas con barras de una semana (lunes): { html, hechos: grupos que llegaron a 14, total } */
function filasSemanaGrupos(lunes) {
  const cats = categorias(), semana = enRango(entrenos(), lunes, masDias(lunes, 6));
  const n = {};
  for (const e of semana) {
    const c = ejercicio(e.ejercicioId).categoriaId;
    n[c] = (n[c] || 0) + e.series.filter(x => (x.rir ?? 0) <= RIR_EFECTIVA).length;
  }
  const filas = cats.map(c => {
    const v = n[c.id] || 0, ok = v >= OBJETIVO_SEMANA;
    return `<li class="sg-fila" style="--cat:${colorCat(c)}">
      <span class="sg-nom"><i class="punto"></i>${esc(c.nombre)}</span>
      <span class="sg-barra" role="img" aria-label="${v} de ${OBJETIVO_SEMANA} series">${Array.from({ length: OBJETIVO_SEMANA }, (_, i) => `<i class="${i < v ? 'on' : ''}"></i>`).join('')}</span>
      <span class="sg-num">${ok ? I.check : ''}${v}<small>/${OBJETIVO_SEMANA}</small></span></li>`;
  }).join('');
  return { html: `<ul class="sg">${filas}</ul>`, hechos: cats.filter(c => (n[c.id] || 0) >= OBJETIVO_SEMANA).length, total: cats.length };
}
function bloqueSemanaGrupos() {
  if (!categorias().length) return '';
  return `<h2 class="sec">Series efectivas esta semana</h2><div class="card">${filasSemanaGrupos(lunesDe(hoyISO())).html}</div>`;
}
/* En Progreso: la misma tarjeta, con flechas para ver cómo quedaron las semanas anteriores */
let sgLunes = null;
function tarjetaSemanaGrupos() {
  if (!categorias().length) return '';
  const actual = lunesDe(hoyISO());
  if (!sgLunes || sgLunes > actual) sgLunes = actual;
  const F = filasSemanaGrupos(sgLunes);
  return `<div class="card chart-card" id="sg-prog">
    <h3>Series efectivas por semana</h3><p class="desc">${F.hechos} de ${F.total} grupos a ${OBJETIVO_SEMANA}</p>
    <div class="periodo">
      <button class="icon-btn" type="button" data-sg="-1" aria-label="Semana anterior">${I.izq}</button>
      <b>${esc(sgLunes === actual ? 'Esta semana' : periodo('semana', sgLunes).titulo)}</b>
      ${sgLunes < actual ? `<button class="icon-btn" type="button" data-sg="1" aria-label="Semana siguiente">${I.der}</button>` : '<span></span>'}
    </div>
    ${F.html}</div>`;
}
function bindSemanaGrupos() {
  const c = $('#sg-prog');
  if (c) c.onclick = ev => {
    const b = ev.target.closest('[data-sg]');
    if (!b) return;
    sgLunes = masDias(sgLunes, 7 * +b.dataset.sg);
    c.outerHTML = tarjetaSemanaGrupos();
    bindSemanaGrupos();
  };
}

function vistaInicio() {
  const h = hoyISO(), lunes = lunesDe(h);
  const semana = enRango(entrenos(), lunes, masDias(lunes, 6));
  const dias = new Set(semana.map(e => e.fecha));
  const ps = pesos();
  const ultimoPeso = ps.at(-1);
  const recientes = entrenos().sort(ordenCron).reverse();
  const ultimosDias = [...new Set(recientes.map(e => e.fecha))].slice(0, 3);
  const cal = bloqueCal(CI);
  const html = `
    ${cabecera('Entreno', { derecha: `<a class="icon-btn" href="#/ajustes" aria-label="Ajustes">${I.ajustes}</a>` })}
    <main class="wrap">
      ${cal.html}
      <p class="nota cal-pie">Toca un día para ver lo que hiciste o lo que toca. <a href="#/plan">Cambiar el plan</a></p>
      ${!CONFIG?.url ? `<div class="aviso"><b>Sin hoja.</b> Los datos se guardan solo en este móvil. <a href="#/ajustes">Copia de seguridad o conectar hoja</a>
        ${!categorias().length ? `<br><button class="btn peq" type="button" id="sembrar" style="margin-top:10px">Crear ejercicios de ejemplo</button>` : ''}</div>`
        : estadoSync === 'error' ? `<div class="aviso"><b>No se puede conectar con la hoja.</b> No pasa nada: todo se guarda en este móvil y se subirá cuando vuelva a funcionar. <a href="#/ajustes">Ver ajustes</a></div>` : ''}
      ${tarjetaHoyToca(h, dias)}
      <a class="btn ${rutinaDelDia(h) ? '' : 'primario'} grande ancho" href="#/dia/${h}">${I.mas} Apuntar el entreno de hoy</a>
      ${bloqueSemanaGrupos()}
      ${bloqueProgreso()}
      ${ultimoPeso ? `<h2 class="sec">Peso corporal <a href="#/peso">Ver progreso</a></h2>
        <a class="card fila" href="#/peso"><div class="cuerpo"><div class="tit">${fmtKg(ultimoPeso.kg)}</div><div class="sub">${mayus(haceDias(ultimoPeso.fecha))}</div></div></a>` : ''}
      <h2 class="sec">Últimos entrenos</h2>
      ${ultimosDias.length ? listaPorDia(recientes.filter(e => ultimosDias.includes(e.fecha)))
        : `<div class="vacio">Aún no has registrado nada.<br>Pulsa «Registrar entreno» para empezar.</div>`}
    </main>
    ${nav('')}`;
  return {
    html,
    bind() {
      const b = $('#sembrar'); if (b) b.onclick = () => { sembrar(true); toast('Ejercicios de ejemplo creados'); render(); };
      bindCal(CI, cal.p, () => { guardarLocal('calInicio', CI.tipo); render(); });
      $$('[data-prog-per]').forEach(b => b.onclick = () => { guardarLocal('progPer', b.dataset.progPer); const d = $('.prog-det')?.open; render(); if (d) $('.prog-det').open = true; });
    },
  };
}

/* ---------- Preferencias y borradores (solo en este dispositivo) ---------- */
function leerLocal(k, def) { try { const v = localStorage.getItem('entreno.' + k); return v == null ? def : JSON.parse(v); } catch { return def; } }
function guardarLocal(k, v) { try { v == null ? localStorage.removeItem('entreno.' + k) : localStorage.setItem('entreno.' + k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } }

/* ---------- Cronómetro de descanso ---------- */
const Descanso = {
  fin: 0, total: 0, timer: null, ctx: null, nodos: [],
  el: null,
  duracion: () => +leerLocal('descanso', 90) || 90,
  montar() {
    this.el = document.createElement('div');
    this.el.id = 'descanso';
    this.el.hidden = true;
    this.el.innerHTML = `<div class="d-barra"><i></i></div>
      <div class="d-fila"><div class="d-txt"><span class="d-lab">Descanso</span><b class="d-tiempo">0:00</b></div>
      <button type="button" class="btn peq" data-d="-15" aria-label="Quitar 15 segundos">−15</button>
      <button type="button" class="btn peq" data-d="15" aria-label="Añadir 15 segundos">+15</button>
      <button type="button" class="icon-btn" data-d="x" aria-label="Parar el descanso">${I.x}</button></div>`;
    this.el.onclick = ev => {
      const b = ev.target.closest('[data-d]');
      if (!b) return;
      b.dataset.d === 'x' ? this.parar() : this.ajustar(+b.dataset.d);
    };
    document.body.append(this.el);
    // El sistema suelta el bloqueo de pantalla al cambiar de app: se pide de nuevo al volver
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && this.timer) this.pantallaEncendida(true); });
    const guardado = leerLocal('descansoFin', null);       // seguir tras recargar la app
    if (guardado && guardado.fin > Date.now()) { this.fin = guardado.fin; this.total = guardado.total; this.mostrar(); }
  },
  empezar(seg = this.duracion()) {
    this.total = seg;
    this.fin = Date.now() + seg * 1000;
    this.audio();
    this.programarSonido();
    this.mostrar();
    this.abrirFlotante();          // tiene que ir aquí: solo se permite justo después de un toque
  },

  /* --- Ventana flotante (Picture-in-Picture): el cronómetro se dibuja en un vídeo sin sonido --- */
  flotanteDisponible: () => !!document.pictureInPictureEnabled,
  flotanteActivado() { return this.flotanteDisponible() && !!leerLocal('flotante', false); },
  async abrirFlotante() {
    if (!this.flotanteActivado()) return;
    try {
      if (!this.pv) {
        this.pc = document.createElement('canvas');
        this.pc.width = 480; this.pc.height = 270;
        this.pv = document.createElement('video');
        this.pv.muted = true; this.pv.playsInline = true;
        this.pv.setAttribute('aria-hidden', 'true');
        this.pv.style.cssText = 'position:fixed;width:2px;height:2px;opacity:0;pointer-events:none;bottom:0;left:0';
        this.dibujar();
        this.pv.srcObject = this.pc.captureStream();
        document.body.append(this.pv);
        // Pausar desde la ventana flotante = parar el descanso
        this.pv.addEventListener('pause', () => { if (document.pictureInPictureElement === this.pv && this.timer) this.parar(); });
      }
      this.dibujar();
      await this.pv.play();
      if (document.pictureInPictureElement !== this.pv) await this.pv.requestPictureInPicture();
    } catch (e) { console.warn('Ventana flotante:', e); }
  },
  cerrarFlotante() {
    if (this.pv && document.pictureInPictureElement === this.pv) document.exitPictureInPicture().catch(() => {});
  },
  /** Dibuja el cronómetro en el lienzo que alimenta el vídeo flotante */
  dibujar(fin = false) {
    if (!this.pc) return;
    const g = this.pc.getContext('2d'), W = this.pc.width, H = this.pc.height;
    const resto = Math.max(0, Math.ceil((this.fin - Date.now()) / 1000));
    g.fillStyle = fin ? '#0a7a0a' : '#1a1a19';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.font = '600 30px system-ui, -apple-system, "Segoe UI", sans-serif';
    g.globalAlpha = 0.75;
    g.fillText(fin ? 'Descanso terminado' : 'Descanso', W / 2, 62);
    g.globalAlpha = 1;
    g.font = `800 ${fin ? 64 : 120}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    g.fillText(fin ? '¡Vamos!' : `${Math.floor(resto / 60)}:${pad(resto % 60)}`, W / 2, fin ? 175 : 195);
    if (!fin) {
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(40, 232, W - 80, 10);
      g.fillStyle = '#fb7185';
      g.fillRect(40, 232, (W - 80) * Math.min(1, resto / this.total), 10);
    }
  },
  ajustar(s) {
    this.fin = Math.max(Date.now() + 1000, this.fin + s * 1000);
    this.total = Math.max(1, this.total + s);
    if (!this.timer) this.mostrar();
    this.programarSonido();
    this.tick();
  },
  parar() {
    clearInterval(this.timer); this.timer = null;
    this.cancelarSonido();
    this.el.hidden = true;
    this.el.classList.remove('fin');
    document.body.classList.remove('descansando');
    guardarLocal('descansoFin', null);
    this.pantallaEncendida(false);
    this.cerrarFlotante();
  },
  audio() {
    try { this.ctx ||= new (window.AudioContext || window.webkitAudioContext)(); this.ctx.resume?.(); } catch { this.ctx = null; }
  },
  /** El pitido se programa por adelantado: suena aunque el navegador ralentice los temporizadores */
  programarSonido() {
    this.cancelarSonido();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + Math.max(0, (this.fin - Date.now()) / 1000);
    [0, 0.3, 0.6].forEach(d => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.frequency.value = d === 0.6 ? 1175 : 880;
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.exponentialRampToValueAtTime(0.35, t0 + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.22);
      o.connect(g).connect(this.ctx.destination);
      o.start(t0 + d); o.stop(t0 + d + 0.25);
      this.nodos.push(o);
    });
  },
  cancelarSonido() { this.nodos.forEach(o => { try { o.stop(); } catch { /* ya parado */ } }); this.nodos = []; },
  /** Mantiene la pantalla encendida mientras corre el descanso (si el móvil lo permite) */
  bloqueo: null,
  async pantallaEncendida(si) {
    try {
      if (si && !this.bloqueo && 'wakeLock' in navigator && document.visibilityState === 'visible') {
        this.bloqueo = await navigator.wakeLock.request('screen');
        this.bloqueo.addEventListener('release', () => { this.bloqueo = null; });
      } else if (!si && this.bloqueo) { await this.bloqueo.release(); this.bloqueo = null; }
    } catch { this.bloqueo = null; /* sin permiso o no soportado */ }
  },
  mostrar() {
    this.pantallaEncendida(true);
    this.el.hidden = false;
    this.el.classList.remove('fin');
    document.body.classList.add('descansando');
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 250);
    guardarLocal('descansoFin', { fin: this.fin, total: this.total });
    this.tick();
  },
  tick() {
    const resto = Math.max(0, Math.ceil((this.fin - Date.now()) / 1000));
    $('.d-tiempo', this.el).textContent = `${Math.floor(resto / 60)}:${pad(resto % 60)}`;
    $('.d-lab', this.el).textContent = 'Descanso';
    $('.d-barra i', this.el).style.width = `${Math.min(100, (resto / this.total) * 100)}%`;
    this.dibujar();
    if (resto === 0) this.terminar();
  },
  terminar() {
    clearInterval(this.timer); this.timer = null;
    this.nodos = [];
    guardarLocal('descansoFin', null);
    navigator.vibrate?.([250, 120, 250, 120, 400]);
    this.el.classList.add('fin');
    $('.d-lab', this.el).textContent = 'Descanso terminado';
    $('.d-tiempo', this.el).textContent = '¡A por la siguiente!';
    this.dibujar(true);
    // Fondo verde un rato y se cierra; el canvas se repinta para que el vídeo reciba el fotograma
    const repinta = setInterval(() => this.dibujar(true), 500);
    setTimeout(() => { clearInterval(repinta); if (!this.timer) this.parar(); }, 6000);
  },
};

/* ---------- Selector de pesos (tablas con los pesos de una máquina o de las mancuernas) ---------- */
/** Solo en este móvil: selectorPesos = { activo, tablas: [{ id, nombre, pesos: [3, 6, 8…] }] }; tablaEj = { ejercicioId: [tablaId, …] } */
const confPesos = () => { const c = leerLocal('selectorPesos', null) || {}; return { activo: !!c.activo, tablas: Array.isArray(c.tablas) ? c.tablas : [] }; };
const guardarConfPesos = c => guardarLocal('selectorPesos', c);
const tablaEjMap = () => leerLocal('tablaEj', {}) || {};
/** Tablas de un ejercicio (lista de ids; la v23 guardaba solo una) */
const tablasDeEj = (ejId, m = tablaEjMap()) => { const v = m[ejId]; return !v ? [] : Array.isArray(v) ? v : [v]; };
function asignarTablas(ejId, ids) { const m = tablaEjMap(); if (ids.length) m[ejId] = ids; else delete m[ejId]; guardarLocal('tablaEj', m); }
/** Pesos de las tablas del ejercicio juntos (ordenados y sin repetir) si el modo está activado; si no tiene, null */
function pesosDe(ejId) {
  const c = confPesos();
  if (!c.activo || !ejId) return null;
  const ids = tablasDeEj(ejId);
  const ps = [...new Set(c.tablas.filter(t => ids.includes(t.id)).flatMap(t => t.pesos))].sort((a, b) => a - b);
  return ps.length ? ps : null;
}
/** Botones para marcar una o varias tablas */
const chipsTablas = (tablas, marcadas, attr) => `<div class="chips" ${attr}>${tablas.map(t => `<button type="button" class="chip ${marcadas.includes(t.id) ? 'on' : ''}" data-t="${t.id}" aria-pressed="${marcadas.includes(t.id)}">${esc(t.nombre)}</button>`).join('')}</div>`;
/** "3, 6, 8, 16, 22,5" -> [3, 6, 8, 16, 22.5] (ordenados y sin repetir). null si algo no es un número */
function leerPesos(txt) {
  const out = [];
  for (let t of String(txt || '').split(/[;\s]+|,\s+/)) {
    t = t.replace(/,$/, '');
    if (!t) continue;
    for (const u of (t.match(/,/g) || []).length > 1 ? t.split(',') : [t]) {
      const n = aNum(u);
      if (n == null) return null;
      out.push(n);
    }
  }
  return [...new Set(out)].sort((a, b) => a - b);
}
const textoPesos = ps => ps.map(w => valorInput(w)).join(', ');

function vistaSelectorPesos() {
  const c = confPesos(), m = tablaEjMap(), ejs = ejercicios();
  const usadaEn = t => ejs.filter(e => tablasDeEj(e.id, m).includes(t.id)).map(e => nomEj(e));
  const info = t => { const u = usadaEn(t); return `${t.pesos.length ? `${t.pesos.length} pesos` : 'Sin pesos todavía'}${u.length ? ` · en ${u.map(esc).join(', ')}` : ' · sin ejercicios'}`; };
  const html = `
    ${cabecera('Pesos', { atras: '#/ajustes' })}
    <main class="wrap">
      <div class="card pad"><label class="interruptor"><input type="checkbox" id="sp-activo" ${c.activo ? 'checked' : ''}>
        <span><b>Elegir el peso de una lista</b><br><small>En los ejercicios que tengan tabla, el peso de cada serie se elige en un desplegable con los pesos de la máquina o de las mancuernas, y − / + saltan al peso anterior o al siguiente.</small></span></label></div>
      <h2 class="sec">Tablas de pesos</h2>
      ${c.tablas.length ? '' : '<p class="nota">Crea una tabla por cada máquina o juego de pesos, por ejemplo «De uno en uno» o «De dos en dos».</p>'}
      ${c.tablas.map(t => `<div class="card pad tabla-pesos" data-tabla="${t.id}">
        <label class="campo"><span>Nombre</span><input data-t-nombre maxlength="40" value="${esc(t.nombre)}" placeholder="Mancuernas"></label>
        <label class="campo"><span>Pesos en kg, separados por comas</span><input data-t-pesos inputmode="decimal" value="${esc(textoPesos(t.pesos))}" placeholder="3, 6, 8, 16, 22"></label>
        <div class="gen-pesos"><span>Rellenar de</span><input data-g-de inputmode="decimal" placeholder="1" aria-label="Desde"><span>a</span><input data-g-a inputmode="decimal" placeholder="30" aria-label="Hasta"><span>, cada</span><input data-g-cada inputmode="decimal" placeholder="1" aria-label="De cuánto en cuánto"><span>kg</span>
          <button class="btn peq" type="button" data-g>Rellenar</button></div>
        <p class="nota" data-t-info style="padding:0">${info(t)}</p>
        <p class="err" data-t-err hidden></p>
        <button class="btn peq peligro" type="button" data-t-borrar style="justify-self:start">${I.papelera} Borrar tabla</button>
      </div>`).join('')}
      <button class="btn ancho" type="button" id="sp-nueva">${I.mas} Nueva tabla</button>
      <h2 class="sec">Tablas de cada ejercicio</h2>
      ${!c.tablas.length ? '<p class="nota">Cuando tengas alguna tabla podrás ponérsela aquí a tus ejercicios.</p>'
        : !ejs.length ? '<p class="nota">Aún no tienes ejercicios.</p>'
        : `<div class="card pad comparar-con">${ejs.map(e => `<div class="fila-tablas"><span>${esc(nomEj(e))}</span>
          ${chipsTablas(c.tablas, tablasDeEj(e.id, m), `data-ej-tablas="${e.id}"`)}</div>`).join('')}</div>`}
      <p class="nota">Toca una o varias: si marcas dos, el ejercicio tendrá los pesos de las dos juntos, sin repetir. También puedes elegirlas al editar cada ejercicio. Las tablas se guardan solo en este móvil.</p>
    </main>`;
  return {
    html,
    formulario: true,
    bind() {
      $('#sp-activo').onchange = ev => {
        const c = confPesos(); c.activo = ev.target.checked; guardarConfPesos(c);
        toast(c.activo ? 'Selector de pesos activado' : 'Selector de pesos desactivado');
      };
      $('#sp-nueva').onclick = () => {
        const c = confPesos();
        c.tablas.push({ id: uid(), nombre: `Tabla ${c.tablas.length + 1}`, pesos: [] });
        guardarConfPesos(c);
        render();
        setTimeout(() => $$('[data-t-pesos]').at(-1)?.focus(), 50);
      };
      $$('.tabla-pesos').forEach(card => {
        const id = card.dataset.tabla, err = $('[data-t-err]', card), inpPesos = $('[data-t-pesos]', card);
        const cambiar = fn => { const c = confPesos(), t = c.tablas.find(t => t.id === id); if (!t) return; fn(t); guardarConfPesos(c); $('[data-t-info]', card).innerHTML = info(t); };
        $('[data-t-nombre]', card).onchange = ev => cambiar(t => { t.nombre = ev.target.value.trim() || 'Sin nombre'; });
        const guardarPesos = () => {
          const ps = leerPesos(inpPesos.value);
          if (!ps) { err.textContent = 'Revisa los pesos: solo números separados por comas (p. ej. 3, 6, 8, 16, 22,5).'; err.hidden = false; return; }
          err.hidden = true;
          cambiar(t => { t.pesos = ps; });
          inpPesos.value = textoPesos(ps);
        };
        inpPesos.onchange = guardarPesos;
        const cada = $('[data-g-cada]', card);
        $('[data-g]', card).onclick = () => {
          const de = aNum($('[data-g-de]', card).value || '1'), a = aNum($('[data-g-a]', card).value), paso = aNum(cada.value || '1');
          if (de == null || a == null || !(paso > 0) || a < de || (a - de) / paso > 300) {
            err.textContent = 'Pon desde qué peso, hasta cuál y de cuánto en cuánto (p. ej. de 2 a 30, cada 2 kg).'; err.hidden = false; return;
          }
          const ps = [];
          for (let w = de; w <= a + 1e-9; w = redondea2(w + paso)) ps.push(redondea2(w));
          inpPesos.value = textoPesos(ps);
          guardarPesos();
          toast(`${ps.length} pesos`);
        };
        $('[data-t-borrar]', card).onclick = () => {
          const c = confPesos(), t = c.tablas.find(t => t.id === id);
          if (!t || !confirm(`¿Borrar la tabla «${t.nombre}»? Los ejercicios que la usan volverán a escribir el peso a mano.`)) return;
          c.tablas = c.tablas.filter(x => x.id !== id);
          guardarConfPesos(c);
          const m = tablaEjMap();
          for (const k in m) { const ids = tablasDeEj(k, m).filter(x => x !== id); if (ids.length) m[k] = ids; else delete m[k]; }
          guardarLocal('tablaEj', m);
          render();
        };
      });
      $$('[data-ej-tablas]').forEach(g => g.onclick = ev => {
        const b = ev.target.closest('[data-t]');
        if (!b) return;
        const ejId = g.dataset.ejTablas, ids = tablasDeEj(ejId);
        asignarTablas(ejId, ids.includes(b.dataset.t) ? ids.filter(x => x !== b.dataset.t) : [...ids, b.dataset.t]);
        const y = scrollY; render(); scrollTo(0, y);
      });
    },
  };
}

/* ---------- Editor de series (registro y rutinas) ---------- */
/**
 * est = { series: [{r, kg, c, rir, hecha}], previas: [{r, kg, c, rir}], ejId(), corporal(), fecha(), sinAvisos }
 *   previas = última vez, se muestran como pista
 *   corporal() = el ejercicio suma el peso corporal: cada serie tiene la casilla «PC» (c), marcada por defecto,
 *   y entonces kg son los kilos extra (pueden ser negativos, p. ej. máquina con ayuda)
 *   rir = fallo (0) o repeticiones en la recámara; si no se ha tocado sale el de por defecto del ejercicio (rirInicial)
 * Al marcar ✓ una serie vacía se rellena con la pista, empieza el descanso y se avisa si es récord.
 */
const conPC = s => s.c ?? true;   // en ejercicios con peso corporal, la casilla viene marcada salvo que se quite
const redondea2 = n => Math.round(n * 100) / 100;
/** Valor para un input: 0 se ve como "0" (no vacío) y los decimales con coma */
const valorInput = v => (v === 0 ? '0' : aInputNum(v));
/**
 * Cada serie es una sola línea:  nº  [− reps +] × [− kg +]  ✓
 * Deslizando la serie a la izquierda (o tocando su número) aparecen: fallo/recámara, PC (si suma peso corporal) y borrar.
 */
/** El peso de la tabla más cercano */
const pesoDeTabla = (tabla, kg) => tabla.reduce((m, w) => (Math.abs(w - kg) < Math.abs(m - kg) ? w : m), tabla[0]);
function editorSeries(el, est, alCambiar = () => {}) {
  const pista = i => est.previas?.[i] || est.previas?.at(-1) || null;
  const rirDe = (s, i) => s.rir ?? rirInicial(est.ejId?.(), est.previas, i);
  let abierto = -1;   // serie con el selector de fallo/recámara desplegado
  let deslizada = -1; // serie con las acciones a la vista
  if (el._alFoco) { el.removeEventListener('focusin', el._alFoco); el._alFoco = null; }   // de la versión anterior
  const stepper = (campo, i, valor, ph, etiqueta) => `<div class="stp">
      <button type="button" data-paso="${campo}" data-i="${i}" data-d="-1" aria-label="${etiqueta} serie ${i + 1}: uno menos">−</button>
      <input data-${campo}="${i}" inputmode="decimal" placeholder="${ph}" value="${valor}" aria-label="${etiqueta} serie ${i + 1}">
      <button type="button" data-paso="${campo}" data-i="${i}" data-d="1" aria-label="${etiqueta} serie ${i + 1}: uno más">+</button></div>`;
  /** Igual que el de kg pero con un desplegable con los pesos de la tabla del ejercicio */
  const stepperPesos = (i, s, ph, etiqueta, tabla) => {
    let v = aNumSigno(s.kg);
    // Un peso que no está en la tabla (de antes de tenerla, o de una sugerencia) pasa al más cercano de la tabla,
    // salvo que lo hayas escrito tú con «Otro peso…»
    if (v != null && !tabla.includes(v) && !s.aMano) { v = pesoDeTabla(tabla, v); s.kg = v; }
    const phN = aNumSigno(ph);
    if (phN != null && phN > 0 && !tabla.includes(phN)) ph = valorInput(pesoDeTabla(tabla, phN));
    const ops = v != null && !tabla.includes(v) ? [...tabla, v].sort((a, b) => a - b) : tabla;
    return `<div class="stp">
      <button type="button" data-paso="kg" data-i="${i}" data-d="-1" aria-label="${etiqueta} serie ${i + 1}: peso anterior">−</button>
      <select data-kg="${i}" class="${v == null ? 'vacio' : ''}" aria-label="${etiqueta} serie ${i + 1}"><option value="__otro">Otro peso…</option><option value="" hidden ${v == null ? 'selected' : ''}>${ph}</option>${ops.map(w => `<option value="${valorInput(w)}" ${v === w ? 'selected' : ''}>${valorInput(w)}</option>`).join('')}</select>
      <button type="button" data-paso="kg" data-i="${i}" data-d="1" aria-label="${etiqueta} serie ${i + 1}: peso siguiente">+</button></div>`;
  };
  function pintar() {
    const corp = !!est.corporal?.();
    const pc = corp ? pesoCorporalEn(est.fecha?.() || hoyISO()) : null;
    const infoPC = !corp ? '' : pc
      ? `<p class="nota pc-info">${I.persona} Peso corporal: <b>${fmtKg(pc.kg)}</b> ${pc.fecha === (est.fecha?.() || hoyISO()) ? 'de ese día' : `(del ${fechaCorta(pc.fecha)}, el más cercano)`}. Los kg son extra (en negativo si es con ayuda).</p>`
      : `<p class="nota pc-info">${I.persona} No tienes ningún peso registrado: <a href="#/peso">apúntalo en «Peso»</a> para sumarlo. Los kg son extra.</p>`;
    const varias = est.series.length > 1;
    const tabla = pesosDe(est.ejId?.());
    el.innerHTML = `${infoPC}<div class="card series2"><div class="ser-cab"><span>#</span><span>Reps</span><span></span><span>${corp ? 'Kg extra' : 'Kg'}</span><span>Hecha</span><span></span></div>
      ${est.series.map((s, i) => {
        const p = pista(i), c = corp && conPC(s), rir = rirDe(s, i);
        const marcas = [rir ? `${rir} rec.` : '', corp && !c ? 'sin PC' : ''].filter(Boolean);
        return `<div class="ser ${s.hecha ? 'hecha' : ''} ${deslizada === i ? 'abierta' : ''}" data-fila="${i}">
          <div class="ser-acc">
            <button type="button" class="acc-rir ${rir ? '' : 'fallo'}" data-rir="${i}">${rir ? `<b>+${rir}</b>recámara` : '<b>Fallo</b>cambiar'}</button>
            ${corp ? `<button type="button" class="acc-pc" data-pc="${i}" aria-pressed="${c}"><b>PC</b>${c ? 'quitar' : 'sumar'}</button>` : ''}
            <button type="button" class="acc-borrar" data-quitar="${i}" ${varias ? '' : 'disabled'}>${I.papelera}Borrar</button>
          </div>
          <div class="ser-front"${deslizada === i ? ` style="transform: translateX(-${68 * (corp ? 3 : 2)}px)"` : ''}>
            <button type="button" class="num" data-num="${i}" aria-label="Serie ${i + 1}: más opciones (fallo, borrar…)" aria-expanded="${deslizada === i}"><span class="n">${i + 1}<span class="corona" hidden title="¡Sería récord!">${I.corona}</span></span>${marcas.map(m => `<small>${m}</small>`).join('')}</button>
            ${stepper('r', i, valorInput(s.r), p ? valorInput(p.r) : '10', 'Reps')}
            <span class="x">×</span>
            ${(tabla ? (v, ph, et) => stepperPesos(i, s, ph, et, tabla) : (v, ph, et) => stepper('kg', i, v, ph, et))(valorInput(s.kg), c ? (p && p.kg ? aInputNum(p.kg) : '+0') : p && p.kg ? aInputNum(p.kg) : '—', c ? 'Kg extra' : 'Kg')}
            <button type="button" class="check" data-hecha="${i}" aria-pressed="${!!s.hecha}" aria-label="Serie ${i + 1} hecha: empezar descanso" ${est.soloPlan ? 'disabled title="Se podrá marcar ese día"' : ''}>${I.check}</button>
            <button type="button" class="grip" data-num="${i}" tabindex="-1" aria-hidden="true">${I.desliza}</button>
          </div></div>
        ${abierto === i ? `<div class="rir-sel" role="group" aria-label="Serie ${i + 1}: ¿al fallo o cuántas guardaste?">
          ${OPCIONES_RIR.map(n => `<button type="button" class="chip ${n === rir ? 'on' : ''}" data-rir-valor="${n}">${n ? `${n}${n === 5 ? '+' : ''}` : 'Al fallo'}</button>`).join('')}
          <small>en la recámara</small></div>` : ''}`;
      }).join('')}</div>
      <button class="btn ancho anadir-serie" type="button" data-mas>${I.mas} Añadir serie</button>`;
    coronas();
  }
  /** Suma d a las reps o a los kg de la serie i. Si está vacía, parte de lo de la última vez. */
  function paso(campo, i, d) {
    const s = est.series[i], p = pista(i);
    if (campo === 'r') {
      const base = aNum(s.r) ?? (p ? p.r : 0);
      s.r = Math.max(0, redondea2(base + d)) || '';
      s.editada = true;
    } else {
      const c = !!est.corporal?.() && conPC(s);
      const base = (c ? aNumSigno(s.kg) : aNum(s.kg)) ?? (p?.kg || 0);
      const tabla = pesosDe(est.ejId?.());
      const n = !tabla ? redondea2(base + d)
        : d > 0 ? (tabla.find(w => w > base + 1e-9) ?? tabla.at(-1)) : ([...tabla].reverse().find(w => w < base - 1e-9) ?? tabla[0]);
      s.kg = c ? n : Math.max(0, n);
      s.editada = true;
      if (tabla) delete s.aMano;
      if (s.c === undefined && p?.c !== undefined) s.c = p.c;
    }
    const inp = $(`[data-${campo}="${i}"]`, el);
    if (inp) { inp.value = valorInput(s[campo]); inp.classList.toggle('vacio', inp.value === ''); }
    coronas();
    alCambiar();
  }
  /** Mejores marcas anteriores del ejercicio (sin contar el entreno que se está editando) */
  function mejorPrevio() {
    const id = est.ejId?.();
    if (!id) return null;
    const otros = entrenosDe(id).filter(x => x.id !== est.excluirId);
    if (!otros.length) return null;
    const mp = { pesoMax: 0, rm: 0, repsMax: 0 };
    for (const e of otros) { const m = metricas(e); for (const k in mp) mp[k] = Math.max(mp[k], m[k]); }
    return mp;
  }
  /** Corona en las series que, con lo escrito, batirían el peso máximo o el 1RM (o las reps, si no lleva peso) */
  function coronas() {
    const mp = mejorPrevio(), corp = !!est.corporal?.(), fecha = est.fecha?.() || hoyISO();
    est.series.forEach((s, i) => {
      let rec = false;
      const r = aNum(s.r) || 0;
      if (mp && r > 0) {
        const c = corp && conPC(s);
        const carga = Math.max(0, cargaDe({ kg: (c ? aNumSigno(s.kg) : aNum(s.kg)) || 0, c }, fecha));
        if (mp.pesoMax > 0) {
          const rm = carga > 0 ? Math.round((r === 1 ? carga : carga * (1 + r / 30)) * 10) / 10 : 0;
          rec = carga > mp.pesoMax + 1e-9 || rm > mp.rm + 1e-9;
        } else rec = carga === 0 && r > mp.repsMax + 1e-9;
      }
      const f = $(`[data-fila="${i}"]`, el);
      if (!f) return;
      $('.corona', f).hidden = !rec;
      f.classList.toggle('record', rec);
    });
  }
  const fila = i => $(`[data-fila="${i}"]`, el);
  const anchoAcc = f => $('.ser-acc', f).offsetWidth;
  function deslizar(i) {   // abre las acciones de la serie i (o cierra todas con -1)
    $$('.ser', el).forEach(f => {
      const abre = +f.dataset.fila === i;
      f.classList.toggle('abierta', abre);
      $('.ser-front', f).style.transform = abre ? `translateX(-${anchoAcc(f)}px)` : '';
      $('.num', f).setAttribute('aria-expanded', abre);
    });
    deslizada = i;
  }

  // Gestos: − / + (mantener pulsado repite) y deslizar la serie
  let repetir = null, gesto = null, sinClick = false;
  const pararRepetir = () => { clearTimeout(repetir); clearInterval(repetir); repetir = null; };
  el.onpointerdown = ev => {
    const front = ev.target.closest('.ser-front');
    if (!front || ev.button > 0) return;
    const f = front.parentElement, i = +f.dataset.fila;
    gesto = { i, f, front, x0: ev.clientX, y0: ev.clientY, base: deslizada === i ? -anchoAcc(f) : 0, dx: 0, activo: false, id: ev.pointerId, boton: null };
    const b = ev.target.closest('[data-paso]');
    if (b) {
      // El − / + actúa al soltar sin moverse (así deslizar empezando encima no lo cambia); mantenido, repite
      ev.preventDefault();   // que no robe el foco ni haga zoom
      const g = gesto;
      g.boton = { campo: b.dataset.paso, i: +b.dataset.i, d: +b.dataset.d, hecho: false };
      pararRepetir();
      repetir = setTimeout(() => {
        if (gesto !== g || g.activo) return;
        g.boton.hecho = true;
        paso(g.boton.campo, g.boton.i, g.boton.d);
        repetir = setInterval(() => paso(g.boton.campo, g.boton.i, g.boton.d), 110);
      }, 450);
    }
  };
  el.onpointermove = ev => {
    if (!gesto || ev.pointerId !== gesto.id) return;
    const dx = ev.clientX - gesto.x0, dy = ev.clientY - gesto.y0;
    if (!gesto.activo) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2) {
        if (Math.abs(dy) > 12) { pararRepetir(); gesto = null; }   // está haciendo scroll
        return;
      }
      if (gesto.boton?.hecho) return;   // ya estaba repitiendo: no se desliza
      pararRepetir();
      gesto.activo = true;
      gesto.front.setPointerCapture?.(ev.pointerId);
      gesto.front.classList.add('arrastrando');
      document.activeElement?.blur?.();
      if (deslizada !== -1 && deslizada !== gesto.i) deslizar(-1);
    }
    const w = anchoAcc(gesto.f);
    gesto.dx = Math.min(0, Math.max(-w - 20, gesto.base + dx));
    gesto.front.style.transform = `translateX(${gesto.dx}px)`;
  };
  const soltar = ev => {
    if (!gesto || ev.pointerId !== gesto.id) return;
    const g = gesto; gesto = null;
    pararRepetir();
    if (g.activo) {
      g.front.classList.remove('arrastrando');
      sinClick = true; setTimeout(() => { sinClick = false; }, 50);
      deslizar(g.dx < -anchoAcc(g.f) / 2 ? g.i : -1);
    } else if (g.boton && !g.boton.hecho && ev.type === 'pointerup') {
      paso(g.boton.campo, g.boton.i, g.boton.d);
      try { navigator.vibrate?.(8); } catch { /* sin vibración */ }
    }
  };
  el.onpointerup = soltar;
  el.onpointercancel = soltar;

  el.oninput = ev => {
    const t = ev.target;
    // «Otro peso…» del desplegable: se cambia por una casilla para escribir un peso que no está en la tabla
    if (t.tagName === 'SELECT' && t.value === '__otro') {
      const i = +t.dataset.kg, inp = document.createElement('input');
      inp.dataset.kg = i; inp.inputMode = 'decimal'; inp.placeholder = 'kg';
      inp.value = valorInput(est.series[i].kg);
      inp.setAttribute('aria-label', t.getAttribute('aria-label'));
      t.replaceWith(inp); inp.focus(); inp.select();
      inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } };
      // Al salir vuelve el desplegable (con el peso escrito en la lista); con retraso para no comerse el toque en otro botón
      inp.onblur = () => setTimeout(() => { if (inp.isConnected) pintar(); }, 250);
      return;
    }
    if (t.dataset.r) Object.assign(est.series[+t.dataset.r], { r: t.value, editada: true });
    if (t.dataset.kg) {
      const s = est.series[+t.dataset.kg], tb = pesosDe(est.ejId?.());
      Object.assign(s, { kg: t.value, editada: true });
      if (t.tagName === 'SELECT') { t.classList.toggle('vacio', t.value === ''); if (!tb || tb.includes(aNumSigno(t.value))) delete s.aMano; }
      else if (tb) s.aMano = true;   // escrito con «Otro peso…»
    }
    coronas();
    alCambiar();
  };
  el.onclick = ev => {
    if (sinClick) { ev.preventDefault(); return; }
    const b = ev.target.closest('button');
    if (!b) { if (deslizada !== -1 && abierto === -1 && !ev.target.closest('.ser-acc')) deslizar(-1); return; }
    if (b.dataset.paso) { if (ev.detail === 0) paso(b.dataset.paso, +b.dataset.i, +b.dataset.d); return; }   // con teclado
    if (b.dataset.num) { const i = +b.dataset.num; deslizar(deslizada === i ? -1 : i); return; }
    if (b.dataset.hecha) {
      if (est.soloPlan) return;
      const i = +b.dataset.hecha, s = est.series[i], p = pista(i);
      s.hecha = !s.hecha;
      if (s.hecha) {
        if (!String(s.r ?? '').trim() && p) s.r = p.r;
        if (!String(s.kg ?? '').trim() && p) {
          if (p.kg) s.kg = p.kg;
          if (s.c === undefined && p.c !== undefined) s.c = p.c;   // misma casilla PC que la última vez
        }
        if (s.rir == null) s.rir = rirDe(s, i);   // se queda con lo que se veía aunque luego cambies el de por defecto
        if ((est.fecha?.() || hoyISO()) === hoyISO()) Descanso.empezar(est.descanso?.());
        recordEnVivo(est);
      }
    } else if (b.dataset.rir) {
      // Abre las opciones y la serie sigue deslizada; volver a tocarlo lo cierra todo
      const i = +b.dataset.rir;
      if (abierto === i) { abierto = -1; deslizada = -1; } else { abierto = i; deslizada = i; }
      pintar(); return;
    }
    else if (b.dataset.rirValor) { Object.assign(est.series[abierto], { rir: +b.dataset.rirValor, editada: true }); abierto = -1; }
    else if (b.dataset.pc) { const s = est.series[+b.dataset.pc]; s.c = !conPC(s); s.editada = true; }
    else if (b.dataset.quitar && est.series.length > 1) { est.series.splice(+b.dataset.quitar, 1); abierto = -1; }
    else if ('mas' in b.dataset) { const u = est.series.at(-1); est.series.push({ r: u?.r ?? '', kg: u?.kg ?? '', c: u?.c, rir: u?.rir, hecha: false, editada: true }); }
    else return;
    deslizada = -1;
    pintar(); alCambiar();
  };
  pintar();
  // Las dos primeras veces, la primera serie se asoma a la izquierda para enseñar que se puede deslizar
  const vistas = leerLocal('pistaDeslizar', 0) || 0;
  if (vistas < 2 && !editorSeries.pistaHecha && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    editorSeries.pistaHecha = true;   // una vez por cada vez que se abre la app
    guardarLocal('pistaDeslizar', vistas + 1);
    setTimeout(() => $('[data-fila="0"] .ser-front', el)?.classList.add('pista-desliza'), 700);
  }
}

/** Al marcar ✓: si lo hecho hasta ahora en este ejercicio supera un récord, avisa al momento (una vez por métrica). */
function recordEnVivo(est) {
  const ejId = est.ejId?.();
  if (!ejId || est.sinAvisos) return;
  const rec = records().porEj[ejId];
  if (!rec || !rec.n) return;   // la primera vez no hay récord que batir
  const corp = !!ejercicio(ejId).corporal;
  const hechas = est.series.filter(s => s.hecha).map(s => {
    const c = corp && conPC(s);
    return { r: aNum(s.r) || 0, kg: (c ? aNumSigno(s.kg) : aNum(s.kg)) || 0, c };
  });
  const m = metricas({ series: hechas, fecha: est.fecha?.() || hoyISO() });
  const avisados = est.avisados && !Array.isArray(est.avisados) ? est.avisados : (est.avisados = {});
  const nuevos = [], h = records().hist[ejId] || {}, fecha = est.fecha?.() || hoyISO();
  for (const k of METRICAS_PR(!m.pesoMax)) {
    const med = medallaDe(m[k], (h[k] || []).filter(p => p.f <= fecha), fecha);
    if (med && RANGO_MEDALLA[med.medalla] > (avisados[k] || 0)) { avisados[k] = RANGO_MEDALLA[med.medalla]; nuevos.push({ k, valor: m[k], ...med }); }
  }
  if (nuevos.length) avisoRecord(nomEj(ejercicio(ejId)), nuevos);
}
function avisoRecord(nombre, prs) {
  document.querySelector('.aviso-record')?.remove();
  const d = document.createElement('div');
  d.className = 'aviso-record';
  d.setAttribute('role', 'status');
  d.innerHTML = `<span class="copa medalla" aria-hidden="true">${MEDALLAS[mejorMedalla(prs)].e}</span><div><b>¡Récord en ${esc(nombre)}!</b>
    ${prs.map(p => `<small>${lineaPR(p)} <i>(antes ${FMT_METRICA[p.k](p.antes)})</i></small>`).join('')}</div>`;
  d.onclick = () => d.remove();
  document.body.append(d);
  try { navigator.vibrate?.([60, 40, 120]); } catch { /* sin vibración */ }
  setTimeout(() => d.remove(), 5000);
}

/** Valida y convierte las series. soloUsadas: solo las marcadas ✓ o con reps escritas.
 *  corporal: el ejercicio suma el peso corporal (se guarda c: true/false en cada serie).
 *  rirDe(s, i): fallo/recámara de cada serie (se guarda como rir). */
/** Serie que cuenta al guardar: marcada ✓, tocada, o escrita a mano (las rellenadas con lo de la última vez y sin tocar, no) */
const usada = s => s.hecha || s.editada || (!s.pre && !!String(s.r ?? '').trim());
function limpiarSeries(series, soloUsadas, corporal, rirDe = s => s.rir ?? 0) {
  const out = [];
  for (const [i, s] of series.entries()) {
    const rTxt = String(s.r ?? '').trim(), kTxt = String(s.kg ?? '').trim();
    if (soloUsadas && !usada(s)) continue;
    if (!rTxt && !kTxt) continue;
    const r = aNum(rTxt);
    if (!(r > 0)) return { error: 'Revisa las repeticiones: un número, con decimales si quieres (p. ej. 10 u 8,5).' };
    const c = !!corporal && conPC(s);
    const kg = kTxt ? (c ? aNumSigno(kTxt) : aNum(kTxt)) : 0;
    if (kg == null) {
      return { error: !c && /^\s*[-−–]/.test(kTxt) ? 'Los kilos negativos solo valen con «PC» marcado (peso corporal con ayuda).'
        : 'Revisa el peso de las series (p. ej. 22,5).' };
    }
    const rir = rirDe(s, i);
    out.push(corporal ? { r, kg, c, rir } : { r, kg, rir });
  }
  return { series: out };
}
const ultimoDe = (ejId, excluir) => entrenosDe(ejId).filter(x => x.id !== excluir).at(-1) || null;

/* ---------- Sugerencias: qué toca hoy y qué mejorar ----------
 * Doble progresión dentro de un rango de reps (el del ejercicio o uno automático):
 *   · Peso «de trabajo» = el que más series tuvo la última vez (si empatan, el mayor). Las series con menos peso
 *     son de calentamiento y se repiten igual.
 *   · Llegaste al máximo en todas (o te sobraban 3+ en la recámara) → sube al siguiente peso y empieza por el mínimo.
 *   · No llegaste al mínimo yendo al fallo → baja.
 *   · 3 sesiones seguidas con el mismo peso sin sumar reps → estancado: descarga (un escalón menos) y vuelta a subir.
 *   · Más de 3 semanas sin hacerlo → vuelve suave: lo de la última vez.
 *   · Si no, mismo peso y más reps: +1 por serie, +2 si te sobraban 2 o más.
 * Además, «mejoras» opcionales con su propio botón (añadir una serie, descansar más…). */
const SUG_DIAS_PARON = 21;
/** Rango de reps: el del ejercicio o uno automático según el tipo de ejercicio */
function rangoDe(ejId, sinPeso) {
  const a = ajustesDe(ejId);
  if (a.min > 0 && a.max >= a.min) return { min: a.min, max: a.max, auto: false };
  const ej = ejercicio(ejId), cat = categoria(ej.categoriaId).nombre || '';
  if (/gemel|abdom|crunch|plancha|core/i.test(ej.nombre + ' ' + cat)) return { min: 15, max: 25, auto: true };
  if (sinPeso) return { min: 12, max: 20, auto: true };
  return { min: 8, max: 12, auto: true };
}
/** Siguiente o anterior escalón de peso (tabla de la máquina, o el incremento del ejercicio) */
function otroPeso(ejId, base, dir) {
  const tabla = pesosDe(ejId), inc = ajustesDe(ejId).inc > 0 ? ajustesDe(ejId).inc : 2.5;
  if (!tabla) return Math.max(0, Math.round((base + dir * inc) * 100) / 100);
  // Si el peso guardado no está exacto en la tabla (60,6 frente a 60,63), cuenta como el más cercano
  const cerca = tabla.reduce((m, w, i) => (Math.abs(w - base) < Math.abs(tabla[m] - base) ? i : m), 0);
  if (Math.abs(tabla[cerca] - base) <= Math.max(0.3, base * 0.01)) return tabla[cerca + dir] ?? base;
  return dir > 0 ? tabla.find(w => w > base) ?? base : [...tabla].reverse().find(w => w < base) ?? base;
}
/** Lo esencial de una sesión: peso de trabajo, sus series y las de calentamiento */
function analizar(e) {
  const clave = x => `${x.c ? 1 : 0}:${x.kg || 0}`;
  const grupos = {};
  for (const x of e.series) (grupos[clave(x)] ||= []).push(x);
  const trabajo = Object.values(grupos).sort((g, h) => h.length - g.length || (h[0].kg || 0) - (g[0].kg || 0))[0];
  const base = trabajo[0].kg || 0, c = !!trabajo[0].c;
  const calent = x => !!x.c === c && (x.kg || 0) < base - 1e-9;
  return { base, c, clave: clave(trabajo[0]), trabajo: e.series.filter(x => !calent(x)), calent, reps: trabajo.reduce((s, x) => s + (x.r || 0), 0) };
}

/* ---------- Series efectivas: el mismo peso en todas, entre 8 y 12 reps (o el rango del ejercicio), a 2 o menos del fallo ----------
 * El objetivo baja con el cansancio: 12, 10, 10, 8 (de máximo a mínimo del rango).
 * Mira la última vez. Lo que podías en cada serie = reps + las que dejaste en la recámara.
 *   · Peso de trabajo = el de más series efectivas (2 o menos en la recámara). Las de menos peso y 3+ en la recámara son calentamiento.
 *   · Alguna serie no llegaba al mínimo → el peso es alto: baja.
 *   · Todas llegaban al máximo, o la 1.ª llegaba al máximo y las demás superaban el esquema en 2 → el peso se queda corto: sube.
 *   · Si no, mismo peso y a por el esquema (una rep más donde ya llegabas).
 * Al cambiar de peso se calcula (con el 1RM) para que la 1.ª serie dé el máximo y la última no baje del mínimo. */
const RIR_EFECTIVA = 2;
/** Reps objetivo de n series con el cansancio: 12 · 12-10 · 12-10-8 · 12-10-10-8 · 12-10-10-10-8 (con el rango del ejercicio) */
function esquemaReps(n, R) {
  const mid = Math.round((R.min + R.max) / 2);
  if (n <= 1) return [R.max];
  if (n === 2) return [R.max, mid];
  return Array.from({ length: n }, (_, i) => {
    const v = R.max - (R.max - R.min) * i / (n - 1);
    return [R.max, mid, R.min].sort((a, b) => Math.abs(a - v) - Math.abs(b - v) || Math.abs(a - mid) - Math.abs(b - mid))[0];
  });
}
/** El peso para hacer «objetivo» reps, partiendo de una serie (kg × reps posibles); por escalones de la tabla o del incremento */
function pesoPara(ejId, kg, capacidad, objetivo) {
  const rm = kg * (1 + capacidad / 30), meta = rm / (1 + objetivo / 30);
  let k = kg;
  if (meta > kg) {
    k = otroPeso(ejId, kg, 1);   // al menos un escalón
    for (let n = 0; n < 30; n++) { const sig = otroPeso(ejId, k, 1); if (sig === k || sig > meta + 1e-9) break; k = sig; }
  } else if (meta < kg) {
    k = otroPeso(ejId, kg, -1);
    for (let n = 0; n < 30; n++) { if (k <= meta + 1e-9) break; const ant = otroPeso(ejId, k, -1); if (ant === k) break; k = ant; }
  }
  return Math.round(k * 100) / 100;
}
const rm1 = x => (x.kg || 0) * (1 + ((x.r || 0) + (x.rir ?? 0)) / 30);
function sugEfectivas(ejId, prev, R) {
  const kgTxt = k => `${textoKg({ kg: k, c: false })} kg`;
  const dias = diasEntre(prev.fecha, hoyISO());
  const tablaEj = pesosDe(ejId);
  const enTabla = k => (tablaEj && k > 0 && !tablaEj.includes(k) ? pesoDeTabla(tablaEj, k) : k);
  const efectiva = x => (x.rir ?? 0) <= RIR_EFECTIVA;
  // Peso de trabajo: el que más series efectivas tuvo (si empatan, el mayor)
  const cuenta = {};
  for (const x of prev.series) if (efectiva(x)) cuenta[x.kg || 0] = (cuenta[x.kg || 0] || 0) + 1;
  const pesos = Object.keys(cuenta).map(Number).sort((a, b) => cuenta[b] - cuenta[a] || b - a);
  const base = pesos.length ? pesos[0] : analizar(prev).base;
  const calent = x => (x.kg || 0) < base - 1e-9 && !efectiva(x);
  const trabajo = prev.series.filter(x => !calent(x));
  // Lo que podrías hacer con un peso w en cada serie
  const cap = (x, w) => Math.round(w > 0 ? 30 * (rm1(x) / w - 1) : (x.r || 0) + (x.rir ?? 0));
  const caps = trabajo.map(x => cap(x, base)), minCap = Math.min(...caps), maxCap = Math.max(...caps);
  const esq = esquemaReps(trabajo.length, R);
  const mixto = trabajo.some(x => Math.abs((x.kg || 0) - base) > 1e-9);
  const hechas = mixto ? trabajo.map(x => `${fmtN(x.r)}×${textoKg({ kg: x.kg || 0, c: false })}`).join(', ') : `${trabajo.map(x => fmtN(x.r)).join(', ')} con ${kgTxt(base)}`;
  const flojas = trabajo.filter(x => !efectiva(x)).length;
  let tipo = 'mantener', kg = enTabla(base), motivo;
  if (dias > SUG_DIAS_PARON) {
    motivo = `Hace ${dias} días que no lo haces: mismo peso, sin forzar.`;
  } else if (minCap < R.min) {
    kg = enTabla(pesoPara(ejId, base, Math.max(1, minCap), R.min + 1));
    tipo = kg < base ? 'bajar' : 'mantener';
    motivo = `Hiciste ${hechas}: no llegas a ${R.min} en todas. ${tipo === 'bajar' ? 'Baja el peso.' : 'Ya estás en el más bajo.'}`;
  } else if (minCap >= R.max || caps.every((c, i) => c >= esq[i] + (i ? 2 : 0))) {
    // El peso con el que la 1.ª serie da el máximo y la última no baja del mínimo; al menos un escalón más
    const w = Math.min(pesoPara(ejId, base, maxCap, R.max + 1), pesoPara(ejId, base, minCap, R.min + 1));
    kg = enTabla(Math.max(otroPeso(ejId, base, 1), w));
    tipo = kg > base ? 'subir' : 'mantener';
    motivo = `Hiciste ${hechas}${flojas ? ' y te sobraban reps' : ''}: el peso se te queda corto. ${tipo === 'subir' ? 'Sube.' : 'Ya estás en el más alto: añade una serie.'}`;
  } else {
    motivo = `Hiciste ${hechas}: estás en el rango. Mismo peso y a por el esquema.`;
  }
  const dentro = r => Math.min(R.max, Math.max(R.min, r));
  // Objetivo: el esquema (12, 10, 10, 8). Con el mismo peso, además una rep más donde ya llegabas; nunca más que la serie anterior.
  const rs = trabajo.map((x, i) => {
    if (dias > SUG_DIAS_PARON) return dentro(x.r || 0);
    if (kg !== base || mixto) return esq[i];
    return Math.min(R.max, Math.max(esq[i], (x.r || 0) + 1, caps[i] - RIR_EFECTIVA));
  });
  for (let i = 1; i < rs.length; i++) rs[i] = Math.min(rs[i], rs[i - 1]);
  const n = rs.length;
  let j = 0;
  const series = prev.series.map(x => (calent(x) ? { r: x.r, kg: enTabla(x.kg || 0) } : { r: rs[j++], kg }));
  const repsTxt = rs.every(r => r === rs[0]) ? `${n} × ${fmtN(rs[0])}` : `${rs.map(fmtN).join(', ')} reps`;
  const titulo = `${{ subir: 'Sube a', bajar: 'Baja a', mantener: 'Hoy:' }[tipo]} ${kgTxt(kg)} · ${repsTxt}`;
  if (mixto && dias <= SUG_DIAS_PARON) motivo += ' Todas con el mismo peso.';
  if (flojas && dias <= SUG_DIAS_PARON) motivo += ` ${flojas === 1 ? 'Una serie no fue efectiva' : `${flojas} series no fueron efectivas`} (más de 2 en la recámara).`;
  const nCal = prev.series.length - n;
  const extra = `Esquema ${esquemaReps(Math.max(n, 4), R).join('-')}: bajando con el cansancio, a 2 o menos del fallo.${nCal ? ` Calentamiento igual que la última vez.` : ''}`;
  const mejoras = [];
  if (n < 3 && dias <= SUG_DIAS_PARON && tipo !== 'bajar')
    mejoras.push({ id: 'serie', texto: `Solo ${n} ${n > 1 ? 'series' : 'serie'} efectiva${n > 1 ? 's' : ''}. Añade otra.`, boton: 'Añadir serie' });
  if (tipo === 'subir' && descansoDe(ejId) < 120)
    mejoras.push({ id: 'descanso', texto: `Descansas ${fmtSeg(descansoDe(ejId))}. Con más peso, 2 minutos te ayudan.`, boton: 'Poner 2:00' });
  return { tipo, series, motivo, texto: titulo, extra, mejoras, objetivo: { r: rs.at(-1), kg } };
}

function sugerencia(ejId, prev) {
  if (!prev?.series.length) return null;
  const A = analizar(prev), { base, c } = A;
  const sinPeso = !c && base === 0;
  const R = rangoDe(ejId, sinPeso);
  // Ejercicios con peso: series efectivas con el mismo peso, dentro del rango
  if (!sinPeso && !c && !prev.series.some(x => x.c)) return sugEfectivas(ejId, prev, R);
  const dentro = r => Math.min(R.max, Math.max(R.min, r));
  const kgTxt = k => `${textoKg({ kg: k, c })} kg`;
  const conPeso = sinPeso ? '' : ` con ${kgTxt(base)}`;
  const trabajo = A.trabajo, n = trabajo.length;
  const dias = diasEntre(prev.fecha, hoyISO());
  // Las 3 últimas sesiones con el mismo peso de trabajo
  const hist = entrenosDe(ejId).filter(e => e.fecha <= prev.fecha).slice(-3).map(analizar);
  const estancado = hist.length === 3 && hist.every(h => h.clave === A.clave) && hist[2].reps <= hist[0].reps;
  const todasMax = trabajo.every(x => x.r >= R.max);
  const sobradas = trabajo.every(x => x.rir != null && x.rir >= 3) && trabajo.every(x => x.r >= R.min);
  let tipo, kg = base, reps, motivo, extraSerie = 0;

  if (dias > SUG_DIAS_PARON) {
    tipo = 'mantener'; reps = x => dentro(x.r);
    motivo = `Hace ${dias} días que no lo haces. Hoy repite lo de la última vez sin forzar; la próxima, vuelves a progresar.`;
  } else if (todasMax || sobradas) {
    const motivoBase = todasMax ? `Hiciste ${R.max} reps o más en ${n > 1 ? 'todas las series' : 'la serie'}${conPeso}, el tope de tu rango (${R.min}–${R.max}).`
      : `Te sobraban 3 reps o más en la recámara${conPeso}: es poco.`;
    if (sinPeso) {
      if (n < 4) { tipo = 'subir'; reps = () => R.min + 2; extraSerie = 1; motivo = `${motivoBase} Añade una serie más y empieza por ${R.min + 2}.`; }
      else { tipo = 'mantener'; reps = x => dentro(x.r); motivo = `${motivoBase} Ya haces ${n} series: hazlo más difícil con algo de peso (mancuerna, mochila) o una variante más dura.`; }
    } else {
      kg = otroPeso(ejId, base, 1);
      if (kg === base) { tipo = 'mantener'; reps = x => dentro(x.r + 1); motivo = `${motivoBase} Ya estás en el peso más alto de la tabla: añade reps o una serie.`; if (n < 4) extraSerie = 1; }
      else { tipo = 'subir'; reps = () => R.min; motivo = `${motivoBase} Sube de peso y empieza de nuevo por ${R.min}.`; }
    }
  } else if (trabajo[0].r < R.min && (trabajo[0].rir ?? 0) === 0 && !sinPeso) {
    kg = otroPeso(ejId, base, -1); reps = () => R.min;
    tipo = kg === base ? 'mantener' : 'bajar';
    motivo = `Con ${kgTxt(base)} no llegaste a ${R.min} reps yendo al fallo (tu rango: ${R.min}–${R.max}). Baja un poco y haz las reps bien.`;
  } else if (trabajo.every(x => x.r < R.min)) {
    tipo = 'mantener'; reps = () => R.min;
    motivo = `Hiciste ${trabajo.map(x => x.r).join(', ')} reps${conPeso}, por debajo de tu rango (${R.min}–${R.max}), pero sin llegar al fallo. Hoy apunta a ${R.min} en cada serie.`;
  } else if (estancado && !sinPeso) {
    kg = otroPeso(ejId, base, -1); reps = () => R.max;
    tipo = kg === base ? 'mantener' : 'bajar';
    motivo = `Llevas 3 sesiones${conPeso} sin sumar reps: estás estancado. Baja un escalón, haz ${R.max} reps limpias y vuelve a subir desde ahí; suele desbloquearlo.`;
  } else {
    tipo = 'mantener';
    reps = x => dentro(x.r + ((x.rir ?? 0) >= 2 ? 2 : 1));
    const masDos = trabajo.some(x => (x.rir ?? 0) >= 2);
    motivo = `Aún no llegas a ${R.max} en todas${conPeso}. Mismo peso y ${masDos ? 'más reps: +2 en las series donde te sobraban 2 o más, +1 en el resto' : 'una rep más por serie'}. Cuando hagas ${R.max} en todas, toca subir.`;
    if (estancado && sinPeso && n < 4) { extraSerie = 1; motivo = `Llevas 3 sesiones sin sumar reps. Prueba con una serie más: el volumen extra suele desbloquearlo.`; }
  }

  kg = Math.round(kg * 100) / 100;
  const tablaEj = !c && pesosDe(ejId);
  const enTabla = k => (tablaEj && k > 0 && !tablaEj.includes(k) ? pesoDeTabla(tablaEj, k) : k);
  kg = enTabla(kg);
  const series = prev.series.map(x => (A.calent(x) ? { r: x.r, kg: x.c ? x.kg : enTabla(x.kg), c: x.c } : { r: reps(x), kg, c }));
  const ultima = series.at(-1);
  for (let i = 0; i < extraSerie; i++) series.push({ r: ultima.r, kg, c });
  const rs = [...trabajo.map(reps), ...Array(extraSerie).fill(ultima.r)];
  const nT = rs.length;
  const repsTxt = rs.every(r => r === rs[0]) ? `${nT} ${nT > 1 ? 'series' : 'serie'} de ${fmtN(rs[0])}` : `series de ${rs.map(fmtN).join(', ')}`;
  const titulo = sinPeso ? `Hoy: ${repsTxt}` : `${{ subir: 'Sube a', bajar: 'Baja a', mantener: 'Hoy:' }[tipo]} ${kgTxt(kg)} · ${repsTxt}`;
  const nCal = prev.series.length - n;
  const notas = [];
  if (nCal) notas.push(`Calentamiento (${nCal} ${nCal > 1 ? 'series' : 'serie'}): igual que la última vez.`);
  if (R.auto) notas.push(`Rango automático ${R.min}–${R.max} reps; puedes cambiarlo con el lápiz.`);

  // Mejoras opcionales, cada una con su botón
  const mejoras = [];
  if (tipo !== 'bajar' && !extraSerie && nT < 3 && dias <= SUG_DIAS_PARON)
    mejoras.push({ id: 'serie', texto: `Solo haces ${nT} ${nT > 1 ? 'series' : 'serie'} de trabajo. Para ganar fuerza rinden más 3.`, boton: 'Añadir serie' });
  const desc = descansoDe(ejId);
  if (!sinPeso && !/gemel|abdom|core/i.test(ejercicio(ejId).nombre + ' ' + categoria(ejercicio(ejId).categoriaId).nombre) && desc < 120 && (tipo === 'subir' || estancado))
    mejoras.push({ id: 'descanso', texto: `Descansas ${fmtSeg(desc)}. Con pesos altos, 2 minutos entre series te dejan sacar más reps.`, boton: 'Poner 2:00' });
  return { tipo, series, motivo, texto: titulo, extra: notas.join(' '), mejoras, objetivo: { r: ultima.r, kg, c } };
}
const htmlSugerencia = (ejId, prev) => {
  const sug = sugerencia(ejId, prev);
  if (!sug) return prev ? '' : `<div class="sugerencia nueva"><div class="sug-txt"><b>${I.progreso} Primera vez</b><small>Elige un peso para hacer 12, 10, 10 y 8 reps, a 2 o menos del fallo. A partir de ahí te diré qué toca.</small></div></div>`;
  return `<div class="sugerencia ${sug.tipo}">
    <div class="sug-txt"><b>${I.progreso} ${esc(sug.texto)}</b><small>${esc(sug.motivo)}${sug.extra ? `<span class="sug-extra">${esc(sug.extra)}</span>` : ''}</small></div>
    <button class="btn peq primario sug-btn" type="button" data-aplicar-sug="${ejId}">Rellenar</button>
    ${sug.mejoras.map(m => `<div class="sug-mejora"><span>${I.mas} ${esc(m.texto)}</span><button class="btn peq" type="button" data-mejora="${m.id}" data-ej="${ejId}">${esc(m.boton)}</button></div>`).join('')}
  </div>`;
};
/** Pone en las series sin hacer el peso y las reps sugeridos */
function aplicarSugerencia(est, ejId, prev) {
  const sug = sugerencia(ejId, prev);
  if (!sug) return false;
  sug.series.forEach((x, i) => {
    const s = est.series[i] || (est.series[i] = { r: '', kg: '', hecha: false });
    if (s.hecha) return;
    s.r = x.r; s.kg = x.kg; s.editada = true; delete s.aMano; if (x.c !== undefined) s.c = x.c;
  });
  return true;
}
/** Aplica una mejora. Devuelve el texto del aviso */
function aplicarMejora(est, ejId, prev, id) {
  const sug = sugerencia(ejId, prev);
  if (id === 'serie') {
    const o = sug?.objetivo || {};
    est.series.push({ r: o.r ?? '', kg: o.kg ?? '', c: o.c, hecha: false, editada: true });
    return 'Serie añadida';
  }
  if (id === 'descanso') {
    marcar('ejercicios', { ...S.ejercicios[ejId], descanso: 120 });
    return 'Descanso de este ejercicio: 2:00';
  }
  return '';
}

/* ---------- Registrar / editar entreno ---------- */
let registroFecha = null, registroCat = '';

function vistaRegistrar(e, fechaFija = null) {
  const cats = categorias();
  const borrador = !e ? leerLocal('borrador', null) : null;
  let ejSel = e?.ejercicioId || borrador?.ejSel || '';
  let catFiltro = ejSel ? ejercicio(ejSel).categoriaId : (borrador?.catFiltro ?? registroCat);
  const est = {
    series: e ? e.series.map(s => ({ r: s.r, kg: s.kg, c: s.c, rir: s.rir, hecha: false })) : borrador?.series || [{ r: '', kg: '', hecha: false }],
    previas: null,
    ejId: () => ejSel,
    sinAvisos: !!e,   // al editar un entreno ya guardado, sus récords ya cuentan
    excluirId: e?.id, // y para las coronas se compara con los demás
    descanso: () => (ejSel ? descansoDe(ejSel) : undefined),
    corporal: () => !!(ejSel && ejercicio(ejSel).corporal),
    fecha: () => $('#f')?.fecha.value || hoyISO(),
  };
  let tocado = !!e || !!borrador;
  const rutinasHtml = !e && rutinas().length ? `<div class="campo"><span>O empieza una rutina</span><div class="chips">${rutinas().map(r => `<a class="chip" href="#/rutina/${r.id}">${I.lista}${esc(r.nombre)}</a>`).join('')}</div></div>` : '';
  const html = `
    ${cabecera(e ? 'Editar entreno' : fechaFija ? 'Añadir al día' : 'Registrar', { atras: e ? `#/dia/${e.fecha}` : fechaFija ? `#/dia/${fechaFija}` : '#/' })}
    <main class="wrap">
      <form id="f" novalidate>
        ${borrador ? `<div class="aviso" style="margin:0">Recuperado lo que estabas apuntando. <a href="#" id="descartar">Empezar de cero</a></div>` : ''}
        ${rutinasHtml}
        <label class="campo"><span>Fecha</span>
          <input type="date" name="fecha" value="${e?.fecha || fechaFija || borrador?.fecha || registroFecha || hoyISO()}" required></label>
        <fieldset><legend>Categoría</legend>
          <div class="chips desliza" id="cats"></div>
          <span class="subtit" id="tit-ejs">Ejercicio</span>
          <div class="chips desliza" id="ejs"></div>
          <div class="fila-btns"><button class="btn peq" type="button" id="nuevo-ej">${I.mas} Nuevo</button>
            <button class="btn peq" type="button" id="editar-ej" hidden>${I.lapiz} Editar ejercicio</button></div>
          <div class="card pad" id="form-ej" hidden style="display:grid;gap:10px">
            <input id="ne-nombre" maxlength="60" placeholder="Nombre del ejercicio (p. ej. Press de pecho)">
            <select id="ne-cat">${cats.map(c => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('')}</select>
            <button class="btn primario peq" type="button" id="ne-crear">Crear y elegir</button>
          </div>
          <div class="ultima" id="ultima" hidden></div>
          <div id="sug"></div>
        </fieldset>
        <fieldset><legend>Series <span id="desc-info" style="font-weight:500;color:var(--muted)"></span></legend>
          <div id="editor"></div>
          <p class="nota">Toca ✓ al acabar cada serie para empezar el descanso. Desliza una serie a la izquierda (o toca su número) para marcar fallo o recámara, o borrarla. «<b>2 rec.</b>» bajo el número = paraste con 2 repeticiones en la recámara, es decir, podías haber hecho 2 más (sin nada = llegaste al fallo). La corona avisa de que esa serie sería récord.</p>
        </fieldset>
        <label class="campo"><span>Nota (opcional)</span><input name="nota" maxlength="200" value="${esc(e?.nota || borrador?.nota || '')}" placeholder="Sensaciones, técnica…"></label>
        <p class="err" id="err" hidden></p>
        <button class="btn primario grande ancho" type="submit" value="guardar">Guardar</button>
        ${e ? '<button class="btn peligro ancho" type="button" id="borrar">Borrar entreno</button>'
          : '<button class="btn ancho" type="submit" value="otro">Guardar y registrar otro ejercicio</button>'}
      </form>
    </main>`;

  return {
    html,
    formulario: true,
    bind() {
      const f = $('#f');
      const guardarBorrador = () => {
        if (e) return;
        tocado = true;
        guardarLocal('borrador', { fecha: f.fecha.value, ejSel, catFiltro, series: est.series, nota: f.nota.value });
      };
      function pintarCats() {
        $('#cats').innerHTML = [`<button type="button" class="chip ${!catFiltro ? 'on' : ''}" data-cat="">Todas</button>`,
          ...categorias().map(c => `<button type="button" class="chip ${catFiltro === c.id ? 'on' : ''}" data-cat="${c.id}" style="--cat:${colorCat(c)}"><i class="punto"></i>${esc(c.nombre)}</button>`)].join('');
        const lista = ejercicios(catFiltro || undefined);
        $('#ejs').innerHTML = lista.length ? lista.map(x => `<button type="button" class="chip ${ejSel === x.id ? 'on' : ''}" data-ej="${x.id}" style="--cat:${colorEj(x.id)}">${catFiltro ? '' : '<i class="punto"></i>'}${esc(catFiltro ? nomCorto(x) : nomEj(x))}</button>`).join('')
          : '<p class="nota">No hay ejercicios en esta categoría todavía.</p>';
        if (catFiltro) $('#ne-cat').value = catFiltro;
        $('#tit-ejs').textContent = catFiltro ? `Ejercicio · ${categoria(catFiltro).nombre}` : 'Ejercicio · todos';
        for (const fila of [$('#cats'), $('#ejs')]) {
          const on = $('.chip.on', fila);   // que el elegido quede a la vista sin mover la página
          if (on && (on.offsetLeft + on.offsetWidth > fila.scrollLeft + fila.clientWidth || on.offsetLeft < fila.scrollLeft)) fila.scrollLeft = on.offsetLeft - 16;
          difuminado(fila);
        }
      }
      // Filas deslizables: el difuminado de la derecha solo sale si queda algo por ver
      const difuminado = fila => fila.classList.toggle('al-final', fila.scrollLeft + fila.clientWidth >= fila.scrollWidth - 4);
      $('#cats').onscroll = ev => difuminado(ev.target);
      $('#ejs').onscroll = ev => difuminado(ev.target);
      function pintarUltima() {
        const prev = ejSel ? ultimoDe(ejSel, e?.id) : null;
        $('#editar-ej').hidden = !ejSel;
        $('#desc-info').textContent = ejSel ? `· descanso ${fmtSeg(descansoDe(ejSel))}` : '';
        $('#ultima').hidden = !prev;
        if (prev) $('#ultima').innerHTML = `Última vez (${haceDias(prev.fecha)}): <b>${esc(resumenSeries(prev))}</b>`;
        $('#sug').innerHTML = ejSel && !e ? htmlSugerencia(ejSel, prev) : '';
        est.previas = prev ? prev.series : null;
        return prev;
      }
      const pintarEditor = () => editorSeries($('#editor'), est, guardarBorrador);
      $('#cats').onclick = ev => { const b = ev.target.closest('[data-cat]'); if (!b) return; catFiltro = b.dataset.cat; pintarCats(); };
      $('#ejs').onclick = ev => {
        const b = ev.target.closest('[data-ej]');
        if (!b) return;
        ejSel = b.dataset.ej;
        pintarCats();
        const prev = pintarUltima();
        const sinTocar = est.series.every(s => !s.hecha && !s.editada && (s.pre || !String(s.r ?? '').trim() && !String(s.kg ?? '').trim()));
        if (prev && !e && sinTocar) est.series = prev.series.map(s => ({ r: s.r, kg: s.kg, c: s.c, hecha: false, pre: true }));
        pintarEditor();
        if (!e) guardarLocal('borrador', { fecha: f.fecha.value, ejSel, catFiltro, series: est.series, nota: f.nota.value });
      };
      $('#sug').onclick = ev => {
        const m = ev.target.closest('[data-mejora]');
        if (m) { const t = aplicarMejora(est, ejSel, ultimoDe(ejSel), m.dataset.mejora); pintarUltima(); pintarEditor(); guardarBorrador(); toast(t); return; }
        if (!ev.target.closest('[data-aplicar-sug]')) return;
        aplicarSugerencia(est, ejSel, ultimoDe(ejSel));
        pintarEditor(); guardarBorrador(); toast('Sugerencia aplicada');
      };
      f.fecha.onchange = () => { guardarBorrador(); pintarEditor(); };
      f.nota.oninput = guardarBorrador;
      $('#editar-ej').onclick = () => editarEjercicioEnHoja(ejSel, () => {
        catFiltro = catFiltro && ejercicio(ejSel).categoriaId;   // si cambió de categoría, que siga visible
        pintarCats(); pintarUltima(); pintarEditor();
      });
      $('#nuevo-ej').onclick = () => { $('#form-ej').hidden = !$('#form-ej').hidden; $('#ne-nombre').focus(); };
      $('#ne-crear').onclick = () => {
        const nombre = $('#ne-nombre').value.trim();
        if (!nombre) return $('#ne-nombre').focus();
        const nuevo = { id: uid(), nombre, categoriaId: $('#ne-cat').value, creado: ahora(), borrado: false };
        marcar('ejercicios', nuevo);
        ejSel = nuevo.id; catFiltro = nuevo.categoriaId;
        $('#form-ej').hidden = true; $('#ne-nombre').value = '';
        pintarCats(); pintarUltima(); pintarEditor();
        toast('Ejercicio creado');
      };
      if ($('#descartar')) $('#descartar').onclick = ev => { ev.preventDefault(); guardarLocal('borrador', null); render(); };
      if (e) $('#borrar').onclick = () => {
        if (!confirm(`¿Borrar este entreno de ${nomEj(ejercicio(e.ejercicioId))}?`)) return;
        marcar('entrenos', { ...e, borrado: true });
        toast('Entreno borrado');
        location.replace(`#/dia/${e.fecha}`);
      };
      f.onsubmit = ev => {
        ev.preventDefault();
        const accion = ev.submitter?.value || 'guardar';
        const err = $('#err');
        const fallo = m => { err.textContent = m; err.hidden = false; };
        const fecha = f.fecha.value;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return fallo('Elige una fecha.');
        if (!ejSel) return fallo('Elige un ejercicio.');
        // Si hay series rellenadas sin tocar y otras hechas o tocadas, solo se guardan estas; si no tocaste nada, se guarda todo
        const soloUsadas = est.series.some(s => s.pre) && est.series.some(usada);
        const res = limpiarSeries(est.series, soloUsadas, est.corporal(), (s, i) => s.rir ?? rirInicial(ejSel, est.previas, i));
        if (res.error) return fallo(res.error);
        if (!res.series.length) return fallo('Añade al menos una serie con repeticiones.');
        const reg = { id: e?.id || uid(), ejercicioId: ejSel, fecha, series: res.series, nota: f.nota.value.trim(), creado: e?.creado || ahora(), borrado: false };
        marcar('entrenos', reg);
        if (!e) guardarLocal('borrador', null);
        const prs = records().prs[reg.id];
        registroFecha = fecha; registroCat = catFiltro;
        if (accion === 'otro') { toast('Guardado'); render(); if (prs) celebrar([{ nombre: nomEj(ejercicio(ejSel)), prs }]); return; }
        toast(e ? 'Entreno actualizado' : 'Entreno guardado');
        location.replace(e || fechaFija ? `#/dia/${fecha}` : '#/');
        // Al terminar: si ese día hay varios ejercicios, resumen del día; si no, solo los récords
        const delDia = entrenos().filter(x => x.fecha === fecha);
        if (!e && !fechaFija && delDia.length > 1) mostrarResumen({ titulo: 'Entreno terminado', sub: etiquetaDia(fecha), regs: delDia });
        else if (prs) celebrar([{ nombre: nomEj(ejercicio(ejSel)), prs }]);
      };
      pintarCats(); pintarUltima(); pintarEditor();
    },
  };
}

/* ---------- Rutinas: sesión guiada ---------- */
/** Una sesión cuenta como empezada (y sale «a medias» en Inicio) solo si ya marcaste alguna serie como hecha */
// (las que ya estaban guardadas de antes no cuentan: abrir una rutina ya hecha no la deja «a medias»)
const sesionEmpezada = ses => !!ses?.items?.some(it => it.series?.some(s => s.hecha && !s.guardada));
/** Lo que ya guardaste hoy de este ejercicio (el último registro del día), o null */
const hechoHoy = id => entrenosDe(id).filter(e => e.fecha === hoyISO()).at(-1) || null;
/** La «última vez» de un ejercicio de la sesión: si ya está guardado hoy, la de antes de ese registro */
const previoDe = it => ultimoDe(it.ejercicioId, it.guardadoId);
function nuevaSesion(rut) {
  return {
    rutinaId: rut.id, fecha: hoyISO(), inicio: ahora(),
    items: rut.ejercicios.filter(id => S.ejercicios[id] && !S.ejercicios[id].borrado).map(id => {
      // Si hoy ya lo hiciste, sale tal cual lo guardaste, con las series marcadas como hechas
      const ya = hechoHoy(id);
      if (ya) return { ejercicioId: id, guardadoId: ya.id, series: ya.series.map(x => ({ r: x.r, kg: x.kg, c: x.c, rir: x.rir, hecha: true, guardada: true })) };
      const prev = ultimoDe(id);
      const n = prev ? prev.series.length : 3;
      return { ejercicioId: id, series: Array.from({ length: n }, (_, i) => { const x = prev?.series[i]; return x ? { r: x.r, kg: x.kg, c: x.c, hecha: false, pre: true } : { r: '', kg: '', hecha: false }; }) };
    }),
  };
}

function vistaSesion(rut) {
  let ses = leerLocal('sesion', null);
  // Nueva si es otra rutina, o si la guardada es de otro día y no llegaste a empezarla
  if (!ses || ses.rutinaId !== rut.id || (!sesionEmpezada(ses) && ses.fecha !== hoyISO())) { ses = nuevaSesion(rut); guardarLocal('sesion', ses); }
  const guardar = () => guardarLocal('sesion', ses);
  const html = `
    ${cabecera(rut.nombre, { atras: '#/' })}
    <main class="wrap">
      <form id="f" novalidate>
        <label class="campo"><span>Fecha</span><input type="date" name="fecha" value="${ses.fecha}"></label>
        ${ses.items.some(it => !it.guardadoId && sugerencia(it.ejercicioId, previoDe(it))) ? `<button class="btn primario ancho" type="button" id="rellenar-todo">${I.progreso} Rellenar todo con lo que toca hoy</button>` : ''}
        <p class="nota">Cada ejercicio empieza con lo de la última vez. Toca ✓ al terminar cada serie (se guardan las marcadas o las que cambies) y empieza el descanso. Desliza una serie a la izquierda para fallo/recámara o borrarla. «<b>2 rec.</b>» bajo el número = paraste pudiendo hacer 2 más (sin nada = al fallo); la corona, que sería récord.</p>
        ${ses.items.map((it, i) => {
          const prev = previoDe(it);
          return `<section class="card pad ejer ${it.guardadoId ? 'ya-hecho' : ''}" style="--cat:${colorEj(it.ejercicioId)}">
            <h3><i class="punto"></i>${esc(nomEj(ejercicio(it.ejercicioId)))}<span style="margin-left:auto;font-size:13px;font-weight:500;color:var(--muted)">${I.reloj.replace('class="ico"', 'width="14" height="14" style="vertical-align:-2px"')} ${fmtSeg(descansoDe(it.ejercicioId))}</span>
              <button class="icon-btn editar-ej" type="button" data-editar-ej="${it.ejercicioId}" aria-label="Editar ${esc(nomEj(ejercicio(it.ejercicioId)))}">${I.lapiz}</button></h3>
            ${prev ? `<p class="nota" style="padding:0">Última vez (${haceDias(prev.fecha)}): <b>${esc(resumenSeries(prev))}</b></p>` : '<p class="nota" style="padding:0">Primera vez con este ejercicio</p>'}
            ${it.guardadoId ? `<p class="hecho-hoy">${I.check} Hecho hoy y guardado. Si cambias algo, se actualiza al guardar.</p>` : htmlSugerencia(it.ejercicioId, prev)}
            <div data-editor="${i}"></div></section>`;
        }).join('') || '<div class="vacio">Esta rutina no tiene ejercicios. Edítala desde «Ejercicios».</div>'}
        <p class="err" id="err" hidden></p>
        <button class="btn primario grande ancho" type="submit">Terminar y guardar</button>
        <button class="btn peligro ancho" type="button" id="descartar">Descartar este entreno</button>
      </form>
    </main>`;
  return {
    html,
    formulario: true,
    bind() {
      const f = $('#f');
      ses.items.forEach((it, i) => {
        const prev = previoDe(it);
        const caja = $(`[data-editor="${i}"]`);
        editorSeries(caja, Object.assign(it, {
          previas: prev ? prev.series : null, descanso: () => descansoDe(it.ejercicioId),
          corporal: () => !!ejercicio(it.ejercicioId).corporal, fecha: () => ses.fecha, ejId: () => it.ejercicioId,
        }), guardar);
        const btn = caja.parentElement.querySelector('[data-aplicar-sug]');
        if (btn) btn.onclick = () => { aplicarSugerencia(it, it.ejercicioId, prev); editorSeries(caja, it, guardar); guardar(); toast('Sugerencia aplicada'); };
        caja.parentElement.querySelectorAll('[data-mejora]').forEach(m => m.onclick = () => {
          const t = aplicarMejora(it, it.ejercicioId, prev, m.dataset.mejora);
          guardar(); toast(t);
          if (m.dataset.mejora === 'descanso') render(); else { editorSeries(caja, it, guardar); m.closest('.sug-mejora').remove(); }
        });
      });
      const todo = $('#rellenar-todo');
      if (todo) todo.onclick = () => {
        let n = 0;
        ses.items.forEach((it, i) => { if (!it.guardadoId && aplicarSugerencia(it, it.ejercicioId, previoDe(it))) { n++; editorSeries($(`[data-editor="${i}"]`), it, guardar); } });
        guardar(); toast(`Rellenados ${n} ejercicio${n === 1 ? '' : 's'}`);
      };
      $$('[data-editar-ej]').forEach(b => { b.onclick = () => editarEjercicioEnHoja(b.dataset.editarEj, () => render()); });
      f.fecha.onchange = () => { ses.fecha = f.fecha.value; guardar(); render(); };
      $('#descartar').onclick = () => {
        if (!confirm('¿Descartar lo apuntado en esta sesión?')) return;
        guardarLocal('sesion', null); Descanso.parar(); location.replace('#/');
      };
      f.onsubmit = ev => {
        ev.preventDefault();
        const err = $('#err');
        const fallo = m => { err.textContent = m; err.hidden = false; };
        if (!/^\d{4}-\d{2}-\d{2}$/.test(ses.fecha)) return fallo('Elige una fecha.');
        const regs = [];
        for (const it of ses.items) {
          const res = limpiarSeries(it.series, true, !!ejercicio(it.ejercicioId).corporal, (s, i) => s.rir ?? rirInicial(it.ejercicioId, it.previas, i));
          if (res.error) return fallo(`${nomEj(ejercicio(it.ejercicioId))}: ${res.error}`);
          const viejo = it.guardadoId && S.entrenos[it.guardadoId] && !S.entrenos[it.guardadoId].borrado ? S.entrenos[it.guardadoId] : null;
          if (res.series.length || viejo) regs.push({ ejercicioId: it.ejercicioId, series: res.series, viejo });
        }
        if (!regs.some(r => r.series.length)) return fallo('Marca con ✓ al menos una serie.');
        const base = Date.now();
        let nuevos = 0, cambiados = 0, quitados = 0;
        const ids = [];
        regs.forEach((r, k) => {
          if (r.viejo) {
            // Ya estaba guardado: se actualiza solo si cambió (sin series = lo quitaste)
            if (!r.series.length) { marcar('entrenos', { ...r.viejo, borrado: true }); quitados++; return; }
            if (JSON.stringify(r.series) !== JSON.stringify(r.viejo.series) || r.viejo.fecha !== ses.fecha) { marcar('entrenos', { ...r.viejo, series: r.series, fecha: ses.fecha }); cambiados++; }
            ids.push(S.entrenos[r.viejo.id]);
            return;
          }
          const reg = { id: uid(), ejercicioId: r.ejercicioId, fecha: ses.fecha, series: r.series, nota: '', creado: new Date(base + k).toISOString(), borrado: false };
          marcar('entrenos', reg);
          ids.push(reg); nuevos++;
        });
        guardarLocal('sesion', null);
        Descanso.parar();
        location.replace('#/');
        if (!nuevos && !cambiados && !quitados) { toast('Sin cambios: ya estaba guardado'); return; }
        toast(nuevos && !cambiados && !quitados ? `Entreno guardado: ${nuevos} ejercicio${nuevos > 1 ? 's' : ''}` : 'Entreno actualizado');
        mostrarResumen({ titulo: 'Entreno terminado', sub: `${rut.nombre} · ${etiquetaDia(ses.fecha)}`, regs: ids, inicio: ses.inicio });
      };
    },
  };
}

/* ---------- Rutinas: crear y editar ---------- */
function vistaFormRutina(rut) {
  let sel = rut ? rut.ejercicios.filter(id => S.ejercicios[id] && !S.ejercicios[id].borrado) : [];
  const html = `
    ${cabecera(rut ? 'Editar rutina' : 'Nueva rutina', { atras: '#/ejercicios' })}
    <main class="wrap"><form id="f" novalidate>
      <label class="campo"><span>Nombre</span><input name="nombre" maxlength="40" value="${esc(rut?.nombre || '')}" placeholder="Día de pecho, Pierna, Torso…"></label>
      <fieldset><legend>Ejercicios de la rutina, en orden</legend><p class="nota" style="margin:0 0 6px">Mantén pulsado uno y arrástralo para cambiar el orden.</p><div class="card" id="sel"></div></fieldset>
      <fieldset><legend>Toca para añadir</legend><div id="disp"></div></fieldset>
      <p class="err" id="err" hidden></p>
      <button class="btn primario ancho" type="submit">${rut ? 'Guardar' : 'Crear rutina'}</button>
      ${rut ? '<button class="btn peligro ancho" type="button" id="borrar">Borrar rutina</button>' : ''}
    </form></main>`;
  return {
    html,
    formulario: true,
    bind() {
      const f = $('#f');
      function pintar() {
        $('#sel').innerHTML = sel.length ? sel.map((id, i) => `<div class="fila" data-id="${id}" style="--cat:${colorEj(id)}">
          <button class="asa" type="button" data-asa aria-label="Mover ${esc(nomEj(ejercicio(id)))}: mantén pulsado y arrastra, o usa las flechas arriba y abajo">${I.asa}</button>
          <span class="num" style="color:var(--muted);font-weight:700;width:18px">${i + 1}</span><i class="punto"></i>
          <div class="cuerpo"><div class="tit">${esc(nomEj(ejercicio(id)))}</div></div>
          <button class="icon-btn" type="button" data-quita="${i}" aria-label="Quitar">${I.x}</button></div>`).join('')
          : '<div class="vacio" style="padding:16px">Añade ejercicios desde abajo.</div>';
        $('#disp').innerHTML = categorias().map(c => {
          const libres = ejercicios(c.id).filter(x => !sel.includes(x.id));
          return libres.length ? `<p class="nota" style="margin:6px 0 6px">${esc(c.nombre)}</p><div class="chips">${libres.map(x => `<button type="button" class="chip" data-anade="${x.id}" style="--cat:${colorCat(c)}"><i class="punto"></i>${esc(nomCorto(x))}</button>`).join('')}</div>` : '';
        }).join('');
      }
      f.onclick = ev => {
        const b = ev.target.closest('button');
        if (!b) return;
        if (b.dataset.anade) sel.push(b.dataset.anade);
        else if (b.dataset.quita) sel.splice(+b.dataset.quita, 1);
        else return;
        pintar();
      };

      // Mantener pulsado y arrastrar para reordenar (como en todas las listas)
      const lista = $('#sel');
      reordenarPulsando(lista, { item: '.fila', asa: '.fila', alSoltar: els => { sel = els.map(r => r.dataset.id); pintar(); } });
      // Teclado: flechas sobre el asa
      lista.addEventListener('keydown', ev => {
        const asa = ev.target.closest('[data-asa]');
        if (!asa || !['ArrowUp', 'ArrowDown'].includes(ev.key)) return;
        ev.preventDefault();
        const i = sel.indexOf(asa.closest('.fila').dataset.id), j = i + (ev.key === 'ArrowUp' ? -1 : 1);
        if (j < 0 || j >= sel.length) return;
        [sel[i], sel[j]] = [sel[j], sel[i]];
        pintar();
        $$('[data-asa]', lista)[j].focus();
      });
      f.onsubmit = ev => {
        ev.preventDefault();
        const nombre = f.nombre.value.trim();
        const err = $('#err');
        if (!nombre) { err.textContent = 'Ponle un nombre.'; err.hidden = false; return; }
        if (!sel.length) { err.textContent = 'Añade al menos un ejercicio.'; err.hidden = false; return; }
        marcar('rutinas', { id: rut?.id || uid(), nombre, ejercicios: sel, creado: rut?.creado || ahora(), borrado: false });
        toast(rut ? 'Rutina guardada' : 'Rutina creada');
        location.replace('#/ejercicios');
      };
      if (rut) $('#borrar').onclick = () => {
        if (!confirm(`¿Borrar la rutina «${rut.nombre}»? (Los entrenos ya guardados no se borran.)`)) return;
        marcar('rutinas', { ...rut, borrado: true });
        location.replace('#/ejercicios');
      };
      pintar();
    },
  };
}

/* ---------- Historial ---------- */
const H = { tipo: 'semana', ref: null, cat: '' };
function periodo(tipo, ref) {
  if (tipo === 'semana') {
    const d = lunesDe(ref), h = masDias(d, 6);
    const a = deISO(d), b = deISO(h);
    const titulo = a.getMonth() === b.getMonth() ? `${a.getDate()} – ${b.getDate()} ${MES_C[b.getMonth()]} ${b.getFullYear()}`
      : a.getFullYear() === b.getFullYear() ? `${a.getDate()} ${MES_C[a.getMonth()]} – ${b.getDate()} ${MES_C[b.getMonth()]} ${b.getFullYear()}`
      : `${a.getDate()} ${MES_C[a.getMonth()]} ${a.getFullYear()} – ${b.getDate()} ${MES_C[b.getMonth()]} ${b.getFullYear()}`;
    return { desde: d, hasta: h, titulo, mover: n => masDias(ref, 7 * n) };
  }
  if (tipo === 'mes') {
    const [y, m] = ref.split('-').map(Number);
    return { desde: `${y}-${pad(m)}-01`, hasta: aISO(new Date(y, m, 0, 12)), titulo: `${mayus(MESES[m - 1])} ${y}`, mover: n => aISO(new Date(y, m - 1 + n, 1, 12)) };
  }
  if (tipo === 'anio') {
    const y = +ref.slice(0, 4);
    return { desde: `${y}-01-01`, hasta: `${y}-12-31`, titulo: String(y), mover: n => `${y + n}-01-01` };
  }
  return { desde: '0000-01-01', hasta: '9999-12-31', titulo: 'Todo el historial', mover: null };
}

function vistaHistorial() {
  const cal = bloqueCal(H, { todo: true, cat: H.cat }), p = cal.p;
  let lista = enRango(entrenos(), p.desde, p.hasta);
  if (H.cat) lista = lista.filter(e => ejercicio(e.ejercicioId).categoriaId === H.cat);
  const met = lista.map(metricas);
  const porCat = categorias().map(c => ({
    nombre: c.nombre, color: colorCat(c),
    v: lista.filter(e => ejercicio(e.ejercicioId).categoriaId === c.id).reduce((a, e) => a + e.series.length, 0),
  })).filter(x => x.v);
  const totalSeries = met.reduce((a, m) => a + m.series, 0);
  const nPR = lista.filter(e => records().prs[e.id]).length;
  const html = `
    ${cabecera('Historial')}
    <main class="wrap">
      <div class="chips" style="margin-bottom:12px">${[`<button type="button" class="chip ${!H.cat ? 'on' : ''}" data-cat="">Todo</button>`,
        ...categorias().map(c => `<button type="button" class="chip ${H.cat === c.id ? 'on' : ''}" data-cat="${c.id}" style="--cat:${colorCat(c)}"><i class="punto"></i>${esc(c.nombre)}</button>`)].join('')}</div>
      ${cal.html}
      <div class="tiles">
        ${tile('Días', new Set(lista.map(e => e.fecha)).size)}
        ${tile('Series', totalSeries)}
        ${tile('Volumen', fmtVol(met.reduce((a, m) => a + m.vol, 0)))}
        ${nPR ? tile('Récords', nPR) : ''}
      </div>
      ${porCat.length > 1 ? `<div class="card pad" style="margin-top:10px">
        <div class="lab" style="font-size:12px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.03em">Series por grupo muscular</div>
        <div class="mezcla">${porCat.map(c => `<i style="--cat:${c.color};flex:${c.v}" title="${esc(c.nombre)}: ${c.v}"></i>`).join('')}</div>
        <div class="leyenda">${porCat.map(c => `<span><i class="punto" style="--cat:${c.color}"></i>${esc(c.nombre)} ${c.v}</span>`).join('')}</div></div>` : ''}
      ${lista.length ? listaPorDia(lista) : `<div class="vacio">No hay entrenos en este periodo.</div>`}
    </main>
    ${fab()}${nav('historial')}`;
  return {
    html,
    bind() {
      bindCal(H, p);
      $$('[data-cat]').forEach(b => b.onclick = () => { H.cat = b.dataset.cat; render(); });
    },
  };
}

/* ---------- El día: una sola vista para ver, apuntar y planear ----------
 * Todo lo de un día en un sitio: lo que hiciste (series marcadas ✓), lo que toca según el plan y lo que añadas.
 * Se guarda al momento: marcar ✓ guarda la serie; desmarcarla la quita, como si no la hubieras hecho.
 * Lo que aún no está marcado (lo planeado, los días futuros) se guarda solo en este móvil (entreno.dias). */
const diasLocal = () => leerLocal('dias', {}) || {};
const CAMPOS_SERIE = ['r', 'kg', 'c', 'rir', 'hecha', 'pre', 'editada', 'aMano'];
const limpiaSerie = x => Object.fromEntries(CAMPOS_SERIE.filter(k => x[k] !== undefined).map(k => [k, x[k]]));
/** La última vez antes de ese día (para un día futuro: lo último que has hecho) */
function previoAntes(id, f, excluir) {
  const hoy = hoyISO();
  return entrenosDe(id).filter(e => e.id !== excluir && (e.fecha < f || (f > hoy && e.fecha <= hoy))).at(-1) || null;
}
function itemNuevo(id, f) {
  const prev = previoAntes(id, f);
  return { ejercicioId: id, guardadoId: null, nota: '', series: prev ? prev.series.map(x => ({ r: x.r, kg: x.kg, c: x.c, hecha: false, pre: true })) : [{ r: '', kg: '', hecha: false }] };
}
const itemDeGuardado = e => ({ ejercicioId: e.ejercicioId, guardadoId: e.id, nota: e.nota || '', firma: JSON.stringify(e.series),
  series: e.series.map(x => ({ r: x.r, kg: x.kg, c: x.c, rir: x.rir, hecha: true })) });
/** Pone a cada ejercicio del día una clave distinta (para plegarlo, ordenarlo…), aunque el ejercicio se repita */
function clavesDia(D) {
  const usadas = new Set();
  for (const it of D.items) {
    if (!it.k || usadas.has(it.k)) it.k = usadas.has(it.ejercicioId) ? `${it.ejercicioId}#${it.guardadoId || uid()}` : it.ejercicioId;
    usadas.add(it.k);
  }
}
/** Un ejercicio planeado que no has tocado: no hace falta guardarlo (se vuelve a sacar del plan) */
const sinTocar = it => !it.guardadoId && !(it.nota || '').trim() && it.series.every(x => !x.hecha && !x.editada && (x.pre || !String(x.r ?? '').trim()));

/** Lo de un día: lo guardado + lo apuntado en este móvil + lo que toca según el plan */
function modeloDia(f) {
  const hoy = hoyISO(), D0 = diasLocal()[f] || {};
  const D = { items: [], quitados: D0.quitados || [] };
  const guardados = entrenos().filter(e => e.fecha === f).sort((a, b) => a.creado.localeCompare(b.creado));
  const usados = new Set();
  for (const it of D0.items || []) {
    if (!S.ejercicios[it.ejercicioId] || S.ejercicios[it.ejercicioId].borrado) continue;
    const e = it.guardadoId ? S.entrenos[it.guardadoId] : null;
    if (it.guardadoId && (!e || e.borrado || e.fecha !== f)) {
      // Lo guardado ya no está (borrado en otro sitio): quedan las series sin marcar
      const pend = it.series.filter(x => !x.hecha);
      if (pend.length) D.items.push({ ...it, guardadoId: null, firma: null, series: pend });
      continue;
    }
    if (e) {
      usados.add(e.id);
      // Si cambió en otro sitio (otro móvil, la hoja), manda lo guardado
      if (it.firma !== JSON.stringify(e.series)) { const b = itemDeGuardado(e); b.k = it.k; b.series.push(...it.series.filter(x => !x.hecha)); D.items.push(b); }
      else D.items.push({ ...it, nota: e.nota || '' });
      continue;
    }
    D.items.push(it);
  }
  for (const e of guardados) if (!usados.has(e.id)) D.items.push(itemDeGuardado(e));
  const r = rutinaDelDia(f);
  if (r && (f >= hoy || !guardados.length)) for (const id of r.ejercicios) {
    if (!S.ejercicios[id] || S.ejercicios[id].borrado || D.quitados.includes(id) || D.items.some(it => it.ejercicioId === id)) continue;
    D.items.push(itemNuevo(id, f));
  }
  clavesDia(D);
  if (D0.orden?.length) {
    // El orden que elegiste arrastrando; lo nuevo (no estaba al ordenar) va al final
    const pos = it => { const k = D0.orden.indexOf(it.k); return k < 0 ? 1e9 : k; };
    D.items.sort((a, b) => pos(a) - pos(b));
    D.orden = D0.orden;
  }
  return D;
}
/** Guarda lo marcado (crea, actualiza o borra registros) y lo demás en este móvil. Devuelve cuántos tienen errores. */
function persistirDia(f, D) {
  let errores = 0;
  if (f <= hoyISO()) for (const it of D.items) {
    const corp = !!ejercicio(it.ejercicioId).corporal;
    const res = limpiarSeries(it.series.filter(x => x.hecha), false, corp, x => x.rir ?? 0);
    if (res.error) { errores++; continue; }
    const e = it.guardadoId && S.entrenos[it.guardadoId] && !S.entrenos[it.guardadoId].borrado ? S.entrenos[it.guardadoId] : null;
    if (!res.series.length) { if (e) marcar('entrenos', { ...e, borrado: true }); it.guardadoId = null; it.firma = null; continue; }
    if (e) {
      if (JSON.stringify(res.series) !== JSON.stringify(e.series) || (it.nota || '') !== (e.nota || '')) marcar('entrenos', { ...e, series: res.series, nota: it.nota || '' });
    } else {
      const reg = { id: uid(), ejercicioId: it.ejercicioId, fecha: f, series: res.series, nota: it.nota || '', creado: ahora(), borrado: false };
      marcar('entrenos', reg);
      it.guardadoId = reg.id;
    }
    it.firma = JSON.stringify(S.entrenos[it.guardadoId].series);
  }
  const m = diasLocal(), items = D.items.filter(it => !sinTocar(it));
  if (items.length || D.quitados.length || D.orden?.length) {
    m[f] = { quitados: D.quitados, ...(D.orden?.length ? { orden: D.orden } : {}), items: items.map(it => ({ ejercicioId: it.ejercicioId, k: it.k, guardadoId: it.guardadoId || null, nota: it.nota || '', firma: it.firma || null, series: it.series.map(limpiaSerie) })) };
  } else delete m[f];
  const lim = masDias(hoyISO(), -60);
  for (const k of Object.keys(m)) if (k < lim) delete m[k];
  guardarLocal('dias', m);
  return errores;
}
/** «Hoy», «Ayer», «Mañana», «Hace 3 días», «Dentro de 3 días» */
function relativoDia(f) {
  const n = diasEntre(hoyISO(), f);
  return n === 0 ? 'Hoy' : n === -1 ? 'Ayer' : n === 1 ? 'Mañana' : n < 0 ? `Hace ${-n} días` : `Dentro de ${n} días`;
}
/** Ejercicios plegados (en este móvil), por día: «fecha/ejercicioId» */
const plegados = () => new Set(leerLocal('plegados', []) || []);
function plegar(clave, si) {
  const p = plegados();
  si ? p.add(clave) : p.delete(clave);
  const lim = masDias(hoyISO(), -60);
  guardarLocal('plegados', [...p].filter(k => k.slice(0, 10) >= lim));
}
/** La vista compacta de un ejercicio plegado: sus series en una línea (las hechas en verde) */
function compactoEj(it) {
  const hechas = it.series.filter(x => x.hecha).length;
  const txt = x => `${valorInput(x.r) || '—'}×${valorInput(x.kg) || '0'}`;
  return `<span class="cmp-n">${hechas}/${it.series.length}</span>${it.series.map(x => `<span class="cmp-s ${x.hecha ? 'si' : ''}">${x.hecha ? '✓ ' : ''}${esc(txt(x))}</span>`).join('')}`;
}
/** La sugerencia dentro de un desplegable, plegado de entrada (en el resumen, qué toca) */
function sugPlegable(ejId, prev) {
  const html = htmlSugerencia(ejId, prev);
  if (!html) return '';
  const sug = sugerencia(ejId, prev);
  return `<details class="sug-plegable"><summary>${I.progreso}<span>Sugerencia: <b>${esc(sug ? sug.texto : 'primera vez')}</b></span></summary>${html}</details>`;
}
/** «14 de diciembre» (con el año si no es este) */
function tituloDia(f) {
  const d = deISO(f);
  return `${d.getDate()} de ${MESES[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ` de ${d.getFullYear()}` : ''}`;
}
/** Añade los ejercicios de una rutina al día (los que no estén ya) */
function anadirRutinaAlDia(f, D, rut) {
  for (const id of rut.ejercicios) {
    if (!S.ejercicios[id] || S.ejercicios[id].borrado || D.items.some(it => it.ejercicioId === id)) continue;
    D.items.push(itemNuevo(id, f));
    D.quitados = D.quitados.filter(x => x !== id);
  }
}

/** Copia al día f lo que hiciste el día «desde»: cada ejercicio con sus series, sin marcar.
 * Si ese ejercicio ya está en el día y aún no has hecho ninguna serie, le cambia las series en vez de repetirlo. */
function copiarDiaEn(f, D, desde) {
  const lista = entrenos().filter(e => e.fecha === desde).sort((a, b) => a.creado.localeCompare(b.creado));
  const usados = new Set();
  let n = 0;
  for (const e of lista) {
    const series = e.series.map(x => ({ r: x.r, kg: x.kg, c: x.c, hecha: false, pre: true, editada: true }));
    const it = D.items.find(x => x.ejercicioId === e.ejercicioId && !usados.has(x) && !x.guardadoId && !x.series.some(y => y.hecha));
    if (it) { it.series = series; usados.add(it); }
    else { const nuevo = { ejercicioId: e.ejercicioId, guardadoId: null, nota: '', series }; D.items.push(nuevo); usados.add(nuevo); }
    D.quitados = D.quitados.filter(x => x !== e.ejercicioId);
    n++;
  }
  return n;
}
/** Elegir qué día copiar: los últimos días con algo guardado (sin contar este) */
function elegirDiaACopiar(f, alElegir) {
  const porDia = {};
  for (const e of entrenos()) if (e.fecha !== f) (porDia[e.fecha] ||= []).push(e);
  const dias = Object.keys(porDia).sort().reverse().slice(0, 40);
  const c = document.createElement('div');
  c.className = 'celebra';
  c.innerHTML = `<div class="caja hoja copiar-hoja" role="dialog" aria-label="Copiar otro día">
    <h2>Copiar otro día</h2>
    <p class="nota">Se añaden aquí sus ejercicios con las mismas series, sin marcar. Luego cambia lo que quieras.</p>
    ${dias.length ? `<div class="copiar-dias">${dias.map(d => {
      const l = porDia[d].sort((a, b) => a.creado.localeCompare(b.creado));
      const nombres = [...new Set(l.map(e => nomCorto(ejercicio(e.ejercicioId))))];
      const cats = [...new Set(l.map(e => categoria(ejercicio(e.ejercicioId).categoriaId)))];
      return `<button type="button" class="copiar-dia" data-copiar="${d}">
        <span class="cd-fecha"><b>${mayus(DIAS[deISO(d).getDay()])} ${deISO(d).getDate()} ${MES_C[deISO(d).getMonth()]}</b><small>${relativoDia(d)}</small></span>
        <span class="cd-ej"><span class="cd-cats">${cats.map(k => `<i class="punto" style="--cat:${colorCat(k)}"></i>`).join('')}${esc(cats.map(k => k.nombre).join(', '))}</span>
        <small>${esc(nombres.join(' · '))}</small></span></button>`;
    }).join('')}</div>` : '<p class="vacio">Aún no tienes ningún día guardado.</p>'}
    <button class="btn ancho" type="button" data-cerrar>Cancelar</button></div>`;
  c.onclick = ev => {
    const b = ev.target.closest('[data-copiar]');
    if (b) { c.remove(); alElegir(b.dataset.copiar); return; }
    if (ev.target === c || ev.target.closest('[data-cerrar]')) c.remove();
  };
  document.body.append(c);
}

/** Reordenar una lista manteniendo pulsado un elemento y arrastrándolo (dedo y ratón).
 * item: los elementos de la lista (hermanos) · asa: dónde se puede pulsar · clase: se pone en cont mientras arrastras
 * (p. ej. para plegarlo todo y que quepa) · alSoltar(elementos en el orden nuevo). */
function reordenarPulsando(cont, { item, asa, clase = '', excluir = '.icon-btn, .btn, input, select, textarea', alSoltar }) {
  let g = null, tragarClick = false;
  const parar = () => { clearTimeout(g?.t); cancelAnimationFrame(g?.raf); };
  const mitad = el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
  const hermanos = sec => $$(item, cont).filter(x => x.parentElement === sec.parentElement);
  const deAsa = t => { const a = t.closest(asa); return a && cont.contains(a) ? a.closest(item) : null; };
  cont.addEventListener('contextmenu', ev => { if (deAsa(ev.target)) ev.preventDefault(); });
  cont.addEventListener('click', ev => { if (tragarClick) { ev.preventDefault(); ev.stopPropagation(); tragarClick = false; } }, true);
  cont.addEventListener('pointerdown', ev => {
    if (g || ev.button > 0 || ev.target.closest(excluir)) return;
    const sec = deAsa(ev.target);
    if (!sec || !cont.contains(sec) || hermanos(sec).length < 2) return;
    g = { sec, id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, y: ev.clientY, activo: false };
    g.t = setTimeout(activar, 420);
  });
  function activar() {
    const sec = g.sec, antes = sec.getBoundingClientRect().top;
    if (clase) cont.classList.add(clase);
    scrollBy(0, sec.getBoundingClientRect().top - antes);   // que siga bajo el dedo
    const falta = antes - sec.getBoundingClientRect().top;  // la página no da para desplazarse: un hueco arriba mientras tanto
    if (falta > 1) cont.style.paddingTop = `${falta + (parseFloat(getComputedStyle(cont).paddingTop) || 0)}px`;
    sec.classList.add('arrastrando');
    try { sec.setPointerCapture(g.id); } catch { /* sin captura también va */ }
    navigator.vibrate?.(25);
    // Dónde lo agarraste (si al plegar no se pudo desplazar la página, el elemento salta bajo el dedo)
    Object.assign(g, { activo: true, ty: 0, off: Math.min(Math.max(g.y - antes, 0), sec.offsetHeight - 4) });
    mover();
    const paso = () => {   // cerca de los bordes, la pantalla se desplaza sola
      const arriba = 90, abajo = innerHeight - 140;
      const v = g.y < arriba ? -(arriba - g.y) / 5 : g.y > abajo ? (g.y - abajo) / 5 : 0;
      if (v) { scrollBy(0, v); mover(); }
      g.raf = requestAnimationFrame(paso);
    };
    g.raf = requestAnimationFrame(paso);
  }
  function mover() {
    const sec = g.sec, otros = hermanos(sec).filter(x => x !== sec);
    const antes = otros.filter(o => o.compareDocumentPosition(sec) & Node.DOCUMENT_POSITION_FOLLOWING);
    const despues = otros.filter(o => !antes.includes(o));
    const sube = antes.find(o => g.y < mitad(o));
    if (sube) sube.before(sec);
    else { const baja = despues.filter(o => g.y > mitad(o)).at(-1); if (baja) baja.after(sec); }
    const natural = sec.getBoundingClientRect().top - g.ty;
    g.ty = g.y - g.off - natural;
    sec.style.transform = `translateY(${g.ty}px)`;
  }
  cont.addEventListener('pointermove', ev => {
    if (!g || ev.pointerId !== g.id) return;
    g.y = ev.clientY;
    if (!g.activo) { if (Math.hypot(ev.clientX - g.x0, ev.clientY - g.y0) > 10) { parar(); g = null; } return; }
    ev.preventDefault();
    mover();
  });
  // En el móvil, que el dedo arrastre el elemento y no la página
  cont.addEventListener('touchmove', ev => { if (g?.activo) ev.preventDefault(); }, { passive: false });
  const soltar = ev => {
    if (!g || ev.pointerId !== g.id) return;
    parar();
    const { sec, activo } = g;
    g = null;
    if (!activo) return;
    tragarClick = true; setTimeout(() => { tragarClick = false; }, 350);
    sec.style.transform = '';
    sec.classList.remove('arrastrando');
    const t = sec.getBoundingClientRect().top;
    if (clase) cont.classList.remove(clase);
    cont.style.paddingTop = '';
    scrollBy(0, sec.getBoundingClientRect().top - t);
    alSoltar(hermanos(sec));
  };
  cont.addEventListener('pointerup', soltar);
  cont.addEventListener('pointercancel', soltar);
}
/** Vuelve a pintar la vista sin moverse de donde estabas */
const repintarAqui = () => { const y = scrollY; render(); scrollTo(0, y); };

function vistaDia(f) {
  const hoy = hoyISO(), futuro = f > hoy;
  const D = modeloDia(f);
  const r = rutinaDelDia(f);
  const nombre = id => esc(nomEj(ejercicio(id)));
  const html = `
    ${cabecera(tituloDia(f), { atras: volverDia })}
    <main class="wrap dia-vista">
      <div class="periodo">
        <a class="icon-btn" href="#/dia/${masDias(f, -1)}" aria-label="Día anterior">${I.izq}</a>
        <b>${DIAS_SEM[idxDia(f)]} · ${relativoDia(f).toLowerCase()}${r ? `<small>Plan: «${esc(r.nombre)}»</small>` : ''}</b>
        <a class="icon-btn" href="#/dia/${masDias(f, 1)}" aria-label="Día siguiente">${I.der}</a>
      </div>
      <div class="resumen-fila"><p class="nota resumen-dia" id="resumen-dia"></p>
        ${D.items.length > 1 ? `<button type="button" class="enlace-btn" id="plegar-todo">${D.items.every(it => plegados().has(`${f}/${it.k}`)) ? 'Desplegar todos' : 'Plegar todos'}</button>` : ''}</div>
      ${futuro ? '<div class="aviso">Día por venir: apunta lo que vas a hacer. Las series se podrán marcar ✓ ese día.</div>' : ''}
      ${D.items.some(it => !it.guardadoId && sugerencia(it.ejercicioId, previoAntes(it.ejercicioId, f))) ? `<button class="btn ancho" type="button" id="rellenar-todo">${I.progreso} Rellenar lo pendiente con lo que toca</button>` : ''}
      ${D.items.map((it, i) => {
        const prev = previoAntes(it.ejercicioId, f, it.guardadoId), prs = it.guardadoId && records().prs[it.guardadoId];
        const pleg = plegados().has(`${f}/${it.k}`);
        const vez = D.items.slice(0, i).filter(x => x.ejercicioId === it.ejercicioId).length;
        return `<section class="card pad ejer ${it.guardadoId ? 'ya-hecho' : ''} ${pleg ? 'plegado' : ''}" data-item="${i}" style="--cat:${colorEj(it.ejercicioId)}">
          <h3><button type="button" class="plegar" data-plegar="${i}" aria-expanded="${!pleg}" aria-label="Plegar o desplegar ${nombre(it.ejercicioId)}">${I.der}</button>
            <span class="ok-ej" aria-label="Guardado">✓</span><i class="punto"></i><span class="nom" data-plegar="${i}">${nombre(it.ejercicioId)}${vez ? ` <small class="vez">(${vez + 1}ª vez)</small>` : ''}</span>
            <button class="icon-btn editar-ej" type="button" data-editar-ej="${it.ejercicioId}" aria-label="Editar ${nombre(it.ejercicioId)}">${I.lapiz}</button>
            <button class="icon-btn editar-ej" type="button" data-quitar-ej="${i}" aria-label="Quitar ${nombre(it.ejercicioId)} de este día">${I.papelera}</button></h3>
          ${prs ? `<button type="button" class="prs prs-btn" data-ver-prs="${i}" aria-label="Ver los récords de ${nombre(it.ejercicioId)}">${badgesPR(it.guardadoId)}<span class="ver-prs">Ver cuáles ›</span></button>` : ''}
          <button type="button" class="compacto" data-plegar="${i}" aria-label="Desplegar">${compactoEj(it)}</button>
          <p class="nota" style="padding:0">${prev ? `Última vez (${fechaCorta(prev.fecha)}): <b>${esc(resumenSeries(prev))}</b>` : 'Primera vez con este ejercicio'} · descanso ${fmtSeg(descansoDe(it.ejercicioId))}</p>
          ${it.guardadoId ? '' : sugPlegable(it.ejercicioId, prev)}
          <div data-editor="${i}"></div>
          <input class="nota-ej" data-nota-ej="${i}" maxlength="200" value="${esc(it.nota || '')}" placeholder="Nota (opcional): sensaciones, técnica…" aria-label="Nota de ${nombre(it.ejercicioId)}">
        </section>`;
      }).join('') || `<div class="vacio">${r ? '' : plan().some(Boolean) ? 'Descanso: este día no toca nada.<br>' : ''}Añade lo que hayas hecho o vayas a hacer.</div>`}
      <button class="btn ancho copiar-btn" type="button" id="copiar-dia">${I.copiar} Copiar otro día</button>
      <details class="card pad anadir-dia" ${D.items.length ? '' : 'open'}>
        <summary>${I.mas} Añadir ejercicio</summary>
        ${rutinas().length ? `<p class="nota">Una rutina entera</p><div class="chips">${rutinas().map(x => `<button type="button" class="chip" data-anade-rut="${x.id}">${I.lista}${esc(x.nombre)}</button>`).join('')}</div>` : ''}
        ${categorias().map(c => {
          const todos = ejercicios(c.id);
          return todos.length ? `<p class="nota">${esc(c.nombre)}</p><div class="chips">${todos.map(x => {
            const ya = D.items.some(it => it.ejercicioId === x.id);
            return `<button type="button" class="chip ${ya ? 'ya-esta' : ''}" data-anade-ej="${x.id}" style="--cat:${colorCat(c)}" ${ya ? `aria-label="${esc(nomCorto(x))}: ya está, añadirlo otra vez"` : ''}><i class="punto"></i>${esc(nomCorto(x))}${ya ? ' <small>+1</small>' : ''}</button>`;
          }).join('')}</div>` : '';
        }).join('')}
        <a class="btn peq" href="#/ejercicio/nuevo" style="margin-top:10px">${I.mas} Crear ejercicio nuevo</a>
      </details>
      <p class="nota">Toca ✓ en cada serie al hacerla: se guarda al momento (y empieza el descanso si es hoy). Si la desmarcas, se quita, como si no la hubieras hecho. Desliza una serie a la izquierda para fallo/recámara o borrarla. Mantén pulsado un ejercicio y arrástralo para cambiar el orden. Puedes añadir el mismo ejercicio más de una vez (los que ya están salen con «+1»).</p>
      <button class="btn ancho" type="button" id="ver-resumen" hidden>Ver resumen del día</button>
    </main>
    ${nav(volverDia.startsWith('#/historial') ? 'historial' : '')}`;
  return {
    html,
    formulario: true,
    bind() {
      const guardar = () => { persistirDia(f, D); pintarEstado(); };
      function pintarEstado() {
        const l = entrenos().filter(e => e.fecha === f), met = l.map(metricas);
        const vol = met.reduce((a, m) => a + m.vol, 0), nPR = l.filter(e => records().prs[e.id]).length;
        const ser = met.reduce((a, m) => a + m.series, 0);
        $('#resumen-dia').innerHTML = l.length ? `Hecho: <b>${l.length}</b> ejercicio${l.length > 1 ? 's' : ''} · <b>${ser}</b> serie${ser > 1 ? 's' : ''}${vol ? ` · <b>${fmtVol(vol)}</b>` : ''}${nPR ? ` · <b>${nPR}</b> con récord` : ''}`
          : futuro ? '' : 'Aún no hay nada marcado como hecho.';
        $('#ver-resumen').hidden = !l.length;
        D.items.forEach((it, i) => {
          const sec = $(`[data-item="${i}"]`);
          if (!sec) return;
          sec.classList.toggle('ya-hecho', !!it.guardadoId);
          $('.compacto', sec).innerHTML = compactoEj(it);
        });
      }
      const montar = (it, i) => {
        const prev = previoAntes(it.ejercicioId, f, it.guardadoId), caja = $(`[data-editor="${i}"]`);
        Object.assign(it, {
          previas: prev ? prev.series : null, descanso: () => descansoDe(it.ejercicioId),
          corporal: () => !!ejercicio(it.ejercicioId).corporal, fecha: () => f, ejId: () => it.ejercicioId, soloPlan: futuro,
        });
        Object.defineProperty(it, 'excluirId', { get: () => it.guardadoId, configurable: true });
        editorSeries(caja, it, guardar);
        const sec = caja.parentElement, btn = $('[data-aplicar-sug]', sec);
        if (btn) btn.onclick = () => { aplicarSugerencia(it, it.ejercicioId, prev); editorSeries(caja, it, guardar); guardar(); toast('Sugerencia aplicada'); };
        $$('[data-mejora]', sec).forEach(m => m.onclick = () => {
          const t = aplicarMejora(it, it.ejercicioId, prev, m.dataset.mejora);
          guardar(); toast(t);
          if (m.dataset.mejora === 'descanso') render(); else { editorSeries(caja, it, guardar); m.closest('.sug-mejora')?.remove(); }
        });
      };
      D.items.forEach(montar);
      reordenarPulsando($('.dia-vista'), { item: '[data-item]', asa: '.ejer h3, .ejer .compacto', clase: 'reordenando', alSoltar: els => {
        const orden = els.map(x => +x.dataset.item);
        if (orden.every((x, k) => x === k)) return;
        D.items = orden.map(k => D.items[k]);
        D.orden = D.items.map(it => it.k);
        persistirDia(f, D);
        repintarAqui();
      } });
      // Plegar / desplegar (tocando la flecha, el nombre o la línea compacta)
      $$('[data-plegar]').forEach(b => b.onclick = () => {
        const i = +b.dataset.plegar, sec = $(`[data-item="${i}"]`), si = !sec.classList.contains('plegado');
        sec.classList.toggle('plegado', si);
        $('.plegar', sec).setAttribute('aria-expanded', !si);
        plegar(`${f}/${D.items[i].k}`, si);
      });
      const pt = $('#plegar-todo');
      if (pt) pt.onclick = () => {
        const todos = D.items.every((it, i) => $(`[data-item="${i}"]`).classList.contains('plegado'));
        D.items.forEach((it, i) => { $(`[data-item="${i}"]`).classList.toggle('plegado', !todos); plegar(`${f}/${it.k}`, !todos); });
        pt.textContent = todos ? 'Plegar todos' : 'Desplegar todos';
      };
      $$('[data-ver-prs]').forEach(b => b.onclick = () => verPRs(D.items[+b.dataset.verPrs].guardadoId));
      $$('[data-nota-ej]').forEach(inp => inp.oninput = () => { D.items[+inp.dataset.notaEj].nota = inp.value; guardar(); });
      $$('[data-editar-ej]').forEach(b => b.onclick = () => editarEjercicioEnHoja(b.dataset.editarEj, () => render()));
      $$('[data-quitar-ej]').forEach(b => b.onclick = () => {
        const i = +b.dataset.quitarEj, it = D.items[i];
        if (it.guardadoId && !confirm(`¿Quitar ${nomEj(ejercicio(it.ejercicioId))} de este día? Se borran sus series guardadas.`)) return;
        const e = it.guardadoId && S.entrenos[it.guardadoId];
        if (e && !e.borrado) marcar('entrenos', { ...e, borrado: true });
        D.items.splice(i, 1);
        if (!D.quitados.includes(it.ejercicioId) && !D.items.some(x => x.ejercicioId === it.ejercicioId)) D.quitados.push(it.ejercicioId);
        persistirDia(f, D); toast('Quitado de este día'); render();
      });
      $$('[data-anade-ej]').forEach(b => b.onclick = () => {
        const id = b.dataset.anadeEj;
        D.items.push(itemNuevo(id, f));
        D.quitados = D.quitados.filter(x => x !== id);
        clavesDia(D);
        const it = D.items.at(-1); it.series.forEach(x => { x.editada = true; });   // que se quede aunque no lo toques
        persistirDia(f, D); render();
        $$('[data-item]').at(-1)?.scrollIntoView({ block: 'start' });
      });
      $$('[data-anade-rut]').forEach(b => b.onclick = () => {
        const n0 = D.items.length;
        anadirRutinaAlDia(f, D, S.rutinas[b.dataset.anadeRut]);
        clavesDia(D);
        D.items.slice(n0).forEach(it => it.series.forEach(x => { x.editada = true; }));
        persistirDia(f, D); render();
        if (D.items.length > n0) $(`[data-item="${n0}"]`)?.scrollIntoView({ block: 'start' }); else toast('Ya estaban todos');
      });
      const todo = $('#rellenar-todo');
      if (todo) todo.onclick = () => {
        let n = 0;
        D.items.forEach((it, i) => { if (!it.guardadoId && aplicarSugerencia(it, it.ejercicioId, previoAntes(it.ejercicioId, f))) { n++; editorSeries($(`[data-editor="${i}"]`), it, guardar); } });
        guardar(); toast(`Rellenados ${n} ejercicio${n === 1 ? '' : 's'}`);
      };
      $('#copiar-dia').onclick = () => elegirDiaACopiar(f, desde => {
        const n0 = D.items.length, n = copiarDiaEn(f, D, desde);
        clavesDia(D);
        persistirDia(f, D); render();
        toast(`Copiado el ${DIAS[deISO(desde).getDay()]} ${deISO(desde).getDate()} ${MES_C[deISO(desde).getMonth()]}: ${n} ejercicio${n === 1 ? '' : 's'}`);
        if (D.items.length > n0) $(`[data-item="${n0}"]`)?.scrollIntoView({ block: 'start' });
      });
      $('#ver-resumen').onclick = () => mostrarResumen({ titulo: 'Resumen del día', sub: mayus(fechaLarga(f)), regs: entrenos().filter(e => e.fecha === f) });
      if (f <= hoy && D.items.some(it => it.series.some(x => x.hecha) && !it.guardadoId)) persistirDia(f, D);   // lo marcado y aún sin guardar (de antes)
      pintarEstado();
    },
  };
}

/* ---------- Progreso (gráficas) ---------- */
const P = { rango: '3m' };
const selectorRango = () => `<div class="seg" style="margin-bottom:12px">${Object.entries(RANGOS).map(([k, [t]]) => `<button type="button" data-rango="${k}" class="${P.rango === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
const bindRango = () => $$('[data-rango]').forEach(b => b.onclick = () => { P.rango = b.dataset.rango; render(); });

function selectorProgreso(actual) {
  const opciones = [['', 'General'], ...categorias().map(c => [`c/${c.id}`, `Grupo · ${c.nombre}`]),
    ...categorias().flatMap(c => ejercicios(c.id).map(x => [`e/${x.id}`, `${c.nombre} - ${nomCorto(x)}`]))];
  return `<select id="sel-prog" aria-label="Qué quieres ver" style="margin-bottom:12px">${opciones.map(([v, t]) => `<option value="${v}" ${v === actual ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
}
const bindSelector = () => { $('#sel-prog').onchange = ev => { location.hash = `#/progreso${ev.target.value ? '/' + ev.target.value : ''}`; }; };

function seriesSemanales(lista, r, porCategoria) {
  const cubs = cubetas(r.desde, r.hasta, tipoCubeta(r));
  const cats = categorias();
  return cubs.map(c => {
    const dentro = enRango(lista, c.desde, c.hasta);
    const valores = {};
    if (porCategoria) for (const cat of cats) valores[cat.id] = dentro.filter(e => ejercicio(e.ejercicioId).categoriaId === cat.id).reduce((a, e) => a + metricas(e).vol, 0);
    else valores.v = dentro.reduce((a, e) => a + metricas(e).vol, 0);
    return { etiqueta: c.etiqueta, largo: c.largo, valores, dentro };
  });
}

/* ---------- Todo junto: ejercicios y peso en un mismo gráfico ----------
 * Cada línea es el % de cambio desde su primer dato del periodo, así se comparan el peso corporal
 * y los ejercicios aunque tengan escalas distintas. Lo elegido (y su color) se recuerda en este móvil. */
const COMBO_PESO = 'peso';
function estadoCombo() {
  let st = leerLocal('combo', null);
  if (!st || typeof st !== 'object' || !st.sel) {
    // Primera vez: el peso y los 3 ejercicios que más has hecho
    const cuenta = {};
    for (const e of entrenos()) cuenta[e.ejercicioId] = (cuenta[e.ejercicioId] || 0) + 1;
    const top = Object.keys(cuenta).sort((a, b) => cuenta[b] - cuenta[a]).slice(0, 3);
    st = { metrica: 'rm', modo: 'pct', sel: {} };
    if (pesos().length) st.sel[COMBO_PESO] = 0;
    top.forEach((id, i) => { st.sel[id] = i + 1; });
  }
  for (const id of Object.keys(st.sel)) if (id !== COMBO_PESO && (!S.ejercicios[id] || S.ejercicios[id].borrado)) delete st.sel[id];
  return st;
}
// Colores fijos por elección: el peso, gris oscuro y discontinuo; los ejercicios, la paleta en orden (máx. 8)
const colorCombo = (id, i) => (id === COMBO_PESO ? 'var(--text)' : `var(--c${i})`);
function lineaCombo(id, metrica, r, modo = 'pct') {
  const punto = (x, v, base, tip) => { const pct = (v - base) / base * 100; return { x, y: modo === 'pct' ? pct : v, pct, tip }; };
  if (id === COMBO_PESO && modo === 'rel') return [];   // tu peso entre tu peso siempre es 1
  if (id === COMBO_PESO) {
    const ps = pesos().filter(p => p.fecha >= r.desde && p.fecha <= r.hasta);
    if (!ps.length) return [];
    return ps.map(p => punto(p.fecha, p.kg, ps[0].kg, fmtKg(p.kg)));
  }
  const ms = enRango(entrenosDe(id), r.desde, r.hasta).map(e => ({ f: e.fecha, m: metricas(e) }));
  const sinPeso = ms.length && ms.every(x => !x.m.pesoMax);
  if (sinPeso && modo !== 'pct') return [];   // sin kilos no cabe en un eje de kg ni se puede dividir por tu peso
  const k = sinPeso ? 'repsMax' : metrica;
  // un punto por día (el mejor)
  const porDia = {};
  for (const x of ms) if (x.m[k] > 0) porDia[x.f] = Math.max(porDia[x.f] || 0, x.m[k]);
  const dias = Object.keys(porDia).sort();
  if (!dias.length) return [];
  if (modo === 'rel') {
    const rel = dias.map(f => ({ f, r: relativa(porDia[f], f) })).filter(x => x.r);
    if (!rel.length) return [];
    return rel.map(x => punto(x.f, x.r.v, rel[0].r.v, `${fmtRel(x.r.v)} tu peso · ${FMT_METRICA[k](porDia[x.f])} ÷ ${fmtKg(x.r.pc.kg)}`));
  }
  const base = porDia[dias[0]];
  return dias.map(f => punto(f, porDia[f], base, FMT_METRICA[k](porDia[f])));
}
function tarjetaTodoJunto(r) {
  const st = estadoCombo();
  const modo = ['kg', 'rel'].includes(st.modo) ? st.modo : 'pct';
  const conDatos = new Set(entrenos().map(e => e.ejercicioId));
  const candidatos = [
    ...(pesos().length ? [{ id: COMBO_PESO, nombre: 'Peso corporal' }] : []),
    ...vivos('ejercicios').filter(x => conDatos.has(x.id)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map(x => ({ id: x.id, nombre: nomEj(x) })),
  ];
  const lineas = candidatos.filter(c => c.id in st.sel).map(c => ({
    ...c, color: colorCombo(c.id, st.sel[c.id]), discontinua: c.id === COMBO_PESO, puntos: lineaCombo(c.id, st.metrica, r, modo),
  }));
  const sinKg = modo !== 'pct' ? lineas.filter(l => !l.puntos.length && l.id !== COMBO_PESO && enRango(entrenosDe(l.id), r.desde, r.hasta).length) : [];
  const DESC = {
    pct: '% de cambio de cada uno desde su primer dato del periodo',
    kg: 'Kilos de cada uno',
    rel: 'Fuerza relativa: kilos ÷ tu peso de ese día (o el más cercano). Si sube, eres más fuerte para lo que pesas',
  };
  const fmtPct = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${NF1.format(Math.abs(v))} %`;
  const nEj = Object.keys(st.sel).filter(id => id !== COMBO_PESO).length;
  return `<div class="card chart-card" id="combo">
    <h3>Todo junto</h3><p class="desc">${DESC[modo]}${st.metrica === 'rm' ? ' · ejercicios por 1RM estimado' : ' · ejercicios por peso máximo'}</p>
    <div class="combo-ctrl">
      <div class="seg">${[['pct', '%'], ['kg', 'kg'], ['rel', '÷ peso']].map(([v, t]) => `<button type="button" data-combo-modo="${v}" class="${modo === v ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="seg"><button type="button" data-combo-m="rm" class="${st.metrica === 'rm' ? 'on' : ''}">1RM estimado</button><button type="button" data-combo-m="pesoMax" class="${st.metrica === 'pesoMax' ? 'on' : ''}">Peso máximo</button></div>
    </div>
    ${graficoVarias({ lineas, desde: r.desde, hasta: r.hasta, modo, nombre: 'Progreso de ejercicios y peso corporal' })}
    ${modo === 'rel' && !pesos().length ? `<p class="nota" style="padding:6px 4px 0">Para esto necesitas apuntar tu peso: <a href="#/peso" style="color:var(--accent);font-weight:600">ir a «Peso»</a>.</p>` : ''}
    ${modo === 'rel' && COMBO_PESO in st.sel && pesos().length ? '<p class="nota" style="padding:6px 4px 0">Aquí no sale la línea de tu peso: ya está dentro de cada ejercicio.</p>' : ''}
    ${sinKg.length ? `<p class="nota" style="padding:6px 4px 0">${sinKg.map(l => esc(l.nombre)).join(', ')}: sin kilos, solo se ve en %.</p>` : ''}
    <div class="chips combo-chips">${candidatos.map(c => {
      const on = c.id in st.sel, lleno = !on && c.id !== COMBO_PESO && nEj >= 8;
      const l = lineas.find(x => x.id === c.id), ult = l?.puntos.at(-1);
      return `<button type="button" class="chip ${on ? 'on' : ''}" data-combo="${c.id}" aria-pressed="${on}" ${lleno ? 'disabled title="Máximo 8 ejercicios a la vez"' : ''}>
        ${on ? `<i class="trazo ${c.id === COMBO_PESO ? 'disc' : ''}" style="--cat:${colorCombo(c.id, st.sel[c.id])}"></i>` : ''}${esc(c.nombre)}${on && ult ? ` <small>${modo === 'kg' ? ult.tip : modo === 'rel' ? fmtRel(ult.y) : fmtPct(ult.pct)}</small>` : ''}</button>`;
    }).join('')}</div>
    <p class="nota" style="padding:6px 4px 0">Toca para añadir o quitar (hasta 8 ejercicios). Toca un punto para ver el valor.</p>
    ${tablaDatos(['', 'Primero', 'Último', 'Cambio'], lineas.filter(l => l.puntos.length).map(l => {
      const a = l.puntos[0], b = l.puntos.at(-1);
      return modo === 'rel' ? [l.nombre, fmtRel(a.y), fmtRel(b.y), fmtPct(b.pct)] : [l.nombre, a.tip, b.tip, fmtPct(b.pct)];
    }))}
  </div>`;
}
function bindCombo() {
  const caja = $('#combo');
  if (!caja) return;
  caja.addEventListener('click', ev => {
    const m = ev.target.closest('[data-combo-m]'), b = ev.target.closest('[data-combo]'), md = ev.target.closest('[data-combo-modo]');
    if (!m && !b && !md) return;
    const st = estadoCombo();
    if (md) st.modo = md.dataset.comboModo;
    else if (m) st.metrica = m.dataset.comboM;
    else {
      const id = b.dataset.combo;
      if (id in st.sel) delete st.sel[id];
      else if (id === COMBO_PESO) st.sel[id] = 0;
      else {
        const usados = new Set(Object.values(st.sel));
        const libre = [1, 2, 3, 4, 5, 6, 7, 8].find(i => !usados.has(i));
        if (!libre) return toast('Máximo 8 ejercicios a la vez');
        st.sel[id] = libre;
      }
    }
    guardarLocal('combo', st);
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  });
}

function vistaProgresoGeneral() {
  const r = rangoProgreso(P.rango);
  const lista = enRango(entrenos(), r.desde, r.hasta);
  const cats = categorias();
  const cubs = seriesSemanales(lista, r, true);
  const porMes = tipoCubeta(r) === 'mes';
  const seriesCat = cats.map(c => ({ id: c.id, nombre: c.nombre, color: colorCat(c) }));
  const diasPorCubeta = cubs.map(c => ({ etiqueta: c.etiqueta, tip: `${c.largo}\n${new Set(c.dentro.map(e => e.fecha)).size} días`, valores: { v: new Set(c.dentro.map(e => e.fecha)).size } }));
  const seriesPorCat = cats.map(c => ({ nombre: c.nombre, color: colorCat(c), v: lista.filter(e => ejercicio(e.ejercicioId).categoriaId === c.id).reduce((a, e) => a + e.series.length, 0) })).filter(x => x.v);
  const nPR = lista.filter(e => records().prs[e.id]).length;
  return `
    ${tarjetaTodoJunto(r)}
    ${tarjetaSemanaGrupos()}
    <div class="tiles">
      ${tile('Días entrenados', new Set(lista.map(e => e.fecha)).size)}
      ${tile('Series', lista.reduce((a, e) => a + e.series.length, 0))}
      ${tile('Volumen', fmtVol(lista.reduce((a, e) => a + metricas(e).vol, 0)))}
      ${tile('Récords', nPR)}
    </div>
    <div class="card chart-card" style="margin-top:12px">
      <h3>Volumen por ${porMes ? 'mes' : 'semana'}</h3><p class="desc">Kilos × repeticiones, por grupo muscular</p>
      ${graficoBarras({ grupos: cubs.map(c => ({ etiqueta: c.etiqueta, valores: c.valores, tip: [c.largo, ...seriesCat.filter(s => c.valores[s.id] > 0).map(s => `${s.nombre}: ${fmtVol(c.valores[s.id])}`), `Total: ${fmtVol(Object.values(c.valores).reduce((a, v) => a + v, 0))}`].join('\n') })), series: seriesCat, fmtY: fmtVol, nombre: 'Volumen por periodo' })}
      ${tablaDatos(['Periodo', 'Volumen'], cubs.map(c => [c.largo, fmtVol(Object.values(c.valores).reduce((a, v) => a + v, 0))]))}
    </div>
    <div class="card chart-card">
      <h3>Series por grupo muscular</h3><p class="desc">En el periodo elegido</p>
      ${seriesPorCat.length ? barrasH(seriesPorCat.sort((a, b) => b.v - a.v)) : sinDatos()}
    </div>
    <div class="card chart-card">
      <h3>Días entrenados por ${porMes ? 'mes' : 'semana'}</h3><p class="desc">Constancia</p>
      ${graficoBarras({ grupos: diasPorCubeta, series: [{ id: 'v', nombre: 'Días', color: 'var(--c1)' }], fmtY: n => `${n} días`, nombre: 'Días entrenados' })}
    </div>`;
}

function vistaProgresoCategoria(cat) {
  const r = rangoProgreso(P.rango);
  const lista = enRango(entrenos(), r.desde, r.hasta).filter(e => ejercicio(e.ejercicioId).categoriaId === cat.id);
  const color = colorCat(cat);
  const cubs = seriesSemanales(lista, r, false);
  const porMes = tipoCubeta(r) === 'mes';
  const ejs = ejercicios(cat.id);
  return `
    <div class="tiles">
      ${tile('Días', new Set(lista.map(e => e.fecha)).size)}
      ${tile('Series', lista.reduce((a, e) => a + e.series.length, 0))}
      ${tile('Volumen', fmtVol(lista.reduce((a, e) => a + metricas(e).vol, 0)))}
    </div>
    <div class="card chart-card" style="margin-top:12px">
      <h3>Volumen de ${esc(cat.nombre.toLowerCase())} por ${porMes ? 'mes' : 'semana'}</h3><p class="desc">Kilos × repeticiones</p>
      ${graficoBarras({ grupos: cubs.map(c => ({ etiqueta: c.etiqueta, tip: `${c.largo}\n${fmtVol(c.valores.v)}`, valores: c.valores })), series: [{ id: 'v', nombre: cat.nombre, color }], fmtY: fmtVol, nombre: 'Volumen' })}
      ${tablaDatos(['Periodo', 'Volumen', 'Series'], cubs.map(c => [c.largo, fmtVol(c.valores.v), c.dentro.reduce((a, e) => a + e.series.length, 0)]))}
    </div>
    <div class="card chart-card">
      <h3>Series por ${porMes ? 'mes' : 'semana'}</h3>
      ${graficoBarras({ grupos: cubs.map(c => { const n = c.dentro.reduce((a, e) => a + e.series.length, 0); return { etiqueta: c.etiqueta, tip: `${c.largo}\n${n} series`, valores: { v: n } }; }), series: [{ id: 'v', nombre: 'Series', color }], nombre: 'Series' })}
    </div>
    <h2 class="sec">Ejercicios de ${esc(cat.nombre.toLowerCase())}</h2>
    <div class="card">${ejs.length ? ejs.map(x => {
      const est = records().porEj[x.id];
      return `<a class="fila" href="#/progreso/e/${x.id}" style="--cat:${color}"><i class="punto"></i>
        <div class="cuerpo"><div class="tit">${esc(nomCorto(x))}</div><div class="sub">${est ? `${est.n} sesiones` : 'Sin registros'}</div></div>
        <div class="der">${est ? (est.mejor.pesoMax ? fmtKg(est.mejor.pesoMax) : `${fmtN(est.mejor.repsMax)} reps`) : ''}<small>${est ? 'mejor marca' : ''}</small></div></a>`;
    }).join('') : '<div class="vacio">No hay ejercicios.</div>'}</div>`;
}

/** Fuerza relativa a tu peso: 1RM estimado ÷ peso corporal de ese día (o el más cercano) */
function tarjetaRelativa(dias, mDia, color) {
  const cab = `<h3>Fuerza relativa a tu peso</h3><p class="desc">1RM estimado ÷ tu peso de ese día (o el más cercano). Si sube, eres más fuerte para lo que pesas, aunque hayas adelgazado o engordado.</p>`;
  if (!pesos().length) return `<div class="card chart-card">${cab}${sinDatos('Apunta tu peso en <a href="#/peso" style="color:var(--accent);font-weight:600">«Peso»</a> para ver esta gráfica.')}</div>`;
  const pts = dias.map(f => { const m = mDia(f), r = relativa(m.rm, f); return r && { x: f, y: r.v, rm: m.rm, pc: r.pc }; }).filter(Boolean);
  if (!pts.length) return `<div class="card chart-card">${cab}${sinDatos()}</div>`;
  const a = pts[0], b = pts.at(-1);
  const cambio = (x, y) => { const c = Math.round((y - x) / x * 100); return `${c > 0 ? '+' : c < 0 ? '−' : ''}${Math.abs(c)} %`; };
  const resumen = pts.length > 1 ? `<div class="tiles" style="margin:0 0 10px">
      ${tile('Ahora', fmtRel(b.y), `tu peso · ${cambio(a.y, b.y)}`)}
      ${tile('1RM', fmtKg(b.rm), cambio(a.rm, b.rm))}
      ${tile('Tu peso', fmtKg(b.pc.kg), cambio(a.pc.kg, b.pc.kg))}</div>
    <p class="nota" style="padding:0 4px 8px">${b.y > a.y + 1e-9 ? '▲ Eres más fuerte para lo que pesas que' : b.y < a.y - 1e-9 ? '▼ Eres algo menos fuerte para lo que pesas que' : '= Igual de fuerte para lo que pesas que'} el ${fechaCorta(a.x, true)}.</p>` : '';
  return `<div class="card chart-card">${cab}${resumen}
    ${graficoLinea({ puntos: pts.map(p => ({ x: p.x, y: p.y, tip: `${fechaCorta(p.x, true)}\n${fmtRel(p.y)} tu peso\n1RM ${fmtKg(p.rm)} ÷ ${fmtKg(p.pc.kg)}${p.pc.fecha !== p.x ? ` (peso del ${fechaCorta(p.pc.fecha)})` : ''}` })), color, fmtY: fmtRel, nombre: 'Fuerza relativa a tu peso' })}
    ${tablaDatos(['Fecha', '× peso', '1RM', 'Peso corporal'], pts.slice().reverse().map(p => [fechaCorta(p.x, true), fmtRel(p.y), fmtKg(p.rm), fmtKg(p.pc.kg)]))}
  </div>`;
}

/**
 * Cuánto puedes levantar a 1, 2, 3… 12 repeticiones.
 * Estimado: con tu mejor 1RM estimado del periodo y la fórmula de Epley al revés (kg = 1RM ÷ (1 + reps/30)).
 * Hecho: lo más pesado que has movido al menos esas repeticiones en el periodo.
 */
const REPS_TABLA = Array.from({ length: 12 }, (_, i) => i + 1);
const kgParaReps = (rm, n) => (n === 1 ? rm : rm / (1 + n / 30));
const medioKg = n => Math.round(n * 2) / 2;
function tarjetaPorReps(lista, color, ej) {
  const cab = `<h3>Cuánto puedes levantar según las repeticiones</h3><p class="desc">Estimado con tu mejor serie del periodo (fórmula de Epley). Los puntos huecos son lo más pesado que ya has hecho con esas repeticiones.</p>`;
  let mejor = null;   // serie con el mejor 1RM estimado
  const hecho = {};   // reps -> { kg, fecha }
  for (const e of lista) for (const s of e.series) {
    const kg = Math.max(0, cargaDe(s, e.fecha)), r = s.r || 0;
    if (!(kg > 0 && r > 0)) continue;
    const rm = r === 1 ? kg : kg * (1 + r / 30);
    if (!mejor || rm > mejor.rm) mejor = { rm, kg, r, fecha: e.fecha };
    for (const n of REPS_TABLA) if (r >= n && (!hecho[n] || kg > hecho[n].kg)) hecho[n] = { kg, fecha: e.fecha };
  }
  if (!mejor) return `<div class="card chart-card">${cab}${sinDatos()}</div>`;
  const pc = ej.corporal ? pesoCorporalEn(hoyISO()) : null;   // en ejercicios con peso corporal, cuánto sería de extra hoy
  const extra = kg => (pc ? ` (PC ${kg - pc.kg >= 0 ? '+' : '−'} ${fmtN(Math.abs(Math.round((kg - pc.kg) * 10) / 10))})` : '');
  const filas = REPS_TABLA.map(n => ({ n, est: medioKg(kgParaReps(mejor.rm, n)), hecho: hecho[n] }));
  // Gráfica: reps en el eje X, kilos en el Y (un solo eje)
  const W = 340, H = 206, L = 40, R = 12, T = 22, B = 26;
  const ys = filas.flatMap(f => [f.est, f.hecho?.kg]).filter(v => v > 0);
  const { lo, hi, ticks } = escala(Math.min(...ys), Math.max(...ys));
  const banda = (W - L - R) / REPS_TABLA.length;
  const sx = n => L + banda * (n - 0.5);
  const sy = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const camino = filas.map((f, i) => `${i ? 'L' : 'M'}${sx(f.n).toFixed(1)},${sy(f.est).toFixed(1)}`).join('');
  const tip = f => `${f.n} rep${f.n > 1 ? 's' : ''}\nPodrías: ${fmtKg(f.est)}${extra(f.est)}${f.hecho ? `\nHecho: ${fmtKg(f.hecho.kg)} (${fechaCorta(f.hecho.fecha, true)})` : '\nAún no lo has probado'}`;
  const svg = `<div class="grafico"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Kilos que podrías levantar de 1 a 12 repeticiones">
    ${ticks.map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}"/><text class="eje" x="${L - 6}" y="${sy(v) + 3.5}" text-anchor="end">${fmtEje(v)}</text>`).join('')}
    <text class="eje" x="${L - 6}" y="${T - 10}" text-anchor="end">kg</text>
    <text class="eje" x="${L - 6}" y="${H - 8}" text-anchor="end">reps</text>
    ${filas.map(f => `<text class="eje" x="${sx(f.n)}" y="${H - 8}" text-anchor="middle">${f.n}</text>`).join('')}
    <line class="cruz" y1="${T}" y2="${H - B}" x1="0" x2="0" visibility="hidden"/>
    <path class="linea" d="${camino}" style="stroke:${color}"/>
    ${filas.map(f => `<circle class="marca" cx="${sx(f.n)}" cy="${sy(f.est)}" r="4" style="fill:${color}"/>`).join('')}
    ${filas.filter(f => f.hecho).map(f => `<circle class="hecho" cx="${sx(f.n)}" cy="${sy(f.hecho.kg)}" r="5"/>`).join('')}
    ${filas.map(f => `<rect class="hit" x="${L + banda * (f.n - 1)}" y="${T}" width="${banda}" height="${H - T - B}" data-cx="${sx(f.n)}" data-cy="${sy(Math.max(f.est, f.hecho?.kg || 0))}" data-tip="${esc(tip(f))}"/>`).join('')}
  </svg><div class="tip" hidden></div></div>
  <div class="leyenda" style="margin:6px 4px 0"><span><i class="punto" style="--cat:${color}"></i>Podrías levantar</span><span><i class="anillo"></i>Ya lo has hecho</span></div>`;
  const base = `<p class="nota" style="padding:0 4px 8px">Basado en <b>${fmtN(mejor.r)} × ${fmtKg(mejor.kg)}</b> del ${fechaCorta(mejor.fecha, true)} → 1RM ≈ <b>${fmtKg(medioKg(mejor.rm))}</b>${extra(medioKg(mejor.rm))}.</p>`;
  const rapidos = `<div class="tiles por-reps">${[1, 5, 10].map(n => tile(`${n} rep${n > 1 ? 's' : ''}`, fmtKg(filas[n - 1].est), filas[n - 1].hecho ? `hecho ${fmtKg(filas[n - 1].hecho.kg)}` : 'sin probar')).join('')}</div>`;
  return `<div class="card chart-card">${cab}${rapidos}${base}${svg}
    ${tablaDatos(['Reps', 'Podrías', 'Lo mejor hecho'], filas.map(f => [f.n, fmtKg(f.est) + extra(f.est), f.hecho ? `${fmtKg(f.hecho.kg)} · ${fechaCorta(f.hecho.fecha, true)}` : '—']))}
    <p class="nota" style="padding:8px 4px 0">Es una estimación: suele acertar bien entre 1 y 10 reps; más allá se desvía. Las series al fallo dan la estimación más fiable.</p>
  </div>`;
}

function vistaProgresoEjercicio(ej) {
  const r = rangoProgreso(P.rango);
  const todos = entrenosDe(ej.id);
  const lista = enRango(todos, r.desde, r.hasta);
  const color = colorEj(ej.id);
  const est = records().porEj[ej.id];
  const prs = records().prs;
  const sinPeso = est && est.mejor.pesoMax === 0;
  const prsEj = e => (prs[e.id] || []).filter(p => !p.cat);
  // Un punto por día (si hay dos registros el mismo día, se combinan)
  const porDia = {};
  for (const e of lista) (porDia[e.fecha] ||= []).push(e);
  const dias = Object.keys(porDia).sort();
  const mDia = f => {
    const ms = porDia[f].map(metricas);
    return {
      pesoMax: Math.max(...ms.map(m => m.pesoMax)), rm: Math.max(...ms.map(m => m.rm)),
      vol: ms.reduce((a, m) => a + m.vol, 0), repsMax: Math.max(...ms.map(m => m.repsMax)),
      pr: k => porDia[f].some(e => (prs[e.id] || []).some(p => p.k === k && p.medalla === 'oro')),
      resumen: porDia[f].map(resumenSeries).join(' + '),
    };
  };
  const puntos = k => dias.map(f => { const m = mDia(f); return { x: f, y: m[k], pr: m.pr(k), tip: `${fechaCorta(f, true)}\n${FMT_METRICA[k](m[k])}\n${m.resumen}${m.pr(k) ? '\n🏆 Récord' : ''}` }; });
  const historialPR = todos.filter(e => prsEj(e).length).reverse();
  return `
    <div class="tiles dos">
      ${est ? (sinPeso ? tile('Más repeticiones', fmtN(est.mejor.repsMax), fechaCorta(est.fechas.repsMax)) :
        tile('Peso máximo', fmtKg(est.mejor.pesoMax), fechaCorta(est.fechas.pesoMax)) + tile('1RM estimado', fmtKg(est.mejor.rm), fechaCorta(est.fechas.rm)))
        + tile('Mejor volumen', est.mejor.vol ? fmtVol(est.mejor.vol) : '—', est.fechas.vol ? fechaCorta(est.fechas.vol) : '')
        + tile('Sesiones', est.n, `última ${haceDias(todos.at(-1).fecha)}`) : tile('Sesiones', 0)}
    </div>
    ${sinPeso ? `
    <div class="card chart-card" style="margin-top:12px">
      <h3>Máximo de repeticiones en una serie</h3><p class="desc">Los puntos dorados son récords</p>
      ${graficoLinea({ puntos: puntos('repsMax'), color, fmtY: n => `${fmtN(n)} reps`, cero: true, nombre: 'Repeticiones' })}
    </div>` : `
    <div class="card chart-card" style="margin-top:12px">
      <h3>Peso máximo por sesión</h3><p class="desc">Kilos de la serie más pesada · los puntos dorados son récords</p>
      ${graficoLinea({ puntos: puntos('pesoMax'), color, fmtY: fmtKg, nombre: 'Peso máximo' })}
      ${tablaDatos(['Fecha', 'Peso máx.', '1RM est.', 'Volumen'], dias.slice().reverse().map(f => { const m = mDia(f); return [fechaCorta(f, true), fmtKg(m.pesoMax), fmtKg(m.rm), fmtVol(m.vol)]; }))}
    </div>
    <div class="card chart-card">
      <h3>1RM estimado</h3><p class="desc">Lo que podrías levantar a una repetición (fórmula de Epley)</p>
      ${graficoLinea({ puntos: puntos('rm'), color, fmtY: fmtKg, nombre: '1RM estimado', refs: refsFuerza(ej) })}
      ${refsFuerza(ej).length ? `<p class="nota" style="padding:6px 4px 0">Líneas de puntos: niveles de fuerza de ${SEXO[perfil().sexo].pl} de tu peso y edad. <a href="#/comparativa">Ver comparativa</a></p>` : ''}
    </div>
    ${tarjetaPorReps(lista, color, ej)}
    ${tarjetaRelativa(dias, mDia, color)}`}
    ${!sinPeso ? `<div class="card chart-card">
      <h3>Volumen por sesión</h3><p class="desc">Kilos × repeticiones de todas las series</p>
      ${graficoBarras({ grupos: dias.map(f => { const m = mDia(f); return { etiqueta: fechaCorta(f), tip: `${fechaCorta(f, true)}\n${fmtVol(m.vol)}\n${m.resumen}`, valores: { v: m.vol } }; }), series: [{ id: 'v', nombre: 'Volumen', color }], fmtY: fmtVol, nombre: 'Volumen por sesión' })}
    </div>` : ''}
    <h2 class="sec">Historial de récords</h2>
    <div class="card">${historialPR.length ? historialPR.map(e => `<a class="fila" href="#/entreno/${e.id}">
      <span class="medalla" aria-hidden="true">${MEDALLAS[mejorMedalla(prsEj(e))].e}</span>
      <div class="cuerpo"><div class="tit">${prsEj(e).map(lineaPR).join(' · ')}</div>
        <div class="sub">${esc(resumenSeries(e))} · antes ${prsEj(e).map(p => FMT_METRICA[p.k](p.antes)).join(' / ')}</div></div>
      <div class="der"><small>${fechaCorta(e.fecha, true)}</small></div></a>`).join('')
      : '<div class="vacio">Aún no hay récords. ¡Sigue entrenando!</div>'}</div>`;
}

function vistaProgreso(tipo, id) {
  let cuerpo, titulo = 'Progreso', actual = '';
  if (tipo === 'c' && S.categorias[id] && !S.categorias[id].borrado) { actual = `c/${id}`; cuerpo = vistaProgresoCategoria(S.categorias[id]); }
  else if (tipo === 'e' && S.ejercicios[id] && !S.ejercicios[id].borrado) { actual = `e/${id}`; cuerpo = vistaProgresoEjercicio(S.ejercicios[id]); }
  else cuerpo = vistaProgresoGeneral();
  const html = `
    ${cabecera(titulo)}
    <main class="wrap">${selectorProgreso(actual)}${selectorRango()}${cuerpo}</main>
    ${fab()}${nav('progreso')}`;
  return { html, bind() { bindRango(); bindSelector(); bindCombo(); bindSemanaGrupos(); } };
}

/* ---------- Comparativa con la población española ---------- */
/** Perfil (se guarda solo en este móvil): { activo, sexo: 'h' | 'm', nacimiento: año, altura: cm } */
const perfil = () => leerLocal('perfil', null) || {};
const perfilCompleto = p => !!(p.sexo && p.nacimiento);
const comparaActiva = () => { const p = perfil(); return !!p.activo && perfilCompleto(p); };
const edadDe = p => new Date().getFullYear() - p.nacimiento;   // aproximada: por año de nacimiento
const ART = { h: 'los', m: 'las' };
const SEXO = { h: { pl: 'hombres', otro: 'm', color: 'var(--c1)' }, m: { pl: 'mujeres', otro: 'h', color: 'var(--c5)' } };

/** IMC de la población adulta por sexo y edad. INE, Encuesta Europea de Salud en España 2020 (tabla 48000).
 * % de [peso insuficiente (<18,5), normopeso (18,5–25), sobrepeso (25–30), obesidad (≥30)] */
const IMC_INE = {
  h: { '18-24': [3.26, 68.85, 23.32, 4.57], '25-34': [1.22, 53.8, 35.51, 9.47], '35-44': [0.38, 39.12, 44.7, 15.8], '45-54': [0.16, 31.65, 49.3, 18.89],
    '55-64': [0.62, 26.16, 49.99, 23.22], '65-74': [0.49, 25.14, 51.93, 22.44], '75-84': [0.7, 26.38, 55.46, 17.46], '85+': [2.66, 36.81, 47.81, 12.72], todos: [0.84, 37.76, 44.9, 16.5] },
  m: { '18-24': [8.87, 69.52, 16.96, 4.65], '25-34': [6.4, 63.44, 19.9, 10.25], '35-44': [3.34, 57.79, 25.73, 13.14], '45-54': [1.58, 52.42, 30.74, 15.26],
    '55-64': [2.43, 42.21, 36.76, 18.6], '65-74': [0.98, 35.82, 41.34, 21.86], '75-84': [1.59, 33.5, 41.44, 23.47], '85+': [3.34, 40.16, 36.05, 20.45], todos: [3.28, 50.63, 30.56, 15.54] },
  a: { todos: [2.08, 44.28, 37.63, 16.01] },
};
const CATS_IMC = ['Peso insuficiente', 'Normopeso', 'Sobrepeso', 'Obesidad'];
const grupoIMC = edad => edad < 25 ? '18-24' : edad >= 85 ? '85+' : (() => { const d = Math.floor((edad - 5) / 10) * 10 + 5; return `${d}-${d + 9}`; })();
const categoriaIMC = imc => (imc < 18.5 ? 0 : imc < 25 ? 1 : imc < 30 ? 2 : 3);
/** Curva acumulada del IMC a partir de los 4 tramos del INE (reparto uniforme dentro de cada tramo; los extremos se fijan en 15 y 40) */
const nodosIMC = r => [[15, 0], [18.5, r[0]], [25, r[0] + r[1]], [30, r[0] + r[1] + r[2]], [40, 100]];
function interpola(nodos, x) {
  if (x <= nodos[0][0]) return nodos[0][1];
  for (let i = 1; i < nodos.length; i++) if (x <= nodos[i][0]) {
    const [x0, y0] = nodos[i - 1], [x1, y1] = nodos[i];
    return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return nodos.at(-1)[1];
}
const pctIMC = (imc, r) => interpola(nodosIMC(r), imc);
const imcEnPct = (pct, r) => interpola(nodosIMC(r).map(([a, b]) => [b, a]), pct);

/** % de personas sedentarias en su tiempo libre. INE, EESE 2020 (tabla 48054) */
const SEDENTARIOS = { h: { '15-24': 17.91, '25-64': 32.63, '65+': 39.98, todos: 32.27 }, m: { '15-24': 31.89, '25-64': 37.49, '65+': 51.76, todos: 40.34 }, a: { todos: 36.41 } };
const grupoSed = edad => (edad < 25 ? '15-24' : edad < 65 ? '25-64' : '65+');

/** Estatura media aproximada según año de nacimiento: NCD-RisC (jóvenes en 2019: 176 y 162 cm) y la evolución por generaciones del CSIC */
const ALTURA = { h: [[1930, 165], [1950, 170], [1970, 174], [1985, 176], [2005, 176]], m: [[1930, 156], [1950, 159.5], [1970, 162], [1985, 162.5], [2005, 162.5]] };
const DT_ALTURA = { h: 7, m: 6.5 };   // desviación típica habitual en adultos
const alturaMedia = (s, nac) => interpola(ALTURA[s], nac);
/** Normal acumulada (aproximación de Abramowitz y Stegun) */
function normal(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}
const pctAltura = (cm, s, nac) => 100 * normal((cm - alturaMedia(s, nac)) / DT_ALTURA[s]);
const fmtPct = n => `${NF.format(Math.round(n))} %`;
/** "el 61 %", con tope en 1 y 99 para no prometer extremos */
const elPct = n => `el ${n < 1 ? 'menos del 1 %' : n > 99 ? 'más del 99 %' : fmtPct(n)}`.replace('el menos', 'menos').replace('el más', 'más');

/** Estándares orientativos de fuerza (1RM ÷ peso corporal) de gimnasio, por sexo. No son datos oficiales: el INE no mide la fuerza. */
const NIVELES = ['Sin entrenar', 'Principiante', 'Intermedio', 'Avanzado', 'Élite'];
const LEVANTAMIENTOS = {
  banca: { nombre: 'Press de banca', re: /banca|bench/i, excl: /mancuerna|inclinad|declinad|m[aá]quina|cerrad/i, h: [0.5, 0.75, 1, 1.5, 2], m: [0.25, 0.5, 0.75, 1, 1.5] },
  sentadilla: { nombre: 'Sentadilla', re: /sentadilla|squat/i, excl: /b[uú]lgara|goblet|split|zancada|hack|sissy|m[aá]quina|mancuerna|frontal/i, h: [0.75, 1.25, 1.5, 2.25, 2.75], m: [0.5, 0.75, 1.25, 1.5, 2] },
  muerto: { nombre: 'Peso muerto', re: /peso muerto|deadlift/i, excl: /rumano|romanian|r[ií]gid|stiff|una pierna|mancuerna/i, h: [1, 1.5, 2, 2.5, 3], m: [0.5, 1, 1.25, 1.75, 2.5] },
  militar: { nombre: 'Press militar', re: /militar|overhead|\bohp\b/i, excl: /mancuerna|m[aá]quina|sentado/i, h: [0.35, 0.55, 0.75, 1, 1.35], m: [0.2, 0.35, 0.5, 0.75, 1] },
  remo: { nombre: 'Remo con barra', re: /remo con barra|barbell row|pendlay/i, excl: /mancuerna|m[aá]quina/i, h: [0.5, 0.75, 1, 1.5, 1.75], m: [0.25, 0.4, 0.65, 0.9, 1.2] },
};
/** Con qué levantamiento se compara cada ejercicio: lo eliges tú (se guarda en este móvil) o se adivina por el nombre */
const levantamientoAuto = ej => Object.keys(LEVANTAMIENTOS).find(k => LEVANTAMIENTOS[k].re.test(ej.nombre) && !LEVANTAMIENTOS[k].excl.test(ej.nombre)) || null;
const claveComparar = ej => { const m = leerLocal('compararCon', {}) || {}; return ej.id in m ? (m[ej.id] || null) : levantamientoAuto(ej); };
const levantamientoDe = ej => LEVANTAMIENTOS[claveComparar(ej)] || null;
/** Kilos de cada nivel para un sexo, peso corporal y edad. La fuerza crece menos que el peso (exponente 2/3) y baja ~1 % al año a partir de los 35. */
function nivelesKg(lev, s, pc, edad) {
  const ref = s === 'h' ? 80 : 62;
  const fEdad = edad < 18 ? 0.9 : edad <= 35 ? 1 : Math.max(0.55, 1 - 0.01 * (edad - 35));
  return lev[s].map(r => Math.round(r * ref * (pc / ref) ** (2 / 3) * fEdad / 2.5) * 2.5);
}
function textoNivel(kg, nv) {
  if (kg < nv[0]) return 'por debajo de alguien sin entrenar';
  if (kg >= nv[4]) return 'nivel élite';
  const i = nv.findLastIndex(v => kg >= v);
  return `entre ${NIVELES[i].toLowerCase()} y ${NIVELES[i + 1].toLowerCase()}`;
}
/** Mejor 1RM estimado de un ejercicio en los últimos 6 meses */
function mejorRMReciente(ej) {
  const desde = masDias(hoyISO(), -182);
  let mejor = null;
  for (const e of entrenosDe(ej.id)) if (e.fecha >= desde) { const rm = metricas(e).rm; if (rm > 0 && (!mejor || rm > mejor.rm)) mejor = { rm, fecha: e.fecha }; }
  return mejor;
}

/** Líneas de referencia (de puntos) para la gráfica del peso corporal */
function refsPeso() {
  const p = perfil();
  if (!comparaActiva() || !p.altura) return [];
  const h2 = (p.altura / 100) ** 2, r = IMC_INE[p.sexo][grupoIMC(edadDe(p))];
  return [{ y: Math.round(imcEnPct(50, r) * h2 * 10) / 10, nombre: `Mediana ${SEXO[p.sexo].pl} ${grupoIMC(edadDe(p))}` },
    { y: Math.round(25 * h2 * 10) / 10, nombre: 'Tope normopeso' }];
}
/** Líneas de referencia para la gráfica de 1RM de un ejercicio reconocido */
function refsFuerza(ej) {
  const p = perfil(), lev = levantamientoDe(ej), pc = pesos().at(-1);
  if (!comparaActiva() || !lev || !pc) return [];
  return nivelesKg(lev, p.sexo, pc.kg, edadDe(p)).map((y, i) => ({ y, nombre: NIVELES[i] }));
}

/** Curvas de estatura de hombres y mujeres de tu generación (de puntos) y tu estatura (línea continua) */
function graficoEstatura(p) {
  const W = 340, H = 170, L = 12, R = 12, T = 22, B = 24, x0 = 140, x1 = 205;
  const sx = v => L + (v - x0) / (x1 - x0) * (W - L - R);
  const gs = ['h', 'm'].map(s => ({ s, mu: alturaMedia(s, p.nacimiento), dt: DT_ALTURA[s], color: SEXO[s].color }));
  const maxD = Math.max(...gs.map(g => 1 / g.dt));
  const sy = d => H - B - d / maxD * (H - T - B);
  const curva = g => { let d = ''; for (let v = x0; v <= x1; v += 1) d += `${v === x0 ? 'M' : 'L'}${sx(v).toFixed(1)},${sy(Math.exp(-((v - g.mu) ** 2) / (2 * g.dt ** 2)) / g.dt).toFixed(1)}`; return d; };
  const tu = p.altura;
  return `<div class="grafico"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Estatura: tú frente a hombres y mujeres de tu generación">
    <line class="baseline" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>
    ${[150, 160, 170, 180, 190, 200].map(v => `<text class="eje" x="${sx(v)}" y="${H - 8}" text-anchor="middle">${v}</text>`).join('')}
    <text class="eje" x="${W - R}" y="${H - B - 4}" text-anchor="end">cm</text>
    <line class="cruz" y1="${T}" y2="${H - B}" x1="0" x2="0" visibility="hidden"/>
    ${gs.map(g => `<path class="linea puntos" d="${curva(g)}" style="stroke:${g.color}"/>
      ${tu && Math.abs(sx(g.mu) - sx(tu)) < 24 ? '' : `<text class="ref-txt" x="${sx(g.mu)}" y="${sy(1 / g.dt) - 6}" text-anchor="middle">${NF1.format(g.mu)}</text>`}`).join('')}
    ${tu ? `<line class="tu" x1="${sx(tu)}" x2="${sx(tu)}" y1="${T - 4}" y2="${H - B}"/>
      <text class="tu-txt" x="${sx(tu)}" y="${T - 8}" text-anchor="${sx(tu) > W - 50 ? 'end' : sx(tu) < 50 ? 'start' : 'middle'}">Tú · ${fmtN(tu)}</text>` : ''}
    ${gs.map(g => `<rect class="hit" x="${sx(g.mu - 8)}" y="${T}" width="${sx(g.mu + 8) - sx(g.mu - 8)}" height="${H - T - B}" data-cx="${sx(g.mu)}" data-cy="${sy(1 / g.dt)}"
      data-tip="${esc(`${mayus(SEXO[g.s].pl)} de tu generación\nMedia: ${NF1.format(g.mu)} cm${tu ? `\nTu estatura supera a ${elPct(pctAltura(tu, g.s, p.nacimiento))}` : ''}`)}"/>`).join('')}
  </svg><div class="tip" hidden></div></div>
  <div class="leyenda" style="margin:6px 4px 0"><span><i class="raya-puntos" style="--cat:var(--c1)"></i>Hombres</span><span><i class="raya-puntos" style="--cat:var(--c5)"></i>Mujeres</span><span><i class="raya-tu"></i>Tú</span></div>`;
}

/** Barras 100 % apiladas por tramos de IMC, con una marca donde caes tú en cada grupo */
function graficoIMC(filas, imc) {
  const W = 340, L = 4, R = 4, fila = 44, T = 6, H = T + filas.length * fila;
  const sx = v => L + v / 100 * (W - L - R);
  const tonos = ['var(--muted)', 'var(--c3)', 'var(--c4)', 'var(--c8)'];
  return `<div class="grafico"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Reparto del IMC por grupos y dónde estás tú">
    ${filas.map((f, k) => {
      const y = T + k * fila + 16;
      let acc = 0;
      const segs = f.r.map((v, i) => { const x = sx(acc); acc += v; return `<rect x="${x}" y="${y}" width="${Math.max(0, sx(acc) - x - 2)}" height="14" rx="3" style="fill:${tonos[i]}"/>`; }).join('');
      const pct = imc ? pctIMC(imc, f.r) : null;
      return `<text class="eje fila-txt" x="${L}" y="${y - 6}">${esc(f.nombre)}</text>${segs}
        ${pct != null ? `<line class="tu" x1="${sx(pct)}" x2="${sx(pct)}" y1="${y - 3}" y2="${y + 17}"/>` : ''}
        <rect class="hit" x="${L}" y="${y - 14}" width="${W - L - R}" height="32" data-cx="${pct != null ? sx(pct) : W / 2}" data-cy="${y}"
          data-tip="${esc(`${f.nombre}\n${f.r.map((v, i) => `${CATS_IMC[i]}: ${NF1.format(v)} %`).join('\n')}${pct != null ? `\nTu IMC es mayor que el de ${elPct(pct)}` : ''}`)}"/>`;
    }).join('')}
  </svg><div class="tip" hidden></div></div>
  <div class="leyenda" style="margin:6px 4px 0">${CATS_IMC.map((c, i) => `<span><i class="punto" style="--cat:${tonos[i]}"></i>${c}</span>`).join('')}${imc ? '<span><i class="raya-tu"></i>Tú</span>' : ''}</div>`;
}

/** Fuerza: niveles de tu sexo y del otro (de puntos) y tu 1RM (línea continua) */
function graficoFuerza(nvTu, nvOtro, sTu, rm) {
  const W = 340, H = 118, L = 12, R = 14, T = 20, B = 22;
  const max = Math.max(rm, nvTu[4], nvOtro[4]) * 1.05;
  const { ticks, hi } = escala(0, max);
  const sx = v => L + v / hi * (W - L - R);
  const filas = [{ s: sTu, nv: nvTu, y: T + 22 }, { s: SEXO[sTu].otro, nv: nvOtro, y: T + 56 }];
  return `<div class="grafico"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Tu 1RM frente a los niveles de fuerza de hombres y mujeres">
    ${ticks.map(v => `<line class="grid" x1="${sx(v)}" x2="${sx(v)}" y1="${T}" y2="${H - B}"/><text class="eje" x="${sx(v)}" y="${H - 7}" text-anchor="middle">${fmtEje(v)}</text>`).join('')}
    <line class="cruz" y1="${T}" y2="${H - B}" x1="0" x2="0" visibility="hidden"/>
    ${filas.map(f => `<text class="eje fila-txt" x="${L}" y="${f.y - 9}">${mayus(SEXO[f.s].pl)} de tu peso y edad</text>
      <line class="linea puntos" x1="${sx(f.nv[0])}" x2="${sx(f.nv[4])}" y1="${f.y}" y2="${f.y}" style="stroke:${SEXO[f.s].color}"/>
      ${f.nv.map((v, i) => `<circle class="nivel" cx="${sx(v)}" cy="${f.y}" r="4.5" style="stroke:${SEXO[f.s].color}"/>
        <rect class="hit" x="${sx(v) - 10}" y="${f.y - 10}" width="20" height="20" data-cx="${sx(v)}" data-cy="${f.y}" data-tip="${esc(`${mayus(SEXO[f.s].pl)} · ${NIVELES[i]}\n${fmtKg(v)}`)}"/>`).join('')}`).join('')}
    <line class="tu" x1="${sx(rm)}" x2="${sx(rm)}" y1="${T - 2}" y2="${H - B}"/>
    <text class="tu-txt" x="${sx(rm)}" y="${T - 6}" text-anchor="${sx(rm) > W - 60 ? 'end' : 'middle'}">Tú · ${fmtKg(medioKg(rm))}</text>
  </svg><div class="tip" hidden></div></div>
  <div class="leyenda" style="margin:6px 4px 0"><span>1RM en kg. Puntos, de izquierda a derecha: ${NIVELES.join(' · ').toLowerCase()}</span></div>`;
}

function formPerfil(p) {
  return `<form id="f-perfil" class="card pad" novalidate style="display:grid;gap:12px">
    <label class="interruptor"><input type="checkbox" name="activo" ${p.activo ? 'checked' : ''}>
      <span><b>Comparar con la población española</b><br><small>Muestra estas comparativas y añade líneas de puntos de referencia en las gráficas de peso y de 1RM.</small></span></label>
    <fieldset class="campo" style="border:0;padding:0;margin:0"><legend>Sexo</legend>
      <div class="chips" id="sexo">${[['h', 'Hombre'], ['m', 'Mujer']].map(([v, t]) => `<button type="button" class="chip ${p.sexo === v ? 'on' : ''}" data-sexo="${v}">${t}</button>`).join('')}</div></fieldset>
    <div class="fila2">
      <label class="campo"><span>Año de nacimiento</span><input name="nacimiento" inputmode="numeric" placeholder="1990" value="${p.nacimiento || ''}" autocomplete="off"></label>
      <label class="campo"><span>Estatura (cm)</span><input name="altura" inputmode="numeric" placeholder="175" value="${p.altura || ''}" autocomplete="off"></label>
    </div>
    <p class="err" id="err-perfil" hidden></p>
    <button class="btn primario ancho" type="submit">Guardar</button>
    <p class="nota" style="padding:0">Se guarda solo en este móvil. El peso se toma de tu último registro en «Peso».</p>
  </form>`;
}
function bindPerfil(alGuardar) {
  const f = $('#f-perfil');
  if (!f) return;
  let sexo = perfil().sexo;
  $('#sexo').onclick = ev => { const b = ev.target.closest('[data-sexo]'); if (!b) return; sexo = b.dataset.sexo; $$('#sexo .chip').forEach(c => c.classList.toggle('on', c === b)); };
  f.onsubmit = ev => {
    ev.preventDefault();
    const err = $('#err-perfil'); err.hidden = true;
    const nac = Math.round(aNum(f.nacimiento.value)), alt = Math.round(aNum(f.altura.value)), anio = new Date().getFullYear();
    const fallo = m => { err.textContent = m; err.hidden = false; };
    if (f.activo.checked && !sexo) return fallo('Elige el sexo para poder comparar.');
    if (f.nacimiento.value.trim() && !(nac >= anio - 100 && nac <= anio - 14)) return fallo('Escribe un año de nacimiento válido (p. ej. 1990).');
    if (f.activo.checked && !nac) return fallo('Escribe tu año de nacimiento para poder comparar.');
    if (f.altura.value.trim() && !(alt >= 120 && alt <= 230)) return fallo('Escribe la estatura en centímetros (p. ej. 175).');
    guardarLocal('perfil', { activo: f.activo.checked, sexo, nacimiento: nac || null, altura: alt || null });
    toast(f.activo.checked ? 'Comparación activada' : 'Guardado (comparación desactivada)');
    alGuardar();
  };
}

function vistaComparativa() {
  const p = perfil();
  const ultimo = pesos().at(-1);
  let cuerpo = '';
  if (comparaActiva()) {
    const edad = edadDe(p), gI = grupoIMC(edad), gS = grupoSed(edad), sx = SEXO[p.sexo], otro = SEXO[sx.otro];
    // Estatura
    cuerpo += `<h2 class="sec">Estatura</h2>`;
    if (p.altura) {
      const mu = alturaMedia(p.sexo, p.nacimiento), pc = pctAltura(p.altura, p.sexo, p.nacimiento), pcO = pctAltura(p.altura, sx.otro, p.nacimiento);
      const dif = p.altura - mu;
      cuerpo += `<div class="tiles dos">${tile('Tú', `${fmtN(p.altura)} cm`, Math.abs(dif) < 1.5 ? 'en la media' : `${NF1.format(Math.abs(dif))} cm ${dif > 0 ? 'sobre' : 'bajo'} la media`)}
        ${tile(`Media ${sx.pl}`, `${NF1.format(mu)} cm`, `de tu generación`)}</div>
        <div class="card chart-card" style="margin-top:12px">
          <p class="desc">Tu estatura supera a <b>${elPct(pc)}</b> de ${ART[p.sexo]} ${sx.pl} de tu generación y a <b>${elPct(pcO)}</b> de ${ART[sx.otro]} ${otro.pl}.</p>
          ${graficoEstatura(p)}
        </div>`;
    } else cuerpo += `<div class="card pad nota">Escribe tu estatura arriba para compararla.</div>`;
    // Peso e IMC
    cuerpo += `<h2 class="sec">Peso e IMC</h2>`;
    const filasIMC = [
      { nombre: `${mayus(sx.pl)} de ${gI} años (tu grupo)`, r: IMC_INE[p.sexo][gI] },
      { nombre: `${mayus(otro.pl)} de ${gI} años`, r: IMC_INE[sx.otro][gI] },
      { nombre: `${mayus(sx.pl)}, todas las edades`, r: IMC_INE[p.sexo].todos },
      { nombre: `${mayus(otro.pl)}, todas las edades`, r: IMC_INE[sx.otro].todos },
      { nombre: 'Toda España (18 años o más)', r: IMC_INE.a.todos },
    ];
    if (p.altura && ultimo) {
      const h2 = (p.altura / 100) ** 2, imc = ultimo.kg / h2, r = IMC_INE[p.sexo][gI];
      const tipico = imcEnPct(50, r) * h2;
      cuerpo += `<div class="tiles dos">${tile('Tu IMC', NF1.format(imc), CATS_IMC[categoriaIMC(imc)].toLowerCase())}
          ${tile('Peso típico', fmtKg(Math.round(tipico)), `${sx.pl} de ${gI} y tu estatura`)}</div>
        <div class="card chart-card" style="margin-top:12px">
          <p class="desc">Con ${fmtKg(ultimo.kg)} tu IMC es mayor que el de <b>${elPct(pctIMC(imc, r))}</b> de ${ART[p.sexo]} ${sx.pl} de ${gI} años. Normopeso para tu estatura: de ${fmtKg(Math.round(18.5 * h2))} a ${fmtKg(Math.round(25 * h2))}.</p>
          ${graficoIMC(filasIMC, imc)}
        </div>`;
    } else cuerpo += `<div class="card chart-card"><p class="desc">${!p.altura ? 'Escribe tu estatura' : 'Apunta tu peso en «Peso»'} para ver dónde quedas. Así se reparte la población:</p>${graficoIMC(filasIMC, null)}</div>`;
    cuerpo += `<p class="nota" style="padding:6px 4px 0">El INE no publica el IMC separando a quien hace deporte de quien no, así que aquí no se puede distinguir. El IMC tampoco separa músculo de grasa: con mucha masa muscular puede salir «sobrepeso» sin serlo.</p>`;
    // Actividad
    const desde = masDias(hoyISO(), -27);
    const diasEntreno = new Set(entrenos().filter(e => e.fecha >= desde).map(e => e.fecha)).size;
    const porSemana = diasEntreno / 4;
    const sedTu = SEDENTARIOS[p.sexo][gS];
    const filasSed = [
      { nombre: `${mayus(sx.pl)} ${gS}`, v: sedTu, color: sx.color },
      { nombre: `${mayus(otro.pl)} ${gS}`, v: SEDENTARIOS[sx.otro][gS], color: otro.color },
      { nombre: `${mayus(sx.pl)}, todos`, v: SEDENTARIOS[p.sexo].todos, color: sx.color },
      { nombre: `${mayus(otro.pl)}, ${sx.otro === 'm' ? 'todas' : 'todos'}`, v: SEDENTARIOS[sx.otro].todos, color: otro.color },
      { nombre: 'Toda España', v: SEDENTARIOS.a.todos, color: 'var(--muted)' },
    ];
    cuerpo += `<h2 class="sec">Actividad física</h2>
      <div class="tiles dos">${tile('Tú', `${NF1.format(porSemana)} días/sem`, 'últimas 4 semanas')}${tile('Sedentarios', fmtPct(sedTu), `${sx.pl} de ${gS} años`)}</div>
      <div class="card chart-card" style="margin-top:12px">
        <p class="desc">${diasEntreno ? `Entrenando estás en el <b>${fmtPct(100 - sedTu)}</b> de ${sx.pl} de ${gS} años que hace algo de actividad física en su tiempo libre.` : 'En las últimas 4 semanas no has registrado entrenos.'} Porcentaje de personas sedentarias en su tiempo libre:</p>
        <div class="hbars-pct">${filasSed.map(i => `<div class="hbar" style="--cat:${i.color}"><span class="nom"><i class="punto"></i>${esc(i.nombre)}</span>
          <span class="pista"><span class="relleno" style="display:block;width:${i.v}%"></span></span><span class="v">${fmtPct(i.v)}</span></div>`).join('')}</div>
      </div>`;
    // Fuerza
    const conDatos = vivos('ejercicios').map(ej => ({ ej, lev: levantamientoDe(ej), mejor: mejorRMReciente(ej) })).filter(x => x.mejor)
      .sort((a, b) => !!b.lev - !!a.lev || b.mejor.rm - a.mejor.rm);
    const ejs = conDatos.filter(x => x.lev);
    cuerpo += `<h2 class="sec">Fuerza</h2>
      <div class="card pad comparar-con">
        <p class="nota" style="padding:0 0 6px">Elige con qué levantamiento se compara cada uno de tus ejercicios (p. ej. tu máquina de pecho con el press de banca).</p>
        ${conDatos.length ? conDatos.map(({ ej }) => `<label class="fila-comp"><span>${esc(nomEj(ej))}</span>
          <select data-comparar="${ej.id}"><option value="">No comparar</option>${Object.entries(LEVANTAMIENTOS).map(([k, l]) => `<option value="${k}" ${claveComparar(ej) === k ? 'selected' : ''}>${l.nombre}</option>`).join('')}</select></label>`).join('')
          : '<p class="nota" style="padding:0">Registra algún ejercicio con peso para compararlo.</p>'}
      </div>`;
    if (!ultimo) cuerpo += `<div class="card pad nota">Apunta tu peso en «Peso» para comparar tu fuerza con la de gente de tu peso.</div>`;
    else cuerpo += ejs.map(({ ej, lev, mejor }) => {
      const nv = nivelesKg(lev, p.sexo, ultimo.kg, edad), nvO = nivelesKg(lev, sx.otro, ultimo.kg, edad);
      const masQue = Math.round((mejor.rm / nv[0] - 1) * 100);
      return `<div class="card chart-card">
        <h3>${esc(nomEj(ej))}${claveComparar(ej) === levantamientoAuto(ej) ? '' : ` <small class="como">como ${lev.nombre.toLowerCase()}</small>`}</h3>
        ${claveComparar(ej) === levantamientoAuto(ej) ? '' : `<p class="desc">Ojo: los niveles son de ${lev.nombre.toLowerCase()} con barra. En máquina, poleas o mancuernas los kilos no equivalen exactamente: tómalo como referencia aproximada.</p>`}
        <p class="desc">1RM estimado ${fmtKg(medioKg(mejor.rm))} (${fechaCorta(mejor.fecha, true)}): <b>${textoNivel(mejor.rm, nv)}</b> para ${sx.pl} de tu peso y edad; ${textoNivel(mejor.rm, nvO)} para ${otro.pl}.
          ${masQue > 0 ? `Levantas un ${fmtPct(masQue)} más que alguien de tu sexo, peso y edad sin entrenar (${fmtKg(nv[0])}).` : ''}</p>
        ${graficoFuerza(nv, nvO, p.sexo, mejor.rm)}
        ${tablaDatos(['Nivel', mayus(sx.pl), mayus(otro.pl)], NIVELES.map((n, i) => [n, fmtKg(nv[i]), fmtKg(nvO[i])]))}
      </div>`;
    }).join('');
    cuerpo += `<p class="nota" style="padding:6px 4px 0">Fuentes: IMC y sedentarismo, INE · Encuesta Europea de Salud en España 2020. Estatura, NCD-RisC (2019) y estudios del CSIC por generaciones (aproximada). Fuerza: estándares orientativos de gimnasio según sexo y peso corporal, ajustados por edad; no son datos oficiales (nadie mide la fuerza de la población española).</p>`;
  } else if (p.activo) cuerpo = `<div class="card pad nota">Completa el sexo y el año de nacimiento para ver la comparativa.</div>`;
  else cuerpo = `<div class="card pad nota">Activa la comparación para ver cómo estás frente a la población española en estatura, peso, actividad y fuerza.</div>`;
  const html = `
    ${cabecera('Tú frente a España', { atras: '#/peso' })}
    <main class="wrap">
      <details class="perfil" ${comparaActiva() ? '' : 'open'}><summary>Tus datos${comparaActiva() ? ` · ${p.sexo === 'h' ? 'hombre' : 'mujer'}, ${edadDe(p)} años${p.altura ? `, ${p.altura} cm` : ''}` : ''}</summary>${formPerfil(p)}</details>
      ${cuerpo}
    </main>
    ${nav('peso')}`;
  return { html, formulario: true, bind() {
    bindPerfil(render);
    $$('[data-comparar]').forEach(sel => sel.onchange = () => {
      const m = leerLocal('compararCon', {}) || {};
      m[sel.dataset.comparar] = sel.value;
      guardarLocal('compararCon', m);
      const y = scrollY; render(); scrollTo(0, y);
    });
  } };
}
const enlaceComparativa = () => `<a class="card fila enlace-comp" href="#/comparativa"><span class="ico-comp">${I.progreso}</span>
  <div class="cuerpo"><div class="tit">Tú frente a España</div><div class="sub">${comparaActiva() ? 'Estatura, IMC, actividad y fuerza comparadas' : 'Compara tu estatura, peso y fuerza con la población'}</div></div><span class="der">›</span></a>`;

/* ---------- Peso corporal ---------- */
function vistaPeso() {
  const r = rangoProgreso(P.rango);
  const todos = pesos();
  const lista = enRango(todos, r.desde, r.hasta);
  const ultimo = todos.at(-1);
  const hace30 = ultimo ? todos.filter(p => p.fecha <= masDias(ultimo.fecha, -30)).at(-1) : null;
  const dif = ultimo && hace30 ? Math.round((ultimo.kg - hace30.kg) * 10) / 10 : null;
  const kgs = lista.map(p => p.kg);
  const html = `
    ${cabecera('Peso corporal')}
    <main class="wrap">
      <form id="f" class="card pad" novalidate style="gap:12px">
        <div class="fila2">
          <label class="campo"><span>Fecha</span><input type="date" name="fecha" value="${hoyISO()}"></label>
          <label class="campo"><span>Peso (kg)</span><input name="kg" inputmode="decimal" placeholder="${ultimo ? aInputNum(ultimo.kg) : '75,0'}" autocomplete="off"></label>
        </div>
        <p class="err" id="err" hidden></p>
        <button class="btn primario ancho" type="submit">Guardar peso</button>
      </form>
      <div class="tiles dos" style="margin-top:12px">
        ${tile('Actual', ultimo ? fmtKg(ultimo.kg) : '—', ultimo ? haceDias(ultimo.fecha) : '')}
        ${tile('Últimos 30 días', dif == null ? '—' : `${dif > 0 ? '+' : ''}${fmtKg(dif)}`)}
        ${kgs.length ? tile('Mínimo', fmtKg(Math.min(...kgs))) + tile('Máximo', fmtKg(Math.max(...kgs))) : ''}
      </div>
      <div class="card chart-card" style="margin-top:12px">
        <h3>Evolución del peso</h3>
        ${selectorRango()}
        ${graficoLinea({ puntos: lista.map(p => ({ x: p.fecha, y: p.kg })), color: 'var(--c1)', fmtY: fmtKg, nombre: 'Peso corporal', refs: refsPeso() })}
        ${refsPeso().length ? '<p class="nota" style="padding:6px 4px 0">Líneas de puntos: peso mediano de tu grupo (INE) para tu estatura y el tope del normopeso (IMC 25).</p>' : ''}
      </div>
      ${enlaceComparativa()}
      <h2 class="sec">Registros</h2>
      <div class="card">${todos.length ? todos.slice().reverse().map((p, i, arr) => {
        const prev = arr[i + 1];
        const d = prev ? Math.round((p.kg - prev.kg) * 10) / 10 : null;
        return `<div class="fila"><div class="cuerpo"><div class="tit">${fmtKg(p.kg)}${pendiente('pesos', p.id) ? '<span class="pend"></span>' : ''}</div>
          <div class="sub">${mayus(fechaLarga(p.fecha))}</div></div>
          <div class="der" style="font-weight:500;color:var(--text2)">${d == null || d === 0 ? '' : `${d > 0 ? '+' : ''}${fmtN(d)}`}</div>
          <button class="icon-btn" type="button" data-borrar="${p.id}" aria-label="Borrar">${I.x}</button></div>`;
      }).join('') : '<div class="vacio">Apunta tu peso para ver cómo evoluciona.</div>'}</div>
    </main>
    ${nav('peso')}`;
  return {
    html,
    bind() {
      bindRango();
      const f = $('#f');
      f.onsubmit = ev => {
        ev.preventDefault();
        const kg = aNum(f.kg.value), fecha = f.fecha.value;
        const err = $('#err');
        if (!fecha) { err.textContent = 'Elige una fecha.'; err.hidden = false; return; }
        if (!kg || kg < 20 || kg > 400) { err.textContent = 'Escribe un peso válido (p. ej. 74,5).'; err.hidden = false; return; }
        const existente = pesos().find(p => p.fecha === fecha);
        marcar('pesos', existente ? { ...existente, kg } : { id: uid(), fecha, kg, creado: ahora(), borrado: false });
        toast(existente ? 'Peso de ese día actualizado' : 'Peso guardado');
        render();
      };
      $$('[data-borrar]').forEach(b => b.onclick = () => {
        const p = S.pesos[b.dataset.borrar];
        if (confirm(`¿Borrar el registro de ${fmtKg(p.kg)} del ${fechaCorta(p.fecha, true)}?`)) { marcar('pesos', { ...p, borrado: true }); render(); }
      });
    },
  };
}

/* ---------- Ejercicios y categorías ---------- */
/** Apartados plegados en Ejercicios (en este móvil): 'rutinas' y los ids de categoría ('sin' = sin categoría) */
const plegEj = () => new Set(leerLocal('plegEj', []) || []);
/** Cabecera de un apartado que se pliega: flecha + título (+ cuántos) y, a la derecha, un enlace */
const cabPlegable = (clave, titulo, n, derecha = '') => `<h2 class="sec sec-pleg"><button type="button" class="pleg-btn" data-pleg="${clave}" aria-expanded="${!plegEj().has(clave)}">
    <span class="flecha">${I.der}</span>${titulo}<small>${n}</small></button>${derecha}</h2>`;
function vistaEjercicios() {
  const cats = categorias();
  const sinCat = vivos('ejercicios').filter(x => !S.categorias[x.categoriaId] || S.categorias[x.categoriaId].borrado);
  const pl = plegEj();
  const bloque = (c, ejs) => `<section class="pleg ${pl.has(c.id || 'sin') ? 'plegado' : ''}" data-sec="${c.id || 'sin'}">
    ${cabPlegable(c.id || 'sin', `<span style="display:inline-flex;align-items:center;gap:8px;--cat:${colorCat(c)}"><i class="punto"></i>${esc(c.nombre)}</span>`, ejs.length, c.id ? `<a href="#/categoria/${c.id}">Editar</a>` : '')}
    <div class="card pleg-cuerpo">${ejs.length ? ejs.map(x => {
      const est = records().porEj[x.id];
      return `<div class="fila" data-id="${x.id}" style="--cat:${colorCat(c)}">
        <a class="cuerpo" href="#/progreso/e/${x.id}"><div class="tit">${esc(nomCorto(x))}</div><div class="sub">${est ? `${est.n} sesiones · ${est.mejor.pesoMax ? 'máx. ' + fmtKg(est.mejor.pesoMax) : fmtN(est.mejor.repsMax) + ' reps'}` : 'Sin registros'}</div></a>
        <a class="btn peq" href="#/ejercicio/${x.id}">Editar</a></div>`;
    }).join('') : '<div class="vacio" style="padding:16px">Sin ejercicios</div>'}</div></section>`;
  const html = `
    ${cabecera('Ejercicios')}
    <main class="wrap">
      <div class="fila-pleg"><span class="nota">Mantén pulsado para cambiar el orden</span><button type="button" class="enlace-btn" id="pleg-todo">Plegar todo</button></div>
      <section class="pleg ${pl.has('rutinas') ? 'plegado' : ''}" data-sec="rutinas">
      ${cabPlegable('rutinas', 'Rutinas', rutinas().length, '<a href="#/rutina-editar/nueva">+ Nueva rutina</a>')}
      <div class="pleg-cuerpo">
      <a class="card fila enlace-plan" href="#/plan">${I.lista}<div class="cuerpo"><div class="tit">Plan semanal</div><div class="sub">${plan().map((r, i) => `${DIAS_SEM[i].slice(0, 1)}: ${r ? esc(r.nombre) : 'descanso'}`).join(' · ')}</div></div></a>
      <div class="card" id="lista-rutinas">${rutinas().length ? rutinas().map(r => `<div class="fila" data-id="${r.id}">
        <a class="cuerpo" href="#/rutina-editar/${r.id}"><div class="tit">${esc(r.nombre)}</div>
          <div class="sub">${esc(r.ejercicios.filter(id => S.ejercicios[id] && !S.ejercicios[id].borrado).map(id => nomEj(ejercicio(id))).join(' · '))}</div></a>
        <a class="btn peq primario" href="#/rutina/${r.id}">Empezar</a></div>`).join('')
        : '<div class="vacio" style="padding:16px">Crea rutinas como «Día de pecho» para cargar sus ejercicios de golpe.</div>'}</div>
      </div></section>
      <h2 class="sec">Ejercicios y categorías</h2>
      <div class="fila2"><a class="btn" href="#/ejercicio/nuevo">${I.mas} Ejercicio</a><a class="btn" href="#/categoria/nueva">${I.mas} Categoría</a></div>
      ${cats.map(c => bloque(c, ejercicios(c.id))).join('')}
      ${sinCat.length ? bloque({ id: '', nombre: 'Sin categoría', color: 0 }, sinCat) : ''}
    </main>
    ${nav('ejercicios')}`;
  return {
    html,
    bind() {
      const secs = () => $$('section.pleg');
      const guardar = () => guardarLocal('plegEj', secs().filter(x => x.classList.contains('plegado')).map(x => x.dataset.sec));
      const pintarTodo = () => { $('#pleg-todo').textContent = secs().every(x => x.classList.contains('plegado')) ? 'Desplegar todo' : 'Plegar todo'; };
      $$('[data-pleg]').forEach(b => b.onclick = () => {
        const si = b.closest('section.pleg').classList.toggle('plegado');
        b.setAttribute('aria-expanded', !si);
        guardar(); pintarTodo();
      });
      $('#pleg-todo').onclick = () => {
        const plegar = !secs().every(x => x.classList.contains('plegado'));
        secs().forEach(x => { x.classList.toggle('plegado', plegar); $('[data-pleg]', x).setAttribute('aria-expanded', !plegar); });
        guardar(); pintarTodo();
      };
      pintarTodo();
      // Orden: mantener pulsado y arrastrar (categorías por su título; ejercicios y rutinas, la fila)
      const main = $('main.wrap');
      reordenarPulsando(main, { item: 'section.pleg[data-sec]:not([data-sec="rutinas"]):not([data-sec="sin"])', asa: '.sec-pleg', clase: 'reord-cats',
        excluir: '.icon-btn, .btn, .sec-pleg > a', alSoltar: els => { guardarOrden('c', els.map(x => x.dataset.sec)); repintarAqui(); } });
      $$('section.pleg[data-sec] .pleg-cuerpo').forEach(cuerpo => {
        if (cuerpo.closest('[data-sec="rutinas"]')) return;
        reordenarPulsando(cuerpo, { item: '.fila[data-id]', asa: '.fila[data-id]', alSoltar: els => {
          const cat = cuerpo.closest('section').dataset.sec, nuevos = els.map(x => x.dataset.id);
          // Lista entera de ejercicios: la categoría tocada con su orden nuevo y las demás como estaban
          const ids = [...categorias().flatMap(c => (c.id === cat ? nuevos : ejercicios(c.id).map(x => x.id))),
            ...vivos('ejercicios').filter(x => !S.categorias[x.categoriaId] || S.categorias[x.categoriaId].borrado).map(x => x.id)];
          guardarOrden('e', [...new Set(ids)]); repintarAqui();
        } });
      });
      const lr = $('#lista-rutinas');
      if (lr) reordenarPulsando(lr, { item: '.fila[data-id]', asa: '.fila[data-id]', alSoltar: els => { guardarOrden('r', els.map(x => x.dataset.id)); repintarAqui(); } });
    },
  };
}

function vistaFormCategoria(c) {
  const usados = new Set(categorias().map(x => x.color));
  let color = c?.color || [1, 2, 3, 4, 5, 6, 7, 8].find(n => !usados.has(n)) || 1;
  const html = `
    ${cabecera(c ? 'Editar categoría' : 'Nueva categoría', { atras: '#/ejercicios' })}
    <main class="wrap"><form id="f" novalidate>
      <label class="campo"><span>Nombre</span><input name="nombre" maxlength="40" value="${esc(c?.nombre || '')}" placeholder="Pecho, Espalda, Glúteos…"></label>
      <fieldset><legend>Color</legend><div class="swatches">${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<button type="button" class="swatch ${n === color ? 'on' : ''}" data-color="${n}" style="--cat:var(--c${n})" aria-label="Color ${n}"></button>`).join('')}</div></fieldset>
      <fieldset><legend>Descanso entre series</legend>
        ${selectorDescanso(c?.descanso || 0, `General (${fmtSeg(leerLocal('descanso', 90) || 90)})`)}
        <p class="nota">Se aplica a todos sus ejercicios, salvo a los que tengan uno propio.</p></fieldset>
      <p class="err" id="err" hidden></p>
      <button class="btn primario ancho" type="submit">${c ? 'Guardar' : 'Crear categoría'}</button>
      ${c ? '<button class="btn peligro ancho" type="button" id="borrar">Borrar categoría</button>' : ''}
    </form></main>`;
  return {
    html,
    formulario: true,
    bind() {
      const f = $('#f');
      let descanso = c?.descanso || 0;
      bindSelectorDescanso(s => { descanso = s; });
      $$('[data-color]').forEach(b => b.onclick = () => { color = +b.dataset.color; $$('[data-color]').forEach(x => x.classList.toggle('on', x === b)); });
      f.onsubmit = ev => {
        ev.preventDefault();
        const nombre = f.nombre.value.trim();
        if (!nombre) { $('#err').textContent = 'Ponle un nombre.'; $('#err').hidden = false; return; }
        marcar('categorias', { id: c?.id || uid(), nombre, color, descanso, creado: c?.creado || ahora(), borrado: false });
        toast(c ? 'Categoría guardada' : 'Categoría creada');
        location.replace('#/ejercicios');
      };
      if (c) $('#borrar').onclick = () => {
        const n = ejercicios(c.id).length;
        if (!confirm(n ? `«${c.nombre}» tiene ${n} ejercicios. Quedarán como «Sin categoría» (no se pierden sus registros). ¿Borrar?` : `¿Borrar «${c.nombre}»?`)) return;
        marcar('categorias', { ...c, borrado: true });
        location.replace('#/ejercicios');
      };
      f.nombre.focus();
    },
  };
}

/* Campos del ejercicio: los usa la página «Editar ejercicio» y la hoja que se abre mientras entrenas */
function camposEjercicio(x) {
  const cats = categorias();
  const aj = x ? ajustesDe(x.id) : {};
  return `
      <label class="campo"><span>Nombre</span><input name="nombre" maxlength="60" value="${esc(x?.nombre || '')}" placeholder="Press de pecho"></label>
      <label class="campo"><span>Categoría</span><select name="cat">${cats.map(c => `<option value="${c.id}" ${x?.categoriaId === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select></label>
      ${cats.length ? '' : '<p class="nota">Primero crea una categoría.</p>'}
      <fieldset><legend>Descanso entre series</legend>
        ${selectorDescanso(x?.descanso || 0, 'Como su categoría')}
        <p class="nota" data-desc-hereda></p></fieldset>
      <label class="interruptor"><input type="checkbox" name="corporal" ${x?.corporal ? 'checked' : ''}>
        <span><b>Añadir peso corporal</b><br><small>Para dominadas, fondos… Cada serie tendrá la casilla «PC» (marcada por defecto) que suma tu peso de ese día, o el más cercano. Los kg que escribas serán extra, y en negativo si usas máquina con ayuda.</small></span></label>
      ${(() => {
        const cp = confPesos();
        if (!cp.tablas.length) return cp.activo ? '<p class="nota">Para elegir el peso de una lista, crea una tabla de pesos en Ajustes › Selector de pesos.</p>' : '';
        return `<fieldset><legend>Tablas de pesos</legend>
          ${chipsTablas(cp.tablas, x ? tablasDeEj(x.id) : [], 'data-sel-tablas')}
          <p class="nota">Marca una o varias (sus pesos se juntan, sin repetir). Sin ninguna, el peso se escribe a mano.</p></fieldset>
          ${cp.activo ? '' : '<p class="nota">El selector de pesos está desactivado: actívalo en Ajustes › Selector de pesos para que salga el desplegable.</p>'}`;
      })()}
      <fieldset><legend>Fallo o recámara, por defecto</legend>
        <div class="chips" data-sel-rir>${[[0, 'Al fallo'], [1, '1 en recámara'], [2, '2'], [3, '3'], [4, '4'], ['u', 'Lo de la última vez']].map(([v, t]) =>
          `<button type="button" class="chip ${String(aj.rir ?? 0) === String(v) ? 'on' : ''}" data-v="${v}">${t}</button>`).join('')}</div>
        <p class="nota">Lo que sale marcado en cada serie nueva. Siempre puedes cambiarlo serie a serie.</p></fieldset>
      <fieldset><legend>Sugerencias de progresión</legend>
        <div class="rango"><label>Reps de <input name="min" inputmode="numeric" value="${aj.min || ''}" placeholder="8"></label>
          <label>a <input name="max" inputmode="numeric" value="${aj.max || ''}" placeholder="12"></label>
          <label>subir de <input name="inc" inputmode="decimal" value="${aInputNum(aj.inc)}" placeholder="2,5"> kg</label></div>
        <p class="nota">Si lo dejas vacío: con peso, 8–12 reps (core y gemelos, 15–25); sin peso, 12–20. Mismo peso en todas las series y reps bajando con el cansancio (12-10-10-8), a 2 o menos del fallo. Sube si te sobra y baja si alguna serie no llega al mínimo.</p></fieldset>
      <p class="err" data-err hidden></p>`;
}
/** Conecta los campos dentro del formulario f. Al guardar llama alGuardar(ejercicio guardado). */
function bindCamposEjercicio(f, x, alGuardar) {
  const aj = x ? ajustesDe(x.id) : {};
  let descanso = x?.descanso || 0;
  const explicar = () => {
    const c = categoria(f.cat.value);
    const general = leerLocal('descanso', 90) || 90;
    $('[data-desc-hereda]', f).textContent = `«Como su categoría» = ${fmtSeg(c.descanso || general)}${c.descanso ? ` (${c.nombre})` : ' (el general de Ajustes)'}.`;
  };
  $('#sel-descanso', f).onclick = ev => {
    const b = ev.target.closest('[data-desc]');
    if (!b) return;
    $$('#sel-descanso .chip', f).forEach(c => c.classList.toggle('on', c === b));
    descanso = +b.dataset.desc;
  };
  let rir = aj.rir ?? 0;
  $('[data-sel-rir]', f).onclick = ev => {
    const b = ev.target.closest('[data-v]');
    if (!b) return;
    rir = b.dataset.v === 'u' ? 'u' : +b.dataset.v;
    $$('[data-sel-rir] .chip', f).forEach(c => c.classList.toggle('on', c === b));
  };
  const selT = $('[data-sel-tablas]', f);
  if (selT) selT.onclick = ev => { const b = ev.target.closest('[data-t]'); if (b) b.setAttribute('aria-pressed', b.classList.toggle('on')); };
  if (f.cat) { f.cat.onchange = explicar; explicar(); }
  f.onsubmit = ev => {
    ev.preventDefault();
    const err = $('[data-err]', f);
    const fallo = m => { err.textContent = m; err.hidden = false; };
    const nombre = f.nombre.value.trim();
    if (!nombre) return fallo('Ponle un nombre.');
    const ent = n => { const t = f[n].value.trim(); return !t ? 0 : /^\d+$/.test(t) ? +t : NaN; };
    const min = ent('min'), max = ent('max'), inc = f.inc.value.trim() ? aNum(f.inc.value) : 0;
    if (Number.isNaN(min) || Number.isNaN(max)) return fallo('El rango de reps tiene que ser de números enteros (p. ej. 8 a 12).');
    if (!!min !== !!max || (min && max < min)) return fallo('Pon las dos reps del rango, la segunda igual o mayor (p. ej. 8 a 12).');
    if (inc == null || inc < 0) return fallo('Revisa cuánto subir de peso (p. ej. 2,5).');
    const { variante: _v, base: _b, ...ajLimpio } = aj;
    const ajustes = { ...ajLimpio, rir, min: undefined, max: undefined, inc: undefined, ...(min ? { min, max } : {}), ...(inc ? { inc } : {}) };
    for (const k of Object.keys(ajustes)) if (ajustes[k] === undefined) delete ajustes[k];
    const obj = { ...(x || {}), id: x?.id || uid(), nombre, categoriaId: f.cat.value, descanso, corporal: f.corporal.checked ? 1 : 0, ajustes, creado: x?.creado || ahora(), borrado: false };
    marcar('ejercicios', obj);
    const selT = $('[data-sel-tablas]', f);
    if (selT) asignarTablas(obj.id, $$('.chip.on', selT).map(c => c.dataset.t));
    alGuardar(obj);
  };
}

function vistaFormEjercicio(x) {
  const cats = categorias();
  const html = `
    ${cabecera(x ? 'Editar ejercicio' : 'Nuevo ejercicio', { atras: '#/ejercicios' })}
    <main class="wrap"><form id="f" novalidate>
      ${camposEjercicio(x)}
      <button class="btn primario ancho" type="submit" ${cats.length ? '' : 'disabled'}>${x ? 'Guardar' : 'Crear ejercicio'}</button>
      ${x ? `<button class="btn ancho" type="button" id="duplicar">${I.mas} Hacer una copia (para una variante)</button>
      <p class="nota">La copia empieza con los mismos ajustes, descanso y tablas de pesos, pero sin registros: sus récords y sugerencias van aparte.</p>
      <button class="btn peligro ancho" type="button" id="borrar">Borrar ejercicio</button>` : ''}
    </form></main>`;
  return {
    html,
    formulario: true,
    bind() {
      const f = $('#f');
      bindCamposEjercicio(f, x, () => {
        toast(x ? 'Ejercicio guardado' : 'Ejercicio creado');
        location.replace('#/ejercicios');
      });
      // Copia para una variante: mismos ajustes, descanso y tablas; sin registros
      if (x) $('#duplicar').onclick = () => {
        const nombres = new Set(vivos('ejercicios').map(e => e.nombre.toLowerCase()));
        let nombre = `${x.nombre} (copia)`;
        for (let n = 2; nombres.has(nombre.toLowerCase()); n++) nombre = `${x.nombre} (copia ${n})`;
        const nuevo = { id: uid(), nombre, categoriaId: x.categoriaId, descanso: x.descanso || 0, corporal: x.corporal || 0,
          ajustes: { ...ajustesDe(x.id) }, creado: ahora(), borrado: false };
        marcar('ejercicios', nuevo);
        const ts = tablasDeEj(x.id);
        if (ts.length) asignarTablas(nuevo.id, ts);
        toast('Copia creada: cámbiale el nombre');
        location.hash = `#/ejercicio/${nuevo.id}`;
        setTimeout(() => { const i = $('#f')?.nombre; if (i) { i.focus(); i.select(); } }, 50);
      };
      if (x) $('#borrar').onclick = () => {
        const n = entrenosDe(x.id).length;
        if (!confirm(n ? `«${nomEj(x)}» tiene ${n} registros, que dejarán de verse. ¿Borrar?` : `¿Borrar «${nomEj(x)}»?`)) return;
        marcar('ejercicios', { ...x, borrado: true });
        location.replace('#/ejercicios');
      };
      f.nombre.focus();
    },
  };
}

/** Editar un ejercicio en una hoja encima de la pantalla, sin salir del entreno. alGuardar() repinta lo de debajo. */
function editarEjercicioEnHoja(id, alGuardar) {
  const x = ejercicio(id);
  document.querySelector('.hoja-ej')?.remove();
  const c = document.createElement('div');
  c.className = 'celebra hoja-ej';
  c.innerHTML = `<form class="caja hoja" role="dialog" aria-modal="true" aria-label="Editar ${esc(nomEj(x))}" novalidate>
    <div class="hoja-cab"><h2>Editar ejercicio</h2><button class="icon-btn" type="button" data-cerrar aria-label="Cerrar sin guardar">${I.x}</button></div>
    ${camposEjercicio(x)}
    <p class="nota">Los cambios valen desde ya, también para las series de hoy que aún no has marcado como hechas.</p>
    <button class="btn primario ancho" type="submit">Guardar</button></form>`;
  const cerrar = () => { c.remove(); document.removeEventListener('keydown', tecla); };
  const tecla = ev => { if (ev.key === 'Escape') cerrar(); };
  c.onclick = ev => { if (ev.target === c || ev.target.closest('[data-cerrar]')) cerrar(); };
  document.addEventListener('keydown', tecla);
  document.body.append(c);
  const f = $('form', c);
  bindCamposEjercicio(f, x, () => { cerrar(); toast('Ejercicio guardado'); alGuardar(); });
}

/* ---------- Copias de seguridad (exportar / importar) ---------- */
function descargar(nombre, texto, tipo) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: tipo }));
  a.download = nombre;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
/** CSV para Excel en español: separador ; y coma decimal */
const celdaCSV = v => {
  const s = typeof v === 'number' ? String(v).replace('.', ',') : String(v ?? '');
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const aCSV = filas => '﻿' + filas.map(f => f.map(celdaCSV).join(';')).join('\r\n');

const Copia = {
  completa() {
    const datos = {};
    for (const t of TABLAS) datos[t] = Object.values(S[t]);
    descargar(`entreno-copia-${hoyISO()}.json`, JSON.stringify({ app: 'entreno', formato: 1, exportado: ahora(), datos }, null, 1), 'application/json');
    guardarLocal('exportado', ahora());
  },
  series() {
    const filas = [['Fecha', 'Categoría', 'Ejercicio', 'Serie', 'Reps', 'Kg (total)', 'Peso corporal', 'Kg extra', 'Volumen (kg)', 'En recámara (0 = fallo)', 'Nota']];
    for (const e of entrenos().sort(ordenCron)) {
      const ej = ejercicio(e.ejercicioId);
      e.series.forEach((s, i) => {
        const kg = Math.max(0, cargaDe(s, e.fecha)), pc = s.c ? pesoCorporalEn(e.fecha)?.kg ?? '' : '';
        filas.push([e.fecha, categoria(ej.categoriaId).nombre, nomCorto(ej), i + 1, s.r, kg, pc, s.c ? s.kg || 0 : '', Math.round(s.r * kg * 100) / 100, s.rir ?? '', i ? '' : e.nota || '']);
      });
    }
    descargar(`entreno-series-${hoyISO()}.csv`, aCSV(filas), 'text/csv;charset=utf-8');
    guardarLocal('exportado', ahora());
  },
  peso() {
    descargar(`entreno-peso-${hoyISO()}.csv`, aCSV([['Fecha', 'Kg'], ...pesos().map(p => [p.fecha, p.kg])]), 'text/csv;charset=utf-8');
  },
  /** Mezcla una copia con lo que hay: de cada registro gana la versión más reciente. */
  importar(texto) {
    let j;
    try { j = JSON.parse(texto); } catch { throw new Error('El archivo no es una copia válida.'); }
    if (j?.app !== 'entreno' || !j.datos) throw new Error('El archivo no es una copia de Entreno.');
    let nuevos = 0, actualizados = 0;
    for (const t of TABLAS) {
      for (const r of Array.isArray(j.datos[t]) ? j.datos[t] : []) {
        if (!r || typeof r.id !== 'string' || typeof r.modificado !== 'string') continue;
        const cur = S[t][r.id];
        if (cur && cur.modificado >= r.modificado) continue;
        cur ? actualizados++ : nuevos++;
        S[t][r.id] = r;
        S.pendientes[`${t}:${r.id}`] = r.modificado;   // así también llega a la hoja
      }
    }
    if (nuevos + actualizados) { S.sembrado = true; VERSION_DATOS++; guardarEstado(); programarSync(300); }
    return { nuevos, actualizados };
  },
};

/* ---------- Ajustes ---------- */
function enlaceConfig(cfg) {
  return `${location.origin}${location.pathname}#config=${btoa(unescape(encodeURIComponent(JSON.stringify(cfg))))}`;
}
function vistaAjustes() {
  const html = `
    ${cabecera('Ajustes', { atras: '#/' })}
    <main class="wrap">
      <h2 class="sec" style="margin-top:6px">Descanso entre series</h2>
      <div class="card pad" style="display:grid;gap:10px">
        <div class="chips" id="descansos">${[45, 60, 90, 120, 150, 180, 240].map(s => `<button type="button" class="chip ${Descanso.duracion() === s ? 'on' : ''}" data-seg="${s}">${s < 60 ? s + ' s' : `${Math.floor(s / 60)}:${pad(s % 60)}`}</button>`).join('')}</div>
        <p class="nota" style="padding:0">Empieza al tocar ✓ en una serie. Durante el descanso puedes sumar o restar 15 s.</p>
        <label class="interruptor"><input type="checkbox" id="flotante" ${Descanso.flotanteActivado() ? 'checked' : ''} ${Descanso.flotanteDisponible() ? '' : 'disabled'}>
          <span><b>Ventana flotante</b><br><small>${Descanso.flotanteDisponible()
            ? 'El cronómetro aparece en pequeño encima de otras apps (YouTube, Spotify…) y la app sigue contando. Solo cabe una ventana flotante a la vez.'
            : 'Este móvil o navegador no permite ventanas flotantes en apps web (en iPhone no está disponible).'}</small></span></label>
        <button class="btn peq" type="button" id="probar-descanso" style="justify-self:start">${I.reloj} Probar (5 s)</button>
      </div>
      <h2 class="sec">Selector de pesos</h2>
      <a class="card fila enlace-comp" href="#/pesos-maquina"><span class="ico-comp">${I.peso}</span>
        <div class="cuerpo"><div class="tit">Tablas de pesos</div><div class="sub">${(() => { const cp = confPesos(); return cp.activo ? `Activado · ${cp.tablas.length} ${cp.tablas.length === 1 ? 'tabla' : 'tablas'}` : 'Elige el peso de cada serie de una lista (3, 6, 8, 16…)'; })()}</div></div><span class="der">›</span></a>
      <h2 class="sec">Comparar con la población</h2>
      ${enlaceComparativa()}
      <h2 class="sec">Hoja de Google</h2>
      <form id="f" novalidate>
        <label class="campo"><span>URL del script de la hoja</span>
          <input type="url" name="url" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(CONFIG?.url || URL_POR_DEFECTO)}" autocomplete="off"></label>
        <label class="campo"><span>Clave</span>
          <input type="password" name="clave" placeholder="La misma que pusiste en el script" value="${esc(CONFIG?.clave || '')}" autocomplete="off"></label>
        <p class="err" id="err" hidden></p>
        <button class="btn primario ancho" type="submit">Guardar y probar conexión</button>
      </form>
      ${CONFIG?.url
        ? `<button class="btn ancho" type="button" id="solo-local" style="margin-top:10px">Usar sin hoja (solo en este móvil)</button>`
        : `<p class="nota"><b>Ahora mismo la app funciona sin hoja:</b> todo se guarda solo en este móvil. Haz copias de seguridad de vez en cuando.</p>`}
      <h2 class="sec">Copia de seguridad</h2>
      <div style="display:grid;gap:10px">
        <button class="btn ancho" type="button" id="exp-json">${I.descargar} Exportar copia completa</button>
        <div class="tiles dos" style="gap:10px">
          <button class="btn" type="button" id="exp-series">${I.descargar} Series (Excel)</button>
          <button class="btn" type="button" id="exp-peso">${I.descargar} Peso (Excel)</button>
        </div>
        <button class="btn ancho" type="button" id="imp-json">${I.subir} Importar copia</button>
        <input type="file" id="imp-archivo" accept=".json,application/json" hidden>
        <p class="nota" style="padding:0">La copia completa se puede volver a importar aquí o en otro móvil (no se borra nada: de cada registro se queda la versión más reciente). Los archivos de Excel son para mirar los datos.
          ${leerLocal('exportado', null) ? `<br>Última exportación: <b>${esc(hace(leerLocal('exportado', null)))}</b>.` : ''}</p>
      </div>
      <h2 class="sec">Estado</h2>
      <div class="card pad" style="display:grid;gap:4px;font-size:15px">
        <div>Última sincronización: <b>${esc(hace(S.ultimaSync))}</b></div>
        <div>Cambios pendientes de subir: <b>${numPendientes()}</b></div>
        ${ultimoError ? `<div class="err" style="padding:0">Último error: ${esc(ultimoError)}</div>` : ''}
      </div>
      <div style="display:grid;gap:10px;margin-top:14px">
        <button class="btn ancho" type="button" id="sync-ya" ${CONFIG?.url ? '' : 'disabled'}>Sincronizar ahora</button>
        <button class="btn ancho" type="button" id="compartir" ${CONFIG?.url ? '' : 'disabled'}>Enviar la configuración a otro dispositivo</button>
        <p class="nota">Ese enlace lleva la URL y la clave: no lo compartas con nadie más.</p>
      </div>
    </main>`;
  return {
    html,
    formulario: true,
    bind() {
      const f = $('#f');
      f.onsubmit = async ev => {
        ev.preventDefault();
        const err = $('#err'); err.hidden = true;
        const url = f.url.value.trim(), clave = f.clave.value.trim();
        if (!url) { CONFIG = null; await DB.set('config', null); toast('Desconectado: modo local'); return render(); }
        if (!/^https?:\/\//.test(url)) { err.textContent = 'La URL debe empezar por https://'; err.hidden = false; return; }
        const previo = CONFIG;
        CONFIG = { url, clave };
        try { await api({ accion: 'ping' }); } catch (e) {
          CONFIG = previo;
          err.textContent = `No se pudo conectar: ${e.message}. Mientras tanto puedes seguir usando la app: todo se guarda en este móvil.`;
          err.hidden = false; return;
        }
        await DB.set('config', CONFIG);
        toast('Conectado con la hoja');
        await sincronizar();
        render();
      };
      $('#descansos').onclick = ev => {
        const b = ev.target.closest('[data-seg]');
        if (!b) return;
        guardarLocal('descanso', +b.dataset.seg);
        $$('#descansos .chip').forEach(c => c.classList.toggle('on', c === b));
        toast(`Descanso: ${b.textContent}`);
      };
      $('#probar-descanso').onclick = () => Descanso.empezar(5);
      $('#flotante').onchange = ev => {
        guardarLocal('flotante', ev.target.checked);
        toast(ev.target.checked ? 'Ventana flotante activada' : 'Ventana flotante desactivada');
      };
      const sl = $('#solo-local');
      if (sl) sl.onclick = async () => {
        if (!confirm('¿Dejar de usar la hoja? Los datos que ya tienes se quedan en este móvil. Puedes volver a conectarla cuando quieras y lo nuevo se subirá.')) return;
        CONFIG = null; await DB.set('config', null);
        estadoSync = 'local'; toast('Usando solo este móvil'); render();
      };
      $('#exp-json').onclick = () => { Copia.completa(); toast('Copia exportada'); };
      $('#exp-series').onclick = () => { Copia.series(); toast('Series exportadas'); };
      $('#exp-peso').onclick = () => (pesos().length ? (Copia.peso(), toast('Peso exportado')) : toast('No hay pesos registrados'));
      $('#imp-json').onclick = () => $('#imp-archivo').click();
      $('#imp-archivo').onchange = async ev => {
        const file = ev.target.files[0];
        ev.target.value = '';
        if (!file) return;
        try {
          const { nuevos, actualizados } = Copia.importar(await file.text());
          toast(nuevos + actualizados ? `Importado: ${nuevos} nuevos, ${actualizados} actualizados` : 'Ya tenías todos esos datos');
          render();
        } catch (e) { toast(e.message); }
      };
      $('#sync-ya').onclick = async () => { await sincronizar(); render(); toast(estadoSync === 'error' ? 'Error: ' + ultimoError : 'Sincronizado'); };
      $('#compartir').onclick = async () => {
        const link = enlaceConfig(CONFIG);
        try {
          if (navigator.share) await navigator.share({ title: 'Entreno', text: 'Abre este enlace para conectar la app', url: link });
          else { await navigator.clipboard.writeText(link); toast('Enlace copiado'); }
        } catch { /* cancelado */ }
      };
    },
  };
}

/* La sesión de rutina de antes (v37 y anteriores) pasa a ser lo apuntado de su día */
function migrarSesion() {
  const ses = leerLocal('sesion', null);
  if (!ses) return;
  guardarLocal('sesion', null);
  if (!ses.fecha || !ses.items?.length) return;
  const m = diasLocal(), d = m[ses.fecha] || { items: [], quitados: [] };
  for (const it of ses.items) {
    if (d.items.some(x => x.ejercicioId === it.ejercicioId)) continue;
    d.items.push({ ejercicioId: it.ejercicioId, guardadoId: it.guardadoId || null, nota: '', firma: null, series: (it.series || []).map(limpiaSerie) });
  }
  m[ses.fecha] = d;
  guardarLocal('dias', m);
}

/* ---------- Router ---------- */
let vistaActual = {};
function render() {
  const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  migrarSesion();
  if (p[0] === 'dia' && hashAnterior && !/^#\/(dia|registrar|entreno|rutina|ejercicio)\b/.test(hashAnterior)) volverDia = hashAnterior;
  hashAnterior = location.hash || '#/';
  let v;
  switch (p[0]) {
    case undefined: v = vistaInicio(); break;
    case 'registrar': location.replace(`#/dia/${/^\d{4}-\d{2}-\d{2}$/.test(p[1] || '') ? p[1] : hoyISO()}`); return;
    case 'dia':
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p[1] || '')) { location.replace('#/historial'); return; }
      v = vistaDia(p[1]); break;
    case 'entreno': {
      const e = S.entrenos[p[1]];
      if (!e || e.borrado) { location.replace('#/historial'); return; }
      location.replace(`#/dia/${e.fecha}`); return;
    }
    case 'historial': v = vistaHistorial(); break;
    case 'progreso': v = vistaProgreso(p[1], p[2]); break;
    case 'peso': v = vistaPeso(); break;
    case 'ejercicios': v = vistaEjercicios(); break;
    case 'categoria': v = vistaFormCategoria(p[1] === 'nueva' ? null : S.categorias[p[1]]); break;
    case 'ejercicio': v = vistaFormEjercicio(p[1] === 'nuevo' ? null : S.ejercicios[p[1]]); break;
    case 'ajustes': v = vistaAjustes(); break;
    case 'comparativa': v = vistaComparativa(); break;
    case 'pesos-maquina': v = vistaSelectorPesos(); break;
    case 'rutina': {
      const r = S.rutinas[p[1]];
      if (!r || r.borrado || r.id === PLAN_ID || r.id === ORDEN_ID) { location.replace('#/'); return; }
      // Empezar una rutina = añadir sus ejercicios a hoy
      const h = hoyISO(), D = modeloDia(h);
      anadirRutinaAlDia(h, D, r);
      D.items.forEach(it => { if (r.ejercicios.includes(it.ejercicioId) && !it.guardadoId) it.series.forEach(x => { x.editada = true; }); });
      persistirDia(h, D);
      location.replace(`#/dia/${h}`); return;
    }
    case 'rutina-editar': if (p[1] === PLAN_ID || p[1] === ORDEN_ID) { location.replace('#/plan'); return; } v = vistaFormRutina(p[1] === 'nueva' ? null : S.rutinas[p[1]]); break;
    case 'plan': v = vistaPlan(); break;
    default: location.replace('#/'); return;
  }
  vistaActual = v;
  $('#app').innerHTML = v.html;
  const s = $('#sync');
  if (s) s.onclick = () => (CONFIG?.url ? programarSync() : (location.hash = '#/ajustes'));
  pintarEstado();
  v.bind?.();
}

/* ---------- Actualizaciones de la app ---------- */
async function registrarSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  // En pruebas locales no se usa caché (así se ven los cambios al momento); ?sw la activa
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !location.search.includes('sw')) return;
  let reg;
  try { reg = await navigator.serviceWorker.register('sw.js'); } catch { return; }
  const avisar = () => { if (reg.waiting && navigator.serviceWorker.controller) mostrarActualizacion(reg); };
  avisar();
  reg.addEventListener('updatefound', () => {
    const nuevo = reg.installing;
    nuevo?.addEventListener('statechange', () => { if (nuevo.state === 'installed') avisar(); });
  });
  let recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recargando || !mostrarActualizacion.pulsado) return;
    recargando = true;
    location.reload();
  });
  const comprobar = () => reg.update().catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') comprobar(); });
  setInterval(comprobar, 30 * 60 * 1000);
}
function mostrarActualizacion(reg) {
  if ($('#actualizar')) return;
  const b = document.createElement('div');
  b.id = 'actualizar';
  b.innerHTML = '<span>Hay una versión nueva de la app</span><button class="btn peq primario" type="button">Actualizar</button>';
  $('button', b).onclick = () => {
    mostrarActualizacion.pulsado = true;
    $('button', b).disabled = true;
    $('button', b).textContent = 'Actualizando…';
    if (reg.waiting) reg.waiting.postMessage('actualizar');
    else location.reload();
  };
  document.body.append(b);
}

/* ---------- Arranque ---------- */
/** Pesos apuntados en Supervivencia: se dejan en un buzón y aquí se guardan como propios (y se sincronizan) */
function recogerPesosBuzon() {
  let b;
  try { b = JSON.parse(localStorage.getItem('entreno.pesosBuzon')); } catch { b = null; }
  if (!Array.isArray(b) || !b.length) return false;
  for (const x of b) {
    const kg = Number(x.kg);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(x.fecha || '') || !(kg >= 20 && kg <= 400)) continue;
    const existente = pesos().find(p => p.fecha === x.fecha);
    if (existente?.kg === kg) continue;
    marcar('pesos', existente ? { ...existente, kg } : { id: uid(), fecha: x.fecha, kg, creado: ahora(), borrado: false });
  }
  try { localStorage.removeItem('entreno.pesosBuzon'); } catch { }
  return true;
}

async function iniciar() {
  try {
    const e = await DB.get('estado');
    if (e) Object.assign(S, e);
    CONFIG = (await DB.get('config')) || null;
  } catch (err) { console.error(err); toast('No se pudo abrir el almacenamiento local'); }

  if (location.hash.startsWith('#config=')) {
    try {
      const cfg = JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(8)))));
      if (cfg.url && confirm('¿Conectar esta app con tu hoja?')) {
        CONFIG = { url: cfg.url, clave: cfg.clave || '' };
        await DB.set('config', CONFIG);
        toast('Conectado con la hoja');
      }
    } catch { toast('Enlace de configuración no válido'); }
    history.replaceState(null, '', location.pathname + '#/');
  }

  // Los ejemplos se crean tras la primera sincronización (solo si la hoja está vacía), para no
  // duplicarlos si se usa en varios dispositivos. Solo sin ninguna hoja prevista se crean al momento.
  if (!CONFIG?.url && !URL_POR_DEFECTO) sembrar();
  recogerPesosBuzon();

  navigator.storage?.persist?.().catch(() => {});
  registrarSW();
  Descanso.montar();
  addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
  addEventListener('online', () => programarSync());
  addEventListener('offline', () => { estadoSync = 'offline'; pintarEstado(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (recogerPesosBuzon()) render(); programarSync(); } });
  addEventListener('storage', e => { if (e.key === 'entreno.pesosBuzon' && e.newValue && recogerPesosBuzon()) render(); });
  setInterval(() => { if (document.visibilityState === 'visible') sincronizar(); }, 60000);

  estadoSync = CONFIG?.url ? 'ok' : 'local';
  render();
  sincronizar();
}
iniciar();
