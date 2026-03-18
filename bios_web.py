#!/usr/bin/env python3
"""
Lightweight Standalone Web Monitor for Pareto 2.0.
Provides a retro CRT-themed HTML interface relying only on standard library (http.server).
Serves a single page and a JSON health endpoint without external dependencies like Next.js or FastAPI.
"""

import http.server
import json
import os
import socketserver
import time
from urllib.parse import urlparse
import bios

PORT = 9000

HTML_CONTENT = """<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>PARETO 2.0 - SYSTEM BIOS</title>
    <style>
        body {
            background-color: #000;
            color: #33ff33; /* Retro CRT Green */
            font-family: 'Courier New', Courier, monospace;
            padding: 2rem;
            margin: 0;
            overflow: hidden;
            text-shadow: 0px 0px 4px #33ff33;
        }

        /* Scanline effect */
        body::before {
            content: " ";
            display: block;
            position: absolute;
            top: 0;
            left: 0;
            bottom: 0;
            right: 0;
            background: linear-gradient(rgba(18, 16, 16, 0) 50%, rgba(0, 0, 0, 0.25) 50%), linear-gradient(90deg, rgba(255, 0, 0, 0.06), rgba(0, 255, 0, 0.02), rgba(0, 0, 255, 0.06));
            z-index: 2;
            background-size: 100% 2px, 3px 100%;
            pointer-events: none;
        }

        .container {
            max-width: 900px;
            margin: 0 auto;
            border: 2px solid #33ff33;
            padding: 1rem;
            position: relative;
            z-index: 10;
            background-color: rgba(0,20,0,0.8);
        }

        h1 {
            text-align: center;
            border-bottom: 2px dashed #33ff33;
            padding-bottom: 10px;
            margin-top: 0;
        }

        .panel-container {
            display: flex;
            justify-content: space-between;
            gap: 20px;
            margin-top: 20px;
        }

        .panel {
            flex: 1;
            border: 1px solid #11aa11;
            padding: 15px;
        }

        .panel-title {
            font-weight: bold;
            text-decoration: underline;
            margin-bottom: 10px;
            display: block;
        }

        table {
            width: 100%;
            border-collapse: collapse;
        }

        td, th {
            padding: 5px;
            text-align: left;
            border-bottom: 1px dotted #11aa11;
        }

        .status-ok { color: #33ff33; font-weight: bold; }
        .status-down { color: #ff3333; font-weight: bold; animation: blink 1s infinite; }

        @keyframes blink {
            0% { opacity: 1; }
            50% { opacity: 0; }
            100% { opacity: 1; }
        }

        .footer {
            margin-top: 20px;
            text-align: center;
            font-size: 0.8rem;
            opacity: 0.7;
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>PARETO 2.0 BIOS - WEB MONITOR</h1>

        <div class="panel-container">
            <div class="panel">
                <span class="panel-title">SYSTEM HEALTH</span>
                <table>
                    <tbody id="health-body">
                        <tr><td>Loading OS...</td></tr>
                    </tbody>
                </table>
            </div>

            <div class="panel">
                <span class="panel-title">SERVICES STATUS</span>
                <table>
                    <thead>
                        <tr>
                            <th>SERVICE</th>
                            <th>PORT</th>
                            <th>STATUS</th>
                        </tr>
                    </thead>
                    <tbody id="services-body">
                        <tr><td colspan="3">Scanning ports...</td></tr>
                    </tbody>
                </table>
            </div>
        </div>

        <div class="panel-container" style="margin-top: 10px;">
            <div class="panel" style="flex: 1;">
                <span class="panel-title">RECENT API LOGS (TAILING)</span>
                <pre id="logs-body" style="white-space: pre-wrap; margin: 0; font-size: 0.85em; opacity: 0.9;">Loading logs...</pre>
            </div>
        </div>

        <div class="footer">
            Auto-refreshing every 2s | <span id="last-update"></span>
        </div>
    </div>

    <script>
        async function fetchHealth() {
            try {
                const response = await fetch('/api/health');
                const data = await response.json();

                // Update Health Panel
                const hBody = document.getElementById('health-body');
                hBody.innerHTML = `
                    <tr><td>OS:</td><td style="text-align:right">${data.health.os} ${data.health.release}</td></tr>
                    <tr><td>Python:</td><td style="text-align:right">${data.health.python}</td></tr>
                    <tr><td>CPU Load:</td><td style="text-align:right">${data.health.load}</td></tr>
                    <tr><td>Memory:</td><td style="text-align:right">${data.health.memory}</td></tr>
                    <tr><td>Disk (Root):</td><td style="text-align:right">${data.health.disk || "N/A"}</td></tr>
                `;

                // Update Services Panel
                const sBody = document.getElementById('services-body');
                sBody.innerHTML = '';
                for (const [name, info] of Object.entries(data.services)) {
                    const statusClass = info.up ? 'status-ok' : 'status-down';
                    const statusText = info.up ? '[ OK ]' : '[FAIL]';
                    sBody.innerHTML += `
                        <tr>
                            <td>${name}</td>
                            <td>${info.port}</td>
                            <td class="${statusClass}">${statusText}</td>
                        </tr>
                    `;
                }

                // Add Env check
                sBody.innerHTML += `<tr><td colspan="3"><br/><b>--- Env Check ---</b></td></tr>`;
                for (const [desc, statusHtml] of Object.entries(data.env_status)) {
                    // Extract text content from rich tag (e.g. "[bold green]OK (hint)[/bold green]" -> "OK (hint)")
                    let rawStatus = statusHtml.replace(/\\[[^\\]]+\\]/g, '');
                    let cssClass = rawStatus.includes('MISSING') ? 'status-down' : 'status-ok';
                    sBody.innerHTML += `
                        <tr>
                            <td>Env: ${desc}</td>
                            <td>-</td>
                            <td class="${cssClass}">${rawStatus}</td>
                        </tr>
                    `;
                }

                // Update Logs Panel
                let logText = data.logs;
                // Strip rich tags for HTML display
                logText = logText.replace(/\\[[^\\]]+\\]/g, '');
                document.getElementById('logs-body').innerText = logText;

                document.getElementById('last-update').innerText = "Last check: " + new Date().toLocaleTimeString();

            } catch (err) {
                console.error("Failed to fetch health:", err);
                document.getElementById('services-body').innerHTML = `<tr><td colspan="3" class="status-down">CONNECTION LOST TO MONITORING SERVER</td></tr>`;
            }
        }

        // Initial fetch and interval
        fetchHealth();
        setInterval(fetchHealth, 2000);
    </script>
</body>
</html>
"""

class BIOSRequestHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        parsed_path = urlparse(self.path)

        if parsed_path.path == "/":
            self.send_response(200)
            self.send_header("Content-type", "text/html")
            self.end_headers()
            self.wfile.write(HTML_CONTENT.encode("utf-8"))
            return

        elif parsed_path.path == "/api/health":
            self.send_response(200)
            self.send_header("Content-type", "application/json")
            self.end_headers()

            # Gather data
            health_data = bios.get_system_health()
            env_status = bios.check_env_health()
            services_data = {}
            for name, port in bios.SERVICES.items():
                services_data[name] = {
                    "port": port,
                    "up": bios.is_port_in_use(port)
                }

            payload = {
                "health": health_data,
                "services": services_data,
                "env_status": env_status,
                "logs": bios.get_recent_logs(),
                "timestamp": time.time()
            }
            self.wfile.write(json.dumps(payload).encode("utf-8"))
            return

        # 404
        self.send_response(404)
        self.end_headers()


def run():
    # Reuse address to prevent address already in use error
    socketserver.TCPServer.allow_reuse_address = True

    with socketserver.TCPServer(("", PORT), BIOSRequestHandler) as httpd:
        print(f"Retro Web BIOS Monitor starting on http://localhost:{PORT}")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down Web BIOS...")


if __name__ == "__main__":
    run()
