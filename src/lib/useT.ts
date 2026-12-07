import { useCallback } from 'react';
import { useStore } from '../store/store';
import { charName, issueText, translate, type MsgKey } from './i18n';
import type { DealtCharacter, ValidationIssue } from '../game/types';

export function useT() {
  const lang = useStore((s) => s.settings.lang);
  const t = useCallback((key: MsgKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
  const cn = useCallback((c: Pick<DealtCharacter, 'nameEn' | 'nameMl'>) => charName(lang, c), [lang]);
  const it = useCallback((i: ValidationIssue) => issueText(lang, i), [lang]);
  return { t, cn, it, lang };
}
