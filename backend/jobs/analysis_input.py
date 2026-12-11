"""The factual inputs shared by analysis prompts and result freshness checks."""

from backend.db import hash_payload
from backend.jobs.models import Encounter, JobFields, Profile


def analysis_input(
    profile: Profile, job: JobFields, encounter: Encounter, greeting_enabled: bool
) -> dict:
    return {
        "profile": {
            "resume_text": profile.resume_text,
            "private_notes": profile.supplemental_notes,
        },
        "jd": encounter.raw_jd,
        "role_context": {
            **job.model_dump(mode="json", include=set(JobFields.model_fields) - {"status"}),
            "encounter": encounter.model_dump(mode="json", exclude={"id", "raw_jd"}),
        },
        "greeting_enabled": greeting_enabled,
    }


def input_fingerprint(inputs: dict) -> str:
    return hash_payload(inputs)
