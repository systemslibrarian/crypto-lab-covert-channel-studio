import { withReadingNotes } from 'crypto-lab-hidden-bit/experiments';
import readingList from '../src/reading.json';

/** The Further reading list lives in src/reading.json. scripts/reading-sync.mjs writes it into
 * index.html and README.md (`npm run reading:write`). This module only gives the Challenge card its
 * own reading note, with the citation and the link taken from that list.
 *
 * The cited sections were read from the library copies before these notes were written. */
const CABUK = '10.1145/1030083.1030108';
const SHORT_NAMES = { [CABUK]: 'Cabuk, Brodley and Shields (2004)' };

/** The same sentence closes that entry's note in src/reading.json (test/reading.test.js). */
const CARD_NOTES = {
  challenge: [
    { paper: CABUK, why: 'The paper shows that the regularity of a timing channel can tell it apart from other traffic, and measures how well two such tests work. The rates in this toy game say nothing about real networks.' },
  ],
};

function paperFromList(doi) {
  const record = readingList.find((entry) => entry.doi === doi);
  if (!record) throw new Error(`The Challenge card cites ${doi}, which is not in src/reading.json.`);
  return {
    doi: record.doi,
    // The card's sentence adds its own full stop.
    cite: record.citation.replace(/\.$/, ''),
    short: SHORT_NAMES[doi],
    library: record.catalogId,
    checkedUtc: record.checkedUtc,
  };
}

const CARD_READING = {
  papers: { [CABUK]: paperFromList(CABUK) },
  exhibits: CARD_NOTES,
  labels: { challenge: 'Challenge' },
};

export function withReading(id, card) {
  return withReadingNotes(CARD_READING, id, card);
}
