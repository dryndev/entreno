/**
 * Entreno — API de la hoja de cálculo.
 * Pega este código en Extensiones > Apps Script de tu hoja y publícalo como "Aplicación web".
 *
 * 1) Cambia la CLAVE por una frase larga que solo sepas tú.
 * 2) Implementar > Nueva implementación > Aplicación web
 *      Ejecutar como: Yo   ·   Quién tiene acceso: Cualquier usuario
 * 3) Copia la URL que termina en /exec y pégala en Ajustes de la app, junto con la clave.
 *
 * Permisos: solo puede ver y editar ESTA hoja (ver appsscript.json). No toca tu Drive.
 */
const CLAVE = 'CAMBIA-ESTA-CLAVE-por-una-frase-larga';

const TABLAS = {
  categorias: ['id', 'nombre', 'color', 'creado', 'modificado', 'borrado', 'descanso'],
  ejercicios: ['id', 'nombre', 'categoriaId', 'creado', 'modificado', 'borrado', 'descanso', 'corporal', 'ajustes'],
  entrenos: ['id', 'ejercicioId', 'fecha', 'series', 'nota', 'creado', 'modificado', 'borrado'],
  pesos: ['id', 'fecha', 'kg', 'creado', 'modificado', 'borrado'],
  rutinas: ['id', 'nombre', 'ejercicios', 'creado', 'modificado', 'borrado'],
  // Supervivencia (usa esta misma hoja; cada app pide solo sus pestañas, y puede pedir las de la otra)
  sv_dias: ['id', 'resultado', 'nota', 'datos', 'modificado', 'borrado'],
  sv_tareas: ['id', 'tarea', 'hecha', 'orden', 'modificado', 'borrado'],
  sv_retos: ['id', 'nombre', 'datos', 'orden', 'modificado', 'borrado'],
  sv_requisitos: ['id', 'nombre', 'datos', 'orden', 'modificado', 'borrado'],
  sv_ajustes: ['id', 'valor', 'modificado', 'borrado'],
};
// Lo que devuelve una sincronización que no dice qué pestañas quiere (así Entreno sigue igual)
const DE_ENTRENO = ['categorias', 'ejercicios', 'entrenos', 'pesos', 'rutinas'];

function doGet() {
  return ContentService.createTextOutput('Entreno y Supervivencia: el script funciona (v2). Usa esta URL en las apps.');
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json({ ok: false, error: 'Petición no válida' }); }
  if (!req || req.clave !== CLAVE) return json({ ok: false, error: 'Clave incorrecta' });
  try {
    switch (req.accion) {
      case 'ping': return json({ ok: true });
      case 'sync': return json(conBloqueo(() => sync(req.cambios || [], req.tablas)));
      default: return json({ ok: false, error: 'Acción desconocida' });
    }
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function conBloqueo(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/** Crea la pestaña si no existe, con cabecera. */
function hoja(nombre) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(nombre);
  const cols = TABLAS[nombre];
  if (!sh) {
    sh = ss.insertSheet(nombre);
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Guarda los cambios recibidos (gana la versión más reciente) y devuelve las pestañas pedidas
 *  (si no se pide ninguna, las de Entreno). */
function sync(cambios, tablas) {
  const res = { ok: true };
  const pedidas = Array.isArray(tablas) ? tablas.filter(function (t) { return TABLAS[t]; }) : DE_ENTRENO;
  pedidas.forEach(function (tabla) {
    const cols = TABLAS[tabla];
    const iMod = cols.indexOf('modificado');
    const sh = hoja(tabla);
    const n = sh.getLastRow() - 1;
    const filas = n > 0 ? sh.getRange(2, 1, n, cols.length).getDisplayValues() : [];
    const pos = {};
    filas.forEach(function (f, i) { pos[f[0]] = i; });

    let cambiado = false;
    cambios.filter(function (c) { return c.tabla === tabla && c.datos && c.datos.id; }).forEach(function (c) {
      const fila = cols.map(function (k) { const v = c.datos[k]; return v == null ? '' : String(v); });
      const i = pos[fila[0]];
      if (i === undefined) { pos[fila[0]] = filas.length; filas.push(fila); cambiado = true; }
      else if (fila[iMod] > String(filas[i][iMod])) { filas[i] = fila; cambiado = true; }
    });

    if (cambiado && filas.length) {
      sh.getRange(2, 1, filas.length, cols.length).setNumberFormat('@').setValues(filas);
    }
    res[tabla] = filas.map(function (f) {
      const o = {};
      cols.forEach(function (k, j) { o[k] = f[j]; });
      return o;
    });
  });
  return res;
}
