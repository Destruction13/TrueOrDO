# Meshy character workflow

Checked 2026-11-07. The user requested Meshy integration for generating animated 3D characters for PartyChaos and will provide visual references. This is an authoring integration; no player-facing generation feature was requested.

## Local setup

- Installed the official `@meshy-ai/meshy-mcp-server@0.6.9` under `~/.codex/integrations/meshy` using npm, with lifecycle scripts disabled.
- Registered `meshy` in the user's Codex MCP configuration, using the installed Node executable and server entry point. The user-supplied `MESHY_API_KEY` is configured in the private local MCP environment. No key is stored in this project.
- MCP initialization and tool discovery succeeded: 28 tools, including image-to-3D, rigging and animation.
- Authentication was verified through the installed MCP server's read-only `meshy_check_balance` tool. The API accepted the user-supplied key and returned **100 credits**: 100 monthly, 0 permanent, next refresh 2026-12-01T00:00:00Z. No paid generation was submitted.
- Meshy's plan documentation says API access requires a paid plan, but the user's account successfully authenticated and exposed its 100-credit balance. The account result supersedes a blanket claim that its API is unavailable. Paid generation permissions have not been tested separately; do not spend credits to test them without an intended generation request.
- API keys are managed at https://www.meshy.ai/developers/keys. Keep credentials in local MCP settings and out of this project.
- Meshy did not appear in the available plugin search. The official Meshy website also links to a hosted ChatGPT plugin, but that plugin has not been installed or connected by this setup.

## Current API cost reference

Standard Meshy 7.1 or Meshy 6, one successful attempt:

| Operation | Credits |
| --- | ---: |
| Mesh generation from reference | 20 |
| 2K/4K textures | 10 |
| Auto-rigging | 5 |
| Preset animation | 3 per action |
| Optional remesh | 5 |

Calculated totals: textured character + rig + one animation = **38** credits; three animations = **44**. Optional remesh adds 5. Meshy 7.1 Ultra geometry adds 5; 8K textures add 5 compared with 2K/4K. These are API costs, not a quote for all iterations or the web workspace. Retry/model-generation attempts can add cost. Recheck prices before submitting paid work.

## Reference-dependent decisions

Meshy's rigging API supports textured humanoid/bipedal models with a clear body and limb structure. Unusual blob/star anatomy may require another animation approach; inspect the user's references before promising automatic rigging. The first character should establish the shared style and suitable topology before generating a collection. Keep the existing site's phone/desktop performance constraint when planning export and scene complexity.

## Official sources

- https://www.meshy.ai/mcp
- https://github.com/meshy-dev/meshy-mcp-server
- https://docs.meshy.ai/en/api/pricing
- https://docs.meshy.ai/en/api/rigging
- https://learn.chatgpt.com/docs/extend/mcp
