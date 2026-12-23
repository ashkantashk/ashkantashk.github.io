/* ============================================
   CV PAGE (cv.html)
   Reads the CV text from cv.md (Markdown), shows it in the website's style,
   builds the side menu from its headings and highlights the section in view.
   ============================================ */
(() => {
    'use strict';

    const SOURCE = 'cv.md';
    // Tables whose first column has one of these headings are shown as a timeline
    const DATE_COLUMN = /^(period|dates?|years?|terms?|when|completed|time)$/i;

    const content = document.getElementById('cv-content');
    const toc = document.getElementById('cv-toc');
    if (!content) return;

    // ══════════════════════════════════════
    // SMALL HELPERS
    // ══════════════════════════════════════
    const escapeHtml = (s) => String(s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const stripTags = (html) => html.replace(/<[^>]*>/g, '');

    // Only web, mail and phone links, or links inside the site
    const safeUrl = (raw) => {
        const url = raw.trim().replace(/^<(.*)>$/, '$1');
        if (/^(https?:|mailto:|tel:)/i.test(url)) return url;
        if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return null;
        return url;
    };

    const anchor = (url, labelHtml, title) => {
        const href = safeUrl(url);
        if (!href) return labelHtml;
        const attrs = [`href="${escapeHtml(href)}"`];
        if (title) attrs.push(`title="${escapeHtml(title)}"`);
        if (/^https?:/i.test(href)) {
            let external = true;
            try { external = new URL(href).origin !== location.origin; } catch (e) { /* keep it external */ }
            if (external) attrs.push('target="_blank" rel="noopener"');
        }
        if (/^https?:\/\/(dx\.)?doi\.org\//i.test(href)) attrs.push('class="cv-doi"');
        return `<a ${attrs.join(' ')}>${labelHtml}</a>`;
    };

    // ══════════════════════════════════════
    // MARKDOWN: TEXT INSIDE A LINE
    // **bold**, *italic*, `code`, [links](url), <br>, ~~struck~~, web addresses
    // ══════════════════════════════════════
    function inline(text) {
        const kept = [];
        const keep = (html) => `\u0000${kept.push(html) - 1}\u0000`;
        let s = text;

        s = s.replace(/\\([\\`*_{}[\]()#+\-.!|<>~])/g, (m, ch) => keep(escapeHtml(ch)));
        s = s.replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, (m, ticks, code) => keep(`<code>${escapeHtml(code.trim())}</code>`));
        s = s.replace(/<br\s*\/?>/gi, () => keep('<br>'));
        s = s.replace(/!\[([^\]]*)\]\(\s*(<[^>]*>|[^\s)]+)(?:\s+"([^"]*)")?\s*\)/g, (m, alt, url) => {
            const src = safeUrl(url);
            return src ? keep(`<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async">`) : keep(escapeHtml(alt));
        });
        s = s.replace(/\[((?:[^[\]]|\[[^[\]]*\])*)\]\(\s*(<[^>]*>|[^\s)]+)(?:\s+"([^"]*)")?\s*\)/g,
            (m, label, url, title) => keep(anchor(url, inline(label), title)));
        s = s.replace(/<((?:https?:\/\/|mailto:)[^\s<>]+)>/gi,
            (m, url) => keep(anchor(url, escapeHtml(url.replace(/^mailto:/i, '')))));
        s = s.replace(/\bhttps?:\/\/[^\s<>\u0000]*[^\s<>\u0000.,;:!?)\]'"’”]/gi,
            (url) => keep(anchor(url, escapeHtml(url))));

        s = escapeHtml(s)
            .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
            .replace(/(^|[^\w])__(?=\S)([\s\S]*?\S)__(?!\w)/g, '$1<strong>$2</strong>')
            .replace(/\*(?=\S)([\s\S]*?\S)\*/g, '<em>$1</em>')
            .replace(/(^|[^\w])_(?=\S)([\s\S]*?\S)_(?!\w)/g, '$1<em>$2</em>')
            .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>')
            .replace(/(?: {2,}|\\)\n/g, '<br>')
            .replace(/\s*\n\s*/g, ' ');

        // Put the kept pieces back (one piece can hold another)
        while (/\u0000\d+\u0000/.test(s)) s = s.replace(/\u0000(\d+)\u0000/g, (m, i) => kept[Number(i)]);
        return s;
    }

    // ══════════════════════════════════════
    // MARKDOWN: BLOCKS
    // headings, paragraphs, lists (nested), tables, quotes, lines
    // ══════════════════════════════════════
    const RE = {
        blank: /^\s*$/,
        heading: /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/,
        hr: /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/,
        item: /^( *)([-*+]|\d{1,9}[.)])(?:[ \t]+(.*))?$/,
        quote: /^ {0,3}> ?(.*)$/,
        tableSep: /^ *\|? *:?-+:? *(?:\| *:?-+:? *)*\|? *$/,
    };
    const indentOf = (line) => line.match(/^ */)[0].length;
    const isTableStart = (lines, i) =>
        lines[i].includes('|') && i + 1 < lines.length &&
        lines[i + 1].includes('|') && RE.tableSep.test(lines[i + 1]);
    const startsBlock = (lines, i) =>
        RE.heading.test(lines[i]) || RE.hr.test(lines[i]) || RE.quote.test(lines[i]) ||
        RE.item.test(lines[i]) || isTableStart(lines, i);

    function splitRow(row) {
        let s = row.trim();
        if (s.startsWith('|')) s = s.slice(1);
        if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
        const cells = [];
        let cell = '';
        for (let k = 0; k < s.length; k++) {
            if (s[k] === '\\' && s[k + 1] === '|') { cell += '\\|'; k++; continue; }
            if (s[k] === '|') { cells.push(cell.trim()); cell = ''; continue; }
            cell += s[k];
        }
        cells.push(cell.trim());
        return cells;
    }

    function readTable(lines, i, blocks) {
        const header = splitRow(lines[i]);
        const align = splitRow(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : ''));
        const rows = [];
        i += 2;
        while (i < lines.length && !RE.blank.test(lines[i]) && lines[i].includes('|')) {
            const cells = splitRow(lines[i]);
            rows.push(header.map((h, k) => cells[k] || ''));
            i++;
        }
        blocks.push({ type: 'table', header, align, rows });
        return i;
    }

    function readList(lines, i, blocks) {
        const first = RE.item.exec(lines[i]);
        const indent = first[1].length;
        const ordered = /\d/.test(first[2]);
        const start = ordered ? parseInt(first[2], 10) : 1;
        const items = [];
        let loose = false;
        let item = null;

        while (i < lines.length) {
            const line = lines[i];
            if (RE.blank.test(line)) {
                let j = i + 1;
                while (j < lines.length && RE.blank.test(lines[j])) j++;
                if (j >= lines.length) { i = j; break; }
                const next = RE.item.exec(lines[j]);
                const sameList = next && next[1].length === indent && /\d/.test(next[2]) === ordered;
                if (sameList || (item && indentOf(lines[j]) >= item.contentIndent)) {
                    loose = true;
                    if (item) item.lines.push('');
                    i = j;
                    continue;
                }
                break;
            }
            const m = RE.item.exec(line);
            const lineIndent = indentOf(line);
            if (m && lineIndent === indent) {
                if (/\d/.test(m[2]) !== ordered) break;
                const text = m[3] || '';
                item = { lines: [text], contentIndent: line.length - text.length };
                items.push(item);
                i++;
                continue;
            }
            if (item && lineIndent > indent) {
                item.lines.push(line.slice(Math.min(lineIndent, item.contentIndent)));
                i++;
                continue;
            }
            if (item && !m && !startsBlock(lines, i)) {
                item.lines.push(line.trim()); // a wrapped line of the same item
                i++;
                continue;
            }
            break;
        }
        blocks.push({ type: 'list', ordered, start, loose, items: items.map((it) => parseBlocks(it.lines)) });
        return i;
    }

    function parseBlocks(lines) {
        const blocks = [];
        let i = 0;
        while (i < lines.length) {
            const line = lines[i];
            let m;
            if (RE.blank.test(line)) { i++; continue; }
            if ((m = RE.heading.exec(line))) { blocks.push({ type: 'heading', level: m[1].length, text: m[2].trim() }); i++; continue; }
            if (RE.hr.test(line)) { blocks.push({ type: 'hr' }); i++; continue; }
            if (isTableStart(lines, i)) { i = readTable(lines, i, blocks); continue; }
            if (RE.quote.test(line)) {
                const inner = [];
                while (i < lines.length && !RE.blank.test(lines[i])) {
                    const q = RE.quote.exec(lines[i]);
                    inner.push(q ? q[1] : lines[i]);
                    i++;
                }
                blocks.push({ type: 'quote', blocks: parseBlocks(inner) });
                continue;
            }
            if (RE.item.test(line)) { i = readList(lines, i, blocks); continue; }

            const para = [line.replace(/^\s+/, '')];
            i++;
            while (i < lines.length && !RE.blank.test(lines[i]) && !startsBlock(lines, i)) {
                para.push(lines[i].replace(/^\s+/, ''));
                i++;
            }
            blocks.push({ type: 'paragraph', text: para.join('\n') });
        }
        return blocks;
    }

    // ══════════════════════════════════════
    // BLOCKS → HTML
    // ══════════════════════════════════════
    const alignAttr = (a) => (a ? ` style="text-align:${a}"` : '');
    const plainText = (md) => stripTags(inline(md)).trim();

    function renderList(b) {
        const items = b.items.map((blocks) => {
            const html = blocks.map((x) => (!b.loose && x.type === 'paragraph' ? inline(x.text) : renderBlock(x))).join('');
            return `<li>${html}</li>`;
        }).join('');
        if (!b.ordered) return `<ul class="cv-ul">${items}</ul>`;
        const startAttr = b.start !== 1 ? ` start="${b.start}"` : '';
        return `<ol class="cv-ol"${startAttr} style="counter-reset: cv-item ${b.start - 1}">${items}</ol>`;
    }

    // A table whose first column is a date becomes a timeline:
    // date, then the second column as the entry, then the other columns as labelled lines
    function renderTimeline(t) {
        const items = t.rows.map((row) => {
            const facts = t.header.slice(2)
                .map((label, k) => (row[k + 2] ? `<div><dt>${inline(label)}</dt><dd>${inline(row[k + 2])}</dd></div>` : ''))
                .join('');
            const current = /\b(present|now|ongoing|current)\b/i.test(row[0]);
            return `<li class="timeline-item${current ? ' is-current' : ''}">` +
                `<span class="timeline-date">${inline(row[0])}</span>` +
                (row[1] ? `<p class="cv-tl-title">${inline(row[1])}</p>` : '') +
                (facts ? `<dl class="cv-facts">${facts}</dl>` : '') +
                '</li>';
        }).join('');
        return `<ol class="timeline cv-timeline">${items}</ol>`;
    }

    function renderTable(t) {
        if (t.header.length >= 2 && DATE_COLUMN.test(plainText(t.header[0]))) return renderTimeline(t);
        const labels = t.header.map((h) => escapeHtml(plainText(h)));
        const head = t.header.map((h, k) => `<th scope="col"${alignAttr(t.align[k])}>${inline(h)}</th>`).join('');
        const body = t.rows.map((row) => `<tr>${row.map((c, k) =>
            `<td data-label="${labels[k]}"${alignAttr(t.align[k])}>${inline(c)}</td>`).join('')}</tr>`).join('');
        return `<div class="cv-table-wrap" role="region" tabindex="0" aria-label="${labels.join(', ')}">` +
            `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
    }

    function renderBlock(b) {
        switch (b.type) {
            case 'heading': return `<h${b.level}>${inline(b.text)}</h${b.level}>`;
            case 'paragraph': return `<p>${inline(b.text)}</p>`;
            case 'list': return renderList(b);
            case 'table': return renderTable(b);
            case 'quote': return `<blockquote>${b.blocks.map(renderBlock).join('')}</blockquote>`;
            case 'hr': return '<hr>';
            default: return '';
        }
    }

    // ══════════════════════════════════════
    // BUILD THE PAGE
    // ══════════════════════════════════════
    const usedIds = new Set([...document.querySelectorAll('[id]')].map((el) => el.id));
    const makeId = (text) => {
        const base = plainText(text)
            .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
            .toLowerCase().replace(/\./g, '')
            .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section';
        let id = base;
        for (let n = 2; usedIds.has(id); n++) id = `${base}-${n}`;
        usedIds.add(id);
        return id;
    };

    function fillHeader(name, intro) {
        const nameEl = document.getElementById('cv-name');
        const taglineEl = document.getElementById('cv-tagline');
        const updatedEl = document.getElementById('cv-updated');
        const introEl = document.getElementById('cv-intro');

        if (name && nameEl) nameEl.innerHTML = inline(name);
        const updated = intro.find((b) => b.type === 'paragraph' && /^\s*(last\s+)?updated\b/i.test(b.text));
        const tagline = intro.find((b) => b.type === 'paragraph' && b !== updated);
        if (taglineEl) {
            if (tagline) taglineEl.innerHTML = inline(tagline.text);
            else taglineEl.hidden = true;
        }
        if (updatedEl && updated) {
            updatedEl.querySelector('span').innerHTML = inline(updated.text);
            updatedEl.hidden = false;
        }
        if (introEl) introEl.innerHTML = intro.filter((b) => b !== updated && b !== tagline).map(renderBlock).join('');
    }

    function build(markdown) {
        const lines = markdown
            .replace(/\r\n?/g, '\n')
            .replace(/<!--[\s\S]*?-->/g, '')
            .replace(/\t/g, '    ')
            .split('\n');
        const blocks = parseBlocks(lines);

        // # Name and the lines under it form the header; each ## starts a section
        let name = null;
        const intro = [];
        const sections = [];
        let section = null;
        blocks.forEach((b) => {
            if (b.type === 'heading' && b.level === 1 && !name && !section) { name = b.text; return; }
            if (b.type === 'heading' && b.level <= 2) { section = { title: b.text, blocks: [] }; sections.push(section); return; }
            (section ? section.blocks : intro).push(b);
        });
        fillHeader(name, intro);

        const menu = [];
        const html = sections.map((sec, n) => {
            const id = makeId(sec.title);
            usedIds.add(`${id}-title`);
            const num = String(n + 1).padStart(2, '0');
            const subs = [];
            const body = sec.blocks.map((b) => {
                if (b.type === 'heading' && b.level === 3) {
                    const subId = makeId(b.text);
                    subs.push({ id: subId, title: plainText(b.text) });
                    return `<h3 id="${subId}">${inline(b.text)}</h3>`;
                }
                return renderBlock(b);
            }).join('');
            menu.push({ id, num, title: plainText(sec.title), subs });
            return `<section class="cv-section" id="${id}" aria-labelledby="${id}-title">` +
                `<h2 class="cv-section-title" id="${id}-title"><span class="cv-num">${num}</span>${inline(sec.title)}</h2>` +
                `${body}</section>`;
        }).join('');

        content.innerHTML = html;
        content.setAttribute('aria-busy', 'false');
        content.classList.add('is-ready');
        buildMenu(menu);
        goToHash();
    }

    // ══════════════════════════════════════
    // SIDE MENU
    // ══════════════════════════════════════
    function buildMenu(menu) {
        if (!toc) return;
        const list = toc.querySelector('.cv-toc-list');
        list.innerHTML = menu.map((m) =>
            `<li class="cv-toc-item"><a href="#${m.id}"><span class="cv-toc-num" aria-hidden="true">${m.num}</span><span>${escapeHtml(m.title)}</span></a>` +
            (m.subs.length
                ? `<ol class="cv-toc-sub">${m.subs.map((s) => `<li><a href="#${s.id}">${escapeHtml(s.title)}</a></li>`).join('')}</ol>`
                : '') +
            '</li>').join('');

        const entries = menu.map((m, k) => {
            const li = list.children[k];
            return {
                id: m.id,
                title: m.title,
                el: document.getElementById(m.id),
                li,
                link: li.querySelector('a'),
                subs: m.subs.map((s, j) => ({
                    el: document.getElementById(s.id),
                    link: li.querySelectorAll('.cv-toc-sub a')[j],
                })),
            };
        });

        setUpToggle();
        followScroll(entries);
    }

    // On small screens the menu opens from the "Contents" bar
    function setUpToggle() {
        const btn = toc.querySelector('.cv-toc-toggle');
        if (!btn) return;
        const setOpen = (open) => {
            toc.classList.toggle('open', open);
            btn.setAttribute('aria-expanded', String(open));
        };
        btn.addEventListener('click', () => setOpen(!toc.classList.contains('open')));
        toc.addEventListener('click', (e) => { if (e.target.closest('.cv-toc-panel a')) setOpen(false); });
        document.addEventListener('click', (e) => {
            if (toc.classList.contains('open') && !toc.contains(e.target)) setOpen(false);
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && toc.classList.contains('open')) { setOpen(false); btn.focus(); }
        });
    }

    // Highlight the section being read; open its subsections in the menu
    function followScroll(entries) {
        if (!entries.length) return;
        const nav = document.getElementById('main-nav');
        const panel = toc.querySelector('.cv-toc-panel');
        const current = toc.querySelector('.cv-toc-current');
        const small = window.matchMedia('(max-width: 900px)');
        const pageTop = (el) => el.getBoundingClientRect().top + window.scrollY;
        let shown = '';

        const update = () => {
            const offset = (nav ? nav.offsetHeight : 0) + (small.matches ? toc.offsetHeight : 0);
            const line = window.scrollY + offset + Math.min(window.innerHeight * 0.25, 200);
            const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;

            let active = null;
            entries.forEach((e) => { if (e.el && pageTop(e.el) <= line) active = e; });
            if (atBottom) active = entries[entries.length - 1];
            let sub = null;
            if (active && !atBottom) active.subs.forEach((s) => { if (s.el && pageTop(s.el) <= line) sub = s; });

            const key = `${active ? active.id : ''}|${sub ? sub.el.id : ''}|${small.matches}`;
            if (key === shown) return;
            shown = key;

            entries.forEach((e) => {
                const on = e === active;
                e.li.classList.toggle('is-open', on);
                e.link.classList.toggle('is-active', on);
                if (on) e.link.setAttribute('aria-current', 'location');
                else e.link.removeAttribute('aria-current');
                e.subs.forEach((s) => s.link.classList.toggle('is-active', s === sub));
            });
            if (current) current.textContent = active ? active.title : 'Contents';

            // Keep the highlighted entry visible inside a long side menu
            if (active && !small.matches && panel.scrollHeight > panel.clientHeight) {
                const box = panel.getBoundingClientRect();
                const at = (sub ? sub.link : active.link).getBoundingClientRect();
                if (at.top < box.top + 40 || at.bottom > box.bottom - 40) {
                    panel.scrollTop += at.top - box.top - box.height / 3;
                }
            }
        };

        let ticking = false;
        const request = () => {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(() => { update(); ticking = false; });
        };
        window.addEventListener('scroll', request, { passive: true });
        window.addEventListener('resize', request, { passive: true });
        update();
    }

    // The CV arrives after the page, so jump to a #section in the address once it is there
    function goToHash() {
        if (location.hash.length < 2) return;
        let target = null;
        try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) { /* bad address */ }
        if (!target) return;
        const root = document.documentElement;
        const before = root.style.scrollBehavior;
        root.style.scrollBehavior = 'auto';
        target.scrollIntoView({ block: 'start' });
        root.style.scrollBehavior = before;
    }

    // ══════════════════════════════════════
    // "SAVE AS PDF" opens the browser's print window
    // ══════════════════════════════════════
    const printBtn = document.getElementById('cv-print');
    if (printBtn) printBtn.addEventListener('click', () => window.print());

    // ══════════════════════════════════════
    // LOAD cv.md
    // ══════════════════════════════════════
    fetch(SOURCE, { cache: 'no-cache' })
        .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.text();
        })
        .then(build)
        .catch(() => {
            content.setAttribute('aria-busy', 'false');
            content.innerHTML =
                '<section class="cv-section cv-error">' +
                '<h2 class="cv-section-title">The CV could not be loaded</h2>' +
                `<p>Please refresh the page, or read the <a href="${SOURCE}">plain-text CV</a>.</p>` +
                '</section>';
        });
})();
