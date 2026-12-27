import { availability, errors, groupSlots, outcome, type Field, type LengthOption } from './model';
import { bookingApi, watchMeeting } from './link';
import { challenge } from './challenge';
import { calendarMonths, type Slots } from './calendar';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const form = document.querySelector('form')!;
const controls = el<HTMLFieldSetElement>('controls');
const picker = el('picker');
const grid = el('days');
const times = el('times');
const prev = el<HTMLButtonElement>('prev');
const next = el<HTMLButtonElement>('next');
const meta = el('meta');
const send = el<HTMLButtonElement>('send');
const failure = el('failure');
const details = el('details');
const summary = el('summary');
const reload = el('reload');
const retry = el('retry');
const progress = el('progress');
const refused = new Set<string>();
const lengths = el('lengths');
const fixedLength = el('fixed-length');
let minutes: number | undefined;
let selectedDate = '';
const slotKey = (iso: string) => minutes + '/' + Date.parse(iso);
const lengthLabel = (value: number) => value === 60 ? '1 hr' : value + ' min';
const heading = document.querySelector('h1')!;
const intro = el('intro');
const publicTitle = document.title;
const publicHeading = heading.textContent;
let meeting: { code: string | null };
let zone = 'UTC';
try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { /* fall back to UTC */ }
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
  summary.hidden = true;
  details.hidden = true;
  picker.hidden = false;
  lengths.hidden = !lengths.childElementCount;
  fixedLength.hidden = !lengths.hidden;
  bot.clear();
  token = '';
  enable();
}

el('back').onclick = () => {
  clearChoice();
  failure.textContent = '';
  times.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus();
};

function button(text: string) {
  const control = document.createElement('button');
  control.type = 'button';
  control.textContent = text;
  return control;
}

function renderTimes(slots: Slots) {
  times.replaceChildren();
  times.scrollTop = 0;
  const proceed = button('Next');
  proceed.className = 'next-time';
  for (const slot of slots) {
    const row = document.createElement('div');
    row.className = 'slot';
    const time = button(slot.label);
    time.setAttribute('aria-pressed', 'false');
    time.onclick = () => {
      times.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
      time.setAttribute('aria-pressed', 'true');
      row.append(proceed);
      proceed.onclick = () => {
        start = slot.start;
        summary.textContent = slot.summary;
        summary.hidden = false;
        failure.textContent = '';
        picker.hidden = true;
        lengths.hidden = true;
        fixedLength.hidden = false;
        details.hidden = false;
        el('details-title').focus();
        bot.load();
      };
    };
    row.append(time);
    times.append(row);
  }
}

function renderCalendar(days: Map<string, Slots>) {
  const months = calendarMonths(days, zone);
  const preferred = months.findIndex(month => month.days.some(day => day.slots && day.label === selectedDate));
  function renderMonth(index: number) {
    const month = months[index];
    el('month').textContent = month.title;
    prev.disabled = index === 0;
    next.disabled = index === months.length - 1;
    prev.onclick = () => { renderMonth(index - 1); focusDay(); };
    next.onclick = () => { renderMonth(index + 1); focusDay(); };
    grid.replaceChildren();
    const initial = month.days.find(day => day.slots && day.label === selectedDate)
      ?? month.days.find(day => day.slots);
    for (let i = 0; i < month.padding; i++) grid.append(document.createElement('span'));
    for (const { day, slots, label, heading, today } of month.days) {
      const date = button(String(day));
      grid.append(date);
      date.setAttribute('aria-label', label);
      if (today) date.setAttribute('aria-current', 'date');
      if (!slots) {
        date.disabled = true;
        continue;
      }
      date.setAttribute('aria-pressed', 'false');
      const select = () => {
        grid.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
        date.setAttribute('aria-pressed', 'true');
        selectedDate = label;
        el('time-heading').textContent = heading;
        renderTimes(slots);
      };
      date.onclick = () => {
        failure.textContent = '';
        select();
        if (window.matchMedia('(max-width: 760px)').matches) {
          el('time-heading').focus();
          el('time-panel').scrollIntoView({ block: 'start' });
        }
      };
      if (label === initial?.label) select();
    }
  }
  renderMonth(Math.max(0, preferred));
}

function focusDay() {
  grid.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus();
}

function closed() {
  clearChoice();
  form.reset();
  meta.hidden = intro.hidden = form.hidden = reload.hidden = true;
  progress.textContent = '';
  heading.textContent = publicHeading;
  document.title = publicTitle;
  alertAt('This link doesn’t work any more. Please ask me for a new one.', 'notice');
  failure.focus();
}

function showLength(option: LengthOption, focus: boolean) {
  minutes = option.minutes;
  el('duration').textContent = lengthLabel(minutes);
  for (const control of lengths.querySelectorAll('button')) {
    control.setAttribute('aria-pressed', String(Number(control.value) === minutes));
  }
  const days = groupSlots(option.starts.filter(s => !refused.has(slotKey(s))), minutes, zone);
  form.hidden = !days.size;
  reload.hidden = !!days.size;
  if (days.size) {
    progress.textContent = '';
    renderCalendar(days);
    if (focus) focusDay();
  } else {
    progress.textContent = lengths.hidden
      ? 'I don’t have any free times right now. Please check back later.'
      : 'No times available for this length. Try another duration.';
    reload.textContent = 'Check again';
    if (focus) reload.focus();
  }
}

async function load(focus = false, conflict = false) {
  const active = meeting;
  if (active.code === null) return closed();
  clearChoice();
  meta.hidden = form.hidden = reload.hidden = true;
  alertAt(conflict ? 'That time is no longer available. Choose another time.' : '', 'notice');
  progress.textContent = 'Finding available times…';
  try {
    const { status, data, closed: isClosed } = await bookingApi(active.code);
    if (active !== meeting) return;
    if (isClosed) return closed();
    const result = availability(status, data);
    if (!result) throw new Error();
    if (active.code) {
      const title = result.title;
      if (typeof title !== 'string' || !title.trim() || [...title].length > 80) throw new Error();
      heading.textContent = document.title = title;
      intro.hidden = false;
    } else if (result.title !== undefined) throw new Error();
    const options = [result, ...(result.alternatives ?? [])].sort((a, b) => a.minutes - b.minutes);
    lengths.replaceChildren();
    lengths.hidden = options.length === 1;
    fixedLength.hidden = !lengths.hidden;
    if (!lengths.hidden) {
      for (const option of options) {
        const control = button(lengthLabel(option.minutes));
        control.value = String(option.minutes);
        control.onclick = () => {
          if (option.minutes === minutes || picker.hidden || controls.disabled) return;
          failure.textContent = '';
          showLength(option, false);
        };
        lengths.append(control);
      }
    }
    el('zone').textContent = zone;
    meta.hidden = false;
    showLength(options.find(option => option.minutes === minutes) ?? result, focus);
    return;
  } catch {
    if (active !== meeting) return;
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
    clearChoice();
    times.querySelector('.next-time')?.remove();
    times.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
    alertAt(errors.start, 'notice');
    focusDay();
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

async function request(code: string) {
  try {
    const response = await bookingApi(code, JSON.stringify({
      start, durationMinutes: minutes, name: input('name').value.trim(), email: input('email').value.trim(),
      note: input('note').value.trim(), turnstileToken: token,
    }));
    return response.closed ? 'link_closed' : outcome(response.status, response.data);
  } catch { return 'unavailable' as const; }
}

form.onsubmit = async event => {
  event.preventDefault();
  const active = meeting;
  if (send.disabled || controls.disabled || active.code === null) return;
  const bad = fields.filter(field => !valid(field));
  if (bad.length) return invalid(bad);
  if (!navigator.onLine) return alertAt(offline);
  failure.textContent = '';
  busy(true);
  const result = await request(active.code);
  if (active !== meeting) return;
  token = '';
  busy(false);
  if (result === 'link_closed') return closed();
  if (result === 'pending') {
    meta.hidden = intro.hidden = true;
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
    refused.add(slotKey(start));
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

watchMeeting(code => {
  meeting = { code };
  refused.clear();
  minutes = undefined;
  selectedDate = '';
  form.reset();
  for (const field of fields) mark(field, false);
  busy(false);
  el('sent').hidden = true;
  el('chosen').textContent = '';
  heading.textContent = publicHeading;
  document.title = publicTitle;
  intro.hidden = meeting.code !== '';
  void load();
});
