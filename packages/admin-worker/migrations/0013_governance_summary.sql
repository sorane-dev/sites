-- Persist machine-readable governance/protocol summary per ready build job.
ALTER TABLE build_job ADD COLUMN governance_summary TEXT;
