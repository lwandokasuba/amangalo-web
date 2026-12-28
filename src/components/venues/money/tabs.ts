export const MONEY_TABS = ['today', 'owed', 'received', 'setup'] as const;
export type MoneyTab = (typeof MONEY_TABS)[number];
export const MONEY_TAB_LABEL: Record<MoneyTab, string> = { today: 'Today', owed: 'Owed', received: 'Received', setup: 'MoMo setup' };
