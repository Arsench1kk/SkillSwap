# SkillSwap 2.0 · Final Landing Handoff

Финальная редакция автономного лендинга, утверждённая 9 декабря 2026 года. Художественная идентичность — **Open Pages + Satin Pearl + The Promise · Circle of Trust**.

**Единственная основная страница — [site/index.html](site/index.html).** Это точная копия принятой страницы `circle-of-trust-landing.html`. Страница использует интерактивный пруд с карпами, 3D-обмен Арсена и Айши и утверждённую сцену SkillCoins со светлой водой, отражениями, волнами и Turning Pages.

## Запуск

Из корня этой директории:

```sh
python3 -m http.server 4183 --bind 127.0.0.1 --directory site
```

Откройте [лендинг](http://127.0.0.1:4183/), [сцену студентов](http://127.0.0.1:4183/#exchange) или [Circle of Trust](http://127.0.0.1:4183/#skillcoins). Нужен только HTTP-сервер и браузер. Модели, локальные шрифты и Three.js входят в пакет. Пример работает с заранее заданными данными.

Для внутренних материалов запустите отдельный локальный сервер из корня пакета:

```sh
python3 -m http.server 4184 --bind 127.0.0.1
```

- [Утверждённый лендинг](http://127.0.0.1:4184/site/) и [изолированная сцена](http://127.0.0.1:4184/source/circle-of-trust/).
- [Брендборд](http://127.0.0.1:4184/review-media/brand-board.html) и [материалы приёмки](review-media/README.md).
- [Исходники Blender и модели](source/README.md), [архив предыдущих концепций](archive/README.md).

## Интеграция

Основной агент начинает с [GITHUB_TRANSFER.md](GITHUB_TRANSFER.md), затем сверяет [карту ассетов и правила подключения](LANDING_HANDOFF.md) и [руководство по бренду](SKILLSWAP_BRAND_GUIDELINES.md). [RUNTIME_SHA256SUMS.txt](RUNTIME_SHA256SUMS.txt) фиксирует файлы для сравнения с чистой копией. Для посетителей публикуется содержимое `site/`.
