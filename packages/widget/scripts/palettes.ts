import { writeFileSync } from "node:fs";
import { paletteCss } from "../src/palette-css.ts";

const target = new URL("../src/styles/palettes.css", import.meta.url);
writeFileSync(target, paletteCss());
console.log(`wrote ${target.pathname}`);
