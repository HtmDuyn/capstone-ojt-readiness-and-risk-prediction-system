import type { PoolClient } from 'pg';
import { countOccupiedSlots, refreshPositionSlots } from './position-capacity.repository';

export async function occupied(client: PoolClient, positionId: number): Promise<number> {
  return (await countOccupiedSlots(client, positionId)).rows[0].n;
}

export async function refreshSlots(client: PoolClient, positionId: number): Promise<void> {
  await refreshPositionSlots(client, positionId);
}
