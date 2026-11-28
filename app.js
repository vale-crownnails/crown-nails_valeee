(() => {
  "use strict";

  const SUPABASE_URL = "https://mdporqjpoojvamjcwhne.supabase.co";
  const SUPABASE_KEY = "sb_publishable_nFGrpOquh2nykaH3_S3CwA_ya9om_Pl";
  const DEFAULT_MAPS_LINK = "https://maps.app.goo.gl/QybgozGbFDTZyZAo7?g_st=aw";
  const ADMIN_EMAIL = "valeeweb20@gmail.com";
  const ADMIN_PASSWORD = "webweb320";
  const ADMIN_SESSION_KEY = "crownNailsAdminAuthenticated.valeeweb20";
  const CATEGORIES = ["Recubrimiento de rubber", "3D y efecto", "Encapsulado", "Manicura clásica", "Pedicura", "Crecimientos", "Gel X"];
  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  const page = document.body.dataset.page;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
  const money = (value) => {
    const number = Number(value);
    return Number.isFinite(number) ? new Intl.NumberFormat("es-CR", { style: "currency", currency: "CRC", maximumFractionDigits: 0 }).format(number) : "Consultar";
  };
  const normalizePhone = (value) => String(value ?? "").replace(/\D/g, "");
  const showMessage = (element, text, type = "") => {
    if (!element) return;
    element.textContent = text;
    element.className = `form-message${type ? ` ${type}` : ""}`;
  };
  const reportError = (element, prefix, error) => {
    console.error(prefix, error);
    showMessage(element, `${prefix}: ${error.message || "Ocurrió un error."}`, "error");
  };
  const ensureConfigured = () => {
    if (db) return true;
    const message = $("#connection-message");
    if (message) {
      message.hidden = false;
      message.textContent = "No se pudo inicializar la conexión con Supabase. Verifica que la biblioteca de Supabase esté disponible.";
    }
    return false;
  };

  if (page === "home") initHome();
  if (page === "admin") initAdmin();

  function initHome() {
    const currentYear = $("#current-year");
    if (currentYear) currentYear.textContent = String(new Date().getFullYear());
    const menuButton = $(".menu-toggle");
    menuButton.addEventListener("click", () => {
      const nav = $(".main-nav");
      const open = nav.classList.toggle("open");
      menuButton.setAttribute("aria-expanded", String(open));
    });
    $$(".main-nav a").forEach((link) => link.addEventListener("click", () => {
      $(".main-nav").classList.remove("open");
      menuButton.setAttribute("aria-expanded", "false");
    }));

    const state = { services: [], designs: [], selectedCategory: "Todos", photoData: "", location: null };
    setupLocationActions();
    if (!ensureConfigured()) {
      ["services-list", "promotions-list", "popular-designs", "new-designs", "all-designs", "reviews-list"].forEach((id) => {
        const element = document.getElementById(id);
        if (element) element.innerHTML = '<p class="empty-state">Configura la conexión a Supabase para cargar este contenido.</p>';
      });
      renderLocation(null);
      return;
    }

    loadHomeData(state);
    setupBooking(state);
    setupLookup();
    setupReviews();
  }

  async function loadHomeData(state) {
    const results = await Promise.all([
      db.from("servicios").select("id,nombre,descripcion,precio").eq("activo", true).order("nombre"),
      db.from("disenos").select("id,nombre,categoria,precio,foto,popular,nuevo").order("nombre"),
      db.from("promociones").select("id,titulo,descripcion,descuento,imagen"),
      db.from("resenas").select("id,nombre,mensaje,estrellas,foto_url,fecha").eq("estado", "publicada").order("fecha", { ascending: false }).limit(9),
      db.from("configuracion").select("id,nombre_local,telefono,direccion,horario,instagram").limit(1).maybeSingle()
    ]);
    const targets = ["services-list", "all-designs", "promotions-list", "reviews-list"];
    results.forEach((result, index) => {
      if (result.error) {
        console.error(index < targets.length ? `Error cargando ${targets[index]}` : "Error cargando la configuración del local", result.error);
        if (index >= targets.length) return;
        const target = document.getElementById(targets[index]);
        if (target) target.innerHTML = '<p class="empty-state">No se pudo cargar esta sección. Intenta actualizar la página.</p>';
      }
    });
    if (!results[0].error) {
      state.services = results[0].data || [];
      renderServices(state.services);
      fillOptions($("#appointment-service"), state.services, "Selecciona un servicio", (item) => item.nombre);
    }
    if (!results[1].error) {
      state.designs = results[1].data || [];
      fillOptions($("#appointment-design"), state.designs, "Aún no lo sé", (item) => item.nombre);
      renderCatalog(state);
    }
    if (!results[2].error) renderPromotions(results[2].data || []);
    if (!results[3].error) renderReviews(results[3].data || []);
    if (!results[4].error) {
      state.location = results[4].data;
      renderLocation(state.location);
    }
  }

  function fillOptions(select, rows, firstOption, labelFor) {
    if (!select) return;
    select.innerHTML = `<option value="">${escapeHTML(firstOption)}</option>${rows.map((row) =>
      `<option value="${escapeHTML(row.nombre)}">${escapeHTML(labelFor(row))}</option>`).join("")}`;
  }

  function renderServices(services) {
    const target = $("#services-list");
    target.innerHTML = services.length ? services.map((service) => `
      <article class="service-card"><span class="service-icon">✿</span><h3>${escapeHTML(service.nombre)}</h3>
      <p>${escapeHTML(service.descripcion || "Un servicio creado especialmente para ti.")}</p><span class="price">${money(service.precio)}</span></article>`).join("")
      : '<p class="empty-state">Pronto compartiremos nuestros servicios.</p>';
  }

  function renderPromotions(promotions) {
    $("#promotions-list").innerHTML = promotions.length ? promotions.map((promotion) => `
      <article class="promo-card">${promotion.imagen ? `<img class="promo-photo" src="${escapeHTML(promotion.imagen)}" alt="Foto de ${escapeHTML(promotion.titulo)}" loading="lazy">` : ""}<span class="discount">${escapeHTML(promotion.descuento)}</span><h3>${escapeHTML(promotion.titulo)}</h3>
      <p>${escapeHTML(promotion.descripcion || "")}</p></article>`).join("")
      : '<p class="empty-state">No hay promociones activas por el momento.</p>';
  }

  function renderCatalog(state) {
    const filters = $("#catalog-filters");
    const categoryList = ["Todos", ...CATEGORIES];
    filters.innerHTML = categoryList.map((category) => `<button type="button" class="filter-chip${category === state.selectedCategory ? " active" : ""}" data-category="${escapeHTML(category)}">${escapeHTML(category)}</button>`).join("");
    filters.onclick = (event) => {
      const button = event.target.closest("[data-category]");
      if (!button) return;
      state.selectedCategory = button.dataset.category;
      renderCatalog(state);
    };
    const filtered = state.selectedCategory === "Todos" ? state.designs : state.designs.filter((item) => item.categoria === state.selectedCategory);
    renderDesignList($("#popular-designs"), filtered.filter((design) => design.popular), "Aún no hay diseños populares en esta categoría.");
    renderDesignList($("#new-designs"), filtered.filter((design) => design.nuevo), "Aún no hay diseños nuevos en esta categoría.");
    renderDesignList($("#all-designs"), filtered, "No encontramos diseños en esta categoría.");
  }

  function renderDesignList(target, designs, emptyText) {
    target.innerHTML = designs.length ? designs.map((design) => `
      <article class="design-card"><img class="design-photo" src="${escapeHTML(design.foto || "")}" alt="Diseño de uñas: ${escapeHTML(design.nombre)}" loading="lazy" decoding="async" onerror="this.alt='Diseño de uñas de Crown Nails Vale'; this.src='https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&w=600&q=78'">
      <div class="design-info">${design.popular ? '<span class="badge">POPULAR</span>' : ""}${design.nuevo ? '<span class="badge">NUEVO</span>' : ""}
      <h4>${escapeHTML(design.nombre)}</h4><span class="design-category">${escapeHTML(design.categoria)}</span>
      <div class="design-meta"><span class="price">${money(design.precio)}</span></div><button class="button button-light" type="button" data-choose-design="${escapeHTML(design.nombre)}">Elegir para mi cita</button></div></article>`).join("")
      : `<p class="empty-state">${escapeHTML(emptyText)}</p>`;
    target.onclick = (event) => {
      const button = event.target.closest("[data-choose-design]");
      if (!button) return;
      $("#appointment-design").value = button.dataset.chooseDesign;
      $("#agendar").scrollIntoView({ behavior: "smooth" });
    };
  }

  function setupBooking(state) {
    const form = $("#appointment-form");
    const dateInput = $("#appointment-date");
    const timeSelect = $("#appointment-time");
    const photoInput = $("#appointment-photo");
    let photoProcessing = false;
    const today = new Date();
    const todayLocal = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    dateInput.min = todayLocal;
    dateInput.addEventListener("change", async () => {
      const date = dateInput.value;
      timeSelect.innerHTML = '<option value="">Cargando horas...</option>';
      timeSelect.disabled = true;
      if (!date) return;
      if (new Date(`${date}T12:00:00`).getDay() === 0) {
        timeSelect.innerHTML = '<option value="">Domingo está cerrado</option>';
        showMessage($("#appointment-message"), "No se pueden agendar citas los domingos.", "error");
        return;
      }
      showMessage($("#appointment-message"), "");
      const { data, error } = await db.from("citas").select("hora").eq("fecha", date).in("estado", ["pendiente", "confirmada", "aceptada"]);
      if (error) {
        console.error("Error consultando disponibilidad", error);
        timeSelect.innerHTML = '<option value="">No se pudo cargar la disponibilidad</option>';
        showMessage($("#appointment-message"), "No se pudo consultar la disponibilidad. Intenta de nuevo.", "error");
        return;
      }
      const weekday = new Date(`${date}T12:00:00`).getDay();
      const opening = weekday === 6 ? 8 : 9;
      const closing = weekday === 6 ? 17 : 19;
      const occupied = new Set((data || []).map((appointment) => normalizeTime(appointment.hora)));
      const now = new Date();
      const available = [];
      for (let hour = opening; hour < closing; hour += 1) {
        const value = `${String(hour).padStart(2, "0")}:00`;
        if (date === todayLocal && hour <= now.getHours()) continue;
        if (!occupied.has(value)) available.push(value);
      }
      timeSelect.innerHTML = `<option value="">${available.length ? "Selecciona una hora" : "No hay horas disponibles"}</option>${available.map((time) => `<option value="${time}">${formatTime(time)}</option>`).join("")}`;
      timeSelect.disabled = available.length === 0;
    });

    photoInput.addEventListener("change", async () => {
      const file = photoInput.files[0];
      if (!file) {
        state.photoData = "";
        $("#photo-preview").hidden = true;
        return;
      }
      if (!file.type.startsWith("image/")) {
        photoInput.value = "";
        state.photoData = "";
        $("#photo-preview").hidden = true;
        showMessage($("#appointment-message"), "Selecciona un archivo de imagen válido.", "error");
        return;
      }
      state.photoData = "";
      $("#photo-preview").hidden = true;
      photoProcessing = true;
      try {
        state.photoData = await optimizeImage(file);
        $("#photo-preview").src = state.photoData;
        $("#photo-preview").hidden = false;
        showMessage($("#appointment-message"), "");
      } catch (error) {
        reportError($("#appointment-message"), "No se pudo procesar la foto", error);
      } finally {
        photoProcessing = false;
      }
    });

    let submissionInProgress = false;
    const submitButton = $('button[type="submit"]', form);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (submissionInProgress) return;
      submissionInProgress = true;
      submitButton.disabled = true;
      try {
        if (photoProcessing) {
          showMessage($("#appointment-message"), "Espera a que termine de procesarse la foto.", "error");
          return;
        }
        const data = new FormData(form);
        const date = String(data.get("fecha"));
        const phone = normalizePhone(data.get("telefono"));
        if (phone.length < 8) {
          showMessage($("#appointment-message"), "Escribe un número de teléfono válido.", "error");
          return;
        }
        if (new Date(`${date}T12:00:00`).getDay() === 0) {
          showMessage($("#appointment-message"), "No se pueden agendar citas los domingos.", "error");
          return;
        }
        showMessage($("#appointment-message"), "Enviando solicitud...");
        const { data: current, error: availabilityError } = await db.from("citas").select("id").eq("fecha", date).eq("hora", data.get("hora")).in("estado", ["pendiente", "confirmada", "aceptada"]).limit(1);
        if (availabilityError) {
          reportError($("#appointment-message"), "No se pudo confirmar la disponibilidad", availabilityError);
          return;
        }
        if (current && current.length) {
          showMessage($("#appointment-message"), "Esa hora acaba de ocuparse. Elige otra hora.", "error");
          dateInput.dispatchEvent(new Event("change"));
          return;
        }
        const appointment = {
          nombre: String(data.get("nombre")).trim(),
          telefono: phone,
          servicio: String(data.get("servicio")),
          diseno: String(data.get("diseno") || ""),
          fecha: date,
          hora: String(data.get("hora")),
          foto_url: state.photoData || null,
          estado: "pendiente"
        };
        const { error } = await db.from("citas").insert(appointment);
        if (error) {
          reportError($("#appointment-message"), "No se pudo enviar la solicitud", error);
          return;
        }
        showMessage($("#appointment-message"), "¡Solicitud enviada! Puedes consultar el estado de tu cita con tu teléfono.", "success");
        form.reset();
        state.photoData = "";
        $("#photo-preview").hidden = true;
        timeSelect.innerHTML = '<option value="">Primero elige una fecha</option>';
        timeSelect.disabled = true;
      } finally {
        submissionInProgress = false;
        submitButton.disabled = false;
      }
    });
  }

  function normalizeTime(time) {
    const match = String(time || "").match(/^(\d{1,2}):(\d{2})/);
    return match ? `${match[1].padStart(2, "0")}:${match[2]}` : String(time || "");
  }

  function formatTime(time) {
    const [hour, minute] = normalizeTime(time).split(":").map(Number);
    if (!Number.isFinite(hour)) return time;
    const date = new Date(2000, 0, 1, hour, minute || 0);
    return new Intl.DateTimeFormat("es-MX", { hour: "numeric", minute: "2-digit" }).format(date);
  }

  function optimizeImage(file) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const source = URL.createObjectURL(file);
      image.onload = () => {
        URL.revokeObjectURL(source);
        const scale = Math.min(1, 1000 / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("No se pudo preparar la imagen."));
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      image.onerror = () => {
        URL.revokeObjectURL(source);
        reject(new Error("El archivo de imagen no se pudo abrir."));
      };
      image.src = source;
    });
  }

  function setupLookup() {
    $("#lookup-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const enteredPhone = $("#lookup-phone").value.trim();
      const phone = normalizePhone(enteredPhone);
      const target = $("#lookup-results");
      target.textContent = "Buscando...";
      const searchPhones = [...new Set([enteredPhone, phone].filter(Boolean))];
      const { data, error } = await db.from("citas").select("servicio,diseno,fecha,hora,estado").in("telefono", searchPhones).order("fecha", { ascending: false });
      if (error) {
        console.error("Error buscando citas", error);
        target.textContent = "No se pudieron consultar tus citas. Intenta de nuevo.";
        return;
      }
      if (!data || !data.length) {
        target.textContent = "No encontramos citas con ese teléfono.";
        return;
      }
      target.innerHTML = data.map((appointment) => {
        const accepted = appointment.estado === "confirmada" || appointment.estado === "aceptada";
        const confirmation = accepted ? "<strong>✅ Tu cita fue confirmada por CROWN NAILS - Valery Rivera</strong>" : "";
        return `<article class="appointment-result"><span><strong>${escapeHTML(appointment.servicio)}</strong>${appointment.diseno ? ` · ${escapeHTML(appointment.diseno)}` : ""}<br>${escapeHTML(appointment.fecha)} · ${escapeHTML(formatTime(appointment.hora))}</span><span class="status status-${escapeHTML(appointment.estado)}">${escapeHTML(appointment.estado)}</span>${confirmation}</article>`;
      }).join("");
    });
  }

  function setupReviews() {
    const form = $("#review-form");
    const photoInput = $("#review-photo");
    const preview = $("#review-photo-preview");
    let photoData = "";
    let photoProcessing = false;
    photoInput.addEventListener("change", async () => {
      const file = photoInput.files[0];
      if (!file) {
        photoData = "";
        preview.hidden = true;
        return;
      }
      if (!file.type.startsWith("image/")) {
        photoInput.value = "";
        photoData = "";
        preview.hidden = true;
        showMessage($("#review-message"), "Selecciona un archivo de imagen válido.", "error");
        return;
      }
      photoData = "";
      preview.hidden = true;
      photoProcessing = true;
      try {
        photoData = await optimizeImage(file);
        preview.src = photoData;
        preview.hidden = false;
        showMessage($("#review-message"), "");
      } catch (error) {
        reportError($("#review-message"), "No se pudo procesar la foto", error);
      } finally {
        photoProcessing = false;
      }
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (photoProcessing) {
        showMessage($("#review-message"), "Espera a que termine de procesarse la foto.", "error");
        return;
      }
      const values = new FormData(form);
      const { error } = await db.from("resenas").insert({
        nombre: String(values.get("nombre")).trim(),
        mensaje: String(values.get("mensaje")).trim(),
        estrellas: Number(values.get("estrellas")),
        foto_url: photoData || null,
        estado: "pendiente"
      });
      if (error) {
        reportError($("#review-message"), "No se pudo guardar la reseña", error);
        return;
      }
      showMessage($("#review-message"), "Gracias, tu reseña está en revisión ✨", "success");
      form.reset();
      photoData = "";
      preview.hidden = true;
    });
  }

  function renderReviews(reviews) {
    $("#reviews-list").innerHTML = reviews.length ? reviews.map((review) => {
      const stars = Math.max(0, Math.min(5, Number(review.estrellas) || 0));
      const photo = review.foto_url ? `<img class="review-photo" src="${escapeHTML(review.foto_url)}" alt="Foto enviada con la reseña de ${escapeHTML(review.nombre)}" loading="lazy">` : "";
      return `<article class="review-card"><div class="review-stars" aria-label="${stars} de 5 estrellas">${"★".repeat(stars)}${"☆".repeat(5 - stars)}</div><p>${escapeHTML(review.mensaje)}</p>${photo}<strong>${escapeHTML(review.nombre)}</strong></article>`;
    }).join("") : '<p class="empty-state">Sé la primera en compartir tu experiencia.</p>';
  }

  function setupLocationActions() {
    const video = $("#location-video");
    const soundButton = $("#location-video-sound");
    if (video && soundButton) {
      soundButton.addEventListener("click", () => {
        video.muted = !video.muted;
        soundButton.textContent = video.muted ? "Activar sonido" : "Silenciar";
        soundButton.setAttribute("aria-label", video.muted ? "Activar sonido" : "Silenciar video");
        soundButton.setAttribute("aria-pressed", String(!video.muted));
      });
    }

    const copyButton = $("#copy-address");
    if (!copyButton) return;
    copyButton.addEventListener("click", async () => {
      const address = $("#location-address").textContent.trim();
      if (!address || address === "La dirección estará disponible pronto.") return;
      try {
        await navigator.clipboard.writeText(address);
      } catch (error) {
        const temporaryInput = document.createElement("textarea");
        temporaryInput.value = address;
        temporaryInput.setAttribute("readonly", "");
        temporaryInput.style.position = "fixed";
        temporaryInput.style.opacity = "0";
        document.body.appendChild(temporaryInput);
        temporaryInput.select();
        const copied = document.execCommand("copy");
        temporaryInput.remove();
        if (!copied) {
          reportError($("#copy-address-message"), "No se pudo copiar la dirección", error);
          return;
        }
      }
      showMessage($("#copy-address-message"), "Dirección copiada al portapapeles.", "success");
    });
  }

  function safeHttpsUrl(value) {
    if (!value) return "";
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : "";
    } catch {
      return "";
    }
  }

  function renderLocation(config) {
    const localName = String(config?.nombre_local || "CROWN NAILS - Valery Rivera").trim();
    const address = String(config?.direccion || "").trim();
    const hours = String(config?.horario || "").trim();
    const addressLabel = address || "La dirección estará disponible pronto.";
    const hoursLabel = hours || "Consulta nuestro horario en el panel de administración.";
    const phone = String(config?.telefono || "").replace(/\D/g, "");

    $("#header-local-name").textContent = localName;
    $("#footer-local-name").textContent = localName;
    $("#location-address").textContent = addressLabel;
    $("#location-hours").textContent = hoursLabel;
    $("#footer-address").textContent = addressLabel;
    $("#footer-hours").textContent = hoursLabel;
    $("#copy-address").disabled = !address;

    const directions = $("#maps-directions");
    const footerDirections = $("#footer-directions");
    directions.href = DEFAULT_MAPS_LINK;
    directions.hidden = false;
    footerDirections.href = DEFAULT_MAPS_LINK;
    footerDirections.hidden = false;

    const whatsappUrl = phone ? `https://wa.me/${phone}` : "https://wa.me/";
    ["location-whatsapp", "floating-whatsapp", "footer-whatsapp", "hero-whatsapp"].forEach((id) => {
      const link = document.getElementById(id);
      if (link) link.href = whatsappUrl;
    });
    const socialLinks = $("#footer-social-links");
    const socials = [
      ["WhatsApp", whatsappUrl],
      ["Instagram", safeHttpsUrl(config?.instagram) || "https://www.instagram.com/"]
    ].filter(([, href]) => href);
    socialLinks.innerHTML = socials.map(([label, href]) =>
      `<a href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer">${escapeHTML(label)}</a>`).join("");
  }

  function initAdmin() {
    if (!ensureConfigured()) {
      $("#admin-login").hidden = false;
      $("#admin-panel").hidden = true;
    }
    const login = $("#admin-login");
    const panel = $("#admin-panel");
    const authenticated = sessionStorage.getItem(ADMIN_SESSION_KEY) === "true";
    login.hidden = authenticated;
    panel.hidden = !authenticated || !db;
    const adminImages = {
      disenos: { field: "foto", input: $("#design-photo"), preview: $("#design-photo-preview"), data: "", processing: false },
      promociones: { field: "imagen", input: $("#promotion-photo"), preview: $("#promotion-photo-preview"), data: "", processing: false }
    };
    Object.values(adminImages).forEach(setupAdminImageUpload);

    const designCategory = $('select[name="categoria"]', $("#design-admin-form"));
    designCategory.innerHTML = CATEGORIES.map((category) => `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`).join("");

    $("#admin-login-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      if (form.get("email") === ADMIN_EMAIL && form.get("password") === ADMIN_PASSWORD) {
        sessionStorage.setItem(ADMIN_SESSION_KEY, "true");
        login.hidden = true;
        panel.hidden = !db;
        if (db) loadAdmin();
        return;
      }
      showMessage($("#login-message"), "Correo o contraseña incorrectos.", "error");
    });
    $("#admin-logout").addEventListener("click", () => {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
      panel.hidden = true;
      login.hidden = false;
    });
    $$(".refresh-admin").forEach((button) => button.addEventListener("click", loadAdmin));
    $$(".reset-form").forEach((button) => button.addEventListener("click", () => {
      const form = $(`#${button.dataset.form}`);
      form.reset();
      const table = button.dataset.form === "design-admin-form" ? "disenos" : button.dataset.form === "promotion-admin-form" ? "promociones" : "";
      if (table) clearAdminImage(adminImages[table]);
    }));

    $("#service-admin-form").addEventListener("submit", (event) => saveRecord(event, "service-admin-form", "servicios", ["nombre", "descripcion", "precio"]));
    $("#design-admin-form").addEventListener("submit", (event) => saveRecord(event, "design-admin-form", "disenos", ["nombre", "categoria", "precio", "popular", "nuevo"], adminImages.disenos, true));
    $("#promotion-admin-form").addEventListener("submit", (event) => saveRecord(event, "promotion-admin-form", "promociones", ["titulo", "descripcion", "descuento"], adminImages.promociones));
    $("#location-config-form").addEventListener("submit", saveLocationConfig);
    $("#admin-panel").addEventListener("click", (event) => handleAdminAction(event, adminImages));
    $("#admin-panel").addEventListener("submit", handleAdminReviewEdit);
    if (authenticated && db) loadAdmin();
  }

  async function loadAdmin() {
    showMessage($("#admin-notice"), "Actualizando datos...");
    const [appointments, services, designs, promotions, locationConfig, reviews] = await Promise.all([
      db.from("citas").select("id,nombre,telefono,servicio,diseno,fecha,hora,estado").order("fecha", { ascending: false }),
      db.from("servicios").select("id,nombre,descripcion,precio").order("nombre"),
      db.from("disenos").select("id,nombre,categoria,precio,foto,popular,nuevo").order("nombre"),
      db.from("promociones").select("id,titulo,descripcion,descuento,imagen").order("titulo"),
      db.from("configuracion").select("id,nombre_local,telefono,direccion,horario,instagram").limit(1).maybeSingle(),
      db.from("resenas").select("id,nombre,mensaje,estrellas,foto_url,fecha,estado").order("fecha", { ascending: false })
    ]);
    const errors = [appointments, services, designs, promotions, locationConfig, reviews].filter((result) => result.error);
    if (errors.length) {
      errors.forEach((result) => console.error("Error cargando panel de administración", result.error));
      showMessage($("#admin-notice"), "No se pudieron cargar todos los datos. Revisa las políticas de Supabase e intenta actualizar.", "error");
    } else {
      showMessage($("#admin-notice"), "");
    }
    const appointmentRows = appointments.data || [];
    $("#stat-appointments").textContent = String(appointmentRows.length);
    $("#stat-pending").textContent = String(appointmentRows.filter((item) => item.estado === "pendiente").length);
    $("#stat-accepted").textContent = String(appointmentRows.filter((item) => item.estado === "confirmada" || item.estado === "aceptada").length);
    $("#stat-designs").textContent = String((designs.data || []).length);
    renderAdminAppointments(appointmentRows);
    renderAdminReviews(reviews.data || []);
    renderAdminList("admin-services", services.data || [], "servicios");
    renderAdminList("admin-designs", designs.data || [], "disenos");
    renderAdminList("admin-promotions", promotions.data || [], "promociones");
    if (!locationConfig.error) {
      populateLocationForm(locationConfig.data);
      const phone = String(locationConfig.data?.telefono || "").replace(/\D/g, "");
      const whatsappUrl = phone ? `https://wa.me/${phone}` : "https://wa.me/";
      $("#floating-whatsapp").href = whatsappUrl;
      $("#hero-whatsapp").href = whatsappUrl;
    }
  }

  function populateLocationForm(config) {
    const form = $("#location-config-form");
    form.reset();
    form.elements.namedItem("id").value = config?.id ?? "";
    const defaults = { nombre_local: "CROWN NAILS - Valery Rivera", telefono: "", direccion: "", horario: "", instagram: "" };
    Object.entries(defaults).forEach(([field, value]) => {
      form.elements.namedItem(field).value = config?.[field] ?? value;
    });
  }

  async function saveLocationConfig(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const config = {};
    ["nombre_local", "telefono", "direccion", "horario", "instagram"].forEach((field) => {
      config[field] = String(values.get(field) || "").trim();
    });
    const id = values.get("id");
    const result = id
      ? await db.from("configuracion").update(config).eq("id", id)
      : await db.from("configuracion").insert(config);
    if (result.error) {
      reportError($("#admin-notice"), "No se pudo guardar la configuración del local", result.error);
      return;
    }
    showMessage($("#admin-notice"), "Configuración del local guardada correctamente.", "success");
    await loadAdmin();
  }

  function renderAdminAppointments(appointments) {
    const target = $("#admin-appointments");
    if (!appointments.length) {
      target.innerHTML = '<p class="empty-state">Todavía no hay citas.</p>';
      return;
    }
    target.innerHTML = `<table class="data-table"><thead><tr><th>Cliente</th><th>Contacto</th><th>Servicio / diseño</th><th>Fecha y hora</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>${appointments.map((item) => {
      const confirmed = item.estado === "confirmada" || item.estado === "aceptada";
      const notifyUrl = confirmed || item.estado === "rechazada" ? appointmentWhatsAppUrl(item) : "";
      return `
      <tr><td>${escapeHTML(item.nombre)}</td><td>${escapeHTML(item.telefono)}</td><td>${escapeHTML(item.servicio)}${item.diseno ? `<br><small>${escapeHTML(item.diseno)}</small>` : ""}</td>
      <td>${escapeHTML(item.fecha)}<br>${escapeHTML(formatTime(item.hora))}</td><td><span class="status status-${escapeHTML(item.estado)}">${escapeHTML(item.estado)}</span></td>
      <td><div class="row-actions">${!confirmed ? `<button class="button button-primary" type="button" data-appointment-status="confirmada" data-id="${escapeHTML(item.id)}">Aceptar</button>` : ""}
      ${item.estado !== "rechazada" ? `<button class="button button-outline" type="button" data-appointment-status="rechazada" data-id="${escapeHTML(item.id)}">Rechazar</button>` : ""}
      ${notifyUrl ? `<a class="button button-whatsapp" href="${escapeHTML(notifyUrl)}" target="_blank" rel="noopener noreferrer">Avisar por WhatsApp</a>` : ""}
      <button class="button button-danger" type="button" data-delete-table="citas" data-id="${escapeHTML(item.id)}" data-record-name="${escapeHTML(item.nombre)}">🗑️ Eliminar</button></div></td></tr>`;
    }).join("")}</tbody></table>`;
  }

  function appointmentWhatsAppUrl(appointment) {
    const phone = normalizePhone(appointment.telefono);
    if (!phone) return "";
    const recipient = phone.startsWith("506") ? phone : `506${phone}`;
    const time = formatTime(String(appointment.hora));
    const message = appointment.estado === "rechazada"
      ? `👑 Hola ${appointment.nombre}! Tu cita en Crown Nails no pudo ser aceptada en esa fecha 💅\nQuieres que te ayudemos a reagendar otra fecha? 📅✨`
      : `👑 Hola ${appointment.nombre}! ✨\nTu cita en Crown Nails fue aceptada! 💅\n📅 Fecha: ${appointment.fecha} ⏰ Hora: ${time}\nServicio: ${appointment.servicio} 💖\nTe esperamos!`;
    return `https://wa.me/${recipient}?text=${encodeURIComponent(message)}`;
  }

  function renderAdminReviews(reviews) {
    renderAdminReviewList("admin-pending-reviews", reviews.filter((review) => review.estado === "pendiente"), true);
    renderAdminReviewList("admin-published-reviews", reviews.filter((review) => review.estado === "publicada"), false);
  }

  function renderAdminReviewList(targetId, reviews, pending) {
    const target = document.getElementById(targetId);
    if (!reviews.length) {
      target.innerHTML = `<p class="empty-state">${pending ? "No hay reseñas pendientes." : "Aún no hay reseñas publicadas."}</p>`;
      return;
    }
    target.innerHTML = `<div class="admin-review-list">${reviews.map((review) => {
      const stars = Math.max(1, Math.min(5, Number(review.estrellas) || 1));
      const photo = review.foto_url
        ? `<img class="admin-review-photo" src="${escapeHTML(review.foto_url)}" alt="Foto enviada por ${escapeHTML(review.nombre)}" loading="lazy">`
        : "";
      const starOptions = [5, 4, 3, 2, 1].map((value) =>
        `<option value="${value}"${stars === value ? " selected" : ""}>${value} ${"★".repeat(value)}</option>`).join("");
      return `<article class="admin-review-card" data-review-card>
        <div class="admin-review-display" data-review-display>
          <div class="admin-review-header"><strong>${escapeHTML(review.nombre)}</strong><span class="admin-review-stars" aria-label="${stars} de 5 estrellas">${"★".repeat(stars)}${"☆".repeat(5 - stars)}</span>
          <time class="admin-review-date" datetime="${escapeHTML(review.fecha || "")}">${escapeHTML(formatReviewDate(review.fecha))}</time></div>
          <p class="admin-review-text">${escapeHTML(review.mensaje)}</p>${photo}
        </div>
        <div class="row-actions">
          ${pending ? `<button class="button button-primary" type="button" data-review-action="publish" data-id="${escapeHTML(review.id)}">Aceptar / Publicar</button>` : ""}
          <button class="button button-outline" type="button" data-review-action="edit">Editar</button>
          <button class="button button-danger" type="button" data-review-action="delete" data-id="${escapeHTML(review.id)}" data-record-name="${escapeHTML(review.nombre)}">🗑️ Eliminar</button>
        </div>
        <form class="admin-review-edit-form" data-review-edit-form="${escapeHTML(review.id)}" hidden>
          <label>Texto de la reseña<textarea name="mensaje" required maxlength="500" rows="4">${escapeHTML(review.mensaje)}</textarea></label>
          <label>Estrellas<select name="estrellas" required>${starOptions}</select></label>
          <div class="row-actions"><button class="button button-primary" type="submit">Guardar cambios</button><button class="button button-outline" type="button" data-review-action="cancel">Cancelar</button></div>
        </form>
      </article>`;
    }).join("")}</div>`;
  }

  function formatReviewDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Fecha no disponible" : date.toLocaleString("es-MX");
  }

  function renderAdminList(targetId, rows, table) {
    const target = document.getElementById(targetId);
    if (!rows.length) {
      target.innerHTML = '<p class="empty-state">Aún no hay registros.</p>';
      return;
    }
    target.innerHTML = rows.map((row) => {
      const title = row.nombre || row.titulo;
      const detail = table === "servicios" ? `${row.descripcion || ""} · ${money(row.precio)}`
        : table === "disenos" ? `${row.categoria} · ${money(row.precio)}${row.popular ? " · Popular" : ""}${row.nuevo ? " · Nuevo" : ""}`
          : `${row.descripcion || ""} · ${row.descuento}`;
      return `<div class="admin-list-row"><div><strong>${escapeHTML(title)}</strong><small>${escapeHTML(detail)}</small></div><div class="row-actions"><button class="button button-outline" type="button" data-edit-table="${table}" data-record="${escapeHTML(JSON.stringify(row))}">Editar</button><button class="button button-danger" type="button" data-delete-table="${table}" data-id="${escapeHTML(row.id)}" data-record-name="${escapeHTML(title)}">🗑️ Eliminar</button></div></div>`;
    }).join("");
  }

  function setupAdminImageUpload(imageState) {
    imageState.input.addEventListener("change", async () => {
      const file = imageState.input.files[0];
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        imageState.input.value = "";
        showMessage($("#admin-notice"), "Selecciona un archivo de imagen válido.", "error");
        return;
      }
      imageState.processing = true;
      try {
        imageState.data = await optimizeImage(file);
        imageState.preview.src = imageState.data;
        imageState.preview.hidden = false;
        showMessage($("#admin-notice"), "");
      } catch (error) {
        reportError($("#admin-notice"), "No se pudo procesar la foto", error);
      } finally {
        imageState.processing = false;
      }
    });
  }

  function clearAdminImage(imageState) {
    imageState.data = "";
    imageState.processing = false;
    imageState.input.value = "";
    imageState.preview.removeAttribute("src");
    imageState.preview.hidden = true;
  }

  async function saveRecord(event, formId, table, fields, imageState = null, requireImage = false) {
    event.preventDefault();
    const form = event.currentTarget;
    if (imageState?.processing) {
      showMessage($("#admin-notice"), "Espera a que termine de procesarse la foto.", "error");
      return;
    }
    if (requireImage && !imageState?.data) {
      showMessage($("#admin-notice"), "Selecciona una foto para el diseño.", "error");
      return;
    }
    const values = new FormData(form);
    const record = {};
    fields.forEach((field) => {
      const input = form.elements.namedItem(field);
      record[field] = input.type === "checkbox" ? input.checked : input.type === "number" ? Number(values.get(field)) : String(values.get(field) || "").trim();
    });
    if (imageState) record[imageState.field] = imageState.data || null;
    const id = values.get("id");
    const result = id
      ? await db.from(table).update(record).eq("id", id)
      : await db.from(table).insert(record);
    if (result.error) {
      reportError($("#admin-notice"), "No se pudo guardar el registro", result.error);
      return;
    }
    form.reset();
    form.elements.namedItem("id").value = "";
    if (imageState) clearAdminImage(imageState);
    showMessage($("#admin-notice"), "Cambios guardados correctamente.", "success");
    await loadAdmin();
  }

  async function handleAdminAction(event, adminImages) {
    const reviewTab = event.target.closest("[data-review-tab]");
    if (reviewTab) {
      const section = $("#reviews-admin-section");
      const activeTab = reviewTab.dataset.reviewTab;
      $("#reviews-admin-title").textContent = activeTab === "pending" ? "Reseñas Pendientes" : "Reseñas Publicadas";
      $$("[data-review-tab]", section).forEach((tab) => {
        const selected = tab.dataset.reviewTab === activeTab;
        tab.setAttribute("aria-selected", String(selected));
        tab.classList.toggle("button-primary", selected);
        tab.classList.toggle("button-outline", !selected);
      });
      $$("[role='tabpanel']", section).forEach((panel) => {
        panel.hidden = panel.id !== reviewTab.getAttribute("aria-controls");
      });
      return;
    }
    const reviewAction = event.target.closest("[data-review-action]");
    if (reviewAction) {
      const card = reviewAction.closest("[data-review-card]");
      const action = reviewAction.dataset.reviewAction;
      if (action === "edit" || action === "cancel") {
        card.querySelector("[data-review-display]").hidden = action === "edit";
        const form = card.querySelector("[data-review-edit-form]");
        if (action === "cancel") form.reset();
        form.hidden = action !== "edit";
        if (action === "edit") form.elements.namedItem("mensaje").focus();
        return;
      }
      if (action === "delete" && !window.confirm(`¿Seguro que querés eliminar esta reseña de ${reviewAction.dataset.recordName}?`)) return;
      reviewAction.disabled = true;
      const result = action === "publish"
        ? await db.from("resenas").update({ estado: "publicada" }).eq("id", reviewAction.dataset.id)
        : await db.from("resenas").delete().eq("id", reviewAction.dataset.id);
      if (result.error) {
        reviewAction.disabled = false;
        reportError($("#admin-notice"), action === "publish" ? "No se pudo publicar la reseña" : "No se pudo eliminar la reseña", result.error);
        return;
      }
      showMessage($("#admin-notice"), action === "publish" ? "Reseña publicada." : "Reseña eliminada.", "success");
      await loadAdmin();
      return;
    }
    const statusButton = event.target.closest("[data-appointment-status]");
    if (statusButton) {
      statusButton.disabled = true;
      const { error } = await db.from("citas").update({ estado: statusButton.dataset.appointmentStatus }).eq("id", statusButton.dataset.id);
      if (error) {
        statusButton.disabled = false;
        reportError($("#admin-notice"), "No se pudo actualizar la cita", error);
        return;
      }
      showMessage($("#admin-notice"), "Estado de la cita actualizado.", "success");
      await loadAdmin();
      return;
    }
    const editButton = event.target.closest("[data-edit-table]");
    if (editButton) {
      const row = JSON.parse(editButton.dataset.record);
      const table = editButton.dataset.editTable;
      const formId = table === "servicios" ? "service-admin-form" : table === "disenos" ? "design-admin-form" : "promotion-admin-form";
      const form = document.getElementById(formId);
      Object.entries(row).forEach(([key, value]) => {
        const input = form.elements.namedItem(key);
        if (!input) return;
        if (input.type === "file") return;
        if (input.type === "checkbox") input.checked = Boolean(value);
        else input.value = value ?? "";
      });
      if (adminImages[table]) {
        const imageState = adminImages[table];
        imageState.data = row[imageState.field] || "";
        imageState.preview.src = imageState.data;
        imageState.preview.hidden = !imageState.data;
      }
      form.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const deleteButton = event.target.closest("[data-delete-table]");
    if (deleteButton) {
      const recordName = deleteButton.dataset.recordName;
      const confirmed = deleteButton.dataset.deleteTable === "citas"
        ? window.confirm(`¿Seguro que querés eliminar esta cita de ${recordName}?`)
        : window.confirm(`¿Seguro que querés eliminar "${recordName}"? Esta acción no se puede deshacer.`);
      if (!confirmed) return;
      deleteButton.disabled = true;
      const { error } = await db.from(deleteButton.dataset.deleteTable).delete().eq("id", deleteButton.dataset.id);
      if (error) {
        deleteButton.disabled = false;
        reportError($("#admin-notice"), "No se pudo eliminar el registro", error);
        return;
      }
      showMessage($("#admin-notice"), "Registro eliminado.", "success");
      await loadAdmin();
    }
  }

  async function handleAdminReviewEdit(event) {
    const form = event.target.closest("[data-review-edit-form]");
    if (!form) return;
    event.preventDefault();
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    const values = new FormData(form);
    const { error } = await db.from("resenas").update({
      mensaje: String(values.get("mensaje")).trim(),
      estrellas: Number(values.get("estrellas"))
    }).eq("id", form.dataset.reviewEditForm);
    if (error) {
      submitButton.disabled = false;
      reportError($("#admin-notice"), "No se pudo guardar la reseña", error);
      return;
    }
    showMessage($("#admin-notice"), "Reseña actualizada.", "success");
    await loadAdmin();
  }
})();
