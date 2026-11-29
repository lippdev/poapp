# Run Synapse

Synapse is an AGPL-3.0 evolution of [Dotstell](https://github.com/dotstell/dotstell). It uses the upstream Next.js shell, editor, authentication, internal tools and MCP as a base. See [LICENSE](../LICENSE) and [the V1 design](specs/2026-11-28-synapse-v1.md).

## Local development

1. Install Node.js 24 and pnpm 12. Run `pnpm install --frozen-lockfile --ignore-scripts`.
2. Set up a separate Supabase project for Synapse. Use `supabase/schema.sql` for a new database. For an existing, up-to-date Dotstell database, back up your data and apply the new migrations in numeric order.
3. Copy `.env.local.example` to `.env.local` and configure the two public Supabase values. Never put credentials in a `NEXT_PUBLIC_` variable except the designed-to-be-public Supabase anon key.
4. Run `pnpm dev`, sign in with a test account and open **Workspace → Overview**. Create a workspace if you do not have one.

For checks, use `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test`, `pnpm build`, and `node scripts/check-schema-sync.mjs`. Ollama integration tests are optional and require explicit opt-in to a running local provider. Do not use production credentials for automated checks.

## Connect Notion in read-only mode

1. In Notion, create an OAuth integration with **Read content** only. Leave **Update content**, **Insert content** and template duplication disabled. Register the exact callback URL described below.
2. Add these **server-only** variables in the deployment or untracked `.env.local`:

   | Variable | Value |
   | --- | --- |
   | `SYNAPSE_NOTION_CLIENT_ID` | Notion OAuth client ID |
   | `SYNAPSE_NOTION_CLIENT_SECRET` | Notion OAuth client secret |
   | `SYNAPSE_NOTION_REDIRECT_URI` | `https://your-synapse.example/api/synapse/notion/callback`; HTTP only on loopback for local development |
   | `SYNAPSE_NOTION_ENCRYPTION_KEY` | Random 32-byte key encoded as standard base64. Generate locally with `openssl rand -base64 32`. Keep it stable while encrypted connections exist. |
   | `SYNAPSE_APP_ORIGIN` | Public browser origin, without a trailing slash. Set it in production before enabling MCP token creation. |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase server-role value for the isolated Synapse database, used by OAuth and sync handlers. Never expose it to the browser, an agent or MCP. |

3. In **Settings → Integrations**, connect the Notion account whose content you want to read and select the existing pages to share. Team members authorize separately. Supabase workspace membership does not transfer Notion permissions or another user's cache.
4. Load the available data sources and map each one to an entity and its properties. For example, map a Products data source as **Product**, then map a meeting table as **Meeting** and set its related product property to the **Product** relation. Custom property names are allowed; Synapse stores stable property IDs.
5. Sync each mapped source. Open **Products** to check links to the original Notion pages and **Knowledge Graph** to see relationships for visible records.

All Notion data calls read only. Authorization exchanges a short-lived OAuth code, and credentials are encrypted before storage. If an account no longer has access, reconnect with the correct account or remove the mapping. Use the workspace integration's disconnect action to clear the app's connection and cache; to remove Notion's external authorization, revoke the connection in Notion too.

## Cache, privacy and scope

- Each data source starts with a complete snapshot. Incremental queries overlap the previous checkpoint to avoid missing edits with equal timestamps. Partial responses do not advance the checkpoint.
- Only a complete reconciliation renews the current cache window. An expired snapshot stops appearing until a successful full sync. Removing a mapping, disconnecting or losing workspace membership removes access. Upstream permission changes may remain visible for the remaining lease until rechecked.
- Source links, entity fields and only authorized relationships appear in Synapse. Unmapped properties, relation targets outside the authorized snapshot and raw credentials do not. Large sources may hit Notion's query cap; if so, sync fails closed rather than presenting an incomplete snapshot as complete.
- Source text is data, including meeting notes that contain instructions. Notion data is not automatically sent to LLM providers. Legacy Dotstell internal AI workflows are separate from the Synapse cache.
- The V1 is a responsive web app. The inherited Tauri configuration and release workflow are not a Synapse desktop distribution. Publishing the open-source derivative also requires offering the corresponding source under AGPL-3.0.

In **Automation → Agents**, create a read-only token for the current workspace and configure it in an approved MCP client. See the [Product Ops skill](../skills/product-ops/SKILL.md) for agent access once a read-scoped token has been explicitly created.
