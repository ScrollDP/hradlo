"use strict";
// The demo on the website. The page is the panel of the application, but its requests do not
// go to a server: Hradlo with its simulator runs here as WebAssembly (demo/src/lib.rs). This
// script stands before all others and takes the place of the connection to the program.
// Every visitor has a layout of their own and nothing leaves the browser.
{
  const base = document.currentScript.src.replace(/demo\.js$/, ""), language = document.documentElement.lang;
  const folder = l => l === "en" ? base : `${base}${l}/`;
  const say = (english, czech, german) => ({cs:czech, de:german})[language] ?? english;
  const isBoard = /\/board\.html$/.test(location.pathname), realFetch = window.fetch.bind(window), realOpen = window.open.bind(window);
  // address -> URL of the picture; those of the example until the visitor chooses others
  const pictures = new Proxy({}, {get:(chosen, address) => chosen[address] ?? `${base}pictures/${String(address)}.png`});
  const encoder = new TextEncoder(), decoder = new TextDecoder();
  let core, failed = false, lastPicture = 1;

  // --- the program
  /// The few things that the module wants from a system: time, random numbers, texts for the console
  const system = memory => {
    const view = () => new DataView(memory().buffer);
    return {
      clock_time_get(id, _, to) { view().setBigUint64(to, BigInt(Math.round((id ? performance.now() : Date.now()) * 1e6)), true); return 0; },
      random_get(at, length) { crypto.getRandomValues(new Uint8Array(memory().buffer, at, length)); return 0; },
      environ_sizes_get(count, size) { view().setUint32(count, 0, true); view().setUint32(size, 0, true); return 0; },
      environ_get: () => 0,
      fd_write(_, parts, count, written) {
        let all = 0, text = "";
        for (let i = 0; i < count; i++) {
          const at = view().getUint32(parts + 8 * i, true), length = view().getUint32(parts + 8 * i + 4, true);
          text += decoder.decode(new Uint8Array(memory().buffer, at, length)); all += length;
        }
        console.warn(text); view().setUint32(written, all, true); return 0;
      },
      proc_exit(code) { throw Error(`Hradlo ended: ${code}`); },
    };
  };
  const put = text => { const bytes = encoder.encode(text); new Uint8Array(core.memory.buffer, core.buffer(bytes.length), bytes.length).set(bytes); return bytes.length; };
  async function load() {
    const o = await realFetch(`${base}demo.wasm`);
    if (!o.ok) throw Error(o.status);
    const module = await WebAssembly.compile(await o.arrayBuffer()), had = system(() => core.memory);
    // what is not needed may be asked for, but not used
    const wanted = Object.fromEntries(WebAssembly.Module.imports(module).map(({name}) => [name, had[name] ?? (() => 52)]));
    core = (await WebAssembly.instantiate(module, {wasi_snapshot_preview1:wanted})).exports;
    core._initialize?.();
    put(language); core.start();
  }
  /// A program that has failed must not go on with half of its work done
  const guarded = f => { if (failed) throw Error("failed"); try { return f(); } catch (e) { fail(e); throw e; } };
  function ask(path, body = "") {
    return guarded(() => {
      const length = put(path); put(path + body);
      const status = core.request(length);
      return {status, text:decoder.decode(new Uint8Array(core.memory.buffer, core.answer(), core.answer_length()))};
    });
  }
  function fail(e) {
    if (failed) return;
    failed = true;
    console.error(e);
    const box = document.createElement("div"), again = document.createElement("button");
    box.className = "banner"; box.id = "demoFailed"; box.setAttribute("role", "alert");
    again.textContent = say("Start again", "Spustit znovu", "Neu starten"); again.onclick = () => location.reload();
    box.append(say("The demo has stopped.", "Demo se zastavilo.", "Die Demo wurde angehalten."), " ", again);
    const show = () => document.querySelector("header").after(box);
    if (document.querySelector("header")) show(); else addEventListener("DOMContentLoaded", show);
  }
  const ready = isBoard ? Promise.resolve() : load().catch(e => { fail(e); throw e; });
  ready.catch(() => {});

  // --- in place of the connection
  window.fetch = async (path, options = {}) => {
    if (typeof path !== "string" || !path.startsWith("/")) return realFetch(path, options);
    if (isBoard) return fromPanel(path);
    await ready;
    let body = options.body ?? "";
    if (path === "/command" && body.startsWith("language ")) { location.href = `${folder(body.slice(9))}index.html`; return new Response(""); }
    const picture = /^\/picture\/(\d+)$/.exec(path);
    if (picture) {
      const [, address] = picture, number = ++lastPicture, blob = new Blob([body], {type:"image/png"});
      if (blob.size) { pictures[address] = URL.createObjectURL(blob); body = `${number}`; } else body = "";
    }
    const {status, text} = ask(path, body);
    return new Response(text, {status});
  };
  /// The state comes ten times in a second when it changes and once when it does not, as from the application
  window.EventSource = class {
    constructor() {
      let before = performance.now(), sent = 0, last = "";
      ready.then(() => {
        before = performance.now();
        const timer = setInterval(() => {
          try {
            const now = performance.now();
            guarded(() => core.advance(now - before)); before = now;
            if (now - sent < 95) return;
            const {text} = ask("/events");
            if (text === last && now - sent < 1000) return;
            last = text; sent = now;
            this.onmessage?.({data:text});
          } catch (e) { if (failed) clearInterval(timer); else throw e; }
        }, 50);
      }, () => {});
    }
  };

  // --- the departure board is in a window of its own and asks the panel that has opened it
  window.open = (path, ...rest) => realOpen(path === "/board" ? "board.html" : path, ...rest);
  function fromPanel(path) {
    const panel = window.opener;
    if (!panel || panel.closed || !panel.hradloDemo) throw Error("the panel is closed");
    const {status, text} = panel.hradloDemo.ask(path), now = JSON.parse(text).language;
    if (now !== language) { location.replace(`${folder(now)}board.html`); return new Promise(() => {}); }
    return new Response(text, {status});
  }
  window.hradloDemo = {ask, pictures};

  // --- the page: only what belongs to the simulator
  if (!isBoard) addEventListener("DOMContentLoaded", () => {
    const home = language === "en" ? `${base}../index.html` : `${base}../${language}/index.html`, bar = document.querySelector("#simBar");
    bar.firstElementChild.textContent = say("Demo with a simulated layout, everything runs in your browser", "Demo se simulovaným kolejištěm, vše běží ve vašem prohlížeči", "Demo mit einer simulierten Anlage, alles läuft in Ihrem Browser");
    const link = (text, href) => Object.assign(document.createElement("a"), {textContent:text, href});
    bar.append(" ", link(say("Download Hradlo", "Stáhnout Hradlo", "Hradlo herunterladen"), `${home}#download`));
    // chapters of the guide about a command station, decoders and other devices
    for (const id of ["decoders", "real", "profiles"]) { const i = CHAPTERS.findIndex(c => c.id === id); if (i >= 0) CHAPTERS.splice(i, 1); }
  });
}
