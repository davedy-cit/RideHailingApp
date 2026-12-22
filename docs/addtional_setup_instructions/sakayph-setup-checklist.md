# Sakay-PH Backend Setup Checklist (Windows)

Use this checklist to set up and launch the Sakay-PH Django + Daphne + Celery backend on a fresh Windows environment.

---

## 1. Repository & Virtual Environment
- [ ] Clone the repository and navigate to the `backend` folder:
  ```powershell
  git clone <repository-url>
  cd sakay-ph/backend
  ```
- [ ] Create and activate the Python virtual environment:
  ```powershell
  python -m venv venv
  .\venv\Scripts\activate
  ```
  *(If PowerShell blocks script execution, run `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser` once.)*

---

## 2. Python Dependencies
- [ ] Ensure `requirements.txt` uses Python 3.15–compatible Pillow and pinned Celery/Redis versions:
  ```text
  Pillow>=13.0,<14.0
  celery==5.4.0
  kombu==5.4.2
  redis==5.2.1
  ```
- [ ] Bypass C++ compilation for `autobahn` (required by Daphne on Python 3.15) and install dependencies:
  ```powershell
  $env:AUTOBAHN_USE_NVX="0"
  pip install -r requirements.txt
  pip install daphne
  ```

---

## 3. Environment Variables & Logs
- [ ] Generate a new Django `SECRET_KEY`:
  ```powershell
  python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
  ```
- [ ] Configure `.env` inside `backend/` with your secret key and MySQL credentials:
  ```env
  SECRET_KEY=<your-generated-secret-key>
  DB_NAME=sakay_ph
  DB_USER=root
  DB_PASSWORD=<your-mysql-password>
  DB_HOST=localhost
  DB_PORT=3306
  ```
- [ ] Create the `logs` directory and `django.log` file:
  ```powershell
  New-Item -Path .\logs\django.log -ItemType File -Force
  ```

---

## 4. Database Setup (MySQL)
- [ ] Verify MySQL is running and create the database:
  ```powershell
  mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS sakay_ph;"
  ```
- [ ] Apply Django migrations:
  ```powershell
  python manage.py migrate
  ```

---

## 5. Message Broker Setup (Redis via WSL Ubuntu)
- [ ] Install WSL (if not installed) and reboot Windows:
  ```powershell
  wsl --install
  ```
- [ ] If the Microsoft Store fails (`0x80072ee7`), install Ubuntu via direct download:
  ```powershell
  $url = "https://aka.ms" + "/wslubuntu2204"
  curl.exe -L -o Ubuntu.appx $url
  Add-AppxPackage .\Ubuntu.appx
  ```
- [ ] Launch **Ubuntu**, create a UNIX user, and install/start Redis:
  ```bash
  sudo apt update && sudo apt install -y redis-server
  sudo service redis-server start
  redis-cli ping
  ```
  *(Confirm output is `PONG`.)*

---

## 6. Celery & ASGI Verification
- [ ] Verify `sakayph/celery.py` and `sakayph/__init__.py` expose `celery_app`, and `settings.py` sets:
  ```python
  CELERY_BROKER_URL = "redis://localhost:6379/0"
  CELERY_RESULT_BACKEND = "redis://localhost:6379/0"
  ```
- [ ] **Terminal 1 (Celery Worker):**
  ```powershell
  .\venv\Scripts\activate
  python -m celery -A sakayph worker -l info --pool=solo
  ```
  *(Confirm output ends with `celery@<HOSTNAME> ready.`)*
- [ ] **Terminal 2 (Daphne ASGI Server):**
  ```powershell
  .\venv\Scripts\activate
  python -m daphne -b 0.0.0.0 -p 8000 sakayph.asgi:application
  ```
