import { EllipsisIcon, LogOutIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { useDict } from "../i18n/index.ts";
import { commentsHref, reportsHref } from "../lib/route.ts";
import type { Route } from "../lib/route.ts";
import { LanguageItems } from "./language-items.tsx";

interface Props {
  view: Route["view"];
  onChooseLocale: (locale: string) => void;
  onSignOut: () => void;
}

export function Header({ view, onChooseLocale, onSignOut }: Props) {
  const t = useDict();
  const current = (name: Route["view"]) => (view === name ? "page" : undefined);
  const tab =
    "text-muted-foreground hover:text-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground";
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-4">
        <span className="font-semibold max-sm:sr-only">chimein</span>
        <nav aria-label="chimein" className="flex gap-5 text-sm">
          <a aria-current={current("reports")} className={tab} href={reportsHref()}>
            {t.nav.reports}
          </a>
          <a aria-current={current("comments")} className={tab} href={commentsHref()}>
            {t.nav.comments}
          </a>
        </nav>
        <Menu>
          <MenuTrigger
            render={
              <Button
                aria-label={t.nav.menu}
                className="-me-2 ms-auto"
                size="icon"
                variant="ghost"
              />
            }
          >
            <EllipsisIcon aria-hidden="true" />
          </MenuTrigger>
          <MenuPopup align="end" className="min-w-44">
            <LanguageItems onChoose={onChooseLocale} />
            <MenuSeparator />
            <MenuItem onClick={onSignOut}>
              <LogOutIcon aria-hidden="true" />
              {t.nav.signOut}
            </MenuItem>
          </MenuPopup>
        </Menu>
      </div>
    </header>
  );
}
