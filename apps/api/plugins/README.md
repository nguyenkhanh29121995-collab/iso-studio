# API Engineering Workspace Plugin SDK

Create `plugins/<plugin-id>/plugin.json`. Plugins are declarative and do not
execute arbitrary Python or JavaScript. The registry validates permissions and
extension points before exposing a plugin to the UI.

Supported extension points:

- `panels`
- `authTypes`
- `workflowNodes`
- `snippetGenerators`
- `importers`
- `exporters`

Supported permissions:

- `network`
- `workspace:read`
- `workspace:write`
- `secrets:use`
- `filesystem:project`

Use `GET /api/engineering/plugins` to inspect loaded manifests and validation
errors. A future executable host can consume the same manifests without giving
plugins direct access to the core process.

