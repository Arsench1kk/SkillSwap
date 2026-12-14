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
  noDatesThisMonth: [
    "No dates with available time in this month.",
    "В этом месяце нет дней со свободным временем.",
    "Бұл айда бос уақыты бар күндер жоқ.",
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
