# Changelog

## 0.2.0 (unreleased)
- Rewritten from scratch. Épuré no longer restyles Elastic: it has its own templates, its own CSS built with
  Tailwind CSS v4 (build time only, the compiled file is committed) and a small `epure.js`.
- New: login, three-pane mail (sidebar, list cards, preview card), message view, compose, contacts.
- New: mobile layout with drawer, full-screen panes, bottom navigation and a compose button.
- New: dark mode that follows the system or the toggle in the account menu, configurable accent colour
  (`$config['epure_accent']`).
- Settings pages and plugin screens still fall back to Elastic (`extends: elastic`) until they get their own templates.
- Licence changed to MIT.

## 0.1.0
- First pass: an Elastic restyle. Replaced by 0.2.0.
