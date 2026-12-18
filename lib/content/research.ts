import { l, type L } from "@/lib/i18n/plain";

export interface ResearchQuestion {
  id: string;
  question: L;
  /** Starting hypothesis the learner can edit. Always a conjecture, never a finding. */
  hypothesis: L;
}

export interface Track {
  id: "ai-sec" | "crypto-privacy" | "agent-sec";
  title: L;
  color: "cyan" | "violet" | "amber";
  summary: L;
  themes: L[];
  questions: ResearchQuestion[];
  variables: string;
  /** Lab result sources that feed this track. */
  sources: string[];
  labs: { href: string; label: L }[];
  resources: string[];
}

export const TRACKS: Track[] = [
  {
    id: "ai-sec",
    title: l("AI for Cybersecurity", "AI 与网络安全"),
    color: "cyan",
    summary: l(
      "How should an automated detector decide when its evidence is statistical and incomplete?",
      "当证据是统计性的、不完整的，自动检测器应当如何做决定？",
    ),
    themes: [
      l("Statistical anomaly detection", "统计异常检测"),
      l("Uncertainty calibration", "不确定性校准"),
      l("False positive and false negative trade-offs", "误报与漏报的权衡"),
      l("Decision-making under incomplete information", "不完全信息下的决策"),
    ],
    questions: [
      {
        id: "base-rate",
        question: l("How does the base rate of attacks change the precision of a fixed-threshold detector?", "攻击的基础发生率如何影响固定阈值检测器的精确率？"),
        hypothesis: l("If attacks are rare, precision falls sharply even when recall stays high.", "如果攻击很少见，即使召回率保持较高，精确率也会急剧下降。"),
      },
      {
        id: "benign-spikes",
        question: l("Which benign behaviours (backups, flash crowds) are most often confused with floods?", "哪些良性行为（备份、突发访问）最常被误认为洪泛？"),
        hypothesis: l("Volume-only features confuse flash crowds with floods; adding the number of distinct sources separates them.", "仅用流量特征会混淆突发访问与洪泛；加入不同来源数量可以将二者分开。"),
      },
      {
        id: "calibration",
        question: l("Does a detector's score behave like a probability?", "检测器的分数能当作概率来理解吗？"),
        hypothesis: l("Raw anomaly scores are not calibrated; a score of 0.9 does not mean a 90% chance of attack.", "原始异常分数未经校准；0.9 分并不意味着 90% 的攻击概率。"),
      },
    ],
    variables: "threshold\nseed\nfeature set\ntraffic mix (normal / backup / flash crowd / flood / scan)\nrate-limit tokens per second",
    sources: ["anomaly-lab", "availability-lab"],
    labs: [
      { href: "/security-lab?exp=anomaly", label: l("Anomaly Detection experiment", "异常检测实验") },
      { href: "/security-lab?exp=availability", label: l("Availability experiment", "可用性实验") },
    ],
    resources: ["portswigger", "thm-netfund"],
  },
  {
    id: "crypto-privacy",
    title: l("Cryptography & Privacy", "密码学与隐私"),
    color: "violet",
    summary: l(
      "What does an observer still learn when the content is encrypted?",
      "当内容已被加密，观察者还能得知什么？",
    ),
    themes: [
      l("Information leakage", "信息泄露"),
      l("Traffic metadata", "流量元数据"),
      l("Statistical inference", "统计推断"),
      l("Searchable encryption", "可搜索加密"),
      l("Privacy–utility trade-offs", "隐私与效用的权衡"),
    ],
    questions: [
      {
        id: "size-leak",
        question: l("Can response sizes and timing identify which page was visited over HTTPS?", "通过 HTTPS 访问时，响应大小和时序能否识别出访问了哪个页面？"),
        hypothesis: l("Pages with distinctive size profiles remain distinguishable unless padding is applied.", "除非进行填充，大小特征明显的页面仍然可被区分。"),
      },
      {
        id: "padding-cost",
        question: l("How much bandwidth does padding cost per bit of leakage removed?", "每消除一比特泄露，填充需要多少带宽代价？"),
        hypothesis: l("Leakage reduction has diminishing returns: the last bits are the most expensive to hide.", "减少泄露的收益递减：最后几比特最难隐藏。"),
      },
      {
        id: "search-leak",
        question: l("What do access patterns reveal in searchable encryption?", "在可搜索加密中，访问模式会泄露什么？"),
        hypothesis: l("Repeated queries for the same keyword can be linked even if the keyword stays hidden.", "即使关键词保持隐藏，对同一关键词的重复查询仍可被关联。"),
      },
    ],
    variables: "observer position (local network / ISP / server)\nencryption on/off\npadding block size\nSNI visibility\nnumber of candidate pages",
    sources: ["privacy-lab"],
    labs: [
      { href: "/advanced?lab=privacy", label: l("Metadata Leakage lab", "元数据泄露实验") },
      { href: "/advanced?lab=crypto", label: l("Cryptography lab", "密码学实验") },
      { href: "/security-lab?exp=confidentiality", label: l("Confidentiality experiment", "机密性实验") },
      { href: "/security-lab?exp=authentication", label: l("Authentication experiment", "身份验证实验") },
      { href: "/protocols", label: l("Protocol Anatomy", "协议解剖") },
    ],
    resources: ["cryptohack", "wireshark"],
  },
  {
    id: "agent-sec",
    title: l("AI Agent Security", "AI 智能体安全"),
    color: "amber",
    summary: l(
      "How should an agent act when some of the information it reads is untrusted or misleading?",
      "当智能体读到的部分信息不可信或具有误导性时，它应当如何行动？",
    ),
    themes: [
      l("Untrusted information", "不可信信息"),
      l("Agent trust boundaries", "智能体信任边界"),
      l("Reasoning under incomplete information", "不完全信息下的推理"),
      l("Detection of misleading information", "误导信息的检测"),
      l("Reliability of information-seeking strategies", "信息搜寻策略的可靠性"),
    ],
    questions: [
      {
        id: "boundary",
        question: l("Where should the trust boundary sit between an agent's instructions and the data it reads?", "智能体的指令与其读取的数据之间，信任边界应设在哪里？"),
        hypothesis: l("Treating all fetched content as data, never as instructions, removes a whole class of failures, at some cost in flexibility.", "把所有获取的内容都当作数据而非指令，可以消除一整类失败，但会牺牲一些灵活性。"),
      },
      {
        id: "corroboration",
        question: l("Does requiring two independent sources reduce the effect of a single misleading source?", "要求两个独立来源能否降低单一误导来源的影响？"),
        hypothesis: l("Corroboration helps only if the sources are actually independent; copied sources add no evidence.", "只有当来源真正独立时，交叉验证才有效；相互抄袭的来源不提供额外证据。"),
      },
      {
        id: "firewall-analogy",
        question: l("Can a first-match, default-deny policy model safe tool use by an agent?", "首条匹配、默认拒绝的策略能否用来建模智能体的安全工具使用？"),
        hypothesis: l("An explicit allow-list for actions is easier to audit than a deny-list, as with firewalls.", "与防火墙类似，针对动作的显式允许列表比拒绝列表更容易审计。"),
      },
    ],
    variables: "source trust level\nnumber of independent sources\nfraction of misleading sources\naction allow-list size\nverification budget",
    sources: ["agent-lab", "firewall-lab"],
    labs: [
      { href: "/advanced?lab=agent", label: l("AI Agent Security lab", "AI 智能体安全实验") },
      { href: "/security-lab?exp=firewall", label: l("Firewall Laboratory (policy analogy)", "防火墙实验（策略类比）") },
      { href: "/security-lab?exp=authentication", label: l("Authentication and Trust", "身份验证与信任") },
    ],
    resources: ["portswigger"],
  },
];

export const TRACK_BY_ID: Record<string, Track> = Object.fromEntries(TRACKS.map((t) => [t.id, t]));
