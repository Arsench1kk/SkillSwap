import type { Locale } from "@/src/i18n/config";

const messages = {
  skip: ["Skip to content", "Перейти к содержанию", "Мазмұнға өту"],
  navigation: ["Main navigation", "Главная навигация", "Негізгі навигация"],
  navHow: [
    "How SkillSwap works",
    "Как работает SkillSwap",
    "SkillSwap қалай жұмыс істейді",
  ],
  navCoins: ["SkillCoins", "SkillCoins", "SkillCoins"],
  navStart: ["Find skills", "Найти навыки", "Дағды табу"],
  heroTeach: [
    "Teach what you know.",
    "Научите тому, что знаете.",
    "Білгеніңізді үйретіңіз.",
  ],
  heroLearn: [
    "Learn what you need.",
    "Научитесь тому, что нужно.",
    "Қажет дағдыны үйреніңіз.",
  ],
  heroLead: [
    "Trade 45-minute lessons with another student or use SkillCoins to book one lesson.",
    "Обменивайтесь 45-минутными занятиями или бронируйте отдельный урок за SkillCoins.",
    "Студентпен 45 минуттық сабақ алмасыңыз немесе SkillCoins арқылы жеке сабаққа жазылыңыз.",
  ],
  primary: ["Get started", "Начать обучение", "Оқуды бастау"],
  browse: [
    "Browse without signing up",
    "Смотреть без регистрации",
    "Тіркелмей көру",
  ],
  heroAudience: [
    "For university students in Almaty and Astana",
    "Для студентов вузов Алматы и Астаны",
    "Алматы мен Астана жоғары оқу орындарының студенттеріне",
  ],
  exchangeEyebrow: [
    "An exchange that fits both of you",
    "Обмен, который подходит обоим",
    "Екеуіңізге де қолайлы алмасу",
  ],
  exchangeTitle: [
    "What you know is what someone else needs.",
    "То, что вы знаете, нужно кому-то ещё.",
    "Сіз білетін дағды басқа біреуге қажет.",
  ],
  matchLabel: ["Illustrative match", "Пример подбора", "Сәйкестік мысалы"],
  matchOne: [
    "Arsen teaches Python to Aisha.",
    "Арсен учит Айшу Python.",
    "Арсен Айшаға Python үйретеді.",
  ],
  matchTwo: [
    "Aisha teaches Figma to Arsen.",
    "Айша учит Арсена Figma.",
    "Айша Арсенге Figma үйретеді.",
  ],
  matchWhy: ["Why they fit", "Что их объединяет", "Неліктен сай келеді"],
  matchReason: [
    "Each can teach the skill the other wants to learn.",
    "Каждый умеет то, чему хочет научиться другой.",
    "Әрқайсысы екіншісі үйренгісі келетін дағдыны үйрете алады.",
  ],
  matchAi: [
    "Eligible verified accounts can use DeepSeek for matching within usage limits. Local matching is available when Live AI is unavailable.",
    "Подтверждённые аккаунты могут использовать DeepSeek для подбора в пределах лимитов. Если Live AI недоступен, работает локальный подбор.",
    "Расталған аккаунттар лимит шегінде сәйкестік іздеу үшін DeepSeek қолдана алады. Live AI қолжетімсіз болса, жергілікті іздеу жұмыс істейді.",
  ],
  matchDemo: [
    "This example uses preset data. No live AI request is made here.",
    "Это пример на учебных данных. Запрос к внешнему AI здесь не отправляется.",
    "Бұл мысал оқу деректерін қолданады. Мұнда сыртқы AI сервисіне сұрау жіберілмейді.",
  ],
  stepOneTitle: [
    "Find your counterpart",
    "Найдите партнёра",
    "Серіктес табыңыз",
  ],
  stepOneText: [
    "Add what you can teach and what you want to learn. Explore profiles or use AI Match.",
    "Укажите, чему можете научить и что хотите освоить. Посмотрите профили или воспользуйтесь AI Match.",
    "Не үйрете алатыныңызды және не үйренгіңіз келетінін көрсетіңіз. Профильдерді қараңыз немесе AI Match қолданыңыз.",
  ],
  stepTwoTitle: [
    "Agree on two lessons",
    "Договоритесь о двух занятиях",
    "Екі сабақ туралы келісіңіз",
  ],
  stepTwoText: [
    "Choose a partner, agree on the plan and set aside your SkillCoin guarantees.",
    "Выберите партнёра, согласуйте план и зарезервируйте гарантии в SkillCoins.",
    "Серіктес таңдап, жоспарды келісіп, SkillCoins кепілдігін резервтеңіз.",
  ],
  stepThreeTitle: [
    "Learn, teach, complete",
    "Проведите и подтвердите занятия",
    "Сабақ өткізіп, растаңыз",
  ],
  stepThreeText: [
    "Take turns teaching. Once both lessons are confirmed, your guarantees return.",
    "Учите друг друга по очереди. После подтверждения обоих занятий гарантии вернутся.",
    "Бір-біріңізге кезекпен сабақ беріңіз. Екі сабақ расталған соң кепілдіктер қайтарылады.",
  ],
  formatsEyebrow: ["Two formats", "Два формата", "Екі формат"],
  formatsTitle: [
    "Two ways to learn",
    "Два способа учиться",
    "Үйренудің екі жолы",
  ],
  formatSwapTitle: ["A mutual exchange", "Взаимный обмен", "Өзара алмасу"],
  formatSwapText: [
    "You teach one lesson and learn in another. Each person’s 100 SC guarantee returns after both lessons are confirmed.",
    "Вы проводите один урок и учитесь на другом. Гарантия в 100 SC возвращается каждому после подтверждения обоих занятий.",
    "Бір сабақ өткізіп, екіншісінде үйренесіз. Екі сабақ расталған соң әркімге 100 SC кепілдігі қайтарылады.",
  ],
  formatLessonTitle: [
    "A lesson for SkillCoins",
    "Урок за SkillCoins",
    "SkillCoins арқылы сабақ",
  ],
  formatLessonText: [
    "Use SC for a one-way lesson. The agreed SC goes to the teacher when the lesson is confirmed.",
    "Оплатите отдельный урок в SC. Преподаватель получит согласованную сумму после подтверждения занятия.",
    "Жеке сабақ үшін SC пайдаланыңыз. Сабақ расталған соң келісілген сома сабақ берген адамға түседі.",
  ],
  walletTitle: [
    "Your starting balance",
    "Ваш начальный баланс",
    "Бастапқы теңгеріміңіз",
  ],
  walletWelcome: [
    "300 SC to welcome you",
    "300 SC за регистрацию",
    "Тіркелгенде 300 SC",
  ],
  walletWelcomeText: [
    "Once, when you create your account.",
    "Начисляются один раз при создании аккаунта.",
    "Аккаунт ашылғанда бір рет беріледі.",
  ],
  walletProfile: [
    "+20 SC for your profile",
    "+20 SC за профиль",
    "Профиль үшін +20 SC",
  ],
  walletProfileText: [
    "Once, when your profile is complete.",
    "Начисляются один раз после заполнения профиля.",
    "Профильді толтырған соң бір рет беріледі.",
  ],
  walletEarn: [
    "Keep learning with SC",
    "Продолжайте учиться за SC",
    "SC арқылы үйренуді жалғастырыңыз",
  ],
  walletEarnText: [
    "Earn SC by teaching, eligible referrals and tasks. Use your balance for lessons and exchange guarantees.",
    "Получайте SC за занятия, задания и подходящие приглашения. Используйте баланс для уроков и гарантий обмена.",
    "Сабақ бергеніңіз, тапсырмалар және талапқа сай шақырулар үшін SC алыңыз. Оларды сабақ пен алмасу кепілдігіне пайдаланыңыз.",
  ],
  walletDemo: [
    "Top-ups and in-app calls are simulated. No real charge is made.",
    "Пополнения и звонки в приложении симулируются. Реальных списаний нет.",
    "Теңгерімді толтыру мен қолданбадағы қоңыраулар симуляцияланады. Нақты төлем алынбайды.",
  ],
  closeTitle: [
    "Start with what you know.",
    "Начните с того, что знаете.",
    "Білгеніңізден бастаңыз.",
  ],
  closeText: [
    "Think of one thing you could teach and one thing you would like to learn. That is the beginning of your next exchange.",
    "Вспомните, чему можете научить и что хотите освоить. С этого начнётся ваш следующий обмен.",
    "Не үйрете алатыныңызды және не үйренгіңіз келетінін ойлаңыз. Келесі алмасуыңыз осыдан басталады.",
  ],
  closeSecondary: [
    "See how SkillCoins work",
    "Как работают SkillCoins",
    "SkillCoins қалай жұмыс істейді",
  ],
  footerText: [
    "SkillSwap · knowledge goes both ways",
    "SkillSwap · знаниями делятся",
    "SkillSwap · білім алмасу",
  ],
  footerBack: ["Back to top", "Наверх", "Жоғарыға"],
  pause: ["Pause animation", "Приостановить анимацию", "Анимацияны кідірту"],
  play: ["Play animation", "Запустить анимацию", "Анимацияны қосу"],
  requestHelp: [
    "Request peer help without an account",
    "Запросить помощь студента без аккаунта",
    "Аккаунтсыз студенттен көмек сұрау",
  ],
  faqTitle: [
    "Frequently asked questions",
    "Частые вопросы",
    "Жиі қойылатын сұрақтар",
  ],
  faqMoney: [
    "Does SkillSwap use real money?",
    "Используются ли реальные деньги?",
    "Нақты ақша қолданыла ма?",
  ],
  faqMoneyAnswer: [
    "SkillCoins have no cash value. Top-ups are simulated and do not charge you.",
    "У SkillCoins нет денежной стоимости. Пополнения симулируются, списаний нет.",
    "SkillCoins ақшалай құны жоқ. Толтыру симуляцияланады және төлем алынбайды.",
  ],
  description: [
    "Teach a skill, learn from a peer and agree on lessons with SkillCoins.",
    "Делитесь навыками, учитесь у других студентов и договаривайтесь о занятиях со SkillCoins.",
    "Дағдыларыңызбен бөлісіңіз, студенттерден үйреніңіз және SkillCoins арқылы сабаққа келісіңіз.",
  ],
  coinTitle: ["The Promise", "Обещание", "Уәде"],
  coinLessonsLabel: [
    "Lesson confirmations",
    "Подтверждение занятий",
    "Сабақтарды растау",
  ],
  coinBalancesLabel: [
    "Illustrative SkillCoin balances",
    "Пример балансов SkillCoins",
    "SkillCoins теңгерімінің мысалы",
  ],
  coinStagesLabel: ["Exchange stages", "Этапы обмена", "Алмасу кезеңдері"],
  personArsen: ["Arsen", "Арсен", "Арсен"],
  personAisha: ["Aisha", "Айша", "Айша"],
  arsenTeaches: ["Arsen teaches", "Ведёт Арсен", "Арсен үйретеді"],
  aishaTeaches: ["Aisha teaches", "Ведёт Айша", "Айша үйретеді"],
  available: ["Available", "Доступно", "Қолжетімді"],
  reserved: ["Reserved", "В резерве", "Резервте"],
  coinBonus: ["SC bonus", "SC бонус", "SC бонусы"],
  coinStart: ["Start", "Начало", "Бастау"],
  coinReserve: ["Reserve", "Резерв", "Резерв"],
  coinLessonOne: ["Lesson 1", "Урок 1", "1-сабақ"],
  coinLessonTwo: ["Lesson 2", "Урок 2", "2-сабақ"],
  coinReturn: ["Return", "Возврат", "Қайтару"],
  coinReward: ["Reward", "Награда", "Сыйақы"],
  coinPause: ["Pause", "Пауза", "Кідірту"],
  coinResume: ["Resume", "Продолжить", "Жалғастыру"],
  coinPending: ["Pending", "Ожидается", "Күтілуде"],
  coinConfirmed: ["Confirmed", "Подтверждено", "Расталды"],
  coinEligibility: [
    "Include eligible reward",
    "Показать возможную награду",
    "Мүмкін сыйақыны көрсету",
  ],
  coinAnnounce: [
    "{available} SC available and {reserved} SC reserved per person.",
    "У каждого доступно {available} SC и зарезервировано {reserved} SC.",
    "Әр адамға {available} SC қолжетімді, {reserved} SC резервте.",
  ],
  coinHow: [
    "How the guarantee works",
    "Как работает гарантия",
    "Кепілдік қалай жұмыс істейді",
  ],
  coinStaticStart: [
    "Arsen and Aisha each start with 300 SC.",
    "У Арсена и Айши по 300 SC.",
    "Арсен мен Айшаның әрқайсысында 300 SC бар.",
  ],
  coinStaticReserve: [
    "After both accept, each reserves 100 SC and keeps 200 SC available.",
    "После принятия обмена каждый резервирует 100 SC. Доступно по 200 SC.",
    "Екеуі келіскен соң 100 SC резервтеледі. Әрқайсысында 200 SC қалады.",
  ],
  coinStaticFirst: [
    "Arsen’s Python lesson is confirmed. Both guarantees stay in reserve.",
    "Урок Арсена по Python подтверждён. Обе гарантии ещё в резерве.",
    "Арсеннің Python сабағы расталды. Екі кепілдік те резервте.",
  ],
  coinStaticBoth: [
    "Aisha’s Figma lesson is confirmed. Both guarantees return and each balance is back to 300 SC.",
    "Урок Айши по Figma подтверждён. Обе гарантии вернулись, у каждого снова 300 SC.",
    "Айшаның Figma сабағы расталды. Екі кепілдік те қайтып, әр теңгерім қайтадан 300 SC болды.",
  ],
  coinStaticReward: [
    "Each eligible participant may receive 10 SC separately, bringing their balance to 310 SC.",
    "Если условия выполнены, каждый получает отдельно по 10 SC, и баланс составит 310 SC.",
    "Талаптар орындалса, әр адамға бөлек 10 SC беріліп, теңгерім 310 SC болады.",
  ],
  coinRulesTitle: [
    "When does the 10 SC reward apply?",
    "Когда начисляется награда 10 SC?",
    "10 SC сыйақысы қашан беріледі?",
  ],
  coinRules: [
    "Both lessons must be completed and confirmed. Rewards are limited to two exchanges per person in seven days and one with the same partner in seven days. Your guarantee still returns if you reach a reward limit.",
    "Оба занятия должны пройти и получить подтверждение. Награда доступна за два обмена за семь дней и за один обмен с тем же партнёром за семь дней. Лимит наград не влияет на возврат гарантии.",
    "Екі сабақ та өткізіліп, расталуы керек. Сыйақы жеті күнде екі алмасуға, ал бір серіктеспен жеті күнде бір алмасуға беріледі. Сыйақы шегі кепілдіктің қайтуына әсер етпейді.",
  ],
  coinBreachTitle: [
    "If only one person follows through",
    "Если обязательства выполнил только один участник",
    "Міндетін бір адам ғана орындаса",
  ],
  coinBreach: [
    "After a confirmed breach, the participant who fulfilled their part gets their guarantee back and may receive the other reserve. A completion reward does not apply. A report alone does not trigger a transfer.",
    "После подтверждённого нарушения участник, выполнивший свою часть, получает обратно гарантию и может получить резерв партнёра. Награда за завершение не начисляется. Одна жалоба не запускает перевод.",
    "Бұзушылық расталса, міндетін орындаған адам кепілдігін қайтарып, серіктесінің резервін алуы мүмкін. Аяқтау сыйақысы берілмейді. Шағымның өзі аударым жасауға негіз болмайды.",
  ],
} as const;

const chapters = {
  available: [
    ["Chapter 01 / The exchange", "Глава 01 / Обмен", "01-тарау / Алмасу"],
    [
      "Knowledge goes both ways.",
      "Знаниями делятся.",
      "Білім алмасудан өседі.",
    ],
    [
      "Arsen and Aisha each begin with 300 SC. Their guarantees stay with them until both agree.",
      "Арсен и Айша начинают с 300 SC каждый. Гарантии остаются у них до согласия обеих сторон.",
      "Арсен мен Айша 300 SC-ден бастайды. Екеуі келіскенше кепілдіктер өздерінде қалады.",
    ],
  ],
  promise: [
    ["Chapter 02 / In reserve", "Глава 02 / Резерв", "02-тарау / Резерв"],
    ["A promise, made together.", "Общее обещание.", "Ортақ уәде."],
    [
      "After both agree, each sets aside 100 SC. Their guarantees remain their own.",
      "После согласия каждый резервирует 100 SC. Гарантии по-прежнему принадлежат участникам.",
      "Келісімнен кейін әрқайсысы 100 SC резервтейді. Кепілдік өз иесінде қалады.",
    ],
  ],
  first: [
    [
      "Chapter 03 / One confirmation",
      "Глава 03 / Первое подтверждение",
      "03-тарау / Бірінші растау",
    ],
    ["One lesson closer.", "Первый урок пройден.", "Бірінші сабақ аяқталды."],
    [
      "The first lesson is confirmed. Both 100 SC guarantees stay in reserve until the second.",
      "Первый урок подтверждён. Обе гарантии по 100 SC остаются в резерве до второго подтверждения.",
      "Бірінші сабақ расталды. 100 SC кепілдіктері екінші сабақ расталғанша резервте қалады.",
    ],
  ],
  both: [
    [
      "Chapter 04 / Both confirmed",
      "Глава 04 / Оба занятия подтверждены",
      "04-тарау / Екі сабақ расталды",
    ],
    ["The circle is complete.", "Круг завершён.", "Шеңбер тұйықталды."],
    [
      "Both lessons are confirmed. Each person is ready to receive their own 100 SC back.",
      "Оба урока подтверждены. Каждый получит обратно свои 100 SC.",
      "Екі сабақ расталды. Әр адам өз 100 SC кепілдігін қайтарып алады.",
    ],
  ],
  returned: [
    ["Chapter 05 / The return", "Глава 05 / Возврат", "05-тарау / Қайтару"],
    ["Trust comes full circle.", "Договор выполнен.", "Келісім орындалды."],
    [
      "Each receives their own 100 SC back. Both have 300 SC available again.",
      "Каждому возвращаются 100 SC. У обоих снова доступно по 300 SC.",
      "Әр адамға 100 SC қайтарылады. Екеуіне де қайтадан 300 SC қолжетімді.",
    ],
  ],
  rewarded: [
    [
      "Chapter 05 / Separate reward",
      "Глава 05 / Отдельная награда",
      "05-тарау / Бөлек сыйақы",
    ],
    ["A reward of its own.", "Награда за обмен.", "Алмасу сыйақысы."],
    [
      "Eligible participants earn 10 SC separately. Here the reward takes each balance to 310 SC.",
      "При выполнении условий каждому начисляются отдельно 10 SC. В этом примере баланс вырастает до 310 SC.",
      "Талаптар орындалса, әр адамға қосымша 10 SC беріледі. Бұл мысалда теңгерім 310 SC болады.",
    ],
  ],
  unrewarded: [
    [
      "Chapter 05 / Return only",
      "Глава 05 / Только возврат",
      "05-тарау / Тек қайтару",
    ],
    ["Trust comes full circle.", "Договор выполнен.", "Келісім орындалды."],
    [
      "Both guarantees are back. Without the optional reward, each finishes with 300 SC.",
      "Обе гарантии вернулись. Без награды у каждого остаётся 300 SC.",
      "Екі кепілдік те қайтарылды. Сыйақысыз әрқайсысында 300 SC қалады.",
    ],
  ],
} as const;

type CopyKey = keyof typeof messages;

export function landingCopy(locale: Locale) {
  const index = { en: 0, ru: 1, kk: 2 }[locale];
  const copy = Object.fromEntries(
    (Object.keys(messages) as CopyKey[]).map((key) => [
      key,
      messages[key][index],
    ]),
  ) as Record<CopyKey, string>;
  const pages = Object.fromEntries(
    Object.entries(chapters).map(([key, lines]) => [
      key,
      lines.map((line) => line[index]),
    ]),
  );
  return { ...copy, pages };
}
