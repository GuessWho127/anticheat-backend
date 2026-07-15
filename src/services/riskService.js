import { matchBlocklist as dbMatchBlocklist, addBlocklistEntry as dbAddBlocklistEntry, listBlocklist as dbListBlocklist } from '../db.js';

/**
 * Combines Play Integrity classification + client-reported heuristic score
 * + blocklist matches into one final decision. See README for full policy
 * rationale.
 */
export function computeFinalDecision({ integrityTier, integrityRiskPoints, heuristicRiskScore, heuristicFindings }) {
    const hasHardBlocklistMatch = (heuristicFindings || []).some(f =>
        f.toLowerCase().includes('suspicious package installed')
    );

    let finalScore = integrityRiskPoints + (heuristicRiskScore || 0);

    let decision = 'trusted';
    if (hasHardBlocklistMatch) {
        decision = 'restricted';
    } else if (finalScore >= 80) {
        decision = 'restricted';
    } else if (finalScore >= 30) {
        decision = 'review';
    } else {
        decision = 'trusted';
    }

    return { decision, finalScore };
}

export function matchBlocklist(installedPackages = []) {
    return dbMatchBlocklist(installedPackages);
}

export function addBlocklistEntry(packageName, reason, severity = 50) {
    dbAddBlocklistEntry(packageName, reason, severity);
}

export function listBlocklist() {
    return dbListBlocklist();
}
