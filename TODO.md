# TODO.md
# YouTube Research OS — Задачи

> Последнее обновление: 2026-06-27
> Версия в работе: v0.1

---

## 🔴 КРИТИЧНО — Блокеры (делать прямо сейчас)

### [BUG] Retry logic в main.tsx
```typescript
// ❌ Текущий код — баг
retry: (failureCount, error) => {
  if (error instanceof Error && error.message.includes('4')) return false;
  return failureCount < 2;
}

// ✅ Исправить на:
retry: (failureCount, error: unknown) => {
  const status = (error as { response?: { status?: number } })?.response?.status;
  if (status && status >= 400 && status < 500) return false;
  return failureCount < 2;
}
```
**Файл**: `apps/web/src/app/main.tsx`

---

### [ARCH] Circular Dependency: client.ts ↔ use-auth-store.ts

**Проблема**: Взаимная зависимость через dynamic import — хрупко.

**Решение**: Callback injection при инициализации.

```typescript
// apps/web/src/shared/api/client.ts — добавить метод
configure(options: { onRefreshRequired: () => Promise<void> }) {
  this.refreshFn = options.onRefreshRequired;
}

// apps/web/src/app/main.tsx — добавить после создания store
apiClient.configure({
  onRefreshRequired: () => useAuthStore.getState().refreshSession(),
});
```
**Файлы**: `client.ts`, `main.tsx`

---

### [MISSING] Нет AuthCallbackPage

`redirectUri: window.location.origin + '/auth/callback'` ведёт на несуществующую страницу.

Нужно создать:
- `apps/web/src/features/auth/pages/AuthCallbackPage.tsx`
- Добавить маршрут `/auth/callback` в `App.tsx`

**Логика**: Получить `?code=` из URL → вызвать `loginWithGoogle(code)` → redirect на `/dashboard`

---

### [MISSING] UI компоненты блокируют запуск

Все страницы lazy-loaded, но их файлов нет. Приложение упадёт при любом роуте.

Приоритет создания:
1. `shared/components/layout/AppLayout.tsx`
2. `shared/components/layout/AuthLayout.tsx`
3. `shared/components/ui/PageLoader.tsx`
4. `features/auth/pages/LoginPage.tsx`
5. `features/dashboard/pages/DashboardPage.tsx` (заглушка)
6. `features/channel-analysis/pages/ChannelAnalysisPage.tsx`

---

### [MISSING] Backend не реализован

Без backend frontend ничего не может. Создать минимальный Express/Fastify сервер:

- [ ] `apps/backend/` — базовая структура
- [ ] Auth endpoints (`/api/v1/auth/google`, `/refresh`, `/logout`)
- [ ] Channel CRUD endpoints
- [ ] `packages/shared-types/` — общие типы

---

## 🟡 ВАЖНО — Следующий спринт

### [IMPROVE] getStoredToken дублирует логику Zustand

```typescript
// client.ts — текущее (читает localStorage напрямую)
private getStoredToken(): string | null {
  const stored = localStorage.getItem('ycos-auth');
  // ...
}
```

Это дублирование ключа `'ycos-auth'` и структуры данных.

**Решение**: После разрыва circular dependency — передавать `getToken` callback через `configure()`:

```typescript
configure(options: {
  getToken: () => string | null;
  onRefreshRequired: () => Promise<void>;
}) {
  this.getTokenFn = options.getToken;
  this.refreshFn = options.onRefreshRequired;
}

// В main.tsx:
apiClient.configure({
  getToken: () => useAuthStore.getState().tokens?.accessToken ?? null,
  onRefreshRequired: () => useAuthStore.getState().refreshSession(),
});
```

---

### [IMPROVE] Нет VITE_API_URL валидации

```typescript
// vite.config.ts или shared/config/env.ts — добавить:
export const config = {
  apiUrl: import.meta.env.VITE_API_URL ?? '',
} as const;

// + в .env.example:
VITE_API_URL=http://localhost:3001
```

---

### [MISSING] Error Boundary

```typescript
// apps/web/src/app/ErrorBoundary.tsx
// Оборачивает весь App, ловит ошибки рендера
// Показывает fallback UI с кнопкой "Перезагрузить"
```

Добавить в `main.tsx` вокруг `<App />`.

---

### [MISSING] React Query Devtools

```typescript
// main.tsx — только для development
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';

// В JSX:
{import.meta.env.DEV && <ReactQueryDevtools initialIsOpen={false} />}
```

---

### [MISSING] useChannelDNA hook

Channel DNA — центральная концепция. Нужен hook заранее:

```typescript
// features/channel-analysis/hooks/use-channel-dna.ts
export function useChannelDNA(channelId: string) {
  return useQuery({
    queryKey: channelKeys.dna(channelId), // уже определён!
    queryFn: async () => {
      const response = await apiClient.get(`/api/v1/channels/${channelId}/dna`);
      return response.data.data;
    },
    enabled: !!channelId,
    staleTime: 1000 * 60 * 30, // DNA меняется редко, 30 мин
  });
}
```

---

### [MISSING] Job polling hook

После `useTriggerAnalysis` нужно отслеживать прогресс:

```typescript
// features/channel-analysis/hooks/use-analysis-job.ts
export function useAnalysisJob(jobId: string | null) {
  return useQuery({
    queryKey: ['analysis-job', jobId],
    queryFn: async () => {
      const response = await apiClient.get(`/api/v1/analysis/jobs/${jobId}`);
      return response.data.data;
    },
    enabled: !!jobId,
    refetchInterval: (data) => {
      // Останавливаем polling когда job завершён
      if (data?.status === 'completed' || data?.status === 'failed') return false;
      return 3000; // 3 секунды
    },
  });
}
```

---

## 🟢 УЛУЧШЕНИЯ — По возможности

### [IMPROVE] TypeScript strict mode

Добавить в `tsconfig.json`:
```json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true
  }
}
```

---

### [IMPROVE] Package.json — добавить missing deps

```json
{
  "dependencies": {
    "@tanstack/react-query-devtools": "^5.25.0"
  }
}
```

---

### [DOCS] Создать .env.example

```bash
# apps/web/.env.example
VITE_API_URL=http://localhost:3001

# apps/backend/.env.example  
DATABASE_URL=postgresql://user:pass@localhost:5432/ycos
REDIS_URL=redis://localhost:6379
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
YOUTUBE_API_KEY=
ANTHROPIC_API_KEY=
```

---

### [ARCH] Добавить feature index.ts exports

Каждая фича должна экспортировать только через `index.ts`:

```typescript
// features/channel-analysis/index.ts
export { useChannels, useChannel, useAddChannel, useRemoveChannel } from './hooks/use-channels.js';
export { useChannelDNA } from './hooks/use-channel-dna.js';
export type { Channel } from './types/channel.types.js';
// НЕ экспортировать внутренние компоненты
```

---

## Чеклист перед v0.1 Release

- [ ] Bug: retry logic исправлен
- [ ] Bug: circular dependency разрешён
- [ ] AuthCallbackPage создана и подключена
- [ ] AppLayout, AuthLayout, PageLoader созданы
- [ ] LoginPage с Google OAuth работает
- [ ] DashboardPage (пустой, но рендерится)
- [ ] ChannelAnalysisPage (список + добавление)
- [ ] Backend: auth endpoints работают
- [ ] Backend: channel CRUD работает
- [ ] shared-types: базовые типы определены
- [ ] .env.example созданы для web и backend
- [ ] README.md с инструкцией по запуску

---

## Технический долг (не забыть в v1.0)

| Долг | Где | Сложность |
|------|-----|-----------|
| localStorage → memory + httpOnly cookie | client.ts, auth-store | Высокая |
| CSP headers | Backend middleware | Средняя |
| Request cancellation (AbortController) | client.ts | Средняя |
| Optimistic updates для mutations | use-channels.ts | Средняя |
| Infinite scroll для списков | ChannelList, VideoList | Средняя |
| Bundle analyzer | vite.config.ts | Низкая |
| Unit tests (Vitest) | Везде | Высокая |
| E2E tests (Playwright) | Critical paths | Высокая |
