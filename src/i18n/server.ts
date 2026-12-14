import { cookies } from 'next/headers';
import { languageCookie, translators } from './translate';

export async function getTranslation() {
  const language = (await cookies()).get(languageCookie)?.value;
  return language === 'en' ? translators.en : translators.th;
}
