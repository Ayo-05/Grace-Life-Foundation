document.addEventListener('DOMContentLoaded', () => {
  initNav();
  initDropdown();
  initScrollTop();
  initStatRings();
  markActiveNav();
  initDonateModal();
});

/* Mobile hamburger nav */
function initNav(){
  const toggle = document.querySelector('.hamburger');
  const links = document.querySelector('.nav-links');
  if(!toggle || !links) return;

  toggle.addEventListener('click', () => {
    const isOpen = links.classList.toggle('open');
    toggle.classList.toggle('open', isOpen);
    toggle.setAttribute('aria-expanded', String(isOpen));
  });

  links.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      links.classList.remove('open');
      toggle.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
    });
  });
}

/* Highlight the current page in the nav */
function markActiveNav(){
  let current = window.location.pathname.split('/').pop();
  
  // If we are on the homepage (no pathname), default to 'index.html'
  if (current === "" || current === "index") {
    current = "index.html";
  } else if (!current.endsWith('.html')) {
    current = current + ".html"; // append '.html' to match your HTML data-page attributes
  }

  document.querySelectorAll('.nav-links a[data-page]').forEach(link => {
    if(link.dataset.page === current){
      link.classList.add('nav-active');
    } else {
      link.classList.remove('nav-active');
    }
  });

  // Highlight the "Programs" toggle when the current page is inside the dropdown
  // (program anchors point to programs.html, other items use data-page)
  document.querySelectorAll('.has-dropdown').forEach(item => {
    const toggle = item.querySelector('.dropdown-toggle');
    const onProgramsPage = current === 'programs.html';
    const hasActiveChild = item.querySelector('.dropdown-menu a.nav-active');
    if(toggle) toggle.classList.toggle('nav-active', onProgramsPage || !!hasActiveChild);
  });
}

/* Programs dropdown: click/tap to open (hover also works on desktop via media.css) */
function initDropdown(){
  document.querySelectorAll('.has-dropdown').forEach(item => {
    const toggle = item.querySelector('.dropdown-toggle');
    if(!toggle) return;

    const setOpen = (open) => {
      item.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', String(open));
    };

    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setOpen(!item.classList.contains('open'));
    });

    // Choosing an item closes the menu
    item.querySelectorAll('.dropdown-menu a').forEach(a => a.addEventListener('click', () => setOpen(false)));

    // Click outside or Escape closes it
    document.addEventListener('click', (e) => { if(!item.contains(e.target)) setOpen(false); });
    document.addEventListener('keydown', (e) => { if(e.key === 'Escape') setOpen(false); });
  });
}

/* Scroll-to-top button */
function initScrollTop(){
  const btn = document.querySelector('.scroll-top');
  if(!btn) return;

  window.addEventListener('scroll', () => {
    btn.classList.toggle('visible', window.scrollY > 500);
  });

  btn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

/* Animate the impact stat rings based on HTML data-percent */
function initStatRings() {
  const circles = document.querySelectorAll('.stat-ring .fg');
  circles.forEach(circle => {
    const percent = circle.getAttribute('data-percent') || 0;
    // Inject the percentage value directly into the CSS formula calculation
    circle.style.setProperty('--percent', percent);
  });
}

/* Donate modal — bank account details popup, triggered from any .donate-trigger button */
function initDonateModal(){
  const triggers = document.querySelectorAll('.donate-trigger');
  const modal = document.getElementById('donate-modal');
  if(!triggers.length || !modal) return;

  const closeBtn = document.getElementById('donate-modal-close');
  let lastFocused = null;

  function onKeydown(e){
    if(e.key === 'Escape') closeModal();
  }

  function openModal(){
    lastFocused = document.activeElement;
    modal.hidden = false;
    // next frame, so the transition from hidden -> visible actually animates
    requestAnimationFrame(() => modal.classList.add('is-open'));
    document.body.classList.add('modal-open');
    if(closeBtn) closeBtn.focus();
    document.addEventListener('keydown', onKeydown);
  }

  function closeModal(){
    modal.classList.remove('is-open');
    document.body.classList.remove('modal-open');
    document.removeEventListener('keydown', onKeydown);
    setTimeout(() => { modal.hidden = true; }, 250);
    if(lastFocused) lastFocused.focus();
  }

  triggers.forEach(btn => btn.addEventListener('click', openModal));
  if(closeBtn) closeBtn.addEventListener('click', closeModal);

  // Click on the dark backdrop (not the card itself) closes the modal
  modal.addEventListener('click', (e) => {
    if(e.target === modal) closeModal();
  });

  // Copy-to-clipboard for each account number
  modal.querySelectorAll('.copy-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const value = btn.dataset.copyTarget;
      try{
        await navigator.clipboard.writeText(value);
        const original = btn.textContent;
        btn.textContent = 'Copied!';
        btn.classList.add('copied');
        setTimeout(() => {
          btn.textContent = original;
          btn.classList.remove('copied');
        }, 1500);
      }catch(err){
        console.error('Clipboard copy failed:', err);
      }
    });
  });
}
