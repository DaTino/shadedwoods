# The whole app in one image, for hosting: the built page, served by the backend beside its API and
# WebSocket. (docker-compose.yml is for development, with the Vite dev server.) See docs/hosting.md.

FROM node:22-alpine AS page
WORKDIR /page
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend ./
# "true" keeps the arcade and the prototypes, which need no login and show every game
ARG VITE_PROTOTYPES=false
ENV VITE_PROTOTYPES=$VITE_PROTOTYPES
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
COPY --from=page /page/dist ./page
RUN useradd --system woods
USER woods

# production: won't start without real settings (docs/hosting.md), and lists what's wrong with them
ENV APP_ENV=production STATIC_DIR=/app/page PORT=8000
EXPOSE 8000

# One process only: who is connected, and the games in play, are kept in memory.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port $PORT --ws-max-size 65536 --timeout-graceful-shutdown 5"]
