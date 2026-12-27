# The books

`data/books.json` holds the game's books: real books, in the public domain in the USA, each with
its links to the world. It is built by `tools/books/` from two sources and nothing else; the spines
are drawn by the game.

## Sources and licences

| Source | Licence | What the game takes |
|---|---|---|
| [Project Gutenberg's catalog](https://www.gutenberg.org/ebooks/offline_catalogs.html): `pg_catalog.csv` and the RDF catalog `rdf-files.tar.bz2`, each downloaded once | Public domain: "The catalog data are granted to the public domain" ([robot access policy](https://www.gutenberg.org/policy/robot_access.html)) | the ebook number, the edition's title and language; authors when Wikidata has none; the Library of Congress subjects and Gutenberg's bookshelves (read to choose a book's kinds and form, not copied); the plain text's size (for the spine's thickness); downloads in the last 30 days (to choose the best-known books); the rights statement |
| [Wikidata](https://www.wikidata.org/) | CC0 1.0 | the link from an item to an ebook (P2034); authors (P50) with their names, family names (P734), lifetimes and citizenships (P27); first publication (P577, else inception P571); genres (P136), forms (P7937), main subjects (P921); country of origin (P495); series (P179); titles in English and Italian |
| The spines (`js/spine-model.js`) | CC0 1.0 (the game's own) | colour, height, thickness, binding style, lettering |

**No ebook is copied or redistributed**: each book's card links to its page on gutenberg.org (the
landing page, as Project Gutenberg asks, never a file) and to its Wikidata item. "Project Gutenberg"
is a registered trademark; it appears only in credits and in the data's sources, as a reference with
a link, which its licence names as a non-trademark use. The game is not affiliated with it and its
name is not the product's. The site is never crawled: the two catalog files are the ones Project
Gutenberg offers for tools.

Wikidata is queried in batches of a few hundred items through its SPARQL service
(`tools/books/fetch.mjs`), with a User-Agent that names the tool.

## How the books are chosen

1. **Linked by Wikidata**: every item with a Project Gutenberg ebook number (P2034), and the work it
   is an edition of (P629): about 4,300 ebooks.
2. **Matched by title and author** (`tools/books/match.mjs`): every Italian ebook, and the 6,000 most
   read of the rest, that no item links to, looked up by an exact label (in the book's language or
   English, in a few spellings) of an item with an author whose name matches the catalog's. Where a
   title matches several items, editions give way to the work; if still ambiguous, the book is left
   out. Such books say `wikidata_match: "title+author"`, so that anyone can check the link.
3. **Linked by hand** (`tools/books/links.tsv`): a few classics neither finds (the Divine Comedy,
   Pinocchio in Italian), checked against Wikidata's labels and authors: `wikidata_match: "manual"`.
4. **Kept** when the book is text (not audio), in the public domain in the USA, not a periodical,
   index, dictionary, report or manual, lettered in the Latin script (the spines' fonts have no
   other), has an author and a year of first publication before 1966 (a date from the digital age is
   the ebook's, not the book's; one long after the author's death is a later edition's), and no slur
   in its title (a cozy shelf is no place for one; the books left out this way are listed by the
   builder), with two exceptions, below.
5. **Chosen**: the best known first (downloads and Wikidata sitelinks), one ebook per work and
   language, at most twelve per author, about 2,400 in all, and every Italian book that qualifies,
   and the two books below.

## Two titles kept with a note

Two books by and about Black American writers use, in their titles, the term of their time for
Black Americans, which the title filter catches. They are on the shelves (`KEPT_TITLES` in
`tools/books/vocab.mjs`), and each carries a `note` in English and Italian that its card shows:

| Book | The note (English / Italian) | Checked in |
|---|---|---|
| *Negro Poets and Their Poems*, ebook 60003, [Q105773119](https://www.wikidata.org/wiki/Q105773119) | The title uses a term of its time, now outdated. The book is an anthology of poems by Black American poets, gathered in 1923 by Robert T. Kerlin. / Il titolo usa un termine del suo tempo, oggi superato. Il libro è un’antologia di poesie di poeti afroamericani, raccolte nel 1923 da Robert T. Kerlin. | Gutenberg's record (author Kerlin, Robert Thomas; subjects "American poetry -- African American authors", "African American poets -- Biography"); Wikidata: a poetry anthology first published 1923, edited by Robert T. Kerlin ([Q94286340](https://www.wikidata.org/wiki/Q94286340), American educator, minister and civil rights activist), published by The Associated Publishers |
| *On Being Negro in America*, ebook 61818, [Q90680203](https://www.wikidata.org/wiki/Q90680203) | The title uses a term of its time, now outdated. The book is a personal essay by J. Saunders Redding, a Black American writer and scholar, on being Black in America. / Il titolo usa un termine del suo tempo, oggi superato. Il libro è un saggio personale di J. Saunders Redding, scrittore e studioso afroamericano, sull’essere neri in America. | Gutenberg's record (author Redding, J. Saunders; subjects "African Americans -- Race identity", "United States -- Race relations"); Wikidata: author J. Saunders Redding ([Q41799670](https://www.wikidata.org/wiki/Q41799670), American writer and educator, ethnic group African Americans) |

The notes name Kerlin as the anthology's compiler, not as a Black writer: the sources checked do not
say so. Wikidata has only the 1962 reprint of Redding's essay; its year here is 1951, the first
edition's (English Wikipedia, *J. Saunders Redding*, Works), set in `KEPT_TITLES`.

The other six titles the filter catches stay out, as before: *The Nigger of the "Narcissus"*, *The
Leopard's Spots*, *The Clansman*, *Chin-Chin*, *E. K. Means* and *The Negro* (W. E. B. Du Bois,
1915).

## The tags

Each book's tags come from a small, friendly vocabulary with English and Italian labels
(`tools/books/vocab.mjs`):

- **author** (Wikidata items; several for books written together), with the name the author is known
  by on the spine (Collodi, not Lorenzini);
- **kind** (one to three of twenty): sea stories, adventures, mysteries, ghosts & gothic, science
  fiction, fairy tales & fantasy, love stories, history, war, humour, children's books, travels,
  nature & animals, science, faith & philosophy, lives & letters, myths & legends, the Wild West,
  families & growing up, society & politics: from words in the subjects, bookshelves, genres, forms
  and main subjects, matched from the start of a word, the most often named first;
- **form**: novels, short stories, poetry, plays, non-fiction (Wikidata's form first, else the
  subjects);
- **language** (the edition's), **century** (as an Italian says it: il Settecento, l'Ottocento…),
  **country** of origin (Wikidata's states and old states gathered by name: the Kingdom of Prussia
  is Germany, the Republic of Florence Italy; else the first author's citizenship, and of several
  the one where the book's language is spoken if the first is not such: Matilde Serao is Italy,
  not Greece, Freud stays Austria), **series** (only those with two books or more, and not
  publishers' series), and the spine's **colour** family.

Sort keys are folded (lower case, no accents, no leading article in English, Italian, French,
German, Spanish or Dutch): `title`, `surname`; and `year`, `height`, `width`.

## The counts

Built 27 December 2026 (also in `counts` in `data/books.json`):

- **2,471 books** from 3,673 candidates; 1,776 linked by Wikidata itself, 692 matched by title and
  author, 3 linked by hand; 1,218 authors.
- Languages: English 2,059, French 107, German 99, **Italian 97**, Spanish 50, Finnish 12,
  Portuguese 12, Dutch 8, Esperanto 7, Danish 6, others 13; 111 from Italy (in Italian or in translation).
- Forms: novels 1,328, non-fiction 552, short stories 276, poetry 173, plays 142.
- Kinds: history 616, adventures 331, love 310, faith & philosophy 309, science fiction 278,
  children’s 275, fairy tales & fantasy 252 … the Wild West 39; 351 books have no kind but their form.
- 33 countries (56 books without one), 46 series, 8 centuries.
- Left out: 1,237 without a year of first publication (or with only an ebook's date), 384
  periodicals, indexes and the like, 25 not in the public domain in the USA, 23 without an author,
  19 in other scripts, 13 audio, 7 for a slur in the title (listed by the builder; *The Story of Little Black Sambo* with *Little Black Mingo* added on 27 Dec 2026); 2 kept with a
  note (above).
- Spines: blue 519, brown 428, red 413, orange 281, green 268, pink 164, purple 120, yellow 100,
  grey 82, cream 53, black 43; bindings: decorated cloth 944, modern cloth 605, Victorian gilt 522,
  lettering pieces 164, calf 236.
