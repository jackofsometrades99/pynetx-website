# pyNetX — interactive architecture site

A single-page, WebGL-powered documentation site for
[pyNetX](https://github.com/jackofsometrades99/pyNetX) that visualizes how the
library works internally: the C++ engine, the asyncio bridge, the shared
ThreadPool, the epoll notification reactors, per-client queues, sockets/FDs,
notification health events and the data flowing between all of them.

This version of the site has been updated for **pyNetX v2.0.6**.

## v2.0.6 content added

- Stable badge and release timeline updated to `v2.0.6`.
- Hero copy updated for labeled and timestamped health events.
- Latest-feature section updated to explain:
  - `NetconfClient(..., label="...")`
  - `NotificationHealthEvent.timestamp`
  - `NotificationHealthEvent.label`
  - timeout event behavior: `label="None"`
  - `event.as_dict()` returning structured event fields for logs and dashboards
- Constructor/API panel now includes `label="None"`.
- Code examples now pass `label` and show that health events include `timestamp`,
  `label`, hostname, queue counters and drop deltas.
- New **Release testing** section covering:
  - repaired manylinux wheel testing
  - running pytest outside the source tree to verify the installed wheel
  - fake NETCONF-over-SSH integration tests
  - optional real Netopeer2/Sysrepo integration tests
- Release timeline now keeps v2.0.5 as the previous observability release and
  places v2.0.6 as the current stable release.

## Existing architecture content retained

The site still documents and visualizes:

- async-first Python API backed by C++/pybind11
- libssh2 NETCONF-over-SSH sessions
- separate RPC and notification SSH sessions
- global least-loaded C++ ThreadPool
- shared AsyncFutureDispatcher
- Linux epoll notification reactors
- per-client notification queues
- queue-full, drop-summary, queue-recovered and incomplete-notification health events
- awaitable `next_notification_async()`
- GIL-free `next_notification()` wait helper
- sync-flow deprecation notice

## Run it

Any static file server works. ES modules require `http://`; do not open
`index.html` directly with `file://`.

```bash
cd pynetx-website
python3 -m http.server 8080
# open http://localhost:8080
```

three.js v0.160 and Google Fonts are loaded from CDNs, so the first view needs
network access.

## Layout

```text
index.html        all content sections
css/style.css     dark glass theme plus v2.0.6 feature-prism styling
js/utils.js       shared three.js helpers: labels, glow, particles, queues, scene host
js/hero.js        hero: pyNetX core + devices + RPC/notification traffic
js/stack.js       exploded architecture layer cake
js/async.js       animated "life of an await" pipeline, synced with the step cards
js/notify.js      epoll reactor / notification queue simulation
js/latest.js      v2.0.6 labeled health-event, async notification and guard architecture scene
js/main.js        scene mounting, scroll reveal, nav, step sync, syntax highlighting
```

Each 3D scene renders only while visible using `IntersectionObserver`-gated
`requestAnimationFrame`, so the page stays light while scrolling.

## Recommended deploy

For GitHub Pages or any static host, deploy the folder as-is:

```text
pynetx-website/
  index.html
  css/
  js/
  .nojekyll
```

The `.nojekyll` file is intentionally kept so GitHub Pages serves static assets
without Jekyll processing.
