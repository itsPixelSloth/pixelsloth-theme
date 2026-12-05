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
			requestAnimationFrame(loop);
			/* The pixels only need about 30 updates a second; drawing less leaves the browser free for the hero animation. */
			if (now - last < 32) {
				return;
			}
			var dt = Math.min((now - last) / 1000, 0.1);
			last = now;
			draw(dt);
		}
		requestAnimationFrame(loop);
	})();

	/* Seasonal effects inside the site alert banner (snow, hearts, fireworks...).
	   Drawn on a small canvas behind the text. Off when the visitor's device asks for reduced motion,
	   and paused when the banner is off screen or the tab is hidden. psFx(box, type) returns a "stop" function. */
	var psFx = function (host, type) {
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
				post('ps_save_snippets', { data: JSON.stringify(list), scope: sn.getAttribute('data-ps-scope') || '' }).then(function (res) {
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

		/* Site alerts (banners under the homepage Services heading). */
		var al = document.querySelector('[data-ps-alerts]');
		if (al) {
			var alerts = [];
			try { alerts = JSON.parse(al.getAttribute('data-ps-alerts')) || []; } catch (e) {}
			var aToday = al.getAttribute('data-ps-today') || '';
			var aModal = null, aStopFx = null;
			var fxList = {};
			try { fxList = JSON.parse(al.getAttribute('data-ps-fx-list')) || {}; } catch (e) {}
			var fxLabel = function (fx) { return fxList[fx] && fx !== 'none' ? 'Effect: ' + fxList[fx] : 'No effect'; };
			var aDate = function (s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); };
			var aNice = function (s) { return aDate(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
			var aDays = function (s) { return Math.round((aDate(s) - aDate(aToday)) / 86400000); };
			var aIn = function (n) { return n === 0 ? 'today' : (n === 1 ? 'tomorrow' : 'in ' + n + ' days'); };
			var aWhen = function (a) {
				if (a.status === 'ended') { return 'Ended ' + aNice(a.end); }
				if (a.status === 'scheduled') { return 'Starts ' + aNice(a.start) + ' (' + aIn(aDays(a.start)) + ')' + (a.end ? '' + ' \u00b7 ends ' + aNice(a.end) : ''); }
				if (!a.end) { return 'No end date \u00b7 stays up until deleted'; }
				var d = aDays(a.end);
				return 'Ends ' + aNice(a.end) + (d === 0 ? ' (last day today)' : ' (' + aIn(d) + ')');
			};
			var aLabels = { live: 'Live', scheduled: 'Scheduled', ended: 'Ended' };
			var aFill = function (node, text) {
				node.textContent = '';
				String(text || '').split(/(\*\*[^*]+\*\*)/).forEach(function (part) {
					if (/^\*\*[^*]+\*\*$/.test(part)) { node.appendChild(el('strong', null, part.slice(2, -2))); } else if (part) { node.appendChild(document.createTextNode(part)); }
				});
			};
			var aApply = function (res) {
				if (res && res.success) { alerts = res.data; aRender(); return; }
				window.alert((res && typeof res.data === 'string') ? res.data : 'Could not save. Try again.');
			};
			var aClose = function () { if (aStopFx) { aStopFx(); aStopFx = null; } if (aModal) { document.body.removeChild(aModal); aModal = null; document.removeEventListener('keydown', aKey); } };
			var aKey = function (e) { if (e.key === 'Escape') { aClose(); } };
			var aField = function (labelText, node, hint) {
				var w = el('label', 'ps-form-row'); w.appendChild(el('span', 'ps-form-label', labelText)); w.appendChild(node);
				if (hint) { w.appendChild(el('span', 'ps-alert-hint', hint)); }
				return w;
			};
			var aOpen = function (a) {
				aClose();
				var isNew = !a;
				a = a || { tag: 'Sale', text: '', start: aToday, end: '', fx: 'none' };
				aModal = el('div', 'ps-modal');
				var box = el('div', 'ps-modal-box');
				box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
				box.appendChild(el('h3', 'ps-modal-title', isNew ? 'New site alert' : 'Edit site alert'));
				var tag = el('input', 'ps-field'); tag.type = 'text'; tag.maxLength = 30; tag.value = a.tag || ''; tag.placeholder = 'e.g. Holiday Sale';
				var text = el('textarea', 'ps-field'); text.rows = 3; text.maxLength = 200; text.value = a.text || ''; text.placeholder = 'Through **December 25th**, all prices are **50% off**!';
				var start = el('input', 'ps-field'); start.type = 'date'; start.value = a.start || '';
				var end = el('input', 'ps-field'); end.type = 'date'; end.value = a.end || '';
				box.appendChild(aField('Tag (the red label)', tag, 'Optional. Leave empty for no label.'));
				box.appendChild(aField('Message', text, 'Put **double stars** around words to make them red.'));
				var two = el('div', 'ps-form-two');
				two.appendChild(aField('Starts', start, 'Empty = right away'));
				two.appendChild(aField('Ends (last day shown)', end, 'Empty = until you delete it'));
				box.appendChild(two);
				var fx = el('select', 'ps-field');
				Object.keys(fxList).forEach(function (k) {
					var o = el('option', null, fxList[k]);
					o.value = k; fx.appendChild(o);
				});
				fx.value = fxList[a.fx] ? a.fx : 'none';
				box.appendChild(aField('Effect', fx, 'Plays inside the banner. Visitors who turned off animations on their device won\u2019t see it.'));
				box.appendChild(el('span', 'ps-form-label', 'Preview'));
				var prev = el('div', 'ps-sale-banner ps-alert-preview');
				var pp = el('p'); prev.appendChild(pp);
				var drawPrev = function () {
					pp.textContent = '';
					if (tag.value.trim()) { pp.appendChild(el('span', 'ps-sale-tag', tag.value.trim())); pp.appendChild(document.createTextNode(' ')); }
					var t = el('span'); aFill(t, text.value || 'Your message here'); pp.appendChild(t);
				};
				tag.addEventListener('input', drawPrev); text.addEventListener('input', drawPrev); drawPrev();
				box.appendChild(prev);
				var fxPrev = function () { if (aStopFx) { aStopFx(); } aStopFx = psFx(prev, fx.value); };
				fx.addEventListener('change', fxPrev);
				var bar = el('div', 'ps-modal-bar');
				var ok = el('button', 'ps-mini ps-mini--hot', isNew ? 'Create alert' : 'Save'); ok.type = 'button';
				var no = el('button', 'ps-mini', 'Cancel'); no.type = 'button';
				ok.onclick = function () {
					if (!text.value.trim()) { text.focus(); return; }
					if (start.value && end.value && end.value < start.value) { window.alert('The end date is before the start date.'); end.focus(); return; }
					var next = { id: a.id || '', tag: tag.value.trim(), text: text.value.trim(), start: start.value, end: end.value, fx: fx.value };
					aClose();
					post('ps_alert_save', { data: JSON.stringify(next) }).then(aApply).catch(function () { window.alert('Could not save. Check your connection.'); });
				};
				no.onclick = aClose;
				bar.appendChild(ok); bar.appendChild(no);
				if (!isNew) {
					var del = el('button', 'ps-mini ps-mini--danger', 'Delete'); del.type = 'button';
					del.onclick = function () { aClose(); aDelete(a); };
					bar.appendChild(del);
				}
				box.appendChild(bar);
				aModal.appendChild(box);
				aModal.addEventListener('mousedown', function (e) { if (e.target === aModal) { aClose(); } });
				document.body.appendChild(aModal);
				document.addEventListener('keydown', aKey);
				fxPrev();
				text.focus();
			};
			var aDelete = function (a) {
				if (!window.confirm('Delete the "' + (a.tag || 'site') + '" alert? It will disappear from the website right away.')) { return; }
				post('ps_alert_delete', { id: a.id }).then(aApply).catch(function () { window.alert('Could not delete. Check your connection.'); });
			};
			var aRender = function () {
				al.textContent = '';
				var wrap = el('div', 'ps-alerts');
				alerts.forEach(function (a) {
					var row = el('div', 'ps-alert is-' + a.status);
					var top = el('div', 'ps-alert-top');
					top.appendChild(el('span', 'ps-alert-status is-' + a.status, aLabels[a.status] || a.status));
					if (a.tag) { top.appendChild(el('strong', 'ps-alert-tag', a.tag)); }
					row.appendChild(top);
					var msg = el('div', 'ps-alert-text'); aFill(msg, a.text); row.appendChild(msg);
					row.appendChild(el('div', 'ps-alert-when', aWhen(a)));
					row.appendChild(el('div', 'ps-alert-when', fxLabel(a.fx)));
					var acts = el('div', 'ps-alert-acts');
					var ed = el('button', 'ps-mini', 'Edit'); ed.type = 'button'; ed.onclick = function () { aOpen(a); };
					var dl = el('button', 'ps-mini ps-mini--danger', 'Delete'); dl.type = 'button'; dl.onclick = function () { aDelete(a); };
					acts.appendChild(ed); acts.appendChild(dl);
					row.appendChild(acts);
					wrap.appendChild(row);
				});
				if (!alerts.length) { wrap.appendChild(el('span', 'ps-box-empty', 'No alerts right now. Add one to show a banner above your services.')); }
				var add = el('button', 'ps-mini ps-add', '+ New alert'); add.type = 'button';
				add.onclick = function () { aOpen(null); };
				wrap.appendChild(add);
				al.appendChild(wrap);
			};
			aRender();
		}

		/* Commission board. */
		var bd = document.querySelector('[data-ps-board]');
		if (bd) {
			var items = [];
			try { items = JSON.parse(bd.getAttribute('data-ps-board')) || []; } catch (e) {}
			var COLS = [
				{ key: 'new', name: 'New' },
				{ key: 'active', name: 'In progress' },
				{ key: 'waiting', name: 'Waiting on client' },
				{ key: 'done', name: 'Done' }
			];
			var busy = false, modal = null;
			var today = function () { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
			var niceDate = function (s) {
				var p = s.split('-'); var d = new Date(+p[0], +p[1] - 1, +p[2]);
				return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
			};
			var apply = function (res) {
				busy = false;
				if (res && res.success) { items = res.data; render(); return true; }
				window.alert((res && res.data && typeof res.data === 'string') ? res.data : 'Could not save. Try again.');
				render(); return false;
			};
			var saveItem = function (it) { busy = true; return post('ps_commission_save', { data: JSON.stringify(it) }).then(apply).catch(function () { busy = false; window.alert('Could not save. Check your connection.'); render(); }); };
			var closeModal = function () { if (modal) { document.body.removeChild(modal); modal = null; document.removeEventListener('keydown', onKey); } };
			var onKey = function (e) { if (e.key === 'Escape') { closeModal(); } };
			var field = function (labelText, node) { var w = el('label', 'ps-form-row'); w.appendChild(el('span', 'ps-form-label', labelText)); w.appendChild(node); return w; };
			var openForm = function (it, startStatus) {
				closeModal();
				var isNew = !it;
				it = it || { client: '', title: '', status: startStatus || 'new', due: '', price: '', contact: '', notes: '' };
				modal = el('div', 'ps-modal');
				var box = el('div', 'ps-modal-box');
				box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
				box.appendChild(el('h3', 'ps-modal-title', isNew ? 'New commission' : 'Edit commission'));
				var client = el('input', 'ps-field'); client.type = 'text'; client.maxLength = 80; client.value = it.client; client.placeholder = 'Who is it for?';
				var title = el('input', 'ps-field'); title.type = 'text'; title.maxLength = 120; title.value = it.title; title.placeholder = 'What do they want?';
				var status = el('select', 'ps-field');
				COLS.forEach(function (c) { var o = el('option', null, c.name); o.value = c.key; if (c.key === it.status) { o.selected = true; } status.appendChild(o); });
				var due = el('input', 'ps-field'); due.type = 'date'; due.value = it.due || '';
				var price = el('input', 'ps-field'); price.type = 'number'; price.min = '0'; price.step = '0.01'; price.inputMode = 'decimal'; price.value = it.price || ''; price.placeholder = '0';
				var contact = el('input', 'ps-field'); contact.type = 'text'; contact.maxLength = 120; contact.value = it.contact || ''; contact.placeholder = 'Discord name, email...';
				var notes = el('textarea', 'ps-field'); notes.rows = 4; notes.maxLength = 1000; notes.value = it.notes || ''; notes.placeholder = 'Details, links, reminders';
				box.appendChild(field('Client', client)); box.appendChild(field('What they want', title));
				var two = el('div', 'ps-form-two'); two.appendChild(field('Status', status)); two.appendChild(field('Due date', due)); box.appendChild(two);
				var two2 = el('div', 'ps-form-two'); two2.appendChild(field('Price ($)', price)); two2.appendChild(field('Contact', contact)); box.appendChild(two2);
				box.appendChild(field('Notes', notes));
				var bar = el('div', 'ps-modal-bar');
				var ok = el('button', 'ps-mini ps-mini--hot', 'Save'); ok.type = 'button';
				var no = el('button', 'ps-mini', 'Cancel'); no.type = 'button';
				ok.onclick = function () {
					if (!client.value.trim() && !title.value.trim()) { client.focus(); return; }
					var next = { id: it.id || '', client: client.value.trim(), title: title.value.trim(), status: status.value, due: due.value, price: price.value, contact: contact.value.trim(), notes: notes.value };
					closeModal(); saveItem(next);
				};
				no.onclick = closeModal;
				bar.appendChild(ok); bar.appendChild(no);
				if (!isNew) {
					var del = el('button', 'ps-mini ps-mini--danger', 'Delete'); del.type = 'button';
					del.onclick = function () {
						if (window.confirm('Delete this commission?')) { closeModal(); busy = true; post('ps_commission_delete', { id: it.id }).then(apply).catch(function () { busy = false; render(); }); }
					};
					bar.appendChild(del);
				}
				box.appendChild(bar);
				modal.appendChild(box);
				modal.addEventListener('mousedown', function (e) { if (e.target === modal) { closeModal(); } });
				document.body.appendChild(modal);
				document.addEventListener('keydown', onKey);
				client.focus();
			};
			var cardFor = function (it) {
				var card = el('div', 'ps-bcard');
				card.draggable = true; card.setAttribute('data-id', it.id);
				card.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', it.id); e.dataTransfer.effectAllowed = 'move'; card.classList.add('is-drag'); busy = true; });
				card.addEventListener('dragend', function () { card.classList.remove('is-drag'); busy = false; });
				var headr = el('div', 'ps-bcard-head');
				headr.appendChild(el('div', 'ps-bcard-title', it.title || it.client));
				if (it.due) {
					var late0 = it.status !== 'done' && it.due < today();
					headr.appendChild(el('span', 'ps-bcard-due' + (late0 ? ' is-late' : ''), niceDate(it.due)));
				}
				card.appendChild(headr);
				var more = el('div', 'ps-bcard-more'); var inn = el('div', 'ps-bcard-in'); more.appendChild(inn);
				card.appendChild(more);
				if (it.title && it.client) { inn.appendChild(el('div', 'ps-bcard-client', it.client)); }
				var meta = el('div', 'ps-bcard-meta');
				if (it.due) {
					var late = it.status !== 'done' && it.due < today();
					meta.appendChild(el('span', 'ps-chipx' + (late ? ' is-late' : ''), (late ? 'Overdue ' : 'Due ') + niceDate(it.due)));
				}
				if (it.price) { meta.appendChild(el('span', 'ps-chipx ps-chipx--price', '$' + (function (n) { return n % 1 === 0 ? String(n) : n.toFixed(2); })(parseFloat(it.price)))); }
				if (it.contact) { meta.appendChild(el('span', 'ps-chipx', it.contact)); }
				if (meta.childNodes.length) { inn.appendChild(meta); }
				if (it.notes) { inn.appendChild(el('div', 'ps-bcard-notes', it.notes)); }
				var foot = el('div', 'ps-bcard-foot');
				var sel = el('select', 'ps-bselect'); sel.setAttribute('aria-label', 'Move to');
				COLS.forEach(function (c) { var o = el('option', null, c.name); o.value = c.key; if (c.key === it.status) { o.selected = true; } sel.appendChild(o); });
				sel.onchange = function () { var n = {}; Object.keys(it).forEach(function (k) { n[k] = it[k]; }); n.status = sel.value; saveItem(n); };
				var ed = el('button', 'ps-mini', 'Edit'); ed.type = 'button'; ed.onclick = function () { openForm(it); };
				foot.appendChild(sel); foot.appendChild(ed);
				inn.appendChild(foot);
				if (it.by) { inn.appendChild(el('div', 'ps-bcard-by', 'Updated by ' + it.by)); }
				card.addEventListener('click', function (e) {
					if (e.target.closest('select, button')) { return; }
					var was = card.classList.contains('is-open');
					Array.prototype.forEach.call(card.parentNode.children, function (c) { c.classList.remove('is-open'); });
					if (!was) { card.classList.add('is-open'); }
				});
				return card;
			};
			var render = function () {
				bd.textContent = '';
				var top = el('div', 'ps-board-top');
				var open = items.filter(function (i) { return i.status !== 'done'; }).length;
				top.appendChild(el('span', 'ps-board-count', open + ' open · ' + items.length + ' total'));
				var add = el('button', 'ps-mini ps-mini--hot', '+ New commission'); add.type = 'button'; add.onclick = function () { openForm(null); };
				top.appendChild(add);
				bd.appendChild(top);
				var grid = el('div', 'ps-board');
				COLS.forEach(function (c) {
					var col = el('div', 'ps-bcol'); col.setAttribute('data-col', c.key);
					var head = el('div', 'ps-bcol-head');
					var list = items.filter(function (i) { return i.status === c.key; }).sort(function (a, b) {
						if (a.due && b.due && a.due !== b.due) { return a.due < b.due ? -1 : 1; }
						if (a.due && !b.due) { return -1; }
						if (!a.due && b.due) { return 1; }
						return (a.created || 0) - (b.created || 0);
					});
					head.appendChild(el('span', 'ps-bcol-name', c.name));
					head.appendChild(el('span', 'ps-bcol-n', String(list.length)));
					if (c.key === 'done' && list.length) {
						var clr = el('button', 'ps-mini', 'Clear'); clr.type = 'button'; clr.title = 'Remove all finished commissions';
						clr.onclick = function () { if (window.confirm('Remove all finished commissions from the board?')) { busy = true; post('ps_commission_clear_done').then(apply).catch(function () { busy = false; render(); }); } };
						head.appendChild(clr);
					}
					col.appendChild(head);
					var body = el('div', 'ps-bcol-body');
					list.forEach(function (it) { body.appendChild(cardFor(it)); });
					if (!list.length) { body.appendChild(el('div', 'ps-bcol-empty', items.length ? 'Nothing here' : (c.key === 'new' ? 'Add the first commission with the button above.' : 'Nothing here'))); }
					col.appendChild(body);
					col.addEventListener('dragover', function (e) { e.preventDefault(); col.classList.add('is-over'); });
					col.addEventListener('dragleave', function (e) { if (!col.contains(e.relatedTarget)) { col.classList.remove('is-over'); } });
					col.addEventListener('drop', function (e) {
						e.preventDefault(); col.classList.remove('is-over');
						var id = e.dataTransfer.getData('text/plain');
						var it = items.filter(function (i) { return i.id === id; })[0];
						busy = false;
						if (it && it.status !== c.key) { var n = {}; Object.keys(it).forEach(function (k) { n[k] = it[k]; }); n.status = c.key; saveItem(n); }
					});
					grid.appendChild(col);
				});
				bd.appendChild(grid);
			};
			render();
			/* Pick up changes made by other staff. */
			setInterval(function () {
				if (document.hidden || busy || modal) { return; }
				post('ps_commission_list').then(function (res) { if (res && res.success && !busy && !modal && JSON.stringify(res.data) !== JSON.stringify(items)) { items = res.data; render(); } }).catch(function () {});
			}, 45000);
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
				post('ps_save_notes', { text: val, scope: nt.getAttribute('data-ps-scope') || '' }).then(function (res) {
					if (res && res.success) { last = val; status.textContent = 'Saved by ' + res.data.by + ', just now'; }
					else { status.textContent = 'Could not save. Try again.'; }
				}).catch(function () { status.textContent = 'Could not save. Check your connection.'; });
			};
			area.addEventListener('input', function () { status.textContent = 'Typing…'; clearTimeout(timer); timer = setTimeout(saveNotes, 1200); });
			area.addEventListener('blur', saveNotes);
			nt.appendChild(area); nt.appendChild(status);
		}

		/* Discord alerts settings (administrators only; the box only exists for them). */
		var dc = document.querySelector('[data-ps-discord]');
		if (dc) {
			var dstate = {};
			try { dstate = JSON.parse(dc.getAttribute('data-ps-discord')) || {}; } catch (e) {}
			var EVN = [['commission', 'Commission changes'], ['due', 'Due-date reminders (9am)'], ['posts', 'New published posts'], ['activity', 'Logins and site edits']];
			var msg = el('div', 'ps-dc-msg');
			var say = function (t, bad) { msg.textContent = t; msg.className = 'ps-dc-msg' + (bad ? ' is-bad' : ''); };
			var drawDc = function () {
				dc.textContent = '';
				var line = el('div', 'ps-dc-state');
				line.appendChild(el('i', 'ps-dot ' + (dstate.connected ? 'is-on' : 'is-off')));
				line.appendChild(el('span', null, dstate.connected ? 'Connected (' + dstate.hint + ')' : 'Not connected yet'));
				dc.appendChild(line);
				var url = el('input', 'ps-field'); url.type = 'url'; url.autocomplete = 'off'; url.spellcheck = false;
				url.placeholder = dstate.connected ? 'Paste a new webhook link to replace it' : 'Paste your Discord webhook link';
				dc.appendChild(url);
				var checks = el('div', 'ps-dc-checks');
				var boxes = {};
				EVN.forEach(function (e) {
					var lab = el('label', 'ps-dc-check');
					var cb = el('input'); cb.type = 'checkbox'; cb.checked = !!(dstate.events && dstate.events[e[0]]); boxes[e[0]] = cb;
					lab.appendChild(cb); lab.appendChild(el('span', null, e[1])); checks.appendChild(lab);
				});
				dc.appendChild(checks);
				var bar = el('div', 'ps-dc-bar');
				var save = el('button', 'ps-mini ps-mini--hot', 'Save'); save.type = 'button';
				var test = el('button', 'ps-mini', 'Send test'); test.type = 'button';
				bar.appendChild(save); bar.appendChild(test);
				if (dstate.connected) { var off = el('button', 'ps-mini ps-mini--danger', 'Disconnect'); off.type = 'button'; bar.appendChild(off); }
				dc.appendChild(bar); dc.appendChild(msg);
				var pbox = el('div', 'ps-dc-portfolio');
				pbox.appendChild(el('h4', 'ps-dc-sub', 'Public #portfolio channel'));
				pbox.appendChild(el('p', 'ps-dc-note', 'Every new portfolio item you publish is posted there with its picture. Use a separate webhook from the staff channel above.'));
				var pl = el('div', 'ps-dc-state'); pl.appendChild(el('i', 'ps-dot ' + (dstate.pconnected ? 'is-on' : 'is-off'))); pl.appendChild(el('span', null, dstate.pconnected ? 'Connected (' + dstate.phint + ')' : 'Not connected yet')); pbox.appendChild(pl);
				var purl = el('input', 'ps-field'); purl.type = 'url'; purl.autocomplete = 'off'; purl.spellcheck = false; purl.placeholder = dstate.pconnected ? 'Paste a new webhook link to replace it' : 'Paste the #portfolio webhook link'; pbox.appendChild(purl);
				var pbar = el('div', 'ps-dc-bar');
				var psave = el('button', 'ps-mini ps-mini--hot', 'Save'); psave.type = 'button';
				var ptest = el('button', 'ps-mini', 'Send latest item as test'); ptest.type = 'button';
				pbar.appendChild(psave); pbar.appendChild(ptest);
				if (dstate.pconnected) { var pfill = el('button', 'ps-mini', 'Post last 10 items'); pfill.type = 'button'; pbar.appendChild(pfill); }
				if (dstate.pconnected) { var pall = el('button', 'ps-mini', 'Repost everything in date order'); pall.type = 'button'; pbar.appendChild(pall); }
				if (dstate.pconnected) { var poff = el('button', 'ps-mini ps-mini--danger', 'Disconnect'); poff.type = 'button'; pbar.appendChild(poff); }
				pbox.appendChild(pbar); dc.appendChild(pbox);
				var pmsg = el('div', 'ps-dc-msg'); pbox.appendChild(pmsg);
				var psay = function (m, bad) { pmsg.textContent = m; pmsg.className = 'ps-dc-msg' + (bad ? ' is-bad' : ''); };
				psave.onclick = function () { psay('Saving…'); post('ps_discord_portfolio_save', { url: purl.value.trim() }).then(function (r) { if (r && r.success) { dstate = r.data; drawDc(); say('Portfolio channel saved.'); } else { psay((r && r.data) || 'Could not save.', true); } }).catch(function () { psay('Could not save. Check your connection.', true); }); };
				ptest.onclick = function () {
					psay('Sending…');
					var go = function () { post('ps_discord_portfolio_test', {}).then(function (r) { psay(r && r.data, !(r && r.success)); }).catch(function () { psay('Could not send.', true); }); };
					if (purl.value.trim()) { post('ps_discord_portfolio_save', { url: purl.value.trim() }).then(function (r) { if (r && r.success) { dstate = r.data; go(); } else { psay((r && r.data) || 'Could not save.', true); } }); } else if (!dstate.pconnected) { psay('Paste the webhook link and press Save first.', true); } else { go(); }
				};
				if (pfill) { pfill.onclick = function () { if (!window.confirm('Post your 10 newest portfolio items to #portfolio now? Each one is posted once, so this is safe to press again.')) { return; } pfill.disabled = true; psay('Posting… this takes about 15 seconds.'); post('ps_discord_portfolio_backfill', {}).then(function (r) { pfill.disabled = false; psay(r && r.data, !(r && r.success)); }).catch(function () { pfill.disabled = false; psay('Could not post. Check your connection.', true); }); }; }
				if (pall) { pall.onclick = function () {
					if (!window.confirm('Post EVERY portfolio item to #portfolio again, oldest first? This sends one message per item, including items already posted. Keep this page open until it says it is done.')) { return; }
					pall.disabled = true;
					var sentAll = 0;
					var step = function (offset) {
						psay('Posting… ' + sentAll + ' sent so far. Keep this page open.');
						post('ps_discord_portfolio_repost_all', { offset: offset }).then(function (r) {
							if (!(r && r.success)) { pall.disabled = false; psay((r && r.data) || 'Could not post.', true); return; }
							sentAll += r.data.sent;
							if (r.data.done) { pall.disabled = false; psay('Done. Posted ' + sentAll + ' item' + (sentAll === 1 ? '' : 's') + ' to #portfolio, oldest first.'); return; }
							step(r.data.next);
						}).catch(function () { pall.disabled = false; psay('Stopped after ' + sentAll + '. Check your connection, then press again to start over.', true); });
					};
					step(0);
				}; }
				if (poff) { poff.onclick = function () { if (window.confirm('Stop posting new portfolio items to Discord?')) { post('ps_discord_portfolio_save', { clear: 1 }).then(function (r) { if (r && r.success) { dstate = r.data; drawDc(); say('Portfolio channel disconnected.'); } }); } }; }
				var how = el('details', 'ps-dc-how');
				how.appendChild(el('summary', null, 'How do I get a webhook link?'));
				var ol = el('ol');
				['In Discord, open the channel you want alerts in.', 'Click the gear next to the channel name, then Integrations, then Webhooks.', 'Click New Webhook, then Copy Webhook URL.', 'Paste it here and press Save, then Send test.'].forEach(function (t) { ol.appendChild(el('li', null, t)); });
				how.appendChild(ol); dc.appendChild(how);
				var evs = function () { var o = {}; Object.keys(boxes).forEach(function (k) { o[k] = boxes[k].checked ? 1 : 0; }); return JSON.stringify(o); };
				var apply = function (res, okMsg) {
					if (res && res.success) { dstate = res.data; drawDc(); say(okMsg); } else { say((res && res.data) || 'Could not save.', true); }
				};
				save.onclick = function () { say('Saving…'); post('ps_discord_save', { url: url.value.trim(), events: evs() }).then(function (r) { apply(r, 'Saved.'); }).catch(function () { say('Could not save. Check your connection.', true); }); };
				test.onclick = function () {
					say('Sending…');
					var go = function () { post('ps_discord_test', {}).then(function (r) { say(r && r.data, !(r && r.success)); }).catch(function () { say('Could not send.', true); }); };
					if (url.value.trim() || !dstate.connected) { post('ps_discord_save', { url: url.value.trim(), events: evs() }).then(function (r) { if (r && r.success) { dstate = r.data; go(); } else { say((r && r.data) || 'Could not save.', true); } }); } else { go(); }
				};
				if (off) { off.onclick = function () { if (window.confirm('Stop sending alerts to Discord?')) { post('ps_discord_save', { clear: 1, events: evs() }).then(function (r) { apply(r, 'Disconnected.'); }); } }; }
			};
			drawDc();
		}
	})();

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
