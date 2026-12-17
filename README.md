# Nyx — AI Chat (Vue 3 frontend)

```
npm install
npm run dev        # opens http://localhost:5173/login, also on your network IP (needed for the reset-password email link)
```

## Backend
`.env` → `VITE_API_BASE_URL=http://10.0.105.92:8000/api` (the `/v1` part is added in `src/lib/api.js`).
After login the `access_token` (+ `remember_token`) is saved in localStorage and sent as
`Authorization: Bearer …` and `X-Remember-Token` on every call. A 401 logs the user out.

| # | API | Used in Nyx |
|---|-----|-------------|
| – | POST /v1/auth/register | Sign up (then logs in) |
| – | POST /v1/auth/login | Login (`is_remember` = Remember me toggle) |
| – | POST /v1/auth/logout | Logout button |
| – | POST /v1/forgetpassword | Forgot password page, step 1 (email → send link) |
| – | POST /v1/forgetpassword/{token} | Same page, step 2 (new + confirm password). The email link `/verify-email?token=…` opens step 2 |
| 1 | GET /v1/user | Loads profile when the app opens |
| 2 | PUT /v1/user/profile | Settings → Profile, Settings → Security (change password) |
| 3 | PUT /v1/user/settings | Settings → Models (default model) |
| 4 | PUT /v1/settings/passcode | Settings → Security (passcode) |
| 5 | DELETE /v1/settings/api-key | in `api.js` only (API-key UI was removed) |
| 6 | GET /v1/models | Model picker + Settings → Models |
| 7–10 | /v1/projects (list, create, edit, delete) | Projects page, sidebar Projects menu (edit: `chat.updateProject`, no UI yet) |
| 11 | POST /v1/chats | First message of a new chat ("New chat" only opens an empty chat screen) |
| 12 | GET /v1/chats | Sidebar / History |
| 13 | GET /v1/chats/{id} | in `api.js` only (messages come from #21, same as before) |
| 14 | PATCH /v1/chats/{id}?action=edit | Rename, move to project, change model |
| 15 | POST /v1/chats/{id}/duplicate | Chat ⋯ menu → Duplicate |
| 16–17 | POST /v1/chats/{id}/lock, /unlock | Chat ⋯ menu → Lock, locked-chat screen |
| 18 | DELETE /v1/chats/{id}?action=delete | Delete chat |
| 19 | DELETE /v1/chats | Settings → Data → Delete all chats |
| 20 | POST /v1/chat/{id}/message | Sending a message (tries /v1/chat first, falls back to /v1/chats; remembers the working one) |
| 21 | GET /v1/chat/{id}/message | Opening a chat |

No mock data: chats, messages, projects, models and profile all come from the API.
- **Models:** only FREE models from `GET /v1/models` are shown (`:free` id, `is_free`, or price 0), by name, never by id.
- **History** (`/history`): all chats from `GET /v1/chats`, grouped Today / Yesterday / Previous 7 days / Older.
- **Library** (`/library`): upload / drag & drop files, New → Note, Document, Spreadsheet, Folder (Image / Presentation open a chat with AI), list + grid, filter by type and source, search, favorites, folders, rename, move, download, preview (images, PDFs), Trash (restore / delete forever / empty) and Storage. No backend file API, so files are stored in this browser (IndexedDB, details per user in localStorage). Files attached in chats are added automatically (source "From chats").
- **Refresh:** chats, projects and recent messages are also cached per user in localStorage and shown instantly, then refreshed from the API.
- Kept in this browser only (no backend API): profile photo and the app-lock screen on this device (the passcode itself is saved with `PUT /v1/settings/passcode`).

## Testing the real backend
On a computer that can reach the server:
```
node src/lib/test-api.mjs <email> <password>                # uses the URL from .env
node src/lib/test-api.mjs <email> <password> http://10.0.105.92:8000/api --all   # --all also tests "delete ALL chats"
```
It logs in, calls every API, creates and then deletes its own test chat + project, and saves `api-test-report.json`.

## Folders
- `src/lib/api.js` – every API call · `src/lib/parse.js` – reads the server answers · `src/lib/validate.js` – form rules · `src/lib/test-api.mjs` – live API test (Node)
- `src/assets/main.css` – app styles · `src/assets/neu.css` – login / sign-up / forgot-password styles

## Login
- "Remember me" OFF (default): logged in only for this browser session – a new tab/window or `npm run dev` starts at the login page; refresh keeps you in.
- "Remember me" ON: stays logged in.

## Message actions & account (added)
| Feature | API | Note |
|---|---|---|
| Copy message | – | done in the browser |
| Edit your message | PATCH /v1/chat/{chatId}/message/{messageId} `{ message, model }` | **not in the original API list – please confirm the path.** If the route does not exist, the edited text is sent as a new message |
| Delete a message | DELETE /v1/chat/{chatId}/message/{messageId} | **not in the original list – confirm** |
| Resend / Retry | POST /v1/chat/{id}/message | "Not sent · Resend" after a lost connection, "Retry" after a server error |
| Continue | POST /v1/chat/{id}/message `{ message: "Continue" }` | on the last AI answer |
| Delete account | DELETE /v1/user `{ password, password_confirmation }` | **not in the original list – confirm**; Settings → Data |
Paths are in `src/lib/api.js` (bottom). Each tries a few common paths (`/v1/chat/…`, `/v1/chats/…`, `/v1/messages/{id}`; `/v1/user`, `/v1/user/account`, `/v1/account`).

## Profile image
`POST /v1/users/avatar` (then `/v1/user/avatar`, `/v1/user/profile-image`, `/v1/users/profile-image`, `/v1/profile/avatar`, `/v1/user/profile/avatar`; a PUT/PATCH route is handled with `_method`), `multipart/form-data`, field **avatar** (jpg, jpeg, png, webp, max 2 MB).
Uses `data.avatar_url` from the answer; after a refresh the image comes from `GET /v1/user` (`avatar_url`, or `avatar_path` → `<server>/storage/<path>`).

## Reset-password email link
`/forgetpassword/{token}`, `/verify-email?token=…` and `/reset-password/{token}` all open the new-password form.
`npm run dev` opens `/login?fresh=1`, which always starts at the login page.

## Chat-bar tools (src/lib/tools.js)
- Web search / Deep research: free Wikipedia API (no key) – results are added to the message and shown as Sources.
- Create image: free Pollinations image service (no key); the picture is shown in the chat and saved to the Library.
- Thinking / Deep research: extra instructions for the AI. Text files (code, csv, txt…): their text is sent with the message.
- Nyx's extra text is wrapped in [nyx-context]…[/nyx-context] and hidden when messages are shown.

## Email verification (not in the API list – change in src/lib/api.js if your paths differ)
- Sign-up → "Verify your email" page (no login). Resend: POST /v1/email/verification-notification.
- Link `/verify-email?token=…` → GET /v1/verify-email?token=… (or POST /v1/auth/verify-email {token}); Laravel style `/email/verify/{id}/{hash}` also works.
- Login with an unverified email (403) shows the verify page again.

## Mock mode (no backend)

This copy runs **without the Laravel API**. Every call in `src/lib/api.js` is answered by a fake
server in `src/lib/mockServer.js`; the data is kept in the browser (localStorage key `mockdb_nyx`).
Web search, "Create image" and Maps places are faked too.

- Login: **demo@nyx.app** / **Demo@1234** (or sign up a new account – it works straight away)
- Passcode for the locked chat "Private notes": **1234**
- Start: `npm install` then `npm run dev` → http://localhost:5173
- Reset all mock data: in DevTools console run `localStorage.removeItem('mockdb_nyx')` and refresh.
