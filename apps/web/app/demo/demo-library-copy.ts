import type { Locale } from "@/src/i18n/config";
import type { LibraryItem } from "@/src/contracts/learning-workspace";

type LibraryLabels = {
  title: string;
  description: string;
  continue: string;
  resume: string;
  recent: string;
  collections: string;
  saved: string;
  more: string;
  results: string;
  progress: string;
  search: string;
  placeholder: string;
  skill: string;
  type: string;
  allSkills: string;
  allTypes: string;
  loading: string;
  unavailable: string;
  emptyTitle: string;
  empty: string;
  noMatch: string;
  reset: string;
  sessions: string;
  close: string;
  read: string;
  preview: string;
  open: string;
  external: string;
  untitled: string;
  remove: string;
  confirm: string;
  cancel: string;
  removed: string;
  failed: string;
  formats: Record<LibraryItem["type"], string>;
  sources: Record<NonNullable<LibraryItem["source"]>, string>;
};

export const libraryCopy = {
  en: {
    title: "Personal Library",
    description: "Return to your plans, notes, and the work you did together.",
    continue: "Continue learning",
    resume: "Continue plan",
    recent: "Recent materials",
    collections: "Collections by skill",
    saved: "Saved materials",
    more: "Earlier materials",
    results: "Search results",
    progress: "{done} of {total} stages complete",
    search: "Search library",
    placeholder: "Search by title, skill, or notes",
    skill: "Skill",
    type: "Material",
    allSkills: "All skills",
    allTypes: "All materials",
    loading: "Opening your library…",
    unavailable: "Could not load your library.",
    emptyTitle: "Your learning will have a home here",
    empty: "Plans, notes and shared boards appear as you work through lessons.",
    noMatch: "No materials match these filters.",
    reset: "Clear filters",
    sessions: "Go to Sessions",
    close: "Close preview",
    read: "Read explanation",
    preview: "Preview notes",
    open: "Open",
    external: "Open material in a new tab",
    untitled: "Untitled material",
    remove: "Remove from my library",
    confirm: "Remove this saved explanation from your library?",
    cancel: "Keep explanation",
    removed: "Explanation removed from your library.",
    failed: "Could not remove the explanation. Try again.",
    formats: {
      board: "Shared board",
      lesson: "Lesson recap",
      plan: "Learning plan",
      notes: "Personal notes",
      resource: "Learning material",
      explanation: "Companion explanation",
    },
    sources: {
      live: "Live AI · DeepSeek",
      local: "Local material",
      fallback: "Local fallback",
    },
  },
  ru: {
    title: "Личная библиотека",
    description: "Возвращайтесь к планам, заметкам и совместной работе.",
    continue: "Продолжить обучение",
    resume: "Открыть план",
    recent: "Недавние материалы",
    collections: "Коллекции по навыкам",
    saved: "Сохранённые материалы",
    more: "Более ранние материалы",
    results: "Результаты поиска",
    progress: "Пройдено этапов: {done} из {total}",
    search: "Поиск в библиотеке",
    placeholder: "Название, навык или текст заметки",
    skill: "Навык",
    type: "Материал",
    allSkills: "Все навыки",
    allTypes: "Все материалы",
    loading: "Открываем библиотеку…",
    unavailable: "Не удалось загрузить библиотеку.",
    emptyTitle: "Здесь соберётся всё, чему вы учитесь",
    empty:
      "Планы, заметки и общие доски будут появляться по мере работы на занятиях.",
    noMatch: "По этим фильтрам ничего не найдено.",
    reset: "Сбросить фильтры",
    sessions: "Перейти к занятиям",
    close: "Закрыть просмотр",
    read: "Прочитать объяснение",
    preview: "Посмотреть заметку",
    open: "Открыть",
    external: "Открыть материал в новой вкладке",
    untitled: "Материал без названия",
    remove: "Убрать из моей библиотеки",
    confirm: "Убрать сохранённое объяснение из библиотеки?",
    cancel: "Оставить объяснение",
    removed: "Объяснение убрано из вашей библиотеки.",
    failed: "Не удалось убрать объяснение. Попробуйте ещё раз.",
    formats: {
      board: "Общая доска",
      lesson: "Итоги занятия",
      plan: "Учебный план",
      notes: "Личные заметки",
      resource: "Учебный материал",
      explanation: "Объяснение Companion",
    },
    sources: {
      live: "Live AI · DeepSeek",
      local: "Локальный материал",
      fallback: "Локальный ответ",
    },
  },
  kk: {
    title: "Жеке кітапхана",
    description: "Жоспарларға, жазбаларға және бірлескен жұмысқа оралыңыз.",
    continue: "Оқуды жалғастыру",
    resume: "Жоспарды ашу",
    recent: "Соңғы материалдар",
    collections: "Дағды бойынша жинақтар",
    saved: "Сақталған материалдар",
    more: "Бұрынғы материалдар",
    results: "Іздеу нәтижелері",
    progress: "Аяқталған кезең: {total} кезеңнің {done} кезеңі",
    search: "Кітапханадан іздеу",
    placeholder: "Атауы, дағды немесе жазба мәтіні",
    skill: "Дағды",
    type: "Материал",
    allSkills: "Барлық дағдылар",
    allTypes: "Барлық материалдар",
    loading: "Кітапхана ашылуда…",
    unavailable: "Кітапхана жүктелмеді.",
    emptyTitle: "Оқу нәтижелері осында жиналады",
    empty: "Сабақ барысында жоспарлар, жазбалар мен ортақ тақталар қосылады.",
    noMatch: "Бұл сүзгілерге сай материал жоқ.",
    reset: "Сүзгілерді тазарту",
    sessions: "Сабақтарға өту",
    close: "Алдын ала қарауды жабу",
    read: "Түсіндірмені оқу",
    preview: "Жазбаны қарау",
    open: "Ашу",
    external: "Материалды жаңа қойындыда ашу",
    untitled: "Атаусыз материал",
    remove: "Кітапханамнан алып тастау",
    confirm: "Сақталған түсіндірмені кітапханадан алып тастайсыз ба?",
    cancel: "Түсіндірмені қалдыру",
    removed: "Түсіндірме кітапханаңыздан алынды.",
    failed: "Түсіндірмені алып тастау мүмкін болмады. Қайта көріңіз.",
    formats: {
      board: "Ортақ тақта",
      lesson: "Сабақ қорытындысы",
      plan: "Оқу жоспары",
      notes: "Жеке жазбалар",
      resource: "Оқу материалы",
      explanation: "Companion түсіндірмесі",
    },
    sources: {
      live: "Live AI · DeepSeek",
      local: "Жергілікті материал",
      fallback: "Жергілікті жауап",
    },
  },
} satisfies Record<Locale, LibraryLabels>;
