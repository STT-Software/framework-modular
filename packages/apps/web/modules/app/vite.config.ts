import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';
import path from 'path';

// Dónde corre el backend (necto-api). SUPER_ADMIN_AUTH_URL se sigue aceptando por compatibilidad.
const localInternalAccess = process.env.NECTO_INTERNAL_LOCAL_ACCESS === "true";
const API_URL = process.env.API_URL ?? process.env.SUPER_ADMIN_AUTH_URL ??
  (localInternalAccess ? "http://127.0.0.1:8080" : "http://localhost:8080");

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  plugins: [
    react(),
    svgr({
      svgrOptions: {
        icon: true,
        exportType: "named",
        namedExport: "ReactComponent",
      },
    }),
  ],
  server: {
    host: localInternalAccess ? "127.0.0.1" : undefined,
    port: 6020,
    proxy: {
      // Un solo backend: el navegador llama a /api/<módulo> y Vite lo reenvía a necto-api (evita CORS y
      // funciona aunque el navegador no esté en esta máquina). Cada módulo del frontend tiene su prefijo.
      "/api/super-admin-auth": {
        target: API_URL,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/super-admin-auth/, ""),
      },
      "/api/necto-internal": {
        target: API_URL,
        // Preserve the original host and forward the client address for the local-only access check.
        xfwd: true,
        rewrite: (p) => p.replace(/^\/api\/necto-internal/, ""),
      },
      // Mismo backend; prefijo propio del módulo onboarding.
      "/api/onboarding": {
        target: API_URL,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/onboarding/, ""),
      },
      // Mismo backend; prefijo propio del módulo businesses (negocios y su invitación).
      "/api/businesses": {
        target: API_URL,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/businesses/, ""),
      },
      // Mismo backend; prefijo propio del módulo business-access (acceso del jefe por código).
      "/api/business-access": {
        target: API_URL,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/business-access/, ""),
      },
      // Mismo backend; prefijo propio del módulo turnos (configuración de Turnos y vista del operador).
      "/api/turnos": {
        target: API_URL,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/turnos/, ""),
      },
      // Mismo backend; prefijo propio del módulo pedidos (configuración de Pedidos y vista del operador).
      "/api/pedidos": {
        target: API_URL,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/pedidos/, ""),
      },
      // Mismo backend; prefijo propio de la configuración de Agendamiento.
      "/api/agendamiento": {
        target: API_URL,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/agendamiento/, ""),
      },
      // Mismo backend; prefijo propio del módulo business-dashboard (dashboard general del administrador).
      "/api/dashboard": {
        target: API_URL,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/dashboard/, ""),
      },
      // Mismo backend; prefijo propio del módulo business-setup (configuración inicial del negocio, del administrador).
      "/api/business-setup": {
        target: API_URL,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/business-setup/, ""),
      },
    },
  },
});
