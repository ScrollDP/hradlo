"use strict";
// The window "About Hradlo", the same on the start screen and on the panel. `about` comes from
// src/about.rs. The window of the application shows only its own pages, so it opens the links in
// a browser; other devices and the demo are in one already.

function showAbout(dialog, about) {
  const make = (tag, attrs, ...children) => { const e = Object.assign(document.createElement(tag), attrs); e.append(...children); return e; };
  const link = (name, textContent) => make("a", {href:about.links[name], target:"_blank", rel:"noopener", textContent, onclick:e => {
    if (!window.ipc) return;
    e.preventDefault(); window.ipc.postMessage(`open ${name}`);
  }});
  const version = make("span", {textContent:[`${say("Version", "Verze", "Version")} ${about.version}`, about.system].filter(Boolean).join(", ")});
  const copy = make("button", {type:"button", ariaLive:"polite", textContent:say("Copy", "Kopírovat", "Kopieren"), title:say("For a report of a problem", "Pro nahlášení chyby", "Für eine Fehlermeldung"), onclick:() => {
    // a page without https has no other way, and the start screen is such a page
    const field = make("textarea", {value:["Hradlo " + about.version, about.system].filter(Boolean).join(", "), readOnly:true});
    copy.after(field); field.select();
    const done = document.execCommand("copy");
    field.remove(); copy.focus();
    copy.textContent = done ? say("Copied", "Zkopírováno", "Kopiert") : say("Copying failed", "Kopírování selhalo", "Kopieren fehlgeschlagen");
  }});
  const license = make("pre", {textContent:about.license, tabIndex:0, hidden:true});
  const whole = make("button", {type:"button", textContent:say("Text of the license", "Text licence", "Lizenztext"), ariaExpanded:"false", onclick:() => {
    license.hidden = !license.hidden; whole.ariaExpanded = `${!license.hidden}`;
  }});
  const close = make("button", {type:"button", className:"primary", textContent:say("Close", "Zavřít", "Schließen"), onclick:() => dialog.close()});
  dialog.replaceChildren(make("div", {className:"about"},
    make("div", {className:"name"}, make("img", {src:`data:image/svg+xml,${encodeURIComponent(about.icon)}`, alt:""}), make("div", {}, make("h2", {textContent:"Hradlo"}), make("p", {}, version)), copy),
    make("p", {textContent:`© 2026 ${about.author}`}),
    make("p", {textContent:say("Free software under the GNU General Public License, version 3 or later. It comes without any warranty.", "Svobodný software pod licencí GNU General Public License, verze 3 nebo novější. Je zcela bez záruky.", "Freie Software unter der GNU General Public License, Version 3 oder später. Ohne jede Gewährleistung.")}),
    make("p", {textContent:say("Hradlo is not connected with any railway company. The names of railways only identify the signalling systems.", "Hradlo není spojené s žádnou železniční společností. Názvy drah slouží jen k označení návěstních soustav.", "Hradlo steht mit keiner Bahngesellschaft in Verbindung. Die Namen der Bahnen bezeichnen nur die Signalsysteme.")}),
    make("p", {className:"links"}, link("website", say("Website and guide", "Web a návod", "Website und Anleitung")), link("source", say("Source code", "Zdrojový kód", "Quellcode")), link("issues", say("Report a problem", "Nahlásit chybu", "Fehler melden"))),
    make("div", {}, whole), license,
    make("div", {className:"actions"}, close)));
  dialog.showModal();
  close.focus();
}
