#!/usr/bin/env python3
"""
Serenity - Complete Project Launcher
=====================================
Runs frontend (Vite), backend (FastAPI), and verifies model (Ollama).

Usage: python run.py
"""

import os
import sys
import time
import subprocess
import webbrowser
from pathlib import Path

PROJECT_ROOT = Path(__file__).parent.resolve()

def log(msg, color=""):
    print(f"{color}{msg}")

GREEN = ""
YELLOW = ""
RED = ""
BOLD = ""
RESET = ""

def log_section(title):
    print(f"\n{BOLD}{'=' * 50}{RESET}")
    print(f"  {title}")
    print(f"{BOLD}{'=' * 50}{RESET}")

def kill_port(port):
    """Kill process using a port."""
    try:
        result = subprocess.run(
            f'netstat -ano | findstr :{port} | findstr LISTENING',
            shell=True, capture_output=True, text=True
        )
        for line in result.stdout.splitlines():
            if str(port) in line:
                pid = line.split()[-1]
                subprocess.run(f'taskkill /F /PID {pid}', shell=True, capture_output=True)
                print(f"  Killed process {pid} on port {port}")
    except:
        pass

def check_ollama():
    log_section("Checking Ollama")
    try:
        result = subprocess.run(["ollama", "list"], shell=True, capture_output=True, text=True)
        lines = result.stdout.strip().split("\n")[1:]
        models = [l.split()[0] for l in lines if l]
        if not models:
            log("  [!] No models. Run: ollama pull llama3.2:latest", RED)
            return False
        log(f"  Models: {', '.join(models)}")
        return True
    except FileNotFoundError:
        log("  [!] Ollama not found. Install from https://ollama.com", RED)
        return False

def start_backend():
    log_section("Starting Backend (Port 8000)")
    kill_port(8000)

    env = os.environ.copy()
    env_file = PROJECT_ROOT / ".env"
    if env_file.exists():
        for line in env_file.read_text().splitlines():
            if line and "=" in line and not line.startswith("#"):
                key, val = line.split("=", 1)
                env[key.strip()] = val.strip()

    log("  Starting FastAPI server...")
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8000"],
        cwd=str(PROJECT_ROOT),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )
    return proc

def start_frontend():
    log_section("Starting Frontend (Port 8080)")
    kill_port(8080)

    npm_cmd = os.path.join(r"C:\Program Files\nodejs", "npm.cmd")
    if not os.path.exists(npm_cmd):
        npm_cmd = "npm"

    log("  Starting Vite dev server...")

    env = os.environ.copy()
    env["PATH"] = r"C:\Program Files\nodejs;" + env.get("PATH", "")

    proc = subprocess.Popen(
        [npm_cmd, "run", "dev", "--", "--host"],
        cwd=str(PROJECT_ROOT),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )
    return proc

def wait_for(url, name, timeout=30):
    print(f"  Waiting for {name}...", end="", flush=True)
    for i in range(timeout):
        try:
            import urllib.request
            urllib.request.urlopen(url, timeout=2)
            print(f" OK ({i+1}s)")
            return True
        except:
            time.sleep(1)
    print(" FAILED")
    return False

def main():
    print(f"\nSerenity Launcher\n{'=' * 30}")

    if not check_ollama():
        sys.exit(1)

    procs = []

    try:
        backend_proc = start_backend()
        procs.append(("Backend", backend_proc))
        time.sleep(3)

        frontend_proc = start_frontend()
        procs.append(("Frontend", frontend_proc))
        time.sleep(5)

        if not wait_for("http://localhost:8000/api/health", "Backend"):
            sys.exit(1)

        if not wait_for("http://localhost:8080", "Frontend", 60):
            sys.exit(1)

        log_section("READY!")
        print("""
  Open in browser: http://localhost:8080
  API Docs:        http://localhost:8000/docs
  FairyBot:       Click the fairy button (bottom-right)

  Press Ctrl+C to stop
""")
        try:
            webbrowser.open("http://localhost:8080")
        except:
            pass

        while True:
            time.sleep(1)
            for name, proc in procs:
                if proc.poll() is not None:
                    log(f"\n{name} stopped!", RED)
                    sys.exit(1)

    except KeyboardInterrupt:
        print("\n\nStopping services...")
    finally:
        for name, proc in procs:
            try:
                proc.terminate()
                proc.wait(timeout=3)
            except:
                proc.kill()

if __name__ == "__main__":
    main()
