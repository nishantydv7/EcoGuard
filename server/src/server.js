import {publicSummaries} from "./placeSummaries.js";
import {liveAir} from "./liveAir.js";
import {waterRouter} from "./water.js";
import {resourceRouter} from "./resources.js";
import {reportAnalytics} from "./reportStats.js";
import { citizens } from './citizens.js';
import { historyRouter } from './history.js';
import express from 'express';
import { openStorage } from './storage.js';

const app = express();
const storage = await openStorage(process.env.MONGODB_URI);
const port = Number(process.env.PORT || 3001);

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok', mode: 'demo', storage: storage.kind });
});

const accounts = await citizens(storage,process.env.SESSION_SECRET);
app.use('/api',accounts);
app.get("/api/analytics/reports",reportAnalytics(storage.db,process.env.DEMO_REPORT_IDS));
app.get("/api/air/live",liveAir());
app.use("/api/water",waterRouter(storage.db));
app.get("/api/resources/:id/summary",publicSummaries(storage.db));
app.use("/api/resources", resourceRouter());
app.use('/api', historyRouter(storage.db));

const server = app.listen(port, '127.0.0.1', () => {
  console.log('EcoGuard API: http://127.0.0.1:' + port + ' (' + storage.kind + ')');
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => storage.close?.()));
}
