# @chimein-js/core

Config, validation, word counting, i18n and the HTML renderer shared by every part of chimein. Use it to bake comments into the pages of a JavaScript based site generator.

```ts
import { fetchExport, renderPage } from "@chimein-js/core";

const api = "https://comments.example.com";
const data = await fetchExport(api); // once per build
const html = renderPage(data, { api, page: "/posts/hello/" });
```

Part of [chimein](https://github.com/BlackHole1/chimein), comments for your personal blog on your own
Cloudflare account. See the [documentation](https://github.com/BlackHole1/chimein#documentation).
