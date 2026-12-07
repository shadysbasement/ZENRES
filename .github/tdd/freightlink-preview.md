# FreightLink preview validation

Journeys derived from the request: understand the next-load concept, explore stages at your own pace, compare sample outcomes, switch corridors, and play or replay the journey.

## Evidence

- RED: `npm run test -w @zevra/web-public -- src/lib/components/FreightCorridor.test.ts` executed and failed because the preview lacked the labelled interactive region.
- GREEN: the same command passed after implementation.
- `npm test`: all 37 tests passed across both apps.
- `npm run check`: both apps reported 0 errors and 0 warnings.
- `npm run lint:palette`: passed.
- `npm run build`: both apps built successfully. Existing three.js chunk-size warnings remain.
- `git diff --check`: passed.

| Guarantee | Test | Result |
| --- | --- | --- |
| Initial HTML explains sample status and exposes journey and comparison controls | `src/lib/components/FreightCorridor.test.ts` | Passed |
| Navigation, outcome switching, corridor reset, replay, pause, responsive overflow and reduced-motion playback | `tests/freightlink.spec.ts` | Added; execution blocked by environment |

Playwright could not start its local server: `listen EPERM: operation not permitted ::1:4173`. A separate in-process request-routing attempt also could not launch Chromium: `sandbox_host_linux.cc:41 ... Operation not permitted`. Browser behavior and visual layout therefore remain unverified locally; CI should run the committed Playwright tests. No coverage percentage was measured; the project has no configured coverage script. No git checkpoints were created, following the workspace instruction against partner git writes.
