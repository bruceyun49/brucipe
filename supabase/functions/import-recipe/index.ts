// Two Bowls — import a recipe from a web page link.
// Most recipe sites embed the recipe as structured data (schema.org "Recipe" JSON-LD).
// This function fetches the page, reads that data, copies the main photo into the
// signed-in person's photo folder, and returns the recipe fields to the app.
// No AI service is used, so it costs nothing to run.

const TYPES = ["Main Dish", "Side Dish", "Appetizer", "Snacks/Desserts", "Drinks"];
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type Recipe = {
  title: string; type: string; category: string; level: number; time: number | null;
  servings: number | null; ingredients: string[]; steps: string[]; notes: string; image: string;
};

const decode = (s: string) =>
  s.replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&#039;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/<\/?[a-z][^>]*>/gi, " ")
    .replace(/\s+/g, " ").replace(/\s+([.,;:!?])/g, "$1").trim();

const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);
const str = (v: unknown): string => (typeof v === "string" ? decode(v) : typeof v === "number" ? String(v) : "");

function isRecipe(o: any): boolean {
  return o && typeof o === "object" && asArray(o["@type"]).some((t) => String(t).toLowerCase() === "recipe");
}
function findRecipe(node: any, depth = 0): any {
  if (!node || typeof node !== "object" || depth > 6) return null;
  if (Array.isArray(node)) {
    for (const n of node) { const r = findRecipe(n, depth + 1); if (r) return r; }
    return null;
  }
  if (isRecipe(node)) return node;
  for (const k of ["@graph", "mainEntity", "mainEntityOfPage", "itemListElement", "item"]) {
    const r = findRecipe(node[k], depth + 1); if (r) return r;
  }
  return null;
}

// ISO 8601 duration like PT1H30M -> 90
function minutes(v: unknown): number | null {
  const m = String(v || "").match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!m || !(m[1] || m[2] || m[3])) return null;
  return (+(m[1] || 0)) * 1440 + (+(m[2] || 0)) * 60 + (+(m[3] || 0));
}

function steps(v: unknown, out: string[] = []): string[] {
  for (const s of asArray(v)) {
    if (typeof s === "string") {
      decode(s).split(/\n+|(?<=\.)\s+(?=\d+\.\s)/).map((x) => x.trim()).filter(Boolean).forEach((x) => out.push(x));
    } else if (s && typeof s === "object") {
      const o = s as any;
      if (o.itemListElement) steps(o.itemListElement, out);
      else { const t = str(o.text) || str(o.name); if (t) out.push(t); }
    }
  }
  return out.map((x) => x.replace(/^\s*(step\s*)?\d+[.):]\s*/i, "")).filter(Boolean);
}

function guessType(r: any): string {
  const c = asArray(r.recipeCategory).map((x) => String(x).toLowerCase()).join(" ");
  if (/drink|beverage|cocktail|smoothie|tea|coffee|juice/.test(c)) return "Drinks";
  if (/dessert|snack|sweet|cookie|cake|bake|treat/.test(c)) return "Snacks/Desserts";
  if (/appetizer|starter|hors|finger food|small plate/.test(c)) return "Appetizer";
  if (/side|salad|banchan|condiment|sauce/.test(c)) return "Side Dish";
  if (/main|dinner|lunch|entree|entrée|soup|stew|noodle|pasta|rice|breakfast|brunch/.test(c)) return "Main Dish";
  return "Main Dish";
}

function guessLevel(nSteps: number, nIng: number, mins: number | null): number {
  const score = nSteps + nIng / 2 + (mins ? mins / 30 : 0);
  return score < 10 ? 1 : score < 20 ? 2 : 3;
}

function imageUrl(v: unknown, base: string): string {
  let u = "";
  for (const x of asArray(v)) {
    if (typeof x === "string") { u = x; break; }
    if (x && typeof x === "object" && (x as any).url) { u = String((x as any).url); break; }
  }
  try { return u ? new URL(u, base).href : ""; } catch { return ""; }
}

export function parseRecipe(html: string, pageUrl: string): Recipe | null {
  let r: any = null;
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while (!r && (m = re.exec(html))) {
    try { r = findRecipe(JSON.parse(m[1].trim())); } catch { /* skip broken blocks */ }
  }
  if (!r) return null;
  const ingredients = asArray(r.recipeIngredient || r.ingredients).map(str).filter(Boolean);
  const st = steps(r.recipeInstructions);
  const time = minutes(r.totalTime) ?? ((minutes(r.prepTime) || 0) + (minutes(r.cookTime) || 0) || null);
  const yieldTxt = asArray(r.recipeYield).map(String).join(" ");
  const ym = yieldTxt.match(/\d+(\.\d+)?/);
  const cuisine = asArray(r.recipeCuisine).map(str).find(Boolean) || "";
  return {
    title: str(r.name) || "Untitled recipe",
    type: guessType(r),
    category: cuisine.slice(0, 40),
    level: guessLevel(st.length, ingredients.length, time),
    time,
    servings: ym ? +ym[0] : null,
    ingredients,
    steps: st,
    notes: str(r.description).slice(0, 500),
    image: imageUrl(r.image, pageUrl),
  };
}

// Refuse links that point at private or local network addresses
function safeUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol)) return null;
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || !h.includes(".")) return null;
    if (/^(\d+\.){3}\d+$/.test(h) || h.startsWith("[")) return null; // bare IP addresses
    return u;
  } catch { return null; }
}

async function fetchLimited(url: URL, maxBytes: number, accept: string): Promise<Response & { bytes?: Uint8Array }> {
  const res = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(12000),
    headers: {
      "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 TwoBowlsImporter",
      "Accept": accept,
      "Accept-Language": "en-US,en;q=0.9,ko;q=0.8",
    },
  });
  const reader = res.body?.getReader();
  const chunks: Uint8Array[] = []; let n = 0;
  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.length; if (n > maxBytes) { await reader.cancel(); break; }
      chunks.push(value);
    }
  }
  const bytes = new Uint8Array(Math.min(n, maxBytes)); let o = 0;
  for (const c of chunks) { bytes.set(c.subarray(0, bytes.length - o), o); o += c.length; if (o >= bytes.length) break; }
  return Object.assign(res, { bytes });
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

declare const Deno: any;
if (typeof Deno !== "undefined") {
  Deno.serve(async (req: Request) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    if (req.method !== "POST") return json({ error: "method" }, 405);
    const { createClient } = await import("npm:@supabase/supabase-js@2");
    const supabase = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return json({ error: "login" }, 401);

    let body: any = {};
    try { body = await req.json(); } catch { /* empty */ }
    const url = safeUrl(String(body.url || ""));
    if (!url) return json({ error: "bad_url" }, 400);

    let page;
    try { page = await fetchLimited(url, 4_000_000, "text/html,application/xhtml+xml"); }
    catch { return json({ error: "fetch_failed" }, 502); }
    if (!page.ok) return json({ error: "fetch_failed", status: page.status }, 502);
    const html = new TextDecoder().decode(page.bytes);
    const recipe = parseRecipe(html, url.href);
    if (!recipe) return json({ error: "no_recipe" }, 404);

    // Copy the main photo into the person's own folder
    let photo = "";
    const img = recipe.image ? safeUrl(recipe.image) : null;
    if (img) {
      try {
        const r = await fetchLimited(img, 8_000_000, "image/*");
        const type = (r.headers.get("content-type") || "").split(";")[0].trim();
        const ext = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" } as Record<string, string>)[type];
        if (r.ok && ext && r.bytes && r.bytes.length < 8_000_000) {
          const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
          const up = await supabase.storage.from("photos").upload(path, r.bytes, { contentType: type });
          if (!up.error) photo = path;
        }
      } catch { /* photo is optional */ }
    }
    const { image: _drop, ...rest } = recipe;
    return json({ ...rest, photo, source: url.protocol === "https:" ? url.href : "" });
  });
}
