/** Writes the design tokens into the web and the native stylesheets. */
import { writeFileSync } from "node:fs";

import { renderNativeCss, renderWebCss } from "../src/lib/design/css";

writeFileSync(new URL("../src/styles/tokens.css", import.meta.url), renderWebCss());
writeFileSync(new URL("../app/src/theme.css", import.meta.url), renderNativeCss());
console.log("Wrote src/styles/tokens.css and app/src/theme.css");
