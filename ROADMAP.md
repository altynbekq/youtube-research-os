# ROADMAP.md
# YouTube Research OS — Roadmap развития

---

## Принципы планирования

1. **Value First** — каждая версия должна давать пользователю реальную ценность
2. **Build on foundations** — не строим замки на песке, каждый слой стабилен
3. **AI as amplifier** — AI усиливает данные, а не заменяет их
4. **Channel DNA is the north star** — все фичи ведут к построению Genome

---

## v0.1 — "Foundation" (Working Skeleton)

**Цель**: Первый работающий end-to-end флоу. Пользователь может войти, добавить канал, увидеть базовые данные.

**Срок**: 3–4 недели

### Что реализуется

#### Backend
- [ ] Express/Fastify сервер с TypeScript
- [ ] JWT auth через Google OAuth (code exchange)
- [ ] PostgreSQL + Prisma ORM
- [ ] CRUD для каналов (без анализа)
- [ ] YouTube Data API v3 интеграция — базовые метаданные канала
- [ ] Healthcheck endpoint

#### Frontend
- [ ] AppLayout (sidebar nav + main content)
- [ ] AuthLayout (center card)
- [ ] PageLoader, ErrorBoundary
- [ ] LoginPage с Google OAuth кнопкой
- [ ] AuthCallbackPage (`/auth/callback`)
- [ ] Design System: Button, Input, Card, Badge, Toast
- [ ] ChannelAnalysisPage — список каналов
- [ ] AddChannelForm — добавить по URL/ID
- [ ] ChannelCard — базовая информация
- [ ] DashboardPage — заглушка с welcome state

#### Shared Types
- [ ] User, AuthTokens
- [ ] Channel, GetChannelsResponse, AddChannelRequest
- [ ] ApiResponse wrapper type

### Почему именно это
Без рабочего auth + channel CRUD невозможно ничего дальше. Это минимальный скелет, который можно показать первым пользователям.

### Зависимости
- YouTube Data API ключ
- Google OAuth credentials
- PostgreSQL инстанс

### Риски
- YouTube Data API квоты: 10,000 units/day бесплатно. Нужно кэширование с первого дня.
- Google OAuth callback URL должен быть настроен в Google Console

---

## v0.2 — "Data Pipeline" (Real Analysis)

**Цель**: Реальный сбор и хранение данных. Job система. ChannelDetail страница с данными.

**Срок**: 4–5 недель

### Что реализуется

#### Backend
- [ ] BullMQ + Redis для фоновых задач
- [ ] Analysis Job система (trigger → process → store)
- [ ] YouTube Data API: полный сбор видео канала (пагинация)
- [ ] Сбор статистики видео (views, likes, comments count)
- [ ] Хранение видео данных в БД
- [ ] WebSocket / SSE для real-time статуса job
- [ ] Rate limiting для YouTube API (respect квоты)

#### Frontend
- [ ] ChannelDetailPage — полноценная страница
- [ ] AnalysisJobStatus — real-time прогресс (polling или SSE)
- [ ] VideoList с базовой статистикой
- [ ] VideoPerformanceChart (Recharts: views over time)
- [ ] Sync / Re-analyze кнопки
- [ ] Skeleton loading states везде

#### Shared Types
- [ ] Video, VideoStats
- [ ] AnalysisJob, JobStatus
- [ ] GetChannelResponse с полными данными

### Почему именно это
Без реальных данных о видео невозможно никакого анализа. Job система критична — анализ 500 видео занимает минуты, не секунды.

### Зависимости
- v0.1 полностью завершена
- Redis инстанс

### Риски
- YouTube API квоты: видео канала с 1000 видео = ~100 API units. Плейлист items = 1 unit/50 видео. Планировать аккуратно.
- Долгие jobs (>10 мин) требуют продуманного UX

---

## v0.3 — "Intelligence" (Channel DNA / Genome)

**Цель**: Первый AI-powered анализ. Channel DNA. Паттерны. Это то, что делает продукт уникальным.

**Срок**: 5–6 недель

### Что реализуется

#### AI Integration
- [ ] Anthropic Claude API интеграция (основной AI)
- [ ] Streaming responses для длинных операций
- [ ] Prompt engineering система (шаблоны промптов)
- [ ] Structured outputs — все AI ответы типизированы

#### Channel DNA Engine
- [ ] Анализ паттернов заголовков (NLP + frequency)
- [ ] Тематические кластеры (topic modeling)
- [ ] Анализ длины видео и частоты публикаций
- [ ] Детекция аномалий (видео с нетипичным перформансом)
- [ ] Performance scoring (относительный, не абсолютный)
- [ ] Hook формулы из лучших видео
- [ ] Channel Genome объект в БД

#### Frontend
- [ ] ChannelGenomeView — визуализация DNA
- [ ] TopicsClusterView — тематические кластеры
- [ ] AnomalyHighlights — нетипичные видео
- [ ] PatternInsights — человекочитаемые инсайты от AI
- [ ] Сравнение двух каналов (базовое)

#### Transcript Analysis
- [ ] YouTube Transcript API интеграция
- [ ] Хранение транскриптов
- [ ] AI анализ структуры сценариев

### Почему именно это
Channel DNA — это главный differentiator. Именно здесь YR OS перестаёт быть "ещё одним инструментом аналитики". Эта версия — продукт, который можно продавать.

### Зависимости
- v0.2 полностью завершена
- Anthropic API ключ
- Векторная БД (pgvector или Pinecone) для embedding-based поиска

### Риски
- Стоимость Claude API: для анализа 500 транскриптов может быть значительной. Нужно кэширование и incremental analysis.
- Качество паттернов зависит от количества данных. Минимум 50 видео для значимого DNA.
- Русскоязычные каналы — транскрипты могут отсутствовать или быть machine-generated низкого качества.

---

## v0.5 — "Creation" (Ideas + Scripts)

**Цель**: Замкнуть петлю. Из анализа → в создание контента.

**Срок**: 4–5 недель

### Что реализуется

#### Content Ideas Engine
- [ ] AI генерация идей на основе Channel DNA
- [ ] Trend-based ideas (YouTube Trends API / scraping)
- [ ] Gap analysis (что делают конкуренты, чего не делает канал)
- [ ] Idea scoring (потенциал по историческим данным)
- [ ] Ideas board (kanban: raw → refined → scripted)
- [ ] Идеи из комментариев (болевые точки аудитории)

#### Script Generator
- [ ] Structure templates из Channel DNA (hook → body → cta)
- [ ] AI генерация полного сценария
- [ ] Script editor с rich text
- [ ] Экспорт (Markdown, Google Docs через API)
- [ ] Версионирование сценариев
- [ ] A/B варианты заголовков и хуков

#### Knowledge Base (v1)
- [ ] Загрузка документов (PDF, TXT, MD)
- [ ] Vector embeddings (pgvector)
- [ ] Семантический поиск
- [ ] "Спроси свою базу знаний" — RAG

#### Chrome Extension (v1)
- [ ] Popup на страницах YouTube
- [ ] Быстрый анализ текущего видео
- [ ] Добавить канал одним кликом
- [ ] Overlay со статистикой

### Почему именно это
Полный цикл: Анализ → Инсайты → Идеи → Сценарий. Это превращает YR OS в рабочий инструмент, а не просто дашборд.

### Зависимости
- v0.3 полностью завершена
- pgvector в PostgreSQL
- Chrome Extension manifest v3

### Риски
- Script editor — сложный UI, рассмотреть Tiptap или Quill
- Google Docs API требует дополнительного OAuth scope
- Chrome Extension review может занять 1–2 недели

---

## v1.0 — "Platform" (SaaS Ready)

**Цель**: Продукт готов к запуску. Multi-user, billing, API.

**Срок**: 6–8 недель

### Что реализуется

#### SaaS Infrastructure
- [ ] Multi-tenancy (organizations / workspaces)
- [ ] Permission system (owner, admin, member, viewer)
- [ ] Billing интеграция (Stripe)
- [ ] Plans: Free, Pro, Team, Enterprise
- [ ] Usage tracking (API calls, AI tokens, storage)
- [ ] Feature flags по плану

#### Production Backend
- [ ] Horizontal scaling (stateless workers)
- [ ] PostgreSQL connection pooling (PgBouncer)
- [ ] S3-compatible storage для assets
- [ ] CDN для статики
- [ ] Observability (logs, metrics, traces)
- [ ] Sentry для error tracking

#### Public API v1
- [ ] API key management
- [ ] OpenAPI / Swagger spec
- [ ] Rate limiting по плану
- [ ] SDK (TypeScript, Python)
- [ ] Webhooks (job completion, etc.)

#### Security
- [ ] httpOnly cookies для refresh tokens
- [ ] CSP headers
- [ ] Input sanitization
- [ ] Security audit

#### Advanced Features
- [ ] Multi-channel comparison
- [ ] Competitor tracking (watchlist)
- [ ] Scheduled reports (email)
- [ ] Team collaboration (shared Knowledge Base)
- [ ] Comment analysis (sentiment, pain points)
- [ ] Thumbnail analysis (AI vision)

### Почему именно это
v1.0 — это продукт, который можно монетизировать и масштабировать. Без этих компонентов это инструмент для одного пользователя, не бизнес.

### Зависимости
- v0.5 полностью завершена
- Stripe аккаунт
- Hosting (Railway, Render, или собственный k8s)

### Риски
- Billing — сложная логика. Рассмотреть Lago (open-source) или Stripe Billing
- GDPR / CCPA compliance если планируется EU
- YouTube TOS: убедиться что использование API соответствует условиям

---

## Стек AI — Рекомендации

| Задача | Инструмент | Причина |
|--------|------------|---------|
| Анализ паттернов, DNA | Claude Sonnet | Лучший reasoning |
| Генерация идей | Claude Sonnet | Creativity |
| Генерация сценариев | Claude Sonnet / Opus | Качество текста |
| Embeddings | text-embedding-3-small (OpenAI) | Дёшево, качественно |
| Классификация тем | Claude Haiku | Быстро, дёшево |
| Анализ превью | Claude Vision | Мультимодальность |
| Анализ транскриптов (bulk) | Claude Haiku | Экономия |

---

## Метрики успеха по версиям

| Версия | Метрика | Цель |
|--------|---------|------|
| v0.1 | DAU | 1 (разработчик) |
| v0.2 | Каналов проанализировано | 10 тестовых |
| v0.3 | Качество DNA | Вручную验证 на 5 каналах |
| v0.5 | Идей сгенерировано | 100+ |
| v1.0 | Платящих пользователей | 50+ |
