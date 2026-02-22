try {
    $base = "http://localhost:8000/api/v1/sales"
    Write-Host "Getting top 5 products..."
    $products = Invoke-RestMethod -Uri "$base/analytics/top-products?top_n=5"
    
    if ($products.Count -eq 0) {
        Write-Host "No products found."
        exit
    }
    
    Write-Host "Full JSON of first product:"
    $products[0] | ConvertTo-Json -Depth 5 | Write-Host

    foreach ($p in $products) {
        $sku = $p.product_sku
        $name = $p.product_name
        Write-Host "Product: $name | SKU: '$sku'"
        
        if ($sku) {
             Write-Host "Fetching channels for SKU '$sku'..."
             $channels = Invoke-RestMethod -Uri "$base/analytics/product/$sku/channels"
             $channels | Format-Table -AutoSize
             break 
        }
    }
}
catch {
    Write-Host "Error: $_"
}
