param([string]$OutputPath)
$ErrorActionPreference = 'Stop'
$qaDirectory = $PSScriptRoot
$projectDirectory = Split-Path -Parent $qaDirectory
$sourcePath = Join-Path $projectDirectory 'docs/member5/slides.json'
if (-not $OutputPath) { $OutputPath = Join-Path $projectDirectory 'docs/member5/MEMBER5_PRESENTATION.pptx' }
$OutputPath = [IO.Path]::GetFullPath($OutputPath)
if (Test-Path -LiteralPath $OutputPath) { throw 'Output already exists. Choose a new -OutputPath.' }
if (-not [Type]::GetTypeFromProgID('PowerPoint.Application')) {
    throw 'Microsoft PowerPoint desktop is required. Use PRESENTATION.md and presentation.html on hosts without PowerPoint.'
}
$deckData = Get-Content -Raw -Encoding UTF8 -LiteralPath $sourcePath | ConvertFrom-Json
$application = $null
$presentation = $null
try {
    $application = New-Object -ComObject PowerPoint.Application
    # Add with no visible document window. No interactive prompts are required.
    $presentation = $application.Presentations.Add(0)
    $presentation.PageSetup.SlideWidth = 960
    $presentation.PageSetup.SlideHeight = 540
    function Add-Text($slide, $name, $text, $left, $top, $width, $height, $size, $color) {
        $shape = $slide.Shapes.AddTextbox(1, $left, $top, $width, $height)
        $shape.Name = $name
        $shape.TextFrame.TextRange.Text = $text
        $shape.TextFrame.TextRange.Font.Name = 'Arial'
        $shape.TextFrame.TextRange.Font.Size = $size
        $shape.TextFrame.TextRange.Font.Color.RGB = $color
        $shape.TextFrame.WordWrap = -1
        return $shape
    }
    $navy = 4606738
    $muted = 7957599
    for ($index = 0; $index -lt $deckData.slides.Count; $index++) {
        $data = $deckData.slides[$index]
        $slide = $presentation.Slides.Add($index + 1, 12)
        $slide.FollowMasterBackground = 0
        $slide.Background.Fill.ForeColor.RGB = 16777215
        $titleTop = 35
        $titleSize = 32
        if ($index -eq 0) { $titleTop = 130; $titleSize = 44 }
        $null = Add-Text $slide 'Title' $data.title 48 $titleTop 864 65 $titleSize $navy
        $bodyTop = 115
        if ($index -eq 0) {
            $null = Add-Text $slide 'Subtitle' $data.subtitle 48 205 864 45 26 $navy
            $bodyTop = 275
        }
        if ($data.diagram) {
            for ($j = 0; $j -lt 4; $j++) {
                $left = 48 + ($j % 2) * 500
                $top = 120 + [Math]::Floor($j / 2) * 135
                $box = $slide.Shapes.AddShape(1, $left, $top, 360, 65)
                $box.Fill.ForeColor.RGB = 15987699
                $box.Line.ForeColor.RGB = $navy
                $box.TextFrame.TextRange.Text = $data.diagram[$j]
                $box.TextFrame.TextRange.Font.Name = 'Arial'
                $box.TextFrame.TextRange.Font.Size = 20
                $box.TextFrame.TextRange.Font.Color.RGB = $navy
            }
            # Horizontal interactions and explicit read-only projection path.
            foreach ($link in @(@(408,152,548,152), @(228,185,228,255), @(408,287,548,287), @(478,287,478,152))) {
                $line = $slide.Shapes.AddLine($link[0],$link[1],$link[2],$link[3])
                $line.Line.EndArrowheadStyle = 3
            }
            $bodyTop = 345
        }
        if ($data.table) {
            $rowCount = $data.table.rows.Count + 1
            $columnCount = $data.table.headers.Count
            $tableHeight = [Math]::Min(300, $rowCount * 41)
            $shape = $slide.Shapes.AddTable($rowCount, $columnCount, 48, 112, 864, $tableHeight)
            for ($r = 1; $r -le $rowCount; $r++) {
                for ($col = 1; $col -le $columnCount; $col++) {
                    $cell = $shape.Table.Cell($r, $col).Shape
                    if ($r -eq 1) { $value = $data.table.headers[$col - 1] } else { $value = $data.table.rows[$r - 2][$col - 1] }
                    $cell.TextFrame.TextRange.Text = [string]$value
                    $cell.TextFrame.TextRange.Font.Name = 'Arial'
                    $cell.TextFrame.TextRange.Font.Size = 18
                    $cell.TextFrame.TextRange.Font.Color.RGB = $navy
                    if ($r -eq 1) { $cell.TextFrame.TextRange.Font.Bold = -1 }
                }
            }
            $bodyTop = 125 + $tableHeight
        }
        if ($data.lines) {
            $fontSize = 22
            if ($data.table) { $fontSize = 18 }
            $shape = Add-Text $slide 'Body' ($data.lines -join "`r") 48 $bodyTop 864 (490 - $bodyTop) $fontSize $navy
            $shape.TextFrame.TextRange.ParagraphFormat.SpaceAfter = 16
            $shape.TextFrame.TextRange.ParagraphFormat.Bullet.Visible = -1
        }
        $footer = $deckData.date
        if ($index -gt 0) { $footer = ($data.sources -join ', ') + '    ' + ($index + 1) }
        $null = Add-Text $slide 'Source' $footer 48 505 864 28 9 $muted
        $notes = "Notes`r" + ($data.notes -join "`r") + "`r`r`rSources`r" + ($data.sources -join "`r")
        $slide.NotesPage.Shapes.Placeholders(2).TextFrame.TextRange.Text = $notes
    }
    $presentation.SaveAs($OutputPath, 24)
    Write-Output "Saved $OutputPath"
} finally {
    if ($presentation) { $presentation.Close(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($presentation) }
    if ($application) { $application.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($application) }
}
