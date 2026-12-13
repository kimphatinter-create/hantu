import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function computeDataVersion(): string {
  const dataDir = resolve(__dirname, 'public/data');
  const hash = createHash('sha256');
  try {
    const files = readdirSync(dataDir)
      .filter((name) => name.endsWith('.json'))
      .sort();
    for (const file of files) {
      hash.update(file);
      hash.update('\0');
      hash.update(readFileSync(resolve(dataDir, file)));
      hash.update('\0');
    }
    return hash.digest('hex').slice(0, 12);
  } catch {
    return 'dev';
  }
}

function collectSourceFiles(dir: string, prefix = ''): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...collectSourceFiles(full, rel));
    } else if (/\.(ts|tsx|css)$/.test(name) && !name.includes('.test.')) {
      out.push(rel);
    }
  }
  return out;
}

function computeBuildVersion(dataVersion: string): string {
  const srcDir = resolve(__dirname, 'src');
  const hash = createHash('sha256');
  hash.update(dataVersion);
  hash.update('\0');
  try {
    for (const rel of collectSourceFiles(srcDir)) {
      hash.update(rel);
      hash.update('\0');
      hash.update(readFileSync(join(srcDir, rel)));
      hash.update('\0');
    }
    return hash.digest('hex').slice(0, 12);
  } catch {
    return dataVersion;
  }
}

const APP_DATA_VERSION = computeDataVersion();
const APP_BUILD_VERSION = computeBuildVersion(APP_DATA_VERSION);

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'emit-app-version-json',
      apply: 'build',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'version.json',
          source: JSON.stringify(
            { version: APP_BUILD_VERSION, dataVersion: APP_DATA_VERSION },
            null,
            2,
          ),
        });
      },
    },
  ],
  define: {
    __APP_DATA_VERSION__: JSON.stringify(APP_DATA_VERSION),
    __APP_BUILD_VERSION__: JSON.stringify(APP_BUILD_VERSION),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (
            normalized.includes('/node_modules/react/') ||
            normalized.includes('/node_modules/react-dom/') ||
            normalized.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (normalized.includes('/node_modules/hanzi-writer/')) {
            return 'vendor-hanzi-writer';
          }
          if (normalized.includes('/node_modules/lucide-react/')) {
            return 'vendor-icons';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: true,
    testTimeout: 15000,
  },
});
