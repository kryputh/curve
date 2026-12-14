import { Globe } from "lucide-react";
import "flag-icons/css/flag-icons.min.css";

import codes from "./ui/geo-visitors-utils/country-codes.json";
const countryCodes: Record<string, string> = codes;

export function CountryFlag({ name }: { name: string }) {
  const code = countryCodes[name];
  return code ? (
    <span
      className={`fi fi-${code} geo-country-flag`}
      role="img"
      aria-label={`${name} flag`}
    />
  ) : (
    <Globe size={16} aria-hidden="true" className="geo-country-flag" />
  );
}
