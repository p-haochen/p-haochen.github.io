/**
 * SHARE for Work Details (Portal panel and Direct /works/<slug>/).
 *
 * Draws a 1080×1920 Story card (blurred cover backdrop, cover, category / year,
 * title, the site owner's roles and name, site mark) on a canvas and offers it through the device share sheet
 * (Web Share API with files), so it can be posted to an Instagram Story or any
 * other app. Where file sharing is unavailable the card can be saved and the
 * link copied. No third-party SDK and no network request beyond the cover image.
 */

const ROOT_SELECTOR = '.work-detail';
const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1920;
const CARD_MARGIN = 96;
const COLORS = Object.freeze({
	canvas: '#0b0c0f',
	ink: '#f0eee8',
	muted: '#aaa69f',
	ember: '#ed661c',
	line: 'rgba(240, 238, 232, 0.14)',
});
// The common "share" mark (three connected nodes), not a tray-and-arrow that reads as upload.
const SHARE_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M11.6 3.9 4.4 7.6m0 .8 7.2 3.7" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="12" cy="3.5" r="2.1" fill="currentColor"/><circle cx="4" cy="8" r="2.1" fill="currentColor"/><circle cx="12" cy="12.5" r="2.1" fill="currentColor"/></svg>';

const instances = new WeakMap();

function readSource(root) {
	const script = root.querySelector('script[type="application/json"][data-work-share-source]');
	if (!(script instanceof HTMLScriptElement)) return null;
	try {
		const data = JSON.parse(script.textContent ?? '');
		if (!data || typeof data !== 'object' || typeof data.url !== 'string' || typeof data.title !== 'string') return null;
		const url = new URL(data.url, window.location.origin);
		if (url.origin !== window.location.origin) return null;
		const hero = root.querySelector('.work-detail__hero img');
		const cover = hero instanceof HTMLImageElement && (hero.currentSrc || hero.src)
			? storyCoverSource(hero)
			: typeof data.cover === 'string' && data.cover !== '' ? new URL(data.cover, window.location.origin).href : '';
		return {
			url: url.href,
			slug: url.pathname.split('/').filter(Boolean).pop() || 'work',
			title: data.title.trim() || document.title,
			category: typeof data.category === 'string' ? data.category.trim().toUpperCase() : '',
			year: typeof data.year === 'string' ? data.year.trim() : '',
			// The site owner's roles, from the Work's Credits or else its ROLE field (may be empty).
			roles: Array.isArray(data.roles) ? data.roles.filter((role) => typeof role === 'string' && role.trim() !== '').map((role) => role.trim()) : [],
			person: typeof data.person === 'string' ? data.person.trim() : '',
			cover,
		};
	} catch {
		return null;
	}
}

// The page shows the cover at its on-screen size; the Story card draws it up to
// the card column (CARD_WIDTH less its two margins), so take the smallest
// srcset file that is at least that wide instead of whatever the page loaded.
function storyCoverSource(image) {
	const minimumWidth = CARD_WIDTH - CARD_MARGIN * 2;
	let fitting = null;
	let largest = null;
	for (const candidate of (image.getAttribute('srcset') ?? '').split(',')) {
		const [url, descriptor = ''] = candidate.trim().split(/\s+/);
		const width = descriptor.endsWith('w') ? Number.parseInt(descriptor, 10) : Number.NaN;
		if (!url || !Number.isFinite(width)) continue;
		if (!largest || width > largest.width) largest = { url, width };
		if (width >= minimumWidth && (!fitting || width < fitting.width)) fitting = { url, width };
	}
	const chosen = fitting ?? largest;
	return chosen ? new URL(chosen.url, document.baseURI).href : image.currentSrc || image.src;
}

function loadImage(src) {
	return new Promise((resolve) => {
		if (!src) {
			resolve(null);
			return;
		}
		const image = new Image();
		image.decoding = 'async';
		image.onload = () => resolve(image);
		image.onerror = () => resolve(null);
		image.src = src;
	});
}

function fontFamilyOf(element, fallback) {
	if (!(element instanceof Element)) return fallback;
	const family = window.getComputedStyle(element).fontFamily;
	return family && family.trim() !== '' ? family : fallback;
}

function setSpacing(context, value) {
	if ('letterSpacing' in context) context.letterSpacing = value;
}

/** CJK characters break anywhere; Latin words and numbers stay whole. */
function tokens(text) {
	return text.match(/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]|[^\s\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]+|\s+/g) ?? [];
}

const TITLE_OPENERS = new Set(['《', '【', '〈', '「', '『', '（', '(', '[', '〔']);
const TITLE_CLOSERS = new Set(['》', '】', '〉', '」', '』', '）', ')', ']', '〕']);

/**
 * Title wrap units, matching the Work Detail title (work-detail-j-01.js
 * titleSegments): break at spaces, before an opening bracket, after a closing
 * bracket and after "|"; a unit wider than the line falls back to tokens().
 */
function titleTokens(context, text, maxWidth) {
	const segments = [];
	let current = '';
	let depth = 0;
	let spaceBefore = false;
	const push = () => {
		if (current !== '') segments.push({ text: current, spaceBefore });
		current = '';
		spaceBefore = false;
	};
	for (const character of text.replace(/\s+/g, ' ').trim()) {
		if (character === ' ' && depth === 0) {
			push();
			spaceBefore = true;
			continue;
		}
		if (TITLE_OPENERS.has(character)) {
			if (depth === 0) push();
			depth += 1;
			current += character;
			continue;
		}
		current += character;
		if (TITLE_CLOSERS.has(character)) {
			depth = Math.max(0, depth - 1);
			if (depth === 0) push();
		} else if ((character === '|' || character === '｜') && depth === 0) {
			push();
		}
	}
	push();
	const out = [];
	for (const segment of segments) {
		if (segment.spaceBefore && out.length > 0) out.push(' ');
		if (context.measureText(segment.text).width <= maxWidth) out.push(segment.text);
		else out.push(...tokens(segment.text));
	}
	return out;
}

function wrapLines(context, text, maxWidth, maxLines, units = null) {
	const lines = [];
	let line = '';
	for (const token of units ?? tokens(text)) {
		const candidate = line + token;
		if (line !== '' && context.measureText(candidate.trimEnd()).width > maxWidth) {
			lines.push(line.trimEnd());
			line = token.trimStart();
		} else {
			line = candidate;
		}
	}
	if (line.trim() !== '') lines.push(line.trimEnd());
	if (lines.length <= maxLines) return { lines, overflow: false };
	const kept = lines.slice(0, maxLines);
	let last = kept[maxLines - 1];
	while (last.length > 1 && context.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
	kept[maxLines - 1] = `${last.trimEnd()}…`;
	return { lines: kept, overflow: true };
}

const CREDIT_STYLES = Object.freeze({
	role: { weight: 400, color: 'rgba(240, 238, 232, 0.62)' },
	name: { weight: 500, color: COLORS.ink },
});

/**
 * One credit, "role / role / role name": broken only between roles, the slash
 * staying at the line end so the list reads on, the name never apart from the
 * last role.
 */
function layoutCredit(context, roles, person, maxWidth, sans) {
	let result = { lines: [], size: 0 };
	if (roles.length === 0) return result;
	// "KEYS / SYNTH" is one role: close it up so its slash is not read as a separator.
	const labels = roles.length > 1 ? roles.map((role) => role.replace(/\s*\/\s*/g, '/')) : roles;
	for (const [size, maxLines] of [[36, 2], [34, 3], [32, 4], [30, 5], [28, 6]]) {
		const fonts = {
			role: `${CREDIT_STYLES.role.weight} ${size}px ${sans}`,
			name: `${CREDIT_STYLES.name.weight} ${size}px ${sans}`,
		};
		const measure = (text, kind) => {
			context.font = fonts[kind];
			return context.measureText(text).width;
		};
		const gap = Math.round(size * 0.4);
		const nameWidth = person ? gap + measure(person, 'name') : 0;
		const lines = [''];
		labels.forEach((label, index) => {
			const last = index === labels.length - 1;
			const text = last ? label : `${label} /`;
			const line = lines[lines.length - 1];
			const joined = line === '' ? text : `${line} ${text}`;
			if (line === '' || measure(joined, 'role') + (last ? nameWidth : 0) <= maxWidth) lines[lines.length - 1] = joined;
			else lines.push(text);
		});
		result = {
			size,
			lines: lines.map((text, index) => {
				const runs = [{ text, kind: 'role', font: fonts.role, x: 0 }];
				if (person && index === lines.length - 1) runs.push({ text: person, kind: 'name', font: fonts.name, x: measure(text, 'role') + gap });
				return { runs };
			}),
		};
		if (lines.length <= maxLines) return result;
	}
	return result;
}

function drawBackdrop(context, image) {
	context.fillStyle = COLORS.canvas;
	context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
	if (image) {
		// Downsample then upscale: a soft colour field from the cover that works
		// in every browser (canvas `filter` is not universally supported).
		const small = document.createElement('canvas');
		small.width = 27;
		small.height = 48;
		const smallContext = small.getContext('2d');
		const scale = Math.max(small.width / image.naturalWidth, small.height / image.naturalHeight);
		const width = image.naturalWidth * scale;
		const height = image.naturalHeight * scale;
		smallContext.drawImage(image, (small.width - width) / 2, (small.height - height) / 2, width, height);
		context.save();
		context.imageSmoothingEnabled = true;
		context.imageSmoothingQuality = 'high';
		context.globalAlpha = 0.9;
		context.drawImage(small, -60, -60, CARD_WIDTH + 120, CARD_HEIGHT + 120);
		context.restore();
	}
	const shade = context.createLinearGradient(0, 0, 0, CARD_HEIGHT);
	shade.addColorStop(0, 'rgba(11, 12, 15, 0.42)');
	shade.addColorStop(0.5, 'rgba(11, 12, 15, 0.62)');
	shade.addColorStop(1, 'rgba(11, 12, 15, 0.92)');
	context.fillStyle = shade;
	context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
}

async function drawCard(source, root) {
	const sans = fontFamilyOf(root.querySelector('.work-detail__title'), '"Inter Variable", "Noto Sans TC", sans-serif');
	if (document.fonts?.load) {
		await Promise.allSettled([
			document.fonts.load(`700 76px ${sans}`, source.title),
			document.fonts.load(`600 30px ${sans}`, 'PO HAO CHEN MUSIC 0123456789'),
			...[400, 500].map((weight) => document.fonts.load(`${weight} 32px ${sans}`, `${source.roles.join(' / ')} ${source.person}`)),
		]);
	}
	const image = await loadImage(source.cover);
	const canvas = document.createElement('canvas');
	canvas.width = CARD_WIDTH;
	canvas.height = CARD_HEIGHT;
	const context = canvas.getContext('2d');
	if (!context) throw new Error('Canvas unavailable');
	drawBackdrop(context, image);

	const margin = CARD_MARGIN;
	const column = CARD_WIDTH - margin * 2;
	context.textBaseline = 'alphabetic';
	context.textAlign = 'left';

	// Title: one line if a slightly smaller size allows it, else two, three at most.
	const setTitle = (px, maxLines) => {
		context.font = `700 ${px}px ${sans}`;
		const wrapped = wrapLines(context, source.title, column, maxLines, titleTokens(context, source.title, column));
		return { ...wrapped, size: px };
	};
	const title = [[80, 1], [76, 1], [72, 1], [68, 1], [80, 2], [76, 2], [72, 2], [68, 2], [64, 2], [60, 2], [60, 3], [56, 3], [52, 3]]
		.reduce((found, [px, maxLines]) => (found && !found.overflow ? found : setTitle(px, maxLines)), null);
	const { size } = title;
	const titleLine = Math.round(size * 1.24);
	const credits = layoutCredit(context, source.roles, source.person, column, sans);
	const creditLine = Math.round(credits.size * 1.55);

	// The cover and its text are one block, centred between the top and the footer rule,
	// so a wide cover leaves no hole under the title.
	const top = 170;
	const ruleY = CARD_HEIGHT - 268;
	const eyebrowSpace = 92;
	const titleSpace = 34 + title.lines.length * titleLine;
	const creditsSpace = credits.lines.length > 0 ? 26 + credits.lines.length * creditLine : 0;
	const textHeight = eyebrowSpace + titleSpace + creditsSpace;
	const available = ruleY - 72 - top;
	let width = 0;
	let height = 0;
	if (image) {
		// Full image, never cropped (the site's media rule); a tall one keeps to the text's left edge.
		const scale = Math.min(column / image.naturalWidth, Math.min(1080, available - textHeight) / image.naturalHeight);
		width = Math.round(image.naturalWidth * scale);
		height = Math.round(image.naturalHeight * scale);
	}
	let y = top + Math.max(0, Math.round((available - height - textHeight) / 2));

	if (image) {
		context.save();
		context.shadowColor = 'rgba(0, 0, 0, 0.6)';
		context.shadowBlur = 90;
		context.shadowOffsetY = 36;
		context.fillStyle = COLORS.canvas;
		context.fillRect(margin, y, width, height);
		context.restore();
		context.drawImage(image, margin, y, width, height);
		context.strokeStyle = COLORS.line;
		context.lineWidth = 2;
		context.strokeRect(margin + 1, y + 1, width - 2, height - 2);
		y += height;
	}

	// Eyebrow: CATEGORY —— YEAR, as on the Work Detail.
	y += eyebrowSpace;
	context.font = `600 28px ${sans}`;
	setSpacing(context, '6px');
	context.fillStyle = 'rgba(240, 238, 232, 0.72)';
	let x = margin;
	if (source.category) {
		context.fillText(source.category, x, y);
		x += context.measureText(source.category).width + 20;
	}
	if (source.category && source.year) {
		context.fillStyle = COLORS.ember;
		context.fillRect(x, y - 11, 64, 2);
		x += 64 + 26;
		context.fillStyle = 'rgba(240, 238, 232, 0.72)';
	}
	if (source.year) context.fillText(source.year, x, y);
	setSpacing(context, '0px');

	y += 34;
	context.font = `700 ${size}px ${sans}`;
	context.fillStyle = COLORS.ink;
	for (const line of title.lines) {
		y += titleLine;
		// 《 〈 【 carry empty space on their left: pull the line back so its ink starts at the margin.
		const inset = TITLE_OPENERS.has(line[0]) ? Math.min(0, context.measureText(line).actualBoundingBoxLeft) : 0;
		context.fillText(line, margin + inset, y - Math.round(size * 0.2));
	}

	// Who did what on this Work, right under its name.
	if (credits.lines.length > 0) {
		y += 26;
		for (const line of credits.lines) {
			y += creditLine;
			for (const run of line.runs) {
				context.font = run.font;
				context.fillStyle = CREDIT_STYLES[run.kind].color;
				context.fillText(run.text, margin + run.x, y - Math.round(credits.size * 0.35));
			}
		}
	}

	// Footer: whose site this is.
	const footerY = ruleY + 72;
	context.fillStyle = COLORS.line;
	context.fillRect(margin, ruleY, column, 2);
	context.font = `700 34px ${sans}`;
	setSpacing(context, '7px');
	context.fillStyle = COLORS.ink;
	context.fillText('PO HAO CHEN', margin, footerY);
	setSpacing(context, '1px');
	context.font = `500 28px ${sans}`;
	context.fillStyle = COLORS.muted;
	context.textAlign = 'right';
	context.fillText(new URL(source.url).host, CARD_WIDTH - margin, footerY);
	context.textAlign = 'left';
	setSpacing(context, '0px');

	const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
	if (!(blob instanceof Blob)) throw new Error('Card could not be encoded');
	return blob;
}

async function copyText(text) {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		const field = document.createElement('textarea');
		field.value = text;
		field.setAttribute('readonly', '');
		field.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
		document.body.append(field);
		field.select();
		let copied = false;
		try {
			copied = document.execCommand('copy');
		} catch {
			copied = false;
		}
		field.remove();
		return copied;
	}
}

function openShareDialog(root, trigger) {
	const source = readSource(root);
	if (!source) return;
	const dialog = document.createElement('dialog');
	dialog.className = 'work-share';
	dialog.setAttribute('aria-labelledby', 'work-share-title');
	dialog.innerHTML = `
		<div class="work-share__surface">
			<div class="work-share__head">
				<h2 id="work-share-title" class="work-share__title">SHARE</h2>
				<button class="work-share__close" type="button" data-work-share-close aria-label="Close share"><span aria-hidden="true">×</span></button>
			</div>
			<div class="work-share__preview" aria-busy="true"><img alt="" hidden></div>
			<p class="work-share__status" role="status" aria-live="polite">Preparing image…</p>
			<div class="work-share__actions">
				<button class="work-share__button work-share__button--primary" type="button" data-work-share-image hidden disabled>SHARE IMAGE</button>
				<button class="work-share__button" type="button" data-work-share-save disabled>SAVE IMAGE</button>
				<button class="work-share__button" type="button" data-work-share-copy>COPY LINK</button>
			</div>
			<p class="work-share__hint">Instagram Story: share the image, then add a Link sticker — the link is copied for you.</p>
		</div>`;
	const preview = dialog.querySelector('.work-share__preview');
	const previewImage = preview.querySelector('img');
	const status = dialog.querySelector('.work-share__status');
	const shareButton = dialog.querySelector('[data-work-share-image]');
	const saveButton = dialog.querySelector('[data-work-share-save]');
	const copyButton = dialog.querySelector('[data-work-share-copy]');
	let file = null;
	let objectUrl = '';
	let closed = false;

	const close = () => {
		if (closed) return;
		closed = true;
		if (dialog.open) dialog.close();
		dialog.remove();
		if (objectUrl) URL.revokeObjectURL(objectUrl);
		document.documentElement.classList.remove('work-share-open');
		if (trigger.isConnected) trigger.focus({ preventScroll: true });
	};

	dialog.addEventListener('cancel', (event) => {
		event.preventDefault();
		close();
	});
	dialog.addEventListener('keydown', (event) => {
		// Keep Escape from also reaching the Portal panel or gallery handlers.
		if (event.key === 'Escape') event.stopPropagation();
	});
	dialog.addEventListener('click', (event) => {
		if (event.target === dialog || event.target.closest?.('[data-work-share-close]')) close();
	});

	shareButton.addEventListener('click', () => {
		if (!file) return;
		// Copy first (no await) so the share call keeps the tap's user activation.
		void copyText(source.url);
		navigator.share({ files: [file], title: source.title }).then(() => {
			status.textContent = 'Shared. The link is on your clipboard for a Link sticker.';
		}).catch((error) => {
			if (error?.name === 'AbortError') return;
			status.textContent = 'Sharing is not available here. Save the image instead.';
		});
	});
	saveButton.addEventListener('click', () => {
		if (!objectUrl) return;
		const link = document.createElement('a');
		link.href = objectUrl;
		link.download = `${source.slug}-story.png`;
		document.body.append(link);
		link.click();
		link.remove();
		status.textContent = 'Image saved.';
	});
	copyButton.addEventListener('click', async () => {
		status.textContent = (await copyText(source.url)) ? 'Link copied.' : 'Could not copy the link.';
	});

	document.body.append(dialog);
	document.documentElement.classList.add('work-share-open');
	dialog.showModal();
	dialog.querySelector('[data-work-share-close]').focus({ preventScroll: true });

	drawCard(source, root).then((blob) => {
		if (closed) return;
		file = new File([blob], `${source.slug}-story.png`, { type: 'image/png' });
		objectUrl = URL.createObjectURL(blob);
		previewImage.src = objectUrl;
		previewImage.alt = `Story image: ${source.title}`;
		previewImage.hidden = false;
		preview.removeAttribute('aria-busy');
		const canShareFile = typeof navigator.share === 'function'
			&& typeof navigator.canShare === 'function'
			&& navigator.canShare({ files: [file] });
		shareButton.hidden = !canShareFile;
		shareButton.disabled = !canShareFile;
		saveButton.disabled = false;
		status.textContent = canShareFile ? 'Ready to share.' : 'Ready. Save the image to post it.';
	}).catch(() => {
		if (closed) return;
		preview.removeAttribute('aria-busy');
		status.textContent = 'The image could not be prepared. You can still copy the link.';
	});
}

function init(root) {
	if (instances.has(root)) return;
	const actions = root.querySelector('[data-work-detail-actions]');
	if (!(actions instanceof HTMLElement) || !readSource(root)) return;
	const button = document.createElement('button');
	button.type = 'button';
	button.className = 'work-detail__share';
	button.setAttribute('aria-haspopup', 'dialog');
	button.innerHTML = `${SHARE_ICON}<span>SHARE</span>`;
	const onClick = () => openShareDialog(root, button);
	button.addEventListener('click', onClick);
	actions.append(button);
	actions.hidden = false;
	instances.set(root, {
		teardown() {
			button.removeEventListener('click', onClick);
			button.remove();
			instances.delete(root);
		},
	});
}

function scan(scope) {
	if (scope instanceof Element && scope.matches(ROOT_SELECTOR)) init(scope);
	scope.querySelectorAll?.(ROOT_SELECTOR).forEach((root) => init(root));
}

function boot() {
	scan(document);
	new MutationObserver((mutations) => {
		for (const mutation of mutations) {
			for (const node of mutation.addedNodes) if (node instanceof Element) scan(node);
			for (const node of mutation.removedNodes) {
				if (!(node instanceof Element)) continue;
				const removed = node.matches(ROOT_SELECTOR) ? [node] : [...node.querySelectorAll(ROOT_SELECTOR)];
				for (const root of removed) if (!root.isConnected) instances.get(root)?.teardown();
			}
		}
	}).observe(document.documentElement, { childList: true, subtree: true });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
else boot();
