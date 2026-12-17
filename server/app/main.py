"""FastAPI entrypoint serving /api/* and built React SPA from server/static."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import APP_NAME, APP_VERSION, get_static_dir
from .database import init_db
from .routers import appointments, clinical, patients, system
from .schemas import ApiError


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title=f"{APP_NAME} Local API",
        version=APP_VERSION,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://127.0.0.1:5173", "http://localhost:5173", "http://127.0.0.1:8741"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(ApiError)
    async def api_error_handler(_request: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"code": exc.code, "message": exc.message, "details": exc.details},
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={"code": "VALIDATION_ERROR", "message": "Invalid request payload.", "details": {"errors": exc.errors()}},
        )

    app.include_router(system.router)
    app.include_router(patients.router)
    app.include_router(appointments.router)
    app.include_router(clinical.router)

    static_dir = get_static_dir()
    assets_dir = static_dir / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa_fallback(full_path: str):
        if full_path.startswith("api/"):
            return JSONResponse(
                status_code=404,
                content={"code": "NOT_FOUND", "message": "API endpoint not found.", "details": {}},
            )
        index_file = static_dir / "index.html"
        if full_path and static_dir.exists():
            candidate = (static_dir / full_path).resolve()
            if candidate.is_file() and str(candidate).startswith(str(static_dir.resolve())):
                return FileResponse(candidate)
        if index_file.exists():
            return FileResponse(index_file)
        return JSONResponse(
            status_code=200,
            content={
                "app": APP_NAME,
                "version": APP_VERSION,
                "message": "MediDesk API running. Build app/ into server/static to serve the desktop UI.",
            },
        )

    return app


app = create_app()
