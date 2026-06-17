# pyNetX — interactive architecture site

A single-page, WebGL-powered documentation site for
[pyNetX](https://github.com/jackofsometrades99/pyNetX) that visualizes how the
library works internally: the C++ engine, the asyncio bridge, the shared
ThreadPool, the epoll notification reactors, per-client queues, sockets/FDs and
the data flowing between all of them.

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

```
index.html        all content sections
css/style.css     dark glass theme
js/utils.js       shared three.js helpers (labels, glow, particles, queues, scene host)
js/hero.js        hero: pyNetX core + devices + RPC/notification traffic
js/stack.js       exploded architecture layer cake
js/async.js       animated "life of an await" pipeline (syncs with the step cards)
js/notify.js      epoll reactor / notification queue simulation
js/main.js        scene mounting, scroll reveal, nav, step sync, syntax highlighting
```

Each 3D scene renders only while visible (IntersectionObserver-gated
requestAnimationFrame), so the page stays light while scrolling.
