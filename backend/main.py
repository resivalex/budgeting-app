import budgeting_app_backend.load_env  # noqa
from fastapi import FastAPI, UploadFile, HTTPException, Request
from budgeting_app_backend import (
    State,
    UploadDetailsValue,
    CouchDbSettings,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.openapi.utils import get_openapi
from datetime import datetime
import os
import re
from urllib.parse import urlsplit, urlunsplit
import logging
from budgeting_app_backend.backup import BackupService, BackupScheduler

DB_URL = os.getenv("DB_URL")
# Host:port the browser uses for CouchDB when it differs from the backend's (local stand: db:5984 → localhost:9002).
BROWSER_DB_HOST = os.getenv("BROWSER_DB_HOST")
TOKEN = os.getenv("TOKEN")
PASSWORD = os.getenv("PASSWORD")
GOOGLE_DRIVE_CREDENTIALS_PATH = os.getenv("GOOGLE_DRIVE_CREDENTIALS_PATH")
GOOGLE_DRIVE_FOLDER_ID = os.getenv("GOOGLE_DRIVE_FOLDER_ID")

DAILY_BACKUP_HOUR = int(os.getenv("DAILY_DUMP_HOUR", "3"))
DAILY_BACKUP_MINUTE = int(os.getenv("DAILY_DUMP_MINUTE", "0"))

app = FastAPI(docs_url="/api")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


def create_state() -> State:
    app_settings = CouchDbSettings(db_url=DB_URL)
    return State(
        db_url=DB_URL,
        settings=app_settings,
    )


backup_service = BackupService(db_url=DB_URL)

backup_scheduler = BackupScheduler(
    backup_service=backup_service,
    hour=DAILY_BACKUP_HOUR,
    minute=DAILY_BACKUP_MINUTE,
    google_drive_credentials_path=GOOGLE_DRIVE_CREDENTIALS_PATH,
    google_drive_folder_id=GOOGLE_DRIVE_FOLDER_ID,
)

@app.on_event("startup")
def start_scheduler():
    try:
        backup_scheduler.start()
    except Exception as e:
        logger.error(f"Failed to start backup scheduler: {str(e)}")


@app.on_event("shutdown")
def shutdown_scheduler():
    try:
        backup_scheduler.shutdown()
    except Exception as e:
        logger.error(f"Error shutting down backup scheduler: {str(e)}")

def check_authorization(request: Request):
    authorization = request.headers.get("authorization")

    if not authorization:
        raise HTTPException(status_code=401, detail="Authorization header not found")

    matches = re.match(r"^Bearer ([^ ]+)$", authorization)
    if not matches:
        raise HTTPException(
            status_code=401, detail='Authorization must be in format "Bearer TOKEN"'
        )

    token = matches[1]

    if token != TOKEN:
        raise HTTPException(status_code=400, detail="Not authenticated")


@app.get("/", tags=["System"])
async def root() -> str:
    return "OK"


@app.get("/health", tags=["System"])
async def health():
    return {
        "status": "healthy",
        "scheduler_running": backup_scheduler.scheduler.running,
        "next_scheduled_backup": backup_scheduler.get_next_backup_time()
    }


@app.get("/config", tags=["System"])
async def config(password: str):
    if password != PASSWORD:
        raise HTTPException(status_code=400, detail="Not authenticated")

    db_url = DB_URL
    if BROWSER_DB_HOST:
        parts = urlsplit(DB_URL)
        credentials = parts.netloc.rpartition("@")[0]
        netloc = f"{credentials}@{BROWSER_DB_HOST}" if credentials else BROWSER_DB_HOST
        db_url = urlunsplit(parts._replace(netloc=netloc))
    return {"backend_token": TOKEN, "db_url": db_url}


@app.get("/settings", tags=["State"])
async def settings(request: Request) -> UploadDetailsValue:
    check_authorization(request)
    return create_state().settings()


@app.get("/exporting", tags=["State"])
async def exporting(request: Request):
    check_authorization(request)
    csv_bytes = create_state().exporting()
    today = datetime.now().strftime("%Y%m%d-%H%M")
    filename = f"export-{today}.csv"
    return StreamingResponse(
        iter([csv_bytes]),
        media_type="application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.post("/trigger-backup", tags=["Admin"])
async def trigger_backup(request: Request):
    check_authorization(request)
    try:
        result = backup_scheduler.trigger_backup_now()
        if result.get("status") == "error":
            raise HTTPException(
                status_code=500,
                detail=result.get("message", "Unknown error during backup")
            )
        return result
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error triggering backup: {str(e)}"
        )


@app.get("/backup", tags=["Admin"])
async def download_backup(request: Request):
    check_authorization(request)
    try:
        json_bytes = backup_service.create_backup_json()
        today = datetime.now().strftime("%Y-%m-%d")
        filename = f"backup-{today}.json"
        return StreamingResponse(
            iter([json_bytes]),
            media_type="application/octet-stream",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error creating backup: {str(e)}")


@app.post("/restore", tags=["Admin"])
async def restore_backup(file: UploadFile, request: Request):
    check_authorization(request)
    try:
        json_bytes = file.file.read()
        result = backup_service.restore_from_json(json_bytes)
        create_state().mark_transactions_uploaded()
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error restoring backup: {str(e)}")


def custom_openapi():
    if app.openapi_schema:
        return app.openapi_schema

    openapi_schema = get_openapi(
        title="Budgeting App API",
        version="0.1.0",
        description="Budgeting App API",
        routes=app.routes,
    )
    if "securitySchemes" not in openapi_schema["components"]:
        openapi_schema["components"]["securitySchemes"] = {}
    openapi_schema["components"]["securitySchemes"]["bearerAuth"] = {
        "type": "http",
        "scheme": "bearer",
        "bearerFormat": "TOKEN",
    }
    openapi_schema["security"] = [{"bearerAuth": []}]

    app.openapi_schema = openapi_schema

    return app.openapi_schema


app.openapi = custom_openapi
