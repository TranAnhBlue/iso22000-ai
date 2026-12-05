import { Globe } from "lucide-react";
import { useTranslation } from "react-i18next";

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { i18n, t } = useTranslation();
  const current = i18n.language?.startsWith("en") ? "en" : "vi";

  const setLanguage = (lng: "vi" | "en") => {
    i18n.changeLanguage(lng);
  };

  return (
    <div
      role="group"
      aria-label={t("lang.switch_label")}
      className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white/90 p-0.5 shadow-2xs"
    >
      <Globe className="ml-1.5 mr-1 h-3.5 w-3.5 text-slate-500 shrink-0" />
      <button
        type="button"
        onClick={() => setLanguage("vi")}
        className={`rounded-md px-2 py-1 text-[11px] font-bold transition-all ${
          current === "vi"
            ? "bg-emerald-600 text-white shadow-2xs"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        }`}
        title={t("lang.vi")}
      >
        {compact ? "VI" : "VI"}
      </button>
      <button
        type="button"
        onClick={() => setLanguage("en")}
        className={`rounded-md px-2 py-1 text-[11px] font-bold transition-all ${
          current === "en"
            ? "bg-emerald-600 text-white shadow-2xs"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        }`}
        title={t("lang.en")}
      >
        {compact ? "EN" : "EN"}
      </button>
    </div>
  );
}
