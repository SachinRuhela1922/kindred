# Kindred

A dating app: Express + Socket.io backend, React (Vite) web app with an admin panel, and an Expo (React Native) mobile app.

| Folder | What |
| --- | --- |
| `backend/` | REST API, realtime chat/calls (Socket.io), MongoDB, Cloudinary uploads, email + password login |
| `web/` | User web app + admin panel at `/admin` |
| `mobile/` | Expo SDK 58 app (expo-router) |

## Setup

```bash
npm install            # root helpers
cd backend && npm install && cd ..
cd web && npm install && cd ..
cd mobile && npm install && cd ..
```

Copy `backend/.env.example` to `backend/.env` and fill in MongoDB, Cloudinary and the admin password.
`mobile/.env` is optional (only for a hosted backend).

## Run

```bash
npm run dev:all        # backend :4000, web :5173, Expo (Metro) :8081
```

Open the web app at http://localhost:5173 (admin: http://localhost:5173/admin).
For the phone, scan the Expo QR code with Expo Go while on the same Wi-Fi.
