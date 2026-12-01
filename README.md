# Épuré

A clean, neutral skin for [Roundcube Webmail](https://roundcube.net) with light and dark mode and a
configurable accent colour. *Épuré* is French for refined and stripped back, the clean-lines kind of clean.
Everything you type is plain ASCII: the folder, package and config keys are all `epure`.

It is a child skin of Elastic (`"extends": "elastic"`), so every Elastic template, plugin and feature keeps working;
Épuré only restyles it.

- Neutral zinc palette, one accent colour you choose
- Light and dark mode (follows the system, or Elastic's toggle)
- Floating message panels, soft rounded rows, Inter typeface
- The accent is a CSS variable: change it in config, no rebuild

Requires Roundcube 1.7 (tested on 1.7.1), PHP 8.1+, and keep `skins/elastic` in place. A browser with CSS
`color-mix()` and relative colour syntax (Chrome 119, Safari 16.4, Firefox 128 or newer).

## Install

Pick one. The skin folder must be named `epure`.

```sh
# git (recommended: easy to update)
git clone --depth 1 --branch v0.1.0 https://github.com/danang-id/roundcube-skin-epure.git /path/to/roundcube/skins/epure

# or Composer, from the Roundcube root
composer require danang-id/epure

# or a release archive
tar xzf epure-0.1.0.tar.gz -C /path/to/roundcube/skins
```

Update a git install: `git -C skins/epure fetch --tags && git -C skins/epure checkout v0.2.0`.

Docker: put the folder wherever your compose file bind-mounts `skins/epure` (read-only is fine).

## Configure

In `config/config.inc.php`:

```php
$config['skin'] = 'epure';          // make it the default
$config['epure_accent'] = '#2563eb'; // optional, any CSS hex colour; default is blue
```

Logo: replace `images/logo.svg` (login, wordmark), `images/logo-dark.svg` (watermark in dark mode) and
`images/logo-small.svg` (menu mark), or point Roundcube's `skin_logo` option at your own files.

## Develop

```sh
npm install
npm run build        # downloads Roundcube into .cache/ the first time, then writes styles/ and templates/
npm run check        # builds with two different accents and fails on any accent leak
npm run build -- --roundcube /path/to/roundcubemail-1.7.x
```

- `src/_variables.less`: Elastic colour variables (the accent is the single `@accent` sentinel)
- `src/_styles.less`: the design (CSS custom properties `--epure-*`)
- `scripts/build.mjs`: compiles Elastic with these two files, rewrites accent-derived colours to
  `var(--epure-accent)`, and regenerates `templates/` from the Elastic release you build against

The compiled files in `styles/` and `templates/` are committed so a plain `git clone` works. After changing `src/`,
run `npm run build` and commit the result; CI fails if they are out of date.

## Status

First pass. Done: palette, panels, folders, message list, buttons and inputs, popups, login, dark mode, accent.
Not yet: mobile bottom navigation, avatars in the list, compose / settings / contacts review.
