import crypto from "node:crypto";
import { fail, isSameOrigin, json, readJson } from "../lib/http.mjs";
import { isAuthenticated } from "../lib/session.mjs";
import { mediaStore, readConfig, uploadStore, writeConfig } from "../lib/store.mjs";
import {
  CHUNK_SIZE,
  MAX_CHUNK_SIZE,
  MAX_PARTS,
  MAX_UPLOAD_BYTES,
  VIDEO_SLOT,
  extensionFor,
  isKnownSlot,
  isSafeUploadId,
} from "../lib/slots.mjs";

export const config = { path: "/api/upload" };

const META_SUFFIX = "/meta.json";

function uploadMetaKey(id) {
  return `${id}${META_SUFFIX}`;
}

function uploadPartKey(id, index) {
  return `${id}/p${String(index).padStart(5, "0")}`;
}

async function readUploadMeta(id) {
  const entry = await uploadStore().getWithMetadata(uploadMetaKey(id), { type: "json" });
  return entry && entry.data ? entry.data : null;
}

async function listKeys(store, prefix) {
  const keys = [];
  for await (const page of store.list({ prefix, paginate: true })) {
    for (const blob of page.blobs) keys.push(blob.key);
  }
  return keys.sort();
}

async function removeUpload(id) {
  const store = uploadStore();
  const keys = await listKeys(store, `${id}/`);
  for (const key of keys) {
    await store.delete(key).catch(() => {});
  }
  await store.delete(uploadMetaKey(id)).catch(() => {});
}

async function handleInit(body) {
  const { slot, filename, contentType, size } = body;
  if (!isKnownSlot(slot)) return fail(400, "Destino de mídia inválido.");
  const ext = extensionFor(slot, contentType);
  if (!ext) {
    return fail(400, slot === VIDEO_SLOT ? "Formato de vídeo inválido. Use MP4 ou WebM." : "Formato de imagem inválido. Use PNG, JPG, WebP, AVIF ou GIF.");
  }
  if (!Number.isInteger(size) || size <= 0) return fail(400, "Arquivo vazio ou inválido.");
  if (size > MAX_UPLOAD_BYTES) {
    return fail(413, `O arquivo passa do limite de ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB do servidor.`);
  }

  const parts = Math.ceil(size / CHUNK_SIZE);
  if (parts > MAX_PARTS) return fail(413, "Arquivo grande demais para envio em partes.");

  const id = crypto.randomUUID();
  const cleanName = String(filename || "arquivo").replace(/[\\/\u0000-\u001f]/g, "").slice(0, 140) || "arquivo";
  const meta = {
    id,
    slot,
    filename: cleanName,
    contentType,
    ext,
    size,
    parts,
    createdAt: new Date().toISOString(),
  };
  await uploadStore().setJSON(uploadMetaKey(id), meta);
  return json({ ok: true, id, chunkSize: CHUNK_SIZE, parts });
}

async function handlePart(req, url) {
  const id = url.searchParams.get("id");
  const index = Number(url.searchParams.get("index"));
  if (!isSafeUploadId(id)) return fail(400, "Envio inválido.");
  if (!Number.isInteger(index) || index < 0 || index >= MAX_PARTS) return fail(400, "Parte inválida.");

  const meta = await readUploadMeta(id);
  if (!meta) return fail(404, "Envio expirado ou inexistente.");
  if (index >= meta.parts) return fail(400, "Índice de parte fora do intervalo.");

  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > MAX_CHUNK_SIZE) return fail(413, "Parte grande demais.");

  let chunk;
  try {
    chunk = await req.arrayBuffer();
  } catch {
    return fail(400, "Parte corrompida.");
  }
  if (!chunk || chunk.byteLength === 0 || chunk.byteLength > MAX_CHUNK_SIZE) {
    return fail(413, "Parte vazia ou grande demais.");
  }

  await uploadStore().set(uploadPartKey(id, index), chunk, {
    metadata: { contentType: "application/octet-stream", size: chunk.byteLength },
  });
  return json({ ok: true, index, bytes: chunk.byteLength });
}

async function handleComplete(body) {
  const id = body.id;
  if (!isSafeUploadId(id)) return fail(400, "Envio inválido.");
  const meta = await readUploadMeta(id);
  if (!meta) return fail(404, "Envio expirado ou inexistente.");

  const partKeys = await listKeys(uploadStore(), `${id}/p`);
  if (partKeys.length !== meta.parts) {
    return fail(400, "Envio incompleto. Refaça o upload do arquivo.", { received: partKeys.length, expected: meta.parts });
  }

  const buffers = [];
  let total = 0;
  for (const key of partKeys) {
    const part = await uploadStore().get(key, { type: "arrayBuffer" });
    if (!part) return fail(400, "Uma parte do arquivo não foi encontrada. Refaça o envio.");
    total += part.byteLength;
    buffers.push(part);
  }
  if (total !== meta.size) {
    return fail(400, "O arquivo chegou incompleto. Refaça o envio.");
  }

  const blob = new Blob(buffers, { type: meta.contentType });
  const slug = meta.slot.toLowerCase();
  const key = `${slug}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}.${meta.ext}`;
  const uploadedAt = new Date().toISOString();

  await mediaStore().set(key, blob, {
    metadata: {
      contentType: meta.contentType,
      name: meta.filename,
      size: total,
      slot: meta.slot,
    },
  });

  const current = await readConfig();
  const item = {
    url: `/media/${key}`,
    key,
    name: meta.filename,
    size: total,
    contentType: meta.contentType,
    updatedAt: uploadedAt,
  };
  let previousKey = null;
  if (meta.slot === VIDEO_SLOT) {
    previousKey = current.video && current.video.key ? current.video.key : null;
    current.video = item;
  } else {
    const previous = current.media[meta.slot];
    previousKey = previous && previous.key ? previous.key : null;
    current.media[meta.slot] = item;
  }
  await writeConfig(current);

  if (previousKey && previousKey !== key) {
    await mediaStore().delete(previousKey).catch(() => {});
  }
  await removeUpload(id);

  return json({ ok: true, slot: meta.slot, item });
}

async function handleRemove(body) {
  const slot = body.slot;
  if (!isKnownSlot(slot)) return fail(400, "Destino de mídia inválido.");
  const current = await readConfig();
  let oldKey = null;
  if (slot === VIDEO_SLOT) {
    oldKey = current.video && current.video.key ? current.video.key : null;
    current.video = null;
  } else {
    const previous = current.media[slot];
    oldKey = previous && previous.key ? previous.key : null;
    delete current.media[slot];
  }
  await writeConfig(current);
  if (oldKey) await mediaStore().delete(oldKey).catch(() => {});
  return json({ ok: true, slot });
}

export default async function handler(req) {
  if (!isSameOrigin(req)) return fail(403, "Origem não permitida.");
  if (!isAuthenticated(req)) return fail(401, "Sessão expirada. Entre novamente.");

  const url = new URL(req.url);

  try {
    if (req.method === "PUT") {
      return await handlePart(req, url);
    }
    if (req.method === "POST" || req.method === "DELETE") {
      const body = await readJson(req);
      if (!body || typeof body.op !== "string") return fail(400, "Requisição inválida.");
      if (req.method === "DELETE") {
        return body.op === "remove" ? handleRemove(body) : fail(400, "Operação inválida.");
      }
      switch (body.op) {
        case "init":
          return await handleInit(body);
        case "complete":
          return await handleComplete(body);
        case "cancel": {
          if (!isSafeUploadId(body.id)) return fail(400, "Envio inválido.");
          await removeUpload(body.id);
          return json({ ok: true });
        }
        case "remove":
          return await handleRemove(body);
        default:
          return fail(400, "Operação inválida.");
      }
    }
    return fail(405, "Método não permitido.");
  } catch (err) {
    console.error("upload error", err);
    return fail(500, "Falha no servidor ao processar o arquivo. Tente novamente.");
  }
}
