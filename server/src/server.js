import {publicSummaries} from "./placeSummaries.js";
import {liveAir} from "./liveAir.js";
import {areas} from './areas.js';
import {rateLimit} from 'express-rate-limit';
import {demoMedia} from './demoMedia.js';
import {waterRouter} from "./water.js";
import {resourceRouter} from "./resources.js";
import {reportAnalytics} from "./reportStats.js";
import { citizens } from './citizens.js';
import { historyRouter } from './history.js';
import express from 'express';
import { openStorage } from './storage.js';

const app = express();
const production = process.env.NODE_ENV === 'production';
const host = production ? '0.0.0.0' : '127.0.0.1';
if (production) {
  // Render terminates TLS at the proxy immediately in front of Express.
  app.set('trust proxy', 1);
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)
    throw new Error('Production session configuration is missing or invalid.');
}
const storage = await openStorage(process.env.MONGODB_URI);
const port = Number(process.env.PORT || 3001);

app.get('/api/health', async (_request, response) => {
  response.set('Cache-Control', 'no-store');
  try {
    if(!accounts.ready)throw Error('Accounts unavailable');
    await storage.db?.command({ ping: 1 }, { timeoutMS: 3000 });
  } catch {
    return response.status(503).json({ status: 'unavailable' });
  }
  response.json({ status: 'ok', mode: 'demo', storage: storage.kind });
});

if (production) app.use('/api', (req, res, next) => {
  if (!req.secure) return res.status(403).json({ error: 'HTTPS required.' });
  next();
});

const accounts = await citizens(storage,process.env.SESSION_SECRET);
if(production&&!accounts.ready)throw Error('Account initialization failed');
app.use('/api',accounts);
const clips=demoMedia(storage.db);
app.locals.prepareClip=clips.prepare;
app.get('/api/demo-media/:id.mp4',clips);
app.get("/api/analytics/reports",reportAnalytics(storage.db,process.env.DEMO_REPORT_IDS));
app.get("/api/air/live",liveAir());
app.get('/api/air/areas',rateLimit({windowMs:60000,limit:30,keyGenerator:req=>req.session.userId}),areas());
app.use("/api/water",waterRouter(storage.db));
app.get("/api/resources/:id/summary",publicSummaries(storage.db));
app.use("/api/resources", resourceRouter());
app.use('/api', historyRouter(storage.db));

const server = app.listen(port, host, () => {
  console.log('EcoGuard API listening on ' + host + ':' + port + ' (' + storage.kind + ')');
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => storage.close?.()));
}
