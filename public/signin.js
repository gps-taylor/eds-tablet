/* Sign in and sign up live on their own page so Clerk can own the address bar here. */
(async () => {
  const box = document.querySelector('#auth'), fail = () => { box.innerHTML = '<h1>Sign-in didn’t load.</h1><p>Check your connection, then try again. A content blocker can also stop it.</p><p><a class="btn pri big" href="signin.html">Try again</a></p>'; };
  try { const P = JSON.parse(localStorage.getItem('visionaid.v2') || '{}'); document.documentElement.style.setProperty('--fs', [1, 1.14, 1.3][(P.size || 1) - 1] || 1); } catch (e) {}
  const script = (src, at) => new Promise((ok, no) => { const e = document.createElement('script'); e.src = src; e.async = true; for (const k in at) e.setAttribute(k, at[k]); e.onload = ok; e.onerror = no; document.head.append(e); });
  try {
    const cfg = await (await fetch('/api/config')).json(); if (!cfg.pk) throw 0; const host = atob(cfg.pk.split('_')[2]).replace(/\$$/, ''), at = { crossorigin: 'anonymous' }, up = new URLSearchParams(location.search).has('new') || new URLSearchParams(location.search).has('__clerk_ticket') && /sign_up/.test(location.search);
    const safe = u => /^https:\/\//.test(u || '') ? u : '', a = document.createElement('p'); [['terms', 'Terms'], ['privacy', 'Privacy']].forEach(([k, t]) => { if (safe(cfg[k])) { const l = document.createElement('a'); l.href = cfg[k]; l.textContent = t; l.className = 'lnk'; l.style.marginRight = '16px'; document.querySelector('#legal').append(l); } });
    await Promise.all([script(`https://${host}/npm/@clerk/ui@1.48.0/dist/ui.browser.js`, at), script(`https://${host}/npm/@clerk/clerk-js@6.50.6/dist/clerk.browser.js`, { ...at, 'data-clerk-publishable-key': cfg.pk })]);
    const o = { routing: 'hash', signInUrl: '/signin.html', signUpUrl: '/signin.html?new=1', fallbackRedirectUrl: '/#/start', signInFallbackRedirectUrl: '/#/start', signUpFallbackRedirectUrl: '/#/start' };
    await Clerk.load({ ui: { ClerkUI: window.__internal_ClerkUICtor }, telemetry: false, signInUrl: o.signInUrl, signUpUrl: o.signUpUrl, appearance: { variables: { colorPrimary: '#14202b', colorForeground: '#14202b', fontFamily: "AtkNext, system-ui, sans-serif", fontSize: '1rem', borderRadius: '14px' } } });
    if (Clerk.isSignedIn) return location.replace('/#/start'); box.innerHTML = '<div></div>'; Clerk[up ? 'mountSignUp' : 'mountSignIn'](box.firstChild, o);
  } catch (e) { fail(); }
})();
