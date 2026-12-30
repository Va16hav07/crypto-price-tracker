import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { analystPlugin } from './server/analyst';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const limit = Number(env.AI_DAILY_LIMIT || 50);
  return {
    plugins: [
      react(),
      analystPlugin({
        key: env.GEMINI_API_KEY?.trim() || undefined,
        model: env.GEMINI_MODEL?.trim() || 'gemini-3.8-flash',
        limit: Number.isFinite(limit) && limit >= 0 ? limit : 50,
        usageFile: '.ai-usage.local',
      }),
    ],
    // The Gemini key is stored in this folder, so other websites must not read from this server.
    server: { cors: false },
    preview: { cors: false },
    optimizeDeps: { exclude: ['lucide-react'] },
  };
});
