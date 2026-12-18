(function () {
  "use strict";

  var STORAGE_KEY = "ink-pine-theme";

  function parseList(raw) {
    return (raw || "")
      .split("|")
      .map(function (item) {
        return item.trim();
      })
      .filter(Boolean);
  }

  function preloadImage(url) {
    return new Promise(function (resolve) {
      if (!url) {
        resolve(false);
        return;
      }
      var img = new Image();
      img.decoding = "async";
      img.onload = function () {
        if (typeof img.decode === "function") {
          img.decode().then(
            function () {
              resolve(true);
            },
            function () {
              resolve(true);
            }
          );
        } else {
          resolve(true);
        }
      };
      img.onerror = function () {
        resolve(false);
      };
      img.src = url;
    });
  }

  function initThemeToggle(onThemeChange) {
    var btn = document.getElementById("theme-toggle");
    var label = document.getElementById("theme-label");

    function applyTheme(nextTheme, notify) {
      document.documentElement.setAttribute("data-theme", nextTheme);
      try {
        localStorage.setItem(STORAGE_KEY, nextTheme);
      } catch (_err) {
        // Ignore storage quota / privacy mode errors
      }
      if (label) {
        label.textContent = nextTheme === "rice-paper" ? "Ink Wash" : "Rice Paper";
      }
      if (notify && typeof onThemeChange === "function") {
        onThemeChange(nextTheme);
      }
    }

    var initial = document.documentElement.getAttribute("data-theme") || "rice-paper";
    applyTheme(initial, false);

    if (btn) {
      btn.addEventListener("click", function () {
        var current = document.documentElement.getAttribute("data-theme") || "rice-paper";
        applyTheme(current === "rice-paper" ? "ink-wash" : "rice-paper", true);
      });
    }

    return initial;
  }

  function createBackdropController(root, initialTheme) {
    var layers = [
      root.querySelector('[data-layer="0"]'),
      root.querySelector('[data-layer="1"]')
    ];
    if (!layers[0] || !layers[1]) return null;

    var framesByTheme = {
      "rice-paper": parseList(root.dataset.riceFrames),
      "ink-wash": parseList(root.dataset.inkFrames)
    };

    var intervalSec = Number.parseFloat(root.dataset.intervalSeconds || "30");
    var intervalMs = Math.max(5, Number.isFinite(intervalSec) ? intervalSec : 30) * 1000;

    var transitionMs = Number.parseInt(root.dataset.transitionMs || "2600", 10);
    if (Number.isFinite(transitionMs) && transitionMs >= 0) {
      root.style.setProperty("--backdrop-transition", transitionMs + "ms");
    }

    var birdLookMs = Number.parseInt(root.dataset.birdLookMs || "3200", 10);
    if (!Number.isFinite(birdLookMs) || birdLookMs < 600) {
      birdLookMs = 3200;
    }

    var ART_W = 1344;
    var ART_H = 756;
    var BIRDS = {
      upper: { xMin: 1068, xMax: 1255, yMin: 100, yMax: 290, frames: [0, 3] },
      lower: { xMin: 958, xMax: 1194, yMin: 338, yMax: 568, frames: [0, 1] }
    };
    var birdIds = ["upper", "lower"];
    var birdEls = {
      upper: root.querySelector('[data-bird="upper"]'),
      lower: root.querySelector('[data-bird="lower"]')
    };
    var birdUrls = {
      "rice-paper": {
        upper: (root.dataset.riceBirdUpper || "").trim(),
        lower: (root.dataset.riceBirdLower || "").trim()
      },
      "ink-wash": {
        upper: (root.dataset.inkBirdUpper || "").trim(),
        lower: (root.dataset.inkBirdLower || "").trim()
      }
    };
    var birdTimers = { upper: null, lower: null };

    var motionQuery = window.matchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

    var activeTheme = framesByTheme[initialTheme] ? initialTheme : "rice-paper";
    var frameIndex = 0;
    var activeLayerIndex = 0;
    var timerId = null;
    var requestSeq = 0;

    function getFrames(theme) {
      var list = framesByTheme[theme];
      if (list && list.length > 0) return list;
      return framesByTheme["rice-paper"] || [];
    }

    function getBirdUrl(theme, birdId) {
      var map = birdUrls[theme] || birdUrls["rice-paper"];
      return map && map[birdId] ? map[birdId] : "";
    }

    function isBirdPresent(birdId, idx) {
      var spec = BIRDS[birdId];
      return Boolean(spec && spec.frames.indexOf(idx) !== -1);
    }

    function clearBirdLook(birdId) {
      if (birdTimers[birdId] !== null) {
        window.clearTimeout(birdTimers[birdId]);
        birdTimers[birdId] = null;
      }
      if (birdEls[birdId]) {
        birdEls[birdId].classList.remove("is-looking");
      }
    }

    function clearAllBirdLooks() {
      birdIds.forEach(clearBirdLook);
    }

    function syncBirdOverlays(theme) {
      birdIds.forEach(function (birdId) {
        var el = birdEls[birdId];
        var url = getBirdUrl(theme, birdId);
        if (!el || !url) return;
        preloadImage(url).then(function (ok) {
          if (ok && activeTheme === theme) {
            el.style.backgroundImage = 'url("' + url + '")';
          }
        });
      });
    }

    function triggerBirdLook(birdId) {
      var el = birdEls[birdId];
      if (!el || !isBirdPresent(birdId, frameIndex)) return;
      var url = getBirdUrl(activeTheme, birdId);
      if (!url) return;

      if (birdTimers[birdId] !== null) {
        window.clearTimeout(birdTimers[birdId]);
        birdTimers[birdId] = null;
      }

      if (!el.style.backgroundImage) {
        el.style.backgroundImage = 'url("' + url + '")';
      }

      preloadImage(url).then(function (ok) {
        if (!ok || !isBirdPresent(birdId, frameIndex)) return;
        el.style.backgroundImage = 'url("' + url + '")';
        el.classList.add("is-looking");
        birdTimers[birdId] = window.setTimeout(function () {
          birdTimers[birdId] = null;
          el.classList.remove("is-looking");
        }, birdLookMs);
      });
    }

    function isInteractiveTarget(target) {
      return Boolean(
        target &&
          typeof target.closest === "function" &&
          target.closest('a, button, input, textarea, select, label, summary, [role="button"], pre, code')
      );
    }

    function hitTestBird(clientX, clientY) {
      var rect = layers[0].getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return null;

      var scale = Math.max(rect.width / ART_W, rect.height / ART_H);
      var drawW = ART_W * scale;
      var drawH = ART_H * scale;
      var imgLeft = rect.right - drawW;
      var imgTop = rect.bottom - drawH;
      var imgX = (clientX - imgLeft) / scale;
      var imgY = (clientY - imgTop) / scale;

      for (var i = 0; i < birdIds.length; i++) {
        var birdId = birdIds[i];
        if (!isBirdPresent(birdId, frameIndex)) continue;
        var box = BIRDS[birdId];
        if (imgX >= box.xMin && imgX <= box.xMax && imgY >= box.yMin && imgY <= box.yMax) {
          return birdId;
        }
      }
      return null;
    }

    function showUrl(url, immediate) {
      if (!url) return;
      var seq = ++requestSeq;

      preloadImage(url).then(function (ok) {
        if (!ok || seq !== requestSeq) return;

        var currentLayer = layers[activeLayerIndex];
        var nextLayerIndex = activeLayerIndex === 0 ? 1 : 0;
        var nextLayer = layers[nextLayerIndex];

        if (immediate || (motionQuery && motionQuery.matches)) {
          currentLayer.style.backgroundImage = 'url("' + url + '")';
          currentLayer.classList.add("is-visible");
          nextLayer.classList.remove("is-visible");
          return;
        }

        nextLayer.style.backgroundImage = 'url("' + url + '")';

        window.requestAnimationFrame(function () {
          if (seq !== requestSeq) return;
          window.requestAnimationFrame(function () {
            if (seq !== requestSeq) return;
            nextLayer.classList.add("is-visible");
            currentLayer.classList.remove("is-visible");
            activeLayerIndex = nextLayerIndex;
          });
        });
      });
    }

    function warmNextFrame() {
      var frames = getFrames(activeTheme);
      if (frames.length <= 1) return;
      var nextUrl = frames[(frameIndex + 1) % frames.length];
      preloadImage(nextUrl);
    }

    function scheduleWarmup() {
      var run = function () {
        warmNextFrame();
      };
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(run, { timeout: 4000 });
      } else {
        window.setTimeout(run, 2000);
      }
    }

    function advance() {
      var frames = getFrames(activeTheme);
      if (frames.length <= 1) return;
      var nextIndex = (frameIndex + 1) % frames.length;
      birdIds.forEach(function (birdId) {
        if (!isBirdPresent(birdId, nextIndex)) {
          clearBirdLook(birdId);
        }
      });
      frameIndex = nextIndex;
      showUrl(frames[frameIndex], false);
      scheduleWarmup();
    }

    function stopTimer() {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
    }

    function startTimer() {
      stopTimer();
      var frames = getFrames(activeTheme);
      if (frames.length <= 1) return;
      if (document.hidden) return;
      if (motionQuery && motionQuery.matches) return;
      timerId = window.setInterval(advance, intervalMs);
    }

    function setTheme(nextTheme) {
      var resolved = framesByTheme[nextTheme] ? nextTheme : "rice-paper";
      if (resolved === activeTheme) return;
      activeTheme = resolved;
      var frames = getFrames(activeTheme);
      if (frames.length === 0) return;
      frameIndex = frameIndex % frames.length;
      syncBirdOverlays(activeTheme);
      showUrl(frames[frameIndex], false);
      scheduleWarmup();
      startTimer();
    }

    // Ensure initial frame is set even if inline script didn't run
    var initialFrames = getFrames(activeTheme);
    if (initialFrames.length > 0 && !layers[0].style.backgroundImage) {
      layers[0].style.backgroundImage = 'url("' + initialFrames[0] + '")';
    }

    syncBirdOverlays(activeTheme);
    scheduleWarmup();
    startTimer();

    document.addEventListener("mousemove", function (event) {
      if (isInteractiveTarget(event.target)) {
        document.body.classList.remove("is-bird-hover");
        return;
      }
      var hoveredBird = hitTestBird(event.clientX, event.clientY);
      document.body.classList.toggle("is-bird-hover", Boolean(hoveredBird));
    });

    document.addEventListener("click", function (event) {
      if (event.button !== 0) return;
      if (isInteractiveTarget(event.target)) return;
      if (window.getSelection && window.getSelection().toString().trim().length > 0) return;
      var clickedBird = hitTestBird(event.clientX, event.clientY);
      if (clickedBird) {
        triggerBirdLook(clickedBird);
      }
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        stopTimer();
      } else {
        startTimer();
      }
    });

    if (motionQuery) {
      var handleMotionChange = function () {
        if (motionQuery.matches) {
          stopTimer();
        } else {
          startTimer();
        }
      };
      if (typeof motionQuery.addEventListener === "function") {
        motionQuery.addEventListener("change", handleMotionChange);
      } else if (typeof motionQuery.addListener === "function") {
        motionQuery.addListener(handleMotionChange);
      }
    }

    window.addEventListener(
      "pagehide",
      function () {
        stopTimer();
        clearAllBirdLooks();
      },
      { once: true }
    );

    return {
      setTheme: setTheme,
      next: advance
    };
  }

  function boot() {
    var root = document.getElementById("ink-backdrop");
    var controller = null;

    var initialTheme = initThemeToggle(function (nextTheme) {
      if (controller) {
        controller.setTheme(nextTheme);
      }
    });

    if (root) {
      controller = createBackdropController(root, initialTheme);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
