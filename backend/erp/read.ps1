# Reads daily totals from the ERP (SQL Server) and prints them as JSON. Only SELECT, nothing is ever changed.
# It uses what Windows already has, so no package is needed. The login comes from backend/.env, through sync.js.
param([string]$Database, [string]$From, [string]$To)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$b = New-Object System.Data.SqlClient.SqlConnectionStringBuilder
$b['Data Source'] = $env:ERP_SERVER; $b['User ID'] = $env:ERP_USER; $b['Password'] = $env:ERP_PASSWORD
$b['Initial Catalog'] = $Database; $b['Connect Timeout'] = 15; $b['ApplicationIntent'] = 'ReadOnly'; $b['Application Name'] = 'Score dashboard (read only)'
$c = New-Object System.Data.SqlClient.SqlConnection $b.ConnectionString

function Read-Table([string]$Sql) {
  $m = $c.CreateCommand(); $m.CommandTimeout = 120
  $m.CommandText = "set transaction isolation level read uncommitted; $Sql" # never makes the people in the ERP wait
  [void]$m.Parameters.Add('@from', [System.Data.SqlDbType]::Date); $m.Parameters['@from'].Value = [datetime]::ParseExact($From, 'yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture)
  [void]$m.Parameters.Add('@to', [System.Data.SqlDbType]::Date); $m.Parameters['@to'].Value = [datetime]::ParseExact($To, 'yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture)
  $r = $m.ExecuteReader(); $rows = New-Object System.Collections.ArrayList
  while ($r.Read()) { $v = New-Object object[] $r.FieldCount; [void]$r.GetValues($v); for ($i = 0; $i -lt $v.Length; $i++) { if ($v[$i] -is [DBNull]) { $v[$i] = $null } }; [void]$rows.Add($v) }
  $r.Close(); return , $rows.ToArray()
}
try {
  $c.Open()
  # Only entries of a lot. The entries without one hold the total of a whole day again and would count everything twice.
  $production = Read-Table @'
select convert(char(10), d.VoucherDate, 23), ltrim(rtrim(p.ProcessName)), p.SequenceNo, ltrim(rtrim(m.MasterName)),
  sum(case when d.IssueType = 'FRESH' then d.Meter else 0 end), sum(case when d.IssueType = 'FRESH' then 0 else d.Meter end), sum(d.Taka), count(*)
from TRN_DailyProduction d left join MST_Process p on p.Process_ID = d.Process_ID left join MST_Master m on m.Master_ID = d.Master_ID
where d.VoucherDate between @from and @to and d.IsProductionEntry = 1
group by d.VoucherDate, p.ProcessName, p.SequenceNo, m.MasterName
'@
  # OrgMeter is what came in. Meter is what is left of it and gets smaller every day.
  $inward = Read-Table @'
select convert(char(10), d.VoucherDate, 23), ltrim(rtrim(m.MasterName)), ltrim(rtrim(d.InwardType)), sum(d.OrgMeter), sum(d.OrgTaka), count(*)
from TRN_LotInward d left join MST_Master m on m.Master_ID = d.Master_ID
where d.VoucherDate between @from and @to
group by d.VoucherDate, m.MasterName, d.InwardType
'@
  ConvertTo-Json -Compress -Depth 4 -InputObject @{ production = $production; inward = $inward }
} catch {
  $e = $_.Exception; while ($e.InnerException) { $e = $e.InnerException }
  [Console]::Error.WriteLine($e.Message); exit 1
} finally { $c.Close() }
