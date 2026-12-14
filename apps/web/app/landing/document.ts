import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Locale } from "@/src/i18n/config";
import type { Translator } from "@/src/i18n/translate";
import { landingCopy } from "./copy";

const questions = [
  ["demoLandingFaqMatch", "demoLandingFaqMatchAnswer"],
  ["demoLandingFaqMissed", "demoLandingFaqMissedAnswer"],
] as const;

const htmlEscapes: Record<string, string> = {
  "&": "&amp;",
  '"': "&quot;",
  "<": "&lt;",
  ">": "&gt;",
  "'": "&#39;",
};

function escape(value: string) {
  return value.replace(/[&<>"']/g, (character) => htmlEscapes[character]);
}

export async function landingDocument(
  locale: Locale,
  t: Translator,
  signedIn: boolean,
) {
  const approved = await readFile(
    join(process.cwd(), "public/landing/index.html"),
    "utf8",
  );
  const copy = landingCopy(locale);
  const strings: Readonly<Record<string, string>> = {
    ...Object.fromEntries(
      Object.entries(copy).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    ),
    coinOpeningLabel: copy.pages.available[0],
    coinOpeningTitle: copy.pages.available[1],
    coinOpeningText: copy.pages.available[2],
  };
  const primary = `<a class="primary" href="${signedIn ? "/demo" : "/signup?entry=demo"}" data-landing-primary>${escape(copy.primary)}</a>`;
  const browse = signedIn
    ? ""
    : `<a class="text-link" href="/demo?view=explore">${escape(copy.browse)}</a>`;
  const access = `<div class="product-access">${primary}${browse}</div>`;
  const account = signedIn
    ? ""
    : `<div class="product-header"><a class="text-link" href="/login?entry=demo">${escape(t("onboardingLogIn"))}</a></div>`;
  const faq = [
    ...questions.map(([question, answer]) => [t(question), t(answer)]),
    [copy.faqMoney, copy.faqMoneyAnswer],
  ];
  const support = `<section id="questions" class="wrap product-support" aria-labelledby="product-help">
    <h2 id="product-help">${escape(copy.faqTitle)}</h2>
    ${faq.map(([question, answer]) => `<details><summary>${escape(question)}</summary><p>${escape(answer)}</p></details>`).join("")}
    <p><a class="text-link" href="/request">${escape(copy.requestHelp)}</a></p>
  </section>`;

  // The visual handoff stays static. Both server-rendered copy and scripted
  // chapter transitions use this request's locale.
  const runtime = JSON.stringify({ ...strings, pages: copy.pages }).replaceAll(
    "<",
    "\\u003c",
  );
  return approved
    .replace('<html lang="en">', `<html lang="${locale}">`)
    .replace("<head>", '<head><base href="/landing/">')
    .replace(/<title>[^<]+<\/title>/, "<title>SkillSwap</title>")
    .replace(
      /(<meta name="description" content=")[^"]*"/,
      (_match, start: string) => start + escape(copy.description) + '"',
    )
    .replace(
      "</head>",
      '<link rel="stylesheet" href="/landing-entry.css"></head>',
    )
    .replaceAll('href="#', 'href="/#')
    .replace(
      /(<a\s+)href="\/#start"(\s+data-copy="navStart")/,
      '$1href="/demo?view=explore"$2',
    )
    .replace("</nav></header>", `</nav>${account}</header>`)
    .replace(
      /<a class="primary" href="\/#exchange" data-copy="(?:heroCta|closeCta)">[^<]+<\/a>/g,
      () => access,
    )
    .replace("</section></main><footer", `</section>${support}</main><footer`)
    .replace(
      /(<([a-z][a-z0-9]*)\b[^<>]*?\sdata-copy="([^"]+)"[^<>]*>)[^<]*(<\/\2>)/gi,
      (match, open: string, _tag: string, key: string, close: string) =>
        strings[key] ? open + escape(strings[key]) + close : match,
    )
    .replace(
      /aria-label="(Main navigation|Pause animation|Illustrative match|Lesson confirmations|Illustrative SkillCoin balances|Exchange stages)"/g,
      (match, label: string) => {
        const labels: Record<string, string> = {
          "Main navigation": copy.navigation,
          "Pause animation": copy.pause,
          "Illustrative match": copy.matchLabel,
          "Lesson confirmations": copy.coinLessonsLabel,
          "Illustrative SkillCoin balances": copy.coinBalancesLabel,
          "Exchange stages": copy.coinStagesLabel,
        };
        return labels[label] ? `aria-label="${escape(labels[label])}"` : match;
      },
    )
    .replace(
      '<script src="content.js"></script>',
      () => `<script>window.SkillSwapLandingContent = ${runtime};</script>`,
    );
}
