# План улучшений Quick Translator

Статус обновляется по мере работы. Дата: 2026-06-29.

## Фаза 1 — Критичные баги (завершена)

| # | Задача | Статус | Файлы |
|---|--------|--------|-------|
| 1.1 | Единый формат `translationError` (`payload: string`) | ✅ | `translation-manager.ts`, `plugin-messages.ts` |
| 1.2 | UI читает ошибки из `payload` и legacy `error` | ✅ | `ui.tsx`, `message-helpers.ts` |
| 1.3 | Починить `saveLastLanguage` (лишняя вложенность) | ✅ | `code.ts` |
| 1.4 | Подключить флаг `useLiveRates` в переводе | ✅ | `translation-manager.ts` |
| 1.5 | `networkAccess` в manifest для всех API | ✅ | `manifest.json` |
| 1.6 | Восстановление библиотеки на экране перевода | ✅ | `ui.tsx` |
| 1.7 | Нормализовать `dictionaryError` в UI | ✅ | `ui.tsx`, `DictionaryView.tsx` |

## Фаза 2 — Архитектура и дублирование (завершена)

| # | Задача | Статус | Файлы |
|---|--------|--------|-------|
| 2.1 | Typed message bus (`messages.ts` с discriminated union) | ✅ | `src/messages.ts` |
| 2.2 | Вынести `translateSegments()` из single/multi | ✅ | `src/translate-segments.ts` |
| 2.3 | Разбить `code.ts` на handler-модули | ✅ | `src/handlers/*`, `src/code.ts` (~25 строк) |
| 2.4 | Удалить legacy dictionary API (concepts-only) | ✅ | убраны `getLibraryList`, `getLibraryData`, `addDictionaryKey`, … |
| 2.5 | Единый `postMessage` helper для UI | ✅ | `src/utils/ui-post-message.ts` |
| 2.6 | Выбор API перевода в UI (не только `DEV_API_CHOICE`) | ✅ | `ui.tsx`, `translation-api.ts`, `settings-handlers.ts` |

## Фаза 3 — Производительность и надёжность (завершена)

| # | Задача | Статус | Файлы |
|---|--------|--------|-------|
| 3.1 | Очередь / rate-limit для API-запросов | ✅ | `src/utils/api-queue.ts`, `translation-api.ts` |
| 3.2 | Retry с backoff в API clients | ✅ | `src/utils/fetch-with-retry.ts`, `*-client.ts` |
| 3.3 | `flushStorage()` перед закрытием плагина | ✅ | `dictionary-storage.ts`, `code.ts` |
| 3.4 | Лимит и очистка `__auto_cached__` | ✅ | `dictionary-storage.ts` (max 500) |
| 3.5 | Кеш `listAvailableFontsAsync` между переводами | ✅ | `figma-helpers.ts` (60s TTL) |
| 3.6 | Убрать искусственную задержку 800–900 ms в DictionaryView | ✅ | `DictionaryView.tsx` |
| 3.7 | Конвертация валют в multi-режиме | ✅ | сделано в Фазе 1 |

## Фаза 4 — UX (завершена)

| # | Задача | Статус |
|---|--------|--------|
| 4.1 | Отмена длительного перевода | ✅ |
| 4.2 | Privacy notice (текст уходит на внешние API) | ✅ |
| 4.3 | Подсказка формата `/XX/` для multi-режима | ✅ |
| 4.4 | Progress/error при переключении на словарь во время перевода | ✅ |
| 4.5 | Экспорт / импорт словаря | ✅ |

## Фаза 5 — DevEx и качество (завершена)

| # | Задача | Статус |
|---|--------|--------|
| 5.1 | Vitest: heuristics, selection-handler, message helpers | ✅ |
| 5.2 | `tsc --noEmit` в CI | ✅ |
| 5.3 | ESLint + Prettier | ✅ |
| 5.4 | Починить `watch` (ui.html, global-name) | ✅ |
| 5.5 | Явная генерация `ui.css` в build | ✅ |
| 5.6 | Обновить `.cursor/rules` (убрать cache-manager) | ✅ |
| 5.7 | Заменить placeholder plugin ID в manifest | ✅ |

---

## Порядок выполнения

```
Фаза 1 ✅ → … → Фаза 5 ✅ → Фаза 6 ✅
```

## Проверка после изменений

```bash
bun run typecheck
bun run lint
bun run test
bun run build
```

## Фаза 6 — Баги и словарь (завершена)

| # | Задача | Статус |
|---|--------|--------|
| 6.1 | Сохранение переименования библиотеки | ✅ |
| 6.2 | `useLiveRates` — restore + persist при toggle | ✅ |
| 6.3 | Валидация импорта словаря | ✅ |
| 6.4 | Имена библиотек после delete (metadata) | ✅ |
| 6.5 | Словарь при `source=auto` (поиск по всем языкам) | ✅ |
| 6.6 | Дописать `messages.ts` (multi, cancel, export/import) | ✅ |
| 6.7 | Тесты `validate-export` + dead code cleanup | ✅ |

## Фаза 7 — Надёжность и polish (завершена, без batching/DeepL)

| # | Задача | Статус |
|---|--------|--------|
| 7.1 | AbortController при отмене перевода | ✅ |
| 7.2 | LibreTranslate custom domain (`libre-domains.local` + sync-manifest) | ✅ |
| 7.3 | LRU для `__auto_cached__` + удаление пустых понятий | ✅ |
| 7.4 | MyMemory email + match quality check | ✅ |
| 7.5 | Предупреждение storage / Google hint / relaunchButtons | ✅ |
| 7.6 | Рефактор `translation-run-helpers` | ✅ |
| 7.7 | CI на всех ветках, меньше логов style-restorer | ✅ |
| — | API batching | ⏭ отложено |
| — | DeepL | ⏭ отложено |

---

## Порядок выполнения

```
Фаза 1 ✅ → … → Фаза 6 ✅ → Фаза 7 ✅
```
