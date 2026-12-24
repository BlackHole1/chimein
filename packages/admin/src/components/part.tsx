import { useId } from "react";
import type { ReactNode } from "react";

interface Props {
  title: string;
  /** A few quiet words after the title. */
  note?: string;
  /** Links or a control at the end of the title's line. */
  aside?: ReactNode;
  children: ReactNode;
}

/** A titled part of a page. Parts are told apart by space and one line, never by a box. */
export function Part({ title, note, aside, children }: Props) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="pt-8 first:pt-4">
      <header className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-b py-1 text-sm max-sm:pb-2">
        <h2 className="wrap-anywhere font-semibold text-base" id={id}>
          {title}
        </h2>
        {note !== undefined && <span className="text-muted-foreground">{note}</span>}
        {aside !== undefined && <div className="ms-auto flex items-center gap-4">{aside}</div>}
      </header>
      {children}
    </section>
  );
}
