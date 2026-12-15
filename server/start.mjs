import express from 'express';
import { fileURLToPath } from 'node:url';
import authProviders from '../api/auth-providers.mjs';
import community from './community-endpoint.mjs';

const app = express();
const dist = fileURLToPath(new URL('../dist/', import.meta.url));

app.disable('x-powered-by');
app.all('/api/auth-providers', authProviders);
app.all('/api/community', community);
app.use(express.static(dist));

app.listen(Number(process.env.PORT || 10000), '0.0.0.0');
