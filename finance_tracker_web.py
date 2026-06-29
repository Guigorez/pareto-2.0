#!/usr/bin/env python3
"""
Pareto 2.0 - Finance Tracker (Sci-Fi / Minimalist UI)
Serves a standalone mobile-first financial dashboard on port 9001.
"""

import http.server
import socketserver
import time
from urllib.parse import urlparse

PORT = 9001

HTML_CONTENT = """<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>PARETO FINANCE</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700&display=swap');

        :root {
            --bg-color: #050505;
            --panel-bg: #0a0a0a;
            --border-color: #222222;
            --text-main: #ffffff;
            --text-muted: #666666;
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
            font-size: 11px;
            display: flex;
            justify-content: center;
            align-items: center;
            min-height: 100vh;
            text-transform: uppercase;
        }

        .phone-frame {
            width: 375px;
            height: 812px;
            background-color: var(--bg-color);
            border: 1px solid var(--border-color);
            position: relative;
            display: flex;
            flex-direction: column;
        }

        /* Top Bar */
        .status-bar {
            display: flex;
            justify-content: space-between;
            padding: 15px 20px;
            font-size: 12px;
            font-weight: bold;
            color: var(--text-main);
        }

        /* Profile Section */
        .profile-section {
            display: flex;
            justify-content: space-between;
            padding: 20px;
            border-bottom: 1px solid var(--border-color);
        }

        .profile-info {
            display: flex;
            gap: 10px;
        }

        .avatar {
            width: 30px;
            height: 30px;
            border-radius: 50%;
            background-color: #333;
            display: flex;
            justify-content: center;
            align-items: center;
            font-size: 14px;
        }

        .user-details div:first-child {
            font-weight: 700;
        }

        .user-details div:last-child {
            color: var(--text-muted);
            font-size: 9px;
            margin-top: 4px;
        }

        .account-balance {
            text-align: right;
        }
        
        .account-balance div:first-child {
            color: var(--text-muted);
            font-size: 9px;
            margin-bottom: 4px;
        }

        .account-balance div:last-child {
            font-weight: 700;
        }

        /* Grid Stats */
        .stats-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            border-bottom: 1px solid var(--border-color);
        }

        .stat-box {
            padding: 20px;
            border-bottom: 1px solid var(--border-color);
        }

        .stat-box:nth-child(odd) {
            border-right: 1px solid var(--border-color);
        }

        .stat-box:nth-last-child(-n+2) {
            border-bottom: none;
        }

        .stat-label {
            color: var(--text-muted);
            font-size: 9px;
            margin-bottom: 8px;
        }

        .stat-value {
            font-weight: 700;
        }

        /* Balance Tracker */
        .tracker-section {
            padding: 20px;
            border-bottom: 1px solid var(--border-color);
        }

        .section-title {
            color: var(--text-muted);
            font-size: 9px;
            margin-bottom: 20px;
        }

        .track-item {
            margin-bottom: 25px;
        }

        .track-header {
            display: flex;
            justify-content: space-between;
            margin-bottom: 10px;
        }

        .track-bar-container {
            width: 100%;
            height: 8px;
            background-color: #1a1a1a;
            margin-bottom: 10px;
            display: flex;
        }

        .track-bar-fill {
            height: 100%;
            background-color: #cccccc;
        }

        .track-subtext {
            color: var(--text-muted);
            font-size: 9px;
        }

        /* AI Tools List */
        .tools-list {
            list-style: none;
            border-bottom: 1px solid var(--border-color);
        }

        .tools-list li {
            padding: 20px;
            border-bottom: 1px solid var(--border-color);
            display: flex;
            justify-content: space-between;
            align-items: center;
            cursor: pointer;
        }

        .tools-list li:last-child {
            border-bottom: none;
        }
        
        .tool-name {
            display: flex;
            align-items: center;
            gap: 15px;
        }

        /* Footer Nav */
        .footer-nav {
            margin-top: auto;
            display: flex;
            border-top: 1px solid var(--border-color);
        }

        .nav-item {
            flex: 1;
            padding: 20px;
            text-align: center;
            border-right: 1px solid var(--border-color);
            color: var(--text-muted);
            cursor: pointer;
        }

        .nav-item:last-child {
            border-right: none;
        }
        
        .nav-item.active {
            color: var(--text-main);
        }

        .home-indicator {
            width: 130px;
            height: 4px;
            background-color: #333;
            border-radius: 2px;
            position: absolute;
            bottom: 8px;
            left: 50%;
            transform: translateX(-50%);
        }

    </style>
</head>
<body>
    <div class="phone-frame">
        <!-- Status Bar -->
        <div class="status-bar">
            <span>9:41</span>
            <span>||| &nbsp;[#]</span>
        </div>

        <!-- Profile -->
        <div class="profile-section">
            <div class="profile-info">
                <div class="avatar">D</div>
                <div class="user-details">
                    <div>DANIEL C.</div>
                    <div>DANIELC@GMAIL.COM</div>
                </div>
            </div>
            <div class="account-balance">
                <div>ACCOUNT BALANCE</div>
                <div>$ 11,257,104.00</div>
            </div>
        </div>

        <!-- Stats Grid -->
        <div class="stats-grid">
            <div class="stat-box">
                <div class="stat-label">SAVINGS</div>
                <div class="stat-value">$ 257,104.00</div>
            </div>
            <div class="stat-box">
                <div class="stat-label">INVESTMENTS</div>
                <div class="stat-value">$ 5,105,000.00</div>
            </div>
            <div class="stat-box">
                <div class="stat-label">ASSETS</div>
                <div class="stat-value">$ 5,007,000.00</div>
            </div>
            <div class="stat-box">
                <div class="stat-label">OTHERS</div>
                <div class="stat-value">$ 888,000.00</div>
            </div>
        </div>

        <!-- Tracker -->
        <div class="tracker-section">
            <div class="section-title">BALANCE TRACKER</div>
            
            <div class="track-item">
                <div class="track-header">
                    <span>INCOME (PAST 30D)</span>
                    <span>$557,250.00</span>
                </div>
                <div class="track-bar-container">
                    <div class="track-bar-fill" style="width: 85%;"></div>
                </div>
                <div class="track-subtext">20% MORE THAN LAST MONTH</div>
            </div>

            <div class="track-item" style="margin-bottom: 0;">
                <div class="track-header">
                    <span>EXPENSES (PAST 30D)</span>
                    <span>$25,500.00</span>
                </div>
                <div class="track-bar-container">
                    <div class="track-bar-fill" style="width: 25%;"></div>
                </div>
                <div class="track-subtext">10% MORE THAN LAST MONTH</div>
            </div>
        </div>

        <!-- Tools -->
        <div class="tracker-section" style="padding-bottom: 0;">
            <div class="section-title" style="margin-bottom: 0; padding-bottom: 20px;">AI-POWERED TOOLS</div>
        </div>
        <ul class="tools-list">
            <li>
                <div class="tool-name"><span>[*]</span> SMART FINANCE ADVISOR</div>
                <span>></span>
            </li>
            <li>
                <div class="tool-name"><span>[%]</span> RISK ASSESSMENT</div>
                <span>></span>
            </li>
            <li>
                <div class="tool-name"><span>[=]</span> PORTFOLIO ANALYSIS</div>
                <span>></span>
            </li>
        </ul>

        <!-- Bottom Nav -->
        <div class="footer-nav">
            <div class="nav-item">()</div>
            <div class="nav-item active">///</div>
            <div class="nav-item">...</div>
            <div class="nav-item">[*]</div>
        </div>
        
        <div class="home-indicator"></div>
    </div>
</body>
</html>
"""

class FinanceRequestHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        parsed_path = urlparse(self.path)

        if parsed_path.path == "/":
            self.send_response(200)
            self.send_header("Content-type", "text/html")
            self.end_headers()
            self.wfile.write(HTML_CONTENT.encode("utf-8"))
            return

        self.send_response(404)
        self.end_headers()


def run():
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", PORT), FinanceRequestHandler) as httpd:
        print(f"Finance Sci-Fi UI starting on http://127.0.0.1:{PORT}")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\\nShutting down Finance UI...")


if __name__ == "__main__":
    run()
