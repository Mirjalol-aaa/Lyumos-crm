import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';

function assertNoSecretSupabaseKey(envMap: Record<string, string | undefined>) {
  for (const [k, rawVal] of Object.entries(envMap)) {
    if (!k.startsWith('VITE_')) continue;
    const val = (rawVal || '').trim();
    if (!val) continue;

    if (val.startsWith('sb_secret_')) {
      throw new Error(
        `SECURITY BLOCK: "${k}" contains a Supabase secret key (sb_secret_...). Never pass secret keys to Vite browser builds; use sb_publishable_... or anon public key.`
      );
    }

    if (val.startsWith('eyJ') && val.split('.').length === 3) {
      try {
        const part = val.split('.')[1];
        const decoded = JSON.parse(Buffer.from(part, 'base64url').toString('utf-8'));
        if (decoded?.role === 'service_role') {
          throw new Error(
            `SECURITY BLOCK: "${k}" contains a Supabase service_role JWT. Never pass service_role keys to Vite browser builds.`
          );
        }
      } catch (err: any) {
        if (err?.message?.startsWith('SECURITY BLOCK:')) throw err;
      }
    }
  }
}

export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, process.cwd(), 'VITE_');
  assertNoSecretSupabaseKey({ ...fileEnv, ...process.env });

  return {
    base: './',
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (
                id.includes('xlsx') ||
                id.includes('jspdf') ||
                id.includes('html2canvas') ||
                id.includes('purify')
              ) {
                return 'vendor-export';
              }
              if (id.includes('recharts') || id.includes('d3')) {
                return 'vendor-charts';
              }
              if (id.includes('@supabase')) {
                return 'vendor-supabase';
              }
            }
          },
        },
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
