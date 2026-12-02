# Site da Chamô AI (chamoai.com.br)

Cópia fiel do site publicado no Framer, servida por Nginx. Fica fora do repositório do CRM (mesma regra do site da Phone Cart).

## O que tem aqui
- `public/`: o site. `index.html`, `politica-de-privacidade.html` e `404.html` (esta escrita à mão); `_f/` = scripts, fontes, imagens e vídeo que estavam em `framerusercontent.com`; `_f/r/N/` = imagens no tamanho reduzido N.
- `nginx.conf` e `Dockerfile`: o serviço (porta 80, `/saude` para o healthcheck).
- `ferramentas/espelhar.mjs`: refaz a cópia a partir do site no ar.

## Rodar local
```
docker build -t chamoai-site .
docker run -d --name chamoai-site-teste -p 127.0.0.1:8090:80 chamoai-site
```
Abrir http://127.0.0.1:8090

## Atualizar a cópia (enquanto o site ainda existe no Framer)
```
node ferramentas/espelhar.mjs
```
Baixa as páginas e tudo o que elas usam, troca os endereços do Framer por arquivos locais, tira o script de estatísticas do Framer e desliga a barra de edição. Sai com erro se algum arquivo falhar. Os originais dos arquivos de texto ficam em `.origem/` (fora do Git). Para copiar de outro endereço: `ORIGEM=https://... node ferramentas/espelhar.mjs`.

## Editar sem o Framer
- Texto: procurar a frase em `public/index.html` (aparece no HTML e, às vezes, de novo num `.mjs` de `public/_f/sites/`; trocar nos dois, senão o texto volta ao original quando a página termina de carregar).
- Imagem: trocar o arquivo em `public/_f/images/` mantendo nome e proporção, e apagar as cópias reduzidas dele em `public/_f/r/*/`.
- Mudar layout não é prático aqui: o código é gerado pelo Framer.

## Publicar
Serviço próprio no Easypanel a partir deste repositório (Dockerfile). O domínio só troca quando decidido: registros `@` e `www` na Hostinger; não mexer em MX/TXT nem no `teste`.
