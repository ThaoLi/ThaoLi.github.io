# Research figures and verified results

These assets come from the researcher's existing Overleaf manuscript, commit `2edf2ce83153adba298055a73c7c7a6c6a990d01` (latest origin verified before this revision). No manuscript edits, new experiments or MiniLoop changes were made.

## Finding 01: empirical trajectories

The four cards redraw the exact probability values in `figures/representative_recurrent_trajectories.json`, corresponding to `representative_recurrent_trajectories.pdf` and Section 4.2 (`sections/04_measurement.tex`). The curves have been restyled to the site's candidate palette, without changing or renormalising their values. `trajectory-data.json` preserves the displayed measurements and identifiers.

Ouro-1.4B, GSM8K: relaxation problem67/rollout0/token60; verification, deliberation and instability identifiers are recorded in the accompanying JSON. Each panel follows four fixed tokens through h0–h3; token identities differ across examples. Stored log-probabilities/entropy and states were float16. The published asset selected examples without using correctness. The operational signals are non-exclusive and include criteria not completely visible in a probability plot; these cards are illustrative empirical examples, not MiniLoop outputs or prevalence estimates.

## Finding 02: replay-derived geometry

`decision-terrain.webp` is a raster rendering of `figures/replayed_decision_terrain.pdf`. It preserves the original four panels; no empirical surface or trajectory was invented. Section `08a_geometry.tex` and Appendix `appendix_stability.tex` document the replay, local linear coordinates, fitted pairwise margins, within-panel height normalisation, and selected token examples. The picture is not a global latent-state landscape. Some examples carry additional operational labels.

The quantitative table transcribes `tab:geometry`: signal/control median-ratio ranges across Ouro-1.4B/2.6B × GSM8K/MATH500. Controls match problem/token type/position/entry entropy where possible; not entry margin or realised crossing. Relative update magnitude is not the same quantity as boundary distance divided by mean update size. These ratios are comparisons against each signal's own controls, not direct comparisons between patterns.

No separately magnitude-matched result was located. Accordingly the page reports the measured distance-in-update-units comparison instead of asserting direct magnitude matching. The exploratory non-crossing-only analysis weakens the deliberation distance contrast; the page retains this sensitivity and does not claim a causal effect of entry geometry.

## Finding 03: readability and adaptive allocation

`sections/07_readability.tex` and `sections/appendix.tex` report problem-grouped held-out natural-prevalence entry-state ROC AUCs on Ouro-1.4B: .751/.959/.707/.805 for relaxation/verification/deliberation/instability. These are not the class-balanced AUCs.

`sections/09_gate.tex`, Table `tab:gate`, reports the 1,539-problem evaluation (1,239 GSM8K +300 MATH500):

| Policy | Accuracy | Average applications | Average layer calls |
|---|---:|---:|---:|
| Full | .837 | 4.00 | 96.0 |
| Fixed 3 | .841 | 3.00 | 72.0 |
| Fixed 2 | .756 | 2.00 | 48.0 |
| Signal gate | .858 | 2.40 | 57.6 |

The gate uses step-specific signal readouts at h1/h2 with thresholds frozen on disjoint development problems. It is distinct from the h0 early-readability demonstration. The 40% saving is in recurrent layer calls, not measured wall-clock speedup. The MATH500 difference has not been separated from answer-parsing effects; the aggregate accuracy difference is not presented as a demonstrated gain.

All displayed trajectory and geometry figures are empirical or replay-derived from existing artifacts. No conceptual replacement was needed. Tables reproduce verified source values rather than creating new experimental claims.
