# kankan-users

The public website for KanKan: https://getkankan.com

Static pages served by GitHub Pages. No build step, no server, no cookies, no third-party scripts.

- `index.html`: home page
- `support.html`: help and FAQ
- `privacy.html`: privacy policy
- `terms.html`: Terms of Service (app, connector, website)
- `connect.html`: how to connect AI assistants through the KanKan connector (relay.getkankan.com)
- `mentions-legales.html`: legal notice
- `de/`, `es/`, `es-mx/`, `fr/`, `it/`, `nl/`, `pt-br/`, `ja/`, `ko/`, `zh-hans/`: home and support pages in 10 languages (hreflang links, language switcher in the footer). French also has `fr/conditions.html` (Terms) and `fr/confidentialite.html` (Privacy); for consumers residing in France the French version prevails. Other legal pages, connect and contact stay English only.
- `directory-kit/`: listing assets for AI assistant directories. Not part of the site: `_config.yml` excludes it from GitHub Pages.
- `sitemap.xml`, `robots.txt`: sitemap with hreflang alternates
- `contact.html` + `contact.js`: "Report a problem". The page reads a report from the link the app opens, shows it, and lets you copy it and email it to support@getkankan.com. The page sends nothing itself. The format is in `CONTRACT.md`.

Published by DECEMBER CAPITAL. Contact: support@getkankan.com
