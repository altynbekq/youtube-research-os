# PROJECT_CONTEXT.md
# YouTube Research OS — Контекст проекта

> Дата аудита: 2026-06-27
> Аудитор: Lead Software Architect / Staff Engineer

---

## Что такое YouTube Research OS

YouTube Research OS — это **AI-платформа для глубокого исследования YouTube**, а не очередной инструмент аналитики. Ключевое отличие: система не просто показывает метрики, а помогает понять **закономерности, аномалии и паттерны** — строит "Genome" канала, генерирует идеи и сценарии, накапливает знания.

Платформа ориентирована на:
- Контент-стратегов и YouTubers, которым нужен глубокий анализ
- Исследователей медиа
- Команды, работающие с YouTube-контентом в масштабе

---

## Текущее состояние (v0.0.x)

### Что реализовано

| Слой | Файл | Статус |
|------|------|--------|
| Web: API Client | `client.ts` | ✅ Готов, production-ready |
| Web: Auth Store | `use-auth-store.ts` | ✅ Готов, Zustand + persist |
| Web: Channel Hooks | `use-channels.ts` | ✅ Готов, React Query |
| Web: Routing | `App.tsx` | ✅ Структура маршрутов определена |
| Web: Entry point | `main.tsx` | ✅ QueryClient + BrowserRouter |
| Web: Build | `vite.config.ts` | ✅ Алиасы, proxy на backend |
| Web: Dependencies | `package.json` | ✅ Стек выбран правильно |

### Что определено структурно (маршруты есть, страниц нет)

- `/dashboard` — DashboardPage
- `/channels` — ChannelAnalysisPage
- `/channels/:channelId` — ChannelDetailPage
- `/ideas` — ContentIdeasPage
- `/scripts` — ScriptGeneratorPage
- `/knowledge-base` — KnowledgeBasePage
- `/settings` — SettingsPage

### Что не реализовано

- Все страницы (lazy-loaded, но файлов нет)
- Все UI-компоненты (AppLayout, AuthLayout, PageLoader)
- Backend (предположительно Express/Fastify на порту 3001)
- Chrome Extension
- Shared-типы (`@ycos/shared-types`)
- AI-интеграция
- YouTube Data API интеграция
- База данных / persistence слой

---

## Технологический стек

### Frontend (Web Dashboard)
- **React 18** + TypeScript 5.4
- **Vite 5** — сборка
- **React Router v6** — маршрутизация
- **Zustand v4** — глобальный стейт (auth)
- **TanStack Query v5** — server state, кэширование
- **Axios** — HTTP-клиент с interceptors
- **Recharts** — графики
- **Tailwind CSS v3** — стили
- **Lucide React** — иконки
- **date-fns** — даты

### Инфраструктура
- Монорепозиторий (структура предполагает `apps/web`, `packages/shared-types`)
- Backend на `localhost:3001` (стек неизвестен из загруженных файлов)
- Proxy через Vite `/api → http://localhost:3001`

---

## Сильные стороны существующего кода

### 1. API Client (`client.ts`) — отличная реализация
- Паттерн класса с инкапсуляцией инстанса Axios
- Автоматический refresh токена при 401
- Очередь suspended запросов во время refresh (subscriber pattern)
- Dynamic import для избежания circular dependency с auth store
- Чистый интерфейс методов (get, post, put, patch, delete)

### 2. Auth Store (`use-auth-store.ts`) — правильные решения
- Zustand с persist middleware (localStorage под ключом `ycos-auth`)
- Partialize для контроля что сохраняется
- Google OAuth flow через code exchange
- Silent logout (не блокирует UI при ошибке сети)
- Интеграция с apiClient для установки токена

### 3. Channel Hooks (`use-channels.ts`) — чистая архитектура
- Query Key Factory pattern (channelKeys)
- Правильная инвалидация кэша при мутациях
- enabled: !!channelId защита от пустых запросов
- Четкое разделение: queries vs mutations

### 4. Routing (`App.tsx`)
- Lazy loading всех страниц
- ProtectedRoute компонент
- Разделение AuthLayout и AppLayout
- Suspense с PageLoader

### 5. QueryClient (`main.tsx`)
- staleTime 5 минут — разумно
- Кастомный retry — не повторяет 4xx ошибки

---

## Слабые места и технический долг

### Критические

1. **Retry logic в main.tsx — баг**: `error.message.includes('4')` поймает любую строку с '4', включая "Error 404 not found" правильно, но также "The 4th attempt failed". Нужно проверять `error.response?.status >= 400 && < 500`.

2. **getStoredToken в client.ts** читает localStorage напрямую, минуя Zustand store. Это дублирование. При изменении структуры хранилища придётся менять в двух местах.

3. **Отсутствие типизации ошибок** — нет глобального error boundary, нет типизированных HTTP ошибок.

### Средние

4. **useAuthStore используется как singleton** через `.getState()` в client.ts — это антипаттерн для Zustand, хотя и работает. Лучше через event-driven подход или callback.

5. **VITE_API_URL без валидации** — при отсутствии env-переменной baseURL будет пустой строкой, что может давать неочевидные ошибки.

6. **Нет loading/error states** в App.tsx для начальной загрузки auth (hydration из localStorage).

### Малые

7. Нет `AuthCallbackPage` для `/auth/callback` (redirectUri упоминается, маршрута нет).
8. Нет 404 страницы (catch-all редиректит на dashboard).
9. Нет React Query Devtools для development.
