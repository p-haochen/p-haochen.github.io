import { initializeWorksDirectories, setWorksFilter } from './works-directory-01.js';
import { initializeWorksMultiView, prefetchWorksCriticalCovers, preparePrerenderedWorksCovers, setWorksDisplay, setWorksFilters, setWorksRole, setWorksSort, setWorksStyle, setWorksView } from './works-multiview-01.js';
import { createMusicPlayer } from './music-player-01.js';
import { attachMusicCapsule } from './music-player-capsule-01.js';
import { initializeWorkDetailAudioLists } from './work-detail-audio-01.js';
import { isTextPlaying, playText, setText } from './text-transition-01.js';

// WORKS filters in the address bar (a link you can send: /?style=rock#work). They are written with
// replaceState as the filters change: no navigation, no new history entry, no pause.
const WORKS_URL_KEYS = ['view', 'sort', 'type', 'role', 'style', 'q'];

// The English site lives under /en/ (<html data-portfolio-lang-prefix="/en">); '' on the Chinese site.
// It changes in place when the visitor switches language (switchContentLanguage).
const ENGLISH_SEGMENT = '/en';
let LANG_PREFIX = (document.documentElement.dataset.portfolioLangPrefix ?? '').replace(/\/$/, '');
const HOME_PATH = LANG_PREFIX.endsWith(ENGLISH_SEGMENT) ? LANG_PREFIX.slice(0, -ENGLISH_SEGMENT.length) : '';
// The Chinese site's own <html lang>, restored when switching back from English.
const ZH_LANG = LANG_PREFIX === '' ? document.documentElement.lang : (document.documentElement.dataset.portfolioZhLang ?? 'zh-Hant');
const prefixFor = (language) => (language === 'en' ? `${HOME_PATH}${ENGLISH_SEGMENT}` : '');
// A same-site path in another language: '/work/' → '/en/work/' and back.
function pathInLanguage(pathname, prefix) {
	let path = HOME_PATH !== '' && pathname.startsWith(HOME_PATH) ? pathname.slice(HOME_PATH.length) : pathname;
	if (path === ENGLISH_SEGMENT || path.startsWith(`${ENGLISH_SEGMENT}/`)) path = path.slice(ENGLISH_SEGMENT.length) || '/';
	if (!path.startsWith('/')) path = `/${path}`;
	return prefix === '' ? `${HOME_PATH}${path}` : `${prefix}${path}`;
}
function urlInLanguage(value, prefix) {
	const url = new URL(value, window.location.href);
	if (url.origin === window.location.origin) url.pathname = pathInLanguage(url.pathname, prefix);
	return url.href;
}
const sitePath = (path) => `${LANG_PREFIX}${path}`;
// A pathname without the language prefix, so routes match in either language.
function routePath(pathname) {
	if (LANG_PREFIX === '' || !(pathname === LANG_PREFIX || pathname.startsWith(`${LANG_PREFIX}/`))) return pathname;
	return pathname.slice(LANG_PREFIX.length) || '/';
}

function withoutWorksParams(url) {
	const next = new URL(url, window.location.href);
	for (const key of WORKS_URL_KEYS) next.searchParams.delete(key);
	return next;
}

function worksUrlFor(detail) {
	const url = withoutWorksParams(window.location.href);
	const view = detail.view ?? detail.category ?? 'all';
	if (view !== 'all') url.searchParams.set('view', view);
	if (detail.sort && detail.sort !== 'curated') url.searchParams.set('sort', detail.sort);
	for (const key of ['type', 'role', 'style']) {
		if (typeof detail[key] === 'string' && detail[key] !== 'all' && detail[key] !== '') url.searchParams.set(key, detail[key]);
	}
	if (typeof detail.query === 'string' && detail.query !== '') url.searchParams.set('q', detail.query);
	// Keep commas readable in a shared link (?style=pop,rock).
	return `${url.pathname}${url.search.replace(/%2C/gi, ',')}${url.hash}`;
}

// Filters carried by the address (a shared link), or null when it carries none.
function worksFiltersFromUrl() {
	const params = new URLSearchParams(window.location.search);
	if (!WORKS_URL_KEYS.some((key) => params.has(key))) return null;
	const view = params.get('view') ?? 'all';
	const perView = (value) => (typeof value === 'string' && value !== '' ? { [view]: value } : {});
	return {
		view,
		sorts: perView(params.get('sort')),
		types: perView(params.get('type')),
		roles: perView(params.get('role')),
		styles: perView(params.get('style')),
		query: params.get('q') ?? '',
	};
}

const siteHeader = document.querySelector('#photo-draft-site-header');
const landing = document.querySelector('#photo-draft-landing');
const panel = document.querySelector('#photo-portal-panel');
const shell = panel instanceof HTMLElement ? panel.closest('.photo-draft-shell') : null;

if (shell instanceof HTMLElement && siteHeader instanceof HTMLElement && landing instanceof HTMLElement && panel instanceof HTMLElement) {
	const navigation = siteHeader.querySelector('.photo-draft__navigation');
	const brandLink = siteHeader.querySelector('.photo-draft__brand');
	const panelTitle = panel.querySelector('#photo-portal-panel-title');
	const panelHeader = panel.querySelector('.photo-portal__header');
	const contextualControls = panel.querySelector('.photo-portal__contextual-controls');
	const closeButton = panel.querySelector('.photo-portal__close');
	const backButton = panel.querySelector('.photo-portal__back');
	const scroller = panel.querySelector('.photo-portal__scroller');
	const routeRail = panel.querySelector('.photo-portal__route-rail');
	const status = panel.querySelector('.photo-portal__status');
	const content = panel.querySelector('.photo-portal__content');
	const errorRegion = panel.querySelector('.photo-portal__error');
	const errorMessage = panel.querySelector('.photo-portal__error-message');
	const fallbackLink = panel.querySelector('.photo-portal__fallback');
	const musicPlayerRoot = shell.querySelector('[data-music-player]');
	let endpointBase = shell.dataset.portalEndpoint;
	let workEndpointBase = shell.dataset.portfolioWorkEndpoint;
	let staticDataBase = shell.dataset.portalStaticBase ?? '';

	if (
		navigation instanceof HTMLElement
		&& brandLink instanceof HTMLAnchorElement
		&& panelTitle instanceof HTMLElement
		&& panelHeader instanceof HTMLElement
		&& contextualControls instanceof HTMLElement
		&& closeButton instanceof HTMLButtonElement
		&& scroller instanceof HTMLElement
		&& routeRail instanceof HTMLElement
		&& status instanceof HTMLElement
		&& content instanceof HTMLElement
		&& errorRegion instanceof HTMLElement
		&& errorMessage instanceof HTMLElement
		&& fallbackLink instanceof HTMLAnchorElement
		&& typeof endpointBase === 'string'
		&& endpointBase !== ''
	) {
		const isB3Motion = shell.dataset.portalMotionMode === 'fade'
			&& shell.dataset.portalShellMode === 'frame-on-open-b3';
		const isMotionStudy = isB3Motion;

		const panelDefinitions = Object.freeze({
			work: {
				hash: '#work',
				payloadSlug: 'work',
				title: 'WORKS',
				// The signal design's horizontal bar carries the WORKS title and every control.
				hideTitle: true,
				worksSignal: true,
				get canonicalPath() { return sitePath('/work/'); },
			},
			// Page panels show their name in the WORKS bar's display face (displayTitle).
			services: {
				hash: '#services',
				payloadSlug: 'services',
				title: 'Services',
				displayTitle: true,
				get canonicalPath() { return sitePath('/services/'); },
			},
			about: {
				hash: '#about',
				payloadSlug: 'about',
				title: 'About',
				displayTitle: true,
				get canonicalPath() { return sitePath('/about/'); },
			},
			cv: {
				hash: '#cv',
				payloadSlug: 'about',
				title: 'About',
				displayTitle: true,
				get canonicalPath() { return sitePath('/about/#cv-placeholder'); },
			},
			contact: {
				hash: '#contact',
				payloadSlug: 'contact',
				title: 'Contact',
				displayTitle: true,
				get canonicalPath() { return sitePath('/contact/'); },
			},
			news: {
				hash: '#news',
				payloadSlug: 'news',
				title: 'News',
				displayTitle: true,
				get canonicalPath() { return sitePath('/news/'); },
			},
		});
		const cache = new Map();
		const b3PayloadRequests = new Map();
		const worksPayloadTimeoutMs = 7000;
		const dynamicWorkDefinitions = new Map();
		const triggers = [];
		const initialDocumentSeo = readDocumentSeo();
		const embeddedLandingDocumentSeo = readEmbeddedLandingDocumentSeo();
		const landingDocumentSeo = embeddedLandingDocumentSeo ?? initialDocumentSeo;
		const landingRoute = embeddedLandingDocumentSeo === null
			? new URL(window.location.href)
			: new URL(embeddedLandingDocumentSeo.canonical_url, window.location.href);
		const baseUrl = embeddedLandingDocumentSeo === null
			? landingRoute
			: new URL(`${landingRoute.pathname}${landingRoute.search}${landingRoute.hash}`, window.location.origin);
		baseUrl.hash = '';
		for (const key of WORKS_URL_KEYS) baseUrl.searchParams.delete(key);
		const seoOrigin = seoOriginFromCanonical(initialDocumentSeo.canonical_url);
		const initialDocumentStructuredData = readDocumentStructuredData();
		// The Homepage's own markup is kept for the landing view; a deep-linked
		// route has no landing markup to restore.
		const landingDocumentStructuredData = embeddedLandingDocumentSeo === null
			|| new URL(embeddedLandingDocumentSeo.canonical_url, window.location.href).pathname === new URL(initialDocumentSeo.canonical_url, window.location.href).pathname
			? initialDocumentStructuredData
			: null;
		let currentKey = null;
		let restoreTarget = null;
		let activeController = null;
		let activeRequestToken = 0;
		let activeRenderToken = 0;
		let activeCloseToken = 0;
		let activeVisualController = null;
		let activeCloseController = null;
		let hasKnownBaseEntry = false;
		let b3PrefetchScheduled = false;
		let activeB3PreparationController = null;
		let activeB3PreparationToken = 0;
		let b3BusyElement = null;
		let b3LiveRegion = null;
		let preferredLanguageCode = null;
		let pendingWorksRestoration = null;
		let awaitingWorksReveal = null;
		let pendingWorksFocus = null;
		let activeWorksFilterController = null;
		let activeWorksFilterToken = 0;
		const musicPlayer = createMusicPlayer(musicPlayerRoot);
		// Player 2 (capsule): its Work links open the Work as a Portal panel so the music keeps playing.
		if (musicPlayer) {
			attachMusicCapsule(musicPlayerRoot, musicPlayer, {
				openWork(track, event) {
					if (!(event.currentTarget instanceof HTMLAnchorElement) || !isUnmodifiedPrimaryClick(event, event.currentTarget)) return false;
					return openWorkPanel(track.workId, track.release, track.workUrl, event.currentTarget);
				},
			});
		}
		let activeWorkDetailAudio = null;
		let activeWorksMultiView = null;
		applyDocumentSeo(initialDocumentSeo);
		applyDocumentStructuredData(initialDocumentStructuredData);

		function readDocumentSeo() {
			const metaContent = (selector) => document.head.querySelector(selector)?.getAttribute('content')?.trim() ?? '';
			const canonical = document.head.querySelector('link[rel~="canonical" i]');
			return {
				title: document.title.trim(),
				description: metaContent('meta[name="description" i]'),
				canonical_url: canonical instanceof HTMLLinkElement ? canonical.href : window.location.href,
				image_url: metaContent('meta[property="og:image" i]') || metaContent('meta[name="twitter:image" i]'),
				og_type: metaContent('meta[property="og:type" i]') || 'website',
				twitter_card: metaContent('meta[name="twitter:card" i]') || 'summary_large_image',
				robots: metaContent('meta[name="robots" i]'),
			};
		}

		function readEmbeddedLandingDocumentSeo() {
			const metadata = {
				title: shell.dataset.portalLandingTitle?.trim() ?? '',
				description: shell.dataset.portalLandingDescription?.trim() ?? '',
				canonical_url: shell.dataset.portalLandingCanonicalUrl?.trim() ?? '',
				image_url: shell.dataset.portalLandingImageUrl?.trim() ?? '',
				og_type: shell.dataset.portalLandingOgType?.trim() ?? '',
				twitter_card: 'summary_large_image',
				robots: shell.dataset.portalLandingRobots?.trim() ?? '',
			};
			return Object.values(metadata).every((value) => value !== '') ? metadata : null;
		}

		function readDocumentStructuredData() {
			const scripts = [...document.head.querySelectorAll('#portfolio-structured-data[type="application/ld+json"]')];
			const script = scripts.shift();
			for (const duplicate of scripts) duplicate.remove();
			if (!(script instanceof HTMLScriptElement)) return null;
			try {
				const data = JSON.parse(script.textContent ?? '');
				return normalizeDocumentStructuredData(data);
			} catch {
				return null;
			}
		}

		function seoOriginFromCanonical(canonicalUrl) {
			try {
				return new URL(canonicalUrl, window.location.href).origin;
			} catch {
				return window.location.origin;
			}
		}

		function normalizeSeoUrl(value, stripRouteState) {
			const parsed = new URL(value, `${seoOrigin}/`);
			const normalized = new URL(parsed.pathname, `${seoOrigin}/`);
			if (!stripRouteState) {
				normalized.search = parsed.search;
				normalized.hash = parsed.hash;
			}
			return normalized.href;
		}

		function normalizeDocumentSeo(candidate) {
			if (typeof candidate !== 'object' || candidate === null) return null;
			const title = typeof candidate.title === 'string' ? candidate.title.trim() : '';
			const description = typeof candidate.description === 'string' ? candidate.description.trim() : '';
			const canonicalUrl = typeof candidate.canonical_url === 'string' ? candidate.canonical_url.trim() : '';
			const imageUrl = typeof candidate.image_url === 'string' ? candidate.image_url.trim() : '';
			const ogType = typeof candidate.og_type === 'string' ? candidate.og_type.trim() : '';
			const twitterCard = typeof candidate.twitter_card === 'string' && candidate.twitter_card.trim() !== ''
				? candidate.twitter_card.trim()
				: 'summary_large_image';
			const robots = typeof candidate.robots === 'string' ? candidate.robots.trim() : '';
			if (title === '' || description === '' || canonicalUrl === '' || imageUrl === '' || ogType === '' || robots === '') return null;

			try {
				return {
					title,
					description,
					canonicalUrl: normalizeSeoUrl(canonicalUrl, true),
					imageUrl: normalizeSeoUrl(imageUrl, false),
					ogType,
					twitterCard,
					robots,
				};
			} catch {
				return null;
			}
		}

		function normalizeDocumentStructuredData(candidate) {
			if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) return null;
			if (candidate['@context'] !== 'https://schema.org' || typeof candidate['@type'] !== 'string' || candidate['@type'].trim() === '') return null;
			if (typeof candidate.url !== 'string' || candidate.url.trim() === '') return null;
			try {
				const data = structuredClone(candidate);
				data.url = normalizeSeoUrl(candidate.url, true);
				if (typeof data['@id'] === 'string' && data['@id'].trim() !== '') {
					const identifier = new URL(data['@id'], `${seoOrigin}/`);
					data['@id'] = `${normalizeSeoUrl(identifier.href, true)}${identifier.hash}`;
				}
				return data;
			} catch {
				return null;
			}
		}

		function uniqueHeadElement(selector, tagName, attributes) {
			const matches = [...document.head.querySelectorAll(selector)];
			const element = matches.shift() ?? document.createElement(tagName);
			for (const duplicate of matches) duplicate.remove();
			for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
			if (!element.isConnected) document.head.append(element);
			return element;
		}

		function setHeadMeta(selector, attributes, contentValue) {
			uniqueHeadElement(selector, 'meta', attributes).setAttribute('content', contentValue);
		}

		function applyDocumentSeo(candidate) {
			const metadata = normalizeDocumentSeo(candidate);
			if (!metadata) return false;

			uniqueHeadElement('title', 'title', {}).textContent = metadata.title;
			setHeadMeta('meta[name="description" i]', { name: 'description' }, metadata.description);
			uniqueHeadElement('link[rel~="canonical" i]', 'link', { rel: 'canonical' }).setAttribute('href', metadata.canonicalUrl);
			setHeadMeta('meta[property="og:title" i]', { property: 'og:title' }, metadata.title);
			setHeadMeta('meta[property="og:description" i]', { property: 'og:description' }, metadata.description);
			setHeadMeta('meta[property="og:image" i]', { property: 'og:image' }, metadata.imageUrl);
			setHeadMeta('meta[property="og:type" i]', { property: 'og:type' }, metadata.ogType);
			setHeadMeta('meta[property="og:url" i]', { property: 'og:url' }, metadata.canonicalUrl);
			setHeadMeta('meta[name="twitter:card" i]', { name: 'twitter:card' }, metadata.twitterCard);
			setHeadMeta('meta[name="twitter:title" i]', { name: 'twitter:title' }, metadata.title);
			setHeadMeta('meta[name="twitter:description" i]', { name: 'twitter:description' }, metadata.description);
			setHeadMeta('meta[name="twitter:image" i]', { name: 'twitter:image' }, metadata.imageUrl);
			setHeadMeta('meta[name="robots" i]', { name: 'robots' }, metadata.robots);
			applyLanguageAlternates(metadata.canonicalUrl, metadata.robots);
			return true;
		}

		// hreflang pair + og:locale for the page now shown (the server writes the same tags
		// into every indexable document; no alternates on noindex pages).
		function applyLanguageAlternates(canonicalUrl, robots) {
			let canonical;
			try { canonical = new URL(canonicalUrl); } catch { return; }
			const english = (() => {
				const path = HOME_PATH !== '' && canonical.pathname.startsWith(HOME_PATH) ? canonical.pathname.slice(HOME_PATH.length) : canonical.pathname;
				return path === ENGLISH_SEGMENT || path.startsWith(`${ENGLISH_SEGMENT}/`);
			})();
			setHeadMeta('meta[property="og:locale" i]', { property: 'og:locale' }, english ? 'en_US' : 'zh_TW');
			setHeadMeta('meta[property="og:locale:alternate" i]', { property: 'og:locale:alternate' }, english ? 'zh_TW' : 'en_US');
			for (const link of document.head.querySelectorAll('link[rel="alternate" i][hreflang]')) link.remove();
			if (/\bnoindex\b/i.test(robots)) return;
			const inLanguage = (prefix) => { const url = new URL(canonical.href); url.pathname = pathInLanguage(url.pathname, prefix); return url.href; };
			const zh = inLanguage('');
			for (const [hreflang, href] of [['zh-Hant', zh], ['en', inLanguage(prefixFor('en'))], ['x-default', zh]]) {
				const link = document.createElement('link');
				link.rel = 'alternate';
				link.hreflang = hreflang;
				link.href = href;
				document.head.append(link);
			}
		}

		function applyDocumentStructuredData(candidate) {
			const matches = [...document.head.querySelectorAll('#portfolio-structured-data[type="application/ld+json"]')];
			const data = normalizeDocumentStructuredData(candidate);
			if (data === null) {
				for (const match of matches) match.remove();
				return candidate === null || typeof candidate === 'undefined';
			}

			const script = matches.shift() ?? document.createElement('script');
			for (const duplicate of matches) duplicate.remove();
			script.id = 'portfolio-structured-data';
			script.type = 'application/ld+json';
			script.textContent = JSON.stringify(data).replaceAll('<', '\\u003C');
			if (!script.isConnected) document.head.append(script);
			return true;
		}

		function destroyWorksMultiView() {
			activeWorksMultiView?.destroy();
			activeWorksMultiView = null;
		}

		function destroyWorkDetailAudio(controller) {
			if (!controller || activeWorkDetailAudio !== controller) return;
			controller.destroy();
			activeWorkDetailAudio = null;
		}

		function destroyActiveWorkDetailAudio() {
			destroyWorkDetailAudio(activeWorkDetailAudio);
		}

		function mountWorkDetailAudio(key) {
			destroyActiveWorkDetailAudio();
			if (definitionForKey(key)?.kind !== 'work-detail') return;
			prefetchWorkNeighbours();
			activeWorkDetailAudio = initializeWorkDetailAudioLists(content, { player: musicPlayer });
			return activeWorkDetailAudio;
		}

		function definitionForKey(key) {
			return panelDefinitions[key] ?? dynamicWorkDefinitions.get(key) ?? null;
		}

		// Payloads are cached per language, so switching back and forth never waits twice.
		function definitionCacheKey(definition, prefix = LANG_PREFIX) {
			return `${prefix}|${definition.cacheKey ?? definition.payloadSlug}`;
		}

		function definitionRequestUrl(definition, prefix = LANG_PREFIX) {
			const inLanguage = (base) => (prefix === LANG_PREFIX ? base : urlInLanguage(base, prefix));
			if (staticDataBase !== '') {
				const dataBase = inLanguage(staticDataBase);
				const normalizedBase = dataBase.endsWith('/') ? dataBase : `${dataBase}/`;
				if (definition.kind === 'work-detail') return `${normalizedBase}works/${definition.postId}.json`;
				return `${normalizedBase}panels/${definition.payloadSlug}.json`;
			}
			if (definition.kind === 'work-detail') return `${inLanguage(workEndpointBase)}${definition.postId}`;
			return `${inLanguage(endpointBase)}${definition.payloadSlug}`;
		}

		// The Works that are left out of every list; asked for only after a visitor has found them.
		function hiddenWorksUrl() {
			if (staticDataBase !== '') return `${staticDataBase.endsWith('/') ? staticDataBase : `${staticDataBase}/`}hidden-works.json`;
			return endpointBase.replace(/panel\/?$/, 'unlisted-works');
		}

		function definitionCanonicalUrl(definition) {
			return definition.canonicalUrl ?? new URL(definition.canonicalPath, `${window.location.origin}/`).href;
		}

		function createWorkDefinition(postId, title, canonicalUrl) {
			if (!isB3Motion || typeof workEndpointBase !== 'string' || workEndpointBase === '') return null;
			if (!Number.isInteger(postId) || postId < 1 || typeof title !== 'string' || title.trim() === '') return null;

			let targetUrl;
			try {
				targetUrl = new URL(canonicalUrl, window.location.href);
			} catch {
				return null;
			}
			if (targetUrl.origin !== window.location.origin || !/^\/works\/[^/]+\/$/.test(routePath(targetUrl.pathname))) return null;

			const key = `work:${postId}`;
			const definition = {
				key,
				cacheKey: key,
				postId,
				title: title.trim(),
				canonicalUrl: targetUrl.href,
				canonicalPath: `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`,
				requestUrl: `${workEndpointBase}${postId}`,
				kind: 'work-detail',
			};
			dynamicWorkDefinitions.set(key, definition);
			return definition;
		}

		function workDefinitionFromHistory(state) {
			if (typeof state?.portfolioPanel !== 'string' || !state.portfolioPanel.startsWith('work:')) return null;
			return createWorkDefinition(
				Number.parseInt(String(state.portfolioWorkId), 10),
				state.portfolioWorkTitle,
				state.portfolioWorkUrl,
			);
		}

		function normalizeLanguageVariants(payload) {
			if (!Array.isArray(payload?.language_variants) || payload.language_variants.length < 2) return [];

			const variants = [];
			const codes = new Set();
			for (const candidate of payload.language_variants) {
				if (typeof candidate !== 'object' || candidate === null) return [];
				const code = typeof candidate.code === 'string' ? candidate.code.trim() : '';
				const label = typeof candidate.label === 'string' ? candidate.label.trim() : '';
				const html = typeof candidate.html === 'string' ? candidate.html.trim() : '';
				if (code === '' || label === '' || html === '' || codes.has(code)) return [];
				codes.add(code);
				variants.push({ code, label, html });
			}

			return variants;
		}

		function languagePresentation(payload) {
			const variants = normalizeLanguageVariants(payload);
			if (variants.length < 2) return { variants: [], selected: null, html: payload.html };

			const selected = variants.find((variant) => variant.code === preferredLanguageCode) ?? variants[0];
			return { variants, selected, html: selected.html };
		}

		function clearLanguageControl() {
			panelHeader.querySelector('.photo-portal__language')?.remove();
			panelHeader.classList.remove('has-language-control');
		}

		function clearContextualControls() {
			contextualControls.replaceChildren();
			panelHeader.classList.remove('has-contextual-controls');
		}

		function syncRouteRail(definition) {
			const label = isB3Motion && typeof definition?.railLabel === 'string'
				? definition.railLabel
				: '';
			routeRail.textContent = label;
			routeRail.hidden = label === '';
			panel.classList.toggle('has-route-rail', label !== '');
			panel.classList.toggle('has-hidden-title', isB3Motion && definition?.hideTitle === true);
			panel.classList.toggle('is-works-signal', isB3Motion && definition?.worksSignal === true);
			panel.classList.toggle('has-display-title', isB3Motion && definition?.displayTitle === true);
			panel.classList.toggle('is-news', definition?.payloadSlug === 'news');
		}

		// The page's large name changes together with its content, drawn by the site's sound wave. Call it
		// once the new route's title style is on (syncRouteRail).
		function playPanelTitle(definition) {
			if (panel.classList.contains('has-display-title')) playText(panelTitle, { text: definition.title, sameFrame: true });
			else setText(panelTitle, definition.title);
		}

		// WORKS carries its name in the control bar; the total follows once the wave has drawn the word.
		function playWorksTitle() {
			const word = contextualControls.querySelector('.works-bar__word');
			const count = contextualControls.querySelector('.works-bar__count');
			if (!(word instanceof HTMLElement) || !(count instanceof HTMLElement)) return;
			playText(word, {
				sameFrame: true,
				onEnd() {
					count.style.opacity = '';
					count.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 140 });
				},
			});
			if (isTextPlaying(word)) count.style.opacity = '0';
		}

		function clearRouteRail() {
			routeRail.textContent = '';
			routeRail.hidden = true;
			panel.classList.remove('has-route-rail', 'has-hidden-title', 'is-works-signal', 'has-display-title', 'is-news');
		}

		function syncWorksFilterRailPosition() {
			if (!isB3Motion || currentKey !== 'work' || panel.classList.contains('is-works-signal')) return;
			const query = content.querySelector('.works-directory__query');
			const filters = contextualControls.querySelector('.works-directory__filters');
			if (!(query instanceof HTMLElement) || !(filters instanceof HTMLElement)) return;
			// The grid is centered by CSS. Only move the filter rail if that actual
			// envelope needs room; never infer native zoom or alter grid dimensions.
			filters.style.removeProperty('--photo-portal-filter-visual-right');
			filters.style.removeProperty('--photo-portal-filter-visual-width');
			const queryRect = query.getBoundingClientRect();
			const filterRect = filters.getBoundingClientRect();
			if (queryRect.width <= 0 || filterRect.width <= 0) return;
			const inset = Number.parseFloat(getComputedStyle(filters).right);
			const gap = Math.max(0, Number.parseFloat(getComputedStyle(scroller).paddingRight) - inset - filterRect.width);
			const sideSpace = scroller.getBoundingClientRect().right - queryRect.right;
			const filterWidth = Math.min(filterRect.width, Math.max(0, sideSpace));
			const available = sideSpace - filterWidth - gap;
			const right = Math.max(0, Math.min(inset, available));
			if (filterWidth < filterRect.width) filters.style.setProperty('--photo-portal-filter-visual-width', `${filterWidth}px`);
			if (Number.isFinite(right)) filters.style.setProperty('--photo-portal-filter-visual-right', `${right}px`);
		}

		let filterRailPositionFrame = 0;
		function scheduleWorksFilterRailPosition() {
			if (currentKey !== 'work' || filterRailPositionFrame !== 0) return;
			filterRailPositionFrame = window.requestAnimationFrame(() => {
				filterRailPositionFrame = 0;
				syncWorksFilterRailPosition();
			});
		}

		function mountWorksContextualControls(directory) {
			const controls = directory.querySelector('.works-directory__controls');
			// Direct-route hydration reuses the directory whose controls are already in the header.
			if (!(controls instanceof HTMLElement)
				&& contextualControls.querySelector('.works-directory__controls') instanceof HTMLElement) return true;
			clearContextualControls();
			if (!(controls instanceof HTMLElement)) return false;

			contextualControls.append(controls);
			panelHeader.classList.add('has-contextual-controls');
			return true;
		}

		function prepareIncomingPortalFragment(key, fragment) {
			if (!isB3Motion || key !== 'work') return;
			const duplicateHeading = fragment.querySelector('.works-directory__title');
			if (!(duplicateHeading instanceof HTMLElement)) return;
			duplicateHeading.hidden = true;
			duplicateHeading.setAttribute('aria-hidden', 'true');
			duplicateHeading.removeAttribute('tabindex');
			duplicateHeading.removeAttribute('id');
		}

		function initializePrerenderedRoutePresentation(key, definition) {
			setText(panelTitle, definition.title);
			syncRouteRail(definition);
			prepareIncomingPortalFragment(key, content);

			const directory = key === 'work' ? content.querySelector('.works-directory') : null;
			if (directory instanceof HTMLElement) mountWorksContextualControls(directory);
			else clearContextualControls();

			errorMessage.textContent = '';
			errorRegion.hidden = true;
			configureRenderedContentHeading(false);
			syncWorksFilterRailPosition();
		}

		function settlePrerenderedRouteWithoutHydration(key, definition) {
			mountWorkDetailAudio(key);
			const categories = (content.querySelector('[data-work-categories]')?.getAttribute('data-work-categories') ?? '')
				.split(/\s+/)
				.filter(Boolean);
			musicPlayer?.setRouteIsMusic(definition.kind === 'work-detail' && categories.includes('music'));
			status.textContent = '';
			errorMessage.textContent = '';
			errorRegion.hidden = true;
			settlePanelBusyState();
		}

		function configureRenderedContentHeading(shouldFocus) {
			if (!isMotionStudy) return;
			const definition = currentKey === null ? null : definitionForKey(currentKey);
			panelTitle.setAttribute('aria-hidden', 'true');
			panelTitle.removeAttribute('tabindex');

			if (isB3Motion && currentKey === 'work') {
				const duplicateHeading = content.querySelector('.works-directory__title');
				if (duplicateHeading instanceof HTMLElement) {
					duplicateHeading.hidden = true;
					duplicateHeading.setAttribute('aria-hidden', 'true');
					duplicateHeading.removeAttribute('tabindex');
					duplicateHeading.removeAttribute('id');
				}

				panelTitle.removeAttribute('aria-hidden');
				panelTitle.tabIndex = -1;
				panel.removeAttribute('aria-label');
				panel.setAttribute('aria-labelledby', panelTitle.id);
				if (shouldFocus) panelTitle.focus({ preventScroll: true });
				return;
			}

			panel.removeAttribute('aria-labelledby');
			panel.setAttribute('aria-label', `${definition?.title ?? 'Portfolio'} content`);
			const contentHeading = content.querySelector('h1');
			if (!(contentHeading instanceof HTMLElement)) return;

			contentHeading.id = 'photo-portal-content-title';
			contentHeading.tabIndex = -1;
			panel.removeAttribute('aria-label');
			panel.setAttribute('aria-labelledby', contentHeading.id);
			if (shouldFocus) contentHeading.focus({ preventScroll: true });
		}

		function syncLanguageControl(presentation, key) {
			clearLanguageControl();
			if (presentation.variants.length < 2 || presentation.selected === null) return;

			const languageControl = document.createElement('div');
			languageControl.className = 'photo-portal__language';
			languageControl.setAttribute('role', 'group');
			languageControl.setAttribute('aria-label', 'Content language');

			for (const variant of presentation.variants) {
				const button = document.createElement('button');
				button.type = 'button';
				button.textContent = variant.label;
				button.dataset.languageCode = variant.code;
				button.setAttribute('aria-pressed', String(variant.code === presentation.selected.code));
				button.addEventListener('click', () => {
					if (currentKey !== key || button.getAttribute('aria-pressed') === 'true') return;
					preferredLanguageCode = variant.code;
					for (const peer of languageControl.querySelectorAll('button')) {
						peer.setAttribute('aria-pressed', String(peer === button));
					}

					const template = document.createElement('template');
					template.innerHTML = variant.html;
					clearContextualControls();
					destroyActiveWorkDetailAudio();
					destroyWorksMultiView();
					content.replaceChildren(template.content.cloneNode(true));
					mountWorkDetailAudio(key);
					scroller.scrollTop = 0;
					configureRenderedContentHeading(false);
				});
				languageControl.append(button);
			}

			panelHeader.classList.add('has-language-control');
			panelHeader.insertBefore(languageControl, closeButton);
		}

		// ---- Language switch: swap the open view in place (no reload; music keeps playing) ----

		function otherLanguagePrefix() {
			return LANG_PREFIX === '' ? prefixFor('en') : '';
		}

		// The current view's definition in the language whose prefix is given.
		function definitionInLanguage(definition, prefix) {
			if (definition?.kind !== 'work-detail') return definition;
			return { ...definition, canonicalUrl: urlInLanguage(definition.canonicalUrl, prefix) };
		}

		// Warm the other language of what is on screen, so the switch is immediate.
		function prefetchCounterpart(priority = 'low') {
			const definition = currentKey !== null && !panel.hidden ? definitionForKey(currentKey) : null;
			if (!definition) return;
			const prefix = otherLanguagePrefix();
			if (cache.has(definitionCacheKey(definition, prefix))) return;
			void requestB3Payload(definitionInLanguage(definition, prefix), { priority, prefix }).catch(() => {});
		}

		function relinkChrome(prefix) {
			for (const anchor of shell.querySelectorAll('#photo-draft-site-header a[href], .photo-draft__noscript-nav a[href], .home-news__more, .photo-portal__fallback')) {
				const url = new URL(anchor.href, window.location.href);
				if (url.origin !== window.location.origin || /^\/wp-(?:content|includes|json)\//.test(url.pathname)) continue;
				anchor.href = urlInLanguage(anchor.href, prefix);
			}
			const workLink = shell.querySelector('.music-capsule__work-link');
			const label = workLink?.firstChild;
			if (label && label.nodeType === Node.TEXT_NODE) label.textContent = prefix === '' ? '作品頁 ' : 'Work page ';
		}

		function setLanguagePrefix(prefix) {
			endpointBase = urlInLanguage(endpointBase, prefix);
			if (typeof workEndpointBase === 'string' && workEndpointBase !== '') workEndpointBase = urlInLanguage(workEndpointBase, prefix);
			if (staticDataBase !== '') staticDataBase = urlInLanguage(staticDataBase, prefix);
			LANG_PREFIX = prefix;
			const root = document.documentElement;
			root.lang = prefix === '' ? ZH_LANG : 'en';
			if (prefix === '') delete root.dataset.portfolioLangPrefix;
			else root.dataset.portfolioLangPrefix = prefix;
			for (const definition of dynamicWorkDefinitions.values()) {
				definition.canonicalUrl = urlInLanguage(definition.canonicalUrl, prefix);
				const url = new URL(definition.canonicalUrl);
				definition.canonicalPath = `${url.pathname}${url.search}${url.hash}`;
			}
			relinkChrome(prefix);
			// The Homepage NEWS list changes language too (home-news-01.js).
			window.dispatchEvent(new CustomEvent('portfolio:language-applied', { detail: { language: prefix === '' ? 'zh' : 'en' } }));
		}

		async function switchContentLanguage(language) {
			const prefix = prefixFor(language);
			if (prefix === LANG_PREFIX) return true;
			const key = currentKey !== null && !panel.hidden ? currentKey : null;
			const definition = key !== null ? definitionForKey(key) : null;
			// The view in the other language first; nothing changes until it is here.
			let payload = null;
			if (definition) {
				try {
					payload = await requestB3Payload(definitionInLanguage(definition, prefix), { priority: 'high', prefix });
				} catch {
					return false;
				}
				if (currentKey !== key) return false;
			}

			const range = scroller.scrollHeight - scroller.clientHeight;
			const position = range > 0 ? scroller.scrollTop / range : 0;
			setLanguagePrefix(prefix);
			const state = window.history.state && typeof window.history.state === 'object' ? { ...window.history.state } : window.history.state;
			if (state && typeof state.portfolioWorkUrl === 'string') state.portfolioWorkUrl = urlInLanguage(state.portfolioWorkUrl, prefix);
			if (state && typeof state.portfolioWorkTitle === 'string' && typeof payload?.title === 'string' && payload.title.trim() !== '') state.portfolioWorkTitle = payload.title.trim();
			window.history.replaceState(state, '', urlInLanguage(window.location.href, prefix));
			if (!definition || payload === null) return true;
			swapOpenView(key, payload, position);
			return true;
		}

		// Replace the open view's content with the same view in the current language.
		function swapOpenView(key, payload, position) {
			const presentation = languagePresentation(payload);
			const template = document.createElement('template');
			template.innerHTML = presentation.html.trim();
			const fragment = template.content.cloneNode(true);
			prepareIncomingPortalFragment(key, fragment);
			clearContextualControls();
			destroyActiveWorkDetailAudio();
			destroyWorksMultiView();
			content.replaceChildren(fragment);
			mountWorkDetailAudio(key);
			const nextDefinition = definitionForKey(key);
			if (nextDefinition.kind === 'work-detail' && typeof payload.title === 'string' && payload.title.trim() !== '') {
				nextDefinition.title = payload.title.trim();
			}
			syncRouteRail(nextDefinition);
			syncLanguageControl(presentation, key);
			fallbackLink.href = payload.canonical_url;
			initializeRenderedWorksDirectory(key, payload);
			setText(panelTitle, nextDefinition.title);
			applyDocumentSeo(payload.seo);
			applyDocumentStructuredData(payload.structured_data);
			configureRenderedContentHeading(false);
			// Same place in the other language, as with a page translator.
			window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
				const nextRange = scroller.scrollHeight - scroller.clientHeight;
				scroller.scrollTop = Math.round(position * Math.max(nextRange, 0));
			}));
			scheduleIdleTask(() => prefetchCounterpart('low'));
		}

		// The language an address belongs to ('' Chinese, '/en' English).
		function languagePrefixOfPath(pathname) {
			const english = prefixFor('en');
			return pathname === english || pathname.startsWith(`${english}/`) ? english : '';
		}

		// Back / Forward (or Back to Works) into an entry recorded before a language switch:
		// the chosen language stays. The entry's address is rewritten to that language, and the
		// history handler then opens the view in it.
		function keepChosenLanguage() {
			if (languagePrefixOfPath(window.location.pathname) === LANG_PREFIX) return;
			const state = window.history.state && typeof window.history.state === 'object' ? { ...window.history.state } : window.history.state;
			if (state && typeof state.portfolioWorkUrl === 'string') state.portfolioWorkUrl = urlInLanguage(state.portfolioWorkUrl, LANG_PREFIX);
			window.history.replaceState(state, '', urlInLanguage(window.location.href, LANG_PREFIX));
		}

		window.addEventListener('portfolio:language-request', (event) => {
			if (!(event instanceof CustomEvent) || document.body.classList.contains('error404')) return;
			const language = event.detail?.language === 'en' ? 'en' : 'zh';
			event.preventDefault();
			event.detail.handled = switchContentLanguage(language);
		});
		window.addEventListener('portfolio:language-prefetch', () => prefetchCounterpart('high'));

		function keyFromUrl(url) {
			if (url.origin !== window.location.origin) return null;

			const pathname = routePath(url.pathname);
			const normalizedPath = pathname.endsWith('/') ? pathname : `${pathname}/`;
			if (normalizedPath === '/work/') return 'work';
			if (normalizedPath === '/services/') return 'services';
			if (normalizedPath === '/about/' && url.hash === '#cv-placeholder') return 'cv';
			if (normalizedPath === '/about/') return 'about';
			if (normalizedPath === '/contact/') return 'contact';
			if (normalizedPath === '/news/') return 'news';
			return null;
		}

		function keyFromHash(hash) {
			return Object.keys(panelDefinitions).find((key) => panelDefinitions[key].hash === hash) ?? null;
		}

		function portalHistoryState(depth, key, detail = {}) {
			const currentState = window.history.state && typeof window.history.state === 'object'
				? window.history.state
				: {};
			return {
				...currentState,
				portfolioPortal: true,
				portfolioPortalDepth: depth,
				portfolioPanel: key,
				...detail,
			};
		}

		function currentPortalDepth() {
			const depth = window.history.state?.portfolioPortalDepth;
			return Number.isInteger(depth) && depth > 0 ? depth : 0;
		}

		function isUnmodifiedPrimaryClick(event, anchor) {
			if (event.defaultPrevented || event.button !== 0) return false;
			if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return false;
			if (anchor.hasAttribute('download') || anchor.target.toLowerCase() === '_blank') return false;

			const target = new URL(anchor.href, window.location.href);
			return target.origin === window.location.origin;
		}

		function isEnhanceableClick(event, anchor) {
			if (!isUnmodifiedPrimaryClick(event, anchor)) return false;
			return keyFromUrl(new URL(anchor.href, window.location.href)) !== null;
		}

		function updateTriggerStates(activeKey) {
			const navigationKey = typeof activeKey === 'string' && activeKey.startsWith('work:') ? 'work' : activeKey;
			for (const trigger of triggers) {
				const active = trigger.key === navigationKey;
				trigger.anchor.setAttribute('aria-expanded', String(active));
				if (isMotionStudy && active) trigger.anchor.setAttribute('aria-current', 'page');
				else trigger.anchor.removeAttribute('aria-current');
			}
		}

		function configurePortalSemantics() {
			if (!isMotionStudy) return;
			panel.setAttribute('role', 'region');
			panel.removeAttribute('aria-modal');
			panel.dataset.portalView = 'route';
			panelTitle.setAttribute('aria-hidden', 'true');
			panelTitle.removeAttribute('tabindex');
			status.tabIndex = -1;
			errorRegion.tabIndex = -1;

			if (isB3Motion) {
				b3LiveRegion = document.createElement('p');
				b3LiveRegion.className = 'photo-portal__sr-status';
				b3LiveRegion.setAttribute('role', 'status');
				b3LiveRegion.setAttribute('aria-live', 'polite');
				b3LiveRegion.setAttribute('aria-atomic', 'true');
				shell.append(b3LiveRegion);
			}
		}

		function clearB3PreparationState() {
			b3BusyElement?.setAttribute('aria-busy', 'false');
			b3BusyElement = null;
			if (b3LiveRegion) b3LiveRegion.textContent = '';
		}

		function setB3PreparationState(definition, waiting, token) {
			if (!isB3Motion || token !== activeB3PreparationToken) return;

			if (waiting) {
				b3BusyElement = panel.hidden ? shell : panel;
				b3BusyElement.setAttribute('aria-busy', 'true');
				if (b3LiveRegion) b3LiveRegion.textContent = `Loading ${definition.title} content`;
				return;
			}

			clearB3PreparationState();
		}

		function cancelB3Preparation() {
			if (!isB3Motion) return;
			activeB3PreparationController?.abort();
			activeB3PreparationController = null;
			activeB3PreparationToken += 1;
			clearB3PreparationState();
		}

		function setBrandAvailability(visible) {
			const shouldExpose = !isB3Motion || visible;
			brandLink.classList.toggle('is-shell-brand-visible', shouldExpose);

			if (shouldExpose) {
				brandLink.removeAttribute('aria-hidden');
				brandLink.removeAttribute('tabindex');
				return;
			}

			brandLink.setAttribute('aria-hidden', 'true');
			brandLink.tabIndex = -1;
		}

		function setShellState(state) {
			shell.dataset.portalShellState = state;
			setBrandAvailability(state === 'opening' || state === 'open');
		}

		function prefersReducedMotion() {
			return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		}

		function nextAnimationFrame(signal) {
			if (signal?.aborted) return Promise.resolve();

			return new Promise((resolve) => {
				let settled = false;
				let frameId = null;
				const finish = () => {
					if (settled) return;
					settled = true;
					if (frameId !== null) window.cancelAnimationFrame(frameId);
					signal?.removeEventListener('abort', finish);
					resolve();
				};
				frameId = window.requestAnimationFrame(finish);
				signal?.addEventListener('abort', finish, { once: true });
				if (signal?.aborted) finish();
			});
		}

		async function nextPaint(signal) {
			await nextAnimationFrame(signal);
			if (signal?.aborted) return;
			await nextAnimationFrame(signal);
		}

		function waitForVisualTransition(element, propertyName, maximumMs, signal) {
			if (prefersReducedMotion() || signal?.aborted) return Promise.resolve();

			return new Promise((resolve) => {
				let settled = false;
				let fallbackTimer = null;
				const finish = () => {
					if (settled) return;
					settled = true;
					element.removeEventListener('transitionend', handleEnd);
					signal?.removeEventListener('abort', finish);
					if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
					resolve();
				};
				const handleEnd = (event) => {
					if (event.target === element && event.propertyName === propertyName) finish();
				};
				fallbackTimer = window.setTimeout(finish, maximumMs);
				element.addEventListener('transitionend', handleEnd);
				signal?.addEventListener('abort', finish, { once: true });
				if (signal?.aborted) finish();
			});
		}

		function resetContentTransition() {
			for (const element of [content, errorRegion]) {
				element.classList.remove(
					'is-content-exiting',
					'is-content-entering',
					'is-content-entering-active',
				);
			}
		}

		function resetB3ContentTransition() {
			for (const element of [content, errorRegion]) {
				element.classList.remove('is-b3-content-exiting', 'is-b3-content-entering', 'is-b3-content-entering-active');
			}
		}

		function currentRouteView() {
			return errorRegion.hidden ? content : errorRegion;
		}

		async function commitContentView(commit, outgoingElement, incomingElement, renderToken, animateReplacement, signal) {
			const outgoingHasView = outgoingElement === errorRegion
				? !errorRegion.hidden
				: content.childElementCount > 0;
			const shouldAnimate = animateReplacement && !prefersReducedMotion() && outgoingHasView;

			if (shouldAnimate) {
				outgoingElement.classList.add('is-content-exiting');
				await waitForVisualTransition(outgoingElement, 'opacity', 110, signal);
				if (renderToken !== activeRenderToken || signal?.aborted) {
					resetContentTransition();
					return false;
				}
			}

			commit();
			resetContentTransition();

			if (shouldAnimate) {
				incomingElement.classList.add('is-content-entering');
				await nextAnimationFrame(signal);
				if (renderToken !== activeRenderToken || signal?.aborted) {
					resetContentTransition();
					return false;
				}
				incomingElement.classList.add('is-content-entering-active');
				await waitForVisualTransition(incomingElement, 'opacity', 190, signal);
				if (renderToken !== activeRenderToken || signal?.aborted) {
					resetContentTransition();
					return false;
				}
			}

			resetContentTransition();
			return true;
		}

		async function commitB3ContentView(commit, outgoingElement, incomingElement, renderToken, animateReplacement, signal) {
			const outgoingHasView = outgoingElement === errorRegion
				? !errorRegion.hidden
				: content.childElementCount > 0;
			const shouldAnimate = !prefersReducedMotion();
			const shouldExit = shouldAnimate && animateReplacement && outgoingHasView;

			if (shouldExit) {
				outgoingElement.classList.add('is-b3-content-exiting');
				await waitForVisualTransition(outgoingElement, 'opacity', 110, signal);
				if (renderToken !== activeRenderToken || signal?.aborted) return false;
			}

			commit();
			resetB3ContentTransition();

			if (shouldAnimate) {
				incomingElement.classList.add('is-b3-content-entering');
				await nextPaint(signal);
				if (renderToken !== activeRenderToken || signal?.aborted) return false;
				incomingElement.classList.add('is-b3-content-entering-active');
				await waitForVisualTransition(incomingElement, 'opacity', 260, signal);
				if (renderToken !== activeRenderToken || signal?.aborted) return false;
			}

			resetB3ContentTransition();
			return true;
		}

		function commitRouteView(commit, outgoingElement, incomingElement, renderToken, animateReplacement, signal) {
			if (isB3Motion) {
				return commitB3ContentView(commit, outgoingElement, incomingElement, renderToken, animateReplacement, signal);
			}
			return commitContentView(commit, outgoingElement, incomingElement, renderToken, animateReplacement, signal);
		}

		function settlePanelBusyState() {
			if (isB3Motion) {
				panel.setAttribute('aria-busy', 'false');
				return;
			}

			panel.removeAttribute('aria-busy');
		}

		function finishInitialB3WorksReveal(event) {
			if (!isB3Motion || currentKey !== 'work' || !panel.classList.contains('is-b3-works-awaiting-covers')) return;
			const directory = content.querySelector('.works-directory');
			const activeRoot = directory?.querySelector(':scope > .works-directory__query')?.firstElementChild;
			if (!awaitingWorksReveal || awaitingWorksReveal.renderToken !== activeRenderToken
				|| awaitingWorksReveal.directory !== directory || !directory?.isConnected) return;
			if (!(event.target instanceof HTMLElement) || event.target !== activeRoot || !event.target.isConnected
				|| !event.target.matches('.works-grid, .works-signal, .works-view--music, .works-view__empty')
				|| event.target.classList.contains('is-cover-group-pending')) return;
			const entering = content.classList.contains('is-b3-content-entering');
			awaitingWorksReveal = null;
			panel.classList.remove('is-b3-works-awaiting-covers');
			content.inert = false;
			contextualControls.inert = false;
			playWorksTitle();
			if (!entering && !prefersReducedMotion()) {
				panel.classList.add('is-b3-works-revealing');
				let cleanupTimer = null;
				const finishReveal = () => {
					content.removeEventListener('transitionend', onRevealTransitionEnd);
					window.clearTimeout(cleanupTimer);
					panel.classList.remove('is-b3-works-revealing');
				};
				const onRevealTransitionEnd = (transitionEvent) => {
					if (transitionEvent.target === content && transitionEvent.propertyName === 'opacity') finishReveal();
				};
				content.addEventListener('transitionend', onRevealTransitionEnd);
				// Cleanup is bounded if a browser cancels the transition; this does not delay reveal.
				cleanupTimer = window.setTimeout(finishReveal, 260);
			}
			settlePanelBusyState();
			const focus = pendingWorksFocus;
			pendingWorksFocus = null;
			if (focus?.renderToken === activeRenderToken) restoreWorksOriginFocus(focus.link);
		}

		function restoreWorksOriginFocus(link) {
			if (!(link instanceof HTMLElement) || !link.isConnected || currentKey !== 'work'
				|| !content.contains(link) || content.inert) return;
			const overlay = link.closest('.music-cover-card__overlay');
			if (overlay instanceof HTMLElement && overlay.inert) {
				link.closest('.music-cover-card')?.querySelector('.music-cover-card__reveal')?.click();
			}
			link.focus({ preventScroll: true });
		}

		function setLoadingState(definition, preserveContent) {
			panel.setAttribute('aria-busy', 'true');
			if (!preserveContent) {
				setText(panelTitle, definition.title);
				if (isMotionStudy) {
					panel.removeAttribute('aria-labelledby');
					panel.setAttribute('aria-label', `${definition.title} content`);
				} else {
					panel.setAttribute('aria-labelledby', panelTitle.id);
				}
			}
			status.textContent = isB3Motion ? '' : `Loading ${definition.title}…`;
			if (!preserveContent) {
				clearLanguageControl();
				clearContextualControls();
				destroyActiveWorkDetailAudio();
				destroyWorksMultiView();
				content.replaceChildren();
				errorMessage.textContent = '';
				errorRegion.hidden = true;
				fallbackLink.href = definitionCanonicalUrl(definition);
				scroller.scrollTop = 0;
			}
		}

		function resetB3WorksFilterTransition(directory = content.querySelector('.works-directory')) {
			if (!(directory instanceof HTMLElement)) return;
			directory.classList.remove('is-b3-content-exiting', 'is-b3-content-entering', 'is-b3-content-entering-active');
		}

		function cancelB3WorksFilterTransition() {
			activeWorksFilterController?.abort();
			activeWorksFilterController = null;
			activeWorksFilterToken += 1;
			resetB3WorksFilterTransition();
		}

		function applyWorksView(directory, view, options = {}) {
			if (directory.dataset.worksMultiViewReady === 'true') return setWorksView(directory, view, options);
			return setWorksFilter(directory, view, options);
		}

		function applyWorksSort(directory, sort, options = {}) {
			if (directory.dataset.worksMultiViewReady !== 'true') return null;
			return setWorksSort(directory, sort, options);
		}

		function applyWorksRole(directory, role, options = {}) {
			if (directory.dataset.worksMultiViewReady !== 'true') return null;
			return setWorksRole(directory, role, options);
		}

		function applyWorksStyle(directory, style, options = {}) {
			if (directory.dataset.worksMultiViewReady !== 'true') return null;
			return setWorksStyle(directory, style, options);
		}

		function applyWorksFilters(directory, filters, options = {}) {
			if (directory.dataset.worksMultiViewReady !== 'true') return null;
			return setWorksFilters(directory, filters, options);
		}

		// Signal design: the prototype's View Transition. The same work glides to its new
		// place; works that appear or leave switch on/off like a monitor (see works-signal-01.css).
		function waitForSignalCovers(directory, limit) {
			return new Promise((resolve) => {
				const root = directory.querySelector(':scope > .works-directory__query')?.firstElementChild;
				if (!(root instanceof HTMLElement) || !root.classList.contains('is-cover-group-pending')) { resolve(); return; }
				const timer = window.setTimeout(done, limit);
				root.addEventListener('portfolio:works-cover-group-ready', done, { once: true });
				function done() { window.clearTimeout(timer); resolve(); }
			});
		}

		async function runSignalViewTransition(directory, update) {
			if (prefersReducedMotion() || typeof document.startViewTransition !== 'function') {
				update();
				return;
			}
			const transition = document.startViewTransition(async () => {
				update();
				await waitForSignalCovers(directory, 320);
			});
			// A newer transition or a quick press can skip this one before it starts; `ready` then
			// rejects ("Transition was skipped"). The update still runs, so that is not an error.
			transition.ready.catch(() => {});
			await transition.finished.catch(() => {});
		}

		async function requestB3WorksFilterTransition(request) {
			const directory = request?.directory;
			const view = typeof (request?.view ?? request?.category) === 'string' ? (request.view ?? request.category) : null;
			const sort = typeof request?.sort === 'string' ? request.sort : null;
			const role = typeof request?.role === 'string' ? request.role : null;
			const style = typeof request?.style === 'string' ? request.style : null;
			const type = typeof request?.type === 'string' ? request.type : null;
			const query = typeof request?.query === 'string' ? request.query : null;
			if (!(directory instanceof HTMLElement) || (view === null && sort === null && role === null && style === null && type === null && query === null)) return;
			// A TYPE or SEARCH request (alone, or with ROLE / STYLE from CLEAR ALL) is applied as one filter change.
			const typeFilters = type === null && query === null ? null : {
				...(type !== null ? { type } : {}),
				...(query !== null ? { query } : {}),
				...(role !== null ? { role } : {}),
				...(style !== null ? { style } : {}),
			};
			// Filtering or sorting from inside MUSIC COLLECTIONS keeps the reader there: the section stays where
			// it was on screen while the works above it change. Anything else starts again from the top.
			const collectionsOffset = () => {
				const section = content.querySelector('.music-collections-browser');
				if (!(section instanceof HTMLElement)) return null;
				return section.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
			};
			const before = view === null ? collectionsOffset() : null;
			const keepCollections = before !== null && before < scroller.clientHeight * 0.5;
			const applyRequestedState = () => {
				const detail = typeFilters !== null
					? applyWorksFilters(directory, typeFilters)
					: role !== null && style !== null
					? applyWorksFilters(directory, { role, style })
					: role !== null
						? applyWorksRole(directory, role)
						: style !== null
							? applyWorksStyle(directory, style)
					: sort !== null
						? applyWorksSort(directory, sort)
						: applyWorksView(directory, view);
				const after = keepCollections ? collectionsOffset() : null;
				if (after !== null) scroller.scrollTop += after - before;
				else scroller.scrollTop = 0;
				return detail;
			};
			if (!isB3Motion || currentKey !== 'work' || !directory.isConnected) {
				applyRequestedState();
				return;
			}
			const alreadyActive = typeFilters !== null
				? Object.entries(typeFilters).every(([key, value]) => directory.dataset[`activeWork${key[0].toUpperCase()}${key.slice(1)}`] === value)
				: role !== null && style !== null
				? directory.dataset.activeWorkRole === role && directory.dataset.activeWorkStyle === style
				: role !== null
					? directory.dataset.activeWorkRole === role
					: style !== null
						? directory.dataset.activeWorkStyle === style
				: sort !== null
					? directory.dataset.activeWorkSort === sort
					: (directory.dataset.activeWorkView ?? directory.dataset.activeWorkCategory) === view;
			if (activeWorksFilterController === null && alreadyActive) return;
			if (panel.classList.contains('is-works-signal')) {
				cancelB3WorksFilterTransition();
				await runSignalViewTransition(directory, applyRequestedState);
				return;
			}

			cancelB3WorksFilterTransition();
			const token = ++activeWorksFilterToken;
			const controller = new AbortController();
			const signal = controller.signal;
			activeWorksFilterController = controller;

			if (prefersReducedMotion()) {
				applyRequestedState();
				if (token === activeWorksFilterToken) activeWorksFilterController = null;
				return;
			}

			directory.classList.add('is-b3-content-exiting');
			await waitForVisualTransition(directory, 'opacity', 110, signal);
			if (token !== activeWorksFilterToken || signal.aborted || !directory.isConnected || currentKey !== 'work') return;

			applyRequestedState();
			directory.classList.remove('is-b3-content-exiting');
			directory.classList.add('is-b3-content-entering');
			await nextPaint(signal);
			if (token !== activeWorksFilterToken || signal.aborted || !directory.isConnected || currentKey !== 'work') return;

			directory.classList.add('is-b3-content-entering-active');
			await waitForVisualTransition(directory, 'opacity', 260, signal);
			if (token !== activeWorksFilterToken || signal.aborted) return;

			resetB3WorksFilterTransition(directory);
			activeWorksFilterController = null;
		}

		function initializeRenderedWorksDirectory(key, payload, options = {}) {
			const directory = content.querySelector('.works-directory');
			if (!(directory instanceof HTMLElement)) {
				pendingWorksRestoration = null;
				return null;
			}

			const restoration = key === 'work' ? pendingWorksRestoration : null;
			pendingWorksRestoration = null;
			if (isB3Motion && key === 'work' && panel.classList.contains('is-b3-works-awaiting-covers')) {
				awaitingWorksReveal = { directory, renderToken: activeRenderToken };
			}
			// A shared link or a reload (/?style=rock#work) starts from its address; Back keeps its own.
			const fromUrl = key === 'work' && !restoration ? worksFiltersFromUrl() : null;
			const initialView = restoration?.view ?? restoration?.category ?? fromUrl?.view ?? 'all';
			const initialSorts = restoration?.sorts && typeof restoration.sorts === 'object'
				? restoration.sorts
				: window.history.state?.portfolioWorksSorts && typeof window.history.state.portfolioWorksSorts === 'object'
					? window.history.state.portfolioWorksSorts
					: fromUrl?.sorts ?? {};
			const initialRoles = restoration?.roles && typeof restoration.roles === 'object'
				? restoration.roles
				: window.history.state?.portfolioWorksRoles && typeof window.history.state.portfolioWorksRoles === 'object'
					? window.history.state.portfolioWorksRoles
					: fromUrl?.roles ?? {};
			const initialStyles = restoration?.styles && typeof restoration.styles === 'object'
				? restoration.styles
				: window.history.state?.portfolioWorksStyles && typeof window.history.state.portfolioWorksStyles === 'object'
					? window.history.state.portfolioWorksStyles
					: fromUrl?.styles ?? {};
			const initialQuery = typeof restoration?.query === 'string'
				? restoration.query
				: typeof window.history.state?.portfolioWorksQuery === 'string' ? window.history.state.portfolioWorksQuery : fromUrl?.query ?? '';
			const initialTypes = restoration?.types && typeof restoration.types === 'object'
				? restoration.types
				: window.history.state?.portfolioWorksTypes && typeof window.history.state.portfolioWorksTypes === 'object'
					? window.history.state.portfolioWorksTypes
					: fromUrl?.types ?? {};
			const mountedContextually = isB3Motion && key === 'work'
				? mountWorksContextualControls(directory)
				: false;
			const controlsAlreadyContextual = isB3Motion
				&& key === 'work'
				&& contextualControls.querySelector('.works-directory__controls') instanceof HTMLElement;
			const controlsRoot = mountedContextually || controlsAlreadyContextual ? contextualControls : directory;
			const onWorksStateChange = (detail) => {
				if (!isB3Motion || currentKey !== 'work') return;
				if (!window.history.state?.portfolioPortal) {
					// Opened by typing #work: no Portal state to merge into, but the address still follows.
					window.history.replaceState(window.history.state, '', worksUrlFor(detail));
					return;
				}
				const view = detail.view ?? detail.category ?? 'all';
				window.history.replaceState(
					{
						...window.history.state,
						portfolioWorksView: view,
						portfolioWorksFilter: view,
						portfolioWorksSort: detail.sort ?? 'curated',
						portfolioWorksSorts: detail.sorts ?? {},
						portfolioWorksRole: detail.role ?? 'all',
						portfolioWorksRoles: detail.roles ?? {},
						portfolioWorksStyle: detail.style ?? 'all',
						portfolioWorksStyles: detail.styles ?? {},
						portfolioWorksType: detail.type ?? 'all',
						portfolioWorksTypes: detail.types ?? {},
						portfolioWorksQuery: detail.query ?? '',
					},
					'',
					worksUrlFor(detail),
				);
			};
			if (Array.isArray(payload?.works)) {
				activeWorksMultiView = initializeWorksMultiView(directory, {
					works: payload.works,
					initialView,
					initialSorts,
					initialRoles,
					initialStyles,
					initialTypes,
					initialQuery,
					controlsRoot,
					preserveInitialMarkup: options.preserveInitialMarkup === true,
					signal: isB3Motion && key === 'work',
					hidden: { counts: payload.hidden_works ?? {}, url: hiddenWorksUrl() },
					player: musicPlayer,
					onDisplayRequest(request) {
						cancelB3WorksFilterTransition();
						void runSignalViewTransition(request.directory, () => {
							setWorksDisplay(request.directory, request.display);
							scroller.scrollTop = 0;
						});
					},
					onDisplayChange: onWorksStateChange,
					onViewRequest(request) { void requestB3WorksFilterTransition(request); },
					onViewChange: onWorksStateChange,
					onSortRequest(request) { void requestB3WorksFilterTransition(request); },
					onSortChange: onWorksStateChange,
					onRoleRequest(request) { void requestB3WorksFilterTransition(request); },
					onRoleChange: onWorksStateChange,
					onStyleRequest(request) { void requestB3WorksFilterTransition(request); },
					onStyleChange: onWorksStateChange,
					onFiltersRequest(request) { void requestB3WorksFilterTransition(request); },
					onFiltersChange: onWorksStateChange,
				});
				if (activeWorksMultiView) onWorksStateChange(activeWorksMultiView);
			} else {
				initializeWorksDirectories(directory, {
					initialCategory: initialView,
					controlsRoot,
					onFilterRequest(request) { void requestB3WorksFilterTransition(request); },
					onFilterChange,
				});
			}

			syncWorksFilterRailPosition();
			if (!restoration?.postId) return null;
			if (directory.dataset.worksMultiViewReady !== 'true') applyWorksView(directory, initialView, { emit: false });
			const originLink = directory.querySelector(`.post-${restoration.postId} a[href*="/works/"]`);
			return originLink instanceof HTMLElement ? originLink : null;
		}

		async function renderPayload(key, payload, renderToken, animateReplacement, signal, preservePrerendered = false) {
			if (currentKey !== key || renderToken !== activeRenderToken || signal?.aborted) return;

			const definition = definitionForKey(key);
			if (!definition) return;
			if (definition.kind === 'work-detail' && typeof payload.title === 'string' && payload.title.trim() !== '') {
				definition.title = payload.title.trim();
			}
			applyDocumentSeo(payload.seo);
			applyDocumentStructuredData(payload.structured_data);
			if (preservePrerendered && key === 'work') {
				destroyWorksMultiView();
				initializeRenderedWorksDirectory(key, payload, { preserveInitialMarkup: true });
				fallbackLink.href = payload.canonical_url;
				setText(panelTitle, definition.title);
				status.textContent = '';
				configureRenderedContentHeading(false);
				settlePanelBusyState();
				return;
			}
			const presentation = languagePresentation(payload);
			const template = document.createElement('template');
			template.innerHTML = presentation.html.trim();
			const incomingFragment = template.content.cloneNode(true);
			prepareIncomingPortalFragment(key, incomingFragment);
			const outgoingElement = currentRouteView();
			let restoredWorkLink = null;
			let mountedWorkDetailAudio = null;
			const committed = await commitRouteView(() => {
				awaitingWorksReveal = null;
				pendingWorksFocus = null;
				if (isB3Motion && key === 'work') {
					// Keep the outgoing route visible until its exit completes, then gate only the incoming WORKS view.
					panel.classList.add('is-b3-works-awaiting-covers');
					content.inert = true;
					contextualControls.inert = true;
				}
				clearContextualControls();
				destroyActiveWorkDetailAudio();
				destroyWorksMultiView();
				content.replaceChildren(incomingFragment);
				mountedWorkDetailAudio = mountWorkDetailAudio(key);
				syncRouteRail(definition);
				playPanelTitle(definition);
				syncLanguageControl(presentation, key);
				errorMessage.textContent = '';
				errorRegion.hidden = true;
				fallbackLink.href = payload.canonical_url;
				scroller.scrollTop = 0;
				if (isMotionStudy) {
					panel.removeAttribute('aria-labelledby');
					panel.setAttribute('aria-label', `${definition.title} content`);
				}
				restoredWorkLink = initializeRenderedWorksDirectory(key, payload);
			}, outgoingElement, content, renderToken, animateReplacement, signal);
			if (!committed || currentKey !== key || renderToken !== activeRenderToken || signal?.aborted) {
				if (signal?.aborted) destroyWorkDetailAudio(mountedWorkDetailAudio);
				return;
			}

			status.textContent = '';

			if (key !== 'work') {
				const workCategories = Array.isArray(payload?.work?.categories) ? payload.work.categories : [];
				musicPlayer?.setRouteIsMusic(definition.kind === 'work-detail' && workCategories.some((category) => category?.slug === 'music'));
			}
			configureRenderedContentHeading(restoredWorkLink === null);
			if (restoredWorkLink instanceof HTMLElement) {
				if (key === 'work' && panel.classList.contains('is-b3-works-awaiting-covers')) {
					pendingWorksFocus = { link: restoredWorkLink, renderToken };
				} else {
					restoreWorksOriginFocus(restoredWorkLink);
				}
			}
			if (!(key === 'work' && panel.classList.contains('is-b3-works-awaiting-covers'))) {
				settlePanelBusyState();
			}
			scheduleIdleTask(() => prefetchCounterpart('low'));
		}

		async function renderError(key, renderToken, animateReplacement, signal) {
			if (currentKey !== key || renderToken !== activeRenderToken || signal?.aborted) return;

			const definition = definitionForKey(key);
			if (!definition) return;
			musicPlayer?.setRouteIsMusic(false);
			const outgoingElement = currentRouteView();
			const committed = await commitRouteView(() => {
				clearLanguageControl();
				clearContextualControls();
				destroyActiveWorkDetailAudio();
				destroyWorksMultiView();
				content.replaceChildren();
				syncRouteRail(definition);
				playPanelTitle(definition);
				errorMessage.textContent = `${definition.title} could not be loaded here. Open the full page to continue.`;
				fallbackLink.href = definitionCanonicalUrl(definition);
				errorRegion.hidden = false;
			}, outgoingElement, errorRegion, renderToken, animateReplacement, signal);
			if (!committed || currentKey !== key || renderToken !== activeRenderToken || signal?.aborted) {
				return;
			}
			if (isB3Motion && key === 'work') {
				panel.classList.remove('is-b3-works-awaiting-covers', 'is-b3-works-revealing');
				content.inert = false;
				contextualControls.inert = false;
			}

			if (isMotionStudy) {
				panel.removeAttribute('aria-labelledby');
				panel.setAttribute('aria-label', `${definition.title} unavailable`);
			} else {
				panel.setAttribute('aria-labelledby', panelTitle.id);
			}
			status.textContent = '';
			settlePanelBusyState();
			if (isMotionStudy) errorRegion.focus({ preventScroll: true });
		}

		function retainPrerenderedRouteAfterLoadError(key, renderToken, signal) {
			if (currentKey !== key || renderToken !== activeRenderToken || signal?.aborted) return;
			status.textContent = '';
			errorMessage.textContent = '';
			errorRegion.hidden = true;
			settlePanelBusyState();
		}

		function isValidPanelPayload(payload, expectedSlug) {
			return typeof payload === 'object'
				&& payload !== null
				&& payload.slug === expectedSlug
				&& typeof payload.title === 'string'
				&& typeof payload.html === 'string'
				&& payload.html.trim() !== ''
				&& typeof payload.canonical_url === 'string';
		}

		function isValidWorkPayload(payload, expectedId) {
			return typeof payload === 'object'
				&& payload !== null
				&& payload.id === expectedId
				&& typeof payload.title === 'string'
				&& payload.title.trim() !== ''
				&& typeof payload.html === 'string'
				&& payload.html.trim() !== ''
				&& typeof payload.canonical_url === 'string';
		}

		function isValidDefinitionPayload(payload, definition) {
			return definition.kind === 'work-detail'
				? isValidWorkPayload(payload, definition.postId)
				: isValidPanelPayload(payload, definition.payloadSlug);
		}

		async function requestB3Payload(definition, options = {}) {
			const prefix = options.prefix ?? LANG_PREFIX;
			const cacheKey = definitionCacheKey(definition, prefix);
			const cached = cache.get(cacheKey);
			if (cached) return cached;

			const pending = b3PayloadRequests.get(cacheKey);
			if (pending) return pending;

			const request = (async () => {
				const controller = definition.payloadSlug === 'work' ? new AbortController() : null;
				const timeout = controller === null
					? null
					: window.setTimeout(() => controller.abort(), worksPayloadTimeoutMs);
				try {
					const response = await fetch(definitionRequestUrl(definition, prefix), {
						method: 'GET',
						credentials: 'same-origin',
						headers: { Accept: 'application/json' },
						priority: options.priority === 'low' ? 'low' : options.priority === 'high' ? 'high' : 'auto',
						...(controller ? { signal: controller.signal } : {}),
					});
					if (!response.ok) throw new Error(`Panel request returned HTTP ${response.status}.`);

					const payload = await response.json();
					if (!isValidDefinitionPayload(payload, definition)) {
						throw new Error('Panel response did not match the expected contract.');
					}

					cache.set(cacheKey, payload);
					return payload;
				} catch (error) {
					if (controller?.signal.aborted) throw new Error('WORKS request timed out.');
					throw error;
				} finally {
					if (timeout !== null) window.clearTimeout(timeout);
				}
			})();

			b3PayloadRequests.set(cacheKey, request);
			try {
				return await request;
			} finally {
				if (b3PayloadRequests.get(cacheKey) === request) {
					b3PayloadRequests.delete(cacheKey);
				}
			}
		}

		function prefetchWorks(priority = 'low') {
			const payloadRequest = requestB3Payload(panelDefinitions.work, { priority });
			return payloadRequest.then((payload) => prefetchWorksCriticalCovers(payload.works, { priority }));
		}

		function scheduleIdleTask(task) {
			if ('requestIdleCallback' in window) {
				// The homepage animates continuously, so an idle moment may never come: run it within 1.5 s anyway.
				window.requestIdleCallback(task, { timeout: 1500 });
			} else {
				window.setTimeout(task, 0);
			}
		}

		function waitForHomepageTitle() {
			const title = landing.querySelector('.photo-draft__title');
			if (!(title instanceof HTMLElement) || title.classList.contains('is-font-ready')) return Promise.resolve();
			return new Promise((resolve) => {
				const observer = new MutationObserver(() => {
					if (title.classList.contains('is-font-ready')) finish();
				});
				let timer = null;
				const finish = () => {
					observer.disconnect();
					window.clearTimeout(timer);
					resolve();
				};
				observer.observe(title, { attributes: true, attributeFilter: ['class'] });
				if (title.classList.contains('is-font-ready')) finish();
				else timer = window.setTimeout(finish, 2000);
			});
		}

		async function waitForHomepageCriticalContent() {
			const background = landing.querySelector('.photo-draft__background img');
			await Promise.all([
				waitForHomepageTitle(),
				background instanceof HTMLImageElement && typeof background.decode === 'function'
					? background.decode().catch(() => {})
					: Promise.resolve(),
			]);
			await nextPaint();
		}

		function prefetchOtherB3Payloads() {
			const definitionsBySlug = new Map(
				Object.values(panelDefinitions)
					.filter((definition) => definition.payloadSlug !== 'work')
					.map((definition) => [definition.payloadSlug, definition]),
			);
			void Promise.allSettled(
				[...definitionsBySlug.values()].map((definition) => requestB3Payload(definition, { priority: 'low' })),
			);
		}

		function scheduleB3Prefetch() {
			if (!isB3Motion || b3PrefetchScheduled || document.readyState !== 'complete') return;
			b3PrefetchScheduled = true;
			// Warm every panel in the background, even once a panel is open, so a first visit to WORKS,
			// CV or CONTACT does not wait for the server.
			// Bounded: a slow background image or title font must not hold the prefetch back for long.
			const critical = Promise.race([
				waitForHomepageCriticalContent(),
				new Promise((resolve) => { window.setTimeout(resolve, 2500); }),
			]);
			void critical.then(() => {
				scheduleIdleTask(() => {
					let otherPanelsQueued = false;
					const queueOtherPanels = () => {
						if (otherPanelsQueued) return;
						otherPanelsQueued = true;
						scheduleIdleTask(prefetchOtherB3Payloads);
					};
					// This only bounds unrelated background prefetch; it never gates WORKS or its reveal.
					const otherPanelsFallback = window.setTimeout(queueOtherPanels, 4000);
					void prefetchWorks('low')
						.catch(() => {})
						.finally(() => {
							window.clearTimeout(otherPanelsFallback);
							queueOtherPanels();
						});
				});
			});
		}

		async function loadPanel(key, options) {
			const definition = definitionForKey(key);
			if (!definition) return;
			const preparationIsCurrent = () => options.preparationToken === undefined
				|| options.preparationToken === activeB3PreparationToken;
			const cacheKey = definitionCacheKey(definition);
			const cached = cache.get(cacheKey);
			if (cached) {
				if (preparationIsCurrent()) {
					if (options.commitHistoryOnReady) commitPanelHistory(key, definition, options.historyOptions);
					await renderPayload(key, cached, options.renderToken, options.animateReplacement, options.signal, options.preservePrerendered === true);
				}
				if (options.preparationToken !== undefined) setB3PreparationState(definition, false, options.preparationToken);
				return;
			}

			const controller = new AbortController();
			const requestToken = ++activeRequestToken;
			activeController = controller;

			try {
				let payload;
				if (options.payloadPromise) {
					payload = await options.payloadPromise;
				} else {
					const response = await fetch(definitionRequestUrl(definition), {
						method: 'GET',
						credentials: 'same-origin',
						headers: { Accept: 'application/json' },
						signal: controller.signal,
					});
					if (!response.ok) throw new Error(`Panel request returned HTTP ${response.status}.`);
					payload = await response.json();
				}
				if (!isValidDefinitionPayload(payload, definition)) {
					throw new Error('Panel response did not match the expected contract.');
				}

				cache.set(cacheKey, payload);
				if (requestToken === activeRequestToken && currentKey === key && preparationIsCurrent()) {
					if (options.commitHistoryOnReady) commitPanelHistory(key, definition, options.historyOptions);
					await renderPayload(key, payload, options.renderToken, options.animateReplacement, options.signal, options.preservePrerendered === true);
				}
			} catch (error) {
				if (error instanceof DOMException && error.name === 'AbortError') return;
				if (requestToken === activeRequestToken && currentKey === key && preparationIsCurrent()) {
					if (options.preservePrerendered === true) {
						retainPrerenderedRouteAfterLoadError(key, options.renderToken, options.signal);
					} else {
						await renderError(key, options.renderToken, options.animateReplacement, options.signal);
					}
				}
			} finally {
				if (requestToken === activeRequestToken) activeController = null;
				if (options.preparationToken !== undefined) setB3PreparationState(definition, false, options.preparationToken);
			}
		}

		async function prepareB3Target(key, options = {}) {
			const definition = definitionForKey(key);
			if (!definition) return;

			cancelB3Preparation();
			const controller = new AbortController();
			activeB3PreparationController = controller;
			const token = activeB3PreparationToken;
			const cached = cache.has(definitionCacheKey(definition));
			if (!cached) setB3PreparationState(definition, true, token);

			let preparedB3Payload = null;
			let preparedB3Error = false;
			try {
				preparedB3Payload = await requestB3Payload(definition);
			} catch {
				preparedB3Error = true;
			}

			if (controller.signal.aborted || token !== activeB3PreparationToken) return;
			setB3PreparationState(definition, false, token);
			activeB3PreparationController = null;
			openPanel(key, { ...options, preparedB3Payload, preparedB3Error });
		}

		function requestPanel(key, options = {}) {
			if (isB3Motion && options.preservePrerendered !== true) {
				if (key === 'work') {
					if (currentKey === 'work' && !panel.hidden && panel.classList.contains('is-b3-works-awaiting-covers')) return;
					cancelB3Preparation();
					const definition = panelDefinitions.work;
					const preparationToken = activeB3PreparationToken;
					if (!cache.has(definitionCacheKey(definition))) {
						setB3PreparationState(definition, true, preparationToken);
					}
					const payloadPromise = requestB3Payload(definition, { priority: 'high' });
					void payloadPromise
						.then((payload) => preparationToken === activeB3PreparationToken
							? prefetchWorksCriticalCovers(payload.works, { priority: 'high' })
							: undefined)
						.catch(() => {});
					openPanel(key, { ...options, payloadPromise, deferHistoryUntilPayload: true, preparationToken });
					return;
				}
				void prepareB3Target(key, options);
				return;
			}

			openPanel(key, options);
			// A prerendered route never runs the payload render: warm its other language here.
			if (options.preservePrerendered === true) scheduleIdleTask(() => prefetchCounterpart('low'));
		}

		function commitPanelHistory(key, definition, options) {
			const shouldUpdateHistory = options.updateHistory && options.preparedB3Error !== true;
			const historyReplacement = options.historyReplacement;
			if (
				options.preparedB3Error !== true
				&& typeof historyReplacement?.url === 'string'
				&& typeof historyReplacement?.state === 'object'
				&& historyReplacement.state !== null
			) {
				window.history.replaceState(historyReplacement.state, '', historyReplacement.url);
			}

			if (shouldUpdateHistory && definition.kind === 'work-detail') {
				const nextDepth = currentPortalDepth() + 1;
				window.history.pushState(
					portalHistoryState(nextDepth, key, {
						portfolioWorkId: definition.postId,
						portfolioWorkTitle: definition.title,
						portfolioWorkUrl: definition.canonicalUrl,
					}),
					'',
					definition.canonicalUrl,
				);
			} else if (shouldUpdateHistory && window.location.hash !== definition.hash) {
				const nextDepth = currentPortalDepth() + 1;
				const panelUrl = withoutWorksParams(window.location.href);
				panelUrl.hash = definition.hash;
				window.history.pushState(portalHistoryState(nextDepth, key), '', `${panelUrl.pathname}${panelUrl.search}${panelUrl.hash}`);
			}
		}

		function openPanel(key, options = {}) {
			const definition = definitionForKey(key);
			if (!definition) return;
			awaitingWorksReveal = null;
			pendingWorksFocus = null;
			if (isB3Motion) cancelB3WorksFilterTransition();

			const panelAlreadyOpen = currentKey !== null && !panel.hidden && panel.classList.contains('is-open');
			const isOpenSwitch = isB3Motion && panelAlreadyOpen && currentKey !== key;
			if (isOpenSwitch && panel.classList.contains('is-b3-works-awaiting-covers')) {
				destroyWorksMultiView();
				content.replaceChildren();
			}
			panel.classList.remove('is-b3-works-awaiting-covers', 'is-b3-works-revealing');
			const retryingWorkError = isB3Motion && key === 'work' && currentKey === 'work' && !errorRegion.hidden;
			if (isB3Motion && key === 'work' && (!panelAlreadyOpen || retryingWorkError)) {
				panel.classList.add('is-b3-works-awaiting-covers');
				content.inert = true;
				contextualControls.inert = true;
			} else {
				content.inert = false;
				contextualControls.inert = false;
			}
			activeController?.abort();
			activeController = null;
			activeRequestToken += 1;
			activeVisualController?.abort();
			if (isB3Motion) resetB3ContentTransition();
			activeCloseController?.abort();
			activeVisualController = new AbortController();
			activeCloseToken += 1;
			const renderToken = ++activeRenderToken;
			const deferHistoryUntilPayload = options.deferHistoryUntilPayload === true
				&& !cache.has(definitionCacheKey(definition));
			if (!deferHistoryUntilPayload) commitPanelHistory(key, definition, options);
			const preparedPayload = options.preparedB3Payload ?? cache.get(definitionCacheKey(definition));
			if (preparedPayload) {
				applyDocumentSeo(preparedPayload.seo);
				applyDocumentStructuredData(preparedPayload.structured_data);
			}

			if (!panelAlreadyOpen) setShellState('opening');
			currentKey = key;
			setHeaderActionMode(isB3Motion && definition.kind === 'work-detail' ? 'back' : 'close');
			// No menu links to the price list: beside Close it offers the way back to where it was opened.
			if (backButton instanceof HTMLButtonElement) backButton.hidden = key !== 'services';
			if (options.restoreTarget instanceof HTMLElement) restoreTarget = options.restoreTarget;
			if (options.preservePrerendered === true) initializePrerenderedRoutePresentation(key, definition);
			setLoadingState(definition, isOpenSwitch || options.preservePrerendered === true);
			panel.setAttribute('aria-owns', 'portfolio-music-player portfolio-music-player-status');
			panel.hidden = false;
			landing.inert = true;
			siteHeader.inert = !isMotionStudy;
			shell.classList.add('is-portal-open');
			updateTriggerStates(key);
			if (!panelAlreadyOpen) {
				window.requestAnimationFrame(() => {
					if (renderToken !== activeRenderToken) return;
					panel.classList.add('is-open');
					setShellState('open');
					if (options.preservePrerendered === true && key === 'work') {
						preparePrerenderedWorksCovers(content);
					}
				});
				if (isMotionStudy) status.focus({ preventScroll: true });
				else panelTitle.focus({ preventScroll: true });
			}
			if (options.preservePrerendered === true && key !== 'work') {
				settlePrerenderedRouteWithoutHydration(key, definition);
				return;
			}
			if (isB3Motion && options.preparedB3Error === true) {
				void renderError(key, renderToken, isOpenSwitch, activeVisualController.signal);
			} else {
				void loadPanel(key, {
					renderToken,
					animateReplacement: isOpenSwitch,
					signal: activeVisualController.signal,
					preservePrerendered: options.preservePrerendered === true,
					payloadPromise: options.payloadPromise,
					commitHistoryOnReady: deferHistoryUntilPayload,
					historyOptions: options,
					preparationToken: options.preparationToken,
				});
			}
		}

		async function finishClose(shouldRestoreFocus) {
			const closeToken = ++activeCloseToken;
			awaitingWorksReveal = null;
			pendingWorksFocus = null;
			applyDocumentSeo(landingDocumentSeo);
			applyDocumentStructuredData(landingDocumentStructuredData);
			cancelB3Preparation();
			activeVisualController?.abort();
			activeCloseController?.abort();
			activeCloseController = new AbortController();
			const closeSignal = activeCloseController.signal;
			activeController?.abort();
			if (isB3Motion) cancelB3WorksFilterTransition();
			activeController = null;
			activeRequestToken += 1;
			activeRenderToken += 1;
			currentKey = null;
			destroyActiveWorkDetailAudio();
			destroyWorksMultiView();
			if (isB3Motion) resetB3ContentTransition();
			else resetContentTransition();
			settlePanelBusyState();
			setShellState('closing');
			panel.classList.remove('is-open');
			updateTriggerStates(null);

			const waits = [waitForVisualTransition(panel, 'opacity', 210, closeSignal)];
			if (isB3Motion) waits.push(waitForVisualTransition(brandLink, 'opacity', 200, closeSignal));
			await Promise.all(waits);
			if (closeToken !== activeCloseToken || closeSignal.aborted) return;

			panel.hidden = true;
			panel.classList.remove('is-b3-works-awaiting-covers', 'is-b3-works-revealing');
			content.inert = false;
			contextualControls.inert = false;
			panel.removeAttribute('aria-owns');
			clearRouteRail();
			landing.inert = false;
			siteHeader.inert = false;
			shell.classList.remove('is-portal-open');
			destroyWorksMultiView();
			content.replaceChildren();
			clearLanguageControl();
			clearContextualControls();
			setHeaderActionMode('close');
			if (backButton instanceof HTMLButtonElement) backButton.hidden = true;
			status.textContent = '';
			errorRegion.hidden = true;
			setShellState('landing');
			activeCloseController = null;
			if (shouldRestoreFocus && restoreTarget instanceof HTMLElement && restoreTarget.isConnected) {
				restoreTarget.focus({ preventScroll: true });
			}
		}

		function closePanel(options = {}) {
			if (currentKey === null && panel.hidden) return;
			if (options.updateHistory) {
				const depth = currentPortalDepth();
				if (hasKnownBaseEntry && depth > 0) {
					window.history.go(-depth);
					return;
				}

				window.history.replaceState(portalHistoryState(0, null), '', baseUrl.href);
				hasKnownBaseEntry = true;
			}
			void finishClose(options.restoreFocus !== false);
		}

		function setHeaderActionMode(mode) {
			const normalizedMode = mode === 'back' ? 'back' : 'close';
			closeButton.dataset.portalAction = normalizedMode;
			closeButton.setAttribute('aria-label', normalizedMode === 'back' ? 'Back to Works' : 'Close panel');
		}

		function backToWorks() {
			destroyActiveWorkDetailAudio();
			const historyState = window.history.state && typeof window.history.state === 'object'
				? window.history.state
				: {};
			const view = typeof historyState.portfolioWorksView === 'string'
				? historyState.portfolioWorksView
				: typeof historyState.portfolioWorksFilter === 'string'
					? historyState.portfolioWorksFilter
				: '';
			const postId = Number.parseInt(String(historyState.portfolioWorksOriginPostId ?? 0), 10);
			const validCategories = new Set(['all', 'music', 'live', 'tech']);
			const hasValidOrigin = currentPortalDepth() > 0 && postId > 0 && validCategories.has(view);

			if (hasValidOrigin) {
				// Skip any work pages opened one after another (previous / next, the player) and land on WORKS.
				const worksDepth = Number.parseInt(String(historyState.portfolioWorksDepth ?? ''), 10);
				const steps = Number.isInteger(worksDepth) && worksDepth >= 0 && worksDepth < currentPortalDepth()
					? currentPortalDepth() - worksDepth
					: 1;
				window.history.go(-steps);
				return;
			}

			pendingWorksRestoration = {
				view: 'all',
				sorts: { all: 'curated', music: 'curated', live: 'curated', tech: 'curated' },
				roles: { all: 'all', music: 'all', live: 'all', tech: 'all' },
				styles: { all: 'all', music: 'all', live: 'all', tech: 'all' },
				types: { all: 'all', music: 'all', live: 'all', tech: 'all' },
				query: '',
				postId: 0,
			};
			const matchingTrigger = triggers.find((trigger) => trigger.key === 'work')?.anchor ?? null;
			const historyReplacement = {
				state: portalHistoryState(Math.max(currentPortalDepth() - 1, 0), 'work', {
					portfolioWorksFilter: 'all',
					portfolioWorksView: 'all',
					portfolioWorksSort: 'curated',
					portfolioWorksSorts: { all: 'curated', music: 'curated', live: 'curated', tech: 'curated' },
					portfolioWorksRole: 'all',
					portfolioWorksRoles: { all: 'all', music: 'all', live: 'all', tech: 'all' },
					portfolioWorksStyle: 'all',
					portfolioWorksStyles: { all: 'all', music: 'all', live: 'all', tech: 'all' },
					portfolioWorksType: 'all',
					portfolioWorksTypes: { all: 'all', music: 'all', live: 'all', tech: 'all' },
					portfolioWorksQuery: '',
					portfolioWorksOriginPostId: 0,
				}),
				url: currentPortalDepth() > 0
					? panelDefinitions.work.hash
					: new URL(panelDefinitions.work.canonicalPath, `${window.location.origin}/`).href,
			};
			requestPanel('work', { updateHistory: false, restoreTarget: matchingTrigger, historyReplacement });
		}

		function activateHeaderAction() {
			if (isB3Motion && definitionForKey(currentKey)?.kind === 'work-detail') {
				backToWorks();
				return;
			}

			closePanel({ updateHistory: true, restoreFocus: true });
		}

		function focusableElements() {
			const panelElements = [...panel.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')];
			const playerElements = musicPlayerRoot instanceof HTMLElement && !musicPlayerRoot.hidden
				? [...musicPlayerRoot.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')]
				: [];
			return [...panelElements, ...playerElements]
				.filter((element) => element instanceof HTMLElement && !element.hidden && element.getClientRects().length > 0);
		}

		function handlePanelKeydown(event) {
			if (event.key === 'Escape') {
				event.preventDefault();
				closePanel({ updateHistory: true, restoreFocus: true });
				return;
			}
			if (isMotionStudy) return;
			if (event.key !== 'Tab') return;

			const focusable = focusableElements();
			if (focusable.length === 0) {
				event.preventDefault();
				panelTitle.focus({ preventScroll: true });
				return;
			}

			const first = focusable[0];
			const last = focusable[focusable.length - 1];
			if (event.shiftKey && (document.activeElement === first || document.activeElement === panelTitle)) {
				event.preventDefault();
				last.focus();
			} else if (!event.shiftKey && document.activeElement === last) {
				event.preventDefault();
				first.focus();
			}
		}

		function handleStudyEscape(event) {
			if (!isMotionStudy || panel.hidden || event.key !== 'Escape' || panel.contains(event.target)) return;
			if (event.composedPath().some((node) => node instanceof HTMLDialogElement
				&& node.classList.contains('work-gallery-lightbox'))) return;
			event.preventDefault();
			closePanel({ updateHistory: true, restoreFocus: true });
		}

		// Open one Work as a Portal panel from inside the Portal (player, previous / next links).
		function openWorkPanel(postId, title, url, restoreTarget) {
			const definition = createWorkDefinition(Number.parseInt(String(postId), 10), String(title ?? ''), String(url ?? ''));
			if (!definition) return false;
			if (currentKey === definition.key) return true;
			requestPanel(definition.key, { updateHistory: true, restoreTarget });
			return true;
		}

		// Prefetch a Work page when the pointer rests on, focus reaches, or a finger touches one of its links
		// (WORKS covers and list rows, MUSIC COLLECTIONS titles, previous / next), so opening it is instant.
		let workIntentTimer = 0;
		function workDefinitionFromLink(anchor) {
			const cvWorkId = Number.parseInt(anchor.dataset.workId ?? '', 10);
			if (cvWorkId > 0) return createWorkDefinition(cvWorkId, anchor.dataset.workTitle ?? '', anchor.href);
			const pagerId = Number.parseInt(anchor.dataset.workPagerId ?? '', 10);
			if (pagerId > 0) return createWorkDefinition(pagerId, anchor.dataset.workPagerTitle ?? '', anchor.href);
			const card = anchor.closest('.wp-block-post');
			const postClass = card ? [...card.classList].find((className) => /^post-[1-9]\d*$/.test(className)) : null;
			const postId = postClass ? Number.parseInt(postClass.slice('post-'.length), 10) : 0;
			const title = card?.dataset.workTitle?.trim() || anchor.textContent?.trim() || '';
			return postId > 0 ? createWorkDefinition(postId, title, anchor.href) : null;
		}
		function prefetchWork(definition, priority = 'low') {
			if (!definition || cache.has(definitionCacheKey(definition))) return;
			void requestB3Payload(definition, { priority }).catch(() => {});
		}
		function onWorkLinkIntent(event) {
			if (!isB3Motion || !(event.target instanceof Element)) return;
			const anchor = event.target.closest('a[href*="/works/"]');
			if (!(anchor instanceof HTMLAnchorElement) || !content.contains(anchor)) return;
			window.clearTimeout(workIntentTimer);
			const immediate = event.type !== 'pointerover';
			workIntentTimer = window.setTimeout(() => prefetchWork(workDefinitionFromLink(anchor), 'high'), immediate ? 0 : 90);
		}
		// On a Work page, quietly prefetch its previous and next Works.
		function prefetchWorkNeighbours() {
			scheduleIdleTask(() => {
				for (const anchor of content.querySelectorAll('a[data-work-pager-id]')) {
					if (anchor instanceof HTMLAnchorElement) prefetchWork(workDefinitionFromLink(anchor));
				}
			});
		}

		// A CV credit that is a Work opens it in the Portal (the music keeps playing).
		function handleCvWorkClick(event) {
			if (!isB3Motion || !(event.target instanceof Element)) return;
			const anchor = event.target.closest('a.cv-experience__link[data-work-id]');
			if (!(anchor instanceof HTMLAnchorElement) || !content.contains(anchor) || !isUnmodifiedPrimaryClick(event, anchor)) return;
			if (openWorkPanel(anchor.dataset.workId, anchor.dataset.workTitle, anchor.href, anchor)) event.preventDefault();
		}

		function handleWorkPagerClick(event) {
			if (!isB3Motion || !(event.target instanceof Element)) return;
			const anchor = event.target.closest('a[data-work-pager-id]');
			if (!(anchor instanceof HTMLAnchorElement) || !content.contains(anchor)) return;
			if (definitionForKey(currentKey)?.kind !== 'work-detail' || !isUnmodifiedPrimaryClick(event, anchor)) return;
			if (openWorkPanel(anchor.dataset.workPagerId, anchor.dataset.workPagerTitle, anchor.href, anchor)) event.preventDefault();
		}

		function handleWorkDetailClick(event) {
			if (!isB3Motion || currentKey !== 'work' || !(event.target instanceof Element)) return;
			const anchor = event.target.closest('.works-card a[href*="/works/"], .works-signal a[href*="/works/"], .music-collections a[href*="/works/"]');
			if (!(anchor instanceof HTMLAnchorElement) || !content.contains(anchor)) return;
			if (!isUnmodifiedPrimaryClick(event, anchor)) return;

			const card = anchor.closest('.wp-block-post');
			if (!(card instanceof HTMLElement)) return;
			const postClass = [...card.classList].find((className) => /^post-[1-9]\d*$/.test(className));
			const postId = postClass ? Number.parseInt(postClass.slice('post-'.length), 10) : 0;
			const cardTitle = card.dataset.workTitle?.trim()
				?? card.querySelector('.wp-block-post-title')?.textContent?.trim()
				?? anchor.textContent?.trim()
				?? '';
			const definition = createWorkDefinition(postId, cardTitle, anchor.href);
			if (!definition) return;

			event.preventDefault();
			const directory = card.closest('.works-directory');
			const view = directory instanceof HTMLElement
				? (directory.dataset.activeWorkView ?? directory.dataset.activeWorkCategory ?? directory.querySelector('[data-work-filter][aria-pressed="true"]')?.getAttribute('data-work-filter') ?? 'all')
				: 'all';
			window.history.replaceState(
				portalHistoryState(currentPortalDepth(), 'work', {
					portfolioWorksFilter: view,
					portfolioWorksView: view,
					portfolioWorksOriginPostId: postId,
					// Where the WORKS list sits in history: work pages opened from here (and from their own
					// previous / next links or the player) carry it, so Back to Works can return straight to it.
					portfolioWorksDepth: currentPortalDepth(),
				}),
				'',
				window.location.href,
			);
			pendingWorksRestoration = null;
			requestPanel(definition.key, { updateHistory: true, restoreTarget: anchor });
		}

		// The header pages, and [more] on the Homepage NEWS list.
		for (const anchor of [...navigation.querySelectorAll('a'), ...shell.querySelectorAll('.home-news__more')]) {
			if (!(anchor instanceof HTMLAnchorElement)) continue;
			const key = keyFromUrl(new URL(anchor.href, window.location.href));
			if (key === null) continue;

			anchor.setAttribute('aria-controls', panel.id);
			anchor.setAttribute('aria-expanded', 'false');
			triggers.push({ anchor, key });
			if (isB3Motion && key === 'work' && shell.dataset.portalPrerendered !== 'true') {
				const prefetchOnIntent = () => {
					if (currentKey === null) void prefetchWorks('high').catch(() => {});
				};
				anchor.addEventListener('pointerenter', prefetchOnIntent);
				anchor.addEventListener('focus', prefetchOnIntent);
				anchor.addEventListener('touchstart', prefetchOnIntent, { passive: true });
			} else if (isB3Motion && key !== 'work') {
				// CV / CONTACT / NEWS: start loading as soon as the pointer or focus reaches the link.
				const prefetchOnIntent = () => {
					const definition = definitionForKey(key);
					if (definition && currentKey !== key) void requestB3Payload(definition, { priority: 'high' }).catch(() => {});
				};
				anchor.addEventListener('pointerenter', prefetchOnIntent);
				anchor.addEventListener('focus', prefetchOnIntent);
				anchor.addEventListener('touchstart', prefetchOnIntent, { passive: true });
			}
			anchor.addEventListener('click', (event) => {
				if (!isEnhanceableClick(event, anchor)) return;
				event.preventDefault();

				let nextRestoreTarget = anchor;
				const responsiveContainer = anchor.closest('.wp-block-navigation__responsive-container.is-menu-open');
				if (responsiveContainer instanceof HTMLElement) {
					const menuClose = responsiveContainer.querySelector('.wp-block-navigation__responsive-container-close');
					const menuOpen = navigation.querySelector('.wp-block-navigation__responsive-container-open');
					if (menuClose instanceof HTMLButtonElement) menuClose.click();
					if (menuOpen instanceof HTMLButtonElement) nextRestoreTarget = menuOpen;
				}

				requestPanel(key, { updateHistory: true, restoreTarget: nextRestoreTarget });
			});
		}

		closeButton.addEventListener('click', activateHeaderAction);
		backButton?.addEventListener('click', () => {
			// Opened from its own address there is nothing behind it on this site: WORKS then.
			if (currentPortalDepth() > 0) window.history.back();
			else requestPanel('work', { updateHistory: true, restoreTarget: null });
		});
		content.addEventListener('click', handleWorkDetailClick);
		content.addEventListener('click', handleWorkPagerClick);
		content.addEventListener('click', handleCvWorkClick);
		// An object patched in WORKS can open a page that no menu links to (the price list).
		content.addEventListener('portfolio:open-panel', (event) => {
			if (Object.hasOwn(panelDefinitions, event.detail?.key)) requestPanel(event.detail.key, { updateHistory: true, restoreTarget: null });
		});
		content.addEventListener('pointerover', onWorkLinkIntent, { passive: true });
		content.addEventListener('focusin', onWorkLinkIntent);
		content.addEventListener('touchstart', onWorkLinkIntent, { passive: true });
		panel.addEventListener('portfolio:works-cover-group-ready', finishInitialB3WorksReveal);
		if (isB3Motion) {
			window.addEventListener('resize', scheduleWorksFilterRailPosition, { passive: true });
			if (typeof ResizeObserver === 'function') new ResizeObserver(scheduleWorksFilterRailPosition).observe(scroller);
		}
		panel.addEventListener('keydown', handlePanelKeydown);
		if (musicPlayerRoot instanceof HTMLElement) musicPlayerRoot.addEventListener('keydown', handlePanelKeydown);
		document.addEventListener('keydown', handleStudyEscape);
		brandLink.addEventListener('click', (event) => {
			if (!isMotionStudy || !isUnmodifiedPrimaryClick(event, brandLink)) return;
			event.preventDefault();
			closePanel({ updateHistory: true, restoreFocus: false });
		});
		window.addEventListener('popstate', () => {
			keepChosenLanguage();
			const historyState = window.history.state && typeof window.history.state === 'object'
				? window.history.state
				: {};
			// The first entry is a panel when the visit began on one (/work/); only the landing case
			// below makes it the Homepage that Close can go back to.
			if (currentPortalDepth() === 0) hasKnownBaseEntry = false;
			if (isB3Motion) {
				const workDefinition = workDefinitionFromHistory(historyState);
				if (workDefinition) {
					pendingWorksRestoration = null;
					requestPanel(workDefinition.key, { updateHistory: false, restoreTarget: null });
					return;
				}

				if (historyState.portfolioPanel === 'work') {
					// Left before its filters were recorded: they are still in its address.
					pendingWorksRestoration = (historyState.portfolioWorksView ?? historyState.portfolioWorksFilter) === undefined ? null : {
						view: typeof historyState.portfolioWorksView === 'string'
							? historyState.portfolioWorksView
							: typeof historyState.portfolioWorksFilter === 'string' ? historyState.portfolioWorksFilter : 'all',
						sorts: historyState.portfolioWorksSorts && typeof historyState.portfolioWorksSorts === 'object'
							? historyState.portfolioWorksSorts
							: {},
						roles: historyState.portfolioWorksRoles && typeof historyState.portfolioWorksRoles === 'object'
							? historyState.portfolioWorksRoles
							: {},
						styles: historyState.portfolioWorksStyles && typeof historyState.portfolioWorksStyles === 'object'
							? historyState.portfolioWorksStyles
							: {},
						types: historyState.portfolioWorksTypes && typeof historyState.portfolioWorksTypes === 'object'
							? historyState.portfolioWorksTypes
							: {},
						query: typeof historyState.portfolioWorksQuery === 'string' ? historyState.portfolioWorksQuery : '',
						postId: Number.parseInt(String(historyState.portfolioWorksOriginPostId ?? 0), 10),
					};
					const matchingTrigger = triggers.find((trigger) => trigger.key === 'work')?.anchor ?? null;
					requestPanel('work', { updateHistory: false, restoreTarget: matchingTrigger });
					return;
				}
			}

			// A page opened from its own address (/contact/) has no hash: its entry says what it shows.
			const key = keyFromHash(window.location.hash)
				?? (Object.hasOwn(panelDefinitions, historyState.portfolioPanel) ? historyState.portfolioPanel : null);
			if (key === null) {
				cancelB3Preparation();
				hasKnownBaseEntry = true;
				closePanel({ updateHistory: false, restoreFocus: true });
				return;
			}

			const matchingTrigger = triggers.find((trigger) => trigger.key === key)?.anchor ?? null;
			requestPanel(key, { updateHistory: false, restoreTarget: matchingTrigger });
		});

		// "Skip to content" targets the Homepage landing. With a panel open it moves focus into the
		// panel's content instead: following the landing hash would read as a route back to the
		// Homepage and close the panel.
		document.addEventListener('click', (event) => {
			if (panel.hidden || !(event.target instanceof Element)) return;
			const skip = event.target.closest('a.skip-link');
			if (!(skip instanceof HTMLAnchorElement)) return;
			const content = panel.querySelector('.photo-portal__scroller');
			if (!(content instanceof HTMLElement)) return;
			event.preventDefault();
			content.focus({ preventScroll: true });
		});

		configurePortalSemantics();
		setShellState('landing');
		if (isB3Motion) {
			if (shell.dataset.portalPrerendered !== 'true') {
				if (document.readyState === 'complete') scheduleB3Prefetch();
				else window.addEventListener('load', scheduleB3Prefetch, { once: true });
			}
		}
		const initialWorkId = Number.parseInt(shell.dataset.portalInitialWorkId ?? '', 10);
		const initialWorkDefinition = Number.isInteger(initialWorkId) && initialWorkId > 0
			? createWorkDefinition(
				initialWorkId,
				shell.dataset.portalInitialWorkTitle ?? '',
				shell.dataset.portalInitialWorkUrl ?? window.location.href,
			)
			: null;
		const initialPanelKey = shell.dataset.portalInitialPanel;
		const initialKey = initialWorkDefinition?.key
			?? (Object.hasOwn(panelDefinitions, initialPanelKey) ? initialPanelKey : null)
			?? keyFromHash(window.location.hash);
		const preservePrerenderedInitialContent = shell.dataset.portalPrerendered === 'true'
			&& content.childElementCount > 0;
		if (initialKey === null) {
			hasKnownBaseEntry = true;
			window.history.replaceState(portalHistoryState(0, null), '', window.location.href);
		} else {
			// Opened from its own address: record what this entry shows, as the later entries do, so Back
			// and Forward return to it. After a reload the entry already has its record.
			if (!window.history.state?.portfolioPortal) {
				window.history.replaceState(
					portalHistoryState(0, initialKey, initialWorkDefinition ? {
						portfolioWorkId: initialWorkDefinition.postId,
						portfolioWorkTitle: initialWorkDefinition.title,
						portfolioWorkUrl: initialWorkDefinition.canonicalUrl,
					} : {}),
					'',
					window.location.href,
				);
			}
			requestPanel(initialKey, {
				updateHistory: false,
				restoreTarget: null,
				preservePrerendered: preservePrerenderedInitialContent,
			});
		}
	}
}
