# The Invisible Internet

**See the invisible. Understand the system. Question its trust.**

An interactive networking and cybersecurity laboratory. It covers the foundations taught in an introductory computer networking course (for example UBC CPSC 317) and in introductory computer security. Every page is built around a working simulation: you observe a mechanism, manipulate it, and then break it.

> The Internet is not a single machine. It is a distributed system built from local rules, shared protocols, and negotiated trust.

Everything runs in the browser. There is no backend, no login and no paid API. Every security experiment is local, isolated and fictional, and sends no request to any external target.

## Pages

| Route | What it is |
| --- | --- |
| `/` | **Living Internet.** A full-screen network in which every particle is a simulated packet. Click a node to inspect its queue, counters and forwarding table. You can pause, change the packet rate, and switch between the normal, congestion and node-failure presets. |
| `/learn` | **Learning roadmap.** A prerequisite graph of 34 concepts in 6 modules. Each lesson runs Motivation → Prerequisites → Mental model → Mechanism → Simulation → Failure → Trade-off → Active recall, in five modes (Understand, Observe, Predict, Experiment, Design). |
| `/playground` | **Network Playground.** A React Flow topology editor with 6 node types and editable links (latency, bandwidth, loss, cost, up/down). It has a seeded deterministic simulator with send, continuous flow, pause, step and reset, plus an event log, 6 scenarios and per-node firewall rules. |
| `/journey` | **Packet Journey.** A step-by-step HTTPS-over-TCP visit to `https://example.test`: DNS, TCP handshake, TLS 1.3, HTTP request and response. It has a timeline, autoplay, speed control and a packet inspector. |
| `/protocols` | **Protocol Anatomy.** Encapsulate and decapsulate HTTP → TCP → IP → Ethernet, and click any header field. Real checksums (RFC 1071) and CRC-32 FCS are computed. It also shows hop-by-hop vs end-to-end addressing, logical vs physical communication, and five comparisons. |
| `/math-lab` | **Mathematics of Networks.** A: Dijkstra, editable and steppable. B: queueing and congestion. C: probability of loss vs the geometric model. D: a Selective Repeat reliability model. |
| `/security-lab` | **Adversarial Systems.** Confidentiality, Authentication & Trust, Firewall (first-match, default deny), Availability & rate limiting, and Anomaly detection. Each runs Normal → Threat model → Failure → Defense → Trade-off. |
| `/practice` | **Reasoning challenges.** 37 original questions in 7 categories. You predict first and the answer is revealed afterwards. Wrong answers go to a local error log, which also shows your weak concepts. |
| `/research` | **Research Notebook.** Three tracks (AI for Cybersecurity, Cryptography & Privacy, AI Agent Security), each with editable hypotheses, variables, notebook entries, saved lab results and JSON/CSV export. |
| `/resources` | Curated links to official external resources. |

The whole site supports English and 简体中文, and dark and light themes. Progress, settings, notes and playground topologies are stored in `localStorage`, so they survive a refresh.

## Getting started

Requires Node.js 20.9 or newer (developed on Node 22).

```bash
npm install
npm run dev          # http://localhost:3000
```

### Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build (all routes are prerendered as static pages) |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint (Next.js core-web-vitals, TypeScript and React Hooks rules) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit tests for the engines, algorithms, security models and content |
| `npm run check` | All of the above in sequence |

## Architecture

Simulation logic is plain TypeScript in `lib/`. It has no React and no DOM, and every engine has a deterministic `step`/`reset`. The React components in `components/` only drive and draw the engines.

```
app/                       Routes (App Router). Each page is a thin wrapper.
components/
  layout/                  Nav, footer, providers (store rehydration, theme, lang)
  ui/primitives.tsx        Panel, Button, Slider, Tabs, Stat, SourceTag, Note…
  home/                    Living Internet canvas
  simulation/              Shared hooks (animation frame with cleanup), controls,
    playground/            React Flow nodes/edges, packet overlay, inspector, log
  learning/                Roadmap, lessons, Packet Journey, Protocol Anatomy, Practice
  math/                    Dijkstra, congestion, loss and reliability labs
  security/                Five security experiments and the experiment frame
  research/                Research notebook
  visualization/           SVG line chart, node glyphs, canvas helpers
lib/
  engine/random.ts         Seeded RNG (mulberry32) + distributions
  engine/scheduler.ts      Discrete event scheduler (binary heap, stable ties)
  engine/graph.ts          Network graph model (nodes, links, defaults)
  engine/packetSim.ts      Packet simulation engine (hop-by-hop forwarding)
  engine/queue.ts          Queue model (arrivals, bursts, finite buffer, rate limiting)
  engine/reliability.ts    Reliability model (Selective Repeat ARQ) + loss experiment
  engine/protocols.ts      Header builders, Internet checksum, CRC-32, encapsulation
  engine/metrics.ts        Metrics collector, rate meter
  algorithms/dijkstra.ts   Routing engine with step-by-step trace
  security/                Firewall policy engine, confidentiality observer,
                           certificate verification model, anomaly detector
  content/                 Curriculum, questions, journey stages, scenarios, research
  research/export.ts       JSON / CSV export
  i18n/                    Bilingual strings and translator hook
store/                     Zustand stores (settings, progress, research, playground)
tests/                     Vitest suites
```

The engines are shared between pages: the packet engine drives both the homepage and the Playground, and the queue model drives both the Congestion Lab and the Availability experiment. The firewall policy engine is used by the Firewall experiment and by Playground firewall nodes. Animation loops are tied to component lifetimes through `useAnimationFrame`, so timers and listeners are cleaned up on navigation.

## Simulation assumptions

These are teaching models, and the UI labels them as simplified wherever it matters.

- **Packet engine.** Routing uses shortest paths by link cost (Dijkstra), recomputed when the topology changes. Only routers, switches, firewalls and DNS servers forward traffic; end hosts never act as transit. Each node is a FIFO queue with a finite capacity and a fixed service rate. Each link adds transmission delay (size ÷ bandwidth) plus propagation latency, and drops packets independently with its loss probability. Packets are 1500 bytes by default. There is no TCP congestion control, ARP or MAC learning in this engine.
- **Queue model.** Time advances in 10 ms ticks. Arrivals are Poisson per source with optional bursts. The server has a fixed service rate, and the buffer is a finite FIFO with tail drop. Rate limiting uses a per-source token bucket.
- **Reliability model.** Selective Repeat with a fixed window, per-packet timers, independent loss of data and ACKs, random latency jitter (which causes reordering), duplicate detection and in-order delivery. It is **not** production TCP: there are no cumulative ACKs, SACK, RTT estimation, congestion window or flow control.
- **Packet Journey.** One cold HTTPS visit over TCP with TLS 1.3. Real browsers may use cached DNS, connection reuse, HTTP/2 or HTTP/3 over QUIC, session resumption, and more.
- **Protocol Anatomy.** IPv4, TCP and Ethernet II field layouts are real, and the checksums are computed for real. Addresses are fictional (RFC 5737 / RFC 1918), and payload sizes are illustrative.
- **Security experiments.** All traffic, identities, certificates and datasets are synthetic. The "ciphertext" shown is an illustrative scramble and **not** real encryption. The certificate model represents trusted issuer, signature validity, name match and expiry as flags; no real cryptographic signatures are computed.
- **Randomness.** All randomness is seeded (`mulberry32`), so the same seed and inputs reproduce the same run.

## Content provenance

The site distinguishes **verified sources** (official descriptions and standards), **derived explanations**, **generated pedagogical examples** and **open research questions**, using visible tags. The learning roadmap is a provisional design based on general networking foundations and UBC's published CPSC 317 description. It is not the official lecture schedule, and the site does not claim any course requirements or exam formats.

## Learning resources

- [UBC CPSC 317 — course description](https://vancouver.calendar.ubc.ca/course-descriptions/courses/cpscv-317)
- [Kurose & Ross — Computer Networking: A Top-Down Approach](https://gaia.cs.umass.edu/kurose_ross/index.php)
- [Wireshark Labs](https://gaia.cs.umass.edu/kurose_ross/wireshark.php)
- [Stanford CS144](https://cs144.github.io/)
- [Cisco Packet Tracer](https://www.netacad.com/cisco-packet-tracer)
- [TryHackMe — Network Fundamentals](https://tryhackme.com/module/network-fundamentals)
- [PortSwigger Web Security Academy](https://portswigger.net/web-security)
- [CryptoHack](https://cryptohack.org/)

## Known limitations

- Desktop-first. Layouts are responsive, but the topology and graph editors are most comfortable with a mouse on a wide screen.
- The packet engine does not model TCP congestion control, ARP, VLANs, NAT or IPv6.
- Visualizations use Canvas and SVG directly; D3 is not used.
- Progress lives only in this browser's `localStorage`. Clearing site data resets it, and there is no sync between devices.
- Chinese translations of technical terms keep the English term where that is the common usage.
- P2 items from the brief (advanced cryptography lab, pcap visualization, distributed systems lab, advanced congestion control, privacy leakage tools, agent security lab) are not built yet.

## Deployment

The app is a standard Next.js project with no environment variables, and every route is static.

**Vercel:** import the repository at [vercel.com/new](https://vercel.com/new) and keep the detected Next.js defaults (build command `next build`). Each push to the production branch deploys automatically.

**Web Analytics:** the root layout includes `<Analytics />` from `@vercel/analytics`. When Web Analytics is enabled for the project in Vercel, it records anonymous page views. Elsewhere, or with analytics disabled, the component does nothing. The simulations and experiments themselves still send no data anywhere.

**Any Node host:** run `npm run build && npm start`.
