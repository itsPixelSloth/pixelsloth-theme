/* PixelSloth RGB text generator (1.17.0). Used by the [ps_rgb_tool] shortcode on /rgb/.
   Everything runs in the visitor's browser. The last colors and text are remembered per browser. */
(function () {
	'use strict';

	var root = document.querySelector('[data-ps-rgb]');
	if (!root) {
		return;
	}

	var MAX_STOPS = 10;
	var STORE = 'ps_rgb_tool';
	var PRESETS = [
		{ name: 'PixelSloth', c: ['#ff8a93', '#ef4a56', '#b81f2d'] },
		{ name: 'Sunset', c: ['#ffcf5c', '#ff7a45', '#e8336e'] },
		{ name: 'Ocean', c: ['#7ff0e0', '#2bb5d9', '#2456c7'] },
		{ name: 'Rainbow', c: ['#ff4b4b', '#ffa94b', '#ffe94b', '#5be36a', '#4bb5ff', '#9b5bff'] },
		{ name: 'Candy', c: ['#ff9ad5', '#c79bff', '#8be9ff'] },
		{ name: 'Toxic', c: ['#e4ff4b', '#5be36a', '#1fa35c'] },
		{ name: 'Gold', c: ['#fff1a8', '#ffc23b', '#d9821a'] },
		{ name: 'Frost', c: ['#ffffff', '#a6e6ff', '#4a8cff'] },
		{ name: 'Twilight', c: ['#ff6ad5', '#9a5bff', '#3a3ad9'] },
		{ name: 'Mint', c: ['#c8ffe8', '#5ce0b0', '#1e9c8a'] }
	];
	var HINTS = {
		'mm': 'For servers using MiniMessage (Paper chat, nicknames, tags, most new plugins). Shortest output.',
		'mm-each': 'MiniMessage with a color on every letter, for plugins that don\'t support the gradient tag.',
		'hex': 'Works in EssentialsX, CMI, TAB, LuckPerms prefixes and most chat plugins.',
		'bukkit': 'The older Spigot style. Use it if &#RRGGBB shows up as plain text.',
		'section': 'For config files, server MOTDs and anywhere & codes aren\'t translated.',
		'json': 'For /tellraw, /title and command blocks on vanilla servers. Example: /tellraw @a [paste here]'
	};
	var CHAT_FORMATS = { 'mm': 1, 'mm-each': 1, 'hex': 1, 'bukkit': 1 };

	var el = {
		text: root.querySelector('[data-rgb-text]'),
		format: root.querySelector('[data-rgb-format]'),
		hint: root.querySelector('[data-rgb-hint]'),
		preview: root.querySelector('[data-rgb-preview]'),
		bar: root.querySelector('[data-rgb-bar]'),
		stops: root.querySelector('[data-rgb-stops]'),
		presets: root.querySelector('[data-rgb-presets]'),
		code: root.querySelector('[data-rgb-code]'),
		count: root.querySelector('[data-rgb-count]'),
		out: root.querySelector('[data-rgb-out]'),
		copied: root.querySelector('[data-rgb-copied]'),
		styles: root.querySelectorAll('[data-style]')
	};

	var state = {
		text: el.text.value,
		stops: PRESETS[0].c.slice(),
		format: 'mm',
		style: { bold: false, italic: false, underline: false, strikethrough: false }
	};

	/* ---------- colour maths ---------- */
	function cleanHex(v) {
		v = String(v || '').trim().replace(/^#/, '').toLowerCase();
		if (/^[0-9a-f]{3}$/.test(v)) {
			v = v[0] + v[0] + v[1] + v[1] + v[2] + v[2];
		}
		return /^[0-9a-f]{6}$/.test(v) ? '#' + v : null;
	}
	function toRgb(hex) {
		var n = parseInt(hex.slice(1), 16);
		return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
	}
	function toHex(rgb) {
		return '#' + rgb.map(function (x) {
			var s = Math.round(x).toString(16);
			return s.length < 2 ? '0' + s : s;
		}).join('');
	}
	function colorAt(t) {
		var s = state.stops;
		if (s.length === 1) {
			return s[0];
		}
		var pos = Math.min(Math.max(t, 0), 1) * (s.length - 1);
		var i = Math.min(Math.floor(pos), s.length - 2);
		var f = pos - i;
		var a = toRgb(s[i]);
		var b = toRgb(s[i + 1]);
		return toHex([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
	}
	function letterColors(chars) {
		var n = chars.length;
		return chars.map(function (ch, i) {
			return colorAt(n > 1 ? i / (n - 1) : 0);
		});
	}

	/* ---------- output builders ---------- */
	function legacyCodes(prefix) {
		var st = state.style;
		return (st.bold ? prefix + 'l' : '') + (st.italic ? prefix + 'o' : '') + (st.underline ? prefix + 'n' : '') + (st.strikethrough ? prefix + 'm' : '');
	}
	function needsSpaceColor() {
		return state.style.underline || state.style.strikethrough;
	}
	function build() {
		var chars = Array.from(state.text);
		if (!chars.length) {
			return '';
		}
		var cols = letterColors(chars);
		var st = state.style;
		var fmt = state.format;

		if (fmt === 'mm' || fmt === 'mm-each') {
			var open = (st.bold ? '<bold>' : '') + (st.italic ? '<italic>' : '') + (st.underline ? '<underlined>' : '') + (st.strikethrough ? '<strikethrough>' : '');
			var esc = function (c) {
				return c === '<' ? '\\<' : (c === '\\' ? '\\\\' : c);
			};
			if (fmt === 'mm') {
				var tag = state.stops.length > 1 ? '<gradient:' + state.stops.join(':') + '>' : '<' + state.stops[0] + '>';
				return open + tag + chars.map(esc).join('') + (state.stops.length > 1 ? '</gradient>' : '');
			}
			var last = '';
			return open + chars.map(function (c, i) {
				if (c === ' ' && !needsSpaceColor()) {
					return c;
				}
				var piece = (cols[i] !== last ? '<' + cols[i] + '>' : '') + esc(c);
				last = cols[i];
				return piece;
			}).join('');
		}

		if (fmt === 'json') {
			var parts = chars.map(function (c, i) {
				var o = { text: c, color: cols[i] };
				if (st.bold) { o.bold = true; }
				if (st.italic) { o.italic = true; }
				if (st.underline) { o.underlined = true; }
				if (st.strikethrough) { o.strikethrough = true; }
				return o;
			});
			// Join neighbouring letters that ended up with the same colour.
			var merged = [];
			parts.forEach(function (p) {
				var prev = merged[merged.length - 1];
				if (prev && prev.color === p.color) {
					prev.text += p.text;
				} else {
					merged.push(p);
				}
			});
			return JSON.stringify([''].concat(merged));
		}

		var prefix = fmt === 'section' ? '§' : '&';
		var codes = legacyCodes(prefix);
		var lastCol = '';
		return chars.map(function (c, i) {
			if (c === ' ' && !needsSpaceColor()) {
				return c;
			}
			var col = cols[i];
			if (col === lastCol) {
				return c;
			}
			lastCol = col;
			var h = col.slice(1);
			var code;
			if (fmt === 'hex') {
				code = '&' + col;
			} else {
				code = prefix + 'x' + h.split('').map(function (d) {
					return prefix + d;
				}).join('');
			}
			return code + codes + c;
		}).join('');
	}

	/* ---------- drawing ---------- */
	function renderPreview() {
		var chars = Array.from(state.text);
		var cols = letterColors(chars);
		var st = state.style;
		el.preview.textContent = '';
		el.preview.style.fontWeight = st.bold ? '700' : '';
		el.preview.style.fontStyle = st.italic ? 'italic' : '';
		var deco = [];
		if (st.underline) { deco.push('underline'); }
		if (st.strikethrough) { deco.push('line-through'); }
		el.preview.style.textDecoration = deco.join(' ');
		if (!chars.length) {
			var ph = document.createElement('span');
			ph.className = 'ps-rgb-empty';
			ph.textContent = 'Type something above';
			el.preview.appendChild(ph);
			return;
		}
		chars.forEach(function (c, i) {
			var s = document.createElement('span');
			s.textContent = c;
			s.style.color = cols[i];
			s.style.textDecorationColor = cols[i];
			el.preview.appendChild(s);
		});
	}

	function renderBar() {
		el.bar.style.background = state.stops.length > 1 ? 'linear-gradient(90deg, ' + state.stops.join(', ') + ')' : state.stops[0];
	}

	function renderStops() {
		el.stops.textContent = '';
		state.stops.forEach(function (hex, i) {
			var row = document.createElement('div');
			row.className = 'ps-rgb-stop';

			var label = document.createElement('span');
			label.className = 'ps-rgb-stop-n';
			label.textContent = i + 1;

			var pick = document.createElement('input');
			pick.type = 'color';
			pick.value = hex;
			pick.setAttribute('aria-label', 'Color ' + (i + 1));
			pick.addEventListener('input', function () {
				state.stops[i] = pick.value.toLowerCase();
				field.value = state.stops[i].toUpperCase();
				field.classList.remove('is-bad');
				update(false);
			});

			var field = document.createElement('input');
			field.type = 'text';
			field.className = 'ps-rgb-hex';
			field.value = hex.toUpperCase();
			field.maxLength = 7;
			field.spellcheck = false;
			field.setAttribute('aria-label', 'Hex code for color ' + (i + 1));
			field.addEventListener('input', function () {
				var good = cleanHex(field.value);
				field.classList.toggle('is-bad', !good);
				if (good) {
					state.stops[i] = good;
					pick.value = good;
					update(false);
				}
			});
			field.addEventListener('blur', function () {
				field.value = state.stops[i].toUpperCase();
				field.classList.remove('is-bad');
			});

			row.appendChild(label);
			row.appendChild(pick);
			row.appendChild(field);

			if (state.stops.length > 2) {
				var del = document.createElement('button');
				del.type = 'button';
				del.className = 'ps-rgb-del';
				del.textContent = '×';
				del.title = 'Remove this color';
				del.setAttribute('aria-label', 'Remove color ' + (i + 1));
				del.addEventListener('click', function () {
					state.stops.splice(i, 1);
					update(true);
				});
				row.appendChild(del);
			}
			el.stops.appendChild(row);
		});
		var add = root.querySelector('[data-rgb-act="add"]');
		if (add) {
			add.disabled = state.stops.length >= MAX_STOPS;
		}
	}

	function renderPresets() {
		PRESETS.forEach(function (p) {
			var b = document.createElement('button');
			b.type = 'button';
			b.className = 'ps-rgb-preset';
			b.title = p.name;
			b.innerHTML = '<span class="ps-rgb-swatch"></span><span></span>';
			b.firstChild.style.background = 'linear-gradient(90deg, ' + p.c.join(', ') + ')';
			b.lastChild.textContent = p.name;
			b.addEventListener('click', function () {
				state.stops = p.c.slice();
				update(true);
			});
			el.presets.appendChild(b);
		});
	}

	function renderOutput() {
		var out = build();
		el.code.textContent = out || ' ';
		var len = Array.from(out).length;
		var msg = len + (len === 1 ? ' character' : ' characters');
		var over = CHAT_FORMATS[state.format] && len > 256;
		if (over) {
			msg += ' — too long for Minecraft chat (256 max)';
		}
		el.count.textContent = msg;
		el.count.classList.toggle('is-over', !!over);
		el.hint.textContent = HINTS[state.format] || '';
	}

	function save() {
		try {
			localStorage.setItem(STORE, JSON.stringify(state));
		} catch (e) {}
	}

	function update(redrawStops) {
		if (redrawStops) {
			renderStops();
		}
		renderBar();
		renderPreview();
		renderOutput();
		save();
	}

	/* ---------- copy ---------- */
	function copyText(text, done) {
		if (navigator.clipboard && window.isSecureContext) {
			navigator.clipboard.writeText(text).then(done, function () {
				fallbackCopy(text, done);
			});
		} else {
			fallbackCopy(text, done);
		}
	}
	function fallbackCopy(text, done) {
		var ta = document.createElement('textarea');
		ta.value = text;
		ta.setAttribute('readonly', '');
		ta.style.position = 'fixed';
		ta.style.opacity = '0';
		document.body.appendChild(ta);
		ta.select();
		try {
			document.execCommand('copy');
			done();
		} catch (e) {}
		document.body.removeChild(ta);
	}
	var copiedTimer;
	function flash(msg) {
		el.copied.textContent = msg || 'Copied!';
		root.classList.add('is-copied');
		clearTimeout(copiedTimer);
		copiedTimer = setTimeout(function () {
			root.classList.remove('is-copied');
		}, 1400);
	}

	/* ---------- events ---------- */
	el.text.addEventListener('input', function () {
		state.text = el.text.value;
		update(false);
	});
	el.format.addEventListener('change', function () {
		state.format = el.format.value;
		update(false);
	});
	Array.prototype.forEach.call(el.styles, function (box) {
		box.addEventListener('change', function () {
			state.style[box.getAttribute('data-style')] = box.checked;
			update(false);
		});
	});
	el.out.addEventListener('click', function () {
		var t = build();
		if (t) {
			copyText(t, function () { flash(); });
		}
	});
	root.addEventListener('click', function (e) {
		var btn = e.target.closest('[data-rgb-act]');
		if (!btn) {
			return;
		}
		var act = btn.getAttribute('data-rgb-act');
		if (act === 'copy') {
			var t = build();
			if (t) {
				copyText(t, function () { flash(); });
			}
		} else if (act === 'reverse') {
			state.stops.reverse();
			update(true);
		} else if (act === 'add' && state.stops.length < MAX_STOPS) {
			// New colour sits at the end; it starts as the last colour, slightly lighter.
			var lastRgb = toRgb(state.stops[state.stops.length - 1]);
			state.stops.push(toHex(lastRgb.map(function (x) { return x + (255 - x) * 0.35; })));
			update(true);
		} else if (act === 'random') {
			var count = Math.max(2, Math.min(state.stops.length, 4));
			var hue = Math.random() * 360;
			var list = [];
			for (var k = 0; k < count; k++) {
				list.push(hslHex((hue + k * (40 + Math.random() * 50)) % 360, 70 + Math.random() * 25, 50 + Math.random() * 15));
			}
			state.stops = list;
			update(true);
		} else if (act === 'share') {
			var url = location.origin + location.pathname + '?c=' + state.stops.map(function (h) { return h.slice(1); }).join('-') + '&t=' + encodeURIComponent(state.text);
			copyText(url, function () { flash('Link copied!'); });
		}
	});

	function hslHex(h, s, l) {
		s /= 100;
		l /= 100;
		var k = function (n) { return (n + h / 30) % 12; };
		var a = s * Math.min(l, 1 - l);
		var f = function (n) { return l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); };
		return toHex([f(0) * 255, f(8) * 255, f(4) * 255]);
	}

	/* ---------- start: shared link first, then last visit ---------- */
	try {
		var saved = JSON.parse(localStorage.getItem(STORE) || 'null');
		if (saved && Array.isArray(saved.stops) && saved.stops.length >= 1) {
			var ok = saved.stops.map(cleanHex).filter(Boolean).slice(0, MAX_STOPS);
			if (ok.length) { state.stops = ok; }
			if (typeof saved.text === 'string') { state.text = saved.text.slice(0, 200); }
			if (saved.format && HINTS[saved.format]) { state.format = saved.format; }
			if (saved.style) {
				Object.keys(state.style).forEach(function (key) { state.style[key] = !!saved.style[key]; });
			}
		}
	} catch (e) {}
	var params = new URLSearchParams(location.search);
	if (params.get('c')) {
		var fromUrl = params.get('c').split('-').map(cleanHex).filter(Boolean).slice(0, MAX_STOPS);
		if (fromUrl.length) { state.stops = fromUrl; }
	}
	if (params.has('t')) {
		state.text = params.get('t').slice(0, 200);
	}

	el.text.value = state.text;
	el.format.value = state.format;
	Array.prototype.forEach.call(el.styles, function (box) {
		box.checked = state.style[box.getAttribute('data-style')];
	});
	renderPresets();
	update(true);
})();
