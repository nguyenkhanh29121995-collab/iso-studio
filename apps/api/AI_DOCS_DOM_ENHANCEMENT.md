# AI Docs DOM enhancement

- API key row is placed immediately below Provider / Model in AI Settings.
- Generate Docs reads the semantic documentation targets rendered in `#docsOut`.
- Documentation rows expose operation, bucket, path, type and location metadata.
- Preview requests include a `domContract`; the backend intersects it with the server-built spec before sending any target to an AI provider.
- AI fills missing endpoint summaries/descriptions and missing parameter/header/request/response field descriptions.
- Existing manual descriptions remain protected.
- Generate Docs uses four endpoints per structured-output batch to reduce truncation on smaller/free providers.
- The production bundle includes `docs-ai-enhancement.js` so `py app.py` receives the feature without requiring a local Vite rebuild.
