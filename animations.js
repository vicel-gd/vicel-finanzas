/* ==========================================================================
   VICEL Finanzas — Animaciones GSAP + Lenis (scroll suave)
   Especificación del usuario: scroll y transiciones con GSAP y Lenis.
   ========================================================================== */

/* ---------- Lenis: scroll suave ---------- */
let lenis = null;

export function initLenis() {
  if (typeof Lenis === "undefined") {
    console.warn("Lenis no cargado");
    return;
  }
  lenis = new Lenis({
    duration: 1.2,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)), // easeOut expo suave
    direction: "vertical",
    gestureDirection: "vertical",
    smooth: true,
    mouseMultiplier: 1,
    smoothTouch: false,
    touchMultiplier: 2,
    infinite: false,
  });

  // Sincronizar Lenis con ScrollTrigger
  if (typeof gsap !== "undefined" && typeof ScrollTrigger !== "undefined") {
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((time) => {
      lenis.raf(time * 1000);
    });
    gsap.ticker.lagSmoothing(0);
  }
}

export function getLenis() {
  return lenis;
}

/* ---------- GSAP: registro de plugins ---------- */
export function initGSAP() {
  if (typeof gsap === "undefined") {
    console.warn("GSAP no cargado");
    return;
  }
  if (typeof ScrollTrigger !== "undefined") {
    gsap.registerPlugin(ScrollTrigger);
  }
  gsap.defaults({ duration: 0.6, ease: "power3.inOut" });
}

/* ---------- Animación de entrada de la landing ---------- */
export function animarLanding() {
  if (typeof gsap === "undefined") return;

  const tl = gsap.timeline({ defaults: { ease: "power3.out", duration: 0.9 } });

  tl.from(".landing__badge", { y: 30, opacity: 0, duration: 0.8 })
    .from(".landing__logo", { scale: 0.7, opacity: 0, duration: 0.8, ease: "back.out(1.7)" }, "-=0.4")
    .from(".landing__title", { y: 40, opacity: 0, duration: 0.8 }, "-=0.4")
    .from(".landing__subtitle", { y: 20, opacity: 0, duration: 0.6 }, "-=0.4")
    .from(".landing__actions .btn", { y: 30, opacity: 0, stagger: 0.15, duration: 0.6 }, "-=0.3")
    .from(".landing__footer", { y: 20, opacity: 0, duration: 0.5 }, "-=0.4");
}

/* ---------- Transición entre secciones (fade + slide) ---------- */
let seccionActual = null;

export function transicionSeccion(nuevoSectionId, callback) {
  const main = document.getElementById("main");
  const secciones = document.querySelectorAll(".section");
  const salida = seccionActual ? document.getElementById(seccionActual) : null;
  const entrada = document.getElementById(nuevoSectionId);

  if (!entrada) return;

  // Ocultar hoja de perfil si está abierta
  const sheet = document.getElementById("profileSheet");
  if (sheet) sheet.hidden = true;

  // Marcar pestañas activas (sidebar + dock)
  actualizarPestañas(nuevoSectionId);

  // Actualizar visibilidad del FAB según sección
  actualizarFAB(nuevoSectionId);

  // Animación de salida
  const tl = gsap.timeline();
  if (salida) {
    tl.to(salida, { autoAlpha: 0, y: 12, duration: 0.25, ease: "power2.in" });
  }

  tl.call(() => {
    secciones.forEach((s) => s.classList.remove("section--active"));
    entrada.classList.add("section--active");
  });

  tl.fromTo(
    entrada,
    { autoAlpha: 0, y: 20 },
    { autoAlpha: 1, y: 0, duration: 0.4, ease: "power3.out", clearProps: "autoAlpha,y" },
    "-=0.1"
  );

  seccionActual = nuevoSectionId;

  // Refrescar ScrollTrigger tras cambio de layout
  if (typeof ScrollTrigger !== "undefined") {
    setTimeout(() => ScrollTrigger.refresh(), 100);
  }

  if (callback) callback();
}

/* Actualizar pestañas activas en sidebar y dock */
function actualizarPestañas(sectionId) {
  const mapa = {
    resumen: "resumen",
    movimientos: "movimientos",
    prestamos: "prestamos",
    metas: "metas",
    estadisticas: "estadisticas",
    categorias: "categorias",
    configuracion: "configuracion",
  };

  // Sidebar
  document.querySelectorAll(".nav-item").forEach((item) => {
    const activo = item.dataset.section === sectionId;
    item.classList.toggle("nav-item--active", activo);
    item.setAttribute("aria-pressed", activo);
  });

  // Dock móvil
  document.querySelectorAll(".dock-item").forEach((item) => {
    const activo = item.dataset.section === sectionId;
    item.classList.toggle("dock-item--active", activo);
    item.setAttribute("aria-pressed", activo);
  });
}

/* Visibilidad del botón flotante de agregar (especificación 4) */
export function actualizarFAB(sectionId) {
  const fabResumen = document.getElementById("btnAddResumen");
  const fabMov = document.getElementById("btnAddMov");
  const fabLoan = document.getElementById("btnAddPrestamo");
  const fabMeta = document.getElementById("btnAddMeta");

  const mostrarEnResumen = sectionId === "resumen" || sectionId === "movimientos";
  const mostrarEnPrestamo = sectionId === "prestamos";
  const mostrarEnMeta = sectionId === "metas";

  if (fabResumen) fabResumen.hidden = !mostrarEnResumen;
  if (fabMov) fabMov.hidden = !mostrarEnResumen;
  if (fabLoan) fabLoan.hidden = !mostrarEnPrestamo;
  if (fabMeta) fabMeta.hidden = !mostrarEnMeta;
}

/* ---------- ScrollTrigger: reveals al hacer scroll ---------- */
export function activarRevealsScroll() {
  if (typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") return;

  // Reveal de tarjetas y elementos al entrar al viewport
  ScrollTrigger.batch(".card, .kpi, .section-title", {
    onEnter: (elements) => {
      gsap.from(elements, {
        y: 40,
        opacity: 0,
        stagger: 0.12,
        duration: 0.6,
        ease: "power3.out",
        clearProps: "opacity,y",
      });
    },
    start: "top 85%",
    once: true,
  });

  // Reveal de filas de movimientos
  ScrollTrigger.batch(".movement-item, .loan-item, .goal-item, .category-row, .account-row", {
    onEnter: (elements) => {
      gsap.from(elements, {
        x: -20,
        opacity: 0,
        stagger: 0.06,
        duration: 0.5,
        ease: "power2.out",
        clearProps: "opacity,x",
      });
    },
    start: "top 90%",
    once: true,
  });
}

/* ---------- Animo de valores numéricos (count-up) para KPI ---------- */
export function animarValorNumerico(elemento, valorFinal, duracion = 1) {
  if (typeof gsap === "undefined") {
    elemento.textContent = valorFinal;
    return;
  }
  gsap.fromTo(
    {},
    { valor: 0 },
    {
      valor: valorFinal,
      duration,
      ease: "power2.out",
      snap: { valor: 1 },
      onUpdate: function () {
        const v = Math.round(this.targets()[0].valor * 100) / 100;
        elemento.textContent = v.toLocaleString("es-ES", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
          useGrouping: true,
        }) + "$";
      },
    }
  );
}

/* ---------- Revertir todo (limpieza) ---------- */
export function revertirAnimaciones() {
  if (typeof gsap !== "undefined") {
    gsap.killTweensOf("*");
    if (typeof ScrollTrigger !== "undefined") {
      ScrollTrigger.getAll().forEach((t) => t.kill());
    }
  }
}
