FROM node:22-alpine
# LibreOffice — конвертация резюме из Word/Excel/картинок в PDF перед отправкой (имя файла «Должность - Имя Фамилия.pdf»)
RUN apk add --no-cache libreoffice font-dejavu font-liberation ttf-freefont
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY . .
CMD ["node", "server.js"]
