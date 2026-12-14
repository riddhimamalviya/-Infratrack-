# InfraTrack — Infrastructure Project Progress Tracking System

InfraTrack is a full-stack web application built for monitoring public and private infrastructure projects. It manages planned and actual project activities, computes schedule deviations, visualizes progress with interactive charts, supports geotagged site evidence uploads and manager approvals, integrates with an external Python FastAPI ML delay-risk service, generates AI-assisted status reports via Gemini, dispatches alerts via Twilio/WhatsApp, and provides a restricted Public Transparency Dashboard.

---

## 1. Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React.js (v18), Vite, HTML5, CSS3, JavaScript, React Router v6, Axios, Chart.js (`react-chartjs-2`), Lucide Icons |
| **Backend** | Node.js, Express.js (MVC architecture), REST APIs, JWT (`jsonwebtoken`), `bcryptjs`, `multer`, `helmet`, `cors`, `express-rate-limit` |
| **Database** | MongoDB, Mongoose ODM (8 schemas with ObjectId relationships, validation, timestamps, and indexes) |
| **External Integrations** | Cloudinary (evidence image hosting), Google Gemini API (narratives & reports), Twilio (WhatsApp/SMS alerts), External Python FastAPI ML service (delay-risk prediction interface) |

---

## 2. Folder Structure

```text
InfraTrack/
  backend/
    config/         # env.js, db.js (MongoDB + dev fallback), cloudinary.js
    controllers/    # auth, project, activity, progress, dashboard, evidence, prediction, report, alert, public
    middleware/     # authMiddleware (JWT), roleMiddleware (RBAC), errorMiddleware, uploadMiddleware (Multer)
    models/         # User, Project, Activity, ProgressUpdate, Evidence, Prediction, Report, Alert
    routes/         # Express REST API routes + /api/health
    services/       # deviationService, cloudinaryService, geminiService, notificationService, mlService, seedService
    uploads/        # Local fallback folder when Cloudinary credentials are not set
    utils/          # ApiError, asyncHandler, jwt, seed.js
    app.js
    server.js
    .env.example
  frontend/
    src/
      api/          # Axios instance with JWT interceptor and error extractor
      components/   # Layout (sidebar/topbar), ProtectedRoute, StatusBadge, ProgressBar
      context/      # AuthContext (JWT session, login, register, logout, role helper)
      pages/        # 13 pages covering auth, dashboard, projects, activities, progress, evidence, ML, reports, alerts, public portal
      styles/       # Responsive CSS design system
      utils/        # Chart.js setup and date/currency formatters
    vite.config.js
    .env.example
  .gitignore
  README.md
```

---

## 3. Installation & Setup

### Prerequisites
- **Node.js** v18+ (tested on Node v26.13.1 / npm 11.20.0)
- **MongoDB** Community Server or MongoDB Atlas URI *(for local classroom demos without MongoDB installed, `USE_IN_MEMORY_FALLBACK=true` starts a real local `mongodb-memory-server` automatically)*

### Step 1: Backend Setup
```bash
cd backend
cp .env.example .env
npm install
```
*(On Windows PowerShell if `npm.ps1` execution policy is restricted, run `npm.cmd install`.)*

### Step 2: Frontend Setup
```bash
cd frontend
cp .env.example .env
npm install
```

---

## 4. MongoDB Configuration & Environment Variables

### `backend/.env`
```env
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173

# MongoDB (Point to local MongoDB Community Server or MongoDB Atlas)
MONGO_URI=mongodb://127.0.0.1:27017/infratrack
USE_IN_MEMORY_FALLBACK=false
AUTO_SEED_EMPTY_DB=true

# JWT Authentication
JWT_SECRET=replace_with_strong_random_secret_key
JWT_EXPIRES_IN=7d

# Cloudinary (Evidence Image Uploads)
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
CLOUDINARY_FOLDER=infratrack/evidence

# Google Gemini API (Explanations & Reports)
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash

# Twilio / WhatsApp Notifications
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_WHATSAPP_FROM=whatsapp:+14155238886
TWILIO_SMS_FROM=
TWILIO_DEFAULT_ALERT_TO=

# External Python FastAPI ML Microservice
ML_SERVICE_URL=http://127.0.0.1:8000
ML_SERVICE_API_KEY=
ML_SERVICE_TIMEOUT_MS=8000
ML_FALLBACK_ENABLED=false
```

### `frontend/.env`
```env
VITE_API_URL=http://localhost:5000/api
```

---

## 5. Commands to Start the Application

### Start Backend (Terminal 1)
```bash
cd backend
npm run dev
# or for production mode:
npm start
```
Backend runs at `http://localhost:5000` (Health check: `http://localhost:5000/api/health`).

### Start Frontend (Terminal 2)
```bash
cd frontend
npm run dev
```
Frontend runs at `http://localhost:5173`.

### Optional Manual Re-Seed (when using persistent MongoDB)
```bash
cd backend
npm run seed          # seeds only if database is empty
npm run seed -- --force  # resets and re-seeds demo data
```

---

## 6. Demo Account Credentials

| Role | Email | Password | Permissions |
|---|---|---|---|
| **Admin** | `admin@infratrack.io` | `Admin@123` | Full system access across all projects, approvals, reports, alerts |
| **Project Manager** | `pm@infratrack.io` | `Manager@123` | Create/edit/delete projects & activities, approve/reject evidence, trigger ML, generate reports, manage alerts |
| **Site Engineer** | `engineer@infratrack.io` | `Engineer@123` | View projects, manage activities, submit field progress updates, upload site evidence |
| **Public Viewer** | `public@infratrack.io` | `Public@123` | Read-only access restricted strictly to projects marked `isPublic: true` |

*(The login page also provides one-click Demo Account Fill buttons.)*

---

## 7. REST API Endpoints

### Health & Auth
- `GET /api/health` — Backend, MongoDB, and integration readiness status
- `POST /api/auth/register` — Register user (hashes password with bcrypt; blocks self-assignment of `Admin`)
- `POST /api/auth/login` — Authenticate and receive JWT token
- `GET /api/auth/me` — Current authenticated user profile (`Bearer` token)
- `GET /api/auth/users` — List active team users (`Admin`, `Project Manager`, `Site Engineer`)

### Projects & Dashboard
- `GET /api/dashboard` — Aggregated KPI stats, Chart.js series, recent updates & alerts
- `GET /api/projects` — List projects (filtered by role; `Public Viewer` only sees `isPublic: true`)
- `POST /api/projects` — Create project (`Admin`, `Project Manager`)
- `GET /api/projects/:id` — Project details + activities + recent updates + latest prediction (`403` if private & `Public Viewer`)
- `PUT /api/projects/:id` — Update project (`Admin`, `Project Manager`)
- `DELETE /api/projects/:id` — Delete project and cascaded records (`Admin`, `Project Manager`)

### Activities & Progress Updates
- `GET /api/activities` — List activities/milestones (supports `projectId`, `status`, `isMilestone`)
- `POST /api/activities` — Create activity & recalculate project progress/deviation (`Admin`, `Project Manager`, `Site Engineer`)
- `PUT /api/activities/:id` — Update activity & trigger completion/deviation alerts
- `DELETE /api/activities/:id` — Delete activity (`Admin`, `Project Manager`)
- `GET /api/progress` — Chronological progress history (`ProgressUpdate` collection)
- `POST /api/progress` — Submit site progress update, recalculate activity & project metrics, auto-trigger deviation or completion alerts (`Admin`, `Project Manager`, `Site Engineer`)

### Evidence, Predictions, Reports & Alerts
- `GET /api/evidence` — List evidence (`Public Viewer` sees only `Approved` evidence on public projects)
- `POST /api/evidence` — Multipart image upload (`image`) or external URL (`Admin`, `Project Manager`, `Site Engineer`)
- `PATCH /api/evidence/:id/verify` — Approve (`Approved`) or Reject (`Rejected`) evidence (`Admin`, `Project Manager`)
- `GET /api/predictions` — List saved predictions
- `GET /api/predictions/ml-info` — Check FastAPI ML health & view JSON integration contract
- `POST /api/predictions/trigger` — Query external FastAPI ML service and save result + Gemini explanation (`503` if ML service is offline)
- `POST /api/predictions/external` — Direct endpoint for the ML service to push predictions into MongoDB (`Admin`, `Project Manager`)
- `GET /api/reports` — List saved reports
- `POST /api/reports/generate` — Generate report via Gemini API (or structured template fallback when key missing)
- `GET /api/alerts` — List alerts (filtered to public projects for `Public Viewer`)
- `POST /api/alerts` — Create & dispatch alert (in-app + optional Twilio WhatsApp/SMS) (`Admin`, `Project Manager`)
- `PATCH /api/alerts/:id/status` — Mark alert `Acknowledged` or `Resolved`

### Restricted Public Transparency Portal (No Login Required)
- `GET /api/public/dashboard` — Sanitized public projects (`isPublic: true`), milestones, `Approved` evidence, and public digest reports
- `GET /api/public/projects/:id` — Public project details (`404` for private projects)

---

## 8. External Integrations Setup

### A. Python FastAPI ML Service (`ML_SERVICE_URL`)
InfraTrack does **not** include the ML model itself; it connects to your teammate's FastAPI service:
1. Run the teammate's FastAPI server on `http://127.0.0.1:8000` (or set `ML_SERVICE_URL` in `backend/.env`).
2. Required FastAPI endpoints:
   - `GET /health` -> `{ "status": "ok" }`
   - `POST /predict/delay-risk` -> accepts the feature payload (`project_id`, `planned_progress_pct`, `actual_progress_pct`, `schedule_deviation_days`, `delayed_activities`, `blocked_activities`, etc.) and returns `delay_risk_score`, `delay_probability`, `predicted_delay_days`, `risk_level`, `confidence_score`, `model_version`, `contributing_factors`, and `recommendations`.
3. View the exact schema live at `GET /api/predictions/contract` or via **"View FastAPI Contract"** on the Delay-Risk page.
4. When FastAPI is offline, the UI honestly displays **UNAVAILABLE** and never fabricates live predictions. Seeded sample predictions are clearly badged **`Demonstration Sample (ML Offline)`**.

### B. Google Gemini API
1. Create a Gemini API key in Google AI Studio.
2. Set `GEMINI_API_KEY` in `backend/.env` (never in `frontend/`).
3. Restart the backend. Reports and prediction explanations will automatically switch from `structured-template` to `gemini-api`.

### C. Cloudinary (Site Evidence Storage)
1. Create a free Cloudinary account and copy Cloud Name, API Key, and API Secret.
2. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in `backend/.env`.
3. When left blank, uploaded images are stored locally in `backend/uploads/` and served at `/uploads/<filename>`.

### D. Twilio (WhatsApp & SMS Alerts)
1. Create a Twilio account and enable the Twilio WhatsApp Sandbox (or verified SMS number).
2. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`, and `TWILIO_SMS_FROM` in `backend/.env`.
3. When unconfigured, alerts are saved in MongoDB and delivery logs honestly record `not-sent-unconfigured`.

---

## 9. Known Limitations
- **Ephemeral In-Memory Fallback**: When `USE_IN_MEMORY_FALLBACK=true` is used without a local `mongod` service or Atlas `MONGO_URI`, data resets when the backend stops. Install MongoDB Community Server or configure MongoDB Atlas for persistent storage.
- **External Services**: Live ML predictions require the teammate's FastAPI server; live Gemini narratives, Cloudinary cloud hosting, and Twilio WhatsApp/SMS delivery require valid API credentials in `backend/.env`.
- **Bundle Size Note**: Vite production build outputs a single ~548 kB JS bundle (Chart.js + React); dynamic route code-splitting can be added later if needed.
