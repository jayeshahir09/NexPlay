# Generates a cryptographically strong random JWT_SECRET for Render / production.
# Copy the printed value directly into Render -> Environment -> JWT_SECRET.
# Never commit this secret to Git.

$bytes = New-Object byte[] 48
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$secret = [BitConverter]::ToString($bytes).Replace("-", "").ToLower()

Write-Host "Generated 96-character (384-bit) JWT_SECRET:" -ForegroundColor Green
Write-Host $secret
