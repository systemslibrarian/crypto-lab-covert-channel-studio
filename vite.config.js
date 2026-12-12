import { defineConfig } from 'vite';
import pyodideAssets from 'crypto-lab-hidden-bit/vite-pyodide';
import pythonKit from 'crypto-lab-hidden-bit/vite-python-kit';

export default defineConfig({
  base: '/crypto-lab-covert-channel-studio/',
  plugins: [
    pyodideAssets(),
    pythonKit({
      fileName: 'covert-channel-studio-python-kit.zip',
      prefix: 'covert-channel-studio-python-kit',
    }),
  ],
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: { input: { index: 'index.html', 404: '404.html' } },
  },
});
