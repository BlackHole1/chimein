import { MenuGroup, MenuGroupLabel, MenuRadioGroup, MenuRadioItem } from "@/components/ui/menu";
import { dicts, useDict } from "../i18n/index.ts";

export function LanguageItems({ onChoose }: { onChoose: (locale: string) => void }) {
  const t = useDict();
  return (
    <MenuGroup>
      <MenuGroupLabel>{t.nav.language}</MenuGroupLabel>
      <MenuRadioGroup onValueChange={(value) => onChoose(String(value))} value={t.locale}>
        {dicts.map((dict) => (
          <MenuRadioItem closeOnClick key={dict.locale} lang={dict.locale} value={dict.locale}>
            {dict.name}
          </MenuRadioItem>
        ))}
      </MenuRadioGroup>
    </MenuGroup>
  );
}
