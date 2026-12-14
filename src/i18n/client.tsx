'use client';

import { createContext, useContext, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { languageCookie, translators, type Language } from './translate';

const LanguageContext = createContext<Language>('th');

export function LanguageProvider({ value, children }: { value: Language; children: ReactNode }) {
  return <LanguageContext value={value}>{children}</LanguageContext>;
}

export function useTranslation() {
  return translators[useContext(LanguageContext)];
}

function saveLanguage(language: Language) {
  document.cookie = `${languageCookie}=${language}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

export function LanguageSwitcher() {
  const t = useTranslation();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function changeLanguage(language: Language) {
    if (language === t.language) return;
    saveLanguage(language);
    startTransition(() => router.refresh());
  }

  return (
    <div role="group" aria-label={t('Language')} className="language-switcher">
      {(['th', 'en'] as const).map(language => (
        <button key={language} type="button" lang={language} disabled={pending}
          aria-pressed={t.language === language} onClick={() => changeLanguage(language)}>
          {language === 'th' ? 'ไทย' : 'English'}
        </button>
      ))}
    </div>
  );
}
