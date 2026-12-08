const QURAN_API = 'https://alquran.cloud';
const TAFSIR_CDN = 'https://jsdelivr.net';

const surahSelect = document.getElementById('surah-select');
const reciterSelect = document.getElementById('reciter-select');
const tafsirSelect = document.getElementById('tafsir-select');
const surahTitle = document.getElementById('surah-title');
const surahMeta = document.getElementById('surah-meta');
const playSurahBtn = document.getElementById('play-surah-btn');
const versesContainer = document.getElementById('verses-container');
const loadingEl = document.getElementById('loading');

const audioBar = document.getElementById('audio-player-bar');
const audioPlayer = document.getElementById('quran-audio');
const nowPlayingLabel = document.getElementById('now-playing-label');
const closeAudioBtn = document.getElementById('close-audio-btn');

let chaptersCache = [];
let currentVerses = [];
let currentIndex = -1;
let isAutoAdvancing = false;

async function init() {
  try {
    const res = await fetch(`${QURAN_API}/surah`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    chaptersCache = json.data;

    surahSelect.innerHTML = chaptersCache
      .map(
        (ch) =>
          `<option value="${ch.number}">${ch.number}. ${ch.englishName} (${ch.name})</option>`
      )
      .join('');

    await loadSurah(1);
  } catch (err) {
    loadingEl.textContent = `Failed to load Surah list (${err.message}). Please check your connection and refresh.`;
    console.error(err);
  }
}

async function loadSurah(chapterNumber) {
  loadingEl.style.display = 'block';
  versesContainer.innerHTML = '';
  stopAudio();

  const chapter = chaptersCache.find((c) => c.number === Number(chapterNumber));
  if (chapter) {
    surahTitle.textContent = `${chapter.englishName} — ${chapter.name}`;
    surahMeta.textContent = `${chapter.englishNameTranslation} • ${chapter.numberOfAyahs} Verses • Revelation: ${chapter.revelationType}`;
  }

  try {
    const reciterId = reciterSelect.value;
    // Fetch Arabic Uthmani text, English Clear Quran translation, and verse-by-verse audio in one call
    const url = `${QURAN_API}/surah/${chapterNumber}/editions/quran-uthmani,en.clearquran,${reciterId}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();

    const [arabicEdition, translationEdition, audioEdition] = json.data;

    currentVerses = arabicEdition.ayahs.map((ayah, i) => ({
      chapter: chapterNumber,
      numberInSurah: ayah.numberInSurah,
      verseKey: `${chapterNumber}:${ayah.numberInSurah}`,
      arabic: ayah.text,
      translation: translationEdition.ayahs[i]?.text || '',
      audioUrl: audioEdition.ayahs[i]?.audio || ''
    }));

    loadingEl.style.display = 'none';
    renderVerses(currentVerses);
  } catch (err) {
    loadingEl.textContent = `Error loading Surah verses (${err.message}).`;
    console.error(err);
  }
}

function renderVerses(verses) {
  versesContainer.innerHTML = verses
    .map((verse, idx) => {
      return `
        <article class="verse-card" id="verse-${verse.verseKey}">
          <div class="verse-top">
            <span class="verse-badge">${verse.verseKey}</span>
            <div class="verse-actions">
              <button class="action-btn play-btn" data-index="${idx}">▶ Listen</button>
              <button class="action-btn tafsir-btn" data-chapter="${verse.chapter}" data-ayah="${verse.numberInSurah}" data-verse="${verse.verseKey}">Read Tafsir</button>
            </div>
          </div>
          <p class="arabic-text">${verse.arabic}</p>
          <p class="translation-text">${verse.translation}</p>
          <div class="tafsir-box hidden" id="tafsir-${verse.verseKey}"></div>
        </article>
      `;
    })
    .join('');

  document.querySelectorAll('.play-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      isAutoAdvancing = false;
      playVerseAtIndex(Number(btn.dataset.index));
    });
  });

  document.querySelectorAll('.tafsir-btn').forEach((btn) => {
    btn.addEventListener('click', () =>
      toggleTafsir(btn.dataset.chapter, btn.dataset.ayah, btn.dataset.verse, btn)
    );
  });
}

function playVerseAtIndex(index) {
  if (index < 0 || index >= currentVerses.length) {
    stopAudio();
    return;
  }

  currentIndex = index;
  const verse = currentVerses[index];

  if (!verse.audioUrl) {
    nowPlayingLabel.textContent = `Audio unavailable for ${verse.verseKey}`;
    return;
  }

  document.querySelectorAll('.verse-card').forEach((card) => card.classList.remove('playing'));
  const activeCard = document.getElementById(`verse-${verse.verseKey}`);
  if (activeCard) {
    activeCard.classList.add('playing');
    activeCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  audioPlayer.src = verse.audioUrl;
  audioBar.classList.remove('hidden');
  nowPlayingLabel.textContent = `Playing Ayah ${verse.verseKey}`;
  audioPlayer.play();
}

function stopAudio() {
  audioPlayer.pause();
  audioPlayer.src = '';
  audioBar.classList.add('hidden');
  currentIndex = -1;
  isAutoAdvancing = false;
  document.querySelectorAll('.verse-card').forEach((card) => card.classList.remove('playing'));
}

audioPlayer.addEventListener('ended', () => {
  if (isAutoAdvancing && currentIndex + 1 < currentVerses.length) {
    playVerseAtIndex(currentIndex + 1);
  } else {
    document.querySelectorAll('.verse-card').forEach((card) => card.classList.remove('playing'));
    nowPlayingLabel.textContent = 'Finished';
  }
});

playSurahBtn.addEventListener('click', () => {
  if (currentVerses.length > 0) {
    isAutoAdvancing = true;
    playVerseAtIndex(0);
  }
});

closeAudioBtn.addEventListener('click', stopAudio);

async function toggleTafsir(chapter, ayah, verseKey, button) {
  const box = document.getElementById(`tafsir-${verseKey}`);
  const tafsirSlug = tafsirSelect.value;

  if (!box.classList.contains('hidden')) {
    box.classList.add('hidden');
    button.textContent = 'Read Tafsir';
    return;
  }

  box.classList.remove('hidden');
  button.textContent = 'Hide Tafsir';
  box.innerHTML = '<em>Loading Tafsir...</em>';

  try {
    const res = await fetch(`${TAFSIR_CDN}/${tafsirSlug}/${chapter}/${ayah}.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const tafsirText = data.text || 'No tafsir available for this verse.';
    const isArabic = tafsirSlug.startsWith('ar-');

    box.setAttribute('dir', isArabic ? 'rtl' : 'ltr');
    box.innerHTML = tafsirText.replace(/\n/g, '<br><br>');
  } catch (err) {
    box.innerHTML = '<em>Tafsir unavailable for this specific verse.</em>';
    console.error(err);
  }
}

surahSelect.addEventListener('change', (e) => loadSurah(e.target.value));
reciterSelect.addEventListener('change', () => loadSurah(surahSelect.value));
tafsirSelect.addEventListener('change', () => {
  document.querySelectorAll('.tafsir-box:not(.hidden)').forEach((box) => {
    const verseKey = box.id.replace('tafsir-', '');
    const btn = document.querySelector(`.tafsir-btn[data-verse="${verseKey}"]`);
    box.classList.add('hidden');
    toggleTafsir(btn.dataset.chapter, btn.dataset.ayah, verseKey, btn);
  });
});

init();
