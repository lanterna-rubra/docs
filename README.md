# Lanterna Rubra — the documentation site

The documentation of [Lanterna Rubra](https://github.com/lanterna-rubra/lanterna-rubra) — its
guides, reference, examples and best practices — as a site: <https://lanterna-rubra.github.io/docs/>.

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
| `src/assets/` | Pictures a page shows: the screenshots, the badge. |
| `astro.config.mjs` | The site's title, its sidebar, where it is served, and the version of Lanterna Rubra it is written for. |
| `src/styles/custom.css` | The site's colors. |
| `public/` | Files served as they are: the favicon. |
| `.github/workflows/deploy.yml` | Builds every pull request; publishes `main`. |

## Adding a page

Put a `.md` or `.mdx` file in one of the sidebar's directories and it appears in that group:

| Directory | Group | What belongs there |
|---|---|---|
| `start` | Start here | What the product is, and the first half hour with it. |
| `guides` | Guides | One task from start to finish: writing recipes, applying standards, fixes, the web UI and the API. |
| `server` | Run the server | Installing, connecting, operating and upgrading an installation. |
| `reference` | Reference | Complete and dry: every command, field, setting, endpoint and metric. |
| `examples` | Examples | Recipes, policies and a whole control repo to copy from. |
| `practices` | Best practices | What holds up in use. |

A guide shows the common cases and links to the reference for the rest; the reference does
not teach.

```md
---
title: The title of the page
description: One sentence, shown to search engines and in link previews.
sidebar:
  order: 2
---

The page.
```

Link from one page to another with a path relative to the page's own address, not one that
begins with `/`: the published site lives under `/docs`, and a path from the root leaves it.
From `guides/policies.md`, a page of the same group is `../exemptions/` and a page of another
is `../../reference/policy-files/`.

## The version

A page never names a version of Lanterna Rubra by hand where a command, an image or a link
needs one. It writes `%LR_VERSION%`:

```md
docker pull ghcr.io/lanterna-rubra/lanterna-rubra:%LR_VERSION%
```

and the build puts in its place the `LR_VERSION` of `astro.config.mjs`. When Lanterna Rubra is
released, change that one line — and add what the release changed to the pages it concerns,
and to `server/upgrading.md`. The token is not read in a page's frontmatter.

## Publishing

A push to `main` builds the site and publishes it to GitHub Pages. The workflow asks Pages
where the repository is served and builds for that address, so nothing changes here if the
repository is renamed or given a domain of its own.
