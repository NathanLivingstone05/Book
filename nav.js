/* Nathan Livingstone — comportements partagés (navigation, verre, galerie, compteurs, âge). */
(() => {
  const root = document.documentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const reduceTransparency = matchMedia('(prefers-reduced-transparency: reduce)');
  const nav = document.getElementById('gnav');
  const menu = document.getElementById('gmenu');
  const burger = nav && nav.querySelector('.gnav-burger');
  const lnav = document.querySelector('.lnav');

  /* ---------- Menu mobile ---------- */
  let scrim = null;
  if (menu) {
    scrim = document.createElement('div');
    scrim.className = 'gmenu-scrim';
    scrim.setAttribute('aria-hidden', 'true');
    document.body.appendChild(scrim);
  }
  let savedY = 0;
  const isOpen = () => menu && menu.classList.contains('is-open');

  function setMenu(open) {
    if (!menu || !burger) return;
    menu.classList.toggle('is-open', open);
    scrim.classList.toggle('is-open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
    menu.inert = !open;
    // Verrouillage compatible iOS Safari (overflow:hidden seul ne bloque pas le scroll).
    if (open) {
      savedY = window.scrollY;
      setNavHidden(false);
      document.body.style.position = 'fixed';
      document.body.style.top = `-${savedY}px`;
      document.body.style.width = '100%';
      refreshGlass(menu);
    } else {
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.width = '';
      window.scrollTo({ top: savedY, behavior: 'instant' });
    }
  }

  if (menu && burger) {
    menu.inert = true;
    burger.addEventListener('click', () => setMenu(!isOpen()));
    scrim.addEventListener('click', () => setMenu(false));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen()) { setMenu(false); burger.focus(); }
    });
    matchMedia('(min-width: 834px)').addEventListener('change', (e) => { if (e.matches && isOpen()) setMenu(false); });
  }

  /* ---------- Barre globale : se cache en descendant, revient en remontant ---------- */
  function setNavHidden(hidden) {
    if (!nav) return;
    nav.classList.toggle('is-hidden', hidden);
    root.classList.toggle('gnav-hidden', hidden);
  }

  // Sentinelle juste avant la capsule locale : elle indique quand celle-ci est collée en haut.
  let sentinel = null;
  if (lnav) {
    sentinel = document.createElement('div');
    sentinel.setAttribute('aria-hidden', 'true');
    lnav.before(sentinel);
  }

  if (nav) {
    let lastY = window.scrollY;
    let ticking = false;
    const navTop = () => parseFloat(getComputedStyle(root).getPropertyValue('--nav-top')) || 10;
    const update = () => {
      const y = window.scrollY;
      const delta = y - lastY;
      if (!isOpen() && !reduceMotion.matches && Math.abs(delta) > 6) {
        if (delta > 0 && y > 160) setNavHidden(true);
        else if (delta < 0) setNavHidden(false);
        lastY = y;
      }
      if (y <= 160) setNavHidden(false);
      if (sentinel) lnav.classList.toggle('is-stuck', sentinel.getBoundingClientRect().top < navTop());
      ticking = false;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) { requestAnimationFrame(update); ticking = true; }
    }, { passive: true });
    nav.addEventListener('focusin', () => setNavHidden(false));
    update();
  }

  /* ---------- Navigation locale : section active ---------- */
  if (lnav && 'IntersectionObserver' in window) {
    const list = lnav.querySelector('.lnav-links');
    const links = [...lnav.querySelectorAll('.lnav-links a[href^="#"]')];
    const byId = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const link = byId.get(entry.target.id);
        if (!link) return;
        links.forEach((l) => l.removeAttribute('aria-current'));
        link.setAttribute('aria-current', 'true');
        if (list.scrollWidth > list.clientWidth) {
          list.scrollTo({
            left: link.offsetLeft - list.clientWidth / 2 + link.offsetWidth / 2,
            behavior: reduceMotion.matches ? 'auto' : 'smooth',
          });
        }
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    byId.forEach((_, id) => { const s = document.getElementById(id); if (s) spy.observe(s); });
  }

  /* ---------- Liquid Glass : réfraction des bords (Chromium uniquement) ----------
     Une carte de déplacement décale le fond vers l'intérieur dans une bande proche du
     bord : les contours « plient » la lumière, le centre reste net. Ailleurs, le verre
     reste un flou avec bord lumineux et reflet, qui se suffit à lui-même. */
  const NS = 'http://www.w3.org/2000/svg';
  const brands = navigator.userAgentData && navigator.userAgentData.brands;
  const canRefract = !!(brands && brands.some((b) => /Chromium/.test(b.brand)));
  const glassTargets = [];
  let defs = null;

  function rimMap(w, h, radius, band) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(w, h);
    const d = img.data;
    const hx = w / 2, hy = h / 2, r = Math.min(radius, hx, hy);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const px = x + 0.5 - hx, py = y + 0.5 - hy;
        const qx = Math.abs(px) - (hx - r), qy = Math.abs(py) - (hy - r);
        let dist, nx, ny;
        if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy); dist = l - r; nx = qx / l; ny = qy / l; }
        else if (qx > qy) { dist = qx - r; nx = 1; ny = 0; }
        else { dist = qy - r; nx = 0; ny = 1; }
        nx *= px < 0 ? -1 : 1; ny *= py < 0 ? -1 : 1;
        const inside = -dist;
        let m = 0;
        if (inside >= 0 && inside < band) { const t = 1 - inside / band; m = t * t; }
        const i = (y * w + x) * 4;
        d[i] = 128 - nx * m * 127;
        d[i + 1] = 128 - ny * m * 127;
        d[i + 2] = 128;
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL();
  }

  function filterFor(id) {
    if (!defs) {
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
      svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
      defs = document.createElementNS(NS, 'defs');
      svg.appendChild(defs);
      document.body.appendChild(svg);
    }
    let f = document.getElementById(id);
    if (!f) {
      f = document.createElementNS(NS, 'filter');
      f.id = id;
      f.setAttribute('filterUnits', 'userSpaceOnUse');
      f.setAttribute('color-interpolation-filters', 'sRGB');
      const map = document.createElementNS(NS, 'feImage');
      map.setAttribute('result', 'map');
      map.setAttribute('preserveAspectRatio', 'none');
      const disp = document.createElementNS(NS, 'feDisplacementMap');
      disp.setAttribute('in', 'SourceGraphic');
      disp.setAttribute('in2', 'map');
      disp.setAttribute('xChannelSelector', 'R');
      disp.setAttribute('yChannelSelector', 'G');
      f.append(map, disp);
      defs.appendChild(f);
    }
    return f;
  }

  function refreshGlass(el) {
    const target = glassTargets.find((t) => t.el === el);
    if (!target) return;
    if (!canRefract || reduceTransparency.matches) { el.style.removeProperty('backdrop-filter'); return; }
    const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
    if (!w || !h) return;
    const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    const band = Math.max(8, Math.min(18, Math.min(w, h) * 0.3));
    const f = filterFor(target.id);
    const map = f.querySelector('feImage');
    [f, map].forEach((n) => { n.setAttribute('x', '0'); n.setAttribute('y', '0'); n.setAttribute('width', w); n.setAttribute('height', h); });
    map.setAttribute('href', rimMap(w, h, radius, band));
    f.querySelector('feDisplacementMap').setAttribute('scale', Math.round(band * 1.2));
    el.style.setProperty('backdrop-filter', `url(#${target.id}) blur(${target.blur}px) saturate(180%)`);
  }

  if (canRefract) {
    [
      [nav, 'lg-gnav', 20],
      [lnav && lnav.querySelector('.lnav-inner'), 'lg-lnav', 20],
      [menu, 'lg-gmenu', 24],
    ].forEach(([el, id, blur]) => { if (el) glassTargets.push({ el, id, blur }); });
    const ro = new ResizeObserver((entries) => entries.forEach((e) => refreshGlass(e.target)));
    glassTargets.forEach((t) => { ro.observe(t.el); refreshGlass(t.el); });
    reduceTransparency.addEventListener('change', () => glassTargets.forEach((t) => refreshGlass(t.el)));
  }

  /* ---------- Galeries horizontales ---------- */
  document.querySelectorAll('[data-gallery]').forEach((gallery) => {
    const track = gallery.querySelector('.gallery-track');
    const buttons = gallery.querySelectorAll('[data-dir]');
    if (!track) return;
    const step = () => {
      const item = track.querySelector('.gallery-item');
      const gap = parseFloat(getComputedStyle(track).columnGap) || 20;
      return item ? item.getBoundingClientRect().width + gap : track.clientWidth * 0.8;
    };
    const sync = () => {
      const max = track.scrollWidth - track.clientWidth - 2;
      buttons.forEach((b) => { b.disabled = Number(b.dataset.dir) < 0 ? track.scrollLeft <= 2 : track.scrollLeft >= max; });
    };
    buttons.forEach((b) => b.addEventListener('click', () => {
      track.scrollBy({ left: step() * Number(b.dataset.dir), behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    }));
    track.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
    window.addEventListener('resize', sync);
    sync();
  });

  /* ---------- Carrousel défilant : piste dupliquée, pause au survol, bouton pause ---------- */
  document.querySelectorAll('[data-marquee]').forEach((mq) => {
    const track = mq.querySelector('.mq-track');
    const toggle = mq.parentElement.querySelector('.mq-toggle');
    if (!track || reduceMotion.matches) return;
    [...track.children].forEach((li) => {
      const clone = li.cloneNode(true);
      clone.setAttribute('aria-hidden', 'true');
      clone.querySelectorAll('img').forEach((img) => { img.alt = ''; img.removeAttribute('fetchpriority'); });
      track.appendChild(clone);
    });
    const setDuration = () => {
      mq.style.setProperty('--mq-duration', `${Math.max(30, track.scrollWidth / 2 / 45)}s`);
    };
    setDuration();
    window.addEventListener('resize', setDuration);
    mq.classList.add('is-running');
    if (toggle) {
      toggle.hidden = false;
      toggle.addEventListener('click', () => {
        const paused = mq.classList.toggle('is-paused');
        toggle.classList.toggle('is-paused', paused);
        toggle.setAttribute('aria-label', paused ? 'Reprendre le défilement' : 'Mettre le défilement en pause');
      });
    }
    new IntersectionObserver(([entry]) => mq.classList.toggle('is-offscreen', !entry.isIntersecting)).observe(mq);
  });

  /* ---------- Vidéo : lecture seulement à l'écran, jamais seule en mouvement réduit ---------- */
  document.querySelectorAll('video[data-autoplay]').forEach((video) => {
    const btn = video.parentElement.querySelector('.video-toggle');
    let userPaused = reduceMotion.matches;
    const sync = () => {
      if (!btn) return;
      btn.classList.toggle('is-paused', video.paused);
      btn.setAttribute('aria-label', video.paused ? 'Lire la vidéo' : 'Mettre la vidéo en pause');
    };
    const play = () => { video.play().catch(() => {}); };
    if (btn) {
      btn.addEventListener('click', () => {
        if (video.paused) { userPaused = false; play(); } else { userPaused = true; video.pause(); }
      });
    }
    video.addEventListener('play', sync);
    video.addEventListener('pause', sync);
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !userPaused) play();
      else if (!entry.isIntersecting) video.pause();
    }, { threshold: 0.4 }).observe(video);
    sync();
  });

  /* ---------- Âge calculé à partir de la date de naissance ---------- */
  document.querySelectorAll('[data-birthdate]').forEach((el) => {
    const birth = new Date(`${el.dataset.birthdate}T00:00:00`);
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    const m = now.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age -= 1;
    el.textContent = age;
  });

  document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

  /* ---------- Compteurs (valeur finale déjà dans le HTML) ---------- */
  const counters = document.querySelectorAll('[data-count]');
  if (counters.length && !reduceMotion.matches && 'IntersectionObserver' in window) {
    const fmt = new Intl.NumberFormat('fr-FR');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        const el = entry.target;
        const target = Number(el.dataset.count);
        const start = performance.now();
        const duration = 1300;
        const step = (now) => {
          const p = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - p, 3);
          el.textContent = fmt.format(Math.round(target * eased));
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    }, { threshold: 0.6 });
    counters.forEach((el) => io.observe(el));
  }
})();
