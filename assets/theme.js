/* Pixel Sloth theme: scroll reveals, glow-follow cards, animated counters. */
(function () {
	'use strict';

	var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	/* Header gets a stronger background once you scroll. */
	var header = document.querySelector('.ps-header');
	function onScroll() {
		if (header) {
			header.classList.toggle('is-scrolled', window.scrollY > 10);
		}
	}
	onScroll();
	window.addEventListener('scroll', onScroll, { passive: true });

	/* Pixel field: drifting red pixels that twinkle. */
	(function () {
		var canvas = document.createElement('canvas');
		canvas.className = 'ps-pixelfield';
		canvas.setAttribute('aria-hidden', 'true');
		var ctx = canvas.getContext && canvas.getContext('2d');
		if (!ctx) {
			return;
		}
		document.body.insertBefore(canvas, document.body.firstChild);

		var CELL = 20, w = 0, h = 0, cols = 0, rows = 0, dots = [];
		var palette = ['239,74,86', '255,138,147', '184,31,45'];
		var raf = 0;

		function make(initial) {
			return {
				c: Math.floor(Math.random() * cols),
				r: initial ? Math.floor(Math.random() * rows) : rows + 1,
				col: palette[Math.floor(Math.random() * palette.length)],
				life: Math.random() * 6.28,
				speed: 0.6 + Math.random() * 1.4,
				size: Math.random() < 0.2 ? 2 : 1,
				step: Math.random() * 1.2
			};
		}

		function resize() {
			w = canvas.width = window.innerWidth;
			h = canvas.height = window.innerHeight;
			cols = Math.ceil(w / CELL);
			rows = Math.ceil(h / CELL);
			var count = Math.round(Math.min(70, (cols * rows) / 55));
			dots = [];
			for (var i = 0; i < count; i++) {
				dots.push(make(true));
			}
		}

		function draw(dt) {
			ctx.clearRect(0, 0, w, h);
			/* Pixels rise one cell at a time, like a block game tick. */
			for (var i = 0; i < dots.length; i++) {
				var d = dots[i];
				d.life += dt * d.speed;
				d.step -= dt;
				if (d.step <= 0) {
					d.r -= 1;
					d.step = 0.9 + Math.random() * 0.8;
					if (d.r < -2) {
						dots[i] = d = make(false);
					}
				}
				var a = (Math.sin(d.life) + 1) / 2;
				var s = d.size === 2 ? CELL - 8 : CELL - 12;
				/* Fade towards the bottom of the screen. Done here, not with a CSS mask: a mask on a full-screen layer made scrolling stutter. */
				var y = h ? (d.r * CELL) / h : 0;
				var fade = y <= 0 ? 1 : y < 0.6 ? 1 - 0.75 * y : y < 1 ? 0.55 - 0.75 * (y - 0.6) : 0.25;
				ctx.fillStyle = 'rgba(' + d.col + ',' + ((0.08 + a * 0.32) * fade).toFixed(3) + ')';
				ctx.fillRect(d.c * CELL + (CELL - s) / 2, d.r * CELL + (CELL - s) / 2, s, s);
			}
		}

		resize();
		var rzT;
		window.addEventListener('resize', function () {
			clearTimeout(rzT);
			rzT = setTimeout(function () { resize(); if (reduce) { draw(0); } }, 150);
		});

		if (reduce) {
			draw(0);
			return;
		}

		var last = performance.now();
		document.addEventListener('visibilitychange', function () {
			cancelAnimationFrame(raf); /* Never two loops at once. */
			if (!document.hidden) {
				last = performance.now();
				raf = requestAnimationFrame(loop);
			}
		});
		function loop(now) {
			raf = requestAnimationFrame(loop);
			/* The pixels only need about 30 updates a second; drawing less leaves the browser free for the hero animation. */
			if (now - last < 32) {
				return;
			}
			var dt = Math.min((now - last) / 1000, 0.1);
			last = now;
			draw(dt);
		}
		raf = requestAnimationFrame(loop);
	})();

	/* Seasonal effects inside the site alert banner (snow, hearts, fireworks...).
	   Drawn on a small canvas behind the text. Off when the visitor's device asks for reduced motion,
	   and paused when the banner is off screen or the tab is hidden. psFx(box, type) returns a "stop" function. The Staff Hub (staff.js) uses it for its preview. */
	var psFx = window.psFx = function (host, type) {
		var none = function () {};
		if (reduce || !host || !type || type === 'none') { return none; }
		var cv = document.createElement('canvas');
		var ctx = cv.getContext && cv.getContext('2d');
		if (!ctx) { return none; }
		cv.className = 'ps-fx-canvas';
		cv.setAttribute('aria-hidden', 'true');
		host.classList.add('has-fx');
		host.insertBefore(cv, host.firstChild);

		var W = 0, H = 0, parts = [], raf = 0, last = 0, seen = true, stopped = false, burstIn = 0, t = 0;
		var R = function (a, b) { return a + Math.random() * (b - a); };
		var pick = function (list) { return list[Math.floor(Math.random() * list.length)]; };
		var size = function () {
			var dpr = Math.min(window.devicePixelRatio || 1, 2);
			W = host.clientWidth; H = host.clientHeight;
			cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr));
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		};
		var COLORS = {
			hearts: ['#ef4a56', '#ff8a93', '#f472b6', '#fda4af'],
			confetti: ['#ef4a56', '#facc15', '#4ade80', '#60a5fa', '#c084fc', '#ffffff'],
			clovers: ['#22c55e', '#4ade80', '#16a34a'],
			flowers: ['#f9a8d4', '#fbcfe8', '#ffffff', '#fde68a'],
			leaves: ['#f97316', '#ea580c', '#b45309', '#facc15', '#dc2626'],
			bats: ['#a78bfa', '#8b5cf6'],
			fireworks: ['#ef4a56', '#facc15', '#60a5fa', '#4ade80', '#f472b6', '#ffffff']
		};
		/* How many pieces for this banner's size (fewer on small screens). */
		var amount = function () {
			var per = { snow: 1100, hearts: 4500, confetti: 2200, clovers: 4500, flowers: 3000, leaves: 3500, bats: 14000 }[type] || 3000;
			return Math.max(4, Math.min(80, Math.round((W * H) / per)));
		};
		var spawn = function (fresh) {
			var p = { x: R(0, W), y: fresh ? R(0, H) : -12, r: R(0, 6.28), vr: R(-0.04, 0.04), ph: R(0, 6.28), c: pick(COLORS[type] || ['#fff']) };
			if (type === 'snow') { p.s = R(0.8, 2.4); p.vy = R(0.2, 0.55); p.a = R(0.45, 0.9); }
			else if (type === 'hearts') { p.s = R(5, 9); p.vy = -R(0.15, 0.4); p.a = R(0.35, 0.7); p.y = fresh ? R(0, H) : H + 10; }
			else if (type === 'confetti') { p.s = R(3, 6); p.vy = R(0.35, 0.8); p.a = R(0.55, 0.9); p.vr = R(-0.12, 0.12); }
			else if (type === 'clovers') { p.s = R(3, 5); p.vy = R(0.2, 0.45); p.a = R(0.4, 0.75); }
			else if (type === 'flowers') { p.s = R(2.5, 4.5); p.vy = R(0.2, 0.45); p.a = R(0.45, 0.85); p.vr = R(-0.05, 0.05); }
			else if (type === 'leaves') { p.s = R(3.5, 6); p.vy = R(0.25, 0.55); p.a = R(0.45, 0.85); p.vr = R(-0.06, 0.06); }
			else if (type === 'bats') { p.s = R(6, 10); p.vx = (Math.random() < 0.5 ? -1 : 1) * R(0.4, 0.9); p.vy = 0; p.a = R(0.45, 0.75); p.x = fresh ? R(0, W) : (p.vx > 0 ? -15 : W + 15); p.y = R(H * 0.15, H * 0.85); }
			return p;
		};
		var burst = function () {
			var x = R(W * 0.06, W * 0.94), y = R(H * 0.2, H * 0.6), c = pick(COLORS.fireworks), n = 30, sp = Math.max(0.8, H / 32);
			for (var i = 0; i < n; i++) {
				var ang = (i / n) * 6.28 + R(-0.1, 0.1), v = sp * R(0.6, 1.1);
				parts.push({ x: x, y: y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, life: 1, fade: R(0.012, 0.018), s: R(1.3, 2.2), c: Math.random() < 0.2 ? '#ffffff' : c });
			}
		};
		var heart = function (s) {
			ctx.beginPath();
			ctx.moveTo(0, s * 0.35);
			ctx.bezierCurveTo(-s * 0.9, -s * 0.25, -s * 0.35, -s * 0.95, 0, -s * 0.4);
			ctx.bezierCurveTo(s * 0.35, -s * 0.95, s * 0.9, -s * 0.25, 0, s * 0.35);
			ctx.fill();
		};
		var clover = function (s) {
			for (var k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(Math.cos(k * 1.571) * s * 0.55, Math.sin(k * 1.571) * s * 0.55, s * 0.55, 0, 6.28); ctx.fill(); }
		};
		var bat = function (s, flap) {
			var f = flap * s * 0.45;
			ctx.beginPath();
			ctx.moveTo(0, -s * 0.15);
			ctx.lineTo(-s * 0.35, -s * 0.1 - f * 0.4); ctx.lineTo(-s, -f); ctx.lineTo(-s * 0.75, s * 0.15); ctx.lineTo(-s * 0.5, s * 0.05); ctx.lineTo(-s * 0.25, s * 0.25);
			ctx.lineTo(0, s * 0.15);
			ctx.lineTo(s * 0.25, s * 0.25); ctx.lineTo(s * 0.5, s * 0.05); ctx.lineTo(s * 0.75, s * 0.15); ctx.lineTo(s, -f); ctx.lineTo(s * 0.35, -s * 0.1 - f * 0.4);
			ctx.closePath(); ctx.fill();
			ctx.beginPath(); ctx.ellipse(0, 0, s * 0.16, s * 0.28, 0, 0, 6.28); ctx.fill();
		};
		var draw = function (p) {
			ctx.save();
			ctx.globalAlpha = p.a;
			ctx.fillStyle = p.c;
			ctx.translate(p.x, p.y);
			if (type === 'snow') { ctx.beginPath(); ctx.arc(0, 0, p.s, 0, 6.28); ctx.fill(); }
			else if (type === 'hearts') { ctx.rotate(Math.sin(p.ph) * 0.25); heart(p.s); }
			else if (type === 'confetti') { ctx.rotate(p.r); ctx.scale(1, Math.cos(p.ph * 2)); ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); }
			else if (type === 'clovers') { ctx.rotate(p.r); clover(p.s); }
			else if (type === 'flowers') { ctx.rotate(p.r); ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * 0.55, 0, 0, 6.28); ctx.fill(); }
			else if (type === 'leaves') { ctx.rotate(p.r); ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * 0.45, 0, 0, 6.28); ctx.fill(); }
			else if (type === 'bats') { if (p.vx < 0) { ctx.scale(-1, 1); } bat(p.s, Math.sin(p.ph * 3)); }
			ctx.restore();
		};
		var frame = function (now) {
			raf = 0;
			if (stopped) { return; }
			var dt = last ? Math.min(3, (now - last) / 16.67) : 1;
			last = now; t += dt;
			if (host.clientWidth !== W || host.clientHeight !== H) { size(); }
			ctx.clearRect(0, 0, W, H);
			if (type === 'fireworks') {
				burstIn -= dt;
				if (burstIn <= 0) { burst(); burstIn = R(25, 60); }
				for (var i = parts.length - 1; i >= 0; i--) {
					var q = parts[i];
					q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= Math.pow(0.96, dt); q.vy = q.vy * Math.pow(0.96, dt) + 0.02 * dt;
					q.life -= q.fade * dt;
					if (q.life <= 0) { parts.splice(i, 1); continue; }
					ctx.globalAlpha = q.life * 0.9; ctx.fillStyle = q.c;
					ctx.beginPath(); ctx.arc(q.x, q.y, q.s, 0, 6.28); ctx.fill();
				}
				ctx.globalAlpha = 1;
			} else {
				var want = amount();
				while (parts.length < want) { parts.push(spawn(true)); }
				if (parts.length > want) { parts.length = want; }
				for (var j = 0; j < parts.length; j++) {
					var p = parts[j];
					p.ph += 0.03 * dt; p.r += p.vr * dt;
					if (type === 'bats') {
						p.x += p.vx * dt; p.y += Math.sin(p.ph) * 0.25 * dt;
						if (p.x < -20 || p.x > W + 20) { parts[j] = spawn(false); }
					} else {
						p.y += p.vy * dt; p.x += Math.sin(p.ph) * 0.25 * dt;
						if (type === 'hearts' && p.y < H * 0.3) { p.a = Math.max(0, p.a - 0.01 * dt); }
						if (p.y > H + 12 || p.y < -12 || p.a <= 0 || p.x < -12 || p.x > W + 12) { parts[j] = spawn(false); }
					}
					draw(p);
				}
			}
			go();
		};
		var go = function () { if (!raf && !stopped && seen && !document.hidden) { raf = window.requestAnimationFrame(frame); } };
		var onVis = function () { last = 0; go(); };
		document.addEventListener('visibilitychange', onVis);
		var io = null;
		if ('IntersectionObserver' in window) {
			io = new IntersectionObserver(function (en) { seen = en[0].isIntersecting; last = 0; go(); });
			io.observe(host);
		}
		size();
		go();
		return function () {
			stopped = true;
			if (raf) { window.cancelAnimationFrame(raf); }
			if (io) { io.disconnect(); }
			document.removeEventListener('visibilitychange', onVis);
			if (cv.parentNode) { cv.parentNode.removeChild(cv); }
			host.classList.remove('has-fx');
		};
	};
	Array.prototype.forEach.call(document.querySelectorAll('.ps-sale-banner[data-ps-fx]'), function (b) { psFx(b, b.getAttribute('data-ps-fx')); });

	/* Reading progress bar on every page. It lives inside the header (so the browser keeps it on the header's bottom edge)
	   and is driven by the browser's own scroll animation where supported, which is perfectly smooth on phones.
	   Older browsers fall back to a small script that only moves a transform. */
	var barWrap = document.querySelector('.ps-progress');
	if (!barWrap && header) {
		barWrap = document.createElement('div');
		barWrap.className = 'ps-progress';
		barWrap.setAttribute('aria-hidden', 'true');
		barWrap.appendChild(document.createElement('i'));
	}
	if (barWrap && header) {
		header.appendChild(barWrap);
		barWrap.classList.add('is-in-header');
		var bar = barWrap.querySelector('i');
		var native = window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()');
		if (native) {
			barWrap.classList.add('is-native');
		} else if (bar) {
			var maxScroll = 0, ticking = false;
			var measure = function () { maxScroll = document.documentElement.scrollHeight - document.documentElement.clientHeight; };
			var paint = function () {
				ticking = false;
				var p = maxScroll > 0 ? Math.min(Math.max(window.pageYOffset / maxScroll, 0), 1) : 0;
				bar.style.transform = 'translate3d(' + (p * 100 - 100) + '%,0,0)';
			};
			var onScroll = function () { if (!ticking) { ticking = true; window.requestAnimationFrame(paint); } };
			measure(); paint();
			window.addEventListener('scroll', onScroll, { passive: true });
			window.addEventListener('resize', function () { measure(); onScroll(); });
			window.addEventListener('load', function () { measure(); onScroll(); });
		}
	}

	/* Cards: a soft red spotlight follows the mouse. */
	document.addEventListener(
		'pointermove',
		function (e) {
			var card = e.target.closest && e.target.closest('.ps-card, .ps-post-card');
			if (!card) {
				return;
			}
			var r = card.getBoundingClientRect();
			card.style.setProperty('--mx', e.clientX - r.left + 'px');
			card.style.setProperty('--my', e.clientY - r.top + 'px');
		},
		{ passive: true }
	);

	/* Animated number counters (e.g. 14+, 488, 636). */
	function runCounter(el) {
		var raw = el.textContent.trim();
		var match = raw.match(/^(\d[\d,]*)(.*)$/);
		if (!match) {
			return;
		}
		var target = parseInt(match[1].replace(/,/g, ''), 10);
		var suffix = match[2];
		var start = null;
		var duration = 1400;
		function step(ts) {
			if (start === null) {
				start = ts;
			}
			var p = Math.min((ts - start) / duration, 1);
			var eased = 1 - Math.pow(1 - p, 3);
			el.textContent = Math.round(target * eased) + (p === 1 ? suffix : '');
			if (p < 1) {
				requestAnimationFrame(step);
			}
		}
		requestAnimationFrame(step);
	}

	var counters = document.querySelectorAll('.ps-count');

	if (reduce || !('IntersectionObserver' in window)) {
		return;
	}

	/* Scroll reveal: only things below the fold are hidden first, so nothing flashes. */
	var targets = document.querySelectorAll(
		'.ps-reveal, .ps-section-head, .ps-card, .ps-post-grid > li, .ps-stat, .ps-skill, .ps-cta, .ps-filters'
	);

	var io = new IntersectionObserver(
		function (entries) {
			entries.forEach(function (entry) {
				if (entry.isIntersecting) {
					var el = entry.target;
					el.classList.add('is-visible');
					/* Once it has faded in, hand control back so hover effects work normally. */
					setTimeout(function () {
						el.classList.remove('ps-reveal', 'is-visible');
						el.style.removeProperty('--d');
					}, 1700);
					if (entry.target.classList.contains('ps-stat')) {
						var c = entry.target.querySelector('.ps-count');
						if (c) {
							runCounter(c);
						}
					}
					io.unobserve(entry.target);
				}
			});
		},
		{ threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
	);

	targets.forEach(function (el, i) {
		var below = el.getBoundingClientRect().top > window.innerHeight * 0.92;
		if (below) {
			el.classList.add('ps-reveal');
			el.style.setProperty('--d', (i % 3) * 90 + 'ms');
			io.observe(el);
		}
	});

	/* Counters that are already on screen at load still count up. */
	counters.forEach(function (c) {
		var stat = c.closest('.ps-stat');
		if (stat && !stat.classList.contains('ps-reveal')) {
			runCounter(c);
		}
	});
})();

/* Click-to-zoom lightbox for images on portfolio item pages. */
(function () {
	'use strict';
	var imgs = Array.prototype.slice.call(document.querySelectorAll('.ps-product-main .ps-showcase img:not(.ps-thumb-bg), .ps-product-main .ps-prose img'));
	if (!imgs.length) { return; }
	var box, big, cap, count, idx = 0, lastFocus;
	function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) { n.className = cls; } if (txt) { n.textContent = txt; } return n; }
	function fullSrc(img) {
		var a = img.closest('a');
		if (a && /\.(png|jpe?g|gif|webp|avif)(\?.*)?$/i.test(a.getAttribute('href') || '')) { return a.href; }
		return img.currentSrc || img.src;
	}
	function show(i) {
		idx = (i + imgs.length) % imgs.length;
		var im = imgs[idx];
		big.src = fullSrc(im);
		big.alt = im.alt || '';
		cap.textContent = im.alt || '';
		count.textContent = imgs.length > 1 ? (idx + 1) + ' / ' + imgs.length : '';
	}
	function close() {
		if (!box) { return; }
		document.removeEventListener('keydown', onKey);
		document.body.classList.remove('ps-lb-open');
		box.parentNode.removeChild(box); box = null;
		if (lastFocus && lastFocus.focus) { lastFocus.focus(); }
	}
	function onKey(e) {
		if (e.key === 'Escape') { close(); }
		else if (e.key === 'ArrowRight' && imgs.length > 1) { show(idx + 1); }
		else if (e.key === 'ArrowLeft' && imgs.length > 1) { show(idx - 1); }
	}
	function open(i) {
		lastFocus = document.activeElement;
		box = el('div', 'ps-lb'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Image viewer');
		big = el('img', 'ps-lb-img'); cap = el('div', 'ps-lb-cap'); count = el('div', 'ps-lb-count');
		var x = el('button', 'ps-lb-btn ps-lb-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.onclick = close;
		box.appendChild(big); box.appendChild(cap); box.appendChild(count); box.appendChild(x);
		if (imgs.length > 1) {
			var p = el('button', 'ps-lb-btn ps-lb-prev', '‹'); p.type = 'button'; p.setAttribute('aria-label', 'Previous image'); p.onclick = function (e) { e.stopPropagation(); show(idx - 1); };
			var n = el('button', 'ps-lb-btn ps-lb-next', '›'); n.type = 'button'; n.setAttribute('aria-label', 'Next image'); n.onclick = function (e) { e.stopPropagation(); show(idx + 1); };
			box.appendChild(p); box.appendChild(n);
		}
		box.addEventListener('click', function (e) { if (e.target === box || e.target === big) { close(); } });
		document.body.appendChild(box); document.body.classList.add('ps-lb-open');
		document.addEventListener('keydown', onKey);
		show(i); x.focus();
	}
	imgs.forEach(function (im, i) {
		im.classList.add('ps-zoomable');
		im.addEventListener('click', function (e) { e.preventDefault(); open(i); });
	});
})();
