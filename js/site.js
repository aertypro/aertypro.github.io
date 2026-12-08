/*
  Site-wide settings. Fill these two in and every page picks them up.
    GOATCOUNTER_CODE  the code from your GoatCounter site, e.g. "hanklee" for hanklee.goatcounter.com
    BUTTONDOWN_USER   your Buttondown username, the last part of buttondown.com/<username>
  Leave one empty and that feature stays off: no analytics script loads, and newsletter forms
  show as "opening soon" instead of sending anywhere.
*/
var SITE = {
  GOATCOUNTER_CODE: 'aertypro',
  BUTTONDOWN_USER: 'aertypro'
};

(function () {
  'use strict';

  /* Analytics: GoatCounter (no cookies). Skipped for visitors who send Do Not Track
     or Global Privacy Control, and on local previews. */
  var optedOut = navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true;
  var isLive = /\.github\.io$/.test(location.hostname);
  if (SITE.GOATCOUNTER_CODE && isLive && !optedOut) {
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://gc.zgo.at/count.js';
    s.setAttribute('data-goatcounter', 'https://' + SITE.GOATCOUNTER_CODE + '.goatcounter.com/count');
    document.head.appendChild(s);
  }

  /* Newsletter forms: any <form class="nl-form"> on the page. */
  function wire() {
    var forms = document.querySelectorAll('form.nl-form');
    for (var i = 0; i < forms.length; i++) {
      var f = forms[i], btn = f.querySelector('button'), input = f.querySelector('input[type=email]'), note = f.parentNode.querySelector('.nl-status');
      if (!SITE.BUTTONDOWN_USER) {
        input.disabled = true; btn.disabled = true; btn.textContent = 'Opening soon';
        input.placeholder = 'Newsletter opening soon';
        continue;
      }
      f.action = 'https://buttondown.com/api/emails/embed-subscribe/' + encodeURIComponent(SITE.BUTTONDOWN_USER);
      f.method = 'post';
      f.target = '_blank';
      f.addEventListener('submit', function (e) {
        var n = this.parentNode.querySelector('.nl-status');
        if (n) n.textContent = 'Almost done: check your inbox to confirm your subscription.';
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
