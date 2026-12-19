export const IMAGE_SLOTS = {
  hero: "Foto principal do topo",
  espaco: "O Espaço",
  statement: "Faixa de destaque",
  sala1: "Sala 1",
  sala2: "Sala 2",
  sala3: "Sala 3",
  sala4: "Sala 4",
  sala5: "Sala 5",
  sala6: "Sala 6",
  ecommerce: "Ecommerce",
  local: "Localização",
  videoPoster: "Capa do vídeo Conheça-nos",
};

export const VIDEO_SLOT = "video";

export const IMAGE_TYPES = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};

export const VIDEO_TYPES = {
  "video/mp4": "mp4",
  "video/webm": "webm",
};

export const CHUNK_SIZE = 4 * 1024 * 1024;
export const MAX_CHUNK_SIZE = 6 * 1024 * 1024 - 64 * 1024;
export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
export const MAX_PARTS = 400;

export function isKnownSlot(slot) {
  return Object.prototype.hasOwnProperty.call(IMAGE_SLOTS, slot) || slot === VIDEO_SLOT;
}

export function extensionFor(slot, contentType) {
  const table = slot === VIDEO_SLOT ? VIDEO_TYPES : IMAGE_TYPES;
  return table[contentType] || null;
}

export function isSafeMediaKey(key) {
  return typeof key === "string" && /^[a-z0-9][a-zA-Z0-9._-]{0,120}$/.test(key) && !key.includes("..");
}

export function isSafeUploadId(id) {
  return typeof id === "string" && /^[0-9a-f-]{36}$/.test(id);
}
