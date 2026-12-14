# Hosted environment checklist

Значения ниже — названия или технические параметры. Секреты задаются в серверном хранилище выбранного приложения.

| Переменная                               | Первый пилот                                                                                                                      |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                               | `production`                                                                                                                      |
| `SKILLSWAP_PRODUCT_DEMO`                 | `true`, включает рабочие course-маршруты                                                                                          |
| `SKILLSWAP_HOSTED_COURSE`                | `true`, проверяет конфигурацию и исключает репетиционные привилегии                                                               |
| `SKILLSWAP_DATA_ORIGIN`                  | `real_pilot`                                                                                                                      |
| `SKILLSWAP_AI_MODE`                      | `demo`. Live в текущей версии доступен только на локальной rehearsal-базе                                                         |
| `PORT`                                   | Значение dyno, которое читает Next.js                                                                                             |
| `DATABASE_URL`                           | Значение провайдера без лишних параметров. Готовность проверяется отдельно                                                        |
| `SKILLSWAP_DATABASE_CA_FILE`             | Абсолютный путь к актуальному CA bundle провайдера. Используется `verify-full`                                                    |
| `SKILLSWAP_DB_POOL_MAX`                  | По умолчанию 8 для одного web dyno                                                                                                |
| `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL` | Одинаковый публичный HTTPS origin при сборке и запуске                                                                            |
| `BETTER_AUTH_SECRET`                     | Отдельный случайный серверный секрет достаточной длины                                                                            |
| `RESEND_API_KEY`, `AUTH_EMAIL_FROM`      | Ключ реального отправителя и адрес подтверждённого домена                                                                         |
| `AUTH_REQUIRE_EMAIL_VERIFICATION`        | `true`                                                                                                                            |
| `AUTH_DEV_SKIP_EMAIL_VERIFICATION`       | `false`                                                                                                                           |
| `SKILLSWAP_PILOT_INVITE_EMAILS`          | Серверный список адресов через запятую или пробельный символ. Пустой или отсутствующий hosted-список блокирует создание аккаунтов |
| `DEEPSEEK_API_KEY`                       | Не требуется для Demo Mode                                                                                                        |

Убедиться, что `DATABASE_URL` ведёт в отдельную hosted-базу, а пользователи не были импортированы из rehearsal. Применить миграции до 0029. Получить CA bundle и сверить имя сервера. Выполнить PostgreSQL проверку с `verify-full`. Ошибка TLS должна останавливать подключение. После старта проверить список гостевых и закрытых маршрутов командой из CLOUD_PREFLIGHT.md. Отдельно проверить, что обычный студент получает отказ от reviewer API, а подтверждённый reviewer открывает только необходимые материалы. [Heroku Postgres TLS](https://devcenter.heroku.com/articles/connecting-heroku-postgres)
