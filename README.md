# Covert Channel Studio

> Hidden communication in protocols, timing, and media.

Covert Channel Studio is a polished, browser-based **educational security lab** — part of the [**Crypto-Lab**](https://github.com/systemslibrarian/crypto-lab) collection of browser-based cryptography and security exhibits. It teaches how covert channels work, how they differ from ordinary tunneling and steganography, and — just as importantly — how defenders detect them. Everything in the lab is a **100% client-side simulation**: every packet, DNS query, resolver, and timing event is a plain JavaScript object rendered in your browser. Nothing ever touches a real network.

## Table of contents

- [Purpose & educational scope](#purpose--educational-scope)
- [Features](#features)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Channel taxonomy](#channel-taxonomy)
- [Safety boundaries](#safety-boundaries)
- [What this project intentionally does not do](#what-this-project-intentionally-does-not-do)
- [How to run locally](#how-to-run-locally)
- [Deploying to GitHub Pages](#deploying-to-github-pages)
- [Challenge: tell covert timing from ordinary traffic](#challenge-tell-covert-timing-from-ordinary-traffic)
- [Running the tests](#running-the-tests)
- [Accessibility](#accessibility)
- [Browser support](#browser-support)
- [Limitations](#limitations)
- [License](#license)
- [Further reading](#further-reading)
- [Related demos](#related-demos)

## Purpose & educational scope

The central thesis of the exhibit:

> **A covert channel communicates information through a mechanism that was not intended to carry that information.**

The hidden information does not always live in a packet payload. It can live in a field value, in an ordering, in a protocol's structure, or simply in *when* something happens. The lab is built around a five-way taxonomy, and it deliberately does **not** treat every tunnel as a covert channel:

1. **Covert storage channels** — information encoded in a *value* (e.g., unused or loosely-checked header fields).
2. **Covert timing channels** — information encoded in *when* events occur (inter-arrival gaps, presence/absence in a time slot).
3. **Protocol-shaped tunneling** — a legitimate protocol abused as a carrier (e.g., data smuggled through DNS query names).
4. **Steganography** — information hidden *inside other content* (e.g., least-significant bits of image pixels).
5. **Ordinary encrypted tunnels** (SSH/HTTPS) — these hide *content*, but the traffic is usually readily identifiable as SSH or HTTPS. They are better described as tunneling than as covert signaling. **Hiding content is not the same as hiding the existence or purpose of communication.**

The exhibit teaches both the **sender/receiver** perspective and the **defender/analyst** perspective, and emphasizes the fundamental tradeoff triangle: **capacity vs. reliability vs. observability**. In a declared carrier and detector model, raising the rate can increase the measured footprint or reduce the margin for noise; it is not a universal monotonic law across every channel and detector.

## Features

Interactive exhibit sections, plus a glossary and a quiz:

- **Overview** — the thesis, the taxonomy, and a "same bits, six carriers" preview.
- **DNS Channel** — a name-lookup protocol abused as a carrier; toy messages encoded into simulated query labels under the reserved `.test` TLD.
- **ICMP Echo Channel** — the textbook "ping tunnel," built as a *pair* of deliberately mismatched carriers: the echo data area (loud, high capacity) and the low bit of the Echo Identifier (quiet, one bit per echo). They die to **orthogonal** defences — a size clamp kills the payload channel and leaves the identifier alone, while a NAT rewriting the identifier does the reverse — so no single normaliser closes ICMP. Also the module where payload *entropy* is shown to be the wrong statistic: the conventional ping fill is already near-maximal entropy, and what actually separates them is that it is predictable and identical in every echo.
- **Timing Channel** — bits in inter-event gaps; jitter degrades reliability *and* detectability, made visible on a live trade-off curve.
- **Storage Channel** — bits in simulated IP/TCP field values (IP-ID parity, TTL toggle, TCP-seq low bit), with a middlebox experiment that rewrites the field and breaks the channel.
- **Packet-Order Channel** — information in the *ordering* of interchangeable events, with the ⌊log₂ n!⌋ capacity ceiling. Also the module that catches most people out in the Carrier Atlas: the published catalog files order *across* PDUs under **timing** (P10 PDU Order), not storage, because no value in any packet is altered — what varies is *when* each PDU appears.
- **HTTP Header Channel** — an application-layer channel: permuting reorderable request headers hides 9 bits/request; a normalizing proxy destroys it.
- **Protocol-Hopping Channel** — the choice of protocol *is* the message. A covert state machine walks an ordered five-protocol set (HTTPS, DNS, NTP, SMTP, SSH) at ⌊log₂(n−1)⌋ = 2 bits per hop. The first module where **no packet is anomalous at all** — every flow is valid, and the channel exists only as a property of the *sequence*, so per-packet inspection is structurally blind to it. The tell is a **transition matrix** whose diagonal the grammar forces empty; the lesson is that a whole-host aggregate hides it and **grouping by peer** brings it back.
- **Image Steganography** — LSB embedding with a visual diff, bit-plane view, and the chi-square steganalysis attack.
- **Library Records** — the librarian's-eye exhibit: routine circulation/transfer metadata as an *unintended inference channel*, and data minimisation as the defence.
- **Air-Gap Optical Channel** — with no network at all, the carrier becomes the medium: an LED blinked as on/off keying, recovered by a matched filter against an explicit ambient-noise process, with measured BER against Shannon capacity. **The medium is modelled, not measured** — no hardware is touched.
- **Shared-Cache Channel** — two colluding processes signalling through cache-line presence (Flush+Reload, with Prime+Probe as the inverted-polarity variant), read by a latency-histogram classifier. The concrete instance of the resource the Shared-Resource Matrix describes abstractly. **The cache is modelled, not measured** — nothing is flushed and no timer is read.
- **Detection Console** — the defender's bench: named, cited statistical detectors across every channel. Its Image view uses the unmodified sample as a known reference for interpreting p-values.
- **Detection Challenge** — a genuinely **blind, scored** exercise: observables only, commit a call (clean / suspicious / covert), then reveal the ground truth. Includes false-positive traps.
- **Challenge** — write a timing detector `adversary(oracle) -> int` in Python, run it against fresh clean/covert timing traces, and measure its success rate, advantage and confidence interval. The downloadable `python/` kit plays the same game without dependencies. See [Challenge: tell covert timing from ordinary traffic](#challenge-tell-covert-timing-from-ordinary-traffic).
- **Detector Validation Lab** — every detector is run over hundreds of deterministic clean/covert cases; the section shows **ROC curves, AUC, and confusion matrices** (FPR/FNR/precision/recall), making the detectors' quality — and their honest failure modes — measurable rather than asserted. Method transparency (equation → implementation → threshold → known-answer test → failure modes) is documented in **[VALIDATION.md](VALIDATION.md)**.
- **Active Warden Lab** — a section about **disruption** rather than detection. Eight normaliser actions (header scrubbing, header canonicalisation, packet resequencing, traffic shaping, ICMP normalisation, a protocol egress allow-list, a **protocol-switching-aware warden (PCAW)**, and a DNS label policy) are each applied to the *actual simulation* and every channel is re-run, so the verdicts are measured rather than looked up. Four results carry the section: storage-style channels die cleanly; the **timing channel does not die** — shaping leaves a nonzero residual capacity estimate under the lab’s binary symmetric channel model, and it is the only defence here with an ongoing cost; the PCAW produces a third outcome shape entirely, **rate-limited** — it corrupts nothing, so every bit still arrives and the message decodes perfectly, just more slowly, and a bitrate limit is a budget for a patient sender rather than a barrier; and the air-gap and shared-cache channels are **structurally out of path**, because a normaliser rewrites packets and neither of those carriers is made of packets. It also makes the uncomfortable point that **normalisation is disruption, not detection** — several channels are closed while their anomaly score *falls*, leaving no record that anyone tried.
- **Capacity as three numbers** — every channel reports *theoretical* vs *raw throughput* vs *effective goodput* (after errors/normalisation), not one hand-wavy figure — aligned with the bandwidth-estimation mindset of NIST SC-31.
- **Compare Channels** — ranked by educational clarity, reliability, and teaching value — never by "stealth."
- **Carrier Atlas** — each module mapped to a named hiding pattern from the eleven-pattern catalog (Wendzel et al., 2015) **or to an explicit statement of why it has none**, which over half of them honestly do: payload-carrying and excluded by the survey's own scope sentence, in scope but not one of the eleven, or not made of network PDUs at all. The blank is the teaching point, not a gap. Plus the carriers this lab only *describes* (VoIP/RTP, Wi-Fi / link layer, history channels, and the text/linguistic family), each with a fidelity card. ICMP and protocol hopping moved from described-only to **built** in 1.4.0. The text/linguistic entry links out to the sibling exhibit [**Ghost-Ink**](https://systemslibrarian.github.io/Ghost-Ink/), which covers that family in depth rather than duplicating it here.
- **Case Studies** — five publicly documented incidents, each mapped to the module that models its carrier, the named statistic in this lab that speaks to it, and a **caveat** saying what that statistic would *not* have told you. Mapping only: public sources named inline, no indicators of compromise, no tooling, no reproduction steps. Two of the five are there to complicate the vocabulary rather than confirm it — a side channel repurposed as a covert one, and a carrier that is neither. Pairs with the Atlas: **not one of the five carriers has a pattern number**, for exactly the scope reasons the Atlas gives.
- **Shared-Resource Matrix** — Kemmerer's covert-channel-analysis method as a playable exercise.
- **What Makes a Channel Covert?** — the conceptual core plus the trade-off triangle, computed live.
- **Defensive Takeaways**, **Glossary**, and an interactive **Quiz**.

Cross-cutting features:

- **Blind, scored detection challenge** — analysis, not recognition of a labelled example.
- **Live capacity / reliability / observability instrument** — computed from the actual seeded run (not presets) on every channel, with a sweep curve showing the trade-off move.
- **Named, cited detectors** — corrected conditional entropy (Gianvecchio & Wang 2007), Cabuk regularity (Cabuk et al. 2004), character-frequency divergence (Born & Gustafson 2010), the Westfeld–Pfitzmann chi-square attack, and permutation-capacity bounds — each with a known-answer test.
- **A learned detector beside the classical ones** — a two-feature logistic regression fitted on the *same two features* the hand-built timing detector already computes, so any difference comes from fitting alone. It makes **overfitting** countable (the gap between fit and held-out AUC) and **distribution shift** visible (a set of scheduled pollers and narrow-separation channels neither model was trained on), with the classical detector scored on identical sets as the fair comparison. Deterministic, and documented as a toy — see [VALIDATION.md](VALIDATION.md) §10.
- **Sender/receiver vs. defender view modes** on every channel.
- **Shareable, reproducible links** — the seed and view mode live in the URL hash (`#dns?seed=crypto-lab&mode=defender`), so an instructor can hand out an exact state.
- **Exportable lab notebook** — every channel section can copy the current run (link, seed, settings, decoded result, capacity/BER/observability, detector methods) as Markdown for a take-home or answer key.
- **Per-module learning outcomes** — each interactive section opens with a concise "by the end you can…" contract.
- **Toy messages only** — capped at 24 UTF-8 bytes; the point is understanding, not throughput.

## Screenshots

Run the lab locally (see below) and drop your own captures into `docs/screenshots/`
to illustrate this section. Good candidates:

- **Overview** — the text → bytes → bits pipeline and the "same bits, six carriers" preview.
- **Timing Channel** — the arrival timeline with the "the message is in *when* they arrived" reveal.
- **DNS Channel** — the simulated query log alongside the defender's anomaly panel.
- **Detection Console** — the at-a-glance anomaly gauges across all channels.

## For instructors

A complete teaching package ships with the repo:

- **[INSTRUCTOR-GUIDE.md](INSTRUCTOR-GUIDE.md)** — 30 / 60 / 90-minute lesson plans, a learning-outcome map, grading rubrics, and common-misconception corrections.
- **[docs/student-worksheet.md](docs/student-worksheet.md)** — a printable guided worksheet.
- **[docs/answer-key.md](docs/answer-key.md)** — model answers and talking points.
- **[docs/assessment.md](docs/assessment.md)** — a matched pre/post assessment.

Hand out an exact reproducible state with a seeded link (e.g. `…/#detection-challenge?seed=crypto-lab`), and
have students export a **lab notebook** (Markdown) of each run from any channel's trade-off card.

## Architecture

A fully static site: vanilla JavaScript ES modules, no framework and no backend. Vite creates the immutable production bundle and self-hosts the pinned Pyodide runtime used only after a student presses Run.

```
/
  index.html          — single-page app, all sections
  package.json        — Node tests, Python kit tests, typecheck and Vite build
  vite.config.js      — Pages base, pinned Pyodide assets and Python-kit ZIP
  LICENSE (MIT), README.md, SECURITY.md
  /css   base.css (tokens/reset), layout.css, components.css, views.css
  /js
    app.js            — bootstrap + hash routing (seed/mode carried in the URL)
    state.js          — central seeded app state + pub/sub
    simulation.js     — deterministic orchestrator (encode -> channel -> decode -> detect)
    /channels  dns.js, icmp.js, timing.js, storage.js, ordering.js, http.js,
               hopping.js, stego.js, metadata.js, physical.js, cache.js
    /detectors anomaly.js, dnsDetector.js, icmpDetector.js, timingDetector.js,
               storageDetector.js, orderingDetector.js, httpDetector.js,
               hoppingDetector.js, stegoDetector.js, physicalDetector.js,
               cacheDetector.js, learnedDetector.js (fitted, not hand-built)
    /analysis  tradeoff.js (live capacity/reliability/observability),
               challenge.js (blind detection cases),
               validation.js (ROC/AUC benchmark),
               warden.js (active-warden / normalizer lab),
               learned.js (overfitting & distribution-shift experiment)
    /views     one *View.js per section (overview, dns, icmp, timing, storage,
               ordering, http, hopping, stego, metadata, physical, cache,
               detection, challenge, validation, warden, compare, atlas, srm,
               concepts, defense, glossary, quiz, tradeoffView) plus shared
               helpers (dom.js, blocks.js, charts.js, controls.js, widgets.js)
    /content   glossary.js, quiz.js, comparison.js, references.js, atlas.js, copy.js
    /utils     utf8.js, bits.js, seededRandom.js, statistics.js (incl. published
               detection methods: CCE, Cabuk regularity, KL divergence, chi-square)
    /challenge timing-game.js (balanced student-written Python game contract)
  /src     reading.json and related.json (the Further reading and Related demos lists)
  /scripts reading-sync.mjs (writes both lists into index.html and this README)
  /python  native oracle, runner, fixtures, starter, solution, and tests
  /assets  sample-cover-image.png (small, generated locally)
  /test    node --test suites for utf8/bits/seededRandom/statistics, the published
           methods (known-answer), each channel, the detectors, and the orchestrator
```

Design principles:

- **Pure logic, separate views.** Channel encoders/decoders (`js/channels/`), detectors (`js/detectors/`), and utilities (`js/utils/`) are pure, DOM-free modules. They take plain data in and return plain data out. Views (`js/views/`) are the only code that touches the DOM.
- **Deterministic orchestration.** `simulation.js` runs the full pipeline — encode → channel → decode → detect — driven by a seeded PRNG, so results are reproducible.
- **Unit-tested under Node and Python.** Pure logic runs unchanged under `node --test`; the dependency-free kit independently reproduces the shared fixtures.
- **Strict CSP, zero exfiltration surface.** A `<meta>` Content-Security-Policy permits only same-origin static assets and workers; there are no runtime CDNs, analytics, or cookies.

## Channel taxonomy

> **This table is the lab's own five-way framing, not the published pattern catalog.** "Protocol-shaped tunneling" and the rest are our categories for sorting the modules; they appear nowhere in Wendzel, Zander, Fechner & Herdin's *Pattern-Based Survey and Categorization of Network Covert Channel Techniques* (ACM CSUR 47(3), 2015). That paper's catalog is **eleven numbered patterns**, P1–P11, in two families, and it is reproduced in full — with its own names and numbering — in the in-app **Carrier Atlas**, not here. Keeping the two apart matters, because they collide productively: this table has no *ordering* row at all, while the catalog has two patterns for order sitting on opposite sides of the storage/timing line (P2 Sequence, within one PDU; P10 PDU Order, across PDUs, filed under **timing**); and the DNS-labels and image-LSB rows below, which are perfectly comfortable here, have **no pattern in the catalog at all**, because it excludes payload-carrying channels by its own scope sentence. Staging that disagreement is the most useful thing the Atlas does.

| Category | Where the hidden bits live | Example in the lab | Is it a covert channel? |
| --- | --- | --- | --- |
| Storage channel | In a *value* — a field not meant to carry data | Simulated header field bits | Yes — classic covert storage channel |
| Timing channel | In *when* events occur | Inter-event gap encoding | Yes — classic covert timing channel |
| Protocol-shaped tunneling | Inside a legitimate protocol's structure | Data in simulated DNS query names | Carrier abuse; covert only insofar as it blends in |
| Steganography | Inside *other content* | Image LSB embedding | Hidden data in media; related but distinct discipline |
| Encrypted tunnel (SSH/HTTPS) | Content is encrypted, but the tunnel itself is visible | Discussed conceptually | Usually **no** — it hides content, not existence or purpose |

The key distinction the lab hammers on: **hiding content is not the same as hiding the existence or purpose of communication.** An HTTPS session hides what you said; it does not hide that you said something, to whom, or (often) roughly what kind of thing it was.

## Safety boundaries

This is a controlled, entirely client-side simulation built for understanding and detection, not operation:

- Every "packet," "query," "resolver," "server," and "timing event" is a plain JavaScript object rendered in the browser.
- Simulated domains use the reserved testing TLD `.test` (e.g., `example.test`), which cannot resolve on the public Internet. RFC 2606 reserves `.test` for testing and `.example` for documentation; the second-level name here is the reserved `example` label under it.
- The site makes **no cross-origin requests**. The pinned Python runtime and worker load only self-hosted build assets, enforced by a strict Content-Security-Policy.
- Messages are toy-sized (max 24 UTF-8 bytes) and exist only in browser memory.
- The lab never claims any channel is "undetectable" or "invisible" — a core teaching point is that every channel has an observable footprint, and comparisons are ranked by educational value, never by stealth.

## What this project intentionally does not do

This project **does not transmit covert network traffic and does not provide an operational tunnel of any kind.** It is a simulation for education and defense. The following are deliberately, permanently out of scope:

- No raw sockets, packet crafting, or packet injection.
- No live DNS tunneling — no real DNS queries encode any data, ever.
- No ICMP tunneling or any real ICMP traffic. The ICMP Echo Channel is a simulated log of plain JavaScript objects addressed to RFC 5737 documentation ranges; no packet is crafted, sent, or received.
- No command-and-control (C2) functionality of any kind.
- No data exfiltration capability — nothing leaves the browser.
- No remote destinations, endpoints, listeners, or receiver servers.
- No real network transmission between a sender and a receiver — "sender" and "receiver" are two panels rendering the same in-memory objects.
- No evasion tooling, no "stealth mode," and no guidance on defeating monitoring.

If you want to study covert channels operationally, do so only in an isolated lab environment you own, under an authorization that covers it. This project will not help you do it on a real network — by design.

## How to run locally

```bash
git clone https://github.com/<your-username>/crypto-lab-covert-channel-studio.git
cd crypto-lab-covert-channel-studio
npm install
npm run serve
```

Open the URL Vite prints.

> **Note:** opening `index.html` directly via `file://` will **not** work. Production deployment requires `npm run build`, which also packages Pyodide and the downloadable Python kit.

## Deploying to GitHub Pages

The site is fully static after `npm run build`; GitHub Pages publishes `dist/` and no server-side code runs.

### Option A — GitHub Actions (recommended, automatic)

This repo ships a workflow at `.github/workflows/deploy-pages.yml` that runs the Node and Python suites, builds, runs the production browser gate, and deploys `dist/` on every push to `main`.

1. Push the repository to GitHub (`main` branch).
2. In **Settings → Pages**, set **Source** to **GitHub Actions**. (The workflow also
   attempts to enable Pages automatically on its first run.)
3. Push any commit to `main`. The **Deploy to GitHub Pages** workflow publishes the verified production build. The live URL appears in the workflow's
   *deploy* job summary.

### Notes

- A project site is served from `https://<user>.github.io/<repo>/`. Vite pins the `/crypto-lab-covert-channel-studio/` base, including worker and Pyodide asset URLs.
- A friendly `404.html` is included for mistyped URLs; navigation within the exhibit uses
  in-page `#` fragments, so normal use never leaves `index.html`.

## Challenge: tell covert timing from ordinary traffic

The Challenge panel (`#challenge`, last in the exhibit strip) asks students to write a detector in Python.

- **What the program receives.** `oracle.sample(None)`, once per game, returns 88 gaps between packets in milliseconds (each rounded to 0.1 ms), with `unit` and `length`. In every game the lab flips a fair coin: a clean trace is ordinary bursty traffic (exponential gaps with a mean of 120, 180 or 240 ms); a covert trace is the lab's two-level timing sender with fresh random message bits (100 or 300 ms per gap, jitter 0, 8, 16, 28 or 45 ms). Every gap is drawn fresh with its own seed.
- **What it returns, and the win rule.** `1` for covert or `0` for clean; a game is won when the answer is the hidden class. A second call, another argument, another return value, an error or more than 4 seconds ends the run.
- **Predictions.** The lab's detector at threshold 34 (the worked solution) has a success rate of about 0.89; it misses most covert traces at 45 ms jitter. A constant answer has a success rate of 0.5. A test that compares the two traffic models can win nearly every game.
- **Kit.** `python/` (also offered as a ZIP on the page): `run_game.py`, a starter, the worked solution, the detector, fixtures and tests. See [python/README.md](python/README.md) and [docs/challenge-contract.md](docs/challenge-contract.md).

## Running the tests

```bash
npm test          # or: node --test
npm run test:python
npm run build
npm run test:a11y
```

Tests cover the utilities, every channel/detector pair, the balanced Challenge contract, shared browser/Python fixtures, the home-practice kit, and the production browser experience. The simulation logic is seeded and deterministic; actual Challenge trials use fresh randomness.

## Accessibility

- Semantic HTML with proper landmarks and heading structure.
- Full keyboard navigation with visible focus indicators.
- `prefers-reduced-motion` respected — animations and timing visualizations degrade gracefully.
- Sender/receiver and defender view modes are reachable and operable without a pointer.
- Meaning is never carried by colour alone (bits, anomaly levels, and status all pair colour with a glyph or label).
- An **automated accessibility gate** (`test/a11y.test.js`) renders every view in both modes and fails the build if any control lacks an accessible name or any scrollable region is not a focusable, labelled region.
- [ACCESSIBILITY.md](ACCESSIBILITY.md) lists what each gate holds, and keeps the record of one measured WCAG 1.4.3 shortfall — a single frame of the old sidebar's route-change transition — which ended when the exhibit strip replaced the sidebar.

## Browser support

Modern evergreen desktop browsers (current Chrome, Firefox, Edge, Safari). The app relies on native ES modules and modern CSS; no transpilation or polyfills are provided.

## Limitations

Be honest about what this is:

- **It is a simulation.** Real networks add noise, middleboxes, retransmission, and adversarial monitoring that no browser demo reproduces.
- **Simple statistics are indicators, not verdicts.** The detection console uses entropy, frequency, and regularity measures as teaching instruments. Real detection pipelines combine many signals, baselines, and context; a lit indicator here means "worth a look," never "proven covert channel."
- **Toy messages only.** The 24-byte cap keeps every example small enough to trace bit-by-bit; nothing here says anything about real-world channel capacity.

## License

MIT — see [LICENSE](LICENSE).

## Further reading

The Defensive Takeaways exhibit keeps the lab’s broader reference catalog. These are the eight primary sources selected for the exhibits and the Challenge; each note starts with the name of the exhibit it belongs to.

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Overview.** Butler W. Lampson, “A Note on the Confinement Problem,” Communications of the ACM, vol. 16, no. 10, 1973, pp. 613–615. [doi:10.1145/362375.362389](https://doi.org/10.1145/362375.362389). Overview: Poses the confinement problem, keeping a running program from passing information to any program other than its caller, and marks out its boundaries with examples; the problem behind this lab’s definition of a covert channel.
- **Overview.** Steffen Wendzel, Sebastian Zander, Bernhard Fechner and Christian Herdin, “Pattern-Based Survey and Categorization of Network Covert Channel Techniques,” ACM Computing Surveys, vol. 47, no. 3, 2015, pp. 1–26. [doi:10.1145/2684195](https://doi.org/10.1145/2684195). Overview: Sections 3–5 organize network covert channels by the traffic property they manipulate and scope the countermeasure discussion.
- **Timing Channel, Challenge.** Serdar Cabuk, Carla E. Brodley and Clay Shields, “IP Covert Timing Channels: Design and Detection,” Proceedings of the 11th ACM Conference on Computer and Communications Security, 2004, pp. 178–187. [doi:10.1145/1030083.1030108](https://doi.org/10.1145/1030083.1030108). Timing Channel: Sections 3–5 define the timing-channel regularity statistic and report its detector results under the paper’s own traffic datasets. Challenge: The paper shows that the regularity of a timing channel can tell it apart from other traffic, and measures how well two such tests work. The rates in this toy game say nothing about real networks.
- **Timing Channel.** Steven Gianvecchio and Haining Wang, “Detecting Covert Timing Channels: An Entropy-Based Approach,” Proceedings of the 14th ACM Conference on Computer and Communications Security, 2007, pp. 307–316. [doi:10.1145/1315245.1315284](https://doi.org/10.1145/1315245.1315284). Timing Channel: Detects covert timing channels by the change they make to the entropy and conditional entropy of a traffic process, the approach behind the Timing Channel detector and the Challenge’s reference detector.
- **Timing Channel.** Claude E. Shannon, “A Mathematical Theory of Communication,” The Bell System Technical Journal, vol. 27, 1948, pp. 379–423 and 623–656 (official saved article; no DOI pinned in the Master Catalog). [Official source (no DOI)](https://people.math.harvard.edu/~ctm/home/text/others/shannon/entropy/entropy.pdf). Timing Channel: Parts I–II define channel capacity and the noisy-channel setting behind the exhibit’s capacity and reliability language.
- **Packet-Order Channel.** Steffen Wendzel, “Protocol-independent Detection of ‘Messaging Ordering’ Network Covert Channels,” Proceedings of the 14th International Conference on Availability, Reliability and Security, 2019, pp. 1–8. [doi:10.1145/3339252.3341477](https://doi.org/10.1145/3339252.3341477). Packet-Order Channel: Sections 3–5 define message-ordering channels and evaluate the paper’s protocol-independent detection approach.
- **Image Steganography.** Andreas Westfeld and Andreas Pfitzmann, “Attacks on Steganographic Systems: Breaking the Steganographic Utilities EzStego, Jsteg, Steganos, and S-Tools—and Some Lessons Learned,” Information Hiding (IH 1999), Lecture Notes in Computer Science, vol. 1768, 2000, pp. 61–76. [doi:10.1007/10719724_5](https://doi.org/10.1007/10719724_5). Image Steganography: Breaks the steganographic tools EzStego, Jsteg, Steganos and S-Tools, and is the source of the chi-square pairs-of-values attack that the Image Steganography exhibit runs against LSB embedding.
- **Overview.** Nitish Salwan, Sandeep Singh, Suket Arora and Amarpreet Singh, “An Insight to Covert Channels,” arXiv, 2013. [doi:10.48550/arxiv.1306.2252](https://doi.org/10.48550/arxiv.1306.2252). Overview: The overview sections distinguish storage and timing carriers and supply the terminology used in the opening model.

<!-- END GENERATED FURTHER READING -->

## Related demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [Stego Suite](https://systemslibrarian.github.io/crypto-lab-stego-suite/)
- [Subliminal Channels](https://systemslibrarian.github.io/crypto-lab-subliminal-channels/)
- [Anamorphic Channel](https://systemslibrarian.github.io/crypto-lab-anamorphic/)
- [J-UNIWARD](https://systemslibrarian.github.io/crypto-lab-j-uniward/)
- [Timing Side-Channel](https://systemslibrarian.github.io/crypto-lab-timing-sidechannel/)
- [Sphinx Mix](https://systemslibrarian.github.io/crypto-lab-sphinx-mix/)

<!-- END GENERATED RELATED DEMOS -->
