import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const templatePath = path.join(__dirname, 'ui', 'src', 'template.html');
const entryPath = path.join(__dirname, 'ui', 'src', 'app.js');
const outDir = path.join(__dirname, 'ui', 'dist');
const outHtmlPath = path.join(outDir, 'index.html');

fs.mkdirSync(outDir, { recursive: true });

const result = await esbuild.build({
  entryPoints: [entryPath],
  bundle: true,
  minify: true,
  format: 'iife',
  write: false,
  target: ['es2022'],
});

const bundledJs = result.outputFiles[0].text;
const template = fs.readFileSync(templatePath, 'utf8');
const finalHtml = template.replace('<!--__APP_SCRIPT__-->', () => `<script>${bundledJs}</script>`);

fs.writeFileSync(outHtmlPath, finalHtml, 'utf8');
console.log(`Built ${outHtmlPath} (${Buffer.byteLength(finalHtml, 'utf8')} bytes)`);
