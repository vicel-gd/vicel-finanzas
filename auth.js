/* ==========================================================================
   VICEL Finanzas — Autenticación Google OAuth + Google Drive
   Especificación 3 y 6.4
   ========================================================================== */
import { exportarTodosLosDatos, importarTodosLosDatos } from "./db.js";
import { toast } from "./config.js";

/* Client ID de Google Identity Services.
   En producción reemplazar por un Client ID real de Google Cloud Console. */
export const GOOGLE_CLIENT_ID = "TU_GOOGLE_CLIENT_ID.apps.googleusercontent.com";

let googleClient = null;
let driveFileId = null; // ID del archivo vicel_finanzas_data.json en Drive
let tokenCallback = null;

/* Estado de sesión */
export let sesion = {
  autenticada: false,
  usuario: null, // { nombre, email, imagen }
  accessToken: null,
  driveConectado: false,
};

/* ---------- Inicializar Google Identity Services ---------- */
export function initAuth() {
  if (typeof google === "undefined" || !google.accounts) {
    console.warn("Google Identity Services aún no cargado");
    return;
  }

  googleClient = google.accounts.oauth2;
  googleClient.initTokenClient({
    client_id: GOOGLE_CLIENT_ID,
    scope: DRIVE_SCOPE,
    callback: (tokenResponse) => {
      if (tokenResponse.error) {
        console.error("Error OAuth:", tokenResponse.error);
        toast("error", "Error al iniciar sesión con Google");
        return;
      }
      sesion.accessToken = tokenResponse.access_token;
      sesion.autenticada = true;
      obtenerUsuarioGoogle();
      iniciarRenovacionToken(tokenResponse.expires_in);
      toast("success", "Sesión iniciada con Google");
      if (tokenCallback) tokenCallback(true);
    },
  });
}

/* Obtener perfil del usuario */
async function obtenerUsuarioGoogle() {
  try {
    const resp = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${sesion.accessToken}` },
    });
    const data = await resp.json();
    sesion.usuario = {
      nombre: data.name,
      email: data.email,
      imagen: data.picture,
    };
    actualizarHojaPerfil();
    // Buscar archivo de respaldo en Drive
    buscarArchivoDrive();
  } catch (e) {
    console.error("Error obteniendo usuario:", e);
  }
}

/* Renovación automática de token antes de expirar */
function iniciarRenovacionToken(expiresIn) {
  // Renovar al 80% del tiempo de vida
  const ms = Math.max(expiresIn * 0.8 * 1000, 60000);
  setTimeout(() => {
    if (googleClient && sesion.accessToken) {
      googleClient.requestAccessToken({ prompt: "none" });
    }
  }, ms);
}

/* ---------- Login / Logout ---------- */
export async function loginGoogle() {
  if (!googleClient) {
    toast("error", "Google Identity Services no disponible");
    return false;
  }
  return new Promise((resolve) => {
    tokenCallback = (ok) => resolve(ok);
    googleClient.requestAccessToken({ prompt: "consent" });
  });
}

export async function logoutGoogle() {
  // Revocar token
  if (sesion.accessToken) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${sesion.accessToken}`, {
        method: "POST",
      });
    } catch (e) {
      console.error("Error revocando token:", e);
    }
  }
  sesion = { autenticada: false, usuario: null, accessToken: null, driveConectado: false };
  driveFileId = null;
  actualizarHojaPerfil();
  toast("info", "Sesión cerrada");
}

/* ---------- Google Drive ---------- */

/* Obtener headers de autorización */
function authHeaders() {
  return { Authorization: `Bearer ${sesion.accessToken}` };
}

/* Buscar archivo de respaldo en Drive */
export async function buscarArchivoDrive() {
  if (!sesion.accessToken) return null;
  try {
    const resp = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=name='${DRIVE_BACKUP_FILE}' and trashed=false&fields=files(id,name)`,
      { headers: authHeaders() }
    );
    const data = await resp.json();
    if (data.files && data.files.length > 0) {
      driveFileId = data.files[0].id;
      sesion.driveConectado = true;
      actualizarHojaPerfil();
      return driveFileId;
    }
    sesion.driveConectado = true;
    actualizarHojaPerfil();
    return null;
  } catch (e) {
    console.error("Error buscando archivo en Drive:", e);
    sesion.driveConectado = false;
    actualizarHojaPerfil();
    return null;
  }
}

/* Descargar datos de Drive */
export async function descargarDatosDrive() {
  if (!driveFileId) return null;
  try {
    const resp = await fetch(`https://www.googleapis.com/drive/v3/files/${driveFileId}?alt=media`, {
      headers: authHeaders(),
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch (e) {
    console.error("Error descargando de Drive:", e);
    return null;
  }
}

/* Subir / actualizar datos en Drive (debounce manejado desde app) */
export async function subirDatosDrive(datos) {
  if (!sesion.accessToken) return false;
  try {
    const blob = new Blob([JSON.stringify(datos)], { type: "application/json" });

    if (driveFileId) {
      // Actualizar archivo existente (PATCH metadatos + PUT contenido)
      await fetch(`https://www.googleapis.com/upload/drive/v3/files/${driveFileId}?uploadType=media`, {
        method: "PUT",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(datos),
      });
    } else {
      // Crear archivo nuevo
      const resp = await fetch(
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
        {
          method: "POST",
          headers: { ...authHeaders() },
          body: JSON.stringify({
            name: DRIVE_BACKUP_FILE,
            mimeType: "application/json",
          }),
        }
      );
      // multipart requiere boundary; simplificamos usando endpoints separados
      // Crear metadatos
      const createResp = await fetch("https://www.googleapis.com/drive/v3/files", {
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ name: DRIVE_BACKUP_FILE, mimeType: "application/json" }),
      });
      const createData = await createResp.json();
      driveFileId = createData.id;
      // Subir contenido
      await fetch(`https://www.googleapis.com/upload/drive/v3/files/${driveFileId}?uploadType=media`, {
        method: "PUT",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(datos),
      });
    }
    sesion.driveConectado = true;
    actualizarHojaPerfil();
    toast("success", "Datos sincronizados con Google Drive");
    return true;
  } catch (e) {
    console.error("Error subiendo a Drive:", e);
    sesion.driveConectado = false;
    actualizarHojaPerfil();
    toast("error", "Error al sincronizar con Drive");
    return false;
  }
}

/* Sincronización con debounce (3 segundos) */
let debounceTimer = null;
export function programarSincronizacionDrive(datos) {
  if (!sesion.autenticada || !sesion.accessToken) return;
  if (debounceTimer) clearTimeout(debounceTimer);
  toast("info", "Guardando...");
  debounceTimer = setTimeout(async () => {
    const ok = await subirDatosDrive(datos);
    if (!ok) {
      // toast error ya se dispara dentro
    }
  }, 3000);
}

export function cancelarDebounce() {
  if (debounceTimer) clearTimeout(debounceTimer);
}

/* ---------- Hoja de perfil ---------- */
export function actualizarHojaPerfil() {
  const nombreEl = document.getElementById("profileName");
  const statusEl = document.getElementById("profileStatus");
  const driveDot = document.getElementById("driveDot");
  const driveText = document.getElementById("driveText");

  if (nombreEl) {
    nombreEl.textContent = sesion.usuario ? sesion.usuario.nombre : "Usuario";
  }
  if (statusEl) {
    statusEl.textContent = sesion.autenticada ? "Sesión iniciada" : "Modo prueba";
  }
  if (driveDot && driveText) {
    if (sesion.driveConectado) {
      driveDot.style.background = "var(--success)";
      driveDot.style.boxShadow = "0 0 10px var(--success)";
      driveText.textContent = "Conectado a Drive";
    } else if (sesion.autenticada) {
      driveDot.style.background = "var(--warning)";
      driveDot.style.boxShadow = "0 0 10px var(--warning)";
      driveText.textContent = "Sin respaldo en Drive";
    } else {
      driveDot.style.background = "var(--text-dim)";
      driveDot.style.boxShadow = "none";
      driveText.textContent = "Modo sin nube";
    }
  }
}

/* ---------- Modo prueba ---------- */
export async function modoPrueba() {
  sesion = { autenticada: false, usuario: null, accessToken: null, driveConectado: false };
  driveFileId = null;
  actualizarHojaPerfil();
  // app.js se encarga de cargar datos por defecto
}

export { GOOGLE_CLIENT_ID as CLIENT_ID };
