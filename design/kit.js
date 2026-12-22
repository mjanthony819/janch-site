/* ============================================================
   Kit — motion layer.

   Libraries from the reference list:
     Motion      (motiondivision/motion)  entrance + scroll-linked hero
     anime.js    (juliangarnier/anime)    per-column phase for the band
     shifty      (jeremyckahn/shifty)     counting numbers in the stats strip

   The band itself is drawn by hand: a low-resolution liquid field is
   computed per pixel, then upscaled so it stays soft, and sliced into
   vertical columns with hairline gaps — the one move that carries the
   whole reference.
   ============================================================ */
(function () {
  'use strict';

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- nav state ---------------- */
  var nav = document.querySelector('.nav');
  if (nav) {
    var onScroll = function () {
      if (window.scrollY > 24) nav.classList.add('on');
      else nav.classList.remove('on');
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------------- the liquid band ---------------- */
  var cv = document.getElementById('band');
  if (cv && cv.getContext) {
    var ctx = cv.getContext('2d');
    var PAL = {
      /* deep ember -> vermilion -> peach -> cream (Janch) */
      janch: [[6, 4, 4], [26, 8, 6], [88, 22, 10], [190, 58, 26], [255, 124, 84], [252, 214, 186]],
      /* deep moss -> lime -> chartreuse -> pale (SoundCue) */
      soundcue: [[5, 8, 5], [18, 40, 14], [72, 132, 44], [150, 206, 74], [214, 240, 150], [244, 250, 232]]
    };
    /* the reference band is iridescent: warm in one stretch, cool in the next.
       two palettes blended by a slow wave gives that, without a video asset. */
    var PAL2 = {
      janch: [[5, 5, 9], [14, 12, 26], [46, 32, 86], [96, 64, 160], [162, 142, 212], [238, 238, 246]],
      soundcue: [[5, 8, 9], [10, 26, 30], [24, 76, 84], [60, 150, 150], [152, 214, 206], [238, 250, 248]]
    };
    var pal = PAL[cv.dataset.pal] || PAL.janch;
    var pal2 = PAL2[cv.dataset.pal] || PAL2.janch;

    var LOW_W = 340, LOW_H = 120;
    var off = document.createElement('canvas');
    off.width = LOW_W; off.height = LOW_H;
    var octx = off.getContext('2d');
    var frame = octx.createImageData(LOW_W, LOW_H);
    var data = frame.data;

    var cols = [], N = 0, gap = 3, dpr = 1;

    function layout() {
      var w = cv.clientWidth || 1440;
      var h = cv.clientHeight || 232;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      N = w < 720 ? 7 : 14;
      gap = (w < 720 ? 2 : 3) * dpr;
      cols = [];
      for (var i = 0; i < N; i++) {
        cols.push({ p: (i * 0.137) % 1, speed: 0.55 + (i % 5) * 0.09, dir: i % 2 ? -1 : 1 });
      }
      bindAnime();
      if (reduce) draw(0);
    }

    function ramp(p, t) {
      t = t - Math.floor(t);
      var x = t * (p.length - 1);
      var i = Math.min(p.length - 2, Math.floor(x));
      var f = x - i, a = p[i], b = p[i + 1];
      return [
        a[0] + (b[0] - a[0]) * f,
        a[1] + (b[1] - a[1]) * f,
        a[2] + (b[2] - a[2]) * f
      ];
    }

    function draw(t) {
      var px = data, o = 0;
      for (var y = 0; y < LOW_H; y++) {
        var v = y / LOW_H;
        for (var x = 0; x < LOW_W; x++) {
          var u = x / LOW_W;
          var c = Math.min(N - 1, Math.floor(u * N));
          var col = cols[c];
          var ph = col.p * 6.2832 + c * 0.42;

          /* one continuous liquid field across the whole band, so the
             colour flows through the column gaps instead of repeating */
          var w = 0.62 * Math.sin(u * 3.6 + t * 0.26)
                + 0.40 * Math.sin(v * 2.4 - t * 0.32 + u * 2.0)
                + 0.22 * Math.sin((u * 2.4 - v * 1.6) + t * 0.44);

          var s = v * 2.05 + w * 0.50 + 0.05 * Math.sin(u * 6.0 + t * 0.18);

          /* soft specular ribbons riding the warp */
          var spec = Math.pow(Math.max(0, Math.sin((s * 1.5 + 0.18) * 3.14159)), 9);

          var warm = ramp(pal, s), cool = ramp(pal2, s + 0.18);
          var k = 0.5 + 0.5 * Math.sin(u * 2.4 + t * 0.16);
          k = k * k * (3 - 2 * k) * 0.62;

          /* held low on purpose: the band is a texture, not a picture */
          var q = 0.60 + 0.10 * Math.sin(u * 1.7 - t * 0.12);
          var rgb = [
            (warm[0] * (1 - k) + cool[0] * k) * q,
            (warm[1] * (1 - k) + cool[1] * k) * q,
            (warm[2] * (1 - k) + cool[2] * k) * q
          ];
          var lift = spec * 26 + 2;
          px[o++] = Math.min(200, rgb[0] + lift) * 0.86 + 1.5;
          px[o++] = Math.min(200, rgb[1] + lift) * 0.86 + 1.5;
          px[o++] = Math.min(200, rgb[2] + lift) * 0.86 + 2;
          px[o++] = 255;
        }
      }
      octx.putImageData(frame, 0, 0);

      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(off, 0, 0, LOW_W, LOW_H, 0, 0, cv.width, cv.height);

      /* hairline gaps between columns */
      var cw = cv.width / N;
      ctx.fillStyle = '#08080a';
      for (var i = 1; i < N; i++) {
        ctx.fillRect(Math.round(i * cw - gap / 2), 0, gap, cv.height);
      }
    }

    var animeBound = false;
    function bindAnime() {
      if (animeBound || reduce || !window.anime || !window.anime.animate) return;
      animeBound = true;
      cols.forEach(function (col, i) {
        var from = col.p;
        var to = from + 1;
        window.anime.animate(col, {
          p: [from, to],
          duration: 4200 + (i % 5) * 520,
          delay: i * 80,
          loop: true,
          direction: 'alternate',
          ease: 'inOutSine'
        });
      });
    }

    var start = null;
    function tick(ts) {
      if (start === null) start = ts;
      var t = (ts - start) / 1000;
      if (!animeBound) {
        /* fallback when anime.js is unavailable: the same stagger, in JS */
        for (var i = 0; i < cols.length; i++) {
          cols[i].p = (i * 0.137 + 0.5 + 0.5 * Math.sin(t * cols[i].speed * 0.9 + i * 0.8)) % 1;
        }
      }
      draw(t);
      if (!reduce) requestAnimationFrame(tick);
    }

    layout();
    var rt = null;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(layout, 180);
    });
    if (reduce) draw(0);
    else requestAnimationFrame(tick);
  }

  /* ---------------- entrance + scroll (Motion) ---------------- */
  (function () {
    if (reduce || !window.Motion) return;
    var M = window.Motion;
    if (!M.animate) return;
    var root = document.documentElement;
    try {
      root.classList.add('motion');

      M.animate('.eyebrow .pill', { opacity: [0, 1], y: [10, 0] },
        { delay: M.stagger(0.08), duration: 0.7, easing: [0.22, 1, 0.36, 1] });

      M.animate('h1 .ln', { opacity: [0, 1], y: ['1.06em', 0] },
        { delay: M.stagger(0.1, { start: 0.1 }), duration: 1.05, easing: [0.16, 1, 0.3, 1] });

      M.animate('.hero-note', { opacity: [0, 1] }, { delay: 0.42, duration: 0.9, easing: 'ease-out' });

      M.animate('.hero-actions .btn, .hero-facts > span', { opacity: [0, 1], y: [12, 0] },
        { delay: M.stagger(0.06, { start: 0.34 }), duration: 0.8, easing: [0.22, 1, 0.36, 1] });

      /* hero eases back as the band comes up */
      if (M.scroll) {
        M.scroll(
          M.animate('.hero .wrap', { opacity: [1, 0.18], y: [0, -70] }, { easing: 'linear' }),
          { target: document.querySelector('.hero'), offset: ['start start', 'end start'] }
        );
      }

      Array.prototype.forEach.call(document.querySelectorAll('.sec, .cta'), function (sec) {
        var items = sec.querySelectorAll('[data-rv]');
        if (!items.length) return;
        M.inView(sec, function () {
          M.animate(items, { opacity: [0, 1], y: [18, 0] },
            { delay: M.stagger(0.055), duration: 0.78, easing: [0.22, 1, 0.36, 1] });
        }, { amount: 0.1, margin: '0px 0px -6% 0px' });
      });
    } catch (e) {
      root.classList.remove('motion');
    }
  })();

  /* ---------------- counting numbers (shifty) ---------------- */
  (function () {
    if (reduce || !window.shifty || !window.shifty.Tweenable) return;
    var M = window.Motion;
    var nodes = document.querySelectorAll('[data-count]');
    if (!nodes.length) return;

    Array.prototype.forEach.call(nodes, function (el) {
      var to = parseFloat(el.dataset.count) || 0;
      var dec = parseInt(el.dataset.dec || '0', 10);
      var pre = el.dataset.pre || '';
      var suf = el.dataset.suf || '';
      var tw = new window.shifty.Tweenable({ n: 0 });
      var render = function (state) {
        var v = state.n;
        var s = dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-US');
        el.textContent = pre + s + suf;
      };
      render({ n: 0 });
      var go = function () {
        tw.tween({
          from: { n: 0 }, to: { n: to },
          duration: 1200, easing: 'easeOutQuart', render: render
        });
      };
      if (M && M.inView) M.inView(el, go, { amount: 0.6 });
      else go();
    });
  })();
})();
