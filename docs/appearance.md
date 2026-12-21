# Appearance

**English** | [简体中文](zh-CN/appearance.md) | [繁體中文](zh-TW/appearance.md) | [日本語](ja/appearance.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/themes-dark.png">
  <img src="assets/themes-light.png" alt="The 10 themes" width="100%">
</picture>

Two independent choices: a **theme** decides the layout, a **palette** decides the colors. All of
it is CSS on the same markup, so the baked HTML never changes when you switch.

| Option    | Attribute on the section | Default          | Meaning                                               |
| --------- | ------------------------ | ---------------- | ----------------------------------------------------- |
| `theme`   | `data-chimein-theme`     | `"plaintext"`    | Layout                                                |
| `light`   | `data-chimein-light`     | `"github-light"` | Palette on a light page                               |
| `dark`    | `data-chimein-dark`      | `"github-dark"`  | Palette on a dark page                                |
| `palette` | `data-chimein-palette`   |                  | Pins one palette and ignores `light` and `dark`       |
| `boxed`   | `data-chimein-boxed`     | `false`          | Paint the palette's own background behind the section |

The options are props in Astro, keys of `[params.chimein]` in Hugo, attributes in plain HTML and
query parameters of `/api/comments.html` and `/api/export`. To try every combination, clone the
repository, run `vp run design` and open `design/themes.html`.

## Themes

Each picture shows the theme in the two default palettes, `github-light` and `github-dark`.

### `plaintext`

A mailing list. Monospace, no chrome, replies drawn as a tree of box characters.

![The plaintext theme](assets/theme-plaintext.png)

### `marginalia`

Notes in the margin of the article. Serif, dates hang to the left, lined paper.

![The marginalia theme](assets/theme-marginalia.png)

### `thread`

Round avatars joined by rails, so the shape of the conversation shows at a glance.

![The thread theme](assets/theme-thread.png)

### `stamp`

Thick outlines and hard shadows, with buttons that press down.

![The stamp theme](assets/theme-stamp.png)

### `bubble`

A chat. Every comment is a speech bubble and the form is a message bar.

![The bubble theme](assets/theme-bubble.png)

### `card`

A soft card for every comment. Replies are smaller cards hanging from a rail.

![The card theme](assets/theme-card.png)

### `timeline`

A rail with a dot for every comment and the date leading, like a changelog.

![The timeline theme](assets/theme-timeline.png)

### `compact`

Dense, for long discussions. One small line of meta and indent guides for depth.

![The compact theme](assets/theme-compact.png)

### `forum`

An issue tracker. The avatar stands outside a box with a header strip.

![The forum theme](assets/theme-forum.png)

### `quote`

Every comment is a pull quote behind a bar, signed underneath.

![The quote theme](assets/theme-quote.png)

### Type

A theme sets `--chimein-font`, `--chimein-font-size` and `--chimein-line-height`; override them on
`.chimein` to use your site's type, for example `--chimein-font: inherit`. The themes name their
Chinese, Japanese and Korean fonts through `--chimein-cjk` and `--chimein-cjk-serif`, which follow
the language of the section.

## Palettes

![The 10 palettes](assets/palettes.png)

Light: `github-light`, `solarized-light`, `gruvbox-light`, `catppuccin-latte`, `rose-pine-dawn`.
Dark: `github-dark`, `dracula`, `nord`, `catppuccin-mocha`, `gruvbox-dark`.

They follow the color schemes of the same names: [GitHub](https://primer.style/),
[Solarized](https://ethanschoonover.com/solarized/), [Gruvbox](https://github.com/morhetz/gruvbox),
[Catppuccin](https://catppuccin.com/), [Rosé Pine](https://rosepinetheme.com/),
[Dracula](https://draculatheme.com/) and [Nord](https://www.nordtheme.com/). Where a scheme's own
color is too faint for small text on its background, it was made darker or lighter with the hue
kept. `packages/widget/src/palettes.ts` lists every such change.

**Light or dark** is decided by what is painted behind the comments. The stylesheet starts from the
page's own `color-scheme` and the usual switches on an ancestor (`.dark`, `data-theme="dark"`,
`data-bs-theme`, `data-mode`). Then the widget reads the real background color and corrects it, also
when your site toggles later. So a page that turns dark through a media query alone is right as soon
as the script has run; declare `color-scheme: light dark` on `:root` to make it right without the
script too. To decide yourself, set `data-chimein-scheme="light"` or `"dark"` on the section, or pin
a `palette`.

## Your own palette

The [playground](https://chimein.bugs.cc/playground/) does this in the browser: pick the colors, see the contrast, copy
the CSS.

A palette is six custom properties. Rules on `.chimein` always win over the built-in palettes,
whatever the order of the stylesheets:

```css
/* Adjust the default palettes */
.chimein {
  --chimein-light-accent: #0b57a4;
  --chimein-dark-accent: #7fb2ff;
}

/* Or add a palette and select it with light="brand" */
.chimein[data-chimein-light="brand"] {
  --chimein-light-bg: #fffdf7;
  --chimein-light-text: #22201c;
  --chimein-light-muted: #6b665c;
  --chimein-light-border: #d6d0c2;
  --chimein-light-accent: #9a3b0c;
  --chimein-light-danger: #a52a1c;
}
```

A dark palette sets the same six properties with the `--chimein-dark-` prefix. The built-in
palettes live in `packages/widget/src/palettes.ts`.

For every theme to stay readable, give the text a contrast of 7 against the background, and the
muted, accent and danger colors 4.5 with a little to spare: themes also put them on
`--chimein-surface`, which is the background with 6% of the text color mixed in.

## Your own theme

Themes use no colors of their own, only the palette: `--chimein-bg`, `--chimein-text`,
`--chimein-muted`, `--chimein-border`, `--chimein-accent`, `--chimein-danger`, and the derived
`--chimein-field`, `--chimein-surface` and `--chimein-on-accent`. A theme name that chimein does not
know gets the bare skeleton (stacked comments, unstyled controls), which is the starting point for
your own:

```css
.chimein[data-chimein-theme="mine"] {
  --chimein-font: Georgia, serif;

  .chimein-comment {
    border-block-start: 1px solid var(--chimein-border);
  }
  .chimein-button {
    background: var(--chimein-accent);
    color: var(--chimein-on-accent);
  }
}
```

To adjust a built-in theme instead, name the theme in your selector. A theme's own rules are
more specific than a plain `.chimein .chimein-avatar`, so that would only win for properties the
theme leaves alone:

```css
.chimein[data-chimein-theme="thread"] .chimein-avatar {
  border-radius: 4px;
}
```

The built-in themes in `packages/widget/src/styles/themes/` are 130 to 280 lines each and make good
templates.

The stylesheet relies on `light-dark()` and CSS nesting: Chrome and Edge 123+, Firefox 120+,
Safari 17.5+.
