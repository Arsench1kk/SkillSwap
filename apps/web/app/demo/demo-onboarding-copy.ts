import type { MessageKey } from "@/messages/en";
import { useLanguage } from "@/src/i18n/provider";

// D3-02 onboarding copy, EN/RU/KK. Same pattern as demo-exchange-copy.ts;
// D6 reviews RU/KK and may move these keys into the shared catalogs.
const copy = {
  demoProfileWindowRequired: [
    "Add both a start and an end time.",
    "Укажите время начала и окончания.",
    "Басталу және аяқталу уақытын көрсетіңіз.",
  ],
  demoProfileRequiredMark: ["Required", "Обязательно", "Міндетті"],
  demoProfileRequiredNote: [
    "Fields marked Required are needed to continue. Everything else is optional.",
    "Поля с отметкой «Обязательно» нужны, чтобы продолжить. Остальное — по желанию.",
    "«Міндетті» деп белгіленген өрістерді толтырмай жалғастыру мүмкін емес. Қалғаны — қалауыңыз бойынша.",
  ],
  demoProfileOptionalDetails: [
    "Optional details",
    "Необязательные сведения",
    "Қосымша мәліметтер",
  ],
  demoProfileFinishHint: [
    "After saving, Home shows your learning goals.",
    "После сохранения на главной появятся ваши цели обучения.",
    "Сақтағаннан кейін басты бетте оқу мақсаттарыңыз көрсетіледі.",
  ],
} as const;

export type OnboardingCopyKey = keyof typeof copy;
export type OnboardingMessageKey = MessageKey | OnboardingCopyKey;

export function useOnboardingCopy() {
  const { language, translate } = useLanguage();
  const index = language === "ru" ? 1 : language === "kk" ? 2 : 0;
  return (key: OnboardingMessageKey) =>
    Object.hasOwn(copy, key)
      ? copy[key as OnboardingCopyKey][index]
      : translate(key as MessageKey);
}
