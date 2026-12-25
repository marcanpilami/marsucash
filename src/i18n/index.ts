import { fr } from './fr.ts';

export type MessageKey = keyof typeof fr;
export type Messages = Record<MessageKey, string>;

/** To add English: create en.ts exporting `en: Messages`, and list it here. */
const languages: Record<string, Messages> = { fr };

const locale = 'fr';
const messages = languages[locale]!;

export const t = (key: MessageKey): string => messages[key];

const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' });
export const formatMoney = (amount: number): string => money.format(amount);
