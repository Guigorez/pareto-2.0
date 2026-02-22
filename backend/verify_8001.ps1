try {
    $base = "http://localhost:8001/api/v1/sales"
    Write-Host "Checking /ping-new on port 8001..."
    $ping = Invoke-RestMethod -Uri "$base/ping-new"
    Write-Host "Ping response: $($ping.message)"

    Write-Host "Checking /top-products..."
    $products = Invoke-RestMethod -Uri "$base/analytics/top-products?top_n=1"
    $top = $products[0]
    Write-Host "Verify SKU: '$($top.product_sku)'"
    
    if (-not $top.product_sku) {
        Write-Host "SKU IS STILL NULL!"
        exit
    }
    
    $sku = $top.product_sku
    Write-Host "Checking channels for SKU '$sku'..."
    $channels = Invoke-RestMethod -Uri "$base/analytics/product/$sku/channels"
    $channels | Format-Table -AutoSize
}
catch {
    Write-Host "Error: $_"
}
