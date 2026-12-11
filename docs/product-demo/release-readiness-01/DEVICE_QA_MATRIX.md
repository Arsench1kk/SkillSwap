# Device QA matrix

| Среда                     | Размер и фокус    | Что пройти                                                                                  |
| ------------------------- | ----------------- | ------------------------------------------------------------------------------------------- |
| Desktop Chrome            | 1440 px           | Landing и GLB, приглашение, Auth, Discover, SWAP, Calendar, Wallet, регрессия Trust Center  |
| Desktop Safari и Firefox  | 1280–1440 px      | Landing и reduced motion, Auth, язык, календарь, выбор навыков, видео/3D fallback           |
| Физический iPhone Safari  | Эквивалент 390 px | Клавиатура Messages, сессия и Board, pan/pinch, Companion, кадрирование фото, Wallet        |
| Физический Android Chrome | 360/390 px        | First Chapter, клавиатура, сохранение черновика, две сессии Board, Wallet и Profile Studio  |
| Tablet                    | Около 768 px      | Trust Center очередь → дело → предпросмотр, Learning Workspace и Board, мобильная навигация |

После разрешённого размещения сначала запустить read-only hosted smoke. Остальные тесты e2e используют собственную тестовую PostgreSQL и fixture-аккаунты. Их не направлять на production и не подключать очистку базы к пилоту. Для Device QA завести отдельные приглашённые тестовые аккаунты, завершить сессии после теста и передавать в BrowserStack только синтетические данные. Перед запуском подтвердить активность Student Pack и BrowserStack. Локальный Playwright WebKit — движок для smoke-проверки, проверку физического iPhone или Safari он не заменяет. [GitHub Student Pack](https://education.github.com/pack)
