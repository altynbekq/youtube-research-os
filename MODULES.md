# MODULES.md
# YouTube Research OS — Карта модулей

> Статусы: ✅ Реализован | ⚠️ Частично | 🔲 Не начат | 🎯 Приоритет

---

## Монорепозиторий — Верхний уровень

```
youtube-research-os/
├── apps/
│   ├── web/                    ⚠️ Инфраструктура есть, UI нет
│   ├── backend/                🔲 Не видно кода
│   └── extension/              🔲 Не видно кода
├── packages/
│   ├── shared-types/           🔲 Упоминается, но не загружен
│   └── core/                   🔲 Рекомендуется создать
└── tooling/
    ├── eslint-config/          🔲
    └── tsconfig/               🔲
```

---

## apps/web — Web Dashboard

### Инфраструктура

| Модуль | Файл | Статус | Описание |
|--------|------|--------|----------|
| API Client | `shared/api/client.ts` | ✅ | Axios + token refresh |
| Auth Store | `features/auth/hooks/use-auth-store.ts` | ✅ | Zustand + persist |
| Channel Hooks | `features/channel-analysis/hooks/use-channels.ts` | ✅ | React Query |
| App Router | `app/App.tsx` | ✅ | Routes определены |
| Entry Point | `app/main.tsx` | ✅ | Providers настроены |
| Build Config | `vite.config.ts` | ✅ | Алиасы + proxy |

### Layouts (не реализованы)

| Модуль | Путь | Приоритет |
|--------|------|-----------|
| AppLayout | `shared/components/layout/AppLayout.tsx` | 🎯 High |
| AuthLayout | `shared/components/layout/AuthLayout.tsx` | 🎯 High |
| PageLoader | `shared/components/ui/PageLoader.tsx` | 🎯 High |

### Feature: Auth

| Компонент | Путь | Статус |
|-----------|------|--------|
| LoginPage | `features/auth/pages/LoginPage.tsx` | 🔲 |
| AuthCallbackPage | `features/auth/pages/AuthCallbackPage.tsx` | 🔲 |
| useAuthStore | `features/auth/hooks/use-auth-store.ts` | ✅ |
| Google OAuth Button | `features/auth/components/GoogleOAuthButton.tsx` | 🔲 |

### Feature: Dashboard

| Компонент | Путь | Статус |
|-----------|------|--------|
| DashboardPage | `features/dashboard/pages/DashboardPage.tsx` | 🔲 |
| StatsOverview | `features/dashboard/components/StatsOverview.tsx` | 🔲 |
| RecentActivity | `features/dashboard/components/RecentActivity.tsx` | 🔲 |
| QuickActions | `features/dashboard/components/QuickActions.tsx` | 🔲 |

### Feature: Channel Analysis 🎯 CORE

| Компонент | Путь | Статус |
|-----------|------|--------|
| ChannelAnalysisPage | `features/channel-analysis/pages/ChannelAnalysisPage.tsx` | 🔲 |
| ChannelDetailPage | `features/channel-analysis/pages/ChannelDetailPage.tsx` | 🔲 |
| useChannels | `features/channel-analysis/hooks/use-channels.ts` | ✅ |
| useChannelDNA | `features/channel-analysis/hooks/use-channel-dna.ts` | 🔲 |
| ChannelCard | `features/channel-analysis/components/ChannelCard.tsx` | 🔲 |
| ChannelList | `features/channel-analysis/components/ChannelList.tsx` | 🔲 |
| AddChannelForm | `features/channel-analysis/components/AddChannelForm.tsx` | 🔲 |
| ChannelGenomeView | `features/channel-analysis/components/ChannelGenomeView.tsx` | 🔲 |
| AnalysisJobStatus | `features/channel-analysis/components/AnalysisJobStatus.tsx` | 🔲 |
| VideoPerformanceChart | `features/channel-analysis/components/VideoPerformanceChart.tsx` | 🔲 |
| TopicsClusterView | `features/channel-analysis/components/TopicsClusterView.tsx` | 🔲 |

### Feature: Content Ideas

| Компонент | Путь | Статус |
|-----------|------|--------|
| ContentIdeasPage | `features/content-ideas/pages/ContentIdeasPage.tsx` | 🔲 |
| useContentIdeas | `features/content-ideas/hooks/use-content-ideas.ts` | 🔲 |
| IdeaCard | `features/content-ideas/components/IdeaCard.tsx` | 🔲 |
| IdeaGeneratorForm | `features/content-ideas/components/IdeaGeneratorForm.tsx` | 🔲 |
| IdeasBoard | `features/content-ideas/components/IdeasBoard.tsx` | 🔲 |

### Feature: Script Generator

| Компонент | Путь | Статус |
|-----------|------|--------|
| ScriptGeneratorPage | `features/script-generator/pages/ScriptGeneratorPage.tsx` | 🔲 |
| useScripts | `features/script-generator/hooks/use-scripts.ts` | 🔲 |
| ScriptEditor | `features/script-generator/components/ScriptEditor.tsx` | 🔲 |
| StructureSelector | `features/script-generator/components/StructureSelector.tsx` | 🔲 |
| ScriptPreview | `features/script-generator/components/ScriptPreview.tsx` | 🔲 |

### Feature: Knowledge Base

| Компонент | Путь | Статус |
|-----------|------|--------|
| KnowledgeBasePage | `features/knowledge-base/pages/KnowledgeBasePage.tsx` | 🔲 |
| useKnowledgeBase | `features/knowledge-base/hooks/use-knowledge-base.ts` | 🔲 |
| DocumentList | `features/knowledge-base/components/DocumentList.tsx` | 🔲 |
| SemanticSearch | `features/knowledge-base/components/SemanticSearch.tsx` | 🔲 |
| DocumentViewer | `features/knowledge-base/components/DocumentViewer.tsx` | 🔲 |

### Feature: Settings

| Компонент | Путь | Статус |
|-----------|------|--------|
| SettingsPage | `features/settings/pages/SettingsPage.tsx` | 🔲 |
| ProfileSettings | `features/settings/components/ProfileSettings.tsx` | 🔲 |
| APISettings | `features/settings/components/APISettings.tsx` | 🔲 |
| NotificationSettings | `features/settings/components/NotificationSettings.tsx` | 🔲 |

### Shared UI Components (Design System)

| Компонент | Приоритет | Описание |
|-----------|-----------|----------|
| Button | 🎯 High | Primary, Secondary, Ghost, Destructive |
| Input | 🎯 High | Text, Search, Textarea |
| Card | 🎯 High | Container с заголовком |
| Badge | 🎯 High | Status indicators |
| Modal / Dialog | 🎯 High | Overlay |
| Toast / Notification | 🎯 High | Feedback |
| Skeleton | Medium | Loading states |
| Table | Medium | Data display |
| Tabs | Medium | Navigation |
| Dropdown / Select | Medium | Form controls |
| Progress | Medium | Analysis progress |
| Chart wrappers | Low | Recharts abstractions |

---

## apps/backend — API Server

> Кода не загружено. Предполагаемая структура на основе API endpoints из frontend.

### Предполагаемый стек
- Node.js + Express или Fastify
- TypeScript
- PostgreSQL / MongoDB (для данных каналов)
- Redis (для кэша и job queue)
- Bull / BullMQ (для фоновых задач анализа)

### API Endpoints (выведено из frontend)

```
Auth:
POST   /api/v1/auth/google          — Google OAuth code exchange
POST   /api/v1/auth/refresh         — Token refresh
POST   /api/v1/auth/logout          — Logout + invalidate refresh

Channels:
GET    /api/v1/channels             — Список каналов пользователя
POST   /api/v1/channels             — Добавить канал
GET    /api/v1/channels/:id         — Детали канала
DELETE /api/v1/channels/:id         — Удалить канал
POST   /api/v1/channels/:id/sync    — Синхронизировать данные

Analysis:
POST   /api/v1/analysis/trigger     — Запустить анализ (async job)
GET    /api/v1/analysis/jobs/:id    — Статус job (нужен, но не реализован в frontend)

(Предстоит добавить):
GET    /api/v1/channels/:id/dna     — Channel Genome
GET    /api/v1/channels/:id/videos  — Видео канала
GET    /api/v1/channels/:id/anomalies
POST   /api/v1/ideas/generate       — AI генерация идей
POST   /api/v1/scripts/generate     — AI генерация сценария
GET    /api/v1/knowledge-base       — Список документов
POST   /api/v1/knowledge-base/search — Семантический поиск
```

---

## apps/extension — Chrome Extension

> Кода не загружено. Предполагаемые модули:

| Модуль | Описание |
|--------|----------|
| Content Script | Inject на страницы YouTube |
| Background Service Worker | API вызовы, хранение данных |
| Popup | Быстрый доступ к инструментам |
| Side Panel | Полноэкранный анализ |
| YouTube Page Parser | Извлечение данных со страниц |

---

## packages/shared-types

> Упоминается в импортах, кода нет. Необходимые типы:

```typescript
// Выведено из использования в frontend

// Auth
interface User { id, email, name, avatar, ... }
interface AuthTokens { accessToken, refreshToken, expiresAt }

// Channels
interface GetChannelsResponse { data: Channel[] }
interface GetChannelResponse { data: Channel }
interface AddChannelRequest { youtubeChannelId: string, name?: string }
interface Channel { id, youtubeChannelId, name, thumbnailUrl, subscriberCount, ... }

// Analysis
interface TriggerChannelAnalysisRequest { channelId: string, options?: AnalysisOptions }
interface AnalysisJobResponse { jobId, status, progress, channelId, ... }
```

---

## packages/core (рекомендуется создать)

Платформо-независимая бизнес-логика:

| Модуль | Описание |
|--------|----------|
| `domain/channel` | Channel entities, value objects |
| `domain/analysis` | Analysis domain logic |
| `domain/genome` | Channel DNA/Genome logic |
| `services/youtube` | YouTube API abstraction |
| `services/ai` | AI provider abstraction |
| `utils/patterns` | Pattern detection algorithms |

---

## Сводная таблица готовности

| Область | % готовности | Критичность |
|---------|-------------|-------------|
| Web Infrastructure | 70% | Базис |
| Web UI | 5% | Блокер |
| Web Features | 10% | Блокер |
| Backend API | ~10% | Блокер |
| Chrome Extension | ~5% | Важно |
| Shared Types | ~30% | Критично |
| AI Integration | 0% | Сердце продукта |
| YouTube API | 0% | Сердце продукта |
| **Итого** | **~15%** | |
