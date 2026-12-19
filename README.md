# Lanterna Rubra — the documentation site

The guides, examples and best practices of [Lanterna Rubra](https://github.com/lanterna-rubra/lanterna-rubra),
as a site: <https://lanterna-rubra.github.io/docs/>.

Built with [Starlight](https://starlight.astro.build), on [Astro](https://astro.build), and run
with [Bun](https://bun.sh).

The `docs/` directory of the product's repository is the source of facts — what a setting does,
what a command answers. This site is written for a reader, not copied from it.

## Working on it

```bash
bun install
```

```bash
bun run dev
```

The site is then at <http://localhost:4321>, and a saved page is reloaded by itself.

| Command | What it does |
|---|---|
| `bun run dev` | Serves the site on this machine. |
| `bun run build` | Builds the site into `dist/`, and its search index. A page with wrong frontmatter stops it. |
| `bun run preview` | Serves what `build` made. |

## Where things are

| | |
|---|---|
| `src/content/docs/` | The pages. A file is a page, and its path is its address. |
| `src/content/docs/index.mdx` | The landing page. |
| `astro.config.mjs` | The site's title, its sidebar, and where it is served. |
| `src/styles/custom.css` | The site's colors. |
| `public/` | Files served as they are: the favicon. |
| `.github/workflows/deploy.yml` | Builds every pull request; publishes `main`. |

## Adding a page

Put a `.md` or `.mdx` file in one of the sidebar's directories — `start`, `guides`,
`examples`, `practices` — and it appears in that group:

```md
---
title: The title of the page
description: One sentence, shown to search engines and in link previews.
sidebar:
  order: 2
---

The page.
```

Link from one page to another with a relative path (`../guides/first-recipe/`), not one that
begins with `/`: the published site lives under `/docs`, and a path from the root leaves it.

## Publishing

A push to `main` builds the site and publishes it to GitHub Pages. The workflow asks Pages
where the repository is served and builds for that address, so nothing changes here if the
repository is renamed or given a domain of its own.
