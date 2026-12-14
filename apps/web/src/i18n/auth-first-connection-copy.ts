import type { Locale } from "@/src/i18n/config";

type AuthCopy = {
  firstConnection: string;
  learn: string;
  share: string;
  together: string;
  verified: string;
  verifiedDetail: string;
  verifiedContinue: string;
  alreadyVerified: string;
  alreadyVerifiedDetail: string;
  expired: string;
  expiredDetail: string;
  invalid: string;
  invalidDetail: string;
  requestVerification: string;
  genericResend: string;
  tryLater: string;
  expiryVerify: string;
  expiryReset: string;
  copyLink: string;
};

const strings: Record<Locale, AuthCopy> = {
  en: {
    firstConnection: "First connection",
    learn: "What you know.",
    share: "What you’ll discover.",
    together: "Knowledge grows together.",
    verified: "Email confirmed",
    verifiedDetail:
      "Your SkillSwap account is ready. Continue to your workspace.",
    verifiedContinue: "Continue to SkillSwap",
    alreadyVerified: "Sign in to continue",
    alreadyVerifiedDetail:
      "If you’ve already confirmed your email, sign in with your password. You can also request a new link.",
    expired: "This verification link has expired",
    expiredDetail: "Request a new email to confirm your account.",
    invalid: "This verification link is unavailable",
    invalidDetail:
      "Ask for a new link, or sign in if you’ve already confirmed your email.",
    requestVerification: "Get a verification link",
    genericResend: "If this address needs verification, a link is on its way.",
    tryLater: "Too many requests. Wait a minute, then try again.",
    expiryVerify: "This link expires in 1 hour.",
    expiryReset: "This link expires in 1 hour and can be used once.",
    copyLink: "If the button doesn’t open, copy this link:",
  },
  ru: {
    firstConnection: "Знакомство",
    learn: "Чем вы делитесь.",
    share: "Что вам предстоит открыть.",
    together: "Знания растут вместе.",
    verified: "Почта подтверждена",
    verifiedDetail:
      "Ваш аккаунт SkillSwap готов. Перейдите в рабочее пространство.",
    verifiedContinue: "Перейти в SkillSwap",
    alreadyVerified: "Войдите, чтобы продолжить",
    alreadyVerifiedDetail:
      "Если вы уже подтвердили почту, войдите с паролем. Можно также запросить новую ссылку.",
    expired: "Срок ссылки истёк",
    expiredDetail: "Запросите новое письмо, чтобы подтвердить аккаунт.",
    invalid: "Ссылка для подтверждения недоступна",
    invalidDetail:
      "Запросите новую ссылку или войдите, если уже подтвердили почту.",
    requestVerification: "Получить ссылку для подтверждения",
    genericResend: "Если адрес требует подтверждения, мы отправим ссылку.",
    tryLater: "Слишком много запросов. Подождите минуту и попробуйте снова.",
    expiryVerify: "Ссылка действует 1 час.",
    expiryReset: "Ссылка действует 1 час. Её можно использовать один раз.",
    copyLink: "Если кнопка не открывается, скопируйте эту ссылку:",
  },
  kk: {
    firstConnection: "Алғашқы танысу",
    learn: "Білетініңіз.",
    share: "Алда ашатыныңыз.",
    together: "Білім бірге өседі.",
    verified: "Электрондық пошта расталды",
    verifiedDetail: "SkillSwap тіркелгіңіз дайын. Жұмыс кеңістігіне өтіңіз.",
    verifiedContinue: "SkillSwap-қа өту",
    alreadyVerified: "Жалғастыру үшін кіріңіз",
    alreadyVerifiedDetail:
      "Поштаңызды растаған болсаңыз, құпиясөзбен кіріңіз. Жаңа сілтеме де сұрата аласыз.",
    expired: "Растау сілтемесінің мерзімі өтті",
    expiredDetail: "Тіркелгіңізді растау үшін жаңа хат сұратыңыз.",
    invalid: "Растау сілтемесі қолжетімсіз",
    invalidDetail:
      "Жаңа сілтеме сұратыңыз немесе поштаңызды растаған болсаңыз, кіріңіз.",
    requestVerification: "Растау сілтемесін алу",
    genericResend: "Бұл мекенжайды растау қажет болса, сілтеме жіберіледі.",
    tryLater: "Сұрау тым көп. Бір минут күтіп, қайта көріңіз.",
    expiryVerify: "Сілтеме 1 сағат жарамды.",
    expiryReset: "Сілтеме 1 сағат жарамды және бір рет қолданылады.",
    copyLink: "Батырма ашылмаса, осы сілтемені көшіріңіз:",
  },
};
export const authFirstConnectionCopy = strings;
