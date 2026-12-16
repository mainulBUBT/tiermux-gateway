-- 100milionseek (https://100milionseek.top) for a TierMux Gateway install.
--
-- Applied automatically by the setup wizard / `tiermux deploy` on EVERY
-- deploy (scripts/data/*.sql ride the update), so this file must stay
-- idempotent. It can also be applied by hand:
--
--   npx wrangler d1 execute tiermux-gateway --remote --file=scripts/data/0010-100milionseek.sql
--
-- The gateway does not have the catalog app's providers/models tables: its
-- own services live in settings.custom_providers as one JSON array, merged in
-- front of the central catalog (src/custom.js). This file appends the service
-- there, in exactly the shape the panel's save path writes (storedCustom in
-- gateway/src/app.js), so the panel can edit it afterwards like any other.
--
-- Data mirrors the catalog's scripts/add-100milionseek.sql (seeded from the
-- live site and /docs on 2026-12-13): one model, deepseek-v4.1-flash-free --
-- 198K context, 64K max output, streaming, tool calls, reasoning in
-- reasoning_content, no vision. Free tier is 5 requests/minute per key and
-- 100,000,000 tokens per UTC day, so rpm=5 and rpd stays null (the cap is
-- tokens, not requests). Needs a key pasted in the panel's provider key
-- field (keyless=false).
--
-- Idempotent: statement 1 drops any earlier 100milionseek row, statement 2
-- appends the fresh one. The settings hot cache re-reads within 10 s
-- (HOT_TTL_MS in gateway/src/store/repo.js), so the change is live without a
-- redeploy.

-- 1. Remove an earlier copy of this service, keep every other row. json()
-- keeps each element an object (json_group_array alone would quote the text).
UPDATE settings
SET value = COALESCE(
      (SELECT json_group_array(json(je.value))
         FROM json_each(settings.value, '$') je
        WHERE json_extract(je.value, '$.provider_id') <> '100milionseek'),
      '[]')
WHERE key = 'custom_providers';

-- 2. Append the service. $[#] appends at the end of the array.
UPDATE settings
SET value = json_set(value, '$[#]', json('{
  "provider_id": "100milionseek",
  "display_name": "100milionseek",
  "base_url": "https://100milionseek.top/v1",
  "keyless": false,
  "tier": "strong",
  "api": "openai",
  "rpm": 5,
  "rpd": null,
  "models": [
    {
      "model_id": "deepseek-v4.1-flash-free",
      "display_name": "DeepSeek V4.1 Flash",
      "tools": true,
      "vision": false,
      "reasoning": true,
      "free": true,
      "context_window": 198000,
      "input_price": 0,
      "output_price": 0,
      "tier": "strong"
    }
  ]
}'))
WHERE key = 'custom_providers';
