/* ==========================================================================
   VICEL Finanzas — Base de datos local (IndexedDB vía Dexie)
   Especificación 6.7: 5 tablas con campos exactos.
   ========================================================================== */
import { Dexie } from "https://unpkg.com/dexie@3.2.4/dist/dexie.mjs";
import { DEFAULT_CATEGORIES, DEFAULT_ACCOUNTS, generarId } from "./config.js";

export const db = new Dexie(DB_NAME);

db.version(1).stores({
  categories: "++id, nombre, oculta, orden, esPredeterminado",
  movements: "++id, fecha, categoriaId, cuenta, grupoId, tipo",
  loans: "++id, persona, fecha, estado, tipo",
  goals: "++id, categoriaAnclaId, lograda",
  accounts: "++id, nombre",
});

/* ---------- Inicialización de datos por defecto ---------- */
export async function inicializarDatosPorDefecto() {
  const catCount = await db.categories.count();
  if (catCount === 0) {
    await db.categories.bulkAdd(
      DEFAULT_CATEGORIES.map((c, i) => ({
        ...c,
        id: generarId(),
        orden: i,
      }))
    );
  }
  const accCount = await db.accounts.count();
  if (accCount === 0) {
    await db.accounts.bulkAdd(
      DEFAULT_ACCOUNTS.map((a) => ({ ...a, id: generarId() }))
    );
  }
}

/* ---------- Limpiar todo ---------- */
export async function limpiarTodosLosDatos() {
  await db.categories.clear();
  await db.movements.clear();
  await db.loans.clear();
  await db.goals.clear();
  await db.accounts.clear();
}

/* ---------- Cargar todo (para exportar / respaldo) ---------- */
export async function exportarTodosLosDatos() {
  return {
    categories: await db.categories.toArray(),
    movements: await db.movements.toArray(),
    loans: await db.loans.toArray(),
    goals: await db.goals.toArray(),
    accounts: await db.accounts.toArray(),
    exportadoEn: new Date().toISOString(),
  };
}

/* ---------- Importar todo (reemplazar) ---------- */
export async function importarTodosLosDatos(datos) {
  await limpiarTodosLosDatos();
  if (datos.categories) await db.categories.bulkAdd(datos.categories);
  if (datos.movements) await db.movements.bulkAdd(datos.movements);
  if (datos.loans) await db.loans.bulkAdd(datos.loans);
  if (datos.goals) await db.goals.bulkAdd(datos.goals);
  if (datos.accounts) await db.accounts.bulkAdd(datos.accounts);
}

/* ==========================================================================
   CATEGORÍAS
   ========================================================================== */
export async function listarCategorias({ incluirOcultas = false, ordenadas = true } = {}) {
  let cats = await db.categories.toArray();
  if (!incluirOcultas) cats = cats.filter(c => !c.oculta);
  if (ordenadas) cats = cats.slice().sort((a, b) => (a.orden || 0) - (b.orden || 0));
  return cats;
}

export async function obtenerCategoria(id) {
  return await db.categories.get(id);
}

export async function crearCategoria(categoria) {
  return await db.categories.add({
    id: generarId(),
    nombre: categoria.nombre,
    presupuesto: categoria.presupuesto || null,
    oculta: !!categoria.oculta,
    orden: categoria.orden !== undefined ? categoria.orden : await siguienteOrdenCategoria(),
    color: categoria.color || "#d4af37",
    esPredeterminado: !!categoria.esPredeterminado,
  });
}

export async function actualizarCategoria(id, cambios) {
  return await db.categories.update(id, cambios);
}

export async function eliminarCategoria(id) {
  // Los movimientos se reasignan a categoría nula (especificación regla 6)
  await db.movements.where("categoriaId").equals(id).modify({ categoriaId: null });
  return await db.categories.delete(id);
}

export async function setOcultaCategoria(id, oculta) {
  return await db.categories.update(id, { oculta });
}

export async function siguienteOrdenCategoria() {
  const max = await db.categories.orderBy("orden").last();
  return (max ? max.orden : -1) + 1;
}

export async function guardarOrdenCategorias(ordenIds) {
  // ordenIds: array de ids en el nuevo orden
  for (let i = 0; i < ordenIds.length; i++) {
    await db.categories.update(ordenIds[i], { orden: i });
  }
  localStorage.setItem("vicel_orden_categorias", JSON.stringify(ordenIds));
}

/* ==========================================================================
   MOVIMIENTOS
   ========================================================================== */
export async function listarMovimientos({ filtroTipo, filtroCategoria, filtroCuenta, busqueda, mesYYYYMM, verTodos = false } = {}) {
  let movements = await db.movements.toArray();

  // Excluir movimientos de préstamo de algunas vistas si se pide (se maneja desde app)
  if (!verTodos && mesYYYYMM) {
    movements = movements.filter(m => mesYYYYMM(m.fecha) === mesYYYYMM);
  }
  if (filtroTipo && filtroTipo !== "todos") {
    const esIngreso = filtroTipo === "ingreso";
    movements = movements.filter(m => (Number(m.monto) || 0) > 0 === esIngreso);
  }
  if (filtroCategoria) {
    movements = movements.filter(m => m.categoriaId === filtroCategoria);
  }
  if (filtroCuenta) {
    movements = movements.filter(m => m.cuenta === filtroCuenta);
  }
  if (busqueda) {
    const q = busqueda.toLowerCase();
    movements = movements.filter(m => (m.descripcion || "").toLowerCase().includes(q));
  }

  // Orden: fecha descendente, luego id descendente
  movements.sort((a, b) => {
    if (b.fecha !== a.fecha) return b.fecha < a.fecha ? -1 : b.fecha > a.fecha ? 1 : 0;
    return Number(b.id) - Number(a.id);
  });
  return movements;
}

export async function obtenerMovimiento(id) {
  return await db.movements.get(id);
}

export async function crearMovimiento(movimiento) {
  return await db.movements.add({
    id: generarId(),
    fecha: movimiento.fecha,
    categoriaId: movimiento.categoriaId || null,
    monto: Number(movimiento.monto),
    descripcion: movimiento.descripcion || "",
    cuenta: movimiento.cuenta || null,
    grupoId: movimiento.grupoId || null,
  });
}

export async function actualizarMovimiento(id, cambios) {
  return await db.movements.update(id, cambios);
}

export async function eliminarMovimiento(id) {
  return await db.movements.delete(id);
}

export async function eliminarMovimientosPorGrupo(grupoId) {
  return await db.movements.where("grupoId").equals(grupoId).delete();
}

/* ==========================================================================
   PRÉSTAMOS
   ========================================================================== */
export async function listarPrestamos({ busqueda, mesYYYYMM, soloPagados = false, soloPendientes = false } = {}) {
  let loans = await db.loans.toArray();
  if (busqueda) {
    const q = busqueda.toLowerCase();
    loans = loans.filter(l => (l.persona || "").toLowerCase().includes(q));
  }
  if (mesYYYYMM && soloPagados) {
    loans = loans.filter(l => l.fechaPago && mesYYYYMM(l.fechaPago) === mesYYYYMM);
  }
  if (soloPendientes) loans = loans.filter(l => l.estado === "pendiente");
  if (soloPagados && !mesYYYYMM) loans = loans.filter(l => l.estado === "pagado");

  loans.sort((a, b) => {
    const fa = a.fechaPago || a.fecha;
    const fb = b.fechaPago || b.fecha;
    if (fb !== fa) return fb < fa ? -1 : fb > fa ? 1 : 0;
    return Number(b.id) - Number(a.id);
  });
  return loans;
}

export async function obtenerPrestamo(id) {
  return await db.loans.get(id);
}

export async function crearPrestamo(prestamo) {
  return await db.loans.add({
    id: generarId(),
    persona: prestamo.persona,
    monto: Number(prestamo.monto),
    fecha: prestamo.fecha,
    tipo: prestamo.tipo, // "me_deben" | "yo_debo"
    categoria: prestamo.categoria || null,
    cuenta: prestamo.cuenta || null,
    descripcion: prestamo.descripcion || "",
    estado: "pendiente",
    fechaPago: null,
    cuentaPago: null,
    movimientoCreacionId: prestamo.movimientoCreacionId || null,
    movimientoPagoId: prestamo.movimientoPagoId || null,
  });
}

export async function actualizarPrestamo(id, cambios) {
  return await db.loans.update(id, cambios);
}

export async function eliminarPrestamo(id) {
  return await db.loans.delete(id);
}

/* Totales por persona (especificación 5.3) */
export async function totalesPrestamosPorPersona() {
  const loans = await db.loans.where("estado").equals("pendiente").toArray();
  const mapa = {};
  for (const l of loans) {
    if (!mapa[l.persona]) {
      mapa[l.persona] = { persona: l.persona, total: 0, count: 0 };
    }
    mapa[l.persona].total += Number(l.monto) || 0;
    mapa[l.persona].count += 1;
  }
  return Object.values(mapa).sort((a, b) => b.total - a.total);
}

/* ==========================================================================
   METAS
   ========================================================================== */
export async function listarMetas() {
  return await db.goals.toArray();
}

export async function obtenerMeta(id) {
  return await db.goals.get(id);
}

export async function crearMeta(meta) {
  return await db.goals.add({
    id: generarId(),
    nombre: meta.nombre,
    costoTotal: Number(meta.costoTotal),
    categoriaAnclaId: meta.categoriaAnclaId || null,
    lograda: !!meta.lograda,
  });
}

export async function actualizarMeta(id, cambios) {
  return await db.goals.update(id, cambios);
}

export async function eliminarMeta(id) {
  return await db.goals.delete(id);
}

/* ==========================================================================
   CUENTAS
   ========================================================================== */
export async function listarCuentas() {
  return await db.accounts.toArray();
}

export async function obtenerCuenta(id) {
  return await db.accounts.get(id);
}

export async function crearCuenta(cuenta) {
  return await db.accounts.add({
    id: generarId(),
    nombre: cuenta.nombre,
    saldoReal: cuenta.saldoReal || null,
    fechaVerificacion: cuenta.fechaVerificacion || null,
    color: cuenta.color || "#94a3b8",
  });
}

export async function actualizarCuenta(id, cambios) {
  return await db.accounts.update(id, cambios);
}

export async function eliminarCuenta(id) {
  // Movimientos y pagos de préstamos quedan sin cuenta (especificación regla 7)
  await db.movements.where("cuenta").equals(id).modify({ cuenta: null });
  // Nota: los préstamos guardan nombre de cuenta como texto, se actualiza en app
  return await db.accounts.delete(id);
}

export async function renombrarCuenta(idViejo, nombreNuevo) {
  // Actualizar movimientos que referencian el nombre anterior
  const cuenta = await db.accounts.get(idViejo);
  if (!cuenta) return;
  await db.movements.where("cuenta").equals(cuenta.nombre).modify({ cuenta: nombreNuevo });
  return await db.accounts.update(idViejo, { nombre: nombreNuevo });
}

export async function setSaldoRealCuenta(id, saldoReal) {
  const hoy = hoyFecha();
  return await db.accounts.update(id, { saldoReal: Number(saldoReal), fechaVerificacion: hoy });
}

export function hoyFecha() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/* ==========================================================================
   AGRUPADORES / AGREGADOS
   ========================================================================== */

/* Movimientos agrupados por fecha, con grupos especiales colapsables */
export async function movimientosAgrupadosPorFecha(filtros = {}) {
  const movements = await listarMovimientos(filtros);
  const grupos = {};
  const sueltos = [];

  for (const m of movements) {
    const gid = m.grupoId;
    if (gid) {
      if (!grupos[gid]) grupos[gid] = { padre: null, hijos: [] };
      grupos[gid].hijos.push(m);
    } else {
      sueltos.push(m);
    }
  }

  // Construir padre para cada grupo (usar el primer hijo como referencia)
  for (const gid in grupos) {
    const hijos = grupos[gid].hijos;
    const primero = hijos[0];
    grupos[gid].padre = {
      id: "grupo_" + gid,
      fecha: primero.fecha,
      grupoId: gid,
      descripcion: primero.descripcion || "",
      monto: hijos.reduce((a, h) => a + (Number(h.monto) || 0), 0),
      esGrupo: true,
      hijos,
    };
  }

  // Agrupar todo por fecha
  const porFecha = {};
  const agregar = (item) => {
    const fecha = item.fecha;
    if (!porFecha[fecha]) porFecha[fecha] = [];
    porFecha[fecha].push(item);
  };

  // Grupos primero, luego sueltos
  for (const gid in grupos) agregar(grupos[gid].padre);
  for (const m of sueltos) agregar(m);

  // Dentro de cada día: grupos antes que sueltos, fecha desc, id desc
  for (const fecha in porFecha) {
    porFecha[fecha].sort((a, b) => {
      const aGrupo = !!a.esGrupo;
      const bGrupo = !!b.esGrupo;
      if (aGrupo !== bGrupo) return aGrupo ? -1 : 1;
      if (b.fecha !== a.fecha) return b.fecha < a.fecha ? -1 : b.fecha > a.fecha ? 1 : 0;
      return Number(b.id || b.id.replace("grupo_", "")) - Number(a.id || a.id.replace("grupo_", ""));
    });
  }

  return porFecha;
}
