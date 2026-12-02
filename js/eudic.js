// Eudic OpenAPI (read only). Limits: 30 calls/min, 500 per 30 min, or a 1 h / 24 h lockout,
// so calls are spaced at least 2.5 s apart and a sync stops at the first refusal.

const BASE = "https://api.frdic.com/api/open/v1";
const GAP_MS = 2500;
const MAX_PAGE = 50;
const PAGE_SIZE = 100;

export class EudicError extends Error {
  constructor(kind, status) {
    super(kind);
    this.kind = kind; // "auth" | "limited" | "http" | "network"
    this.status = status;
  }
}

let last = 0;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(token, path, params) {
  const wait = last + GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  last = Date.now();
  const url = `${BASE}${path}?${new URLSearchParams({ language: "en", ...params })}`;
  let res;
  try {
    res = await fetch(url, { headers: { Authorization: token.trim() } });
  } catch {
    throw new EudicError("network");
  }
  if (res.status === 401) throw new EudicError("auth", 401);
  if (res.status === 403 || res.status === 429) throw new EudicError("limited", res.status);
  if (!res.ok) throw new EudicError("http", res.status);
  const body = await res.json();
  return Array.isArray(body?.data) ? body.data : [];
}

export function listBooks(token) {
  return get(token, "/studylist/category", {});
}

// All words of one book, page by page, until an empty or short page.
export async function listWords(token, bookId, onPage) {
  const all = [];
  for (let page = 0; page <= MAX_PAGE; page++) {
    const items = await get(token, "/studylist/words", { category_id: String(bookId), page: String(page), page_size: String(PAGE_SIZE) });
    all.push(...items);
    onPage?.(all.length);
    if (items.length < PAGE_SIZE) return { words: all, complete: true };
  }
  return { words: all, complete: false };
}
