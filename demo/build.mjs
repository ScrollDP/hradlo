// Puts the demo together: node demo/build.mjs WASM FOLDER, see tools/build_demo.sh.
// The pages come from the program itself, so they are the same as in the application.
import {copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";

const [wasm, folder] = process.argv.slice(2), demo = dirname(fileURLToPath(import.meta.url)), web = join(demo, "../src/web");
if (!wasm || !folder) throw Error("node demo/build.mjs WASM FOLDER");

const nothing = () => 0;
const module = new WebAssembly.Module(readFileSync(wasm));
const wanted = Object.fromEntries(WebAssembly.Module.imports(module).map(({name}) => [name, nothing]));
const core = new WebAssembly.Instance(module, {wasi_snapshot_preview1:{...wanted, random_get:(at, n) => { crypto.getRandomValues(new Uint8Array(core.memory.buffer, at, n)); return 0; }}}).exports;
core._initialize?.();
const put = text => { const b = Buffer.from(text); new Uint8Array(core.memory.buffer, core.buffer(b.length), b.length).set(b); return b.length; };
const page = path => {
  const status = core.request(put(path));
  if (status !== 200) throw Error(`${path}: ${status}`);
  return Buffer.from(core.memory.buffer, core.answer(), core.answer_length()).toString();
};

rmSync(folder, {recursive:true, force:true});
const files = new Set();
for (const language of ["en", "cs", "de"]) {
  const up = language === "en" ? "" : "../", to = join(folder, language === "en" ? "" : language);
  mkdirSync(to, {recursive:true});
  put(language); core.start();
  for (const [path, file] of [["/", "index.html"], ["/board", "board.html"]]) {
    const html = page(path).replace(/(src|href)="\/([\w.-]+)"/g, (_, what, name) => { files.add(name); return `${what}="${up}${name}"`; })
      .replace("<head>", `<head>\n<script src="${up}demo.js"></script>`)
      .replace("</head>", `<link rel="stylesheet" href="${up}demo.css">\n</head>`);
    if (!html.includes(`<html lang="${language}">`) || /(src|href)="\//.test(html)) throw Error(`${language}: ${path}`);
    writeFileSync(join(to, file), html);
  }
}
for (const name of files) copyFileSync(name === "icon.svg" ? join(demo, "../tools/icon.svg") : join(web, name), join(folder, name));
for (const name of ["demo.js", "demo.css"]) copyFileSync(join(demo, name), join(folder, name));
cpSync(join(demo, "../src/example.pictures"), join(folder, "pictures"), {recursive:true});
copyFileSync(wasm, join(folder, "demo.wasm"));
