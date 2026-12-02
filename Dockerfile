FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 DATA_DIR=/app/runtime
COPY --chown=node:node package.json server.js ./
COPY --chown=node:node lib/ ./lib/
COPY --chown=node:node scripts/ ./scripts/
COPY --chown=node:node data/ ./data/
COPY --chown=node:node public/ ./public/
RUN mkdir -p /app/runtime && chown node:node /app/runtime
USER node
EXPOSE 8080
VOLUME ["/app/runtime"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD node -e "fetch('http://127.0.0.1:8080/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
