FROM mcr.microsoft.com/playwright:v1.66.1-noble
WORKDIR /app
COPY package.json ./
# ブラウザはイメージ側にあるので、パッケージだけ入れる（ブラウザの再取得はしない）
RUN npm install --no-audit --no-fund
COPY shot.mjs ./
ENV LANG=C.UTF-8
CMD ["node", "shot.mjs"]
