import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { demoPolishCopy } from "../demo-polish-copy";
import type { MessageKey } from "@/messages/en";
import { type Locale } from "@/src/i18n/config";
import type { Translator } from "@/src/i18n/translate";

const questions = [
  ["demoLandingFaqMatch", "demoLandingFaqMatchAnswer"],
  ["demoLandingFaqMissed", "demoLandingFaqMissedAnswer"],
  ["demoLandingFaqMoney", "demoLandingFaqMoneyAnswer"],
] as const satisfies readonly (readonly [MessageKey, MessageKey])[];

const htmlEscapes: Record<string, string> = {
  "&": "&amp;",
  '"': "&quot;",
  "<": "&lt;",
  ">": "&gt;",
  "'": "&#39;",
};

function escape(value: string) {
  return value.replace(
    /[&"<>'\u0000]/g,
    (character) => htmlEscapes[character] ?? "",
  );
}

function replaceCopy(document: string, name: string, value: string) {
  return document.replace(
    new RegExp(
      `(<[a-z][^<>]*?) data-copy="${name}"([^<>]*>)[^<]*(</[a-z0-9]+>)`,
      "i",
    ),
    (_match, lead: string, rest: string, close: string) =>
      lead + rest + escape(value) + close,
  );
}

export async function landingDocument(locale: Locale, t: Translator) {
  // This file mirrors the accepted standalone handoff. Adapt only the public
  // entry, leaving scene CSS, model URLs and the document lifecycle isolated.
  const approved = await readFile(
    join(process.cwd(), "public/landing/index.html"),
    "utf8",
  );
  const copy = demoPolishCopy[locale];
  const language = `<form class="language-switcher" role="group" aria-label="${escape(t("languageLabel"))}" method="post" action="/api/locale">
    <input type="hidden" name="next" value="/">
    ${(["en", "ru", "kk"] as const).map((option) => `<button type="submit" name="locale" value="${option}" lang="${option}" aria-pressed="${option === locale}">${option.toUpperCase()}</button>`).join("")}
  </form>`;
  const destination = `<div class="product-access">
    <a class="primary" href="/signup?entry=demo">${escape(t("onboardingCreateAccount"))}</a>
    <a class="text-link" href="/demo?view=launch">${escape(t("demoLaunchTitle"))}</a>
  </div>`;
  const support = `<section id="questions" class="wrap product-support" aria-labelledby="product-help">
    <h2 id="product-help">${escape(t("demoLandingFaq"))}</h2>
    ${questions.map(([question, answer]) => `<details><summary>${escape(t(question))}</summary><p>${escape(t(answer))}</p></details>`).join("")}
    <p><a class="text-link" href="/request">${escape(t("demoLandingPilotRequest"))}</a></p>
  </section>`;
  let page = approved
    .replace('<html lang="en">', `<html lang="${locale}">`)
    .replace("<head>", '<head><base href="/landing/">')
    .replace(/<title>[^<]+<\/title>/, "<title>SkillSwap</title>")
    .replace(
      "</head>",
      '<link rel="stylesheet" href="/landing-entry.css"></head>',
    )
    .replaceAll('href="#', 'href="/#')
    .replace(
      '<section class="formats-section',
      '<section id="formats" class="formats-section',
    )
    .replace(
      '<div class="story"><div class="wrap"><ol class="steps">',
      '<div id="process" class="story"><div class="wrap"><ol class="steps">',
    )
    .replace(
      "</nav></header>",
      `</nav><div class="product-header">${language}
      <a class="text-link" href="/login?entry=demo">${escape(t("onboardingLogIn"))}</a></div></header>`,
    )
    .replace(
      /<a class="primary" href="\/#exchange" data-copy="heroCta">[^<]+<\/a>/,
      `<a class="primary" href="/demo">${escape(t("demoLandingTry"))}</a>`,
    )
    .replace(
      /<a class="primary" href="\/#exchange" data-copy="closeCta">[^<]+<\/a>/,
      "",
    )
    .replace("</section></main><footer", `</section>${support}</main><footer`)
    .replace(
      '<div class="closing-actions">',
      `<div class="closing-actions">${destination}`,
    );
  // The approved story narration is in English. Only existing, reviewed
  // translations are used for the application entry and public navigation.
  for (const [name, value] of Object.entries({
    skip: t("demoLandingSkip"),
    navHow: copy.process,
    navStart: t("demoWorkspaceExplore"),
    heroTeach: t("demoLandingHeadlineTeach"),
    heroLearn: t("demoLandingHeadlineLearn"),
    ...(locale === "en" ? {} : { heroLead: t("demoLandingLead") }),
    ...(locale === "en" ? {} : { formatsTitle: t("demoLandingFormats") }),
  })) {
    page = replaceCopy(page, name, value);
  }
  return page;
}
