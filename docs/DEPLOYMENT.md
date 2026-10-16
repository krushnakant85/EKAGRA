# EKAGRA — Production Deployment & Operations Guide

This guide details the complete deployment architecture, configuration steps, and operational procedures for hosting **EKAGRA (Student Life OS)** in production.

---

## 1. Target Architecture

```
                                  +-----------------------------+
                                  |   Client Browser (User)     |
                                  +--------------+--------------+
                                                 |
                       +-------------------------+-------------------------+
                       | HTTPS                                             | HTTPS
                       v                                                   v
        +------------------------------+                    +------------------------------+
        |   Frontend (Static / SPA)    |                    |    Backend (Node.js/Express) |
        |      Hosted on Vercel        |                    |   Render / Railway / Cloud   |
        |  Clean URLs + HTML/CSS/ESM   |                    |         Port $PORT           |
        +------------------------------+                    +--------------+---------------+
                                                                           |
                                            +------------------------------+------------------------------+
                                            | TCP / SSL                                                   | HTTP (Internal)
                                            v                                                             v
                             +------------------------------+                              +------------------------------+
                             |     Managed Cloud MySQL      |                              |  Java SE Calculation Engine  |
                             | AWS RDS / PlanetScale / DO   |                              |  Daemon Process (Port 8081)  |
                             |        Port 3306             |                              |    X-Engine-Secret Auth      |
                             +------------------------------+                              +------------------------------+
```

| Component | Technology | Recommended Host | Production URL / Binding |
| :--- | :--- | :--- | :--- |
| **Frontend** | Vanilla HTML, CSS, JavaScript (ES Modules) | **Vercel** Static Hosting | `https://ekagra.yourdomain.com` |
| **Backend API** | Node.js (v18+ or v20+) & Express | **Render**, **Railway**, **Fly.io**, or **AWS/GCP** | `https://api.ekagra.yourdomain.com` (Port `$PORT`) |
| **Database** | MySQL 8.0+ with InnoDB & UTF-8mb4 | **AWS RDS**, **PlanetScale**, **DigitalOcean Managed**, **Aiven** | Managed Cloud Endpoint (Port `3306`, SSL) |
| **Calc Engine** | Java SE 17+ / 21+ (`HttpServer` daemon) | Internal Cloud Service / Container / Same Host | `http://localhost:8081` (Internal VPC or with `X-Engine-Secret`) |

---

## 2. Environment Variables Reference

### 2.1 Backend Environment Variables (`backend/.env`)

| Variable | Required | Default / Example | Purpose |
| :--- | :---: | :--- | :--- |
| `NODE_ENV` | **Yes** | `production` | Enforces production security checks, hides internal stack traces. |
| `PORT` | **Yes** | `5001` (or cloud-assigned) | HTTP port Express listens on (e.g. Render/Railway auto-sets `$PORT`). |
| `ALLOWED_ORIGINS` | **Yes** | `https://your-frontend.vercel.app` | Comma-separated list of allowed CORS origins. |
| `FRONTEND_URL` | **Yes** | `https://your-frontend.vercel.app` | Base URL used in email templates and verification redirects. |
| `JWT_SECRET` | **Yes** | `[At least 32 random characters]` | Cryptographic secret for signing auth tokens (Production fails if dev secret is used). |
| `JWT_EXPIRES_IN` | No | `7d` | Token expiration duration string. |
| `DB_HOST` | **Yes** | `mysql-cloud-host.com` | MySQL server host. |
| `DB_PORT` | No | `3306` | MySQL port. |
| `DB_USER` | **Yes** | `ekagra_user` | MySQL username. |
| `DB_PASSWORD` | **Yes** | `[Secure DB Password]` | MySQL password. |
| `DB_NAME` | **Yes** | `student_life_os` | MySQL database name. |
| `DB_CONNECTION_LIMIT`| No | `10` | Pool connection limit. Recommended: `10`–`25` for web tiers. |
| `DB_SSL` | No | `true` | Set to `true` for cloud providers requiring encrypted connections. |
| `DB_SSL_REJECT_UNAUTHORIZED` | No | `true` | Set to `false` only if provider uses self-signed certificates without custom CA. |
| `DB_SSL_CA` | No | `[Optional CA cert content]` | Custom CA certificate string if required by database provider. |
| `JAVA_ENGINE_URL`| **Yes** | `http://localhost:8081` | HTTP address of Java SE Calculation Engine. |
| `JAVA_ENGINE_SECRET`| No | `[Random Secret]` | Optional shared secret sent in `X-Engine-Secret` header. |
| `SMTP_HOST` | **Yes** | `smtp.gmail.com` | SMTP host for sending 6-digit email OTPs. |
| `SMTP_PORT` | **Yes** | `587` | SMTP port (`587` for STARTTLS, `465` for SSL). |
| `SMTP_USER` | **Yes** | `your-email@gmail.com` | SMTP username / sender account. |
| `SMTP_PASS` | **Yes** | `[Gmail App Password]` | 16-character App Password (never use account master password). |
| `FROM_EMAIL_ADDRESS`| No | `noreply@yourdomain.com` | Display sender email address in outgoing emails. |
| `EMAIL_FROM` | No | `noreply@yourdomain.com` | Fallback sender address. |
| `AI_COACH_ENABLED`| No | `false` | Set to `true` to enable Module 26 LLM features. |
| `AI_COACH_API_KEY`| If enabled | `sk-...` | OpenAI or compatible API key. |
| `AI_COACH_MODEL` | No | `gpt-4o-mini` | AI Coach LLM model name. |

### 2.2 Frontend Configuration (`frontend/js/core/config.js`)

The frontend automatically resolves its API base URL using this priority order:
1. `window.__EKAGRA_API_URL__` (e.g. from an injected script).
2. `<meta name="ekagra-api-url" content="https://api.yourdomain.com/api">` in HTML.
3. `localStorage.getItem('ekagra_api_url')` (for manual override/debugging).
4. `http://localhost:5001/api` (if hostname is `localhost` or `127.0.0.1`).
5. `${window.location.origin}/api` (standard Vercel reverse-proxy or same-origin deployment).

---

## 3. Database Setup & Migrations

Before launching the backend, initialize the managed MySQL cloud database.

### 3.1 Initial Schema Setup
1. Create a database with UTF-8mb4 character set:
   ```sql
   CREATE DATABASE student_life_os CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
2. Run baseline migrations:
   ```bash
   cd backend
   npm run db:status
   npm run db:migrate
   ```
3. Verify all 27 migrations execute cleanly:
   ```bash
   npm run db:status
   ```
   Expected status output:
   ```text
   Executed Migrations (27):
     [X] 001_initial_schema.sql
     ...
     [X] 027_pending_registrations.sql
   Pending Migrations: None
   ```

---

## 4. Frontend Deployment on Vercel

### Step 4.1: Import Project in Vercel
1. Go to [vercel.com](https://vercel.com/) and click **Add New Project**.
2. Select your Git repository: `Student-Life-OS`.
3. Choose either deployment structure:
   - **Structure A (Root Project)**:
     - Root Directory: `.`
     - Vercel automatically reads root [`vercel.json`](file:///c:/krushnakant/Student-Life-OS/vercel.json) with `"outputDirectory": "frontend"`.
   - **Structure B (Subfolder Project)**:
     - Root Directory: `frontend`
     - Vercel automatically reads [`frontend/vercel.json`](file:///c:/krushnakant/Student-Life-OS/frontend/vercel.json).

### Step 4.2: Build & Output Settings
- **Framework Preset**: `Other`
- **Build Command**: Leave empty (no build step needed for vanilla HTML/CSS/ESM).
- **Output Directory**: `frontend` (if Root Directory is `.`) or `.` (if Root Directory is `frontend`).

### Step 4.3: Configure API Proxy (Recommended)
In `vercel.json`, update the destination under `rewrites` to point to your deployed backend URL:
```json
{
  "source": "/api/:path*",
  "destination": "https://your-backend-service.onrender.com/api/:path*"
}
```
This proxies all `/api/*` requests through Vercel, eliminating CORS issues and preserving same-origin security.

---

## 5. Backend Cloud Deployment (Render / Railway / Cloud Host)

### Step 5.1: Deployment Settings
- **Runtime**: `Node.js 18+` or `20+`
- **Root Directory**: `backend` (or repo root with command `cd backend && npm start`)
- **Build Command**: `npm install --omit=dev`
- **Start Command**: `node server.js` (or `npm start`)
- **Port**: Bound to cloud `$PORT` automatically.

### Step 5.2: Health Checks
Configure cloud health probes:
- **HTTP Path**: `/api/test` (or root `/`)
- **Expected Status**: `200 OK`
- **Database Status**: `GET /api/test/database` verifies MySQL pool connectivity.

### Step 5.3: CORS Configuration
In your backend cloud dashboard, configure the `ALLOWED_ORIGINS` environment variable:
```env
ALLOWED_ORIGINS=https://your-ekagra.vercel.app,http://localhost:3000
```
Trailing slashes are automatically stripped by `environment.js`.

---

## 6. Java SE Calculation Engine Deployment

The calculation engine is a zero-dependency Java SE HttpServer that performs Mifflin-St Jeor metabolic calculations.

### Step 6.1: Running on Same Host as Node.js (e.g. Virtual Machine / Docker)
If backend and Java engine share the same container or host:
1. Compile:
   ```bash
   cd java-engine
   javac -d out $(find src/main/java -name "*.java")
   ```
   *(On Windows PowerShell: `.\build.ps1`)*
2. Run in background:
   ```bash
   java -cp out com.studentlifeos.engine.EngineServer 8081 &
   ```
3. In Node.js backend:
   ```env
   JAVA_ENGINE_URL=http://localhost:8081
   ```

### Step 6.2: Running as Separate Cloud Service (Render / Railway Private Service)
1. Configure service environment variables:
   - `PORT=8081` (or cloud assigned)
   - `JAVA_ENGINE_SECRET=your_long_random_internal_secret`
2. Start command:
   ```bash
   java -cp out com.studentlifeos.engine.EngineServer
   ```
3. In Node.js backend:
   - `JAVA_ENGINE_URL=https://your-java-engine-private.onrender.com`
   - `JAVA_ENGINE_SECRET=your_long_random_internal_secret`

---

## 7. Email Verification & OTP Production Safeguards

1. **SMTP Delivery**:
   - Provide a valid Gmail App Password in `SMTP_PASS`.
   - Verify connection health via: `GET /api/auth/smtp-status?verify=true`.
2. **Multi-Instance Distributed Locks**:
   - OTP requests use MySQL advisory locks (`GET_LOCK`) to coordinate across multiple backend containers.
   - 60-second cooldown and hourly limits (max 5) are persisted in the `pending_registrations` table.
3. **Automated Test Safety**:
   - Automated tests never invoke real SMTP delivery (guarded by `emailService.isTestEmail` and mock transport sinks).

---

## 8. Rollback and Disaster Recovery

1. **Frontend Rollback (Vercel)**:
   - In the Vercel Dashboard, select **Deployments**.
   - Find the previous stable deployment and click **Promote to Production**. Instant rollback takes under 5 seconds.
2. **Backend Rollback**:
   - In Render/Railway/Cloud console, click **Rollback** to deploy the previous immutable container image.
3. **Database Backup & Restore**:
   - EKAGRA features an integrated data backup and restore system under `backend/src/services/backupService.js`.
   - Manual snapshot dump:
     ```bash
     mysqldump -u [user] -p[pass] -h [host] student_life_os > backup_$(date +%Y%m%d_%H%M%S).sql
     ```
   - Schema restoration:
     ```bash
     mysql -u [user] -p[pass] -h [host] student_life_os < backup_YYYYMMDD_HHMMSS.sql
     ```
