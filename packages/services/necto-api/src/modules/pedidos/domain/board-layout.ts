import { InvalidPedidosDataError } from './errors';

export const DEFAULT_BOARD_STAGE_IDS = ['new', 'confirmed', 'preparing', 'ready', 'in_transit'] as const;
export const MAX_BOARD_COLUMNS = 15;

export interface OrderBoardColumn {
  id: string;
  label: string;
  color: string;
  isDefault: boolean;
}

export interface OrderBoardLayout {
  version: number;
  columns: OrderBoardColumn[];
}

function invalid(reason: string): never {
  throw new InvalidPedidosDataError({ columns: [reason] });
}

export function validateBoardLayout(columns: OrderBoardColumn[]): OrderBoardColumn[] {
  if (!Array.isArray(columns) || columns.length > MAX_BOARD_COLUMNS) invalid('Expected at most 15 columns');
  const missing = new Set<string>(DEFAULT_BOARD_STAGE_IDS);
  const ids = new Set<string>();
  const labels = new Set<string>();
  const normalized = columns.map(column => {
    if (!column || typeof column.id !== 'string' || typeof column.isDefault !== 'boolean') {
      invalid('Each column must have an identifier and a default flag');
    }
    const { id, color, isDefault } = column;
    if (ids.has(id)) invalid('Duplicate column identifier');
    ids.add(id);
    if (isDefault) {
      if (!missing.delete(id)) invalid('Unknown default column');
    } else if (!/^col_[a-z0-9_-]{1,48}$/.test(id)) {
      invalid('Invalid custom column identifier');
    }
    if (typeof color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(color)) invalid('Invalid column color');
    const label = typeof column.label === 'string' ? column.label.trim() : '';
    const key = label.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    if (!key || [...label].length > 40) invalid('Column names must contain 1 to 40 characters');
    if (labels.has(key)) invalid('Duplicate column name');
    labels.add(key);
    return { id, label, color, isDefault };
  });
  if (missing.size) invalid('Missing required board columns');
  return normalized;
}

export abstract class PedidosBoardLayoutRepository {
  abstract get(businessId: string): Promise<OrderBoardLayout | null>;
  abstract save(
    businessId: string, expectedVersion: number, columns: OrderBoardColumn[], updatedBy: string, now: Date,
  ): Promise<OrderBoardLayout>;
}
