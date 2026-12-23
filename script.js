document.addEventListener('DOMContentLoaded', () => {

    const root = document.documentElement;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ══════════════════════════════════════
    // THEME TOGGLE — persists in localStorage
    // (the saved theme is applied by the small inline script in <head>)
    // ══════════════════════════════════════
    const themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) {
        const syncThemeButton = () =>
            themeBtn.setAttribute('aria-pressed', String(root.getAttribute('data-theme') === 'dark'));
        syncThemeButton();

        themeBtn.addEventListener('click', () => {
            const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
            root.setAttribute('data-theme', next);
            try { localStorage.setItem('theme', next); } catch (e) { /* storage unavailable */ }
            syncThemeButton();
        });
    }

    // ══════════════════════════════════════
    // MOBILE MENU + DROP-DOWNS
    // ══════════════════════════════════════
    const nav = document.getElementById('main-nav');
    const navToggle = document.querySelector('.nav-toggle');
    const navMenu = document.getElementById('nav-menu');

    const setMenu = (open) => {
        if (!navToggle || !navMenu) return;
        navMenu.classList.toggle('open', open);
        navToggle.setAttribute('aria-expanded', String(open));
        navToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    };

    if (navToggle && navMenu) {
        navToggle.addEventListener('click', () => setMenu(!navMenu.classList.contains('open')));

        // Following a link closes the mobile menu and any open drop-down
        navMenu.addEventListener('click', (e) => {
            const link = e.target.closest('a[href^="#"]');
            if (!link) return;
            setMenu(false);
            link.blur();
        });

        // Tapping outside the open mobile menu closes it
        document.addEventListener('click', (e) => {
            if (navMenu.classList.contains('open') && nav && !nav.contains(e.target)) setMenu(false);
        });

        // Returning to a wide screen resets the mobile menu
        window.matchMedia('(min-width: 1001px)').addEventListener('change', (e) => {
            if (e.matches) setMenu(false);
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        if (navMenu && navMenu.classList.contains('open')) {
            setMenu(false);
            navToggle.focus();
        } else if (document.activeElement && document.activeElement.closest('.has-dropdown')) {
            document.activeElement.blur();
        }
    });

    // ══════════════════════════════════════
    // BACK TO TOP BUTTON
    // ══════════════════════════════════════
    const topBtn = document.getElementById('back-to-top');
    if (topBtn) {
        topBtn.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
        });
    }

    // ══════════════════════════════════════
    // ACTIVE NAV LINK ON SCROLL
    // Highlights the current section and, inside a drop-down, the current sub-section.
    // ══════════════════════════════════════
    const navLinks = [...document.querySelectorAll('.nav-links a[href^="#"]')];
    const topLinks = navLinks.filter((a) => !a.closest('.dropdown'));
    const subLinks = navLinks.filter((a) => a.closest('.dropdown'));
    const targetOf = (a) => document.getElementById(a.getAttribute('href').slice(1));
    const pageTop = (el) => el.getBoundingClientRect().top + window.scrollY;

    // The link whose target starts last above the reading line (ties keep the first one)
    const pickActive = (links, line) => {
        let best = null;
        let bestTop = -Infinity;
        links.forEach((a) => {
            const target = targetOf(a);
            if (!target) return;
            const top = pageTop(target);
            if (top <= line && top > bestTop + 1) { best = a; bestTop = top; }
        });
        return best;
    };

    const onScrollUpdate = () => {
        const navHeight = nav ? nav.offsetHeight : 0;
        const line = window.scrollY + navHeight + window.innerHeight * 0.2;
        const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;

        const activeTop = atBottom ? topLinks[topLinks.length - 1] : pickActive(topLinks, line);
        const section = activeTop ? targetOf(activeTop) : null;
        const activeSub = (!atBottom && section)
            ? pickActive(subLinks.filter((a) => section.contains(targetOf(a))), line)
            : null;

        navLinks.forEach((a) => {
            a.classList.toggle('nav-active', a === activeTop || a === activeSub);
            if (a === activeTop) a.setAttribute('aria-current', 'location');
            else a.removeAttribute('aria-current');
        });

        if (topBtn) topBtn.classList.toggle('visible', window.scrollY > 500);
        if (nav) nav.classList.toggle('scrolled', window.scrollY > 8);
    };

    let ticking = false;
    const requestUpdate = () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => { onScrollUpdate(); ticking = false; });
    };
    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate, { passive: true });
    onScrollUpdate();

    // ══════════════════════════════════════
    // SCROLL-TRIGGERED FADE-IN
    // ══════════════════════════════════════
    const revealEls = document.querySelectorAll('.reveal');
    if (!reduceMotion && 'IntersectionObserver' in window) {
        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    observer.unobserve(entry.target);
                }
            });
        }, { rootMargin: '0px 0px -40px 0px', threshold: 0.06 });

        revealEls.forEach((el) => {
            // Stagger cards that sit side by side
            const siblings = [...el.parentElement.children].filter((c) => c.classList.contains('reveal'));
            el.style.setProperty('--reveal-delay', `${(siblings.indexOf(el) % 3) * 80}ms`);
            observer.observe(el);
        });
    } else {
        revealEls.forEach((el) => el.classList.add('is-visible'));
    }

    // ══════════════════════════════════════
    // "UPCOMING" BADGES — shown until the date in data-until="YYYY-MM-DD"
    // ══════════════════════════════════════
    const now = new Date();
    document.querySelectorAll('[data-until]').forEach((el) => {
        const end = new Date(`${el.dataset.until}T23:59:59`);
        if (Number.isNaN(end.getTime()) || now > end) return;
        const badge = document.createElement('span');
        badge.className = 'pill pill-upcoming';
        badge.innerHTML = '<span class="dot" aria-hidden="true"></span>Upcoming';
        (el.querySelector('.status-slot') || el).appendChild(badge);
    });

    // ══════════════════════════════════════
    // FOOTER YEAR
    // ══════════════════════════════════════
    const yearEl = document.getElementById('current-year');
    if (yearEl) yearEl.textContent = String(now.getFullYear());
});
