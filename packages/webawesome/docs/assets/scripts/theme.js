import { doViewTransition } from '../scripts/view-transitions.js';

//
// Updates the theme when a theme selector changes
//
async function updateTheme(value, isInitialLoad = false) {
  const body = document.body;

  // Get brand and palette from the selected option, falling back to the saved values on pages without a
  // theme selector so visiting them doesn't reset the user's choice
  const themeSelector = document.querySelector('.theme-selector');
  const selectedOption = themeSelector?.querySelector(`wa-dropdown-item[value="${value}"]`);
  let brand = selectedOption?.getAttribute('data-brand') || localStorage.getItem('brand') || 'blue';
  let palette = selectedOption?.getAttribute('data-palette') || localStorage.getItem('palette') || 'default';

  if (selectedOption) {
    const themeName = selectedOption.textContent.trim();
    document.querySelectorAll('.theme-tooltip .tooltip-value').forEach(el => (el.textContent = themeName));
  }

  if (!isInitialLoad) {
    // Disable tooltip during theme transition
    document.querySelectorAll('.theme-tooltip').forEach(tooltip => (tooltip.disabled = true));

    // Add fade-out class
    body.classList.add('theme-transitioning');

    // Wait for fade-out to complete
    await new Promise(resolve => {
      const handleTransitionEnd = event => {
        if (event.target === body && event.propertyName === 'opacity') {
          body.removeEventListener('transitionend', handleTransitionEnd);
          resolve();
        }
      };
      body.addEventListener('transitionend', handleTransitionEnd);
    });
  }

  // Handle site theme vs regular theme
  let href = `/dist/styles/themes/${value}.bundled.css`;

  if (document.querySelector('wa-page')?.dataset.pageType === 'site') {
    brand = 'orange';
    href = '/assets/styles/theme-site.css';
    palette = 'default';
    value = 'site';
  } else {
    localStorage.setItem('brand', brand);
    localStorage.setItem('palette', palette);
    localStorage.setItem('theme', value);
    setCookie({ name: 'webawesome_brand', value: brand });
    setCookie({ name: 'webawesome_palette', value: palette });
    setCookie({ name: 'webawesome_theme', value });
  }

  // A page can pin its brand with data-page-brand on <wa-page> (e.g. Create stays orange). This gets applied after
  // persistence so the pin never overwrites the user's saved brand choice.
  const pageBrand = document.querySelector('wa-page')?.dataset.pageBrand;
  if (pageBrand) {
    brand = pageBrand;
  }

  // Update theme classes
  const htmlElement = document.documentElement;
  const classesToRemove = Array.from(htmlElement.classList).filter(
    className =>
      className.startsWith('wa-theme-') || className.startsWith('wa-brand-') || className.startsWith('wa-palette-'),
  );
  const themeStylesheet = document.getElementById('theme-stylesheet');
  // `import.meta.resolve` applies the page's import map. Where the server adds one (webawesome-app), it answers with
  // the content-hashed URL the server rendered the page with; everywhere else it answers with the URL as written.
  href = import.meta.resolve?.(href) ?? new URL(href, location.href).href;

  await doViewTransition(() => {
    // Update the theme. Assigning the URL it already has would fetch the stylesheet again.
    if (themeStylesheet && themeStylesheet.href !== href) {
      themeStylesheet.href = href;
    }

    htmlElement.classList.remove(...classesToRemove);

    // Add the new theme, brand, and palette classes
    htmlElement.classList.add(`wa-theme-${value}`);
    htmlElement.classList.add(`wa-brand-${brand}`);
    htmlElement.classList.add(`wa-palette-${palette}`);

    // Sync all theme selectors
    document.querySelectorAll('.theme-selector').forEach(el => {
      el.value = value;
      el.setAttribute('value', value);
    });
  });

  if (!isInitialLoad) {
    // Remove transition class and re-enable tooltip after view transition completes
    body.classList.remove('theme-transitioning');

    document.querySelectorAll('.theme-tooltip').forEach(tooltip => (tooltip.disabled = false));
  }
}

// Handle changes
document.addEventListener('input', event => {
  if (event.target.matches('.theme-selector')) {
    updateTheme(event.target.value);
  }
});

// Initialize
function initializeTheme() {
  const savedTheme = localStorage.getItem('theme') || 'default';
  updateTheme(savedTheme, true);
}

initializeTheme();

document.addEventListener('turbo:render', initializeTheme);
