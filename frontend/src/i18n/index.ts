import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import vi from "./locales/vi.json";
import en from "./locales/en.json";
import { shellVi, shellEn } from "./modules/shell";
import { dashboardVi, dashboardEn } from "./modules/dashboard";
import { organizationVi, organizationEn } from "./modules/organization";
import { documentsVi, documentsEn } from "./modules/documents";
import { prpVi, prpEn } from "./modules/prp";
import { haccpVi, haccpEn } from "./modules/haccp";
import { capaVi, capaEn } from "./modules/capa";
import { auditsVi, auditsEn } from "./modules/audits";

export const LANGUAGE_STORAGE_KEY = "wcert_lang";

const viTranslation = {
  ...vi,
  ...shellVi,
  ...dashboardVi,
  ...organizationVi,
  ...documentsVi,
  ...prpVi,
  haccp_ext: haccpVi,
  capa_ext: capaVi,
  audits_ext: auditsVi,
};

const enTranslation = {
  ...en,
  ...shellEn,
  ...dashboardEn,
  ...organizationEn,
  ...documentsEn,
  ...prpEn,
  haccp_ext: haccpEn,
  capa_ext: capaEn,
  audits_ext: auditsEn,
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      vi: { translation: viTranslation },
      en: { translation: enTranslation },
    },
    fallbackLng: "vi",
    supportedLngs: ["vi", "en"],
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      caches: ["localStorage"],
    },
  });

if (typeof document !== "undefined") {
  i18n.on("languageChanged", (lng) => {
    document.documentElement.lang = lng.startsWith("en") ? "en" : "vi";
  });
}

export default i18n;
