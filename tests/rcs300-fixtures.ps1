$ErrorActionPreference = 'Stop'
Add-Type -Path (Join-Path $PSScriptRoot '..\windows\RcS300.cs')
function Require-Failure([scriptblock]$action) {
    $failed = $false
    try { & $action | Out-Null } catch { $failed = $true }
    if (-not $failed) { throw 'Expected rejection' }
}
$id = [byte[]](1,2,3,4,5,6,7,8)
$poll = [byte[]](20,1,1,2,3,4,5,6,7,8,0,0,0,0,0,0,0,0,0,3)
$frame = [byte[]](29,7,1,2,3,4,5,6,7,8,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0x34,0x12,0,0,0)
if ([RcS300]::DecodeBalance($frame,$id) -ne 0x1234) { throw 'Invalid decoding' }
if (([RcS300]::PollIdentity($poll) -join ',') -ne ($id -join ',')) { throw 'Invalid identity' }
$wrongSystem = [byte[]]$poll.Clone(); $wrongSystem[19] = 4
Require-Failure { [RcS300]::PollIdentity($wrongSystem) }
Require-Failure { [RcS300]::PollIdentity([byte[]](1,2)) }
$wrongIdentity = [byte[]]$frame.Clone(); $wrongIdentity[2] = 9
Require-Failure { [RcS300]::DecodeBalance($wrongIdentity,$id) }
$badStatus = [byte[]]$frame.Clone(); $badStatus[10] = 1
Require-Failure { [RcS300]::DecodeBalance($badStatus,$id) }
$badCount = [byte[]]$frame.Clone(); $badCount[12] = 2
Require-Failure { [RcS300]::DecodeBalance($badCount,$id) }
Require-Failure { [RcS300]::DecodeBalance([byte[]](1,2),$id) }
$transport = [byte[]](@(0xc0,3,0,0x90,0,0x96,2,0,0,0x97,29) + $frame + @(0x90,0))
$decoded = [RcS300]::ParseExchange($transport)
if ([RcS300]::DecodeBalance($decoded,$id) -ne 0x1234) { throw 'Invalid transport payload' }
Require-Failure { [RcS300]::ParseExchange([byte[]](0x97,3,1,2,0x90,0)) }
Require-Failure { [RcS300]::ParseExchange([byte[]](0xc0,3,0,0x90,0,0x97,1,1,0x6a,0x80)) }
Require-Failure { [RcS300]::ParseExchange([byte[]](0xc0,3,1,0x90,0,0x97,1,1,0x90,0)) }
Require-Failure { [RcS300]::ParseExchange([byte[]](0xc0,3,0,0x90,0,0x96,2,1,0,0x97,1,1,0x90,0)) }
if ([RcS300]::ConnectionFailure([uint32]2148532236) -ne 'no_card') { throw 'No card classification' }
if ([RcS300]::ConnectionFailure([uint32]2148532329) -ne 'no_card') { throw 'Removed card classification' }
if ([RcS300]::ConnectionFailure([uint32]1) -ne 'failure') { throw 'Failure classification' }
function Block([int]$device, [int]$process, [int]$year, [int]$month, [int]$day, [int]$balance) {
    $packed = (($year - 2000) -shl 9) -bor ($month -shl 5) -bor $day
    [byte[]]($device, $process, 0, 0, ($packed -shr 8), ($packed -band 255), 1, 2, 3, 4, ($balance -band 255), ($balance -shr 8), 0, 0, 0, 0)
}
$empty = [byte[]]::new(16)
$fare = Block 0x16 0x01 2024 5 10 1000
$charge = Block 0x14 0x02 2024 5 9 2000
$purchase = Block 0xC7 0x46 2024 5 1 1500
$badDate = Block 0x16 0x01 2024 13 1 700
$feb30 = Block 0x16 0x01 2024 2 30 700
$unknown = Block 0x99 0x77 2023 12 31 300
$history = [RcS300]::DecodeHistory([byte[]]($fare + $charge + $purchase + $empty))
if (($history -join '|') -ne '20240510,fare,1000,-1000|20240509,charge,2000,500|20240501,purchase,1500,x') { throw 'Invalid history decoding' }
$mixed = [RcS300]::DecodeHistory([byte[]]($fare + $badDate + $feb30 + $unknown + $empty))
if (($mixed -join '|') -ne '20240510,fare,1000,x|20231231,other,300,x') { throw 'Invalid history filtering' }
if ([RcS300]::DecodeHistory([byte[]]($empty + $empty)).Length -ne 0) { throw 'Empty blocks must be excluded' }
Require-Failure { [RcS300]::DecodeHistory([byte[]](1,2,3)) }
$blocks = [byte[]]($fare + $charge + $purchase + $empty)
$historyFrame = [byte[]](@(77,7) + $id + @(0,0,4) + $blocks)
if ([RcS300]::DecodeBlocks($historyFrame,$id,4).Length -ne 64) { throw 'Invalid history frame' }
$otherId = [byte[]]$historyFrame.Clone(); $otherId[2] = 9
Require-Failure { [RcS300]::DecodeBlocks($otherId,$id,4) }
$wrongCount = [byte[]]$historyFrame.Clone(); $wrongCount[12] = 3
Require-Failure { [RcS300]::DecodeBlocks($wrongCount,$id,4) }
$failedStatus = [byte[]]$historyFrame.Clone(); $failedStatus[10] = 1
Require-Failure { [RcS300]::DecodeBlocks($failedStatus,$id,4) }
Require-Failure { [RcS300]::DecodeBlocks($historyFrame,$id,3) }
$command = [RcS300]::ReadHistoryCommand($id, 4, 4)
if (($command -join ',') -ne '22,6,1,2,3,4,5,6,7,8,1,15,9,4,128,4,128,5,128,6,128,7') { throw 'Invalid history command' }
Require-Failure { [RcS300]::ReadHistoryCommand($id, 18, 4) }
Require-Failure { [RcS300]::ReadHistoryCommand($id, 0, 5) }
Require-Failure { [RcS300]::ReadHistoryCommand($id, -1, 1) }
[Console]::Write('fixtures-ok')
