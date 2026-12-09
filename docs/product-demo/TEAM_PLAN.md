# SkillSwap 2.0 · командный план

## Продукт и функциональная база

SkillSwap — одна учётная запись для обучения и преподавания. Участники находят друг друга через каталог, собственный поиск или AI Match, согласуют взаимный SWAP из двух занятий либо односторонний LESSON и подтверждают результат. SkillCoins используются как гарантия и внутренняя учётная единица. Гарантии возвращаются после двух подтверждений, награды учитываются отдельно. Пополнение и учебная комната в course demo симулированы. Аналитика различает историю синтетических данных, текущий прогон и прогноз.

База команды — `codex/product-demo` @ `df98d2ed422ff5d813a0b0687e29aacee782c23f`, опубликована как [Draft PR #58](https://github.com/Arsench1kk/SkillSwap/pull/58). E10.1 сохраняет Better Auth, профиль и onboarding, каталог и сохранённые профили, AI Match с детерминированным Demo Mode, согласования и расписание, SWAP/LESSON, учебную комнату, сообщения, уведомления, отзывы, кошелёк, награды, рефералы, reviewer-процессы и аналитику. [Фактические ограничения E10.1](E10.1_GAP_CLOSURE.md) · [Архитектура](ARCHITECTURE.md).

Визуальный результат E10.1 не принят. Это основание для полноценного UX/UI-редизайна при сохранении текущих сценариев, доступа, данных, провайдерного режима и экономики. E11 остаётся открытым до приёмки владельцем. Автономный лендинг и предварительное направление Open Pages + Satin Pearl переданы в [Draft PR #59](https://github.com/Arsench1kk/SkillSwap/pull/59). The Promise и Clear Exchange остаются кандидатами, финальный motion ещё не выбран.

## Ворота разработки

1. **Зафиксировано — baseline и автономный бренд.** E10.1 доступен на course-ветке, лендинг рассматривается отдельно. Агенты могут изучать интерфейс, собирать сценарии, сравнивать референсы, писать критерии и готовить макеты.
2. **Требует решения владельца — дизайн-система и App Shell.** D1 показывает tokens, компоненты, states и shell desktop/mobile на реальных ролях и получает явную отметку утверждения. D6 проверяет языки, размеры и доступность, D3 — identity, D5 — reviewer access. Утверждение фиксируется в D1-01 и PROGRESS с версиями макетов/контракта. До этого этапа не начинать массовую реализацию экранов.
3. **Экранные PR.** После ворот каждый работает в своей ветке от актуальной `codex/product-demo`. Начинать с готовых зависимостей. D1 даёт slots/exports для отдельных экранов, владелец переносит свой UI. Проверка на экране, PR в `codex/product-demo`.
4. **Сквозная приёмка.** D6 собирает браузерные доказательства, D1 координирует решение владельца. D2–D5 подтверждают свои пользовательские пути и отрицательные проверки. E11 закрывается только после согласованной репетиции.

## Ответственность за редизайн course demo

| Участник | Зона | Ведущие поверхности |
| --- | --- | --- |
| **D1 Арсен** | Product Lead, art direction, App Shell, дизайн-система, лендинг, навигация, интеграция | S01, общий `/demo`, S23 `/demo?view=launch`, общие primitives |
| **D2 Руслан** | Dashboard, Marketplace, поиск, фильтры, AI Match, избранное, рекомендации | S04 Home, S05 Explore, S07 Match. Контейнер S06 |
| **D3 Амир** | Auth, onboarding, личный и публичный профили, навыки, доступность, настройки, репутация | S02–S03, S06 контент профиля, S18 Profile, S20 Settings |
| **D4 Нурлан** | Предложения, обмены, расписание, занятия, учебная комната, отзывы, сообщения, AI-планы | S08–S14, встроенные учебные панели |
| **D5 Тогжан** | Product Analytics, reviewer workspace, споры, модерация, жалобы, доверие, бизнес-метрики | S21 Disputes/Trust, S22 Analytics |
| **D6 Андрей** | Wallet, SkillCoins, checkout, награды, рефералы, уведомления, локализация, адаптивность и финальный QA | S15–S17, S19, сквозная QA-матрица |

## Пересекающиеся файлы и контракты

Пути ниже относительно `apps/web`, за исключением папки автономного прототипа от корня. Для product-demo ownership экрана действует таблица выше. Для наследуемого пилота сохранена [матрица G0/G1](../launch/PLAN.md). Серверные контракты E10.1 и доступы работают в существующих реализациях.

| Файл или контракт | Единственный владелец в редизайне | Как работают потребители |
| --- | --- | --- |
| `app/page.tsx`, `app/demo-landing.module.css`, `prototypes/skillswap-landing/` | D1 | D3 согласует auth CTA, D6 — тексты и QA. Интеграция — после выбора владельца. |
| `app/demo/page.tsx`, `app/demo/demo-workspace.tsx`, `app/demo/demo-workspace.module.css`, `app/demo/demo-launch.tsx` | D1 | Владелец экрана передаёт slot/route потребность D1. D1 отвечает за URL, active nav, More, focus restore и inbox badge в оболочке. |
| `app/demo/demo-account-details.tsx`, `app/demo/demo-person.tsx` | D1, пока код общий | D1 выделяет и передаёт `DemoRecommendations` D2, `DemoOwnProfile` и `DemoSettings` D3, `DemoRewardShortcut` D6 в отдельные файлы. Общий avatar остаётся D1. |
| `app/demo/demo-catalog.tsx` | D2 | D2 держит список и выбор профиля. После отделения публичного профиля D3 владеет его содержимым и состояниями. |
| `app/demo/demo-ai-controls.tsx` и `demo-match.module.css` | D2 | D4 использует согласованный компонент при встраивании AI в обучение. Модель, guard и серверный fallback сохраняются. |
| Auth UI `app/{login,signup,forgot-password,reset-password}/`, `components/auth-*` | D3 в demo UI при проверке legacy | Shared Better Auth, handlers, auth schema, recovery и actor guards остаются под D1 по пилотному контракту. |
| `app/demo/demo-comms.module.css` и `demo-messages.tsx` | D4 | D6 владеет `demo-notifications.tsx`, запрос общих стилей адресует D4. Контракт unread badge в Shell задаёт D1. |
| `app/demo/demo-trust.tsx`, `demo-disputes.tsx`, `demo-analytics*` | D5 | D3 встраивает форму доверия по контракту D5. D1 управляет навигацией/permission slot. |
| Демонстрационные UI primitives, tokens `DESIGN_SYSTEM.md`, brand placement | D1 | Владелец Shell вводит согласованный слой. Существующие глобальные pilot `app/globals.css`, `app/layout.tsx` и `components/ui/` остаются за D6 до отдельного согласованного переноса. |
| `messages/`, `src/i18n/`, package/lock/config, Playwright shared config и CI | D6 | Остальные предоставляют ключи и сценарии. Владельцы экранов проверяют собственную логику и прикладывают evidence. |
| `src/db/`, `drizzle/`, shared guards, договоры `src/contracts/` и финансовые invariants | D1, с review владельца домена | Данные и экономика E10.1 сохранены. Любая необходимая правка — отдельное решение, отдельный PR и отрицательная проверка. |
| Общие demo API сервисы и текущая экономика | Существующая реализация. coordinator D1 | D2 отвечает за качество поиска, D3 за профиль, D4 за обмены, D5 за trust/analytics и D6 за отображение Wallet. Screen PR использует текущий API. |

Каждый участник ведёт собственную ветку по задаче, например `codex/d2-redesign/s05-marketplace`. Доступность правок публикуется в [журналах handoff](../launch/HANDOFFS.md) и в PR к course-ветке. Пересечение согласуется до изменения. При необходимости одновременной правки общий файл остаётся у указанного владельца.

## Граф зависимостей

```mermaid
flowchart LR
  E["E10.1 · рабочая база"] --> S["D1 · система и Shell"]
  B["Автономный бренд · PR #59"] --> S
  S --> A["Явное утверждение владельца"]
  A --> D2["D2 · поиск и Home"]
  A --> D3["D3 · auth и профили"]
  A --> D4["D4 · предложения и занятия"]
  A --> D5["D5 · reviewer и аналитика"]
  A --> D6["D6 · Wallet, рост и уведомления"]
  D3 -- "публичный DTO и доступность" --> D2
  D2 -- "партнёр и черновик" --> D4
  D3 -- "профиль и слоты" --> D4
  D4 -- "подтверждения и исходы" --> D5
  D4 -- "события и связи с журналом" --> D6
  D5 -- "подтверждённый исход спора" --> D6
  D2 --> Q["D6 + D1 · сквозная QA"]
  D3 --> Q
  D4 --> Q
  D5 --> Q
  D6 --> Q
  Q --> F["Владелец · визуальная и функциональная приёмка"]
```

Стрелки между направлениями означают согласование интерфейсов. Работать с зафиксированным контрактом можно до готовности соседнего UI после общего утверждения Shell.

## Решения владельца

- Утвердить палитру, типографику, компоненты, иконографику, состояния и responsive Shell с reviewer/participant навигацией.
- Выбрать The Promise или Clear Exchange, подтвердить финальное применение знака Open Pages, отделки Satin Pearl и формат motion в кабинете.
- Утвердить вход и CTA нового лендинга, сохранение demo/pilot маршрутов и порядок интеграции.
- Утвердить порядок rollout, список браузеров и реальных устройств для E11, языковую вычитку и ответственных за визуальную приёмку.
- Подтвердить формат размещения медиа и editable binaries. Условия текущей экономики и доступов остаются базой. Запросы на изменение этих правил идут в отдельное решение.

[UX-план](UX_REDESIGN_PLAN.md) · [Дизайн-система на утверждение](DESIGN_SYSTEM.md) · [Правила PR и проверки](CONTRIBUTION_GUIDE.md).

## GitHub Issues

| Направление | Подзадачи |
| --- | --- |
| [D1 Арсен (#60)](https://github.com/Arsench1kk/SkillSwap/issues/60) · @Arsench1kk | [Design System и App Shell (#66)](https://github.com/Arsench1kk/SkillSwap/issues/66) · [Публичный лендинг и вход в продукт (#67)](https://github.com/Arsench1kk/SkillSwap/issues/67) · [Точка входа в репетицию (#68)](https://github.com/Arsench1kk/SkillSwap/issues/68) |
| [D2 Руслан (#61)](https://github.com/Arsench1kk/SkillSwap/issues/61) · @AmrayevRRtr | [Dashboard и рекомендации (#69)](https://github.com/Arsench1kk/SkillSwap/issues/69) · [Marketplace, поиск, фильтры и избранное (#70)](https://github.com/Arsench1kk/SkillSwap/issues/70) · [AI Match (#71)](https://github.com/Arsench1kk/SkillSwap/issues/71) |
| [D3 Амир (#62)](https://github.com/Arsench1kk/SkillSwap/issues/62) · @rmvxmir | [Auth и восстановление (#72)](https://github.com/Arsench1kk/SkillSwap/issues/72) · [Onboarding teach-and-learn (#73)](https://github.com/Arsench1kk/SkillSwap/issues/73) · [Личный профиль, навыки и доступность (#74)](https://github.com/Arsench1kk/SkillSwap/issues/74) · [Публичный профиль и репутация (#75)](https://github.com/Arsench1kk/SkillSwap/issues/75) · [Настройки и политика видимости (#76)](https://github.com/Arsench1kk/SkillSwap/issues/76) |
| [D4 Нурлан (#63)](https://github.com/Arsench1kk/SkillSwap/issues/63) · @Nurlanaskarov0 | [Предложение и условия (#77)](https://github.com/Arsench1kk/SkillSwap/issues/77) · [Обмены, детали и согласование (#78)](https://github.com/Arsench1kk/SkillSwap/issues/78) · [Расписание и список занятий (#79)](https://github.com/Arsench1kk/SkillSwap/issues/79) · [Учебная комната и AI-планы (#80)](https://github.com/Arsench1kk/SkillSwap/issues/80) · [Отзывы и follow-up (#81)](https://github.com/Arsench1kk/SkillSwap/issues/81) · [Сообщения по договорённости (#82)](https://github.com/Arsench1kk/SkillSwap/issues/82) |
| [D5 Тогжан (#64)](https://github.com/Arsench1kk/SkillSwap/issues/64) · @Togzhan077 | [Product Analytics и бизнес-метрики (#83)](https://github.com/Arsench1kk/SkillSwap/issues/83) · [Очередь доверия и модерации (#84)](https://github.com/Arsench1kk/SkillSwap/issues/84) · [Споры и подтверждение неявки (#85)](https://github.com/Arsench1kk/SkillSwap/issues/85) |
| [D6 Андрей (#65)](https://github.com/Arsench1kk/SkillSwap/issues/65) · @zhak0nty | [Wallet и журнал SkillCoins (#86)](https://github.com/Arsench1kk/SkillSwap/issues/86) · [Симулированный checkout (#87)](https://github.com/Arsench1kk/SkillSwap/issues/87) · [Награды и рефералы (#88)](https://github.com/Arsench1kk/SkillSwap/issues/88) · [Уведомления (#89)](https://github.com/Arsench1kk/SkillSwap/issues/89) · [Локализация, адаптивность и финальный QA (#90)](https://github.com/Arsench1kk/SkillSwap/issues/90) |
