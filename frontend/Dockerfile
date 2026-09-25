FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# The demo must run the production build, not the Vite dev server, so the
# manifest, icons and service worker are verified with their real paths.
RUN npm run build

EXPOSE 4173

CMD ["npm", "run", "preview"]
