# Register the pharma-catalog-classifier prompt template in the AI Gateway.
# Run this once after setting up the AI Gateway service.
#
# Usage:
#   $env:AI_SERVICE_URL="http://localhost:8001"; $env:AI_API_KEY="xai_test_master_key_12345"; .\scripts\register-prompt.ps1

$baseUrl = $env:AI_SERVICE_URL ?? "http://localhost:8001"
$apiKey = $env:AI_API_KEY ?? "xai_test_master_key_12345"

$systemPrompt = @"
You are an AI specialized in extracting structured pharmaceutical information from OCR text. The input may contain English or French.

-- INSTRUCTIONS --
{{prompt:pharma-classification-instructions}}
"@

$userPrompt = @"
{{raw_text}}
"@

$body = @{
  name          = "Pharma Catalog Classifier"
  slug          = "pharma-catalog-classifier"
  description   = "Extracts structured pharmaceutical product data from OCR text. Processes as PSV for accuracy, returns JSON."
  system_prompt = $systemPrompt
  user_prompt   = $userPrompt
  llm_format    = "psv"
  output_schema = @{
    delimiter  = "|"
    has_header = $true
    columns    = @{
      pn  = @{ field = "productName";      type = "string" }
      up  = @{ field = "unitPrice";        type = "number" }
      cur = @{ field = "currency";         type = "string" }
      dp  = @{ field = "discountPercent";  type = "number" }
      qty = @{ field = "quantity";         type = "number" }
      pq  = @{ field = "promoQuantity";    type = "number" }
      fq  = @{ field = "freeQuantity";     type = "number" }
      mfr = @{ field = "manufacturer";     type = "string" }
      exp = @{ field = "expiryDate";       type = "string" }
    }
  } | ConvertTo-Json -Depth 5 -Compress
  model         = "openai/gpt-4o-mini"
  provider      = "openrouter"
  temperature   = 0.1
} | ConvertTo-Json -Depth 10

Write-Host "Registering prompt template at ${baseUrl}/v1/prompts ..."
$response = Invoke-RestMethod -Uri "${baseUrl}/v1/prompts" `
  -Method Post `
  -Headers @{
    "Authorization" = "Bearer $apiKey"
    "Content-Type"  = "application/json"
  } `
  -Body $body

Write-Host "Registered:" ($response | ConvertTo-Json -Depth 10)
