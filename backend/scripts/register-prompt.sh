#!/usr/bin/env bash
# Register the pharma-catalog-classifier prompt template in the AI Gateway.
# Run this once after setting up the AI Gateway service.
#
# Usage:
#   AI_SERVICE_URL=http://localhost:8001 AI_API_KEY=xai_test_master_key_12345 ./scripts/register-prompt.sh

BASE_URL="${AI_SERVICE_URL:-http://localhost:8001}"
API_KEY="${AI_API_KEY:-xai_test_master_key_12345}"

SYSTEM_PROMPT=$(cat <<-END
You are an AI specialized in extracting structured pharmaceutical information from OCR text. The input may contain English or French.

-- INSTRUCTIONS --
{{prompt:pharma-classification-instructions}}
END
)

USER_PROMPT=$(cat <<-END
{{raw_text}}
END
)

OUTPUT_SCHEMA='{"delimiter":"|","has_header":true,"columns":{"pn":{"field":"productName","type":"string"},"up":{"field":"unitPrice","type":"number"},"cur":{"field":"currency","type":"string"},"dp":{"field":"discountPercent","type":"number"},"qty":{"field":"quantity","type":"number"},"pq":{"field":"promoQuantity","type":"number"},"fq":{"field":"freeQuantity","type":"number"},"mfr":{"field":"manufacturer","type":"string"},"exp":{"field":"expiryDate","type":"string"}}}'

PAYLOAD=$(jq -n \
  --arg name "Pharma Catalog Classifier" \
  --arg slug "pharma-catalog-classifier" \
  --arg description "Extracts structured pharmaceutical product data from OCR text. Processes as PSV for accuracy, returns JSON." \
  --arg system_prompt "$SYSTEM_PROMPT" \
  --arg user_prompt "$USER_PROMPT" \
  --arg llm_format "psv" \
  --arg output_schema "$OUTPUT_SCHEMA" \
  --arg model "openai/gpt-4o-mini" \
  --arg provider "openrouter" \
  --argjson temperature 0.1 \
  '{
    name: $name,
    slug: $slug,
    description: $description,
    system_prompt: $system_prompt,
    user_prompt: $user_prompt,
    llm_format: $llm_format,
    output_schema: $output_schema,
    model: $model,
    provider: $provider,
    temperature: $temperature
  }')

curl -s -X POST "${BASE_URL}/v1/prompts" \
  -H "Authorization: Bearer ${API_KEY}" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD" | jq .
