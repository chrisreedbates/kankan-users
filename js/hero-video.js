// Hero narrated video (home page).
// Progressive enhancement: the HTML <video> has native controls and a captions
// track, so it works without this script. With the script, the native controls
// are removed and replaced by: muted autoplay while the video is in view (never
// with prefers-reduced-motion), one play-through (no loop), a Pause/Play/Replay
// button (WCAG 2.2.2), a "Play with sound" toggle, and one caption line under
// the video while muted (text from the <track> cues; nothing is drawn over the
// video). No network calls of its own, no storage, no inline handlers (CSP).
(function () {
  'use strict';

  var RESTART_IF_HEARD_LESS_THAN = 3; // seconds heard with sound

  function init() {
    var fig = document.getElementById('hv');
    var video = document.getElementById('hero-video');
    var cap = document.getElementById('hv-cap');
    var controls = document.getElementById('hv-controls');
    var playBtn = document.getElementById('hv-play');
    var soundBtn = document.getElementById('hv-sound');
    if (!fig || !video || !cap || !controls || !playBtn || !soundBtn) return;

    var playLabel = playBtn.querySelector('.hv-label');
    var soundLabel = soundBtn.querySelector('.hv-label');
    var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

    var userPaused = false;     // the visitor paused: do not resume on scroll
    var scrollPaused = false;   // we paused because it left the view
    var heardWithSound = 0;     // seconds played while unmuted
    var lastTime = 0;

    // Take over from the native controls.
    video.removeAttribute('controls');
    video.muted = true;
    video.loop = false;
    fig.classList.add('is-enhanced');
    controls.hidden = false;
    cap.hidden = false;

    // Captions: keep the track hidden (cues fire, the browser draws nothing)
    // and show the active cue as one line of text under the video.
    var track = null;
    for (var i = 0; i < video.textTracks.length; i++) {
      var t = video.textTracks[i];
      if (t.kind === 'captions' || t.kind === 'subtitles') { track = t; break; }
    }
    function showCue() {
      var text = '';
      if (track && track.activeCues && track.activeCues.length) {
        var parts = [];
        for (var j = 0; j < track.activeCues.length; j++) parts.push(track.activeCues[j].text);
        text = parts.join(' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
      }
      cap.textContent = text;
    }
    if (track) {
      track.mode = 'hidden';
      track.addEventListener('cuechange', showCue);
    }

    function ended() { return video.ended; }

    function render() {
      var state = ended() ? 'replay' : (video.paused ? 'play' : 'pause');
      playBtn.classList.toggle('is-play', state === 'play');
      playBtn.classList.toggle('is-replay', state === 'replay');
      playLabel.textContent = playBtn.getAttribute('data-' + state) || state;

      var on = !video.muted;
      soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      soundLabel.textContent = soundBtn.getAttribute(on ? 'data-on' : 'data-off');
      cap.classList.toggle('is-off', on);

      fig.classList.toggle('is-ended', ended());
      fig.classList.toggle('is-idle', video.paused || ended());
    }

    function play() {
      var p = video.play();
      if (p && p.catch) p.catch(function () { render(); });
    }

    function togglePlay() {
      if (ended()) { video.currentTime = 0; userPaused = false; play(); }
      else if (video.paused) { userPaused = false; play(); }
      else { userPaused = true; video.pause(); }
    }

    playBtn.addEventListener('click', togglePlay);
    video.addEventListener('click', togglePlay);

    soundBtn.addEventListener('click', function () {
      if (video.muted) {
        video.muted = false;
        if (ended() || heardWithSound < RESTART_IF_HEARD_LESS_THAN) video.currentTime = 0;
        userPaused = false;
        if (video.paused) play();
      } else {
        video.muted = true;
      }
      render();
    });

    video.addEventListener('timeupdate', function () {
      var now = video.currentTime;
      var d = now - lastTime;
      if (!video.muted && !video.paused && d > 0 && d < 1) heardWithSound += d;
      lastTime = now;
    });
    video.addEventListener('seeked', function () { lastTime = video.currentTime; });
    ['play', 'playing', 'pause', 'ended', 'volumechange'].forEach(function (ev) {
      video.addEventListener(ev, render);
    });

    // Autoplay (muted) only while in view, only once, never with reduced motion.
    function autoplayAllowed() { return !reduce.matches && !userPaused; }

    function onView(visible) {
      if (visible) {
        if (ended()) return;
        if (scrollPaused || (video.currentTime === 0 && autoplayAllowed())) {
          scrollPaused = false;
          if (!userPaused) play();
        }
      } else if (!video.paused) {
        scrollPaused = true;
        video.pause();
      }
    }

    function observe() {
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
          onView(entries[entries.length - 1].isIntersecting);
        }, { threshold: 0.5 }).observe(video);
      } else if (autoplayAllowed()) {
        play();
      }
    }

    render();
    // Start after the page has loaded so the video does not compete with it.
    if (document.readyState === 'complete') observe();
    else window.addEventListener('load', observe);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
