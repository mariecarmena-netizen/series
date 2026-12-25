const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const model = script.slice(0, script.indexOf('  document.addEventListener("error"'));

function app(seed = null, instant = '2026-10-08T14:00:00Z') {
  const clock = {now: new Date(instant).getTime()};
  class ClockDate extends Date {
    constructor(...args) { super(...(args.length ? args : [clock.now])); }
    static now() { return clock.now; }
  }
  const context = vm.createContext({Date: ClockDate, localStorage: {getItem: () => seed && JSON.stringify(seed)}});
  vm.runInContext(fs.readFileSync(path.join(root, 'release-data.js'), 'utf8'), context);
  vm.runInContext(model, context);
  return {
    read: expression => vm.runInContext(expression, context),
    at: instant => {clock.now = new Date(instant).getTime();}
  };
}

const fresh = app();
assert.equal(fresh.read('catalog.length'), 118);
assert.equal(fresh.read('new Set(catalog.map(s => s.id)).size'), 118);
assert.equal(fresh.read('new Set(releaseEvents.map(e => `${e.serieId}:${e.season}:${e.episode}`)).size'), fresh.read('releaseEvents.length'));
assert.equal(fresh.read('releaseEvents.every(e => /^\u005cd{4}-\u005cd{2}-\u005cd{2}$/.test(e.date) && catalog.some(s => s.id === e.serieId && s.seasons.some(t => t.season === e.season && t.total >= e.episode)))'), true);
assert.equal(fresh.read('catalog.every(s => new Set(s.seasons.map(t => t.season)).size === s.seasons.length)'), true);
assert.equal(fresh.read('RELEASE_REVIEW.events.every(e => releaseEvents.find(r => r.serieId === e.serieId && r.season === e.season && r.episode === e.episode).serie === getCatalogSerie(e.serieId).name)'), true);
assert.equal(fresh.read("releaseEvents.filter(e => e.date === '2026-10-23')[0].serieId"), 'the-traitors-us');
assert.equal(fresh.read('catalog.every(s => RELEASE_REVIEW.providerSources[s.id]?.length > 0)'), true);
assert.equal(fresh.read('RELEASE_REVIEW.reviewedOn'), '2026-12-25');
assert.equal(fresh.read('RELEASE_REVIEW.fullReviewedOn'), '2026-12-25');
assert.equal(fresh.read('RELEASE_REVIEW.reviewScope'), 'full');
assert.equal(fresh.read('RELEASE_REVIEW.reviewedSeriesCount'), 117);
assert.equal(fresh.read('new Set(RELEASE_REVIEW.reviewedSeriesIds).size'), fresh.read('RELEASE_REVIEW.reviewedSeriesCount'));
assert.equal(fresh.read("RELEASE_REVIEW.reviewedSeriesIds.every(id => RELEASE_REVIEW.series[id]?.reviewedOn === RELEASE_REVIEW.reviewedOn && getCatalogSerie(id))"), true);
assert.equal(fresh.read('RELEASE_REVIEW.catalogUpdatedOn'), '2026-12-25');
assert.equal(fresh.read('new Set(releaseEvents.map(e => e.serieId)).size'), 118);
assert.ok(fresh.read('releaseEvents.length') > 6000);
const audit = JSON.parse(fs.readFileSync(path.join(root, 'catalog-review.json'), 'utf8'));
assert.equal(audit.catalogSize, 118);
assert.equal(audit.calendarEventCount, fresh.read('releaseEvents.length'));
assert.equal(audit.series.length, 118);
assert.equal(audit.reviewedSeriesCount, 117);
assert.equal(audit.reviewedSeriesIds.length, 117);
assert.ok(audit.series.filter(s => audit.reviewedSeriesIds.includes(s.id)).every(s => s.reviewedOn === audit.reviewedOn));
assert.ok(audit.series.every(s => fresh.read(`RELEASE_REVIEW.series[${JSON.stringify(s.id)}].reviewedOn`) === s.reviewedOn));
assert.ok(audit.series.every(s => s.reviewedOn <= audit.catalogUpdatedOn && s.sources.length > 0 && s.verification.checkedOn === s.reviewedOn));
assert.equal(fresh.read("Object.values(RELEASE_REVIEW.series).filter(s => s.providerReviewedOn === '2026-12-25').length"), 116);
assert.equal(audit.changes.providerSeriesChecked + audit.changes.officialOnlySeriesChecked, audit.reviewedSeriesCount);
assert.ok(audit.series.filter(s => s.provider?.id).every(s => s.verification.regularEpisodes > 0 && /^[a-f0-9]{64}$/.test(s.verification.sha256.show) && /^[a-f0-9]{64}$/.test(s.verification.sha256.episodes)));
assert.equal(fresh.read('releaseEvents.length'), 8635);
assert.equal(fresh.read('releaseEvents.every(e => typeof e.title === "string" && e.title.trim().length > 0)'), true);
assert.equal(fresh.read('catalog.every(s => s.seasons.every(t => t.episodes.every(e => e.number <= t.total)))'), true);

// Harry Potter: estreno doble y pauta española, con títulos y T2 pendientes.
const harry = app(null, '2026-12-25T07:59:59Z');
const harryAvailable = () => harry.read("availableEpisodeLimit(getCatalogSerie('harry-potter'), getCatalogSerie('harry-potter').seasons[0])");
assert.equal(harryAvailable(), 0);
harry.at('2026-12-25T08:00:00Z');
assert.equal(harryAvailable(), 2);
assert.equal(harry.read("catalogFilterKind(getCatalogSerie('harry-potter'))"), 'airing');
assert.equal(harry.read("getCatalogSerie('harry-potter').seasons[0].episodes.length"), 2);
assert.equal(harry.read("getCatalogSerie('harry-potter').seasons[0].episodes[1].title"), 'The Sorting Hat');
assert.equal(harry.read("releaseEvents.filter(e => e.serieId === 'harry-potter').length"), 8);
assert.equal(harry.read("releaseEvents.filter(e => e.serieId === 'harry-potter').every(e => e.sourceKind === 'official' && e.sourceUrl === 'https://help.hbomax.com/ES/Answer/Detail/000002823')"), true);
assert.equal(harry.read("releaseEvents.find(e => e.serieId === 'harry-potter' && e.episode === 3).date"), '2027-01-04');
assert.equal(harry.read("getCatalogSerie('harry-potter').seasons[1].total"), 0);
assert.equal(harry.read("getCatalogSerie('harry-potter').seasons[1].totalKnown"), false);
assert.equal(harry.read("getCatalogSerie('harry-potter').seasons[1].available"), false);
harry.at('2027-01-04T00:59:59Z');
assert.equal(harryAvailable(), 2);
harry.at('2027-01-04T01:00:00Z');
assert.equal(harryAvailable(), 3);
harry.at('2027-02-08T01:00:00Z');
assert.equal(harryAvailable(), 8);
assert.equal(harry.read("releaseEvents.some(e => e.serieId === 'harry-potter' && e.season === 2)"), false);
assert.equal(audit.series.find(s => s.id === 'harry-potter').availableEpisodes, 2);
assert.equal(audit.series.find(s => s.id === 'harry-potter').titleReview.pendingSpecificTitles, 6);

// Incorporaciones independientes: LOL España respeta las dos tandas sin inventar horas.
const primeAdditions = app(null, '2026-12-18T12:00:00Z');
assert.equal(primeAdditions.read("getCatalogSerie('mascarade-qui-est-qui').seasons[0].episodes.length"), 6);
assert.equal(primeAdditions.read("getCatalogSerie('lol-si-te-ries-pierdes-espana').seasons.length"), 3);
assert.equal(primeAdditions.read("serieTotals(clone(getCatalogSerie('lol-si-te-ries-pierdes-espana'))).availableEpisodes"), 12);
primeAdditions.at('2026-12-18T23:00:00Z');
assert.equal(primeAdditions.read("serieTotals(clone(getCatalogSerie('lol-si-te-ries-pierdes-espana'))).availableEpisodes"), 16);
primeAdditions.at('2026-12-25T22:59:59Z');
assert.equal(primeAdditions.read("serieTotals(clone(getCatalogSerie('lol-si-te-ries-pierdes-espana'))).availableEpisodes"), 16);
primeAdditions.at('2026-12-25T23:00:00Z');
assert.equal(primeAdditions.read("serieTotals(clone(getCatalogSerie('lol-si-te-ries-pierdes-espana'))).availableEpisodes"), 18);
assert.match(primeAdditions.read("releaseStatusText(getCatalogSerie('lol-si-te-ries-pierdes-espana'))"), /completa.*6\/6/);
assert.equal(primeAdditions.read("getCatalogSerie('lol-qui-rit-sort-france').seasons.length"), 7);
assert.equal(primeAdditions.read("releaseEvents.filter(e => ['mascarade-qui-est-qui', 'lol-si-te-ries-pierdes-espana'].includes(e.serieId)).every(e => !e.releaseAt)"), true);
assert.equal(primeAdditions.read("releaseEvents.filter(e => e.serieId === 'lol-si-te-ries-pierdes-espana' && e.season === 3 && e.sourceKind === 'official').length"), 6);
assert.equal(primeAdditions.read("getCatalogSerie('mascarade-qui-est-qui').seasons[0].episodes.at(-1).title"), 'Élu');

// Apple TV: temporadas renovadas y capítulos con fecha pero todavía sin título.
const apple = app(null, '2026-12-20T12:00:00Z');
assert.equal(apple.read("getCatalogSerie('brothers').seasons[0].total"), 8);
assert.equal(apple.read("getCatalogSerie('bad-sisters').seasons.reduce((n, s) => n + s.total, 0)"), 18);
assert.equal(apple.read("getCatalogSerie('pluribus').seasons[1].total"), 10);
assert.equal(apple.read("availableEpisodeLimit(getCatalogSerie('pluribus'), getCatalogSerie('pluribus').seasons[1])"), 0);
assert.equal(apple.read("releaseEvents.some(e => e.serieId === 'pluribus' && e.season === 2)"), false);
assert.equal(apple.read("catalogFilterKind(getCatalogSerie('pluribus'))"), 'upcoming');
assert.equal(apple.read("serieTotals(clone(getCatalogSerie('bad-monkey'))).availableEpisodes"), 13);
assert.equal(apple.read("getCatalogSerie('bad-monkey').seasons[1].episodes.length"), 5);
assert.equal(apple.read("getCatalogSerie('bad-monkey').seasons[1].episodes.some(e => /TBA|TBD/.test(e.title))"), false);
assert.equal(apple.read("getCatalogSerie('bad-monkey').seasons[2].totalKnown"), false);
assert.equal(apple.read("getCatalogSerie('bad-monkey').seasons[2].total"), 0);
assert.equal(apple.read("releaseEvents.some(e => e.serieId === 'bad-monkey' && e.season === 3)"), false);
assert.equal(apple.read("releaseEvents.filter(e => ['pluribus','brothers','bad-sisters','bad-monkey'].includes(e.serieId)).every(e => !e.releaseAt)"), true);
assert.equal(apple.read("releaseEvents.filter(e => e.serieId === 'bad-monkey' && e.season === 2).every(e => e.sourceKind === 'official')"), true);
assert.equal(apple.read("releaseEvents.find(e => e.serieId === 'bad-monkey' && e.season === 2 && e.episode === 10).date"), '2027-02-03');
apple.at('2026-12-23T22:59:59Z');
assert.equal(apple.read("availableEpisodeLimit(getCatalogSerie('bad-monkey'), getCatalogSerie('bad-monkey').seasons[1])"), 3);
apple.at('2026-12-23T23:00:00Z');
assert.equal(apple.read("availableEpisodeLimit(getCatalogSerie('bad-monkey'), getCatalogSerie('bad-monkey').seasons[1])"), 4);

// Los programas franceses conservan los títulos, los huecos y las fechas verificadas.
for (const [id, seasons, titles, dated] of [
  ['faites-entrer-laccuse', 27, 320, 320],
  ['enquetes-criminelles', 17, 353, 353],
  ['chroniques-criminelles', 10, 153, 133]
]) {
  assert.equal(fresh.read(`getCatalogSerie('${id}').seasons.length`), seasons);
  assert.equal(fresh.read(`getCatalogSerie('${id}').seasons.reduce((n, s) => n + s.episodes.length, 0)`), titles);
  assert.equal(fresh.read(`releaseEvents.filter(e => e.serieId === '${id}').length`), dated);
  assert.equal(fresh.read(`releaseEvents.filter(e => e.serieId === '${id}').every(e => !e.releaseAt && e.sourceKind === 'provider' && e.sourceUrl)`), true);
  assert.equal(fresh.read(`RELEASE_REVIEW.series['${id}'].reviewedOn`), '2026-12-25');
  assert.equal(fresh.read(`getCatalogSerie('${id}').seasons.at(-1).totalKnown`), false);
}
assert.equal(fresh.read("getCatalogSerie('faites-entrer-laccuse').seasons.at(-1).total"), 4);
assert.equal(fresh.read("getCatalogSerie('enquetes-criminelles').seasons.find(s => s.season === 10).episodes.some(e => e.number === 19)"), false);
assert.equal(fresh.read("getCatalogSerie('enquetes-criminelles').seasons.find(s => s.season === 16).episodes.find(e => e.number === 4).title"), "Sa mère et sa petite amie assassinées : le rescapé raconte sa nuit d'horreur");
assert.equal(fresh.read("releaseEvents.find(e => e.serieId === 'enquetes-criminelles' && e.season === 16 && e.episode === 4).date"), '2023-09-27');
assert.equal(fresh.read("getCatalogSerie('chroniques-criminelles').seasons.find(s => s.season === 4).episodes.some(e => e.number === 12)"), true);
assert.equal(fresh.read("releaseEvents.some(e => e.serieId === 'chroniques-criminelles' && e.season === 4 && e.episode === 12)"), false);
assert.match(fresh.read("getCatalogSerie('chroniques-criminelles').status"), /En emisión/);
assert.equal(fresh.read("platformsForSerie(getCatalogSerie('enquetes-criminelles')).some(p => p.name === 'M6+')"), true);
assert.equal(fresh.read("platformsForSerie(getCatalogSerie('faites-entrer-laccuse')).some(p => p.name === 'RMC+')"), true);

assert.equal(fresh.read("getCatalogSerie('forensic-files').seasons.length"), 14);
assert.equal(fresh.read("serieTotals(clone(getCatalogSerie('forensic-files'))).availableEpisodes"), 400);
assert.equal(fresh.read("getCatalogSerie('forensic-files').seasons[0].episodes[0].title"), 'The Disappearance of Helle Crafts');
assert.equal(fresh.read("getCatalogSerie('forensic-files').seasons[13].episodes[20].title"), 'Expert Witness');
assert.equal(fresh.read("releaseEvents.filter(e => e.serieId === 'forensic-files').length"), 400);
assert.equal(fresh.read("releaseEvents.find(e => e.serieId === 'forensic-files' && e.season === 1 && e.episode === 1).date"), '1996-04-22');
assert.equal(fresh.read("releaseEvents.filter(e => e.serieId === 'forensic-files').every(e => e.releaseAt && e.date === currentReleaseDateKey(new Date(e.releaseAt)))"), true);
assert.equal(fresh.read("releaseEvents.find(e => e.serieId === 'big-brother-us' && e.season === 28 && e.episode === 23).releaseAt"), '2026-08-24T00:00:00+00:00');

// Los anuncios oficiales y las fechas del proveedor se distinguen sin inventar horarios.
assert.equal(fresh.read("releaseEvents.find(e => e.serieId === 'koh-lanta' && e.season === 34 && e.episode === 10).date"), '2026-10-27');
assert.equal(fresh.read("releaseEvents.find(e => e.serieId === 'koh-lanta' && e.season === 34 && e.episode === 10).releaseAt"), '2026-10-27T20:10:00Z');
assert.equal(fresh.read("releaseEvents.find(e => e.serieId === 'koh-lanta' && e.season === 34 && e.episode === 11).releaseAt"), '2026-11-03T20:10:00Z');
assert.equal(fresh.read("releaseEvents.find(e => e.serieId === 'koh-lanta' && e.season === 34 && e.episode === 9).sourceUrl"), 'https://tf1pro.com/programmes/diffusion/2026-10-20-2110-koh-lanta-emission-9-partie-1');
assert.equal(fresh.read("releaseEvents.find(e => e.serieId === 'love-is-blind-us' && e.season === 11 && e.episode === 1).sourceKind"), 'official');
assert.doesNotMatch(fresh.read("releaseEvents.find(e => e.serieId === 'love-is-blind-us' && e.season === 11 && e.episode === 1).note"), /pendiente de confirmación/);
assert.equal(fresh.read("releaseEvents.find(e => e.serieId === 'the-traitors-us' && e.season === 5 && e.episode === 6).sourceKind"), 'provider');
assert.equal(fresh.read("releaseEvents.find(e => e.serieId === 'only-murders-in-the-building' && e.season === 6 && e.episode === 10).date"), '2027-01-26');
assert.equal(fresh.read("releaseEvents.find(e => e.serieId === 'dexter-resurrection' && e.season === 2 && e.episode === 3).date"), '2026-11-13');
assert.equal(fresh.read("getCatalogSerie('a-good-girls-guide-to-murder').seasons.find(s => s.season === 3).total"), 4);
assert.equal(fresh.read("getCatalogSerie('brain-games').seasons.find(s => s.season === 9).total"), 20);
assert.equal(fresh.read("getCatalogSerie('people-magazine-investigates').seasons.find(s => s.season === 9).episodes[13].title"), 'The University of Cosmic Intelligence Cult');
assert.equal(fresh.read("getCatalogSerie('people-magazine-investigates').seasons.find(s => s.season === 9).episodes[14].title"), 'The Cult of the Soulful Journey');
assert.equal(fresh.read("releaseEvents.some(e => /Celebrating Champions/.test(e.title))"), false);

const today = app(null, '2026-10-11T10:00:00Z');
assert.equal(today.read("availableEpisodeLimit(getCatalogSerie('the-traitors-us'), getCatalogSerie('the-traitors-us').seasons.find(s => s.season === 5))"), 5);
assert.equal(today.read('calendarUpcomingEvents(Infinity).length'), 226);
assert.equal(today.read("undatedUpcomingForFollowedSeries().some(e => e.serieId === 'dexter-resurrection')"), false);
assert.equal(today.read("ui.calendarScope = 'followed'; calendarUpcomingEvents(Infinity).length"), 0);

function available(app, id, season) {
  return app.read(`availableEpisodeLimit(getCatalogSerie('${id}'), getCatalogSerie('${id}').seasons.find(s => s.season === ${season}))`);
}

// La revisión conserva los 24 capítulos históricos y fecha las tres tandas de T3.
const devilsPlan = app(null, '2026-11-03T12:00:00Z');
assert.equal(devilsPlan.read("getCatalogSerie('el-plan-del-diablo').platform"), 'Netflix');
assert.equal(devilsPlan.read("serieTotals(clone(getCatalogSerie('el-plan-del-diablo'))).availableEpisodes"), 24);
assert.equal(devilsPlan.read("getCatalogSerie('el-plan-del-diablo').seasons.find(s => s.season === 3).total"), 14);
assert.equal(devilsPlan.read("releaseEvents.filter(e => e.serieId === 'el-plan-del-diablo').length"), 38);
assert.equal(devilsPlan.read("releaseEvents.filter(e => e.serieId === 'el-plan-del-diablo').every(e => !e.releaseAt)"), true);
assert.equal(devilsPlan.read("releaseEvents.find(e => e.serieId === 'el-plan-del-diablo' && e.season === 3).sourceKind"), 'official');
assert.match(devilsPlan.read("releaseStatusText(getCatalogSerie('el-plan-del-diablo'))"), /pendiente de estreno.*0\/14.*10\/11\/2026/);
assert.equal(devilsPlan.read("undatedUpcomingForFollowedSeries().some(e => e.serieId === 'el-plan-del-diablo')"), false);
devilsPlan.at('2026-11-10T22:59:59Z');
assert.equal(available(devilsPlan, 'el-plan-del-diablo', 3), 0);
devilsPlan.at('2026-11-10T23:00:00Z');
assert.equal(available(devilsPlan, 'el-plan-del-diablo', 3), 5);
devilsPlan.at('2026-11-17T22:59:59Z');
assert.equal(available(devilsPlan, 'el-plan-del-diablo', 3), 5);
devilsPlan.at('2026-11-17T23:00:00Z');
assert.equal(available(devilsPlan, 'el-plan-del-diablo', 3), 10);
devilsPlan.at('2026-11-24T23:00:00Z');
assert.equal(available(devilsPlan, 'el-plan-del-diablo', 3), 14);

const vision = app(null, '2026-10-14T00:59:59Z');
assert.equal(available(vision, 'vision-quest', 1), 0);
vision.at('2026-10-14T01:00:00Z');
assert.equal(available(vision, 'vision-quest', 1), 2);
vision.at('2026-10-21T01:00:00Z');
assert.equal(available(vision, 'vision-quest', 1), 4);
vision.at('2026-11-04T01:59:59Z');
assert.equal(available(vision, 'vision-quest', 1), 6);
vision.at('2026-11-04T02:00:00Z');
assert.equal(available(vision, 'vision-quest', 1), 7);
assert.equal(vision.read("releaseEvents.find(e => e.serieId === 'vision-quest' && e.episode === 1).sourceKind"), 'official');
assert.equal(vision.read("releaseEvents.find(e => e.serieId === 'vision-quest' && e.episode === 2).sourceKind"), 'official');
assert.equal(available(fresh, 'big-brother-us', 28), 41);
assert.equal(available(fresh, 'koh-lanta', 34), 7);
assert.equal(available(fresh, 'the-traitors-us', 5), 4);
assert.equal(available(fresh, 'love-is-blind-us', 11), 0);
assert.equal(available(fresh, 'ghosts-us', 6), 0);
assert.equal(available(fresh, 'lupin', 4), 0);
assert.match(fresh.read("releaseStatusText(getCatalogSerie('big-brother-us'))"), /completa.*41\/41.*29 y 30/);
assert.equal(fresh.read("catalogFilterKind(getCatalogSerie('big-brother-us'))"), 'upcoming');
assert.equal(fresh.read("catalogFilterKind(getCatalogSerie('koh-lanta'))"), 'airing');
assert.equal(fresh.read("nextCatalogRelease(getCatalogSerie('the-traitors-us')).date"), '2026-10-09');
assert.doesNotMatch(fresh.read("getCatalogSerie('ghosts-us').description"), /Próximo 29\/10\/2026/);
assert.doesNotMatch(fresh.read("getCatalogSerie('only-murders-in-the-building').description"), /50\/50 emitidos/);
assert.doesNotMatch(fresh.read("getCatalogSerie('lupin').description"), /Próximo|17\/25 emitidos/);

// NBC estrena durante la madrugada siguiente en Madrid.
fresh.at('2026-10-08T23:59:59Z');
assert.equal(available(fresh, 'the-traitors-us', 5), 4);
fresh.at('2026-10-09T00:00:00Z');
assert.equal(available(fresh, 'the-traitors-us', 5), 5);
assert.equal(fresh.read("nextCatalogRelease(getCatalogSerie('the-traitors-us')).date"), '2026-10-16');

// El calendario oficial se desbloquea por tandas, sin recargar la app.
fresh.at('2026-10-14T06:59:59Z');
assert.equal(available(fresh, 'love-is-blind-us', 11), 0);
fresh.at('2026-10-14T07:00:00Z');
assert.equal(available(fresh, 'love-is-blind-us', 11), 5);
assert.equal(fresh.read("catalogFilterKind(getCatalogSerie('love-is-blind-us'))"), 'airing');
fresh.at('2026-10-21T07:00:00Z');
assert.equal(available(fresh, 'love-is-blind-us', 11), 8);
fresh.at('2026-10-28T07:00:00Z');
assert.equal(available(fresh, 'love-is-blind-us', 11), 11);
fresh.at('2026-11-04T07:59:59Z');
assert.equal(available(fresh, 'love-is-blind-us', 11), 11);
fresh.at('2026-11-04T08:00:00Z');
assert.equal(available(fresh, 'love-is-blind-us', 11), 12);
assert.equal(fresh.read("catalogFilterKind(getCatalogSerie('love-is-blind-us'))"), 'airing');
fresh.at('2026-11-09T01:59:59Z');
assert.equal(available(fresh, 'love-is-blind-us', 11), 12);
fresh.at('2026-11-09T02:00:00Z');
assert.equal(available(fresh, 'love-is-blind-us', 11), 13);
assert.match(fresh.read("releaseStatusText(getCatalogSerie('love-is-blind-us'))"), /completa/);
assert.equal(fresh.read("catalogFilterKind(getCatalogSerie('love-is-blind-us'))"), 'complete');

fresh.at('2026-10-23T06:59:59Z');
assert.equal(available(fresh, 'lupin', 4), 0);
fresh.at('2026-10-23T07:00:00Z');
assert.equal(available(fresh, 'lupin', 4), 8);
assert.match(fresh.read("releaseStatusText(getCatalogSerie('lupin'))"), /completa/);
assert.equal(fresh.read("catalogFilterKind(getCatalogSerie('lupin'))"), 'complete');
fresh.at('2026-10-13T19:09:59Z');
assert.equal(available(fresh, 'koh-lanta', 34), 7);
fresh.at('2026-10-13T19:10:00Z');
assert.equal(available(fresh, 'koh-lanta', 34), 8);
fresh.at('2026-10-20T19:10:00Z');
assert.equal(available(fresh, 'koh-lanta', 34), 9);
assert.match(fresh.read("releaseStatusText(getCatalogSerie('koh-lanta'))"), /en emisión.*9\/13/);

// Una fecha sin hora no implica disponibilidad a medianoche.
fresh.at('2026-10-30T10:00:00Z');
assert.equal(available(fresh, 'dexter-resurrection', 2), 0);
fresh.at('2026-10-31T00:00:00Z');
assert.equal(available(fresh, 'dexter-resurrection', 2), 1);
assert.equal(fresh.read("serieTotals(getCatalogSerie('dexter-resurrection')).upcomingUnknownSeason"), false);
assert.equal(fresh.read("getCatalogSerie('dexter-resurrection').seasons.find(s => s.season === 2).total"), 10);

// Los dos cambios de horario no alteran las fechas/horas de Madrid.
assert.equal(fresh.read("releaseEvents.find(e => e.serieId === 'the-traitors-us' && e.season === 5 && e.episode === 8).date"), '2026-10-30');
assert.match(fresh.read("releaseAvailabilityText(releaseEvents.find(e => e.serieId === 'the-traitors-us' && e.season === 5 && e.episode === 8))"), /01:00/);
assert.equal(fresh.read("releaseEvents.find(e => e.serieId === 'ghosts-us' && e.season === 6 && e.episode === 1).date"), '2026-10-30');
assert.equal(fresh.read("new Intl.DateTimeFormat('en-GB', {timeZone:'America/Los_Angeles',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(releaseEvents.find(e => e.serieId === 'love-is-blind-us' && e.season === 11 && e.episode === 12).releaseAt))"), '00:00');

// Actualizar el catálogo conserva contadores, ritmo e historial existentes.
const old = app();
const seed = JSON.parse(old.read(`JSON.stringify({mySeries: ['koh-lanta','big-brother-us','love-is-blind-uk','ghosts-us'].map(id => clone(getCatalogSerie(id))), watchHistory: [{serieId:'koh-lanta',season:34,watchedAt:'2026-10-06T22:00:00'}]})`));
seed.mySeries.forEach(s => {
  s.episodesPerDay = 3;
  s.lastWatchedAt = '2026-10-06T22:00:00';
  s.seasons.forEach(t => {t.watched = t.total;});
});
const koh = seed.mySeries.find(s => s.id === 'koh-lanta').seasons.find(s => s.season === 34);
koh.total = 7;
koh.watched = 6;
koh.note = 'Koh-Lanta All Stars · 6 emisiones disponibles · próxima 06/10/2026';
koh.episodes = koh.episodes.slice(0, 7);
const bb = seed.mySeries.find(s => s.id === 'big-brother-us');
bb.seasons = bb.seasons.filter(s => s.season <= 28);
bb.seasons.find(s => s.season === 28).watched = 40;
const ghost = seed.mySeries.find(s => s.id === 'ghosts-us').seasons.find(s => s.season === 6);
ghost.total = 0;
ghost.watched = 0;
ghost.episodes = [];
const migrated = app(seed);
assert.equal(migrated.read("getSerie('koh-lanta').seasons.find(s => s.season === 34).watched"), 6);
assert.equal(migrated.read("getSerie('big-brother-us').seasons.find(s => s.season === 28).watched"), 40);
assert.equal(migrated.read("getSerie('big-brother-us').seasons.length"), 30);
assert.equal(migrated.read("state.watchHistory.length"), 1);
assert.equal(migrated.read("getSerie('koh-lanta').episodesPerDay"), 3);
assert.equal(migrated.read("getSerie('ghosts-us').seasons.find(s => s.season === 6).totalKnown"), true);
assert.equal(migrated.read("getSerie('ghosts-us').seasons.find(s => s.season === 6).total"), 22);
assert.equal(migrated.read("getSerie('love-is-blind-uk').seasons.find(s => s.season === 3).watched"), 11);
assert.equal(migrated.read("ui.calendarScope = 'followed'; calendarSourceEvents().every(e => state.mySeries.some(s => s.id === e.serieId))"), true);

const reviewed = app(null, '2026-10-19T12:00:00Z');
assert.equal(reviewed.read('calendarUpcomingEvents(Infinity).length'), 212);
assert.equal(reviewed.read('dataReviewSummary()'), 'Catálogo actualizado el 25/12/2026 · 118 series. Revisión completa del 25/12/2026.');
assert.equal(available(reviewed, 'furia', 2), 2);
assert.equal(available(reviewed, 'koh-lanta', 34), 8);
assert.equal(available(reviewed, 'the-traitors-us', 5), 6);
assert.equal(available(reviewed, 'love-is-blind-us', 11), 5);
assert.equal(reviewed.read("releaseEvents.find(e => e.serieId === 'furia' && e.season === 2 && e.episode === 8).date"), '2026-11-27');
assert.equal(reviewed.read("releaseEvents.find(e => e.serieId === 'dexter-resurrection' && e.season === 2 && e.episode === 10).date"), '2027-01-01');
assert.equal(reviewed.read("getCatalogSerie('maximum-pleasure-guaranteed').seasons.find(s => s.season === 2).total"), 0);
assert.equal(reviewed.read("catalogFilterKind(getCatalogSerie('maximum-pleasure-guaranteed'))"), 'upcoming');
assert.equal(reviewed.read("getCatalogSerie('atasco').seasons.find(s => s.season === 5).total"), 6);
assert.equal(reviewed.read("getCatalogSerie('the-four-seasons').seasons.find(s => s.season === 3).total"), 8);
assert.equal(reviewed.read("releaseEvents.filter(e => ['furia','dexter-resurrection'].includes(e.serieId) && e.season === 2 && e.sourceKind === 'provider').every(e => !e.releaseAt)"), true);

// La revisión completa incluye estrenos recientes, nuevos calendarios y sus límites de certeza.
const current = app(null, audit.snapshotAt);
assert.equal(current.read('calendarUpcomingEvents(Infinity).length'), audit.upcomingEventCount);
assert.equal(audit.upcomingEventCount, 62);
assert.equal(available(current, 'vision-quest', 1), 8);
assert.equal(available(current, 'nobody-wants-this', 3), 10);
assert.equal(available(current, 'lupin', 4), 8);
assert.equal(available(current, 'koh-lanta', 34), 13);
assert.equal(available(current, 'love-is-blind-us', 11), 13);
assert.equal(available(current, 'furia', 2), 8);
assert.equal(available(current, 'the-traitors-us', 5), 12);
assert.equal(available(current, 'dexter-resurrection', 2), 8);
assert.equal(available(current, 'the-circle-us', 8), 16);
assert.equal(available(current, 'el-plan-del-diablo', 3), 14);
assert.equal(available(current, 'black-doves', 2), 6);
assert.equal(available(current, 'ghosts-us', 6), 4);
assert.equal(current.read("RELEASE_REVIEW.series['grande-de-espana'].providerStatus"), 'To Be Determined');
assert.equal(current.read("RELEASE_REVIEW.series.lupin.providerStatus"), 'To Be Determined');
assert.match(current.read("releaseStatusText(getCatalogSerie('lupin'))"), /Nueva parte sin anunciar/);
assert.match(current.read("releaseStatusText(getCatalogSerie('dexter-resurrection'))"), /SkyShowtime desde el 31\/10\/2026/);
assert.equal(current.read("getCatalogSerie('nobody-wants-this').seasons.find(s => s.season === 3).episodes[6].title"), 'Watch What Happens');
assert.equal(current.read("getCatalogSerie('love-is-blind-us').seasons.find(s => s.season === 11).episodes[10].title"), 'If Not Now, When?');
assert.equal(current.read("releaseEvents.find(e => e.serieId === 'koh-lanta' && e.season === 34 && e.episode === 13).releaseAt"), '2026-11-17T20:10:00Z');
assert.equal(current.read("releaseEvents.filter(e => e.serieId === 'black-doves' && e.season === 2).length"), 6);
assert.equal(current.read("releaseEvents.filter(e => e.serieId === 'black-doves' && e.season === 2 && e.episode > 1).every(e => e.sourceKind === 'provider' && !e.releaseAt)"), true);
assert.equal(current.read("getCatalogSerie('the-circle-us').seasons.find(s => s.season === 8).total"), 16);
assert.match(current.read("getCatalogSerie('the-circle-us').platform"), /Hulu/);
assert.equal(current.read("releaseEvents.filter(e => e.serieId === 'the-circle-us' && e.season === 8).every(e => e.sourceKind === (e.episode <= 15 ? 'official' : 'press') && Boolean(e.releaseAt) && /Hulu/.test(e.platform))"), true);
assert.equal(current.read("releaseEvents.filter(e => e.serieId === 'ghosts-us' && e.season === 6).length"), 17);
current.at('2026-11-17T12:00:00Z');
assert.equal(available(current, 'the-circle-us', 8), 0);
current.at('2026-11-18T01:59:59Z');
assert.equal(available(current, 'the-circle-us', 8), 0);
current.at('2026-11-18T02:00:00Z');
assert.equal(available(current, 'the-circle-us', 8), 1);
assert.equal(current.read("releaseEvents.find(e => e.serieId === 'the-circle-us' && e.season === 8 && e.episode === 1).date"), '2026-11-18');
assert.equal(current.read("releaseEvents.find(e => e.serieId === 'the-circle-us' && e.season === 8 && e.episode === 15).releaseAt"), '2026-12-18T02:00:00Z');
assert.equal(current.read("releaseEvents.find(e => e.serieId === 'the-circle-us' && e.season === 8 && e.episode === 16).releaseAt"), '2026-12-19T02:00:00Z');
current.at('2026-12-19T01:59:59Z');
assert.equal(available(current, 'the-circle-us', 8), 15);
current.at('2026-12-19T02:00:00Z');
assert.equal(available(current, 'the-circle-us', 8), 16);

// Renovación oficial sin inventar capítulos ni fechas; títulos nuevos en ficha y calendario.
assert.equal(current.read("getCatalogSerie('nobody-wants-this').seasons.find(s => s.season === 4).total"), 0);
assert.equal(current.read("getCatalogSerie('nobody-wants-this').seasons.find(s => s.season === 4).totalKnown"), false);
assert.equal(current.read("undatedUpcomingForFollowedSeries().some(e => e.serieId === 'nobody-wants-this' && e.season === 4)"), true);
assert.equal(current.read("releaseEvents.some(e => e.serieId === 'nobody-wants-this' && e.season === 4)"), false);
assert.equal(current.read("getCatalogSerie('black-doves').seasons.find(s => s.season === 2).episodes[0].title"), 'Black Door');
assert.equal(current.read("getCatalogSerie('only-murders-in-the-building').seasons.find(s => s.season === 6).episodes[9].title"), 'A Knight to Remember');
assert.equal(current.read("getCatalogSerie('love-is-blind-us').seasons.find(s => s.season === 11).episodes[11].title"), 'Everything Is Better with You');
assert.equal(current.read("getCatalogSerie('dexter-resurrection').seasons.find(s => s.season === 2).episodes[1].title"), 'Fallen');
assert.equal(current.read("releaseEvents.find(e => e.serieId === 'dexter-resurrection' && e.season === 2 && e.episode === 3).title"), 'Live Free and Die');
assert.equal(current.read("releaseEvents.filter(e => e.serieId === 'dexter-resurrection' && e.season === 2 && e.episode <= 6).every(e => e.sourceKind === 'official' && !e.releaseAt)"), true);
assert.equal(current.read("getCatalogSerie('ghosts-us').seasons.find(s => s.season === 6).episodes[2].title"), 'Died Hard: A Ghosts Christmas Special - Part One');
assert.equal(audit.series.find(s => s.id === 'ghosts-us').verification.specials, 4);

// Las ampliaciones conservan el seguimiento guardado de las temporadas existentes.
const previousSnapshot = JSON.parse(current.read(`JSON.stringify({
  mySeries: ['el-plan-del-diablo', 'nobody-wants-this', 'ghosts-us', 'dexter-resurrection'].map(id => clone(getCatalogSerie(id))),
  watchHistory: [{serieId:'el-plan-del-diablo', season:3, watchedAt:'2026-11-10T20:00:00'}],
  viewingHistory: {'nobody-wants-this': 1}
})`));
previousSnapshot.mySeries.forEach(s => {
  s.episodesPerDay = 3;
  s.lastWatchedAt = '2026-11-10T20:00:00';
  s.seasons.forEach(t => {t.watched = Math.min(t.total, 2);});
});
previousSnapshot.mySeries.find(s => s.id === 'nobody-wants-this').seasons = previousSnapshot.mySeries.find(s => s.id === 'nobody-wants-this').seasons.filter(t => t.season < 4);
const newReview = app(previousSnapshot, audit.snapshotAt);
assert.equal(newReview.read("getSerie('nobody-wants-this').seasons.find(t => t.season === 4).totalKnown"), false);
assert.equal(newReview.read("getSerie('nobody-wants-this').seasons.find(t => t.season === 3).watched"), 2);
assert.equal(newReview.read("getSerie('el-plan-del-diablo').seasons.find(t => t.season === 3).watched"), 2);
assert.equal(newReview.read("getSerie('ghosts-us').seasons.find(t => t.season === 6).watched"), 2);
assert.equal(newReview.read("getSerie('dexter-resurrection').seasons.find(t => t.season === 2).watched"), 2);
assert.equal(newReview.read("state.mySeries.every(s => s.episodesPerDay === 3 && s.lastWatchedAt === '2026-11-10T20:00:00.000')"), true);
assert.equal(newReview.read('state.watchHistory.length'), 1);
assert.equal(newReview.read("completedWatchCount('nobody-wants-this')"), 1);

// Los especiales conservan su posición guardada; las fechas se asocian por título.
assert.equal(available(current, 'on-the-case-with-paula-zahn', 25), 17);
assert.equal(current.read("releaseEvents.find(e => e.serieId === 'on-the-case-with-paula-zahn' && e.season === 25 && e.episode === 5).date"), '2022-10-10');
assert.equal(current.read("releaseEvents.find(e => e.serieId === 'on-the-case-with-paula-zahn' && e.season === 25 && e.episode === 16).title"), 'Mystery in Coachella Valley');
assert.equal(current.read("getCatalogSerie('lucifer').seasons.find(s => s.season === 4).episodes.length"), 10);
const preserved = app({mySeries: [{...JSON.parse(current.read("JSON.stringify(getCatalogSerie('on-the-case-with-paula-zahn'))")), episodesPerDay: 4, seasons: [{season: 25, total: 15, watched: 15}]}], watchHistory: [{serieId: 'on-the-case-with-paula-zahn', season: 25, watchedAt: '2026-10-20T20:00:00'}]});
assert.equal(preserved.read("getSerie('on-the-case-with-paula-zahn').seasons.find(s => s.season === 25).watched"), 15);
assert.equal(preserved.read("getSerie('on-the-case-with-paula-zahn').episodesPerDay"), 4);
assert.equal(preserved.read('state.watchHistory.length'), 1);

// Revisión del 25/12: nombres publicados en la ficha y el calendario, con su fuente.
assert.equal(audit.changes.providerResponsesChecked, 233);
assert.equal(audit.changes.existingEpisodeTitlesReviewed, 8661);
assert.equal(audit.changes.updatedEpisodeTitles.length, 3);
assert.ok(audit.series.every(s => s.titleReview.checkedOn === s.reviewedOn));
for (const change of audit.changes.updatedEpisodeTitles) {
  const {serieId, season, episode, after} = change;
  assert.equal(current.read(`getCatalogSerie('${serieId}').seasons.find(s => s.season === ${season}).episodes.find(e => e.number === ${episode}).title`), after);
  assert.equal(current.read(`releaseEvents.find(e => e.serieId === '${serieId}' && e.season === ${season} && e.episode === ${episode}).title`), after);
  assert.match(change.sourceUrl, /^https:\/\/(?:www\.(?:tvmaze\.com\/episodes\/|apple\.com\/tv-pr\/|disneyplus\.com\/)|thetvdb\.com\/|programmetv\.ouest-france\.fr\/)/);
}
assert.equal(current.read("getCatalogSerie('the-circle-us').seasons.find(s => s.season === 8).episodes[4].title"), 'Identity Showdown');
assert.equal(current.read("getCatalogSerie('dexter-resurrection').seasons.find(s => s.season === 2).episodes[5].title"), 'Panic Attack');
assert.equal(current.read("getCatalogSerie('recale').seasons[0].episodes[0].title"), 'Infiltrado');
assert.equal(current.read("getCatalogSerie('les-traitres-m6').seasons.find(s => s.season === 6).total"), 8);

// Revisión de títulos completa: nombres nuevos, partes y variantes oficiales conservadas.
assert.equal(audit.changes.newlyPublishedEpisodeTitles, 3);
assert.equal(current.read("getCatalogSerie('the-circle-us').seasons.find(s => s.season === 8).episodes[5].title"), 'Thanks for Nothing');
assert.equal(current.read("getCatalogSerie('the-circle-us').seasons.find(s => s.season === 8).episodes[6].title"), "America's Catfish");
assert.equal(current.read("getCatalogSerie('modern-family').seasons.find(s => s.season === 6).episodes[1].title"), 'Do Not Push');
assert.equal(current.read("getCatalogSerie('modern-family').seasons.find(s => s.season === 11).episodes[17].title"), 'Finale Part 2');
assert.equal(current.read("getCatalogSerie('como-conoci-a-vuestra-madre').seasons.find(s => s.season === 9).episodes[23].title"), 'Last Forever (2)');
assert.equal(current.read("RELEASE_REVIEW.series.furia.providerStatus"), 'To Be Determined');
assert.match(current.read("releaseStatusText(getCatalogSerie('furia'))"), /completa.*8\/8.*pendiente de anuncio/i);
assert.equal(current.read("getCatalogSerie('furia').seasons.find(s => s.season === 2).episodes.filter(e => /título pendiente/.test(e.title)).length"), 7);

// Calendario de Only Murders: prevalece el estreno doble oficial ante el desfase del proveedor.
const london = app(null, '2026-12-08T22:59:59Z');
assert.equal(available(london, 'only-murders-in-the-building', 6), 0);
london.at('2026-12-08T23:00:00Z');
assert.equal(available(london, 'only-murders-in-the-building', 6), 2);
london.at('2026-12-15T23:00:00Z');
assert.equal(available(london, 'only-murders-in-the-building', 6), 4);
london.at('2027-01-26T23:00:00Z');
assert.equal(available(london, 'only-murders-in-the-building', 6), 10);
assert.equal(london.read("releaseEvents.filter(e => e.serieId === 'only-murders-in-the-building' && e.season === 6).map(e => e.date).join(',')"), '2026-12-08,2026-12-08,2026-12-15,2026-12-15,2026-12-22,2026-12-29,2027-01-05,2027-01-12,2027-01-19,2027-01-26');
assert.equal(london.read("releaseEvents.filter(e => e.serieId === 'only-murders-in-the-building' && e.season === 6).every(e => !e.releaseAt)"), true);
assert.equal(london.read("releaseEvents.find(e => e.serieId === 'only-murders-in-the-building' && e.season === 6 && e.episode === 2).sourceKind"), 'official');
assert.match(london.read("releaseEvents.find(e => e.serieId === 'only-murders-in-the-building' && e.season === 6 && e.episode === 8).sourceUrl"), /tvmaze\.com\/episodes\//);
assert.equal(london.read("releaseEvents.find(e => e.serieId === 'only-murders-in-the-building' && e.season === 6 && e.episode === 10).platform"), 'Disney+ (España)');
assert.equal(audit.series.find(s => s.id === 'only-murders-in-the-building').resolvedProviderDiscrepancies[0].currentProviderDates.at(-1), '2027-01-26');

// Los nuevos capítulos regulares de Ghosts se sitúan detrás de los cuatro especiales.
const winter = app(null, '2027-01-22T01:29:59Z');
assert.equal(available(winter, 'ghosts-us', 6), 4);
winter.at('2027-01-22T01:30:00Z');
assert.equal(available(winter, 'ghosts-us', 6), 5);
winter.at('2027-01-26T01:00:00Z');
assert.equal(available(winter, 'ghosts-us', 6), 6);
assert.equal(winter.read("releaseEvents.find(e => e.serieId === 'ghosts-us' && e.season === 6 && e.episode === 7).sourceKind"), 'provider');
assert.equal(winter.read("releaseEvents.find(e => e.serieId === 'ghosts-us' && e.season === 6 && e.episode === 17).date"), '2027-03-05');
assert.equal(winter.read("undatedUpcomingForFollowedSeries().find(e => e.serieId === 'ghosts-us').label"), '5 capítulos sin fecha');

// Peacock T5 conserva T6 en el seguimiento; la hora de la reunión queda pendiente.
winter.at('2027-01-15T01:59:59Z');
assert.equal(available(winter, 'the-traitors-us', 5), 12);
assert.equal(available(winter, 'the-traitors-us', 6), 0);
winter.at('2027-01-15T02:00:00Z');
assert.equal(available(winter, 'the-traitors-us', 6), 2);
assert.equal(winter.read("releaseEvents.filter(e => e.serieId === 'the-traitors-us' && e.season === 6 && e.sourceKind === 'official').length"), 12);
assert.equal(winter.read("releaseEvents.find(e => e.serieId === 'the-traitors-us' && e.season === 6 && e.episode === 10).releaseAt"), '2027-03-12T02:00:00Z');
assert.equal(winter.read("releaseEvents.find(e => e.serieId === 'the-traitors-us' && e.season === 6 && e.episode === 11).releaseAt"), '2027-03-19T01:00:00Z');
assert.equal(winter.read("releaseEvents.find(e => e.serieId === 'the-traitors-us' && e.season === 6 && e.episode === 12).releaseAt"), undefined);
winter.at('2027-03-19T22:59:59Z');
assert.equal(available(winter, 'the-traitors-us', 6), 11);
winter.at('2027-03-19T23:00:00Z');
assert.equal(available(winter, 'the-traitors-us', 6), 12);
assert.equal(winter.read("getCatalogSerie('the-traitors-us').seasons.find(s => s.season === 7).totalKnown"), false);

// Loups Garous: diez capítulos oficiales y fechas individuales ya registradas.
const december = app(null, audit.snapshotAt);
assert.equal(available(december, 'loups-garous-canal-plus', 3), 4);
assert.equal(available(december, 'only-murders-in-the-building', 6), 5);
assert.equal(december.read("getCatalogSerie('loups-garous-canal-plus').seasons.find(s => s.season === 3).total"), 10);
assert.equal(december.read("releaseEvents.filter(e => e.serieId === 'loups-garous-canal-plus' && e.season === 3).length"), 10);
assert.equal(december.read("releaseEvents.filter(e => e.serieId === 'loups-garous-canal-plus' && e.season === 3).every(e => !e.releaseAt)"), true);
assert.equal(december.read("releaseEvents.filter(e => e.serieId === 'loups-garous-canal-plus' && e.season === 3 && e.episode >= 6).every(e => e.sourceKind === 'provider' && /tvmaze\\.com\\/episodes\\//.test(e.sourceUrl) && !/calculada|pendiente de confirmación individual/.test(e.note))"), true);
assert.equal(december.read("releaseEvents.find(e => e.serieId === 'loups-garous-canal-plus' && e.season === 3 && e.episode === 10).date"), '2027-01-29');
december.at('2026-12-11T22:59:59Z');
assert.equal(available(december, 'loups-garous-canal-plus', 3), 2);
december.at('2026-12-11T23:00:00Z');
assert.equal(available(december, 'loups-garous-canal-plus', 3), 3);
assert.equal(december.read("getCatalogSerie('the-beauty').seasons.length"), 1);
assert.equal(december.read("RELEASE_REVIEW.series['the-beauty'].providerStatus"), 'Ended');
assert.equal(december.read("getCatalogSerie('furia').seasons.find(s => s.season === 2).episodes[0].title"), 'Cámara, acción... y venganza');
assert.match(december.read("releaseEvents.find(e => e.serieId === 'furia' && e.season === 2 && e.episode === 1).titleSourceUrl"), /justwatch/);
assert.equal(december.read("getCatalogSerie('the-circle-us').seasons.find(s => s.season === 8).episodes[11].title"), 'Sleigh the Game');
assert.equal(audit.series.reduce((count, s) => count + s.titleReview.catalogEpisodeTitles, 0), 8664);
assert.equal(audit.series.filter(s => audit.reviewedSeriesIds.includes(s.id)).reduce((count, s) => count + s.titleReview.catalogEpisodeTitles, 0), 8662);
assert.equal(audit.series.find(s => s.id === 'brain-games').verification.additionalVerification.checkedOn, '2026-12-25');

// La ampliación de una temporada pendiente conserva los visionados y el ritmo anteriores.
const loupsSaved = JSON.parse(december.read("JSON.stringify(getCatalogSerie('loups-garous-canal-plus'))"));
loupsSaved.episodesPerDay = 4;
loupsSaved.seasons[0].watched = 8;
loupsSaved.seasons[1].watched = 6;
loupsSaved.seasons[2] = {season: 3, total: 0, watched: 0, available: false, episodes: []};
const loupsMigrated = app({mySeries:[loupsSaved], watchHistory:[{serieId:loupsSaved.id, season:2, watchedAt:'2026-12-01T20:00:00'}], viewingHistory:{[loupsSaved.id]:1}}, audit.snapshotAt);
assert.equal(loupsMigrated.read("getSerie('loups-garous-canal-plus').seasons[0].watched"), 8);
assert.equal(loupsMigrated.read("getSerie('loups-garous-canal-plus').seasons[1].watched"), 6);
assert.equal(loupsMigrated.read("getSerie('loups-garous-canal-plus').seasons[2].total"), 10);
assert.equal(loupsMigrated.read("getSerie('loups-garous-canal-plus').seasons[2].watched"), 0);
assert.equal(loupsMigrated.read("getSerie('loups-garous-canal-plus').episodesPerDay"), 4);
assert.equal(loupsMigrated.read('state.watchHistory.length'), 1);
assert.equal(loupsMigrated.read("completedWatchCount('loups-garous-canal-plus')"), 1);

// La renovación añade una temporada sin inventar fecha, total ni plazas de episodios.
const wonkaSaved = JSON.parse(december.read("JSON.stringify(getCatalogSerie('wonkas-the-golden-ticket'))"));
wonkaSaved.seasons = wonkaSaved.seasons.filter(s => s.season === 1);
wonkaSaved.seasons[0].watched = 9;
wonkaSaved.episodesPerDay = 3;
const wonkaUpdated = app({mySeries:[wonkaSaved], watchHistory:[{serieId:wonkaSaved.id, season:1, watchedAt:'2026-10-01T20:00:00'}], viewingHistory:{[wonkaSaved.id]:1}}, audit.snapshotAt);
assert.equal(wonkaUpdated.read("getSerie('wonkas-the-golden-ticket').seasons[0].watched"), 9);
assert.equal(wonkaUpdated.read("getSerie('wonkas-the-golden-ticket').episodesPerDay"), 3);
assert.equal(wonkaUpdated.read("completedWatchCount('wonkas-the-golden-ticket')"), 1);
assert.equal(wonkaUpdated.read('state.watchHistory.length'), 1);
assert.equal(wonkaUpdated.read("getSerie('wonkas-the-golden-ticket').seasons.find(s => s.season === 2).total"), 0);
assert.equal(wonkaUpdated.read("getSerie('wonkas-the-golden-ticket').seasons.find(s => s.season === 2).totalKnown"), false);
assert.equal(wonkaUpdated.read("catalogFilterKind(getCatalogSerie('wonkas-the-golden-ticket'))"), 'upcoming');
assert.equal(wonkaUpdated.read("releaseEvents.some(e => e.serieId === 'wonkas-the-golden-ticket' && e.season === 2)"), false);

// La final de Hulu cambia de día al convertir 21:00 ET a Madrid; la fuente es prensa.
assert.equal(wonkaUpdated.read("releaseEvents.find(e => e.serieId === 'the-circle-us' && e.season === 8 && e.episode === 16).date"), '2026-12-19');
assert.match(wonkaUpdated.read("calendarEventHtml(releaseEvents.find(e => e.serieId === 'the-circle-us' && e.season === 8 && e.episode === 16))"), /Programación publicada en prensa/);
assert.match(wonkaUpdated.read("calendarEventHtml(releaseEvents.find(e => e.serieId === 'the-circle-us' && e.season === 8 && e.episode === 12))"), /Fuente del título/);
assert.equal(wonkaUpdated.read("releaseEvents.filter(e => e.serieId === 'dexter-resurrection' && e.season === 2).every(e => e.sourceKind === 'official' && !e.releaseAt)"), true);

// Los títulos de todas las fichas coinciden con el calendario tras la revisión completa.
assert.equal(current.read(`releaseEvents.every(event => {
  const episode = getCatalogSerie(event.serieId).seasons.find(s => s.season === event.season).episodes.find(e => e.number === event.episode);
  return !episode || episode.title === event.title;
})`), true);
for (const id of ['loot', 'brothers', 'bad-sisters']) {
  assert.equal(current.read(`RELEASE_REVIEW.series['${id}'].providerStatus`), 'Ended');
  assert.equal(current.read(`catalogFilterKind(getCatalogSerie('${id}'))`), 'complete');
  assert.match(audit.series.find(s => s.id === id).verification.pressVerification.url, /deadline\.com/);
}
assert.equal(audit.changes.newlyRegisteredDates.length, 5);
assert.equal(audit.changes.addedCalendarEvents, 0);
assert.equal(audit.partialCatalogs.length, 2);
assert.equal(audit.series.find(s => s.id === 'bad-monkey').titleReview.pendingSpecificTitles, 5);
assert.equal(audit.series.find(s => s.id === 'loups-garous-canal-plus').titleReview.pendingSpecificTitles, 3);

// Un título recién publicado se incorpora al seguimiento existente sin alterar el progreso.
const monkeySaved = JSON.parse(current.read("JSON.stringify(getCatalogSerie('bad-monkey'))"));
monkeySaved.episodesPerDay = 3;
monkeySaved.seasons[1].watched = 4;
monkeySaved.seasons[1].episodes = monkeySaved.seasons[1].episodes.filter(e => e.number < 5);
const monkeyUpdated = app({mySeries: [monkeySaved], watchHistory: [{serieId: monkeySaved.id, season: 2, watchedAt: '2026-12-24T20:00:00'}]}, audit.snapshotAt);
assert.equal(monkeyUpdated.read("getSerie('bad-monkey').seasons[1].episodes.find(e => e.number === 5).title"), 'Get Yancy');
assert.equal(monkeyUpdated.read("getSerie('bad-monkey').seasons[1].watched"), 4);
assert.equal(monkeyUpdated.read("getSerie('bad-monkey').episodesPerDay"), 3);
assert.equal(monkeyUpdated.read('state.watchHistory.length'), 1);

console.log(`OK: ${fresh.read('catalog.length')} series, calendario, horarios, estrenos progresivos y conservación del progreso.`);
