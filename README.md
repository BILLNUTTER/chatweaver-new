# ChatWeaver

A private, professional messaging platform. **Backend:** Node.js + Express + MongoDB. **Images:** ImageKit. **Frontend:** plain JavaScript (ES modules) - no build step.

## Quick start
```bash
npm install
cp .env.example .env     # then edit the values
npm start                # or: npm run dev (auto-restart)
```
Open http://localhost:3000. The admin dashboard is at http://localhost:3000/admin.

Requirements: Node 20.6+ and a MongoDB database (local or MongoDB Atlas).

## Configuration (`.env`)
| Variable | Purpose |
|---|---|
| `MONGODB_URI`, `MONGODB_DATABASE` | MongoDB connection (required) |
| `SESSION_SECRET` | Signs sessions. Required in production |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Admin dashboard login |
| `SMTP_*` | Sends verification / reset codes. If empty, codes are printed in the server log and shown on screen in development |
| `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_URL_ENDPOINT` | Image storage. If empty, images fall back to MongoDB GridFS |

## Features
- **Accounts:** email-verified registration, login, password reset, account deletion with email code, suspend/ban handling.
- **People:** discover users, contact requests, public profiles at `/u/username`, shareable invite links.
- **Chat:** one-to-one messaging, replies, delete for me / for everyone, read ticks, in-chat search, clear chat, archive, attachments up to 25 MB (images in ImageKit, other files in MongoDB GridFS), phone numbers blocked in messages. Messages expire after 72 hours.
- **Updates:** 24-hour text, photo and audio updates with a full-screen viewer and audio recording.
- **Notices:** official notifications (update / warning) with optional private replies, plus one-way "ChatWeaver" system messages.
- **Reports:** users can report others from a chat.
- **Admin (`/admin`):** overview stats, user search and moderation (suspend with expiry, ban, restore), report review with evidence, broadcast notifications and system messages, audit log.
- Light and dark themes, responsive layout (desktop rail, mobile tab bar).

## Project layout
```
server/src
  index.js, app.js, config.js
  lib/          db, tokens, passwords, mailer, imagekit, mediaStore, challenges, audit ...
  middleware/   auth (user + admin)
  routes/       auth, people, media, statuses, notices, reports
    chat/       conversations, messages
    admin/      users, reports, communication, overview
  jobs/         cleanup (expired media, updates, idle chats)
client
  index.html, css/, icons/
  js/           main, router, api, store, dom
    pages/      auth, profile
    app/        shell, chats, chatWindow, messageView, people, updates, statusViewer, notices, settings
    admin/      index, overview, users, reports, communication, audit
    ui/         avatar, modal, toast, format, poll
```
No source file exceeds 200 lines; related code lives in the same folder.

## Notes
- New messages are fetched by polling (every 4 s in an open chat), so no WebSocket server is needed.
- Deploy behind HTTPS on any Node host (Render, Railway, a VPS). Set `NODE_ENV=production` and a strong `SESSION_SECRET`.
- Uploads are sent as a single request (max 25 MB). If you use a reverse proxy, allow request bodies of at least 25 MB.
