import { App, Modal, Notice, Plugin, Setting, TFile } from 'obsidian';
import { slugify } from './lib/slugify';
import { registerPublishCommand } from './publishCommand';
import { registerWidgets } from './widgets';
import { fillTemplate, formatDate, notePath, slugExists, type Kind } from './lib/templates';

class TitleModal extends Modal {
  private value = '';
  constructor(app: App, private label: string, private onSubmit: (title: string) => void) {
    super(app);
  }
  onOpen() {
    this.titleEl.setText(this.label);
    const submit = () => {
      const v = this.value.trim();
      if (!v) return;
      this.close();
      this.onSubmit(v);
    };
    new Setting(this.contentEl).setName('Title').addText((t) => {
      t.onChange((v) => (this.value = v));
      t.inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submit();
      });
      t.inputEl.focus();
    });
    new Setting(this.contentEl).addButton((b) => b.setButtonText('Create').setCta().onClick(submit));
  }
  onClose() {
    this.contentEl.empty();
  }
}

export default class DroSitePlugin extends Plugin {
  async onload() {
    registerPublishCommand(this);
    registerWidgets(this);
    const kinds: [Kind, string][] = [
      ['post', 'New post'],
      ['experiment', 'New experiment'],
      ['page', 'New page'],
    ];
    for (const [kind, name] of kinds) {
      this.addCommand({
        id: `new-${kind}`,
        name,
        callback: () => new TitleModal(this.app, name, (t) => this.create(kind, t)).open(),
      });
    }
  }

  private async create(kind: Kind, title: string) {
    const { vault, workspace } = this.app;
    const slug = slugify(title);
    if (!slug) return new Notice('Title has no usable characters for a slug.');
    const files = vault.getFiles().map((f) => f.path);
    if (slugExists(kind, slug, files)) return new Notice(`A ${kind} with slug "${slug}" already exists.`);

    const tpl = vault.getAbstractFileByPath(`_templates/${kind}.md`);
    if (!(tpl instanceof TFile)) return new Notice(`Template _templates/${kind}.md not found.`);
    const body = fillTemplate(await vault.read(tpl), { title, date: formatDate(new Date()), slug });

    const path = notePath(kind, slug);
    const folder = path.slice(0, path.lastIndexOf('/'));
    if (!vault.getAbstractFileByPath(folder)) await vault.createFolder(folder);
    const file = await vault.create(path, body);
    await workspace.getLeaf(false).openFile(file);
  }
}
