/*
 * Homepage NEWS: opens and closes the drawer on phones, and changes the list's
 * language together with the rest of the page.
 */

const section = document.querySelector('[data-home-news]');
const landing = section?.closest('.photo-draft');
const toggle = section?.querySelector('.home-news__toggle');
const list = section?.querySelector('.home-news__list');

if (landing && toggle && list) {
	const isOpen = () => section.classList.contains('is-open');
	const setOpen = (open) => {
		section.classList.toggle('is-open', open);
		toggle.setAttribute('aria-expanded', String(open));
	};

	toggle.addEventListener('click', () => setOpen(!isOpen()));

	landing.addEventListener('pointerdown', (event) => {
		if (isOpen() && event.target instanceof Element && !section.contains(event.target)) setOpen(false);
	});

	document.addEventListener('keydown', (event) => {
		// Behind an open page or menu the drawer is inert, and Escape belongs to those.
		if (event.key !== 'Escape' || event.defaultPrevented || !isOpen() || section.closest('[inert]')) return;
		setOpen(false);
		if (toggle.offsetParent !== null) toggle.focus();
	});

	window.addEventListener('portfolio:language-applied', ({ detail }) => {
		const waiting = section.querySelector(`template[data-home-news-language="${detail.language}"]`);
		if (!(waiting instanceof HTMLTemplateElement)) return;
		const shown = [...list.childNodes];
		list.append(waiting.content);
		waiting.content.append(...shown);
		waiting.dataset.homeNewsLanguage = detail.language === 'en' ? 'zh' : 'en';
	});
}
