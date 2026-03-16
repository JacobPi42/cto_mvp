# Finance Insights MVP

Finance analytics app that turns questions into charts, powered by React, Django, Cube.js, Postgres, and an n8n + LLM workflow.

![Chat to chart showcase](demo_images/01-chat-to-chart-placeholder.png)

## What It Does

- accepts finance questions in natural language
- generates a structured chart response through n8n first, with backend fallback logic
- renders line, bar, area, pie, scatter, and KPI views
- stores chat sessions so users can reopen or delete previous analyses

## Example Flows

Ask:

```text
Show revenue trend for the last 12 months
```

```text
Compare revenue and net profit for the last 6 months
```

```text
What is the latest net profit?
```

![Different chart types showcase](demo_images/02-chart-types-placeholder.png)

The app also includes:

- Cube.js semantic modeling for finance metrics
- Django REST API with JWT auth
- n8n workflow integration for intent generation
- persistent history with readable timestamps and delete actions

![n8n and LLM workflow showcase](demo_images/03-n8n-flow-placeholder.png)

![Session history showcase](demo_images/04-history-placeholder.png)

## Run

```bash
cp .env.example .env
docker compose up --build
```

Open:

- Frontend: `http://localhost:5173`
- API docs: `http://localhost:8000/api/schema/swagger-ui/`
- n8n: `http://localhost:5678`
