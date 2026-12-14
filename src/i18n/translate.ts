import en from './en.json';
import th from './th.json';

import { translator } from './translator';
export type { Language } from './translator';

export const languageCookie = 'inventory-language';
export const translators = { th: translator('th', th), en: translator('en', en) };
