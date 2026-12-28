/** The visitor's own choice, kept only in their browser. The key is absent unless they say no. */
const KEY = 'count-views';

/** 'unknown' when the browser blocks storage: we cannot see a "no", so nothing is counted. */
export function choice(): 'yes' | 'no' | 'unknown' {
  try {
    return localStorage.getItem(KEY) === 'no' ? 'no' : 'yes';
  } catch {
    return 'unknown';
  }
}

/** False if the browser could not remember it. */
export function choose(value: 'yes' | 'no'): boolean {
  try {
    if (value === 'no') localStorage.setItem(KEY, 'no');
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}

/** True if the browser itself asks sites not to track. */
export function asksNotToTrack(): boolean {
  const browser = navigator as Navigator & { globalPrivacyControl?: boolean };
  return browser.globalPrivacyControl === true || browser.doNotTrack === '1';
}
