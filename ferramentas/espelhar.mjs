// Copia o site publicado no Framer (chamoai.com.br) para a pasta public/, com todos os arquivos
// locais: HTML das páginas, scripts, fontes, imagens e vídeos. Uso: node ferramentas/espelhar.mjs
// Pode rodar de novo a qualquer hora: baixa só o que falta e reescreve as páginas.
import { mkdir, writeFile, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ORIGEM = process.env.ORIGEM || 'https://chamoai.com.br';
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const PAGINAS = [
  { caminho: '/', arquivo: 'index.html' },
  { caminho: '/politica-de-privacidade', arquivo: 'politica-de-privacidade.html' },
];
// Hosts copiados para dentro do site e a pasta de cada um.
const HOSTS = { 'framerusercontent.com': '_f', 'fonts.gstatic.com': '_g' };
const TEXTO = /\.(mjs|js|json|css|html|svg)$/i;
const RE_URL = /https:\/\/(framerusercontent\.com|fonts\.gstatic\.com)\/[A-Za-z0-9_\-.\/~%@+]+/g;
const RE_RELATIVO = /["'`](\.{1,2}\/[A-Za-z0-9_\-.\/]+\.(?:mjs|js|json|css))["'`]/g;
const RE_REDUZIDA = /https:\/\/framerusercontent\.com\/images\/([A-Za-z0-9_\-.]+)\?(?:[^"'\s)>]*?(?:&amp;|&))?scale-down-to=(\d+)/g;

const vistos = new Map(); // url sem consulta -> caminho local
const fila = [];
const reduzidas = new Set(); // "nome|N"
const externos = new Map();
const falhas = [];

function limpar(url) { return url.replace(/[.,;:)\]]+$/, ''); }
function localDe(url) {
  const u = new URL(url);
  return path.join(RAIZ, HOSTS[u.hostname], decodeURIComponent(u.pathname));
}
function enfileirar(url) {
  url = limpar(url);
  const u = new URL(url);
  if (!HOSTS[u.hostname] || u.pathname.endsWith('/')) return;
  const chave = u.origin + u.pathname;
  if (vistos.has(chave)) return;
  vistos.set(chave, localDe(chave));
  fila.push(chave);
}
function varrer(texto, base) {
  for (const m of texto.matchAll(RE_URL)) enfileirar(m[0]);
  for (const m of texto.matchAll(RE_REDUZIDA)) reduzidas.add(m[1] + '|' + m[2]);
  if (base) for (const m of texto.matchAll(RE_RELATIVO)) {
    try { enfileirar(new URL(m[1], base).href); } catch { /* não é endereço */ }
  }
  for (const m of texto.matchAll(/https?:\/\/([a-zA-Z0-9.-]+\.[a-z]{2,})/g)) {
    if (!HOSTS[m[1]]) externos.set(m[1], (externos.get(m[1]) || 0) + 1);
  }
}
let barraTirada = false;
function reescrever(texto) {
  // Barra de edição do Framer (aparece para quem está logado no Framer): desligada na cópia.
  const semBarra = texto.replace(/EditorBar:\w+===void 0\?void 0:/g, 'EditorBar:!0?void 0:');
  if (semBarra !== texto) barraTirada = true;
  return semBarra
    .replaceAll('https://framerusercontent.com/', '/_f/')
    .replaceAll('https://fonts.gstatic.com/', '/_g/');
}
async function existe(arq) { try { return (await stat(arq)).size > 0; } catch { return false; } }
async function baixar(url, tentativas = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 espelho' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i >= tentativas) throw e;
      await new Promise((ok) => setTimeout(ok, 500 * i));
    }
  }
}
async function gravar(arq, dados) {
  await mkdir(path.dirname(arq), { recursive: true });
  await writeFile(arq, dados);
}
async function processar(url) {
  const arq = vistos.get(url);
  const texto = TEXTO.test(new URL(url).pathname);
  try {
    if (!texto) {
      if (!(await existe(arq))) await gravar(arq, await baixar(url));
      return;
    }
    // Texto: guarda o original ao lado (pasta .origem, fora do public) para rodar de novo sem baixar.
    const guardado = arq.replace(RAIZ, path.join(RAIZ, '..', '.origem'));
    let bruto;
    if (await existe(guardado)) bruto = await readFile(guardado, 'utf8');
    else { bruto = (await baixar(url)).toString('utf8'); await gravar(guardado, bruto); }
    varrer(bruto, url);
    await gravar(arq, reescrever(bruto));
  } catch (e) {
    falhas.push(url + ' -> ' + e.message);
  }
}
async function esvaziarFila(paralelo = 10) {
  const trabalhar = async () => { while (fila.length) await processar(fila.shift()); };
  // Rodadas: arquivo de texto pode pôr mais endereços na fila.
  while (fila.length) await Promise.all(Array.from({ length: paralelo }, trabalhar));
}

function limparPagina(html) {
  return html
    // Estatísticas do Framer e barra de edição: não fazem parte do site.
    .replace(/<script[^>]*src="https:\/\/events\.framer\.com\/script[^"]*"[^>]*><\/script>/g, '')
    .replace(/<script>try\{if\(localStorage\.getItem\("__framer_force_showing_editorbar_since"\)\)[\s\S]*?<\/script>/, '');
}

const paginas = [];
for (const p of PAGINAS) {
  const r = await fetch(ORIGEM + p.caminho, { headers: { 'user-agent': 'Mozilla/5.0 espelho' } });
  if (!r.ok && !(p.aceita404 && r.status === 404)) throw new Error(p.caminho + ': HTTP ' + r.status);
  const html = await r.text();
  varrer(html, null);
  paginas.push({ ...p, html });
}
await esvaziarFila();

// Imagens em tamanho reduzido (o Framer entrega por ?scale-down-to=N): ficam em _f/r/N/nome.
let nReduzidas = 0;
const tarefas = [...reduzidas].map((par) => async () => {
  const [nome, n] = par.split('|');
  const arq = path.join(RAIZ, '_f', 'r', n, nome);
  if (await existe(arq)) { nReduzidas++; return; }
  try {
    await gravar(arq, await baixar(`https://framerusercontent.com/images/${nome}?scale-down-to=${n}`));
    nReduzidas++;
  } catch (e) { falhas.push(`${nome}?scale-down-to=${n} -> ${e.message}`); }
});
{
  let i = 0;
  await Promise.all(Array.from({ length: 10 }, async () => { while (i < tarefas.length) await tarefas[i++](); }));
}

for (const p of paginas) await gravar(path.join(RAIZ, p.arquivo), reescrever(limparPagina(p.html)));

console.log(`Páginas: ${paginas.length} · arquivos: ${vistos.size} · imagens reduzidas: ${nReduzidas}`);
console.log('Outros endereços citados (não copiados):');
for (const [h, n] of [...externos].sort((a, b) => b[1] - a[1])) console.log(`  ${n}\t${h}`);
if (!barraTirada) { console.log('AVISO: não achei o trecho da barra de edição do Framer; conferir se a cópia ainda chama framer.com.'); process.exitCode = 1; }
if (falhas.length) { console.log(`FALHAS (${falhas.length}):`); for (const f of falhas) console.log('  ' + f); process.exitCode = 1; }
