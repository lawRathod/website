(() => {
	const toggle = document.querySelector(".theme-toggle");
	const storedTheme = localStorage.getItem("theme");

	if (storedTheme) {
		document.documentElement.setAttribute("data-theme", storedTheme);
	} else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
		document.documentElement.setAttribute("data-theme", "dark");
	}

	toggle.addEventListener("click", () => {
		const currentTheme = document.documentElement.getAttribute("data-theme");
		const newTheme = currentTheme === "dark" ? "light" : "dark";

		document.documentElement.setAttribute("data-theme", newTheme);
		localStorage.setItem("theme", newTheme);
	});
})();

// Favicon dot that follows the header cursor's current colour
(() => {
	const cursor = document.querySelector(".site-title__cursor");
	if (!cursor) return;

	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = 64;
	const ctx = canvas.getContext("2d");
	const icon = document.createElement("link");
	icon.rel = "icon";
	icon.type = "image/png";
	let last = "";

	const sync = () => {
		const color = getComputedStyle(cursor).backgroundColor;
		if (color === last) return;
		last = color;
		ctx.clearRect(0, 0, 64, 64);
		ctx.fillStyle = color;
		ctx.beginPath();
		ctx.arc(32, 32, 28, 0, Math.PI * 2);
		ctx.fill();
		icon.href = canvas.toDataURL("image/png");
	};

	sync();
	for (const link of document.querySelectorAll('link[rel="icon"]')) {
		link.remove();
	}
	document.head.append(icon);
	setInterval(sync, 250);
})();

(() => {
	const backToTop = document.querySelector(".back-to-top");

	window.addEventListener("scroll", () => {
		if (window.scrollY > 300) {
			backToTop.classList.add("visible");
		} else {
			backToTop.classList.remove("visible");
		}
	});

	backToTop.addEventListener("click", () => {
		window.scrollTo({ top: 0, behavior: "smooth" });
	});
})();

let tocCleanup = null;

const initToc = () => {
	tocCleanup?.();
	tocCleanup = null;

	const toc = document.querySelector(".post__toc");
	if (!toc) return;

	const headings = [];
	const headingMap = {};

	for (const link of toc.querySelectorAll("a")) {
		const href = link.getAttribute("href");
		if (href?.startsWith("#")) {
			const id = href.slice(1);
			const heading = document.getElementById(id);
			if (heading) {
				headings.push(heading);
				headingMap[id] = link;
			}
		}
	}

	if (headings.length === 0) return;

	let activeLink = null;

	const updateActive = () => {
		const scrollY = window.scrollY;
		const offset = 100;

		let current = null;
		for (let i = headings.length - 1; i >= 0; i--) {
			if (headings[i].offsetTop - offset <= scrollY) {
				current = headings[i];
				break;
			}
		}

		const newActiveLink = current ? headingMap[current.id] : null;

		if (newActiveLink !== activeLink) {
			activeLink?.classList.remove("is-active");
			newActiveLink?.classList.add("is-active");
			activeLink = newActiveLink;
		}
	};

	window.addEventListener("scroll", updateActive, { passive: true });
	updateActive();
	tocCleanup = () => window.removeEventListener("scroll", updateActive);
};

initToc();

// Shipped page: a scroll-driven 3D wheel on wide screens, the plain list elsewhere.
let wheelCleanup = null;

const initWheel = () => {
	wheelCleanup?.();
	wheelCleanup = null;

	const root = document.querySelector(".shipped");
	const dial = root ? [...root.querySelectorAll(".wheel__item")] : [];
	if (dial.length === 0) return;

	const track = root.querySelector(".shipped__track");
	const stage = root.querySelector(".shipped__stage");
	const details = [...root.querySelectorAll(".shipped-item")];
	const clock = root.querySelector("[data-clock]");
	const event = root.querySelector("[data-event]");
	const last = dial.length - 1;
	const query = window.matchMedia("(min-width: 44rem)");

	const geometry = () => {
		const rect = track.getBoundingClientRect();
		const stickyTop = Number.parseFloat(getComputedStyle(stage).top);
		return {
			start: window.scrollY + rect.top - stickyTop,
			range: Math.max(1, rect.height - stage.offsetHeight),
		};
	};

	const goTo = (i) => {
		const { start, range } = geometry();
		window.scrollTo({
			top: start + (i / Math.max(1, last)) * range,
			behavior: "smooth",
		});
	};

	root.querySelector(".wheel__dial").addEventListener("click", (e) => {
		const item = e.target.closest(".wheel__item");
		if (item && query.matches) goTo(dial.indexOf(item));
	});

	const start = () => {
		let current = -1;
		let frame = 0;
		root.classList.add("is-wheel");

		const update = () => {
			frame = 0;
			const { start, range } = geometry();
			const progress = Math.min(
				1,
				Math.max(0, (window.scrollY - start) / range),
			);
			const position = progress * last;

			dial.forEach((item, i) => {
				const d = i - position;
				item.style.setProperty("--d", d.toFixed(3));
				item.style.setProperty("--a", Math.abs(d).toFixed(3));
				item.style.visibility = Math.abs(d) > 2.8 ? "hidden" : "";
			});

			const index = Math.round(position);
			if (index === current) return;
			current = index;
			dial.forEach((item, i) => {
				item.classList.toggle("is-active", i === index);
				item.firstElementChild.toggleAttribute("aria-current", i === index);
			});
			details.forEach((item, i) => {
				item.classList.toggle("is-current", i === index);
			});
			clock.textContent = dial[index].dataset.clock;
			event.textContent = dial[index].dataset.event;
		};

		const schedule = () => {
			if (!frame) frame = requestAnimationFrame(update);
		};

		window.addEventListener("scroll", schedule, { passive: true });
		window.addEventListener("resize", schedule);
		update();

		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener("scroll", schedule);
			window.removeEventListener("resize", schedule);
			root.classList.remove("is-wheel");
			for (const item of dial) {
				item.removeAttribute("style");
				item.classList.remove("is-active");
			}
			for (const item of details) item.classList.remove("is-current");
		};
	};

	let stop = null;
	const sync = () => {
		stop?.();
		stop = query.matches ? start() : null;
	};
	query.addEventListener("change", sync);
	sync();

	wheelCleanup = () => {
		query.removeEventListener("change", sync);
		stop?.();
	};
};

initWheel();

// Client-side navigation: swap <main> instead of reloading the page.
(() => {
	const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
	const pages = new Map();
	let navigationId = 0;
	let currentPath = location.pathname + location.search;

	history.scrollRestoration = "manual";

	const internalUrl = (link) => {
		if (
			!link.href ||
			link.target === "_blank" ||
			link.hasAttribute("download")
		) {
			return null;
		}
		const url = new URL(link.href, location.href);
		if (url.origin !== location.origin) return null;
		if (/\.[a-z0-9]+$/i.test(url.pathname) && !url.pathname.endsWith(".html")) {
			return null;
		}
		return url;
	};

	const load = (url) => {
		const key = url.pathname + url.search;
		if (!pages.has(key)) {
			const page = fetch(key, { headers: { Accept: "text/html" } })
				.then((res) => {
					if (
						!res.ok ||
						!res.headers.get("content-type")?.includes("text/html")
					) {
						throw new Error(`Not a page: ${res.status}`);
					}
					return res.text();
				})
				.then((html) => new DOMParser().parseFromString(html, "text/html"));
			page.catch(() => pages.delete(key));
			pages.set(key, page);
		}
		return pages.get(key);
	};

	const render = (doc, url, scrollY) => {
		currentPath = url.pathname + url.search;
		document.title = doc.title;

		for (const [selector, attr] of [
			['link[rel="canonical"]', "href"],
			['meta[name="description"]', "content"],
			['meta[property="og:title"]', "content"],
			['meta[property="og:url"]', "content"],
			['meta[property="og:description"]', "content"],
		]) {
			const next = doc.head.querySelector(selector)?.getAttribute(attr);
			const current = document.head.querySelector(selector);
			if (next && current) current.setAttribute(attr, next);
		}

		document.querySelector(".nav").innerHTML =
			doc.querySelector(".nav").innerHTML;

		const main = document.querySelector(".main");
		main.innerHTML = doc.querySelector(".main").innerHTML;

		initToc();
		initWheel();

		const target =
			url.hash &&
			document.getElementById(decodeURIComponent(url.hash.slice(1)));
		if (target) {
			target.scrollIntoView({ behavior: "instant" });
		} else {
			window.scrollTo({ top: scrollY, behavior: "instant" });
		}
		main.focus({ preventScroll: true });

		window.mermaid?.run({ querySelector: ".mermaid" });
		window.dispatchEvent(new Event("scroll"));
	};

	const navigate = async (url, { push = true, scrollY = 0 } = {}) => {
		const id = ++navigationId;
		try {
			const doc = await load(url);
			if (id !== navigationId) return;
			pages.delete(url.pathname + url.search);

			const update = () => {
				if (push) {
					history.replaceState({ scrollY: window.scrollY }, "");
					history.pushState({ scrollY: 0 }, "", url);
				}
				render(doc, url, scrollY);
			};

			if (document.startViewTransition && !reduceMotion.matches) {
				await document.startViewTransition(update).updateCallbackDone;
			} else {
				update();
			}
		} catch {
			location.href = url.href;
		}
	};

	document.addEventListener("click", (event) => {
		if (event.defaultPrevented || event.button !== 0) return;
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
			return;

		const link = event.target.closest?.("a");
		const url = link && internalUrl(link);
		if (!url) return;

		const samePage =
			url.pathname === location.pathname && url.search === location.search;
		if (samePage && url.hash) return;

		event.preventDefault();
		if (samePage) {
			window.scrollTo({ top: 0, behavior: "smooth" });
		} else {
			navigate(url);
		}
	});

	window.addEventListener("popstate", (event) => {
		const url = new URL(location.href);
		if (url.pathname + url.search === currentPath) return;
		navigate(url, { push: false, scrollY: event.state?.scrollY ?? 0 });
	});

	const prefetch = (event) => {
		const link = event.target.closest?.("a");
		const url = link && internalUrl(link);
		if (url && url.pathname !== location.pathname) load(url).catch(() => {});
	};
	document.addEventListener("pointerover", prefetch, { passive: true });
	document.addEventListener("focusin", prefetch);
})();
