# Site da Chamô AI (chamoai.com.br): cópia fiel do site publicado no Framer, servida por Nginx.
# Para atualizar a cópia: node ferramentas/espelhar.mjs (ver README.md).
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY public/ /usr/share/nginx/html/
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/saude >/dev/null || exit 1
