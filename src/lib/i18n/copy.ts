import { workspaceCopy } from "./workspace-copy";
import { legacyCopy } from "./legacy";
export const localeCookie = "shopiq-display-language";
export const storageKey = "shopiq:workspace-labels";
export type DisplayLocale = "en" | "ur-Latn";
export const normalizeLocale = (input: unknown): DisplayLocale => input === "ur-Latn" ? input : "en";
/** For authored UI copy only. Never pass customer, shop, product, SKU or AI content. */
export function translate(locale: DisplayLocale, english: string, roman?: string): string {
  if (locale === "en" || !english) return english;
  if (roman !== undefined) return roman;
  const key = english.trim();
  const table = Object.hasOwn(workspaceCopy, key) ? workspaceCopy : legacyCopy;
  if (!Object.hasOwn(table, key)) return english;
  const start = english.indexOf(key);
  return english.slice(0, start) + table[key] + english.slice(start + key.length);
}
