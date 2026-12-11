# UpWatch frontend

React/Vite monitoring dashboard, security reports, homepage previews, and PWA.

Use Node.js 22. Run npm ci and npm run dev. Vite serves port 5173 and proxies to the backend on port 3030. Run npm run build, npm run lint, and npm test to verify the frontend.

Deploy both repositories as separate Vercel projects. Set UPWATCH_BACKEND_ORIGIN in the frontend project to the deployed backend HTTPS origin. Use the frontend origin in the browser and in UpWatch's owner scheduler settings. Its same-origin API proxy forwards authentication cookies, screenshot responses, and alert operations to the backend. Push device registration is specific to this frontend origin.

[Backend and full application documentation](https://github.com/abbashaider5/upwatch-backend)
