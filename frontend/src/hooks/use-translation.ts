import { useCallback } from 'react';
import { useUserContext } from '@/context/UserContext';
import { t, LanguageCode } from '@/i18n';

export function useTranslation() {
  const { currentUser } = useUserContext();
  const language = (currentUser?.language as LanguageCode) || 'pt-BR';

  const translate = useCallback((key: string, params?: Record<string, string | number>) => {
    return t(language, key, params);
  }, [language]);

  return { t: translate, language };
}
