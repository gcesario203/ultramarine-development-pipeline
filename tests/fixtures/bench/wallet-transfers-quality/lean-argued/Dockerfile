FROM node:24-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src
RUN mkdir /data && chown node /data
USER node
ENV DATABASE_FILE=/data/wallet.db HOST=0.0.0.0
VOLUME /data
EXPOSE 3000
CMD ["node", "src/server.mjs"]
