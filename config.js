/* ==========================================================================
   VICEL Finanzas — Configuración, constantes y utilidades de formato
   ========================================================================== */

/* ---------- Constantes de la aplicación ---------- */
export const APP_NAME = "VICEL Finanzas";
export const APP_SHORT = "VICEL";
export const DB_NAME = "FinanzasDB";
export const DB_VERSION = 1;

/* Archivo de respaldo en Google Drive */
export const DRIVE_BACKUP_FILE = "vicel_finanzas_data.json";
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";

/* Prefijos de grupo especial */
export const GROUP_PREFIXES = ["split_", "redondeo_", "intercambio_"];

/* Categorías y cuentas por defecto (modo prueba) */
export const DEFAULT_CATEGORIES = [
  { nombre: "Ocio", presupuesto: null, oculta: false, orden: 0, color: "#d4af37", esPredeterminado: true },
  { nombre: "Pasaje", presupuesto: null, oculta: false, orden: 1, color: "#34d399", esPredeterminado: true },
  { nombre: "Comida", presupuesto: null, oculta: false, orden: 2, color: "#f87171", esPredeterminado: true },
  { nombre: "Alquiler", presupuesto: null, oculta: false, orden: 3, color: "#fbbf24", esPredeterminado: true },
  { nombre: "Aseo personal", presupuesto: null, oculta: false, orden: 4, color: "#818cf8", esPredeterminado: true },
];
export const DEFAULT_ACCOUNTS = [
  { nombre: "Efectivo", saldoReal: null, fechaVerificacion: null, color: "#94a3b8" },
  { nombre: "Binance", saldoReal: null, fechaVerificacion: null, color: "#fbbf24" },
];

/* ---------- Preferencias de usuario (localStorage) ---------- */
export const LS_PRIVACIDAD = "vicel_privacidad";
export const LS_DALTONICO = "vicel_daltonico";
export const LS_ORDEN_CATEGORIAS = "vicel_orden_categorias";

export function leerPreferencias() {
  return {
    privacidad: localStorage.getItem(LS_PRIVACIDAD) === "true",
    daltonico: localStorage.getItem(LS_DALTONICO) === "true",
  };
}

export function guardarPreferencia(clave, valor) {
  localStorage.setItem(clave, String(valor));
}

/* ---------- Formato de moneda (especificación 6.1) ---------- */
/* 2 decimales, coma decimal, $ al final. Negativos con -.
   + solo en positivos si modo daltónico.
   Si redondeado a 2 decimales es cero, sin signo negativo.
   Variante privacidad devuelve "•••••". */
export function formatearMonto(monto, { privacidad = false, daltonico = false, absoluto = false } = {}) {
  if (privacidad) return "•••••";

  const m = Number(monto) || 0;
  const redondeado = Math.round(m * 100) / 100;

  // Si es cero tras redondear, sin signo negativo
  if (redondeado === 0) {
    return Math.abs(redondeado).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "$";
  }

  const valor = absoluto ? Math.abs(redondeado) : redondeado;
  const signo = valor > 0 && daltonico ? "+" : valor < 0 ? "-" : "";
  const partes = valor.toLocaleString("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: true,
  });
  return signo + partes + "$";
}

/* ---------- Formato de fecha (especificación 6.2) ---------- */
/* Interna: YYYY-MM-DD. Evitar new Date('YYYY-MM-DD') por desfase UTC.
   Parser local construye fecha por partes. */
export function parsearFechaLocal(fechaStr) {
  if (!fechaStr) return null;
  const partes = String(fechaStr).split("-");
  if (partes.length !== 3) return null;
  const y = parseInt(partes[0], 10);
  const m = parseInt(partes[1], 10) - 1; // mes 0-indexado en Date
  const d = parseInt(partes[2], 10);
  return new Date(y, m, d);
}

export function formatearFechaMostrar(fechaStr) {
  if (!fechaStr) return "";
  const d = parsearFechaLocal(fechaStr);
  if (!d) return fechaStr;
  return d.toLocaleDateString("es-ES", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatearFechaCorta(fechaStr) {
  if (!fechaStr) return "";
  const d = parsearFechaLocal(fechaStr);
  if (!d) return fechaStr;
  return d.toLocaleDateString("es-ES", { day: "numeric", month: "short" });
}

/* ---------- Utilidades de fecha ---------- */
export function hoyYYYYMMDD() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function mesYYYYMM(fechaStr) {
  return fechaStr.slice(0, 7); // YYYY-MM
}

export function mesLabel(fechaStr) {
  if (!fechaStr) return "";
  const d = parsearFechaLocal(fechaStr);
  if (!d) return fechaStr;
  return d.toLocaleDateString("es-ES", { month: "long", year: "numeric" });
}

export function sumarMeses(fechaStr, n) {
  const d = parsearFechaLocal(fechaStr);
  if (!d) return fechaStr;
  d.setMonth(d.getMonth() + n);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function primerDiaMes(yyyyMM) {
  return yyyyMM + "-01";
}

export function ultimoDiaMes(yyyyMM) {
  const [y, m] = yyyyMM.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

export function diasEnMes(yyyyMM) {
  return ultimoDiaMes(yyyyMM);
}

/* ---------- Notificación toast ---------- */
let toastQueue = [];
let toastVisible = false;

export function toast(tipo, mensaje, duracion = null) {
  // tipo: "info" | "success" | "error"
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const el = document.createElement("div");
  el.className = `toast toast--${tipo}`;

  let html = "";
  if (tipo === "info") {
    html = `<div class="toast__spinner"></div><span>${mensaje}</span>`;
  } else if (tipo === "success") {
    html = `<span style="font-weight:600">¡Guardado!</span> <span style="opacity:0.8">${mensaje}</span>`;
  } else {
    html = `<span style="font-weight:600">Error</span> <span style="opacity:0.8">${mensaje}</span>`;
  }
  el.innerHTML = html;

  container.appendChild(el);

  // Pequeño delay para que se aplique la animación de entrada
  requestAnimationFrame(() => {
    el.style.opacity = "1";
    el.style.transform = "translateX(0)";
  });

  const ocultar = () => {
    el.style.opacity = "0";
    el.style.transform = "translateX(100%)";
    setTimeout(() => el.remove(), 350);
  };

  if (tipo === "info") {
    // Se oculta externamente al guardar
    return { ocultar };
  }

  const d = duracion === null ? (tipo === "success" ? 2000 : 3000) : duracion;
  setTimeout(ocultar, d);
}

/* ---------- Confirmación simple ---------- */
export function confirmar(mensaje) {
  return window.confirm(mensaje);
}

/* ---------- Selector de categoría enriquecido (6.6) ---------- */
/* Devuelve option HTML con nombre y saldo */
export function optionCategoria(categoria, saldo = 0) {
  const saldoStr = formatearMonto(saldo, { privacidad: leerPreferencias().privacidad });
  const positivo = saldo >= 0;
  const estilo = positivo ? "color: var(--success);" : "color: var(--danger);";
  return `<option value="${categoria.id}" style="${estilo}">${categoria.nombre} — ${saldoStr}</option>`;
}

/* ---------- Generador de ID simple ---------- */
export function generarId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

/* ---------- Detectar móvil ---------- */
export function esMovil() {
  return window.innerWidth <= 900;
}

/* ---------- Clase de monto según tipo ---------- */
export function claseMontoPorTipo(tipo) {
  return tipo === "ingreso" ? "movement__amount--ingreso" : "movement__amount--egreso";
}

/* ---------- Suma de movimientos por categoría ---------- */
export function saldoCategoria(movimientos, categoriaId) {
  return movimientos
    .filter(m => m.categoriaId === categoriaId)
    .reduce((acc, m) => acc + (Number(m.monto) || 0), 0);
}

/* ---------- Suma de movimientos por cuenta ---------- */
export function saldoCuenta(movimientos, cuenta) {
  return movimientos
    .filter(m => m.cuenta === cuenta)
    .reduce((acc, m) => acc + (Number(m.monto) || 0), 0);
}
