import { useEffect, useId, useState, type ChangeEvent } from "react";

import {
  detectLocale,
  isLocaleId,
  LOCALES,
  LOCALE_CHANGE_EVENT,
  LOCALE_IDS,
  setLocale,
  type LocaleChangeDetail,
  type LocaleId,
} from "@/lib/locale";

export interface LocaleSwitcherProps {
  className?: string;
}

/**
 * Compact locale/currency selector. Changing the value persists the
 * locale (localStorage + cookie via setLocale) and updates every mounted
 * switcher through the "sj-locale-change" event, with no page reload.
 * Styles live in the .locale-switcher block at the end of index.css.
 */
export function LocaleSwitcher({ className }: LocaleSwitcherProps) {
  const selectId = `sj-locale-${useId().replace(/:/g, "")}`;
  const [locale, setLocaleState] = useState<LocaleId>(() => detectLocale());

  useEffect(() => {
    const syncFromEvent = (event: Event) => {
      const detail = (event as CustomEvent<LocaleChangeDetail>).detail;
      if (detail && isLocaleId(detail.locale)) {
        setLocaleState(detail.locale);
        return;
      }
      setLocaleState(detectLocale());
    };
    const syncFromStorage = () => {
      setLocaleState(detectLocale());
    };
    window.addEventListener(LOCALE_CHANGE_EVENT, syncFromEvent);
    window.addEventListener("storage", syncFromStorage);
    return () => {
      window.removeEventListener(LOCALE_CHANGE_EVENT, syncFromEvent);
      window.removeEventListener("storage", syncFromStorage);
    };
  }, []);

  const handleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value;
    if (!isLocaleId(next)) {
      return;
    }
    // Persists to localStorage + cookie and dispatches sj-locale-change,
    // which also syncs any other mounted switcher. No reload needed.
    setLocale(next);
    setLocaleState(next);
  };

  return (
    <div className={className ? `locale-switcher ${className}` : "locale-switcher"}>
      <label htmlFor={selectId} className="locale-switcher-label">
        <span className="sr-only">Language and currency</span>
        <span className="locale-switcher-label-text" aria-hidden="true">
          Region
        </span>
      </label>
      <select
        id={selectId}
        className="locale-switcher-select"
        value={locale}
        onChange={handleChange}
        data-testid="locale-switcher"
        title={LOCALES[locale].label}
      >
        {LOCALE_IDS.map((id) => (
          <option key={id} value={id}>
            {LOCALES[id].label} ({LOCALES[id].currency})
          </option>
        ))}
      </select>
    </div>
  );
}
