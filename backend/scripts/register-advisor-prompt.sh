#!/usr/bin/env bash
# Registers the quotation-advisor prompt in the Xupyter AI Gateway.
# Usage: AI_SERVICE_URL=https://ai.example.com AI_API_KEY=... ./scripts/register-advisor-prompt.sh
set -euo pipefail
: "${AI_SERVICE_URL:?set AI_SERVICE_URL}"
: "${AI_API_KEY:?set AI_API_KEY}"
DIR="$(cd "$(dirname "$0")/.." && pwd)"
USER_PROMPT="$(cat "$DIR/prisma/seed/prompts/quotation-advisor.md")"

PAYLOAD=$(jq -n \
  --arg name "Ostocko Quotation Advisor" \
  --arg slug "${ADVISOR_PROMPT_SLUG:-ostocko-quotation-advisor}" \
  --arg description "Explains the recommendation engine's purchase plan in plain language (EN/FR)." \
  --arg system_prompt "You are a careful pharmaceutical procurement advisor. Only use the data provided." \
  --arg user_prompt "$USER_PROMPT" \
  --arg model "${ADVISOR_MODEL:-openai/gpt-4o-mini}" \
  --arg provider "${ADVISOR_PROVIDER:-openrouter}" \
  --argjson temperature 0.2 \
  '{name: $name, slug: $slug, description: $description, system_prompt: $system_prompt,
    user_prompt: $user_prompt, output_type: "text", model: $model, provider: $provider,
    temperature: $temperature}')

curl -sS -X POST "${AI_SERVICE_URL}/v1/prompts" \
  -H "Authorization: Bearer ${AI_API_KEY}" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD" | jq .
