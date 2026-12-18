import { execFile } from 'child_process';
import { readFile } from 'fs/promises';
import { dirname, join } from 'path';
import { FileSystemAdapter, Modal, Notice, Setting, parseYaml, type App, type Plugin } from 'obsidian';
import { ACTIONS_URL, publish, type GitRunner } from './lib/publish';

class ConfirmDraftsModal extends Modal {
  constructor(app: App, private drafts: string[], private done: (ok: boolean) => void) {
    super(app);
  }
  private settled = false;
  private settle(ok: boolean) {
    if (this.settled) return;
    this.settled = true;
    this.done(ok);
    this.close();
  }
  onOpen() {
    this.titleEl.setText('Publish drafts?');
    this.contentEl.createEl('p', { text: 'These notes are marked draft: true:' });
    const ul = this.contentEl.createEl('ul');
    this.drafts.forEach((d) => ul.createEl('li', { text: d }));
    new Setting(this.contentEl)
      .addButton((b) => b.setButtonText('Cancel').onClick(() => this.settle(false)))
      .addButton((b) => b.setButtonText('Publish anyway').setCta().onClick(() => this.settle(true)));
  }
  onClose() {
    this.contentEl.empty();
    this.settle(false);
  }
}

export function registerPublishCommand(plugin: Plugin) {
  plugin.addCommand({
    id: 'publish',
    name: 'Publish',
    callback: async () => {
      const adapter = plugin.app.vault.adapter;
      if (!(adapter instanceof FileSystemAdapter)) return new Notice('Publish needs a desktop vault.');
      const root = dirname(adapter.getBasePath());
      const git: GitRunner = (args) =>
        new Promise((resolve) =>
          execFile('git', args, { cwd: root }, (err, stdout, stderr) =>
            resolve({ stdout, stderr: stderr || (err && !('code' in err) ? String(err) : stderr), code: err ? (typeof err.code === 'number' ? err.code : 1) : 0 }),
          ),
        );
      await publish({
        git,
        readFile: (p) => readFile(join(root, p), 'utf8'),
        parseYaml,
        confirmDrafts: (drafts) => new Promise((res) => new ConfirmDraftsModal(plugin.app, drafts, res).open()),
        notify: (m) => new Notice(m, 15000),
        actionsUrl: ACTIONS_URL,
      });
    },
  });
}
