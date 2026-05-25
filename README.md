# OOVEVA

QR table ordering site with realtime admin updates.

## Local run

```bash
npm install
npm start
```

The app listens on `0.0.0.0` and uses `PORT` when provided.

## Environment variables

- `PORT` — set by Render/Railway automatically
- `HOST` — optional, defaults to `0.0.0.0`
- `NODE_ENV` — set to `production` on hosting platforms
- `ADMIN_PASSWORD` — optional admin password; defaults to `ooveva-admin`

## Render deploy

1. Create a new Web Service.
2. Connect this repository.
3. Render will use `render.yaml` or the settings below:
   - Build command: `npm install`
   - Start command: `npm start`
4. Set `ADMIN_PASSWORD` in Render dashboard.

## Railway deploy

1. Create a new project from GitHub.
2. Railway will use `railway.toml` and `npm start`.
3. Set `ADMIN_PASSWORD` in Railway variables.

## Notes

- Admin sessions are stored in memory, so they reset on redeploy.
- For production, keep `ADMIN_PASSWORD` strong and use HTTPS through the hosting platform.