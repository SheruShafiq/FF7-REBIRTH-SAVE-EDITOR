# setup-qwen36-cline.ps1
# Assumes Ollama and Cline are already installed.

$ErrorActionPreference = "Stop"

$RemoteModel = "hf.co/HauhauCS/Qwen3.6-35B-A3B-Uncensored-HauhauCS-Aggressive:Q4_K_M"
$LocalModelName = "qwen36-35b-a3b-coder-q4km"
$SetupDir = "$env:USERPROFILE\local-ai\qwen36-35b-a3b"
$ModelfilePath = Join-Path $SetupDir "Modelfile"

function Test-Ollama {
    try {
        Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/version" -Method GET -TimeoutSec 2 | Out-Null
        return $true
    }
    catch {
        return $false
    }
}

if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) {
    throw "Ollama CLI not found in PATH. Open a new terminal or add Ollama to PATH."
}

if (-not (Test-Ollama)) {
    Write-Host "Ollama server not reachable. Starting ollama serve..."
    Start-Process "ollama" -ArgumentList "serve" -WindowStyle Hidden
    Start-Sleep -Seconds 4
}

if (-not (Test-Ollama)) {
    throw "Ollama still not reachable at http://127.0.0.1:11434"
}

Write-Host "Pulling model:"
Write-Host $RemoteModel
ollama pull $RemoteModel

New-Item -ItemType Directory -Force -Path $SetupDir | Out-Null

@"
FROM $RemoteModel

# Conservative for RTX 4090. Use 32768 only after testing.
PARAMETER num_ctx 16384

# Recommended coding/precise-task settings from the model card.
PARAMETER temperature 0.6
PARAMETER top_p 0.95
PARAMETER top_k 20
PARAMETER min_p 0
PARAMETER presence_penalty 0

# Keeps Cline loops from going wild.
PARAMETER num_predict 4096

SYSTEM """
You are a local coding agent running inside Cline in VS Code.
You are helping with real codebases, mostly TypeScript, React, Rails, JavaScript, and backend work.

Rules:
- Inspect existing files before editing.
- Make minimal, correct, testable changes.
- Prefer small diffs over rewrites.
- Explain risky assumptions briefly.
- Do not invent APIs, file names, packages, or commands.
- After edits, suggest the exact test/build command to run.
"""
"@ | Set-Content -Path $ModelfilePath -Encoding UTF8

Write-Host "Creating tuned local alias:"
Write-Host $LocalModelName
ollama create $LocalModelName -f $ModelfilePath

Write-Host ""
Write-Host "Testing OpenAI-compatible endpoint..."

$Body = @{
    model = $LocalModelName
    messages = @(
        @{
            role = "user"
            content = "Reply with exactly: ready for Cline"
        }
    )
    temperature = 0.1
    max_tokens = 32
} | ConvertTo-Json -Depth 8

$Response = Invoke-RestMethod `
    -Uri "http://127.0.0.1:11434/v1/chat/completions" `
    -Method POST `
    -ContentType "application/json" `
    -Body $Body `
    -TimeoutSec 180

Write-Host ""
Write-Host "Response:"
Write-Host $Response.choices[0].message.content -ForegroundColor Green

Write-Host ""
Write-Host "Use this in Cline:"
Write-Host "Provider: OpenAI Compatible"
Write-Host "Base URL: http://127.0.0.1:11434/v1"
Write-Host "API Key: ollama"
Write-Host "Model ID: $LocalModelName"
Write-Host "Use Compact Prompt: ON"
