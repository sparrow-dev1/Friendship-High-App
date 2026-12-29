# Friendship High School — System Handbook

---

## Page 1 — Quick Guide for Teachers & Staff

### 1. Signing In & Resetting Your Password
1. Open the **Friendship High School** app on your phone.
2. Enter your **Username** (provided by the Head or Deputy Head) and **Password**. Tap the eye icon to check what you typed.
3. **Forgot your password?**
   - Tap **"Forgot password?"** on the Sign In screen.
   - Enter your username or school email → tap **Get Reset Code** → enter the 6-digit code and choose your new password.
   - Alternatively, ask the **School Head** or **Deputy Head** to reset your password from their dashboard.

### 2. Daily Attendance (2 Taps)
1. On your **Home** screen, look at the **Now & Next Lesson** card.
2. Tap **Mark Register** → every student defaults to **Present** → tap only the students who are **Absent** → tap **Save Daily Register**.
3. Your submission automatically updates the **Deputy Head**, **H.O.D.**, and **Head** dashboards.

### 3. Logging Exercises & Behaviour (1 Tap)
- On the **Now & Next Lesson** card, tap **`+1 Exercise Logged`** right after class to record completed coursework against the **Senior Master's** weekly target.
- Tap **`Well Done`**, **`Late`**, or **`Disruptive`** to log a quick conduct note without leaving the Home screen.
- For detailed scores or comments, open the **Marks** tab → select your assigned class & subject → tap **Scan Sheet** (AI OCR draft), **Draft** (AI report comment), or **Analyze** (class pass rate & at-risk learners).

### 4. What If There Is No Signal / Mobile Data at 7 AM?
- Mark your register or tap your exercise/behaviour chips as normal.
- If the network is down, the app saves your work safely on your phone and shows an amber banner: **`Saved offline — will sync`**.
- As soon as Wi-Fi or mobile data returns, the app syncs automatically (or tap **Sync Now**).

---

## Page 2 — Continuity Guide for the School Head & Next Developer

### 1. Source Code & Hosting
- **GitHub Repository:** `https://github.com/<school-org>/Friendship-High-App` *(replace `<school-org>` with the official Friendship High School GitHub organization)*
  - `backend/` — Spring Boot 3 (Java 21) REST API + Flyway PostgreSQL migrations (`V1`–`V15`).
  - `frontend/` — React Native + Expo TypeScript mobile & web app.
- **Backend Hosting:** Render (Docker / Maven Web Service) or any Java 21 host. Set environment variables from `backend/.env.example`:
  - `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`
  - `GEMINI_API_KEY`, `GEMINI_MODEL`
  - `PAYNOW_INTEGRATION_ID`, `PAYNOW_INTEGRATION_KEY`, `PAYNOW_RESULT_URL`, `PAYNOW_RETURN_URL`
- **Web Portal Hosting (optional):** Netlify / GitHub Pages (`cd frontend && npx expo export --platform web`).

### 2. Database & Backups (Supabase PostgreSQL)
- **Database:** Supabase PostgreSQL (schema owned strictly by Flyway in `backend/src/main/resources/db/migration/`).
- **Backups:**
  1. In Supabase Dashboard → **Database → Backups**, verify daily automated backups are active.
  2. Before major term rollovers, take a manual SQL dump:
     ```bash
     pg_dump "$DB_URL" --no-owner --format=custom -f fhs_backup_$(date +%Y%m%d).dump
     ```
- **Data Safety Rules:** Staff and student records are never hard-deleted (soft lifecycle statuses preserve historical marks, registers, and isolated `USD` / `ZiG` receipts).

### 3. Appointing a New School Head (Zero Single Point of Failure)
- **Option A (In-App — Recommended):** Either the current **Head** or the **Deputy Head** can open **Staff & Students** (or **Settings → Assign Leadership Roles**) and promote any active staff member to **`HEAD`**, add new staff, or reset any staff member's password (`POST /api/v1/head/staff/{userId}/reset-password`).
- **Option B (Database SQL Seed — Emergency Recovery):**
  ```sql
  -- Replace <bcrypt_hash> with a BCrypt hash (cost 12) for the temporary password
  INSERT INTO users (username, email, password_hash, full_name, is_active)
  VALUES ('new.head', 'head@friendshiphigh.ac.zw', '<bcrypt_hash>', 'New School Head', TRUE)
  ON CONFLICT (username) DO NOTHING;

  INSERT INTO user_roles (user_id, role_id)
  SELECT u.id, r.id FROM users u, roles r
  WHERE u.username = 'new.head' AND r.name = 'HEAD'
  ON CONFLICT DO NOTHING;
  ```

### 4. Building a New Android APK (Expo EAS)
1. Install EAS CLI once: `npm install -g eas-cli` and sign in: `eas login`.
2. Inside `frontend/`, verify TypeScript compiles cleanly:
   ```bash
   npx tsc --noEmit
   ```
3. Build a sideloadable Android APK for staff phones:
   ```bash
   eas build -p android --profile preview
   ```
4. Share the generated APK download link with staff, or run `eas build -p android --profile production` for Play Store releases.
