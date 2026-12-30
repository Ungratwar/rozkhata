FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr-eng tesseract-ocr fonts-dejavu-core ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /srv/rozkhata
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --chown=node:node src ./src
COPY --chown=node:node backend ./backend
COPY --chown=node:node database ./database
COPY --chown=node:node tests ./tests
USER node
ENV HOST=0.0.0.0 PORT=3030 NODE_ENV=production
EXPOSE 3030
CMD ["node","src/index.js"]
