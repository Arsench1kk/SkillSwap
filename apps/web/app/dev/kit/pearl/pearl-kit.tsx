"use client";

import { useRef, useState } from "react";
import { Bell, Ellipsis } from "lucide-react";
import Link from "next/link";
import { LanguageSwitcher } from "@/components/language-switcher";
import {
  Avatar,
  PearlBadge,
  PearlButton,
  PearlDisclosure,
  SkillCoinMark,
} from "@/components/pearl/primitives";
import pearl from "@/components/pearl/pearl.module.css";
import { useTranslations } from "@/src/i18n/provider";
import css from "./pearl-kit.module.css";

export function PearlKit() {
  const t = useTranslations();
  const dialog = useRef<HTMLDialogElement>(null);
  const [feedback, setFeedback] = useState(false);

  return (
    <main className={`${pearl.scope} ${css.kit}`}>
      <header className={css.heading}>
        <div>
          <h1>{t("kitTitle")} · Pearl Flow</h1>
          <p>{t("kitIntro")}</p>
        </div>
        <LanguageSwitcher />
      </header>
      <section className={css.panel}>
        <h2>{t("kitButtons")}</h2>
        <div className={css.row}>
          <PearlButton onClick={() => setFeedback(true)}>
            {t("kitDefaultButton")}
          </PearlButton>
          <PearlButton
            variant="secondary"
            onClick={() => dialog.current?.showModal()}
          >
            {t("kitSecondaryButton")}
          </PearlButton>
          <PearlButton variant="quiet" onClick={() => setFeedback(false)}>
            {t("kitTextButton")}
          </PearlButton>
          <PearlButton disabled>{t("kitDisabledButton")}</PearlButton>
          <PearlButton busy>{t("loading")}</PearlButton>
          <PearlDisclosure
            label={t("demoSettingsAccount")}
            trigger={<Ellipsis size={20} aria-hidden="true" />}
          >
            <p>{t("demoSettingsAccount")}</p>
            <PearlButton
              variant="quiet"
              data-close-disclosure
              onClick={() => setFeedback(true)}
            >
              {t("kitDefaultButton")}
            </PearlButton>
          </PearlDisclosure>
        </div>
        {feedback && (
          <p role="status" className={css.feedback}>
            <Bell size={18} aria-hidden="true" /> {t("kitSuccessNotice")}
          </p>
        )}
      </section>
      <section className={css.panel}>
        <h2>{t("prototypeNavProfile")}</h2>
        <div className={css.row}>
          <PearlDisclosure
            label={t("demoSettingsAccount")}
            trigger={<Avatar name="Arsen Demo" portrait="arsen" />}
          >
            <p>Arsen Demo</p>
            <PearlButton variant="quiet" data-close-disclosure>
              {t("demoSettings")}
            </PearlButton>
          </PearlDisclosure>
          <Avatar
            name="Aisha Demo"
            label={t("kitStateDefault")}
            portrait="aisha"
          />
          <Avatar name="Demo Student" label={t("kitFieldLabel")} />
          <Avatar name="" loading label={t("loading")} />
        </div>
      </section>
      <section className={css.panel}>
        <h2>{t("kitInputs")}</h2>
        <label className={css.field}>
          {t("kitFieldLabel")}
          <input placeholder={t("kitFieldPlaceholder")} />
        </label>
        <label className={css.field}>
          {t("kitStateError")}
          <input aria-invalid="true" aria-describedby="pearl-field-error" />
        </label>
        <p id="pearl-field-error" className={css.error}>
          {t("kitFieldError")}
        </p>
      </section>
      <section className={css.panel}>
        <h2>{t("kitStatusActive")}</h2>
        <div className={css.row}>
          <PearlBadge>{t("kitStateDefault")}</PearlBadge>
          <PearlBadge tone="success">{t("kitSuccessNotice")}</PearlBadge>
          <PearlBadge tone="warning">{t("kitStatusWarning")}</PearlBadge>
          <PearlBadge tone="danger">{t("kitStateError")}</PearlBadge>
        </div>
        <details className={css.details}>
          <summary>{t("loading")}</summary>
          <div className={css.skeleton} aria-hidden="true" />
        </details>
        <details className={css.details}>
          <summary>{t("demoTrustEmpty")}</summary>
          <p>{t("demoTrustEmpty")}</p>
        </details>
        <details className={css.details}>
          <summary>{t("kitStateError")}</summary>
          <p>{t("kitErrorNoticeText")}</p>
          <PearlButton
            variant="secondary"
            onClick={(event) => {
              const details = event.currentTarget.closest("details");
              if (details) details.open = false;
            }}
          >
            {t("prototypeRetry")}
          </PearlButton>
        </details>
      </section>
      <section className={css.panel}>
        <h2>{t("demoWalletTitle")}</h2>
        <div className={css.row}>
          <SkillCoinMark size={16} />
          <SkillCoinMark size={20} />
          <SkillCoinMark size={24} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pearl/satin-pearl.webp" width={88} height={88} alt="" />
        </div>
      </section>
      <Link href="/dev/kit">{t("kitTitle")}</Link>
      <dialog
        ref={dialog}
        className={css.dialog}
        aria-labelledby="pearl-kit-dialog"
      >
        <h2 id="pearl-kit-dialog">{t("kitNotice")}</h2>
        <p>{t("kitNoticeText")}</p>
        <form method="dialog">
          <PearlButton type="submit">{t("kitDefaultButton")}</PearlButton>
        </form>
      </dialog>
    </main>
  );
}
