/*
 * script.js — lightweight vanilla replacement for the original React/GSAP runtime.
 * It drives the same classes and inline styles the original app toggled:
 * scroll-scene progress (data-in / data-out → .is-in / .is-past), char reveals,
 * focus text, decode text, route, typed logs, statement zoom, layer stack,
 * chapter indicator / dots / mobile menu (pixel canvas), contact dialog (light canvas),
 * Lenis smooth scroll, pixel-wave chapter jumps, hover scramble, hero shell and the footer wordmark.
 * The WebGL background lives in scene.js and talks to this file through window.SpaceStage / window.SiteNav.
 */
(() => {
  'use strict';

  const html = document.documentElement;
  const page = document.querySelector('.page');
  const mobileMq = window.matchMedia('(max-width: 900px)');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const EASE = 'cubic-bezier(.16, 1, .3, 1)';
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const SCRAMBLE = '░▒▓▌▐▀▄';

  /* ------------------------------------------------------- hero shell (main.js P/F) */
  const SHELL_HOLD = 2600;
  const shell = document.querySelector('.shell');
  if (shell) {
    if (window.location.hash.length > 1 || window.scrollY > 0) shell.remove();
    else {
      html.classList.add('hero-shown');
      html.dataset.shell = 'live';
      const events = ['wheel', 'touchstart', 'pointerdown', 'keydown', 'scroll'];
      let timer = 0;
      const done = () => {
        clearTimeout(timer);
        events.forEach((e) => window.removeEventListener(e, done));
        shell.remove();
        html.dataset.shell = 'done';
        setTimeout(() => delete html.dataset.shell, 2000);
      };
      const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;
      timer = setTimeout(done, Math.max(0, fcp + SHELL_HOLD - performance.now()));
      events.forEach((e) => window.addEventListener(e, done, { passive: true, once: true }));
    }
  }

  /* ------------------------------------------------------------- Lenis (navigation Jc) */
  let lenis = null;
  if (typeof window.Lenis === 'function') {
    const isMouseWheel = (e) => {
      const t = e.wheelDeltaY;
      return e.deltaMode === 2 || !t || !e.deltaY || t === -3 * e.deltaY ? false : t % 120 === 0 || Math.abs(Math.abs(t / e.deltaY) - 1.2) < 0.05;
    };
    const LERP = 0.07, WHEEL = 0.7;
    lenis = new window.Lenis({
      lerp: LERP,
      wheelMultiplier: WHEEL,
      touchMultiplier: 0.85,
      smoothWheel: !reduced,
      virtualScroll: (e) => {
        const wheel = e.event.type === 'wheel' && isMouseWheel(e.event);
        if (wheel) e.deltaY *= 2.2 / WHEEL;
        lenis.options.lerp = wheel ? 0.08 : LERP;
        return true;
      },
    });
    const loop = (t) => { lenis.raf(t); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  const lockScroll = (on) => { if (lenis) on ? lenis.stop() : lenis.start(); html.classList.toggle('is-locked', on); }; // Yc
  const jumpTo = (y) => { if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y); }; // Xc

  /* ------------------------------------------------------- hover scramble (ContactDialog hn) */
  function scrambleLabel(host) {
    if (reduced) return;
    const el = host.querySelector('[data-label]');
    if (!el) return;
    const text = el.dataset.label || el.textContent || '';
    el.dataset.label = text;
    cancelAnimationFrame(el._scr);
    el.style.width = `${el.getBoundingClientRect().width}px`;
    const start = performance.now(), dur = 600;
    let last = 0, noise = '';
    const tick = (now) => {
      const t = Math.min(1, (now - start) / dur);
      const shown = Math.floor(t * text.length);
      if (now - last > 50 || !noise) {
        last = now;
        noise = [...text].map((ch) => (ch === ' ' ? ' ' : SCRAMBLE[(Math.random() * SCRAMBLE.length) | 0])).join('');
      }
      el.textContent = text.slice(0, shown) + noise.slice(shown);
      if (t < 1) el._scr = requestAnimationFrame(tick);
      else { el.textContent = text; el.style.width = ''; }
    };
    el._scr = requestAnimationFrame(tick);
  }
  document.querySelectorAll('.btn, .nav-links__item').forEach((el) => {
    if (el.classList.contains('exhibit-cursor')) return;
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') scrambleLabel(el); });
  });

  /* ---------------------------------------------------------------- chars */
  const CHAR_BASE = 'position: relative; display: inline-block;';
  const CHAR_HIDDEN = ' translate: none; rotate: none; scale: none; filter: blur(6px); opacity: 0; transform: translate(0%, 100%);';

  function splitChars(root, hidden) {
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/( )/).forEach((part) => {
            if (!part) return;
            if (part === ' ') { frag.append(' '); return; }
            const word = document.createElement('div');
            if (hidden) word.setAttribute('aria-hidden', 'true');
            word.style.cssText = CHAR_BASE;
            for (const ch of part) {
              const c = document.createElement('div');
              if (hidden) c.setAttribute('aria-hidden', 'true');
              c.style.cssText = CHAR_BASE + (hidden ? CHAR_HIDDEN : '');
              c.textContent = ch;
              word.append(c);
            }
            frag.append(word);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) {
          walk(n);
        }
      });
    };
    root.querySelectorAll('.emerge-line').forEach(walk);
    return [...root.querySelectorAll('.emerge-line div > div')];
  }

  function revealChars(chars, show) {
    chars.forEach((c, i) => {
      c.style.transition = show
        ? `opacity .9s ${EASE} ${i * 18}ms, filter .9s ${EASE} ${i * 18}ms, transform 1.2s ${EASE} ${i * 18}ms`
        : 'opacity .6s, filter .6s, transform .6s';
      c.style.opacity = show ? '1' : '0';
      c.style.filter = show ? 'blur(0px)' : 'blur(6px)';
      c.style.transform = show ? 'translate(0%, 0%)' : 'translate(0%, 100%)';
    });
  }

  // Hero title: visible chars with the intro "shell" animation.
  const heroTitle = document.querySelector('.hero__title');
  if (heroTitle) {
    const chars = splitChars(heroTitle, false);
    if (!reduced && !html.classList.contains('hero-shown')) {
      chars.forEach((c, i) => c.animate(
        [{ opacity: 0, filter: 'blur(6px)', transform: 'translateY(100%)' }, { opacity: 1, filter: 'blur(0px)', transform: 'none' }],
        { duration: 1400, delay: i * 22, easing: 'cubic-bezier(.215,.61,.355,1)', fill: 'backwards' }
      ));
    }
  }

  /* --------------------------------------------------------- layer hooks */
  const hooks = new Map(); // element -> { in(), out() }
  const addHook = (el, h) => { if (el) hooks.set(el, h); };

  // Headings split into hidden chars, revealed when their layer is in.
  document.querySelectorAll('[data-chars]:not(.hero__title)').forEach((h) => {
    const chars = splitChars(h, true);
    const layer = h.closest('[data-in]');
    if (layer) addHook(layer, chain(hooks.get(layer), { in: () => revealChars(chars, true), out: () => revealChars(chars, false) }));
    else h._chars = chars;
  });

  function chain(prev, next) {
    if (!prev) return next;
    return { in: () => { prev.in && prev.in(); next.in && next.in(); }, out: () => { prev.out && prev.out(); next.out && next.out(); } };
  }

  /* -------------------------------------------------------- scramble text */
  const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+-/<>';
  function scramble(el, text, duration = 700, delay = 0) {
    clearTimeout(el._st); cancelAnimationFrame(el._sr);
    el._st = setTimeout(() => {
      const start = performance.now();
      const tick = (now) => {
        const t = clamp((now - start) / duration);
        const done = Math.floor(t * text.length);
        let out = text.slice(0, done);
        for (let i = done; i < text.length; i++) out += text[i] === ' ' || text[i] === ' ' ? text[i] : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        el.textContent = out;
        if (t < 1) el._sr = requestAnimationFrame(tick);
      };
      el._sr = requestAnimationFrame(tick);
    }, delay);
  }

  /* ----------------------------------------------------------- focus text */
  const focusScrubs = [];
  document.querySelectorAll('.focus-text').forEach((p) => {
    const layer = p.closest('[data-in]');
    // Scroll-scrubbed: words (and highlighted keys) appear one by one through the layer's range.
    const all = [...p.querySelectorAll('.focus-text__word')];
    all.forEach((w) => {
      w.style.transition = w.classList.contains('focus-text__key')
        ? `background-size .8s ${EASE}` : `opacity .8s ${EASE}, filter .8s ${EASE}, transform 1s ${EASE}`;
      w._on = false;
    });
    focusScrubs.push({ layer, all });
  });
  function updateFocus(f, p) {
    const a = +f.layer.dataset.in, b = +f.layer.dataset.out;
    const t = clamp((p - a) / (b - a));
    const n = f.all.length;
    f.all.forEach((w, i) => {
      const on = t >= 0.04 + (i / n) * 0.5;
      if (on === w._on) return;
      w._on = on;
      if (w.classList.contains('focus-text__key')) {
        w.style.backgroundSize = on ? '100% 100%' : '0% 100%';
        const live = w.querySelector('.focus-text__live');
        if (on) scramble(live, w.dataset.text, 600, 80); else { clearTimeout(live._st); cancelAnimationFrame(live._sr); live.textContent = ''; }
      } else {
        w.style.filter = on ? 'blur(0px)' : 'blur(8px)';
        w.style.transform = on ? 'translate(0px, 0em)' : 'translate(0px, 0.3em)';
        w.style.opacity = on ? '1' : '0';
      }
    });
  }

  /* ---------------------------------------------------------- decode text */
  document.querySelectorAll('[data-decode-item]').forEach((item) => {
    const text = item.textContent;
    item.textContent = '';
    text.split(' ').forEach((w, i) => {
      if (i) item.append(' ');
      const word = document.createElement('span');
      word.className = 'decode__word'; word.dataset.decode = w;
      word.innerHTML = '<span class="decode__text"></span><span class="decode__live" aria-hidden="true"></span>';
      word.firstChild.textContent = w;
      item.append(word);
    });
  });
  document.querySelectorAll('.work-award').forEach((award) => {
    const words = [...award.querySelectorAll('.decode__word')];
    addHook(award, chain(hooks.get(award), {
      in: () => words.forEach((w, i) => scramble(w.querySelector('.decode__live'), w.dataset.decode, 500, 300 + i * 18)),
      out: () => words.forEach((w) => { const l = w.querySelector('.decode__live'); clearTimeout(l._st); cancelAnimationFrame(l._sr); l.textContent = ''; }),
    }));
  });

  /* -------------------------------------------------------- feature cards */
  const featureLayer = document.querySelector('.feature-row');
  const featureCards = featureLayer ? [...featureLayer.querySelectorAll('.feature-card')] : [];
  addHook(featureLayer, {
    in: () => { if (featureLayer.classList.contains('feature-row')) featureCards.forEach((c, i) => {
      c.style.transition = `opacity 1s ${EASE} ${150 + i * 120}ms, transform 1.3s ${EASE} ${150 + i * 120}ms`;
      c.style.transform = 'translate(0px, 0px) scale(1, 1)'; c.style.opacity = '1';
    }); },
    out: () => { if (featureLayer.classList.contains('feature-row')) featureCards.forEach((c) => {
      c.style.transition = 'opacity .6s, transform .6s';
      c.style.transform = 'translate(0px, 56px) scale(0.97, 0.97)'; c.style.opacity = '0';
    }); },
  });

  // Mobile: the three cards become a scroll-driven stack (.stack / .stack__card).
  let stack = null;
  function applyFeatureLayout() {
    if (!featureLayer) return;
    if (mobileMq.matches && !stack) {
      stack = document.createElement('div');
      stack.className = 'stack';
      featureCards.forEach((c) => { c.classList.add('stack__card'); c.removeAttribute('style'); stack.append(c); });
      featureLayer.classList.remove('feature-row', 'container');
      featureLayer.classList.add('about-stack');
      featureLayer.append(stack);
    } else if (!mobileMq.matches && stack) {
      featureCards.forEach((c) => {
        c.classList.remove('stack__card');
        c.style.cssText = 'translate: none; rotate: none; scale: none; transform: translate(0px, 56px) scale(0.97, 0.97); opacity: 0;';
        featureLayer.append(c);
      });
      stack.remove(); stack = null;
      featureLayer.classList.remove('about-stack');
      featureLayer.classList.add('feature-row', 'container');
      if (featureLayer.classList.contains('is-in')) hooks.get(featureLayer).in();
    }
  }
  // Mobile: the statement breaks one word per line (as the original renders it under 900px).
  const statementText = document.querySelector('.statement__text');
  const statementDesktop = statementText ? statementText.innerHTML : '';
  function applyStatementLayout() {
    if (!statementText) return;
    if (mobileMq.matches) {
      const tmp = document.createElement('p'); tmp.innerHTML = statementDesktop;
      const words = [...tmp.children].map((s) => s.textContent).join(' ').trim().split(/\s+/);
      if (statementText.children.length === words.length) return;
      statementText.replaceChildren(...words.map((w) => { const s = document.createElement('span'); s.className = 'statement__line'; s.textContent = w; return s; }));
    } else if (statementText.innerHTML !== statementDesktop) {
      statementText.innerHTML = statementDesktop;
    }
  }

  // Mobile: the capability list becomes a timed reel (.reel) with progress ticks.
  const studioScene = document.querySelector('.studio-scene');
  const capList = studioScene && studioScene.querySelector('.studio-scene__list');
  let reel = null, reelTimer = 0, reelIndex = 0;
  const REEL_MS = 3200;
  function buildReel() {
    const rows = [...capList.querySelectorAll('.capability-row')];
    const n = String(rows.length).padStart(2, '0');
    reel = document.createElement('div');
    reel.className = 'reel';
    const stage = document.createElement('div'); stage.className = 'reel__stage';
    const ticks = document.createElement('div'); ticks.className = 'reel__ticks'; ticks.setAttribute('aria-hidden', 'true');
    rows.forEach((row, i) => {
      const item = document.createElement('article');
      item.className = 'reel__item';
      item.style.cssText = i ? 'translate: none; rotate: none; scale: none; transform: translate(0px, 28px); opacity: 0;' : '';
      const svg = row.querySelector('svg').cloneNode(true); svg.setAttribute('width', '35'); svg.setAttribute('height', '35');
      item.innerHTML = `<div class="reel__head"><span class="icon-tile icon-tile--blue" style="width: 64px; height: 64px;"></span><span class="reel__count mono">${String(i + 1).padStart(2, '0')} / ${n}</span></div><h3 class="reel__title"></h3><p class="reel__body"></p>`;
      item.querySelector('.icon-tile').append(svg);
      item.querySelector('.reel__title').textContent = row.querySelector('h3').textContent;
      item.querySelector('.reel__body').textContent = row.querySelector('p').textContent;
      stage.append(item);
      const tick = document.createElement('span'); tick.className = 'reel__tick';
      tick.innerHTML = `<span class="reel__fill"${i ? ' style="translate: none; rotate: none; scale: none; transform: scale(0, 1);"' : ''}></span>`;
      ticks.append(tick);
    });
    reel.append(stage, ticks);
  }
  function showReel(i) {
    if (!reel) return;
    const items = [...reel.querySelectorAll('.reel__item')];
    const fills = [...reel.querySelectorAll('.reel__fill')];
    reelIndex = (i + items.length) % items.length;
    items.forEach((it, k) => {
      const on = k === reelIndex;
      it.style.transition = `opacity .6s ${EASE}, transform .8s ${EASE}`;
      it.style.opacity = on ? '1' : '0';
      it.style.transform = on ? 'translate(0px, 0px)' : (k < reelIndex ? 'translate(0px, -28px)' : 'translate(0px, 28px)');
    });
    fills.forEach((f, k) => {
      f.style.transition = k === reelIndex ? `transform ${REEL_MS}ms linear` : 'none';
      f.style.transform = k < reelIndex ? 'scale(1, 1)' : 'scale(0, 1)';
    });
    requestAnimationFrame(() => requestAnimationFrame(() => { fills[reelIndex].style.transform = 'scale(1, 1)'; }));
    clearTimeout(reelTimer);
    reelTimer = setTimeout(() => showReel(reelIndex + 1), REEL_MS);
  }
  if (studioScene) {
    addHook(studioScene, chain(hooks.get(studioScene), {
      in: () => { if (reel && !reduced) showReel(0); },
      out: () => clearTimeout(reelTimer),
    }));
  }
  function applyStudioLayout() {
    if (!capList) return;
    if (mobileMq.matches && !reel) {
      buildReel();
      capList.replaceWith(reel);
      if (studioScene.classList.contains('is-in') && !reduced) showReel(0);
    } else if (!mobileMq.matches && reel) {
      clearTimeout(reelTimer);
      reel.replaceWith(capList); reel = null;
    }
  }

  function updateStack(p) {
    if (!stack || reduced) return;
    const a = +featureLayer.dataset.in, b = +featureLayer.dataset.out;
    const t = clamp((p - a) / (b - a));
    const vh = window.innerHeight;
    const enter = featureCards.map((c, i) => (i === 0 ? 1 : easeOut(clamp((t - 0.18 - (i - 1) * 0.29) / 0.2))));
    featureCards.forEach((c, i) => {
      const e = enter[i];
      const depth = enter.slice(i + 1).reduce((s, v) => s + v, 0);
      const rot = i % 2 ? 7 : -7;
      c.style.transform = e < 1
        ? `translate(0px, ${((1 - e) * vh * 0.85).toFixed(1)}px) rotate(${((1 - e) * rot).toFixed(3)}deg)`
        : `translate(0px, ${(-16 * depth).toFixed(2)}px) scale(${(1 - 0.06 * depth).toFixed(4)}, ${(1 - 0.06 * depth).toFixed(4)})`;
      c.style.setProperty('--dim', (0.275 * depth).toFixed(3));
    });
  }

  /* ---------------------------------------------------------------- steps */
  document.querySelectorAll('.step').forEach((step) => {
    const src = step.querySelector('.type-lines .visually-hidden');
    const lines = src ? src.textContent.split(/\.\s+/).map((s) => s.trim()) : [];
    const rows = [...step.querySelectorAll('.type-lines__line')];
    let timer = 0;
    const clear = () => { clearTimeout(timer); rows.forEach((r) => { r.classList.remove('is-active'); r.querySelector('[data-type-slot]').textContent = ''; }); };
    addHook(step, {
      in: () => {
        clear();
        let li = 0, ci = 0;
        const type = () => {
          if (li >= rows.length) { rows[rows.length - 1].classList.add('is-active'); return; }
          rows.forEach((r, k) => r.classList.toggle('is-active', k === li));
          const text = lines[li] || '';
          rows[li].querySelector('[data-type-slot]').textContent = text.slice(0, ++ci);
          if (ci >= text.length) { li++; ci = 0; if (li < rows.length) rows[li - 1].classList.remove('is-active'); timer = setTimeout(type, 260); }
          else timer = setTimeout(type, 24);
        };
        timer = setTimeout(type, 500);
      },
      out: clear,
    });
  });

  /* ---------------------------------------------------------- layer stack */
  document.querySelectorAll('.studio-scene').forEach((scene) => {
    const planes = [...scene.querySelectorAll('.layer-stack__plane')];
    const labels = [...scene.querySelectorAll('.layer-stack__label')];
    addHook(scene, chain(hooks.get(scene), {
      in: () => {
        planes.forEach((pl, i) => {
          const d = 200 + i * 220;
          pl.style.transition = `opacity .9s ${EASE} ${d}ms, transform 1.2s ${EASE} ${d}ms`;
          pl.style.opacity = '1'; pl.style.transform = 'translate3d(0px, 0px, 0px)';
          pl.querySelectorAll('.layer-stack__tile').forEach((t, k) => {
            t.style.transition = `transform .7s ${EASE} ${d + 350 + k * 70}ms`; t.style.transform = 'scale(1, 1)';
          });
        });
        labels.forEach((l) => {
          const d = 300 + (+l.style.getPropertyValue('--i')) * 220;
          l.style.transition = `opacity .9s ${EASE} ${d}ms, transform 1.1s ${EASE} ${d}ms`;
          l.style.opacity = '1'; l.style.transform = 'translate(0px, 0px)';
        });
      },
      out: () => {
        planes.forEach((pl) => {
          pl.style.transition = 'opacity .5s, transform .6s'; pl.style.opacity = '0'; pl.style.transform = 'translate3d(0px, 0px, 160px)';
          pl.querySelectorAll('.layer-stack__tile').forEach((t) => { t.style.transition = 'transform .4s'; t.style.transform = 'scale(0, 0)'; });
        });
        labels.forEach((l) => { l.style.transition = 'opacity .5s, transform .6s'; l.style.opacity = '0'; l.style.transform = 'translate(24px, 0px)'; });
      },
    }));
  });

  /* ------------------------------------------------------- scroll scenes */
  const scenes = [...document.querySelectorAll('main .scene')].map((el) => ({
    el,
    layers: [...el.querySelectorAll('[data-in]')],
    route: el.querySelector('.route'),
    statement: el.querySelector('.statement'),
    p: -1,
  }));

  function setLayer(el, isIn, isPast) {
    const was = el.classList.contains('is-in');
    el.classList.toggle('is-in', isIn);
    el.classList.toggle('is-past', isPast);
    if (isIn !== was) {
      const h = hooks.get(el);
      if (h) (isIn ? h.in : h.out)();
    }
  }

  // Route (process intro)
  function updateRoute(route, p) {
    const line = route.querySelector('.route__line');
    const head = route.querySelector('.route__head');
    const L = line.getTotalLength();
    const t = clamp((p - 0.12) / 0.62);
    line.style.strokeDasharray = L.toFixed(3);
    line.style.strokeDashoffset = (L * (1 - t)).toFixed(3);
    const pt = line.getPointAtLength(L * t);
    head.setAttribute('x', (pt.x - 5).toFixed(2));
    head.setAttribute('y', (pt.y - 5).toFixed(2));
    const nodes = route.querySelectorAll('.route__node');
    const steps = route.querySelectorAll('[data-route-step]');
    [0, 0.5, 0.999].forEach((th, i) => {
      nodes[i] && nodes[i].classList.toggle('is-on', t >= th);
      steps[i] && steps[i].classList.toggle('is-on', t >= th);
    });
  }

  // Statement zoom (10% → 100%)
  function updateStatement(st, p) {
    const t = easeOut(clamp((p - 0.06) / 0.5));
    const z = 0.1 + 0.9 * t;
    st.style.setProperty('--z', z.toFixed(4));
    st.querySelector('.statement__readout').textContent = Math.round(z * 100) + '%';
  }

  function updateScenes() {
    const y = window.scrollY, vh = window.innerHeight;
    scenes.forEach((s) => {
      const top = s.el.getBoundingClientRect().top + y;
      const span = Math.max(1, s.el.offsetHeight - vh);
      const p = (y - top) / span;
      s.p = p;
      s.layers.forEach((l) => {
        const a = +l.dataset.in;
        const b = l.dataset.out !== undefined ? +l.dataset.out : Infinity;
        setLayer(l, p >= a && p < b, p >= b);
      });
      if (s.route) updateRoute(s.route, p);
      if (s.statement) updateStatement(s.statement, p);
      if (featureLayer && s.el.contains(featureLayer)) updateStack(p);
      focusScrubs.forEach((f) => { if (s.el.contains(f.layer)) updateFocus(f, p); });
    });
  }

  /* -------------------------------------------------- contact (footer) */
  const contact = document.querySelector('#contact');
  const contactTitle = contact && contact.querySelector('.contact__title');
  const contactFades = contact ? [...contact.querySelectorAll('[data-fade]')] : [];
  if (contact) {
    new IntersectionObserver(([e]) => {
      const show = e.isIntersecting;
      if (contactTitle && contactTitle._chars) revealChars(contactTitle._chars, show);
      contactFades.forEach((f, i) => {
        const d = show ? 200 + i * 120 : 0;
        f.style.transition = `opacity 1s ${EASE} ${d}ms, transform 1.2s ${EASE} ${d}ms`;
        f.style.opacity = show ? '1' : '0';
        f.style.transform = show ? 'translate(0px, 0px)' : 'translate(0px, 40px)';
      });
    }, { threshold: 0.25 }).observe(contact);
  }

  // Footer wordmark spans the full container width.
  const mark = document.querySelector('.contact__mark');
  function fitMark() {
    if (!mark) return;
    const span = mark.querySelector('span');
    mark.style.fontSize = '100px';
    const w = span.getBoundingClientRect().width;
    if (w) mark.style.fontSize = (100 * mark.clientWidth / w).toFixed(3) + 'px';
  }

  /* --------------------------------------------- chapters / navigation */
  const chapters = [
    { id: 'welcome', name: 'Ort' }, { id: 'about', name: 'Relevance' }, { id: 'solution', name: 'Goal' },
    { id: 'process', name: 'Solution' }, { id: 'work', name: 'Product' }, { id: 'studio', name: 'Proof' }, { id: 'contact', name: 'Open' },
  ];
  const LIGHT = new Set(['solution', 'work']); // fallback tone when WebGL is unavailable (the scene sets it from its light param)
  const HIDE_TILES = { orbit: 0, drift: 0, settle: 0, board: 0, stream: 0, rise: 0, stack: 0, row: 0, exhibit: 1, raised: 0 }; // Xt
  const stage = document.querySelector('.space-stage');
  const indicatorIndex = document.querySelector('.indicator__index');
  const indicatorName = document.querySelector('.indicator__name');
  const dots = [...document.querySelectorAll('.chapter-dots__item')];
  const menuButton = document.querySelector('.menu-button');
  const menu = document.querySelector('#mobile-menu');
  const cursorCta = document.querySelector('.cursor-cta');
  const hasSpace = () => !!window.SpaceStage;
  let current = 'welcome';

  function setChapter(id) {
    current = id;
    const i = Math.max(0, chapters.findIndex((c) => c.id === id));
    const idx = String(i).padStart(2, '0');
    if (indicatorIndex) indicatorIndex.textContent = idx;
    if (indicatorName) indicatorName.textContent = chapters[i].name;
    dots.forEach((d, k) => {
      d.classList.toggle('is-active', k === i);
      if (k === i) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current');
    });
    if (menuButton && menuPhase === 'closed') {
      const tag = menuButton.querySelector('.menu-button__tag'); const nm = menuButton.querySelector('.menu-button__name');
      if (tag) tag.textContent = idx; if (nm) nm.textContent = chapters[i].name.toLowerCase();
    }
    if (!hasSpace()) {
      const light = LIGHT.has(id);
      page.classList.toggle('is-light', light);
      if (stage) stage.style.backgroundColor = light ? '#ffffff' : '#000000';
    }
    page.classList.toggle('is-at-end', id === 'contact');
  }
  const chapterIo = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) setChapter(e.target.getAttribute('data-chapter')); });
  }, { rootMargin: '-50% 0px -50% 0px' });
  document.querySelectorAll('[data-chapter]').forEach((el) => chapterIo.observe(el));
  if (stage) {
    stage.style.transition = 'opacity 1.4s cubic-bezier(.16,1,.3,1), background-color 1.2s cubic-bezier(.16,1,.3,1)';
    // WebGL fallback: without the scene the stage is a plain colour.
    setTimeout(() => { if (!hasSpace()) { stage.classList.add('is-ready'); setChapter(current); } }, 4000);
  }
  window.addEventListener('spacestage:ready', () => { stage.style.backgroundColor = ''; });

  /* ------------------------------------------- pixel wave (navigation hl/gl/_l/El) */
  const WAVE_SPREAD = 0.5, WAVE_STEP = 0.34, WAVE_TOTAL = 0.84;
  const DARK = [14, 4, 4], BLUE = [255, 106, 61];
  const cubicOut = (e) => 1 - (1 - e) ** 3;
  function waveLayout(w, h, from, hole = null) { // hl
    const cols = Math.ceil(w / 12), rows = Math.ceil(h / 12), ox = from.x / 12, oy = from.y / 12;
    const far = Math.hypot(Math.max(ox, cols - ox), Math.max(oy, rows - oy));
    const order = new Float32Array(cols * rows);
    for (let e = 0; e < order.length; e++) {
      const x = e % cols, y = Math.floor(e / cols);
      const inHole = hole !== null && x * 12 >= hole.left && (x + 1) * 12 <= hole.left + hole.width && y * 12 >= hole.top && (y + 1) * 12 <= hole.top + hole.height;
      order[e] = inHole ? -1 : Math.min(1, 0.85 * (Math.hypot(x + 0.5 - ox, y + 0.5 - oy) / far) + 0.15 * Math.random());
    }
    return { width: w, height: h, cols, rows, order };
  }
  function waveDraw(ctx, L, t, cover, reverse = false) { // gl
    const { cols, order } = L;
    ctx.clearRect(0, 0, L.width, L.height);
    let busy = false;
    for (let i = 0; i < order.length; i++) {
      if (order[i] < 0) continue;
      const c = clamp((t - (reverse ? 1 - order[i] : order[i]) * WAVE_SPREAD) / WAVE_STEP);
      if (c < 1) busy = true;
      const l = cover ? cubicOut(c) : 1 - cubicOut(c);
      if (l <= 0.01) continue;
      const u = c > 0 && c < 1 ? Math.max(0, 1 - Math.abs(c - 0.3) / 0.3) * 0.55 : 0;
      const r = DARK[0] + (BLUE[0] - DARK[0]) * u, g = DARK[1] + (BLUE[1] - DARK[1]) * u, b = DARK[2] + (BLUE[2] - DARK[2]) * u;
      const s = 12 * (0.35 + 0.65 * l);
      ctx.fillStyle = `rgba(${r | 0}, ${g | 0}, ${b | 0}, ${Math.min(1, l * 1.15).toFixed(3)})`;
      ctx.fillRect((i % cols) * 12 + (12 - s) / 2, Math.floor(i / cols) * 12 + (12 - s) / 2, s + 0.5, s + 0.5);
    }
    return busy;
  }
  function waveGrid(ctx, w, h, hole, k) { // _l
    if (k <= 0) return;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); if (hole) ctx.rect(hole.left, hole.top, hole.width, hole.height); ctx.clip('evenodd');
    ctx.strokeStyle = `rgb(255 255 255 / ${(0.055 * k).toFixed(3)})`; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 48; x < w; x += 48) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); }
    for (let y = 48; y < h; y += 48) { ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); }
    ctx.stroke(); ctx.strokeStyle = `rgb(255 255 255 / ${(0.22 * k).toFixed(3)})`; ctx.beginPath();
    for (let x = 48; x < w; x += 48) for (let y = 48; y < h; y += 48) { ctx.moveTo(x + 0.5 - 4, y + 0.5); ctx.lineTo(x + 0.5 + 4, y + 0.5); ctx.moveTo(x + 0.5, y + 0.5 - 4); ctx.lineTo(x + 0.5, y + 0.5 + 4); }
    ctx.stroke(); ctx.restore();
  }
  function sizeCanvas(c, w, h) { // vl
    const ctx = c.getContext('2d');
    const d = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(w * d); c.height = Math.round(h * d); ctx.setTransform(d, 0, 0, d, 0, 0);
    return ctx;
  }
  function loop(fn) { // yl
    const t0 = performance.now(); let id = 0;
    const step = (now) => { if (fn((now - t0) / 1000)) id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }
  function jumpCanvas() { // wl
    const c = document.createElement('canvas');
    c.className = 'pixel-jump'; c.setAttribute('aria-hidden', 'true');
    const w = window.innerWidth, h = window.innerHeight, ctx = sizeCanvas(c, w, h);
    const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
    c.addEventListener('wheel', stop, { passive: false }); c.addEventListener('touchmove', stop, { passive: false });
    document.body.appendChild(c);
    return { canvas: c, ctx, w, h };
  }
  const playWave = (ctx, L, cover) => new Promise((res) => loop((t) => { const busy = waveDraw(ctx, L, t, cover); if (!busy || t > 0.94) res(); return busy && t <= 0.94; })); // Tl
  const centerOf = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }; // zl
  function svh() { return document.querySelector('[data-svh-probe]')?.offsetHeight || window.innerHeight; }
  function chapterTop(el) { // rl
    const layers = [...el.querySelectorAll('[data-in]')];
    const top = el.getBoundingClientRect().top + window.scrollY;
    if (!el.classList.contains('scene') || layers.length === 0) return top;
    const first = layers.reduce((a, b) => (Number(b.dataset.in) < Number(a.dataset.in) ? b : a));
    const a = Number(first.dataset.in), b = first.dataset.out === undefined ? 1 : Math.min(1, Number(first.dataset.out));
    return top + (a + (b - a) * 0.25) * (el.offsetHeight - svh());
  }
  let jumping = false;
  async function waveTo(selector, { from } = {}) { // El
    const el = document.querySelector(selector);
    if (!el || jumping) return;
    if (reduced) { jumpTo(chapterTop(el)); return; }
    jumping = true;
    const { canvas, ctx, w, h } = jumpCanvas();
    const L = waveLayout(w, h, from ?? { x: w / 2, y: h / 2 });
    try {
      await playWave(ctx, L, true);
      jumpTo(chapterTop(el)); window.SpaceStage?.snap(); onScroll();
      await playWave(ctx, L, false);
    } finally { canvas.remove(); jumping = false; }
  }
  function waveToPage(href, { from } = {}) { // Dl
    if (!href || href === '#' || jumping) return;
    if (reduced) { window.location.assign(href); return; }
    jumping = true;
    const { ctx, w, h } = jumpCanvas();
    playWave(ctx, waveLayout(w, h, from ?? { x: w / 2, y: h / 2 }), true).then(() => window.location.assign(href));
  }
  window.SiteNav = { go: waveToPage, scrambleLabel };

  document.addEventListener('click', (e) => { // ContactDialog _n
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.hasAttribute('data-contact-open') || a.closest('#mobile-menu')) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const href = a.getAttribute('href');
    if (href.length < 2 || !document.querySelector(href)) return;
    e.preventDefault();
    waveTo(href, { from: centerOf(a) });
  });
  dots.forEach((d, i) => d.addEventListener('click', () => waveTo(`#${chapters[i].id}`, { from: centerOf(d) })));

  /* ------------------------------------------------- mobile menu (navigation Ql / Xl) */
  const MENU_TOTAL = WAVE_TOTAL;
  const pixels = menu.querySelector('.mobile-menu__pixels');
  const slot = menu.querySelector('.mobile-menu__slot');
  const menuChip = menuButton ? menuButton.innerHTML : '';
  const menuLinks = [...menu.querySelectorAll('.mobile-menu__list a')];
  let menuPhase = 'closed', menuBusy = false, menuStop = null, menuTimer = 0, menuWindow = null;
  function holeRect(r) { // Zl
    const left = Math.ceil(r.left / 12) * 12, top = Math.ceil(r.top / 12) * 12;
    const width = Math.floor(r.right / 12) * 12 - left, height = Math.floor(r.bottom / 12) * 12 - top;
    return width >= 96 && height >= 96 ? { left, top, width, height } : null;
  }
  function drawMenu(phase, hole) { // Xl
    if (menuStop) menuStop();
    if (phase === 'closed') return;
    const w = window.innerWidth, h = window.innerHeight, ctx = sizeCanvas(pixels, w, h);
    const L = waveLayout(w, h, { x: w, y: 0 }, hole), open = phase === 'open';
    menuStop = loop((e) => {
      const n = reduced ? 10 : e;
      let busy = waveDraw(ctx, L, n, open, !open);
      const k = open ? clamp((n - MENU_TOTAL * 0.8) / 0.5) : 1 - Math.min(1, n / 0.18);
      if (k > 0 && k < 1) busy = true;
      waveGrid(ctx, w, h, hole, k);
      return busy;
    });
  }
  function setMenuPhase(phase, hole = null) {
    menuPhase = phase;
    menu.classList.remove('is-open', 'is-closing', 'is-closed');
    menu.classList.add(`is-${phase}`);
    const open = phase === 'open';
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? 'Close' : 'Menu');
    menu.setAttribute('aria-hidden', String(!open));
    menu.querySelectorAll('a, button').forEach((el) => el.setAttribute('tabindex', open ? '0' : '-1'));
    menuButton.innerHTML = phase === 'closed' ? menuChip : '<span class="menu-button__close mono" aria-hidden="true">Close<span class="menu-button__x"></span></span>';
    if (phase === 'closed') { menuWindow?.remove(); menuWindow = null; setChapter(current); }
    drawMenu(phase, hole);
  }
  function openMenu() { // x()
    const live = hasSpace();
    const hole = live ? holeRect(slot.getBoundingClientRect()) : null;
    const currentHref = menuLinks.find((a) => a.getAttribute('href') === `#${current}`)?.getAttribute('href') || '';
    menuLinks.forEach((a) => {
      const on = a.getAttribute('href') === currentHref;
      a.querySelector('.mobile-menu__item').classList.toggle('mobile-menu__current', on);
      if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
    });
    menuWindow?.remove(); menuWindow = null;
    if (hole) {
      menuWindow = document.createElement('span');
      menuWindow.className = 'mobile-menu__window is-live';
      menuWindow.setAttribute('aria-hidden', 'true');
      Object.assign(menuWindow.style, { left: `${hole.left}px`, top: `${hole.top}px`, width: `${hole.width}px`, height: `${hole.height}px` });
      const label = menuLinks.find((a) => a.getAttribute('href') === currentHref)?.textContent.trim() || current;
      menuWindow.innerHTML = '<span class="mobile-menu__window-name mono"></span>';
      menuWindow.firstChild.append(label);
      slot.after(menuWindow);
    }
    menuBusy = false;
    html.classList.add('is-menu-open');
    lockScroll(true);
    document.querySelector('main')?.setAttribute('inert', '');
    setMenuPhase('open', hole);
    requestAnimationFrame(() => menu.querySelector('.mobile-menu__list')?.focus({ preventScroll: true }));
  }
  function closeMenu() { // S()
    window.SpaceStage?.preview(null);
    lockScroll(false);
    html.classList.remove('is-menu-open');
    document.querySelector('main')?.removeAttribute('inert');
    if (menuPhase !== 'open') return;
    const hole = menuWindow ? holeRect(slot.getBoundingClientRect()) : null;
    setMenuPhase('closing', hole);
    clearTimeout(menuTimer);
    menuTimer = setTimeout(() => setMenuPhase('closed'), MENU_TOTAL * 1000 + 60);
  }
  function menuGo(href, from) { // C()
    if (menuBusy) return;
    menuBusy = true;
    if (href === '#contact') {
      openDialog(from);
      setTimeout(() => { html.classList.remove('is-menu-open'); document.querySelector('main')?.removeAttribute('inert'); setMenuPhase('closed'); }, MENU_TOTAL * 1000 + 80);
      return;
    }
    const el = href.startsWith('#') ? document.querySelector(href) : null;
    if (!el) { setTimeout(() => waveToPage(href, { from }), 200); return; }
    const y = chapterTop(el), live = hasSpace();
    if (live) window.SpaceStage.preview(y);
    setTimeout(() => { jumpTo(y); window.SpaceStage?.snap(); closeMenu(); onScroll(); menuButton.focus({ preventScroll: true }); }, live ? 620 : 240);
  }
  menuLinks.forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); menuGo(a.getAttribute('href'), centerOf(a)); }));
  menu.querySelector('.mobile-menu__foot .btn')?.addEventListener('click', (e) => { e.preventDefault(); e.stopImmediatePropagation(); menuGo('#contact', centerOf(e.currentTarget)); }, true);
  if (menuButton) menuButton.addEventListener('click', () => {
    if (menuPhase === 'open') { if (!menuBusy) closeMenu(); } else if (menuPhase === 'closed') openMenu();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menuPhase === 'open' && !menuBusy) { closeMenu(); menuButton.focus({ preventScroll: true }); } });

  /* -------------------------------------------- contact dialog (ContactDialog Jr / Pr / Lr) */
  const dialog = document.querySelector('.contact-dialog');
  const chatLine = dialog.querySelector('.contact-chat__line');
  const chatDone = dialog.querySelector('.contact-chat__done');
  const dialogTitle = dialog.querySelector('#contact-dialog-title').textContent;
  const lightCanvas = dialog.querySelector('.contact-dialog__light');
  const inOutCubic = (e) => (e < 0.5 ? 4 * e * e * e : 1 - (-2 * e + 2) ** 3 / 2);
  const outQuart = (e) => 1 - (1 - e) ** 4;
  const COVER_MS = 560, CLEAR_MS = 1050, UNCLEAR_MS = 480, UNCOVER_MS = 440, WRITE_DELAY = 1150;
  function dialogLight(canvas, from) { // Pr
    const w = window.innerWidth, h = window.innerHeight, ctx = sizeCanvas(canvas, w, h);
    const far = Math.hypot(Math.max(from.x, w - from.x), Math.max(from.y, h - from.y));
    const core = 0.5, cover = far / core, soft = far * 0.7, clear = far + soft;
    const st = { reach: 0, hole: 0 };
    let id = 0;
    const paint = () => {
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.clearRect(0, 0, w, h);
      if (st.reach <= 0.5) return;
      const e = Math.min(1, st.reach / cover), a = Math.min(1, st.hole / clear);
      ctx.globalAlpha = 1 - a * a * 0.75;
      ctx.fillStyle = `rgb(255 106 61 / ${(e * e * 0.7).toFixed(3)})`; ctx.fillRect(0, 0, w, h);
      const g = ctx.createRadialGradient(from.x, from.y, 0, from.x, from.y, st.reach);
      g.addColorStop(0, 'rgb(255 255 255 / 1)'); g.addColorStop(core * 0.4, 'rgb(255 235 217 / 1)'); g.addColorStop(core, 'rgb(255 106 61 / 1)');
      g.addColorStop(0.725, 'rgb(255 106 61 / 0.45)'); g.addColorStop(1, 'rgb(255 106 61 / 0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      if (st.hole <= 0.5) return;
      ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = 1;
      const f = ctx.createRadialGradient(from.x, from.y, 0, from.x, from.y, st.hole);
      f.addColorStop(Math.max(0, (st.hole - soft) / st.hole), 'rgb(0 0 0 / 1)'); f.addColorStop(1, 'rgb(0 0 0 / 0)');
      ctx.fillStyle = f; ctx.fillRect(0, 0, w, h);
    };
    return {
      cover, clear,
      to: (next, ms, ease = inOutCubic) => new Promise((res) => {
        cancelAnimationFrame(id);
        const a = { ...st }, b = { ...st, ...next }, t0 = performance.now();
        const step = (now) => {
          const c = Math.min(1, (now - t0) / ms), k = ease(c);
          st.reach = a.reach + (b.reach - a.reach) * k; st.hole = a.hole + (b.hole - a.hole) * k;
          paint();
          if (c < 1) id = requestAnimationFrame(step); else res();
        };
        id = requestAnimationFrame(step);
      }),
      stop: () => cancelAnimationFrame(id),
    };
  }
  const ARROW = 'M2.5 2.5l13.5 6.8-5.8 1.6-2.7 5.6z';
  function createWriter() { // Lr
    const scale = window.matchMedia('(max-width: 900px)').matches ? 7 : 9, cell = 10;
    const el = document.createElement('div');
    el.className = 'writer is-splash'; el.setAttribute('aria-hidden', 'true'); el.style.setProperty('--scale', scale);
    el.innerHTML = `<canvas class="writer__pixels"></canvas><svg class="writer__arrow" viewBox="0 0 20 20"><path d="${ARROW}"></path></svg><span class="writer__name mono">${document.querySelector('.wordmark')?.textContent || ''}</span>`;
    el.style.setProperty('--x', `${window.innerWidth / 2 - 10 * scale}px`);
    el.style.setProperty('--y', `${window.innerHeight * 0.44 - 11 * scale}px`);
    const c = el.querySelector('canvas'), n = 20 * scale + 20, ctx = sizeCanvas(c, n, n);
    c.style.width = `${n}px`; c.style.height = `${n}px`;
    const path = new Path2D(); path.addPath(new Path2D(ARROW), new DOMMatrix().translate(cell, cell).scale(scale));
    const probe = document.createElement('canvas').getContext('2d');
    const cells = [];
    for (let y = 0; y < n; y += cell) for (let x = 0; x < n; x += cell) {
      if (!probe.isPointInPath(path, x + cell / 2, y + cell / 2)) continue;
      const edge = [[-10, 0], [cell, 0], [0, -10], [0, cell]].some(([dx, dy]) => !probe.isPointInPath(path, x + cell / 2 + dx, y + cell / 2 + dy));
      cells.push({ x, y, at: (Math.hypot(x, y) / n) * 0.45 + Math.random() * 0.12, edge });
    }
    loop((t) => {
      ctx.clearRect(0, 0, n, n);
      let busy = false;
      for (const p of cells) {
        const r = Math.min(1, Math.max(0, (t - p.at) / 0.22));
        if (r < 1) busy = true;
        if (r <= 0) continue;
        const a = 1 - (1 - r) ** 3, s = cell * (0.3 + 0.62 * a);
        ctx.fillStyle = p.edge ? `rgb(255 255 255 / ${a})` : `rgb(255 106 61 / ${a})`;
        ctx.fillRect(p.x + (cell - s) / 2, p.y + (cell - s) / 2, s, s);
      }
      return busy;
    });
    return el;
  }
  let dialogPhase = 'closed', dialogLightFx = null, dialogToken = 0, writer = null, writeTimer = 0, lastFocus = null;
  function setDialogClass(shown) {
    dialog.className = `contact-dialog is-${dialogPhase}${hasSpace() ? ' is-live' : ''}${shown ? ' is-shown' : ''}`;
  }
  function revealDialog() {
    const contact = document.querySelector('#contact');
    if (hasSpace() && contact) { window.SpaceStage.preview(chapterTop(contact), HIDE_TILES); window.SpaceStage.snap(); }
    else if (stage) stage.style.backgroundColor = '#000000';
    html.classList.add('is-contact-open');
    setDialogClass(true);
    writer?.remove();
    writer = createWriter();
    dialog.insertBefore(writer, dialog.querySelector('.contact-dialog__close'));
    clearTimeout(writeTimer);
    writeTimer = setTimeout(() => {
      if (!writer) return;
      writer.classList.replace('is-splash', 'is-write');
      // In the original the writer follows the caret of the chat answer; here it follows the answer button.
      const w = writer, scale = Number(w.style.getPropertyValue('--scale')) || 9;
      let x = window.innerWidth / 2 - 10 * scale, y = window.innerHeight * 0.44 - 11 * scale;
      const follow = () => {
        if (!w.isConnected) return;
        const r = chatDone.querySelector('.btn')?.getBoundingClientRect();
        if (r && r.width) {
          x += (Math.min(r.right + 6, window.innerWidth - 96) - x) * 0.07;
          y += (r.top - y) * 0.07;
          w.style.setProperty('--x', `${x.toFixed(1)}px`); w.style.setProperty('--y', `${y.toFixed(1)}px`);
        }
        requestAnimationFrame(follow);
      };
      requestAnimationFrame(follow);
    }, WRITE_DELAY);
    const p = document.createElement('p');
    p.className = 'typed';
    [...dialogTitle].forEach((ch, i) => {
      if (ch === '\n') { p.append(document.createElement('br')); return; }
      const s = document.createElement('span'); s.textContent = ch; s.style.setProperty('--at', (0.9 + i * 0.03).toFixed(2) + 's'); p.append(s);
    });
    chatLine.replaceChildren(p);
    chatDone.classList.remove('is-shown');
    setTimeout(() => chatDone.classList.add('is-shown'), 2100);
  }
  function openDialog(from) {
    if (dialogPhase !== 'closed') return;
    lastFocus = document.activeElement;
    const point = from || { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    dialogPhase = 'open';
    const token = ++dialogToken;
    if (!dialog.open) { dialog.showModal(); dialog.querySelector('#contact-dialog-title')?.focus({ preventScroll: true }); lockScroll(true); }
    setDialogClass(false);
    if (reduced) { Promise.resolve().then(revealDialog); return; }
    dialogLightFx = dialogLight(lightCanvas, point);
    dialogLightFx.to({ reach: dialogLightFx.cover }, COVER_MS).then(() => {
      if (token !== dialogToken) return;
      revealDialog();
      return dialogLightFx.to({ hole: dialogLightFx.clear }, CLEAR_MS, outQuart);
    });
  }
  function finishClose() {
    dialogLightFx?.stop(); dialogLightFx = null;
    if (dialog.open) dialog.close();
    lockScroll(false);
    dialogPhase = 'closed';
    setDialogClass(false);
    const t = lastFocus instanceof HTMLElement && lastFocus.offsetParent !== null ? lastFocus : document.querySelector('.menu-button');
    t?.focus({ preventScroll: true });
  }
  function hideDialogContent() {
    window.SpaceStage?.preview(null); window.SpaceStage?.snap();
    html.classList.remove('is-contact-open');
    clearTimeout(writeTimer); writer?.remove(); writer = null;
    setDialogClass(false);
    if (!hasSpace()) setChapter(current);
  }
  function closeDialog() {
    if (dialogPhase !== 'open') return;
    dialogPhase = 'closing';
    const token = ++dialogToken;
    setDialogClass(dialog.classList.contains('is-shown'));
    const fx = dialogLightFx;
    if (reduced || !fx) { hideDialogContent(); finishClose(); return; }
    fx.to({ hole: 0 }, UNCLEAR_MS).then(() => { if (token !== dialogToken) return; hideDialogContent(); return fx.to({ reach: 0 }, UNCOVER_MS); })
      .then(() => { if (token === dialogToken) finishClose(); });
  }
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeDialog(); });
  dialog.querySelector('.contact-dialog__close').addEventListener('click', closeDialog);
  document.querySelectorAll('[data-contact-open]').forEach((el) => {
    if (el.closest('#mobile-menu')) return;
    el.addEventListener('click', (e) => { e.preventDefault(); openDialog(centerOf(el)); });
  });

  /* --------------------------------------------------- cursor CTA (navigation Jl) */
  const CTA_TOOLS = {
    arrow: '<svg viewBox="0 0 20 20" aria-hidden="true"><path class="tool-fill" d="M2.5 2.5l13.5 6.8-5.8 1.6-2.7 5.6z"></path></svg>',
    pen: '<svg viewBox="0 0 20 20" aria-hidden="true"><path class="tool-fill" d="M3 17l2.2-6.6 7.4-7.4 4.4 4.4-7.4 7.4zM3 17l4.4-4.4"></path></svg>',
    comment: '<svg viewBox="0 0 20 20" aria-hidden="true"><path class="tool-fill" d="M3 3.5h14v10H9.5L5 17.5v-4H3z"></path></svg>',
    text: '<svg viewBox="0 0 20 20" aria-hidden="true"><path class="tool-halo" d="M7 3h6M10 3v14M7 17h6"></path><path class="tool-line" d="M7 3h6M10 3v14M7 17h6"></path></svg>',
  };
  const CTA_ORDER = ['arrow', 'pen', 'comment', 'text'];
  const ctaLines = cursorCta ? [cursorCta.querySelector('.cursor-cta__bubble')?.textContent || ''] : [];
  let ctaPast = false, ctaAtContact = false, ctaStep = 0, ctaTimer = 0;
  function renderCta() {
    if (!cursorCta) return;
    const on = ctaPast && !ctaAtContact;
    cursorCta.classList.toggle('is-visible', on);
    cursorCta.tabIndex = on ? 0 : -1;
    cursorCta.setAttribute('aria-hidden', String(!on));
    if (on && !ctaTimer && !reduced) ctaTimer = setInterval(() => { ctaStep++; swapCta(); }, 4200);
    if (!on && ctaTimer) { clearInterval(ctaTimer); ctaTimer = 0; }
  }
  function swapCta() {
    const f = cursorCta.querySelector('.cursor-cta__float');
    const tool = CTA_ORDER[ctaStep % CTA_ORDER.length];
    const bubble = document.createElement('span'); bubble.className = 'cursor-cta__bubble'; bubble.textContent = ctaLines[ctaStep % ctaLines.length];
    const t = document.createElement('span'); t.className = `cursor-cta__tool cursor-cta__tool--${tool}`; t.innerHTML = CTA_TOOLS[tool];
    f.querySelector('.cursor-cta__bubble').replaceWith(bubble);
    f.querySelector('.cursor-cta__tool').replaceWith(t);
  }
  const heroLayer = document.querySelector('.scene__layer.hero');
  const updateCtaPast = () => { ctaPast = window.scrollY > window.innerHeight * 0.8 && !heroLayer?.classList.contains('is-in'); renderCta(); };
  const contactEl = document.querySelector('#contact');
  if (contactEl) new IntersectionObserver(([e]) => { ctaAtContact = e.isIntersecting; renderCta(); }, { threshold: 0.2 }).observe(contactEl);

  /* ------------------------------------------------------------- loop */
  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      updateScenes();
      updateCtaPast();
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  if (lenis) lenis.on('scroll', onScroll);
  window.addEventListener('resize', () => { fitMark(); onScroll(); });
  const applyLayout = () => { applyFeatureLayout(); applyStatementLayout(); applyStudioLayout(); };
  mobileMq.addEventListener('change', () => { applyLayout(); onScroll(); });

  applyLayout();
  fitMark();
  if (document.fonts) document.fonts.ready.then(fitMark);
  updateScenes();
  updateCtaPast();
  // Arriving with a hash (navigation jl): cover, jump, then reveal.
  if (location.hash.length > 1) {
    const target = document.querySelector(location.hash);
    if (target) {
      const jc = reduced ? null : jumpCanvas();
      if (jc) { jc.ctx.fillStyle = 'rgb(14 4 4)'; jc.ctx.fillRect(0, 0, jc.w, jc.h); }
      setTimeout(() => {
        jumpTo(chapterTop(target)); window.SpaceStage?.snap(); onScroll();
        if (jc) playWave(jc.ctx, waveLayout(jc.w, jc.h, { x: jc.w / 2, y: jc.h / 2 }), false).then(() => jc.canvas.remove());
      }, 350);
    }
  }
})();
