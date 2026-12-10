import os
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def data_directory() -> Path:
    # The launcher may select an isolated instance; this is not an app setting.
    value = os.environ.get("TALLY_DATA_DIR")
    return Path(value).expanduser().resolve() if value else PROJECT_ROOT / "data"


def database_path() -> Path:
    directory = data_directory()
    if (directory / "tracker.db").exists():
        raise RuntimeError(
            "旧数据库 tracker.db 尚未迁移。请先停止旧服务并备份，"
            "再将 tracker.db 及仍存在的 -wal/-shm 配套文件改名为 tally.db；"
            "已有 tally.db 时请先核对两份数据，不要覆盖。"
        )
    return directory / "tally.db"


def jobs_database_path() -> Path:
    return data_directory() / "jobs.db"
