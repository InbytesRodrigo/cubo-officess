import { getStore } from "@netlify/blobs";

const stores = new Map();

function open(name) {
  if (!stores.has(name)) {
    stores.set(name, getStore({ name, consistency: "strong" }));
  }
  return stores.get(name);
}

export const configStore = () => open("cubo-config");
export const mediaStore = () => open("cubo-media");
export const uploadStore = () => open("cubo-uploads");

export const DEFAULT_CONFIG = {
  tracking: { ga4: "", gtm: "", pixel: "", gsc: "" },
  media: {},
  video: null,
};

export async function readConfig() {
  const entry = await configStore().getWithMetadata("config.json", { type: "json" });
  const raw = entry && entry.data ? entry.data : {};
  return {
    tracking: { ...DEFAULT_CONFIG.tracking, ...(raw.tracking || {}) },
    media: raw.media && typeof raw.media === "object" ? raw.media : {},
    video: raw.video || null,
  };
}

export async function writeConfig(config) {
  await configStore().setJSON("config.json", config);
}

export function publicConfig(config) {
  return {
    media: config.media,
    video: config.video,
    tracking: config.tracking,
  };
}

export async function readAdminRecord() {
  const entry = await configStore().getWithMetadata("admin.json", { type: "json" });
  return entry && entry.data ? entry.data : null;
}

export async function writeAdminRecord(record) {
  await configStore().setJSON("admin.json", record);
}
