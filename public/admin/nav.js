/* The menu bar on every /admin/ page (except the Cookbook, which fills the
 * screen). Four menus that open on a tap, plus the Dashboard link.
 *
 * MENU is the one list of what is where: the Dashboard's directory
 * (public/admin/index.html) is drawn from it too, so add or rename a page here
 * and both change. Then add it to /admin/sitemap/.
 *
 * Usage: <script src="/admin/nav.js"></script> as the first thing in <body>.
 * It hides each page's own "← Dashboard" link and Sign out, which it replaces. */
(function () {
  const MENU = window.ADMIN_MENU = [
    { id: 'food', label: 'Food', items: [
      ['/recipes/', 'Recipe book', 'Every recipe'],
      ['/admin/cookbook/', 'The Cookbook', 'The page-turning version'],
      ['/recipes/combinator/', 'Meal Builder', 'Pair dishes into a meal'],
      ['/admin/jodie/', 'What does Jodie want?', 'Pick a mood, get a ranked list'],
      ['/admin/benicity/', 'Benicity Cloake', 'The testing kitchen'],
      ['/admin/inspiration/', 'Inspiration', 'New from the Guardian, BBC and olive'],
      ['/admin/seasonal/', 'Seasonal', 'Fruit and veg by month'],
      ['/admin/foraging/', 'Foraging', 'What to pick, and when'],
      ['/admin/food-storage/', 'Food Storage', 'Keeping things once opened'],
      ['/markets/', 'UK Food Markets', 'Markets and festivals'],
    ] },
    { id: 'drinks', label: 'Drinks', items: [
      ['/recipes/#drinks', 'Drinks recipes', 'Cocktails and soft drinks'],
      ['/recipes/cocktail-menu/', 'Cocktail Menu', 'The one to send guests'],
      ['/admin/bar-stock/', 'Bar Stock', 'Tick what\'s in'],
      ['/recipes/winter-solstice/', 'Winter Solstice', 'The party menu for guests'],
    ] },
    { id: 'household', label: 'Household', items: [
      ['/admin/shopping/', 'Shopping list', 'Shared, with voice'],
      ['/admin/cleaning/', 'Cleaning list', 'Who\'s doing what'],
      ['/admin/trips/', 'Trip planning', 'Checklists for trips away'],
      ['/admin/storage/', 'Room storage tracker', 'Temperature and humidity'],
      ['/admin/logstore/', 'Log store', 'Build guide'],
      ['/admin/minigolf/', 'Mini golf', 'Scorecard'],
    ] },
    { id: 'site', label: 'Site', items: [
      ['/admin/recipes/', 'Edit recipes', 'Add, change or delete'],
      ['/admin/photos/', 'Photos', 'Gallery uploads'],
      ['/admin/messages/', 'Messages', 'From the contact form'],
      ['/admin/sitemap/', 'Site map', 'Every page, with a link checker'],
      ['/gallery/', 'Photo gallery', 'The public page'],
      ['/', 'Home page', 'Back to the site'],
    ] },
  ];

  const here = location.pathname.replace(/\/?$/, '/');
  const css = `
  .anav { position: relative; z-index: 100; background: #2d4a3e; color: #f5f0e8; font: 500 15px/1.3 'DM Sans', -apple-system, sans-serif; text-align: left; }
  .anav.stick { position: sticky; top: 0; }
  .anav * { box-sizing: border-box; }
  .anav-in { max-width: 1100px; margin: 0 auto; padding: 0 1.25rem; display: flex; align-items: center; gap: 4px; }
  .anav a, .anav button { font: inherit; color: inherit; text-decoration: none; background: none; border: 0; cursor: pointer; }
  .anav-top { display: flex; align-items: center; gap: 7px; min-height: 48px; padding: 0 12px !important; border-radius: 0; white-space: nowrap; }
  .anav-top svg { flex: none; }
  .anav-top:hover, .anav-top[aria-expanded="true"] { background: rgba(255,255,255,0.12) !important; }
  .anav-top.on { box-shadow: inset 0 -3px 0 #d4a853; }
  .anav :focus-visible { outline: 2px solid #d4a853; outline-offset: -2px; }
  .anav .car { width: 9px; height: 9px; transition: transform .15s; opacity: .8; }
  .anav [aria-expanded="true"] .car { transform: rotate(180deg); }
  .anav-home { margin-left: -12px; }
  .anav-out { margin-left: auto; opacity: .85; }
  .anav-group { position: relative; }
  .anav-panel { position: absolute; top: 100%; left: 0; width: 300px; padding: 8px; background: #faf8f4; color: #2a2a2a; border: 1px solid rgba(45,74,62,0.2); border-top: 0; border-radius: 0 0 14px 14px; box-shadow: 0 14px 34px rgba(20,30,25,0.22); }
  .anav-panel.two { width: 560px; display: grid; grid-template-columns: 1fr 1fr; }
  .anav-panel[hidden] { display: none; }
  .anav-panel a, .anav-panel button { display: block; width: 100%; text-align: left; padding: 9px 12px; border-radius: 9px; }
  .anav-panel a:hover, .anav-panel button:hover { background: rgba(45,74,62,0.08); }
  .anav-panel a[aria-current] { background: rgba(212,168,83,0.22); }
  .anav-panel b { display: block; font-weight: 500; color: #2d4a3e; }
  .anav-panel span { display: block; font-weight: 400; font-size: 13px; color: #6b6b6b; }
  .anav-panel .anav-out2 { display: none; }
  @media (max-width: 720px) {
    .anav { font-size: 14.5px; }
    .anav-in { padding: 0 6px; gap: 0; justify-content: space-between; }
    .anav-home { margin-left: 0; }
    .anav-home span, .anav-in > .anav-out { display: none; }
    .anav-top { padding: 0 9px !important; gap: 5px; }
    .anav-group { position: static; }
    .anav-panel, .anav-panel.two { left: 0; right: 0; width: auto; max-height: calc(100vh - 60px); max-height: calc(100dvh - 60px); overflow-y: auto; }
    .anav-panel.two { grid-template-columns: 1fr 1fr; }
    .anav-panel a, .anav-panel button { padding: 10px; }
    .anav-panel .anav-out2 { display: block; }
  }
  @media (max-width: 370px) { .anav-top { padding: 0 6px !important; } }
  @media print { .anav { display: none; } }
  /* What the bar replaces on the pages themselves. */
  #mohome-back, .recipe-nav, .topbar .crumbs a[href="/admin/"], .topbar > .link-btn, a.home[href="/admin/"], a.home[href="/"] { display: none !important; }
  .site-header { padding-left: 2rem !important; }
  @media (max-width: 720px) { .site-header { padding-left: 1rem !important; } }
  .topbar .crumbs a[href="/admin/"] + a::before { content: none !important; }
  .topbar:not(:has(a:not([href="/admin/"]))) { display: none; }`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const caret = '<svg class="car" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M1.5 3.5 5 7l3.5-3.5"/></svg>';
  const link = ([h, t, d]) => '<a href="' + h + '"' + (h === here ? ' aria-current="page"' : '') + '><b>' + t + '</b><span>' + d + '</span></a>';
  const nav = document.createElement('nav');
  nav.className = 'anav'; nav.setAttribute('aria-label', 'Dashboard');
  nav.innerHTML = '<div class="anav-in">'
    + '<a class="anav-top anav-home' + (here === '/admin/' ? ' on' : '') + '" href="/admin/" aria-label="Dashboard"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="8" height="10" rx="1.5"/><rect x="13" y="3" width="8" height="6" rx="1.5"/><rect x="13" y="11" width="8" height="10" rx="1.5"/><rect x="3" y="15" width="8" height="6" rx="1.5"/></svg><span>Dashboard</span></a>'
    + MENU.map(m => '<div class="anav-group"><button type="button" class="anav-top' + (m.items.some(i => i[0] === here) ? ' on' : '') + '" aria-expanded="false" aria-controls="anav-' + m.id + '">' + m.label + caret + '</button>'
      + '<div class="anav-panel' + (m.items.length > 6 ? ' two' : '') + '" id="anav-' + m.id + '" hidden>' + m.items.map(link).join('')
      + (m.id === 'site' ? '<button type="button" class="anav-out2" data-out><b>Sign out</b></button>' : '') + '</div></div>').join('')
    + '<button type="button" class="anav-top anav-out" data-out>Sign out</button></div>';

  // Sit flush with the edges whatever padding the page puts on <body>.
  const bs = getComputedStyle(document.body);
  nav.style.margin = '-' + bs.paddingTop + ' -' + bs.paddingRight + ' ' + (parseFloat(bs.paddingTop) ? '1.5rem' : '0') + ' -' + bs.paddingLeft;
  document.body.prepend(nav);
  // The Dashboard keeps the bar in view; other pages have their own sticky headers.
  if (here === '/admin/') nav.classList.add('stick');

  const tops = [...nav.querySelectorAll('[aria-controls]')];
  function open(btn) {
    tops.forEach(b => {
      const on = b === btn && b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', on);
      document.getElementById(b.getAttribute('aria-controls')).hidden = !on;
    });
  }
  nav.addEventListener('click', async (e) => {
    const b = e.target.closest('[aria-controls]');
    if (b) return open(b);
    if (e.target.closest('[data-out]')) {
      try { await fetch('/api/signout', { method: 'POST', credentials: 'same-origin' }); } catch (err) {}
      // Stop Chrome signing straight back in the next time /signin/ is opened.
      try { if (navigator.credentials && navigator.credentials.preventSilentAccess) await navigator.credentials.preventSilentAccess(); } catch (err) {}
      location.href = '/';
    }
  });
  document.addEventListener('click', (e) => { if (!nav.contains(e.target)) open(null); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const b = tops.find(x => x.getAttribute('aria-expanded') === 'true');
    if (b) { open(null); b.focus(); }
  });
  window.addEventListener('pageshow', () => open(null));
})();
