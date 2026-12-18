export type VisitOutcome =
  | 'sale_made'
  | 'restock_needed'
  | 'closed'
  | 'follow_up'
  | 'no_interest';

export type SyncStatus = 'pending' | 'syncing' | 'synced' | 'failed';

/**
 * Allows the app to use live device connectivity (`auto`) or simulate
 * signal drops (`offline`, `flaky`, `online`) for easy field/demo testing.
 */
export type NetworkMode = 'auto' | 'offline' | 'flaky' | 'online';

export interface Visit {
  id: string;
  shopName: string;
  outcome: VisitOutcome;
  note: string;
  photoUri?: string;
  createdAt: string;
  /** Local calendar date (YYYY-MM-DD) used for Today's Visits filtering. */
  visitDate: string;
  syncStatus: SyncStatus;
  syncAttempts: number;
  lastSyncError?: string;
  nextRetryAt?: string;
  syncedAt?: string;
}

export interface NewVisitInput {
  shopName: string;
  outcome: VisitOutcome;
  note: string;
  photoUri?: string;
}

export interface OutcomeOption {
  value: VisitOutcome;
  label: string;
  badgeBg: string;
  badgeText: string;
}

export const OUTCOME_OPTIONS: OutcomeOption[] = [
  {
    value: 'sale_made',
    label: 'Sale Made',
    badgeBg: '#DCFCE7',
    badgeText: '#166534',
  },
  {
    value: 'restock_needed',
    label: 'Restock Needed',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
  },
  {
    value: 'follow_up',
    label: 'Follow-Up',
    badgeBg: '#DBEAFE',
    badgeText: '#1E40AF',
  },
  {
    value: 'closed',
    label: 'Shop Closed',
    badgeBg: '#F1F5F9',
    badgeText: '#475569',
  },
  {
    value: 'no_interest',
    label: 'No Interest',
    badgeBg: '#FEE2E2',
    badgeText: '#991B1B',
  },
];

export function getOutcomeMeta(outcome: VisitOutcome): OutcomeOption {
  return (
    OUTCOME_OPTIONS.find(option => option.value === outcome) ?? OUTCOME_OPTIONS[0]
  );
}
