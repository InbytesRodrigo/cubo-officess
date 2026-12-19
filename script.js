const nav = document.getElementById("nav");
const toggle = document.getElementById("navToggle");
const links = document.getElementById("navLinks");
const year = document.getElementById("year");
const form = document.getElementById("contactForm");
const note = document.getElementById("formNote");

if (year) year.textContent = new Date().getFullYear();

window.addEventListener("scroll", () => {
  nav.classList.toggle("is-scrolled", window.scrollY > 40);
}, { passive: true });

toggle.addEventListener("click", () => {
  links.classList.toggle("open");
});

links.querySelectorAll("a").forEach((a) => {
  a.addEventListener("click", () => links.classList.remove("open"));
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  note.hidden = false;
  form.reset();
});
