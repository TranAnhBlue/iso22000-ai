import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

const CACHE_STORAGE_KEY = "wcert.tx.vi_en.v1";

const VI_DIACRITIC_RE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/;

const GLOSSARY_MAP: Array<[RegExp, string]> = [
  [/^Ban Giám [Đđ]ốc$/i, "Executive Management"],
  [/^Ban QLCL & ATTP$/i, "QA & Food Safety Dept"],
  [/^Phòng Sản xuất$/i, "Production Dept"],
  [/^Phòng Kinh doanh & Kho$/i, "Sales & Warehouse Dept"],
  [/^Phòng Thiết bị$/i, "Equipment & Maintenance Dept"],
  [/^Phòng Hành chính - Kế toán$/i, "Admin & Accounting Dept"],
  [/^Quản trị hệ thống$/i, "System Administration"],
  [/^Quản trị DN$/i, "Enterprise Admin"],
  [/^Chưa phân bổ$/i, "Unassigned"],
  [/^Hoạt động$/i, "Active"],
  [/^Chờ duyệt$/i, "Pending"],
  [/^Khoá$|^Khóa$/i, "Locked"],
];

let memoryCache: Record<string, string> | null = null;
const inflightRequests = new Map<string, Promise<string>>();

function loadCache(): Record<string, string> {
  if (memoryCache) return memoryCache;
  if (typeof window === "undefined") {
    memoryCache = {};
    return memoryCache;
  }
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    memoryCache = raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    memoryCache = {};
  }
  return memoryCache;
}

function saveCacheEntry(src: string, translated: string) {
  const cache = loadCache();
  cache[src] = translated;
  if (typeof window !== "undefined") {
    try {
      const keys = Object.keys(cache);
      if (keys.length > 500) {
        delete cache[keys[0]];
      }
      localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(cache));
    } catch {
      // Ignore quota errors
    }
  }
}

function quickGlossaryTranslate(text: string): string | null {
  const trimmed = text.trim();
  for (const [pattern, replacement] of GLOSSARY_MAP) {
    if (pattern.test(trimmed)) {
      return replacement;
    }
  }
  return null;
}

async function fetchRemoteTranslation(text: string): Promise<string> {
  const existing = inflightRequests.get(text);
  if (existing) return existing;

  const task = (async () => {
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=vi&tl=en&dt=t&q=${encodeURIComponent(text)}`;
      const res = await fetch(url);
      if (!res.ok) return text;
      const data = await res.json();
      if (Array.isArray(data) && Array.isArray(data[0])) {
        const joined = data[0]
          .map((seg: any) => (Array.isArray(seg) ? String(seg[0] || "") : ""))
          .join("")
          .trim();
        if (joined) {
          saveCacheEntry(text, joined);
          return joined;
        }
      }
      return text;
    } catch {
      return text;
    } finally {
      inflightRequests.delete(text);
    }
  })();

  inflightRequests.set(text, task);
  return task;
}

/**
 * Translates dynamic Vietnamese user-inputted content to English when EN is active.
 * Uses instant ISO glossary + persistent localStorage cache + background Google Translate fetch.
 */
export function useAutoText(text?: string | null): string {
  const { i18n } = useTranslation();
  const isEn = i18n.language?.toLowerCase().startsWith("en");
  const raw = text ?? "";

  const [translated, setTranslated] = useState<string>(() => {
    if (!isEn || !raw || !VI_DIACRITIC_RE.test(raw)) return raw;
    const g = quickGlossaryTranslate(raw);
    if (g) return g;
    return loadCache()[raw] || raw;
  });

  useEffect(() => {
    if (!isEn || !raw || !VI_DIACRITIC_RE.test(raw)) {
      setTranslated(raw);
      return;
    }
    const g = quickGlossaryTranslate(raw);
    if (g) {
      setTranslated(g);
      return;
    }
    const cached = loadCache()[raw];
    if (cached) {
      setTranslated(cached);
      return;
    }
    setTranslated(raw);
    let cancelled = false;
    void fetchRemoteTranslation(raw).then((res) => {
      if (!cancelled && res && res !== raw) {
        setTranslated(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [raw, isEn]);

  return isEn ? translated : raw;
}

export function AutoText({ text }: { text?: string | null }) {
  const out = useAutoText(text);
  return <>{out}</>;
}
