document.addEventListener('DOMContentLoaded', () => {

  const FORMS = [
    { id: 'volunteer-form', successMessage: "Thank you for volunteering, we've received your application and will be in touch" },
    { id: 'contact-form', successMessage: "Thank you for reaching out, we've received your message and will be in touch" }
  ];

  FORMS.forEach(({ id, successMessage }) => {
    const form = document.getElementById(id);
    if(form) initForm(form, successMessage);
  });

  function initForm(form, successMessage){
    const phoneInput = form.querySelector('#phone');
    const phoneHint = document.getElementById('phone-hint');
    const phoneHintDefault = phoneHint ? phoneHint.textContent : '';
    const status = document.getElementById('form-status');
    const genderOptions = form.querySelectorAll('.gender-option');
    const submitBtn = form.querySelector('button[type="submit"]');
    const submitBtnDefaultText = submitBtn.textContent;

    const SLOW_MS = 15000;              // show a "please wait" note after this long
    const TIMEOUT_MS = 60000;           // give up waiting after this long
    const MESSAGE_MS = 8000;            // alerts above the button fade away after this long
    const NETWORK_LOCK_MS = 10000;      // brief pause after an unconfirmed send
    const RECENT_MS = 3 * 60 * 1000;    // block a repeat from this device for 3 minutes
    const STORAGE_KEY = 'glf-last-submit-' + form.id;

    let submitting = false;
    let blockedUntil = 0;
    let statusTimer = null;

    /* ---------- Feedback alert (fades away after a few seconds unless it is a "please wait" note) ---------- */
    function setStatus(message, type, scroll, persist){
      clearTimeout(statusTimer);
      status.textContent = message || '';
      status.className = (message && type) ? `form-status ${type}` : 'form-status';
      status.setAttribute('role', type === 'error' ? 'alert' : 'status');
      if(message && scroll) status.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if(message && !persist) statusTimer = setTimeout(() => setStatus(''), MESSAGE_MS);
    }

    /* ---------- Submit button (only locked while a send is in progress) ---------- */
    function lockButton(label){
      submitBtn.disabled = true;
      submitBtn.textContent = label;
    }
    function unlockButton(){
      submitBtn.disabled = false;
      submitBtn.textContent = submitBtnDefaultText;
    }

    function rememberSubmit(){
      try { localStorage.setItem(STORAGE_KEY, String(Date.now())); } catch(e){}
    }
    function submittedRecently(){
      try {
        const last = Number(localStorage.getItem(STORAGE_KEY));
        return last && (Date.now() - last) < RECENT_MS;
      } catch(e){ return false; }
    }

    /* ---------- Gender pills (fallback for browsers without :has()) ---------- */
    genderOptions.forEach(option => {
      const radio = option.querySelector('input[type="radio"]');
      if(!radio) return;
      radio.addEventListener('change', () => {
        genderOptions.forEach(o => o.classList.remove('is-checked'));
        if(radio.checked) option.classList.add('is-checked');
      });
    });

    /* ---------- Field checks ---------- */
    // Accepts international numbers: an optional leading +, then 7–15 digits.
    const INTL_PHONE_PATTERN = /^\+?\d{7,15}$/;
    const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    const MISSING = {
      name: 'Please enter your full name.',
      gender: 'Please select your gender.',
      age: 'Please enter your age.',
      email: 'Please enter your email address.',
      phone: 'Please enter your phone number.',
      location: 'Please select your location.',
      location_other: 'Please tell us your location.',
      message: form.id === 'contact-form' ? 'Please type your message.' : 'Please tell us a little about yourself.'
    };

    function normalizePhone(value){
      return value.replace(/[\s-]/g, '');
    }

    // One control per field (radio buttons count once per group).
    function getControls(){
      const seen = new Set();
      return Array.from(form.querySelectorAll('input[required], select[required], textarea[required]')).filter(el => {
        if(el.type === 'radio'){
          if(seen.has(el.name)) return false;
          seen.add(el.name);
        }
        return true;
      });
    }

    // Returns an error message, or '' when the field is fine.
    function check(el){
      const key = el.name || el.id;
      if(el.type === 'radio'){
        return form.querySelector(`input[name="${el.name}"]:checked`) ? '' : (MISSING[key] || 'Please choose an option.');
      }
      const value = (el.value || '').trim();
      if(!value) return MISSING[key] || 'This field is required.';
      if(el.type === 'email' && !EMAIL_PATTERN.test(value)) return 'Please enter a valid email address, e.g. name@example.com.';
      if(el.type === 'number'){
        const n = Number(value);
        if(Number.isNaN(n)) return 'Please enter a valid number.';
        if(el.min !== '' && n < Number(el.min)) return key === 'age' ? 'You must be 18 or older to volunteer.' : `The minimum is ${el.min}.`;
        if(el.max !== '' && n > Number(el.max)) return 'Please enter a valid age.';
      }
      if(el === phoneInput && !INTL_PHONE_PATTERN.test(normalizePhone(value))){
        return 'Enter a valid phone number (7–15 digits), e.g. +1 415 555 0132 or +44 7911 123456.';
      }
      return '';
    }

    // Shows or clears the error on a field. Nothing the visitor typed is ever touched.
    function showError(el, message){
      const group = el.closest('.form-group');
      if(!group) return;
      group.classList.toggle('has-error', !!message);

      const controls = el.type === 'radio' ? form.querySelectorAll(`input[name="${el.name}"]`) : [el];
      controls.forEach(c => c.setAttribute('aria-invalid', String(!!message)));

      if(el === phoneInput && phoneHint){
        phoneHint.textContent = message || phoneHintDefault;
        phoneHint.classList.toggle('error', !!message);
        return;
      }

      let msg = group.querySelector('.form-error');
      if(message){
        if(!msg){
          msg = document.createElement('p');
          msg.className = 'form-error';
          msg.id = 'error-' + (el.name || el.id);
          group.appendChild(msg);
        }
        msg.textContent = message;
        controls.forEach(c => c.setAttribute('aria-describedby', msg.id));
      } else if(msg){
        msg.remove();
        controls.forEach(c => c.removeAttribute('aria-describedby'));
      }
    }

    function focusField(el){
      el.focus({ preventScroll: true });
      (el.closest('.form-group') || el).scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    // Clear a field's error as soon as the visitor fixes it.
    getControls().forEach(el => {
      const group = el.closest('.form-group');
      const revalidate = () => {
        if(group && group.classList.contains('has-error')) showError(el, check(el));
      };
      el.addEventListener('input', revalidate);
      el.addEventListener('change', revalidate);
    });
    form.querySelectorAll('input[type="radio"]').forEach(r => {
      r.addEventListener('change', () => {
        const group = r.closest('.form-group');
        if(group && group.classList.contains('has-error')) showError(r, check(r));
      });
    });

    // Live phone hint while typing (only complains once something has been typed).
    function liveCheckPhone(){
      if(!phoneInput) return;
      const value = phoneInput.value.trim();
      if(value) showError(phoneInput, check(phoneInput));
      else if(!phoneInput.closest('.form-group').classList.contains('has-error')) showError(phoneInput, '');
    }
    if(phoneInput){
      phoneInput.addEventListener('input', liveCheckPhone);
      phoneInput.addEventListener('blur', liveCheckPhone);
    }

    /* ---------- "Other" location: reveal a text field when chosen ---------- */
    const locationSelect = form.querySelector('#location');
    const otherGroup = form.querySelector('#location-other-group');
    const otherInput = form.querySelector('#location-other');

    function resetOtherLocation(){
      if(!otherGroup || !otherInput) return;
      otherGroup.hidden = true;
      otherInput.required = false;
      otherInput.value = '';
      showError(otherInput, '');
    }

    if(locationSelect && otherGroup && otherInput){
      locationSelect.addEventListener('change', () => {
        if(locationSelect.value === 'other'){
          otherGroup.hidden = false;
          otherInput.required = true;
          otherInput.focus({ preventScroll: true });
        } else {
          resetOtherLocation();
        }
      });

      // Clear the custom-location error as soon as the visitor types something.
      otherInput.addEventListener('input', () => {
        const group = otherInput.closest('.form-group');
        if(group && group.classList.contains('has-error')) showError(otherInput, check(otherInput));
      });
    }

    function resetFormVisuals(){
      form.reset();
      genderOptions.forEach(o => o.classList.remove('is-checked'));
      resetOtherLocation();
      getControls().forEach(el => showError(el, ''));
    }

    /* ---------- Submit ---------- */
    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      // Ignore repeat clicks, double taps and Enter key presses while a send is running.
      if(submitting) return;

      if(Date.now() < blockedUntil){
        setStatus('Please wait a moment before trying again.', 'info', true);
        return;
      }

      // Already sent from this device a moment ago: don't send it twice.
      if(submittedRecently()){
        setStatus("We've already received your submission, thank you.", 'info', true);
        return;
      }

      // Check every field first. If anything is wrong, nothing is sent and nothing is cleared.
      let firstInvalid = null;
      getControls().forEach(el => {
        const message = check(el);
        showError(el, message);
        if(message && !firstInvalid) firstInvalid = el;
      });
      if(firstInvalid){
        setStatus('Please fill in the highlighted fields and try again.', 'error');
        focusField(firstInvalid);
        return;
      }

      submitting = true;
      lockButton('Submitting…');
      setStatus('', null);

      const slowTimer = setTimeout(() => {
        setStatus("This is taking longer than usual. Please keep this page open and don't submit again. We'll confirm here once it goes through.", 'info', false, true);
      }, SLOW_MS);
      const controller = new AbortController();
      const abortTimer = setTimeout(() => controller.abort(), TIMEOUT_MS);

      try {
        const formData = new FormData(form);

        // When "Other" is chosen, send the custom text as the final location
        // instead of the literal word "other", and drop the helper field.
        if(locationSelect && locationSelect.value === 'other' && otherInput){
          formData.set('location', otherInput.value.trim());
          formData.delete('location_other');
        }

        const response = await fetch('https://api.web3forms.com/submit', {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: formData,
          signal: controller.signal
        });

        const result = await response.json();

        if(response.ok && result.success){
          setStatus(successMessage, 'success', true);
          resetFormVisuals();
          rememberSubmit();
          unlockButton();
        } else {
          // The service answered but refused it, so nothing was sent and it is safe to try again.
          console.error('Form submission rejected:', result.message);
          setStatus("Something went wrong sending your message. Please try again, or email us directly at info@gracelifefoundation.org.", 'error', true);
          unlockButton();
        }
      } catch(err){
        // No answer: we can't tell whether it arrived, so ask them to wait before trying again.
        console.error('Form submission error:', err);
        setStatus("We couldn't confirm that this was sent. Please check your internet connection and try again in a moment, or email us directly at info@gracelifefoundation.org.", 'error', true);
        blockedUntil = Date.now() + NETWORK_LOCK_MS;
        unlockButton();
      } finally {
        clearTimeout(slowTimer);
        clearTimeout(abortTimer);
        submitting = false;
      }
    });
  }
});