FROM denoland/deno:2.9.8
WORKDIR /app
COPY deno.json deno.lock ./
RUN deno install --frozen
COPY src ./src
COPY drizzle ./drizzle
RUN deno cache --frozen src/main.ts
RUN mkdir -p /data/uploads && chown -R deno:deno /data
USER deno
ENV APP_ENV=production DATABASE_URL=file:/data/tasks.db PORT=8000 KV_PATH=/data/cache.sqlite UPLOAD_DIR=/data/uploads
EXPOSE 8000
CMD ["run", "--unstable-kv", "--unstable-cron", "--allow-net", "--allow-env", "--allow-read", "--allow-write=/data", "--allow-ffi", "--allow-sys", "src/main.ts"]
