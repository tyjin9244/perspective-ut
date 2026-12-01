// Thin client for the /api/p endpoints. Throws Error with .code on failure.
export async function post(path, body) {
  // No automatic retries: every retry would be another paid Gemini call. The server retries
  // a transient overload once; any other failure is shown to the person with its cause.
  let res;
  try {
    res = await fetch('/api/p/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch (e) {
    const err = new Error('Can’t reach the server. Check your connection and try again.'); err.code = 'network'; throw err;
  }
  let data = null;
  try { data = await res.json(); } catch (e) { /* non-JSON */ }
  if (!res.ok) {
    const err = new Error((data && data.error) || (res.status === 413 ? 'That image is too large. Try a smaller screenshot.' : `Request failed (${res.status}).`));
    err.code = (data && data.code) || 'server'; throw err;
  }
  return data;
}
export async function get(path) { let r; try { r = await fetch('/api/p/' + path); } catch (e) { throw new Error('Can’t reach the server. Is it running?'); } if (!r.ok) throw new Error(`Request failed (${r.status}).`); return r.json(); }

// Downscale an image data URL for model calls (keeps the stored original untouched).
const prepCache = new Map();
export async function prep(id, dataUrl, maxSide = 1400) {
  const key = id + ':' + maxSide;
  if (prepCache.has(key)) return prepCache.get(key);
  const img = await loadImg(dataUrl);
  const s = Math.min(1, maxSide / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  const out = { image: c.toDataURL('image/jpeg', 0.86), w: img.width, h: img.height };
  prepCache.set(key, out); return out;
}
export function dropPrep(id) { for (const k of [...prepCache.keys()]) if (k.startsWith(id + ':')) prepCache.delete(k); }

const imgCache = new Map();
export function loadImg(src) {
  if (imgCache.has(src)) return imgCache.get(src);
  const p = new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  imgCache.set(src, p); return p;
}

export async function cropRegion(dataUrl, bbox /* 0-1000 */, pad = 20) {
  const img = await loadImg(dataUrl);
  const [x, y, w, h] = bbox.map(v => v / 1000);
  const X = Math.max(0, x * img.width - pad), Y = Math.max(0, y * img.height - pad);
  const W = Math.min(img.width - X, w * img.width + pad * 2), H = Math.min(img.height - Y, h * img.height + pad * 2);
  const s = Math.min(1, 900 / Math.max(W, H));
  const c = document.createElement('canvas'); c.width = Math.max(8, W * s); c.height = Math.max(8, H * s);
  c.getContext('2d').drawImage(img, X, Y, W, H, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.9);
}

export async function thumb(dataUrl, max = 240) {
  const img = await loadImg(dataUrl); const s = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
