// netlify/functions/scraper.js
// ✅ Fichier UNIQUE — un seul exports.handler qui orchestre tout

const playwright = require('playwright-core');
const chromium = require('@sparticuz/chromium');

// ─────────────────────────────────────────────
// UTILITAIRE : lancer le navigateur fantôme
// ─────────────────────────────────────────────
async function lancerNavigateur() {
    return await playwright.chromium.launch({
        args: chromium.args,
        executablePath: await chromium.executablePath(),
        headless: true,
    });
}

// ─────────────────────────────────────────────
// UTILITAIRE : remplir un champ date
// Essaie d'abord input[type="date"] (valeur YYYY-MM-DD),
// sinon cherche un champ texte de date et tape la valeur.
// ─────────────────────────────────────────────
async function remplirDate(page, date) {
    // Sélecteurs courants pour un champ date dans les formulaires de bus camerounais
    const selecteursDate = [
        'input[type="date"]',
        'input[name="date"]',
        'input[name="travel_date"]',
        'input[name="departure_date"]',
        '#date',
        '#travel-date',
        '#departure-date',
    ];

    for (const sel of selecteursDate) {
        const existe = await page.$(sel);
        if (existe) {
            // Pour input[type="date"], on injecte directement la valeur YYYY-MM-DD
            await page.evaluate((selector, val) => {
                const el = document.querySelector(selector);
                if (el) {
                    el.value = val;
                    // Déclenche les événements pour que les frameworks JS (React, Vue) réagissent
                    el.dispatchEvent(new Event('input', { bubbles: true }));
                    el.dispatchEvent(new Event('change', { bubbles: true }));
                }
            }, sel, date);
            return; // Dès qu'on a trouvé et rempli, on arrête
        }
    }
    // Si aucun champ date trouvé, on continue sans bloquer (certains sites ne filtrent pas par date)
    console.warn("⚠️ Aucun champ date trouvé sur cette page.");
}

// ─────────────────────────────────────────────
// SCRAPER 1 : United Express
// URL : https://booking.unitedexpress.cm/
// ─────────────────────────────────────────────
async function fetchUnitedExpress(depart, arrivee, date) {
    let browser = null;
    try {
        browser = await lancerNavigateur();
        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');

        await page.goto('https://booking.unitedexpress.cm/', { waitUntil: 'networkidle', timeout: 20000 });

        const villeDepart = depart.toUpperCase();
        const villeArrivee = arrivee.toUpperCase();

        await page.selectOption('select[name="departure"]', { label: villeDepart }).catch(() =>
            page.selectOption('select[name="from"]', { label: villeDepart })
        );
        await page.selectOption('select[name="destination"]', { label: villeArrivee }).catch(() =>
            page.selectOption('select[name="to"]', { label: villeArrivee })
        );

        // ✅ Injection de la date
        await remplirDate(page, date);

        await page.click('button[type="submit"]');
        await page.waitForSelector('.trip-card, .available-bus-item, .bus-item', { timeout: 8000 });

        const trajets = await page.evaluate(() => {
            const cards = document.querySelectorAll('.trip-card, .available-bus-item, .bus-item');
            return Array.from(cards).map(card => ({
                nom: "United Express",
                heure: card.querySelector('.time, .departure-time, .heure')?.innerText?.trim() || 'N/A',
                prix: (card.querySelector('.price, .trip-price, .prix')?.innerText || '7 000 XAF').replace('frs', 'XAF').replace('FCFA', 'XAF').trim(),
                classe: (card.querySelector('.class, .bus-type, .classe')?.innerText || '').includes('VIP') ? 'VIP Class' : 'Classique',
                source: "Scraping Live (unitedexpress.cm)"
            }));
        });

        return trajets.filter(t => t.heure !== 'N/A');

    } catch (error) {
        console.error("❌ United Express:", error.message);
        return [];
    } finally {
        if (browser) await browser.close();
    }
}

// ─────────────────────────────────────────────
// SCRAPER 2 : Cerises Express
// URL : https://booking.cerisesexpress.cm/
// ─────────────────────────────────────────────
async function fetchCerisesExpress(depart, arrivee, date) {
    let browser = null;
    try {
        browser = await lancerNavigateur();
        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');

        await page.goto('https://booking.cerisesexpress.cm/', { waitUntil: 'networkidle', timeout: 20000 });

        const villeDepart = depart.toUpperCase();
        const villeArrivee = arrivee.toUpperCase();

        await page.selectOption('select[name="departure"]', { label: villeDepart }).catch(() =>
            page.selectOption('select[name="from"]', { label: villeDepart })
        );
        await page.selectOption('select[name="destination"]', { label: villeArrivee }).catch(() =>
            page.selectOption('select[name="to"]', { label: villeArrivee })
        );

        // ✅ Injection de la date
        await remplirDate(page, date);

        await page.click('button[type="submit"]');
        await page.waitForSelector('.trip-card, .available-bus-item, .bus-item', { timeout: 8000 });

        const trajets = await page.evaluate(() => {
            const cards = document.querySelectorAll('.trip-card, .available-bus-item, .bus-item');
            return Array.from(cards).map(card => ({
                nom: "Cerises Express",
                heure: card.querySelector('.time, .departure-time, .heure')?.innerText?.trim() || 'N/A',
                prix: (card.querySelector('.price, .trip-price, .prix')?.innerText || '6 000 XAF').replace('frs', 'XAF').replace('FCFA', 'XAF').trim(),
                classe: (card.querySelector('.class, .bus-type, .classe')?.innerText || '').includes('VIP') ? 'VIP Class' : 'Classique',
                source: "Scraping Live (cerisesexpress.cm)"
            }));
        });

        return trajets.filter(t => t.heure !== 'N/A');

    } catch (error) {
        console.error("❌ Cerises Express:", error.message);
        return [];
    } finally {
        if (browser) await browser.close();
    }
}

// ─────────────────────────────────────────────
// SCRAPER 3 : Touristique Express
// URL : https://www.booking-touristique-express.net/
// ─────────────────────────────────────────────
async function fetchTouristiqueExpress(depart, arrivee, date) {
    let browser = null;
    try {
        browser = await lancerNavigateur();
        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');

        await page.goto('https://www.booking-touristique-express.net/', { waitUntil: 'networkidle', timeout: 20000 });

        const villeDepart = depart.charAt(0).toUpperCase() + depart.slice(1).toLowerCase();
        const villeArrivee = arrivee.charAt(0).toUpperCase() + arrivee.slice(1).toLowerCase();

        await page.selectOption('select[name="departure"], select#departure', { label: villeDepart });
        await page.selectOption('select[name="destination"], select#destination', { label: villeArrivee });

        // ✅ Injection de la date
        await remplirDate(page, date);

        await page.click('button[type="submit"], #btn-search');
        await page.waitForSelector('.trip-card, .available-bus-item, tr.trip-row', { timeout: 8000 });

        const trajets = await page.evaluate(() => {
            const cards = document.querySelectorAll('.trip-card, .available-bus-item, tr.trip-row');
            return Array.from(cards).map(card => ({
                nom: "Touristique Express 🌟",
                heure: card.querySelector('.time, .departure-time, .heure')?.innerText?.trim() || 'N/A',
                prix: (card.querySelector('.price, .trip-price, .prix')?.innerText || '7 500 XAF').replace('frs', 'XAF').replace('FCFA', 'XAF').trim(),
                classe: (() => {
                    const t = card.querySelector('.class, .bus-type, .classe')?.innerText || '';
                    return t.includes('VIP') || t.includes('Couchette') ? 'VIP Couchette' : 'Premium';
                })(),
                source: "Scraping Live (touristique-express.net)"
            }));
        });

        return trajets.filter(t => t.heure !== 'N/A');

    } catch (error) {
        console.error("❌ Touristique Express:", error.message);
        return [];
    } finally {
        if (browser) await browser.close();
    }
}

// ─────────────────────────────────────────────
// SCRAPER 4 : Men Travel
// URL : https://men-travel.cm/
// ─────────────────────────────────────────────
async function fetchMenTravel(depart, arrivee, date) {
    let browser = null;
    try {
        browser = await lancerNavigateur();
        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');

        await page.goto('https://men-travel.cm/', { waitUntil: 'networkidle', timeout: 20000 });

        const villeDepart = depart.charAt(0).toUpperCase() + depart.slice(1).toLowerCase();
        const villeArrivee = arrivee.charAt(0).toUpperCase() + arrivee.slice(1).toLowerCase();

        await page.selectOption('select[name="from"], select[name="departure"], #departure', { label: villeDepart });
        await page.selectOption('select[name="to"], select[name="destination"], #destination', { label: villeArrivee });

        // ✅ Injection de la date
        await remplirDate(page, date);

        await page.click('button[type="submit"], .btn-search, #search-submit');
        await page.waitForSelector('.trip-item, .bus-card, tr.available-trip', { timeout: 8000 });

        const trajets = await page.evaluate(() => {
            const items = document.querySelectorAll('.trip-item, .bus-card, tr.available-trip');
            return Array.from(items).map(item => ({
                nom: "Men Travel",
                heure: item.querySelector('.time, .departure, .heure')?.innerText?.trim() || 'N/A',
                prix: (item.querySelector('.price, .amount, .prix')?.innerText || '6 000 XAF').replace('frs', 'XAF').replace('FCFA', 'XAF').trim(),
                classe: (item.querySelector('.class, .service, .classe')?.innerText || '').includes('VIP') ? 'VIP Class' : 'Classique',
                source: "Scraping Live (men-travel.cm)"
            }));
        });

        return trajets.filter(t => t.heure !== 'N/A');

    } catch (error) {
        console.error("❌ Men Travel:", error.message);
        return [];
    } finally {
        if (browser) await browser.close();
    }
}

// ─────────────────────────────────────────────
// SCRAPER 5 : Global Voyages
// URL : https://global-voyages.cm/
// ─────────────────────────────────────────────
async function fetchGlobalVoyages(depart, arrivee, date) {
    let browser = null;
    try {
        browser = await lancerNavigateur();
        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');

        await page.goto('https://global-voyages.cm/', { waitUntil: 'networkidle', timeout: 20000 });

        const villeDepart = depart.toUpperCase();
        const villeArrivee = arrivee.toUpperCase();

        await page.selectOption('select[name="from"], select[name="departure"]', { label: villeDepart });
        await page.selectOption('select[name="to"], select[name="destination"]', { label: villeArrivee });

        // ✅ Injection de la date
        await remplirDate(page, date);

        await page.click('button[type="submit"], .search-btn');
        await page.waitForSelector('.trip-box, .bus-list-item, tr.trip-data', { timeout: 8000 });

        const trajets = await page.evaluate(() => {
            const elements = document.querySelectorAll('.trip-box, .bus-list-item, tr.trip-data');
            return Array.from(elements).map(el => ({
                nom: "Global Voyages",
                heure: el.querySelector('.time, .departure-time, .heure')?.innerText?.trim() || 'N/A',
                prix: (el.querySelector('.price, .amount, .prix')?.innerText || '6 000 XAF').replace('frs', 'XAF').replace('FCFA', 'XAF').trim(),
                classe: (el.querySelector('.class, .bus-type, .classe')?.innerText || '').includes('VIP') ? 'VIP Class' : 'Classique',
                source: "Scraping Live (global-voyages.cm)"
            }));
        });

        return trajets.filter(t => t.heure !== 'N/A');

    } catch (error) {
        console.error("❌ Global Voyages:", error.message);
        return [];
    } finally {
        if (browser) await browser.close();
    }
}

// ─────────────────────────────────────────────
// HANDLER PRINCIPAL — Point d'entrée Netlify
// ─────────────────────────────────────────────
exports.handler = async function(event, context) {
    const params = event.queryStringParameters || {};
    const depart  = (params.depart  || "douala").toLowerCase().trim();
    const arrivee = (params.arrivee || "yaounde").toLowerCase().trim();
    const date    = params.date || new Date().toISOString().split('T')[0]; // fallback = aujourd'hui

    if (depart === arrivee) {
        return {
            statusCode: 400,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
            body: JSON.stringify({ error: "Départ et arrivée identiques." })
        };
    }

    try {
        const axeDoualaYaounde = (depart === "douala" && arrivee === "yaounde") || (depart === "yaounde" && arrivee === "douala");
        const axeNord = (arrivee === "ngaoundere" || arrivee === "garoua" || arrivee === "maroua");

        let promesses = [];

        if (axeDoualaYaounde) {
            promesses = [
                fetchUnitedExpress(depart, arrivee, date),
                fetchCerisesExpress(depart, arrivee, date),
                fetchMenTravel(depart, arrivee, date),
                fetchGlobalVoyages(depart, arrivee, date),
            ];
        } else if (axeNord) {
            promesses = [
                fetchTouristiqueExpress(depart, arrivee, date),
                fetchMenTravel(depart, arrivee, date),
            ];
        } else {
            promesses = [
                fetchUnitedExpress(depart, arrivee, date),
                fetchCerisesExpress(depart, arrivee, date),
                fetchMenTravel(depart, arrivee, date),
                fetchGlobalVoyages(depart, arrivee, date),
            ];
        }

        const resultats = await Promise.allSettled(promesses);

        let tousLesTrajets = [];
        resultats.forEach(r => {
            if (r.status === 'fulfilled' && Array.isArray(r.value)) {
                tousLesTrajets = tousLesTrajets.concat(r.value);
            }
        });

        tousLesTrajets.sort((a, b) => a.heure.localeCompare(b.heure));

        return {
            statusCode: 200,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
            body: JSON.stringify(tousLesTrajets)
        };

    } catch (error) {
        console.error("❌ Erreur handler principal:", error);
        return {
            statusCode: 500,
            headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
            body: JSON.stringify({ error: "Erreur serveur lors du scraping." })
        };
    }
}; 