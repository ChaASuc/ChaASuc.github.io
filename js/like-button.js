/**
 * 文章点赞按钮（基于 LeanCloud Class "LikeCounter"，无需服务端）
 * - 每个 URL 对应一条记录，字段：target(文章路径)、count(点赞数)
 * - 同一浏览器用 localStorage 记录已点赞的文章，防止重复刷赞
 * - 点赞数读取失败时静默降级为 0，不影响页面
 *
 * 配置见页面注入的 window.LIKE_CONFIG { appId, appKey, class, apiHost }
 */
(function () {
  'use strict';

  var cfg = window.LIKE_CONFIG;
  if (!cfg || !cfg.appId || !cfg.appKey) {
    console.warn('[like-button] 未配置 LIKE_CONFIG，跳过');
    return;
  }

  var POST_SELECTOR = '.post';
  var posts = document.querySelectorAll(POST_SELECTOR);
  if (!posts.length) return;

  // LeanCloud 国内版 REST API
  var base = (cfg.apiHost || 'https://avoscloud.com') + '/1.1/classes/' + (cfg.className || 'LikeCounter');
  var headers = {
    'X-LC-Id': cfg.appId,
    'X-LC-Key': cfg.appKey,
    'Content-Type': 'application/json'
  };

  function targetOf(post) {
    // 用文章路径作为唯一标识，不带域名，便于迁移
    var canonical = post.getAttribute('data-like-target');
    if (canonical) return canonical;
    var path = location.pathname.replace(/\/index\.html$/, '/');
    return path || '/';
  }

  function storageKey(target) {
    return 'liked:' + target;
  }

  function getCount(target, cb) {
    var url = base + '?where=' + encodeURIComponent(JSON.stringify({ target: target })) + '&limit=1';
    fetch(url, { headers: headers })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        cb(data.results && data.results.length ? (data.results[0].count || 0) : 0, data.results && data.results[0] ? data.results[0].objectId : null);
      })
      .catch(function () { cb(0, null); });
  }

  function createRecord(target, cb) {
    fetch(base, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({ target: target, count: 1 })
    })
      .then(function (r) { return r.json(); })
      .then(function (data) { cb(1, data.objectId); })
      .catch(function () { cb(1, null); });
  }

  function increment(objectId, current, cb) {
    if (!objectId) { cb(current + 1); return; }
    // LeanCloud 原子自增，避免并发丢计数
    fetch(base + '/' + objectId, {
      method: 'PUT',
      headers: headers,
      body: JSON.stringify({ count: { __op: 'Increment', amount: 1 } })
    })
      .then(function (r) { return r.json(); })
      .then(function (data) { cb(typeof data.count === 'number' ? data.count : current + 1); })
      .catch(function () { cb(current + 1); });
  }

  posts.forEach(function (post) {
    var target = targetOf(post);
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'like-button';
    btn.setAttribute('aria-label', '点赞这篇文章');
    btn.innerHTML = '<span class="like-icon" aria-hidden="true">♥</span> <span class="like-label">赞</span> <span class="like-count">…</span>';
    // 插入到文章末尾（如果有 post-reward 则放在它之前）
    var anchor = post.querySelector('.post-reward') || post;
    anchor.parentNode.insertBefore(btn, anchor);

    var countEl = btn.querySelector('.like-count');
    var liked = localStorage.getItem(storageKey(target)) === '1';
    if (liked) btn.classList.add('liked');

    var objectId = null;
    var current = 0;
    getCount(target, function (c, id) {
      current = c;
      objectId = id;
      countEl.textContent = String(current);
    });

    btn.addEventListener('click', function () {
      if (btn.classList.contains('liked')) return;
      if (objectId) {
        increment(objectId, current, function (v) { countEl.textContent = String(v); });
      } else {
        createRecord(target, function (v, id) {
          objectId = id;
          current = v;
          countEl.textContent = String(v);
        });
      }
      btn.classList.add('liked');
      btn.querySelector('.like-label').textContent = '已赞';
      localStorage.setItem(storageKey(target), '1');
    });
  });
})();
