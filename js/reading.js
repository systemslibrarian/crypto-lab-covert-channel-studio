import {
  readingEntries,
  renderReadingSection,
  withReadingNotes,
} from 'crypto-lab-hidden-bit/experiments';

/** The cited sections were read from the library copies before these notes
 * were written. DOI metadata was checked on 12 December 2026; DataCite was
 * used for the arXiv DOI after Crossref returned 404. */
export const READING_DATA = {
  papers: {
    patterns: {
      doi: '10.1145/2684195',
      cite:
        'Steffen Wendzel, Sebastian Zander, Bernhard Fechner and Christian Herdin, “Pattern-Based Survey and Categorization of Network Covert Channel Techniques,” ACM Computing Surveys, vol. 47, no. 3, 2015, pp. 1–26',
      short: 'Wendzel, Zander, Fechner and Herdin (2015)',
      library: 'ARX-1406.2901v2',
      checkedUtc: '2026-12-12',
    },
    cabuk: {
      doi: '10.1145/1030083.1030108',
      cite:
        'Serdar Cabuk, Carla E. Brodley and Clay Shields, “IP Covert Timing Channels: Design and Detection,” Proceedings of the 11th ACM Conference on Computer and Communications Security, 2004, pp. 178–187',
      short: 'Cabuk, Brodley and Shields (2004)',
      library: 'CL11033',
      checkedUtc: '2026-12-12',
    },
    shannon: {
      url: 'https://people.math.harvard.edu/~ctm/home/text/others/shannon/entropy/entropy.pdf',
      cite:
        'Claude E. Shannon, “A Mathematical Theory of Communication,” The Bell System Technical Journal, vol. 27, 1948, pp. 379–423 and 623–656 (official saved article; no DOI pinned in the Master Catalog)',
      short: 'Shannon (1948)',
      library: 'CL18624',
      checkedUtc: '2026-12-12',
    },
    ordering: {
      doi: '10.1145/3339252.3341477',
      cite:
        'Steffen Wendzel, “Protocol-independent Detection of ‘Messaging Ordering’ Network Covert Channels,” Proceedings of the 14th International Conference on Availability, Reliability and Security, 2019, pp. 1–8',
      short: 'Wendzel (2019)',
      library: 'ARX-2103.00499v1',
      checkedUtc: '2026-12-12',
    },
    overview: {
      doi: '10.48550/arxiv.1306.2252',
      cite:
        'Nitish Salwan, Sandeep Singh, Suket Arora and Amarpreet Singh, “An Insight to Covert Channels,” arXiv, 2013',
      short: 'Salwan, Singh, Arora and Singh (2013)',
      library: 'ARX-1306.2252v1',
      checkedUtc: '2026-12-12',
    },
  },
  exhibits: {
    'sec-overview': [
      { paper: 'overview', why: 'The overview sections distinguish storage and timing carriers and supply the terminology used in the opening model.' },
      { paper: 'patterns', why: 'Sections 3–5 organize network covert channels by the traffic property they manipulate and scope the countermeasure discussion.' },
    ],
    'sec-timing': [
      { paper: 'cabuk', why: 'Sections 3–5 define the timing-channel regularity statistic and report its detector results under the paper’s own traffic datasets.' },
      { paper: 'shannon', why: 'Parts I–II define channel capacity and the noisy-channel setting behind the exhibit’s capacity and reliability language.' },
    ],
    'sec-ordering': [
      { paper: 'ordering', why: 'Sections 3–5 define message-ordering channels and evaluate the paper’s protocol-independent detection approach.' },
    ],
    challenge: [
      { paper: 'cabuk', why: 'The paper shows that the regularity of a timing channel can tell it apart from other traffic, and measures how well two such tests work. The rates in this toy game say nothing about real networks.' },
    ],
  },
  labels: {
    'sec-overview': 'Overview',
    'sec-timing': 'Timing Channel',
    'sec-ordering': 'Packet-Order Channel',
    challenge: 'Challenge',
  },
};

export function withReading(id, card) {
  return withReadingNotes(READING_DATA, id, card);
}

export function readingSectionMarkup() {
  return renderReadingSection(READING_DATA);
}

export function readingSources() {
  return readingEntries(READING_DATA);
}
