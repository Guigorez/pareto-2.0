$uv = Get-Command uv -ErrorAction Stop
& $uv.Source run --project ".\backend" python ".\deploy.py" $args
