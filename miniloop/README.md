# MiniLoop — Exploring Learned Recurrent Computation

A 9,700-parameter, shared-block causal Transformer trained from scratch on symbolic multi-hop relational tasks. Inference uses the unchanged MiniLoop V0.2 Vanilla JavaScript / Float32Array engine and FP32 assets. No server inference or external ML runtime is used.

Balanced Seed 44 is the demonstration default; this presentation choice does not reselect a scientific benchmark. Advanced Settings retains all six previously trained checkpoints. No training, weight, architecture, intervention or inference changes were made for this integration.

Loop 0 is the first complete shared-block application. Loop 5 is the six-application supervision depth. Later computation is exploratory and may make correct predictions incorrect. The reference graph answer is computed independently and is used only for display and scoring.

Changing initial confidence uses the existing minimum-norm QUERY representation intervention. Update size applies to the entire sequence state. The complete 17-state trace is cached; changing the displayed prefix or inspected loop does not run a new inference. Outputs are not corrected or smoothed using the answer.

Natural Entry restores the unmodified first-block representation. Reset restores the demonstration settings. These settings do not represent a claim about typical behaviour. The demonstration does not reproduce the larger Ouro study's operational modes or empirical results.

Visual identity and compact interaction layout follow the earlier public research playground. The relation graph, actual QUERY activations, probability bars and trajectories are rendered from the task and genuine model tensors.

Recoverable pre-integration website: commit `d03a2a19430abd95a0dc6f912c080699fc12d723`. Earlier hand-designed playground reference: `5988efa4acaf1638203487a49290425cea2265f4`. Both remain in Git history.
