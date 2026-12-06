/* AGORA — dictée du brief. Le texte reconnu arrive dans le champ et reste modifiable avant tout lancement.
   Rien n'est envoyé ni lancé par la dictée elle-même. Sans reconnaissance vocale, le bouton n'apparaît pas. */
(function () {
  'use strict';
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function attach(textarea, onSource) {
    if (!SR || !textarea || textarea.dataset.dictee) return;
    textarea.dataset.dictee = '1';
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn-ghost dictee'; btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg><span>Dicter</span>';
    textarea.insertAdjacentElement('afterend', btn);
    var rec = null, base = '';
    btn.addEventListener('click', function () {
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.lang = document.documentElement.lang === 'fr' ? 'fr-FR' : (navigator.language || 'fr-FR');
      rec.interimResults = true; rec.continuous = true;
      base = textarea.value ? textarea.value.replace(/\s*$/, ' ') : '';
      rec.onresult = function (e) {
        var t = ''; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
        textarea.value = (base + t).slice(0, +textarea.maxLength > 0 ? +textarea.maxLength : 8000);
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
      };
      rec.onend = function () { rec = null; btn.setAttribute('aria-pressed', 'false'); btn.querySelector('span').textContent = 'Dicter'; textarea.focus(); if (onSource) onSource('voix'); };
      rec.onerror = function () { if (rec) rec.stop(); };
      btn.setAttribute('aria-pressed', 'true'); btn.querySelector('span').textContent = 'Arrêter la dictée';
      rec.start();
    });
  }
  window.AgoraDictee = { attach: attach, available: !!SR };
})();
