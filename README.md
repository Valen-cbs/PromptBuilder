# Promptfold

Write and reuse prompts in a single editor. Group them in projects or star the ones you use often.

## Edit a prompt

1. Create a prompt and write your instructions in the editor.
2. Paste a template such as `Write a {format} about [topic] for {audience}`. Each name in braces or brackets becomes a variable. Repeated names share a value. You can also place the cursor or select text and choose **Add variable**. Click a chip to rename it.
3. Choose **Fill in** to enter values, review the result, and copy the prompt. Each field uses the same color as its chip and every occurrence of its value in the preview.

Use **Settings → Appearance** to choose a theme and accent color for this browser.

The app saves guest prompts in the current browser. Signing in loads the separate workspace synced to your account. Prompts saved in the old editor open as a single document with their original variable values.

## Run locally

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
npm run build
```

Copy `.env.example` to `.env.local` and set the Supabase project URL and publishable key for account features.

## Production

[Promptfold runs on Render](https://promptfold.onrender.com). Its web service builds with `npm ci && npm run build` and starts with `npm start`. The service serves the app and both API routes, with the Supabase and Atlas variables configured in its environment.

The former Vercel address serves a static download page for guest workspaces saved under that origin. Users can import the file in Settings on Render while signed out. Account workspaces open after signing in with the same account.

## Run tests

- `npm test` runs the isolated component, endpoint and database tests. The tests simulate MongoDB and Supabase responses and run without cloud credentials.
- `npm run test:render` checks the published app, the MongoDB connection, the public catalog and session requirements. Set `PROMPTFOLD_URL` to check a different deployment.

GitHub Actions runs the isolated tests and the production build on pushes and pull requests.

## Set up authentication

In [Supabase Auth URL Configuration](https://supabase.com/dashboard/project/vtcmvgvdfhvtoutqakvp/auth/url-configuration), set **Site URL** to `https://promptfold.onrender.com`. Allow the full return URLs `/?auth=callback`, `/?auth=email` and `/?auth=recovery`, plus the root on that origin. For local development, add equivalent URLs on your local Supabase project.

### Confirmation email

Keep **Confirm email** enabled and configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) for public registration. The built-in sender is restricted to project team addresses. Disable click tracking on authentication emails. In [Auth Email Templates](https://supabase.com/dashboard/project/vtcmvgvdfhvtoutqakvp/auth/templates), set the **Confirm sign up** template to use this link:

```html
<p>Confirmá tu correo para activar tu cuenta de Promptfold.</p>
<p><a href="{{ .SiteURL }}/?auth=email&amp;token_hash={{ .TokenHash }}&amp;type=email">Confirmar correo</a></p>
<p>Código de confirmación: {{ .Token }}</p>
```

The link opens the app, which verifies the token on a button press. The code can also be entered in the registration screen. Test with a fresh signup at an address outside the Supabase team and open the link in a separate browser profile. Verify that password sign-in is blocked before confirmation and succeeds after confirmation. Use a local Supabase project and adjust its Site URL for link testing in development.

In **Reset password**, use the following link. Keep the redirect addresses above allowlisted for older links and the default PKCE callback.

```html
<p><a href="{{ .SiteURL }}/?auth=recovery&amp;token_hash={{ .TokenHash }}&amp;type=recovery">Restablecer contraseña</a></p>
```

### Google, Microsoft and Yahoo

Both account screens use the same social sign-in flow. Supabase creates the account on the first successful sign-in. Enable **Allow new users to sign up** in Supabase Auth for public registration.

Register each OAuth client as a web application. Add `https://vtcmvgvdfhvtoutqakvp.supabase.co/auth/v1/callback` as the provider's redirect URI, using the exact callback Supabase shows for that provider. Save each client ID and secret in Supabase under **Authentication → Sign In / Providers**. Under **URL Configuration**, allow Promptfold's return URL `https://promptfold.onrender.com/?auth=callback`. OAuth must finish in the browser and origin that started it so the PKCE verifier is available.

| Button | Supabase configuration |
| --- | --- |
| Google | Enable [Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google). In Google Auth Platform, set the audience to External and publish the app to allow users outside the test list. |
| Microsoft | Enable [Azure](https://supabase.com/docs/guides/auth/social-sign-in/auth-azure). Register the app for accounts in any organizational directory and personal Microsoft accounts. Use `https://login.microsoftonline.com/common` as the tenant URL. Use the client secret **value** and configure the `xms_edov` optional claim as documented. Work or school tenants may require administrator consent. |
| Yahoo (optional) | Register a [Yahoo app](https://developer.yahoo.com/sign-in-with-yahoo/) and add a [custom OIDC provider](https://supabase.com/docs/guides/auth/custom-oauth-providers) with identifier `custom:yahoo`, issuer `https://api.login.yahoo.com`, and scopes `openid email profile`. The Yahoo button appears once Supabase accepts authorization requests for this provider. |

Check `/api/auth-providers` after saving. Each configured provider should report `true`. Test **Create account** with a fresh provider account in a separate browser profile and check that Promptfold opens the workspace. Sign out, use **Sign in** with the same provider account, and verify that the same workspace opens. Test Microsoft with a personal account as well as an organizational account if both are supported.

## Optional integrations

- [Connect MongoDB Atlas](docs/mongodb-atlas.md) for the public catalog, friends, comments, and chat.
- [Community requirements](docs/community-requirements.md) for privacy, moderation and rollout criteria.
