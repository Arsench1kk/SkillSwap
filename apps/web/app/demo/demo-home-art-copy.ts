import type { Locale } from "@/src/i18n/config";

const homeCopy = {
  en: {
    greeting: "Hello, {name}",
    heading: "Your learning space",
    progress: "Circle of Trust",
    supportedNext: "Next up",
    improveMatch: "What would you like to learn?",
  },
  ru: {
    greeting: "Здравствуйте, {name}",
    heading: "Ваше пространство для учёбы",
    progress: "Круг доверия",
    supportedNext: "Далее",
    improveMatch: "Чему вы хотите научиться?",
  },
  kk: {
    greeting: "Сәлеметсіз бе, {name}",
    heading: "Оқу кеңістігіңіз",
    progress: "Сенім шеңбері",
    supportedNext: "Келесі",
    improveMatch: "Не үйренгіңіз келеді?",
  },
} satisfies Record<Locale, Record<string, string>>;

export function demoHomeCopy(language: Locale) {
  return homeCopy[language];
}
