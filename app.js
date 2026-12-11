/* ==========================================================================
   VICEL Finanzas — Aplicación principal
   Lógica de las 7 secciones, 10 modales, navegación, formularios, gráficos,
   PDF, Drive, PWA. Especificación funcional completa.
   ========================================================================== */
import {
  APP_NAME,
  DEFAULT_CATEGORIES,
  DEFAULT_ACCOUNTS,
  formatearMonto,
  formatearFechaMostrar,
  formatearFechaCorta,
  leerPreferencias,
  guardarPreferencia,
  toast,
  confirmar,
  optionCategoria,
  generarId,
  saldoCategoria,
  saldoCuenta,
  claseMontoPorTipo,
  mesYYYYMM,
  mesLabel,
  sumarMeses,
  hoyYYYYMMDD,
} from "./config.js";
import * as db from "./db.js";
import * as auth from "./auth.js";
import {
  initLenis,
  initGSAP,
  animarLanding,
  transicionSeccion,
  activarRevealsScroll,
  animarValorNumerico,
  actualizarFAB,
  getLenis,
} from "./animations.js";

/* ==========================================================================
   Estado de la aplicación
   ========================================================================== */
let seccionActual = "resumen";
let mesActual = hoyYYYYMMDD().slice(0, 7); // YYYY-MM
let mesActualPrestamos = hoyYYYYMMDD().slice(0, 7);
let mesActualStats = hoyYYYYMMDD().slice(0, 7);

let prefs = leerPreferencias();

let categorias = [];
let cuentas = [];
let movimientos = [];
let prestamos = [];
let metas = [];

/* Gráficos */
let chartDona = null;
let chartDonaS = null;
let chartBarras = null;

/* Modal abierta actualmente (para cerrar con ESC) */
let modalAbierta = null;

/* ==========================================================================
   Inicialización
   ========================================================================== */
document.addEventListener("DOMContentLoaded", async () => {
  // GSAP + Lenis
  initGSAP();
  initLenis();
  animarLanding();
  activarRevealsScroll();

  // Preferencias en el DOM
  document.body.classList.toggle("privacidad", prefs.privacidad);
  document.body.classList.toggle("daltonico", prefs.daltonico);
  const tDaltonico = document.getElementById("toggleDaltonico");
  const tPrivacidad = document.getElementById("togglePrivacidad");
  if (tDaltonico) tDaltonico.checked = prefs.daltonico;
  if (tPrivacidad) tPrivacidad.checked = prefs.privacidad;

  // Inicializar DB
  await db.inicializarDatosPorDefecto();
  await cargarDatos();

  // Google Auth (se carga async vía script)
  auth.initAuth();

  // Event listeners globales
  setupNavegacion();
  setupModales();
  setupFab();
  setupCalendario();
  setupPWA();

  // ESC para cerrar modales
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modalAbierta) {
      cerrarModal(modalAbierta);
    }
  });

  // Entrar en form avanza al siguiente campo / envía en el último (6.5)
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && modalAbierta) {
      const form = document.getElementById(modalAbierta).querySelector("form");
      if (!form) return;
      const inputs = Array.from(form.querySelectorAll("input, select, textarea")).filter(
        (el) => !el.readOnly && el.type !== "hidden"
      );
      const idx = inputs.indexOf(document.activeElement);
      if (idx === -1) return;
      if (idx < inputs.length - 1) {
        e.preventDefault();
        inputs[idx + 1].focus();
      } else {
        e.preventDefault();
        form.requestSubmit?.();
      }
    }
  });

  // Landing: botones
  document.getElementById("btnLogin").addEventListener("click", async () => {
    const ok = await auth.loginGoogle();
    if (ok) {
      document.getElementById("landing").hidden = true;
      document.getElementById("app").hidden = false;
      gsapEntradaApp();
    }
  });

  document.getElementById("btnTrial").addEventListener("click", async () => {
    await auth.modoPrueba();
    await db.limpiarTodosLosDatos();
    await db.inicializarDatosPorDefecto();
    await cargarDatos();
    document.getElementById("landing").hidden = true;
    document.getElementById("app").hidden = false;
    gsapEntradaApp();
  });
});

function gsapEntradaApp() {
  if (typeof gsap === "undefined") return;
  gsap.from("#app", { autoAlpha: 0, y: 30, duration: 0.6, ease: "power3.out" });
}

/* ==========================================================================
   Carga de datos desde DB
   ========================================================================== */
async function cargarDatos() {
  categorias = await db.listarCategorias({ incluirOcultas: false });
  cuentas = await db.listarCuentas();
  metas = await db.listarMetas();
  renderizarTodasLasSecciones();
}

/* ==========================================================================
   Navegación entre secciones
   ========================================================================== */
function setupNavegacion() {
  // Sidebar + dock: click en sección
  document.querySelectorAll('[data-section]').forEach((btn) => {
    btn.addEventListener("click", () => {
      const section = btn.dataset.section;
      if (section === seccionActual) return;
      irASecion(section);
    });
  });

  // Hoja de perfil
  const btnProfile = document.getElementById("btnProfile");
  const btnProfileMobile = document.getElementById("btnProfileMobile");
  const sheet = document.getElementById("profileSheet");
  const backdrop = document.getElementById("profileBackdrop");
  const closeSheet = document.getElementById("profileClose");

  const abrirSheet = () => { sheet.hidden = false; document.body.style.overflow = "hidden"; };
  const cerrarSheet = () => { sheet.hidden = true; document.body.style.overflow = ""; };

  btnProfile?.addEventListener("click", (e) => { e.stopPropagation(); abrirSheet(); });
  btnProfileMobile?.addEventListener("click", (e) => { e.stopPropagation(); abrirSheet(); });
  closeSheet?.addEventListener("click", cerrarSheet);
  backdrop?.addEventListener("click", cerrarSheet);

  // Acciones dentro de la hoja de perfil
  document.getElementById("sheetEditProfile")?.addEventListener("click", () => { cerrarSheet(); toast("info", "Perfil (solo lectura en esta versión)"); });
  document.getElementById("sheetCategorias")?.addEventListener("click", () => { cerrarSheet(); irASecion("categorias"); });
  document.getElementById("sheetConfig")?.addEventListener("click", () => { cerrarSheet(); irASecion("configuracion"); });
  document.getElementById("sheetLogout")?.addEventListener("click", async () => {
    cerrarSheet();
    await auth.logoutGoogle();
    document.getElementById("app").hidden = true;
    document.getElementById("landing").hidden = false;
    gsap.from("#landing", { autoAlpha: 0, y: 20, duration: 0.4 });
  });
}

function irASecion(sectionId) {
  transicionSeccion(sectionId, () => {
    seccionActual = sectionId;
    switch (sectionId) {
      case "resumen": renderResumen(); break;
      case "movimientos": renderMovimientos(); break;
      case "prestamos": renderPrestamos(); break;
      case "metas": renderMetas(); break;
      case "estadisticas": renderEstadisticas(); break;
      case "categorias": renderCategorias(); break;
      case "configuracion": renderConfiguracion(); break;
    }
    const l = getLenis();
    if (l) l.resize();
  });
}

function setupFab() {
  // FAB resumen / movimientos: menú emergente de 4 opciones
  const btnAddResumen = document.getElementById("btnAddResumen");
  const btnAddMov = document.getElementById("btnAddMov");

  const abrirMenuAgregar = (e) => {
    e.stopPropagation();
    // Remover menú previo
    const prev = document.querySelector(".fab-menu");
    if (prev) prev.remove();

    const menu = document.createElement("div");
    menu.className = "fab-menu";
    menu.innerHTML = `
      <div class="fab-menu__item" id="fabMovNormal">Movimiento normal</div>
      <div class="fab-menu__item" id="fabMovDividido">Dividido</div>
      <div class="fab-menu__item" id="fabMovRedondeo">Redondeo</div>
      <div class="fab-menu__item" id="fabMovIntercambio">Intercambio</div>
    `;
    // Posicionar sobre el botón clickeado
    const btn = e.currentTarget;
    const rect = btn.getBoundingClientRect();
    menu.style.top = (rect.top - menu.offsetHeight - 10) + "px";
    menu.style.left = (rect.left + rect.width / 2 - menu.offsetWidth / 2) + "px";
    document.body.appendChild(menu);

    // Animar entrada
    if (typeof gsap !== "undefined") {
      gsap.from(menu, { scale: 0.7, opacity: 0, y: 20, duration: 0.3, ease: "back.out(1.7)" });
    }

    const cerrar = () => menu.remove();
    document.addEventListener("click", cerrar, { once: true });
    menu.addEventListener("click", (ev) => ev.stopPropagation());

    menu.querySelector("#fabMovNormal")?.addEventListener("click", () => { cerrar(); abrirModalMovimiento(); });
    menu.querySelector("#fabMovDividido")?.addEventListener("click", () => { cerrar(); abrirModalDividido(); });
    menu.querySelector("#fabMovRedondeo")?.addEventListener("click", () => { cerrar(); abrirModalRedondeo(); });
    menu.querySelector("#fabMovIntercambio")?.addEventListener("click", () => { cerrar(); abrirModalIntercambio(); });
  };

  btnAddResumen?.addEventListener("click", abrirMenuAgregar);
  btnAddMov?.addEventListener("click", abrirMenuAgregar);

  document.getElementById("btnAddPrestamo")?.addEventListener("click", abrirModalPrestamo);
  document.getElementById("btnAddMeta")?.addEventListener("click", abrirModalMeta);
}

/* ==========================================================================
   5.1 RESUMEN (DASHBOARD)
   ========================================================================== */
async function renderResumen() {
  const prefs = leerPreferencias();
  movimientos = await db.listarMovimientos();

  // KPIs
  const saldoLiquido = movimientos.reduce((a, m) => a + (Number(m.monto) || 0), 0);

  // Préstamos pendientes
  const loansPend = await db.listarPrestamos({ soloPendientes: true });
  const porCobrar = loansPend.filter(l => l.tipo === "me_deben").reduce((a, l) => a + (Number(l.monto) || 0), 0);
  const porPagar = loansPend.filter(l => l.tipo === "yo_debo").reduce((a, l) => a + (Number(l.monto) || 0), 0);
  const patrimonio = saldoLiquido + porCobrar - porPagar;

  // Animar valores numéricos
  animarValorNumerico(document.getElementById("kpiSaldo"), saldoLiquido);
  animarValorNumerico(document.getElementById("kpiCobrar"), porCobrar);
  animarValorNumerico(document.getElementById("kpiPagar"), porPagar);
  animarValorNumerico(document.getElementById("kpiPatrimonio"), patrimonio);

  // Aplicar clase de signo según tipo (daltónico ya manejado en CSS)
  const cSaldo = document.getElementById("kpiSaldo");
  const cPatrimonio = document.getElementById("kpiPatrimonio");
  // (el formato ya lleva signo vía config)

  // Gráfico dona
  renderChartDona();

  // Categorías con saldo
  const catList = document.getElementById("categoriesList");
  catList.innerHTML = "";

  // Calcular saldos por categoría
  const catsConSaldo = await Promise.all(categorias.map(async (cat) => {
    const saldo = saldoCategoria(movimientos, cat.id);
    const presupuesto = cat.presupuesto || 0;
    const usadoMes = saldoCategoria(
      movimientos.filter(m => mesYYYYMM(m.fecha) === mesActual),
      cat.id
    );
    return { ...cat, saldo, presupuesto, usadoMes };
  }));

  // Ordenar por orden guardado (ya vienen ordenadas de DB)
  catsConSaldo.forEach((cat, i) => {
    const excede = cat.presupuesto && cat.usadoMes > cat.presupuesto;
    const row = document.createElement("div");
    row.className = "category-row" + (excede ? " category-row--excede" : "");
    row.setAttribute("draggable", "true");
    row.dataset.id = cat.id;
    row.innerHTML = `
      <div class="category__info">
        <div class="category__dot" style="background:${cat.color}"></div>
        <div>
          <div class="category__name">${cat.nombre}</div>
          ${cat.presupuesto
            ? `<div class="category__budget">Presupuesto: ${formatearMonto(cat.presupuesto, {privacidad:prefs.privacidad})} · Usado: ${formatearMonto(cat.usadoMes, {privacidad:prefs.privacidad})}</div>`
            : ""}
        </div>
      </div>
      <div class="category__balance ${claseMontoPorTipo(cat.saldo >= 0 ? "ingreso" : "egreso")}">
        ${formatearMonto(cat.saldo, { privacidad: prefs.privacidad, daltonico: prefs.daltonico })}
      </div>
    `;
    catList.appendChild(row);
  });

  setupDragDropCategorias(catList);

  // Cuentas con verificación
  const accList = document.getElementById("accountsList");
  accList.innerHTML = "";
  cuentas = await db.listarCuentas();
  cuentas.forEach((cuenta) => {
    const saldoCalc = saldoCuenta(movimientos, cuenta.nombre);
    const saldoReal = cuenta.saldoReal;
    let diff = null;
    let estado = "pending";
    if (saldoReal !== null && saldoReal !== undefined) {
      diff = saldoReal - saldoCalc;
      estado = Math.abs(diff) < 0.005 ? "verificado" : (diff > 0 ? "sobra" : "falta");
    }
    const row = document.createElement("div");
    row.className = "account-row";
    row.innerHTML = `
      <div class="account__info">
        <div class="account__dot" style="background:${cuenta.color}"></div>
        <div class="account__name">${cuenta.nombre}</div>
        <span class="account__verify ${estado === "verificado" ? "" : "account__verify--pending"}">
          ${estado === "verificado" ? "✓ Verificado" : saldoReal === null ? "Sin verificar" : "Verificar saldo"}
        </span>
      </div>
      <div class="account__right">
        <div class="account__balance ${claseMontoPorTipo(saldoCalc >= 0 ? "ingreso" : "egreso")}">
          ${formatearMonto(saldoCalc, { privacidad: prefs.privacidad, daltonico: prefs.daltonico })}
        </div>
        ${saldoReal !== null ? `<div class="account__diff">Real: ${formatearMonto(saldoReal, { privacidad: prefs.privacidad })} · Diferencia: ${formatearMonto(diff, { privacidad: prefs.privacidad, absoluto: true })}</div>` : ""}
      </div>
    `;
    row.onclick = () => editarSaldoRealCuenta(cuenta);
    accList.appendChild(row);
  });

  // Verificación total
  const algunaVerificada = cuentas.some(c => c.saldoReal !== null);
  // (se podría mostrar un banner; por simplicidad se muestra en cada cuenta)
}

function setupDragDropCategorias(container) {
  let dragSrc = null;

  container.addEventListener("dragstart", (e) => {
    dragSrc = e.target.closest(".category-row");
    if (!dragSrc) return;
    dragSrc.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", dragSrc.dataset.id);
  });

  container.addEventListener("dragend", (e) => {
    if (dragSrc) dragSrc.classList.remove("dragging");
    dragSrc = null;
  });

  container.addEventListener("dragover", (e) => {
    e.preventDefault();
    const afterElement = getDragAfterElement(container, e.clientY);
    const dragging = document.querySelector(".dragging");
    if (!dragging) return;
    if (afterElement == null) {
      container.appendChild(dragging);
    } else {
      container.insertBefore(dragging, afterElement);
    }
  });

  container.addEventListener("drop", async (e) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain");
    if (!id || !dragSrc) return;
    // Nuevo orden según posición en el DOM
    const filas = Array.from(container.querySelectorAll(".category-row"));
    const ordenIds = filas.map(f => f.dataset.id);
    await db.guardarOrdenCategorias(ordenIds);
    toast("success", "Orden de categorías guardado");
  });
}

function getDragAfterElement(container, y) {
  const elementos = [...container.querySelectorAll(".category-row:not(.dragging)")];
  return elementos.reduce((closest, child) => {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) return { offset, element: child };
    return closest;
  }, { offset: Number.NEGATIVE_INFINITY }).element;
}

async function editarSaldoRealCuenta(cuenta) {
  const nuevo = prompt(`Saldo real para "${cuenta.nombre}"\nSaldo calculado: ${saldoCuenta(await db.listarMovimientos(), cuenta.nombre).toLocaleString("es-ES", {minimumFractionDigits:2})}$\nIngrese el monto real:`, cuenta.saldoReal || "");
  if (nuevo === null) return;
  const num = parseFloat(nuevo.replace(/[^0-9.-]/g, ""));
  if (isNaN(num)) { toast("error", "Monto inválido"); return; }
  await db.setSaldoRealCuenta(cuenta.id, num);
  await cargarDatos();
  renderResumen();
  toast("success", "Saldo real actualizado");
}

/* ==========================================================================
   5.2 MOVIMIENTOS
   ========================================================================== */
let filtroTipo = "todos";
let filtroCategoriaId = "";
let filtroCuenta = "";
let busquedaDesc = "";
let verTodosMov = false;

async function renderMovimientos() {
  // Cargar selectores
  await cargarSelectoresMovimientos();

  const prefs = leerPreferencias();
  const lista = document.getElementById("movementsList");
  lista.innerHTML = "";

  const data = await db.listarMovimientos({
    filtroTipo,
    filtroCategoria: filtroCategoriaId || undefined,
    filtroCuenta: filtroCuenta || undefined,
    busqueda: busquedaDesc || undefined,
    mesYYYYMM: verTodosMov ? undefined : mesActual,
    verTodos: verTodosMov,
  });

  // Excluir préstamos y grupos especiales de la lista normal? No: especificación muestra todos los movimientos.
  // Pero se agrupan los especiales.

  const porFecha = await db.movimientosAgrupadosPorFecha({
    filtroTipo,
    filtroCategoria: filtroCategoriaId || undefined,
    filtroCuenta: filtroCuenta || undefined,
    busqueda: busquedaDesc || undefined,
    mesYYYYMM: verTodosMov ? undefined : mesActual,
    verTodos: verTodosMov,
  });

  const fechas = Object.keys(porFecha).sort().reverse();

  if (fechas.length === 0) {
    lista.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__icon">📭</div>
        <div class="empty-state__title">Sin movimientos</div>
        <div class="empty-state__desc">Aún no hay movimientos en este período.</div>
      </div>`;
    document.getElementById("labelMes").textContent = mesLabel(mesActual + "-01");
    return;
  }

  fechas.forEach((fecha) => {
    const items = porFecha[fecha];
    const dayBlock = document.createElement("div");
    dayBlock.className = "movements-day";

    const header = document.createElement("div");
    header.className = "movements-day__header";
    const d = new Date(fecha + "T00:00:00");
    const esHoy = fecha === hoyYYYYMMDD();
    header.innerHTML = `
      <div class="movements-day__label">${formatearFechaMostrar(fecha)}${esHoy ? " · Hoy" : ""}</div>
    `;
    dayBlock.appendChild(header);

    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "movement-item" + (item.esGrupo ? " group-parent" : "");
      const monto = Number(item.monto) || 0;
      const esIngreso = monto > 0;
      const tipoClase = esIngreso ? "movement__amount--ingreso" : "movement__amount--egreso";

      let html = `
        <div class="movement__main">
          <div class="movement__avatar">${item.esGrupo ? "📦" : "•"}</div>
          <div class="movement__text">
            <div class="movement__desc">${item.esGrupo ? "Grupo: " + item.grupoId.replace(/_/g, " ") : (item.descripcion || "(sin descripción)")}</div>
            <div class="movement__meta">${formatearFechaCorta(item.fecha)} · ${item.cuenta || "Sin cuenta"}</div>
          </div>
        </div>
        <div class="movement__amount ${tipoClase}">${formatearMonto(monto, { privacidad: prefs.privacidad, daltonico: prefs.daltonico })}</div>
      `;

      if (item.esGrupo) {
        html += `<span class="movement__group-badge">${item.grupoId.split("_")[0].toUpperCase()}</span>`;
      }

      row.innerHTML = html;

      if (item.esGrupo) {
        // Botones expandir/colapsar/editar grupo
        const btns = document.createElement("div");
        btns.style.display = "flex";
        btns.style.gap = "0.4rem";
        btns.innerHTML = `
          <button class="btn--icon btn--sm" title="Expandir/Colapsar">▼</button>
          <button class="btn--icon btn--sm" title="Editar grupo">✎</button>
          <button class="btn--icon btn--sm" title="Eliminar grupo">🗑️</button>
        `;
        btns.querySelector("button:first-child")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const hijos = row.querySelector(".group-children");
          if (hijos) hijos.hidden = !hijos.hidden;
        });
        btns.querySelector("button:nth-child(2)")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          toast("info", "Edición de grupo (descripción se aplica a todos)");
        });
        btns.querySelector("button:last-child")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (confirmar("¿Eliminar todo el grupo y sus movimientos?")) {
            db.eliminarMovimientosPorGrupo(item.grupoId).then(() => { renderMovimientos(); toast("success", "Grupo eliminado"); });
          }
        });
        row.appendChild(btns);

        // Hijos (colapsables)
        const hijosBlock = document.createElement("div");
        hijosBlock.className = "group-children";
        hijosBlock.hidden = true;
        item.hijos.forEach((hijo) => {
          const hRow = document.createElement("div");
          hRow.className = "movement-item";
          const hm = Number(hijo.monto) || 0;
          const hEsIngreso = hm > 0;
          const hClase = hEsIngreso ? "movement__amount--ingreso" : "movement__amount--egreso";
          hRow.innerHTML = `
            <div class="movement__main">
              <div class="movement__avatar">•</div>
              <div class="movement__text">
                <div class="movement__desc">${hijo.descripcion || "(sin descripción)"}</div>
                <div class="movement__meta">${formatearFechaCorta(hijo.fecha)} · ${hijo.cuenta || "Sin cuenta"} · ${hijo.categoriaId ? (categorias.find(c=>c.id===hijo.categoriaId)?.nombre||"") : "Sin categoría"}</div>
              </div>
            </div>
            <div class="movement__amount ${hClase}">${formatearMonto(hm, { privacidad: prefs.privacidad, daltonico: prefs.daltonico })}</div>
            <div style="display:flex; gap:0.4rem;">
              <button class="btn--icon btn--sm" title="Editar">✎</button>
              <button class="btn--icon btn--sm" title="Eliminar">🗑️</button>
            </div>
          `;
          hRow.querySelector("button:last-child")?.addEventListener("click", (ev) => {
            ev.stopPropagation();
            if (confirmar("¿Eliminar este movimiento?")) {
              db.eliminarMovimiento(hijo.id).then(() => { renderMovimientos(); toast("success", "Movimiento eliminado"); });
            }
          });
          hijosBlock.appendChild(hRow);
        });
        dayBlock.appendChild(row);
        dayBlock.appendChild(hijosBlock);
      } else {
        // Acciones individuales
        const btns = document.createElement("div");
        btns.style.display = "flex";
        btns.style.gap = "0.4rem";
        btns.innerHTML = `
          <button class="btn--icon btn--sm" title="Editar">✎</button>
          <button class="btn--icon btn--sm" title="Eliminar">🗑️</button>
        `;
        btns.querySelector("button:first-child")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          editarMovimiento(item.id);
        });
        btns.querySelector("button:last-child")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (confirmar("¿Eliminar este movimiento?")) {
            db.eliminarMovimiento(item.id).then(() => { renderMovimientos(); toast("success", "Movimiento eliminado"); });
          }
        });
        row.appendChild(btns);
        dayBlock.appendChild(row);
      }
    });

    lista.appendChild(dayBlock);
  });

  document.getElementById("labelMes").textContent = mesLabel(mesActual + "-01");
}

async function cargarSelectoresMovimientos() {
  // Categorías
  const selCat = document.getElementById("filtroCategoria");
  const cats = await db.listarCategorias();
  selCat.innerHTML = '<option value="">Todas categorías</option>';
  cats.forEach(c => {
    selCat.innerHTML += `<option value="${c.id}">${c.nombre}</option>`;
  });

  // Cuentas
  const selAcc = document.getElementById("filtroCuenta");
  const accs = await db.listarCuentas();
  selAcc.innerHTML = '<option value="">Todas cuentas</option>';
  accs.forEach(a => { selAcc.innerHTML += `<option value="${a.nombre}">${a.nombre}</option>`; });
}

document.getElementById("filtroTipo")?.addEventListener("change", (e) => { filtroTipo = e.target.value; renderMovimientos(); });
document.getElementById("filtroCategoria")?.addEventListener("change", (e) => { filtroCategoriaId = e.target.value; renderMovimientos(); });
document.getElementById("filtroCuenta")?.addEventListener("change", (e) => { filtroCuenta = e.target.value; renderMovimientos(); });
document.getElementById("buscarDesc")?.addEventListener("input", (e) => { busquedaDesc = e.target.value; renderMovimientos(); });
document.getElementById("mesAnterior")?.addEventListener("click", () => { mesActual = sumarMeses(mesActual + "-01", -1).slice(0, 7); renderMovimientos(); });
document.getElementById("mesSiguiente")?.addEventListener("click", () => { mesActual = sumarMeses(mesActual + "-01", 1).slice(0, 7); renderMovimientos(); });
document.getElementById("btnVerTodos")?.addEventListener("click", () => { verTodosMov = !verTodosMov; document.getElementById("btnVerTodos").classList.toggle("btn--ghost--active"); renderMovimientos(); });
document.getElementById("btnLimpiarFiltros")?.addEventListener("click", () => {
  filtroTipo = "todos"; filtroCategoriaId = ""; filtroCuenta = ""; busquedaDesc = ""; verTodosMov = false;
  document.getElementById("filtroTipo").value = "todos";
  document.getElementById("filtroCategoria").value = "";
  document.getElementById("filtroCuenta").value = "";
  document.getElementById("buscarDesc").value = "";
  document.getElementById("btnVerTodos").classList.remove("btn--ghost--active");
  renderMovimientos();
});

document.getElementById("btnCalendario")?.addEventListener("click", () => abrirCalendario((fecha) => {
  mesActual = fecha.slice(0, 7);
  renderMovimientos();
}));

/* ==========================================================================
   MODALES DE MOVIMIENTO (1, 2, 3, 4)
   ========================================================================== */

/* 1. Movimiento normal */
function abrirModalMovimiento(editarId = null) {
  const modal = document.getElementById("modalMovimiento");
  const form = document.getElementById("formMovimiento");
  if (editarId) {
    form.reset();
    // Cargar datos
    db.obtenerMovimiento(editarId).then((m) => {
      document.getElementById("movFecha").value = m.fecha;
      document.getElementById("movTipo").value = Number(m.monto) >= 0 ? "ingreso" : "egreso";
      document.getElementById("movMonto").value = Math.abs(Number(m.monto));
      document.getElementById("movDescripcion").value = m.descripcion || "";
      document.getElementById("movCuenta").value = m.cuenta || "";
      llenarSelectCategoriasModal("movCategoria", m.categoriaId);
    });
  } else {
    form.reset();
    document.getElementById("movFecha").value = hoyYYYYMMDD();
    llenarSelectCategoriasModal("movCategoria");
    llenarSelectCuentasModal("movCuenta");
  }
  llenarSelectCuentasModal("movCuenta");
  abrirModal("modalMovimiento");

  form.onsubmit = async (e) => {
    e.preventDefault();
    const fecha = document.getElementById("movFecha").value;
    const tipo = document.getElementById("movTipo").value;
    const monto = parseFloat(document.getElementById("movMonto").value);
    const cat = document.getElementById("movCategoria").value;
    const cuenta = document.getElementById("movCuenta").value || null;
    const desc = document.getElementById("movDescripcion").value || "";

    if (!fecha || !monto || monto <= 0) { toast("error", "Fecha y monto inválidos"); return; }

    const movimiento = { fecha, categoriaId: cat || null, monto: tipo === "egreso" ? -monto : monto, descripcion: desc, cuenta };

    if (editarId) {
      await db.actualizarMovimiento(editarId, movimiento);
    } else {
      await db.crearMovimiento(movimiento);
      auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
    }
    cerrarModal("modalMovimiento");
    await cargarDatos();
    if (seccionActual === "resumen") renderResumen();
    if (seccionActual === "movimientos") renderMovimientos();
    toast("success", editarId ? "Movimiento actualizado" : "Movimiento guardado");
  };
}

/* 2. Movimiento dividido */
let splitLineas = [];

function abrirModalDividido() {
  const modal = document.getElementById("modalDividido");
  const form = document.getElementById("formDividido");
  form.reset();
  document.getElementById("divFecha").value = hoyYYYYMMDD();
  splitLineas = [
    { id: generarId(), categoriaId: null, monto: 0 },
    { id: generarId(), categoriaId: null, monto: 0 },
  ];
  renderSplitLineas();
  llenarSelectCategoriasModal("divCategoriaTemp"); // placeholder
  llenarSelectCuentasModal("divCuenta");
  abrirModal("modalDividido");

  document.getElementById("btnAddSplitLine")?.addEventListener("click", () => {
    splitLineas.push({ id: generarId(), categoriaId: null, monto: 0 });
    renderSplitLineas();
    calcularSplit();
  });

  document.getElementById("divMontoTotal")?.addEventListener("input", calcularSplit);

  form.onsubmit = async (e) => {
    e.preventDefault();
    const fecha = document.getElementById("divFecha").value;
    const tipo = document.getElementById("divTipo").value;
    const montoTotal = parseFloat(document.getElementById("divMontoTotal").value);
    const cuenta = document.getElementById("divCuenta").value || null;
    const desc = document.getElementById("divDescripcion").value || "";

    if (!fecha || !montoTotal || montoTotal <= 0) { toast("error", "Datos inválidos"); return; }
    if (splitLineas.length < 2) { toast("error", "Se requieren al menos 2 líneas"); return; }

    const restante = montoTotal - splitLineas.reduce((a, l) => a + (Number(l.monto) || 0), 0);
    if (Math.abs(restante) > 0.005) { toast("error", "El restante debe ser cero"); return; }

    const grupoId = "split_" + generarId();
    for (const l of splitLineas) {
      if (!l.categoriaId || !l.monto || l.monto <= 0) continue;
      await db.crearMovimiento({
        fecha, categoriaId: l.categoriaId, monto: tipo === "egreso" ? -Number(l.monto) : Number(l.monto),
        descripcion: desc, cuenta, grupoId,
      });
    }
    auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
    cerrarModal("modalDividido");
    await cargarDatos();
    if (seccionActual === "movimientos") renderMovimientos();
    if (seccionActual === "resumen") renderResumen();
    toast("success", "Movimiento dividido creado");
  };
}

function renderSplitLineas() {
  const cont = document.getElementById("splitLinesContainer");
  cont.innerHTML = "";
  splitLineas.forEach((l, i) => {
    const div = document.createElement("div");
    div.className = "split-line";
    div.innerHTML = `
      <select class="form__input form__select-cat" data-idx="${i}"></select>
      <div class="input-with-suffix">
        <input type="number" class="form__input" data-idx="${i}" min="0" step="0.01" placeholder="0,00" />
        <span class="input-suffix">$</span>
      </div>
      <button class="btn--sm" title="Eliminar línea">🗑️</button>
    `;
    const sel = div.querySelector("select");
    const inp = div.querySelector("input");
    inp.value = l.monto;
    sel.value = l.categoriaId || "";
    llenarSelectCategoriasModal(sel, l.categoriaId);
    sel.addEventListener("change", (ev) => { splitLineas[i].categoriaId = ev.target.value || null; });
    inp.addEventListener("input", (ev) => { splitLineas[i].monto = parseFloat(ev.target.value) || 0; calcularSplit(); });
    div.querySelector("button")?.addEventListener("click", () => {
      splitLineas = splitLineas.filter((_, j) => j !== i);
      renderSplitLineas();
      calcularSplit();
    });
    cont.appendChild(div);
  });
}

function calcularSplit() {
  const total = parseFloat(document.getElementById("divMontoTotal").value) || 0;
  const repartido = splitLineas.reduce((a, l) => a + (Number(l.monto) || 0), 0);
  const restante = total - repartido;
  document.getElementById("splitTotal").textContent = formatearMonto(total);
  document.getElementById("splitRepartido").textContent = formatearMonto(repartido);
  const elRestante = document.getElementById("splitRestante");
  elRestante.textContent = formatearMonto(restante);
  elRestante.style.color = Math.abs(restante) < 0.005 ? "var(--success)" : "var(--danger)";
  document.getElementById("modalDivSave").disabled = splitLineas.length < 2 || Math.abs(restante) > 0.005;
}

/* 3. Redondeo */
function abrirModalRedondeo() {
  const modal = document.getElementById("modalRedondeo");
  const form = document.getElementById("formRedondeo");
  form.reset();
  document.getElementById("redFecha").value = hoyYYYYMMDD();
  llenarSelectCategoriasModal("redOrigen");
  llenarSelectCategoriasModal("redDestino");
  llenarSelectCuentasModal("redCuenta");
  abrirModal("modalRedondeo");

  form.onsubmit = async (e) => {
    e.preventDefault();
    const fecha = document.getElementById("redFecha").value;
    const monto = parseFloat(document.getElementById("redMonto").value);
    const origen = document.getElementById("redOrigen").value;
    const destino = document.getElementById("redDestino").value;
    const cuenta = document.getElementById("redCuenta").value || null;

    if (!fecha || !monto || monto <= 0) { toast("error", "Datos inválidos"); return; }
    if (origen === destino) { toast("error", "Origen y destino deben ser diferentes"); return; }

    const grupoId = "redondeo_" + generarId();
    const montoNeg = -monto;
    // Origen: egreso; Destino: ingreso (especificación: se resta de una y se suma a otra)
    await db.crearMovimiento({ fecha, categoriaId: origen, monto: montoNeg, descripcion: "REDONDEO", cuenta, grupoId });
    await db.crearMovimiento({ fecha, categoriaId: destino, monto: monto, descripcion: "REDONDEO", cuenta, grupoId });
    auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
    cerrarModal("modalRedondeo");
    await cargarDatos();
    if (seccionActual === "movimientos") renderMovimientos();
    if (seccionActual === "resumen") renderResumen();
    toast("success", "Redondeo realizado");
  };
}

/* 4. Intercambio (3 pasos) */
let intercambio = { paso: 1, datos: {} };

function abrirModalIntercambio() {
  const modal = document.getElementById("modalIntercambio");
  intercambio = { paso: 1, datos: {} };
  document.getElementById("intStep1")?.classList.add("int-step--active");
  document.getElementById("intStep2")?.classList.remove("int-step--active");
  document.getElementById("intStep3")?.classList.remove("int-step--active");
  document.getElementById("intStep1")?.removeAttribute("hidden");
  document.getElementById("intStep2")?.setAttribute("hidden", "true");
  document.getElementById("intStep3")?.setAttribute("hidden", "true");
  document.getElementById("intBtnBack")?.setAttribute("hidden", "true");
  document.getElementById("intBtnNext")?.removeAttribute("hidden");
  document.getElementById("intBtnConfirm")?.setAttribute("hidden", "true");

  llenarSelectCategoriasModal("intCatA");
  llenarSelectCuentasModal("intCuentaA");
  llenarSelectCategoriasModal("intCatB");
  llenarSelectCuentasModal("intCuentaB");
  document.getElementById("intFecha").value = hoyYYYYMMDD();

  const btnNext = document.getElementById("intBtnNext");
  const btnBack = document.getElementById("intBtnBack");
  const btnConfirm = document.getElementById("intBtnConfirm");
  if (btnNext) btnNext.onclick = () => {
    const fecha = document.getElementById("intFecha").value;
    const monto = parseFloat(document.getElementById("intMonto").value);
    const catA = document.getElementById("intCatA").value;
    const cuentaA = document.getElementById("intCuentaA").value || null;
    if (!fecha || !monto || monto <= 0 || !catA) { toast("error", "Completa el paso 1"); return; }
    intercambio.datos = { fecha, monto, catA, cuentaA };
    intercambio.paso = 2;
    mostrarPasoIntercambio();
  };
  if (btnBack) btnBack.onclick = () => {
    intercambio.paso = 1;
    mostrarPasoIntercambio();
  };
  if (btnConfirm) btnConfirm.onclick = async () => {
    const catB = document.getElementById("intCatB").value;
    const cuentaB = document.getElementById("intCuentaB").value || null;
    const desc = document.getElementById("intDescripcion").value || "";
    if (!catB) { toast("error", "Selecciona categoría B"); return; }

    const { fecha, monto, catA, cuentaA } = intercambio.datos;
    const grupoId = "intercambio_" + generarId();
    // 4 movimientos internos: A egreso, B ingreso, B egreso, A ingreso (neto 0 por categoría, mueve saldo entre cuentas)
    // Simplificación coherente: mover monto de A a B
    await db.crearMovimiento({ fecha, categoriaId: catA, monto: -monto, descripcion: desc || "INTERCAMBIO", cuenta: cuentaA, grupoId });
    await db.crearMovimiento({ fecha, categoriaId: catB, monto: monto, descripcion: desc || "INTERCAMBIO", cuenta: cuentaB, grupoId });
    await db.crearMovimiento({ fecha, categoriaId: catB, monto: -monto, descripcion: desc || "INTERCAMBIO", cuenta: cuentaB, grupoId });
    await db.crearMovimiento({ fecha, categoriaId: catA, monto: monto, descripcion: desc || "INTERCAMBIO", cuenta: cuentaA, grupoId });

    auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
    cerrarModal("modalIntercambio");
    await cargarDatos();
    if (seccionActual === "movimientos") renderMovimientos();
    if (seccionActual === "resumen") renderResumen();
    toast("success", "Intercambio realizado");
  };

  abrirModal("modalIntercambio");
}

function mostrarPasoIntercambio() {
  ["intStep1", "intStep2", "intStep3"].forEach((id, i) => {
    const el = document.getElementById(id);
    const step = document.querySelector(`.step[data-step="${i + 1}"]`);
    el?.setAttribute("hidden", i + 1 !== intercambio.paso ? "true" : null);
    el?.classList.toggle("int-step--active", i + 1 === intercambio.paso);
    step?.classList.toggle("step--active", i + 1 === intercambio.paso);
  });
  document.getElementById("intBtnBack")?.toggleAttribute("hidden", intercambio.paso === 1);
  document.getElementById("intBtnNext")?.toggleAttribute("hidden", intercambio.paso === 3);
  document.getElementById("intBtnConfirm")?.toggleAttribute("hidden", intercambio.paso !== 3);

  if (intercambio.paso === 3) {
    document.getElementById("intSumMonto").textContent = formatearMonto(intercambio.datos.monto);
    document.getElementById("intSumFecha").textContent = formatearFechaMostrar(intercambio.datos.fecha);
    const catA = categorias.find(c => c.id === intercambio.datos.catA);
    document.getElementById("intSumCatA").textContent = catA ? catA.nombre : "--";
    // catB se muestra al confirmar
  }
}

/* ==========================================================================
   5.3 PRÉSTAMOS
   ========================================================================== */
async function renderPrestamos() {
  const prefs = leerPreferencias();
  // Totales por persona (pendientes)
  const totales = await db.totalesPrestamosPorPersona();
  const totalesList = document.getElementById("loanTotalsList");
  totalesList.innerHTML = "";
  totales.forEach((t) => {
    const div = document.createElement("div");
    div.className = "loan-total-item";
    div.innerHTML = `
      <div class="loan-total__person">${t.persona}</div>
      <div>
        <div class="loan-total__amount">${formatearMonto(t.total, { privacidad: prefs.privacidad, daltonico: prefs.daltonico })}</div>
        <div class="loan-total__meta">${t.count} préstamo${t.count !== 1 ? "s" : ""}</div>
      </div>
    `;
    div.onclick = () => {
      // filtrar préstamos de esta persona
      busquedaPrestamo = t.persona;
      document.getElementById("buscarPrestamo").value = t.persona;
      renderPrestamos();
    };
    totalesList.appendChild(div);
  });

  // Lista de préstamos (pagados según mes)
  const loans = await db.listarPrestamos({
    busqueda: busquedaPrestamo || undefined,
    mesYYYYMM: mesActualPrestamos,
    soloPagados: true,
  });
  const pendientes = await db.listarPrestamos({ soloPendientes: true });

  const loansList = document.getElementById("loansList");
  loansList.innerHTML = "";

  // Mostrar pendientes primero, luego pagados del mes
  const todos = [...pendientes, ...loans];

  if (todos.length === 0) {
    loansList.innerHTML = `<div class="empty-state"><div class="empty-state__icon">🤝</div><div class="empty-state__title">Sin préstamos</div><div class="empty-state__desc">No hay préstamos en este período.</div></div>`;
    document.getElementById("labelMesP").textContent = mesLabel(mesActualPrestamos + "-01");
    return;
  }

  todos.forEach((l) => {
    const row = document.createElement("div");
    row.className = "loan-item";
    const estadoClase = l.estado === "pendiente" ? "loan__state--pendiente" : "loan__state--pagado";
    const estadoTexto = l.estado === "pendiente" ? "Pendiente" : "Pagado";
    row.innerHTML = `
      <div class="loan__main">
        <div class="loan__avatar">${l.persona.charAt(0).toUpperCase()}</div>
        <div>
          <div class="loan__person">${l.persona}</div>
          <div class="loan__meta">${formatearFechaCorta(l.fecha)} · ${l.cuenta || "Sin cuenta"} · ${l.tipo === "me_deben" ? "Me deben" : "Yo debo"}</div>
        </div>
      </div>
      <div class="loan__state ${estadoClase}">${estadoTexto}</div>
      <div class="loan__amount">${formatearMonto(l.monto, { privacidad: prefs.privacidad, daltonico: prefs.daltonico })}</div>
      <div class="loan-actions">
        <button class="btn--icon btn--sm" title="Editar">✎</button>
        <button class="btn--icon btn--sm" title="${l.estado === "pendiente" ? "Pagar/Cobrar" : "Revertir a pendiente"}">${l.estado === "pendiente" ? "💸" : "↩️"}</button>
        <button class="btn--icon btn--sm" title="PDF" onclick="appExportarPDF(${l.id})">📄</button>
        <button class="btn--icon btn--sm" title="Eliminar">🗑️</button>
      </div>
    `;

    row.querySelector("button:first-child")?.addEventListener("click", (ev) => { ev.stopPropagation(); editarPrestamo(l.id); });
    row.querySelector("button:nth-child(2)")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (l.estado === "pendiente") abrirModalPagarPrestamo(l.id);
      else revertirPrestamo(l.id);
    });
    row.querySelector("button:last-child")?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (confirmar("¿Eliminar préstamo y sus movimientos asociados?")) {
        db.eliminarPrestamo(l.id).then(async () => {
          if (l.movimientoCreacionId) await db.eliminarMovimiento(l.movimientoCreacionId);
          if (l.movimientoPagoId) await db.eliminarMovimiento(l.movimientoPagoId);
          renderPrestamos();
          toast("success", "Préstamo eliminado");
          auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
        });
      }
    });
    loansList.appendChild(row);
  });

  document.getElementById("labelMesP").textContent = mesLabel(mesActualPrestamos + "-01");
}

let busquedaPrestamo = "";
document.getElementById("buscarPrestamo")?.addEventListener("input", (e) => { busquedaPrestamo = e.target.value; renderPrestamos(); });
document.getElementById("mesAnteriorP")?.addEventListener("click", () => { mesActualPrestamos = sumarMeses(mesActualPrestamos + "-01", -1).slice(0, 7); renderPrestamos(); });
document.getElementById("mesSiguienteP")?.addEventListener("click", () => { mesActualPrestamos = sumarMeses(mesActualPrestamos + "-01", 1).slice(0, 7); renderPrestamos(); });
document.getElementById("btnCalendarioP")?.addEventListener("click", () => abrirCalendario((fecha) => { mesActualPrestamos = fecha.slice(0, 7); renderPrestamos(); }));

function abrirModalPrestamo() {
  const modal = document.getElementById("modalPrestamo");
  const form = document.getElementById("formPrestamo");
  form.reset();
  document.getElementById("loanFecha").value = hoyYYYYMMDD();
  llenarSelectCategoriasModal("loanCategoria");
  llenarSelectCuentasModal("loanCuenta");
  abrirModal("modalPrestamo");

  form.onsubmit = async (e) => {
    e.preventDefault();
    const tipo = document.getElementById("loanTipo").value;
    const persona = document.getElementById("loanPersona").value;
    const monto = parseFloat(document.getElementById("loanMonto").value);
    const fecha = document.getElementById("loanFecha").value;
    const categoria = document.getElementById("loanCategoria").value;
    const cuenta = document.getElementById("loanCuenta").value || null;
    const desc = document.getElementById("loanDescripcion").value || "";

    if (!persona || !monto || monto <= 0 || !fecha || !categoria) { toast("error", "Completa todos los campos"); return; }

    // Crear préstamo
    const prestamo = { persona, monto, fecha, tipo, categoria, cuenta, descripcion: desc };
    const prestamoId = await db.crearPrestamo(prestamo);

    // Generar movimiento asociado (especificación 9, regla 2)
    // "me deben" -> egreso; "yo debo" -> ingreso
    const montoMov = tipo === "me_deben" ? -monto : monto;
    const movId = await db.crearMovimiento({
      fecha, categoriaId: categoria, monto: montoMov, descripcion: `Préstamo: ${persona}`, cuenta, grupoId: null,
    });
    await db.actualizarPrestamo(prestamoId, { movimientoCreacionId: movId });

    auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
    cerrarModal("modalPrestamo");
    await cargarDatos();
    renderPrestamos();
    if (seccionActual === "resumen") renderResumen();
    toast("success", "Préstamo creado");
  };
}

function abrirModalPagarPrestamo(prestamoId) {
  db.obtenerPrestamo(prestamoId).then((l) => {
    const modal = document.getElementById("modalPagarPrestamo");
    document.getElementById("pagarPersona").textContent = l.persona;
    document.getElementById("pagarMonto").textContent = formatearMonto(l.monto);
    document.getElementById("pagarCategoria").textContent = l.categoria || "Sin categoría";
    document.getElementById("pagarFecha").value = hoyYYYYMMDD();
    llenarSelectCuentasModal("pagarCuenta");
    const form = document.getElementById("formPagarPrestamo");
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fechaPago = document.getElementById("pagarFecha").value;
      const cuentaPago = document.getElementById("pagarCuenta").value;
      if (!fechaPago || !cuentaPago) { toast("error", "Selecciona fecha y cuenta"); return; }

      // Movimiento de devolución inverso
      const montoMov = l.tipo === "me_deben" ? l.monto : -l.monto; // ingreso si me deben (me devuelven), egreso si yo debo (pago)
      await db.crearMovimiento({
        fecha: fechaPago, categoriaId: l.categoria, monto: montoMov, descripcion: `Pago préstamo: ${l.persona}`, cuenta: cuentaPago, grupoId: null,
      }).then(async (movPagoId) => {
        await db.actualizarPrestamo(prestamoId, { estado: "pagado", fechaPago, cuentaPago, movimientoPagoId: movPagoId });
        auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
        cerrarModal("modalPagarPrestamo");
        renderPrestamos();
        toast("success", "Préstamo marcado como pagado");
      });
    };
    abrirModal("modalPagarPrestamo");
  });
}

function revertirPrestamo(prestamoId) {
  if (!confirmar("¿Revertir a pendiente? Se borrará el movimiento de pago.")) return;
  db.obtenerPrestamo(prestamoId).then(async (l) => {
    if (l.movimientoPagoId) await db.eliminarMovimiento(l.movimientoPagoId);
    await db.actualizarPrestamo(prestamoId, { estado: "pendiente", fechaPago: null, cuentaPago: null, movimientoPagoId: null });
    auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
    renderPrestamos();
    toast("success", "Préstamo vuelto a pendiente");
  });
}

function editarPrestamo(id) {
  db.obtenerPrestamo(id).then((l) => {
    const modal = document.getElementById("modalEditarPrestamo");
    document.getElementById("editLoanId").value = l.id;
    document.getElementById("editLoanPersona").value = l.persona;
    document.getElementById("editLoanFecha").value = l.fecha;
    document.getElementById("editLoanCuenta").value = l.cuenta || "";
    document.getElementById("editLoanDescripcion").value = l.descripcion || "";
    document.getElementById("editLoanMonto").textContent = formatearMonto(l.monto);
    document.getElementById("editLoanTipo").textContent = l.tipo === "me_deben" ? "Me deben" : "Yo debo";
    document.getElementById("editLoanCategoria").textContent = l.categoria || "Sin categoría";
    llenarSelectCuentasModal("editLoanCuenta");
    const form = document.getElementById("formEditarPrestamo");
    form.onsubmit = async (e) => {
      e.preventDefault();
      await db.actualizarPrestamo(id, {
        persona: document.getElementById("editLoanPersona").value,
        fecha: document.getElementById("editLoanFecha").value,
        cuenta: document.getElementById("editLoanCuenta").value || null,
        descripcion: document.getElementById("editLoanDescripcion").value || "",
      });
      auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
      cerrarModal("modalEditarPrestamo");
      renderPrestamos();
      toast("success", "Préstamo actualizado");
    };
    abrirModal("modalEditarPrestamo");
  });
}

/* Exportar PDF por persona (especificación 5.3, punto Exportar PDF) */
window.appExportarPDF = async (prestamoId) => {
  const prestamo = await db.obtenerPrestamo(prestamoId);
  if (!prestamo) return;
  const prefs = leerPreferencias();

  const { jsPDF } = window.jspdf || {};
  if (!jsPDF) { toast("error", "jsPDF no disponible"); return; }

  const doc = new jsPDF();
  const nombreApp = APP_NAME;

  // Logo (texto dorado simulado)
  doc.setFontSize(22);
  doc.setTextColor(184, 134, 11); // dorado
  doc.text("VICEL", 20, 20);
  doc.setFontSize(10);
  doc.setTextColor(100, 100, 100);
  doc.text("Finanzas personales", 50, 22);

  doc.setFontSize(18);
  doc.setTextColor(30, 30, 30);
  doc.text("ESTADO DE CUENTA", 20, 45);
  doc.setFontSize(12);
  doc.setTextColor(80, 80, 80);
  doc.text("PRÉSTAMOS PENDIENTES", 20, 55);

  doc.setFontSize(10);
  doc.text(`Persona: ${prestamo.persona}`, 20, 70);
  doc.text(`Fecha de emisión: ${formatearFechaMostrar(hoyYYYYMMDD())}`, 20, 78);
  doc.text(`Cantidad de préstamos: 1`, 20, 86);

  // Tabla
  const filaY = 100;
  doc.setFontSize(9);
  doc.text("Fecha", 20, filaY);
  doc.text("Descripción", 60, filaY);
  doc.text("Cuenta", 120, filaY);
  doc.text("Monto", 170, filaY);

  doc.setDrawColor(200, 200, 200);
  doc.line(20, filaY + 2, 190, filaY + 2);

  doc.text(formatearFechaMostrar(prestamo.fecha), 20, filaY + 12);
  doc.text(prestamo.descripcion || "Préstamo", 60, filaY + 12);
  doc.text(prestamo.cuenta || "Sin cuenta", 120, filaY + 12);
  doc.text(formatearMonto(prestamo.monto, { privacidad: false }), 170, filaY + 12, { align: "right" });

  doc.line(20, filaY + 18, 190, filaY + 18);
  doc.text(`Total pendiente: ${formatearMonto(prestamo.monto, { privacidad: false })}`, 20, filaY + 30);

  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  doc.text(`${nombreApp} · ${formatearFechaMostrar(hoyYYYYMMDD())}`, 20, 280);

  const nombreArchivo = `estado_cuenta_${prestamo.persona.replace(/\s/g, "_")}.pdf`;

  if (navigator.share && esMovil()) {
    // Compartir en móvil (Web Share API)
    try {
      const blob = await doc.output("blob");
      const file = new File([blob], nombreArchivo, { type: "application/pdf" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "Estado de cuenta", text: `Préstamos pendientes de ${prestamo.persona}` });
        toast("success", "PDF compartido");
        return;
      }
    } catch (e) {
      console.error("Web Share falló:", e);
    }
  }
  // Descarga automática
  doc.save(nombreArchivo);
  toast("success", "PDF descargado");
};

/* ==========================================================================
   5.4 METAS
   ========================================================================== */
async function renderMetas() {
  const prefs = leerPreferencias();
  const metasLista = await db.listarMetas();
  const list = document.getElementById("goalsList");
  list.innerHTML = "";

  // Calcular progreso de cada meta
  const movimientos = await db.listarMovimientos();

  for (const meta of metasLista) {
    let progreso = 0;
    let restante = meta.costoTotal;
    if (meta.categoriaAnclaId) {
      progreso = saldoCategoria(movimientos, meta.categoriaAnclaId);
      if (progreso < 0) progreso = 0; // ingresos de la categoría ancla
    }
    restante = Math.max(0, meta.costoTotal - progreso);
    const pct = meta.costoTotal > 0 ? Math.min(100, (progreso / meta.costoTotal) * 100) : 0;

    const row = document.createElement("div");
    row.className = "goal-item";
    row.innerHTML = `
      <div class="goal__main">
        <div class="goal__name">${meta.nombre} ${meta.lograda ? '<span style="color:var(--success); font-weight:800"> ✓ Lograda</span>' : ""}</div>
        <div class="goal__meta">
          ${formatearMonto(progreso, { privacidad: prefs.privacidad })} / ${formatearMonto(meta.costoTotal, { privacidad: prefs.privacidad })}
          ${meta.categoriaAnclaId ? " · categoría ancla" : ""}
        </div>
        <div class="goal__progress">
          <div class="goal__progress-bar" style="width:${pct}%"></div>
        </div>
      </div>
      <div class="goal__amount ${meta.lograda ? "goal__done" : ""}">${formatearMonto(restante, { privacidad: prefs.privacidad })} restante</div>
      <div class="goal-actions">
        <button class="btn--icon btn--sm" title="Editar" onclick="appEditarMeta('${meta.id}')">✎</button>
        <button class="btn--icon btn--sm" title="${meta.lograda ? "Revertir" : "Lograr"}" onclick="appToggleMeta('${meta.id}', ${!meta.lograda})">${meta.lograda ? "↩️" : "✅"}</button>
        <button class="btn--icon btn--sm" title="Eliminar" onclick="appEliminarMeta('${meta.id}')">🗑️</button>
      </div>
    `;
    list.appendChild(row);
  }
}

window.appEditarMeta = async (id) => {
  const meta = await db.obtenerMeta(id);
  if (!meta) return;
  const modal = document.getElementById("modalMeta");
  document.getElementById("goalNombre").value = meta.nombre;
  document.getElementById("goalCosto").value = meta.costoTotal;
  document.getElementById("goalCategoriaAncla").value = meta.categoriaAnclaId || "";
  llenarSelectCategoriasModal("goalCategoriaAncla");
  const form = document.getElementById("formMeta");
  form.onsubmit = async (e) => {
    e.preventDefault();
    await db.actualizarMeta(id, {
      nombre: document.getElementById("goalNombre").value,
      costoTotal: parseFloat(document.getElementById("goalCosto").value) || 0,
      categoriaAnclaId: document.getElementById("goalCategoriaAncla").value || null,
    });
    auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
    cerrarModal("modalMeta");
    renderMetas();
    toast("success", "Meta actualizada");
  };
  abrirModal("modalMeta");
};

window.appToggleMeta = async (id, lograda) => {
  await db.actualizarMeta(id, { lograda });
  auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
  renderMetas();
  toast("success", lograda ? "Meta marcada como lograda" : "Meta vuelta a no lograda");
};

window.appEliminarMeta = async (id) => {
  if (!confirmar("¿Eliminar esta meta?")) return;
  await db.eliminarMeta(id);
  auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
  renderMetas();
  toast("success", "Meta eliminada");
};

function abrirModalMeta() {
  const modal = document.getElementById("modalMeta");
  const form = document.getElementById("formMeta");
  form.reset();
  llenarSelectCategoriasModal("goalCategoriaAncla");
  form.onsubmit = async (e) => {
    e.preventDefault();
    await db.crearMeta({
      nombre: document.getElementById("goalNombre").value,
      costoTotal: parseFloat(document.getElementById("goalCosto").value) || 0,
      categoriaAnclaId: document.getElementById("goalCategoriaAncla").value || null,
      lograda: false,
    });
    auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
    cerrarModal("modalMeta");
    await cargarDatos();
    renderMetas();
    toast("success", "Meta creada");
  };
  abrirModal("modalMeta");
}

/* ==========================================================================
   5.5 ESTADÍSTICAS
   ========================================================================== */
async function renderEstadisticas() {
  const prefs = leerPreferencias();
  const yyyyMM = mesActualStats;
  const inicio = yyyyMM + "-01";
  const finMes = sumarMeses(inicio, 1);
  const fin = finMes.slice(0, 7) + "-01";

  // Movimientos del mes (excluir préstamos y grupos especiales para estadísticas - regla 3 y 4)
  const todosMov = await db.listarMovimientos({ mesYYYYMM: yyyyMM });
  const idsPrestamo = new Set((await db.listarPrestamos()).map(l => l.movimientoCreacionId).filter(Boolean));
  idsPrestamo.add(...(await db.listarPrestamos()).map(l => l.movimientoPagoId).filter(Boolean));

  const movMes = todosMov.filter(m => {
    if (idsPrestamo.has(m.id)) return false;
    if (m.grupoId && (m.grupoId.startsWith("redondeo_") || m.grupoId.startsWith("intercambio_"))) return false;
    return true;
  });

  const gastado = movMes.filter(m => (Number(m.monto) || 0) < 0).reduce((a, m) => a + Math.abs(Number(m.monto) || 0), 0);
  const ingresado = movMes.filter(m => (Number(m.monto) || 0) > 0).reduce((a, m) => a + (Number(m.monto) || 0), 0);
  const balance = ingresado - gastado;

  const diasMes = diasEnMes(yyyyMM);
  const hoy = hoyYYYYMMDD();
  const diasTranscurridos = yyyyMM === hoy.slice(0, 7) ? parseInt(hoy.slice(8), 10) : diasMes;
  const promedioDiario = gastado / Math.max(1, diasTranscurridos);

  document.getElementById("statGasto").textContent = formatearMonto(-gastado, { privacidad: prefs.privacidad, daltonico: prefs.daltonico });
  document.getElementById("statIngreso").textContent = formatearMonto(ingresado, { privacidad: prefs.privacidad, daltonico: prefs.daltonico });
  document.getElementById("statBalance").textContent = formatearMonto(balance, { privacidad: prefs.privacidad, daltonico: prefs.daltonico });
  document.getElementById("statPromedio").textContent = formatearMonto(promedioDiario, { privacidad: prefs.privacidad, daltonico: prefs.daltonico });

  // Comparativa mensual
  const mesAnteriorStr = sumarMeses(inicio, -1).slice(0, 7);
  const movMesAnt = (await db.listarMovimientos({ mesYYYYMM: mesAnteriorStr })).filter(m => {
    if (idsPrestamo.has(m.id)) return false;
    if (m.grupoId && (m.grupoId.startsWith("redondeo_") || m.grupoId.startsWith("intercambio_"))) return false;
    return true;
  });
  const gastadoAnt = movMesAnt.filter(m => (Number(m.monto) || 0) < 0).reduce((a, m) => a + Math.abs(Number(m.monto) || 0), 0);

  const comp = document.getElementById("comparativeText");
  if (gastado === 0 && gastadoAnt === 0) {
    comp.textContent = "Sin datos en ninguno de los dos meses.";
    comp.style.color = "var(--text-muted)";
  } else {
    const dif = gastado - gastadoAnt;
    const pct = gastadoAnt > 0 ? (dif / gastadoAnt) * 100 : 0;
    const texto = pct > 5 ? `Gastaste ${formatearMonto(Math.abs(dif), {privacidad:false})} más que el mes anterior (${pct.toFixed(0)}% más). Mes anterior: ${formatearMonto(-gastadoAnt, {privacidad:false})}` :
                  pct < -5 ? `Gastaste ${formatearMonto(Math.abs(dif), {privacidad:false})} menos que el mes anterior (${Math.abs(pct).toFixed(0)}% menos). Mes anterior: ${formatearMonto(-gastadoAnt, {privacidad:false})}` :
                  `Gastaste prácticamente lo mismo que el mes anterior. Mes anterior: ${formatearMonto(-gastadoAnt, {privacidad:false})}`;
    comp.textContent = texto;
    comp.style.color = pct > 5 ? "var(--danger)" : (pct < -5 ? "var(--success)" : "var(--text)");
  }

  // Gráficos
  renderChartDonaS(movMes);
  renderChartBarras(movMes);
  renderRanking(movMes);
  renderTop5(movMes);

  document.getElementById("labelMesS").textContent = mesLabel(yyyyMM + "-01");
}

document.getElementById("mesAnteriorS")?.addEventListener("click", () => { mesActualStats = sumarMeses(mesActualStats + "-01", -1).slice(0, 7); renderEstadisticas(); });
document.getElementById("mesSiguienteS")?.addEventListener("click", () => { mesActualStats = sumarMeses(mesActualStats + "-01", 1).slice(0, 7); renderEstadisticas(); });
document.getElementById("btnCalendarioS")?.addEventListener("click", () => abrirCalendario((fecha) => { mesActualStats = fecha.slice(0, 7); renderEstadisticas(); }));

// Subtabs
document.querySelectorAll(".subtab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".subtab").forEach(b => b.classList.remove("subtab--active"));
    btn.classList.add("subtab--active");
    document.querySelectorAll(".subtab-panel").forEach(p => p.classList.remove("subtab-panel--active"));
    const panelId = "subtab" + btn.dataset.subtab.charAt(0).toUpperCase() + btn.dataset.subtab.slice(1);
    document.getElementById(panelId).classList.add("subtab-panel--active");
    // Refrescar gráficos al mostrar el panel visual (Chart.js necesita canvas visible)
    if (btn.dataset.subtab === "visual") {
      setTimeout(() => {
        renderEstadisticas();
      }, 50);
    }
    const l = getLenis();
    if (l) l.resize();
  });
});

function renderRanking(movMes) {
  const prefs = leerPreferencias();
  const porCat = {};
  movMes.forEach(m => {
    if ((Number(m.monto) || 0) >= 0) return;
    const cat = m.categoriaId || "null";
    porCat[cat] = (porCat[cat] || 0) + Math.abs(Number(m.monto) || 0);
  });
  const total = Object.values(porCat).reduce((a, b) => a + b, 0);
  const max = Math.max(...Object.values(porCat), 1);
  const list = document.getElementById("rankingList");
  list.innerHTML = "";
  Object.entries(porCat).sort((a, b) => b[1] - a[1]).forEach(([catId, monto]) => {
    const cat = categorias.find(c => c.id === catId);
    const nombre = cat ? cat.nombre : "Sin categoría";
    const pctTotal = total > 0 ? (monto / total) * 100 : 0;
    const pctMax = max > 0 ? (monto / max) * 100 : 0;
    const row = document.createElement("div");
    row.className = "ranking-item";
    row.innerHTML = `
      <div class="ranking__main">
        <div class="ranking__name">${nombre}</div>
        <div class="ranking__meta">${pctTotal.toFixed(0)}% del total · ${pctMax.toFixed(0)}% del mayor gasto</div>
      </div>
      <div class="ranking__bar"><div class="ranking__bar-fill" style="width:${pctMax}%"></div></div>
      <div class="ranking__amount">${formatearMonto(-monto, { privacidad: prefs.privacidad })}</div>
    `;
    list.appendChild(row);
  });
}

function renderTop5(movMes) {
  const prefs = leerPreferencias();
  const egresos = movMes.filter(m => (Number(m.monto) || 0) < 0).sort((a, b) => Math.abs(Number(b.monto)) - Math.abs(Number(a.monto))).slice(0, 5);
  const list = document.getElementById("top5List");
  list.innerHTML = "";
  egresos.forEach((m, i) => {
    const cat = categorias.find(c => c.id === m.categoriaId);
    const row = document.createElement("div");
    row.className = "top5-item";
    row.innerHTML = `
      <div class="top5__rank">#${i + 1}</div>
      <div class="top5__main">
        <div class="top5__desc">${m.descripcion || "(sin descripción)"}</div>
        <div class="top5__meta">${formatearFechaMostrar(m.fecha)} · ${cat ? cat.nombre : "Sin categoría"} · ${m.cuenta || "Sin cuenta"}</div>
      </div>
      <div class="top5__amount">${formatearMonto(-Number(m.monto), { privacidad: prefs.privacidad })}</div>
    `;
    list.appendChild(row);
  });
}

/* ==========================================================================
   5.6 CATEGORÍAS
   ========================================================================== */
async function renderCategorias() {
  const prefs = leerPreferencias();
  const cats = await db.listarCategorias({ incluirOcultas: true, ordenadas: true });
  const list = document.getElementById("categoriesAdminList");
  list.innerHTML = "";

  for (const cat of cats) {
    const saldo = saldoCategoria(await db.listarMovimientos(), cat.id);
    const row = document.createElement("div");
    row.className = "category-admin-item";
    row.innerHTML = `
      <div class="cat-admin__main">
        <div class="cat-admin__dot" style="background:${cat.color}"></div>
        <div>
          <div class="cat-admin__name">${cat.nombre} ${cat.oculta ? '<span style="color:var(--text-muted); font-size:0.8rem">(oculta)</span>' : ""}</div>
          ${cat.presupuesto ? `<div class="cat-admin__budget">Presupuesto: ${formatearMonto(cat.presupuesto, {privacidad:prefs.privacidad})}</div>` : ""}
        </div>
      </div>
      <div class="cat-admin__actions">
        <button class="btn--icon btn--sm" title="Editar" onclick="appEditarCategoria('${cat.id}')">✎</button>
        <button class="btn--icon btn--sm" title="${cat.oculta ? "Mostrar" : "Ocultar"}" onclick="appOcultarCategoria('${cat.id}', ${!cat.oculta})">${cat.oculta ? "👁️" : "🙈"}</button>
        <button class="btn--icon btn--sm" title="Eliminar" onclick="appEliminarCategoria('${cat.id}')">🗑️</button>
      </div>
    `;
    list.appendChild(row);
  }
}

function abrirModalCategoria(editarId = null) {
  const modal = document.getElementById("modalCategoria");
  const form = document.getElementById("formCategoria");
  form.reset();
  if (editarId) {
    document.getElementById("modalCatTitle").textContent = "Editar categoría";
    db.obtenerCategoria(editarId).then((c) => {
      document.getElementById("catNombre").value = c.nombre;
      document.getElementById("catPresupuesto").value = c.presupuesto || "";
    });
  } else {
    document.getElementById("modalCatTitle").textContent = "Nueva categoría";
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    const nombre = document.getElementById("catNombre").value;
    const presupuesto = document.getElementById("catPresupuesto").value;
    if (!nombre) { toast("error", "Nombre requerido"); return; }
    if (editarId) {
      await db.actualizarCategoria(editarId, { nombre, presupuesto: presupuesto ? parseFloat(presupuesto) : null });
    } else {
      await db.crearCategoria({ nombre, presupuesto: presupuesto ? parseFloat(presupuesto) : null });
    }
    auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
    cerrarModal("modalCategoria");
    await cargarDatos();
    renderCategorias();
    if (seccionActual === "resumen") renderResumen();
    toast("success", editarId ? "Categoría actualizada" : "Categoría creada");
  };
  abrirModal("modalCategoria");
}

window.appEditarCategoria = (id) => abrirModalCategoria(id);
window.appOcultarCategoria = async (id, oculta) => {
  await db.setOcultaCategoria(id, oculta);
  auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
  renderCategorias();
  if (seccionActual === "resumen") renderResumen();
  toast("success", oculta ? "Categoría oculta" : "Categoría mostrada");
};
window.appEliminarCategoria = async (id) => {
  if (!confirmar("¿Eliminar categoría? Los movimientos se reasignarán a 'Sin categoría'.")) return;
  await db.eliminarCategoria(id);
  auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
  await cargarDatos();
  renderCategorias();
  if (seccionActual === "resumen") renderResumen();
  toast("success", "Categoría eliminada");
};

document.getElementById("btnAddCat")?.addEventListener("click", () => abrirModalCategoria());
// Botón agregar categoría no existe en navbar; se agrega desde la vista (ver más abajo si necesario)

/* ==========================================================================
   5.8 CONFIGURACIÓN
   ========================================================================== */
function renderConfiguracion() {
  // Toggles ya leen del DOM al cargar
}

document.getElementById("toggleDaltonico")?.addEventListener("change", (e) => {
  prefs.daltonico = e.target.checked;
  guardarPreferencia("vicel_daltonico", prefs.daltonico);
  document.body.classList.toggle("daltonico", prefs.daltonico);
  if (seccionActual === "resumen") renderResumen();
  if (seccionActual === "movimientos") renderMovimientos();
  if (seccionActual === "estadisticas") renderEstadisticas();
});

document.getElementById("togglePrivacidad")?.addEventListener("change", (e) => {
  prefs.privacidad = e.target.checked;
  guardarPreferencia("vicel_privacidad", prefs.privacidad);
  document.body.classList.toggle("privacidad", prefs.privacidad);
  if (seccionActual === "resumen") renderResumen();
  if (seccionActual === "estadisticas") renderEstadisticas();
});

document.getElementById("btnExportar")?.addEventListener("click", async () => {
  const datos = await db.exportarTodosLosDatos();
  const blob = new Blob([JSON.stringify(datos, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `vicel_backup_${hoyYYYYMMDD()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast("success", "Respaldo exportado");
});

document.getElementById("btnImportar")?.addEventListener("click", () => {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json";
  input.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const texto = await file.text();
    try {
      const datos = JSON.parse(texto);
      if (!confirmar("¿Reemplazar todos los datos actuales con este archivo?")) return;
      await db.importarTodosLosDatos(datos);
      await cargarDatos();
      if (seccionActual === "resumen") renderResumen();
      if (seccionActual === "movimientos") renderMovimientos();
      if (seccionActual === "prestamos") renderPrestamos();
      if (seccionActual === "metas") renderMetas();
      if (seccionActual === "estadisticas") renderEstadisticas();
      if (seccionActual === "categorias") renderCategorias();
      auth.programarSincronizacionDrive(await db.exportarTodosLosDatos());
      toast("success", "Datos importados");
    } catch (err) {
      toast("error", "Archivo inválido");
    }
  };
  input.click();
});

document.getElementById("btnReiniciar")?.addEventListener("click", async () => {
  if (!confirmar("¿Reiniciar TODOS los datos? Se volverán a cargar las 5 categorías y 2 cuentas por defecto. Esta acción no se deshace.")) return;
  await db.limpiarTodosLosDatos();
  await db.inicializarDatosPorDefecto();
  await cargarDatos();
  renderResumen();
  toast("success", "Datos reiniciados");
});

/* ==========================================================================
   MODALES genéricos (abrir/cerrar)
   ========================================================================== */
function abrirModal(id) {
  const modal = document.getElementById(id);
  modalAbierta = id;
  modal.showModal?.();
  if (typeof gsap !== "undefined") {
    gsap.from(`#${id} .modal__panel`, { scale: 0.9, y: 30, autoAlpha: 0, duration: 0.3, ease: "power3.out" });
  }
}

function cerrarModal(id) {
  const modal = document.getElementById(id);
  modal.close?.();
  modalAbierta = null;
}

function setupModales() {
  document.querySelectorAll("dialog.modal").forEach((modal) => {
    const btnCancel = modal.querySelector("[id$='Cancel']") || modal.querySelector("[id$='close']");
    const overlay = modal.querySelector(".modal__overlay");
    overlay?.addEventListener("click", () => cerrarModal(modal.id));
    modal.querySelectorAll(".modal__close").forEach((b) => b.addEventListener("click", () => cerrarModal(modal.id)));
  });
}

/* ==========================================================================
   Selectores de categoría enriquecidos (6.6)
   ========================================================================== */
async function llenarSelectCategoriasModal(selectId, valorSeleccionado = null) {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const cats = await db.listarCategorias({ incluirOcultas: true });
  const prefs = leerPreferencias();
  const movimientos = await db.listarMovimientos();
  // Saldos por categoría (map rápido)
  const saldos = {};
  cats.forEach(c => { saldos[c.id] = saldoCategoria(movimientos, c.id); });
  let html = '<option value="">Sin categoría</option>';
  for (const c of cats) {
    const saldo = saldos[c.id] || 0;
    const esSel = c.id === valorSeleccionado ? "selected" : "";
    html += `<option value="${c.id}" ${esSel} style="${saldo >= 0 ? "color:var(--success)" : "color:var(--danger)"}">${c.nombre} — ${formatearMonto(saldo, { privacidad: prefs.privacidad })}</option>`;
  }
  sel.innerHTML = html;
}

async function llenarSelectCuentasModal(selectId, valorSeleccionado = null) {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const accs = await db.listarCuentas();
  let html = '<option value="">Sin cuenta</option>';
  accs.forEach((a) => {
    const esSel = a.nombre === valorSeleccionado ? "selected" : "";
    html += `<option value="${a.nombre}" ${esSel}>${a.nombre}</option>`;
  });
  sel.innerHTML = html;
}

/* ==========================================================================
   Calendario mes/año
   ========================================================================== */
let calCallback = null;

function abrirCalendario(callback) {
  calCallback = callback;
  const overlay = document.getElementById("calendarOverlay");
  const year = mesActual.slice(0, 4);
  document.getElementById("calYearLabel").textContent = year;
  renderCalendarioGrid(year);
  overlay.hidden = false;
}

function renderCalendarioGrid(year) {
  const grid = document.getElementById("calendarGrid");
  grid.innerHTML = "";
  const meses = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  // Días de la semana
  ["L", "M", "X", "J", "V", "S", "D"].forEach((d) => {
    const div = document.createElement("div");
    div.className = "calendar-weekday";
    div.textContent = d;
    grid.appendChild(div);
  });
  // Días (simplificado: mostrar todos los días de cada mes como celdas de mes)
  // Aquí mostramos los 12 meses como selección rápida
  for (let m = 0; m < 12; m++) {
    const btn = document.createElement("button");
    btn.className = "calendar-day";
    btn.textContent = `${meses[m]} ${year}`;
    btn.onclick = () => {
      const fecha = `${year}-${String(m + 1).padStart(2, "0")}-01`;
      if (calCallback) calCallback(fecha);
      document.getElementById("calendarOverlay").hidden = true;
    };
    grid.appendChild(btn);
  }
}

document.getElementById("calYearPrev")?.addEventListener("click", () => {
  const el = document.getElementById("calYearLabel");
  let y = parseInt(el.textContent, 10) - 1;
  el.textContent = y;
  renderCalendarioGrid(y);
});
document.getElementById("calYearNext")?.addEventListener("click", () => {
  const el = document.getElementById("calYearLabel");
  let y = parseInt(el.textContent, 10) + 1;
  el.textContent = y;
  renderCalendarioGrid(y);
});
document.getElementById("calCancel")?.addEventListener("click", () => {
  document.getElementById("calendarOverlay").hidden = true;
});
document.getElementById("calOk")?.addEventListener("click", () => {
  document.getElementById("calendarOverlay").hidden = true;
});

/* ==========================================================================
   Gráficos con Chart.js
   ========================================================================== */
function renderChartDona() {
  const canvas = document.getElementById("chartDona");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (chartDona) chartDona.destroy();

  const prefs = leerPreferencias();
  const datos = {};
  movimientos.forEach((m) => {
    const cat = m.categoriaId ? (categorias.find(c => c.id === m.categoriaId)?.nombre || "Sin categoría") : "Sin categoría";
    datos[cat] = (datos[cat] || 0) + Math.abs(Number(m.monto) || 0);
  });

  const labels = Object.keys(datos);
  const valores = Object.values(datos);
  const colores = labels.map((_, i) => {
    const cat = categorias.find(c => c.nombre === _);
    return cat ? cat.color : "#94a3b8";
  });

  chartDona = new Chart(ctx, {
    type: "doughnut",
    data: { labels, datasets: [{ data: valores, backgroundColor: colores, borderWidth: 0, hoverOffset: 24 }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom", labels: { color: prefs.privacidad ? "transparent" : "var(--text-muted)", font: { family: "Public Sans" } } },
        title: { display: false },
      },
      cutout: "70%",
    },
  });
  if (prefs.privacidad) {
    canvas.style.filter = "grayscale(100%) brightness(0.3)";
  } else {
    canvas.style.filter = "none";
  }
}

function renderChartDonaS(movMes) {
  const canvas = document.getElementById("chartDonaS");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (chartDonaS) chartDonaS.destroy();

  const prefs = leerPreferencias();
  const datos = {};
  movMes.forEach((m) => {
    if ((Number(m.monto) || 0) >= 0) return;
    const cat = m.categoriaId ? (categorias.find(c => c.id === m.categoriaId)?.nombre || "Sin categoría") : "Sin categoría";
    datos[cat] = (datos[cat] || 0) + Math.abs(Number(m.monto) || 0);
  });

  const labels = Object.keys(datos);
  const valores = Object.values(datos);
  const colores = labels.map((_, i) => {
    const cat = categorias.find(c => c.nombre === _);
    return cat ? cat.color : "#94a3b8";
  });

  chartDonaS = new Chart(ctx, {
    type: "doughnut",
    data: { labels, datasets: [{ data: valores, backgroundColor: colores, borderWidth: 0, hoverOffset: 24 }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom", labels: { color: prefs.privacidad ? "transparent" : "var(--text-muted)", font: { family: "Public Sans" } } },
        cutout: "70%",
      },
    },
  });
  if (prefs.privacidad) canvas.style.filter = "grayscale(100%) brightness(0.3)";
  else canvas.style.filter = "none";
}

function renderChartBarras(movMes) {
  const canvas = document.getElementById("chartBarras");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (chartBarras) chartBarras.destroy();

  const prefs = leerPreferencias();
  const dias = {};
  const diasEnMesNum = diasEnMes(mesActualStats);
  for (let d = 1; d <= diasEnMesNum; d++) {
    const fecha = `${mesActualStats}-${String(d).padStart(2, "0")}`;
    dias[fecha] = 0;
  }
  movMes.forEach((m) => {
    if ((Number(m.monto) || 0) >= 0) return;
    dias[m.fecha] = (dias[m.fecha] || 0) + Math.abs(Number(m.monto) || 0);
  });

  const labels = Object.keys(dias).map(f => f.slice(8));
  const valores = Object.values(dias);

  chartBarras = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [{
        label: "Gasto diario",
        data: valores,
        backgroundColor: "rgba(212, 175, 55, 0.6)",
        borderRadius: 4,
        barThickness: 10,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { enabled: !prefs.privacidad },
      },
      scales: {
        x: { ticks: { color: prefs.privacidad ? "transparent" : "var(--text-muted)", font: { family: "Public Sans" } }, grid: { display: false } },
        y: { ticks: { color: prefs.privacidad ? "transparent" : "var(--text-muted)", font: { family: "Public Sans" }, callback: v => v + "$" }, grid: { color: "#1a1a20" } },
      },
    },
  });
  if (prefs.privacidad) canvas.style.filter = "grayscale(100%) brightness(0.3)";
  else canvas.style.filter = "none";
}

/* ==========================================================================
   PWA
   ========================================================================== */
function setupPWA() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js")
      .then((reg) => console.log("SW registrado", reg))
      .catch((err) => console.error("Error SW", err));
  }

  // Install prompt (beforeinstallprompt)
  let deferredPrompt;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    toast("info", "PWA disponible para instalar");
  });
}

/* ==========================================================================
   renderizador maestro
   ========================================================================== */
async function renderizarTodasLasSecciones() {
  // La sección activa se renderiza al navegar; aquí solo actualizamos datos base
  const [cats, accs] = await Promise.all([db.listarCategorias(), db.listarCuentas()]);
  categorias = cats;
  cuentas = accs;
}
