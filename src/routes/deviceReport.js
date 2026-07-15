import express from 'express';
import { isNonceUsed, markNonceUsed, insertReport, getDeviceHistory } from '../db.js';
import { decodeIntegrityToken, classifyIntegrity } from '../services/integrityService.js';
import { computeFinalDecision } from '../services/riskService.js';

const router = express.Router();

/**
 * Main endpoint the Android client (DeviceTrustReport.kt) posts to.
 */
router.post('/report', async (req, res) => {
    try {
        const {
            accountId,
            matchId,
            integrityToken,
            heuristicRiskScore,
            heuristicFindings,
            deviceModel,
            deviceFingerprint,
            nonce,
        } = req.body;

        if (!accountId) {
            return res.status(400).json({ error: 'accountId is required' });
        }

        // --- Replay protection: reject a nonce that's already been used ---
        if (nonce) {
            if (isNonceUsed(nonce)) {
                return res.status(409).json({ error: 'Nonce already used (possible replay attempt)' });
            }
            markNonceUsed(nonce, accountId);
        }

        // --- Decode Play Integrity token (if provided) ---
        let integrityTier = 'untrusted';
        let integrityRiskPoints = 100;
        let deviceVerdicts = [];

        if (integrityToken) {
            try {
                const decoded = await decodeIntegrityToken(integrityToken);
                deviceVerdicts = decoded.deviceVerdicts;
                const classified = classifyIntegrity(decoded.deviceVerdicts, decoded.appVerdict);
                integrityTier = classified.tier;
                integrityRiskPoints = classified.integrityRiskPoints;
            } catch (err) {
                console.error('Integrity token decode failed:', err.message);
                integrityTier = 'untrusted';
                integrityRiskPoints = 100;
            }
        }

        // --- Combine into final decision ---
        const { decision, finalScore } = computeFinalDecision({
            integrityTier,
            integrityRiskPoints,
            heuristicRiskScore,
            heuristicFindings,
        });

        // --- Persist for audit trail / later behavioral cross-referencing ---
        insertReport({
            accountId,
            matchId,
            deviceModel,
            deviceFingerprint,
            heuristicRiskScore,
            integrityVerdicts: deviceVerdicts,
            finalRiskScore: finalScore,
            decision,
            rawPayload: req.body,
        });

        // Deliberately minimal response — don't expose which signal tripped.
        res.json({ decision });

    } catch (err) {
        console.error('Error processing device report:', err);
        res.status(500).json({ error: 'internal error processing report' });
    }
});

router.get('/device-history/:fingerprint', (req, res) => {
    const rows = getDeviceHistory(req.params.fingerprint);
    res.json(rows);
});

export default router;
