/*
 * Kangesah homepage behaviour
 *
 * The HTML is the default source of content. This script leaves that content
 * alone unless RestDB returns a non-empty value for the matching field.
 */
(() => {
  'use strict';

  const byId = (id) => document.getElementById(id);

  function setTextFromRecord(id, value) {
    const element = byId(id);

    // Do not erase the text already written in index.html with empty DB fields.
    if (!element || value === null || value === undefined) return;

    const text = String(value).trim();
    if (text) element.textContent = text;
  }

  function splitInterests(value) {
    if (Array.isArray(value)) {
      return value.map((item) => String(item).trim()).filter(Boolean);
    }

    if (typeof value !== 'string' || !value.trim()) return [];

    return value
      .split(/[·,;|]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function renderInterests(value) {
    const container = byId('interestsValue');
    if (!container) return;

    const interests = splitInterests(value);
    if (!interests.length) return;

    const tags = interests.map((interest) => {
      const tag = document.createElement('span');
      tag.className = 'interest-tag';
      tag.textContent = interest;
      return tag;
    });

    container.replaceChildren(...tags);
  }

  function safeHttpUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return null;

    try {
      const url = new URL(value.trim(), window.location.href);
      return url.protocol === 'http:' || url.protocol === 'https:'
        ? url.href
        : null;
    } catch {
      return null;
    }
  }

  function setProfilePhoto(value, displayName) {
    const image = byId('profilePhoto');
    if (!image || typeof value !== 'string' || !value.trim()) return;

    const photoUrl = safeHttpUrl(value);
    if (!photoUrl) return;

    image.alt = `Photo of ${displayName || 'Kangesah'}`;
    image.src = photoUrl;
  }

  function applyProfileRecord(record) {
    if (!record || typeof record !== 'object') return;

    // Only values actually present in RestDB are applied. The HTML remains the
    // fallback, so the same text does not need to be maintained twice.
    setTextFromRecord('heroName', record.display_name);
    setTextFromRecord('handleValue', record.handle);
    setTextFromRecord('headline', record.headline);
    setTextFromRecord('aboutText', record.about_text);
    setTextFromRecord('statusValue', record.status_label);

    if (Object.prototype.hasOwnProperty.call(record, 'interests')) {
      renderInterests(record.interests);
    }

    const displayName =
      typeof record.display_name === 'string' && record.display_name.trim()
        ? record.display_name.trim()
        : 'Kangesah';

    if (record.avatar_url) {
      setProfilePhoto(record.avatar_url, displayName);
    }

    if (record.display_name && String(record.display_name).trim()) {
      document.title = `${String(record.display_name).trim()} — personal website`;
    }
  }

  function renderLinks(records) {
    const container = byId('socialLinks');
    if (!container || !Array.isArray(records)) return;

    const links = records
      .filter((item) => {
        if (!item || item.visible === false || item.visible === 'false') return false;
        return Boolean(safeHttpUrl(item.url));
      })
      .sort((a, b) => (Number(a.sort) || 0) - (Number(b.sort) || 0));

    // Preserve the placeholder already in HTML when the collection is empty.
    if (!links.length) return;

    const elements = links.map((item) => {
      const url = safeHttpUrl(item.url);
      const link = document.createElement('a');
      link.className = 'social-link';
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';

      const textWrap = document.createElement('span');
      textWrap.append(document.createTextNode(item.label || 'Link'));

      const detail = document.createElement('small');
      detail.textContent = item.kind || item.url;
      textWrap.appendChild(detail);

      const arrow = document.createElement('span');
      arrow.className = 'social-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '↗';

      link.append(textWrap, arrow);
      return link;
    });

    container.replaceChildren(...elements);
  }

  function firstRecord(result) {
    if (Array.isArray(result)) return result[0] || null;
    return result && typeof result === 'object' ? result : null;
  }

  async function fetchCollection(collection, config) {
    const baseUrl = String(config.restdbBaseUrl || '').replace(/\/+$/, '');
    const key = String(config.restdbApiKey || '').trim();

    if (!baseUrl || !key || key.includes('PASTE_')) {
      throw new Error('RestDB is not configured. Keeping the HTML content.');
    }

    const endpoint = `${baseUrl}/${encodeURIComponent(collection)}`;
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        'x-apikey': key,
        'Accept': 'application/json',
        'Cache-Control': 'no-cache'
      },
      cache: 'no-store'
    });

    if (!response.ok) {
      throw new Error(`RestDB ${collection} request failed: ${response.status}`);
    }

    return response.json();
  }

  function setupPhotoFallback() {
    const image = byId('profilePhoto');
    const hint = byId('photoHint');
    if (!image || !hint) return;

    image.addEventListener('error', () => {
      image.hidden = true;
      hint.hidden = false;
    });

    image.addEventListener('load', () => {
      image.hidden = false;
      hint.hidden = true;
    });
  }

  async function loadRestDb() {
    const config = window.SITE_CONFIG || {};
    const key = String(config.restdbApiKey || '').trim();
    const baseUrl = String(config.restdbBaseUrl || '').trim();

    // Without a configured key, do nothing: HTML text and links stay as written.
    if (!baseUrl || !key || key.includes('PASTE_')) return;

    const profileCollection = config.profileCollection || 'siteprofile';
    const linksCollection = config.linksCollection || 'sitelinks';

    // Load each collection independently. A links error should not prevent the
    // profile from loading, and a profile error should not prevent links loading.
    const [profileResult, linksResult] = await Promise.allSettled([
      fetchCollection(profileCollection, config),
      fetchCollection(linksCollection, config)
    ]);

    if (profileResult.status === 'fulfilled') {
      applyProfileRecord(firstRecord(profileResult.value));
    } else {
      console.warn('Could not load the RestDB profile. Keeping HTML content.', profileResult.reason);
    }

    if (linksResult.status === 'fulfilled') {
      renderLinks(linksResult.value);
    } else {
      console.warn('Could not load RestDB links. Keeping HTML content.', linksResult.reason);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    setupPhotoFallback();
    loadRestDb();
  });
})();
