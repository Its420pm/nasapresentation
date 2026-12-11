(() => {
  'use strict';

  const slides = [...document.querySelectorAll('.slide')];
  const currentLabel = document.querySelector('.slide-count__current');
  const progress = document.querySelector('.progress__value');
  const previous = document.querySelector('[data-prev]');
  const next = document.querySelector('[data-next]');
  const fullscreen = document.querySelector('.fullscreen-button');
  const status = document.querySelector('[role="status"]');
  let activeIndex = -1;
  let statusTimer;

  const padded = (number) => String(number).padStart(2, '0');
  const initialSlide = Number(window.location.hash.match(/^#slide-(\d+)$/)?.[1]);
  const initialIndex = Number.isInteger(initialSlide) && initialSlide > 0 && initialSlide <= slides.length
    ? initialSlide - 1 : 0;

  function primeImage(slide) {
    const image = slide.querySelector('.slide__image');
    if (image && image.dataset.src) {
      image.src = image.dataset.src;
      delete image.dataset.src;
    }
  }

  function announce(message) {
    status.textContent = message;
    window.clearTimeout(statusTimer);
    statusTimer = window.setTimeout(() => { status.textContent = ''; }, 3500);
  }

  function showSlide(index) {
    const boundedIndex = Math.max(0, Math.min(slides.length - 1, index));
    if (boundedIndex === activeIndex && slides[activeIndex].classList.contains('is-active')) return;
    activeIndex = boundedIndex;

    slides.forEach((slide, slideIndex) => {
      const active = slideIndex === activeIndex;
      slide.classList.toggle('is-active', active);
      slide.setAttribute('aria-hidden', String(!active));
      slide.inert = !active;
    });

    primeImage(slides[activeIndex]);
    if (activeIndex + 1 < slides.length) primeImage(slides[activeIndex + 1]);
    currentLabel.textContent = padded(activeIndex + 1);
    progress.style.width = `${((activeIndex + 1) / slides.length) * 100}%`;
    previous.disabled = activeIndex === 0;
    next.disabled = activeIndex === slides.length - 1;
    if (window.location.protocol !== 'file:') {
      window.history.replaceState(null, '', `#slide-${activeIndex + 1}`);
    }
  }

  previous.addEventListener('click', () => showSlide(activeIndex - 1));
  next.addEventListener('click', () => showSlide(activeIndex + 1));

  document.querySelector('.wordmark').addEventListener('click', (event) => {
    event.preventDefault();
    showSlide(0);
  });

  document.addEventListener('keydown', (event) => {
    const target = event.target;
    const isEditable = target instanceof HTMLElement
      && (target.isContentEditable || target.closest('input, textarea, select'));
    if (event.key === 'Escape') {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => announce('Не удалось выйти из полноэкранного режима.'));
      }
      return;
    }
    if (isEditable || (event.key === ' ' && target instanceof HTMLElement && target.closest('button, a'))
      || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowRight' || event.key === ' ' || event.key === 'PageDown') {
      event.preventDefault();
      showSlide(activeIndex + 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
      event.preventDefault();
      showSlide(activeIndex - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      showSlide(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      showSlide(slides.length - 1);
    }
  });

  fullscreen.addEventListener('click', () => {
    if (!document.fullscreenEnabled) {
      announce('Полноэкранный режим недоступен в этом браузере.');
      return;
    }
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => announce('Не удалось выйти из полноэкранного режима.'));
    } else {
      document.documentElement.requestFullscreen()
        .catch(() => announce('Не удалось включить полноэкранный режим.'));
    }
  });

  document.addEventListener('fullscreenchange', () => {
    const inFullscreen = Boolean(document.fullscreenElement);
    fullscreen.setAttribute('aria-label', inFullscreen ? 'Выйти из полноэкранного режима' : 'Перейти в полноэкранный режим');
    fullscreen.querySelector('span').textContent = inFullscreen ? 'Выйти из полного экрана' : 'На весь экран';
  });

  showSlide(initialIndex);
})();
