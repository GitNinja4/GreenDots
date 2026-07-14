# GreenDots Auth Backend

Tiny Vercel serverless function for GitHub OAuth token exchange.

## Why this exists

GitHub OAuth requires a `client_secret` to exchange an authorization code for an access token.
That secret must **never** be bundled inside a Chrome extension (it would be visible to anyone).
This backend holds the secret and does the exchange server-side.

## Deploy to Vercel

1. Install Vercel CLI:
   ```
   npm install -g vercel
   ```

2. From this `backend/` directory, run:
   ```
   vercel
   ```

3. Follow the prompts:
   - Link to your Vercel account
   - Project name: `greendots-auth`
   - Root directory: `./` (current)
   - No framework preset needed

4. After first deploy, set environment variables in the Vercel dashboard:
   - Go to your project → Settings → Environment Variables
   - Add:
     - `GITHUB_CLIENT_ID` = your GitHub OAuth App client ID
     - `GITHUB_CLIENT_SECRET` = your GitHub OAuth App client secret
     - `ALLOWED_EXTENSION_ID` = your Chrome extension ID (get from chrome://extensions)

5. Redeploy after setting env vars:
   ```
   vercel --prod
   ```

Your endpoint will be: `https://greendots-auth.vercel.app/api/github/token`

## Local development

```bash
vercel dev
```

This starts a local server at `http://localhost:3000`.
Create a `.env.local` file:
```
GITHUB_CLIENT_ID=your_client_id
GITHUB_CLIENT_SECRET=your_client_secret
ALLOWED_EXTENSION_ID=your_extension_id
```
