FROM node:24-bookworm-slim
ENV NODE_ENV=production PORT=3001
WORKDIR /app/backend
COPY --chown=node:node backend/ ./
RUN mkdir -p /app/data /app/backups && chown -R node:node /app
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD node -e "fetch('http://127.0.0.1:3001/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
