import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
dotenv.config();

// Simple JSON-file-backed store. This avoids any native module compilation
// (no Python/build-tools needed to install), which makes local setup and
// testing painless. It's fine for development and small-scale testing.
//
// IMPORTANT: swap this for a real database (Postgres/MySQL/etc.) before any
// production or multi-instance deployment — this implementation reads/writes
// the whole file on every operation and has no real concurrency control
// (last-write-wins), which will not scale or behave safely under real load.

const DB_PATH = process.env.DB_PATH || './anticheat-data.json';

function loadData() {
    if (!fs.existsSync(DB_PATH)) {
        const initial = {
            blocklist: [
                {
                    packageName: 'com.example.gamecheatsample',
                    reason: 'known ESP/aimbot loader (example placeholder)',
                    severity: 90,
                    addedAt: Date.now(),
                },
            ],
            reports: [],
            usedNonces: [],
        };
        fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2));
        return initial;
    }
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    return JSON.parse(raw);
}

function saveData(data) {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

let nextReportId = 1;

function initIds(data) {
    if (data.reports.length > 0) {
        nextReportId = Math.max(...data.reports.map(r => r.id)) + 1;
    }
}

const data = loadData();
initIds(data);

// ---------------------------------------------------------------------------
// Blocklist operations
// ---------------------------------------------------------------------------

export function listBlocklist() {
    const d = loadData();
    return [...d.blocklist].sort((a, b) => b.severity - a.severity);
}

export function addBlocklistEntry(packageName, reason, severity = 50) {
    const d = loadData();
    const existingIndex = d.blocklist.findIndex(b => b.packageName === packageName);
    const entry = { packageName, reason, severity, addedAt: Date.now() };
    if (existingIndex >= 0) {
        d.blocklist[existingIndex] = entry;
    } else {
        d.blocklist.push(entry);
    }
    saveData(d);
}

export function matchBlocklist(installedPackages = []) {
    if (installedPackages.length === 0) return [];
    const d = loadData();
    return d.blocklist.filter(b => installedPackages.includes(b.packageName));
}

// ---------------------------------------------------------------------------
// Nonce operations (replay protection)
// ---------------------------------------------------------------------------

export function isNonceUsed(nonce) {
    const d = loadData();
    return d.usedNonces.some(n => n.nonce === nonce);
}

export function markNonceUsed(nonce, accountId) {
    const d = loadData();
    d.usedNonces.push({ nonce, accountId, usedAt: Date.now() });
    saveData(d);
}

// ---------------------------------------------------------------------------
// Device report operations
// ---------------------------------------------------------------------------

export function insertReport(report) {
    const d = loadData();
    const record = {
        id: nextReportId++,
        accountId: report.accountId,
        matchId: report.matchId || null,
        deviceModel: report.deviceModel || null,
        deviceFingerprint: report.deviceFingerprint || null,
        heuristicRiskScore: report.heuristicRiskScore || 0,
        integrityVerdicts: report.integrityVerdicts || [],
        finalRiskScore: report.finalRiskScore,
        decision: report.decision,
        rawPayload: report.rawPayload,
        createdAt: Date.now(),
    };
    d.reports.push(record);
    saveData(d);
    return record;
}

export function getReports({ decision, limit = 100 } = {}) {
    const d = loadData();
    let rows = [...d.reports];
    if (decision) {
        rows = rows.filter(r => r.decision === decision);
    }
    rows.sort((a, b) => b.createdAt - a.createdAt);
    return rows.slice(0, limit);
}

export function getReportById(id) {
    const d = loadData();
    return d.reports.find(r => r.id === Number(id)) || null;
}

export function getDeviceHistory(fingerprint, limit = 50) {
    const d = loadData();
    return d.reports
        .filter(r => r.deviceFingerprint === fingerprint)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, limit);
}

export function getSummary() {
    const d = loadData();
    const since = Date.now() - 24 * 60 * 60 * 1000;
    const recent = d.reports.filter(r => r.createdAt >= since);

    const counts = {};
    for (const r of recent) {
        counts[r.decision] = (counts[r.decision] || 0) + 1;
    }
    const countsArray = Object.entries(counts).map(([decision, count]) => ({ decision, count }));

    const byFingerprint = {};
    for (const r of d.reports) {
        if (!r.deviceFingerprint) continue;
        if (!byFingerprint[r.deviceFingerprint]) byFingerprint[r.deviceFingerprint] = new Set();
        byFingerprint[r.deviceFingerprint].add(r.accountId);
    }
    const multiAccountDevices = Object.entries(byFingerprint)
        .map(([device_fingerprint, accounts]) => ({
            device_fingerprint,
            account_count: accounts.size,
        }))
        .filter(row => row.account_count > 1)
        .sort((a, b) => b.account_count - a.account_count)
        .slice(0, 20);

    return { counts: countsArray, multiAccountDevices };
}
