import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({plugins:[react()],server:{watch:{ignored:['**/work/**','**/outputs/**','**/test-results/**']}},build:{outDir:'dist',sourcemap:false}});
