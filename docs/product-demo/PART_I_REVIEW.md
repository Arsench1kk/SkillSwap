# Part I · Scope and implementation

Baseline [Draft PR #98](https://github.com/Arsench1kk/SkillSwap/pull/98), `6be4b638587b88c8b44638321bdd20ef5f5a5f7d`. Review branch `codex/skillswap-redesign-part-i`. Owner visual acceptance is pending. E11 is open.

| Screen | Design and behavior |
| --- | --- |
| S04 Home | Personalized greeting and five contexts from the agreement and wallet data. Open Pages and Circle of Trust show shared learning and confirmed commitments. The next lesson displays role, duration, partner and Kazakhstan time. |
| S05 Explore | Search, saved profiles, supported discipline filters and a responsive catalog. Authenticated proposals target an actual visible profile. Direct links retain filters. |
| S06 Public Profile | Discipline banner, participant portrait or initials, contextual skill fit, completed exchange count, approved skill marks and aggregate public scores. Safe HTTPS projects and banner choice are optional fields in the existing profile editor. Messages open only a thread accessible to the viewer. |
| S07 SkillSwap AI | Natural-language composer and examples. Moving koi reflect actual pending work and respect reduced motion. Ranked records come from the catalog. Clarifying text can apply schedule, format, level and supported specialization constraints. Provider result and fallback keep distinct labels. |
| S08 Create Exchange | Format and goal, schedule, SkillCoins, review. Back preserves the draft within the same composer visit. Available starts use both schedules and existing reservations. The desktop calendar is anchored and the mobile calendar opens in a bottom sheet. Existing authorization and acceptance enforce the final availability and balance. |

## Shared parts

- `demo-art`: `ArtPortrait`, `DisciplineBanner`, `DisciplineIcon`, `SkillChip`, `TrustCircle`, `ExchangeDirection` and `KoiMotion`.
- `DemoDatePicker`: date dialog and time choices using Kazakhstan time. `getDemoLessonOpenings` uses the same overlap and full lesson windows as the transaction. Existing counteroffers retain their current controls.
- Profile data uses the existing JSONB model. No migration. Public profile books or opens messages only through the existing agreement flow. Compact sidebar, guest navigation and reviewer permissions remain in place.
- Shell and course surfaces now share a neutral Pearl Flow base. Removed the E10.1 palette override and obsolete Home CSS. Success and error keep semantic colors. `/public/pearl` holds the existing koi and Satin Pearl assets.

## Verification and limits

Run the course suite in Demo Mode on an isolated PostgreSQL database. Live AI uses the existing DeepSeek adapter and previously saved Live AI evidence. No additional provider calls for this iteration. Portfolio accepts up to three public HTTPS links, without query or fragment. Only established approved skill/reputation data appears as evidence of achievement. Contacts, credentials and private reviews are outside that public view. Unknown natural-language refinements have no new inferred effect. Checkout and the meeting room are still simulations. Legacy counteroffer controls, the landing, and Product Analytics are outside this visual phase.

## Part I.1

- Home uses five persisted learning contexts, a two-participant Open Pages stage for an active exchange, and actual lesson confirmations for Circle of Trust.
- Explore uses eight distinct discipline illustrations. Recognisable Devicon marks have their original MIT notice in `public/pearl/skills`. Excel uses the spreadsheet pictogram.
- Public profiles show optional descriptions and related skills on project links, and milestones reflect qualifying sessions or exchanges. No credential or external project verification is implied.
- SkillSwap AI layers the approved landing koi atlas and pond in a smaller desktop and mobile scene. It keeps recent clarifications through profile back navigation. Only supported local constraints affect local ranking. Results label their actual source.
- Offer steps share the same active chapter as their panel. Animations respect reduced motion. One or two Satin Pearl assets identify the real SkillCoin agreement. Date and time display preserve Almaty time; Kazakh labels are deterministic across runtimes.
- The 14-day rule, wallet calculations, landing and reviewer access remain in the existing flows. Part II and E11 stay open.
