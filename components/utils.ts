import { API_URL } from "./config";

export function money(value: number, currency = "NGN") {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 2
    }).format(value);
  } catch {
    return `${currency} ${Number(value || 0).toFixed(2).replace(/\.?0+$/, "")}`;
  }
}

// Concise display for narrow product cards; no K/M rounding of actual prices.
export function priceMoney(value: number, currency = "NGN") {
  try {return new Intl.NumberFormat("en-NG", {style: "currency", currency, currencyDisplay: "narrowSymbol", minimumFractionDigits: 0, maximumFractionDigits: 2}).format(value);}
  catch {return money(value, currency);}
}

export function normalizeMediaUrl(rawUrl: string): string {
  const raw = String(rawUrl || "").trim();
  if (!raw) return "";
  // Never turn a private signed URL into a public URL/cache identity.
  try {
    const path = decodeURIComponent(new URL(raw, API_URL).pathname).toLowerCase();
    if (path.split('/').some(part => ['private', 'verification', 'private-chat'].includes(part))) return raw;
  } catch { return raw; }
  if (raw.startsWith("user-uploads/")) {
    return withPortableImageFormat(`${API_URL}/api/v1/public/images/view/${encodeS3Key(raw)}`);
  }
  const m = "/api/v1/public/images/view/";
  const i = raw.indexOf(m);
  if (i >= 0) return withPortableImageFormat(`${API_URL}${raw.slice(i)}`);
  if (/^https:\/\/[^/]+\.s3[.-][^/]*amazonaws\.com\//i.test(raw)) {
    try {
      return withPortableImageFormat(`${API_URL}/api/v1/public/images/view/${encodeS3Key(decodeURIComponent(new URL(raw).pathname.replace(/^\/+/, "")))}`);
    } catch { return raw; }
  }
  return raw;
}

function withPortableImageFormat(url: string) {
  // Older catalogue objects may be AVIF. The public media endpoint converts
  // them to Android/iOS-safe JPEG; this versioned query also avoids a stale
  // Cloudflare entry that may still contain the original AVIF bytes.
  if (!/\.avif(?:$|\?)/i.test(url)) return url;
  if (/[?&]format=portable-v1(?:&|$)/.test(url)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}format=portable-v1`;
}

export function normalizeMediaUrls(urls: string[]) {
  return urls.map(normalizeMediaUrl).filter(Boolean);
}

export function encodeS3Key(key: string) {
  return String(key || "").replace(/^\/+/, "").split("/").map(p => encodeURIComponent(p)).join("/");
}

export function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }

export async function fetchWithTimeout(url: string, init?: RequestInit) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), Number.parseInt(process.env.EXPO_PUBLIC_AUTH_TIMEOUT_MS || "12000", 10));
  try { return await fetch(url, { ...init, signal: ctrl.signal }); }
  finally { clearTimeout(t); }
}

// Keep the deadline active until the response body is read, not just headers.
export async function fetchJSONWithTimeout(url: string, init?: RequestInit, timeoutMs = 12000): Promise<{ response: Response; body: any }> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error("This is taking too long. Please try again")); }, timeoutMs);
  });
  try {
    return await Promise.race([deadline, (async () => {
      const response = await fetch(url, { ...init, signal: controller.signal });
      let body: any = {};
      if (![204, 205, 304].includes(response.status)) {
        try {
          if (!response.ok && typeof response.text === 'function') {
            const raw = await response.text();
            try {body = JSON.parse(raw);}
            catch {
              // Fiber returns plain-text permission/validation errors. Retain
              // short client-facing reasons, but never render proxy HTML or
              // internal server-error details as application messages.
              const message = raw.trim();
              if (response.status >= 400 && response.status < 500 && message.length <= 300 &&
                  message && !/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(message)) body = {message};
            }
          } else body = await response.json();
        }
        catch (error) {
          // Fiber/proxies can return plain text for HTTP errors. Preserve the
          // actual status so a missing provider is not reported as no network.
          if (response.ok) throw error;
        }
      }
      return { response, body };
    })()]);
  } finally { clearTimeout(timer!); }
}

// Store only transient error responses, never successful private history.
const historyReadCooldowns=new Map<string,{until:number;result:{response:Response;body:any}}>();
function historyReadKey(url:string,headers?:HeadersInit){
 let auth='';
 if(headers){
  if(typeof (headers as Headers).get==='function')auth=(headers as Headers).get('Authorization')||'';
  else if(Array.isArray(headers))auth=headers.find(([key])=>key.toLowerCase()==='authorization')?.[1]||'';
  else auth=Object.entries(headers).find(([key])=>key.toLowerCase()==='authorization')?.[1]||'';
 }
 return auth+'\n'+url.split('?')[0];
}
// Only history reads are retried. Never replay a message or booking mutation.
export async function fetchHistoryJSON(url: string, init?: RequestInit): Promise<{ response: Response; body: any }> {
  if (init?.method && init.method !== "GET") throw new Error("History requests must use GET");
  const cooldownKey=historyReadKey(url,init?.headers),now=Date.now();
  for(const [key,value] of historyReadCooldowns)if(value.until<=now)historyReadCooldowns.delete(key);
  const cooldown=historyReadCooldowns.get(cooldownKey);if(cooldown)return cooldown.result;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await fetchJSONWithTimeout(url, { ...init, cache: "no-store" }, 10000);
      const retry=Number(result.response.headers?.get?.('Retry-After'));
      if([429,503].includes(result.response.status)&&Number.isFinite(retry)&&retry>0){
        if(historyReadCooldowns.size>=64&&!historyReadCooldowns.has(cooldownKey))historyReadCooldowns.delete(historyReadCooldowns.keys().next().value!);
        historyReadCooldowns.set(cooldownKey,{until:Date.now()+Math.min(3600,Math.ceil(retry))*1000+Math.floor(Math.random()*501),result});
        return result;
      }
      if (attempt === 0 && [502, 503, 504].includes(result.response.status)) { await sleep(300); continue; }
      return result;
    } catch {
      if (attempt === 0) { await sleep(300); continue; }
      throw new Error("No connection. Your chats are safe. Pull down to try again.");
    }
  }
  throw new Error("Your chats did not load");
}

export async function uploadReviewImage(token: string, uri: string, mimeType: string, filename: string) {
  // Shrink phone photos (often 3-12 MB) to at most 2048 px before upload; if that fails, the original is sent.
  try {
    const {prepareListingPhoto} = await import("./prepareListingPhoto");
    const small = await prepareListingPhoto({uri, mimeType: mimeType === "image/png" ? "image/png" : "image/jpeg"});
    uri = small.uri; mimeType = small.mimeType; filename = filename.replace(/\.[a-z0-9]+$/i, "") + (small.mimeType === "image/png" ? ".png" : ".jpg");
  } catch {/* send the original photo */}
  const pr = await fetch(`${API_URL}/api/v1/uploads/presign`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ filename, mimeType, scope: "reviews" })
  });
  const pj = await pr.json().catch(() => ({}));
  if (!pr.ok) throw new Error(pj.message || pj.error || "The photo did not upload");
  const fr = await fetch(uri);
  const blob = await fr.blob();
  const ur = await fetch(pj.uploadUrl, { method: "PUT", headers: { "Content-Type": mimeType }, body: blob });
  if (!ur.ok) throw new Error("The photo did not upload");
  return pj.viewUrl || pj.publicUrl;
}

// Only well-formed, short text survives; anything else is dropped.
export function productDetailsOf(raw: any): import("./types").Product["details"] {
  if (!raw || typeof raw !== "object") return undefined;
  const list = (value: any) => Array.isArray(value) ? value.filter((item: any) => typeof item === "string" && item.trim()).map((item: string) => item.trim().slice(0, 40)).slice(0, 20) : [];
  const condition = ["new", "used", "refurbished"].includes(raw.condition) ? raw.condition : "";
  const brand = typeof raw.brand === "string" ? raw.brand.trim().slice(0, 80) : "";
  const details = {condition, brand, colors: list(raw.colors), sizes: list(raw.sizes)};
  return details.condition || details.brand || details.colors.length || details.sizes.length ? details : undefined;
}

export function mapProduct(raw: any): import("./types").Product {
  return {
    id: raw.id, sku: raw.sku, title: raw.title, description: raw.description ?? "",
    category_path: raw.category_path ?? [], image_urls: normalizeMediaUrls(raw.image_urls ?? []),
    currency: raw.currency ?? raw.currency_code ?? "NGN", price: Number(raw.price ?? raw.local_selling_price ?? 0),
    video_urls: raw.video_urls || raw.factory_details?.video_urls || [],
    updated_at: raw.updated_at ?? raw.factory_details?.catalog_updated_at,
    catalog_version: raw.catalog_version ?? raw.factory_details?.catalog_version,
    delivery_fee: Number(raw.delivery_fee || 0),
    compare_at_price: Number(raw.compare_at_price || 0), inventory_count: raw.inventory_count ?? 0,
    origin_hub: raw.origin_hub ?? { id: "", name: "", city: "" },
    is_flash_sale: raw.is_flash_sale, flash_sale_price: raw.flash_sale_price,
    review_count: Number(raw.review_count || 0), sold_count: Number(raw.sold_count || 0), average_rating: Number(raw.average_rating || 0),
    payment_mode: "contact",
    provider_identity: raw.provider_identity,
    provider_id: raw.provider_id || "", provider_name: raw.provider_name || raw.factory_details?.provider_name || "", fulfillment_mode: raw.fulfillment_mode,
    inventory_country_code: raw.inventory_country_code || raw.factory_details?.inventory_country_code || "",
    inventory_city: raw.inventory_city || raw.factory_details?.inventory_city || "",
    inventory_location: raw.inventory_location || raw.factory_details?.inventory_location || "",
    stock_state: raw.stock_state || raw.factory_details?.stock_state,
    handling_time_hours: Number(raw.handling_time_hours ?? raw.factory_details?.handling_time_hours ?? 0),
    delivery_min_days: Number(raw.delivery_min_days ?? raw.factory_details?.delivery_min_days ?? 0),
    delivery_max_days: Number(raw.delivery_max_days ?? raw.factory_details?.delivery_max_days ?? 0),
    delivery_methods: raw.delivery_methods ?? raw.factory_details?.delivery_methods ?? [],
    delivery_areas: raw.delivery_areas ?? raw.factory_details?.delivery_areas ?? [],
    distance_km: raw.distance_km == null ? undefined : Number(raw.distance_km),
    details: productDetailsOf(raw.details ?? raw.factory_details?.details)
  };
}

// Search words: lower case, letters/digits only, plural endings trimmed, at most 8.
export function searchWords(query: string): string[] {
  return query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(word => word.length >= 2).map(word =>
    word.length > 4 && word.endsWith("ies") ? word.slice(0, -3)
      : word.length > 3 && /(sh|ch|x)es$/.test(word) ? word.slice(0, -2)
      : word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word).slice(0, 8);
}

// Every word must appear somewhere about the product, in any order.
export function productMatchesSearch(product: import("./types").Product, query: string): boolean {
  const words = searchWords(query);
  if (!words.length) return true;
  const text = [product.title, product.description, ...(product.category_path || []), product.sku, product.provider_name, product.provider_identity?.name, product.inventory_city,
    product.details?.brand, ...(product.details?.colors || []), ...(product.details?.sizes || []), product.details?.condition].filter(Boolean).join(" ").toLowerCase();
  return words.every(word => text.includes(word));
}
