/**
 * /docs — Swagger UI for PaySwap API
 * Serves a self-contained HTML page that loads the OpenAPI spec from /api/v1/docs.
 */
import { openApiSpec } from "@/lib/api-docs/openapi-spec";

export const dynamic = "force-static";

export function GET() {
  const specJson = JSON.stringify(openApiSpec);
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PaySwap API Documentation</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.18.2/swagger-ui.css" />
  <style>
    body { margin: 0; }
    .topbar { background: #0f172a; padding: 12px 24px; color: white; font-family: system-ui, sans-serif; display: flex; align-items: center; gap: 12px; }
    .topbar strong { font-size: 18px; }
    .topbar span { opacity: 0.7; font-size: 13px; }
  </style>
</head>
<body>
  <div class="topbar">
    <strong>PaySwap</strong>
    <span>API v1 · Interactive Documentation</span>
  </div>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.18.2/swagger-ui-bundle.js"></script>
  <script>
    window.onload = () => {
      window.ui = SwaggerUIBundle({
        spec: ${specJson},
        dom_id: '#swagger-ui',
        deepLinking: true,
        presets: [SwaggerUIBundle.presets.apis],
        layout: 'BaseLayout',
      });
    };
  </script>
</body>
</html>`;

  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
