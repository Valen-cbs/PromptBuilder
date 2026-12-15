import { defineConfig, loadEnv } from 'vite';
import authProviders from './server/auth-providers.mjs';
import community from './server/community-endpoint.mjs';

const serverVariables = [
  'VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'MONGODB_URI', 'MONGODB_DB',
  'COMMUNITY_MODERATOR_IDS'
];

export default defineConfig(({ mode }) => {
  if (mode === 'archive') {
    return { build: { rollupOptions: { input: 'archive.html' } } };
  }
  const env = loadEnv(mode, process.cwd(), '');
  for (const name of serverVariables) {
    if (env[name] !== undefined) process.env[name] ??= env[name];
  }
  const handlers = new Map([
    ['/api/auth-providers', authProviders],
    ['/api/community', community]
  ]);
  return {
    plugins: [{
      name: 'promptfold-local-api',
      configureServer(server) {
        server.middlewares.use((request, response, next) => {
          const handler = handlers.get(request.url.split('?')[0]);
          if (handler) return handler(request, response);
          next();
        });
      }
    }]
  };
});
