# Full-stream highlights update: frontend scope

Status: **core frontend update implemented; manual browser verification pending**. The UI now supports the backend's 20-GB / 12-hour defaults, resumable uploads, automatic analysis, timestamped cue evidence, transcript pages/search, persistent selection, and selected exports. Highlight scores are explainable heuristics, not laughter detection or humor probabilities. See the backend verification notes for the passing synthetic boundary test and remaining real-stream quality checks. The delivery targets below are retained as a checklist.

Accepted target: **20 GB uploads, recordings up to 12 hours, and suggestions focused on funny moments and conversations**. Automatically start whole-stream analysis after a completed and validated upload, then let the user decide which suggested clips to render/use.

The canonical cross-repository plan, backend contracts, risks, and release gates are in [the backend stream highlights plan](https://github.com/gabpena891-hub/CLIP.AI-BACKEND/blob/main/docs/STREAM_HIGHLIGHTS_PLAN.md). A local copy is at `../CLIP.AI-BACKEND/docs/STREAM_HIGHLIGHTS_PLAN.md`.

## Frontend delivery

1. Extend the application gateway with resumable upload sessions. Send bounded `File.slice()` chunks from the HTTP adapter with retry, pause/cancel, committed-offset reconciliation, and progress. After refresh, request file reselection and verify identity before resuming. Do not read the full recording into browser memory.
2. Read the advertised byte and duration limits from backend health/capabilities and show consistent GB/GiB units. Avoid a hardcoded file-size promise while the backend still uses the older limit. Preserve the existing upload and manual clip flows.
3. Add the visible "Analyze automatically after upload" option and progress for extraction, transcription/checkpointing, and ranking. A fully uploaded file must remain available if analysis prerequisites are missing.
4. Add source timestamps with hours, a paginated/searchable transcript, bounded rendering, and a timeline. A 12-hour stream must not require thousands of transcript elements to be mounted together.
5. Present a ranked shortlist with titles, exact source ranges, actual reasons/evidence, and context for funny moments/conversations. Include selection, preview, editable timing, persistent selections, and "Render selected" with queued export status/downloads. Avoid invented confidence or virality claims.

## Acceptance gates

- Component/contract tests cover interrupted/resumed uploads, wrong files, offset conflicts, limits, analysis setup failures, saved selections, and rendering selected clips.
- Test a real greater-than-1-GB and then 20-GB transfer, plus a representative 12-hour recording with the backend.
- Progress, cancellation, refresh, errors, large transcript navigation, caption timing, and existing manual clip/export flows remain usable.
- Complete manual browser checks in a dedicated local-app window. Existing HTTP/component tests do not replace real-browser media playback and layout checks.
- Preserve Clean Architecture: React stays in presentation, network implementation stays in infrastructure, and the application/domain layers remain framework-independent.
