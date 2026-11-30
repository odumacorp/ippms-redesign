// SHA-256 via the browser, with a weak fallback for insecure contexts. PROTOTYPE ONLY — real password storage
// must be server-side (argon2/bcrypt, per-user salt, rate limiting).
export async function hashPw(text: string): Promise<string> {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    let h = 5381; for (const c of text) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return String(h);
  }
}
