// Fills the shared brand header (logo, name, link home) from toolkit.js.
// Pages below the root set <body data-root="../"> so paths resolve.
(function () {
  const brand = window.TOOLKIT && window.TOOLKIT.brand;
  if (!brand) return;
  const root = document.body.dataset.root || '';
  const name = document.getElementById('brand-name');
  const logo = document.getElementById('brand-logo');
  const home = document.getElementById('brand-home');
  if (name) name.textContent = brand.name;
  if (logo && brand.logo) logo.src = root + brand.logo;
  if (home) home.href = root || './';
})();
