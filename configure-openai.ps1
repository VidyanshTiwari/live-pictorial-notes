$ErrorActionPreference = 'Stop'
$key = Read-Host 'Paste your OpenAI API key (input is hidden)' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($key)
try {
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    if ([string]::IsNullOrWhiteSpace($plain)) { throw 'No key entered.' }
    $destination = Join-Path $PSScriptRoot '.env'
    if (Test-Path -LiteralPath $destination) {
        $answer = Read-Host 'Replace the existing local API configuration? Type YES to replace'
        if ($answer -ne 'YES') { Write-Host 'Configuration unchanged.'; exit }
    }
    [IO.File]::WriteAllText($destination, "OPENAI_API_KEY=$plain", [Text.UTF8Encoding]::new($false))
    Write-Host 'Configuration saved. Restart the website to use the key.'
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    $plain = $null
    $key.Dispose()
}
