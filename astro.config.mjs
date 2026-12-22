// @ts-check
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

// The release of Lanterna Rubra the site is written for. A page writes %LR_VERSION% wherever
// a command, an image or a link names a version, and the build puts this in its place: a new
// release is a change to this line.
const LR_VERSION = '0.7.0';

// Where the site is served. On GitHub Pages the deploy workflow gives both, from the
// repository's Pages settings — so the site works under any repository name, and under a
// custom domain. On this machine there is neither, and the site is at /.
const site = process.env.SITE_URL || undefined;
const base = process.env.BASE_PATH || undefined;

/**
 * Puts the version in place of %LR_VERSION% in the text, the code and the links of a page.
 * Frontmatter is not read by it: keep the token out of titles and descriptions.
 *
 * It is a plugin of Astro's Markdown processor, added the way Starlight adds its own: an
 * integration that puts it on the processor the site is configured with.
 */
function lrVersion() {
	const fill = (/** @type {string} */ text) =>
		text.replaceAll('%LR_VERSION%', LR_VERSION).replaceAll('%25LR_VERSION%25', LR_VERSION);
	const set = (/** @type {string} */ key) => (/** @type {any} */ node, /** @type {any} */ ctx) => {
		const value = node[key];
		if (typeof value === 'string' && value.includes('LR_VERSION')) ctx.setProperty(node, key, fill(value));
	};
	const plugin = {
		name: 'lr-version',
		text: set('value'),
		inlineCode: set('value'),
		code: set('value'),
		link: set('url'),
		definition: set('url'),
	};
	return {
		name: 'lr-version',
		hooks: {
			'astro:config:setup': (/** @type {any} */ { config }) => {
				config.markdown.processor.options.mdastPlugins.push(plugin);
			},
		},
	};
}

// https://astro.build/config
export default defineConfig({
	site,
	base,
	integrations: [
		lrVersion(),
		starlight({
			title: 'Lanterna Rubra',
			description:
				'Repository standards as code: an organization writes them as tested recipes, and Lanterna Rubra holds every repository to them.',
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
				{ label: 'Run the server', items: [{ autogenerate: { directory: 'server' } }] },
				{ label: 'Reference', collapsed: true, items: [{ autogenerate: { directory: 'reference' } }] },
				{ label: 'Examples', items: [{ autogenerate: { directory: 'examples' } }] },
				{ label: 'Best practices', items: [{ autogenerate: { directory: 'practices' } }] },
			],
		}),
	],
});
