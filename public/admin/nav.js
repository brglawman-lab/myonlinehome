/* The menu bar on every /admin/ page (except the Cookbook, which fills the
 * screen): menus that open on a tap, plus the Dashboard link.
 *
 * MENU is the one list of what is where: the Dashboard (public/admin/index.html)
 * draws its buttons from it too. Each entry is [address, name, short note, icon].
 * Add or rename a page here and both change; then add it to /admin/sitemap/.
 * Leave out anything the public pages already link to (the recipe book, Drinks,
 * Cocktail Menu, Meal Builder, Winter Solstice, the gallery).
 *
 * Usage: <script src="/admin/nav.js"></script> as the first thing in <body>.
 * It hides each page's own "← Dashboard" link and Sign out, which it replaces. */
(function () {
  const MENU = window.ADMIN_MENU = [
    { id: 'food', label: 'Food', items: [
      ['/admin/cookbook/', 'The Cookbook', 'Open the book', '<path d="M12 6.5C10.2 5 7.6 4.5 4 4.5v13c3.6 0 6.2.5 8 2 1.8-1.5 4.4-2 8-2v-13c-3.6 0-6.2.5-8 2Z"/><path d="M12 6.5v13"/>'],
      ['/admin/jodie/', 'What does Jodie want?', 'Pick a mood', '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.9"/><path d="M12 17h.01"/>'],
      ['/admin/benicity/', 'Benicity Cloake', 'The testing kitchen', '<path d="M5 11h14v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M3 11h18"/><path d="M9 4v3M12 3v4M15 4v3"/>'],
      ['/admin/inspiration/', 'Inspiration', 'New recipes online', '<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.8V16h5v-.3c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3Z"/>'],
      ['/admin/seasonal/', 'Seasonal', 'Fruit and veg by month', '<path d="M5 19c0-8 5-14 14-14 0 9-6 14-14 14Z"/><path d="M5 19 13 11"/>'],
      ['/admin/foraging/', 'Foraging', 'What to pick, and when', '<path d="M4 12a8 5 0 0 1 16 0Z"/><path d="M10 12v6a2 2 0 0 0 4 0v-6"/>'],
      ['/admin/food-storage/', 'Food Storage', 'How to keep things', '<path d="M4 4h16v4H4z"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8"/><path d="M9 12h6"/>'],
      ['/admin/bar-stock/', 'Bar Stock', 'What\'s in', '<path d="M10 2h4v4l1.5 2.5V21a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V8.5L10 6z"/><path d="M8.5 13h7"/>'],
      ['/markets/', 'UK Food Markets', 'Markets and festivals', '<path d="M4 9.5 5.5 4h13L20 9.5"/><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0"/><path d="M5.5 12.5V20h13v-7.5"/>'],
    ] },
    { id: 'household', label: 'Household', items: [
      ['/admin/shopping/', 'Shopping list', 'The shared list', '<path d="M3 4h2l2.4 11h10.2L20 7.5H6"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="16.5" cy="19.5" r="1.4"/>'],
      ['/admin/cleaning/', 'Cleaning list', 'Who\'s doing what', '<path d="m4 7 1.8 1.8L9 5.5"/><path d="M12.5 7H20"/><path d="m4 16.5 1.8 1.8L9 15"/><path d="M12.5 16.5H20"/>'],
      ['/admin/#bins', 'Bin day', 'Which bin, and when', '<path d="M4 7h16"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/><path d="M10 11v5M14 11v5"/>'],
      ['/admin/trips/', 'Trip planning', 'Checklists', '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/><path d="M8 8v12M16 8v12"/>'],
      ['/admin/storage/', 'Room storage tracker', 'Temperature and humidity', '<path d="M14 14.5V5a2 2 0 0 0-4 0v9.5a4 4 0 1 0 4 0Z"/><path d="M12 9v8"/>'],
      ['/admin/home-gallery/', 'Home Gallery', 'The framed prints', '<rect x="3" y="4" width="8" height="10" rx="1"/><rect x="14" y="4" width="7" height="6" rx="1"/><rect x="14" y="13" width="7" height="7" rx="1"/><path d="M5 18h4"/>'],
      ['/admin/moles/', 'Mole Check', 'Compare skin photos', '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/><circle cx="10.5" cy="10.5" r="1.6"/>'],
      ['/admin/logstore/', 'Log store', 'Build guide', '<circle cx="7" cy="16" r="3.5"/><circle cx="17" cy="16" r="3.5"/><circle cx="12" cy="7.5" r="3.5"/>'],
    ] },
    { id: 'site', label: 'Site', items: [
      ['/admin/recipes/', 'Edit recipes', 'Add, change or delete', '<path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z"/><path d="m13.5 7 3.5 3.5"/>'],
      ['/admin/photos/', 'Photos', 'Add to the gallery', '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.6"/><path d="m4 17 5-4 3.5 3 3-2.5L20 17"/>'],
      ['/admin/messages/', 'Messages', 'From the contact form', '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>'],
      ['/admin/sitemap/', 'Site map', 'Every page and link', '<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M6 16v-4h12v4"/>'],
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
    .anav-in > .anav-out { display: none; }
    .anav-top { padding: 0 9px !important; gap: 5px; }
    .anav-group { position: static; }
    .anav-panel, .anav-panel.two { left: 0; right: 0; width: auto; max-height: calc(100vh - 60px); max-height: calc(100dvh - 60px); overflow-y: auto; }
    .anav-panel.two { grid-template-columns: 1fr 1fr; }
    .anav-panel a, .anav-panel button { padding: 10px; }
    .anav-panel .anav-out2 { display: block; }
  }
  @media (max-width: 380px) { .anav-home span { display: none; } }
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
      + (m.id === 'site' ? '<a href="/"><b>Leave the dashboard</b><span>Back to the home page</span></a><button type="button" class="anav-out2" data-out><b>Sign out</b></button>' : '') + '</div></div>').join('')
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
  nav.addEventListener('click', (e) => { if (e.target.closest('.anav-panel a')) open(null); });
  document.addEventListener('click', (e) => { if (!nav.contains(e.target)) open(null); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const b = tops.find(x => x.getAttribute('aria-expanded') === 'true');
    if (b) { open(null); b.focus(); }
  });
  window.addEventListener('pageshow', () => open(null));
})();
