# Part II · The Learning Experience

Accepted Part I.1 checkpoint: `f70f38c0a770575d959c1d232ef02be911f3984e`. The review candidate is the head of [Draft PR #99](https://github.com/Arsench1kk/SkillSwap/pull/99). E11 stays open.

| Phase | Product path |
| --- | --- |
| L01 | Exchange Details uses the real agreement, confirmed lessons, and settlement to present the pair, next action, and guarantees. |
| L02 | Sessions provides Agenda, Day, Week and Month using the participant’s existing lessons. Almaty is the schedule timezone. Historical dates remain selectable. |
| L03 | The existing room URL opens preparation, active work, or recap based on the server lesson state. Focus Mode and the Plan, Board, Notes, Resources and Companion tabs work in place. |
| L04 | The shared board is keyed to the specific authorized lesson. Periodic reads synchronise saved edits. Each mutation compares object revisions so conflicting edits do not overwrite another participant’s changes. Confirmed boards are read only. |
| L05 | The private lesson book supports generation from lesson context, stage editing and completion, and explicit preview of practice on the shared board. Stage completion is separate from the agreement confirmation. |
| L06 | Personal Library collects the member’s notes, links, plans, saved Companion explanations, eligible boards and confirmed lessons. Removing an explanation never deletes the board. |
| L07 | Companion accepts the submitted learning question and optional lesson skill and phase. It never receives partner notes or private messages. Board insertions require preview and explicit confirmation. |
| L08 | The room, calendar, library and exchange links refer to the same persisted lesson. Main mobile navigation keeps its five entries. |

Apply migration 0025 in an isolated course database. Run automated browser and API checks with `SKILLSWAP_AI_MODE=demo`. Meeting functionality is explicitly simulated. The board uses short polling and version conflicts suitable for two participants. Private notebook writes use per-notebook revisions. There is no remote image upload or live video.

## Deferred paid smoke checks

With separate owner authorisation, use the server-side DeepSeek key and three requests on a dedicated demo database.

1. Generate a private Figma Learning Plan from a scheduled lesson. Verify source, skill context, validated stage content, and visibility to its owner.
2. Ask Companion for a preparation checklist for that lesson. Verify source, useful structured content and that disabling context omits skill and phase derived from the lesson.
3. Ask Companion for a flowchart. Verify the preview renders valid educational objects, inserts only with confirmation and remains visible to the second lesson participant.

Demo responses and provider fallback do not replace these checks.
