import {
  companionStarterPrompts,
  type CompanionContent,
} from "@/src/contracts/demo-companion";
import type { Locale } from "@/src/i18n/config";

export type LessonPhase = "between" | "before" | "during" | "after";

const local = {
  en: {
    before: [
      "Prepare for your lesson",
      "Choose a useful starting point you can share with your partner.",
      "Pick one small example to work through together.",
      "Write down where you usually get stuck.",
      "Agree on what you want to demonstrate at the end.",
    ],
    during: [
      "Try it together",
      "Ask your partner to show one step. Repeat it with a different input and explain your decision.",
      "Watch one example and name the key decision.",
      "Try the same approach on a new case.",
      "Compare the results and adjust one thing.",
    ],
    after: [
      "Recall and apply",
      "Repeat the smallest useful part of the lesson from memory.",
      "Write down one decision that worked.",
      "Apply the approach to a new example.",
      "Bring one question to your next session.",
    ],
    between: [
      "Start with one outcome",
      "Choose something small you want to make or solve. Then choose the skill that would help.",
      "Name a result you can show.",
      "Identify one part you cannot do yet.",
      "Choose a practice task with a clear finish.",
    ],
    flowchart: [
      "Work through a flow",
      "Follow the steps in order, then use the diagram to explain your solution.",
      "Define the input and its constraints.",
      "Try a first solution.",
      "Check what changed, then refine the solution.",
    ],
    mindmap: [
      "Map what you know",
      "Start with the main idea and connect it to examples you can explain.",
      "Name the core concept.",
      "Link it to a concrete example.",
      "Mark a question worth testing.",
    ],
    cards: [
      "Practice recall",
      "Use each item as a prompt. Answer aloud before comparing with your notes.",
      "What problem does the technique solve?",
      "When would you choose a different approach?",
      "Show one example and explain why it works.",
    ],
    figma: [
      "Build one responsive component",
      "Start with a button, then test the same component with a longer label.",
      "Add an icon and label to an Auto Layout frame.",
      "Change the label length and compare Hug versus Fill.",
      "Show the result in a narrow and a wide frame.",
    ],
    python: [
      "Test one function",
      "Solve a small example first, then include an input that challenges your assumption.",
      "Write a function with one input and one return value.",
      "Try an ordinary input and an empty input.",
      "Explain why the two results differ.",
    ],
  },
  ru: {
    before: [
      "Подготовьтесь к занятию",
      "Выберите задачу, которую сможете показать партнёру.",
      "Подберите небольшой пример для совместной работы.",
      "Запишите, на каком шаге вы обычно застреваете.",
      "Договоритесь, какой результат хотите показать в конце.",
    ],
    during: [
      "Попробуйте вместе",
      "Попросите показать один шаг. Повторите его на другом примере и объясните свой выбор.",
      "Посмотрите пример и назовите главное решение.",
      "Примените тот же подход к новой задаче.",
      "Сравните результаты и измените одну вещь.",
    ],
    after: [
      "Вспомните и примените",
      "Повторите по памяти самую полезную часть занятия.",
      "Запишите одно удачное решение.",
      "Используйте этот подход в другом примере.",
      "Подготовьте вопрос для следующего занятия.",
    ],
    between: [
      "Начните с одного результата",
      "Выберите небольшую задачу и определите, какой навык поможет её решить.",
      "Назовите результат, который можно показать.",
      "Определите, что пока не получается.",
      "Подберите упражнение с понятным результатом.",
    ],
    flowchart: [
      "Набросайте ход решения",
      "Выполните шаги по порядку и объясните решение по схеме.",
      "Уточните исходные данные и ограничения.",
      "Попробуйте первое решение.",
      "Проверьте результат и уточните решение.",
    ],
    mindmap: [
      "Свяжите идеи",
      "Возьмите главную мысль и соедините её с понятными примерами.",
      "Назовите основное понятие.",
      "Свяжите его с конкретным примером.",
      "Отметьте вопрос, который стоит проверить.",
    ],
    cards: [
      "Проверьте, что запомнили",
      "Используйте карточки как вопросы и отвечайте вслух, прежде чем сверяться с заметками.",
      "Какую задачу решает этот метод?",
      "Когда лучше выбрать другой подход?",
      "Покажите пример и объясните, почему он работает.",
    ],
    figma: [
      "Соберите адаптивный компонент",
      "Начните с кнопки и проверьте, как она ведёт себя с длинной подписью.",
      "Поместите иконку и текст во фрейм Auto Layout.",
      "Измените длину текста и сравните Hug с Fill.",
      "Покажите результат в узком и широком фрейме.",
    ],
    python: [
      "Проверьте одну функцию",
      "Начните с простого примера, затем проверьте пограничное условие.",
      "Напишите функцию с одним параметром и результатом.",
      "Проверьте обычный и пустой ввод.",
      "Объясните, почему результаты отличаются.",
    ],
  },
  kk: {
    before: [
      "Сабаққа дайындалыңыз",
      "Серігіңізге көрсете алатын тапсырманы таңдаңыз.",
      "Бірге орындауға шағын мысал таңдаңыз.",
      "Әдетте қай қадамда қиналатыныңызды жазыңыз.",
      "Соңында қандай нәтиже көрсететініңізді келісіңіз.",
    ],
    during: [
      "Бірге байқап көріңіз",
      "Бір қадамды көрсетуді сұраңыз. Оны басқа мысалмен қайталап, таңдауыңызды түсіндіріңіз.",
      "Мысалды көріп, басты шешімді атаңыз.",
      "Сол тәсілді жаңа тапсырмада қолданыңыз.",
      "Нәтижелерді салыстырып, бір нәрсені өзгертіңіз.",
    ],
    after: [
      "Еске түсіріп, қолданыңыз",
      "Сабақтың ең пайдалы бөлігін есте қалғаны бойынша қайталаңыз.",
      "Бір сәтті шешімді жазыңыз.",
      "Осы тәсілді жаңа мысалда қолданыңыз.",
      "Келесі сабаққа бір сұрақ дайындаңыз.",
    ],
    between: [
      "Бір нәтижеден бастаңыз",
      "Шағын тапсырма таңдап, оны орындауға қажет дағдыны анықтаңыз.",
      "Көрсете алатын нәтижені атаңыз.",
      "Қай тұста қиналатыныңызды анықтаңыз.",
      "Нәтижесі анық жаттығуды таңдаңыз.",
    ],
    flowchart: [
      "Шешім сызбасын құрыңыз",
      "Қадамдарды ретімен орындап, сызба арқылы шешімді түсіндіріңіз.",
      "Бастапқы деректер мен шарттарды анықтаңыз.",
      "Алғашқы шешімді байқап көріңіз.",
      "Нәтижені тексеріп, шешімді жетілдіріңіз.",
    ],
    mindmap: [
      "Идеяларды байланыстырыңыз",
      "Басты ойды түсінікті мысалдармен байланыстырыңыз.",
      "Негізгі ұғымды атаңыз.",
      "Оны нақты мысалмен байланыстырыңыз.",
      "Тексеруге болатын сұрақты белгілеңіз.",
    ],
    cards: [
      "Есте қалғанын тексеріңіз",
      "Карточкадағы сұраққа дауыстап жауап беріңіз, кейін жазбаңызбен салыстырыңыз.",
      "Бұл тәсіл қандай мәселені шешеді?",
      "Басқа тәсілді қашан таңдар едіңіз?",
      "Мысал көрсетіп, неліктен жұмыс істейтінін түсіндіріңіз.",
    ],
    figma: [
      "Бейімделетін компонент жасаңыз",
      "Батырмадан бастап, оның ұзын жазумен қалай көрінетінін тексеріңіз.",
      "Белгіше мен жазуды Auto Layout ішіне орналастырыңыз.",
      "Жазу ұзындығын өзгертіп, Hug пен Fill режимдерін салыстырыңыз.",
      "Нәтижені тар және кең фреймде көрсетіңіз.",
    ],
    python: [
      "Бір функцияны тексеріңіз",
      "Алдымен қарапайым мысалды, кейін шекаралық жағдайды тексеріңіз.",
      "Бір параметрі мен нәтижесі бар функция жазыңыз.",
      "Кәдімгі және бос енгізуді тексеріңіз.",
      "Нәтижелердің неге өзгеше екенін түсіндіріңіз.",
    ],
  },
} as const;

export function localCompanion(
  locale: Locale,
  phase: LessonPhase,
  prompt: string,
  topic: string,
): CompanionContent {
  const choice = /flow|diagram|схем|сызба/i.test(prompt)
    ? "flowchart"
    : /mind.?map|карт[ау] мысл|ой карт/i.test(prompt)
      ? "mindmap"
      : /flash.?card|карточ|карточка/i.test(prompt)
        ? "cards"
        : /prep|checklist|подготов|дайын/i.test(prompt)
          ? "before"
          : /practice|exercise|практи|жаттығ/i.test(prompt)
            ? "during"
            : phase;
  const key =
    choice === "during" && /figma/i.test(topic)
      ? "figma"
      : choice === "during" && /python/i.test(topic)
        ? "python"
        : choice;
  const [title, body, ...items] = local[locale][key];
  const kind =
    choice === "flowchart" || choice === "mindmap" || choice === "cards"
      ? choice
      : choice === "during" || choice === "after"
        ? "practice"
        : "checklist";
  return { title, body, items, kind };
}

const restricted = {
  en: [
    "Companion can offer guided practice",
    "Custom questions, follow-ups and generated diagrams are unavailable in local mode. Choose a guided prompt, or build your diagram on Shared Board.",
  ],
  ru: [
    "Companion предлагает готовые упражнения",
    "В локальном режиме недоступны ответы на произвольные вопросы, уточнения и генерация схем. Выберите готовую подсказку или соберите схему на общей доске.",
  ],
  kk: [
    "Companion дайын жаттығулар ұсынады",
    "Жергілікті режим еркін сұрақтарға, нақтылауларға және сызба құруға жауап бермейді. Дайын кеңесті таңдаңыз немесе сызбаны ортақ тақтада жасаңыз.",
  ],
} as const;

export function hostedLocalCompanion(
  locale: Locale,
  prompt: string,
  skill?: string,
) {
  const [prepare, practice] = companionStarterPrompts[locale];
  if (prompt === prepare || prompt === practice)
    return {
      content: localCompanion(
        locale,
        "between",
        prompt === prepare ? "prepare" : "practice",
        skill ?? "",
      ),
    };

  const [title, body] = restricted[locale];
  return {
    content: {
      title,
      body,
      kind: "explanation",
      items: [],
    } satisfies CompanionContent,
    limited: true as const,
  };
}
