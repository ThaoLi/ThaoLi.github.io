# Website analytics

Umami Cloud website ID: `30775290-0bf2-47bd-bf30-ddb0fc09be97` (public tracking ID, not a credential).

## Loading and privacy

The homepage and `/miniloop/` load `js/analytics.js` with `defer`. This independent bootstrap inserts **one** asynchronous/deferred `https://cloud.umami.is/script.js` only on `https://thaoli.github.io`, after checking Do Not Track and `umami.disabled`. It copies these official attributes to the actual tracker: `data-website-id`, `data-domains="thaoli.github.io"`, `data-exclude-search="true"`, `data-exclude-hash="true"`, `data-do-not-track="true"`. Native automatic pageviews stay enabled; no manual pageview calls are added. Hash-only navigation does not produce a new pageview.

The official `data-before-send` hook checks the same exclusion settings on every payload. It removes query/hash values, keeps only the referring origin for external referrers, and allows only the event names below. Custom event data contain only the allowlisted `control` category for `demo_control_change`. No parameter values, hidden states, outputs, trajectories, recipient email, clicked destination URL, Distinct ID, or custom visitor fingerprint are submitted. Referrer, country, browser/device and other normal Umami metrics remain native Umami data.

Umami uses cookie-free anonymous session identification; this is not a claim of absolute anonymity. IP addresses are processed by the service to derive its normal session/location metrics, and operational infrastructure can process connection information. This site adds no identifier, session replay, heatmap, error capture or performance tracking.

Blocked or offline analytics never prevent page navigation, PDF opening/downloading, rendering or inference. Before the tracker loads, at most 32 custom events wait in memory for at most 10 seconds; load flushes them once, error/expiry discards them. There is no retry loop, polling, persistent event storage or extra backend. If a click leaves the page before the tracker is available, it may be lost; analytics are best-effort.

## Exact event definitions

“Once per visit” here means **once per HTML document lifetime**, including its restored back/forward-cache lifetime; a full reload/new document can record again. Umami's native Visits/Visitors have their own definitions.

`demo_view` requires at least **30% of the actual workspace area** inside the viewport. The other four view events retain their **10% target-area** threshold. All five require continuous visibility for **1 second**, with the document visible. Leaving the viewport or hiding the document resets the dwell timer. They use IntersectionObserver and the existing DOM, never a navigation click. No IntersectionObserver means these optional view events are omitted.

| Event | Definition |
|---|---|
| `demo_view` | Once: at least 30% of the actual `#mini-workspace` controls/charts region meets the one-second visibility rule, not the MiniLoop introduction. |
| `demo_interact` | Once: first trusted user operation that changes an effective parameter in `window.miniLoop.state`. |
| `demo_control_change` | Every completed valid adjustment; its only data property is `control`. A pointer/touch slider gesture commits on release/cancel; a keyboard adjustment commits on key release (held-key repeats are grouped); assistive input commits on native change/blur. Returning to the original effective value is not counted. |
| `demo_engaged` | Once: the third completed valid parameter adjustment. |
| `findings_view` | Once: `#findings` meets the visibility rule. |
| `finding_01_view` | Once: the existing article labelled by `#f2-title` meets the visibility rule. |
| `finding_02_view` | Once: the existing article labelled by `#f3-title` meets the visibility rule. |
| `open_questions_view` | Once: `#agenda` meets the visibility rule. |
| `cv_open` | Each trusted activation of the original CV (PDF) link; its `_blank` behavior remains. |
| `cv_download` | Each trusted activation of Download, pointing to the unchanged same-origin PDF with HTML `download`. This means **download requested**, not completed. |
| `email_click` | Each trusted activation of the Contact email link, with no email property. |
| `reference_click` | Each trusted activation of an external paper-title link in the References list. Internal superscript anchor navigation is not counted. |
| `research_sources_click` | Each trusted activation of Figure and result sources. |

`control` values: `initial_confidence`, `initial_candidate`, `recurrent_depth`, `update_size`, `start_node`, `graph_structure`, `requested_hops`, `entry_mode`, `model_checkpoint`, `alternative_weights`, `per_loop_update_size`, `counterfactual_enabled`, `counterfactual_hops`, `reset`.

Control snapshots are read only, kept briefly in memory, and never transmitted. Choosing Custom graph without changing edges does not count. Natural Entry when already natural, Reset when nothing changes, disabled intervention parameters, inactive counterfactual hops, hover/pinning, details expansion, initialization/rendering and synthetic DOM events do not count. A reset or global update that changes multiple parameters counts as one completed user adjustment. Actual mouse, touch, keyboard and assistive native input/change events are supported.

## Exclude your own browser

Open **your website** (`https://thaoli.github.io/`) and its browser developer console. Before further browsing, run:

```js
localStorage.setItem('umami.disabled', '1');
location.reload();
```

Restore tracking:

```js
localStorage.removeItem('umami.disabled');
location.reload();
```

This is per browser profile and origin; repeat for other browsers/devices. It also excludes custom events. Enabling a browser's Do Not Track prevents this bootstrap from loading the tracker. A browser that prevents localStorage access is treated as opted out. There is no public administrator UI.

## Read the dashboard

In Umami Cloud, select this website and a date range. Use the website overview for native **Visitors** (unique visitors), **Visits**, **Views/Pageviews** and **Visit duration**. Use the referrer, country, device and browser breakdowns (or the corresponding filters/Breakdown report). Duration is a native estimate based on the timing of recorded activity, not an independently measured attention timer; a visit without later activity cannot reveal exact time spent. Do not infer full-world identities from unique-visitor counts.

Open the website's **Events** page to inspect each event. Its **Properties** tab breaks down `demo_control_change` by `control`. Filter separately by `cv_open` and `cv_download` to compare total activations; these are not necessarily distinct people and downloads are not confirmed file completions.

Under **Funnel**, create an insight with ordered steps such as Viewed page `/` → Triggered event `demo_view` → `demo_interact` → `demo_engaged`. Choose a window such as 30 minutes and leave **Strict order off**, since `demo_control_change` and view events can occur between these milestones. Alternative funnels: `findings_view` → `finding_01_view` → `finding_02_view`, or `demo_engaged` → `cv_open`. Use `/miniloop/` as a separate entry page/filter when appropriate. A fast interaction can precede the one-second `demo_view`, and a reader may go straight to a later section; ordered funnel drop-off is not proof that those visitors never interacted/read.

No dashboard account or share URL is bundled. A successful browser request/HTTP response is transport evidence, not confirmation that a particular dashboard row has appeared.

## Verification without production traffic

Serve locally normally: no external tracker is loaded or sent from localhost. Integration tests can map `https://thaoli.github.io` to local files in an isolated browser context, serve the official tracker from a saved test fixture, and mock **all** analytics collection requests. Never let that test context contact a real collector. This tests the production host guard and official automatic pageview/hash behavior without polluting the real site. Use actual browser input for trusted event tests; `dispatchEvent`/scripted control synchronization must produce no custom interaction events.

Official documentation:

- [Tracker configuration](https://docs.umami.is/docs/tracker-configuration)
- [Track events](https://docs.umami.is/docs/track-events)
- [Tracker functions](https://docs.umami.is/docs/tracker-functions)
- [Exclude my own visits](https://docs.umami.is/docs/exclude-my-own-visits)
- [Funnel](https://docs.umami.is/docs/funnel)
- [Metric definitions](https://docs.umami.is/docs/metric-definitions)
