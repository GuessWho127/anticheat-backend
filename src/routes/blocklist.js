import express from 'express';
import { addBlocklistEntry, listBlocklist } from '../services/riskService.js';

const router = express.Router();

// NOTE: In production, protect these routes with admin authentication.

router.get('/', (req, res) => {
    res.json(listBlocklist());
});

router.post('/', (req, res) => {
    const { packageName, reason, severity } = req.body;
    if (!packageName || !reason) {
        return res.status(400).json({ error: 'packageName and reason are required' });
    }
    addBlocklistEntry(packageName, reason, severity ?? 50);
    res.json({ ok: true });
});

export default router;
