import "server-only";
import { cookies } from "next/headers";
import { localeCookie, normalizeLocale, translate } from "./copy";
/** Only use on request-rendered pages. Static pages use Copy or a client view. */
export async function getRequestLanguage() {
  return normalizeLocale((await cookies()).get(localeCookie)?.value);
}
export async function getServerCopy() {
  const locale = await getRequestLanguage();
  return (english: string, roman?: string) => translate(locale, english, roman);
}
