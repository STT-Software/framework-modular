import { defineConfig, mergeConfig } from 'vite';
import base from './vite.config';
// Solo para compartir la app desde Coder en local. No se commitea.
export default mergeConfig(base, defineConfig({
  server: { host: '0.0.0.0', allowedHosts: ['.vc.ucdev.xyz', '.trycloudflare.com'] },
}));
