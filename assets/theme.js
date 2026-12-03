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
		var running = true;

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
				ctx.fillStyle = 'rgba(' + d.col + ',' + (0.08 + a * 0.32).toFixed(3) + ')';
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
			running = !document.hidden;
			if (running) {
				last = performance.now();
				requestAnimationFrame(loop);
			}
		});
		function loop(now) {
			if (!running) {
				return;
			}
			var dt = Math.min((now - last) / 1000, 0.1);
			last = now;
			draw(dt);
			requestAnimationFrame(loop);
		}
		requestAnimationFrame(loop);
	})();

	/* Staff Hub: server status refresh, quick-copy snippets, shared notes. */
	(function () {
		var cfg = window.PS_STAFF;
		if (!cfg || !window.fetch) {
			return;
		}
		function post(action, data) {
			var fd = new FormData();
			fd.append('action', action);
			fd.append('nonce', cfg.nonce);
			Object.keys(data || {}).forEach(function (k) { fd.append(k, data[k]); });
			return fetch(cfg.ajax, { method: 'POST', credentials: 'same-origin', body: fd }).then(function (r) { return r.json(); });
		}
		function el(tag, cls, text) {
			var e = document.createElement(tag);
			if (cls) { e.className = cls; }
			if (text != null) { e.textContent = text; }
			return e;
		}
		function copy(text, btn) {
			function done() {
				var old = btn.textContent;
				btn.textContent = 'Copied ✓';
				btn.classList.add('is-done');
				setTimeout(function () { btn.textContent = old; btn.classList.remove('is-done'); }, 1400);
			}
			function fallback() {
				var ta = document.createElement('textarea');
				ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
				document.body.appendChild(ta); ta.select();
				try { document.execCommand('copy'); done(); } catch (e) {}
				document.body.removeChild(ta);
			}
			if (navigator.clipboard && navigator.clipboard.writeText) {
				navigator.clipboard.writeText(text).then(done, fallback);
			} else { fallback(); }
		}

		/* Server status: refresh every minute. */
		var mc = document.querySelector('[data-ps-mc]');
		if (mc) {
			var refresh = function () {
				post('ps_mc_status').then(function (res) {
					if (!res || !res.success) { return; }
					var d = res.data, dot = mc.querySelector('.ps-dot');
					var state = !d.ok ? 'unknown' : (d.online ? 'on' : 'off');
					dot.className = 'ps-dot is-' + state;
					mc.querySelector('[data-mc-word]').textContent = !d.ok ? 'Unavailable' : (d.online ? 'Online' : 'Offline');
					mc.querySelector('[data-mc-num]').textContent = !d.ok ? '–' : (d.online ? d.players : 0);
					mc.querySelector('[data-mc-of]').textContent = d.ok && d.online && d.max ? '/ ' + d.max + ' players' : 'players';
				}).catch(function () {});
			};
			setInterval(function () { if (!document.hidden) { refresh(); } }, 60000);
		}

		/* Quick copy snippets. */
		var sn = document.querySelector('[data-ps-snippets]');
		if (sn) {
			var list = [];
			try { list = JSON.parse(sn.getAttribute('data-ps-snippets')) || []; } catch (e) {}
			var editing = -1;
			var save = function () {
				post('ps_save_snippets', { data: JSON.stringify(list) }).then(function (res) {
					if (res && res.success) { list = res.data; }
					render();
				}).catch(function () {});
			};
			var render = function () {
				sn.textContent = '';
				var wrap = el('div', 'ps-snips');
				list.forEach(function (it, i) {
					var row = el('div', 'ps-snip');
					if (i === editing) {
						var lab = el('input', 'ps-field'); lab.type = 'text'; lab.value = it.label; lab.placeholder = 'Name (e.g. TikTok caption)'; lab.maxLength = 80;
						var txt = el('textarea', 'ps-field'); txt.value = it.text; txt.rows = 4; txt.placeholder = 'The text to copy'; txt.maxLength = 2000;
						var bar = el('div', 'ps-snip-bar');
						var ok = el('button', 'ps-mini ps-mini--hot', 'Save'); ok.type = 'button';
						var no = el('button', 'ps-mini', 'Cancel'); no.type = 'button';
						ok.onclick = function () { list[i] = { label: lab.value.trim(), text: txt.value }; editing = -1; save(); };
						no.onclick = function () { if (!it.label && !it.text) { list.splice(i, 1); } editing = -1; render(); };
						bar.appendChild(ok); bar.appendChild(no);
						row.appendChild(lab); row.appendChild(txt); row.appendChild(bar);
					} else {
						var top = el('div', 'ps-snip-top');
						top.appendChild(el('strong', 'ps-snip-label', it.label || 'Untitled'));
						var acts = el('div', 'ps-snip-acts');
						var cp = el('button', 'ps-mini ps-mini--hot', 'Copy'); cp.type = 'button';
						var ed = el('button', 'ps-mini', 'Edit'); ed.type = 'button';
						var del = el('button', 'ps-mini', 'Delete'); del.type = 'button';
						cp.onclick = function () { copy(it.text, cp); };
						ed.onclick = function () { editing = i; render(); };
						del.onclick = function () { if (window.confirm('Delete "' + (it.label || 'this snippet') + '"?')) { list.splice(i, 1); save(); } };
						acts.appendChild(cp); acts.appendChild(ed); acts.appendChild(del);
						top.appendChild(acts);
						row.appendChild(top);
						row.appendChild(el('div', 'ps-snip-text', it.text));
					}
					wrap.appendChild(row);
				});
				if (!list.length) { wrap.appendChild(el('span', 'ps-box-empty', 'No snippets yet. Add the text you paste most often.')); }
				var add = el('button', 'ps-mini ps-add', '+ Add snippet'); add.type = 'button';
				add.onclick = function () { list.push({ label: '', text: '' }); editing = list.length - 1; render(); };
				wrap.appendChild(add);
				sn.appendChild(wrap);
			};
			render();
		}

		/* Shared staff notes (autosave). */
		var nt = document.querySelector('[data-ps-notes]');
		if (nt) {
			var init = {};
			try { init = JSON.parse(nt.getAttribute('data-ps-notes')) || {}; } catch (e) {}
			var area = el('textarea', 'ps-field ps-notes-area'); area.rows = 8; area.maxLength = 20000;
			area.placeholder = 'Shared notepad for everyone on staff. Reminders, to-dos, ideas...';
			area.value = init.text || '';
			var status = el('div', 'ps-notes-status', init.by ? 'Last saved by ' + init.by + ', ' + init.at : 'Not saved yet');
			var timer, last = area.value;
			var saveNotes = function () {
				if (area.value === last) { return; }
				status.textContent = 'Saving…';
				var val = area.value;
				post('ps_save_notes', { text: val }).then(function (res) {
					if (res && res.success) { last = val; status.textContent = 'Saved by ' + res.data.by + ', just now'; }
					else { status.textContent = 'Could not save. Try again.'; }
				}).catch(function () { status.textContent = 'Could not save. Check your connection.'; });
			};
			area.addEventListener('input', function () { status.textContent = 'Typing…'; clearTimeout(timer); timer = setTimeout(saveNotes, 1200); });
			area.addEventListener('blur', saveNotes);
			nt.appendChild(area); nt.appendChild(status);
		}
	})();

	/* Blog articles: reading progress bar. */
	var bar = document.querySelector('.ps-progress i');
	if (bar) {
		var updateBar = function () {
			var h = document.documentElement.scrollHeight - window.innerHeight;
			bar.style.width = (h > 0 ? Math.min(window.scrollY / h, 1) * 100 : 0) + '%';
		};
		updateBar();
		window.addEventListener('scroll', updateBar, { passive: true });
		window.addEventListener('resize', updateBar);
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
