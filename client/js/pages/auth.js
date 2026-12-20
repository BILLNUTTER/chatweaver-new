import { h, mount, icon } from '../dom.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { toast, toastError } from '../ui/toast.js';

const POINTS = [
  ['lock', 'Private by design', 'Messages disappear after 72 hours and attachments expire automatically.'],
  ['users', 'Connect with consent', 'Only mutual contacts can message each other.'],
  ['updates', 'Share 24-hour updates', 'Post text, photos and audio that vanish after a day.'],
  ['shield', 'Professionally moderated', 'Reporting tools and an accountable admin team keep the community safe.'],
];

function field(label, input, hint) {
  return h('div', { class: 'field' }, h('label', {}, label), input, hint ? h('span', { class: 'hint' }, hint) : null);
}

export function renderAuth(root) {
  const state = { view: new URLSearchParams(location.search).has('invite') ? 'register' : 'login', email: '', devCode: '' };
  const card = h('div', { class: 'auth-card' });

  const finish = (session) => { store.token = session.token; location.assign('/'); };
  const submitter = (btn, fn) => async (e) => {
    e.preventDefault();
    btn.disabled = true;
    const label = btn.textContent;
    btn.replaceChildren(h('span', { class: 'spinner' }));
    try { await fn(); } catch (err) { toastError(err); } finally { btn.disabled = false; btn.textContent = label; }
  };
  const tabs = () => h('div', { class: 'tabs' }, ['login', 'register'].map((v) =>
    h('button', { type: 'button', class: state.view === v ? 'on' : '', onclick: () => { state.view = v; draw(); } }, v === 'login' ? 'Sign in' : 'Create account')));

  function login() {
    const email = h('input', { class: 'input', type: 'email', autocomplete: 'email', required: true, placeholder: 'you@company.com' });
    const pass = h('input', { class: 'input', type: 'password', autocomplete: 'current-password', required: true, placeholder: 'Your password' });
    const btn = h('button', { class: 'btn block', type: 'submit' }, 'Sign in');
    return [h('h2', {}, 'Welcome back'), h('p', { class: 'muted' }, 'Sign in to continue to ChatWeaver.'), tabs(),
      h('form', { onsubmit: submitter(btn, async () => finish(await api('/auth/login', { method: 'POST', body: { email: email.value, password: pass.value } }))) },
        field('Email', email), field('Password', pass), btn,
        h('p', { class: 'small', style: 'margin-top:16px;text-align:center' }, h('button', { type: 'button', class: 'link-btn', onclick: () => { state.view = 'forgot'; draw(); } }, 'Forgot your password?')))];
  }

  function register() {
    const f = {
      name: h('input', { class: 'input', required: true, autocomplete: 'name', placeholder: 'Full name' }),
      username: h('input', { class: 'input', required: true, autocomplete: 'username', placeholder: 'yourhandle', pattern: '[a-zA-Z0-9_]{3,32}' }),
      email: h('input', { class: 'input', type: 'email', required: true, autocomplete: 'email', placeholder: 'you@company.com' }),
      phone: h('input', { class: 'input', type: 'tel', required: true, autocomplete: 'tel', placeholder: '+254 700 000 000' }),
      password: h('input', { class: 'input', type: 'password', required: true, minlength: 8, autocomplete: 'new-password', placeholder: 'At least 8 characters' }),
      confirm: h('input', { class: 'input', type: 'password', required: true, autocomplete: 'new-password', placeholder: 'Repeat password' }),
    };
    const btn = h('button', { class: 'btn block', type: 'submit' }, 'Create account');
    return [h('h2', {}, 'Create your account'), h('p', { class: 'muted' }, 'Verify your email and start connecting.'), tabs(),
      h('form', { onsubmit: submitter(btn, async () => {
        if (f.password.value !== f.confirm.value) throw new Error('Passwords do not match.');
        const r = await api('/auth/register', { method: 'POST', body: { name: f.name.value, username: f.username.value, email: f.email.value, phone: f.phone.value, password: f.password.value } });
        Object.assign(state, { view: 'verify', email: r.email, devCode: r.dev_code || '' });
        draw();
      }) },
      h('div', { class: 'grid2' }, field('Full name', f.name), field('Username', f.username)),
      field('Email', f.email), field('Phone number', f.phone, 'Kept private. Used for account security only.'),
      h('div', { class: 'grid2' }, field('Password', f.password), field('Confirm', f.confirm)), btn)];
  }

  function verify() {
    const code = h('input', { class: 'input code-input', inputmode: 'numeric', maxlength: 6, autocomplete: 'one-time-code', placeholder: '000000', required: true });
    code.oninput = () => (code.value = code.value.replace(/\D/g, ''));
    const btn = h('button', { class: 'btn block', type: 'submit' }, 'Verify and continue');
    return [h('h2', {}, 'Check your email'), h('p', { class: 'muted', style: 'margin:6px 0 18px' }, `Enter the 6-digit code we sent to ${state.email}.`),
      state.devCode ? h('div', { class: 'alert warn', style: 'margin-bottom:14px' }, `Email is not configured on this server. Development code: ${state.devCode}`) : null,
      h('form', { onsubmit: submitter(btn, async () => finish(await api('/auth/register/verify', { method: 'POST', body: { email: state.email, code: code.value } }))) },
        field('Verification code', code), btn,
        h('p', { class: 'small', style: 'margin-top:16px;text-align:center' },
          h('button', { type: 'button', class: 'link-btn', onclick: async () => { try { const r = await api('/auth/register/resend', { method: 'POST', body: { email: state.email } }); state.devCode = r.dev_code || ''; toast(r.message); draw(); } catch (e) { toastError(e); } } }, 'Resend code'), ' · ',
          h('button', { type: 'button', class: 'link-btn', onclick: () => { state.view = 'register'; draw(); } }, 'Change details')))];
  }

  function forgot() {
    const email = h('input', { class: 'input', type: 'email', required: true, value: state.email, placeholder: 'you@company.com' });
    const btn = h('button', { class: 'btn block', type: 'submit' }, 'Send reset code');
    return [h('h2', {}, 'Reset your password'), h('p', { class: 'muted', style: 'margin:6px 0 18px' }, 'We will email you a code to choose a new password.'),
      h('form', { onsubmit: submitter(btn, async () => {
        const r = await api('/auth/password/forgot', { method: 'POST', body: { email: email.value } });
        Object.assign(state, { view: 'reset', email: email.value, devCode: r.dev_code || '' });
        draw();
      }) }, field('Email', email), btn,
      h('p', { class: 'small', style: 'margin-top:16px;text-align:center' }, h('button', { type: 'button', class: 'link-btn', onclick: () => { state.view = 'login'; draw(); } }, 'Back to sign in')))];
  }

  function reset() {
    const code = h('input', { class: 'input code-input', inputmode: 'numeric', maxlength: 6, placeholder: '000000', required: true });
    const pass = h('input', { class: 'input', type: 'password', minlength: 8, required: true, autocomplete: 'new-password', placeholder: 'At least 8 characters' });
    const btn = h('button', { class: 'btn block', type: 'submit' }, 'Change password');
    return [h('h2', {}, 'Choose a new password'), h('p', { class: 'muted', style: 'margin:6px 0 18px' }, `Enter the code sent to ${state.email}.`),
      state.devCode ? h('div', { class: 'alert warn', style: 'margin-bottom:14px' }, `Email is not configured. Development code: ${state.devCode}`) : null,
      h('form', { onsubmit: submitter(btn, async () => {
        const r = await api('/auth/password/reset', { method: 'POST', body: { email: state.email, code: code.value, password: pass.value } });
        toast(r.message); state.view = 'login'; draw();
      }) }, field('Reset code', code), field('New password', pass), btn)];
  }

  const views = { login, register, verify, forgot, reset };
  const draw = () => mount(card, views[state.view]());
  draw();

  mount(root, h('div', { class: 'auth' },
    h('section', { class: 'auth-hero' },
      h('div', {}, h('div', { class: 'brand' }, h('img', { src: '/icons/icon-192.png', alt: '' }), 'ChatWeaver'),
        h('h1', {}, 'Conversations that stay professional.'),
        h('p', { class: 'lead' }, 'A private messaging platform to find people, chat securely and share updates with your community.')),
      h('ul', { class: 'hero-points' }, POINTS.map(([ic, t, d]) => h('li', {}, icon(ic), h('span', {}, h('b', { style: 'color:#fff' }, t), ' - ', d))))),
    h('section', { class: 'auth-panel' }, card)));
}
