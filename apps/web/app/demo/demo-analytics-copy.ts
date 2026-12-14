export const analyticsCopy = {
  en: {
    successDefinition:
      "Unique learners who confirmed a lesson in the last seven days and rated its usefulness at least 4 out of 5.",
    coverageDefinition:
      "Confirmed lessons with a learner rating divided by all confirmed lessons in the period.",
    trend: "Successful learners over time",
    trendDefinition:
      "Unique successful learners per seven-day period, grouped by when each lesson was confirmed. The first period can be shorter.",
    funnelCaveat: "Recent signups can still reach later steps.",
    fromSignup: "{rate} of signups",
    fromPrevious: "{loss} fewer than the prior step · {rate} progressed",
    verifiedMissed: "Verified missed lessons",
    verifiedAttendance: "Verified attendance outcomes",
    noShowRate: "Verified no-show rate",
    noShowDefinition:
      "Verified missed lessons divided by confirmed lessons plus verified missed lessons. A missed lesson counts only after an administrator verifies it. Pending disputes and other cancellations are excluded. The source filter uses the offer creator’s signup source for this rate.",
    ratingsDefinition: "Scores submitted by learners in the selected period.",
    ratingsTitle: "Rating counts",
    score: "Score",
    walletDefinition:
      "Reserve and transfer move existing SC. Only issuance increases supply.",
    issuance: "Issuance by reason",
    issuanceDefinition: "SkillCoins added to the supply during this period.",
    checkout: "Simulated checkout",
    checkoutDefinition:
      "Conversion counts students who started and completed checkout in the period. Outcome rows count orders.",
    ordersStarted: "Orders started",
    ordersSucceeded: "Orders completed",
    ordersFailed: "Orders failed",
    ordersCancelled: "Orders cancelled",
    referrals: "Referral funnel",
    referralDefinition:
      "Invitees qualify after a confirmed lesson. The rate compares qualified invitees who signed up in the period with all invited signups in the period.",
    cohortSize: "{count} students in this period",
    returned: "{returned} returned / {eligible} eligible",
    processing: "Processing fees ({rate})",
    variableCosts: "Other assumed variable costs",
    contribution: "Projected contribution",
    contributionRate: "Projected contribution margin",
    scenarioCaveat:
      "The projection subtracts processing fees and assumed variable costs from gross top-ups. It excludes fixed costs, refunds and tax. All amounts are illustrative.",
    experiments: "Pilot experiments",
    matchExperiment:
      "Does matching help students find a suitable partner sooner?",
    matchProtocol:
      "Compare guided matching with ordinary search in the same catalog. Measure time to a relevant match and offer acceptance. Track irrelevant results and reports as guardrails.",
    trustExperiment: "Do guarantees increase trust and completion?",
    trustProtocol:
      "Compare clear guarantee options in a concept test. Measure swap completion intent and trust. Watch for fewer accepted offers, frozen coins and disputes.",
    syntheticEvents: "Synthetic example events",
    eventScope:
      "Search up to the 100 most recent events in the selected scope by name, agreement ID or lesson ID.",
    agreementReference: "Agreement",
    lessonReference: "Lesson",
    moreEvents: "Show more events",
  },
  ru: {
    successDefinition:
      "Уникальные учащиеся, подтвердившие занятие за последние семь дней и оценившие его полезность не ниже 4 из 5.",
    coverageDefinition:
      "Доля подтверждённых занятий с оценкой от учащегося за выбранный период.",
    trend: "Динамика успешного обучения",
    trendDefinition:
      "Уникальные учащиеся с успешным результатом по семидневным периодам. Период определяется датой подтверждения занятия. Первый период может быть короче.",
    funnelCaveat: "Для недавних регистраций следующие шаги ещё доступны.",
    fromSignup: "{rate} от регистраций",
    fromPrevious: "на {loss} меньше прошлого шага · {rate} прошли дальше",
    verifiedMissed: "Подтверждённые неявки",
    verifiedAttendance: "Занятия с подтверждённой явкой или неявкой",
    noShowRate: "Доля подтверждённых неявок",
    noShowDefinition:
      "Подтверждённые неявки делятся на сумму проведённых занятий и подтверждённых неявок. Неявку учитывают после проверки администратором. Открытые споры и прочие отмены исключены. При фильтрации учитывается источник регистрации автора предложения.",
    ratingsDefinition: "Оценки учащихся за выбранный период.",
    ratingsTitle: "Число оценок",
    score: "Оценка",
    walletDefinition:
      "Резервы и переводы перемещают текущие SC. Суммарный объём растёт только при выпуске.",
    issuance: "Выпуск по основаниям",
    issuanceDefinition: "SkillCoins, выпущенные за выбранный период.",
    checkout: "Имитация оплаты",
    checkoutDefinition:
      "Конверсия учитывает учащихся, начавших и завершивших оплату за период. Строки с итогами показывают количество заказов.",
    ordersStarted: "Начатые заказы",
    ordersSucceeded: "Завершённые заказы",
    ordersFailed: "Заказы со сбоем",
    ordersCancelled: "Отменённые заказы",
    referrals: "Воронка приглашений",
    referralDefinition:
      "Приглашённый засчитывается после подтверждённого занятия. Доля рассчитывается среди приглашённых, зарегистрировавшихся за период.",
    cohortSize: "Учащихся за период: {count}",
    returned: "Вернулись {returned} из {eligible}",
    processing: "Комиссия за обработку ({rate})",
    variableCosts: "Прочие предполагаемые переменные затраты",
    contribution: "Расчётная маржинальная прибыль",
    contributionRate: "Расчётная доля маржинальной прибыли",
    scenarioCaveat:
      "Из предполагаемых пополнений вычитаются комиссия и переменные затраты. Постоянные расходы, возвраты и налоги не включены. Все суммы приведены для примера.",
    experiments: "Эксперименты пилота",
    matchExperiment: "Помогает ли подбор быстрее найти подходящего партнёра?",
    matchProtocol:
      "Сравните подбор и обычный поиск по одному каталогу. Измерьте время до подходящего совпадения и принятие предложений. Следите за нерелевантными результатами и жалобами.",
    trustExperiment: "Повышают ли гарантии доверие и долю завершённых обменов?",
    trustProtocol:
      "Сравните понятные варианты гарантий в концепт-тесте. Оцените намерение завершить обмен и доверие. Следите за принятием предложений, замороженными монетами и спорами.",
    syntheticEvents: "Примеры синтетических событий",
    eventScope:
      "Поиск по названию, идентификатору договорённости или занятия среди 100 последних событий выбранной выборки.",
    agreementReference: "Договорённость",
    lessonReference: "Занятие",
    moreEvents: "Показать ещё события",
  },
  kk: {
    successDefinition:
      "Соңғы жеті күнде сабақты растаған және пайдалылығын кемінде 5-тен 4 деп бағалаған бірегей қатысушылар.",
    coverageDefinition:
      "Таңдалған кезеңде оқушы бағалаған расталған сабақтардың үлесі.",
    trend: "Сәтті оқу динамикасы",
    trendDefinition:
      "Әр жеті күндік кезеңдегі нәтижелі бірегей оқушылар. Сабақ расталған күн есепке алынады. Алғашқы кезең қысқарақ болуы мүмкін.",
    funnelCaveat:
      "Жақында тіркелген қатысушылар кейінгі қадамдардан әлі өте алады.",
    fromSignup: "Тіркелгендердің {rate}",
    fromPrevious:
      "Алдыңғы қадамнан {loss} адамға аз · {rate} келесі қадамға өтті",
    verifiedMissed: "Сабаққа келмеудің расталған жағдайлары",
    verifiedAttendance: "Қатысуы немесе келмеуі расталған сабақтар",
    noShowRate: "Келмеудің расталған үлесі",
    noShowDefinition:
      "Расталған келмеулер саны расталған сабақтар мен расталған келмеулердің қосындысына бөлінеді. Келмеуді әкімші тексереді. Ашық даулар мен басқа тоқтатылған сабақтар есепке алынбайды. Сүзгі ұсыныс авторының тіркелу көзін пайдаланады.",
    ratingsDefinition: "Таңдалған кезеңде оқушылар берген бағалар.",
    ratingsTitle: "Бағалар саны",
    score: "Баға",
    walletDefinition:
      "Резерв пен аударым қолдағы SC-ді жылжытады. Жалпы қор тек шығарылым кезінде артады.",
    issuance: "Шығарылым себептері",
    issuanceDefinition: "Осы кезеңде шығарылған SkillCoins.",
    checkout: "Төлем симуляциясы",
    checkoutDefinition:
      "Конверсия кезең ішінде төлемді бастап, аяқтаған оқушыларды есептейді. Нәтиже жолдарында тапсырыстар саны берілген.",
    ordersStarted: "Басталған тапсырыстар",
    ordersSucceeded: "Аяқталған тапсырыстар",
    ordersFailed: "Сәтсіз тапсырыстар",
    ordersCancelled: "Күші жойылған тапсырыстар",
    referrals: "Шақыру воронкасы",
    referralDefinition:
      "Шақырылған қатысушы расталған сабақтан кейін есепке алынады. Үлес осы кезеңде тіркелген шақырылған қатысушылар негізінде есептеледі.",
    cohortSize: "Кезеңдегі оқушылар саны {count}",
    returned: "{eligible} қатысушының {returned}-і оралды",
    processing: "Өңдеу комиссиясы ({rate})",
    variableCosts: "Басқа болжамды айнымалы шығындар",
    contribution: "Болжамды маржиналдық табыс",
    contributionRate: "Болжамды маржиналдық табыс үлесі",
    scenarioCaveat:
      "Болжамда жалпы толтырудан өңдеу комиссиясы мен айнымалы шығындар алынады. Тұрақты шығындар, қайтарымдар және салықтар есепке алынбайды. Барлық сома мысал ретінде берілген.",
    experiments: "Пилоттық зерттеулер",
    matchExperiment:
      "Сәйкестендіру лайықты серіктесті жылдам табуға көмектесе ме?",
    matchProtocol:
      "Бір каталогта бағытталған сәйкестендіру мен қарапайым іздеуді салыстырыңыз. Лайықты серіктесті табуға кеткен уақыт пен қабылданған ұсыныстарды өлшеңіз. Сәйкес емес нәтижелер мен шағымдарды бақылаңыз.",
    trustExperiment:
      "Кепілдер сенім мен аяқталған алмасулар үлесін арттыра ма?",
    trustProtocol:
      "Тұжырымдамалық сынақта түсінікті кепіл нұсқаларын салыстырыңыз. Алмасуды аяқтау ниеті мен сенімді өлшеңіз. Ұсыныстардың қабылдануын, бұғатталған монеталар мен дауларды бақылаңыз.",
    syntheticEvents: "Синтетикалық оқиға мысалдары",
    eventScope:
      "Таңдалған деректегі соңғы 100 оқиғаны атауы, келісім немесе сабақ идентификаторы бойынша іздеңіз.",
    agreementReference: "Келісім",
    lessonReference: "Сабақ",
    moreEvents: "Қосымша оқиғаларды көрсету",
  },
} as const;

export type AnalyticsKey = keyof typeof analyticsCopy.en;
