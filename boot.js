/* Masque brièvement les textes pendant le chargement de data/site.json. */
document.documentElement.classList.add('wait');
setTimeout(function () { document.documentElement.classList.remove('wait'); }, 2500);
