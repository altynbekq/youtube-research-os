# ARCHITECTURE.md
# YouTube Research OS — Architecture Review

> Уровень: Senior Staff Engineer
> Дата: 2026-06-27

---

## Общая оценка архитектуры

**Текущая оценка: 7/10** — Фундамент крепкий, решения осознанные. Масштабируемость заложена, но не реализована. Ключевые риски — в отсутствующих слоях, а не в существующем коде.

---

## 1. Clean Architecture

### Текущее состояние

```
apps/web/src/
├── app/                    # Entry point, routing
│   ├── App.tsx
│   └── main.tsx
├── features/               # Feature-first ✅
│   ├── auth/
│   │   └── hooks/
│   │       └── use-auth-store.ts
│   └── channel-analysis/
│       └── hooks/
│           └── use-channels.ts
├── shared/                 # Shared infrastructure ✅
│   └── api/
│       └── client.ts
└── styles/
    └── globals.css
```

### Оценка по Clean Architecture

| Принцип | Оценка | Комментарий |
|---------|--------|-------------|
| Разделение слоев | ✅ Good | features/, shared/, app/ |
| Dependency direction | ⚠️ Warning | client.ts → auth-store (circular через dynamic import) |
| Entity independence | ➖ N/A | Entities в shared-types (не видны) |
| Use Cases | ➖ Missing | Нет явного слоя use cases |
| Interface Adapters | ⚠️ Partial | Hooks частично выполняют эту роль |

### Рекомендация

Добавить явный слой `services/` между API client и hooks:

```
features/channel-analysis/
├── api/          # API calls (thin layer)
├── hooks/        # React Query hooks (use cases)
├── store/        # Zustand если нужен local state
├── components/   # Feature UI
├── pages/        # Route components
└── types/        # Feature-specific types
```

---

## 2. SOLID

### Single Responsibility ✅
- `client.ts` — только HTTP + token refresh
- `use-auth-store.ts` — только auth state
- `use-channels.ts` — только channel data queries

### Open/Closed ⚠️
- `ApiClient` закрыт для модификации, но **не открыт для расширения**. Нельзя добавить middleware без изменения класса. Нужна система interceptors на уровне бизнес-логики.

### Liskov ✅ N/A
Нет классовых иерархий — хорошо.

### Interface Segregation ⚠️
- `AuthState` в Zustand store совмещает state + actions. Для крупного приложения лучше разделить: `AuthStateData` + `AuthActions`.

### Dependency Inversion ❌
- `use-auth-store.ts` напрямую импортирует `apiClient`. 
- `client.ts` через dynamic import тянет `use-auth-store`.
- Нет абстракций/интерфейсов — всё конкретные реализации.

**Решение**: Dependency injection через Context или конфигурацию при инициализации.

---

## 3. DDD (Domain-Driven Design)

### Идентифицированные домены

```
YouTube Research OS Domains:
├── Identity & Access       (Auth, Users, Permissions)
├── Channel Intelligence    (Channel, DNA/Genome, Analysis Jobs)
├── Content Research        (Videos, Playlists, Comments, Transcripts)
├── Idea Generation         (Ideas, Templates, Trends)
├── Script Production       (Scripts, Structures, Formats)
├── Knowledge Base          (Documents, Search, Indexing)
└── Analytics & Reporting   (Dashboards, Reports, Exports)
```

### Текущее состояние DDD

- **Bounded Contexts**: Намечены через feature folders — ✅
- **Aggregates**: Не определены явно
- **Domain Events**: Отсутствуют (нет event bus)
- **Value Objects**: Отсутствуют
- **Domain Services**: Отсутствуют

### Критически важный домен — Channel DNA/Genome

Это сердце продукта. Его структура определит всё остальное:

```typescript
// Предлагаемая структура Channel Genome
interface ChannelGenome {
  channelId: string;
  
  // Content DNA
  contentPatterns: {
    titleStructures: TitlePattern[];      // Паттерны заголовков
    thumbnailStyles: ThumbnailStyle[];    // Стили превью
    videoLengthDistribution: Distribution;
    uploadFrequency: FrequencyPattern;
    topicClusters: TopicCluster[];       // Тематические кластеры
  };
  
  // Performance DNA
  performanceSignals: {
    avgViewVelocity: VelocityProfile;    // Скорость набора просмотров
    retentionPatterns: RetentionData[];
    engagementCorrelations: Correlation[]; // Что влияет на вовлеченность
    anomalies: PerformanceAnomaly[];     // Аномальные видео
    bestPerformers: VideoRef[];
  };
  
  // Audience DNA
  audienceProfile: {
    engagementStyle: EngagementStyle;    // Как аудитория реагирует
    commentSentiment: SentimentProfile;
    loyaltyScore: number;
  };
  
  // Script DNA
  scriptPatterns: {
    hookFormulas: HookFormula[];         // Формулы хуков
    structureTemplates: Structure[];     // Структуры видео
    ctaPatterns: CTAPattern[];
  };
  
  // Meta
  analyzedAt: Date;
  confidence: number;
  dataPoints: number;
}
```

---

## 4. Feature-First Architecture

### Текущее состояние: ✅ Правильное направление

Feature-first паттерн корректно выбран. Однако нужна **стандартизация внутренней структуры** каждой фичи.

### Предлагаемый стандарт фичи

```
features/{feature-name}/
├── api/
│   └── {feature}.api.ts          # Чистые API вызовы
├── hooks/
│   ├── use-{feature}.ts          # React Query hooks
│   └── use-{feature}-store.ts    # Zustand (если нужен)
├── components/
│   ├── {Feature}Card.tsx
│   └── {Feature}List.tsx
├── pages/
│   └── {Feature}Page.tsx
├── types/
│   └── {feature}.types.ts        # Feature-specific types
└── index.ts                      # Public API фичи
```

**Правило**: Фичи общаются только через `index.ts` (публичный API). Прямые импорты внутрь фичи — запрещены.

---

## 5. Масштабируемость

### Горизонтальная (количество пользователей)

| Компонент | Готовность | Что нужно |
|-----------|-----------|-----------|
| Frontend | ✅ SPA — масштабируется через CDN | Code splitting ✅ |
| Auth | ⚠️ JWT refresh есть, но нет rate limiting | Backend задача |
| API Client | ✅ Готов | Request deduplication через RQ |
| State | ✅ Server state через RQ | Нет проблем |

### Вертикальная (количество фич)

| Аспект | Готовность | Риск |
|--------|-----------|------|
| Bundle size | ⚠️ Lazy loading есть | Нет анализа bundle |
| Type safety | ✅ TypeScript строгий | Нужен strict mode |
| Code organization | ✅ Feature-first | Нужна стандартизация |

---

## 6. Безопасность

### Что есть ✅
- Bearer token в Authorization header (не cookie — XSS-safe для токена)
- Token refresh логика
- Silent logout при ошибке refresh

### Что отсутствует ❌

1. **CSRF защита** — при использовании cookies нужна. С JWT в header — менее критично, но стоит иметь.

2. **Content Security Policy** — нет. Критично для SaaS.

3. **Token storage**: localStorage уязвим к XSS. Для production рассмотреть httpOnly cookies + refresh через endpoint. Компромисс: памятная переменная для access token + httpOnly cookie для refresh.

4. **Input sanitization** — нет видимой санитизации пользовательского ввода.

5. **Rate limiting на клиенте** — нет защиты от случайных flood запросов.

### Рекомендация по токенам для v1.0

```
Access Token  → memory only (React state / module variable)
Refresh Token → httpOnly cookie (backend устанавливает)
```

Это защищает от XSS (access) и CSRF (httpOnly с SameSite=Strict).

---

## 7. Разделение ответственности

### Текущая проблема: circular dependency

```
client.ts ──dynamic import──▶ use-auth-store.ts
                                      │
use-auth-store.ts ──direct import──▶ client.ts
```

Dynamic import решает проблему на уровне модульной системы, но архитектурно зависимость двунаправленная.

### Правильное решение

```typescript
// Вариант 1: Callback-based initialization
class ApiClient {
  private refreshTokenFn?: () => Promise<void>;
  
  configure(options: { onTokenRefresh: () => Promise<void> }) {
    this.refreshTokenFn = options.onTokenRefresh;
  }
}

// В main.tsx:
apiClient.configure({
  onTokenRefresh: () => useAuthStore.getState().refreshSession()
});
```

---

## 8. AI-Agent Readiness

Это **критически важный аспект** для YouTube Research OS.

### Что нужно для AI-агентов

```
Agent Architecture для YR OS:

┌─────────────────────────────────────────────┐
│                  Orchestrator               │
│         (управляет цепочкой агентов)        │
└────────────┬────────────────────────────────┘
             │
    ┌────────┼────────┐
    ▼        ▼        ▼
 Channel   Content  Script
 Analyzer  Researcher Generator
    │        │        │
    └────────┴────────┘
             │
    ┌────────▼────────┐
    │   Tool Layer    │
    │ YouTube API     │
    │ Vector DB       │
    │ Transcript API  │
    └─────────────────┘
```

### Что нужно реализовать
1. **Structured outputs** — все AI ответы в типизированных форматах
2. **Tool calling** — агенты должны вызывать API через определённые инструменты
3. **Context management** — накопление контекста между анализами
4. **Streaming** — для длинных AI операций нужен SSE/WebSocket
5. **Job queue** — анализ каналов — это фоновые задачи (уже заложено через `AnalysisJobResponse`)

---

## 9. SaaS / Desktop / Mobile / Public API Readiness

| Платформа | Готовность | Что нужно |
|-----------|-----------|-----------|
| **SaaS** | ⚠️ 60% | Multi-tenancy, billing, permission system |
| **Desktop** | ⚠️ 40% | Electron/Tauri wrapper, offline mode, local storage |
| **Mobile** | ⚠️ 20% | React Native / PWA, touch UX, reduced feature set |
| **Public API** | ⚠️ 30% | API keys, rate limiting, OpenAPI spec, SDK |

### Ключевые решения для мультиплатформенности

1. **Domain logic** должен быть в `packages/core` — независим от UI
2. **API layer** должен быть абстрагирован — разные транспорты для разных платформ
3. **State management** должен поддерживать offline-first для Desktop

---

## 10. Итоговая матрица рисков

| Риск | Вероятность | Влияние | Приоритет |
|------|-------------|---------|-----------|
| Circular dependency client↔auth | Высокая | Среднее | 🔴 High |
| Отсутствие UI компонентов | Высокая | Высокое | 🔴 High |
| Нет Backend реализации | Высокая | Критическое | 🔴 High |
| XSS через localStorage | Средняя | Высокое | 🟡 Medium |
| Retry bug (4xx detection) | Высокая | Низкое | 🟡 Medium |
| Нет error boundaries | Высокая | Среднее | 🟡 Medium |
| Нет тестов | Высокая | Высокое | 🟡 Medium |
| Bundle size не контролируется | Средняя | Среднее | 🟢 Low |
