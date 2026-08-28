(() => {
  'use strict';

  const FRAME_COUNT = 293;
  const FRAME_PLAY_END = 0.88;
  const MAX_DPR = 2;
  const MOBILE_NAV_BREAKPOINT = 1020;
  const framePath = (number) => `frames/frame_${String(number).padStart(3, '0')}.jpg`;

  const body = document.body;
  const loader = document.getElementById('loader');
  const loadPercentage = document.getElementById('load-percentage');
  const loadProgress = document.getElementById('load-progress');
  const header = document.getElementById('site-header');
  const menuButton = document.getElementById('menu-button');
  const navigation = document.getElementById('site-navigation');
  const sequence = document.getElementById('home');
  const canvas = document.getElementById('sequence-canvas');
  const context = canvas.getContext('2d', { alpha: false, desynchronized: true });
  const sequenceProgress = document.getElementById('sequence-progress');
  const scrollHint = document.querySelector('.scroll-hint');
  const frameMessages = Array.from(document.querySelectorAll('[data-overlay]'));
  const parallaxItems = Array.from(document.querySelectorAll('[data-parallax]'));
  const contactForm = document.getElementById('contact-form');
  const formStatus = document.getElementById('form-status');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const frames = new Array(FRAME_COUNT);
  let loadedFrames = 0;
  let targetFrame = 0;
  let renderedFrame = -1;
  let scrollProgress = 0;
  let rafId = null;
  let viewportWidth = 0;
  let viewportHeight = 0;
  let sequenceTop = 0;
  let sequenceDistance = 1;
  let navigationOpen = false;

  function loadFrame(index) {
    return new Promise((resolve) => {
      const image = new Image();
      const filename = framePath(index + 1);

      const finish = () => {
        loadedFrames += 1;
        const percent = Math.round((loadedFrames / FRAME_COUNT) * 100);
        loadPercentage.textContent = percent;
        loadProgress.style.width = `${percent}%`;
        loader.setAttribute('aria-label', `Loading architectural sequence: ${percent}%`);
        resolve();
      };

      image.onload = async () => {
        try {
          if (typeof image.decode === 'function') await image.decode();
          frames[index] = image;
        } catch (error) {
          frames[index] = image.complete && image.naturalWidth ? image : null;
          if (!frames[index]) console.error(`Unable to decode ${filename}`, error);
        }
        finish();
      };

      image.onerror = () => {
        frames[index] = null;
        console.error(`Failed to load frame: ${filename}`);
        finish();
      };

      image.src = filename;
    });
  }

  function nearestFrame(index) {
    if (frames[index]) return frames[index];
    for (let offset = 1; offset < FRAME_COUNT; offset += 1) {
      if (frames[index - offset]) return frames[index - offset];
      if (frames[index + offset]) return frames[index + offset];
    }
    return null;
  }

  function drawFrame(index) {
    const image = nearestFrame(index);
    if (!image || !viewportWidth || !viewportHeight) return;

    const scale = Math.max(viewportWidth / image.naturalWidth, viewportHeight / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    const x = (viewportWidth - width) / 2;
    const y = (viewportHeight - height) / 2;

    context.setTransform(canvas.width / viewportWidth, 0, 0, canvas.height / viewportHeight, 0, 0);
    context.clearRect(0, 0, viewportWidth, viewportHeight);
    context.drawImage(image, x, y, width, height);
  }

  function overlayVisibility(progress, start, peakStart, peakEnd, end, hold) {
    if (progress <= start) return 0;
    if (progress < peakStart) return (progress - start) / (peakStart - start);
    if (hold) return 1;
    if (progress <= peakEnd) return 1;
    if (progress < end) return 1 - ((progress - peakEnd) / (end - peakEnd));
    return 0;
  }

  function renderFrameMessages() {
    frameMessages.forEach((message) => {
      const opacity = overlayVisibility(
        scrollProgress,
        Number(message.dataset.fadeStart),
        Number(message.dataset.peakStart),
        Number(message.dataset.peakEnd),
        Number(message.dataset.fadeEnd),
        message.dataset.hold === 'true'
      );
      const bounded = Math.max(0, Math.min(1, opacity));
      message.style.setProperty('--opacity', bounded.toFixed(3));
      message.style.setProperty('--move-y', `${((1 - bounded) * 42).toFixed(1)}px`);
      message.style.setProperty('--scale', (0.96 + (bounded * 0.04)).toFixed(3));
    });
  }

  function renderParallax() {
    if (reducedMotion.matches) return;
    parallaxItems.forEach((item) => {
      const bounds = item.getBoundingClientRect();
      if (bounds.bottom < 0 || bounds.top > viewportHeight) return;
      const distance = (bounds.top + (bounds.height / 2)) - (viewportHeight / 2);
      item.style.setProperty('--parallax', `${(distance * Number(item.dataset.parallax)).toFixed(2)}px`);
    });
  }

  function render() {
    rafId = null;

    if (renderedFrame !== targetFrame) {
      drawFrame(targetFrame);
      renderedFrame = targetFrame;
    }

    if (!reducedMotion.matches) {
      renderFrameMessages();
      const visualProgress = Math.min(1, scrollProgress / FRAME_PLAY_END);
      sequenceProgress.style.width = `${(visualProgress * 100).toFixed(2)}%`;
      scrollHint.style.opacity = scrollProgress < 0.06 ? '1' : '0';
    }

    header.classList.toggle('is-scrolled', window.scrollY > 42);
    renderParallax();
  }

  /** The passive scroll listener calculates state only; all drawing happens in render(). */
  function updateScrollState() {
    if (reducedMotion.matches) {
      scrollProgress = 1;
      targetFrame = FRAME_COUNT - 1;
    } else {
      scrollProgress = Math.max(0, Math.min(1, (window.scrollY - sequenceTop) / sequenceDistance));
      const frameProgress = Math.min(1, scrollProgress / FRAME_PLAY_END);
      targetFrame = Math.min(FRAME_COUNT - 1, Math.floor(frameProgress * FRAME_COUNT));
    }
    if (rafId === null) rafId = requestAnimationFrame(render);
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    viewportWidth = window.innerWidth;
    viewportHeight = window.innerHeight;
    sequenceTop = sequence.offsetTop;
    sequenceDistance = Math.max(1, sequence.offsetHeight - viewportHeight);
    canvas.width = Math.round(viewportWidth * dpr);
    canvas.height = Math.round(viewportHeight * dpr);
    canvas.style.width = `${viewportWidth}px`;
    canvas.style.height = `${viewportHeight}px`;
    renderedFrame = -1;
    updateScrollState();

    if (viewportWidth > MOBILE_NAV_BREAKPOINT && navigationOpen) setNavigation(false, false);
  }

  function menuFocusables() {
    return [menuButton, ...navigation.querySelectorAll('a[href]')];
  }

  function setNavigation(open, moveFocus = true) {
    navigationOpen = Boolean(open && window.innerWidth <= MOBILE_NAV_BREAKPOINT);
    menuButton.setAttribute('aria-expanded', String(navigationOpen));
    menuButton.setAttribute('aria-label', navigationOpen ? 'Close navigation' : 'Open navigation');
    navigation.classList.toggle('is-open', navigationOpen);
    header.classList.toggle('menu-open', navigationOpen);
    body.classList.toggle('nav-open', navigationOpen);

    if (!moveFocus) return;
    if (navigationOpen) {
      requestAnimationFrame(() => navigation.querySelector('a[href]')?.focus());
    } else {
      menuButton.focus();
    }
  }

  function handleNavigationKeys(event) {
    if (!navigationOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setNavigation(false);
      return;
    }
    if (event.key !== 'Tab') return;

    const focusable = menuFocusables();
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function initialiseNavigation() {
    menuButton.addEventListener('click', () => setNavigation(!navigationOpen));
    navigation.addEventListener('click', (event) => {
      if (event.target.closest('a') || event.target === navigation) setNavigation(false, false);
    });
    header.querySelector('.brand').addEventListener('click', () => setNavigation(false, false));
    document.addEventListener('keydown', handleNavigationKeys);
  }

  function animateCounter(element) {
    const finalValue = Number(element.dataset.count);
    if (reducedMotion.matches) {
      element.textContent = finalValue;
      return;
    }
    const start = performance.now();
    const duration = 1200;
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      element.textContent = Math.round(finalValue * eased);
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function initialiseReveals() {
    const revealItems = Array.from(document.querySelectorAll('.reveal'));
    revealItems.forEach((item, index) => item.style.setProperty('--delay', `${(index % 4) * 70}ms`));

    if (reducedMotion.matches || !('IntersectionObserver' in window)) {
      revealItems.forEach((item) => item.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver((entries, revealObserver) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    revealItems.forEach((item) => observer.observe(item));

    const credentials = document.querySelector('.credentials');
    const counters = Array.from(document.querySelectorAll('[data-count]'));
    const counterObserver = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      counters.forEach(animateCounter);
      counterObserver.disconnect();
    }, { threshold: 0.35 });
    counterObserver.observe(credentials);
  }

  function initialiseForm() {
    contactForm.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!contactForm.reportValidity()) return;
      const data = new FormData(contactForm);
      const subject = encodeURIComponent(`Project enquiry — ${data.get('service')}`);
      const message = encodeURIComponent(
        `Name: ${data.get('name')}\nEmail: ${data.get('email')}\nPhone: ${data.get('phone')}\nService: ${data.get('service')}\n\nProject message:\n${data.get('message')}`
      );
      formStatus.textContent = 'Opening your email app…';
      window.location.href = `mailto:info@jglobalsolutions.lk?subject=${subject}&body=${message}`;
    });
  }

  function initialiseInteractions() {
    body.classList.add('js-ready');
    initialiseNavigation();
    initialiseReveals();
    initialiseForm();
    document.getElementById('current-year').textContent = new Date().getFullYear();

    window.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', resizeCanvas, { passive: true });
    window.addEventListener('orientationchange', resizeCanvas, { passive: true });

    const handleMotionChange = () => {
      renderedFrame = -1;
      resizeCanvas();
    };
    if (typeof reducedMotion.addEventListener === 'function') reducedMotion.addEventListener('change', handleMotionChange);
    else reducedMotion.addListener(handleMotionChange);
  }

  async function start() {
    initialiseInteractions();
    await Promise.all(Array.from({ length: FRAME_COUNT }, (_, index) => loadFrame(index)));

    targetFrame = reducedMotion.matches ? FRAME_COUNT - 1 : 0;
    resizeCanvas();
    drawFrame(targetFrame);
    renderedFrame = targetFrame;

    requestAnimationFrame(() => {
      loader.classList.add('is-complete');
      body.classList.remove('is-loading');
      updateScrollState();
      window.setTimeout(() => loader.setAttribute('hidden', ''), 850);
    });
  }

  start();
})();
