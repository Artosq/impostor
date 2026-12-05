// PODPOWIEDZI W MIEJSCU: zielony dymek ze strzałką przy elemencie, każdy pokazany tylko raz
// (pamięć w localStorage). Uzupełniają samouczek (rules.js) - tłumaczą rzeczy wtedy, gdy gracz je pierwszy raz widzi.
// Hints.show('id', element, 'tekst', 'below') - jeśli dymek już wisi, kolejny czeka w kolejce.
// Dotknięcie gdziekolwiek zamyka dymek; zmiana ekranu też (app.js: showScreen -> Hints.clear()).
// Na dole: kiedy co się pokazuje (Hints.onLobby / onGame / onVote, wołane z app.js).

const Hints = (() => {
    const KEY = 'hintsSeen';
    const GAP = 12;          // odstęp dymka od elementu
    const EDGE = 8;          // minimalny odstęp od brzegu ekranu
    let seen;
    try { seen = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch (e) { seen = new Set(); }
    let current = null;
    const queue = [];

    const save = () => { try { localStorage.setItem(KEY, JSON.stringify([...seen])); } catch (e) { /* bez pamięci pokaże się znowu */ } };
    const visible = el => Boolean(el && el.isConnected && el.getClientRects().length);

    function mark(...ids) {
        ids.forEach(id => seen.add(id));
        save();
    }

    function place() {
        if (!current) return;
        const { el, target, side } = current;
        if (!visible(target)) return hide();
        const box = target.getBoundingClientRect();
        const width = el.offsetWidth;
        const height = el.offsetHeight;
        const center = box.left + box.width / 2;
        const left = Math.max(EDGE, Math.min(window.innerWidth - width - EDGE, center - width / 2));
        // wybrana strona, a gdy tam brak miejsca - druga
        const fitsAbove = box.top - height - GAP >= EDGE;
        const fitsBelow = box.bottom + height + GAP <= window.innerHeight - EDGE;
        const below = side === 'below' ? fitsBelow || !fitsAbove : !fitsAbove && fitsBelow;
        el.classList.toggle('hint-below', below);
        el.style.left = `${left}px`;
        el.style.top = `${below ? box.bottom + GAP : box.top - height - GAP}px`;
        el.style.setProperty('--arrow', `${Math.max(18, Math.min(width - 18, center - left))}px`);
    }

    function open({ id, target, text, side }) {
        mark(id);
        const el = createElement('div', 'hint');
        el.setAttribute('role', 'status');
        el.innerHTML = `<span class="hint-text">${text}</span><span class="hint-ok">OK</span>`;
        document.body.append(el);
        current = { id, el, target, side };
        place();
    }

    function hide() {
        if (!current) return;
        const { el } = current;
        current = null;
        el.classList.add('hint-leaving');
        setTimeout(() => el.remove(), 200);
        // następny z kolejki - o ile jego element dalej jest na ekranie
        while (queue.length) {
            const next = queue.shift();
            if (!seen.has(next.id) && visible(next.target)) {
                setTimeout(() => { if (!current && visible(next.target)) open(next); }, 250);
                return;
            }
        }
    }

    function show(id, target, text, side = 'above') {
        if (seen.has(id) || !visible(target)) return false;
        if (current) {
            if (current.id !== id && !queue.some(item => item.id === id)) queue.push({ id, target, text, side });
            return true;
        }
        open({ id, target, text, side });
        return true;
    }

    function clear() {
        queue.length = 0;
        hide();
    }

    // dotknięcie gdziekolwiek zamyka dymek (i nie blokuje kliknięcia pod spodem)
    document.addEventListener('pointerdown', () => { if (current) setTimeout(hide, 0); }, true);
    window.addEventListener('resize', place);
    document.addEventListener('scroll', place, true);

    return { show, clear, mark, seen: id => seen.has(id) };
})();

// ===== kiedy co się pokazuje =====
const HINT_DELAY_MS = 600;           // po wejściu ekranu (przejście między ekranami)
const HINT_COUNTDOWN_MS = 2600;      // start rundy z odliczaniem 3-2-1 (app.js: startCountdown)

// Role specjalne w rundzie - jedno zdanie o każdej (pokazywane tylko te, których gracz jeszcze nie zna)
const HINT_ROLES = {
    WSPOLNIK: '<b>Wspólnik</b> zna impostora i gra z nim',
    BLAZEN: '<b>Błazen</b> wygrywa, gdy go wyrzucicie',
    DETEKTYW: '<b>Detektyw</b> zna jedną niewinną osobę',
    PODMIENIEC: '<b>Podmieniec</b> ma inne hasło i nie wie o tym'
};
const HINT_OWN_ROLES = ['WSPOLNIK', 'BLAZEN', 'DETEKTYW'];

// zaplanuj podpowiedzi po wejściu ekranu - o ile gracz dalej na nim jest
function hintsAfter(screen, delay, fn) {
    setTimeout(() => { if (currentScreen === screen) fn(); }, delay);
}

Hints.onLobby = isHost => {
    if (!isHost || Hints.seen('invite')) return;
    hintsAfter('screen-lobby', HINT_DELAY_MS, () => Hints.show('invite', document.querySelector('#players-list .invite-slot'),
        'Pokaż znajomym <b>kod pokoju</b> albo wyślij im link. Każdy gra na swoim telefonie.', 'below'));
};

Hints.onGame = data => {
    hintsAfter('screen-game', data.countdown ? HINT_COUNTDOWN_MS : HINT_DELAY_MS, () => {
        const card = byId('role-card');
        if (data.mode === 'pytania') {
            Hints.show('mode-pytania', card, 'Tryb <b>Pytania</b>: odpowiedz na pytanie z karty. Impostor dostał inne pytanie - szukajcie odpowiedzi, która nie pasuje.', 'below');
        }
        if (HINT_OWN_ROLES.includes(data.role)) {
            Hints.show('own-role', card, 'Masz <b>rolę specjalną</b>! Przytrzymaj kartę - jest na niej Twój cel.', 'below');
        }
        const unknown = (data.roles || []).filter(role => HINT_ROLES[role] && !Hints.seen(`role:${role}`));
        if (unknown.length && Hints.show(`roles:${unknown.join(',')}`, byId('game-roles'), `W tej rundzie: ${unknown.map(role => HINT_ROLES[role]).join('. ')}.`, 'below')) {
            Hints.mark(...unknown.map(role => `role:${role}`));
        }
        const meFirst = data.starter && data.starter.id === myPlayerId;
        Hints.show('starter', byId('starter-display'), meFirst
            ? 'Zaczynasz! Powiedz na głos <b>jedno skojarzenie</b> z hasłem - potem reszta po kolei.'
            : 'Ta osoba zaczyna. Potem mówicie <b>po kolei</b> - każdy jedno skojarzenie.', 'below');
        Hints.show('vote-start', document.querySelector('#host-vote-controls .btn-end'), 'Gdy wszyscy coś powiedzą, <b>otwórz głosowanie</b>.');
    });
};

Hints.onVote = () => {
    hintsAfter('screen-vote', HINT_DELAY_MS, () => {
        Hints.show('vote', byId('vote-display'), 'Kliknij osobę, która Twoim zdaniem jest <b>impostorem</b>.');
        Hints.show('guess', document.querySelector('#vote-mode-extras .btn-guess'), 'Domyślasz się hasła? Masz <b>jedną próbę</b> - trafisz, wygrywasz.');
    });
};
