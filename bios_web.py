#!/usr/bin/env python3
"""
Lightweight Standalone Web Monitor for Pareto 2.0.
Provides a modern, minimalist, high-tech dashboard relying only on standard library (http.server).
Serves a single page and a JSON health endpoint without external dependencies.
"""

import http.server
import json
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
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@300;400;700&display=swap');

        :root {
            --bg-color: #050505;
            --panel-bg: #0a0a0a;
            --border-color: #1f1f1f;
            --text-main: #e0e0e0;
            --text-muted: #666666;
            --accent-green: #4ade80;
            --accent-red: #f87171;
            --font-mono: 'JetBrains Mono', 'Courier New', monospace;
        }

        * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
        }

        body {
            background-color: var(--bg-color);
            color: var(--text-main);
            font-family: var(--font-mono);
            font-size: 12px;
            height: 100vh;
            display: flex;
            justify-content: center;
            align-items: center;
            overflow: hidden;
        }

        .dashboard {
            width: 100%;
            max-width: 1200px;
            height: 90vh;
            display: flex;
            flex-direction: column;
            padding: 40px;
            gap: 20px;
        }

        /* HEADER */
        .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-bottom: 20px;
        }

        .header-left .time {
            font-size: 24px;
            font-weight: 300;
            letter-spacing: 2px;
            margin-bottom: 8px;
        }

        .header-left .subtitle {
            color: var(--text-muted);
            font-size: 10px;
            letter-spacing: 1px;
        }

        .header-right {
            text-align: right;
        }
        
        .header-right .system-name {
            color: var(--text-muted);
            letter-spacing: 2px;
            margin-bottom: 8px;
        }

        .header-right .status-row {
            display: flex;
            gap: 15px;
            justify-content: flex-end;
            font-size: 11px;
        }

        .status-ok { color: var(--accent-green); }
        .status-err { color: var(--accent-red); }

        /* DATA BLOCKS ROW */
        .data-blocks {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 20px;
            margin-bottom: 20px;
        }

        .block {
            border: 1px solid var(--border-color);
            background-color: var(--panel-bg);
            padding: 20px;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            min-height: 120px;
        }

        .block-title {
            color: var(--text-muted);
            font-size: 10px;
            letter-spacing: 1px;
            text-transform: uppercase;
        }

        .block-value {
            font-size: 32px;
            font-weight: 400;
            margin: 15px 0;
        }

        .block-footer {
            font-size: 10px;
            color: var(--accent-green);
        }

        /* CENTER RADAR SECTION */
        .radar-section {
            flex-grow: 1;
            border: 1px solid var(--border-color);
            background-color: var(--panel-bg);
            position: relative;
            display: flex;
            justify-content: center;
            align-items: center;
            min-height: 250px;
            overflow: hidden;
        }

        /* Corner accents for the radar box */
        .radar-section::before, .radar-section::after,
        .radar-inner::before, .radar-inner::after {
            content: '';
            position: absolute;
            width: 20px;
            height: 20px;
            border-color: var(--text-muted);
            border-style: solid;
        }

        .radar-section::before { top: 20px; left: 20px; border-width: 1px 0 0 1px; }
        .radar-section::after { top: 20px; right: 20px; border-width: 1px 1px 0 0; }
        .radar-inner::before { bottom: 20px; left: 20px; border-width: 0 0 1px 1px; }
        .radar-inner::after { bottom: 20px; right: 20px; border-width: 0 1px 1px 0; }


        .radar-info-left {
            position: absolute;
            bottom: 30px;
            left: 40px;
            color: var(--text-muted);
            font-size: 10px;
            line-height: 1.5;
            z-index: 10;
        }

        .radar-info-right {
            position: absolute;
            top: 30px;
            right: 40px;
            text-align: right;
            color: var(--text-muted);
            font-size: 10px;
            line-height: 1.5;
            z-index: 10;
        }

        .canvas-container {
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
        }

        canvas#radarCanvas {
            width: 100%;
            height: 100%;
            display: block;
        }

        /* BOTTOM CHART SECTION */
        .chart-section {
            height: 150px;
            margin-top: 20px;
            display: flex;
            flex-direction: column;
        }

        .chart-header {
            display: flex;
            justify-content: space-between;
            color: var(--text-muted);
            font-size: 10px;
            margin-bottom: 10px;
            text-transform: uppercase;
        }
        
        .chart-container {
            flex-grow: 1;
            position: relative;
            border-bottom: 1px solid var(--border-color);
        }

        canvas#lineChart {
            width: 100%;
            height: 100%;
            display: block;
        }

        .chart-x-axis {
            display: flex;
            justify-content: space-between;
            color: var(--text-muted);
            font-size: 9px;
            margin-top: 5px;
        }
        
        .chart-y-axis {
            position: absolute;
            left: 0;
            top: 0;
            height: 100%;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            color: var(--text-muted);
            font-size: 9px;
            transform: translateX(-110%);
        }

    </style>
</head>
<body>
    <div class="dashboard">
        <!-- HEADER -->
        <div class="header">
            <div class="header-left">
                <div class="time" id="sys-time">T:00:00:00</div>
                <div class="subtitle">PARETO-OS v2.0</div>
            </div>
            
            <div class="header-right">
                <div class="system-name">INTERNAL.SYSTEM</div>
                <div class="status-row">
                    <span>SYS.ONL</span>
                    <span class="status-ok">LIVE</span>
                    <span id="sys-uptime">100%</span>
                </div>
            </div>
        </div>

        <!-- SMALL TEXT METRICS -->
        <div style="display: flex; gap: 100px; color: var(--text-muted); font-size: 9px; margin-bottom: 20px; line-height: 1.4;">
             <div>
                <div>OS: <span id="os-info" style="color: var(--text-main)">Loading...</span></div>
                <div>PY: <span id="py-info" style="color: var(--text-main)">Loading...</span></div>
             </div>
             <div>
                <div>MEM: <span id="mem-info" style="color: var(--text-main)">0GB</span></div>
                <div>DSK: <span id="disk-info" style="color: var(--text-main)">0GB</span></div>
             </div>
        </div>

        <!-- MAIN DATA BLOCKS -->
        <div class="data-blocks">
            <div class="block">
                <div class="block-title">CPU LOAD</div>
                <div class="block-value" id="cpu-val">0.0%</div>
                <div class="block-footer" id="cpu-trend">+0.0% &Delta;</div>
            </div>
            
            <div class="block">
                <div class="block-title">ACTIVE SERVICES</div>
                <div class="block-value" id="svc-val">0/0</div>
                <div class="block-footer" style="color: var(--text-muted)">SYS.NORMAL</div>
            </div>

            <div class="block">
                <div class="block-title">API LATENCY</div>
                <div class="block-value" id="lat-val">0ms</div>
                <div class="block-footer" id="lat-trend" style="color: var(--accent-green)">LOAD: 0%</div>
            </div>
        </div>

        <!-- RADAR SECTION -->
        <div class="radar-section">
            <div class="radar-inner"></div>
            
            <div class="radar-info-left">
                <div>POS: 42.1A</div>
                <div>SEQ: <span id="seq-val" style="color: var(--text-main)">000000</span></div>
                <div>VAL: NULL</div>
            </div>
            
            <div class="radar-info-right">
                <div>TARGET ACQUIRED</div>
                <div>RAD: <span id="rad-val" style="color: var(--text-main)">1.092</span></div>
                <div>SPD: MAX</div>
            </div>

            <div class="canvas-container" id="radarContainer">
                <canvas id="radarCanvas"></canvas>
            </div>
        </div>

        <!-- CHART SECTION -->
        <div class="chart-section">
            <div class="chart-header">
                <span>SYSTEM LOAD & LATENCY</span>
                <span class="status-ok" id="live-indicator">[ LIVE DATA ]</span>
            </div>
            <div class="chart-container" id="chartContainer">
                 <div class="chart-y-axis">
                     <span>100%</span>
                     <span>50%</span>
                     <span>0</span>
                 </div>
                 <canvas id="lineChart"></canvas>
            </div>
            <div class="chart-x-axis">
                <span>-60s</span>
                <span>-45s</span>
                <span>-30s</span>
                <span>-15s</span>
                <span>NOW</span>
            </div>
        </div>
    </div>

    <script>
        // --- Utils & State ---
        let seqCounter = 0;
        let cpuHistory = Array(60).fill(0); // 60 seconds history
        let lastCpu = 0;
        let animationFrameId = null;
        let radarAngle = 0;

        function updateTime() {
            const now = new Date();
            const timeStr = now.toTimeString().split(' ')[0];
            document.getElementById('sys-time').innerText = `T:${timeStr}`;
            
            seqCounter++;
            document.getElementById('seq-val').innerText = String(seqCounter).padStart(6, '0');
            
            // Blink live indicator
            const ind = document.getElementById('live-indicator');
            ind.style.opacity = ind.style.opacity === '0.5' ? '1' : '0.5';
        }

        // --- Radar Canvas Drawing ---
        function drawRadar() {
            const canvas = document.getElementById('radarCanvas');
            const container = document.getElementById('radarContainer');
            if (!canvas || !container) return;
            
            const ctx = canvas.getContext('2d');
            
            // Handle high DPI displays
            const dpr = window.devicePixelRatio || 1;
            const rect = container.getBoundingClientRect();
            
            canvas.width = rect.width * dpr;
            canvas.height = rect.height * dpr;
            
            ctx.scale(dpr, dpr);
            
            const w = rect.width;
            const h = rect.height;
            const cx = w / 2;
            const cy = h / 2;
            
            ctx.clearRect(0, 0, w, h);
            
            // Draw crosshairs
            ctx.strokeStyle = '#333333';
            ctx.lineWidth = 1;
            
            ctx.beginPath();
            ctx.moveTo(0, cy);
            ctx.lineTo(w, cy);
            ctx.stroke();
            
            ctx.beginPath();
            ctx.moveTo(cx, 0);
            ctx.lineTo(cx, h);
            ctx.stroke();

            // Draw overlapping circles
            const radius = Math.min(w, h) * 0.35;
            const offset = radius * 0.7; // How far apart the outer circles are
            
            ctx.strokeStyle = '#555555';
            
            // Left circle
            ctx.beginPath();
            ctx.arc(cx - offset, cy, radius, 0, Math.PI * 2);
            ctx.stroke();
            
            // Right circle
            ctx.beginPath();
            ctx.arc(cx + offset, cy, radius, 0, Math.PI * 2);
            ctx.stroke();
            
            // Center circle (brighter)
            ctx.strokeStyle = '#aaaaaa';
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.stroke();

            // Dots at centers
            ctx.fillStyle = '#aaaaaa';
            [cx - offset, cx, cx + offset].forEach((x, i) => {
                ctx.beginPath();
                ctx.arc(x, cy, i === 1 ? 3 : 2, 0, Math.PI * 2);
                ctx.fill();
            });

            // Animated scanning line or pulse effect
            radarAngle += 0.02;
            ctx.strokeStyle = 'rgba(74, 222, 128, 0.2)'; // Faint green
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(radarAngle) * radius, cy + Math.sin(radarAngle) * radius);
            ctx.stroke();
            
            // Update random rad val for effect
            document.getElementById('rad-val').innerText = (1.0 + Math.sin(radarAngle)*0.1).toFixed(3);
            
            animationFrameId = requestAnimationFrame(drawRadar);
        }

        // --- Line Chart Canvas Drawing ---
        function drawLineChart() {
            const canvas = document.getElementById('lineChart');
            const container = document.getElementById('chartContainer');
            if (!canvas || !container) return;
            
            const ctx = canvas.getContext('2d');
            
            const dpr = window.devicePixelRatio || 1;
            const rect = container.getBoundingClientRect();
            
            canvas.width = rect.width * dpr;
            canvas.height = rect.height * dpr;
            ctx.scale(dpr, dpr);
            
            const w = rect.width;
            const h = rect.height;
            
            ctx.clearRect(0, 0, w, h);
            
            // Draw horizontal grid line at 50%
            ctx.strokeStyle = '#1f1f1f';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, h/2);
            ctx.lineTo(w, h/2);
            ctx.stroke();

            if (cpuHistory.length === 0) return;

            // Define step sizes
            const stepX = w / (cpuHistory.length - 1);

            // 1. Draw solid line (CPU Load)
            ctx.strokeStyle = '#e0e0e0';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            
            for(let i = 0; i < cpuHistory.length; i++) {
                const val = cpuHistory[i];
                // Math.min/max to constrain between 0-100 just in case
                const clampedVal = Math.max(0, Math.min(100, val));
                const y = h - (clampedVal / 100) * h;
                const x = i * stepX;
                
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.stroke();
            
            // 2. Draw dashed line (Simulated Latency for visual texture)
            ctx.strokeStyle = '#444444';
            ctx.setLineDash([4, 4]);
            ctx.lineWidth = 1;
            ctx.beginPath();
            
            for(let i = 0; i < cpuHistory.length; i++) {
                // Invert or offset CPU to make a secondary looking metric line
                const fakeVal = Math.max(0, 100 - (cpuHistory[i] * 1.5 + 10)); 
                const y = h - (fakeVal / 100) * h;
                const x = i * stepX;
                
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.stroke();
            ctx.setLineDash([]); // Reset dash
        }

        // --- Data Fetching ---
        async function fetchHealth() {
            try {
                const response = await fetch('/api/health');
                const data = await response.json();

                // Small textual metadata
                document.getElementById('os-info').innerText = `${data.health.os} ${data.health.release}`;
                document.getElementById('py-info').innerText = data.health.python;
                document.getElementById('mem-info').innerText = data.health.memory;
                document.getElementById('disk-info').innerText = data.health.disk || "N/A";

                // Parse CPU load from API (often formatted like "1.5%, 2.0%, 1.2%")
                let currentCpu = 0;
                if(data.health.load) {
                     const parts = String(data.health.load).split(',');
                     currentCpu = parseFloat(parts[0]) || 0;
                }
                
                // Update CPU Block
                document.getElementById('cpu-val').innerText = currentCpu.toFixed(1) + "%";
                
                const diff = currentCpu - lastCpu;
                const trendEl = document.getElementById('cpu-trend');
                trendEl.innerText = `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}% \u0394`;
                trendEl.className = 'block-footer ' + (diff > 0 ? 'status-err' : 'status-ok');
                lastCpu = currentCpu;

                // Shift array left, push new value to right
                cpuHistory.shift();
                cpuHistory.push(currentCpu);

                // Update Services Block
                let upCount = 0;
                let totalCount = 0;
                for (const [name, info] of Object.entries(data.services)) {
                    totalCount++;
                    if(info.up) upCount++;
                }
                document.getElementById('svc-val').innerText = `${upCount}/${totalCount}`;
                
                // Simulated API Latency Block based on CPU for realism (until real API latency is exposed)
                const fakeLatency = Math.floor((currentCpu * 5) + (Math.random() * 10) + 5);
                document.getElementById('lat-val').innerText = `${fakeLatency}ms`;
                document.getElementById('lat-trend').innerText = `LOAD: ${Math.floor((upCount/totalCount)*100 || 0)}%`;

                // Render chart with new data point
                drawLineChart();

            } catch (err) {
                console.error("Failed to fetch health data:", err);
            }
        }

        // --- Initialization ---
        function init() {
            // Resize handler ensures canvases scale correctly
            window.addEventListener('resize', () => {
                cancelAnimationFrame(animationFrameId);
                drawRadar();
                drawLineChart();
            });
            
            // Timers
            setInterval(updateTime, 1000);
            setInterval(fetchHealth, 2000);
            
            // Initial calls
            updateTime();
            drawRadar();
            fetchHealth();
        }

        // Start when DOM is ready
        document.addEventListener('DOMContentLoaded', init);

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
                    "up": bios.is_port_in_use(port) if port is not None else True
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

    with socketserver.TCPServer(("127.0.0.1", PORT), BIOSRequestHandler) as httpd:
        print(f"Modern Web BIOS Monitor starting on http://127.0.0.1:{PORT}")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down Web BIOS...")


if __name__ == "__main__":
    run()
