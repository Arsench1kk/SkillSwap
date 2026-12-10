import type { MessageKey } from "@/messages/en";
import { useLanguage } from "@/src/i18n/provider";

const copy = {
  agreeCancelEffect: [
    "Confirming cancels the lessons and releases the reserved SkillCoins.",
    "После подтверждения занятия отменятся, а внесённые монеты вернутся.",
    "Растағаннан кейін сабақтар тоқтатылып, резервтегі монеталар қайтарылады.",
  ],
  inboxAll: ["All", "Все", "Барлығы"],
  inboxReply: ["Your turn", "Мой ответ", "Менің кезегім"],
  inboxWait: ["Waiting", "Жду партнёра", "Серіктесті күтемін"],
  inboxPartner: [
    "Waiting for partner",
    "Ответит партнёр",
    "Серіктес жауап береді",
  ],
  inboxMine: ["Your response needed", "Нужен ваш ответ", "Жауабыңыз қажет"],
  inboxCancel: [
    "Confirm cancellation",
    "Партнёр просит отмену",
    "Серіктес бас тартуды сұрады",
  ],
  inboxCancelWait: [
    "Cancellation requested",
    "Ждём подтверждения отмены",
    "Бас тартуды растау күтілуде",
  ],
  agreeNew: [
    "Accept new times",
    "Принять новое время",
    "Жаңа уақытты қабылдау",
  ],
  agreeSchedule: [
    "New lesson times",
    "Новое время занятий",
    "Сабақтың жаңа уақыты",
  ],
  agreeHeld: [
    "The existing reserve stays in place. Accepting adds no new hold.",
    "При принятии нового времени дополнительного резерва нет.",
    "Жаңа уақытты қабылдағанда қосымша резерв қажет емес.",
  ],
  agreeReturn: [
    "Both guarantees return after both lessons are confirmed.",
    "Гарантии вернутся после подтверждения обоих занятий.",
    "Екі сабақ расталған соң кепілдіктер қайтарылады.",
  ],
  agreeBoth: [
    "Guarantee held per participant",
    "Гарантия каждого в резерве",
    "Әр қатысушының кепілдігі резервте",
  ],
  agreeMissing: ["Unavailable", "Нет данных", "Дерек жоқ"],
  agreeTerms: [
    "More about the terms",
    "Подробнее об условиях",
    "Шарттар туралы толығырақ",
  ],
  agreeHistory: ["Exchange history", "История обмена", "Алмасу тарихы"],
  agreeEmpty: [
    "No activity recorded yet.",
    "Событий пока нет.",
    "Оқиғалар әлі тіркелмеген.",
  ],
  agreeOther: ["Other actions", "Другие действия", "Басқа әрекеттер"],
  agreeMessage: ["Message partner", "Написать партнёру", "Серіктеске жазу"],

  demoScheduleOverlap: [
    "Usually available together",
    "Общая доступность",
    "Ортақ бос уақыт",
  ],
  demoScheduleSelect: [
    "Choose a shared opening",
    "Выберите общее окно",
    "Ортақ бос уақытты таңдаңыз",
  ],

  offerEditTime: ["Edit time", "Выбрать время", "Уақытты таңдау"],
  offerApply: ["Apply", "Применить", "Қолдану"],
  offerSummary: ["Agreement summary", "Условия соглашения", "Келісім шарттары"],
  demoScheduleDay: ["Choose a day", "Выберите день", "Күнді таңдаңыз"],
  demoScheduleTime: [
    "Suggested times",
    "Предложенное время",
    "Ұсынылған уақыт",
  ],
  demoSchedulePreviousMonth: [
    "Previous month",
    "Предыдущий месяц",
    "Алдыңғы ай",
  ],
  demoScheduleNextMonth: ["Next month", "Следующий месяц", "Келесі ай"],
  demoScheduleHour: ["Hour", "Часы", "Сағат"],
  demoScheduleMinute: ["Minute", "Минуты", "Минут"],
  demoScheduleEmptyDay: [
    "No suggested times on this day.",
    "На этот день нет предложенных слотов.",
    "Бұл күнге ұсынылған уақыт жоқ.",
  ],
  demoScheduleNoOverlap: [
    "No shared opening is listed in the next two weeks. You can propose an exception for your partner to review.",
    "На ближайшие две недели нет общих окон. Можно предложить партнёру исключение.",
    "Келесі екі аптада ортақ бос уақыт көрсетілмеген. Серіктеске ерекше уақыт ұсына аласыз.",
  ],
  demoScheduleException: [
    "Propose these times as an exception if they are outside our usual hours",
    "Предложить это время как исключение, если оно вне обычной доступности",
    "Бұл уақыт әдеттегі кестеге сай келмесе, оны ерекше уақыт ретінде ұсыну",
  ],
  demoScheduleExceptionHint: [
    "Your partner must explicitly agree to an exception before coins are reserved.",
    "Монеты резервируются только после явного согласия партнёра на исключение.",
    "Монеталар серіктес ерекше уақытқа нақты келіскеннен кейін ғана сақталады.",
  ],
  demoScheduleExceptionBadge: [
    "Outside usual hours",
    "Вне обычной доступности",
    "Әдеттегі кестеден тыс",
  ],
  demoScheduleAcceptException: [
    "I agree to the lesson time outside our usual hours",
    "Я согласен на занятие вне обычной доступности",
    "Әдеттегі кестеден тыс сабақ уақытына келісемін",
  ],
  demoScheduleOutsideError: [
    "A lesson falls outside the shared schedule. Choose a shared opening or explicitly propose an exception.",
    "Занятие выходит за пределы общей доступности. Выберите общее окно или явно предложите исключение.",
    "Сабақ ортақ кестеге сай келмейді. Ортақ бос уақытты таңдаңыз немесе ерекше уақытты нақты ұсыныңыз.",
  ],
  demoScheduleConfirmationError: [
    "Agree to the exception before accepting this offer.",
    "Прежде чем принять предложение, подтвердите согласие на исключение.",
    "Ұсынысты қабылдамас бұрын ерекше уақытқа келісіміңізді растаңыз.",
  ],
  demoExchangeYourSide: ["You", "Вы", "Сіз"],
  demoExchangePartnerSide: ["Partner", "Партнёр", "Серіктес"],
  demoExchangeNext: ["Next step", "Следующий шаг", "Келесі қадам"],
  demoExchangeNextMeet: [
    "Open the next lesson for its plan and confirmation.",
    "Откройте следующее занятие, чтобы посмотреть план и подтвердить выполнение.",
    "Жоспарды көру және орындалуын растау үшін келесі сабақты ашыңыз.",
  ],
  demoExchangeActivity: [
    "Agreement activity",
    "История соглашения",
    "Келісім тарихы",
  ],
  demoExchangeRevised: [
    "New times proposed",
    "Предложено новое время",
    "Жаңа уақыт ұсынылды",
  ],
  demoExchangeAccepted: [
    "Offer accepted",
    "Предложение принято",
    "Ұсыныс қабылданды",
  ],
  demoExchangeSent: [
    "Offer sent",
    "Предложение отправлено",
    "Ұсыныс жіберілді",
  ],
  demoExchangeVerifiedNoShow: [
    "Verified no-show",
    "Подтверждённая неявка",
    "Сабаққа келмеу расталды",
  ],
  demoExchangeRecordNoShow: [
    "Mark a missed lesson if verified",
    "Отметить занятие при подтверждённой неявке",
    "Келмегені расталса, сабақты белгілеу",
  ],
  demoExchangeNoVerifiedNoShow: [
    "No verified no-show",
    "Без отметки о неявке",
    "Келмеу расталмады",
  ],
  demoExchangeResult: [
    "What happened to your coins",
    "Что произошло с вашими монетами",
    "Монеталарыңыз қалай өзгерді",
  ],
  demoExchangeReturned: [
    "Returned from reserve",
    "Возвращено из резерва",
    "Резервтен қайтарылды",
  ],
  demoExchangeBonus: ["Exchange bonus", "Бонус за обмен", "Алмасу бонусы"],
  demoExchangeTransferIn: ["Received", "Получено", "Алынды"],
  demoExchangeTransferOut: ["Transferred", "Переведено", "Аударылды"],
  demoExchangeAfterReport: [
    "If there is a dispute, a demo reviewer decides whether to refund the coins or compensate a partner.",
    "При споре проверяющий решает, вернуть ли монеты или компенсировать их партнёру.",
    "Дау туындаса, тексеруші монеталарды қайтару немесе серіктеске өтемақы төлеу туралы шешім қабылдайды.",
  ],
} as const;

export type ExchangeCopyKey = keyof typeof copy;
export type ExchangeMessageKey = MessageKey | ExchangeCopyKey;

export function useExchangeCopy() {
  const { language, translate } = useLanguage();
  const index = language === "ru" ? 1 : language === "kk" ? 2 : 0;
  return (key: ExchangeMessageKey) =>
    Object.hasOwn(copy, key)
      ? copy[key as ExchangeCopyKey][index]
      : translate(key as MessageKey);
}
