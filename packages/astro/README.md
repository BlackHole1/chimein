# @chimein-js/astro

Astro component that bakes chimein comments into the page at build time and loads the widget.

```astro
---
import Comments from "@chimein-js/astro/Comments.astro";
---

<Comments
  api="https://comments.example.com"
  theme="card"
  light="catppuccin-latte"
  dark="catppuccin-mocha"
/>
```

Part of [chimein](https://github.com/BlackHole1/chimein), comments for your personal blog on your own
Cloudflare account. See the [documentation](https://github.com/BlackHole1/chimein#documentation).
