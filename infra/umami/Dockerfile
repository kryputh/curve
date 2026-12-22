# Official Umami 3.5.0 image, pinned to the verified manifest digest.
FROM ghcr.io/umami-software/umami:3.5.0@sha256:b64f40400d77bcadd39cf5c62a1e368c99524ca442024f96e1133355a19a5dbc
USER root
RUN mkdir -p /opt/curve-bootstrap && printf '{}' > /opt/curve-bootstrap/package.json && pnpm --dir /opt/curve-bootstrap add bcryptjs@3.0.3 --ignore-scripts
USER nextjs
COPY --chown=nextjs:nodejs infra/umami/secure-admin.mjs /app/secure-admin.mjs
COPY --chown=nextjs:nodejs infra/umami/start.sh /app/curve-start.sh
CMD ["sh", "/app/curve-start.sh"]
