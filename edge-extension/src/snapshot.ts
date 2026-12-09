import type { JobSnapshot } from "./extract.js";

// Rendered whitespace can change when overlays or sidebar widths change.
// Keep the original text for display and storage; compare only its content here.
export const textKey = (value: string) => value.normalize("NFKC").replace(/\s/g, "");
export function snapshotKey(job: JobSnapshot): string {
  return JSON.stringify([
    job.jobUrl,
    ...[job.title, job.company, job.contact, job.city, job.salary, job.requirements, job.jd].map(
      textKey,
    ),
    job.complete,
  ]);
}
