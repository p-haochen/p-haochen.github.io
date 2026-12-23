/*
 * Hidden Works (Portal WORKS only). Works that no list shows can be found in three ways:
 *   1. SLOT      the orange count beside WORKS is a slot machine; three of a kind opens the casino works.
 *   2. SPECTRUM  the covers / list switch, pulled past LIST, has a third position: every hidden work, drawn in sound.
 *   3. PATCH     double-click a blank spot for a new object and type its name: it works at once, in its place.
 *                Only 隱藏作品 needs a wire, to say which of MUSIC / LIVE / LAB is meant.
 * What was found stays found until the tab closes (sessionStorage): it is then an ordinary part of WORKS,
 * the filters and the search. The records are requested only after something was found.
 */
import { signalSynth } from './works-signal-01.js';

const CATS = ['music', 'live', 'tech'];
const GROUPS = ['casino', ...CATS];
const CAT_NAME = { music: 'MUSIC', live: 'LIVE', tech: 'LAB' };
const NS = 'http://www.w3.org/2000/svg';
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const isEnglish = () => document.documentElement.lang.toLowerCase().startsWith('en');
const words = (zh, en) => (isEnglish() ? en : zh);
const wait = (ms) => new Promise((resolve) => { window.setTimeout(resolve, reduced.matches ? Math.min(ms, 60) : ms); });
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const make = (tag, className, text) => {
	const node = document.createElement(tag);
	if (className) node.className = className;
	if (text) node.textContent = text;
	return node;
};
const svgNode = (tag, className) => {
	const node = document.createElementNS(NS, tag);
	if (className) node.setAttribute('class', className);
	return node;
};
const isPlainClick = (event) => !(event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);

/* ---------- what this visit has found ---------- */
const STORE_KEY = 'portfolio:hidden-works';
// places: where an object was opened. { group: { before: ids of the works in front of it, sort } }
const memory = { open: [], spectrum: false, prices: null, places: {} };
try {
	const saved = JSON.parse(window.sessionStorage.getItem(STORE_KEY) ?? '{}');
	if (Array.isArray(saved.open)) memory.open = saved.open.filter((group) => GROUPS.includes(group));
	memory.spectrum = saved.spectrum === true;
	if (Number.isFinite(saved.prices?.x) && Number.isFinite(saved.prices?.y) && (saved.prices.cat === null || CATS.includes(saved.prices.cat))) memory.prices = saved.prices;
	for (const group of GROUPS) {
		const place = saved.places?.[group];
		if (Array.isArray(place?.before) && typeof place.sort === 'string') memory.places[group] = { before: place.before.filter(Number.isInteger), sort: place.sort };
	}
} catch {
	// Storage can be unavailable (private mode); this page still remembers.
}
function remember() {
	try {
		window.sessionStorage.setItem(STORE_KEY, JSON.stringify(memory));
	} catch {
		// See above.
	}
}

const loaded = new Map();
const loading = new Map();
const catsOf = (work) => {
	const cats = (work.categories ?? []).map(({ slug }) => slug).filter((slug) => CATS.includes(slug));
	return cats.length ? cats : ['music'];
};
/** The hidden Works of one language, requested once. */
function load(url) {
	if (loaded.has(url)) return Promise.resolve(loaded.get(url));
	if (!loading.has(url)) {
		loading.set(url, fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } }).then((response) => {
			if (!response.ok) throw new Error(`Hidden Works request returned HTTP ${response.status}.`);
			return response.json();
		}).then((payload) => {
			const works = (Array.isArray(payload?.works) ? payload.works : [])
				.filter((work) => Number.isInteger(work?.id) && work.id > 0 && ['casino', 'general'].includes(work.hidden_group));
			for (const work of works) if (work.cover?.src) new Image().src = work.cover.src;
			loaded.set(url, works);
			return works;
		}).finally(() => loading.delete(url)));
	}
	return loading.get(url);
}
const groupsOf = (work) => (work.hidden_group === 'casino' ? ['casino'] : catsOf(work));
const isFound = (work) => groupsOf(work).some((group) => memory.open.includes(group));

const live = make('p', 'works-hidden-live');
live.setAttribute('role', 'status');
function say(text) {
	if (!live.isConnected) document.body.append(live);
	live.textContent = text;
}

/* ---------- sounds: silent until DSP is on ---------- */
const play = (sound) => { if (signalSynth.SND.on) sound(signalSynth); };
const sounds = {
	tick: () => play(({ into, burst }) => burst(into('music'), { f: 5200 + Math.random() * 1600, q: 1, dur: 0.003, peak: 0.07, type: 'highpass' })),
	stop: (index) => play(({ into, metal, burst }) => { const to = into(CATS[index % 3]); metal(to, { f: 98 * [1, 1.25, 1.5][index % 3], dur: 0.5, peak: 0.12 }); burst(to, { f: 1800, q: 1.4, dur: 0.012, peak: 0.4 }); }),
	miss: () => play(({ into, tone }) => tone(into('music'), { f: 196, to: 110, dur: 0.26, peak: 0.14, type: 'triangle' })),
	win: () => play(({ into, tone, metal, hum }) => {
		const to = into('music');
		[392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(to, { f, at: i * 0.085, dur: 0.34, peak: 0.15, type: 'triangle' }));
		for (let i = 0; i < 22; i += 1) { const f = 2100 + Math.random() * 1500, at = 0.42 + Math.random() * 1.1; tone(to, { f, at, dur: 0.05, peak: 0.05 }); tone(to, { f: f * 1.5, at: at + 0.03, dur: 0.12, peak: 0.04 }); }
		metal(to, { f: 98, dur: 1.2, peak: 0.12 });
		hum(to, { at: 0.02, dur: 0.2, peak: 0.05 });
	}),
	grab: () => play(({ into, tone, burst }) => { const to = into('music'); tone(to, { f: 62, to: 36, dur: 0.16, peak: 0.3 }); burst(to, { f: 3000, q: 2, dur: 0.006, peak: 0.25 }); }),
	plug: (cat) => play(({ into, burst, hum, swell }) => { const to = into(cat); burst(to, { f: 3800, q: 2, dur: 0.008, peak: 0.5 }); hum(to, { at: 0.005, dur: 0.5, peak: 0.12 }); swell(to, { dur: 0.6, peak: 0.2 }); }),
	refuse: (cat) => play(({ into, glitch, burst }) => { const to = into(cat); glitch(to, { dur: 0.16, peak: 0.09 }); burst(to, { f: 6000, q: 0.8, dur: 0.02, peak: 0.4 }); }),
};

/* ---------- SLOT: fair reels ---------- */
// Every reel is drawn on its own, every pull anew: nothing is counted and no pull is a sure win.
// 7 is the common symbol, as on a real machine; three of a kind comes about once in ten pulls.
const SEVEN = 0.46;
const OTHERS = [0, 1, 2, 3, 4, 5, 6, 8, 9];
const chance = () => window.crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const spinReel = () => (chance() < SEVEN ? 7 : OTHERS[Math.floor(chance() * OTHERS.length)]);
const DIGITS = ['01110100011001110101110011000101110', '00100011000010000100001000010001110', '01110100010000100110010001000011111', '01110100010000100110000011000101110', '00010001100101010010111110001000010', '11111100001111000001000011000101110', '00110010001000011110100011000101110', '11111000010001000100010000100001000', '01110100011000101110100011000101110', '01110100011000101111000010001001100'];
function drawDigit(context, digit, x, y, pitch, colour) {
	context.fillStyle = colour;
	for (let i = 0; i < 35; i += 1) if (DIGITS[digit][i] === '1') context.fillRect(x + (i % 5) * pitch, y + Math.floor(i / 5) * pitch, pitch - 1, pitch - 1);
}
const settle = (u) => { const c = 0.9, x = u - 1; return 1 + (c + 1) * x ** 3 + c * x ** 2; }; // out, with a small overshoot
const reelAt = (reel, now) => reel.from + (reel.to - reel.from) * settle(clamp((now - reel.start) / (reel.end - reel.start), 0, 1));

/* ---------- SPECTRUM: covers as sound ---------- */
const THIRD_ICON = '<svg viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path d="M1.5 13V9M4.25 13V4M7 13V6.5M9.75 13V1M12.5 13V7.5" stroke="currentColor" stroke-width="1.4"/></svg>';
const REACH = 32; // how far the switch is pulled for its third position
const HEAT = [[11, 12, 15], [58, 22, 10], [150, 58, 16], [237, 102, 28], [255, 190, 130], [255, 246, 236]];
const heat = (value) => { const at = clamp(value, 0, 1) * (HEAT.length - 1), i = Math.min(HEAT.length - 2, Math.floor(at)); return HEAT[i].map((low, k) => Math.round(low + (HEAT[i + 1][k] - low) * (at - i))); };
let spectrumReturn = null; // the history depth of the WORKS entry a work was opened from
let pricesReturn = null;   // the same for the price list, and how far WORKS was scrolled

/** The cover as loudness per pitch and moment: bright is loud. A light cover is read the other way round. */
async function pictureOf(work) {
	const image = new Image();
	image.src = work.cover?.src ?? '';
	await image.decode().catch(() => {});
	const aspect = image.naturalWidth ? image.naturalWidth / image.naturalHeight : 1, rows = 112, cols = clamp(Math.round(rows * aspect), 60, 220);
	const canvas = make('canvas'), context = canvas.getContext('2d', { willReadFrequently: true });
	canvas.width = cols; canvas.height = rows;
	const cells = new Float32Array(cols * rows);
	if (image.naturalWidth) {
		context.drawImage(image, 0, 0, cols, rows);
		const { data } = context.getImageData(0, 0, cols, rows);
		let edge = 0, edges = 0;
		for (let i = 0; i < cells.length; i += 1) {
			const x = i % cols, y = Math.floor(i / cols);
			cells[i] = (Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) * 0.45 + (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11) * 0.55) / 255;
			if (!x || !y || x === cols - 1 || y === rows - 1) { edge += cells[i]; edges += 1; }
		}
		if (edge / edges > 0.6) cells.forEach((value, i) => { cells[i] = 1 - value; });
		const sorted = [...cells].sort((a, b) => a - b), low = sorted[Math.floor(sorted.length * 0.06)], high = Math.max(low + 0.05, sorted[Math.floor(sorted.length * 0.985)]);
		cells.forEach((value, i) => { cells[i] = clamp((value - low) / (high - low), 0, 1); });
		// Soft covers have little contrast: their outlines are drawn stronger than their surfaces.
		const plain = cells.slice(), at = (x, y) => plain[clamp(y, 0, rows - 1) * cols + clamp(x, 0, cols - 1)];
		for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1) {
			let around = 0;
			for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, 2], [-2, 2], [2, -2]]) around += at(x + dx, y + dy) / 8;
			const value = at(x, y);
			cells[y * cols + x] = clamp(value * 0.82 + Math.abs(value - around) * 1.15, 0, 1);
		}
	} else cells.forEach((_, i) => { cells[i] = Math.random() ** 4; });
	return { aspect, cols, rows, cells };
}
function paintPicture(canvas, { cols, rows, cells }) {
	canvas.width = cols * 4; canvas.height = rows * 4;
	const context = canvas.getContext('2d');
	for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1) {
		context.fillStyle = `rgb(${heat(cells[y * cols + x] * 0.94 + Math.random() * 0.09).join(',')})`;
		context.fillRect(x * 4, y * 4, 4, 3);
	}
}
/** The same picture as sound: one sine per row, as loud as the row is bright. An analyser would show the cover. */
function soundOf(ac, { cols, rows, cells }, seconds) {
	const rate = 22050, length = Math.floor(rate * seconds), buffer = ac.createBuffer(1, length, rate), out = buffer.getChannelData(0), bands = 56, step = length / cols;
	for (let band = 0; band < bands; band += 1) {
		const row = Math.floor(band / bands * rows), f = 7200 * (190 / 7200) ** (band / (bands - 1)), turn = 2 * Math.PI * f / rate, c = 2 * Math.cos(turn), phase = Math.random() * 6.28;
		let a = Math.sin(phase - turn), b = Math.sin(phase - 2 * turn);
		for (let col = 0; col < cols; col += 1) {
			const here = cells[row * cols + col] ** 2.2, next = cells[row * cols + Math.min(cols - 1, col + 1)] ** 2.2, from = Math.floor(col * step), to = Math.min(length, Math.floor((col + 1) * step));
			for (let i = from; i < to; i += 1) { const s = c * a - b; b = a; a = s; out[i] += s * (here + (next - here) * (i - from) / (to - from)); }
		}
	}
	const peak = out.reduce((most, value) => Math.max(most, Math.abs(value)), 1e-6);
	for (let i = 0; i < length; i += 1) out[i] = out[i] / peak * Math.min(1, i / 400, (length - i) / 400);
	return buffer;
}
/** Something is always there in a spectrogram: a low hum, its harmonics, and noise. */
function paintFloor(canvas, W, H) {
	const cell = 5, cols = Math.max(1, Math.ceil(W / cell)), rows = Math.max(1, Math.ceil(H / cell)), context = canvas.getContext('2d');
	canvas.width = cols; canvas.height = rows;
	const image = context.createImageData(cols, rows), lines = [0.965, 0.93, 0.872, 0.79, 0.66].map((v) => Math.round(v * rows));
	for (let y = 0; y < rows; y += 1) for (let col = 0; col < cols; col += 1) {
		const hum = lines.includes(y) ? 0.22 + 0.12 * Math.sin(col * 0.11 + y) : 0, value = Math.random() ** 5 * (0.1 + 0.3 * (y / rows) ** 3) + Math.random() * 0.03 + hum * (0.7 + Math.random() * 0.3), [r, g, b] = heat(value), i = (y * cols + col) * 4;
		image.data[i] = r; image.data[i + 1] = g; image.data[i + 2] = b; image.data[i + 3] = 255;
	}
	context.putImageData(image, 0, 0);
}

/* ---------- PATCH: object names ---------- */
const NAMES = new Map([['博奕遊戲', 'casino'], ['隱藏作品', 'hidden'], ['價目表', 'prices']]);
// Visitors of the English site cannot type the Chinese names.
const ENGLISH_NAMES = new Map([['casinogames', 'casino'], ['hiddenworks', 'hidden'], ['pricelist', 'prices']]);
const PRICES_PATH = '/services/';
const PATCH_LIMIT = 6;
function kindOf(text) {
	const name = text.normalize('NFKC').toLowerCase().replace(/[\s"'“”‘’「」]/g, '');
	return NAMES.get(name) ?? (isEnglish() ? ENGLISH_NAMES.get(name) : undefined) ?? null;
}
let patchCount = 0;
const newPatch = (fields) => { patchCount += 1; return { id: patchCount, text: '', cat: null, solved: false, ...fields }; };
// The objects stay where they are while the visitor looks at other pages.
const patches = memory.prices ? [newPatch({ ...memory.prices, solved: true })] : [];

/**
 * @param {object} options
 * @param {object} options.state    The WORKS directory state of works-multiview-01.js.
 * @param {Function} options.render renderView( state, view ) of works-multiview-01.js.
 * @param {object} options.config   { counts: { casino, music, live, tech }, url }.
 */
export function createHiddenWorks({ state, render, config }) {
	const listed = state.works;
	const counts = { casino: 0, music: 0, live: 0, tech: 0, ...config.counts };
	const total = GROUPS.reduce((sum, group) => sum + counts[group], 0);
	const { url } = config;
	const watch = new AbortController();
	const on = (target, type, handler, options = {}) => target.addEventListener(type, handler, { ...options, signal: watch.signal });
	let view = null;       // the signal view on screen
	let busy = false;
	let gone = false;
	let reels = null;
	let front = [];        // the found works, the last ones first
	let backTo = null;     // back from the price list: the scroll position of its object
	let behind = false;    // found while the spectrogram covers the list: drawn when it closes

	const scrollerOf = () => state.container.closest('.photo-portal__scroller');
	const portalOf = () => state.container.closest('.photo-portal');
	const tileOf = (id) => state.container.querySelector(`.works-signal .post-${id}`);
	const network = () => (view?.display === 'covers' && view.NET.host?.isConnected ? view.NET : null);

	/* ---------- found Works join the list ---------- */
	function join() {
		const found = (loaded.get(url) ?? []).filter(isFound);
		const rank = (work) => Math.min(...groupsOf(work).map((group) => memory.open.indexOf(group)).filter((index) => index >= 0));
		found.sort((a, b) => rank(a) - rank(b));
		const ids = new Set(found.map(({ id }) => id));
		front = found.map(({ id }) => id);
		state.works = [...found, ...listed.filter(({ id }) => !ids.has(id))];
	}
	/** @param {object|null} place Where the works go in the list; without one they come first. */
	function open(groups, place = null) {
		memory.open = [...groups, ...memory.open.filter((group) => !groups.includes(group))];
		for (const group of groups) if (place) memory.places[group] = place; else delete memory.places[group];
		remember();
	}
	const placeOf = (work, sort) => memory.open.filter((group) => groupsOf(work).includes(group)).map((group) => memory.places[group]).find((place) => place?.sort === sort) ?? null;
	/** The cell of the cover grid nearest to an object, and the works in front of that cell. */
	function placeAt(box, NET, ids) {
		const cells = [...NET.nodes.values()], first = cells[0];
		if (!first) return { before: [], sort: 'curated' };
		// The next free cell counts too: an object can lie below the last work.
		const row = cells.filter(({ y }) => y === first.y), next = cells.length % row.length;
		const free = { ...row[next], y: next ? cells.at(-1).y : cells.at(-1).y + first.h + 30 };
		const x = box.x + box.w / 2, y = box.y + box.h / 2;
		const far = (cell) => Math.hypot(cell.x + cell.w / 2 - x, cell.y + cell.h / 2 - y);
		const index = [...cells, free].reduce((best, cell, i, all) => (far(cell) < far(all[best]) ? i : best), 0);
		return { before: cells.map(({ item }) => item.id).filter((id) => !ids.includes(id)).slice(0, index), sort: state.directory.dataset.activeWorkSort ?? 'curated' };
	}
	function coversReady(limit) {
		return new Promise((resolve) => {
			const root = state.container.firstElementChild;
			if (!root?.classList.contains('is-cover-group-pending')) { resolve(); return; }
			const timer = window.setTimeout(resolve, limit);
			root.addEventListener('portfolio:works-cover-group-ready', () => { window.clearTimeout(timer); resolve(); }, { once: true });
		});
	}
	/** Same view, same place, now with what was found. */
	function redraw() {
		const scroller = scrollerOf(), top = scroller?.scrollTop ?? 0;
		join();
		render(state, state.directory.dataset.activeWorkView ?? 'all');
		if (scroller) scroller.scrollTop = top;
	}
	/**
	 * Opens groups and draws WORKS with them: in front, or where an object ( box ) lies. The other works slide to
	 * their new places. An object turns into its works and the page does not move.
	 */
	async function reveal(groups, { after = () => {}, box = null } = {}) {
		const works = await load(url);
		if (gone) return [];
		const ids = works.filter((work) => groupsOf(work).some((group) => groups.includes(group))).map(({ id }) => id);
		const NET = box ? network() : null;
		open(groups, NET ? placeAt(box, NET, ids) : null);
		const scroller = scrollerOf(), top = scroller?.scrollTop ?? 0, y = box?.el.getBoundingClientRect().top ?? 0;
		const draw = () => {
			const current = state.directory.dataset.activeWorkView ?? 'all';
			const fits = current === 'all' || works.some((work) => ids.includes(work.id) && catsOf(work).includes(current));
			const target = fits ? current : 'all';
			join();
			let detail = NET ? render(state, target) : null;
			// Filters and a search stay as they are unless they would hide what was found.
			if (!detail || !ids.some(tileOf)) {
				if (!NET) state.sorts[target] = 'curated';
				for (const key of ['roles', 'styles', 'types']) state[key][target] = 'all';
				state.query = '';
				detail = render(state, target);
			}
			state.onViewChange?.(detail);
			if (scroller) {
				scroller.scrollTop = NET ? top : 0;
				const rect = NET ? tileOf(ids.find(tileOf))?.getBoundingClientRect() : null, clip = scroller.getBoundingClientRect();
				// Other filters or a taller bar can move the cell: the page follows it.
				if (rect && (y < rect.top - rect.height || y > rect.bottom + rect.height || rect.bottom < clip.top + 40 || rect.top > clip.bottom - 40)) scroller.scrollTop += rect.top + rect.height / 2 - y;
			}
			// The modules were placed before the scroll position came back: place them again.
			view?.NET.srcs.forEach((src) => { src.y = null; });
			if (network()) view.netKick();
			after(ids);
		};
		if (NET) {
			const covers = new Map([...NET.nodes].map(([id, { tile }]) => [id, { rect: tile.getBoundingClientRect(), image: tile.querySelector('.works-node__media img') }]));
			const from = box.el.getBoundingClientRect();
			draw();
			if (!reduced.matches) await growFrom(box, from, covers, ids);
		} else if (!reduced.matches && typeof document.startViewTransition === 'function') {
			const transition = document.startViewTransition(async () => { draw(); await coversReady(320); });
			transition.ready.catch(() => {});
			await transition.finished.catch(() => {});
		} else draw();
		return ids;
	}
	/**
	 * The object grows into its works while the other covers move over. This happens inside the scrolling page
	 * ( a view transition would draw the covers over the bar ) and the covers keep the pictures they already show.
	 */
	async function growFrom(box, from, covers, ids) {
		const NET = network(), shown = view;
		if (!NET) return;
		const centre = (rect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
		const start = centre(from), moves = [];
		for (const [id, node] of NET.nodes) {
			const { tile } = node, rect = tile.getBoundingClientRect(), end = centre(rect), old = covers.get(id), found = ids.includes(id);
			const image = tile.querySelector('.works-node__media img');
			if (image && old?.image?.complete && old.image.naturalWidth && old.image.style.opacity !== '0') image.replaceWith(old.image);
			if (!found && !old) { void tile.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 }); continue; }
			const at = found ? start : centre(old.rect), dx = at.x - end.x, dy = at.y - end.y;
			if (found) { tile.style.zIndex = '4'; void tile.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 }); }
			if (found || dx || dy) moves.push({ node, tile, found, dx, dy, x: node.x, y: node.y, sx: found ? from.width / rect.width : 1, sy: found ? from.height / rect.height : 1 });
		}
		NET.svg.getAnimations?.({ subtree: true }).forEach((animation) => animation.finish());
		NET.host.append(box.el);
		box.el.inert = true;
		void box.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, fill: 'forwards' }).finished.catch(() => {}).then(() => box.el.remove());
		const began = performance.now();
		await new Promise((resolve) => {
			const step = (now) => {
				const u = clamp((now - began) / 620, 0, 1), left = (1 - u) ** 3, stay = !gone && view === shown;
				for (const { node, tile, found, dx, dy, x, y, sx, sy } of moves) {
					node.x = x + dx * left;
					node.y = y + dy * left;
					tile.style.translate = left && stay ? `${(dx * left).toFixed(1)}px ${(dy * left).toFixed(1)}px` : '';
					if (found) tile.style.scale = left && stay ? `${(1 + (sx - 1) * left).toFixed(3)} ${(1 + (sy - 1) * left).toFixed(3)}` : '';
					if (found && !left) tile.style.zIndex = '';
				}
				if (stay) shown.updateWires();
				if (left && stay) window.requestAnimationFrame(step); else resolve();
			};
			step(began);
		});
	}
	/** Lights the found works and their wires for a moment, or their rows in the list. */
	async function present(ids) {
		const titles = (loaded.get(url) ?? []).filter(({ id }) => ids.includes(id)).map(({ title }) => title);
		say(`${words('已找到隱藏作品：', 'Hidden works found: ')}${titles.join(words('、', ', '))}`);
		const tiles = ids.map((id) => [id, tileOf(id)]).filter(([, tile]) => tile);
		if (!tiles.length) return;
		tiles.forEach(([, tile]) => tile.classList.add('is-hidden-found'));
		if (!network()) return;
		const shown = view;
		shown.NET.host.classList.add('is-hidden-present');
		tiles.forEach(([id]) => shown.hotWire(id, true));
		await wait(1700);
		shown.NET.host.classList.remove('is-hidden-present');
		await wait(900);
		tiles.forEach(([id, tile]) => { if (!tile.matches(':hover') && !tile.contains(document.activeElement)) shown.hotWire(id, false); });
	}
	const failed = () => say(words('隱藏作品沒有載入，請再試一次。', 'The hidden works did not load. Please try again.'));

	/* ---------- SLOT ---------- */
	const countOf = () => state.controlsRoot.querySelector('.works-bar__count');
	const slotReady = () => counts.casino > 0 && !memory.open.includes('casino');

	async function pull() {
		const count = countOf(), title = count?.closest('.works-bar__title');
		if (busy || !title || !slotReady()) return;
		busy = true;
		closeSpectrum();
		const result = [spinReel(), spinReel(), spinReel()];
		const win = result.every((digit) => digit === result[0]);
		const ready = win ? load(url).then(() => true, () => false) : null;
		const from = count.textContent.trim().padStart(3, '0').slice(-3).split('').map(Number);
		const slot = make('span', 'works-slot');
		const strips = result.map(() => {
			const reel = make('span', 'works-slot__reel'), strip = make('span', 'works-slot__strip');
			for (let i = 0; i <= 10; i += 1) strip.append(make('i', '', String(i % 10)));
			reel.append(strip);
			slot.append(reel);
			return strip;
		});
		slot.style.left = `${count.offsetLeft - 2}px`;
		slot.style.top = `${Math.round(title.clientHeight / 2 - 15)}px`;
		title.append(slot);
		title.classList.add('has-slot');

		// Two of a kind: the third reel takes its time.
		const now = performance.now(), suspense = result[0] === result[1] ? 900 : 0;
		reels = {
			win: false,
			digit: result[0],
			list: result.map((digit, i) => {
				const turns = 2 + i + (i === 2 && suspense ? 2 : 0);
				return { stopped: false, from: from[i], to: from[i] + turns * 10 + ((digit - from[i] + 10) % 10), start: now + i * 50, end: now + (reduced.matches ? 1 : 850 + i * 380 + (i === 2 ? suspense : 0)) };
			}),
		};
		view?.NET.host?.classList.add('is-hidden-reels');
		view?.visKick();
		await new Promise((resolve) => {
			const last = [0, 0, 0];
			const frame = (time) => {
				reels.list.forEach((reel, i) => {
					const at = reelAt(reel, time);
					strips[i].style.transform = `translateY(calc(var(--h) * ${-(((at % 10) + 10) % 10).toFixed(3)}))`;
					if (Math.floor(at) !== last[i]) { last[i] = Math.floor(at); if (!reel.stopped) sounds.tick(); }
					if (!reel.stopped && time >= reel.end) {
						reel.stopped = true;
						strips[i].parentElement.classList.add('is-stopped');
						view?.NET.srcs.get(CATS[i])?.el.classList.add('is-hidden-stop');
						sounds.stop(i);
					}
				});
				if (gone || reels.list.every((reel) => reel.stopped)) resolve(); else window.requestAnimationFrame(frame);
			};
			window.requestAnimationFrame(frame);
		});

		let found = [];
		if (win && !gone) {
			reels.win = true;
			slot.classList.add('is-win');
			sounds.win();
			view?.NET.paths.forEach((_, id) => window.setTimeout(() => view.sendPulse(id), Math.random() * 600));
			const [arrived] = await Promise.all([ready, wait(1150)]);
			if (arrived && !gone) found = await reveal(['casino'], { after: (ids) => ids.slice(0, 3).forEach((id) => spinCover(tileOf(id))) });
			else if (!gone) failed();
		} else {
			await wait(160);
			sounds.miss();
			await wait(360);
		}
		reels = null;
		view?.NET.host?.classList.remove('is-hidden-reels');
		view?.NET.srcs.forEach((src) => src.el.classList.remove('is-hidden-stop'));
		slot.classList.add('is-leaving');
		await wait(160);
		slot.remove();
		title.classList.remove('has-slot');
		busy = false;
		if (found.length) await present(found);
	}

	/** A cover arrives as three vertical reels of other covers that stop on this one. */
	function spinCover(tile) {
		const media = tile?.querySelector('.works-node__media'), final = media?.querySelector('img');
		if (!final || reduced.matches) return;
		const height = media.clientHeight, size = Math.min(height, media.clientWidth), left = (media.clientWidth - size) / 2;
		const others = [...state.container.querySelectorAll('.works-node__media img')].filter((image) => image !== final && image.naturalWidth).slice(0, 12);
		const host = make('span', 'works-slot-cover');
		host.setAttribute('aria-hidden', 'true');
		const cell = (image, i) => {
			const node = make('i'), nw = image.naturalWidth || 1, nh = image.naturalHeight || 1, scale = Math.max(size / nw, size / nh);
			Object.assign(node.style, {
				height: `${height}px`,
				backgroundImage: `url("${image.currentSrc || image.src}")`,
				backgroundSize: `${nw * scale}px ${nh * scale}px`,
				backgroundPosition: `${(size - nw * scale) / 2 - i * size / 3}px ${(height - nh * scale) / 2}px`,
			});
			return node;
		};
		let spinning = 3;
		for (let i = 0; i < 3; i += 1) {
			const frame = make('span'), strip = make('span'), cells = 9 + i * 3;
			Object.assign(frame.style, { left: `${left + i * size / 3}px`, width: `${size / 3 + (i < 2 ? 0.5 : 0)}px` });
			strip.append(cell(final, i));
			for (let k = 0; k < cells && others.length; k += 1) strip.append(cell(others[(k * 5 + i * 3) % others.length], i));
			frame.append(strip);
			host.append(frame);
			strip.animate([
				{ transform: `translateY(${-height * (strip.children.length - 1)}px)`, easing: 'cubic-bezier(.2,.6,.2,1)' },
				{ transform: 'translateY(5px)', offset: 0.93, easing: 'ease-out' },
				{ transform: 'translateY(0)' },
			], { duration: 1250 + i * 420, fill: 'backwards' }).finished
				.then(() => { sounds.stop(i); spinning -= 1; if (!spinning) host.remove(); }).catch(() => host.remove());
		}
		media.append(host);
	}

	/* ---------- SPECTRUM ---------- */
	const spec = { box: null, raf: 0, stopSound: null, watch: null };
	const switchOf = () => state.controlsRoot.querySelector('.works-bar__display');
	const pullTo = (value) => switchOf()?.style.setProperty('--pull', `${value.toFixed(1)}px`);
	let pulling = null, eatClick = 0;

	function syncSwitch() {
		const group = switchOf();
		if (!group || !total) return;
		group.classList.add('has-third');
		let third = group.querySelector('.works-bar__third');
		if (!third) {
			third = make('button', 'works-bar__third');
			third.type = 'button';
			third.setAttribute('aria-label', 'Spectrum');
			third.innerHTML = THIRD_ICON;
			group.append(third);
		}
		// Before it is found it is only the end of the switch; afterwards it stays an ordinary button.
		third.tabIndex = memory.spectrum ? 0 : -1;
		if (memory.spectrum) third.removeAttribute('aria-hidden'); else third.setAttribute('aria-hidden', 'true');
		third.setAttribute('aria-pressed', String(Boolean(spec.box)));
		group.classList.toggle('is-third', Boolean(spec.box));
		if (!pulling) pullTo(memory.spectrum ? REACH : 0);
	}

	function closeSpectrum({ focus = false, now = false } = {}) {
		if (!spec.box) return;
		const { box } = spec;
		window.cancelAnimationFrame(spec.raf);
		spec.stopSound?.();
		spec.watch?.abort();
		spec.box = null;
		const scroller = scrollerOf();
		if (scroller) scroller.inert = false;
		if (behind && !gone) { behind = false; redraw(); }
		syncSwitch();
		if (now || reduced.matches || !box.isConnected) box.remove();
		else { box.inert = true; void box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }).finished.catch(() => {}).then(() => box.remove()); }
		if (focus) switchOf()?.querySelector('.works-bar__third')?.focus({ preventScroll: true });
	}

	/** The Portal opens works from its own list, so the link goes through there: same page change, same Back. */
	function openThroughPortal(work) {
		const host = state.container.querySelector('.works-signal');
		if (!host) { window.location.assign(work.canonical_url); return; }
		const item = make('div', `wp-block-post post-${work.id}`), link = make('a', '', work.title);
		item.dataset.workTitle = work.title;
		item.dataset.workId = String(work.id);
		item.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden';
		link.href = work.canonical_url;
		item.append(link);
		host.append(item);
		spectrumReturn = window.history.state?.portfolioPortalDepth ?? 0;
		link.click();
	}

	async function openSpectrum({ instant = false } = {}) {
		const page = portalOf()?.querySelector('.photo-portal__surface'), scroller = scrollerOf();
		if (spec.box || busy || !page || !scroller) return;
		const box = make('section', 'works-spectrum');
		spec.box = box;
		let works;
		try {
			works = await load(url);
		} catch {
			works = [];
		}
		if (spec.box !== box || gone) return;
		if (!works.length) { spec.box = null; pullTo(0); failed(); return; }
		memory.spectrum = true;
		// What was found before keeps its place; the rest joins behind it.
		const fresh = GROUPS.filter((group) => !memory.open.includes(group));
		if (fresh.length) { memory.open.push(...fresh); behind = true; }
		remember();

		box.setAttribute('aria-label', 'Spectrogram');
		box.tabIndex = -1;
		box.innerHTML = '<div class="works-spectrum__axis" aria-hidden="true"></div><div class="works-spectrum__scroll"><div class="works-spectrum__strip"><canvas class="works-spectrum__floor" aria-hidden="true"></canvas><i class="works-spectrum__head" aria-hidden="true"></i></div></div><button type="button" class="works-spectrum__play">PLAY</button>';
		const find = (name) => box.querySelector(`.works-spectrum__${name}`), strip = find('strip'), track = find('scroll'), head = find('head'), floor = find('floor');
		scroller.inert = true;
		syncSwitch();
		box.style.top = `${scroller.offsetTop}px`;
		page.append(box);
		if (!reduced.matches && !instant) box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
		const pictures = await Promise.all(works.map(pictureOf));
		if (spec.box !== box) return;

		const W = track.clientWidth, H = track.clientHeight, phone = W < 760, tall = Math.min(H * (phone ? 0.52 : 0.6), 460), side = phone ? 28 : 64, between = phone ? 40 : 56;
		['8k', '4k', '2k', '1k', '500', '250'].forEach((label, i) => { const mark = make('span', '', label); mark.style.top = `${10 + i * 14}%`; find('axis').append(mark); });
		const natural = pictures.map(({ aspect }) => Math.min(tall * aspect, W * (phone ? 0.76 : 0.42)));
		// On a wide screen all of them fit side by side when they can.
		const wanted = natural.reduce((sum, width) => sum + width, 0), space = W - side * 2 - between * (works.length - 1), fit = !phone && wanted > space ? Math.max(0.5, space / wanted) : 1;
		// One or two works do not fill the screen: they stand in its middle.
		const used = wanted * fit + between * (works.length - 1);
		let x = Math.max(side, (W - used) / 2);
		const items = works.map((work, i) => {
			const width = natural[i] * fit, link = make('a', 'works-spectrum__work'), picture = make('span', 'works-spectrum__picture'), canvas = make('canvas'), cover = new Image(), text = make('span', 'works-spectrum__text');
			paintPicture(canvas, pictures[i]);
			if (work.cover?.src) cover.src = work.cover.src;
			cover.alt = '';
			link.href = work.canonical_url;
			link.draggable = false;
			picture.style.aspectRatio = String(pictures[i].aspect);
			picture.append(canvas, cover);
			text.append(make('span', 'works-spectrum__name', work.title), make('span', 'works-spectrum__meta', [CAT_NAME[catsOf(work)[0]], work.year].filter(Boolean).join('   ')));
			link.append(picture, text);
			Object.assign(link.style, { left: `${x}px`, width: `${width}px` });
			link.addEventListener('click', (event) => {
				if (!isPlainClick(event)) return;
				event.preventDefault();
				openThroughPortal(work);
			});
			strip.append(link);
			const item = { link, picture, from: x, to: x + width, data: pictures[i], played: false };
			x += width + between;
			return item;
		});
		const wide = Math.max(W, x - between + side);
		strip.style.width = `${wide}px`;
		paintFloor(floor, wide, H);

		let at = 0, last = performance.now(), follow = true, done = false, source = null;
		const speed = clamp(wide / (works.length * 2.9), 90, 420);
		const stopSound = () => { if (source) { const { node, gain, ac } = source; gain.gain.setTargetAtTime(0, ac.currentTime, 0.04); window.setTimeout(() => node.stop(), 200); source = null; } };
		spec.stopSound = stopSound;
		const show = () => {
			head.style.transform = `translateX(${at.toFixed(1)}px)`;
			head.classList.toggle('is-done', done);
			floor.style.clipPath = `inset(0 ${Math.max(0, wide - at).toFixed(1)}px 0 0)`;
			items.forEach((item) => {
				const u = clamp((at - item.from) / (item.to - item.from), 0, 1);
				item.picture.style.clipPath = `inset(0 ${((1 - u) * 100).toFixed(2)}% 0 0)`;
				item.link.classList.toggle('is-named', u > 0.98);
				if (u > 0 && u < 1 && !item.played) {
					item.played = true;
					play(({ SND, into }) => {
						stopSound();
						const { ac } = SND, node = ac.createBufferSource(), gain = ac.createGain();
						node.buffer = soundOf(ac, item.data, (item.to - item.from) / speed);
						gain.gain.value = 0.34;
						node.connect(gain); gain.connect(into(null));
						node.start();
						source = { node, gain, ac };
					});
				}
			});
		};
		const tick = (now) => {
			if (!box.isConnected || !state.directory.isConnected) { closeSpectrum({ now: true }); return; }
			const top = `${scroller.offsetTop}px`; // the bar above can change its height
			if (box.style.top !== top) box.style.top = top;
			at = Math.min(wide, at + Math.min(50, now - last) / 1000 * speed);
			last = now;
			if (at >= wide && !done) { done = true; box.classList.add('is-done'); }
			if (!done && follow && wide > W) track.scrollLeft = clamp(at - W * 0.62, 0, wide - W);
			show();
			spec.raf = window.requestAnimationFrame(tick);
		};
		spec.watch = new AbortController();
		const { signal } = spec.watch;
		for (const type of ['pointerdown', 'wheel']) track.addEventListener(type, () => { follow = false; }, { signal, passive: true });
		// A mouse wheel moves along the time axis.
		track.addEventListener('wheel', (event) => { if (wide > W && Math.abs(event.deltaY) > Math.abs(event.deltaX)) { event.preventDefault(); track.scrollLeft += event.deltaY; } }, { signal, passive: false });
		find('play').addEventListener('click', () => {
			const dsp = state.controlsRoot.querySelector('.works-bar__dsp');
			if (dsp?.getAttribute('aria-pressed') === 'false') dsp.click(); // asked to play: then it has to be heard
			stopSound();
			at = 0; done = false; follow = true; last = performance.now();
			box.classList.remove('is-done');
			items.forEach((item) => { item.played = false; });
			track.scrollLeft = 0;
		}, { signal });
		if (instant || reduced.matches) { at = wide; done = true; box.classList.add('is-done'); }
		show();
		spec.raf = window.requestAnimationFrame((now) => { last = now; tick(now); });
		if (!instant) {
			box.focus({ preventScroll: true });
			say(`${words('已找到隱藏作品：', 'Hidden works found: ')}${works.map(({ title }) => title).join(words('、', ', '))}`);
		}
	}

	/* The switch: pulled past LIST it gives, and there is one more position. */
	on(document, 'pointerdown', (event) => {
		const group = event.target instanceof Element ? event.target.closest('.works-bar__display') : null;
		if (!group || group !== switchOf() || !total || event.button !== 0 || memory.spectrum || busy) return;
		pulling = { id: event.pointerId, x: event.clientX, value: 0, moved: false };
	}, { capture: true });
	on(document, 'pointermove', (event) => {
		if (!pulling || event.pointerId !== pulling.id) return;
		const dx = event.clientX - pulling.x;
		if (!pulling.moved && dx < 5) return;
		pulling.moved = true;
		switchOf()?.classList.add('is-pulling');
		// Stiff at first, then it gives.
		const value = clamp(dx < 14 ? dx * 0.35 : 5 + (dx - 14) * 0.9, 0, REACH);
		if (Math.floor(value / 8) !== Math.floor(pulling.value / 8)) sounds.tick();
		pulling.value = value;
		pullTo(value);
	}, { capture: true });
	const letSwitchGo = (event) => {
		if (!pulling || event.pointerId !== pulling.id) return;
		const { moved, value } = pulling;
		pulling = null;
		switchOf()?.classList.remove('is-pulling');
		if (!moved) return;
		eatClick = performance.now();
		if (event.type === 'pointerup' && value > REACH * 0.7) { sounds.grab(); void openSpectrum(); } else pullTo(0);
	};
	on(document, 'pointerup', letSwitchGo, { capture: true });
	on(document, 'pointercancel', letSwitchGo, { capture: true });
	on(document, 'touchmove', (event) => { if (pulling && event.cancelable) event.preventDefault(); }, { passive: false });

	on(document, 'click', (event) => {
		if (!(event.target instanceof Element) || !state.controlsRoot.contains(event.target)) return;
		if (event.target.closest('.works-bar__display') && performance.now() - eatClick < 250) {
			eatClick = 0;
			event.preventDefault();
			event.stopImmediatePropagation();
			return;
		}
		if (event.target.closest('.works-bar__third')) {
			event.stopPropagation();
			if (spec.box) closeSpectrum(); else void openSpectrum();
			return;
		}
		// Any other control of the bar belongs to the list: go back to it first.
		if (spec.box && !event.target.closest('.works-bar__dsp')) closeSpectrum();
		if (event.target.closest('.works-bar__count')) void pull();
	}, { capture: true });
	on(window, 'keydown', (event) => {
		if (event.key === 'Escape' && spec.box) { event.preventDefault(); event.stopImmediatePropagation(); closeSpectrum({ focus: true }); return; }
		if (event.key === 'ArrowRight' && total && !spec.box && event.target instanceof Element && event.target.closest('[data-work-display="list"]')) { event.preventDefault(); void openSpectrum(); }
	}, { capture: true });

	/* ---------- PATCH ---------- */
	let boxes = new Map();    // patch id → its elements in the view on screen
	let wires = null;         // the svg that holds the objects' own wires
	let aiming = null;        // { patch, point, cat, armed }: a wire in the hand, or one looking for a module

	const spotOf = (patch, NET, box) => {
		const host = NET.host.getBoundingClientRect(), clip = scrollerOf()?.getBoundingClientRect();
		const bottom = Math.max(NET.H, (clip?.bottom ?? 0) - host.top - 12);
		return { x: clamp(patch.x, 0, Math.max(0, NET.W - box.w)), y: clamp(patch.y, 0, Math.max(0, bottom - box.h)) };
	};
	const outletOf = (box, NET) => (NET.vertical ? { x: box.x + box.w / 2, y: box.y } : { x: box.x, y: box.y + box.h / 2 });
	function cord(from, to, vertical) {
		if (vertical) { const d = Math.max(24, Math.abs(to.y - from.y) * 0.5); return `M${from.x},${from.y} C${from.x},${from.y - d} ${to.x},${to.y + d} ${to.x},${to.y}`; }
		const d = Math.max(40, Math.abs(from.x - to.x) * 0.5), sag = Math.min(60, Math.hypot(from.x - to.x, from.y - to.y) * 0.12);
		return `M${from.x},${from.y} C${from.x - d},${from.y + sag} ${to.x + d},${to.y + sag} ${to.x},${to.y}`;
	}
	function drawPatches() {
		const NET = network();
		if (!NET) return;
		for (const patch of patches) {
			const box = boxes.get(patch.id);
			if (!box) continue;
			Object.assign(box, spotOf(patch, NET, box));
			box.el.style.transform = `translate3d(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px, 0)`;
			const held = aiming?.patch === patch ? aiming : null, cat = held ? held.cat : patch.cat;
			const end = (cat && view.portOf(cat)) || held?.point || null;
			if (end) box.wire.setAttribute('d', cord(outletOf(box, NET), end, NET.vertical)); else box.wire.removeAttribute('d');
			box.wire.classList.toggle('is-held', Boolean(held));
			box.el.classList.toggle('is-wired', Boolean(patch.cat));
		}
		wires?.classList.toggle('is-held', Boolean(aiming));
	}
	function note(patch, text, bad = false) {
		const box = boxes.get(patch.id);
		if (!box) return;
		box.note.textContent = text;
		box.el.classList.toggle('is-bad', bad);
		if (text) say(text);
	}
	function shake(el, className) {
		el.classList.remove(className);
		void el.offsetWidth;
		el.classList.add(className);
		window.setTimeout(() => el.classList.remove(className), 420);
	}
	function target(cat) {
		const NET = network();
		NET?.srcs.forEach((src, key) => src.el.classList.toggle('is-hidden-target', key === cat));
	}
	function stopAiming() {
		aiming = null;
		target(null);
		network()?.host.classList.remove('is-hidden-wiring');
		drawPatches();
	}
	/** The price list object is remembered for the visit. */
	function rememberPrices() {
		const last = patches.findLast((patch) => patch.solved);
		memory.prices = last ? { x: last.x, y: last.y, cat: last.cat } : null;
		remember();
	}
	function removePatch(patch) {
		if (aiming?.patch === patch) stopAiming();
		const index = patches.indexOf(patch), box = boxes.get(patch.id);
		if (index >= 0) patches.splice(index, 1);
		boxes.delete(patch.id);
		if (patch.solved) rememberPrices();
		if (!box) return;
		box.wire.remove();
		box.el.remove();
	}

	/** Runs the object: its name is enough, only the hidden works need a wire. `go`: asked for, so a page may open. */
	async function run(patch, go = true) {
		const box = boxes.get(patch.id);
		if (!box || patch.solved || patch.busy) return;
		const kind = kindOf(patch.text), { cat } = patch;
		if (!patch.text) { note(patch, ''); return; }
		if (!kind || (kind === 'casino' && !counts.casino)) {
			shake(box.el, 'is-shaking');
			if (cat) sounds.refuse(cat);
			note(patch, words('沒有這個物件', 'No such object'), true);
			return;
		}
		if (kind === 'hidden' && !cat) { note(patch, ''); return; }
		const refuse = (text) => {
			const module = network()?.srcs.get(cat)?.el;
			if (module) shake(module, 'is-hidden-refused');
			sounds.refuse(cat);
			patch.cat = null;
			note(patch, text, true);
			drawPatches();
		};
		const group = kind === 'casino' ? 'casino' : cat;
		if (kind === 'hidden' && !counts[group]) { refuse(words(`${CAT_NAME[cat]} 目前沒有隱藏作品`, `Nothing hidden in ${CAT_NAME[cat]} yet`)); return; }

		patch.busy = true;
		note(patch, '');
		box.el.classList.add('is-live');
		sounds.plug(cat ?? 'music');
		const ready = kind === 'prices' ? Promise.resolve(true) : load(url).then(() => true, () => false);
		const [arrived] = await Promise.all([ready, pulse(box, cat)]);
		patch.busy = false;
		if (gone || !patches.includes(patch)) return; // left or deleted meanwhile
		if (!arrived) { box.el.classList.remove('is-live'); note(patch, words('沒有載入，請再試一次', 'Did not load. Try again'), true); return; }
		if (kind === 'prices') {
			patch.solved = true;
			rememberPrices();
			const NET = network();
			if (NET && boxes.get(patch.id) === box) {
				// From now on its name is a link.
				const focused = box.el.contains(document.activeElement);
				box.el.remove();
				box.wire.remove();
				const link = buildPatch(patch, NET);
				drawPatches();
				if (focused) link.name.focus({ preventScroll: true });
			}
			if (go) openPrices();
			return;
		}
		if (busy) return;
		busy = true;
		// The object stays on screen until its works take its place.
		patches.splice(patches.indexOf(patch), 1);
		const ids = await reveal([group], { box });
		sounds.win();
		busy = false;
		await present(ids);
	}
	async function pulse(box, cat) {
		const shown = network()?.srcs.get(cat)?.el;
		shown?.classList.add('is-hidden-target');
		if (!reduced.matches && box.wire.hasAttribute('d')) {
			const light = svgNode('path', 'works-net__pulse');
			light.setAttribute('d', box.wire.getAttribute('d'));
			box.wire.after(light);
			const total = light.getTotalLength();
			light.style.strokeDasharray = `40 ${total + 80}`;
			await light.animate([{ strokeDashoffset: 40 }, { strokeDashoffset: -total }], { duration: clamp(total * 0.9, 420, 900), easing: 'cubic-bezier(.45,0,.55,1)' }).finished.catch(() => {});
			light.remove();
		}
		await wait(260);
		shown?.classList.remove('is-hidden-target');
	}
	function openPrices() {
		pricesReturn = { depth: window.history.state?.portfolioPortalDepth ?? 0, top: scrollerOf()?.scrollTop ?? 0 };
		state.directory.dispatchEvent(new CustomEvent('portfolio:open-panel', { bubbles: true, detail: { key: 'services' } }));
	}
	function connect(patch, cat) {
		stopAiming();
		if (patch.solved) { if (cat) { patch.cat = cat; rememberPrices(); } drawPatches(); return; }
		patch.cat = cat;
		drawPatches();
		if (!cat) return;
		void run(patch);
		if (!patch.text) boxes.get(patch.id)?.name.focus({ preventScroll: true });
	}

	function buildPatch(patch, NET) {
		const el = make('div', `works-patch${patch.solved ? ' is-solved' : ''}`), port = make('button', 'works-patch__port'), close = make('button', 'works-patch__delete'), text = make('span', 'works-patch__note');
		const name = make(patch.solved ? 'a' : 'input', 'works-patch__name');
		el.setAttribute('role', 'group');
		el.tabIndex = -1; // a click selects it, Delete removes it
		close.type = 'button';
		close.setAttribute('aria-label', words('刪除物件', 'Delete object'));
		el.setAttribute('aria-label', words('物件', 'Object'));
		port.type = 'button';
		port.setAttribute('aria-label', words('接線：按 Enter，再用方向鍵選方塊', 'Wire: press Enter, then choose a module with the arrow keys'));
		if (patch.solved) {
			name.textContent = words('價目表', 'price list');
			name.href = `${(document.documentElement.dataset.portfolioLangPrefix ?? '').replace(/\/$/, '')}${PRICES_PATH}`;
			name.draggable = false;
		} else {
			Object.assign(name, { type: 'text', value: patch.text, placeholder: words('輸入物件名稱', 'object name'), maxLength: 24, autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' });
			name.setAttribute('autocapitalize', 'off');
			name.setAttribute('aria-label', words('物件名稱', 'Object name'));
		}
		el.append(port, name, close, text);
		const wire = svgNode('path', 'works-patch__wire');
		wires.append(wire);
		NET.host.append(el);
		const box = { el, port, name, note: text, wire, w: el.offsetWidth, h: el.offsetHeight, x: 0, y: 0 };
		boxes.set(patch.id, box);

		let committed = patch.text;
		const commit = (go) => {
			if (patch.solved || patch.text === committed) return;
			committed = patch.text;
			void run(patch, go);
		};
		const erase = () => { sounds.miss(); removePatch(patch); };
		if (!patch.solved) {
			name.addEventListener('input', () => { patch.text = name.value.trim(); note(patch, ''); });
			name.addEventListener('keydown', (event) => {
				if (event.isComposing || event.keyCode === 229) { event.stopPropagation(); return; }
				if (event.key === 'Enter') {
					event.preventDefault();
					committed = null;
					commit(true);
					if (kindOf(patch.text) === 'hidden' && !patch.cat) port.focus({ preventScroll: true });
				}
			});
			el.addEventListener('focusout', (event) => {
				// Still in the object, or reaching for its wire.
				if (press || el.contains(event.relatedTarget)) return;
				if (patches.includes(patch)) commit(false);
				// An object without a name and without a wire goes away again, as in a patcher.
				window.setTimeout(() => { if (!patch.text && !patch.cat && aiming?.patch !== patch && !el.contains(document.activeElement)) removePatch(patch); }, 0);
			});
		}
		el.addEventListener('keydown', (event) => {
			if (event.key === 'Escape') {
				event.preventDefault();
				event.stopPropagation();
				if (aiming?.patch === patch) { stopAiming(); return; }
				if (!patch.solved) removePatch(patch);
				NET.host.querySelector('.works-node__link')?.focus({ preventScroll: true });
			} else if (['Delete', 'Backspace'].includes(event.key) && (patch.solved || event.target !== name)) {
				event.preventDefault();
				erase();
				NET.host.querySelector('.works-node__link')?.focus({ preventScroll: true });
			} else if (event.key === 'Enter' && event.target === el && !patch.solved) {
				event.preventDefault();
				name.focus({ preventScroll: true });
			} else if (event.target === port && aiming?.patch === patch && event.key.startsWith('Arrow')) {
				event.preventDefault();
				const cats = [...NET.srcs.keys()], step = ['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1;
				aiming.cat = cats[(cats.indexOf(aiming.cat) + step + cats.length) % cats.length];
				target(aiming.cat);
				say(CAT_NAME[aiming.cat]);
				drawPatches();
			}
		});

		/* the wire: drag it to a module, or press the outlet and then the module */
		let press = null, eaten = 0;
		const inside = (event) => { const rect = NET.host.getBoundingClientRect(); return { x: event.clientX - rect.left, y: event.clientY - rect.top }; };
		const moduleAt = (point) => {
			let hit = null;
			NET.srcs.forEach((src, cat) => { if (point.x > src.x - 20 && point.x < src.x + NET.srcW + 34 && point.y > src.y - 20 && point.y < src.y + NET.srcH + 20) hit = cat; });
			return hit;
		};
		// On a phone the modules can be above the screen: the page follows a wire held near its edge.
		const follow = () => {
			if (!press?.moved || !NET.vertical || !press.event) return;
			const scroller = scrollerOf(), rect = scroller.getBoundingClientRect(), y = press.event.clientY;
			const push = y < rect.top + 70 ? (y - rect.top - 70) / 6 : y > rect.bottom - 50 ? (y - rect.bottom + 50) / 6 : 0;
			if (push) { scroller.scrollTop += push; aim(press.event); }
			press.raf = window.requestAnimationFrame(follow);
		};
		const aim = (event) => {
			const point = inside(event), cat = moduleAt(point);
			if (cat !== aiming.cat) { target(cat); if (cat) sounds.tick(); }
			Object.assign(aiming, { point, cat });
			drawPatches();
		};
		port.addEventListener('pointerdown', (event) => {
			if (event.button !== 0 || patch.busy) return;
			event.stopPropagation();
			port.setPointerCapture(event.pointerId);
			press = { x: event.clientX, y: event.clientY, moved: false, event: null, raf: 0 };
		});
		port.addEventListener('pointermove', (event) => {
			if (!press) return;
			if (!press.moved) {
				if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < 5) return;
				press.moved = true;
				aiming = { patch, point: null, cat: null, armed: false };
				NET.host.classList.add('is-hidden-wiring');
				sounds.grab();
				press.raf = window.requestAnimationFrame(follow);
			}
			press.event = event;
			aim(event);
		});
		const drop = (event) => {
			if (!press) return;
			const { moved, raf } = press;
			press = null;
			window.cancelAnimationFrame(raf);
			if (!moved) return;
			eaten = performance.now();
			connect(patch, event.type === 'pointerup' ? aiming?.cat ?? null : null);
		};
		port.addEventListener('pointerup', drop);
		port.addEventListener('pointercancel', drop);
		port.addEventListener('contextmenu', (event) => event.preventDefault());
		port.addEventListener('click', () => {
			if (performance.now() - eaten < 250 || patch.busy) return;
			if (aiming?.patch === patch) { connect(patch, aiming.cat); return; }
			aiming = { patch, point: null, cat: null, armed: true };
			NET.host.classList.add('is-hidden-wiring');
			say(words('選一個方塊', 'Choose a module'));
			drawPatches();
		});

		/* the box: drag it by anything but its outlet */
		close.addEventListener('pointerdown', (event) => event.stopPropagation());
		close.addEventListener('mousedown', (event) => event.preventDefault()); // the name keeps the focus: nothing runs
		close.addEventListener('click', (event) => { event.stopPropagation(); erase(); });

		let move = null, dropped = 0, selected = false;
		// As in a patcher: the first click selects a named object, the next one edits its name.
		el.addEventListener('mousedown', (event) => {
			if (event.button !== 0 || port.contains(event.target) || close.contains(event.target) || (!patch.solved && (!patch.text || document.activeElement === name))) return;
			event.preventDefault();
			selected = document.activeElement === el;
			el.focus({ preventScroll: true });
		});
		el.addEventListener('pointerdown', (event) => {
			if (event.button !== 0 || port.contains(event.target) || document.activeElement === name && !patch.solved) return;
			move = { x: event.clientX, y: event.clientY, x0: box.x, y0: box.y, moved: false };
			event.stopPropagation();
		});
		el.addEventListener('pointermove', (event) => {
			if (!move) return;
			const dx = event.clientX - move.x, dy = event.clientY - move.y;
			if (!move.moved && Math.hypot(dx, dy) < 5) return;
			if (!move.moved) { move.moved = true; el.setPointerCapture(event.pointerId); el.classList.add('is-moving'); }
			patch.x = move.x0 + dx;
			patch.y = move.y0 + dy;
			drawPatches();
		});
		const letGo = () => {
			if (!move) return;
			if (move.moved) {
				dropped = performance.now();
				Object.assign(patch, { x: box.x, y: box.y });
				if (patch.solved) rememberPrices();
			}
			move = null;
			el.classList.remove('is-moving');
		};
		el.addEventListener('pointerup', letGo);
		el.addEventListener('pointercancel', letGo);
		el.addEventListener('dragstart', (event) => event.preventDefault());
		el.addEventListener('click', (event) => {
			if (performance.now() - dropped < 250) { event.preventDefault(); event.stopPropagation(); return; }
			if (patch.solved && name.contains(event.target) && isPlainClick(event)) { event.preventDefault(); event.stopPropagation(); openPrices(); return; }
			if (selected && !patch.solved) { selected = false; name.focus({ preventScroll: true }); }
		});
		return box;
	}

	/** A new object with its left edge at the point, given in the network's own pixels. */
	function addPatch(point) {
		const NET = network();
		if (!NET || busy) return;
		const loose = patches.filter((patch) => !patch.solved);
		if (loose.length >= PATCH_LIMIT) removePatch(loose[0]);
		const patch = newPatch({ x: point.x - (NET.vertical ? 74 : 14), y: point.y - 18 });
		patches.push(patch);
		const box = buildPatch(patch, NET);
		drawPatches();
		Object.assign(patch, { x: box.x, y: box.y });
		sounds.grab();
		if (!reduced.matches) box.el.animate([{ opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1 }], { duration: 160, easing: 'cubic-bezier(.2,.8,.2,1)' });
		box.name.focus({ preventScroll: true });
	}

	const TAKEN = 'a, button, input, select, textarea, label, .works-node, .works-net__src, .works-patch, .music-collections-browser, .works-directory__controls';
	let pointer = 'mouse', tap = null, addedAt = 0;
	function blank(event) {
		const NET = network();
		if (!NET || !(event.target instanceof Element) || event.target.closest(TAKEN) || !scrollerOf()?.contains(event.target)) return null;
		const rect = NET.host.getBoundingClientRect(), point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
		return point.y > -24 ? point : null;
	}
	const scroller = scrollerOf();
	if (scroller) {
		on(scroller, 'pointerdown', (event) => {
			pointer = event.pointerType;
			// A wire is waiting for its module: this press is the answer.
			if (!aiming?.armed || !(event.target instanceof Element) || event.target.closest('.works-patch')) return;
			const module = event.target.closest('.works-net__src'), { patch } = aiming;
			note(patch, '');
			if (module) { event.preventDefault(); event.stopPropagation(); }
			connect(patch, module?.dataset.cat ?? null);
		}, { capture: true });
		on(scroller, 'mousedown', (event) => { if (event.detail > 1 && blank(event)) event.preventDefault(); }); // no text selection
		on(scroller, 'dblclick', (event) => {
			const point = pointer === 'mouse' ? blank(event) : null;
			if (point && performance.now() - addedAt > 500) { addedAt = performance.now(); addPatch(point); }
		});
		// Touch: two taps (browsers do not agree on dblclick there).
		on(scroller, 'click', (event) => {
			if (pointer === 'mouse') return;
			const point = blank(event), now = performance.now();
			if (!point) { tap = null; return; }
			if (tap && now - tap.at < 450 && Math.hypot(point.x - tap.x, point.y - tap.y) < 34) { tap = null; addedAt = now; addPatch(point); } else tap = { ...point, at: now };
		});
		// Keyboard: N for a new object, as in a patcher, while a cover has the focus.
		on(scroller, 'keydown', (event) => {
			const NET = network();
			if (event.key.toLowerCase() !== 'n' || event.ctrlKey || event.metaKey || event.altKey || !NET || !(event.target instanceof Element)) return;
			const tile = event.target.closest('.works-node');
			if (!tile) return;
			event.preventDefault();
			const node = NET.nodes.get(Number(tile.dataset.workId));
			addPatch({ x: (node?.x ?? 0) + 14, y: (node?.y ?? 0) + (NET.vertical ? -4 : 0) });
		});
	}

	/* ---------- a visit that has already found something ---------- */
	if (memory.open.length) {
		if (loaded.has(url)) join();
		else {
			void load(url).then(async () => {
				if (gone) return;
				await coversReady(4000);
				if (!gone && !spec.box) redraw();
			}).catch(() => {});
		}
	}
	const returning = spectrumReturn !== null && spectrumReturn === (window.history.state?.portfolioPortalDepth ?? 0) && memory.spectrum;
	spectrumReturn = null;
	if (pricesReturn && pricesReturn.depth === (window.history.state?.portfolioPortalDepth ?? 0)) backTo = pricesReturn.top;
	pricesReturn = null;
	if (returning) window.requestAnimationFrame(() => { if (!gone) void openSpectrum({ instant: true }); });

	return {
		/** Found works stand where their object was, or first in CURATED; the other orders treat them like any work. */
		order(works, sort) {
			// Outside CURATED a place lasts until the visitor sorts again or opens the list with its years.
			for (const [group, place] of Object.entries(memory.places)) if (place.sort !== 'curated' && (place.sort !== sort || state.display !== 'covers')) { delete memory.places[group]; remember(); }
			const found = front.map((id) => works.find((work) => work.id === id)).filter(Boolean);
			const lead = [], placed = [];
			for (const work of found) { const place = placeOf(work, sort); if (place) placed.push([work, place]); else if (sort === 'curated') lead.push(work); }
			if (!lead.length && !placed.length) return works;
			const moved = new Set([...lead, ...placed.map(([work]) => work)]), out = [...lead, ...works.filter((work) => !moved.has(work))];
			// The last found first in front: put them back in the order they were found.
			for (const [work, { before }] of placed.reverse()) {
				const last = before.findLast((id) => out.some((other) => other.id === id));
				out.splice(last === undefined ? 0 : out.findIndex(({ id }) => id === last) + 1, 0, work);
			}
			return out;
		},
		/** Called whenever the WORKS bar was brought up to date. */
		sync() {
			countOf()?.classList.toggle('is-slot', slotReady());
			syncSwitch();
		},
		signal(next) {
			closeSpectrum();
			stopAiming();
			view = next;
			boxes = new Map();
			wires = null;
		},
		laidOut(NET) {
			if (!wires) {
				wires = svgNode('svg', 'works-patch__wires');
				wires.setAttribute('aria-hidden', 'true');
				wires.setAttribute('width', '1');
				wires.setAttribute('height', '1');
				NET.host.append(wires);
			}
			for (const patch of patches) if (!boxes.has(patch.id)) buildPatch(patch, NET);
			drawPatches();
			if (backTo !== null) {
				const top = backTo;
				backTo = null;
				window.requestAnimationFrame(() => { const at = scrollerOf(); if (at && !gone) at.scrollTop = top; });
			}
		},
		wires() { if (patches.length) drawPatches(); },
		/** The modules' displays show the reels while they turn. */
		scope(context, W, H, cat, now) {
			const reel = reels?.list[CATS.indexOf(cat)];
			if (!reel) return false;
			const pitch = 3, step = 20, y = (H - 20) / 2, centre = W / 2 - 7;
			if (reels.win) {
				const flip = Math.floor(now / 110) % 2;
				for (let k = -4; k <= 4; k += 1) drawDigit(context, reels.digit, centre + k * step, y, pitch, (k + flip) % 2 ? '#ed661c' : 'rgba(237,102,28,.28)');
				return true;
			}
			const at = reelAt(reel, now), first = Math.floor(at) - 4;
			for (let k = first; k <= first + 9; k += 1) {
				const near = Math.abs(k - at) < 0.5;
				drawDigit(context, ((k % 10) + 10) % 10, centre + (k - at) * step, y, pitch, near ? (reel.stopped ? '#ed661c' : '#f0eee8') : 'rgba(240,238,232,.2)');
			}
			return true;
		},
		destroy() {
			gone = true;
			closeSpectrum({ now: true });
			watch.abort();
			const group = switchOf();
			group?.classList.remove('has-third', 'is-third', 'is-pulling');
			group?.querySelector('.works-bar__third')?.remove();
			countOf()?.classList.remove('is-slot');
			state.controlsRoot.querySelector('.works-slot')?.remove();
			state.controlsRoot.querySelector('.works-bar__title')?.classList.remove('has-slot');
		},
	};
}
