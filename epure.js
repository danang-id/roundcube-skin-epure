/**
 * Épuré UI layer. Small and dependency-free apart from what Roundcube already ships (jQuery, rcmail).
 * Handles popup menus, dark mode, avatars, list header, filters and the mobile drawer.
 */
(function () {
	'use strict';

	var doc = document, root = doc.documentElement;
	var rc = window.rcmail, $ = window.jQuery;
	var EPURE = window.EPURE = {};

	/* ---------- helpers ---------- */
	function qs(sel, ctx) { return (ctx || doc).querySelector(sel); }
	function qsa(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
	function initials(text) {
		text = (text || '').replace(/<.*?>/g, '').replace(/["'()]/g, '').trim();
		if (!text) return '';
		if (text.indexOf('@') > 0 && text.indexOf(' ') < 0) text = text.split('@')[0].replace(/[._-]+/g, ' ');
		var parts = text.split(/\s+/).filter(Boolean);
		var a = (parts[0] || '').charAt(0), b = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
		return (a + b).toUpperCase();
	}
	function setCookie(name, value) {
		doc.cookie = name + '=' + value + '; path=/; max-age=31536000; SameSite=Lax';
	}

	/* ---------- compose helpers ---------- */
	doc.addEventListener('click', function (e) {
		var show = e.target.closest && e.target.closest('[data-show]');
		if (show) {
			e.preventDefault();
			var row = qs('#' + show.getAttribute('data-show'));
			if (row) {
				row.classList.remove('hidden');
				var f = qs('input, textarea', row);
				if (f) f.focus();
			}
			if (rc && rc.menu_stack && rc.menu_stack.length) rc.hide_menu(rc.menu_stack[0], e);
			return;
		}
		var reset = e.target.closest && e.target.closest('[data-reset]');
		if (reset) {
			e.preventDefault();
			var field = qs('#' + reset.getAttribute('data-reset'));
			if (field) { field.value = ''; var r = field.closest('.crow'); if (r) r.classList.add('hidden'); }
		}
	});
	function growRecipients() {
		qsa('.crow .field textarea').forEach(function (t) {
			function fit() { t.style.height = 'auto'; t.style.height = Math.max(44, t.scrollHeight) + 'px'; }
			t.addEventListener('input', fit);
			fit();
		});
		['_cc', '_bcc', '_replyto', '_followupto'].forEach(function (id) {
			var f = qs('#' + id);
			if (f && f.value) { var r = f.closest('.crow'); if (r) r.classList.remove('hidden'); }
		});
	}

	/* ---------- attachment badges ---------- */
	function decorateAttachments() {
		qsa('.attachmentslist li').forEach(function (li) {
			var name = (qs('.attachment-name', li) || qs('a.filename', li) || {}).textContent || '';
			var m = /\.([a-z0-9]{1,5})\s*$/i.exec(name.trim());
			li.setAttribute('data-ext', m ? m[1] : 'file');
		});
	}
	function watchAttachments() {
		decorateAttachments();
		var list = qs('#attachment-list');
		if (list && window.MutationObserver) new MutationObserver(decorateAttachments).observe(list, { childList: true, subtree: true });
	}

	/* ---------- dark mode ---------- */
	function isDark() { return root.classList.contains('dark-mode'); }
	function applyTheme(dark) {
		root.classList.toggle('dark-mode', dark);
		setCookie('colorMode', dark ? 'dark' : 'light');
		qsa('iframe').forEach(function (f) {
			try { f.contentDocument.documentElement.classList.toggle('dark-mode', dark); } catch (e) { /* cross-origin */ }
		});
		syncThemeLabel();
	}
	function syncThemeLabel() {
		qsa('.js-theme').forEach(function (a) {
			var dark = isDark();
			var key = dark ? 'lightmode' : 'darkmode';
			var label = (rc && rc.get_label) ? rc.get_label(key) : (dark ? 'Light mode' : 'Dark mode');
			var inner = qs('.inner', a);
			if (inner) inner.textContent = label;
			a.classList.toggle('i-moon', !dark);
			a.classList.toggle('i-sun', dark);
		});
	}
	doc.addEventListener('click', function (e) {
		var t = e.target.closest && e.target.closest('.js-theme');
		if (!t) return;
		e.preventDefault();
		applyTheme(!isDark());
		if (rc && rc.hide_menu && rc.menu_stack && rc.menu_stack.length) rc.hide_menu(rc.menu_stack[0], e);
	});

	/* ---------- popup menus: <a data-popup="menu-id"> ---------- */
	doc.addEventListener('click', function (e) {
		var a = e.target.closest && e.target.closest('[data-popup]');
		if (!a || !rc || !rc.show_menu) return;
		e.preventDefault();
		if (a.classList.contains('disabled')) return;
		rc.show_menu(a.getAttribute('data-popup'), undefined, e);
	});

	/* keep popups inside the viewport (core measures content width only, so borders and padding overflow) */
	function clamp(el) {
		if (!el) return;
		var r = el.getBoundingClientRect(), m = 8, dx = 0, dy = 0;
		if (r.right > window.innerWidth - m) dx = window.innerWidth - m - r.right;
		if (r.left + dx < m) dx = m - r.left;
		if (r.bottom > window.innerHeight - m) dy = window.innerHeight - m - r.bottom;
		if (dx) el.style.left = (parseFloat(el.style.left) || 0) + dx + 'px';
		if (dy && r.top + dy > m) el.style.top = (parseFloat(el.style.top) || 0) + dy + 'px';
	}
	if (rc) rc.addEventListener('menu-open', function (p) { if (p && p.obj && p.obj[0]) clamp(p.obj[0]); });

	/* ---------- dialogs ---------- */
	EPURE.about = function (el) {
		var frame = $('<iframe>').attr({ id: 'aboutframe', src: rc.url('settings/about', { _framed: 1 }) });
		rc.simple_dialog(frame, $(el).text(), null, { cancel_button: 'close', height: 420 });
		return false;
	};
	EPURE.headers = function () {
		var frame = $('<iframe>').attr({ id: 'headersframe', src: rc.url('headers', { _uid: rc.env.uid, _mbox: rc.env.mailbox, _framed: 1 }) });
		rc.simple_dialog(frame, 'arialabelmessageheaders', null, { cancel_button: 'close', height: 420 });
		return false;
	};

	if (!rc) return;

	/* ---------- account card ---------- */
	function initAccount() {
		qsa('.js-avatar').forEach(function (el) {
			var who = qs('.usercard .who b');
			el.textContent = initials(who ? who.textContent : '');
		});
		syncThemeLabel();
	}

	/* ---------- message header (preview + full view) ---------- */
	function buildMessageHeader() {
		var content = qs('#message-header .header-content');
		if (!content || content.getAttribute('data-built')) return;
		content.setAttribute('data-built', '1');
		var fromLink = qs('.header-summary .rcmContactAddress, .header-headers td.from .rcmContactAddress', content);
		var name = fromLink ? fromLink.textContent.trim() : '';
		var email = fromLink ? (fromLink.getAttribute('title') || '') : '';
		var fullDate = (qs('.header-summary .text-nowrap', content) || qs('.header-headers td.date', content) || {}).textContent || '';
		var tos = qsa('.header-headers td.to .rcmContactAddress', content).map(function (a) { return a.textContent.trim(); });
		var ccs = qsa('.header-headers td.cc .rcmContactAddress', content).map(function (a) { return a.textContent.trim(); });

		var photo = qs('#message-header img.contactphoto');
		var holder = qs('#message-header .header');
		if (holder) {
			var av = doc.createElement('span');
			av.className = 'avatar';
			av.setAttribute('aria-hidden', 'true');
			if (photo && photo.src.indexOf('contactpic') < 0) {
				photo.style.display = 'block';
				photo.className = 'contactphoto avatar';
			} else {
				av.textContent = initials(name || email);
				holder.insertBefore(av, content);
			}
		}

		var line = doc.createElement('div');
		line.className = 'meta-from';
		var strong = doc.createElement('b');
		strong.textContent = name || email;
		line.appendChild(strong);
		if (email && email !== name) {
			var em = doc.createElement('span');
			em.textContent = ' <' + email + '>';
			line.appendChild(em);
		}
		var sub = doc.createElement('div');
		sub.className = 'meta-sub';
		var bits = [];
		if (tos.length) bits.push('to ' + tos.join(', '));
		if (ccs.length) bits.push('cc ' + ccs.join(', '));
		if (fullDate) bits.push(fullDate.trim());
		sub.textContent = bits.join(' \u00b7 ');
		content.insertBefore(sub, content.firstChild);
		content.insertBefore(line, content.firstChild);

		var links = qs('.header-links', content);
		if (links) {
			var tgl = doc.createElement('a');
			tgl.href = '#details';
			tgl.className = 'js-details';
			tgl.textContent = rc.get_label('details');
			tgl.addEventListener('click', function (e) {
				e.preventDefault();
				var on = content.classList.toggle('details-view');
				tgl.textContent = rc.get_label(on ? 'summary' : 'details');
			});
			links.insertBefore(tgl, links.firstChild);
		}
	}

	/* ---------- message list header + avatars ---------- */
	function folderName() {
		var li = qs('#mailboxlist li.selected > a');
		if (!li) return '';
		var clone = li.cloneNode(true);
		qsa('.unreadcount', clone).forEach(function (n) { n.remove(); });
		return clone.textContent.trim();
	}
	function updateHeader() {
		var title = qs('#list-title'), count = qs('#list-count');
		if (title) {
			var name = folderName();
			if (name) title.textContent = name;
		}
		if (count && rc.env.unread_counts) {
			var n = rc.env.unread_counts[rc.env.mailbox] || 0;
			count.textContent = n > 0 ? n + ' ' + rc.get_label('unread').toLowerCase() : '';
		}
		doc.title = (title ? title.textContent + ' - ' : '') + (doc.title.split(' - ').pop() || '');
	}
	function decorateRow(row) {
		var tr = row && (row.obj || row);
		if (!tr || !tr.querySelector) return;
		var cell = tr.querySelector('td.subject');
		var from = tr.querySelector('.fromto .adr span, .fromto');
		if (cell && from) cell.setAttribute('data-initial', initials(from.textContent));
	}
	function decorateContact(row) {
		var tr = row && (row.obj || row);
		if (!tr || !tr.querySelector) return;
		var cell = tr.querySelector('td.name');
		if (cell) cell.setAttribute('data-initial', initials(cell.textContent));
	}
	function decorateAll() {
		if (rc.message_list) qsa('#messagelist tbody tr').forEach(decorateRow);
		if (rc.contact_list) qsa('#contacts-table tbody tr').forEach(decorateContact);
	}

	/* ---------- filter chips ---------- */
	function chipValue(chip) {
		var key = chip.getAttribute('data-filter');
		if (key !== 'ATTACH') return key;
		var sel = qs('#searchfilter');
		if (!sel) return key;
		for (var i = 0; i < sel.options.length; i++) {
			if (sel.options[i].value.indexOf('multipart/mixed') >= 0) return sel.options[i].value;
		}
		return key;
	}
	function initChips() {
		var chips = qsa('.chip[data-filter]');
		chips.forEach(function (chip) {
			chip.addEventListener('click', function () {
				chips.forEach(function (c) { c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'); });
				var sel = qs('#searchfilter'), value = chipValue(chip);
				if (sel) sel.value = value;
				rc.filter_mailbox(value);
			});
		});
		rc.addEventListener('afterlist', function () {
			var f = rc.env.search_filter || 'ALL', hit = false;
			chips.forEach(function (c) {
				var on = chipValue(c) === f;
				hit = hit || on;
				c.setAttribute('aria-pressed', on ? 'true' : 'false');
			});
			if (!hit && chips[0]) chips[0].setAttribute('aria-pressed', 'true');
		});
	}

	/* ---------- search box ---------- */
	function initSearch() {
		var box = qs('#searchbox'), input = qs('#mailsearchform');
		if (!box || !input) return;
		function sync() { box.classList.toggle('has-query', input.value.length > 0); }
		input.addEventListener('input', sync);
		rc.addEventListener('responseaftersearch', sync);
		rc.addEventListener('responseafterlist', sync);
		sync();

		// search modifier checkboxes (same behaviour as the core skin)
		var menu = qs('#searchmenu');
		if (!menu || !$) return;
		var list = $('input[name="s_mods[]"]', menu), scope = $('#s_scope', menu), interval = $('#s_interval', menu);
		var masters = { sender: ['from', 'replyto', 'followupto'], recipient: ['to', 'cc', 'bcc'] };

		function current() {
			var mods = rc.env.search_mods || {};
			return mods[rc.env.mailbox] || mods['*'] || {};
		}
		function paint() {
			var m = current(), all = !!m.text;
			list.each(function () {
				this.checked = all || !!m[this.value];
				this.disabled = all && this.value !== 'text';
			});
			$('.with-sublist', menu).each(function () {
				var subs = $(this).children('.proplist').find('input');
				$(this).children('label').find('input')[0].checked = subs.filter(':checked').length > 0;
			});
			scope.val(rc.env.search_scope || 'base');
		}
		list.on('change', function () {
			var mods = rc.env.search_mods || (rc.env.search_mods = {});
			var m = mods[rc.env.mailbox] || (mods[rc.env.mailbox] = $.extend({}, mods['*']));
			var v = this.value, on = this.checked;
			if (masters[v]) {
				masters[v].forEach(function (k) { if (on) m[k] = 1; else delete m[k]; });
				delete m[v];
			} else if (v === 'text') {
				if (on) { Object.keys(m).forEach(function (k) { delete m[k]; }); m.text = 1; } else { delete m.text; m.subject = m.from = 1; }
			} else if (on) m[v] = 1; else delete m[v];
			rc.set_searchmods(m);
			paint();
		});
		rc.addEventListener('beforesearch', function () {
			rc.env.search_scope = scope.val();
			rc.env.search_interval = interval.val();
		});
		rc.addEventListener('menu-open', function (p) { if (p && p.name === 'searchmenu') paint(); });
	}

	/* ---------- list options (sorting) ---------- */
	function initListOptions() {
		var menu = qs('#listoptions-menu');
		if (!menu || !$) return;
		rc.addEventListener('menu-open', function (p) {
			if (!p || p.name !== 'listoptions-menu') return;
			$('select[name="sort_col"]', menu).val(rc.env.sort_col || '');
			$('select[name="sort_ord"]', menu).val(rc.env.sort_order || 'ASC');
			$('select[name="mode"]', menu).val(rc.env.threading ? 'threads' : 'list');
		});
		var btn = qs('.js-save-listoptions', menu);
		if (btn) btn.addEventListener('click', function (e) {
			rc.set_list_options([], $('select[name="sort_col"]', menu).val(), $('select[name="sort_ord"]', menu).val(), $('select[name="mode"]', menu).val() === 'threads' ? 1 : 0);
			rc.hide_menu('listoptions-menu', e);
		});
	}

	/* ---------- small screens: drawer, list <-> message, search toggle ---------- */
	function initMobile() {
		var app = qs('#app');
		if (!app) return;
		var small = window.matchMedia('(max-width: 999px)');
		function view(v) { app.classList.remove('view-list', 'view-sidebar', 'view-content'); app.classList.add('view-' + v); }
		EPURE.view = view;
		doc.addEventListener('click', function (e) {
			if (e.target.closest('.js-open-sidebar')) { e.preventDefault(); view('sidebar'); }
			else if (e.target.closest('.js-close-sidebar')) { view('list'); }
			else if (e.target.closest('.js-close-preview')) {
				e.preventDefault();
				if (rc.message_list) rc.message_list.clear_selection();
				if (rc.show_contentframe) rc.show_contentframe(false);
				view('list');
			} else if (e.target.closest('.js-search-toggle')) {
				e.preventDefault();
				var on = app.classList.toggle('searching');
				if (on) { var i = qs('#mailsearchform'); if (i) i.focus(); }
			} else if (small.matches && e.target.closest('#mailboxlist a')) { view('list'); }
		});
		[rc.message_list, rc.contact_list].forEach(function (l) {
			if (l) l.addEventListener('select', function (list) {
				if (small.matches && list.get_single_selection()) view('content');
			});
		});
		rc.addEventListener('afterlist', function () { if (app.classList.contains('view-sidebar')) view('list'); });
		small.addEventListener && small.addEventListener('change', function () { view('list'); });
	}

	/* ---------- wiring ---------- */
	rc.addEventListener('init', function () {
		buildMessageHeader();
		growRecipients();
		watchAttachments();
		initAccount();
		updateHeader();
		decorateAll();
		initChips();
		initSearch();
		initListOptions();
		initMobile();
		if (rc.message_list) {
			rc.message_list.addEventListener('select', function () { /* hook kept for mobile view switch */ });
		}
	});
	rc.addEventListener('insertrow', function (e) { decorateRow(e.row); decorateContact(e.row); });
	rc.addEventListener('afterlist', function () { updateHeader(); decorateAll(); });
	rc.addEventListener('setunread', updateHeader);
	rc.addEventListener('listupdate', decorateAll);
	rc.addEventListener('init', function () { qsa('#sidebar a').forEach(function (a) { /* keep focus ring only for keyboard */ }); });
})();
