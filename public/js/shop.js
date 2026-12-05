// SKLEP: Pakiet Hosta, Wspierający, zestawy wyglądu, paczki haseł, Komplet. Ceny i zawartość podaje serwer
// (/api/shop/catalog, payments.js). Płatność: Stripe (BLIK / Przelewy24 / karta) - tylko po zalogowaniu.
// Dwa ekrany: screen-shop (zakładki) i screen-shop-host (szczegóły pakietu) - przejścia robi showScreen.
// Ładowany po app.js (korzysta z byId, createElement, showScreen, showError, avatarUrl, botConfig, GameIcons, Auth, Inventory).

const SHOP_TABS = [
    { id: 'featured', name: 'Polecane' },
    { id: 'looks', name: 'Wygląd' },
    { id: 'packs', name: 'Kategorie' }
];

// Pakiet Hosta: soon - funkcja w przygotowaniu (kupujący dostaną ją za darmo, gdy będzie gotowa)
const HOST_PACK = {
    room: [
        { icon: 'secret', color: 'gold', name: 'Wszystkie paczki haseł', desc: 'Każda płatna paczka haseł - obecne i wszystkie nowe. Wybierasz je w poczekalni, a grają nimi wszyscy w pokoju.' },
        { icon: 'host', color: 'gold', name: 'Złoty pasek w poczekalni', desc: 'Wszyscy w pokoju widzą „Pokój z Pakietem Hosta” i komu zawdzięczają paczki.' },
        { icon: 'veteran', color: 'green', name: 'Turniej z podium', soon: true, desc: 'Gracie kilka rund, punkty się sumują, a na koniec podium dla najlepszych graczy wieczoru.' },
        { icon: 'jester', color: 'violet', name: 'Własne role', soon: true, desc: 'Ustawiasz zestaw ról: np. dwóch impostorów albo błazen i detektyw naraz. Do tego własne timery i więcej miejsc w pokoju.' },
        { icon: 'ui_players', color: 'blue', name: 'Stały pokój ekipy', soon: true, desc: 'Własny kod pokoju, np. ZIOMKI. Ekipa zawsze wchodzi pod ten sam kod i link.' },
        { icon: 'detective', color: 'blue', name: 'Historia wieczoru', soon: true, desc: 'Po grze widać wszystkie hasła, kto był impostorem w każdej rundzie i statystyki całej ekipy.' }
    ],
    me: [
        { icon: 'host', color: 'gold', name: 'Złota korona i złoty nick', wide: true, desc: 'Gdy prowadzisz pokój: świecąca złota korona i złota obwódka awatara. Złoty nick w każdym pokoju.' }
    ]
};

const SHOP_CROWN = `<svg class="shop-crown" viewBox="0 0 60 40" aria-hidden="true">
<path d="M6 34L2 10L18 22L30 4L42 22L58 10L54 34Z" fill="#f1c40f" stroke="#111" stroke-width="4" stroke-linejoin="round"/>
<circle cx="30" cy="24" r="4" fill="#e74c3c" stroke="#111" stroke-width="2"/>
<path d="M48 8l2 -6l2 6l6 2l-6 2l-2 6l-2 -6l-6 -2z" fill="#fff"><animate attributeName="opacity" values="1;0.1;1" dur="1.6s" repeatCount="indefinite"/></path>
</svg>`;

let shopTab = 'featured';
let shopCatalog = null;         // { enabled, test, products: { id: { name, price, items } } }

const price = grosze => `${(grosze / 100).toFixed(2).replace('.', ',')} zł`;

async function loadShopCatalog() {
    try {
        shopCatalog = await (await fetch('/api/shop/catalog')).json();
    } catch (e) {
        shopCatalog = null;
    }
    return shopCatalog;
}

// ===== OTWIERANIE =====

// Sklep otwarty z poczekalni wraca do poczekalni (gracz dalej jest w pokoju), inaczej do menu
let shopReturnScreen = 'screen-login';
async function openShop(tab) {
    if (tab && SHOP_TABS.some(t => t.id === tab)) shopTab = tab;
    if (['screen-login', 'screen-lobby', 'screen-customize', 'screen-profile', 'screen-path'].includes(currentScreen)) {
        shopReturnScreen = currentScreen === 'screen-lobby' ? 'screen-lobby' : 'screen-login';
    }
    const back = byId('btn-shop-back');
    if (back) back.textContent = shopReturnScreen === 'screen-lobby' ? 'Powrót do pokoju' : 'Powrót do menu';
    if (!shopCatalog) await loadShopCatalog();
    renderShopTabs();
    showScreen('screen-shop');
}

function closeShop() {
    showScreen(shopReturnScreen);
}

// ===== KUPOWANIE =====

// Czy gracz ma już wszystko z produktu
function ownsProduct(id) {
    const product = shopCatalog && shopCatalog.products[id];
    if (!product || typeof Inventory === 'undefined') return false;
    const have = Inventory.owned();
    const unlocks = Inventory.unlocks();
    return product.items.every(item => have.has(item) || unlocks.has(item) || (item.startsWith('cat:') && unlocks.has('host')));
}

// Płatność: po zalogowaniu (Google / e-mail) serwer otwiera stronę Stripe; w trybie próbnym przyznaje od razu
async function shopBuy(productId = 'host') {
    if (!shopCatalog) await loadShopCatalog();
    if (!shopCatalog || !shopCatalog.enabled || typeof Auth === 'undefined' || !Auth.enabled) {
        return showError('Płatności ruszą wkrótce', true);
    }
    if (ownsProduct(productId)) return showError('Masz to już na koncie', true);
    if (Auth.isAnonymous()) {
        return openLogin('— Zaloguj się, aby kupić —');      // zakupy tylko na koncie - wtedy nie przepadną
    }
    const token = await Auth.getToken();
    if (!token) return showError('Brak połączenia z kontem - spróbuj za chwilę');
    showError('Otwieram płatność…', true);
    try {
        const res = await fetch('/api/shop/checkout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ product: productId })
        });
        const data = await res.json();
        if (data.url) { location.href = data.url; return; }
        if (data.granted) { showError('Gotowe - zakup jest na Twoim koncie', true); return; }
        if (data.error === 'login') return openLogin('— Zaloguj się, aby kupić —');
        showError(data.message || data.error || 'Nie udało się rozpocząć płatności');
    } catch (e) {
        showError('Brak połączenia - spróbuj za chwilę');
    }
}

// Powrót ze strony płatności (?zakup=ok / ?zakup=anulowano)
(function handlePaymentReturn() {
    const params = new URLSearchParams(location.search);
    const state = params.get('zakup');
    if (!state) return;
    params.delete('zakup');
    history.replaceState(null, '', location.pathname + (params.toString() ? `?${params}` : '') + location.hash);
    setTimeout(() => {
        if (state === 'ok') showError('Dziękujemy! Zakup pojawi się na koncie za chwilę', true);
        else showError('Płatność anulowana', true);
    }, 600);
})();

// odświeżenie sklepu, gdy przyjdą nowe zakupy (Inventory - "shop_owned")
if (typeof Inventory !== 'undefined') Inventory.onChange(() => { if (currentScreen === 'screen-shop') renderShopContent(); if (currentScreen === 'screen-shop-host') renderProductDetails(); });

// ===== ZAKŁADKI SKLEPU =====

function renderShopTabs() {
    const panel = byId('shop-tabs');
    panel.replaceChildren(...SHOP_TABS.map(tab => {
        const button = createElement('button', 'customize-categories-tile', tab.name);
        button.classList.toggle('selected', tab.id === shopTab);
        button.onclick = () => {
            if (shopTab === tab.id) return;
            shopTab = tab.id;
            panel.querySelectorAll('.customize-categories-tile').forEach(b => b.classList.toggle('selected', b === button));
            renderShopContent(true);
        };
        return button;
    }));
    renderShopContent();
}

function renderShopContent(animate = false) {
    const content = byId('shop-content');
    content.scrollTop = 0;
    if (!shopCatalog) {
        content.replaceChildren(createElement('p', 'shop-hint', 'Nie udało się wczytać sklepu - sprawdź połączenie'));
        return;
    }
    const P = shopCatalog.products;
    if (shopTab === 'featured') {
        content.replaceChildren(renderHostHero(P.host), renderKompletRow(P.komplet), renderSupporter(P.supporter));
    } else if (shopTab === 'looks') {
        const bundles = Object.entries(P).filter(([id]) => id.startsWith('bundle-'));
        const grid = createElement('div', 'sx-grid');
        grid.append(...bundles.map(([id, p]) => renderLookBundle(id, p)));
        content.replaceChildren(createElement('p', 'sx-lead', 'Zestawy, których nie zdobędziesz na ścieżce'), grid);
    } else {
        // cichy dopisek o Pakiecie Hosta zamiast złotej ramki
        const quiet = createElement('button', 'sx-quiet');
        quiet.innerHTML = PIX_CROWN_SVG.replace(/#f1c40f/g, '#999');
        quiet.append('Wszystkie są też w ', createElement('u', '', 'Pakiecie Hosta'));
        quiet.onclick = openHostPack;
        const grid = createElement('div', 'sx-grid');
        grid.append(...Object.entries(P).filter(([id]) => id.startsWith('cat-')).map(([id, p]) => renderPackRow(id, p)));
        content.replaceChildren(quiet, grid);
    }
    if (animate) {     // krótkie przenikanie przy zmianie zakładki
        content.classList.remove('shop-fade');
        void content.offsetWidth;
        content.classList.add('shop-fade');
    }
}

function shopIcon(name, className = 'shop-row-icon') {
    const span = createElement('span', className);
    if (GameIcons.has(name)) span.append(GameIcons.element(name));
    return span;
}

function buyButton(productId, product, label, extraClass = '') {
    const owned = ownsProduct(productId);
    const button = createElement('button', `shop-buy ${owned ? 'shop-owned' : ''} ${extraClass}`.trim(), owned ? 'Masz' : (label || price(product.price)));
    button.onclick = event => { event.stopPropagation(); shopBuy(productId); };
    return button;
}

// Pakiet Hosta: Twój robot w koronie, jedno zdanie, trzy liczby i jeden przycisk
function renderHostHero(product) {
    const P = shopCatalog.products;
    const card = createElement('div', 'shop-card sx-hero');
    card.onclick = openHostPack;
    const pic = createElement('div', 'sx-hero-pic');
    const crown = createElement('span', 'sx-hero-crown');
    crown.innerHTML = PIX_CROWN_SVG;
    const img = createElement('img');
    img.src = avatarUrl(botConfig);
    img.alt = '';
    pic.append(crown, img);
    const stats = createElement('div', 'sx-stats');
    const packs = Object.keys(P).filter(id => id.startsWith('cat-')).length;
    [[packs, 'paczek haseł'], [16, 'graczy w pokoju'], ['+3', 'opcje i role']].forEach(([n, t]) => {
        const st = createElement('span');
        st.append(createElement('b', '', String(n)), t);
        stats.append(st);
    });
    card.append(createElement('span', 'shop-ribbon', 'Na zawsze'), pic, createElement('h2', 'sx-hero-title', 'Pakiet Hosta'),
        createElement('p', 'sx-hero-sub', 'Kupujesz raz - korzysta cały Twój pokój'), stats,
        buyButton('host', product, `Kup za ${price(product.price)}`, 'sx-buy-wide'));
    return card;
}

// Niski wiersz: ikonka, nazwa z krótkim opisem, (przekreślona cena) i przycisk
function shopRow(iconHtml, title, sub, productId, product, oldPrice) {
    const row = createElement('div', 'shop-card sx-row');
    const icon = createElement('span', 'sx-row-icon');
    icon.innerHTML = iconHtml;
    const text = createElement('div', 'sx-row-text', title);
    text.append(createElement('small', '', sub));
    // przekreślona suma osobnych cen pod opisem (obok przycisku zabierała miejsce)
    if (oldPrice && !ownsProduct(productId)) text.append(createElement('s', 'sx-old', `osobno ${price(oldPrice)}`));
    row.append(icon, text, buyButton(productId, product));
    return row;
}

function renderKompletRow(product) {
    const P = shopCatalog.products;
    // suma osobnych cen: Pakiet Hosta i wszystkie zestawy
    const sum = P.host.price + Object.entries(P).filter(([id]) => id.startsWith('bundle-')).reduce((total, [, p]) => total + p.price, 0);
    return shopRow(PIX_BOX('#b16cf0'), 'Komplet', 'Pakiet Hosta + wszystkie zestawy wyglądu', 'komplet', product, sum);
}

function renderSupporter(product) {
    return shopRow(PIX_HEART_SVG, 'Wspierający', 'Złoty nick z serduszkiem', 'supporter', product);
}

// Kolor tła zestawu (karta w sklepie i podgląd w szczegółach)
const BUNDLE_COLORS = { 'bundle-maszyna': '263238', 'bundle-slodziak': 'e91e63', 'bundle-detektyw': '795548', 'bundle-kosmita': '4caf50', 'bundle-zima': '2196f3', 'bundle-upior': '9c27b0' };
const NEW_BUNDLES = new Set(['bundle-kosmita', 'bundle-zima', 'bundle-upior']);     // plakietka "Nowość"

// Co jest w zestawie, krótko: "3 części + efekt"
function bundleContents(product) {
    let parts = 0;
    const extras = [];
    product.items.forEach(item => {
        const info = Inventory.info(item);
        if (info.kind === 'part') parts++;
        else if (info.kind === 'kick') extras.push('efekt');
        else if (info.kind === 'skin') extras.push('karta');
    });
    return [`${parts} ${parts === 1 ? 'część' : 'części'}`, ...extras].join(' + ');
}

// Zestaw wyglądu: jeden duży robot z całym zestawem naraz; pod nazwą, co jest w środku (np. "3 części + efekt")
function renderLookBundle(id, product) {
    const tile = createElement('div', 'shop-card sx-tile sx-look');
    tile.onclick = () => openProduct(id);
    const color = BUNDLE_COLORS[id] || '555555';
    const cfg = { style: avatarCatalog.rewards.style, background: color };
    product.items.forEach(item => {
        const info = Inventory.info(item);
        if (info.kind === 'part') cfg[info.slot] = info.id;
    });
    const contents = bundleContents(product);
    const pic = createElement('div', 'sx-look-pic');
    pic.style.setProperty('--bundle', `#${color}`);
    const img = createElement('img');
    img.src = avatarUrl(cfg);       // animowane części się ruszają
    img.alt = '';
    pic.append(img);
    if (NEW_BUNDLES.has(id) && !ownsProduct(id)) tile.append(createElement('span', 'sx-new', 'Nowość'));
    tile.append(pic, createElement('div', 'sx-tile-name', product.name.replace('Zestaw ', '')),
        createElement('div', 'sx-tile-sub', contents), buyButton(id, product));
    return tile;
}

// Paczka haseł: ikonka kategorii (categories.js), nazwa, liczba haseł, cena
function renderPackRow(id, product) {
    const tile = createElement('div', 'shop-card sx-tile sx-pack');
    const name = product.name.replace('Paczka haseł: ', '');
    const icon = createElement('span', 'sx-pack-icon');
    icon.innerHTML = (typeof categoryArt !== 'undefined' && categoryArt[name] ? categoryArt[name] : categoryArt.default).svg;
    // długa nazwa (np. Superbohaterowie) mniejszą czcionką, żeby nie wychodziła poza kafelek
    const nameEl = createElement('div', name.length > 12 ? 'sx-tile-name sx-name-long' : 'sx-tile-name', name);
    // liczba haseł z listy kategorii trybu Impostor (paczki mają różną wielkość)
    const mode = typeof findMode === 'function' ? findMode('impostor') : null;
    const category = mode && mode.categories.find(c => c.pack === product.items[0]);
    const count = category ? `${category.count} haseł` : 'Paczka haseł';
    tile.append(icon, nameEl, createElement('div', 'sx-tile-sub', count), buyButton(id, product));
    return tile;
}

// ===== SZCZEGÓŁY PRODUKTU (Pakiet Hosta albo zestaw wyglądu): podgląd na górze, lista zawartości, cena =====
let detailProduct = 'host';

const SLOT_LABELS = { eyes: 'Oczy', mouth: 'Buzia', pattern: 'Wzór', background: 'Tło' };

function openProduct(id) {
    detailProduct = id;
    renderProductDetails();
    showScreen('screen-shop-host');
}
const openHostPack = () => openProduct('host');

function closeHostPack() {
    showScreen('screen-shop');
}

function renderProductDetails() {
    const id = detailProduct;
    const isHost = id === 'host';
    const product = shopCatalog && shopCatalog.products[id];
    const content = byId('shop-host-content');
    content.scrollTop = 0;

    byId('shop-detail-title').textContent = isHost ? 'Pakiet Hosta' : (product ? product.name.replace('Zestaw ', '') : '');
    byId('shop-detail-title').classList.remove('shop-title-violet');
    // zestaw: biały tytuł, cena na przycisku, szary powrót (style.css: #screen-shop-host.is-bundle)
    byId('screen-shop-host').classList.toggle('is-bundle', !isHost);
    byId('shop-detail-back').className = isHost ? 'btn-join' : 'btn-secondary';
    byId('shop-detail-sub').textContent = isHost ? 'Kupujesz raz - korzysta cały pokój' : (product ? `${bundleContents(product)} · tylko w sklepie` : '');
    if (product) {
        byId('shop-host-price').textContent = price(product.price);
        const buy = byId('shop-host-buy');
        const owned = ownsProduct(id);
        buy.textContent = owned ? 'Masz to' : isHost ? 'Kup Pakiet Hosta' : `Kup za ${price(product.price)}`;
        buy.classList.toggle('shop-owned', owned);
        buy.classList.toggle('shop-buy-gold', isHost);
        buy.onclick = () => shopBuy(id);
    }

    // podgląd: Pakiet Hosta - Twój awatar ze złotą koroną; zestaw - wszystkie jego rzeczy osobno (jak miniaturki w panelu)
    let preview;
    if (isHost) {
        preview = createElement('div', 'detail-preview host');
        const img = createElement('img');
        img.src = avatarUrl(botConfig);
        img.alt = '';
        preview.append(img);
        preview.insertAdjacentHTML('beforeend', SHOP_CROWN);
    } else {
        // "wystawa": duży robot w całym zestawie na tle w kolorze zestawu (jak na kafelku w sklepie)
        const color = BUNDLE_COLORS[id] || '555555';
        const cfg = { style: avatarCatalog.rewards.style, background: color };
        (product ? product.items : []).forEach(item => {
            const info = Inventory.info(item);
            if (info.kind === 'part') cfg[info.slot] = info.id;
        });
        preview = createElement('div', 'detail-stage');
        preview.style.setProperty('--bundle', `#${color}`);
        const img = createElement('img');
        img.src = avatarUrl(cfg);
        img.alt = '';
        preview.append(img);
    }

    const color = BUNDLE_COLORS[id] || '555555';
    let rows = isHost ? hostRows() : [];
    if (!isHost && product) {
        const tiles = createElement('div', 'bundle-tiles');
        tiles.append(...product.items.map(item => bundleTile(item, preview, color)));
        rows = [tiles];
    }
    content.replaceChildren(preview, ...rows);
}

// Wiersz zawartości: obrazek, nazwa, krótki opis (i plakietka "Wkrótce")
function detailRow(picture, name, desc, extraClass = '', soon = false) {
    const row = createElement('div', `detail-row ${extraClass}`.trim());
    row.append(picture);
    const text = createElement('div', 'detail-text', name);
    if (desc) text.append(createElement('small', '', desc));
    row.append(text);
    if (soon) row.append(createElement('span', 'shop-soon-tag', 'Wkrótce'));
    return row;
}

// Kafelek rzeczy z zestawu: obrazek na tle zestawu, nazwa, rzadkość; poświata w kolorze rzadkości
function bundleTile(item, stage, color) {
    const info = Inventory.info(item);
    const row = createElement('div', 'bundle-tile');
    row.style.setProperty('--rarity', PATH_COLORS[info.rarity] || '#9e9e9e');
    const thumb = createElement('span', 'bundle-thumb');
    thumb.style.background = `#${color}`;
    if (info.kind === 'part') {
        const img = createElement('img');
        img.src = avatarUrl({ style: avatarCatalog.rewards.style, [info.slot]: info.id, background: color });
        img.alt = '';
        thumb.append(img);
    } else {
        thumb.append(info.kind === 'kick' ? Cosmetics.kickThumb(info.id) : Cosmetics.skinThumb(info.id));
    }
    const kind = info.kind === 'part' ? SLOT_LABELS[info.slot] || '' : info.kind === 'kick' ? 'Efekt · dotknij' : 'Karta roli';
    row.append(thumb,
        createElement('span', 'bundle-tile-name', info.name.replace(/^(Oczy|Buzia|Wzór|Tło|Efekt|Karta): /, '')),
        createElement('small', 'bundle-tile-kind', `${kind} · ${(PRIZE_RARITY_NAMES[info.rarity] || '').toLowerCase()}`));
    if (info.kind === 'kick') {
        row.classList.add('clickable');
        row.onclick = () => Cosmetics.playKick(stage, info.id);
    }
    return row;
}

// Porównanie "Za darmo" i "Pakiet Hosta": [nazwa, za darmo, w pakiecie, wkrótce]
const HOST_COMPARE = [
    ['Gra i wszystkie tryby', true, true],
    ['Darmowe kategorie haseł', true, true],
    ['Własne kategorie', true, true],
    ['Paczki haseł (Seriale, Polska i każda nowa)', false, true],
    ['Złoty pasek w poczekalni', false, true],
    ['Złota korona i złoty nick', false, true],
    ['Do 16 graczy w pokoju (za darmo 8)', false, true],
    ['Role Wspólnik i Podmieniec', false, true],
    ['Tryb trudny (impostor bez podpowiedzi)', false, true],
    ['Turniej z podium', false, true, true]
];
const PIX_YES = '<svg viewBox="0 0 7 6" shape-rendering="crispEdges"><path d="M6 0h1v2H6zM5 2h1v1H5zM4 3h1v1H4zM3 4h1v1H3zM2 5h1v1H2zM1 4h1v1H1zM0 3h1v1H0z" fill="currentColor"/></svg>';

function hostRows() {
    const table = createElement('div', 'compare-table');
    const head = createElement('div', 'compare-row compare-head');
    head.append(createElement('span', 'compare-name'), createElement('span', 'compare-col', 'Za darmo'), createElement('span', 'compare-col compare-host', 'Pakiet'));
    table.append(head);
    HOST_COMPARE.forEach(([name, free, host, soon]) => {
        const row = createElement('div', soon ? 'compare-row compare-soon' : 'compare-row');
        const label = createElement('span', 'compare-name', name);
        if (soon) label.append(createElement('small', '', 'wkrótce'));
        const cell = (yes, extra) => {
            const c = createElement('span', `compare-col ${extra || ''}`.trim());
            if (yes) c.innerHTML = PIX_YES;
            else c.append(createElement('i', 'compare-no'));
            c.classList.toggle('yes', yes);
            return c;
        };
        row.append(label, cell(free), cell(host, 'compare-host'));
        table.append(row);
    });
    return [
        table,
        createElement('p', 'shop-hint', '„Wkrótce” - kupujący dostaną za darmo, gdy będzie gotowe. Paczki działają w pokojach, które prowadzisz.')
    ];
}

// cena paczek w wyborze kategorii i stan "Masz" - katalog wczytany od razu
loadShopCatalog();
