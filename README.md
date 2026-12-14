# InfraTrack – Infrastructure Project Progress Tracking System

InfraTrack is an integrated, full-stack infrastructure monitoring platform combining **React + Vite + Tailwind + Recharts**, **FastAPI + SQLAlchemy**, **MySQL (`infratrack_db`)**, **Scikit-learn ML Delay Prediction**, **Google Gemini AI Reports**, **Site Evidence Verification**, **Twilio SMS/WhatsApp Alerts**, and a **Read-Only Public Transparency Portal**.

---

## Project Architecture

```text
InfraTrack/
├── frontend/                 # React.js + Vite + Tailwind CSS + Recharts + Axios
├── backend/
│   ├── app/
│   │   ├── auth/             # JWT authentication, bcrypt hashing, RBAC, audit logs
│   │   ├── database/         # SQLAlchemy engine, MySQL auto-init & demo seeder
│   │   ├── ml/               # Scikit-learn training pipeline, Joblib artifacts, predictor
│   │   ├── models/           # 11 normalized ORM models
│   │   ├── routes/           # Modular FastAPI REST routers
│   │   ├── schemas/          # Pydantic v2 validation schemas
│   │   ├── services/         # Progress KPIs, Gemini LLM service, Twilio/Simulation alerts
│   │   └── main.py           # FastAPI application entrypoint
│   ├── tests/                # End-to-end pytest integration suite
│   ├── uploads/              # Uploaded site evidence photographs
│   ├── requirements.txt
│   └── .env.example
├── database/
│   ├── schema.sql            # MySQL Workbench / phpMyAdmin compatible DDL (11 tables)
│   └── seed.sql              # Clearly labeled demonstration records
└── ml_dataset/
    ├── generate_dataset.py   # Leak-free synthetic demonstration dataset generator
    └── training_data.csv     # 1,800-row structured training dataset
```

---

## Prerequisites

1. **Python 3.10+** (tested on Python 3.14)
2. **Node.js 18+ and npm** (for the React + Vite frontend)
3. **MySQL 8.0+** (or MariaDB 10.6+ via XAMPP / MySQL Workbench / phpMyAdmin)

---

## 1. Configure MySQL Database (`infratrack_db`)

### Option A: Using MySQL Workbench / phpMyAdmin / MySQL CLI
1. Start your MySQL server.
2. Execute `database/schema.sql` to create `infratrack_db` and all 11 tables (`users`, `projects`, `project_members`, `activities`, `milestones`, `progress_updates`, `evidence`, `ml_predictions`, `project_reports`, `notifications`, `audit_logs`).
3. (Optional) Execute `database/seed.sql` to load sample demonstration accounts and projects.

### Option B: Automatic Initialization via Backend
If MySQL is running and credentials are configured in `backend/.env`, running the backend or `python -m app.database.init_db` automatically creates `infratrack_db`, initializes all tables, and seeds demonstration data if empty.

---

## 2. Backend & ML Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Edit `backend/.env`:
- Set `DATABASE_URL=mysql+pymysql://<user>:<password>@localhost:3306/infratrack_db`
- Set `JWT_SECRET_KEY` to a secure random string
- Set `GEMINI_API_KEY=<your-google-gemini-api-key>` (for live Gemini narratives; if omitted, the backend uses a clearly labeled deterministic grounded summary)
- Optionally set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `TWILIO_WHATSAPP_FROM` (if omitted, alerts log in clearly labeled `SIMULATION` mode)

### Train the Machine Learning Model
```powershell
# (Optional) Regenerate demonstration training dataset
python ..\ml_dataset\generate_dataset.py

# Train & compare classifiers/regressors and save Joblib artifacts
python -m app.ml.train_model
```
This compares `RandomForest`, `GradientBoosting`, and linear baselines on an 80/20 stratified holdout split, logs MAE, RMSE, R², Accuracy, Precision, Recall, and F1, and saves `backend/app/ml/artifacts/delay_model.joblib`.

> **ML Data & Leakage Disclosure:** The included `ml_dataset/training_data.csv` consists of synthetic demonstration records generated strictly with prediction-time observable features (no future target leakage). Metrics shown in the UI reflect holdout validation on demonstration data.

### Initialize DB & Start FastAPI Backend
```powershell
python -m app.database.init_db
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
Interactive Swagger API docs: `http://localhost:8000/docs`

---

## 3. Frontend Setup (React + Vite + Tailwind)

```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

### Demonstration Login Accounts
All seeded demonstration accounts use password **`InfraTrack@123`**:
- **Admin:** `admin@infratrack.gov.in`
- **Project Manager:** `pm.priya@infratrack.gov.in`
- **Site Engineer:** `eng.arjun@infratrack.gov.in`
- **Public Viewer:** `viewer@infratrack.gov.in`

Public Transparency Portal (no login required): `http://localhost:5173/public`

---

## 4. Testing the Application

Run automated backend + ML end-to-end integration tests:
```powershell
cd backend
pytest -v
```
This tests user registration, login, project creation with auto-generated `INFRA-xxx` codes, RBAC enforcement, activity/milestone creation, progress history tracking, ML delay prediction, report generation, site evidence upload/approval, notifications, and sanitized public portal responses.
