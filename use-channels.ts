// ============================================================
// CHANNEL ANALYSIS — React Query hooks
// apps/web/src/features/channel-analysis/hooks/use-channels.ts
// ============================================================

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/client.js';
import type {
  GetChannelsResponse,
  GetChannelResponse,
  AddChannelRequest,
  TriggerChannelAnalysisRequest,
  AnalysisJobResponse,
} from '@ycos/shared-types';

// ─── Query Keys ───────────────────────────────────────────────

export const channelKeys = {
  all: ['channels'] as const,
  list: () => [...channelKeys.all, 'list'] as const,
  detail: (id: string) => [...channelKeys.all, 'detail', id] as const,
  dna: (id: string) => [...channelKeys.all, 'dna', id] as const,
};

// ─── Queries ──────────────────────────────────────────────────

export function useChannels() {
  return useQuery({
    queryKey: channelKeys.list(),
    queryFn: async () => {
      const response = await apiClient.get<GetChannelsResponse>('/api/v1/channels');
      return response.data;
    },
  });
}

export function useChannel(channelId: string) {
  return useQuery({
    queryKey: channelKeys.detail(channelId),
    queryFn: async () => {
      const response = await apiClient.get<GetChannelResponse>(`/api/v1/channels/${channelId}`);
      return response.data.data;
    },
    enabled: !!channelId,
  });
}

// ─── Mutations ────────────────────────────────────────────────

export function useAddChannel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: AddChannelRequest) => {
      const response = await apiClient.post('/api/v1/channels', data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: channelKeys.list() });
    },
  });
}

export function useRemoveChannel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (channelId: string) => {
      await apiClient.delete(`/api/v1/channels/${channelId}`);
    },
    onSuccess: (_data, channelId) => {
      queryClient.invalidateQueries({ queryKey: channelKeys.list() });
      queryClient.removeQueries({ queryKey: channelKeys.detail(channelId) });
    },
  });
}

export function useTriggerAnalysis() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: TriggerChannelAnalysisRequest) => {
      const response = await apiClient.post<{ data: AnalysisJobResponse }>(
        '/api/v1/analysis/trigger',
        data
      );
      return response.data.data;
    },
    onSuccess: (_data, variables) => {
      // Invalidate channel to trigger DNA refresh after job completes
      queryClient.invalidateQueries({
        queryKey: channelKeys.detail(variables.channelId),
      });
    },
  });
}

export function useSyncChannel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (channelId: string) => {
      const response = await apiClient.post(`/api/v1/channels/${channelId}/sync`);
      return response.data;
    },
    onSuccess: (_data, channelId) => {
      queryClient.invalidateQueries({ queryKey: channelKeys.detail(channelId) });
    },
  });
}
