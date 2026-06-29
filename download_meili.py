import urllib.request
import os

url = "https://github.com/meilisearch/meilisearch/releases/download/v1.8.2/meilisearch-windows-amd64.exe"
filename = "meilisearch.exe"

print(f"Downloading Meilisearch from {url}...")
if not os.path.exists(filename):
    urllib.request.urlretrieve(url, filename)
    print("Download complete!")
else:
    print("File already exists. Skipping download.")
