import type { Locale } from "@/src/i18n/config";

const en = {
  title: "SkillSwap AI",
  subtitle:
    "Tell us what you want to learn. Find a student you can learn with.",
  prompt: "I know Python. I want to design an app screen in Figma.",
  figma: "Design an app screen",
  figmaPrompt: "I know Python and want to design an app screen in Figma.",
  python: "Learn Python",
  pythonPrompt: "I want to learn Python and practise on a small project.",
  data: "Work with data",
  dataPrompt: "I want to learn Excel to analyse data for a class project.",
  provider: "DeepSeek interprets your learning goal. Keep contact details out.",
  refine: "Refine your search",
  conversation: "Matching conversation",
  editGoal: "Edit learning goal",
  earlierRefinements: "Recent refinements",
  latestRefinement: "Latest refinement",
  refinementError:
    "Could not update the matches. Send your clarification again.",
  refinePrompt: "I can only meet in the evening, and I prefer a swap.",
  apply: "Update matches",
  sharedLanguage: "You share a language",
  propose: "Propose exchange",
};

export type AiArtKey = keyof typeof en;

export const aiArt: Record<Locale, Record<AiArtKey, string>> = {
  en,
  ru: {
    title: "SkillSwap AI",
    subtitle:
      "Расскажите, чему хотите научиться. Найдите студента, с которым можно начать.",
    prompt: "Знаю Python. Хочу спроектировать экран приложения в Figma.",
    figma: "Спроектировать экран",
    figmaPrompt: "Знаю Python и хочу спроектировать экран приложения в Figma.",
    python: "Изучить Python",
    pythonPrompt: "Хочу изучить Python и потренироваться на небольшом проекте.",
    data: "Поработать с данными",
    dataPrompt: "Хочу освоить Excel для анализа данных в учебном проекте.",
    provider:
      "DeepSeek распознаёт учебную цель. Оставьте контактные данные за пределами запроса.",
    refine: "Уточнить поиск",
    conversation: "Диалог о подборе",
    editGoal: "Изменить учебную цель",
    earlierRefinements: "Недавние уточнения",
    latestRefinement: "Последнее уточнение",
    refinementError: "Не удалось обновить подбор. Отправьте уточнение ещё раз.",
    refinePrompt: "Могу заниматься только вечером. Предпочитаю обмен.",
    apply: "Обновить подбор",
    sharedLanguage: "У вас есть общий язык",
    propose: "Предложить обмен",
  },
  kk: {
    title: "SkillSwap AI",
    subtitle:
      "Нені үйренгіңіз келетінін айтыңыз. Бірге оқитын студент табыңыз.",
    prompt: "Python білемін. Figma-да қолданба экранын жасағым келеді.",
    figma: "Қолданба экранын жасау",
    figmaPrompt: "Python білемін. Figma-да қолданба экранын жасағым келеді.",
    python: "Python үйрену",
    pythonPrompt: "Python үйреніп, шағын жобамен жаттыққым келеді.",
    data: "Деректермен жұмыс істеу",
    dataPrompt: "Оқу жобасының деректерін талдау үшін Excel үйренгім келеді.",
    provider:
      "DeepSeek оқу мақсатын анықтайды. Байланыс деректерін енгізбеңіз.",
    refine: "Іздеуді нақтылау",
    conversation: "Іздеу диалогы",
    editGoal: "Оқу мақсатын өзгерту",
    earlierRefinements: "Соңғы нақтылаулар",
    latestRefinement: "Соңғы нақтылау",
    refinementError: "Нәтижелер жаңартылмады. Нақтылауыңызды қайта жіберіңіз.",
    refinePrompt: "Тек кешке оқи аламын. Алмасуды қалаймын.",
    apply: "Нәтижелерді жаңарту",
    sharedLanguage: "Ортақ тілдеріңіз бар",
    propose: "Алмасуды ұсыну",
  },
};
