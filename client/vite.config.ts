import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '..', '');
  return {
    plugins: [react()],
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            charts: ['recharts'],
            react: ['react', 'react-dom', 'react-router-dom'],
            query: ['@tanstack/react-query'],
          },
        },
      },
    },
    preview: {
      port: Number(env.CLIENT_PORT || 5174),
      strictPort: true,
      proxy: { '/api': `http://127.0.0.1:${env.API_PORT || 4000}` },
    },
    server: {
      port: Number(env.CLIENT_PORT || 5174),
      strictPort: true,
      proxy: { '/api': `http://127.0.0.1:${env.API_PORT || 4000}` },
    },
  };
});
