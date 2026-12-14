# RR01.1 · Offline contract tests

| Проверка | Ожидаемое наблюдение |
| --- | --- |
| Learning Plan по схеме | Принят только финальный `content`, сохранены три этапа и outcome. Поля trace содержат только числовой usage и метаданные. |
| Пробелы, `null`, пустой список choices | `EMPTY_RESPONSE`, прежний Local fallback. Отдельное reasoning не подменяет финальный текст. |
| Неверный JSON в сообщении | `INVALID_JSON`, Local fallback. Невалидный JSON в HTTP-обёртке классифицируется как `INVALID_ENVELOPE`. |
| `finish_reason: length` | `TRUNCATED_RESPONSE` независимо от того, успело ли содержимое стать валидным JSON. |
| Пропущенные поля, типы, число этапов, длина, дополнительные поля | `SCHEMA_VALIDATION_FAILED`. В логе есть проверенные пути и коды Zod. |
| Запрещённые контакты/ссылки, фильтр провайдера | `UNSUPPORTED_CONTENT`. |
| HTTP 503, исключение транспорта, таймаут при запросе и чтении тела | `PROVIDER_ERROR` или `REQUEST_TIMEOUT`. Одна попытка. |
| Сбой PostgreSQL | `PERSISTENCE_FAILED`, HTTP 503. Генерированный план/Companion ID не объявляются сохранёнными. |
| Companion и Board Proposal | Строгие title, body, kind, items, проверки формы и безопасного текста. Board использует ответ Companion. |
| Pearl Shell | Полный тест на аккаунте после First Chapter с исходными assertions и таймаутом. |

## Воспроизведение

Из `apps/web` запустить `npm test -- src/services/demo/deepseek.test.ts src/services/demo/ai-material-persistence.test.ts`. Для `npm run e2e -- e2e/account/pearl-shell.spec.ts e2e/account/demo-onboarding.spec.ts` нужна изолированная Demo-база, параметры `SKILLSWAP_PRODUCT_DEMO=true`, `SKILLSWAP_DATA_ORIGIN=rehearsal` и `SKILLSWAP_AI_MODE=demo`. Следовать [Demo Runbook](../DEMO_RUNBOOK.md).

Браузерная проверка использует Playwright Chromium, поскольку Browser plugin и его browser skill недоступны. На loopback production-сборку проверяют четырьмя ответами подменённого транспорта, который не умеет вызвать DeepSeek и отвергает внешнюю почту. Проверяются `room → plan → редактирование → reload → Personal Library`, контекстное уточнение Companion, предпросмотр перед записью Board, подтверждение, редактирование и второй участник. Синтетические ответы тестируют тот же адаптер и схему. Снимки маркируются `LOCAL MOCK` даже когда fixture проходит через интерфейс Live AI.

## Обезличенное сохранение будущего smoke

Только для отдельно разрешённого синтетического ответа внутренний transport может передать JSON-обёртку в stdin `node --import tsx scripts/release/deepseek-replay.ts capture plan --synthetic` из `apps/web`. Типы `companion` и `board` выбирают тот же контракт Companion. Команда не вызывает сеть и печатает только путь к файлу с правами 0600 в созданном временном каталоге. Исходные prompt, reasoning, названия неизвестных полей и текст ответа не записываются. Значения маскируются, а для диагностики сохраняются форма, разрешённые enum, безопасная метаинформация и классификация.

`node --import tsx scripts/release/deepseek-replay.ts replay <capture-file>` снова запускает тот же валидатор. Если после обезличивания наблюдается другой код или другие пути, capture сохраняет только диагностику и replay явно сообщает об ограничении. Реплей проверяет путь обработки структуры. Семантика исходного текста и точные байты непригодны для восстановления. В репозиторий и архив не входят сырые тела, временные логи транспорта или закрытые пользовательские данные.
