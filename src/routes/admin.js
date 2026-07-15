import express from 'express';
import { getReports, getReportById, getSummary } from '../db.js';

const router = express.Router();

// NOTE: add admin authentication middleware before deploying.

router.get('/reports', (req, res) => {
    const { decision, limit } = req.query;
    const cap = Math.min(parseInt(limit) || 100, 500);
    const rows = getReports({ decision, limit: cap });
    res.json(rows);
});

router.get('/reports/:id', (req, res) => {
    const row = getReportById(req.params.id);
    if (!row) return res.status(404).json({ error: 'not found' });
    res.json(row);
});

router.get('/summary', (req, res) => {
    res.json(getSummary());
});

export default router;
