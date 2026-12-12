import { useEffect, useId, useMemo, useState, type ChangeEvent } from "react";

import {
  getLanguageLabel,
  isLanguageCode,
  isLocaleId,
  LANGUAGE_CODES,
  LOCALES,
  LOCALE_CHANGE_EVENT,
  LOCALE_IDS,
  LOCALE_STORAGE_KEY,
  setLocale,
  type LocaleChangeDetail,
} from "@/lib/locale";

export interface LocaleSwitcherProps {
  className?: string;
}

function readStoredValue(): string {
  try {
    return window.localStorage.getItem(LOCALE_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

/**
 * Language selector (120+ languages). The four English locales come first
 * (they also drive currency); every other entry is a UI language. Choice
 * persists via setLocale (localStorage + cookie) and syncs across mounted
 * switchers through the "sj-locale-change" event. Styles live in the
 * .locale-switcher block at the end of index.css.
 */
export function LocaleSwitcher({ className }: LocaleSwitcherProps) {
  const selectId = `sj-locale-${useId().replace(/:/g, "")}`;
  const [value, setValue] = useState<string>(() => readStoredValue());
  const languageOptions = useMemo(
    () =>
      LANGUAGE_CODES.filter((code) => code !== "en").map((code) => ({
        code,
        label: getLanguageLabel(code),
      })),
    [],
  );

  useEffect(() => {
    const syncFromEvent = (event: Event) => {
      const detail = (event as CustomEvent<LocaleChangeDetail>).detail;
      if (detail?.locale) {
        setValue(String(detail.locale));
        return;
      }
      setValue(readStoredValue());
    };
    const syncFromStorage = () => setValue(readStoredValue());
    window.addEventListener(LOCALE_CHANGE_EVENT, syncFromEvent);
    window.addEventListener("storage", syncFromStorage);
    return () => {
      window.removeEventListener(LOCALE_CHANGE_EVENT, syncFromEvent);
      window.removeEventListener("storage", syncFromStorage);
    };
  }, []);

  const handleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value;
    if (!isLocaleId(next) && !isLanguageCode(next)) {
      return;
    }
    setLocale(next);
    setValue(next);
  };

  const displayValue =
    value && (isLocaleId(value) || isLanguageCode(value)) ? value : "en-US";

  return (
    <div className={className ? `locale-switcher ${className}` : "locale-switcher"}>
      <label htmlFor={selectId} className="locale-switcher-label">
        <span className="sr-only">Language</span>
        <span className="locale-switcher-label-text" aria-hidden="true">
          Language
        </span>
      </label>
      <select
        id={selectId}
        className="locale-switcher-select"
        value={displayValue}
        onChange={handleChange}
        data-testid="locale-switcher"
        title="Language"
      >
        {LOCALE_IDS.map((id) => (
          <option key={id} value={id}>
            {LOCALES[id].label} ({LOCALES[id].currency})
          </option>
        ))}
        {languageOptions.map(({ code, label }) => (
          <option key={code} value={code}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}
