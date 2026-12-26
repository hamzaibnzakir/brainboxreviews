# Multi-stage build: the build step needs devDependencies (Vite, adm-zip),
# the runtime image only needs production ones.
FROM node:22-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# The Chrome extension zip is built pointing at this URL.
ARG SHOPIFY_APP_URL=https://app.reviews.brainboxecomlab.com
ENV SHOPIFY_APP_URL=$SHOPIFY_APP_URL
RUN npx prisma generate && npm run build

FROM node:22-alpine
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/build ./build
COPY --from=build /app/public ./public
COPY prisma ./prisma
RUN npx prisma generate
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
# Apply pending migrations, then start. (prisma generate already ran at build time.)
# "exec" makes node the main process, so it hears Docker's stop signal and can finish the email in hand.
CMD ["sh", "-c", "npx prisma migrate deploy && exec node node_modules/@react-router/serve/bin.js ./build/server/index.js"]
