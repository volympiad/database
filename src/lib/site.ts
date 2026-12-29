/** Names, links and navigation of the site. */

export const links = {
	github: 'https://github.com/volympiad/database',
	issues: 'https://github.com/volympiad/database/issues',
	home: 'https://volympiad.org',
	judge: 'https://judge.volympiad.org',
	arena: 'https://arena.volympiad.org',
	author: 'https://charlesran.com'
};

export const site = {
	name: 'Virtual Olympiad Database',
	url: 'https://db.volympiad.org',
	description:
		'Search and read math contest problems by contest, topic, difficulty, or words from the text.'
};

export interface NavItem {
	title: string;
	href: string;
	/** The addresses below which a page belongs to this item as well. */
	covers: readonly string[];
}

export const nav: readonly NavItem[] = [
	{ title: 'Search', href: '/search', covers: [] },
	{
		title: 'Contests',
		href: '/competitions',
		covers: ['/competition/', '/contest/', '/problem/']
	},
	{ title: 'About', href: '/about', covers: [] },
	{ title: 'Contribute', href: '/contribute', covers: [] }
];

/** `aria-current` of a menu item: the page itself, or the part of the site it is in. */
export function currentOf({ href, covers }: NavItem, path: string): 'page' | 'true' | undefined {
	if (path === href) return 'page';
	return covers.some((prefix) => path.startsWith(prefix)) ? 'true' : undefined;
}

/** `<title>` for a page: "Search ⸱ Virtual Olympiad Database". */
export const pageTitle = (title?: string) => (title ? `${title} ⸱ ${site.name}` : site.name);
