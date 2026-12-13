// Optional maintenance tool. The deployed website needs no build step.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {identity,agenda} from '../data/content.js';
const path=fileURLToPath(new URL('../index.html',import.meta.url));
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let html=fs.readFileSync(path,'utf8');
html=html.replace(/(<[^>]+data-identity="name"[^>]*>)[^<]*(<\/[^>]+>)/g,(_,a,b)=>a+escape(identity.name)+b);
html=html.replace(/<title>.*?<\/title>/,`<title>${escape(identity.name||'Research')} — Research</title>`);
html=html.replace(/<a data-identity="github"[^>]*>.*?<\/a>/,identity.github?`<a data-identity="github" href="${escape(identity.github)}">GitHub · ${escape(identity.name)}</a>`:'<a data-identity="github" hidden></a>');
for(const key of ['affiliation','background'])html=html.replace(new RegExp(`<p data-identity="${key}"[^>]*>.*?<\\/p>`),`<p data-identity="${key}"${identity[key]?'':' hidden'}>${escape(identity[key])}</p>`);
html=html.replace(/<a data-identity="email"[^>]*>.*?<\/a>/,`<a data-identity="email"${identity.email?` href="mailto:${escape(identity.email)}"`:' hidden'}>${escape(identity.email)}</a>`);
html=html.replace(/<div class="agenda" data-list="agenda">[\s\S]*?<\/div>\n  <\/div>\n<\/section>/,`<div class="agenda" data-list="agenda">${agenda.map((a,i)=>`<div class="agenda-item"><span class="agenda-num">0${i+1}</span><div class="agenda-text"><h3 class="agenda-q">${escape(a.question)}</h3><p class="agenda-body">${escape(a.body)}</p></div></div>`).join('')}</div>\n  </div>\n</section>`);
html=html.replace(/<img data-identity="portrait"[^>]*>/,`<img data-identity="portrait" src="${escape(identity.portrait||'')}" alt="Portrait of ${escape(identity.name)}" width="1448" height="1086" fetchpriority="high" decoding="async"${identity.portrait?'':' hidden'}>`);
fs.writeFileSync(path,html);
