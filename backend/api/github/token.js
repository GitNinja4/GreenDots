/**
 * GreenDots – GitHub OAuth Token Exchange
 * Serverless function deployed on Vercel.
 *
 * Keeps the GitHub OAuth client_secret on the server side.
 * The extension sends the authorization code, this function exchanges
 * it for an access token and returns it to the extension.
 *
 * Environment variables required (set in Vercel dashboard):
 *   GITHUB_CLIENT_ID     – your GitHub OAuth App client ID
 *   GITHUB_CLIENT_SECRET – your GitHub OAuth App client secret
 *   ALLOWED_EXTENSION_ID – your Chrome extension ID (for CORS)
 */

export default async function handler(req, res) {
  // CORS – only allow requests from the Chrome extension
  const extensionId = process.env.ALLOWED_EXTENSION_ID;
  const origin = req.headers.origin || '';

  const isAllowed =
    origin.startsWith('chrome-extension://') ||
    origin.includes('chromiumapp.org') ||
    (extensionId && origin === `chrome-extension://${extensionId}`);

  // In development or if no ID configured, be permissive
  if (extensionId && !isAllowed) {
    return res.status(403).json({ error: 'Forbidden origin' });
  }

  res.setHeader('Access-Control-Allow-Origin', origin || '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Handle CORS preflight — must come before any method guard
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Only allow POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { code, clientId, redirectUri } = req.body;

  // Validate required fields
  if (!code) {
    return res.status(400).json({ error: 'Missing authorization code' });
  }

  const serverClientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;

  if (!serverClientId || !clientSecret) {
    console.error('Missing GITHUB_CLIENT_ID or GITHUB_CLIENT_SECRET env vars');
    return res.status(500).json({ error: 'Server configuration error' });
  }

  // Optional: verify the client ID matches (extra safety check)
  if (clientId && clientId !== serverClientId) {
    return res.status(400).json({ error: 'Client ID mismatch' });
  }

  try {
    // Exchange the code for an access token with GitHub
    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: serverClientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      }),
    });

    const data = await response.json();

    if (data.error) {
      return res.status(400).json({
        error: data.error,
        error_description: data.error_description,
      });
    }

    if (!data.access_token) {
      return res.status(400).json({ error: 'No access token returned from GitHub' });
    }

    // Return only the access token — never log it
    return res.status(200).json({ access_token: data.access_token });
  } catch (err) {
    console.error('Token exchange error:', err.message);
    return res.status(500).json({ error: 'Token exchange failed' });
  }
}
