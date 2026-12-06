# Build the Word guide from huong-dan.txt using Word COM.
# Usage: powershell -ExecutionPolicy Bypass -File build-docx.ps1 -Out "<path.docx>"
param([Parameter(Mandatory=$true)][string]$Out)
$ErrorActionPreference = 'Stop'
trap { Write-Host ('ERR line ' + $_.InvocationInfo.ScriptLineNumber + ': ' + $_.InvocationInfo.Line.Trim() + ' => ' + $_.Exception.Message); break }
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$imgDir = Join-Path (Split-Path -Parent $here) 'docs-images'
$lines = [IO.File]::ReadAllLines((Join-Path $here 'huong-dan.txt'), [Text.Encoding]::UTF8)

$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Add()
try {
  $cm = { param($v) $word.CentimetersToPoints($v) }
  $ps = $doc.PageSetup
  $ps.PaperSize = 7  # A4
  $ps.TopMargin = & $cm 2.2; $ps.BottomMargin = & $cm 2.2; $ps.LeftMargin = & $cm 2.5; $ps.RightMargin = & $cm 2.0

  $st = $doc.Styles
  $sNormal = $st.Item(-1); $sH1 = $st.Item(-2); $sH2 = $st.Item(-3); $sTitle = $st.Item(-63); $sSub = $st.Item(-75); $sBullet = $st.Item(-49); $sCap = $st.Item(-35)
  $sNormal.Font.Name = 'Times New Roman'; $sNormal.Font.Size = 12
  $sNormal.ParagraphFormat.SpaceBefore = 0; $sNormal.ParagraphFormat.SpaceAfter = 6
  $sNormal.ParagraphFormat.LineSpacingRule = 5; $sNormal.ParagraphFormat.LineSpacing = 13.8  # multiple 1.15
  $sNormal.ParagraphFormat.Alignment = 3  # justify
  function Set-H($s, [single]$size, [single]$before, [single]$after) {
    $s.Font.Name = 'Times New Roman'
    $s.Font.Size = $size
    $s.Font.Bold = -1
    $s.Font.Color = 0x6B3A1F
    $s.ParagraphFormat.SpaceBefore = $before; $s.ParagraphFormat.SpaceAfter = $after; $s.ParagraphFormat.KeepWithNext = -1; $s.ParagraphFormat.Alignment = 0
  }
  Set-H $sH1 16 18 8; Set-H $sH2 13.5 12 6
  $sH1.ParagraphFormat.PageBreakBefore = -1
  $sTitle.Font.Name = 'Times New Roman'; $sTitle.Font.Size = 24; $sTitle.Font.Bold = -1; $sTitle.Font.Color = 0x6B3A1F; $sTitle.ParagraphFormat.Alignment = 1; $sTitle.ParagraphFormat.SpaceBefore = 150; $sTitle.ParagraphFormat.SpaceAfter = 24
  $sSub.Font.Name = 'Times New Roman'; $sSub.Font.Size = 13; $sSub.Font.Italic = 0; $sSub.Font.Color = 0x404040; $sSub.ParagraphFormat.Alignment = 1; $sSub.ParagraphFormat.SpaceAfter = 12
  $sBullet.Font.Name = 'Times New Roman'; $sBullet.Font.Size = 12; $sBullet.ParagraphFormat.SpaceAfter = 3
  $sCap.Font.Name = 'Times New Roman'; $sCap.Font.Size = 10.5; $sCap.Font.Italic = -1; $sCap.Font.Bold = 0; $sCap.Font.Color = 0x000000; $sCap.ParagraphFormat.Alignment = 1; $sCap.ParagraphFormat.SpaceAfter = 12

  $script:pendingBreak = $false
  function Add-Block([string]$text, $style) {
    $r = $doc.Content; $r.Collapse(0)
    $r.InsertAfter($text)
    $r.Style = $style
    $r.ParagraphFormat.Reset(); $r.Font.Reset()
    if ($script:pendingBreak) { $r.ParagraphFormat.PageBreakBefore = -1; $script:pendingBreak = $false }
    $r.InsertParagraphAfter()
    return $r.Paragraphs.Item(1).Range
  }
  function Add-Table($rows) {
    $nr = $rows.Count; $nc = ($rows | ForEach-Object { $_.Count } | Measure-Object -Maximum).Maximum
    $r = $doc.Content; $r.Collapse(0); $r.Style = $sNormal
    $t = $doc.Tables.Add($r, $nr, $nc)
    $t.Borders.Enable = -1
    $t.Range.Font.Size = 10.5
    $t.Range.ParagraphFormat.Alignment = 0; $t.Range.ParagraphFormat.SpaceAfter = 0; $t.Range.ParagraphFormat.LineSpacingRule = 0
    for ($i = 0; $i -lt $nr; $i++) { for ($j = 0; $j -lt $rows[$i].Count; $j++) { $t.Cell($i + 1, $j + 1).Range.Text = $rows[$i][$j] } }
    $hr = $t.Rows.Item(1); $hr.Range.Font.Bold = -1; $hr.Shading.BackgroundPatternColor = 0xF2E6D9; $hr.HeadingFormat = -1
    $t.TopPadding = 2; $t.BottomPadding = 2
    $t.AutoFitBehavior(1); $t.AutoFitBehavior(2)
    $doc.Content.InsertParagraphAfter()
  }
  function Add-Image([string]$file, [string]$caption) {
    $r = $doc.Content; $r.Collapse(0); $r.Style = $sNormal
    $pic = $doc.InlineShapes.AddPicture((Join-Path $imgDir $file), $false, $true, $r)
    $pic.LockAspectRatio = -1
    $maxW = & $cm 15.5; if ($pic.Width -gt $maxW) { $pic.Width = $maxW }
    $maxH = & $cm 11; if ($pic.Height -gt $maxH) { $pic.Height = $maxH }
    $p = $pic.Range.Paragraphs.Item(1); $p.Alignment = 1; $p.KeepWithNext = -1; $p.SpaceAfter = 4
    $doc.Content.InsertParagraphAfter()
    [void](Add-Block $caption $sCap)
  }

  $tbl = $null
  foreach ($raw in $lines) {
    $line = $raw.TrimEnd()
    if ($line.StartsWith('|')) { if (-not $tbl) { $tbl = New-Object System.Collections.ArrayList }; [void]$tbl.Add(@($line.Substring(1).Split('|'))); continue }
    if ($tbl) { Add-Table $tbl; $tbl = $null }
    if ($line -eq '') { continue }
    if ($line.StartsWith('@title ')) { [void](Add-Block $line.Substring(7) $sTitle) }
    elseif ($line.StartsWith('@subtitle ')) { [void](Add-Block $line.Substring(10) $sSub) }
    elseif ($line -eq '@pagebreak') { $script:pendingBreak = $true }
    elseif ($line -eq '@toc') {
      $h = Add-Block 'MỤC LỤC' $sNormal; $h.Font.Bold = -1; $h.Font.Size = 16; $h.ParagraphFormat.Alignment = 1; $h.ParagraphFormat.SpaceAfter = 12
      $r = $doc.Content; $r.Collapse(0); $r.Style = $sNormal
      [void]$doc.TablesOfContents.Add($r, $true, 1, 2)
      $doc.Content.InsertParagraphAfter()
    }
    elseif ($line.StartsWith('# ')) { [void](Add-Block $line.Substring(2) $sH1) }
    elseif ($line.StartsWith('## ')) { [void](Add-Block $line.Substring(3) $sH2) }
    elseif ($line.StartsWith('- ')) { [void](Add-Block $line.Substring(2) $sBullet) }
    elseif ($line -match '^\d+\. ') { $p = Add-Block $line $sNormal; $p.ParagraphFormat.LeftIndent = & $cm 0.9; $p.ParagraphFormat.FirstLineIndent = -(& $cm 0.6); $p.ParagraphFormat.SpaceAfter = 3 }
    elseif ($line.StartsWith('> ')) {
      $p = Add-Block $line.Substring(2) $sNormal
      $p.ParagraphFormat.Shading.BackgroundPatternColor = 0xFBEFE3
      $b = $p.ParagraphFormat.Borders.Item(-2); $b.LineStyle = 1; $b.LineWidth = 18; $b.Color = 0xB0601F
      $p.ParagraphFormat.LeftIndent = & $cm 0.2; $p.ParagraphFormat.RightIndent = & $cm 0.2; $p.ParagraphFormat.SpaceBefore = 4; $p.ParagraphFormat.SpaceAfter = 8
    }
    elseif ($line.StartsWith('@eq ')) { $p = Add-Block $line.Substring(4) $sNormal; $p.ParagraphFormat.Alignment = 1; $p.Font.Name = 'Cambria Math'; $p.Font.Size = 12.5; $p.ParagraphFormat.SpaceBefore = 4; $p.ParagraphFormat.SpaceAfter = 8 }
    elseif ($line.StartsWith('@code ')) {
      $p = Add-Block $line.Substring(6) $sNormal
      $p.Font.Size = 11; $p.ParagraphFormat.Shading.BackgroundPatternColor = 0xF5F5F5
      $p.ParagraphFormat.LeftIndent = & $cm 0.4; $p.ParagraphFormat.RightIndent = & $cm 0.4; $p.ParagraphFormat.SpaceAfter = 6
      $b = $p.ParagraphFormat.Borders.Item(-2); $b.LineStyle = 1; $b.LineWidth = 12; $b.Color = 0x999999
    }
    elseif ($line.StartsWith('!img ')) { $parts = $line.Substring(5).Split('|', 2); Add-Image $parts[0] $parts[1] }
    else { [void](Add-Block $line $sNormal) }
  }
  if ($tbl) { Add-Table $tbl }

  # page numbers in footer, header text
  $sec = $doc.Sections.Item(1)
  [void]$sec.Footers.Item(1).PageNumbers.Add(1, $false)
  $hdr = $sec.Headers.Item(1).Range; $hdr.Text = 'ShapeField — Hướng dẫn nghiên cứu với phương pháp hàm dạng thực nghiệm'
  $hdr.Font.Size = 9; $hdr.Font.Italic = -1; $hdr.Font.Color = 0x808080; $hdr.ParagraphFormat.Alignment = 2
  $sec.PageSetup.DifferentFirstPageHeaderFooter = -1

  $doc.TablesOfContents.Item(1).Update()
  $doc.SaveAs2($Out, 16)
  $pdf = [IO.Path]::ChangeExtension($Out, '.pdf')
  $doc.SaveAs2($pdf, 17)
  "Pages: " + $doc.ComputeStatistics(2)
} finally {
  $doc.Close($false); $word.Quit()
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($word)
}
