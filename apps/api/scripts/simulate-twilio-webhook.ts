import axios from 'axios';
import * as crypto from 'crypto';

// Configuration
const TENANT_ID = 'cmkcvwn8r0000k2xngcdj9gjm'; // Replace with a valid tenant ID
const API_URL = process.env.API_URL || 'http://localhost:3006';
const AUTH_TOKEN = 'your_auth_token_here'; // Must match the one in DB for signature validation

// Mock Payload (Twilio format)
const payload: any = {
    SmsMessageSid: 'SMxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    NumMedia: '0',
    ProfileName: 'TestUser',
    SmsSid: 'SMxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    WaId: '5511999999999',
    SmsStatus: 'received',
    Body: 'Hello from simulation script!',
    To: 'whatsapp:+14155238886',
    NumSegments: '1',
    ReferralNumMedia: '0',
    MessageSid: 'SMxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    AccountSid: 'ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    From: 'whatsapp:+5511999999999',
    ApiVersion: '2010-04-01',
};

// Generate Signature
// Twilio signature algorithm:
// base64encode(HMAC-SHA1(authToken, url + concat(sortedParamsKeyValue)))
function generateSignature(url: string, params: Record<string, any>, authToken: string): string {
    const sortedKeys = Object.keys(params).sort();
    const data = `${url}${sortedKeys.map((k) => `${k}${params[k]}`).join('')}`;
    return crypto.createHmac('sha1', authToken).update(data).digest('base64');
}

async function main() {
    const webhookUrl = `${API_URL}/webhooks/twilio/whatsapp/${TENANT_ID}`;

    // Note: If you don't know the AUTH_TOKEN stored in the DB, 
    // you might need to disable signature validation in .env (TWILIO_VALIDATE_SIGNATURE=false)
    // or temporarily set a known token in the DB for this tenant.

    // For now, let's assume validation is disabled or we don't send a valid signature
    // checking the controller, if TWILIO_VALIDATE_SIGNATURE is false, it skips validation.

    console.log(`Sending webhook to: ${webhookUrl}`);

    try {
        const response = await axios.post(webhookUrl, payload, {
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                // 'X-Twilio-Signature': generateSignature(webhookUrl, payload, AUTH_TOKEN), 
            },
        });

        console.log('Response Status:', response.status);
        console.log('Response Body:', response.data);
    } catch (error: any) {
        if (error.response) {
            console.error('Error Status:', error.response.status);
            console.error('Error Body:', error.response.data);
        } else {
            console.error('Error:', error.message);
        }
    }
}

main();
