#!/usr/bin/env python3
"""
Telegram Watchdog Bot for Pareto 2.0.
Periodically checks the status of services using bios.py metrics and sends
an alert via Telegram if a service goes down or comes back up.
Requires TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in environment.
"""

import os
import sys
import time
import json
import urllib.request
from urllib.error import URLError

import bios

# Config
CHECK_INTERVAL = 10  # Seconds between checks
TIMEOUT = 5
DISK_WARNING_THRESHOLD = 90.0  # Percentage

def send_telegram_message(message: str, token: str, chat_id: str):
    """Send a message using the Telegram Bot API."""
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    payload = {
        "chat_id": chat_id,
        "text": message,
        "parse_mode": "MarkdownV2"
    }

    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"})

    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as response:
            if response.status != 200:
                print(f"Failed to send Telegram message: {response.status}")
    except URLError as e:
        print(f"Error communicating with Telegram: {e}")

def escape_md(text: str) -> str:
    """Escape special characters for Telegram MarkdownV2."""
    escape_chars = r'_*[]()~`>#+-=|{}.!'
    return "".join(f"\\{char}" if char in escape_chars else char for char in text)

def run_watchdog():
    token = os.environ.get("TELEGRAM_BOT_TOKEN")
    chat_id = os.environ.get("TELEGRAM_CHAT_ID")

    if not token or not chat_id:
        print("[!] TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not found in environment.")
        print("[!] The watchdog will log to console but cannot send messages.")
        print("[!] Press Ctrl+C to cancel...")

    print(f"Starting Pareto BIOS Watchdog... Checking every {CHECK_INTERVAL}s")

    # Store initial state to only alert on changes
    state = {}
    for name, port in bios.SERVICES.items():
        state[name] = bios.is_port_in_use(port)

    disk_alerted = False

    print("Initial Service State:")
    for name, is_up in state.items():
        print(f" - {name}: {'UP' if is_up else 'DOWN'}")

    try:
        while True:
            time.sleep(CHECK_INTERVAL)

            # 1. Check Services
            for name, port in bios.SERVICES.items():
                is_up = bios.is_port_in_use(port)

                # Check for state transition
                if is_up != state[name]:
                    status_text = "🟢 ONLINE" if is_up else "🔴 OFFLINE"
                    # Do not escape name inside code block (backticks) for MarkdownV2
                    msg = f"⚠️ *Pareto Alert*\nService `{name}` \\(Port {port}\\) is now {escape_md(status_text)}"

                    print(f"[{time.strftime('%X')}] State Change: {name} -> {status_text}")

                    if token and chat_id:
                        send_telegram_message(msg, token, chat_id)

                    state[name] = is_up

            # 2. Check Disk Space
            health = bios.get_system_health()
            disk_str = health.get("disk", "")
            if disk_str != "Unavailable" and "%" in disk_str:
                try:
                    pct_str = disk_str.split("(")[1].split("%")[0]
                    pct = float(pct_str)
                    if pct >= DISK_WARNING_THRESHOLD and not disk_alerted:
                        msg = f"💽 *Pareto Warning*\nDisk space is critically low: `{escape_md(disk_str)}`"
                        print(f"[{time.strftime('%X')}] 💽 Disk Alert: {disk_str}")
                        if token and chat_id:
                            send_telegram_message(msg, token, chat_id)
                        disk_alerted = True
                    elif pct < DISK_WARNING_THRESHOLD and disk_alerted:
                        # Recovered
                        msg = f"💽 *Pareto Info*\nDisk space has recovered: `{escape_md(disk_str)}`"
                        print(f"[{time.strftime('%X')}] 💽 Disk Recovered: {disk_str}")
                        if token and chat_id:
                            send_telegram_message(msg, token, chat_id)
                        disk_alerted = False
                except Exception as e:
                    pass

    except KeyboardInterrupt:
        print("\nShutting down Watchdog...")

if __name__ == "__main__":
    run_watchdog()
