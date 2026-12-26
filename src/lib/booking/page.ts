import { availability, errors, groupSlots, outcome, type Field } from './model';
import { challenge } from './challenge';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const form = document.querySelector('form')!;
const controls = el<HTMLFieldSetElement>('controls');
const day = el<HTMLSelectElement>('day');
const send = el<HTMLButtonElement>('send');
const failure = el('failure');
const details = el('details');
const summary = el('summary');
const reload = el('reload');
const retry = el('retry');
const progress = el('progress');
const refused = new Set<number>();
let zone: string | undefined;
try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* fall back to UTC */ }
let days: ReturnType<typeof groupSlots>;
let start = '';
let token = '';
const blocked = 'The bot check couldn’t load. Check your connection and allow Cloudflare Turnstile, then try again.';
const offline = 'You’re offline. Reconnect to send your request.';

function alertAt(message: string, target = 'feedback') {
  el(target).append(failure);
  failure.textContent = message;
}

function enable() {
  send.disabled = !start || !token || controls.disabled;
}

const bot = challenge(el('widget'), (state, value) => {
  token = value ?? '';
  enable();
  retry.hidden = state !== 'failed';
  el('loading').textContent = state === 'loading' ? 'Loading bot check…' : '';
  if (state === 'failed') alertAt(blocked);
  if (state === 'expired' && !controls.disabled) {
    alertAt(errors.turnstileToken);
    el('check').focus();
  }
  if (value && failure.textContent === errors.turnstileToken) failure.textContent = '';
});
retry.onclick = () => {
  failure.textContent = '';
  el('check').focus();
  bot.load();
};

function clearChoice() {
  start = '';
  summary.textContent = '';
  details.hidden = true;
  bot.clear();
  token = '';
  enable();
}

function renderDay() {
  clearChoice();
  const times = el('times');
  times.replaceChildren();
  for (const slot of days.get(day.value) ?? []) {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'start';
    radio.value = slot.start;
    radio.onchange = () => {
      start = slot.start;
      summary.textContent = slot.summary;
      if (details.hidden) {
        failure.textContent = '';
        details.hidden = false;
        bot.load();
      }
      enable();
    };
    label.append(radio, slot.label);
    times.append(label);
  }
}
day.onchange = () => {
  failure.textContent = '';
  renderDay();
};

async function load(focus = false, conflict = false) {
  clearChoice();
  form.hidden = reload.hidden = true;
  alertAt(conflict ? 'That time is no longer available. Choose another time.' : '', 'notice');
  progress.textContent = 'Finding available times…';
  try {
    const response = await fetch('/api/booking/slots', { signal: AbortSignal.timeout(15000) });
    const result = availability(response.status, await response.json());
    if (!result) throw new Error();
    days = groupSlots(result.starts.filter(s => !refused.has(Date.parse(s))), result.minutes, zone || 'UTC');
    if (days.size) {
      progress.textContent = result.minutes + ' minutes · Times shown in ' + (zone ? 'your time zone (' + zone + ').' : 'UTC.');
      day.replaceChildren(...Array.from(days.keys(), date => new Option(date, date)));
      renderDay();
      form.hidden = false;
      if (focus) day.focus();
      return;
    }
    failure.textContent = '';
    progress.textContent = 'I don’t have any free times right now. Please check back later.';
    reload.textContent = 'Check again';
  } catch {
    progress.textContent = '';
    alertAt('I couldn’t load available times. Check your connection and try again.', 'notice');
    reload.textContent = 'Try again';
  }
  reload.hidden = false;
  if (focus) reload.focus();
}
reload.onclick = () => load(true);

const fields = ['name', 'email', 'note'] as const;
type Detail = typeof fields[number];
const input = (field: Detail) => el<HTMLInputElement | HTMLTextAreaElement>(field);
// Match the Worker’s input rules without importing its server code.
const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;
const UNSAFE_IN_NAME = /[\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069]/u;
function valid(field: Detail) {
  const control = input(field);
  const value = control.value.trim();
  const limit = { name: 80, note: 500, email: 254 };
  if ([...value].length > limit[field]) return false;
  if (field === 'name') return !!value && !UNSAFE_IN_NAME.test(value);
  return field === 'note' || EMAIL.test(value);
}
function mark(field: Detail, invalid: boolean) {
  input(field).setAttribute('aria-invalid', String(invalid));
  el(field + '-error').textContent = invalid ? errors[field] : '';
}
const highlighted = 'Check the highlighted fields.';
for (const field of fields) {
  input(field).oninput = () => {
    if (valid(field)) mark(field, false);
    if (!form.querySelector('[aria-invalid=true]') && failure.textContent === highlighted) failure.textContent = '';
  };
}
function invalid(keys: Field[]) {
  const first = fields.find(field => keys.includes(field));
  for (const field of fields) mark(field, keys.includes(field));
  if (keys.includes('start')) {
    renderDay();
    alertAt(errors.start, 'notice');
    day.focus();
  } else if (first) {
    alertAt(highlighted);
    input(first).focus();
  } else {
    alertAt(errors.turnstileToken);
    el('check').focus();
  }
}
window.addEventListener('online', () => {
  if (failure.textContent === offline) failure.textContent = '';
});

function busy(value: boolean) {
  controls.disabled = value;
  form.setAttribute('aria-busy', String(value));
  el('sending').textContent = value ? 'Sending request…' : '';
  enable();
}

async function request() {
  try {
    const response = await fetch('/api/booking/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        start, name: input('name').value.trim(), email: input('email').value.trim(),
        note: input('note').value.trim(), turnstileToken: token,
      }),
      signal: AbortSignal.timeout(30000),
    });
    return outcome(response.status, await response.json());
  } catch { return 'unavailable' as const; }
}

form.onsubmit = async event => {
  event.preventDefault();
  if (send.disabled || controls.disabled) return;
  const bad = fields.filter(field => !valid(field));
  if (bad.length) return invalid(bad);
  if (!navigator.onLine) return alertAt(offline);
  failure.textContent = '';
  busy(true);
  const result = await request();
  token = '';
  busy(false);
  if (result === 'pending') {
    el('intro').hidden = true;
    el('chosen').textContent = summary.textContent;
    form.reset();
    clearChoice();
    form.hidden = true;
    progress.textContent = '';
    el('sent').hidden = false;
    el('success').focus();
    return;
  }
  if (result === 'slot_taken') {
    refused.add(Date.parse(start));
    return load(true, true);
  }
  if (Array.isArray(result)) invalid(result);
  else if (result === 'bot_check') invalid(['turnstileToken']);
  else {
    alertAt(result === 'too_many'
      ? 'I can’t take another request right now. You may already have a request waiting for review. Please try again later.'
      : 'I couldn’t confirm whether your request went through. Check your connection and try again later.');
    failure.focus();
  }
  if (!details.hidden) bot.reset();
};

void load();
