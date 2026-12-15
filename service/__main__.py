import os
from pathlib import Path

from local_service import Instance, Service, ServiceError, serve

lazy from backend.app import app

ROOT = Path(__file__).resolve().parents[1]


def check_frontend() -> None:
    dist = ROOT / "frontend/dist"
    if not (dist / "index.html").is_file() or not (dist / "assets").is_dir():
        raise ServiceError(
            "Frontend build is incomplete; run pnpm --dir frontend build.", "unknown"
        )


def run(instance: Instance) -> None:
    os.environ["TALLY_DATA_DIR"] = str(instance.data_dir)
    serve(app, host=instance.host, port=instance.port)


if __name__ == "__main__":
    raise SystemExit(
        Service(
            name="tally",
            root=ROOT,
            port=18080,
            loopback_only=True,
            run=run,
            preflight=check_frontend,
        ).cli()
    )
