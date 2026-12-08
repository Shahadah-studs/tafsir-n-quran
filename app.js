const API_BASE = 'https://api.quran.com/api/v4';

const AUDIO_MIRRORS = [
  'https://qurancdn.com',
  'https://api.quran.com/api/v4'
];
const TRANSLATION_ID = 131; // Dr. Mustafa Khattab, The Clear Quran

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
let mirrorIndex = 0;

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
    const reciterId = reciterSelect.value;
    const [versesRes, audioRes] = await Promise.all([
      fetch(`${API_BASE}/verses/by_chapter/${chapterId}?language=en&words=false&translations=${TRANSLATION_ID}&fields=text_uthmani&per_page=300`),
      fetch(`${API_BASE}/recitations/${reciterId}/by_chapter/${chapterId}?per_page=300`)
    ]);

    const versesData = await versesRes.json();
    const audioData = await audioRes.json();

    const audioMap = {};
    (audioData.audio_files || []).forEach((file) => {
      audioMap[file.verse_key] = file.url;
    });

    currentVerses = versesData.verses.map((v) => ({
      verseKey: v.verse_key,
      textUthmani: v.text_uthmani,
      translation:
        v.translations && v.translations[0]
          ? v.translations[0].text.replace(/<sup[^>]*>.*?<\/sup>/g, '')
          : '',
      audioPath: audioMap[v.verse_key] || ''
    }));

    loadingEl.style.display = 'none';
    renderVerses(currentVerses);
  } catch (err) {
    loadingEl.textContent = 'Error loading verses from Quran.com API.';
    console.error(err);
  }
}

function renderVerses(verses) {
  versesContainer.innerHTML = verses
    .map(
      (verse, idx) => `
      <article class="verse-card" id="verse-${verse.verseKey}">
        <div class="verse-top">
          <span class="verse-badge">${verse.verseKey}</span>
          <div class="verse-actions">
            <button class="action-btn play-btn" data-index="${idx}">▶ Listen</button>
            <button class="tafsir-btn" data-verse="${verse.verseKey}">Read Tafsir</button>
          </div>
        </div>
        <p class="arabic-text">${verse.textUthmani}</p>
        <p class="translation-text">${verse.translation}</p>
        <div class="tafsir-box hidden" id="tafsir-${verse.verseKey}"></div>
      </article>
    `
    )
    .join('');

  document.querySelectorAll('.play-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      isAutoAdvancing = false;
      playVerseAtIndex(Number(btn.dataset.index));
    });
  });

  document.querySelectorAll('.tafsir-btn').forEach((btn) => {
    btn.addEventListener('click', () => toggleTafsir(btn.dataset.verse, btn));
  });
}

function playVerseAtIndex(index) {
  if (index < 0 || index >= currentVerses.length) {
    stopAudio();
    return;
  }

  currentIndex = index;
  mirrorIndex = 0;
  const verse = currentVerses[index];

  if (!verse.audioPath) {
    nowPlayingLabel.textContent = `No audio for ${verse.verseKey}`;
    return;
  }

  document.querySelectorAll('.verse-card').forEach((card) => card.classList.remove('playing'));
  const activeCard = document.getElementById(`verse-${verse.verseKey}`);
  if (activeCard) {
    activeCard.classList.add('playing');
    activeCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  audioBar.classList.remove('hidden');
  nowPlayingLabel.textContent = `Loading Ayah ${verse.verseKey}...`;
  loadAudioFromMirror(verse);
}

function loadAudioFromMirror(verse) {
  const path = verse.audioPath;
  const fullUrl = path.startsWith('http')
    ? path
    : `${AUDIO_MIRRORS[mirrorIndex]}${path.replace(/^\/+/, '')}`;

  audioPlayer.src = fullUrl;
  audioPlayer.load();
  audioPlayer
    .play()
    .then(() => {
      nowPlayingLabel.textContent = `Playing Ayah ${verse.verseKey}`;
    })
    .catch((err) => {
      nowPlayingLabel.textContent = `Press ▶ on bar (${verse.verseKey})`;
      console.error(err);
    });
}

// Bascule automatiquement sur le miroir suivant si le premier échoue
audioPlayer.addEventListener('error', () => {
  if (currentIndex >= 0 && mirrorIndex + 1 < AUDIO_MIRRORS.length) {
    mirrorIndex++;
    loadAudioFromMirror(currentVerses[currentIndex]);
  } else if (currentIndex >= 0) {
    nowPlayingLabel.textContent = `Audio blocked by browser/network`;
  }
});

function stopAudio() {
  audioPlayer.pause();
  audioPlayer.removeAttribute('src');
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
reciterSelect.addEventListener('change', () => loadSurah(surahSelect.value));
tafsirSelect.addEventListener('change', () => {
  document.querySelectorAll('.tafsir-box:not(.hidden)').forEach((box) => {
    const verseKey = box.id.replace('tafsir-', '');
    const btn = document.querySelector(`.tafsir-btn[data-verse="${verseKey}"]`);
    box.classList.add('hidden');
    toggleTafsir(verseKey, btn);
  });
});

init();
