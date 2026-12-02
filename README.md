# Épuré

A clean, modern skin for [Roundcube Webmail](https://roundcube.net) 1.7. Neutral palette, one accent colour you set
yourself, light and dark mode, and a layout that works on desktop and phone.

Épuré has its own templates and its own CSS (built with Tailwind CSS v4 at development time; nothing is loaded from a
CDN, and the Inter font is bundled). Settings pages and plugin screens still use Elastic as a fallback for now.

## Install

Pick one.

**Composer** (in the Roundcube directory):

```sh
composer require danang-id/epure
```

**Git**:

```sh
cd /path/to/roundcube/skins
git clone https://github.com/danang-id/roundcube-skin-epure.git epure
```

Then in `config/config.inc.php`:

```php
$config['skin'] = 'epure';
$config['epure_accent'] = '#2563eb';   // optional, any CSS hex colour
```

Elastic must stay installed (it ships with Roundcube). Users can also pick the skin in Settings, Preferences, User Interface.

## Customise

| Setting | Effect |
| --- | --- |
| `$config['epure_accent']` | Accent colour for buttons, selection and links. Default `#2563eb`. |
| `images/logo.svg` | Wordmark on the login page. `images/logo-dark.svg` is not used by the new layout. |
| `$config['product_name']` | Name shown next to the é in the sidebar. |

Dark mode follows the system by default; the account menu has a toggle that is remembered in a cookie.

## Develop

Needs Node 18+ and [pnpm](https://pnpm.io) (`corepack enable` picks the pinned version).

```sh
pnpm install
pnpm build    # Tailwind -> styles/epure.min.css and styles/embed.min.css, plus the icon CSS
pnpm check    # rebuilds into a temp file and fails if the committed CSS is out of date
```

Try it in a browser (needs Docker). This starts Roundcube with the skin mounted and a throwaway mail server:

```sh
docker compose -f dev/compose.yaml up
# http://localhost:8080  ->  log in as dan@example.test with any password
```

Layout of the source:

- `templates/`: Roundcube templates (login, mail, message, compose, address book, contact) and `includes/`
- `src/`: CSS (`tokens.css` holds the design tokens, `mail.css`, `message.css`, `components.css`, `mobile.css`, `login.css`)
- `epure.js`: menus, dark mode toggle, avatars, filters chips, mobile drawer
- `scripts/icons.mjs`: icon set, turned into CSS masks by `scripts/build.mjs`

The compiled `styles/*.min.css` are committed so a plain `git clone` works. After changing `src/` or `templates/`, run
`pnpm build` and commit the result.

## Status

Done: login, mail list and preview, message view, compose, contacts, mobile layout, light and dark.
Not yet: Épuré versions of the settings pages and plugin screens (Elastic is used for those), a reply bar in the
preview, selection checkboxes in the list, print styles.

## Licence

MIT, see `LICENSE`. Inter is under the SIL Open Font License 1.1.
