// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { useContext } from 'react';
import { I18nContext, type Lang } from './i18n-context';
import catalog from './product-copy.catalog.json';

const messages: Record<Lang, Record<string, string>> = catalog;

/** Translates fixed public interface copy without altering public projection records. */
export function useProductCopy() {
  const lang = useContext(I18nContext)?.lang ?? 'vi';
  return (source: string): string => {
    const key = source.replace(/\s+/g, ' ').trim();
    return Object.hasOwn(messages[lang], key) ? messages[lang][key] : source;
  };
}
