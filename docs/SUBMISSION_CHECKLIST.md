# Hackathon Submission Checklist

Status of every artifact required by the **Submission Requirements** section of the hackathon brief.

## 1. Required Artifacts

| Required by hackathon | Status | Location |
|---|---|---|
| Public GitHub repository with full source code | ✅ | this repo |
| Open-source / commercial-compatible license (MIT, Apache 2.0, or equivalent) | ✅ | [`LICENSE`](../LICENSE) (MIT) |
| README with clear setup instructions, dependencies, and architecture overview | ✅ | [`README.md`](../README.md) |
| 3-5 minute demo video showing avatar in a live conversational session | ⚠️ **Replace placeholder URL in `README.md` before submission** | YouTube/Loom link in `README.md` |
| 1-2 page written technical approach document | ✅ | [`TECHNICAL_APPROACH.md`](../TECHNICAL_APPROACH.md) |
| Documentation of third-party APIs / models with licensing terms | ✅ | [`docs/THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md) |

## 2. Quality Gates

| Gate | Target | How to verify |
|---|---|---|
| Warm first-mouth-movement latency | <300 ms p95 (with partial-transcript path) | Run a 10-turn session, then `curl /v1/sessions/{id}/metrics` |
| Barge-in stop time | <150 ms p50 | `metrics.bargeInStop.p50Ms` after a session that includes interruptions |
| Persona/context preserved over ≥15 turns | All four personas hold persona over a long session | `metrics.historyLength` increments correctly; visual transcript reads coherent |
| Mobile path exercised | Chrome desktop, Android Chrome, iOS Safari | Manual run on each device |
| Avatar manifest healthy | Every persona reports `status: "ready"` | `curl /v1/avatars/manifest` |

## 3. Demo Recording Script

1. Open the React app and show `/v1/health` readiness in a sidebar tab.
2. Select **Dr. Chen** and ask a clinical-evidence question by voice.
3. Show the avatar responding with viseme lip sync and skeptical expression.
4. **Speak over the avatar** to trigger barge-in cancellation. Show the latency HUD update.
5. Switch to **Dr. Morrison** and demonstrate persona/voice change mid-session.
6. Open the **on-screen latency HUD** with `firstMouthP50Ms` / `firstMouthP95Ms` visible.
7. Open a mobile viewport (or real device) and run one turn.
8. Open a second browser tab with [`frontend/examples/proxa-echo-host.jsx`](../frontend/examples/proxa-echo-host.jsx) running, importing `<ProxaAvatar />` from the built library.
9. Closing shot: show `docs/INTEGRATION_GUIDE.md` and the requirement-coverage table.

## 4. Final Polish

- [ ] Replace demo video URL placeholder in `README.md`
- [ ] Confirm `LICENSE` is MIT and copyright line is correct
- [ ] Confirm `.env` and `backend/.env` are git-ignored (they are; double-check no leaked keys)
- [ ] Run `pytest -q` in `backend/`  -  all green
- [ ] Run `npm run build && npm run build:lib` in `frontend/`  -  both succeed
- [ ] Pull the four GLB avatars from `frontend/public/avatars/` and confirm they load
- [ ] Tag the submission commit (`v1.0.0-submission`) so the judge URL is stable

## 5. Submission Email/Form Contents

When uploading to the hackathon portal include:

1. GitHub repository URL (public, default branch on the tagged submission commit)
2. Demo video URL (also pinned in `README.md`)
3. Team name: **RTconvAI**
4. Brief abstract (≤200 words)  -  copy from `TECHNICAL_APPROACH.md` §1 Goal + §2 System Overview
