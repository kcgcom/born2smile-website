<#
.SYNOPSIS
서울본치과 경량 콘텐츠 커버리지 감사 정기 실행 및 Windows 작업 스케줄러 등록 스크립트.

.EXAMPLE
# 즉시 1회 실행 (리포트만 생성, 최신 블로그 스냅샷 갱신 포함)
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/run-coverage-audit-scheduled.ps1

.EXAMPLE
# 월 1회(매월 1일 오전 08:30) Windows 작업 스케줄러에 자동 등록
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/run-coverage-audit-scheduled.ps1 -Register -Schedule Monthly

.EXAMPLE
# 주 1회(매주 월요일 오전 08:30) + 공식 사이트 작업함 승인 대기 제안 포함 등록
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/run-coverage-audit-scheduled.ps1 -Register -Schedule Weekly -Propose -BaseUrl https://www.born2smile.co.kr

.EXAMPLE
# 등록된 스케줄러 작업 제거
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/run-coverage-audit-scheduled.ps1 -Unregister
#>
[CmdletBinding()]
param(
  [switch]$Register,
  [switch]$Unregister,
  [ValidateSet("Monthly", "Weekly")]
  [string]$Schedule = "Monthly",
  [string]$RunAt = "08:30",
  [string]$TaskName = "Born2smile Content Coverage Audit",
  [string]$Model = "gemini-2.5-flash",
  [string]$BaseUrl = "https://www.born2smile.co.kr",
  [switch]$Propose,
  [int]$MaxProposals = 5,
  [switch]$SkipSnapshotRefresh,
  [switch]$SkipDemand
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$ScriptPath = (Resolve-Path $PSCommandPath).Path
$AuditDir = Join-Path $RepoRoot ".tmp\coverage-audit"
$LogPath = Join-Path $AuditDir "scheduler.log"

function Write-AuditLog {
  param([string]$Message)
  if (-not (Test-Path $AuditDir)) {
    New-Item -ItemType Directory -Path $AuditDir -Force | Out-Null
  }
  $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
  Add-Content -Path $LogPath -Value "[$timestamp] $Message" -Encoding UTF8
}

if ($Unregister) {
  $existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  if ($null -eq $existing) {
    Write-Output "등록된 작업이 없습니다: $TaskName"
    exit 0
  }
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  Write-Output "스케줄러 작업을 제거했습니다: $TaskName"
  exit 0
}

if ($Register) {
  $pwshExe = (Get-Command pwsh -ErrorAction SilentlyContinue)?.Source
  if (-not $pwshExe) {
    $pwshExe = (Get-Command powershell).Source
  }

  $argParts = @(
    "-NoProfile",
    "-NonInteractive",
    "-WindowStyle", "Hidden",
    "-ExecutionPolicy", "Bypass",
    "-File", "`"$ScriptPath`"",
    "-Model", $Model,
    "-BaseUrl", $BaseUrl,
    "-MaxProposals", "$MaxProposals"
  )
  if ($Propose) { $argParts += "-Propose" }
  if ($SkipSnapshotRefresh) { $argParts += "-SkipSnapshotRefresh" }
  if ($SkipDemand) { $argParts += "-SkipDemand" }

  $action = New-ScheduledTaskAction -Execute $pwshExe -Argument ($argParts -join " ") -WorkingDirectory $RepoRoot
  $parsedTime = [datetime]::ParseExact($RunAt, "HH:mm", [System.Globalization.CultureInfo]::InvariantCulture)

  if ($Schedule -eq "Weekly") {
    $trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At $parsedTime
  } else {
    # 매월 1일 실행을 위해 CimInstance MSFT_TaskMonthlyTrigger 구성
    $triggerClass = Get-CimClass -Namespace Root/Microsoft/Windows/TaskScheduler -ClassName MSFT_TaskMonthlyTrigger
    $trigger = New-CimInstance -CimClass $triggerClass -ClientOnly
    $trigger.DaysOfMonth = 1
    $trigger.MonthsOfYear = 4095
    $trigger.StartBoundary = (Get-Date -Day 1 -Hour $parsedTime.Hour -Minute $parsedTime.Minute -Second 0).ToString("yyyy-MM-ddTHH:mm:ss")
    $trigger.Enabled = $true
  }

  $settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -DontStopIfGoingOnBatteries `
    -AllowStartIfOnBatteries `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 20) `
    -MultipleInstances IgnoreNew

  Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $action `
    -Trigger $trigger `
    -Settings $settings `
    -Description "서울본치과 경량 콘텐츠 커버리지 정기 감사 (리포트: .tmp/coverage-audit/latest.md)" `
    -Force | Out-Null

  Write-Output "스케줄러 작업을 등록했습니다: $TaskName ($Schedule, $RunAt, Propose=$Propose)"
  exit 0
}

Push-Location $RepoRoot
try {
  Write-AuditLog "커버리지 감사 시작 (model=$Model, baseUrl=$BaseUrl, propose=$Propose)"

  if (-not $SkipSnapshotRefresh) {
    Write-AuditLog "최신 블로그 스냅샷 갱신 시도 (bun run generate-blog-snapshot)"
    & bun run generate-blog-snapshot 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) {
      Write-AuditLog "경고: 블로그 스냅샷 갱신 실패(exit=$LASTEXITCODE). 기존 스냅샷으로 계속 진행합니다."
    } else {
      Write-AuditLog "블로그 스냅샷 갱신 완료"
    }
  }

  $cliArgs = @("agent:coverage", "--all", "--model", $Model, "--base-url", $BaseUrl)
  if ($SkipDemand) { $cliArgs += "--skip-demand" }
  if ($Propose) {
    $cliArgs += @("--propose", "--max-proposals", "$MaxProposals")
  }

  $output = & bun run @cliArgs 2>&1
  $exitCode = $LASTEXITCODE
  if ($exitCode -ne 0) {
    Write-AuditLog "실패(exit=$exitCode): $($output | Out-String)"
    exit $exitCode
  }

  $summaryLine = ($output | Select-Object -Last 1)
  Write-AuditLog "완료: $summaryLine"
  Write-Output $summaryLine
} finally {
  Pop-Location
}
