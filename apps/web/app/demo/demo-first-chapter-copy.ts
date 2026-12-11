const en = {
  chapter: "Your First Chapter",
  steps: ["Identity", "Knowledge", "Your time", "Welcome"],
  titles: [
    "Let’s make it yours",
    "Knowledge grows together",
    "Make time for growth",
  ],
  intros: [
    "Start with a name and a city. Make this page yours now or add more detail in Profile Studio later.",
    "Put something you can share on one page and something you want to learn on the other.",
    "Choose at least one time when you could meet. You’ll confirm the exact time with your partner.",
  ],
  languages: "Languages you can learn in",
  city: "City",
  chooseCity: "Choose a city",
  live: "Live preview",
  nameHint: "Your name goes here",
  teach: "I can teach",
  learn: "I want to learn",
  skillNote:
    "The current profile needs one skill on each page. You can start with something you know at beginner level.",
  teachEmpty: "Add your first skill to share",
  learnEmpty: "Add your first learning goal",
  noTime: "Your available times will appear here.",
  visibility: "Show my profile in the catalog and matching",
  privacy:
    "Your profile starts private. New contacts send a request by default. You can change both preferences in Settings.",
  back: "Previous step",
  next: "Continue",
  finish: "Finish my profile",
  saved: "Progress saved",
  saving: "Saving progress",
  retry: "Try again",
  leaveUnsaved: "Sign out without saving",
  loadError: "Could not load your progress.",
  saveError: "Your changes haven’t been saved. Try again before leaving.",
  invalid: [
    "Enter your name, choose a city and select a language.",
    "Add a valid skill to each page.",
    "Add a valid available time.",
  ],
  invalidProfile:
    "Review the information in your profile. Remove phone numbers and email addresses from any public text.",
  welcome: "Your journey begins",
  welcomeLead:
    "Your learning profile is ready. Open Home to find your first connection.",
  welcomeWallet: "Welcome credit",
  profileWallet: "Profile completion",
  walletError: "Your Wallet and Journey are available from Home.",
  explore: "Explore SkillSwap",
  pearl: "Satin Pearl SkillCoin",
  optional: "Optional details",
} as const;

type Copy = {
  [Key in keyof typeof en]: (typeof en)[Key] extends readonly string[]
    ? readonly string[]
    : string;
};

export const firstChapterCopy = {
  en,
  ru: {
    chapter: "Ваша первая глава",
    steps: ["Знакомство", "Навыки", "Ваше время", "Добро пожаловать"],
    titles: [
      "Расскажите о себе",
      "Знания растут вместе",
      "Найдите время для учёбы",
    ],
    intros: [
      "Начните с имени и города. Остальные детали можно добавить позже в студии профиля.",
      "На одной странице укажите навык, которым можете поделиться, а на другой — чему хотите научиться.",
      "Укажите хотя бы один удобный интервал. Точное время вы подтвердите вместе с партнёром.",
    ],
    languages: "Языки, на которых вам удобно учиться",
    city: "Город",
    chooseCity: "Выберите город",
    live: "Предпросмотр",
    nameHint: "Здесь появится ваше имя",
    teach: "Могу научить",
    learn: "Хочу научиться",
    skillNote:
      "Для профиля нужен хотя бы один навык на каждой странице. Можно начать с того, в чём вы новичок.",
    teachEmpty: "Добавьте навык, которым можете поделиться",
    learnEmpty: "Добавьте первую цель обучения",
    noTime: "Здесь будут ваши свободные интервалы.",
    visibility: "Показывать профиль в каталоге и в подборе",
    privacy:
      "Сначала профиль скрыт. Новые собеседники по умолчанию отправляют запрос. Оба правила можно изменить в настройках.",
    back: "Предыдущий шаг",
    next: "Продолжить",
    finish: "Завершить профиль",
    saved: "Прогресс сохранён",
    saving: "Сохраняем прогресс",
    retry: "Повторить",
    leaveUnsaved: "Выйти без сохранения",
    loadError: "Не удалось загрузить ваш прогресс.",
    saveError: "Изменения не сохранены. Повторите попытку перед выходом.",
    invalid: [
      "Введите имя, выберите город и хотя бы один язык.",
      "Добавьте подходящий навык на каждую страницу.",
      "Укажите корректный интервал доступности.",
    ],
    invalidProfile:
      "Проверьте данные профиля. Удалите номера телефонов и почту из публичного текста.",
    welcome: "Ваше путешествие начинается",
    welcomeLead:
      "Учебный профиль готов. Откройте главную, чтобы найти первого партнёра.",
    welcomeWallet: "Приветственное начисление",
    profileWallet: "За заполнение профиля",
    walletError: "Кошелёк и достижения доступны с главной.",
    explore: "Открыть SkillSwap",
    pearl: "Монета Satin Pearl",
    optional: "Дополнительные сведения",
  },
  kk: {
    chapter: "Алғашқы тарауыңыз",
    steps: ["Танысу", "Дағдылар", "Уақытыңыз", "Қош келдіңіз"],
    titles: [
      "Өзіңізді таныстырыңыз",
      "Білім бірге өседі",
      "Оқуға уақыт табыңыз",
    ],
    intros: [
      "Атыңыз бен қалаңызды көрсетіңіз. Қосымша мәліметті кейін профиль студиясында қоса аласыз.",
      "Бір бетке бөлісе алатын, екінші бетке үйренгіңіз келетін дағдыңызды жазыңыз.",
      "Кездесуге қолайлы кемінде бір аралықты таңдаңыз. Нақты уақытты серіктесіңізбен бірге растайсыз.",
    ],
    languages: "Оқуға ыңғайлы тілдер",
    city: "Қала",
    chooseCity: "Қаланы таңдаңыз",
    live: "Алдын ала қарау",
    nameHint: "Атыңыз осында шығады",
    teach: "Үйрете аламын",
    learn: "Үйренгім келеді",
    skillNote:
      "Профильдің әр бетіне кемінде бір дағды қажет. Бастапқы деңгейдегі дағдыңызды да қоса аласыз.",
    teachEmpty: "Бөлісе алатын алғашқы дағдыңызды қосыңыз",
    learnEmpty: "Алғашқы оқу мақсатыңызды қосыңыз",
    noTime: "Бос уақытыңыз осында көрсетіледі.",
    visibility: "Профильді каталогта және іріктеуде көрсету",
    privacy:
      "Бастапқыда профиль жасырын. Жаңа әңгімелесушілер алдымен сұрау жібереді. Екі параметрді де баптаулардан өзгерте аласыз.",
    back: "Алдыңғы қадам",
    next: "Жалғастыру",
    finish: "Профильді аяқтау",
    saved: "Ілгерілеу сақталды",
    saving: "Ілгерілеу сақталып жатыр",
    retry: "Қайталау",
    leaveUnsaved: "Сақтамай шығу",
    loadError: "Ілгерілеуді жүктеу мүмкін болмады.",
    saveError: "Өзгерістер сақталмады. Шығу алдында әрекетті қайталаңыз.",
    invalid: [
      "Атыңызды, қалаңызды және кемінде бір тілді көрсетіңіз.",
      "Әр бетке жарамды дағды қосыңыз.",
      "Бос уақыттың жарамды аралығын қосыңыз.",
    ],
    invalidProfile:
      "Профиль деректерін тексеріңіз. Жария мәтіннен телефон нөмірлері мен электрондық поштаны алып тастаңыз.",
    welcome: "Саяхатыңыз басталады",
    welcomeLead:
      "Оқу профиліңіз дайын. Алғашқы серіктесіңізді табу үшін басты бетті ашыңыз.",
    welcomeWallet: "Қош келдіңіз сыйлығы",
    profileWallet: "Профильді толтырғаныңыз үшін",
    walletError: "Әмиян мен жетістіктер басты беттен қолжетімді.",
    explore: "SkillSwap ашу",
    pearl: "Satin Pearl монетасы",
    optional: "Қосымша мәліметтер",
  },
} satisfies Record<string, Copy>;
