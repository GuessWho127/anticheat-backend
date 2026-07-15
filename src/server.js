import express from 'express';
import dotenv from 'dotenv';
import deviceReportRoutes from './routes/deviceReport.js';
import blocklistRoutes from './routes/blocklist.js';
import adminRoutes from './routes/admin.js';
import './db.js'; // initializes the JSON data file on first run

dotenv.config();

const app = express();
app.use(express.json({ limit: '256kb' }));
app.use(express.static('public'));

app.use('/api/devicetrust', deviceReportRoutes);
app.use('/api/blocklist', blocklistRoutes);
app.use('/api/admin', adminRoutes);

app.get('/health', (req, res) => res.json({ ok: true }));

const port = process.env.PORT || 8080;
app.listen(port, () => {
    console.log(`Anti-cheat backend listening on port ${port}`);
    if (!process.env.PACKAGE_NAME) {
        console.warn('WARNING: PACKAGE_NAME not set in .env — Play Integrity decoding will fail.');
    }
    if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        console.warn('WARNING: GOOGLE_APPLICATION_CREDENTIALS not set — Play Integrity decoding will fail.');
    }
});
