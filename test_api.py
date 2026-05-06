import urllib.request, urllib.error
import json

try:
    # Need to pass correct company auth.
    req = urllib.request.Request('http://localhost:8000/api/v1/ads/snapshots/daily', headers={'Content-Type': 'application/json'})
    resp = urllib.request.urlopen(req)
    print(resp.read().decode('utf-8'))
except urllib.error.HTTPError as e:
    print('ERROR:', e.code)
    print(e.read().decode('utf-8'))
