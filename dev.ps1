$env:PYTHONIOENCODING="utf-8"
$uv = Get-Command uv -ErrorAction Stop
& $uv.Source run --project ".\backend" python ".\dev.py" $args
