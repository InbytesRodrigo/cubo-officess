(function () {
  "use strict";

  document.documentElement.classList.add("js");

  var config = { media: {}, video: null };
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var WA_BASE = "https://wa.me/5551991111717";

  function track(name, params, pixelEvent) {
    if (typeof window.cuboTrack === "function") window.cuboTrack(name, params, pixelEvent);
  }

  var yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* Header */
  var nav = document.getElementById("nav");
  function onScroll() {
    if (nav) nav.classList.toggle("is-scrolled", window.scrollY > 40);
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* Menu mobile */
  var toggle = document.getElementById("navToggle");
  var links = document.getElementById("navLinks");
  function setMenu(open) {
    if (!toggle || !links) return;
    links.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
    document.body.classList.toggle("menu-open", open);
  }
  if (toggle && links) {
    toggle.addEventListener("click", function () {
      setMenu(!links.classList.contains("open"));
    });
    links.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        setMenu(false);
      });
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") setMenu(false);
    });
  }

  /* Revelação ao rolar */
  var revealEls = document.querySelectorAll(".reveal");
  if (revealEls.length) {
    if (reduceMotion || !("IntersectionObserver" in window)) {
      revealEls.forEach(function (el) {
        el.classList.add("in");
      });
    } else {
      var observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("in");
              observer.unobserve(entry.target);
            }
          });
        },
        { rootMargin: "0px 0px -6% 0px", threshold: 0.06 }
      );
      revealEls.forEach(function (el) {
        observer.observe(el);
      });
    }
  }

  /* Vídeo Conheça-nos */
  var player = document.getElementById("videoPlayer");
  var videoBtn = document.getElementById("videoPlay");
  var videoEmbed = document.getElementById("videoEmbed");
  var videoNote = document.getElementById("videoNote");

  function posterUrl() {
    var poster = document.querySelector('[data-slot="videoPoster"]');
    if (!poster) return "";
    return poster.currentSrc || poster.src || "";
  }

  function playVideo() {
    if (!player || player.dataset.state === "playing") return;
    var url = config.video && config.video.url;
    if (!url) {
      if (videoNote) videoNote.hidden = false;
      return;
    }
    if (videoNote) videoNote.hidden = true;
    var video = document.createElement("video");
    video.controls = true;
    video.playsInline = true;
    video.autoplay = true;
    video.preload = "metadata";
    video.poster = posterUrl();
    video.src = url;
    video.setAttribute("aria-label", "Vídeo de apresentação do Cubo Oficess");
    if (videoEmbed) {
      videoEmbed.appendChild(video);
      videoEmbed.hidden = false;
    }
    player.dataset.state = "playing";
    var played = video.play();
    if (played && typeof played.catch === "function") played.catch(function () {});
    track("video_play", { video: "conheca-nos" });
  }
  if (videoBtn) videoBtn.addEventListener("click", playVideo);

  document.querySelectorAll("[data-open-video]").forEach(function (el) {
    el.addEventListener("click", function (event) {
      var section = document.getElementById("conheca");
      if (!section) return;
      event.preventDefault();
      section.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      if (videoBtn) {
        window.setTimeout(function () {
          videoBtn.focus({ preventScroll: true });
        }, 450);
      }
    });
  });

  /* Lightbox da galeria */
  var lightbox = document.getElementById("lightbox");
  var lightboxImg = document.getElementById("lightboxImg");
  var lightboxCaption = document.getElementById("lightboxCaption");
  var lightboxClose = document.getElementById("lightboxClose");

  document.querySelectorAll(".room").forEach(function (room) {
    var zoom = room.querySelector(".room-zoom");
    var img = room.querySelector("img");
    var tag = room.querySelector("figcaption span");
    var title = room.querySelector("figcaption strong");
    if (!zoom || !img || !lightbox || !lightboxImg) return;
    zoom.addEventListener("click", function () {
      lightboxImg.src = img.currentSrc || img.src;
      lightboxImg.alt = img.alt || "";
      if (lightboxCaption) {
        lightboxCaption.textContent = [tag ? tag.textContent.trim() : "", title ? title.textContent.trim() : ""]
          .filter(Boolean)
          .join(" — ");
      }
      if (typeof lightbox.showModal === "function") lightbox.showModal();
      else lightbox.setAttribute("open", "");
    });
  });

  if (lightbox) {
    if (lightboxClose) {
      lightboxClose.addEventListener("click", function () {
        lightbox.close();
      });
    }
    lightbox.addEventListener("click", function (event) {
      if (event.target === lightbox) lightbox.close();
    });
  }

  /* Métricas de cliques em links de conversão */
  document.addEventListener("click", function (event) {
    var target = event.target.closest ? event.target.closest("[data-track]") : null;
    if (!target) return;
    var name = target.getAttribute("data-track");
    var location = target.getAttribute("data-track-location") || "site";
    if (name === "whatsapp_click") track("whatsapp_click", { location: location }, "Contact");
    else if (name === "route_click") track("route_click", { location: location });
  });

  /* Mídias e conteúdo dinâmico vindos do painel */
  function applyMedia() {
    document.querySelectorAll("[data-slot]").forEach(function (img) {
      var slot = img.getAttribute("data-slot");
      var item = config.media && config.media[slot];
      if (!item || !item.url) return;
      img.removeAttribute("width");
      img.removeAttribute("height");
      img.src = item.url;
    });
  }

  fetch("/api/config", { headers: { Accept: "application/json" } })
    .then(function (response) {
      return response.ok ? response.json() : null;
    })
    .then(function (data) {
      if (!data) return;
      config = { media: data.media || {}, video: data.video || null };
      applyMedia();
    })
    .catch(function () {
      /* mantém as imagens padrão do HTML */
    });

  /* Formulário de contato (Netlify Forms) */
  var form = document.getElementById("contactForm");
  var note = document.getElementById("formNote");
  var submitBtn = document.getElementById("formSubmit");

  function showNote(message, isError) {
    if (!note) return;
    if (isError) {
      note.classList.add("is-error");
      note.innerHTML = "";
      note.appendChild(document.createTextNode(message + " "));
      var link = document.createElement("a");
      link.href = WA_BASE;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "Falar no WhatsApp";
      note.appendChild(link);
      note.appendChild(document.createTextNode("."));
      note.hidden = false;
      var anchor = note.querySelector("a");
      if (anchor) {
        anchor.addEventListener("click", function () {
          track("whatsapp_click", { location: "form_error" }, "Contact");
        });
      }
    } else {
      note.classList.remove("is-error");
      note.textContent = message;
      note.hidden = false;
    }
  }

  if (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var honey = form.querySelector('input[name="empresa"]');
      if (honey && honey.value) {
        showNote("Recebemos o seu contato. Retornaremos em breve.", false);
        return;
      }
      var originalLabel = submitBtn ? submitBtn.textContent : "";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Enviando...";
      }
      var body = new URLSearchParams(new FormData(form)).toString();

      fetch("/", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body,
      })
        .then(function (response) {
          if (!response.ok) throw new Error("http " + response.status);
          form.reset();
          showNote("Recebemos o seu contato. Retornaremos em breve.", false);
          track("generate_lead", { form: "contato" }, "Lead");
        })
        .catch(function () {
          showNote("Não foi possível enviar agora. Tente novamente em instantes ou", true);
        })
        .then(function () {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = originalLabel;
          }
        });
    });
  }
})();
