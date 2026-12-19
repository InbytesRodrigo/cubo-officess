(function () {
  "use strict";

  var SLOTS = [
    { id: "hero", title: "Hero — foto do topo", desc: "Imagem principal que abre o site.", fallback: "/assets/1.jpg" },
    { id: "espaco", title: "O Espaço", desc: "Foto ao lado do texto “Arquitetura quieta”.", fallback: "/assets/2.jpg" },
    { id: "statement", title: "Faixa de destaque", desc: "Fundo da frase “Um cubo é precisão”.", fallback: "/assets/5.jpg" },
    { id: "sala1", title: "Galeria — Sala 1", desc: "Foto grande do mosaico de salas.", fallback: "/assets/3.jpg" },
    { id: "sala2", title: "Galeria — Sala 2", desc: "Foto pequena superior do mosaico.", fallback: "/assets/4.jpg" },
    { id: "sala3", title: "Galeria — Sala 3", desc: "Foto pequena inferior do mosaico.", fallback: "/assets/6.jpg" },
    { id: "sala4", title: "Galeria — Sala 4", desc: "Foto média do mosaico.", fallback: "/assets/7.jpg" },
    { id: "sala5", title: "Galeria — Sala 5", desc: "Foto média do mosaico.", fallback: "/assets/8.jpg" },
    { id: "sala6", title: "Galeria — Sala 6", desc: "Foto larga do mosaico.", fallback: "/assets/9.jpg" },
    { id: "ecommerce", title: "Ecommerce", desc: "Fundo da seção “Tenha seu Ecommerce aqui”.", fallback: "/assets/8.jpg" },
    { id: "local", title: "Localização", desc: "Foto ao lado do endereço.", fallback: "/assets/9.jpg" },
    { id: "videoPoster", title: "Capa do vídeo", desc: "Imagem exibida antes do play no vídeo Conheça-nos.", fallback: "/assets/3.jpg" },
  ];

  var IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/avif", "image/gif"];
  var VIDEO_TYPES = ["video/mp4", "video/webm"];

  var state = {
    authed: false,
    config: { media: {}, video: null, tracking: { ga4: "", gtm: "", pixel: "", gsc: "" } },
    defaultPassword: true,
    pending: null,
    busy: false,
  };

  var loginView = document.getElementById("loginView");
  var appView = document.getElementById("appView");
  var loginForm = document.getElementById("loginForm");
  var loginPassword = document.getElementById("loginPassword");
  var loginSubmit = document.getElementById("loginSubmit");
  var loginMsg = document.getElementById("loginMsg");
  var logoutBtn = document.getElementById("logoutBtn");
  var photoGrid = document.getElementById("photoGrid");
  var videoPanel = document.getElementById("videoPanel");
  var trackingForm = document.getElementById("trackingForm");
  var trackingMsg = document.getElementById("trackingMsg");
  var trackingSubmit = document.getElementById("trackingSubmit");
  var passwordForm = document.getElementById("passwordForm");
  var passwordMsg = document.getElementById("passwordMsg");
  var passwordSubmit = document.getElementById("passwordSubmit");
  var accessHint = document.getElementById("accessHint");
  var filePicker = document.getElementById("filePicker");
  var toastEl = document.getElementById("toast");
  var toastTimer = null;

  function sleep(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
    var units = ["B", "KB", "MB", "GB"];
    var index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    var value = bytes / Math.pow(1024, index);
    return value.toFixed(value >= 10 || index === 0 ? 0 : value >= 1 ? 1 : 2).replace(".", ",") + " " + units[index];
  }

  function formatDate(iso) {
    try {
      return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    } catch (e) {
      return "";
    }
  }

  function safeUrl(url, fallback) {
    if (typeof url === "string" && url.indexOf("/media/") === 0) return url;
    return fallback;
  }

  function showToast(message, isError) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.toggle("is-error", Boolean(isError));
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.hidden = true;
    }, 4200);
  }

  async function api(path, options) {
    options = options || {};
    var headers = Object.assign({ Accept: "application/json" }, options.headers || {});
    if (typeof options.body === "string") headers["Content-Type"] = "application/json";
    var response = await fetch(path, {
      method: options.method || "GET",
      credentials: "same-origin",
      headers: headers,
      body: options.body,
    });
    var data = null;
    try {
      data = await response.json();
    } catch (e) {
      data = null;
    }
    if (response.status === 401 && state.authed) {
      state.authed = false;
      showLogin("Sua sessão expirou. Entre novamente.");
      throw new Error("Sessão expirada.");
    }
    if (!response.ok) throw new Error((data && data.error) || "Não foi possível concluir a ação.");
    return data;
  }

  function setMessage(el, message, isError) {
    if (!el) return;
    el.textContent = message;
    el.classList.toggle("is-error", Boolean(isError));
    el.hidden = !message;
  }

  /* ---------- Login ---------- */
  function showLogin(message) {
    if (appView) appView.hidden = true;
    if (loginView) loginView.hidden = false;
    setMessage(loginMsg, message || "", true);
    if (loginPassword) {
      loginPassword.value = "";
      setTimeout(function () {
        loginPassword.focus();
      }, 60);
    }
  }

  function showApp() {
    state.authed = true;
    if (loginView) loginView.hidden = true;
    if (appView) appView.hidden = false;
    setMessage(loginMsg, "", false);
    loadConfig();
  }

  if (loginForm) {
    loginForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      var password = loginPassword ? loginPassword.value : "";
      if (!password) {
        setMessage(loginMsg, "Digite a senha.", true);
        return;
      }
      loginSubmit.disabled = true;
      loginSubmit.textContent = "Entrando...";
      setMessage(loginMsg, "", false);
      try {
        await api("/api/auth", { method: "POST", body: JSON.stringify({ action: "login", password: password }) });
        showApp();
      } catch (err) {
        setMessage(loginMsg, err.message || "Não foi possível entrar.", true);
      } finally {
        loginSubmit.disabled = false;
        loginSubmit.textContent = "Entrar";
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", async function () {
      try {
        await api("/api/auth", { method: "POST", body: JSON.stringify({ action: "logout" }) });
      } catch (e) {
        /* segue para a tela de login */
      }
      state.authed = false;
      showLogin("");
    });
  }

  /* ---------- Abas ---------- */
  document.querySelectorAll(".tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      var name = tab.getAttribute("data-tab");
      document.querySelectorAll(".tab").forEach(function (other) {
        var active = other === tab;
        other.classList.toggle("is-active", active);
        other.setAttribute("aria-selected", active ? "true" : "false");
      });
      document.querySelectorAll(".panel-section").forEach(function (section) {
        section.hidden = section.getAttribute("data-panel") !== name;
      });
    });
  });

  /* ---------- Configuração ---------- */
  async function loadConfig() {
    try {
      var data = await api("/api/config");
      state.config = {
        media: data.media || {},
        video: data.video || null,
        tracking: Object.assign({ ga4: "", gtm: "", pixel: "", gsc: "" }, data.tracking || {}),
      };
      renderPhotos();
      renderVideo();
      fillTracking();
      updateAccessHint();
    } catch (err) {
      showToast(err.message || "Não foi possível carregar as configurações.", true);
    }
  }

  function updateAccessHint() {
    if (!accessHint) return;
    accessHint.textContent = state.defaultPassword
      ? "Você está usando a senha inicial das variáveis do Netlify. Troque por uma senha só sua."
      : "Senha personalizada ativa. Você pode trocá-la quando quiser.";
  }

  /* ---------- Upload em partes ---------- */
  async function uploadFile(file, slot, onProgress) {
    var init = await api("/api/upload", {
      method: "POST",
      body: JSON.stringify({ op: "init", slot: slot, filename: file.name, contentType: file.type, size: file.size }),
    });
    var id = init.id;
    var chunkSize = init.chunkSize;
    var total = init.parts;
    try {
      for (var i = 0; i < total; i++) {
        var start = i * chunkSize;
        var end = Math.min(start + chunkSize, file.size);
        var chunk = file.slice(start, end);
        var sent = false;
        var lastError = null;
        for (var attempt = 0; attempt < 3 && !sent; attempt++) {
          try {
            var response = await fetch("/api/upload?id=" + encodeURIComponent(id) + "&index=" + i, {
              method: "PUT",
              credentials: "same-origin",
              headers: { "Content-Type": "application/octet-stream" },
              body: chunk,
            });
            if (response.status === 401) {
              showLogin("Sua sessão expirou. Entre novamente.");
              state.authed = false;
              throw new Error("Sessão expirada.");
            }
            if (!response.ok) {
              var payload = null;
              try {
                payload = await response.json();
              } catch (e) {
                payload = null;
              }
              throw new Error((payload && payload.error) || "Falha ao enviar a parte " + (i + 1) + ".");
            }
            sent = true;
          } catch (err) {
            lastError = err;
            if (attempt < 2) await sleep(800 * (attempt + 1));
          }
        }
        if (!sent) throw lastError || new Error("Falha no envio do arquivo.");
        onProgress(((i + 1) / total) * 92, "Enviando parte " + (i + 1) + " de " + total + "…");
      }
      onProgress(96, "Montando o arquivo…");
      var done = await api("/api/upload", { method: "POST", body: JSON.stringify({ op: "complete", id: id }) });
      onProgress(100, "Concluído.");
      return done;
    } catch (err) {
      fetch("/api/upload", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "cancel", id: id }),
      }).catch(function () {});
      throw err;
    }
  }

  function makeProgress() {
    var wrap = document.createElement("div");
    wrap.className = "progress";
    wrap.hidden = true;
    var bar = document.createElement("div");
    bar.className = "progress-bar";
    var fill = document.createElement("i");
    bar.appendChild(fill);
    var label = document.createElement("span");
    label.className = "progress-label";
    wrap.appendChild(bar);
    wrap.appendChild(label);
    return {
      el: wrap,
      update: function (percent, text) {
        wrap.hidden = false;
        fill.style.width = Math.max(0, Math.min(100, percent)) + "%";
        label.textContent = text || "";
      },
      hide: function () {
        wrap.hidden = true;
      },
    };
  }

  function validateFile(file, kind) {
    var allowed = kind === "video" ? VIDEO_TYPES : IMAGE_TYPES;
    if (!file.type || allowed.indexOf(file.type) === -1) {
      return kind === "video"
        ? "Formato inválido. Envie um vídeo MP4 ou WebM."
        : "Formato inválido. Envie PNG, JPG, WebP, AVIF ou GIF.";
    }
    if (file.size <= 0) return "O arquivo está vazio.";
    if (file.size > 500 * 1024 * 1024) return "O arquivo passa do limite de 500 MB.";
    return null;
  }

  function pickFile(slot, kind) {
    if (state.busy) {
      showToast("Aguarde o envio atual terminar.", true);
      return;
    }
    if (!filePicker) return;
    state.pending = { slot: slot, kind: kind };
    filePicker.accept = kind === "video" ? "video/mp4,video/webm" : IMAGE_TYPES.join(",");
    filePicker.value = "";
    filePicker.click();
  }

  if (filePicker) {
    filePicker.addEventListener("change", async function () {
      var file = filePicker.files && filePicker.files[0];
      var target = state.pending;
      state.pending = null;
      if (!file || !target) return;
      var problem = validateFile(file, target.kind);
      if (problem) {
        showToast(problem, true);
        return;
      }
      state.busy = true;
      var progress = progressFor(target.slot);
      if (progress) progress.update(1, "Iniciando envio…");
      try {
        var result = await uploadFile(file, target.slot, function (percent, text) {
          if (progress) progress.update(percent, text);
        });
        if (target.slot === "video") {
          state.config.video = result.item;
          renderVideo();
        } else {
          state.config.media[target.slot] = result.item;
          renderPhotos();
        }
        showToast(target.kind === "video" ? "Vídeo publicado na seção Conheça-nos." : "Foto atualizada no site.");
      } catch (err) {
        if (progress) progress.hide();
        showToast(err.message || "Não foi possível enviar o arquivo.", true);
      } finally {
        state.busy = false;
      }
    });
  }

  function progressFor(slot) {
    var container = slot === "video" ? videoPanel : photoGrid;
    if (!container) return null;
    if (slot === "video") return container.__progress || null;
    var card = container.querySelector('[data-slot="' + slot + '"]');
    return card ? card.__progress : null;
  }

  /* ---------- Fotos ---------- */
  function renderPhotos() {
    if (!photoGrid) return;
    photoGrid.textContent = "";
    SLOTS.forEach(function (slot) {
      var item = state.config.media[slot.id];
      var card = document.createElement("article");
      card.className = "media-card";
      card.setAttribute("data-slot", slot.id);

      var preview = document.createElement("div");
      preview.className = "media-preview";
      var img = document.createElement("img");
      img.src = safeUrl(item && item.url, slot.fallback);
      img.alt = slot.title;
      img.loading = "lazy";
      preview.appendChild(img);

      var body = document.createElement("div");
      body.className = "media-body";
      var title = document.createElement("h3");
      title.textContent = slot.title;
      var desc = document.createElement("p");
      desc.textContent = slot.desc;
      var meta = document.createElement("p");
      meta.className = "media-meta" + (item ? "" : " is-default");
      meta.textContent = item
        ? "Personalizada: " + item.name + " · " + formatBytes(item.size) + " · " + formatDate(item.updatedAt)
        : "Imagem padrão do site";
      body.appendChild(title);
      body.appendChild(desc);
      body.appendChild(meta);

      var actions = document.createElement("div");
      actions.className = "media-actions";
      var uploadBtn = document.createElement("button");
      uploadBtn.type = "button";
      uploadBtn.className = "abtn abtn-primary";
      uploadBtn.textContent = item ? "Trocar foto" : "Enviar foto";
      uploadBtn.addEventListener("click", function () {
        pickFile(slot.id, "image");
      });
      actions.appendChild(uploadBtn);

      if (item) {
        var resetBtn = document.createElement("button");
        resetBtn.type = "button";
        resetBtn.className = "abtn abtn-danger";
        resetBtn.textContent = "Restaurar padrão";
        resetBtn.addEventListener("click", function () {
          removeMedia(slot.id, slot.title);
        });
        actions.appendChild(resetBtn);
      }

      var progress = makeProgress();
      card.__progress = progress;

      card.appendChild(preview);
      card.appendChild(body);
      card.appendChild(actions);
      card.appendChild(progress.el);
      photoGrid.appendChild(card);
    });
  }

  async function removeMedia(slot, label) {
    if (state.busy) {
      showToast("Aguarde o envio atual terminar.", true);
      return;
    }
    if (!window.confirm("Restaurar a imagem padrão de “" + label + "”? A imagem enviada será removida.")) return;
    state.busy = true;
    try {
      await api("/api/upload", { method: "POST", body: JSON.stringify({ op: "remove", slot: slot }) });
      if (slot === "video") {
        state.config.video = null;
        renderVideo();
        showToast("Vídeo removido do site.");
      } else {
        delete state.config.media[slot];
        renderPhotos();
        showToast("Imagem padrão restaurada.");
      }
    } catch (err) {
      showToast(err.message || "Não foi possível remover.", true);
    } finally {
      state.busy = false;
    }
  }

  /* ---------- Vídeo ---------- */
  function renderVideo() {
    if (!videoPanel) return;
    videoPanel.textContent = "";
    var item = state.config.video;

    if (item) {
      var frame = document.createElement("div");
      frame.className = "video-frame";
      var video = document.createElement("video");
      video.controls = true;
      video.playsInline = true;
      video.preload = "metadata";
      video.src = safeUrl(item.url, "");
      frame.appendChild(video);
      videoPanel.appendChild(frame);
    } else {
      var empty = document.createElement("div");
      empty.className = "video-empty";
      empty.textContent = "Nenhum vídeo enviado ainda. O site mostra a capa com o aviso de que o vídeo está sendo finalizado.";
      videoPanel.appendChild(empty);
    }

    var actions = document.createElement("div");
    actions.className = "video-actions";
    var uploadBtn = document.createElement("button");
    uploadBtn.type = "button";
    uploadBtn.className = "abtn abtn-primary";
    uploadBtn.textContent = item ? "Trocar vídeo" : "Enviar vídeo";
    uploadBtn.addEventListener("click", function () {
      pickFile("video", "video");
    });
    actions.appendChild(uploadBtn);

    if (item) {
      var removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "abtn abtn-danger";
      removeBtn.textContent = "Remover vídeo";
      removeBtn.addEventListener("click", function () {
        removeMedia("video", "Vídeo Conheça-nos");
      });
      actions.appendChild(removeBtn);
    }

    var info = document.createElement("p");
    info.className = "hint";
    info.textContent = item
      ? item.name + " · " + formatBytes(item.size) + " · enviado em " + formatDate(item.updatedAt)
      : "Formatos aceitos: MP4 e WebM. Até 500 MB.";
    actions.appendChild(info);
    videoPanel.appendChild(actions);

    var progress = makeProgress();
    videoPanel.__progress = progress;
    videoPanel.appendChild(progress.el);
  }

  /* ---------- Rastreamento ---------- */
  function fillTracking() {
    if (!trackingForm) return;
    var tracking = state.config.tracking || {};
    ["ga4", "gtm", "pixel", "gsc"].forEach(function (name) {
      var field = trackingForm.elements.namedItem(name);
      if (field) field.value = tracking[name] || "";
    });
  }

  if (trackingForm) {
    trackingForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      var payload = {};
      ["ga4", "gtm", "pixel", "gsc"].forEach(function (name) {
        var field = trackingForm.elements.namedItem(name);
        payload[name] = field ? field.value.trim() : "";
      });
      trackingSubmit.disabled = true;
      trackingSubmit.textContent = "Salvando...";
      setMessage(trackingMsg, "", false);
      try {
        var data = await api("/api/config", { method: "PUT", body: JSON.stringify({ tracking: payload }) });
        state.config.tracking = Object.assign({ ga4: "", gtm: "", pixel: "", gsc: "" }, data.tracking || payload);
        fillTracking();
        setMessage(trackingMsg, "Configurações salvas. As tags passam a carregar no site.", false);
      } catch (err) {
        setMessage(trackingMsg, err.message || "Não foi possível salvar.", true);
      } finally {
        trackingSubmit.disabled = false;
        trackingSubmit.textContent = "Salvar configurações";
      }
    });
  }

  /* ---------- Senha ---------- */
  if (passwordForm) {
    passwordForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      var current = passwordForm.elements.namedItem("current");
      var next = passwordForm.elements.namedItem("next");
      var confirm = passwordForm.elements.namedItem("confirm");
      setMessage(passwordMsg, "", false);
      if (!current.value || !next.value) {
        setMessage(passwordMsg, "Preencha a senha atual e a nova senha.", true);
        return;
      }
      if (next.value.length < 8) {
        setMessage(passwordMsg, "A nova senha precisa ter pelo menos 8 caracteres.", true);
        return;
      }
      if (next.value !== confirm.value) {
        setMessage(passwordMsg, "A confirmação não confere com a nova senha.", true);
        return;
      }
      passwordSubmit.disabled = true;
      passwordSubmit.textContent = "Alterando...";
      try {
        await api("/api/auth", { method: "POST", body: JSON.stringify({ action: "change-password", current: current.value, next: next.value }) });
        passwordForm.reset();
        state.defaultPassword = false;
        updateAccessHint();
        setMessage(passwordMsg, "Senha alterada. Use a nova senha no próximo acesso.", false);
      } catch (err) {
        setMessage(passwordMsg, err.message || "Não foi possível alterar a senha.", true);
      } finally {
        passwordSubmit.disabled = false;
        passwordSubmit.textContent = "Alterar senha";
      }
    });
  }

  /* ---------- Início ---------- */
  (async function boot() {
    try {
      var data = await api("/api/auth");
      state.defaultPassword = Boolean(data.defaultPassword);
      if (data.authenticated) {
        showApp();
      } else {
        showLogin("");
      }
    } catch (err) {
      showLogin(err.message || "Painel indisponível no momento.");
    }
  })();
})();
