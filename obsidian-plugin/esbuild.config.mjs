import esbuild from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';

const watch = process.argv.includes('--watch');
const outdir = '../content/.obsidian/plugins/dro-site';
mkdirSync(outdir, { recursive: true });
copyFileSync('manifest.json', `${outdir}/manifest.json`);

const ctx = await esbuild.context({
  entryPoints: ['src/main.ts'],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'es2022',
  external: ['obsidian', 'electron', '@codemirror/*', '@lezer/*', 'node:*', 'child_process', 'fs', 'path'],
  outfile: `${outdir}/main.js`,
  sourcemap: watch ? 'inline' : false,
  minify: !watch,
  logLevel: 'info',
});

if (watch) await ctx.watch();
else {
  await ctx.rebuild();
  await ctx.dispose();
}
