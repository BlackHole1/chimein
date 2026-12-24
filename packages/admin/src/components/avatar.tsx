import { authorHue, authorInitial } from "@chimein-js/core";
import { UserIcon } from "lucide-react";
import type { CSSProperties } from "react";

/** The color comes from the name the way it does on the site, so a reader looks the same in both. */
export function Avatar({
  name,
  className = "size-9",
}: {
  name: string | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`avatar grid shrink-0 select-none place-items-center rounded-full font-medium text-sm ${className}`}
      style={name === null ? undefined : ({ "--hue": authorHue(name) } as CSSProperties)}
    >
      {name === null ? <UserIcon className="size-4 opacity-60" /> : authorInitial(name)}
    </span>
  );
}
