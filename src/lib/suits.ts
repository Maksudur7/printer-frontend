/**
 * Suits an admin uploads for "change clothes" on photos.
 *   GET /v1/suits (active) · GET /v1/suits/admin/all · POST /v1/suits
 *   PATCH /v1/suits/:id · DELETE /v1/suits/:id · GET /v1/suits/:id/image
 */
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/apiClient';
import { env } from '@/lib/env';

export interface Suit {
  id: string;
  name: string;
  active: boolean;
}

/** [left collar, bottom of the neck opening, right collar], image pixels. */
export type NeckPoints = [number, number][];

export const suitImageUrl = (id: string) => `${env.API_URL}/v1/suits/${id}/image`;

/** The value sent as suit_type for an uploaded suit. */
export const suitTypeOf = (id: string) => `custom-${id}`;

const rows = (data: unknown): Suit[] => (Array.isArray(data) ? (data as Suit[]) : []);

export const listSuits = async () => rows((await apiClient.get('/v1/suits')).data);
export const listAllSuits = async () => rows((await apiClient.get('/v1/suits/admin/all')).data);

export async function uploadSuit(file: Blob, name: string, neck: NeckPoints): Promise<void> {
  const form = new FormData();
  form.append('name', name);
  form.append('neck', JSON.stringify(neck));
  form.append('file', file, 'suit.png');
  await apiClient.post('/v1/suits', form, { headers: { 'Content-Type': 'multipart/form-data' } });
}

export const setSuitActive = async (id: string, active: boolean) => {
  await apiClient.patch(`/v1/suits/${id}`, { active });
};

export const deleteSuit = async (id: string) => {
  await apiClient.delete(`/v1/suits/${id}`);
};

/** The suits customers may pick; an empty list while loading or on error. */
export function useSuits(enabled = true): Suit[] {
  const { data } = useQuery({ queryKey: ['suits'], queryFn: listSuits, enabled, staleTime: 60_000 });
  return data ?? [];
}
