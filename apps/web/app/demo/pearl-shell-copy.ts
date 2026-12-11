import type { Locale } from "@/src/i18n/config";

// Shell-only strings pending D6 adoption in the shared catalog.
const labels = {
  en: {
    sidebar: "Sidebar layout",
    expanded: "Expanded",
    compact: "Compact",
    hidden: "Hidden",
    reviewer: "Reviewer workspace",
    student: "Student workspace",
    explore: "Explore",
    library: "Personal Library",
    close: "Close",
  },
  ru: {
    sidebar: "Вид боковой панели",
    expanded: "Раскрытая",
    compact: "Компактная",
    hidden: "Скрытая",
    reviewer: "Кабинет модератора",
    student: "Кабинет студента",
    explore: "Поиск",
    library: "Личная библиотека",
    close: "Закрыть",
  },
  kk: {
    sidebar: "Бүйірлік панель көрінісі",
    expanded: "Кеңейтілген",
    compact: "Шағын",
    hidden: "Жасырын",
    reviewer: "Модератор кеңістігі",
    student: "Студент кеңістігі",
    explore: "Іздеу",
    library: "Жеке кітапхана",
    close: "Жабу",
  },
} satisfies Record<Locale, Record<string, string>>;

export function shellLabels(locale: Locale) {
  return labels[locale];
}
