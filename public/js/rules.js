// ZASADY GRY W 5 SCENKACH: okno otwiera się samo przy pierwszej wizycie,
// a potem po kliknięciu znaku zapytania w rogu menu. Scenki to małe kopie ekranów gry z prawdziwymi botami
// (awatary z serwera) i animacjami CSS (style.css, "JAK GRAĆ: scenki"). Resztę tłumaczą podpowiedzi w miejscu (hints.js).

const RULES_SEEN_KEY = 'rulesSeen';
const RULES_CLOSE_MS = 250;     // długość animacji wyjścia okna (style.css)

// Boty samouczka (części z katalogu bottts: oczy / buzia / wzór / tło)
const TUTORIAL_BOTS = {
    kuba: { name: 'Kuba', eyes: 'happy', mouth: 'smile01', pattern: 'dots', background: '2196f3' },
    ola: { name: 'Ola', eyes: 'wink', mouth: 'grin', pattern: '-', background: 'ffc107' },
    zosia: { name: 'Zosia', eyes: 'bulging', mouth: 'smile02', pattern: 'stripes', background: 'e91e63' },
    adam: { name: 'Adam', eyes: 'sus', mouth: 'smirk', pattern: 'camo01', background: '9c27b0' }      // impostor
};
const TUTORIAL_WORD = 'Toster';

const tuBotUrl = (id, state) => {
    const { eyes, mouth, pattern, background } = TUTORIAL_BOTS[id];
    return avatarUrl({ style: 'bottts', eyes, mouth, pattern, background }, state);
};
const tuImg = (id, cls = 'tu-face', state) => `<img class="${cls}" src="${tuBotUrl(id, state)}" alt="" draggable="false">`;
const tuBot = (id, { delay = 0, extra = '', cls = '' } = {}) =>
    `<div class="tu-bot ${cls}" style="--d:${delay}s">${extra}${tuImg(id)}<span class="tu-name">${TUTORIAL_BOTS[id].name}</span></div>`;

// mała karta "Akta" jak w grze (rc-D): zakryta, palec przytrzymuje, zasłona znika
function tuCard({ role, color, icon, label, word, note = '', delay = 0 }) {
    return `<div class="tu-card" style="--role:${color};--d:${delay}s">`
        + `<span class="tu-card-tab">Akta</span>`
        + `<div class="tu-card-sheet">`
        + `<div class="tu-card-head"><span class="tu-card-icon">${GameIcons.svg(icon)}</span><div><p class="tu-label">Twoja rola</p><p class="tu-card-role">${role}</p></div></div>`
        + `<p class="tu-label">${label}</p><p class="tu-card-word">${word}</p>${note ? `<p class="tu-card-note">${note}</p>` : ''}`
        + `</div>`
        + `<div class="tu-card-cover"><span class="tu-stamp">Ściśle tajne</span><span class="tu-cover-text">Przytrzymaj</span></div>`
        + `<span class="tu-touch"></span>`
        + `</div>`;
}

const tuBubble = (text, delay, cls = '') => `<span class="tu-bubble ${cls}" style="--d:${delay}s">${text}</span>`;

const RULES = [
    {
        title: 'Zbierzcie się',
        text: 'Każdy gra na <b>swoim telefonie</b>. Jedna osoba zakłada pokój, reszta wpisuje jego kod albo otwiera link.',
        art: () => `<div class="tu-scene tu-s1">`
            + `<div class="tu-code">Kod pokoju: <span>6547</span></div>`
            + `<div class="tu-row">`
            + tuBot('kuba', { cls: 'tu-host', extra: `<span class="tu-crown">${GameIcons.svg('host')}</span>` })
            + tuBot('ola', { delay: 0.5, cls: 'tu-join' })
            + tuBot('zosia', { delay: 1.0, cls: 'tu-join' })
            + tuBot('adam', { delay: 1.5, cls: 'tu-join' })
            + `</div></div>`
    },
    {
        title: 'Sprawdź kartę',
        text: 'Przytrzymaj kartę, żeby zobaczyć hasło. <b class="rules-red">Impostor</b> go nie zna - widzi tylko kategorię i podpowiedź. Nie pokazuj nikomu ekranu!',
        art: () => `<div class="tu-scene tu-s2">`
            + tuCard({ role: 'Gracz', color: '#2ecc71', icon: 'clean', label: 'Hasło', word: TUTORIAL_WORD })
            + tuCard({ role: 'Impostor', color: '#e74c3c', icon: 'bluffer', label: 'Podpowiedź', word: 'Kuchnia', note: 'Nie daj się złapać', delay: 2.5 })
            + `</div>`
    },
    {
        title: 'Mówcie po kolei',
        text: 'Każdy mówi na głos <b>jedno skojarzenie</b> z hasłem. Nie za proste, bo <b class="rules-red">impostor</b> podsłuchuje i blefuje. Gra wskaże, kto zaczyna.',
        art: () => `<div class="tu-scene tu-s3">`
            + `<div class="tu-row tu-talk">`
            + `<div class="tu-speaker">${tuBubble('Chleb', 0)}${tuBot('kuba')}</div>`
            + `<div class="tu-speaker">${tuBubble('Rano', 1.1)}${tuBot('ola')}</div>`
            + `<div class="tu-speaker tu-liar">${tuBubble('Eee... ciepły?', 2.2, 'tu-bubble-sus')}<span class="tu-sweat" style="--d:2.2s"></span>${tuBot('adam')}</div>`
            + `<div class="tu-speaker">${tuBubble('Kabel', 3.3)}${tuBot('zosia')}</div>`
            + `</div></div>`
    },
    {
        title: 'Głosujcie',
        text: 'Host otwiera głosowanie i każdy wskazuje podejrzanego. Wyrzucicie <b class="rules-red">impostora</b> - wygrywacie. Ukryje się - wygrywa on.',
        art: () => `<div class="tu-scene tu-s4">`
            + `<div class="tu-vote-title">Kto jest impostorem?</div>`
            + `<div class="tu-vote-grid">`
            + ['kuba', 'ola', 'adam', 'zosia'].map(id => `<div class="tu-tile${id === 'adam' ? ' tu-tile-imp' : ''}">${tuImg(id, 'tu-tile-face')}${id === 'adam' ? tuImg(id, 'tu-tile-face tu-tile-kicked', 'kicked') : ''}<span class="tu-tile-name">${TUTORIAL_BOTS[id].name}</span>`
                + (id === 'adam' ? `<span class="tu-votes"><i style="--d:.6s"></i><i style="--d:1.1s"></i><i style="--d:1.6s"></i></span><span class="tu-caught">Impostor!</span>` : id === 'ola' ? `<span class="tu-votes"><i style="--d:2.1s"></i></span>` : '')
                + `</div>`).join('')
            + `</div></div>`
    },
    {
        title: 'Ostatnia szansa',
        text: 'W trakcie głosowania <b class="rules-red">impostor</b> może raz zgadnąć hasło. Trafi - wygrywa. Pomyli się - przegrywa.',
        art: () => `<div class="tu-scene tu-s5">`
            + `<div class="tu-guesser">${tuImg('adam', 'tu-face tu-face-big')}<span class="tu-guess-icon">${GameIcons.svg('lastChance')}</span></div>`
            + `<div class="tu-guess">`
            + `<p class="tu-label">Hasło to...</p>`
            + `<div class="tu-input"><span class="tu-typed">${TUTORIAL_WORD.toUpperCase()}</span><span class="tu-caret"></span></div>`
            + `<div class="tu-verdict">Trafione!</div>`
            + `</div></div>`
    }
];

// ===== okno =====
let rulesSlide = 0;
let rulesTouchX = null;

function renderRulesSlide() {
    const rule = RULES[rulesSlide];
    const slide = byId('rules-slide');
    // scenka rysowana przy pokazaniu - boty biorą aktualną wersję awatarów z katalogu
    slide.innerHTML = `<div class="rules-art">${rule.art()}</div>`
        + `<div class="rules-heading">${rule.title}</div>`
        + `<p class="rules-text">${rule.text}</p>`;
    slide.classList.remove('rules-enter');
    void slide.offsetWidth;     // ponowne odegranie animacji wejścia
    slide.classList.add('rules-enter');

    byId('rules-dots').replaceChildren(...RULES.map((_, index) => {
        const dot = createElement('span', index === rulesSlide ? 'rules-dot active' : 'rules-dot');
        dot.onclick = () => { rulesSlide = index; renderRulesSlide(); };
        return dot;
    }));
    // na pierwszej scence zamiast "Wstecz" jest "Pomiń"
    byId('rules-prev').textContent = rulesSlide === 0 ? 'Pomiń' : 'Wstecz';
    byId('rules-next').textContent = rulesSlide === RULES.length - 1 ? 'Gramy!' : 'Dalej';
}

function openRules() {
    rulesSlide = 0;
    renderRulesSlide();
    byId('rules').classList.remove('hidden', 'closing');
}

function closeRules() {
    const rules = byId('rules');
    if (rules.classList.contains('hidden') || rules.classList.contains('closing')) return;
    try { localStorage.setItem(RULES_SEEN_KEY, '1'); } catch (e) { /* bez pamięci pokaże się znowu */ }

    rules.classList.add('closing');
    setTimeout(() => {
        if (!rules.classList.contains('closing')) return;
        rules.classList.add('hidden');
        rules.classList.remove('closing');
    }, RULES_CLOSE_MS);
}

function changeRulesSlide(step) {
    const next = rulesSlide + step;
    if (next >= RULES.length) return closeRules();
    if (next < 0) return closeRules();      // "Pomiń" na pierwszej scence
    rulesSlide = next;
    renderRulesSlide();
}

// Przesunięcie palcem zmienia obrazek
byId('rules').addEventListener('touchstart', event => { rulesTouchX = event.touches[0].clientX; }, { passive: true });
byId('rules').addEventListener('touchend', event => {
    if (rulesTouchX === null) return;
    const dx = event.changedTouches[0].clientX - rulesTouchX;
    rulesTouchX = null;
    if (Math.abs(dx) > 50) changeRulesSlide(dx < 0 ? 1 : -1);
});

document.addEventListener('keydown', event => {
    if (byId('rules').classList.contains('hidden')) return;
    if (event.key === 'Escape') closeRules();
    if (event.key === 'ArrowRight') changeRulesSlide(1);
    if (event.key === 'ArrowLeft') changeRulesSlide(-1);
});

// Pierwsza wizyta: zasady pokazują się same
(function showRulesOnFirstVisit() {
    let seen = false;
    try { seen = localStorage.getItem(RULES_SEEN_KEY) === '1'; } catch (e) { /* pokaż */ }
    if (!seen && currentScreen === 'screen-login') openRules();
})();
