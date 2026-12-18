export type Kind = 'post' | 'experiment' | 'page';

export const KIND_FOLDER: Record<Kind, string> = {
  post: 'posts',
  experiment: 'experiments',
  page: 'pages',
};

export function formatDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Replace {{title}}, {{date}}, {{slug}} (whitespace-tolerant); unknown keys are left intact. */
export function fillTemplate(template: string, vars: { title: string; date: string; slug: string }): string {
  return template.replace(/\{\{\s*(title|date|slug)\s*\}\}/g, (_, k: keyof typeof vars) => vars[k]);
}

/** Vault-relative path of the new note: <folder>/<slug>.md */
export function notePath(kind: Kind, slug: string): string {
  return `${KIND_FOLDER[kind]}/${slug}.md`;
}

/** True if a note with this slug exists as <slug>.md or as a folder-note <slug>/index.md. */
export function slugExists(kind: Kind, slug: string, existing: Iterable<string>): boolean {
  const set = new Set(existing);
  const dir = KIND_FOLDER[kind];
  return set.has(`${dir}/${slug}.md`) || set.has(`${dir}/${slug}/index.md`);
}
