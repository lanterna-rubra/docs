// @ts-check
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

// Where the site is served. On GitHub Pages the deploy workflow gives both, from the
// repository's Pages settings — so the site works under any repository name, and under a
// custom domain. On this machine there is neither, and the site is at /.
const site = process.env.SITE_URL || undefined;
const base = process.env.BASE_PATH || undefined;

// https://astro.build/config
export default defineConfig({
	site,
	base,
	integrations: [
		starlight({
			title: 'Lanterna Rubra',
			description:
				'Repository hygiene as code: an organization writes its standards as tested recipes, and Lanterna Rubra holds every repository to them.',
			social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/lanterna-rubra/lanterna-rubra' }],
			// The date under each page is the date of the last commit that changed it.
			lastUpdated: true,
			customCss: ['./src/styles/custom.css'],
			// One group for each kind of page. A group lists the files of its directory under
			// src/content/docs: a new file is a new page, with no change here. The order within a
			// group is by `sidebar.order` in a page's frontmatter, then by file name.
			sidebar: [
				{ label: 'Start here', items: [{ autogenerate: { directory: 'start' } }] },
				{ label: 'Guides', items: [{ autogenerate: { directory: 'guides' } }] },
				{ label: 'Examples', items: [{ autogenerate: { directory: 'examples' } }] },
				{ label: 'Best practices', items: [{ autogenerate: { directory: 'practices' } }] },
			],
		}),
	],
});
