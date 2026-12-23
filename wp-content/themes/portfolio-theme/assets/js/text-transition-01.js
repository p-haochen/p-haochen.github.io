/*
 * Text transition F, "trace" (docs/prototypes/text-transition-sound).
 *
 * An ember sound wave crosses the place of a word; where its crest has passed, the wave hands over to
 * the letters. Used by the brand role line (brand-mark-01.js), the header navigation
 * (nav-cursor-01.js), the large page names WORKS / ABOUT / CONTACT / NEWS (home-portal-panels-01.js)
 * and YEAR / TYPE / section labels on a Work page (work-detail-j-01.js).
 *
 * To use another version from the prototype, add its entry to EFFECTS (same dur / setup / frame shape)
 * and point ACTIVE at it; the prototype's README lists what else each version needs.
 *
 * The letters are split only while the transition plays. Before and after it the node holds one plain
 * text node, so wrapping, kerning and assistive technology see the real text.
 */
const EMBER = '#ed661c';
const SVG = 'http://www.w3.org/2000/svg';
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const runs = new WeakMap();
let measuring = null;

/** Where the capitals sit inside the line box, so a drawn line shares the letters' height. */
function metrics(line, chars) {
	const style = getComputedStyle(line);
	measuring ??= document.createElement('canvas').getContext('2d');
	measuring.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
	const capital = measuring.measureText('H');
	const h = line.offsetHeight;
	const base = (h - capital.fontBoundingBoxAscent - capital.fontBoundingBoxDescent) / 2 + capital.fontBoundingBoxAscent;
	const cap = capital.actualBoundingBoxAscent;
	const last = chars[chars.length - 1];
	return { h, base, cap, mid: base - cap / 2, w: last.offsetLeft + last.offsetWidth };
}

/*
 * dur(n): length in ms for n characters. setup(line, chars, fontSize): returns the state.
 * frame(t, chars, fontSize, state, line): draws the moment t.
 */
const EFFECTS = {
	trace: {
		dur: (n) => 470 + Math.min(200, n * 14),
		setup(line, chars, fs) {
			const m = metrics(line, chars);
			const svg = document.createElementNS(SVG, 'svg');
			svg.setAttribute('aria-hidden', 'true');
			svg.setAttribute('width', m.w);
			svg.setAttribute('height', m.h);
			svg.style.cssText = 'position:absolute;left:0;top:0;overflow:visible;pointer-events:none';
			const path = document.createElementNS(SVG, 'path');
			path.setAttribute('fill', 'none');
			path.setAttribute('stroke', EMBER);
			path.setAttribute('stroke-width', Math.max(1, fs * 0.08).toFixed(2));
			path.setAttribute('stroke-linejoin', 'round');
			path.setAttribute('stroke-linecap', 'round');
			svg.append(path);
			line.append(svg);
			return { ...m, path, dur: this.dur(chars.length), at: chars.map((c) => c.offsetLeft + c.offsetWidth / 2) };
		},
		frame(t, chars, fs, st) {
			const k = clamp((t - 110) / (st.dur - 190), 0, 1);
			const front = -fs * 0.6 + (st.w + fs * 1.4) * k;
			const grow = clamp(t / 120, 0, 1);
			let d = '';
			for (let x = Math.max(0, front); x <= st.w; x += Math.max(0.8, fs * 0.07)) {
				const near = Math.exp(-(((x - front) / (fs * 2.4)) ** 2)); // the crest rides at the front
				const anchor = clamp((st.w - x) / (fs * 0.9), 0, 1); // the far end stays tied down
				const y = st.mid - st.cap * 0.62 * grow * (0.3 + 0.7 * near) * anchor * Math.sin((x / (fs * 0.95) - t / 95) * Math.PI * 2);
				d += `${d ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(2)}`;
			}
			st.path.setAttribute('d', d);
			chars.forEach((c, i) => { c.style.opacity = clamp((front - st.at[i]) / (fs * 0.6) + 0.5, 0, 1).toFixed(3); });
		},
	},
};
const ACTIVE = 'trace';
// The most one frame may advance the wave. While the page is busy (WORKS lays out all its cards) the
// wave waits instead of being over before it was ever painted.
const MAX_STEP_MS = 50;

/** Read the lines the plain text wraps into: [{ characters: [{ character, left }], gap }]. */
function readLines(node) {
	const source = node.firstChild;
	const range = document.createRange();
	const lines = [];
	let line = null;
	let offset = 0;
	let gap = false;
	for (const character of source.data) {
		range.setStart(source, offset);
		offset += character.length;
		range.setEnd(source, offset);
		const rect = range.getClientRects()[0];
		if (!rect || rect.width === 0) { // collapsed white space
			gap = true;
			continue;
		}
		if (!line || rect.top >= line.bottom - 1) {
			line = { characters: [], gap: gap || line?.characters.at(-1)?.character.trim() === '', bottom: rect.bottom };
			lines.push(line);
		}
		gap = false;
		line.bottom = Math.max(line.bottom, rect.bottom);
		line.characters.push({ character, left: rect.left });
	}
	for (const { characters } of lines) {
		while (characters.length > 0 && characters.at(-1).character.trim() === '') characters.pop();
	}
	return lines.filter(({ characters }) => characters.length > 0);
}

/**
 * Replace the text by one box per line and per character, in exactly the same places. The tags are
 * not spans on purpose: the site styles spans inside these texts (separator dots after each TYPE).
 */
function split(node) {
	const lines = readLines(node);
	if (lines.length === 0) return null;
	const fragment = document.createDocumentFragment();
	const parts = lines.map(({ characters, gap }, index) => {
		const line = document.createElement('text-line');
		// No pointer events: a letter removed under the pointer would make the browser enter the link again.
		line.style.cssText = 'position:relative;display:inline-block;white-space:pre;pointer-events:none';
		const chars = characters.map(({ character }) => {
			const char = document.createElement('text-char');
			char.style.cssText = 'position:relative;display:inline-block;white-space:pre';
			char.textContent = character;
			return char;
		});
		line.append(...chars);
		if (index > 0 && gap) fragment.append(' ');
		fragment.append(line);
		return { line, chars };
	});
	node.replaceChildren(fragment);

	// Separate boxes lose the font's kerning (CONTACT would grow by about 2px): put each pair's back.
	const kerning = parts.map(({ line, chars }, index) => {
		const scale = (line.getBoundingClientRect().width / parseFloat(getComputedStyle(line).width)) || 1;
		const widths = chars.map((char) => char.getBoundingClientRect().width);
		const { characters } = lines[index];
		return characters.map(({ left }, i) => (i === 0 ? 0 : (left - characters[i - 1].left - widths[i - 1]) / scale));
	});
	parts.forEach(({ chars }, index) => chars.forEach((char, i) => {
		if (Math.abs(kerning[index][i]) > 0.02) char.style.marginLeft = `${kerning[index][i].toFixed(3)}px`;
	}));
	return parts;
}

function prepare(node) {
	if (node.getClientRects().length === 0) return null;
	const effect = EFFECTS[ACTIVE];
	return split(node)?.map(({ line, chars }) => {
		const fontSize = parseFloat(getComputedStyle(line).fontSize) || 14;
		const duration = effect.dur(chars.length);
		const state = effect.setup?.(line, chars, fontSize) ?? {};
		return { duration, draw: (t) => effect.frame(Math.min(t, duration), chars, fontSize, state, line) };
	}) ?? null;
}

export function isTextPlaying(node) {
	return runs.has(node);
}

/** Show `text` at once; a transition still running on the node is dropped. */
export function setText(node, text) {
	window.cancelAnimationFrame(runs.get(node)?.frame ?? 0);
	runs.delete(node);
	node.textContent = text;
}

/**
 * Show `text` (default: what the node already says) with the transition. During `delay` the text is
 * held back, so it is not seen once before the wave draws it. `sameFrame` holds it back from this very
 * frame on, for a node that is already laid out: the caller may itself run inside an animation frame,
 * where the next one is a painted frame too late. `onEnd` runs when the plain text is back. Calling it
 * again replaces a running one, without its `onEnd`.
 */
export function playText(node, { text, delay = 0, sameFrame = false, onEnd } = {}) {
	if (!(node instanceof HTMLElement)) return;
	const running = runs.get(node);
	if (!running && node.childElementCount > 0) return;
	const target = text ?? running?.text ?? node.textContent;
	if (running) window.cancelAnimationFrame(running.frame);
	runs.delete(node);
	if (running || node.childNodes.length !== 1 || node.textContent !== target) node.textContent = target;
	if (reduceMotion.matches || target.trim() === '') return;

	const run = { text: target, frame: 0 };
	runs.set(node, run);
	let last = performance.now();
	let t = -delay;
	let parts = null;
	const hold = () => {
		parts = prepare(node);
		parts?.forEach((part) => part.draw(0));
	};
	const finish = () => {
		runs.delete(node);
		node.textContent = target;
		onEnd?.();
	};
	const step = (now) => {
		t += Math.min(now - last, MAX_STEP_MS);
		last = now;
		if (!parts) hold();
		// Gone, or still not displayed when its moment comes: just leave the text.
		if (!node.isConnected || (!parts && t >= 0) || (parts && parts.every((part) => t >= part.duration))) {
			finish();
			return;
		}
		if (parts && t >= 0) parts.forEach((part) => part.draw(t));
		run.frame = window.requestAnimationFrame(step);
	};
	if (sameFrame) hold();
	run.frame = window.requestAnimationFrame(step);
}
