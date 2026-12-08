// 100% Static CDN Data — No API servers, no keys, never rate-limited
const QURAN_CDN = 'https://jsdelivr.net';
const TAFSIR_CDN = 'https://jsdelivr.net';
const AUDIO_CDN = 'https://everyayah.com';

// Map reciter values from index.html to EveryAyah folder names
const RECITER_MAP = {
  'ar.alafasy': 'Alafasy_128kbps',
  'ar.abdulbasitmurattal': 'Abdul_Basit_Murattal_192kbps',
  'ar.abdurrahmaansudais': 'Abdurrahmaan_As-Sudais_192kbps',
  'ar.shaatree': 'Abu_Bakr_Ash-Shaatree_128kbps',
  'ar.hanirifai': 'Hani_Rifai_192kbps'
};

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
    const res = await fetch(`${QURAN_CDN}/chapters/en/index.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    chaptersCache = await res.json();

    surahSelect.innerHTML = chaptersCache
      .map(
        (ch) =>
          `<option value="${ch.id}">${ch.id}. ${ch.transliteration} (${ch.name})</option>`
      )
      .join('');

    await loadSurah(1);
  } catch (err) {
    loadingEl.innerHTML = `
      <strong>Could not load Quran data (${err.message}).</strong><br>
      Make sure you are viewing this site on <b>https://github.io</b> (not double-clicking index.html locally) and check your internet connection.
    `;
    console.error(err);
  }
}

function pad3(num) {
  return String(num).padStart(3, '0');
}

async function loadSurah(chapterNumber) {
  loadingEl.style.display = 'block';
  versesContainer.innerHTML = '';
  stopAudio();

  try {
    const res = await fetch(`${QURAN_CDN}/chapters/en/${chapterNumber}.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    surahTitle.textContent = `${data.transliteration} — ${data.name}`;
    surahMeta.textContent = `${data.translation} • ${data.total_verses} Verses • Revelation: ${data.type}`;

    const reciterFolder = RECITER_MAP[reciterSelect.value] || 'Alafasy_128kbps';
    const surahPadded = pad3(chapterNumber);

    currentVerses = data.verses.map((v) => {
      const ayahPadded = pad3(v.id);
      return {
        chapter: chapterNumber,
        numberInSurah: v.id,
        verseKey: `${chapterNumber}:${v.id}`,
        arabic: v.text,
        translation: v.translation,
        audioUrl: `${AUDIO_CDN}/${reciterFolder}/${surahPadded}${ayahPadded}.mp3`
      };
    });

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
