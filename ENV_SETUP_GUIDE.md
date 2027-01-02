# METAGRAM — MULTI-DATABASE ENVIRONMENT SETUP GUIDE

This guide explains how to set up environment variables for Metagram locally and on Render.com production hosting.

---

## 1. Local Development Setup (`.env`)

1. Copy `.env.example` to create a local `.env` file:
   ```bash
   cp .env.example .env
   ```
2. Open `.env` and replace the placeholder credentials with your actual database credentials.
3. `.env` is automatically ignored by Git (configured in `.gitignore`), so your real credentials will never be committed.

---

## 2. Environment Variables Inventory & Format Guide

| Environment Variable | Description | Example / Format | Required? |
|---|---|---|---|
| `NODE_ENV` | Server environment mode | `development` or `production` | Optional (defaults to `development`) |
| `PORT` | HTTP server listening port | `3000` | Optional (defaults to `3000`) |
| `JWT_SECRET` | Secret key for signing admin & user tokens | `your-secret-random-key` | Recommended |
| `MONGODB_URI` | **Primary MongoDB Atlas** cluster connection string | `mongodb+srv://user:pass@cluster.mongodb.net/metagram?retryWrites=true&w=majority` | **Primary Source of Truth** |
| `MONGODB_ADMIN_URI` | **MongoDB Admin** cluster connection string | `mongodb+srv://user:pass@admin.mongodb.net/metagram_admin?retryWrites=true&w=majority` | Recommended for Admin separation |
| `NEON_DATABASE_URL` | **Neon PostgreSQL** serverless database connection URL | `postgresql://user:pass@ep-cool-name-123456.us-east-2.aws.neon.tech/neondb?sslmode=require` | Optional (Secondary Relational) |
| `TURSO_DATABASE_URL` | **Turso / libSQL** database URL | `libsql://metagram-metagram1.aws-ap-south-1.turso.io` | Optional (Secondary Edge) |
| `TURSO_AUTH_TOKEN` | **Turso / libSQL** authentication Bearer token | `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...` | Required if `TURSO_DATABASE_URL` is set |

---

## 3. Configuring Credentials on Render.com (Production)

1. Log in to your [Render Dashboard](https://dashboard.render.com).
2. Select your Metagram Web Service (`metagram-wfbe`).
3. Click **Environment** in the left sidebar menu.
4. Click **Add Environment Variable** for each of the following:
   - `MONGODB_URI` = `YOUR_ACTUAL_MONGODB_ATLAS_URI`
   - `MONGODB_ADMIN_URI` = `YOUR_ACTUAL_MONGODB_ADMIN_URI`
   - `NEON_DATABASE_URL` = `YOUR_ACTUAL_NEON_POSTGRES_URL`
   - `TURSO_DATABASE_URL` = `libsql://metagram-metagram1.aws-ap-south-1.turso.io`
   - `TURSO_AUTH_TOKEN` = `YOUR_ACTUAL_TURSO_BEARER_TOKEN`
5. Click **Save Changes**. Render will automatically redeploy Metagram with your live database configuration.

---

## 4. Multi-Database Health Check & Verification

Once your credentials are fully configured:
1. Log in to Metagram Admin Console (`/vault-6388391842`).
2. Navigate to **Section 10 — `Databases`**.
3. Click **Refresh Pings 🔄**.
4. The dashboard will verify real-time latency and health status (`Healthy 🟢`, `Degraded 🟡`, `Disabled ⚙️`, `Unreachable 🔴`) for all four database providers.
