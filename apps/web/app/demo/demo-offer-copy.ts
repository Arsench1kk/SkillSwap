import { useLanguage } from "@/src/i18n/provider";

const offerCopy = {
  subtitle: [
    "Agree on what you’ll learn together.",
    "Договоритесь, чему вы научитесь вместе.",
    "Бірге нені үйренетініңізді келісіңіз.",
  ],
  participants: ["Participants", "Участники", "Қатысушылар"],
  schedule: ["Schedule", "Расписание", "Кесте"],
  terms: ["Format & goal", "Формат и цель", "Формат пен мақсат"],
  coins: ["SkillCoins", "SkillCoins", "SkillCoins"],
  review: ["Review", "Проверка", "Тексеру"],
  steps: ["Offer steps", "Этапы предложения", "Ұсыныс кезеңдері"],
  next: ["Continue", "Продолжить", "Жалғастыру"],
  previous: ["Previous step", "Предыдущий этап", "Алдыңғы кезең"],
  mutual: [
    "You each teach one lesson.",
    "Каждый проводит по одному уроку.",
    "Әрқайсыңыз бір сабақ өткізесіз.",
  ],
  individual: [
    "Your partner teaches one lesson.",
    "Партнёр проводит один урок.",
    "Серіктесіңіз бір сабақ өткізеді.",
  ],
  goalHint: [
    "Describe what you want to be able to do after the lesson.",
    "Опишите, что хотите уметь после занятия.",
    "Сабақтан кейін не істей алғыңыз келетінін сипаттаңыз.",
  ],
  goalHelper: ["Suggest a clearer goal", "Уточнить цель", "Мақсатты нақтылау"],
  applyGoal: ["Use this goal", "Использовать цель", "Осы мақсатты пайдалану"],
  goalHelperLocal: [
    "Local suggestion",
    "Локальная подсказка",
    "Жергілікті ұсыныс",
  ],
  goalHelperPending: [
    "Preparing a suggestion…",
    "Готовим подсказку…",
    "Ұсыныс дайындалуда…",
  ],
  goalHelperError: [
    "Could not suggest a goal. You can keep writing your own.",
    "Не удалось предложить цель. Продолжите заполнять её сами.",
    "Мақсат ұсыну мүмкін болмады. Өз мақсатыңызды жаза беріңіз.",
  ],
  goalHelperOutcome: [
    "By the end of the lesson, I can complete a small {skill} exercise on my own and explain how I checked it.",
    "К концу занятия я смогу самостоятельно выполнить небольшое задание по {skill} и объяснить, как проверил результат.",
    "Сабақ соңында {skill} бойынша шағын тапсырманы өзім орындап, нәтижені қалай тексергенімді түсіндіре аламын.",
  ],
  chooseDate: ["Choose date", "Выбрать дату", "Күнді таңдау"],
  chooseTime: ["Choose time", "Выбрать время", "Уақытты таңдау"],
  close: ["Close calendar", "Закрыть календарь", "Күнтізбені жабу"],
  today: ["Today", "Сегодня", "Бүгін"],
  time: ["Available times", "Доступное время", "Қолжетімді уақыт"],
  datesWithTimes: [
    "Dates with available time",
    "Дни со свободным временем",
    "Бос уақыты бар күндер",
  ],
  timePlaceholder: [
    "Select a date to see times.",
    "Выберите дату, чтобы увидеть время.",
    "Уақытты көру үшін күнді таңдаңыз.",
  ],
  noTimes: [
    "There are no available times on this date.",
    "На эту дату нет доступного времени.",
    "Бұл күні қолжетімді уақыт жоқ.",
  ],
  noSharedSlots: [
    "You have no shared free time in the next 14 days.",
    "У вас пока нет общего свободного времени на ближайшие 14 дней.",
    "Алдағы 14 күнде ортақ бос уақытыңыз жоқ.",
  ],
  noBookableSlots: [
    "There are no available times in the next 14 days, even outside your shared hours.",
    "На ближайшие 14 дней нет свободного времени даже с учётом исключений.",
    "Алдағы 14 күнде ортақ кестеден тыс та бос уақыт жоқ.",
  ],
  noSecondSlot: [
    "There’s no free time for the other lesson. Try changing the time you selected.",
    "Для другого занятия нет свободного времени. Попробуйте изменить выбранное время.",
    "Басқа сабаққа бос уақыт жоқ. Таңдалған уақытты өзгертіп көріңіз.",
  ],
  editProfile: ["Edit profile", "Редактировать профиль", "Профильді өңдеу"],
  backToSearch: ["Back to search", "Вернуться к поиску", "Іздеуге қайту"],
  missingLearningTime: [
    "Choose the date and time for the lesson you’ll attend.",
    "Выберите дату и время занятия, на котором вы учитесь.",
    "Өзіңіз қатысатын сабақтың күні мен уақытын таңдаңыз.",
  ],
  missingTeachingTime: [
    "Choose the date and time for the lesson you’ll teach.",
    "Выберите дату и время занятия, которое вы проводите.",
    "Өзіңіз өткізетін сабақтың күні мен уақытын таңдаңыз.",
  ],
  pastSlot: [
    "That time has already passed. Choose a new time.",
    "Это время уже прошло. Выберите новое время.",
    "Бұл уақыт өтіп кетті. Жаңа уақыт таңдаңыз.",
  ],
  outsideWindow: [
    "The lesson must end within the next 14 days. Choose an earlier time.",
    "Занятие должно закончиться в пределах ближайших 14 дней. Выберите время пораньше.",
    "Сабақ алдағы 14 күн ішінде аяқталуы керек. Ертерек уақытты таңдаңыз.",
  ],
  changedSlot: [
    "Availability has changed. Choose a new time for the highlighted lesson.",
    "Расписание изменилось. Выберите новое время для отмеченного занятия.",
    "Кесте өзгерді. Белгіленген сабаққа жаңа уақыт таңдаңыз.",
  ],
  refreshFailed: [
    "Couldn’t check availability. Try again.",
    "Не удалось проверить свободное время. Попробуйте ещё раз.",
    "Бос уақытты тексеру мүмкін болмады. Қайталап көріңіз.",
  ],
  exceptionTimes: [
    "Marked times are outside shared availability.",
    "Отмеченное время вне общей доступности.",
    "Белгіленген уақыт ортақ кестеден тыс.",
  ],
  shared: ["Shared availability", "Общая доступность", "Ортақ бос уақыт"],
  exception: [
    "Outside shared availability",
    "Вне общей доступности",
    "Ортақ кестеден тыс",
  ],
  goalValue: ["Learning goal", "Цель обучения", "Оқу мақсаты"],
  guaranteeTitle: [
    "Mutual guarantees",
    "Взаимные гарантии",
    "Өзара кепілдіктер",
  ],
  lessonTitle: ["Lesson reservation", "Резерв занятия", "Сабаққа резерв"],
  balance: ["Available now", "Доступно сейчас", "Қазір қолжетімді"],
  reservation: [
    "Reserved on acceptance",
    "Резерв при согласии",
    "Қабылдағанда резервтеледі",
  ],
  pairReserve: [
    "Both guarantees are reserved when your partner accepts.",
    "Обе гарантии резервируются, когда партнёр принимает предложение.",
    "Серіктесіңіз ұсынысты қабылдағанда екі кепілдік те резервтеледі.",
  ],
  reviewGuarantee: [
    "{amount} guarantee from each participant",
    "Гарантия каждого участника — {amount}",
    "Әр қатысушының кепілдігі — {amount}",
  ],
  reviewPrice: [
    "{amount} for the lesson",
    "{amount} за занятие",
    "Сабақ құны — {amount}",
  ],
  reviewSwapTerms: [
    "Reserved on acceptance and returned after both lessons are confirmed.",
    "Резервируется при согласии и возвращается после подтверждения обоих занятий.",
    "Ұсыныс қабылданғанда резервтеліп, екі сабақ та расталғаннан кейін қайтарылады.",
  ],
  reviewLessonTerms: [
    "Reserved on acceptance and paid to the teacher after you confirm the lesson.",
    "Резервируется при согласии. Преподаватель получит оплату после подтверждения занятия.",
    "Ұсыныс қабылданғанда резервтеліп, сабақты растағаннан кейін оқытушыға төленеді.",
  ],
  dateRange: [
    "Later dates fall outside the {days}-day booking window.",
    "Более поздние даты выходят за пределы срока бронирования ({days} дней).",
    "Кейінгі күндер {days} күндік брондау мерзімінен тыс.",
  ],
  afterReserve: [
    "Available after acceptance",
    "Доступно после согласия",
    "Қабылдағаннан кейін қолжетімді",
  ],
  return: [
    "Both guarantees return when both lessons are confirmed.",
    "Обе гарантии вернутся после подтверждения обоих занятий.",
    "Екі сабақ та расталғанда екі кепілдік те қайтарылады.",
  ],
  transfer: [
    "The teacher receives the reserve after you confirm the lesson.",
    "Преподаватель получит резерв после подтверждения занятия.",
    "Сабақты растағаннан кейін резервті оқытушы алады.",
  ],
  reward: [
    "A {bonus} SC completion bonus may apply if eligible.",
    "При выполнении условий начисляется бонус {bonus} SC.",
    "Талаптар орындалса, {bonus} SC бонусы беріледі.",
  ],
  waiting: [
    "Your partner can accept or suggest a different time.",
    "Партнёр сможет принять предложение или предложить другое время.",
    "Серіктес ұсынысты қабылдай алады немесе басқа уақыт ұсынады.",
  ],
} as const;

export function useOfferCopy() {
  const { language } = useLanguage();
  const index = language === "ru" ? 1 : language === "kk" ? 2 : 0;
  return (key: keyof typeof offerCopy) => offerCopy[key][index];
}
