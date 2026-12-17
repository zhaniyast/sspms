# SSPMS - Smart Student Performance Monitoring System

A university portal for students, teachers and advisors with an explainable early-warning model:
it shows early which students may fall behind and why. Course project, CSS 465 Project Management,
Project 6, practice group 03P (SDU University).

**Working system:** https://sspms-6g03.onrender.com (the free server may need up to a minute to wake up)
**Demo accounts:** student `2400003`, teacher and advisor `T001` (shown on the login page)

## What is inside
| Folder / file | Content |
|---|---|
| `notebooks/` | data pipeline, EDA and modelling on the OULAD dataset |
| `models/` | saved risk model (`model_db10.joblib`) |
| `seed/`, `schema.sql` | portal database schema (65 tables) and demo data generator |
| `backend/` | Flask API, scoring, scheduler, AI assistant, tests |
| `frontend/` | React + Vite interface |
| `docs/` | user guide, acceptance tests, deployment guide, model metrics |
| `Dockerfile`, `render.yaml` | one-image deployment on Render |

## Run locally
1. Install Python 3.12 and PostgreSQL 16; create an empty database.
2. `python -m venv .venv`, activate it, then `pip install -r requirements.txt`.
3. Load the schema and demo data: `python seed/seed.py --dsn <DATABASE_URL> --init`.
4. Calculate the first predictions: `python -m backend.scoring`.
5. Build the interface: `cd frontend && npm ci && npm run build`.
6. Start the server: `python -m backend.app` and open http://127.0.0.1:8000.

`DATABASE_URL` and `SECRET_KEY` are environment variables. Never commit them. The optional AI assistant
needs `AI_PROVIDER` and `AI_API_KEY`; without them it answers by rules.

## Tests
`python backend/tests/test_api.py` (and the other scripts in `backend/tests/`) with `DATABASE_URL`
pointing to a test copy of the database.

## Data and licence
The model is trained on the Open University Learning Analytics Dataset (OULAD, CC-BY 4.0). The portal
contains only generated demo data; no real student data is stored.
