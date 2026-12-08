const API_BASE = 'https://api.quran.com/api/v4';
const AUDIO_BASE = 'https://api.quran.com/api/v4';
const TRANSLATION_ID = 131; // Dr. Mustafa Khattab, The Clear Quran
const RECITER_ID = 7; // Mishary Rashid Alafasy

const surahSelect = document.getElementById('surah-select');
const tafsirSelect = document.getElementById('tafsir-select');
const surahTitle = document.getElementById('surah-title');
const surahMeta = document.getElementById('surah-meta');
const versesContainer = document.getElementById('verses-container');
const loadingEl = document.getElementById('loading');

let chaptersCache = [];
const currentAudio = new Audio();
let activePlayBtn = null;

async function init() {
  try {
    const res = await fetch(`${API_BASE}/chapters?language=en`);
    const data = await res.json();
    chaptersCache = data.chapters;

    surahSelect.innerHTML = chaptersCache
      .map(
        (ch) =>
          `<option value="${ch.id}">${ch.id}. ${ch.name_simple} (${ch.name_arabic})</option>`
      )
      .join('');

    await loadSurah(1);
  } catch (err) {
    loadingEl.textContent = 'Failed to load Surah list. Please refresh the page.';
    console.error(err);
  }
}

async function loadSurah(chapterId) {
  loadingEl.style.display = 'block';
  versesContainer.innerHTML = '';
  stopAudio();

  const chapter = chaptersCache.find((c) => c.id === Number(chapterId));
  if (chapter) {
    surahTitle.textContent = `${chapter.name_simple} — ${chapter.name_arabic}`;
    surahMeta.textContent = `${chapter.translated_name.name} • ${chapter.verses_count} Verses • Revelation: ${chapter.revelation_place}`;
  }

  try {
    const url = `${API_BASE}/verses/by_chapter/${chapterId}?language=en&words=false&translations=${TRANSLATION_ID}&audio=${RECITER_ID}&fields=text_uthmani&per_page=300`;
    const res = await fetch(url);
    const data = await res.json();

    loadingEl.style.display = 'none';
    renderVerses(data.verses);
  } catch (err) {
    loadingEl.textContent = 'Error loading verses from Quran.com API.';
    console.error(err);
  }
}

function renderVerses(verses) {
  versesContainer.innerHTML = verses
    .map((verse) => {
      const translation =
        verse.translations && verse.translations[0]
          ? verse.translations[0].text.replace(/<sup[^>]*>.*?<\/sup>/g, '')
          : '';
      const audioPath = verse.audio?.url || '';

      return `
        <article class="verse-card" id="verse-${verse.verse_key}">
          <div class="verse-top">
            <span class="verse-badge">${verse.verse_key}</span>
            <div style="display:flex; gap:0.5rem;">
              ${audioPath ? `<button class="tafsir-btn play-btn" data-audio="${audioPath}">▶ Listen</button>` : ''}
              <button class="tafsir-btn" data-verse="${verse.verse_key}">Read Tafsir</button>
            </div>
          </div>
          <p class="arabic-text">${verse.text_uthmani}</p>
          <p class="translation-text">${translation}</p>
          <div class="tafsir-box hidden" id="tafsir-${verse.verse_key}"></div>
        </article>
      `;
    })
    .join('');

  document.querySelectorAll('.play-btn').forEach((btn) => {
    btn.addEventListener('click', () => toggleAudio(btn.dataset.audio, btn));
  });

  document.querySelectorAll('.tafsir-btn[data-verse]').forEach((btn) => {
    btn.addEventListener('click', () => toggleTafsir(btn.dataset.verse, btn));
  });
}

function toggleAudio(audioPath, button) {
  const fullUrl = audioPath.startsWith('http') ? audioPath : `${AUDIO_BASE}${audioPath}`;

  if (activePlayBtn === button && !currentAudio.paused) {
    stopAudio();
    return;
  }

  stopAudio();
  activePlayBtn = button;
  button.textContent = '⏸ Pause';
  currentAudio.src = fullUrl;
  currentAudio.play();
}

function stopAudio() {
  currentAudio.pause();
  if (activePlayBtn) {
    activePlayBtn.textContent = '▶ Listen';
    activePlayBtn = null;
  }
}

currentAudio.addEventListener('ended', stopAudio);

async function toggleTafsir(verseKey, button) {
  const box = document.getElementById(`tafsir-${verseKey}`);
  const tafsirId = tafsirSelect.value;

  if (!box.classList.contains('hidden')) {
    box.classList.add('hidden');
    button.textContent = 'Read Tafsir';
    return;
  }

  box.classList.remove('hidden');
  button.textContent = 'Hide Tafsir';
  box.innerHTML = '<em>Loading Tafsir...</em>';

  try {
    const res = await fetch(`${API_BASE}/tafsirs/${tafsirId}/by_ayah/${verseKey}`);
    const data = await res.json();
    const tafsirText = data.tafsir?.text || 'No tafsir available for this verse.';
    const isArabic = ['14', '16'].includes(tafsirId);

    box.setAttribute('dir', isArabic ? 'rtl' : 'ltr');
    box.innerHTML = tafsirText;
  } catch (err) {
    box.innerHTML = '<em>Unable to fetch tafsir right now.</em>';
    console.error(err);
  }
}

surahSelect.addEventListener('change', (e) => loadSurah(e.target.value));
tafsirSelect.addEventListener('change', () => {
  document.querySelectorAll('.tafsir-box:not(.hidden)').forEach((box) => {
    const verseKey = box.id.replace('tafsir-', '');
    const btn = document.querySelector(`.tafsir-btn[data-verse="${verseKey}"]`);
    box.classList.add('hidden');
    toggleTafsir(verseKey, btn);
  });
});

init();
