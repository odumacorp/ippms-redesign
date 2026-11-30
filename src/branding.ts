import { useMemo, useSyncExternalStore } from "react";

// App branding editable by admins. PROTOTYPE: stored in this browser (localStorage) only.
// In production this must live server-side (served publicly so the sign-in page can show it,
// writable only by admins, with every change written to the audit log).
export interface Branding {
  appName: string;   // sidebar, browser tab, footer
  orgName: string;   // top bar
  tagline: string;   // small line under the org name
  logo: string | null; // data URL (png/jpeg/webp/svg) or null for the initials badge
}

export const DEFAULT_BRANDING: Branding = {
  appName: "IPPMS",
  orgName: "Office of the Registrar",
  tagline: "ORG · placeholder branding",
  logo: null,
};

export const LIMITS = { appName: 24, orgName: 60, tagline: 60 };

const KEY = "ippms_branding";
const listeners = new Set<() => void>();
let cache: string | null = localStorage.getItem(KEY);

function emit() { cache = localStorage.getItem(KEY); listeners.forEach((l) => l()); }
if (typeof window !== "undefined") window.addEventListener("storage", (e) => { if (e.key === KEY) emit(); });

/** Throws if the browser's storage is full. */
export function saveBranding(b: Branding) { localStorage.setItem(KEY, JSON.stringify(b)); emit(); }
export function resetBranding() { localStorage.removeItem(KEY); emit(); }

function parse(raw: string | null): Branding {
  if (!raw) return DEFAULT_BRANDING;
  try {
    const o = JSON.parse(raw);
    return {
      appName: typeof o.appName === "string" && o.appName.trim() ? o.appName : DEFAULT_BRANDING.appName,
      orgName: typeof o.orgName === "string" && o.orgName.trim() ? o.orgName : DEFAULT_BRANDING.orgName,
      tagline: typeof o.tagline === "string" ? o.tagline : DEFAULT_BRANDING.tagline,
      logo: typeof o.logo === "string" && o.logo.startsWith("data:image/") ? o.logo : null,
    };
  } catch { return DEFAULT_BRANDING; }
}

export function useBranding(): Branding {
  const raw = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => cache);
  return useMemo(() => parse(raw), [raw]);
}

/** "IPPMS" -> "IP", "Office of the Registrar" -> "OR". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter((w) => w && !/^(of|the|and|for|a|an|&)$/i.test(w));
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return (words[0] ?? "?").slice(0, 2).toUpperCase();
}

const OK_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

/** Validates an uploaded logo and returns a data URL. Raster images are shrunk to max 256px to keep storage small. */
export async function processLogo(file: File): Promise<string> {
  if (!OK_TYPES.includes(file.type)) throw new Error("Use a PNG, JPG, WebP or SVG image.");
  if (file.size > 1024 * 1024) throw new Error("That image is larger than 1 MB.");
  if (file.type === "image/svg+xml" && file.size > 200 * 1024) throw new Error("SVG logos must be under 200 KB.");

  const dataUrl = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(new Error("Could not read that file."));
    r.readAsDataURL(file);
  });
  // An <img> never runs scripts, so an SVG shown this way cannot execute code.
  if (file.type === "image/svg+xml") return dataUrl;

  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error("That file isn't a valid image."));
    i.src = dataUrl;
  });
  const scale = Math.min(1, 256 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * scale));
  c.height = Math.max(1, Math.round(img.height * scale));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL(file.type === "image/jpeg" ? "image/jpeg" : "image/png", 0.9);
}

/** Same validation + shrinking as the logo upload, for any small picture (e.g. a candidate symbol). */
export const processImage = processLogo;
