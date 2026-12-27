// Control characters, line separators, and marks that reverse the text around them.
const UNSAFE = /[\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069]/u;

/** One line of 1 to `max` characters that is safe to show. */
export function isPlainLine(text: string, max: number): boolean {
  return text.length > 0 && [...text].length <= max && !UNSAFE.test(text);
}
