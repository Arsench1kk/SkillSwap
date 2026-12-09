# SkillSwap 2.0 · командная передача

Статический лендинг S01, брендборд и две интерактивные концепции SkillCoins. Предварительное направление бренда — Open Pages и Satin Pearl. Для выбора движения доступны The Promise и Clear Exchange.

## Локальный запуск

Из корня этой директории запусти:

```sh
python3 -m http.server 4181 --bind 127.0.0.1
```

На системе, где Python вызывается как `python`, используй `python -m http.server 4181 --bind 127.0.0.1`. Если порт 4181 занят, выбери свободный и подставь его в адреса ниже. Для браузера достаточно локального статического сервера. Сборка, установка пакетов и сервисные ключи не нужны.

| Страница | URL |
| --- | --- |
| Лендинг | [Главная](http://127.0.0.1:4181/) |
| Brand board | [Брендборд](http://127.0.0.1:4181/brand-board.html) |
| The Promise | [Интерактивная сцена](http://127.0.0.1:4181/motion-concepts/the-promise.html) |
| Clear Exchange | [Интерактивная сцена](http://127.0.0.1:4181/motion-concepts/clear-exchange.html) |

В обеих сценах можно прокручивать страницу или выбирать этап кнопками. Последняя фаза содержит переключатель условной награды.

- [Передача и карта исходников](LANDING_HANDOFF.md)
- [Список для переноса в GitHub](GITHUB_TRANSFER.md)
- [Руководство по бренду](SKILLSWAP_BRAND_GUIDELINES.md)
- [Визуальная приёмка](review-media/README.md)
- [Редактирование моделей обмена](source/README.md) и [монет](assets/coins/README.md)

Для опциональных сценариев `node source/verify-s01.cjs` и `node source/make_poster.cjs` используй Playwright с установленным Chromium. Сценарии ищут пакет `playwright` через Node.js либо принимают расположение установленного пакета в `SKILLSWAP_PLAYWRIGHT`. `PREVIEW_URL` задаёт другой локальный адрес, если сменишь порт. Сценарий съёмки постера перезаписывает `assets/exchange-poster.png`, запускай его в редактируемой копии.
