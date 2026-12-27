/* Staff Hub and Commissions pages: server status, quick-copy snippets, site alerts, commission board, notes, Discord settings.
   Loaded only on staff pages (inc/staff-panels.php), after theme.js. */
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
			var fxPrev = function () { if (aStopFx) { aStopFx(); } aStopFx = window.psFx(prev, fx.value); };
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

	/* Commission board: summary row, filters, search, cards, details window, archive. */
	var bd = document.querySelector('[data-ps-board]');
	if (bd) {
		var items = [];
		try { items = JSON.parse(bd.getAttribute('data-ps-board')) || []; } catch (e) {}
		var TYPES = [], STEPS = [];
		try { TYPES = JSON.parse(bd.getAttribute('data-ps-types')) || []; } catch (e) {}
		try { STEPS = JSON.parse(bd.getAttribute('data-ps-steps')) || []; } catch (e) {}
		var COLS = [
			{ key: 'new', name: 'New' },
			{ key: 'active', name: 'In progress' },
			{ key: 'waiting', name: 'Waiting on client' },
			{ key: 'done', name: 'Done' }
		];
		var ARCHIVE_AFTER = 30 * 86400; /* Done items move to the archive by themselves after 30 days. */
		var busy = false, modal = null, filter = 'all', query = '', showArchive = false;
		var pad = function (n) { return ('0' + n).slice(-2); };
		var ymd = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
		var today = function () { return ymd(new Date()); };
		var toDate = function (s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); };
		var niceDate = function (s) { return toDate(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
		var stampDate = function (t) { return new Date(t * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
		var daysLeft = function (s) { return Math.round((toDate(s) - toDate(today())) / 86400000); };
		var money = function (n) { n = parseFloat(n) || 0; return '$' + (n % 1 === 0 ? String(n) : n.toFixed(2)); };
		var isOpen = function (it) { return it.status !== 'done'; };
		var isLate = function (it) { return isOpen(it) && it.due && daysLeft(it.due) < 0; };
		var isSoon = function (it) { return isOpen(it) && it.due && daysLeft(it.due) >= 0 && daysLeft(it.due) <= 2; };
		var isArchived = function (it) {
			if (it.status !== 'done') { return false; }
			if (+it.archived) { return true; }
			var when = it.done_at || it.at || 0;
			return when > 0 && (Date.now() / 1000 - when) > ARCHIVE_AFTER;
		};
		var hasPrice = function (it) { return it.price !== '' && it.price != null && parseFloat(it.price) > 0; };
		var isUnpaid = function (it) { return hasPrice(it) && !+it.paid; };
		var bigName = function (it) { return it.client || it.title || it.type || 'Commission'; };
		var smallText = function (it) { return it.client ? (it.title || '') : ''; };
		var dueText = function (it) {
			if (!it.due) { return ''; }
			var n = daysLeft(it.due);
			if (it.status === 'done') { return 'Was due ' + niceDate(it.due); }
			if (n < 0) { return 'Overdue · ' + (-n) + (n === -1 ? ' day' : ' days'); }
			if (n === 0) { return 'Due today'; }
			if (n === 1) { return 'Due tomorrow'; }
			var wd = toDate(it.due).toLocaleDateString(undefined, { weekday: 'short' });
			if (n <= 6) { return 'Due ' + wd + ' · in ' + n + ' days'; }
			return 'Due ' + niceDate(it.due);
		};
		var stepsOf = function (it) { var s = Array.isArray(it.steps) ? it.steps : []; return STEPS.map(function (x, i) { return +s[i] ? 1 : 0; }); };
		var copyOf = function (it) { var n = {}; Object.keys(it).forEach(function (k) { n[k] = it[k]; }); return n; };
		var matches = function (it) {
			if (filter === 'late' && !isLate(it)) { return false; }
			if (filter === 'unpaid' && !isUnpaid(it)) { return false; }
			if (query) {
				var hay = [it.client, it.title, it.type, it.contact, it.notes].join(' ').toLowerCase();
				if (hay.indexOf(query) === -1) { return false; }
			}
			return true;
		};
		var apply = function (res) {
			busy = false;
			if (res && res.success) { items = res.data; render(); return true; }
			window.alert((res && res.data && typeof res.data === 'string') ? res.data : 'Could not save. Try again.');
			render(); return false;
		};
		var saveItem = function (it) { busy = true; return post('ps_commission_save', { data: JSON.stringify(it) }).then(apply).catch(function () { busy = false; window.alert('Could not save. Check your connection.'); render(); }); };
		var lastFocus = null;
		var closeModal = function () { if (modal) { document.body.removeChild(modal); modal = null; document.removeEventListener('keydown', onKey); if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} } } };
		var onKey = function (e) { if (modal && modal.querySelector('.ps-dropask') && onKeyAsk) { onKeyAsk(e); return; } if (e.key === 'Escape') { closeModal(); } };
		var field = function (labelText, node) { var w = el('label', 'ps-form-row'); w.appendChild(el('span', 'ps-form-label', labelText)); w.appendChild(node); return w; };

		/* The details window: everything about one commission, all editable. */
		var openForm = function (it, startStatus) {
			closeModal();
			lastFocus = document.activeElement;
			var isNew = !it;
			it = it || { client: '', title: '', type: '', status: startStatus || 'new', due: '', price: '', paid: 0, contact: '', notes: '', steps: [] };
			modal = el('div', 'ps-modal');
			var box = el('div', 'ps-modal-box ps-cform');
			box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
			box.appendChild(el('h3', 'ps-modal-title', isNew ? 'New commission' : bigName(it)));
			if (!isNew && it.by) { box.appendChild(el('div', 'ps-cform-by', 'Last updated by ' + it.by + (it.at ? ' on ' + stampDate(it.at) : ''))); }
			var client = el('input', 'ps-field'); client.type = 'text'; client.maxLength = 80; client.value = it.client || ''; client.placeholder = 'Who is it for?';
			var title = el('input', 'ps-field'); title.type = 'text'; title.maxLength = 120; title.value = it.title || ''; title.placeholder = 'e.g. Gengar onesie skin';
			var type = el('select', 'ps-field');
			var o0 = el('option', null, 'Choose…'); o0.value = ''; type.appendChild(o0);
			TYPES.forEach(function (t) { var o = el('option', null, t); o.value = t; if (t === it.type) { o.selected = true; } type.appendChild(o); });
			var status = el('select', 'ps-field');
			COLS.forEach(function (c) { var o = el('option', null, c.name); o.value = c.key; if (c.key === it.status) { o.selected = true; } status.appendChild(o); });
			var due = el('input', 'ps-field'); due.type = 'date'; due.value = it.due || '';
			var price = el('input', 'ps-field'); price.type = 'number'; price.min = '0'; price.step = '0.01'; price.inputMode = 'decimal'; price.value = it.price || ''; price.placeholder = '0';
			var paidWrap = el('label', 'ps-check'); var paid = el('input'); paid.type = 'checkbox'; paid.checked = !!+it.paid; paidWrap.appendChild(paid); paidWrap.appendChild(el('span', null, 'Paid'));
			var contact = el('input', 'ps-field'); contact.type = 'text'; contact.maxLength = 120; contact.value = it.contact || ''; contact.placeholder = 'Discord name, email...';
			var notes = el('textarea', 'ps-field'); notes.rows = 3; notes.maxLength = 1000; notes.value = it.notes || ''; notes.placeholder = 'Details, links, reminders';
			var two0 = el('div', 'ps-form-two'); two0.appendChild(field('Client', client)); two0.appendChild(field('Type', type)); box.appendChild(two0);
			box.appendChild(field('What they want', title));
			var two = el('div', 'ps-form-two'); two.appendChild(field('Status', status)); two.appendChild(field('Due date', due)); box.appendChild(two);
			var priceRow = el('div', 'ps-cform-price'); priceRow.appendChild(price); priceRow.appendChild(paidWrap);
			var two2 = el('div', 'ps-form-two'); two2.appendChild(field('Price ($)', priceRow)); two2.appendChild(field('Contact (Discord, email)', contact)); box.appendChild(two2);
			var stepBoxes = [];
			var steps = el('div', 'ps-cform-steps');
			var cur = stepsOf(it);
			STEPS.forEach(function (name, i) {
				var w = el('label', 'ps-check'); var cb = el('input'); cb.type = 'checkbox'; cb.checked = !!cur[i];
				w.appendChild(cb); w.appendChild(el('span', null, name)); steps.appendChild(w); stepBoxes.push(cb);
			});
			var stepsRow = el('div', 'ps-form-row'); stepsRow.appendChild(el('span', 'ps-form-label', 'Progress')); stepsRow.appendChild(steps); box.appendChild(stepsRow);
			box.appendChild(field('Notes', notes));
			var bar = el('div', 'ps-modal-bar');
			var ok = el('button', 'ps-mini ps-mini--hot', 'Save'); ok.type = 'button';
			var no = el('button', 'ps-mini', 'Cancel'); no.type = 'button';
			var collect = function () {
				var next = copyOf(it);
				next.id = it.id || ''; next.client = client.value.trim(); next.title = title.value.trim(); next.type = type.value;
				next.status = status.value; next.due = due.value; next.price = price.value; next.paid = paid.checked ? 1 : 0;
				next.contact = contact.value.trim(); next.notes = notes.value; next.steps = stepBoxes.map(function (c) { return c.checked ? 1 : 0; });
				if (next.status !== 'done') { next.archived = 0; }
				return next;
			};
			ok.onclick = function () {
				if (!client.value.trim() && !title.value.trim()) { client.focus(); return; }
				var next = collect(); closeModal(); saveItem(next);
			};
			no.onclick = closeModal;
			bar.appendChild(ok); bar.appendChild(no);
			if (!isNew && it.status === 'done') {
				var arc = isArchived(it);
				var ab = el('button', 'ps-mini', arc ? 'Back to Done column' : 'Move to archive'); ab.type = 'button';
				ab.onclick = function () {
					var next = collect(); next.status = 'done'; next.archived = arc ? 0 : 1;
					if (arc) { next.restore = 1; }
					closeModal(); saveItem(next);
				};
				bar.appendChild(ab);
			}
			if (!isNew) {
				var del = el('button', 'ps-mini ps-mini--danger', 'Delete'); del.type = 'button';
				del.onclick = function () {
					if (window.confirm('Delete this commission for good?')) { closeModal(); busy = true; post('ps_commission_delete', { id: it.id }).then(apply).catch(function () { busy = false; render(); }); }
				};
				bar.appendChild(del);
			}
			box.appendChild(bar);
			modal.appendChild(box);
			modal.addEventListener('mousedown', function (e) { if (e.target === modal) { closeModal(); } });
			document.body.appendChild(modal);
			document.addEventListener('keydown', onKey);
			(isNew ? client : ok).focus();
		};

		var stepsBar = function (it) {
			var s = stepsOf(it);
			var done = s.filter(Boolean).length;
			if (!STEPS.length || (!done && it.status === 'new')) { return null; }
			var wrap = el('div', 'ps-bsteps');
			var segs = el('div', 'ps-bsteps-bar');
			s.forEach(function (v, i) { var g = el('i', v ? 'is-on' : null); g.title = STEPS[i]; segs.appendChild(g); });
			var next = -1; s.forEach(function (v, i) { if (!v && next === -1) { next = i; } });
			wrap.appendChild(segs);
			wrap.appendChild(el('span', 'ps-bsteps-t', next === -1 ? 'All steps done' : 'Next: ' + STEPS[next]));
			return wrap;
		};

		/* Quick buttons on each card (shown on hover, always on phones). */
		var nextStep = function (it) { var s = stepsOf(it); for (var i = 0; i < s.length; i++) { if (!s[i]) { return i; } } return -1; };
		var qbtn = function (label, cls, fn, tip) {
			var b = el('button', 'ps-bqa-b' + (cls ? ' ' + cls : ''), label); b.type = 'button';
			if (tip) { b.title = tip; }
			b.addEventListener('click', function (e) { e.stopPropagation(); fn(b); });
			b.addEventListener('keydown', function (e) { e.stopPropagation(); });
			return b;
		};
		/* Discord: the bot puts the ticket link in the notes and "Discord: @name" in contact. */
		var ticketLink = function (it) { var m = String(it.notes || '').match(/https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/channels\/\d+\/\d+(?:\/\d+)?/); return m ? m[0] : ''; };
		var discordName = function (it) { var m = String(it.contact || '').match(/discord\s*:?\s*@?([A-Za-z0-9_.]{2,32})/i); return m ? m[1] : ''; };
		var quickRow = function (it) {
			var row = el('div', 'ps-bqa');
			var fill = function () {
				row.textContent = '';
				row.appendChild(qbtn('Edit', 'is-hot', function () { openForm(it); }, 'Open all the details'));
				var ns = nextStep(it);
				if (it.status !== 'done' && STEPS.length && ns !== -1) {
					row.appendChild(qbtn('✓ ' + STEPS[ns], null, function () { var n = copyOf(it); var s = stepsOf(it); s[ns] = 1; n.steps = s; saveItem(n); }, 'Tick off "' + STEPS[ns] + '"'));
				}
				if (isUnpaid(it)) {
					row.appendChild(qbtn('Paid', null, function () { var n = copyOf(it); n.paid = 1; saveItem(n); }, 'Mark as paid'));
				}
				var tk = ticketLink(it);
				if (tk) {
					var a = el('a', 'ps-bqa-b ps-bqa-dc', 'Discord ↗'); a.href = tk; a.target = '_blank'; a.rel = 'noopener'; a.title = 'Open their ticket in Discord';
					a.addEventListener('click', function (e) { e.stopPropagation(); });
					a.addEventListener('keydown', function (e) { e.stopPropagation(); });
					row.appendChild(a);
				} else if (discordName(it)) {
					row.appendChild(qbtn('Copy @', 'ps-bqa-dc', function (b) {
						var n = discordName(it);
						var done = function () { b.textContent = 'Copied!'; setTimeout(function () { b.textContent = 'Copy @'; }, 1400); };
						if (navigator.clipboard) { navigator.clipboard.writeText(n).then(done, function () { window.prompt('Copy their Discord name:', n); }); } else { window.prompt('Copy their Discord name:', n); }
					}, 'Copy their Discord name (' + discordName(it) + ')'));
				}
				row.appendChild(qbtn('Move →', null, function () {
					row.textContent = '';
					row.classList.add('is-move');
					row.appendChild(el('span', 'ps-bqa-l', 'Move to'));
					COLS.forEach(function (c) {
						if (c.key === it.status) { return; }
						row.appendChild(qbtn(c.name, 'ps-bqa-to ps-bqa-to--' + c.key, function () { moveTo(it, c.key); }));
					});
					var x = qbtn('✕', 'ps-bqa-x', function () { row.classList.remove('is-move'); fill(); }, 'Never mind');
					row.appendChild(x);
					var first = row.querySelector('.ps-bqa-to'); if (first) { first.focus(); }
				}, 'Move to another column'));
			};
			fill();
			return row;
		};

		/* After a card moves, a small window asks only what that column needs. Skip = just move it. */
		var dropAsk = function (old, next) {
			var col = next.status, rows = [], title = '';
			var tickAll = null, paidBox = null, dueIn = null, waitIn = null;
			var check = function (label, on) { var w = el('label', 'ps-check'); var cb = el('input'); cb.type = 'checkbox'; cb.checked = !!on; w.appendChild(cb); w.appendChild(el('span', null, label)); rows.push(w); return cb; };
			if (col === 'done') {
				title = 'Moved to Done 🎉';
				if (STEPS.length && nextStep(next) !== -1) { tickAll = check('Tick off all progress steps', true); }
				if (isUnpaid(next)) { paidBox = check('They’ve paid (' + money(next.price) + ')', false); }
			} else if (col === 'waiting') {
				title = 'Moved to Waiting on client';
				waitIn = el('textarea', 'ps-field'); waitIn.rows = 2; waitIn.maxLength = 200; waitIn.placeholder = 'e.g. Their feedback on the colours';
				rows.push(field('What are you waiting on? (optional)', waitIn));
			} else if (col === 'active' && !next.due) {
				title = 'Moved to In progress';
				dueIn = el('input', 'ps-field'); dueIn.type = 'date';
				rows.push(field('When is it due? (optional)', dueIn));
			}
			if (!rows.length) { saveItem(next); return; }
			/* Show the card in its new column straight away, behind the window. */
			var before = items;
			items = items.map(function (i) { return i.id === next.id ? next : i; });
			render();
			closeModal();
			lastFocus = document.activeElement;
			modal = el('div', 'ps-modal');
			var box = el('div', 'ps-modal-box ps-dropask');
			box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
			box.appendChild(el('h3', 'ps-modal-title', title));
			box.appendChild(el('div', 'ps-cform-by', [bigName(next), smallText(next), hasPrice(next) ? money(next.price) : ''].filter(Boolean).join(' · ')));
			rows.forEach(function (r) { box.appendChild(r); });
			var bar = el('div', 'ps-modal-bar');
			var ok = el('button', 'ps-mini ps-mini--hot', 'Save'); ok.type = 'button';
			var skip = el('button', 'ps-mini', 'Skip'); skip.type = 'button'; skip.title = 'Just move it, change nothing else';
			var undo = el('button', 'ps-mini ps-mini--ghost', 'Undo move'); undo.type = 'button';
			var finish = function (n) { modal && document.body.removeChild(modal); modal = null; document.removeEventListener('keydown', onKey); saveItem(n); };
			ok.onclick = function () {
				var n = copyOf(next);
				if (tickAll && tickAll.checked) { n.steps = STEPS.map(function () { return 1; }); }
				if (paidBox && paidBox.checked) { n.paid = 1; }
				if (dueIn && dueIn.value) { n.due = dueIn.value; }
				if (waitIn && waitIn.value.trim()) {
					var line = 'Waiting (' + niceDate(today()) + '): ' + waitIn.value.trim();
					n.notes = (n.notes ? n.notes.replace(/\s+$/, '') + '\n' : '') + line;
				}
				finish(n);
			};
			skip.onclick = function () { finish(next); };
			var cancel = function () { if (!modal) { return; } document.body.removeChild(modal); modal = null; document.removeEventListener('keydown', onKey); items = before; render(); };
			undo.onclick = cancel;
			onKeyAsk = function (e) { if (e.key === 'Escape') { cancel(); } else if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); ok.click(); } };
			bar.appendChild(ok); bar.appendChild(skip); bar.appendChild(undo);
			box.appendChild(bar);
			modal.appendChild(box);
			modal.addEventListener('mousedown', function (e) { if (e.target === modal) { cancel(); } });
			document.body.appendChild(modal);
			document.addEventListener('keydown', onKey);
			(waitIn || dueIn || ok).focus();
		};
		var onKeyAsk = null;
		var moveTo = function (it, key) {
			if (!it || it.status === key) { return; }
			var n = copyOf(it); n.status = key; n.archived = 0;
			dropAsk(it, n);
		};

		/* Drag and drop that works with a mouse and with a finger (hold, then drag). */
		var drag = null, justDragged = false;
		var colAt = function (x, y) { var t = document.elementFromPoint(x, y); return t && t.closest ? t.closest('.ps-bcol') : null; };
		var setOver = function (col) {
			if (drag.over === col) { return; }
			if (drag.over) { drag.over.classList.remove('is-over'); if (drag.slot.parentNode) { drag.slot.parentNode.removeChild(drag.slot); } }
			drag.over = col;
			if (col && col.getAttribute('data-col') !== drag.it.status) {
				col.classList.add('is-over');
				var name = (COLS.filter(function (c) { return c.key === col.getAttribute('data-col'); })[0] || {}).name || '';
				drag.slot.textContent = 'Drop here: ' + name;
				var body = col.querySelector('.ps-bcol-body'); if (body) { body.insertBefore(drag.slot, body.firstChild); }
			}
		};
		var dragMove = function (x, y) {
			drag.ghost.style.transform = 'translate(' + (x - drag.dx) + 'px,' + (y - drag.dy) + 'px) rotate(2.5deg)';
			setOver(colAt(x, y));
			var edge = 70, h = window.innerHeight;
			drag.scroll = y < edge ? -Math.ceil((edge - y) / 6) : (y > h - edge ? Math.ceil((y - (h - edge)) / 6) : 0);
		};
		var autoScroll = function () {
			if (!drag || !drag.on) { return; }
			if (drag.scroll) { window.scrollBy(0, drag.scroll); setOver(colAt(drag.x, drag.y)); }
			requestAnimationFrame(autoScroll);
		};
		var startDrag = function () {
			var r = drag.card.getBoundingClientRect();
			drag.on = true; busy = true;
			drag.dx = drag.x - r.left; drag.dy = drag.y - r.top;
			var g = drag.card.cloneNode(true);
			g.className += ' ps-bghost'; g.style.width = r.width + 'px';
			document.body.appendChild(g); drag.ghost = g;
			drag.slot = el('div', 'ps-bslot');
			drag.card.classList.add('is-drag');
			document.documentElement.classList.add('ps-dragging');
			if (navigator.vibrate && drag.touch) { try { navigator.vibrate(12); } catch (e) {} }
			dragMove(drag.x, drag.y);
			requestAnimationFrame(autoScroll);
		};
		var endDrag = function (drop) {
			if (!drag) { return; }
			var d = drag; drag = null;
			clearTimeout(d.timer);
			document.removeEventListener('pointermove', onPMove);
			document.removeEventListener('pointerup', onPUp);
			document.removeEventListener('pointercancel', onPCancel);
			if (!d.on) { return; }
			justDragged = true; setTimeout(function () { justDragged = false; }, 50);
			busy = false;
			document.documentElement.classList.remove('ps-dragging');
			if (d.ghost.parentNode) { d.ghost.parentNode.removeChild(d.ghost); }
			if (d.slot.parentNode) { d.slot.parentNode.removeChild(d.slot); }
			if (d.over) { d.over.classList.remove('is-over'); }
			d.card.classList.remove('is-drag');
			var key = drop && d.over ? d.over.getAttribute('data-col') : null;
			if (key && key !== d.it.status) { moveTo(d.it, key); }
		};
		var onPMove = function (e) {
			if (!drag) { return; }
			drag.x = e.clientX; drag.y = e.clientY;
			if (!drag.on) {
				var far = Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy);
				if (drag.touch) { if (far > 10) { endDrag(false); } return; } /* finger moved before the hold: it's a scroll */
				if (far > 6) { startDrag(); }
				return;
			}
			e.preventDefault();
			dragMove(e.clientX, e.clientY);
		};
		var onPUp = function () { endDrag(true); };
		var onPCancel = function () { endDrag(false); };
		var stopTouchScroll = function (e) { if (drag && drag.on) { e.preventDefault(); } };
		var onKeyDrag = function (e) { if (e.key === 'Escape' && drag && drag.on) { if (drag.over) { drag.over.classList.remove('is-over'); } drag.over = null; endDrag(false); } };
		document.addEventListener('keydown', onKeyDrag);
		/* Must be in place before a finger touches down, or the phone scrolls instead of dragging. */
		bd.addEventListener('touchmove', stopTouchScroll, { passive: false });
		var armDrag = function (card, it, e) {
			if (modal || drag || (e.button && e.button !== 0)) { return; }
			if (e.target.closest && e.target.closest('button, a, input, select, textarea')) { return; }
			var touch = e.pointerType === 'touch' || e.pointerType === 'pen';
			drag = { card: card, it: it, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, on: false, touch: touch, over: null, scroll: 0 };
			document.addEventListener('pointermove', onPMove);
			document.addEventListener('pointerup', onPUp);
			document.addEventListener('pointercancel', onPCancel);
			if (touch) { drag.timer = setTimeout(function () { if (drag && !drag.on) { startDrag(); } }, 350); }
		};

		var cardFor = function (it) {
			var late = isLate(it), soon = isSoon(it), done = it.status === 'done';
			var card = el('div', 'ps-bcard' + (late ? ' is-late' : soon ? ' is-soon' : '') + (done ? ' is-done' : ''));
			card.setAttribute('data-id', it.id);
			card.tabIndex = 0; card.setAttribute('role', 'button'); card.setAttribute('aria-label', 'Open ' + bigName(it));
			card.addEventListener('pointerdown', function (e) { armDrag(card, it, e); });
			card.addEventListener('contextmenu', function (e) { if (drag) { e.preventDefault(); } });
			card.addEventListener('click', function () { if (!justDragged) { openForm(it); } });
			card.addEventListener('keydown', function (e) { if (e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openForm(it); } });
			card.appendChild(el('span', 'ps-bgrip', '⋮⋮')).setAttribute('aria-hidden', 'true');
			var head = el('div', 'ps-bcard-head');
			head.appendChild(el('div', 'ps-bcard-title', bigName(it)));
			if (done) {
				if (hasPrice(it)) { head.appendChild(el('span', 'ps-bcard-money', money(it.price))); }
			} else if (it.type) {
				head.appendChild(el('span', 'ps-btype', it.type));
			}
			card.appendChild(head);
			if (done) {
				var bits = [];
				if (smallText(it)) { bits.push(smallText(it)); } else if (it.type && it.client) { bits.push(it.type); }
				if (it.done_at || it.at) { bits.push('Done ' + stampDate(it.done_at || it.at)); }
				if (isUnpaid(it)) { bits.push('Unpaid'); }
				if (bits.length) { card.appendChild(el('div', 'ps-bcard-what', bits.join(' · '))); }
				card.appendChild(quickRow(it));
				return card;
			}
			if (smallText(it)) { card.appendChild(el('div', 'ps-bcard-what', smallText(it))); }
			var meta = el('div', 'ps-bcard-meta');
			if (it.due) { meta.appendChild(el('span', 'ps-pill' + (late ? ' is-late' : soon ? ' is-soon' : ''), dueText(it))); }
			if (hasPrice(it)) {
				meta.appendChild(el('span', 'ps-pill ' + (+it.paid ? 'is-paid' : 'is-unpaid'), +it.paid ? 'Paid' : 'Unpaid'));
				meta.appendChild(el('span', 'ps-bcard-money', money(it.price)));
			}
			if (meta.childNodes.length) { card.appendChild(meta); }
			var sb = stepsBar(it); if (sb) { card.appendChild(sb); }
			card.appendChild(quickRow(it));
			return card;
		};

		/* Summary row and controls are built once so typing in search keeps its place. */
		bd.textContent = '';
		var top = el('div', 'ps-board-top');
		var stats = el('div', 'ps-cstrip');
		var tools = el('div', 'ps-ctools');
		var chips = el('div', 'ps-cchips');
		[['all', 'All'], ['late', 'Overdue'], ['unpaid', 'Unpaid']].forEach(function (f) {
			var b = el('button', 'ps-cchip' + (f[0] === filter ? ' is-on' : ''), f[1]); b.type = 'button'; b.setAttribute('data-f', f[0]);
			b.setAttribute('aria-pressed', f[0] === filter ? 'true' : 'false');
			b.onclick = function () {
				filter = f[0];
				Array.prototype.forEach.call(chips.children, function (c) { var on = c.getAttribute('data-f') === filter; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', on ? 'true' : 'false'); });
				renderBoard();
			};
			chips.appendChild(b);
		});
		var search = el('input', 'ps-field ps-csearch'); search.type = 'search'; search.placeholder = 'Search client or job…'; search.setAttribute('aria-label', 'Search commissions');
		search.addEventListener('input', function () { query = search.value.trim().toLowerCase(); renderBoard(); });
		var add = el('button', 'ps-mini ps-mini--hot', '+ New commission'); add.type = 'button'; add.onclick = function () { openForm(null); };
		tools.appendChild(chips); tools.appendChild(search); tools.appendChild(add);
		top.appendChild(stats); top.appendChild(tools);
		bd.appendChild(top);
		var boardHost = el('div', 'ps-board-host');
		bd.appendChild(boardHost);

		var stat = function (n, label, hot) { var s = el('div', 'ps-cstat' + (hot ? ' is-hot' : '')); s.appendChild(el('b', null, String(n))); s.appendChild(el('span', null, label)); return s; };
		var renderStats = function () {
			stats.textContent = '';
			var open = items.filter(isOpen);
			var late = open.filter(isLate).length;
			var soon = open.filter(isSoon).length;
			var owed = items.filter(function (i) { return isUnpaid(i); }).reduce(function (a, i) { return a + (parseFloat(i.price) || 0); }, 0);
			var now = new Date(); var monthKey = now.getFullYear() + '-' + now.getMonth();
			var earned = items.filter(function (i) {
				if (i.status !== 'done') { return false; }
				var t = i.done_at || i.at; if (!t) { return false; }
				var d = new Date(t * 1000); return (d.getFullYear() + '-' + d.getMonth()) === monthKey;
			}).reduce(function (a, i) { return a + (parseFloat(i.price) || 0); }, 0);
			stats.appendChild(stat(open.length, 'open'));
			stats.appendChild(stat(late, 'overdue', late > 0));
			var waiting = items.filter(function (i) { return i.status === 'waiting'; }).length;
			var doneMonth = items.filter(function (i) {
				if (i.status !== 'done') { return false; }
				var t = i.done_at || i.at; if (!t) { return false; }
				var d = new Date(t * 1000); return (d.getFullYear() + '-' + d.getMonth()) === monthKey;
			}).length;
			var monthName = now.toLocaleDateString(undefined, { month: 'long' });
			stats.appendChild(stat(soon, 'due in 2 days'));
			stats.appendChild(stat(waiting, 'waiting on client'));
			stats.appendChild(stat(money(owed), 'still to be paid'));
			stats.appendChild(stat(money(earned), 'earned in ' + monthName));
			stats.appendChild(stat(doneMonth, 'finished in ' + monthName));
		};

		var renderBoard = function () {
			boardHost.textContent = '';
			var grid = el('div', 'ps-board');
			var filtering = filter !== 'all' || !!query;
			COLS.forEach(function (c) {
				var col = el('div', 'ps-bcol ps-bcol--' + c.key); col.setAttribute('data-col', c.key);
				var head = el('div', 'ps-bcol-head');
				var all = items.filter(function (i) { return i.status === c.key && !isArchived(i); });
				var list = all.filter(matches).sort(function (a, b) {
					if (c.key === 'done') { return (b.done_at || b.at || 0) - (a.done_at || a.at || 0); }
					if (a.due && b.due && a.due !== b.due) { return a.due < b.due ? -1 : 1; }
					if (a.due && !b.due) { return -1; }
					if (!a.due && b.due) { return 1; }
					return (a.created || 0) - (b.created || 0);
				});
				head.appendChild(el('i', 'ps-bcol-dot'));
				head.appendChild(el('span', 'ps-bcol-name', c.name));
				head.appendChild(el('span', 'ps-bcol-n', filtering && list.length !== all.length ? list.length + ' of ' + all.length : String(all.length)));
				if (c.key === 'done' && all.length) {
					var clr = el('button', 'ps-mini', 'Archive all'); clr.type = 'button'; clr.title = 'Move every finished commission to the archive';
					clr.onclick = function () { if (window.confirm('Move all finished commissions to the archive? You can still open them there.')) { busy = true; post('ps_commission_clear_done').then(apply).catch(function () { busy = false; render(); }); } };
					head.appendChild(clr);
				}
				col.appendChild(head);
				var body = el('div', 'ps-bcol-body');
				list.forEach(function (it) { body.appendChild(cardFor(it)); });
				if (!list.length) {
					var msg = filtering && all.length ? 'Nothing matches' : (!items.length && c.key === 'new' ? 'Add the first commission with the button above.' : (c.key === 'waiting' ? 'Nothing waiting on a client' : 'Nothing here'));
					body.appendChild(el('div', 'ps-bcol-empty', msg));
				}
				if (c.key === 'done') { body.appendChild(el('div', 'ps-bcol-foot', 'Finished work moves to the archive after 30 days.')); }
				col.appendChild(body);
				grid.appendChild(col);
			});
			boardHost.appendChild(grid);

			/* Archive: finished work, newest first. */
			var arch = items.filter(isArchived).filter(matches).sort(function (a, b) { return (b.done_at || b.at || 0) - (a.done_at || a.at || 0); });
			var total = items.filter(isArchived).length;
			var aw = el('div', 'ps-carchive');
			var tog = el('button', 'ps-carchive-tog', (showArchive ? '▾ ' : '▸ ') + 'Archive (' + total + ')'); tog.type = 'button';
			tog.setAttribute('aria-expanded', showArchive ? 'true' : 'false');
			tog.onclick = function () { showArchive = !showArchive; renderBoard(); };
			aw.appendChild(tog);
			if (showArchive) {
				var rows = el('div', 'ps-carchive-rows');
				if (!arch.length) { rows.appendChild(el('div', 'ps-bcol-empty', total ? 'Nothing matches' : 'Nothing archived yet. Finished work lands here.')); }
				arch.forEach(function (it) {
					var r = el('button', 'ps-carchive-row'); r.type = 'button';
					r.appendChild(el('span', 'ps-carchive-who', bigName(it)));
					r.appendChild(el('span', 'ps-carchive-what', [it.type, smallText(it)].filter(Boolean).join(' · ')));
					r.appendChild(el('span', 'ps-carchive-when', (it.done_at || it.at) ? 'Done ' + stampDate(it.done_at || it.at) : ''));
					var p = el('span', 'ps-carchive-money' + (isUnpaid(it) ? ' is-unpaid' : ''), hasPrice(it) ? money(it.price) + (isUnpaid(it) ? ' unpaid' : '') : '');
					r.appendChild(p);
					r.onclick = function () { openForm(it); };
					rows.appendChild(r);
				});
				aw.appendChild(rows);
			}
			boardHost.appendChild(aw);
		};
		/* Insights: a few numbers and small charts about past work (all from the board's own list). */
		var insightsHost = el('section', 'ps-insights'); insightsHost.setAttribute('aria-label', 'Commission stats');
		bd.appendChild(insightsHost);
		var tip = null;
		var showTip = function (node, text) {
			if (!tip) { tip = el('div', 'ps-ins-tip'); document.body.appendChild(tip); }
			tip.textContent = text; tip.style.display = 'block';
			var r = node.getBoundingClientRect();
			var tw = tip.offsetWidth;
			tip.style.left = Math.max(8, Math.min(window.innerWidth - tw - 8, r.left + r.width / 2 - tw / 2)) + 'px';
			tip.style.top = (r.top - tip.offsetHeight - 8) + 'px';
		};
		var hideTip = function () { if (tip) { tip.style.display = 'none'; } };
		var hoverTip = function (node, text) {
			node.tabIndex = 0; node.setAttribute('aria-label', text);
			node.addEventListener('mouseenter', function () { showTip(node, text); });
			node.addEventListener('focus', function () { showTip(node, text); });
			node.addEventListener('mouseleave', hideTip); node.addEventListener('blur', hideTip);
		};
		/* CYT coins log */
		var coins = { list: [], rate: 7.33 };
		try { var cj = JSON.parse(bd.getAttribute('data-ps-coins') || 'null'); if (cj && cj.list) { coins = cj; } } catch (e) {}
		var nfmt = function (n) { return Math.round(n).toLocaleString(); };
		var coinUsd = function (n) { return money(Math.round(n / 1000 * (parseFloat(coins.rate) || 0) * 100) / 100); };
		var weekStart = function (d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); var wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); return x; };
		var applyCoins = function (res) {
			if (res && res.success) { coins = res.data; renderInsights(); return true; }
			window.alert((res && typeof res.data === 'string') ? res.data : 'Could not save. Try again.'); return false;
		};
		var smallModal = function (title, build) {
			closeModal();
			lastFocus = document.activeElement;
			modal = el('div', 'ps-modal');
			var box = el('div', 'ps-modal-box ps-coinbox');
			box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
			box.appendChild(el('h3', 'ps-modal-title', title));
			build(box);
			modal.appendChild(box);
			modal.addEventListener('mousedown', function (e) { if (e.target === modal) { closeModal(); } });
			document.body.appendChild(modal);
			document.addEventListener('keydown', onKey);
			var f = box.querySelector('input'); if (f) { f.focus(); }
		};
		var logCoins = function (entry) {
			smallModal(entry ? 'Edit coins entry' : 'Log CYT coins', function (box) {
				var amt = el('input', 'ps-field'); amt.type = 'number'; amt.min = '1'; amt.step = '1'; amt.inputMode = 'numeric'; amt.placeholder = 'e.g. 2500'; amt.value = entry ? entry.coins : '';
				var date = el('input', 'ps-field'); date.type = 'date'; date.value = entry ? entry.date : today();
				var note = el('input', 'ps-field'); note.type = 'text'; note.maxLength = 120; note.placeholder = 'e.g. Weekly pay, bonus'; note.value = entry ? (entry.note || '') : '';
				var est = el('div', 'ps-cform-by', '');
				var upd = function () { var n = parseInt(amt.value, 10) || 0; est.textContent = n ? '≈ ' + coinUsd(n) + ' at store prices' : ''; };
				amt.addEventListener('input', upd); upd();
				var two = el('div', 'ps-form-two'); two.appendChild(field('Coins', amt)); two.appendChild(field('Date received', date)); box.appendChild(two);
				box.appendChild(est);
				box.appendChild(field('Note (optional)', note));
				var bar = el('div', 'ps-modal-bar');
				var ok = el('button', 'ps-mini ps-mini--hot', 'Save'); ok.type = 'button';
				var no = el('button', 'ps-mini', 'Cancel'); no.type = 'button'; no.onclick = closeModal;
				ok.onclick = function () {
					if (!(parseInt(amt.value, 10) > 0)) { amt.focus(); return; }
					ok.disabled = true;
					post('ps_coins_save', { id: entry ? entry.id : '', coins: amt.value, date: date.value, note: note.value }).then(function (res) { if (applyCoins(res)) { closeModal(); } else { ok.disabled = false; } }).catch(function () { ok.disabled = false; window.alert('Could not save. Check your connection.'); });
				};
				box.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } });
				bar.appendChild(ok); bar.appendChild(no);
				if (entry) {
					var del = el('button', 'ps-mini ps-mini--danger', 'Delete'); del.type = 'button';
					del.onclick = function () { if (window.confirm('Delete this coins entry?')) { post('ps_coins_delete', { id: entry.id }).then(function (res) { if (applyCoins(res)) { closeModal(); } }); } };
					bar.appendChild(del);
				}
				box.appendChild(bar);
			});
		};
		var allCoins = function () {
			smallModal('All coin entries', function (box) {
				var list = coins.list.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.at || 0) - (a.at || 0); });
				var wrap = el('div', 'ps-coinlist');
				if (!list.length) { wrap.appendChild(el('div', 'ps-ins-empty', 'Nothing logged yet.')); }
				list.forEach(function (e) {
					var r = el('button', 'ps-coinrow'); r.type = 'button';
					r.appendChild(el('span', 'ps-coinrow-d', niceDate(e.date)));
					r.appendChild(el('span', 'ps-coinrow-n', e.note || ''));
					r.appendChild(el('b', null, nfmt(e.coins)));
					r.onclick = function () { logCoins(e); };
					wrap.appendChild(r);
				});
				box.appendChild(wrap);
				var rate = el('input', 'ps-field'); rate.type = 'number'; rate.min = '0.01'; rate.step = '0.01'; rate.value = coins.rate;
				var rr = el('div', 'ps-cform-price'); rr.appendChild(rate);
				var rs = el('button', 'ps-mini', 'Save rate'); rs.type = 'button';
				rs.onclick = function () { post('ps_coins_rate', { rate: rate.value }).then(function (res) { if (applyCoins(res)) { allCoins(); } }); };
				rr.appendChild(rs);
				box.appendChild(field('Dollars per 1,000 coins (for the estimate)', rr));
				var bar = el('div', 'ps-modal-bar');
				var add = el('button', 'ps-mini ps-mini--hot', '+ Log coins'); add.type = 'button'; add.onclick = function () { logCoins(null); };
				var cl = el('button', 'ps-mini', 'Close'); cl.type = 'button'; cl.onclick = closeModal;
				bar.appendChild(add); bar.appendChild(cl); box.appendChild(bar);
			});
		};
		var coinRange = 'week';
		try { coinRange = window.localStorage.getItem('psCoinRange') || 'week'; } catch (e) {}
		var coinsCard = function () {
			var card = el('div', 'ps-ins-card ps-coins');
			var h = el('div', 'ps-coins-head');
			var t = el('h4', null, 'CYT coins'); h.appendChild(t);
			var acts = el('div', 'ps-coins-acts');
			var seeAll = el('button', 'ps-mini', 'All entries'); seeAll.type = 'button'; seeAll.onclick = allCoins;
			var add = el('button', 'ps-mini ps-mini--hot', '+ Log coins'); add.type = 'button'; add.onclick = function () { logCoins(null); };
			var seg = el('div', 'ps-cchips ps-coins-range'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Chart range');
			[['week', 'Week'], ['month', 'Month'], ['year', 'Year']].forEach(function (r) {
				var b = el('button', 'ps-cchip' + (coinRange === r[0] ? ' is-on' : ''), r[1]); b.type = 'button';
				b.setAttribute('aria-pressed', coinRange === r[0] ? 'true' : 'false');
				b.onclick = function () { coinRange = r[0]; try { window.localStorage.setItem('psCoinRange', coinRange); } catch (e) {} renderInsights(); };
				seg.appendChild(b);
			});
			acts.appendChild(seg); acts.appendChild(seeAll); acts.appendChild(add); h.appendChild(acts);
			card.appendChild(h);
			var now = new Date(), thisWeek = weekStart(now), monthKey = now.getFullYear() + '-' + now.getMonth();
			var weeks = [];
			for (var w = 7; w >= 0; w--) { var s0 = new Date(thisWeek); s0.setDate(s0.getDate() - w * 7); weeks.push({ key: ymd(s0), total: 0, n: 0, short: s0.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) }); weeks[weeks.length - 1].long = 'Week of ' + weeks[weeks.length - 1].short; }
			weeks[weeks.length - 1].short = 'This wk';
			var mons = [];
			for (var mi = 11; mi >= 0; mi--) { var m0 = new Date(now.getFullYear(), now.getMonth() - mi, 1); mons.push({ key: m0.getFullYear() + '-' + m0.getMonth(), total: 0, n: 0, short: m0.toLocaleDateString(undefined, { month: 'short' }) + (m0.getMonth() === 0 ? ' ’' + String(m0.getFullYear()).slice(2) : ''), long: m0.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) }); }
			var firstYear = now.getFullYear();
			coins.list.forEach(function (e) { var y = toDate(e.date).getFullYear(); if (y < firstYear) { firstYear = y; } });
			firstYear = Math.max(firstYear, now.getFullYear() - 7);
			var years = [];
			for (var yi = Math.min(firstYear, now.getFullYear() - 2); yi <= now.getFullYear(); yi++) { years.push({ key: String(yi), total: 0, n: 0, short: String(yi), long: String(yi) }); }
			var total = 0, month = 0, week = 0;
			coins.list.forEach(function (e) {
				var c = parseInt(e.coins, 10) || 0; total += c;
				var d = toDate(e.date);
				var mk = d.getFullYear() + '-' + d.getMonth();
				if (mk === monthKey) { month += c; }
				var wk = ymd(weekStart(d));
				weeks.forEach(function (x) { if (x.key === wk) { x.total += c; x.n++; } });
				mons.forEach(function (x) { if (x.key === mk) { x.total += c; x.n++; } });
				years.forEach(function (x) { if (x.key === String(d.getFullYear())) { x.total += c; x.n++; } });
			});
			week = weeks[weeks.length - 1].total;
			var body = el('div', 'ps-coins-body');
			var tiles = el('div', 'ps-coins-tiles');
			var tl = function (big, label) { var x = el('div', 'ps-coins-tile'); x.appendChild(el('b', null, big)); x.appendChild(el('span', null, label)); tiles.appendChild(x); };
			tl(nfmt(week), 'this week');
			tl(nfmt(month), 'in ' + now.toLocaleDateString(undefined, { month: 'long' }));
			tl(nfmt(total), 'all time');
			tl('≈ ' + coinUsd(total), 'worth at store prices');
			body.appendChild(tiles);
			var buckets = coinRange === 'month' ? mons : coinRange === 'year' ? years : weeks;
			var maxW = Math.max.apply(null, buckets.map(function (x) { return x.total; }).concat([1]));
			var chart = el('div', 'ps-ins-cols ps-coins-cols');
			chart.style.gridTemplateColumns = 'repeat(' + buckets.length + ', minmax(0, 1fr))';
			var short = function (n) { return n >= 1000000 ? (Math.round(n / 100000) / 10) + 'm' : n >= 10000 ? Math.round(n / 1000) + 'k' : nfmt(n); };
			buckets.forEach(function (x, i) {
				var c = el('div', 'ps-ins-col' + (i === buckets.length - 1 ? ' is-now' : ''));
				c.appendChild(el('span', 'ps-ins-val', x.total ? short(x.total) : ''));
				var tr = el('div', 'ps-ins-track'); var bb = el('i', 'ps-ins-bar ps-coin-bar'); bb.style.height = (x.total ? Math.max(4, x.total / maxW * 100) : 0) + '%'; tr.appendChild(bb); c.appendChild(tr);
				c.appendChild(el('span', 'ps-ins-lab', x.short));
				hoverTip(c, x.long + ': ' + nfmt(x.total) + ' coins' + (x.total ? ' (≈ ' + coinUsd(x.total) + ')' : '') + (x.n ? ' · ' + x.n + (x.n === 1 ? ' payment' : ' payments') : ''));
				chart.appendChild(c);
			});
			body.appendChild(chart);
			card.appendChild(body);
			if (!coins.list.length) { card.appendChild(el('div', 'ps-coins-hint', 'Log the coins CYT pays you each week and they’ll add up here.')); }
			return card;
		};
		var renderInsights = function () {
			insightsHost.textContent = '';
			var head = el('div', 'ps-ins-head');
			head.appendChild(el('h3', 'ps-ins-title', 'Stats'));
			head.appendChild(el('span', 'ps-ins-sub', 'From everything on the board, archive included'));
			insightsHost.appendChild(head);
			var done = items.filter(function (i) { return i.status === 'done'; });
			var dayMs = 86400;
			/* Headline numbers */
			var spans = done.filter(function (i) { return i.created && (i.done_at || i.at); }).map(function (i) { return Math.max(0, ((i.done_at || i.at) - i.created) / dayMs); });
			var avgDays = spans.length ? spans.reduce(function (a, b) { return a + b; }, 0) / spans.length : null;
			var withDue = done.filter(function (i) { return i.due && (i.done_at || i.at); });
			var onTime = withDue.filter(function (i) { return ymd(new Date((i.done_at || i.at) * 1000)) <= i.due; }).length;
			var priced = done.filter(hasPrice);
			var avgPrice = priced.length ? priced.reduce(function (a, i) { return a + parseFloat(i.price); }, 0) / priced.length : null;
			var byClient = {};
			items.forEach(function (i) { var k = (i.client || '').trim(); if (!k) { return; } var key = k.toLowerCase(); byClient[key] = byClient[key] || { name: k, n: 0, total: 0 }; byClient[key].n++; byClient[key].total += hasPrice(i) ? parseFloat(i.price) : 0; });
			var clients = Object.keys(byClient).map(function (k) { return byClient[k]; });
			var repeat = clients.filter(function (c) { return c.n > 1; }).length;
			var tiles = el('div', 'ps-ins-tiles');
			var tile = function (big, label, note) { var t = el('div', 'ps-ins-tile'); t.appendChild(el('b', null, big)); t.appendChild(el('span', null, label)); if (note) { t.appendChild(el('small', null, note)); } tiles.appendChild(t); };
			tile(avgDays === null ? '–' : (avgDays < 1 ? '< 1' : String(Math.round(avgDays))) + (avgDays !== null && avgDays >= 1.5 ? ' days' : avgDays === null ? '' : ' day'), 'average time to finish', spans.length ? 'from ' + spans.length + ' finished' : 'nothing finished yet');
			tile(withDue.length ? Math.round(onTime / withDue.length * 100) + '%' : '–', 'finished on time', withDue.length ? onTime + ' of ' + withDue.length + ' with a due date' : 'needs due dates');
			tile(avgPrice === null ? '–' : money(avgPrice), 'average price', priced.length ? 'across ' + priced.length + ' paid jobs' : '');
			tile(clients.length ? repeat + ' of ' + clients.length : '–', 'clients came back', clients.length ? 'ordered more than once' : '');
			insightsHost.appendChild(tiles);

			var row = el('div', 'ps-ins-row');
			/* Earned per month, last 6 months */
			var cardE = el('div', 'ps-ins-card ps-ins-card--wide');
			cardE.appendChild(el('h4', null, 'Earned per month'));
			var now = new Date(), months = [];
			for (var m = 5; m >= 0; m--) { var d0 = new Date(now.getFullYear(), now.getMonth() - m, 1); months.push({ key: d0.getFullYear() + '-' + d0.getMonth(), label: d0.toLocaleDateString(undefined, { month: 'short' }), long: d0.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), total: 0, n: 0 }); }
			done.forEach(function (i) { var t = i.done_at || i.at; if (!t) { return; } var d = new Date(t * 1000); var k = d.getFullYear() + '-' + d.getMonth(); months.forEach(function (mo) { if (mo.key === k) { mo.n++; mo.total += hasPrice(i) ? parseFloat(i.price) : 0; } }); });
			var maxT = Math.max.apply(null, months.map(function (mo) { return mo.total; }).concat([1]));
			var chart = el('div', 'ps-ins-cols');
			months.forEach(function (mo, idx) {
				var c = el('div', 'ps-ins-col' + (idx === months.length - 1 ? ' is-now' : ''));
				c.appendChild(el('span', 'ps-ins-val', mo.total ? money(mo.total) : ''));
				var track = el('div', 'ps-ins-track');
				var bar = el('i', 'ps-ins-bar'); bar.style.height = (mo.total ? Math.max(4, mo.total / maxT * 100) : 0) + '%';
				track.appendChild(bar); c.appendChild(track);
				c.appendChild(el('span', 'ps-ins-lab', mo.label));
				hoverTip(c, mo.long + ': ' + money(mo.total) + ' from ' + mo.n + ' finished');
				chart.appendChild(c);
			});
			cardE.appendChild(chart);
			row.appendChild(cardE);
			/* Horizontal bar list helper */
			var barList = function (title, rows, fmt, empty) {
				var card = el('div', 'ps-ins-card');
				card.appendChild(el('h4', null, title));
				if (!rows.length) { card.appendChild(el('div', 'ps-ins-empty', empty)); return card; }
				var max = Math.max.apply(null, rows.map(function (r) { return r.v; }).concat([1]));
				rows.forEach(function (r) {
					var line = el('div', 'ps-ins-hbar');
					var top = el('div', 'ps-ins-hbar-top'); top.appendChild(el('span', null, r.name)); top.appendChild(el('b', null, fmt(r)));
					var tr = el('div', 'ps-ins-htrack'); var f = el('i'); f.style.width = Math.max(3, r.v / max * 100) + '%'; tr.appendChild(f);
					line.appendChild(top); line.appendChild(tr);
					hoverTip(line, r.tip);
					card.appendChild(line);
				});
				return card;
			};
			var byType = {};
			items.forEach(function (i) { var k = i.type || 'Other'; byType[k] = byType[k] || { name: k, v: 0, total: 0 }; byType[k].v++; byType[k].total += hasPrice(i) ? parseFloat(i.price) : 0; });
			var types = Object.keys(byType).map(function (k) { var t = byType[k]; t.tip = t.name + ': ' + t.v + ' commission' + (t.v === 1 ? '' : 's') + ', ' + money(t.total) + ' total'; return t; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 5);
			row.appendChild(barList('Most asked for', types, function (r) { return String(r.v); }, 'No commissions yet'));
			var top = clients.filter(function (c) { return c.total > 0; }).sort(function (a, b) { return b.total - a.total; }).slice(0, 5).map(function (c) { return { name: c.name, v: c.total, n: c.n, tip: c.name + ': ' + money(c.total) + ' over ' + c.n + ' commission' + (c.n === 1 ? '' : 's') }; });
			row.appendChild(barList('Top clients', top, function (r) { return money(r.v); }, 'No paid work yet'));
			insightsHost.appendChild(row);
			/* CYT coins: weekly server-currency pay, logged by hand (kept apart from commission money). */
			insightsHost.appendChild(coinsCard());
		};
		var render = function () { renderStats(); renderBoard(); renderInsights(); };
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
			post('ps_save_notes', { text: val }).then(function (res) {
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
		var EVN = [['commission', 'Commission changes'], ['due', 'Due-date reminders (9am)'], ['posts', 'New published posts'], ['activity', 'Logins and site edits'], ['sales', 'Pack shop sales']];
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
			var ibox = el('div', 'ps-dc-portfolio');
			ibox.appendChild(el('h4', 'ps-dc-sub', 'Discord server invite'));
			ibox.appendChild(el('p', 'ps-dc-note', 'Every Discord button and link on the website opens this invite. If it expires, paste a new one here and press Save. Old links are swapped for the new one everywhere.'));
			var iline = el('div', 'ps-dc-state'); iline.appendChild(el('i', 'ps-dot is-on'));
			var ia = el('a', null, dstate.invite || ''); ia.href = dstate.invite || '#'; ia.target = '_blank'; ia.rel = 'noopener';
			var ispan = el('span', null, 'Now using: '); ispan.appendChild(ia); iline.appendChild(ispan); ibox.appendChild(iline);
			var iurl = el('input', 'ps-field'); iurl.type = 'url'; iurl.autocomplete = 'off'; iurl.spellcheck = false; iurl.placeholder = 'Paste a new invite link, like https://discord.gg/abc123'; ibox.appendChild(iurl);
			var ibar = el('div', 'ps-dc-bar');
			var isave = el('button', 'ps-mini ps-mini--hot', 'Save invite'); isave.type = 'button';
			ibar.appendChild(isave); ibox.appendChild(ibar);
			var imsg = el('div', 'ps-dc-msg'); ibox.appendChild(imsg);
			var isay = function (m, bad) { imsg.textContent = m; imsg.className = 'ps-dc-msg' + (bad ? ' is-bad' : ''); };
			if (dstate.imsg) { isay(dstate.imsg); delete dstate.imsg; }
			isave.onclick = function () {
				if (!iurl.value.trim()) { isay('Paste the new invite link first.', true); return; }
				isay('Saving…');
				post('ps_discord_invite_save', { invite: iurl.value.trim() }).then(function (r) {
					if (r && r.success) { dstate = r.data; dstate.imsg = 'Saved. Every Discord button now opens ' + dstate.invite; drawDc(); } else { isay((r && r.data) || 'Could not save.', true); }
				}).catch(function () { isay('Could not save. Check your connection.', true); });
			};
			dc.appendChild(ibox);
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
