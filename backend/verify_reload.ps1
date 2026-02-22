try {
    $base = "http://localhost:8000/api/v1/sales"
    Write-Host "Checking /ping-new..."
    try {
        $ping = Invoke-RestMethod -Uri "$base/ping-new"
        Write-Host "Ping response: $($ping.message)"
    } catch {
        Write-Host "Ping failed: $_"
    }

    Write-Host "Checking /top-products..."
    try {
        $products = Invoke-RestMethod -Uri "$base/analytics/top-products?top_n=1"
        $top = $products[0]
        Write-Host "Verify SKU: '$($top.product_sku)'"
    } catch {
        Write-Host "Top-products failed: $_"
    }
}
catch {
    Write-Host "Error: $_"
}
