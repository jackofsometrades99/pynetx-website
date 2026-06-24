# pyNetX — interactive architecture site

A single-page, WebGL-powered documentation site for
[pyNetX](https://github.com/jackofsometrades99/pyNetX) that visualizes how the
library works internally: the C++ engine, the asyncio bridge, the shared
ThreadPool, the epoll notification reactors, per-client queues, sockets/FDs,
notification health events and the data flowing between all of them.

This version of the site has been updated for **pyNetX v2.0.5**.

## v2.0.5 content added

- Stable badge and release timeline updated to `v2.0.5`.
- New 3D “health plane” illustration for:
  - `NotificationHealthEvent`
  - `next_notification_event()` / `next_notification_event_async()`
  - `next_notification_async()`
  - early GIL release in `next_notification()`
  - incomplete-notification guards: `notif_incomplete_max_kb` and `notif_incomplete_timeout`
  - queue-full drop health events controlled by `notif_drop_event_threshold`
- Updated notification architecture copy to explain health events and awaitable
  notification queue reads.
- Added sync-flow deprecation notice: explicit `*_sync` flow APIs remain for
  compatibility but are deprecated in favor of the async API. Common/helper APIs
  such as `next_notification()`, `next_notification_async()`, queue inspection,
  event-stream APIs and global configuration functions are not deprecated.

## Run it

Any static file server works (ES modules require http://, not file://):

```bash
cd pynetx-website
python3 -m http.server 8080
# open http://localhost:8080
```

three.js (v0.160) and Google Fonts are loaded from CDNs, so the first view
needs network access.

## Layout

```text
index.html        all content sections
css/style.css     dark glass theme plus v2.0.5 feature-prism styling
js/utils.js       shared three.js helpers (labels, glow, particles, queues, scene host)
js/hero.js        hero: pyNetX core + devices + RPC/notification traffic
js/stack.js       exploded architecture layer cake
js/async.js       animated "life of an await" pipeline (syncs with the step cards)
js/notify.js      epoll reactor / notification queue simulation
js/latest.js      v2.0.5 health-event, async notification and guard architecture scene
js/main.js        scene mounting, scroll reveal, nav, step sync, syntax highlighting
```

Each 3D scene renders only while visible (IntersectionObserver-gated
requestAnimationFrame), so the page stays light while scrolling.
