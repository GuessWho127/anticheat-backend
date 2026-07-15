import { GoogleAuth } from 'google-auth-library';
import dotenv from 'dotenv';
dotenv.config();

const PACKAGE_NAME = process.env.PACKAGE_NAME;

// Scopes required to call the Play Integrity API decode endpoint.
const auth = new GoogleAuth({
    scopes: ['https://www.googleapis.com/auth/playintegrity'],
});

/**
 * Decodes and verifies a Play Integrity token by calling Google's endpoint.
 * This MUST run server-side — the token is opaque/encrypted specifically so
 * a device cannot read or forge its own verdict.
 *
 * @param {string} token - the raw token string received from the client.
 * @returns {Promise<{
 *   deviceVerdicts: string[],
 *   appVerdict: string,
 *   licensingVerdict: string,
 *   raw: object
 * }>}
 */
export async function decodeIntegrityToken(token) {
    if (!token) {
        throw new Error('No integrity token provided');
    }

    const client = await auth.getClient();
    const url = `https://playintegrity.googleapis.com/v1/${PACKAGE_NAME}:decodeIntegrityToken`;

    const response = await client.request({
        url,
        method: 'POST',
        data: { integrity_token: token },
    });

    const payload = response.data?.tokenPayloadExternal;
    if (!payload) {
        throw new Error('Malformed response from Play Integrity API');
    }

    const deviceVerdicts = payload.deviceIntegrity?.deviceRecognitionVerdict ?? [];
    const appVerdict = payload.appIntegrity?.appRecognitionVerdict ?? 'UNKNOWN';
    const licensingVerdict = payload.accountDetails?.appLicensingVerdict ?? 'UNKNOWN';

    return {
        deviceVerdicts,
        appVerdict,
        licensingVerdict,
        raw: payload,
    };
}

/**
 * Translates raw verdicts into a simple trust tier for your decision logic.
 * See README for the full policy rationale.
 */
export function classifyIntegrity(deviceVerdicts, appVerdict) {
    const meetsStrong = deviceVerdicts.includes('MEETS_STRONG_INTEGRITY');
    const meetsDevice = deviceVerdicts.includes('MEETS_DEVICE_INTEGRITY');
    const meetsBasic = deviceVerdicts.includes('MEETS_BASIC_INTEGRITY');
    const playRecognized = appVerdict === 'PLAY_RECOGNIZED';

    if (meetsStrong && meetsDevice && playRecognized) {
        return { tier: 'trusted', integrityRiskPoints: 0 };
    }
    if (meetsDevice && playRecognized) {
        return { tier: 'review', integrityRiskPoints: 40 };
    }
    if (meetsBasic) {
        return { tier: 'review', integrityRiskPoints: 70 };
    }
    return { tier: 'untrusted', integrityRiskPoints: 100 };
}
