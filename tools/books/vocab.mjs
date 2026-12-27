// The dataset's small, friendly vocabulary, and the rules that bring Project Gutenberg's Library of
// Congress subjects and bookshelves, and Wikidata's genres and forms, down to it. Every label is in
// English and Italian; `phrase` is the label as a harmony's name uses it ("From France", "Dalla
// Francia").

/** The kinds of book (a book has one to three), and the words that say a book is of that kind. */
export const GENRES = [
  { id: 'sea', en: 'Sea stories', it: 'Storie di mare', words: ['sea stories', 'sea fiction', 'seafaring', 'voyages and travels', 'shipwrecks', 'pirates', 'whaling', 'ship captains', 'sailors', 'islands', 'ocean', 'naval', 'nautical', 'sea story', 'navi', 'mare'] },
  { id: 'adventure', en: 'Adventures', it: 'Avventure', words: ['adventure', 'adventurers', 'treasure', 'explorers', 'swashbuckler', 'avventur', 'lost world'] },
  { id: 'mystery', en: 'Mysteries', it: 'Gialli', words: ['detective', 'mystery', 'crime', 'thriller', 'private investigators', 'murder', 'police', 'criminals', 'holmes, sherlock', 'spy', 'espionage', 'giallo', 'poliziesco'] },
  { id: 'gothic', en: 'Ghosts & gothic', it: 'Fantasmi e gotico', words: ['horror', 'gothic', 'ghost', 'vampire', 'paranormal', 'supernatural', 'haunted', 'occult', 'monsters', 'werewolves', 'orrore'] },
  { id: 'scifi', en: 'Science fiction', it: 'Fantascienza', words: ['science fiction', 'science-fiction', 'human-alien', 'space ships', 'interplanetary', 'utopias', 'dystopias', 'time travel', 'mars (planet)', 'robots', 'fantascienza', 'future', 'outer space'] },
  { id: 'fantasy', en: 'Fairy tales & fantasy', it: 'Fiabe e fantasy', words: ['fantasy', 'fairy tales', 'fairies', 'magic', 'oz (imaginary place)', 'wizards', 'dragons', 'fables', 'fiabe', 'favole', 'imaginary'] },
  { id: 'love', en: 'Love stories', it: 'Storie d’amore', words: ['love stories', 'romance', 'man-woman relationships', 'courtship', 'marriage', 'married people', 'triangles (interpersonal relations)', 'adultery', 'romantic', 'amore'] },
  { id: 'history', en: 'History', it: 'Storia', words: ['historical fiction', 'historical novels', 'history', 'kings and rulers', 'middle ages', 'romanzo storico', 'storia', 'ancient', 'renaissance'] },
  { id: 'war', en: 'War', it: 'Guerra', words: ['war stories', 'world war', 'civil war', 'soldiers', 'warfare', 'battles', 'military', 'napoleonic wars', 'guerra'] },
  { id: 'humour', en: 'Humour', it: 'Umorismo', words: ['humor', 'humour', 'humorous', 'satire', 'comic', 'parodies', 'wit and humor', 'umorism', 'satira'] },
  { id: 'children', en: 'Children’s books', it: 'Libri per ragazzi', words: ['juvenile', 'children', 'young adult', 'picture books', 'nursery rhymes', 'boys', 'girls', 'school stories', 'ragazzi', 'infanzia'] },
  { id: 'travel', en: 'Travels', it: 'Viaggi', words: ['description and travel', 'travel', 'discovery and exploration', 'travellers', 'journeys', 'viaggi'] },
  { id: 'nature', en: 'Nature & animals', it: 'Natura e animali', words: ['nature', 'natural history', 'animals', 'dogs', 'horses', 'birds', 'cats', 'gardening', 'botany', 'plants', 'zoology', 'wildlife', 'insects', 'animali', 'natura'] },
  { id: 'science', en: 'Science', it: 'Scienza', words: ['science -', 'physics', 'astronomy', 'mathematics', 'chemistry', 'engineering', 'evolution', 'medicine', 'geology', 'scienz', 'biology'] },
  { id: 'faith', en: 'Faith & philosophy', it: 'Fede e filosofia', words: ['religion', 'spirituality', 'philosophy', 'ethics', 'christian', 'bible', 'theology', 'conduct of life', 'mysticism', 'filosofia', 'saints'] },
  { id: 'lives', en: 'Lives & letters', it: 'Vite e lettere', words: ['biograph', 'autobiograph', 'diaries', 'correspondence', 'letters', 'journals', 'memoirs', 'essays, letters', 'speeches', 'biografi', 'lettere', 'memorie'] },
  { id: 'myth', en: 'Myths & legends', it: 'Miti e leggende', words: ['mythology', 'legends', 'folklore', 'epic', 'arthurian', 'sagas', 'mythical', 'gods', 'heroes', 'miti', 'leggend'] },
  { id: 'west', en: 'The Wild West', it: 'Il selvaggio West', words: ['western stories', 'frontier and pioneer life', 'cowboys', 'west (u.s.)', 'ranch life', 'western'] },
  { id: 'family', en: 'Families & growing up', it: 'Famiglia e crescita', words: ['domestic fiction', 'families', 'siblings', 'fathers and', 'mothers and', 'orphans', 'bildungsromans', 'coming of age', 'sisters', 'brothers', 'family', 'famiglia'] },
  { id: 'society', en: 'Society & politics', it: 'Società e politica', words: ['politics', 'political', 'sociology', 'economics', 'social conditions', 'social classes', 'social problems', 'labor', 'socialism', 'government', 'società', 'politic'] },
];

/** The book's form: one of five, for the height of its spine and a harmony. */
export const FORMS = [
  { id: 'novel', en: 'Novels', it: 'Romanzi', phrase: { en: 'A row of novels', it: 'Una fila di romanzi' } },
  { id: 'stories', en: 'Short stories', it: 'Racconti', phrase: { en: 'A row of short stories', it: 'Una fila di racconti' } },
  { id: 'poetry', en: 'Poetry', it: 'Poesia', phrase: { en: 'A row of poems', it: 'Una fila di poesie' } },
  { id: 'drama', en: 'Plays', it: 'Teatro', phrase: { en: 'A row of plays', it: 'Una fila di commedie e tragedie' } },
  { id: 'nonfiction', en: 'Non-fiction', it: 'Saggistica', phrase: { en: 'A row of true things', it: 'Una fila di saggi' } },
];

/** Centuries, as an Italian would say them. */
export const CENTURIES = [
  { id: 'ancient', from: -3000, to: 500, en: 'Antiquity', it: 'L’antichità' },
  { id: 'medieval', from: 500, to: 1400, en: 'The Middle Ages', it: 'Il Medioevo' },
  { id: '1400s', from: 1400, to: 1500, en: 'The 1400s', it: 'Il Quattrocento' },
  { id: '1500s', from: 1500, to: 1600, en: 'The 1500s', it: 'Il Cinquecento' },
  { id: '1600s', from: 1600, to: 1700, en: 'The 1600s', it: 'Il Seicento' },
  { id: '1700s', from: 1700, to: 1800, en: 'The 1700s', it: 'Il Settecento' },
  { id: '1800s', from: 1800, to: 1900, en: 'The 1800s', it: 'L’Ottocento' },
  { id: '1900s', from: 1900, to: 2000, en: 'The 1900s', it: 'Il Novecento' },
];
export const centuryOf = (y) => CENTURIES.find((c) => y >= c.from && y < c.to)?.id ?? null;

/** Languages of the books (the edition's own). */
export const LANGUAGES = {
  en: ['English', 'inglese'], it: ['Italian', 'italiano'], fr: ['French', 'francese'], de: ['German', 'tedesco'],
  es: ['Spanish', 'spagnolo'], fi: ['Finnish', 'finlandese'], da: ['Danish', 'danese'], nl: ['Dutch', 'olandese'],
  pt: ['Portuguese', 'portoghese'], sv: ['Swedish', 'svedese'], hu: ['Hungarian', 'ungherese'], la: ['Latin', 'latino'],
  eo: ['Esperanto', 'esperanto'], zh: ['Chinese', 'cinese'], el: ['Greek', 'greco'], pl: ['Polish', 'polacco'],
  no: ['Norwegian', 'norvegese'], ja: ['Japanese', 'giapponese'], tl: ['Tagalog', 'tagalog'], rmq: ['Caló', 'caló'],
  he: ['Hebrew', 'ebraico'], fy: ['Frisian', 'frisone'], ga: ['Irish', 'irlandese'], is: ['Icelandic', 'islandese'], cs: ['Czech', 'ceco'], ru: ['Russian', 'russo'], ca: ['Catalan', 'catalano'], cy: ['Welsh', 'gallese'],
};

/**
 * Countries of origin: Wikidata's states (and old states) gathered, by their English label, into
 * the place a reader would name. The first pattern that matches wins.
 */
export const COUNTRY_RULES = [
  ['uk', /united kingdom|great britain|england|scotland|wales|british/i],
  ['us', /united states|confederate states/i],
  ['ie', /ireland|irish/i],
  ['fr', /france|french/i],
  ['de', /german|prussia|saxony|bavaria|holy roman|frankfurt|w[uü]rttemberg|hanover|hesse|brunswick|weimar/i],
  ['it', /ital|florence|venice|sardinia|two sicilies|papal|tuscany|naples|milan|genoa|lombardy|sicily|savoy|modena|parma|lucca/i],
  ['rome', /roman (empire|republic|kingdom)|ancient rome/i],
  ['gr', /greece|greek|athens|sparta|byzantine/i],
  ['ru', /russia|soviet/i],
  ['es', /spain|spanish|castile|aragon/i],
  ['pt', /portugal/i],
  ['nl', /netherlands|dutch|holland/i],
  ['be', /belgi/i],
  ['at', /austria|habsburg/i],
  ['ch', /switzerland|swiss/i],
  ['dk', /denmark|danish/i],
  ['no', /norway/i],
  ['se', /sweden/i],
  ['fi', /finland/i],
  ['is', /iceland/i],
  ['pl', /poland|polish/i],
  ['hu', /hungary/i],
  ['cz', /czech|bohemia/i],
  ['ca', /canada/i],
  ['au', /australia/i],
  ['nz', /new zealand/i],
  ['za', /south africa|cape colony/i],
  ['ar', /argentin/i],
  ['br', /brazil/i],
  ['mx', /mexic/i],
  ['in', /india|british raj|mughal|gupta/i],
  ['cn', /china|chinese|qing|ming|song dynasty|tang dynasty/i],
  ['jp', /japan/i],
  ['ir', /persia|iran/i],
  ['eg', /egypt/i],
];
export const COUNTRIES = {
  uk: ['Britain', 'Gran Bretagna', 'From Britain', 'Dalla Gran Bretagna'],
  us: ['The United States', 'Stati Uniti', 'From America', 'Dall’America'],
  fr: ['France', 'Francia', 'From France', 'Dalla Francia'],
  de: ['Germany', 'Germania', 'From Germany', 'Dalla Germania'],
  it: ['Italy', 'Italia', 'From Italy', 'Dall’Italia'],
  ru: ['Russia', 'Russia', 'From Russia', 'Dalla Russia'],
  ie: ['Ireland', 'Irlanda', 'From Ireland', 'Dall’Irlanda'],
  es: ['Spain', 'Spagna', 'From Spain', 'Dalla Spagna'],
  ca: ['Canada', 'Canada', 'From Canada', 'Dal Canada'],
  au: ['Australia', 'Australia', 'From Australia', 'Dall’Australia'],
  nz: ['New Zealand', 'Nuova Zelanda', 'From New Zealand', 'Dalla Nuova Zelanda'],
  za: ['South Africa', 'Sudafrica', 'From South Africa', 'Dal Sudafrica'],
  dk: ['Denmark', 'Danimarca', 'From Denmark', 'Dalla Danimarca'],
  no: ['Norway', 'Norvegia', 'From Norway', 'Dalla Norvegia'],
  se: ['Sweden', 'Svezia', 'From Sweden', 'Dalla Svezia'],
  fi: ['Finland', 'Finlandia', 'From Finland', 'Dalla Finlandia'],
  nl: ['The Netherlands', 'Paesi Bassi', 'From the Netherlands', 'Dai Paesi Bassi'],
  be: ['Belgium', 'Belgio', 'From Belgium', 'Dal Belgio'],
  at: ['Austria', 'Austria', 'From Austria', 'Dall’Austria'],
  ch: ['Switzerland', 'Svizzera', 'From Switzerland', 'Dalla Svizzera'],
  pl: ['Poland', 'Polonia', 'From Poland', 'Dalla Polonia'],
  pt: ['Portugal', 'Portogallo', 'From Portugal', 'Dal Portogallo'],
  br: ['Brazil', 'Brasile', 'From Brazil', 'Dal Brasile'],
  mx: ['Mexico', 'Messico', 'From Mexico', 'Dal Messico'],
  gr: ['Greece', 'Grecia', 'From Greece', 'Dalla Grecia'],
  tr: ['Turkey', 'Turchia', 'From Turkey', 'Dalla Turchia'],
  hu: ['Hungary', 'Ungheria', 'From Hungary', 'Dall’Ungheria'],
  cz: ['Bohemia', 'Boemia', 'From Bohemia', 'Dalla Boemia'],
  rome: ['Ancient Rome', 'Roma antica', 'From ancient Rome', 'Dalla Roma antica'],
  in: ['India', 'India', 'From India', 'Dall’India'],
  cn: ['China', 'Cina', 'From China', 'Dalla Cina'],
  jp: ['Japan', 'Giappone', 'From Japan', 'Dal Giappone'],
  eg: ['Egypt', 'Egitto', 'From Egypt', 'Dall’Egitto'],
  is: ['Iceland', 'Islanda', 'From Iceland', 'Dall’Islanda'],
  ar: ['Argentina', 'Argentina', 'From Argentina', 'Dall’Argentina'],
  ir: ['Persia', 'Persia', 'From Persia', 'Dalla Persia'],
};

/** The spines' colour families. */
export const COLOURS = {
  red: ['red', 'rosso', 'All in red', 'Tutto in rosso'], orange: ['orange', 'arancio', 'All in orange', 'Tutto in arancio'],
  yellow: ['yellow', 'giallo', 'All in yellow', 'Tutto in giallo'], green: ['green', 'verde', 'All in green', 'Tutto in verde'],
  blue: ['blue', 'blu', 'All in blue', 'Tutto in blu'], purple: ['purple', 'viola', 'All in purple', 'Tutto in viola'],
  pink: ['pink', 'rosa', 'All in pink', 'Tutto in rosa'], brown: ['brown', 'marrone', 'All in brown', 'Tutto in marrone'],
  cream: ['cream', 'crema', 'All in cream', 'Tutto color crema'], grey: ['grey', 'grigio', 'All in grey', 'Tutto in grigio'],
  black: ['black', 'nero', 'All in black', 'Tutto in nero'],
};

/** Words that keep a book out: periodicals, catalogues, indexes; slurs in a title. */
export const EXCLUDE_SHELVES = ['periodicals', 'the american missionary', 'reports & conference proceedings', 'encyclopedias/dictionaries/reference', 'how to ...', 'teaching & education', 'journal of', 'index', 'magazine', 'punch', 'notes and queries', 'gutenberg', 'reference'];
export const EXCLUDE_SUBJECTS = ['periodicals', 'indexes', 'catalogs', 'dictionaries', 'directories', 'bibliography', 'textbooks', 'readers (primary)', 'grammar', 'tables', 'handbooks, manuals', 'pornography', 'erotic'];
// Spelled-out slurs that some old titles carry: such a book stays out of the game's shelves...
export const EXCLUDE_TITLE = /\b(nigger|nigra|negro|darkey|darky|coon|jap|chinaman|squaw|redskin|injun|half-breed|clansman|white man's burden|sambo|mingo)\b/i;
// ...except these, by and about Black American writers, whose titles use the term of their time:
// they stay, and their card says so. The facts were checked in the Gutenberg catalog's records and
// on Wikidata (the authors' items); `year` corrects a date Wikidata has only for a later reprint.
export const KEPT_TITLES = {
  // Robert T. Kerlin (Q94286340), ed., 1923, The Associated Publishers (Q104844828); Gutenberg's
  // subjects: "American poetry -- African American authors", "African American poets -- Biography".
  60003: {
    note: {
      en: 'The title uses a term of its time, now outdated. The book is an anthology of poems by Black American poets, gathered in 1923 by Robert T. Kerlin.',
      it: 'Il titolo usa un termine del suo tempo, oggi superato. Il libro è un’antologia di poesie di poeti afroamericani, raccolte nel 1923 da Robert T. Kerlin.',
    },
  },
  // J. Saunders Redding (Q41799670: ethnic group African Americans; writer, literary scholar);
  // Gutenberg's subjects: "African Americans -- Race identity". First published 1951 (English
  // Wikipedia, J. Saunders Redding, Works); Wikidata has only the 1962 reprint (Q90680203).
  61818: {
    year: 1951,
    note: {
      en: 'The title uses a term of its time, now outdated. The book is a personal essay by J. Saunders Redding, a Black American writer and scholar, on being Black in America.',
      it: 'Il titolo usa un termine del suo tempo, oggi superato. Il libro è un saggio personale di J. Saunders Redding, scrittore e studioso afroamericano, sull’essere neri in America.',
    },
  },
};
