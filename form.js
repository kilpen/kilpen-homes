(() => {
  const form = document.getElementById('form');
  const msg = form.querySelector('.msg');
  const button = form.querySelector('button');
  const id = crypto.randomUUID(); // same id on a retry, so a repair is never filed twice

  // The chosen home gives the state. Show only that state's rights notice (both until a home is chosen).
  const home = form.elements.home, state = form.elements.state;
  function setState() {
    if (!state) return;
    state.value = home.selectedOptions[0]?.dataset.state || '';
    form.querySelectorAll('p[data-state]').forEach((p) => { p.hidden = !!state.value && p.dataset.state !== state.value; });
  }
  home?.addEventListener('change', setState);
  window.addEventListener('pageshow', setState); // the browser may restore an earlier choice

  // A link such as apply.html?home=upper fills in the home for the applicant.
  const want = new URLSearchParams(location.search).get('home');
  if (want && form.elements.home) fetch('homes.json').then((r) => r.json()).then((all) => {
    const h = Object.hasOwn(all, want) && all[want];
    if (!h || home.value) return;
    home.value = h.home;
    if (home.selectedOptions[0]?.disabled) home.value = ''; // not open to rent
    if (home.value === h.home) remember(want, h);
    setState();
  }).catch(() => {});

  // Keep the visitor's place: say which home the form is for, and offer the way back to its page before and after sending.
  function remember(key, h) {
    const link = () => Object.assign(document.createElement('a'), { href: h.page, textContent: h.home });
    const top = document.querySelector('[data-for]');
    if (top) { top.append('For ', link(), '. Change it below if that is not right.'); top.hidden = false; }
    const back = document.querySelector('[data-back]');
    if (back) { back.append('You were looking at ', link(), '.'); back.hidden = false; }
    document.querySelectorAll('a[data-keep-home]').forEach((a) => { a.href = `${a.getAttribute('href')}?home=${encodeURIComponent(key)}`; });
  }

  // Shrinking a photo also drops the location stored inside it.
  async function shrink(file) {
    try {
      const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const k = Math.min(1, 1800 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85)) || file;
    } catch { return file; }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.textContent = '';
    setState();
    const data = new FormData(form);
    const photos = data.getAll('photos').filter((f) => f.size);
    data.delete('photos');
    if (photos.length > 5) { msg.textContent = 'Choose up to 5 photos.'; return; }
    if (!data.get('cf-turnstile-response')) { msg.textContent = 'Wait for the security check above the button to finish, then send again.'; return; }
    const label = button.textContent;
    button.disabled = true; button.textContent = 'Sending…';
    try {
      data.set('id', id);
      for (const [i, p] of photos.entries()) {
        const small = await shrink(p);
        if (small.size > 10 * 1024 * 1024) throw new Error(`“${p.name}” is too large. Choose a smaller photo.`);
        data.append(`photo${i}`, small, small === p ? p.name : `photo-${i + 1}.jpg`);
      }
      let res;
      try { res = await fetch(form.action, { method: 'POST', body: data }); }
      catch { throw new Error('This did not send. Check your connection and try again.'); }
      const reply = await res.json().catch(() => ({}));
      if (!res.ok || !reply.ok) throw new Error(reply.error || 'This did not send. Try again in a few minutes.');
      document.querySelector('.call')?.remove();
      form.hidden = true;
      document.body.classList.add('sent');
      const done = document.getElementById('done');
      done.hidden = false; done.focus(); window.scrollTo(0, 0);
    } catch (err) {
      msg.textContent = err.message;
      window.turnstile?.reset(); // each check works once
    } finally { button.disabled = false; button.textContent = label; }
  });
})();
