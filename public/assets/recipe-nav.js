/* Recipe book navigation — the row of big buttons under the header on
 * /recipes/ and its sub-pages.
 *
 * Only Recipes, Drinks, Cocktail Menu and Meal Builder are listed. Everything
 * else about food is signed in only and is reached from the Dashboard's menus
 * (public/admin/nav.js). There is deliberately no link to the Dashboard here:
 * the way in is the home page. On /admin/ pages this menu isn't drawn.
 *
 * Every page loads this one file, so the buttons are the same everywhere:
 * add or rename a destination here, not in the pages.
 *
 * Usage: <nav class="recipe-nav" id="recipeNav" data-current="combinator"></nav>
 *        <script src="/assets/recipe-nav.js"></script>
 * The script must come straight after the <nav> so the buttons are drawn
 * before first paint. The colours come from each page's own CSS variables.
 *
 * Recipes and Drinks are tabs inside /recipes/. On /recipes/ itself a click
 * calls the page's switchToPage() instead of reloading. */
(function () {
  const svg = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const ITEMS = [
    { id: 'recipes',    label: 'Recipes',      href: '/recipes/',            tab: true,
      icon: svg('<path d="M12 6.5C10.2 5 7.6 4.5 4 4.5v13c3.6 0 6.2.5 8 2 1.8-1.5 4.4-2 8-2v-13c-3.6 0-6.2.5-8 2Z"/><path d="M12 6.5v13"/>') },
    { id: 'drinks',     label: 'Drinks',       href: '/recipes/#drinks',     tab: true,
      icon: svg('<path d="M5 4h14l-7 8z"/><path d="M12 12v7"/><path d="M8 20h8"/>') },
    { id: 'menu',       label: 'Cocktail Menu', href: '/recipes/cocktail-menu/',
      icon: svg('<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M9 16h4"/>') },
    { id: 'combinator', label: 'Meal Builder', href: '/recipes/combinator/',
      icon: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>') },
  ];

  const css = `
  .recipe-nav { background: var(--bg); border-bottom: 1px solid var(--border); padding: 14px 2rem; }
  .recipe-nav-inner { max-width: 1100px; margin: 0 auto; display: grid; grid-template-columns: repeat(${ITEMS.length}, minmax(0, 1fr)); gap: 10px; }
  .recipe-nav a { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; min-height: 84px; padding: 12px 6px; text-align: center; text-decoration: none; background: var(--surface); color: var(--text); border: 1px solid var(--border); border-radius: var(--radius-lg); font-family: 'DM Sans', sans-serif; font-size: 13.5px; font-weight: 500; line-height: 1.2; transition: background 0.15s, border-color 0.15s, transform 0.15s, box-shadow 0.15s; }
  .recipe-nav a svg { width: 26px; height: 26px; color: var(--accent); flex-shrink: 0; }
  .recipe-nav a:hover { transform: translateY(-2px); box-shadow: 0 6px 18px rgba(20,16,12,0.08); border-color: var(--accent); }
  .recipe-nav a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .recipe-nav a.active { background: var(--accent); border-color: var(--accent); color: #fff; }
  .recipe-nav a.active svg { color: #fff; }
  @media (max-width: 720px) {
    .recipe-nav { padding: 10px 1rem; }
    .recipe-nav-inner { gap: 6px; }
    .recipe-nav a { min-height: 68px; padding: 8px 4px; font-size: 12px; gap: 5px; }
    .recipe-nav a svg { width: 22px; height: 22px; }
  }
  @media print { .recipe-nav { display: none; } }`;

  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  const nav = document.getElementById('recipeNav');
  if (!nav) return;
  nav.setAttribute('aria-label', 'Recipe book');

  function setCurrent(id) {
    nav.querySelectorAll('a').forEach(a => {
      const on = a.dataset.id === id;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  window.setRecipeNavCurrent = setCurrent;
  if (/^\/admin(\/|$)/.test(location.pathname)) { nav.hidden = true; return; }

  nav.innerHTML = '<div class="recipe-nav-inner">' + ITEMS.map(it =>
    '<a href="' + it.href + '" data-id="' + it.id + '"' + (it.tab ? ' data-tab="1"' : '') + '>' + it.icon + '<span>' + it.label + '</span></a>'
  ).join('') + '</div>';
  setCurrent(nav.dataset.current);

  // On /recipes/ the tab buttons switch in place rather than reloading.
  nav.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-tab]');
    if (!a || typeof window.switchToPage !== 'function') return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    history.replaceState(null, '', a.getAttribute('href'));
    window.switchToPage(a.dataset.id);
  });
})();
