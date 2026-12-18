param([switch]$Diagnose)
$ErrorActionPreference = 'Stop'
try {
    Add-Type -Path (Join-Path $PSScriptRoot 'RcS300.cs')
    $result = [RcS300]::Read()
    if ($Diagnose -and $result -eq 'failure') { [Console]::Write('failure:' + [RcS300]::Stage) }
    else { [Console]::Write($result) }
} catch {
    [Console]::Write('failure')
    exit 1
}
