"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  cribDrag, demoKeystream, dhWithMitm, diffieHellman, discreteLogBrute, factorTrial, flipBit, hammingBits, primesBetween,
  primitiveRoot, rsaDecrypt, rsaEncrypt, rsaKeygen, rsaSign, rsaVerify, sha256, toHex, utf8Bytes, xorBytes,
} from "@/lib/crypto/toy";
import { useT, l, type L } from "@/lib/i18n";
import { Button, Note, NumberInput, Panel, Segmented, Slider, Stat, Toggle } from "@/components/ui/primitives";

type Section = "hash" | "dh" | "rsa" | "reuse";
const SECTIONS: { value: Section; label: L }[] = [
  { value: "hash", label: l("Hashing & avalanche", "哈希与雪崩效应") },
  { value: "dh", label: l("Diffie–Hellman", "Diffie–Hellman 密钥交换") },
  { value: "rsa", label: l("Textbook RSA", "教科书 RSA") },
  { value: "reuse", label: l("Keystream reuse", "密钥流重用") },
];

const inputCls = "w-full rounded-md border border-line bg-bg px-2.5 py-1.5 font-mono text-[12.5px] text-fg outline-none focus:border-cyan/60";

function BitGrid({ a, b }: { a: Uint8Array; b: Uint8Array }) {
  const cells = [];
  for (let i = 0; i < 256; i++) {
    const byte = Math.floor(i / 8), mask = 0x80 >> (i % 8);
    const changed = ((a[byte] ^ b[byte]) & mask) !== 0;
    const on = (b[byte] & mask) !== 0;
    cells.push(<span key={i} className="block aspect-square rounded-[2px]" style={{ background: changed ? "var(--amber)" : on ? "var(--line-strong)" : "var(--panel-2)" }} />);
  }
  return <div className="grid grid-cols-32 gap-[2px]" style={{ gridTemplateColumns: "repeat(32, minmax(0, 1fr))" }}>{cells}</div>;
}

function HashSection() {
  const { t } = useT();
  const [text, setText] = useState("Transfer 100 to Alice");
  const [bit, setBit] = useState(7);
  const msg = utf8Bytes(text);
  const maxBit = Math.max(0, msg.length * 8 - 1);
  const b = Math.min(bit, maxBit);
  const flipped = flipBit(msg, b);
  const h1 = sha256(msg), h2 = sha256(flipped);
  const diff = hammingBits(h1, h2);
  const hex1 = toHex(h1), hex2 = toHex(h2);
  const flippedText = new TextDecoder("utf-8", { fatal: false }).decode(flipped);
  return (
    <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
      <Panel title={l("Input", "输入")}>
        <div className="space-y-3">
          <input value={text} onChange={(e) => setText(e.target.value)} className={inputCls} aria-label="message" />
          <Slider label={l("Flip input bit #", "翻转输入的第几位")} value={b} min={0} max={maxBit} onChange={setBit} disabled={msg.length === 0} />
          <p className="font-mono text-[12px] text-muted">{t(l("Modified input:", "修改后的输入："))} <span className="text-fg">{flippedText}</span></p>
          <p className="text-[12.5px] leading-relaxed text-muted">
            {t(l(
              "A cryptographic hash maps any input to a fixed 256-bit fingerprint. Changing one input bit should change each output bit with probability ½, so you cannot work backwards from similar outputs.",
              "密码学哈希把任意输入映射为固定 256 位的指纹。改变输入的一位，每个输出位都应以 ½ 的概率改变，因此无法从相似的输出反推输入。",
            ))}
          </p>
        </div>
      </Panel>
      <div className="space-y-4">
        <Panel title={l("SHA-256 outputs", "SHA-256 输出")}>
          <div className="space-y-2 break-all font-mono text-[12px]">
            <p><span className="text-faint">H(m)  = </span><span className="text-fg">{hex1}</span></p>
            <p>
              <span className="text-faint">H(m′) = </span>
              {hex2.split("").map((c, i) => <span key={i} className={c !== hex1[i] ? "text-amber" : "text-fg"}>{c}</span>)}
            </p>
          </div>
          <div className="mt-4"><BitGrid a={h1} b={h2} /></div>
          <p className="mt-2 text-[11.5px] text-faint">{t(l("Amber cells: output bits that changed.", "琥珀色格子：发生变化的输出位。"))}</p>
        </Panel>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Stat label={l("Input bits changed", "改变的输入位")} value={msg.length ? 1 : 0} />
          <Stat label={l("Output bits changed", "改变的输出位")} value={`${diff} / 256`} tone="amber" />
          <Stat label={l("Expected", "期望值")} value="≈ 128" hint={l("binomial(256, ½)", "二项分布(256, ½)")} />
        </div>
        <Note tone="violet" title={l("Hashing is not encryption", "哈希不是加密")}>
          {t(l(
            "There is no key and no way to decrypt. Hashes give integrity fingerprints and are building blocks for signatures and MACs. Passwords need slow, salted hashes (Argon2, scrypt, bcrypt), because a fast hash of a short password can be guessed by brute force.",
            "哈希没有密钥，也无法解密。它提供完整性指纹，是签名与 MAC 的基本构件。存储口令需要慢速、加盐的哈希（Argon2、scrypt、bcrypt），因为短口令的快速哈希可以被暴力猜出。",
          ))}
        </Note>
      </div>
    </div>
  );
}

const DH_PRIMES = [23, 101, 1009, 10007, 100003, 1000003];

function DhSection() {
  const { t } = useT();
  const [p, setP] = useState(1009);
  const [a, setA] = useState(237);
  const [b, setB] = useState(611);
  const [mitm, setMitm] = useState(false);
  const [m, setM] = useState(400);
  const [eve, setEve] = useState<{ x: number | null; tries: number; p: number; A: number } | null>(null);
  const g = useMemo(() => primitiveRoot(p), [p]);
  const clamp = (v: number) => Math.max(2, Math.min(p - 2, v));
  const ex = diffieHellman(p, g, clamp(a), clamp(b));
  const mi = dhWithMitm(p, g, clamp(a), clamp(b), clamp(m));
  const eveFresh = eve && eve.p === p && eve.A === ex.A;
  const row = (who: L, priv: string, pub: string, secret: string, tone = "text-fg") => (
    <tr className="border-t border-line">
      <td className="py-1.5 text-muted">{t(who)}</td>
      <td className="text-right text-faint">{priv}</td>
      <td className="text-right text-cyan">{pub}</td>
      <td className={`text-right ${tone}`}>{secret}</td>
    </tr>
  );
  return (
    <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
      <Panel title={l("Parameters", "参数")}>
        <div className="space-y-3">
          <div>
            <p className="mb-1.5 text-[12px] text-muted">{t(l("Public prime p", "公开素数 p"))}</p>
            <Segmented options={DH_PRIMES.map((x) => ({ value: String(x), label: String(x) }))} value={String(p)} onChange={(v) => { setP(Number(v)); setEve(null); }} size="sm" />
            <p className="mt-1 font-mono text-[11.5px] text-faint">g = {g} {t(l("(primitive root mod p)", "（模 p 的原根）"))}</p>
          </div>
          <NumberInput label={l("Alice's secret a", "Alice 的私钥 a")} value={clamp(a)} onChange={setA} min={2} max={p - 2} />
          <NumberInput label={l("Bob's secret b", "Bob 的私钥 b")} value={clamp(b)} onChange={setB} min={2} max={p - 2} />
          <Button size="sm" onClick={() => { setA(2 + Math.floor(Math.random() * (p - 4))); setB(2 + Math.floor(Math.random() * (p - 4))); }}>{t(l("Random secrets", "随机私钥"))}</Button>
          <div className="border-t border-line pt-3">
            <Toggle checked={mitm} onChange={setMitm} label={l("Mallory intercepts and replaces keys", "Mallory 截获并替换公钥")} />
            {mitm && <div className="mt-2"><NumberInput label={l("Mallory's secret", "Mallory 的私钥")} value={clamp(m)} onChange={setM} min={2} max={p - 2} /></div>}
          </div>
        </div>
      </Panel>
      <div className="space-y-4">
        <Panel title={mitm ? l("Exchange with a man in the middle", "存在中间人的交换") : l("The exchange", "交换过程")} subtitle={l("Cyan values cross the network, so anyone on the path sees them.", "青色的值会在网络上传输，路径上的任何人都能看到。")}>
          <table className="w-full font-mono text-[12.5px]">
            <thead className="text-faint">
              <tr>
                <th className="text-left font-normal">{t(l("party", "参与方"))}</th>
                <th className="text-right font-normal">{t(l("private", "私有"))}</th>
                <th className="text-right font-normal">{t(l("sent", "发送"))}</th>
                <th className="text-right font-normal">{t(l("computed secret", "计算出的密钥"))}</th>
              </tr>
            </thead>
            <tbody>
              {!mitm ? (
                <>
                  {row(l("Alice", "Alice"), `a = ${ex.a}`, `A = gᵃ mod p = ${ex.A}`, `Bᵃ mod p = ${ex.aliceSecret}`, "text-teal")}
                  {row(l("Bob", "Bob"), `b = ${ex.b}`, `B = gᵇ mod p = ${ex.B}`, `Aᵇ mod p = ${ex.bobSecret}`, "text-teal")}
                  {row(l("Eve (passive)", "Eve（被动）"), "—", `sees p, g, ${ex.A}, ${ex.B}`, "?", "text-faint")}
                </>
              ) : (
                <>
                  {row(l("Alice", "Alice"), `a = ${ex.a}`, `A = ${mi.A} → (Mallory)`, `${mi.aliceSecret}`, "text-red")}
                  {row(l("Mallory", "Mallory"), `m = ${clamp(m)}`, `M = ${mi.M} → both`, `${mi.malloryWithAlice} & ${mi.malloryWithBob}`, "text-amber")}
                  {row(l("Bob", "Bob"), `b = ${ex.b}`, `B = ${mi.B} → (Mallory)`, `${mi.bobSecret}`, "text-red")}
                </>
              )}
            </tbody>
          </table>
          <p className={`mt-3 text-[13px] ${mitm ? "text-red" : "text-teal"}`}>
            {mitm
              ? t(l("Alice and Bob each hold a different key, and Mallory knows both. She can decrypt, read, re-encrypt and forward every message, and neither side notices.", "Alice 与 Bob 各持有不同的密钥，而 Mallory 两个都知道。她可以解密、阅读、重新加密并转发每条消息，双方都察觉不到。"))
              : t(l("Both sides computed the same secret without ever sending it: (gᵇ)ᵃ = (gᵃ)ᵇ mod p.", "双方从未发送密钥本身，却算出了相同的密钥：(gᵇ)ᵃ = (gᵃ)ᵇ mod p。"))}
          </p>
        </Panel>
        <Panel title={l("Eve tries to break it", "Eve 尝试破解")} actions={<Button size="sm" onClick={() => setEve({ ...discreteLogBrute(g, ex.A, p), p, A: ex.A })}>{t(l("Brute-force a from A", "从 A 暴力求解 a"))}</Button>}>
          {eveFresh ? (
            <p className="font-mono text-[12.5px] text-fg">
              {eve!.x !== null ? t(l(`Found a = ${eve!.x} after ${eve!.tries.toLocaleString()} multiplications.`, `经过 ${eve!.tries.toLocaleString()} 次乘法找到 a = ${eve!.x}。`)) : t(l("Not found within the limit.", "在限制内未找到。"))}
            </p>
          ) : (
            <p className="text-[12.5px] text-faint">{t(l("Eve knows p, g and A. Recovering a is the discrete logarithm problem.", "Eve 知道 p、g 和 A。求出 a 就是离散对数问题。"))}</p>
          )}
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
            {t(l(
              `Brute force needs up to p ≈ ${p.toLocaleString()} tries here. Real deployments use 2048-bit groups or elliptic curves such as X25519, where the best known attacks are still far beyond reach.`,
              `这里暴力破解最多需要约 p ≈ ${p.toLocaleString()} 次尝试。真实部署使用 2048 位的群或 X25519 等椭圆曲线，已知最好的攻击仍远不可行。`,
            ))}
          </p>
        </Panel>
        <Note tone="amber" title={l("Key exchange needs authentication", "密钥交换需要身份验证")}>
          {t(l("Diffie–Hellman defeats a passive eavesdropper but not an active one. TLS signs the key exchange with the server's certificate key, which is exactly what stops Mallory.", "Diffie–Hellman 能抵御被动窃听，却挡不住主动攻击者。TLS 用服务器证书的密钥对密钥交换签名，这正是阻止 Mallory 的方法。"))}{" "}
          <Link href="/security-lab?exp=authentication" className="underline underline-offset-2">{t(l("See the Authentication experiment →", "查看身份验证实验 →"))}</Link>
        </Note>
      </div>
    </div>
  );
}

const RSA_PRIMES = primesBetween(11, 997);

function RsaSection() {
  const { t } = useT();
  const [p, setP] = useState(61);
  const [q, setQ] = useState(53);
  const [m, setM] = useState(65);
  const [doc, setDoc] = useState("Grade: A");
  const [tamper, setTamper] = useState(false);
  const [attack, setAttack] = useState<{ n: number; p: number; q: number; tries: number; d: number } | null>(null);
  const key = rsaKeygen(p, q, 17);
  if (!key) {
    return (
      <Panel title={l("Choose two different primes", "选择两个不同的素数")}>
        <div className="flex gap-3">
          <select value={p} onChange={(e) => setP(Number(e.target.value))} className={inputCls}>{RSA_PRIMES.map((x) => <option key={x}>{x}</option>)}</select>
          <select value={q} onChange={(e) => setQ(Number(e.target.value))} className={inputCls}>{RSA_PRIMES.map((x) => <option key={x}>{x}</option>)}</select>
        </div>
      </Panel>
    );
  }
  const msg = Math.min(Math.max(0, m), key.n - 1);
  const c = rsaEncrypt(msg, key);
  const back = rsaDecrypt(c, key);
  const hashNum = (s: string) => { const h = sha256(utf8Bytes(s)); return ((h[0] << 16) | (h[1] << 8) | h[2]) % key.n; };
  const sig = rsaSign(hashNum(doc), key);
  const received = tamper ? doc.replace(/A/g, "C") + (doc.includes("A") ? "" : "!") : doc;
  const valid = rsaVerify(sig, hashNum(received), key);
  const attackFresh = attack && attack.n === key.n;
  return (
    <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
      <Panel title={l("Key generation", "生成密钥")}>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[12px] text-muted">p<select value={p} onChange={(e) => setP(Number(e.target.value))} className={inputCls}>{RSA_PRIMES.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="text-[12px] text-muted">q<select value={q} onChange={(e) => setQ(Number(e.target.value))} className={inputCls}>{RSA_PRIMES.map((x) => <option key={x}>{x}</option>)}</select></label>
          </div>
          <dl className="space-y-1 font-mono text-[12.5px]">
            <div className="flex justify-between"><dt className="text-faint">n = p·q</dt><dd className="text-cyan">{key.n}</dd></div>
            <div className="flex justify-between"><dt className="text-faint">φ(n) = (p−1)(q−1)</dt><dd className="text-muted">{key.phi}</dd></div>
            <div className="flex justify-between"><dt className="text-faint">e ({t(l("public", "公开"))})</dt><dd className="text-cyan">{key.e}</dd></div>
            <div className="flex justify-between"><dt className="text-faint">d = e⁻¹ mod φ ({t(l("private", "私有"))})</dt><dd className="text-violet">{key.d}</dd></div>
          </dl>
          <p className="text-[12px] text-faint">{t(l("Public key (n, e). Private key d. Security rests on factoring n being hard.", "公钥 (n, e)，私钥 d。安全性依赖于分解 n 的困难性。"))}</p>
        </div>
      </Panel>
      <div className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title={l("Encrypt with the public key", "用公钥加密")}>
            <Slider label={l("Message m (a number < n)", "消息 m（小于 n 的数）")} value={msg} min={0} max={key.n - 1} onChange={setM} />
            <div className="mt-2 space-y-1 font-mono text-[12.5px]">
              <p><span className="text-faint">c = mᵉ mod n = </span><span className="text-cyan">{c}</span></p>
              <p><span className="text-faint">cᵈ mod n = </span><span className="text-teal">{back}</span> {back === msg ? "✓" : "✗"}</p>
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-muted">{t(l("Textbook RSA is deterministic: the same m always gives the same c, so an attacker can test guesses like “yes” or “no”. Real RSA adds random padding (OAEP).", "教科书 RSA 是确定性的：相同的 m 总得到相同的 c，攻击者可以逐个验证“是”或“否”这样的猜测。真实 RSA 会加入随机填充（OAEP）。"))}</p>
          </Panel>
          <Panel title={l("Sign with the private key", "用私钥签名")}>
            <input value={doc} onChange={(e) => setDoc(e.target.value)} className={inputCls} aria-label="document" />
            <div className="mt-2 space-y-1 font-mono text-[12.5px]">
              <p><span className="text-faint">h = H(doc) mod n = </span>{hashNum(doc)}</p>
              <p><span className="text-faint">s = hᵈ mod n = </span><span className="text-violet">{sig}</span></p>
            </div>
            <div className="mt-2"><Toggle checked={tamper} onChange={setTamper} label={l("Tamper with the document in transit", "在传输中篡改文档")} /></div>
            <p className="mt-1 font-mono text-[12px] text-muted">{t(l("received:", "收到："))} “{received}”</p>
            <p className={`mt-1 text-[13px] ${valid ? "text-teal" : "text-red"}`}>{valid ? t(l("sᵉ mod n = H(doc) → signature valid", "sᵉ mod n = H(doc) → 签名有效")) : t(l("sᵉ mod n ≠ H(doc) → signature rejected", "sᵉ mod n ≠ H(doc) → 签名被拒绝"))}</p>
          </Panel>
        </div>
        <Panel title={l("Attack: factor n", "攻击：分解 n")} actions={<Button size="sm" onClick={() => { const f = factorTrial(key.n); if (f) setAttack({ n: key.n, ...f, d: rsaKeygen(f.p, f.q, key.e)?.d ?? 0 }); }}>{t(l("Factor n by trial division", "用试除法分解 n"))}</Button>}>
          {attackFresh ? (
            <p className="font-mono text-[12.5px] text-fg">
              {t(l(`n = ${attack!.p} × ${attack!.q} found after ${attack!.tries} divisions → private key d = ${attack!.d}. Every message and signature is now compromised.`, `经过 ${attack!.tries} 次试除得到 n = ${attack!.p} × ${attack!.q} → 私钥 d = ${attack!.d}。所有消息与签名都已被攻破。`))}
            </p>
          ) : (
            <p className="text-[12.5px] text-faint">{t(l("Anyone can see n. Whoever factors it can compute d.", "任何人都能看到 n。谁能分解它，谁就能算出 d。"))}</p>
          )}
          <p className="mt-2 text-[12.5px] text-muted">{t(l("Trial division needs about √n steps. For a 2048-bit n that is ~2¹⁰²⁴ steps; the best known classical algorithms are much faster than that but still infeasible. Large quantum computers would break RSA, which is why post-quantum schemes are being deployed.", "试除大约需要 √n 步。对于 2048 位的 n，约为 2¹⁰²⁴ 步；已知最好的经典算法比这快得多，但仍不可行。大型量子计算机能破解 RSA，这也是后量子密码正在部署的原因。"))}</p>
        </Panel>
      </div>
    </div>
  );
}

function ReuseSection() {
  const { t } = useT();
  const [m1, setM1] = useState("MEET AT THE LIBRARY AT NOON");
  const [m2, setM2] = useState("PASSWORD IS HUNTER2 PLEASE ");
  const [seed, setSeed] = useState(42);
  const [crib, setCrib] = useState("PASSWORD");
  const [offset, setOffset] = useState(0);
  const b1 = utf8Bytes(m1), b2 = utf8Bytes(m2);
  const len = Math.min(b1.length, b2.length);
  const k = demoKeystream(seed, Math.max(b1.length, b2.length));
  const c1 = xorBytes(b1, k), c2 = xorBytes(b2, k);
  const x = xorBytes(c1, c2);
  const off = Math.min(offset, Math.max(0, len - 1));
  const revealed = cribDrag(x, utf8Bytes(crib), off);
  const show = (b: Uint8Array) => Array.from(b, (v) => (v >= 32 && v < 127 ? String.fromCharCode(v) : "·")).join("");
  return (
    <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
      <Panel title={l("Two messages, one keystream", "两条消息，同一个密钥流")}>
        <div className="space-y-3">
          <label className="block text-[12px] text-muted">m₁<input value={m1} onChange={(e) => setM1(e.target.value)} className={inputCls} /></label>
          <label className="block text-[12px] text-muted">m₂<input value={m2} onChange={(e) => setM2(e.target.value)} className={inputCls} /></label>
          <NumberInput label={l("Key seed (the reused key)", "密钥种子（被重用的密钥）")} value={seed} onChange={setSeed} min={1} />
          <p className="text-[12px] leading-relaxed text-muted">{t(l("A stream cipher XORs the message with a keystream. That is perfectly secure for one message (a one-time pad) — but only once.", "流密码把消息与密钥流做异或。对一条消息而言这是完美安全的（一次性密码本），但只能用一次。"))}</p>
        </div>
      </Panel>
      <div className="space-y-4">
        <Panel title={l("What the eavesdropper sees", "窃听者看到的内容")}>
          <div className="space-y-1 break-all font-mono text-[12px]">
            <p><span className="text-faint">c₁ = m₁ ⊕ k = </span><span className="text-cyan">{toHex(c1)}</span></p>
            <p><span className="text-faint">c₂ = m₂ ⊕ k = </span><span className="text-cyan">{toHex(c2)}</span></p>
            <p><span className="text-faint">c₁ ⊕ c₂ = </span><span className="text-amber">{toHex(x)}</span></p>
            <p><span className="text-faint">m₁ ⊕ m₂ = </span><span className="text-amber">{toHex(xorBytes(b1, b2))}</span> <span className="text-teal">{t(l("identical — the key cancelled out", "完全相同——密钥被抵消了"))}</span></p>
          </div>
        </Panel>
        <Panel title={l("Crib dragging", "猜词拖动攻击")} subtitle={l("Guess a word that might appear in one message and slide it along.", "猜一个可能出现在某条消息中的词，并沿着位置滑动。")}>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="block text-[12px] text-muted">{t(l("Guessed word (crib)", "猜测的词"))}<input value={crib} onChange={(e) => setCrib(e.target.value)} className={inputCls} /></label>
            <Slider label={l("Position", "位置")} value={off} min={0} max={Math.max(0, len - 1)} onChange={setOffset} />
          </div>
          <p className="mt-3 font-mono text-[13px]">
            <span className="text-faint">{t(l("other message at that position:", "另一条消息在该位置为："))} </span>
            <span className="rounded bg-amber/15 px-1 text-fg">{show(revealed) || "—"}</span>
          </p>
          <p className="mt-2 text-[12.5px] text-muted">{t(l("Readable output means the guess was right, and it reveals the other message there. Attackers repeat this with common words until both messages emerge.", "如果输出可读，说明猜对了，并且同时揭示了另一条消息在该处的内容。攻击者用常见词反复尝试，直到两条消息都显露出来。"))}</p>
        </Panel>
        <Note tone="red" title={l("Never reuse a nonce", "绝不要重复使用 nonce")}>
          {t(l("Modern ciphers such as AES-GCM and ChaCha20-Poly1305 turn a key plus a nonce into a keystream. Reusing the nonce with the same key recreates this exact failure, and in GCM it also lets an attacker forge messages. The demo keystream here is a toy generator, not a real cipher.", "AES-GCM、ChaCha20-Poly1305 等现代密码用密钥加 nonce 生成密钥流。用同一密钥重复使用 nonce 会重现完全相同的失败，在 GCM 中还会让攻击者伪造消息。这里的演示密钥流是一个玩具生成器，并非真正的密码。"))}
        </Note>
      </div>
    </div>
  );
}

export function CryptoLab() {
  const [section, setSection] = useState<Section>("hash");
  const { t } = useT();
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented options={SECTIONS} value={section} onChange={setSection} />
        <span className="text-[12px] text-faint">{t(l("Teaching-sized numbers. Not secure; real systems use vetted libraries.", "教学用的小数字，不安全；真实系统使用经过审查的库。"))}</span>
      </div>
      {section === "hash" && <HashSection />}
      {section === "dh" && <DhSection />}
      {section === "rsa" && <RsaSection />}
      {section === "reuse" && <ReuseSection />}
    </div>
  );
}
