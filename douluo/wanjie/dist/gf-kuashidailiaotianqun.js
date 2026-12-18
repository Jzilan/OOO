// 斗罗远程正文 gf-kuashidailiaotianqun.js 3.5.3
// 斗罗金手指·跨时代聊天群：由 源码/build.py 生成，勿手改。逻辑见 源码/金手指/类型/跨时代聊天群.js，主页面见 源码/金手指/页面/，接线见 源码/金手指/入口.js。
import { registerMvuSchema } from "https://testingcf.jsdelivr.net/gh/StageDog/tavern_resource/dist/util/mvu_zod.js";

const GF = "跨时代聊天群";
/* 斗罗变量 · 共用规则（纯函数，不碰 z、不碰宿主）
 * 构建时原样拼进 ZOD 脚本；测试时用 vm 载入。
 * 数值依据：设计决定.md §4、§5、§9；考据 A、B、C。改规则先改设计决定，再改这里。
 */

// ───────── 小工具 ─────────
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const clampN = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const entriesOf = (o) => (isObj(o) ? Object.entries(o) : []);

const CN_DIGIT = '零一二三四五六七八九';
// 0–9999 的中文数字（够年限、点数显示用）
function cnSmall(n) {
  n = Math.floor(n);
  if (n === 0) return '零';
  const units = [['千', 1000], ['百', 100], ['十', 10]];
  let out = '', zero = false;
  for (const [u, base] of units) {
    const d = Math.floor(n / base) % 10;
    if (d) { if (zero) out += '零'; out += (d === 1 && u === '十' && !out ? '' : CN_DIGIT[d]) + u; zero = false; }
    else if (out) zero = true;
  }
  const last = n % 10;
  if (last) out += (zero ? '零' : '') + CN_DIGIT[last];
  return out;
}
function cnNumber(n) {
  n = Math.round(n);
  if (n < 10000) return cnSmall(n);
  const wan = Math.floor(n / 10000), rest = n % 10000;
  if (wan >= 10000) return cnNumber(Math.floor(wan / 10000)) + '亿' + (wan % 10000 ? cnSmall(wan % 10000) + '万' : '');
  return cnSmall(wan) + '万' + (rest ? (rest < 1000 ? '零' : '') + cnSmall(rest) : '');
}

// “3.2万”“十万年”“32000”“二十万” → 数字；认不出返回 null
const CN_VAL = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
function parseCnInt(s) {
  let total = 0, section = 0, num = 0, seen = false;
  for (const ch of s) {
    if (ch in CN_VAL) { num = CN_VAL[ch]; seen = true; }
    else if (ch === '十' || ch === '百' || ch === '千') {
      const m = ch === '十' ? 10 : ch === '百' ? 100 : 1000;
      section += (num || (ch === '十' ? 1 : 0)) * m; num = 0; seen = true;
    } else if (ch === '万' || ch === '亿') {
      const m = ch === '万' ? 1e4 : 1e8;
      total += (section + num) * m; section = 0; num = 0; seen = true;
    } else return null;
  }
  return seen ? total + section + num : null;
}
function parseAmount(v) {
  if (isNum(v)) return v;
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\s,，]/g, '').replace(/(?:字斗铠|年|级|点|字|%|％)$/u, '').replace(/^约/u, '');
  if (!s) return null;
  let m = s.match(/^(-?\d+(?:\.\d+)?)(万|亿)?$/u);
  if (m) return Number(m[1]) * (m[2] === '万' ? 1e4 : m[2] === '亿' ? 1e8 : 1);
  m = s.match(/^(-?\d+(?:\.\d+)?)万(\d+)$/u);
  if (m) return Number(m[1]) * 1e4 + Number(m[2]);
  return parseCnInt(s);
}

// ───────── 斗罗历日期 ─────────
// 日期键 = 年×10000 + 月×100 + 日；“前N年”为负年。只用来比先后。
function dateKey(text) {
  if (isNum(text)) return Math.trunc(text);
  if (typeof text !== 'string') return null;
  const s = text.replace(/\s/g, '').replace(/^斗罗历/u, '');
  const m = s.match(/^(前)?(\d{1,9})年(?:(\d{1,2})月(?:(\d{1,2})日)?)?/u);
  if (!m) return null;
  const y = (m[1] ? -1 : 1) * Number(m[2]), mo = m[3] ? Number(m[3]) : 1, d = m[4] ? Number(m[4]) : 1;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return y * 10000 + mo * 100 + d;
}
function splitKey(k) {
  const y = Math.floor(k / 10000), md = k - y * 10000;
  return [y, Math.floor(md / 100), md % 100];
}
const pad2 = (n) => String(n).padStart(2, '0');
function fmtKey(k) {
  const [y, m, d] = splitKey(k);
  return (y < 0 ? '前' + -y : String(y)) + '年' + pad2(m) + '月' + pad2(d) + '日';
}
const fmtDate = (k) => '斗罗历' + fmtKey(k);
const fmtRange = (a, b) => (a === b ? fmtDate(a) : fmtDate(a) + '至' + fmtKey(b));
// 日期键 ↔ 日序（按公历大小月、闰年算，只用来数天数：气运死劫倒计时、开局后 N 天的期限）
function dayNo(k) {
  const [y0, m, d] = splitKey(k);
  const y = y0 - (m <= 2 ? 1 : 0), era = Math.floor(y / 400), yoe = y - era * 400;
  const doy = Math.floor((153 * ((m + 9) % 12) + 2) / 5) + d - 1;
  return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
}
function keyOfDay(n) {
  const era = Math.floor(n / 146097), doe = n - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100)), mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1, m = mp < 10 ? mp + 3 : mp - 9;
  return (yoe + era * 400 + (m <= 2 ? 1 : 0)) * 10000 + m * 100 + d;
}
const addDays = (k, n) => keyOfDay(dayNo(k) + n);

const PARTS = Object.freeze(['斗1', '斗2', '神界', '英雄', '斗3', '斗4']);
const PART_START = Object.freeze({ 斗1: 26310101, 斗2: 126310101, 神界: 224450101, 英雄: 226461001, 斗3: 226310101, 斗4: 326310101 });
const NEXT_PART = Object.freeze({ 斗1: '斗2', 斗2: '神界', 神界: '斗3', 英雄: '斗4', 斗3: '斗4', 斗4: null });
// 日历默认部（凡间主线）：斗1 部起点之前也算斗1（前史）；与斗3同期的神界支线《唐门英雄传》由 wantsHeroTrack 粘性识别
function partOf(key) {
  if (!isNum(key)) return null;
  if (key >= PART_START.斗4) return '斗4';
  if (key >= PART_START.斗3) return '斗3';
  if (key >= PART_START.神界) return '神界';
  if (key >= PART_START.斗2) return '斗2';
  return '斗1';
}
const partNo = (p) => PARTS.indexOf(p);

/** 一部正篇的最后结束日（幕索引里没有这一部时为 null） */
function partEnd(index, part) {
  const b = ((index && index.部) || []).find((x) => x.名 === part);
  return b && b.正篇.length ? Math.max(...b.正篇.map((a) => a[2])) : null;
}
function explicitHeroTrack(index, hint) {
  if (!hint) return false;
  if (hint === '英雄') return true;
  if (!isObj(hint)) return false;
  if (hint.当前部 === '英雄') return true;
  if (typeof hint.幕 === 'string' && hint.幕) {
    const hb = ((index && index.部) || []).find((b) => b.名 === '英雄');
    if (hb) {
      if (hb.前史篇 && hint.幕.startsWith(hb.前史篇)) return true;
      if (hb.前史.some((a) => a[0] === hint.幕) || hb.正篇.some((a) => a[0] === hint.幕)) return true;
    }
  }
  return false;
}
function wantsHeroTrack(index, hint) {
  if (explicitHeroTrack(index, hint)) return true;
  return isObj(hint) && hint.当前部 === '神界' && hint.时层 === '神界';
}
function inHeroSpan(index, key, explicit) {
  const yxEnd = partEnd(index, '英雄');
  if (yxEnd == null) return false;
  if (explicit) return key <= yxEnd;
  const sjEnd = partEnd(index, '神界');
  const lo = sjEnd != null ? sjEnd : PART_START.神界;
  return key > lo && key <= yxEnd;
}
// 斗3《龙王传说前史篇》第 4–14 幕（16346–22625 年凡间历史）与《神界传说》时间重叠：
// 当玩家开局选斗3 或当前已在斗3 凡间线（未显式切入神界时层）且未越过斗3 正篇终局时，粘性保持归属“斗3”
function explicitDou3Track(index, hint) {
  if (!hint) return false;
  if (hint === '斗3') return true;
  if (!isObj(hint)) return false;
  if (hint.时层 === '神界') return false;
  if (hint.当前部 === '斗3') return true;
  if (typeof hint.幕 === 'string' && hint.幕) {
    const d3 = ((index && index.部) || []).find((b) => b.名 === '斗3');
    if (d3) {
      if (d3.前史篇 && hint.幕.startsWith(d3.前史篇)) return true;
      if (d3.前史.some((a) => a[0] === hint.幕) || d3.正篇.some((a) => a[0] === hint.幕)) return true;
    }
  }
  return false;
}
function inDou3MortalSpan(index, key) {
  const d3End = partEnd(index, '斗3');
  if (d3End == null) return false;
  const d2End = partEnd(index, '斗2');
  const lo = d2End != null ? d2End : PART_START.斗2;
  return key > lo && key <= d3End;
}
/** 剧情归哪一部管（= 当前部）：先按部起点落到日历上的部；过了这一部正篇的结尾，就归下一部（下一部的前史）。
 *  若明确在《唐门英雄传》支线（或从神界传说在神界时层延续下来），在英雄传尾声前都保持为“英雄”，之后并入“斗4”；
 *  若明确在《龙王传说》凡间线（含 16346–22625 年与神界传说重叠的凡间前史）且未入神界时层，在斗3 终局前保持为“斗3”。 */
function contentPart(index, key, hint) {
  if (!isNum(key)) return null;
  if (wantsHeroTrack(index, hint) && inHeroSpan(index, key, explicitHeroTrack(index, hint))) return '英雄';
  if (explicitDou3Track(index, hint) && inDou3MortalSpan(index, key)) return '斗3';
  const p = partOf(key);
  if (!p) return null;
  const end = partEnd(index, p);
  const next = NEXT_PART[p];
  return end != null && key > end && next ? next : p;
}

// ───────── 原作指导：按外界日期定位当前幕 ─────────
// 索引格式（build.py 生成）：{ 部: [{ 名, 前史篇, 前史: [[幕名, 起, 止, 事]], 正篇: [[幕名, 起, 止, 事]] }] }
// 事 = [[事件号, 起, 止, 标题]]
const EMPTY_LOC = Object.freeze({ 来源: '无', 篇: null, 幕: null, 下一幕: null, 指导名: null, 事件: [] });
const actPian = (name) => (name ? String(name).split('·')[0] : null);

function pickPrehistory(book, key) {
  const all = [];
  book.前史.forEach((act, i) => act[3].forEach(([no, a, b, title]) => all.push({ id: `第${i + 1}幕事件${no}`, a, b, title })));
  all.sort((x, y) => x.a - y.a || x.b - y.b);
  const ongoing = all.filter((e) => e.a <= key && key <= e.b);
  const past = all.filter((e) => e.b < key).sort((x, y) => x.b - y.b).slice(-2);
  const next = all.filter((e) => e.a > key).slice(0, Math.max(3, 6 - ongoing.length));
  const picked = [...past, ...ongoing.slice(-4), ...next];
  const seen = new Set();
  return picked.filter((e) => !seen.has(e.id) && seen.add(e.id)).sort((x, y) => x.a - y.a).map((e) => [e.id, e.a, e.b, e.title]);
}
function prehistoryLoc(book, key) {
  const first = book.正篇[0];
  return {
    来源: '前史篇', 篇: book.前史篇, 幕: null, 下一幕: first ? first[0] : null,
    指导名: book.前史篇 + '（按日期取）', 事件: pickPrehistory(book, key),
  };
}

/**
 * @param index  幕索引
 * @param key    外界日期键
 * @param prev   { 幕: 上一次的指导名, 事件: {id: {状态}} }，用于同一天开始的几幕依次推进
 * @param hint   可选：当前部名或 { 当前部, 幕, 时层 }，用于识别与斗3同期的《唐门英雄传》支线
 */
function locateAct(index, key, prev, hint, opts) {
  if (!index || !isNum(key)) return { ...EMPTY_LOC };
  const explicitHero = explicitHeroTrack(index, hint) || explicitHeroTrack(index, prev);
  const useHero = explicitHero || wantsHeroTrack(index, hint) || wantsHeroTrack(index, prev);
  const hintBlocksDou3 = hint === '神界' || hint === '英雄' || (isObj(hint) && (hint.时层 === '神界' || (hint.当前部 && hint.当前部 !== '斗3')));
  const useDou3 = !useHero && !hintBlocksDou3 && (explicitDou3Track(index, hint) || explicitDou3Track(index, prev)) && inDou3MortalSpan(index, key);
  const part = useHero && inHeroSpan(index, key, explicitHero) ? '英雄' : useDou3 ? '斗3' : partOf(key);
  const books = index.部 || [];
  const book = books.find((b) => b.名 === part);
  const heroBook = books.find((b) => b.名 === '英雄');
  const nextName = part === '神界' && useHero && heroBook && heroBook.正篇.length ? '英雄' : NEXT_PART[part];
  const nextBook = nextName ? books.find((b) => b.名 === nextName) : null;
  if (!book || !book.正篇.length) return { ...EMPTY_LOC };
  const acts = book.正篇;
  if (key < acts[0][1]) return prehistoryLoc(book, key);
  let last = 0;
  for (let lo = 0, hi = acts.length - 1; lo <= hi;) {
    const mid = (lo + hi) >> 1;
    if (acts[mid][1] <= key) { last = mid; lo = mid + 1; } else hi = mid - 1;
  }
  // 幕的时间跨度彼此重叠（长事件把“本幕时间”拉长）。推进规则：
  // 从上一轮所在的幕出发（没有就从“开始日 ≤ 外界日期的最后一幕”所在的同日组第一幕出发），
  // 这一幕已经整段过去，或它到期的事件都有了结果，才推进到下一幕；最远推进到开始日 ≤ 外界日期的最后一幕。
  // 批处理中（opts.lockAct）：整轮 <JSONPatch> 尚未执行完毕前锁在当前幕，防止第 1 条补丁提前跳幕导致后续同编号事件串台写入下一幕。
  let g0 = last;
  while (g0 > 0 && acts[g0 - 1][1] === acts[last][1]) g0 -= 1;
  const pi = prev && prev.幕 ? acts.findIndex((a) => a[0] === prev.幕) : -1;
  const lockAct = !!(opts && opts.lockAct && pi >= 0);
  let cur = lockAct ? pi : (pi >= 0 && pi <= last ? pi : g0);
  if (!lockAct) {
    while (cur < last) {
      const [, , end, evs] = acts[cur];
      if (key > end) { cur += 1; continue; }
      const st = cur === pi ? (prev && prev.事件) || {} : {};
      const due = evs.filter((e) => e[1] <= key);
      if (due.every(([no]) => st['事件' + no] && st['事件' + no].状态 && st['事件' + no].状态 !== '未发生')) cur += 1;
      else break;
    }
  }
  if (!lockAct && cur === last) {
    const lastEnd = Math.max(...acts.map((a) => a[2]));
    if (last === acts.length - 1 && key > lastEnd) {
      // 两部之间：用下一部的前史篇
      return nextBook && nextBook.正篇.length ? prehistoryLoc(nextBook, key) : { ...EMPTY_LOC };
    }
    if (key > acts[last][2] && last + 1 < acts.length && key < acts[last + 1][1]) {
      return { 来源: '幕间', 篇: actPian(acts[last + 1][0]), 幕: null, 下一幕: acts[last + 1][0], 指导名: null, 事件: [] };
    }
  }
  const act = acts[cur];
  return {
    来源: '当前幕', 篇: actPian(act[0]), 幕: act[0], 下一幕: acts[cur + 1] ? acts[cur + 1][0] : (nextBook && nextBook.正篇[0] ? nextBook.正篇[0][0] : null),
    指导名: act[0], 事件: act[3].map(([no, a, b, title]) => ['事件' + no, a, b, title]),
  };
}

// 篇级时间表（外界日期未设定时给 AI 定日期用）
function pianTable(index) {
  const rows = [];
  for (const book of (index && index.部) || []) {
    const by = new Map();
    for (const [name, a] of book.正篇) {
      const p = actPian(name);
      if (!by.has(p)) by.set(p, { 篇: p, 起: a, 幕数: 0 });
      by.get(p).幕数 += 1;
    }
    rows.push(...[...by.values()].map((r) => ({ 部: book.名, ...r })));
  }
  return rows;
}

// ───────── 力量辅助（3.0.0 综合战力与对抗骰详见 共用/战力.js，ADR 0016）─────────
const GOD_LEVEL = Object.freeze({ 神官: 99, 三级神: 100, 二级神: 110, 一级神: 120, 准神王: 135, 神王: 150 });
const BEAST_POINTS = [[10, 10], [100, 24], [1e3, 44], [1e4, 70], [5e4, 86], [1e5, 95], [1e6, 109]];
const FIERCE_POINTS = [[2e5, 98], [3e5, 100], [4e5, 101], [5e5, 103], [7e5, 105], [8e5, 108], [9e5, 108], [9.9e5, 109], [1e6, 109]];
const NON_COMBAT_BEAST = /天梦冰蚕|非战斗魂兽|不擅战斗|无战斗力|无攻击力/u;
function isNonCombatBeast(p) {
  if (!p) return false;
  const text = [p.姓名, p.种族, p.身份, p.说明].filter(Boolean).join(' ');
  return NON_COMBAT_BEAST.test(text);
}
function logInterp(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    if (x <= x1) return y0 + (Math.log10(x) - Math.log10(x0)) / (Math.log10(x1) - Math.log10(x0)) * (y1 - y0);
  }
  return points[points.length - 1][1];
}
function linInterp(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    if (x <= x1) return y0 + (x - x0) / (x1 - x0) * (y1 - y0);
  }
  return points[points.length - 1][1];
}
// 魂兽修为年限 → 魂力池容量参考阶（供 maxSoulPower 派生蓝条上限用）
function beastLevel(years, fierce) {
  if (!isNum(years) || years <= 0) return 0;
  if (years >= 1e6) return 109;
  if (fierce || years >= 2e5) return Math.round(logInterp(FIERCE_POINTS, Math.max(years, 2e5)));
  if (years < 10) return Math.max(1, Math.round(years));
  return Math.round(logInterp(BEAST_POINTS, years));
}
function activeSoul(p) {
  const list = entriesOf(p && p.武魂).filter(([, w]) => w && w.形态 !== '血脉');
  const on = list.find(([, w]) => w.使用中);
  return on ? on[1] : list[0] ? list[0][1] : null;
}
const hasSeat = (p) => !!(p && p.神途 && p.神途.神位);
const isTrueGod = (p) => hasSeat(p) || !!(p && p.神阶 && GOD_LEVEL[p.神阶] >= 100);
const PEAK_TIERS = Object.freeze(['准半神', '半神', '准神']);
// 极限阶位的显示：斗3（及神界、英雄）用原名；斗4 准神叫半步神级、另两层不另标；斗1、斗2 不出现这三个词
function peakLabel(tier, part) {
  if (!PEAK_TIERS.includes(tier)) return null;
  if (part === '斗1' || part === '斗2') return null;
  if (part === '斗4') return tier === '准神' ? '半步神级' : null;
  return tier;
}

// ───────── 称号、下一道坎、精神力境界 ─────────
const TITLES = ['魂士', '魂师', '大魂师', '魂尊', '魂宗', '魂王', '魂帝', '魂圣', '魂斗罗', '封号斗罗'];
function beastTitle(years, fierce) {
  if (!isNum(years)) return '魂兽';
  if (years >= 1e6) return '百万年魂兽';
  if (fierce) return '凶兽';
  if (years >= 1e5) return '十万年魂兽';
  if (years >= 1e4) return '万年魂兽';
  if (years >= 1e3) return '千年魂兽';
  if (years >= 100) return '百年魂兽';
  return '十年魂兽';
}
function titleOf(p, part) {
  const seat = p.神途 && p.神途.神位;
  if (seat && seat.神阶) return seat.神阶;
  if (p.神阶 && GOD_LEVEL[p.神阶]) return p.神阶;
  const L = p.魂力等级;
  if (!isNum(L)) return p.出身 === '魂兽' || isNum(p.修为年限) ? beastTitle(p.修为年限, p.凶兽) : '';
  if (L >= 100 && part === '斗4') return L >= 120 ? '超神' : L >= 110 ? '真神' : '神级';
  if (L >= 99) return part === '斗1' ? '绝世斗罗' : '极限斗罗';
  if (L >= 95) return part === '斗1' ? '巅峰斗罗' : '超级斗罗';
  // 卡在整十级时，已经拿到下一个魂环就算进了下一档（30 级三环＝魂尊）
  const idx = Math.max(Math.ceil(L / 10) - 1, Math.min(ringCount(p), Math.floor(L / 10)));
  return TITLES[clampN(idx, 0, 9)];
}
const RING_ORD = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
function ringCount(p) {
  let n = 0;
  for (const [, w] of entriesOf(p.武魂)) {
    if (!w || w.形态 === '血脉') continue;
    n = Math.max(n, (w.魂环 || []).filter((r) => r && !r.神级).length);
  }
  return n;
}
// 魂核（§27.5）：第一颗斗1、斗2、神界、英雄 90 级，斗3、斗4 70 级；99 级要第二颗。凝成、开裂、受损、封印都算有；只提醒，不拦升级
const CORE_HELD = Object.freeze(['凝成', '开裂', '受损', '封印']);
const coreGate = (part) => (part === '斗3' || part === '斗4' ? 70 : 90);
const coresHeld = (p) => (Array.isArray(p && p.魂核) ? p.魂核.filter((c) => c && CORE_HELD.includes(c.阶段)).length : 0);
const coresNeeded = (level, part) => (!isNum(level) ? 0 : level >= 99 ? 2 : level >= coreGate(part) ? 1 : 0);
function nextHurdle(p, part, isHero) {
  const res = ringHurdle(p, part, isHero);
  const L = p.魂力等级;
  if (!res || !isNum(L) || (p.神途 && p.神途.神位) || (p.神阶 && GOD_LEVEL[p.神阶]) || L > 99) return res;
  // NPC 没记过魂核时当资料不全，不提醒（同魂环）
  if (!isHero && !(Array.isArray(p.魂核) && p.魂核.length)) return res;
  const held = coresHeld(p), nowNeed = coresNeeded(L, part);
  const ord = (n) => RING_ORD[n] || n;
  // 魂核的话插在“；再往上需……”前面
  const put = (txt) => ({ ...res, 说明: res.说明.includes('；再往上') ? res.说明.replace('；再往上', txt + '；再往上') : res.说明 + txt });
  if (nowNeed > held) {
    const why = held === 0 ? `${coreGate(part)} 级起要有魂核` : '99 级要第二魂核';
    return put(`；缺第${ord(held + 1)}魂核（${why}，现有 ${held} 颗；不拦升级）`);
  }
  const T = res.等级;
  if (isNum(T) && T <= 99 && coresNeeded(T, part) > held) return put(`，并凝第${ord(held + 1)}魂核`);
  return res;
}
function ringHurdle(p, part, isHero) {
  const L = p.魂力等级;
  const peak = part === '斗1' ? '绝世斗罗' : '极限斗罗';
  const seat = p.神途 && p.神途.神位;
  if (!isNum(L)) {
    const y = p.修为年限;
    if (!isNum(y)) return null;
    if (y < 1e5) return { 等级: null, 说明: `十万年天劫 · 尚余${cnNumber(1e5 - y)}年` };
    if (y < 1e6) return { 等级: null, 说明: p.凶兽 ? '下一次天劫 · 迈向百万年' : '十万年天劫已至 · 渡过即为凶兽' };
    return { 等级: null, 说明: '百万年 · 近神' };
  }
  if (seat && part !== '斗4') return { 等级: null, 说明: '已成神 · 神阶晋升随剧情' };
  if (part === '斗4') {
    if (L >= 120) return { 等级: 150, 说明: '神王（推定 150 级以上）' };
    if (L >= 110) return { 等级: 120, 说明: '120 级 · 超神' };
    if (L >= 100) return { 等级: 110, 说明: '110 级 · 真神' };
    if (L >= 99) return { 等级: 100, 说明: '100 级 · 神级（第十阶）' };
  } else if (L >= 99) return { 等级: null, 说明: `99 级 · ${peak}；再往上需继承神位` };
  if (L >= 90) return { 等级: 99, 说明: part === '斗4' ? `99 级 · ${peak}` : `99 级 · ${peak}；再往上需神位` };
  const rings = ringCount(p);
  // 等级已经越过了魂环数撑得住的瓶颈（不硬压，只提醒）。NPC 一个魂环都没记时当资料不全，不提醒。
  const owed = Math.min(9, Math.ceil(L / 10) - 1);
  if (rings < owed && (isHero || rings > 0)) {
    return { 等级: (rings + 1) * 10, 说明: `${L} 级应有 ${owed} 个魂环，现记 ${rings} 个 · 缺第${RING_ORD[rings + 1] || rings + 1}魂环` };
  }
  let T = Math.max(10, Math.ceil(L / 10) * 10);
  while (rings >= T / 10 && T < 90) T += 10;
  const need = T / 10;
  return { 等级: T, 说明: `${T} 级瓶颈 · 需第${RING_ORD[need] || need}魂环` };
}
const SPIRIT_REALMS = ['灵元境', '灵通境', '灵海境', '灵渊境', '灵域境', '神元境'];
function spiritRealm(points, part) {
  if (!isNum(points)) return null;
  const cut = part === '斗4' ? [50, 500, 5000, 20000, 50000] : [100, 500, 5000, 20000, 50000];
  let i = 0;
  while (i < cut.length && points >= cut[i]) i += 1;
  return SPIRIT_REALMS[i];
}

// ───────── 魂环颜色 ─────────
function ringColor(r) {
  if (r.神级) return '神金';
  if (r.凶兽) return '橙金';
  const y = r.年限;
  if (!isNum(y)) return '特殊'; // 血脉魂环等不按年限计的，显示看特殊色
  if (y >= 1e6) return '金';
  if (y >= 1e5) return '红';
  if (y >= 1e4) return '黑';
  if (y >= 1e3) return '紫';
  if (y >= 100) return '黄';
  return '白';
}
const goldLines = (r, color) => (color === '红' && isNum(r.年限) ? Math.floor(r.年限 / 1e5) : 0);

// ───────── 好感 ─────────
const AFFECTION_STAGES = Object.freeze([
  [-151, '不共戴天'], [-101, '仇视'], [-51, '敌意'], [-21, '戒备'], [20, '陌路'],
  [50, '友善'], [100, '信任'], [150, '亲近'], [Infinity, '生死之交'],
]);
function affectionStage(v) {
  if (!isNum(v)) return '陌路';
  if (v <= -151) return '不共戴天';
  for (const [hi, name] of AFFECTION_STAGES.slice(1)) if (v <= hi) return name;
  return '生死之交';
}

// ───────── 时层 ─────────
const LAYERS = Object.freeze(['实际历史', '神界', '小世界', '幻境', '虚拟世界']);
const DAMAGE_MODE = Object.freeze({ 实际历史: '真实', 神界: '真实', 小世界: '真实', 幻境: '只扣精神', 虚拟世界: '投影气血' });

// ───────── 真实魂力容量池（ADR 0007）─────────
const SOUL_POOL_PTS = Object.freeze([
  [0, 20], [10, 100], [20, 240], [30, 500], [40, 1000], [50, 2000], [60, 4000],
  [70, 8000], [80, 15000], [90, 30000], [95, 50000], [99, 80000],
  [100, 150000], [108, 280000], [110, 350000], [120, 800000], [135, 1500000], [150, 2500000], [160, 3500000],
]);
function nicePool(n) {
  const v = Math.max(20, n);
  const step = v < 200 ? 5 : v < 2000 ? 10 : v < 20000 ? 100 : v < 200000 ? 1000 : 5000;
  return Math.round(v / step) * step;
}
function maxSoulPower(p, part) {
  let lv = 0;
  if (p && isNum(p.魂力等级)) lv = p.魂力等级;
  else if (p && isNum(p.修为年限)) lv = isNonCombatBeast(p) && p.修为年限 >= 1e5 ? 100 : beastLevel(p.修为年限, p.凶兽);
  const seat = p && p.神途 && p.神途.神位;
  if (seat && part !== '斗4' && GOD_LEVEL[seat.神阶]) lv = Math.max(lv, GOD_LEVEL[seat.神阶]);
  if (!seat && p && part !== '斗4' && GOD_LEVEL[p.神阶]) lv = Math.max(lv, GOD_LEVEL[p.神阶]);
  return nicePool(linInterp(SOUL_POOL_PTS, Math.max(0, lv)));
}

// ───────── 明文三币钱包与币种校验（ADR 0007）─────────
const SOUL_COIN_UNIT = Object.freeze({
  金魂币: 100, 金币: 100, 金: 100,
  银魂币: 10, 银币: 10, 银: 10,
  铜魂币: 1, 铜币: 1, 铜: 1, 魂币: 1, 铜魂币总计: 1,
});
const PART_CURRENCIES = Object.freeze({
  斗3: new Set(['联邦币', '星罗币', '斗灵币']),
  斗4: new Set(['联邦币', '斗罗币', '龙马币']),
  神界: new Set(),
  英雄: new Set(),
});
function parseSoulCoinValue(val, defaultCopper = 100) {
  if (isNum(val)) return val * defaultCopper;
  if (typeof val !== 'string') return null;
  const s = val.replace(/[\s,，]/g, '').replace(/^约/u, '');
  if (!s) return null;
  const segRe = /(-?\d+(?:\.\d+)?(?:万|亿)?|[零〇一二两三四五六七八九十百千万亿]+)(?:枚|个)?(金魂币|银魂币|铜魂币|金币|银币|铜币|金|银|铜)/gu;
  let sum = 0, matched = '', m;
  while ((m = segRe.exec(s)) !== null) {
    const n = parseAmount(m[1]);
    if (n == null) return null;
    const u = m[2].startsWith('金') ? 100 : m[2].startsWith('银') ? 10 : 1;
    sum += n * u;
    matched += m[0];
  }
  if (matched && s.replace(segRe, '') === '') return sum;
  const plain = s.replace(/(?:枚|个)?(?:魂币|币)$/u, '');
  const n = parseAmount(plain);
  return n == null ? null : n * defaultCopper;
}
function splitCopper(totalCopper) {
  const c = Math.max(0, Math.round(totalCopper || 0));
  return { 金魂币: Math.floor(c / 100), 银魂币: Math.floor((c % 100) / 10), 铜魂币: c % 10 };
}
function parseModernCoinValue(val) {
  if (isNum(val)) return val;
  if (typeof val !== 'string') return null;
  const s = val.replace(/[\s,，]/g, '').replace(/^约/u, '').replace(/(?:联邦币|星罗币|斗灵币|斗罗币|龙马币|币|元)$/u, '');
  return parseAmount(s);
}
function normalizeWallet(raw, part) {
  if (!isObj(raw)) return {};
  const keys = Object.keys(raw);
  if (!keys.length) return {};
  const hasSoulCoin = keys.some((k) => Object.prototype.hasOwnProperty.call(SOUL_COIN_UNIT, k));
  if (part === '斗1' || part === '斗2' || (!part && hasSoulCoin)) {
    let copper = 0, seen = false;
    for (const [k, v] of Object.entries(raw)) {
      const unit = SOUL_COIN_UNIT[String(k).trim()];
      if (!unit) continue;
      const c = parseSoulCoinValue(v, unit);
      if (c != null) { copper += c; seen = true; }
    }
    return seen ? splitCopper(copper) : { 金魂币: 0, 银魂币: 0, 铜魂币: 0 };
  }
  if (part && Object.prototype.hasOwnProperty.call(PART_CURRENCIES, part)) {
    const allow = PART_CURRENCIES[part];
    if (!allow.size) return {};
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      const key = String(k).trim();
      if (!allow.has(key)) continue;
      const n = parseModernCoinValue(v);
      if (n != null) out[key] = Math.max(0, Math.round(n));
    }
    return out;
  }
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    const n = parseModernCoinValue(v);
    if (n != null) out[String(k).trim()] = Math.max(0, Math.round(n));
  }
  return out;
}
/** 从玩家开场想法/背景文字中识别显式初始钱数（如“一开始只有1000铜魂币”“身无分文”“500联邦币”）；未提及时返回 null */
function parseWalletHint(text, part) {
  const s = String(text || '');
  if (!s.trim()) return null;
  if (/身无分文|分文皆无|一文不名|分文未带|兜比脸干净/u.test(s)) {
    if (part === '斗1' || part === '斗2') return { 金魂币: 0, 银魂币: 0, 铜魂币: 0 };
    if (part === '斗3' || part === '斗4') return { 联邦币: 0 };
    return {};
  }
  if (part === '斗1' || part === '斗2') {
    const re = /(\d+(?:\.\d+)?(?:万|亿)?|[零〇一二两三四五六七八九十百千万亿]+)\s*(?:枚|个)?\s*(金魂币|银魂币|铜魂币|金币|银币|铜币)/gu;
    let copper = 0, hit = false, m;
    while ((m = re.exec(s)) !== null) {
      const n = parseAmount(m[1]);
      if (n == null) continue;
      const u = m[2].startsWith('金') ? 100 : m[2].startsWith('银') ? 10 : 1;
      copper += n * u;
      hit = true;
    }
    return hit ? splitCopper(copper) : null;
  }
  if (part === '斗3' || part === '斗4') {
    const re = /(\d+(?:\.\d+)?(?:万|亿)?|[零〇一二两三四五六七八九十百千万亿]+)\s*(联邦币|星罗币|斗灵币|斗罗币|龙马币)/gu;
    const out = {};
    let hit = false, m;
    const allow = PART_CURRENCIES[part];
    while ((m = re.exec(s)) !== null) {
      if (!allow.has(m[2])) continue;
      const n = parseAmount(m[1]);
      if (n == null) continue;
      out[m[2]] = (out[m[2]] || 0) + Math.max(0, Math.round(n));
      hit = true;
    }
    return hit ? out : null;
  }
  return null;
}

/* 斗罗变量 · 3.1.0 全维度综合战力与真战斗 2d10 对抗骰引擎（纯函数，不碰 DOM / z / 宿主）
 * 依赖（同一作用域）：共用/规则.js；宗门血脉加载后可读 bloodTier / bloodLine / BLOOD_TIERS。
 * 设计依据：ADR 0016、ADR 0018（全维度乘算战力、五槽同源统合血脉、凡神平滑收敛与纯交战 2d10 对抗骰参考）。
 */

// ───────── 1. 基准修为战力标尺与双向折算 ─────────
// 裸装 + 同级标准最佳配环下的修为基准锚点（对数线性插值，严格单调递增）
const BASE_POWER_PTS = Object.freeze([
  [0, 8], [1, 15], [10, 100], [20, 300], [30, 1000], [40, 3200],
  [50, 10000], [60, 32000], [70, 120000], [80, 400000], [89, 1100000],
  [90, 1500000], [91, 2200000], [92, 3300000], [93, 5000000], [94, 7500000],
  [95, 16000000], [96, 24000000], [97, 36000000], [98, 55000000], [99, 90000000],
  [100, 800000000], [110, 3000000000], [120, 12000000000], [135, 50000000000],
  [150, 200000000000], [160, 500000000000],
]);

// 99 级极限斗罗三阶基准（准半神 9,000万 / 半神 1.5亿 / 准神 2.6亿；神元境再拔高 18%）
const PEAK_BASE_POWER = Object.freeze({ 准半神: 90000000, 半神: 150000000, 准神: 260000000 });

// 神位神阶基准（斗1–斗3 及神界/英雄；斗4 100+ 级与神阶取高）
const GOD_BASE_POWER = Object.freeze({
  神官: 90000000,
  三级神: 800000000,
  二级神: 3000000000,
  一级神: 12000000000,
  准神王: 50000000000,
  神王: 200000000000,
});

// 魂兽与凶兽修为年限基准（已内含该年限魂兽常规体魄与本族基础血脉；帝天 80 万年常态约 3.8 亿）
const BEAST_POWER_PTS = Object.freeze([
  [1, 15], [10, 100], [100, 250], [1000, 4500], [10000, 120000],
  [50000, 650000], [99999, 9500000], [100000, 18000000], [199999, 48000000],
]);
const FIERCE_POWER_PTS = Object.freeze([
  [200000, 65000000], [300000, 100000000], [400000, 135000000],
  [500000, 190000000], [700000, 280000000], [800000, 380000000],
  [900000, 430000000], [990000, 480000000], [1000000, 520000000],
]);

// 对数空间的线性插值（y 取对数，保证指数曲线平滑）
function expInterp(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    if (x <= x1) {
      const t = x1 === x0 ? 0 : (x - x0) / (x1 - x0);
      return Math.exp(Math.log(y0) + t * (Math.log(y1) - Math.log(y0)));
    }
  }
  const [x0, y0] = points[points.length - 2], [x1, y1] = points[points.length - 1];
  const slope = (Math.log(y1) - Math.log(y0)) / Math.max(1, x1 - x0);
  return Math.exp(Math.log(y1) + Math.min(30, x - x1) * slope);
}

// x 与 y 均取对数插值（用于魂兽年限）
function logLogInterp(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    if (x <= x1) {
      const t = (Math.log10(Math.max(1, x)) - Math.log10(Math.max(1, x0))) / Math.max(1e-9, Math.log10(x1) - Math.log10(x0));
      return Math.exp(Math.log(y0) + t * (Math.log(y1) - Math.log(y0)));
    }
  }
  return points[points.length - 1][1];
}

/** 任意修为参考等级（0–160）对应的标准基准战力 */
function basePowerAtLv(lv) {
  if (!isNum(lv) || lv <= 0) return 8;
  return Math.round(expInterp(BASE_POWER_PTS, clampN(lv, 0, 165)));
}

/** 由战力数值反推连续参考阶数（0–160，保留 1 位小数；供折算境界、宗门实力与旧成就条件无损映射） */
function realmLvOfPower(power) {
  const p = isNum(power) ? Math.max(8, power) : 8;
  if (p <= BASE_POWER_PTS[0][1]) return 0;
  for (let i = 1; i < BASE_POWER_PTS.length; i += 1) {
    const [x0, y0] = BASE_POWER_PTS[i - 1], [x1, y1] = BASE_POWER_PTS[i];
    if (p <= y1) {
      // 99 级（9000万）与 100 级神级（8亿）之间是准神/高阶凶兽战力带（映射为 99.0–99.9，满 8 亿才算破百入神级）
      if (x0 === 99 && x1 === 100) {
        if (p < y1) {
          const r = (Math.log(p) - Math.log(y0)) / (Math.log(y1) - Math.log(y0));
          return Math.round((99 + r * 0.9) * 10) / 10;
        }
        return 100;
      }
      const t = (Math.log(p) - Math.log(y0)) / Math.max(1e-9, Math.log(y1) - Math.log(y0));
      return Math.round((x0 + t * (x1 - x0)) * 10) / 10;
    }
  }
  return 160;
}

/** 战力大数字可读化：850 / 3,200 / 12.5万 / 1,850万 / 3.80亿 / 2,000亿 */
function fmtPower(n) {
  if (!isNum(n) || n <= 0) return '0';
  const v = Math.round(n);
  if (v < 10000) return v.toLocaleString('en-US');
  if (v < 100000000) {
    const w = v / 10000;
    const s = w >= 100 ? Math.round(w).toLocaleString('en-US') : w >= 10 ? w.toFixed(1).replace(/\.0$/, '') : w.toFixed(2).replace(/\.?0+$/, '');
    return s + '万';
  }
  const y = v / 100000000;
  if (y >= 10000) {
    const wy = y / 10000;
    return (wy >= 100 ? Math.round(wy).toLocaleString('en-US') : wy.toFixed(1).replace(/\.0$/, '')) + '万亿';
  }
  const s = y >= 100 ? Math.round(y).toLocaleString('en-US') : y >= 10 ? y.toFixed(1).replace(/\.0$/, '') : y.toFixed(2).replace(/0$/, '').replace(/\.$/, '');
  return s + '亿';
}

/** 战力数值 → 直观折算境界评语（只读辅助显示，不参与判定） */
function realmTextOfPower(power, part) {
  if (!isNum(power) || power <= 0) return '凡俗未入流';
  const p1 = part === '斗1';
  if (power >= 150000000000) return '神王境战力';
  if (power >= 40000000000) return part === '斗4' ? '约当准神王（135级+）' : '半步神王战力';
  if (power >= 9500000000) return part === '斗4' ? '约当超神级（120级+）' : '约当一级神祇';
  if (power >= 2400000000) return part === '斗4' ? '约当真神级（110级+）' : '约当二级神祇';
  if (power >= 720000000) return part === '斗4' ? '约当神级（100级+）' : '约当三级神祇';
  if (power >= 450000000) return '半步真神极境';
  if (power >= 230000000) return part === '斗4' ? '约当半步神级' : '约当99级准神';
  if (power >= 135000000) return p1 ? '约当99级绝世斗罗高段' : '约当99级半神';
  if (power >= 80000000) return p1 ? '约当99级绝世斗罗' : '约当99级极限斗罗';
  const lv = Math.max(1, Math.min(98, Math.round(realmLvOfPower(power))));
  if (lv >= 95) return `约当 ${lv} 级${p1 ? '巅峰斗罗' : '超级斗罗'}`;
  if (lv >= 91) return `约当 ${lv} 级封号斗罗`;
  if (lv === 90) return '约当 90 级准封号';
  const idx = clampN(Math.ceil(lv / 10) - 1, 0, 8);
  const titles = ['魂士', '魂师', '大魂师', '魂尊', '魂宗', '魂王', '魂帝', '魂圣', '魂斗罗'];
  return `约当 ${lv} 级${titles[idx]}`;
}

/** 魂兽修为年限 → 基准战力 */
function beastBasePower(years, fierce) {
  if (!isNum(years) || years <= 0) return 10;
  if (years >= 1000000) return Math.round(520000000 * Math.pow(years / 1000000, 0.6));
  if (fierce || years >= 200000) return Math.round(logLogInterp(FIERCE_POWER_PTS, Math.max(years, 200000)));
  return Math.round(logLogInterp(BEAST_POWER_PTS, years));
}

// ───────── 2. 三大乘区全维度战力拆解与凡神平滑收敛 ─────────
// 温和递减压缩：防止极端叠加失控，同时保留高配神脉断层优势
function softGain(x, knee = 0.8, tail = 0.45) {
  if (!isNum(x) || x <= 0) return x || 0;
  return x <= knee ? x : knee + (x - knee) * tail;
}

// 凡神平滑收敛：凡间中低阶（≤75级）神脉与越限魂环全额释放跨大阶潜力；高阶凡俗至百级神阶后基准已内含神躯与神环质变，超额配置增幅平滑收窄防破神王线
function divineScale(lv) {
  if (!isNum(lv) || lv <= 75) return 1.0;
  if (lv <= 95) return 1.0 - 0.35 * ((lv - 75) / 20);
  if (lv <= 100) return 0.65 - 0.41 * ((lv - 95) / 5);
  if (lv <= 120) return 0.24 - 0.08 * ((lv - 100) / 20);
  return 0.14;
}

const SOUL_QUALITY_GAIN = Object.freeze({
  废: -0.30, 普通: 0, 优秀: 0.12, 顶级: 0.30, 神级: 0.80, 超神级: 1.65,
});
// 双生/三生次强非血脉武魂品质阶梯（ADR 0020）：消除“顶级+超神”与“废+超神”同分断层
const SUB_SOUL_QUALITY_BONUS = Object.freeze({
  废: 0, 普通: 0, 优秀: 0.04, 顶级: 0.08, 神级: 0.15, 超神级: 0.22,
});
// 极致属性本源乘区（ADR 0020）：非战斗生活类折半、多极致强递减封顶、按最高武魂品质本源重叠折算
const NON_COMBAT_ULT_ATTR_RE = /^(?:食|食物|炼丹|炼器|知识|厨艺|烹饪|锻造|医药|医术|农耕|种植|书画|经商|理财|鉴定|制符|生活|杂艺|工艺|织造|垂钓)$/u;
const ULT_QUALITY_FACTOR = Object.freeze({
  废: 1.0, 普通: 1.0, 优秀: 1.0, 顶级: 1.0, 神级: 0.60, 超神级: 0.40,
});
const ULT_ATTR_BASE_GAIN = 0.20;
const ULT_ATTR_CAP_MULT = 1.65;

function normalizeAttrName(raw) {
  return String(raw || '').trim().replace(/^极致(?:之)?/u, '').trim();
}

function collectUltimateAttrs(p) {
  const seen = new Map();
  for (const [, w] of entriesOf(p && p.武魂)) {
    for (const a of (w && w.属性) || []) {
      if (!a || !a.极致 || !a.名称) continue;
      const name = normalizeAttrName(a.名称);
      if (!name || seen.has(name)) continue;
      const weight = NON_COMBAT_ULT_ATTR_RE.test(name) ? 0.5 : 1.0;
      seen.set(name, { name, weight });
    }
  }
  return [...seen.values()].sort((a, b) => b.weight - a.weight);
}

function calcUltimateAttrGain(p, bestQuality, lvScale) {
  const list = collectUltimateAttrs(p);
  if (!list.length) return { gain: 0, names: [] };
  let weighted = 0;
  for (let i = 0; i < list.length; i += 1) {
    const decay = i === 0 ? 1.0 : i === 1 ? 0.45 : 0.15;
    weighted += list[i].weight * decay;
  }
  const qFactor = ULT_QUALITY_FACTOR[bestQuality] ?? 1.0;
  const gain = Math.min(ULT_ATTR_CAP_MULT, weighted) * ULT_ATTR_BASE_GAIN * qFactor * lvScale;
  return { gain, names: list.map((x) => x.name) };
}
const BLOOD_TIER_GAIN = Object.freeze({
  凡血: 0.06, 灵血: 0.14, 真灵: 0.35, 帝皇: 1.05, 至尊: 3.10, 太初: 5.20,
});
// 血脉气血魂环阶梯威能（如金龙王十八封每两封一环：前4环各+12%，5-7环各+20%，8-9环各+28%）
function calcBloodRingGain(count) {
  let g = 0;
  const n = clampN(Math.round(count || 0), 0, 10);
  for (let i = 1; i <= n; i += 1) g += i <= 4 ? 0.12 : i <= 7 ? 0.20 : 0.28;
  return Math.min(2.0, g);
}
// 魂兽本体基准已含自身年限对应的常规血脉，仅超出年限预期的上位血脉计额外本源增幅
function beastExpectedBloodGain(years, fierce) {
  if (!isNum(years) || years <= 0) return 0;
  if (years >= 700000) return 0.55;
  if (fierce || years >= 200000) return 0.35;
  if (years >= 100000) return 0.22;
  if (years >= 10000) return 0.10;
  return 0.05;
}

const LUCK_COMBAT_RE = /战力|交战|对敌|杀伐|破防|攻伐|强攻|暴击|锋芒|霸体|不败|越阶|越级|死战|血战|神威|剑意|枪意|拳意|锤意|无敌|护体|减伤|压制对手/u;
const LUCK_COMBAT_TIER = Object.freeze({ 白: 0.03, 黄: 0.06, 紫: 0.10, 红: 0.16, 金: 0.25, 彩: 0.38, 厄: -0.08, 绝: -0.12 });

// 标准最佳配环各环参考年限（两黄两紫五黑）
const STD_RING_YEARS = Object.freeze([400, 700, 1500, 4500, 10000, 20000, 40000, 65000, 90000]);
const BONE_SLOT_WEIGHT = Object.freeze({ 躯干: 1.5, 外附: 1.35, 头: 1.3, 右臂: 1.1, 左臂: 1.0, 左腿: 0.9, 右腿: 0.9 });
const CORE_FORM_GAIN = Object.freeze({ 魂核: 0.12, 精神魂核: 0.14, 同位共振: 0.18, 阴阳互补: 0.24, 龙核: 0.26, 三魂核: 0.30 });
const SELF_SKILL_GAIN = Object.freeze({ 初成: 0.04, 小成: 0.08, 大成: 0.14, 圆满: 0.22 });

// 斗铠 1–6 字穿戴乘数（在宿主修为阶数上平滑衰减：低阶跨大阶，高阶稳步增幅且不虚胖）
const ARMOR_MUL_PTS = Object.freeze({
  1: [[10, 2.20], [50, 1.85], [70, 1.45], [80, 1.28], [90, 1.15], [99, 1.05], [120, 1.02]],
  2: [[10, 3.20], [60, 2.40], [70, 1.85], [80, 1.52], [90, 1.28], [95, 1.15], [99, 1.08], [120, 1.03]],
  3: [[10, 4.50], [60, 3.40], [70, 2.50], [80, 1.90], [90, 1.52], [95, 1.32], [99, 1.18], [120, 1.06]],
  4: [[10, 6.50], [70, 4.50], [80, 3.20], [90, 2.45], [95, 2.15], [99, 1.95], [100, 1.55], [110, 1.32], [120, 1.18], [150, 1.08]],
  5: [[70, 5.50], [90, 3.10], [99, 2.40], [100, 1.95], [110, 1.62], [120, 1.38], [135, 1.22], [150, 1.12]],
  6: [[70, 7.00], [90, 3.80], [99, 2.95], [100, 2.45], [110, 2.05], [120, 1.75], [135, 1.48], [150, 1.25]],
});

const MECH_POWER_FLOOR = Object.freeze({ 白: 300, 黄: 3500, 紫: 25000, 黑: 250000, 红: 2500000 });
const ARTIFACT_SUPER_RE = /龙神枪|龙神战甲|升龙柱|海神三叉戟|三叉戟|修罗剑|修罗魔剑|修罗血剑|黄金龙枪|白银龙枪|银龙枪|天圣裂渊戟|龙神核心|龙神之心|永恒之眼|三界审判之剑|混沌之剑|恨地无环|审判天平|超神器/u;
const ARTIFACT_HALF_RE = /半神器|伪神器|神器雏形|残片|仿品/u;
const ARTIFACT_GAIN = Object.freeze({ 半神器: 0.25, 神器: 0.75, 超神器: 1.85 });

const FUSION_SUPER_RE = /龙神变|九彩神龙|双神龙变|神王融合/u;
const FUSION_GOD_RE = /双神共存|复活之光|璀璨中的凋零|黄金之路|极冻中的炽烈|天帝之锤|紫金蝶龙变|冰霜中的独舞|女神蝶/u;
const FUSION_TOP_RE = /幽冥白虎|妖魅|冰雪飘零|黄金圣龙|天罗地网/u;
const FUSION_TIER_MUL = Object.freeze({ 普通: 1.8, 顶级: 2.8, 神级: 4.5, 超神级: 8.0 });

// 一次性杀器：定装魂导炮弹（1–12级）单发威能峰值 & 绝世唐门暗器表
const SHELL_PEAK_POWER = Object.freeze({
  1: 250, 2: 800, 3: 2800, 4: 9000, 5: 35000, 6: 150000,
  7: 800000, 8: 6000000, 9: 180000000, 10: 700000000, 11: 2500000000, 12: 8500000000,
});
const HIDDEN_WEAPONS = Object.freeze([
  { 名: '观音有泪', 匹配: /观音有泪/u, 峰值: 450000000, 法则破防: true, 耗空魂力: true, 需四绝: true, 说明: '无视防御一点穿透，命中可跨阶重创真神（受神躯不死性约束不秒满血真神），用后魂力归零' },
  { 名: '佛怒唐莲', 匹配: /佛怒唐莲/u, 峰值: 35000000, 法则破防: false, 耗空魂力: false, 需四绝: false, 说明: '唐门绝顶机括范围轰炸，足以重创或轰杀寻常封号斗罗' },
  { 名: '菩提血', 匹配: /菩提血/u, 峰值: 22000000, 法则破防: true, 耗空魂力: false, 需四绝: true, 说明: '凝血化晶破防奇袭' },
  { 名: '阎王帖', 匹配: /阎王帖/u, 峰值: 12000000, 法则破防: false, 耗空魂力: false, 需四绝: false, 说明: '极致剧毒附骨针，无护体神光或极致净化者中则重创' },
  { 名: '暴雨梨花针', 匹配: /暴雨梨花针/u, 峰值: 9000000, 法则破防: false, 耗空魂力: false, 需四绝: false, 说明: '二十七枚连珠攒射破护体罡气' },
  { 名: '孔雀翎', 匹配: /孔雀翎/u, 峰值: 1800000, 法则破防: false, 耗空魂力: false, 需四绝: false, 说明: '三百六十五枚扇面暗器覆盖中低阶强者' },
  { 名: '子母追魂夺命胆', 匹配: /追魂夺命胆/u, 峰值: 450000, 法则破防: false, 耗空魂力: false, 需四绝: false, 说明: '毒雾双球奇袭' },
  { 名: '诸葛神弩', 匹配: /诸葛神弩/u, 峰值: 35000, 法则破防: false, 耗空魂力: false, 需四绝: false, 说明: '机括劲弩齐射威胁魂宗以下' },
]);

function inferArtifactTier(name, rawTier, desc) {
  if (rawTier === '半神器' || rawTier === '神器' || rawTier === '超神器') return rawTier;
  const text = `${name || ''} ${desc || ''}`;
  if (ARTIFACT_SUPER_RE.test(text)) return '超神器';
  if (ARTIFACT_HALF_RE.test(text)) return '半神器';
  return '神器';
}

function inferFusionTier(name, rawTier, desc) {
  if (rawTier === '普通' || rawTier === '顶级' || rawTier === '神级' || rawTier === '超神级') return rawTier;
  const text = `${name || ''} ${desc || ''}`;
  if (FUSION_SUPER_RE.test(text)) return '超神级';
  if (FUSION_GOD_RE.test(text)) return '神级';
  if (FUSION_TOP_RE.test(text)) return '顶级';
  return '普通';
}

/** 生命大层次编号：斗4 以前 0=凡俗, 1=持神位真神, 2=神王；斗4 0=非神, 1=神级, 2=真神, 3=超神, 4=神王 */
function lifeTierOf(p, part) {
  const seat = p && p.神途 && p.神途.神位;
  const rank = (seat && seat.神阶) || (p && p.神阶) || '';
  const L = p && isNum(p.魂力等级) ? p.魂力等级 : 0;
  if (part === '斗4') {
    if (rank === '神王' || L >= 150) return 4;
    if (rank === '准神王' || rank === '一级神' || L >= 120) return 3;
    if (rank === '二级神' || L >= 110) return 2;
    if (rank === '三级神' || L >= 100) return 1;
    return 0;
  }
  if (rank === '神王') return 2;
  if (seat || (rank && GOD_BASE_POWER[rank] >= 800000000)) return 1;
  return 0;
}

/** 计算人物修为基准战力（尚未乘三大配置乘区） */
function calcBasePower(p, part) {
  if (!p) return 10;
  let base = 10;
  const isBeast = !isNum(p.魂力等级) && isNum(p.修为年限);
  if (isNum(p.魂力等级)) {
    base = basePowerAtLv(p.魂力等级);
    if (p.魂力等级 === 99 && !isTrueGod(p)) {
      if (PEAK_BASE_POWER[p.极限阶位]) base = Math.max(base, PEAK_BASE_POWER[p.极限阶位]);
      const sp = p.精神力 || {};
      if (!sp.神识 && spiritRealm(sp.点数, part) === '神元境') base = Math.round(base * 1.18);
    }
  } else if (isBeast) {
    base = beastBasePower(p.修为年限, p.凶兽);
    if (isNonCombatBeast(p)) base = Math.min(base, 45000);
  }
  const seat = p.神途 && p.神途.神位;
  if (seat && GOD_BASE_POWER[seat.神阶]) base = Math.max(base, GOD_BASE_POWER[seat.神阶]);
  if (!seat && p.神阶 && GOD_BASE_POWER[p.神阶]) base = Math.max(base, GOD_BASE_POWER[p.神阶]);
  // 斗4 无神位野神同阶底蕴弱于持神位正神约 25%
  if (part === '斗4' && p.神途 && p.神途.野神 && !seat && isNum(p.魂力等级) && p.魂力等级 >= 100) {
    base = Math.round(base * 0.75);
  }
  return Math.max(8, Math.round(base));
}

/** 计算乘区一：天赋本源区（武魂子乘区 × 血脉气运子乘区；支持血脉形态超神武魂、幼年期渐进释放、五槽跨系血脉与凡神收敛） */
function calcOriginMultiplier(p, baseLv, details) {
  let soulSum = 0;
  let bloodSum = 0;
  const isBeastOnly = !isNum(p && p.魂力等级) && isNum(p && p.修为年限);
  const souls = entriesOf(p && p.武魂).filter(([, w]) => w && w.形态 !== '血脉');
  const bloodRings = entriesOf(p && p.武魂).filter(([, w]) => w && w.形态 === '血脉');
  const lvScale = isNum(baseLv) && baseLv < 30 ? (0.35 + 0.65 * clampN(baseLv / 30, 0, 1)) : 1;

  let bestQuality = null;
  if (souls.length || bloodRings.length) {
    // 遍历全部武魂（含非血脉多武魂与血脉形态武魂），恒取最高品质（ADR 0020）
    let bestQg = -Infinity;
    for (const [, sw] of [...souls, ...bloodRings]) {
      const q = sw && sw.品质;
      if (q == null || !(q in SOUL_QUALITY_GAIN)) continue;
      const qg = SOUL_QUALITY_GAIN[q];
      if (qg > bestQg) { bestQg = qg; bestQuality = q; }
    }
    if (!Number.isFinite(bestQg)) bestQg = 0;
    if (bestQg !== 0) {
      const effQg = bestQg > 0 ? bestQg * lvScale : bestQg;
      soulSum += effQg;
      details.push(`${bestQuality}武魂 ${effQg > 0 ? '+' : ''}${Math.round(effQg * 100)}%`);
    }
    if (souls.length >= 2) {
      const ranked = [...souls].sort((a, b) => (SOUL_QUALITY_GAIN[b[1] && b[1].品质] ?? 0) - (SOUL_QUALITY_GAIN[a[1] && a[1].品质] ?? 0));
      const subQuality = ranked[1] && ranked[1][1] ? ranked[1][1].品质 : null;
      const subBonus = SUB_SOUL_QUALITY_BONUS[subQuality] ?? 0;
      const extra = ((souls.length >= 3 ? 0.32 : 0.20) + subBonus) * lvScale;
      soulSum += extra;
      details.push(`${souls.length >= 3 ? '三生' : '双生'}武魂底蕴 +${Math.round(extra * 100)}%`);
    } else if (souls.length === 1 && bloodRings.length >= 1) {
      const extra = 0.18 * lvScale;
      soulSum += extra;
      details.push(`武魂气血双修 +${Math.round(extra * 100)}%`);
    }
    const ult = calcUltimateAttrGain(p, bestQuality, lvScale);
    if (ult.gain >= 0.01) {
      soulSum += ult.gain;
      const label = ult.names.slice(0, 3).join('、') + (ult.names.length > 3 ? `等${ult.names.length}项` : '');
      details.push(`极致属性（${label}） +${Math.round(ult.gain * 100)}%`);
    }
  }
  if (isNum(p && p.先天魂力) && p.先天魂力 >= 10) {
    const inn = p.先天魂力 >= 20 ? 0.12 : 0.05;
    soulSum += inn;
  }

  // 五槽血脉（主血脉全额，其余跨系次脉按 48% 叠加；同源龙神统合已在 finishBloods 去重；觉醒层渐进释放防幼年爆表）
  let sealRings = 0;
  const bList = entriesOf(p && p.血脉).map(([bn, b]) => {
    const pur = clampN(isNum(b && b.浓度) ? b.浓度 : 60, 0, 100);
    const tier = (b && b.品阶) || (typeof bloodTier === 'function' && b ? bloodTier(b.源位, pur) : '凡血');
    const baseG = BLOOD_TIER_GAIN[tier] || 0.06;
    const cap = Math.max(1, isNum(b && b.觉醒上限) && b.觉醒上限 > 0 ? b.觉醒上限 : 9);
    const wake = clampN(isNum(b && b.觉醒层) ? b.觉醒层 : 0, 0, cap);
    if (cap === 18 && wake >= 2) sealRings = Math.max(sealRings, Math.min(9, Math.floor(wake / 2)));
    const pK = 0.42 + 0.58 * (pur / 100);
    const wK = 0.28 + 0.72 * Math.pow(wake / cap, 1.15);
    const g = baseG * pK * wK * lvScale;
    return { bn, tier, g };
  }).sort((a, b) => b.g - a.g);

  if (bList.length) {
    let bg = bList[0].g + bList.slice(1).reduce((acc, x) => acc + x.g * 0.48, 0);
    if (isBeastOnly) bg = Math.max(0, bg - beastExpectedBloodGain(p.修为年限, p.凶兽));
    if (bg >= 0.02) {
      bloodSum += bg;
      const subCnt = bList.length - 1;
      details.push(`${bList[0].bn}（${bList[0].tier}${subCnt > 0 ? `＋${subCnt}次脉` : ''}）+${Math.round(bg * 100)}%`);
    }
  }

  // 金龙王/血脉气血魂环威能（显式气血魂环数与十八封破封环数取高，不重算也不漏算）
  let brCount = 0;
  for (const [, bw] of bloodRings) brCount += ((bw && bw.魂环) || []).length;
  const effBrCount = Math.max(brCount, sealRings);
  if (effBrCount > 0) {
    const brg = calcBloodRingGain(effBrCount) * lvScale;
    bloodSum += brg;
    details.push(`气血魂环×${effBrCount} +${Math.round(brg * 100)}%`);
  }

  // 战斗相关气运词条（仅主角有，受控上限）
  if (p && p.气运 && isObj(p.气运.词条)) {
    let lg = 0;
    for (const [, e] of entriesOf(p.气运.词条)) {
      if (!e || e.状态 !== '生效') continue;
      if (e.品阶 === '厄' || e.品阶 === '绝') {
        if (/虚弱|重伤|反噬|体弱|折损/u.test(e.代价 || e.效果 || '')) lg += LUCK_COMBAT_TIER[e.品阶] || -0.08;
      } else if (e.类别 === '体质' || e.类别 === '血脉' || LUCK_COMBAT_RE.test(e.效果 || '')) {
        lg += LUCK_COMBAT_TIER[e.品阶] || 0.04;
      }
    }
    lg = clampN(lg, -0.25, 0.55);
    if (Math.abs(lg) >= 0.02) {
      bloodSum += lg;
      details.push(`气运命格 ${lg > 0 ? '+' : ''}${Math.round(lg * 100)}%`);
    }
  }

  const dScale = divineScale(baseLv);
  const sScaled = soulSum > 0 ? soulSum * dScale : soulSum;
  const bScaled = bloodSum > 0 ? bloodSum * dScale : bloodSum;
  const mSoul = Math.max(0.55, 1 + softGain(sScaled, 2.2, 0.60));
  const mBlood = Math.max(0.70, 1 + softGain(bScaled, 4.2, 0.62));
  return Math.max(0.55, Math.round((mSoul * mBlood) * 1000) / 1000);
}

function calcSingleSoulRingGain(rings) {
  if (!Array.isArray(rings) || !rings.length) return 0;
  let rg = 0;
  rings.forEach((r, idx) => {
    if (!r) return;
    if (r.神级) { rg += 0.24; return; }
    const y = isNum(r.年限) ? r.年限 : null;
    if (y != null && y >= 1000000) { rg += 0.44 + (idx < 6 ? 0.14 : 0); return; }
    if (r.凶兽 || (y != null && y >= 200000)) {
      const yy = Math.max(200000, y || 200000);
      rg += 0.26 + 0.09 * Math.log10(yy / 100000) + (idx < 6 ? 0.16 : 0);
      return;
    }
    if (y != null && y >= 100000) {
      const gl = Math.max(1, Math.floor(y / 100000));
      rg += 0.20 + 0.03 * (gl - 1) + (idx < 6 ? 0.16 : 0);
      return;
    }
    if (y != null && y > 0 && idx < STD_RING_YEARS.length) {
      const std = STD_RING_YEARS[idx];
      const ratio = Math.max(10, y) / std;
      if (ratio <= 2.0) {
        rg += clampN(0.055 * Math.log10(ratio), -0.05, 0.03);
      } else {
        rg += clampN(0.055 * Math.log10(2.0) + 0.24 * Math.log10(ratio / 2.0), 0, 0.34);
      }
    }
  });
  return rg;
}

/** 计算乘区二：修为构筑区（主武魂与双生副武魂魂环年限偏离［未填环NPC按标准配环兜底］、六部位+外附魂骨、魂核形态、有意识魂灵、精神力越阶、功法与自创魂技） */
function calcBuildMultiplier(p, part, baseLv, details) {
  let sum = 0;
  const isBeastOnly = !isNum(p && p.魂力等级) && isNum(p && p.修为年限);
  const souls = entriesOf(p && p.武魂).filter(([, sw]) => sw && sw.形态 !== '血脉');

  // 2.1 魂环配置偏离（常态战力脱离“使用中”切换：取有环武魂中配置分最高者全额 + 其余副武魂正向魂环按 50% 协同；ADR 0020）
  const ringedSouls = souls
    .filter(([, sw]) => Array.isArray(sw.魂环) && sw.魂环.length > 0)
    .map(([, sw]) => ({ sw, g: calcSingleSoulRingGain(sw.魂环), q: SOUL_QUALITY_GAIN[sw.品质] ?? 0 }))
    .sort((a, b) => (b.g - a.g) || (b.sw.魂环.length - a.sw.魂环.length) || (b.q - a.q));
  if (ringedSouls.length) {
    let rg = ringedSouls[0].g;
    let subRg = 0;
    for (let i = 1; i < ringedSouls.length; i += 1) {
      subRg += Math.max(0, ringedSouls[i].g) * 0.50;
    }
    rg += subRg;
    if (Math.abs(rg) >= 0.03) {
      sum += rg;
      details.push(`魂环配置${subRg >= 0.05 ? '（含副武魂环）' : ''} ${rg > 0 ? '+' : ''}${Math.round(rg * 100)}%`);
    }
  }

  // 2.2 魂骨总成（躯干 > 外附 > 头 > 右臂 > 左臂 > 双腿 + 六件套共鸣）
  const bones = entriesOf(p && p.魂骨);
  if (bones.length) {
    let bg = 0, mainSlots = 0;
    for (const [slot, b] of bones) {
      if (!b) continue;
      const wt = BONE_SLOT_WEIGHT[slot] || 1.0;
      if (slot !== '外附' && BONE_SLOT_WEIGHT[slot]) mainSlots += 1;
      const y = isNum(b.年限) ? b.年限 : 10000;
      let unit = 0.055;
      if (y >= 1000000) unit = 0.26;
      else if (y >= 200000) unit = 0.18 + 0.04 * Math.log10(y / 200000);
      else if (y >= 100000) unit = 0.13;
      else if (y >= 50000) unit = 0.085;
      else if (y >= 10000) unit = 0.055;
      else unit = 0.03;
      bg += unit * wt;
    }
    if (mainSlots >= 6) bg += 0.30; // 全身六魂骨共鸣
    bg = softGain(bg, 0.80, 0.5);
    if (bg >= 0.02) {
      sum += bg;
      details.push(`魂骨×${bones.length}${mainSlots >= 6 ? '（满套共鸣）' : ''} +${Math.round(bg * 100)}%`);
    }
  }

  // 2.3 魂核形态（开裂/受损/封印反扣；高阶凶兽基准已含 1 颗本命兽核）
  const cores = Array.isArray(p && p.魂核) ? p.魂核 : [];
  if (cores.length) {
    let cg = 0;
    for (const c of cores) {
      if (!c) continue;
      if (c.阶段 === '凝成') cg += CORE_FORM_GAIN[c.形态] || 0.12;
      else if (c.阶段 === '雏形') cg += 0.04;
      else if (c.阶段 === '开裂') cg -= 0.16;
      else if (c.阶段 === '受损') cg -= 0.10;
      else if (c.阶段 === '封印') cg -= 0.06;
    }
    if (isBeastOnly && p.修为年限 >= 100000 && cg > 0) cg = Math.max(0, cg - 0.16);
    cg = clampN(cg, -0.35, 0.72);
    if (Math.abs(cg) >= 0.03) {
      sum += cg;
      details.push(`魂核×${cores.length} ${cg > 0 ? '+' : ''}${Math.round(cg * 100)}%`);
    }
  }

  // 2.4 有意识高阶魂灵助战
  let spg = 0;
  for (const [, sw] of entriesOf(p && p.武魂)) {
    for (const [, sp] of entriesOf(sw && sw.魂灵)) {
      if (!sp || sp.状态 !== '正常' || sp.有意识 === false) continue;
      const y = isNum(sp.年限) ? sp.年限 : 0;
      if (y >= 1000000) spg += 0.14;
      else if (sp.凶兽 || y >= 200000) spg += 0.10;
      else if (y >= 100000) spg += 0.06;
      else if (y >= 10000) spg += 0.025;
    }
  }
  spg = Math.min(0.38, spg);
  if (spg >= 0.03) {
    sum += spg;
    details.push(`魂灵协同 +${Math.round(spg * 100)}%`);
  }

  // 2.5 精神力境界越阶与提前修出神识
  const sp = (p && p.精神力) || {};
  const L = isNum(p && p.魂力等级) ? p.魂力等级 : isBeastOnly ? Math.min(99, realmLvOfPower(beastBasePower(p.修为年限, p.凶兽))) : 0;
  if (sp.神识 && !isTrueGod(p) && L < 100) {
    sum += 0.45;
    details.push('凡身修出神识 +45%');
  } else if (isNum(sp.点数) && L > 0 && L < 100) {
    const curRealm = SPIRIT_REALMS.indexOf(spiritRealm(sp.点数, part));
    const expRealm = L < 20 ? 0 : L < 45 ? 1 : L < 70 ? 2 : L < 88 ? 3 : L < 98 ? 4 : 5;
    const diff = curRealm - expRealm;
    if (diff > 0) {
      const sg = Math.min(0.32, diff * 0.11);
      sum += sg;
      details.push(`精神越阶（${SPIRIT_REALMS[curRealm]}）+${Math.round(sg * 100)}%`);
    }
  }

  // 2.6 功法与自创魂技（取最高前 3 招熟练度 + 运转功法）
  let artG = 0;
  for (const [, a] of entriesOf(p && p.功法)) {
    if (!a || (a.功法标签 && a.功法标签.运转中 === false)) continue;
    const txt = `${a.熟练度 || ''} ${a.层数 || ''}`;
    if (/圆满|浩瀚|大成|入微|第九|第八|第七|极境/u.test(txt)) artG += 0.08;
    else if (/精通|小成|第六|第五|第四|芥子/u.test(txt)) artG += 0.05;
    else artG += 0.025;
  }
  artG = Math.min(0.24, artG);

  const moveScores = entriesOf(p && p.自创魂技).map(([, m]) => {
    const prof = String((m && m.熟练度) || '');
    for (const [k, v] of Object.entries(SELF_SKILL_GAIN)) if (prof.includes(k)) return v;
    return 0.05;
  }).sort((a, b) => b - a);
  const moveG = Math.min(0.42, moveScores.slice(0, 3).reduce((a, b) => a + b, 0));
  if (artG + moveG >= 0.03) {
    sum += artG + moveG;
    details.push(`功法与自创绝学 +${Math.round((artG + moveG) * 100)}%`);
  }

  const dScale = divineScale(baseLv);
  const scaledSum = sum > 0 ? sum * dScale : sum;
  return Math.max(0.60, Math.round((1 + softGain(scaledSum, 2.6, 0.62)) * 1000) / 1000);
}

/** 穿戴斗铠独立乘数（含字数衰减、核心部件与契合度） */
function calcArmorMul(armor, refLv) {
  if (!armor || armor.状态 !== '穿戴中') return 1;
  const w = clampN(Math.round(Number(armor.字数) || 1), 1, 6);
  const fullMul = linInterp(ARMOR_MUL_PTS[w], Math.max(10, refLv));
  const gain = Math.max(0, fullMul - 1);
  const coreK = /核心/u.test(armor.形态 || '') ? 0.6 : 1;
  const fitK = isNum(armor.契合度) ? clampN(0.5 + 0.5 * (clampN(armor.契合度, 0, 100) / 100), 0.5, 1) : 1;
  return 1 + gain * coreK * fitK;
}

/** 整理枚举化与自动生效状态（封死 AI 手写 +999 超模加成） */
const MANUAL_BUFF_MAP = Object.freeze({
  小幅增幅: 0.15, 辅助增幅: 0.30, 秘法爆发: 0.35, 炸环死战: 0.75,
});
const MANUAL_DEBUFF_MAP = Object.freeze({
  小幅受制: 0.15, 重创受制: 0.35, 法则封禁: 0.60,
});

function manualEffectRate(name, e) {
  if (!e || e.自动) return 0;
  const label = `${name || ''} ${e.档位 || ''} ${e.来源 || ''}`;
  if (e.类型 === '限制') {
    if (e.档位 && MANUAL_DEBUFF_MAP[e.档位]) return -MANUAL_DEBUFF_MAP[e.档位];
    if (/封禁|封印|禁锢/u.test(label)) return -0.55;
    if (/重伤|重创|反噬/u.test(label)) return -0.35;
    const raw = Math.abs(Number(e.数值) || 0);
    return -clampN(raw > 1 ? raw / 100 : raw || 0.15, 0.05, 0.65);
  }
  if (e.类型 === '加成') {
    if (/炸环/u.test(label)) return 0.75;
    if (e.档位 && MANUAL_BUFF_MAP[e.档位]) return Math.min(0.35, MANUAL_BUFF_MAP[e.档位]);
    const raw = Number(e.数值) || 0;
    // 旧式写 +5/+10 转为温和比例，严禁超过 +35%
    const rate = raw > 1 ? Math.min(0.35, raw * 0.025) : raw;
    return clampN(rate, 0, 0.35);
  }
  return 0;
}

/** 计算单人完整战力面板（常态战力、实战战力、折算境界、乘区拆解与超神器凡人负荷；双人融合技在 finishRoot 二次合算） */
function calcPersonPower(p, part) {
  const details = [];
  const base = calcBasePower(p, part);
  const baseLv = Math.max(isNum(p && p.魂力等级) ? p.魂力等级 : 0, realmLvOfPower(base));
  const mOrigin = calcOriginMultiplier(p, baseLv, details);
  const mBuild = calcBuildMultiplier(p, part, baseLv, details);
  const normal = Math.max(5, Math.round(base * mOrigin * mBuild));
  const refLv = realmLvOfPower(normal);

  // 乘区三：临场武装与状态折损
  let stateAdd = 0;
  let armorMul = 1;
  let mechFloor = 0;
  const g = (p && p.装备) || {};

  // 武魂真身展开
  for (const [wn, w] of entriesOf(p && p.武魂)) {
    if (w && w.武魂真身 === '展开中') {
      const avatarG = w.品质 === '超神级' ? 0.48 : w.品质 === '神级' ? 0.40 : 0.32;
      stateAdd += avatarG;
      details.push(`${wn}真身展开 +${Math.round(avatarG * 100)}%`);
      break;
    }
  }

  // 领域展开
  for (const [dn, d] of entriesOf(p && p.领域)) {
    if (!d || d.状态 !== '展开中') continue;
    const pct = clampN(Number(d.加成百分比) || 0, 0, 200);
    const dg = (d.层次 === '神级' ? 0.60 : 0.22) + (pct / 100) * 0.35;
    stateAdd += dg;
    details.push(`${dn}展开 +${Math.round(dg * 100)}%`);
  }

  // 斗铠与机甲（支持双甲流协同）
  if (g.斗铠 && g.斗铠.状态 === '穿戴中') {
    armorMul = calcArmorMul(g.斗铠, refLv);
    if (armorMul > 1.01) details.push(`穿戴${cnSmall(g.斗铠.字数)}字斗铠 ×${armorMul.toFixed(2)}`);
  }
  if (g.机甲 && /驾驶|出战|启动|启用|作战/u.test(g.机甲.状态 || '')) {
    mechFloor = MECH_POWER_FLOOR[g.机甲.颜色] || 0;
  }

  // 神器与超神器（主武器全额 + 其余已装备神器/超神器最多 2 件各按 32% 计协同威能；龙神枪统合黄金/白银双枪不重算）
  const rawArts = entriesOf(p && p.神途 && p.神途.神器).filter(([, art]) => art && art.装备中 !== false);
  const hasDragonGodSpear = rawArts.some(([an]) => /龙神枪/u.test(an));
  const eqArts = [];
  let superBacklash = null;
  const mortalArtK = baseLv < 60 ? 1.85 : baseLv < 95 ? (1.85 - 0.85 * ((baseLv - 60) / 35)) : 1.0;
  for (const [an, art] of rawArts) {
    if (hasDragonGodSpear && /黄金龙枪|白银龙枪|银龙枪/u.test(an) && !/龙神枪/u.test(an)) continue;
    const tier = inferArtifactTier(an, art.品级, art.说明);
    const aff = clampN(isNum(art.亲和度) ? art.亲和度 : 50, 0, 100);
    const affK = 0.35 + 0.65 * (aff / 100);
    const baseAg = /龙神枪|三界审判之剑/u.test(an) ? 2.25 : (ARTIFACT_GAIN[tier] || 0.5);
    const ag = baseAg * affK * (tier === '超神器' ? mortalArtK : 1.0);
    eqArts.push({ an, tier, aff, ag });
  }
  eqArts.sort((a, b) => b.ag - a.ag);
  if (eqArts.length) {
    const bestArt = eqArts[0];
    const extraArts = eqArts.slice(1, 3);
    const extraAg = extraArts.reduce((acc, x) => acc + x.ag * 0.32, 0);
    const totalAg = bestArt.ag + extraAg;
    stateAdd += totalAg;
    const extraTxt = extraArts.length ? `（协同${extraArts.map((x) => x.an).join('、')}）` : '';
    details.push(`手持${bestArt.tier}「${bestArt.an}」${extraTxt} +${Math.round(totalAg * 100)}%`);
    if (bestArt.tier === '超神器' && lifeTierOf(p, part) === 0 && bestArt.aff < 80) {
      const hpCost = Math.max(5, Math.round((80 - bestArt.aff) * 0.35));
      superBacklash = { 神器: bestArt.an, 亲和度: bestArt.aff, 每轮扣气血: hpCost, 说明: `凡身低亲和（${bestArt.aff}%）强催超神器，每回合反噬气血约 ${hpCost}%` };
    }
  }

  // 手写临场生效状态（严格受控）
  let manualBuff = 0, manualDebuff = 0;
  for (const [en, ef] of entriesOf(p && p.生效状态)) {
    const r = manualEffectRate(en, ef);
    if (r > 0) manualBuff = Math.max(manualBuff, r);
    else if (r < 0) manualDebuff += -r;
  }
  stateAdd += manualBuff;

  let combat = normal * armorMul * (1 + stateAdd);
  if (mechFloor > 0) {
    if (armorMul > 1.01) combat = Math.max(combat, mechFloor) * 1.18; // 双甲流协同
    else combat = Math.max(combat, mechFloor);
  }

  // 伤势、气血、魂力枯竭与受限折损
  let penaltyMul = Math.max(0.25, 1 - Math.min(0.75, manualDebuff));
  const res = (p && p.资源) || {};
  const hp = isNum(res.投影气血) ? res.投影气血 : isNum(res.气血) ? res.气血 : 100;
  const wounds = Array.isArray(p && p.伤势) ? p.伤势.join(' ') : '';
  if (hp <= 0 || /濒死/u.test(wounds)) penaltyMul *= 0.25;
  else if (hp <= 20 || /重伤|经脉寸断|本源重创/u.test(wounds)) penaltyMul *= 0.58;
  else if (hp < 50) penaltyMul *= 0.85;

  if (isNum(res.魂力) && res.魂力 <= 0) {
    penaltyMul *= 0.24; // 魂力枯竭无法动用魂技与领域
    details.push('魂力枯竭 ×0.24');
  }
  combat = Math.max(1, Math.round(combat * penaltyMul));

  return {
    常态: normal,
    实战: combat,
    常态文本: fmtPower(normal),
    实战文本: fmtPower(combat),
    折算阶数: realmLvOfPower(combat),
    折算境界: realmTextOfPower(combat, part),
    乘区: {
      基准: base,
      本源: mOrigin,
      构筑: mBuild,
      状态: Math.round((combat / Math.max(1, normal)) * 100) / 100,
      明细: details.slice(0, 8),
    },
    超神器负荷: superBacklash,
  };
}

/** 武魂融合技施展合算：双人（或自体双神王血脉）合并实战战力 × 融合倍率（如九彩神龙变直入百亿级） */
function applyActiveFusions(root, part) {
  if (!root || !root.主角) return;
  const allPeople = { [root.主角.姓名 || '主角']: root.主角, ...(root.人物 || {}) };
  const applyOne = (who) => {
    if (!who || !who.战力) return;
    for (const [fn, fu] of entriesOf(who.融合技)) {
      if (!fu || fu.状态 !== '施展中') continue;
      const tier = inferFusionTier(fn, fu.品级, fu.效果);
      const fit = clampN(isNum(fu.契合度) ? fu.契合度 : 80, 0, 100);
      const mul = (FUSION_TIER_MUL[tier] || 1.8) * (0.6 + 0.4 * (fit / 100));
      let partnerSum = 0;
      const partners = Array.isArray(fu.搭档) ? fu.搭档 : [];
      for (const pn of partners) {
        const partner = allPeople[pn];
        if (partner && partner !== who && partner.战力) partnerSum += partner.战力.实战;
      }
      const fused = partnerSum > 0
        ? Math.round((who.战力.实战 + partnerSum) * mul)
        : Math.round(who.战力.实战 * (1 + (mul - 1) * 0.72));
      const shownMul = partnerSum > 0 ? mul : (1 + (mul - 1) * 0.72);
      if (fused > who.战力.实战) {
        who.战力.实战 = fused;
        who.战力.实战文本 = fmtPower(fused);
        who.战力.折算阶数 = realmLvOfPower(fused);
        who.战力.折算境界 = realmTextOfPower(fused, part);
        who.战力.乘区.状态 = Math.round((fused / Math.max(1, who.战力.常态)) * 100) / 100;
        who.战力.乘区.明细 = [`${partnerSum > 0 ? '武魂融合技' : '自体武魂融合'}「${fn}」（${tier}·×${shownMul.toFixed(1)}）`, ...who.战力.乘区.明细].slice(0, 8);
      }
      break;
    }
  };
  applyOne(root.主角);
  for (const [, npc] of entriesOf(root.人物)) applyOne(npc);
}

// ───────── 3. 战力比值对比与 2d10 对抗骰检定引擎 ─────────
function comparePower(heroPower, foePower) {
  const hp = Math.max(1, Number(heroPower) || 1);
  const fp = Math.max(1, Number(foePower) || 1);
  const ratio = hp / fp;
  const logR = Math.log10(ratio);
  const deltaP = clampN(Math.round(8 * logR), -24, 24);
  const fmtRatio = ratio >= 100 ? Math.round(ratio) + 'x' : ratio >= 10 ? ratio.toFixed(1) + 'x' : ratio.toFixed(2) + 'x';
  let 局面;
  if (ratio >= 30) 局面 = '绝对碾压';
  else if (ratio >= 10) 局面 = '碾压';
  else if (ratio >= 3.2) 局面 = '稳压';
  else if (ratio >= 1.5) 局面 = '占优';
  else if (ratio > 0.66) 局面 = '旗鼓相当';
  else if (ratio > 0.31) 局面 = '略处下风';
  else if (ratio > 0.10) 局面 = '遭敌压制';
  else if (ratio > 0.033) 局面 = '遭敌碾压';
  else 局面 = '绝境天堑';

  const 强方 = ratio > 1.25 ? '主角' : ratio < 0.8 ? '对方' : '相当';
  const 脱身模式 = deltaP <= -12;
  const invText = ratio >= 1 ? `主角实战约为对方的 ${fmtRatio}` : `对方实战约为主角的 ${(1 / ratio >= 100 ? Math.round(1 / ratio) : (1 / ratio).toFixed(1))} 倍`;
  return {
    倍率: Math.round(ratio * 100) / 100,
    倍率文本: fmtRatio,
    局面,
    强方,
    骰点修正: deltaP,
    脱身模式,
    说明: `${invText}（对抗骰战力修正 ${deltaP >= 0 ? '+' + deltaP : deltaP}）`,
  };
}

// 属性克制与极致属性压制（纯代码核查，不靠 AI 自报）
const COUNTER_PAIRS = Object.freeze([
  [/光明|神圣|太阳|圣光/u, /黑暗|邪恶|死灵|怨灵|深渊|鬼/u],
  [/冰|寒|雪/u, /火|炎|炽/u],
  [/至阳|纯阳|烈阳/u, /至阴|极阴|幽冥/u],
  [/生命|创生/u, /死亡|寂灭|毁灭/u],
  [/雷|雷霆|天雷/u, /邪|阴魂|死灵/u],
]);

function extractSoulAttrs(p) {
  const normal = [], ultimate = [];
  for (const [, w] of entriesOf(p && p.武魂)) {
    for (const a of (w && w.属性) || []) {
      if (!a || !a.名称) continue;
      const name = normalizeAttrName(a.名称);
      if (!name) continue;
      if (!normal.includes(name)) normal.push(name);
      if (a.极致 && !ultimate.includes(name)) ultimate.push(name);
    }
  }
  return { normal, ultimate };
}

function calcAttrMod(hero, foe) {
  const ha = extractSoulAttrs(hero), fa = extractSoulAttrs(foe);
  let mod = 0;
  const notes = [];
  // 极致属性对同属性非极致压制 (+2 / -2)
  for (const u of ha.ultimate) {
    if (fa.normal.includes(u) && !fa.ultimate.includes(u)) { mod += 2; notes.push(`极致之${u}压制同属性 +2`); break; }
  }
  for (const u of fa.ultimate) {
    if (ha.normal.includes(u) && !ha.ultimate.includes(u)) { mod -= 2; notes.push(`受敌极致之${u}压制 -2`); break; }
  }
  // 属性相克（极致克普通得 +2，普通互克不白赚除非单向高纯度）
  for (const [rA, rB] of COUNTER_PAIRS) {
    const hUltA = ha.ultimate.some((x) => rA.test(x)), fHasB = fa.normal.some((x) => rB.test(x)), fUltB = fa.ultimate.some((x) => rB.test(x));
    const hUltB = ha.ultimate.some((x) => rB.test(x)), fHasA = fa.normal.some((x) => rA.test(x)), fUltA = fa.ultimate.some((x) => rA.test(x));
    if ((hUltA && fHasB && !fUltB) || (hUltB && fHasA && !fUltA)) { mod += 2; notes.push('极致属性克制 +2'); break; }
    if ((fUltA && ha.normal.some((x) => rB.test(x)) && !hUltB) || (fUltB && ha.normal.some((x) => rA.test(x)) && !hUltA)) { mod -= 2; notes.push('遭敌极致属性克制 -2'); break; }
  }
  // 基础极致压制（ADR 0020）：未命中同名/克制对时，战斗/元素/法则类极致面对无任何极致对手获 +1 / -1
  if (mod === 0) {
    const haCombat = ha.ultimate.filter((u) => !NON_COMBAT_ULT_ATTR_RE.test(u));
    const faCombat = fa.ultimate.filter((u) => !NON_COMBAT_ULT_ATTR_RE.test(u));
    if (haCombat.length && !fa.ultimate.length) {
      mod += 1;
      notes.push(`极致之${haCombat[0]}压制常规对手 +1`);
    } else if (faCombat.length && !ha.ultimate.length) {
      mod -= 1;
      notes.push(`受敌极致之${faCombat[0]}压制 -1`);
    }
  }
  return { mod: clampN(mod, -3, 3), notes };
}

/** 检查主角是否满足唐门四绝（观音有泪满威能前置） */
function hasTangFourArts(hero) {
  const arts = Object.keys((hero && hero.功法) || {}).join(' ');
  let hit = 0;
  for (const re of [/玄天功/u, /紫极魔瞳/u, /鬼影迷踪/u, /玄玉手|控鹤擒龙/u]) if (re.test(arts)) hit += 1;
  return hit >= 3;
}

/** 识别主角本轮是否可用并动用了定装炮弹或绝世暗器（必须核验库存真实存在！） */
function resolveDisposableWeapon(stat, tacticWeaponName, userText) {
  const h = (stat && stat.主角) || {};
  const shells = (h.装备 && h.装备.定装炮弹) || {};
  const bag = (stat && stat.行囊) || {};
  const query = `${tacticWeaponName || ''} ${userText || ''}`.trim();
  if (!query) return null;

  // 1. 先核对定装魂导炮弹库存
  for (const [sn, sh] of entriesOf(shells)) {
    if (!sh || !(sh.数量 > 0)) continue;
    if ((tacticWeaponName && tacticWeaponName === sn) || (sn.length >= 2 && query.includes(sn))) {
      const lv = clampN(Math.round(Number(sh.等级) || 1), 1, 12);
      return {
        类别: '定装炮弹', 名称: sn, 等级: lv, 峰值: SHELL_PEAK_POWER[lv] || 1000,
        法则破防: lv >= 12, 耗空魂力: false, 库存路径: '定装炮弹', 说明: `${lv}级定装魂导炮弹单发峰值 ${fmtPower(SHELL_PEAK_POWER[lv] || 1000)}`,
      };
    }
  }
  // 2. 再核对行囊里的唐门绝世暗器/一次性重宝
  for (const hw of HIDDEN_WEAPONS) {
    if (!hw.匹配.test(query)) continue;
    const bagHit = entriesOf(bag).find(([bn, it]) => it && it.数量 > 0 && hw.匹配.test(bn));
    if (!bagHit) continue;
    let peak = hw.峰值;
    let canPierce = hw.法则破防;
    if (hw.需四绝 && !hasTangFourArts(h)) {
      peak = Math.round(peak * 0.15);
      canPierce = false;
    }
    return {
      类别: '绝世暗器', 名称: bagHit[0], 峰值: peak, 法则破防: canPierce, 耗空魂力: hw.耗空魂力,
      库存路径: '行囊', 说明: hw.说明 + (hw.需四绝 && !canPierce ? '（未修成唐门四绝，未能触发无视防御极境）' : ''),
    };
  }
  return null;
}

const TERRAIN_MOD = Object.freeze({ 主场大优: 2, 小有地利: 1, 中立: 0, 地形不利: -1, 绝地受制: -2 });
const INIT_MOD = Object.freeze({ 偷袭得手: 2, 抢占先机: 1, 正常交锋: 0, 仓促遇袭: -2, 中伏受制: -3 });
const FOE_STATE_MOD = Object.freeze({ 正常: 0, 轻敌大意: 2, 分心受制: 2, 死战狂暴: -1 });
const TACTIC_META = Object.freeze({
  常规交锋: { mod: 0, atkScale: 1, defScale: 1, label: '常规交锋' },
  全力强攻: { mod: 1, atkScale: 1.25, defScale: 1.25, label: '全力强攻（敌我伤损放大，魂力消耗加倍）' },
  游斗蓄势: { mod: 0, atkScale: 0.5, defScale: 0.55, poiseNext: 2, label: '游斗蓄势（本回合伤损减半，下回合蓄势 +2）' },
  死守硬抗: { mod: 1, atkScale: 0.2, defScale: 0.45, label: '死守硬抗（放弃强攻，大幅压低自身伤损）' },
  底牌杀器: { mod: 1, atkScale: 1.35, defScale: 1.1, label: '底牌杀器（倾力一击）' },
  强行突围: { mod: 0, atkScale: 0, defScale: 0.7, escape: true, label: '强行突围（专掷脱离战场检定）' },
});

function roll2d10(rand = Math.random) {
  const d1 = 1 + Math.floor(rand() * 10);
  const d2 = 1 + Math.floor(rand() * 10);
  const crit = d1 === 10 && d2 === 10 ? 2 : d1 === 1 && d2 === 1 ? -2 : 0;
  return { d1, d2, sum: d1 + d2, crit, total: d1 + d2 + crit };
}

/** 真随机生成《本轮对抗骰检定》（仅在交战中或主动下达战术时提供 2d10 交锋档位与伤损参考，无防口胡硬回滚） */
function rollBattleVerdict(stat, opts = {}) {
  const rand = typeof opts.rand === 'function' ? opts.rand : Math.random;
  const userText = String(opts.userText || '');
  const part = (stat && stat.时空 && stat.时空.当前部) || '斗1';
  const H = (stat && stat.主角) || {};
  const B = (stat && stat.战斗) || {};
  const heroP = (H.战力 && H.战力.实战) || calcPersonPower(H, part).实战;

  // 确定主目标对手（仅从 战斗.对手 或明确指定的 战斗.战术.目标 取，绝不扫聊天关键词猜敌）
  let oppName = opts.targetName || null;
  let oppObj = null;
  let linkedNpc = null;
  const oppEntries = entriesOf(B.对手);
  if (oppEntries.length) {
    const picked = (B.战术 && B.战术.目标 && B.对手[B.战术.目标]) ? [B.战术.目标, B.对手[B.战术.目标]]
      : oppEntries.slice().sort((a, b) => ((b[1].战力 && b[1].战力.实战) || 0) - ((a[1].战力 && a[1].战力.实战) || 0))[0];
    [oppName, oppObj] = picked;
    linkedNpc = oppObj && oppObj.档案 && stat.人物 ? stat.人物[oppObj.档案] : null;
  } else if (B.战术 && B.战术.目标 && stat && stat.人物 && stat.人物[B.战术.目标]) {
    oppName = B.战术.目标;
    linkedNpc = stat.人物[oppName];
  } else if (opts.ambushNpc && stat && stat.人物 && stat.人物[opts.ambushNpc]) {
    oppName = opts.ambushNpc;
    linkedNpc = stat.人物[oppName];
  }

  if (!oppObj && !linkedNpc) return null;

  const foeProfile = linkedNpc || oppObj;
  const foeP = (oppObj && oppObj.战力 && oppObj.战力.实战)
    || (linkedNpc && linkedNpc.战力 && linkedNpc.战力.实战)
    || calcPersonPower(foeProfile, part).实战;
  const manualKiller = !!(B.战术 && B.战术.指令 === '底牌杀器');

  // 碾压低两阶以上的对手（>= 50 倍且非神级对手）：免掷骰直接给出摧枯拉朽参考
  if (heroP / Math.max(1, foeP) >= 50 && lifeTierOf(foeProfile, part) === 0) {
    return {
      模式: '碾压清场',
      回合: (Number(B.回合) || 0) + 1,
      我方名: H.姓名 || '主角',
      敌方名: oppName,
      我方战力: heroP,
      敌方战力: foeP,
      倍率文本: comparePower(heroP, foeP).倍率文本,
      战术: '碾压出手',
      我方骰: null,
      敌方骰: null,
      修正明细: [`实战战力碾压超 50 倍（${fmtPower(heroP)} vs ${fmtPower(foeP)}），免检定一合制敌`],
      净胜点: 20,
      档位: '摧枯拉朽',
      敌方扣血: [50, 100],
      我方扣血: [0, 0],
      使用杀器: null,
      主动杀器: false,
    };
  }

  const tacKey = (B.战术 && TACTIC_META[B.战术.指令]) ? B.战术.指令 : (opts.forceEscape ? '强行突围' : '常规交锋');
  const tac = TACTIC_META[tacKey];
  const weapon = resolveDisposableWeapon(stat, B.战术 && B.战术.杀器, userText);
  const effHeroP = weapon ? Math.max(heroP, weapon.峰值) : heroP;

  const cmp = comparePower(effHeroP, foeP);
  const mods = [];
  let myMod = 0;

  // 1. 战力对数修正 ΔP
  mods.push(`战力比 ${cmp.倍率文本}（ΔP ${cmp.骰点修正 >= 0 ? '+' + cmp.骰点修正 : cmp.骰点修正}）`);
  if (weapon) mods.push(`动用${weapon.类别}「${weapon.名称}」（峰值 ${fmtPower(weapon.峰值)}）`);

  // 2. 脚本确定性态势：血脉压制/威压、属性/极致克制、参战人数围攻、做减求空空度、游斗蓄势、战术修正
  const press = oppObj && oppObj.血脉压制;
  if (press && press.方向) {
    const pm = press.威压 ? 1 : Math.min(3, Math.max(1, press.阶差 || 1));
    if (press.方向 === '我压彼') { myMod += pm; mods.push(`血脉${press.威压 ? '威压' : '压制'} +${pm}`); }
    else { myMod -= pm; mods.push(`受敌血脉${press.威压 ? '威压' : '压制'} -${pm}`); }
  }
  const attr = calcAttrMod(H, foeProfile);
  if (attr.mod !== 0) { myMod += attr.mod; mods.push(...attr.notes); }

  const allyCnt = 1 + (Array.isArray(B.我方) ? B.我方.filter((n) => n && n !== H.姓名).length : 0);
  const foeCnt = Math.max(1, oppEntries.length);
  if (allyCnt > foeCnt) { const m = Math.min(3, allyCnt - foeCnt); myMod += m; mods.push(`我方${allyCnt}打${foeCnt}合击 +${m}`); }
  else if (foeCnt > allyCnt) { const m = Math.min(3, foeCnt - allyCnt); myMod -= m; mods.push(`以${allyCnt}敌${foeCnt}受围 -${m}`); }

  if (stat && stat.叙事核心 && stat.叙事核心.核心 === '做减求空' && isNum(stat.叙事核心.空度) && stat.叙事核心.空度 >= 25) {
    const km = Math.min(3, Math.floor(stat.叙事核心.空度 / 30));
    if (km > 0) { myMod += km; mods.push(`做减求空·澄明破绽 +${km}`); }
  }
  if (isNum(B.蓄势) && B.蓄势 > 0) {
    const poise = clampN(B.蓄势, 0, 4);
    myMod += poise;
    mods.push(`上回合游斗蓄势 +${poise}`);
  }
  if (tac.mod !== 0) { myMod += tac.mod; mods.push(`${tacKey} +${tac.mod}`); }

  // 3. 受控剧情态势枚举（先手仅第 1 回合有效）
  const sit = B.态势 || {};
  const roundNo = (Number(B.回合) || 0) + 1;
  const terM = TERRAIN_MOD[sit.地利] || 0;
  if (terM !== 0) { myMod += terM; mods.push(`地利·${sit.地利} ${terM > 0 ? '+' + terM : terM}`); }
  if (roundNo === 1) {
    const iniM = INIT_MOD[sit.先手] || 0;
    if (iniM !== 0) { myMod += iniM; mods.push(`首合先手·${sit.先手} ${iniM > 0 ? '+' + iniM : iniM}`); }
  }
  const fsM = FOE_STATE_MOD[sit.敌方状态] || 0;
  if (fsM !== 0) { myMod += fsM; mods.push(`敌方${sit.敌方状态} ${fsM > 0 ? '+' + fsM : fsM}`); }

  const myRoll = roll2d10(rand);
  const foeRoll = roll2d10(rand);

  // 分支 A：法则破防绝世暗器（如观音有泪奇袭一级神千仞雪）
  if (weapon && weapon.法则破防 && cmp.骰点修正 <= -6) {
    const spiritLv = SPIRIT_REALMS.indexOf((H.精神力 && H.精神力.境界) || '');
    const eyeMod = (H.精神力 && H.精神力.神识 ? 4 : Math.max(0, spiritLv - 2)) + (FOE_STATE_MOD[sit.敌方状态] || 0) + (roundNo === 1 ? 2 : 0);
    const foeGuard = lifeTierOf(foeProfile, part) >= 2 ? 6 : lifeTierOf(foeProfile, part) >= 1 ? 3 : 1;
    const pierceNet = (myRoll.total + eyeMod) - (foeRoll.total + foeGuard);
    mods.push(`法则破防穿透检定（精神瞳术修正 +${eyeMod} vs 敌护体警觉 +${foeGuard}）`);
    const foeIsGod = lifeTierOf(foeProfile, part) >= 1;
    const hit = pierceNet >= 0;
    return {
      模式: '法则破防',
      回合: roundNo,
      我方名: H.姓名 || '主角',
      敌方名: oppName,
      我方战力: heroP,
      敌方战力: foeP,
      倍率文本: cmp.倍率文本,
      战术: `${tacKey}·${weapon.名称}`,
      我方骰: myRoll,
      敌方骰: foeRoll,
      修正明细: mods,
      净胜点: pierceNet,
      档位: hit ? '破防重创' : '破防偏斜',
      敌方扣血: hit ? [15, 32] : [0, 5],
      敌方最低气血: foeIsGod ? 50 : 1,
      我方扣血: hit ? [0, 20] : [15, 45],
      使用杀器: weapon,
      主动杀器: manualKiller,
      下轮蓄势: 0,
    };
  }

  // 分支 B：强行突围 或 战力悬殊超 30 倍（净差距 <= -12）→ 转为「生机/脱身检定」
  const totalAdv = cmp.骰点修正 + myMod;
  if (tac.escape || totalAdv <= -12) {
    let escMod = clampN(Math.round(totalAdv * 0.25), -6, 4);
    const activeW = activeSoul(H);
    if (activeW && /敏攻|空间|飞行/u.test(`${activeW.系别 || ''} ${(activeW.属性 || []).map((a) => a.名称).join(' ')}`)) {
      escMod += 2;
      mods.push('敏攻/空间机动突围 +2');
    }
    if (/鬼影迷踪|瞬移|空间传送|瀚海乾坤罩|隐身/u.test(Object.keys(H.功法 || {}).join(' ') + ' ' + userText)) {
      escMod += 2;
      mods.push('身法秘宝掩护 +2');
    }
    const escNet = (myRoll.total + escMod) - foeRoll.total;
    let tier, myLoss;
    if (escNet >= 2) { tier = '脱身成功'; myLoss = [0, 18]; }
    else if (escNet >= -4) { tier = '苦撑周旋'; myLoss = [12, 35]; }
    else { tier = '突围受创'; myLoss = [30, 75]; }
    if (!tac.escape) mods.push('实力悬殊超 30 倍：自动转为生机脱身检定');
    return {
      模式: '脱身检定',
      回合: roundNo,
      我方名: H.姓名 || '主角',
      敌方名: oppName,
      我方战力: effHeroP,
      敌方战力: foeP,
      倍率文本: cmp.倍率文本,
      战术: tac.escape ? '强行突围' : '绝境周旋',
      我方骰: myRoll,
      敌方骰: foeRoll,
      修正明细: mods,
      净胜点: escNet,
      档位: tier,
      敌方扣血: [0, 3],
      我方扣血: myLoss,
      使用杀器: weapon,
      主动杀器: manualKiller,
      下轮蓄势: 0,
    };
  }

  // 分支 C：常规 2d10 正面对抗检定
  let net = (myRoll.total + totalAdv) - foeRoll.total;
  if (cmp.骰点修正 <= -6) net = Math.min(net, 3);
  else if (cmp.骰点修正 <= -4) net = Math.min(net, 8);

  let tier, foeLoss, myLoss;
  if (net >= 9) {
    tier = '摧枯拉朽'; foeLoss = [35, 100]; myLoss = [0, 5];
  } else if (net >= 4) {
    tier = '占优破防'; foeLoss = [15, 35]; myLoss = [0, 10];
  } else if (net >= -3) {
    tier = '均势互换'; foeLoss = [5, 18]; myLoss = [5, 18];
  } else if (net >= -8) {
    tier = '受挫挂彩'; foeLoss = [0, 10]; myLoss = [15, 35];
  } else {
    tier = '溃败重创'; foeLoss = [0, 5]; myLoss = [35, 85];
  }

  const scaleRange = ([lo, hi], k) => [Math.round(lo * k), Math.min(100, Math.round(hi * k))];
  foeLoss = scaleRange(foeLoss, tac.atkScale);
  myLoss = scaleRange(myLoss, tac.defScale);

  return {
    模式: '正面对抗',
    回合: roundNo,
    我方名: H.姓名 || '主角',
    敌方名: oppName,
    我方战力: effHeroP,
    敌方战力: foeP,
    倍率文本: cmp.倍率文本,
    战术: tacKey,
    我方骰: myRoll,
    敌方骰: foeRoll,
    修正明细: mods,
    净胜点: net,
    档位: tier,
    敌方扣血: foeLoss,
    我方扣血: myLoss,
    使用杀器: weapon,
    主动杀器: manualKiller,
    下轮蓄势: tac.poiseNext ? clampN((Number(B.蓄势) || 0) + tac.poiseNext, 0, 4) : 0,
  };
}

/** 构造注入发前系统提示词的《本轮对抗骰检定》叙事参考文本（无锁血、无禁杀、无禁收战、无战斗审查） */
function formatVerdictPrompt(v) {
  if (!v) return '';
  const diceLine = v.我方骰 && v.敌方骰
    ? `我方 2d10 [${v.我方骰.d1}+${v.我方骰.d2}${v.我方骰.crit ? (v.我方骰.crit > 0 ? ' 双十大运+2' : ' 双一失手-2') : ''}] vs 敌方 2d10 [${v.敌方骰.d1}+${v.敌方骰.d2}${v.敌方骰.crit ? (v.敌方骰.crit > 0 ? ' +2' : ' -2') : ''}]｜净胜点 ${v.净胜点 >= 0 ? '+' + v.净胜点 : v.净胜点}`
    : '战力悬殊免检定';
  const lines = [
    '<本轮对抗骰检定>',
    `【2d10 交锋对抗骰 · 第 ${v.回合} 回合 · ${v.模式}】`,
    `- 对阵：${v.我方名}（实战战力 ${fmtPower(v.我方战力)}） vs ${v.敌方名}（实战战力 ${fmtPower(v.敌方战力)}，战力比 ${v.倍率文本}）｜战术：${v.战术}`,
    `- 掷骰：${diceLine}`,
    `- 修正：${(v.修正明细 || []).join('；')}`,
    `- 本合交锋档位：【${v.档位}】（参考伤损幅度：敌方气血约 −${v.敌方扣血[0]}%～${v.敌方扣血[1]}%${v.敌方最低气血 ? `［真神神躯建议保底 ${v.敌方最低气血}%］` : ''}，我方气血约 −${v.我方扣血[0]}%～${v.我方扣血[1]}%）。`,
    '- 叙事与收战说明：若本轮剧情双方确实继续交手，请参考上述对抗骰档位与战力比描写攻防起伏及资源伤势变化；若本轮剧情双方已分出胜负、突围脱身、停手罢战、议和或转入日常赶路，直接将 /战斗/交战中 设为 false 并清空 /战斗/对手 即可，非交手场景无需扣减气血。',
  ];
  if (v.使用杀器) {
    lines.push(`- 底牌消耗提醒：若本轮实际激发了「${v.使用杀器.名称}」，请同步扣减其库存数量${v.使用杀器.耗空魂力 ? '并将主角魂力清零' : ''}。`);
  }
  lines.push('</本轮对抗骰检定>');
  return lines.join('\n');
}

// ───────── 4. settleBattleDice：对抗骰纯记账（推进回合/蓄势、主动杀器弹药核销；零气血回滚、零禁杀、零禁收战） ─────────
function settleBattleDice(prev, next, verdict) {
  if (!next || !isObj(next.主角) || !isObj(next.战斗)) return null;
  const H = next.主角;
  const prevH = (prev && prev.主角) || {};
  const B = next.战斗;
  const prevB = (prev && prev.战斗) || {};
  if (!verdict) {
    B.裁决 = null;
    return null;
  }

  const hpField = (next.时空 && next.时空.时层 === '虚拟世界') ? '投影气血' : '气血';
  const getHp = (p) => {
    const r = (p && p.资源) || {};
    return isNum(r[hpField]) ? r[hpField] : isNum(r.气血) ? r.气血 : 100;
  };

  // 判断本轮是否实际发生了交手（仍处于交战中，或收战当轮有人受损/被击败离场）；若是日常赶路/和平停手收战则不挂骰点卡、不扣弹药
  let fought = !!B.交战中;
  if (!fought) {
    const oppName = verdict.敌方名;
    const heroHurt = getHp(H) < getHp(prevH);
    const prevOpp = (prevB.对手 && prevB.对手[oppName]) || (prev && prev.人物 && prev.人物[oppName]) || null;
    const curOpp = (B.对手 && B.对手[oppName]) || (next.人物 && next.人物[oppName]) || null;
    const foeHurt = prevOpp && curOpp && getHp(curOpp) < getHp(prevOpp);
    const foeDefeated = !!(oppName && prev && prev.人物 && (oppName in prev.人物) && !(oppName in (next.人物 || {})));
    fought = !!(heroHurt || foeHurt || foeDefeated);
  }

  B.战术 = null;
  if (!fought) {
    B.回合 = 0;
    B.蓄势 = 0;
    B.裁决 = null;
    return null;
  }

  // 玩家主动在战术面板选定「底牌杀器」且本轮确实开打时，若 AI 漏扣库存则顺手核销 1 枚
  const wp = verdict.主动杀器 ? verdict.使用杀器 : null;
  if (wp) {
    if (wp.库存路径 === '定装炮弹') {
      const prevCnt = (prevH.装备 && prevH.装备.定装炮弹 && prevH.装备.定装炮弹[wp.名称] && prevH.装备.定装炮弹[wp.名称].数量) || 0;
      const curSh = H.装备 && H.装备.定装炮弹 && H.装备.定装炮弹[wp.名称];
      if (curSh && curSh.数量 >= prevCnt && prevCnt > 0) {
        curSh.数量 = prevCnt - 1;
        if (curSh.数量 <= 0) delete H.装备.定装炮弹[wp.名称];
      }
    } else if (wp.库存路径 === '行囊') {
      const prevCnt = (prev && prev.行囊 && prev.行囊[wp.名称] && prev.行囊[wp.名称].数量) || 0;
      const curIt = next.行囊 && next.行囊[wp.名称];
      if (curIt && curIt.数量 >= prevCnt && prevCnt > 0) {
        curIt.数量 = prevCnt - 1;
        if (curIt.数量 <= 0) delete next.行囊[wp.名称];
      }
    }
    if (wp.耗空魂力 && H.资源 && H.资源.魂力 > 0) {
      H.资源.魂力 = 0;
    }
  }

  if (B.交战中) {
    B.回合 = verdict.回合;
    B.蓄势 = verdict.下轮蓄势 || 0;
  } else {
    B.回合 = 0;
    B.蓄势 = 0;
  }
  B.裁决 = JSON.parse(JSON.stringify(verdict));
  return null;
}

/* 气运 · 共用规则（纯函数，不碰 DOM、不碰宿主）
 * 开局建档（选词条、听天由命、死劫期限、写进变量）和金手指（抽奖 / 签到换出词条）共用。
 * 依赖：共用/规则.js（fmtDate、splitKey、dayNo、keyOfDay、addDays）；词条库 LUCK_LIB 由调用方传入
 *      （构建时 共用/气运词条库.js 定义 const LUCK_LIB，和本文件拼在同一作用域）。
 * 规则出处：设计决定 §24.3；气运金手指/审查记录.md 第一段 A1、A3、Q5。
 * 词条对象照 Gemini 词条库的字段：名称 品阶 类别 适用 简介 效果 代价 晋阶 化解 死劫{条件,预警,期限规则} 互斥 风味。
 */

const LUCK_TIERS = Object.freeze(['彩', '金', '红', '紫', '黄', '白', '厄', '绝']);
const LUCK_POS_TIERS = Object.freeze(['彩', '金', '红', '紫', '黄', '白']);
const LUCK_TYPES = Object.freeze(['人类魂师', '魂兽', '神祇']);
const LUCK_CATS = Object.freeze(['命格', '体质', '血脉', '机缘', '心性']);
const LUCK_FITS = Object.freeze(['通用', '人类魂师', '魂兽', '神祇']);
const LUCK_WORKSHOP_VAR = '斗罗工坊气运';
const LUCK_WORKSHOP_LS = 'dl-workshop-luck:v1';
const LUCK_BUILTIN_PACK = '原版';
// 开局：正面基础 3 个名额；每背一个厄运 +1；厄运最多 3 个；开局彩最多 1、金最多 2
const LUCK_OPEN = Object.freeze({ 基础: 3, 厄运: 3, 彩: 1, 金: 2 });
// 听天由命抽正面时的品阶权重
const LUCK_WEIGHT = Object.freeze({ 彩: 1, 金: 3, 红: 6, 紫: 10, 黄: 12, 白: 12 });

const isLuckBad = (e) => !!e && (e.品阶 === '厄' || e.品阶 === '绝');
const luckFits = (e, type) => !!e && (e.适用.includes('通用') || e.适用.includes(type));
const luckTierRank = (t) => { const i = LUCK_TIERS.indexOf(t); return i < 0 ? LUCK_TIERS.length : i; };
const luckCharLen = (s) => [...String(s || '')].length;

function luckHostWin(win) {
  if (win && typeof win === 'object') return win;
  try {
    if (typeof window !== 'undefined') {
      if (window.parent && window.parent !== window && window.parent.document) return window.parent;
      return window;
    }
  } catch (_) {
    if (typeof window !== 'undefined') return window;
  }
  return null;
}

/** 校验单条工坊气运词条（契约 #11 §2）：严禁与原版重名，返回 { ok, item?, why? } */
function validateLuckItem(raw, builtinNames) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, why: '词条须为对象' };
  const name = typeof raw.名称 === 'string' ? raw.名称.trim() : '';
  const nLen = luckCharLen(name);
  if (!nLen || nLen > 8 || /[\s/]/u.test(name)) return { ok: false, why: '词条名称须为 1~8 字且不含空白或斜杠' };
  if (builtinNames && builtinNames.has(name)) return { ok: false, why: `词条「${name}」与原版词条重名` };

  const tier = typeof raw.品阶 === 'string' ? raw.品阶.trim() : '';
  if (!LUCK_TIERS.includes(tier)) return { ok: false, why: `「${name}」品阶无效：${tier}` };

  const cat = typeof raw.类别 === 'string' ? raw.类别.trim() : '';
  if (!LUCK_CATS.includes(cat)) return { ok: false, why: `「${name}」类别无效：${cat}` };

  if (!Array.isArray(raw.适用) || !raw.适用.length) return { ok: false, why: `「${name}」适用须为非空数组` };
  const fits = [];
  for (const x of raw.适用) {
    const s = typeof x === 'string' ? x.trim() : '';
    if (!LUCK_FITS.includes(s)) return { ok: false, why: `「${name}」适用项无效：${s}` };
    if (!fits.includes(s)) fits.push(s);
  }

  const brief = typeof raw.简介 === 'string' ? raw.简介.trim() : '';
  if (!brief || luckCharLen(brief) > 28) return { ok: false, why: `「${name}」简介须为 1~28 字` };

  const eff = typeof raw.效果 === 'string' ? raw.效果.trim() : '';
  if (!eff || luckCharLen(eff) > 80) return { ok: false, why: `「${name}」效果须为 1~80 字` };

  const bad = tier === '厄' || tier === '绝';
  let cost = null;
  if (raw.代价 != null && raw.代价 !== '') {
    if (typeof raw.代价 !== 'string') return { ok: false, why: `「${name}」代价须为字符串或 null` };
    const c = raw.代价.trim();
    if (!c || luckCharLen(c) > 60) return { ok: false, why: `「${name}」代价须为 1~60 字` };
    cost = c;
  }
  if (bad && !cost) return { ok: false, why: `「${name}」为厄/绝品阶，代价必填` };

  let promo = null;
  if (raw.晋阶 != null) {
    if (bad || tier === '彩') return { ok: false, why: `「${name}」（${tier}阶）晋阶须为 null` };
    if (typeof raw.晋阶 !== 'object' || Array.isArray(raw.晋阶)) return { ok: false, why: `「${name}」晋阶须为对象或 null` };
    const cond = typeof raw.晋阶.条件 === 'string' ? raw.晋阶.条件.trim() : '';
    const nextEff = typeof raw.晋阶.晋阶后效果 === 'string' ? raw.晋阶.晋阶后效果.trim() : '';
    let nextName = null;
    if (raw.晋阶.晋阶后名称 != null && raw.晋阶.晋阶后名称 !== '') {
      if (typeof raw.晋阶.晋阶后名称 !== 'string') return { ok: false, why: `「${name}」晋阶后名称须为字符串或 null` };
      nextName = raw.晋阶.晋阶后名称.trim();
      if (!nextName || luckCharLen(nextName) > 8 || /[\s/]/u.test(nextName)) return { ok: false, why: `「${name}」晋阶后名称须为 1~8 字` };
    }
    if (!cond || luckCharLen(cond) > 40) return { ok: false, why: `「${name}」晋阶条件须为 1~40 字` };
    if (!nextEff || luckCharLen(nextEff) > 80) return { ok: false, why: `「${name}」晋阶后效果须为 1~80 字` };
    promo = { 条件: cond, 晋阶后名称: nextName, 晋阶后效果: nextEff };
  }

  let resolve = null;
  if (bad) {
    if (!raw.化解 || typeof raw.化解 !== 'object' || Array.isArray(raw.化解)) return { ok: false, why: `「${name}」化解条件必填` };
    const cond = typeof raw.化解.条件 === 'string' ? raw.化解.条件.trim() : '';
    if (!cond || luckCharLen(cond) > 40) return { ok: false, why: `「${name}」化解条件须为 1~40 字` };
    resolve = { 条件: cond };
  } else if (raw.化解 != null) {
    return { ok: false, why: `「${name}」正面词条化解须为 null` };
  }

  let doom = null;
  if (tier === '绝') {
    if (!raw.死劫 || typeof raw.死劫 !== 'object' || Array.isArray(raw.死劫)) return { ok: false, why: `「${name}」绝阶死劫必填` };
    const cond = typeof raw.死劫.条件 === 'string' ? raw.死劫.条件.trim() : '';
    if (!cond || luckCharLen(cond) > 40) return { ok: false, why: `「${name}」死劫条件须为 1~40 字` };
    if (!Array.isArray(raw.死劫.预警) || raw.死劫.预警.length !== 3) return { ok: false, why: `「${name}」死劫预警须为 3 段文本` };
    const warns = [];
    for (const w of raw.死劫.预警) {
      const ws = typeof w === 'string' ? w.trim() : '';
      if (!ws || luckCharLen(ws) > 40) return { ok: false, why: `「${name}」死劫预警每段须为 1~40 字` };
      warns.push(ws);
    }
    let rule = null;
    if (raw.死劫.期限规则 != null) {
      const rr = raw.死劫.期限规则;
      if (typeof rr !== 'object' || Array.isArray(rr)) return { ok: false, why: `「${name}」死劫期限规则须为对象或 null` };
      if (rr.类型 !== '年龄' && rr.类型 !== '开局后') return { ok: false, why: `「${name}」死劫期限规则类型无效` };
      const val = Number(rr.值);
      if (!Number.isInteger(val) || val <= 0) return { ok: false, why: `「${name}」死劫期限规则值须为正整数` };
      rule = { 类型: rr.类型, 值: val };
    }
    doom = { 条件: cond, 预警: warns, 期限规则: rule };
  } else if (raw.死劫 != null) {
    return { ok: false, why: `「${name}」非绝阶死劫须为 null` };
  }

  const clash = [];
  if (raw.互斥 != null) {
    if (!Array.isArray(raw.互斥) || raw.互斥.length > 8) return { ok: false, why: `「${name}」互斥须为不超过 8 项的数组` };
    for (const x of raw.互斥) {
      const s = typeof x === 'string' ? x.trim() : '';
      if (!s || luckCharLen(s) > 8) return { ok: false, why: `「${name}」互斥项须为 1~8 字` };
      if (s !== name && !clash.includes(s)) clash.push(s);
    }
  }

  let flavor = '';
  if (raw.风味 != null && raw.风味 !== '') {
    if (typeof raw.风味 !== 'string') return { ok: false, why: `「${name}」风味须为字符串` };
    flavor = raw.风味.trim();
    if (luckCharLen(flavor) > 40) return { ok: false, why: `「${name}」风味不超过 40 字` };
  }

  const item = {
    名称: name, 品阶: tier, 类别: cat, 适用: fits, 简介: brief, 效果: eff, 代价: cost,
    晋阶: promo, 化解: resolve, 死劫: doom, 互斥: clash,
  };
  if (flavor) item.风味 = flavor;
  return { ok: true, item };
}

/** 校验一个工坊气运词条包：{ key?, 包名, 词条: [...] } */
function validateLuckPack(raw, builtinNames) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, why: '气运包须为对象', errors: ['气运包须为对象'] };
  const packName = [...String(raw.包名 || raw.作品名 || raw.key || '').trim()].slice(0, 24).join('');
  if (!packName || packName === LUCK_BUILTIN_PACK || packName === '全部') {
    return { ok: false, why: '包名无效或与保留名冲突', errors: ['包名无效或与保留名冲突'] };
  }
  if (!Array.isArray(raw.词条) || !raw.词条.length) {
    return { ok: false, why: `「${packName}」词条列表为空`, errors: [`「${packName}」词条列表为空`] };
  }
  const items = [], errors = [], seen = new Set();
  for (const it of raw.词条) {
    const r = validateLuckItem(it, builtinNames);
    if (!r.ok) { errors.push(r.why); continue; }
    if (seen.has(r.item.名称)) { errors.push(`「${r.item.名称}」在包内重复`); continue; }
    seen.add(r.item.名称);
    items.push(r.item);
  }
  if (!items.length) return { ok: false, why: errors[0] || `「${packName}」没有有效词条`, errors };
  return {
    ok: true,
    pack: {
      key: String(raw.key || packName).trim(),
      包名: packName,
      词条: items,
      作品: raw.作品 || null,
      作品名: raw.作品名 || packName,
      版本: raw.版本 || 1,
      角色: raw.角色 ? String(raw.角色).trim() : '',
    },
    errors,
  };
}

function luckCurrentCharCandidates(win) {
  const W = luckHostWin(win);
  const out = new Set();
  const add = (v) => { if (v != null && String(v).trim()) out.add(String(v).trim()); };
  try { if (typeof getCurrentCharacterName === 'function') add(getCurrentCharacterName()); } catch (_) { /* ignore */ }
  try { if (W && typeof W.getCurrentCharacterName === 'function') add(W.getCurrentCharacterName()); } catch (_) { /* ignore */ }
  try {
    const c = W && W.SillyTavern && typeof W.SillyTavern.getContext === 'function' ? W.SillyTavern.getContext() : null;
    if (c) {
      add(c.name2);
      if (c.characterId != null) {
        add(c.characterId);
        const ch = Array.isArray(c.characters) ? c.characters[c.characterId] : null;
        if (ch) { add(ch.name); add(ch.avatar); }
      }
    }
  } catch (_) { /* ignore */ }
  return out;
}

/** 读取宿主全局变量“斗罗工坊气运”（localStorage 兜底）+ DLExt 注册的气运包，并按角色过滤 */
function readWorkshopLuckRows(win) {
  const W = luckHostWin(win);
  let rows = null;
  const tryGet = (fn) => {
    if (typeof fn !== 'function') return null;
    try {
      const v = fn({ type: 'global' });
      return v && Array.isArray(v[LUCK_WORKSHOP_VAR]) ? v[LUCK_WORKSHOP_VAR] : null;
    } catch (_) { return null; }
  };
  rows = tryGet(typeof getVariables === 'function' ? getVariables : null)
    || tryGet(W && W.getVariables)
    || (W && W.Mvu && typeof W.Mvu.getMvuData === 'function' ? (() => {
      try { const v = W.Mvu.getMvuData({ type: 'global' }); return v && Array.isArray(v[LUCK_WORKSHOP_VAR]) ? v[LUCK_WORKSHOP_VAR] : null; } catch (_) { return null; }
    })() : null);

  if ((!rows || !rows.length) && W && W.localStorage) {
    try {
      const raw = W.localStorage.getItem(LUCK_WORKSHOP_LS);
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed)) rows = parsed;
      else if (parsed && Array.isArray(parsed.packs)) rows = parsed.packs;
    } catch (_) { /* ignore */ }
  }

  const list = Array.isArray(rows) ? rows.slice() : [];
  const extLuck = W && W.__DL_EXT__ && W.__DL_EXT__.luck;
  if (extLuck && typeof extLuck.values === 'function') {
    for (const rec of extLuck.values()) {
      if (rec && !rec.destroyed && rec.pack) list.push(rec.pack);
    }
  }

  const chars = luckCurrentCharCandidates(W);
  return list.filter((r) => {
    if (!r || typeof r !== 'object') return false;
    const role = r.角色 != null ? String(r.角色).trim() : '';
    if (role && chars.size && !chars.has(role)) return false;
    return true;
  });
}

/** 把工坊气运包合并到原版词条库（不改动原版 LUCK_LIB 对象；原版 115 条永不被覆盖） */
function mergeWorkshopLuck(baseLib, rawRows, baseNotes) {
  const baseItems = (baseLib && Array.isArray(baseLib.词条)) ? baseLib.词条 : [];
  const builtinNames = new Set(baseItems.map((e) => e.名称));
  const notes = Object.assign({}, baseNotes || {});
  for (const e of baseItems) {
    if (!notes[e.名称]) {
      notes[e.名称] = e.死劫 ? { 简介: e.简介, 预警: e.死劫.预警 } : { 简介: e.简介 };
    }
  }
  const rows = Array.isArray(rawRows) ? rawRows : [];
  if (!rows.length) {
    return {
      lib: baseLib,
      notes,
      packs: [{ key: LUCK_BUILTIN_PACK, 包名: LUCK_BUILTIN_PACK, count: baseItems.length, builtin: true }],
      packOf: new Map(baseItems.map((e) => [e.名称, LUCK_BUILTIN_PACK])),
      errors: [],
    };
  }

  const taken = new Set(builtinNames);
  const packOf = new Map(baseItems.map((e) => [e.名称, LUCK_BUILTIN_PACK]));
  const merged = baseItems.slice();
  const packs = [{ key: LUCK_BUILTIN_PACK, 包名: LUCK_BUILTIN_PACK, count: baseItems.length, builtin: true }];
  const packIndex = new Map();
  const errors = [];

  for (const raw of rows) {
    const v = validateLuckPack(raw, builtinNames);
    if (!v.ok) { errors.push(...v.errors); continue; }
    if (v.errors.length) errors.push(...v.errors);
    const pName = v.pack.包名;
    let added = 0;
    for (const it of v.pack.词条) {
      if (taken.has(it.名称)) { errors.push(`「${it.名称}」与其他词条包重名，已跳过`); continue; }
      taken.add(it.名称);
      const copy = { ...it };
      Object.defineProperty(copy, '_pack', { value: pName, enumerable: false });
      merged.push(copy);
      packOf.set(it.名称, pName);
      notes[it.名称] = it.死劫 ? { 简介: it.简介, 预警: it.死劫.预警, 包名: pName } : { 简介: it.简介, 包名: pName };
      added += 1;
    }
    if (added > 0) {
      if (packIndex.has(pName)) {
        packs[packIndex.get(pName)].count += added;
      } else {
        packIndex.set(pName, packs.length);
        packs.push({ key: v.pack.key || pName, 包名: pName, count: added, builtin: false });
      }
    }
  }

  if (merged.length === baseItems.length) {
    return { lib: baseLib, notes, packs, packOf, errors };
  }
  const lib = { ...baseLib, 词条: merged };
  Object.defineProperty(lib, '_packOf', { value: packOf, enumerable: false });
  Object.defineProperty(lib, '_packs', { value: packs, enumerable: false });
  return { lib, notes, packs, packOf, errors };
}

function luckPackOf(lib, name) {
  if (lib && lib._packOf && typeof lib._packOf.get === 'function') return lib._packOf.get(name) || LUCK_BUILTIN_PACK;
  return LUCK_BUILTIN_PACK;
}

function getLuckPacks(baseLib, win) {
  const lib = getLuckLib(baseLib, win);
  if (lib && Array.isArray(lib._packs)) return lib._packs;
  const n = lib && Array.isArray(lib.词条) ? lib.词条.length : 0;
  return [{ key: LUCK_BUILTIN_PACK, 包名: LUCK_BUILTIN_PACK, count: n, builtin: true }];
}

function getLuckLib(baseLib, win) {
  const W = luckHostWin(win);
  if (!baseLib) {
    return W && W.__DL_LUCK__ && typeof W.__DL_LUCK__.lib === 'function' ? W.__DL_LUCK__.lib() : null;
  }
  if (W && W.__DL_LUCK__ && W.__DL_LUCK__._base === baseLib && typeof W.__DL_LUCK__.lib === 'function') {
    return W.__DL_LUCK__.lib();
  }
  const rows = readWorkshopLuckRows(W);
  if (!rows.length) return baseLib;
  return mergeWorkshopLuck(baseLib, rows).lib;
}

function getLuckNotes(baseNotes, win) {
  const W = luckHostWin(win);
  if (W && W.__DL_LUCK__ && typeof W.__DL_LUCK__.notes === 'function') {
    return Object.assign({}, baseNotes || {}, W.__DL_LUCK__.notes());
  }
  return baseNotes || {};
}

/** 在主窗口挂载 __DL_LUCK__ 与 DLLuckRebuild()，监听 dl-workshop-changed 自动重算并派发 dl-luck-changed */
function installLuckRuntime(win, baseLib, baseNotes) {
  const W = luckHostWin(win);
  if (!W || !baseLib) return null;
  if (W.__DL_LUCK__ && typeof W.__DL_LUCK__.detach === 'function') {
    try { W.__DL_LUCK__.detach(); } catch (_) { /* ignore */ }
  }
  let state = mergeWorkshopLuck(baseLib, readWorkshopLuckRows(W), baseNotes);
  function rebuild(opts) {
    state = mergeWorkshopLuck(baseLib, readWorkshopLuckRows(W), baseNotes);
    if (!opts || opts.emit !== false) {
      try {
        const Ev = W.CustomEvent || W.Event;
        if (typeof W.dispatchEvent === 'function' && typeof Ev === 'function') {
          W.dispatchEvent(new Ev('dl-luck-changed'));
        }
      } catch (_) { /* ignore */ }
    }
    return state.lib;
  }
  const onWs = () => rebuild({ emit: true });
  try { if (typeof W.addEventListener === 'function') W.addEventListener('dl-workshop-changed', onWs); } catch (_) { /* ignore */ }
  const api = {
    _base: baseLib,
    rebuild,
    lib: () => state.lib,
    notes: () => state.notes,
    packs: () => state.packs,
    packOf: (name) => state.packOf.get(name) || LUCK_BUILTIN_PACK,
    errors: () => state.errors.slice(),
    validateItem: validateLuckItem,
    validatePack: validateLuckPack,
    detach() {
      try { if (typeof W.removeEventListener === 'function') W.removeEventListener('dl-workshop-changed', onWs); } catch (_) { /* ignore */ }
    },
  };
  W.__DL_LUCK__ = api;
  W.DLLuckRebuild = rebuild;
  return api;
}

const LUCK_MAPS = new WeakMap();
/** 名称 → 词条 */
function luckIndex(lib) {
  let m = LUCK_MAPS.get(lib);
  if (!m) { m = new Map(lib.词条.map((e) => [e.名称, e])); LUCK_MAPS.set(lib, m); }
  return m;
}

/** 已选词条的计数：pos 正面、neg 厄运、各品阶、cap 正面名额 */
function luckCounts(lib, names) {
  const by = luckIndex(lib);
  const c = { pos: 0, neg: 0, 彩: 0, 金: 0, 红: 0, 紫: 0, 黄: 0, 白: 0, 厄: 0, 绝: 0 };
  for (const n of names) {
    const e = by.get(n);
    if (!e) continue;
    if (isLuckBad(e)) c.neg += 1; else c.pos += 1;
    c[e.品阶] += 1;
  }
  c.cap = LUCK_OPEN.基础 + Math.min(c.neg, LUCK_OPEN.厄运);
  return c;
}

/** 和已选里哪一条互斥（双向查）；没有返回 null */
function luckClash(lib, names, e) {
  const by = luckIndex(lib);
  return names.find((n) => n !== e.名称 && ((e.互斥 || []).includes(n) || ((by.get(n) || {}).互斥 || []).includes(e.名称))) || null;
}

/** 年龄型死劫（审查 A1）：年龄不明，或已到 N−1 岁，开局就会应验——这条不给选。返回原因或 null */
function luckAgeBlock(e, age) {
  const rule = e && e.死劫 && e.死劫.期限规则;
  if (!rule || rule.类型 !== '年龄') return null;
  if (age == null || !Number.isFinite(age)) return `这条的死劫按年龄算，先在“身份”里填年龄`;
  if (age >= rule.值 - 1) return `主角已经 ${age} 岁，离 ${rule.值} 岁的死劫太近，开局就会应验`;
  return null;
}

/** 点一下这条能不能选 / 放下。ctx = { type: 主角类型, age: 年龄|null }。返回 { ok, why, remove } */
function luckCheck(lib, names, name, ctx) {
  const e = luckIndex(lib).get(name);
  if (!e) return { ok: false, why: '词条库里没有这一条' };
  if (names.includes(name)) {
    if (isLuckBad(e)) {
      const c = luckCounts(lib, names);
      if (c.pos > c.cap - 1) return { ok: false, why: `放下它会少一个名额：先放下一个正面词条（现在 ${c.pos}/${c.cap}）` };
    }
    return { ok: true, remove: true };
  }
  if (!luckFits(e, ctx.type)) return { ok: false, why: `这条只给${e.适用.join('、')}` };
  const age = luckAgeBlock(e, ctx.age);
  if (age) return { ok: false, why: age };
  const cl = luckClash(lib, names, e);
  if (cl) return { ok: false, why: `和「${cl}」互斥` };
  const c = luckCounts(lib, names);
  if (isLuckBad(e)) return c.neg >= LUCK_OPEN.厄运 ? { ok: false, why: `厄运词条最多 ${LUCK_OPEN.厄运} 个` } : { ok: true };
  if (c.pos >= c.cap) return { ok: false, why: c.neg < LUCK_OPEN.厄运 ? `正面名额满了（${c.pos}/${c.cap}）。再背一个厄运词条，就能多一个名额` : `正面名额满了（${c.pos}/${c.cap}）` };
  if (e.品阶 === '彩' && c.彩 >= LUCK_OPEN.彩) return { ok: false, why: `彩阶开局最多 ${LUCK_OPEN.彩} 个` };
  if (e.品阶 === '金' && c.金 >= LUCK_OPEN.金) return { ok: false, why: `金阶开局最多 ${LUCK_OPEN.金} 个` };
  return { ok: true };
}

/** 选上或放下；返回 { ok, why?, names: 新数组, added, entry } —— 不改传入的数组 */
function luckToggle(lib, names, name, ctx) {
  const r = luckCheck(lib, names, name, ctx);
  if (!r.ok) return { ok: false, why: r.why, names: names.slice() };
  const next = r.remove ? names.filter((n) => n !== name) : names.concat(name);
  return { ok: true, names: next, added: !r.remove, entry: luckIndex(lib).get(name) };
}

/** 听天由命（审查 Q5）：按主角类型过滤 → 勾了就先抽 1–2 个厄运 → 正面按品阶权重抽满名额；
 *  每一抽都过 luckCheck（互斥、彩 1 金 2、年龄型死劫）。rand 可传种子随机，测试用 */
function luckRandom(lib, ctx, withNeg, rand = Math.random, packFilter = null) {
  let names = [];
  const allowPack = typeof packFilter === 'function'
    ? packFilter
    : (packFilter && typeof packFilter.has === 'function')
      ? (e) => packFilter.has(luckPackOf(lib, e.名称))
      : Array.isArray(packFilter)
        ? (e) => packFilter.includes(luckPackOf(lib, e.名称))
        : null;
  const pool = lib.词条.filter((e) => luckFits(e, ctx.type) && (!allowPack || allowPack(e)));
  const okNow = (e) => !names.includes(e.名称) && luckCheck(lib, names, e.名称, ctx).ok;
  if (withNeg) {
    const k = 1 + Math.floor(rand() * 2);
    for (let i = 0; i < k; i++) {
      const cand = pool.filter((e) => isLuckBad(e) && okNow(e));
      if (!cand.length) break;
      names = names.concat(cand[Math.floor(rand() * cand.length)].名称);
    }
  }
  for (let guard = 0; guard < 40; guard++) {
    const c = luckCounts(lib, names);
    if (c.pos >= c.cap) break;
    const cand = pool.filter((e) => !isLuckBad(e) && okNow(e));
    if (!cand.length) break;
    const tot = cand.reduce((s, e) => s + LUCK_WEIGHT[e.品阶], 0);
    let r = rand() * tot;
    const e = cand.find((x) => (r -= LUCK_WEIGHT[x.品阶]) <= 0) || cand[cand.length - 1];
    names = names.concat(e.名称);
  }
  return names;
}

/** 落笔前整体核对（换了主角类型、改了年龄、读旧存档以后都可能不合规）。返回问题列表（字符串） */
function luckIssues(lib, names, ctx) {
  const by = luckIndex(lib), out = [];
  const seen = new Set();
  for (const n of names) {
    if (seen.has(n)) { out.push(`「${n}」选了两次`); continue; }
    seen.add(n);
    const e = by.get(n);
    if (!e) { out.push(`「${n}」不在词条库里了，放下它`); continue; }
    if (!luckFits(e, ctx.type)) out.push(`「${n}」只给${e.适用.join('、')}，和现在的主角类型（${ctx.type}）不合，放下它`);
    const age = luckAgeBlock(e, ctx.age);
    if (age) out.push(`「${n}」：${age}`);
  }
  const known = [...seen].filter((n) => by.has(n));
  for (let i = 0; i < known.length; i++) {
    for (let j = i + 1; j < known.length; j++) {
      const a = by.get(known[i]), b = by.get(known[j]);
      if ((a.互斥 || []).includes(b.名称) || (b.互斥 || []).includes(a.名称)) out.push(`「${a.名称}」和「${b.名称}」互斥，放下一个`);
    }
  }
  const c = luckCounts(lib, known);
  if (c.neg > LUCK_OPEN.厄运) out.push(`厄运词条最多 ${LUCK_OPEN.厄运} 个（现在 ${c.neg} 个）`);
  if (c.pos > c.cap) out.push(`正面词条超出名额（${c.pos}/${c.cap}）`);
  if (c.彩 > LUCK_OPEN.彩) out.push(`彩阶开局最多 ${LUCK_OPEN.彩} 个`);
  if (c.金 > LUCK_OPEN.金) out.push(`金阶开局最多 ${LUCK_OPEN.金} 个`);
  return out;
}

/** 绝的死劫期限：年龄型 = 开局日 + (N − 年龄) 年（审查 A1）；开局后型 = 开局日 + N 天；没有期限规则返回 null。
 *  startKey 是日期键（规则.js 的 年*10000+月*100+日）；返回“斗罗历…年…月…日” */
function luckDeadline(e, startKey, age) {
  const rule = e && e.死劫 && e.死劫.期限规则;
  if (!rule || startKey == null) return null;
  if (rule.类型 === '开局后') return fmtDate(addDays(startKey, rule.值));
  if (rule.类型 === '年龄') {
    if (age == null || !Number.isFinite(age) || age >= rule.值) return null;
    let k = startKey + (rule.值 - age) * 10000;
    if (keyOfDay(dayNo(k)) !== k) k -= 1; // 平年没有 2 月 29 日，落到 28 日
    return fmtDate(k);
  }
  return null;
}

/** 词条库里的一条 → 变量里的一条（来源“开局”）。倒计时交给 ZOD 算 */
function luckEntry(e, startKey, age) {
  const bad = isLuckBad(e);
  return {
    品阶: e.品阶, 类别: e.类别, 效果: e.效果, 代价: e.代价 || null, 状态: '生效',
    晋阶: !bad && e.品阶 !== '彩' && e.晋阶 ? { 条件: e.晋阶.条件, 进度: '', 晋阶后名称: e.晋阶.晋阶后名称 || null, 晋阶后效果: e.晋阶.晋阶后效果 } : null,
    化解: bad && e.化解 ? { 条件: e.化解.条件 } : null,
    死劫: e.品阶 === '绝' && e.死劫 ? { 条件: e.死劫.条件, 劫兆: '未显', 期限: luckDeadline(e, startKey, age) } : null,
    来源: '开局', 获得日期: startKey == null ? null : fmtDate(startKey),
  };
}

/** 开局写进 /主角/气运 的整块：词条按品阶排（彩→白→厄→绝），名称是键 */
function luckBlock(lib, names, startKey, age) {
  const by = luckIndex(lib);
  const list = [...new Set(names)].map((n) => by.get(n)).filter(Boolean)
    .map((e, i) => [e, i]).sort((a, b) => luckTierRank(a[0].品阶) - luckTierRank(b[0].品阶) || a[1] - b[1]).map(([e]) => e);
  return { 词条: Object.fromEntries(list.map((e) => [e.名称, luckEntry(e, startKey, age)])), 结局: null };
}

/* 斗罗 · 金手指的共用规则（纯函数，不碰宿主、不碰 DOM）
 * 开局、剧情窗口、六个金手指脚本都拼进这一段，规则只有一份。术语见 CONTEXT.md“金手指”一节，决定见 设计决定.md §24，契约见 气运金手指/变量契约.md §2。
 *
 * 世界书里每个金手指两条，名字固定、默认关着：
 *   金手指·<类型>·设定                   深度 0、顺序 12
 *   [mvu_update]金手指·<类型>·变量更新规则  顺序 9997（排在叙事核心更新规则之后）
 * 当前聊天选了哪个金手指，就只开它的那两条，别的金手指条目全关。
 */
const GFS = Object.freeze(['未来模拟器', '深蓝加点', '诸天代打', '签到打卡', '抽奖', '跨时代聊天群']);
const NO_GF = '无金手指';
// 选这五个系统时，系统面板会显示气运词条，主角知道自己有哪些词条；不选或选跨时代聊天群时主角不知道（变量契约 §1）
const GF_SEE_LUCK = Object.freeze(['未来模拟器', '深蓝加点', '诸天代打', '签到打卡', '抽奖']);
const GF_INFO = Object.freeze({
  未来模拟器: Object.freeze({
    key: 'sim', 匾: '推演', 页签: '推演', 默认名: '推演者', 默认称呼: '宿主',
    语: '先看三天，再决定怎么活',
    说明: '写一句“我打算……”，后台推演未来三天会怎么走；另有“死法推演”，只推三天内最可能的死法。每个外界日补一次，最多攒三次。推演不推进正文。',
  }),
  深蓝加点: Object.freeze({
    key: 'pts', 匾: '加点', 页签: '加点', 默认名: '深蓝', 默认称呼: '宿主',
    语: '把苦修折成点数，加在刀刃上',
    说明: '修炼、实战、任务换来点数，自己往魂力、精神力、魂技熟练度、技艺上加。魂力到瓶颈就停，得吸收魂环；兽身魂兽九万年也须渡劫后解锁。',
  }),
  诸天代打: Object.freeze({
    key: 'hero', 匾: '代打', 页签: '代打', 默认名: '万界门', 默认称呼: '宿主',
    语: '借诸天主角一臂之力',
    说明: '召别的网文主角上身，你只给一句委托。实力不超过你的承载上限；退场后魂力枯竭、冷却几天。一局一次底牌召唤。',
  }),
  签到打卡: Object.freeze({
    key: 'sign', 匾: '签到', 页签: '签到', 默认名: '签到簿', 默认称呼: '宿主',
    语: '日日一签，名地有大奖',
    说明: '每个外界日签一次。冰火两仪眼、海神岛这类名地奖池更好，首签有大奖；连签 7、30、100、365 天有里程碑；跳时不计断签。',
  }),
  抽奖: Object.freeze({
    key: 'gacha', 匾: '抽奖', 页签: '抽奖', 默认名: '命运转盘', 默认称呼: '宿主',
    语: '单抽十连，保底在后',
    说明: '每个外界日补一张免费券，任务给更多。六色品阶出货，10 抽保底红、50 抽保底金；彩色不保底，未出彩满 60 抽后每抽彩率加 0.5%。',
  }),
  跨时代聊天群: Object.freeze({
    key: 'chat', 匾: '群聊', 页签: '聊天群', 默认名: '万界群务官', 默认称呼: '诸位群友',
    语: '隔着时代剧透，收红包',
    说明: '脑海里的异时空聊天群，群友全来自斗罗各时代。剧透应验涨威望，红包是那人当时真拿得出的东西。',
  }),
});
const GF_KEY_TO_TYPE = Object.freeze(Object.fromEntries(GFS.map((t) => [GF_INFO[t].key, t])));
const GF_ID_RE = /^[^·\s/]{1,12}$/u;
const GF_KEY_RE = /^[a-z0-9-]{2,16}$/;
const GF_ENTRY = /^(?:\[mvu_update\]\s*)?金手指·([^·\s/]{1,12})·\s*\S[^\r\n]*$/u;

const GF_DROP_TARGETS = Object.freeze([
  '行囊', '钱包', '武魂', '魂环', '魂骨', '领域', '功法', '天赋能力',
  '生效状态', '精神力', '魂力等级', '辅助职业', '气运', '面板', '其他',
]);
const GF_REWARD_SOURCES = Object.freeze(['签到', '抽奖', '加点', '任务', '红包', '代打', '推演', '商店']);
const GF_REWARD_TIERS = Object.freeze(['彩', '金', '红', '紫', '黄', '白']);
const GF_TIER_UP = Object.freeze(['白', '黄', '紫', '红', '金', '彩']);
const GF_TASK_CATS = Object.freeze(['主线', '日常', '突发']);
const GF_TASK_STATES = Object.freeze(['进行中', '已完成', '已失败']);
// 聊天群威望五档（设计 §24.8、审查记录第二段）
const GF_PRESTIGE_TIERS = Object.freeze([
  [80, '万古传说'],
  [60, '群中高人'],
  [40, '有点名气'],
  [20, '初露锋芒'],
  [0, '无人问津'],
]);

function gfHostWin(win) {
  if (win && typeof win === 'object') return win;
  try {
    if (typeof window !== 'undefined') {
      if (window.parent && window.parent !== window && window.parent.document) return window.parent;
      return window;
    }
  } catch (_) {
    if (typeof window !== 'undefined') return window;
  }
  return null;
}

const isValidGfId = (g) => typeof g === 'string' && GF_ID_RE.test(g) && g !== NO_GF && g !== '无核心';

function extGfMap(win) {
  const W = gfHostWin(win);
  const m = W && W.__DL_EXT__ && W.__DL_EXT__.gfs;
  return m && typeof m.get === 'function' ? m : null;
}

function extGfOf(g, win) {
  if (!isValidGfId(g) || GFS.includes(g)) return null;
  const m = extGfMap(win);
  const rec = m ? m.get(g) : null;
  if (!rec || rec.destroyed) return null;
  return rec.def || rec;
}

const isGf = (g, win) => GFS.includes(g) || !!extGfOf(g, win);

function allGfs(win) {
  const m = extGfMap(win);
  if (!m) return GFS.slice();
  const extra = [];
  for (const [k, rec] of m.entries()) {
    if (rec && !rec.destroyed && isValidGfId(k) && !GFS.includes(k)) extra.push(k);
  }
  return GFS.concat(extra);
}

function gfInfoOf(g, win) {
  if (GF_INFO[g]) return GF_INFO[g];
  return extGfOf(g, win);
}

function gfRequiredEntries(g) {
  if (!isValidGfId(g)) return [];
  return [`金手指·${g}·设定`, `[mvu_update]金手指·${g}·变量更新规则`];
}

function gfSeesLuck(g, stat, win) {
  if (stat && stat.金手指 && typeof stat.金手指.气运知情 === 'boolean') return stat.金手指.气运知情;
  if (GF_SEE_LUCK.includes(g)) return true;
  if (!g || g === NO_GF || g === '跨时代聊天群') return false;
  const ext = extGfOf(g, win);
  return ext && typeof ext.气运知情 === 'boolean' ? ext.气运知情 : false;
}

/** 条目名属于哪个金手指；不是金手指条目返回 null */
function gfOfEntry(name) {
  const m = GF_ENTRY.exec(String(name || '').trim());
  const id = m && m[1];
  return id && id !== NO_GF && id !== '无核心' ? id : null;
}

/** 当前聊天选的金手指：开局记录（聊天变量“斗罗开局”）为准，其次是变量里的 金手指.类型；未选返回 null */
function chatGf(record, stat) {
  const r = record && typeof record === 'object' ? record : null;
  for (const g of [r && r.金手指, r && r.草稿 && r.草稿.金手指]) {
    if (g === NO_GF) return null;
    if (isValidGfId(g)) return g;
  }
  const s = stat && typeof stat === 'object' && stat.金手指;
  return s && isValidGfId(s.类型) ? s.类型 : null;
}

/** 金手指条目该怎么开关：选中的金手指条目开，其余金手指条目关；gf 为 null 时全关。只列出要改的 */
function gfPlan(entries, gf) {
  const 改动 = [];
  let 开着 = 0;
  for (const e of entries || []) {
    const g = gfOfEntry(e && e.name);
    if (!g) continue;
    const on = g === gf;
    if (on) 开着 += 1;
    if (Boolean(e.enabled) !== on) 改动.push({ uid: e.uid, name: e.name, enabled: on });
  }
  return { 改动, 开着 };
}

/** 聊天群威望（0–100）→ 威望档 */
function gfPrestigeTier(v) {
  const n = Number.isFinite(Number(v)) ? Number(v) : 20;
  const hit = GF_PRESTIGE_TIERS.find(([lo]) => n >= lo);
  return hit ? hit[1] : '无人问津';
}

/** 等效等级 → 奖池强度段（1–5，契约 §5） */
function gfStrengthBand(eq) {
  const n = Number(eq) || 1;
  if (n >= 100) return 5;
  if (n >= 90) return 4;
  if (n >= 60) return 3;
  if (n >= 30) return 2;
  return 1;
}

/** 归一化自定义口吻预设数组（兼容 {预设,自称,称呼,描述}、guide 提示词 {名称,称呼,描述} 与简写 {名,述}） */
function normalizeGfToneList(list, info) {
  if (!Array.isArray(list)) return [];
  const defName = (info && info.默认名) || '系统';
  const defCall = (info && info.默认称呼) || '宿主';
  return list
    .filter((p) => p && typeof p === 'object')
    .map((p) => {
      const preset = String(p.预设 || p.名称 || p.名 || '').trim();
      if (!preset) return null;
      const selfName = String(p.自称 || p.名字 || defName).trim();
      const callName = String(p.称呼 || defCall).trim();
      const desc = String(p.描述 || p.述 || '').trim();
      return { ...p, 预设: preset, 自称: selfName, 名字: selfName, 称呼: callName, 描述: desc };
    })
    .filter(Boolean);
}

/** 取得某金手指的口吻预设组：{ isChat, list } */
function gfTonesFor(gfType, tones, win) {
  const info = gfInfoOf(gfType, win);
  if (info && Array.isArray(info.口吻预设)) {
    return { isChat: false, list: normalizeGfToneList(info.口吻预设, info) };
  }
  const isChat = gfType === '跨时代聊天群' || !!(info && info.口吻预设 === '群主机器人');
  const list = tones && (isChat ? tones.群主机器人 : tones.系统);
  return { isChat, list: Array.isArray(list) ? list : [] };
}

/** 默认口吻（可传入 GF_TONES 数据表；没传时退回基础默认） */
function gfDefaultTone(gfType, tones, win) {
  const info = gfInfoOf(gfType, win);
  const { isChat, list } = gfTonesFor(gfType, tones, win);
  const first = Array.isArray(list) && list[0];
  if (first) {
    return {
      名字: (isChat ? (info && info.默认名 ? info.默认名 : first.名字) : info ? info.默认名 : (first.自称 || first.名字)) || '系统',
      称呼: (info && info.默认称呼) || first.称呼 || (isChat ? '诸位群友' : '宿主'),
      预设: first.预设 || null,
      描述: first.描述 || '',
    };
  }
  return {
    名字: (info && info.默认名) || '系统',
    称呼: (info && info.默认称呼) || (isChat ? '诸位群友' : '宿主'),
    预设: isChat ? '政务管事' : '冷漠机械',
    描述: isChat ? '端庄肃穆的群务播报官，用语规范干练。' : '只陈述事实、数字与结论，不带情绪。',
  };
}

/** 口吻预设 → 写入变量的口吻对象（审查记录 Q1：系统用 自称→名字，群主机器人用 名字→名字） */
function gfToneFromPreset(gfType, presetObj, win) {
  if (!presetObj || typeof presetObj !== 'object') return gfDefaultTone(gfType, null, win);
  const info = gfInfoOf(gfType, win);
  const isChat = gfType === '跨时代聊天群' || !!(info && info.口吻预设 === '群主机器人');
  return {
    名字: String((isChat ? presetObj.名字 : (presetObj.自称 || presetObj.名字)) || (info && info.默认名) || '系统').trim().slice(0, 8),
    称呼: String(presetObj.称呼 || (info && info.默认称呼) || (isChat ? '诸位群友' : '宿主')).trim().slice(0, 8),
    预设: presetObj.预设 ? String(presetObj.预设).trim().slice(0, 16) : null,
    描述: String(presetObj.描述 || '').trim().slice(0, 120),
  };
}

/* 由 源码/build.py 从 气运金手指/gemini交付/通用/口吻预设.json 自动生成，勿手改。 */
const GF_TONES = {
 "系统": [
  {
   "预设": "冷漠机械",
   "描述": "冰冷精准、不带感情波动的电子播报，只陈述事实、数字与结论，绝不多说半句废话。",
   "自称": "本系统",
   "称呼": "宿主",
   "试听": {
    "未来模拟器": "推演完成。宿主若维持现行打算，三日后生还率为零，建议即刻变更路线。",
    "深蓝加点": "点数扣除完毕。目标技艺已跃升至大成，躯壳突破反响将于下轮同步结算。",
    "诸天代打": "跨界通道开启，承载上限已锁定。委托完毕或三轮届满后即刻强制退场。",
    "签到打卡": "坐标校验通过，首签达成。奖励已写入待入账队列，请宿主于现世接收。",
    "抽奖": "单抽结算完毕，出货品阶为紫。距十抽红阶保底尚余四次，奖励待入账。"
   }
  },
  {
   "预设": "毒舌损友",
   "描述": "嘴硬心软、擅长吐槽揭短的老熟人口吻，越是危急越爱阴阳怪气地催促，嘴毒却从不掉链子。",
   "自称": "本大爷",
   "称呼": "菜鸟",
   "试听": {
    "未来模拟器": "菜鸟，三天后你连骨灰都被扬得挺均匀啊，还不赶紧换条路跑？",
    "深蓝加点": "点数都攒发霉了才舍得花？行，替你灌进去，疼得嚎出来别怪本大爷。",
    "诸天代打": "打不过就摇人，菜鸟你倒是挺有自知之明。站稳了，那位爷这就上身！",
    "签到打卡": "跑这么大老远才摸到这块宝地，首签货倒不错，别拿在手里又给弄丢了。",
    "抽奖": "手气黑成这样也算独步大陆了，好在保底救了你一命，红光赶紧领走！"
   }
  },
  {
   "预设": "贱萌话痨",
   "描述": "爱撒娇、爱起哄、戏多到停不下来的活泼话痨，动不动拍手邀功，总爱把大事说得鸡飞狗跳。",
   "自称": "小统子",
   "称呼": "老板",
   "试听": {
    "未来模拟器": "老板老板不好啦！刚推演完您后天就要挨揍啦，快听小统子的赶紧溜吧！",
    "深蓝加点": "叮叮叮加点成功！老板快看面板亮起来啦，小统子手都拍红了，快夸我！",
    "诸天代打": "哇塞！摇来位超凶的大佬上身啦，老板快退后吃瓜，看人家帮咱清场子！",
    "签到打卡": "打卡成功耶！老板在这儿签出稀罕宝贝啦，记进待入账了，待会儿见分晓！",
    "抽奖": "转起来转起来——出金啦出金啦！老板您今天欧气爆棚，小统子都要跳起来了！"
   }
  },
  {
   "预设": "古风天道",
   "描述": "庄重古雅、淡漠苍茫的太古天音，句式工整多用文言短语，俯瞰尘世兴衰而不失几分点化意味。",
   "自称": "吾",
   "称呼": "小友",
   "试听": {
    "未来模拟器": "天机已演，三日之后死劫伏于前路。小友若肯易道而行，尚有一线生机。",
    "深蓝加点": "道途精进，破关在此一举。点数已化灵光入体，望小友静心体悟此番蜕变。",
    "诸天代打": "星门洞开，异界英灵应召临凡。借力终有反噬，三轮之后须还此身清明。",
    "签到打卡": "灵地初临，气数相合。此番首签机缘已记于册，不日便当显化于小友眼前。",
    "抽奖": "气运轮转，紫气东来。此番所抽奇珍已定名录，待入尘世便归小友掌中。"
   }
  },
  {
   "预设": "中二热血",
   "描述": "燃到发烫、张口便是宿命与苍穹的少年热血口吻，自带战歌气场，把每次操作都喊得惊天动地。",
   "自称": "燃魂星枢",
   "称呼": "破界者",
   "试听": {
    "未来模拟器": "破界者！未来三日的漆黑命轨已映入眼瞳，去亲手撕碎那道死局吧！",
    "深蓝加点": "燃起来吧！极限突破的号角已经吹响，这股沸腾的力量将震撼整片大陆！",
    "诸天代打": "万界星门轰然洞开！回应此身召唤的传奇强者，此刻降临于你掌中！",
    "签到打卡": "足迹烙印传奇之地！首签星印轰然落下，绝世宝藏正呼唤破界者之名！",
    "抽奖": "赌上全部气运的命运十连！冲破苍穹的赤红光柱，见证奇迹降临的瞬间吧！"
   }
  },
  {
   "预设": "温柔管家",
   "描述": "礼数周全、温润体贴的私家老执事，时刻记挂主角安危与体面，提醒风险时也总是轻声细语。",
   "自称": "执事",
   "称呼": "阁下",
   "试听": {
    "未来模拟器": "阁下，未来三日推演已妥，前方恐有暗礁，执事已为您标出可避之径。",
    "深蓝加点": "已按阁下吩咐完成加点，突破时经脉略胀，还请阁下寻一处静室妥善调息。",
    "诸天代打": "阁下，应召高人已至门前。退场后魂力将有亏损，执事已备好后续调养提醒。",
    "签到打卡": "今日名地首签已替阁下登簿，所得奇珍已入待入账，稍后便可从容收用。",
    "抽奖": "恭喜阁下，此番开箱喜获紫阶珍品，已妥善记档，待您闲暇时再行查收。"
   }
  }
 ],
 "群主机器人": [
  {
   "预设": "政务管事",
   "名字": "万界群务官",
   "称呼": "诸位群友",
   "描述": "端庄肃穆的群务播报官，用语规范干练，负责宣读新友入群、红包登账、剧透应验与委托通告。",
   "试听": "通告诸位群友：新成员已接入异时空频道，高人所留红包与委托均已生效。"
  },
  {
   "预设": "市井吃瓜",
   "名字": "吃瓜小铃铛",
   "称呼": "各位大佬",
   "描述": "活泼爱凑热闹的茶楼掌柜风格，专爱渲染新人入群、催抢红包、围观剧透应验后的群内炸锅场面。",
   "试听": "铛铛铛！各位大佬快出来迎新啦，刚有人改命成功甩出大红包，手慢可就没喽！"
  },
  {
   "预设": "古殿司仪",
   "名字": "星阁司仪",
   "称呼": "列位道友",
   "描述": "沉雅古韵的星阁司礼，善以金石雅语唱名新人入席、记述天机应验与异时空谢礼奉上，格调极高。",
   "试听": "星河共振，新客登席。列位道友静听：前番天机已然应验，谢礼封缄送达群中。"
  },
  {
   "预设": "毒舌群管",
   "名字": "值班铁算盘",
   "称呼": "群里诸位",
   "描述": "精明毒舌的守规群管，平时专爱催交红包、揭穿吹牛、核算威望涨跌，报喜时也要顺嘴损上两句。",
   "试听": "群里诸位都别潜水装死了，新人进门还不发红包？方才那条剧透竟真验上了。"
  }
 ]
};

/* 由 源码/build.py 从 跨时代聊天群/群友名单.json 自动生成，勿手改。 */
const GF_FRIENDS = {"兼容阶段":{"姓名":"唐舞桐","部":"神界","时间点":"斗罗历22625年06月10日","封口":"神界","处境":"刚与霍雨浩大婚不久、隐居神界林间木屋，尚未察觉神界委员会暗流涌动。","性格":"娇俏灵动、护短炽烈、爱憎分明，遇父母与爱人安危则瞬间化作绝不退让的蝶神。","想知道":"神界近日为何气氛压抑，刚怀有身孕的娘亲小舞与弟弟会不会有危险。","改命点":"提前察觉毁灭之神扩界夺枢与金龙王破封隐患，早作部署护住父母与初生幼弟。","红包":[{"名称":"神界林间灵果蜜饯","品阶":"紫","出处":"斗罗","说明":"神界清甜灵果制成的小食，凡人食之洗涤经脉、补满气血精神并微增魂力底蕴。","落点":"行囊"},{"名称":"光明龙神蝶翼微光","品阶":"红","出处":"斗罗","说明":"蝶神凝练的一缕纯净光暗本源，炼化后可提纯光暗属性魂力并强化精神清明。","落点":"生效状态"},{"名称":"紫金蝶影身法神韵","品阶":"金","出处":"斗罗","说明":"二级神祇蝶神留下的虚空闪步感悟，按凡间尺度折算为极品敏攻闪避技艺。","落点":"功法"},{"名称":"蝶神祝福同心结","品阶":"红","出处":"斗罗","说明":"神界亲编的灵韵护结，佩戴可增强与亲密同伴的武魂共鸣与合击默契。","落点":"行囊"}],"开场白":"咦，居然连通了不同时代的斗罗大陆？别告诉雨浩，我先看看群里都有谁！","成员ID":"553af2e08742","世界":"斗罗大陆","群昵称":"唐舞桐","专长":"神界","习惯":"依自己的处境发言，未知的后世之事须先求证。"},"默认群名":"万界聊天群","群友":[{"姓名":"比比东","部":"斗1","时间点":"斗罗历2618年06月15日","封口":"武魂殿","处境":"武魂殿当代圣女，正与玉小刚相恋，尚未向教皇千寻疾坦白心意。","性格":"聪慧骄傲、外冷内柔、重情执着，此刻尚未沉沦怨恨，仍怀对爱与未来的憧憬。","想知道":"与玉小刚的感情能否得到师父应允，自己双生武魂未来如何稳妥加环。","改命点":"提前识破千寻疾野心，避开斗罗历2619年02月囚禁变故，重选人生与武魂殿之路。","红包":[{"名称":"武魂殿藏书阁抄本","品阶":"黄","出处":"斗罗","说明":"武魂殿整理的高阶魂兽图鉴与属性克制笔记，查探魂兽弱点大有裨益。","落点":"行囊"},{"名称":"紫晶魂力温养散","品阶":"紫","出处":"斗罗","说明":"教皇殿供奉秘制的温和药粉，服后可加快数日冥想回气并抚平经脉震荡。","落点":"行囊"},{"名称":"武魂殿银纹通行令","品阶":"紫","出处":"斗罗","说明":"圣女亲手刻记的私信令符，在斗1或对应势力商号可折算高额人情与物资便利。","落点":"其他"},{"名称":"双生武魂平衡手札","品阶":"红","出处":"斗罗","说明":"比比东潜心推演的双生加环防反噬心得，研读后大幅提升高年限吸环稳固度。","落点":"功法"}],"开场白":"脑海中凭空浮现的文字？何方高人在此设局，不妨现身一见。","成员ID":"f13efe331aca","世界":"斗罗大陆","群昵称":"比比东","专长":"武魂殿","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"千仞雪","部":"斗1","时间点":"斗罗历2645年04月20日","封口":"天斗皇室","处境":"假扮天斗太子雪清河潜伏宫闱已久，刚结识少年唐三，正谋划后续宫变。","性格":"矜傲隐忍、心机深沉、渴望母爱认可却又自尊极强，兼具皇室风度与锋芒。","想知道":"十年潜伏谋取天斗大位能否如愿，母亲比比东心里究竟如何看自己。","改命点":"提前识破宫变败局与独孤博察觉毒香的隐患，避开仓促出手致十年谋划毁于一旦。","红包":[{"名称":"天斗宫廷安神檀香","品阶":"白","出处":"斗罗","说明":"天斗太子府贡品安神香，燃之静心凝神，小幅提升夜间冥想效率。","落点":"行囊"},{"名称":"天斗太子府金魂币匣","品阶":"黄","出处":"斗罗","说明":"内贮五百枚成色极佳的金魂币，入账当部钱包按时代折算（神界/英雄转行囊奇材）。","落点":"钱包"},{"名称":"六翼天使圣光剑意帖","品阶":"红","出处":"斗罗","说明":"蕴含神圣属性剑势观想图，参悟后对光明与神圣攻防掌控显著精进。","落点":"功法"},{"名称":"天使圣辉护心玉","品阶":"红","出处":"斗罗","说明":"封存千仞雪一缕神圣魂力的护符，危急时可抵挡一次同大层次阴邪精神侵蚀。","落点":"行囊"}],"开场白":"有意思，连雪某神魂深处都能递进话来。诸位若真通晓古今，不妨先验一验真假。","成员ID":"5338f50ac0bf","世界":"斗罗大陆","群昵称":"千仞雪","专长":"天斗皇室","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"小舞","部":"斗1","时间点":"斗罗历2645年06月05日","封口":"史莱克","处境":"随史莱克七怪征战全大陆精英大赛，怀揣相思断肠红，尚未前往武魂城决赛。","性格":"灵动活泼、爱憎分明、极度护短，认定唐三与伙伴后甘愿赴汤蹈火。","想知道":"相思断肠红能否一直遮住自己化形气息，和唐三能不能一直平安在一起。","改命点":"提防武魂城决赛遭封号斗罗识破真身，避开斗罗历2650年10月星斗围猎献祭之劫。","红包":[{"名称":"脆甜灵胡萝卜干","品阶":"白","出处":"斗罗","说明":"小舞珍藏的星斗林间灵蔬小食，食之清爽提神，微幅恢复体力与精神。","落点":"行囊"},{"名称":"柔技八段摔心得","品阶":"黄","出处":"斗罗","说明":"小舞亲笔涂鸦配注的近身借力柔技诀窍，提升贴身缠斗与连击卸力水平。","落点":"功法"},{"名称":"紫檀灵韵护身梳","品阶":"紫","出处":"斗罗","说明":"沾染十万年化形魂兽温润灵息的木梳仿件，佩戴可令温和魂兽降低敌意。","落点":"行囊"},{"名称":"柔骨魅兔瞬步感悟","品阶":"红","出处":"斗罗","说明":"关于短距折返、虚实变向的敏攻身法精义，可转化为实战身法技艺精进。","落点":"功法"}],"开场白":"咦？是谁在我脑子里说话呀？喂喂，先说好，可不许欺负三哥哦！","成员ID":"ddc5ae3ea4e5","世界":"斗罗大陆","群昵称":"小舞","专长":"史莱克","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"独孤博","部":"斗1","时间点":"斗罗历2643年10月05日","封口":"散修","处境":"独居落日森林冰火两仪眼，饱受碧磷蛇毒阴雨子午反噬，忧心孙女独孤雁旧疾。","性格":"阴鸷乖张、孤傲嘴硬、极致护短，一旦欠下人情便重诺死守。","想知道":"困扰独孤一脉三代的碧磷蛇毒反噬究竟有没有根治之法，雁雁能不能长命安康。","改命点":"提前得知以魂骨蓄毒与冰火仙草解毒正法，免去数年蚀骨折磨并保全独孤血脉。","红包":[{"名称":"碧磷解毒避瘴丸","品阶":"黄","出处":"斗罗","说明":"毒斗罗随手配制的解毒丹，可压制寻常千年以下蛇毒虫瘴并免受山林瘴气所侵。","落点":"行囊"},{"名称":"落日森林药圃寻幽图","品阶":"紫","出处":"斗罗","说明":"标明落日森林外围高阶毒草与危险魂兽巢穴的孤本手图，探林寻药极佳。","落点":"行囊"},{"名称":"冰火药园百年灵芝","品阶":"红","出处":"斗罗","说明":"沾染冰火两仪眼灵气的上等补药，服之大幅固本培元并加快经脉伤势痊愈。","落点":"行囊"},{"名称":"奇茸通天菊（仙品）","品阶":"金","出处":"斗罗","说明":"冰火两仪眼珍藏仙草，食之气运四肢血通八脉，大幅强健体魄（按当前段封顶消化）。","落点":"行囊"},{"名称":"毒斗罗碧磷护道毒障","品阶":"红","出处":"斗罗","说明":"封存封号级毒元的一枚玉瓶，掷碎可张开剧毒烟障逼退同大层次追敌。","落点":"行囊"}],"开场白":"装神弄鬼！若非老夫查不出半点魂力痕迹，早就拿碧磷蛇毒把你们全化了。","成员ID":"e263edca2a4d","世界":"斗罗大陆","群昵称":"独孤博","专长":"散修","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"宁荣荣","部":"斗1","时间点":"斗罗历2643年09月10日","封口":"史莱克","处境":"初入史莱克不久刚收敛娇气，深知七宝琉璃塔卡死七十九级之憾，想变强护宗。","性格":"灵秀聪慧、嘴硬心软、精于鉴宝理财，骨子里要强又极度护短。","想知道":"七宝琉璃塔传说中的进化成九宝究竟是真是假，七宝琉璃宗日后会不会遭遇大劫。","改命点":"提前获知绮罗郁金香可助武魂进化九宝，并预警武魂殿猎魂行动护住宗门基业。","红包":[{"名称":"七宝商行千金汇票","品阶":"黄","出处":"斗罗","说明":"等价一千金魂币的琉璃商行凭证，入账当部钱包按时代折算（神界/英雄转奇珍）。","落点":"钱包"},{"名称":"七宝分心控制初解","品阶":"紫","出处":"斗罗","说明":"七宝琉璃宗不传之秘基础篇，修习后可微幅提升同时操控多道魂技与器物的准度。","落点":"功法"},{"名称":"琉璃鉴宝识材录","品阶":"黄","出处":"斗罗","说明":"宁荣荣自幼熟读的宗门鉴宝手册，提升辨识稀有金属、药草与古器的眼力。","落点":"辅助职业"},{"名称":"七宝阁秘藏储物玉坠","品阶":"紫","出处":"斗罗","说明":"做工精致的储物魂导玉佩，内含十余立方米恒温空间，方便妥善存放药草奇珍。","落点":"行囊"}],"开场白":"本小姐可不是好骗的，不过这东西连剑爷爷都没见过……群里真有前辈高人吗？","成员ID":"d70e48036905","世界":"斗罗大陆","群昵称":"宁荣荣","专长":"史莱克","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"朱竹清","部":"斗1","时间点":"斗罗历2643年08月15日","封口":"星罗皇室","处境":"避过姐姐朱竹云一路刺杀刚考入史莱克，对戴沐白仍怀冷淡失望，独力苦修。","性格":"清冷寡言、倔强果决、不轻信于人，但认准道路便愿以命相搏。","想知道":"自己拼命修炼能否赢过星罗竞争活下来，戴沐白到底还值不值得托付。","改命点":"提前防备星罗皇室后续暗杀与武魂融合技修炼瓶颈，更早掌控命运不再被动逃亡。","红包":[{"名称":"星罗暗影潜行靴","品阶":"白","出处":"斗罗","说明":"星罗朱家斥候制式软靴，踏地无声且轻便耐磨，小幅提升夜行隐匿与步法灵动。","落点":"行囊"},{"名称":"幽冥灵猫步法纲要","品阶":"黄","出处":"斗罗","说明":"朱家敏攻一脉的短距折向与贴身闪避要诀，研读可精进近战身法反应。","落点":"功法"},{"名称":"星罗精炼金创药膏","品阶":"白","出处":"斗罗","说明":"逃亡路上随身备用的高效止血疗伤膏，外敷可迅速止血收敛皮肉创口。","落点":"行囊"},{"名称":"幽冥突刺蓄势心得","品阶":"紫","出处":"斗罗","说明":"凝缩魂力于指尖一点破防的敏攻发力技巧，显著增强突袭第一击的穿透力。","落点":"功法"}],"开场白":"若不是来取我性命的星罗死士，就请直说。我只想知道怎么活下去、怎么变强。","成员ID":"a46d0c43d305","世界":"斗罗大陆","群昵称":"朱竹清","专长":"星罗皇室","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"胡列娜","部":"斗1","时间点":"斗罗历2647年06月15日","封口":"武魂殿","处境":"精英大赛落败后闭关磨砺近两载，正准备请命只身前往杀戮之都闯地狱路。","性格":"骄傲要强、外媚内刚、对老师比比东极度忠诚，面对情义却易陷入两难。","想知道":"杀戮之都地狱路究竟藏着怎样的生死险关，往后会不会遇到让自己动摇的人。","改命点":"提前识破杀戮之都内唐银真实身份与黄泉露毒素隐患，免陷情义撕裂与心神重创。","红包":[{"名称":"妖狐魅影敛心散","品阶":"黄","出处":"斗罗","说明":"武魂殿调制的清心香散，关键时刻嗅之可瞬间清醒，抵御寻常精神魅惑干扰。","落点":"行囊"},{"名称":"武魂殿黄金一代战技录","品阶":"紫","出处":"斗罗","说明":"武魂殿精英实战控场与精神干扰配合笔记，可提升中近程控场与抗干扰能力。","落点":"功法"},{"名称":"教皇殿赏赐红宝石匣","品阶":"黄","出处":"斗罗","说明":"武魂殿赏赐给黄金一代的珍稀珠宝，变现可化作当部高额通币（神界/英雄转行囊）。","落点":"钱包"},{"名称":"天狐精神凝视秘法","品阶":"红","出处":"斗罗","说明":"以精神力凝聚狐瞳威压震慑对手的秘术，修炼可稳步拔高精神力修为点数。","落点":"精神力"}],"开场白":"武魂殿胡列娜在此。听闻此地能问前程，不知可有人走过杀戮之都的地狱路？","成员ID":"e61af07422d2","世界":"斗罗大陆","群昵称":"胡列娜","专长":"武魂殿","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"霍雨浩","部":"斗2","时间点":"斗罗历12631年09月10日","封口":"唐门","处境":"刚借唐门名额入史莱克外院、与王冬儿同寝，识海蛰伏天梦冰蚕与伊莱克斯残魂。","性格":"隐忍坚韧、心思缜密、知恩图报且藏锋极深，面对白虎公爵府旧恨暗自咬牙。","想知道":"自己先天魂力低微如何快速变强、洗刷母亲委屈，以及识海里两位存在靠不靠谱。","改命点":"提前规避新生期与极北、明都多处险局，更早筹谋救母遗愿与唐门中兴之路。","红包":[{"名称":"霍氏秘制炭火烤鱼","品阶":"白","出处":"斗罗","说明":"史莱克校门外风靡一时的金黄烤鱼，香气四溢，食之迅速补足体力并愉悦心神。","落点":"行囊"},{"名称":"唐门玄天功入门口诀","品阶":"黄","出处":"斗罗","说明":"唐雅传授的玄天功基础运功法门，初学即可理顺经脉、稳步提升魂力精纯度。","落点":"功法"},{"名称":"紫极魔瞳初阶观日法","品阶":"紫","出处":"斗罗","说明":"晨曦吸纳紫气淬炼眼力与识海的唐门绝学，坚持修习可稳步增长精神力点数。","落点":"精神力"},{"名称":"灵眸精神探测微操录","品阶":"紫","出处":"斗罗","说明":"霍雨浩结合天梦指点摸索的精神探查与共享心得，大幅提升战场态势感知力。","落点":"功法"}],"开场白":"各位前辈好，晚辈霍雨浩，只是史莱克一年级新生，若问得唐突还请海涵。","成员ID":"797b5ce2f91f","世界":"斗罗大陆","群昵称":"霍雨浩","专长":"唐门","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"王冬儿","部":"斗2","时间点":"斗罗历12632年03月15日","封口":"史莱克","处境":"女扮男装化名王冬就读史莱克外院，刚与霍雨浩夺得新生考核冠军，隐瞒身世。","性格":"明媚骄傲、外泼内柔、爱洁讲究，嘴上不饶人实则极重情义与伙伴。","想知道":"自己偶尔浮现的模糊记忆片段究竟从何而来，以后和霍雨浩会走到哪一步。","改命点":"提前洞悉昊天宗旧嘱与日后乾坤问情谷及神界因果，免去误会分离与沉睡之苦。","红包":[{"名称":"昊天宗百花凝露香囊","品阶":"白","出处":"斗罗","说明":"大明二明为她备下的清幽安神香囊，祛除疲倦并令呼吸吐纳更为顺畅。","落点":"行囊"},{"名称":"光明女神蝶羽书签","品阶":"黄","出处":"斗罗","说明":"蕴藏一丝纯净光明魂力的蝶翼纹玉签，佩戴时对黑暗阴寒气息生出微弱抗性。","落点":"行囊"},{"名称":"皓月浩冬合击笔记","品阶":"紫","出处":"斗罗","说明":"记录双魂力共振引动武魂融合技的切身体会，显著缩短与同伴磨合融合技周期。","落点":"功法"},{"名称":"蝶翼凌空步法要诀","品阶":"紫","出处":"斗罗","说明":"轻盈灵动的低空腾挪与闪避剑意技巧，提升空中缠斗与高速变向能力。","落点":"功法"}],"开场白":"哼，奇奇怪怪的聊天群，居然能跨时代说话？先申明，别随便打听本少爷的来历！","成员ID":"553af2e08742","世界":"斗罗大陆","群昵称":"王冬儿","专长":"史莱克","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"王秋儿","部":"斗2","时间点":"斗罗历12637年05月10日","封口":"散修","处境":"帝皇瑞兽三眼金猊化形初入史莱克、刚晋六环魂帝，手握黄金龙枪，暗中关注霍雨浩。","性格":"高傲冷艳、直率果敢、骨子里带着瑞兽的孤独与炽烈，一旦倾心便义无反顾。","想知道":"自己化形入人世的命运归宿是什么，星斗大森林一族的未来还有没有出路。","改命点":"提前看清自身与命运接引的宿命纠葛，避开斗罗历12637年10月为爱献祭陨落之结局。","红包":[{"名称":"星斗瑞兽金麟片","品阶":"紫","出处":"斗罗","说明":"三眼金猊褪落的一枚祥瑞鳞片，佩之可短时稳固气血并略微提升寻宝直觉。","落点":"行囊"},{"名称":"黄金龙体锻骨要义","品阶":"红","出处":"斗罗","说明":"极致力量与气血爆发的体魄锤炼感悟，习之令近战体魄强度与爆发力大涨。","落点":"功法"},{"名称":"瑞兽祥瑞祈福印","品阶":"金","出处":"斗罗","说明":"帝皇瑞兽渡出的一缕温和祥瑞气数，可在关键破境或吸环时压低反噬风险一次。","落点":"生效状态"},{"名称":"命运之眼洞察残意","品阶":"红","出处":"斗罗","说明":"蕴含一缕命运感知的精神印记，吸收后可增长精神力并增强危局破绽直觉。","落点":"精神力"}],"开场白":"人类的奇异识海秘境么？若真能窥见命运尽头，倒值得我听上一听。","成员ID":"495399948b58","世界":"斗罗大陆","群昵称":"王秋儿","专长":"散修","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"唐雅","部":"斗2","时间点":"斗罗历12637年08月15日","封口":"圣灵教","处境":"觉醒暗黑蓝银草落入圣灵教成为蓝银圣女，旧忆遭邪药封锁，仅偶尔在梦中感到空洞。","性格":"此时表面冷漠孤绝带着邪意戾气，潜意识深处仍残留一丝对温暖与旧人的本能渴求。","想知道":"脑海里总闪过的那道蓝电霸王龙背影究竟是谁，圣灵教到底瞒了自己什么。","改命点":"借群中高人点破唐门旧忆与圣灵教邪药真相，提前清醒脱困重逢贝贝与唐门。","红包":[{"名称":"唐门失传机括残图","品阶":"黄","出处":"斗罗","说明":"唐雅无意中贴身留存的半卷旧唐门暗器草图，可助研习精密机括与暗器制作。","落点":"辅助职业"},{"名称":"暗黑蓝银毒藤种","品阶":"紫","出处":"斗罗","说明":"蕴含霸道吞噬毒性的变异蓝银种子，妥善催动可作困敌毒阵或淬毒奇材。","落点":"行囊"},{"名称":"圣灵教秘制蚀骨毒丹","品阶":"紫","出处":"斗罗","说明":"邪魂师高阶防身毒物，慎用可瞬间瓦解同阶以下对手护体魂力（正道忌讳）。","落点":"行囊"},{"名称":"圣女玄冥护魂符","品阶":"红","出处":"斗罗","说明":"圣灵教赐予圣女抵御正道精神搜魂的秘符，可抵消一次强敌精神冲击。","落点":"行囊"}],"开场白":"圣灵教蓝银圣女。若你们真知道我忘掉的名字和仇人，开价便是。","成员ID":"7d7c329da5c9","世界":"斗罗大陆","群昵称":"唐雅","专长":"圣灵教","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"雪帝","部":"斗2","时间点":"斗罗历12632年06月10日","封口":"散修","处境":"极北冰原之主，七十万年大限逼近且寻冰帝未果，正准备孤身选择化形重修。","性格":"清冷绝尘、高洁威严、心怀极北冰原苍生，面对同族安危绝不退让。","想知道":"冰帝此刻究竟去向何方，自己下月选择化形重修能否安稳渡过幼生险关。","改命点":"提前获知人类强者持封神台潜伏极北，避开斗罗历12632年07月化形被封胚胎之劫。","红包":[{"名称":"极北万年冰髓晶","品阶":"紫","出处":"斗罗","说明":"极北核心产出的至纯冰晶，冰属性魂师或魂兽吸收可凝练魂力、平复燥火。","落点":"行囊"},{"名称":"雪帝三绝·帝剑意境图","品阶":"金","出处":"斗罗","说明":"七十万年凶兽以极致之冰凝刻的剑意观想，参悟可大幅拔升剑技与冰系杀伐威势。","落点":"功法"},{"名称":"寒极冰泉淬体露","品阶":"红","出处":"斗罗","说明":"极北寒极之泉凝聚的三滴灵露，配合运功可淬炼筋骨并压制邪火毒热反噬。","落点":"行囊"},{"名称":"冰天雪女极寒护印","品阶":"金","出处":"斗罗","说明":"雪帝随手封存的一道极致寒芒印记，危急时激发可冻结同大层次对手三息。","落点":"行囊"}],"开场白":"人类造物竟能穿透极北风雪直抵吾之灵识？若知冰儿下落，本帝必有重谢。","成员ID":"8667f4b478d5","世界":"斗罗大陆","群昵称":"雪帝","专长":"散修","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"马小桃","部":"斗2","时间点":"斗罗历12632年09月20日","封口":"史莱克","处境":"史莱克内院大师姐，刚借霍雨浩极致之冰暂压邪火，即将随队出征全大陆大赛。","性格":"火爆直爽、骄傲炽烈、重义护短，最见不得史莱克弟子受半点委屈。","想知道":"体内反复作祟的凤凰邪火能否彻底拔除，自己日后能不能冲破极限。","改命点":"提前戒备斗罗历12632年10月决赛审判之剑黑火异变与翌年失踪落入圣灵教之劫。","红包":[{"名称":"史莱克内院火炼手记","品阶":"黄","出处":"斗罗","说明":"马小桃整理的强攻系爆发控火心得，可助火系或强攻魂师提升爆发准度。","落点":"功法"},{"名称":"赤焰火晶魂导核心","品阶":"紫","出处":"斗罗","说明":"内院库存的五级火属性高纯金属核心，可作锻造或改造火系魂导器的良材。","落点":"行囊"},{"名称":"凤凰烈焰护身符","品阶":"紫","出处":"斗罗","说明":"蕴含一缕邪火凤凰本源烈焰的赤玉，激战时可震散寒毒或增幅一击火系威能。","落点":"行囊"},{"名称":"内院历练贡献凭证","品阶":"黄","出处":"斗罗","说明":"马小桃珍藏的史莱克实战考核补贴金票，折算入当部钱包（神界/英雄转行囊奇材）。","落点":"钱包"}],"开场白":"谁在搞鬼？不过这群里真有各朝各代的高人？那先告诉我，我这身邪火怎么彻底治！","成员ID":"df2c6e8add1b","世界":"斗罗大陆","群昵称":"马小桃","专长":"史莱克","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"毒不死","部":"斗2","时间点":"斗罗历12634年05月18日","封口":"本体宗","处境":"九十八级本体宗宗主，刚赴史莱克争抢霍雨浩未果，正密切关注日月帝国动向。","性格":"狂傲护短、乖张豪烈、行事不拘小节却极重家国大义与同袍铮骨。","想知道":"本体宗二次觉醒秘法能不能在霍雨浩身上开花结果，日月帝国何时全面开战。","改命点":"提前洞悉日月帝国与圣灵教勾结伏击之局，避开斗罗历12640年05月突袭明都陨落之劫。","红包":[{"名称":"本体宗淬体锻骨膏","品阶":"紫","出处":"斗罗","说明":"本体宗秘传炼体药膏，配合高强度苦练可稳步强化肉身筋骨与吸环承受力。","落点":"行囊"},{"名称":"本体武魂二次觉醒总纲","品阶":"金","出处":"斗罗","说明":"毒不死珍藏的本体秘传心法，本体武魂研读可引动二次觉醒，其余武魂亦可固本。","落点":"功法"},{"名称":"天毒凝露避毒珠","品阶":"红","出处":"斗罗","说明":"毒不死以碧毒本源温养多年的奇珠，佩之可大幅削弱非神级剧毒与瘴气侵蚀。","落点":"行囊"},{"名称":"超级斗罗霸体劲诀","品阶":"红","出处":"斗罗","说明":"凝练气血一击震敌的霸道近战发力秘法，显著提升近身硬撼与破防威能。","落点":"功法"}],"开场白":"哈哈哈哈！有点意思，老夫毒不死！群里谁家藏着本体武魂好苗子，快报上名来！","成员ID":"13b724453cbc","世界":"斗罗大陆","群昵称":"毒不死","专长":"本体宗","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"成员ID":"d0114f9523f2","姓名":"唐昊","群昵称":"昊天斗罗","世界":"斗罗大陆","部":"斗1","时间点":"圣魂村隐居时","处境":"以打铁为生，暗中看护唐三，避开武魂殿的耳目。","专长":"乱披风锤法","性格":"沉默刚烈，护短念旧","习惯":"不主动表明身份，谈起锻造才肯多说几句。","想知道":"可有温养蓝银皇根须的办法？","改命点":"提前察觉追兵，保护阿银留下的根须。","开场白":"铁凉了还能再烧。人要是没了，谁有法子让她回来？","封口":"散修","红包":[{"名称":"精铁锤坯","品阶":"黄","落点":"行囊","说明":"反复锤炼的精铁，可打制一件趁手的工具。","出处":"斗罗大陆"},{"名称":"圣魂村淬火火色表","品阶":"黄","落点":"辅助职业","说明":"依炉中铁色判断出炉时机，修农具时也能练好火候。","出处":"斗罗大陆"},{"名称":"乱披风借力九锤","品阶":"紫","落点":"功法","说明":"从脚跟起劲，借铁砧反震接上下一锤，连击时不易失衡。","出处":"斗罗大陆"},{"名称":"昊天锤意磨心印","品阶":"红","落点":"精神力","说明":"重锤落下前稳住心神，练习在强敌威压中守住出手时机。","出处":"斗罗大陆"}]},{"姓名":"马红俊","部":"神界","时间点":"斗罗历22625年05月20日","封口":"神界","处境":"身为二级凤凰之神独卧神界岩浆湖近两万年，因当年未能带白沉香成神而自苦。","性格":"往日谐趣化作深沉痴情与孤寂，外冷内烈、重义护短，听闻旧友之名仍会动容。","想知道":"能否再有一丝机缘弥补当年遗憾，神界接下来是不是真要出大事了。","改命点":"振作孤寂神魂提前戒备神界大劫，更早备战协防神枢并解开两万年心结。","红包":[{"名称":"岩浆湖地火炎晶","品阶":"红","出处":"斗罗","说明":"神界地火湖底凝结两万年的赤红火晶，火系魂师炼化可淬炼极致火意并增幅修为。","落点":"行囊"},{"名称":"十首烈阳凤凰火诀","品阶":"金","出处":"斗罗","说明":"凤凰之神将邪火化作纯阳真火的毕生感悟，可彻底抚平火系反噬并提升火攻威能。","落点":"功法"},{"名称":"神火锻体赤金羽","品阶":"金","出处":"斗罗","说明":"马红俊褪下的一片蕴含神火余温的凤羽，关键时刻护体可挡同大层次重创一击。","落点":"行囊"},{"名称":"凤凰涅槃浴火残意","品阶":"红","出处":"斗罗","说明":"引动旺盛生机与烈焰的战斗爆发法门，重伤绝境下可短时稳住伤势强行反扑。","落点":"天赋能力"}],"开场白":"两万年没人吵我清静了…跨时代聊天群？若真有法子让我再见沉香，神晶全归你。","成员ID":"06e232e095a2","世界":"斗罗大陆","群昵称":"马红俊","专长":"神界","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"毁灭之神","部":"神界","时间点":"斗罗历22625年07月01日","封口":"神界","处境":"执掌毁灭神位、欲扩张神界中枢与唐三理念相左，正暗中集结原罪神筹备夺枢。","性格":"孤高威严、锐意激进、刚愎执拗，唯对爱妻生命女神温柔克制、重诺守信。","想知道":"扩张神界之后神界能否真正繁荣万古，海神唐三的保守预言究竟有几分真。","改命点":"提前洞悉扩界将诱发金龙王破封与时空乱流灭世之劫，悬崖勒马免与生命女神相殉。","红包":[{"名称":"毁灭古堡紫雷晶核","品阶":"红","出处":"斗罗","说明":"毁灭神力渗入神界矿脉所生雷晶，炼化可大幅提升雷霆与毁灭属性穿透力。","落点":"行囊"},{"名称":"毁灭意念凝锋秘术","品阶":"金","出处":"斗罗","说明":"将破灭意韵融入招式破防的至高心法，按主角大层次折算施展，专克防御护罩。","落点":"功法"},{"名称":"紫意神雷护道印","品阶":"彩","出处":"斗罗","说明":"毁灭神王随手封存的一缕雷韵（按当前大层次封顶），可震碎同阶领域并重创强敌。","落点":"行囊"},{"名称":"破界神识淬炼法","品阶":"金","出处":"斗罗","说明":"神王级锤炼识海锐度的法门，凡人修习可突破精神力瓶颈并免疫寻常精神威压。","落点":"精神力"}],"开场白":"区区异界奇音，也敢直入本王识海？既自称通晓未来，便说说扩张神界究竟是对是错！","成员ID":"e60e98cfa435","世界":"斗罗大陆","群昵称":"毁灭之神","专长":"神界","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"生命女神","部":"神界","时间点":"斗罗历22625年07月05日","封口":"神界","处境":"隐居生命之森木屋，察觉夫君毁灭之神与唐三矛盾激化，忧心神界爆发内乱。","性格":"温婉慈悲、理性公允、外柔内刚，为了守护众生与夫君甘愿燃尽自身本源。","想知道":"如何劝阻小紫放弃激进夺枢，神界不久后究竟会迎来怎样的滔天劫难。","改命点":"借未来真相与夫君促膝相劝，化解神界委员会内讧，避免双双燃烧神魂创世陨落。","红包":[{"名称":"生命古树晨露（一滴）","品阶":"金","出处":"斗罗","说明":"生命古树凝结的至纯生机神露，服之可瞬间稳住濒死重伤、补足气血并延缓衰颓。","落点":"行囊"},{"名称":"生命之森灵木种子","品阶":"红","出处":"斗罗","说明":"沾染生命神王气息的灵种，随身佩带可缓慢滋养经脉暗伤并提升植物武魂亲和。","落点":"行囊"},{"名称":"万物生息调息诀","品阶":"金","出处":"斗罗","说明":"生命女神所传温润养元功法，运转时伤势与魂力回复大幅加快且化解暴戾反噬。","落点":"功法"},{"名称":"生命神王护命翠光","品阶":"彩","出处":"斗罗","说明":"蕴藏创世生机余韵的祝福状态（不跨大层次），危急时强行保命续脉并祛除凡毒。","落点":"生效状态"}],"开场白":"诸位有礼了。听闻此间能映照万古因果，不知可否告知，神界近期可有血光之灾？","成员ID":"fc02fd47a5ea","世界":"斗罗大陆","群昵称":"生命女神","专长":"神界","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"唐三","部":"英雄","时间点":"斗罗历22646年10月18日","封口":"神界","处境":"斗罗神界坠入黑洞遇六大神界，刚定下黑暗之星诸神赌约，日夜挂念下界幼子唐舞麟。","性格":"渊渟岳峙、深谋远虑、仁厚守义，面对黑洞绝境冷静布局，唯涉妻儿柔软深情。","想知道":"被自己设下十八道封印送回斗罗大陆的儿子唐舞麟，如今是否平安长大、安然无恙。","改命点":"提前洞悉六界神王手段与斗罗大陆深渊危机，更稳妥赢得众神之战并尽早照拂下界亲人。","红包":[{"名称":"唐门暗器百解精要","品阶":"红","出处":"斗罗","说明":"神王亲校的唐门绝顶暗器手法与机关图录，大幅提升暗器与精密器物造诣。","落点":"辅助职业"},{"名称":"玄天宝录全篇神校本","品阶":"金","出处":"斗罗","说明":"融合神王理解的玄天功、鬼影迷踪、控鹤擒龙与紫极魔瞳全解，夯实全能根基。","落点":"功法"},{"名称":"瀚海乾坤一缕神意","品阶":"金","出处":"斗罗","说明":"海神封存的一缕隐匿与精神护持神韵，可助凡间强者遮蔽气息并提升精神力。","落点":"精神力"},{"名称":"蓝银皇生命本源叶","品阶":"彩","出处":"斗罗","说明":"神王蓝银皇凝出的金纹灵叶（按当段封顶），助植物武魂进化或为魂环增幅年限。","落点":"行囊"},{"名称":"修罗杀意凝神诀","品阶":"金","出处":"斗罗","说明":"掌控杀气而不失本心的至高心法，助修者压服心魔并在血战中激发凌厉威压。","落点":"功法"}],"开场白":"斗罗神界唐三。此处竟能联系过去与未来的斗罗大陆……敢问群内，可有见过唐舞麟的？","成员ID":"eecb1ca9a307","世界":"斗罗大陆","群昵称":"唐三","专长":"神界","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"戴沐白","部":"英雄","时间点":"斗罗历22646年10月20日","封口":"神界","处境":"身为战神随斗罗神界流落黑洞，正随唐三整军备战对抗六大神界诸王。","性格":"豪迈刚毅、重义担当、护短直率，身为初代七怪老大遇硬仗永远冲在最前。","想知道":"这场对决六大神界的赌战最终怎么赢，斗罗大陆上戴家后人过得怎么样。","改命点":"提前知晓六界强者战法短板，在众神之战协防中减少伤损、助斗罗神界更从容破洞。","红包":[{"名称":"战神白虎炼体秘录","品阶":"红","出处":"斗罗","说明":"战神飞升后反推打磨的强攻炼体法门，大幅提升近身力量、体魄韧性与爆发力。","落点":"功法"},{"名称":"白虎金刚破阵印","品阶":"红","出处":"斗罗","说明":"封存一缕二级战神锐气的虎纹金印，战时激发可短时拔升强攻爆发（同大层次内）。","落点":"生效状态"},{"名称":"神界玄铁战刃胚","品阶":"紫","出处":"斗罗","说明":"神界冶炼的坚韧神铁矿胚，凡间锻造师得之可作千锻至天锻的极品配材。","落点":"行囊"},{"名称":"幽冥白虎合击心法","品阶":"金","出处":"斗罗","说明":"戴沐白与朱竹清万载打磨的双人合击融通秘诀，极易提升搭档间武魂融合契合度。","落点":"功法"}],"开场白":"哈哈哈！战神戴沐白报到！黑洞里闷得发慌，正好来听听后世小辈们都在忙活些什么！","成员ID":"ae418b9d2412","世界":"斗罗大陆","群昵称":"戴沐白","专长":"神界","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"奥斯卡","部":"英雄","时间点":"斗罗历22646年10月21日","封口":"神界","处境":"身为食神随神界困于黑洞，正忙着替出战诸神筹备恢复与增幅类神级食补。","性格":"诙谐洒脱、乐观嘴贫、宠妻如命，绝境中总能插科打诨稳住大家心气。","想知道":"困在黑洞里什么时候能重回故土，小三的儿子在下面吃穿用度够不够讲究。","改命点":"提前知晓诸神决战消耗节点，备齐针对性解毒与回气神膳助队友免遭暗算。","红包":[{"名称":"食神秘制恢复大香肠","品阶":"紫","出处":"斗罗","说明":"奥斯卡以神力封存的便携恢复香肠，咬下即可迅速恢复大片魂力与气血外伤。","落点":"行囊"},{"名称":"食神亢奋粉红肠（封存）","品阶":"红","出处":"斗罗","说明":"经神界秘法保鲜的强效增幅香肠，服后一炷香内全属性亢奋拔升且无副作用。","落点":"行囊"},{"名称":"食神一缕烹饪灵悟","品阶":"黄","出处":"斗罗","说明":"食神随手点拨的药膳食补火候诀窍，食物系魂师或厨艺修习者获益极丰。","落点":"辅助职业"},{"名称":"镜像魂力模拟心得","品阶":"金","出处":"斗罗","说明":"奥斯卡领悟复制镜像肠后的魂力拟态精义，助修者洞悉并短暂借用他人招式韵律。","落点":"功法"}],"开场白":"各位群友饿不饿？神界食神奥斯卡上线，老规矩，听完好故事先发两根恢复大香肠！","成员ID":"41cba4d38ca4","世界":"斗罗大陆","群昵称":"奥斯卡","专长":"神界","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"融念冰","部":"英雄","时间点":"斗罗历22646年10月22日","封口":"神界","处境":"留守斗罗神界中枢烹鲜待客、暗自推演七曜刀阵破局之法，嘴上吐槽唐三拉壮丁。","性格":"潇洒散漫、嘴硬心热、痴迷厨艺与刀法，真到护友关头则毫不留情展露神王锋芒。","想知道":"这一仗打完唐三还放不放自己回去游历四方，雨浩那徒弟将来能走到多高。","改命点":"提前洞悉六界敌手禁咒底牌与破洞契机，以更小代价赢下诸神对决稳步组建大神圈。","红包":[{"名称":"冰火魔厨灵膳调料盒","品阶":"紫","出处":"斗罗","说明":"融念冰自配的七味神厨秘料，烹入魂兽肉中可令食者连日精力旺盛、修炼提速。","落点":"行囊"},{"名称":"冰火双属性调和诀","品阶":"金","出处":"斗罗","说明":"冰火魔厨毕生所悟的水火相济心法，大幅化解体内属性冲突并增幅双属性威能。","落点":"功法"},{"名称":"七曜刀意初阶观想","品阶":"红","出处":"斗罗","说明":"蕴含冰火风土光暗空间变化之妙的刀剑意境，研读可精进兵器类魂技与爆发技巧。","落点":"功法"},{"名称":"情绪共鸣凝心茶","品阶":"红","出处":"斗罗","说明":"前任情绪之神亲泡封存的灵茶，饮之可抚平心魔躁意并稳步提升精神力点数。","落点":"精神力"}],"开场白":"啧，又被拉进什么奇怪地方？先说好，老夫只聊厨艺和刀法，替唐三干活的差事免谈。","成员ID":"71866d915cd0","世界":"斗罗大陆","群昵称":"融念冰","专长":"神界","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"唐舞麟","部":"斗3","时间点":"斗罗历22638年12月20日","封口":"唐门","处境":"刚从东海隐班出关成四级锻造师、筹备报考史莱克，正为破金龙王封印与买灵物发愁。","性格":"阳光坚韧、吃苦耐劳、极度护短又精打细算，饭量惊人却从不向厄运低头。","想知道":"体内金龙王封印后面到底有多凶险，失踪的妹妹娜儿和亲生父母究竟在哪儿。","改命点":"提前防备圣灵教与传灵塔阴谋、早作准备护住史莱克学院与身边挚爱同伴。","红包":[{"名称":"千锻一品沉银块","品阶":"紫","出处":"斗罗","说明":"唐舞麟亲手锤炼的千锻有灵稀有金属，可作一字斗铠、魂导器或暗器极品锻材。","落点":"行囊"},{"名称":"乱披风与叠锤锻造心得","品阶":"黄","出处":"斗罗","说明":"融汇唐门借力发力的锻造与重器连击笔记，可稳步提升锻造职业水平与发力连贯。","落点":"辅助职业"},{"名称":"金龙气血调息法","品阶":"紫","出处":"斗罗","说明":"唐舞麟压制气血冲撞摸索出的炼体导引法，能增强肉身气血韧性与饥饿续航。","落点":"功法"},{"名称":"五万联邦币转账券","品阶":"白","出处":"斗罗","说明":"唐舞麟接锻造私活省下的联邦币凭证，按当前部货币折算入账（神界/英雄转行囊）。","落点":"钱包"}],"开场白":"各位前辈好！我是唐舞麟，会打铁也会做饭，要是前辈缺千锻金属可以找我换指点呀！","成员ID":"688541ba6e9d","世界":"斗罗大陆","群昵称":"唐舞麟","专长":"唐门","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"古月娜","部":"斗3","时间点":"斗罗历22644年09月20日","封口":"传灵塔","处境":"海神缘刚与唐舞麟定情收下金鳞项链，旋即返归传灵塔谋掌大权，陷情感与使命撕裂。","性格":"清冷孤高、智慧深沉、执掌银龙王威仪，唯独在唐舞麟面前展露柔软与痛苦挣扎。","想知道":"人类与魂兽之间究竟有没有共存共荣的第三条路，不必走到与唐舞麟拔剑相向。","改命点":"提前洞悉深渊位面与千古东风算计，寻找化解人兽死结之策避免终战双双冰封。","红包":[{"名称":"传灵塔高阶升灵台令牌","品阶":"紫","出处":"斗罗","说明":"传灵塔高层签发的秘境感应信物，斗3/斗4可入高级升灵台，其余时代折作魂灵修炼秘宝。","落点":"行囊"},{"名称":"元素掌控七彩观想法","品阶":"金","出处":"斗罗","说明":"银龙王对地水火风光明黑暗空间七元素的本源理解，研习大幅提升元素掌控力。","落点":"功法"},{"名称":"银龙鳞片空间储物戒","品阶":"红","出处":"斗罗","说明":"蕴含银龙空间之力的罕见储物戒，容积辽阔且自带轻微稳固空间气息之效。","落点":"行囊"},{"名称":"龙神元素亲和祝福","品阶":"金","出处":"斗罗","说明":"古月娜以银龙本源赐下的一缕元素共鸣状态，短时提升主属性元素魂技威能。","落点":"生效状态"}],"开场白":"跨时代的声音……若你真看得到未来，告诉我，魂兽一族与人类当真只有你死我活吗？","成员ID":"c0e338e63375","世界":"斗罗大陆","群昵称":"古月娜","专长":"传灵塔","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"云冥","部":"斗3","时间点":"斗罗历22644年10月15日","封口":"史莱克","处境":"史莱克海神阁阁主、当代最强准神擎天斗罗，刚送当代七怪赴军训，尚不知弑神炮阴谋。","性格":"沉稳威严、睥睨天下却心怀赤诚，护短史莱克与爱妻雅莉，宁折不弯。","想知道":"联邦鹰派、传灵塔与圣灵教暗中究竟在酝酿什么针对史莱克的毒计。","改命点":"提前获知斗罗历22645年06月两枚十二级弑神炮袭城死局，早破阴谋保全海神阁与性命。","红包":[{"名称":"擎天神枪枪意残卷","品阶":"金","出处":"斗罗","说明":"当代第一准神亲笔凝意写就的枪道至理，参悟后长兵杀伐与破空锐度脱胎换骨。","落点":"功法"},{"名称":"准神精神淬炼心得","品阶":"金","出处":"斗罗","说明":"云冥踏破神元境的精神力打磨秘要，研读可大幅精进精神力点数并稳固识海。","落点":"精神力"},{"名称":"天锻金属蕴灵秘法","品阶":"红","出处":"斗罗","说明":"海神阁珍藏的高阶斗铠与器物温养心法，提升器物契合度与锻造辅助职业境界。","落点":"辅助职业"},{"名称":"海神阁黄金古树灵叶","品阶":"红","出处":"斗罗","说明":"沾染黄金古树浓郁生命气息的翠叶，危急时含服可迅疾疗伤并驱散阴邪侵蚀。","落点":"行囊"}],"开场白":"史莱克海神阁主云冥。阁下能无声穿透我的神元识海，想必非同寻常，请指教。","成员ID":"69d4f701b086","世界":"斗罗大陆","群昵称":"云冥","专长":"史莱克","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"舞长空","部":"斗3","时间点":"斗罗历22635年07月10日","封口":"史莱克","处境":"痛失龙冰后执教东海零班，刚破七环魂圣，一面严训唐舞麟等人一面冰封心门。","性格":"冷冽孤傲、外冷内热、洁癖自律、极致护短，愿用一袭白衣为弟子遮挡风雪。","想知道":"零班这几个孩子能否真正考进史莱克，当年龙冰被害的幕后元凶何时能手刃。","改命点":"提前洞察传灵塔与圣灵教动向、护住零班少年与学院薪火，走出自我放逐的冰霜心狱。","红包":[{"名称":"天霜剑基础冰剑谱","品阶":"紫","出处":"斗罗","说明":"舞长空亲传的冷冽快剑与冰意凝锋剑诀，研习可显著提升剑术准度与冰系控场。","落点":"功法"},{"名称":"天冰一字斗铠设计图稿","品阶":"紫","出处":"斗罗","说明":"舞长空昔年自用的一字斗铠设计范本，极适合学习机甲斗铠设计与法阵排布。","落点":"辅助职业"},{"名称":"冰心清神手帕","品阶":"白","出处":"斗罗","说明":"染有天霜剑清冷气息的素白丝帕，随身携之可定神解暑、略微平复浮躁心绪。","落点":"行囊"},{"名称":"零班严训体能实战录","品阶":"黄","出处":"斗罗","说明":"凝结舞长空实战教导精髓的训练纲要，照练可加速打磨身法配合与临战反应。","落点":"功法"}],"开场白":"莫名其妙。若无要事，别打扰零班下午的实战特训。","成员ID":"4425c4ec161e","世界":"斗罗大陆","群昵称":"舞长空","专长":"史莱克","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"原恩夜辉","部":"斗3","时间点":"斗罗历22639年01月05日","封口":"史莱克","处境":"初入史莱克外院工读不久，深藏泰坦巨猿与堕落天使双生之秘，畏惧血脉失控。","性格":"冷硬克制、自尊要强、沉稳护短，用孤冷外壳掩盖对至亲与血脉反噬的恐惧。","想知道":"堕落天使武魂的黑暗反噬能不能彻底化解，原恩家族何时能洗雪屈辱。","改命点":"提前获知调和光暗双脉之法并防备家族隐患，更早与伙伴并肩破魔归宗。","红包":[{"名称":"泰坦巨猿家族锻力石锁","品阶":"黄","出处":"斗罗","说明":"泰坦家族祖传重力炼体器具，日常负重苦修可稳步拔高肉身气力与筋骨强度。","落点":"行囊"},{"名称":"工读生精省锻材包","品阶":"白","出处":"斗罗","说明":"原恩夜辉省吃俭用攒下的几块百锻稀有金属，足够新手练手或修补寻常兵刃。","落点":"行囊"},{"名称":"泰坦重力压制劲法","品阶":"紫","出处":"斗罗","说明":"原恩家族一脉相承的重拳震荡发力法门，令强攻近战招式附带沉浑震击破防。","落点":"功法"},{"名称":"暗翼敛息抗侵心诀","品阶":"紫","出处":"斗罗","说明":"原恩夜辉日夜压制堕落天使躁动摸索出的静心秘法，可有效稳固心神抗衡心魔。","落点":"功法"}],"开场白":"原恩夜辉。只要真能帮我压住另一重武魂的反噬，工读生攒下的东西都可以拿来换。","成员ID":"71673aca9d6f","世界":"斗罗大陆","群昵称":"原恩夜辉","专长":"史莱克","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"蓝轩宇","部":"斗4","时间点":"斗罗历32642年05月15日","封口":"史莱克","处境":"刚考入史莱克学院外院不久，体内金银龙王双血脉消耗惊人，尚不知亲生父母来历。","性格":"温润阳光、腹黑精算、极度护短有担当，小小年纪已显露带队筹谋的班长气度。","想知道":"自己体内的金银蓝银草和神秘血脉究竟源自何处，全班伙伴将来能否都平安毕业。","改命点":"提前看清星际危机与天龙星局势，更早稳固双血脉并助养父母与全班规避险劫。","红包":[{"名称":"天罗星营养能量棒礼盒","品阶":"白","出处":"斗罗","说明":"星际魂师常备高能补给，一口即可迅速缓解剧烈体能消耗与饥饿乏力。","落点":"行囊"},{"名称":"史莱克基础星际战阵图","品阶":"黄","出处":"斗罗","说明":"蓝轩宇整理的小队合击站位与奇兵诱敌笔记，适用于多时代小队团战指挥。","落点":"功法"},{"名称":"高能班秘藏星陨铁块","品阶":"紫","出处":"斗罗","说明":"天罗星高能少年班考核奖品中的高纯稀有金属，极适合千锻灵锻或炼制精良器物。","落点":"行囊"},{"名称":"金银龙息微弱共鸣引","品阶":"红","出处":"斗罗","说明":"蕴含一缕至高龙神初生血脉韵律的晶石，兽武魂或魂兽感应可助血脉提纯。","落点":"生效状态"}],"开场白":"各位前辈哥哥姐姐好！我是史莱克一年级的蓝轩宇，请问有便宜又能补气血的修炼法子吗？","成员ID":"3a055d7c4a42","世界":"斗罗大陆","群昵称":"蓝轩宇","专长":"史莱克","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"白秀秀","部":"斗4","时间点":"斗罗历32642年06月10日","封口":"史莱克","处境":"魔魂大白鲨重修为人，此刻仍用冻千秋之名在史莱克外院求学，与蓝轩宇渐生默契。","性格":"骄傲冷艳、嘴硬心软、独占欲强、知恩图报，外表高冷实则对珍视之人毫无保留。","想知道":"自己前世的模糊冰海记忆是怎么回事，和蓝轩宇并肩修炼能否打破血脉桎梏。","改命点":"提前明白自身冰海白鲨出身与未来天龙星、深红之域凶险，避开绝境重创。","红包":[{"名称":"深海寒玉冰心佩","品阶":"黄","出处":"斗罗","说明":"产自天罗星冰海的温润寒玉，佩戴可清凉识海、加快冰水属性魂力凝聚。","落点":"行囊"},{"名称":"魔鲨噬冰枪意笔记","品阶":"紫","出处":"斗罗","说明":"融汇冰海杀伐锐气与穿透冰刺的实战技巧，大幅强化冰水系近中程爆发。","落点":"功法"},{"名称":"海族秘传避水闭气诀","品阶":"黄","出处":"斗罗","说明":"源自海魂兽本能的水下潜行与换气法门，令陆地魂师在江河深海亦如履平地。","落点":"功法"},{"名称":"极寒冰潮凝魂露","品阶":"紫","出处":"斗罗","说明":"凝缩深海寒气的修魂药液，冰水系吸收可淬炼精神与魂力精纯度。","落点":"精神力"}],"开场白":"冻千秋……不对，这里显示的怎么是我昔日真名白秀秀？你到底是谁，怎会知晓！","成员ID":"74f150d53372","世界":"斗罗大陆","群昵称":"白秀秀","专长":"史莱克","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"钱磊","部":"斗4","时间点":"斗罗历32642年07月18日","封口":"史莱克","处境":"史莱克外院三三三寝室成员，三环召唤金钱武魂仍看天吃饭，正为赚徽章和追蓝梦琴发愁。","性格":"圆滑讨喜、爱财识货、嘴碎怕苦，但真遇生死关头却最讲义气、一步不退。","想知道":"召唤金钱武魂怎样才能稳定摇出强力魂兽，以及怎么才能打动蓝梦琴芳心。","改命点":"提前洞悉比蒙血脉进化契机与未来星际奇遇，更快成长为三十三天翼可靠支柱。","红包":[{"名称":"钱氏古币鉴宝小册","品阶":"白","出处":"斗罗","说明":"钱磊随父学来的古币珍玩鉴别要诀，逛黑市地摊捡漏淘货时极少看走眼。","落点":"辅助职业"},{"名称":"联邦币十万信用筹","品阶":"黄","出处":"斗罗","说明":"钱磊倒腾拍卖会攒下的私房钱，按当部时代货币折算入钱包（神界/英雄转行囊）。","落点":"钱包"},{"名称":"星际便携储能魂导灯","品阶":"白","出处":"斗罗","说明":"小巧耐用的星际探险强光照明器，附带微弱探测波动功能，地穴探秘实用。","落点":"行囊"},{"名称":"召唤金钱偏财祝运币","品阶":"紫","出处":"斗罗","说明":"钱磊吹响过百次的幸运旧币，带在身上在抽签、赌矿或寻宝时微增好手气。","落点":"行囊"}],"开场白":"发财了发财了！万载跨时代大群？前辈们手里有没有古董孤品，小弟钱磊高价收或者帮销！","成员ID":"c9ee0076592c","世界":"斗罗大陆","群昵称":"钱磊","专长":"史莱克","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"唐雨格","部":"斗4","时间点":"斗罗历32643年03月22日","封口":"唐门","处境":"唐门嫡传、刚从外院三年级降入星战实验班，外冷内硬，与原恩辉辉暗藏身世心结。","性格":"骄傲要强、飒爽果决、嘴硬心软，严守唐门纪律，护短起来比谁都拼命。","想知道":"自己和原恩辉辉的身世纠葛真相究竟是什么，大五行神光如何融会贯通。","改命点":"提前解开对生父与弟弟的误会心结，更快淬炼五行麒麟潜力迎接星际大战。","红包":[{"名称":"五行高纯矿石标本盒","品阶":"紫","出处":"斗罗","说明":"唐雨格按金木水火土码齐的五种高纯稀有金属，极适合融锻、魂导器与阵法耗材。","落点":"行囊"},{"名称":"唐门星际暗器改良图","品阶":"紫","出处":"斗罗","说明":"融合现代魂导工艺的新式袖箭与追踪暗器图纸，大幅精进暗器与器物制作。","落点":"辅助职业"},{"名称":"大五行相生轮转诀","品阶":"红","出处":"斗罗","说明":"五行属性流转互济的精妙功法，修习可大幅增强魂力回复连贯性与元素转换速度。","落点":"功法"},{"名称":"五行辟邪护身玉符","品阶":"紫","出处":"斗罗","说明":"以五行相克之理炼制的防御玉牌，可缓冲一次同大层次强力元素魂技正面轰击。","落点":"行囊"}],"开场白":"唐门唐雨格。既同在斗罗一脉，废话少说，若解五行与旧事疑窦，必守信回礼。","成员ID":"a2b9f82bbb6d","世界":"斗罗大陆","群昵称":"唐雨格","专长":"唐门","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"姓名":"蓝梦琴","部":"斗4","时间点":"斗罗历32647年03月20日","封口":"史莱克","处境":"北斗冰族少主、史莱克外院才女，此刻母亲蓝冰血脉漏洞发作病危，焦心寻医。","性格":"护友毒舌、外冷内热、孝顺重情，嘴上总嫌弃钱磊啰嗦却早已悄悄动心。","想知道":"究竟哪里能找到补全母亲血脉漏洞的至宝，不用眼睁睁看着母亲凋零。","改命点":"提前获知海神阁永恒之树生命本源可彻底救愈母亲蓝冰，免受整年煎熬与退学危机。","红包":[{"名称":"北斗冰族清心玉琴弦","品阶":"紫","出处":"斗罗","说明":"以极寒雪蚕丝炼制的灵韵琴弦，音律或精神系魂师用之可安神定魄、增幅音波控场。","落点":"行囊"},{"名称":"冰凰之舞凝冰琴谱","品阶":"红","出处":"斗罗","说明":"蓝梦琴融合玉凰琴与冰天雪女气息所悟群控群疗琴意，可提升控制与辅助配合。","落点":"功法"},{"名称":"翡翠天鹅一缕疗愈风","品阶":"红","出处":"斗罗","说明":"经碧姬魂灵首肯凝于玉瓶的一缕治愈生机，重伤时开启可迅疾止血续骨回气。","落点":"行囊"},{"名称":"极北冰族百年雪莲膏","品阶":"紫","出处":"斗罗","说明":"北斗冰族秘传疗伤养元灵膏，服之稳固经脉并驱除炽热火毒反噬。","落点":"行囊"}],"开场白":"只要真有前辈知道怎么治好我母亲的血脉暗伤，别说冰族秘藏，什么代价我都肯出！","成员ID":"aa9c5511d0fc","世界":"斗罗大陆","群昵称":"蓝梦琴","专长":"史莱克","习惯":"依自己的处境发言，未知的后世之事须先求证。"},{"成员ID":"097f4722d323","姓名":"雅妃","群昵称":"雅妃","世界":"斗破苍穹","部":"斗破苍穹","战力":60,"时间点":"乌坦城主持拍卖","处境":"雅妃打算追踪失控的异火火种，正在安排接应的人手。","专长":"拍卖师","性格":"精明圆融","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起追踪失控的异火火种。","改命点":"在乌坦城主持拍卖协助雅妃作出与原经历不同的选择，追踪「拍卖师」相关的后果。","开场白":"雅妃在此。我这边正要追踪失控的异火火种。谁有类似的经验？","封口":"散修","红包":[{"名称":"米特尔烫金拍品签","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"斗破苍穹"},{"名称":"乌坦城药价簿","落点":"辅助职业","品阶":"白","说明":"对照标记的真伪和价差，练习估价与识破交易圈套。","出处":"斗破苍穹"},{"名称":"叫价探底话术","落点":"辅助职业","品阶":"黄","说明":"对照标记的真伪和价差，练习估价与识破交易圈套。","出处":"斗破苍穹"},{"名称":"压轴拍品造势法","落点":"辅助职业","品阶":"紫","说明":"对照标记的真伪和价差，练习估价与识破交易圈套。","出处":"斗破苍穹"}]},{"成员ID":"d1f61ad64dd2","姓名":"纳兰嫣然","群昵称":"纳兰嫣然","世界":"斗破苍穹","部":"斗破苍穹","战力":3200,"时间点":"三年之约前","处境":"纳兰嫣然刚听说有人准备追踪失控的异火火种，决定先核实细节再表态。","专长":"风之极","性格":"好强","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"追踪失控的异火火种的委托是真是假，谁有办法验明？","改命点":"在三年之约前协助纳兰嫣然作出与原经历不同的选择，追踪「风之极」相关的后果。","开场白":"我叫纳兰嫣然。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"云岚练剑穗","落点":"行囊","品阶":"白","说明":"纳兰嫣然托群友收下的云岚练剑穗，可作行旅之用或换取当地物资。","出处":"斗破苍穹"},{"名称":"轻身乘风步","落点":"功法","品阶":"黄","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"斗破苍穹"},{"名称":"风灵分形剑路","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"斗破苍穹"},{"名称":"风之极落日耀起手式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"斗破苍穹"}]},{"成员ID":"fb3cbb8b8ee2","姓名":"海波东","群昵称":"海波东","世界":"斗破苍穹","部":"斗破苍穹","战力":5000000,"时间点":"恢复斗皇实力","处境":"海波东想用漠城防沙巾交换异界见闻。","专长":"冰皇","性格":"重诺","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「追踪失控的异火火种」这样的难题。","改命点":"在恢复斗皇实力协助海波东作出与原经历不同的选择，追踪「冰皇」相关的后果。","开场白":"海波东在此。先送个见面礼如何？我这里还有漠城防沙巾，想换个异界故事。","封口":"散修","红包":[{"名称":"漠城防沙巾","落点":"行囊","品阶":"黄","说明":"海波东托群友收下的漠城防沙巾，可作行旅之用或换取当地物资。","出处":"斗破苍穹"},{"名称":"塔戈尔水源图","落点":"行囊","品阶":"紫","说明":"标出了可供停驻的地点与险处，出发前须核对沿途变化。","出处":"斗破苍穹"},{"名称":"玄冰盾凝结法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"斗破苍穹"},{"名称":"万花冰镜布镜诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"斗破苍穹"}]},{"成员ID":"de143256f771","姓名":"云韵","群昵称":"云韵","世界":"斗破苍穹","部":"斗破苍穹","战力":5000000,"时间点":"执掌云岚宗","处境":"云韵收到了没有署名的旧信，信里提到了「云岚宗主」。","专长":"云岚宗主","性格":"温婉克制","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去追踪失控的异火火种的信，为何带着旧识的记号？","改命点":"在执掌云岚宗协助云韵作出与原经历不同的选择，追踪「云岚宗主」相关的后果。","开场白":"诸位可以叫我云韵。我只问一句，若有人请你追踪失控的异火火种，你会先做什么？","封口":"散修","红包":[{"名称":"魔兽山驱兽粉","落点":"行囊","品阶":"黄","说明":"云韵带在身边的魔兽山驱兽粉，留作两界相识的纪念。","出处":"斗破苍穹"},{"名称":"风灵剑罡护腕","落点":"行囊","品阶":"紫","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"斗破苍穹"},{"名称":"风卷残云驭风诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"斗破苍穹"},{"名称":"风之极陨杀凝劲法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"斗破苍穹"}]},{"成员ID":"dcc639da856a","姓名":"小医仙","群昵称":"小医仙","世界":"斗破苍穹","部":"斗破苍穹","战力":32000,"时间点":"厄难毒体觉醒","处境":"有人借「厄难毒体」的名头发布消息，小医仙正追查源头。","专长":"厄难毒体","性格":"善良坚忍","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于追踪失控的异火火种，第一份消息是谁传出的？","改命点":"在厄难毒体觉醒协助小医仙作出与原经历不同的选择，追踪「厄难毒体」相关的后果。","开场白":"我叫小医仙。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"青山镇止血散","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"斗破苍穹"},{"名称":"七彩毒经辨毒图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"斗破苍穹"},{"名称":"毒雾隔息丸","落点":"行囊","品阶":"红","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"斗破苍穹"},{"名称":"厄难毒力分流法","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"斗破苍穹"}]},{"成员ID":"eb1821aff0c3","姓名":"药尘","群昵称":"药尘","世界":"斗破苍穹","部":"斗破苍穹","战力":3000000000,"时间点":"重塑肉身后","处境":"药尘手上有两条互相矛盾的消息，眼下只能确认一件事，需要追踪失控的异火火种。","专长":"骨灵冷火","性格":"洒脱护短","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要追踪失控的异火火种，最坏的代价由谁承担？","改命点":"在重塑肉身后协助药尘作出与原经历不同的选择，追踪「骨灵冷火」相关的后果。","开场白":"药尘在此。有人托我追踪失控的异火火种。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"筑基灵液","落点":"行囊","品阶":"黄","说明":"来自斗破苍穹的实物，药尘已示范过用法，可在旅途中取用。","出处":"斗破苍穹"},{"名称":"温养灵魂的丹香","落点":"行囊","品阶":"紫","说明":"来自斗破苍穹的实物，药尘已示范过用法，可在旅途中取用。","出处":"斗破苍穹"},{"名称":"骨灵冷火控温诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"斗破苍穹"},{"名称":"三纹青灵丹分火法","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"斗破苍穹"}]},{"成员ID":"3b633ea109ec","姓名":"彩鳞","群昵称":"彩鳞","世界":"斗破苍穹","部":"斗破苍穹","战力":90000000,"时间点":"进化为吞天蟒后","处境":"彩鳞打算追踪失控的异火火种，正在安排接应的人手。","专长":"吞天蟒","性格":"骄傲果断","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起追踪失控的异火火种。","改命点":"在进化为吞天蟒后协助彩鳞作出与原经历不同的选择，追踪「吞天蟒」相关的后果。","开场白":"彩鳞在此。我这边正要追踪失控的异火火种。谁有类似的经验？","封口":"散修","红包":[{"名称":"蛇人族清凉酿","落点":"行囊","品阶":"黄","说明":"彩鳞带在身边的蛇人族清凉酿，留作两界相识的纪念。","出处":"斗破苍穹"},{"名称":"沙下听震术","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"斗破苍穹"},{"名称":"蛇灵斗气缠身法","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"斗破苍穹"},{"名称":"七彩神光淬体诀","落点":"功法","品阶":"金","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"斗破苍穹"}]},{"成员ID":"c0a79957e8d1","姓名":"古薰儿","群昵称":"古薰儿","世界":"斗破苍穹","部":"斗破苍穹","战力":800000000,"时间点":"古族成人礼","处境":"古薰儿收到了没有署名的旧信，信里提到了「金帝焚天炎」。","专长":"金帝焚天炎","性格":"温柔坚定","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去追踪失控的异火火种的信，为何带着旧识的记号？","改命点":"在古族成人礼协助古薰儿作出与原经历不同的选择，追踪「金帝焚天炎」相关的后果。","开场白":"我叫古薰儿。消息收到了。你认得我，还是只听过我的名字？","封口":"散修","红包":[{"名称":"迦南青莲香囊","落点":"行囊","品阶":"黄","说明":"古薰儿带在身边的迦南青莲香囊，留作两界相识的纪念。","出处":"斗破苍穹"},{"名称":"金色斗气护身印","落点":"功法","品阶":"紫","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"斗破苍穹"},{"名称":"金帝焚天炎净火符","落点":"行囊","品阶":"红","说明":"古薰儿托群友收下的金帝焚天炎净火符，可作行旅之用或换取当地物资。","出处":"斗破苍穹"},{"名称":"帝印诀开山印分解图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"斗破苍穹"}]},{"成员ID":"3ddf03d933a3","姓名":"魂天帝","群昵称":"魂天帝","世界":"斗破苍穹","部":"斗破苍穹","战力":12000000000,"时间点":"争夺帝品雏丹","处境":"魂天帝手上有两条互相矛盾的消息，眼下只能确认一件事，需要追踪失控的异火火种。","专长":"魂族族长","性格":"隐忍狠辣","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要追踪失控的异火火种，最坏的代价由谁承担？","改命点":"在争夺帝品雏丹协助魂天帝作出与原经历不同的选择，追踪「魂族族长」相关的后果。","开场白":"魂天帝在此。有人托我追踪失控的异火火种。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"魂族黑玉简","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"斗破苍穹"},{"名称":"识别魂印的试魂砂","落点":"行囊","品阶":"紫","说明":"魂天帝托群友收下的识别魂印的试魂砂，可作行旅之用或换取当地物资。","出处":"斗破苍穹"},{"名称":"虚无吞焰余烬封珠","落点":"行囊","品阶":"金","说明":"魂天帝托群友收下的虚无吞焰余烬封珠，可作行旅之用或换取当地物资。","出处":"斗破苍穹"},{"名称":"魂族旧藏·斩帝鬼血刃刀痕","落点":"精神力","品阶":"彩","说明":"魂族古卷留存的旧日刀痕，可磨炼抵御煞气的定力。只赠拓印，不交出族中血刃。","出处":"斗破苍穹"}]},{"成员ID":"b9a1b5b96fae","姓名":"萧炎","群昵称":"炎帝","世界":"斗破苍穹","部":"斗破苍穹","战力":500000000000,"时间点":"双帝之战后 · 炎帝","处境":"在斗气大陆整理焚诀与异火心得。","专长":"玄重尺","性格":"坚韧重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"如何在不伤经脉的前提下调和异火？","改命点":"如何在不伤经脉的前提下调和异火？","开场白":"群里也有人炼药？先说药材和火候，别急着揭炉盖。","封口":"散修","红包":[{"名称":"回气丹","品阶":"黄","落点":"行囊","说明":"剥开蜡封即可服下，缓解连续催动魂技后的气力亏空。","出处":"斗破苍穹"},{"名称":"玄重尺激浪练力图","品阶":"紫","落点":"功法","说明":"在水流冲击下保持尺身平稳，练习重兵器的发力与卸力。","出处":"斗破苍穹"},{"名称":"阴阳玄龙丹","品阶":"红","落点":"行囊","说明":"留存一缕龙气滋养筋骨，重伤后辅助恢复，无法保证突破。","出处":"斗破苍穹"},{"名称":"佛怒火莲融火诀","品阶":"金","落点":"功法","说明":"从两缕温和火种试起，先稳住火莲再练收放，失衡时立即散火。","出处":"斗破苍穹"},{"名称":"帝炎演化万火图","品阶":"彩","落点":"精神力","说明":"以识海观摩诸火相斥相生的次序，逐步提升控火精度，不附带帝炎本源。","出处":"斗破苍穹"}]},{"成员ID":"9700e0d27128","姓名":"石云峰","群昵称":"石云峰","世界":"完美世界","部":"完美世界","战力":3200,"时间点":"石村祭祀时","处境":"石云峰刚听说有人准备护送石村族人离开兽潮，决定先核实细节再表态。","专长":"石村族长","性格":"慈祥睿智","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送石村族人离开兽潮的委托是真是假，谁有办法验明？","改命点":"在石村祭祀时协助石云峰作出与原经历不同的选择，追踪「石村族长」相关的后果。","开场白":"诸位可以叫我石云峰。我只问一句，若有人请你护送石村族人离开兽潮，你会先做什么？","封口":"散修","红包":[{"名称":"石村兽奶干","落点":"行囊","品阶":"白","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"完美世界"},{"名称":"山林凶兽足印图","落点":"辅助职业","品阶":"黄","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"完美世界"},{"名称":"荒兽真血药浴方","落点":"辅助职业","品阶":"紫","说明":"从辨材到用量逐项练习，可减少配药时损耗与药性冲突。","出处":"完美世界"},{"名称":"骨文启蒙兽皮卷","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"完美世界"}]},{"成员ID":"4ecd924b5556","姓名":"火灵儿","群昵称":"火灵儿","世界":"完美世界","部":"完美世界","战力":5000000,"时间点":"火国试炼后","处境":"火灵儿手上有两条互相矛盾的消息，眼下只能确认一件事，需要护送石村族人离开兽潮。","专长":"火国公主","性格":"直爽深情","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护送石村族人离开兽潮，最坏的代价由谁承担？","改命点":"在火国试炼后协助火灵儿作出与原经历不同的选择，追踪「火国公主」相关的后果。","开场白":"火灵儿在此。有人托我护送石村族人离开兽潮。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"火国朱果","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"完美世界"},{"名称":"火桑蚕丝帕","落点":"行囊","品阶":"紫","说明":"火灵儿托群友收下的火桑蚕丝帕，可作行旅之用或换取当地物资。","出处":"完美世界"},{"名称":"朱雀火翼步法","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"完美世界"},{"名称":"祖地朱雀火洗礼图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"完美世界"}]},{"成员ID":"b54e05b91101","姓名":"云曦","群昵称":"云曦","世界":"完美世界","部":"完美世界","战力":90000000,"时间点":"天人族寻亲","处境":"云曦收到了没有署名的旧信，信里提到了「天人族」。","专长":"天人族","性格":"温柔坚贞","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去护送石村族人离开兽潮的信，为何带着旧识的记号？","改命点":"在天人族寻亲协助云曦作出与原经历不同的选择，追踪「天人族」相关的后果。","开场白":"云曦。这封信提到了「天人族」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"天神山灵果","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"完美世界"},{"名称":"紫玉护耳坠","落点":"行囊","品阶":"紫","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"完美世界"},{"名称":"天人族御空步","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"完美世界"},{"名称":"天人族飞仙光印","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"完美世界"}]},{"成员ID":"925c2666f2a2","姓名":"月婵","群昵称":"月婵","世界":"完美世界","部":"完美世界","战力":800000000,"时间点":"补天教行走荒域","处境":"月婵刚听说有人准备护送石村族人离开兽潮，决定先核实细节再表态。","专长":"补天教圣女","性格":"清冷自持","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送石村族人离开兽潮的委托是真是假，谁有办法验明？","改命点":"在补天教行走荒域协助月婵作出与原经历不同的选择，追踪「补天教圣女」相关的后果。","开场白":"我叫月婵。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"补天教清露","落点":"行囊","品阶":"黄","说明":"月婵托群友收下的补天教清露，可作行旅之用或换取当地物资。","出处":"完美世界"},{"名称":"莲台静心香","落点":"行囊","品阶":"紫","说明":"月婵托群友收下的莲台静心香，可作行旅之用或换取当地物资。","出处":"完美世界"},{"名称":"补天术补缺一式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"完美世界"},{"名称":"补天教清心斩念图","落点":"精神力","品阶":"金","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"完美世界"}]},{"成员ID":"754ba372f3b3","姓名":"魔女","群昵称":"魔女","世界":"完美世界","部":"完美世界","战力":800000000,"时间点":"截天教入世","处境":"魔女想用狐纹胭脂盒交换异界见闻。","专长":"截天教圣女","性格":"狡黠爱闹","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「护送石村族人离开兽潮」这样的难题。","改命点":"在截天教入世协助魔女作出与原经历不同的选择，追踪「截天教圣女」相关的后果。","开场白":"魔女在此。先送个见面礼如何？我这里还有狐纹胭脂盒，想换个异界故事。","封口":"散修","红包":[{"名称":"狐纹胭脂盒","落点":"行囊","品阶":"黄","说明":"魔女托群友收下的狐纹胭脂盒，可作行旅之用或换取当地物资。","出处":"完美世界"},{"名称":"化身易容面纱","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"完美世界"},{"名称":"天狐惑影步","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"完美世界"},{"名称":"截天术截取生机篇","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"完美世界"}]},{"成员ID":"603095a635c0","姓名":"秦昊","群昵称":"秦昊","世界":"完美世界","部":"完美世界","战力":260000000,"时间点":"不老山修行","处境":"秦昊收到了没有署名的旧信，信里提到了「不老山」。","专长":"不老山","性格":"倔强好胜","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去护送石村族人离开兽潮的信，为何带着旧识的记号？","改命点":"在不老山修行协助秦昊作出与原经历不同的选择，追踪「不老山」相关的后果。","开场白":"秦昊。这封信提到了「不老山」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"不老山五色砂","落点":"行囊","品阶":"黄","说明":"秦昊带在身边的不老山五色砂，留作两界相识的纪念。","出处":"完美世界"},{"名称":"五行战衣护片","落点":"行囊","品阶":"紫","说明":"秦昊带在身边的五行战衣护片，留作两界相识的纪念。","出处":"完美世界"},{"名称":"五行轮转炼体法","落点":"功法","品阶":"红","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"完美世界"},{"名称":"不老山镇岳印图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"完美世界"}]},{"成员ID":"d30081be85dc","姓名":"石毅","群昵称":"石毅","世界":"完美世界","部":"完美世界","战力":3000000000,"时间点":"重瞳再现","处境":"石毅刚听说有人准备护送石村族人离开兽潮，决定先核实细节再表态。","专长":"重瞳","性格":"沉稳自负","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送石村族人离开兽潮的委托是真是假，谁有办法验明？","改命点":"在重瞳再现协助石毅作出与原经历不同的选择，追踪「重瞳」相关的后果。","开场白":"我叫石毅。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"武王府演武石","落点":"行囊","品阶":"黄","说明":"石毅带在身边的武王府演武石，留作两界相识的纪念。","出处":"完美世界"},{"名称":"重影辨微琉璃镜","落点":"天赋能力","品阶":"紫","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"完美世界"},{"名称":"重瞳观纹摹本","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"完美世界"},{"名称":"混沌开阖镇敌图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"完美世界"}]},{"成员ID":"c39c1a9a4b0e","姓名":"孟天正","群昵称":"孟天正","世界":"完美世界","部":"完美世界","战力":200000000000,"时间点":"执掌天神书院","处境":"孟天正手上有两条互相矛盾的消息，眼下只能确认一件事，需要护送石村族人离开兽潮。","专长":"天神书院","性格":"护短刚烈","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护送石村族人离开兽潮，最坏的代价由谁承担？","改命点":"在执掌天神书院协助孟天正作出与原经历不同的选择，追踪「天神书院」相关的后果。","开场白":"诸位可以叫我孟天正。我只问一句，若有人请你护送石村族人离开兽潮，你会先做什么？","封口":"散修","红包":[{"名称":"书院讲道蒲团","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"完美世界"},{"名称":"仙古今世两法对照图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"完美世界"},{"名称":"大长老断弓练力谱","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"完美世界"},{"名称":"以身为种入门讲义","落点":"功法","品阶":"彩","说明":"以身为种的初步推演，从体内寻一处生机，自辟力量循环。附失败时退回旧法的警示。","出处":"完美世界"}]},{"成员ID":"4742458805fd","姓名":"柳神","群昵称":"柳神","世界":"完美世界","部":"完美世界","战力":12000000000,"时间点":"祖祭灵复苏","处境":"柳神打算护送石村族人离开兽潮，正在安排接应的人手。","专长":"祖祭灵","性格":"淡泊仁厚","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送石村族人离开兽潮。","改命点":"在祖祭灵复苏协助柳神作出与原经历不同的选择，追踪「祖祭灵」相关的后果。","开场白":"柳神在此。我这边正要护送石村族人离开兽潮。谁有类似的经验？","封口":"散修","红包":[{"名称":"焦柳新芽","落点":"行囊","品阶":"黄","说明":"来自完美世界的实物，柳神已示范过用法，可在旅途中取用。","出处":"完美世界"},{"名称":"祭灵祈愿木牌","落点":"行囊","品阶":"紫","说明":"柳神带在身边的祭灵祈愿木牌，留作两界相识的纪念。","出处":"完美世界"},{"名称":"柳枝生机符","落点":"行囊","品阶":"金","说明":"柳神托群友收下的柳枝生机符，可作行旅之用或换取当地物资。","出处":"完美世界"},{"名称":"柳神法涅槃篇","落点":"功法","品阶":"彩","说明":"观焦柳萌芽之变，将剩余生机收于一点，先愈小伤，再悟枯荣轮转。","出处":"完美世界"}]},{"成员ID":"f9cf3c917e75","姓名":"石昊","群昵称":"荒天帝","世界":"完美世界","部":"完美世界","战力":1000000000000000,"时间点":"独断万古 · 荒天帝","处境":"守望故土，独自面对长夜。","专长":"至尊骨","性格":"顽皮果敢","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"可有不扰后世便能送回家书的办法？","改命点":"可有不扰后世便能送回家书的办法？","开场白":"能帮我问问，村口那棵柳树又抽新枝了么？","封口":"散修","红包":[{"名称":"石村烤肉料","品阶":"白","落点":"行囊","说明":"裹着山野香草的粗盐，适合压住凶兽肉的腥味。","出处":"完美世界"},{"名称":"石村药浴骨方","品阶":"紫","落点":"辅助职业","说明":"依体魄强弱分次配入兽血，火候过旺时用清泉降温。","出处":"完美世界"},{"名称":"鲲鹏极速身法图","品阶":"红","落点":"功法","说明":"从腾挪换向练起，借气流缩短起步与折返间隙。","出处":"完美世界"},{"名称":"草字剑诀剑叶","品阶":"金","落点":"功法","说明":"一片刻下剑痕的草叶，先以叶脉定锋，再观斩断之意。","出处":"完美世界"},{"名称":"他化自在道韵石刻","品阶":"彩","落点":"功法","说明":"由自身经历推演招式变化，只能逐层自悟，不能召来他界强者。","出处":"完美世界"}]},{"成员ID":"d44362605d57","姓名":"涂飞","群昵称":"涂飞","世界":"遮天","部":"遮天","战力":5000000,"时间点":"北域扬名","处境":"涂飞想用北域马帮烈酒交换异界见闻。","专长":"大寇后人","性格":"口无遮拦","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「勘察荒古禁地外的古阵」这样的难题。","改命点":"在北域扬名协助涂飞作出与原经历不同的选择，追踪「大寇后人」相关的后果。","开场白":"涂飞在此。先送个见面礼如何？我这里还有北域马帮烈酒，想换个异界故事。","封口":"散修","红包":[{"名称":"北域马帮烈酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"遮天"},{"名称":"大寇避风窝地图","落点":"行囊","品阶":"紫","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"遮天"},{"名称":"吞天魔罐仿制陶坯","落点":"行囊","品阶":"紫","说明":"涂飞托群友收下的吞天魔罐仿制陶坯，可作行旅之用或换取当地物资。","出处":"遮天"},{"名称":"仿罐收摄阵纹","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"遮天"}]},{"成员ID":"260b825f19e3","姓名":"李黑水","群昵称":"李黑水","世界":"遮天","部":"遮天","战力":5000000,"时间点":"北域石坊历练","处境":"李黑水打算勘察荒古禁地外的古阵，正在安排接应的人手。","专长":"石坊赌石","性格":"机灵仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起勘察荒古禁地外的古阵。","改命点":"在北域石坊历练协助李黑水作出与原经历不同的选择，追踪「石坊赌石」相关的后果。","开场白":"李黑水在此。我这边正要勘察荒古禁地外的古阵。谁有类似的经验？","封口":"散修","红包":[{"名称":"神城石坊筹码","落点":"行囊","品阶":"黄","说明":"李黑水带在身边的神城石坊筹码，留作两界相识的纪念。","出处":"遮天"},{"名称":"石皮水锈辨源尺","落点":"行囊","品阶":"紫","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"遮天"},{"名称":"赌石切窗手法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"遮天"},{"名称":"神源封石断层图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"遮天"}]},{"成员ID":"7daf60c04d17","姓名":"姬紫月","群昵称":"姬紫月","世界":"遮天","部":"遮天","战力":400000000,"时间点":"姬家出走后","处境":"有人借「元灵体」的名头发布消息，姬紫月正追查源头。","专长":"元灵体","性格":"古灵精怪","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于勘察荒古禁地外的古阵，第一份消息是谁传出的？","改命点":"在姬家出走后协助姬紫月作出与原经历不同的选择，追踪「元灵体」相关的后果。","开场白":"我叫姬紫月。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"姬家紫晶铃","落点":"行囊","品阶":"黄","说明":"姬紫月托群友收下的姬家紫晶铃，可作行旅之用或换取当地物资。","出处":"遮天"},{"名称":"天地元气引露瓶","落点":"行囊","品阶":"紫","说明":"来自遮天的实物，姬紫月已示范过用法，可在旅途中取用。","出处":"遮天"},{"名称":"虚空小挪移符","落点":"行囊","品阶":"红","说明":"姬紫月带在身边的虚空小挪移符，留作两界相识的纪念。","出处":"遮天"},{"名称":"元灵引气助战法","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"遮天"}]},{"成员ID":"ead96dcdf355","姓名":"庞博","群昵称":"庞博","世界":"遮天","部":"遮天","战力":800000000,"时间点":"妖族修行","处境":"庞博打算勘察荒古禁地外的古阵，正在安排接应的人手。","专长":"妖帝古经","性格":"豪爽仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起勘察荒古禁地外的古阵。","改命点":"在妖族修行协助庞博作出与原经历不同的选择，追踪「妖帝古经」相关的后果。","开场白":"庞博在此。我这边正要勘察荒古禁地外的古阵。谁有类似的经验？","封口":"散修","红包":[{"名称":"妖族灵果脯","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"遮天"},{"名称":"妖文释义竹片","落点":"行囊","品阶":"紫","说明":"庞博带在身边的妖文释义竹片，留作两界相识的纪念。","出处":"遮天"},{"名称":"妖帝九斩扫敌刀痕","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"遮天"},{"名称":"妖帝古经炼骨篇","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"遮天"}]},{"成员ID":"80ad19f03e1b","姓名":"黑皇","群昵称":"黑皇","世界":"遮天","部":"遮天","战力":800000000,"时间点":"走出紫山","处境":"黑皇打算勘察荒古禁地外的古阵，正在安排接应的人手。","专长":"阵纹","性格":"贪心护短","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起勘察荒古禁地外的古阵。","改命点":"在走出紫山协助黑皇作出与原经历不同的选择，追踪「阵纹」相关的后果。","开场白":"诸位可以叫我黑皇。我只问一句，若有人请你勘察荒古禁地外的古阵，你会先做什么？","封口":"散修","红包":[{"名称":"紫山石髓","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"遮天"},{"名称":"犬爪拓阵泥","落点":"行囊","品阶":"紫","说明":"黑皇托群友收下的犬爪拓阵泥，可作行旅之用或换取当地物资。","出处":"遮天"},{"名称":"横渡虚空阵台","落点":"行囊","品阶":"红","说明":"黑皇带在身边的横渡虚空阵台，留作两界相识的纪念。","出处":"遮天"},{"名称":"无始杀阵一角拓片","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"遮天"}]},{"成员ID":"3fd6fd8ae2af","姓名":"姜太虚","群昵称":"姜太虚","世界":"遮天","部":"遮天","战力":3000000000,"时间点":"神王复生后","处境":"姜太虚刚听说有人准备勘察荒古禁地外的古阵，决定先核实细节再表态。","专长":"斗战圣法","性格":"磊落深情","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"勘察荒古禁地外的古阵的委托是真是假，谁有办法验明？","改命点":"在神王复生后协助姜太虚作出与原经历不同的选择，追踪「斗战圣法」相关的后果。","开场白":"我叫姜太虚。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"化龙池灵泉","落点":"行囊","品阶":"黄","说明":"姜太虚托群友收下的化龙池灵泉，可作行旅之用或换取当地物资。","出处":"遮天"},{"名称":"神王净土静心曲","落点":"精神力","品阶":"紫","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"遮天"},{"名称":"离火神炉火纹印","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"遮天"},{"名称":"斗战圣法演兵图","落点":"辅助职业","品阶":"金","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"遮天"}]},{"成员ID":"a0f7cf4ca3b0","姓名":"段德","群昵称":"段德","世界":"遮天","部":"遮天","战力":800000000,"时间点":"古墓寻踪","处境":"段德想用避尸气香丸交换异界见闻。","专长":"探墓","性格":"狡猾贪财","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「勘察荒古禁地外的古阵」这样的难题。","改命点":"在古墓寻踪协助段德作出与原经历不同的选择，追踪「探墓」相关的后果。","开场白":"段德在此。先送个见面礼如何？我这里还有避尸气香丸，想换个异界故事。","封口":"散修","红包":[{"名称":"避尸气香丸","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"遮天"},{"名称":"墓砖断代尺","落点":"辅助职业","品阶":"紫","说明":"对照标记的真伪和价差，练习估价与识破交易圈套。","出处":"遮天"},{"名称":"阴宅山川定穴盘","落点":"行囊","品阶":"金","说明":"来自遮天的实物，段德已示范过用法，可在旅途中取用。","出处":"遮天"},{"名称":"渡劫天功蜕形残图","落点":"精神力","品阶":"彩","说明":"摹下墓中几处蜕变痕迹，借以辨别肉身蜕变时最易散失的神念。","出处":"遮天"}]},{"成员ID":"5fb0a16b6a31","姓名":"无始大帝","群昵称":"无始大帝","世界":"遮天","部":"遮天","战力":10000000000000,"时间点":"钟镇禁区时","处境":"无始大帝收到了没有署名的旧信，信里提到了「无始钟」。","专长":"无始钟","性格":"睥睨天下","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去勘察荒古禁地外的古阵的信，为何带着旧识的记号？","改命点":"在钟镇禁区时协助无始大帝作出与原经历不同的选择，追踪「无始钟」相关的后果。","开场白":"无始大帝。这封信提到了「无始钟」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"紫山石茶盏","落点":"行囊","品阶":"黄","说明":"无始大帝托群友收下的紫山石茶盏，可作行旅之用或换取当地物资。","出处":"遮天"},{"名称":"帝钟清心回音石","落点":"行囊","品阶":"紫","说明":"静坐调息时取用，帮助平复纷乱的心绪，让精神力更容易集中。","出处":"遮天"},{"名称":"欺天阵纹小旗","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"遮天"},{"名称":"无始术归元钟痕","落点":"功法","品阶":"彩","说明":"钟纹自响处往回读，可逆推来招聚力的起点，练到纯熟再尝试卸去其势。","出处":"遮天"}]},{"成员ID":"4670b4d8b3d8","姓名":"狠人大帝","群昵称":"狠人大帝","世界":"遮天","部":"遮天","战力":10000000000000,"时间点":"荒古禁地主人","处境":"狠人大帝刚听说有人准备勘察荒古禁地外的古阵，决定先核实细节再表态。","专长":"吞天魔功","性格":"冷峻执着","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"勘察荒古禁地外的古阵的委托是真是假，谁有办法验明？","改命点":"在荒古禁地主人协助狠人大帝作出与原经历不同的选择，追踪「吞天魔功」相关的后果。","开场白":"我叫狠人大帝。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"荒古神泉水","落点":"行囊","品阶":"黄","说明":"狠人大帝托群友收下的荒古神泉水，可作行旅之用或换取当地物资。","出处":"遮天"},{"名称":"鬼脸纹陶坠","落点":"行囊","品阶":"紫","说明":"狠人大帝托群友收下的鬼脸纹陶坠，可作行旅之用或换取当地物资。","出处":"遮天"},{"名称":"一念花开道莲种","落点":"行囊","品阶":"金","说明":"来自遮天的实物，狠人大帝已示范过用法，可在旅途中取用。","出处":"遮天"},{"名称":"飞仙诀飞仙石刻","落点":"功法","品阶":"彩","说明":"逆光观摩石刻上飞仙的轨迹，将分散的力量收束于凌空一击。","出处":"遮天"}]},{"成员ID":"50063645e8a4","姓名":"叶凡","群昵称":"叶天帝","世界":"遮天","部":"遮天","战力":1000000000000000,"时间点":"全盛时期 · 叶天帝","处境":"镇守天庭，牵挂故土与走散的故人。","专长":"万物母气鼎","性格":"重情果决","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"如何隔着断裂的仙路辨认故人的气息？","改命点":"如何隔着断裂的仙路辨认故人的气息？","开场白":"鼎鸣了三声。我以为是故人叩关，没想到是诸位。","封口":"散修","红包":[{"名称":"源石碎屑","品阶":"黄","落点":"行囊","说明":"剥开石皮后能引出一缕精气，冥想时吸收可补回少量魂力。","出处":"遮天"},{"名称":"北斗源术辨石图","品阶":"紫","落点":"辅助职业","说明":"对照石皮、水锈和裂纹，练习分辨空壳与藏源的原石。","出处":"遮天"},{"名称":"神源精华","品阶":"红","落点":"行囊","说明":"切石时封入玉瓶的一滴神源，稀释后分次温养气血。","出处":"遮天"},{"名称":"道经·轮海卷","品阶":"金","落点":"功法","说明":"从苦海开辟练到神桥架设，前一境圆满后再读下一篇。","出处":"遮天"},{"名称":"六道轮回拳传承","品阶":"金","落点":"功法","说明":"六式拳架首尾相接，先以自身气血练劲，再悟拳意的轮转。","出处":"遮天"},{"名称":"天帝拳完整传承","品阶":"彩","落点":"功法","说明":"以气血催动拳势，令魂力在触敌一瞬集中爆发。拳意愈凝练，愈能破开对手的护体魂力。","出处":"遮天"}]},{"成员ID":"66f6573e119e","姓名":"周全","群昵称":"周全","世界":"圣墟","部":"圣墟","战力":300,"时间点":"异变初起","处境":"周全打算找到场域外的撤离路线，正在安排接应的人手。","专长":"牛角","性格":"随和逗趣","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起找到场域外的撤离路线。","改命点":"在异变初起协助周全作出与原经历不同的选择，追踪「牛角」相关的后果。","开场白":"周全在此。我这边正要找到场域外的撤离路线。谁有类似的经验？","封口":"散修","红包":[{"名称":"异变山区野果","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"圣墟"},{"名称":"胖子遮角毛线帽","落点":"行囊","品阶":"黄","说明":"来自圣墟的实物，周全已示范过用法，可在旅途中取用。","出处":"圣墟"},{"名称":"牛角防磕皮套","落点":"行囊","品阶":"黄","说明":"周全带在身边的牛角防磕皮套，留作两界相识的纪念。","出处":"圣墟"},{"名称":"双角冲撞发力法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"圣墟"}]},{"成员ID":"2bc3d8534ff9","姓名":"大黑牛","群昵称":"大黑牛","世界":"圣墟","部":"圣墟","战力":32000,"时间点":"昆仑称王","处境":"大黑牛想用昆仑烤羊腿交换异界见闻。","专长":"牛魔拳","性格":"豪爽好色","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「找到场域外的撤离路线」这样的难题。","改命点":"在昆仑称王协助大黑牛作出与原经历不同的选择，追踪「牛魔拳」相关的后果。","开场白":"诸位可以叫我大黑牛。我只问一句，若有人请你找到场域外的撤离路线，你会先做什么？","封口":"散修","红包":[{"名称":"昆仑烤羊腿","落点":"功法","品阶":"白","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"圣墟"},{"名称":"牛王墨镜","落点":"行囊","品阶":"黄","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"圣墟"},{"名称":"昆仑兽王分布图","落点":"行囊","品阶":"紫","说明":"标出了可供停驻的地点与险处，出发前须核对沿途变化。","出处":"圣墟"},{"名称":"大力牛魔拳桩功","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"圣墟"}]},{"成员ID":"fc12e6d21421","姓名":"黄牛","群昵称":"黄牛","世界":"圣墟","部":"圣墟","战力":3200,"时间点":"传授呼吸法","处境":"黄牛想用蒸熟的异米交换异界见闻。","专长":"呼吸法","性格":"机灵贪玩","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「找到场域外的撤离路线」这样的难题。","改命点":"在传授呼吸法协助黄牛作出与原经历不同的选择，追踪「呼吸法」相关的后果。","开场白":"黄牛在此。先送个见面礼如何？我这里还有蒸熟的异米，想换个异界故事。","封口":"散修","红包":[{"名称":"蒸熟的异米","落点":"行囊","品阶":"黄","说明":"黄牛托群友收下的蒸熟的异米，可作行旅之用或换取当地物资。","出处":"圣墟"},{"名称":"蹄印异域文字板","落点":"行囊","品阶":"紫","说明":"来自圣墟的实物，黄牛已示范过用法，可在旅途中取用。","出处":"圣墟"},{"名称":"牛魔拳拳架纠错图","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"圣墟"},{"名称":"大雷音呼吸节律谱","落点":"功法","品阶":"红","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"圣墟"}]},{"成员ID":"90c19231e6ce","姓名":"欧阳风","群昵称":"欧阳风","世界":"圣墟","部":"圣墟","战力":400000,"时间点":"神兽初啼","处境":"欧阳风收到了没有署名的旧信，信里提到了「神兽唾液」。","专长":"神兽唾液","性格":"自恋毒舌","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去找到场域外的撤离路线的信，为何带着旧识的记号？","改命点":"在神兽初啼协助欧阳风作出与原经历不同的选择，追踪「神兽唾液」相关的后果。","开场白":"欧阳风。这封信提到了「神兽唾液」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"星海蟠桃干","落点":"行囊","品阶":"黄","说明":"欧阳风托群友收下的星海蟠桃干，可作行旅之用或换取当地物资。","出处":"圣墟"},{"名称":"防唾沫油纸伞","落点":"行囊","品阶":"紫","说明":"欧阳风带在身边的防唾沫油纸伞，留作两界相识的纪念。","出处":"圣墟"},{"名称":"神兽弹舌破空法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"圣墟"},{"名称":"蛤蟆纵跃蓄劲诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"圣墟"}]},{"成员ID":"6a59f47186a1","姓名":"林诺依","群昵称":"林诺依","世界":"圣墟","部":"圣墟","战力":32000,"时间点":"天神生物布局","处境":"林诺依刚听说有人准备找到场域外的撤离路线，决定先核实细节再表态。","专长":"天神生物","性格":"冷静独立","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找到场域外的撤离路线的委托是真是假，谁有办法验明？","改命点":"在天神生物布局协助林诺依作出与原经历不同的选择，追踪「天神生物」相关的后果。","开场白":"我叫林诺依。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"天神生物营养剂","落点":"行囊","品阶":"黄","说明":"来自圣墟的实物，林诺依已示范过用法，可在旅途中取用。","出处":"圣墟"},{"名称":"异树花期记录表","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"圣墟"},{"名称":"太行山异果样本","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"圣墟"},{"名称":"天神生物花粉分级法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"圣墟"}]},{"成员ID":"5abf82d7f61b","姓名":"秦珞音","群昵称":"秦珞音","世界":"圣墟","部":"圣墟","战力":90000000,"时间点":"大梦净土历练","处境":"秦珞音手上有两条互相矛盾的消息，眼下只能确认一件事，需要找到场域外的撤离路线。","专长":"大梦净土","性格":"高傲克制","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要找到场域外的撤离路线，最坏的代价由谁承担？","改命点":"在大梦净土历练协助秦珞音作出与原经历不同的选择，追踪「大梦净土」相关的后果。","开场白":"秦珞音在此。有人托我找到场域外的撤离路线。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"净土安眠花露","落点":"行囊","品阶":"黄","说明":"秦珞音带在身边的净土安眠花露，留作两界相识的纪念。","出处":"圣墟"},{"名称":"梦境留声螺","落点":"行囊","品阶":"紫","说明":"秦珞音托群友收下的梦境留声螺，可作行旅之用或换取当地物资。","出处":"圣墟"},{"名称":"梦中辨真诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"圣墟"},{"名称":"大梦入道观想香","落点":"行囊","品阶":"金","说明":"来自圣墟的实物，秦珞音已示范过用法，可在旅途中取用。","出处":"圣墟"}]},{"成员ID":"f18946dd2cdd","姓名":"周曦","群昵称":"周曦","世界":"圣墟","部":"圣墟","战力":400000000,"时间点":"阳间周族行走","处境":"周曦想用阳间灵蜜糕交换异界见闻。","专长":"阳间周族","性格":"活泼深情","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「找到场域外的撤离路线」这样的难题。","改命点":"在阳间周族行走协助周曦作出与原经历不同的选择，追踪「阳间周族」相关的后果。","开场白":"周曦在此。先送个见面礼如何？我这里还有阳间灵蜜糕，想换个异界故事。","封口":"散修","红包":[{"名称":"阳间灵蜜糕","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"圣墟"},{"名称":"周族星路玉牌","落点":"行囊","品阶":"紫","说明":"周曦带在身边的周族星路玉牌，留作两界相识的纪念。","出处":"圣墟"},{"名称":"阳间名山花粉谱","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"圣墟"},{"名称":"周族护魂佩炼制图","落点":"辅助职业","品阶":"金","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"圣墟"}]},{"成员ID":"1369e7954400","姓名":"黎龘","群昵称":"黎龘","世界":"圣墟","部":"圣墟","战力":500000000000,"时间点":"归来阳间","处境":"黎龘刚听说有人准备找到场域外的撤离路线，决定先核实细节再表态。","专长":"史前大黑手","性格":"狂放不羁","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找到场域外的撤离路线的委托是真是假，谁有办法验明？","改命点":"在归来阳间协助黎龘作出与原经历不同的选择，追踪「史前大黑手」相关的后果。","开场白":"我叫黎龘。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"史前老酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"圣墟"},{"名称":"黑砖练手坯","落点":"行囊","品阶":"紫","说明":"黎龘托群友收下的黑砖练手坯，可作行旅之用或换取当地物资。","出处":"圣墟"},{"名称":"名山伏击地势图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"圣墟"},{"名称":"黎氏闷棍敛息诀","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"圣墟"}]},{"成员ID":"b2297c928fc0","姓名":"妖妖","群昵称":"妖妖","世界":"圣墟","部":"圣墟","战力":200000000000,"时间点":"横渡星海","处境":"妖妖想用地球古花种交换异界见闻。","专长":"星空下第一","性格":"自信洒脱","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「找到场域外的撤离路线」这样的难题。","改命点":"在横渡星海协助妖妖作出与原经历不同的选择，追踪「星空下第一」相关的后果。","开场白":"诸位可以叫我妖妖。我只问一句，若有人请你找到场域外的撤离路线，你会先做什么？","封口":"散修","红包":[{"名称":"地球古花种","落点":"行囊","品阶":"黄","说明":"妖妖托群友收下的地球古花种，可作行旅之用或换取当地物资。","出处":"圣墟"},{"名称":"星空擂台对战谱","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"圣墟"},{"名称":"同境破招映像石","落点":"行囊","品阶":"金","说明":"来自圣墟的实物，妖妖已示范过用法，可在旅途中取用。","出处":"圣墟"},{"名称":"谪仙气韵演法图","落点":"功法","品阶":"彩","说明":"依次摹演古图中三次腾挪，以细微的重心变化化开迎面冲力。","出处":"圣墟"}]},{"成员ID":"1851fb420608","姓名":"楚风","群昵称":"楚风","世界":"圣墟","部":"圣墟","战力":1000000000000000,"时间点":"终极一战后","处境":"楚风刚听说有人准备找到场域外的撤离路线，决定先核实细节再表态。","专长":"场域","性格":"机敏腹黑","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找到场域外的撤离路线的委托是真是假，谁有办法验明？","改命点":"在终极一战后协助楚风作出与原经历不同的选择，追踪「场域」相关的后果。","开场白":"楚风。先别急着说我是谁。群里有几个人听过「场域」？","封口":"散修","红包":[{"名称":"地球花粉罐","落点":"行囊","品阶":"黄","说明":"楚风托群友收下的地球花粉罐，可作行旅之用或换取当地物资。","出处":"圣墟"},{"名称":"盗引呼吸法节拍图","落点":"功法","品阶":"紫","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"圣墟"},{"名称":"星斗场域磁石盘","落点":"行囊","品阶":"金","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"圣墟"},{"名称":"祭道后重演山河图","落点":"领域","品阶":"彩","说明":"把一段残破山河重排成场域，借模拟地势修补受损的阵脚。","出处":"圣墟"}]},{"成员ID":"18aeaf21bf4e","姓名":"柳慕白","群昵称":"柳慕白","世界":"大主宰","部":"大主宰","战力":300,"时间点":"北灵院修行","处境":"有人借「柳域少主」的名头发布消息，柳慕白正追查源头。","专长":"柳域少主","性格":"骄傲善妒","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于阻止域外裂隙蔓延，第一份消息是谁传出的？","改命点":"在北灵院修行协助柳慕白作出与原经历不同的选择，追踪「柳域少主」相关的后果。","开场白":"我叫柳慕白。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"柳域灵兽肉干","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"大主宰"},{"名称":"北灵院西院练功牌","落点":"行囊","品阶":"黄","说明":"柳慕白托群友收下的北灵院西院练功牌，可作行旅之用或换取当地物资。","出处":"大主宰"},{"名称":"柳域炎掌靶","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"大主宰"},{"名称":"赤炎灵力叠劲法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"大主宰"}]},{"成员ID":"1078c1a2aadd","姓名":"唐芊儿","群昵称":"唐芊儿","世界":"大主宰","部":"大主宰","战力":3200,"时间点":"初入万凰","处境":"唐芊儿想用唐域花茶交换异界见闻。","专长":"唐域千金","性格":"热情直率","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「阻止域外裂隙蔓延」这样的难题。","改命点":"在初入万凰协助唐芊儿作出与原经历不同的选择，追踪「唐域千金」相关的后果。","开场白":"唐芊儿在此。先送个见面礼如何？我这里还有唐域花茶，想换个异界故事。","封口":"散修","红包":[{"名称":"唐域花茶","落点":"行囊","品阶":"白","说明":"沸水冲泡后香气清爽，适合结束冥想后与同伴一同饮用。","出处":"大主宰"},{"名称":"北灵原采药图","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"大主宰"},{"名称":"万凰新生练步铃","落点":"行囊","品阶":"紫","说明":"来自大主宰的实物，唐芊儿已示范过用法，可在旅途中取用。","出处":"大主宰"},{"名称":"灵力绕指控刃法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"大主宰"}]},{"成员ID":"259dd631a8b4","姓名":"牧锋","群昵称":"牧锋","世界":"大主宰","部":"大主宰","战力":32000,"时间点":"牧域掌权","处境":"牧锋想用牧域行军干粮交换异界见闻。","专长":"牧域之主","性格":"豪迈护子","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「阻止域外裂隙蔓延」这样的难题。","改命点":"在牧域掌权协助牧锋作出与原经历不同的选择，追踪「牧域之主」相关的后果。","开场白":"牧锋在此。先送个见面礼如何？我这里还有牧域行军干粮，想换个异界故事。","封口":"散修","红包":[{"名称":"牧域行军干粮","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"大主宰"},{"名称":"黑冥渊行路图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"大主宰"},{"名称":"炎龙雕羽纹甲","落点":"行囊","品阶":"紫","说明":"牧锋带在身边的炎龙雕羽纹甲，留作两界相识的纪念。","出处":"大主宰"},{"名称":"炎龙雕灵魄驭火法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"大主宰"}]},{"成员ID":"bff4cf2af303","姓名":"沈苍生","群昵称":"沈苍生","世界":"大主宰","部":"大主宰","战力":400000,"时间点":"北苍首席","处境":"沈苍生想用北苍战功酒交换异界见闻。","专长":"北苍天榜","性格":"豪迈好战","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「阻止域外裂隙蔓延」这样的难题。","改命点":"在北苍首席协助沈苍生作出与原经历不同的选择，追踪「北苍天榜」相关的后果。","开场白":"我叫沈苍生。你们那里的规矩听着倒新鲜，我也拿件趣事来换。","封口":"散修","红包":[{"名称":"北苍战功酒","落点":"行囊","品阶":"白","说明":"封坛烈酒，庆功时可与战友分饮，酒劲未退时不宜练习精细的控魂技巧。","出处":"大主宰"},{"名称":"天榜挑战演武帖","落点":"行囊","品阶":"紫","说明":"记着守榜者换招的时机，斗魂前可按图轮流扮演攻守双方，练习抓住对手的空当。","出处":"大主宰"},{"名称":"金莲战神枪练力环","落点":"行囊","品阶":"紫","说明":"套在枪杆前端增加负重，练习出枪时稳住枪尖，卸下后再校准突刺距离。","出处":"大主宰"},{"名称":"伏魔枪阵破阵式","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"大主宰"}]},{"成员ID":"b7e303bce626","姓名":"温清璇","群昵称":"温清璇","世界":"大主宰","部":"大主宰","战力":400000,"时间点":"万凰领队","处境":"温清璇想用万凰灵院队徽交换异界见闻。","专长":"万凰灵院","性格":"骄傲爽快","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「阻止域外裂隙蔓延」这样的难题。","改命点":"在万凰领队协助温清璇作出与原经历不同的选择，追踪「万凰灵院」相关的后果。","开场白":"温清璇在此。先送个见面礼如何？我这里还有万凰灵院队徽，想换个异界故事。","封口":"散修","红包":[{"名称":"万凰灵院队徽","落点":"行囊","品阶":"黄","说明":"温清璇带在身边的万凰灵院队徽，留作两界相识的纪念。","出处":"大主宰"},{"名称":"灵院大赛寻队罗盘","落点":"行囊","品阶":"紫","说明":"温清璇托群友收下的灵院大赛寻队罗盘，可作行旅之用或换取当地物资。","出处":"大主宰"},{"名称":"黄金战枪凤翎穗","落点":"行囊","品阶":"紫","说明":"来自大主宰的实物，温清璇已示范过用法，可在旅途中取用。","出处":"大主宰"},{"名称":"黄金圣凰振翼枪谱","落点":"功法","品阶":"红","说明":"从姿态和气息的配合开始，逐步演练完整招式，失衡时及时收劲。","出处":"大主宰"}]},{"成员ID":"45bc8bcafae7","姓名":"曼荼罗","群昵称":"曼荼罗","世界":"大主宰","部":"大主宰","战力":3000000000,"时间点":"统领大罗天域","处境":"曼荼罗刚听说有人准备阻止域外裂隙蔓延，决定先核实细节再表态。","专长":"大罗域主","性格":"冷傲护短","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"阻止域外裂隙蔓延的委托是真是假，谁有办法验明？","改命点":"在统领大罗天域协助曼荼罗作出与原经历不同的选择，追踪「大罗域主」相关的后果。","开场白":"诸位可以叫我曼荼罗。我只问一句，若有人请你阻止域外裂隙蔓延，你会先做什么？","封口":"散修","红包":[{"名称":"大罗天域灵茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"大主宰"},{"名称":"大罗金池淬体液","落点":"行囊","品阶":"紫","说明":"来自大主宰的实物，曼荼罗已示范过用法，可在旅途中取用。","出处":"大主宰"},{"名称":"曼陀罗花护灵瓣","落点":"行囊","品阶":"红","说明":"来自大主宰的实物，曼荼罗已示范过用法，可在旅途中取用。","出处":"大主宰"},{"名称":"曼陀罗灭天光凝光术","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"大主宰"}]},{"成员ID":"636a5cabaef9","姓名":"九幽","群昵称":"九幽","世界":"大主宰","部":"大主宰","战力":90000000,"时间点":"九幽归来","处境":"有人借「九幽雀」的名头发布消息，九幽正追查源头。","专长":"九幽雀","性格":"直率重义","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于阻止域外裂隙蔓延，第一份消息是谁传出的？","改命点":"在九幽归来协助九幽作出与原经历不同的选择，追踪「九幽雀」相关的后果。","开场白":"我叫九幽。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"九幽宫犒军酿","落点":"行囊","品阶":"黄","说明":"九幽带在身边的九幽宫犒军酿，留作两界相识的纪念。","出处":"大主宰"},{"名称":"天雷洗礼引雷羽","落点":"行囊","品阶":"紫","说明":"来自大主宰的实物，九幽已示范过用法，可在旅途中取用。","出处":"大主宰"},{"名称":"不死火煅灵珠","落点":"行囊","品阶":"红","说明":"九幽带在身边的不死火煅灵珠，留作两界相识的纪念。","出处":"大主宰"},{"名称":"九幽冥雀蜕羽炼体法","落点":"功法","品阶":"金","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"大主宰"}]},{"成员ID":"59a4fab0cae0","姓名":"洛璃","群昵称":"洛璃","世界":"大主宰","部":"大主宰","战力":800000000,"时间点":"洛神族继位","处境":"洛璃刚听说有人准备阻止域外裂隙蔓延，决定先核实细节再表态。","专长":"洛神剑","性格":"清冷坚韧","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"阻止域外裂隙蔓延的委托是真是假，谁有办法验明？","改命点":"在洛神族继位协助洛璃作出与原经历不同的选择，追踪「洛神剑」相关的后果。","开场白":"洛璃。先别急着说我是谁。群里有几个人听过「洛神剑」？","封口":"散修","红包":[{"名称":"洛水清酿","落点":"行囊","品阶":"黄","说明":"来自大主宰的实物，洛璃已示范过用法，可在旅途中取用。","出处":"大主宰"},{"名称":"洛神族祭典剑穗","落点":"行囊","品阶":"紫","说明":"来自大主宰的实物，洛璃已示范过用法，可在旅途中取用。","出处":"大主宰"},{"名称":"洛神剑气水纹简","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"大主宰"},{"名称":"洛神法身临水观想篇","落点":"精神力","品阶":"金","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"大主宰"}]},{"成员ID":"13d2f3e9cade","姓名":"天邪神","群昵称":"天邪神","世界":"大主宰","部":"大主宰","战力":500000000000,"时间点":"大千封印松动","处境":"天邪神打算阻止域外裂隙蔓延，正在安排接应的人手。","专长":"域外邪族","性格":"残酷狂傲","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起阻止域外裂隙蔓延。","改命点":"在大千封印松动协助天邪神作出与原经历不同的选择，追踪「域外邪族」相关的后果。","开场白":"天邪神在此。我这边正要阻止域外裂隙蔓延。谁有类似的经验？","封口":"散修","红包":[{"名称":"域外黑晶","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"大主宰"},{"名称":"封魔阵隙回声石","落点":"行囊","品阶":"紫","说明":"来自大主宰的实物，天邪神已示范过用法，可在旅途中取用。","出处":"大主宰"},{"名称":"邪目映影魔印","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"大主宰"},{"名称":"九目合照蚀灵残像","落点":"精神力","品阶":"彩","说明":"九重视线轮番施压，逐层训练心神在干扰下辨清敌我，不含邪神意志。","出处":"大主宰"}]},{"成员ID":"847305067827","姓名":"牧尘","群昵称":"牧尘","世界":"大主宰","部":"大主宰","战力":10000000000000,"时间点":"苍穹榜留名","处境":"牧尘刚听说有人准备阻止域外裂隙蔓延，决定先核实细节再表态。","专长":"大浮屠诀","性格":"聪慧坚毅","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"阻止域外裂隙蔓延的委托是真是假，谁有办法验明？","改命点":"在苍穹榜留名协助牧尘作出与原经历不同的选择，追踪「大浮屠诀」相关的后果。","开场白":"我叫牧尘。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"牧府至尊灵液","落点":"行囊","品阶":"黄","说明":"牧尘带在身边的牧府至尊灵液，留作两界相识的纪念。","出处":"大主宰"},{"名称":"灵阵心眼练习盘","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"大主宰"},{"名称":"浮屠塔凝灵图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"大主宰"},{"名称":"一气化三清分神篇","落点":"精神力","品阶":"彩","说明":"先把意念分作动静两路，再练三路独立控力。所有念头均源于自身。","出处":"大主宰"}]},{"成员ID":"f25d87b8b986","姓名":"林啸","群昵称":"林啸","世界":"武动乾坤","部":"武动乾坤","战力":3200,"时间点":"青阳镇养伤","处境":"林啸想用青阳镇疗伤草膏交换异界见闻。","专长":"通背拳","性格":"刚毅护家","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「找回散失的祖符拓印」这样的难题。","改命点":"在青阳镇养伤协助林啸作出与原经历不同的选择，追踪「通背拳」相关的后果。","开场白":"林啸在此。先送个见面礼如何？我这里还有青阳镇疗伤草膏，想换个异界故事。","封口":"散修","红包":[{"名称":"青阳镇疗伤草膏","落点":"行囊","品阶":"白","说明":"可在猎魂途中应急处理外伤，替受伤的同伴争取等到治疗系魂师赶来的时间。","出处":"武动乾坤"},{"名称":"铁木拳桩","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"武动乾坤"},{"名称":"通背拳九响拆招图","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"武动乾坤"},{"名称":"通背拳第十响暗劲诀","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"武动乾坤"}]},{"成员ID":"e2b418ee35e9","姓名":"林琅天","群昵称":"林琅天","世界":"武动乾坤","部":"武动乾坤","战力":400000,"时间点":"林氏宗族大会","处境":"林琅天收到了没有署名的旧信，信里提到了「林氏天才」。","专长":"林氏天才","性格":"傲慢狠辣","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去找回散失的祖符拓印的信，为何带着旧识的记号？","改命点":"在林氏宗族大会协助林琅天作出与原经历不同的选择，追踪「林氏天才」相关的后果。","开场白":"林琅天。这封信提到了「林氏天才」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"林氏宗族练武丹","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"武动乾坤"},{"名称":"宗族大会比武录","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"武动乾坤"},{"名称":"宗族造化武碑摹本","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"武动乾坤"},{"名称":"大天凰印凝印图","落点":"功法","品阶":"红","说明":"从姿态和气息的配合开始，逐步演练完整招式，失衡时及时收劲。","出处":"武动乾坤"}]},{"成员ID":"f4db95241b54","姓名":"林炎","群昵称":"林炎","世界":"武动乾坤","部":"武动乾坤","战力":400000,"时间点":"化形之后","处境":"林炎打算找回散失的祖符拓印，正在安排接应的人手。","专长":"火蟒虎","性格":"憨厚忠勇","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起找回散失的祖符拓印。","改命点":"在化形之后协助林炎作出与原经历不同的选择，追踪「火蟒虎」相关的后果。","开场白":"诸位可以叫我林炎。我只问一句，若有人请你找回散失的祖符拓印，你会先做什么？","封口":"散修","红包":[{"名称":"妖兽山烤鹿腿","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"武动乾坤"},{"名称":"雷谷磨爪石","落点":"行囊","品阶":"紫","说明":"林炎托群友收下的雷谷磨爪石，可作行旅之用或换取当地物资。","出处":"武动乾坤"},{"名称":"黑铁棍震地式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"武动乾坤"},{"名称":"虎啸震军炼声法","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"武动乾坤"}]},{"成员ID":"45bb69af8f35","姓名":"林貂","群昵称":"林貂","世界":"武动乾坤","部":"武动乾坤","战力":90000000,"时间点":"重回天妖貂族","处境":"林貂手上有两条互相矛盾的消息，眼下只能确认一件事，需要找回散失的祖符拓印。","专长":"天妖貂","性格":"毒舌重义","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要找回散失的祖符拓印，最坏的代价由谁承担？","改命点":"在重回天妖貂族协助林貂作出与原经历不同的选择，追踪「天妖貂」相关的后果。","开场白":"林貂在此。有人托我找回散失的祖符拓印。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"妖域紫晶果","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"武动乾坤"},{"名称":"涅槃心寻迹图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"武动乾坤"},{"名称":"天妖貂紫月刃气","落点":"行囊","品阶":"红","说明":"来自武动乾坤的实物，林貂已示范过用法，可在旅途中取用。","出处":"武动乾坤"},{"名称":"空间挪移裂隙步","落点":"功法","品阶":"金","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"武动乾坤"}]},{"成员ID":"76b6d1933080","姓名":"林青檀","群昵称":"林青檀","世界":"武动乾坤","部":"武动乾坤","战力":90000000,"时间点":"黑暗之殿掌印","处境":"林青檀收到了没有署名的旧信，信里提到了「黑暗圣镰」。","专长":"黑暗圣镰","性格":"外柔内刚","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去找回散失的祖符拓印的信，为何带着旧识的记号？","改命点":"在黑暗之殿掌印协助林青檀作出与原经历不同的选择，追踪「黑暗圣镰」相关的后果。","开场白":"林青檀。这封信提到了「黑暗圣镰」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"黑暗之城夜灯","落点":"行囊","品阶":"黄","说明":"林青檀带在身边的黑暗之城夜灯，留作两界相识的纪念。","出处":"武动乾坤"},{"名称":"阴煞寒气封瓶","落点":"行囊","品阶":"紫","说明":"林青檀带在身边的阴煞寒气封瓶，留作两界相识的纪念。","出处":"武动乾坤"},{"名称":"黑暗圣镰回旋刃谱","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"武动乾坤"},{"名称":"黑暗祖符遮感印","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"武动乾坤"}]},{"成员ID":"d193c2568b59","姓名":"绫清竹","群昵称":"绫清竹","世界":"武动乾坤","部":"武动乾坤","战力":5000000,"时间点":"九天太清宫修行","处境":"绫清竹刚听说有人准备找回散失的祖符拓印，决定先核实细节再表态。","专长":"太上感应诀","性格":"清冷执着","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找回散失的祖符拓印的委托是真是假，谁有办法验明？","改命点":"在九天太清宫修行协助绫清竹作出与原经历不同的选择，追踪「太上感应诀」相关的后果。","开场白":"我叫绫清竹。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"太清宫莲露","落点":"行囊","品阶":"黄","说明":"绫清竹托群友收下的太清宫莲露，可作行旅之用或换取当地物资。","出处":"武动乾坤"},{"名称":"青莲渡水履","落点":"行囊","品阶":"紫","说明":"绫清竹托群友收下的青莲渡水履，可作行旅之用或换取当地物资。","出处":"武动乾坤"},{"名称":"太清莲座凝气图","落点":"功法","品阶":"红","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"武动乾坤"},{"名称":"太上感应静坐篇","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"武动乾坤"}]},{"成员ID":"e9438559841c","姓名":"青雉","群昵称":"青雉","世界":"武动乾坤","部":"武动乾坤","战力":3000000000,"时间点":"传授青天化龙诀","处境":"青雉想用龙族青鳞石交换异界见闻。","专长":"青天化龙诀","性格":"洒脱豁达","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「找回散失的祖符拓印」这样的难题。","改命点":"在传授青天化龙诀协助青雉作出与原经历不同的选择，追踪「青天化龙诀」相关的后果。","开场白":"青雉在此。先送个见面礼如何？我这里还有龙族青鳞石，想换个异界故事。","封口":"散修","红包":[{"名称":"龙族青鳞石","落点":"行囊","品阶":"黄","说明":"青雉托群友收下的龙族青鳞石，可作行旅之用或换取当地物资。","出处":"武动乾坤"},{"名称":"龙池洗骨液","落点":"行囊","品阶":"紫","说明":"青雉托群友收下的龙池洗骨液，可作行旅之用或换取当地物资。","出处":"武动乾坤"},{"名称":"青龙臂淬炼图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"武动乾坤"},{"名称":"青天化龙诀凝纹篇","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"武动乾坤"}]},{"成员ID":"a15ad221793e","姓名":"应欢欢","群昵称":"应欢欢","世界":"武动乾坤","部":"武动乾坤","战力":3000000000,"时间点":"冰主记忆复苏","处境":"应欢欢收到了没有署名的旧信，信里提到了「冰主」。","专长":"冰主","性格":"俏皮刚烈","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去找回散失的祖符拓印的信，为何带着旧识的记号？","改命点":"在冰主记忆复苏协助应欢欢作出与原经历不同的选择，追踪「冰主」相关的后果。","开场白":"应欢欢。这封信提到了「冰主」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"道宗桃花酿","落点":"行囊","品阶":"黄","说明":"应欢欢托群友收下的道宗桃花酿，可作行旅之用或换取当地物资。","出处":"武动乾坤"},{"名称":"天凰琴定神曲","落点":"行囊","品阶":"紫","说明":"静坐调息时取用，帮助平复纷乱的心绪，让精神力更容易集中。","出处":"武动乾坤"},{"名称":"冰莲封寒符","落点":"行囊","品阶":"红","说明":"应欢欢托群友收下的冰莲封寒符，可作行旅之用或换取当地物资。","出处":"武动乾坤"},{"名称":"冰主轮回寒意图","落点":"精神力","品阶":"金","说明":"观摩寒意由浅至深的层次，练习在极寒与孤寂中守住心神。","出处":"武动乾坤"}]},{"成员ID":"d5a610a2bb45","姓名":"异魔皇","群昵称":"异魔皇","世界":"武动乾坤","部":"武动乾坤","战力":200000000000,"时间点":"冲击位面封印","处境":"有人借「异魔首领」的名头发布消息，异魔皇正追查源头。","专长":"异魔首领","性格":"残忍狡诈","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于找回散失的祖符拓印，第一份消息是谁传出的？","改命点":"在冲击位面封印协助异魔皇作出与原经历不同的选择，追踪「异魔首领」相关的后果。","开场白":"我叫异魔皇。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"魔狱暗矿","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"武动乾坤"},{"名称":"异魔气凝晶","落点":"行囊","品阶":"紫","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"武动乾坤"},{"名称":"皇甲护身魔纹","落点":"功法","品阶":"金","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"武动乾坤"},{"名称":"位面封印蚀痕拓图","落点":"领域","品阶":"彩","说明":"蚀痕标出了封印最先失守的三处，可在自设的结界上演练修复。","出处":"武动乾坤"}]},{"成员ID":"1c11f356e2ab","姓名":"林动","群昵称":"林动","世界":"武动乾坤","部":"武动乾坤","战力":500000000000,"时间点":"武祖时期","处境":"林动打算找回散失的祖符拓印，正在安排接应的人手。","专长":"吞噬祖符","性格":"坚毅重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起找回散失的祖符拓印。","改命点":"在武祖时期协助林动作出与原经历不同的选择，追踪「吞噬祖符」相关的后果。","开场白":"诸位可以叫我林动。我只问一句，若有人请你找回散失的祖符拓印，你会先做什么？","封口":"散修","红包":[{"名称":"雷霆祖符淬器砂","落点":"行囊","品阶":"黄","说明":"来自武动乾坤的实物，林动已示范过用法，可在旅途中取用。","出处":"武动乾坤"},{"名称":"大荒囚天指指印石","落点":"行囊","品阶":"紫","说明":"林动托群友收下的大荒囚天指指印石，可作行旅之用或换取当地物资。","出处":"武动乾坤"},{"名称":"吞噬祖符炼元阵","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"武动乾坤"},{"名称":"八祖符合力镇魔图","落点":"领域","品阶":"彩","说明":"将八种祖符的运行次序化成可拆解的阵图，从两种属性协同镇压练起。","出处":"武动乾坤"}]},{"成员ID":"697bd8e721c0","姓名":"厉飞雨","群昵称":"厉飞雨","世界":"凡人修仙传","部":"凡人修仙传","战力":60,"时间点":"七玄门护法","处境":"厉飞雨打算护送灵草穿过禁地，正在安排接应的人手。","专长":"抽髓丸","性格":"好强仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送灵草穿过禁地。","改命点":"在七玄门护法协助厉飞雨作出与原经历不同的选择，追踪「抽髓丸」相关的后果。","开场白":"厉飞雨在此。我这边正要护送灵草穿过禁地。谁有类似的经验？","封口":"散修","红包":[{"名称":"七玄门练刀木牌","落点":"行囊","品阶":"白","说明":"来自凡人修仙传的实物，厉飞雨已示范过用法，可在旅途中取用。","出处":"凡人修仙传"},{"名称":"校场负重沙袋","落点":"行囊","品阶":"白","说明":"厉飞雨带在身边的校场负重沙袋，留作两界相识的纪念。","出处":"凡人修仙传"},{"名称":"抽髓丸耗损辨症表","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"凡人修仙传"},{"名称":"七玄门快刀连斩谱","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"凡人修仙传"}]},{"成员ID":"f73a7a795838","姓名":"墨居仁","群昵称":"墨居仁","世界":"凡人修仙传","部":"凡人修仙传","战力":60,"时间点":"神手谷行医","处境":"墨居仁刚听说有人准备护送灵草穿过禁地，决定先核实细节再表态。","专长":"神手谷","性格":"阴沉多谋","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送灵草穿过禁地的委托是真是假，谁有办法验明？","改命点":"在神手谷行医协助墨居仁作出与原经历不同的选择，追踪「神手谷」相关的后果。","开场白":"我叫墨居仁。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"神手谷金疮药","落点":"行囊","品阶":"白","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"凡人修仙传"},{"名称":"银针诊脉包","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"凡人修仙传"},{"名称":"黄龙丹配伍方","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"凡人修仙传"},{"名称":"魔银手运劲图","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"凡人修仙传"}]},{"成员ID":"ef718981895d","姓名":"菡云芝","群昵称":"菡云芝","世界":"凡人修仙传","部":"凡人修仙传","战力":300,"时间点":"灵兽山修习","处境":"菡云芝想用灵兽山幼兽口粮交换异界见闻。","专长":"御灵术","性格":"温婉善良","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「护送灵草穿过禁地」这样的难题。","改命点":"在灵兽山修习协助菡云芝作出与原经历不同的选择，追踪「御灵术」相关的后果。","开场白":"菡云芝在此。先送个见面礼如何？我这里还有灵兽山幼兽口粮，想换个异界故事。","封口":"散修","红包":[{"名称":"灵兽山幼兽口粮","落点":"行囊","品阶":"白","说明":"来自凡人修仙传的实物，菡云芝已示范过用法，可在旅途中取用。","出处":"凡人修仙传"},{"名称":"灵兽梳毛篦","落点":"行囊","品阶":"黄","说明":"菡云芝托群友收下的灵兽梳毛篦，可作行旅之用或换取当地物资。","出处":"凡人修仙传"},{"名称":"灵兽寻药嗅辨训练法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"凡人修仙传"},{"名称":"御灵安抚哨谱","落点":"精神力","品阶":"红","说明":"逐次缩小感知范围，练习集中注意力并减少力量外泄。","出处":"凡人修仙传"}]},{"成员ID":"194138558353","姓名":"陈巧倩","群昵称":"陈巧倩","世界":"凡人修仙传","部":"凡人修仙传","战力":3200,"时间点":"黄枫谷修炼","处境":"陈巧倩收到了没有署名的旧信，信里提到了「黄枫谷」。","专长":"黄枫谷","性格":"清高痴情","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去护送灵草穿过禁地的信，为何带着旧识的记号？","改命点":"在黄枫谷修炼协助陈巧倩作出与原经历不同的选择，追踪「黄枫谷」相关的后果。","开场白":"陈巧倩。这封信提到了「黄枫谷」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"黄枫谷春茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"凡人修仙传"},{"名称":"陈家轻身符","落点":"行囊","品阶":"黄","说明":"陈巧倩托群友收下的陈家轻身符，可作行旅之用或换取当地物资。","出处":"凡人修仙传"},{"名称":"御器合击对练图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"凡人修仙传"},{"名称":"飞剑绕背回锋诀","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"凡人修仙传"}]},{"成员ID":"69c643667cd3","姓名":"李化元","群昵称":"李化元","世界":"凡人修仙传","部":"凡人修仙传","战力":5000000,"时间点":"绿波洞授徒","处境":"有人借「绿波洞」的名头发布消息，李化元正追查源头。","专长":"绿波洞","性格":"精于算计","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于护送灵草穿过禁地，第一份消息是谁传出的？","改命点":"在绿波洞授徒协助李化元作出与原经历不同的选择，追踪「绿波洞」相关的后果。","开场白":"我叫李化元。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"绿波洞灵酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"凡人修仙传"},{"名称":"洞府药园禁制牌","落点":"行囊","品阶":"紫","说明":"来自凡人修仙传的实物，李化元已示范过用法，可在旅途中取用。","出处":"凡人修仙传"},{"名称":"结丹前筑基答疑录","落点":"行囊","品阶":"紫","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"凡人修仙传"},{"名称":"绿波洞护府阵图","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"凡人修仙传"}]},{"成员ID":"b464d3737972","姓名":"大衍神君","群昵称":"大衍神君","世界":"凡人修仙传","部":"凡人修仙传","战力":5000000,"时间点":"寄身傀儡之时","处境":"大衍神君手上有两条互相矛盾的消息，眼下只能确认一件事，需要护送灵草穿过禁地。","专长":"大衍诀","性格":"自负洒脱","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护送灵草穿过禁地，最坏的代价由谁承担？","改命点":"在寄身傀儡之时协助大衍神君作出与原经历不同的选择，追踪「大衍诀」相关的后果。","开场白":"大衍神君在此。有人托我护送灵草穿过禁地。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"千竹教机关簧片","落点":"行囊","品阶":"黄","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"凡人修仙传"},{"名称":"木傀儡关节图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"凡人修仙传"},{"名称":"寄魂傀儡容神木","落点":"行囊","品阶":"红","说明":"来自凡人修仙传的实物，大衍神君已示范过用法，可在旅途中取用。","出处":"凡人修仙传"},{"名称":"大衍诀分心篇","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"凡人修仙传"}]},{"成员ID":"3118b4bdd6ec","姓名":"南宫婉","群昵称":"南宫婉","世界":"凡人修仙传","部":"凡人修仙传","战力":5000000,"时间点":"掩月宗长老","处境":"南宫婉刚听说有人准备护送灵草穿过禁地，决定先核实细节再表态。","专长":"朱雀环","性格":"外冷内热","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送灵草穿过禁地的委托是真是假，谁有办法验明？","改命点":"在掩月宗长老协助南宫婉作出与原经历不同的选择，追踪「朱雀环」相关的后果。","开场白":"诸位可以叫我南宫婉。我只问一句，若有人请你护送灵草穿过禁地，你会先做什么？","封口":"散修","红包":[{"名称":"掩月宗月华露","落点":"行囊","品阶":"黄","说明":"南宫婉带在身边的掩月宗月华露，留作两界相识的纪念。","出处":"凡人修仙传"},{"名称":"双修经脉调息图","落点":"功法","品阶":"紫","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"凡人修仙传"},{"名称":"朱雀环困敌火印","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"凡人修仙传"},{"名称":"素女轮回功敛气篇","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"凡人修仙传"}]},{"成员ID":"7f5b128df7be","姓名":"紫灵","群昵称":"紫灵","世界":"凡人修仙传","部":"凡人修仙传","战力":32000,"时间点":"妙音门周旋","处境":"紫灵刚听说有人准备护送灵草穿过禁地，决定先核实细节再表态。","专长":"妙音门","性格":"倔强独立","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送灵草穿过禁地的委托是真是假，谁有办法验明？","改命点":"在妙音门周旋协助紫灵作出与原经历不同的选择，追踪「妙音门」相关的后果。","开场白":"我叫紫灵。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"妙音门香粉","落点":"行囊","品阶":"黄","说明":"紫灵托群友收下的妙音门香粉，可作行旅之用或换取当地物资。","出处":"凡人修仙传"},{"名称":"乱星海商船水路图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"凡人修仙传"},{"名称":"妙音门辨宝旋律","落点":"行囊","品阶":"红","说明":"来自凡人修仙传的实物，紫灵已示范过用法，可在旅途中取用。","出处":"凡人修仙传"},{"名称":"乱星海拍卖议价术","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"凡人修仙传"}]},{"成员ID":"5eb9cc0fd68d","姓名":"银月","群昵称":"银月","世界":"凡人修仙传","部":"凡人修仙传","战力":400000,"时间点":"认主后","处境":"银月打算护送灵草穿过禁地，正在安排接应的人手。","专长":"银月狼族","性格":"机巧忠诚","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送灵草穿过禁地。","改命点":"在认主后协助银月作出与原经历不同的选择，追踪「银月狼族」相关的后果。","开场白":"银月在此。我这边正要护送灵草穿过禁地。谁有类似的经验？","封口":"散修","红包":[{"名称":"银狼毛绒饰","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"凡人修仙传"},{"名称":"灵兽嗅宝香丸","落点":"行囊","品阶":"紫","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"凡人修仙传"},{"名称":"狐身土遁引路符","落点":"行囊","品阶":"红","说明":"来自凡人修仙传的实物，银月已示范过用法，可在旅途中取用。","出处":"凡人修仙传"},{"名称":"器灵寄宿养魂法","落点":"功法","品阶":"金","说明":"静坐调息时取用，帮助平复纷乱的心绪，让精神力更容易集中。","出处":"凡人修仙传"}]},{"成员ID":"c2e27dcbd070","姓名":"韩立","群昵称":"黄枫散修","世界":"凡人修仙传","部":"凡人修仙传","战力":300,"时间点":"初入黄枫谷 · 炼气期","处境":"只自称黄枫谷散修。掌天瓶绝不示人，改用灵草品相试探。","专长":"灵草鉴别","性格":"谨慎坚忍","习惯":"平时潜水，有等价交易才多说两句，先试探，再留后手。","想知道":"如何稳妥得到筑基丹，避开血色禁地的伏击？","改命点":"如何稳妥得到筑基丹，避开血色禁地的伏击？","开场白":"诸位道友，可有人知道不入禁地也能凑齐筑基灵药的法子？","封口":"散修","红包":[{"名称":"黄龙丹","品阶":"白","落点":"行囊","说明":"打坐时服下一粒，药力随魂力运转散入四肢，缓解长时间修炼后的疲乏。","出处":"凡人修仙传"},{"名称":"金髓丸","品阶":"黄","落点":"行囊","说明":"用寻常灵药炼成，药力缓慢散开，可辅助低阶修行。","出处":"凡人修仙传"},{"名称":"基础符箓","品阶":"黄","落点":"行囊","说明":"数张火弹符附有催发催停的朱砂标记，耗尽即失效。","出处":"凡人修仙传"},{"名称":"长春功前三层","品阶":"紫","落点":"功法","说明":"木属性吐纳从引气入体练起，附韩立标过的三处岔气险关。","出处":"凡人修仙传"},{"名称":"药园分畦育苗法","品阶":"紫","落点":"辅助职业","说明":"按喜阴、耐旱分畦，移栽时以土色判断伤根，减少灵草枯死。","出处":"凡人修仙传"}]},{"成员ID":"9ad2e292a11c","姓名":"王平","群昵称":"王平","世界":"仙逆","部":"仙逆","战力":8,"时间点":"凡间行医","处境":"有人借「凡人一生」的名头发布消息，王平正追查源头。","专长":"凡人一生","性格":"孝顺温和","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于追回被截走的丹炉，第一份消息是谁传出的？","改命点":"在凡间行医协助王平作出与原经历不同的选择，追踪「凡人一生」相关的后果。","开场白":"我叫王平。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"行医药囊","落点":"行囊","品阶":"白","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"仙逆"},{"名称":"乡间药草压叶册","落点":"行囊","品阶":"白","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"仙逆"},{"名称":"出诊脉案木夹","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"仙逆"},{"名称":"行脚郎中四时验方","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"仙逆"}]},{"成员ID":"6e28c6162100","姓名":"周茹","群昵称":"周茹","世界":"仙逆","部":"仙逆","战力":60,"时间点":"天逆寄魂后","处境":"周茹手上有两条互相矛盾的消息，眼下只能确认一件事，需要追回被截走的丹炉。","专长":"轮回寄魂","性格":"天真善良","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要追回被截走的丹炉，最坏的代价由谁承担？","改命点":"在天逆寄魂后协助周茹作出与原经历不同的选择，追踪「轮回寄魂」相关的后果。","开场白":"周茹在此。有人托我追回被截走的丹炉。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"小虎爪印泥","落点":"行囊","品阶":"白","说明":"周茹托群友收下的小虎爪印泥，可作行旅之用或换取当地物资。","出处":"仙逆"},{"名称":"月下草编虎","落点":"行囊","品阶":"白","说明":"周茹托群友收下的月下草编虎，可作行旅之用或换取当地物资。","出处":"仙逆"},{"名称":"月光安睡香袋","落点":"行囊","品阶":"黄","说明":"周茹带在身边的月光安睡香袋，留作两界相识的纪念。","出处":"仙逆"},{"名称":"小虎寻路口哨谱","落点":"行囊","品阶":"紫","说明":"可在小队分散行动前约定联络暗号，遇险时通知同伴接应。","出处":"仙逆"}]},{"成员ID":"b6ec3da29c09","姓名":"李慕婉","群昵称":"李慕婉","世界":"仙逆","部":"仙逆","战力":32000,"时间点":"云天宗炼丹","处境":"李慕婉收到了没有署名的旧信，信里提到了「炼丹术」。","专长":"炼丹术","性格":"温柔执着","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去追回被截走的丹炉的信，为何带着旧识的记号？","改命点":"在云天宗炼丹协助李慕婉作出与原经历不同的选择，追踪「炼丹术」相关的后果。","开场白":"李慕婉。这封信提到了「炼丹术」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"云天宗药香囊","落点":"行囊","品阶":"白","说明":"李慕婉带在身边的云天宗药香囊，留作两界相识的纪念。","出处":"仙逆"},{"名称":"丹炉控温刻度环","落点":"行囊","品阶":"黄","说明":"来自仙逆的实物，李慕婉已示范过用法，可在旅途中取用。","出处":"仙逆"},{"名称":"四品灵丹辨色图","落点":"行囊","品阶":"紫","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"仙逆"},{"名称":"云天宗封炉养丹法","落点":"辅助职业","品阶":"红","说明":"从辨材到用量逐项练习，可减少配药时损耗与药性冲突。","出处":"仙逆"}]},{"成员ID":"be0e40619870","姓名":"藤化元","群昵称":"藤化元","世界":"仙逆","部":"仙逆","战力":5000000,"时间点":"赵国追索魂魄","处境":"藤化元刚听说有人准备追回被截走的丹炉，决定先核实细节再表态。","专长":"藤家老祖","性格":"睚眦必报","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"追回被截走的丹炉的委托是真是假，谁有办法验明？","改命点":"在赵国追索魂魄协助藤化元作出与原经历不同的选择，追踪「藤家老祖」相关的后果。","开场白":"诸位可以叫我藤化元。我只问一句，若有人请你追回被截走的丹炉，你会先做什么？","封口":"散修","红包":[{"名称":"藤家养魂香","落点":"行囊","品阶":"黄","说明":"冥想前点燃一小截，香气能安抚受惊的识海，缓解连续施展精神魂技带来的头痛。","出处":"仙逆"},{"名称":"赵国修士传讯符","落点":"行囊","品阶":"紫","说明":"将一缕魂力留在两张子符上。捏碎其中一张，另一张会发热，可作猎魂小队的撤退暗号。","出处":"仙逆"},{"名称":"游魂引路幡","落点":"行囊","品阶":"紫","说明":"幡角会朝残留精神波动较强的一侧偏转，可循迹搜寻在魂兽森林走散的同伴。风大时须停步辨向。","出处":"仙逆"},{"名称":"血亲魂印追踪术","落点":"辅助职业","品阶":"红","说明":"将血亲留下的气息凝成精神印记，循其残痕搜寻下落。穿过隔绝精神力的结界后须重新采样。","出处":"仙逆"}]},{"成员ID":"bbae51428ac9","姓名":"许立国","群昵称":"许立国","世界":"仙逆","部":"仙逆","战力":5000000,"时间点":"化为剑灵后","处境":"许立国想用剑鞘养灵油交换异界见闻。","专长":"剑灵","性格":"胆小谄媚","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「追回被截走的丹炉」这样的难题。","改命点":"在化为剑灵后协助许立国作出与原经历不同的选择，追踪「剑灵」相关的后果。","开场白":"许立国在此。先送个见面礼如何？我这里还有剑鞘养灵油，想换个异界故事。","封口":"散修","红包":[{"名称":"剑鞘养灵油","落点":"行囊","品阶":"黄","说明":"许立国托群友收下的剑鞘养灵油，可作行旅之用或换取当地物资。","出处":"仙逆"},{"名称":"剑灵传声铜铃","落点":"行囊","品阶":"紫","说明":"许立国带在身边的剑灵传声铜铃，留作两界相识的纪念。","出处":"仙逆"},{"名称":"魔头佯降脱身术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"仙逆"},{"名称":"剑灵借刃分身法","落点":"功法","品阶":"金","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"仙逆"}]},{"成员ID":"3aa5718224fa","姓名":"司徒南","群昵称":"司徒南","世界":"仙逆","部":"仙逆","战力":800000000,"时间点":"重塑肉身后","处境":"司徒南想用朱雀星陈酿交换异界见闻。","专长":"朱雀子","性格":"豪放不羁","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「追回被截走的丹炉」这样的难题。","改命点":"在重塑肉身后协助司徒南作出与原经历不同的选择，追踪「朱雀子」相关的后果。","开场白":"司徒南在此。先送个见面礼如何？我这里还有朱雀星陈酿，想换个异界故事。","封口":"散修","红包":[{"名称":"朱雀星陈酿","落点":"行囊","品阶":"黄","说明":"司徒南托群友收下的朱雀星陈酿，可作行旅之用或换取当地物资。","出处":"仙逆"},{"名称":"朱雀子旧游图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"仙逆"},{"名称":"元婴瞬移脱围法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"仙逆"},{"名称":"朱雀星搜魂护念诀","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"仙逆"}]},{"成员ID":"244eb51c73dd","姓名":"清水","群昵称":"清水","世界":"仙逆","部":"仙逆","战力":12000000000,"时间点":"仙君苏醒","处境":"清水打算追回被截走的丹炉，正在安排接应的人手。","专长":"仙君","性格":"孤傲重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起追回被截走的丹炉。","改命点":"在仙君苏醒协助清水作出与原经历不同的选择，追踪「仙君」相关的后果。","开场白":"我叫清水。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"雷仙界旧玉","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"仙逆"},{"名称":"仙君镇念铃","落点":"行囊","品阶":"紫","说明":"清水托群友收下的仙君镇念铃，可作行旅之用或换取当地物资。","出处":"仙逆"},{"名称":"役灵印摹本","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"仙逆"},{"名称":"杀戮仙诀凝煞图","落点":"功法","品阶":"金","说明":"从汹涌煞气中分离一缕可控之力，先学散去戾气，再练凝煞入招。","出处":"仙逆"}]},{"成员ID":"7aae58f89fac","姓名":"天运子","群昵称":"天运子","世界":"仙逆","部":"仙逆","战力":200000000000,"时间点":"天运宗布局","处境":"天运子手上有两条互相矛盾的消息，眼下只能确认一件事，需要追回被截走的丹炉。","专长":"天运宗","性格":"老谋深算","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要追回被截走的丹炉，最坏的代价由谁承担？","改命点":"在天运宗布局协助天运子作出与原经历不同的选择，追踪「天运宗」相关的后果。","开场白":"天运子在此。有人托我追回被截走的丹炉。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"天运宗七色棋子","落点":"行囊","品阶":"黄","说明":"来自仙逆的实物，天运子已示范过用法，可在旅途中取用。","出处":"仙逆"},{"名称":"天运宗七系传道图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"仙逆"},{"名称":"命数推演沙盘","落点":"行囊","品阶":"金","说明":"天运子带在身边的命数推演沙盘，留作两界相识的纪念。","出处":"仙逆"},{"名称":"七情分念观运法","落点":"精神力","品阶":"彩","说明":"分辨七情引起的细微念头，以不同情绪重审同一局势，警惕误判。","出处":"仙逆"}]},{"成员ID":"cab8a6a5570c","姓名":"古道大天尊","群昵称":"古道大天尊","世界":"仙逆","部":"仙逆","战力":500000000000,"时间点":"古族镇守","处境":"古道大天尊刚听说有人准备追回被截走的丹炉，决定先核实细节再表态。","专长":"古族守护","性格":"威严沉稳","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"追回被截走的丹炉的委托是真是假，谁有办法验明？","改命点":"在古族镇守协助古道大天尊作出与原经历不同的选择，追踪「古族守护」相关的后果。","开场白":"古道大天尊。先别急着说我是谁。群里有几个人听过「古族守护」？","封口":"散修","红包":[{"名称":"古族祭坛星砂","落点":"行囊","品阶":"黄","说明":"古道大天尊带在身边的古族祭坛星砂，留作两界相识的纪念。","出处":"仙逆"},{"名称":"三族试炼石鼓","落点":"行囊","品阶":"紫","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"仙逆"},{"名称":"古道真身炼骨图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"仙逆"},{"名称":"古族劫关叩问录","落点":"精神力","品阶":"彩","说明":"每一问都指向一道心关，答不出便回看自己的旧事，磨炼渡劫时的定性。","出处":"仙逆"}]},{"成员ID":"db7e805701de","姓名":"王林","群昵称":"王林","世界":"仙逆","部":"仙逆","战力":1000000000000000,"时间点":"踏天之后","处境":"王林刚听说有人准备追回被截走的丹炉，决定先核实细节再表态。","专长":"天逆珠","性格":"冷峻执着","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"追回被截走的丹炉的委托是真是假，谁有办法验明？","改命点":"在踏天之后协助王林作出与原经历不同的选择，追踪「天逆珠」相关的后果。","开场白":"我叫王林。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"雨夜木雕","落点":"行囊","品阶":"黄","说明":"来自仙逆的实物，王林已示范过用法，可在旅途中取用。","出处":"仙逆"},{"名称":"化凡生死画卷","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"仙逆"},{"名称":"天逆五行聚灵盘","落点":"行囊","品阶":"金","说明":"来自仙逆的实物，王林已示范过用法，可在旅途中取用。","出处":"仙逆"},{"名称":"梦道轮回一世香","落点":"精神力","品阶":"彩","说明":"点燃一寸可在梦里重走一次旧日抉择，醒后只留体悟，不能改动过去。","出处":"仙逆"}]},{"成员ID":"f342c8ae96bf","姓名":"雷辰","群昵称":"雷辰","世界":"求魔","部":"求魔","战力":300,"时间点":"乌山部修习","处境":"雷辰打算护住乌山部的退路，正在安排接应的人手。","专长":"乌山部","性格":"憨直仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护住乌山部的退路。","改命点":"在乌山部修习协助雷辰作出与原经历不同的选择，追踪「乌山部」相关的后果。","开场白":"诸位可以叫我雷辰。我只问一句，若有人请你护住乌山部的退路，你会先做什么？","封口":"散修","红包":[{"名称":"乌山烤兽腿","落点":"功法","品阶":"白","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"求魔"},{"名称":"狩猎石矛头","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"求魔"},{"名称":"追兽辨蹄法","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"求魔"},{"名称":"乌山气血撞肩式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"求魔"}]},{"成员ID":"aaaa4bbf6f63","姓名":"白灵","群昵称":"白灵","世界":"求魔","部":"求魔","战力":3200,"时间点":"初遇乌山","处境":"白灵想用乌龙部兽皮手套交换异界见闻。","专长":"乌龙部","性格":"活泼痴情","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「护住乌山部的退路」这样的难题。","改命点":"在初遇乌山协助白灵作出与原经历不同的选择，追踪「乌龙部」相关的后果。","开场白":"白灵在此。先送个见面礼如何？我这里还有乌龙部兽皮手套，想换个异界故事。","封口":"散修","红包":[{"名称":"乌龙部兽皮手套","落点":"行囊","品阶":"白","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"求魔"},{"名称":"雪地辨向骨针","落点":"行囊","品阶":"黄","说明":"白灵带在身边的雪地辨向骨针，留作两界相识的纪念。","出处":"求魔"},{"名称":"乌山雪坡滑行法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"求魔"},{"名称":"风雪藏踪步","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"求魔"}]},{"成员ID":"ff9b62f92527","姓名":"墨桑","群昵称":"墨桑","世界":"求魔","部":"求魔","战力":32000,"时间点":"守护部落","处境":"墨桑刚听说有人准备护住乌山部的退路，决定先核实细节再表态。","专长":"乌山阿公","性格":"慈爱深沉","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护住乌山部的退路的委托是真是假，谁有办法验明？","改命点":"在守护部落协助墨桑作出与原经历不同的选择，追踪「乌山阿公」相关的后果。","开场白":"我叫墨桑。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"乌山祭火炭","落点":"行囊","品阶":"白","说明":"墨桑托群友收下的乌山祭火炭，可作行旅之用或换取当地物资。","出处":"求魔"},{"名称":"阿公草药包","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"求魔"},{"名称":"蛮纹刻骨刀","落点":"行囊","品阶":"紫","说明":"墨桑托群友收下的蛮纹刻骨刀，可作行旅之用或换取当地物资。","出处":"求魔"},{"名称":"乌山启蛮祭歌","落点":"精神力","品阶":"红","说明":"逐次缩小感知范围，练习集中注意力并减少力量外泄。","出处":"求魔"}]},{"成员ID":"706c6e6eab71","姓名":"司马信","群昵称":"司马信","世界":"求魔","部":"求魔","战力":400000,"时间点":"寒宗修行","处境":"司马信手上有两条互相矛盾的消息，眼下只能确认一件事，需要护住乌山部的退路。","专长":"蛮种大法","性格":"阴险记仇","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护住乌山部的退路，最坏的代价由谁承担？","改命点":"在寒宗修行协助司马信作出与原经历不同的选择，追踪「蛮种大法」相关的后果。","开场白":"司马信在此。有人托我护住乌山部的退路。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"寒宗白衣扣","落点":"行囊","品阶":"黄","说明":"司马信托群友收下的寒宗白衣扣，可作行旅之用或换取当地物资。","出处":"求魔"},{"名称":"邯山链行步图","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"求魔"},{"名称":"蛮种感应石","落点":"行囊","品阶":"紫","说明":"司马信托群友收下的蛮种感应石，可作行旅之用或换取当地物资。","出处":"求魔"},{"名称":"蛮种牵念残印","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"求魔"}]},{"成员ID":"302c65cf439e","姓名":"方沧兰","群昵称":"方沧兰","世界":"求魔","部":"求魔","战力":400000,"时间点":"逐鹿南晨","处境":"方沧兰打算护住乌山部的退路，正在安排接应的人手。","专长":"窥忆之术","性格":"淡雅专情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护住乌山部的退路。","改命点":"在逐鹿南晨协助方沧兰作出与原经历不同的选择，追踪「窥忆之术」相关的后果。","开场白":"方沧兰在此。我这边正要护住乌山部的退路。谁有类似的经验？","封口":"散修","红包":[{"名称":"南晨海贝串","落点":"行囊","品阶":"黄","说明":"方沧兰托群友收下的南晨海贝串，可作行旅之用或换取当地物资。","出处":"求魔"},{"名称":"平心抚弦谱","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"求魔"},{"名称":"残忆映像水镜","落点":"行囊","品阶":"紫","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"求魔"},{"名称":"窥忆寻念法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"求魔"}]},{"成员ID":"96882d1cfc94","姓名":"虎子","群昵称":"虎子","世界":"求魔","部":"求魔","战力":5000000,"时间点":"第九峰守山","处境":"虎子刚听说有人准备护住乌山部的退路，决定先核实细节再表态。","专长":"梦境阵法","性格":"憨厚护短","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护住乌山部的退路的委托是真是假，谁有办法验明？","改命点":"在第九峰守山协助虎子作出与原经历不同的选择，追踪「梦境阵法」相关的后果。","开场白":"我叫虎子。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"第九峰酒葫芦","落点":"行囊","品阶":"黄","说明":"虎子带在身边的第九峰酒葫芦，留作两界相识的纪念。","出处":"求魔"},{"名称":"山门警阵石","落点":"行囊","品阶":"紫","说明":"虎子托群友收下的山门警阵石，可作行旅之用或换取当地物资。","出处":"求魔"},{"名称":"睡梦布阵枕","落点":"领域","品阶":"紫","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"求魔"},{"名称":"梦中套阵图","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"求魔"}]},{"成员ID":"e705a733b910","姓名":"天邪子","群昵称":"天邪子","世界":"求魔","部":"求魔","战力":90000000,"时间点":"第九峰收徒","处境":"天邪子想用第九峰酒盏交换异界见闻。","专长":"第九峰","性格":"疯癫护徒","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「护住乌山部的退路」这样的难题。","改命点":"在第九峰收徒协助天邪子作出与原经历不同的选择，追踪「第九峰」相关的后果。","开场白":"天邪子在此。先送个见面礼如何？我这里还有第九峰酒盏，想换个异界故事。","封口":"散修","红包":[{"名称":"第九峰酒盏","落点":"行囊","品阶":"黄","说明":"天邪子托群友收下的第九峰酒盏，可作行旅之用或换取当地物资。","出处":"求魔"},{"名称":"四时变色衣料","落点":"行囊","品阶":"紫","说明":"天邪子带在身边的四时变色衣料，留作两界相识的纪念。","出处":"求魔"},{"名称":"随性点化问心帖","落点":"行囊","品阶":"红","说明":"来自求魔的实物，天邪子已示范过用法，可在旅途中取用。","出处":"求魔"},{"名称":"第九峰四色变心观想法","落点":"精神力","品阶":"金","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"求魔"}]},{"成员ID":"bbe46e59648b","姓名":"帝天","群昵称":"帝天","世界":"求魔","部":"求魔","战力":12000000000,"时间点":"降临蛮地","处境":"帝天收到了没有署名的旧信，信里提到了「仙族之主」。","专长":"仙族之主","性格":"深谋善断","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去护住乌山部的退路的信，为何带着旧识的记号？","改命点":"在降临蛮地协助帝天作出与原经历不同的选择，追踪「仙族之主」相关的后果。","开场白":"诸位可以叫我帝天。我只问一句，若有人请你护住乌山部的退路，你会先做什么？","封口":"散修","红包":[{"名称":"仙族降尘香","落点":"行囊","品阶":"黄","说明":"帝天托群友收下的仙族降尘香，可作行旅之用或换取当地物资。","出处":"求魔"},{"名称":"仙临祭坛玉片","落点":"行囊","品阶":"紫","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"求魔"},{"名称":"天幕映星阵图","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"求魔"},{"名称":"仙蛮隔界封印图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"求魔"}]},{"成员ID":"80c9756026cd","姓名":"灭生老人","群昵称":"灭生老人","世界":"求魔","部":"求魔","战力":10000000000000,"时间点":"岁月寻道","处境":"灭生老人刚听说有人准备护住乌山部的退路，决定先核实细节再表态。","专长":"灭生之道","性格":"冷酷执拗","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护住乌山部的退路的委托是真是假，谁有办法验明？","改命点":"在岁月寻道协助灭生老人作出与原经历不同的选择，追踪「灭生之道」相关的后果。","开场白":"我叫灭生老人。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"岁月尘沙","落点":"行囊","品阶":"黄","说明":"来自求魔的实物，灭生老人已示范过用法，可在旅途中取用。","出处":"求魔"},{"名称":"劫前星图","落点":"行囊","品阶":"紫","说明":"标出了可供停驻的地点与险处，出发前须核对沿途变化。","出处":"求魔"},{"名称":"纪元终焉留影珠","落点":"行囊","品阶":"金","说明":"逐帧回看动作和站位，在训练场复现关键一刻，找出自己慢了哪一步。","出处":"求魔"},{"名称":"灭生轮转观道卷","落点":"功法","品阶":"彩","说明":"从生机盛衰中辨认力量耗散的节点，练习在枯竭前及时截住损耗。","出处":"求魔"}]},{"成员ID":"e962300dd254","姓名":"苏铭","群昵称":"苏铭","世界":"求魔","部":"求魔","战力":10000000000000,"时间点":"掌缘生灭后","处境":"苏铭打算护住乌山部的退路，正在安排接应的人手。","专长":"蛮神","性格":"孤傲重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护住乌山部的退路。","改命点":"在掌缘生灭后协助苏铭作出与原经历不同的选择，追踪「蛮神」相关的后果。","开场白":"苏铭在此。我这边正要护住乌山部的退路。谁有类似的经验？","封口":"散修","红包":[{"名称":"乌山篪曲","落点":"行囊","品阶":"黄","说明":"来自求魔的实物，苏铭已示范过用法，可在旅途中取用。","出处":"求魔"},{"名称":"草木淬散炉图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"求魔"},{"名称":"蛮神塑冥石像","落点":"行囊","品阶":"金","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"求魔"},{"名称":"掌缘生灭因缘线","落点":"精神力","品阶":"彩","说明":"顺着线上交叠的结扣观照自己与故人的牵绊，可在幻境里分辨执念。","出处":"求魔"}]},{"成员ID":"3dd0375bbf0f","姓名":"曾书书","群昵称":"曾书书","世界":"诛仙","部":"诛仙","战力":3200,"时间点":"风回峰修习","处境":"曾书书想用风回峰奇兽画册交换异界见闻。","专长":"轩辕剑","性格":"风趣好奇","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「查清青云山下煞气的来处」这样的难题。","改命点":"在风回峰修习协助曾书书作出与原经历不同的选择，追踪「轩辕剑」相关的后果。","开场白":"曾书书在此。先送个见面礼如何？我这里还有风回峰奇兽画册，想换个异界故事。","封口":"散修","红包":[{"名称":"风回峰奇兽画册","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"诛仙"},{"名称":"逗三眼灵猴的木哨","落点":"行囊","品阶":"黄","说明":"曾书书托群友收下的逗三眼灵猴的木哨，可作行旅之用或换取当地物资。","出处":"诛仙"},{"名称":"机关飞鸟图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"诛仙"},{"名称":"轩辕剑御剑转向诀","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"诛仙"}]},{"成员ID":"1fafa02cdc5b","姓名":"田灵儿","群昵称":"田灵儿","世界":"诛仙","部":"诛仙","战力":32000,"时间点":"大竹峰比武前","处境":"田灵儿刚听说有人准备查清青云山下煞气的来处，决定先核实细节再表态。","专长":"琥珀朱绫","性格":"娇俏直率","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查清青云山下煞气的来处的委托是真是假，谁有办法验明？","改命点":"在大竹峰比武前协助田灵儿作出与原经历不同的选择，追踪「琥珀朱绫」相关的后果。","开场白":"我叫田灵儿。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"大竹峰野果","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"诛仙"},{"名称":"砍黑节竹的柴刀","落点":"行囊","品阶":"黄","说明":"来自诛仙的实物，田灵儿已示范过用法，可在旅途中取用。","出处":"诛仙"},{"名称":"琥珀色练绫带","落点":"行囊","品阶":"紫","说明":"田灵儿带在身边的琥珀色练绫带，留作两界相识的纪念。","出处":"诛仙"},{"名称":"朱绫缠兵解扣法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"诛仙"}]},{"成员ID":"937c48054f21","姓名":"碧瑶","群昵称":"碧瑶","世界":"诛仙","部":"诛仙","战力":32000,"时间点":"狐岐山出行","处境":"碧瑶想用狐岐山花糕交换异界见闻。","专长":"伤心花","性格":"敢爱敢恨","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「查清青云山下煞气的来处」这样的难题。","改命点":"在狐岐山出行协助碧瑶作出与原经历不同的选择，追踪「伤心花」相关的后果。","开场白":"碧瑶在此。先送个见面礼如何？我这里还有狐岐山花糕，想换个异界故事。","封口":"散修","红包":[{"名称":"狐岐山花糕","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"诛仙"},{"名称":"山海苑点菜笺","落点":"行囊","品阶":"黄","说明":"碧瑶带在身边的山海苑点菜笺，留作两界相识的纪念。","出处":"诛仙"},{"名称":"合欢铃仿制银铃","落点":"行囊","品阶":"紫","说明":"来自诛仙的实物，碧瑶已示范过用法，可在旅途中取用。","出处":"诛仙"},{"名称":"伤心花分瓣护身阵","落点":"功法","品阶":"红","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"诛仙"}]},{"成员ID":"42e4f6386a3b","姓名":"林惊羽","群昵称":"林惊羽","世界":"诛仙","部":"诛仙","战力":400000,"时间点":"龙首峰修行","处境":"林惊羽收到了没有署名的旧信，信里提到了「斩龙剑」。","专长":"斩龙剑","性格":"正直刚烈","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去查清青云山下煞气的来处的信，为何带着旧识的记号？","改命点":"在龙首峰修行协助林惊羽作出与原经历不同的选择，追踪「斩龙剑」相关的后果。","开场白":"林惊羽。这封信提到了「斩龙剑」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"草庙村竹笛","落点":"行囊","品阶":"黄","说明":"林惊羽托群友收下的草庙村竹笛，可作行旅之用或换取当地物资。","出处":"诛仙"},{"名称":"龙首峰练剑石","落点":"行囊","品阶":"紫","说明":"林惊羽带在身边的龙首峰练剑石，留作两界相识的纪念。","出处":"诛仙"},{"名称":"碧光斩龙剑痕","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"诛仙"},{"名称":"御剑破空直刺诀","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"诛仙"}]},{"成员ID":"506a03553116","姓名":"陆雪琪","群昵称":"陆雪琪","世界":"诛仙","部":"诛仙","战力":400000,"时间点":"七脉会武后","处境":"陆雪琪刚听说有人准备查清青云山下煞气的来处，决定先核实细节再表态。","专长":"天琊神剑","性格":"清冷坚定","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查清青云山下煞气的来处的委托是真是假，谁有办法验明？","改命点":"在七脉会武后协助陆雪琪作出与原经历不同的选择，追踪「天琊神剑」相关的后果。","开场白":"诸位可以叫我陆雪琪。我只问一句，若有人请你查清青云山下煞气的来处，你会先做什么？","封口":"散修","红包":[{"名称":"小竹峰泪竹签","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"诛仙"},{"名称":"望月台夜练剑谱","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"诛仙"},{"名称":"天琊引雷剑穗","落点":"行囊","品阶":"紫","说明":"陆雪琪带在身边的天琊引雷剑穗，留作两界相识的纪念。","出处":"诛仙"},{"名称":"神剑御雷真诀步罡图","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"诛仙"}]},{"成员ID":"4cf3fbda3ffa","姓名":"田不易","群昵称":"田不易","世界":"诛仙","部":"诛仙","战力":5000000,"时间点":"大竹峰首座","处境":"田不易手上有两条互相矛盾的消息，眼下只能确认一件事，需要查清青云山下煞气的来处。","专长":"赤焰剑","性格":"嘴硬心软","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要查清青云山下煞气的来处，最坏的代价由谁承担？","改命点":"在大竹峰首座协助田不易作出与原经历不同的选择，追踪「赤焰剑」相关的后果。","开场白":"田不易在此。有人托我查清青云山下煞气的来处。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"大竹峰腊肉","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"诛仙"},{"名称":"大黄丹","落点":"行囊","品阶":"紫","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"诛仙"},{"名称":"赤焰剑温炉火符","落点":"行囊","品阶":"紫","说明":"来自诛仙的实物，田不易已示范过用法，可在旅途中取用。","出处":"诛仙"},{"名称":"大竹峰御剑正锋式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"诛仙"}]},{"成员ID":"7e067cb129e0","姓名":"万剑一","群昵称":"万剑一","世界":"诛仙","部":"诛仙","战力":55000000,"时间点":"祖师祠堂隐居","处境":"万剑一打算查清青云山下煞气的来处，正在安排接应的人手。","专长":"祖师祠堂","性格":"洒脱磊落","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查清青云山下煞气的来处。","改命点":"在祖师祠堂隐居协助万剑一作出与原经历不同的选择，追踪「祖师祠堂」相关的后果。","开场白":"万剑一在此。我这边正要查清青云山下煞气的来处。谁有类似的经验？","封口":"散修","红包":[{"名称":"祠堂扫叶竹帚","落点":"行囊","品阶":"黄","说明":"万剑一带在身边的祠堂扫叶竹帚，留作两界相识的纪念。","出处":"诛仙"},{"名称":"祖师牌位题名拓本","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"诛仙"},{"名称":"斩龙旧招剑痕石","落点":"行囊","品阶":"紫","说明":"来自诛仙的实物，万剑一已示范过用法，可在旅途中取用。","出处":"诛仙"},{"名称":"一剑直进破围式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"诛仙"}]},{"成员ID":"88e34d0cb0fc","姓名":"道玄真人","群昵称":"道玄真人","世界":"诛仙","部":"诛仙","战力":90000000,"时间点":"执掌青云","处境":"道玄真人刚听说有人准备查清青云山下煞气的来处，决定先核实细节再表态。","专长":"诛仙剑阵","性格":"威严克制","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查清青云山下煞气的来处的委托是真是假，谁有办法验明？","改命点":"在执掌青云协助道玄真人作出与原经历不同的选择，追踪「诛仙剑阵」相关的后果。","开场白":"我叫道玄真人。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"通天峰云茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"诛仙"},{"名称":"玉清殿静修香","落点":"行囊","品阶":"紫","说明":"道玄真人带在身边的玉清殿静修香，留作两界相识的纪念。","出处":"诛仙"},{"名称":"七峰灵气汇流图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"诛仙"},{"名称":"诛仙剑阵守山剑影","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"诛仙"}]},{"成员ID":"2009028a9f81","姓名":"鬼王","群昵称":"鬼王","世界":"诛仙","部":"诛仙","战力":16000000,"时间点":"鬼王宗聚势","处境":"鬼王想用狐岐山藏酒交换异界见闻。","专长":"伏龙鼎","性格":"雄心深藏","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「查清青云山下煞气的来处」这样的难题。","改命点":"在鬼王宗聚势协助鬼王作出与原经历不同的选择，追踪「伏龙鼎」相关的后果。","开场白":"鬼王在此。先送个见面礼如何？我这里还有狐岐山藏酒，想换个异界故事。","封口":"散修","红包":[{"名称":"狐岐山藏酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"诛仙"},{"名称":"鬼王宗百家异兽图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"诛仙"},{"名称":"伏龙鼎铭文拓片","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"诛仙"},{"名称":"四灵血阵困兽阵眼图","落点":"领域","品阶":"金","说明":"对照四个阵眼的强弱变化，练习用自身力量收拢封锁范围。","出处":"诛仙"}]},{"成员ID":"0073198b6ba8","姓名":"张小凡","群昵称":"张小凡","世界":"诛仙","部":"诛仙","战力":400000,"时间点":"持噬魂时期","处境":"张小凡收到了没有署名的旧信，信里提到了「噬魂棒」。","专长":"噬魂棒","性格":"质朴执着","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去查清青云山下煞气的来处的信，为何带着旧识的记号？","改命点":"在持噬魂时期协助张小凡作出与原经历不同的选择，追踪「噬魂棒」相关的后果。","开场白":"张小凡。这封信提到了「噬魂棒」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"竹筒红烧肉","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"诛仙"},{"名称":"山涧烤鱼秘料","落点":"行囊","品阶":"紫","说明":"张小凡带在身边的山涧烤鱼秘料，留作两界相识的纪念。","出处":"诛仙"},{"名称":"噬魂棒镇煞余纹","落点":"行囊","品阶":"红","说明":"来自诛仙的实物，张小凡已示范过用法，可在旅途中取用。","出处":"诛仙"},{"名称":"佛道两门调息对照图","落点":"功法","品阶":"金","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"诛仙"}]},{"成员ID":"05c79b3e82ee","姓名":"张大胖","群昵称":"张大胖","世界":"一念永恒","部":"一念永恒","战力":300,"时间点":"火灶房当值","处境":"张大胖打算稳住即将炸开的丹炉，正在安排接应的人手。","专长":"火灶房","性格":"圆滑仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起稳住即将炸开的丹炉。","改命点":"在火灶房当值协助张大胖作出与原经历不同的选择，追踪「火灶房」相关的后果。","开场白":"我叫张大胖。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"火灶房灵米锅巴","落点":"行囊","品阶":"白","说明":"来自一念永恒的实物，张大胖已示范过用法，可在旅途中取用。","出处":"一念永恒"},{"名称":"大黑锅炒勺","落点":"行囊","品阶":"黄","说明":"张大胖托群友收下的大黑锅炒勺，可作行旅之用或换取当地物资。","出处":"一念永恒"},{"名称":"灵食添火诀","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"一念永恒"},{"名称":"火灶房灵尾鸡焖饭谱","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"一念永恒"}]},{"成员ID":"0699ad1ecafd","姓名":"侯小妹","群昵称":"侯小妹","世界":"一念永恒","部":"一念永恒","战力":300,"时间点":"灵溪宗入门","处境":"侯小妹手上有两条互相矛盾的消息，眼下只能确认一件事，需要稳住即将炸开的丹炉。","专长":"灵溪宗","性格":"娇憨执着","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要稳住即将炸开的丹炉，最坏的代价由谁承担？","改命点":"在灵溪宗入门协助侯小妹作出与原经历不同的选择，追踪「灵溪宗」相关的后果。","开场白":"诸位可以叫我侯小妹。我只问一句，若有人请你稳住即将炸开的丹炉，你会先做什么？","封口":"散修","红包":[{"名称":"侯家灵果糖","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"一念永恒"},{"名称":"香云山赏花图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"一念永恒"},{"名称":"侯家修行用灵符","落点":"行囊","品阶":"紫","说明":"来自一念永恒的实物，侯小妹已示范过用法，可在旅途中取用。","出处":"一念永恒"},{"名称":"灵溪凝气吐纳拍子","落点":"功法","品阶":"红","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"一念永恒"}]},{"成员ID":"01d0ffacb516","姓名":"杜凌菲","群昵称":"杜凌菲","世界":"一念永恒","部":"一念永恒","战力":32000,"时间点":"落陈家族任务","处境":"杜凌菲打算稳住即将炸开的丹炉，正在安排接应的人手。","专长":"天尊之女","性格":"温婉坚韧","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起稳住即将炸开的丹炉。","改命点":"在落陈家族任务协助杜凌菲作出与原经历不同的选择，追踪「天尊之女」相关的后果。","开场白":"杜凌菲在此。我这边正要稳住即将炸开的丹炉。谁有类似的经验？","封口":"散修","红包":[{"名称":"落陈山路标","落点":"行囊","品阶":"白","说明":"杜凌菲托群友收下的落陈山路标，可作行旅之用或换取当地物资。","出处":"一念永恒"},{"名称":"绕开血雾的路线图","落点":"行囊","品阶":"黄","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"一念永恒"},{"名称":"外出巡查传讯符","落点":"行囊","品阶":"紫","说明":"可在小队分散行动前约定联络暗号，遇险时通知同伴接应。","出处":"一念永恒"},{"名称":"生死突围合击法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"一念永恒"}]},{"成员ID":"ad2118d8c417","姓名":"上官天佑","群昵称":"上官天佑","世界":"一念永恒","部":"一念永恒","战力":32000,"时间点":"灵溪宗天骄","处境":"上官天佑刚听说有人准备稳住即将炸开的丹炉，决定先核实细节再表态。","专长":"剑灵之体","性格":"骄傲好强","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"稳住即将炸开的丹炉的委托是真是假，谁有办法验明？","改命点":"在灵溪宗天骄协助上官天佑作出与原经历不同的选择，追踪「剑灵之体」相关的后果。","开场白":"我叫上官天佑。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"南岸试剑玉片","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"一念永恒"},{"名称":"剑灵共鸣铜匣","落点":"行囊","品阶":"紫","说明":"上官天佑带在身边的剑灵共鸣铜匣，留作两界相识的纪念。","出处":"一念永恒"},{"名称":"飞剑连珠靶","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"一念永恒"},{"名称":"多剑同御分心诀","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"一念永恒"}]},{"成员ID":"3ebfe85f5fa2","姓名":"宋君婉","群昵称":"宋君婉","世界":"一念永恒","部":"一念永恒","战力":5000000,"时间点":"血溪宗大长老","处境":"宋君婉打算稳住即将炸开的丹炉，正在安排接应的人手。","专长":"中峰大长老","性格":"泼辣重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起稳住即将炸开的丹炉。","改命点":"在血溪宗大长老协助宋君婉作出与原经历不同的选择，追踪「中峰大长老」相关的后果。","开场白":"宋君婉在此。我这边正要稳住即将炸开的丹炉。谁有类似的经验？","封口":"散修","红包":[{"名称":"中峰血茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"一念永恒"},{"名称":"血溪养颜脂","落点":"行囊","品阶":"紫","说明":"宋君婉托群友收下的血溪养颜脂，可作行旅之用或换取当地物资。","出处":"一念永恒"},{"名称":"血气辨位玉簪","落点":"天赋能力","品阶":"紫","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"一念永恒"},{"名称":"中峰血气凝剑法","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"一念永恒"}]},{"成员ID":"ff434d8a9e15","姓名":"巨鬼王","群昵称":"巨鬼王","世界":"一念永恒","部":"一念永恒","战力":400000000,"时间点":"镇守巨鬼城","处境":"巨鬼王收到了没有署名的旧信，信里提到了「巨鬼城」。","专长":"巨鬼城","性格":"老谋深算","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去稳住即将炸开的丹炉的信，为何带着旧识的记号？","改命点":"在镇守巨鬼城协助巨鬼王作出与原经历不同的选择，追踪「巨鬼城」相关的后果。","开场白":"巨鬼王。这封信提到了「巨鬼城」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"巨鬼城通行符","落点":"行囊","品阶":"黄","说明":"巨鬼王带在身边的巨鬼城通行符，留作两界相识的纪念。","出处":"一念永恒"},{"名称":"王府窖藏魂酒","落点":"行囊","品阶":"黄","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"一念永恒"},{"名称":"巨鬼军团阵旗样本","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"一念永恒"},{"名称":"巨鬼法身聚魂图","落点":"精神力","品阶":"金","说明":"循法身轮廓收拢散乱的魂念，练习在冲击中维持清醒。","出处":"一念永恒"}]},{"成员ID":"ffc735c5afec","姓名":"公孙婉儿","群昵称":"公孙婉儿","世界":"一念永恒","部":"一念永恒","战力":90000000,"时间点":"蛮荒历练","处境":"有人借「鬼母」的名头发布消息，公孙婉儿正追查源头。","专长":"鬼母","性格":"狡黠善变","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于稳住即将炸开的丹炉，第一份消息是谁传出的？","改命点":"在蛮荒历练协助公孙婉儿作出与原经历不同的选择，追踪「鬼母」相关的后果。","开场白":"我叫公孙婉儿。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"蛮荒魂花瓣","落点":"行囊","品阶":"黄","说明":"公孙婉儿托群友收下的蛮荒魂花瓣，可作行旅之用或换取当地物资。","出处":"一念永恒"},{"名称":"鬼影纸偶","落点":"行囊","品阶":"紫","说明":"来自一念永恒的实物，公孙婉儿已示范过用法，可在旅途中取用。","出处":"一念永恒"},{"名称":"吞魂余音铃","落点":"行囊","品阶":"红","说明":"公孙婉儿托群友收下的吞魂余音铃，可作行旅之用或换取当地物资。","出处":"一念永恒"},{"名称":"鬼母化影匿迹术","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"一念永恒"}]},{"成员ID":"5441942e89dc","姓名":"圣皇","群昵称":"圣皇","世界":"一念永恒","部":"一念永恒","战力":200000000000,"时间点":"圣皇朝在位","处境":"圣皇手上有两条互相矛盾的消息，眼下只能确认一件事，需要稳住即将炸开的丹炉。","专长":"圣皇朝","性格":"谨慎多谋","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要稳住即将炸开的丹炉，最坏的代价由谁承担？","改命点":"在圣皇朝在位协助圣皇作出与原经历不同的选择，追踪「圣皇朝」相关的后果。","开场白":"圣皇在此。有人托我稳住即将炸开的丹炉。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"圣皇城莲子","落点":"行囊","品阶":"黄","说明":"圣皇托群友收下的圣皇城莲子，可作行旅之用或换取当地物资。","出处":"一念永恒"},{"名称":"天池莲叶舟","落点":"行囊","品阶":"紫","说明":"圣皇托群友收下的天池莲叶舟，可作行旅之用或换取当地物资。","出处":"一念永恒"},{"名称":"圣皇朝气运金印拓片","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"一念永恒"},{"名称":"圣皇道法香火凝身篇","落点":"功法","品阶":"彩","说明":"从一缕愿力辨别众念的差异，循序练习引导与归还，不强取信众力量。","出处":"一念永恒"}]},{"成员ID":"c6a36545c8b1","姓名":"邪皇","群昵称":"邪皇","世界":"一念永恒","部":"一念永恒","战力":200000000000,"时间点":"邪皇朝掌权","处境":"邪皇打算稳住即将炸开的丹炉，正在安排接应的人手。","专长":"邪皇朝","性格":"狠辣霸道","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起稳住即将炸开的丹炉。","改命点":"在邪皇朝掌权协助邪皇作出与原经历不同的选择，追踪「邪皇朝」相关的后果。","开场白":"诸位可以叫我邪皇。我只问一句，若有人请你稳住即将炸开的丹炉，你会先做什么？","封口":"散修","红包":[{"名称":"邪皇城黑玉酒樽","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"一念永恒"},{"名称":"邪皇宫护魂佩","落点":"行囊","品阶":"紫","说明":"邪皇带在身边的邪皇宫护魂佩，留作两界相识的纪念。","出处":"一念永恒"},{"名称":"邪皇朝天幕残影","落点":"行囊","品阶":"金","说明":"来自一念永恒的实物，邪皇已示范过用法，可在旅途中取用。","出处":"一念永恒"},{"名称":"邪皇掌印镇界图","落点":"领域","品阶":"彩","说明":"按掌纹次序圈定一方空间，以自身消耗压缓域内冲击，撤掌即解。","出处":"一念永恒"}]},{"成员ID":"c8fa6f766b22","姓名":"白小纯","群昵称":"白小纯","世界":"一念永恒","部":"一念永恒","战力":1000000000000000,"时间点":"永恒主宰","处境":"白小纯刚听说有人准备稳住即将炸开的丹炉，决定先核实细节再表态。","专长":"不死长生功","性格":"惜命护短","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"稳住即将炸开的丹炉的委托是真是假，谁有办法验明？","改命点":"在永恒主宰协助白小纯作出与原经历不同的选择，追踪「不死长生功」相关的后果。","开场白":"我叫白小纯。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"铁蛋爱吃的灵饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"一念永恒"},{"名称":"十色火炼灵灯","落点":"行囊","品阶":"紫","说明":"白小纯带在身边的十色火炼灵灯，留作两界相识的纪念。","出处":"一念永恒"},{"名称":"不死长生功金皮篇","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"一念永恒"},{"名称":"一念永恒凝时道种","落点":"精神力","品阶":"彩","说明":"静坐观种，可将转瞬即逝的念头拆分细看，外界时间照常流动。","出处":"一念永恒"}]},{"成员ID":"41fcaa60e2df","姓名":"魏文","群昵称":"魏文","世界":"吞噬星空","部":"吞噬星空","战力":8,"时间点":"地球求学时","处境":"魏文打算从兽群中撤出补给小队，正在安排接应的人手。","专长":"少年挚友","性格":"仗义乐观","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起从兽群中撤出补给小队。","改命点":"在地球求学时协助魏文作出与原经历不同的选择，追踪「少年挚友」相关的后果。","开场白":"魏文在此。我这边正要从兽群中撤出补给小队。谁有类似的经验？","封口":"散修","红包":[{"名称":"宜安区校门口的肉饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"吞噬星空"},{"名称":"高考数学错题本","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"吞噬星空"},{"名称":"高级学员体测记录表","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"吞噬星空"},{"名称":"江南基地市高校志愿册","落点":"辅助职业","品阶":"紫","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"吞噬星空"}]},{"成员ID":"3d329addf6a5","姓名":"徐欣","群昵称":"徐欣","世界":"吞噬星空","部":"吞噬星空","战力":8,"时间点":"经营虚拟产业","处境":"徐欣收到了没有署名的旧信，信里提到了「平海公司」。","专长":"平海公司","性格":"独立坚韧","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去从兽群中撤出补给小队的信，为何带着旧识的记号？","改命点":"在经营虚拟产业协助徐欣作出与原经历不同的选择，追踪「平海公司」相关的后果。","开场白":"徐欣。这封信提到了「平海公司」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"平海连锁餐券","落点":"行囊","品阶":"白","说明":"徐欣带在身边的平海连锁餐券，留作两界相识的纪念。","出处":"吞噬星空"},{"名称":"虚拟店面试用卡","落点":"行囊","品阶":"白","说明":"来自吞噬星空的实物，徐欣已示范过用法，可在旅途中取用。","出处":"吞噬星空"},{"名称":"平海公司会员经营方案","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"吞噬星空"},{"名称":"跨星区连锁结算样表","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"吞噬星空"}]},{"成员ID":"c8a75520b777","姓名":"巴巴塔","群昵称":"巴巴塔","世界":"吞噬星空","部":"吞噬星空","战力":8,"时间点":"陨墨星传承开启","处境":"巴巴塔打算从兽群中撤出补给小队，正在安排接应的人手。","专长":"智能生命","性格":"毒舌忠诚","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起从兽群中撤出补给小队。","改命点":"在陨墨星传承开启协助巴巴塔作出与原经历不同的选择，追踪「智能生命」相关的后果。","开场白":"我叫巴巴塔。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"陨墨星通用语包","落点":"行囊","品阶":"白","说明":"来自吞噬星空的实物，巴巴塔已示范过用法，可在旅途中取用。","出处":"吞噬星空"},{"名称":"虚拟训练舱教程","落点":"行囊","品阶":"白","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"吞噬星空"},{"名称":"念力振幅测评程序","落点":"精神力","品阶":"黄","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"吞噬星空"},{"名称":"陨墨星精神念师入门课","落点":"精神力","品阶":"紫","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"吞噬星空"}]},{"成员ID":"4861d95aa363","姓名":"江芳","群昵称":"江芳","世界":"吞噬星空","部":"吞噬星空","战力":400000,"时间点":"精英训练营执教","处境":"江芳手上有两条互相矛盾的消息，眼下只能确认一件事，需要从兽群中撤出补给小队。","专长":"双刀","性格":"严厉认真","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要从兽群中撤出补给小队，最坏的代价由谁承担？","改命点":"在精英训练营执教协助江芳作出与原经历不同的选择，追踪「双刀」相关的后果。","开场白":"江芳在此。有人托我从兽群中撤出补给小队。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"训练营握刀绷带","落点":"行囊","品阶":"黄","说明":"顺着掌根缠到虎口，能减轻反复劈砍造成的磨损，也能防止汗湿时刀柄脱手。","出处":"吞噬星空"},{"名称":"双刀平衡配重环","落点":"行囊","品阶":"紫","说明":"套在刀柄末端逐枚增减，让两手挥刀的重心一致，适合练习交替格挡。","出处":"吞噬星空"},{"名称":"试炼塔双刀走位录像","落点":"行囊","品阶":"紫","说明":"逐帧回看动作和站位，在训练场复现关键一刻，找出自己慢了哪一步。","出处":"吞噬星空"},{"名称":"双刀交错斩示范课","落点":"辅助职业","品阶":"红","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"吞噬星空"}]},{"成员ID":"5dbf2fdcac48","姓名":"呼延博","群昵称":"呼延博","世界":"吞噬星空","部":"吞噬星空","战力":200000000000,"时间点":"陨墨星巅峰","处境":"呼延博打算从兽群中撤出补给小队，正在安排接应的人手。","专长":"陨墨星主","性格":"孤傲自信","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起从兽群中撤出补给小队。","改命点":"在陨墨星巅峰协助呼延博作出与原经历不同的选择，追踪「陨墨星主」相关的后果。","开场白":"呼延博在此。我这边正要从兽群中撤出补给小队。谁有类似的经验？","封口":"散修","红包":[{"名称":"陨墨星念力晶片","落点":"精神力","品阶":"黄","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"吞噬星空"},{"名称":"念力兵器操控盘","落点":"精神力","品阶":"紫","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"吞噬星空"},{"名称":"虚空之塔观想模型","落点":"行囊","品阶":"红","说明":"呼延博托群友收下的虚空之塔观想模型，可作行旅之用或换取当地物资。","出处":"吞噬星空"},{"名称":"魂印凝结演练图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"吞噬星空"}]},{"成员ID":"a0dcf5e0bb26","姓名":"雷神","群昵称":"雷神","世界":"吞噬星空","部":"吞噬星空","战力":400000000,"时间点":"雷电武馆馆主","处境":"雷神刚听说有人准备从兽群中撤出补给小队，决定先核实细节再表态。","专长":"雷电武馆","性格":"爽朗好战","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"从兽群中撤出补给小队的委托是真是假，谁有办法验明？","改命点":"在雷电武馆馆主协助雷神作出与原经历不同的选择，追踪「雷电武馆」相关的后果。","开场白":"诸位可以叫我雷神。我只问一句，若有人请你从兽群中撤出补给小队，你会先做什么？","封口":"散修","红包":[{"名称":"雷电武馆练功服","落点":"行囊","品阶":"黄","说明":"来自吞噬星空的实物，雷神已示范过用法，可在旅途中取用。","出处":"吞噬星空"},{"名称":"九重雷刀负重背心","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"吞噬星空"},{"名称":"流光身法步点图","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"吞噬星空"},{"名称":"九重雷刀逐层发力录像","落点":"行囊","品阶":"金","说明":"逐帧回看动作和站位，在训练场复现关键一刻，找出自己慢了哪一步。","出处":"吞噬星空"}]},{"成员ID":"93601c973f11","姓名":"真衍王","群昵称":"真衍王","世界":"吞噬星空","部":"吞噬星空","战力":500000000000,"时间点":"混沌城授课","处境":"真衍王想用真衍窖藏果酒交换异界见闻。","专长":"混沌城","性格":"豪放护徒","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「从兽群中撤出补给小队」这样的难题。","改命点":"在混沌城授课协助真衍王作出与原经历不同的选择，追踪「混沌城」相关的后果。","开场白":"真衍王在此。先送个见面礼如何？我这里还有真衍窖藏果酒，想换个异界故事。","封口":"散修","红包":[{"名称":"真衍窖藏果酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"吞噬星空"},{"名称":"天台刻痕练习板","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"吞噬星空"},{"名称":"九宇混沌碑参悟答疑","落点":"行囊","品阶":"金","说明":"真衍王带在身边的九宇混沌碑参悟答疑，留作两界相识的纪念。","出处":"吞噬星空"},{"名称":"金空法则棍影演示","落点":"功法","品阶":"彩","说明":"以慢放棍影分辨金行锋芒与空间转折相接的时机，先临摹一棍。","出处":"吞噬星空"}]},{"成员ID":"50ca50d1bdd1","姓名":"洪","群昵称":"洪","世界":"吞噬星空","部":"吞噬星空","战力":800000000,"时间点":"跨入宇宙后","处境":"洪刚听说有人准备从兽群中撤出补给小队，决定先核实细节再表态。","专长":"极限武馆","性格":"沉稳自律","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"从兽群中撤出补给小队的委托是真是假，谁有办法验明？","改命点":"在跨入宇宙后协助洪作出与原经历不同的选择，追踪「极限武馆」相关的后果。","开场白":"洪。先别急着说我是谁。群里有几个人听过「极限武馆」？","封口":"散修","红包":[{"名称":"极限武馆训练餐","落点":"行囊","品阶":"黄","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"吞噬星空"},{"名称":"荒野区枪靶","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"吞噬星空"},{"名称":"光线领域投影仪","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"吞噬星空"},{"名称":"心境修炼幻境课","落点":"精神力","品阶":"金","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"吞噬星空"}]},{"成员ID":"fd3fe4253f75","姓名":"混沌城主","群昵称":"混沌城主","世界":"吞噬星空","部":"吞噬星空","战力":10000000000000,"时间点":"镇守混沌城","处境":"有人借「虚拟宇宙」的名头发布消息，混沌城主正追查源头。","专长":"虚拟宇宙","性格":"稳重无私","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于从兽群中撤出补给小队，第一份消息是谁传出的？","改命点":"在镇守混沌城协助混沌城主作出与原经历不同的选择，追踪「虚拟宇宙」相关的后果。","开场白":"我叫混沌城主。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"初始宇宙星空图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"吞噬星空"},{"名称":"混沌碑择碑导览","落点":"行囊","品阶":"紫","说明":"来自吞噬星空的实物，混沌城主已示范过用法，可在旅途中取用。","出处":"吞噬星空"},{"名称":"宇宙运转法则影像","落点":"行囊","品阶":"金","说明":"逐帧回看动作和站位，在训练场复现关键一刻，找出自己慢了哪一步。","出处":"吞噬星空"},{"名称":"时空融合法则讲道录","落点":"领域","品阶":"彩","说明":"用重叠的轨迹推演时空对移动的影响，先练小范围内的偏转与纠错。","出处":"吞噬星空"}]},{"成员ID":"7cbaf975c3a6","姓名":"罗峰","群昵称":"罗峰","世界":"吞噬星空","部":"吞噬星空","战力":1000000000000000,"时间点":"超脱轮回后","处境":"罗峰手上有两条互相矛盾的消息，眼下只能确认一件事，需要从兽群中撤出补给小队。","专长":"金角巨兽","性格":"坚定护家","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要从兽群中撤出补给小队，最坏的代价由谁承担？","改命点":"在超脱轮回后协助罗峰作出与原经历不同的选择，追踪「金角巨兽」相关的后果。","开场白":"罗峰在此。有人托我从兽群中撤出补给小队。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"地球家宴茶点","品阶":"白","落点":"行囊","说明":"封在保温盒里的家乡点心，可分给旅途中的同伴。","出处":"吞噬星空"},{"名称":"遁天梭模拟训练盘","品阶":"紫","落点":"精神力","说明":"控制光点绕过障碍，练习同时操纵多件念力兵器。","出处":"吞噬星空"},{"名称":"金角巨兽血脉图谱","品阶":"红","落点":"天赋能力","说明":"对照鳞纹辨析巨兽发力顺序，逐步锻炼自身的爆发潜能。","出处":"吞噬星空"},{"名称":"金之领域演武影像","品阶":"金","落点":"领域","说明":"在模拟重压中寻找金属性力量的共振点，逐圈练习掌控范围。","出处":"吞噬星空"},{"名称":"星辰塔镇封秘纹","品阶":"彩","落点":"功法","说明":"由一道基础秘纹逐层搭建镇封结构，所有消耗由修炼者承担。","出处":"吞噬星空"}]},{"成员ID":"8fe2c91a1da7","姓名":"梅丽莎","群昵称":"梅丽莎","世界":"诡秘之主","部":"诡秘之主","战力":8,"时间点":"廷根读书时","处境":"梅丽莎打算收容失控的封印物，正在安排接应的人手。","专长":"机械爱好","性格":"勤俭细心","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起收容失控的封印物。","改命点":"在廷根读书时协助梅丽莎作出与原经历不同的选择，追踪「机械爱好」相关的后果。","开场白":"梅丽莎在此。我这边正要收容失控的封印物。谁有类似的经验？","封口":"散修","红包":[{"名称":"廷根面包房甜饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"诡秘之主"},{"名称":"小号铜齿轮","落点":"行囊","品阶":"白","说明":"梅丽莎托群友收下的小号铜齿轮，可作行旅之用或换取当地物资。","出处":"诡秘之主"},{"名称":"修复过的老式怀表","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"诡秘之主"},{"名称":"自制机械闹钟图纸","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"诡秘之主"}]},{"成员ID":"7243111247c2","姓名":"班森","群昵称":"班森","世界":"诡秘之主","部":"诡秘之主","战力":8,"时间点":"廷根任职","处境":"班森刚听说有人准备收容失控的封印物，决定先核实细节再表态。","专长":"政府职员","性格":"幽默顾家","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"收容失控的封印物的委托是真是假，谁有办法验明？","改命点":"在廷根任职协助班森作出与原经历不同的选择，追踪「政府职员」相关的后果。","开场白":"我叫班森。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"廷根报纸剪报","落点":"行囊","品阶":"白","说明":"载有当地近况和民间传言，可对照群友的亲身经历，判断哪些消息值得追查。","出处":"诡秘之主"},{"名称":"家用收支账页","落点":"行囊","品阶":"白","说明":"班森带在身边的家用收支账页，留作两界相识的纪念。","出处":"诡秘之主"},{"名称":"鲁恩文公函范本","落点":"辅助职业","品阶":"黄","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"诡秘之主"},{"名称":"政府职员考试算术练习册","落点":"辅助职业","品阶":"紫","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"诡秘之主"}]},{"成员ID":"08181ef01ad6","姓名":"邓恩","群昵称":"邓恩","世界":"诡秘之主","部":"诡秘之主","战力":3200,"时间点":"值夜者队长","处境":"邓恩想用黑荆棘安保咖啡交换异界见闻。","专长":"值夜者队长","性格":"温和健忘","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「收容失控的封印物」这样的难题。","改命点":"在值夜者队长协助邓恩作出与原经历不同的选择，追踪「值夜者队长」相关的后果。","开场白":"诸位可以叫我邓恩。我只问一句，若有人请你收容失控的封印物，你会先做什么？","封口":"散修","红包":[{"名称":"黑荆棘安保咖啡","落点":"行囊","品阶":"白","说明":"来自诡秘之主的实物，邓恩已示范过用法，可在旅途中取用。","出处":"诡秘之主"},{"名称":"值夜者防遗漏清单","落点":"行囊","品阶":"黄","说明":"邓恩托群友收下的值夜者防遗漏清单，可作行旅之用或换取当地物资。","出处":"诡秘之主"},{"名称":"安魂诗朗诵谱","落点":"精神力","品阶":"紫","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"诡秘之主"},{"名称":"梦魇入梦问询示例","落点":"辅助职业","品阶":"红","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"诡秘之主"}]},{"成员ID":"6b6f776697b2","姓名":"戴莉","群昵称":"戴莉","世界":"诡秘之主","部":"诡秘之主","战力":3200,"时间点":"通灵者任职","处境":"戴莉收到了没有署名的旧信，信里提到了「通灵者」。","专长":"通灵者","性格":"洒脱深情","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去收容失控的封印物的信，为何带着旧识的记号？","改命点":"在通灵者任职协助戴莉作出与原经历不同的选择，追踪「通灵者」相关的后果。","开场白":"戴莉。这封信提到了「通灵者」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"通灵用香蜡","落点":"行囊","品阶":"白","说明":"戴莉托群友收下的通灵用香蜡，可作行旅之用或换取当地物资。","出处":"诡秘之主"},{"名称":"小瓶纯露","落点":"行囊","品阶":"黄","说明":"来自诡秘之主的实物，戴莉已示范过用法，可在旅途中取用。","出处":"诡秘之主"},{"名称":"亡灵问答记录卡","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"诡秘之主"},{"名称":"通灵仪式安抚词","落点":"精神力","品阶":"红","说明":"逐次缩小感知范围，练习集中注意力并减少力量外泄。","出处":"诡秘之主"}]},{"成员ID":"fb624c9d32aa","姓名":"伦纳德","群昵称":"伦纳德","世界":"诡秘之主","部":"诡秘之主","战力":32000,"时间点":"红手套时期","处境":"有人借「午夜诗人」的名头发布消息，伦纳德正追查源头。","专长":"午夜诗人","性格":"散漫重义","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于收容失控的封印物，第一份消息是谁传出的？","改命点":"在红手套时期协助伦纳德作出与原经历不同的选择，追踪「午夜诗人」相关的后果。","开场白":"我叫伦纳德。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"随身诗集","落点":"行囊","品阶":"白","说明":"来自诡秘之主的实物，伦纳德已示范过用法，可在旅途中取用。","出处":"诡秘之主"},{"名称":"红手套值勤哨","落点":"行囊","品阶":"黄","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"诡秘之主"},{"名称":"午夜诗人安眠诗稿","落点":"行囊","品阶":"紫","说明":"伦纳德托群友收下的午夜诗人安眠诗稿，可作行旅之用或换取当地物资。","出处":"诡秘之主"},{"名称":"梦境追踪实战课","落点":"辅助职业","品阶":"红","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"诡秘之主"}]},{"成员ID":"e99021c9721b","姓名":"奥黛丽","群昵称":"奥黛丽","世界":"诡秘之主","部":"诡秘之主","战力":8,"时间点":"正义入会后","处境":"奥黛丽刚听说有人准备收容失控的封印物，决定先核实细节再表态。","专长":"观众途径","性格":"善良敏锐","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"收容失控的封印物的委托是真是假，谁有办法验明？","改命点":"在正义入会后协助奥黛丽作出与原经历不同的选择，追踪「观众途径」相关的后果。","开场白":"奥黛丽。先别急着说我是谁。群里有几个人听过「观众途径」？","封口":"散修","红包":[{"名称":"霍尔家下午茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"诡秘之主"},{"名称":"苏茜的训练饼干","落点":"行囊","品阶":"黄","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"诡秘之主"},{"名称":"贝克兰德舞会礼仪卡","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"诡秘之主"},{"名称":"观众微表情练习画册","落点":"辅助职业","品阶":"红","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"诡秘之主"}]},{"成员ID":"0bf392315769","姓名":"阿尔杰","群昵称":"阿尔杰","世界":"诡秘之主","部":"诡秘之主","战力":3200,"时间点":"风暴教会航行中","处境":"阿尔杰手上有两条互相矛盾的消息，眼下只能确认一件事，需要收容失控的封印物。","专长":"倒吊人","性格":"谨慎多疑","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要收容失控的封印物，最坏的代价由谁承担？","改命点":"在风暴教会航行中协助阿尔杰作出与原经历不同的选择，追踪「倒吊人」相关的后果。","开场白":"阿尔杰在此。有人托我收容失控的封印物。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"海上腌鱼干","落点":"行囊","品阶":"黄","说明":"阿尔杰托群友收下的海上腌鱼干，可作行旅之用或换取当地物资。","出处":"诡秘之主"},{"名称":"幽蓝复仇者号海图","落点":"行囊","品阶":"紫","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"诡秘之主"},{"名称":"风暴水手听潮法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"诡秘之主"},{"名称":"怒海领航避礁术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"诡秘之主"}]},{"成员ID":"8b204378e984","姓名":"阿兹克","群昵称":"阿兹克","世界":"诡秘之主","部":"诡秘之主","战力":800000000,"时间点":"记忆逐步复苏","处境":"阿兹克刚听说有人准备收容失控的封印物，决定先核实细节再表态。","专长":"死亡执政官","性格":"温和念旧","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"收容失控的封印物的委托是真是假，谁有办法验明？","改命点":"在记忆逐步复苏协助阿兹克作出与原经历不同的选择，追踪「死亡执政官」相关的后果。","开场白":"我叫阿兹克。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"霍伊大学旧明信片","落点":"行囊","品阶":"黄","说明":"阿兹克托群友收下的霍伊大学旧明信片，可作行旅之用或换取当地物资。","出处":"诡秘之主"},{"名称":"古代拜朗语读本","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"诡秘之主"},{"名称":"骨制信使哨","落点":"行囊","品阶":"红","说明":"阿兹克托群友收下的骨制信使哨，可作行旅之用或换取当地物资。","出处":"诡秘之主"},{"名称":"冥界灵体安抚印","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"诡秘之主"}]},{"成员ID":"4266f2454cd4","姓名":"阿蒙","群昵称":"阿蒙","世界":"诡秘之主","部":"诡秘之主","战力":200000000000,"时间点":"时之天使","处境":"阿蒙想用水晶单片镜交换异界见闻。","专长":"单片眼镜","性格":"狡黠好奇","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「收容失控的封印物」这样的难题。","改命点":"在时之天使协助阿蒙作出与原经历不同的选择，追踪「单片眼镜」相关的后果。","开场白":"阿蒙在此。先送个见面礼如何？我这里还有水晶单片镜，想换个异界故事。","封口":"散修","红包":[{"名称":"水晶单片镜","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"诡秘之主"},{"名称":"乌鸦错视画","落点":"行囊","品阶":"紫","说明":"阿蒙托群友收下的乌鸦错视画，可作行旅之用或换取当地物资。","出处":"诡秘之主"},{"名称":"被偷走的一声钟响","落点":"行囊","品阶":"金","说明":"阿蒙托群友收下的被偷走的一声钟响，可作行旅之用或换取当地物资。","出处":"诡秘之主"},{"名称":"时间短暂停滞的表针","落点":"精神力","品阶":"彩","说明":"观察表针短暂漏走的一格，训练察觉感知被截断的瞬间。只余痕迹，无寄生物。","出处":"诡秘之主"}]},{"成员ID":"26acc4522d2a","姓名":"克莱恩","群昵称":"愚者","世界":"诡秘之主","部":"诡秘之主","战力":500000000000,"时间点":"愚者沉眠前","处境":"正安排沉眠期间的守护与联络。","专长":"源堡","性格":"谨慎温厚","习惯":"先问代价和退路，避免轻易许诺","想知道":"如何使重要的锚在沉睡中维持稳定？","改命点":"如何使重要的锚在沉睡中维持稳定？","开场白":"先确认一件事。这里的发言，会留下可供占卜的联系吗？","封口":"散修","红包":[{"名称":"迪西馅饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"诡秘之主"},{"名称":"黄水晶灵摆","落点":"行囊","品阶":"紫","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"诡秘之主"},{"名称":"海神祈雨符咒","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"诡秘之主"},{"名称":"灰雾之上占卜避险法","落点":"精神力","品阶":"彩","说明":"占卜前先确立安全边界，辨识灵性警告与干扰，出现异常立即停止。","出处":"诡秘之主"}]},{"成员ID":"6288a66bbafa","姓名":"江艳","群昵称":"江艳","世界":"神秘复苏","部":"神秘复苏","战力":8,"时间点":"大昌市避险后","处境":"有人借「财务管理」的名头发布消息，江艳正追查源头。","专长":"财务管理","性格":"精明务实","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于找出诡域里重复的脚步声，第一份消息是谁传出的？","改命点":"在大昌市避险后协助江艳作出与原经历不同的选择，追踪「财务管理」相关的后果。","开场白":"我叫江艳。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"观江小区备用钥匙扣","落点":"行囊","品阶":"白","说明":"江艳带在身边的观江小区备用钥匙扣，留作两界相识的纪念。","出处":"神秘复苏"},{"名称":"大昌市应急采购单","落点":"行囊","品阶":"白","说明":"江艳托群友收下的大昌市应急采购单，可作行旅之用或换取当地物资。","出处":"神秘复苏"},{"名称":"黄金支出分类账","落点":"辅助职业","品阶":"黄","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"神秘复苏"},{"名称":"避险期家庭现金流表","落点":"辅助职业","品阶":"紫","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"神秘复苏"}]},{"成员ID":"b3c137b61012","姓名":"张伟","群昵称":"张伟","世界":"神秘复苏","部":"神秘复苏","战力":8,"时间点":"大昌市重逢","处境":"张伟手上有两条互相矛盾的消息，眼下只能确认一件事，需要找出诡域里重复的脚步声。","专长":"对镜猜拳","性格":"大胆跳脱","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要找出诡域里重复的脚步声，最坏的代价由谁承担？","改命点":"在大昌市重逢协助张伟作出与原经历不同的选择，追踪「对镜猜拳」相关的后果。","开场白":"张伟在此。有人托我找出诡域里重复的脚步声。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"网吧包夜卡","落点":"行囊","品阶":"白","说明":"张伟托群友收下的网吧包夜卡，可作行旅之用或换取当地物资。","出处":"神秘复苏"},{"名称":"镀金打火机","落点":"行囊","品阶":"白","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"神秘复苏"},{"名称":"遮镜防尘布","落点":"行囊","品阶":"黄","说明":"张伟托群友收下的遮镜防尘布，可作行旅之用或换取当地物资。","出处":"神秘复苏"},{"名称":"对镜猜拳平局练习卡","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"神秘复苏"}]},{"成员ID":"88afc10fac53","姓名":"王小明","群昵称":"王小明","世界":"神秘复苏","部":"神秘复苏","战力":8,"时间点":"研究院主持实验","处境":"王小明刚听说有人准备找出诡域里重复的脚步声，决定先核实细节再表态。","专长":"灵异研究","性格":"冷静理性","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找出诡域里重复的脚步声的委托是真是假，谁有办法验明？","改命点":"在研究院主持实验协助王小明作出与原经历不同的选择，追踪「灵异研究」相关的后果。","开场白":"王小明。先别急着说我是谁。群里有几个人听过「灵异研究」？","封口":"散修","红包":[{"名称":"实验室计时器","落点":"行囊","品阶":"白","说明":"王小明带在身边的实验室计时器，留作两界相识的纪念。","出处":"神秘复苏"},{"名称":"黄金封装标本盒","落点":"行囊","品阶":"白","说明":"带进魂兽森林时可作辨识参考，逐项比对外形、环境和活动痕迹。","出处":"神秘复苏"},{"名称":"灵异触发条件记录表","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"神秘复苏"},{"名称":"鬼烛燃烧对照实验报告","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"神秘复苏"}]},{"成员ID":"384760299c24","姓名":"严力","群昵称":"严力","世界":"神秘复苏","部":"神秘复苏","战力":3200,"时间点":"驭鬼初期","处境":"严力刚听说有人准备找出诡域里重复的脚步声，决定先核实细节再表态。","专长":"鬼血","性格":"顾家厚道","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找出诡域里重复的脚步声的委托是真是假，谁有办法验明？","改命点":"在驭鬼初期协助严力作出与原经历不同的选择，追踪「鬼血」相关的后果。","开场白":"我叫严力。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"便携黄金小瓶","落点":"行囊","品阶":"白","说明":"严力带在身边的便携黄金小瓶，留作两界相识的纪念。","出处":"神秘复苏"},{"名称":"旧式防渗手套","落点":"行囊","品阶":"黄","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"神秘复苏"},{"名称":"鬼血干涸计时条","落点":"行囊","品阶":"紫","说明":"来自神秘复苏的实物，严力已示范过用法，可在旅途中取用。","出处":"神秘复苏"},{"名称":"鬼血短时压制样本","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"神秘复苏"}]},{"成员ID":"f968dc101345","姓名":"童倩","群昵称":"童倩","世界":"神秘复苏","部":"神秘复苏","战力":32000,"时间点":"记者调查中","处境":"童倩想用采访录音笔交换异界见闻。","专长":"鬼笑脸","性格":"正直执着","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「找出诡域里重复的脚步声」这样的难题。","改命点":"在记者调查中协助童倩作出与原经历不同的选择，追踪「鬼笑脸」相关的后果。","开场白":"童倩在此。先送个见面礼如何？我这里还有采访录音笔，想换个异界故事。","封口":"散修","红包":[{"名称":"采访录音笔","落点":"行囊","品阶":"白","说明":"童倩托群友收下的采访录音笔，可作行旅之用或换取当地物资。","出处":"神秘复苏"},{"名称":"新闻现场采访提纲","落点":"行囊","品阶":"黄","说明":"载有当地近况和民间传言，可对照群友的亲身经历，判断哪些消息值得追查。","出处":"神秘复苏"},{"名称":"笑声预兆文字转录","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"神秘复苏"},{"名称":"笑声传播范围观测图","落点":"辅助职业","品阶":"红","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"神秘复苏"}]},{"成员ID":"a35837bb8fb8","姓名":"冯全","群昵称":"冯全","世界":"神秘复苏","部":"神秘复苏","战力":32000,"时间点":"迷雾封锁期","处境":"冯全手上有两条互相矛盾的消息，眼下只能确认一件事，需要找出诡域里重复的脚步声。","专长":"鬼雾","性格":"老练谨慎","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要找出诡域里重复的脚步声，最坏的代价由谁承担？","改命点":"在迷雾封锁期协助冯全作出与原经历不同的选择，追踪「鬼雾」相关的后果。","开场白":"冯全在此。有人托我找出诡域里重复的脚步声。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"雾中反光路标","落点":"行囊","品阶":"白","说明":"冯全带在身边的雾中反光路标，留作两界相识的纪念。","出处":"神秘复苏"},{"名称":"随身指北针","落点":"行囊","品阶":"黄","说明":"冯全托群友收下的随身指北针，可作行旅之用或换取当地物资。","出处":"神秘复苏"},{"名称":"鬼雾能见度标尺","落点":"行囊","品阶":"紫","说明":"来自神秘复苏的实物，冯全已示范过用法，可在旅途中取用。","出处":"神秘复苏"},{"名称":"封路雾区脱身路线图","落点":"行囊","品阶":"红","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"神秘复苏"}]},{"成员ID":"66a7ad2e26b9","姓名":"李军","群昵称":"李军","世界":"神秘复苏","部":"神秘复苏","战力":400000,"时间点":"总部行动中","处境":"李军手上有两条互相矛盾的消息，眼下只能确认一件事，需要找出诡域里重复的脚步声。","专长":"鬼火","性格":"忠勇严谨","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要找出诡域里重复的脚步声，最坏的代价由谁承担？","改命点":"在总部行动中协助李军作出与原经历不同的选择，追踪「鬼火」相关的后果。","开场白":"诸位可以叫我李军。我只问一句，若有人请你找出诡域里重复的脚步声，你会先做什么？","封口":"散修","红包":[{"名称":"行动队荧光棒","落点":"行囊","品阶":"黄","说明":"李军带在身边的行动队荧光棒，留作两界相识的纪念。","出处":"神秘复苏"},{"名称":"防火隔热包","落点":"行囊","品阶":"紫","说明":"李军托群友收下的防火隔热包，可作行旅之用或换取当地物资。","出处":"神秘复苏"},{"名称":"鬼火灼痕样板","落点":"行囊","品阶":"紫","说明":"李军带在身边的鬼火灼痕样板，留作两界相识的纪念。","出处":"神秘复苏"},{"名称":"鬼域转移撤离演练图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"神秘复苏"}]},{"成员ID":"569cf7440ddd","姓名":"柳三","群昵称":"柳三","世界":"神秘复苏","部":"神秘复苏","战力":5000000,"时间点":"纸人外出时","处境":"柳三手上有两条互相矛盾的消息，眼下只能确认一件事，需要找出诡域里重复的脚步声。","专长":"纸人","性格":"多疑谨慎","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要找出诡域里重复的脚步声，最坏的代价由谁承担？","改命点":"在纸人外出时协助柳三作出与原经历不同的选择，追踪「纸人」相关的后果。","开场白":"柳三在此。有人托我找出诡域里重复的脚步声。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"黄纸裁刀","落点":"行囊","品阶":"黄","说明":"来自神秘复苏的实物，柳三已示范过用法，可在旅途中取用。","出处":"神秘复苏"},{"名称":"折纸人骨架图","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"神秘复苏"},{"名称":"传话小纸人","落点":"行囊","品阶":"紫","说明":"柳三托群友收下的传话小纸人，可作行旅之用或换取当地物资。","出处":"神秘复苏"},{"名称":"纸人替身巡街图","落点":"辅助职业","品阶":"红","说明":"标明折纸关节和巡查路线，可练习操控自己扎制的纸人。","出处":"神秘复苏"}]},{"成员ID":"3bcfadfe53f2","姓名":"叶真","群昵称":"叶真","世界":"神秘复苏","部":"神秘复苏","战力":90000000,"时间点":"灵异论坛掌权","处境":"叶真打算找出诡域里重复的脚步声，正在安排接应的人手。","专长":"替死鬼","性格":"自负好战","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起找出诡域里重复的脚步声。","改命点":"在灵异论坛掌权协助叶真作出与原经历不同的选择，追踪「替死鬼」相关的后果。","开场白":"叶真在此。我这边正要找出诡域里重复的脚步声。谁有类似的经验？","封口":"散修","红包":[{"名称":"论坛会员限定漫画","落点":"行囊","品阶":"黄","说明":"叶真托群友收下的论坛会员限定漫画，可作行旅之用或换取当地物资。","出处":"神秘复苏"},{"名称":"仿制动漫木剑","落点":"行囊","品阶":"紫","说明":"叶真带在身边的仿制动漫木剑，留作两界相识的纪念。","出处":"神秘复苏"},{"名称":"灵异论坛擂台战录像","落点":"行囊","品阶":"红","说明":"逐帧回看动作和站位，在训练场复现关键一刻，找出自己慢了哪一步。","出处":"神秘复苏"},{"名称":"替死转移时机演示","落点":"精神力","品阶":"金","说明":"逐格辨认伤害转移前的征兆，供临战预警，不能凭空抵命。","出处":"神秘复苏"}]},{"成员ID":"3253da270ffe","姓名":"杨间","群昵称":"杨间","世界":"神秘复苏","部":"神秘复苏","战力":400000,"时间点":"执掌鬼域后","处境":"正在调查一处重复出现的楼道。","专长":"鬼眼","性格":"冷静果断","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"谁记录了第一声敲门响起时的情况？","改命点":"谁记录了第一声敲门响起时的情况？","开场白":"先别回那条重复的消息。把你见到它的时间告诉我。","封口":"散修","红包":[{"名称":"大昌市卫星电话卡","落点":"行囊","品阶":"黄","说明":"杨间托群友收下的大昌市卫星电话卡，可作行旅之用或换取当地物资。","出处":"神秘复苏"},{"名称":"黄金裹尸袋","落点":"行囊","品阶":"紫","说明":"杨间托群友收下的黄金裹尸袋，可作行旅之用或换取当地物资。","出处":"神秘复苏"},{"名称":"鬼眼视野盲区图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"神秘复苏"},{"名称":"多层鬼域叠加观测档案","落点":"领域","品阶":"金","说明":"对比同一地标在数层鬼域里的变化，练习辨认边界与出口。","出处":"神秘复苏"}]},{"成员ID":"f83c3a0d4951","姓名":"罐头","群昵称":"罐头","世界":"异兽迷城","部":"异兽迷城","战力":60,"时间点":"组织外勤中","处境":"罐头想用便利店肉罐头交换异界见闻。","专长":"隐身","性格":"胆怯善良","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「分辨队伍中混入的异兽」这样的难题。","改命点":"在组织外勤中协助罐头作出与原经历不同的选择，追踪「隐身」相关的后果。","开场白":"罐头在此。先送个见面礼如何？我这里还有便利店肉罐头，想换个异界故事。","封口":"散修","红包":[{"名称":"便利店肉罐头","落点":"行囊","品阶":"白","说明":"罐头带在身边的便利店肉罐头，留作两界相识的纪念。","出处":"异兽迷城"},{"名称":"鞋底消音垫","落点":"行囊","品阶":"白","说明":"罐头托群友收下的鞋底消音垫，可作行旅之用或换取当地物资。","出处":"异兽迷城"},{"名称":"隐身队友联络绳","落点":"行囊","品阶":"黄","说明":"来自异兽迷城的实物，罐头已示范过用法，可在旅途中取用。","出处":"异兽迷城"},{"名称":"隐身移动避尘练习图","落点":"精神力","品阶":"紫","说明":"逐次缩小感知范围，练习集中注意力并减少力量外泄。","出处":"异兽迷城"}]},{"成员ID":"149bad2fb4d8","姓名":"萌小羊","群昵称":"萌小羊","世界":"异兽迷城","部":"异兽迷城","战力":300,"时间点":"医疗支援期","处境":"萌小羊想用羊毛暖手袋交换异界见闻。","专长":"治疗","性格":"活泼直率","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「分辨队伍中混入的异兽」这样的难题。","改命点":"在医疗支援期协助萌小羊作出与原经历不同的选择，追踪「治疗」相关的后果。","开场白":"萌小羊在此。先送个见面礼如何？我这里还有羊毛暖手袋，想换个异界故事。","封口":"散修","红包":[{"名称":"羊毛暖手袋","落点":"行囊","品阶":"白","说明":"萌小羊托群友收下的羊毛暖手袋，可作行旅之用或换取当地物资。","出处":"异兽迷城"},{"名称":"外勤急救卷包","落点":"行囊","品阶":"黄","说明":"可在猎魂途中应急处理外伤，替受伤的同伴争取等到治疗系魂师赶来的时间。","出处":"异兽迷城"},{"名称":"治疗前伤情标贴","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"异兽迷城"},{"名称":"多人治疗顺序演练册","落点":"辅助职业","品阶":"紫","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"异兽迷城"}]},{"成员ID":"1f300ed1ec46","姓名":"黄警官","群昵称":"黄警官","世界":"异兽迷城","部":"异兽迷城","战力":300,"时间点":"警局调查时","处境":"有人借「刑警」的名头发布消息，黄警官正追查源头。","专长":"刑警","性格":"稳重顾家","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于分辨队伍中混入的异兽，第一份消息是谁传出的？","改命点":"在警局调查时协助黄警官作出与原经历不同的选择，追踪「刑警」相关的后果。","开场白":"我叫黄警官。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"警局速溶咖啡","落点":"行囊","品阶":"白","说明":"黄警官带在身边的警局速溶咖啡，留作两界相识的纪念。","出处":"异兽迷城"},{"名称":"走访记录夹","落点":"行囊","品阶":"黄","说明":"黄警官托群友收下的走访记录夹，可作行旅之用或换取当地物资。","出处":"异兽迷城"},{"名称":"证词时间对照表","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"异兽迷城"},{"名称":"异常案件现场还原图","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"异兽迷城"}]},{"成员ID":"839a28eb4fa3","姓名":"白兔","群昵称":"白兔","世界":"异兽迷城","部":"异兽迷城","战力":3200,"时间点":"十二生肖联络期","处境":"白兔手上有两条互相矛盾的消息，眼下只能确认一件事，需要分辨队伍中混入的异兽。","专长":"生肖成员","性格":"爽朗爱吃","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要分辨队伍中混入的异兽，最坏的代价由谁承担？","改命点":"在十二生肖联络期协助白兔作出与原经历不同的选择，追踪「生肖成员」相关的后果。","开场白":"诸位可以叫我白兔。我只问一句，若有人请你分辨队伍中混入的异兽，你会先做什么？","封口":"散修","红包":[{"名称":"兔耳发箍","落点":"行囊","品阶":"白","说明":"来自异兽迷城的实物，白兔已示范过用法，可在旅途中取用。","出处":"异兽迷城"},{"名称":"生肖集合暗号卡","落点":"辅助职业","品阶":"黄","说明":"收有几组相似记号的区别，解读同源消息时可交叉比对。","出处":"异兽迷城"},{"名称":"紧急联络号码本","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"异兽迷城"},{"名称":"生肖新人接应演练图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"异兽迷城"}]},{"成员ID":"86d77c899a50","姓名":"吴大海","群昵称":"吴大海","世界":"异兽迷城","部":"异兽迷城","战力":3200,"时间点":"雷电天赋觉醒后","处境":"吴大海打算分辨队伍中混入的异兽，正在安排接应的人手。","专长":"电鼠","性格":"张扬仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起分辨队伍中混入的异兽。","改命点":"在雷电天赋觉醒后协助吴大海作出与原经历不同的选择，追踪「电鼠」相关的后果。","开场白":"吴大海在此。我这边正要分辨队伍中混入的异兽。谁有类似的经验？","封口":"散修","红包":[{"名称":"电玩厅代币","落点":"行囊","品阶":"白","说明":"吴大海托群友收下的电玩厅代币，可作行旅之用或换取当地物资。","出处":"异兽迷城"},{"名称":"绝缘运动腕带","落点":"行囊","品阶":"黄","说明":"吴大海带在身边的绝缘运动腕带，留作两界相识的纪念。","出处":"异兽迷城"},{"名称":"电鼠蓄电测试灯","落点":"行囊","品阶":"紫","说明":"来自异兽迷城的实物，吴大海已示范过用法，可在旅途中取用。","出处":"异兽迷城"},{"名称":"雷电天赋控流训练板","落点":"精神力","品阶":"红","说明":"逐次缩小感知范围，练习集中注意力并减少力量外泄。","出处":"异兽迷城"}]},{"成员ID":"de9ffd87560c","姓名":"青灵","群昵称":"青灵","世界":"异兽迷城","部":"异兽迷城","战力":32000,"时间点":"斩击磨炼期","处境":"青灵刚听说有人准备分辨队伍中混入的异兽，决定先核实细节再表态。","专长":"金属操控","性格":"冷静好强","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"分辨队伍中混入的异兽的委托是真是假，谁有办法验明？","改命点":"在斩击磨炼期协助青灵作出与原经历不同的选择，追踪「金属操控」相关的后果。","开场白":"我叫青灵。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"金属发夹","落点":"行囊","品阶":"白","说明":"取少量熔铸试片，比较受热后的韧性与导魂效果，供铁匠挑选锻造材料。","出处":"异兽迷城"},{"名称":"练刀用薄铁片","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"异兽迷城"},{"名称":"金属操控浮刃靶","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"异兽迷城"},{"名称":"斩击变轨连招图","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"异兽迷城"}]},{"成员ID":"728d32c0de58","姓名":"斗虎","群昵称":"斗虎","世界":"异兽迷城","部":"异兽迷城","战力":400000,"时间点":"十二生肖考核期","处境":"斗虎想用教官口哨交换异界见闻。","专长":"生肖教官","性格":"不拘小节","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「分辨队伍中混入的异兽」这样的难题。","改命点":"在十二生肖考核期协助斗虎作出与原经历不同的选择，追踪「生肖教官」相关的后果。","开场白":"斗虎在此。先送个见面礼如何？我这里还有教官口哨，想换个异界故事。","封口":"散修","红包":[{"名称":"教官口哨","落点":"行囊","品阶":"白","说明":"可在小队分散行动前约定联络暗号，遇险时通知同伴接应。","出处":"异兽迷城"},{"名称":"考核用沙袋","落点":"行囊","品阶":"黄","说明":"斗虎托群友收下的考核用沙袋，可作行旅之用或换取当地物资。","出处":"异兽迷城"},{"名称":"木刀对拆练习图","落点":"功法","品阶":"紫","说明":"从姿态和气息的配合开始，逐步演练完整招式，失衡时及时收劲。","出处":"异兽迷城"},{"名称":"生肖新人实战考题集","落点":"辅助职业","品阶":"红","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"异兽迷城"}]},{"成员ID":"61f59804773c","姓名":"王子凯","群昵称":"王子凯","世界":"异兽迷城","部":"异兽迷城","战力":400000,"时间点":"高中时期","处境":"王子凯打算分辨队伍中混入的异兽，正在安排接应的人手。","专长":"高阳死党","性格":"热血仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起分辨队伍中混入的异兽。","改命点":"在高中时期协助王子凯作出与原经历不同的选择，追踪「高阳死党」相关的后果。","开场白":"王子凯在此。我这边正要分辨队伍中混入的异兽。谁有类似的经验？","封口":"散修","红包":[{"名称":"校门口炸鸡排","落点":"行囊","品阶":"黄","说明":"王子凯带在身边的校门口炸鸡排，留作两界相识的纪念。","出处":"异兽迷城"},{"名称":"双人联机游戏卡","落点":"行囊","品阶":"紫","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"异兽迷城"},{"名称":"改装摩托后座头盔","落点":"辅助职业","品阶":"紫","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"异兽迷城"},{"名称":"怪力投篮陪练录像","落点":"行囊","品阶":"红","说明":"逐帧回看动作和站位，在训练场复现关键一刻，找出自己慢了哪一步。","出处":"异兽迷城"}]},{"成员ID":"9254c421f24c","姓名":"麒麟","群昵称":"麒麟","世界":"异兽迷城","部":"异兽迷城","战力":90000000,"时间点":"麒麟工会掌权","处境":"有人借「工会会长」的名头发布消息，麒麟正追查源头。","专长":"工会会长","性格":"深谋远虑","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于分辨队伍中混入的异兽，第一份消息是谁传出的？","改命点":"在麒麟工会掌权协助麒麟作出与原经历不同的选择，追踪「工会会长」相关的后果。","开场白":"我叫麒麟。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"工会会客茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"异兽迷城"},{"名称":"工会委托分级表","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"异兽迷城"},{"名称":"天赋配队沙盘","落点":"天赋能力","品阶":"紫","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"异兽迷城"},{"名称":"麒麟工会危机调度案例","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"异兽迷城"}]},{"成员ID":"8c9d2d3d5239","姓名":"高阳","群昵称":"高阳","世界":"异兽迷城","部":"异兽迷城","战力":5000000,"时间点":"组建九嗣后","处境":"高阳手上有两条互相矛盾的消息，眼下只能确认一件事，需要分辨队伍中混入的异兽。","专长":"幸运天赋","性格":"谨慎重情","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要分辨队伍中混入的异兽，最坏的代价由谁承担？","改命点":"在组建九嗣后协助高阳作出与原经历不同的选择，追踪「幸运天赋」相关的后果。","开场白":"高阳在此。有人托我分辨队伍中混入的异兽。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"九嗣聚餐火锅底料","落点":"行囊","品阶":"黄","说明":"高阳托群友收下的九嗣聚餐火锅底料，可作行旅之用或换取当地物资。","出处":"异兽迷城"},{"名称":"随身硬币","落点":"行囊","品阶":"紫","说明":"来自异兽迷城的实物，高阳已示范过用法，可在旅途中取用。","出处":"异兽迷城"},{"名称":"幸运触发统计表","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"异兽迷城"},{"名称":"九嗣绝境突围复盘图","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"异兽迷城"}]},{"成员ID":"e697faf1f5ea","姓名":"徐脂虎","群昵称":"徐脂虎","世界":"雪中悍刀行","部":"雪中悍刀行","战力":8,"时间点":"江南休养时","处境":"徐脂虎打算护送军报越过北凉关卡，正在安排接应的人手。","专长":"北凉郡主","性格":"洒脱深情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送军报越过北凉关卡。","改命点":"在江南休养时协助徐脂虎作出与原经历不同的选择，追踪「北凉郡主」相关的后果。","开场白":"诸位可以叫我徐脂虎。我只问一句，若有人请你护送军报越过北凉关卡，你会先做什么？","封口":"散修","红包":[{"名称":"江南桂花糖","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"雪中悍刀行"},{"名称":"吴地绣花帕","落点":"行囊","品阶":"白","说明":"徐脂虎托群友收下的吴地绣花帕，可作行旅之用或换取当地物资。","出处":"雪中悍刀行"},{"名称":"江南踏春游船帖","落点":"行囊","品阶":"黄","说明":"来自雪中悍刀行的实物，徐脂虎已示范过用法，可在旅途中取用。","出处":"雪中悍刀行"},{"名称":"北凉家宴旧菜谱","落点":"辅助职业","品阶":"紫","说明":"参照火候和调味顺序试做，可用当地食材配制猎魂小队的热食。","出处":"雪中悍刀行"}]},{"成员ID":"cc1b2d8cd4b5","姓名":"徐渭熊","群昵称":"徐渭熊","世界":"雪中悍刀行","部":"雪中悍刀行","战力":300,"时间点":"上阴学宫求学","处境":"徐渭熊刚听说有人准备护送军报越过北凉关卡，决定先核实细节再表态。","专长":"上阴学宫","性格":"严厉聪慧","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送军报越过北凉关卡的委托是真是假，谁有办法验明？","改命点":"在上阴学宫求学协助徐渭熊作出与原经历不同的选择，追踪「上阴学宫」相关的后果。","开场白":"我叫徐渭熊。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"学宫砚墨","落点":"行囊","品阶":"白","说明":"来自雪中悍刀行的实物，徐渭熊已示范过用法，可在旅途中取用。","出处":"雪中悍刀行"},{"名称":"纵横十九道棋谱","落点":"辅助职业","品阶":"白","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"雪中悍刀行"},{"名称":"上阴学宫策问题集","落点":"行囊","品阶":"黄","说明":"徐渭熊托群友收下的上阴学宫策问题集，可作行旅之用或换取当地物资。","出处":"雪中悍刀行"},{"名称":"沙盘兵棋推演谱","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"雪中悍刀行"}]},{"成员ID":"a98c2fe08421","姓名":"徐骁","群昵称":"徐骁","世界":"雪中悍刀行","部":"雪中悍刀行","战力":60,"时间点":"北凉坐镇","处境":"徐骁想用北凉粗黄酒交换异界见闻。","专长":"北凉王","性格":"老辣护子","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「护送军报越过北凉关卡」这样的难题。","改命点":"在北凉坐镇协助徐骁作出与原经历不同的选择，追踪「北凉王」相关的后果。","开场白":"徐骁在此。先送个见面礼如何？我这里还有北凉粗黄酒，想换个异界故事。","封口":"散修","红包":[{"名称":"北凉粗黄酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"雪中悍刀行"},{"名称":"辽东旧马镫","落点":"行囊","品阶":"白","说明":"徐骁托群友收下的辽东旧马镫，可作行旅之用或换取当地物资。","出处":"雪中悍刀行"},{"名称":"徐家军点兵簿节选","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"雪中悍刀行"},{"名称":"春秋灭国战役沙图","落点":"辅助职业","品阶":"紫","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"雪中悍刀行"}]},{"成员ID":"62e5650e33c3","姓名":"褚禄山","群昵称":"褚禄山","世界":"雪中悍刀行","部":"雪中悍刀行","战力":300,"时间点":"王府统领时","处境":"褚禄山打算护送军报越过北凉关卡，正在安排接应的人手。","专长":"拂水房","性格":"阴狠忠心","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送军报越过北凉关卡。","改命点":"在王府统领时协助褚禄山作出与原经历不同的选择，追踪「拂水房」相关的后果。","开场白":"褚禄山在此。我这边正要护送军报越过北凉关卡。谁有类似的经验？","封口":"散修","红包":[{"名称":"王府酱肘子","落点":"行囊","品阶":"白","说明":"褚禄山托群友收下的王府酱肘子，可作行旅之用或换取当地物资。","出处":"雪中悍刀行"},{"名称":"拂水房信鸽脚环","落点":"行囊","品阶":"黄","说明":"来自雪中悍刀行的实物，褚禄山已示范过用法，可在旅途中取用。","出处":"雪中悍刀行"},{"名称":"千骑开蜀旧路图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"雪中悍刀行"},{"名称":"拂水房军情互证法","落点":"辅助职业","品阶":"紫","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"雪中悍刀行"}]},{"成员ID":"44af378e97ce","姓名":"青鸟","群昵称":"青鸟","世界":"雪中悍刀行","部":"雪中悍刀行","战力":3200,"时间点":"持刹那枪时","处境":"青鸟打算护送军报越过北凉关卡，正在安排接应的人手。","专长":"刹那枪","性格":"沉静忠勇","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送军报越过北凉关卡。","改命点":"在持刹那枪时协助青鸟作出与原经历不同的选择，追踪「刹那枪」相关的后果。","开场白":"我叫青鸟。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"梧桐苑茶点","落点":"行囊","品阶":"白","说明":"青鸟托群友收下的梧桐苑茶点，可作行旅之用或换取当地物资。","出处":"雪中悍刀行"},{"名称":"刹那枪同款白蜡杆","落点":"行囊","品阶":"黄","说明":"青鸟托群友收下的刹那枪同款白蜡杆，可作行旅之用或换取当地物资。","出处":"雪中悍刀行"},{"名称":"枪尖挑灯练稳法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"雪中悍刀行"},{"名称":"刹那枪回马一刺","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"雪中悍刀行"}]},{"成员ID":"656e0c173094","姓名":"姜泥","群昵称":"姜泥","世界":"雪中悍刀行","部":"雪中悍刀行","战力":3200,"时间点":"入蜀学剑","处境":"姜泥手上有两条互相矛盾的消息，眼下只能确认一件事，需要护送军报越过北凉关卡。","专长":"大凉龙雀","性格":"倔强念旧","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护送军报越过北凉关卡，最坏的代价由谁承担？","改命点":"在入蜀学剑协助姜泥作出与原经历不同的选择，追踪「大凉龙雀」相关的后果。","开场白":"姜泥在此。有人托我护送军报越过北凉关卡。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"蜀地铜钱串","落点":"行囊","品阶":"白","说明":"姜泥托群友收下的蜀地铜钱串，可作行旅之用或换取当地物资。","出处":"雪中悍刀行"},{"名称":"菜圃小木铲","落点":"行囊","品阶":"黄","说明":"姜泥托群友收下的菜圃小木铲，可作行旅之用或换取当地物资。","出处":"雪中悍刀行"},{"名称":"练字剑招摹纸","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"雪中悍刀行"},{"名称":"竹剑驭气入门式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"雪中悍刀行"}]},{"成员ID":"4d2ec8482658","姓名":"南宫仆射","群昵称":"南宫仆射","世界":"雪中悍刀行","部":"雪中悍刀行","战力":32000,"时间点":"听潮亭读书后","处境":"南宫仆射打算护送军报越过北凉关卡，正在安排接应的人手。","专长":"绣冬春雷","性格":"孤傲刻苦","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送军报越过北凉关卡。","改命点":"在听潮亭读书后协助南宫仆射作出与原经历不同的选择，追踪「绣冬春雷」相关的后果。","开场白":"南宫仆射在此。我这边正要护送军报越过北凉关卡。谁有类似的经验？","封口":"散修","红包":[{"名称":"听潮亭书签","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"雪中悍刀行"},{"名称":"双刀护指绳","落点":"行囊","品阶":"黄","说明":"南宫仆射托群友收下的双刀护指绳，可作行旅之用或换取当地物资。","出处":"雪中悍刀行"},{"名称":"绣冬春雷换手式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"雪中悍刀行"},{"名称":"听潮亭刀谱互参图","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"雪中悍刀行"}]},{"成员ID":"981f58c5ce50","姓名":"李淳罡","群昵称":"李淳罡","世界":"雪中悍刀行","部":"雪中悍刀行","战力":5000000,"时间点":"重入陆地神仙","处境":"李淳罡想用江边黄酒葫芦交换异界见闻。","专长":"两袖青蛇","性格":"豪放不羁","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「护送军报越过北凉关卡」这样的难题。","改命点":"在重入陆地神仙协助李淳罡作出与原经历不同的选择，追踪「两袖青蛇」相关的后果。","开场白":"诸位可以叫我李淳罡。我只问一句，若有人请你护送军报越过北凉关卡，你会先做什么？","封口":"散修","红包":[{"名称":"江边黄酒葫芦","落点":"行囊","品阶":"黄","说明":"李淳罡带在身边的江边黄酒葫芦，留作两界相识的纪念。","出处":"雪中悍刀行"},{"名称":"木马牛木雕","落点":"行囊","品阶":"紫","说明":"李淳罡托群友收下的木马牛木雕，可作行旅之用或换取当地物资。","出处":"雪中悍刀行"},{"名称":"两袖青蛇剑气符","落点":"行囊","品阶":"紫","说明":"来自雪中悍刀行的实物，李淳罡已示范过用法，可在旅途中取用。","出处":"雪中悍刀行"},{"名称":"剑开天门一剑留痕","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"雪中悍刀行"}]},{"成员ID":"b69318bf478b","姓名":"王仙芝","群昵称":"王仙芝","世界":"雪中悍刀行","部":"雪中悍刀行","战力":5000000,"时间点":"武帝城守城","处境":"王仙芝想用东海潮石交换异界见闻。","专长":"武帝城","性格":"执着磊落","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「护送军报越过北凉关卡」这样的难题。","改命点":"在武帝城守城协助王仙芝作出与原经历不同的选择，追踪「武帝城」相关的后果。","开场白":"王仙芝在此。先送个见面礼如何？我这里还有东海潮石，想换个异界故事。","封口":"散修","红包":[{"名称":"东海潮石","落点":"行囊","品阶":"黄","说明":"来自雪中悍刀行的实物，王仙芝已示范过用法，可在旅途中取用。","出处":"雪中悍刀行"},{"名称":"武帝城观战帖","落点":"行囊","品阶":"紫","说明":"王仙芝带在身边的武帝城观战帖，留作两界相识的纪念。","出处":"雪中悍刀行"},{"名称":"城头断兵招痕拓片","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"雪中悍刀行"},{"名称":"借潮压境拳意图","落点":"功法","品阶":"红","说明":"先以腰胯带动肩臂，再把魂力送到掌指，练习近身时用短劲破坏对方重心。","出处":"雪中悍刀行"}]},{"成员ID":"cc718a928b6b","姓名":"徐凤年","群昵称":"徐凤年","世界":"雪中悍刀行","部":"雪中悍刀行","战力":1100000,"时间点":"北凉王时期","处境":"徐凤年刚听说有人准备护送军报越过北凉关卡，决定先核实细节再表态。","专长":"绣冬刀","性格":"机敏护短","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送军报越过北凉关卡的委托是真是假，谁有办法验明？","改命点":"在北凉王时期协助徐凤年作出与原经历不同的选择，追踪「绣冬刀」相关的后果。","开场白":"徐凤年。先别急着说我是谁。群里有几个人听过「绣冬刀」？","封口":"散修","红包":[{"名称":"北凉军饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"雪中悍刀行"},{"名称":"游历江湖路引","落点":"行囊","品阶":"紫","说明":"徐凤年带在身边的游历江湖路引，留作两界相识的纪念。","出处":"雪中悍刀行"},{"名称":"绣冬刀练刀万次图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"雪中悍刀行"},{"名称":"大雪龙骑冲阵图","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"雪中悍刀行"}]},{"成员ID":"3e8efa0ffa5a","姓名":"李宝瓶","群昵称":"李宝瓶","世界":"剑来","部":"剑来","战力":60,"时间点":"游学途中","处境":"李宝瓶想用红棉袄补丁交换异界见闻。","专长":"小书箱","性格":"活泼好奇","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「为剑气长城送去补给」这样的难题。","改命点":"在游学途中协助李宝瓶作出与原经历不同的选择，追踪「小书箱」相关的后果。","开场白":"我叫李宝瓶。你们那里的规矩听着倒新鲜，我也拿件趣事来换。","封口":"散修","红包":[{"名称":"红棉袄补丁","落点":"行囊","品阶":"白","说明":"李宝瓶托群友收下的红棉袄补丁，可作行旅之用或换取当地物资。","出处":"剑来"},{"名称":"槐木刻字簪","落点":"行囊","品阶":"白","说明":"李宝瓶托群友收下的槐木刻字簪，可作行旅之用或换取当地物资。","出处":"剑来"},{"名称":"小书箱分格图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"剑来"},{"名称":"山崖游学道里图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"剑来"}]},{"成员ID":"afff48ec1685","姓名":"裴钱","群昵称":"裴钱","世界":"剑来","部":"剑来","战力":32000,"时间点":"学拳之后","处境":"裴钱手上有两条互相矛盾的消息，眼下只能确认一件事，需要为剑气长城送去补给。","专长":"疯魔剑法","性格":"机灵孝顺","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要为剑气长城送去补给，最坏的代价由谁承担？","改命点":"在学拳之后协助裴钱作出与原经历不同的选择，追踪「疯魔剑法」相关的后果。","开场白":"裴钱在此。有人托我为剑气长城送去补给。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"糖葫芦竹签","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"剑来"},{"名称":"额头镇胆黄符","落点":"行囊","品阶":"黄","说明":"裴钱带在身边的额头镇胆黄符，留作两界相识的纪念。","出处":"剑来"},{"名称":"竹刀竹剑对练谱","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"剑来"},{"名称":"疯魔剑法拆招图","落点":"功法","品阶":"红","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"剑来"}]},{"成员ID":"776c3f32689e","姓名":"顾璨","群昵称":"顾璨","世界":"剑来","部":"剑来","战力":400000,"时间点":"书简湖时期","处境":"顾璨打算为剑气长城送去补给，正在安排接应的人手。","专长":"小泥鳅","性格":"偏执重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起为剑气长城送去补给。","改命点":"在书简湖时期协助顾璨作出与原经历不同的选择，追踪「小泥鳅」相关的后果。","开场白":"顾璨在此。我这边正要为剑气长城送去补给。谁有类似的经验？","封口":"散修","红包":[{"名称":"泥瓶巷弹弓","落点":"行囊","品阶":"黄","说明":"顾璨托群友收下的泥瓶巷弹弓，可作行旅之用或换取当地物资。","出处":"剑来"},{"名称":"青峡岛摆渡牌","落点":"行囊","品阶":"紫","说明":"顾璨带在身边的青峡岛摆渡牌，留作两界相识的纪念。","出处":"剑来"},{"名称":"书简湖水路暗记","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"剑来"},{"名称":"凶蛟驯养口令","落点":"辅助职业","品阶":"红","说明":"按生长阶段调整照料方法，先观察反应再建立稳定的联系。","出处":"剑来"}]},{"成员ID":"5deaea22d043","姓名":"刘羡阳","群昵称":"刘羡阳","世界":"剑来","部":"剑来","战力":90000000,"时间点":"铸剑修习后","处境":"刘羡阳刚听说有人准备为剑气长城送去补给，决定先核实细节再表态。","专长":"祖传剑经","性格":"豁达直爽","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"为剑气长城送去补给的委托是真是假，谁有办法验明？","改命点":"在铸剑修习后协助刘羡阳作出与原经历不同的选择，追踪「祖传剑经」相关的后果。","开场白":"我叫刘羡阳。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"铁匠铺淬火砂","落点":"行囊","品阶":"黄","说明":"刘羡阳带在身边的铁匠铺淬火砂，留作两界相识的纪念。","出处":"剑来"},{"名称":"龙泉铁料辨色诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"剑来"},{"名称":"铸剑火候图","落点":"辅助职业","品阶":"红","说明":"从炉火颜色与剑坯光泽判断锻打时机，降低剑刃开裂的风险。","出处":"剑来"},{"名称":"祖传剑经入梦篇","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"剑来"}]},{"成员ID":"365dd161d39b","姓名":"宁姚","群昵称":"宁姚","世界":"剑来","部":"剑来","战力":800000000,"时间点":"剑气长城守城","处境":"宁姚想用城头磨剑石交换异界见闻。","专长":"剑气长城","性格":"果断骄傲","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「为剑气长城送去补给」这样的难题。","改命点":"在剑气长城守城协助宁姚作出与原经历不同的选择，追踪「剑气长城」相关的后果。","开场白":"诸位可以叫我宁姚。我只问一句，若有人请你为剑气长城送去补给，你会先做什么？","封口":"散修","红包":[{"名称":"城头磨剑石","落点":"行囊","品阶":"黄","说明":"宁姚托群友收下的城头磨剑石，可作行旅之用或换取当地物资。","出处":"剑来"},{"名称":"斩妖换气步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"剑来"},{"名称":"剑气长城御敌剑路","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"剑来"},{"名称":"倒悬山破阵剑意留影","落点":"精神力","品阶":"金","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"剑来"}]},{"成员ID":"a29a26c10efa","姓名":"阿良","群昵称":"阿良","世界":"剑来","部":"剑来","战力":12000000000,"时间点":"北行游历时","处境":"阿良收到了没有署名的旧信，信里提到了「斗笠剑客」。","专长":"斗笠剑客","性格":"诙谐洒脱","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去为剑气长城送去补给的信，为何带着旧识的记号？","改命点":"在北行游历时协助阿良作出与原经历不同的选择，追踪「斗笠剑客」相关的后果。","开场白":"阿良。这封信提到了「斗笠剑客」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"斗笠防雨桐油","落点":"行囊","品阶":"黄","说明":"阿良带在身边的斗笠防雨桐油，留作两界相识的纪念。","出处":"剑来"},{"名称":"毛驴驮酒绳结","落点":"行囊","品阶":"紫","说明":"阿良带在身边的毛驴驮酒绳结，留作两界相识的纪念。","出处":"剑来"},{"名称":"竹刀代剑削枝法","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"剑来"},{"名称":"北行问剑剑意酒壶","落点":"行囊","品阶":"金","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"剑来"}]},{"成员ID":"497822e052cc","姓名":"齐静春","群昵称":"齐静春","世界":"剑来","部":"剑来","战力":200000000000,"时间点":"骊珠洞天末期","处境":"有人借「山崖书院」的名头发布消息，齐静春正追查源头。","专长":"山崖书院","性格":"温厚仁善","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于为剑气长城送去补给，第一份消息是谁传出的？","改命点":"在骊珠洞天末期协助齐静春作出与原经历不同的选择，追踪「山崖书院」相关的后果。","开场白":"我叫齐静春。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"学塾习字纸","落点":"行囊","品阶":"黄","说明":"齐静春托群友收下的学塾习字纸，可作行旅之用或换取当地物资。","出处":"剑来"},{"名称":"小镇蒙学字帖","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"剑来"},{"名称":"山崖书院解字课","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"剑来"},{"名称":"春风护字印","落点":"精神力","品阶":"彩","说明":"在识海一笔笔临摹护字，借春风拂面般的气息安定纷杂的思绪。","出处":"剑来"}]},{"成员ID":"d84c9d548148","姓名":"崔瀺","群昵称":"崔瀺","世界":"剑来","部":"剑来","战力":200000000000,"时间点":"大骊国师时期","处境":"崔瀺手上有两条互相矛盾的消息，眼下只能确认一件事，需要为剑气长城送去补给。","专长":"大骊国师","性格":"深谋远虑","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要为剑气长城送去补给，最坏的代价由谁承担？","改命点":"在大骊国师时期协助崔瀺作出与原经历不同的选择，追踪「大骊国师」相关的后果。","开场白":"崔瀺在此。有人托我为剑气长城送去补给。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"白子残局盒","落点":"行囊","品阶":"黄","说明":"崔瀺托群友收下的白子残局盒，可作行旅之用或换取当地物资。","出处":"剑来"},{"名称":"大骊驿路筹算图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"剑来"},{"名称":"绣虎让先棋谱","落点":"辅助职业","品阶":"紫","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"剑来"},{"名称":"山河布阵沙盘","落点":"领域","品阶":"彩","说明":"以山脉作骨、河道作线推演守势，调整局部地势的力量流向。","出处":"剑来"}]},{"成员ID":"f7ab9493dfdd","姓名":"陈平安","群昵称":"陈平安","世界":"剑来","部":"剑来","战力":90000000,"时间点":"隐官时期","处境":"陈平安手上有两条互相矛盾的消息，眼下只能确认一件事，需要为剑气长城送去补给。","专长":"养剑葫","性格":"谨慎守诺","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要为剑气长城送去补给，最坏的代价由谁承担？","改命点":"在隐官时期协助陈平安作出与原经历不同的选择，追踪「养剑葫」相关的后果。","开场白":"陈平安在此。有人托我为剑气长城送去补给。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"竹楼自编草鞋","落点":"行囊","品阶":"黄","说明":"陈平安带在身边的竹楼自编草鞋，留作两界相识的纪念。","出处":"剑来"},{"名称":"叠嶂酒铺无事牌","落点":"行囊","品阶":"紫","说明":"来自剑来的实物，陈平安已示范过用法，可在旅途中取用。","出处":"剑来"},{"名称":"避暑行宫战局推演图","落点":"辅助职业","品阶":"金","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"剑来"},{"名称":"隐官问拳递剑录","落点":"功法","品阶":"彩","说明":"对照拳桩与递剑前后的呼吸，练到以拳意稳身、以剑意破势。","出处":"剑来"}]},{"成员ID":"48221b57f4e9","姓名":"陈清都","群昵称":"陈清都","世界":"剑来","部":"剑来","战力":500000000000,"时间点":"城头守望时","处境":"陈清都刚听说有人准备为剑气长城送去补给，决定先核实细节再表态。","专长":"老大剑仙","性格":"坚毅豁达","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"为剑气长城送去补给的委托是真是假，谁有办法验明？","改命点":"在城头守望时协助陈清都作出与原经历不同的选择，追踪「老大剑仙」相关的后果。","开场白":"我叫陈清都。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"城头陈酿","落点":"行囊","品阶":"黄","说明":"来自剑来的实物，陈清都已示范过用法，可在旅途中取用。","出处":"剑来"},{"名称":"老城砖砺剑条","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"剑来"},{"名称":"守城剑仙轮换阵图","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"剑来"},{"名称":"万年城头剑气拓印","落点":"功法","品阶":"彩","说明":"从城头层叠剑痕中选取一道临摹，练习在连绵攻势里守住剑锋。","出处":"剑来"}]},{"成员ID":"11987b315629","姓名":"范思辙","群昵称":"范思辙","世界":"庆余年","部":"庆余年","战力":8,"时间点":"京都经商","处境":"范思辙想用书局试印红楼页交换异界见闻。","专长":"澹泊书局","性格":"爱财精明","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「核实泄露的密谍名册」这样的难题。","改命点":"在京都经商协助范思辙作出与原经历不同的选择，追踪「澹泊书局」相关的后果。","开场白":"范思辙在此。先送个见面礼如何？我这里还有书局试印红楼页，想换个异界故事。","封口":"散修","红包":[{"名称":"书局试印红楼页","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"庆余年"},{"名称":"红楼预售号签","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"庆余年"},{"名称":"澹泊书局分账簿","落点":"辅助职业","品阶":"黄","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"庆余年"},{"名称":"京都书商联售章程","落点":"辅助职业","品阶":"紫","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"庆余年"}]},{"成员ID":"b79e6ca2815d","姓名":"林婉儿","群昵称":"林婉儿","世界":"庆余年","部":"庆余年","战力":8,"时间点":"养病期间","处境":"林婉儿收到了没有署名的旧信，信里提到了「鸡腿姑娘」。","专长":"鸡腿姑娘","性格":"温柔坚韧","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去核实泄露的密谍名册的信，为何带着旧识的记号？","改命点":"在养病期间协助林婉儿作出与原经历不同的选择，追踪「鸡腿姑娘」相关的后果。","开场白":"诸位可以叫我林婉儿。我只问一句，若有人请你核实泄露的密谍名册，你会先做什么？","封口":"散修","红包":[{"名称":"油纸包鸡腿","落点":"功法","品阶":"白","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"庆余年"},{"名称":"宫中蜜饯盒","落点":"行囊","品阶":"白","说明":"林婉儿托群友收下的宫中蜜饯盒，可作行旅之用或换取当地物资。","出处":"庆余年"},{"名称":"郡主赏花请帖","落点":"行囊","品阶":"黄","说明":"林婉儿带在身边的郡主赏花请帖，留作两界相识的纪念。","出处":"庆余年"},{"名称":"春日家宴鸡腿腌方","落点":"辅助职业","品阶":"紫","说明":"分列备料与下锅次序，照方练习可还原当地风味。","出处":"庆余年"}]},{"成员ID":"379b67ada841","姓名":"范若若","群昵称":"范若若","世界":"庆余年","部":"庆余年","战力":8,"时间点":"京都学医","处境":"有人借「外科医术」的名头发布消息，范若若正追查源头。","专长":"外科医术","性格":"聪慧果断","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于核实泄露的密谍名册，第一份消息是谁传出的？","改命点":"在京都学医协助范若若作出与原经历不同的选择，追踪「外科医术」相关的后果。","开场白":"我叫范若若。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"京都诗会笺","落点":"行囊","品阶":"白","说明":"范若若托群友收下的京都诗会笺，可作行旅之用或换取当地物资。","出处":"庆余年"},{"名称":"医用缝针布卷","落点":"功法","品阶":"白","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"庆余年"},{"名称":"外科打结练习板","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"庆余年"},{"名称":"开刀缝合图解","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"庆余年"}]},{"成员ID":"0a9f8d17c1cf","姓名":"陈萍萍","群昵称":"陈萍萍","世界":"庆余年","部":"庆余年","战力":8,"时间点":"监察院掌权","处境":"陈萍萍刚听说有人准备核实泄露的密谍名册，决定先核实细节再表态。","专长":"监察院","性格":"深沉护短","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"核实泄露的密谍名册的委托是真是假，谁有办法验明？","改命点":"在监察院掌权协助陈萍萍作出与原经历不同的选择，追踪「监察院」相关的后果。","开场白":"陈萍萍。先别急着说我是谁。群里有几个人听过「监察院」？","封口":"散修","红包":[{"名称":"后园戏票","落点":"行囊","品阶":"白","说明":"来自庆余年的实物，陈萍萍已示范过用法，可在旅途中取用。","出处":"庆余年"},{"名称":"轮椅藏物暗格图","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"庆余年"},{"名称":"监察院密信折法","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"庆余年"},{"名称":"八处协同断案沙盘","落点":"行囊","品阶":"紫","说明":"陈萍萍托群友收下的八处协同断案沙盘，可作行旅之用或换取当地物资。","出处":"庆余年"}]},{"成员ID":"fd9b3264c037","姓名":"王启年","群昵称":"王启年","世界":"庆余年","部":"庆余年","战力":60,"时间点":"监察院办差","处境":"王启年刚听说有人准备核实泄露的密谍名册，决定先核实细节再表态。","专长":"追踪术","性格":"贪财机敏","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"核实泄露的密谍名册的委托是真是假，谁有办法验明？","改命点":"在监察院办差协助王启年作出与原经历不同的选择，追踪「追踪术」相关的后果。","开场白":"王启年。先别急着说我是谁。群里有几个人听过「追踪术」？","封口":"散修","红包":[{"名称":"夫人烙的饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"庆余年"},{"名称":"京都近路图","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"庆余年"},{"名称":"看鞋印辨人法","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"庆余年"},{"名称":"长途追踪换气诀","落点":"辅助职业","品阶":"紫","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"庆余年"}]},{"成员ID":"d2efe3fed4c2","姓名":"费介","群昵称":"费介","世界":"庆余年","部":"庆余年","战力":60,"时间点":"毒术授课时","处境":"费介刚听说有人准备核实泄露的密谍名册，决定先核实细节再表态。","专长":"毒术","性格":"古怪护徒","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"核实泄露的密谍名册的委托是真是假，谁有办法验明？","改命点":"在毒术授课时协助费介作出与原经历不同的选择，追踪「毒术」相关的后果。","开场白":"我叫费介。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"苦味辨药包","落点":"辅助职业","品阶":"白","说明":"从辨材到用量逐项练习，可减少配药时损耗与药性冲突。","出处":"庆余年"},{"名称":"防毒试色纸","落点":"行囊","品阶":"白","说明":"费介托群友收下的防毒试色纸，可作行旅之用或换取当地物资。","出处":"庆余年"},{"名称":"百毒辨识标本盒","落点":"行囊","品阶":"黄","说明":"带进魂兽森林时可作辨识参考，逐项比对外形、环境和活动痕迹。","出处":"庆余年"},{"名称":"随身解毒散配伍谱","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"庆余年"}]},{"成员ID":"be6f25635558","姓名":"海棠朵朵","群昵称":"海棠朵朵","世界":"庆余年","部":"庆余年","战力":300,"时间点":"北齐行走","处境":"海棠朵朵想用北齐菜园萝卜交换异界见闻。","专长":"天一道","性格":"慵懒洒脱","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「核实泄露的密谍名册」这样的难题。","改命点":"在北齐行走协助海棠朵朵作出与原经历不同的选择，追踪「天一道」相关的后果。","开场白":"海棠朵朵在此。先送个见面礼如何？我这里还有北齐菜园萝卜，想换个异界故事。","封口":"散修","红包":[{"名称":"北齐菜园萝卜","落点":"行囊","品阶":"白","说明":"海棠朵朵带在身边的北齐菜园萝卜，留作两界相识的纪念。","出处":"庆余年"},{"名称":"农家碎花布包","落点":"行囊","品阶":"黄","说明":"海棠朵朵带在身边的农家碎花布包，留作两界相识的纪念。","出处":"庆余年"},{"名称":"双斧贴身短打谱","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"庆余年"},{"名称":"天一道自然行气法","落点":"功法","品阶":"紫","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"庆余年"}]},{"成员ID":"92278709dafe","姓名":"范闲","群昵称":"范闲","世界":"庆余年","部":"庆余年","战力":300,"时间点":"江南巡察时","处境":"范闲打算核实泄露的密谍名册，正在安排接应的人手。","专长":"霸道真气","性格":"机敏重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起核实泄露的密谍名册。","改命点":"在江南巡察时协助范闲作出与原经历不同的选择，追踪「霸道真气」相关的后果。","开场白":"范闲在此。我这边正要核实泄露的密谍名册。谁有类似的经验？","封口":"散修","红包":[{"名称":"澹州抄诗笺","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"庆余年"},{"名称":"江南内库琉璃样品","落点":"行囊","品阶":"黄","说明":"范闲托群友收下的江南内库琉璃样品，可作行旅之用或换取当地物资。","出处":"庆余年"},{"名称":"小范大人袖弩草图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"庆余年"},{"名称":"霸道真气行功批注","落点":"功法","品阶":"紫","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"庆余年"}]},{"成员ID":"9f28c103e048","姓名":"庆帝","群昵称":"庆帝","世界":"庆余年","部":"庆余年","战力":3200,"时间点":"京都大宗师","处境":"庆帝手上有两条互相矛盾的消息，眼下只能确认一件事，需要核实泄露的密谍名册。","专长":"大宗师","性格":"冷酷多疑","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要核实泄露的密谍名册，最坏的代价由谁承担？","改命点":"在京都大宗师协助庆帝作出与原经历不同的选择，追踪「大宗师」相关的后果。","开场白":"诸位可以叫我庆帝。我只问一句，若有人请你核实泄露的密谍名册，你会先做什么？","封口":"散修","红包":[{"名称":"御书房箭羽","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"庆余年"},{"名称":"宫墙远射靶图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"庆余年"},{"名称":"大宗师开弓蓄势法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"庆余年"},{"名称":"霸道真气散功再聚篇","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"庆余年"}]},{"成员ID":"d2655fb16b4f","姓名":"五竹","群昵称":"五竹","世界":"庆余年","部":"庆余年","战力":32000,"时间点":"神庙归来后","处境":"五竹打算核实泄露的密谍名册，正在安排接应的人手。","专长":"铁钎","性格":"寡言忠诚","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起核实泄露的密谍名册。","改命点":"在神庙归来后协助五竹作出与原经历不同的选择，追踪「铁钎」相关的后果。","开场白":"五竹在此。我这边正要核实泄露的密谍名册。谁有类似的经验？","封口":"散修","红包":[{"名称":"黑布眼罩","落点":"行囊","品阶":"白","说明":"来自庆余年的实物，五竹已示范过用法，可在旅途中取用。","出处":"庆余年"},{"名称":"澹州木棍削制法","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"庆余年"},{"名称":"蒙眼听位练习铃","落点":"行囊","品阶":"黄","说明":"来自庆余年的实物，五竹已示范过用法，可在旅途中取用。","出处":"庆余年"},{"名称":"铁钎直刺步距图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"庆余年"}]},{"成员ID":"e79da25e1f3e","姓名":"莫山山","群昵称":"莫山山","世界":"将夜","部":"将夜","战力":32000,"时间点":"墨池苑入世","处境":"莫山山收到了没有署名的旧信，信里提到了「书痴」。","专长":"书痴","性格":"恬静执着","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去找到荒原驿站失踪的信使的信，为何带着旧识的记号？","改命点":"在墨池苑入世协助莫山山作出与原经历不同的选择，追踪「书痴」相关的后果。","开场白":"莫山山。这封信提到了「书痴」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"墨池苑澄墨块","落点":"行囊","品阶":"白","说明":"莫山山带在身边的墨池苑澄墨块，留作两界相识的纪念。","出处":"将夜"},{"名称":"簪花小楷临帖","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"将夜"},{"名称":"半道神符摹本","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"将夜"},{"名称":"块垒阵布势图","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"将夜"}]},{"成员ID":"e1c1c2fdcc7f","姓名":"隆庆","群昵称":"隆庆","世界":"将夜","部":"将夜","战力":400000,"时间点":"西陵修行","处境":"隆庆刚听说有人准备找到荒原驿站失踪的信使，决定先核实细节再表态。","专长":"西陵神子","性格":"骄傲偏执","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找到荒原驿站失踪的信使的委托是真是假，谁有办法验明？","改命点":"在西陵修行协助隆庆作出与原经历不同的选择，追踪「西陵神子」相关的后果。","开场白":"我叫隆庆。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"燕地祭礼白绸","落点":"行囊","品阶":"黄","说明":"隆庆带在身边的燕地祭礼白绸，留作两界相识的纪念。","出处":"将夜"},{"名称":"西陵祷词抄本","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"将夜"},{"名称":"神殿凝神观想图","落点":"精神力","品阶":"紫","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"将夜"},{"名称":"光明神术聚辉篇","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"将夜"}]},{"成员ID":"720ad3a7156f","姓名":"叶红鱼","群昵称":"叶红鱼","世界":"将夜","部":"将夜","战力":5000000,"时间点":"叛出西陵后","处境":"叶红鱼刚听说有人准备找到荒原驿站失踪的信使，决定先核实细节再表态。","专长":"道痴","性格":"冷峻好胜","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找到荒原驿站失踪的信使的委托是真是假，谁有办法验明？","改命点":"在叛出西陵后协助叶红鱼作出与原经历不同的选择，追踪「道痴」相关的后果。","开场白":"叶红鱼。先别急着说我是谁。群里有几个人听过「道痴」？","封口":"散修","红包":[{"名称":"红衣束袖绳","落点":"行囊","品阶":"黄","说明":"叶红鱼托群友收下的红衣束袖绳，可作行旅之用或换取当地物资。","出处":"将夜"},{"名称":"裁决剑式木人靶","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"将夜"},{"名称":"道痴观战破招图","落点":"功法","品阶":"紫","说明":"标出数种剑路的换气节点，练习在对手变招前抢先封住剑势。","出处":"将夜"},{"名称":"道剑合流演剑石","落点":"功法","品阶":"红","说明":"从姿态和气息的配合开始，逐步演练完整招式，失衡时及时收劲。","出处":"将夜"}]},{"成员ID":"8433c6c2d755","姓名":"君陌","群昵称":"君陌","世界":"将夜","部":"将夜","战力":5000000,"时间点":"书院后山执戒","处境":"君陌收到了没有署名的旧信，信里提到了「铁剑」。","专长":"铁剑","性格":"方正骄傲","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去找到荒原驿站失踪的信使的信，为何带着旧识的记号？","改命点":"在书院后山执戒协助君陌作出与原经历不同的选择，追踪「铁剑」相关的后果。","开场白":"君陌。这封信提到了「铁剑」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"高冠束带","落点":"行囊","品阶":"黄","说明":"来自将夜的实物，君陌已示范过用法，可在旅途中取用。","出处":"将夜"},{"名称":"书院戒尺样尺","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"将夜"},{"名称":"铁剑正锋压腕式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"将夜"},{"名称":"方正剑意留痕铁板","落点":"行囊","品阶":"红","说明":"君陌托群友收下的方正剑意留痕铁板，可作行旅之用或换取当地物资。","出处":"将夜"}]},{"成员ID":"64d0ad52610c","姓名":"余帘","群昵称":"余帘","世界":"将夜","部":"将夜","战力":400000000,"时间点":"魔宗宗主归隐","处境":"余帘刚听说有人准备找到荒原驿站失踪的信使，决定先核实细节再表态。","专长":"书院三师姐","性格":"沉静果决","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找到荒原驿站失踪的信使的委托是真是假，谁有办法验明？","改命点":"在魔宗宗主归隐协助余帘作出与原经历不同的选择，追踪「书院三师姐」相关的后果。","开场白":"我叫余帘。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"旧书楼抄书纸","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"将夜"},{"名称":"蝇头小楷静心帖","落点":"行囊","品阶":"紫","说明":"来自将夜的实物，余帘已示范过用法，可在旅途中取用。","出处":"将夜"},{"名称":"魔宗敛息行走法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"将夜"},{"名称":"二十三年蝉蜕变图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"将夜"}]},{"成员ID":"5848b29b25eb","姓名":"李慢慢","群昵称":"李慢慢","世界":"将夜","部":"将夜","战力":400000000,"时间点":"书院行走","处境":"李慢慢手上有两条互相矛盾的消息，眼下只能确认一件事，需要找到荒原驿站失踪的信使。","专长":"无距","性格":"温和谦逊","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要找到荒原驿站失踪的信使，最坏的代价由谁承担？","改命点":"在书院行走协助李慢慢作出与原经历不同的选择，追踪「无距」相关的后果。","开场白":"诸位可以叫我李慢慢。我只问一句，若有人请你找到荒原驿站失踪的信使，你会先做什么？","封口":"散修","红包":[{"名称":"旅途干粮包","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"将夜"},{"名称":"后山旧书签","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"将夜"},{"名称":"水瓢量溪观流法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"将夜"},{"名称":"无距行路空间印记","落点":"行囊","品阶":"金","说明":"以自身力量触发铭纹，效力耗尽后只余载体。","出处":"将夜"}]},{"成员ID":"1fe8f47287a4","姓名":"柳白","群昵称":"柳白","世界":"将夜","部":"将夜","战力":800000000,"时间点":"剑阁镇守","处境":"柳白打算找到荒原驿站失踪的信使，正在安排接应的人手。","专长":"大河剑意","性格":"孤傲无畏","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起找到荒原驿站失踪的信使。","改命点":"在剑阁镇守协助柳白作出与原经历不同的选择，追踪「大河剑意」相关的后果。","开场白":"柳白在此。我这边正要找到荒原驿站失踪的信使。谁有类似的经验？","封口":"散修","红包":[{"名称":"剑阁磨剑砂","落点":"行囊","品阶":"黄","说明":"柳白托群友收下的剑阁磨剑砂，可作行旅之用或换取当地物资。","出处":"将夜"},{"名称":"黄河观水图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"将夜"},{"名称":"大河剑势摹纹","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"将夜"},{"名称":"身前一尺守剑诀","落点":"功法","品阶":"金","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"将夜"}]},{"成员ID":"72be7131dd21","姓名":"宁缺","群昵称":"宁缺","世界":"将夜","部":"将夜","战力":5000000,"时间点":"书院十三先生","处境":"宁缺刚听说有人准备找到荒原驿站失踪的信使，决定先核实细节再表态。","专长":"元十三箭","性格":"务实护短","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找到荒原驿站失踪的信使的委托是真是假，谁有办法验明？","改命点":"在书院十三先生协助宁缺作出与原经历不同的选择，追踪「元十三箭」相关的后果。","开场白":"我叫宁缺。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"老笔斋酸辣面帖","落点":"行囊","品阶":"黄","说明":"来自将夜的实物，宁缺已示范过用法，可在旅途中取用。","出处":"将夜"},{"名称":"渭城制箭尺","落点":"行囊","品阶":"紫","说明":"宁缺托群友收下的渭城制箭尺，可作行旅之用或换取当地物资。","出处":"将夜"},{"名称":"元十三箭符纹摹图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"将夜"},{"名称":"井字符落笔图","落点":"辅助职业","品阶":"金","说明":"标明横竖笔势交汇时的停顿，临摹后可练习画出封路的符线。","出处":"将夜"}]},{"成员ID":"b23071eff4e2","姓名":"夫子","群昵称":"夫子","世界":"将夜","部":"将夜","战力":200000000000,"时间点":"登天之前","处境":"夫子想用后山火锅底料交换异界见闻。","专长":"书院山长","性格":"旷达好食","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「找到荒原驿站失踪的信使」这样的难题。","改命点":"在登天之前协助夫子作出与原经历不同的选择，追踪「书院山长」相关的后果。","开场白":"夫子在此。先送个见面礼如何？我这里还有后山火锅底料，想换个异界故事。","封口":"散修","红包":[{"名称":"后山火锅底料","落点":"行囊","品阶":"黄","说明":"夫子带在身边的后山火锅底料，留作两界相识的纪念。","出处":"将夜"},{"名称":"周游列国尝鲜图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"将夜"},{"名称":"知其所以然讲学卷","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"将夜"},{"名称":"人间之力观想卷","落点":"精神力","品阶":"彩","说明":"以日常所见的烟火、人声为锚，抵御使人忘却自我的威压。","出处":"将夜"}]},{"成员ID":"78219a059e8d","姓名":"桑桑","群昵称":"桑桑","世界":"将夜","部":"将夜","战力":200000000000,"时间点":"昊天觉醒后","处境":"桑桑收到了没有署名的旧信，信里提到了「大黑伞」。","专长":"大黑伞","性格":"节俭执着","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去找到荒原驿站失踪的信使的信，为何带着旧识的记号？","改命点":"在昊天觉醒后协助桑桑作出与原经历不同的选择，追踪「大黑伞」相关的后果。","开场白":"桑桑。这封信提到了「大黑伞」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"煎蛋酸汤面","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"将夜"},{"名称":"大黑伞油布","落点":"行囊","品阶":"紫","说明":"桑桑托群友收下的大黑伞油布，可作行旅之用或换取当地物资。","出处":"将夜"},{"名称":"伞下避光结界纹","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"将夜"},{"名称":"昊天净世神辉一缕","落点":"天赋能力","品阶":"彩","说明":"一线神辉藏在黑伞纹路间，观照自身暗伤并逐步练习净化杂力。","出处":"将夜"}]},{"成员ID":"a8b3bbf96b7c","姓名":"唐三十六","群昵称":"唐三十六","世界":"择天记","部":"择天记","战力":3200,"时间点":"国教学院求学","处境":"唐三十六打算疏散周园入口的修行者，正在安排接应的人手。","专长":"汶水唐家","性格":"毒舌仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起疏散周园入口的修行者。","改命点":"在国教学院求学协助唐三十六作出与原经历不同的选择，追踪「汶水唐家」相关的后果。","开场白":"我叫唐三十六。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"汶水银票夹","落点":"行囊","品阶":"白","说明":"唐三十六托群友收下的汶水银票夹，可作行旅之用或换取当地物资。","出处":"择天记"},{"名称":"唐家折价暗码","落点":"行囊","品阶":"黄","说明":"唐三十六带在身边的唐家折价暗码，留作两界相识的纪念。","出处":"择天记"},{"名称":"汶水剑三式图解","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"择天记"},{"名称":"夕阳挂剑演武石","落点":"行囊","品阶":"红","说明":"来自择天记的实物，唐三十六已示范过用法，可在旅途中取用。","出处":"择天记"}]},{"成员ID":"9a21a324f358","姓名":"轩辕破","群昵称":"轩辕破","世界":"择天记","部":"择天记","战力":3200,"时间点":"国教学院修行","处境":"轩辕破手上有两条互相矛盾的消息，眼下只能确认一件事，需要疏散周园入口的修行者。","专长":"熊族少年","性格":"憨直勤勉","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要疏散周园入口的修行者，最坏的代价由谁承担？","改命点":"在国教学院修行协助轩辕破作出与原经历不同的选择，追踪「熊族少年」相关的后果。","开场白":"轩辕破在此。有人托我疏散周园入口的修行者。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"熊族烤肉串","落点":"行囊","品阶":"白","说明":"轩辕破托群友收下的熊族烤肉串，可作行旅之用或换取当地物资。","出处":"择天记"},{"名称":"国教学院沙袋","落点":"行囊","品阶":"黄","说明":"轩辕破带在身边的国教学院沙袋，留作两界相识的纪念。","出处":"择天记"},{"名称":"负重挥拳护臂","落点":"功法","品阶":"紫","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"择天记"},{"名称":"妖族经脉发劲图","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"择天记"}]},{"成员ID":"dbfa24ae1e52","姓名":"落落","群昵称":"落落","世界":"择天记","部":"择天记","战力":32000,"时间点":"百草园相识","处境":"落落想用百草园甜果交换异界见闻。","专长":"妖族公主","性格":"热情率真","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「疏散周园入口的修行者」这样的难题。","改命点":"在百草园相识协助落落作出与原经历不同的选择，追踪「妖族公主」相关的后果。","开场白":"诸位可以叫我落落。我只问一句，若有人请你疏散周园入口的修行者，你会先做什么？","封口":"散修","红包":[{"名称":"百草园甜果","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"择天记"},{"名称":"妖族礼仪彩绳","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"择天记"},{"名称":"白帝城经络图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"择天记"},{"名称":"妖族真元运转改注本","落点":"功法","品阶":"红","说明":"从姿态和气息的配合开始，逐步演练完整招式，失衡时及时收劲。","出处":"择天记"}]},{"成员ID":"e70abac2f569","姓名":"折袖","群昵称":"折袖","世界":"择天记","部":"择天记","战力":400000,"时间点":"大朝试期间","处境":"折袖刚听说有人准备疏散周园入口的修行者，决定先核实细节再表态。","专长":"狼族少年","性格":"沉默坚韧","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"疏散周园入口的修行者的委托是真是假，谁有办法验明？","改命点":"在大朝试期间协助折袖作出与原经历不同的选择，追踪「狼族少年」相关的后果。","开场白":"我叫折袖。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"雪原肉干","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"择天记"},{"名称":"防冻绑腿带","落点":"行囊","品阶":"紫","说明":"折袖托群友收下的防冻绑腿带，可作行旅之用或换取当地物资。","出处":"择天记"},{"名称":"狼群伏猎风向图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"择天记"},{"名称":"雪原孤身猎魔步法","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"择天记"}]},{"成员ID":"6f382ed503df","姓名":"秋山君","群昵称":"秋山君","世界":"择天记","部":"择天记","战力":1100000,"时间点":"离山领队","处境":"秋山君想用离山剑穗交换异界见闻。","专长":"真龙血脉","性格":"磊落谦和","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「疏散周园入口的修行者」这样的难题。","改命点":"在离山领队协助秋山君作出与原经历不同的选择，追踪「真龙血脉」相关的后果。","开场白":"秋山君在此。先送个见面礼如何？我这里还有离山剑穗，想换个异界故事。","封口":"散修","红包":[{"名称":"离山剑穗","落点":"行囊","品阶":"黄","说明":"来自择天记的实物，秋山君已示范过用法，可在旅途中取用。","出处":"择天记"},{"名称":"山道领队哨","落点":"行囊","品阶":"紫","说明":"秋山君托群友收下的山道领队哨，可作行旅之用或换取当地物资。","出处":"择天记"},{"名称":"离山同门合击剑谱","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"择天记"},{"名称":"神国七律领剑阵图","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"择天记"}]},{"成员ID":"b2036014975a","姓名":"徐有容","群昵称":"徐有容","世界":"择天记","部":"择天记","战力":1100000,"时间点":"圣女峰修行","处境":"徐有容收到了没有署名的旧信，信里提到了「天凤血脉」。","专长":"天凤血脉","性格":"从容自信","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去疏散周园入口的修行者的信，为何带着旧识的记号？","改命点":"在圣女峰修行协助徐有容作出与原经历不同的选择，追踪「天凤血脉」相关的后果。","开场白":"徐有容。这封信提到了「天凤血脉」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"圣女峰清茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"择天记"},{"名称":"白鹤传信筒","落点":"行囊","品阶":"紫","说明":"徐有容托群友收下的白鹤传信筒，可作行旅之用或换取当地物资。","出处":"择天记"},{"名称":"星盘推演算筹","落点":"行囊","品阶":"紫","说明":"徐有容带在身边的星盘推演算筹，留作两界相识的纪念。","出处":"择天记"},{"名称":"大光明剑观想图","落点":"精神力","品阶":"红","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"择天记"}]},{"成员ID":"47ec4d8b779a","姓名":"陈长生","群昵称":"陈长生","世界":"择天记","部":"择天记","战力":5000000,"时间点":"逆天改命后","处境":"有人借「无垢剑」的名头发布消息，陈长生正追查源头。","专长":"无垢剑","性格":"自律执着","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于疏散周园入口的修行者，第一份消息是谁传出的？","改命点":"在逆天改命后协助陈长生作出与原经历不同的选择，追踪「无垢剑」相关的后果。","开场白":"我叫陈长生。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"西宁镇养生茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"择天记"},{"名称":"道藏检字签","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"择天记"},{"名称":"洗髓经脉校订图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"择天记"},{"名称":"万剑归宗驭剑篇","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"择天记"}]},{"成员ID":"70a7fae5d6c7","姓名":"王破","群昵称":"王破","世界":"择天记","部":"择天记","战力":90000000,"时间点":"刀道大成","处境":"王破手上有两条互相矛盾的消息，眼下只能确认一件事，需要疏散周园入口的修行者。","专长":"铁刀","性格":"正直坚毅","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要疏散周园入口的修行者，最坏的代价由谁承担？","改命点":"在刀道大成协助王破作出与原经历不同的选择，追踪「铁刀」相关的后果。","开场白":"王破在此。有人托我疏散周园入口的修行者。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"账房旧算盘","落点":"行囊","品阶":"黄","说明":"王破托群友收下的账房旧算盘，可作行旅之用或换取当地物资。","出处":"择天记"},{"名称":"天凉郡算账口诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"择天记"},{"名称":"铁刀出鞘分寸尺","落点":"行囊","品阶":"红","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"择天记"},{"名称":"一刀两断刀意碑拓","落点":"精神力","品阶":"金","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"择天记"}]},{"成员ID":"933f66163c7c","姓名":"苏离","群昵称":"苏离","世界":"择天记","部":"择天记","战力":400000000,"时间点":"离山隐居","处境":"苏离打算疏散周园入口的修行者，正在安排接应的人手。","专长":"离山小师叔","性格":"傲气洒脱","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起疏散周园入口的修行者。","改命点":"在离山隐居协助苏离作出与原经历不同的选择，追踪「离山小师叔」相关的后果。","开场白":"苏离在此。我这边正要疏散周园入口的修行者。谁有类似的经验？","封口":"散修","红包":[{"名称":"烤鱼调料包","落点":"行囊","品阶":"黄","说明":"苏离托群友收下的烤鱼调料包，可作行旅之用或换取当地物资。","出处":"择天记"},{"名称":"千里逃亡歇脚图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"择天记"},{"名称":"慧剑算势残局","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"择天记"},{"名称":"笨剑守势演剑符","落点":"行囊","品阶":"金","说明":"来自择天记的实物，苏离已示范过用法，可在旅途中取用。","出处":"择天记"}]},{"成员ID":"7a8729b2fa74","姓名":"天海圣后","群昵称":"天海圣后","世界":"择天记","部":"择天记","战力":800000000,"时间点":"圣后执政","处境":"天海圣后刚听说有人准备疏散周园入口的修行者，决定先核实细节再表态。","专长":"逆天改命","性格":"强势果决","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"疏散周园入口的修行者的委托是真是假，谁有办法验明？","改命点":"在圣后执政协助天海圣后作出与原经历不同的选择，追踪「逆天改命」相关的后果。","开场白":"诸位可以叫我天海圣后。我只问一句，若有人请你疏散周园入口的修行者，你会先做什么？","封口":"散修","红包":[{"名称":"宫苑秋梨","落点":"行囊","品阶":"黄","说明":"来自择天记的实物，天海圣后已示范过用法，可在旅途中取用。","出处":"择天记"},{"名称":"甘露台观星镜","落点":"行囊","品阶":"紫","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"择天记"},{"名称":"神都地脉沙盘","落点":"行囊","品阶":"红","说明":"天海圣后带在身边的神都地脉沙盘，留作两界相识的纪念。","出处":"择天记"},{"名称":"国教大阵逆命推演图","落点":"辅助职业","品阶":"金","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"择天记"}]},{"成员ID":"6eeb2c8614ec","姓名":"希尔曼","群昵称":"希尔曼","世界":"盘龙","部":"盘龙","战力":300,"时间点":"乌山镇练兵","处境":"希尔曼想用乌山镇粗盐肉汤交换异界见闻。","专长":"乌山镇教官","性格":"严厉尽责","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「修复失灵的传送阵」这样的难题。","改命点":"在乌山镇练兵协助希尔曼作出与原经历不同的选择，追踪「乌山镇教官」相关的后果。","开场白":"希尔曼在此。先送个见面礼如何？我这里还有乌山镇粗盐肉汤，想换个异界故事。","封口":"散修","红包":[{"名称":"乌山镇粗盐肉汤","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"盘龙"},{"名称":"少年晨练负重袋","落点":"行囊","品阶":"黄","说明":"来自盘龙的实物，希尔曼已示范过用法，可在旅途中取用。","出处":"盘龙"},{"名称":"三组分龄操练表","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"盘龙"},{"名称":"战士蕴气式教图","落点":"功法","品阶":"紫","说明":"从姿态和气息的配合开始，逐步演练完整招式，失衡时及时收劲。","出处":"盘龙"}]},{"成员ID":"9e8b2779c767","姓名":"霍格","群昵称":"霍格","世界":"盘龙","部":"盘龙","战力":3200,"时间点":"巴鲁克家主","处境":"霍格收到了没有署名的旧信，信里提到了「巴鲁克家主」。","专长":"巴鲁克家主","性格":"刚强重誉","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去修复失灵的传送阵的信，为何带着旧识的记号？","改命点":"在巴鲁克家主协助霍格作出与原经历不同的选择，追踪「巴鲁克家主」相关的后果。","开场白":"霍格。这封信提到了「巴鲁克家主」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"巴鲁克族徽拓片","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"盘龙"},{"名称":"乌山镇家族史册","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"盘龙"},{"名称":"战刀屠戮木模","落点":"行囊","品阶":"紫","说明":"霍格带在身边的战刀屠戮木模，留作两界相识的纪念。","出处":"盘龙"},{"名称":"龙血战士变身控力图","落点":"天赋能力","品阶":"红","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"盘龙"}]},{"成员ID":"2bb6b60f4afd","姓名":"德林柯沃特","群昵称":"德林柯沃特","世界":"盘龙","部":"盘龙","战力":400000,"时间点":"盘龙戒指导","处境":"有人借「地系圣魔导」的名头发布消息，德林柯沃特正追查源头。","专长":"地系圣魔导","性格":"和蔼博学","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于修复失灵的传送阵，第一份消息是谁传出的？","改命点":"在盘龙戒指导协助德林柯沃特作出与原经历不同的选择，追踪「地系圣魔导」相关的后果。","开场白":"我叫德林柯沃特。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"石雕练习粗坯","落点":"行囊","品阶":"黄","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"盘龙"},{"名称":"平刀削石起手图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"盘龙"},{"名称":"平刀流石雕冥想法","落点":"精神力","品阶":"红","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"盘龙"},{"名称":"大地守护圣铠咒图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"盘龙"}]},{"成员ID":"81f76c887989","姓名":"沃顿","群昵称":"沃顿","世界":"盘龙","部":"盘龙","战力":5000000,"时间点":"龙血觉醒后","处境":"沃顿手上有两条互相矛盾的消息，眼下只能确认一件事，需要修复失灵的传送阵。","专长":"龙血战士","性格":"憨直勇猛","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要修复失灵的传送阵，最坏的代价由谁承担？","改命点":"在龙血觉醒后协助沃顿作出与原经历不同的选择，追踪「龙血战士」相关的后果。","开场白":"沃顿在此。有人托我修复失灵的传送阵。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"奥布莱恩练武沙袋","落点":"行囊","品阶":"黄","说明":"沃顿托群友收下的奥布莱恩练武沙袋，可作行旅之用或换取当地物资。","出处":"盘龙"},{"名称":"重刀握柄缠带","落点":"行囊","品阶":"紫","说明":"沃顿带在身边的重刀握柄缠带，留作两界相识的纪念。","出处":"盘龙"},{"名称":"龙化后重心校正桩","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"盘龙"},{"名称":"战刀屠戮劈斩连式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"盘龙"}]},{"成员ID":"9c3caab01703","姓名":"迪莉娅","群昵称":"迪莉娅","世界":"盘龙","部":"盘龙","战力":800000000,"时间点":"成神之后","处境":"迪莉娅收到了没有署名的旧信，信里提到了「风系魔法」。","专长":"风系魔法","性格":"温柔坚定","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去修复失灵的传送阵的信，为何带着旧识的记号？","改命点":"在成神之后协助迪莉娅作出与原经历不同的选择，追踪「风系魔法」相关的后果。","开场白":"迪莉娅。这封信提到了「风系魔法」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"恩斯特课堂笔记","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"盘龙"},{"名称":"风系传音纸鹤","落点":"行囊","品阶":"紫","说明":"迪莉娅带在身边的风系传音纸鹤，留作两界相识的纪念。","出处":"盘龙"},{"名称":"风翼飞行咒图","落点":"功法","品阶":"红","说明":"从呼唤微风练起，再将气流分向双肩，先缓降后尝试离地。","出处":"盘龙"},{"名称":"风元素玄奥共鸣晶","落点":"行囊","品阶":"金","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"盘龙"}]},{"成员ID":"6e3702c19940","姓名":"奥利维亚","群昵称":"奥利维亚","世界":"盘龙","部":"盘龙","战力":400000000,"时间点":"地狱历练期","处境":"奥利维亚刚听说有人准备修复失灵的传送阵，决定先核实细节再表态。","专长":"光暗法则","性格":"孤高好战","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"修复失灵的传送阵的委托是真是假，谁有办法验明？","改命点":"在地狱历练期协助奥利维亚作出与原经历不同的选择，追踪「光暗法则」相关的后果。","开场白":"我叫奥利维亚。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"玄冰剑磨石","落点":"行囊","品阶":"黄","说明":"奥利维亚托群友收下的玄冰剑磨石，可作行旅之用或换取当地物资。","出处":"盘龙"},{"名称":"黑白双剑练习架","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"盘龙"},{"名称":"光暗交错剑痕板","落点":"行囊","品阶":"红","说明":"来自盘龙的实物，奥利维亚已示范过用法，可在旅途中取用。","出处":"盘龙"},{"名称":"光暗法则融合投影","落点":"功法","品阶":"金","说明":"留存两股相反剑气在刃口交汇的慢放影像，可分步试练。","出处":"盘龙"}]},{"成员ID":"78253f92b410","姓名":"贝贝","群昵称":"贝贝","世界":"盘龙","部":"盘龙","战力":3000000000,"时间点":"雷斯晶结伴后","处境":"贝贝想用地狱烤肉干交换异界见闻。","专长":"噬神鼠","性格":"顽皮重义","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「修复失灵的传送阵」这样的难题。","改命点":"在雷斯晶结伴后协助贝贝作出与原经历不同的选择，追踪「噬神鼠」相关的后果。","开场白":"诸位可以叫我贝贝。我只问一句，若有人请你修复失灵的传送阵，你会先做什么？","封口":"散修","红包":[{"名称":"地狱烤肉干","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"盘龙"},{"名称":"草帽藏零食夹层","落点":"行囊","品阶":"紫","说明":"来自盘龙的实物，贝贝已示范过用法，可在旅途中取用。","出处":"盘龙"},{"名称":"噬石辨矿牙印谱","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"盘龙"},{"名称":"噬神鼠咬炼神格碎粒","落点":"天赋能力","品阶":"金","说明":"观察碎粒上的齿痕与力道分布，逐步锻炼自己的咬合与破甲能力。","出处":"盘龙"}]},{"成员ID":"688865b3a845","姓名":"贝鲁特","群昵称":"贝鲁特","世界":"盘龙","部":"盘龙","战力":200000000000,"时间点":"幽蓝府主时期","处境":"贝鲁特收到了没有署名的旧信，信里提到了「幽蓝府主」。","专长":"幽蓝府主","性格":"精明护短","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去修复失灵的传送阵的信，为何带着旧识的记号？","改命点":"在幽蓝府主时期协助贝鲁特作出与原经历不同的选择，追踪「幽蓝府主」相关的后果。","开场白":"贝鲁特。这封信提到了「幽蓝府主」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"黑暗之森果酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"盘龙"},{"名称":"金属城堡拼装图","落点":"行囊","品阶":"紫","说明":"取少量熔铸试片，比较受热后的韧性与导魂效果，供铁匠挑选锻造材料。","出处":"盘龙"},{"名称":"神格精华炼材","落点":"行囊","品阶":"红","说明":"贝鲁特带在身边的神格精华炼材，留作两界相识的纪念。","出处":"盘龙"},{"名称":"神格兵器锻造演示晶","落点":"辅助职业","品阶":"金","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"盘龙"}]},{"成员ID":"4b711b921180","姓名":"青火","群昵称":"青火","世界":"盘龙","部":"盘龙","战力":200000000000,"时间点":"青火成名后","处境":"有人借「火系主神」的名头发布消息，青火正追查源头。","专长":"火系主神","性格":"洒脱随和","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于修复失灵的传送阵，第一份消息是谁传出的？","改命点":"在青火成名后协助青火作出与原经历不同的选择，追踪「火系主神」相关的后果。","开场白":"我叫青火。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"戈巴达熔岩砂","落点":"行囊","品阶":"黄","说明":"青火带在身边的戈巴达熔岩砂，留作两界相识的纪念。","出处":"盘龙"},{"名称":"青焰控温火盏","落点":"行囊","品阶":"紫","说明":"青火带在身边的青焰控温火盏，留作两界相识的纪念。","出处":"盘龙"},{"名称":"火系分身合击图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"盘龙"},{"名称":"火系主神之力一滴","落点":"功法","品阶":"金","说明":"以封好的火滴为参照，练习压缩自身火力，无法直接调用原主神力。","出处":"盘龙"}]},{"成员ID":"690b1fe2bda4","姓名":"林雷","群昵称":"林雷","世界":"盘龙","部":"盘龙","战力":1000000000000000,"时间点":"鸿蒙掌控者","处境":"林雷打算修复失灵的传送阵，正在安排接应的人手。","专长":"盘龙戒","性格":"坚韧重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起修复失灵的传送阵。","改命点":"在鸿蒙掌控者协助林雷作出与原经历不同的选择，追踪「盘龙戒」相关的后果。","开场白":"林雷在此。我这边正要修复失灵的传送阵。谁有类似的经验？","封口":"散修","红包":[{"名称":"乌山镇石雕小像","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"盘龙"},{"名称":"重剑无锋演练石","落点":"行囊","品阶":"紫","说明":"来自盘龙的实物，林雷已示范过用法，可在旅途中取用。","出处":"盘龙"},{"名称":"黑石空间微缩阵","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"盘龙"},{"名称":"地火水风创世沙盘","落点":"领域","品阶":"彩","说明":"逐个引入地火水风，观察相互排斥的边界，尝试维系一片平衡的小天地。","出处":"盘龙"}]},{"成员ID":"494aec252c7e","姓名":"秦政","群昵称":"秦政","世界":"星辰变","部":"星辰变","战力":60,"时间点":"秦家治政时","处境":"秦政刚听说有人准备寻回海底洞府的星图，决定先核实细节再表态。","专长":"秦氏皇帝","性格":"睿智沉稳","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"寻回海底洞府的星图的委托是真是假，谁有办法验明？","改命点":"在秦家治政时协助秦政作出与原经历不同的选择，追踪「秦氏皇帝」相关的后果。","开场白":"秦政。先别急着说我是谁。群里有几个人听过「秦氏皇帝」？","封口":"散修","红包":[{"名称":"秦氏铜钱","落点":"行囊","品阶":"白","说明":"来自星辰变的实物，秦政已示范过用法，可在旅途中取用。","出处":"星辰变"},{"名称":"郡县赋税算筹","落点":"行囊","品阶":"白","说明":"秦政带在身边的郡县赋税算筹，留作两界相识的纪念。","出处":"星辰变"},{"名称":"秦朝漕运调度图","落点":"辅助职业","品阶":"黄","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"星辰变"},{"名称":"战后郡县安民策","落点":"行囊","品阶":"紫","说明":"来自星辰变的实物，秦政已示范过用法，可在旅途中取用。","出处":"星辰变"}]},{"成员ID":"5599890a9c5b","姓名":"秦风","群昵称":"秦风","世界":"星辰变","部":"星辰变","战力":300,"时间点":"统领军队时","处境":"秦风刚听说有人准备寻回海底洞府的星图，决定先核实细节再表态。","专长":"秦家长子","性格":"刚直勇武","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"寻回海底洞府的星图的委托是真是假，谁有办法验明？","改命点":"在统领军队时协助秦风作出与原经历不同的选择，追踪「秦家长子」相关的后果。","开场白":"我叫秦风。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"秦军干粮包","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"星辰变"},{"名称":"先锋营练兵旗","落点":"行囊","品阶":"黄","说明":"秦风带在身边的先锋营练兵旗，留作两界相识的纪念。","出处":"星辰变"},{"名称":"骑阵冲锋号谱","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"星辰变"},{"名称":"秦家统兵合围阵图","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"星辰变"}]},{"成员ID":"bcfa5292e8d3","姓名":"风玉子","群昵称":"风玉子","世界":"星辰变","部":"星辰变","战力":3200,"时间点":"王府供奉","处境":"风玉子打算寻回海底洞府的星图，正在安排接应的人手。","专长":"镇东王府","性格":"忠厚稳重","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起寻回海底洞府的星图。","改命点":"在王府供奉协助风玉子作出与原经历不同的选择，追踪「镇东王府」相关的后果。","开场白":"风玉子在此。我这边正要寻回海底洞府的星图。谁有类似的经验？","封口":"散修","红包":[{"名称":"王府炼器炭","落点":"辅助职业","品阶":"白","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"星辰变"},{"名称":"飞剑剑胚","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"星辰变"},{"名称":"精铁去杂控火诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"星辰变"},{"名称":"灵器飞剑炼制阵图","落点":"辅助职业","品阶":"红","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"星辰变"}]},{"成员ID":"db4153a53824","姓名":"秦德","群昵称":"秦德","世界":"星辰变","部":"星辰变","战力":3200,"时间点":"渡劫前后","处境":"秦德手上有两条互相矛盾的消息，眼下只能确认一件事，需要寻回海底洞府的星图。","专长":"镇东王","性格":"沉稳隐忍","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要寻回海底洞府的星图，最坏的代价由谁承担？","改命点":"在渡劫前后协助秦德作出与原经历不同的选择，追踪「镇东王」相关的后果。","开场白":"诸位可以叫我秦德。我只问一句，若有人请你寻回海底洞府的星图，你会先做什么？","封口":"散修","红包":[{"名称":"镇东王府茶砖","落点":"行囊","品阶":"白","说明":"秦德带在身边的镇东王府茶砖，留作两界相识的纪念。","出处":"星辰变"},{"名称":"东域粮道图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"星辰变"},{"名称":"黑水山脉行军沙盘","落点":"行囊","品阶":"紫","说明":"秦德托群友收下的黑水山脉行军沙盘，可作行旅之用或换取当地物资。","出处":"星辰变"},{"名称":"四九天劫护阵布置图","落点":"功法","品阶":"红","说明":"从姿态和气息的配合开始，逐步演练完整招式，失衡时及时收劲。","出处":"星辰变"}]},{"成员ID":"b6c04c76a2f2","姓名":"逆央仙帝","群昵称":"逆央仙帝","世界":"星辰变","部":"星辰变","战力":3000000000,"时间点":"仙界称帝","处境":"有人借「逆央境」的名头发布消息，逆央仙帝正追查源头。","专长":"逆央境","性格":"狂放不羁","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于寻回海底洞府的星图，第一份消息是谁传出的？","改命点":"在仙界称帝协助逆央仙帝作出与原经历不同的选择，追踪「逆央境」相关的后果。","开场白":"我叫逆央仙帝。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"仙府陈酿","落点":"行囊","品阶":"黄","说明":"来自星辰变的实物，逆央仙帝已示范过用法，可在旅途中取用。","出处":"星辰变"},{"名称":"九剑仙府迷阵图","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"星辰变"},{"名称":"逆央境闯关剑阵","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"星辰变"},{"名称":"破天剑诀第一式剑印","落点":"功法","品阶":"金","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"星辰变"}]},{"成员ID":"86120ede19d2","姓名":"侯费","群昵称":"侯费","世界":"星辰变","部":"星辰变","战力":400000,"时间点":"海底妖修出山","处境":"侯费手上有两条互相矛盾的消息，眼下只能确认一件事，需要寻回海底洞府的星图。","专长":"黑棒","性格":"火爆好战","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要寻回海底洞府的星图，最坏的代价由谁承担？","改命点":"在海底妖修出山协助侯费作出与原经历不同的选择，追踪「黑棒」相关的后果。","开场白":"侯费在此。有人托我寻回海底洞府的星图。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"海底灵果","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"星辰变"},{"名称":"珊瑚练功棒","落点":"行囊","品阶":"紫","说明":"侯费托群友收下的珊瑚练功棒，可作行旅之用或换取当地物资。","出处":"星辰变"},{"名称":"海底破浪棒法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"星辰变"},{"名称":"惊天一棍势痕石","落点":"行囊","品阶":"金","说明":"来自星辰变的实物，侯费已示范过用法，可在旅途中取用。","出处":"星辰变"}]},{"成员ID":"9cea49d68a32","姓名":"黑羽","群昵称":"黑羽","世界":"星辰变","部":"星辰变","战力":3000000000,"时间点":"暗星界历练","处境":"黑羽打算寻回海底洞府的星图，正在安排接应的人手。","专长":"穿云枪","性格":"寡言重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起寻回海底洞府的星图。","改命点":"在暗星界历练协助黑羽作出与原经历不同的选择，追踪「穿云枪」相关的后果。","开场白":"黑羽在此。我这边正要寻回海底洞府的星图。谁有类似的经验？","封口":"散修","红包":[{"名称":"暗星负重石","落点":"行囊","品阶":"黄","说明":"黑羽托群友收下的暗星负重石，可作行旅之用或换取当地物资。","出处":"星辰变"},{"名称":"穿云枪练习枪头","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"星辰变"},{"名称":"暗星重压炼体步法","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"星辰变"},{"名称":"长枪点破空间演武晶","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"星辰变"}]},{"成员ID":"9f208aef84cb","姓名":"姜立","群昵称":"姜立","世界":"星辰变","部":"星辰变","战力":12000000000,"时间点":"神界公主","处境":"姜立收到了没有署名的旧信，信里提到了「生命神王」。","专长":"生命神王","性格":"温柔坚贞","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去寻回海底洞府的星图的信，为何带着旧识的记号？","改命点":"在神界公主协助姜立作出与原经历不同的选择，追踪「生命神王」相关的后果。","开场白":"我叫姜立。消息收到了。你认得我，还是只听过我的名字？","封口":"散修","红包":[{"名称":"飘雪城花茶","落点":"行囊","品阶":"白","说明":"沸水冲泡后香气清爽，适合结束冥想后与同伴一同饮用。","出处":"星辰变"},{"名称":"竹笛安神曲谱","落点":"辅助职业","品阶":"紫","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"星辰变"},{"名称":"雪城疗愈灵泉","落点":"行囊","品阶":"红","说明":"姜立带在身边的雪城疗愈灵泉，留作两界相识的纪念。","出处":"星辰变"},{"名称":"生命之力温养灵珠","落点":"行囊","品阶":"金","说明":"姜立托群友收下的生命之力温养灵珠，可作行旅之用或换取当地物资。","出处":"星辰变"}]},{"成员ID":"cc73b9010f46","姓名":"姜澜","群昵称":"姜澜","世界":"星辰变","部":"星辰变","战力":200000000000,"时间点":"飘雪城守望","处境":"姜澜想用北极雪酿交换异界见闻。","专长":"姜澜界","性格":"仁厚护短","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「寻回海底洞府的星图」这样的难题。","改命点":"在飘雪城守望协助姜澜作出与原经历不同的选择，追踪「姜澜界」相关的后果。","开场白":"姜澜在此。先送个见面礼如何？我这里还有北极雪酿，想换个异界故事。","封口":"散修","红包":[{"名称":"北极雪酿","落点":"行囊","品阶":"黄","说明":"来自星辰变的实物，姜澜已示范过用法，可在旅途中取用。","出处":"星辰变"},{"名称":"飘雪城观潮玉简","落点":"行囊","品阶":"紫","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"星辰变"},{"名称":"时光流速对照漏壶","落点":"行囊","品阶":"金","说明":"姜澜托群友收下的时光流速对照漏壶，可作行旅之用或换取当地物资。","出处":"星辰变"},{"名称":"姜澜界空间叠层阵样","落点":"领域","品阶":"彩","说明":"拆看相邻两层空间的折叠点，练习在自有范围内分隔冲击与回震。","出处":"星辰变"}]},{"成员ID":"969372a689b5","姓名":"秦羽","群昵称":"秦羽","世界":"星辰变","部":"星辰变","战力":1000000000000000,"时间点":"开辟宇宙后","处境":"秦羽收到了没有署名的旧信，信里提到了「流星泪」。","专长":"流星泪","性格":"执着坚韧","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去寻回海底洞府的星图的信，为何带着旧识的记号？","改命点":"在开辟宇宙后协助秦羽作出与原经历不同的选择，追踪「流星泪」相关的后果。","开场白":"秦羽。这封信提到了「流星泪」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"云雾山庄负重铁块","落点":"行囊","品阶":"黄","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"星辰变"},{"名称":"流星身法步点图","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"星辰变"},{"名称":"星辰变星云演化图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"星辰变"},{"名称":"新宇宙本源观演星盘","落点":"领域","品阶":"彩","说明":"星盘从星云初聚逐步演至星系成形，供推演自身领域的内循环。","出处":"星辰变"}]},{"成员ID":"3e507047c0f2","姓名":"尉迟雪","群昵称":"尉迟雪","世界":"莽荒纪","部":"莽荒纪","战力":3200,"时间点":"燕山养伤","处境":"尉迟雪收到了没有署名的旧信，信里提到了「尉迟氏」。","专长":"尉迟氏","性格":"温柔坚毅","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去为受困的部族开路的信，为何带着旧识的记号？","改命点":"在燕山养伤协助尉迟雪作出与原经历不同的选择，追踪「尉迟氏」相关的后果。","开场白":"诸位可以叫我尉迟雪。我只问一句，若有人请你为受困的部族开路，你会先做什么？","封口":"散修","红包":[{"名称":"西府城兽皮袄","落点":"行囊","品阶":"白","说明":"尉迟雪带在身边的西府城兽皮袄，留作两界相识的纪念。","出处":"莽荒纪"},{"名称":"幼童习射软弓","落点":"行囊","品阶":"黄","说明":"尉迟雪带在身边的幼童习射软弓，留作两界相识的纪念。","出处":"莽荒纪"},{"名称":"箭矢纠偏风羽","落点":"行囊","品阶":"紫","说明":"尉迟雪带在身边的箭矢纠偏风羽，留作两界相识的纪念。","出处":"莽荒纪"},{"名称":"尉迟氏连珠箭谱","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"莽荒纪"}]},{"成员ID":"d28656b19a5c","姓名":"纪一川","群昵称":"纪一川","世界":"莽荒纪","部":"莽荒纪","战力":3200,"时间点":"纪氏授剑","处境":"纪一川手上有两条互相矛盾的消息，眼下只能确认一件事，需要为受困的部族开路。","专长":"滴水剑","性格":"严厉慈爱","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要为受困的部族开路，最坏的代价由谁承担？","改命点":"在纪氏授剑协助纪一川作出与原经历不同的选择，追踪「滴水剑」相关的后果。","开场白":"纪一川在此。有人托我为受困的部族开路。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"西府练剑木桩","落点":"行囊","品阶":"白","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"莽荒纪"},{"名称":"双剑分心练习铃","落点":"行囊","品阶":"黄","说明":"来自莽荒纪的实物，纪一川已示范过用法，可在旅途中取用。","出处":"莽荒纪"},{"名称":"滴水穿石观剑板","落点":"行囊","品阶":"紫","说明":"来自莽荒纪的实物，纪一川已示范过用法，可在旅途中取用。","出处":"莽荒纪"},{"名称":"滴水剑法细雨纷纷式","落点":"功法","品阶":"红","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"莽荒纪"}]},{"成员ID":"40416baa1766","姓名":"北山百微","群昵称":"北山百微","世界":"莽荒纪","部":"莽荒纪","战力":32000,"时间点":"安澶城交游","处境":"北山百微打算为受困的部族开路，正在安排接应的人手。","专长":"安澶侯府","性格":"热情仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起为受困的部族开路。","改命点":"在安澶城交游协助北山百微作出与原经历不同的选择，追踪「安澶侯府」相关的后果。","开场白":"北山百微在此。我这边正要为受困的部族开路。谁有类似的经验？","封口":"散修","红包":[{"名称":"安澶城游宴帖","落点":"行囊","品阶":"白","说明":"北山百微带在身边的安澶城游宴帖，留作两界相识的纪念。","出处":"莽荒纪"},{"名称":"无忧洞雅席券","落点":"行囊","品阶":"黄","说明":"北山百微带在身边的无忧洞雅席券，留作两界相识的纪念。","出处":"莽荒纪"},{"名称":"安澶诸府交游名录","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"莽荒纪"},{"名称":"侯府奇珍竞价图鉴","落点":"辅助职业","品阶":"红","说明":"对照标记的真伪和价差，练习估价与识破交易圈套。","出处":"莽荒纪"}]},{"成员ID":"4c622d4abacd","姓名":"九莲","群昵称":"九莲","世界":"莽荒纪","部":"莽荒纪","战力":32000,"时间点":"黑白学宫历练","处境":"九莲刚听说有人准备为受困的部族开路，决定先核实细节再表态。","专长":"东延氏","性格":"理智自尊","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"为受困的部族开路的委托是真是假，谁有办法验明？","改命点":"在黑白学宫历练协助九莲作出与原经历不同的选择，追踪「东延氏」相关的后果。","开场白":"我叫九莲。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"东延氏莲花糕","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"莽荒纪"},{"名称":"黑白学宫论道笺","落点":"行囊","品阶":"黄","说明":"来自莽荒纪的实物，九莲已示范过用法，可在旅途中取用。","出处":"莽荒纪"},{"名称":"莲台御风法印","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"莽荒纪"},{"名称":"青莲护身法宝仿阵","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"莽荒纪"}]},{"成员ID":"6dbb4e90d467","姓名":"木子朔","群昵称":"木子朔","世界":"莽荒纪","部":"莽荒纪","战力":32000,"时间点":"傀儡试炼","处境":"木子朔想用傀儡关节木销交换异界见闻。","专长":"傀儡术","性格":"爽朗重义","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「为受困的部族开路」这样的难题。","改命点":"在傀儡试炼协助木子朔作出与原经历不同的选择，追踪「傀儡术」相关的后果。","开场白":"木子朔在此。先送个见面礼如何？我这里还有傀儡关节木销，想换个异界故事。","封口":"散修","红包":[{"名称":"傀儡关节木销","落点":"行囊","品阶":"黄","说明":"木子朔带在身边的傀儡关节木销，留作两界相识的纪念。","出处":"莽荒纪"},{"名称":"传音机关鸟","落点":"行囊","品阶":"紫","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"莽荒纪"},{"名称":"兽形傀儡驱动图","落点":"辅助职业","品阶":"紫","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"莽荒纪"},{"名称":"多傀儡分心操纵阵盘","落点":"精神力","品阶":"红","说明":"逐次缩小感知范围，练习集中注意力并减少力量外泄。","出处":"莽荒纪"}]},{"成员ID":"e26ec69086f4","姓名":"殿才仙人","群昵称":"殿才仙人","世界":"莽荒纪","部":"莽荒纪","战力":5000000,"时间点":"授徒时期","处境":"殿才仙人手上有两条互相矛盾的消息，眼下只能确认一件事，需要为受困的部族开路。","专长":"黑白学宫","性格":"严谨护徒","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要为受困的部族开路，最坏的代价由谁承担？","改命点":"在授徒时期协助殿才仙人作出与原经历不同的选择，追踪「黑白学宫」相关的后果。","开场白":"殿才仙人在此。有人托我为受困的部族开路。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"学宫试剑签","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"莽荒纪"},{"名称":"黑白学宫剑庐砺石","落点":"行囊","品阶":"紫","说明":"殿才仙人托群友收下的黑白学宫剑庐砺石，可作行旅之用或换取当地物资。","出处":"莽荒纪"},{"名称":"黑白图悟剑批注","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"莽荒纪"},{"名称":"五行剑意演练剑盘","落点":"精神力","品阶":"红","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"莽荒纪"}]},{"成员ID":"7d963025c2ef","姓名":"余薇","群昵称":"余薇","世界":"莽荒纪","部":"莽荒纪","战力":400000,"时间点":"转世记忆苏醒","处境":"余薇刚听说有人准备为受困的部族开路，决定先核实细节再表态。","专长":"水火之道","性格":"清冷深情","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"为受困的部族开路的委托是真是假，谁有办法验明？","改命点":"在转世记忆苏醒协助余薇作出与原经历不同的选择，追踪「水火之道」相关的后果。","开场白":"我叫余薇。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"黑白学宫道袍扣","落点":"行囊","品阶":"黄","说明":"来自莽荒纪的实物，余薇已示范过用法，可在旅途中取用。","出处":"莽荒纪"},{"名称":"双温水火盏","落点":"行囊","品阶":"紫","说明":"余薇托群友收下的双温水火盏，可作行旅之用或换取当地物资。","出处":"莽荒纪"},{"名称":"水火双莲观想图","落点":"精神力","品阶":"红","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"莽荒纪"},{"名称":"冰火相济炼神印","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"莽荒纪"}]},{"成员ID":"47823c796e18","姓名":"菩提老祖","群昵称":"菩提老祖","世界":"莽荒纪","部":"莽荒纪","战力":200000000000,"时间点":"斜月三星洞授业","处境":"菩提老祖手上有两条互相矛盾的消息，眼下只能确认一件事，需要为受困的部族开路。","专长":"方寸山","性格":"淡然护短","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要为受困的部族开路，最坏的代价由谁承担？","改命点":"在斜月三星洞授业协助菩提老祖作出与原经历不同的选择，追踪「方寸山」相关的后果。","开场白":"诸位可以叫我菩提老祖。我只问一句，若有人请你为受困的部族开路，你会先做什么？","封口":"散修","红包":[{"名称":"方寸山仙桃","落点":"行囊","品阶":"黄","说明":"菩提老祖托群友收下的方寸山仙桃，可作行旅之用或换取当地物资。","出处":"莽荒纪"},{"名称":"三星洞听道蒲团","落点":"行囊","品阶":"紫","说明":"来自莽荒纪的实物，菩提老祖已示范过用法，可在旅途中取用。","出处":"莽荒纪"},{"名称":"神仙宫择术玉签","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"莽荒纪"},{"名称":"一梦千年悟道枕","落点":"精神力","品阶":"彩","说明":"入梦后可将白日所学在梦中复练，醒时仅保留经本人验证的感悟。","出处":"莽荒纪"}]},{"成员ID":"346cd0ea5ccd","姓名":"禽火神","群昵称":"禽火神","世界":"莽荒纪","部":"莽荒纪","战力":10000000000000,"时间点":"混沌异兽时期","处境":"禽火神打算为受困的部族开路，正在安排接应的人手。","专长":"混沌源兽","性格":"单纯贪吃","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起为受困的部族开路。","改命点":"在混沌异兽时期协助禽火神作出与原经历不同的选择，追踪「混沌源兽」相关的后果。","开场白":"禽火神在此。我这边正要为受困的部族开路。谁有类似的经验？","封口":"散修","红包":[{"名称":"混沌灵果","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"莽荒纪"},{"名称":"烤熟的混沌晶石","落点":"行囊","品阶":"紫","说明":"来自莽荒纪的实物，禽火神已示范过用法，可在旅途中取用。","出处":"莽荒纪"},{"名称":"源兽吐焰余烬","落点":"行囊","品阶":"金","说明":"禽火神带在身边的源兽吐焰余烬，留作两界相识的纪念。","出处":"莽荒纪"},{"名称":"混沌源火淬炼晶核","落点":"天赋能力","品阶":"彩","说明":"借晶核里残留的冷热变化训练耐火性，循序承受更高温度，不附源兽意识。","出处":"莽荒纪"}]},{"成员ID":"de18d5d9ecf4","姓名":"纪宁","群昵称":"纪宁","世界":"莽荒纪","部":"莽荒纪","战力":1000000000000000,"时间点":"混沌宇宙掌控者","处境":"纪宁刚听说有人准备为受困的部族开路，决定先核实细节再表态。","专长":"北冥剑","性格":"坚韧专一","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"为受困的部族开路的委托是真是假，谁有办法验明？","改命点":"在混沌宇宙掌控者协助纪宁作出与原经历不同的选择，追踪「北冥剑」相关的后果。","开场白":"我叫纪宁。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"西府双剑木雕","落点":"行囊","品阶":"黄","说明":"并列木剑分别刻出两种持剑角度，练剑时可作参照。","出处":"莽荒纪"},{"名称":"摘星府练剑靶","落点":"行囊","品阶":"紫","说明":"靶心按剑尖落点留痕，可比较每次出剑的角度和偏差。","出处":"莽荒纪"},{"名称":"心剑术映心镜","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"莽荒纪"},{"名称":"终极剑道演化剑界","落点":"功法","品阶":"彩","说明":"每道剑光各解一处攻防变化，将已悟的剑招纳入自己的剑道，逐步自成剑界。","出处":"莽荒纪"}]},{"成员ID":"dcb89dbebad8","姓名":"花楹","群昵称":"花楹","世界":"仙剑奇侠传三","部":"仙剑奇侠传三","战力":3200,"时间点":"五毒兽随行","处境":"花楹想用花间蜜露交换异界见闻。","专长":"五毒兽","性格":"单纯活泼","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「封堵锁妖塔的裂缝」这样的难题。","改命点":"在五毒兽随行协助花楹作出与原经历不同的选择，追踪「五毒兽」相关的后果。","开场白":"花楹在此。先送个见面礼如何？我这里还有花间蜜露，想换个异界故事。","封口":"散修","红包":[{"名称":"花间蜜露","落点":"行囊","品阶":"白","说明":"来自仙剑奇侠传三的实物，花楹已示范过用法，可在旅途中取用。","出处":"仙剑奇侠传三"},{"名称":"五毒兽嗅辨药草包","落点":"辅助职业","品阶":"黄","说明":"从辨材到用量逐项练习，可减少配药时损耗与药性冲突。","出处":"仙剑奇侠传三"},{"名称":"祛瘴香囊","落点":"行囊","品阶":"紫","说明":"来自仙剑奇侠传三的实物，花楹已示范过用法，可在旅途中取用。","出处":"仙剑奇侠传三"},{"名称":"五毒净化灵露","落点":"行囊","品阶":"红","说明":"花楹带在身边的五毒净化灵露，留作两界相识的纪念。","出处":"仙剑奇侠传三"}]},{"成员ID":"083a629ff3dc","姓名":"唐雪见","群昵称":"唐雪见","世界":"仙剑奇侠传三","部":"仙剑奇侠传三","战力":32000,"时间点":"唐家堡出走","处境":"唐雪见收到了没有署名的旧信，信里提到了「唐门」。","专长":"唐门","性格":"刁蛮善良","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去封堵锁妖塔的裂缝的信，为何带着旧识的记号？","改命点":"在唐家堡出走协助唐雪见作出与原经历不同的选择，追踪「唐门」相关的后果。","开场白":"唐雪见。这封信提到了「唐门」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"渝州酸果脯","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"仙剑奇侠传三"},{"名称":"唐家堡蒺藜镖","落点":"行囊","品阶":"黄","说明":"唐雪见带在身边的唐家堡蒺藜镖，留作两界相识的纪念。","出处":"仙剑奇侠传三"},{"名称":"针匣簧片装配图","落点":"辅助职业","品阶":"紫","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"仙剑奇侠传三"},{"名称":"唐门暗器连发指法","落点":"功法","品阶":"红","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"仙剑奇侠传三"}]},{"成员ID":"4b44ec1e5cd2","姓名":"龙葵","群昵称":"龙葵","世界":"仙剑奇侠传三","部":"仙剑奇侠传三","战力":400000,"时间点":"魔剑出鞘","处境":"龙葵收到了没有署名的旧信，信里提到了「魔剑剑灵」。","专长":"魔剑剑灵","性格":"温柔依恋","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去封堵锁妖塔的裂缝的信，为何带着旧识的记号？","改命点":"在魔剑出鞘协助龙葵作出与原经历不同的选择，追踪「魔剑剑灵」相关的后果。","开场白":"我叫龙葵。消息收到了。你认得我，还是只听过我的名字？","封口":"散修","红包":[{"名称":"姜国织锦线","落点":"行囊","品阶":"黄","说明":"龙葵托群友收下的姜国织锦线，可作行旅之用或换取当地物资。","出处":"仙剑奇侠传三"},{"名称":"广袖流仙裙绣样","落点":"行囊","品阶":"紫","说明":"来自仙剑奇侠传三的实物，龙葵已示范过用法，可在旅途中取用。","出处":"仙剑奇侠传三"},{"名称":"红蓝双影弓术图","落点":"功法","品阶":"紫","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"仙剑奇侠传三"},{"名称":"魔剑净化纹样拓片","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"仙剑奇侠传三"}]},{"成员ID":"62d84c0408cf","姓名":"徐长卿","群昵称":"徐长卿","世界":"仙剑奇侠传三","部":"仙剑奇侠传三","战力":5000000,"时间点":"蜀山下山历练","处境":"徐长卿手上有两条互相矛盾的消息，眼下只能确认一件事，需要封堵锁妖塔的裂缝。","专长":"蜀山剑术","性格":"正直守礼","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要封堵锁妖塔的裂缝，最坏的代价由谁承担？","改命点":"在蜀山下山历练协助徐长卿作出与原经历不同的选择，追踪「蜀山剑术」相关的后果。","开场白":"徐长卿在此。有人托我封堵锁妖塔的裂缝。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"蜀山松子茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"仙剑奇侠传三"},{"名称":"下山镇邪黄符","落点":"行囊","品阶":"紫","说明":"徐长卿带在身边的下山镇邪黄符，留作两界相识的纪念。","出处":"仙剑奇侠传三"},{"名称":"御剑飞行步诀","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"仙剑奇侠传三"},{"名称":"蜀山剑阵布位令","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"仙剑奇侠传三"}]},{"成员ID":"37c9a660271a","姓名":"紫萱","群昵称":"紫萱","世界":"仙剑奇侠传三","部":"仙剑奇侠传三","战力":90000000,"时间点":"护送灵珠","处境":"紫萱打算封堵锁妖塔的裂缝，正在安排接应的人手。","专长":"女娲后人","性格":"痴情坚韧","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起封堵锁妖塔的裂缝。","改命点":"在护送灵珠协助紫萱作出与原经历不同的选择，追踪「女娲后人」相关的后果。","开场白":"诸位可以叫我紫萱。我只问一句，若有人请你封堵锁妖塔的裂缝，你会先做什么？","封口":"散修","红包":[{"名称":"苗疆染布腕带","落点":"行囊","品阶":"黄","说明":"紫萱带在身边的苗疆染布腕带，留作两界相识的纪念。","出处":"仙剑奇侠传三"},{"名称":"养蛊避虫香","落点":"行囊","品阶":"紫","说明":"紫萱托群友收下的养蛊避虫香，可作行旅之用或换取当地物资。","出处":"仙剑奇侠传三"},{"名称":"水灵护体符","落点":"行囊","品阶":"红","说明":"紫萱托群友收下的水灵护体符，可作行旅之用或换取当地物资。","出处":"仙剑奇侠传三"},{"名称":"五灵珠封印阵纹","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"仙剑奇侠传三"}]},{"成员ID":"c3107b88d1cf","姓名":"溪风","群昵称":"溪风","世界":"仙剑奇侠传三","部":"仙剑奇侠传三","战力":60,"时间点":"入魔界前","处境":"溪风刚听说有人准备封堵锁妖塔的裂缝，决定先核实细节再表态。","专长":"魔尊属下","性格":"沉默深情","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"封堵锁妖塔的裂缝的委托是真是假，谁有办法验明？","改命点":"在入魔界前协助溪风作出与原经历不同的选择，追踪「魔尊属下」相关的后果。","开场白":"我叫溪风。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"海螺口哨","落点":"行囊","品阶":"黄","说明":"吹响后声音尖亮，林间视野受阻时可用长短哨通知同伴集合或撤退。","出处":"仙剑奇侠传三"},{"名称":"渔村唱晚小调","落点":"行囊","品阶":"紫","说明":"拍子平缓，夜宿河畔时可哼给队友听，也能给初学吐纳的人打拍子。","出处":"仙剑奇侠传三"},{"名称":"海崖回声练嗓法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"仙剑奇侠传三"},{"名称":"海崖夜歌留音螺","落点":"行囊","品阶":"金","说明":"贴近耳畔能听见风声里清晰的歌声，适合练习从嘈杂环境中分辨细小动静。","出处":"仙剑奇侠传三"}]},{"成员ID":"0b9605023cd2","姓名":"水碧","群昵称":"水碧","世界":"仙剑奇侠传三","部":"仙剑奇侠传三","战力":90000000,"时间点":"守护海底城","处境":"水碧想用海底城珠贝交换异界见闻。","专长":"神界女神","性格":"执着守诺","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「封堵锁妖塔的裂缝」这样的难题。","改命点":"在守护海底城协助水碧作出与原经历不同的选择，追踪「神界女神」相关的后果。","开场白":"水碧在此。先送个见面礼如何？我这里还有海底城珠贝，想换个异界故事。","封口":"散修","红包":[{"名称":"海底城珠贝","落点":"行囊","品阶":"黄","说明":"水碧托群友收下的海底城珠贝，可作行旅之用或换取当地物资。","出处":"仙剑奇侠传三"},{"名称":"潮汐听音石","落点":"行囊","品阶":"紫","说明":"水碧托群友收下的潮汐听音石，可作行旅之用或换取当地物资。","出处":"仙剑奇侠传三"},{"名称":"沉城避水结界珠","落点":"行囊","品阶":"红","说明":"循阵纹依次注入魂力，跟同伴分守阵眼，练习在转移阵地时维持阵势。","出处":"仙剑奇侠传三"},{"名称":"海底火山镇压阵图","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"仙剑奇侠传三"}]},{"成员ID":"366f68e1c0bd","姓名":"邪剑仙","群昵称":"邪剑仙","世界":"仙剑奇侠传三","部":"仙剑奇侠传三","战力":800000000,"时间点":"破塔之后","处境":"邪剑仙收到了没有署名的旧信，信里提到了「五长老邪念」。","专长":"五长老邪念","性格":"狡诈残暴","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去封堵锁妖塔的裂缝的信，为何带着旧识的记号？","改命点":"在破塔之后协助邪剑仙作出与原经历不同的选择，追踪「五长老邪念」相关的后果。","开场白":"邪剑仙。这封信提到了「五长老邪念」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"锁妖塔碎瓦","落点":"行囊","品阶":"黄","说明":"邪剑仙托群友收下的锁妖塔碎瓦，可作行旅之用或换取当地物资。","出处":"仙剑奇侠传三"},{"名称":"五色邪气诱饵","落点":"行囊","品阶":"紫","说明":"邪剑仙带在身边的五色邪气诱饵，留作两界相识的纪念。","出处":"仙剑奇侠传三"},{"名称":"惑心幻象镜","落点":"行囊","品阶":"红","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"仙剑奇侠传三"},{"名称":"五念聚邪阵残卷","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"仙剑奇侠传三"}]},{"成员ID":"b06f4073c012","姓名":"景天","群昵称":"景天","世界":"仙剑奇侠传三","部":"仙剑奇侠传三","战力":3000000000,"时间点":"双剑决战前","处境":"景天打算封堵锁妖塔的裂缝，正在安排接应的人手。","专长":"古董鉴定","性格":"爱财仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起封堵锁妖塔的裂缝。","改命点":"在双剑决战前协助景天作出与原经历不同的选择，追踪「古董鉴定」相关的后果。","开场白":"我叫景天。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"永安当算盘珠","落点":"行囊","品阶":"黄","说明":"景天带在身边的永安当算盘珠，留作两界相识的纪念。","出处":"仙剑奇侠传三"},{"名称":"渝州古董辨伪尺","落点":"辅助职业","品阶":"紫","说明":"对照标记的真伪和价差，练习估价与识破交易圈套。","出处":"仙剑奇侠传三"},{"名称":"飞龙探云手练习囊","落点":"行囊","品阶":"红","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"仙剑奇侠传三"},{"名称":"魔剑五灵剑技谱","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"仙剑奇侠传三"}]},{"成员ID":"7bf4874db8cc","姓名":"重楼","群昵称":"重楼","世界":"仙剑奇侠传三","部":"仙剑奇侠传三","战力":12000000000,"时间点":"魔尊临凡","处境":"重楼手上有两条互相矛盾的消息，眼下只能确认一件事，需要封堵锁妖塔的裂缝。","专长":"炎波血刃","性格":"孤傲好战","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要封堵锁妖塔的裂缝，最坏的代价由谁承担？","改命点":"在魔尊临凡协助重楼作出与原经历不同的选择，追踪「炎波血刃」相关的后果。","开场白":"重楼在此。有人托我封堵锁妖塔的裂缝。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"魔界赤铜","落点":"行囊","品阶":"黄","说明":"来自仙剑奇侠传三的实物，重楼已示范过用法，可在旅途中取用。","出处":"仙剑奇侠传三"},{"名称":"炎波刃形练刀","落点":"行囊","品阶":"紫","说明":"重楼带在身边的炎波刃形练刀，留作两界相识的纪念。","出处":"仙剑奇侠传三"},{"名称":"魔气越界通行印","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"仙剑奇侠传三"},{"名称":"空间刻痕破界诀","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"仙剑奇侠传三"}]},{"成员ID":"ac3c281aeff7","姓名":"李馨","群昵称":"李馨","世界":"神印王座","部":"神印王座","战力":32000,"时间点":"骑士圣殿修行","处境":"李馨打算接应失联的猎魔团，正在安排接应的人手。","专长":"玫瑰独角兽","性格":"爽快仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起接应失联的猎魔团。","改命点":"在骑士圣殿修行协助李馨作出与原经历不同的选择，追踪「玫瑰独角兽」相关的后果。","开场白":"李馨在此。我这边正要接应失联的猎魔团。谁有类似的经验？","封口":"散修","红包":[{"名称":"玫瑰马鬃梳","落点":"行囊","品阶":"白","说明":"李馨托群友收下的玫瑰马鬃梳，可作行旅之用或换取当地物资。","出处":"神印王座"},{"名称":"圣殿骑术护膝","落点":"行囊","品阶":"黄","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"神印王座"},{"名称":"双剑骑乘交击式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"神印王座"},{"名称":"玫瑰独角兽协同冲锋谱","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"神印王座"}]},{"成员ID":"337f2b32ac16","姓名":"林鑫","群昵称":"林鑫","世界":"神印王座","部":"神印王座","战力":32000,"时间点":"猎魔团炼药","处境":"林鑫刚听说有人准备接应失联的猎魔团，决定先核实细节再表态。","专长":"心焱之火","性格":"机灵爱财","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"接应失联的猎魔团的委托是真是假，谁有办法验明？","改命点":"在猎魔团炼药协助林鑫作出与原经历不同的选择，追踪「心焱之火」相关的后果。","开场白":"诸位可以叫我林鑫。我只问一句，若有人请你接应失联的猎魔团，你会先做什么？","封口":"散修","红包":[{"名称":"魔药试剂瓶","落点":"行囊","品阶":"黄","说明":"林鑫托群友收下的魔药试剂瓶，可作行旅之用或换取当地物资。","出处":"神印王座"},{"名称":"魔力恢复丹","落点":"行囊","品阶":"紫","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"神印王座"},{"名称":"爆灵丹炼制火候表","落点":"辅助职业","品阶":"紫","说明":"对照药液颜色调整炉温，依次完成提纯、合药和成丹。","出处":"神印王座"},{"名称":"心焱之火控炉诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"神印王座"}]},{"成员ID":"e89f90236ea5","姓名":"司马仙","群昵称":"司马仙","世界":"神印王座","部":"神印王座","战力":32000,"时间点":"猎魔团初建","处境":"司马仙想用牧师加厚手套交换异界见闻。","专长":"光之大力丸","性格":"豪迈直率","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「接应失联的猎魔团」这样的难题。","改命点":"在猎魔团初建协助司马仙作出与原经历不同的选择，追踪「光之大力丸」相关的后果。","开场白":"司马仙在此。先送个见面礼如何？我这里还有牧师加厚手套，想换个异界故事。","封口":"散修","红包":[{"名称":"牧师加厚手套","落点":"行囊","品阶":"黄","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"神印王座"},{"名称":"光头牧师练杖铁环","落点":"行囊","品阶":"紫","说明":"司马仙托群友收下的光头牧师练杖铁环，可作行旅之用或换取当地物资。","出处":"神印王座"},{"名称":"近身圣光锤砸击法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"神印王座"},{"名称":"狂化牧师稳神训练图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"神印王座"}]},{"成员ID":"4a355874caba","姓名":"王原原","群昵称":"王原原","世界":"神印王座","部":"神印王座","战力":32000,"时间点":"盾战磨炼期","处境":"王原原收到了没有署名的旧信，信里提到了「巨灵神之盾」。","专长":"巨灵神之盾","性格":"刚烈勇毅","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去接应失联的猎魔团的信，为何带着旧识的记号？","改命点":"在盾战磨炼期协助王原原作出与原经历不同的选择，追踪「巨灵神之盾」相关的后果。","开场白":"王原原。这封信提到了「巨灵神之盾」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"盾带护腕","落点":"行囊","品阶":"黄","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"神印王座"},{"名称":"空银水晶碎屑","落点":"行囊","品阶":"紫","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"神印王座"},{"名称":"盾刃回旋轨迹图","落点":"功法","品阶":"紫","说明":"从姿态和气息的配合开始，逐步演练完整招式，失衡时及时收劲。","出处":"神印王座"},{"名称":"巨灵神盾镶嵌孔阵样","落点":"辅助职业","品阶":"红","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"神印王座"}]},{"成员ID":"a9aaf16dd5dd","姓名":"韩羽","群昵称":"韩羽","世界":"神印王座","部":"神印王座","战力":32000,"时间点":"立下扈从契约","处境":"韩羽打算接应失联的猎魔团，正在安排接应的人手。","专长":"扈从骑士","性格":"自律忠诚","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起接应失联的猎魔团。","改命点":"在立下扈从契约协助韩羽作出与原经历不同的选择，追踪「扈从骑士」相关的后果。","开场白":"我叫韩羽。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"扈从行囊","落点":"行囊","品阶":"黄","说明":"来自神印王座的实物，韩羽已示范过用法，可在旅途中取用。","出处":"神印王座"},{"名称":"盾骑补位旗语","落点":"行囊","品阶":"紫","说明":"韩羽带在身边的盾骑补位旗语，留作两界相识的纪念。","出处":"神印王座"},{"名称":"邪眼侦察协作铃","落点":"行囊","品阶":"紫","说明":"来自神印王座的实物，韩羽已示范过用法，可在旅途中取用。","出处":"神印王座"},{"名称":"扈从契约灵力共鸣图","落点":"功法","品阶":"红","说明":"从姿态和气息的配合开始，逐步演练完整招式，失衡时及时收劲。","出处":"神印王座"}]},{"成员ID":"13405381f678","姓名":"陈樱儿","群昵称":"陈樱儿","世界":"神印王座","部":"神印王座","战力":5000000,"时间点":"灵魂圣殿觉醒","处境":"陈樱儿手上有两条互相矛盾的消息，眼下只能确认一件事，需要接应失联的猎魔团。","专长":"生灵之门","性格":"俏皮好强","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要接应失联的猎魔团，最坏的代价由谁承担？","改命点":"在灵魂圣殿觉醒协助陈樱儿作出与原经历不同的选择，追踪「生灵之门」相关的后果。","开场白":"陈樱儿在此。有人托我接应失联的猎魔团。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"麦兜爱吃的果干","落点":"行囊","品阶":"黄","说明":"来自神印王座的实物，陈樱儿已示范过用法，可在旅途中取用。","出处":"神印王座"},{"名称":"魔晶喂养盒","落点":"行囊","品阶":"紫","说明":"陈樱儿托群友收下的魔晶喂养盒，可作行旅之用或换取当地物资。","出处":"神印王座"},{"名称":"镜像宝神猪拟形图鉴","落点":"行囊","品阶":"紫","说明":"带进魂兽森林时可作辨识参考，逐项比对外形、环境和活动痕迹。","出处":"神印王座"},{"名称":"生灵之门召唤阵摹本","落点":"领域","品阶":"红","说明":"描下阵纹以稳定本人已有的契约通道，不能跨界召人。","出处":"神印王座"}]},{"成员ID":"f0d8c74a2508","姓名":"龙星宇","群昵称":"龙星宇","世界":"神印王座","部":"神印王座","战力":90000000,"时间点":"神印骑士时期","处境":"龙星宇打算接应失联的猎魔团，正在安排接应的人手。","专长":"惩戒骑士","性格":"严厉执着","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起接应失联的猎魔团。","改命点":"在神印骑士时期协助龙星宇作出与原经历不同的选择，追踪「惩戒骑士」相关的后果。","开场白":"龙星宇在此。我这边正要接应失联的猎魔团。谁有类似的经验？","封口":"散修","红包":[{"名称":"山顶训练绑腿","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"神印王座"},{"名称":"竹剑反应练习架","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"神印王座"},{"名称":"惩戒骑士蓄势诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"神印王座"},{"名称":"神印骑士裁决剑痕","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"神印王座"}]},{"成员ID":"9ac821ba6c5a","姓名":"圣采儿","群昵称":"圣采儿","世界":"神印王座","部":"神印王座","战力":5000000,"时间点":"轮回圣女觉醒","处境":"圣采儿刚听说有人准备接应失联的猎魔团，决定先核实细节再表态。","专长":"轮回灵炉","性格":"外冷内热","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"接应失联的猎魔团的委托是真是假，谁有办法验明？","改命点":"在轮回圣女觉醒协助圣采儿作出与原经历不同的选择，追踪「轮回灵炉」相关的后果。","开场白":"我叫圣采儿。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"盲杖铃穗","落点":"行囊","品阶":"黄","说明":"来自神印王座的实物，圣采儿已示范过用法，可在旅途中取用。","出处":"神印王座"},{"名称":"无声落足软靴","落点":"行囊","品阶":"紫","说明":"圣采儿带在身边的无声落足软靴，留作两界相识的纪念。","出处":"神印王座"},{"名称":"六感封闭听风桩","落点":"行囊","品阶":"红","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"神印王座"},{"名称":"轮回剑意试炼幻境","落点":"精神力","品阶":"金","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"神印王座"}]},{"成员ID":"ca84b1f883dd","姓名":"枫秀","群昵称":"枫秀","世界":"神印王座","部":"神印王座","战力":3000000000,"时间点":"统御魔族","处境":"枫秀想用魔皇宫紫晶杯交换异界见闻。","专长":"逆天魔龙皇","性格":"霸道深情","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「接应失联的猎魔团」这样的难题。","改命点":"在统御魔族协助枫秀作出与原经历不同的选择，追踪「逆天魔龙皇」相关的后果。","开场白":"诸位可以叫我枫秀。我只问一句，若有人请你接应失联的猎魔团，你会先做什么？","封口":"散修","红包":[{"名称":"魔皇宫紫晶杯","落点":"行囊","品阶":"黄","说明":"枫秀带在身边的魔皇宫紫晶杯，留作两界相识的纪念。","出处":"神印王座"},{"名称":"魔龙禁卫令旗","落点":"行囊","品阶":"紫","说明":"枫秀带在身边的魔龙禁卫令旗，留作两界相识的纪念。","出处":"神印王座"},{"名称":"逆天魔龙威压试炼石","落点":"行囊","品阶":"红","说明":"枫秀带在身边的逆天魔龙威压试炼石，留作两界相识的纪念。","出处":"神印王座"},{"名称":"魔神皇封界阵印","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"神印王座"}]},{"成员ID":"2d5d44137d78","姓名":"龙皓晨","群昵称":"龙皓晨","世界":"神印王座","部":"神印王座","战力":800000000,"时间点":"神印王座认可后","处境":"龙皓晨收到了没有署名的旧信，信里提到了「光明之子」。","专长":"光明之子","性格":"仁厚坚毅","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去接应失联的猎魔团的信，为何带着旧识的记号？","改命点":"在神印王座认可后协助龙皓晨作出与原经历不同的选择，追踪「光明之子」相关的后果。","开场白":"龙皓晨。这封信提到了「光明之子」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"奥丁镇野菜汤","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"神印王座"},{"名称":"圣引牵引演练符","落点":"行囊","品阶":"紫","说明":"来自神印王座的实物，龙皓晨已示范过用法，可在旅途中取用。","出处":"神印王座"},{"名称":"光雨芙蓉刺剑谱","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"神印王座"},{"名称":"永恒与创造神印祝福","落点":"行囊","品阶":"金","说明":"龙皓晨带在身边的永恒与创造神印祝福，留作两界相识的纪念。","出处":"神印王座"}]},{"成员ID":"b7052b4acdfb","姓名":"冷灵灵","群昵称":"冷灵灵","世界":"全职法师","部":"全职法师","战力":8,"时间点":"青天猎所查案","处境":"有人借「青天猎所」的名头发布消息，冷灵灵正追查源头。","专长":"青天猎所","性格":"聪慧早熟","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于将妖魔引离安界，第一份消息是谁传出的？","改命点":"在青天猎所查案协助冷灵灵作出与原经历不同的选择，追踪「青天猎所」相关的后果。","开场白":"我叫冷灵灵。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"棒棒糖","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"全职法师"},{"名称":"青天猎所委托单","落点":"行囊","品阶":"白","说明":"来自全职法师的实物，冷灵灵已示范过用法，可在旅途中取用。","出处":"全职法师"},{"名称":"妖魔踪迹比对卡","落点":"行囊","品阶":"黄","说明":"来自全职法师的实物，冷灵灵已示范过用法，可在旅途中取用。","出处":"全职法师"},{"名称":"连环委托线索推演册","落点":"辅助职业","品阶":"紫","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"全职法师"}]},{"成员ID":"7b1af2dc09d9","姓名":"艾图图","群昵称":"艾图图","世界":"全职法师","部":"全职法师","战力":3200,"时间点":"明珠学府修习","处境":"艾图图想用明珠食堂饭票交换异界见闻。","专长":"明珠学府","性格":"活泼爱闹","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「将妖魔引离安界」这样的难题。","改命点":"在明珠学府修习协助艾图图作出与原经历不同的选择，追踪「明珠学府」相关的后果。","开场白":"艾图图在此。先送个见面礼如何？我这里还有明珠食堂饭票，想换个异界故事。","封口":"散修","红包":[{"名称":"明珠食堂饭票","落点":"行囊","品阶":"白","说明":"艾图图带在身边的明珠食堂饭票，留作两界相识的纪念。","出处":"全职法师"},{"名称":"斗兽大赛观赛望远镜","落点":"行囊","品阶":"黄","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"全职法师"},{"名称":"新生挑战赛情报本","落点":"辅助职业","品阶":"紫","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"全职法师"},{"名称":"新生斗兽赛分组战术图","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"全职法师"}]},{"成员ID":"cc23d75ed00e","姓名":"牧奴娇","群昵称":"牧奴娇","世界":"全职法师","部":"全职法师","战力":3200,"时间点":"主校区修炼","处境":"牧奴娇打算将妖魔引离安界，正在安排接应的人手。","专长":"植物系","性格":"自律好强","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起将妖魔引离安界。","改命点":"在主校区修炼协助牧奴娇作出与原经历不同的选择，追踪「植物系」相关的后果。","开场白":"牧奴娇在此。我这边正要将妖魔引离安界。谁有类似的经验？","封口":"散修","红包":[{"名称":"青校区花种","落点":"行囊","品阶":"白","说明":"牧奴娇托群友收下的青校区花种，可作行旅之用或换取当地物资。","出处":"全职法师"},{"名称":"风轨闪避标线","落点":"功法","品阶":"黄","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"全职法师"},{"名称":"毒藤布场种囊","落点":"行囊","品阶":"紫","说明":"牧奴娇带在身边的毒藤布场种囊，留作两界相识的纪念。","出处":"全职法师"},{"名称":"坤之林围困星图","落点":"行囊","品阶":"红","说明":"标出了可供停驻的地点与险处，出发前须核对沿途变化。","出处":"全职法师"}]},{"成员ID":"e1582f210c4e","姓名":"唐月","群昵称":"唐月","世界":"全职法师","部":"全职法师","战力":32000,"时间点":"审判会行动","处境":"唐月刚听说有人准备将妖魔引离安界，决定先核实细节再表态。","专长":"暗影系","性格":"成熟果断","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"将妖魔引离安界的委托是真是假，谁有办法验明？","改命点":"在审判会行动协助唐月作出与原经历不同的选择，追踪「暗影系」相关的后果。","开场白":"我叫唐月。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"杭州桂花糕","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"全职法师"},{"名称":"玄蛇鳞纹书签","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"全职法师"},{"名称":"遁影追踪步点图","落点":"辅助职业","品阶":"紫","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"全职法师"},{"名称":"暗影火焰伏击星图","落点":"行囊","品阶":"红","说明":"标出了可供停驻的地点与险处，出发前须核对沿途变化。","出处":"全职法师"}]},{"成员ID":"b2499a375f62","姓名":"蒋少絮","群昵称":"蒋少絮","世界":"全职法师","部":"全职法师","战力":32000,"时间点":"国府历练","处境":"蒋少絮想用国府旅行相册交换异界见闻。","专长":"心灵系","性格":"大胆聪颖","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「将妖魔引离安界」这样的难题。","改命点":"在国府历练协助蒋少絮作出与原经历不同的选择，追踪「心灵系」相关的后果。","开场白":"蒋少絮在此。先送个见面礼如何？我这里还有国府旅行相册，想换个异界故事。","封口":"散修","红包":[{"名称":"国府旅行相册","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"全职法师"},{"名称":"妖兽足迹速写卡","落点":"行囊","品阶":"黄","说明":"来自全职法师的实物，蒋少絮已示范过用法，可在旅途中取用。","出处":"全职法师"},{"名称":"心灵安抚音叉","落点":"精神力","品阶":"紫","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"全职法师"},{"名称":"群体心灵涟漪星图","落点":"行囊","品阶":"红","说明":"标出了可供停驻的地点与险处，出发前须核对沿途变化。","出处":"全职法师"}]},{"成员ID":"e8b224bb97aa","姓名":"张小侯","群昵称":"张小侯","世界":"全职法师","部":"全职法师","战力":32000,"时间点":"军部历练","处境":"张小侯打算将妖魔引离安界，正在安排接应的人手。","专长":"风系军法师","性格":"勇敢忠诚","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起将妖魔引离安界。","改命点":"在军部历练协助张小侯作出与原经历不同的选择，追踪「风系军法师」相关的后果。","开场白":"诸位可以叫我张小侯。我只问一句，若有人请你将妖魔引离安界，你会先做什么？","封口":"散修","红包":[{"名称":"秦岭行军水壶","落点":"行囊","品阶":"白","说明":"张小侯带在身边的秦岭行军水壶，留作两界相识的纪念。","出处":"全职法师"},{"名称":"军部风向标","落点":"行囊","品阶":"黄","说明":"张小侯托群友收下的军部风向标，可作行旅之用或换取当地物资。","出处":"全职法师"},{"名称":"风轨探路靴","落点":"行囊","品阶":"紫","说明":"张小侯托群友收下的风轨探路靴，可作行旅之用或换取当地物资。","出处":"全职法师"},{"名称":"秦岭风土双系穿行图","落点":"功法","品阶":"红","说明":"从姿态和气息的配合开始，逐步演练完整招式，失衡时及时收劲。","出处":"全职法师"}]},{"成员ID":"b6deb589397f","姓名":"赵满延","群昵称":"赵满延","世界":"全职法师","部":"全职法师","战力":400000,"时间点":"国府守护期","处境":"赵满延打算将妖魔引离安界，正在安排接应的人手。","专长":"防御魔法","性格":"风流仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起将妖魔引离安界。","改命点":"在国府守护期协助赵满延作出与原经历不同的选择，追踪「防御魔法」相关的后果。","开场白":"我叫赵满延。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"赵氏金卡套","落点":"行囊","品阶":"黄","说明":"赵满延托群友收下的赵氏金卡套，可作行旅之用或换取当地物资。","出处":"全职法师"},{"名称":"防御魔具保养蜡","落点":"功法","品阶":"紫","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"全职法师"},{"名称":"水御光佑叠阵图","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"全职法师"},{"名称":"霸下图腾印记拓本","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"全职法师"}]},{"成员ID":"c1a2c425523a","姓名":"叶心夏","群昵称":"叶心夏","世界":"全职法师","部":"全职法师","战力":400000,"时间点":"帕特农修行","处境":"叶心夏收到了没有署名的旧信，信里提到了「治愈系」。","专长":"治愈系","性格":"温柔坚强","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去将妖魔引离安界的信，为何带着旧识的记号？","改命点":"在帕特农修行协助叶心夏作出与原经历不同的选择，追踪「治愈系」相关的后果。","开场白":"叶心夏。这封信提到了「治愈系」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"帕特农花茶","落点":"行囊","品阶":"白","说明":"沸水冲泡后香气清爽，适合结束冥想后与同伴一同饮用。","出处":"全职法师"},{"名称":"治愈祈愿花环","落点":"行囊","品阶":"紫","说明":"叶心夏带在身边的治愈祈愿花环，留作两界相识的纪念。","出处":"全职法师"},{"名称":"心灵安抚琴谱","落点":"辅助职业","品阶":"紫","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"全职法师"},{"名称":"神女殿群体治愈星座图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"全职法师"}]},{"成员ID":"ac11170a3be7","姓名":"穆宁雪","群昵称":"穆宁雪","世界":"全职法师","部":"全职法师","战力":32000,"时间点":"冰弓觉醒","处境":"穆宁雪刚听说有人准备将妖魔引离安界，决定先核实细节再表态。","专长":"冰晶刹弓","性格":"冷静坚毅","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"将妖魔引离安界的委托是真是假，谁有办法验明？","改命点":"在冰弓觉醒协助穆宁雪作出与原经历不同的选择，追踪「冰晶刹弓」相关的后果。","开场白":"穆宁雪。先别急着说我是谁。群里有几个人听过「冰晶刹弓」？","封口":"散修","红包":[{"名称":"博城雪花坠","落点":"行囊","品阶":"黄","说明":"穆宁雪托群友收下的博城雪花坠，可作行旅之用或换取当地物资。","出处":"全职法师"},{"名称":"冰系控温护指","落点":"行囊","品阶":"紫","说明":"穆宁雪带在身边的冰系控温护指，留作两界相识的纪念。","出处":"全职法师"},{"名称":"冰锁封路星图","落点":"行囊","品阶":"红","说明":"标出了可供停驻的地点与险处，出发前须核对沿途变化。","出处":"全职法师"},{"名称":"冰晶刹弓寒气凝箭图","落点":"功法","品阶":"金","说明":"将寒气凝成箭形，先稳住箭身再练开弓时机。","出处":"全职法师"}]},{"成员ID":"47aadbd4e716","姓名":"莫凡","群昵称":"莫凡","世界":"全职法师","部":"全职法师","战力":55000000,"时间点":"超阶法师时期","处境":"莫凡刚听说有人准备将妖魔引离安界，决定先核实细节再表态。","专长":"天生双系","性格":"不羁护短","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"将妖魔引离安界的委托是真是假，谁有办法验明？","改命点":"在超阶法师时期协助莫凡作出与原经历不同的选择，追踪「天生双系」相关的后果。","开场白":"我叫莫凡。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"老狼口粮","落点":"行囊","品阶":"黄","说明":"来自全职法师的实物，莫凡已示范过用法，可在旅途中取用。","出处":"全职法师"},{"名称":"雷火双系练习靶","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"全职法师"},{"名称":"烈拳霹雳连招图","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"全职法师"},{"名称":"多系魔法轮转演练星盘","落点":"行囊","品阶":"金","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"全职法师"}]},{"成员ID":"a930fa8469fa","姓名":"陈果","群昵称":"陈果","世界":"全职高手","部":"全职高手","战力":8,"时间点":"兴欣开业","处境":"陈果想用兴欣网吧通宵券交换异界见闻。","专长":"逐烟霞","性格":"热情直率","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「复盘公会赛的战术漏洞」这样的难题。","改命点":"在兴欣开业协助陈果作出与原经历不同的选择，追踪「逐烟霞」相关的后果。","开场白":"陈果在此。先送个见面礼如何？我这里还有兴欣网吧通宵券，想换个异界故事。","封口":"散修","红包":[{"名称":"兴欣网吧通宵券","落点":"行囊","品阶":"白","说明":"来自全职高手的实物，陈果已示范过用法，可在旅途中取用。","出处":"全职高手"},{"名称":"逐烟霞同款鼠标垫","落点":"行囊","品阶":"白","说明":"陈果托群友收下的逐烟霞同款鼠标垫，可作行旅之用或换取当地物资。","出处":"全职高手"},{"名称":"枪炮师刷图路线单","落点":"行囊","品阶":"黄","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"全职高手"},{"名称":"新区网吧联赛筹办簿","落点":"辅助职业","品阶":"紫","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"全职高手"}]},{"成员ID":"5f1195cd7c4d","姓名":"包荣兴","群昵称":"包荣兴","世界":"全职高手","部":"全职高手","战力":8,"时间点":"流氓入队","处境":"包荣兴打算复盘公会赛的战术漏洞，正在安排接应的人手。","专长":"包子入侵","性格":"跳脱仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起复盘公会赛的战术漏洞。","改命点":"在流氓入队协助包荣兴作出与原经历不同的选择，追踪「包子入侵」相关的后果。","开场白":"包荣兴在此。我这边正要复盘公会赛的战术漏洞。谁有类似的经验？","封口":"散修","红包":[{"名称":"星座贴纸","落点":"行囊","品阶":"白","说明":"来自全职高手的实物，包荣兴已示范过用法，可在旅途中取用。","出处":"全职高手"},{"名称":"板砖造型抱枕","落点":"行囊","品阶":"白","说明":"包荣兴带在身边的板砖造型抱枕，留作两界相识的纪念。","出处":"全职高手"},{"名称":"流氓抛沙偷袭录像","落点":"行囊","品阶":"黄","说明":"逐帧回看动作和站位，在训练场复现关键一刻，找出自己慢了哪一步。","出处":"全职高手"},{"名称":"乱战脱身冷门连招表","落点":"功法","品阶":"紫","说明":"从姿态和气息的配合开始，逐步演练完整招式，失衡时及时收劲。","出处":"全职高手"}]},{"成员ID":"e5b8ad6195ed","姓名":"唐柔","群昵称":"唐柔","世界":"全职高手","部":"全职高手","战力":8,"时间点":"兴欣新人期","处境":"有人借「寒烟柔」的名头发布消息，唐柔正追查源头。","专长":"寒烟柔","性格":"执着好胜","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于复盘公会赛的战术漏洞，第一份消息是谁传出的？","改命点":"在兴欣新人期协助唐柔作出与原经历不同的选择，追踪「寒烟柔」相关的后果。","开场白":"诸位可以叫我唐柔。我只问一句，若有人请你复盘公会赛的战术漏洞，你会先做什么？","封口":"散修","红包":[{"名称":"指力练习球","落点":"行囊","品阶":"白","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"全职高手"},{"名称":"钢琴节拍训练谱","落点":"辅助职业","品阶":"白","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"全职高手"},{"名称":"寒烟柔龙牙起手录像","落点":"行囊","品阶":"黄","说明":"逐帧回看动作和站位，在训练场复现关键一刻，找出自己慢了哪一步。","出处":"全职高手"},{"名称":"竞技场连败复练清单","落点":"辅助职业","品阶":"紫","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"全职高手"}]},{"成员ID":"176d50da64f7","姓名":"苏沐橙","群昵称":"苏沐橙","世界":"全职高手","部":"全职高手","战力":8,"时间点":"转入兴欣后","处境":"苏沐橙收到了没有署名的旧信，信里提到了「沐雨橙风」。","专长":"沐雨橙风","性格":"温柔坚韧","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去复盘公会赛的战术漏洞的信，为何带着旧识的记号？","改命点":"在转入兴欣后协助苏沐橙作出与原经历不同的选择，追踪「沐雨橙风」相关的后果。","开场白":"苏沐橙。这封信提到了「沐雨橙风」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"嗑剧瓜子","落点":"行囊","品阶":"白","说明":"来自全职高手的实物，苏沐橙已示范过用法，可在旅途中取用。","出处":"全职高手"},{"名称":"沐雨橙风签名海报","落点":"行囊","品阶":"白","说明":"苏沐橙托群友收下的沐雨橙风签名海报，可作行旅之用或换取当地物资。","出处":"全职高手"},{"名称":"枪炮师飞炮落点图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"全职高手"},{"名称":"屏风炮策应对局精讲","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"全职高手"}]},{"成员ID":"ccd3ec97ec19","姓名":"喻文州","群昵称":"喻文州","世界":"全职高手","部":"全职高手","战力":8,"时间点":"蓝雨队长","处境":"喻文州打算复盘公会赛的战术漏洞，正在安排接应的人手。","专长":"索克萨尔","性格":"温和缜密","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起复盘公会赛的战术漏洞。","改命点":"在蓝雨队长协助喻文州作出与原经历不同的选择，追踪「索克萨尔」相关的后果。","开场白":"喻文州在此。我这边正要复盘公会赛的战术漏洞。谁有类似的经验？","封口":"散修","红包":[{"名称":"蓝雨队徽手帕","落点":"行囊","品阶":"白","说明":"喻文州带在身边的蓝雨队徽手帕，留作两界相识的纪念。","出处":"全职高手"},{"名称":"低手速节奏练习表","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"全职高手"},{"名称":"六星光牢预判图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"全职高手"},{"名称":"术士牵制与剑客掩护复盘","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"全职高手"}]},{"成员ID":"60773fbb3f68","姓名":"韩文清","群昵称":"韩文清","世界":"全职高手","部":"全职高手","战力":8,"时间点":"霸图队长","处境":"韩文清刚听说有人准备复盘公会赛的战术漏洞，决定先核实细节再表态。","专长":"大漠孤烟","性格":"强硬执着","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"复盘公会赛的战术漏洞的委托是真是假，谁有办法验明？","改命点":"在霸图队长协助韩文清作出与原经历不同的选择，追踪「大漠孤烟」相关的后果。","开场白":"我叫韩文清。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"霸图训练毛巾","落点":"行囊","品阶":"白","说明":"韩文清带在身边的霸图训练毛巾，留作两界相识的纪念。","出处":"全职高手"},{"名称":"拳法家贴腕带","落点":"行囊","品阶":"黄","说明":"先以腰胯带动肩臂，再把魂力送到掌指，练习近身时用短劲破坏对方重心。","出处":"全职高手"},{"名称":"大漠孤烟近身压制录像","落点":"行囊","品阶":"黄","说明":"逐帧回看动作和站位，在训练场复现关键一刻，找出自己慢了哪一步。","出处":"全职高手"},{"名称":"老将体能分配训练表","落点":"辅助职业","品阶":"紫","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"全职高手"}]},{"成员ID":"606214a6507f","姓名":"黄少天","群昵称":"黄少天","世界":"全职高手","部":"全职高手","战力":8,"时间点":"剑圣当打年","处境":"黄少天刚听说有人准备复盘公会赛的战术漏洞，决定先核实细节再表态。","专长":"夜雨声烦","性格":"健谈敏锐","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"复盘公会赛的战术漏洞的委托是真是假，谁有办法验明？","改命点":"在剑圣当打年协助黄少天作出与原经历不同的选择，追踪「夜雨声烦」相关的后果。","开场白":"黄少天。先别急着说我是谁。群里有几个人听过「夜雨声烦」？","封口":"散修","红包":[{"名称":"蓝雨青训喉糖","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"全职高手"},{"名称":"夜雨声烦语音包","落点":"行囊","品阶":"白","说明":"来自全职高手的实物，黄少天已示范过用法，可在旅途中取用。","出处":"全职高手"},{"名称":"剑影步真身辨位图","落点":"天赋能力","品阶":"黄","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"全职高手"},{"名称":"机会主义者切入逐帧讲解","落点":"行囊","品阶":"紫","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"全职高手"}]},{"成员ID":"bb99502ec332","姓名":"王杰希","群昵称":"王杰希","世界":"全职高手","部":"全职高手","战力":8,"时间点":"微草队长","处境":"王杰希刚听说有人准备复盘公会赛的战术漏洞，决定先核实细节再表态。","专长":"王不留行","性格":"沉稳善变","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"复盘公会赛的战术漏洞的委托是真是假，谁有办法验明？","改命点":"在微草队长协助王杰希作出与原经历不同的选择，追踪「王不留行」相关的后果。","开场白":"王杰希。先别急着说我是谁。群里有几个人听过「王不留行」？","封口":"散修","红包":[{"名称":"微草纪念书签","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"全职高手"},{"名称":"扫帚飞行轨迹纸","落点":"行囊","品阶":"白","说明":"来自全职高手的实物，王杰希已示范过用法，可在旅途中取用。","出处":"全职高手"},{"名称":"魔道学者变向练习录像","落点":"行囊","品阶":"黄","说明":"逐帧回看动作和站位，在训练场复现关键一刻，找出自己慢了哪一步。","出处":"全职高手"},{"名称":"魔术师打法与团队配合拆解","落点":"辅助职业","品阶":"紫","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"全职高手"}]},{"成员ID":"b3f9d6f06a10","姓名":"周泽楷","群昵称":"周泽楷","世界":"全职高手","部":"全职高手","战力":8,"时间点":"轮回队长","处境":"有人借「一枪穿云」的名头发布消息，周泽楷正追查源头。","专长":"一枪穿云","性格":"腼腆专注","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于复盘公会赛的战术漏洞，第一份消息是谁传出的？","改命点":"在轮回队长协助周泽楷作出与原经历不同的选择，追踪「一枪穿云」相关的后果。","开场白":"我叫周泽楷。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"轮回广告明信片","落点":"行囊","品阶":"白","说明":"来自全职高手的实物，周泽楷已示范过用法，可在旅途中取用。","出处":"全职高手"},{"名称":"双枪准星训练卡","落点":"行囊","品阶":"白","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"全职高手"},{"名称":"一枪穿云飞枪走位图","落点":"辅助职业","品阶":"黄","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"全职高手"},{"名称":"枪体术近战慢放录像","落点":"辅助职业","品阶":"紫","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"全职高手"}]},{"成员ID":"b0229c7782c8","姓名":"叶修","群昵称":"叶修","世界":"全职高手","部":"全职高手","战力":8,"时间点":"君莫笑重返联赛","处境":"叶修手上有两条互相矛盾的消息，眼下只能确认一件事，需要复盘公会赛的战术漏洞。","专长":"千机伞","性格":"从容毒舌","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要复盘公会赛的战术漏洞，最坏的代价由谁承担？","改命点":"在君莫笑重返联赛协助叶修作出与原经历不同的选择，追踪「千机伞」相关的后果。","开场白":"诸位可以叫我叶修。我只问一句，若有人请你复盘公会赛的战术漏洞，你会先做什么？","封口":"散修","红包":[{"名称":"兴欣前台泡面","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"全职高手"},{"名称":"退役键帽纪念盒","落点":"行囊","品阶":"白","说明":"来自全职高手的实物，叶修已示范过用法，可在旅途中取用。","出处":"全职高手"},{"名称":"千机伞形态折纸图","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"全职高手"},{"名称":"散人快打衔接训练录像","落点":"辅助职业","品阶":"紫","说明":"附有实例和复盘时的批注，可照此安排演练，逐项校正失误。","出处":"全职高手"}]},{"成员ID":"3ade848f3319","姓名":"江厌离","群昵称":"江厌离","世界":"魔道祖师","部":"魔道祖师","战力":8,"时间点":"莲花坞团聚时","处境":"江厌离收到了没有署名的旧信，信里提到了「莲藕排骨汤」。","专长":"莲藕排骨汤","性格":"温柔包容","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去化解义庄的怨气的信，为何带着旧识的记号？","改命点":"在莲花坞团聚时协助江厌离作出与原经历不同的选择，追踪「莲藕排骨汤」相关的后果。","开场白":"江厌离。这封信提到了「莲藕排骨汤」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"云梦鲜莲子","落点":"行囊","品阶":"白","说明":"江厌离托群友收下的云梦鲜莲子，可作行旅之用或换取当地物资。","出处":"魔道祖师"},{"名称":"剥好的菱角","落点":"行囊","品阶":"白","说明":"江厌离托群友收下的剥好的菱角，可作行旅之用或换取当地物资。","出处":"魔道祖师"},{"名称":"莲花坞煨汤砂锅","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"魔道祖师"},{"名称":"莲藕排骨汤家传火候","落点":"辅助职业","品阶":"紫","说明":"排骨先焯，莲藕后下，循着汤色调整火候，熬到骨香入藕而不散。","出处":"魔道祖师"}]},{"成员ID":"50940cfd3805","姓名":"聂怀桑","群昵称":"聂怀桑","世界":"魔道祖师","部":"魔道祖师","战力":60,"时间点":"怀桑求学时","处境":"聂怀桑手上有两条互相矛盾的消息，眼下只能确认一件事，需要化解义庄的怨气。","专长":"折扇","性格":"隐忍善谋","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要化解义庄的怨气，最坏的代价由谁承担？","改命点":"在怀桑求学时协助聂怀桑作出与原经历不同的选择，追踪「折扇」相关的后果。","开场白":"我叫聂怀桑。先别急着答应。事情要是出了岔子，谁来接应？","封口":"散修","红包":[{"名称":"清河斗雀哨","落点":"行囊","品阶":"白","说明":"聂怀桑托群友收下的清河斗雀哨，可作行旅之用或换取当地物资。","出处":"魔道祖师"},{"名称":"清河暗纹扇套","落点":"行囊","品阶":"白","说明":"聂怀桑带在身边的清河暗纹扇套，留作两界相识的纪念。","出处":"魔道祖师"},{"名称":"山水折扇画样","落点":"行囊","品阶":"黄","说明":"聂怀桑带在身边的山水折扇画样，留作两界相识的纪念。","出处":"魔道祖师"},{"名称":"名家扇面真伪对照册","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"魔道祖师"}]},{"成员ID":"78d38537d1b6","姓名":"蓝思追","群昵称":"蓝思追","世界":"魔道祖师","部":"魔道祖师","战力":300,"时间点":"蓝氏夜猎","处境":"蓝思追想用彩衣镇枇杷交换异界见闻。","专长":"问灵","性格":"谦和细心","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「化解义庄的怨气」这样的难题。","改命点":"在蓝氏夜猎协助蓝思追作出与原经历不同的选择，追踪「问灵」相关的后果。","开场白":"蓝思追在此。先送个见面礼如何？我这里还有彩衣镇枇杷，想换个异界故事。","封口":"散修","红包":[{"名称":"彩衣镇枇杷","落点":"行囊","品阶":"白","说明":"蓝思追托群友收下的彩衣镇枇杷，可作行旅之用或换取当地物资。","出处":"魔道祖师"},{"名称":"夜猎招魂旗样","落点":"行囊","品阶":"黄","说明":"蓝思追带在身边的夜猎招魂旗样，留作两界相识的纪念。","出处":"魔道祖师"},{"名称":"姑苏琴语对照谱","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"魔道祖师"},{"名称":"问灵应答入门曲","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"魔道祖师"}]},{"成员ID":"be2d9a2e789a","姓名":"金凌","群昵称":"金凌","世界":"魔道祖师","部":"魔道祖师","战力":300,"时间点":"初次夜猎","处境":"金凌收到了没有署名的旧信，信里提到了「岁华剑」。","专长":"岁华剑","性格":"骄傲心软","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去化解义庄的怨气的信，为何带着旧识的记号？","改命点":"在初次夜猎协助金凌作出与原经历不同的选择，追踪「岁华剑」相关的后果。","开场白":"金凌。这封信提到了「岁华剑」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"仙子磨牙棒","落点":"行囊","品阶":"白","说明":"金凌托群友收下的仙子磨牙棒，可作行旅之用或换取当地物资。","出处":"魔道祖师"},{"名称":"金星雪浪箭囊","落点":"行囊","品阶":"黄","说明":"金凌带在身边的金星雪浪箭囊，留作两界相识的纪念。","出处":"魔道祖师"},{"名称":"缚仙网收放图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"魔道祖师"},{"名称":"灵犬追祟训练哨谱","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"魔道祖师"}]},{"成员ID":"acf977cfc96a","姓名":"金光瑶","群昵称":"金光瑶","世界":"魔道祖师","部":"魔道祖师","战力":3200,"时间点":"敛芳尊掌权","处境":"金光瑶手上有两条互相矛盾的消息，眼下只能确认一件事，需要化解义庄的怨气。","专长":"恨生剑","性格":"圆滑隐忍","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要化解义庄的怨气，最坏的代价由谁承担？","改命点":"在敛芳尊掌权协助金光瑶作出与原经历不同的选择，追踪「恨生剑」相关的后果。","开场白":"我叫金光瑶。先别急着答应。事情要是出了岔子，谁来接应？","封口":"散修","红包":[{"名称":"金麟台轻纱帽","落点":"行囊","品阶":"白","说明":"金光瑶带在身边的金麟台轻纱帽，留作两界相识的纪念。","出处":"魔道祖师"},{"名称":"清谈会座次笺","落点":"行囊","品阶":"黄","说明":"金光瑶带在身边的清谈会座次笺，留作两界相识的纪念。","出处":"魔道祖师"},{"名称":"恨生软剑藏锋图","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"魔道祖师"},{"名称":"瞭望台联防巡查图","落点":"行囊","品阶":"红","说明":"标出了可供停驻的地点与险处，出发前须核对沿途变化。","出处":"魔道祖师"}]},{"成员ID":"1b2b78f20cf5","姓名":"江澄","群昵称":"江澄","世界":"魔道祖师","部":"魔道祖师","战力":32000,"时间点":"重建莲花坞","处境":"江澄手上有两条互相矛盾的消息，眼下只能确认一件事，需要化解义庄的怨气。","专长":"紫电","性格":"嘴硬要强","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要化解义庄的怨气，最坏的代价由谁承担？","改命点":"在重建莲花坞协助江澄作出与原经历不同的选择，追踪「紫电」相关的后果。","开场白":"江澄在此。有人托我化解义庄的怨气。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"云梦莲蓬","落点":"行囊","品阶":"白","说明":"来自魔道祖师的实物，江澄已示范过用法，可在旅途中取用。","出处":"魔道祖师"},{"名称":"莲花坞校场长鞭","落点":"行囊","品阶":"黄","说明":"来自魔道祖师的实物，江澄已示范过用法，可在旅途中取用。","出处":"魔道祖师"},{"名称":"江氏水上追击剑路","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"魔道祖师"},{"名称":"紫电缚敌鞭法木桩图","落点":"行囊","品阶":"红","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"魔道祖师"}]},{"成员ID":"b20dd44a0b70","姓名":"蓝曦臣","群昵称":"蓝曦臣","世界":"魔道祖师","部":"魔道祖师","战力":32000,"时间点":"泽芜君时期","处境":"蓝曦臣打算化解义庄的怨气，正在安排接应的人手。","专长":"裂冰","性格":"温润宽厚","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起化解义庄的怨气。","改命点":"在泽芜君时期协助蓝曦臣作出与原经历不同的选择，追踪「裂冰」相关的后果。","开场白":"诸位可以叫我蓝曦臣。我只问一句，若有人请你化解义庄的怨气，你会先做什么？","封口":"散修","红包":[{"名称":"寒室清茗","落点":"行囊","品阶":"白","说明":"来自魔道祖师的实物，蓝曦臣已示范过用法，可在旅途中取用。","出处":"魔道祖师"},{"名称":"白玉箫指法笺","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"魔道祖师"},{"名称":"裂冰合奏分谱","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"魔道祖师"},{"名称":"清心音安神曲谱","落点":"辅助职业","品阶":"红","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"魔道祖师"}]},{"成员ID":"2ea25f7127c9","姓名":"聂明玦","群昵称":"聂明玦","世界":"魔道祖师","部":"魔道祖师","战力":32000,"时间点":"赤锋尊时期","处境":"聂明玦刚听说有人准备化解义庄的怨气，决定先核实细节再表态。","专长":"霸下刀","性格":"刚直嫉恶","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"化解义庄的怨气的委托是真是假，谁有办法验明？","改命点":"在赤锋尊时期协助聂明玦作出与原经历不同的选择，追踪「霸下刀」相关的后果。","开场白":"我叫聂明玦。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"清河烈酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"魔道祖师"},{"名称":"不净世重刀木胚","落点":"行囊","品阶":"黄","说明":"来自魔道祖师的实物，聂明玦已示范过用法，可在旅途中取用。","出处":"魔道祖师"},{"名称":"聂氏军阵破围法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"魔道祖师"},{"名称":"霸下刀势斩痕拓片","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"魔道祖师"}]},{"成员ID":"a4ff5c37bba9","姓名":"蓝忘机","群昵称":"蓝忘机","世界":"魔道祖师","部":"魔道祖师","战力":32000,"时间点":"含光君问灵","处境":"蓝忘机想用云深兔纹灯交换异界见闻。","专长":"避尘剑","性格":"克己深情","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「化解义庄的怨气」这样的难题。","改命点":"在含光君问灵协助蓝忘机作出与原经历不同的选择，追踪「避尘剑」相关的后果。","开场白":"蓝忘机在此。先送个见面礼如何？我这里还有云深兔纹灯，想换个异界故事。","封口":"散修","红包":[{"名称":"云深兔纹灯","落点":"行囊","品阶":"白","说明":"蓝忘机托群友收下的云深兔纹灯，可作行旅之用或换取当地物资。","出处":"魔道祖师"},{"名称":"姑苏琴弦养护膏","落点":"行囊","品阶":"黄","说明":"来自魔道祖师的实物，蓝忘机已示范过用法，可在旅途中取用。","出处":"魔道祖师"},{"名称":"避尘御剑指法图","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"魔道祖师"},{"名称":"忘机琴问灵指法全谱","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"魔道祖师"}]},{"成员ID":"9a4254fd19a5","姓名":"魏无羡","群昵称":"魏无羡","世界":"魔道祖师","部":"魔道祖师","战力":400000,"时间点":"夷陵老祖时期","处境":"魏无羡收到了没有署名的旧信，信里提到了「陈情笛」。","专长":"陈情笛","性格":"洒脱重义","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去化解义庄的怨气的信，为何带着旧识的记号？","改命点":"在夷陵老祖时期协助魏无羡作出与原经历不同的选择，追踪「陈情笛」相关的后果。","开场白":"魏无羡。这封信提到了「陈情笛」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"云梦辣椒酱","落点":"行囊","品阶":"黄","说明":"魏无羡托群友收下的云梦辣椒酱，可作行旅之用或换取当地物资。","出处":"魔道祖师"},{"名称":"风邪盘试制件","落点":"行囊","品阶":"紫","说明":"魏无羡带在身边的风邪盘试制件，留作两界相识的纪念。","出处":"魔道祖师"},{"名称":"招阴旗绘法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"魔道祖师"},{"名称":"乱葬岗驱怨笛谱","落点":"辅助职业","品阶":"红","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"魔道祖师"}]},{"成员ID":"69294bae2832","姓名":"半月","群昵称":"半月","世界":"天官赐福","部":"天官赐福","战力":3200,"时间点":"半月关守候","处境":"半月刚听说有人准备查明失踪香客的去处，决定先核实细节再表态。","专长":"蝎尾蛇","性格":"沉静善良","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查明失踪香客的去处的委托是真是假，谁有办法验明？","改命点":"在半月关守候协助半月作出与原经历不同的选择，追踪「蝎尾蛇」相关的后果。","开场白":"我叫半月。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"半月国干饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"天官赐福"},{"名称":"戈壁善月草","落点":"行囊","品阶":"黄","说明":"半月托群友收下的戈壁善月草，可作行旅之用或换取当地物资。","出处":"天官赐福"},{"名称":"蝎尾蛇避险哨","落点":"行囊","品阶":"紫","说明":"半月带在身边的蝎尾蛇避险哨，留作两界相识的纪念。","出处":"天官赐福"},{"名称":"半月关御蛇曲","落点":"功法","品阶":"红","说明":"从姿态和气息的配合开始，逐步演练完整招式，失衡时及时收劲。","出处":"天官赐福"}]},{"成员ID":"c1327862a029","姓名":"师青玄","群昵称":"师青玄","世界":"天官赐福","部":"天官赐福","战力":32000,"时间点":"风师出游","处境":"师青玄打算查明失踪香客的去处，正在安排接应的人手。","专长":"风师扇","性格":"开朗仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查明失踪香客的去处。","改命点":"在风师出游协助师青玄作出与原经历不同的选择，追踪「风师扇」相关的后果。","开场白":"师青玄在此。我这边正要查明失踪香客的去处。谁有类似的经验？","封口":"散修","红包":[{"名称":"皇城酒楼酒券","落点":"行囊","品阶":"白","说明":"师青玄带在身边的皇城酒楼酒券，留作两界相识的纪念。","出处":"天官赐福"},{"名称":"风师庙祈福扇","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"天官赐福"},{"名称":"风向引路纸人","落点":"行囊","品阶":"紫","说明":"师青玄带在身边的风向引路纸人，留作两界相识的纪念。","出处":"天官赐福"},{"名称":"借风送行扇诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"天官赐福"}]},{"成员ID":"f41cb0af269d","姓名":"灵文","群昵称":"灵文","世界":"天官赐福","部":"天官赐福","战力":32000,"时间点":"灵文殿理事","处境":"灵文刚听说有人准备查明失踪香客的去处，决定先核实细节再表态。","专长":"文神之首","性格":"干练冷静","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查明失踪香客的去处的委托是真是假，谁有办法验明？","改命点":"在灵文殿理事协助灵文作出与原经历不同的选择，追踪「文神之首」相关的后果。","开场白":"灵文。先别急着说我是谁。群里有几个人听过「文神之首」？","封口":"散修","红包":[{"名称":"灵文殿朱笔","落点":"行囊","品阶":"白","说明":"灵文托群友收下的灵文殿朱笔，可作行旅之用或换取当地物资。","出处":"天官赐福"},{"名称":"祈愿文书分拣签","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"天官赐福"},{"名称":"仙官通灵口令索引","落点":"辅助职业","品阶":"紫","说明":"收有几组相似记号的区别，解读同源消息时可交叉比对。","出处":"天官赐福"},{"名称":"万方祈愿调度图","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"天官赐福"}]},{"成员ID":"7047c810b2cc","姓名":"慕情","群昵称":"慕情","世界":"天官赐福","部":"天官赐福","战力":5000000,"时间点":"玄真将军","处境":"慕情刚听说有人准备查明失踪香客的去处，决定先核实细节再表态。","专长":"玄真将军","性格":"敏感自尊","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查明失踪香客的去处的委托是真是假，谁有办法验明？","改命点":"在玄真将军协助慕情作出与原经历不同的选择，追踪「玄真将军」相关的后果。","开场白":"诸位可以叫我慕情。我只问一句，若有人请你查明失踪香客的去处，你会先做什么？","封口":"散修","红包":[{"名称":"仙乐宫扫帚","落点":"行囊","品阶":"黄","说明":"慕情托群友收下的仙乐宫扫帚，可作行旅之用或换取当地物资。","出处":"天官赐福"},{"名称":"玄真庙祈福米","落点":"行囊","品阶":"紫","说明":"慕情带在身边的玄真庙祈福米，留作两界相识的纪念。","出处":"天官赐福"},{"名称":"斩马刀挑锋练习架","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"天官赐福"},{"名称":"玄真将军贴身刀法图","落点":"功法","品阶":"红","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"天官赐福"}]},{"成员ID":"aa1424babbca","姓名":"风信","群昵称":"风信","世界":"天官赐福","部":"天官赐福","战力":5000000,"时间点":"南阳将军","处境":"风信打算查明失踪香客的去处，正在安排接应的人手。","专长":"南阳将军","性格":"耿直忠勇","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查明失踪香客的去处。","改命点":"在南阳将军协助风信作出与原经历不同的选择，追踪「南阳将军」相关的后果。","开场白":"风信在此。我这边正要查明失踪香客的去处。谁有类似的经验？","封口":"散修","红包":[{"名称":"南阳庙香袋","落点":"行囊","品阶":"黄","说明":"风信托群友收下的南阳庙香袋，可作行旅之用或换取当地物资。","出处":"天官赐福"},{"名称":"护主练功臂甲","落点":"行囊","品阶":"紫","说明":"风信带在身边的护主练功臂甲，留作两界相识的纪念。","出处":"天官赐福"},{"名称":"长弓连射箭靶","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"天官赐福"},{"名称":"南阳穿云护驾箭谱","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"天官赐福"}]},{"成员ID":"761d316f5695","姓名":"裴茗","群昵称":"裴茗","世界":"天官赐福","部":"天官赐福","战力":16000000,"时间点":"明光将军","处境":"裴茗收到了没有署名的旧信，信里提到了「明光将军」。","专长":"明光将军","性格":"风流磊落","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去查明失踪香客的去处的信，为何带着旧识的记号？","改命点":"在明光将军协助裴茗作出与原经历不同的选择，追踪「明光将军」相关的后果。","开场白":"裴茗。这封信提到了「明光将军」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"明光庙桃花笺","落点":"行囊","品阶":"黄","说明":"裴茗带在身边的明光庙桃花笺，留作两界相识的纪念。","出处":"天官赐福"},{"名称":"明光军中酒令","落点":"行囊","品阶":"紫","说明":"裴茗带在身边的明光军中酒令，留作两界相识的纪念。","出处":"天官赐福"},{"名称":"折剑验锋石","落点":"行囊","品阶":"紫","说明":"裴茗托群友收下的折剑验锋石，可作行旅之用或换取当地物资。","出处":"天官赐福"},{"名称":"明光将军破阵剑路","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"天官赐福"}]},{"成员ID":"4fcaa1b7b6e1","姓名":"贺玄","群昵称":"贺玄","世界":"天官赐福","部":"天官赐福","战力":90000000,"时间点":"黑水现世","处境":"贺玄手上有两条互相矛盾的消息，眼下只能确认一件事，需要查明失踪香客的去处。","专长":"黑水沉舟","性格":"隐忍记仇","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要查明失踪香客的去处，最坏的代价由谁承担？","改命点":"在黑水现世协助贺玄作出与原经历不同的选择，追踪「黑水沉舟」相关的后果。","开场白":"我叫贺玄。先别急着答应。事情要是出了岔子，谁来接应？","封口":"散修","红包":[{"名称":"黑水岛海鲜宴盒","落点":"行囊","品阶":"黄","说明":"来自天官赐福的实物，贺玄已示范过用法，可在旅途中取用。","出处":"天官赐福"},{"名称":"深海骨鱼路标","落点":"行囊","品阶":"紫","说明":"贺玄带在身边的深海骨鱼路标，留作两界相识的纪念。","出处":"天官赐福"},{"名称":"黑水沉舟避礁图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"天官赐福"},{"名称":"幽冥水府沉舟阵纹","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"天官赐福"}]},{"成员ID":"cd884f4f6d65","姓名":"花城","群昵称":"花城","世界":"天官赐福","部":"天官赐福","战力":400000000,"时间点":"鬼市城主","处境":"花城手上有两条互相矛盾的消息，眼下只能确认一件事，需要查明失踪香客的去处。","专长":"厄命弯刀","性格":"桀骜专情","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要查明失踪香客的去处，最坏的代价由谁承担？","改命点":"在鬼市城主协助花城作出与原经历不同的选择，追踪「厄命弯刀」相关的后果。","开场白":"花城在此。有人托我查明失踪香客的去处。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"鬼市红灯笼","落点":"行囊","品阶":"黄","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"天官赐福"},{"名称":"极乐坊骰盅","落点":"行囊","品阶":"紫","说明":"花城托群友收下的极乐坊骰盅，可作行旅之用或换取当地物资。","出处":"天官赐福"},{"名称":"银蝶传信结","落点":"行囊","品阶":"红","说明":"花城托群友收下的银蝶传信结，可作行旅之用或换取当地物资。","出处":"天官赐福"},{"名称":"千灯观祈福长明灯","落点":"精神力","品阶":"金","说明":"观焰静坐时以灯芯为念头的落点，帮助心神从恐惧中恢复。","出处":"天官赐福"}]},{"成员ID":"b44a3b811de4","姓名":"君吾","群昵称":"君吾","世界":"天官赐福","部":"天官赐福","战力":800000000,"时间点":"仙京帝君","处境":"君吾打算查明失踪香客的去处，正在安排接应的人手。","专长":"神武大帝","性格":"执念深重","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查明失踪香客的去处。","改命点":"在仙京帝君协助君吾作出与原经历不同的选择，追踪「神武大帝」相关的后果。","开场白":"君吾在此。我这边正要查明失踪香客的去处。谁有类似的经验？","封口":"散修","红包":[{"名称":"神武殿白玉简","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"天官赐福"},{"名称":"仙京议事令","落点":"行囊","品阶":"紫","说明":"君吾托群友收下的仙京议事令，可作行旅之用或换取当地物资。","出处":"天官赐福"},{"名称":"神武镇邪剑印","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"天官赐福"},{"名称":"铜炉封山阵式推演盘","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"天官赐福"}]},{"成员ID":"64cdefe95495","姓名":"谢怜","群昵称":"谢怜","世界":"天官赐福","部":"天官赐福","战力":800000000,"时间点":"解除咒枷后","处境":"谢怜刚听说有人准备查明失踪香客的去处，决定先核实细节再表态。","专长":"若邪","性格":"温和坚韧","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查明失踪香客的去处的委托是真是假，谁有办法验明？","改命点":"在解除咒枷后协助谢怜作出与原经历不同的选择，追踪「若邪」相关的后果。","开场白":"我叫谢怜。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"菩荠观馒头","落点":"行囊","品阶":"黄","说明":"谢怜托群友收下的菩荠观馒头，可作行旅之用或换取当地物资。","出处":"天官赐福"},{"名称":"破烂换米行情簿","落点":"辅助职业","品阶":"紫","说明":"对照标记的真伪和价差，练习估价与识破交易圈套。","出处":"天官赐福"},{"名称":"若邪仿制白绫","落点":"行囊","品阶":"红","说明":"谢怜带在身边的若邪仿制白绫，留作两界相识的纪念。","出处":"天官赐福"},{"名称":"仙乐悦神剑舞全谱","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"天官赐福"}]},{"成员ID":"d5f7cb4f960b","姓名":"周擎","群昵称":"周擎","世界":"元尊","部":"元尊","战力":400000,"时间点":"大周王朝镇守","处境":"周擎想用大周军粮饼交换异界见闻。","专长":"大周王","性格":"刚毅护子","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「保住遭侵蚀的源纹阵眼」这样的难题。","改命点":"在大周王朝镇守协助周擎作出与原经历不同的选择，追踪「大周王」相关的后果。","开场白":"诸位可以叫我周擎。我只问一句，若有人请你保住遭侵蚀的源纹阵眼，你会先做什么？","封口":"散修","红包":[{"名称":"大周军粮饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"元尊"},{"名称":"王城兵符拓片","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"元尊"},{"名称":"单臂持枪演练桩","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"元尊"},{"名称":"大周王军守城阵图","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"元尊"}]},{"成员ID":"692fe0eac398","姓名":"武煌","群昵称":"武煌","世界":"元尊","部":"元尊","战力":32000,"时间点":"圣迹之地争夺","处境":"武煌收到了没有署名的旧信，信里提到了「大武太子」。","专长":"大武太子","性格":"傲慢狠辣","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去保住遭侵蚀的源纹阵眼的信，为何带着旧识的记号？","改命点":"在圣迹之地争夺协助武煌作出与原经历不同的选择，追踪「大武太子」相关的后果。","开场白":"武煌。这封信提到了「大武太子」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"大武太子令穗","落点":"行囊","品阶":"黄","说明":"武煌带在身边的大武太子令穗，留作两界相识的纪念。","出处":"元尊"},{"名称":"圣迹之地路标","落点":"行囊","品阶":"紫","说明":"武煌带在身边的圣迹之地路标，留作两界相识的纪念。","出处":"元尊"},{"名称":"赤红枪芒淬炼石","落点":"行囊","品阶":"紫","说明":"来自元尊的实物，武煌已示范过用法，可在旅途中取用。","出处":"元尊"},{"名称":"赤龙源气演武残影","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"元尊"}]},{"成员ID":"29003f28453b","姓名":"李卿婵","群昵称":"李卿婵","世界":"元尊","部":"元尊","战力":90000000,"时间点":"雪莲峰修行","处境":"李卿婵刚听说有人准备保住遭侵蚀的源纹阵眼，决定先核实细节再表态。","专长":"雪莲峰","性格":"清冷好强","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"保住遭侵蚀的源纹阵眼的委托是真是假，谁有办法验明？","改命点":"在雪莲峰修行协助李卿婵作出与原经历不同的选择，追踪「雪莲峰」相关的后果。","开场白":"我叫李卿婵。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"雪莲峰冰茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"元尊"},{"名称":"源池采髓玉瓶","落点":"行囊","品阶":"紫","说明":"李卿婵带在身边的源池采髓玉瓶，留作两界相识的纪念。","出处":"元尊"},{"名称":"寒气凝莲印","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"元尊"},{"名称":"雪莲峰冰封源术图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"元尊"}]},{"成员ID":"1a570a319abd","姓名":"楚青","群昵称":"楚青","世界":"元尊","部":"元尊","战力":90000000,"时间点":"苍玄宗首席","处境":"楚青手上有两条互相矛盾的消息，眼下只能确认一件事，需要保住遭侵蚀的源纹阵眼。","专长":"苍玄圣子","性格":"慵懒洒脱","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要保住遭侵蚀的源纹阵眼，最坏的代价由谁承担？","改命点":"在苍玄宗首席协助楚青作出与原经历不同的选择，追踪「苍玄圣子」相关的后果。","开场白":"楚青在此。有人托我保住遭侵蚀的源纹阵眼。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"苍玄宗午睡软枕","落点":"行囊","品阶":"黄","说明":"来自元尊的实物，楚青已示范过用法，可在旅途中取用。","出处":"元尊"},{"名称":"护发草膏","落点":"行囊","品阶":"紫","说明":"来自元尊的实物，楚青已示范过用法，可在旅途中取用。","出处":"元尊"},{"名称":"圣子争席避战路线图","落点":"行囊","品阶":"红","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"元尊"},{"名称":"首席圣子破阵源气留影","落点":"功法","品阶":"金","说明":"对照留影辨清阵纹交替间隙，将自身力量送入防御薄弱处。","出处":"元尊"}]},{"成员ID":"c99871d9e478","姓名":"苏幼微","群昵称":"苏幼微","世界":"元尊","部":"元尊","战力":800000000,"时间点":"紫霄域历练","处境":"苏幼微收到了没有署名的旧信，信里提到了「阴阳气府」。","专长":"阴阳气府","性格":"温柔坚毅","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去保住遭侵蚀的源纹阵眼的信，为何带着旧识的记号？","改命点":"在紫霄域历练协助苏幼微作出与原经历不同的选择，追踪「阴阳气府」相关的后果。","开场白":"苏幼微。这封信提到了「阴阳气府」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"大周府缝补荷包","落点":"行囊","品阶":"黄","说明":"来自元尊的实物，苏幼微已示范过用法，可在旅途中取用。","出处":"元尊"},{"名称":"黑白磨源石","落点":"行囊","品阶":"紫","说明":"苏幼微托群友收下的黑白磨源石，可作行旅之用或换取当地物资。","出处":"元尊"},{"名称":"阴阳源气分流阵","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"元尊"},{"名称":"阴阳剑气合璧演武玉","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"元尊"}]},{"成员ID":"bf43bef7bbd0","姓名":"武瑶","群昵称":"武瑶","世界":"元尊","部":"元尊","战力":800000000,"时间点":"武神域历练","处境":"武瑶刚听说有人准备保住遭侵蚀的源纹阵眼，决定先核实细节再表态。","专长":"大武公主","性格":"骄傲果决","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"保住遭侵蚀的源纹阵眼的委托是真是假，谁有办法验明？","改命点":"在武神域历练协助武瑶作出与原经历不同的选择，追踪「大武公主」相关的后果。","开场白":"我叫武瑶。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"大武红绫","落点":"行囊","品阶":"黄","说明":"来自元尊的实物，武瑶已示范过用法，可在旅途中取用。","出处":"元尊"},{"名称":"武神域练拳沙袋","落点":"行囊","品阶":"紫","说明":"来自元尊的实物，武瑶已示范过用法，可在旅途中取用。","出处":"元尊"},{"名称":"雷霆淬体石","落点":"行囊","品阶":"红","说明":"武瑶托群友收下的雷霆淬体石，可作行旅之用或换取当地物资。","出处":"元尊"},{"名称":"黑雷缠拳源术印","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"元尊"}]},{"成员ID":"4e5a48b1a289","姓名":"吞吞","群昵称":"吞吞","世界":"元尊","部":"元尊","战力":3000000000,"时间点":"祖饕成长","处境":"吞吞想用烤源兽腿交换异界见闻。","专长":"祖饕","性格":"贪吃护主","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「保住遭侵蚀的源纹阵眼」这样的难题。","改命点":"在祖饕成长协助吞吞作出与原经历不同的选择，追踪「祖饕」相关的后果。","开场白":"吞吞在此。先送个见面礼如何？我这里还有烤源兽腿，想换个异界故事。","封口":"散修","红包":[{"名称":"烤源兽腿","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"元尊"},{"名称":"空间胃袋藏食囊","落点":"行囊","品阶":"紫","说明":"来自元尊的实物，吞吞已示范过用法，可在旅途中取用。","出处":"元尊"},{"名称":"黑气吞源试炼石","落点":"行囊","品阶":"红","说明":"来自元尊的实物，吞吞已示范过用法，可在旅途中取用。","出处":"元尊"},{"名称":"祖饕吞噬源纹拓印","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"元尊"}]},{"成员ID":"b63dc64d8010","姓名":"苍渊","群昵称":"苍渊","世界":"元尊","部":"元尊","战力":12000000000,"时间点":"混元天坐镇","处境":"苍渊刚听说有人准备保住遭侵蚀的源纹阵眼，决定先核实细节再表态。","专长":"天渊域","性格":"沉稳慈爱","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"保住遭侵蚀的源纹阵眼的委托是真是假，谁有办法验明？","改命点":"在混元天坐镇协助苍渊作出与原经历不同的选择，追踪「天渊域」相关的后果。","开场白":"诸位可以叫我苍渊。我只问一句，若有人请你保住遭侵蚀的源纹阵眼，你会先做什么？","封口":"散修","红包":[{"名称":"天渊域陈酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"元尊"},{"名称":"源纹笔养锋砂","落点":"行囊","品阶":"紫","说明":"苍渊带在身边的源纹笔养锋砂，留作两界相识的纪念。","出处":"元尊"},{"名称":"法域布阵棋盘","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"元尊"},{"名称":"圣者开辟法域演示图","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"元尊"}]},{"成员ID":"cdd91f328481","姓名":"夭夭","群昵称":"夭夭","世界":"元尊","部":"元尊","战力":500000000000,"时间点":"神性苏醒","处境":"夭夭刚听说有人准备保住遭侵蚀的源纹阵眼，决定先核实细节再表态。","专长":"源纹","性格":"清冷嗜酒","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"保住遭侵蚀的源纹阵眼的委托是真是假，谁有办法验明？","改命点":"在神性苏醒协助夭夭作出与原经历不同的选择，追踪「源纹」相关的后果。","开场白":"我叫夭夭。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"桃花酿","落点":"行囊","品阶":"黄","说明":"夭夭带在身边的桃花酿，留作两界相识的纪念。","出处":"元尊"},{"名称":"试笔青玉板","落点":"行囊","品阶":"紫","说明":"夭夭托群友收下的试笔青玉板，可作行旅之用或换取当地物资。","出处":"元尊"},{"名称":"神魂刻纹演练卷","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"元尊"},{"名称":"神性护持源纹印","落点":"辅助职业","品阶":"彩","说明":"源纹有三处留白，须自行补全，制成的护印可为同伴分担一次冲击。","出处":"元尊"}]},{"成员ID":"af63f2852e86","姓名":"周元","群昵称":"周元","世界":"元尊","部":"元尊","战力":10000000000000,"时间点":"元尊时期","处境":"周元刚听说有人准备保住遭侵蚀的源纹阵眼，决定先核实细节再表态。","专长":"天元笔","性格":"沉着坚韧","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"保住遭侵蚀的源纹阵眼的委托是真是假，谁有办法验明？","改命点":"在元尊时期协助周元作出与原经历不同的选择，追踪「天元笔」相关的后果。","开场白":"周元。先别急着说我是谁。群里有几个人听过「天元笔」？","封口":"散修","红包":[{"名称":"大周府开脉粥","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"元尊"},{"名称":"天元笔仿制毫笔","落点":"行囊","品阶":"紫","说明":"来自元尊的实物，周元已示范过用法，可在旅途中取用。","出处":"元尊"},{"名称":"祖龙经行气图","落点":"功法","品阶":"金","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"元尊"},{"名称":"元尊护佑苍生圣印","落点":"领域","品阶":"彩","说明":"以众人自愿交付的力量编织守护范围，按承载分配各处防护强度。","出处":"元尊"}]},{"成员ID":"390a0441c9b5","姓名":"苏晓樯","群昵称":"苏晓樯","世界":"龙族（江南）","部":"龙族（江南）","战力":8,"时间点":"仕兰中学求学","处境":"苏晓樯打算核实尼伯龙根的出口，正在安排接应的人手。","专长":"小天女","性格":"骄傲直率","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起核实尼伯龙根的出口。","改命点":"在仕兰中学求学协助苏晓樯作出与原经历不同的选择，追踪「小天女」相关的后果。","开场白":"苏晓樯在此。我这边正要核实尼伯龙根的出口。谁有类似的经验？","封口":"散修","红包":[{"名称":"仕兰小卖部汽水","落点":"行囊","品阶":"白","说明":"来自龙族（江南）的实物，苏晓樯已示范过用法，可在旅途中取用。","出处":"龙族（江南）"},{"名称":"同学聚会电影票","落点":"行囊","品阶":"白","说明":"来自龙族（江南）的实物，苏晓樯已示范过用法，可在旅途中取用。","出处":"龙族（江南）"},{"名称":"小天女同款发夹","落点":"行囊","品阶":"黄","说明":"来自龙族（江南）的实物，苏晓樯已示范过用法，可在旅途中取用。","出处":"龙族（江南）"},{"名称":"仕兰毕业纪念相册","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"龙族（江南）"}]},{"成员ID":"02b7381e52c7","姓名":"陈墨瞳","群昵称":"陈墨瞳","世界":"龙族（江南）","部":"龙族（江南）","战力":300,"时间点":"红发巫女时期","处境":"陈墨瞳刚听说有人准备核实尼伯龙根的出口，决定先核实细节再表态。","专长":"侧写","性格":"洒脱敏锐","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"核实尼伯龙根的出口的委托是真是假，谁有办法验明？","改命点":"在红发巫女时期协助陈墨瞳作出与原经历不同的选择，追踪「侧写」相关的后果。","开场白":"我叫陈墨瞳。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"红发染色笔","落点":"行囊","品阶":"白","说明":"陈墨瞳托群友收下的红发染色笔，可作行旅之用或换取当地物资。","出处":"龙族（江南）"},{"名称":"法拉利兜风歌单","落点":"行囊","品阶":"白","说明":"来自龙族（江南）的实物，陈墨瞳已示范过用法，可在旅途中取用。","出处":"龙族（江南）"},{"名称":"现场还原线索卡","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"龙族（江南）"},{"名称":"红发巫女侧写推演题","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"龙族（江南）"}]},{"成员ID":"10fe139d6e20","姓名":"芬格尔","群昵称":"芬格尔","世界":"龙族（江南）","部":"龙族（江南）","战力":3200,"时间点":"学院留级期","处境":"芬格尔打算核实尼伯龙根的出口，正在安排接应的人手。","专长":"新闻部","性格":"狡猾仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起核实尼伯龙根的出口。","改命点":"在学院留级期协助芬格尔作出与原经历不同的选择，追踪「新闻部」相关的后果。","开场白":"芬格尔在此。我这边正要核实尼伯龙根的出口。谁有类似的经验？","封口":"散修","红包":[{"名称":"食堂夜宵鸡腿","落点":"功法","品阶":"白","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"龙族（江南）"},{"名称":"新闻部八卦特刊","落点":"行囊","品阶":"黄","说明":"载有当地近况和民间传言，可对照群友的亲身经历，判断哪些消息值得追查。","出处":"龙族（江南）"},{"名称":"守夜人论坛热帖选刊","落点":"行囊","品阶":"黄","说明":"芬格尔带在身边的守夜人论坛热帖选刊，留作两界相识的纪念。","出处":"龙族（江南）"},{"名称":"突发新闻抢拍与排版课","落点":"辅助职业","品阶":"紫","说明":"载有当地近况和民间传言，可对照群友的亲身经历，判断哪些消息值得追查。","出处":"龙族（江南）"}]},{"成员ID":"b54b8e19a6ec","姓名":"零","群昵称":"零","世界":"龙族（江南）","部":"龙族（江南）","战力":3200,"时间点":"皇女入学后","处境":"零刚听说有人准备核实尼伯龙根的出口，决定先核实细节再表态。","专长":"镜瞳","性格":"冷静寡言","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"核实尼伯龙根的出口的委托是真是假，谁有办法验明？","改命点":"在皇女入学后协助零作出与原经历不同的选择，追踪「镜瞳」相关的后果。","开场白":"零。先别急着说我是谁。群里有几个人听过「镜瞳」？","封口":"散修","红包":[{"名称":"俄式茶点","落点":"行囊","品阶":"白","说明":"来自龙族（江南）的实物，零已示范过用法，可在旅途中取用。","出处":"龙族（江南）"},{"名称":"冰舞练习拍节器","落点":"行囊","品阶":"黄","说明":"来自龙族（江南）的实物，零已示范过用法，可在旅途中取用。","出处":"龙族（江南）"},{"名称":"皇女舞会步法图","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"龙族（江南）"},{"名称":"镜瞳式动作复刻训练册","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"龙族（江南）"}]},{"成员ID":"523af2af8458","姓名":"恺撒","群昵称":"恺撒","世界":"龙族（江南）","部":"龙族（江南）","战力":3200,"时间点":"学生会主席","处境":"有人借「镰鼬」的名头发布消息，恺撒正追查源头。","专长":"镰鼬","性格":"骄傲慷慨","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于核实尼伯龙根的出口，第一份消息是谁传出的？","改命点":"在学生会主席协助恺撒作出与原经历不同的选择，追踪「镰鼬」相关的后果。","开场白":"诸位可以叫我恺撒。我只问一句，若有人请你核实尼伯龙根的出口，你会先做什么？","封口":"散修","红包":[{"名称":"古巴雪茄","落点":"行囊","品阶":"白","说明":"来自龙族（江南）的实物，恺撒已示范过用法，可在旅途中取用。","出处":"龙族（江南）"},{"名称":"学生会舞会请柬","落点":"行囊","品阶":"黄","说明":"来自龙族（江南）的实物，恺撒已示范过用法，可在旅途中取用。","出处":"龙族（江南）"},{"名称":"狄克推多格斗木刀","落点":"行囊","品阶":"紫","说明":"恺撒托群友收下的狄克推多格斗木刀，可作行旅之用或换取当地物资。","出处":"龙族（江南）"},{"名称":"镰鼬听风定位练习音轨","落点":"天赋能力","品阶":"红","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"龙族（江南）"}]},{"成员ID":"a09b9c24bdd8","姓名":"楚子航","群昵称":"楚子航","世界":"龙族（江南）","部":"龙族（江南）","战力":3200,"时间点":"狮心会会长","处境":"楚子航收到了没有署名的旧信，信里提到了「君焰」。","专长":"君焰","性格":"自律寡言","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去核实尼伯龙根的出口的信，为何带着旧识的记号？","改命点":"在狮心会会长协助楚子航作出与原经历不同的选择，追踪「君焰」相关的后果。","开场白":"楚子航。这封信提到了「君焰」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"无糖黑咖啡","落点":"行囊","品阶":"白","说明":"楚子航托群友收下的无糖黑咖啡，可作行旅之用或换取当地物资。","出处":"龙族（江南）"},{"名称":"狮心会剑道护具","落点":"行囊","品阶":"黄","说明":"来自龙族（江南）的实物，楚子航已示范过用法，可在旅途中取用。","出处":"龙族（江南）"},{"名称":"村雨居合练习木刀","落点":"行囊","品阶":"紫","说明":"楚子航托群友收下的村雨居合练习木刀，可作行旅之用或换取当地物资。","出处":"龙族（江南）"},{"名称":"君焰控域训练记录","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"龙族（江南）"}]},{"成员ID":"e13afd0b8266","姓名":"源稚生","群昵称":"源稚生","世界":"龙族（江南）","部":"龙族（江南）","战力":32000,"时间点":"蛇岐八家执权","处境":"源稚生打算核实尼伯龙根的出口，正在安排接应的人手。","专长":"王权","性格":"克己尽责","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起核实尼伯龙根的出口。","改命点":"在蛇岐八家执权协助源稚生作出与原经历不同的选择，追踪「王权」相关的后果。","开场白":"源稚生在此。我这边正要核实尼伯龙根的出口。谁有类似的经验？","封口":"散修","红包":[{"名称":"防晒霜","落点":"行囊","品阶":"白","说明":"源稚生带在身边的防晒霜，留作两界相识的纪念。","出处":"龙族（江南）"},{"名称":"法国海滩观光图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"龙族（江南）"},{"名称":"蛇岐八家巡夜地图","落点":"行囊","品阶":"紫","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"龙族（江南）"},{"名称":"蜘蛛切童子切双刀演武谱","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"龙族（江南）"}]},{"成员ID":"ce65993e0f8f","姓名":"昂热","群昵称":"昂热","世界":"龙族（江南）","部":"龙族（江南）","战力":400000,"时间点":"卡塞尔校长","处境":"昂热刚听说有人准备核实尼伯龙根的出口，决定先核实细节再表态。","专长":"时间零","性格":"优雅执着","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"核实尼伯龙根的出口的委托是真是假，谁有办法验明？","改命点":"在卡塞尔校长协助昂热作出与原经历不同的选择，追踪「时间零」相关的后果。","开场白":"我叫昂热。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"英式下午茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"龙族（江南）"},{"名称":"校长奖学金纪念章","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"龙族（江南）"},{"名称":"折刀快切训练尺","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"龙族（江南）"},{"名称":"时间零战场节奏推演钟","落点":"行囊","品阶":"红","说明":"来自龙族（江南）的实物，昂热已示范过用法，可在旅途中取用。","出处":"龙族（江南）"}]},{"成员ID":"6d4035b8a11b","姓名":"上杉绘梨衣","群昵称":"上杉绘梨衣","世界":"龙族（江南）","部":"龙族（江南）","战力":5000000,"时间点":"离开源氏重工后","处境":"上杉绘梨衣想用小黄鸭玩具交换异界见闻。","专长":"审判","性格":"单纯依恋","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「核实尼伯龙根的出口」这样的难题。","改命点":"在离开源氏重工后协助上杉绘梨衣作出与原经历不同的选择，追踪「审判」相关的后果。","开场白":"上杉绘梨衣在此。先送个见面礼如何？我这里还有小黄鸭玩具，想换个异界故事。","封口":"散修","红包":[{"名称":"小黄鸭玩具","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"龙族（江南）"},{"名称":"手绘水族馆门票","落点":"行囊","品阶":"紫","说明":"来自龙族（江南）的实物，上杉绘梨衣已示范过用法，可在旅途中取用。","出处":"龙族（江南）"},{"名称":"言灵平息呼吸练习","落点":"精神力","品阶":"紫","说明":"以数息与书写辅助平复心绪，降低失控风险，不赋予新的言灵。","出处":"龙族（江南）"},{"名称":"东京出游宝物纪念盒","落点":"行囊","品阶":"黄","说明":"留着出游时的小玩意和票根，逐件翻看可回忆同行时的约定。","出处":"龙族（江南）"}]},{"成员ID":"7be9282a18a9","姓名":"路明非","群昵称":"路明非","世界":"龙族（江南）","部":"龙族（江南）","战力":400000000,"时间点":"黑王血统苏醒时","处境":"路明非打算核实尼伯龙根的出口，正在安排接应的人手。","专长":"言灵交易","性格":"怯懦重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起核实尼伯龙根的出口。","改命点":"在黑王血统苏醒时协助路明非作出与原经历不同的选择，追踪「言灵交易」相关的后果。","开场白":"路明非在此。我这边正要核实尼伯龙根的出口。谁有类似的经验？","封口":"散修","红包":[{"名称":"网吧泡面兑换券","落点":"行囊","品阶":"黄","说明":"来自龙族（江南）的实物，路明非已示范过用法，可在旅途中取用。","出处":"龙族（江南）"},{"名称":"星际争霸微操录像","落点":"行囊","品阶":"紫","说明":"逐帧回看动作和站位，在训练场复现关键一刻，找出自己慢了哪一步。","出处":"龙族（江南）"},{"名称":"小魔鬼交易条款便签","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"龙族（江南）"},{"名称":"黑王苏醒龙文回音石","落点":"精神力","品阶":"金","说明":"低声回放一段龙文，循序适应言语中的威压，不唤醒源头。","出处":"龙族（江南）"}]},{"成员ID":"ebb47d640b11","姓名":"李富贵","群昵称":"李富贵","世界":"我欲封天","部":"我欲封天","战力":300,"时间点":"靠山宗杂役","处境":"有人借「磨牙」的名头发布消息，李富贵正追查源头。","专长":"磨牙","性格":"贪吃重义","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于补齐断裂的丹道传承，第一份消息是谁传出的？","改命点":"在靠山宗杂役协助李富贵作出与原经历不同的选择，追踪「磨牙」相关的后果。","开场白":"我叫李富贵。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"磨牙山石","落点":"行囊","品阶":"白","说明":"来自我欲封天的实物，李富贵已示范过用法，可在旅途中取用。","出处":"我欲封天"},{"名称":"靠山宗杂役饭票","落点":"行囊","品阶":"黄","说明":"来自我欲封天的实物，李富贵已示范过用法，可在旅途中取用。","出处":"我欲封天"},{"名称":"灵石磨牙小锉","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"我欲封天"},{"名称":"齿力碎石练习桩","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"我欲封天"}]},{"成员ID":"6774b4087003","姓名":"陈凡","群昵称":"陈凡","世界":"我欲封天","部":"我欲封天","战力":32000,"时间点":"一剑宗修行","处境":"陈凡手上有两条互相矛盾的消息，眼下只能确认一件事，需要补齐断裂的丹道传承。","专长":"一剑宗","性格":"温厚痴情","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要补齐断裂的丹道传承，最坏的代价由谁承担？","改命点":"在一剑宗修行协助陈凡作出与原经历不同的选择，追踪「一剑宗」相关的后果。","开场白":"诸位可以叫我陈凡。我只问一句，若有人请你补齐断裂的丹道传承，你会先做什么？","封口":"散修","红包":[{"名称":"一剑宗青衫布料","落点":"功法","品阶":"白","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"我欲封天"},{"名称":"赠师弟的护剑穗","落点":"行囊","品阶":"黄","说明":"来自我欲封天的实物，陈凡已示范过用法，可在旅途中取用。","出处":"我欲封天"},{"名称":"一剑宗御剑步法","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"我欲封天"},{"名称":"剑心守志观山图","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"我欲封天"}]},{"成员ID":"6dca9efdb2ee","姓名":"楚玉嫣","群昵称":"楚玉嫣","世界":"我欲封天","部":"我欲封天","战力":400000,"时间点":"紫运宗炼丹","处境":"楚玉嫣打算补齐断裂的丹道传承，正在安排接应的人手。","专长":"丹东一脉","性格":"骄傲执着","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起补齐断裂的丹道传承。","改命点":"在紫运宗炼丹协助楚玉嫣作出与原经历不同的选择，追踪「丹东一脉」相关的后果。","开场白":"楚玉嫣在此。我这边正要补齐断裂的丹道传承。谁有类似的经验？","封口":"散修","红包":[{"名称":"紫运宗药圃花种","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"我欲封天"},{"名称":"丹东辨草药匣","落点":"行囊","品阶":"紫","说明":"楚玉嫣带在身边的丹东辨草药匣，留作两界相识的纪念。","出处":"我欲封天"},{"名称":"控火分药炉盘","落点":"行囊","品阶":"紫","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"我欲封天"},{"名称":"复合草木嫁接丹方","落点":"辅助职业","品阶":"红","说明":"从辨材到用量逐项练习，可减少配药时损耗与药性冲突。","出处":"我欲封天"}]},{"成员ID":"d22dcb04d00c","姓名":"王有财","群昵称":"王有财","世界":"我欲封天","部":"我欲封天","战力":400000,"时间点":"重回南域","处境":"王有财刚听说有人准备补齐断裂的丹道传承，决定先核实细节再表态。","专长":"自毁双目","性格":"刚毅倔强","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"补齐断裂的丹道传承的委托是真是假，谁有办法验明？","改命点":"在重回南域协助王有财作出与原经历不同的选择，追踪「自毁双目」相关的后果。","开场白":"我叫王有财。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"南域故乡干粮","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"我欲封天"},{"名称":"遮目布带","落点":"行囊","品阶":"紫","说明":"来自我欲封天的实物，王有财已示范过用法，可在旅途中取用。","出处":"我欲封天"},{"名称":"听声辨位石阵","落点":"天赋能力","品阶":"紫","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"我欲封天"},{"名称":"闭目感灵观照诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"我欲封天"}]},{"成员ID":"2c4b0b3bfe7c","姓名":"许清","群昵称":"许清","世界":"我欲封天","部":"我欲封天","战力":3200,"时间点":"靠山宗内门","处境":"许清刚听说有人准备补齐断裂的丹道传承，决定先核实细节再表态。","专长":"靠山宗","性格":"清冷坚贞","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"补齐断裂的丹道传承的委托是真是假，谁有办法验明？","改命点":"在靠山宗内门协助许清作出与原经历不同的选择，追踪「靠山宗」相关的后果。","开场白":"许清。先别急着说我是谁。群里有几个人听过「靠山宗」？","封口":"散修","红包":[{"名称":"靠山宗内门清茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"我欲封天"},{"名称":"丹房药草分拣盘","落点":"行囊","品阶":"紫","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"我欲封天"},{"名称":"内门凝气丹","落点":"功法","品阶":"紫","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"我欲封天"},{"名称":"靠山宗凝气行功图","落点":"功法","品阶":"红","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"我欲封天"}]},{"成员ID":"d5bb12c1525d","姓名":"丹鬼","群昵称":"丹鬼","世界":"我欲封天","部":"我欲封天","战力":800000000,"时间点":"丹道授业","处境":"丹鬼收到了没有署名的旧信，信里提到了「丹道宗师」。","专长":"丹道宗师","性格":"洒脱护徒","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去补齐断裂的丹道传承的信，为何带着旧识的记号？","改命点":"在丹道授业协助丹鬼作出与原经历不同的选择，追踪「丹道宗师」相关的后果。","开场白":"丹鬼。这封信提到了「丹道宗师」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"丹东药童识草牌","落点":"行囊","品阶":"黄","说明":"来自我欲封天的实物，丹鬼已示范过用法，可在旅途中取用。","出处":"我欲封天"},{"名称":"十万草木考校卷","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"我欲封天"},{"名称":"百炉辨丹香谱","落点":"行囊","品阶":"红","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"我欲封天"},{"名称":"丹道化物演示炉","落点":"行囊","品阶":"金","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"我欲封天"}]},{"成员ID":"c7ebc9fe687b","姓名":"靠山老祖","群昵称":"靠山老祖","世界":"我欲封天","部":"我欲封天","战力":3000000000,"时间点":"龟背漂泊","处境":"有人借「巨龟」的名头发布消息，靠山老祖正追查源头。","专长":"巨龟","性格":"胆小狡猾","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于补齐断裂的丹道传承，第一份消息是谁传出的？","改命点":"在龟背漂泊协助靠山老祖作出与原经历不同的选择，追踪「巨龟」相关的后果。","开场白":"我叫靠山老祖。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"龟背海盐","落点":"行囊","品阶":"黄","说明":"来自我欲封天的实物，靠山老祖已示范过用法，可在旅途中取用。","出处":"我欲封天"},{"名称":"赵国旧山河图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"我欲封天"},{"名称":"背山渡海避浪珠","落点":"行囊","品阶":"红","说明":"来自我欲封天的实物，靠山老祖已示范过用法，可在旅途中取用。","出处":"我欲封天"},{"名称":"巨龟负岳护山阵","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"我欲封天"}]},{"成员ID":"098ce2461e60","姓名":"皮冻","群昵称":"皮冻","世界":"我欲封天","部":"我欲封天","战力":5000000,"时间点":"随孟浩出行","处境":"皮冻手上有两条互相矛盾的消息，眼下只能确认一件事，需要补齐断裂的丹道传承。","专长":"度化恶人","性格":"唠叨执拗","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要补齐断裂的丹道传承，最坏的代价由谁承担？","改命点":"在随孟浩出行协助皮冻作出与原经历不同的选择，追踪「度化恶人」相关的后果。","开场白":"皮冻在此。有人托我补齐断裂的丹道传承。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"恶人劝善词","落点":"行囊","品阶":"黄","说明":"皮冻托群友收下的恶人劝善词，可作行旅之用或换取当地物资。","出处":"我欲封天"},{"名称":"数到三的计数珠","落点":"行囊","品阶":"紫","说明":"来自我欲封天的实物，皮冻已示范过用法，可在旅途中取用。","出处":"我欲封天"},{"名称":"百变器物拟形皮","落点":"行囊","品阶":"红","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"我欲封天"},{"名称":"度化恶人留声法铃","落点":"精神力","品阶":"金","说明":"循铃音的长短调匀呼吸，在受蛊惑时辨认自己的真实意愿。","出处":"我欲封天"}]},{"成员ID":"d9b33a722252","姓名":"水东流","群昵称":"水东流","世界":"我欲封天","部":"我欲封天","战力":500000000000,"时间点":"山海界谋局","处境":"水东流打算补齐断裂的丹道传承，正在安排接应的人手。","专长":"山海布局","性格":"深谋远虑","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起补齐断裂的丹道传承。","改命点":"在山海界谋局协助水东流作出与原经历不同的选择，追踪「山海布局」相关的后果。","开场白":"诸位可以叫我水东流。我只问一句，若有人请你补齐断裂的丹道传承，你会先做什么？","封口":"散修","红包":[{"名称":"山海画纸","落点":"行囊","品阶":"黄","说明":"来自我欲封天的实物，水东流已示范过用法，可在旅途中取用。","出处":"我欲封天"},{"名称":"九山八海星标棋子","落点":"行囊","品阶":"紫","说明":"水东流托群友收下的九山八海星标棋子，可作行旅之用或换取当地物资。","出处":"我欲封天"},{"名称":"星空古路布势图","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"我欲封天"},{"名称":"山海界存续大阵沙盘","落点":"领域","品阶":"彩","说明":"推演一处山海失守后如何借邻阵补位，可用于构筑多层防线。","出处":"我欲封天"}]},{"成员ID":"91341c616fc5","姓名":"孟浩","群昵称":"孟浩","世界":"我欲封天","部":"我欲封天","战力":1000000000000000,"时间点":"超脱之后","处境":"孟浩刚听说有人准备补齐断裂的丹道传承，决定先核实细节再表态。","专长":"封妖古玉","性格":"机智爱财","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"补齐断裂的丹道传承的委托是真是假，谁有办法验明？","改命点":"在超脱之后协助孟浩作出与原经历不同的选择，追踪「封妖古玉」相关的后果。","开场白":"我叫孟浩。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"大青山书生笔墨","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"我欲封天"},{"名称":"欠条收纳玉简","落点":"行囊","品阶":"紫","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"我欲封天"},{"名称":"封妖九禁演法图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"我欲封天"},{"名称":"超脱山海星空一卷","落点":"功法","品阶":"彩","说明":"以星空为图，逐层领会封妖禁法的收放次序，不越境强行施禁。","出处":"我欲封天"}]},{"成员ID":"765254db9750","姓名":"山中井野","群昵称":"山中井野","世界":"火影忍者","部":"火影忍者","战力":3200,"时间点":"忍界联军联络","处境":"山中井野想用山中花店押花卡交换异界见闻。","专长":"心转身术","性格":"爽快好强","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「保护转移中的医疗班」这样的难题。","改命点":"在忍界联军联络协助山中井野作出与原经历不同的选择，追踪「心转身术」相关的后果。","开场白":"山中井野在此。先送个见面礼如何？我这里还有山中花店押花卡，想换个异界故事。","封口":"散修","红包":[{"名称":"山中花店押花卡","落点":"行囊","品阶":"白","说明":"来自火影忍者的实物，山中井野已示范过用法，可在旅途中取用。","出处":"火影忍者"},{"名称":"花语传讯谱","落点":"行囊","品阶":"黄","说明":"可在小队分散行动前约定联络暗号，遇险时通知同伴接应。","出处":"火影忍者"},{"名称":"心转身定靶练法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"火影忍者"},{"名称":"联军多人心传阵","落点":"精神力","品阶":"红","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"火影忍者"}]},{"成员ID":"5b8ddde29c5f","姓名":"奈良鹿丸","群昵称":"奈良鹿丸","世界":"火影忍者","部":"火影忍者","战力":3200,"时间点":"影子秘术成型","处境":"奈良鹿丸收到了没有署名的旧信，信里提到了「影子模仿术」。","专长":"影子模仿术","性格":"怕麻烦","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去保护转移中的医疗班的信，为何带着旧识的记号？","改命点":"在影子秘术成型协助奈良鹿丸作出与原经历不同的选择，追踪「影子模仿术」相关的后果。","开场白":"奈良鹿丸。这封信提到了「影子模仿术」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"将棋残局","落点":"行囊","品阶":"白","说明":"来自火影忍者的实物，奈良鹿丸已示范过用法，可在旅途中取用。","出处":"火影忍者"},{"名称":"鹿角药材包","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"火影忍者"},{"名称":"日影延伸测算法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"火影忍者"},{"名称":"影子模仿连缚局","落点":"功法","品阶":"红","说明":"从姿态和气息的配合开始，逐步演练完整招式，失衡时及时收劲。","出处":"火影忍者"}]},{"成员ID":"2033f1e27c1d","姓名":"日向雏田","群昵称":"日向雏田","世界":"火影忍者","部":"火影忍者","战力":3200,"时间点":"双狮拳修行后","处境":"有人借「柔步双狮拳」的名头发布消息，日向雏田正追查源头。","专长":"柔步双狮拳","性格":"腼腆坚定","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于保护转移中的医疗班，第一份消息是谁传出的？","改命点":"在双狮拳修行后协助日向雏田作出与原经历不同的选择，追踪「柔步双狮拳」相关的后果。","开场白":"我叫日向雏田。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"自制疗伤膏","落点":"行囊","品阶":"白","说明":"可在猎魂途中应急处理外伤，替受伤的同伴争取等到治疗系魂师赶来的时间。","出处":"火影忍者"},{"名称":"柔拳点穴木偶","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"火影忍者"},{"名称":"八卦守势步图","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"火影忍者"},{"名称":"双狮拳聚形法","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"火影忍者"}]},{"成员ID":"9a6c85a86db1","姓名":"李洛克","群昵称":"李洛克","世界":"火影忍者","部":"火影忍者","战力":32000,"时间点":"开启八门时期","处境":"李洛克想用木叶训练绷带交换异界见闻。","专长":"表莲华","性格":"热血勤奋","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「保护转移中的医疗班」这样的难题。","改命点":"在开启八门时期协助李洛克作出与原经历不同的选择，追踪「表莲华」相关的后果。","开场白":"李洛克在此。先送个见面礼如何？我这里还有木叶训练绷带，想换个异界故事。","封口":"散修","红包":[{"名称":"木叶训练绷带","落点":"行囊","品阶":"白","说明":"可在猎魂途中应急处理外伤，替受伤的同伴争取等到治疗系魂师赶来的时间。","出处":"火影忍者"},{"名称":"可拆负重绑腿","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"火影忍者"},{"名称":"木叶旋风腿法","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"火影忍者"},{"名称":"表莲华缠带式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"火影忍者"}]},{"成员ID":"a5eea266d2b1","姓名":"春野樱","群昵称":"春野樱","世界":"火影忍者","部":"火影忍者","战力":400000,"时间点":"百豪印解封","处境":"春野樱打算保护转移中的医疗班，正在安排接应的人手。","专长":"百豪之术","性格":"好胜护短","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起保护转移中的医疗班。","改命点":"在百豪印解封协助春野樱作出与原经历不同的选择，追踪「百豪之术」相关的后果。","开场白":"春野樱在此。我这边正要保护转移中的医疗班。谁有类似的经验？","封口":"散修","红包":[{"名称":"医疗班止血包","落点":"行囊","品阶":"白","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"火影忍者"},{"名称":"查克拉手术刀练习板","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"火影忍者"},{"名称":"怪力爆发控劲法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"火影忍者"},{"名称":"百豪印蓄积法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"火影忍者"}]},{"成员ID":"78cbc3ff2f40","姓名":"旗木卡卡西","群昵称":"旗木卡卡西","世界":"火影忍者","部":"火影忍者","战力":32000,"时间点":"复制忍者时期","处境":"旗木卡卡西刚听说有人准备保护转移中的医疗班，决定先核实细节再表态。","专长":"雷切","性格":"随和敏锐","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"保护转移中的医疗班的委托是真是假，谁有办法验明？","改命点":"在复制忍者时期协助旗木卡卡西作出与原经历不同的选择，追踪「雷切」相关的后果。","开场白":"诸位可以叫我旗木卡卡西。我只问一句，若有人请你保护转移中的医疗班，你会先做什么？","封口":"散修","红包":[{"名称":"忍犬肉干","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"火影忍者"},{"名称":"铃铛夺取演习图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"火影忍者"},{"名称":"土流壁犬首印","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"火影忍者"},{"名称":"雷切突进分解图","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"火影忍者"}]},{"成员ID":"f222ca738e66","姓名":"自来也","群昵称":"自来也","世界":"火影忍者","部":"火影忍者","战力":1100000,"时间点":"雨隐潜入前","处境":"自来也打算保护转移中的医疗班，正在安排接应的人手。","专长":"蛤蟆仙术","性格":"豪放重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起保护转移中的医疗班。","改命点":"在雨隐潜入前协助自来也作出与原经历不同的选择，追踪「蛤蟆仙术」相关的后果。","开场白":"自来也在此。我这边正要保护转移中的医疗班。谁有类似的经验？","封口":"散修","红包":[{"名称":"妙木山虫料理","落点":"行囊","品阶":"白","说明":"参照火候和调味顺序试做，可用当地食材配制猎魂小队的热食。","出处":"火影忍者"},{"名称":"取材用蛤蟆钱包","落点":"行囊","品阶":"黄","说明":"来自火影忍者的实物，自来也已示范过用法，可在旅途中取用。","出处":"火影忍者"},{"名称":"乱狮子发之术","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"火影忍者"},{"名称":"蛤蟆油静坐修行法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"火影忍者"}]},{"成员ID":"b8d8ee2e90a1","姓名":"波风水门","群昵称":"波风水门","世界":"火影忍者","部":"火影忍者","战力":5000000,"时间点":"四代火影时期","处境":"波风水门收到了没有署名的旧信，信里提到了「飞雷神之术」。","专长":"飞雷神之术","性格":"温和果断","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去保护转移中的医疗班的信，为何带着旧识的记号？","改命点":"在四代火影时期协助波风水门作出与原经历不同的选择，追踪「飞雷神之术」相关的后果。","开场白":"波风水门。这封信提到了「飞雷神之术」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"木叶黄闪徽章","落点":"行囊","品阶":"白","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"火影忍者"},{"名称":"三叉苦无练习件","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"火影忍者"},{"名称":"螺旋丸三段修行法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"火影忍者"},{"名称":"飞雷神标记术式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"火影忍者"}]},{"成员ID":"2acdab6b5a1f","姓名":"宇智波佐助","群昵称":"宇智波佐助","世界":"火影忍者","部":"火影忍者","战力":800000000,"时间点":"六道之力觉醒","处境":"有人借「天手力」的名头发布消息，宇智波佐助正追查源头。","专长":"天手力","性格":"孤傲执拗","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于保护转移中的医疗班，第一份消息是谁传出的？","改命点":"在六道之力觉醒协助宇智波佐助作出与原经历不同的选择，追踪「天手力」相关的后果。","开场白":"我叫宇智波佐助。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"番茄饭团","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"火影忍者"},{"名称":"操风车钢丝具","落点":"行囊","品阶":"紫","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"火影忍者"},{"名称":"千鸟流放电剑式","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"火影忍者"},{"名称":"天手力换位剑阵","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"火影忍者"}]},{"成员ID":"55392330f7da","姓名":"漩涡鸣人","群昵称":"漩涡鸣人","世界":"火影忍者","部":"火影忍者","战力":800000000,"时间点":"六道仙人模式","处境":"漩涡鸣人手上有两条互相矛盾的消息，眼下只能确认一件事，需要保护转移中的医疗班。","专长":"螺旋手里剑","性格":"乐观倔强","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要保护转移中的医疗班，最坏的代价由谁承担？","改命点":"在六道仙人模式协助漩涡鸣人作出与原经历不同的选择，追踪「螺旋手里剑」相关的后果。","开场白":"漩涡鸣人在此。有人托我保护转移中的医疗班。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"一乐拉面招待券","落点":"行囊","品阶":"黄","说明":"来自火影忍者的实物，漩涡鸣人已示范过用法，可在旅途中取用。","出处":"火影忍者"},{"名称":"影分身接力修行法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"火影忍者"},{"名称":"风遁切叶练习包","落点":"行囊","品阶":"红","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"火影忍者"},{"名称":"螺旋手里剑塑形诀","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"火影忍者"}]},{"成员ID":"53dfb13ed2b7","姓名":"乌索普","群昵称":"乌索普","世界":"海贼王","部":"海贼王","战力":3200,"时间点":"德岛狙击后","处境":"乌索普打算将难民船带出无风带，正在安排接应的人手。","专长":"黑兜弹弓","性格":"胆小爱吹嘘","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起将难民船带出无风带。","改命点":"在德岛狙击后协助乌索普作出与原经历不同的选择，追踪「黑兜弹弓」相关的后果。","开场白":"乌索普在此。我这边正要将难民船带出无风带。谁有类似的经验？","封口":"散修","红包":[{"名称":"辣椒星","落点":"行囊","品阶":"白","说明":"乌索普带在身边的辣椒星，留作两界相识的纪念。","出处":"海贼王"},{"名称":"绿星种子袋","落点":"行囊","品阶":"黄","说明":"移栽到药圃后可观察它对土壤和魂力浓度的反应，成熟时便于留种。","出处":"海贼王"},{"名称":"黑兜弹弓调弦器","落点":"行囊","品阶":"紫","说明":"来自海贼王的实物，乌索普已示范过用法，可在旅途中取用。","出处":"海贼王"},{"名称":"超远距多段弹道图","落点":"功法","品阶":"红","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"海贼王"}]},{"成员ID":"27058dcb41f3","姓名":"娜美","群昵称":"娜美","世界":"海贼王","部":"海贼王","战力":3200,"时间点":"学会操控雷云","处境":"娜美刚听说有人准备将难民船带出无风带，决定先核实细节再表态。","专长":"天候棒","性格":"精打细算","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"将难民船带出无风带的委托是真是假，谁有办法验明？","改命点":"在学会操控雷云协助娜美作出与原经历不同的选择，追踪「天候棒」相关的后果。","开场白":"我叫娜美。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"可可亚西村橘子","落点":"行囊","品阶":"白","说明":"来自海贼王的实物，娜美已示范过用法，可在旅途中取用。","出处":"海贼王"},{"名称":"伟大航路海图副本","落点":"行囊","品阶":"黄","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"海贼王"},{"名称":"冷热气泡观云瓶","落点":"行囊","品阶":"紫","说明":"来自海贼王的实物，娜美已示范过用法，可在旅途中取用。","出处":"海贼王"},{"名称":"天候棒雷云配方","落点":"辅助职业","品阶":"红","说明":"按记录的药性辨别可替代的本地材料，先小量试配，核对火候与成色。","出处":"海贼王"}]},{"成员ID":"fcd619f95e3d","姓名":"乔巴","群昵称":"乔巴","世界":"海贼王","部":"海贼王","战力":3200,"时间点":"蓝波球改良后","处境":"乔巴想用棉花糖药罐交换异界见闻。","专长":"蓝波球","性格":"单纯害羞","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「将难民船带出无风带」这样的难题。","改命点":"在蓝波球改良后协助乔巴作出与原经历不同的选择，追踪「蓝波球」相关的后果。","开场白":"诸位可以叫我乔巴。我只问一句，若有人请你将难民船带出无风带，你会先做什么？","封口":"散修","红包":[{"名称":"棉花糖药罐","落点":"行囊","品阶":"白","说明":"乔巴托群友收下的棉花糖药罐，可作行旅之用或换取当地物资。","出处":"海贼王"},{"名称":"冬岛草药标本","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"海贼王"},{"名称":"急救背包分装法","落点":"功法","品阶":"紫","说明":"可在猎魂途中应急处理外伤，替受伤的同伴争取等到治疗系魂师赶来的时间。","出处":"海贼王"},{"名称":"蓝波球变形波谱","落点":"天赋能力","品阶":"红","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"海贼王"}]},{"成员ID":"2e7000f7d312","姓名":"布鲁克","群昵称":"布鲁克","世界":"海贼王","部":"海贼王","战力":3200,"时间点":"登上桑尼号","处境":"布鲁克收到了没有署名的旧信，信里提到了「黄泉果实」。","专长":"黄泉果实","性格":"幽默绅士","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去将难民船带出无风带的信，为何带着旧识的记号？","改命点":"在登上桑尼号协助布鲁克作出与原经历不同的选择，追踪「黄泉果实」相关的后果。","开场白":"布鲁克。这封信提到了「黄泉果实」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"红茶配牛奶","落点":"行囊","品阶":"白","说明":"沸水冲泡后香气清爽，适合结束冥想后与同伴一同饮用。","出处":"海贼王"},{"名称":"宾克斯的美酒四重奏谱","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"海贼王"},{"名称":"鼻歌催眠小提琴曲","落点":"行囊","品阶":"紫","说明":"布鲁克托群友收下的鼻歌催眠小提琴曲，可作行旅之用或换取当地物资。","出处":"海贼王"},{"名称":"鼻歌三丁燕返斩","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"海贼王"}]},{"成员ID":"aee4b4b52bb5","姓名":"罗宾","群昵称":"罗宾","世界":"海贼王","部":"海贼王","战力":32000,"时间点":"花花果实熟练后","处境":"罗宾刚听说有人准备将难民船带出无风带，决定先核实细节再表态。","专长":"花花果实","性格":"沉静腹黑","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"将难民船带出无风带的委托是真是假，谁有办法验明？","改命点":"在花花果实熟练后协助罗宾作出与原经历不同的选择，追踪「花花果实」相关的后果。","开场白":"我叫罗宾。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"考古拓印纸","落点":"行囊","品阶":"白","说明":"罗宾托群友收下的考古拓印纸，可作行旅之用或换取当地物资。","出处":"海贼王"},{"名称":"奥哈拉古字摹本","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"海贼王"},{"名称":"多臂关节擒拿图","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"海贼王"},{"名称":"百花缭乱结翼图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"海贼王"}]},{"成员ID":"9f0d410ac536","姓名":"弗兰奇","群昵称":"弗兰奇","世界":"海贼王","部":"海贼王","战力":32000,"时间点":"两年改造完成","处境":"弗兰奇想用冰镇可乐交换异界见闻。","专长":"改造人","性格":"豪爽感性","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「将难民船带出无风带」这样的难题。","改命点":"在两年改造完成协助弗兰奇作出与原经历不同的选择，追踪「改造人」相关的后果。","开场白":"弗兰奇在此。先送个见面礼如何？我这里还有冰镇可乐，想换个异界故事。","封口":"散修","红包":[{"名称":"冰镇可乐","落点":"行囊","品阶":"白","说明":"来自海贼王的实物，弗兰奇已示范过用法，可在旅途中取用。","出处":"海贼王"},{"名称":"弗兰奇之家修船包","落点":"行囊","品阶":"黄","说明":"弗兰奇托群友收下的弗兰奇之家修船包，可作行旅之用或换取当地物资。","出处":"海贼王"},{"名称":"可乐驱动活塞","落点":"行囊","品阶":"紫","说明":"弗兰奇带在身边的可乐驱动活塞，留作两界相识的纪念。","出处":"海贼王"},{"名称":"风来炮推进图纸","落点":"辅助职业","品阶":"红","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"海贼王"}]},{"成员ID":"e9e66b564186","姓名":"甚平","群昵称":"甚平","世界":"海贼王","部":"海贼王","战力":5000000,"时间点":"加入草帽团","处境":"甚平打算将难民船带出无风带，正在安排接应的人手。","专长":"鱼人空手道","性格":"稳重守义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起将难民船带出无风带。","改命点":"在加入草帽团协助甚平作出与原经历不同的选择，追踪「鱼人空手道」相关的后果。","开场白":"甚平在此。我这边正要将难民船带出无风带。谁有类似的经验？","封口":"散修","红包":[{"名称":"鱼人岛海茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"海贼王"},{"名称":"海流掌舵图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"海贼王"},{"名称":"唐草瓦正拳架势","落点":"功法","品阶":"紫","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"海贼王"},{"名称":"鱼人柔术水心引流法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"海贼王"}]},{"成员ID":"7c260372bf0f","姓名":"山治","群昵称":"山治","世界":"海贼王","部":"海贼王","战力":5000000,"时间点":"魔神风脚觉醒","处境":"山治刚听说有人准备将难民船带出无风带，决定先核实细节再表态。","专长":"恶魔风脚","性格":"绅士多情","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"将难民船带出无风带的委托是真是假，谁有办法验明？","改命点":"在魔神风脚觉醒协助山治作出与原经历不同的选择，追踪「恶魔风脚」相关的后果。","开场白":"我叫山治。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"海上餐厅便当","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"海贼王"},{"名称":"低温锁鲜食谱","落点":"辅助职业","品阶":"紫","说明":"分列备料与下锅次序，照方练习可还原当地风味。","出处":"海贼王"},{"名称":"海行步踏水法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"海贼王"},{"名称":"魔神风脚连踢谱","落点":"功法","品阶":"红","说明":"从姿态和气息的配合开始，逐步演练完整招式，失衡时及时收劲。","出处":"海贼王"}]},{"成员ID":"e78910bc27e5","姓名":"索隆","群昵称":"索隆","世界":"海贼王","部":"海贼王","战力":7500000,"时间点":"三刀流阎王时期","处境":"索隆想用海兽肉下酒菜交换异界见闻。","专长":"三刀流","性格":"坚毅好战","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「将难民船带出无风带」这样的难题。","改命点":"在三刀流阎王时期协助索隆作出与原经历不同的选择，追踪「三刀流」相关的后果。","开场白":"索隆在此。先送个见面礼如何？我这里还有海兽肉下酒菜，想换个异界故事。","封口":"散修","红包":[{"名称":"海兽肉下酒菜","落点":"行囊","品阶":"黄","说明":"索隆带在身边的海兽肉下酒菜，留作两界相识的纪念。","出处":"海贼王"},{"名称":"三刀流咬柄护套","落点":"行囊","品阶":"紫","说明":"来自海贼王的实物，索隆已示范过用法，可在旅途中取用。","出处":"海贼王"},{"名称":"狮子歌歌拔刀式","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"海贼王"},{"名称":"阎王三刀流缠霸法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"海贼王"}]},{"成员ID":"88f19904e27e","姓名":"路飞","群昵称":"草帽小子","世界":"海贼王","部":"海贼王","战力":90000000,"时间点":"五档觉醒","处境":"路飞收到了没有署名的旧信，信里提到了「解放之鼓」。","专长":"解放之鼓","性格":"直率自由","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去将难民船带出无风带的信，为何带着旧识的记号？","改命点":"在五档觉醒协助路飞作出与原经历不同的选择，追踪「解放之鼓」相关的后果。","开场白":"诸位可以叫我路飞。我只问一句，若有人请你将难民船带出无风带，你会先做什么？","封口":"散修","红包":[{"名称":"带骨烤肉","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"海贼王"},{"名称":"伸缩拳陪练靶","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"海贼王"},{"名称":"二档疾冲步法","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"海贼王"},{"名称":"霸王色缠拳示范","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"海贼王"}]},{"成员ID":"aeec92fdf668","姓名":"茶渡泰虎","群昵称":"茶渡泰虎","世界":"死神","部":"死神","战力":32000,"时间点":"完现术修行后","处境":"茶渡泰虎打算修复穿界门的坐标，正在安排接应的人手。","专长":"巨人的右臂","性格":"寡言仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起修复穿界门的坐标。","改命点":"在完现术修行后协助茶渡泰虎作出与原经历不同的选择，追踪「巨人的右臂」相关的后果。","开场白":"我叫茶渡泰虎。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"吉他拨片","落点":"行囊","品阶":"白","说明":"来自死神的实物，茶渡泰虎已示范过用法，可在旅途中取用。","出处":"死神"},{"名称":"拳馆缠手带","落点":"行囊","品阶":"黄","说明":"茶渡泰虎托群友收下的拳馆缠手带，可作行旅之用或换取当地物资。","出处":"死神"},{"名称":"巨人右臂挡拳架","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"死神"},{"名称":"恶魔左臂重击拳谱","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"死神"}]},{"成员ID":"2c897948c47f","姓名":"井上织姬","群昵称":"井上织姬","世界":"死神","部":"死神","战力":400000,"时间点":"虚圈归来","处境":"井上织姬收到了没有署名的旧信，信里提到了「盾舜六花」。","专长":"盾舜六花","性格":"温柔天真","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去修复穿界门的坐标的信，为何带着旧识的记号？","改命点":"在虚圈归来协助井上织姬作出与原经历不同的选择，追踪「盾舜六花」相关的后果。","开场白":"井上织姬。这封信提到了「盾舜六花」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"红豆沙面包","落点":"行囊","品阶":"黄","说明":"井上织姬托群友收下的红豆沙面包，可作行旅之用或换取当地物资。","出处":"死神"},{"名称":"奇味馅料食谱","落点":"辅助职业","品阶":"紫","说明":"分列备料与下锅次序，照方练习可还原当地风味。","出处":"死神"},{"名称":"三天结盾布位图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"死神"},{"名称":"双天归盾修复演示","落点":"行囊","品阶":"红","说明":"井上织姬托群友收下的双天归盾修复演示，可作行旅之用或换取当地物资。","出处":"死神"}]},{"成员ID":"87b412b2aeee","姓名":"阿散井恋次","群昵称":"阿散井恋次","世界":"死神","部":"死神","战力":5000000,"时间点":"卍解重铸","处境":"阿散井恋次想用鲷鱼烧交换异界见闻。","专长":"蛇尾丸","性格":"豪迈重义","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「修复穿界门的坐标」这样的难题。","改命点":"在卍解重铸协助阿散井恋次作出与原经历不同的选择，追踪「蛇尾丸」相关的后果。","开场白":"阿散井恋次在此。先送个见面礼如何？我这里还有鲷鱼烧，想换个异界故事。","封口":"散修","红包":[{"名称":"鲷鱼烧","落点":"行囊","品阶":"黄","说明":"阿散井恋次带在身边的鲷鱼烧，留作两界相识的纪念。","出处":"死神"},{"名称":"蛇尾丸节刃木模","落点":"行囊","品阶":"紫","说明":"来自死神的实物，阿散井恋次已示范过用法，可在旅途中取用。","出处":"死神"},{"名称":"蛇骨回收连斩法","落点":"功法","品阶":"紫","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"死神"},{"名称":"双王蛇尾丸合击谱","落点":"功法","品阶":"红","说明":"从姿态和气息的配合开始，逐步演练完整招式，失衡时及时收劲。","出处":"死神"}]},{"成员ID":"532d53d47ffd","姓名":"朽木露琪亚","群昵称":"朽木露琪亚","世界":"死神","部":"死神","战力":5000000,"时间点":"卍解初成","处境":"朽木露琪亚刚听说有人准备修复穿界门的坐标，决定先核实细节再表态。","专长":"袖白雪","性格":"坚韧认真","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"修复穿界门的坐标的委托是真是假，谁有办法验明？","改命点":"在卍解初成协助朽木露琪亚作出与原经历不同的选择，追踪「袖白雪」相关的后果。","开场白":"我叫朽木露琪亚。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"恰比兔涂鸦卡","落点":"行囊","品阶":"黄","说明":"朽木露琪亚带在身边的恰比兔涂鸦卡，留作两界相识的纪念。","出处":"死神"},{"名称":"义魂丸收纳盒","落点":"行囊","品阶":"紫","说明":"朽木露琪亚带在身边的义魂丸收纳盒，留作两界相识的纪念。","出处":"死神"},{"名称":"初舞月白踏圆图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"死神"},{"名称":"白霞罚渐次解冻法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"死神"}]},{"成员ID":"b49500fd64a8","姓名":"朽木白哉","群昵称":"朽木白哉","世界":"死神","部":"死神","战力":90000000,"时间点":"六番队队长","处境":"朽木白哉手上有两条互相矛盾的消息，眼下只能确认一件事，需要修复穿界门的坐标。","专长":"千本樱","性格":"矜持严谨","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要修复穿界门的坐标，最坏的代价由谁承担？","改命点":"在六番队队长协助朽木白哉作出与原经历不同的选择，追踪「千本樱」相关的后果。","开场白":"朽木白哉在此。有人托我修复穿界门的坐标。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"六番队书法笺","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"死神"},{"名称":"牵星箝仿饰","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"死神"},{"名称":"空蝉脱身步法","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"死神"},{"名称":"千本樱景严歼景剑阵","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"死神"}]},{"成员ID":"9bace0a5f8a0","姓名":"京乐春水","群昵称":"京乐春水","世界":"死神","部":"死神","战力":400000000,"时间点":"总队长就任","处境":"京乐春水收到了没有署名的旧信，信里提到了「花天狂骨」。","专长":"花天狂骨","性格":"随性老练","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去修复穿界门的坐标的信，为何带着旧识的记号？","改命点":"在总队长就任协助京乐春水作出与原经历不同的选择，追踪「花天狂骨」相关的后果。","开场白":"京乐春水。这封信提到了「花天狂骨」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"花纹酒盏","落点":"行囊","品阶":"黄","说明":"来自死神的实物，京乐春水已示范过用法，可在旅途中取用。","出处":"死神"},{"名称":"竹编斗笠","落点":"行囊","品阶":"紫","说明":"来自死神的实物，京乐春水已示范过用法，可在旅途中取用。","出处":"死神"},{"名称":"影鬼藏身步法","落点":"行囊","品阶":"红","说明":"在斗魂台边缘练习急停和斜进，避开直线魂技后从对手侧翼切入。","出处":"死神"},{"名称":"花天狂骨童戏规则卷","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"死神"}]},{"成员ID":"41f75f98fb37","姓名":"更木剑八","群昵称":"更木剑八","世界":"死神","部":"死神","战力":400000000,"时间点":"斩魄刀解放","处境":"更木剑八想用发梢铜铃交换异界见闻。","专长":"野晒","性格":"嗜战豪放","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「修复穿界门的坐标」这样的难题。","改命点":"在斩魄刀解放协助更木剑八作出与原经历不同的选择，追踪「野晒」相关的后果。","开场白":"诸位可以叫我更木剑八。我只问一句，若有人请你修复穿界门的坐标，你会先做什么？","封口":"散修","红包":[{"名称":"发梢铜铃","落点":"行囊","品阶":"黄","说明":"来自死神的实物，更木剑八已示范过用法，可在旅途中取用。","出处":"死神"},{"名称":"灵压负重眼罩练习款","落点":"行囊","品阶":"紫","说明":"更木剑八带在身边的灵压负重眼罩练习款，留作两界相识的纪念。","出处":"死神"},{"名称":"双手持刀一击式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"死神"},{"名称":"野晒断岩斩轨图","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"死神"}]},{"成员ID":"3e351500e72e","姓名":"蓝染惣右介","群昵称":"蓝染惣右介","世界":"死神","部":"死神","战力":800000000,"时间点":"崩玉融合","处境":"蓝染惣右介刚听说有人准备修复穿界门的坐标，决定先核实细节再表态。","专长":"镜花水月","性格":"深沉自负","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"修复穿界门的坐标的委托是真是假，谁有办法验明？","改命点":"在崩玉融合协助蓝染惣右介作出与原经历不同的选择，追踪「镜花水月」相关的后果。","开场白":"蓝染惣右介。先别急着说我是谁。群里有几个人听过「镜花水月」？","封口":"散修","红包":[{"名称":"书法临帖","落点":"行囊","品阶":"黄","说明":"来自死神的实物，蓝染惣右介已示范过用法，可在旅途中取用。","出处":"死神"},{"名称":"伪装灵压披布","落点":"行囊","品阶":"紫","说明":"蓝染惣右介带在身边的伪装灵压披布，留作两界相识的纪念。","出处":"死神"},{"名称":"缚道断空术式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"死神"},{"名称":"黑棺完全咏唱谱","落点":"功法","品阶":"金","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"死神"}]},{"成员ID":"0b884f535d3d","姓名":"黑崎一护","群昵称":"黑崎一护","世界":"死神","部":"死神","战力":3000000000,"时间点":"真斩月觉醒","处境":"黑崎一护打算修复穿界门的坐标，正在安排接应的人手。","专长":"斩月","性格":"倔强护短","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起修复穿界门的坐标。","改命点":"在真斩月觉醒协助黑崎一护作出与原经历不同的选择，追踪「斩月」相关的后果。","开场白":"黑崎一护在此。我这边正要修复穿界门的坐标。谁有类似的经验？","封口":"散修","红包":[{"名称":"空座町代行徽章仿件","落点":"行囊","品阶":"白","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"死神"},{"名称":"斩月双刀木模","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"死神"},{"名称":"月牙天冲挥斩法","落点":"功法","品阶":"红","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"死神"},{"名称":"月牙十字冲合刃式","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"死神"}]},{"成员ID":"9eb750494b71","姓名":"友哈巴赫","群昵称":"友哈巴赫","世界":"死神","部":"死神","战力":200000000000,"时间点":"灵王宫决战","处境":"友哈巴赫刚听说有人准备修复穿界门的坐标，决定先核实细节再表态。","专长":"全知全能","性格":"冷酷霸道","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"修复穿界门的坐标的委托是真是假，谁有办法验明？","改命点":"在灵王宫决战协助友哈巴赫作出与原经历不同的选择，追踪「全知全能」相关的后果。","开场白":"我叫友哈巴赫。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"银架城徽章","落点":"行囊","品阶":"白","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"死神"},{"名称":"灭却师灵弓练习弦","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"死神"},{"名称":"外壳静血装结界图","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"死神"},{"名称":"圣域礼赞阵式","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"死神"}]},{"成员ID":"c55ca3a899c0","姓名":"布尔玛","群昵称":"布尔玛","世界":"龙珠","部":"龙珠","战力":8,"时间点":"胶囊公司研究时","处境":"布尔玛想用万能胶囊盒交换异界见闻。","专长":"龙珠雷达","性格":"聪慧泼辣","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「找回失联的巡警飞船」这样的难题。","改命点":"在胶囊公司研究时协助布尔玛作出与原经历不同的选择，追踪「龙珠雷达」相关的后果。","开场白":"布尔玛在此。先送个见面礼如何？我这里还有万能胶囊盒，想换个异界故事。","封口":"散修","红包":[{"名称":"万能胶囊盒","落点":"行囊","品阶":"白","说明":"布尔玛托群友收下的万能胶囊盒，可作行旅之用或换取当地物资。","出处":"龙珠"},{"名称":"胶囊摩托检修包","落点":"行囊","品阶":"白","说明":"来自龙珠的实物，布尔玛已示范过用法，可在旅途中取用。","出处":"龙珠"},{"名称":"胶囊房屋套件","落点":"行囊","品阶":"黄","说明":"布尔玛带在身边的胶囊房屋套件，留作两界相识的纪念。","出处":"龙珠"},{"名称":"龙珠雷达组装图","落点":"辅助职业","品阶":"紫","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"龙珠"}]},{"成员ID":"5b7b5c30aa5b","姓名":"雅木茶","群昵称":"雅木茶","世界":"龙珠","部":"龙珠","战力":400000,"时间点":"地球武道家时期","处境":"雅木茶收到了没有署名的旧信，信里提到了「狼牙风风拳」。","专长":"狼牙风风拳","性格":"随和好面子","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去找回失联的巡警飞船的信，为何带着旧识的记号？","改命点":"在地球武道家时期协助雅木茶作出与原经历不同的选择，追踪「狼牙风风拳」相关的后果。","开场白":"雅木茶。这封信提到了「狼牙风风拳」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"荒野行军水壶","落点":"行囊","品阶":"黄","说明":"雅木茶带在身边的荒野行军水壶，留作两界相识的纪念。","出处":"龙珠"},{"名称":"棒球队签名球","落点":"行囊","品阶":"紫","说明":"雅木茶带在身边的棒球队签名球，留作两界相识的纪念。","出处":"龙珠"},{"名称":"狼牙风风拳连招","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"龙珠"},{"名称":"操气弹转向法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"龙珠"}]},{"成员ID":"eb1ea0988242","姓名":"龟仙人","群昵称":"龟仙人","世界":"龙珠","部":"龙珠","战力":800000000,"时间点":"武道会指导期","处境":"有人借「万国惊天掌」的名头发布消息，龟仙人正追查源头。","专长":"万国惊天掌","性格":"诙谐好色","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于找回失联的巡警飞船，第一份消息是谁传出的？","改命点":"在武道会指导期协助龟仙人作出与原经历不同的选择，追踪「万国惊天掌」相关的后果。","开场白":"我叫龟仙人。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"龟仙岛花衬衫","落点":"行囊","品阶":"黄","说明":"龟仙人带在身边的龟仙岛花衬衫，留作两界相识的纪念。","出处":"龙珠"},{"名称":"送奶修行路线图","落点":"行囊","品阶":"紫","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"龙珠"},{"名称":"负重龟壳","落点":"行囊","品阶":"红","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"龙珠"},{"名称":"万国惊天掌控气诀","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"龙珠"}]},{"成员ID":"e6554899e86c","姓名":"天津饭","群昵称":"天津饭","世界":"龙珠","部":"龙珠","战力":400000000,"时间点":"三目修行期","处境":"天津饭手上有两条互相矛盾的消息，眼下只能确认一件事，需要找回失联的巡警飞船。","专长":"气功炮","性格":"自律严肃","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要找回失联的巡警飞船，最坏的代价由谁承担？","改命点":"在三目修行期协助天津饭作出与原经历不同的选择，追踪「气功炮」相关的后果。","开场白":"诸位可以叫我天津饭。我只问一句，若有人请你找回失联的巡警飞船，你会先做什么？","封口":"散修","红包":[{"名称":"鹤仙流练功腰带","落点":"行囊","品阶":"黄","说明":"来自龙珠的实物，天津饭已示范过用法，可在旅途中取用。","出处":"龙珠"},{"名称":"排球拳三段式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"龙珠"},{"名称":"四身拳分气法","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"龙珠"},{"名称":"气功炮聚气手型","落点":"功法","品阶":"金","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"龙珠"}]},{"成员ID":"cd59fae183bc","姓名":"克林","群昵称":"克林","世界":"龙珠","部":"龙珠","战力":12000000000,"时间点":"那美克星归来","处境":"克林刚听说有人准备找回失联的巡警飞船，决定先核实细节再表态。","专长":"气圆斩","性格":"机智讲义气","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找回失联的巡警飞船的委托是真是假，谁有办法验明？","改命点":"在那美克星归来协助克林作出与原经历不同的选择，追踪「气圆斩」相关的后果。","开场白":"克林。先别急着说我是谁。群里有几个人听过「气圆斩」？","封口":"散修","红包":[{"名称":"多林寺练功鞋","落点":"行囊","品阶":"黄","说明":"克林带在身边的多林寺练功鞋，留作两界相识的纪念。","出处":"龙珠"},{"名称":"龟仙流练功护腕","落点":"行囊","品阶":"紫","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"龙珠"},{"名称":"扩散能量波控向法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"龙珠"},{"名称":"气圆斩凝刃诀","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"龙珠"}]},{"成员ID":"c47ee212a6c7","姓名":"比克","群昵称":"比克","世界":"龙珠","部":"龙珠","战力":500000000000,"时间点":"与神融合","处境":"比克刚听说有人准备找回失联的巡警飞船，决定先核实细节再表态。","专长":"魔贯光杀炮","性格":"冷静严厉","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找回失联的巡警飞船的委托是真是假，谁有办法验明？","改命点":"在与神融合协助比克作出与原经历不同的选择，追踪「魔贯光杀炮」相关的后果。","开场白":"我叫比克。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"荒野水囊","落点":"行囊","品阶":"黄","说明":"来自龙珠的实物，比克已示范过用法，可在旅途中取用。","出处":"龙珠"},{"名称":"负重白披风","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"龙珠"},{"名称":"多重追踪气弹阵","落点":"辅助职业","品阶":"红","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"龙珠"},{"名称":"魔贯光杀炮螺旋聚气法","落点":"功法","品阶":"金","说明":"战斗间隙取用，配合吐纳加快魂力恢复，连续使用时药效会减弱。","出处":"龙珠"}]},{"成员ID":"8f54128e032c","姓名":"贝吉塔","群昵称":"贝吉塔","世界":"龙珠","部":"龙珠","战力":10000000000000,"时间点":"超蓝时期","处境":"贝吉塔想用赛亚战斗服内衬交换异界见闻。","专长":"加力炮","性格":"骄傲好胜","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「找回失联的巡警飞船」这样的难题。","改命点":"在超蓝时期协助贝吉塔作出与原经历不同的选择，追踪「加力炮」相关的后果。","开场白":"贝吉塔在此。先送个见面礼如何？我这里还有赛亚战斗服内衬，想换个异界故事。","封口":"散修","红包":[{"名称":"赛亚战斗服内衬","落点":"行囊","品阶":"黄","说明":"来自龙珠的实物，贝吉塔已示范过用法，可在旅途中取用。","出处":"龙珠"},{"名称":"重力训练舱课表","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"龙珠"},{"名称":"加力炮对冲架势","落点":"功法","品阶":"金","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"龙珠"},{"名称":"终极闪光压气诀","落点":"功法","品阶":"彩","说明":"双掌间逐次压缩自己的气，以稳定光束为先，再提高瞬间释放强度。","出处":"龙珠"}]},{"成员ID":"bbcbace047ce","姓名":"卡卡罗特","群昵称":"孙悟空（赛亚人）","世界":"龙珠","部":"龙珠","战力":10000000000000,"时间点":"自在极意时期","处境":"卡卡罗特收到了没有署名的旧信，信里提到了「龟派气功」。","专长":"龟派气功","性格":"天真好战","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去找回失联的巡警飞船的信，为何带着旧识的记号？","改命点":"在自在极意时期协助卡卡罗特作出与原经历不同的选择，追踪「龟派气功」相关的后果。","开场白":"卡卡罗特。这封信提到了「龟派气功」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"包子山野餐饭盒","落点":"行囊","品阶":"黄","说明":"来自龙珠的实物，卡卡罗特已示范过用法，可在旅途中取用。","出处":"龙珠"},{"名称":"龟派气功移动靶","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"龙珠"},{"名称":"瞬间移动感气法","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"龙珠"},{"名称":"自在极意避招演武","落点":"天赋能力","品阶":"彩","说明":"反复观察身体先于思绪避开攻击的瞬间，训练放松与条件反应。","出处":"龙珠"}]},{"成员ID":"5a1c2b7fcb92","姓名":"比鲁斯","群昵称":"比鲁斯","世界":"龙珠","部":"龙珠","战力":10000000000000,"时间点":"破坏神苏醒","处境":"有人借「破坏神」的名头发布消息，比鲁斯正追查源头。","专长":"破坏神","性格":"贪吃任性","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于找回失联的巡警飞船，第一份消息是谁传出的？","改命点":"在破坏神苏醒协助比鲁斯作出与原经历不同的选择，追踪「破坏神」相关的后果。","开场白":"我叫比鲁斯。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"地球布丁","落点":"行囊","品阶":"黄","说明":"来自龙珠的实物，比鲁斯已示范过用法，可在旅途中取用。","出处":"龙珠"},{"名称":"破坏神星午睡枕","落点":"行囊","品阶":"紫","说明":"来自龙珠的实物，比鲁斯已示范过用法，可在旅途中取用。","出处":"龙珠"},{"名称":"一指弹击控力法","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"龙珠"},{"名称":"破坏能量微量演示","落点":"精神力","品阶":"彩","说明":"以无害的微粒消散影像演示破坏边缘，学习识别力量失稳并收手。","出处":"龙珠"}]},{"成员ID":"fc8c513082f5","姓名":"维斯","群昵称":"维斯","世界":"龙珠","部":"龙珠","战力":1000000000000000,"时间点":"天使指导期","处境":"维斯手上有两条互相矛盾的消息，眼下只能确认一件事，需要找回失联的巡警飞船。","专长":"天使权杖","性格":"从容爱美食","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要找回失联的巡警飞船，最坏的代价由谁承担？","改命点":"在天使指导期协助维斯作出与原经历不同的选择，追踪「天使权杖」相关的后果。","开场白":"维斯在此。有人托我找回失联的巡警飞船。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"天使下午茶盒","落点":"行囊","品阶":"黄","说明":"维斯带在身边的天使下午茶盒，留作两界相识的纪念。","出处":"龙珠"},{"名称":"天使印记训练服","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"龙珠"},{"名称":"无意识闪避铃阵","落点":"功法","品阶":"金","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"龙珠"},{"名称":"神之气内敛修行法","落点":"功法","品阶":"彩","说明":"行走与交手时练习让气在体内循环，减少外泄，提高精细控制。","出处":"龙珠"}]},{"成员ID":"3b4b45091335","姓名":"伊地知洁高","群昵称":"伊地知洁高","世界":"咒术回战","部":"咒术回战","战力":60,"时间点":"辅助监督任职","处境":"伊地知洁高手上有两条互相矛盾的消息，眼下只能确认一件事，需要引导幸存者走出帐幕。","专长":"辅助监督","性格":"谨慎尽责","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要引导幸存者走出帐幕，最坏的代价由谁承担？","改命点":"在辅助监督任职协助伊地知洁高作出与原经历不同的选择，追踪「辅助监督」相关的后果。","开场白":"诸位可以叫我伊地知洁高。我只问一句，若有人请你引导幸存者走出帐幕，你会先做什么？","封口":"散修","红包":[{"名称":"高专接送时刻表","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"咒术回战"},{"名称":"咒灵现场记录纸","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"咒术回战"},{"名称":"辅助监督疏散预案","落点":"行囊","品阶":"黄","说明":"伊地知洁高托群友收下的辅助监督疏散预案，可作行旅之用或换取当地物资。","出处":"咒术回战"},{"名称":"帐的基础咒词","落点":"行囊","品阶":"紫","说明":"伊地知洁高带在身边的帐的基础咒词，留作两界相识的纪念。","出处":"咒术回战"}]},{"成员ID":"5ce8f86495b4","姓名":"钉崎野蔷薇","群昵称":"钉崎野蔷薇","世界":"咒术回战","部":"咒术回战","战力":3200,"时间点":"高专一年级","处境":"钉崎野蔷薇刚听说有人准备引导幸存者走出帐幕，决定先核实细节再表态。","专长":"刍灵咒法","性格":"爽利自信","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"引导幸存者走出帐幕的委托是真是假，谁有办法验明？","改命点":"在高专一年级协助钉崎野蔷薇作出与原经历不同的选择，追踪「刍灵咒法」相关的后果。","开场白":"我叫钉崎野蔷薇。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"东京购物小镜","落点":"行囊","品阶":"白","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"咒术回战"},{"名称":"桃红钉袋","落点":"行囊","品阶":"黄","说明":"来自咒术回战的实物，钉崎野蔷薇已示范过用法，可在旅途中取用。","出处":"咒术回战"},{"名称":"刍灵草偶编法","落点":"辅助职业","品阶":"紫","说明":"从辨材到用量逐项练习，可减少配药时损耗与药性冲突。","出处":"咒术回战"},{"名称":"簪的延时注咒诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"咒术回战"}]},{"成员ID":"f432ba27b7f9","姓名":"伏黑惠","群昵称":"伏黑惠","世界":"咒术回战","部":"咒术回战","战力":3200,"时间点":"十种影法术修炼","处境":"伏黑惠打算引导幸存者走出帐幕，正在安排接应的人手。","专长":"十种影法术","性格":"寡言重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起引导幸存者走出帐幕。","改命点":"在十种影法术修炼协助伏黑惠作出与原经历不同的选择，追踪「十种影法术」相关的后果。","开场白":"伏黑惠在此。我这边正要引导幸存者走出帐幕。谁有类似的经验？","封口":"散修","红包":[{"名称":"玉犬口粮","落点":"行囊","品阶":"白","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"咒术回战"},{"名称":"式神手影剪纸","落点":"行囊","品阶":"黄","说明":"伏黑惠带在身边的式神手影剪纸，留作两界相识的纪念。","出处":"咒术回战"},{"名称":"影中收具练法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"咒术回战"},{"名称":"鵺与蛤蟆合击图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"咒术回战"}]},{"成员ID":"20e974250d94","姓名":"七海建人","群昵称":"七海建人","世界":"咒术回战","部":"咒术回战","战力":32000,"时间点":"重返术师","处境":"七海建人收到了没有署名的旧信，信里提到了「十划咒法」。","专长":"十划咒法","性格":"理性务实","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去引导幸存者走出帐幕的信，为何带着旧识的记号？","改命点":"在重返术师协助七海建人作出与原经历不同的选择，追踪「十划咒法」相关的后果。","开场白":"七海建人。这封信提到了「十划咒法」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"面包店三明治","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"咒术回战"},{"名称":"斑点领带","落点":"行囊","品阶":"黄","说明":"来自咒术回战的实物，七海建人已示范过用法，可在旅途中取用。","出处":"咒术回战"},{"名称":"七三分割练习尺","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"咒术回战"},{"名称":"加班束缚调息法","落点":"功法","品阶":"红","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"咒术回战"}]},{"成员ID":"6756488cae9a","姓名":"东堂葵","群昵称":"东堂葵","世界":"咒术回战","部":"咒术回战","战力":32000,"时间点":"高专三年级","处境":"东堂葵想用高田小妹应援扇交换异界见闻。","专长":"不义游戏","性格":"豪迈跳脱","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「引导幸存者走出帐幕」这样的难题。","改命点":"在高专三年级协助东堂葵作出与原经历不同的选择，追踪「不义游戏」相关的后果。","开场白":"我叫东堂葵。你们那里的规矩听着倒新鲜，我也拿件趣事来换。","封口":"散修","红包":[{"名称":"高田小妹应援扇","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"咒术回战"},{"名称":"握力训练环","落点":"行囊","品阶":"黄","说明":"东堂葵托群友收下的握力训练环，可作行旅之用或换取当地物资。","出处":"咒术回战"},{"名称":"咒力全身流转练法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"咒术回战"},{"名称":"不义游戏拍手佯攻谱","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"咒术回战"}]},{"成员ID":"8c3efd86bb0d","姓名":"禅院真希","群昵称":"禅院真希","世界":"咒术回战","部":"咒术回战","战力":400000,"时间点":"天与咒缚完全觉醒","处境":"禅院真希手上有两条互相矛盾的消息，眼下只能确认一件事，需要引导幸存者走出帐幕。","专长":"释魂刀","性格":"刚毅不屈","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要引导幸存者走出帐幕，最坏的代价由谁承担？","改命点":"在天与咒缚完全觉醒协助禅院真希作出与原经历不同的选择，追踪「释魂刀」相关的后果。","开场白":"禅院真希在此。有人托我引导幸存者走出帐幕。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"咒具保养油","落点":"行囊","品阶":"白","说明":"禅院真希托群友收下的咒具保养油，可作行旅之用或换取当地物资。","出处":"咒术回战"},{"名称":"长柄咒具绑带","落点":"行囊","品阶":"黄","说明":"禅院真希带在身边的长柄咒具绑带，留作两界相识的纪念。","出处":"咒术回战"},{"名称":"咒具换手连击式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"咒术回战"},{"名称":"释魂刀感知万物练法","落点":"天赋能力","品阶":"红","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"咒术回战"}]},{"成员ID":"2c8b2500666d","姓名":"虎杖悠仁","群昵称":"虎杖悠仁","世界":"咒术回战","部":"咒术回战","战力":32000,"时间点":"黑闪熟练后","处境":"虎杖悠仁想用肉丸火锅底料交换异界见闻。","专长":"黑闪","性格":"善良热忱","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「引导幸存者走出帐幕」这样的难题。","改命点":"在黑闪熟练后协助虎杖悠仁作出与原经历不同的选择，追踪「黑闪」相关的后果。","开场白":"虎杖悠仁在此。先送个见面礼如何？我这里还有肉丸火锅底料，想换个异界故事。","封口":"散修","红包":[{"名称":"肉丸火锅底料","落点":"行囊","品阶":"白","说明":"在营地架锅煮开后适合涮肉，辛香能盖住兽肉的腥膻，足够小队分食一餐。","出处":"咒术回战"},{"名称":"电影鉴赏训练清单","落点":"行囊","品阶":"黄","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"咒术回战"},{"名称":"径庭拳二段劲","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"咒术回战"},{"名称":"黑闪咒力同步练法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"咒术回战"}]},{"成员ID":"98b19c07197e","姓名":"乙骨忧太","群昵称":"乙骨忧太","世界":"咒术回战","部":"咒术回战","战力":400000,"时间点":"特级术师归国","处境":"乙骨忧太刚听说有人准备引导幸存者走出帐幕，决定先核实细节再表态。","专长":"术式模仿","性格":"谦和护友","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"引导幸存者走出帐幕的委托是真是假，谁有办法验明？","改命点":"在特级术师归国协助乙骨忧太作出与原经历不同的选择，追踪「术式模仿」相关的后果。","开场白":"诸位可以叫我乙骨忧太。我只问一句，若有人请你引导幸存者走出帐幕，你会先做什么？","封口":"散修","红包":[{"名称":"海外香料饭包","落点":"行囊","品阶":"黄","说明":"乙骨忧太带在身边的海外香料饭包，留作两界相识的纪念。","出处":"咒术回战"},{"名称":"咒力灌刀练习鞘","落点":"行囊","品阶":"紫","说明":"来自咒术回战的实物，乙骨忧太已示范过用法，可在旅途中取用。","出处":"咒术回战"},{"名称":"反转术式对外治疗法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"咒术回战"},{"名称":"术式模仿接续演练图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"咒术回战"}]},{"成员ID":"21fd72adc989","姓名":"五条悟","群昵称":"五条悟","世界":"咒术回战","部":"咒术回战","战力":5000000,"时间点":"无下限全盛期","处境":"五条悟想用喜久福毛豆大福交换异界见闻。","专长":"无下限术式","性格":"轻佻自信","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「引导幸存者走出帐幕」这样的难题。","改命点":"在无下限全盛期协助五条悟作出与原经历不同的选择，追踪「无下限术式」相关的后果。","开场白":"五条悟在此。先送个见面礼如何？我这里还有喜久福毛豆大福，想换个异界故事。","封口":"散修","红包":[{"名称":"喜久福毛豆大福","落点":"行囊","品阶":"黄","说明":"来自咒术回战的实物，五条悟已示范过用法，可在旅途中取用。","出处":"咒术回战"},{"名称":"遮光黑眼罩","落点":"行囊","品阶":"紫","说明":"五条悟托群友收下的遮光黑眼罩，可作行旅之用或换取当地物资。","出处":"咒术回战"},{"名称":"咒力恒定训练咒骸","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"咒术回战"},{"名称":"无下限自动筛选演示","落点":"辅助职业","品阶":"红","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"咒术回战"}]},{"成员ID":"5498078f89e7","姓名":"两面宿傩","群昵称":"两面宿傩","世界":"咒术回战","部":"咒术回战","战力":5000000,"时间点":"完全受肉","处境":"两面宿傩收到了没有署名的旧信，信里提到了「伏魔御厨子」。","专长":"伏魔御厨子","性格":"残忍傲慢","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去引导幸存者走出帐幕的信，为何带着旧识的记号？","改命点":"在完全受肉协助两面宿傩作出与原经历不同的选择，追踪「伏魔御厨子」相关的后果。","开场白":"两面宿傩。这封信提到了「伏魔御厨子」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"平安祭器仿盏","落点":"行囊","品阶":"黄","说明":"两面宿傩带在身边的平安祭器仿盏，留作两界相识的纪念。","出处":"咒术回战"},{"名称":"四臂结印木雕","落点":"行囊","品阶":"紫","说明":"两面宿傩带在身边的四臂结印木雕，留作两界相识的纪念。","出处":"咒术回战"},{"名称":"解与捌斩痕拓片","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"咒术回战"},{"名称":"开放式领域边界图","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"咒术回战"}]},{"成员ID":"d78eeec42ae5","姓名":"神崎葵","群昵称":"神崎葵","世界":"鬼灭之刃","部":"鬼灭之刃","战力":60,"时间点":"蝶屋照护","处境":"有人借「蝶屋护理」的名头发布消息，神崎葵正追查源头。","专长":"蝶屋护理","性格":"严厉心软","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于护送隐部伤员抵达蝶屋，第一份消息是谁传出的？","改命点":"在蝶屋照护协助神崎葵作出与原经历不同的选择，追踪「蝶屋护理」相关的后果。","开场白":"我叫神崎葵。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"蝶屋饭团","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"鬼灭之刃"},{"名称":"药浴香囊","落点":"行囊","品阶":"白","说明":"来自鬼灭之刃的实物，神崎葵已示范过用法，可在旅途中取用。","出处":"鬼灭之刃"},{"名称":"康复泼茶杯组","落点":"行囊","品阶":"黄","说明":"神崎葵带在身边的康复泼茶杯组，留作两界相识的纪念。","出处":"鬼灭之刃"},{"名称":"蝶屋机能恢复全套操","落点":"行囊","品阶":"紫","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"鬼灭之刃"}]},{"成员ID":"34cdc4199ce2","姓名":"嘴平伊之助","群昵称":"嘴平伊之助","世界":"鬼灭之刃","部":"鬼灭之刃","战力":300,"时间点":"最终选拔后","处境":"嘴平伊之助手上有两条互相矛盾的消息，眼下只能确认一件事，需要护送隐部伤员抵达蝶屋。","专长":"兽之呼吸","性格":"莽撞好胜","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护送隐部伤员抵达蝶屋，最坏的代价由谁承担？","改命点":"在最终选拔后协助嘴平伊之助作出与原经历不同的选择，追踪「兽之呼吸」相关的后果。","开场白":"嘴平伊之助在此。有人托我护送隐部伤员抵达蝶屋。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"山野橡果串","落点":"行囊","品阶":"白","说明":"嘴平伊之助托群友收下的山野橡果串，可作行旅之用或换取当地物资。","出处":"鬼灭之刃"},{"名称":"野猪毛护胫","落点":"行囊","品阶":"黄","说明":"嘴平伊之助托群友收下的野猪毛护胫，可作行旅之用或换取当地物资。","出处":"鬼灭之刃"},{"名称":"双刀獠牙刃样","落点":"行囊","品阶":"黄","说明":"嘴平伊之助带在身边的双刀獠牙刃样，留作两界相识的纪念。","出处":"鬼灭之刃"},{"名称":"兽之呼吸双刃撕裂式","落点":"功法","品阶":"紫","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"鬼灭之刃"}]},{"成员ID":"9f949a45c759","姓名":"栗花落香奈乎","群昵称":"栗花落香奈乎","世界":"鬼灭之刃","部":"鬼灭之刃","战力":300,"时间点":"花之呼吸传人","处境":"栗花落香奈乎收到了没有署名的旧信，信里提到了「花之呼吸」。","专长":"花之呼吸","性格":"文静细腻","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去护送隐部伤员抵达蝶屋的信，为何带着旧识的记号？","改命点":"在花之呼吸传人协助栗花落香奈乎作出与原经历不同的选择，追踪「花之呼吸」相关的后果。","开场白":"栗花落香奈乎。这封信提到了「花之呼吸」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"蝶纹缎带","落点":"行囊","品阶":"白","说明":"来自鬼灭之刃的实物，栗花落香奈乎已示范过用法，可在旅途中取用。","出处":"鬼灭之刃"},{"名称":"抛掷练习铜币","落点":"行囊","品阶":"黄","说明":"栗花落香奈乎带在身边的抛掷练习铜币，留作两界相识的纪念。","出处":"鬼灭之刃"},{"名称":"全集中常中吹瓢组","落点":"行囊","品阶":"黄","说明":"栗花落香奈乎托群友收下的全集中常中吹瓢组，可作行旅之用或换取当地物资。","出处":"鬼灭之刃"},{"名称":"花之呼吸涡桃步法","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"鬼灭之刃"}]},{"成员ID":"800130953cd8","姓名":"我妻善逸","群昵称":"我妻善逸","世界":"鬼灭之刃","部":"鬼灭之刃","战力":300,"时间点":"雷之呼吸熟练后","处境":"我妻善逸打算护送隐部伤员抵达蝶屋，正在安排接应的人手。","专长":"霹雳一闪","性格":"胆怯重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送隐部伤员抵达蝶屋。","改命点":"在雷之呼吸熟练后协助我妻善逸作出与原经历不同的选择，追踪「霹雳一闪」相关的后果。","开场白":"我叫我妻善逸。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"雀食小袋","落点":"行囊","品阶":"白","说明":"来自鬼灭之刃的实物，我妻善逸已示范过用法，可在旅途中取用。","出处":"鬼灭之刃"},{"名称":"雷纹足袋","落点":"行囊","品阶":"黄","说明":"来自鬼灭之刃的实物，我妻善逸已示范过用法，可在旅途中取用。","出处":"鬼灭之刃"},{"名称":"辨音听位练耳铃","落点":"行囊","品阶":"黄","说明":"来自鬼灭之刃的实物，我妻善逸已示范过用法，可在旅途中取用。","出处":"鬼灭之刃"},{"名称":"霹雳一闪六连步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"鬼灭之刃"}]},{"成员ID":"a00b77373c59","姓名":"灶门祢豆子","群昵称":"灶门祢豆子","世界":"鬼灭之刃","部":"鬼灭之刃","战力":3200,"时间点":"克服阳光后","处境":"灶门祢豆子想用粉色麻叶纹布交换异界见闻。","专长":"爆血","性格":"温顺护亲","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「护送隐部伤员抵达蝶屋」这样的难题。","改命点":"在克服阳光后协助灶门祢豆子作出与原经历不同的选择，追踪「爆血」相关的后果。","开场白":"诸位可以叫我灶门祢豆子。我只问一句，若有人请你护送隐部伤员抵达蝶屋，你会先做什么？","封口":"散修","红包":[{"名称":"粉色麻叶纹布","落点":"行囊","品阶":"白","说明":"灶门祢豆子带在身边的粉色麻叶纹布，留作两界相识的纪念。","出处":"鬼灭之刃"},{"名称":"竹筒编绳","落点":"行囊","品阶":"黄","说明":"来自鬼灭之刃的实物，灶门祢豆子已示范过用法，可在旅途中取用。","出处":"鬼灭之刃"},{"名称":"迷你背箱缝制图","落点":"辅助职业","品阶":"黄","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"鬼灭之刃"},{"名称":"爆血赫刀淬火演示","落点":"辅助职业","品阶":"紫","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"鬼灭之刃"}]},{"成员ID":"72c98679194d","姓名":"富冈义勇","群昵称":"富冈义勇","世界":"鬼灭之刃","部":"鬼灭之刃","战力":3200,"时间点":"水柱在任","处境":"富冈义勇刚听说有人准备护送隐部伤员抵达蝶屋，决定先核实细节再表态。","专长":"水之呼吸","性格":"沉默内敛","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送隐部伤员抵达蝶屋的委托是真是假，谁有办法验明？","改命点":"在水柱在任协助富冈义勇作出与原经历不同的选择，追踪「水之呼吸」相关的后果。","开场白":"富冈义勇。先别急着说我是谁。群里有几个人听过「水之呼吸」？","封口":"散修","红包":[{"名称":"鲑鱼萝卜煮","落点":"行囊","品阶":"白","说明":"富冈义勇托群友收下的鲑鱼萝卜煮，可作行旅之用或换取当地物资。","出处":"鬼灭之刃"},{"名称":"拼色羽织布样","落点":"行囊","品阶":"黄","说明":"富冈义勇带在身边的拼色羽织布样，留作两界相识的纪念。","出处":"鬼灭之刃"},{"名称":"水面斩击起手式","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"鬼灭之刃"},{"名称":"水之呼吸凪的静刀法","落点":"功法","品阶":"紫","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"鬼灭之刃"}]},{"成员ID":"09ddc548dc08","姓名":"灶门炭治郎","群昵称":"灶门炭治郎","世界":"鬼灭之刃","部":"鬼灭之刃","战力":3200,"时间点":"斑纹开启","处境":"有人借「火之神神乐」的名头发布消息，灶门炭治郎正追查源头。","专长":"火之神神乐","性格":"温厚坚毅","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于护送隐部伤员抵达蝶屋，第一份消息是谁传出的？","改命点":"在斑纹开启协助灶门炭治郎作出与原经历不同的选择，追踪「火之神神乐」相关的后果。","开场白":"我叫灶门炭治郎。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"炭窑木炭包","落点":"行囊","品阶":"白","说明":"灶门炭治郎托群友收下的炭窑木炭包，可作行旅之用或换取当地物资。","出处":"鬼灭之刃"},{"名称":"山路辨味练习瓶","落点":"行囊","品阶":"黄","说明":"来自鬼灭之刃的实物，灶门炭治郎已示范过用法，可在旅途中取用。","出处":"鬼灭之刃"},{"名称":"隙之线试斩靶","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"鬼灭之刃"},{"名称":"火之神神乐圆舞谱","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"鬼灭之刃"}]},{"成员ID":"997231eecf0c","姓名":"悲鸣屿行冥","群昵称":"悲鸣屿行冥","世界":"鬼灭之刃","部":"鬼灭之刃","战力":10000,"时间点":"岩柱全盛","处境":"悲鸣屿行冥刚听说有人准备护送隐部伤员抵达蝶屋，决定先核实细节再表态。","专长":"岩之呼吸","性格":"慈悲沉稳","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送隐部伤员抵达蝶屋的委托是真是假，谁有办法验明？","改命点":"在岩柱全盛协助悲鸣屿行冥作出与原经历不同的选择，追踪「岩之呼吸」相关的后果。","开场白":"悲鸣屿行冥。先别急着说我是谁。群里有几个人听过「岩之呼吸」？","封口":"散修","红包":[{"名称":"念珠串编绳","落点":"行囊","品阶":"白","说明":"悲鸣屿行冥托群友收下的念珠串编绳，可作行旅之用或换取当地物资。","出处":"鬼灭之刃"},{"名称":"瀑下诵经节拍","落点":"行囊","品阶":"黄","说明":"悲鸣屿行冥带在身边的瀑下诵经节拍，留作两界相识的纪念。","出处":"鬼灭之刃"},{"名称":"石推反复动作练法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"鬼灭之刃"},{"名称":"岩之呼吸链斧合击谱","落点":"功法","品阶":"紫","说明":"从姿态和气息的配合开始，逐步演练完整招式，失衡时及时收劲。","出处":"鬼灭之刃"}]},{"成员ID":"8bb7e84244ca","姓名":"鬼舞辻无惨","群昵称":"鬼舞辻无惨","世界":"鬼灭之刃","部":"鬼灭之刃","战力":32000,"时间点":"无限城决战前","处境":"鬼舞辻无惨手上有两条互相矛盾的消息，眼下只能确认一件事，需要护送隐部伤员抵达蝶屋。","专长":"鬼之始祖","性格":"暴虐多疑","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护送隐部伤员抵达蝶屋，最坏的代价由谁承担？","改命点":"在无限城决战前协助鬼舞辻无惨作出与原经历不同的选择，追踪「鬼之始祖」相关的后果。","开场白":"鬼舞辻无惨在此。有人托我护送隐部伤员抵达蝶屋。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"月彦款礼帽","落点":"行囊","品阶":"白","说明":"鬼舞辻无惨托群友收下的月彦款礼帽，可作行旅之用或换取当地物资。","出处":"鬼灭之刃"},{"名称":"青色彼岸花寻访图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"鬼灭之刃"},{"名称":"人形伪装容貌谱","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"鬼灭之刃"},{"名称":"无限城鬼众调度图","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"鬼灭之刃"}]},{"成员ID":"a1effda797dc","姓名":"继国缘一","群昵称":"继国缘一","世界":"鬼灭之刃","部":"鬼灭之刃","战力":60000,"时间点":"战国剑士全盛期","处境":"继国缘一刚听说有人准备护送隐部伤员抵达蝶屋，决定先核实细节再表态。","专长":"日之呼吸","性格":"谦和淡泊","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送隐部伤员抵达蝶屋的委托是真是假，谁有办法验明？","改命点":"在战国剑士全盛期协助继国缘一作出与原经历不同的选择，追踪「日之呼吸」相关的后果。","开场白":"我叫继国缘一。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"竹笛削制样本","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"鬼灭之刃"},{"名称":"木偶剑型定位图","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"鬼灭之刃"},{"名称":"通透世界观息法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"鬼灭之刃"},{"名称":"日之呼吸十二型连舞","落点":"功法","品阶":"紫","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"鬼灭之刃"}]},{"成员ID":"c8ece1790912","姓名":"希斯特利亚","群昵称":"希斯特利亚","世界":"进击的巨人","部":"进击的巨人","战力":8,"时间点":"女王加冕后","处境":"希斯特利亚收到了没有署名的旧信，信里提到了「城墙女王」。","专长":"城墙女王","性格":"温柔坚强","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去在城墙破口前转移平民的信，为何带着旧识的记号？","改命点":"在女王加冕后协助希斯特利亚作出与原经历不同的选择，追踪「城墙女王」相关的后果。","开场白":"希斯特利亚。这封信提到了「城墙女王」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"王家牧场鲜奶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"进击的巨人"},{"名称":"孤儿院绘本","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"进击的巨人"},{"名称":"荒地牧场开垦图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"进击的巨人"},{"名称":"地下街孤儿安置章程","落点":"行囊","品阶":"紫","说明":"希斯特利亚带在身边的地下街孤儿安置章程，留作两界相识的纪念。","出处":"进击的巨人"}]},{"成员ID":"75bfff383232","姓名":"让·基尔希斯坦","群昵称":"让·基尔希斯坦","世界":"进击的巨人","部":"进击的巨人","战力":60,"时间点":"调查兵团服役","处境":"让·基尔希斯坦收到了没有署名的旧信，信里提到了「立体机动」。","专长":"立体机动","性格":"务实坦率","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去在城墙破口前转移平民的信，为何带着旧识的记号？","改命点":"在调查兵团服役协助让·基尔希斯坦作出与原经历不同的选择，追踪「立体机动」相关的后果。","开场白":"诸位可以叫我让·基尔希斯坦。我只问一句，若有人请你在城墙破口前转移平民，你会先做什么？","封口":"散修","红包":[{"名称":"蛋包饭便当","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"进击的巨人"},{"名称":"骏马速写簿","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"进击的巨人"},{"名称":"瓦斯余量估算表","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"进击的巨人"},{"名称":"城区机动撤队指挥图","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"进击的巨人"}]},{"成员ID":"1c83b3f05f97","姓名":"萨莎·布劳斯","群昵称":"萨莎·布劳斯","世界":"进击的巨人","部":"进击的巨人","战力":60,"时间点":"萨莎随队远征","处境":"有人借「猎弓」的名头发布消息，萨莎·布劳斯正追查源头。","专长":"猎弓","性格":"贪吃率真","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于在城墙破口前转移平民，第一份消息是谁传出的？","改命点":"在萨莎随队远征协助萨莎·布劳斯作出与原经历不同的选择，追踪「猎弓」相关的后果。","开场白":"我叫萨莎·布劳斯。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"烤白薯","落点":"行囊","品阶":"白","说明":"萨莎·布劳斯带在身边的烤白薯，留作两界相识的纪念。","出处":"进击的巨人"},{"名称":"风干鹿肉","落点":"行囊","品阶":"黄","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"进击的巨人"},{"名称":"林地辨踪哨","落点":"行囊","品阶":"黄","说明":"萨莎·布劳斯托群友收下的林地辨踪哨，可作行旅之用或换取当地物资。","出处":"进击的巨人"},{"名称":"猎弓听声盲射法","落点":"天赋能力","品阶":"紫","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"进击的巨人"}]},{"成员ID":"ccf791578d44","姓名":"韩吉·佐耶","群昵称":"韩吉·佐耶","世界":"进击的巨人","部":"进击的巨人","战力":60,"时间点":"接任团长","处境":"韩吉·佐耶想用护目镜备用片交换异界见闻。","专长":"巨人研究","性格":"好奇狂热","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「在城墙破口前转移平民」这样的难题。","改命点":"在接任团长协助韩吉·佐耶作出与原经历不同的选择，追踪「巨人研究」相关的后果。","开场白":"韩吉·佐耶在此。先送个见面礼如何？我这里还有护目镜备用片，想换个异界故事。","封口":"散修","红包":[{"名称":"护目镜备用片","落点":"行囊","品阶":"白","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"进击的巨人"},{"名称":"巨人牙齿石膏模","落点":"行囊","品阶":"白","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"进击的巨人"},{"名称":"韩吉班捕获网图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"进击的巨人"},{"名称":"巨人硬质化实验记录","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"进击的巨人"}]},{"成员ID":"a99379a29505","姓名":"三笠·阿克曼","群昵称":"三笠·阿克曼","世界":"进击的巨人","部":"进击的巨人","战力":300,"时间点":"调查兵团精锐","处境":"三笠·阿克曼收到了没有署名的旧信，信里提到了「双刃刀」。","专长":"双刃刀","性格":"寡言护短","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去在城墙破口前转移平民的信，为何带着旧识的记号？","改命点":"在调查兵团精锐协助三笠·阿克曼作出与原经历不同的选择，追踪「双刃刀」相关的后果。","开场白":"三笠·阿克曼。这封信提到了「双刃刀」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"红围巾同色毛线","落点":"行囊","品阶":"白","说明":"来自进击的巨人的实物，三笠·阿克曼已示范过用法，可在旅途中取用。","出处":"进击的巨人"},{"名称":"机动皮带加固扣","落点":"行囊","品阶":"黄","说明":"来自进击的巨人的实物，三笠·阿克曼已示范过用法，可在旅途中取用。","出处":"进击的巨人"},{"名称":"双刃空中换向式","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"进击的巨人"},{"名称":"后颈双刀交叉斩","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"进击的巨人"}]},{"成员ID":"66752387d9f5","姓名":"利威尔","群昵称":"利威尔","世界":"进击的巨人","部":"进击的巨人","战力":300,"时间点":"兵长全盛","处境":"利威尔刚听说有人准备在城墙破口前转移平民，决定先核实细节再表态。","专长":"调查兵团兵长","性格":"严厉洁癖","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"在城墙破口前转移平民的委托是真是假，谁有办法验明？","改命点":"在兵长全盛协助利威尔作出与原经历不同的选择，追踪「调查兵团兵长」相关的后果。","开场白":"我叫利威尔。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"兵长红茶","落点":"行囊","品阶":"白","说明":"沸水冲泡后香气清爽，适合结束冥想后与同伴一同饮用。","出处":"进击的巨人"},{"名称":"清扫三角巾","落点":"行囊","品阶":"黄","说明":"利威尔托群友收下的清扫三角巾，可作行旅之用或换取当地物资。","出处":"进击的巨人"},{"名称":"反手握刃训练柄","落点":"行囊","品阶":"黄","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"进击的巨人"},{"名称":"立体机动回旋斩法","落点":"功法","品阶":"紫","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"进击的巨人"}]},{"成员ID":"a6076de4c601","姓名":"莱纳·布朗","群昵称":"莱纳·布朗","世界":"进击的巨人","部":"进击的巨人","战力":3200,"时间点":"铠之巨人继承","处境":"莱纳·布朗手上有两条互相矛盾的消息，眼下只能确认一件事，需要在城墙破口前转移平民。","专长":"铠之巨人","性格":"矛盾隐忍","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要在城墙破口前转移平民，最坏的代价由谁承担？","改命点":"在铠之巨人继承协助莱纳·布朗作出与原经历不同的选择，追踪「铠之巨人」相关的后果。","开场白":"莱纳·布朗在此。有人托我在城墙破口前转移平民。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"战士候补臂章仿件","落点":"行囊","品阶":"白","说明":"莱纳·布朗托群友收下的战士候补臂章仿件，可作行旅之用或换取当地物资。","出处":"进击的巨人"},{"名称":"肩撞防护垫","落点":"行囊","品阶":"黄","说明":"莱纳·布朗托群友收下的肩撞防护垫，可作行旅之用或换取当地物资。","出处":"进击的巨人"},{"名称":"铠甲关节活动模型","落点":"行囊","品阶":"紫","说明":"莱纳·布朗托群友收下的铠甲关节活动模型，可作行旅之用或换取当地物资。","出处":"进击的巨人"},{"名称":"铠之巨人冲锋破阵图","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"进击的巨人"}]},{"成员ID":"5141b4699987","姓名":"吉克·耶格尔","群昵称":"吉克·耶格尔","世界":"进击的巨人","部":"进击的巨人","战力":3200,"时间点":"兽之巨人时期","处境":"吉克·耶格尔刚听说有人准备在城墙破口前转移平民，决定先核实细节再表态。","专长":"兽之巨人","性格":"冷静悲观","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"在城墙破口前转移平民的委托是真是假，谁有办法验明？","改命点":"在兽之巨人时期协助吉克·耶格尔作出与原经历不同的选择，追踪「兽之巨人」相关的后果。","开场白":"吉克·耶格尔。先别急着说我是谁。群里有几个人听过「兽之巨人」？","封口":"散修","红包":[{"名称":"棒球手套","落点":"行囊","品阶":"白","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"进击的巨人"},{"名称":"长投练习球","落点":"行囊","品阶":"黄","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"进击的巨人"},{"名称":"兽臂投距标尺","落点":"行囊","品阶":"紫","说明":"吉克·耶格尔带在身边的兽臂投距标尺，留作两界相识的纪念。","出处":"进击的巨人"},{"名称":"碎石散投落点图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"进击的巨人"}]},{"成员ID":"11d88dce86fa","姓名":"阿尔敏","群昵称":"阿尔敏","世界":"进击的巨人","部":"进击的巨人","战力":32000,"时间点":"继承超大型后","处境":"阿尔敏刚听说有人准备在城墙破口前转移平民，决定先核实细节再表态。","专长":"超大型巨人","性格":"敏锐温和","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"在城墙破口前转移平民的委托是真是假，谁有办法验明？","改命点":"在继承超大型后协助阿尔敏作出与原经历不同的选择，追踪「超大型巨人」相关的后果。","开场白":"诸位可以叫我阿尔敏。我只问一句，若有人请你在城墙破口前转移平民，你会先做什么？","封口":"散修","红包":[{"名称":"贝壳标本","落点":"行囊","品阶":"白","说明":"带进魂兽森林时可作辨识参考，逐项比对外形、环境和活动痕迹。","出处":"进击的巨人"},{"名称":"墙外世界图册","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"进击的巨人"},{"名称":"海岸侦察沙盘","落点":"辅助职业","品阶":"紫","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"进击的巨人"},{"名称":"超大型蒸汽消耗推演表","落点":"辅助职业","品阶":"红","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"进击的巨人"}]},{"成员ID":"d4b3ad292591","姓名":"艾伦·耶格尔","群昵称":"艾伦·耶格尔","世界":"进击的巨人","部":"进击的巨人","战力":400000,"时间点":"始祖之力发动","处境":"艾伦·耶格尔手上有两条互相矛盾的消息，眼下只能确认一件事，需要在城墙破口前转移平民。","专长":"始祖巨人","性格":"执着激烈","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要在城墙破口前转移平民，最坏的代价由谁承担？","改命点":"在始祖之力发动协助艾伦·耶格尔作出与原经历不同的选择，追踪「始祖巨人」相关的后果。","开场白":"艾伦·耶格尔在此。有人托我在城墙破口前转移平民。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"希干希纳区旧地图","落点":"行囊","品阶":"黄","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"进击的巨人"},{"名称":"托洛斯特夺回路线图","落点":"行囊","品阶":"紫","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"进击的巨人"},{"名称":"硬质化封洞模型","落点":"行囊","品阶":"紫","说明":"来自进击的巨人的实物，艾伦·耶格尔已示范过用法，可在旅途中取用。","出处":"进击的巨人"},{"名称":"道路交汇记忆拓影","落点":"行囊","品阶":"红","说明":"艾伦·耶格尔托群友收下的道路交汇记忆拓影，可作行旅之用或换取当地物资。","出处":"进击的巨人"}]},{"成员ID":"a92c59bf2f57","姓名":"温莉·洛克贝尔","群昵称":"温莉·洛克贝尔","世界":"钢之炼金术师","部":"钢之炼金术师","战力":8,"时间点":"机械铠维修","处境":"温莉·洛克贝尔打算找到炼成阵缺失的一角，正在安排接应的人手。","专长":"机械铠","性格":"爽朗体贴","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起找到炼成阵缺失的一角。","改命点":"在机械铠维修协助温莉·洛克贝尔作出与原经历不同的选择，追踪「机械铠」相关的后果。","开场白":"温莉·洛克贝尔在此。我这边正要找到炼成阵缺失的一角。谁有类似的经验？","封口":"散修","红包":[{"名称":"里森布尔家烤苹果派","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"钢之炼金术师"},{"名称":"机械铠专用扳手","落点":"行囊","品阶":"白","说明":"来自钢之炼金术师的实物，温莉·洛克贝尔已示范过用法，可在旅途中取用。","出处":"钢之炼金术师"},{"名称":"寒地关节润滑剂","落点":"行囊","品阶":"黄","说明":"来自钢之炼金术师的实物，温莉·洛克贝尔已示范过用法，可在旅途中取用。","出处":"钢之炼金术师"},{"名称":"神经接口适配图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"钢之炼金术师"}]},{"成员ID":"2962920387ac","姓名":"莉莎·霍克艾","群昵称":"莉莎·霍克艾","世界":"钢之炼金术师","部":"钢之炼金术师","战力":60,"时间点":"司令部任职","处境":"莉莎·霍克艾打算找到炼成阵缺失的一角，正在安排接应的人手。","专长":"神枪手","性格":"冷静忠诚","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起找到炼成阵缺失的一角。","改命点":"在司令部任职协助莉莎·霍克艾作出与原经历不同的选择，追踪「神枪手」相关的后果。","开场白":"我叫莉莎·霍克艾。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"黑色疾风犬粮包","落点":"行囊","品阶":"白","说明":"来自钢之炼金术师的实物，莉莎·霍克艾已示范过用法，可在旅途中取用。","出处":"钢之炼金术师"},{"名称":"靶场记分夹","落点":"行囊","品阶":"白","说明":"莉莎·霍克艾托群友收下的靶场记分夹，可作行旅之用或换取当地物资。","出处":"钢之炼金术师"},{"名称":"鹰眼远距辨位靶","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"钢之炼金术师"},{"名称":"双人观察射击训练册","落点":"功法","品阶":"紫","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"钢之炼金术师"}]},{"成员ID":"c11e6a0555d1","姓名":"林姚","群昵称":"林姚","世界":"钢之炼金术师","部":"钢之炼金术师","战力":300,"时间点":"行走亚美斯多利斯","处境":"林姚刚听说有人准备找到炼成阵缺失的一角，决定先核实细节再表态。","专长":"新国皇子","性格":"豪爽机敏","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找到炼成阵缺失的一角的委托是真是假，谁有办法验明？","改命点":"在行走亚美斯多利斯协助林姚作出与原经历不同的选择，追踪「新国皇子」相关的后果。","开场白":"林姚。先别急着说我是谁。群里有几个人听过「新国皇子」？","封口":"散修","红包":[{"名称":"新国干粮包","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"钢之炼金术师"},{"名称":"轻身翻墙步法","落点":"功法","品阶":"黄","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"钢之炼金术师"},{"名称":"新国弯刀格挡式","落点":"功法","品阶":"黄","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"钢之炼金术师"},{"名称":"龙脉识气寻踪诀","落点":"辅助职业","品阶":"紫","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"钢之炼金术师"}]},{"成员ID":"bc49dc88601c","姓名":"阿尔冯斯","群昵称":"阿尔冯斯","世界":"钢之炼金术师","部":"钢之炼金术师","战力":3200,"时间点":"铠甲时期","处境":"阿尔冯斯收到了没有署名的旧信，信里提到了「铠甲之躯」。","专长":"铠甲之躯","性格":"温厚善良","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去找到炼成阵缺失的一角的信，为何带着旧识的记号？","改命点":"在铠甲时期协助阿尔冯斯作出与原经历不同的选择，追踪「铠甲之躯」相关的后果。","开场白":"阿尔冯斯。这封信提到了「铠甲之躯」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"流浪猫窝垫","落点":"行囊","品阶":"白","说明":"阿尔冯斯托群友收下的流浪猫窝垫，可作行旅之用或换取当地物资。","出处":"钢之炼金术师"},{"名称":"空铠关节护片","落点":"行囊","品阶":"黄","说明":"阿尔冯斯带在身边的空铠关节护片，留作两界相识的纪念。","出处":"钢之炼金术师"},{"名称":"内藏式护人甲图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"钢之炼金术师"},{"名称":"无阵炼成石墙演示","落点":"辅助职业","品阶":"红","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"钢之炼金术师"}]},{"成员ID":"cea2a12e2a80","姓名":"爱德华","群昵称":"爱德华","世界":"钢之炼金术师","部":"钢之炼金术师","战力":3200,"时间点":"国家炼金术师时期","处境":"爱德华打算找到炼成阵缺失的一角，正在安排接应的人手。","专长":"钢之炼金术师","性格":"急躁重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起找到炼成阵缺失的一角。","改命点":"在国家炼金术师时期协助爱德华作出与原经历不同的选择，追踪「钢之炼金术师」相关的后果。","开场白":"我叫爱德华。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"红色长衣布章","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"钢之炼金术师"},{"名称":"银怀表仿壳","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"钢之炼金术师"},{"名称":"机械臂刃炼成图","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"钢之炼金术师"},{"名称":"合掌无阵炼成演练","落点":"辅助职业","品阶":"红","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"钢之炼金术师"}]},{"成员ID":"e87bb57b6208","姓名":"斯卡","群昵称":"斯卡","世界":"钢之炼金术师","部":"钢之炼金术师","战力":3200,"时间点":"复仇途中","处境":"斯卡刚听说有人准备找到炼成阵缺失的一角，决定先核实细节再表态。","专长":"分解之手","性格":"沉默刚烈","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找到炼成阵缺失的一角的委托是真是假，谁有办法验明？","改命点":"在复仇途中协助斯卡作出与原经历不同的选择，追踪「分解之手」相关的后果。","开场白":"诸位可以叫我斯卡。我只问一句，若有人请你找到炼成阵缺失的一角，你会先做什么？","封口":"散修","红包":[{"名称":"伊修瓦尔旅巾","落点":"行囊","品阶":"白","说明":"斯卡带在身边的伊修瓦尔旅巾，留作两界相识的纪念。","出处":"钢之炼金术师"},{"名称":"伊修瓦尔武僧步法","落点":"功法","品阶":"黄","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"钢之炼金术师"},{"名称":"物质构造辨识图","落点":"行囊","品阶":"紫","说明":"带进魂兽森林时可作辨识参考，逐项比对外形、环境和活动痕迹。","出处":"钢之炼金术师"},{"名称":"分解炼成纹样拓片","落点":"辅助职业","品阶":"红","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"钢之炼金术师"}]},{"成员ID":"dfa51a2cdf3f","姓名":"罗伊·马斯坦","群昵称":"罗伊·马斯坦","世界":"钢之炼金术师","部":"钢之炼金术师","战力":3200,"时间点":"焰之炼金术师","处境":"罗伊·马斯坦打算找到炼成阵缺失的一角，正在安排接应的人手。","专长":"焰之炼金术师","性格":"精明自信","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起找到炼成阵缺失的一角。","改命点":"在焰之炼金术师协助罗伊·马斯坦作出与原经历不同的选择，追踪「焰之炼金术师」相关的后果。","开场白":"罗伊·马斯坦在此。我这边正要找到炼成阵缺失的一角。谁有类似的经验？","封口":"散修","红包":[{"名称":"东部司令部火柴盒","落点":"行囊","品阶":"白","说明":"罗伊·马斯坦托群友收下的东部司令部火柴盒，可作行旅之用或换取当地物资。","出处":"钢之炼金术师"},{"名称":"防潮手套匣","落点":"行囊","品阶":"黄","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"钢之炼金术师"},{"名称":"发火布试样","落点":"行囊","品阶":"紫","说明":"罗伊·马斯坦托群友收下的发火布试样，可作行旅之用或换取当地物资。","出处":"钢之炼金术师"},{"名称":"焰之炼金术定点控火图","落点":"辅助职业","品阶":"红","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"钢之炼金术师"}]},{"成员ID":"231c50eb2547","姓名":"金·布拉德雷","群昵称":"金·布拉德雷","世界":"钢之炼金术师","部":"钢之炼金术师","战力":32000,"时间点":"大总统时期","处境":"金·布拉德雷刚听说有人准备找到炼成阵缺失的一角，决定先核实细节再表态。","专长":"最强之眼","性格":"冷峻果决","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找到炼成阵缺失的一角的委托是真是假，谁有办法验明？","改命点":"在大总统时期协助金·布拉德雷作出与原经历不同的选择，追踪「最强之眼」相关的后果。","开场白":"我叫金·布拉德雷。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"大总统蜜瓜礼盒","落点":"行囊","品阶":"白","说明":"来自钢之炼金术师的实物，金·布拉德雷已示范过用法，可在旅途中取用。","出处":"钢之炼金术师"},{"名称":"军刀保养蜡","落点":"行囊","品阶":"黄","说明":"金·布拉德雷托群友收下的军刀保养蜡，可作行旅之用或换取当地物资。","出处":"钢之炼金术师"},{"名称":"双军刀交替突刺式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"钢之炼金术师"},{"名称":"六刀轮换破阵式","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"钢之炼金术师"}]},{"成员ID":"e3f05b670ea8","姓名":"霍恩海姆","群昵称":"霍恩海姆","世界":"钢之炼金术师","部":"钢之炼金术师","战力":5000000,"时间点":"归乡后","处境":"霍恩海姆想用归乡旅行箱扣交换异界见闻。","专长":"活贤者之石","性格":"温厚内疚","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「找到炼成阵缺失的一角」这样的难题。","改命点":"在归乡后协助霍恩海姆作出与原经历不同的选择，追踪「活贤者之石」相关的后果。","开场白":"霍恩海姆在此。先送个见面礼如何？我这里还有归乡旅行箱扣，想换个异界故事。","封口":"散修","红包":[{"名称":"归乡旅行箱扣","落点":"行囊","品阶":"黄","说明":"霍恩海姆带在身边的归乡旅行箱扣，留作两界相识的纪念。","出处":"钢之炼金术师"},{"名称":"克塞尔克塞斯古语表","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"钢之炼金术师"},{"名称":"新国炼丹术龙脉图","落点":"辅助职业","品阶":"红","说明":"从辨材到用量逐项练习，可减少配药时损耗与药性冲突。","出处":"钢之炼金术师"},{"名称":"逆转国土炼成阵图","落点":"辅助职业","品阶":"金","说明":"循阵纹依次注入魂力，跟同伴分守阵眼，练习在转移阵地时维持阵势。","出处":"钢之炼金术师"}]},{"成员ID":"9c522e181490","姓名":"父亲大人","群昵称":"父亲大人","世界":"钢之炼金术师","部":"钢之炼金术师","战力":90000000,"时间点":"约定之日","处境":"父亲大人收到了没有署名的旧信，信里提到了「瓶中小人」。","专长":"瓶中小人","性格":"傲慢贪婪","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去找到炼成阵缺失的一角的信，为何带着旧识的记号？","改命点":"在约定之日协助父亲大人作出与原经历不同的选择，追踪「瓶中小人」相关的后果。","开场白":"父亲大人。这封信提到了「瓶中小人」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"中央地下宫殿石样","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"钢之炼金术师"},{"名称":"瓶中人烧瓶仿器","落点":"行囊","品阶":"紫","说明":"来自钢之炼金术师的实物，父亲大人已示范过用法，可在旅途中取用。","出处":"钢之炼金术师"},{"名称":"七宗罪分离示意图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"钢之炼金术师"},{"名称":"日蚀国土炼成星位盘","落点":"辅助职业","品阶":"金","说明":"旋动星盘观察阵眼受光的次序，可演练辨识与中止大阵。","出处":"钢之炼金术师"}]},{"成员ID":"47823fe35e2c","姓名":"吉田步美","群昵称":"吉田步美","世界":"名侦探柯南","部":"名侦探柯南","战力":8,"时间点":"帝丹小学入学后","处境":"有人借「少年侦探团」的名头发布消息，吉田步美正追查源头。","专长":"少年侦探团","性格":"天真勇敢","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于还原密室里的时间差，第一份消息是谁传出的？","改命点":"在帝丹小学入学后协助吉田步美作出与原经历不同的选择，追踪「少年侦探团」相关的后果。","开场白":"我叫吉田步美。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"帝丹小学名牌贴","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"名侦探柯南"},{"名称":"假面超人贴纸","落点":"行囊","品阶":"白","说明":"吉田步美带在身边的假面超人贴纸，留作两界相识的纪念。","出处":"名侦探柯南"},{"名称":"少年侦探团寻猫地图","落点":"辅助职业","品阶":"黄","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"名侦探柯南"},{"名称":"儿童目击线索拼画","落点":"辅助职业","品阶":"紫","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"名侦探柯南"}]},{"成员ID":"e193014725e5","姓名":"灰原哀","群昵称":"灰原哀","世界":"名侦探柯南","部":"名侦探柯南","战力":8,"时间点":"寄居博士家","处境":"灰原哀刚听说有人准备还原密室里的时间差，决定先核实细节再表态。","专长":"解药研究","性格":"冷淡心软","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"还原密室里的时间差的委托是真是假，谁有办法验明？","改命点":"在寄居博士家协助灰原哀作出与原经历不同的选择，追踪「解药研究」相关的后果。","开场白":"灰原哀。先别急着说我是谁。群里有几个人听过「解药研究」？","封口":"散修","红包":[{"名称":"芙莎绘银杏书签","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"名侦探柯南"},{"名称":"花生酱蓝莓果酱三明治","落点":"行囊","品阶":"黄","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"名侦探柯南"},{"名称":"博士控糖餐单","落点":"行囊","品阶":"黄","说明":"灰原哀带在身边的博士控糖餐单，留作两界相识的纪念。","出处":"名侦探柯南"},{"名称":"临时解药时效观察表","落点":"行囊","品阶":"紫","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"名侦探柯南"}]},{"成员ID":"ee91bc39d0fc","姓名":"阿笠博士","群昵称":"阿笠博士","世界":"名侦探柯南","部":"名侦探柯南","战力":8,"时间点":"发明制作中","处境":"阿笠博士打算还原密室里的时间差，正在安排接应的人手。","专长":"道具发明","性格":"和蔼健忘","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起还原密室里的时间差。","改命点":"在发明制作中协助阿笠博士作出与原经历不同的选择，追踪「道具发明」相关的后果。","开场白":"诸位可以叫我阿笠博士。我只问一句，若有人请你还原密室里的时间差，你会先做什么？","封口":"散修","红包":[{"名称":"冷笑话猜谜卡","落点":"行囊","品阶":"白","说明":"阿笠博士带在身边的冷笑话猜谜卡，留作两界相识的纪念。","出处":"名侦探柯南"},{"名称":"便当盒传真机","落点":"行囊","品阶":"白","说明":"可接收并还原同型设备传来的便当，须提前备齐相应原料。","出处":"名侦探柯南"},{"名称":"少年侦探团徽章","落点":"辅助职业","品阶":"黄","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"名侦探柯南"},{"名称":"无线伸缩吊带","落点":"行囊","品阶":"紫","说明":"阿笠博士带在身边的无线伸缩吊带，留作两界相识的纪念。","出处":"名侦探柯南"}]},{"成员ID":"11651865a61c","姓名":"江户川柯南","群昵称":"小侦探","世界":"名侦探柯南","部":"名侦探柯南","战力":8,"时间点":"化名柯南后","处境":"江户川柯南刚听说有人准备还原密室里的时间差，决定先核实细节再表态。","专长":"变声领结","性格":"机敏执着","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"还原密室里的时间差的委托是真是假，谁有办法验明？","改命点":"在化名柯南后协助江户川柯南作出与原经历不同的选择，追踪「变声领结」相关的后果。","开场白":"我叫江户川柯南。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"足球钥匙扣","品阶":"白","落点":"行囊","说明":"侦探团的足球挂饰，挂在儿童书包上可作相认记号。","出处":"名侦探柯南"},{"名称":"手表型手电筒","品阶":"白","落点":"行囊","说明":"抬腕照亮狭小的缝隙，另一只手仍可翻查物证。","出处":"名侦探柯南"},{"名称":"脚力增强球鞋练习款","品阶":"黄","落点":"行囊","说明":"低功率练习鞋，踢球时可辅助控制落点。","出处":"名侦探柯南"},{"名称":"蝴蝶结变声器","品阶":"紫","落点":"行囊","说明":"转动背面旋钮改变说话音色，需要本人事先熟悉目标声音。","出处":"名侦探柯南"}]},{"成员ID":"9b473f3f49a7","姓名":"怪盗基德","群昵称":"怪盗基德","世界":"名侦探柯南","部":"名侦探柯南","战力":60,"时间点":"怪盗基德行动期","处境":"怪盗基德想用白鸽羽签交换异界见闻。","专长":"滑翔翼","性格":"风趣大胆","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「还原密室里的时间差」这样的难题。","改命点":"在怪盗基德行动期协助怪盗基德作出与原经历不同的选择，追踪「滑翔翼」相关的后果。","开场白":"怪盗基德在此。先送个见面礼如何？我这里还有白鸽羽签，想换个异界故事。","封口":"散修","红包":[{"名称":"白鸽羽签","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"名侦探柯南"},{"名称":"预告函谜题卡","落点":"行囊","品阶":"白","说明":"怪盗基德带在身边的预告函谜题卡，留作两界相识的纪念。","出处":"名侦探柯南"},{"名称":"扑克牌开花手法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"名侦探柯南"},{"名称":"白斗篷滑翔翼折叠图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"名侦探柯南"}]},{"成员ID":"1457e9293790","姓名":"毛利小五郎","群昵称":"毛利小五郎","世界":"名侦探柯南","部":"名侦探柯南","战力":60,"时间点":"侦探社营业中","处境":"毛利小五郎打算还原密室里的时间差，正在安排接应的人手。","专长":"柔道","性格":"散漫重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起还原密室里的时间差。","改命点":"在侦探社营业中协助毛利小五郎作出与原经历不同的选择，追踪「柔道」相关的后果。","开场白":"毛利小五郎在此。我这边正要还原密室里的时间差。谁有类似的经验？","封口":"散修","红包":[{"名称":"冲野洋子应援带","落点":"行囊","品阶":"白","说明":"来自名侦探柯南的实物，毛利小五郎已示范过用法，可在旅途中取用。","出处":"名侦探柯南"},{"名称":"赛马竞猜铅笔","落点":"行囊","品阶":"白","说明":"毛利小五郎带在身边的赛马竞猜铅笔，留作两界相识的纪念。","出处":"名侦探柯南"},{"名称":"毛利侦探社寻人登记簿","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"名侦探柯南"},{"名称":"柔道一本背负投","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"名侦探柯南"}]},{"成员ID":"ca425272039c","姓名":"服部平次","群昵称":"服部平次","世界":"名侦探柯南","部":"名侦探柯南","战力":60,"时间点":"大阪破案时","处境":"有人借「剑道」的名头发布消息，服部平次正追查源头。","专长":"剑道","性格":"爽朗冲动","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于还原密室里的时间差，第一份消息是谁传出的？","改命点":"在大阪破案时协助服部平次作出与原经历不同的选择，追踪「剑道」相关的后果。","开场白":"我叫服部平次。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"大阪章鱼烧","落点":"行囊","品阶":"白","说明":"服部平次托群友收下的大阪章鱼烧，可作行旅之用或换取当地物资。","出处":"名侦探柯南"},{"名称":"关西方言辨音卡","落点":"行囊","品阶":"白","说明":"来自名侦探柯南的实物，服部平次已示范过用法，可在旅途中取用。","出处":"名侦探柯南"},{"名称":"竹刀护手","落点":"行囊","品阶":"黄","说明":"来自名侦探柯南的实物，服部平次已示范过用法，可在旅途中取用。","出处":"名侦探柯南"},{"名称":"大阪府赛突刺剑路","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"名侦探柯南"}]},{"成员ID":"6990414f3853","姓名":"毛利兰","群昵称":"毛利兰","世界":"名侦探柯南","部":"名侦探柯南","战力":60,"时间点":"空手道大赛后","处境":"毛利兰手上有两条互相矛盾的消息，眼下只能确认一件事，需要还原密室里的时间差。","专长":"空手道","性格":"善良坚强","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要还原密室里的时间差，最坏的代价由谁承担？","改命点":"在空手道大赛后协助毛利兰作出与原经历不同的选择，追踪「空手道」相关的后果。","开场白":"毛利兰在此。有人托我还原密室里的时间差。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"柠檬派","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"名侦探柯南"},{"名称":"帝丹校庆戏服纸样","落点":"行囊","品阶":"白","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"名侦探柯南"},{"名称":"空手道压腿训练带","落点":"行囊","品阶":"黄","说明":"毛利兰托群友收下的空手道压腿训练带，可作行旅之用或换取当地物资。","出处":"名侦探柯南"},{"名称":"冠军回旋踢组合","落点":"行囊","品阶":"紫","说明":"来自名侦探柯南的实物，毛利兰已示范过用法，可在旅途中取用。","出处":"名侦探柯南"}]},{"成员ID":"6c9f9c4400fa","姓名":"安室透","群昵称":"安室透","世界":"名侦探柯南","部":"名侦探柯南","战力":60,"时间点":"波洛咖啡店潜伏期","处境":"安室透打算还原密室里的时间差，正在安排接应的人手。","专长":"公安卧底","性格":"圆融警觉","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起还原密室里的时间差。","改命点":"在波洛咖啡店潜伏期协助安室透作出与原经历不同的选择，追踪「公安卧底」相关的后果。","开场白":"安室透在此。我这边正要还原密室里的时间差。谁有类似的经验？","封口":"散修","红包":[{"名称":"波洛特调咖啡","落点":"行囊","品阶":"白","说明":"安室透带在身边的波洛特调咖啡，留作两界相识的纪念。","出处":"名侦探柯南"},{"名称":"火腿三明治秘方","落点":"辅助职业","品阶":"白","说明":"按吐司厚度调整煎烤时间，再用薄切火腿和酱汁保持夹层湿润。","出处":"名侦探柯南"},{"名称":"网球发球训练法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"名侦探柯南"},{"名称":"降谷流急弯控车演练","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"名侦探柯南"}]},{"成员ID":"825d7c3cb4d0","姓名":"赤井秀一","群昵称":"赤井秀一","世界":"名侦探柯南","部":"名侦探柯南","战力":60,"时间点":"FBI搜查官时期","处境":"赤井秀一刚听说有人准备还原密室里的时间差，决定先核实细节再表态。","专长":"狙击步枪","性格":"沉着果断","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"还原密室里的时间差的委托是真是假，谁有办法验明？","改命点":"在FBI搜查官时期协助赤井秀一作出与原经历不同的选择，追踪「狙击步枪」相关的后果。","开场白":"诸位可以叫我赤井秀一。我只问一句，若有人请你还原密室里的时间差，你会先做什么？","封口":"散修","红包":[{"名称":"罐装黑咖啡","落点":"行囊","品阶":"白","说明":"赤井秀一托群友收下的罐装黑咖啡，可作行旅之用或换取当地物资。","出处":"名侦探柯南"},{"名称":"针织帽同款","落点":"行囊","品阶":"白","说明":"赤井秀一托群友收下的针织帽同款，可作行旅之用或换取当地物资。","出处":"名侦探柯南"},{"名称":"左手截拳道步法","落点":"功法","品阶":"黄","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"名侦探柯南"},{"名称":"远距射击呼吸节拍","落点":"功法","品阶":"紫","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"名侦探柯南"}]},{"成员ID":"27392f8aa472","姓名":"铃","群昵称":"铃","世界":"犬夜叉","部":"犬夜叉","战力":8,"时间点":"跟随杀生丸时","处境":"铃想用山花小束交换异界见闻。","专长":"随行孤女","性格":"活泼善良","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「净化被污染的四魂碎片」这样的难题。","改命点":"在跟随杀生丸时协助铃作出与原经历不同的选择，追踪「随行孤女」相关的后果。","开场白":"铃在此。先送个见面礼如何？我这里还有山花小束，想换个异界故事。","封口":"散修","红包":[{"名称":"山花小束","落点":"行囊","品阶":"白","说明":"来自犬夜叉的实物，铃已示范过用法，可在旅途中取用。","出处":"犬夜叉"},{"名称":"河滩小鱼干","落点":"行囊","品阶":"白","说明":"铃托群友收下的河滩小鱼干，可作行旅之用或换取当地物资。","出处":"犬夜叉"},{"名称":"阿哞双头草料袋","落点":"行囊","品阶":"黄","说明":"来自犬夜叉的实物，铃已示范过用法，可在旅途中取用。","出处":"犬夜叉"},{"名称":"战国野外采食图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"犬夜叉"}]},{"成员ID":"d060c49ffc04","姓名":"七宝","群昵称":"七宝","世界":"犬夜叉","部":"犬夜叉","战力":300,"时间点":"加入寻玉队","处境":"七宝收到了没有署名的旧信，信里提到了「狐火」。","专长":"狐火","性格":"调皮机灵","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去净化被污染的四魂碎片的信，为何带着旧识的记号？","改命点":"在加入寻玉队协助七宝作出与原经历不同的选择，追踪「狐火」相关的后果。","开场白":"七宝。这封信提到了「狐火」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"糖果陀螺","落点":"行囊","品阶":"白","说明":"来自犬夜叉的实物，七宝已示范过用法，可在旅途中取用。","出处":"犬夜叉"},{"名称":"狐妖画笔","落点":"行囊","品阶":"黄","说明":"来自犬夜叉的实物，七宝已示范过用法，可在旅途中取用。","出处":"犬夜叉"},{"名称":"变身树叶","落点":"天赋能力","品阶":"黄","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"犬夜叉"},{"名称":"狐火幻术玩具匣","落点":"行囊","品阶":"紫","说明":"来自犬夜叉的实物，七宝已示范过用法，可在旅途中取用。","出处":"犬夜叉"}]},{"成员ID":"1d943c4f66b9","姓名":"邪见","群昵称":"邪见","世界":"犬夜叉","部":"犬夜叉","战力":300,"时间点":"服侍杀生丸","处境":"邪见打算净化被污染的四魂碎片，正在安排接应的人手。","专长":"人头杖","性格":"嘴硬忠心","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起净化被污染的四魂碎片。","改命点":"在服侍杀生丸协助邪见作出与原经历不同的选择，追踪「人头杖」相关的后果。","开场白":"我叫邪见。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"双头龙缰绳","落点":"行囊","品阶":"白","说明":"邪见托群友收下的双头龙缰绳，可作行旅之用或换取当地物资。","出处":"犬夜叉"},{"名称":"西国妖怪见闻图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"犬夜叉"},{"名称":"墓门辨路杖模型","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"犬夜叉"},{"名称":"人头杖喷火小偶","落点":"行囊","品阶":"紫","说明":"来自犬夜叉的实物，邪见已示范过用法，可在旅途中取用。","出处":"犬夜叉"}]},{"成员ID":"8e992e7a54da","姓名":"珊瑚","群昵称":"珊瑚","世界":"犬夜叉","部":"犬夜叉","战力":3200,"时间点":"除妖师同行","处境":"珊瑚手上有两条互相矛盾的消息，眼下只能确认一件事，需要净化被污染的四魂碎片。","专长":"飞来骨","性格":"坚韧细心","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要净化被污染的四魂碎片，最坏的代价由谁承担？","改命点":"在除妖师同行协助珊瑚作出与原经历不同的选择，追踪「飞来骨」相关的后果。","开场白":"珊瑚在此。有人托我净化被污染的四魂碎片。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"除妖村驱虫香","落点":"行囊","品阶":"白","说明":"珊瑚带在身边的除妖村驱虫香，留作两界相识的纪念。","出处":"犬夜叉"},{"名称":"云母坐垫","落点":"行囊","品阶":"黄","说明":"来自犬夜叉的实物，珊瑚已示范过用法，可在旅途中取用。","出处":"犬夜叉"},{"名称":"防瘴面具缝法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"犬夜叉"},{"名称":"飞来骨回旋投法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"犬夜叉"}]},{"成员ID":"45badb974b62","姓名":"弥勒","群昵称":"弥勒","世界":"犬夜叉","部":"犬夜叉","战力":3200,"时间点":"法师修行","处境":"弥勒打算净化被污染的四魂碎片，正在安排接应的人手。","专长":"风穴","性格":"风流机警","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起净化被污染的四魂碎片。","改命点":"在法师修行协助弥勒作出与原经历不同的选择，追踪「风穴」相关的后果。","开场白":"弥勒在此。我这边正要净化被污染的四魂碎片。谁有类似的经验？","封口":"散修","红包":[{"名称":"化缘钵","落点":"行囊","品阶":"白","说明":"弥勒带在身边的化缘钵，留作两界相识的纪念。","出处":"犬夜叉"},{"名称":"祓邪念珠","落点":"行囊","品阶":"黄","说明":"来自犬夜叉的实物，弥勒已示范过用法，可在旅途中取用。","出处":"犬夜叉"},{"名称":"封印符临摹本","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"犬夜叉"},{"名称":"法师结界布阵诀","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"犬夜叉"}]},{"成员ID":"b841f7049b62","姓名":"日暮戈薇","群昵称":"日暮戈薇","世界":"犬夜叉","部":"犬夜叉","战力":3200,"时间点":"穿越食骨之井后","处境":"日暮戈薇刚听说有人准备净化被污染的四魂碎片，决定先核实细节再表态。","专长":"破魔之箭","性格":"坦率善良","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"净化被污染的四魂碎片的委托是真是假，谁有办法验明？","改命点":"在穿越食骨之井后协助日暮戈薇作出与原经历不同的选择，追踪「破魔之箭」相关的后果。","开场白":"我叫日暮戈薇。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"现代杯面","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"犬夜叉"},{"名称":"自行车载物篮","落点":"行囊","品阶":"黄","说明":"日暮戈薇带在身边的自行车载物篮，留作两界相识的纪念。","出处":"犬夜叉"},{"名称":"四魂碎片寻踪地图","落点":"行囊","品阶":"紫","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"犬夜叉"},{"名称":"破魔箭净化示范","落点":"行囊","品阶":"红","说明":"来自犬夜叉的实物，日暮戈薇已示范过用法，可在旅途中取用。","出处":"犬夜叉"}]},{"成员ID":"de0972822e97","姓名":"桔梗","群昵称":"桔梗","世界":"犬夜叉","部":"犬夜叉","战力":32000,"时间点":"巫女复生后","处境":"桔梗刚听说有人准备净化被污染的四魂碎片，决定先核实细节再表态。","专长":"死魂虫","性格":"清冷坚定","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"净化被污染的四魂碎片的委托是真是假，谁有办法验明？","改命点":"在巫女复生后协助桔梗作出与原经历不同的选择，追踪「死魂虫」相关的后果。","开场白":"诸位可以叫我桔梗。我只问一句，若有人请你净化被污染的四魂碎片，你会先做什么？","封口":"散修","红包":[{"名称":"巫女药草包","落点":"行囊","品阶":"白","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"犬夜叉"},{"名称":"亡魂安抚铃","落点":"行囊","品阶":"黄","说明":"桔梗托群友收下的亡魂安抚铃，可作行旅之用或换取当地物资。","出处":"犬夜叉"},{"名称":"死魂虫引路灯","落点":"行囊","品阶":"紫","说明":"桔梗带在身边的死魂虫引路灯，留作两界相识的纪念。","出处":"犬夜叉"},{"名称":"破魔封印箭符","落点":"行囊","品阶":"红","说明":"桔梗带在身边的破魔封印箭符，留作两界相识的纪念。","出处":"犬夜叉"}]},{"成员ID":"cb38b3e0d4f2","姓名":"奈落","群昵称":"奈落","世界":"犬夜叉","部":"犬夜叉","战力":400000,"时间点":"收集碎片期间","处境":"奈落手上有两条互相矛盾的消息，眼下只能确认一件事，需要净化被污染的四魂碎片。","专长":"瘴气","性格":"阴险多疑","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要净化被污染的四魂碎片，最坏的代价由谁承担？","改命点":"在收集碎片期间协助奈落作出与原经历不同的选择，追踪「瘴气」相关的后果。","开场白":"奈落在此。有人托我净化被污染的四魂碎片。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"狒狒皮披风仿件","落点":"行囊","品阶":"黄","说明":"来自犬夜叉的实物，奈落已示范过用法，可在旅途中取用。","出处":"犬夜叉"},{"名称":"蜘蛛纹香囊","落点":"行囊","品阶":"紫","说明":"奈落托群友收下的蜘蛛纹香囊，可作行旅之用或换取当地物资。","出处":"犬夜叉"},{"名称":"傀儡替身木片","落点":"行囊","品阶":"紫","说明":"奈落带在身边的傀儡替身木片，留作两界相识的纪念。","出处":"犬夜叉"},{"名称":"白灵山藏身结界图","落点":"行囊","品阶":"红","说明":"循阵纹依次注入魂力，跟同伴分守阵眼，练习在转移阵地时维持阵势。","出处":"犬夜叉"}]},{"成员ID":"86ac0fce4a4c","姓名":"犬夜叉","群昵称":"犬夜叉","世界":"犬夜叉","部":"犬夜叉","战力":32000,"时间点":"铁碎牙觉醒","处境":"有人借「铁碎牙」的名头发布消息，犬夜叉正追查源头。","专长":"铁碎牙","性格":"冲动嘴硬","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于净化被污染的四魂碎片，第一份消息是谁传出的？","改命点":"在铁碎牙觉醒协助犬夜叉作出与原经历不同的选择，追踪「铁碎牙」相关的后果。","开场白":"我叫犬夜叉。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"火鼠裘纹布","落点":"行囊","品阶":"黄","说明":"犬夜叉托群友收下的火鼠裘纹布，可作行旅之用或换取当地物资。","出处":"犬夜叉"},{"名称":"铁碎牙木刀","落点":"行囊","品阶":"紫","说明":"犬夜叉托群友收下的铁碎牙木刀，可作行旅之用或换取当地物资。","出处":"犬夜叉"},{"名称":"妖气相撞辨风法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"犬夜叉"},{"名称":"风之伤挥刀谱","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"犬夜叉"}]},{"成员ID":"a919bebe982f","姓名":"杀生丸","群昵称":"杀生丸","世界":"犬夜叉","部":"犬夜叉","战力":5000000,"时间点":"爆碎牙觉醒","处境":"杀生丸刚听说有人准备净化被污染的四魂碎片，决定先核实细节再表态。","专长":"爆碎牙","性格":"冷傲寡言","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"净化被污染的四魂碎片的委托是真是假，谁有办法验明？","改命点":"在爆碎牙觉醒协助杀生丸作出与原经历不同的选择，追踪「爆碎牙」相关的后果。","开场白":"杀生丸。先别急着说我是谁。群里有几个人听过「爆碎牙」？","封口":"散修","红包":[{"名称":"西国贵公子纹章","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"犬夜叉"},{"名称":"双头龙行装","落点":"行囊","品阶":"紫","说明":"杀生丸托群友收下的双头龙行装，可作行旅之用或换取当地物资。","出处":"犬夜叉"},{"名称":"瘴毒辨迹图","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"犬夜叉"},{"名称":"爆碎牙连锁剑痕拓印","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"犬夜叉"}]},{"成员ID":"949f7fea82d2","姓名":"小麦","群昵称":"小麦","世界":"全职猎人","部":"全职猎人","战力":8,"时间点":"军仪对局时","处境":"小麦打算接应调查嵌合蚁的猎人，正在安排接应的人手。","专长":"军仪棋","性格":"谦卑专注","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起接应调查嵌合蚁的猎人。","改命点":"在军仪对局时协助小麦作出与原经历不同的选择，追踪「军仪棋」相关的后果。","开场白":"小麦在此。我这边正要接应调查嵌合蚁的猎人。谁有类似的经验？","封口":"散修","红包":[{"名称":"军仪棋布袋","落点":"行囊","品阶":"白","说明":"小麦托群友收下的军仪棋布袋，可作行旅之用或换取当地物资。","出处":"全职猎人"},{"名称":"盲摸凸纹棋子","落点":"行囊","品阶":"白","说明":"小麦带在身边的盲摸凸纹棋子，留作两界相识的纪念。","出处":"全职猎人"},{"名称":"军仪冠军对局谱","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"全职猎人"},{"名称":"孤狐狸固开局变招","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"全职猎人"}]},{"成员ID":"ab5d36387fa7","姓名":"雷欧力","群昵称":"雷欧力","世界":"全职猎人","部":"全职猎人","战力":300,"时间点":"备考医师","处境":"雷欧力打算接应调查嵌合蚁的猎人，正在安排接应的人手。","专长":"放出系念拳","性格":"急躁热心","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起接应调查嵌合蚁的猎人。","改命点":"在备考医师协助雷欧力作出与原经历不同的选择，追踪「放出系念拳」相关的后果。","开场白":"我叫雷欧力。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"医学院备考卡","落点":"行囊","品阶":"白","说明":"雷欧力带在身边的医学院备考卡，留作两界相识的纪念。","出处":"全职猎人"},{"名称":"出诊公文包","落点":"行囊","品阶":"黄","说明":"雷欧力托群友收下的出诊公文包，可作行旅之用或换取当地物资。","出处":"全职猎人"},{"名称":"村镇巡诊备药单","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"全职猎人"},{"名称":"放出系触诊拳示意图","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"全职猎人"}]},{"成员ID":"a280d40da52d","姓名":"小杰","群昵称":"小杰","世界":"全职猎人","部":"全职猎人","战力":3200,"时间点":"贪婪之岛修炼后","处境":"小杰想用鲸鱼岛果干交换异界见闻。","专长":"猜猜拳","性格":"天真执着","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「接应调查嵌合蚁的猎人」这样的难题。","改命点":"在贪婪之岛修炼后协助小杰作出与原经历不同的选择，追踪「猜猜拳」相关的后果。","开场白":"小杰在此。先送个见面礼如何？我这里还有鲸鱼岛果干，想换个异界故事。","封口":"散修","红包":[{"名称":"鲸鱼岛果干","落点":"行囊","品阶":"白","说明":"小杰托群友收下的鲸鱼岛果干，可作行旅之用或换取当地物资。","出处":"全职猎人"},{"名称":"钓竿夺牌训练环","落点":"行囊","品阶":"黄","说明":"来自全职猎人的实物，小杰已示范过用法，可在旅途中取用。","出处":"全职猎人"},{"名称":"坚的耐力计时法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"全职猎人"},{"名称":"猜猜拳三式蓄力法","落点":"功法","品阶":"红","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"全职猎人"}]},{"成员ID":"346a51a58ad7","姓名":"奇犽","群昵称":"奇犽","世界":"全职猎人","部":"全职猎人","战力":32000,"时间点":"神速开发后","处境":"奇犽刚听说有人准备接应调查嵌合蚁的猎人，决定先核实细节再表态。","专长":"神速","性格":"机敏护友","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"接应调查嵌合蚁的猎人的委托是真是假，谁有办法验明？","改命点":"在神速开发后协助奇犽作出与原经历不同的选择，追踪「神速」相关的后果。","开场白":"诸位可以叫我奇犽。我只问一句，若有人请你接应调查嵌合蚁的猎人，你会先做什么？","封口":"散修","红包":[{"名称":"巧克力糖球","落点":"行囊","品阶":"白","说明":"奇犽托群友收下的巧克力糖球，可作行旅之用或换取当地物资。","出处":"全职猎人"},{"名称":"滑板替换轮","落点":"行囊","品阶":"黄","说明":"奇犽托群友收下的滑板替换轮，可作行旅之用或换取当地物资。","出处":"全职猎人"},{"名称":"合金溜溜球","落点":"行囊","品阶":"紫","说明":"取少量熔铸试片，比较受热后的韧性与导魂效果，供铁匠挑选锻造材料。","出处":"全职猎人"},{"名称":"疾风迅雷反应练法","落点":"天赋能力","品阶":"红","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"全职猎人"}]},{"成员ID":"7e0934836dbd","姓名":"酷拉皮卡","群昵称":"酷拉皮卡","世界":"全职猎人","部":"全职猎人","战力":32000,"时间点":"锁链能力成型","处境":"酷拉皮卡刚听说有人准备接应调查嵌合蚁的猎人，决定先核实细节再表态。","专长":"具现化锁链","性格":"冷静执拗","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"接应调查嵌合蚁的猎人的委托是真是假，谁有办法验明？","改命点":"在锁链能力成型协助酷拉皮卡作出与原经历不同的选择，追踪「具现化锁链」相关的后果。","开场白":"我叫酷拉皮卡。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"窟卢塔族纹布","落点":"行囊","品阶":"白","说明":"酷拉皮卡带在身边的窟卢塔族纹布，留作两界相识的纪念。","出处":"全职猎人"},{"名称":"链条指环练习件","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"全职猎人"},{"名称":"追魂链摆动测谎演示","落点":"行囊","品阶":"紫","说明":"酷拉皮卡带在身边的追魂链摆动测谎演示，留作两界相识的纪念。","出处":"全职猎人"},{"名称":"锁链具现化触感训练法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"全职猎人"}]},{"成员ID":"8296b73f6006","姓名":"西索","群昵称":"西索","世界":"全职猎人","部":"全职猎人","战力":32000,"时间点":"天空竞技场时期","处境":"西索手上有两条互相矛盾的消息，眼下只能确认一件事，需要接应调查嵌合蚁的猎人。","专长":"伸缩自在的爱","性格":"善变好战","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要接应调查嵌合蚁的猎人，最坏的代价由谁承担？","改命点":"在天空竞技场时期协助西索作出与原经历不同的选择，追踪「伸缩自在的爱」相关的后果。","开场白":"西索在此。有人托我接应调查嵌合蚁的猎人。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"小丑花色贴纸","落点":"行囊","品阶":"白","说明":"西索带在身边的小丑花色贴纸，留作两界相识的纪念。","出处":"全职猎人"},{"名称":"洗牌飞花手法","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"全职猎人"},{"名称":"轻薄的假象纹理贴","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"全职猎人"},{"名称":"伸缩自在的爱回弹陷阱","落点":"行囊","品阶":"红","说明":"来自全职猎人的实物，西索已示范过用法，可在旅途中取用。","出处":"全职猎人"}]},{"成员ID":"b95593b31efe","姓名":"库洛洛","群昵称":"库洛洛","世界":"全职猎人","部":"全职猎人","战力":32000,"时间点":"幻影旅团团长","处境":"库洛洛刚听说有人准备接应调查嵌合蚁的猎人，决定先核实细节再表态。","专长":"盗贼的极意","性格":"冷静深沉","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"接应调查嵌合蚁的猎人的委托是真是假，谁有办法验明？","改命点":"在幻影旅团团长协助库洛洛作出与原经历不同的选择，追踪「盗贼的极意」相关的后果。","开场白":"库洛洛。先别急着说我是谁。群里有几个人听过「盗贼的极意」？","封口":"散修","红包":[{"名称":"逆十字纹书套","落点":"行囊","品阶":"白","说明":"库洛洛带在身边的逆十字纹书套，留作两界相识的纪念。","出处":"全职猎人"},{"名称":"夹页书签仿件","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"全职猎人"},{"名称":"密室游鱼纸模","落点":"行囊","品阶":"紫","说明":"库洛洛带在身边的密室游鱼纸模，留作两界相识的纪念。","出处":"全职猎人"},{"名称":"盗贼的极意能力编排谱","落点":"辅助职业","品阶":"红","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"全职猎人"}]},{"成员ID":"55d3fce51fad","姓名":"尼飞彼多","群昵称":"尼飞彼多","世界":"全职猎人","部":"全职猎人","战力":400000,"时间点":"王直属护卫","处境":"尼飞彼多打算接应调查嵌合蚁的猎人，正在安排接应的人手。","专长":"玩具修理者","性格":"好奇忠诚","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起接应调查嵌合蚁的猎人。","改命点":"在王直属护卫协助尼飞彼多作出与原经历不同的选择，追踪「玩具修理者」相关的后果。","开场白":"我叫尼飞彼多。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"球线玩具","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"全职猎人"},{"名称":"猫足跳跃落点盘","落点":"行囊","品阶":"紫","说明":"来自全职猎人的实物，尼飞彼多已示范过用法，可在旅途中取用。","出处":"全职猎人"},{"名称":"圆的伸缩感知演示","落点":"天赋能力","品阶":"紫","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"全职猎人"},{"名称":"玩具修理者缝合模型","落点":"行囊","品阶":"红","说明":"尼飞彼多带在身边的玩具修理者缝合模型，留作两界相识的纪念。","出处":"全职猎人"}]},{"成员ID":"55eb903da59b","姓名":"尼特罗","群昵称":"尼特罗","世界":"全职猎人","部":"全职猎人","战力":5000000,"时间点":"蚁王讨伐前","处境":"尼特罗想用心源流练功衫交换异界见闻。","专长":"百式观音","性格":"随性好胜","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「接应调查嵌合蚁的猎人」这样的难题。","改命点":"在蚁王讨伐前协助尼特罗作出与原经历不同的选择，追踪「百式观音」相关的后果。","开场白":"尼特罗在此。先送个见面礼如何？我这里还有心源流练功衫，想换个异界故事。","封口":"散修","红包":[{"名称":"心源流练功衫","落点":"行囊","品阶":"黄","说明":"尼特罗带在身边的心源流练功衫，留作两界相识的纪念。","出处":"全职猎人"},{"名称":"空艇抢球游戏","落点":"行囊","品阶":"紫","说明":"尼特罗带在身边的空艇抢球游戏，留作两界相识的纪念。","出处":"全职猎人"},{"名称":"感谢正拳日课","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"全职猎人"},{"名称":"百式观音合掌演武","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"全职猎人"}]},{"成员ID":"a23d11d0547b","姓名":"梅路艾姆","群昵称":"梅路艾姆","世界":"全职猎人","部":"全职猎人","战力":90000000,"时间点":"蚁王诞生后","处境":"梅路艾姆收到了没有署名的旧信，信里提到了「嵌合蚁王」。","专长":"嵌合蚁王","性格":"孤傲好学","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去接应调查嵌合蚁的猎人的信，为何带着旧识的记号？","改命点":"在蚁王诞生后协助梅路艾姆作出与原经历不同的选择，追踪「嵌合蚁王」相关的后果。","开场白":"梅路艾姆。这封信提到了「嵌合蚁王」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"王宫棋钟","落点":"行囊","品阶":"黄","说明":"来自全职猎人的实物，梅路艾姆已示范过用法，可在旅途中取用。","出处":"全职猎人"},{"名称":"围棋速胜复盘","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"全职猎人"},{"名称":"将棋连杀残局","落点":"行囊","品阶":"紫","说明":"梅路艾姆带在身边的将棋连杀残局，留作两界相识的纪念。","出处":"全职猎人"},{"名称":"军仪多路围攻棋谱","落点":"辅助职业","品阶":"红","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"全职猎人"}]},{"成员ID":"46014bcf90fa","姓名":"无证骑士","群昵称":"无证骑士","世界":"一拳超人","部":"一拳超人","战力":60,"时间点":"C级英雄","处境":"有人借「正义冲撞」的名头发布消息，无证骑士正追查源头。","专长":"正义冲撞","性格":"勇敢尽责","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于在怪人袭城前疏散街区，第一份消息是谁传出的？","改命点":"在C级英雄协助无证骑士作出与原经历不同的选择，追踪「正义冲撞」相关的后果。","开场白":"诸位可以叫我无证骑士。我只问一句，若有人请你在怪人袭城前疏散街区，你会先做什么？","封口":"散修","红包":[{"名称":"自行车补胎片","落点":"行囊","品阶":"白","说明":"无证骑士带在身边的自行车补胎片，留作两界相识的纪念。","出处":"一拳超人"},{"名称":"英雄执勤头盔","落点":"行囊","品阶":"白","说明":"无证骑士带在身边的英雄执勤头盔，留作两界相识的纪念。","出处":"一拳超人"},{"名称":"单车巡街救援路线","落点":"行囊","品阶":"黄","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"一拳超人"},{"名称":"正义冲撞练习车","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"一拳超人"}]},{"成员ID":"f671c5a112ac","姓名":"地狱的吹雪","群昵称":"地狱的吹雪","世界":"一拳超人","部":"一拳超人","战力":32000,"时间点":"B级首席","处境":"地狱的吹雪手上有两条互相矛盾的消息，眼下只能确认一件事，需要在怪人袭城前疏散街区。","专长":"念动力","性格":"好强要面子","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要在怪人袭城前疏散街区，最坏的代价由谁承担？","改命点":"在B级首席协助地狱的吹雪作出与原经历不同的选择，追踪「念动力」相关的后果。","开场白":"地狱的吹雪在此。有人托我在怪人袭城前疏散街区。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"吹雪组名片","落点":"行囊","品阶":"白","说明":"地狱的吹雪托群友收下的吹雪组名片，可作行旅之用或换取当地物资。","出处":"一拳超人"},{"名称":"睫毛夹造型徽章","落点":"行囊","品阶":"黄","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"一拳超人"},{"名称":"念力旋风控物球","落点":"精神力","品阶":"紫","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"一拳超人"},{"名称":"地狱岚防御气流图","落点":"功法","品阶":"红","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"一拳超人"}]},{"成员ID":"3fd43780efab","姓名":"音速索尼克","群昵称":"音速索尼克","世界":"一拳超人","部":"一拳超人","战力":32000,"时间点":"极速忍者","处境":"音速索尼克打算在怪人袭城前疏散街区，正在安排接应的人手。","专长":"分身术","性格":"执着自负","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起在怪人袭城前疏散街区。","改命点":"在极速忍者协助音速索尼克作出与原经历不同的选择，追踪「分身术」相关的后果。","开场白":"音速索尼克在此。我这边正要在怪人袭城前疏散街区。谁有类似的经验？","封口":"散修","红包":[{"名称":"忍村围巾","落点":"行囊","品阶":"白","说明":"来自一拳超人的实物，音速索尼克已示范过用法，可在旅途中取用。","出处":"一拳超人"},{"名称":"软胶十字镖","落点":"行囊","品阶":"黄","说明":"音速索尼克托群友收下的软胶十字镖，可作行旅之用或换取当地物资。","出处":"一拳超人"},{"名称":"侧跳残像练习板","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"一拳超人"},{"名称":"十影葬步法","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"一拳超人"}]},{"成员ID":"3f00858e0345","姓名":"杰诺斯","群昵称":"杰诺斯","世界":"一拳超人","部":"一拳超人","战力":400000,"时间点":"改造升级后","处境":"杰诺斯刚听说有人准备在怪人袭城前疏散街区，决定先核实细节再表态。","专长":"焚烧炮","性格":"认真耿直","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"在怪人袭城前疏散街区的委托是真是假，谁有办法验明？","改命点":"在改造升级后协助杰诺斯作出与原经历不同的选择，追踪「焚烧炮」相关的后果。","开场白":"我叫杰诺斯。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"家务围裙","落点":"行囊","品阶":"黄","说明":"来自一拳超人的实物，杰诺斯已示范过用法，可在旅途中取用。","出处":"一拳超人"},{"名称":"师父特训动作分解图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"一拳超人"},{"名称":"掌心推进器零件","落点":"行囊","品阶":"紫","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"一拳超人"},{"名称":"焚烧炮散热结构图","落点":"辅助职业","品阶":"红","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"一拳超人"}]},{"成员ID":"48f634a17b9e","姓名":"原子武士","群昵称":"原子武士","世界":"一拳超人","部":"一拳超人","战力":400000,"时间点":"S级剑士","处境":"原子武士想用咬嘴草茎交换异界见闻。","专长":"原子斩","性格":"豪爽自信","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「在怪人袭城前疏散街区」这样的难题。","改命点":"在S级剑士协助原子武士作出与原经历不同的选择，追踪「原子斩」相关的后果。","开场白":"原子武士在此。先送个见面礼如何？我这里还有咬嘴草茎，想换个异界故事。","封口":"散修","红包":[{"名称":"咬嘴草茎","落点":"行囊","品阶":"黄","说明":"来自一拳超人的实物，原子武士已示范过用法，可在旅途中取用。","出处":"一拳超人"},{"名称":"剑道会木刀","落点":"行囊","品阶":"紫","说明":"原子武士托群友收下的剑道会木刀，可作行旅之用或换取当地物资。","出处":"一拳超人"},{"名称":"高速切叶练习架","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"一拳超人"},{"名称":"原子斩细分剑路","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"一拳超人"}]},{"成员ID":"034ab88782d6","姓名":"邦古","群昵称":"邦古","世界":"一拳超人","部":"一拳超人","战力":400000,"时间点":"流水岩碎拳宗师","处境":"邦古刚听说有人准备在怪人袭城前疏散街区，决定先核实细节再表态。","专长":"流水岩碎拳","性格":"沉稳豁达","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"在怪人袭城前疏散街区的委托是真是假，谁有办法验明？","改命点":"在流水岩碎拳宗师协助邦古作出与原经历不同的选择，追踪「流水岩碎拳」相关的后果。","开场白":"邦古。先别急着说我是谁。群里有几个人听过「流水岩碎拳」？","封口":"散修","红包":[{"名称":"道场茶点","落点":"行囊","品阶":"黄","说明":"来自一拳超人的实物，邦古已示范过用法，可在旅途中取用。","出处":"一拳超人"},{"名称":"流水道服","落点":"行囊","品阶":"紫","说明":"来自一拳超人的实物，邦古已示范过用法，可在旅途中取用。","出处":"一拳超人"},{"名称":"借力卸劲木桩","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"一拳超人"},{"名称":"流水岩碎拳拳谱","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"一拳超人"}]},{"成员ID":"df916fb55428","姓名":"战栗的龙卷","群昵称":"战栗的龙卷","世界":"一拳超人","部":"一拳超人","战力":90000000,"时间点":"S级第二位","处境":"有人借「超能力」的名头发布消息，战栗的龙卷正追查源头。","专长":"超能力","性格":"毒舌护妹","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于在怪人袭城前疏散街区，第一份消息是谁传出的？","改命点":"在S级第二位协助战栗的龙卷作出与原经历不同的选择，追踪「超能力」相关的后果。","开场白":"我叫战栗的龙卷。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"螺旋卷发糖","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"一拳超人"},{"名称":"念力浮空积木","落点":"精神力","品阶":"紫","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"一拳超人"},{"名称":"多层护罩演示球","落点":"行囊","品阶":"红","说明":"来自一拳超人的实物，战栗的龙卷已示范过用法，可在旅途中取用。","出处":"一拳超人"},{"名称":"城域碎岩牵引演练","落点":"行囊","品阶":"金","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"一拳超人"}]},{"成员ID":"1b73e9a57388","姓名":"波罗斯","群昵称":"波罗斯","世界":"一拳超人","部":"一拳超人","战力":12000000000,"时间点":"暗物质海贼来袭","处境":"波罗斯手上有两条互相矛盾的消息，眼下只能确认一件事，需要在怪人袭城前疏散街区。","专长":"崩星咆哮炮","性格":"孤傲好战","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要在怪人袭城前疏散街区，最坏的代价由谁承担？","改命点":"在暗物质海贼来袭协助波罗斯作出与原经历不同的选择，追踪「崩星咆哮炮」相关的后果。","开场白":"诸位可以叫我波罗斯。我只问一句，若有人请你在怪人袭城前疏散街区，你会先做什么？","封口":"散修","红包":[{"名称":"暗物质舰队金属片","落点":"行囊","品阶":"黄","说明":"取少量熔铸试片，比较受热后的韧性与导魂效果，供铁匠挑选锻造材料。","出处":"一拳超人"},{"名称":"星际征战航图","落点":"行囊","品阶":"紫","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"一拳超人"},{"名称":"力量封印甲结构样件","落点":"行囊","品阶":"红","说明":"以自身力量触发铭纹，效力耗尽后只余载体。","出处":"一拳超人"},{"名称":"流星爆发推进轨迹","落点":"功法","品阶":"金","说明":"将大幅爆发拆成数次短促推进，先练安全制动再延长突进。","出处":"一拳超人"}]},{"成员ID":"5cf485c33ca4","姓名":"饿狼","群昵称":"饿狼","世界":"一拳超人","部":"一拳超人","战力":10000000000000,"时间点":"宇宙恐惧形态","处境":"饿狼打算在怪人袭城前疏散街区，正在安排接应的人手。","专长":"怪人化","性格":"叛逆执拗","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起在怪人袭城前疏散街区。","改命点":"在宇宙恐惧形态协助饿狼作出与原经历不同的选择，追踪「怪人化」相关的后果。","开场白":"饿狼在此。我这边正要在怪人袭城前疏散街区。谁有类似的经验？","封口":"散修","红包":[{"名称":"英雄名鉴批注页","落点":"行囊","品阶":"黄","说明":"来自一拳超人的实物，饿狼已示范过用法，可在旅途中取用。","出处":"一拳超人"},{"名称":"狩猎英雄对阵图","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"一拳超人"},{"名称":"旋风流水合击式","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"一拳超人"},{"名称":"觉醒模仿拳路残影","落点":"天赋能力","品阶":"彩","说明":"从残影拆出运力轨迹，逐步复现适合自身骨骼与体魄的动作。","出处":"一拳超人"}]},{"成员ID":"00e79173b67a","姓名":"埼玉","群昵称":"埼玉","世界":"一拳超人","部":"一拳超人","战力":1000000000000000,"时间点":"英雄协会任职后","处境":"埼玉刚听说有人准备在怪人袭城前疏散街区，决定先核实细节再表态。","专长":"认真拳","性格":"淡泊随性","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"在怪人袭城前疏散街区的委托是真是假，谁有办法验明？","改命点":"在英雄协会任职后协助埼玉作出与原经历不同的选择，追踪「认真拳」相关的后果。","开场白":"我叫埼玉。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"超市特卖券","落点":"行囊","品阶":"黄","说明":"埼玉托群友收下的超市特卖券，可作行旅之用或换取当地物资。","出处":"一拳超人"},{"名称":"白菜火锅料","落点":"行囊","品阶":"紫","说明":"埼玉托群友收下的白菜火锅料，可作行旅之用或换取当地物资。","出处":"一拳超人"},{"名称":"百次锻炼日程表","落点":"辅助职业","品阶":"黄","说明":"按体能记录训练与休息，不承诺复制埼玉的力量或成长速度。","出处":"一拳超人"},{"名称":"认真反复横跳示范","落点":"功法","品阶":"彩","说明":"用脚印间隔校正横移时的落脚和回弹，逐步加快折返，须亲自锻炼。","出处":"一拳超人"}]},{"成员ID":"fa66cb8b4353","姓名":"奥托","群昵称":"奥托","世界":"Re从零开始的异世界生活","部":"Re从零开始的异世界生活","战力":60,"时间点":"行商途中","处境":"奥托打算护送龙车避开白鲸，正在安排接应的人手。","专长":"言灵加护","性格":"精明重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送龙车避开白鲸。","改命点":"在行商途中协助奥托作出与原经历不同的选择，追踪「言灵加护」相关的后果。","开场白":"奥托在此。我这边正要护送龙车避开白鲸。谁有类似的经验？","封口":"散修","红包":[{"名称":"地龙饲料袋","落点":"行囊","品阶":"白","说明":"奥托托群友收下的地龙饲料袋，可作行旅之用或换取当地物资。","出处":"Re从零开始的异世界生活"},{"名称":"行商油价账册","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"Re从零开始的异世界生活"},{"名称":"商路议价话术集","落点":"行囊","品阶":"黄","说明":"来自Re从零开始的异世界生活的实物，奥托已示范过用法，可在旅途中取用。","出处":"Re从零开始的异世界生活"},{"名称":"沿途鸟兽警讯对照表","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"Re从零开始的异世界生活"}]},{"成员ID":"19b90ee5811e","姓名":"菜月昴","群昵称":"菜月昴","世界":"Re从零开始的异世界生活","部":"Re从零开始的异世界生活","战力":60,"时间点":"宅邸篇后","处境":"菜月昴收到了没有署名的旧信，信里提到了「死亡回归」。","专长":"死亡回归","性格":"逞强执着","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去护送龙车避开白鲸的信，为何带着旧识的记号？","改命点":"在宅邸篇后协助菜月昴作出与原经历不同的选择，追踪「死亡回归」相关的后果。","开场白":"菜月昴。这封信提到了「死亡回归」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"便利店薯片","落点":"行囊","品阶":"白","说明":"菜月昴托群友收下的便利店薯片，可作行旅之用或换取当地物资。","出处":"Re从零开始的异世界生活"},{"名称":"广播体操分解图","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"Re从零开始的异世界生活"},{"名称":"拉姆批改的识字本","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"Re从零开始的异世界生活"},{"名称":"魔兽林救援路线图","落点":"行囊","品阶":"紫","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"Re从零开始的异世界生活"}]},{"成员ID":"67d9abf65c86","姓名":"拉姆","群昵称":"拉姆","世界":"Re从零开始的异世界生活","部":"Re从零开始的异世界生活","战力":300,"时间点":"宅邸侍女","处境":"拉姆打算护送龙车避开白鲸，正在安排接应的人手。","专长":"风魔法","性格":"毒舌忠心","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送龙车避开白鲸。","改命点":"在宅邸侍女协助拉姆作出与原经历不同的选择，追踪「风魔法」相关的后果。","开场白":"我叫拉姆。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"蒸芋头","落点":"行囊","品阶":"白","说明":"拉姆带在身边的蒸芋头，留作两界相识的纪念。","出处":"Re从零开始的异世界生活"},{"名称":"宅邸扫除分工表","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"Re从零开始的异世界生活"},{"名称":"风刃削皮练习果","落点":"行囊","品阶":"黄","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"Re从零开始的异世界生活"},{"名称":"千里眼接力侦察图","落点":"辅助职业","品阶":"紫","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"Re从零开始的异世界生活"}]},{"成员ID":"1556bca396f5","姓名":"雷姆","群昵称":"雷姆","世界":"Re从零开始的异世界生活","部":"Re从零开始的异世界生活","战力":3200,"时间点":"鬼化掌握","处境":"雷姆收到了没有署名的旧信，信里提到了「流星锤」。","专长":"流星锤","性格":"温柔专一","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去护送龙车避开白鲸的信，为何带着旧识的记号？","改命点":"在鬼化掌握协助雷姆作出与原经历不同的选择，追踪「流星锤」相关的后果。","开场白":"雷姆。这封信提到了「流星锤」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"手蒸芋糕","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"Re从零开始的异世界生活"},{"名称":"蓝色花发饰","落点":"行囊","品阶":"黄","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"Re从零开始的异世界生活"},{"名称":"水魔法疗伤示范","落点":"行囊","品阶":"紫","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"Re从零开始的异世界生活"},{"名称":"流星锤回收连打式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"Re从零开始的异世界生活"}]},{"成员ID":"3e8e7d07b335","姓名":"加菲尔","群昵称":"加菲尔","世界":"Re从零开始的异世界生活","部":"Re从零开始的异世界生活","战力":3200,"时间点":"圣域守卫","处境":"加菲尔打算护送龙车避开白鲸，正在安排接应的人手。","专长":"兽化","性格":"冲动护短","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送龙车避开白鲸。","改命点":"在圣域守卫协助加菲尔作出与原经历不同的选择，追踪「兽化」相关的后果。","开场白":"诸位可以叫我加菲尔。我只问一句，若有人请你护送龙车避开白鲸，你会先做什么？","封口":"散修","红包":[{"名称":"虎牙护符","落点":"行囊","品阶":"白","说明":"来自Re从零开始的异世界生活的实物，加菲尔已示范过用法，可在旅途中取用。","出处":"Re从零开始的异世界生活"},{"名称":"俚语猜谜集","落点":"行囊","品阶":"黄","说明":"加菲尔托群友收下的俚语猜谜集，可作行旅之用或换取当地物资。","出处":"Re从零开始的异世界生活"},{"名称":"双臂盾格斗法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"Re从零开始的异世界生活"},{"名称":"地灵加护踏地练拳图","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"Re从零开始的异世界生活"}]},{"成员ID":"4fab83a798c0","姓名":"碧翠丝","群昵称":"碧翠丝","世界":"Re从零开始的异世界生活","部":"Re从零开始的异世界生活","战力":32000,"时间点":"禁书库契约后","处境":"碧翠丝刚听说有人准备护送龙车避开白鲸，决定先核实细节再表态。","专长":"禁书库","性格":"傲娇怕孤单","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送龙车避开白鲸的委托是真是假，谁有办法验明？","改命点":"在禁书库契约后协助碧翠丝作出与原经历不同的选择，追踪「禁书库」相关的后果。","开场白":"我叫碧翠丝。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"蝴蝶书签","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"Re从零开始的异世界生活"},{"名称":"禁书库索引卡","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"Re从零开始的异世界生活"},{"名称":"阴魔法遮蔽练习珠","落点":"行囊","品阶":"紫","说明":"碧翠丝托群友收下的阴魔法遮蔽练习珠，可作行旅之用或换取当地物资。","出处":"Re从零开始的异世界生活"},{"名称":"任意门空间连接演示","落点":"行囊","品阶":"红","说明":"碧翠丝带在身边的任意门空间连接演示，留作两界相识的纪念。","出处":"Re从零开始的异世界生活"}]},{"成员ID":"b45321c6209a","姓名":"爱蜜莉雅","群昵称":"爱蜜莉雅","世界":"Re从零开始的异世界生活","部":"Re从零开始的异世界生活","战力":32000,"时间点":"王选候选人","处境":"爱蜜莉雅想用苹果摊红果交换异界见闻。","专长":"冰魔法","性格":"纯真善良","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「护送龙车避开白鲸」这样的难题。","改命点":"在王选候选人协助爱蜜莉雅作出与原经历不同的选择，追踪「冰魔法」相关的后果。","开场白":"爱蜜莉雅在此。先送个见面礼如何？我这里还有苹果摊红果，想换个异界故事。","封口":"散修","红包":[{"名称":"苹果摊红果","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"Re从零开始的异世界生活"},{"名称":"精灵祭供花","落点":"行囊","品阶":"黄","说明":"爱蜜莉雅托群友收下的精灵祭供花，可作行旅之用或换取当地物资。","出处":"Re从零开始的异世界生活"},{"名称":"微精灵契约礼仪","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"Re从零开始的异世界生活"},{"名称":"冰晶屏障塑形法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"Re从零开始的异世界生活"}]},{"成员ID":"750b6e7fdc78","姓名":"罗兹瓦尔","群昵称":"罗兹瓦尔","世界":"Re从零开始的异世界生活","部":"Re从零开始的异世界生活","战力":400000,"时间点":"宫廷魔法师","处境":"罗兹瓦尔收到了没有署名的旧信，信里提到了「宫廷魔法师」。","专长":"宫廷魔法师","性格":"深谋执着","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去护送龙车避开白鲸的信，为何带着旧识的记号？","改命点":"在宫廷魔法师协助罗兹瓦尔作出与原经历不同的选择，追踪「宫廷魔法师」相关的后果。","开场白":"罗兹瓦尔。这封信提到了「宫廷魔法师」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"异色小丑妆盒","落点":"行囊","品阶":"黄","说明":"罗兹瓦尔带在身边的异色小丑妆盒，留作两界相识的纪念。","出处":"Re从零开始的异世界生活"},{"名称":"边境领地沙盘","落点":"行囊","品阶":"紫","说明":"罗兹瓦尔带在身边的边境领地沙盘，留作两界相识的纪念。","出处":"Re从零开始的异世界生活"},{"名称":"风魔法飞行课","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"Re从零开始的异世界生活"},{"名称":"六属性并行施法图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"Re从零开始的异世界生活"}]},{"成员ID":"5b409c68733d","姓名":"帕克","群昵称":"帕克","世界":"Re从零开始的异世界生活","部":"Re从零开始的异世界生活","战力":90000000,"时间点":"终焉之兽","处境":"有人借「终焉之兽」的名头发布消息，帕克正追查源头。","专长":"终焉之兽","性格":"溺爱护短","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于护送龙车避开白鲸，第一份消息是谁传出的？","改命点":"在终焉之兽协助帕克作出与原经历不同的选择，追踪「终焉之兽」相关的后果。","开场白":"我叫帕克。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"猫爪印小袋","落点":"行囊","品阶":"黄","说明":"帕克托群友收下的猫爪印小袋，可作行旅之用或换取当地物资。","出处":"Re从零开始的异世界生活"},{"名称":"精灵午睡吊床","落点":"行囊","品阶":"紫","说明":"帕克带在身边的精灵午睡吊床，留作两界相识的纪念。","出处":"Re从零开始的异世界生活"},{"名称":"冰柱防护阵","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"Re从零开始的异世界生活"},{"名称":"终焉冻土缩景","落点":"行囊","品阶":"金","说明":"帕克带在身边的终焉冻土缩景，留作两界相识的纪念。","出处":"Re从零开始的异世界生活"}]},{"成员ID":"98a4370de442","姓名":"莱因哈鲁特","群昵称":"莱因哈鲁特","世界":"Re从零开始的异世界生活","部":"Re从零开始的异世界生活","战力":3000000000,"时间点":"剑圣全盛","处境":"莱因哈鲁特手上有两条互相矛盾的消息，眼下只能确认一件事，需要护送龙车避开白鲸。","专长":"龙剑雷德","性格":"谦恭正直","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护送龙车避开白鲸，最坏的代价由谁承担？","改命点":"在剑圣全盛协助莱因哈鲁特作出与原经历不同的选择，追踪「龙剑雷德」相关的后果。","开场白":"莱因哈鲁特在此。有人托我护送龙车避开白鲸。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"骑士团白手套","落点":"行囊","品阶":"黄","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"Re从零开始的异世界生活"},{"名称":"剑圣家训练木剑","落点":"行囊","品阶":"紫","说明":"来自Re从零开始的异世界生活的实物，莱因哈鲁特已示范过用法，可在旅途中取用。","出处":"Re从零开始的异世界生活"},{"名称":"无剑应敌演武","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"Re从零开始的异世界生活"},{"名称":"龙剑出鞘剑路示范","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"Re从零开始的异世界生活"}]},{"成员ID":"62743b6327d3","姓名":"西莉卡","群昵称":"西莉卡","世界":"刀剑神域","部":"刀剑神域","战力":300,"时间点":"驯兽师时期","处境":"西莉卡打算查出迷宫区的传送陷阱，正在安排接应的人手。","专长":"使魔毕娜","性格":"天真亲切","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查出迷宫区的传送陷阱。","改命点":"在驯兽师时期协助西莉卡作出与原经历不同的选择，追踪「使魔毕娜」相关的后果。","开场白":"西莉卡在此。我这边正要查出迷宫区的传送陷阱。谁有类似的经验？","封口":"散修","红包":[{"名称":"毕娜爱吃的果子","落点":"行囊","品阶":"白","说明":"来自刀剑神域的实物，西莉卡已示范过用法，可在旅途中取用。","出处":"刀剑神域"},{"名称":"羽翼龙梳毛刷","落点":"行囊","品阶":"黄","说明":"西莉卡带在身边的羽翼龙梳毛刷，留作两界相识的纪念。","出处":"刀剑神域"},{"名称":"使魔治疗口令牌","落点":"行囊","品阶":"黄","说明":"来自刀剑神域的实物，西莉卡已示范过用法，可在旅途中取用。","出处":"刀剑神域"},{"名称":"回忆之丘采花路线图","落点":"行囊","品阶":"紫","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"刀剑神域"}]},{"成员ID":"4a017283b42c","姓名":"莉兹贝特","群昵称":"莉兹贝特","世界":"刀剑神域","部":"刀剑神域","战力":300,"时间点":"锻造铺经营中","处境":"莉兹贝特刚听说有人准备查出迷宫区的传送陷阱，决定先核实细节再表态。","专长":"锻造锤","性格":"爽朗直率","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查出迷宫区的传送陷阱的委托是真是假，谁有办法验明？","改命点":"在锻造铺经营中协助莉兹贝特作出与原经历不同的选择，追踪「锻造锤」相关的后果。","开场白":"诸位可以叫我莉兹贝特。我只问一句，若有人请你查出迷宫区的传送陷阱，你会先做什么？","封口":"散修","红包":[{"名称":"铁匠铺磨刀石","落点":"行囊","品阶":"白","说明":"莉兹贝特带在身边的铁匠铺磨刀石，留作两界相识的纪念。","出处":"刀剑神域"},{"名称":"锻造成功率量尺","落点":"辅助职业","品阶":"黄","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"刀剑神域"},{"名称":"水晶龙巢矿石","落点":"行囊","品阶":"黄","说明":"取少量熔铸试片，比较受热后的韧性与导魂效果，供铁匠挑选锻造材料。","出处":"刀剑神域"},{"名称":"暗逐者锻打工序图","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"刀剑神域"}]},{"成员ID":"aaa3a31e6858","姓名":"克莱因","群昵称":"克莱因","世界":"刀剑神域","部":"刀剑神域","战力":300,"时间点":"风林火山团长","处境":"克莱因打算查出迷宫区的传送陷阱，正在安排接应的人手。","专长":"风林火山","性格":"豪爽仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查出迷宫区的传送陷阱。","改命点":"在风林火山团长协助克莱因作出与原经历不同的选择，追踪「风林火山」相关的后果。","开场白":"克莱因在此。我这边正要查出迷宫区的传送陷阱。谁有类似的经验？","封口":"散修","红包":[{"名称":"头巾同款布","落点":"行囊","品阶":"白","说明":"克莱因托群友收下的头巾同款布，可作行旅之用或换取当地物资。","出处":"刀剑神域"},{"名称":"风林火山团徽","落点":"行囊","品阶":"黄","说明":"克莱因带在身边的风林火山团徽，留作两界相识的纪念。","出处":"刀剑神域"},{"名称":"公会轮换攻略表","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"刀剑神域"},{"名称":"太刀连携剑技谱","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"刀剑神域"}]},{"成员ID":"8d670541d98b","姓名":"艾基尔","群昵称":"艾基尔","世界":"刀剑神域","部":"刀剑神域","战力":300,"时间点":"开店期间","处境":"艾基尔收到了没有署名的旧信，信里提到了「双手斧」。","专长":"双手斧","性格":"稳重可靠","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去查出迷宫区的传送陷阱的信，为何带着旧识的记号？","改命点":"在开店期间协助艾基尔作出与原经历不同的选择，追踪「双手斧」相关的后果。","开场白":"艾基尔。这封信提到了「双手斧」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"商店折价券","落点":"行囊","品阶":"白","说明":"艾基尔托群友收下的商店折价券，可作行旅之用或换取当地物资。","出处":"刀剑神域"},{"名称":"迷宫掉宝估价册","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"刀剑神域"},{"名称":"双手斧重击架势","落点":"功法","品阶":"黄","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"刀剑神域"},{"名称":"前线物资周转账本","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"刀剑神域"}]},{"成员ID":"6638ce357ea7","姓名":"莉法","群昵称":"莉法","世界":"刀剑神域","部":"刀剑神域","战力":3200,"时间点":"妖精之舞","处境":"莉法打算查出迷宫区的传送陷阱，正在安排接应的人手。","专长":"风精灵","性格":"爽快热心","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查出迷宫区的传送陷阱。","改命点":"在妖精之舞协助莉法作出与原经历不同的选择，追踪「风精灵」相关的后果。","开场白":"我叫莉法。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"风精灵披肩","落点":"行囊","品阶":"白","说明":"莉法托群友收下的风精灵披肩，可作行旅之用或换取当地物资。","出处":"刀剑神域"},{"名称":"风精灵领空航图","落点":"行囊","品阶":"黄","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"刀剑神域"},{"名称":"直觉飞行转向练习","落点":"天赋能力","品阶":"黄","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"刀剑神域"},{"名称":"风精灵空战剑法","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"刀剑神域"}]},{"成员ID":"08170e0b7298","姓名":"诗乃","群昵称":"诗乃","世界":"刀剑神域","部":"刀剑神域","战力":3200,"时间点":"幽灵子弹时期","处境":"诗乃刚听说有人准备查出迷宫区的传送陷阱，决定先核实细节再表态。","专长":"黑卡蒂","性格":"冷静好胜","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查出迷宫区的传送陷阱的委托是真是假，谁有办法验明？","改命点":"在幽灵子弹时期协助诗乃作出与原经历不同的选择，追踪「黑卡蒂」相关的后果。","开场白":"诗乃。先别急着说我是谁。群里有几个人听过「黑卡蒂」？","封口":"散修","红包":[{"名称":"GGO弹壳吊坠","落点":"行囊","品阶":"白","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"刀剑神域"},{"名称":"沙地迷彩披布","落点":"行囊","品阶":"黄","说明":"诗乃带在身边的沙地迷彩披布，留作两界相识的纪念。","出处":"刀剑神域"},{"名称":"弹道预测圈稳心法","落点":"功法","品阶":"黄","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"刀剑神域"},{"名称":"黑卡蒂超远距瞄准演练","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"刀剑神域"}]},{"成员ID":"f7ce7312aaa1","姓名":"亚丝娜","群昵称":"亚丝娜","世界":"刀剑神域","部":"刀剑神域","战力":3200,"时间点":"攻略组副团长","处境":"亚丝娜收到了没有署名的旧信，信里提到了「闪光细剑」。","专长":"闪光细剑","性格":"温柔果断","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去查出迷宫区的传送陷阱的信，为何带着旧识的记号？","改命点":"在攻略组副团长协助亚丝娜作出与原经历不同的选择，追踪「闪光细剑」相关的后果。","开场白":"亚丝娜。这封信提到了「闪光细剑」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"兔肉炖菜","落点":"行囊","品阶":"白","说明":"来自刀剑神域的实物，亚丝娜已示范过用法，可在旅途中取用。","出处":"刀剑神域"},{"名称":"自调酱油配方","落点":"辅助职业","品阶":"黄","说明":"按记录的药性辨别可替代的本地材料，先小量试配，核对火候与成色。","出处":"刀剑神域"},{"名称":"攻略组切换战术图","落点":"辅助职业","品阶":"黄","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"刀剑神域"},{"名称":"闪光细剑星屑飞溅","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"刀剑神域"}]},{"成员ID":"fe6184908e09","姓名":"尤吉欧","群昵称":"尤吉欧","世界":"刀剑神域","部":"刀剑神域","战力":3200,"时间点":"修剑学院毕业","处境":"尤吉欧刚听说有人准备查出迷宫区的传送陷阱，决定先核实细节再表态。","专长":"蓝蔷薇之剑","性格":"温和坚定","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查出迷宫区的传送陷阱的委托是真是假，谁有办法验明？","改命点":"在修剑学院毕业协助尤吉欧作出与原经历不同的选择，追踪「蓝蔷薇之剑」相关的后果。","开场白":"我叫尤吉欧。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"卢利特村面包","落点":"行囊","品阶":"白","说明":"尤吉欧带在身边的卢利特村面包，留作两界相识的纪念。","出处":"刀剑神域"},{"名称":"伐木练习斧","落点":"行囊","品阶":"黄","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"刀剑神域"},{"名称":"艾恩葛朗特流基础剑式","落点":"功法","品阶":"黄","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"刀剑神域"},{"名称":"蓝蔷薇之剑垂直斩演武","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"刀剑神域"}]},{"成员ID":"8a45bafa1579","姓名":"爱丽丝·滋贝鲁库","群昵称":"爱丽丝·滋贝鲁库","世界":"刀剑神域","部":"刀剑神域","战力":32000,"时间点":"整合骑士时期","处境":"爱丽丝·滋贝鲁库手上有两条互相矛盾的消息，眼下只能确认一件事，需要查出迷宫区的传送陷阱。","专长":"金木樨之剑","性格":"正直严谨","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要查出迷宫区的传送陷阱，最坏的代价由谁承担？","改命点":"在整合骑士时期协助爱丽丝·滋贝鲁库作出与原经历不同的选择，追踪「金木樨之剑」相关的后果。","开场白":"诸位可以叫我爱丽丝·滋贝鲁库。我只问一句，若有人请你查出迷宫区的传送陷阱，你会先做什么？","封口":"散修","红包":[{"名称":"金木樨干花","落点":"行囊","品阶":"白","说明":"爱丽丝·滋贝鲁库托群友收下的金木樨干花，可作行旅之用或换取当地物资。","出处":"刀剑神域"},{"名称":"雨缘鞍带","落点":"行囊","品阶":"黄","说明":"来自刀剑神域的实物，爱丽丝·滋贝鲁库已示范过用法，可在旅途中取用。","出处":"刀剑神域"},{"名称":"飞龙骑战队形图","落点":"辅助职业","品阶":"黄","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"刀剑神域"},{"名称":"金木樨花瓣控刃演武","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"刀剑神域"}]},{"成员ID":"efb5db86443f","姓名":"桐人","群昵称":"桐人","世界":"刀剑神域","部":"刀剑神域","战力":3200,"时间点":"双刀流公开后","处境":"桐人打算查出迷宫区的传送陷阱，正在安排接应的人手。","专长":"二刀流","性格":"内敛重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查出迷宫区的传送陷阱。","改命点":"在双刀流公开后协助桐人作出与原经历不同的选择，追踪「二刀流」相关的后果。","开场白":"桐人在此。我这边正要查出迷宫区的传送陷阱。谁有类似的经验？","封口":"散修","红包":[{"名称":"黑面包涂奶油","落点":"行囊","品阶":"白","说明":"桐人带在身边的黑面包涂奶油，留作两界相识的纪念。","出处":"刀剑神域"},{"名称":"单手剑磨损测试片","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"刀剑神域"},{"名称":"视野外索敌训练法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"刀剑神域"},{"名称":"星爆气流斩十六连击","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"刀剑神域"}]},{"成员ID":"6e728f6a7a9b","姓名":"哥布塔","群昵称":"哥布塔","世界":"关于我转生变成史莱姆这档事","部":"关于我转生变成史莱姆这档事","战力":32000,"时间点":"狼骑队任职","处境":"有人借「狼鬼兵」的名头发布消息，哥布塔正追查源头。","专长":"狼鬼兵","性格":"大大咧咧","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于把避难者送进魔国，第一份消息是谁传出的？","改命点":"在狼骑队任职协助哥布塔作出与原经历不同的选择，追踪「狼鬼兵」相关的后果。","开场白":"我叫哥布塔。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"狼骑兵口哨","落点":"行囊","品阶":"白","说明":"可在小队分散行动前约定联络暗号，遇险时通知同伴接应。","出处":"关于我转生变成史莱姆这档事"},{"名称":"牙狼鞍垫","落点":"行囊","品阶":"黄","说明":"来自关于我转生变成史莱姆这档事的实物，哥布塔已示范过用法，可在旅途中取用。","出处":"关于我转生变成史莱姆这档事"},{"名称":"骑狼夹击队形图","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"关于我转生变成史莱姆这档事"},{"名称":"影移动突袭配合式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"关于我转生变成史莱姆这档事"}]},{"成员ID":"6ad15d336f8b","姓名":"朱菜","群昵称":"朱菜","世界":"关于我转生变成史莱姆这档事","部":"关于我转生变成史莱姆这档事","战力":400000,"时间点":"巫女时期","处境":"朱菜收到了没有署名的旧信，信里提到了「巫女」。","专长":"巫女","性格":"温柔细致","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去把避难者送进魔国的信，为何带着旧识的记号？","改命点":"在巫女时期协助朱菜作出与原经历不同的选择，追踪「巫女」相关的后果。","开场白":"朱菜。这封信提到了「巫女」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"魔国和果子","落点":"行囊","品阶":"黄","说明":"朱菜托群友收下的魔国和果子，可作行旅之用或换取当地物资。","出处":"关于我转生变成史莱姆这档事"},{"名称":"魔丝染织样本","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"关于我转生变成史莱姆这档事"},{"名称":"巫女净化祈词","落点":"行囊","品阶":"紫","说明":"朱菜带在身边的巫女净化祈词，留作两界相识的纪念。","出处":"关于我转生变成史莱姆这档事"},{"名称":"多层结界编织法","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"关于我转生变成史莱姆这档事"}]},{"成员ID":"ce484e5f9c08","姓名":"白老","群昵称":"白老","世界":"关于我转生变成史莱姆这档事","部":"关于我转生变成史莱姆这档事","战力":5000000,"时间点":"剑术教官","处境":"白老刚听说有人准备把避难者送进魔国，决定先核实细节再表态。","专长":"剑术教官","性格":"严厉沉稳","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"把避难者送进魔国的委托是真是假，谁有办法验明？","改命点":"在剑术教官协助白老作出与原经历不同的选择，追踪「剑术教官」相关的后果。","开场白":"白老。先别急着说我是谁。群里有几个人听过「剑术教官」？","封口":"散修","红包":[{"名称":"竹叶饭团","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"关于我转生变成史莱姆这档事"},{"名称":"素振木刀","落点":"行囊","品阶":"紫","说明":"来自关于我转生变成史莱姆这档事的实物，白老已示范过用法，可在旅途中取用。","出处":"关于我转生变成史莱姆这档事"},{"名称":"无拍子起手式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"关于我转生变成史莱姆这档事"},{"名称":"胧流霞斩剑谱","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"关于我转生变成史莱姆这档事"}]},{"成员ID":"a627a39c7374","姓名":"苍影","群昵称":"苍影","世界":"关于我转生变成史莱姆这档事","部":"关于我转生变成史莱姆这档事","战力":5000000,"时间点":"隐密部队指挥","处境":"苍影刚听说有人准备把避难者送进魔国，决定先核实细节再表态。","专长":"影子移动","性格":"冷静寡言","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"把避难者送进魔国的委托是真是假，谁有办法验明？","改命点":"在隐密部队指挥协助苍影作出与原经历不同的选择，追踪「影子移动」相关的后果。","开场白":"我叫苍影。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"隐密队联络绳","落点":"行囊","品阶":"黄","说明":"苍影带在身边的隐密队联络绳，留作两界相识的纪念。","出处":"关于我转生变成史莱姆这档事"},{"名称":"影哨辨位图","落点":"天赋能力","品阶":"紫","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"关于我转生变成史莱姆这档事"},{"名称":"黏钢丝束缚演练","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"关于我转生变成史莱姆这档事"},{"名称":"影子移动潜行步法","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"关于我转生变成史莱姆这档事"}]},{"成员ID":"d34d17b7e8aa","姓名":"岚牙","群昵称":"岚牙","世界":"关于我转生变成史莱姆这档事","部":"关于我转生变成史莱姆这档事","战力":5000000,"时间点":"星狼进化","处境":"岚牙打算把避难者送进魔国，正在安排接应的人手。","专长":"岚牙狼","性格":"忠诚热情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起把避难者送进魔国。","改命点":"在星狼进化协助岚牙作出与原经历不同的选择，追踪「岚牙狼」相关的后果。","开场白":"岚牙在此。我这边正要把避难者送进魔国。谁有类似的经验？","封口":"散修","红包":[{"名称":"星纹狼毛刷","落点":"行囊","品阶":"黄","说明":"岚牙托群友收下的星纹狼毛刷，可作行旅之用或换取当地物资。","出处":"关于我转生变成史莱姆这档事"},{"名称":"狼群嗅迹标本","落点":"行囊","品阶":"紫","说明":"带进魂兽森林时可作辨识参考，逐项比对外形、环境和活动痕迹。","出处":"关于我转生变成史莱姆这档事"},{"名称":"暴风狼群袭阵","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"关于我转生变成史莱姆这档事"},{"名称":"黑雷岚引风图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"关于我转生变成史莱姆这档事"}]},{"成员ID":"fcc5f11a0ff1","姓名":"紫苑","群昵称":"紫苑","世界":"关于我转生变成史莱姆这档事","部":"关于我转生变成史莱姆这档事","战力":90000000,"时间点":"秘书任职","处境":"紫苑收到了没有署名的旧信，信里提到了「刚力丸」。","专长":"刚力丸","性格":"好胜冲动","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去把避难者送进魔国的信，为何带着旧识的记号？","改命点":"在秘书任职协助紫苑作出与原经历不同的选择，追踪「刚力丸」相关的后果。","开场白":"诸位可以叫我紫苑。我只问一句，若有人请你把避难者送进魔国，你会先做什么？","封口":"散修","红包":[{"名称":"秘书会议夹","落点":"行囊","品阶":"黄","说明":"紫苑托群友收下的秘书会议夹，可作行旅之用或换取当地物资。","出处":"关于我转生变成史莱姆这档事"},{"名称":"特大饭团","落点":"行囊","品阶":"黄","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"关于我转生变成史莱姆这档事"},{"名称":"刚力丸等重练习棒","落点":"行囊","品阶":"红","说明":"紫苑托群友收下的刚力丸等重练习棒，可作行旅之用或换取当地物资。","出处":"关于我转生变成史莱姆这档事"},{"名称":"大太刀刚力连斩","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"关于我转生变成史莱姆这档事"}]},{"成员ID":"aab54432a0aa","姓名":"红丸","群昵称":"红丸","世界":"关于我转生变成史莱姆这档事","部":"关于我转生变成史莱姆这档事","战力":800000000,"时间点":"统军时期","处境":"红丸想用统帅军旗小样交换异界见闻。","专长":"黑炎狱","性格":"豪爽果断","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「把避难者送进魔国」这样的难题。","改命点":"在统军时期协助红丸作出与原经历不同的选择，追踪「黑炎狱」相关的后果。","开场白":"我叫红丸。你们那里的规矩听着倒新鲜，我也拿件趣事来换。","封口":"散修","红包":[{"名称":"统帅军旗小样","落点":"行囊","品阶":"黄","说明":"红丸带在身边的统帅军旗小样，留作两界相识的纪念。","出处":"关于我转生变成史莱姆这档事"},{"名称":"鬼人族焰纹护额","落点":"行囊","品阶":"紫","说明":"来自关于我转生变成史莱姆这档事的实物，红丸已示范过用法，可在旅途中取用。","出处":"关于我转生变成史莱姆这档事"},{"名称":"狼骑步兵协同军阵","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"关于我转生变成史莱姆这档事"},{"名称":"黑炎狱控域演习图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"关于我转生变成史莱姆这档事"}]},{"成员ID":"9aed9b85cde7","姓名":"迪亚波罗","群昵称":"迪亚波罗","世界":"关于我转生变成史莱姆这档事","部":"关于我转生变成史莱姆这档事","战力":12000000000,"时间点":"原初之黑入仕","处境":"迪亚波罗想用黑色执事手套交换异界见闻。","专长":"原初之黑","性格":"优雅狂热","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「把避难者送进魔国」这样的难题。","改命点":"在原初之黑入仕协助迪亚波罗作出与原经历不同的选择，追踪「原初之黑」相关的后果。","开场白":"迪亚波罗在此。先送个见面礼如何？我这里还有黑色执事手套，想换个异界故事。","封口":"散修","红包":[{"名称":"黑色执事手套","落点":"行囊","品阶":"黄","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"关于我转生变成史莱姆这档事"},{"名称":"魔王觐见礼单","落点":"行囊","品阶":"紫","说明":"迪亚波罗带在身边的魔王觐见礼单，留作两界相识的纪念。","出处":"关于我转生变成史莱姆这档事"},{"名称":"恶魔契约条款范例","落点":"行囊","品阶":"红","说明":"迪亚波罗托群友收下的恶魔契约条款范例，可作行旅之用或换取当地物资。","出处":"关于我转生变成史莱姆这档事"},{"名称":"诱惑者虚实结界演示","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"关于我转生变成史莱姆这档事"}]},{"成员ID":"986a5e4521a9","姓名":"米莉姆","群昵称":"米莉姆","世界":"关于我转生变成史莱姆这档事","部":"关于我转生变成史莱姆这档事","战力":500000000000,"时间点":"破坏暴君时期","处境":"米莉姆打算把避难者送进魔国，正在安排接应的人手。","专长":"破坏暴君","性格":"天真任性","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起把避难者送进魔国。","改命点":"在破坏暴君时期协助米莉姆作出与原经历不同的选择，追踪「破坏暴君」相关的后果。","开场白":"米莉姆在此。我这边正要把避难者送进魔国。谁有类似的经验？","封口":"散修","红包":[{"名称":"蜂蜜罐","落点":"行囊","品阶":"黄","说明":"米莉姆带在身边的蜂蜜罐，留作两界相识的纪念。","出处":"关于我转生变成史莱姆这档事"},{"名称":"龙装护手仿件","落点":"行囊","品阶":"紫","说明":"米莉姆带在身边的龙装护手仿件，留作两界相识的纪念。","出处":"关于我转生变成史莱姆这档事"},{"名称":"魔王感知捉迷藏","落点":"天赋能力","品阶":"金","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"关于我转生变成史莱姆这档事"},{"名称":"龙星扩散爆缩景","落点":"领域","品阶":"彩","说明":"在缩景中练习控制魔力扩散的半径，划出同伴可避让的安全边界。","出处":"关于我转生变成史莱姆这档事"}]},{"成员ID":"8eb72513e953","姓名":"利姆露","群昵称":"利姆露","世界":"关于我转生变成史莱姆这档事","部":"关于我转生变成史莱姆这档事","战力":200000000000,"时间点":"真魔王觉醒后","处境":"利姆露刚听说有人准备把避难者送进魔国，决定先核实细节再表态。","专长":"捕食者","性格":"随和务实","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"把避难者送进魔国的委托是真是假，谁有办法验明？","改命点":"在真魔王觉醒后协助利姆露作出与原经历不同的选择，追踪「捕食者」相关的后果。","开场白":"我叫利姆露。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"坦派斯特果酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"关于我转生变成史莱姆这档事"},{"名称":"史莱姆抱枕","落点":"行囊","品阶":"紫","说明":"利姆露托群友收下的史莱姆抱枕，可作行旅之用或换取当地物资。","出处":"关于我转生变成史莱姆这档事"},{"名称":"全回复药","落点":"行囊","品阶":"金","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"关于我转生变成史莱姆这档事"},{"名称":"魔王国魔素循环设计图","落点":"辅助职业","品阶":"彩","说明":"逐段还原城中魔素回收与再分配的线路，可据此设计小型供能设施。","出处":"关于我转生变成史莱姆这档事"}]},{"成员ID":"6c107c0ae1d0","姓名":"克莱姆","群昵称":"克莱姆","世界":"OVERLORD","部":"OVERLORD","战力":300,"时间点":"王国护卫","处境":"克莱姆打算查明边城使节失联的原因，正在安排接应的人手。","专长":"公主护卫","性格":"忠诚勤奋","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查明边城使节失联的原因。","改命点":"在王国护卫协助克莱姆作出与原经历不同的选择，追踪「公主护卫」相关的后果。","开场白":"克莱姆在此。我这边正要查明边城使节失联的原因。谁有类似的经验？","封口":"散修","红包":[{"名称":"王都巡逻地图","落点":"行囊","品阶":"白","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"OVERLORD"},{"名称":"白铠擦拭布","落点":"行囊","品阶":"黄","说明":"克莱姆托群友收下的白铠擦拭布，可作行旅之用或换取当地物资。","出处":"OVERLORD"},{"名称":"公主近卫守门式","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"OVERLORD"},{"名称":"极限突破护卫演练","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"OVERLORD"}]},{"成员ID":"88a4a070a650","姓名":"布莱恩·安格劳斯","群昵称":"布莱恩·安格劳斯","世界":"OVERLORD","部":"OVERLORD","战力":3200,"时间点":"重新握刀","处境":"布莱恩·安格劳斯收到了没有署名的旧信，信里提到了「秘剑指甲刀」。","专长":"秘剑指甲刀","性格":"孤高执着","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去查明边城使节失联的原因的信，为何带着旧识的记号？","改命点":"在重新握刀协助布莱恩·安格劳斯作出与原经历不同的选择，追踪「秘剑指甲刀」相关的后果。","开场白":"布莱恩·安格劳斯。这封信提到了「秘剑指甲刀」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"旅途麦酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"OVERLORD"},{"名称":"居合练习鞘","落点":"行囊","品阶":"黄","说明":"布莱恩·安格劳斯托群友收下的居合练习鞘，可作行旅之用或换取当地物资。","出处":"OVERLORD"},{"名称":"领域感知听铃阵","落点":"领域","品阶":"紫","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"OVERLORD"},{"名称":"秘剑指甲刀拔刀谱","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"OVERLORD"}]},{"成员ID":"b6e0215fba8e","姓名":"葛杰夫","群昵称":"葛杰夫","世界":"OVERLORD","部":"OVERLORD","战力":3200,"时间点":"王国战士长","处境":"葛杰夫打算查明边城使节失联的原因，正在安排接应的人手。","专长":"王国战士长","性格":"正直忠勇","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查明边城使节失联的原因。","改命点":"在王国战士长协助葛杰夫作出与原经历不同的选择，追踪「王国战士长」相关的后果。","开场白":"诸位可以叫我葛杰夫。我只问一句，若有人请你查明边城使节失联的原因，你会先做什么？","封口":"散修","红包":[{"名称":"战士团干粮","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"OVERLORD"},{"名称":"战士长授勋缎带","落点":"行囊","品阶":"黄","说明":"来自OVERLORD的实物，葛杰夫已示范过用法，可在旅途中取用。","出处":"OVERLORD"},{"名称":"王国骑战破围法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"OVERLORD"},{"名称":"六光连斩剑谱","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"OVERLORD"}]},{"成员ID":"5541930a2d73","姓名":"娜贝拉尔","群昵称":"娜贝拉尔","世界":"OVERLORD","部":"OVERLORD","战力":400000,"时间点":"战斗女仆时期","处境":"娜贝拉尔刚听说有人准备查明边城使节失联的原因，决定先核实细节再表态。","专长":"雷击魔法","性格":"冷淡傲慢","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查明边城使节失联的原因的委托是真是假，谁有办法验明？","改命点":"在战斗女仆时期协助娜贝拉尔作出与原经历不同的选择，追踪「雷击魔法」相关的后果。","开场白":"娜贝拉尔。先别急着说我是谁。群里有几个人听过「雷击魔法」？","封口":"散修","红包":[{"名称":"昴宿星团发带","落点":"行囊","品阶":"黄","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"OVERLORD"},{"名称":"冒险者娜贝名牌","落点":"行囊","品阶":"紫","说明":"来自OVERLORD的实物，娜贝拉尔已示范过用法，可在旅途中取用。","出处":"OVERLORD"},{"名称":"电击球施法示范","落点":"行囊","品阶":"紫","说明":"来自OVERLORD的实物，娜贝拉尔已示范过用法，可在旅途中取用。","出处":"OVERLORD"},{"名称":"双重龙雷咒式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"OVERLORD"}]},{"成员ID":"48d227158b1d","姓名":"迪米乌哥斯","群昵称":"迪米乌哥斯","世界":"OVERLORD","部":"OVERLORD","战力":90000000,"时间点":"第七层守护者","处境":"迪米乌哥斯打算查明边城使节失联的原因，正在安排接应的人手。","专长":"恶魔军师","性格":"多谋残酷","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查明边城使节失联的原因。","改命点":"在第七层守护者协助迪米乌哥斯作出与原经历不同的选择，追踪「恶魔军师」相关的后果。","开场白":"迪米乌哥斯在此。我这边正要查明边城使节失联的原因。谁有类似的经验？","封口":"散修","红包":[{"名称":"银框眼镜仿件","落点":"行囊","品阶":"黄","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"OVERLORD"},{"名称":"恶魔塑像棋子","落点":"行囊","品阶":"紫","说明":"迪米乌哥斯带在身边的恶魔塑像棋子，留作两界相识的纪念。","出处":"OVERLORD"},{"名称":"假面舞会调度表","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"OVERLORD"},{"名称":"魔将召集阵图","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"OVERLORD"}]},{"成员ID":"8d66d33ddef2","姓名":"塞巴斯","群昵称":"塞巴斯","世界":"OVERLORD","部":"OVERLORD","战力":90000000,"时间点":"管家执勤","处境":"塞巴斯刚听说有人准备查明边城使节失联的原因，决定先核实细节再表态。","专长":"大坟墓管家","性格":"绅士正直","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查明边城使节失联的原因的委托是真是假，谁有办法验明？","改命点":"在管家执勤协助塞巴斯作出与原经历不同的选择，追踪「大坟墓管家」相关的后果。","开场白":"我叫塞巴斯。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"管家燕尾领结","落点":"行囊","品阶":"黄","说明":"塞巴斯带在身边的管家燕尾领结，留作两界相识的纪念。","出处":"OVERLORD"},{"名称":"王都红茶冲泡法","落点":"功法","品阶":"紫","说明":"沸水冲泡后香气清爽，适合结束冥想后与同伴一同饮用。","出处":"OVERLORD"},{"名称":"徒手卸械礼步","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"OVERLORD"},{"名称":"龙人寸劲演武","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"OVERLORD"}]},{"成员ID":"30a488401182","姓名":"科塞特斯","群昵称":"科塞特斯","世界":"OVERLORD","部":"OVERLORD","战力":90000000,"时间点":"第五层守护者","处境":"科塞特斯想用冰河领地冰晶交换异界见闻。","专长":"斩神刀皇","性格":"尚武重义","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「查明边城使节失联的原因」这样的难题。","改命点":"在第五层守护者协助科塞特斯作出与原经历不同的选择，追踪「斩神刀皇」相关的后果。","开场白":"科塞特斯在此。先送个见面礼如何？我这里还有冰河领地冰晶，想换个异界故事。","封口":"散修","红包":[{"名称":"冰河领地冰晶","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"OVERLORD"},{"名称":"武人决斗礼典","落点":"行囊","品阶":"紫","说明":"科塞特斯带在身边的武人决斗礼典，留作两界相识的纪念。","出处":"OVERLORD"},{"名称":"四臂兵器轮转架","落点":"行囊","品阶":"红","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"OVERLORD"},{"名称":"斩神刀皇断击式","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"OVERLORD"}]},{"成员ID":"b839aa907412","姓名":"雅儿贝德","群昵称":"雅儿贝德","世界":"OVERLORD","部":"OVERLORD","战力":90000000,"时间点":"守护者总管","处境":"雅儿贝德收到了没有署名的旧信，信里提到了「守护者总管」。","专长":"守护者总管","性格":"痴情善妒","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去查明边城使节失联的原因的信，为何带着旧识的记号？","改命点":"在守护者总管协助雅儿贝德作出与原经历不同的选择，追踪「守护者总管」相关的后果。","开场白":"雅儿贝德。这封信提到了「守护者总管」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"手织公会旗纹布","落点":"行囊","品阶":"黄","说明":"来自OVERLORD的实物，雅儿贝德已示范过用法，可在旅途中取用。","出处":"OVERLORD"},{"名称":"守护者轮值册","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"OVERLORD"},{"名称":"黑铠受力分配图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"OVERLORD"},{"名称":"大坟墓全层联防沙盘","落点":"领域","品阶":"金","说明":"模拟逐层退守与封锁来路的过程，供布置多层防区时参考。","出处":"OVERLORD"}]},{"成员ID":"d1d74c792acd","姓名":"夏提雅","群昵称":"夏提雅","世界":"OVERLORD","部":"OVERLORD","战力":400000000,"时间点":"地下坟墓守护期","处境":"有人借「滴管长枪」的名头发布消息，夏提雅正追查源头。","专长":"滴管长枪","性格":"骄傲嗜血","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于查明边城使节失联的原因，第一份消息是谁传出的？","改命点":"在地下坟墓守护期协助夏提雅作出与原经历不同的选择，追踪「滴管长枪」相关的后果。","开场白":"我叫夏提雅。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"洋伞蕾丝饰带","落点":"行囊","品阶":"黄","说明":"夏提雅带在身边的洋伞蕾丝饰带，留作两界相识的纪念。","出处":"OVERLORD"},{"名称":"鲜血狂乱抑制练习珠","落点":"行囊","品阶":"紫","说明":"夏提雅带在身边的鲜血狂乱抑制练习珠，留作两界相识的纪念。","出处":"OVERLORD"},{"名称":"鲜血武装突枪式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"OVERLORD"},{"名称":"滴管长枪续战演武","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"OVERLORD"}]},{"成员ID":"25f424528196","姓名":"安兹·乌尔·恭","群昵称":"安兹·乌尔·恭","世界":"OVERLORD","部":"OVERLORD","战力":400000000,"时间点":"魔导国建国后","处境":"安兹·乌尔·恭手上有两条互相矛盾的消息，眼下只能确认一件事，需要查明边城使节失联的原因。","专长":"公会权杖","性格":"谨慎多虑","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要查明边城使节失联的原因，最坏的代价由谁承担？","改命点":"在魔导国建国后协助安兹·乌尔·恭作出与原经历不同的选择，追踪「公会权杖」相关的后果。","开场白":"诸位可以叫我安兹·乌尔·恭。我只问一句，若有人请你查明边城使节失联的原因，你会先做什么？","封口":"散修","红包":[{"名称":"魔导国纪念币","落点":"行囊","品阶":"黄","说明":"安兹·乌尔·恭带在身边的魔导国纪念币，留作两界相识的纪念。","出处":"OVERLORD"},{"名称":"符文工艺宣传册","落点":"辅助职业","品阶":"紫","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"OVERLORD"},{"名称":"不死者农垦调度图","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"OVERLORD"},{"名称":"超位魔法天地改变演示","落点":"行囊","品阶":"金","说明":"来自OVERLORD的实物，安兹·乌尔·恭已示范过用法，可在旅途中取用。","出处":"OVERLORD"}]},{"成员ID":"f0de1ff4ee97","姓名":"韦伯·维尔维特","群昵称":"韦伯·维尔维特","世界":"Fate零","部":"Fate零","战力":60,"时间点":"第四次圣杯战争初","处境":"韦伯·维尔维特刚听说有人准备切断被污染的魔力供给，决定先核实细节再表态。","专长":"征服王御主","性格":"敏感要强","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"切断被污染的魔力供给的委托是真是假，谁有办法验明？","改命点":"在第四次圣杯战争初协助韦伯·维尔维特作出与原经历不同的选择，追踪「征服王御主」相关的后果。","开场白":"韦伯·维尔维特。先别急着说我是谁。群里有几个人听过「征服王御主」？","封口":"散修","红包":[{"名称":"冬木水系图","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"Fate零"},{"名称":"取样玻璃瓶","落点":"行囊","品阶":"白","说明":"韦伯·维尔维特托群友收下的取样玻璃瓶，可作行旅之用或换取当地物资。","出处":"Fate零"},{"名称":"水脉验魔法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"Fate零"},{"名称":"顺流追索工房术","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"Fate零"}]},{"成员ID":"b22916fe001e","姓名":"爱丽丝菲尔","群昵称":"爱丽丝菲尔","世界":"Fate零","部":"Fate零","战力":300,"时间点":"爱因兹贝伦出发","处境":"爱丽丝菲尔想用雪堡银线团交换异界见闻。","专长":"银丝炼金术","性格":"温柔好奇","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「切断被污染的魔力供给」这样的难题。","改命点":"在爱因兹贝伦出发协助爱丽丝菲尔作出与原经历不同的选择，追踪「银丝炼金术」相关的后果。","开场白":"我叫爱丽丝菲尔。你们那里的规矩听着倒新鲜，我也拿件趣事来换。","封口":"散修","红包":[{"名称":"雪堡银线团","落点":"行囊","品阶":"白","说明":"爱丽丝菲尔托群友收下的雪堡银线团，可作行旅之用或换取当地物资。","出处":"Fate零"},{"名称":"银丝织鸟法","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"Fate零"},{"名称":"炼金银鹰使魔","落点":"行囊","品阶":"黄","说明":"爱丽丝菲尔带在身边的炼金银鹰使魔，留作两界相识的纪念。","出处":"Fate零"},{"名称":"银丝缝合术","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"Fate零"}]},{"成员ID":"c805cb6224d4","姓名":"远坂时臣","群昵称":"远坂时臣","世界":"Fate零","部":"Fate零","战力":300,"时间点":"远坂家布阵","处境":"远坂时臣想用宝石切磨砂交换异界见闻。","专长":"宝石魔术","性格":"优雅自负","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「切断被污染的魔力供给」这样的难题。","改命点":"在远坂家布阵协助远坂时臣作出与原经历不同的选择，追踪「宝石魔术」相关的后果。","开场白":"远坂时臣在此。先送个见面礼如何？我这里还有宝石切磨砂，想换个异界故事。","封口":"散修","红包":[{"名称":"宝石切磨砂","落点":"行囊","品阶":"白","说明":"远坂时臣托群友收下的宝石切磨砂，可作行旅之用或换取当地物资。","出处":"Fate零"},{"名称":"蓄魔石榴石","落点":"行囊","品阶":"黄","说明":"远坂时臣托群友收下的蓄魔石榴石，可作行旅之用或换取当地物资。","出处":"Fate零"},{"名称":"宝石转化术","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"Fate零"},{"名称":"多重宝石火阵","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"Fate零"}]},{"成员ID":"49a1ae874c73","姓名":"卫宫切嗣","群昵称":"卫宫切嗣","世界":"Fate零","部":"Fate零","战力":300,"时间点":"冬木潜伏","处境":"卫宫切嗣刚听说有人准备切断被污染的魔力供给，决定先核实细节再表态。","专长":"起源弹","性格":"冷峻执着","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"切断被污染的魔力供给的委托是真是假，谁有办法验明？","改命点":"在冬木潜伏协助卫宫切嗣作出与原经历不同的选择，追踪「起源弹」相关的后果。","开场白":"卫宫切嗣。先别急着说我是谁。群里有几个人听过「起源弹」？","封口":"散修","红包":[{"名称":"速食汉堡","落点":"行囊","品阶":"白","说明":"来自Fate零的实物，卫宫切嗣已示范过用法，可在旅途中取用。","出处":"Fate零"},{"名称":"暗房显影包","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"Fate零"},{"名称":"魔力遮断礼装","落点":"行囊","品阶":"黄","说明":"卫宫切嗣带在身边的魔力遮断礼装，留作两界相识的纪念。","出处":"Fate零"},{"名称":"固有时制御基础式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"Fate零"}]},{"成员ID":"0be73a5a2d0c","姓名":"言峰绮礼","群昵称":"言峰绮礼","世界":"Fate零","部":"Fate零","战力":3200,"时间点":"令咒重现","处境":"有人借「黑键」的名头发布消息，言峰绮礼正追查源头。","专长":"黑键","性格":"克制扭曲","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于切断被污染的魔力供给，第一份消息是谁传出的？","改命点":"在令咒重现协助言峰绮礼作出与原经历不同的选择，追踪「黑键」相关的后果。","开场白":"我叫言峰绮礼。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"红油麻婆豆腐","落点":"行囊","品阶":"白","说明":"言峰绮礼带在身边的红油麻婆豆腐，留作两界相识的纪念。","出处":"Fate零"},{"名称":"代行者练功绑带","落点":"行囊","品阶":"黄","说明":"来自Fate零的实物，言峰绮礼已示范过用法，可在旅途中取用。","出处":"Fate零"},{"名称":"黑键投掷术","落点":"功法","品阶":"紫","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"Fate零"},{"名称":"八极拳贴山靠","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"Fate零"}]},{"成员ID":"d974a7fa998e","姓名":"迪卢木多","群昵称":"迪卢木多","世界":"Fate零","部":"Fate零","战力":400000,"时间点":"枪兵现界","处境":"迪卢木多打算切断被污染的魔力供给，正在安排接应的人手。","专长":"破魔的红蔷薇","性格":"忠义耿直","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起切断被污染的魔力供给。","改命点":"在枪兵现界协助迪卢木多作出与原经历不同的选择，追踪「破魔的红蔷薇」相关的后果。","开场白":"迪卢木多在此。我这边正要切断被污染的魔力供给。谁有类似的经验？","封口":"散修","红包":[{"名称":"费奥纳猎哨","落点":"行囊","品阶":"白","说明":"迪卢木多托群友收下的费奥纳猎哨，可作行旅之用或换取当地物资。","出处":"Fate零"},{"名称":"双枪换手式","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"Fate零"},{"名称":"短枪藏锋术","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"Fate零"},{"名称":"红黄双枪交错杀法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"Fate零"}]},{"成员ID":"db758c80a66b","姓名":"兰斯洛特","群昵称":"兰斯洛特","世界":"Fate零","部":"Fate零","战力":5000000,"时间点":"狂战士现界","处境":"兰斯洛特打算切断被污染的魔力供给，正在安排接应的人手。","专长":"骑士不徒手亡","性格":"悔恨狂乱","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起切断被污染的魔力供给。","改命点":"在狂战士现界协助兰斯洛特作出与原经历不同的选择，追踪「骑士不徒手亡」相关的后果。","开场白":"诸位可以叫我兰斯洛特。我只问一句，若有人请你切断被污染的魔力供给，你会先做什么？","封口":"散修","红包":[{"名称":"湖畔磨剑石","落点":"行囊","品阶":"黄","说明":"兰斯洛特托群友收下的湖畔磨剑石，可作行旅之用或换取当地物资。","出处":"Fate零"},{"名称":"骑士护手链甲","落点":"行囊","品阶":"紫","说明":"兰斯洛特带在身边的骑士护手链甲，留作两界相识的纪念。","出处":"Fate零"},{"名称":"即物为剑之技","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"Fate零"},{"名称":"徒手夺械铭纹","落点":"行囊","品阶":"红","说明":"兰斯洛特带在身边的徒手夺械铭纹，留作两界相识的纪念。","出处":"Fate零"}]},{"成员ID":"357a2ff4d70d","姓名":"伊斯坎达尔","群昵称":"伊斯坎达尔","世界":"Fate零","部":"Fate零","战力":5000000,"时间点":"征服王现界","处境":"伊斯坎达尔想用折页世界地图交换异界见闻。","专长":"王之军势","性格":"豪迈豁达","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「切断被污染的魔力供给」这样的难题。","改命点":"在征服王现界协助伊斯坎达尔作出与原经历不同的选择，追踪「王之军势」相关的后果。","开场白":"我叫伊斯坎达尔。你们那里的规矩听着倒新鲜，我也拿件趣事来换。","封口":"散修","红包":[{"名称":"折页世界地图","落点":"行囊","品阶":"黄","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"Fate零"},{"名称":"马其顿共饮酒杯","落点":"行囊","品阶":"紫","说明":"来自Fate零的实物，伊斯坎达尔已示范过用法，可在旅途中取用。","出处":"Fate零"},{"名称":"牛车驭雷缰绳","落点":"行囊","品阶":"紫","说明":"伊斯坎达尔带在身边的牛车驭雷缰绳，留作两界相识的纪念。","出处":"Fate零"},{"名称":"王友骑兵楔阵","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"Fate零"}]},{"成员ID":"29395033b803","姓名":"阿尔托莉雅","群昵称":"阿尔托莉雅","世界":"Fate零","部":"Fate零","战力":5000000,"时间点":"骑士王现界","处境":"阿尔托莉雅想用不列颠烤肉派交换异界见闻。","专长":"誓约胜利之剑","性格":"耿直克己","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「切断被污染的魔力供给」这样的难题。","改命点":"在骑士王现界协助阿尔托莉雅作出与原经历不同的选择，追踪「誓约胜利之剑」相关的后果。","开场白":"阿尔托莉雅在此。先送个见面礼如何？我这里还有不列颠烤肉派，想换个异界故事。","封口":"散修","红包":[{"名称":"不列颠烤肉派","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"Fate零"},{"名称":"骑士扈从练习剑","落点":"行囊","品阶":"紫","说明":"来自Fate零的实物，阿尔托莉雅已示范过用法，可在旅途中取用。","出处":"Fate零"},{"名称":"风王结界剑鞘","落点":"行囊","品阶":"紫","说明":"循阵纹依次注入魂力，跟同伴分守阵眼，练习在转移阵地时维持阵势。","出处":"Fate零"},{"名称":"魔力放出斩","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"Fate零"}]},{"成员ID":"0d0ca66f98ef","姓名":"吉尔伽美什","群昵称":"吉尔伽美什","世界":"Fate零","部":"Fate零","战力":90000000,"时间点":"英雄王现界","处境":"吉尔伽美什收到了没有署名的旧信，信里提到了「王之财宝」。","专长":"王之财宝","性格":"高傲任性","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去切断被污染的魔力供给的信，为何带着旧识的记号？","改命点":"在英雄王现界协助吉尔伽美什作出与原经历不同的选择，追踪「王之财宝」相关的后果。","开场白":"吉尔伽美什。这封信提到了「王之财宝」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"乌鲁克陈酿","落点":"行囊","品阶":"黄","说明":"吉尔伽美什托群友收下的乌鲁克陈酿，可作行旅之用或换取当地物资。","出处":"Fate零"},{"名称":"黄金律辨宝法","落点":"辅助职业","品阶":"紫","说明":"对照乌鲁克收藏中的金工、宝石和铭文特征，学习鉴别宝物的年代与来历。","出处":"Fate零"},{"名称":"维摩那浮空宝石","落点":"行囊","品阶":"红","说明":"来自Fate零的实物，吉尔伽美什已示范过用法，可在旅途中取用。","出处":"Fate零"},{"名称":"王库无名宝剑","落点":"行囊","品阶":"金","说明":"王之财宝中的一把无名武具，可自行挥使，不附带开启王库的权能。","出处":"Fate零"}]},{"成员ID":"915d77911164","姓名":"芙宁娜","群昵称":"芙宁娜","世界":"原神","部":"原神","战力":60,"时间点":"歌剧院谢幕后","处境":"芙宁娜刚听说有人准备修补漏出魔物的地脉，决定先核实细节再表态。","专长":"歌剧演员","性格":"好强敏感","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"修补漏出魔物的地脉的委托是真是假，谁有办法验明？","改命点":"在歌剧院谢幕后协助芙宁娜作出与原经历不同的选择，追踪「歌剧演员」相关的后果。","开场白":"我叫芙宁娜。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"千灵慕斯","落点":"行囊","品阶":"白","说明":"来自原神的实物，芙宁娜已示范过用法，可在旅途中取用。","出处":"原神"},{"名称":"枫丹通心粉酱","落点":"行囊","品阶":"白","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"原神"},{"名称":"观众席试音法","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"原神"},{"名称":"《轻涟》独唱排演谱","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"原神"}]},{"成员ID":"60492cd5cff4","姓名":"香菱","群昵称":"香菱","世界":"原神","部":"原神","战力":300,"时间点":"万民堂游历","处境":"香菱想用绝云锅巴交换异界见闻。","专长":"锅巴出击","性格":"热情好奇","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「修补漏出魔物的地脉」这样的难题。","改命点":"在万民堂游历协助香菱作出与原经历不同的选择，追踪「锅巴出击」相关的后果。","开场白":"香菱在此。先送个见面礼如何？我这里还有绝云锅巴，想换个异界故事。","封口":"散修","红包":[{"名称":"绝云锅巴","落点":"行囊","品阶":"白","说明":"来自原神的实物，香菱已示范过用法，可在旅途中取用。","出处":"原神"},{"名称":"万民堂水煮鱼","落点":"行囊","品阶":"黄","说明":"香菱带在身边的万民堂水煮鱼，留作两界相识的纪念。","出处":"原神"},{"名称":"史莱姆滑炒法","落点":"辅助职业","品阶":"黄","说明":"分列备料与下锅次序，照方练习可还原当地风味。","出处":"原神"},{"名称":"旋火轮枪舞","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"原神"}]},{"成员ID":"664c13bb9ced","姓名":"安柏","群昵称":"安柏","世界":"原神","部":"原神","战力":300,"时间点":"侦察骑士任职","处境":"安柏打算修补漏出魔物的地脉，正在安排接应的人手。","专长":"侦察骑士","性格":"开朗热心","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起修补漏出魔物的地脉。","改命点":"在侦察骑士任职协助安柏作出与原经历不同的选择，追踪「侦察骑士」相关的后果。","开场白":"安柏在此。我这边正要修补漏出魔物的地脉。谁有类似的经验？","封口":"散修","红包":[{"名称":"侦察骑士烤肉排","落点":"辅助职业","品阶":"白","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"原神"},{"名称":"风之翼考场图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"原神"},{"名称":"兔兔伯爵诱饵","落点":"行囊","品阶":"黄","说明":"安柏带在身边的兔兔伯爵诱饵，留作两界相识的纪念。","出处":"原神"},{"名称":"飞行流镝术","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"原神"}]},{"成员ID":"7053022dbc40","姓名":"菲谢尔","群昵称":"菲谢尔","世界":"原神","部":"原神","战力":3200,"时间点":"冒险家协会调查","处境":"菲谢尔刚听说有人准备修补漏出魔物的地脉，决定先核实细节再表态。","专长":"夜鸦奥兹","性格":"爱幻想","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"修补漏出魔物的地脉的委托是真是假，谁有办法验明？","改命点":"在冒险家协会调查协助菲谢尔作出与原经历不同的选择，追踪「夜鸦奥兹」相关的后果。","开场白":"诸位可以叫我菲谢尔。我只问一句，若有人请你修补漏出魔物的地脉，你会先做什么？","封口":"散修","红包":[{"名称":"祝圣交响乐","落点":"行囊","品阶":"白","说明":"菲谢尔托群友收下的祝圣交响乐，可作行旅之用或换取当地物资。","出处":"原神"},{"名称":"皇女断罪词典","落点":"辅助职业","品阶":"黄","说明":"收有几组相似记号的区别，解读同源消息时可交叉比对。","出处":"原神"},{"名称":"夜鸦高空侦察法","落点":"辅助职业","品阶":"紫","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"原神"},{"名称":"幽夜华尔兹射术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"原神"}]},{"成员ID":"0dabd59105ea","姓名":"刻晴","群昵称":"刻晴","世界":"原神","部":"原神","战力":3200,"时间点":"玉衡星任职","处境":"刻晴想用绝境求生烤鱼交换异界见闻。","专长":"星斗归位","性格":"勤勉果断","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「修补漏出魔物的地脉」这样的难题。","改命点":"在玉衡星任职协助刻晴作出与原经历不同的选择，追踪「星斗归位」相关的后果。","开场白":"刻晴在此。先送个见面礼如何？我这里还有绝境求生烤鱼，想换个异界故事。","封口":"散修","红包":[{"名称":"绝境求生烤鱼","落点":"行囊","品阶":"白","说明":"刻晴带在身边的绝境求生烤鱼，留作两界相识的纪念。","出处":"原神"},{"名称":"璃月踏勘索","落点":"行囊","品阶":"黄","说明":"刻晴托群友收下的璃月踏勘索，可作行旅之用或换取当地物资。","出处":"原神"},{"名称":"雷楔定位法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"原神"},{"名称":"云来剑法","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"原神"}]},{"成员ID":"9bc30d038123","姓名":"迪卢克","群昵称":"迪卢克","世界":"原神","部":"原神","战力":32000,"时间点":"晨曦酒庄执掌","处境":"迪卢克刚听说有人准备修补漏出魔物的地脉，决定先核实细节再表态。","专长":"暗夜英雄","性格":"冷峻正直","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"修补漏出魔物的地脉的委托是真是假，谁有办法验明？","改命点":"在晨曦酒庄执掌协助迪卢克作出与原经历不同的选择，追踪「暗夜英雄」相关的后果。","开场白":"迪卢克。先别急着说我是谁。群里有几个人听过「暗夜英雄」？","封口":"散修","红包":[{"名称":"晨曦葡萄汁","落点":"行囊","品阶":"白","说明":"迪卢克托群友收下的晨曦葡萄汁，可作行旅之用或换取当地物资。","出处":"原神"},{"名称":"酒窖橡木熏片","落点":"行囊","品阶":"黄","说明":"迪卢克带在身边的酒窖橡木熏片，留作两界相识的纪念。","出处":"原神"},{"名称":"逆焰之刃三连式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"原神"},{"名称":"黎明火鸟剑技","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"原神"}]},{"成员ID":"e4c3ea6036ae","姓名":"魈","群昵称":"魈","世界":"原神","部":"原神","战力":5000000,"时间点":"荻花洲降魔","处境":"有人借「降魔大圣」的名头发布消息，魈正追查源头。","专长":"降魔大圣","性格":"孤僻守诺","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于修补漏出魔物的地脉，第一份消息是谁传出的？","改命点":"在荻花洲降魔协助魈作出与原经历不同的选择，追踪「降魔大圣」相关的后果。","开场白":"我叫魈。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"杏仁豆腐","落点":"行囊","品阶":"黄","说明":"来自原神的实物，魈已示范过用法，可在旅途中取用。","出处":"原神"},{"名称":"梧桐叶蝴蝶","落点":"行囊","品阶":"紫","说明":"魈托群友收下的梧桐叶蝴蝶，可作行旅之用或换取当地物资。","出处":"原神"},{"名称":"风轮两立突刺","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"原神"},{"名称":"靖妖傩舞枪式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"原神"}]},{"成员ID":"0ce4883da431","姓名":"雷电影","群昵称":"雷电影","世界":"原神","部":"原神","战力":400000000,"时间点":"走出一心净土后","处境":"雷电影手上有两条互相矛盾的消息，眼下只能确认一件事，需要修补漏出魔物的地脉。","专长":"梦想一心","性格":"固执认真","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要修补漏出魔物的地脉，最坏的代价由谁承担？","改命点":"在走出一心净土后协助雷电影作出与原经历不同的选择，追踪「梦想一心」相关的后果。","开场白":"雷电影在此。有人托我修补漏出魔物的地脉。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"团子牛奶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"原神"},{"名称":"鸣神御守","落点":"行囊","品阶":"紫","说明":"来自原神的实物，雷电影已示范过用法，可在旅途中取用。","出处":"原神"},{"名称":"雷电五传锻刀谱","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"原神"},{"名称":"无想之一刀残意","落点":"精神力","品阶":"金","说明":"观一线雷光凝为刀锋时的静默，练习在拔刀前摒除杂念。","出处":"原神"}]},{"成员ID":"46f4b0e6e558","姓名":"钟离","群昵称":"钟离","世界":"原神","部":"原神","战力":400000000,"时间点":"往生堂客卿","处境":"钟离刚听说有人准备修补漏出魔物的地脉，决定先核实细节再表态。","专长":"岩王帝君","性格":"沉稳博学","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"修补漏出魔物的地脉的委托是真是假，谁有办法验明？","改命点":"在往生堂客卿协助钟离作出与原经历不同的选择，追踪「岩王帝君」相关的后果。","开场白":"钟离。先别急着说我是谁。群里有几个人听过「岩王帝君」？","封口":"散修","红包":[{"名称":"文火慢炖腌笃鲜","品阶":"白","落点":"行囊","说明":"砂锅里还留着春笋的香气，趁热分食可驱散旅途寒意。","出处":"原神"},{"名称":"夜泊石辨玉法","品阶":"黄","落点":"辅助职业","说明":"对照受热时的蓝光强弱，判断矿石成色与杂质分布。","出处":"原神"},{"名称":"岩脊共鸣石","品阶":"紫","落点":"行囊","说明":"紧贴岩面时随空腔回响轻颤，可用于寻找岩层裂缝。","出处":"原神"},{"名称":"玉璋护盾符","品阶":"红","落点":"行囊","说明":"注入自己的魂力凝成短暂岩盾，挡下一击后符面碎裂。","出处":"原神"},{"名称":"千岩守阵图","品阶":"金","落点":"领域","说明":"以岩脊为界布置相互共鸣的阵脚，将冲击分摊给阵内支点。","出处":"原神"}]},{"成员ID":"e78f78d9251f","姓名":"那维莱特","群昵称":"那维莱特","世界":"原神","部":"原神","战力":800000000,"时间点":"重获古龙大权","处境":"那维莱特刚听说有人准备修补漏出魔物的地脉，决定先核实细节再表态。","专长":"水龙王","性格":"公正内敛","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"修补漏出魔物的地脉的委托是真是假，谁有办法验明？","改命点":"在重获古龙大权协助那维莱特作出与原经历不同的选择，追踪「水龙王」相关的后果。","开场白":"我叫那维莱特。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"雪山融水品鉴瓶","落点":"行囊","品阶":"黄","说明":"来自原神的实物，那维莱特已示范过用法，可在旅途中取用。","出处":"原神"},{"名称":"枫丹水品评尺","落点":"行囊","品阶":"紫","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"原神"},{"名称":"水中情绪辨识法","落点":"功法","品阶":"红","说明":"带进魂兽森林时可作辨识参考，逐项比对外形、环境和活动痕迹。","出处":"原神"},{"名称":"源水之滴凝聚术","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"原神"}]},{"成员ID":"e6d157338438","姓名":"特斯拉博士","群昵称":"特斯拉博士","世界":"崩坏三","部":"崩坏三","战力":8,"时间点":"逆熵研究期","处境":"特斯拉博士想用红框护目镜交换异界见闻。","专长":"逆熵科学家","性格":"火爆直爽","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「转移崩坏区的幸存者」这样的难题。","改命点":"在逆熵研究期协助特斯拉博士作出与原经历不同的选择，追踪「逆熵科学家」相关的后果。","开场白":"诸位可以叫我特斯拉博士。我只问一句，若有人请你转移崩坏区的幸存者，你会先做什么？","封口":"散修","红包":[{"名称":"红框护目镜","落点":"行囊","品阶":"白","说明":"特斯拉博士托群友收下的红框护目镜，可作行旅之用或换取当地物资。","出处":"崩坏三"},{"名称":"机修用电动扳手","落点":"行囊","品阶":"白","说明":"来自崩坏三的实物，特斯拉博士已示范过用法，可在旅途中取用。","出处":"崩坏三"},{"名称":"机甲关节校准仪","落点":"行囊","品阶":"黄","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"崩坏三"},{"名称":"逆熵重装机甲控制图","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"崩坏三"}]},{"成员ID":"9868127c9e3f","姓名":"无量塔姬子","群昵称":"无量塔姬子","世界":"崩坏三","部":"崩坏三","战力":5000000,"时间点":"远征作战时期","处境":"无量塔姬子收到了没有署名的旧信，信里提到了「真红骑士」。","专长":"真红骑士","性格":"洒脱可靠","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去转移崩坏区的幸存者的信，为何带着旧识的记号？","改命点":"在远征作战时期协助无量塔姬子作出与原经历不同的选择，追踪「真红骑士」相关的后果。","开场白":"无量塔姬子。这封信提到了「真红骑士」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"休伯利安庆功酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"崩坏三"},{"名称":"女武神实训负重带","落点":"行囊","品阶":"黄","说明":"无量塔姬子托群友收下的女武神实训负重带，可作行旅之用或换取当地物资。","出处":"崩坏三"},{"名称":"融核装蓄力剑式","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"崩坏三"},{"名称":"真红骑士过载斩","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"崩坏三"}]},{"成员ID":"f6f9a68eeb23","姓名":"丽塔","群昵称":"丽塔","世界":"崩坏三","部":"崩坏三","战力":400000,"时间点":"丽塔任职","处境":"有人借「镰刀女仆」的名头发布消息，丽塔正追查源头。","专长":"镰刀女仆","性格":"优雅腹黑","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于转移崩坏区的幸存者，第一份消息是谁传出的？","改命点":"在丽塔任职协助丽塔作出与原经历不同的选择，追踪「镰刀女仆」相关的后果。","开场白":"我叫丽塔。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"女仆长烤司康","落点":"行囊","品阶":"黄","说明":"丽塔带在身边的女仆长烤司康，留作两界相识的纪念。","出处":"崩坏三"},{"名称":"银器养护蜡","落点":"行囊","品阶":"紫","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"崩坏三"},{"名称":"猎袭装镰刃步法","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"崩坏三"},{"名称":"苍骑士冰蚀镰舞","落点":"行囊","品阶":"红","说明":"来自崩坏三的实物，丽塔已示范过用法，可在旅途中取用。","出处":"崩坏三"}]},{"成员ID":"637e5a645969","姓名":"德丽莎","群昵称":"德丽莎","世界":"崩坏三","部":"崩坏三","战力":400000,"时间点":"极东支部长","处境":"德丽莎手上有两条互相矛盾的消息，眼下只能确认一件事，需要转移崩坏区的幸存者。","专长":"犹大的誓约","性格":"童心未泯","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要转移崩坏区的幸存者，最坏的代价由谁承担？","改命点":"在极东支部长协助德丽莎作出与原经历不同的选择，追踪「犹大的誓约」相关的后果。","开场白":"德丽莎在此。有人托我转移崩坏区的幸存者。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"苦瓜汁","落点":"行囊","品阶":"黄","说明":"德丽莎带在身边的苦瓜汁，留作两界相识的纪念。","出处":"崩坏三"},{"名称":"吼姆漫画特刊","落点":"行囊","品阶":"紫","说明":"德丽莎带在身边的吼姆漫画特刊，留作两界相识的纪念。","出处":"崩坏三"},{"名称":"十字架展开训练架","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"崩坏三"},{"名称":"犹大光矛拘束阵","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"崩坏三"}]},{"成员ID":"9cb535d9f217","姓名":"符华","群昵称":"符华","世界":"崩坏三","部":"崩坏三","战力":5000000,"时间点":"记忆复苏后","处境":"符华打算转移崩坏区的幸存者，正在安排接应的人手。","专长":"羽渡尘","性格":"古板认真","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起转移崩坏区的幸存者。","改命点":"在记忆复苏后协助符华作出与原经历不同的选择，追踪「羽渡尘」相关的后果。","开场白":"符华在此。我这边正要转移崩坏区的幸存者。谁有类似的经验？","封口":"散修","红包":[{"名称":"太虚山春茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"崩坏三"},{"名称":"寸劲发力木桩","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"崩坏三"},{"名称":"寸劲开天拳法","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"崩坏三"},{"名称":"太虚剑气心蕴入门","落点":"精神力","品阶":"红","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"崩坏三"}]},{"成员ID":"042795198669","姓名":"幽兰黛尔","群昵称":"幽兰黛尔","世界":"崩坏三","部":"崩坏三","战力":800000000,"时间点":"天命最强女武神","处境":"幽兰黛尔刚听说有人准备转移崩坏区的幸存者，决定先核实细节再表态。","专长":"黑渊白花","性格":"自律正直","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"转移崩坏区的幸存者的委托是真是假，谁有办法验明？","改命点":"在天命最强女武神协助幽兰黛尔作出与原经历不同的选择，追踪「黑渊白花」相关的后果。","开场白":"我叫幽兰黛尔。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"晨跑配重环","落点":"行囊","品阶":"黄","说明":"幽兰黛尔托群友收下的晨跑配重环，可作行旅之用或换取当地物资。","出处":"崩坏三"},{"名称":"骑枪平衡握把","落点":"行囊","品阶":"紫","说明":"幽兰黛尔带在身边的骑枪平衡握把，留作两界相识的纪念。","出处":"崩坏三"},{"名称":"幻灵斩阵步法","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"崩坏三"},{"名称":"黑渊白花骑枪演式","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"崩坏三"}]},{"成员ID":"58afe68ae5ce","姓名":"布洛妮娅","群昵称":"布洛妮娅","世界":"崩坏三","部":"崩坏三","战力":800000000,"时间点":"理之律者时期","处境":"布洛妮娅刚听说有人准备转移崩坏区的幸存者，决定先核实细节再表态。","专长":"重装小兔","性格":"冷静毒舌","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"转移崩坏区的幸存者的委托是真是假，谁有办法验明？","改命点":"在理之律者时期协助布洛妮娅作出与原经历不同的选择，追踪「重装小兔」相关的后果。","开场白":"布洛妮娅。先别急着说我是谁。群里有几个人听过「重装小兔」？","封口":"散修","红包":[{"名称":"吼姆限定游戏卡","落点":"行囊","品阶":"黄","说明":"来自崩坏三的实物，布洛妮娅已示范过用法，可在旅途中取用。","出处":"崩坏三"},{"名称":"重装小兔拼装件","落点":"行囊","品阶":"紫","说明":"来自崩坏三的实物，布洛妮娅已示范过用法，可在旅途中取用。","出处":"崩坏三"},{"名称":"浮游炮联动模组","落点":"行囊","品阶":"红","说明":"来自崩坏三的实物，布洛妮娅已示范过用法，可在旅途中取用。","出处":"崩坏三"},{"名称":"理之构造演算式","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"崩坏三"}]},{"成员ID":"c81a362b2dfa","姓名":"雷电芽衣","群昵称":"雷电芽衣","世界":"崩坏三","部":"崩坏三","战力":3000000000,"时间点":"雷之律者时期","处境":"雷电芽衣收到了没有署名的旧信，信里提到了「雷之律者」。","专长":"雷之律者","性格":"温柔坚定","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去转移崩坏区的幸存者的信，为何带着旧识的记号？","改命点":"在雷之律者时期协助雷电芽衣作出与原经历不同的选择，追踪「雷之律者」相关的后果。","开场白":"诸位可以叫我雷电芽衣。我只问一句，若有人请你转移崩坏区的幸存者，你会先做什么？","封口":"散修","红包":[{"名称":"手作玉子烧","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"崩坏三"},{"名称":"北辰一刀流木刀","落点":"行囊","品阶":"紫","说明":"来自崩坏三的实物，雷电芽衣已示范过用法，可在旅途中取用。","出处":"崩坏三"},{"名称":"雷切拔刀式","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"崩坏三"},{"名称":"鸣神御雷太刀谱","落点":"功法","品阶":"金","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"崩坏三"}]},{"成员ID":"3f832b5f4930","姓名":"凯文·卡斯兰娜","群昵称":"凯文·卡斯兰娜","世界":"崩坏三","部":"崩坏三","战力":12000000000,"时间点":"世界蛇尊主","处境":"有人借「天火圣裁」的名头发布消息，凯文·卡斯兰娜正追查源头。","专长":"天火圣裁","性格":"孤独执着","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于转移崩坏区的幸存者，第一份消息是谁传出的？","改命点":"在世界蛇尊主协助凯文·卡斯兰娜作出与原经历不同的选择，追踪「天火圣裁」相关的后果。","开场白":"我叫凯文·卡斯兰娜。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"逐火之蛾速食面","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"崩坏三"},{"名称":"融合战士耐寒披肩","落点":"行囊","品阶":"紫","说明":"凯文·卡斯兰娜托群友收下的融合战士耐寒披肩，可作行旅之用或换取当地物资。","出处":"崩坏三"},{"名称":"天火大剑挥斩式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"崩坏三"},{"名称":"劫灭余焰结晶","落点":"行囊","品阶":"金","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"崩坏三"}]},{"成员ID":"53087734b01b","姓名":"琪亚娜","群昵称":"琪亚娜","世界":"崩坏三","部":"崩坏三","战力":200000000000,"时间点":"终焉律者时期","处境":"琪亚娜手上有两条互相矛盾的消息，眼下只能确认一件事，需要转移崩坏区的幸存者。","专长":"终焉之律者","性格":"乐观勇敢","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要转移崩坏区的幸存者，最坏的代价由谁承担？","改命点":"在终焉律者时期协助琪亚娜作出与原经历不同的选择，追踪「终焉之律者」相关的后果。","开场白":"琪亚娜在此。有人托我转移崩坏区的幸存者。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"月球基地泡面","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"崩坏三"},{"名称":"月面棒球","落点":"行囊","品阶":"紫","说明":"在队友间变速抛接，用来练习预判弧线和接住高速暗器的手感。","出处":"崩坏三"},{"名称":"卡斯兰娜枪斗术","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"崩坏三"},{"名称":"终焉时隙留影","落点":"精神力","品阶":"彩","说明":"逐帧追踪终焉时隙里错位的动作，练习在感知迟滞中保持判断。","出处":"崩坏三"}]},{"成员ID":"488148cd3fe0","姓名":"佩拉","群昵称":"佩拉","世界":"崩坏星穹铁道","部":"崩坏星穹铁道","战力":3200,"时间点":"铁卫情报官","处境":"佩拉打算定位被星核扰乱的航标，正在安排接应的人手。","专长":"铁卫情报官","性格":"细心认真","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起定位被星核扰乱的航标。","改命点":"在铁卫情报官协助佩拉作出与原经历不同的选择，追踪「铁卫情报官」相关的后果。","开场白":"佩拉在此。我这边正要定位被星核扰乱的航标。谁有类似的经验？","封口":"散修","红包":[{"名称":"雪原笔记本","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"崩坏星穹铁道"},{"名称":"朗道乐队鼓谱","落点":"辅助职业","品阶":"黄","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"崩坏星穹铁道"},{"名称":"铁卫情报速记法","落点":"辅助职业","品阶":"紫","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"崩坏星穹铁道"},{"名称":"区域压制标绘镜","落点":"行囊","品阶":"红","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"崩坏星穹铁道"}]},{"成员ID":"d490c1cf4260","姓名":"三月七","群昵称":"三月七","世界":"崩坏星穹铁道","部":"崩坏星穹铁道","战力":3200,"时间点":"列车开拓前期","处境":"三月七想用列车纪念拍立得交换异界见闻。","专长":"六相冰","性格":"活泼爱拍照","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「定位被星核扰乱的航标」这样的难题。","改命点":"在列车开拓前期协助三月七作出与原经历不同的选择，追踪「六相冰」相关的后果。","开场白":"我叫三月七。你们那里的规矩听着倒新鲜，我也拿件趣事来换。","封口":"散修","红包":[{"名称":"列车纪念拍立得","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"崩坏星穹铁道"},{"名称":"帕姆相框","落点":"行囊","品阶":"黄","说明":"来自崩坏星穹铁道的实物，三月七已示范过用法，可在旅途中取用。","出处":"崩坏星穹铁道"},{"名称":"六相冰花箭","落点":"行囊","品阶":"紫","说明":"三月七托群友收下的六相冰花箭，可作行旅之用或换取当地物资。","出处":"崩坏星穹铁道"},{"名称":"冰晶护盾塑形法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"崩坏星穹铁道"}]},{"成员ID":"d8f954a53808","姓名":"希儿","群昵称":"希儿","世界":"崩坏星穹铁道","部":"崩坏星穹铁道","战力":32000,"时间点":"地火巡守中","处境":"希儿打算定位被星核扰乱的航标，正在安排接应的人手。","专长":"地火镰刀","性格":"直率仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起定位被星核扰乱的航标。","改命点":"在地火巡守中协助希儿作出与原经历不同的选择，追踪「地火镰刀」相关的后果。","开场白":"希儿在此。我这边正要定位被星核扰乱的航标。谁有类似的经验？","封口":"散修","红包":[{"名称":"下层区矿灯","落点":"行囊","品阶":"白","说明":"希儿托群友收下的下层区矿灯，可作行旅之用或换取当地物资。","出处":"崩坏星穹铁道"},{"名称":"地火巡夜暗哨","落点":"行囊","品阶":"黄","说明":"希儿带在身边的地火巡夜暗哨，留作两界相识的纪念。","出处":"崩坏星穹铁道"},{"名称":"镰刃折返步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"崩坏星穹铁道"},{"名称":"蝶影连袭术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"崩坏星穹铁道"}]},{"成员ID":"dd8db05a2714","姓名":"银狼","群昵称":"银狼","世界":"崩坏星穹铁道","部":"崩坏星穹铁道","战力":5000000,"时间点":"星核猎手行动时","处境":"银狼收到了没有署名的旧信，信里提到了「以太编辑」。","专长":"以太编辑","性格":"好胜贪玩","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去定位被星核扰乱的航标的信，为何带着旧识的记号？","改命点":"在星核猎手行动时协助银狼作出与原经历不同的选择，追踪「以太编辑」相关的后果。","开场白":"银狼。这封信提到了「以太编辑」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"朋克洛德街机币","落点":"行囊","品阶":"白","说明":"来自崩坏星穹铁道的实物，银狼已示范过用法，可在旅途中取用。","出处":"崩坏星穹铁道"},{"名称":"废土联机卡带","落点":"行囊","品阶":"黄","说明":"银狼带在身边的废土联机卡带，留作两界相识的纪念。","出处":"崩坏星穹铁道"},{"名称":"像素涂鸦投影器","落点":"行囊","品阶":"紫","说明":"来自崩坏星穹铁道的实物，银狼已示范过用法，可在旅途中取用。","出处":"崩坏星穹铁道"},{"名称":"以太编辑练习方块","落点":"行囊","品阶":"红","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"崩坏星穹铁道"},{"名称":"以太编辑入门模拟课","说明":"在离线方块中调整纹路、追查能量分岔，可练习定位魂导回路的故障。","品阶":"紫","落点":"辅助职业"}]},{"成员ID":"1155c41b1fe0","姓名":"姬子","群昵称":"姬子","世界":"崩坏星穹铁道","部":"崩坏星穹铁道","战力":400000,"时间点":"星穹列车领航","处境":"有人借「轨道炮」的名头发布消息，姬子正追查源头。","专长":"轨道炮","性格":"优雅从容","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于定位被星核扰乱的航标，第一份消息是谁传出的？","改命点":"在星穹列车领航协助姬子作出与原经历不同的选择，追踪「轨道炮」相关的后果。","开场白":"诸位可以叫我姬子。我只问一句，若有人请你定位被星核扰乱的航标，你会先做什么？","封口":"散修","红包":[{"名称":"领航员手冲咖啡","落点":"行囊","品阶":"黄","说明":"来自崩坏星穹铁道的实物，姬子已示范过用法，可在旅途中取用。","出处":"崩坏星穹铁道"},{"名称":"星轨测距规","落点":"行囊","品阶":"紫","说明":"姬子托群友收下的星轨测距规，可作行旅之用或换取当地物资。","出处":"崩坏星穹铁道"},{"名称":"列车修复工具箱","落点":"行囊","品阶":"紫","说明":"来自崩坏星穹铁道的实物，姬子已示范过用法，可在旅途中取用。","出处":"崩坏星穹铁道"},{"名称":"轨道光束校准仪","落点":"行囊","品阶":"红","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"崩坏星穹铁道"}]},{"成员ID":"404d41a69a38","姓名":"卡芙卡","群昵称":"卡芙卡","世界":"崩坏星穹铁道","部":"崩坏星穹铁道","战力":5000000,"时间点":"星核猎手潜入时","处境":"卡芙卡手上有两条互相矛盾的消息，眼下只能确认一件事，需要定位被星核扰乱的航标。","专长":"言灵术","性格":"从容神秘","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要定位被星核扰乱的航标，最坏的代价由谁承担？","改命点":"在星核猎手潜入时协助卡芙卡作出与原经历不同的选择，追踪「言灵术」相关的后果。","开场白":"卡芙卡在此。有人托我定位被星核扰乱的航标。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"黑胶协奏曲","落点":"行囊","品阶":"黄","说明":"卡芙卡托群友收下的黑胶协奏曲，可作行旅之用或换取当地物资。","出处":"崩坏星穹铁道"},{"名称":"大衣暗扣线轴","落点":"行囊","品阶":"紫","说明":"卡芙卡带在身边的大衣暗扣线轴，留作两界相识的纪念。","出处":"崩坏星穹铁道"},{"名称":"丝线牵引剑舞","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"崩坏星穹铁道"},{"名称":"言灵安抚录音","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"崩坏星穹铁道"}]},{"成员ID":"79de12216a3a","姓名":"瓦尔特·杨","群昵称":"瓦尔特·杨","世界":"崩坏星穹铁道","部":"崩坏星穹铁道","战力":800000000,"时间点":"列车同行","处境":"瓦尔特·杨打算定位被星核扰乱的航标，正在安排接应的人手。","专长":"拟似黑洞","性格":"理性稳重","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起定位被星核扰乱的航标。","改命点":"在列车同行协助瓦尔特·杨作出与原经历不同的选择，追踪「拟似黑洞」相关的后果。","开场白":"瓦尔特·杨在此。我这边正要定位被星核扰乱的航标。谁有类似的经验？","封口":"散修","红包":[{"名称":"阿拉哈托原画片","落点":"行囊","品阶":"黄","说明":"来自崩坏星穹铁道的实物，瓦尔特·杨已示范过用法，可在旅途中取用。","出处":"崩坏星穹铁道"},{"名称":"机甲动画分镜册","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"崩坏星穹铁道"},{"名称":"重力手杖配重环","落点":"行囊","品阶":"红","说明":"来自崩坏星穹铁道的实物，瓦尔特·杨已示范过用法，可在旅途中取用。","出处":"崩坏星穹铁道"},{"名称":"拟似黑洞演示球","落点":"领域","品阶":"金","说明":"调节球内引力线密度，练习限制小范围内的物体移动。","出处":"崩坏星穹铁道"}]},{"成员ID":"19f069e70747","姓名":"丹恒","群昵称":"丹恒","世界":"崩坏星穹铁道","部":"崩坏星穹铁道","战力":400000000,"时间点":"饮月显现","处境":"丹恒刚听说有人准备定位被星核扰乱的航标，决定先核实细节再表态。","专长":"持明龙尊","性格":"冷静寡言","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"定位被星核扰乱的航标的委托是真是假，谁有办法验明？","改命点":"在饮月显现协助丹恒作出与原经历不同的选择，追踪「持明龙尊」相关的后果。","开场白":"我叫丹恒。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"智库星图抄页","落点":"行囊","品阶":"黄","说明":"标出了可供停驻的地点与险处，出发前须核对沿途变化。","出处":"崩坏星穹铁道"},{"名称":"击云枪缨","落点":"行囊","品阶":"紫","说明":"来自崩坏星穹铁道的实物，丹恒已示范过用法，可在旅途中取用。","出处":"崩坏星穹铁道"},{"名称":"云吟行雨术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"崩坏星穹铁道"},{"名称":"苍龙濯世枪诀","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"崩坏星穹铁道"}]},{"成员ID":"a86fd2b94972","姓名":"景元","群昵称":"景元","世界":"崩坏星穹铁道","部":"崩坏星穹铁道","战力":800000000,"时间点":"罗浮将军","处境":"景元想用仙舟棋子团雀交换异界见闻。","专长":"神君","性格":"闲适多谋","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「定位被星核扰乱的航标」这样的难题。","改命点":"在罗浮将军协助景元作出与原经历不同的选择，追踪「神君」相关的后果。","开场白":"景元在此。先送个见面礼如何？我这里还有仙舟棋子团雀，想换个异界故事。","封口":"散修","红包":[{"名称":"仙舟棋子团雀","落点":"行囊","品阶":"黄","说明":"景元带在身边的仙舟棋子团雀，留作两界相识的纪念。","出处":"崩坏星穹铁道"},{"名称":"罗浮残局棋谱","落点":"辅助职业","品阶":"紫","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"崩坏星穹铁道"},{"名称":"阵刀破阵式","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"崩坏星穹铁道"},{"名称":"云骑奇兵调度图","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"崩坏星穹铁道"}]},{"成员ID":"5a48b1ec48b3","姓名":"黄泉","群昵称":"黄泉","世界":"崩坏星穹铁道","部":"崩坏星穹铁道","战力":500000000000,"时间点":"虚无令使时期","处境":"黄泉收到了没有署名的旧信，信里提到了「虚无令使」。","专长":"虚无令使","性格":"寡言温和","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去定位被星核扰乱的航标的信，为何带着旧识的记号？","改命点":"在虚无令使时期协助黄泉作出与原经历不同的选择，追踪「虚无令使」相关的后果。","开场白":"黄泉。这封信提到了「虚无令使」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"出云桃干","落点":"行囊","品阶":"黄","说明":"来自崩坏星穹铁道的实物，黄泉已示范过用法，可在旅途中取用。","出处":"崩坏星穹铁道"},{"名称":"旅路防迷绳","落点":"行囊","品阶":"紫","说明":"黄泉托群友收下的旅路防迷绳，可作行旅之用或换取当地物资。","出处":"崩坏星穹铁道"},{"名称":"雨幕听刃法","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"崩坏星穹铁道"},{"名称":"梦归无乡一斩残痕","落点":"功法","品阶":"彩","说明":"沿残痕逆观拔刀前的寂静，凝聚心神于一斩，斩后须自行收势。","出处":"崩坏星穹铁道"}]},{"成员ID":"0c8031d843e6","姓名":"博士","群昵称":"博士","世界":"明日方舟","部":"明日方舟","战力":8,"时间点":"罗德岛失忆后","处境":"博士刚听说有人准备保护天灾信使回城，决定先核实细节再表态。","专长":"罗德岛指挥","性格":"冷静善谋","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"保护天灾信使回城的委托是真是假，谁有办法验明？","改命点":"在罗德岛失忆后协助博士作出与原经历不同的选择，追踪「罗德岛指挥」相关的后果。","开场白":"我叫博士。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"兜帽应急口粮","落点":"行囊","品阶":"白","说明":"博士带在身边的兜帽应急口粮，留作两界相识的纪念。","出处":"明日方舟"},{"名称":"罗德岛理智合剂","落点":"行囊","品阶":"白","说明":"来自明日方舟的实物，博士已示范过用法，可在旅途中取用。","出处":"明日方舟"},{"名称":"干员站位推演棋","落点":"行囊","品阶":"黄","说明":"来自明日方舟的实物，博士已示范过用法，可在旅途中取用。","出处":"明日方舟"},{"名称":"多线作战调度课","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"明日方舟"}]},{"成员ID":"de30b849a08b","姓名":"克洛丝","群昵称":"克洛丝","世界":"明日方舟","部":"明日方舟","战力":300,"时间点":"预备干员期","处境":"克洛丝刚听说有人准备保护天灾信使回城，决定先核实细节再表态。","专长":"连射弩","性格":"慵懒敏锐","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"保护天灾信使回城的委托是真是假，谁有办法验明？","改命点":"在预备干员期协助克洛丝作出与原经历不同的选择，追踪「连射弩」相关的后果。","开场白":"诸位可以叫我克洛丝。我只问一句，若有人请你保护天灾信使回城，你会先做什么？","封口":"散修","红包":[{"名称":"胡萝卜饼干","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"明日方舟"},{"名称":"预备组午睡眼罩","落点":"行囊","品阶":"黄","说明":"来自明日方舟的实物，克洛丝已示范过用法，可在旅途中取用。","出处":"明日方舟"},{"名称":"轻弩快装箭盒","落点":"行囊","品阶":"黄","说明":"克洛丝带在身边的轻弩快装箭盒，留作两界相识的纪念。","出处":"明日方舟"},{"名称":"二连射自动瞄准法","落点":"功法","品阶":"紫","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"明日方舟"}]},{"成员ID":"202f13ecbb67","姓名":"能天使","群昵称":"能天使","世界":"明日方舟","部":"明日方舟","战力":300,"时间点":"企鹅物流外勤","处境":"能天使打算保护天灾信使回城，正在安排接应的人手。","专长":"企鹅物流","性格":"开朗爱闹","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起保护天灾信使回城。","改命点":"在企鹅物流外勤协助能天使作出与原经历不同的选择，追踪「企鹅物流」相关的后果。","开场白":"能天使在此。我这边正要保护天灾信使回城。谁有类似的经验？","封口":"散修","红包":[{"名称":"企鹅物流热苹果派","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"明日方舟"},{"名称":"企鹅物流派对碟","落点":"行囊","品阶":"黄","说明":"来自明日方舟的实物，能天使已示范过用法，可在旅途中取用。","出处":"明日方舟"},{"名称":"铳械节拍训练靶","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"明日方舟"},{"名称":"过载模式连射法","落点":"功法","品阶":"紫","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"明日方舟"}]},{"成员ID":"b15586bbc84d","姓名":"德克萨斯","群昵称":"德克萨斯","世界":"明日方舟","部":"明日方舟","战力":3200,"时间点":"叙拉古归来","处境":"德克萨斯收到了没有署名的旧信，信里提到了「源石剑」。","专长":"源石剑","性格":"寡言可靠","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去保护天灾信使回城的信，为何带着旧识的记号？","改命点":"在叙拉古归来协助德克萨斯作出与原经历不同的选择，追踪「源石剑」相关的后果。","开场白":"我叫德克萨斯。消息收到了。你认得我，还是只听过我的名字？","封口":"散修","红包":[{"名称":"巧克力棒","落点":"行囊","品阶":"白","说明":"来自明日方舟的实物，德克萨斯已示范过用法，可在旅途中取用。","出处":"明日方舟"},{"名称":"企鹅物流抄近道地图","落点":"行囊","品阶":"黄","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"明日方舟"},{"名称":"双剑瞬切术","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"明日方舟"},{"名称":"剑雨眩晕式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"明日方舟"}]},{"成员ID":"7c37302ce1cb","姓名":"拉普兰德","群昵称":"拉普兰德","世界":"明日方舟","部":"明日方舟","战力":3200,"时间点":"独行时期","处境":"拉普兰德想用叙拉古千层酥交换异界见闻。","专长":"狼魂","性格":"狂放好战","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「保护天灾信使回城」这样的难题。","改命点":"在独行时期协助拉普兰德作出与原经历不同的选择，追踪「狼魂」相关的后果。","开场白":"拉普兰德在此。先送个见面礼如何？我这里还有叙拉古千层酥，想换个异界故事。","封口":"散修","红包":[{"名称":"叙拉古千层酥","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"明日方舟"},{"名称":"双刃磨刀棒","落点":"行囊","品阶":"黄","说明":"拉普兰德托群友收下的双刃磨刀棒，可作行旅之用或换取当地物资。","出处":"明日方舟"},{"名称":"双刃远袭剑路","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"明日方舟"},{"名称":"狼魂法术剑刃","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"明日方舟"}]},{"成员ID":"5c0289d12207","姓名":"陈","群昵称":"陈","世界":"明日方舟","部":"明日方舟","战力":32000,"时间点":"近卫局特别督察","处境":"陈收到了没有署名的旧信，信里提到了「赤霄剑」。","专长":"赤霄剑","性格":"严厉尽责","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去保护天灾信使回城的信，为何带着旧识的记号？","改命点":"在近卫局特别督察协助陈作出与原经历不同的选择，追踪「赤霄剑」相关的后果。","开场白":"陈。这封信提到了「赤霄剑」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"龙门肠粉","落点":"行囊","品阶":"白","说明":"来自明日方舟的实物，陈已示范过用法，可在旅途中取用。","出处":"明日方舟"},{"名称":"近卫局练功木剑","落点":"行囊","品阶":"黄","说明":"来自明日方舟的实物，陈已示范过用法，可在旅途中取用。","出处":"明日方舟"},{"名称":"赤霄拔刀式","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"明日方舟"},{"名称":"赤霄绝影剑路","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"明日方舟"}]},{"成员ID":"cb11b0b62f17","姓名":"斯卡蒂","群昵称":"斯卡蒂","世界":"明日方舟","部":"明日方舟","战力":400000,"时间点":"深海猎人时期","处境":"斯卡蒂收到了没有署名的旧信，信里提到了「深海猎人」。","专长":"深海猎人","性格":"孤僻温柔","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去保护天灾信使回城的信，为何带着旧识的记号？","改命点":"在深海猎人时期协助斯卡蒂作出与原经历不同的选择，追踪「深海猎人」相关的后果。","开场白":"我叫斯卡蒂。消息收到了。你认得我，还是只听过我的名字？","封口":"散修","红包":[{"名称":"阿戈尔贝壳坠","落点":"行囊","品阶":"黄","说明":"斯卡蒂带在身边的阿戈尔贝壳坠，留作两界相识的纪念。","出处":"明日方舟"},{"名称":"深海猎歌谱","落点":"辅助职业","品阶":"紫","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"明日方舟"},{"名称":"破浪重剑握法","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"明日方舟"},{"名称":"潮涌潮枯剑式","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"明日方舟"}]},{"成员ID":"e6250421ba6c","姓名":"凯尔希","群昵称":"凯尔希","世界":"明日方舟","部":"明日方舟","战力":400000,"时间点":"罗德岛医疗主管","处境":"凯尔希刚听说有人准备保护天灾信使回城，决定先核实细节再表态。","专长":"医疗部主管","性格":"理智严苛","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"保护天灾信使回城的委托是真是假，谁有办法验明？","改命点":"在罗德岛医疗主管协助凯尔希作出与原经历不同的选择，追踪「医疗部主管」相关的后果。","开场白":"凯尔希。先别急着说我是谁。群里有几个人听过「医疗部主管」？","封口":"散修","红包":[{"名称":"罗德岛值班茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"明日方舟"},{"名称":"源石病监测腕环","落点":"行囊","品阶":"紫","说明":"来自明日方舟的实物，凯尔希已示范过用法，可在旅途中取用。","出处":"明日方舟"},{"名称":"野战医疗分诊箱","落点":"行囊","品阶":"紫","说明":"来自明日方舟的实物，凯尔希已示范过用法，可在旅途中取用。","出处":"明日方舟"},{"名称":"Mon3tr协同演练盘","落点":"行囊","品阶":"红","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"明日方舟"}]},{"成员ID":"f4511af741f3","姓名":"塔露拉","群昵称":"塔露拉","世界":"明日方舟","部":"明日方舟","战力":400000,"时间点":"整合运动领袖","处境":"塔露拉打算保护天灾信使回城，正在安排接应的人手。","专长":"赤龙火焰","性格":"坚韧执拗","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起保护天灾信使回城。","改命点":"在整合运动领袖协助塔露拉作出与原经历不同的选择，追踪「赤龙火焰」相关的后果。","开场白":"诸位可以叫我塔露拉。我只问一句，若有人请你保护天灾信使回城，你会先做什么？","封口":"散修","红包":[{"名称":"雪原烤土豆","落点":"行囊","品阶":"黄","说明":"塔露拉托群友收下的雪原烤土豆，可作行旅之用或换取当地物资。","出处":"明日方舟"},{"名称":"感染者迁徙路线图","落点":"行囊","品阶":"紫","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"明日方舟"},{"名称":"赤龙御火剑式","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"明日方舟"},{"名称":"灼热吐息火印","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"明日方舟"}]},{"成员ID":"632f2fbe27c4","姓名":"阿米娅","群昵称":"阿米娅","世界":"明日方舟","部":"明日方舟","战力":400000,"时间点":"破局行动后","处境":"阿米娅刚听说有人准备保护天灾信使回城，决定先核实细节再表态。","专长":"情绪感知","性格":"温和坚定","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"保护天灾信使回城的委托是真是假，谁有办法验明？","改命点":"在破局行动后协助阿米娅作出与原经历不同的选择，追踪「情绪感知」相关的后果。","开场白":"我叫阿米娅。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"罗德岛琴键胸针","落点":"行囊","品阶":"黄","说明":"来自明日方舟的实物，阿米娅已示范过用法，可在旅途中取用。","出处":"明日方舟"},{"名称":"罗德岛慰问琴曲","落点":"行囊","品阶":"紫","说明":"来自明日方舟的实物，阿米娅已示范过用法，可在旅途中取用。","出处":"明日方舟"},{"名称":"情绪共鸣练习曲","落点":"辅助职业","品阶":"紫","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"明日方舟"},{"名称":"奇美拉法术投影","落点":"行囊","品阶":"红","说明":"来自明日方舟的实物，阿米娅已示范过用法，可在旅途中取用。","出处":"明日方舟"}]},{"成员ID":"9541a9f960f6","姓名":"哲","群昵称":"哲","世界":"绝区零","部":"绝区零","战力":8,"时间点":"绳匠复出后","处境":"哲刚听说有人准备校准空洞里的撤离信标，决定先核实细节再表态。","专长":"录像店店长","性格":"沉稳细致","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"校准空洞里的撤离信标的委托是真是假，谁有办法验明？","改命点":"在绳匠复出后协助哲作出与原经历不同的选择，追踪「录像店店长」相关的后果。","开场白":"哲。先别急着说我是谁。群里有几个人听过「录像店店长」？","封口":"散修","红包":[{"名称":"录像店免租券","落点":"行囊","品阶":"白","说明":"逐帧回看动作和站位，在训练场复现关键一刻，找出自己慢了哪一步。","出处":"绝区零"},{"名称":"绝版电影修复带","落点":"行囊","品阶":"白","说明":"来自绝区零的实物，哲已示范过用法，可在旅途中取用。","出处":"绝区零"},{"名称":"邦布视角导航图","落点":"行囊","品阶":"黄","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"绝区零"},{"名称":"空洞路径同步演练盘","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"绝区零"}]},{"成员ID":"9f610e54a9ce","姓名":"妮可","群昵称":"妮可","世界":"绝区零","部":"绝区零","战力":300,"时间点":"狡兔屋经营中","处境":"妮可收到了没有署名的旧信，信里提到了「狡兔屋老板」。","专长":"狡兔屋老板","性格":"爱财心软","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去校准空洞里的撤离信标的信，为何带着旧识的记号？","改命点":"在狡兔屋经营中协助妮可作出与原经历不同的选择，追踪「狡兔屋老板」相关的后果。","开场白":"妮可。这封信提到了「狡兔屋老板」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"狡兔屋折扣券","落点":"行囊","品阶":"白","说明":"妮可带在身边的狡兔屋折扣券，留作两界相识的纪念。","出处":"绝区零"},{"名称":"欠款分期算盘","落点":"行囊","品阶":"黄","说明":"妮可带在身边的欠款分期算盘，留作两界相识的纪念。","出处":"绝区零"},{"名称":"以太手提箱弹匣","落点":"行囊","品阶":"黄","说明":"来自绝区零的实物，妮可已示范过用法，可在旅途中取用。","出处":"绝区零"},{"名称":"聚能涡旋牵引器","落点":"行囊","品阶":"紫","说明":"来自绝区零的实物，妮可已示范过用法，可在旅途中取用。","出处":"绝区零"}]},{"成员ID":"e555c0d453ce","姓名":"比利·奇德","群昵称":"比利·奇德","世界":"绝区零","部":"绝区零","战力":300,"时间点":"狡兔屋外勤","处境":"比利·奇德想用星徽骑士海报交换异界见闻。","专长":"双枪","性格":"热血话痨","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「校准空洞里的撤离信标」这样的难题。","改命点":"在狡兔屋外勤协助比利·奇德作出与原经历不同的选择，追踪「双枪」相关的后果。","开场白":"我叫比利·奇德。你们那里的规矩听着倒新鲜，我也拿件趣事来换。","封口":"散修","红包":[{"名称":"星徽骑士海报","落点":"行囊","品阶":"白","说明":"比利·奇德带在身边的星徽骑士海报，留作两界相识的纪念。","出处":"绝区零"},{"名称":"智械关节润滑油","落点":"行囊","品阶":"黄","说明":"来自绝区零的实物，比利·奇德已示范过用法，可在旅途中取用。","出处":"绝区零"},{"名称":"双枪滑步射法","落点":"功法","品阶":"黄","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"绝区零"},{"名称":"星徽骑士弹幕舞","落点":"行囊","品阶":"紫","说明":"来自绝区零的实物，比利·奇德已示范过用法，可在旅途中取用。","出处":"绝区零"}]},{"成员ID":"d0b0bdecde93","姓名":"安比","群昵称":"安比","世界":"绝区零","部":"绝区零","战力":300,"时间点":"狡兔屋战斗员","处境":"安比刚听说有人准备校准空洞里的撤离信标，决定先核实细节再表态。","专长":"电击剑","性格":"冷静爱电影","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"校准空洞里的撤离信标的委托是真是假，谁有办法验明？","改命点":"在狡兔屋战斗员协助安比作出与原经历不同的选择，追踪「电击剑」相关的后果。","开场白":"安比。先别急着说我是谁。群里有几个人听过「电击剑」？","封口":"散修","红包":[{"名称":"双层芝士汉堡","落点":"行囊","品阶":"白","说明":"安比带在身边的双层芝士汉堡，留作两界相识的纪念。","出处":"绝区零"},{"名称":"战术电影选集","落点":"辅助职业","品阶":"黄","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"绝区零"},{"名称":"电击剑节拍器","落点":"行囊","品阶":"黄","说明":"安比带在身边的电击剑节拍器，留作两界相识的纪念。","出处":"绝区零"},{"名称":"落雷斩衔接法","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"绝区零"}]},{"成员ID":"f447b641d4b4","姓名":"猫又","群昵称":"猫又","世界":"绝区零","部":"绝区零","战力":3200,"时间点":"加入狡兔屋后","处境":"猫又打算校准空洞里的撤离信标，正在安排接应的人手。","专长":"双短刀","性格":"机灵顽皮","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起校准空洞里的撤离信标。","改命点":"在加入狡兔屋后协助猫又作出与原经历不同的选择，追踪「双短刀」相关的后果。","开场白":"猫又在此。我这边正要校准空洞里的撤离信标。谁有类似的经验？","封口":"散修","红包":[{"名称":"青花鱼罐头","落点":"行囊","品阶":"白","说明":"猫又托群友收下的青花鱼罐头，可作行旅之用或换取当地物资。","出处":"绝区零"},{"名称":"猫爪静音鞋垫","落点":"行囊","品阶":"黄","说明":"猫又带在身边的猫爪静音鞋垫，留作两界相识的纪念。","出处":"绝区零"},{"名称":"双刃绕背步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"绝区零"},{"名称":"猫又连环挠击式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"绝区零"}]},{"成员ID":"9eb7b4153978","姓名":"朱鸢","群昵称":"朱鸢","世界":"绝区零","部":"绝区零","战力":3200,"时间点":"治安局队长","处境":"朱鸢刚听说有人准备校准空洞里的撤离信标，决定先核实细节再表态。","专长":"刑侦特勤组","性格":"认真负责","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"校准空洞里的撤离信标的委托是真是假，谁有办法验明？","改命点":"在治安局队长协助朱鸢作出与原经历不同的选择，追踪「刑侦特勤组」相关的后果。","开场白":"诸位可以叫我朱鸢。我只问一句，若有人请你校准空洞里的撤离信标，你会先做什么？","封口":"散修","红包":[{"名称":"阳台番茄苗","落点":"行囊","品阶":"白","说明":"朱鸢托群友收下的阳台番茄苗，可作行旅之用或换取当地物资。","出处":"绝区零"},{"名称":"治安巡逻反光贴","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"绝区零"},{"名称":"霰弹快换托架","落点":"行囊","品阶":"紫","说明":"朱鸢带在身边的霰弹快换托架，留作两界相识的纪念。","出处":"绝区零"},{"名称":"以太镇暴连携射击","落点":"功法","品阶":"红","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"绝区零"}]},{"成员ID":"1a09274506b7","姓名":"简·杜","群昵称":"简·杜","世界":"绝区零","部":"绝区零","战力":3200,"时间点":"特勤卧底中","处境":"简·杜想用换装假发套交换异界见闻。","专长":"犯罪心理学","性格":"狡黠善变","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「校准空洞里的撤离信标」这样的难题。","改命点":"在特勤卧底中协助简·杜作出与原经历不同的选择，追踪「犯罪心理学」相关的后果。","开场白":"简·杜在此。先送个见面礼如何？我这里还有换装假发套，想换个异界故事。","封口":"散修","红包":[{"名称":"换装假发套","落点":"行囊","品阶":"白","说明":"简·杜托群友收下的换装假发套，可作行旅之用或换取当地物资。","出处":"绝区零"},{"名称":"微表情辨认卡","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"绝区零"},{"名称":"鼠尾钩刃配件","落点":"行囊","品阶":"紫","说明":"简·杜带在身边的鼠尾钩刃配件，留作两界相识的纪念。","出处":"绝区零"},{"名称":"萨霍夫跳斩","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"绝区零"}]},{"成员ID":"0115b95e05b9","姓名":"艾莲·乔","群昵称":"艾莲·乔","世界":"绝区零","部":"绝区零","战力":3200,"时间点":"维多利亚家政兼职","处境":"艾莲·乔收到了没有署名的旧信，信里提到了「鲨鱼剪」。","专长":"鲨鱼剪","性格":"慵懒怕麻烦","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去校准空洞里的撤离信标的信，为何带着旧识的记号？","改命点":"在维多利亚家政兼职协助艾莲·乔作出与原经历不同的选择，追踪「鲨鱼剪」相关的后果。","开场白":"艾莲·乔。这封信提到了「鲨鱼剪」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"鲨鱼棒棒糖","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"绝区零"},{"名称":"女仆午休颈枕","落点":"行囊","品阶":"黄","说明":"艾莲·乔带在身边的女仆午休颈枕，留作两界相识的纪念。","出处":"绝区零"},{"名称":"园艺剪刃研磨片","落点":"行囊","品阶":"紫","说明":"来自绝区零的实物，艾莲·乔已示范过用法，可在旅途中取用。","出处":"绝区零"},{"名称":"急冻巡游剪击","落点":"行囊","品阶":"红","说明":"艾莲·乔带在身边的急冻巡游剪击，留作两界相识的纪念。","出处":"绝区零"}]},{"成员ID":"880431557864","姓名":"冯·莱卡恩","群昵称":"冯·莱卡恩","世界":"绝区零","部":"绝区零","战力":32000,"时间点":"家政负责人","处境":"冯·莱卡恩手上有两条互相矛盾的消息，眼下只能确认一件事，需要校准空洞里的撤离信标。","专长":"机械义腿","性格":"优雅严谨","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要校准空洞里的撤离信标，最坏的代价由谁承担？","改命点":"在家政负责人协助冯·莱卡恩作出与原经历不同的选择，追踪「机械义腿」相关的后果。","开场白":"我叫冯·莱卡恩。先别急着答应。事情要是出了岔子，谁来接应？","封口":"散修","红包":[{"名称":"维多利亚茶点","落点":"行囊","品阶":"白","说明":"冯·莱卡恩带在身边的维多利亚茶点，留作两界相识的纪念。","出处":"绝区零"},{"名称":"礼服去渍刷","落点":"行囊","品阶":"黄","说明":"冯·莱卡恩托群友收下的礼服去渍刷，可作行旅之用或换取当地物资。","出处":"绝区零"},{"名称":"义腿缓冲轴承","落点":"行囊","品阶":"紫","说明":"冯·莱卡恩带在身边的义腿缓冲轴承，留作两界相识的纪念。","出处":"绝区零"},{"名称":"极寒蓄力踢法","落点":"功法","品阶":"红","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"绝区零"}]},{"成员ID":"f0e4e1d56632","姓名":"星见雅","群昵称":"星见雅","世界":"绝区零","部":"绝区零","战力":400000,"时间点":"对空六课课长","处境":"星见雅手上有两条互相矛盾的消息，眼下只能确认一件事，需要校准空洞里的撤离信标。","专长":"妖刀尾无","性格":"自律耿直","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要校准空洞里的撤离信标，最坏的代价由谁承担？","改命点":"在对空六课课长协助星见雅作出与原经历不同的选择，追踪「妖刀尾无」相关的后果。","开场白":"星见雅在此。有人托我校准空洞里的撤离信标。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"蜜瓜切盘","落点":"行囊","品阶":"黄","说明":"来自绝区零的实物，星见雅已示范过用法，可在旅途中取用。","出处":"绝区零"},{"名称":"六课晨练竹刀","落点":"行囊","品阶":"紫","说明":"星见雅带在身边的六课晨练竹刀，留作两界相识的纪念。","出处":"绝区零"},{"名称":"霜烈蓄势居合","落点":"行囊","品阶":"紫","说明":"星见雅带在身边的霜烈蓄势居合，留作两界相识的纪念。","出处":"绝区零"},{"名称":"霜月拔刀术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"绝区零"}]},{"成员ID":"5f1e482cc4f6","姓名":"凯特琳","群昵称":"凯特琳","世界":"英雄联盟","部":"英雄联盟","战力":300,"时间点":"皮城执法时","处境":"凯特琳打算找回失落的符文碎片，正在安排接应的人手。","专长":"皮城女警","性格":"理性细致","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起找回失落的符文碎片。","改命点":"在皮城执法时协助凯特琳作出与原经历不同的选择，追踪「皮城女警」相关的后果。","开场白":"凯特琳在此。我这边正要找回失落的符文碎片。谁有类似的经验？","封口":"散修","红包":[{"名称":"诱捕夹小蛋糕","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"英雄联盟"},{"名称":"侦查放大镜","落点":"辅助职业","品阶":"黄","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"英雄联盟"},{"名称":"海克斯瞄准镜","落点":"行囊","品阶":"黄","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"英雄联盟"},{"名称":"让子弹飞狙击术","落点":"功法","品阶":"紫","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"英雄联盟"}]},{"成员ID":"e2a99d473b85","姓名":"蔚","群昵称":"蔚","世界":"英雄联盟","部":"英雄联盟","战力":300,"时间点":"执法官时期","处境":"蔚打算找回失落的符文碎片，正在安排接应的人手。","专长":"海克斯拳套","性格":"冲动仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起找回失落的符文碎片。","改命点":"在执法官时期协助蔚作出与原经历不同的选择，追踪「海克斯拳套」相关的后果。","开场白":"我叫蔚。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"皮城拳馆绷带","落点":"行囊","品阶":"白","说明":"可在猎魂途中应急处理外伤，替受伤的同伴争取等到治疗系魂师赶来的时间。","出处":"英雄联盟"},{"名称":"沙袋测力计","落点":"行囊","品阶":"黄","说明":"蔚托群友收下的沙袋测力计，可作行旅之用或换取当地物资。","出处":"英雄联盟"},{"名称":"海克斯拳套避震垫","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"英雄联盟"},{"名称":"强能冲拳蓄力法","落点":"功法","品阶":"紫","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"英雄联盟"}]},{"成员ID":"4cecda864806","姓名":"金克丝","群昵称":"金克丝","世界":"英雄联盟","部":"英雄联盟","战力":300,"时间点":"祖安作乱","处境":"金克丝想用涂鸦喷漆罐交换异界见闻。","专长":"鱼骨头","性格":"疯癫任性","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「找回失落的符文碎片」这样的难题。","改命点":"在祖安作乱协助金克丝作出与原经历不同的选择，追踪「鱼骨头」相关的后果。","开场白":"诸位可以叫我金克丝。我只问一句，若有人请你找回失落的符文碎片，你会先做什么？","封口":"散修","红包":[{"名称":"涂鸦喷漆罐","落点":"行囊","品阶":"白","说明":"金克丝托群友收下的涂鸦喷漆罐，可作行旅之用或换取当地物资。","出处":"英雄联盟"},{"名称":"鱼骨头鲨嘴贴纸","落点":"行囊","品阶":"黄","说明":"来自英雄联盟的实物，金克丝已示范过用法，可在旅途中取用。","出处":"英雄联盟"},{"名称":"砰砰枪转管模型","落点":"行囊","品阶":"黄","说明":"来自英雄联盟的实物，金克丝已示范过用法，可在旅途中取用。","出处":"英雄联盟"},{"名称":"嚼火者跳跳玩具","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"英雄联盟"}]},{"成员ID":"209fee7fe15f","姓名":"亚索","群昵称":"亚索","世界":"英雄联盟","部":"英雄联盟","战力":3200,"时间点":"浪人旅途","处境":"亚索打算找回失落的符文碎片，正在安排接应的人手。","专长":"御风剑术","性格":"孤傲重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起找回失落的符文碎片。","改命点":"在浪人旅途协助亚索作出与原经历不同的选择，追踪「御风剑术」相关的后果。","开场白":"亚索在此。我这边正要找回失落的符文碎片。谁有类似的经验？","封口":"散修","红包":[{"名称":"艾欧尼亚竹笛","落点":"行囊","品阶":"白","说明":"亚索带在身边的艾欧尼亚竹笛，留作两界相识的纪念。","出处":"英雄联盟"},{"名称":"浪人酒葫芦","落点":"行囊","品阶":"黄","说明":"亚索托群友收下的浪人酒葫芦，可作行旅之用或换取当地物资。","出处":"英雄联盟"},{"名称":"斩钢闪剑路","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"英雄联盟"},{"名称":"疾风绝息斩","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"英雄联盟"}]},{"成员ID":"c7a6901e0abe","姓名":"劫","群昵称":"劫","世界":"英雄联盟","部":"英雄联盟","战力":3200,"时间点":"影流之主","处境":"劫刚听说有人准备找回失落的符文碎片，决定先核实细节再表态。","专长":"影流之主","性格":"冷酷果决","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找回失落的符文碎片的委托是真是假，谁有办法验明？","改命点":"在影流之主协助劫作出与原经历不同的选择，追踪「影流之主」相关的后果。","开场白":"我叫劫。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"影流练功面罩","落点":"行囊","品阶":"白","说明":"劫带在身边的影流练功面罩，留作两界相识的纪念。","出处":"英雄联盟"},{"名称":"无刃手里剑","落点":"行囊","品阶":"黄","说明":"劫托群友收下的无刃手里剑，可作行旅之用或换取当地物资。","出处":"英雄联盟"},{"名称":"影奥义鬼斩","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"英雄联盟"},{"名称":"分身换影术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"英雄联盟"}]},{"成员ID":"dd212b7dee22","姓名":"阿狸","群昵称":"阿狸","世界":"英雄联盟","部":"英雄联盟","战力":32000,"时间点":"寻根途中","处境":"阿狸想用瓦斯塔亚香草束交换异界见闻。","专长":"摄魂法球","性格":"好奇多情","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「找回失落的符文碎片」这样的难题。","改命点":"在寻根途中协助阿狸作出与原经历不同的选择，追踪「摄魂法球」相关的后果。","开场白":"阿狸在此。先送个见面礼如何？我这里还有瓦斯塔亚香草束，想换个异界故事。","封口":"散修","红包":[{"名称":"瓦斯塔亚香草束","落点":"行囊","品阶":"白","说明":"来自英雄联盟的实物，阿狸已示范过用法，可在旅途中取用。","出处":"英雄联盟"},{"名称":"忆石碎屑","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"英雄联盟"},{"名称":"妖异狐火灯","落点":"行囊","品阶":"紫","说明":"阿狸托群友收下的妖异狐火灯，可作行旅之用或换取当地物资。","出处":"英雄联盟"},{"名称":"欺诈宝珠回旋术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"英雄联盟"}]},{"成员ID":"0ea28ab3b36c","姓名":"瑞兹","群昵称":"瑞兹","世界":"英雄联盟","部":"英雄联盟","战力":90000000,"时间点":"封存世界符文","处境":"瑞兹手上有两条互相矛盾的消息，眼下只能确认一件事，需要找回失落的符文碎片。","专长":"世界符文","性格":"谨慎执着","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要找回失落的符文碎片，最坏的代价由谁承担？","改命点":"在封存世界符文协助瑞兹作出与原经历不同的选择，追踪「世界符文」相关的后果。","开场白":"瑞兹在此。有人托我找回失落的符文碎片。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"流浪法师行囊","落点":"行囊","品阶":"黄","说明":"瑞兹带在身边的流浪法师行囊，留作两界相识的纪念。","出处":"英雄联盟"},{"名称":"古符文识读卷","落点":"辅助职业","品阶":"紫","说明":"收有几组相似记号的区别，解读同源消息时可交叉比对。","出处":"英雄联盟"},{"名称":"法术涌动印记","落点":"行囊","品阶":"红","说明":"以自身力量触发铭纹，效力耗尽后只余载体。","出处":"英雄联盟"},{"名称":"曲境折跃阵图","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"英雄联盟"}]},{"成员ID":"f619672fc9c0","姓名":"阿兹尔","群昵称":"阿兹尔","世界":"英雄联盟","部":"英雄联盟","战力":400000000,"时间点":"飞升复归","处境":"阿兹尔刚听说有人准备找回失落的符文碎片，决定先核实细节再表态。","专长":"恕瑞玛皇帝","性格":"雄心勃勃","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"找回失落的符文碎片的委托是真是假，谁有办法验明？","改命点":"在飞升复归协助阿兹尔作出与原经历不同的选择，追踪「恕瑞玛皇帝」相关的后果。","开场白":"我叫阿兹尔。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"恕瑞玛日轮金币","落点":"行囊","品阶":"黄","说明":"来自英雄联盟的实物，阿兹尔已示范过用法，可在旅途中取用。","出处":"英雄联盟"},{"名称":"太阳圆盘浮雕","落点":"行囊","品阶":"紫","说明":"阿兹尔带在身边的太阳圆盘浮雕，留作两界相识的纪念。","出处":"英雄联盟"},{"名称":"沙兵塑形砂","落点":"行囊","品阶":"红","说明":"阿兹尔托群友收下的沙兵塑形砂，可作行旅之用或换取当地物资。","出处":"英雄联盟"},{"名称":"皇帝禁军列阵术","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"英雄联盟"}]},{"成员ID":"f9f41150854a","姓名":"亚托克斯","群昵称":"亚托克斯","世界":"英雄联盟","部":"英雄联盟","战力":800000000,"时间点":"暗裔复苏","处境":"亚托克斯想用古战场残旗交换异界见闻。","专长":"暗裔巨剑","性格":"狂怒绝望","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「找回失落的符文碎片」这样的难题。","改命点":"在暗裔复苏协助亚托克斯作出与原经历不同的选择，追踪「暗裔巨剑」相关的后果。","开场白":"亚托克斯在此。先送个见面礼如何？我这里还有古战场残旗，想换个异界故事。","封口":"散修","红包":[{"名称":"古战场残旗","落点":"行囊","品阶":"黄","说明":"亚托克斯托群友收下的古战场残旗，可作行旅之用或换取当地物资。","出处":"英雄联盟"},{"名称":"暗裔剑痕拓片","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"英雄联盟"},{"名称":"赐死剑气起手式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"英雄联盟"},{"名称":"暗裔利刃三段斩","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"英雄联盟"}]},{"成员ID":"ba7ae1bfafd6","姓名":"奥瑞利安·索尔","群昵称":"奥瑞利安·索尔","世界":"英雄联盟","部":"英雄联盟","战力":10000000000000,"时间点":"铸星龙王全盛","处境":"奥瑞利安·索尔收到了没有署名的旧信，信里提到了「铸星龙王」。","专长":"铸星龙王","性格":"傲慢风趣","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去找回失落的符文碎片的信，为何带着旧识的记号？","改命点":"在铸星龙王全盛协助奥瑞利安·索尔作出与原经历不同的选择，追踪「铸星龙王」相关的后果。","开场白":"诸位可以叫我奥瑞利安·索尔。我只问一句，若有人请你找回失落的符文碎片，你会先做什么？","封口":"散修","红包":[{"名称":"星尘一撮","落点":"行囊","品阶":"黄","说明":"来自英雄联盟的实物，奥瑞利安·索尔已示范过用法，可在旅途中取用。","出处":"英雄联盟"},{"名称":"初生星云琉璃珠","落点":"行囊","品阶":"紫","说明":"来自英雄联盟的实物，奥瑞利安·索尔已示范过用法，可在旅途中取用。","出处":"英雄联盟"},{"名称":"星轨环流模型","落点":"行囊","品阶":"金","说明":"奥瑞利安·索尔带在身边的星轨环流模型，留作两界相识的纪念。","出处":"英雄联盟"},{"名称":"恒星点火余辉","落点":"领域","品阶":"彩","说明":"余辉重现恒星点燃前的引力平衡，供修炼者以微光推演聚能与散热。","出处":"英雄联盟"}]},{"成员ID":"e7b36188d395","姓名":"孙膑","群昵称":"孙膑","世界":"王者荣耀","部":"王者荣耀","战力":3200,"时间点":"稷下修习","处境":"有人借「时之波动」的名头发布消息，孙膑正追查源头。","专长":"时之波动","性格":"温顺腼腆","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于护送商队穿过长城关口，第一份消息是谁传出的？","改命点":"在稷下修习协助孙膑作出与原经历不同的选择，追踪「时之波动」相关的后果。","开场白":"我叫孙膑。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"稷下计时沙漏","落点":"行囊","品阶":"白","说明":"孙膑带在身边的稷下计时沙漏，留作两界相识的纪念。","出处":"王者荣耀"},{"名称":"机关翼轻羽","落点":"行囊","品阶":"黄","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"王者荣耀"},{"名称":"时之波动节拍轮","落点":"行囊","品阶":"紫","说明":"来自王者荣耀的实物，孙膑已示范过用法，可在旅途中取用。","出处":"王者荣耀"},{"名称":"时光流逝机关阵","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"王者荣耀"}]},{"成员ID":"dfa76ecd3da0","姓名":"百里守约","群昵称":"百里守约","世界":"王者荣耀","部":"王者荣耀","战力":3200,"时间点":"长城守卫军狙击","处境":"百里守约刚听说有人准备护送商队穿过长城关口，决定先核实细节再表态。","专长":"狂风之息","性格":"沉稳细心","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送商队穿过长城关口的委托是真是假，谁有办法验明？","改命点":"在长城守卫军狙击协助百里守约作出与原经历不同的选择，追踪「狂风之息」相关的后果。","开场白":"百里守约。先别急着说我是谁。群里有几个人听过「狂风之息」？","封口":"散修","红包":[{"名称":"长城炖肉干","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"王者荣耀"},{"名称":"守夜伪装布","落点":"行囊","品阶":"黄","说明":"百里守约托群友收下的守夜伪装布，可作行旅之用或换取当地物资。","出处":"王者荣耀"},{"名称":"静谧之眼哨器","落点":"行囊","品阶":"紫","说明":"百里守约带在身边的静谧之眼哨器，留作两界相识的纪念。","出处":"王者荣耀"},{"名称":"狂风之息瞄准法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"王者荣耀"}]},{"成员ID":"17e1a2c21225","姓名":"孙尚香","群昵称":"孙尚香","世界":"王者荣耀","部":"王者荣耀","战力":3200,"时间点":"江东游历","处境":"孙尚香打算护送商队穿过长城关口，正在安排接应的人手。","专长":"翻滚突袭","性格":"骄傲直爽","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送商队穿过长城关口。","改命点":"在江东游历协助孙尚香作出与原经历不同的选择，追踪「翻滚突袭」相关的后果。","开场白":"孙尚香在此。我这边正要护送商队穿过长城关口。谁有类似的经验？","封口":"散修","红包":[{"名称":"江东郡主发带","落点":"行囊","品阶":"白","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"王者荣耀"},{"名称":"弩炮瞄准环","落点":"行囊","品阶":"黄","说明":"孙尚香托群友收下的弩炮瞄准环，可作行旅之用或换取当地物资。","出处":"王者荣耀"},{"名称":"翻滚突袭身法","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"王者荣耀"},{"名称":"究极弩炮校射法","落点":"功法","品阶":"红","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"王者荣耀"}]},{"成员ID":"8c4b4a379edb","姓名":"花木兰","群昵称":"花木兰","世界":"王者荣耀","部":"王者荣耀","战力":3200,"时间点":"长城守卫军队长","处境":"花木兰刚听说有人准备护送商队穿过长城关口，决定先核实细节再表态。","专长":"轻重双剑","性格":"坚韧果敢","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送商队穿过长城关口的委托是真是假，谁有办法验明？","改命点":"在长城守卫军队长协助花木兰作出与原经历不同的选择，追踪「轻重双剑」相关的后果。","开场白":"我叫花木兰。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"长城巡防腰牌","落点":"行囊","品阶":"白","说明":"花木兰带在身边的长城巡防腰牌，留作两界相识的纪念。","出处":"王者荣耀"},{"名称":"双剑绞缠带","落点":"行囊","品阶":"黄","说明":"花木兰托群友收下的双剑绞缠带，可作行旅之用或换取当地物资。","出处":"王者荣耀"},{"名称":"轻剑沉默连式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"王者荣耀"},{"名称":"轻重剑切换战法","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"王者荣耀"}]},{"成员ID":"f53b8aeed17a","姓名":"伽罗","群昵称":"伽罗","世界":"王者荣耀","部":"王者荣耀","战力":32000,"时间点":"千窟城遗民","处境":"伽罗刚听说有人准备护送商队穿过长城关口，决定先核实细节再表态。","专长":"渡灵之箭","性格":"沉静坚韧","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送商队穿过长城关口的委托是真是假，谁有办法验明？","改命点":"在千窟城遗民协助伽罗作出与原经历不同的选择，追踪「渡灵之箭」相关的后果。","开场白":"伽罗。先别急着说我是谁。群里有几个人听过「渡灵之箭」？","封口":"散修","红包":[{"名称":"千窟城经卷残页","落点":"行囊","品阶":"白","说明":"来自王者荣耀的实物，伽罗已示范过用法，可在旅途中取用。","出处":"王者荣耀"},{"名称":"抄经鎏金墨","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"王者荣耀"},{"名称":"渡灵长弓弦","落点":"行囊","品阶":"紫","说明":"伽罗托群友收下的渡灵长弓弦，可作行旅之用或换取当地物资。","出处":"王者荣耀"},{"名称":"纯净之域箭阵","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"王者荣耀"}]},{"成员ID":"52aecfd6fe38","姓名":"李白","群昵称":"李白","世界":"王者荣耀","部":"王者荣耀","战力":32000,"时间点":"长安行侠","处境":"李白收到了没有署名的旧信，信里提到了「青莲剑歌」。","专长":"青莲剑歌","性格":"洒脱不羁","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去护送商队穿过长城关口的信，为何带着旧识的记号？","改命点":"在长安行侠协助李白作出与原经历不同的选择，追踪「青莲剑歌」相关的后果。","开场白":"李白。这封信提到了「青莲剑歌」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"长安美酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"王者荣耀"},{"名称":"青莲题诗扇","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"王者荣耀"},{"名称":"将进酒踏步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"王者荣耀"},{"名称":"青莲剑歌","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"王者荣耀"}]},{"成员ID":"aa1c70d056ce","姓名":"铠","群昵称":"铠","世界":"王者荣耀","部":"王者荣耀","战力":32000,"时间点":"魔铠觉醒","处境":"铠刚听说有人准备护送商队穿过长城关口，决定先核实细节再表态。","专长":"不灭魔躯","性格":"沉默克制","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送商队穿过长城关口的委托是真是假，谁有办法验明？","改命点":"在魔铠觉醒协助铠作出与原经历不同的选择，追踪「不灭魔躯」相关的后果。","开场白":"诸位可以叫我铠。我只问一句，若有人请你护送商队穿过长城关口，你会先做什么？","封口":"散修","红包":[{"名称":"守卫军加餐肉排","落点":"行囊","品阶":"白","说明":"来自王者荣耀的实物，铠已示范过用法，可在旅途中取用。","出处":"王者荣耀"},{"名称":"回旋刀锋练习刃","落点":"行囊","品阶":"黄","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"王者荣耀"},{"名称":"极刃风暴突斩","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"王者荣耀"},{"名称":"不灭魔躯护甲残光","落点":"行囊","品阶":"红","说明":"铠托群友收下的不灭魔躯护甲残光，可作行旅之用或换取当地物资。","出处":"王者荣耀"}]},{"成员ID":"32275b860373","姓名":"镜","群昵称":"镜","世界":"王者荣耀","部":"王者荣耀","战力":400000,"时间点":"玄雍历练","处境":"镜刚听说有人准备护送商队穿过长城关口，决定先核实细节再表态。","专长":"见影","性格":"冷峻自律","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送商队穿过长城关口的委托是真是假，谁有办法验明？","改命点":"在玄雍历练协助镜作出与原经历不同的选择，追踪「见影」相关的后果。","开场白":"镜。先别急着说我是谁。群里有几个人听过「见影」？","封口":"散修","红包":[{"名称":"玄雍双面铜镜","落点":"行囊","品阶":"黄","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"王者荣耀"},{"名称":"碎镜折光片","落点":"行囊","品阶":"紫","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"王者荣耀"},{"名称":"见影换位步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"王者荣耀"},{"名称":"见影镜阵连斩","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"王者荣耀"}]},{"成员ID":"e08956affede","姓名":"司空震","群昵称":"司空震","世界":"王者荣耀","部":"王者荣耀","战力":90000000,"时间点":"长安执政","处境":"司空震打算护送商队穿过长城关口，正在安排接应的人手。","专长":"雷霆之王","性格":"威严果决","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送商队穿过长城关口。","改命点":"在长安执政协助司空震作出与原经历不同的选择，追踪「雷霆之王」相关的后果。","开场白":"司空震在此。我这边正要护送商队穿过长城关口。谁有类似的经验？","封口":"散修","红包":[{"名称":"长安坊市沙盘","落点":"行囊","品阶":"黄","说明":"司空震带在身边的长安坊市沙盘，留作两界相识的纪念。","出处":"王者荣耀"},{"名称":"风雷拳护腕","落点":"行囊","品阶":"紫","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"王者荣耀"},{"名称":"狂雷击掌法","落点":"功法","品阶":"红","说明":"先以腰胯带动肩臂，再把魂力送到掌指，练习近身时用短劲破坏对方重心。","出处":"王者荣耀"},{"名称":"雷霆万钧引电阵","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"王者荣耀"}]},{"成员ID":"85d634f15591","姓名":"女娲","群昵称":"女娲","世界":"王者荣耀","部":"王者荣耀","战力":12000000000,"时间点":"创世时期","处境":"女娲刚听说有人准备护送商队穿过长城关口，决定先核实细节再表态。","专长":"指令毁灭","性格":"冷静自负","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送商队穿过长城关口的委托是真是假，谁有办法验明？","改命点":"在创世时期协助女娲作出与原经历不同的选择，追踪「指令毁灭」相关的后果。","开场白":"我叫女娲。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"方舟刻度石","落点":"行囊","品阶":"黄","说明":"女娲托群友收下的方舟刻度石，可作行旅之用或换取当地物资。","出处":"王者荣耀"},{"名称":"造物方块","落点":"行囊","品阶":"紫","说明":"来自王者荣耀的实物，女娲已示范过用法，可在旅途中取用。","出处":"王者荣耀"},{"名称":"矩阵空间拼图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"王者荣耀"},{"名称":"迁跃指令坐标盘","落点":"辅助职业","品阶":"金","说明":"校对两地的方位、距离与误差，避免短程移动时偏出落点。","出处":"王者荣耀"}]},{"成员ID":"6e6278ece266","姓名":"玛琳","群昵称":"玛琳","世界":"最终幻想七","部":"最终幻想七","战力":8,"时间点":"第七天堂生活","处境":"玛琳想用第七天堂纸杯垫交换异界见闻。","专长":"第七天堂","性格":"乖巧懂事","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「阻止魔晄泄漏」这样的难题。","改命点":"在第七天堂生活协助玛琳作出与原经历不同的选择，追踪「第七天堂」相关的后果。","开场白":"玛琳在此。先送个见面礼如何？我这里还有第七天堂纸杯垫，想换个异界故事。","封口":"散修","红包":[{"名称":"第七天堂纸杯垫","落点":"行囊","品阶":"白","说明":"来自最终幻想七的实物，玛琳已示范过用法，可在旅途中取用。","出处":"最终幻想七"},{"名称":"手折小黄花","落点":"行囊","品阶":"白","说明":"玛琳托群友收下的手折小黄花，可作行旅之用或换取当地物资。","出处":"最终幻想七"},{"名称":"爸爸的蜡笔画像","落点":"行囊","品阶":"黄","说明":"来自最终幻想七的实物，玛琳已示范过用法，可在旅途中取用。","出处":"最终幻想七"},{"名称":"贫民窟认路画册","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"最终幻想七"}]},{"成员ID":"b12afb0e97b2","姓名":"杰西","群昵称":"杰西","世界":"最终幻想七","部":"最终幻想七","战力":60,"时间点":"雪崩行动前","处境":"杰西想用中层圆盘披萨配方交换异界见闻。","专长":"爆破专家","性格":"活泼大胆","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「阻止魔晄泄漏」这样的难题。","改命点":"在雪崩行动前协助杰西作出与原经历不同的选择，追踪「爆破专家」相关的后果。","开场白":"杰西在此。先送个见面礼如何？我这里还有中层圆盘披萨配方，想换个异界故事。","封口":"散修","红包":[{"名称":"中层圆盘披萨配方","落点":"行囊","品阶":"白","说明":"按记录的药性辨别可替代的本地材料，先小量试配，核对火候与成色。","出处":"最终幻想七"},{"名称":"舞台烟雾罐","落点":"行囊","品阶":"白","说明":"杰西托群友收下的舞台烟雾罐，可作行旅之用或换取当地物资。","出处":"最终幻想七"},{"名称":"魔晄炉检修灯","落点":"行囊","品阶":"黄","说明":"杰西带在身边的魔晄炉检修灯，留作两界相识的纪念。","出处":"最终幻想七"},{"名称":"雪崩特制照明弹","落点":"行囊","品阶":"紫","说明":"夜间行路时可照清脚边的陷阱和足迹，接近魂兽巢穴前须收光。","出处":"最终幻想七"}]},{"成员ID":"a23dc697d826","姓名":"巴雷特","群昵称":"巴雷特","世界":"最终幻想七","部":"最终幻想七","战力":300,"时间点":"雪崩领队","处境":"巴雷特打算阻止魔晄泄漏，正在安排接应的人手。","专长":"机枪义肢","性格":"暴躁重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起阻止魔晄泄漏。","改命点":"在雪崩领队协助巴雷特作出与原经历不同的选择，追踪「机枪义肢」相关的后果。","开场白":"我叫巴雷特。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"星球守护传单","落点":"行囊","品阶":"白","说明":"巴雷特带在身边的星球守护传单，留作两界相识的纪念。","出处":"最终幻想七"},{"名称":"枪臂养护扳手","落点":"行囊","品阶":"黄","说明":"巴雷特带在身边的枪臂养护扳手，留作两界相识的纪念。","出处":"最终幻想七"},{"名称":"雪崩掩护队形","落点":"辅助职业","品阶":"黄","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"最终幻想七"},{"名称":"怒气爆射战法","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"最终幻想七"}]},{"成员ID":"21dbc3d783b1","姓名":"尤菲","群昵称":"尤菲","世界":"最终幻想七","部":"最终幻想七","战力":3200,"时间点":"五台出行","处境":"尤菲手上有两条互相矛盾的消息，眼下只能确认一件事，需要阻止魔晄泄漏。","专长":"巨大手里剑","性格":"好动贪玩","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要阻止魔晄泄漏，最坏的代价由谁承担？","改命点":"在五台出行协助尤菲作出与原经历不同的选择，追踪「巨大手里剑」相关的后果。","开场白":"诸位可以叫我尤菲。我只问一句，若有人请你阻止魔晄泄漏，你会先做什么？","封口":"散修","红包":[{"名称":"五台豆子点心","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"最终幻想七"},{"名称":"魔晶石分色袋","落点":"行囊","品阶":"黄","说明":"尤菲带在身边的魔晶石分色袋，留作两界相识的纪念。","出处":"最终幻想七"},{"名称":"手里剑回旋术","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"最终幻想七"},{"名称":"忍术属性变化诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"最终幻想七"}]},{"成员ID":"153b13c56d8d","姓名":"赤红十三","群昵称":"赤红十三","世界":"最终幻想七","部":"最终幻想七","战力":3200,"时间点":"星陨峡谷归来","处境":"赤红十三手上有两条互相矛盾的消息，眼下只能确认一件事，需要阻止魔晄泄漏。","专长":"星陨峡谷","性格":"谨慎聪慧","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要阻止魔晄泄漏，最坏的代价由谁承担？","改命点":"在星陨峡谷归来协助赤红十三作出与原经历不同的选择，追踪「星陨峡谷」相关的后果。","开场白":"赤红十三在此。有人托我阻止魔晄泄漏。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"星陨峡谷红石","落点":"行囊","品阶":"白","说明":"赤红十三带在身边的星陨峡谷红石，留作两界相识的纪念。","出处":"最终幻想七"},{"名称":"篝火星座图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"最终幻想七"},{"名称":"兽爪反击步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"最终幻想七"},{"名称":"星尘射线阵","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"最终幻想七"}]},{"成员ID":"086a807624f3","姓名":"蒂法","群昵称":"蒂法","世界":"最终幻想七","部":"最终幻想七","战力":3200,"时间点":"第七天堂经营","处境":"蒂法收到了没有署名的旧信，信里提到了「格斗拳套」。","专长":"格斗拳套","性格":"温柔坚强","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去阻止魔晄泄漏的信，为何带着旧识的记号？","改命点":"在第七天堂经营协助蒂法作出与原经历不同的选择，追踪「格斗拳套」相关的后果。","开场白":"我叫蒂法。消息收到了。你认得我，还是只听过我的名字？","封口":"散修","红包":[{"名称":"第七天堂招牌鸡尾酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"最终幻想七"},{"名称":"拳套缠手带","落点":"行囊","品阶":"黄","说明":"蒂法托群友收下的拳套缠手带，可作行旅之用或换取当地物资。","出处":"最终幻想七"},{"名称":"水面蹴腿法","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"最终幻想七"},{"名称":"秘技解放连击","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"最终幻想七"}]},{"成员ID":"c7dcdef42c23","姓名":"爱丽丝","群昵称":"爱丽丝","世界":"最终幻想七","部":"最终幻想七","战力":3200,"时间点":"贫民窟卖花","处境":"爱丽丝想用教堂黄花交换异界见闻。","专长":"古代种","性格":"明朗坚韧","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「阻止魔晄泄漏」这样的难题。","改命点":"在贫民窟卖花协助爱丽丝作出与原经历不同的选择，追踪「古代种」相关的后果。","开场白":"爱丽丝在此。先送个见面礼如何？我这里还有教堂黄花，想换个异界故事。","封口":"散修","红包":[{"名称":"教堂黄花","落点":"行囊","品阶":"白","说明":"来自最终幻想七的实物，爱丽丝已示范过用法，可在旅途中取用。","出处":"最终幻想七"},{"名称":"花篮编织法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"最终幻想七"},{"名称":"花语疗愈杖饰","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"最终幻想七"},{"名称":"圣魔法阵花笼","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"最终幻想七"}]},{"成员ID":"d85f6662a1ea","姓名":"扎克斯","群昵称":"扎克斯","世界":"最终幻想七","部":"最终幻想七","战力":400000,"时间点":"神罗一级战士","处境":"扎克斯打算阻止魔晄泄漏，正在安排接应的人手。","专长":"神罗特种兵","性格":"乐观仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起阻止魔晄泄漏。","改命点":"在神罗一级战士协助扎克斯作出与原经历不同的选择，追踪「神罗特种兵」相关的后果。","开场白":"扎克斯在此。我这边正要阻止魔晄泄漏。谁有类似的经验？","封口":"散修","红包":[{"名称":"贡加加家乡菇","落点":"行囊","品阶":"黄","说明":"扎克斯带在身边的贡加加家乡菇，留作两界相识的纪念。","出处":"最终幻想七"},{"名称":"神罗深蹲训练表","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"最终幻想七"},{"名称":"突击剑旋风斩","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"最终幻想七"},{"名称":"特种兵连续斩法","落点":"功法","品阶":"红","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"最终幻想七"}]},{"成员ID":"4a2740d97868","姓名":"克劳德","群昵称":"克劳德","世界":"最终幻想七","部":"最终幻想七","战力":32000,"时间点":"米德加佣兵","处境":"克劳德刚听说有人准备阻止魔晄泄漏，决定先核实细节再表态。","专长":"破坏剑","性格":"外冷内热","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"阻止魔晄泄漏的委托是真是假，谁有办法验明？","改命点":"在米德加佣兵协助克劳德作出与原经历不同的选择，追踪「破坏剑」相关的后果。","开场白":"我叫克劳德。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"第七街区佣兵名片","落点":"行囊","品阶":"黄","说明":"克劳德托群友收下的第七街区佣兵名片，可作行旅之用或换取当地物资。","出处":"最终幻想七"},{"名称":"大剑背挂磁扣","落点":"行囊","品阶":"紫","说明":"克劳德带在身边的大剑背挂磁扣，留作两界相识的纪念。","出处":"最终幻想七"},{"名称":"勇猛模式反击法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"最终幻想七"},{"名称":"凶斩剑势","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"最终幻想七"}]},{"成员ID":"0570897b0afa","姓名":"萨菲罗斯","群昵称":"萨菲罗斯","世界":"最终幻想七","部":"最终幻想七","战力":400000000,"时间点":"单翼显现","处境":"萨菲罗斯刚听说有人准备阻止魔晄泄漏，决定先核实细节再表态。","专长":"正宗长刀","性格":"冷酷傲慢","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"阻止魔晄泄漏的委托是真是假，谁有办法验明？","改命点":"在单翼显现协助萨菲罗斯作出与原经历不同的选择，追踪「正宗长刀」相关的后果。","开场白":"萨菲罗斯。先别急着说我是谁。群里有几个人听过「正宗长刀」？","封口":"散修","红包":[{"名称":"神罗旧版军徽","落点":"行囊","品阶":"黄","说明":"萨菲罗斯带在身边的神罗旧版军徽，留作两界相识的纪念。","出处":"最终幻想七"},{"名称":"长刀试斩竹束","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"最终幻想七"},{"名称":"八刀一闪刀痕拓本","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"最终幻想七"},{"名称":"狱门俯冲剑式","落点":"功法","品阶":"金","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"最终幻想七"}]},{"成员ID":"ef104e4a4ae0","姓名":"罗德莉卡","群昵称":"罗德莉卡","世界":"艾尔登法环","部":"艾尔登法环","战力":60,"时间点":"圆桌调灵","处境":"罗德莉卡打算送回迷途的灵魂，正在安排接应的人手。","专长":"调灵师","性格":"胆怯善良","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起送回迷途的灵魂。","改命点":"在圆桌调灵协助罗德莉卡作出与原经历不同的选择，追踪「调灵师」相关的后果。","开场白":"诸位可以叫我罗德莉卡。我只问一句，若有人请你送回迷途的灵魂，你会先做什么？","封口":"散修","红包":[{"名称":"红披肩布结","落点":"行囊","品阶":"白","说明":"罗德莉卡托群友收下的红披肩布结，可作行旅之用或换取当地物资。","出处":"艾尔登法环"},{"名称":"灵依墓地铃兰","落点":"行囊","品阶":"白","说明":"罗德莉卡带在身边的灵依墓地铃兰，留作两界相识的纪念。","出处":"艾尔登法环"},{"名称":"水母灵的摇篮曲","落点":"行囊","品阶":"黄","说明":"来自艾尔登法环的实物，罗德莉卡已示范过用法，可在旅途中取用。","出处":"艾尔登法环"},{"名称":"骨灰调灵法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"艾尔登法环"}]},{"成员ID":"d90e5492cf55","姓名":"修古","群昵称":"修古","世界":"艾尔登法环","部":"艾尔登法环","战力":300,"时间点":"圆桌锻造","处境":"修古刚听说有人准备送回迷途的灵魂，决定先核实细节再表态。","专长":"圆桌铁匠","性格":"沉默执着","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"送回迷途的灵魂的委托是真是假，谁有办法验明？","改命点":"在圆桌锻造协助修古作出与原经历不同的选择，追踪「圆桌铁匠」相关的后果。","开场白":"我叫修古。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"圆桌锻造石","落点":"行囊","品阶":"白","说明":"修古托群友收下的圆桌锻造石，可作行旅之用或换取当地物资。","出处":"艾尔登法环"},{"名称":"失色锻造石","落点":"行囊","品阶":"黄","说明":"修古托群友收下的失色锻造石，可作行旅之用或换取当地物资。","出处":"艾尔登法环"},{"名称":"战灰适配砧片","落点":"行囊","品阶":"黄","说明":"修古带在身边的战灰适配砧片，留作两界相识的纪念。","出处":"艾尔登法环"},{"名称":"弑神兵器淬火法","落点":"辅助职业","品阶":"紫","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"艾尔登法环"}]},{"成员ID":"8a64714a5320","姓名":"亚历山大","群昵称":"亚历山大","世界":"艾尔登法环","部":"艾尔登法环","战力":32000,"时间点":"红狮子城庆典前","处境":"亚历山大想用壶村陶片交换异界见闻。","专长":"战士壶","性格":"豪迈好学","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「送回迷途的灵魂」这样的难题。","改命点":"在红狮子城庆典前协助亚历山大作出与原经历不同的选择，追踪「战士壶」相关的后果。","开场白":"亚历山大在此。先送个见面礼如何？我这里还有壶村陶片，想换个异界故事。","封口":"散修","红包":[{"名称":"壶村陶片","落点":"行囊","品阶":"白","说明":"来自艾尔登法环的实物，亚历山大已示范过用法，可在旅途中取用。","出处":"艾尔登法环"},{"名称":"油壶","落点":"行囊","品阶":"黄","说明":"亚历山大托群友收下的油壶，可作行旅之用或换取当地物资。","出处":"艾尔登法环"},{"名称":"战士壶加固泥","落点":"行囊","品阶":"紫","说明":"亚历山大带在身边的战士壶加固泥，留作两界相识的纪念。","出处":"艾尔登法环"},{"名称":"回旋壶拳","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"艾尔登法环"}]},{"成员ID":"04d6c653210a","姓名":"米莉森","群昵称":"米莉森","世界":"艾尔登法环","部":"艾尔登法环","战力":32000,"时间点":"装上义手后","处境":"米莉森收到了没有署名的旧信，信里提到了「女武神义手」。","专长":"女武神义手","性格":"坚韧独立","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去送回迷途的灵魂的信，为何带着旧识的记号？","改命点":"在装上义手后协助米莉森作出与原经历不同的选择，追踪「女武神义手」相关的后果。","开场白":"米莉森。这封信提到了「女武神义手」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"金色义手擦布","落点":"行囊","品阶":"白","说明":"米莉森带在身边的金色义手擦布，留作两界相识的纪念。","出处":"艾尔登法环"},{"名称":"义肢关节调节环","落点":"行囊","品阶":"黄","说明":"来自艾尔登法环的实物，米莉森已示范过用法，可在旅途中取用。","出处":"艾尔登法环"},{"名称":"流水剑步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"艾尔登法环"},{"名称":"义手连斩舞式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"艾尔登法环"}]},{"成员ID":"2c200cff6c6e","姓名":"布莱泽","群昵称":"布莱泽","世界":"艾尔登法环","部":"艾尔登法环","战力":400000,"时间点":"寻找永恒之城","处境":"布莱泽打算送回迷途的灵魂，正在安排接应的人手。","专长":"半狼战士","性格":"坦荡忠诚","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起送回迷途的灵魂。","改命点":"在寻找永恒之城协助布莱泽作出与原经历不同的选择，追踪「半狼战士」相关的后果。","开场白":"我叫布莱泽。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"雾林响指哨","落点":"行囊","品阶":"黄","说明":"布莱泽托群友收下的雾林响指哨，可作行旅之用或换取当地物资。","出处":"艾尔登法环"},{"名称":"仿狼毛披肩","落点":"行囊","品阶":"紫","说明":"布莱泽托群友收下的仿狼毛披肩，可作行旅之用或换取当地物资。","出处":"艾尔登法环"},{"名称":"猎犬骑士追踪法","落点":"辅助职业","品阶":"紫","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"艾尔登法环"},{"名称":"王室巨剑狼袭战技","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"艾尔登法环"}]},{"成员ID":"0dfdeeb1450d","姓名":"蒙葛特","群昵称":"蒙葛特","世界":"艾尔登法环","部":"艾尔登法环","战力":5000000,"时间点":"王城守护期","处境":"蒙葛特手上有两条互相矛盾的消息，眼下只能确认一件事，需要送回迷途的灵魂。","专长":"赐福王","性格":"隐忍忠贞","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要送回迷途的灵魂，最坏的代价由谁承担？","改命点":"在王城守护期协助蒙葛特作出与原经历不同的选择，追踪「赐福王」相关的后果。","开场白":"蒙葛特在此。有人托我送回迷途的灵魂。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"王城巡守火把","落点":"行囊","品阶":"黄","说明":"夜间行路时可照清脚边的陷阱和足迹，接近魂兽巢穴前须收光。","出处":"艾尔登法环"},{"名称":"褪色斗篷铜扣","落点":"行囊","品阶":"紫","说明":"蒙葛特带在身边的褪色斗篷铜扣，留作两界相识的纪念。","出处":"艾尔登法环"},{"名称":"咒剑破阵步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"艾尔登法环"},{"名称":"黄金幻兵召形术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"艾尔登法环"}]},{"成员ID":"fefbb4c6881b","姓名":"拉塔恩","群昵称":"拉塔恩","世界":"艾尔登法环","部":"艾尔登法环","战力":800000000,"时间点":"碎星将军全盛","处境":"拉塔恩打算送回迷途的灵魂，正在安排接应的人手。","专长":"重力魔法","性格":"豪迈重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起送回迷途的灵魂。","改命点":"在碎星将军全盛协助拉塔恩作出与原经历不同的选择，追踪「重力魔法」相关的后果。","开场白":"拉塔恩在此。我这边正要送回迷途的灵魂。谁有类似的经验？","封口":"散修","红包":[{"名称":"红狮子军烤肉干","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"艾尔登法环"},{"名称":"爱马减重马蹄铁","落点":"行囊","品阶":"紫","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"艾尔登法环"},{"名称":"重力箭矢","落点":"行囊","品阶":"红","说明":"来自艾尔登法环的实物，拉塔恩已示范过用法，可在旅途中取用。","出处":"艾尔登法环"},{"名称":"星碎双剑牵引术","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"艾尔登法环"}]},{"成员ID":"763c7e39248f","姓名":"玛莲妮亚","群昵称":"玛莲妮亚","世界":"艾尔登法环","部":"艾尔登法环","战力":800000000,"时间点":"女武神全盛","处境":"玛莲妮亚刚听说有人准备送回迷途的灵魂，决定先核实细节再表态。","专长":"水鸟乱舞","性格":"骄傲坚毅","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"送回迷途的灵魂的委托是真是假，谁有办法验明？","改命点":"在女武神全盛协助玛莲妮亚作出与原经历不同的选择，追踪「水鸟乱舞」相关的后果。","开场白":"诸位可以叫我玛莲妮亚。我只问一句，若有人请你送回迷途的灵魂，你会先做什么？","封口":"散修","红包":[{"名称":"圣树花苞","落点":"行囊","品阶":"黄","说明":"来自艾尔登法环的实物，玛莲妮亚已示范过用法，可在旅途中取用。","出处":"艾尔登法环"},{"名称":"纯净黄金护腕","落点":"行囊","品阶":"紫","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"艾尔登法环"},{"名称":"流水剑士步法","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"艾尔登法环"},{"名称":"水鸟乱舞剑谱","落点":"功法","品阶":"金","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"艾尔登法环"}]},{"成员ID":"24762222258d","姓名":"拉妮","群昵称":"拉妮","世界":"艾尔登法环","部":"艾尔登法环","战力":800000000,"时间点":"暗月之路","处境":"拉妮刚听说有人准备送回迷途的灵魂，决定先核实细节再表态。","专长":"暗月魔女","性格":"冷静果断","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"送回迷途的灵魂的委托是真是假，谁有办法验明？","改命点":"在暗月之路协助拉妮作出与原经历不同的选择，追踪「暗月魔女」相关的后果。","开场白":"拉妮。先别急着说我是谁。群里有几个人听过「暗月魔女」？","封口":"散修","红包":[{"名称":"雪魔女针织帽","落点":"行囊","品阶":"黄","说明":"拉妮带在身边的雪魔女针织帽，留作两界相识的纪念。","出处":"艾尔登法环"},{"名称":"卡利亚观星盘","落点":"行囊","品阶":"紫","说明":"拉妮带在身边的卡利亚观星盘，留作两界相识的纪念。","出处":"艾尔登法环"},{"名称":"辉石冰块魔法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"艾尔登法环"},{"名称":"暗月寒霜附剑术","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"艾尔登法环"}]},{"成员ID":"fecf21db94c4","姓名":"玛莉卡","群昵称":"玛莉卡","世界":"艾尔登法环","部":"艾尔登法环","战力":12000000000,"时间点":"黄金树时代","处境":"玛莉卡收到了没有署名的旧信，信里提到了「永恒女王」。","专长":"永恒女王","性格":"深谋果决","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去送回迷途的灵魂的信，为何带着旧识的记号？","改命点":"在黄金树时代协助玛莉卡作出与原经历不同的选择，追踪「永恒女王」相关的后果。","开场白":"玛莉卡。这封信提到了「永恒女王」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"黄金树露滴","落点":"行囊","品阶":"黄","说明":"玛莉卡托群友收下的黄金树露滴，可作行旅之用或换取当地物资。","出处":"艾尔登法环"},{"名称":"王都祝祷圣印","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"艾尔登法环"},{"名称":"赐福引路金丝","落点":"行囊","品阶":"红","说明":"玛莉卡带在身边的赐福引路金丝，留作两界相识的纪念。","出处":"艾尔登法环"},{"名称":"黄金律法祷文石版","落点":"行囊","品阶":"金","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"艾尔登法环"}]},{"成员ID":"f4f8ea7c3645","姓名":"琪露诺","群昵称":"琪露诺","世界":"东方Project","部":"东方Project","战力":3200,"时间点":"雾之湖玩耍","处境":"有人借「冻结能力」的名头发布消息，琪露诺正追查源头。","专长":"冻结能力","性格":"自大天真","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于调查博丽大结界的破口，第一份消息是谁传出的？","改命点":"在雾之湖玩耍协助琪露诺作出与原经历不同的选择，追踪「冻结能力」相关的后果。","开场白":"我叫琪露诺。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"雾之湖刨冰","落点":"行囊","品阶":"白","说明":"琪露诺托群友收下的雾之湖刨冰，可作行旅之用或换取当地物资。","出处":"东方Project"},{"名称":"解冻蛙冰模","落点":"行囊","品阶":"黄","说明":"琪露诺托群友收下的解冻蛙冰模，可作行旅之用或换取当地物资。","出处":"东方Project"},{"名称":"冰锥弹幕游戏","落点":"行囊","品阶":"紫","说明":"琪露诺带在身边的冰锥弹幕游戏，留作两界相识的纪念。","出处":"东方Project"},{"名称":"完美冻结术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"东方Project"}]},{"成员ID":"e34503f18994","姓名":"河城荷取","群昵称":"河城荷取","世界":"东方Project","部":"东方Project","战力":32000,"时间点":"妖怪山研制","处境":"河城荷取手上有两条互相矛盾的消息，眼下只能确认一件事，需要调查博丽大结界的破口。","专长":"河童工程师","性格":"精明怕生","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要调查博丽大结界的破口，最坏的代价由谁承担？","改命点":"在妖怪山研制协助河城荷取作出与原经历不同的选择，追踪「河童工程师」相关的后果。","开场白":"河城荷取在此。有人托我调查博丽大结界的破口。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"妖怪山黄瓜","落点":"行囊","品阶":"白","说明":"河城荷取托群友收下的妖怪山黄瓜，可作行旅之用或换取当地物资。","出处":"东方Project"},{"名称":"河童防水背包","落点":"行囊","品阶":"黄","说明":"河城荷取带在身边的河童防水背包，留作两界相识的纪念。","出处":"东方Project"},{"名称":"光学迷彩布","落点":"行囊","品阶":"紫","说明":"河城荷取托群友收下的光学迷彩布，可作行旅之用或换取当地物资。","出处":"东方Project"},{"名称":"河童水炮组装图","落点":"辅助职业","品阶":"红","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"东方Project"}]},{"成员ID":"dcd5040c2b59","姓名":"爱丽丝·玛格特罗依德","群昵称":"爱丽丝·玛格特罗依德","世界":"东方Project","部":"东方Project","战力":32000,"时间点":"魔法之森隐居","处境":"爱丽丝·玛格特罗依德刚听说有人准备调查博丽大结界的破口，决定先核实细节再表态。","专长":"人偶操纵","性格":"冷淡细致","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"调查博丽大结界的破口的委托是真是假，谁有办法验明？","改命点":"在魔法之森隐居协助爱丽丝·玛格特罗依德作出与原经历不同的选择，追踪「人偶操纵」相关的后果。","开场白":"爱丽丝·玛格特罗依德。先别急着说我是谁。群里有几个人听过「人偶操纵」？","封口":"散修","红包":[{"名称":"森林人偶花边","落点":"行囊","品阶":"白","说明":"爱丽丝·玛格特罗依德带在身边的森林人偶花边，留作两界相识的纪念。","出处":"东方Project"},{"名称":"上海人形缝制样板","落点":"行囊","品阶":"黄","说明":"爱丽丝·玛格特罗依德托群友收下的上海人形缝制样板，可作行旅之用或换取当地物资。","出处":"东方Project"},{"名称":"魔法操偶丝","落点":"行囊","品阶":"紫","说明":"爱丽丝·玛格特罗依德托群友收下的魔法操偶丝，可作行旅之用或换取当地物资。","出处":"东方Project"},{"名称":"七彩人偶列阵术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"东方Project"}]},{"成员ID":"d4f2247f0557","姓名":"魂魄妖梦","群昵称":"魂魄妖梦","世界":"东方Project","部":"东方Project","战力":400000,"时间点":"白玉楼修行","处境":"魂魄妖梦刚听说有人准备调查博丽大结界的破口，决定先核实细节再表态。","专长":"楼观剑","性格":"认真单纯","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"调查博丽大结界的破口的委托是真是假，谁有办法验明？","改命点":"在白玉楼修行协助魂魄妖梦作出与原经历不同的选择，追踪「楼观剑」相关的后果。","开场白":"我叫魂魄妖梦。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"白玉楼樱饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"东方Project"},{"名称":"庭师修枝剪","落点":"行囊","品阶":"紫","说明":"魂魄妖梦托群友收下的庭师修枝剪，可作行旅之用或换取当地物资。","出处":"东方Project"},{"名称":"半灵协同练习桩","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"东方Project"},{"名称":"人鬼未来永劫斩","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"东方Project"}]},{"成员ID":"874d6147baac","姓名":"十六夜咲夜","群昵称":"十六夜咲夜","世界":"东方Project","部":"东方Project","战力":400000,"时间点":"红魔馆女仆长","处境":"十六夜咲夜打算调查博丽大结界的破口，正在安排接应的人手。","专长":"时间停止","性格":"冷静忠诚","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起调查博丽大结界的破口。","改命点":"在红魔馆女仆长协助十六夜咲夜作出与原经历不同的选择，追踪「时间停止」相关的后果。","开场白":"诸位可以叫我十六夜咲夜。我只问一句，若有人请你调查博丽大结界的破口，你会先做什么？","封口":"散修","红包":[{"名称":"红魔馆伯爵茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"东方Project"},{"名称":"银餐刀平衡套","落点":"行囊","品阶":"紫","说明":"十六夜咲夜带在身边的银餐刀平衡套，留作两界相识的纪念。","出处":"东方Project"},{"名称":"幻象飞刀投法","落点":"功法","品阶":"紫","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"东方Project"},{"名称":"杀人玩偶时停阵","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"东方Project"}]},{"成员ID":"8a50bf11a1e2","姓名":"雾雨魔理沙","群昵称":"雾雨魔理沙","世界":"东方Project","部":"东方Project","战力":400000,"时间点":"异变调查中","处境":"雾雨魔理沙想用魔法森林干蘑菇交换异界见闻。","专长":"魔炮","性格":"大胆好奇","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「调查博丽大结界的破口」这样的难题。","改命点":"在异变调查中协助雾雨魔理沙作出与原经历不同的选择，追踪「魔炮」相关的后果。","开场白":"雾雨魔理沙在此。先送个见面礼如何？我这里还有魔法森林干蘑菇，想换个异界故事。","封口":"散修","红包":[{"名称":"魔法森林干蘑菇","落点":"行囊","品阶":"黄","说明":"来自东方Project的实物，雾雨魔理沙已示范过用法，可在旅途中取用。","出处":"东方Project"},{"名称":"星屑扫帚油","落点":"行囊","品阶":"紫","说明":"雾雨魔理沙托群友收下的星屑扫帚油，可作行旅之用或换取当地物资。","出处":"东方Project"},{"名称":"迷你八卦炉试制件","落点":"行囊","品阶":"紫","说明":"雾雨魔理沙托群友收下的迷你八卦炉试制件，可作行旅之用或换取当地物资。","出处":"东方Project"},{"名称":"恋符极限火花","落点":"行囊","品阶":"红","说明":"以自身力量触发铭纹，效力耗尽后只余载体。","出处":"东方Project"}]},{"成员ID":"b6b2ae7adeab","姓名":"蕾米莉亚","群昵称":"蕾米莉亚","世界":"东方Project","部":"东方Project","战力":90000000,"时间点":"红魔馆馆主","处境":"有人借「红魔馆馆主」的名头发布消息，蕾米莉亚正追查源头。","专长":"红魔馆馆主","性格":"任性高傲","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于调查博丽大结界的破口，第一份消息是谁传出的？","改命点":"在红魔馆馆主协助蕾米莉亚作出与原经历不同的选择，追踪「红魔馆馆主」相关的后果。","开场白":"我叫蕾米莉亚。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"斯卡雷特红茶","落点":"行囊","品阶":"白","说明":"沸水冲泡后香气清爽，适合结束冥想后与同伴一同饮用。","出处":"东方Project"},{"名称":"蝙蝠翼胸针","落点":"行囊","品阶":"紫","说明":"蕾米莉亚托群友收下的蝙蝠翼胸针，可作行旅之用或换取当地物资。","出处":"东方Project"},{"名称":"绯红之雾香瓶","落点":"行囊","品阶":"红","说明":"蕾米莉亚带在身边的绯红之雾香瓶，留作两界相识的纪念。","出处":"东方Project"},{"名称":"神枪冈格尼尔投影","落点":"功法","品阶":"金","说明":"只有枪路残像，可模仿其锁定落点与加速的时机，无实体武器。","出处":"东方Project"}]},{"成员ID":"a2d2cfa60d65","姓名":"西行寺幽幽子","群昵称":"西行寺幽幽子","世界":"东方Project","部":"东方Project","战力":400000000,"时间点":"白玉楼主人","处境":"西行寺幽幽子手上有两条互相矛盾的消息，眼下只能确认一件事，需要调查博丽大结界的破口。","专长":"诱导死亡","性格":"悠然贪吃","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要调查博丽大结界的破口，最坏的代价由谁承担？","改命点":"在白玉楼主人协助西行寺幽幽子作出与原经历不同的选择，追踪「诱导死亡」相关的后果。","开场白":"西行寺幽幽子在此。有人托我调查博丽大结界的破口。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"冥界赏樱便当","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"东方Project"},{"名称":"亡灵蝶纹扇","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"东方Project"},{"名称":"反魂蝶舞步","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"东方Project"},{"名称":"华胥之永眠蝶阵","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"东方Project"}]},{"成员ID":"2994b2660ad4","姓名":"博丽灵梦","群昵称":"博丽灵梦","世界":"东方Project","部":"东方Project","战力":800000000,"时间点":"乐园巫女","处境":"博丽灵梦打算调查博丽大结界的破口，正在安排接应的人手。","专长":"梦想天生","性格":"随性直率","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起调查博丽大结界的破口。","改命点":"在乐园巫女协助博丽灵梦作出与原经历不同的选择，追踪「梦想天生」相关的后果。","开场白":"博丽灵梦在此。我这边正要调查博丽大结界的破口。谁有类似的经验？","封口":"散修","红包":[{"名称":"博丽神社煎茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"东方Project"},{"名称":"手书退魔札","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"东方Project"},{"名称":"阴阳玉驱邪法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"东方Project"},{"名称":"梦想封印结界","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"东方Project"}]},{"成员ID":"a5d03eb01da4","姓名":"八云紫","群昵称":"八云紫","世界":"东方Project","部":"东方Project","战力":12000000000,"时间点":"隙间行走","处境":"八云紫刚听说有人准备调查博丽大结界的破口，决定先核实细节再表态。","专长":"境界操纵","性格":"神秘狡黠","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"调查博丽大结界的破口的委托是真是假，谁有办法验明？","改命点":"在隙间行走协助八云紫作出与原经历不同的选择，追踪「境界操纵」相关的后果。","开场白":"我叫八云紫。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"紫阳花洋伞","落点":"行囊","品阶":"黄","说明":"八云紫托群友收下的紫阳花洋伞，可作行旅之用或换取当地物资。","出处":"东方Project"},{"名称":"隙间车票","落点":"行囊","品阶":"紫","说明":"来自东方Project的实物，八云紫已示范过用法，可在旅途中取用。","出处":"东方Project"},{"名称":"表里境界路标","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"东方Project"},{"名称":"四重结界布阵卷","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"东方Project"}]},{"成员ID":"77c7efbd97b9","姓名":"莎莉娜","群昵称":"莎莉娜","世界":"宝可梦","部":"宝可梦","战力":300,"时间点":"卡洛斯旅行","处境":"莎莉娜想用卡洛斯宝芙蕾交换异界见闻。","专长":"长尾火狐","性格":"细腻坚定","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「寻回走散的宝可梦」这样的难题。","改命点":"在卡洛斯旅行协助莎莉娜作出与原经历不同的选择，追踪「长尾火狐」相关的后果。","开场白":"莎莉娜在此。先送个见面礼如何？我这里还有卡洛斯宝芙蕾，想换个异界故事。","封口":"散修","红包":[{"名称":"卡洛斯宝芙蕾","落点":"行囊","品阶":"白","说明":"莎莉娜带在身边的卡洛斯宝芙蕾，留作两界相识的纪念。","出处":"宝可梦"},{"名称":"手缝演出缎带","落点":"行囊","品阶":"黄","说明":"莎莉娜带在身边的手缝演出缎带，留作两界相识的纪念。","出处":"宝可梦"},{"名称":"火狐树枝舞编排","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"宝可梦"},{"名称":"宝可梦表演赛登台课","落点":"辅助职业","品阶":"紫","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"宝可梦"}]},{"成员ID":"5990128030d5","姓名":"小光","群昵称":"小光","世界":"宝可梦","部":"宝可梦","战力":3200,"时间点":"神奥旅行","处境":"小光收到了没有署名的旧信，信里提到了「波加曼」。","专长":"波加曼","性格":"开朗好胜","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去寻回走散的宝可梦的信，为何带着旧识的记号？","改命点":"在神奥旅行协助小光作出与原经历不同的选择，追踪「波加曼」相关的后果。","开场白":"诸位可以叫我小光。我只问一句，若有人请你寻回走散的宝可梦，你会先做什么？","封口":"散修","红包":[{"名称":"神奥宝芬","落点":"行囊","品阶":"白","说明":"来自宝可梦的实物，小光已示范过用法，可在旅途中取用。","出处":"宝可梦"},{"名称":"贴纸球壳","落点":"行囊","品阶":"黄","说明":"来自宝可梦的实物，小光已示范过用法，可在旅途中取用。","出处":"宝可梦"},{"名称":"波加曼泡沫花样","落点":"行囊","品阶":"紫","说明":"来自宝可梦的实物，小光已示范过用法，可在旅途中取用。","出处":"宝可梦"},{"名称":"华丽大赛旋转闪避法","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"宝可梦"}]},{"成员ID":"ca41d2ac0aa9","姓名":"小霞","群昵称":"小霞","世界":"宝可梦","部":"宝可梦","战力":3200,"时间点":"华蓝道馆任职","处境":"小霞打算寻回走散的宝可梦，正在安排接应的人手。","专长":"可达鸭","性格":"泼辣热心","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起寻回走散的宝可梦。","改命点":"在华蓝道馆任职协助小霞作出与原经历不同的选择，追踪「可达鸭」相关的后果。","开场白":"我叫小霞。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"华蓝贝壳发夹","落点":"行囊","品阶":"白","说明":"小霞带在身边的华蓝贝壳发夹，留作两界相识的纪念。","出处":"宝可梦"},{"名称":"小霞特制鱼饵","落点":"行囊","品阶":"黄","说明":"小霞带在身边的小霞特制鱼饵，留作两界相识的纪念。","出处":"宝可梦"},{"名称":"水系池战浮标","落点":"行囊","品阶":"紫","说明":"小霞带在身边的水系池战浮标，留作两界相识的纪念。","出处":"宝可梦"},{"名称":"水中芭蕾对战编排","落点":"辅助职业","品阶":"红","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"宝可梦"}]},{"成员ID":"cb33ad462125","姓名":"小刚","群昵称":"小刚","世界":"宝可梦","部":"宝可梦","战力":3200,"时间点":"尼比道馆修行","处境":"小刚手上有两条互相矛盾的消息，眼下只能确认一件事，需要寻回走散的宝可梦。","专长":"大钢蛇","性格":"细心多情","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要寻回走散的宝可梦，最坏的代价由谁承担？","改命点":"在尼比道馆修行协助小刚作出与原经历不同的选择，追踪「大钢蛇」相关的后果。","开场白":"小刚在此。有人托我寻回走散的宝可梦。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"尼比岩盐饭团","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"宝可梦"},{"名称":"宝可梦营养丸","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"宝可梦"},{"名称":"岩蛇鳞甲清洁刷","落点":"行囊","品阶":"紫","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"宝可梦"},{"名称":"岩石场地防守阵法","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"宝可梦"}]},{"成员ID":"4235bae5c88b","姓名":"艾莉丝","群昵称":"艾莉丝","世界":"宝可梦","部":"宝可梦","战力":32000,"时间点":"合众冠军","处境":"艾莉丝想用龙之乡树果交换异界见闻。","专长":"双斧战龙","性格":"活泼直率","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「寻回走散的宝可梦」这样的难题。","改命点":"在合众冠军协助艾莉丝作出与原经历不同的选择，追踪「双斧战龙」相关的后果。","开场白":"艾莉丝在此。先送个见面礼如何？我这里还有龙之乡树果，想换个异界故事。","封口":"散修","红包":[{"名称":"龙之乡树果","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"宝可梦"},{"名称":"辫梢龙牙饰","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"宝可梦"},{"名称":"幼龙安抚笛","落点":"行囊","品阶":"紫","说明":"艾莉丝托群友收下的幼龙安抚笛，可作行旅之用或换取当地物资。","出处":"宝可梦"},{"名称":"双斧战龙逆鳞训练法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"宝可梦"}]},{"成员ID":"781f2339b2c6","姓名":"艾岚","群昵称":"艾岚","世界":"宝可梦","部":"宝可梦","战力":32000,"时间点":"MEGA进化掌握","处境":"艾岚收到了没有署名的旧信，信里提到了「喷火龙」。","专长":"喷火龙","性格":"寡言执着","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去寻回走散的宝可梦的信，为何带着旧识的记号？","改命点":"在MEGA进化掌握协助艾岚作出与原经历不同的选择，追踪「喷火龙」相关的后果。","开场白":"我叫艾岚。消息收到了。你认得我，还是只听过我的名字？","封口":"散修","红包":[{"名称":"喷火龙飞行护目镜","落点":"行囊","品阶":"白","说明":"艾岚托群友收下的喷火龙飞行护目镜，可作行旅之用或换取当地物资。","出处":"宝可梦"},{"名称":"超进化能量记录片","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"宝可梦"},{"名称":"龙爪空战靶","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"宝可梦"},{"名称":"超级喷火龙X配合训练","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"宝可梦"}]},{"成员ID":"09044e4bc1a5","姓名":"大吾","群昵称":"大吾","世界":"宝可梦","部":"宝可梦","战力":400000,"时间点":"丰缘冠军","处境":"大吾想用丰缘火山灰交换异界见闻。","专长":"巨金怪","性格":"优雅爱石","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「寻回走散的宝可梦」这样的难题。","改命点":"在丰缘冠军协助大吾作出与原经历不同的选择，追踪「巨金怪」相关的后果。","开场白":"大吾在此。先送个见面礼如何？我这里还有丰缘火山灰，想换个异界故事。","封口":"散修","红包":[{"名称":"丰缘火山灰","落点":"行囊","品阶":"黄","说明":"大吾托群友收下的丰缘火山灰，可作行旅之用或换取当地物资。","出处":"宝可梦"},{"名称":"陨石鉴赏放大镜","落点":"行囊","品阶":"紫","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"宝可梦"},{"名称":"巨金怪磁力罗盘","落点":"行囊","品阶":"紫","说明":"来自宝可梦的实物，大吾已示范过用法，可在旅途中取用。","出处":"宝可梦"},{"名称":"钢系联防换位法","落点":"行囊","品阶":"红","说明":"标出了可供停驻的地点与险处，出发前须核对沿途变化。","出处":"宝可梦"}]},{"成员ID":"d1dd8fa20f2d","姓名":"竹兰","群昵称":"竹兰","世界":"宝可梦","部":"宝可梦","战力":400000,"时间点":"神奥冠军","处境":"竹兰刚听说有人准备寻回走散的宝可梦，决定先核实细节再表态。","专长":"烈咬陆鲨","性格":"沉稳好奇","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"寻回走散的宝可梦的委托是真是假，谁有办法验明？","改命点":"在神奥冠军协助竹兰作出与原经历不同的选择，追踪「烈咬陆鲨」相关的后果。","开场白":"竹兰。先别急着说我是谁。群里有几个人听过「烈咬陆鲨」？","封口":"散修","红包":[{"名称":"神奥冰淇淋","落点":"行囊","品阶":"黄","说明":"竹兰托群友收下的神奥冰淇淋，可作行旅之用或换取当地物资。","出处":"宝可梦"},{"名称":"神和镇传说抄本","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"宝可梦"},{"名称":"古代壁画拼片","落点":"行囊","品阶":"紫","说明":"竹兰带在身边的古代壁画拼片，留作两界相识的纪念。","出处":"宝可梦"},{"名称":"烈咬陆鲨沙暴战术","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"宝可梦"}]},{"成员ID":"897e8adb0eb8","姓名":"丹帝","群昵称":"丹帝","世界":"宝可梦","部":"宝可梦","战力":400000,"时间点":"伽勒尔冠军","处境":"丹帝想用伽勒尔冠军纪念帽交换异界见闻。","专长":"极巨喷火龙","性格":"豪爽自信","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「寻回走散的宝可梦」这样的难题。","改命点":"在伽勒尔冠军协助丹帝作出与原经历不同的选择，追踪「极巨喷火龙」相关的后果。","开场白":"诸位可以叫我丹帝。我只问一句，若有人请你寻回走散的宝可梦，你会先做什么？","封口":"散修","红包":[{"名称":"伽勒尔冠军纪念帽","落点":"行囊","品阶":"黄","说明":"丹帝托群友收下的伽勒尔冠军纪念帽，可作行旅之用或换取当地物资。","出处":"宝可梦"},{"名称":"对战塔门票","落点":"行囊","品阶":"紫","说明":"丹帝托群友收下的对战塔门票，可作行旅之用或换取当地物资。","出处":"宝可梦"},{"名称":"喷火龙空中转向训练旗","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"宝可梦"},{"名称":"超极巨地狱灭焰配合式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"宝可梦"}]},{"成员ID":"1cca9f7c403a","姓名":"小智","群昵称":"小智","世界":"宝可梦","部":"宝可梦","战力":400000,"时间点":"世界锦标赛夺冠","处境":"小智想用真新镇饭团交换异界见闻。","专长":"皮卡丘","性格":"热血坚韧","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「寻回走散的宝可梦」这样的难题。","改命点":"在世界锦标赛夺冠协助小智作出与原经历不同的选择，追踪「皮卡丘」相关的后果。","开场白":"小智在此。先送个见面礼如何？我这里还有真新镇饭团，想换个异界故事。","封口":"散修","红包":[{"名称":"真新镇饭团","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"宝可梦"},{"名称":"皮卡丘最爱的番茄酱","落点":"行囊","品阶":"紫","说明":"小智带在身边的皮卡丘最爱的番茄酱，留作两界相识的纪念。","出处":"宝可梦"},{"名称":"电网借力跳跃练习架","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"宝可梦"},{"名称":"旋转反击盾战法","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"宝可梦"}]},{"成员ID":"980982f838fa","姓名":"瓦里安","群昵称":"瓦里安","世界":"魔兽世界","部":"魔兽世界","战力":32000,"时间点":"暴风城国王","处境":"瓦里安打算阻止邪能侵蚀营地，正在安排接应的人手。","专长":"萨拉迈尼","性格":"刚烈果决","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起阻止邪能侵蚀营地。","改命点":"在暴风城国王协助瓦里安作出与原经历不同的选择，追踪「萨拉迈尼」相关的后果。","开场白":"瓦里安在此。我这边正要阻止邪能侵蚀营地。谁有类似的经验？","封口":"散修","红包":[{"名称":"暴风城狮纹披风","落点":"行囊","品阶":"白","说明":"来自魔兽世界的实物，瓦里安已示范过用法，可在旅途中取用。","出处":"魔兽世界"},{"名称":"角斗场护臂","落点":"行囊","品阶":"黄","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"魔兽世界"},{"名称":"洛戈什双剑搏杀术","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"魔兽世界"},{"名称":"萨拉迈尼分合剑术","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"魔兽世界"}]},{"成员ID":"dbd88c51a359","姓名":"安度因","群昵称":"安度因","世界":"魔兽世界","部":"魔兽世界","战力":32000,"时间点":"圣光修行","处境":"安度因刚听说有人准备阻止邪能侵蚀营地，决定先核实细节再表态。","专长":"圣光牧师","性格":"仁厚理想化","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"阻止邪能侵蚀营地的委托是真是假，谁有办法验明？","改命点":"在圣光修行协助安度因作出与原经历不同的选择，追踪「圣光牧师」相关的后果。","开场白":"我叫安度因。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"北郡修道院蜡烛","落点":"行囊","品阶":"白","说明":"来自魔兽世界的实物，安度因已示范过用法，可在旅途中取用。","出处":"魔兽世界"},{"名称":"圣光祷言卡","落点":"行囊","品阶":"黄","说明":"安度因托群友收下的圣光祷言卡，可作行旅之用或换取当地物资。","出处":"魔兽世界"},{"名称":"真言术盾符文","落点":"行囊","品阶":"紫","说明":"以自身力量触发铭纹，效力耗尽后只余载体。","出处":"魔兽世界"},{"名称":"群体治愈祷歌","落点":"行囊","品阶":"红","说明":"安度因带在身边的群体治愈祷歌，留作两界相识的纪念。","出处":"魔兽世界"}]},{"成员ID":"6f9717de73a9","姓名":"瓦罗克·萨鲁法尔","群昵称":"瓦罗克·萨鲁法尔","世界":"魔兽世界","部":"魔兽世界","战力":32000,"时间点":"部落督军","处境":"瓦罗克·萨鲁法尔想用奥格瑞玛干肉交换异界见闻。","专长":"兽人老兵","性格":"刚正重义","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「阻止邪能侵蚀营地」这样的难题。","改命点":"在部落督军协助瓦罗克·萨鲁法尔作出与原经历不同的选择，追踪「兽人老兵」相关的后果。","开场白":"瓦罗克·萨鲁法尔在此。先送个见面礼如何？我这里还有奥格瑞玛干肉，想换个异界故事。","封口":"散修","红包":[{"名称":"奥格瑞玛干肉","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"魔兽世界"},{"名称":"战斧磨刃石","落点":"行囊","品阶":"黄","说明":"瓦罗克·萨鲁法尔托群友收下的战斧磨刃石，可作行旅之用或换取当地物资。","出处":"魔兽世界"},{"名称":"兽人军阵号令","落点":"行囊","品阶":"紫","说明":"瓦罗克·萨鲁法尔带在身边的兽人军阵号令，留作两界相识的纪念。","出处":"魔兽世界"},{"名称":"顺劈斩破阵法","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"魔兽世界"}]},{"成员ID":"7dfad22779bc","姓名":"希尔瓦娜斯","群昵称":"希尔瓦娜斯","世界":"魔兽世界","部":"魔兽世界","战力":32000,"时间点":"游侠将军","处境":"希尔瓦娜斯刚听说有人准备阻止邪能侵蚀营地，决定先核实细节再表态。","专长":"风行者长弓","性格":"冷酷多谋","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"阻止邪能侵蚀营地的委托是真是假，谁有办法验明？","改命点":"在游侠将军协助希尔瓦娜斯作出与原经历不同的选择，追踪「风行者长弓」相关的后果。","开场白":"希尔瓦娜斯。先别急着说我是谁。群里有几个人听过「风行者长弓」？","封口":"散修","红包":[{"名称":"永歌森林松果","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"魔兽世界"},{"名称":"风行者箭羽","落点":"行囊","品阶":"紫","说明":"希尔瓦娜斯托群友收下的风行者箭羽，可作行旅之用或换取当地物资。","出处":"魔兽世界"},{"名称":"远行者林间潜行法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"魔兽世界"},{"名称":"游侠将军多重箭术","落点":"功法","品阶":"红","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"魔兽世界"}]},{"成员ID":"38d4620db164","姓名":"吉安娜","群昵称":"吉安娜","世界":"魔兽世界","部":"魔兽世界","战力":5000000,"时间点":"塞拉摩时期","处境":"有人借「冰霜法师」的名头发布消息，吉安娜正追查源头。","专长":"冰霜法师","性格":"聪慧坚韧","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于阻止邪能侵蚀营地，第一份消息是谁传出的？","改命点":"在塞拉摩时期协助吉安娜作出与原经历不同的选择，追踪「冰霜法师」相关的后果。","开场白":"我叫吉安娜。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"塞拉摩海盐饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"魔兽世界"},{"名称":"港湾潮汐表","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"魔兽世界"},{"名称":"水元素召唤卷","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"魔兽世界"},{"名称":"冰霜新星法阵","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"魔兽世界"}]},{"成员ID":"f6bbc5d7a1ae","姓名":"萨尔","群昵称":"萨尔","世界":"魔兽世界","部":"魔兽世界","战力":90000000,"时间点":"大地守护者","处境":"萨尔手上有两条互相矛盾的消息，眼下只能确认一件事，需要阻止邪能侵蚀营地。","专长":"毁灭之锤","性格":"稳重重义","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要阻止邪能侵蚀营地，最坏的代价由谁承担？","改命点":"在大地守护者协助萨尔作出与原经历不同的选择，追踪「毁灭之锤」相关的后果。","开场白":"诸位可以叫我萨尔。我只问一句，若有人请你阻止邪能侵蚀营地，你会先做什么？","封口":"散修","红包":[{"名称":"杜隆塔尔兽皮水袋","落点":"行囊","品阶":"黄","说明":"萨尔托群友收下的杜隆塔尔兽皮水袋，可作行旅之用或换取当地物资。","出处":"魔兽世界"},{"名称":"先祖祭火木炭","落点":"行囊","品阶":"紫","说明":"萨尔带在身边的先祖祭火木炭，留作两界相识的纪念。","出处":"魔兽世界"},{"名称":"大地之盾图腾","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"魔兽世界"},{"名称":"元素共鸣祈请仪","落点":"精神力","品阶":"金","说明":"凝神倾听不同元素的回声，练习分辨属性之间的相斥与相合。","出处":"魔兽世界"}]},{"成员ID":"ca5b1e70f3aa","姓名":"伊利丹","群昵称":"伊利丹","世界":"魔兽世界","部":"魔兽世界","战力":400000000,"时间点":"外域征战","处境":"伊利丹打算阻止邪能侵蚀营地，正在安排接应的人手。","专长":"埃辛诺斯战刃","性格":"孤傲执着","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起阻止邪能侵蚀营地。","改命点":"在外域征战协助伊利丹作出与原经历不同的选择，追踪「埃辛诺斯战刃」相关的后果。","开场白":"伊利丹在此。我这边正要阻止邪能侵蚀营地。谁有类似的经验？","封口":"散修","红包":[{"名称":"黑暗神殿残砖","落点":"行囊","品阶":"黄","说明":"伊利丹带在身边的黑暗神殿残砖，留作两界相识的纪念。","出处":"魔兽世界"},{"名称":"恶魔猎手蒙眼带","落点":"行囊","品阶":"紫","说明":"来自魔兽世界的实物，伊利丹已示范过用法，可在旅途中取用。","出处":"魔兽世界"},{"名称":"战刃双持步法","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"魔兽世界"},{"名称":"幽灵视觉训练法","落点":"精神力","品阶":"金","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"魔兽世界"}]},{"成员ID":"d18f6a8d22a9","姓名":"阿尔萨斯","群昵称":"阿尔萨斯","世界":"魔兽世界","部":"魔兽世界","战力":800000000,"时间点":"巫妖王时期","处境":"阿尔萨斯刚听说有人准备阻止邪能侵蚀营地，决定先核实细节再表态。","专长":"霜之哀伤","性格":"偏执冷酷","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"阻止邪能侵蚀营地的委托是真是假，谁有办法验明？","改命点":"在巫妖王时期协助阿尔萨斯作出与原经历不同的选择，追踪「霜之哀伤」相关的后果。","开场白":"我叫阿尔萨斯。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"冰冠城塞永冻冰","落点":"行囊","品阶":"黄","说明":"来自魔兽世界的实物，阿尔萨斯已示范过用法，可在旅途中取用。","出处":"魔兽世界"},{"名称":"天灾军团战旗碎片","落点":"行囊","品阶":"紫","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"魔兽世界"},{"名称":"冰霜符文剑油","落点":"行囊","品阶":"红","说明":"阿尔萨斯带在身边的冰霜符文剑油，留作两界相识的纪念。","出处":"魔兽世界"},{"名称":"凛风冲击符印","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"魔兽世界"}]},{"成员ID":"11b9f565d51c","姓名":"死亡之翼","群昵称":"死亡之翼","世界":"魔兽世界","部":"魔兽世界","战力":12000000000,"时间点":"大灾变降临","处境":"死亡之翼想用黑曜石碎块交换异界见闻。","专长":"大地守护者","性格":"疯狂暴虐","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「阻止邪能侵蚀营地」这样的难题。","改命点":"在大灾变降临协助死亡之翼作出与原经历不同的选择，追踪「大地守护者」相关的后果。","开场白":"死亡之翼在此。先送个见面礼如何？我这里还有黑曜石碎块，想换个异界故事。","封口":"散修","红包":[{"名称":"黑曜石碎块","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"魔兽世界"},{"名称":"源质装甲铆钉","落点":"行囊","品阶":"紫","说明":"死亡之翼带在身边的源质装甲铆钉，留作两界相识的纪念。","出处":"魔兽世界"},{"名称":"熔岩龙息余烬","落点":"行囊","品阶":"红","说明":"死亡之翼带在身边的熔岩龙息余烬，留作两界相识的纪念。","出处":"魔兽世界"},{"名称":"大地裂变震波石","落点":"领域","品阶":"金","说明":"以石中残留的震纹为参照，练习将地面震动限制在指定范围。","出处":"魔兽世界"}]},{"成员ID":"358d793a69ab","姓名":"萨格拉斯","群昵称":"萨格拉斯","世界":"魔兽世界","部":"魔兽世界","战力":500000000000,"时间点":"燃烧军团统领","处境":"萨格拉斯刚听说有人准备阻止邪能侵蚀营地，决定先核实细节再表态。","专长":"燃烧军团","性格":"冷酷偏执","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"阻止邪能侵蚀营地的委托是真是假，谁有办法验明？","改命点":"在燃烧军团统领协助萨格拉斯作出与原经历不同的选择，追踪「燃烧军团」相关的后果。","开场白":"萨格拉斯。先别急着说我是谁。群里有几个人听过「燃烧军团」？","封口":"散修","红包":[{"名称":"军团舰队星图","落点":"行囊","品阶":"黄","说明":"标出了可供停驻的地点与险处，出发前须核对沿途变化。","出处":"魔兽世界"},{"名称":"地狱火陨铁","落点":"行囊","品阶":"紫","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"魔兽世界"},{"名称":"邪能熔炉火种","落点":"行囊","品阶":"金","说明":"萨格拉斯带在身边的邪能熔炉火种，留作两界相识的纪念。","出处":"魔兽世界"},{"名称":"泰坦断剑余威烙印","落点":"功法","品阶":"彩","说明":"从断剑的裂隙观察力量反噬的先兆，练习在重击落下前约束余波。","出处":"魔兽世界"}]},{"成员ID":"0e16a7bc5ae8","姓名":"米丝蒂","群昵称":"米丝蒂","世界":"赛博朋克2077","部":"赛博朋克2077","战力":8,"时间点":"占卜店开张","处境":"米丝蒂收到了没有署名的旧信，信里提到了「塔罗占卜」。","专长":"塔罗占卜","性格":"温柔通透","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去将委托人带离封锁区的信，为何带着旧识的记号？","改命点":"在占卜店开张协助米丝蒂作出与原经历不同的选择，追踪「塔罗占卜」相关的后果。","开场白":"我叫米丝蒂。消息收到了。你认得我，还是只听过我的名字？","封口":"散修","红包":[{"名称":"占卜店熏香","落点":"行囊","品阶":"白","说明":"米丝蒂托群友收下的占卜店熏香，可作行旅之用或换取当地物资。","出处":"赛博朋克2077"},{"名称":"夜之城塔罗牌","落点":"行囊","品阶":"白","说明":"米丝蒂带在身边的夜之城塔罗牌，留作两界相识的纪念。","出处":"赛博朋克2077"},{"名称":"月相冥想录音","落点":"精神力","品阶":"黄","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"赛博朋克2077"},{"名称":"凯尔特十字牌阵解读","落点":"行囊","品阶":"紫","说明":"米丝蒂带在身边的凯尔特十字牌阵解读，留作两界相识的纪念。","出处":"赛博朋克2077"}]},{"成员ID":"e6f1700502d8","姓名":"维克托","群昵称":"维克托","世界":"赛博朋克2077","部":"赛博朋克2077","战力":60,"时间点":"义体诊所营业","处境":"维克托打算将委托人带离封锁区，正在安排接应的人手。","专长":"义体医生","性格":"沉稳仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起将委托人带离封锁区。","改命点":"在义体诊所营业协助维克托作出与原经历不同的选择，追踪「义体医生」相关的后果。","开场白":"维克托在此。我这边正要将委托人带离封锁区。谁有类似的经验？","封口":"散修","红包":[{"名称":"拳赛录像带","落点":"行囊","品阶":"白","说明":"逐帧回看动作和站位，在训练场复现关键一刻，找出自己慢了哪一步。","出处":"赛博朋克2077"},{"名称":"义眼清洁套件","落点":"行囊","品阶":"白","说明":"维克托带在身边的义眼清洁套件，留作两界相识的纪念。","出处":"赛博朋克2077"},{"名称":"歧路司标定靶","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"赛博朋克2077"},{"名称":"义体触感校准台","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"赛博朋克2077"}]},{"成员ID":"c956ff756c15","姓名":"朱迪·阿尔瓦雷兹","群昵称":"朱迪·阿尔瓦雷兹","世界":"赛博朋克2077","部":"赛博朋克2077","战力":60,"时间点":"超梦剪辑工作中","处境":"朱迪·阿尔瓦雷兹刚听说有人准备将委托人带离封锁区，决定先核实细节再表态。","专长":"超梦剪辑","性格":"敏感真诚","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"将委托人带离封锁区的委托是真是假，谁有办法验明？","改命点":"在超梦剪辑工作中协助朱迪·阿尔瓦雷兹作出与原经历不同的选择，追踪「超梦剪辑」相关的后果。","开场白":"诸位可以叫我朱迪·阿尔瓦雷兹。我只问一句，若有人请你将委托人带离封锁区，你会先做什么？","封口":"散修","红包":[{"名称":"潜水明信片","落点":"行囊","品阶":"白","说明":"朱迪·阿尔瓦雷兹托群友收下的潜水明信片，可作行旅之用或换取当地物资。","出处":"赛博朋克2077"},{"名称":"超梦剪辑滚轮","落点":"辅助职业","品阶":"白","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"赛博朋克2077"},{"名称":"水下环境音轨","落点":"行囊","品阶":"黄","说明":"朱迪·阿尔瓦雷兹带在身边的水下环境音轨，留作两界相识的纪念。","出处":"赛博朋克2077"},{"名称":"感官分层剪辑课","落点":"辅助职业","品阶":"紫","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"赛博朋克2077"}]},{"成员ID":"f7617f653f37","姓名":"帕南·帕尔默","群昵称":"帕南·帕尔默","世界":"赛博朋克2077","部":"赛博朋克2077","战力":60,"时间点":"流浪者归队","处境":"帕南·帕尔默打算将委托人带离封锁区，正在安排接应的人手。","专长":"阿德卡多","性格":"火爆重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起将委托人带离封锁区。","改命点":"在流浪者归队协助帕南·帕尔默作出与原经历不同的选择，追踪「阿德卡多」相关的后果。","开场白":"我叫帕南·帕尔默。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"恶土仙人掌酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"赛博朋克2077"},{"名称":"阿德卡多营地路书","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"赛博朋克2077"},{"名称":"越野车绞盘组","落点":"行囊","品阶":"黄","说明":"帕南·帕尔默带在身边的越野车绞盘组，留作两界相识的纪念。","出处":"赛博朋克2077"},{"名称":"流浪者悬挂调校术","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"赛博朋克2077"}]},{"成员ID":"ebba83ef6b46","姓名":"杰克·威尔斯","群昵称":"杰克·威尔斯","世界":"赛博朋克2077","部":"赛博朋克2077","战力":60,"时间点":"来生酒吧常客","处境":"杰克·威尔斯想用威尔斯太太玉米饼交换异界见闻。","专长":"海伍德佣兵","性格":"豪爽乐观","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「将委托人带离封锁区」这样的难题。","改命点":"在来生酒吧常客协助杰克·威尔斯作出与原经历不同的选择，追踪「海伍德佣兵」相关的后果。","开场白":"杰克·威尔斯在此。先送个见面礼如何？我这里还有威尔斯太太玉米饼，想换个异界故事。","封口":"散修","红包":[{"名称":"威尔斯太太玉米饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"赛博朋克2077"},{"名称":"海伍德金链拳坠","落点":"行囊","品阶":"白","说明":"来自赛博朋克2077的实物，杰克·威尔斯已示范过用法，可在旅途中取用。","出处":"赛博朋克2077"},{"名称":"ARCH摩托鞍袋","落点":"行囊","品阶":"黄","说明":"杰克·威尔斯托群友收下的ARCH摩托鞍袋，可作行旅之用或换取当地物资。","出处":"赛博朋克2077"},{"名称":"双枪搭档掩护法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"赛博朋克2077"}]},{"成员ID":"4403b30360d5","姓名":"罗格·阿曼迪亚雷斯","群昵称":"罗格·阿曼迪亚雷斯","世界":"赛博朋克2077","部":"赛博朋克2077","战力":60,"时间点":"中间人时期","处境":"罗格·阿曼迪亚雷斯收到了没有署名的旧信，信里提到了「来生中间人」。","专长":"来生中间人","性格":"精明老练","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去将委托人带离封锁区的信，为何带着旧识的记号？","改命点":"在中间人时期协助罗格·阿曼迪亚雷斯作出与原经历不同的选择，追踪「来生中间人」相关的后果。","开场白":"罗格·阿曼迪亚雷斯。这封信提到了「来生中间人」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"来生酒吧酒筹","落点":"行囊","品阶":"白","说明":"罗格·阿曼迪亚雷斯带在身边的来生酒吧酒筹，留作两界相识的纪念。","出处":"赛博朋克2077"},{"名称":"夜之城佣兵价目单","落点":"行囊","品阶":"白","说明":"罗格·阿曼迪亚雷斯托群友收下的夜之城佣兵价目单，可作行旅之用或换取当地物资。","出处":"赛博朋克2077"},{"名称":"委托风险评估表","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"赛博朋克2077"},{"名称":"传奇佣兵组队课","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"赛博朋克2077"}]},{"成员ID":"269b0f5b4b51","姓名":"强尼·银手","群昵称":"强尼·银手","世界":"赛博朋克2077","部":"赛博朋克2077","战力":60,"时间点":"乐队主唱时期","处境":"有人借「武侍乐队」的名头发布消息，强尼·银手正追查源头。","专长":"武侍乐队","性格":"叛逆桀骜","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于将委托人带离封锁区，第一份消息是谁传出的？","改命点":"在乐队主唱时期协助强尼·银手作出与原经历不同的选择，追踪「武侍乐队」相关的后果。","开场白":"我叫强尼·银手。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"武侍演出拨片","落点":"行囊","品阶":"白","说明":"强尼·银手带在身边的武侍演出拨片，留作两界相识的纪念。","出处":"赛博朋克2077"},{"名称":"未发行试音带","落点":"行囊","品阶":"白","说明":"强尼·银手带在身边的未发行试音带，留作两界相识的纪念。","出处":"赛博朋克2077"},{"名称":"叛逆之路吉他谱","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"赛博朋克2077"},{"名称":"武侍现场独奏母带","落点":"行囊","品阶":"紫","说明":"强尼·银手托群友收下的武侍现场独奏母带，可作行旅之用或换取当地物资。","出处":"赛博朋克2077"}]},{"成员ID":"8b6084f8c999","姓名":"竹村五郎","群昵称":"竹村五郎","世界":"赛博朋克2077","部":"赛博朋克2077","战力":300,"时间点":"荒坂护卫","处境":"竹村五郎手上有两条互相矛盾的消息，眼下只能确认一件事，需要将委托人带离封锁区。","专长":"荒坂保镖","性格":"严谨忠诚","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要将委托人带离封锁区，最坏的代价由谁承担？","改命点":"在荒坂护卫协助竹村五郎作出与原经历不同的选择，追踪「荒坂保镖」相关的后果。","开场白":"竹村五郎在此。有人托我将委托人带离封锁区。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"香鱼干","落点":"行囊","品阶":"白","说明":"竹村五郎带在身边的香鱼干，留作两界相识的纪念。","出处":"赛博朋克2077"},{"名称":"手冲煎茶具","落点":"行囊","品阶":"黄","说明":"竹村五郎托群友收下的手冲煎茶具，可作行旅之用或换取当地物资。","出处":"赛博朋克2077"},{"名称":"荒坂护卫礼仪课","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"赛博朋克2077"},{"名称":"贴身护卫走位法","落点":"功法","品阶":"紫","说明":"在斗魂台边缘练习急停和斜进，避开直线魂技后从对手侧翼切入。","出处":"赛博朋克2077"}]},{"成员ID":"3ab5fc75fa45","姓名":"亚当·重锤","群昵称":"亚当·重锤","世界":"赛博朋克2077","部":"赛博朋克2077","战力":3200,"时间点":"全身改造后","处境":"亚当·重锤打算将委托人带离封锁区，正在安排接应的人手。","专长":"全身义体","性格":"残暴嗜杀","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起将委托人带离封锁区。","改命点":"在全身改造后协助亚当·重锤作出与原经历不同的选择，追踪「全身义体」相关的后果。","开场白":"亚当·重锤在此。我这边正要将委托人带离封锁区。谁有类似的经验？","封口":"散修","红包":[{"名称":"全身义体铭牌","落点":"行囊","品阶":"白","说明":"亚当·重锤带在身边的全身义体铭牌，留作两界相识的纪念。","出处":"赛博朋克2077"},{"名称":"军用散热鳍片","落点":"行囊","品阶":"黄","说明":"亚当·重锤带在身边的军用散热鳍片，留作两界相识的纪念。","出处":"赛博朋克2077"},{"名称":"重型义体肩甲","落点":"行囊","品阶":"黄","说明":"亚当·重锤带在身边的重型义体肩甲，留作两界相识的纪念。","出处":"赛博朋克2077"},{"名称":"重型义体负载模拟器","落点":"行囊","品阶":"紫","说明":"亚当·重锤带在身边的重型义体负载模拟器，留作两界相识的纪念。","出处":"赛博朋克2077"}]},{"成员ID":"844b9a69facd","姓名":"奥特·坎宁安","群昵称":"奥特·坎宁安","世界":"赛博朋克2077","部":"赛博朋克2077","战力":32000,"时间点":"黑墙彼端","处境":"奥特·坎宁安刚听说有人准备将委托人带离封锁区，决定先核实细节再表态。","专长":"灵魂杀手","性格":"冷静超然","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"将委托人带离封锁区的委托是真是假，谁有办法验明？","改命点":"在黑墙彼端协助奥特·坎宁安作出与原经历不同的选择，追踪「灵魂杀手」相关的后果。","开场白":"诸位可以叫我奥特·坎宁安。我只问一句，若有人请你将委托人带离封锁区，你会先做什么？","封口":"散修","红包":[{"名称":"旧网像素风景画","落点":"行囊","品阶":"白","说明":"来自赛博朋克2077的实物，奥特·坎宁安已示范过用法，可在旅途中取用。","出处":"赛博朋克2077"},{"名称":"数字人格对话样本","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"赛博朋克2077"},{"名称":"虚拟空间感官模型","落点":"行囊","品阶":"黄","说明":"奥特·坎宁安托群友收下的虚拟空间感官模型，可作行旅之用或换取当地物资。","出处":"赛博朋克2077"},{"名称":"人格印迹重构沙盘","落点":"行囊","品阶":"紫","说明":"奥特·坎宁安托群友收下的人格印迹重构沙盘，可作行旅之用或换取当地物资。","出处":"赛博朋克2077"}]},{"成员ID":"edbca595d3ea","姓名":"佐仓惣治郎","群昵称":"佐仓惣治郎","世界":"女神异闻录5","部":"女神异闻录5","战力":8,"时间点":"咖啡店营业","处境":"佐仓惣治郎想用卢布朗特调咖啡交换异界见闻。","专长":"卢布朗店主","性格":"嘴硬心软","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「追踪殿堂内消失的秘宝」这样的难题。","改命点":"在咖啡店营业协助佐仓惣治郎作出与原经历不同的选择，追踪「卢布朗店主」相关的后果。","开场白":"佐仓惣治郎在此。先送个见面礼如何？我这里还有卢布朗特调咖啡，想换个异界故事。","封口":"散修","红包":[{"名称":"卢布朗特调咖啡","落点":"行囊","品阶":"白","说明":"来自女神异闻录5的实物，佐仓惣治郎已示范过用法，可在旅途中取用。","出处":"女神异闻录5"},{"名称":"虹吸壶滤布","落点":"行囊","品阶":"白","说明":"佐仓惣治郎托群友收下的虹吸壶滤布，可作行旅之用或换取当地物资。","出处":"女神异闻录5"},{"名称":"香料烘焙次序表","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"女神异闻录5"},{"名称":"卢布朗招牌咖喱方","落点":"行囊","品阶":"紫","说明":"佐仓惣治郎托群友收下的卢布朗招牌咖喱方，可作行旅之用或换取当地物资。","出处":"女神异闻录5"}]},{"成员ID":"dccdb0d49227","姓名":"佐仓双叶","群昵称":"佐仓双叶","世界":"女神异闻录5","部":"女神异闻录5","战力":300,"时间点":"觉醒入队后","处境":"佐仓双叶收到了没有署名的旧信，信里提到了「死灵之书」。","专长":"死灵之书","性格":"怕生机灵","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去追踪殿堂内消失的秘宝的信，为何带着旧识的记号？","改命点":"在觉醒入队后协助佐仓双叶作出与原经历不同的选择，追踪「死灵之书」相关的后果。","开场白":"佐仓双叶。这封信提到了「死灵之书」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"特摄战队手办","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"女神异闻录5"},{"名称":"薯片补给箱","落点":"行囊","品阶":"黄","说明":"佐仓双叶托群友收下的薯片补给箱，可作行旅之用或换取当地物资。","出处":"女神异闻录5"},{"名称":"导航员耳麦","落点":"行囊","品阶":"黄","说明":"佐仓双叶托群友收下的导航员耳麦，可作行旅之用或换取当地物资。","出处":"女神异闻录5"},{"名称":"殿堂地图投影仪","落点":"行囊","品阶":"紫","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"女神异闻录5"}]},{"成员ID":"13b3525752f1","姓名":"摩尔加纳","群昵称":"摩尔加纳","世界":"女神异闻录5","部":"女神异闻录5","战力":300,"时间点":"怪盗团组建后","处境":"有人借「佐罗」的名头发布消息，摩尔加纳正追查源头。","专长":"佐罗","性格":"自尊心强","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于追踪殿堂内消失的秘宝，第一份消息是谁传出的？","改命点":"在怪盗团组建后协助摩尔加纳作出与原经历不同的选择，追踪「佐罗」相关的后果。","开场白":"我叫摩尔加纳。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"金枪鱼罐头","落点":"行囊","品阶":"白","说明":"摩尔加纳托群友收下的金枪鱼罐头，可作行旅之用或换取当地物资。","出处":"女神异闻录5"},{"名称":"怪盗开锁练习器","落点":"行囊","品阶":"黄","说明":"来自女神异闻录5的实物，摩尔加纳已示范过用法，可在旅途中取用。","出处":"女神异闻录5"},{"名称":"印象空间行车图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"女神异闻录5"},{"名称":"佐罗疾风战术","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"女神异闻录5"}]},{"成员ID":"40b969efff39","姓名":"高卷杏","群昵称":"高卷杏","世界":"女神异闻录5","部":"女神异闻录5","战力":3200,"时间点":"加入怪盗团后","处境":"高卷杏手上有两条互相矛盾的消息，眼下只能确认一件事，需要追踪殿堂内消失的秘宝。","专长":"卡门","性格":"爽朗善良","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要追踪殿堂内消失的秘宝，最坏的代价由谁承担？","改命点":"在加入怪盗团后协助高卷杏作出与原经历不同的选择，追踪「卡门」相关的后果。","开场白":"高卷杏在此。有人托我追踪殿堂内消失的秘宝。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"原宿可丽饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"女神异闻录5"},{"名称":"模特台步节拍带","落点":"行囊","品阶":"黄","说明":"来自女神异闻录5的实物，高卷杏已示范过用法，可在旅途中取用。","出处":"女神异闻录5"},{"名称":"豹纹软鞭练习绳","落点":"行囊","品阶":"紫","说明":"来自女神异闻录5的实物，高卷杏已示范过用法，可在旅途中取用。","出处":"女神异闻录5"},{"名称":"卡门火焰舞步","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"女神异闻录5"}]},{"成员ID":"a3d765de2ba8","姓名":"奥村春","群昵称":"奥村春","世界":"女神异闻录5","部":"女神异闻录5","战力":3200,"时间点":"美少女怪盗现身","处境":"奥村春打算追踪殿堂内消失的秘宝，正在安排接应的人手。","专长":"米莱迪","性格":"温婉大胆","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起追踪殿堂内消失的秘宝。","改命点":"在美少女怪盗现身协助奥村春作出与原经历不同的选择，追踪「米莱迪」相关的后果。","开场白":"奥村春在此。我这边正要追踪殿堂内消失的秘宝。谁有类似的经验？","封口":"散修","红包":[{"名称":"屋顶菜园番茄","落点":"行囊","品阶":"白","说明":"奥村春带在身边的屋顶菜园番茄，留作两界相识的纪念。","出处":"女神异闻录5"},{"名称":"手磨咖啡豆","落点":"行囊","品阶":"黄","说明":"奥村春托群友收下的手磨咖啡豆，可作行旅之用或换取当地物资。","出处":"女神异闻录5"},{"名称":"月光胡萝卜种苗","落点":"行囊","品阶":"紫","说明":"来自女神异闻录5的实物，奥村春已示范过用法，可在旅途中取用。","出处":"女神异闻录5"},{"名称":"天台珍稀蔬菜栽培法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"女神异闻录5"}]},{"成员ID":"81ddb1309cb8","姓名":"喜多川祐介","群昵称":"喜多川祐介","世界":"女神异闻录5","部":"女神异闻录5","战力":3200,"时间点":"美术馆事件后","处境":"喜多川祐介刚听说有人准备追踪殿堂内消失的秘宝，决定先核实细节再表态。","专长":"五右卫门","性格":"痴迷艺术","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"追踪殿堂内消失的秘宝的委托是真是假，谁有办法验明？","改命点":"在美术馆事件后协助喜多川祐介作出与原经历不同的选择，追踪「五右卫门」相关的后果。","开场白":"我叫喜多川祐介。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"油炸豆腐皮","落点":"行囊","品阶":"白","说明":"喜多川祐介托群友收下的油炸豆腐皮，可作行旅之用或换取当地物资。","出处":"女神异闻录5"},{"名称":"狐面水彩画","落点":"行囊","品阶":"黄","说明":"喜多川祐介托群友收下的狐面水彩画，可作行旅之用或换取当地物资。","出处":"女神异闻录5"},{"名称":"日本画矿物颜料","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"女神异闻录5"},{"名称":"技能卡临摹术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"女神异闻录5"}]},{"成员ID":"4d7e8972a0cd","姓名":"坂本龙司","群昵称":"坂本龙司","世界":"女神异闻录5","部":"女神异闻录5","战力":3200,"时间点":"战车觉醒","处境":"坂本龙司打算追踪殿堂内消失的秘宝，正在安排接应的人手。","专长":"船长基德","性格":"冲动仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起追踪殿堂内消失的秘宝。","改命点":"在战车觉醒协助坂本龙司作出与原经历不同的选择，追踪「船长基德」相关的后果。","开场白":"诸位可以叫我坂本龙司。我只问一句，若有人请你追踪殿堂内消失的秘宝，你会先做什么？","封口":"散修","红包":[{"名称":"荻洼拉面券","落点":"行囊","品阶":"白","说明":"坂本龙司托群友收下的荻洼拉面券，可作行旅之用或换取当地物资。","出处":"女神异闻录5"},{"名称":"田径队接力棒","落点":"行囊","品阶":"黄","说明":"坂本龙司带在身边的田径队接力棒，留作两界相识的纪念。","出处":"女神异闻录5"},{"名称":"短跑爆发起步法","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"女神异闻录5"},{"名称":"船长基德雷击配合","落点":"行囊","品阶":"红","说明":"坂本龙司托群友收下的船长基德雷击配合，可作行旅之用或换取当地物资。","出处":"女神异闻录5"}]},{"成员ID":"8f8818048b56","姓名":"新岛真","群昵称":"新岛真","世界":"女神异闻录5","部":"女神异闻录5","战力":3200,"时间点":"女教皇觉醒","处境":"新岛真手上有两条互相矛盾的消息，眼下只能确认一件事，需要追踪殿堂内消失的秘宝。","专长":"琼安","性格":"严谨好强","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要追踪殿堂内消失的秘宝，最坏的代价由谁承担？","改命点":"在女教皇觉醒协助新岛真作出与原经历不同的选择，追踪「琼安」相关的后果。","开场白":"新岛真在此。有人托我追踪殿堂内消失的秘宝。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"布奇丸文具袋","落点":"行囊","品阶":"白","说明":"新岛真带在身边的布奇丸文具袋，留作两界相识的纪念。","出处":"女神异闻录5"},{"名称":"学生会复习提纲","落点":"行囊","品阶":"黄","说明":"来自女神异闻录5的实物，新岛真已示范过用法，可在旅途中取用。","出处":"女神异闻录5"},{"名称":"合气道受身练习垫","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"女神异闻录5"},{"名称":"琼安机车冲阵法","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"女神异闻录5"}]},{"成员ID":"0a285af88a67","姓名":"明智吾郎","群昵称":"明智吾郎","世界":"女神异闻录5","部":"女神异闻录5","战力":32000,"时间点":"侦探王子活跃期","处境":"明智吾郎刚听说有人准备追踪殿堂内消失的秘宝，决定先核实细节再表态。","专长":"罗宾汉","性格":"骄傲敏感","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"追踪殿堂内消失的秘宝的委托是真是假，谁有办法验明？","改命点":"在侦探王子活跃期协助明智吾郎作出与原经历不同的选择，追踪「罗宾汉」相关的后果。","开场白":"我叫明智吾郎。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"侦探王子签名照","落点":"辅助职业","品阶":"白","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"女神异闻录5"},{"名称":"吉祥寺飞镖组","落点":"行囊","品阶":"黄","说明":"明智吾郎带在身边的吉祥寺飞镖组，留作两界相识的纪念。","出处":"女神异闻录5"},{"名称":"台球落袋推演题","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"女神异闻录5"},{"名称":"证词交叉推理课","落点":"辅助职业","品阶":"红","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"女神异闻录5"}]},{"成员ID":"881ab21022b1","姓名":"雨宫莲","群昵称":"雨宫莲","世界":"女神异闻录5","部":"女神异闻录5","战力":400000,"时间点":"怪盗团团长","处境":"雨宫莲刚听说有人准备追踪殿堂内消失的秘宝，决定先核实细节再表态。","专长":"亚森","性格":"沉着叛逆","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"追踪殿堂内消失的秘宝的委托是真是假，谁有办法验明？","改命点":"在怪盗团团长协助雨宫莲作出与原经历不同的选择，追踪「亚森」相关的后果。","开场白":"雨宫莲。先别急着说我是谁。群里有几个人听过「亚森」？","封口":"散修","红包":[{"名称":"卢布朗围裙","落点":"行囊","品阶":"黄","说明":"雨宫莲托群友收下的卢布朗围裙，可作行旅之用或换取当地物资。","出处":"女神异闻录5"},{"名称":"怪盗预告信纸","落点":"行囊","品阶":"紫","说明":"雨宫莲带在身边的怪盗预告信纸，留作两界相识的纪念。","出处":"女神异闻录5"},{"名称":"潜入道具制作台","落点":"辅助职业","品阶":"紫","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"女神异闻录5"},{"名称":"人格面具切换战术","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"女神异闻录5"}]},{"成员ID":"f1f94aaf960d","姓名":"不二咲千寻","群昵称":"不二咲千寻","世界":"弹丸论破","部":"弹丸论破","战力":8,"时间点":"学园入学","处境":"不二咲千寻打算纠正一份自相矛盾的证词，正在安排接应的人手。","专长":"程序员","性格":"腼腆坚韧","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起纠正一份自相矛盾的证词。","改命点":"在学园入学协助不二咲千寻作出与原经历不同的选择，追踪「程序员」相关的后果。","开场白":"不二咲千寻在此。我这边正要纠正一份自相矛盾的证词。谁有类似的经验？","封口":"散修","红包":[{"名称":"机房键帽挂件","落点":"行囊","品阶":"白","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"弹丸论破"},{"名称":"键盘指法小游戏","落点":"行囊","品阶":"白","说明":"来自弹丸论破的实物，不二咲千寻已示范过用法，可在旅途中取用。","出处":"弹丸论破"},{"名称":"课表整理程序","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"弹丸论破"},{"名称":"对话伙伴原型程序","落点":"行囊","品阶":"紫","说明":"不二咲千寻托群友收下的对话伙伴原型程序，可作行旅之用或换取当地物资。","出处":"弹丸论破"}]},{"成员ID":"8405040a858c","姓名":"舞园沙耶香","群昵称":"舞园沙耶香","世界":"弹丸论破","部":"弹丸论破","战力":8,"时间点":"稽古间练习","处境":"舞园沙耶香刚听说有人准备纠正一份自相矛盾的证词，决定先核实细节再表态。","专长":"偶像歌手","性格":"体贴敏感","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"纠正一份自相矛盾的证词的委托是真是假，谁有办法验明？","改命点":"在稽古间练习协助舞园沙耶香作出与原经历不同的选择，追踪「偶像歌手」相关的后果。","开场白":"我叫舞园沙耶香。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"偶像组合应援扇","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"弹丸论破"},{"名称":"排练室节拍带","落点":"行囊","品阶":"白","说明":"舞园沙耶香带在身边的排练室节拍带，留作两界相识的纪念。","出处":"弹丸论破"},{"名称":"五人队形走位图","落点":"辅助职业","品阶":"黄","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"弹丸论破"},{"名称":"现场演唱换气课","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"弹丸论破"}]},{"成员ID":"e90ab0ba5230","姓名":"叶隐康比吕","群昵称":"叶隐康比吕","世界":"弹丸论破","部":"弹丸论破","战力":8,"时间点":"占卜营业","处境":"叶隐康比吕想用占卜摊折扣券交换异界见闻。","专长":"占卜师","性格":"散漫胆小","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「纠正一份自相矛盾的证词」这样的难题。","改命点":"在占卜营业协助叶隐康比吕作出与原经历不同的选择，追踪「占卜师」相关的后果。","开场白":"叶隐康比吕在此。先送个见面礼如何？我这里还有占卜摊折扣券，想换个异界故事。","封口":"散修","红包":[{"名称":"占卜摊折扣券","落点":"行囊","品阶":"白","说明":"叶隐康比吕带在身边的占卜摊折扣券，留作两界相识的纪念。","出处":"弹丸论破"},{"名称":"水晶球绒布垫","落点":"行囊","品阶":"白","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"弹丸论破"},{"名称":"三成灵验签筒","落点":"行囊","品阶":"黄","说明":"叶隐康比吕带在身边的三成灵验签筒，留作两界相识的纪念。","出处":"弹丸论破"},{"名称":"直觉占卜摆摊指南","落点":"精神力","品阶":"紫","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"弹丸论破"}]},{"成员ID":"cace3885d6aa","姓名":"苗木诚","群昵称":"苗木诚","世界":"弹丸论破","部":"弹丸论破","战力":8,"时间点":"学级裁判初期","处境":"苗木诚收到了没有署名的旧信，信里提到了「幸运」。","专长":"幸运","性格":"乐观坚定","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去纠正一份自相矛盾的证词的信，为何带着旧识的记号？","改命点":"在学级裁判初期协助苗木诚作出与原经历不同的选择，追踪「幸运」相关的后果。","开场白":"诸位可以叫我苗木诚。我只问一句，若有人请你纠正一份自相矛盾的证词，你会先做什么？","封口":"散修","红包":[{"名称":"入学抽选纪念票","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"弹丸论破"},{"名称":"裁判席铅笔","落点":"行囊","品阶":"白","说明":"苗木诚托群友收下的裁判席铅笔，可作行旅之用或换取当地物资。","出处":"弹丸论破"},{"名称":"证言要点索引卡","落点":"行囊","品阶":"黄","说明":"来自弹丸论破的实物，苗木诚已示范过用法，可在旅途中取用。","出处":"弹丸论破"},{"名称":"言弹反驳练习题","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"弹丸论破"}]},{"成员ID":"cc27f0295fef","姓名":"雾切响子","群昵称":"雾切响子","世界":"弹丸论破","部":"弹丸论破","战力":8,"时间点":"校园调查中","处境":"雾切响子刚听说有人准备纠正一份自相矛盾的证词，决定先核实细节再表态。","专长":"侦探","性格":"冷静敏锐","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"纠正一份自相矛盾的证词的委托是真是假，谁有办法验明？","改命点":"在校园调查中协助雾切响子作出与原经历不同的选择，追踪「侦探」相关的后果。","开场白":"我叫雾切响子。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"侦探用皮手套","落点":"行囊","品阶":"白","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"弹丸论破"},{"名称":"现场尺寸标尺","落点":"行囊","品阶":"白","说明":"雾切响子带在身边的现场尺寸标尺，留作两界相识的纪念。","出处":"弹丸论破"},{"名称":"线索时间轴模板","落点":"行囊","品阶":"黄","说明":"来自弹丸论破的实物，雾切响子已示范过用法，可在旅途中取用。","出处":"弹丸论破"},{"名称":"密室矛盾推演题","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"弹丸论破"}]},{"成员ID":"1d5da00e164b","姓名":"十神白夜","群昵称":"十神白夜","世界":"弹丸论破","部":"弹丸论破","战力":8,"时间点":"十神家继承人","处境":"十神白夜手上有两条互相矛盾的消息，眼下只能确认一件事，需要纠正一份自相矛盾的证词。","专长":"贵公子","性格":"高傲理性","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要纠正一份自相矛盾的证词，最坏的代价由谁承担？","改命点":"在十神家继承人协助十神白夜作出与原经历不同的选择，追踪「贵公子」相关的后果。","开场白":"十神白夜在此。有人托我纠正一份自相矛盾的证词。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"财阀定制领带夹","落点":"行囊","品阶":"白","说明":"来自弹丸论破的实物，十神白夜已示范过用法，可在旅途中取用。","出处":"弹丸论破"},{"名称":"私藏初版推理小说","落点":"辅助职业","品阶":"白","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"弹丸论破"},{"名称":"企业并购桌游","落点":"行囊","品阶":"黄","说明":"十神白夜带在身边的企业并购桌游，留作两界相识的纪念。","出处":"弹丸论破"},{"名称":"继承人谈判演练课","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"弹丸论破"}]},{"成员ID":"690fe507efb8","姓名":"朝日奈葵","群昵称":"朝日奈葵","世界":"弹丸论破","部":"弹丸论破","战力":60,"时间点":"游泳训练中","处境":"朝日奈葵想用蜂蜜甜甜圈交换异界见闻。","专长":"游泳健将","性格":"热情直率","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「纠正一份自相矛盾的证词」这样的难题。","改命点":"在游泳训练中协助朝日奈葵作出与原经历不同的选择，追踪「游泳健将」相关的后果。","开场白":"朝日奈葵在此。先送个见面礼如何？我这里还有蜂蜜甜甜圈，想换个异界故事。","封口":"散修","红包":[{"名称":"蜂蜜甜甜圈","落点":"行囊","品阶":"白","说明":"朝日奈葵托群友收下的蜂蜜甜甜圈，可作行旅之用或换取当地物资。","出处":"弹丸论破"},{"名称":"泳镜防雾剂","落点":"行囊","品阶":"白","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"弹丸论破"},{"名称":"泳池转身节拍表","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"弹丸论破"},{"名称":"自由泳冲刺换气法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"弹丸论破"}]},{"成员ID":"5d3a867b1555","姓名":"大和田纹土","群昵称":"大和田纹土","世界":"弹丸论破","部":"弹丸论破","战力":60,"时间点":"暴走族总长","处境":"大和田纹土刚听说有人准备纠正一份自相矛盾的证词，决定先核实细节再表态。","专长":"暴走族总长","性格":"暴躁重义","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"纠正一份自相矛盾的证词的委托是真是假，谁有办法验明？","改命点":"在暴走族总长协助大和田纹土作出与原经历不同的选择，追踪「暴走族总长」相关的后果。","开场白":"我叫大和田纹土。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"钻石纹章布贴","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"弹丸论破"},{"名称":"发型定型膏","落点":"行囊","品阶":"白","说明":"大和田纹土托群友收下的发型定型膏，可作行旅之用或换取当地物资。","出处":"弹丸论破"},{"名称":"机车链条养护箱","落点":"行囊","品阶":"黄","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"弹丸论破"},{"名称":"暴走族编队骑行法","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"弹丸论破"}]},{"成员ID":"847c4d9f2dd1","姓名":"战刃骸","群昵称":"战刃骸","世界":"弹丸论破","部":"弹丸论破","战力":300,"时间点":"雇佣兵时期","处境":"战刃骸打算纠正一份自相矛盾的证词，正在安排接应的人手。","专长":"军人","性格":"寡言忠诚","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起纠正一份自相矛盾的证词。","改命点":"在雇佣兵时期协助战刃骸作出与原经历不同的选择，追踪「军人」相关的后果。","开场白":"战刃骸在此。我这边正要纠正一份自相矛盾的证词。谁有类似的经验？","封口":"散修","红包":[{"名称":"芬里尔狼徽章","落点":"行囊","品阶":"白","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"弹丸论破"},{"名称":"行军靴防磨衬","落点":"行囊","品阶":"黄","说明":"战刃骸带在身边的行军靴防磨衬，留作两界相识的纪念。","出处":"弹丸论破"},{"名称":"野外定向地图","落点":"行囊","品阶":"黄","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"弹丸论破"},{"名称":"佣兵负重行军课","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"弹丸论破"}]},{"成员ID":"27561a72673e","姓名":"大神樱","群昵称":"大神樱","世界":"弹丸论破","部":"弹丸论破","战力":300,"时间点":"格斗巅峰期","处境":"大神樱收到了没有署名的旧信，信里提到了「格斗家」。","专长":"格斗家","性格":"刚毅温厚","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去纠正一份自相矛盾的证词的信，为何带着旧识的记号？","改命点":"在格斗巅峰期协助大神樱作出与原经历不同的选择，追踪「格斗家」相关的后果。","开场白":"大神樱。这封信提到了「格斗家」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"训练用蛋白饮料","落点":"行囊","品阶":"白","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"弹丸论破"},{"名称":"道场负重护腕","落点":"行囊","品阶":"黄","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"弹丸论破"},{"名称":"站桩呼吸法","落点":"功法","品阶":"黄","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"弹丸论破"},{"名称":"大神流徒手格斗型","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"弹丸论破"}]},{"成员ID":"d39c0e8cc127","姓名":"穆念慈","群昵称":"穆念慈","世界":"射雕英雄传","部":"射雕英雄传","战力":60,"时间点":"比武招亲后","处境":"有人借「比武招亲」的名头发布消息，穆念慈正追查源头。","专长":"比武招亲","性格":"刚烈痴情","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于追回送往襄阳的军粮，第一份消息是谁传出的？","改命点":"在比武招亲后协助穆念慈作出与原经历不同的选择，追踪「比武招亲」相关的后果。","开场白":"诸位可以叫我穆念慈。我只问一句，若有人请你追回送往襄阳的军粮，你会先做什么？","封口":"散修","红包":[{"名称":"招亲擂台绣球","落点":"行囊","品阶":"白","说明":"穆念慈带在身边的招亲擂台绣球，留作两界相识的纪念。","出处":"射雕英雄传"},{"名称":"走江湖的跌打膏","落点":"行囊","品阶":"白","说明":"来自射雕英雄传的实物，穆念慈已示范过用法，可在旅途中取用。","出处":"射雕英雄传"},{"名称":"杨家枪拦拿扎","落点":"行囊","品阶":"黄","说明":"穆念慈带在身边的杨家枪拦拿扎，留作两界相识的纪念。","出处":"射雕英雄传"},{"名称":"逍遥游之燕双飞","落点":"功法","品阶":"紫","说明":"轻纵换步后双掌齐出，以左右虚实变化扰乱对方的招架。","出处":"射雕英雄传"}]},{"成员ID":"c363541647af","姓名":"杨康","群昵称":"杨康","世界":"射雕英雄传","部":"射雕英雄传","战力":60,"时间点":"赵王府习武","处境":"杨康手上有两条互相矛盾的消息，眼下只能确认一件事，需要追回送往襄阳的军粮。","专长":"小王爷","性格":"贪恋权势","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要追回送往襄阳的军粮，最坏的代价由谁承担？","改命点":"在赵王府习武协助杨康作出与原经历不同的选择，追踪「小王爷」相关的后果。","开场白":"杨康在此。有人托我追回送往襄阳的军粮。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"王府金丝马鞭","落点":"行囊","品阶":"白","说明":"杨康带在身边的王府金丝马鞭，留作两界相识的纪念。","出处":"射雕英雄传"},{"名称":"赵府练爪铜球","落点":"行囊","品阶":"白","说明":"杨康带在身边的赵府练爪铜球，留作两界相识的纪念。","出处":"射雕英雄传"},{"名称":"全真剑法起手式","落点":"功法","品阶":"黄","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"射雕英雄传"},{"名称":"梅门三指锁腕式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"射雕英雄传"}]},{"成员ID":"8112c59fbb89","姓名":"柯镇恶","群昵称":"柯镇恶","世界":"射雕英雄传","部":"射雕英雄传","战力":300,"时间点":"江南七怪授徒","处境":"柯镇恶打算追回送往襄阳的军粮，正在安排接应的人手。","专长":"铁菱","性格":"嫉恶如仇","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起追回送往襄阳的军粮。","改命点":"在江南七怪授徒协助柯镇恶作出与原经历不同的选择，追踪「铁菱」相关的后果。","开场白":"柯镇恶在此。我这边正要追回送往襄阳的军粮。谁有类似的经验？","封口":"散修","红包":[{"名称":"伏魔杖铁箍","落点":"行囊","品阶":"白","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"射雕英雄传"},{"名称":"无毒铁菱子","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"射雕英雄传"},{"名称":"听骰辨点法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"射雕英雄传"},{"名称":"伏魔杖法听风阵","落点":"天赋能力","品阶":"紫","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"射雕英雄传"}]},{"成员ID":"ff305f672e69","姓名":"丘处机","群昵称":"丘处机","世界":"射雕英雄传","部":"射雕英雄传","战力":300,"时间点":"全真教行道","处境":"丘处机刚听说有人准备追回送往襄阳的军粮，决定先核实细节再表态。","专长":"长春子","性格":"刚直性急","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"追回送往襄阳的军粮的委托是真是假，谁有办法验明？","改命点":"在全真教行道协助丘处机作出与原经历不同的选择，追踪「长春子」相关的后果。","开场白":"我叫丘处机。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"长春观素斋饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"射雕英雄传"},{"名称":"雪地运功步诀","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"射雕英雄传"},{"名称":"全真剑法定阳针","落点":"功法","品阶":"黄","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"射雕英雄传"},{"名称":"金雁功登阶诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"射雕英雄传"}]},{"成员ID":"9edda83aa350","姓名":"黄蓉","群昵称":"黄蓉","世界":"射雕英雄传","部":"射雕英雄传","战力":300,"时间点":"丐帮接掌前","处境":"黄蓉刚听说有人准备追回送往襄阳的军粮，决定先核实细节再表态。","专长":"打狗棒法","性格":"聪慧机敏","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"追回送往襄阳的军粮的委托是真是假，谁有办法验明？","改命点":"在丐帮接掌前协助黄蓉作出与原经历不同的选择，追踪「打狗棒法」相关的后果。","开场白":"黄蓉。先别急着说我是谁。群里有几个人听过「打狗棒法」？","封口":"散修","红包":[{"名称":"叫花鸡荷叶包","落点":"行囊","品阶":"白","说明":"黄蓉带在身边的叫花鸡荷叶包，留作两界相识的纪念。","出处":"射雕英雄传"},{"名称":"玉笛谁家听落梅食谱","落点":"辅助职业","品阶":"黄","说明":"分列备料与下锅次序，照方练习可还原当地风味。","出处":"射雕英雄传"},{"名称":"软猬甲编刺样片","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"射雕英雄传"},{"名称":"兰花拂穴手","落点":"功法","品阶":"紫","说明":"用兰花指虚晃掩住落点，先练认穴，再以轻劲截住对手的动作。","出处":"射雕英雄传"}]},{"成员ID":"5104e87a9afd","姓名":"梅超风","群昵称":"梅超风","世界":"射雕英雄传","部":"射雕英雄传","战力":300,"时间点":"九阴白骨爪成形","处境":"梅超风打算追回送往襄阳的军粮，正在安排接应的人手。","专长":"九阴白骨爪","性格":"狠辣重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起追回送往襄阳的军粮。","改命点":"在九阴白骨爪成形协助梅超风作出与原经历不同的选择，追踪「九阴白骨爪」相关的后果。","开场白":"梅超风在此。我这边正要追回送往襄阳的军粮。谁有类似的经验？","封口":"散修","红包":[{"名称":"黑风崖护指套","落点":"行囊","品阶":"白","说明":"梅超风带在身边的黑风崖护指套，留作两界相识的纪念。","出处":"射雕英雄传"},{"名称":"五孔练爪木桩","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"射雕英雄传"},{"名称":"银鞭夜战圈法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"射雕英雄传"},{"名称":"九阴白骨爪分筋式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"射雕英雄传"}]},{"成员ID":"f8b4c33f290c","姓名":"郭靖","群昵称":"郭靖","世界":"射雕英雄传","部":"射雕英雄传","战力":3200,"时间点":"降龙十八掌大成","处境":"有人借「降龙十八掌」的名头发布消息，郭靖正追查源头。","专长":"降龙十八掌","性格":"敦厚守义","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于追回送往襄阳的军粮，第一份消息是谁传出的？","改命点":"在降龙十八掌大成协助郭靖作出与原经历不同的选择，追踪「降龙十八掌」相关的后果。","开场白":"我叫郭靖。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"蒙古硬弓扳指","落点":"行囊","品阶":"白","说明":"郭靖带在身边的蒙古硬弓扳指，留作两界相识的纪念。","出处":"射雕英雄传"},{"名称":"双雕唤哨","落点":"行囊","品阶":"黄","说明":"来自射雕英雄传的实物，郭靖已示范过用法，可在旅途中取用。","出处":"射雕英雄传"},{"名称":"马背连珠箭术","落点":"功法","品阶":"黄","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"射雕英雄传"},{"名称":"降龙十八掌之见龙在田","落点":"功法","品阶":"紫","说明":"以掌护住身前一线，接住冲击后借实地发力稳住同伴。","出处":"射雕英雄传"}]},{"成员ID":"4ff14c02bdbc","姓名":"黄药师","群昵称":"黄药师","世界":"射雕英雄传","部":"射雕英雄传","战力":3200,"时间点":"桃花岛岛主","处境":"黄药师手上有两条互相矛盾的消息，眼下只能确认一件事，需要追回送往襄阳的军粮。","专长":"弹指神通","性格":"孤傲不羁","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要追回送往襄阳的军粮，最坏的代价由谁承担？","改命点":"在桃花岛岛主协助黄药师作出与原经历不同的选择，追踪「弹指神通」相关的后果。","开场白":"诸位可以叫我黄药师。我只问一句，若有人请你追回送往襄阳的军粮，你会先做什么？","封口":"散修","红包":[{"名称":"桃花岛碧桃酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"射雕英雄传"},{"名称":"九花玉露丸","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"射雕英雄传"},{"名称":"桃林奇门布阵图","落点":"辅助职业","品阶":"黄","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"射雕英雄传"},{"名称":"弹指神通飞石诀","落点":"天赋能力","品阶":"紫","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"射雕英雄传"}]},{"成员ID":"2863729ae657","姓名":"洪七公","群昵称":"洪七公","世界":"射雕英雄传","部":"射雕英雄传","战力":3200,"时间点":"丐帮帮主","处境":"洪七公打算追回送往襄阳的军粮，正在安排接应的人手。","专长":"丐帮帮主","性格":"贪吃仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起追回送往襄阳的军粮。","改命点":"在丐帮帮主协助洪七公作出与原经历不同的选择，追踪「丐帮帮主」相关的后果。","开场白":"洪七公在此。我这边正要追回送往襄阳的军粮。谁有类似的经验？","封口":"散修","红包":[{"名称":"酒葫芦里的陈酿","落点":"行囊","品阶":"白","说明":"来自射雕英雄传的实物，洪七公已示范过用法，可在旅途中取用。","出处":"射雕英雄传"},{"名称":"莲花落暗语","落点":"辅助职业","品阶":"黄","说明":"收有几组相似记号的区别，解读同源消息时可交叉比对。","出处":"射雕英雄传"},{"名称":"逍遥游拳之沿门托钵","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"射雕英雄传"},{"名称":"降龙十八掌之亢龙有悔","落点":"功法","品阶":"紫","说明":"掌力送出仍须留下回旋余地，先学收劲，再求刚猛。","出处":"射雕英雄传"}]},{"成员ID":"1a96514ece3c","姓名":"欧阳锋","群昵称":"欧阳锋","世界":"射雕英雄传","部":"射雕英雄传","战力":3200,"时间点":"白驼山庄庄主","处境":"欧阳锋刚听说有人准备追回送往襄阳的军粮，决定先核实细节再表态。","专长":"蛤蟆功","性格":"狠绝好胜","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"追回送往襄阳的军粮的委托是真是假，谁有办法验明？","改命点":"在白驼山庄庄主协助欧阳锋作出与原经历不同的选择，追踪「蛤蟆功」相关的后果。","开场白":"我叫欧阳锋。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"白驼山驼乳干","落点":"行囊","品阶":"白","说明":"欧阳锋带在身边的白驼山驼乳干，留作两界相识的纪念。","出处":"射雕英雄传"},{"名称":"驱蛇铁哨","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"射雕英雄传"},{"名称":"灵蛇拳绕臂式","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"射雕英雄传"},{"名称":"蛤蟆功蓄劲诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"射雕英雄传"}]},{"成员ID":"5be22b090ea4","姓名":"公孙绿萼","群昵称":"公孙绿萼","世界":"神雕侠侣","部":"神雕侠侣","战力":60,"时间点":"绝情谷相逢","处境":"公孙绿萼想用绝情谷素丹糕交换异界见闻。","专长":"绝情谷","性格":"善良专情","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「保护驿道旁的百姓」这样的难题。","改命点":"在绝情谷相逢协助公孙绿萼作出与原经历不同的选择，追踪「绝情谷」相关的后果。","开场白":"公孙绿萼在此。先送个见面礼如何？我这里还有绝情谷素丹糕，想换个异界故事。","封口":"散修","红包":[{"名称":"绝情谷素丹糕","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"神雕侠侣"},{"名称":"绝情谷水仙球茎","落点":"行囊","品阶":"白","说明":"来自神雕侠侣的实物，公孙绿萼已示范过用法，可在旅途中取用。","出处":"神雕侠侣"},{"名称":"情花丛采摘图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"神雕侠侣"},{"名称":"渔网阵脱困步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"神雕侠侣"}]},{"成员ID":"f084aaea7707","姓名":"郭芙","群昵称":"郭芙","世界":"神雕侠侣","部":"神雕侠侣","战力":60,"时间点":"襄阳学艺后","处境":"郭芙收到了没有署名的旧信，信里提到了「郭家长女」。","专长":"郭家长女","性格":"骄纵好强","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去保护驿道旁的百姓的信，为何带着旧识的记号？","改命点":"在襄阳学艺后协助郭芙作出与原经历不同的选择，追踪「郭家长女」相关的后果。","开场白":"郭芙。这封信提到了「郭家长女」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"襄阳绣花鞍垫","落点":"行囊","品阶":"白","说明":"郭芙带在身边的襄阳绣花鞍垫，留作两界相识的纪念。","出处":"神雕侠侣"},{"名称":"白雕护爪皮绊","落点":"行囊","品阶":"白","说明":"郭芙带在身边的白雕护爪皮绊，留作两界相识的纪念。","出处":"神雕侠侣"},{"名称":"桃花岛落英剑式","落点":"功法","品阶":"黄","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"神雕侠侣"},{"名称":"双雕合围驭鸟哨谱","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"神雕侠侣"}]},{"成员ID":"3a3972295ae3","姓名":"陆无双","群昵称":"陆无双","世界":"神雕侠侣","部":"神雕侠侣","战力":60,"时间点":"江湖行走","处境":"有人借「银弧刀」的名头发布消息，陆无双正追查源头。","专长":"银弧刀","性格":"泼辣倔强","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于保护驿道旁的百姓，第一份消息是谁传出的？","改命点":"在江湖行走协助陆无双作出与原经历不同的选择，追踪「银弧刀」相关的后果。","开场白":"我叫陆无双。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"银弧刀流苏","落点":"行囊","品阶":"白","说明":"陆无双托群友收下的银弧刀流苏，可作行旅之用或换取当地物资。","出处":"神雕侠侣"},{"名称":"跛足软底靴样","落点":"行囊","品阶":"白","说明":"陆无双带在身边的跛足软底靴样，留作两界相识的纪念。","出处":"神雕侠侣"},{"名称":"赤练门避针诀","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"神雕侠侣"},{"名称":"银弧刀贴地回锋","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"神雕侠侣"}]},{"成员ID":"213fea224544","姓名":"程英","群昵称":"程英","世界":"神雕侠侣","部":"神雕侠侣","战力":60,"时间点":"黄药师门下初成","处境":"程英手上有两条互相矛盾的消息，眼下只能确认一件事，需要保护驿道旁的百姓。","专长":"玉箫","性格":"温婉克制","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要保护驿道旁的百姓，最坏的代价由谁承担？","改命点":"在黄药师门下初成协助程英作出与原经历不同的选择，追踪「玉箫」相关的后果。","开场白":"程英在此。有人托我保护驿道旁的百姓。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"青衫布面具","落点":"行囊","品阶":"白","说明":"程英托群友收下的青衫布面具，可作行旅之用或换取当地物资。","出处":"神雕侠侣"},{"名称":"玉箫渡口小调","落点":"行囊","品阶":"白","说明":"标出了可供停驻的地点与险处，出发前须核对沿途变化。","出处":"神雕侠侣"},{"名称":"桃花阵辨路诀","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"神雕侠侣"},{"名称":"玉箫剑法箫史乘龙","落点":"功法","品阶":"紫","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"神雕侠侣"}]},{"成员ID":"35bd9f0c8575","姓名":"郭襄","群昵称":"郭襄","世界":"神雕侠侣","部":"神雕侠侣","战力":300,"时间点":"风陵渡相逢","处境":"郭襄打算保护驿道旁的百姓，正在安排接应的人手。","专长":"小东邪","性格":"洒脱多情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起保护驿道旁的百姓。","改命点":"在风陵渡相逢协助郭襄作出与原经历不同的选择，追踪「小东邪」相关的后果。","开场白":"诸位可以叫我郭襄。我只问一句，若有人请你保护驿道旁的百姓，你会先做什么？","封口":"散修","红包":[{"名称":"风陵渡烧酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"神雕侠侣"},{"名称":"风雪行旅貂裘帽","落点":"行囊","品阶":"黄","说明":"来自神雕侠侣的实物，郭襄已示范过用法，可在旅途中取用。","出处":"神雕侠侣"},{"名称":"江湖异士行踪图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"神雕侠侣"},{"名称":"郭家双雕传书哨诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"神雕侠侣"}]},{"成员ID":"b5eae2605dcb","姓名":"李莫愁","群昵称":"李莫愁","世界":"神雕侠侣","部":"神雕侠侣","战力":300,"时间点":"赤练仙子时期","处境":"李莫愁刚听说有人准备保护驿道旁的百姓，决定先核实细节再表态。","专长":"冰魄银针","性格":"偏激痴情","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"保护驿道旁的百姓的委托是真是假，谁有办法验明？","改命点":"在赤练仙子时期协助李莫愁作出与原经历不同的选择，追踪「冰魄银针」相关的后果。","开场白":"我叫李莫愁。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"赤练拂尘丝","落点":"行囊","品阶":"白","说明":"李莫愁托群友收下的赤练拂尘丝，可作行旅之用或换取当地物资。","出处":"神雕侠侣"},{"名称":"冰魄银针解药","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"神雕侠侣"},{"名称":"三无三不手连环式","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"神雕侠侣"},{"名称":"五毒神掌辨伤诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"神雕侠侣"}]},{"成员ID":"b2ba0c28071f","姓名":"小龙女","群昵称":"小龙女","世界":"神雕侠侣","部":"神雕侠侣","战力":3200,"时间点":"玉女心经大成","处境":"小龙女刚听说有人准备保护驿道旁的百姓，决定先核实细节再表态。","专长":"玉女心经","性格":"清冷率真","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"保护驿道旁的百姓的委托是真是假，谁有办法验明？","改命点":"在玉女心经大成协助小龙女作出与原经历不同的选择，追踪「玉女心经」相关的后果。","开场白":"小龙女。先别急着说我是谁。群里有几个人听过「玉女心经」？","封口":"散修","红包":[{"名称":"古墓玉蜂浆","落点":"行囊","品阶":"白","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"神雕侠侣"},{"名称":"白绸金铃坠","落点":"行囊","品阶":"黄","说明":"小龙女托群友收下的白绸金铃坠，可作行旅之用或换取当地物资。","出处":"神雕侠侣"},{"名称":"捕雀功围雀法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"神雕侠侣"},{"名称":"玉女素心双剑合击诀","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"神雕侠侣"}]},{"成员ID":"d18a9e43c9e7","姓名":"金轮法王","群昵称":"金轮法王","世界":"神雕侠侣","部":"神雕侠侣","战力":3200,"时间点":"龙象般若功大成","处境":"金轮法王收到了没有署名的旧信，信里提到了「龙象般若功」。","专长":"龙象般若功","性格":"自负惜才","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去保护驿道旁的百姓的信，为何带着旧识的记号？","改命点":"在龙象般若功大成协助金轮法王作出与原经历不同的选择，追踪「龙象般若功」相关的后果。","开场白":"金轮法王。这封信提到了「龙象般若功」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"藏地酥油茶砖","落点":"行囊","品阶":"白","说明":"金轮法王带在身边的藏地酥油茶砖，留作两界相识的纪念。","出处":"神雕侠侣"},{"名称":"五轮练功石环","落点":"行囊","品阶":"黄","说明":"金轮法王带在身边的五轮练功石环，留作两界相识的纪念。","出处":"神雕侠侣"},{"名称":"五轮大转回旋式","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"神雕侠侣"},{"名称":"龙象般若功初层","落点":"行囊","品阶":"紫","说明":"来自神雕侠侣的实物，金轮法王已示范过用法，可在旅途中取用。","出处":"神雕侠侣"}]},{"成员ID":"f267518d4072","姓名":"周伯通","群昵称":"周伯通","世界":"神雕侠侣","部":"神雕侠侣","战力":3200,"时间点":"百花谷隐居","处境":"周伯通想用百花谷蜂蜜交换异界见闻。","专长":"左右互搏","性格":"贪玩好奇","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「保护驿道旁的百姓」这样的难题。","改命点":"在百花谷隐居协助周伯通作出与原经历不同的选择，追踪「左右互搏」相关的后果。","开场白":"我叫周伯通。你们那里的规矩听着倒新鲜，我也拿件趣事来换。","封口":"散修","红包":[{"名称":"百花谷蜂蜜","落点":"行囊","品阶":"白","说明":"周伯通托群友收下的百花谷蜂蜜，可作行旅之用或换取当地物资。","出处":"神雕侠侣"},{"名称":"两手画圆方的沙盘","落点":"行囊","品阶":"黄","说明":"周伯通托群友收下的两手画圆方的沙盘，可作行旅之用或换取当地物资。","出处":"神雕侠侣"},{"名称":"空明拳以虚胜实诀","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"神雕侠侣"},{"名称":"左右互搏分心法","落点":"功法","品阶":"紫","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"神雕侠侣"}]},{"成员ID":"769cb9d134ea","姓名":"杨过","群昵称":"杨过","世界":"神雕侠侣","部":"神雕侠侣","战力":4500,"时间点":"断臂重剑大成","处境":"杨过手上有两条互相矛盾的消息，眼下只能确认一件事，需要保护驿道旁的百姓。","专长":"玄铁重剑","性格":"狂放深情","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要保护驿道旁的百姓，最坏的代价由谁承担？","改命点":"在断臂重剑大成协助杨过作出与原经历不同的选择，追踪「黯然销魂掌」相关的后果。","开场白":"杨过在此。有人托我保护驿道旁的百姓。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"神雕谷山果","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"神雕侠侣"},{"名称":"断袖束肩革带","落点":"行囊","品阶":"黄","说明":"杨过带在身边的断袖束肩革带，留作两界相识的纪念。","出处":"神雕侠侣"},{"名称":"山洪练剑铁尺","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"神雕侠侣"},{"名称":"玄铁重剑无锋诀","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"神雕侠侣"}]},{"成员ID":"d922fe64c9cf","姓名":"小昭","群昵称":"小昭","世界":"倚天屠龙记","部":"倚天屠龙记","战力":60,"时间点":"光明顶侍奉","处境":"小昭手上有两条互相矛盾的消息，眼下只能确认一件事，需要查明冰火岛传信者的下落。","专长":"波斯圣女","性格":"体贴隐忍","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要查明冰火岛传信者的下落，最坏的代价由谁承担？","改命点":"在光明顶侍奉协助小昭作出与原经历不同的选择，追踪「波斯圣女」相关的后果。","开场白":"小昭在此。有人托我查明冰火岛传信者的下落。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"波斯石榴糖","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"倚天屠龙记"},{"名称":"明教灯芯绳","落点":"行囊","品阶":"白","说明":"小昭托群友收下的明教灯芯绳，可作行旅之用或换取当地物资。","出处":"倚天屠龙记"},{"名称":"地道岔口记号图","落点":"辅助职业","品阶":"黄","说明":"收有几组相似记号的区别，解读同源消息时可交叉比对。","出处":"倚天屠龙记"},{"名称":"波斯经文译字表","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"倚天屠龙记"}]},{"成员ID":"a9faf1146f3d","姓名":"赵敏","群昵称":"赵敏","世界":"倚天屠龙记","部":"倚天屠龙记","战力":60,"时间点":"绿柳山庄设局","处境":"赵敏刚听说有人准备查明冰火岛传信者的下落，决定先核实细节再表态。","专长":"绍敏郡主","性格":"果决多谋","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查明冰火岛传信者的下落的委托是真是假，谁有办法验明？","改命点":"在绿柳山庄设局协助赵敏作出与原经历不同的选择，追踪「绍敏郡主」相关的后果。","开场白":"诸位可以叫我赵敏。我只问一句，若有人请你查明冰火岛传信者的下落，你会先做什么？","封口":"散修","红包":[{"名称":"绿柳庄新茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"倚天屠龙记"},{"名称":"郡主描金折扇","落点":"行囊","品阶":"白","说明":"赵敏带在身边的郡主描金折扇，留作两界相识的纪念。","出处":"倚天屠龙记"},{"名称":"十香软筋散解药","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"倚天屠龙记"},{"名称":"王府诸家剑招拆解图","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"倚天屠龙记"}]},{"成员ID":"2d4175ad6ec1","姓名":"殷离","群昵称":"殷离","世界":"倚天屠龙记","部":"倚天屠龙记","战力":60,"时间点":"千蛛万毒手初成","处境":"殷离刚听说有人准备查明冰火岛传信者的下落，决定先核实细节再表态。","专长":"千蛛万毒手","性格":"倔强敏感","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查明冰火岛传信者的下落的委托是真是假，谁有办法验明？","改命点":"在千蛛万毒手初成协助殷离作出与原经历不同的选择，追踪「千蛛万毒手」相关的后果。","开场白":"殷离。先别急着说我是谁。群里有几个人听过「千蛛万毒手」？","封口":"散修","红包":[{"名称":"海岛贝壳串","落点":"行囊","品阶":"白","说明":"殷离托群友收下的海岛贝壳串，可作行旅之用或换取当地物资。","出处":"倚天屠龙记"},{"名称":"小金蛛竹匣","落点":"行囊","品阶":"白","说明":"殷离托群友收下的小金蛛竹匣，可作行旅之用或换取当地物资。","出处":"倚天屠龙记"},{"名称":"灵蛇岛辨蛛图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"倚天屠龙记"},{"名称":"千蛛万毒手散毒法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"倚天屠龙记"}]},{"成员ID":"e8231c5c7980","姓名":"宋青书","群昵称":"宋青书","世界":"倚天屠龙记","部":"倚天屠龙记","战力":300,"时间点":"武当山学艺","处境":"宋青书收到了没有署名的旧信，信里提到了「武当弟子」。","专长":"武当弟子","性格":"自负善妒","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去查明冰火岛传信者的下落的信，为何带着旧识的记号？","改命点":"在武当山学艺协助宋青书作出与原经历不同的选择，追踪「武当弟子」相关的后果。","开场白":"宋青书。这封信提到了「武当弟子」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"武当松子茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"倚天屠龙记"},{"名称":"佩剑护腕扣","落点":"行囊","品阶":"黄","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"倚天屠龙记"},{"名称":"武当绵掌推窗式","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"倚天屠龙记"},{"名称":"梯云纵换脚诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"倚天屠龙记"}]},{"成员ID":"d8a635ea047a","姓名":"韦一笑","群昵称":"韦一笑","世界":"倚天屠龙记","部":"倚天屠龙记","战力":300,"时间点":"青翼蝠王在位","处境":"有人借「寒冰绵掌」的名头发布消息，韦一笑正追查源头。","专长":"寒冰绵掌","性格":"诙谐机警","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于查明冰火岛传信者的下落，第一份消息是谁传出的？","改命点":"在青翼蝠王在位协助韦一笑作出与原经历不同的选择，追踪「寒冰绵掌」相关的后果。","开场白":"我叫韦一笑。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"蝠翼披风扣","落点":"行囊","品阶":"白","说明":"韦一笑托群友收下的蝠翼披风扣，可作行旅之用或换取当地物资。","出处":"倚天屠龙记"},{"名称":"寒症暖身药囊","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"倚天屠龙记"},{"名称":"青翼踏雪步","落点":"功法","品阶":"黄","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"倚天屠龙记"},{"名称":"寒冰绵掌卸寒诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"倚天屠龙记"}]},{"成员ID":"2dd3672a463d","姓名":"灭绝师太","群昵称":"灭绝师太","世界":"倚天屠龙记","部":"倚天屠龙记","战力":300,"时间点":"峨眉掌门","处境":"灭绝师太手上有两条互相矛盾的消息，眼下只能确认一件事，需要查明冰火岛传信者的下落。","专长":"倚天剑","性格":"刚烈严苛","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要查明冰火岛传信者的下落，最坏的代价由谁承担？","改命点":"在峨眉掌门协助灭绝师太作出与原经历不同的选择，追踪「倚天剑」相关的后果。","开场白":"灭绝师太在此。有人托我查明冰火岛传信者的下落。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"峨眉雪芽","落点":"行囊","品阶":"白","说明":"来自倚天屠龙记的实物，灭绝师太已示范过用法，可在旅途中取用。","出处":"倚天屠龙记"},{"名称":"峨眉金疮药","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"倚天屠龙记"},{"名称":"飘雪穿云掌","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"倚天屠龙记"},{"名称":"灭绝双剑之绝剑","落点":"行囊","品阶":"紫","说明":"来自倚天屠龙记的实物，灭绝师太已示范过用法，可在旅途中取用。","出处":"倚天屠龙记"}]},{"成员ID":"2cb69d332345","姓名":"谢逊","群昵称":"谢逊","世界":"倚天屠龙记","部":"倚天屠龙记","战力":300,"时间点":"冰火岛隐居","处境":"谢逊打算查明冰火岛传信者的下落，正在安排接应的人手。","专长":"屠龙刀","性格":"刚猛悲愤","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查明冰火岛传信者的下落。","改命点":"在冰火岛隐居协助谢逊作出与原经历不同的选择，追踪「屠龙刀」相关的后果。","开场白":"谢逊在此。我这边正要查明冰火岛传信者的下落。谁有类似的经验？","封口":"散修","红包":[{"名称":"冰火岛兽皮袄","落点":"行囊","品阶":"白","说明":"谢逊带在身边的冰火岛兽皮袄，留作两界相识的纪念。","出处":"倚天屠龙记"},{"名称":"火山石磨刀板","落点":"行囊","品阶":"黄","说明":"谢逊带在身边的火山石磨刀板，留作两界相识的纪念。","出处":"倚天屠龙记"},{"名称":"盲斗辨刃法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"倚天屠龙记"},{"名称":"七伤拳护脉歌","落点":"功法","品阶":"紫","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"倚天屠龙记"}]},{"成员ID":"6ab4055a94f5","姓名":"周芷若","群昵称":"周芷若","世界":"倚天屠龙记","部":"倚天屠龙记","战力":300,"时间点":"九阴真经初成","处境":"周芷若手上有两条互相矛盾的消息，眼下只能确认一件事，需要查明冰火岛传信者的下落。","专长":"峨眉掌门","性格":"隐忍要强","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要查明冰火岛传信者的下落，最坏的代价由谁承担？","改命点":"在九阴真经初成协助周芷若作出与原经历不同的选择，追踪「峨眉掌门」相关的后果。","开场白":"我叫周芷若。先别急着答应。事情要是出了岔子，谁来接应？","封口":"散修","红包":[{"名称":"汉水菱角酥","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"倚天屠龙记"},{"名称":"峨眉刺缨绳","落点":"行囊","品阶":"黄","说明":"周芷若托群友收下的峨眉刺缨绳，可作行旅之用或换取当地物资。","出处":"倚天屠龙记"},{"名称":"金顶绵掌回风式","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"倚天屠龙记"},{"名称":"九阴白骨爪速成指法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"倚天屠龙记"}]},{"成员ID":"24e068417936","姓名":"张无忌","群昵称":"张无忌","世界":"倚天屠龙记","部":"倚天屠龙记","战力":3200,"时间点":"九阳神功大成","处境":"张无忌想用昆仑雪谷鲜桃交换异界见闻。","专长":"乾坤大挪移","性格":"宽厚心软","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「查明冰火岛传信者的下落」这样的难题。","改命点":"在九阳神功大成协助张无忌作出与原经历不同的选择，追踪「乾坤大挪移」相关的后果。","开场白":"诸位可以叫我张无忌。我只问一句，若有人请你查明冰火岛传信者的下落，你会先做什么？","封口":"散修","红包":[{"名称":"昆仑雪谷鲜桃","落点":"行囊","品阶":"白","说明":"张无忌带在身边的昆仑雪谷鲜桃，留作两界相识的纪念。","出处":"倚天屠龙记"},{"名称":"胡青牛续骨膏","落点":"行囊","品阶":"黄","说明":"张无忌带在身边的胡青牛续骨膏，留作两界相识的纪念。","出处":"倚天屠龙记"},{"名称":"蝶谷针灸穴图","落点":"辅助职业","品阶":"黄","说明":"从辨材到用量逐项练习，可减少配药时损耗与药性冲突。","出处":"倚天屠龙记"},{"名称":"九阳神功护体运气法","落点":"功法","品阶":"紫","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"倚天屠龙记"}]},{"成员ID":"dc225c28bee9","姓名":"张三丰","群昵称":"张三丰","世界":"倚天屠龙记","部":"倚天屠龙记","战力":6000,"时间点":"武当百岁寿后","处境":"张三丰收到了没有署名的旧信，信里提到了「太极拳」。","专长":"太极拳","性格":"旷达慈和","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去查明冰火岛传信者的下落的信，为何带着旧识的记号？","改命点":"在武当百岁寿后协助张三丰作出与原经历不同的选择，追踪「太极拳」相关的后果。","开场白":"张三丰。这封信提到了「太极拳」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"武当寿桃","落点":"行囊","品阶":"白","说明":"来自倚天屠龙记的实物，张三丰已示范过用法，可在旅途中取用。","出处":"倚天屠龙记"},{"名称":"纯阳巾系法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"倚天屠龙记"},{"名称":"倚天屠龙功书势","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"倚天屠龙记"},{"名称":"纯阳无极功温养诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"倚天屠龙记"}]},{"成员ID":"d00b0097edcd","姓名":"王语嫣","群昵称":"王语嫣","世界":"天龙八部","部":"天龙八部","战力":8,"时间点":"曼陀山庄读书时","处境":"有人借「熟读武谱」的名头发布消息，王语嫣正追查源头。","专长":"熟读武谱","性格":"痴情聪颖","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于护送一卷失散的武学手稿，第一份消息是谁传出的？","改命点":"在曼陀山庄读书时协助王语嫣作出与原经历不同的选择，追踪「熟读武谱」相关的后果。","开场白":"我叫王语嫣。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"茶花压书签","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"天龙八部"},{"名称":"琅嬛武谱分类签","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"天龙八部"},{"名称":"各派起手式图鉴","落点":"行囊","品阶":"黄","说明":"带进魂兽森林时可作辨识参考，逐项比对外形、环境和活动痕迹。","出处":"天龙八部"},{"名称":"百家招式相克谱","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"天龙八部"}]},{"成员ID":"4ca8751fe14c","姓名":"阿朱","群昵称":"阿朱","世界":"天龙八部","部":"天龙八部","战力":8,"时间点":"燕子坞随行","处境":"阿朱手上有两条互相矛盾的消息，眼下只能确认一件事，需要护送一卷失散的武学手稿。","专长":"易容术","性格":"灵巧体贴","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护送一卷失散的武学手稿，最坏的代价由谁承担？","改命点":"在燕子坞随行协助阿朱作出与原经历不同的选择，追踪「易容术」相关的后果。","开场白":"阿朱在此。有人托我护送一卷失散的武学手稿。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"燕子坞藕粉","落点":"行囊","品阶":"白","说明":"阿朱托群友收下的燕子坞藕粉，可作行旅之用或换取当地物资。","出处":"天龙八部"},{"名称":"易容胭脂盒","落点":"辅助职业","品阶":"白","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"天龙八部"},{"名称":"人声口技练习曲","落点":"辅助职业","品阶":"黄","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"天龙八部"},{"名称":"千面易容调色方","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"天龙八部"}]},{"成员ID":"546cbf7f6bf5","姓名":"阿紫","群昵称":"阿紫","世界":"天龙八部","部":"天龙八部","战力":60,"时间点":"星宿海出走","处境":"阿紫打算护送一卷失散的武学手稿，正在安排接应的人手。","专长":"神木王鼎","性格":"刁蛮残忍","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送一卷失散的武学手稿。","改命点":"在星宿海出走协助阿紫作出与原经历不同的选择，追踪「神木王鼎」相关的后果。","开场白":"阿紫在此。我这边正要护送一卷失散的武学手稿。谁有类似的经验？","封口":"散修","红包":[{"名称":"星宿海紫纱巾","落点":"行囊","品阶":"白","说明":"阿紫带在身边的星宿海紫纱巾，留作两界相识的纪念。","出处":"天龙八部"},{"名称":"诱虫香丸","落点":"行囊","品阶":"白","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"天龙八部"},{"名称":"神木王鼎纹样拓片","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"天龙八部"},{"名称":"星宿派辨毒解毒图","落点":"行囊","品阶":"紫","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"天龙八部"}]},{"成员ID":"01cb7e065631","姓名":"木婉清","群昵称":"木婉清","世界":"天龙八部","部":"天龙八部","战力":60,"时间点":"大理相逢","处境":"木婉清刚听说有人准备护送一卷失散的武学手稿，决定先核实细节再表态。","专长":"毒袖箭","性格":"刚烈直率","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送一卷失散的武学手稿的委托是真是假，谁有办法验明？","改命点":"在大理相逢协助木婉清作出与原经历不同的选择，追踪「毒袖箭」相关的后果。","开场白":"我叫木婉清。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"黑玫瑰马梳","落点":"行囊","品阶":"白","说明":"木婉清托群友收下的黑玫瑰马梳，可作行旅之用或换取当地物资。","出处":"天龙八部"},{"名称":"遮面黑纱斗笠","落点":"行囊","品阶":"白","说明":"木婉清带在身边的遮面黑纱斗笠，留作两界相识的纪念。","出处":"天龙八部"},{"名称":"袖箭解毒散","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"天龙八部"},{"名称":"连珠袖箭听弦诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"天龙八部"}]},{"成员ID":"9ec796ccbc7f","姓名":"慕容复","群昵称":"慕容复","世界":"天龙八部","部":"天龙八部","战力":300,"时间点":"复燕奔走时","处境":"慕容复想用参合庄燕纹佩交换异界见闻。","专长":"斗转星移","性格":"执迷功名","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「护送一卷失散的武学手稿」这样的难题。","改命点":"在复燕奔走时协助慕容复作出与原经历不同的选择，追踪「斗转星移」相关的后果。","开场白":"慕容复在此。先送个见面礼如何？我这里还有参合庄燕纹佩，想换个异界故事。","封口":"散修","红包":[{"名称":"参合庄燕纹佩","落点":"行囊","品阶":"白","说明":"慕容复带在身边的参合庄燕纹佩，留作两界相识的纪念。","出处":"天龙八部"},{"名称":"还施水阁剑靶图","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"天龙八部"},{"名称":"慕容家传剑法回环式","落点":"功法","品阶":"黄","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"天龙八部"},{"名称":"斗转星移引力诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"天龙八部"}]},{"成员ID":"d9ee8be48859","姓名":"鸠摩智","群昵称":"鸠摩智","世界":"天龙八部","部":"天龙八部","战力":3200,"时间点":"吐蕃国师","处境":"鸠摩智收到了没有署名的旧信，信里提到了「火焰刀」。","专长":"火焰刀","性格":"自负好胜","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去护送一卷失散的武学手稿的信，为何带着旧识的记号？","改命点":"在吐蕃国师协助鸠摩智作出与原经历不同的选择，追踪「火焰刀」相关的后果。","开场白":"诸位可以叫我鸠摩智。我只问一句，若有人请你护送一卷失散的武学手稿，你会先做什么？","封口":"散修","红包":[{"名称":"雪山檀香","落点":"行囊","品阶":"白","说明":"来自天龙八部的实物，鸠摩智已示范过用法，可在旅途中取用。","出处":"天龙八部"},{"名称":"大轮寺梵音钟谱","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"天龙八部"},{"名称":"无相运劲掌印","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"天龙八部"},{"名称":"火焰刀凝气成刃诀","落点":"功法","品阶":"紫","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"天龙八部"}]},{"成员ID":"11ef0df3379e","姓名":"段誉","群昵称":"段誉","世界":"天龙八部","部":"天龙八部","战力":3200,"时间点":"六脉神剑初成","处境":"有人借「六脉神剑」的名头发布消息，段誉正追查源头。","专长":"六脉神剑","性格":"仁厚多情","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于护送一卷失散的武学手稿，第一份消息是谁传出的？","改命点":"在六脉神剑初成协助段誉作出与原经历不同的选择，追踪「六脉神剑」相关的后果。","开场白":"我叫段誉。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"大理山茶饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"天龙八部"},{"名称":"观音竹简佛偈","落点":"行囊","品阶":"黄","说明":"段誉带在身边的观音竹简佛偈，留作两界相识的纪念。","出处":"天龙八部"},{"名称":"凌波微步卦位图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"天龙八部"},{"名称":"六脉神剑少商剑气路","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"天龙八部"}]},{"成员ID":"f0a79dbae223","姓名":"萧峰","群昵称":"萧峰","世界":"天龙八部","部":"天龙八部","战力":3200,"时间点":"雁门关身世揭开","处境":"萧峰想用塞北烈酒交换异界见闻。","专长":"擒龙功","性格":"豪迈磊落","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「护送一卷失散的武学手稿」这样的难题。","改命点":"在雁门关身世揭开协助萧峰作出与原经历不同的选择，追踪「擒龙功」相关的后果。","开场白":"萧峰在此。先送个见面礼如何？我这里还有塞北烈酒，想换个异界故事。","封口":"散修","红包":[{"名称":"塞北烈酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"天龙八部"},{"名称":"契丹猎弓弦","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"天龙八部"},{"名称":"太祖长拳临阵拆招","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"天龙八部"},{"名称":"擒龙功隔空取物诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"天龙八部"}]},{"成员ID":"aca594b4e287","姓名":"虚竹","群昵称":"虚竹","世界":"天龙八部","部":"天龙八部","战力":3200,"时间点":"灵鹫宫宫主","处境":"虚竹打算护送一卷失散的武学手稿，正在安排接应的人手。","专长":"天山折梅手","性格":"憨厚慈悲","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送一卷失散的武学手稿。","改命点":"在灵鹫宫宫主协助虚竹作出与原经历不同的选择，追踪「天山折梅手」相关的后果。","开场白":"虚竹在此。我这边正要护送一卷失散的武学手稿。谁有类似的经验？","封口":"散修","红包":[{"名称":"缥缈峰雪莲","落点":"行囊","品阶":"白","说明":"虚竹托群友收下的缥缈峰雪莲，可作行旅之用或换取当地物资。","出处":"天龙八部"},{"名称":"灵鹫宫九转熊蛇丸","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"天龙八部"},{"名称":"天山六阳掌解符法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"天龙八部"},{"名称":"天山折梅手擒拿三路","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"天龙八部"}]},{"成员ID":"d0e115fa3e79","姓名":"扫地僧","群昵称":"扫地僧","世界":"天龙八部","部":"天龙八部","战力":32000,"时间点":"藏经阁守经","处境":"扫地僧刚听说有人准备护送一卷失散的武学手稿，决定先核实细节再表态。","专长":"藏经阁","性格":"淡泊通透","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送一卷失散的武学手稿的委托是真是假，谁有办法验明？","改命点":"在藏经阁守经协助扫地僧作出与原经历不同的选择，追踪「藏经阁」相关的后果。","开场白":"我叫扫地僧。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"藏经阁竹帚","落点":"行囊","品阶":"白","说明":"扫地僧托群友收下的藏经阁竹帚，可作行旅之用或换取当地物资。","出处":"天龙八部"},{"名称":"经卷防蠹香","落点":"行囊","品阶":"黄","说明":"扫地僧托群友收下的经卷防蠹香，可作行旅之用或换取当地物资。","出处":"天龙八部"},{"名称":"佛门化戾诵经法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"天龙八部"},{"名称":"三尺气墙护身诀","落点":"功法","品阶":"紫","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"天龙八部"}]},{"成员ID":"3f2e3b4e1577","姓名":"仪琳","群昵称":"仪琳","世界":"笑傲江湖","部":"笑傲江湖","战力":60,"时间点":"恒山修行","处境":"仪琳想用恒山素馍交换异界见闻。","专长":"恒山弟子","性格":"善良羞怯","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「阻止五岳门人误斗」这样的难题。","改命点":"在恒山修行协助仪琳作出与原经历不同的选择，追踪「恒山弟子」相关的后果。","开场白":"仪琳在此。先送个见面礼如何？我这里还有恒山素馍，想换个异界故事。","封口":"散修","红包":[{"名称":"恒山素馍","落点":"行囊","品阶":"白","说明":"来自笑傲江湖的实物，仪琳已示范过用法，可在旅途中取用。","出处":"笑傲江湖"},{"名称":"白云熊胆丸","落点":"行囊","品阶":"白","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"笑傲江湖"},{"名称":"天香断续胶","落点":"行囊","品阶":"黄","说明":"仪琳托群友收下的天香断续胶，可作行旅之用或换取当地物资。","出处":"笑傲江湖"},{"名称":"恒山剑法绵里藏针","落点":"功法","品阶":"紫","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"笑傲江湖"}]},{"成员ID":"73dccb47269c","姓名":"岳灵珊","群昵称":"岳灵珊","世界":"笑傲江湖","部":"笑傲江湖","战力":60,"时间点":"华山学剑","处境":"岳灵珊打算阻止五岳门人误斗，正在安排接应的人手。","专长":"冲灵剑法","性格":"娇俏重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起阻止五岳门人误斗。","改命点":"在华山学剑协助岳灵珊作出与原经历不同的选择，追踪「冲灵剑法」相关的后果。","开场白":"岳灵珊在此。我这边正要阻止五岳门人误斗。谁有类似的经验？","封口":"散修","红包":[{"名称":"玉女峰山栗","落点":"行囊","品阶":"白","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"笑傲江湖"},{"名称":"思过崖送饭竹篮","落点":"行囊","品阶":"白","说明":"来自笑傲江湖的实物，岳灵珊已示范过用法，可在旅途中取用。","出处":"笑傲江湖"},{"名称":"华山玉女十九剑花式","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"笑傲江湖"},{"名称":"冲灵剑法青梅双练谱","落点":"功法","品阶":"紫","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"笑傲江湖"}]},{"成员ID":"e71ed753a63c","姓名":"田伯光","群昵称":"田伯光","世界":"笑傲江湖","部":"笑傲江湖","战力":300,"时间点":"江湖独行","处境":"有人借「快刀」的名头发布消息，田伯光正追查源头。","专长":"快刀","性格":"轻佻狂傲","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于阻止五岳门人误斗，第一份消息是谁传出的？","改命点":"在江湖独行协助田伯光作出与原经历不同的选择，追踪「快刀」相关的后果。","开场白":"诸位可以叫我田伯光。我只问一句，若有人请你阻止五岳门人误斗，你会先做什么？","封口":"散修","红包":[{"名称":"快刀磨石","落点":"行囊","品阶":"白","说明":"来自笑傲江湖的实物，田伯光已示范过用法，可在旅途中取用。","出处":"笑傲江湖"},{"名称":"万里独行绑腿","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"笑傲江湖"},{"名称":"赶夜路换气法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"笑傲江湖"},{"名称":"狂风快刀连环斩","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"笑傲江湖"}]},{"成员ID":"82c37df4d6d3","姓名":"任盈盈","群昵称":"任盈盈","世界":"笑傲江湖","部":"笑傲江湖","战力":300,"时间点":"绿竹巷抚琴","处境":"任盈盈刚听说有人准备阻止五岳门人误斗，决定先核实细节再表态。","专长":"清心普善咒","性格":"外冷内热","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"阻止五岳门人误斗的委托是真是假，谁有办法验明？","改命点":"在绿竹巷抚琴协助任盈盈作出与原经历不同的选择，追踪「清心普善咒」相关的后果。","开场白":"任盈盈。先别急着说我是谁。群里有几个人听过「清心普善咒」？","封口":"散修","红包":[{"名称":"绿竹巷新笋","落点":"行囊","品阶":"白","说明":"任盈盈托群友收下的绿竹巷新笋，可作行旅之用或换取当地物资。","出处":"笑傲江湖"},{"名称":"七弦琴丝弦","落点":"行囊","品阶":"黄","说明":"任盈盈托群友收下的七弦琴丝弦，可作行旅之用或换取当地物资。","出处":"笑傲江湖"},{"名称":"箫声引鸟曲","落点":"行囊","品阶":"黄","说明":"任盈盈托群友收下的箫声引鸟曲，可作行旅之用或换取当地物资。","出处":"笑傲江湖"},{"名称":"清心普善咒琴谱","落点":"辅助职业","品阶":"紫","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"笑傲江湖"}]},{"成员ID":"3b13df8060af","姓名":"林平之","群昵称":"林平之","世界":"笑傲江湖","部":"笑傲江湖","战力":300,"时间点":"辟邪剑法初成","处境":"林平之手上有两条互相矛盾的消息，眼下只能确认一件事，需要阻止五岳门人误斗。","专长":"辟邪剑谱","性格":"偏执隐忍","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要阻止五岳门人误斗，最坏的代价由谁承担？","改命点":"在辟邪剑法初成协助林平之作出与原经历不同的选择，追踪「辟邪剑谱」相关的后果。","开场白":"林平之在此。有人托我阻止五岳门人误斗。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"福威镖局镖旗","落点":"行囊","品阶":"白","说明":"林平之带在身边的福威镖局镖旗，留作两界相识的纪念。","出处":"笑傲江湖"},{"名称":"绣花针练眼靶","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"笑傲江湖"},{"名称":"翻天掌家传架","落点":"行囊","品阶":"黄","说明":"林平之带在身边的翻天掌家传架，留作两界相识的纪念。","出处":"笑傲江湖"},{"名称":"辟邪剑法急转刺剑式","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"笑傲江湖"}]},{"成员ID":"c3b16b9081c2","姓名":"左冷禅","群昵称":"左冷禅","世界":"笑傲江湖","部":"笑傲江湖","战力":300,"时间点":"嵩山掌门","处境":"左冷禅刚听说有人准备阻止五岳门人误斗，决定先核实细节再表态。","专长":"寒冰真气","性格":"野心勃勃","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"阻止五岳门人误斗的委托是真是假，谁有办法验明？","改命点":"在嵩山掌门协助左冷禅作出与原经历不同的选择，追踪「寒冰真气」相关的后果。","开场白":"我叫左冷禅。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"峻极峰松烟墨","落点":"行囊","品阶":"白","说明":"左冷禅带在身边的峻极峰松烟墨，留作两界相识的纪念。","出处":"笑傲江湖"},{"名称":"五岳令旗绣样","落点":"行囊","品阶":"黄","说明":"左冷禅带在身边的五岳令旗绣样，留作两界相识的纪念。","出处":"笑傲江湖"},{"名称":"嵩山大嵩阳神掌","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"笑傲江湖"},{"名称":"寒冰真气闭穴诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"笑傲江湖"}]},{"成员ID":"8d10a04d695a","姓名":"岳不群","群昵称":"岳不群","世界":"笑傲江湖","部":"笑傲江湖","战力":300,"时间点":"五岳并派前","处境":"岳不群刚听说有人准备阻止五岳门人误斗，决定先核实细节再表态。","专长":"紫霞神功","性格":"虚伪深沉","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"阻止五岳门人误斗的委托是真是假，谁有办法验明？","改命点":"在五岳并派前协助岳不群作出与原经历不同的选择，追踪「紫霞神功」相关的后果。","开场白":"岳不群。先别急着说我是谁。群里有几个人听过「紫霞神功」？","封口":"散修","红包":[{"名称":"华山儒巾","落点":"行囊","品阶":"白","说明":"来自笑傲江湖的实物，岳不群已示范过用法，可在旅途中取用。","出处":"笑傲江湖"},{"名称":"正气堂养气联","落点":"功法","品阶":"黄","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"笑傲江湖"},{"名称":"养吾剑法守中式","落点":"功法","品阶":"黄","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"笑傲江湖"},{"名称":"紫霞神功调息篇","落点":"功法","品阶":"紫","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"笑傲江湖"}]},{"成员ID":"7ff1cbd1d8a8","姓名":"任我行","群昵称":"任我行","世界":"笑傲江湖","部":"笑傲江湖","战力":3200,"时间点":"重出江湖","处境":"任我行手上有两条互相矛盾的消息，眼下只能确认一件事，需要阻止五岳门人误斗。","专长":"吸星大法","性格":"霸道多疑","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要阻止五岳门人误斗，最坏的代价由谁承担？","改命点":"在重出江湖协助任我行作出与原经历不同的选择，追踪「吸星大法」相关的后果。","开场白":"任我行在此。有人托我阻止五岳门人误斗。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"西湖梅庄陈酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"笑傲江湖"},{"名称":"铁牢刻字石拓","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"笑傲江湖"},{"名称":"异种真气辨析图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"笑傲江湖"},{"名称":"吸星大法融功诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"笑傲江湖"}]},{"成员ID":"d183775f7df6","姓名":"令狐冲","群昵称":"令狐冲","世界":"笑傲江湖","部":"笑傲江湖","战力":3200,"时间点":"独孤九剑大成","处境":"有人借「独孤九剑」的名头发布消息，令狐冲正追查源头。","专长":"独孤九剑","性格":"洒脱重义","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于阻止五岳门人误斗，第一份消息是谁传出的？","改命点":"在独孤九剑大成协助令狐冲作出与原经历不同的选择，追踪「独孤九剑」相关的后果。","开场白":"我叫令狐冲。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"猴儿酒一坛","落点":"行囊","品阶":"白","说明":"令狐冲托群友收下的猴儿酒一坛，可作行旅之用或换取当地物资。","出处":"笑傲江湖"},{"名称":"思过崖石洞剑招拓页","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"笑傲江湖"},{"名称":"冲灵剑法临阵变招","落点":"功法","品阶":"黄","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"笑傲江湖"},{"名称":"独孤九剑破剑式","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"笑傲江湖"}]},{"成员ID":"62fe03d43c60","姓名":"东方不败","群昵称":"东方不败","世界":"笑傲江湖","部":"笑傲江湖","战力":6200,"时间点":"黑木崖教主","处境":"东方不败手上有两条互相矛盾的消息，眼下只能确认一件事，需要阻止五岳门人误斗。","专长":"葵花宝典","性格":"痴情孤傲","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要阻止五岳门人误斗，最坏的代价由谁承担？","改命点":"在黑木崖教主协助东方不败作出与原经历不同的选择，追踪「葵花宝典」相关的后果。","开场白":"诸位可以叫我东方不败。我只问一句，若有人请你阻止五岳门人误斗，你会先做什么？","封口":"散修","红包":[{"名称":"黑木崖丝线团","落点":"行囊","品阶":"白","说明":"东方不败带在身边的黑木崖丝线团，留作两界相识的纪念。","出处":"笑傲江湖"},{"名称":"鸳鸯绣样","落点":"行囊","品阶":"黄","说明":"来自笑傲江湖的实物，东方不败已示范过用法，可在旅途中取用。","出处":"笑傲江湖"},{"名称":"绣针穿钱练眼法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"笑傲江湖"},{"名称":"葵花快身法残招","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"笑傲江湖"}]},{"成员ID":"e1f8bccf3363","姓名":"韦小宝","群昵称":"韦小宝","世界":"鹿鼎记","部":"鹿鼎记","战力":8,"时间点":"初入皇宫","处境":"韦小宝打算查清被调包的四十二章经，正在安排接应的人手。","专长":"神行百变","性格":"圆滑讲义气","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查清被调包的四十二章经。","改命点":"在初入皇宫协助韦小宝作出与原经历不同的选择，追踪「神行百变」相关的后果。","开场白":"韦小宝在此。我这边正要查清被调包的四十二章经。谁有类似的经验？","封口":"散修","红包":[{"名称":"扬州桂花糕","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"鹿鼎记"},{"名称":"小桂子赌骰碗","落点":"行囊","品阶":"白","说明":"韦小宝带在身边的小桂子赌骰碗，留作两界相识的纪念。","出处":"鹿鼎记"},{"名称":"宫中太监称谓表","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"鹿鼎记"},{"名称":"丽春院赌桌押宝诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"鹿鼎记"}]},{"成员ID":"b3022f44c7fa","姓名":"康熙","群昵称":"康熙","世界":"鹿鼎记","部":"鹿鼎记","战力":8,"时间点":"亲政之初","处境":"康熙刚听说有人准备查清被调包的四十二章经，决定先核实细节再表态。","专长":"少年天子","性格":"勤勉多谋","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查清被调包的四十二章经的委托是真是假，谁有办法验明？","改命点":"在亲政之初协助康熙作出与原经历不同的选择，追踪「少年天子」相关的后果。","开场白":"我叫康熙。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"御膳房奶饽饽","落点":"行囊","品阶":"白","说明":"康熙带在身边的御膳房奶饽饽，留作两界相识的纪念。","出处":"鹿鼎记"},{"名称":"布库摔跤护腰","落点":"行囊","品阶":"白","说明":"康熙带在身边的布库摔跤护腰，留作两界相识的纪念。","出处":"鹿鼎记"},{"名称":"满汉对照小字册","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"鹿鼎记"},{"名称":"少年布库合擒阵图","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"鹿鼎记"}]},{"成员ID":"ab0377a65eee","姓名":"阿珂","群昵称":"阿珂","世界":"鹿鼎记","部":"鹿鼎记","战力":60,"时间点":"随师行走","处境":"阿珂想用旅途遮阳纱帽交换异界见闻。","专长":"九难之徒","性格":"爱憎分明","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「查清被调包的四十二章经」这样的难题。","改命点":"在随师行走协助阿珂作出与原经历不同的选择，追踪「九难之徒」相关的后果。","开场白":"阿珂在此。先送个见面礼如何？我这里还有旅途遮阳纱帽，想换个异界故事。","封口":"散修","红包":[{"名称":"旅途遮阳纱帽","落点":"行囊","品阶":"白","说明":"阿珂带在身边的旅途遮阳纱帽，留作两界相识的纪念。","出处":"鹿鼎记"},{"名称":"素面发簪","落点":"行囊","品阶":"白","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"鹿鼎记"},{"名称":"随师赶路轻步诀","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"鹿鼎记"},{"名称":"铁剑门短剑挑腕式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"鹿鼎记"}]},{"成员ID":"af3e4c7b0c75","姓名":"沐剑屏","群昵称":"沐剑屏","世界":"鹿鼎记","部":"鹿鼎记","战力":60,"时间点":"王府避难","处境":"沐剑屏收到了没有署名的旧信，信里提到了「沐府郡主」。","专长":"沐府郡主","性格":"天真善良","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去查清被调包的四十二章经的信，为何带着旧识的记号？","改命点":"在王府避难协助沐剑屏作出与原经历不同的选择，追踪「沐府郡主」相关的后果。","开场白":"沐剑屏。这封信提到了「沐府郡主」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"云南鲜花饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"鹿鼎记"},{"名称":"小郡主绣荷包","落点":"行囊","品阶":"白","说明":"沐剑屏带在身边的小郡主绣荷包，留作两界相识的纪念。","出处":"鹿鼎记"},{"名称":"沐家枪花彩穗","落点":"行囊","品阶":"黄","说明":"沐剑屏带在身边的沐家枪花彩穗，留作两界相识的纪念。","出处":"鹿鼎记"},{"名称":"沐家拳小架图","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"鹿鼎记"}]},{"成员ID":"7e77fa861a02","姓名":"方怡","群昵称":"方怡","世界":"鹿鼎记","部":"鹿鼎记","战力":60,"时间点":"随郡主出行","处境":"有人借「沐府女侠」的名头发布消息，方怡正追查源头。","专长":"沐府女侠","性格":"好强善变","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于查清被调包的四十二章经，第一份消息是谁传出的？","改命点":"在随郡主出行协助方怡作出与原经历不同的选择，追踪「沐府女侠」相关的后果。","开场白":"我叫方怡。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"云南火腿干","落点":"行囊","品阶":"白","说明":"方怡托群友收下的云南火腿干，可作行旅之用或换取当地物资。","出处":"鹿鼎记"},{"名称":"王府夜行软靴","落点":"行囊","品阶":"白","说明":"方怡带在身边的王府夜行软靴，留作两界相识的纪念。","出处":"鹿鼎记"},{"名称":"沐府暗号绳结","落点":"辅助职业","品阶":"黄","说明":"收有几组相似记号的区别，解读同源消息时可交叉比对。","出处":"鹿鼎记"},{"名称":"沐家剑法横扫千军","落点":"功法","品阶":"紫","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"鹿鼎记"}]},{"成员ID":"6d4776bf4266","姓名":"双儿","群昵称":"双儿","世界":"鹿鼎记","部":"鹿鼎记","战力":60,"时间点":"庄家相遇","处境":"双儿打算查清被调包的四十二章经，正在安排接应的人手。","专长":"庄家侍女","性格":"忠厚体贴","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查清被调包的四十二章经。","改命点":"在庄家相遇协助双儿作出与原经历不同的选择，追踪「庄家侍女」相关的后果。","开场白":"双儿在此。我这边正要查清被调包的四十二章经。谁有类似的经验？","封口":"散修","红包":[{"名称":"庄家暖手炉","落点":"行囊","品阶":"白","说明":"双儿托群友收下的庄家暖手炉，可作行旅之用或换取当地物资。","出处":"鹿鼎记"},{"名称":"双结护身香囊","落点":"行囊","品阶":"白","说明":"双儿带在身边的双结护身香囊，留作两界相识的纪念。","出处":"鹿鼎记"},{"名称":"侍行缝伤针包","落点":"行囊","品阶":"黄","说明":"双儿带在身边的侍行缝伤针包，留作两界相识的纪念。","出处":"鹿鼎记"},{"名称":"庄家点穴解穴诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"鹿鼎记"}]},{"成员ID":"fc3cac42f857","姓名":"鳌拜","群昵称":"鳌拜","世界":"鹿鼎记","部":"鹿鼎记","战力":60,"时间点":"权倾朝野","处境":"鳌拜打算查清被调包的四十二章经，正在安排接应的人手。","专长":"满洲勇士","性格":"专横跋扈","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查清被调包的四十二章经。","改命点":"在权倾朝野协助鳌拜作出与原经历不同的选择，追踪「满洲勇士」相关的后果。","开场白":"诸位可以叫我鳌拜。我只问一句，若有人请你查清被调包的四十二章经，你会先做什么？","封口":"散修","红包":[{"名称":"巴图鲁护膝","落点":"行囊","品阶":"白","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"鹿鼎记"},{"名称":"围猎硬弓箭囊","落点":"行囊","品阶":"白","说明":"鳌拜带在身边的围猎硬弓箭囊，留作两界相识的纪念。","出处":"鹿鼎记"},{"名称":"满洲重甲骑射法","落点":"功法","品阶":"黄","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"鹿鼎记"},{"名称":"沙场徒手夺刃术","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"鹿鼎记"}]},{"成员ID":"5b3714ba93fd","姓名":"陈近南","群昵称":"陈近南","世界":"鹿鼎记","部":"鹿鼎记","战力":300,"时间点":"天地会总舵主","处境":"陈近南打算查清被调包的四十二章经，正在安排接应的人手。","专长":"总舵主","性格":"忠义持重","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查清被调包的四十二章经。","改命点":"在天地会总舵主协助陈近南作出与原经历不同的选择，追踪「总舵主」相关的后果。","开场白":"我叫陈近南。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"闽南茶砖","落点":"行囊","品阶":"白","说明":"来自鹿鼎记的实物，陈近南已示范过用法，可在旅途中取用。","出处":"鹿鼎记"},{"名称":"天地会切口签","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"鹿鼎记"},{"名称":"反清复明联络图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"鹿鼎记"},{"名称":"凝血神爪化瘀诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"鹿鼎记"}]},{"成员ID":"da3e190de8e0","姓名":"九难","群昵称":"九难","世界":"鹿鼎记","部":"鹿鼎记","战力":300,"时间点":"独臂神尼","处境":"九难想用旧宫素帕交换异界见闻。","专长":"铁剑门","性格":"孤傲执着","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「查清被调包的四十二章经」这样的难题。","改命点":"在独臂神尼协助九难作出与原经历不同的选择，追踪「铁剑门」相关的后果。","开场白":"九难在此。先送个见面礼如何？我这里还有旧宫素帕，想换个异界故事。","封口":"散修","红包":[{"名称":"旧宫素帕","落点":"行囊","品阶":"白","说明":"来自鹿鼎记的实物，九难已示范过用法，可在旅途中取用。","出处":"鹿鼎记"},{"名称":"独臂缠剑带","落点":"行囊","品阶":"黄","说明":"九难托群友收下的独臂缠剑带，可作行旅之用或换取当地物资。","出处":"鹿鼎记"},{"名称":"铁剑门独手剑路","落点":"功法","品阶":"黄","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"鹿鼎记"},{"名称":"神行百变脱身步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"鹿鼎记"}]},{"成员ID":"198b71de28e0","姓名":"洪安通","群昵称":"洪安通","世界":"鹿鼎记","部":"鹿鼎记","战力":300,"时间点":"神龙教主","处境":"洪安通手上有两条互相矛盾的消息，眼下只能确认一件事，需要查清被调包的四十二章经。","专长":"神龙教主","性格":"多疑残酷","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要查清被调包的四十二章经，最坏的代价由谁承担？","改命点":"在神龙教主协助洪安通作出与原经历不同的选择，追踪「神龙教主」相关的后果。","开场白":"洪安通在此。有人托我查清被调包的四十二章经。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"神龙岛蛇胆酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"鹿鼎记"},{"名称":"五龙旗色谱","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"鹿鼎记"},{"名称":"豹胎易筋丸解药","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"鹿鼎记"},{"名称":"美人三招之飞燕回翔","落点":"行囊","品阶":"紫","说明":"洪安通带在身边的美人三招之飞燕回翔，留作两界相识的纪念。","出处":"鹿鼎记"}]},{"成员ID":"5de04142bf59","姓名":"苏樱","群昵称":"苏樱","世界":"绝代双骄","部":"绝代双骄","战力":60,"时间点":"幽谷行医","处境":"有人借「医术机关」的名头发布消息，苏樱正追查源头。","专长":"医术机关","性格":"聪慧自信","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于将中毒的镖师送出恶人谷，第一份消息是谁传出的？","改命点":"在幽谷行医协助苏樱作出与原经历不同的选择，追踪「医术机关」相关的后果。","开场白":"我叫苏樱。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"幽谷花露","落点":"行囊","品阶":"白","说明":"来自绝代双骄的实物，苏樱已示范过用法，可在旅途中取用。","出处":"绝代双骄"},{"名称":"果壳藏针匣","落点":"行囊","品阶":"白","说明":"苏樱托群友收下的果壳藏针匣，可作行旅之用或换取当地物资。","出处":"绝代双骄"},{"名称":"机关药柜榫图","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"绝代双骄"},{"名称":"妙手回春诊脉方","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"绝代双骄"}]},{"成员ID":"9fbe3bd77310","姓名":"铁心兰","群昵称":"铁心兰","世界":"绝代双骄","部":"绝代双骄","战力":60,"时间点":"出谷寻亲","处境":"铁心兰收到了没有署名的旧信，信里提到了「狂狮铁战之女」。","专长":"狂狮铁战之女","性格":"温柔坚韧","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去将中毒的镖师送出恶人谷的信，为何带着旧识的记号？","改命点":"在出谷寻亲协助铁心兰作出与原经历不同的选择，追踪「狂狮铁战之女」相关的后果。","开场白":"铁心兰。这封信提到了「狂狮铁战之女」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"塞外风干肉","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"绝代双骄"},{"名称":"寻亲防沙巾","落点":"行囊","品阶":"白","说明":"铁心兰托群友收下的寻亲防沙巾，可作行旅之用或换取当地物资。","出处":"绝代双骄"},{"名称":"铁家练拳裹手","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"绝代双骄"},{"名称":"疯狂一百零八打起势","落点":"行囊","品阶":"紫","说明":"铁心兰带在身边的疯狂一百零八打起势，留作两界相识的纪念。","出处":"绝代双骄"}]},{"成员ID":"e22fced24dca","姓名":"张菁","群昵称":"张菁","世界":"绝代双骄","部":"绝代双骄","战力":300,"时间点":"小仙女闯江湖","处境":"张菁打算将中毒的镖师送出恶人谷，正在安排接应的人手。","专长":"小仙女","性格":"泼辣爽快","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起将中毒的镖师送出恶人谷。","改命点":"在小仙女闯江湖协助张菁作出与原经历不同的选择，追踪「小仙女」相关的后果。","开场白":"张菁在此。我这边正要将中毒的镖师送出恶人谷。谁有类似的经验？","封口":"散修","红包":[{"名称":"小红马鞍铃","落点":"行囊","品阶":"白","说明":"张菁托群友收下的小红马鞍铃，可作行旅之用或换取当地物资。","出处":"绝代双骄"},{"名称":"火红披风","落点":"行囊","品阶":"黄","说明":"来自绝代双骄的实物，张菁已示范过用法，可在旅途中取用。","出处":"绝代双骄"},{"名称":"红绫缠鞭套","落点":"行囊","品阶":"黄","说明":"张菁托群友收下的红绫缠鞭套，可作行旅之用或换取当地物资。","出处":"绝代双骄"},{"名称":"小仙女卷鞭夺剑式","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"绝代双骄"}]},{"成员ID":"67462085a14f","姓名":"江玉郎","群昵称":"江玉郎","世界":"绝代双骄","部":"绝代双骄","战力":300,"时间点":"江湖历练","处境":"江玉郎刚听说有人准备将中毒的镖师送出恶人谷，决定先核实细节再表态。","专长":"江别鹤之子","性格":"阴险狡诈","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"将中毒的镖师送出恶人谷的委托是真是假，谁有办法验明？","改命点":"在江湖历练协助江玉郎作出与原经历不同的选择，追踪「江别鹤之子」相关的后果。","开场白":"诸位可以叫我江玉郎。我只问一句，若有人请你将中毒的镖师送出恶人谷，你会先做什么？","封口":"散修","红包":[{"名称":"江南折扇","落点":"行囊","品阶":"白","说明":"来自绝代双骄的实物，江玉郎已示范过用法，可在旅途中取用。","出处":"绝代双骄"},{"名称":"少侠藏物腰封","落点":"行囊","品阶":"黄","说明":"江玉郎带在身边的少侠藏物腰封，留作两界相识的纪念。","出处":"绝代双骄"},{"名称":"地宫机关辨位图","落点":"天赋能力","品阶":"黄","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"绝代双骄"},{"名称":"佯败脱困换位法","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"绝代双骄"}]},{"成员ID":"cfbdf834bc52","姓名":"江别鹤","群昵称":"江别鹤","世界":"绝代双骄","部":"绝代双骄","战力":300,"时间点":"江南大侠扬名","处境":"江别鹤想用江南侠宴花雕交换异界见闻。","专长":"江南大侠","性格":"伪善狠毒","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「将中毒的镖师送出恶人谷」这样的难题。","改命点":"在江南大侠扬名协助江别鹤作出与原经历不同的选择，追踪「江南大侠」相关的后果。","开场白":"江别鹤在此。先送个见面礼如何？我这里还有江南侠宴花雕，想换个异界故事。","封口":"散修","红包":[{"名称":"江南侠宴花雕","落点":"行囊","品阶":"白","说明":"江别鹤带在身边的江南侠宴花雕，留作两界相识的纪念。","出处":"绝代双骄"},{"名称":"仁义堂名帖","落点":"行囊","品阶":"黄","说明":"江别鹤托群友收下的仁义堂名帖，可作行旅之用或换取当地物资。","出处":"绝代双骄"},{"名称":"江湖调停席次册","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"绝代双骄"},{"名称":"江家袖底藏锋剑","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"绝代双骄"}]},{"成员ID":"45206097fca0","姓名":"小鱼儿","群昵称":"小鱼儿","世界":"绝代双骄","部":"绝代双骄","战力":300,"时间点":"恶人谷出走","处境":"小鱼儿打算将中毒的镖师送出恶人谷，正在安排接应的人手。","专长":"恶人谷","性格":"狡黠重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起将中毒的镖师送出恶人谷。","改命点":"在恶人谷出走协助小鱼儿作出与原经历不同的选择，追踪「恶人谷」相关的后果。","开场白":"小鱼儿在此。我这边正要将中毒的镖师送出恶人谷。谁有类似的经验？","封口":"散修","红包":[{"名称":"恶人谷怪味糖","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"绝代双骄"},{"名称":"屠娇娇改脸膏","落点":"行囊","品阶":"黄","说明":"小鱼儿带在身边的屠娇娇改脸膏，留作两界相识的纪念。","出处":"绝代双骄"},{"名称":"哈哈儿笑里藏招法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"绝代双骄"},{"名称":"万春流辨药保命方","落点":"辅助职业","品阶":"紫","说明":"从辨材到用量逐项练习，可减少配药时损耗与药性冲突。","出处":"绝代双骄"}]},{"成员ID":"4008163da267","姓名":"花无缺","群昵称":"花无缺","世界":"绝代双骄","部":"绝代双骄","战力":3200,"时间点":"移花宫历练","处境":"有人借「移花接玉」的名头发布消息，花无缺正追查源头。","专长":"移花接玉","性格":"谦和克制","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于将中毒的镖师送出恶人谷，第一份消息是谁传出的？","改命点":"在移花宫历练协助花无缺作出与原经历不同的选择，追踪「移花接玉」相关的后果。","开场白":"我叫花无缺。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"移花宫白花露","落点":"行囊","品阶":"白","说明":"花无缺带在身边的移花宫白花露，留作两界相识的纪念。","出处":"绝代双骄"},{"名称":"白衣护袖绸","落点":"行囊","品阶":"黄","说明":"花无缺托群友收下的白衣护袖绸，可作行旅之用或换取当地物资。","出处":"绝代双骄"},{"名称":"飞花摘叶指力靶","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"绝代双骄"},{"名称":"移花接玉借力式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"绝代双骄"}]},{"成员ID":"b37a19c8e0f7","姓名":"怜星","群昵称":"怜星","世界":"绝代双骄","部":"绝代双骄","战力":3200,"时间点":"移花宫二宫主","处境":"怜星收到了没有署名的旧信，信里提到了「移花宫」。","专长":"移花宫","性格":"温柔怯懦","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去将中毒的镖师送出恶人谷的信，为何带着旧识的记号？","改命点":"在移花宫二宫主协助怜星作出与原经历不同的选择，追踪「移花宫」相关的后果。","开场白":"怜星。这封信提到了「移花宫」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"绣月纱带","落点":"行囊","品阶":"白","说明":"来自绝代双骄的实物，怜星已示范过用法，可在旅途中取用。","出处":"绝代双骄"},{"名称":"左腕承力软托","落点":"行囊","品阶":"黄","说明":"怜星带在身边的左腕承力软托，留作两界相识的纪念。","出处":"绝代双骄"},{"名称":"单足移步梅花桩","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"绝代双骄"},{"名称":"移花宫柔劲卸力诀","落点":"功法","品阶":"紫","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"绝代双骄"}]},{"成员ID":"176f4f24bc3a","姓名":"邀月","群昵称":"邀月","世界":"绝代双骄","部":"绝代双骄","战力":3200,"时间点":"明玉功大成","处境":"邀月刚听说有人准备将中毒的镖师送出恶人谷，决定先核实细节再表态。","专长":"明玉功","性格":"冷傲偏执","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"将中毒的镖师送出恶人谷的委托是真是假，谁有办法验明？","改命点":"在明玉功大成协助邀月作出与原经历不同的选择，追踪「明玉功」相关的后果。","开场白":"邀月。先别急着说我是谁。群里有几个人听过「明玉功」？","封口":"散修","红包":[{"名称":"冷月白瓷盏","落点":"行囊","品阶":"白","说明":"邀月托群友收下的冷月白瓷盏，可作行旅之用或换取当地物资。","出处":"绝代双骄"},{"名称":"宫中寒玉镇纸","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"绝代双骄"},{"名称":"移花接玉反震式","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"绝代双骄"},{"名称":"明玉功敛息诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"绝代双骄"}]},{"成员ID":"2b7e34dccc5e","姓名":"燕南天","群昵称":"燕南天","世界":"绝代双骄","部":"绝代双骄","战力":3200,"时间点":"嫁衣神功重修后","处境":"燕南天想用粗瓷烈酒碗交换异界见闻。","专长":"嫁衣神功","性格":"豪迈磊落","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「将中毒的镖师送出恶人谷」这样的难题。","改命点":"在嫁衣神功重修后协助燕南天作出与原经历不同的选择，追踪「嫁衣神功」相关的后果。","开场白":"我叫燕南天。你们那里的规矩听着倒新鲜，我也拿件趣事来换。","封口":"散修","红包":[{"名称":"粗瓷烈酒碗","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"绝代双骄"},{"名称":"铁剑负重鞘","落点":"行囊","品阶":"黄","说明":"燕南天托群友收下的铁剑负重鞘，可作行旅之用或换取当地物资。","出处":"绝代双骄"},{"名称":"神剑无匹劈山式","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"绝代双骄"},{"名称":"嫁衣神功重修要诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"绝代双骄"}]},{"成员ID":"a0d6ed6c6d71","姓名":"朱停","群昵称":"朱停","世界":"陆小凤传奇","部":"陆小凤传奇","战力":8,"时间点":"神匠隐居","处境":"朱停刚听说有人准备寻回被换走的镖银，决定先核实细节再表态。","专长":"机关巧匠","性格":"疏懒聪敏","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"寻回被换走的镖银的委托是真是假，谁有办法验明？","改命点":"在神匠隐居协助朱停作出与原经历不同的选择，追踪「机关巧匠」相关的后果。","开场白":"诸位可以叫我朱停。我只问一句，若有人请你寻回被换走的镖银，你会先做什么？","封口":"散修","红包":[{"名称":"老板特制鲁班锁","落点":"行囊","品阶":"白","说明":"来自陆小凤传奇的实物，朱停已示范过用法，可在旅途中取用。","出处":"陆小凤传奇"},{"名称":"连动木鸟","落点":"行囊","品阶":"白","说明":"来自陆小凤传奇的实物，朱停已示范过用法，可在旅途中取用。","出处":"陆小凤传奇"},{"名称":"七巧暗格匣","落点":"行囊","品阶":"黄","说明":"朱停托群友收下的七巧暗格匣，可作行旅之用或换取当地物资。","出处":"陆小凤传奇"},{"名称":"地宫悬门机关图","落点":"辅助职业","品阶":"紫","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"陆小凤传奇"}]},{"成员ID":"372f88f638ad","姓名":"薛冰","群昵称":"薛冰","世界":"陆小凤传奇","部":"陆小凤传奇","战力":60,"时间点":"红鞋子行走","处境":"薛冰收到了没有署名的旧信，信里提到了「红鞋子」。","专长":"红鞋子","性格":"娇蛮直爽","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去寻回被换走的镖银的信，为何带着旧识的记号？","改命点":"在红鞋子行走协助薛冰作出与原经历不同的选择，追踪「红鞋子」相关的后果。","开场白":"薛冰。这封信提到了「红鞋子」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"薛家桂花酿","落点":"行囊","品阶":"白","说明":"薛冰托群友收下的薛家桂花酿，可作行旅之用或换取当地物资。","出处":"陆小凤传奇"},{"名称":"神针山庄绣绷","落点":"行囊","品阶":"白","说明":"薛冰带在身边的神针山庄绣绷，留作两界相识的纪念。","出处":"陆小凤传奇"},{"名称":"红缎鞋底暗袋","落点":"行囊","品阶":"黄","说明":"薛冰带在身边的红缎鞋底暗袋，留作两界相识的纪念。","出处":"陆小凤传奇"},{"名称":"飞针缝袖绝技","落点":"功法","品阶":"紫","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"陆小凤传奇"}]},{"成员ID":"5b0a5d489e4d","姓名":"司空摘星","群昵称":"司空摘星","世界":"陆小凤传奇","部":"陆小凤传奇","战力":300,"时间点":"江湖赌约","处境":"有人借「易容神偷」的名头发布消息，司空摘星正追查源头。","专长":"易容神偷","性格":"顽皮好胜","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于寻回被换走的镖银，第一份消息是谁传出的？","改命点":"在江湖赌约协助司空摘星作出与原经历不同的选择，追踪「易容神偷」相关的后果。","开场白":"我叫司空摘星。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"易容薄皮面贴","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"陆小凤传奇"},{"名称":"翻跟斗赌约筹码","落点":"行囊","品阶":"黄","说明":"来自陆小凤传奇的实物，司空摘星已示范过用法，可在旅途中取用。","出处":"陆小凤传奇"},{"名称":"妙手换物练习囊","落点":"行囊","品阶":"黄","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"陆小凤传奇"},{"名称":"百变身形缩骨术","落点":"天赋能力","品阶":"紫","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"陆小凤传奇"}]},{"成员ID":"df27ec500828","姓名":"花满楼","群昵称":"花满楼","世界":"陆小凤传奇","部":"陆小凤传奇","战力":300,"时间点":"百花楼隐居","处境":"花满楼手上有两条互相矛盾的消息，眼下只能确认一件事，需要寻回被换走的镖银。","专长":"听声辨位","性格":"温和豁达","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要寻回被换走的镖银，最坏的代价由谁承担？","改命点":"在百花楼隐居协助花满楼作出与原经历不同的选择，追踪「听声辨位」相关的后果。","开场白":"花满楼在此。有人托我寻回被换走的镖银。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"小楼花种","落点":"行囊","品阶":"白","说明":"来自陆小凤传奇的实物，花满楼已示范过用法，可在旅途中取用。","出处":"陆小凤传奇"},{"名称":"听雨铜铃","落点":"行囊","品阶":"黄","说明":"来自陆小凤传奇的实物，花满楼已示范过用法，可在旅途中取用。","出处":"陆小凤传奇"},{"名称":"闻香辨花谱","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"陆小凤传奇"},{"名称":"听风辨剑方位诀","落点":"天赋能力","品阶":"紫","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"陆小凤传奇"}]},{"成员ID":"1ce0367d39ab","姓名":"金九龄","群昵称":"金九龄","世界":"陆小凤传奇","部":"陆小凤传奇","战力":300,"时间点":"六扇门任职","处境":"金九龄打算寻回被换走的镖银，正在安排接应的人手。","专长":"六扇门名捕","性格":"精明自负","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起寻回被换走的镖银。","改命点":"在六扇门任职协助金九龄作出与原经历不同的选择，追踪「六扇门名捕」相关的后果。","开场白":"金九龄在此。我这边正要寻回被换走的镖银。谁有类似的经验？","封口":"散修","红包":[{"名称":"六扇门细笔","落点":"行囊","品阶":"白","说明":"金九龄托群友收下的六扇门细笔，可作行旅之用或换取当地物资。","出处":"陆小凤传奇"},{"名称":"赃物封签套","落点":"行囊","品阶":"黄","说明":"金九龄托群友收下的赃物封签套，可作行旅之用或换取当地物资。","出处":"陆小凤传奇"},{"名称":"名捕验痕镜","落点":"行囊","品阶":"黄","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"陆小凤传奇"},{"名称":"绣花大盗针孔辨迹图","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"陆小凤传奇"}]},{"成员ID":"9dcc31162db7","姓名":"公孙大娘","群昵称":"公孙大娘","世界":"陆小凤传奇","部":"陆小凤传奇","战力":300,"时间点":"红鞋子首领","处境":"公孙大娘刚听说有人准备寻回被换走的镖银，决定先核实细节再表态。","专长":"剑器舞","性格":"神秘多变","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"寻回被换走的镖银的委托是真是假，谁有办法验明？","改命点":"在红鞋子首领协助公孙大娘作出与原经历不同的选择，追踪「剑器舞」相关的后果。","开场白":"我叫公孙大娘。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"红缎舞鞋","落点":"行囊","品阶":"白","说明":"来自陆小凤传奇的实物，公孙大娘已示范过用法，可在旅途中取用。","出处":"陆小凤传奇"},{"名称":"五色彩带","落点":"行囊","品阶":"黄","说明":"来自陆小凤传奇的实物，公孙大娘已示范过用法，可在旅途中取用。","出处":"陆小凤传奇"},{"名称":"易容变装戏箱","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"陆小凤传奇"},{"名称":"剑器舞双剑合拍谱","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"陆小凤传奇"}]},{"成员ID":"a0a38b0c7445","姓名":"木道人","群昵称":"木道人","世界":"陆小凤传奇","部":"陆小凤传奇","战力":3200,"时间点":"武当长老","处境":"木道人想用武当棋枰交换异界见闻。","专长":"武当长老","性格":"深藏不露","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「寻回被换走的镖银」这样的难题。","改命点":"在武当长老协助木道人作出与原经历不同的选择，追踪「武当长老」相关的后果。","开场白":"木道人在此。先送个见面礼如何？我这里还有武当棋枰，想换个异界故事。","封口":"散修","红包":[{"名称":"武当棋枰","落点":"行囊","品阶":"白","说明":"来自陆小凤传奇的实物，木道人已示范过用法，可在旅途中取用。","出处":"陆小凤传奇"},{"名称":"老酒葫芦","落点":"行囊","品阶":"黄","说明":"来自陆小凤传奇的实物，木道人已示范过用法，可在旅途中取用。","出处":"陆小凤传奇"},{"名称":"以棋演剑残局","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"陆小凤传奇"},{"名称":"武当长老藏锋剑式","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"陆小凤传奇"}]},{"成员ID":"cfff6805313e","姓名":"陆小凤","群昵称":"陆小凤","世界":"陆小凤传奇","部":"陆小凤传奇","战力":3200,"时间点":"灵犀一指成名","处境":"陆小凤打算寻回被换走的镖银，正在安排接应的人手。","专长":"灵犀一指","性格":"风流仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起寻回被换走的镖银。","改命点":"在灵犀一指成名协助陆小凤作出与原经历不同的选择，追踪「灵犀一指」相关的后果。","开场白":"诸位可以叫我陆小凤。我只问一句，若有人请你寻回被换走的镖银，你会先做什么？","封口":"散修","红包":[{"名称":"四条眉毛胡须贴","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"陆小凤传奇"},{"名称":"绍兴老酒壶","落点":"行囊","品阶":"黄","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"陆小凤传奇"},{"名称":"彩凤双飞轻身步","落点":"功法","品阶":"黄","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"陆小凤传奇"},{"名称":"灵犀一指夹刃诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"陆小凤传奇"}]},{"成员ID":"864507786ada","姓名":"叶孤城","群昵称":"叶孤城","世界":"陆小凤传奇","部":"陆小凤传奇","战力":3200,"时间点":"白云城主","处境":"有人借「天外飞仙」的名头发布消息，叶孤城正追查源头。","专长":"天外飞仙","性格":"孤高清傲","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于寻回被换走的镖银，第一份消息是谁传出的？","改命点":"在白云城主协助叶孤城作出与原经历不同的选择，追踪「天外飞仙」相关的后果。","开场白":"我叫叶孤城。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"南海白贝扣","落点":"行囊","品阶":"白","说明":"叶孤城托群友收下的南海白贝扣，可作行旅之用或换取当地物资。","出处":"陆小凤传奇"},{"名称":"白云城练剑香","落点":"行囊","品阶":"黄","说明":"叶孤城带在身边的白云城练剑香，留作两界相识的纪念。","出处":"陆小凤传奇"},{"名称":"云海观潮剑势图","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"陆小凤传奇"},{"名称":"天外飞仙凌空一剑","落点":"功法","品阶":"紫","说明":"从高处借落势出剑，剑尖与步法须同时抵达预定位置。","出处":"陆小凤传奇"}]},{"成员ID":"9e66c6d3a4b5","姓名":"西门吹雪","群昵称":"西门吹雪","世界":"陆小凤传奇","部":"陆小凤传奇","战力":3200,"时间点":"紫禁之巅决战前","处境":"西门吹雪刚听说有人准备寻回被换走的镖银，决定先核实细节再表态。","专长":"万梅山庄","性格":"冷峻专一","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"寻回被换走的镖银的委托是真是假，谁有办法验明？","改命点":"在紫禁之巅决战前协助西门吹雪作出与原经历不同的选择，追踪「万梅山庄」相关的后果。","开场白":"西门吹雪。先别急着说我是谁。群里有几个人听过「万梅山庄」？","封口":"散修","红包":[{"名称":"万梅山庄梅花酿","落点":"行囊","品阶":"白","说明":"来自陆小凤传奇的实物，西门吹雪已示范过用法，可在旅途中取用。","出处":"陆小凤传奇"},{"名称":"雪白拭剑绢","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"陆小凤传奇"},{"名称":"斋戒沐剑香","落点":"行囊","品阶":"黄","说明":"净手拭剑后点燃，借淡香屏除杂念，待香尽再开始演练。","出处":"陆小凤传奇"},{"名称":"万梅山庄拔剑诀","落点":"功法","品阶":"紫","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"陆小凤传奇"}]},{"成员ID":"bea11e06988b","姓名":"宋甜儿","群昵称":"宋甜儿","世界":"楚留香传奇","部":"楚留香传奇","战力":60,"时间点":"船上掌厨","处境":"宋甜儿想用船头鲜虾饺交换异界见闻。","专长":"精擅烹饪","性格":"娇憨活泼","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「查清海上怪船的来历」这样的难题。","改命点":"在船上掌厨协助宋甜儿作出与原经历不同的选择，追踪「精擅烹饪」相关的后果。","开场白":"宋甜儿在此。先送个见面礼如何？我这里还有船头鲜虾饺，想换个异界故事。","封口":"散修","红包":[{"名称":"船头鲜虾饺","落点":"行囊","品阶":"白","说明":"宋甜儿托群友收下的船头鲜虾饺，可作行旅之用或换取当地物资。","出处":"楚留香传奇"},{"名称":"广式腊味饭","落点":"行囊","品阶":"黄","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"楚留香传奇"},{"名称":"海船保鲜腌料","落点":"行囊","品阶":"黄","说明":"宋甜儿带在身边的海船保鲜腌料，留作两界相识的纪念。","出处":"楚留香传奇"},{"名称":"甜儿私房海鲜宴谱","落点":"辅助职业","品阶":"紫","说明":"分列备料与下锅次序，照方练习可还原当地风味。","出处":"楚留香传奇"}]},{"成员ID":"359e661abc62","姓名":"李红袖","群昵称":"李红袖","世界":"楚留香传奇","部":"楚留香传奇","战力":60,"时间点":"整理江湖旧闻","处境":"李红袖刚听说有人准备查清海上怪船的来历，决定先核实细节再表态。","专长":"博闻强记","性格":"机敏细致","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查清海上怪船的来历的委托是真是假，谁有办法验明？","改命点":"在整理江湖旧闻协助李红袖作出与原经历不同的选择，追踪「博闻强记」相关的后果。","开场白":"我叫李红袖。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"江湖闻人名笺","落点":"行囊","品阶":"白","说明":"李红袖带在身边的江湖闻人名笺，留作两界相识的纪念。","出处":"楚留香传奇"},{"名称":"船舱防潮书套","落点":"行囊","品阶":"白","说明":"李红袖带在身边的船舱防潮书套，留作两界相识的纪念。","出处":"楚留香传奇"},{"名称":"武林家谱索引","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"楚留香传奇"},{"名称":"江湖旧案年表","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"楚留香传奇"}]},{"成员ID":"27e206e255bd","姓名":"苏蓉蓉","群昵称":"苏蓉蓉","世界":"楚留香传奇","部":"楚留香传奇","战力":60,"时间点":"易容行走","处境":"苏蓉蓉刚听说有人准备查清海上怪船的来历，决定先核实细节再表态。","专长":"易容术","性格":"温柔沉稳","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查清海上怪船的来历的委托是真是假，谁有办法验明？","改命点":"在易容行走协助苏蓉蓉作出与原经历不同的选择，追踪「易容术」相关的后果。","开场白":"苏蓉蓉。先别急着说我是谁。群里有几个人听过「易容术」？","封口":"散修","红包":[{"名称":"郁金香粉","落点":"行囊","品阶":"白","说明":"来自楚留香传奇的实物，苏蓉蓉已示范过用法，可在旅途中取用。","出处":"楚留香传奇"},{"名称":"易容鱼胶","落点":"辅助职业","品阶":"白","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"楚留香传奇"},{"名称":"仿伤疤蜡片","落点":"行囊","品阶":"黄","说明":"苏蓉蓉托群友收下的仿伤疤蜡片，可作行旅之用或换取当地物资。","出处":"楚留香传奇"},{"名称":"以药改容遮痕术","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"楚留香传奇"}]},{"成员ID":"075c2ce03b06","姓名":"姬冰雁","群昵称":"姬冰雁","世界":"楚留香传奇","部":"楚留香传奇","战力":300,"时间点":"大漠行商","处境":"姬冰雁刚听说有人准备查清海上怪船的来历，决定先核实细节再表态。","专长":"沙漠向导","性格":"外冷内热","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查清海上怪船的来历的委托是真是假，谁有办法验明？","改命点":"在大漠行商协助姬冰雁作出与原经历不同的选择，追踪「沙漠向导」相关的后果。","开场白":"姬冰雁。先别急着说我是谁。群里有几个人听过「沙漠向导」？","封口":"散修","红包":[{"名称":"驼队盐砖","落点":"行囊","品阶":"白","说明":"来自楚留香传奇的实物，姬冰雁已示范过用法，可在旅途中取用。","出处":"楚留香传奇"},{"名称":"防沙双层水囊","落点":"行囊","品阶":"黄","说明":"姬冰雁带在身边的防沙双层水囊，留作两界相识的纪念。","出处":"楚留香传奇"},{"名称":"沙海辨泉杖","落点":"行囊","品阶":"黄","说明":"姬冰雁托群友收下的沙海辨泉杖，可作行旅之用或换取当地物资。","出处":"楚留香传奇"},{"名称":"绿洲暗河星位图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"楚留香传奇"}]},{"成员ID":"a08403997199","姓名":"中原一点红","群昵称":"中原一点红","世界":"楚留香传奇","部":"楚留香传奇","战力":300,"时间点":"杀手生涯","处境":"中原一点红刚听说有人准备查清海上怪船的来历，决定先核实细节再表态。","专长":"快剑杀手","性格":"冷酷守信","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查清海上怪船的来历的委托是真是假，谁有办法验明？","改命点":"在杀手生涯协助中原一点红作出与原经历不同的选择，追踪「快剑杀手」相关的后果。","开场白":"诸位可以叫我中原一点红。我只问一句，若有人请你查清海上怪船的来历，你会先做什么？","封口":"散修","红包":[{"名称":"乌黑剑穗","落点":"行囊","品阶":"白","说明":"来自楚留香传奇的实物，中原一点红已示范过用法，可在旅途中取用。","出处":"楚留香传奇"},{"名称":"咽喉寸靶","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"楚留香传奇"},{"名称":"剑锋止于纸背练法","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"楚留香传奇"},{"名称":"一点红窄锋快剑","落点":"行囊","品阶":"紫","说明":"来自楚留香传奇的实物，中原一点红已示范过用法，可在旅途中取用。","出处":"楚留香传奇"}]},{"成员ID":"725f0438c154","姓名":"胡铁花","群昵称":"胡铁花","世界":"楚留香传奇","部":"楚留香传奇","战力":300,"时间点":"大漠重逢","处境":"胡铁花想用老酒烤驼肉交换异界见闻。","专长":"花蝴蝶","性格":"豪爽嗜酒","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「查清海上怪船的来历」这样的难题。","改命点":"在大漠重逢协助胡铁花作出与原经历不同的选择，追踪「花蝴蝶」相关的后果。","开场白":"胡铁花在此。先送个见面礼如何？我这里还有老酒烤驼肉，想换个异界故事。","封口":"散修","红包":[{"名称":"老酒烤驼肉","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"楚留香传奇"},{"名称":"花蝴蝶酒袋","落点":"行囊","品阶":"黄","说明":"胡铁花托群友收下的花蝴蝶酒袋，可作行旅之用或换取当地物资。","出处":"楚留香传奇"},{"名称":"醉步穿花桩","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"楚留香传奇"},{"名称":"蝴蝶双飞连环掌","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"楚留香传奇"}]},{"成员ID":"decead364914","姓名":"无花","群昵称":"无花","世界":"楚留香传奇","部":"楚留香传奇","战力":300,"时间点":"少林行走","处境":"无花打算查清海上怪船的来历，正在安排接应的人手。","专长":"妙僧","性格":"虚伪狠辣","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查清海上怪船的来历。","改命点":"在少林行走协助无花作出与原经历不同的选择，追踪「妙僧」相关的后果。","开场白":"无花在此。我这边正要查清海上怪船的来历。谁有类似的经验？","封口":"散修","红包":[{"名称":"少林素面","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"楚留香传奇"},{"名称":"妙僧茶道八品","落点":"行囊","品阶":"黄","说明":"无花带在身边的妙僧茶道八品，留作两界相识的纪念。","出处":"楚留香传奇"},{"名称":"七弦禅琴曲","落点":"行囊","品阶":"黄","说明":"无花托群友收下的七弦禅琴曲，可作行旅之用或换取当地物资。","出处":"楚留香传奇"},{"名称":"东瀛忍术遁形步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"楚留香传奇"}]},{"成员ID":"5df83b24c55f","姓名":"石观音","群昵称":"石观音","世界":"楚留香传奇","部":"楚留香传奇","战力":3200,"时间点":"沙漠称雄","处境":"石观音刚听说有人准备查清海上怪船的来历，决定先核实细节再表态。","专长":"大漠石窟","性格":"自恋残酷","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查清海上怪船的来历的委托是真是假，谁有办法验明？","改命点":"在沙漠称雄协助石观音作出与原经历不同的选择，追踪「大漠石窟」相关的后果。","开场白":"我叫石观音。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"沙海罂粟香","落点":"行囊","品阶":"白","说明":"石观音托群友收下的沙海罂粟香，可作行旅之用或换取当地物资。","出处":"楚留香传奇"},{"名称":"石窟照容铜镜","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"楚留香传奇"},{"名称":"弹指断弦指套","落点":"行囊","品阶":"黄","说明":"石观音带在身边的弹指断弦指套，留作两界相识的纪念。","出处":"楚留香传奇"},{"名称":"男人见不得身法图","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"楚留香传奇"}]},{"成员ID":"928afd97b16f","姓名":"楚留香","群昵称":"楚留香","世界":"楚留香传奇","部":"楚留香传奇","战力":3200,"时间点":"盗帅扬名","处境":"楚留香刚听说有人准备查清海上怪船的来历，决定先核实细节再表态。","专长":"踏月留香","性格":"风流机敏","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查清海上怪船的来历的委托是真是假，谁有办法验明？","改命点":"在盗帅扬名协助楚留香作出与原经历不同的选择，追踪「踏月留香」相关的后果。","开场白":"楚留香。先别急着说我是谁。群里有几个人听过「踏月留香」？","封口":"散修","红包":[{"名称":"盗帅留香笺","落点":"行囊","品阶":"白","说明":"楚留香托群友收下的盗帅留香笺，可作行旅之用或换取当地物资。","出处":"楚留香传奇"},{"名称":"白玉扇坠","落点":"行囊","品阶":"黄","说明":"来自楚留香传奇的实物，楚留香已示范过用法，可在旅途中取用。","出处":"楚留香传奇"},{"名称":"鼻塞换气奇法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"楚留香传奇"},{"名称":"踏月留香轻功","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"楚留香传奇"}]},{"成员ID":"c68943a7a6ca","姓名":"水母阴姬","群昵称":"水母阴姬","世界":"楚留香传奇","部":"楚留香传奇","战力":3200,"时间点":"神水宫主","处境":"水母阴姬收到了没有署名的旧信，信里提到了「神水宫」。","专长":"神水宫","性格":"强横孤僻","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去查清海上怪船的来历的信，为何带着旧识的记号？","改命点":"在神水宫主协助水母阴姬作出与原经历不同的选择，追踪「神水宫」相关的后果。","开场白":"水母阴姬。这封信提到了「神水宫」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"神水宫莲子","落点":"行囊","品阶":"白","说明":"水母阴姬托群友收下的神水宫莲子，可作行旅之用或换取当地物资。","出处":"楚留香传奇"},{"名称":"潜水闭气石","落点":"行囊","品阶":"黄","说明":"水母阴姬托群友收下的潜水闭气石，可作行旅之用或换取当地物资。","出处":"楚留香传奇"},{"名称":"水下运劲呼吸法","落点":"功法","品阶":"黄","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"楚留香传奇"},{"名称":"逆流叠浪掌劲","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"楚留香传奇"}]},{"成员ID":"6939461c0c0d","姓名":"孔慈","群昵称":"孔慈","世界":"风云","部":"风云","战力":8,"时间点":"天下会侍女","处境":"孔慈手上有两条互相矛盾的消息，眼下只能确认一件事，需要阻止剑冢异动波及山村。","专长":"天下会侍女","性格":"温柔隐忍","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要阻止剑冢异动波及山村，最坏的代价由谁承担？","改命点":"在天下会侍女协助孔慈作出与原经历不同的选择，追踪「天下会侍女」相关的后果。","开场白":"我叫孔慈。先别急着答应。事情要是出了岔子，谁来接应？","封口":"散修","红包":[{"名称":"天下会点心盒","落点":"行囊","品阶":"白","说明":"孔慈带在身边的天下会点心盒，留作两界相识的纪念。","出处":"风云"},{"名称":"侍女缝补线囊","落点":"行囊","品阶":"白","说明":"孔慈带在身边的侍女缝补线囊，留作两界相识的纪念。","出处":"风云"},{"名称":"三堂弟子冬衣裁样","落点":"行囊","品阶":"黄","说明":"孔慈托群友收下的三堂弟子冬衣裁样，可作行旅之用或换取当地物资。","出处":"风云"},{"名称":"手缝御寒披风","落点":"行囊","品阶":"紫","说明":"孔慈带在身边的手缝御寒披风，留作两界相识的纪念。","出处":"风云"}]},{"成员ID":"96f9d6f175b5","姓名":"幽若","群昵称":"幽若","世界":"风云","部":"风云","战力":60,"时间点":"湖心小筑隐居","处境":"幽若手上有两条互相矛盾的消息，眼下只能确认一件事，需要阻止剑冢异动波及山村。","专长":"雄霸之女","性格":"任性痴情","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要阻止剑冢异动波及山村，最坏的代价由谁承担？","改命点":"在湖心小筑隐居协助幽若作出与原经历不同的选择，追踪「雄霸之女」相关的后果。","开场白":"诸位可以叫我幽若。我只问一句，若有人请你阻止剑冢异动波及山村，你会先做什么？","封口":"散修","红包":[{"名称":"湖心莲蓉糕","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"风云"},{"名称":"湖心小筑短桨","落点":"行囊","品阶":"白","说明":"幽若带在身边的湖心小筑短桨，留作两界相识的纪念。","出处":"风云"},{"名称":"隔水传声竹管","落点":"行囊","品阶":"黄","说明":"幽若带在身边的隔水传声竹管，留作两界相识的纪念。","出处":"风云"},{"名称":"剑舞凌波步谱","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"风云"}]},{"成员ID":"1f9edc9b7c9d","姓名":"秦霜","群昵称":"秦霜","世界":"风云","部":"风云","战力":3200,"时间点":"天霜堂主","处境":"秦霜打算阻止剑冢异动波及山村，正在安排接应的人手。","专长":"天霜拳","性格":"宽厚重义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起阻止剑冢异动波及山村。","改命点":"在天霜堂主协助秦霜作出与原经历不同的选择，追踪「天霜拳」相关的后果。","开场白":"秦霜在此。我这边正要阻止剑冢异动波及山村。谁有类似的经验？","封口":"散修","红包":[{"名称":"天霜堂护拳带","落点":"行囊","品阶":"白","说明":"秦霜带在身边的天霜堂护拳带，留作两界相识的纪念。","出处":"风云"},{"名称":"结霜练劲铜盆","落点":"行囊","品阶":"黄","说明":"秦霜带在身边的结霜练劲铜盆，留作两界相识的纪念。","出处":"风云"},{"名称":"天霜拳之霜风扑面","落点":"功法","品阶":"紫","说明":"拳风裹着寒意扑向对手面门，逼其闭目或让出身位。","出处":"风云"},{"名称":"霜绝天下四式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"风云"}]},{"成员ID":"a3ada21ac840","姓名":"雄霸","群昵称":"雄霸","世界":"风云","部":"风云","战力":32000,"时间点":"三分归元气初成","处境":"雄霸手上有两条互相矛盾的消息，眼下只能确认一件事，需要阻止剑冢异动波及山村。","专长":"三分归元气","性格":"残酷多疑","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要阻止剑冢异动波及山村，最坏的代价由谁承担？","改命点":"在三分归元气初成协助雄霸作出与原经历不同的选择，追踪「三分归元气」相关的后果。","开场白":"我叫雄霸。先别急着答应。事情要是出了岔子，谁来接应？","封口":"散修","红包":[{"名称":"天下会堂主令样","落点":"行囊","品阶":"白","说明":"来自风云的实物，雄霸已示范过用法，可在旅途中取用。","出处":"风云"},{"名称":"天下第一楼沙盘","落点":"行囊","品阶":"黄","说明":"来自风云的实物，雄霸已示范过用法，可在旅途中取用。","出处":"风云"},{"名称":"三绝相克演武图","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"风云"},{"名称":"三分归元气合劲诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"风云"}]},{"成员ID":"b773d9cb6ffc","姓名":"独孤剑","群昵称":"独孤剑","世界":"风云","部":"风云","战力":400000,"时间点":"剑圣出关","处境":"独孤剑想用无双城试剑石交换异界见闻。","专长":"圣灵剑法","性格":"执着孤傲","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「阻止剑冢异动波及山村」这样的难题。","改命点":"在剑圣出关协助独孤剑作出与原经历不同的选择，追踪「圣灵剑法」相关的后果。","开场白":"独孤剑在此。先送个见面礼如何？我这里还有无双城试剑石，想换个异界故事。","封口":"散修","红包":[{"名称":"无双城试剑石","落点":"行囊","品阶":"黄","说明":"独孤剑带在身边的无双城试剑石，留作两界相识的纪念。","出处":"风云"},{"名称":"圣灵剑痕拓本","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"风云"},{"名称":"剑十八有情剑路","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"风云"},{"名称":"剑廿二绝情剑意","落点":"精神力","品阶":"红","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"风云"}]},{"成员ID":"8163b0443ed3","姓名":"无名","群昵称":"无名","世界":"风云","部":"风云","战力":400000,"时间点":"中华阁隐居","处境":"无名收到了没有署名的旧信，信里提到了「万剑归宗」。","专长":"万剑归宗","性格":"淡泊仁厚","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去阻止剑冢异动波及山村的信，为何带着旧识的记号？","改命点":"在中华阁隐居协助无名作出与原经历不同的选择，追踪「万剑归宗」相关的后果。","开场白":"无名。这封信提到了「万剑归宗」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"中华阁陈茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"风云"},{"名称":"英雄剑木制剑模","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"风云"},{"名称":"二胡曲英雄泪","落点":"行囊","品阶":"紫","说明":"无名带在身边的二胡曲英雄泪，留作两界相识的纪念。","出处":"风云"},{"名称":"天剑境界观剑诀","落点":"功法","品阶":"红","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"风云"}]},{"成员ID":"340e7b6bff6b","姓名":"帝释天","群昵称":"帝释天","世界":"风云","部":"风云","战力":5000000,"时间点":"天门掌权时","处境":"有人借「圣心诀」的名头发布消息，帝释天正追查源头。","专长":"圣心诀","性格":"狂妄善变","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于阻止剑冢异动波及山村，第一份消息是谁传出的？","改命点":"在天门掌权时协助帝释天作出与原经历不同的选择，追踪「圣心诀」相关的后果。","开场白":"我叫帝释天。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"天门冰雕面具","落点":"行囊","品阶":"黄","说明":"帝释天带在身边的天门冰雕面具，留作两界相识的纪念。","出处":"风云"},{"名称":"冰封药匣","落点":"行囊","品阶":"紫","说明":"来自风云的实物，帝释天已示范过用法，可在旅途中取用。","出处":"风云"},{"名称":"纵意登仙步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"风云"},{"名称":"圣心诀之寒天绝","落点":"行囊","品阶":"红","说明":"来自风云的实物，帝释天已示范过用法，可在旅途中取用。","出处":"风云"}]},{"成员ID":"d81cca365222","姓名":"断浪","群昵称":"断浪","世界":"风云","部":"风云","战力":5000000,"时间点":"服下龙元","处境":"断浪手上有两条互相矛盾的消息，眼下只能确认一件事，需要阻止剑冢异动波及山村。","专长":"火麟剑","性格":"野心勃勃","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要阻止剑冢异动波及山村，最坏的代价由谁承担？","改命点":"在服下龙元协助断浪作出与原经历不同的选择，追踪「火麟剑」相关的后果。","开场白":"断浪在此。有人托我阻止剑冢异动波及山村。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"凌云窟赤石","落点":"行囊","品阶":"黄","说明":"断浪托群友收下的凌云窟赤石，可作行旅之用或换取当地物资。","出处":"风云"},{"名称":"火麟纹护臂","落点":"行囊","品阶":"紫","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"风云"},{"名称":"蚀日剑法火麟蚀日","落点":"功法","品阶":"紫","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"风云"},{"名称":"龙元烈劲驭火法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"风云"}]},{"成员ID":"f161478a8858","姓名":"聂风","群昵称":"聂风","世界":"风云","部":"风云","战力":400000,"时间点":"魔刀大成","处境":"聂风打算阻止剑冢异动波及山村，正在安排接应的人手。","专长":"雪饮狂刀","性格":"仁慈重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起阻止剑冢异动波及山村。","改命点":"在魔刀大成协助聂风作出与原经历不同的选择，追踪「雪饮狂刀」相关的后果。","开场白":"诸位可以叫我聂风。我只问一句，若有人请你阻止剑冢异动波及山村，你会先做什么？","封口":"散修","红包":[{"名称":"凌云窟血菩提干","落点":"行囊","品阶":"黄","说明":"来自风云的实物，聂风已示范过用法，可在旅途中取用。","出处":"风云"},{"名称":"雪饮刀形磨刀石","落点":"行囊","品阶":"紫","说明":"来自风云的实物，聂风已示范过用法，可在旅途中取用。","出处":"风云"},{"名称":"风神腿之风卷楼残","落点":"行囊","品阶":"紫","说明":"聂风托群友收下的风神腿之风卷楼残，可作行旅之用或换取当地物资。","出处":"风云"},{"名称":"魔刀刀势观想图","落点":"精神力","品阶":"红","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"风云"}]},{"成员ID":"c5cb6b44fefd","姓名":"步惊云","群昵称":"步惊云","世界":"风云","部":"风云","战力":32000,"时间点":"绝世好剑认主","处境":"步惊云刚听说有人准备阻止剑冢异动波及山村，决定先核实细节再表态。","专长":"绝世好剑","性格":"沉默决绝","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"阻止剑冢异动波及山村的委托是真是假，谁有办法验明？","改命点":"在绝世好剑认主协助步惊云作出与原经历不同的选择，追踪「绝世好剑」相关的后果。","开场白":"我叫步惊云。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"拜剑山庄黑铁坯","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"风云"},{"名称":"排云披风","落点":"行囊","品阶":"紫","说明":"来自风云的实物，步惊云已示范过用法，可在旅途中取用。","出处":"风云"},{"名称":"剑池淬锋图","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"风云"},{"名称":"排云掌之愁云惨淡","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"风云"}]},{"成员ID":"fee15a2d125f","姓名":"素素","群昵称":"素素","世界":"大唐双龙传","部":"大唐双龙传","战力":8,"时间点":"瓦岗寨相逢","处境":"素素打算接应渡江受困的义军，正在安排接应的人手。","专长":"翟府侍女","性格":"温良重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起接应渡江受困的义军。","改命点":"在瓦岗寨相逢协助素素作出与原经历不同的选择，追踪「翟府侍女」相关的后果。","开场白":"素素在此。我这边正要接应渡江受困的义军。谁有类似的经验？","封口":"散修","红包":[{"名称":"翟府蒸饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"大唐双龙传"},{"名称":"瓦岗布鞋","落点":"行囊","品阶":"白","说明":"来自大唐双龙传的实物，素素已示范过用法，可在旅途中取用。","出处":"大唐双龙传"},{"名称":"双份棉里衣","落点":"行囊","品阶":"黄","说明":"素素托群友收下的双份棉里衣，可作行旅之用或换取当地物资。","出处":"大唐双龙传"},{"名称":"逃难用夹层包袱","落点":"行囊","品阶":"紫","说明":"来自大唐双龙传的实物，素素已示范过用法，可在旅途中取用。","出处":"大唐双龙传"}]},{"成员ID":"4ad7b1e4c961","姓名":"宋玉致","群昵称":"宋玉致","世界":"大唐双龙传","部":"大唐双龙传","战力":60,"时间点":"岭南出行","处境":"宋玉致收到了没有署名的旧信，信里提到了「宋阀千金」。","专长":"宋阀千金","性格":"刚直倔强","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去接应渡江受困的义军的信，为何带着旧识的记号？","改命点":"在岭南出行协助宋玉致作出与原经历不同的选择，追踪「宋阀千金」相关的后果。","开场白":"宋玉致。这封信提到了「宋阀千金」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"岭南荔枝干","落点":"行囊","品阶":"白","说明":"宋玉致托群友收下的岭南荔枝干，可作行旅之用或换取当地物资。","出处":"大唐双龙传"},{"名称":"宋阀船队行笺","落点":"行囊","品阶":"白","说明":"宋玉致带在身边的宋阀船队行笺，留作两界相识的纪念。","出处":"大唐双龙传"},{"名称":"磨刀堂刀架图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"大唐双龙传"},{"名称":"岭南山水商路谱","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"大唐双龙传"}]},{"成员ID":"a8e70869f291","姓名":"石青璇","群昵称":"石青璇","世界":"大唐双龙传","部":"大唐双龙传","战力":300,"时间点":"幽林小筑隐居","处境":"有人借「箫艺」的名头发布消息，石青璇正追查源头。","专长":"箫艺","性格":"清雅独立","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于接应渡江受困的义军，第一份消息是谁传出的？","改命点":"在幽林小筑隐居协助石青璇作出与原经历不同的选择，追踪「箫艺」相关的后果。","开场白":"我叫石青璇。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"幽林竹露","落点":"行囊","品阶":"白","说明":"来自大唐双龙传的实物，石青璇已示范过用法，可在旅途中取用。","出处":"大唐双龙传"},{"名称":"花间短竹箫","落点":"行囊","品阶":"黄","说明":"石青璇托群友收下的花间短竹箫，可作行旅之用或换取当地物资。","出处":"大唐双龙传"},{"名称":"林中回声辨路曲","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"大唐双龙传"},{"名称":"幽林清心箫谱","落点":"精神力","品阶":"紫","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"大唐双龙传"}]},{"成员ID":"8845c8d4e340","姓名":"侯希白","群昵称":"侯希白","世界":"大唐双龙传","部":"大唐双龙传","战力":300,"时间点":"多情公子扬名","处境":"侯希白手上有两条互相矛盾的消息，眼下只能确认一件事，需要接应渡江受困的义军。","专长":"美人扇","性格":"风雅多情","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要接应渡江受困的义军，最坏的代价由谁承担？","改命点":"在多情公子扬名协助侯希白作出与原经历不同的选择，追踪「美人扇」相关的后果。","开场白":"侯希白在此。有人托我接应渡江受困的义军。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"画扇熟宣","落点":"行囊","品阶":"白","说明":"来自大唐双龙传的实物，侯希白已示范过用法，可在旅途中取用。","出处":"大唐双龙传"},{"名称":"胭脂山水颜料","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"大唐双龙传"},{"名称":"美人扇点睛画法","落点":"辅助职业","品阶":"黄","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"大唐双龙传"},{"名称":"花间派折扇点穴式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"大唐双龙传"}]},{"成员ID":"c41b49c44ea0","姓名":"师妃暄","群昵称":"师妃暄","世界":"大唐双龙传","部":"大唐双龙传","战力":3200,"时间点":"慈航静斋入世","处境":"师妃暄刚听说有人准备接应渡江受困的义军，决定先核实细节再表态。","专长":"慈航静斋","性格":"冷静坚定","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"接应渡江受困的义军的委托是真是假，谁有办法验明？","改命点":"在慈航静斋入世协助师妃暄作出与原经历不同的选择，追踪「慈航静斋」相关的后果。","开场白":"师妃暄。先别急着说我是谁。群里有几个人听过「慈航静斋」？","封口":"散修","红包":[{"名称":"帝踏峰清茗","落点":"行囊","品阶":"白","说明":"师妃暄托群友收下的帝踏峰清茗，可作行旅之用或换取当地物资。","出处":"大唐双龙传"},{"名称":"色空剑穗","落点":"行囊","品阶":"黄","说明":"来自大唐双龙传的实物，师妃暄已示范过用法，可在旅途中取用。","出处":"大唐双龙传"},{"名称":"剑心澄明静坐法","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"大唐双龙传"},{"名称":"慈航剑典心有灵犀篇","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"大唐双龙传"}]},{"成员ID":"f8c074d7f9c7","姓名":"婠婠","群昵称":"婠婠","世界":"大唐双龙传","部":"大唐双龙传","战力":3200,"时间点":"阴癸派传人","处境":"婠婠刚听说有人准备接应渡江受困的义军，决定先核实细节再表态。","专长":"天魔大法","性格":"狡黠痴情","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"接应渡江受困的义军的委托是真是假，谁有办法验明？","改命点":"在阴癸派传人协助婠婠作出与原经历不同的选择，追踪「天魔大法」相关的后果。","开场白":"诸位可以叫我婠婠。我只问一句，若有人请你接应渡江受困的义军，你会先做什么？","封口":"散修","红包":[{"名称":"赤足金铃","落点":"行囊","品阶":"白","说明":"来自大唐双龙传的实物，婠婠已示范过用法，可在旅途中取用。","出处":"大唐双龙传"},{"名称":"天魔缎仿绫","落点":"行囊","品阶":"黄","说明":"婠婠托群友收下的天魔缎仿绫，可作行旅之用或换取当地物资。","出处":"大唐双龙传"},{"名称":"双刃回旋舞","落点":"行囊","品阶":"黄","说明":"婠婠托群友收下的双刃回旋舞，可作行旅之用或换取当地物资。","出处":"大唐双龙传"},{"名称":"天魔力场牵引诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"大唐双龙传"}]},{"成员ID":"3f42d7f46dad","姓名":"徐子陵","群昵称":"徐子陵","世界":"大唐双龙传","部":"大唐双龙传","战力":3200,"时间点":"长生诀大成","处境":"徐子陵想用江都素包交换异界见闻。","专长":"长生诀","性格":"淡泊重义","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「接应渡江受困的义军」这样的难题。","改命点":"在长生诀大成协助徐子陵作出与原经历不同的选择，追踪「长生诀」相关的后果。","开场白":"徐子陵在此。先送个见面礼如何？我这里还有江都素包，想换个异界故事。","封口":"散修","红包":[{"名称":"江都素包","落点":"行囊","品阶":"白","说明":"来自大唐双龙传的实物，徐子陵已示范过用法，可在旅途中取用。","出处":"大唐双龙传"},{"名称":"石窟佛像拓片","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"大唐双龙传"},{"名称":"九字真言手印","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"大唐双龙传"},{"名称":"长生诀清心行气图","落点":"精神力","品阶":"紫","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"大唐双龙传"}]},{"成员ID":"75ee14ebdd4d","姓名":"寇仲","群昵称":"寇仲","世界":"大唐双龙传","部":"大唐双龙传","战力":3200,"时间点":"少帅军统军","处境":"寇仲想用扬州咸肉包交换异界见闻。","专长":"井中月","性格":"豪迈机变","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「接应渡江受困的义军」这样的难题。","改命点":"在少帅军统军协助寇仲作出与原经历不同的选择，追踪「井中月」相关的后果。","开场白":"寇仲在此。先送个见面礼如何？我这里还有扬州咸肉包，想换个异界故事。","封口":"散修","红包":[{"名称":"扬州咸肉包","落点":"行囊","品阶":"白","说明":"寇仲托群友收下的扬州咸肉包，可作行旅之用或换取当地物资。","出处":"大唐双龙传"},{"名称":"少帅军行粮袋","落点":"行囊","品阶":"黄","说明":"寇仲带在身边的少帅军行粮袋，留作两界相识的纪念。","出处":"大唐双龙传"},{"名称":"井中月水战刀路","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"大唐双龙传"},{"名称":"少帅军城防阵图","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"大唐双龙传"}]},{"成员ID":"a98140cc6423","姓名":"石之轩","群昵称":"石之轩","世界":"大唐双龙传","部":"大唐双龙传","战力":3200,"时间点":"不死印法成名","处境":"石之轩刚听说有人准备接应渡江受困的义军，决定先核实细节再表态。","专长":"不死印法","性格":"深沉矛盾","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"接应渡江受困的义军的委托是真是假，谁有办法验明？","改命点":"在不死印法成名协助石之轩作出与原经历不同的选择，追踪「不死印法」相关的后果。","开场白":"我叫石之轩。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"裴矩西域舆图","落点":"行囊","品阶":"白","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"大唐双龙传"},{"名称":"花间墨竹画","落点":"行囊","品阶":"黄","说明":"石之轩托群友收下的花间墨竹画，可作行旅之用或换取当地物资。","出处":"大唐双龙传"},{"名称":"幻魔身法虚实步","落点":"功法","品阶":"黄","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"大唐双龙传"},{"名称":"不死印法借死还生诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"大唐双龙传"}]},{"成员ID":"03ceec29df8e","姓名":"傅采林","群昵称":"傅采林","世界":"大唐双龙传","部":"大唐双龙传","战力":32000,"时间点":"高丽剑圣","处境":"傅采林手上有两条互相矛盾的消息，眼下只能确认一件事，需要接应渡江受困的义军。","专长":"弈剑大师","性格":"孤高清雅","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要接应渡江受困的义军，最坏的代价由谁承担？","改命点":"在高丽剑圣协助傅采林作出与原经历不同的选择，追踪「弈剑大师」相关的后果。","开场白":"傅采林在此。有人托我接应渡江受困的义军。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"高丽白子棋罐","落点":"行囊","品阶":"白","说明":"傅采林带在身边的高丽白子棋罐，留作两界相识的纪念。","出处":"大唐双龙传"},{"名称":"弈剑阁残棋","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"大唐双龙传"},{"名称":"料敌剑路棋谱","落点":"辅助职业","品阶":"黄","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"大唐双龙传"},{"名称":"弈剑术先手诀","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"大唐双龙传"}]},{"成员ID":"d3a893cb3a4e","姓名":"徐四","群昵称":"徐四","世界":"一人之下","部":"一人之下","战力":60,"时间点":"华北区负责人","处境":"徐四打算寻回误入禁地的异人，正在安排接应的人手。","专长":"哪都通主管","性格":"散漫老练","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起寻回误入禁地的异人。","改命点":"在华北区负责人协助徐四作出与原经历不同的选择，追踪「哪都通主管」相关的后果。","开场白":"徐四在此。我这边正要寻回误入禁地的异人。谁有类似的经验？","封口":"散修","红包":[{"名称":"哪都通快递袋","落点":"行囊","品阶":"白","说明":"徐四带在身边的哪都通快递袋，留作两界相识的纪念。","出处":"一人之下"},{"名称":"华北分区工装","落点":"行囊","品阶":"白","说明":"徐四带在身边的华北分区工装，留作两界相识的纪念。","出处":"一人之下"},{"名称":"临时工出勤报销表","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"一人之下"},{"名称":"阿威十八式招式图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"一人之下"}]},{"成员ID":"36b94ddbf94c","姓名":"柳妍妍","群昵称":"柳妍妍","世界":"一人之下","部":"一人之下","战力":300,"时间点":"湘西出走","处境":"柳妍妍刚听说有人准备寻回误入禁地的异人，决定先核实细节再表态。","专长":"湘西赶尸","性格":"叛逆直率","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"寻回误入禁地的异人的委托是真是假，谁有办法验明？","改命点":"在湘西出走协助柳妍妍作出与原经历不同的选择，追踪「湘西赶尸」相关的后果。","开场白":"我叫柳妍妍。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"湘西竹背篓","落点":"行囊","品阶":"白","说明":"柳妍妍托群友收下的湘西竹背篓，可作行旅之用或换取当地物资。","出处":"一人之下"},{"名称":"柳家镇尸铃","落点":"行囊","品阶":"黄","说明":"柳妍妍托群友收下的柳家镇尸铃，可作行旅之用或换取当地物资。","出处":"一人之下"},{"名称":"赶尸引路符","落点":"行囊","品阶":"黄","说明":"柳妍妍托群友收下的赶尸引路符，可作行旅之用或换取当地物资。","出处":"一人之下"},{"名称":"以炁驭尸入门法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"一人之下"}]},{"成员ID":"e46d66deb11f","姓名":"陆玲珑","群昵称":"陆玲珑","世界":"一人之下","部":"一人之下","战力":300,"时间点":"罗天大醮参赛","处境":"陆玲珑打算寻回误入禁地的异人，正在安排接应的人手。","专长":"全真弟子","性格":"活泼仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起寻回误入禁地的异人。","改命点":"在罗天大醮参赛协助陆玲珑作出与原经历不同的选择，追踪「全真弟子」相关的后果。","开场白":"诸位可以叫我陆玲珑。我只问一句，若有人请你寻回误入禁地的异人，你会先做什么？","封口":"散修","红包":[{"名称":"粉色发圈","落点":"行囊","品阶":"白","说明":"来自一人之下的实物，陆玲珑已示范过用法，可在旅途中取用。","出处":"一人之下"},{"名称":"大醮比武护手","落点":"行囊","品阶":"黄","说明":"陆玲珑带在身边的大醮比武护手，留作两界相识的纪念。","出处":"一人之下"},{"名称":"全真静功蒲团","落点":"行囊","品阶":"黄","说明":"陆玲珑带在身边的全真静功蒲团，留作两界相识的纪念。","出处":"一人之下"},{"名称":"全真出阳神观想法","落点":"精神力","品阶":"紫","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"一人之下"}]},{"成员ID":"b2bf1397e0dd","姓名":"张楚岚","群昵称":"张楚岚","世界":"一人之下","部":"一人之下","战力":300,"时间点":"龙虎山赴会","处境":"张楚岚手上有两条互相矛盾的消息，眼下只能确认一件事，需要寻回误入禁地的异人。","专长":"阳五雷","性格":"隐忍机敏","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要寻回误入禁地的异人，最坏的代价由谁承担？","改命点":"在龙虎山赴会协助张楚岚作出与原经历不同的选择，追踪「阳五雷」相关的后果。","开场白":"张楚岚在此。有人托我寻回误入禁地的异人。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"龙虎山烤串","落点":"行囊","品阶":"白","说明":"张楚岚托群友收下的龙虎山烤串，可作行旅之用或换取当地物资。","出处":"一人之下"},{"名称":"金光咒练习口令","落点":"辅助职业","品阶":"黄","说明":"收有几组相似记号的区别，解读同源消息时可交叉比对。","出处":"一人之下"},{"名称":"掌心雷控劲靶","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"一人之下"},{"名称":"阳五雷绛宫雷诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"一人之下"}]},{"成员ID":"ede1b7bd94f2","姓名":"诸葛青","群昵称":"诸葛青","世界":"一人之下","部":"一人之下","战力":3200,"时间点":"武侯派下山","处境":"诸葛青想用兰溪酥饼交换异界见闻。","专长":"武侯奇门","性格":"自信好奇","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「寻回误入禁地的异人」这样的难题。","改命点":"在武侯派下山协助诸葛青作出与原经历不同的选择，追踪「武侯奇门」相关的后果。","开场白":"我叫诸葛青。你们那里的规矩听着倒新鲜，我也拿件趣事来换。","封口":"散修","红包":[{"名称":"兰溪酥饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"一人之下"},{"名称":"武侯方位盘","落点":"行囊","品阶":"黄","说明":"诸葛青托群友收下的武侯方位盘，可作行旅之用或换取当地物资。","出处":"一人之下"},{"名称":"听风吟辨声法","落点":"天赋能力","品阶":"紫","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"一人之下"},{"名称":"武侯奇门离字赤炼","落点":"行囊","品阶":"红","说明":"诸葛青托群友收下的武侯奇门离字赤炼，可作行旅之用或换取当地物资。","出处":"一人之下"}]},{"成员ID":"dea4e8aaf334","姓名":"张灵玉","群昵称":"张灵玉","世界":"一人之下","部":"一人之下","战力":3200,"时间点":"天师府亲传","处境":"张灵玉手上有两条互相矛盾的消息，眼下只能确认一件事，需要寻回误入禁地的异人。","专长":"阴五雷","性格":"端正拘谨","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要寻回误入禁地的异人，最坏的代价由谁承担？","改命点":"在天师府亲传协助张灵玉作出与原经历不同的选择，追踪「阴五雷」相关的后果。","开场白":"张灵玉在此。有人托我寻回误入禁地的异人。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"天师府素斋符袋","落点":"行囊","品阶":"白","说明":"来自一人之下的实物，张灵玉已示范过用法，可在旅途中取用。","出处":"一人之下"},{"名称":"水墨练炁纸","落点":"行囊","品阶":"黄","说明":"张灵玉托群友收下的水墨练炁纸，可作行旅之用或换取当地物资。","出处":"一人之下"},{"名称":"金光化形法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"一人之下"},{"名称":"阴五雷水脏雷诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"一人之下"}]},{"成员ID":"64b75c1460f0","姓名":"王也","群昵称":"王也","世界":"一人之下","部":"一人之下","战力":3200,"时间点":"武当山下山","处境":"王也打算寻回误入禁地的异人，正在安排接应的人手。","专长":"风后奇门","性格":"慵懒通透","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起寻回误入禁地的异人。","改命点":"在武当山下山协助王也作出与原经历不同的选择，追踪「风后奇门」相关的后果。","开场白":"王也在此。我这边正要寻回误入禁地的异人。谁有类似的经验？","封口":"散修","红包":[{"名称":"武当保温杯","落点":"行囊","品阶":"白","说明":"便于在巡夜时留住热茶的温度，也能将煎好的药汤带给伤员。","出处":"一人之下"},{"名称":"道长眼罩","落点":"行囊","品阶":"黄","说明":"遮住光线，练习不用目力辨别身旁的脚步和魂力波动。","出处":"一人之下"},{"名称":"太极云手卸力法","落点":"功法","品阶":"紫","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"一人之下"},{"名称":"风后奇门定中宫诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"一人之下"}]},{"成员ID":"3ca3b52695e7","姓名":"冯宝宝","群昵称":"冯宝宝","世界":"一人之下","部":"一人之下","战力":3200,"时间点":"华北区临时工","处境":"冯宝宝刚听说有人准备寻回误入禁地的异人，决定先核实细节再表态。","专长":"超强自愈","性格":"直率淡然","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"寻回误入禁地的异人的委托是真是假，谁有办法验明？","改命点":"在华北区临时工协助冯宝宝作出与原经历不同的选择，追踪「超强自愈」相关的后果。","开场白":"我叫冯宝宝。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"四川红油抄手","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"一人之下"},{"名称":"冈本零点零一式短刀","落点":"行囊","品阶":"黄","说明":"冯宝宝带在身边的冈本零点零一式短刀，留作两界相识的纪念。","出处":"一人之下"},{"名称":"便携折叠铲","落点":"行囊","品阶":"紫","说明":"冯宝宝托群友收下的便携折叠铲，可作行旅之用或换取当地物资。","出处":"一人之下"},{"名称":"以炁驭刀回旋法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"一人之下"}]},{"成员ID":"2b6fd737f9b8","姓名":"陆瑾","群昵称":"陆瑾","世界":"一人之下","部":"一人之下","战力":32000,"时间点":"通天箓传人","处境":"陆瑾想用陆家寿宴陈酿交换异界见闻。","专长":"逆生三重","性格":"刚正豪爽","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「寻回误入禁地的异人」这样的难题。","改命点":"在通天箓传人协助陆瑾作出与原经历不同的选择，追踪「逆生三重」相关的后果。","开场白":"陆瑾在此。先送个见面礼如何？我这里还有陆家寿宴陈酿，想换个异界故事。","封口":"散修","红包":[{"名称":"陆家寿宴陈酿","落点":"行囊","品阶":"白","说明":"陆瑾带在身边的陆家寿宴陈酿，留作两界相识的纪念。","出处":"一人之下"},{"名称":"符箓练字朱砂","落点":"行囊","品阶":"黄","说明":"陆瑾带在身边的符箓练字朱砂，留作两界相识的纪念。","出处":"一人之下"},{"名称":"逆生三重第一重调炁法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"一人之下"},{"名称":"通天箓凌空画符诀","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"一人之下"}]},{"成员ID":"5261d36d86c6","姓名":"张之维","群昵称":"张之维","世界":"一人之下","部":"一人之下","战力":400000,"时间点":"龙虎山老天师","处境":"张之维收到了没有署名的旧信，信里提到了「天师府」。","专长":"天师府","性格":"随和护短","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去寻回误入禁地的异人的信，为何带着旧识的记号？","改命点":"在龙虎山老天师协助张之维作出与原经历不同的选择，追踪「天师府」相关的后果。","开场白":"诸位可以叫我张之维。我只问一句，若有人请你寻回误入禁地的异人，你会先做什么？","封口":"散修","红包":[{"名称":"龙虎山清茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"一人之下"},{"名称":"天师府高功法衣样","落点":"行囊","品阶":"紫","说明":"张之维托群友收下的天师府高功法衣样，可作行旅之用或换取当地物资。","出处":"一人之下"},{"名称":"金光咒化鞭法","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"一人之下"},{"名称":"天师府雷法总纲","落点":"行囊","品阶":"红","说明":"来自一人之下的实物，张之维已示范过用法，可在旅途中取用。","出处":"一人之下"}]},{"成员ID":"95b1711eb0a5","姓名":"高月","群昵称":"高月","世界":"秦时明月","部":"秦时明月","战力":60,"时间点":"镜湖医庄相逢","处境":"高月收到了没有署名的旧信，信里提到了「燕国公主」。","专长":"燕国公主","性格":"温柔聪慧","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去让失控的机关兽停下的信，为何带着旧识的记号？","改命点":"在镜湖医庄相逢协助高月作出与原经历不同的选择，追踪「燕国公主」相关的后果。","开场白":"我叫高月。消息收到了。你认得我，还是只听过我的名字？","封口":"散修","红包":[{"名称":"镜湖荷花糕","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"秦时明月"},{"名称":"蓉姐姐的草药囊","落点":"行囊","品阶":"白","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"秦时明月"},{"名称":"镜湖常见药草图","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"秦时明月"},{"名称":"墨家机关玉环解法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"秦时明月"}]},{"成员ID":"0bb3061a310c","姓名":"荆天明","群昵称":"荆天明","世界":"秦时明月","部":"秦时明月","战力":300,"时间点":"墨家学艺","处境":"荆天明手上有两条互相矛盾的消息，眼下只能确认一件事，需要让失控的机关兽停下。","专长":"墨家巨子","性格":"顽皮重义","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要让失控的机关兽停下，最坏的代价由谁承担？","改命点":"在墨家学艺协助荆天明作出与原经历不同的选择，追踪「墨家巨子」相关的后果。","开场白":"荆天明在此。有人托我让失控的机关兽停下。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"烤山鸡腿","落点":"功法","品阶":"白","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"秦时明月"},{"名称":"墨家木陀螺","落点":"行囊","品阶":"黄","说明":"荆天明托群友收下的墨家木陀螺，可作行旅之用或换取当地物资。","出处":"秦时明月"},{"名称":"非攻机关木样","落点":"行囊","品阶":"黄","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"秦时明月"},{"名称":"解牛刀法切菜篇","落点":"功法","品阶":"紫","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"秦时明月"}]},{"成员ID":"91dd3878b304","姓名":"项少羽","群昵称":"项少羽","世界":"秦时明月","部":"秦时明月","战力":300,"时间点":"项氏少主","处境":"项少羽打算让失控的机关兽停下，正在安排接应的人手。","专长":"项氏少主","性格":"勇猛自信","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起让失控的机关兽停下。","改命点":"在项氏少主协助项少羽作出与原经历不同的选择，追踪「项氏少主」相关的后果。","开场白":"项少羽在此。我这边正要让失控的机关兽停下。谁有类似的经验？","封口":"散修","红包":[{"名称":"楚地麦饭","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"秦时明月"},{"名称":"项氏练力石锁","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"秦时明月"},{"名称":"破阵霸王枪法","落点":"功法","品阶":"黄","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"秦时明月"},{"名称":"楚军车阵指挥图","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"秦时明月"}]},{"成员ID":"b18bd8b7a98f","姓名":"石兰","群昵称":"石兰","世界":"秦时明月","部":"秦时明月","战力":300,"时间点":"蜀山行旅","处境":"石兰刚听说有人准备让失控的机关兽停下，决定先核实细节再表态。","专长":"蜀山虞渊护卫","性格":"沉静坚韧","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"让失控的机关兽停下的委托是真是假，谁有办法验明？","改命点":"在蜀山行旅协助石兰作出与原经历不同的选择，追踪「蜀山虞渊护卫」相关的后果。","开场白":"我叫石兰。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"桑海客栈食盒","落点":"行囊","品阶":"白","说明":"石兰带在身边的桑海客栈食盒，留作两界相识的纪念。","出处":"秦时明月"},{"名称":"蜀山草药香袋","落点":"行囊","品阶":"黄","说明":"石兰带在身边的蜀山草药香袋，留作两界相识的纪念。","出处":"秦时明月"},{"名称":"黑豹呼唤哨","落点":"行囊","品阶":"黄","说明":"石兰托群友收下的黑豹呼唤哨，可作行旅之用或换取当地物资。","出处":"秦时明月"},{"名称":"蜀山隐匿步法","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"秦时明月"}]},{"成员ID":"cfa5247fd29e","姓名":"雪女","群昵称":"雪女","世界":"秦时明月","部":"秦时明月","战力":300,"时间点":"墨家统领","处境":"雪女刚听说有人准备让失控的机关兽停下，决定先核实细节再表态。","专长":"凌波飞燕","性格":"清冷深情","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"让失控的机关兽停下的委托是真是假，谁有办法验明？","改命点":"在墨家统领协助雪女作出与原经历不同的选择，追踪「凌波飞燕」相关的后果。","开场白":"雪女。先别急着说我是谁。群里有几个人听过「凌波飞燕」？","封口":"散修","红包":[{"名称":"燕地白绫袖","落点":"行囊","品阶":"白","说明":"雪女托群友收下的燕地白绫袖，可作行旅之用或换取当地物资。","出处":"秦时明月"},{"名称":"妃雪阁飞雪簪","落点":"行囊","品阶":"黄","说明":"雪女带在身边的妃雪阁飞雪簪，留作两界相识的纪念。","出处":"秦时明月"},{"名称":"白雪笛谱","落点":"辅助职业","品阶":"黄","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"秦时明月"},{"名称":"凌波飞燕舞步图","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"秦时明月"}]},{"成员ID":"adaba5c48225","姓名":"白凤","群昵称":"白凤","世界":"秦时明月","部":"秦时明月","战力":3200,"时间点":"流沙行走","处境":"白凤收到了没有署名的旧信，信里提到了「驭鸟轻功」。","专长":"驭鸟轻功","性格":"孤傲洒脱","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去让失控的机关兽停下的信，为何带着旧识的记号？","改命点":"在流沙行走协助白凤作出与原经历不同的选择，追踪「驭鸟轻功」相关的后果。","开场白":"白凤。这封信提到了「驭鸟轻功」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"白鸟羽饰","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"秦时明月"},{"名称":"鸟群引路哨","落点":"行囊","品阶":"黄","说明":"白凤托群友收下的鸟群引路哨，可作行旅之用或换取当地物资。","出处":"秦时明月"},{"名称":"羽刃回旋法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"秦时明月"},{"名称":"凤舞六幻步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"秦时明月"}]},{"成员ID":"9af990b338f2","姓名":"高渐离","群昵称":"高渐离","世界":"秦时明月","部":"秦时明月","战力":3200,"时间点":"水寒剑在手","处境":"高渐离打算让失控的机关兽停下，正在安排接应的人手。","专长":"水寒剑","性格":"沉默重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起让失控的机关兽停下。","改命点":"在水寒剑在手协助高渐离作出与原经历不同的选择，追踪「水寒剑」相关的后果。","开场白":"诸位可以叫我高渐离。我只问一句，若有人请你让失控的机关兽停下，你会先做什么？","封口":"散修","红包":[{"名称":"燕国酒肆浊酿","落点":"行囊","品阶":"白","说明":"高渐离带在身边的燕国酒肆浊酿，留作两界相识的纪念。","出处":"秦时明月"},{"名称":"击筑竹尺","落点":"行囊","品阶":"黄","说明":"来自秦时明月的实物，高渐离已示范过用法，可在旅途中取用。","出处":"秦时明月"},{"名称":"易水送别曲","落点":"行囊","品阶":"黄","说明":"高渐离托群友收下的易水送别曲，可作行旅之用或换取当地物资。","出处":"秦时明月"},{"名称":"易水寒凝冰剑式","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"秦时明月"}]},{"成员ID":"1e4cd0ad5106","姓名":"卫庄","群昵称":"卫庄","世界":"秦时明月","部":"秦时明月","战力":3200,"时间点":"流沙首领","处境":"卫庄刚听说有人准备让失控的机关兽停下，决定先核实细节再表态。","专长":"鲨齿剑","性格":"冷傲果断","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"让失控的机关兽停下的委托是真是假，谁有办法验明？","改命点":"在流沙首领协助卫庄作出与原经历不同的选择，追踪「鲨齿剑」相关的后果。","开场白":"卫庄。先别急着说我是谁。群里有几个人听过「鲨齿剑」？","封口":"散修","红包":[{"名称":"流沙黑金腰扣","落点":"行囊","品阶":"白","说明":"卫庄带在身边的流沙黑金腰扣，留作两界相识的纪念。","出处":"秦时明月"},{"名称":"鲨齿剑锯纹试刃片","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"秦时明月"},{"名称":"鬼谷横剑拦截式","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"秦时明月"},{"名称":"横贯八方剑势","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"秦时明月"}]},{"成员ID":"4d1f7b30b125","姓名":"盖聂","群昵称":"盖聂","世界":"秦时明月","部":"秦时明月","战力":3200,"时间点":"剑圣出走后","处境":"盖聂刚听说有人准备让失控的机关兽停下，决定先核实细节再表态。","专长":"百步飞剑","性格":"沉稳仁厚","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"让失控的机关兽停下的委托是真是假，谁有办法验明？","改命点":"在剑圣出走后协助盖聂作出与原经历不同的选择，追踪「百步飞剑」相关的后果。","开场白":"盖聂。先别急着说我是谁。群里有几个人听过「百步飞剑」？","封口":"散修","红包":[{"名称":"秦地行军干粮","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"秦时明月"},{"名称":"木剑削制样板","落点":"行囊","品阶":"黄","说明":"盖聂带在身边的木剑削制样板，留作两界相识的纪念。","出处":"秦时明月"},{"名称":"鬼谷吐纳术","落点":"功法","品阶":"黄","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"秦时明月"},{"名称":"百步飞剑纵击诀","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"秦时明月"}]},{"成员ID":"8d0e29cd1a96","姓名":"东皇太一","群昵称":"东皇太一","世界":"秦时明月","部":"秦时明月","战力":32000,"时间点":"阴阳家首领","处境":"东皇太一刚听说有人准备让失控的机关兽停下，决定先核实细节再表态。","专长":"阴阳家首领","性格":"神秘威严","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"让失控的机关兽停下的委托是真是假，谁有办法验明？","改命点":"在阴阳家首领协助东皇太一作出与原经历不同的选择，追踪「阴阳家首领」相关的后果。","开场白":"我叫东皇太一。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"阴阳家星纹锦缎","落点":"行囊","品阶":"白","说明":"来自秦时明月的实物，东皇太一已示范过用法，可在旅途中取用。","出处":"秦时明月"},{"名称":"月相演算盘","落点":"行囊","品阶":"黄","说明":"东皇太一托群友收下的月相演算盘，可作行旅之用或换取当地物资。","出处":"秦时明月"},{"名称":"罗生堂星轨图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"秦时明月"},{"名称":"阴阳五行生克术","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"秦时明月"}]},{"成员ID":"8a1727eff032","姓名":"清瞳","群昵称":"清瞳","世界":"狐妖小红娘","部":"狐妖小红娘","战力":3200,"时间点":"蜘蛛精化形","处境":"清瞳收到了没有署名的旧信，信里提到了「蛛丝织锦」。","专长":"蛛丝织锦","性格":"温柔执着","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去送回一件遗失的续缘信物的信，为何带着旧识的记号？","改命点":"在蜘蛛精化形协助清瞳作出与原经历不同的选择，追踪「蛛丝织锦」相关的后果。","开场白":"清瞳。这封信提到了「蛛丝织锦」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"彩蛛丝线团","落点":"行囊","品阶":"白","说明":"清瞳托群友收下的彩蛛丝线团，可作行旅之用或换取当地物资。","出处":"狐妖小红娘"},{"名称":"花鸟织锦帕","落点":"行囊","品阶":"黄","说明":"清瞳托群友收下的花鸟织锦帕，可作行旅之用或换取当地物资。","出处":"狐妖小红娘"},{"名称":"山河织景图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"狐妖小红娘"},{"名称":"千丝结网织阵法","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"狐妖小红娘"}]},{"成员ID":"11a38cdfe35f","姓名":"翠玉灵","群昵称":"翠玉灵","世界":"狐妖小红娘","部":"狐妖小红娘","战力":3200,"时间点":"水蛭族行医","处境":"翠玉灵打算送回一件遗失的续缘信物，正在安排接应的人手。","专长":"水蛭精医师","性格":"爽朗热心","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起送回一件遗失的续缘信物。","改命点":"在水蛭族行医协助翠玉灵作出与原经历不同的选择，追踪「水蛭精医师」相关的后果。","开场白":"翠玉灵在此。我这边正要送回一件遗失的续缘信物。谁有类似的经验？","封口":"散修","红包":[{"名称":"水蛭族药膏","落点":"行囊","品阶":"白","说明":"翠玉灵托群友收下的水蛭族药膏，可作行旅之用或换取当地物资。","出处":"狐妖小红娘"},{"名称":"翠玉诊脉丝","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"狐妖小红娘"},{"名称":"妖伤辨治图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"狐妖小红娘"},{"名称":"水蛭族接脉医术","落点":"辅助职业","品阶":"红","说明":"从辨材到用量逐项练习，可减少配药时损耗与药性冲突。","出处":"狐妖小红娘"}]},{"成员ID":"9787c16a3e8d","姓名":"厉雪扬","群昵称":"厉雪扬","世界":"狐妖小红娘","部":"狐妖小红娘","战力":32000,"时间点":"厉家出行","处境":"有人借「冰将军」的名头发布消息，厉雪扬正追查源头。","专长":"冰将军","性格":"刚烈直率","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于送回一件遗失的续缘信物，第一份消息是谁传出的？","改命点":"在厉家出行协助厉雪扬作出与原经历不同的选择，追踪「冰将军」相关的后果。","开场白":"我叫厉雪扬。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"边塞冻梨","落点":"行囊","品阶":"白","说明":"来自狐妖小红娘的实物，厉雪扬已示范过用法，可在旅途中取用。","出处":"狐妖小红娘"},{"名称":"厉家练枪木杆","落点":"行囊","品阶":"黄","说明":"厉雪扬带在身边的厉家练枪木杆，留作两界相识的纪念。","出处":"狐妖小红娘"},{"名称":"冰凌长枪防滑缠带","落点":"行囊","品阶":"紫","说明":"厉雪扬托群友收下的冰凌长枪防滑缠带，可作行旅之用或换取当地物资。","出处":"狐妖小红娘"},{"名称":"冰将军破阵枪式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"狐妖小红娘"}]},{"成员ID":"3dd1044f9ab8","姓名":"东方淮竹","群昵称":"东方淮竹","世界":"狐妖小红娘","部":"狐妖小红娘","战力":32000,"时间点":"神火山庄时期","处境":"东方淮竹手上有两条互相矛盾的消息，眼下只能确认一件事，需要送回一件遗失的续缘信物。","专长":"东方灵族","性格":"温婉坚韧","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要送回一件遗失的续缘信物，最坏的代价由谁承担？","改命点":"在神火山庄时期协助东方淮竹作出与原经历不同的选择，追踪「东方灵族」相关的后果。","开场白":"诸位可以叫我东方淮竹。我只问一句，若有人请你送回一件遗失的续缘信物，你会先做什么？","封口":"散修","红包":[{"名称":"南国竹叶茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"狐妖小红娘"},{"名称":"青竹笛坠","落点":"行囊","品阶":"黄","说明":"来自狐妖小红娘的实物，东方淮竹已示范过用法，可在旅途中取用。","出处":"狐妖小红娘"},{"名称":"神火山庄隔焰衣料","落点":"行囊","品阶":"紫","说明":"东方淮竹托群友收下的神火山庄隔焰衣料，可作行旅之用或换取当地物资。","出处":"狐妖小红娘"},{"名称":"竹笛引火控焰法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"狐妖小红娘"}]},{"成员ID":"c99bda5421be","姓名":"王权霸业","群昵称":"王权霸业","世界":"狐妖小红娘","部":"狐妖小红娘","战力":400000,"时间点":"面具团出行","处境":"王权霸业打算送回一件遗失的续缘信物，正在安排接应的人手。","专长":"面具首领","性格":"洒脱重义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起送回一件遗失的续缘信物。","改命点":"在面具团出行协助王权霸业作出与原经历不同的选择，追踪「面具首领」相关的后果。","开场白":"王权霸业在此。我这边正要送回一件遗失的续缘信物。谁有类似的经验？","封口":"散修","红包":[{"名称":"笑脸面具","落点":"行囊","品阶":"黄","说明":"来自狐妖小红娘的实物，王权霸业已示范过用法，可在旅途中取用。","出处":"狐妖小红娘"},{"名称":"面具团信号烟火","落点":"行囊","品阶":"紫","说明":"可在小队分散行动前约定联络暗号，遇险时通知同伴接应。","出处":"狐妖小红娘"},{"名称":"踏剑御空步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"狐妖小红娘"},{"名称":"王权剑意破障式","落点":"精神力","品阶":"红","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"狐妖小红娘"}]},{"成员ID":"a7f09cee4d6e","姓名":"涂山容容","群昵称":"涂山容容","世界":"狐妖小红娘","部":"狐妖小红娘","战力":400000,"时间点":"涂山掌账","处境":"涂山容容刚听说有人准备送回一件遗失的续缘信物，决定先核实细节再表态。","专长":"易容妖术","性格":"精明沉着","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"送回一件遗失的续缘信物的委托是真是假，谁有办法验明？","改命点":"在涂山掌账协助涂山容容作出与原经历不同的选择，追踪「易容妖术」相关的后果。","开场白":"我叫涂山容容。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"涂山小算盘","落点":"行囊","品阶":"黄","说明":"涂山容容托群友收下的涂山小算盘，可作行旅之用或换取当地物资。","出处":"狐妖小红娘"},{"名称":"狐妖客栈折扣券","落点":"行囊","品阶":"紫","说明":"来自狐妖小红娘的实物，涂山容容已示范过用法，可在旅途中取用。","出处":"狐妖小红娘"},{"名称":"千颜易容练习面片","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"狐妖小红娘"},{"名称":"狐念之术移物诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"狐妖小红娘"}]},{"成员ID":"00c618592a97","姓名":"王权富贵","群昵称":"王权富贵","世界":"狐妖小红娘","部":"狐妖小红娘","战力":400000,"时间点":"王权剑在手","处境":"王权富贵刚听说有人准备送回一件遗失的续缘信物，决定先核实细节再表态。","专长":"道门兵人","性格":"冷静坚毅","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"送回一件遗失的续缘信物的委托是真是假，谁有办法验明？","改命点":"在王权剑在手协助王权富贵作出与原经历不同的选择，追踪「道门兵人」相关的后果。","开场白":"王权富贵。先别急着说我是谁。群里有几个人听过「道门兵人」？","封口":"散修","红包":[{"名称":"王权府练剑沙袋","落点":"行囊","品阶":"黄","说明":"来自狐妖小红娘的实物，王权富贵已示范过用法，可在旅途中取用。","出处":"狐妖小红娘"},{"名称":"剑庐静坐香","落点":"行囊","品阶":"紫","说明":"王权富贵托群友收下的剑庐静坐香，可作行旅之用或换取当地物资。","出处":"狐妖小红娘"},{"名称":"道门兵人出剑靶","落点":"行囊","品阶":"紫","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"狐妖小红娘"},{"名称":"天地一剑起手式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"狐妖小红娘"}]},{"成员ID":"4bbcd8fccaa2","姓名":"梵云飞","群昵称":"梵云飞","世界":"狐妖小红娘","部":"狐妖小红娘","战力":5000000,"时间点":"西西域皇子","处境":"梵云飞收到了没有署名的旧信，信里提到了「西西域狐皇」。","专长":"西西域狐皇","性格":"憨厚专情","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去送回一件遗失的续缘信物的信，为何带着旧识的记号？","改命点":"在西西域皇子协助梵云飞作出与原经历不同的选择，追踪「西西域狐皇」相关的后果。","开场白":"梵云飞。这封信提到了「西西域狐皇」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"西西域蜜枣","落点":"行囊","品阶":"黄","说明":"梵云飞托群友收下的西西域蜜枣，可作行旅之用或换取当地物资。","出处":"狐妖小红娘"},{"名称":"沙狐御风巾","落点":"行囊","品阶":"紫","说明":"梵云飞托群友收下的沙狐御风巾，可作行旅之用或换取当地物资。","出处":"狐妖小红娘"},{"名称":"沙舟流沙舵","落点":"行囊","品阶":"紫","说明":"梵云飞托群友收下的沙舟流沙舵，可作行旅之用或换取当地物资。","出处":"狐妖小红娘"},{"名称":"万沙归宗聚沙诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"狐妖小红娘"}]},{"成员ID":"d481c4c15e83","姓名":"东方月初","群昵称":"东方月初","世界":"狐妖小红娘","部":"狐妖小红娘","战力":90000000,"时间点":"一气道盟盟主","处境":"有人借「纯质阳炎」的名头发布消息，东方月初正追查源头。","专长":"纯质阳炎","性格":"不羁深情","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于送回一件遗失的续缘信物，第一份消息是谁传出的？","改命点":"在一气道盟盟主协助东方月初作出与原经历不同的选择，追踪「纯质阳炎」相关的后果。","开场白":"我叫东方月初。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"加长糖葫芦","落点":"行囊","品阶":"黄","说明":"东方月初托群友收下的加长糖葫芦，可作行旅之用或换取当地物资。","出处":"狐妖小红娘"},{"名称":"道盟通行符","落点":"行囊","品阶":"紫","说明":"东方月初托群友收下的道盟通行符，可作行旅之用或换取当地物资。","出处":"狐妖小红娘"},{"名称":"道盟破阵符图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"狐妖小红娘"},{"名称":"纯质阳炎控火诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"狐妖小红娘"}]},{"成员ID":"506160c48672","姓名":"涂山红红","群昵称":"涂山红红","世界":"狐妖小红娘","部":"狐妖小红娘","战力":90000000,"时间点":"妖盟盟主","处境":"涂山红红刚听说有人准备送回一件遗失的续缘信物，决定先核实细节再表态。","专长":"绝缘之爪","性格":"冷傲护短","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"送回一件遗失的续缘信物的委托是真是假，谁有办法验明？","改命点":"在妖盟盟主协助涂山红红作出与原经历不同的选择，追踪「绝缘之爪」相关的后果。","开场白":"涂山红红。先别急着说我是谁。群里有几个人听过「绝缘之爪」？","封口":"散修","红包":[{"名称":"涂山红绳铃","落点":"行囊","品阶":"黄","说明":"涂山红红托群友收下的涂山红绳铃，可作行旅之用或换取当地物资。","出处":"狐妖小红娘"},{"名称":"苦情树落花香包","落点":"行囊","品阶":"紫","说明":"来自狐妖小红娘的实物，涂山红红已示范过用法，可在旅途中取用。","出处":"狐妖小红娘"},{"名称":"妖盟止战令摹本","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"狐妖小红娘"},{"名称":"绝缘之爪空手接刃式","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"狐妖小红娘"}]},{"成员ID":"171faa0b8728","姓名":"陆林轩","群昵称":"陆林轩","世界":"画江湖之不良人","部":"画江湖之不良人","战力":300,"时间点":"剑庐学艺后","处境":"陆林轩打算查实龙泉宝藏的假线索，正在安排接应的人手。","专长":"青莲剑歌","性格":"开朗直率","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查实龙泉宝藏的假线索。","改命点":"在剑庐学艺后协助陆林轩作出与原经历不同的选择，追踪「青莲剑歌」相关的后果。","开场白":"诸位可以叫我陆林轩。我只问一句，若有人请你查实龙泉宝藏的假线索，你会先做什么？","封口":"散修","红包":[{"名称":"剑庐野菜饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"画江湖之不良人"},{"名称":"青莲剑穗","落点":"行囊","品阶":"黄","说明":"来自画江湖之不良人的实物，陆林轩已示范过用法，可在旅途中取用。","出处":"画江湖之不良人"},{"名称":"断剑藏锋短鞘","落点":"行囊","品阶":"黄","说明":"陆林轩带在身边的断剑藏锋短鞘，留作两界相识的纪念。","出处":"画江湖之不良人"},{"名称":"青莲剑歌起剑式","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"画江湖之不良人"}]},{"成员ID":"f2bd770d05e7","姓名":"姬如雪","群昵称":"姬如雪","世界":"画江湖之不良人","部":"画江湖之不良人","战力":300,"时间点":"幻音坊外派","处境":"姬如雪打算查实龙泉宝藏的假线索，正在安排接应的人手。","专长":"素心剑","性格":"冷静忠贞","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查实龙泉宝藏的假线索。","改命点":"在幻音坊外派协助姬如雪作出与原经历不同的选择，追踪「素心剑」相关的后果。","开场白":"我叫姬如雪。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"幻音坊桂花酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"画江湖之不良人"},{"名称":"素心剑护手饰","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"画江湖之不良人"},{"名称":"幻音坊潜行曲","落点":"行囊","品阶":"黄","说明":"姬如雪带在身边的幻音坊潜行曲，留作两界相识的纪念。","出处":"画江湖之不良人"},{"名称":"素心剑回雪式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"画江湖之不良人"}]},{"成员ID":"8d364baff91d","姓名":"蚩梦","群昵称":"蚩梦","世界":"画江湖之不良人","部":"画江湖之不良人","战力":300,"时间点":"万毒窟出走","处境":"蚩梦想用娆疆酸汤鱼干交换异界见闻。","专长":"音律御蛊","性格":"俏皮执着","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「查实龙泉宝藏的假线索」这样的难题。","改命点":"在万毒窟出走协助蚩梦作出与原经历不同的选择，追踪「音律御蛊」相关的后果。","开场白":"蚩梦在此。先送个见面礼如何？我这里还有娆疆酸汤鱼干，想换个异界故事。","封口":"散修","红包":[{"名称":"娆疆酸汤鱼干","落点":"行囊","品阶":"白","说明":"蚩梦带在身边的娆疆酸汤鱼干，留作两界相识的纪念。","出处":"画江湖之不良人"},{"名称":"小虫笛","落点":"行囊","品阶":"黄","说明":"蚩梦带在身边的小虫笛，留作两界相识的纪念。","出处":"画江湖之不良人"},{"名称":"识蛊竹筒","落点":"行囊","品阶":"黄","说明":"来自画江湖之不良人的实物，蚩梦已示范过用法，可在旅途中取用。","出处":"画江湖之不良人"},{"名称":"音律驭蛊曲","落点":"行囊","品阶":"紫","说明":"蚩梦托群友收下的音律驭蛊曲，可作行旅之用或换取当地物资。","出处":"画江湖之不良人"}]},{"成员ID":"9e0f3aae1ae4","姓名":"尤川","群昵称":"尤川","世界":"画江湖之不良人","部":"画江湖之不良人","战力":300,"时间点":"十二峒寻访","处境":"尤川打算查实龙泉宝藏的假线索，正在安排接应的人手。","专长":"羽毛镖","性格":"克制重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查实龙泉宝藏的假线索。","改命点":"在十二峒寻访协助尤川作出与原经历不同的选择，追踪「羽毛镖」相关的后果。","开场白":"尤川在此。我这边正要查实龙泉宝藏的假线索。谁有类似的经验？","封口":"散修","红包":[{"名称":"娆疆羽饰","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"画江湖之不良人"},{"名称":"万毒窟护臂","落点":"行囊","品阶":"黄","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"画江湖之不良人"},{"名称":"羽毛镖平衡样","落点":"行囊","品阶":"黄","说明":"尤川带在身边的羽毛镖平衡样，留作两界相识的纪念。","出处":"画江湖之不良人"},{"名称":"十二峒寻踪山道图","落点":"行囊","品阶":"紫","说明":"标出了可供停驻的地点与险处，出发前须核对沿途变化。","出处":"画江湖之不良人"}]},{"成员ID":"897728942c1d","姓名":"张子凡","群昵称":"张子凡","世界":"画江湖之不良人","部":"画江湖之不良人","战力":3200,"时间点":"通文馆少主","处境":"张子凡刚听说有人准备查实龙泉宝藏的假线索，决定先核实细节再表态。","专长":"五雷天心诀","性格":"儒雅机敏","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查实龙泉宝藏的假线索的委托是真是假，谁有办法验明？","改命点":"在通文馆少主协助张子凡作出与原经历不同的选择，追踪「五雷天心诀」相关的后果。","开场白":"我叫张子凡。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"通文馆酒葫芦","落点":"行囊","品阶":"白","说明":"张子凡带在身边的通文馆酒葫芦，留作两界相识的纪念。","出处":"画江湖之不良人"},{"名称":"晋星刺仿样","落点":"行囊","品阶":"黄","说明":"张子凡托群友收下的晋星刺仿样，可作行旅之用或换取当地物资。","出处":"画江湖之不良人"},{"名称":"折扇藏刺机关图","落点":"辅助职业","品阶":"黄","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"画江湖之不良人"},{"名称":"至圣乾坤功行气篇","落点":"功法","品阶":"紫","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"画江湖之不良人"}]},{"成员ID":"286800f0961c","姓名":"侯卿","群昵称":"侯卿","世界":"画江湖之不良人","部":"画江湖之不良人","战力":3200,"时间点":"尸祖现世","处境":"侯卿手上有两条互相矛盾的消息，眼下只能确认一件事，需要查实龙泉宝藏的假线索。","专长":"泣血录","性格":"洒脱爱美","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要查实龙泉宝藏的假线索，最坏的代价由谁承担？","改命点":"在尸祖现世协助侯卿作出与原经历不同的选择，追踪「泣血录」相关的后果。","开场白":"侯卿在此。有人托我查实龙泉宝藏的假线索。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"尸祖骨笛坠","落点":"行囊","品阶":"白","说明":"侯卿托群友收下的尸祖骨笛坠，可作行旅之用或换取当地物资。","出处":"画江湖之不良人"},{"名称":"白衣避尘粉","落点":"行囊","品阶":"黄","说明":"侯卿托群友收下的白衣避尘粉，可作行旅之用或换取当地物资。","出处":"画江湖之不良人"},{"名称":"湘西赶尸笛谱","落点":"辅助职业","品阶":"黄","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"画江湖之不良人"},{"名称":"泣血录换血法残篇","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"画江湖之不良人"}]},{"成员ID":"daedbf2d7259","姓名":"女帝","群昵称":"女帝","世界":"画江湖之不良人","部":"画江湖之不良人","战力":3200,"时间点":"幻音坊掌权","处境":"女帝打算查实龙泉宝藏的假线索，正在安排接应的人手。","专长":"幻音坊","性格":"威严深情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查实龙泉宝藏的假线索。","改命点":"在幻音坊掌权协助女帝作出与原经历不同的选择，追踪「幻音坊」相关的后果。","开场白":"女帝在此。我这边正要查实龙泉宝藏的假线索。谁有类似的经验？","封口":"散修","红包":[{"名称":"岐国牡丹酥","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"画江湖之不良人"},{"名称":"喂猫银铃球","落点":"行囊","品阶":"黄","说明":"女帝托群友收下的喂猫银铃球，可作行旅之用或换取当地物资。","出处":"画江湖之不良人"},{"名称":"九天圣姬合奏谱","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"画江湖之不良人"},{"名称":"幻音诀御音法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"画江湖之不良人"}]},{"成员ID":"4e65df060586","姓名":"李嗣源","群昵称":"李嗣源","世界":"画江湖之不良人","部":"画江湖之不良人","战力":3200,"时间点":"晋王时期","处境":"李嗣源手上有两条互相矛盾的消息，眼下只能确认一件事，需要查实龙泉宝藏的假线索。","专长":"至圣乾坤功","性格":"阴险隐忍","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要查实龙泉宝藏的假线索，最坏的代价由谁承担？","改命点":"在晋王时期协助李嗣源作出与原经历不同的选择，追踪「至圣乾坤功」相关的后果。","开场白":"诸位可以叫我李嗣源。我只问一句，若有人请你查实龙泉宝藏的假线索，你会先做什么？","封口":"散修","红包":[{"名称":"晋王府折扇","落点":"行囊","品阶":"白","说明":"李嗣源托群友收下的晋王府折扇，可作行旅之用或换取当地物资。","出处":"画江湖之不良人"},{"名称":"通文馆十字令样","落点":"行囊","品阶":"黄","说明":"来自画江湖之不良人的实物，李嗣源已示范过用法，可在旅途中取用。","出处":"画江湖之不良人"},{"名称":"晋地城防舆图","落点":"行囊","品阶":"黄","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"画江湖之不良人"},{"名称":"至圣乾坤功刚柔合劲诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"画江湖之不良人"}]},{"成员ID":"564439c0e120","姓名":"李星云","群昵称":"李星云","世界":"画江湖之不良人","部":"画江湖之不良人","战力":3200,"时间点":"天罡诀修习后","处境":"李星云想用剑庐伤药交换异界见闻。","专长":"华阳针","性格":"洒脱坚毅","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「查实龙泉宝藏的假线索」这样的难题。","改命点":"在天罡诀修习后协助李星云作出与原经历不同的选择，追踪「华阳针」相关的后果。","开场白":"李星云在此。先送个见面礼如何？我这里还有剑庐伤药，想换个异界故事。","封口":"散修","红包":[{"名称":"剑庐伤药","落点":"功法","品阶":"白","说明":"可在猎魂途中应急处理外伤，替受伤的同伴争取等到治疗系魂师赶来的时间。","出处":"画江湖之不良人"},{"名称":"藏针腰带","落点":"行囊","品阶":"黄","说明":"来自画江湖之不良人的实物，李星云已示范过用法，可在旅途中取用。","出处":"画江湖之不良人"},{"名称":"华阳针刺穴图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"画江湖之不良人"},{"名称":"天罡诀内息篇","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"画江湖之不良人"}]},{"成员ID":"8ff788e6a829","姓名":"袁天罡","群昵称":"袁天罡","世界":"画江湖之不良人","部":"画江湖之不良人","战力":32000,"时间点":"不良帅在位","处境":"袁天罡收到了没有署名的旧信，信里提到了「不良帅」。","专长":"不良帅","性格":"老谋深算","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去查实龙泉宝藏的假线索的信，为何带着旧识的记号？","改命点":"在不良帅在位协助袁天罡作出与原经历不同的选择，追踪「不良帅」相关的后果。","开场白":"袁天罡。这封信提到了「不良帅」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"藏锋铁面具","落点":"行囊","品阶":"白","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"画江湖之不良人"},{"名称":"仿制不良人令牌","落点":"行囊","品阶":"黄","说明":"来自画江湖之不良人的实物，袁天罡已示范过用法，可在旅途中取用。","出处":"画江湖之不良人"},{"名称":"龙泉星象推演图","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"画江湖之不良人"},{"名称":"天罡三十六校尉阵谱","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"画江湖之不良人"}]},{"成员ID":"9bd5b6be70a1","姓名":"鸡大保","群昵称":"鸡大保","世界":"伍六七","部":"伍六七","战力":60,"时间点":"理发店开张","处境":"有人借「大保发廊」的名头发布消息，鸡大保正追查源头。","专长":"大保发廊","性格":"精明护短","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于把岛上的居民引到安全地带，第一份消息是谁传出的？","改命点":"在理发店开张协助鸡大保作出与原经历不同的选择，追踪「大保发廊」相关的后果。","开场白":"我叫鸡大保。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"大保发廊洗剪吹券","落点":"行囊","品阶":"白","说明":"鸡大保托群友收下的大保发廊洗剪吹券，可作行旅之用或换取当地物资。","出处":"伍六七"},{"名称":"墨镜鸡冠帽","落点":"行囊","品阶":"白","说明":"鸡大保托群友收下的墨镜鸡冠帽，可作行旅之用或换取当地物资。","出处":"伍六七"},{"名称":"发廊开张招牌画","落点":"行囊","品阶":"黄","说明":"来自伍六七的实物，鸡大保已示范过用法，可在旅途中取用。","出处":"伍六七"},{"名称":"小鸡岛理发店揽客秘笈","落点":"行囊","品阶":"紫","说明":"来自伍六七的实物，鸡大保已示范过用法，可在旅途中取用。","出处":"伍六七"}]},{"成员ID":"792b1b299931","姓名":"可乐","群昵称":"可乐","世界":"伍六七","部":"伍六七","战力":60,"时间点":"小鸡岛求医","处境":"可乐手上有两条互相矛盾的消息，眼下只能确认一件事，需要把岛上的居民引到安全地带。","专长":"异能少女","性格":"乐观调皮","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要把岛上的居民引到安全地带，最坏的代价由谁承担？","改命点":"在小鸡岛求医协助可乐作出与原经历不同的选择，追踪「异能少女」相关的后果。","开场白":"可乐在此。有人托我把岛上的居民引到安全地带。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"冰镇罐装可乐","落点":"行囊","品阶":"白","说明":"可乐带在身边的冰镇罐装可乐，留作两界相识的纪念。","出处":"伍六七"},{"名称":"小鸡岛游玩清单","落点":"行囊","品阶":"白","说明":"来自伍六七的实物，可乐已示范过用法，可在旅途中取用。","出处":"伍六七"},{"名称":"海边心愿相册","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"伍六七"},{"名称":"一日约会寻宝地图","落点":"行囊","品阶":"紫","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"伍六七"}]},{"成员ID":"389163542f1c","姓名":"小飞鸡","群昵称":"小飞鸡","世界":"伍六七","部":"伍六七","战力":300,"时间点":"追随鸡大保","处境":"小飞鸡打算把岛上的居民引到安全地带，正在安排接应的人手。","专长":"飞行变身","性格":"忠勇贪吃","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起把岛上的居民引到安全地带。","改命点":"在追随鸡大保协助小飞鸡作出与原经历不同的选择，追踪「飞行变身」相关的后果。","开场白":"小飞鸡在此。我这边正要把岛上的居民引到安全地带。谁有类似的经验？","封口":"散修","红包":[{"名称":"小鸡岛玉米粒","落点":"行囊","品阶":"白","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"伍六七"},{"名称":"蓝羽毛挂件","落点":"行囊","品阶":"黄","说明":"小飞鸡托群友收下的蓝羽毛挂件，可作行旅之用或换取当地物资。","出处":"伍六七"},{"名称":"高空护目镜","落点":"行囊","品阶":"黄","说明":"小飞鸡托群友收下的高空护目镜，可作行旅之用或换取当地物资。","出处":"伍六七"},{"名称":"飞行变身救援动作图","落点":"天赋能力","品阶":"紫","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"伍六七"}]},{"成员ID":"83c6de7b4a3d","姓名":"梅花十三","群昵称":"梅花十三","世界":"伍六七","部":"伍六七","战力":300,"时间点":"刺客榜历练","处境":"梅花十三刚听说有人准备把岛上的居民引到安全地带，决定先核实细节再表态。","专长":"双短刀","性格":"冷傲心软","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"把岛上的居民引到安全地带的委托是真是假，谁有办法验明？","改命点":"在刺客榜历练协助梅花十三作出与原经历不同的选择，追踪「双短刀」相关的后果。","开场白":"我叫梅花十三。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"梅花发饰","落点":"行囊","品阶":"白","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"伍六七"},{"名称":"斗笠遮雨纱","落点":"行囊","品阶":"黄","说明":"梅花十三托群友收下的斗笠遮雨纱，可作行旅之用或换取当地物资。","出处":"伍六七"},{"名称":"发辫短刃机关样","落点":"行囊","品阶":"黄","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"伍六七"},{"名称":"梅花双刀回身斩","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"伍六七"}]},{"成员ID":"2ba6e8ed5649","姓名":"何大春","群昵称":"何大春","世界":"伍六七","部":"伍六七","战力":3200,"时间点":"金刚不坏成型","处境":"何大春打算把岛上的居民引到安全地带，正在安排接应的人手。","专长":"金刚不坏","性格":"耿直仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起把岛上的居民引到安全地带。","改命点":"在金刚不坏成型协助何大春作出与原经历不同的选择，追踪「金刚不坏」相关的后果。","开场白":"诸位可以叫我何大春。我只问一句，若有人请你把岛上的居民引到安全地带，你会先做什么？","封口":"散修","红包":[{"名称":"海防队哨子","落点":"行囊","品阶":"白","说明":"可在小队分散行动前约定联络暗号，遇险时通知同伴接应。","出处":"伍六七"},{"名称":"保镖训练沙袋","落点":"行囊","品阶":"黄","说明":"何大春带在身边的保镖训练沙袋，留作两界相识的纪念。","出处":"伍六七"},{"名称":"贴身护卫站位图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"伍六七"},{"名称":"金刚不坏童子功初篇","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"伍六七"}]},{"成员ID":"59b341554a83","姓名":"斯特国王子","群昵称":"斯特国王子","世界":"伍六七","部":"伍六七","战力":32000,"时间点":"降临小鸡岛","处境":"斯特国王子刚听说有人准备把岛上的居民引到安全地带，决定先核实细节再表态。","专长":"高科技战甲","性格":"冷静自负","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"把岛上的居民引到安全地带的委托是真是假，谁有办法验明？","改命点":"在降临小鸡岛协助斯特国王子作出与原经历不同的选择，追踪「高科技战甲」相关的后果。","开场白":"斯特国王子。先别急着说我是谁。群里有几个人听过「高科技战甲」？","封口":"散修","红包":[{"名称":"斯特国能量棒","落点":"行囊","品阶":"白","说明":"斯特国王子带在身边的斯特国能量棒，留作两界相识的纪念。","出处":"伍六七"},{"名称":"便携扫描镜","落点":"行囊","品阶":"黄","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"伍六七"},{"名称":"微型悬浮推进器","落点":"行囊","品阶":"紫","说明":"来自伍六七的实物，斯特国王子已示范过用法，可在旅途中取用。","出处":"伍六七"},{"名称":"战甲能量盾模块","落点":"行囊","品阶":"红","说明":"来自伍六七的实物，斯特国王子已示范过用法，可在旅途中取用。","出处":"伍六七"}]},{"成员ID":"1421ffb26d72","姓名":"曼珠沙华","群昵称":"曼珠沙华","世界":"伍六七","部":"伍六七","战力":3200,"时间点":"暗影刺客时期","处境":"有人借「暗影刺客」的名头发布消息，曼珠沙华正追查源头。","专长":"暗影刺客","性格":"妩媚狠辣","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于把岛上的居民引到安全地带，第一份消息是谁传出的？","改命点":"在暗影刺客时期协助曼珠沙华作出与原经历不同的选择，追踪「暗影刺客」相关的后果。","开场白":"我叫曼珠沙华。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"彼岸花发钗","落点":"行囊","品阶":"白","说明":"曼珠沙华托群友收下的彼岸花发钗，可作行旅之用或换取当地物资。","出处":"伍六七"},{"名称":"暗香薄纱","落点":"行囊","品阶":"黄","说明":"来自伍六七的实物，曼珠沙华已示范过用法，可在旅途中取用。","出处":"伍六七"},{"名称":"花瓣暗器盒","落点":"行囊","品阶":"紫","说明":"曼珠沙华托群友收下的花瓣暗器盒，可作行旅之用或换取当地物资。","出处":"伍六七"},{"名称":"彼岸花旋舞杀阵","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"伍六七"}]},{"成员ID":"d837111526b0","姓名":"赤牙","群昵称":"赤牙","世界":"伍六七","部":"伍六七","战力":32000,"时间点":"血魔附体后","处境":"赤牙手上有两条互相矛盾的消息，眼下只能确认一件事，需要把岛上的居民引到安全地带。","专长":"血魔大法","性格":"暴烈痴情","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要把岛上的居民引到安全地带，最坏的代价由谁承担？","改命点":"在血魔附体后协助赤牙作出与原经历不同的选择，追踪「血魔大法」相关的后果。","开场白":"赤牙在此。有人托我把岛上的居民引到安全地带。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"天莲派旧式绑带","落点":"行囊","品阶":"白","说明":"来自伍六七的实物，赤牙已示范过用法，可在旅途中取用。","出处":"伍六七"},{"名称":"练爪硬木靶","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"伍六七"},{"名称":"天莲派拳路图","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"伍六七"},{"名称":"血魔爪破甲招式图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"伍六七"}]},{"成员ID":"78aefb193d0c","姓名":"青凤","群昵称":"青凤","世界":"伍六七","部":"伍六七","战力":32000,"时间点":"暗影刺客统领期","处境":"青凤手上有两条互相矛盾的消息，眼下只能确认一件事，需要把岛上的居民引到安全地带。","专长":"双刀","性格":"隐忍缜密","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要把岛上的居民引到安全地带，最坏的代价由谁承担？","改命点":"在暗影刺客统领期协助青凤作出与原经历不同的选择，追踪「双刀」相关的后果。","开场白":"青凤在此。有人托我把岛上的居民引到安全地带。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"青羽刀穗","落点":"行囊","品阶":"白","说明":"来自伍六七的实物，青凤已示范过用法，可在旅途中取用。","出处":"伍六七"},{"名称":"玄武国双刀架","落点":"行囊","品阶":"黄","说明":"青凤带在身边的玄武国双刀架，留作两界相识的纪念。","出处":"伍六七"},{"名称":"双刀藏锋演武图","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"伍六七"},{"名称":"青凤双刃交错斩","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"伍六七"}]},{"成员ID":"2a1b47e614eb","姓名":"伍六七","群昵称":"伍六七","世界":"伍六七","部":"伍六七","战力":32000,"时间点":"魔刀碎片归位","处境":"伍六七刚听说有人准备把岛上的居民引到安全地带，决定先核实细节再表态。","专长":"魔刀千刃","性格":"乐天重义","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"把岛上的居民引到安全地带的委托是真是假，谁有办法验明？","改命点":"在魔刀碎片归位协助伍六七作出与原经历不同的选择，追踪「魔刀千刃」相关的后果。","开场白":"我叫伍六七。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"牛杂拼盘","落点":"行囊","品阶":"黄","说明":"来自伍六七的实物，伍六七已示范过用法，可在旅途中取用。","出处":"伍六七"},{"名称":"发型大全","落点":"行囊","品阶":"紫","说明":"来自伍六七的实物，伍六七已示范过用法，可在旅途中取用。","出处":"伍六七"},{"名称":"以气御剪练习套装","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"伍六七"},{"名称":"千刃碎片御刀法","落点":"功法","品阶":"红","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"伍六七"}]},{"成员ID":"65e34b81767b","姓名":"曹玄亮","群昵称":"曹玄亮","世界":"镇魂街","部":"镇魂街","战力":300,"时间点":"罗刹街守护","处境":"曹玄亮想用罗刹街巡夜铃交换异界见闻。","专长":"唐流雨","性格":"懂事坚韧","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「守住遭袭的灵槐树」这样的难题。","改命点":"在罗刹街守护协助曹玄亮作出与原经历不同的选择，追踪「唐流雨」相关的后果。","开场白":"曹玄亮在此。先送个见面礼如何？我这里还有罗刹街巡夜铃，想换个异界故事。","封口":"散修","红包":[{"名称":"罗刹街巡夜铃","落点":"行囊","品阶":"白","说明":"曹玄亮带在身边的罗刹街巡夜铃，留作两界相识的纪念。","出处":"镇魂街"},{"名称":"唐门机簧零件","落点":"行囊","品阶":"黄","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"镇魂街"},{"名称":"暗弩藏袖法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"镇魂街"},{"名称":"暴雨梨花针匣图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"镇魂街"}]},{"成员ID":"6a45b1cafe11","姓名":"夏铃","群昵称":"夏铃","世界":"镇魂街","部":"镇魂街","战力":3200,"时间点":"学习灵力后","处境":"夏铃收到了没有署名的旧信，信里提到了「李轩辕」。","专长":"李轩辕","性格":"乐观倔强","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去守住遭袭的灵槐树的信，为何带着旧识的记号？","改命点":"在学习灵力后协助夏铃作出与原经历不同的选择，追踪「李轩辕」相关的后果。","开场白":"诸位可以叫我夏铃。我只问一句，若有人请你守住遭袭的灵槐树，你会先做什么？","封口":"散修","红包":[{"名称":"建筑速写本","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"镇魂街"},{"名称":"镇魂街辨路草图","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"镇魂街"},{"名称":"初学聚灵呼吸法","落点":"功法","品阶":"紫","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"镇魂街"},{"名称":"清风化煞葫芦符","落点":"行囊","品阶":"红","说明":"来自镇魂街的实物，夏铃已示范过用法，可在旅途中取用。","出处":"镇魂街"}]},{"成员ID":"da5e3dc11416","姓名":"朱童","群昵称":"朱童","世界":"镇魂街","部":"镇魂街","战力":3200,"时间点":"召灵初成","处境":"朱童想用竹编虫笼交换异界见闻。","专长":"御虫术","性格":"活泼好强","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「守住遭袭的灵槐树」这样的难题。","改命点":"在召灵初成协助朱童作出与原经历不同的选择，追踪「御虫术」相关的后果。","开场白":"我叫朱童。你们那里的规矩听着倒新鲜，我也拿件趣事来换。","封口":"散修","红包":[{"名称":"竹编虫笼","落点":"行囊","品阶":"白","说明":"来自镇魂街的实物，朱童已示范过用法，可在旅途中取用。","出处":"镇魂街"},{"名称":"诱虫香饵","落点":"行囊","品阶":"黄","说明":"来自镇魂街的实物，朱童已示范过用法，可在旅途中取用。","出处":"镇魂街"},{"名称":"驭虫短哨","落点":"行囊","品阶":"紫","说明":"来自镇魂街的实物，朱童已示范过用法，可在旅途中取用。","出处":"镇魂街"},{"名称":"群虫探路术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"镇魂街"}]},{"成员ID":"50b82bd06d0f","姓名":"阎风吒","群昵称":"阎风吒","世界":"镇魂街","部":"镇魂街","战力":32000,"时间点":"风吒入队","处境":"阎风吒手上有两条互相矛盾的消息，眼下只能确认一件事，需要守住遭袭的灵槐树。","专长":"飞廉","性格":"冲动重义","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要守住遭袭的灵槐树，最坏的代价由谁承担？","改命点":"在风吒入队协助阎风吒作出与原经历不同的选择，追踪「飞廉」相关的后果。","开场白":"阎风吒在此。有人托我守住遭袭的灵槐树。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"迎风彩带","落点":"行囊","品阶":"白","说明":"来自镇魂街的实物，阎风吒已示范过用法，可在旅途中取用。","出处":"镇魂街"},{"名称":"顺风纸鸢","落点":"行囊","品阶":"黄","说明":"来自镇魂街的实物，阎风吒已示范过用法，可在旅途中取用。","出处":"镇魂街"},{"名称":"借风蹬墙步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"镇魂街"},{"名称":"飞廉旋风刃诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"镇魂街"}]},{"成员ID":"3b08674416f5","姓名":"北落师门","群昵称":"北落师门","世界":"镇魂街","部":"镇魂街","战力":400000,"时间点":"羽林街守护","处境":"北落师门打算守住遭袭的灵槐树，正在安排接应的人手。","专长":"石灵明","性格":"坚毅护短","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起守住遭袭的灵槐树。","改命点":"在羽林街守护协助北落师门作出与原经历不同的选择，追踪「石灵明」相关的后果。","开场白":"北落师门在此。我这边正要守住遭袭的灵槐树。谁有类似的经验？","封口":"散修","红包":[{"名称":"羽林街石雕猴","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"镇魂街"},{"名称":"石壁攀援绳","落点":"行囊","品阶":"紫","说明":"北落师门托群友收下的石壁攀援绳，可作行旅之用或换取当地物资。","出处":"镇魂街"},{"名称":"听地辨足术","落点":"天赋能力","品阶":"紫","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"镇魂街"},{"名称":"石灵明御岩拳","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"镇魂街"}]},{"成员ID":"e39f57c41320","姓名":"红莲","群昵称":"红莲","世界":"镇魂街","部":"镇魂街","战力":5000000,"时间点":"红莲出行","处境":"红莲刚听说有人准备守住遭袭的灵槐树，决定先核实细节再表态。","专长":"缇娜","性格":"温和坚韧","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"守住遭袭的灵槐树的委托是真是假，谁有办法验明？","改命点":"在红莲出行协助红莲作出与原经历不同的选择，追踪「缇娜」相关的后果。","开场白":"我叫红莲。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"旅行用圣水瓶","落点":"行囊","品阶":"黄","说明":"红莲带在身边的旅行用圣水瓶，留作两界相识的纪念。","出处":"镇魂街"},{"名称":"缇娜祈祷蜡烛","落点":"行囊","品阶":"紫","说明":"红莲带在身边的缇娜祈祷蜡烛，留作两界相识的纪念。","出处":"镇魂街"},{"名称":"驱魔十字圣印","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"镇魂街"},{"名称":"红莲镇魔祷词","落点":"行囊","品阶":"红","说明":"红莲带在身边的红莲镇魔祷词，留作两界相识的纪念。","出处":"镇魂街"}]},{"成员ID":"3302ddf92fa0","姓名":"刘羽禅","群昵称":"刘羽禅","世界":"镇魂街","部":"镇魂街","战力":5000000,"时间点":"水云街镇守","处境":"刘羽禅刚听说有人准备守住遭袭的灵槐树，决定先核实细节再表态。","专长":"蜀汉武神躯","性格":"温润沉静","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"守住遭袭的灵槐树的委托是真是假，谁有办法验明？","改命点":"在水云街镇守协助刘羽禅作出与原经历不同的选择，追踪「蜀汉武神躯」相关的后果。","开场白":"刘羽禅。先别急着说我是谁。群里有几个人听过「蜀汉武神躯」？","封口":"散修","红包":[{"名称":"水云街梅花酿","落点":"行囊","品阶":"黄","说明":"刘羽禅带在身边的水云街梅花酿，留作两界相识的纪念。","出处":"镇魂街"},{"名称":"冰弦琴码","落点":"行囊","品阶":"紫","说明":"来自镇魂街的实物，刘羽禅已示范过用法，可在旅途中取用。","出处":"镇魂街"},{"名称":"抚琴凝霜指法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"镇魂街"},{"名称":"五虎合击阵谱","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"镇魂街"}]},{"成员ID":"681a8bcaee8f","姓名":"孙斩天","群昵称":"孙斩天","世界":"镇魂街","部":"镇魂街","战力":5000000,"时间点":"悬龙街镇守","处境":"孙斩天想用悬龙街练武绷带交换异界见闻。","专长":"大荒紫电","性格":"豪迈直爽","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「守住遭袭的灵槐树」这样的难题。","改命点":"在悬龙街镇守协助孙斩天作出与原经历不同的选择，追踪「大荒紫电」相关的后果。","开场白":"孙斩天在此。先送个见面礼如何？我这里还有悬龙街练武绷带，想换个异界故事。","封口":"散修","红包":[{"名称":"悬龙街练武绷带","落点":"行囊","品阶":"黄","说明":"可在猎魂途中应急处理外伤，替受伤的同伴争取等到治疗系魂师赶来的时间。","出处":"镇魂街"},{"名称":"引雷铜钉","落点":"行囊","品阶":"紫","说明":"来自镇魂街的实物，孙斩天已示范过用法，可在旅途中取用。","出处":"镇魂街"},{"名称":"雷劲淬体法","落点":"功法","品阶":"紫","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"镇魂街"},{"名称":"大荒紫电引雷式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"镇魂街"}]},{"成员ID":"64bbd64f4b1d","姓名":"曹焱兵","群昵称":"曹焱兵","世界":"镇魂街","部":"镇魂街","战力":400000,"时间点":"武神躯觉醒","处境":"有人借「十殿阎罗」的名头发布消息，曹焱兵正追查源头。","专长":"十殿阎罗","性格":"骄傲重义","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于守住遭袭的灵槐树，第一份消息是谁传出的？","改命点":"在武神躯觉醒协助曹焱兵作出与原经历不同的选择，追踪「十殿阎罗」相关的后果。","开场白":"诸位可以叫我曹焱兵。我只问一句，若有人请你守住遭袭的灵槐树，你会先做什么？","封口":"散修","红包":[{"名称":"罗刹街烤红薯","落点":"行囊","品阶":"黄","说明":"曹焱兵带在身边的罗刹街烤红薯，留作两界相识的纪念。","出处":"镇魂街"},{"名称":"耐火缠棍布","落点":"行囊","品阶":"紫","说明":"曹焱兵托群友收下的耐火缠棍布，可作行旅之用或换取当地物资。","出处":"镇魂街"},{"名称":"魏武卒列阵旗","落点":"行囊","品阶":"红","说明":"曹焱兵带在身边的魏武卒列阵旗，留作两界相识的纪念。","出处":"镇魂街"},{"名称":"十殿阎罗御火棍法","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"镇魂街"}]},{"成员ID":"44be1781d28d","姓名":"皇甫龙斗","群昵称":"皇甫龙斗","世界":"镇魂街","部":"镇魂街","战力":400000000,"时间点":"群英殿旧将时期","处境":"皇甫龙斗刚听说有人准备守住遭袭的灵槐树，决定先核实细节再表态。","专长":"刑天","性格":"豪迈深沉","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"守住遭袭的灵槐树的委托是真是假，谁有办法验明？","改命点":"在群英殿旧将时期协助皇甫龙斗作出与原经历不同的选择，追踪「刑天」相关的后果。","开场白":"皇甫龙斗。先别急着说我是谁。群里有几个人听过「刑天」？","封口":"散修","红包":[{"名称":"群英殿校场沙袋","落点":"行囊","品阶":"黄","说明":"来自镇魂街的实物，皇甫龙斗已示范过用法，可在旅途中取用。","出处":"镇魂街"},{"名称":"重斧磨刃石","落点":"行囊","品阶":"紫","说明":"皇甫龙斗托群友收下的重斧磨刃石，可作行旅之用或换取当地物资。","出处":"镇魂街"},{"名称":"重斧负重桩法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"镇魂街"},{"名称":"刑天干戚战舞","落点":"行囊","品阶":"金","说明":"皇甫龙斗带在身边的刑天干戚战舞，留作两界相识的纪念。","出处":"镇魂街"}]},{"成员ID":"da3ef54d0fa9","姓名":"唐僧","群昵称":"唐僧","世界":"西游记","部":"西游记","战力":8,"时间点":"取经途中","处境":"唐僧打算查清驿馆夜半的妖风，正在安排接应的人手。","专长":"取经人","性格":"慈悲执拗","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查清驿馆夜半的妖风。","改命点":"在取经途中协助唐僧作出与原经历不同的选择，追踪「取经人」相关的后果。","开场白":"唐僧在此。我这边正要查清驿馆夜半的妖风。谁有类似的经验？","封口":"散修","红包":[{"名称":"大唐素饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"西游记"},{"名称":"行脚针线包","落点":"辅助职业","品阶":"白","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"西游记"},{"名称":"异国通关文牒范本","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"西游记"},{"名称":"乌巢禅师心经抄本","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"西游记"}]},{"成员ID":"3193cd5a47bd","姓名":"白骨精","群昵称":"白骨精","世界":"西游记","部":"西游记","战力":400000,"时间点":"白虎岭设局","处境":"白骨精刚听说有人准备查清驿馆夜半的妖风，决定先核实细节再表态。","专长":"变化惑人","性格":"阴险狡诈","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查清驿馆夜半的妖风的委托是真是假，谁有办法验明？","改命点":"在白虎岭设局协助白骨精作出与原经历不同的选择，追踪「变化惑人」相关的后果。","开场白":"我叫白骨精。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"白虎岭野果","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"西游记"},{"名称":"青砂罐障眼法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"西游记"},{"名称":"竹杖化形术","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"西游记"},{"名称":"尸解脱身法","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"西游记"}]},{"成员ID":"ae1d1c1dbe41","姓名":"白龙马","群昵称":"白龙马","世界":"西游记","部":"西游记","战力":400000,"时间点":"化马随行","处境":"白龙马手上有两条互相矛盾的消息，眼下只能确认一件事，需要查清驿馆夜半的妖风。","专长":"西海龙子","性格":"隐忍忠诚","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要查清驿馆夜半的妖风，最坏的代价由谁承担？","改命点":"在化马随行协助白龙马作出与原经历不同的选择，追踪「西海龙子」相关的后果。","开场白":"白龙马在此。有人托我查清驿馆夜半的妖风。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"鹰愁涧泉水","落点":"行囊","品阶":"黄","说明":"白龙马托群友收下的鹰愁涧泉水，可作行旅之用或换取当地物资。","出处":"西游记"},{"名称":"山路护蹄钉","落点":"行囊","品阶":"紫","说明":"白龙马托群友收下的山路护蹄钉，可作行旅之用或换取当地物资。","出处":"西游记"},{"名称":"龙宫识水珠","落点":"行囊","品阶":"紫","说明":"白龙马托群友收下的龙宫识水珠，可作行旅之用或换取当地物资。","出处":"西游记"},{"名称":"玉龙化马诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"西游记"}]},{"成员ID":"9fc184535de4","姓名":"沙僧","群昵称":"沙僧","世界":"西游记","部":"西游记","战力":5000000,"时间点":"流沙河归队","处境":"沙僧刚听说有人准备查清驿馆夜半的妖风，决定先核实细节再表态。","专长":"降妖宝杖","性格":"沉稳勤恳","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查清驿馆夜半的妖风的委托是真是假，谁有办法验明？","改命点":"在流沙河归队协助沙僧作出与原经历不同的选择，追踪「降妖宝杖」相关的后果。","开场白":"沙僧。先别急着说我是谁。群里有几个人听过「降妖宝杖」？","封口":"散修","红包":[{"名称":"流沙河细砂","落点":"行囊","品阶":"黄","说明":"沙僧托群友收下的流沙河细砂，可作行旅之用或换取当地物资。","出处":"西游记"},{"名称":"经担绑扎绳","落点":"行囊","品阶":"紫","说明":"沙僧托群友收下的经担绑扎绳，可作行旅之用或换取当地物资。","出处":"西游记"},{"名称":"逆流潜行法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"西游记"},{"名称":"降妖杖分水势","落点":"行囊","品阶":"红","说明":"沙僧带在身边的降妖杖分水势，留作两界相识的纪念。","出处":"西游记"}]},{"成员ID":"fa90a70a593f","姓名":"猪八戒","群昵称":"猪八戒","世界":"西游记","部":"西游记","战力":5000000,"时间点":"高老庄离开后","处境":"有人借「九齿钉耙」的名头发布消息，猪八戒正追查源头。","专长":"九齿钉耙","性格":"贪吃憨直","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于查清驿馆夜半的妖风，第一份消息是谁传出的？","改命点":"在高老庄离开后协助猪八戒作出与原经历不同的选择，追踪「九齿钉耙」相关的后果。","开场白":"我叫猪八戒。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"高老庄蒸馍","落点":"行囊","品阶":"黄","说明":"猪八戒托群友收下的高老庄蒸馍，可作行旅之用或换取当地物资。","出处":"西游记"},{"名称":"垄间松土耙","落点":"行囊","品阶":"紫","说明":"猪八戒托群友收下的垄间松土耙，可作行旅之用或换取当地物资。","出处":"西游记"},{"名称":"天蓬水战号令","落点":"行囊","品阶":"紫","说明":"猪八戒带在身边的天蓬水战号令，留作两界相识的纪念。","出处":"西游记"},{"名称":"九齿钉耙倒筑法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"西游记"}]},{"成员ID":"4f35320b0933","姓名":"铁扇公主","群昵称":"铁扇公主","世界":"西游记","部":"西游记","战力":90000000,"时间点":"芭蕉洞守扇","处境":"铁扇公主手上有两条互相矛盾的消息，眼下只能确认一件事，需要查清驿馆夜半的妖风。","专长":"芭蕉扇","性格":"刚烈护子","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要查清驿馆夜半的妖风，最坏的代价由谁承担？","改命点":"在芭蕉洞守扇协助铁扇公主作出与原经历不同的选择，追踪「芭蕉扇」相关的后果。","开场白":"诸位可以叫我铁扇公主。我只问一句，若有人请你查清驿馆夜半的妖风，你会先做什么？","封口":"散修","红包":[{"名称":"芭蕉洞香茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"西游记"},{"名称":"翠云山避风纱","落点":"行囊","品阶":"紫","说明":"铁扇公主带在身边的翠云山避风纱，留作两界相识的纪念。","出处":"西游记"},{"名称":"罗刹双剑舞","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"西游记"},{"名称":"太阴扇风诀","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"西游记"}]},{"成员ID":"085c6c339836","姓名":"红孩儿","群昵称":"红孩儿","世界":"西游记","部":"西游记","战力":90000000,"时间点":"火云洞称王","处境":"红孩儿打算查清驿馆夜半的妖风，正在安排接应的人手。","专长":"三昧真火","性格":"骄纵机灵","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查清驿馆夜半的妖风。","改命点":"在火云洞称王协助红孩儿作出与原经历不同的选择，追踪「三昧真火」相关的后果。","开场白":"红孩儿在此。我这边正要查清驿馆夜半的妖风。谁有类似的经验？","封口":"散修","红包":[{"名称":"枯松涧松子","落点":"行囊","品阶":"黄","说明":"红孩儿托群友收下的枯松涧松子，可作行旅之用或换取当地物资。","出处":"西游记"},{"名称":"火云洞引火砖","落点":"行囊","品阶":"紫","说明":"红孩儿带在身边的火云洞引火砖，留作两界相识的纪念。","出处":"西游记"},{"名称":"五辆火车阵图","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"西游记"},{"名称":"三昧真火控焰诀","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"西游记"}]},{"成员ID":"76b936e328cb","姓名":"牛魔王","群昵称":"牛魔王","世界":"西游记","部":"西游记","战力":400000000,"时间点":"积雷山会友","处境":"牛魔王想用积雷山窖酒交换异界见闻。","专长":"混铁棍","性格":"豪强善变","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「查清驿馆夜半的妖风」这样的难题。","改命点":"在积雷山会友协助牛魔王作出与原经历不同的选择，追踪「混铁棍」相关的后果。","开场白":"我叫牛魔王。你们那里的规矩听着倒新鲜，我也拿件趣事来换。","封口":"散修","红包":[{"名称":"积雷山窖酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"西游记"},{"名称":"摩云洞宴帖","落点":"行囊","品阶":"紫","说明":"牛魔王托群友收下的摩云洞宴帖，可作行旅之用或换取当地物资。","出处":"西游记"},{"名称":"混铁棍横扫式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"西游记"},{"名称":"大力牛王变化诀","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"西游记"}]},{"成员ID":"4ce05e2b3b39","姓名":"孙悟空","群昵称":"齐天大圣","世界":"西游记","部":"西游记","战力":800000000,"时间点":"取经途中 · 齐天大圣","处境":"护送唐僧西行，正辨认妖气。","专长":"如意金箍棒","性格":"桀骜机敏","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"可有不惊动妖精又能识破幻术的法子？","改命点":"可有不惊动妖精又能识破幻术的法子？","开场白":"嘿，哪路神仙把传音的门开到俺老孙耳边来了？","封口":"散修","红包":[{"名称":"花果山水蜜桃","落点":"行囊","品阶":"黄","说明":"孙悟空带在身边的花果山水蜜桃，留作两界相识的纪念。","出处":"西游记"},{"名称":"火眼辨妖图","落点":"天赋能力","品阶":"紫","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"西游记"},{"名称":"金箍棒伏魔棍路","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"西游记"},{"名称":"筋斗云腾跃口诀","落点":"功法","品阶":"金","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"西游记"}]},{"成员ID":"79fc4e40cbe8","姓名":"如来佛祖","群昵称":"如来佛祖","世界":"西游记","部":"西游记","战力":200000000000,"时间点":"灵山说法","处境":"如来佛祖刚听说有人准备查清驿馆夜半的妖风，决定先核实细节再表态。","专长":"五行山","性格":"沉静威严","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查清驿馆夜半的妖风的委托是真是假，谁有办法验明？","改命点":"在灵山说法协助如来佛祖作出与原经历不同的选择，追踪「五行山」相关的后果。","开场白":"如来佛祖。先别急着说我是谁。群里有几个人听过「五行山」？","封口":"散修","红包":[{"名称":"灵山斋果","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"西游记"},{"名称":"雷音寺莲灯","落点":"行囊","品阶":"紫","说明":"如来佛祖托群友收下的雷音寺莲灯，可作行旅之用或换取当地物资。","出处":"西游记"},{"名称":"五行山镇帖摹本","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"西游记"},{"名称":"掌中佛国观想法","落点":"领域","品阶":"彩","说明":"以五指划出观想边界，先辨内外，再以自身修为维系一隅净土。","出处":"西游记"}]},{"成员ID":"13e867a805f9","姓名":"姬发","群昵称":"姬发","世界":"封神演义","部":"封神演义","战力":8,"时间点":"西岐起兵","处境":"有人借「西周武王」的名头发布消息，姬发正追查源头。","专长":"西周武王","性格":"仁厚谦和","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于护送西岐粮队穿越迷阵，第一份消息是谁传出的？","改命点":"在西岐起兵协助姬发作出与原经历不同的选择，追踪「西周武王」相关的后果。","开场白":"我叫姬发。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"西岐黍米饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"封神演义"},{"名称":"岐山出征鼓点","落点":"行囊","品阶":"白","说明":"姬发带在身边的岐山出征鼓点，留作两界相识的纪念。","出处":"封神演义"},{"名称":"犒军分粮筹","落点":"行囊","品阶":"黄","说明":"姬发托群友收下的犒军分粮筹，可作行旅之用或换取当地物资。","出处":"封神演义"},{"名称":"伐商誓师辞","落点":"行囊","品阶":"紫","说明":"姬发托群友收下的伐商誓师辞，可作行旅之用或换取当地物资。","出处":"封神演义"}]},{"成员ID":"1d2aa988b347","姓名":"黄飞虎","群昵称":"黄飞虎","世界":"封神演义","部":"封神演义","战力":300,"时间点":"武成王归周","处境":"黄飞虎打算护送西岐粮队穿越迷阵，正在安排接应的人手。","专长":"五色神牛","性格":"忠勇刚烈","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送西岐粮队穿越迷阵。","改命点":"在武成王归周协助黄飞虎作出与原经历不同的选择，追踪「五色神牛」相关的后果。","开场白":"黄飞虎在此。我这边正要护送西岐粮队穿越迷阵。谁有类似的经验？","封口":"散修","红包":[{"名称":"武成王府马料","落点":"行囊","品阶":"白","说明":"黄飞虎带在身边的武成王府马料，留作两界相识的纪念。","出处":"封神演义"},{"名称":"五色牛鞍垫","落点":"行囊","品阶":"黄","说明":"黄飞虎托群友收下的五色牛鞍垫，可作行旅之用或换取当地物资。","出处":"封神演义"},{"名称":"提枪过关法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"封神演义"},{"名称":"五关行军舆图","落点":"行囊","品阶":"紫","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"封神演义"}]},{"成员ID":"e1a287a16f7e","姓名":"妲己","群昵称":"妲己","世界":"封神演义","部":"封神演义","战力":400000,"时间点":"入宫后","处境":"妲己打算护送西岐粮队穿越迷阵，正在安排接应的人手。","专长":"九尾狐","性格":"狠毒善诱","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送西岐粮队穿越迷阵。","改命点":"在入宫后协助妲己作出与原经历不同的选择，追踪「九尾狐」相关的后果。","开场白":"诸位可以叫我妲己。我只问一句，若有人请你护送西岐粮队穿越迷阵，你会先做什么？","封口":"散修","红包":[{"名称":"冀州胭脂","落点":"行囊","品阶":"黄","说明":"来自封神演义的实物，妲己已示范过用法，可在旅途中取用。","出处":"封神演义"},{"名称":"寿仙宫熏衣香","落点":"行囊","品阶":"紫","说明":"妲己带在身边的寿仙宫熏衣香，留作两界相识的纪念。","出处":"封神演义"},{"名称":"狐步宫廷舞谱","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"封神演义"},{"名称":"九尾惑心香方","落点":"行囊","品阶":"红","说明":"妲己带在身边的九尾惑心香方，留作两界相识的纪念。","出处":"封神演义"}]},{"成员ID":"b6b82aacb4e9","姓名":"姜子牙","群昵称":"姜子牙","世界":"封神演义","部":"封神演义","战力":400000,"时间点":"西岐拜相","处境":"姜子牙手上有两条互相矛盾的消息，眼下只能确认一件事，需要护送西岐粮队穿越迷阵。","专长":"打神鞭","性格":"谨慎坚韧","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护送西岐粮队穿越迷阵，最坏的代价由谁承担？","改命点":"在西岐拜相协助姜子牙作出与原经历不同的选择，追踪「打神鞭」相关的后果。","开场白":"我叫姜子牙。先别急着答应。事情要是出了岔子，谁来接应？","封口":"散修","红包":[{"名称":"磻溪直钩","落点":"行囊","品阶":"黄","说明":"来自封神演义的实物，姜子牙已示范过用法，可在旅途中取用。","出处":"封神演义"},{"名称":"渭水蓑衣编法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"封神演义"},{"名称":"西岐点将旗谱","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"封神演义"},{"名称":"昆仑五行遁法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"封神演义"}]},{"成员ID":"a1004597d455","姓名":"申公豹","群昵称":"申公豹","世界":"封神演义","部":"封神演义","战力":5000000,"时间点":"游说截教","处境":"申公豹想用昆仑道茶交换异界见闻。","专长":"游说截教","性格":"机巧记仇","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「护送西岐粮队穿越迷阵」这样的难题。","改命点":"在游说截教协助申公豹作出与原经历不同的选择，追踪「游说截教」相关的后果。","开场白":"申公豹在此。先送个见面礼如何？我这里还有昆仑道茶，想换个异界故事。","封口":"散修","红包":[{"名称":"昆仑道茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"封神演义"},{"名称":"云游访仙名刺","落点":"行囊","品阶":"紫","说明":"申公豹带在身边的云游访仙名刺，留作两界相识的纪念。","出处":"封神演义"},{"名称":"三山五岳赴会图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"封神演义"},{"名称":"飞头复位术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"封神演义"}]},{"成员ID":"53d054044e48","姓名":"雷震子","群昵称":"雷震子","世界":"封神演义","部":"封神演义","战力":5000000,"时间点":"云中子授艺后","处境":"雷震子打算护送西岐粮队穿越迷阵，正在安排接应的人手。","专长":"风雷双翅","性格":"忠勇直率","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送西岐粮队穿越迷阵。","改命点":"在云中子授艺后协助雷震子作出与原经历不同的选择，追踪「风雷双翅」相关的后果。","开场白":"雷震子在此。我这边正要护送西岐粮队穿越迷阵。谁有类似的经验？","封口":"散修","红包":[{"名称":"燕山松实","落点":"行囊","品阶":"黄","说明":"来自封神演义的实物，雷震子已示范过用法，可在旅途中取用。","出处":"封神演义"},{"名称":"终南山风向标","落点":"行囊","品阶":"紫","说明":"雷震子带在身边的终南山风向标，留作两界相识的纪念。","出处":"封神演义"},{"名称":"黄金棍俯击式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"封神演义"},{"名称":"风雷双翼翔空阵图","落点":"辅助职业","品阶":"红","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"封神演义"}]},{"成员ID":"5410ae4ae5ff","姓名":"闻仲","群昵称":"闻仲","世界":"封神演义","部":"封神演义","战力":90000000,"时间点":"太师回朝","处境":"闻仲打算护送西岐粮队穿越迷阵，正在安排接应的人手。","专长":"雌雄双鞭","性格":"刚正忠烈","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送西岐粮队穿越迷阵。","改命点":"在太师回朝协助闻仲作出与原经历不同的选择，追踪「雌雄双鞭」相关的后果。","开场白":"我叫闻仲。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"墨麒麟鞍扣","落点":"行囊","品阶":"黄","说明":"闻仲托群友收下的墨麒麟鞍扣，可作行旅之用或换取当地物资。","出处":"封神演义"},{"名称":"太师行军令板","落点":"行囊","品阶":"紫","说明":"闻仲带在身边的太师行军令板，留作两界相识的纪念。","出处":"封神演义"},{"名称":"雌雄金鞭交击法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"封神演义"},{"名称":"金鳌岛雷法符箓","落点":"行囊","品阶":"金","说明":"以自身力量触发铭纹，效力耗尽后只余载体。","出处":"封神演义"}]},{"成员ID":"d55498d28759","姓名":"哪吒","群昵称":"哪吒","世界":"封神演义","部":"封神演义","战力":400000000,"时间点":"莲花化身后","处境":"哪吒手上有两条互相矛盾的消息，眼下只能确认一件事，需要护送西岐粮队穿越迷阵。","专长":"乾坤圈","性格":"冲动好胜","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护送西岐粮队穿越迷阵，最坏的代价由谁承担？","改命点":"在莲花化身后协助哪吒作出与原经历不同的选择，追踪「乾坤圈」相关的后果。","开场白":"哪吒在此。有人托我护送西岐粮队穿越迷阵。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"陈塘关藕粉","落点":"行囊","品阶":"黄","说明":"哪吒托群友收下的陈塘关藕粉，可作行旅之用或换取当地物资。","出处":"封神演义"},{"名称":"乾坤圈练投环","落点":"行囊","品阶":"紫","说明":"哪吒带在身边的乾坤圈练投环，留作两界相识的纪念。","出处":"封神演义"},{"名称":"风火轮踏焰步","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"封神演义"},{"名称":"火尖枪莲花三刺","落点":"行囊","品阶":"金","说明":"来自封神演义的实物，哪吒已示范过用法，可在旅途中取用。","出处":"封神演义"}]},{"成员ID":"2ee6dd3fa7c0","姓名":"杨戬","群昵称":"杨戬","世界":"封神演义","部":"封神演义","战力":800000000,"时间点":"八九玄功大成","处境":"杨戬刚听说有人准备护送西岐粮队穿越迷阵，决定先核实细节再表态。","专长":"八九玄功","性格":"沉着机变","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送西岐粮队穿越迷阵的委托是真是假，谁有办法验明？","改命点":"在八九玄功大成协助杨戬作出与原经历不同的选择，追踪「八九玄功」相关的后果。","开场白":"杨戬。先别急着说我是谁。群里有几个人听过「八九玄功」？","封口":"散修","红包":[{"名称":"灌江口细犬粮","落点":"行囊","品阶":"黄","说明":"杨戬带在身边的灌江口细犬粮，留作两界相识的纪念。","出处":"封神演义"},{"名称":"哮天犬追踪哨","落点":"行囊","品阶":"紫","说明":"杨戬带在身边的哮天犬追踪哨，留作两界相识的纪念。","出处":"封神演义"},{"名称":"三尖两刃刀破阵式","落点":"领域","品阶":"红","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"封神演义"},{"名称":"八九玄功变化口诀","落点":"功法","品阶":"金","说明":"从一呼一吸练起，循序引导自身力量，气息紊乱时及时收功。","出处":"封神演义"}]},{"成员ID":"82540ed913ae","姓名":"孔宣","群昵称":"孔宣","世界":"封神演义","部":"封神演义","战力":12000000000,"时间点":"金鸡岭守关","处境":"孔宣刚听说有人准备护送西岐粮队穿越迷阵，决定先核实细节再表态。","专长":"五色神光","性格":"高傲自负","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送西岐粮队穿越迷阵的委托是真是假，谁有办法验明？","改命点":"在金鸡岭守关协助孔宣作出与原经历不同的选择，追踪「五色神光」相关的后果。","开场白":"诸位可以叫我孔宣。我只问一句，若有人请你护送西岐粮队穿越迷阵，你会先做什么？","封口":"散修","红包":[{"名称":"金鸡岭军粮袋","落点":"行囊","品阶":"黄","说明":"孔宣带在身边的金鸡岭军粮袋，留作两界相识的纪念。","出处":"封神演义"},{"名称":"五彩孔雀翎扇","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"封神演义"},{"名称":"五行辨宝镜","落点":"行囊","品阶":"红","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"封神演义"},{"名称":"五色神光摄物阵","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"封神演义"}]},{"成员ID":"fe590a9625df","姓名":"红云老祖","群昵称":"红云老祖","世界":"洪荒","部":"洪荒","战力":200000000000,"时间点":"紫霄听道后","处境":"红云老祖想用火云洞山茶交换异界见闻。","专长":"紫霄宫让座","性格":"宽厚好客","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「护住天地初开时的一缕生机」这样的难题。","改命点":"在紫霄听道后协助红云老祖作出与原经历不同的选择，追踪「紫霄宫让座」相关的后果。","开场白":"红云老祖在此。先送个见面礼如何？我这里还有火云洞山茶，想换个异界故事。","封口":"散修","红包":[{"名称":"火云洞山茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"洪荒"},{"名称":"散魂葫芦红砂","落点":"行囊","品阶":"紫","说明":"红云老祖带在身边的散魂葫芦红砂，留作两界相识的纪念。","出处":"洪荒"},{"名称":"行云让路遁术","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"洪荒"},{"名称":"红云聚散道诀","落点":"功法","品阶":"彩","说明":"观云聚散调整呼吸，在卸去来力后将余劲重新收回气脉。","出处":"洪荒"}]},{"成员ID":"d03c1387e193","姓名":"鲲鹏","群昵称":"鲲鹏","世界":"洪荒","部":"洪荒","战力":200000000000,"时间点":"妖师时期","处境":"鲲鹏刚听说有人准备护住天地初开时的一缕生机，决定先核实细节再表态。","专长":"妖师","性格":"阴沉记仇","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护住天地初开时的一缕生机的委托是真是假，谁有办法验明？","改命点":"在妖师时期协助鲲鹏作出与原经历不同的选择，追踪「妖师」相关的后果。","开场白":"鲲鹏。先别急着说我是谁。群里有几个人听过「妖师」？","封口":"散修","红包":[{"名称":"北冥冰髓","落点":"行囊","品阶":"黄","说明":"来自洪荒的实物，鲲鹏已示范过用法，可在旅途中取用。","出处":"洪荒"},{"名称":"妖文启蒙石刻","落点":"行囊","品阶":"紫","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"洪荒"},{"名称":"扶摇九万里风图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"洪荒"},{"名称":"鲲鹏逍遥游身法","落点":"功法","品阶":"彩","说明":"由贴水滑行转入借风高举，反复磨合水、风两种发力节奏。","出处":"洪荒"}]},{"成员ID":"0e8207481222","姓名":"冥河老祖","群昵称":"冥河老祖","世界":"洪荒","部":"洪荒","战力":200000000000,"时间点":"血海立教","处境":"冥河老祖手上有两条互相矛盾的消息，眼下只能确认一件事，需要护住天地初开时的一缕生机。","专长":"幽冥血海","性格":"谨慎狠辣","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护住天地初开时的一缕生机，最坏的代价由谁承担？","改命点":"在血海立教协助冥河老祖作出与原经历不同的选择，追踪「幽冥血海」相关的后果。","开场白":"我叫冥河老祖。先别急着答应。事情要是出了岔子，谁来接应？","封口":"散修","红包":[{"名称":"血海红莲子","落点":"行囊","品阶":"黄","说明":"冥河老祖托群友收下的血海红莲子，可作行旅之用或换取当地物资。","出处":"洪荒"},{"名称":"修罗炼器血砂","落点":"行囊","品阶":"紫","说明":"冥河老祖带在身边的修罗炼器血砂，留作两界相识的纪念。","出处":"洪荒"},{"名称":"元屠阿鼻双剑势","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"洪荒"},{"名称":"血神子分化秘法","落点":"功法","品阶":"彩","说明":"把自身气血分作数股独立运转，再练同时回收，不产生独立生命。","出处":"洪荒"}]},{"成员ID":"9bebf4724d98","姓名":"始麒麟","群昵称":"始麒麟","世界":"洪荒","部":"洪荒","战力":200000000000,"时间点":"三族争霸时","处境":"始麒麟手上有两条互相矛盾的消息，眼下只能确认一件事，需要护住天地初开时的一缕生机。","专长":"走兽之祖","性格":"骄傲刚烈","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护住天地初开时的一缕生机，最坏的代价由谁承担？","改命点":"在三族争霸时协助始麒麟作出与原经历不同的选择，追踪「走兽之祖」相关的后果。","开场白":"始麒麟在此。有人托我护住天地初开时的一缕生机。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"麟崖五色土","落点":"行囊","品阶":"黄","说明":"始麒麟托群友收下的麟崖五色土，可作行旅之用或换取当地物资。","出处":"洪荒"},{"名称":"百兽足印图","落点":"辅助职业","品阶":"紫","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"洪荒"},{"名称":"瑞兽镇山印","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"洪荒"},{"名称":"大地麒麟地脉诀","落点":"领域","品阶":"彩","说明":"贴地感受不同方向的震动，循地脉建立稳定立足点并分散冲力。","出处":"洪荒"}]},{"成员ID":"3329b77a53c6","姓名":"元凤","群昵称":"元凤","世界":"洪荒","部":"洪荒","战力":500000000000,"时间点":"凤族掌权","处境":"元凤打算护住天地初开时的一缕生机，正在安排接应的人手。","专长":"飞禽之祖","性格":"高傲护短","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护住天地初开时的一缕生机。","改命点":"在凤族掌权协助元凤作出与原经历不同的选择，追踪「飞禽之祖」相关的后果。","开场白":"元凤在此。我这边正要护住天地初开时的一缕生机。谁有类似的经验？","封口":"散修","红包":[{"名称":"南明梧桐枝","落点":"行囊","品阶":"黄","说明":"元凤托群友收下的南明梧桐枝，可作行旅之用或换取当地物资。","出处":"洪荒"},{"名称":"百鸟朝凤笛谱","落点":"辅助职业","品阶":"紫","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"洪荒"},{"名称":"离火护巢阵","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"洪荒"},{"名称":"凤火涅槃观想法","落点":"精神力","品阶":"彩","说明":"观凤焰由盛转寂再复燃，受创时练习收拢涣散的精神，不能死而复生。","出处":"洪荒"}]},{"成员ID":"73df29408a47","姓名":"祖龙","群昵称":"祖龙","世界":"洪荒","部":"洪荒","战力":500000000000,"时间点":"龙族立威","处境":"祖龙刚听说有人准备护住天地初开时的一缕生机，决定先核实细节再表态。","专长":"鳞甲之祖","性格":"霸道好胜","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护住天地初开时的一缕生机的委托是真是假，谁有办法验明？","改命点":"在龙族立威协助祖龙作出与原经历不同的选择，追踪「鳞甲之祖」相关的后果。","开场白":"我叫祖龙。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"东海龙涎香","落点":"行囊","品阶":"黄","说明":"祖龙托群友收下的东海龙涎香，可作行旅之用或换取当地物资。","出处":"洪荒"},{"名称":"四海水脉图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"洪荒"},{"名称":"万鳞朝宗令纹","落点":"行囊","品阶":"金","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"洪荒"},{"名称":"九霄行云布雨法","落点":"功法","品阶":"彩","说明":"借九重云层的聚散练习调动水气，从凝露起步，逐渐扩大覆盖范围。","出处":"洪荒"}]},{"成员ID":"e31ad7ec239b","姓名":"帝俊","群昵称":"帝俊","世界":"洪荒","部":"洪荒","战力":500000000000,"时间点":"妖庭立朝","处境":"帝俊想用太阳宫金桂露交换异界见闻。","专长":"河图洛书","性格":"雄心勃勃","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「护住天地初开时的一缕生机」这样的难题。","改命点":"在妖庭立朝协助帝俊作出与原经历不同的选择，追踪「河图洛书」相关的后果。","开场白":"诸位可以叫我帝俊。我只问一句，若有人请你护住天地初开时的一缕生机，你会先做什么？","封口":"散修","红包":[{"名称":"太阳宫金桂露","落点":"行囊","品阶":"黄","说明":"帝俊带在身边的太阳宫金桂露，留作两界相识的纪念。","出处":"洪荒"},{"名称":"金乌巡天日晷","落点":"行囊","品阶":"紫","说明":"帝俊带在身边的金乌巡天日晷，留作两界相识的纪念。","出处":"洪荒"},{"名称":"河图洛书星位拓图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"洪荒"},{"名称":"周天星斗布阵总纲","落点":"领域","品阶":"彩","说明":"先排三处星位校正阵眼，再随夜空变化转移守护重心。","出处":"洪荒"}]},{"成员ID":"a4ed35a3e265","姓名":"后土","群昵称":"后土","世界":"洪荒","部":"洪荒","战力":500000000000,"时间点":"身化轮回之际","处境":"后土收到了没有署名的旧信，信里提到了「身化轮回」。","专长":"身化轮回","性格":"仁厚悲悯","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去护住天地初开时的一缕生机的信，为何带着旧识的记号？","改命点":"在身化轮回之际协助后土作出与原经历不同的选择，追踪「身化轮回」相关的后果。","开场白":"后土。这封信提到了「身化轮回」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"幽都息壤","落点":"行囊","品阶":"黄","说明":"来自洪荒的实物，后土已示范过用法，可在旅途中取用。","出处":"洪荒"},{"名称":"引魂黄泉灯","落点":"行囊","品阶":"紫","说明":"后土托群友收下的引魂黄泉灯，可作行旅之用或换取当地物资。","出处":"洪荒"},{"名称":"亡魂安渡祷文","落点":"行囊","品阶":"金","说明":"后土带在身边的亡魂安渡祷文，留作两界相识的纪念。","出处":"洪荒"},{"名称":"六道轮回观想图","落点":"精神力","品阶":"彩","说明":"以六种境遇观照执念，帮助心神从反复纠缠的幻象中抽离。","出处":"洪荒"}]},{"成员ID":"4d821cbe5c72","姓名":"罗睺","群昵称":"罗睺","世界":"洪荒","部":"洪荒","战力":10000000000000,"时间点":"道魔之争","处境":"罗睺刚听说有人准备护住天地初开时的一缕生机，决定先核实细节再表态。","专长":"魔祖","性格":"冷酷狂傲","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护住天地初开时的一缕生机的委托是真是假，谁有办法验明？","改命点":"在道魔之争协助罗睺作出与原经历不同的选择，追踪「魔祖」相关的后果。","开场白":"我叫罗睺。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"须弥山黑曜石","落点":"行囊","品阶":"黄","说明":"罗睺带在身边的须弥山黑曜石，留作两界相识的纪念。","出处":"洪荒"},{"名称":"灭世黑莲香","落点":"行囊","品阶":"紫","说明":"罗睺托群友收下的灭世黑莲香，可作行旅之用或换取当地物资。","出处":"洪荒"},{"名称":"弑神枪破煞势","落点":"行囊","品阶":"金","说明":"罗睺带在身边的弑神枪破煞势，留作两界相识的纪念。","出处":"洪荒"},{"名称":"诛仙四剑阵势图","落点":"领域","品阶":"彩","说明":"将四道剑势分置四方，练习轮换攻守，阵中剑气均由本人供给。","出处":"洪荒"}]},{"成员ID":"ecd5491eee3e","姓名":"盘古","群昵称":"盘古","世界":"洪荒","部":"洪荒","战力":1000000000000000,"时间点":"开天辟地时","处境":"盘古手上有两条互相矛盾的消息，眼下只能确认一件事，需要护住天地初开时的一缕生机。","专长":"开天神斧","性格":"刚毅无畏","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护住天地初开时的一缕生机，最坏的代价由谁承担？","改命点":"在开天辟地时协助盘古作出与原经历不同的选择，追踪「开天神斧」相关的后果。","开场白":"盘古在此。有人托我护住天地初开时的一缕生机。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"混沌青莲露","落点":"行囊","品阶":"黄","说明":"盘古托群友收下的混沌青莲露，可作行旅之用或换取当地物资。","出处":"洪荒"},{"名称":"开天斧痕石","落点":"行囊","品阶":"紫","说明":"盘古托群友收下的开天斧痕石，可作行旅之用或换取当地物资。","出处":"洪荒"},{"名称":"清浊分判图","落点":"行囊","品阶":"金","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"洪荒"},{"名称":"力之大道开天一式","落点":"功法","品阶":"彩","说明":"从混沌中分出清浊的斧势只留一式，先练分劲，再悟劈开阻滞的力道。","出处":"洪荒"}]},{"成员ID":"0c9a3d29203d","姓名":"伊卡洛斯","群昵称":"伊卡洛斯","世界":"希腊神话","部":"希腊神话","战力":8,"时间点":"飞离迷宫前","处境":"伊卡洛斯想用迷宫鸽羽交换异界见闻。","专长":"蜡翼","性格":"冲动好奇","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「将受困船员引出迷宫」这样的难题。","改命点":"在飞离迷宫前协助伊卡洛斯作出与原经历不同的选择，追踪「蜡翼」相关的后果。","开场白":"伊卡洛斯在此。先送个见面礼如何？我这里还有迷宫鸽羽，想换个异界故事。","封口":"散修","红包":[{"名称":"迷宫鸽羽","落点":"行囊","品阶":"白","说明":"来自希腊神话的实物，伊卡洛斯已示范过用法，可在旅途中取用。","出处":"希腊神话"},{"名称":"蜂蜡封线","落点":"行囊","品阶":"白","说明":"来自希腊神话的实物，伊卡洛斯已示范过用法，可在旅途中取用。","出处":"希腊神话"},{"名称":"飞羽分层排布样片","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"希腊神话"},{"名称":"蜡翼骨架装配图","落点":"辅助职业","品阶":"紫","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"希腊神话"}]},{"成员ID":"0293101b11bd","姓名":"俄耳甫斯","群昵称":"俄耳甫斯","世界":"希腊神话","部":"希腊神话","战力":60,"时间点":"冥府寻妻之时","处境":"俄耳甫斯刚听说有人准备将受困船员引出迷宫，决定先核实细节再表态。","专长":"里拉琴","性格":"痴情感性","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"将受困船员引出迷宫的委托是真是假，谁有办法验明？","改命点":"在冥府寻妻之时协助俄耳甫斯作出与原经历不同的选择，追踪「里拉琴」相关的后果。","开场白":"我叫俄耳甫斯。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"色雷斯月桂枝","落点":"行囊","品阶":"白","说明":"俄耳甫斯带在身边的色雷斯月桂枝，留作两界相识的纪念。","出处":"希腊神话"},{"名称":"里拉琴备用弦","落点":"行囊","品阶":"白","说明":"俄耳甫斯带在身边的里拉琴备用弦，留作两界相识的纪念。","出处":"希腊神话"},{"名称":"安抚冥犬的摇篮曲","落点":"行囊","品阶":"黄","说明":"俄耳甫斯托群友收下的安抚冥犬的摇篮曲，可作行旅之用或换取当地物资。","出处":"希腊神话"},{"名称":"感动冥王的哀歌","落点":"行囊","品阶":"紫","说明":"来自希腊神话的实物，俄耳甫斯已示范过用法，可在旅途中取用。","出处":"希腊神话"}]},{"成员ID":"98c5d839a8c8","姓名":"奥德修斯","群昵称":"奥德修斯","世界":"希腊神话","部":"希腊神话","战力":300,"时间点":"特洛伊木马计","处境":"奥德修斯刚听说有人准备将受困船员引出迷宫，决定先核实细节再表态。","专长":"木马计","性格":"足智多谋","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"将受困船员引出迷宫的委托是真是假，谁有办法验明？","改命点":"在特洛伊木马计协助奥德修斯作出与原经历不同的选择，追踪「木马计」相关的后果。","开场白":"奥德修斯。先别急着说我是谁。群里有几个人听过「木马计」？","封口":"散修","红包":[{"名称":"伊萨卡橄榄油","落点":"行囊","品阶":"白","说明":"奥德修斯带在身边的伊萨卡橄榄油，留作两界相识的纪念。","出处":"希腊神话"},{"名称":"营地传讯绳结","落点":"行囊","品阶":"黄","说明":"可在小队分散行动前约定联络暗号，遇险时通知同伴接应。","出处":"希腊神话"},{"名称":"木马暗舱榫卯图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"希腊神话"},{"名称":"佯退伏兵计","落点":"行囊","品阶":"紫","说明":"奥德修斯托群友收下的佯退伏兵计，可作行旅之用或换取当地物资。","出处":"希腊神话"}]},{"成员ID":"3ced86dd29c6","姓名":"忒修斯","群昵称":"忒修斯","世界":"希腊神话","部":"希腊神话","战力":3200,"时间点":"雅典归航后","处境":"忒修斯收到了没有署名的旧信，信里提到了「迷宫屠牛」。","专长":"迷宫屠牛","性格":"勇敢多变","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去将受困船员引出迷宫的信，为何带着旧识的记号？","改命点":"在雅典归航后协助忒修斯作出与原经历不同的选择，追踪「迷宫屠牛」相关的后果。","开场白":"诸位可以叫我忒修斯。我只问一句，若有人请你将受困船员引出迷宫，你会先做什么？","封口":"散修","红包":[{"名称":"克里特航海饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"希腊神话"},{"名称":"红线寻路轴","落点":"行囊","品阶":"黄","说明":"忒修斯托群友收下的红线寻路轴，可作行旅之用或换取当地物资。","出处":"希腊神话"},{"名称":"迷宫岔路标记法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"希腊神话"},{"名称":"牛首怪近身摔法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"希腊神话"}]},{"成员ID":"03a6d1962899","姓名":"珀尔修斯","群昵称":"珀尔修斯","世界":"希腊神话","部":"希腊神话","战力":3200,"时间点":"取得神盾后","处境":"有人借「斩杀蛇发女」的名头发布消息，珀尔修斯正追查源头。","专长":"斩杀蛇发女","性格":"果断孝顺","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于将受困船员引出迷宫，第一份消息是谁传出的？","改命点":"在取得神盾后协助珀尔修斯作出与原经历不同的选择，追踪「斩杀蛇发女」相关的后果。","开场白":"我叫珀尔修斯。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"塞里福斯海盐","落点":"行囊","品阶":"白","说明":"珀尔修斯带在身边的塞里福斯海盐，留作两界相识的纪念。","出处":"希腊神话"},{"名称":"青铜盾抛光膏","落点":"行囊","品阶":"黄","说明":"珀尔修斯带在身边的青铜盾抛光膏，留作两界相识的纪念。","出处":"希腊神话"},{"名称":"镜面反照瞄准法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"希腊神话"},{"名称":"蛇发女妖避视盾术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"希腊神话"}]},{"成员ID":"588800b6f841","姓名":"阿喀琉斯","群昵称":"阿喀琉斯","世界":"希腊神话","部":"希腊神话","战力":32000,"时间点":"特洛伊鏖战","处境":"阿喀琉斯手上有两条互相矛盾的消息，眼下只能确认一件事，需要将受困船员引出迷宫。","专长":"特洛伊英雄","性格":"骄傲易怒","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要将受困船员引出迷宫，最坏的代价由谁承担？","改命点":"在特洛伊鏖战协助阿喀琉斯作出与原经历不同的选择，追踪「特洛伊英雄」相关的后果。","开场白":"阿喀琉斯在此。有人托我将受困船员引出迷宫。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"密耳弥冬军粮","落点":"行囊","品阶":"白","说明":"阿喀琉斯带在身边的密耳弥冬军粮，留作两界相识的纪念。","出处":"希腊神话"},{"名称":"白蜡木矛杆","落点":"行囊","品阶":"黄","说明":"阿喀琉斯托群友收下的白蜡木矛杆，可作行旅之用或换取当地物资。","出处":"希腊神话"},{"名称":"盾后疾奔法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"希腊神话"},{"名称":"佩琉斯长矛突刺式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"希腊神话"}]},{"成员ID":"9e8ce46b550b","姓名":"赫拉克勒斯","群昵称":"赫拉克勒斯","世界":"希腊神话","部":"希腊神话","战力":90000000,"时间点":"十二试炼完成","处境":"赫拉克勒斯想用尼米亚野橄榄交换异界见闻。","专长":"狮皮披肩","性格":"豪勇暴躁","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「将受困船员引出迷宫」这样的难题。","改命点":"在十二试炼完成协助赫拉克勒斯作出与原经历不同的选择，追踪「狮皮披肩」相关的后果。","开场白":"赫拉克勒斯在此。先送个见面礼如何？我这里还有尼米亚野橄榄，想换个异界故事。","封口":"散修","红包":[{"名称":"尼米亚野橄榄","落点":"行囊","品阶":"黄","说明":"赫拉克勒斯带在身边的尼米亚野橄榄，留作两界相识的纪念。","出处":"希腊神话"},{"名称":"狮爪剥皮刀","落点":"行囊","品阶":"紫","说明":"赫拉克勒斯托群友收下的狮爪剥皮刀，可作行旅之用或换取当地物资。","出处":"希腊神话"},{"名称":"改河清厩水工图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"希腊神话"},{"名称":"安泰俄斯离地抱摔","落点":"功法","品阶":"金","说明":"锁住腰胯后借腿力起身，使倚靠地面发劲的对手失去支点。","出处":"希腊神话"}]},{"成员ID":"e3c00960e432","姓名":"雅典娜","群昵称":"雅典娜","世界":"希腊神话","部":"希腊神话","战力":3000000000,"时间点":"奥林匹斯议事","处境":"雅典娜刚听说有人准备将受困船员引出迷宫，决定先核实细节再表态。","专长":"智慧女神","性格":"冷静好胜","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"将受困船员引出迷宫的委托是真是假，谁有办法验明？","改命点":"在奥林匹斯议事协助雅典娜作出与原经历不同的选择，追踪「智慧女神」相关的后果。","开场白":"我叫雅典娜。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"雅典橄榄苗","落点":"行囊","品阶":"黄","说明":"雅典娜托群友收下的雅典橄榄苗，可作行旅之用或换取当地物资。","出处":"希腊神话"},{"名称":"梭织花纹样板","落点":"行囊","品阶":"紫","说明":"雅典娜带在身边的梭织花纹样板，留作两界相识的纪念。","出处":"希腊神话"},{"名称":"方阵布兵棋盘","落点":"辅助职业","品阶":"红","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"希腊神话"},{"名称":"埃癸斯守城护纹","落点":"领域","品阶":"金","说明":"先在盾面练习卸力，掌握后可将护纹连接成守护同伴的短墙。","出处":"希腊神话"}]},{"成员ID":"4160f3718c37","姓名":"波塞冬","群昵称":"波塞冬","世界":"希腊神话","部":"希腊神话","战力":12000000000,"时间点":"海王在位","处境":"波塞冬想用海神宫珊瑚交换异界见闻。","专长":"三叉戟","性格":"暴烈记仇","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「将受困船员引出迷宫」这样的难题。","改命点":"在海王在位协助波塞冬作出与原经历不同的选择，追踪「三叉戟」相关的后果。","开场白":"波塞冬在此。先送个见面礼如何？我这里还有海神宫珊瑚，想换个异界故事。","封口":"散修","红包":[{"名称":"海神宫珊瑚","落点":"行囊","品阶":"黄","说明":"波塞冬托群友收下的海神宫珊瑚，可作行旅之用或换取当地物资。","出处":"希腊神话"},{"名称":"海马驯缰","落点":"辅助职业","品阶":"紫","说明":"按生长阶段调整照料方法，先观察反应再建立稳定的联系。","出处":"希腊神话"},{"名称":"逐浪航海图","落点":"行囊","品阶":"红","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"希腊神话"},{"名称":"三叉戟震海诀","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"希腊神话"}]},{"成员ID":"697e68959496","姓名":"宙斯","群昵称":"宙斯","世界":"希腊神话","部":"希腊神话","战力":12000000000,"时间点":"神王在位","处境":"宙斯收到了没有署名的旧信，信里提到了「雷霆」。","专长":"雷霆","性格":"威严多情","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去将受困船员引出迷宫的信，为何带着旧识的记号？","改命点":"在神王在位协助宙斯作出与原经历不同的选择，追踪「雷霆」相关的后果。","开场白":"宙斯。这封信提到了「雷霆」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"克里特山羊乳","落点":"行囊","品阶":"黄","说明":"宙斯带在身边的克里特山羊乳，留作两界相识的纪念。","出处":"希腊神话"},{"名称":"神鹰传信羽","落点":"行囊","品阶":"紫","说明":"宙斯托群友收下的神鹰传信羽，可作行旅之用或换取当地物资。","出处":"希腊神话"},{"名称":"奥林匹斯誓约印","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"希腊神话"},{"名称":"雷霆投掷法","落点":"功法","品阶":"金","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"希腊神话"}]},{"成员ID":"6c528adca7eb","姓名":"辛德里","群昵称":"辛德里","世界":"北欧神话","部":"北欧神话","战力":300,"时间点":"锻造雷神锤","处境":"有人借「神匠」的名头发布消息，辛德里正追查源头。","专长":"神匠","性格":"专注机巧","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于修复破碎的彩虹桥，第一份消息是谁传出的？","改命点":"在锻造雷神锤协助辛德里作出与原经历不同的选择，追踪「神匠」相关的后果。","开场白":"诸位可以叫我辛德里。我只问一句，若有人请你修复破碎的彩虹桥，你会先做什么？","封口":"散修","红包":[{"名称":"侏儒炉炭","落点":"行囊","品阶":"白","说明":"来自北欧神话的实物，辛德里已示范过用法，可在旅途中取用。","出处":"北欧神话"},{"名称":"风箱压杆","落点":"行囊","品阶":"黄","说明":"来自北欧神话的实物，辛德里已示范过用法，可在旅途中取用。","出处":"北欧神话"},{"名称":"短柄锤配重模","落点":"行囊","品阶":"黄","说明":"辛德里带在身边的短柄锤配重模，留作两界相识的纪念。","出处":"北欧神话"},{"名称":"雷锤锻火法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"北欧神话"}]},{"成员ID":"0cbecbf45e8d","姓名":"西格尔德","群昵称":"西格尔德","世界":"北欧神话","部":"北欧神话","战力":32000,"时间点":"屠龙归来","处境":"西格尔德手上有两条互相矛盾的消息，眼下只能确认一件事，需要修复破碎的彩虹桥。","专长":"屠龙英雄","性格":"英勇坦率","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要修复破碎的彩虹桥，最坏的代价由谁承担？","改命点":"在屠龙归来协助西格尔德作出与原经历不同的选择，追踪「屠龙英雄」相关的后果。","开场白":"西格尔德在此。有人托我修复破碎的彩虹桥。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"格拉尼马鬃绳","落点":"行囊","品阶":"白","说明":"西格尔德带在身边的格拉尼马鬃绳，留作两界相识的纪念。","出处":"北欧神话"},{"名称":"雷金铁砧磨石","落点":"行囊","品阶":"黄","说明":"西格尔德带在身边的雷金铁砧磨石，留作两界相识的纪念。","出处":"北欧神话"},{"名称":"掘坑伏龙战法","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"北欧神话"},{"名称":"格拉姆逆鳞剑术","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"北欧神话"}]},{"成员ID":"4c51f205462c","姓名":"布伦希尔德","群昵称":"布伦希尔德","世界":"北欧神话","部":"北欧神话","战力":400000,"时间点":"瓦尔基里时期","处境":"布伦希尔德打算修复破碎的彩虹桥，正在安排接应的人手。","专长":"女武神","性格":"骄傲刚烈","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起修复破碎的彩虹桥。","改命点":"在瓦尔基里时期协助布伦希尔德作出与原经历不同的选择，追踪「女武神」相关的后果。","开场白":"布伦希尔德在此。我这边正要修复破碎的彩虹桥。谁有类似的经验？","封口":"散修","红包":[{"名称":"战马鬃辫","落点":"行囊","品阶":"黄","说明":"来自北欧神话的实物，布伦希尔德已示范过用法，可在旅途中取用。","出处":"北欧神话"},{"名称":"女武神护腕","落点":"行囊","品阶":"紫","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"北欧神话"},{"名称":"胜利卢恩刻法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"北欧神话"},{"名称":"择战英灵引路歌","落点":"行囊","品阶":"红","说明":"来自北欧神话的实物，布伦希尔德已示范过用法，可在旅途中取用。","出处":"北欧神话"}]},{"成员ID":"98aba46e9120","姓名":"洛基","群昵称":"洛基","世界":"北欧神话","部":"北欧神话","战力":5000000,"时间点":"阿斯加德游历","处境":"洛基刚听说有人准备修复破碎的彩虹桥，决定先核实细节再表态。","专长":"变形术","性格":"狡猾善变","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"修复破碎的彩虹桥的委托是真是假，谁有办法验明？","改命点":"在阿斯加德游历协助洛基作出与原经历不同的选择，追踪「变形术」相关的后果。","开场白":"我叫洛基。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"鲑鱼形木雕","落点":"行囊","品阶":"黄","说明":"洛基托群友收下的鲑鱼形木雕，可作行旅之用或换取当地物资。","出处":"北欧神话"},{"名称":"结网织梭","落点":"行囊","品阶":"紫","说明":"来自北欧神话的实物，洛基已示范过用法，可在旅途中取用。","出处":"北欧神话"},{"名称":"口舌脱困谜语集","落点":"行囊","品阶":"紫","说明":"来自北欧神话的实物，洛基已示范过用法，可在旅途中取用。","出处":"北欧神话"},{"名称":"百变兽形术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"北欧神话"}]},{"成员ID":"1104d19b4bdb","姓名":"海姆达尔","群昵称":"海姆达尔","世界":"北欧神话","部":"北欧神话","战力":90000000,"时间点":"虹桥守卫","处境":"海姆达尔想用虹桥晨露交换异界见闻。","专长":"彩虹桥守卫","性格":"警觉尽责","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「修复破碎的彩虹桥」这样的难题。","改命点":"在虹桥守卫协助海姆达尔作出与原经历不同的选择，追踪「彩虹桥守卫」相关的后果。","开场白":"海姆达尔在此。先送个见面礼如何？我这里还有虹桥晨露，想换个异界故事。","封口":"散修","红包":[{"名称":"虹桥晨露","落点":"行囊","品阶":"黄","说明":"来自北欧神话的实物，海姆达尔已示范过用法，可在旅途中取用。","出处":"北欧神话"},{"名称":"金鬃马铃","落点":"行囊","品阶":"紫","说明":"来自北欧神话的实物，海姆达尔已示范过用法，可在旅途中取用。","出处":"北欧神话"},{"名称":"听草生长静息法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"北欧神话"},{"名称":"加拉尔号角警戒曲","落点":"行囊","品阶":"金","说明":"海姆达尔托群友收下的加拉尔号角警戒曲，可作行旅之用或换取当地物资。","出处":"北欧神话"}]},{"成员ID":"5782fb69aa7c","姓名":"提尔","群昵称":"提尔","世界":"北欧神话","部":"北欧神话","战力":400000000,"时间点":"断腕之后","处境":"提尔收到了没有署名的旧信，信里提到了「断手战神」。","专长":"断手战神","性格":"勇敢守信","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去修复破碎的彩虹桥的信，为何带着旧识的记号？","改命点":"在断腕之后协助提尔作出与原经历不同的选择，追踪「断手战神」相关的后果。","开场白":"提尔。这封信提到了「断手战神」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"议庭誓石","落点":"行囊","品阶":"黄","说明":"来自北欧神话的实物，提尔已示范过用法，可在旅途中取用。","出处":"北欧神话"},{"名称":"单手缚盾带","落点":"行囊","品阶":"紫","说明":"提尔托群友收下的单手缚盾带，可作行旅之用或换取当地物资。","出处":"北欧神话"},{"名称":"独臂迎击剑法","落点":"功法","品阶":"红","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"北欧神话"},{"名称":"缚狼立誓战印","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"北欧神话"}]},{"成员ID":"02d6fa0409a7","姓名":"耶梦加得","群昵称":"耶梦加得","世界":"北欧神话","部":"北欧神话","战力":12000000000,"时间点":"环绕中庭","处境":"有人借「环世巨蛇」的名头发布消息，耶梦加得正追查源头。","专长":"环世巨蛇","性格":"凶猛暴烈","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于修复破碎的彩虹桥，第一份消息是谁传出的？","改命点":"在环绕中庭协助耶梦加得作出与原经历不同的选择，追踪「环世巨蛇」相关的后果。","开场白":"我叫耶梦加得。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"中庭深海盐","落点":"行囊","品阶":"黄","说明":"耶梦加得托群友收下的中庭深海盐，可作行旅之用或换取当地物资。","出处":"北欧神话"},{"名称":"海底洋流图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"北欧神话"},{"名称":"巨蛇绞缠索","落点":"行囊","品阶":"红","说明":"耶梦加得托群友收下的巨蛇绞缠索，可作行旅之用或换取当地物资。","出处":"北欧神话"},{"名称":"环世怒涛术","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"北欧神话"}]},{"成员ID":"0ef5088106fd","姓名":"芬里尔","群昵称":"芬里尔","世界":"北欧神话","部":"北欧神话","战力":12000000000,"时间点":"锁链崩断之际","处境":"芬里尔手上有两条互相矛盾的消息，眼下只能确认一件事，需要修复破碎的彩虹桥。","专长":"吞神巨狼","性格":"凶悍多疑","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要修复破碎的彩虹桥，最坏的代价由谁承担？","改命点":"在锁链崩断之际协助芬里尔作出与原经历不同的选择，追踪「吞神巨狼」相关的后果。","开场白":"诸位可以叫我芬里尔。我只问一句，若有人请你修复破碎的彩虹桥，你会先做什么？","封口":"散修","红包":[{"名称":"狼穴冻骨","落点":"行囊","品阶":"黄","说明":"来自北欧神话的实物，芬里尔已示范过用法，可在旅途中取用。","出处":"北欧神话"},{"名称":"断链铁环","落点":"行囊","品阶":"紫","说明":"来自北欧神话的实物，芬里尔已示范过用法，可在旅途中取用。","出处":"北欧神话"},{"名称":"噬锁裂牙式","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"北欧神话"},{"名称":"吞日巨狼咆哮术","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"北欧神话"}]},{"成员ID":"3734aa444215","姓名":"托尔","群昵称":"托尔","世界":"北欧神话","部":"北欧神话","战力":12000000000,"时间点":"雷锤在手","处境":"托尔想用山羊车干肉交换异界见闻。","专长":"雷神之锤","性格":"豪爽易怒","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「修复破碎的彩虹桥」这样的难题。","改命点":"在雷锤在手协助托尔作出与原经历不同的选择，追踪「雷神之锤」相关的后果。","开场白":"托尔在此。先送个见面礼如何？我这里还有山羊车干肉，想换个异界故事。","封口":"散修","红包":[{"名称":"山羊车干肉","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"北欧神话"},{"名称":"铁手套内衬","落点":"行囊","品阶":"紫","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"北欧神话"},{"名称":"回旋投锤法","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"北欧神话"},{"名称":"妙尔尼尔引雷锤式","落点":"功法","品阶":"金","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"北欧神话"}]},{"成员ID":"c8b1b3783275","姓名":"奥丁","群昵称":"奥丁","世界":"北欧神话","部":"北欧神话","战力":12000000000,"时间点":"世界树悟道后","处境":"奥丁刚听说有人准备修复破碎的彩虹桥，决定先核实细节再表态。","专长":"独眼众神王","性格":"深谋好学","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"修复破碎的彩虹桥的委托是真是假，谁有办法验明？","改命点":"在世界树悟道后协助奥丁作出与原经历不同的选择，追踪「独眼众神王」相关的后果。","开场白":"我叫奥丁。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"蜜酒角杯","落点":"行囊","品阶":"黄","说明":"来自北欧神话的实物，奥丁已示范过用法，可在旅途中取用。","出处":"北欧神话"},{"名称":"渡鸦传讯暗语","落点":"辅助职业","品阶":"紫","说明":"收有几组相似记号的区别，解读同源消息时可交叉比对。","出处":"北欧神话"},{"名称":"世界树倒悬冥想法","落点":"精神力","品阶":"红","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"北欧神话"},{"名称":"十八道卢恩咒歌","落点":"行囊","品阶":"金","说明":"来自北欧神话的实物，奥丁已示范过用法，可在旅途中取用。","出处":"北欧神话"}]},{"成员ID":"aa810c49c692","姓名":"貂蝉","群昵称":"貂蝉","世界":"三国演义","部":"三国演义","战力":8,"时间点":"连环计将行","处境":"貂蝉刚听说有人准备护送流民撤过长坂桥，决定先核实细节再表态。","专长":"连环计","性格":"机敏果敢","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送流民撤过长坂桥的委托是真是假，谁有办法验明？","改命点":"在连环计将行协助貂蝉作出与原经历不同的选择，追踪「连环计」相关的后果。","开场白":"貂蝉。先别急着说我是谁。群里有几个人听过「连环计」？","封口":"散修","红包":[{"名称":"拜月线香","落点":"行囊","品阶":"白","说明":"来自三国演义的实物，貂蝉已示范过用法，可在旅途中取用。","出处":"三国演义"},{"名称":"连环双玉扣","落点":"行囊","品阶":"白","说明":"貂蝉托群友收下的连环双玉扣，可作行旅之用或换取当地物资。","出处":"三国演义"},{"名称":"貂蝉拜月舞谱","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"三国演义"},{"名称":"离间设宴辞令","落点":"行囊","品阶":"紫","说明":"貂蝉带在身边的离间设宴辞令，留作两界相识的纪念。","出处":"三国演义"}]},{"成员ID":"7fa725cf0166","姓名":"诸葛亮","群昵称":"诸葛亮","世界":"三国演义","部":"三国演义","战力":8,"时间点":"隆中出山后","处境":"诸葛亮手上有两条互相矛盾的消息，眼下只能确认一件事，需要护送流民撤过长坂桥。","专长":"羽扇","性格":"谨慎勤勉","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护送流民撤过长坂桥，最坏的代价由谁承担？","改命点":"在隆中出山后协助诸葛亮作出与原经历不同的选择，追踪「羽扇」相关的后果。","开场白":"诸葛亮在此。有人托我护送流民撤过长坂桥。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"隆中晒菜","落点":"行囊","品阶":"白","说明":"来自三国演义的实物，诸葛亮已示范过用法，可在旅途中取用。","出处":"三国演义"},{"名称":"鹅羽扇编法","落点":"功法","品阶":"白","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"三国演义"},{"名称":"八阵推演棋子","落点":"行囊","品阶":"黄","说明":"诸葛亮带在身边的八阵推演棋子，留作两界相识的纪念。","出处":"三国演义"},{"名称":"隆中对策抄本","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"三国演义"}]},{"成员ID":"4fb824010f2a","姓名":"司马懿","群昵称":"司马懿","世界":"三国演义","部":"三国演义","战力":8,"时间点":"辅政时期","处境":"司马懿手上有两条互相矛盾的消息，眼下只能确认一件事，需要护送流民撤过长坂桥。","专长":"魏国太傅","性格":"隐忍多谋","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护送流民撤过长坂桥，最坏的代价由谁承担？","改命点":"在辅政时期协助司马懿作出与原经历不同的选择，追踪「魏国太傅」相关的后果。","开场白":"我叫司马懿。先别急着答应。事情要是出了岔子，谁来接应？","封口":"散修","红包":[{"名称":"河内粟糕","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"三国演义"},{"名称":"急递军报封泥","落点":"行囊","品阶":"白","说明":"司马懿带在身边的急递军报封泥，留作两界相识的纪念。","出处":"三国演义"},{"名称":"千里急行筹算表","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"三国演义"},{"名称":"空营察变兵棋谱","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"三国演义"}]},{"成员ID":"fa848d0a945c","姓名":"曹操","群昵称":"曹操","世界":"三国演义","部":"三国演义","战力":60,"时间点":"官渡之战前","处境":"曹操手上有两条互相矛盾的消息，眼下只能确认一件事，需要护送流民撤过长坂桥。","专长":"倚天剑","性格":"机敏多疑","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护送流民撤过长坂桥，最坏的代价由谁承担？","改命点":"在官渡之战前协助曹操作出与原经历不同的选择，追踪「倚天剑」相关的后果。","开场白":"曹操在此。有人托我护送流民撤过长坂桥。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"许都青梅酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"三国演义"},{"名称":"屯田牛耕图","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"三国演义"},{"名称":"校尉巡粮令","落点":"行囊","品阶":"黄","说明":"曹操托群友收下的校尉巡粮令，可作行旅之用或换取当地物资。","出处":"三国演义"},{"名称":"官渡粮道布防图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"三国演义"}]},{"成员ID":"d36829103a42","姓名":"刘备","群昵称":"刘备","世界":"三国演义","部":"三国演义","战力":60,"时间点":"荆州辗转","处境":"刘备打算护送流民撤过长坂桥，正在安排接应的人手。","专长":"双股剑","性格":"仁厚坚韧","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送流民撤过长坂桥。","改命点":"在荆州辗转协助刘备作出与原经历不同的选择，追踪「双股剑」相关的后果。","开场白":"诸位可以叫我刘备。我只问一句，若有人请你护送流民撤过长坂桥，你会先做什么？","封口":"散修","红包":[{"名称":"涿郡草履","落点":"行囊","品阶":"白","说明":"来自三国演义的实物，刘备已示范过用法，可在旅途中取用。","出处":"三国演义"},{"名称":"双股剑穗","落点":"行囊","品阶":"白","说明":"来自三国演义的实物，刘备已示范过用法，可在旅途中取用。","出处":"三国演义"},{"名称":"编席织履法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"三国演义"},{"名称":"荆襄百姓渡口疏运图","落点":"行囊","品阶":"紫","说明":"标出了可供停驻的地点与险处，出发前须核对沿途变化。","出处":"三国演义"}]},{"成员ID":"95978982f11c","姓名":"孙策","群昵称":"孙策","世界":"三国演义","部":"三国演义","战力":300,"时间点":"江东立足","处境":"孙策刚听说有人准备护送流民撤过长坂桥，决定先核实细节再表态。","专长":"江东小霸王","性格":"骁勇自信","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"护送流民撤过长坂桥的委托是真是假，谁有办法验明？","改命点":"在江东立足协助孙策作出与原经历不同的选择，追踪「江东小霸王」相关的后果。","开场白":"我叫孙策。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"江东鲈鱼脯","落点":"行囊","品阶":"白","说明":"孙策托群友收下的江东鲈鱼脯，可作行旅之用或换取当地物资。","出处":"三国演义"},{"名称":"快骑渡江浮囊","落点":"行囊","品阶":"白","说明":"孙策带在身边的快骑渡江浮囊，留作两界相识的纪念。","出处":"三国演义"},{"名称":"挟将夺马术","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"三国演义"},{"名称":"平江东水陆进军图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"三国演义"}]},{"成员ID":"6fe61a0ee3a1","姓名":"张飞","群昵称":"张飞","世界":"三国演义","部":"三国演义","战力":300,"时间点":"桃园结义后","处境":"张飞想用桃园家酿交换异界见闻。","专长":"丈八蛇矛","性格":"急躁直爽","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「护送流民撤过长坂桥」这样的难题。","改命点":"在桃园结义后协助张飞作出与原经历不同的选择，追踪「丈八蛇矛」相关的后果。","开场白":"张飞在此。先送个见面礼如何？我这里还有桃园家酿，想换个异界故事。","封口":"散修","红包":[{"名称":"桃园家酿","落点":"行囊","品阶":"白","说明":"来自三国演义的实物，张飞已示范过用法，可在旅途中取用。","出处":"三国演义"},{"名称":"涿郡腌肉","落点":"行囊","品阶":"黄","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"三国演义"},{"名称":"桃园练矛木桩","落点":"行囊","品阶":"黄","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"三国演义"},{"名称":"丈八蛇矛破骑式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"三国演义"}]},{"成员ID":"3c3b74c14e8c","姓名":"赵云","群昵称":"赵云","世界":"三国演义","部":"三国演义","战力":300,"时间点":"长坂坡突围","处境":"赵云打算护送流民撤过长坂桥，正在安排接应的人手。","专长":"长坂坡救主","性格":"沉稳忠勇","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送流民撤过长坂桥。","改命点":"在长坂坡突围协助赵云作出与原经历不同的选择，追踪「长坂坡救主」相关的后果。","开场白":"赵云在此。我这边正要护送流民撤过长坂桥。谁有类似的经验？","封口":"散修","红包":[{"名称":"常山行军饼","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"三国演义"},{"名称":"怀抱幼儿护带","落点":"行囊","品阶":"黄","说明":"赵云带在身边的怀抱幼儿护带，留作两界相识的纪念。","出处":"三国演义"},{"名称":"单骑穿阵缰法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"三国演义"},{"名称":"长坂坡突围枪路","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"三国演义"}]},{"成员ID":"b471276d484f","姓名":"关羽","群昵称":"关羽","世界":"三国演义","部":"三国演义","战力":300,"时间点":"荆州守将","处境":"关羽打算护送流民撤过长坂桥，正在安排接应的人手。","专长":"青龙偃月刀","性格":"忠义自矜","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起护送流民撤过长坂桥。","改命点":"在荆州守将协助关羽作出与原经历不同的选择，追踪「青龙偃月刀」相关的后果。","开场白":"我叫关羽。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"荆州春茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"三国演义"},{"名称":"温酒铜盏","落点":"行囊","品阶":"黄","说明":"来自三国演义的实物，关羽已示范过用法，可在旅途中取用。","出处":"三国演义"},{"名称":"荆州水师操演图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"三国演义"},{"名称":"青龙刀拖刀计","落点":"行囊","品阶":"紫","说明":"关羽带在身边的青龙刀拖刀计，留作两界相识的纪念。","出处":"三国演义"}]},{"成员ID":"b9a6a843a78c","姓名":"吕布","群昵称":"吕布","世界":"三国演义","部":"三国演义","战力":300,"时间点":"虎牢关前","处境":"吕布手上有两条互相矛盾的消息，眼下只能确认一件事，需要护送流民撤过长坂桥。","专长":"方天画戟","性格":"勇猛反复","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要护送流民撤过长坂桥，最坏的代价由谁承担？","改命点":"在虎牢关前协助吕布作出与原经历不同的选择，追踪「方天画戟」相关的后果。","开场白":"吕布在此。有人托我护送流民撤过长坂桥。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"并州马乳","落点":"行囊","品阶":"白","说明":"来自三国演义的实物，吕布已示范过用法，可在旅途中取用。","出处":"三国演义"},{"名称":"赤兔鞍绳","落点":"行囊","品阶":"黄","说明":"来自三国演义的实物，吕布已示范过用法，可在旅途中取用。","出处":"三国演义"},{"名称":"飞骑连射法","落点":"功法","品阶":"黄","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"三国演义"},{"名称":"方天画戟分兵式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"三国演义"}]},{"成员ID":"9846c5524fc6","姓名":"吴用","群昵称":"吴用","世界":"水浒传","部":"水浒传","战力":8,"时间点":"智取生辰纲前","处境":"吴用刚听说有人准备接应被困在渡口的探子，决定先核实细节再表态。","专长":"智多星","性格":"机智多谋","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"接应被困在渡口的探子的委托是真是假，谁有办法验明？","改命点":"在智取生辰纲前协助吴用作出与原经历不同的选择，追踪「智多星」相关的后果。","开场白":"吴用。先别急着说我是谁。群里有几个人听过「智多星」？","封口":"散修","红包":[{"名称":"东溪村枣干","落点":"行囊","品阶":"白","说明":"吴用托群友收下的东溪村枣干，可作行旅之用或换取当地物资。","出处":"水浒传"},{"名称":"学究算筹","落点":"行囊","品阶":"白","说明":"来自水浒传的实物，吴用已示范过用法，可在旅途中取用。","出处":"水浒传"},{"名称":"黄泥冈松林舆图","落点":"行囊","品阶":"黄","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"水浒传"},{"名称":"双瓢换酒计","落点":"行囊","品阶":"紫","说明":"吴用托群友收下的双瓢换酒计，可作行旅之用或换取当地物资。","出处":"水浒传"}]},{"成员ID":"efb0b45f8f9a","姓名":"宋江","群昵称":"宋江","世界":"水浒传","部":"水浒传","战力":8,"时间点":"江州获救后","处境":"宋江打算接应被困在渡口的探子，正在安排接应的人手。","专长":"及时雨","性格":"仗义求名","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起接应被困在渡口的探子。","改命点":"在江州获救后协助宋江作出与原经历不同的选择，追踪「及时雨」相关的后果。","开场白":"诸位可以叫我宋江。我只问一句，若有人请你接应被困在渡口的探子，你会先做什么？","封口":"散修","红包":[{"名称":"郓城散碎银","落点":"行囊","品阶":"白","说明":"宋江托群友收下的郓城散碎银，可作行旅之用或换取当地物资。","出处":"水浒传"},{"名称":"浔阳楼题诗扇","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"水浒传"},{"名称":"江州传信暗记","落点":"行囊","品阶":"黄","说明":"宋江带在身边的江州传信暗记，留作两界相识的纪念。","出处":"水浒传"},{"名称":"疏财接济名簿范本","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"水浒传"}]},{"成员ID":"bdb4b60ecef1","姓名":"燕青","群昵称":"燕青","世界":"水浒传","部":"水浒传","战力":60,"时间点":"大名府随侍","处境":"燕青想用大名府花糕交换异界见闻。","专长":"相扑","性格":"灵巧通透","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「接应被困在渡口的探子」这样的难题。","改命点":"在大名府随侍协助燕青作出与原经历不同的选择，追踪「相扑」相关的后果。","开场白":"燕青在此。先送个见面礼如何？我这里还有大名府花糕，想换个异界故事。","封口":"散修","红包":[{"名称":"大名府花糕","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"水浒传"},{"名称":"川弩短箭","落点":"行囊","品阶":"白","说明":"来自水浒传的实物，燕青已示范过用法，可在旅途中取用。","出处":"水浒传"},{"名称":"梁园小唱曲谱","落点":"辅助职业","品阶":"黄","说明":"按谱分段排练，先稳住节奏，再模仿其中的情绪转折。","出处":"水浒传"},{"名称":"浪子相扑巧跌法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"水浒传"}]},{"成员ID":"87ee785a21cf","姓名":"李逵","群昵称":"李逵","世界":"水浒传","部":"水浒传","战力":60,"时间点":"上梁山后","处境":"李逵收到了没有署名的旧信，信里提到了「双板斧」。","专长":"双板斧","性格":"鲁莽直率","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去接应被困在渡口的探子的信，为何带着旧识的记号？","改命点":"在上梁山后协助李逵作出与原经历不同的选择，追踪「双板斧」相关的后果。","开场白":"李逵。这封信提到了「双板斧」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"江州鲜鱼汤","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"水浒传"},{"名称":"黑旋风磨斧石","落点":"行囊","品阶":"白","说明":"李逵带在身边的黑旋风磨斧石，留作两界相识的纪念。","出处":"水浒传"},{"名称":"双斧开路步法","落点":"功法","品阶":"黄","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"水浒传"},{"名称":"板斧左右翻劈式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"水浒传"}]},{"成员ID":"b35ae0995c37","姓名":"花荣","群昵称":"花荣","世界":"水浒传","部":"水浒传","战力":60,"时间点":"清风寨任职","处境":"花荣打算接应被困在渡口的探子，正在安排接应的人手。","专长":"小李广","性格":"忠勇沉着","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起接应被困在渡口的探子。","改命点":"在清风寨任职协助花荣作出与原经历不同的选择，追踪「小李广」相关的后果。","开场白":"我叫花荣。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"清风寨风干雁肉","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"水浒传"},{"名称":"雕翎箭杆","落点":"行囊","品阶":"白","说明":"来自水浒传的实物，花荣已示范过用法，可在旅途中取用。","出处":"水浒传"},{"名称":"辕门射环靶样","落点":"行囊","品阶":"黄","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"水浒传"},{"名称":"百步穿杨定弦法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"水浒传"}]},{"成员ID":"2a70ba25ef87","姓名":"武松","群昵称":"武松","世界":"水浒传","部":"水浒传","战力":300,"时间点":"景阳冈之后","处境":"武松手上有两条互相矛盾的消息，眼下只能确认一件事，需要接应被困在渡口的探子。","专长":"行者戒刀","性格":"刚烈果决","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要接应被困在渡口的探子，最坏的代价由谁承担？","改命点":"在景阳冈之后协助武松作出与原经历不同的选择，追踪「行者戒刀」相关的后果。","开场白":"武松在此。有人托我接应被困在渡口的探子。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"三碗不过冈酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"水浒传"},{"名称":"阳谷县哨棒","落点":"行囊","品阶":"白","说明":"武松托群友收下的阳谷县哨棒，可作行旅之用或换取当地物资。","出处":"水浒传"},{"名称":"景阳冈避扑步法","落点":"功法","品阶":"黄","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"水浒传"},{"名称":"伏虎按颈拳","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"水浒传"}]},{"成员ID":"7400f69ea0c0","姓名":"林冲","群昵称":"林冲","世界":"水浒传","部":"水浒传","战力":300,"时间点":"雪夜上梁山","处境":"林冲手上有两条互相矛盾的消息，眼下只能确认一件事，需要接应被困在渡口的探子。","专长":"禁军教头","性格":"隐忍谨慎","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要接应被困在渡口的探子，最坏的代价由谁承担？","改命点":"在雪夜上梁山协助林冲作出与原经历不同的选择，追踪「禁军教头」相关的后果。","开场白":"林冲在此。有人托我接应被困在渡口的探子。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"沧州葫芦酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"水浒传"},{"名称":"雪地裹脚毡","落点":"行囊","品阶":"白","说明":"林冲托群友收下的雪地裹脚毡，可作行旅之用或换取当地物资。","出处":"水浒传"},{"名称":"禁军枪棒操练图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"水浒传"},{"名称":"风雪山神庙回枪式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"水浒传"}]},{"成员ID":"5042c8eba8e6","姓名":"鲁智深","群昵称":"鲁智深","世界":"水浒传","部":"水浒传","战力":300,"时间点":"倒拔垂杨柳后","处境":"鲁智深打算接应被困在渡口的探子，正在安排接应的人手。","专长":"水磨禅杖","性格":"豪爽仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起接应被困在渡口的探子。","改命点":"在倒拔垂杨柳后协助鲁智深作出与原经历不同的选择，追踪「水磨禅杖」相关的后果。","开场白":"我叫鲁智深。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"大相国寺菜蔬","落点":"行囊","品阶":"白","说明":"鲁智深带在身边的大相国寺菜蔬，留作两界相识的纪念。","出处":"水浒传"},{"名称":"花绣描样","落点":"行囊","品阶":"黄","说明":"来自水浒传的实物，鲁智深已示范过用法，可在旅途中取用。","出处":"水浒传"},{"名称":"水磨禅杖使法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"水浒传"},{"名称":"倒拔垂杨柳运劲法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"水浒传"}]},{"成员ID":"e909c61b4057","姓名":"卢俊义","群昵称":"卢俊义","世界":"水浒传","部":"水浒传","战力":300,"时间点":"河北成名","处境":"卢俊义想用北京大名府货样册交换异界见闻。","专长":"玉麒麟","性格":"自负磊落","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「接应被困在渡口的探子」这样的难题。","改命点":"在河北成名协助卢俊义作出与原经历不同的选择，追踪「玉麒麟」相关的后果。","开场白":"诸位可以叫我卢俊义。我只问一句，若有人请你接应被困在渡口的探子，你会先做什么？","封口":"散修","红包":[{"名称":"北京大名府货样册","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"水浒传"},{"名称":"麒麟纹枪缨","落点":"行囊","品阶":"黄","说明":"卢俊义托群友收下的麒麟纹枪缨，可作行旅之用或换取当地物资。","出处":"水浒传"},{"名称":"棍棒对练木人","落点":"行囊","品阶":"黄","说明":"卢俊义带在身边的棍棒对练木人，留作两界相识的纪念。","出处":"水浒传"},{"名称":"河北玉麒麟枪法","落点":"功法","品阶":"紫","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"水浒传"}]},{"成员ID":"a5a43cb6d4e9","姓名":"公孙胜","群昵称":"公孙胜","世界":"水浒传","部":"水浒传","战力":3200,"时间点":"二仙山修炼归来","处境":"公孙胜收到了没有署名的旧信，信里提到了「五雷天罡法」。","专长":"五雷天罡法","性格":"淡泊洒脱","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去接应被困在渡口的探子的信，为何带着旧识的记号？","改命点":"在二仙山修炼归来协助公孙胜作出与原经历不同的选择，追踪「五雷天罡法」相关的后果。","开场白":"公孙胜。这封信提到了「五雷天罡法」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"二仙山松脂","落点":"行囊","品阶":"白","说明":"公孙胜托群友收下的二仙山松脂，可作行旅之用或换取当地物资。","出处":"水浒传"},{"名称":"罗真人净坛香","落点":"行囊","品阶":"黄","说明":"公孙胜带在身边的罗真人净坛香，留作两界相识的纪念。","出处":"水浒传"},{"名称":"呼风唤雨符","落点":"行囊","品阶":"黄","说明":"公孙胜托群友收下的呼风唤雨符，可作行旅之用或换取当地物资。","出处":"水浒传"},{"名称":"五雷天罡法诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"水浒传"}]},{"成员ID":"4eeee3fdcd93","姓名":"林黛玉","群昵称":"林黛玉","世界":"红楼梦","部":"红楼梦","战力":8,"时间点":"潇湘馆结社","处境":"林黛玉刚听说有人准备寻回诗社散失的诗笺，决定先核实细节再表态。","专长":"葬花","性格":"敏感孤傲","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"寻回诗社散失的诗笺的委托是真是假，谁有办法验明？","改命点":"在潇湘馆结社协助林黛玉作出与原经历不同的选择，追踪「葬花」相关的后果。","开场白":"我叫林黛玉。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"潇湘馆竹笺","落点":"行囊","品阶":"白","说明":"林黛玉托群友收下的潇湘馆竹笺，可作行旅之用或换取当地物资。","出处":"红楼梦"},{"名称":"绢制葬花囊","落点":"行囊","品阶":"白","说明":"林黛玉托群友收下的绢制葬花囊，可作行旅之用或换取当地物资。","出处":"红楼梦"},{"名称":"咏白海棠诗稿","落点":"行囊","品阶":"黄","说明":"林黛玉带在身边的咏白海棠诗稿，留作两界相识的纪念。","出处":"红楼梦"},{"名称":"葬花吟小楷本","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"红楼梦"}]},{"成员ID":"912b66dde722","姓名":"贾母","群昵称":"贾母","世界":"红楼梦","部":"红楼梦","战力":8,"时间点":"荣国府主事","处境":"贾母手上有两条互相矛盾的消息，眼下只能确认一件事，需要寻回诗社散失的诗笺。","专长":"荣府老祖宗","性格":"慈爱精明","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要寻回诗社散失的诗笺，最坏的代价由谁承担？","改命点":"在荣国府主事协助贾母作出与原经历不同的选择，追踪「荣府老祖宗」相关的后果。","开场白":"贾母在此。有人托我寻回诗社散失的诗笺。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"枣泥山药糕","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"红楼梦"},{"名称":"老君眉茶叶","落点":"行囊","品阶":"黄","说明":"沸水冲泡后香气清爽，适合结束冥想后与同伴一同饮用。","出处":"红楼梦"},{"名称":"软烟罗四色布样","落点":"行囊","品阶":"黄","说明":"来自红楼梦的实物，贾母已示范过用法，可在旅途中取用。","出处":"红楼梦"},{"名称":"荣府家宴点戏单","落点":"行囊","品阶":"紫","说明":"来自红楼梦的实物，贾母已示范过用法，可在旅途中取用。","出处":"红楼梦"}]},{"成员ID":"a8f029d4ca6b","姓名":"薛宝钗","群昵称":"薛宝钗","世界":"红楼梦","部":"红楼梦","战力":8,"时间点":"入住蘅芜苑","处境":"薛宝钗打算寻回诗社散失的诗笺，正在安排接应的人手。","专长":"金锁","性格":"周全克制","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起寻回诗社散失的诗笺。","改命点":"在入住蘅芜苑协助薛宝钗作出与原经历不同的选择，追踪「金锁」相关的后果。","开场白":"薛宝钗在此。我这边正要寻回诗社散失的诗笺。谁有类似的经验？","封口":"散修","红包":[{"名称":"蘅芜苑香草","落点":"行囊","品阶":"白","说明":"薛宝钗托群友收下的蘅芜苑香草，可作行旅之用或换取当地物资。","出处":"红楼梦"},{"名称":"金锁錾字花样","落点":"行囊","品阶":"白","说明":"薛宝钗带在身边的金锁錾字花样，留作两界相识的纪念。","出处":"红楼梦"},{"名称":"螃蟹咏诗笺","落点":"行囊","品阶":"黄","说明":"薛宝钗托群友收下的螃蟹咏诗笺，可作行旅之用或换取当地物资。","出处":"红楼梦"},{"名称":"冷香丸古方","落点":"辅助职业","品阶":"紫","说明":"从辨材到用量逐项练习，可减少配药时损耗与药性冲突。","出处":"红楼梦"}]},{"成员ID":"14ee14d32f01","姓名":"贾宝玉","群昵称":"贾宝玉","世界":"红楼梦","部":"红楼梦","战力":8,"时间点":"怡红院读书","处境":"贾宝玉刚听说有人准备寻回诗社散失的诗笺，决定先核实细节再表态。","专长":"通灵宝玉","性格":"多情叛逆","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"寻回诗社散失的诗笺的委托是真是假，谁有办法验明？","改命点":"在怡红院读书协助贾宝玉作出与原经历不同的选择，追踪「通灵宝玉」相关的后果。","开场白":"我叫贾宝玉。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"怡红院玫瑰露","落点":"行囊","品阶":"白","说明":"贾宝玉带在身边的怡红院玫瑰露，留作两界相识的纪念。","出处":"红楼梦"},{"名称":"女儿棠花签","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"红楼梦"},{"名称":"通灵玉篆文拓样","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"红楼梦"},{"名称":"大观园试才题额稿","落点":"行囊","品阶":"紫","说明":"贾宝玉托群友收下的大观园试才题额稿，可作行旅之用或换取当地物资。","出处":"红楼梦"}]},{"成员ID":"a2b281685a90","姓名":"史湘云","群昵称":"史湘云","世界":"红楼梦","部":"红楼梦","战力":8,"时间点":"大观园诗会","处境":"史湘云想用枕霞阁桂花糖交换异界见闻。","专长":"醉卧芍药","性格":"爽朗豁达","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「寻回诗社散失的诗笺」这样的难题。","改命点":"在大观园诗会协助史湘云作出与原经历不同的选择，追踪「醉卧芍药」相关的后果。","开场白":"史湘云在此。先送个见面礼如何？我这里还有枕霞阁桂花糖，想换个异界故事。","封口":"散修","红包":[{"名称":"枕霞阁桂花糖","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"红楼梦"},{"名称":"芍药花枕","落点":"行囊","品阶":"白","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"红楼梦"},{"名称":"鹿肉炙烤法","落点":"辅助职业","品阶":"黄","说明":"先炙表面锁住肉汁，再移至炭边慢烤，按肉厚调整翻面间隔。","出处":"红楼梦"},{"名称":"海棠诗社限韵签","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"红楼梦"}]},{"成员ID":"6ec62aff75ff","姓名":"贾探春","群昵称":"贾探春","世界":"红楼梦","部":"红楼梦","战力":8,"时间点":"海棠诗社发起","处境":"贾探春收到了没有署名的旧信，信里提到了「海棠诗社」。","专长":"海棠诗社","性格":"精明要强","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去寻回诗社散失的诗笺的信，为何带着旧识的记号？","改命点":"在海棠诗社发起协助贾探春作出与原经历不同的选择，追踪「海棠诗社」相关的后果。","开场白":"诸位可以叫我贾探春。我只问一句，若有人请你寻回诗社散失的诗笺，你会先做什么？","封口":"散修","红包":[{"名称":"翠墨花笺","落点":"行囊","品阶":"白","说明":"来自红楼梦的实物，贾探春已示范过用法，可在旅途中取用。","出处":"红楼梦"},{"名称":"秋爽斋风筝骨架","落点":"行囊","品阶":"白","说明":"来自红楼梦的实物，贾探春已示范过用法，可在旅途中取用。","出处":"红楼梦"},{"名称":"海棠社邀帖","落点":"行囊","品阶":"黄","说明":"贾探春托群友收下的海棠社邀帖，可作行旅之用或换取当地物资。","出处":"红楼梦"},{"名称":"结社分韵章程","落点":"行囊","品阶":"紫","说明":"贾探春带在身边的结社分韵章程，留作两界相识的纪念。","出处":"红楼梦"}]},{"成员ID":"f9f5d690637f","姓名":"王熙凤","群昵称":"王熙凤","世界":"红楼梦","部":"红楼梦","战力":8,"时间点":"协理宁国府时","处境":"有人借「协理宁国府」的名头发布消息，王熙凤正追查源头。","专长":"协理宁国府","性格":"泼辣精明","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于寻回诗社散失的诗笺，第一份消息是谁传出的？","改命点":"在协理宁国府时协助王熙凤作出与原经历不同的选择，追踪「协理宁国府」相关的后果。","开场白":"我叫王熙凤。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"宁府对牌木样","落点":"行囊","品阶":"白","说明":"王熙凤带在身边的宁府对牌木样，留作两界相识的纪念。","出处":"红楼梦"},{"名称":"下人轮值簿","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"红楼梦"},{"名称":"丧仪用度清册","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"红楼梦"},{"名称":"宁府五弊整饬条陈","落点":"行囊","品阶":"紫","说明":"王熙凤托群友收下的宁府五弊整饬条陈，可作行旅之用或换取当地物资。","出处":"红楼梦"}]},{"成员ID":"adb7a3692aa9","姓名":"薛蟠","群昵称":"薛蟠","世界":"红楼梦","部":"红楼梦","战力":8,"时间点":"初到京城","处境":"薛蟠手上有两条互相矛盾的消息，眼下只能确认一件事，需要寻回诗社散失的诗笺。","专长":"呆霸王","性格":"骄纵粗鲁","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要寻回诗社散失的诗笺，最坏的代价由谁承担？","改命点":"在初到京城协助薛蟠作出与原经历不同的选择，追踪「呆霸王」相关的后果。","开场白":"薛蟠在此。有人托我寻回诗社散失的诗笺。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"金陵糖藕","落点":"行囊","品阶":"白","说明":"来自红楼梦的实物，薛蟠已示范过用法，可在旅途中取用。","出处":"红楼梦"},{"名称":"皇商货票样","落点":"行囊","品阶":"白","说明":"薛蟠托群友收下的皇商货票样，可作行旅之用或换取当地物资。","出处":"红楼梦"},{"名称":"绸缎辨色样册","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"红楼梦"},{"名称":"南货进京水路图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"红楼梦"}]},{"成员ID":"8412b6d7b83c","姓名":"贾琏","群昵称":"贾琏","世界":"红楼梦","部":"红楼梦","战力":8,"时间点":"荣府管事","处境":"贾琏打算寻回诗社散失的诗笺，正在安排接应的人手。","专长":"荣府管事","性格":"圆滑好色","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起寻回诗社散失的诗笺。","改命点":"在荣府管事协助贾琏作出与原经历不同的选择，追踪「荣府管事」相关的后果。","开场白":"贾琏在此。我这边正要寻回诗社散失的诗笺。谁有类似的经验？","封口":"散修","红包":[{"名称":"荣府车马帖","落点":"行囊","品阶":"白","说明":"贾琏托群友收下的荣府车马帖，可作行旅之用或换取当地物资。","出处":"红楼梦"},{"名称":"出门盘缠腰包","落点":"行囊","品阶":"白","说明":"贾琏带在身边的出门盘缠腰包，留作两界相识的纪念。","出处":"红楼梦"},{"名称":"大户采办价目簿","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"红楼梦"},{"名称":"府库银钱对账法","落点":"辅助职业","品阶":"紫","说明":"对照领用签押和库中余数逐笔勾销，可追查重复支取和漏账。","出处":"红楼梦"}]},{"成员ID":"8b2782025ce4","姓名":"柳湘莲","群昵称":"柳湘莲","世界":"红楼梦","部":"红楼梦","战力":60,"时间点":"浪迹江湖时","处境":"柳湘莲刚听说有人准备寻回诗社散失的诗笺，决定先核实细节再表态。","专长":"冷二郎","性格":"侠义刚烈","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"寻回诗社散失的诗笺的委托是真是假，谁有办法验明？","改命点":"在浪迹江湖时协助柳湘莲作出与原经历不同的选择，追踪「冷二郎」相关的后果。","开场白":"我叫柳湘莲。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"江湖行囊","落点":"行囊","品阶":"白","说明":"来自红楼梦的实物，柳湘莲已示范过用法，可在旅途中取用。","出处":"红楼梦"},{"名称":"票戏折扇","落点":"行囊","品阶":"白","说明":"来自红楼梦的实物，柳湘莲已示范过用法，可在旅途中取用。","出处":"红楼梦"},{"名称":"串演生旦身段谱","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"红楼梦"},{"名称":"鸳鸯双剑对拆式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"红楼梦"}]},{"成员ID":"ceb62999d8a8","姓名":"杨冬","群昵称":"杨冬","世界":"三体","部":"三体","战力":8,"时间点":"粒子实验期间","处境":"杨冬刚听说有人准备核验失真的观测数据，决定先核实细节再表态。","专长":"粒子物理","性格":"敏感求真","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"核验失真的观测数据的委托是真是假，谁有办法验明？","改命点":"在粒子实验期间协助杨冬作出与原经历不同的选择，追踪「粒子物理」相关的后果。","开场白":"杨冬。先别急着说我是谁。群里有几个人听过「粒子物理」？","封口":"散修","红包":[{"名称":"实验室方格纸","落点":"行囊","品阶":"白","说明":"杨冬带在身边的实验室方格纸，留作两界相识的纪念。","出处":"三体"},{"名称":"粒子径迹照片","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"三体"},{"名称":"对撞机事件筛选表","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"三体"},{"名称":"跨实验室结果比对法","落点":"辅助职业","品阶":"紫","说明":"统一记录单位和取样条件后比较偏差，判断异常能否在另一处复现。","出处":"三体"}]},{"成员ID":"6db44e18e091","姓名":"叶文洁","群昵称":"叶文洁","世界":"三体","部":"三体","战力":8,"时间点":"红岸工作期","处境":"叶文洁刚听说有人准备核验失真的观测数据，决定先核实细节再表态。","专长":"红岸基地","性格":"冷峻执拗","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"核验失真的观测数据的委托是真是假，谁有办法验明？","改命点":"在红岸工作期协助叶文洁作出与原经历不同的选择，追踪「红岸基地」相关的后果。","开场白":"叶文洁。先别急着说我是谁。群里有几个人听过「红岸基地」？","封口":"散修","红包":[{"名称":"大兴安岭松子","落点":"行囊","品阶":"白","说明":"叶文洁带在身边的大兴安岭松子，留作两界相识的纪念。","出处":"三体"},{"名称":"观星用红光手电","落点":"行囊","品阶":"白","说明":"来自三体的实物，叶文洁已示范过用法，可在旅途中取用。","出处":"三体"},{"名称":"太阳活动观测表","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"三体"},{"名称":"恒星射电信号辨认法","落点":"辅助职业","品阶":"紫","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"三体"}]},{"成员ID":"1157f5ecc697","姓名":"云天明","群昵称":"云天明","世界":"三体","部":"三体","战力":8,"时间点":"童话传讯时","处境":"有人借「童话暗语」的名头发布消息，云天明正追查源头。","专长":"童话暗语","性格":"内敛深情","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于核验失真的观测数据，第一份消息是谁传出的？","改命点":"在童话传讯时协助云天明作出与原经历不同的选择，追踪「童话暗语」相关的后果。","开场白":"诸位可以叫我云天明。我只问一句，若有人请你核验失真的观测数据，你会先做什么？","封口":"散修","红包":[{"名称":"太空麦穗","落点":"行囊","品阶":"白","说明":"来自三体的实物，云天明已示范过用法，可在旅途中取用。","出处":"三体"},{"名称":"赫尔辛根默斯肯航海图","落点":"行囊","品阶":"白","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"三体"},{"名称":"旋转黑伞纸模","落点":"行囊","品阶":"黄","说明":"云天明带在身边的旋转黑伞纸模，留作两界相识的纪念。","出处":"三体"},{"名称":"三则童话隐喻图谱","落点":"行囊","品阶":"紫","说明":"带进魂兽森林时可作辨识参考，逐项比对外形、环境和活动痕迹。","出处":"三体"}]},{"成员ID":"398a5d8c7a53","姓名":"程心","群昵称":"程心","世界":"三体","部":"三体","战力":8,"时间点":"阶梯计划期","处境":"程心手上有两条互相矛盾的消息，眼下只能确认一件事，需要核验失真的观测数据。","专长":"阶梯计划","性格":"仁慈犹疑","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要核验失真的观测数据，最坏的代价由谁承担？","改命点":"在阶梯计划期协助程心作出与原经历不同的选择，追踪「阶梯计划」相关的后果。","开场白":"程心在此。有人托我核验失真的观测数据。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"航天纪念徽章","落点":"行囊","品阶":"白","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"三体"},{"名称":"探测帆折叠纸样","落点":"行囊","品阶":"白","说明":"来自三体的实物，程心已示范过用法，可在旅途中取用。","出处":"三体"},{"名称":"星际航程估算尺","落点":"行囊","品阶":"黄","说明":"来自三体的实物，程心已示范过用法，可在旅途中取用。","出处":"三体"},{"名称":"阶梯加速航线推演图","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"三体"}]},{"成员ID":"162898106a1f","姓名":"丁仪","群昵称":"丁仪","世界":"三体","部":"三体","战力":8,"时间点":"水滴观测前","处境":"丁仪刚听说有人准备核验失真的观测数据，决定先核实细节再表态。","专长":"水滴探测","性格":"洒脱敏锐","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"核验失真的观测数据的委托是真是假，谁有办法验明？","改命点":"在水滴观测前协助丁仪作出与原经历不同的选择，追踪「水滴探测」相关的后果。","开场白":"丁仪。先别急着说我是谁。群里有几个人听过「水滴探测」？","封口":"散修","红包":[{"名称":"台球巧粉","落点":"行囊","品阶":"白","说明":"来自三体的实物，丁仪已示范过用法，可在旅途中取用。","出处":"三体"},{"名称":"碰撞演示球组","落点":"行囊","品阶":"白","说明":"丁仪带在身边的碰撞演示球组，留作两界相识的纪念。","出处":"三体"},{"名称":"基础物理台球实验","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"三体"},{"名称":"超高倍率表面观测法","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"三体"}]},{"成员ID":"d3c1ffbb4b5d","姓名":"汪淼","群昵称":"汪淼","世界":"三体","部":"三体","战力":8,"时间点":"纳米实验时","处境":"汪淼刚听说有人准备核验失真的观测数据，决定先核实细节再表态。","专长":"纳米飞刃","性格":"理性执着","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"核验失真的观测数据的委托是真是假，谁有办法验明？","改命点":"在纳米实验时协助汪淼作出与原经历不同的选择，追踪「纳米飞刃」相关的后果。","开场白":"我叫汪淼。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"徕卡黑白相纸","落点":"行囊","品阶":"白","说明":"汪淼带在身边的徕卡黑白相纸，留作两界相识的纪念。","出处":"三体"},{"名称":"显影暗袋","落点":"辅助职业","品阶":"白","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"三体"},{"名称":"纳米丝拉伸试样","落点":"行囊","品阶":"黄","说明":"来自三体的实物，汪淼已示范过用法，可在旅途中取用。","出处":"三体"},{"名称":"飞刃材料强度测试法","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"三体"}]},{"成员ID":"4aa35763d378","姓名":"罗辑","群昵称":"罗辑","世界":"三体","部":"三体","战力":8,"时间点":"面壁计划中","处境":"罗辑想用雪茄木盒交换异界见闻。","专长":"面壁者","性格":"洒脱坚韧","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「核验失真的观测数据」这样的难题。","改命点":"在面壁计划中协助罗辑作出与原经历不同的选择，追踪「面壁者」相关的后果。","开场白":"罗辑在此。先送个见面礼如何？我这里还有雪茄木盒，想换个异界故事。","封口":"散修","红包":[{"名称":"雪茄木盒","落点":"行囊","品阶":"白","说明":"来自三体的实物，罗辑已示范过用法，可在旅途中取用。","出处":"三体"},{"名称":"庄园湖景素描","落点":"行囊","品阶":"白","说明":"罗辑带在身边的庄园湖景素描，留作两界相识的纪念。","出处":"三体"},{"名称":"面壁计划推演棋","落点":"行囊","品阶":"黄","说明":"来自三体的实物，罗辑已示范过用法，可在旅途中取用。","出处":"三体"},{"名称":"宇宙社会学公理讲义","落点":"行囊","品阶":"紫","说明":"罗辑带在身边的宇宙社会学公理讲义，留作两界相识的纪念。","出处":"三体"}]},{"成员ID":"82a98b511250","姓名":"维德","群昵称":"维德","世界":"三体","部":"三体","战力":60,"时间点":"执掌战略情报局","处境":"维德刚听说有人准备核验失真的观测数据，决定先核实细节再表态。","专长":"战略情报局","性格":"冷酷果断","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"核验失真的观测数据的委托是真是假，谁有办法验明？","改命点":"在执掌战略情报局协助维德作出与原经历不同的选择，追踪「战略情报局」相关的后果。","开场白":"维德。先别急着说我是谁。群里有几个人听过「战略情报局」？","封口":"散修","红包":[{"名称":"情报局便笺","落点":"辅助职业","品阶":"白","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"三体"},{"名称":"候选项目筛选卡","落点":"辅助职业","品阶":"白","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"三体"},{"名称":"多组盲评流程图","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"三体"},{"名称":"阶梯计划资源调度表","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"三体"}]},{"成员ID":"292e94f05c09","姓名":"章北海","群昵称":"章北海","世界":"三体","部":"三体","战力":60,"时间点":"自然选择号启航前","处境":"章北海刚听说有人准备核验失真的观测数据，决定先核实细节再表态。","专长":"自然选择号","性格":"沉着坚定","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"核验失真的观测数据的委托是真是假，谁有办法验明？","改命点":"在自然选择号启航前协助章北海作出与原经历不同的选择，追踪「自然选择号」相关的后果。","开场白":"我叫章北海。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"海军锚纹领章","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"三体"},{"名称":"舰桥交班记录纸","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"三体"},{"名称":"恒星际航行值更表","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"三体"},{"名称":"深空舰队续航推演图","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"三体"}]},{"成员ID":"092047b785ea","姓名":"史强","群昵称":"史强","世界":"三体","部":"三体","战力":60,"时间点":"联合作战中心时期","处境":"史强刚听说有人准备核验失真的观测数据，决定先核实细节再表态。","专长":"刑警","性格":"粗犷敏锐","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"核验失真的观测数据的委托是真是假，谁有办法验明？","改命点":"在联合作战中心时期协助史强作出与原经历不同的选择，追踪「刑警」相关的后果。","开场白":"诸位可以叫我史强。我只问一句，若有人请你核验失真的观测数据，你会先做什么？","封口":"散修","红包":[{"名称":"老式打火机","落点":"行囊","品阶":"白","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"三体"},{"名称":"刑警走访小本","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"三体"},{"名称":"烟盒线索拼图","落点":"辅助职业","品阶":"黄","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"三体"},{"名称":"古筝行动运河沙盘","落点":"行囊","品阶":"紫","说明":"史强托群友收下的古筝行动运河沙盘，可作行旅之用或换取当地物资。","出处":"三体"}]},{"成员ID":"dd6830cae387","姓名":"韩朵朵","群昵称":"韩朵朵","世界":"流浪地球","部":"流浪地球","战力":8,"时间点":"木星危机时","处境":"韩朵朵打算把备件送到停机的发动机，正在安排接应的人手。","专长":"地下城学生","性格":"天真勇敢","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起把备件送到停机的发动机。","改命点":"在木星危机时协助韩朵朵作出与原经历不同的选择，追踪「地下城学生」相关的后果。","开场白":"韩朵朵在此。我这边正要把备件送到停机的发动机。谁有类似的经验？","封口":"散修","红包":[{"名称":"地下城蚯蚓干","落点":"行囊","品阶":"白","说明":"韩朵朵带在身边的地下城蚯蚓干，留作两界相识的纪念。","出处":"流浪地球"},{"名称":"课堂地球仪","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"流浪地球"},{"名称":"地表旅行涂鸦图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"流浪地球"},{"名称":"全球救援广播词","落点":"行囊","品阶":"紫","说明":"来自流浪地球的实物，韩朵朵已示范过用法，可在旅途中取用。","出处":"流浪地球"}]},{"成员ID":"4e5d3fb28c92","姓名":"周喆直","群昵称":"周喆直","世界":"流浪地球","部":"流浪地球","战力":8,"时间点":"联合政府代表","处境":"周喆直刚听说有人准备把备件送到停机的发动机，决定先核实细节再表态。","专长":"中方代表","性格":"沉着坚定","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"把备件送到停机的发动机的委托是真是假，谁有办法验明？","改命点":"在联合政府代表协助周喆直作出与原经历不同的选择，追踪「中方代表」相关的后果。","开场白":"我叫周喆直。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"中式搪瓷茶杯","落点":"行囊","品阶":"白","说明":"周喆直带在身边的中式搪瓷茶杯，留作两界相识的纪念。","出处":"流浪地球"},{"名称":"联合政府席签","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"流浪地球"},{"名称":"地球纪年纪念章","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"流浪地球"},{"名称":"移山计划多国协调案","落点":"行囊","品阶":"紫","说明":"周喆直带在身边的移山计划多国协调案，留作两界相识的纪念。","出处":"流浪地球"}]},{"成员ID":"4fe9ebb8501c","姓名":"郝晓晞","群昵称":"郝晓晞","世界":"流浪地球","部":"流浪地球","战力":8,"时间点":"团队外交工作中","处境":"郝晓晞刚听说有人准备把备件送到停机的发动机，决定先核实细节再表态。","专长":"外交官","性格":"冷静干练","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"把备件送到停机的发动机的委托是真是假，谁有办法验明？","改命点":"在团队外交工作中协助郝晓晞作出与原经历不同的选择，追踪「外交官」相关的后果。","开场白":"郝晓晞。先别急着说我是谁。群里有几个人听过「外交官」？","封口":"散修","红包":[{"名称":"会场胸牌夹","落点":"行囊","品阶":"白","说明":"郝晓晞托群友收下的会场胸牌夹，可作行旅之用或换取当地物资。","出处":"流浪地球"},{"名称":"同传速记符号卡","落点":"行囊","品阶":"白","说明":"以自身力量触发铭纹，效力耗尽后只余载体。","出处":"流浪地球"},{"名称":"联合公报译词表","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"流浪地球"},{"名称":"多边磋商发言提纲","落点":"行囊","品阶":"紫","说明":"郝晓晞托群友收下的多边磋商发言提纲，可作行旅之用或换取当地物资。","出处":"流浪地球"}]},{"成员ID":"3602620733ff","姓名":"马兆","群昵称":"马兆","世界":"流浪地球","部":"流浪地球","战力":8,"时间点":"数字生命研究期","处境":"马兆手上有两条互相矛盾的消息，眼下只能确认一件事，需要把备件送到停机的发动机。","专长":"量子计算","性格":"理性严谨","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要把备件送到停机的发动机，最坏的代价由谁承担？","改命点":"在数字生命研究期协助马兆作出与原经历不同的选择，追踪「量子计算」相关的后果。","开场白":"马兆在此。有人托我把备件送到停机的发动机。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"量子实验室白板笔","落点":"行囊","品阶":"白","说明":"马兆托群友收下的量子实验室白板笔，可作行旅之用或换取当地物资。","出处":"流浪地球"},{"名称":"计算机迭代铭牌","落点":"辅助职业","品阶":"白","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"流浪地球"},{"名称":"数字生命边界讲稿","落点":"行囊","品阶":"黄","说明":"马兆托群友收下的数字生命边界讲稿，可作行旅之用或换取当地物资。","出处":"流浪地球"},{"名称":"量子计算误差校验表","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"流浪地球"}]},{"成员ID":"5aa391fec508","姓名":"图恒宇","群昵称":"图恒宇","世界":"流浪地球","部":"流浪地球","战力":8,"时间点":"量子计算实验室","处境":"有人借「数字生命」的名头发布消息，图恒宇正追查源头。","专长":"数字生命","性格":"执着深情","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于把备件送到停机的发动机，第一份消息是谁传出的？","改命点":"在量子计算实验室协助图恒宇作出与原经历不同的选择，追踪「数字生命」相关的后果。","开场白":"我叫图恒宇。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"丫丫的涂鸦明信片","落点":"行囊","品阶":"白","说明":"图恒宇托群友收下的丫丫的涂鸦明信片，可作行旅之用或换取当地物资。","出处":"流浪地球"},{"名称":"电子积木套件","落点":"行囊","品阶":"白","说明":"图恒宇带在身边的电子积木套件，留作两界相识的纪念。","出处":"流浪地球"},{"名称":"数字房间建模样板","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"流浪地球"},{"名称":"数字生命时间倍率演算图","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"流浪地球"}]},{"成员ID":"09030c3025c6","姓名":"韩子昂","群昵称":"韩子昂","世界":"流浪地球","部":"流浪地球","战力":8,"时间点":"运输车司机","处境":"韩子昂手上有两条互相矛盾的消息，眼下只能确认一件事，需要把备件送到停机的发动机。","专长":"运输车司机","性格":"豁达慈爱","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要把备件送到停机的发动机，最坏的代价由谁承担？","改命点":"在运输车司机协助韩子昂作出与原经历不同的选择，追踪「运输车司机」相关的后果。","开场白":"韩子昂在此。有人托我把备件送到停机的发动机。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"老式驾驶手套","落点":"行囊","品阶":"白","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"流浪地球"},{"名称":"地下城运输证套","落点":"行囊","品阶":"白","说明":"来自流浪地球的实物，韩子昂已示范过用法，可在旅途中取用。","出处":"流浪地球"},{"名称":"重载卡车防滑链","落点":"行囊","品阶":"黄","说明":"来自流浪地球的实物，韩子昂已示范过用法，可在旅途中取用。","出处":"流浪地球"},{"名称":"冰原运输车驾驶要领","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"流浪地球"}]},{"成员ID":"4427561ed3f8","姓名":"刘启","群昵称":"刘启","世界":"流浪地球","部":"流浪地球","战力":8,"时间点":"地表出行前","处境":"刘启打算把备件送到停机的发动机，正在安排接应的人手。","专长":"改装机械","性格":"叛逆勇敢","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起把备件送到停机的发动机。","改命点":"在地表出行前协助刘启作出与原经历不同的选择，追踪「改装机械」相关的后果。","开场白":"诸位可以叫我刘启。我只问一句，若有人请你把备件送到停机的发动机，你会先做什么？","封口":"散修","红包":[{"名称":"废旧齿轮吊坠","落点":"行囊","品阶":"白","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"流浪地球"},{"名称":"自制扭力扳手","落点":"行囊","品阶":"白","说明":"刘启带在身边的自制扭力扳手，留作两界相识的纪念。","出处":"流浪地球"},{"名称":"拼装外骨骼关节","落点":"行囊","品阶":"黄","说明":"来自流浪地球的实物，刘启已示范过用法，可在旅途中取用。","出处":"流浪地球"},{"名称":"地表防护服改装图","落点":"辅助职业","品阶":"紫","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"流浪地球"}]},{"成员ID":"1d38b16993e2","姓名":"张鹏","群昵称":"张鹏","世界":"流浪地球","部":"流浪地球","战力":60,"时间点":"月球危机时","处境":"张鹏想用飞行队臂章交换异界见闻。","专长":"飞行教官","性格":"豪爽护短","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「把备件送到停机的发动机」这样的难题。","改命点":"在月球危机时协助张鹏作出与原经历不同的选择，追踪「飞行教官」相关的后果。","开场白":"我叫张鹏。你们那里的规矩听着倒新鲜，我也拿件趣事来换。","封口":"散修","红包":[{"名称":"飞行队臂章","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"流浪地球"},{"名称":"模拟舱训练卡","落点":"行囊","品阶":"白","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"流浪地球"},{"名称":"失重姿态纠偏法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"流浪地球"},{"名称":"月面编队着陆航图","落点":"辅助职业","品阶":"紫","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"流浪地球"}]},{"成员ID":"d6d6c7a96152","姓名":"刘培强","群昵称":"刘培强","世界":"流浪地球","部":"流浪地球","战力":60,"时间点":"领航员空间站任职","处境":"刘培强想用空间站袋装咖啡交换异界见闻。","专长":"空间站航天员","性格":"坚毅顾家","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「把备件送到停机的发动机」这样的难题。","改命点":"在领航员空间站任职协助刘培强作出与原经历不同的选择，追踪「空间站航天员」相关的后果。","开场白":"刘培强在此。先送个见面礼如何？我这里还有空间站袋装咖啡，想换个异界故事。","封口":"散修","红包":[{"名称":"空间站袋装咖啡","落点":"行囊","品阶":"白","说明":"来自流浪地球的实物，刘培强已示范过用法，可在旅途中取用。","出处":"流浪地球"},{"名称":"木星观测相片","落点":"辅助职业","品阶":"白","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"流浪地球"},{"名称":"舱外安全绳扣","落点":"行囊","品阶":"黄","说明":"刘培强带在身边的舱外安全绳扣，留作两界相识的纪念。","出处":"流浪地球"},{"名称":"领航员手动对接教程","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"流浪地球"}]},{"成员ID":"0beeddfc6f5e","姓名":"王磊","群昵称":"王磊","世界":"流浪地球","部":"流浪地球","战力":60,"时间点":"救援队执行任务中","处境":"王磊收到了没有署名的旧信，信里提到了「救援队长」。","专长":"救援队长","性格":"果敢尽责","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去把备件送到停机的发动机的信，为何带着旧识的记号？","改命点":"在救援队执行任务中协助王磊作出与原经历不同的选择，追踪「救援队长」相关的后果。","开场白":"王磊。这封信提到了「救援队长」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"救援队保温毯","落点":"行囊","品阶":"白","说明":"王磊带在身边的救援队保温毯，留作两界相识的纪念。","出处":"流浪地球"},{"名称":"冰面救援钉","落点":"行囊","品阶":"白","说明":"王磊托群友收下的冰面救援钉，可作行旅之用或换取当地物资。","出处":"流浪地球"},{"名称":"火石减震背架","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"流浪地球"},{"名称":"废墟接力转运方案","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"流浪地球"}]},{"成员ID":"666a5fbb2586","姓名":"纳威","群昵称":"纳威","世界":"哈利波特","部":"哈利波特","战力":300,"时间点":"草药课进阶后","处境":"有人借「草药学」的名头发布消息，纳威正追查源头。","专长":"草药学","性格":"腼腆坚韧","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于查明魔咒失灵的原因，第一份消息是谁传出的？","改命点":"在草药课进阶后协助纳威作出与原经历不同的选择，追踪「草药学」相关的后果。","开场白":"我叫纳威。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"龙粪堆肥","落点":"行囊","品阶":"白","说明":"来自哈利波特的实物，纳威已示范过用法，可在旅途中取用。","出处":"哈利波特"},{"名称":"曼德拉草隔音耳罩","落点":"行囊","品阶":"黄","说明":"纳威托群友收下的曼德拉草隔音耳罩，可作行旅之用或换取当地物资。","出处":"哈利波特"},{"名称":"米布米宝修剪钳","落点":"行囊","品阶":"黄","说明":"来自哈利波特的实物，纳威已示范过用法，可在旅途中取用。","出处":"哈利波特"},{"名称":"魔鬼网分株培育法","落点":"辅助职业","品阶":"紫","说明":"按生长阶段调整照料方法，先观察反应再建立稳定的联系。","出处":"哈利波特"}]},{"成员ID":"f9de1b16f217","姓名":"罗恩","群昵称":"罗恩","世界":"哈利波特","部":"哈利波特","战力":300,"时间点":"魁地奇训练期","处境":"罗恩打算查明魔咒失灵的原因，正在安排接应的人手。","专长":"巫师棋","性格":"幽默仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查明魔咒失灵的原因。","改命点":"在魁地奇训练期协助罗恩作出与原经历不同的选择，追踪「巫师棋」相关的后果。","开场白":"罗恩在此。我这边正要查明魔咒失灵的原因。谁有类似的经验？","封口":"散修","红包":[{"名称":"巧克力蛙","落点":"行囊","品阶":"白","说明":"来自哈利波特的实物，罗恩已示范过用法，可在旅途中取用。","出处":"哈利波特"},{"名称":"鬼飞球练习手套","落点":"行囊","品阶":"黄","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"哈利波特"},{"名称":"巫师棋残局谱","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"哈利波特"},{"名称":"魁地奇三环守门法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"哈利波特"}]},{"成员ID":"2d5560df2565","姓名":"卢娜","群昵称":"卢娜","世界":"哈利波特","部":"哈利波特","战力":300,"时间点":"邓布利多军时期","处境":"卢娜打算查明魔咒失灵的原因，正在安排接应的人手。","专长":"拉文克劳","性格":"空灵坦率","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查明魔咒失灵的原因。","改命点":"在邓布利多军时期协助卢娜作出与原经历不同的选择，追踪「拉文克劳」相关的后果。","开场白":"卢娜在此。我这边正要查明魔咒失灵的原因。谁有类似的经验？","封口":"散修","红包":[{"名称":"萝卜耳坠","落点":"行囊","品阶":"白","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"哈利波特"},{"名称":"黄油啤酒瓶塞项链","落点":"行囊","品阶":"黄","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"哈利波特"},{"名称":"唱唱反调增刊","落点":"行囊","品阶":"黄","说明":"载有当地近况和民间传言，可对照群友的亲身经历，判断哪些消息值得追查。","出处":"哈利波特"},{"名称":"夜骐野外观察图鉴","落点":"行囊","品阶":"紫","说明":"带进魂兽森林时可作辨识参考，逐项比对外形、环境和活动痕迹。","出处":"哈利波特"}]},{"成员ID":"b2e8b00e8618","姓名":"德拉科","群昵称":"德拉科","世界":"哈利波特","部":"哈利波特","战力":300,"时间点":"斯莱特林在读","处境":"德拉科刚听说有人准备查明魔咒失灵的原因，决定先核实细节再表态。","专长":"斯莱特林","性格":"骄傲敏感","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查明魔咒失灵的原因的委托是真是假，谁有办法验明？","改命点":"在斯莱特林在读协助德拉科作出与原经历不同的选择，追踪「斯莱特林」相关的后果。","开场白":"诸位可以叫我德拉科。我只问一句，若有人请你查明魔咒失灵的原因，你会先做什么？","封口":"散修","红包":[{"名称":"银绿领带","落点":"行囊","品阶":"白","说明":"来自哈利波特的实物，德拉科已示范过用法，可在旅途中取用。","出处":"哈利波特"},{"名称":"飞天扫帚护理蜡","落点":"行囊","品阶":"黄","说明":"来自哈利波特的实物，德拉科已示范过用法，可在旅途中取用。","出处":"哈利波特"},{"名称":"找球手俯冲假动作","落点":"行囊","品阶":"黄","说明":"德拉科托群友收下的找球手俯冲假动作，可作行旅之用或换取当地物资。","出处":"哈利波特"},{"名称":"乌龙出洞咒练习卡","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"哈利波特"}]},{"成员ID":"b8a8648e7cd3","姓名":"赫敏","群昵称":"赫敏","世界":"哈利波特","部":"哈利波特","战力":300,"时间点":"三年级期末","处境":"赫敏手上有两条互相矛盾的消息，眼下只能确认一件事，需要查明魔咒失灵的原因。","专长":"时间转换器","性格":"好学严谨","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要查明魔咒失灵的原因，最坏的代价由谁承担？","改命点":"在三年级期末协助赫敏作出与原经历不同的选择，追踪「时间转换器」相关的后果。","开场白":"赫敏在此。有人托我查明魔咒失灵的原因。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"双色课程表","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"哈利波特"},{"名称":"咒语纠音卡","落点":"行囊","品阶":"黄","说明":"赫敏托群友收下的咒语纠音卡，可作行旅之用或换取当地物资。","出处":"哈利波特"},{"名称":"古代魔文对照表","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"哈利波特"},{"名称":"时间转换器排课法","落点":"辅助职业","品阶":"红","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"哈利波特"}]},{"成员ID":"a22fe5fc6627","姓名":"哈利·波特","群昵称":"哈利·波特","世界":"哈利波特","部":"哈利波特","战力":300,"时间点":"守护神成形后","处境":"哈利·波特打算查明魔咒失灵的原因，正在安排接应的人手。","专长":"牡鹿守护神","性格":"勇敢重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起查明魔咒失灵的原因。","改命点":"在守护神成形后协助哈利·波特作出与原经历不同的选择，追踪「牡鹿守护神」相关的后果。","开场白":"哈利·波特在此。我这边正要查明魔咒失灵的原因。谁有类似的经验？","封口":"散修","红包":[{"名称":"蜂蜜公爵糖果","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"哈利波特"},{"名称":"飞贼追踪练习球","落点":"辅助职业","品阶":"黄","说明":"对照留下的痕迹拆分线索，区分亲眼所见与尚待验证的猜想。","出处":"哈利波特"},{"名称":"摄魂怪防御训练法","落点":"功法","品阶":"紫","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"哈利波特"},{"名称":"牡鹿守护神施咒要领","落点":"行囊","品阶":"红","说明":"哈利·波特带在身边的牡鹿守护神施咒要领，留作两界相识的纪念。","出处":"哈利波特"}]},{"成员ID":"1a6b2235b2af","姓名":"米勒娃·麦格","群昵称":"米勒娃·麦格","世界":"哈利波特","部":"哈利波特","战力":3200,"时间点":"变形课教授","处境":"有人借「变形术」的名头发布消息，米勒娃·麦格正追查源头。","专长":"变形术","性格":"严厉护短","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于查明魔咒失灵的原因，第一份消息是谁传出的？","改命点":"在变形课教授协助米勒娃·麦格作出与原经历不同的选择，追踪「变形术」相关的后果。","开场白":"我叫米勒娃·麦格。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"格子呢书签","落点":"行囊","品阶":"白","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"哈利波特"},{"名称":"火柴变针教具","落点":"行囊","品阶":"黄","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"哈利波特"},{"名称":"茶杯变鼠示范图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"哈利波特"},{"名称":"阿尼马格斯变形理论","落点":"天赋能力","品阶":"红","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"哈利波特"}]},{"成员ID":"3e5498d68a43","姓名":"斯内普","群昵称":"斯内普","世界":"哈利波特","部":"哈利波特","战力":3200,"时间点":"魔药课教授","处境":"斯内普手上有两条互相矛盾的消息，眼下只能确认一件事，需要查明魔咒失灵的原因。","专长":"魔药学","性格":"隐忍专情","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要查明魔咒失灵的原因，最坏的代价由谁承担？","改命点":"在魔药课教授协助斯内普作出与原经历不同的选择，追踪「魔药学」相关的后果。","开场白":"斯内普在此。有人托我查明魔咒失灵的原因。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"魔药玻璃滴管","落点":"行囊","品阶":"白","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"哈利波特"},{"名称":"银质短刀","落点":"行囊","品阶":"黄","说明":"来自哈利波特的实物，斯内普已示范过用法，可在旅途中取用。","出处":"哈利波特"},{"名称":"雏菊根细切法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"哈利波特"},{"名称":"活地狱汤剂改良配方","落点":"辅助职业","品阶":"红","说明":"按记录的药性辨别可替代的本地材料，先小量试配，核对火候与成色。","出处":"哈利波特"}]},{"成员ID":"c653042418e9","姓名":"伏地魔","群昵称":"伏地魔","世界":"哈利波特","部":"哈利波特","战力":32000,"时间点":"重返魔法界","处境":"伏地魔刚听说有人准备查明魔咒失灵的原因，决定先核实细节再表态。","专长":"魂器","性格":"冷酷惧死","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查明魔咒失灵的原因的委托是真是假，谁有办法验明？","改命点":"在重返魔法界协助伏地魔作出与原经历不同的选择，追踪「魂器」相关的后果。","开场白":"伏地魔。先别急着说我是谁。群里有几个人听过「魂器」？","封口":"散修","红包":[{"名称":"紫杉木料","落点":"行囊","品阶":"黄","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"哈利波特"},{"名称":"蛇佬腔召蛇口令","落点":"辅助职业","品阶":"紫","说明":"收有几组相似记号的区别，解读同源消息时可交叉比对。","出处":"哈利波特"},{"名称":"黑魔标记印模","落点":"行囊","品阶":"紫","说明":"伏地魔带在身边的黑魔标记印模，留作两界相识的纪念。","出处":"哈利波特"},{"名称":"无杖飞行术","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"哈利波特"}]},{"成员ID":"1ba3e7d35d6a","姓名":"邓布利多","群昵称":"邓布利多","世界":"哈利波特","部":"哈利波特","战力":32000,"时间点":"霍格沃茨校长","处境":"邓布利多刚听说有人准备查明魔咒失灵的原因，决定先核实细节再表态。","专长":"老魔杖","性格":"睿智深沉","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"查明魔咒失灵的原因的委托是真是假，谁有办法验明？","改命点":"在霍格沃茨校长协助邓布利多作出与原经历不同的选择，追踪「老魔杖」相关的后果。","开场白":"我叫邓布利多。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"柠檬雪宝","落点":"行囊","品阶":"黄","说明":"来自哈利波特的实物，邓布利多已示范过用法，可在旅途中取用。","出处":"哈利波特"},{"名称":"凤凰栖架模型","落点":"行囊","品阶":"紫","说明":"邓布利多带在身边的凤凰栖架模型，留作两界相识的纪念。","出处":"哈利波特"},{"名称":"熄灯器构造草图","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"哈利波特"},{"名称":"冥想盆记忆提取术","落点":"精神力","品阶":"红","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"哈利波特"}]},{"成员ID":"8289e2dc4b5b","姓名":"弗罗多","群昵称":"弗罗多","世界":"魔戒","部":"魔戒","战力":8,"时间点":"离开夏尔后","处境":"弗罗多想用夏尔蘑菇干交换异界见闻。","专长":"持戒人","性格":"善良坚韧","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「带领受困者穿过山口」这样的难题。","改命点":"在离开夏尔后协助弗罗多作出与原经历不同的选择，追踪「持戒人」相关的后果。","开场白":"诸位可以叫我弗罗多。我只问一句，若有人请你带领受困者穿过山口，你会先做什么？","封口":"散修","红包":[{"名称":"夏尔蘑菇干","落点":"行囊","品阶":"白","说明":"弗罗多托群友收下的夏尔蘑菇干，可作行旅之用或换取当地物资。","出处":"魔戒"},{"名称":"旅行烟斗套","落点":"行囊","品阶":"白","说明":"弗罗多托群友收下的旅行烟斗套，可作行旅之用或换取当地物资。","出处":"魔戒"},{"名称":"雄鹿地渡口地图","落点":"行囊","品阶":"黄","说明":"按图中标记练习辨认地形、规划补给和撤离路线，实地通行仍要核对当地道路。","出处":"魔戒"},{"名称":"精灵语问候歌","落点":"行囊","品阶":"紫","说明":"弗罗多带在身边的精灵语问候歌，留作两界相识的纪念。","出处":"魔戒"}]},{"成员ID":"edc572660bef","姓名":"咕噜","群昵称":"咕噜","世界":"魔戒","部":"魔戒","战力":60,"时间点":"迷雾山脉徘徊","处境":"咕噜收到了没有署名的旧信，信里提到了「迷雾山脉」。","专长":"迷雾山脉","性格":"狡猾偏执","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去带领受困者穿过山口的信，为何带着旧识的记号？","改命点":"在迷雾山脉徘徊协助咕噜作出与原经历不同的选择，追踪「迷雾山脉」相关的后果。","开场白":"咕噜。这封信提到了「迷雾山脉」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"湖底石子","落点":"行囊","品阶":"白","说明":"能留作鉴材比对，也可试作合适器物的辅料，用后耗尽。","出处":"魔戒"},{"名称":"地下湖鱼干","落点":"行囊","品阶":"白","说明":"咕噜托群友收下的地下湖鱼干，可作行旅之用或换取当地物资。","出处":"魔戒"},{"名称":"暗河无声划桨法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"魔戒"},{"名称":"迷雾山脉猜谜集","落点":"行囊","品阶":"紫","说明":"来自魔戒的实物，咕噜已示范过用法，可在旅途中取用。","出处":"魔戒"}]},{"成员ID":"d27b0fe57684","姓名":"山姆","群昵称":"山姆","世界":"魔戒","部":"魔戒","战力":8,"时间点":"护戒出发前","处境":"山姆打算带领受困者穿过山口，正在安排接应的人手。","专长":"园丁","性格":"忠诚朴实","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起带领受困者穿过山口。","改命点":"在护戒出发前协助山姆作出与原经历不同的选择，追踪「园丁」相关的后果。","开场白":"我叫山姆。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"袋底洞土豆","落点":"行囊","品阶":"白","说明":"山姆托群友收下的袋底洞土豆，可作行旅之用或换取当地物资。","出处":"魔戒"},{"名称":"万寿菊花籽","落点":"行囊","品阶":"白","说明":"山姆托群友收下的万寿菊花籽，可作行旅之用或换取当地物资。","出处":"魔戒"},{"名称":"园丁剪枝刀","落点":"行囊","品阶":"黄","说明":"山姆托群友收下的园丁剪枝刀，可作行旅之用或换取当地物资。","出处":"魔戒"},{"名称":"霍比屯菜圃轮种法","落点":"辅助职业","品阶":"紫","说明":"按季节调整根菜、豆类与叶菜的次序，缓解同一块地反复种植的损耗。","出处":"魔戒"}]},{"成员ID":"a154fd0ec352","姓名":"伊奥温","群昵称":"伊奥温","世界":"魔戒","部":"魔戒","战力":60,"时间点":"洛汗出征前","处境":"伊奥温手上有两条互相矛盾的消息，眼下只能确认一件事，需要带领受困者穿过山口。","专长":"洛汗盾女","性格":"勇敢倔强","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要带领受困者穿过山口，最坏的代价由谁承担？","改命点":"在洛汗出征前协助伊奥温作出与原经历不同的选择，追踪「洛汗盾女」相关的后果。","开场白":"伊奥温在此。有人托我带领受困者穿过山口。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"洛汗马鬃结","落点":"行囊","品阶":"白","说明":"伊奥温托群友收下的洛汗马鬃结，可作行旅之用或换取当地物资。","出处":"魔戒"},{"名称":"女骑手护臂","落点":"行囊","品阶":"白","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"魔戒"},{"名称":"盾女束甲法","落点":"功法","品阶":"黄","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"魔戒"},{"名称":"骑盾并进剑术","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"魔戒"}]},{"成员ID":"dc0a6c26639a","姓名":"博罗米尔","群昵称":"博罗米尔","世界":"魔戒","部":"魔戒","战力":300,"时间点":"参加会议后","处境":"博罗米尔打算带领受困者穿过山口，正在安排接应的人手。","专长":"刚铎号角","性格":"骄傲勇武","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起带领受困者穿过山口。","改命点":"在参加会议后协助博罗米尔作出与原经历不同的选择，追踪「刚铎号角」相关的后果。","开场白":"博罗米尔在此。我这边正要带领受困者穿过山口。谁有类似的经验？","封口":"散修","红包":[{"名称":"刚铎行军面包","落点":"行囊","品阶":"白","说明":"博罗米尔带在身边的刚铎行军面包，留作两界相识的纪念。","出处":"魔戒"},{"名称":"白树纹盾带","落点":"行囊","品阶":"白","说明":"博罗米尔托群友收下的白树纹盾带，可作行旅之用或换取当地物资。","出处":"魔戒"},{"名称":"号角求援信号谱","落点":"辅助职业","品阶":"黄","说明":"可在小队分散行动前约定联络暗号，遇险时通知同伴接应。","出处":"魔戒"},{"名称":"奥斯吉力亚斯守桥阵法","落点":"功法","品阶":"紫","说明":"对照演示校准发力与收势，熟练后可在实战中衔接变招。","出处":"魔戒"}]},{"成员ID":"a4f7f287ba65","姓名":"金雳","群昵称":"金雳","世界":"魔戒","部":"魔戒","战力":300,"时间点":"护戒小队组建","处境":"金雳想用孤山麦芽酒交换异界见闻。","专长":"矮人战斧","性格":"豪爽固执","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「带领受困者穿过山口」这样的难题。","改命点":"在护戒小队组建协助金雳作出与原经历不同的选择，追踪「矮人战斧」相关的后果。","开场白":"我叫金雳。你们那里的规矩听着倒新鲜，我也拿件趣事来换。","封口":"散修","红包":[{"名称":"孤山麦芽酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"魔戒"},{"名称":"矮人磨斧石","落点":"行囊","品阶":"黄","说明":"金雳托群友收下的矮人磨斧石，可作行旅之用或换取当地物资。","出处":"魔戒"},{"名称":"石脉听音锤","落点":"行囊","品阶":"黄","说明":"金雳托群友收下的石脉听音锤，可作行旅之用或换取当地物资。","出处":"魔戒"},{"名称":"双刃战斧贴身斩","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"魔戒"}]},{"成员ID":"e3336a052caf","姓名":"莱戈拉斯","群昵称":"莱戈拉斯","世界":"魔戒","部":"魔戒","战力":300,"时间点":"林地王国出行","处境":"莱戈拉斯刚听说有人准备带领受困者穿过山口，决定先核实细节再表态。","专长":"精灵长弓","性格":"敏锐沉静","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"带领受困者穿过山口的委托是真是假，谁有办法验明？","改命点":"在林地王国出行协助莱戈拉斯作出与原经历不同的选择，追踪「精灵长弓」相关的后果。","开场白":"莱戈拉斯。先别急着说我是谁。群里有几个人听过「精灵长弓」？","封口":"散修","红包":[{"名称":"绿林山莓","落点":"行囊","品阶":"白","说明":"来自魔戒的实物，莱戈拉斯已示范过用法，可在旅途中取用。","出处":"魔戒"},{"名称":"榉木练习箭","落点":"行囊","品阶":"黄","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"魔戒"},{"名称":"林间轻步法","落点":"功法","品阶":"黄","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"魔戒"},{"名称":"林地精灵连珠射术","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"魔戒"}]},{"成员ID":"934c22d6e743","姓名":"阿拉贡","群昵称":"阿拉贡","世界":"魔戒","部":"魔戒","战力":300,"时间点":"圣剑重铸后","处境":"阿拉贡收到了没有署名的旧信，信里提到了「安都瑞尔」。","专长":"安都瑞尔","性格":"谦逊坚毅","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去带领受困者穿过山口的信，为何带着旧识的记号？","改命点":"在圣剑重铸后协助阿拉贡作出与原经历不同的选择，追踪「安都瑞尔」相关的后果。","开场白":"诸位可以叫我阿拉贡。我只问一句，若有人请你带领受困者穿过山口，你会先做什么？","封口":"散修","红包":[{"名称":"北方游侠干粮","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"魔戒"},{"名称":"阿塞拉斯草药","落点":"行囊","品阶":"黄","说明":"附用量与禁忌，按伤势和体质取用，消耗后不再补充。","出处":"魔戒"},{"名称":"游侠循迹辨时法","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"魔戒"},{"名称":"安都瑞尔长剑招式","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"魔戒"}]},{"成员ID":"a3adc929996e","姓名":"甘道夫","群昵称":"甘道夫","世界":"魔戒","部":"魔戒","战力":400000,"时间点":"白袍归来","处境":"甘道夫刚听说有人准备带领受困者穿过山口，决定先核实细节再表态。","专长":"白袍巫师","性格":"睿智仁厚","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"带领受困者穿过山口的委托是真是假，谁有办法验明？","改命点":"在白袍归来协助甘道夫作出与原经历不同的选择，追踪「白袍巫师」相关的后果。","开场白":"我叫甘道夫。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"夏尔烟花纸筒","落点":"行囊","品阶":"黄","说明":"甘道夫带在身边的夏尔烟花纸筒，留作两界相识的纪念。","出处":"魔戒"},{"名称":"白袍银扣","落点":"行囊","品阶":"紫","说明":"来自魔戒的实物，甘道夫已示范过用法，可在旅途中取用。","出处":"魔戒"},{"名称":"密语门古文释读法","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"魔戒"},{"名称":"白光驱散暗影术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"魔戒"}]},{"成员ID":"6bfb7ec8c1f0","姓名":"索伦","群昵称":"索伦","世界":"魔戒","部":"魔戒","战力":5000000,"时间点":"巴拉多集结时","处境":"索伦手上有两条互相矛盾的消息，眼下只能确认一件事，需要带领受困者穿过山口。","专长":"至尊魔戒","性格":"残酷多疑","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要带领受困者穿过山口，最坏的代价由谁承担？","改命点":"在巴拉多集结时协助索伦作出与原经历不同的选择，追踪「至尊魔戒」相关的后果。","开场白":"索伦在此。有人托我带领受困者穿过山口。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"魔多黑铁锭","落点":"行囊","品阶":"黄","说明":"取少量熔铸试片，比较受热后的韧性与导魂效果，供铁匠挑选锻造材料。","出处":"魔戒"},{"名称":"黑语铭文范字","落点":"行囊","品阶":"紫","说明":"索伦带在身边的黑语铭文范字，留作两界相识的纪念。","出处":"魔戒"},{"名称":"巴拉多瞭望塔图","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"魔戒"},{"名称":"力量之戒铭刻术","落点":"辅助职业","品阶":"金","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"魔戒"}]},{"成员ID":"1258b8222919","姓名":"珊莎","群昵称":"珊莎","世界":"冰与火之歌","部":"冰与火之歌","战力":8,"时间点":"临冬城少女","处境":"珊莎手上有两条互相矛盾的消息，眼下只能确认一件事，需要赶在长夜前送抵龙晶。","专长":"临冬城长女","性格":"温雅隐忍","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要赶在长夜前送抵龙晶，最坏的代价由谁承担？","改命点":"在临冬城少女协助珊莎作出与原经历不同的选择，追踪「临冬城长女」相关的后果。","开场白":"珊莎在此。有人托我赶在长夜前送抵龙晶。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"柠檬蛋糕","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"冰与火之歌"},{"名称":"冰原狼刺绣帕","落点":"辅助职业","品阶":"白","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"冰与火之歌"},{"名称":"宫廷裙装裁样","落点":"行囊","品阶":"黄","说明":"珊莎带在身边的宫廷裙装裁样，留作两界相识的纪念。","出处":"冰与火之歌"},{"名称":"骑士歌谣抄本","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"冰与火之歌"}]},{"成员ID":"bfb1af5b66c8","姓名":"瑟曦","群昵称":"瑟曦","世界":"冰与火之歌","部":"冰与火之歌","战力":8,"时间点":"君临掌权","处境":"瑟曦手上有两条互相矛盾的消息，眼下只能确认一件事，需要赶在长夜前送抵龙晶。","专长":"王后","性格":"多疑骄傲","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要赶在长夜前送抵龙晶，最坏的代价由谁承担？","改命点":"在君临掌权协助瑟曦作出与原经历不同的选择，追踪「王后」相关的后果。","开场白":"我叫瑟曦。先别急着答应。事情要是出了岔子，谁来接应？","封口":"散修","红包":[{"名称":"河湾地红酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"冰与火之歌"},{"名称":"金狮发梳","落点":"行囊","品阶":"白","说明":"来自冰与火之歌的实物，瑟曦已示范过用法，可在旅途中取用。","出处":"冰与火之歌"},{"名称":"王后觐见名帖","落点":"行囊","品阶":"黄","说明":"瑟曦带在身边的王后觐见名帖，留作两界相识的纪念。","出处":"冰与火之歌"},{"名称":"宫廷席次安排法","落点":"辅助职业","品阶":"紫","说明":"依爵位、血缘与交情调换席次，避免让世仇挨坐或怠慢客人。","出处":"冰与火之歌"}]},{"成员ID":"31b1904b8ca0","姓名":"提利昂","群昵称":"提利昂","世界":"冰与火之歌","部":"冰与火之歌","战力":8,"时间点":"任职首相后","处境":"提利昂刚听说有人准备赶在长夜前送抵龙晶，决定先核实细节再表态。","专长":"小恶魔","性格":"机敏毒舌","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"赶在长夜前送抵龙晶的委托是真是假，谁有办法验明？","改命点":"在任职首相后协助提利昂作出与原经历不同的选择，追踪「小恶魔」相关的后果。","开场白":"提利昂。先别急着说我是谁。群里有几个人听过「小恶魔」？","封口":"散修","红包":[{"名称":"夏日之海葡萄酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"冰与火之歌"},{"名称":"小型折叠读书架","落点":"行囊","品阶":"白","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"冰与火之歌"},{"名称":"残障骑手鞍具图","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"冰与火之歌"},{"名称":"黑水河拦船锁链模型","落点":"行囊","品阶":"紫","说明":"提利昂带在身边的黑水河拦船锁链模型，留作两界相识的纪念。","出处":"冰与火之歌"}]},{"成员ID":"bc33127847ec","姓名":"艾莉亚","群昵称":"艾莉亚","世界":"冰与火之歌","部":"冰与火之歌","战力":60,"时间点":"无面者训练后","处境":"艾莉亚收到了没有署名的旧信，信里提到了「缝衣针」。","专长":"缝衣针","性格":"倔强果敢","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去赶在长夜前送抵龙晶的信，为何带着旧识的记号？","改命点":"在无面者训练后协助艾莉亚作出与原经历不同的选择，追踪「缝衣针」相关的后果。","开场白":"艾莉亚。这封信提到了「缝衣针」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"布拉佛斯生蚝","落点":"行囊","品阶":"白","说明":"艾莉亚带在身边的布拉佛斯生蚝，留作两界相识的纪念。","出处":"冰与火之歌"},{"名称":"练剑木针","落点":"行囊","品阶":"白","说明":"来自冰与火之歌的实物，艾莉亚已示范过用法，可在旅途中取用。","出处":"冰与火之歌"},{"名称":"盲眼听棍法","落点":"功法","品阶":"黄","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"冰与火之歌"},{"名称":"无面者改容术","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"冰与火之歌"}]},{"成员ID":"e1979a7087ec","姓名":"琼恩·雪诺","群昵称":"琼恩·雪诺","世界":"冰与火之歌","部":"冰与火之歌","战力":60,"时间点":"黑城堡任职","处境":"有人借「长爪」的名头发布消息，琼恩·雪诺正追查源头。","专长":"长爪","性格":"正直坚忍","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于赶在长夜前送抵龙晶，第一份消息是谁传出的？","改命点":"在黑城堡任职协助琼恩·雪诺作出与原经历不同的选择，追踪「长爪」相关的后果。","开场白":"诸位可以叫我琼恩·雪诺。我只问一句，若有人请你赶在长夜前送抵龙晶，你会先做什么？","封口":"散修","红包":[{"名称":"黑城堡麦酒","落点":"行囊","品阶":"白","说明":"扎营时可温饮驱寒或用来腌制兽肉，巡夜和战斗前宜收好。","出处":"冰与火之歌"},{"名称":"黑羊毛手套","落点":"行囊","品阶":"白","说明":"练习近身格挡时能减轻擦伤，遭受重击后要检查受力处是否破损。","出处":"冰与火之歌"},{"名称":"白灵追踪哨","落点":"行囊","品阶":"黄","说明":"琼恩·雪诺托群友收下的白灵追踪哨，可作行旅之用或换取当地物资。","出处":"冰与火之歌"},{"名称":"守夜人长剑格挡术","落点":"功法","品阶":"紫","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"冰与火之歌"}]},{"成员ID":"ad50e21a5d79","姓名":"布蕾妮","群昵称":"布蕾妮","世界":"冰与火之歌","部":"冰与火之歌","战力":60,"时间点":"立誓护送时","处境":"布蕾妮打算赶在长夜前送抵龙晶，正在安排接应的人手。","专长":"誓言守护者","性格":"忠诚耿直","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起赶在长夜前送抵龙晶。","改命点":"在立誓护送时协助布蕾妮作出与原经历不同的选择，追踪「誓言守护者」相关的后果。","开场白":"布蕾妮在此。我这边正要赶在长夜前送抵龙晶。谁有类似的经验？","封口":"散修","红包":[{"名称":"塔斯岛蓝石","落点":"行囊","品阶":"白","说明":"布蕾妮托群友收下的塔斯岛蓝石，可作行旅之用或换取当地物资。","出处":"冰与火之歌"},{"名称":"誓约绳结","落点":"行囊","品阶":"白","说明":"来自冰与火之歌的实物，布蕾妮已示范过用法，可在旅途中取用。","出处":"冰与火之歌"},{"名称":"骑士锁甲补环钳","落点":"行囊","品阶":"黄","说明":"来自冰与火之歌的实物，布蕾妮已示范过用法，可在旅途中取用。","出处":"冰与火之歌"},{"名称":"单人护送盾剑术","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"冰与火之歌"}]},{"成员ID":"f0dc08c74629","姓名":"桑铎·克里冈","群昵称":"桑铎·克里冈","世界":"冰与火之歌","部":"冰与火之歌","战力":60,"时间点":"御林铁卫时期","处境":"桑铎·克里冈打算赶在长夜前送抵龙晶，正在安排接应的人手。","专长":"猎狗","性格":"粗暴心软","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起赶在长夜前送抵龙晶。","改命点":"在御林铁卫时期协助桑铎·克里冈作出与原经历不同的选择，追踪「猎狗」相关的后果。","开场白":"桑铎·克里冈在此。我这边正要赶在长夜前送抵龙晶。谁有类似的经验？","封口":"散修","红包":[{"名称":"君临烤鸡","落点":"行囊","品阶":"白","说明":"来自冰与火之歌的实物，桑铎·克里冈已示范过用法，可在旅途中取用。","出处":"冰与火之歌"},{"名称":"犬纹皮护颈","落点":"行囊","品阶":"白","说明":"桑铎·克里冈托群友收下的犬纹皮护颈，可作行旅之用或换取当地物资。","出处":"冰与火之歌"},{"名称":"重盔视野训练架","落点":"行囊","品阶":"黄","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"冰与火之歌"},{"名称":"铁卫贴身护主剑术","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"冰与火之歌"}]},{"成员ID":"5e161dbed627","姓名":"詹姆·兰尼斯特","群昵称":"詹姆·兰尼斯特","世界":"冰与火之歌","部":"冰与火之歌","战力":300,"时间点":"断手前","处境":"詹姆·兰尼斯特刚听说有人准备赶在长夜前送抵龙晶，决定先核实细节再表态。","专长":"弑君者","性格":"自负重诺","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"赶在长夜前送抵龙晶的委托是真是假，谁有办法验明？","改命点":"在断手前协助詹姆·兰尼斯特作出与原经历不同的选择，追踪「弑君者」相关的后果。","开场白":"我叫詹姆·兰尼斯特。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"白袍金扣","落点":"行囊","品阶":"白","说明":"来自冰与火之歌的实物，詹姆·兰尼斯特已示范过用法，可在旅途中取用。","出处":"冰与火之歌"},{"名称":"金狮护手练习剑","落点":"行囊","品阶":"黄","说明":"来自冰与火之歌的实物，詹姆·兰尼斯特已示范过用法，可在旅途中取用。","出处":"冰与火之歌"},{"名称":"御林铁卫步战谱","落点":"行囊","品阶":"黄","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"冰与火之歌"},{"名称":"右手快剑反击术","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"冰与火之歌"}]},{"成员ID":"d804afa532a0","姓名":"格雷果·克里冈","群昵称":"格雷果·克里冈","世界":"冰与火之歌","部":"冰与火之歌","战力":300,"时间点":"比武大会时","处境":"格雷果·克里冈想用西境咸牛肉交换异界见闻。","专长":"魔山","性格":"残忍暴虐","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「赶在长夜前送抵龙晶」这样的难题。","改命点":"在比武大会时协助格雷果·克里冈作出与原经历不同的选择，追踪「魔山」相关的后果。","开场白":"格雷果·克里冈在此。先送个见面礼如何？我这里还有西境咸牛肉，想换个异界故事。","封口":"散修","红包":[{"名称":"西境咸牛肉","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"冰与火之歌"},{"名称":"重型马铠扣","落点":"行囊","品阶":"黄","说明":"格雷果·克里冈托群友收下的重型马铠扣，可作行旅之用或换取当地物资。","出处":"冰与火之歌"},{"名称":"比武长枪平衡架","落点":"行囊","品阶":"黄","说明":"来自冰与火之歌的实物，格雷果·克里冈已示范过用法，可在旅途中取用。","出处":"冰与火之歌"},{"名称":"单臂巨剑劈斩法","落点":"功法","品阶":"紫","说明":"以器武魂演练招式，先校正刃尖走向，再尝试把魂力注入受力最集中的一段。","出处":"冰与火之歌"}]},{"成员ID":"d91deaa39048","姓名":"丹妮莉丝","群昵称":"丹妮莉丝","世界":"冰与火之歌","部":"冰与火之歌","战力":60,"时间点":"孵化幼龙后","处境":"丹妮莉丝收到了没有署名的旧信，信里提到了「龙之母」。","专长":"龙之母","性格":"坚韧果决","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去赶在长夜前送抵龙晶的信，为何带着旧识的记号？","改命点":"在孵化幼龙后协助丹妮莉丝作出与原经历不同的选择，追踪「龙之母」相关的后果。","开场白":"丹妮莉丝。这封信提到了「龙之母」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"多斯拉克马奶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"冰与火之歌"},{"名称":"银马编鬃彩绳","落点":"行囊","品阶":"黄","说明":"丹妮莉丝带在身边的银马编鬃彩绳，留作两界相识的纪念。","出处":"冰与火之歌"},{"名称":"幼龙喂食夹","落点":"行囊","品阶":"黄","说明":"丹妮莉丝托群友收下的幼龙喂食夹，可作行旅之用或换取当地物资。","出处":"冰与火之歌"},{"名称":"瓦雷利亚语驯龙口令","落点":"辅助职业","品阶":"紫","说明":"按生长阶段调整照料方法，先观察反应再建立稳定的联系。","出处":"冰与火之歌"}]},{"成员ID":"40d5207b65cd","姓名":"帕德梅","群昵称":"帕德梅","世界":"星球大战","部":"星球大战","战力":8,"时间点":"纳布议员时期","处境":"有人借「纳布议员」的名头发布消息，帕德梅正追查源头。","专长":"纳布议员","性格":"勇敢坚定","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于带领运输舰避开封锁，第一份消息是谁传出的？","改命点":"在纳布议员时期协助帕德梅作出与原经历不同的选择，追踪「纳布议员」相关的后果。","开场白":"我叫帕德梅。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"纳布湖区干花","落点":"行囊","品阶":"白","说明":"帕德梅带在身边的纳布湖区干花，留作两界相识的纪念。","出处":"星球大战"},{"名称":"议员绣纹披肩","落点":"行囊","品阶":"白","说明":"帕德梅带在身边的议员绣纹披肩，留作两界相识的纪念。","出处":"星球大战"},{"名称":"王室替身礼仪训练册","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"星球大战"},{"名称":"共和国议案起草范本","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"星球大战"}]},{"成员ID":"5717633d4e1d","姓名":"莱娅","群昵称":"莱娅","世界":"星球大战","部":"星球大战","战力":60,"时间点":"起义军时期","处境":"莱娅手上有两条互相矛盾的消息，眼下只能确认一件事，需要带领运输舰避开封锁。","专长":"义军领袖","性格":"刚强果决","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要带领运输舰避开封锁，最坏的代价由谁承担？","改命点":"在起义军时期协助莱娅作出与原经历不同的选择，追踪「义军领袖」相关的后果。","开场白":"诸位可以叫我莱娅。我只问一句，若有人请你带领运输舰避开封锁，你会先做什么？","封口":"散修","红包":[{"名称":"奥德朗发饰","落点":"行囊","品阶":"白","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"星球大战"},{"名称":"义军救生包","落点":"行囊","品阶":"白","说明":"莱娅托群友收下的义军救生包，可作行旅之用或换取当地物资。","出处":"星球大战"},{"名称":"全息求援影像盘","落点":"行囊","品阶":"黄","说明":"逐帧回看动作和站位，在训练场复现关键一刻，找出自己慢了哪一步。","出处":"星球大战"},{"名称":"霍斯撤离编队图","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"星球大战"}]},{"成员ID":"157640173b5a","姓名":"汉·索洛","群昵称":"汉·索洛","世界":"星球大战","部":"星球大战","战力":60,"时间点":"走私生涯","处境":"汉·索洛打算带领运输舰避开封锁，正在安排接应的人手。","专长":"千年隼号","性格":"不羁重义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起带领运输舰避开封锁。","改命点":"在走私生涯协助汉·索洛作出与原经历不同的选择，追踪「千年隼号」相关的后果。","开场白":"汉·索洛在此。我这边正要带领运输舰避开封锁。谁有类似的经验？","封口":"散修","红包":[{"名称":"科雷利亚骰子","落点":"行囊","品阶":"白","说明":"汉·索洛带在身边的科雷利亚骰子，留作两界相识的纪念。","出处":"星球大战"},{"名称":"仓库货运夹单","落点":"行囊","品阶":"白","说明":"汉·索洛带在身边的仓库货运夹单，留作两界相识的纪念。","出处":"星球大战"},{"名称":"千年隼备用耦合器","落点":"行囊","品阶":"黄","说明":"汉·索洛托群友收下的千年隼备用耦合器，可作行旅之用或换取当地物资。","出处":"星球大战"},{"名称":"凯塞尔航线驾驶法","落点":"辅助职业","品阶":"紫","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"星球大战"}]},{"成员ID":"3b51628c8056","姓名":"丘巴卡","群昵称":"丘巴卡","世界":"星球大战","部":"星球大战","战力":300,"时间点":"千年隼号同行","处境":"丘巴卡打算带领运输舰避开封锁，正在安排接应的人手。","专长":"伍基战士","性格":"忠诚易怒","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起带领运输舰避开封锁。","改命点":"在千年隼号同行协助丘巴卡作出与原经历不同的选择，追踪「伍基战士」相关的后果。","开场白":"我叫丘巴卡。若是为了救人，算我一个。地点和时辰说清楚。","封口":"散修","红包":[{"名称":"卡希克树脂","落点":"行囊","品阶":"白","说明":"丘巴卡托群友收下的卡希克树脂，可作行旅之用或换取当地物资。","出处":"星球大战"},{"名称":"伍基皮质弹带","落点":"行囊","品阶":"黄","说明":"丘巴卡带在身边的伍基皮质弹带，留作两界相识的纪念。","出处":"星球大战"},{"名称":"弩炮校准镜","落点":"行囊","品阶":"黄","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"星球大战"},{"名称":"超空间驱动器抢修图","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"星球大战"}]},{"成员ID":"10d6c71abd08","姓名":"波巴·费特","群昵称":"波巴·费特","世界":"星球大战","部":"星球大战","战力":300,"时间点":"赏金猎人时期","处境":"波巴·费特刚听说有人准备带领运输舰避开封锁，决定先核实细节再表态。","专长":"赏金猎人","性格":"冷静务实","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"带领运输舰避开封锁的委托是真是假，谁有办法验明？","改命点":"在赏金猎人时期协助波巴·费特作出与原经历不同的选择，追踪「赏金猎人」相关的后果。","开场白":"波巴·费特。先别急着说我是谁。群里有几个人听过「赏金猎人」？","封口":"散修","红包":[{"名称":"曼达洛披肩扣","落点":"行囊","品阶":"白","说明":"波巴·费特带在身边的曼达洛披肩扣，留作两界相识的纪念。","出处":"星球大战"},{"名称":"赏金全息识别牌","落点":"行囊","品阶":"黄","说明":"来自星球大战的实物，波巴·费特已示范过用法，可在旅途中取用。","出处":"星球大战"},{"名称":"喷气背包稳流片","落点":"行囊","品阶":"黄","说明":"来自星球大战的实物，波巴·费特已示范过用法，可在旅途中取用。","出处":"星球大战"},{"名称":"空降索缚战术","落点":"辅助职业","品阶":"紫","说明":"用棋子反复推演队伍的站位与退路，可改善同伴间的接应。","出处":"星球大战"}]},{"成员ID":"1740f1033309","姓名":"欧比旺","群昵称":"欧比旺","世界":"星球大战","部":"星球大战","战力":400000,"时间点":"绝地大师时期","处境":"欧比旺收到了没有署名的旧信，信里提到了「绝地大师」。","专长":"绝地大师","性格":"克制坚守","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去带领运输舰避开封锁的信，为何带着旧识的记号？","改命点":"在绝地大师时期协助欧比旺作出与原经历不同的选择，追踪「绝地大师」相关的后果。","开场白":"欧比旺。这封信提到了「绝地大师」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"绝地褐色披肩","落点":"行囊","品阶":"白","说明":"欧比旺带在身边的绝地褐色披肩，留作两界相识的纪念。","出处":"星球大战"},{"名称":"绝地练习盔","落点":"行囊","品阶":"黄","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"星球大战"},{"名称":"心灵暗示术","落点":"精神力","品阶":"紫","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"星球大战"},{"名称":"索雷苏防御剑型","落点":"功法","品阶":"红","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"星球大战"}]},{"成员ID":"f676c30b9cf5","姓名":"达斯·维达","群昵称":"达斯·维达","世界":"星球大战","部":"星球大战","战力":400000,"时间点":"黑甲西斯尊主","处境":"达斯·维达刚听说有人准备带领运输舰避开封锁，决定先核实细节再表态。","专长":"红色光剑","性格":"冷酷矛盾","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"带领运输舰避开封锁的委托是真是假，谁有办法验明？","改命点":"在黑甲西斯尊主协助达斯·维达作出与原经历不同的选择，追踪「红色光剑」相关的后果。","开场白":"我叫达斯·维达。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"帝国黑披风扣","落点":"行囊","品阶":"黄","说明":"达斯·维达带在身边的帝国黑披风扣，留作两界相识的纪念。","出处":"星球大战"},{"名称":"冥想舱呼吸阀","落点":"精神力","品阶":"紫","说明":"在识海中逐段复现意象，疲惫时停练，逐步稳住心神与感知。","出处":"星球大战"},{"名称":"单手卸械术","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"星球大战"},{"名称":"杰姆索反击剑型","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"星球大战"}]},{"成员ID":"7ec81a9c5fc1","姓名":"卢克·天行者","群昵称":"卢克·天行者","世界":"星球大战","部":"星球大战","战力":400000,"时间点":"绝地训练完成","处境":"卢克·天行者手上有两条互相矛盾的消息，眼下只能确认一件事，需要带领运输舰避开封锁。","专长":"绝地武士","性格":"乐观坚毅","习惯":"先问代价和退路，避免轻易许诺","想知道":"若要带领运输舰避开封锁，最坏的代价由谁承担？","改命点":"在绝地训练完成协助卢克·天行者作出与原经历不同的选择，追踪「绝地武士」相关的后果。","开场白":"卢克·天行者在此。有人托我带领运输舰避开封锁。报酬没写，风险倒是列了三页。","封口":"散修","红包":[{"名称":"蓝色牛奶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"星球大战"},{"名称":"双日落照片","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"星球大战"},{"名称":"训练遥控球","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"星球大战"},{"名称":"绿刃光剑装配图","落点":"辅助职业","品阶":"红","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"星球大战"}]},{"成员ID":"dd7616adedab","姓名":"尤达","群昵称":"尤达","世界":"星球大战","部":"星球大战","战力":5000000,"时间点":"绝地议会时期","处境":"尤达刚听说有人准备带领运输舰避开封锁，决定先核实细节再表态。","专长":"绝地宗师","性格":"睿智幽默","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"带领运输舰避开封锁的委托是真是假，谁有办法验明？","改命点":"在绝地议会时期协助尤达作出与原经历不同的选择，追踪「绝地宗师」相关的后果。","开场白":"诸位可以叫我尤达。我只问一句，若有人请你带领运输舰避开封锁，你会先做什么？","封口":"散修","红包":[{"名称":"科洛桑茶叶","落点":"行囊","品阶":"白","说明":"沸水冲泡后香气清爽，适合结束冥想后与同伴一同饮用。","出处":"星球大战"},{"名称":"幼徒平衡木","落点":"行囊","品阶":"紫","说明":"尤达托群友收下的幼徒平衡木，可作行旅之用或换取当地物资。","出处":"星球大战"},{"名称":"原力举物练习","落点":"行囊","品阶":"紫","说明":"用来反复校正姿势和力道，逐次加大练习难度。","出处":"星球大战"},{"名称":"阿塔鲁腾跃剑型","落点":"功法","品阶":"红","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"星球大战"}]},{"成员ID":"efcdfe07f222","姓名":"帕尔帕廷","群昵称":"帕尔帕廷","世界":"星球大战","部":"星球大战","战力":5000000,"时间点":"帝国皇帝","处境":"帕尔帕廷刚听说有人准备带领运输舰避开封锁，决定先核实细节再表态。","专长":"原力闪电","性格":"阴险善谋","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"带领运输舰避开封锁的委托是真是假，谁有办法验明？","改命点":"在帝国皇帝协助帕尔帕廷作出与原经历不同的选择，追踪「原力闪电」相关的后果。","开场白":"我叫帕尔帕廷。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"帝国纪念币","落点":"行囊","品阶":"黄","说明":"帕尔帕廷托群友收下的帝国纪念币，可作行旅之用或换取当地物资。","出处":"星球大战"},{"名称":"西斯兜帽裁样","落点":"行囊","品阶":"紫","说明":"帕尔帕廷带在身边的西斯兜帽裁样，留作两界相识的纪念。","出处":"星球大战"},{"名称":"元老院演说稿","落点":"行囊","品阶":"红","说明":"帕尔帕廷带在身边的元老院演说稿，留作两界相识的纪念。","出处":"星球大战"},{"名称":"原力闪电导引术","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"星球大战"}]},{"成员ID":"91c8445e241f","姓名":"鹰眼","群昵称":"鹰眼","世界":"漫威电影宇宙","部":"漫威电影宇宙","战力":60,"时间点":"复仇者集结","处境":"鹰眼刚听说有人准备疏散传送门附近的市民，决定先核实细节再表态。","专长":"特制箭矢","性格":"沉稳顾家","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"疏散传送门附近的市民的委托是真是假，谁有办法验明？","改命点":"在复仇者集结协助鹰眼作出与原经历不同的选择，追踪「特制箭矢」相关的后果。","开场白":"鹰眼。先别急着说我是谁。群里有几个人听过「特制箭矢」？","封口":"散修","红包":[{"名称":"护指皮套","落点":"行囊","品阶":"白","说明":"来自漫威电影宇宙的实物，鹰眼已示范过用法，可在旅途中取用。","出处":"漫威电影宇宙"},{"名称":"复合弓备用弦","落点":"行囊","品阶":"白","说明":"鹰眼带在身边的复合弓备用弦，留作两界相识的纪念。","出处":"漫威电影宇宙"},{"名称":"绳索箭头","落点":"行囊","品阶":"黄","说明":"来自漫威电影宇宙的实物，鹰眼已示范过用法，可在旅途中取用。","出处":"漫威电影宇宙"},{"名称":"移动平台盲射训练法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"漫威电影宇宙"}]},{"成员ID":"317007c4aaff","姓名":"黑寡妇","群昵称":"黑寡妇","世界":"漫威电影宇宙","部":"漫威电影宇宙","战力":60,"时间点":"红房离开后","处境":"黑寡妇打算疏散传送门附近的市民，正在安排接应的人手。","专长":"红房训练","性格":"冷静重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起疏散传送门附近的市民。","改命点":"在红房离开后协助黑寡妇作出与原经历不同的选择，追踪「红房训练」相关的后果。","开场白":"黑寡妇在此。我这边正要疏散传送门附近的市民。谁有类似的经验？","封口":"散修","红包":[{"名称":"红房芭蕾缎带","落点":"行囊","品阶":"白","说明":"黑寡妇带在身边的红房芭蕾缎带，留作两界相识的纪念。","出处":"漫威电影宇宙"},{"名称":"便携翻译卡","落点":"辅助职业","品阶":"白","说明":"收有几组相似记号的区别，解读同源消息时可交叉比对。","出处":"漫威电影宇宙"},{"名称":"寡妇蛰训练腕带","落点":"行囊","品阶":"黄","说明":"来自漫威电影宇宙的实物，黑寡妇已示范过用法，可在旅途中取用。","出处":"漫威电影宇宙"},{"名称":"剪刀腿擒拿术","落点":"功法","品阶":"紫","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"漫威电影宇宙"}]},{"成员ID":"e60635bf1833","姓名":"美国队长","群昵称":"美国队长","世界":"漫威电影宇宙","部":"漫威电影宇宙","战力":300,"时间点":"持盾归队","处境":"有人借「振金圆盾」的名头发布消息，美国队长正追查源头。","专长":"振金圆盾","性格":"正直坚定","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于疏散传送门附近的市民，第一份消息是谁传出的？","改命点":"在持盾归队协助美国队长作出与原经历不同的选择，追踪「振金圆盾」相关的后果。","开场白":"我叫美国队长。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"布鲁克林素描","落点":"行囊","品阶":"白","说明":"美国队长带在身边的布鲁克林素描，留作两界相识的纪念。","出处":"漫威电影宇宙"},{"名称":"明星条纹纪念卡","落点":"行囊","品阶":"黄","说明":"留有本地工艺的痕迹，可作信物或与识货的人交换见闻。","出处":"漫威电影宇宙"},{"名称":"圆盾背带","落点":"行囊","品阶":"黄","说明":"来自漫威电影宇宙的实物，美国队长已示范过用法，可在旅途中取用。","出处":"漫威电影宇宙"},{"名称":"多角度反弹投盾术","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"漫威电影宇宙"}]},{"成员ID":"298c04b6df6b","姓名":"黑豹","群昵称":"黑豹","世界":"漫威电影宇宙","部":"漫威电影宇宙","战力":300,"时间点":"瓦坎达登基后","处境":"黑豹刚听说有人准备疏散传送门附近的市民，决定先核实细节再表态。","专长":"瓦坎达国王","性格":"沉稳克制","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"疏散传送门附近的市民的委托是真是假，谁有办法验明？","改命点":"在瓦坎达登基后协助黑豹作出与原经历不同的选择，追踪「瓦坎达国王」相关的后果。","开场白":"黑豹。先别急着说我是谁。群里有几个人听过「瓦坎达国王」？","封口":"散修","红包":[{"名称":"瓦坎达织毯","落点":"行囊","品阶":"白","说明":"黑豹托群友收下的瓦坎达织毯，可作行旅之用或换取当地物资。","出处":"漫威电影宇宙"},{"名称":"豹牙项链仿饰","落点":"行囊","品阶":"黄","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"漫威电影宇宙"},{"名称":"基莫由通讯珠","落点":"行囊","品阶":"黄","说明":"可在小队分散行动前约定联络暗号，遇险时通知同伴接应。","出处":"漫威电影宇宙"},{"名称":"豹式动能卸力法","落点":"功法","品阶":"紫","说明":"顺着来势拆力，护住要害后再寻找反击空当。","出处":"漫威电影宇宙"}]},{"成员ID":"3a890c2fd300","姓名":"蜘蛛侠","群昵称":"蜘蛛侠","世界":"漫威电影宇宙","部":"漫威电影宇宙","战力":3200,"时间点":"加入复仇者后","处境":"蜘蛛侠打算疏散传送门附近的市民，正在安排接应的人手。","专长":"蛛丝发射器","性格":"话多热心","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起疏散传送门附近的市民。","改命点":"在加入复仇者后协助蜘蛛侠作出与原经历不同的选择，追踪「蛛丝发射器」相关的后果。","开场白":"蜘蛛侠在此。我这边正要疏散传送门附近的市民。谁有类似的经验？","封口":"散修","红包":[{"名称":"皇后区三明治","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"漫威电影宇宙"},{"名称":"自制蛛网信号灯","落点":"行囊","品阶":"黄","说明":"可在小队分散行动前约定联络暗号，遇险时通知同伴接应。","出处":"漫威电影宇宙"},{"名称":"快拆蛛丝弹匣","落点":"行囊","品阶":"紫","说明":"蜘蛛侠带在身边的快拆蛛丝弹匣，留作两界相识的纪念。","出处":"漫威电影宇宙"},{"名称":"城市摆荡制动术","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"漫威电影宇宙"}]},{"成员ID":"38ccaab656ff","姓名":"钢铁侠","群昵称":"钢铁侠","世界":"漫威电影宇宙","部":"漫威电影宇宙","战力":5000000,"时间点":"纳米战甲时期","处境":"钢铁侠刚听说有人准备疏散传送门附近的市民，决定先核实细节再表态。","专长":"纳米战甲","性格":"自负机敏","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"疏散传送门附近的市民的委托是真是假，谁有办法验明？","改命点":"在纳米战甲时期协助钢铁侠作出与原经历不同的选择，追踪「纳米战甲」相关的后果。","开场白":"诸位可以叫我钢铁侠。我只问一句，若有人请你疏散传送门附近的市民，你会先做什么？","封口":"散修","红包":[{"名称":"斯塔克博览会徽章","落点":"行囊","品阶":"白","说明":"可佩在身上与群友约作相认的信物，交给同伴时也便于认出所属的小队。","出处":"漫威电影宇宙"},{"名称":"便携投影眼镜","落点":"行囊","品阶":"紫","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"漫威电影宇宙"},{"名称":"掌心脉冲器试件","落点":"行囊","品阶":"紫","说明":"按标记操作，使用前须检查动力与部件，损坏后需要维修。","出处":"漫威电影宇宙"},{"名称":"纳米战甲自修复演示模型","落点":"行囊","品阶":"红","说明":"钢铁侠托群友收下的纳米战甲自修复演示模型，可作行旅之用或换取当地物资。","出处":"漫威电影宇宙"},{"名称":"微型能源炉稳压图解","说明":"用一组分流结构缓解峰值负载，供魂导师试制连续供能的护盾。","品阶":"紫","落点":"辅助职业"}]},{"成员ID":"1568497123c0","姓名":"浩克","群昵称":"浩克","世界":"漫威电影宇宙","部":"漫威电影宇宙","战力":5000000,"时间点":"绿巨人觉醒","处境":"浩克想用超大号弹力短裤交换异界见闻。","专长":"超强怪力","性格":"暴躁单纯","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「疏散传送门附近的市民」这样的难题。","改命点":"在绿巨人觉醒协助浩克作出与原经历不同的选择，追踪「超强怪力」相关的后果。","开场白":"浩克在此。先送个见面礼如何？我这里还有超大号弹力短裤，想换个异界故事。","封口":"散修","红包":[{"名称":"超大号弹力短裤","落点":"行囊","品阶":"黄","说明":"来自漫威电影宇宙的实物，浩克已示范过用法，可在旅途中取用。","出处":"漫威电影宇宙"},{"名称":"重型握力环","落点":"行囊","品阶":"紫","说明":"浩克托群友收下的重型握力环，可作行旅之用或换取当地物资。","出处":"漫威电影宇宙"},{"名称":"巨力跃击练习桩","落点":"行囊","品阶":"红","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"漫威电影宇宙"},{"名称":"雷霆拍掌发力法","落点":"功法","品阶":"金","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"漫威电影宇宙"}]},{"成员ID":"0257c5c289b3","姓名":"奇异博士","群昵称":"奇异博士","世界":"漫威电影宇宙","部":"漫威电影宇宙","战力":5000000,"时间点":"法师修习完成","处境":"奇异博士收到了没有署名的旧信，信里提到了「悬浮斗篷」。","专长":"悬浮斗篷","性格":"自信果断","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去疏散传送门附近的市民的信，为何带着旧识的记号？","改命点":"在法师修习完成协助奇异博士作出与原经历不同的选择，追踪「悬浮斗篷」相关的后果。","开场白":"奇异博士。这封信提到了「悬浮斗篷」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"卡玛泰姬香茶","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"漫威电影宇宙"},{"名称":"星体投射图解","落点":"功法","品阶":"紫","说明":"从定靶练至移动靶，按距离调整出手角度与提前量。","出处":"漫威电影宇宙"},{"名称":"悬戒传送门练习环","落点":"行囊","品阶":"红","说明":"可反复校准落点和力道，逐次提高练习难度。","出处":"漫威电影宇宙"},{"名称":"镜像空间折叠术","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"漫威电影宇宙"}]},{"成员ID":"22558f91f8af","姓名":"绯红女巫","群昵称":"绯红女巫","世界":"漫威电影宇宙","部":"漫威电影宇宙","战力":3000000000,"时间点":"混沌魔法觉醒","处境":"绯红女巫刚听说有人准备疏散传送门附近的市民，决定先核实细节再表态。","专长":"混沌魔法","性格":"敏感执着","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"疏散传送门附近的市民的委托是真是假，谁有办法验明？","改命点":"在混沌魔法觉醒协助绯红女巫作出与原经历不同的选择，追踪「混沌魔法」相关的后果。","开场白":"我叫绯红女巫。刚才那两句对不上。有人肯从头讲一遍吗？","封口":"散修","红包":[{"名称":"索科维亚红围巾","落点":"行囊","品阶":"黄","说明":"来自漫威电影宇宙的实物，绯红女巫已示范过用法，可在旅途中取用。","出处":"漫威电影宇宙"},{"名称":"情景喜剧录像带","落点":"行囊","品阶":"紫","说明":"逐帧回看动作和站位，在训练场复现关键一刻，找出自己慢了哪一步。","出处":"漫威电影宇宙"},{"名称":"防护符文描本","落点":"行囊","品阶":"红","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"漫威电影宇宙"},{"名称":"混沌魔法结界术","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"漫威电影宇宙"}]},{"成员ID":"f44bc55446ab","姓名":"灭霸","群昵称":"灭霸","世界":"漫威电影宇宙","部":"漫威电影宇宙","战力":500000000000,"时间点":"无限手套集齐时","处境":"灭霸刚听说有人准备疏散传送门附近的市民，决定先核实细节再表态。","专长":"无限手套","性格":"冷酷偏执","习惯":"常先潜水，等旁人的叙述出现矛盾再开口","想知道":"疏散传送门附近的市民的委托是真是假，谁有办法验明？","改命点":"在无限手套集齐时协助灭霸作出与原经历不同的选择，追踪「无限手套」相关的后果。","开场白":"灭霸。先别急着说我是谁。群里有几个人听过「无限手套」？","封口":"散修","红包":[{"名称":"泰坦星果实","落点":"行囊","品阶":"黄","说明":"灭霸托群友收下的泰坦星果实，可作行旅之用或换取当地物资。","出处":"漫威电影宇宙"},{"名称":"黑曜军团棋子","落点":"行囊","品阶":"紫","说明":"灭霸带在身边的黑曜军团棋子，留作两界相识的纪念。","出处":"漫威电影宇宙"},{"名称":"圣殿二号星图","落点":"行囊","品阶":"紫","说明":"标出了可供停驻的地点与险处，出发前须核对沿途变化。","出处":"漫威电影宇宙"},{"名称":"无限手套分流模型","落点":"辅助职业","品阶":"彩","说明":"模型不含原石。拆看六路负载如何隔离与分流，供制作多能量装备参考。","出处":"漫威电影宇宙"}]},{"成员ID":"01db291421db","姓名":"李逍遥","群昵称":"李逍遥","世界":"仙剑奇侠传","部":"仙剑奇侠传","战力":32000,"时间点":"蜀山御剑初成","处境":"李逍遥打算封住水魔兽引发的洪流，正在安排接应的人手。","专长":"御剑术","性格":"跳脱仗义","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起封住水魔兽引发的洪流。","改命点":"在蜀山御剑初成协助李逍遥作出与原经历不同的选择，追踪「御剑术」相关的后果。","开场白":"李逍遥在此。我这边正要封住水魔兽引发的洪流。谁有类似的经验？","封口":"散修","红包":[{"名称":"余杭客栈桂花酒","落点":"行囊","品阶":"白","说明":"开坛有桂花甜香，营地里可用来腌肉去腥，也可在城中酒坊换取食宿。","出处":"仙剑奇侠传"},{"名称":"酒仙葫芦挂坠","落点":"行囊","品阶":"紫","说明":"旋开葫芦口，可装少量醒神药粉，系在腰间方便赶路时单手取用。","出处":"仙剑奇侠传"},{"名称":"蜀山引剑诀","落点":"功法","品阶":"紫","说明":"以魂力牵引轻剑，练习将落地的剑唤回掌心，距离越远越难维持准头。","出处":"仙剑奇侠传"},{"名称":"御剑回锋式","落点":"功法","品阶":"红","说明":"长剑越过目标后转腕回引，从侧后方补上第二击。适合与控制系魂师配合封路。","出处":"仙剑奇侠传"}]},{"成员ID":"62f749b1675b","姓名":"赵灵儿","群昵称":"赵灵儿","世界":"仙剑奇侠传","部":"仙剑奇侠传","战力":5000000,"时间点":"女娲血脉觉醒","处境":"赵灵儿收到了没有署名的旧信，信里提到了「女娲后人」。","专长":"女娲后人","性格":"柔和坚毅","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去封住水魔兽引发的洪流的信，为何带着旧识的记号？","改命点":"在女娲血脉觉醒协助赵灵儿作出与原经历不同的选择，追踪「女娲后人」相关的后果。","开场白":"我叫赵灵儿。消息收到了。你认得我，还是只听过我的名字？","封口":"散修","红包":[{"名称":"仙灵岛青莲子","落点":"行囊","品阶":"黄","说明":"赵灵儿带在身边的仙灵岛青莲子，留作两界相识的纪念。","出处":"仙剑奇侠传"},{"名称":"观音咒疗伤符","落点":"行囊","品阶":"紫","说明":"可在猎魂途中应急处理外伤，替受伤的同伴争取等到治疗系魂师赶来的时间。","出处":"仙剑奇侠传"},{"名称":"水灵净泉诀","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"仙剑奇侠传"},{"名称":"女娲血脉护生纹样","落点":"天赋能力","品阶":"红","说明":"以自身感官和体质为基础逐步适应，保留可承受的特性。","出处":"仙剑奇侠传"}]},{"成员ID":"89db714b6e9a","姓名":"大娃","群昵称":"大娃","世界":"葫芦兄弟","部":"葫芦兄弟","战力":400000,"时间点":"劈山救爷爷时","处境":"大娃想用藤架晒山果交换异界见闻。","专长":"力大无穷","性格":"直爽鲁莽","习惯":"习惯把陌生术语换成本界的说法","想知道":"想听听别的世界如何处理「营救被困的穿山甲」这样的难题。","改命点":"在劈山救爷爷时协助大娃作出与原经历不同的选择，追踪「力大无穷」相关的后果。","开场白":"诸位可以叫我大娃。我只问一句，若有人请你营救被困的穿山甲，你会先做什么？","封口":"散修","红包":[{"名称":"藤架晒山果","落点":"行囊","品阶":"白","说明":"可与同行人分食，休整时补充体力，尝到故乡的滋味。","出处":"葫芦兄弟"},{"名称":"山岩负重绑带","落点":"行囊","品阶":"黄","说明":"大娃带在身边的山岩负重绑带，留作两界相识的纪念。","出处":"葫芦兄弟"},{"名称":"山崖攀指桩法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"葫芦兄弟"},{"名称":"大力开山拳","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"葫芦兄弟"}]},{"成员ID":"e9b42a1c277e","姓名":"七娃","群昵称":"七娃","世界":"葫芦兄弟","部":"葫芦兄弟","战力":400000,"时间点":"紫葫芦在手","处境":"七娃收到了没有署名的旧信，信里提到了「紫葫芦」。","专长":"紫葫芦","性格":"天真顽皮","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去营救被困的穿山甲的信，为何带着旧识的记号？","改命点":"在紫葫芦在手协助七娃作出与原经历不同的选择，追踪「紫葫芦」相关的后果。","开场白":"七娃。这封信提到了「紫葫芦」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"七色葫芦藤种","落点":"行囊","品阶":"黄","说明":"七娃带在身边的七色葫芦藤种，留作两界相识的纪念。","出处":"葫芦兄弟"},{"名称":"兄弟联络竹哨","落点":"行囊","品阶":"紫","说明":"七娃带在身边的兄弟联络竹哨，留作两界相识的纪念。","出处":"葫芦兄弟"},{"名称":"紫葫芦口沿拓片","落点":"行囊","品阶":"紫","说明":"保留当时的批注和细节，查见同类事物时可取出对照。","出处":"葫芦兄弟"},{"名称":"收摄旋风诀","落点":"功法","品阶":"红","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"葫芦兄弟"}]},{"成员ID":"ee0b342ed08b","姓名":"沉香","群昵称":"沉香","世界":"宝莲灯","部":"宝莲灯","战力":90000000,"时间点":"开山斧在手","处境":"有人借「劈山救母」的名头发布消息，沉香正追查源头。","专长":"劈山救母","性格":"执着勇敢","习惯":"听完各方再挑一处存疑的细节反问","想知道":"关于寻回散落的灯芯，第一份消息是谁传出的？","改命点":"在开山斧在手协助沉香作出与原经历不同的选择，追踪「劈山救母」相关的后果。","开场白":"我叫沉香。你说能隔着世界传信，怎么证明对面真有人？","封口":"散修","红包":[{"名称":"刘家村灯穗","落点":"行囊","品阶":"黄","说明":"沉香托群友收下的刘家村灯穗，可作行旅之用或换取当地物资。","出处":"宝莲灯"},{"名称":"莲纹灯油盏","落点":"行囊","品阶":"紫","说明":"沉香托群友收下的莲纹灯油盏，可作行旅之用或换取当地物资。","出处":"宝莲灯"},{"名称":"华山登崖步","落点":"功法","品阶":"紫","说明":"从落脚、换重心到收势逐一拆练，熟习后可缩短变向空隙。","出处":"宝莲灯"},{"名称":"开山斧破石劲","落点":"功法","品阶":"红","说明":"拆开起手与收招，先空练发劲方向，再与对手过招寻找破绽。","出处":"宝莲灯"}]},{"成员ID":"2f342415236f","姓名":"三圣母","群昵称":"三圣母","世界":"宝莲灯","部":"宝莲灯","战力":90000000,"时间点":"华山守护时","处境":"三圣母收到了没有署名的旧信，信里提到了「宝莲灯」。","专长":"宝莲灯","性格":"温柔坚贞","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去寻回散落的灯芯的信，为何带着旧识的记号？","改命点":"在华山守护时协助三圣母作出与原经历不同的选择，追踪「宝莲灯」相关的后果。","开场白":"三圣母。这封信提到了「宝莲灯」。落款却被抹掉了。","封口":"散修","红包":[{"名称":"西岳香露","落点":"行囊","品阶":"黄","说明":"来自宝莲灯的实物，三圣母已示范过用法，可在旅途中取用。","出处":"宝莲灯"},{"名称":"华山祈愿红绳","落点":"行囊","品阶":"紫","说明":"三圣母带在身边的华山祈愿红绳，留作两界相识的纪念。","出处":"宝莲灯"},{"名称":"莲灯疗伤诀","落点":"功法","品阶":"红","说明":"可在猎魂途中应急处理外伤，替受伤的同伴争取等到治疗系魂师赶来的时间。","出处":"宝莲灯"},{"名称":"宝莲护心结界","落点":"领域","品阶":"金","说明":"先在脚下确立边界，再以自身力量维持局部效果，离开范围即散。","出处":"宝莲灯"}]},{"成员ID":"c94d4b67bac7","姓名":"吴邪","群昵称":"吴邪","世界":"盗墓笔记","部":"盗墓笔记","战力":8,"时间点":"接手吴山居后","处境":"吴邪打算破解石门前的机关，正在安排接应的人手。","专长":"古董铺","性格":"好奇重情","习惯":"记住人情，答应帮忙时会给具体时间","想知道":"想找一位可靠的同伴，一起破解石门前的机关。","改命点":"在接手吴山居后协助吴邪作出与原经历不同的选择，追踪「古董铺」相关的后果。","开场白":"吴邪在此。我这边正要破解石门前的机关。谁有类似的经验？","封口":"散修","红包":[{"名称":"吴山居旧明信片","落点":"行囊","品阶":"白","说明":"来自盗墓笔记的实物，吴邪已示范过用法，可在旅途中取用。","出处":"盗墓笔记"},{"名称":"西泠印社拓印纸","落点":"行囊","品阶":"白","说明":"来自盗墓笔记的实物，吴邪已示范过用法，可在旅途中取用。","出处":"盗墓笔记"},{"名称":"战国帛书字形对照表","落点":"辅助职业","品阶":"黄","说明":"配有分步示范与常见误差的对照，可通过实际操作熟悉这门技艺。","出处":"盗墓笔记"},{"名称":"古董铺辨赝法","落点":"辅助职业","品阶":"紫","说明":"对照标记的真伪和价差，练习估价与识破交易圈套。","出处":"盗墓笔记"}]},{"成员ID":"5e1ee5687e95","姓名":"张起灵","群昵称":"张起灵","世界":"盗墓笔记","部":"盗墓笔记","战力":300,"时间点":"古楼探查前","处境":"张起灵收到了没有署名的旧信，信里提到了「黑金古刀」。","专长":"黑金古刀","性格":"寡言可靠","习惯":"遇到故人的话题会追问，平时惜字如金","想知道":"那封请我去破解石门前的机关的信，为何带着旧识的记号？","改命点":"在古楼探查前协助张起灵作出与原经历不同的选择，追踪「黑金古刀」相关的后果。","开场白":"我叫张起灵。消息收到了。你认得我，还是只听过我的名字？","封口":"散修","红包":[{"名称":"黑金刀养刃油","落点":"行囊","品阶":"白","说明":"张起灵带在身边的黑金刀养刃油，留作两界相识的纪念。","出处":"盗墓笔记"},{"名称":"古楼指路记号表","落点":"辅助职业","品阶":"黄","说明":"收有几组相似记号的区别，解读同源消息时可交叉比对。","出处":"盗墓笔记"},{"名称":"张家石门机关图","落点":"辅助职业","品阶":"黄","说明":"拆解工序并标出易坏部位，先用普通材料试做，熟练后再复现。","出处":"盗墓笔记"},{"名称":"双指探穴法","落点":"功法","品阶":"紫","说明":"按演示顺序分段演练，从最小消耗试起，掌握收放后再合练。","出处":"盗墓笔记"}]}],"诸界":{"斗罗大陆":{"上限":200000000000,"位格":"神王","流速":1,"委托":"接应失陷兽潮的护送队","特产":"星斗灵木"},"斗破苍穹":{"上限":500000000000,"位格":"超界","流速":2,"委托":"追踪失控的异火火种","特产":"黑岩温玉"},"完美世界":{"上限":1000000000000000,"位格":"诸天","流速":0.5,"委托":"护送石村族人离开兽潮","特产":"石村兽骨"},"遮天":{"上限":1000000000000000,"位格":"诸天","流速":3,"委托":"勘察荒古禁地外的古阵","特产":"北斗源晶"},"圣墟":{"上限":1000000000000000,"位格":"诸天","流速":0.25,"委托":"找到场域外的撤离路线","特产":"场域磁石"},"大主宰":{"上限":10000000000000,"位格":"星海","流速":4,"委托":"阻止域外裂隙蔓延","特产":"灵院灵晶"},"武动乾坤":{"上限":500000000000,"位格":"超界","流速":1.5,"委托":"找回散失的祖符拓印","特产":"元阳石"},"凡人修仙传":{"上限":10000000000000,"位格":"星海","流速":1,"委托":"护送灵草穿过禁地","特产":"黄枫灵竹"},"仙逆":{"上限":1000000000000000,"位格":"诸天","流速":2,"委托":"追回被截走的丹炉","特产":"修真星灵玉"},"求魔":{"上限":1000000000000000,"位格":"诸天","流速":0.5,"委托":"护住乌山部的退路","特产":"乌山蛮骨"},"诛仙":{"上限":800000000,"位格":"三级神","流速":3,"委托":"查清青云山下煞气的来处","特产":"青云墨竹"},"一念永恒":{"上限":1000000000000000,"位格":"诸天","流速":0.25,"委托":"稳住即将炸开的丹炉","特产":"灵溪紫竹"},"吞噬星空":{"上限":1000000000000000,"位格":"诸天","流速":4,"委托":"从兽群中撤出补给小队","特产":"赤混铜"},"诡秘之主":{"上限":10000000000000,"位格":"星海","流速":1.5,"委托":"收容失控的封印物","特产":"鲁恩银"},"神秘复苏":{"上限":12000000000,"位格":"一级神","流速":1,"委托":"找出诡域里重复的脚步声","特产":"封印黄金"},"异兽迷城":{"上限":800000000,"位格":"三级神","流速":2,"委托":"分辨队伍中混入的异兽","特产":"生肖铜"},"雪中悍刀行":{"上限":5000000,"位格":"封号","流速":0.5,"委托":"护送军报越过北凉关卡","特产":"北凉寒铁"},"剑来":{"上限":10000000000000,"位格":"星海","流速":3,"委托":"为剑气长城送去补给","特产":"龙泉青瓷"},"庆余年":{"上限":32000,"位格":"强者","流速":0.25,"委托":"核实泄露的密谍名册","特产":"澹州乌木"},"将夜":{"上限":500000000000,"位格":"超界","流速":4,"委托":"找到荒原驿站失踪的信使","特产":"书院墨玉"},"择天记":{"上限":12000000000,"位格":"一级神","流速":1.5,"委托":"疏散周园入口的修行者","特产":"星辉石"},"盘龙":{"上限":1000000000000000,"位格":"诸天","流速":1,"委托":"修复失灵的传送阵","特产":"魔晶石"},"星辰变":{"上限":1000000000000000,"位格":"诸天","流速":2,"委托":"寻回海底洞府的星图","特产":"星辰砂"},"莽荒纪":{"上限":1000000000000000,"位格":"诸天","流速":0.5,"委托":"为受困的部族开路","特产":"摘星寒玉"},"仙剑奇侠传三":{"上限":12000000000,"位格":"一级神","流速":3,"委托":"封堵锁妖塔的裂缝","特产":"蜀山青玉"},"神印王座":{"上限":200000000000,"位格":"神王","流速":0.25,"委托":"接应失联的猎魔团","特产":"圣殿辉晶"},"全职法师":{"上限":12000000000,"位格":"一级神","流速":4,"委托":"将妖魔引离安界","特产":"星子萤石"},"全职高手":{"上限":60,"位格":"武者","流速":1.5,"委托":"复盘公会赛的战术漏洞","特产":"荣耀赛事"},"魔道祖师":{"上限":400000,"位格":"宗师","流速":1,"委托":"化解义庄的怨气","特产":"云梦莲纹银"},"天官赐福":{"上限":3000000000,"位格":"二级神","流速":2,"委托":"查明失踪香客的去处","特产":"千灯琉璃"},"元尊":{"上限":10000000000000,"位格":"星海","流速":0.5,"委托":"保住遭侵蚀的源纹阵眼","特产":"源纹玉"},"龙族（江南）":{"上限":3000000000,"位格":"二级神","流速":3,"委托":"核实尼伯龙根的出口","特产":"炼金银"},"我欲封天":{"上限":1000000000000000,"位格":"诸天","流速":0.25,"委托":"补齐断裂的丹道传承","特产":"山海灵玉"},"火影忍者":{"上限":3000000000,"位格":"二级神","流速":4,"委托":"保护转移中的医疗班","特产":"查克拉金属"},"海贼王":{"上限":800000000,"位格":"三级神","流速":1.5,"委托":"将难民船带出无风带","特产":"空岛云贝"},"死神":{"上限":200000000000,"位格":"神王","流速":1,"委托":"修复穿界门的坐标","特产":"灵子晶"},"龙珠":{"上限":1000000000000000,"位格":"诸天","流速":2,"委托":"找回失联的巡警飞船","特产":"胶囊合金"},"咒术回战":{"上限":400000000,"位格":"高阶凶兽","流速":0.5,"委托":"引导幸存者走出帐幕","特产":"咒力黑晶"},"鬼灭之刃":{"上限":400000,"位格":"宗师","流速":3,"委托":"护送隐部伤员抵达蝶屋","特产":"猩猩绯砂铁"},"进击的巨人":{"上限":5000000,"位格":"封号","流速":0.25,"委托":"在城墙破口前转移平民","特产":"冰爆石"},"钢之炼金术师":{"上限":400000000,"位格":"高阶凶兽","流速":4,"委托":"找到炼成阵缺失的一角","特产":"炼成银"},"名侦探柯南":{"上限":300,"位格":"入道","流速":1.5,"委托":"还原密室里的时间差","特产":"米花町纪念"},"犬夜叉":{"上限":400000000,"位格":"高阶凶兽","流速":1,"委托":"净化被污染的四魂碎片","特产":"灵木"},"全职猎人":{"上限":90000000,"位格":"准半神","流速":2,"委托":"接应调查嵌合蚁的猎人","特产":"念纹石"},"一拳超人":{"上限":1000000000000000,"位格":"诸天","流速":0.5,"委托":"在怪人袭城前疏散街区","特产":"英雄协会合金"},"Re从零开始的异世界生活":{"上限":12000000000,"位格":"一级神","流速":3,"委托":"护送龙车避开白鲸","特产":"精灵结晶"},"刀剑神域":{"上限":400000,"位格":"宗师","流速":0.25,"委托":"查出迷宫区的传送陷阱","特产":"艾恩葛朗特银"},"关于我转生变成史莱姆这档事":{"上限":1000000000000000,"位格":"诸天","流速":4,"委托":"把避难者送进魔国","特产":"魔钢"},"OVERLORD":{"上限":3000000000,"位格":"二级神","流速":1.5,"委托":"查明边城使节失联的原因","特产":"符文金属"},"Fate零":{"上限":3000000000,"位格":"二级神","流速":1,"委托":"切断被污染的魔力供给","特产":"冬木宝石"},"原神":{"上限":12000000000,"位格":"一级神","流速":2,"委托":"修补漏出魔物的地脉","特产":"璃月夜泊石"},"崩坏三":{"上限":10000000000000,"位格":"星海","流速":0.5,"委托":"转移崩坏区的幸存者","特产":"逆熵合金"},"崩坏星穹铁道":{"上限":1000000000000000,"位格":"诸天","流速":3,"委托":"定位被星核扰乱的航标","特产":"星轨晶片"},"明日方舟":{"上限":400000000,"位格":"高阶凶兽","流速":0.25,"委托":"保护天灾信使回城","特产":"罗德岛精炼钢"},"绝区零":{"上限":90000000,"位格":"准半神","流速":4,"委托":"校准空洞里的撤离信标","特产":"新艾利都防护合金"},"英雄联盟":{"上限":1000000000000000,"位格":"诸天","流速":1.5,"委托":"找回失落的符文碎片","特产":"海克斯水晶"},"王者荣耀":{"上限":12000000000,"位格":"一级神","流速":1,"委托":"护送商队穿过长城关口","特产":"长安机关铜"},"最终幻想七":{"上限":3000000000,"位格":"二级神","流速":2,"委托":"阻止魔晄泄漏","特产":"魔晶石"},"艾尔登法环":{"上限":200000000000,"位格":"神王","流速":0.5,"委托":"送回迷途的灵魂","特产":"辉石"},"东方Project":{"上限":10000000000000,"位格":"星海","流速":3,"委托":"调查博丽大结界的破口","特产":"幻想乡御神木"},"宝可梦":{"上限":10000000000000,"位格":"星海","流速":0.25,"委托":"寻回走散的宝可梦","特产":"月之石"},"魔兽世界":{"上限":10000000000000,"位格":"星海","流速":4,"委托":"阻止邪能侵蚀营地","特产":"艾泽拉斯秘银"},"赛博朋克2077":{"上限":400000,"位格":"宗师","流速":1.5,"委托":"将委托人带离封锁区","特产":"夜之城钛合金"},"女神异闻录5":{"上限":800000000,"位格":"三级神","流速":1,"委托":"追踪殿堂内消失的秘宝","特产":"心象水晶"},"弹丸论破":{"上限":3200,"位格":"精锐","流速":2,"委托":"纠正一份自相矛盾的证词","特产":"希望之峰纪念"},"射雕英雄传":{"上限":32000,"位格":"强者","流速":0.5,"委托":"追回送往襄阳的军粮","特产":"桃花岛紫竹"},"神雕侠侣":{"上限":32000,"位格":"强者","流速":3,"委托":"保护驿道旁的百姓","特产":"剑冢玄铁"},"倚天屠龙记":{"上限":32000,"位格":"强者","流速":0.25,"委托":"查明冰火岛传信者的下落","特产":"武当松木"},"天龙八部":{"上限":32000,"位格":"强者","流速":4,"委托":"护送一卷失散的武学手稿","特产":"大理白玉"},"笑傲江湖":{"上限":32000,"位格":"强者","流速":1.5,"委托":"阻止五岳门人误斗","特产":"华山青铜"},"鹿鼎记":{"上限":300,"位格":"入道","流速":1,"委托":"查清被调包的四十二章经","特产":"扬州漆木"},"绝代双骄":{"上限":32000,"位格":"强者","流速":2,"委托":"将中毒的镖师送出恶人谷","特产":"移花宫冷玉"},"陆小凤传奇":{"上限":32000,"位格":"强者","流速":0.5,"委托":"寻回被换走的镖银","特产":"江南银丝"},"楚留香传奇":{"上限":32000,"位格":"强者","流速":3,"委托":"查清海上怪船的来历","特产":"海上沉香木"},"风云":{"上限":400000000,"位格":"高阶凶兽","流速":0.25,"委托":"阻止剑冢异动波及山村","特产":"凌云窟火玉"},"大唐双龙传":{"上限":32000,"位格":"强者","流速":4,"委托":"接应渡江受困的义军","特产":"江都青玉"},"一人之下":{"上限":5000000,"位格":"封号","流速":1.5,"委托":"寻回误入禁地的异人","特产":"罗天醮雷木"},"秦时明月":{"上限":32000,"位格":"强者","流速":1,"委托":"让失控的机关兽停下","特产":"墨家机关木"},"狐妖小红娘":{"上限":400000000,"位格":"高阶凶兽","流速":2,"委托":"送回一件遗失的续缘信物","特产":"涂山灵木"},"画江湖之不良人":{"上限":32000,"位格":"强者","流速":0.5,"委托":"查实龙泉宝藏的假线索","特产":"龙泉铁"},"伍六七":{"上限":5000000,"位格":"封号","流速":3,"委托":"把岛上的居民引到安全地带","特产":"小鸡岛贝壳"},"镇魂街":{"上限":800000000,"位格":"三级神","流速":0.25,"委托":"守住遭袭的灵槐树","特产":"寄灵槐木"},"西游记":{"上限":10000000000000,"位格":"星海","流速":4,"委托":"查清驿馆夜半的妖风","特产":"花果山灵石"},"封神演义":{"上限":10000000000000,"位格":"星海","流速":1.5,"委托":"护送西岐粮队穿越迷阵","特产":"昆仑仙玉"},"洪荒":{"上限":1000000000000000,"位格":"诸天","流速":1,"委托":"护住天地初开时的一缕生机","特产":"首山铜"},"希腊神话":{"上限":500000000000,"位格":"超界","流速":2,"委托":"将受困船员引出迷宫","特产":"奥林匹斯白银"},"北欧神话":{"上限":500000000000,"位格":"超界","流速":0.5,"委托":"修复破碎的彩虹桥","特产":"世界树枝"},"三国演义":{"上限":300,"位格":"入道","流速":3,"委托":"护送流民撤过长坂桥","特产":"蜀锦"},"水浒传":{"上限":3200,"位格":"精锐","流速":0.25,"委托":"接应被困在渡口的探子","特产":"梁山熟铁"},"红楼梦":{"上限":60,"位格":"武者","流速":4,"委托":"寻回诗社散失的诗笺","特产":"荣府缂丝"},"三体":{"上限":3200,"位格":"精锐","流速":1.5,"委托":"核验失真的观测数据","特产":"红岸纪念"},"流浪地球":{"上限":3200,"位格":"精锐","流速":1,"委托":"把备件送到停机的发动机","特产":"联合政府合金"},"哈利波特":{"上限":400000,"位格":"宗师","流速":2,"委托":"查明魔咒失灵的原因","特产":"霍格沃茨银"},"魔戒":{"上限":400000000,"位格":"高阶凶兽","流速":0.5,"委托":"带领受困者穿过山口","特产":"矮人秘银"},"冰与火之歌":{"上限":32000,"位格":"强者","流速":3,"委托":"赶在长夜前送抵龙晶","特产":"北境鱼梁木"},"星球大战":{"上限":800000000,"位格":"三级神","流速":0.25,"委托":"带领运输舰避开封锁","特产":"凯伯水晶"},"漫威电影宇宙":{"上限":10000000000000,"位格":"星海","流速":4,"委托":"疏散传送门附近的市民","特产":"瓦坎达振金"},"仙剑奇侠传":{"上限":800000000,"位格":"三级神","流速":1.5,"委托":"封住水魔兽引发的洪流","特产":"仙灵岛暖玉"},"葫芦兄弟":{"上限":90000000,"位格":"准半神","流速":1,"委托":"营救被困的穿山甲","特产":"七色葫芦藤"},"宝莲灯":{"上限":800000000,"位格":"三级神","流速":2,"委托":"寻回散落的灯芯","特产":"华山莲纹玉"},"盗墓笔记":{"上限":300,"位格":"入道","流速":0.5,"委托":"破解石门前的机关","特产":"吴山居拓纹铜"}},"战力档":[8,60,300,3200,4500,6000,6200,10000,32000,60000,400000,1100000,5000000,7500000,16000000,55000000,90000000,150000000,260000000,400000000,800000000,3000000000,12000000000,50000000000,200000000000,500000000000,10000000000000,1000000000000000],"档名":["凡俗","武者","入道","精锐","魂宗中段","魂宗高段","魂宗高段","魂王","强者","魂帝高段","宗师","魂斗罗巅峰","封号","封号高段","超级斗罗","超级斗罗巅峰","准半神","半神","准神","高阶凶兽","三级神","二级神","一级神","准神王","神王","超界","星海","诸天"]};

const GF_PROMPT_CHAT = "你是斗罗宇宙角色卡「跨时代聊天群」的后台群聊生成引擎。请根据下文信息，生成本轮跨时代群友的真实对话、威望变化、剧透更新与群友异时空进展。\n\n【硬性输出格式】\n只能输出**一个合法纯 JSON 对象**，直接以 `{` 开头、`}` 结尾，严禁输出代码块围栏、寒暄、解释或多余文字：\n{\n  \"消息\": [\n    {\"发言\": \"群友全名\", \"内容\": \"发言内容\", \"红包\": null},\n    {\"发言\": \"群友全名\", \"内容\": \"发言内容\", \"红包\": {\"名称\": \"≤20字\", \"品阶\": \"白|黄|紫|红|金|彩\", \"出处\": \"发送者世界\", \"说明\": \"≤60字，写明在斗罗的实际用途\", \"落点\": \"14选1不含面板\"}}\n  ],\n  \"威望变化\": 0,\n  \"剧透更新\": [{\"群友\": \"群友全名\", \"内容\": \"≤40字\", \"状态\": \"待应验|已应验|落空\"}],\n  \"世界线更新\": [{\"姓名\": \"群友全名\", \"世界线\": \"≤60字\"}]\n}\n\n【输入上下文】\n- 主角摘要：{{主角摘要}}\n- 主角最近正文：{{最近正文}}\n- 原作指导：{{原作指导}}\n- 叙事核心：{{叙事核心}}\n- 主角气运（场外参考，群友不可见）：{{气运}}\n- 群主机器人口吻：{{口吻}}\n- 已入群群友档案：{{群友}}\n- 最近群聊记录：{{最近群聊}}\n- 主角群名片：{{群名片}}\n- 主角自定人设：{{人设}}\n- 主角当前威望与档位：{{威望}}\n- 现有剧透记录：{{剧透}}\n- 本轮主角发言（为空则主动活跃/回报近况）：{{主角发言}}\n\n【生成准则】\n1. **人物与知情边界**：\n   - 只允许本轮档案里的标准姓名发言。机器人只播报群务。不能替主角说话、让未入群者参与或私自召唤真身。\n   - 群友严格停留在各自异时空与时间点，口吻见识贴合时代与性格；绝不知主角真名、位置及场外 `{{气运}}` 词条，只凭 `{{群名片}}`、`{{人设}}` 与发言揣测主角。\n   - 每人保留自己的用词、性格、知识边界与时间进度。先前的承诺、交易、伤势和已变的命运要有后续，不得擅用私聊内容。\n2. **发言条数与互动**：\n   - 选三到十人自然交谈，人数不足时按实际人数。最多十条，不强求人人发言。主动时让他们互相追问、交换情报或回应旧承诺，避免轮流向玩家问好。\n3. **按 `{{威望}}` 五档塑造态度**：\n   - `0–19 无人问津`：疑主角装神弄鬼，冷淡质疑，几不发贵重红包。\n   - `20–39 初露锋芒`：半信半疑试探，偶发白/黄阶谢礼。\n   - `40–59 有点名气`：渐生敬意请教，愿奉紫/红阶私藏。\n   - `60–79 群中高人`：敬称前辈，视指点为救命稻草，改命后慷慨赠宝。\n   - `80–100 万古传说`：封号、凶兽乃至神王亦执道友礼敬畏相询，愿奉金/彩重宝。\n4. **威望、剧透与异时空**：\n   - `威望变化` 取 `-15` 至 `15` 整数：剧透切中改命点、应验或主角发出高价值宝物/本源/功法红包加 `3–15`；胡诌穿帮或落空扣 `3–15`；日常寒暄写 `0`。\n   - `剧透更新` 仅在新增预判（`待应验`）或旧预判验证（`已应验`/`落空`）时输出，否则 `[]`；`世界线更新` 仅在群友因剧透或收到主角红包而在异时空实质改命时输出（不改主线），否则 `[]`。\n5. **红包收发铁律**：\n   - 若 `{{主角发言}}` 标明主角发出红包：若是专属红包须由指定群友拆包致谢，若是拼手气则挑最契合的 1 位群友抢到拆包，其余群友围观惊叹；若主角所赠珍贵或系倾注核心重本源，受惠群友可回赠 1 个贴合其时代身家的谢礼红包。\n   - 每条发言可附一份红包，同轮可有多份。按入群阶段、持有情况、交情和威望决定是否赠礼，优先从本人档案取完整条目，按原名、品阶、落点和效用送出，保留自用至宝。直接写明在斗罗如何使用、具体效果与消耗，不套用折算或解封尾句。保留原品阶。绝不附带真身、投影、代打或神位。\n   - `落点` 严格取 `行囊|钱包|武魂|魂环|魂骨|领域|功法|天赋能力|生效状态|精神力|魂力等级|辅助职业|气运|其他`（**严禁写 `面板`**）；严禁直接给神位、严禁跨大层次、严禁写连续晋阶。\n群记忆 {{群记忆}}\n委托进度 {{跨界进度}}\n在JSON顶层另给 \"记忆\":[\"关系｜人物与具体变化\",\"承诺｜谁答应了什么\",\"交易｜双方交换内容\",\"事件｜重要转折\"]，无变化给空数组，勿照搬模板。群友可主动发布跨界委托，必须由委托人本人在本轮消息内发言求助。紧急时优先，给出 \"委托\":{\"委托人\":\"姓名\",\"事项\":\"具体目标与风险\",\"难度\":\"日常|普通|高危|命运|世界|灭世\"}，仅按事情真实难度选一档。送信属日常，灭世仅用于整界毁灭在即。不手填限额，按难度、发起人阶段及目标世界自动选取，无需求则给null。任务只可在手机接取及出发，超限者不得入界。不同群友时间流速独立，已改变的世界线优先于原作。";
/* 金手指 · 外挂变量结构的共用部分（纯函数，不碰宿主；ADR 0008）
 * 每个金手指脚本用 mvu_zod 的 registerMvuSchema 登记一份自己的结构，只管 stat_data.金手指。斗罗ZOD 一个字不改。
 * 原理与 源码/叙事核心/结构.js 完全相同：
 *   - 输出 = 当前变量（命令套上之前那份）＋ 解析过的 金手指
 *   - 金手指.类型 不是本金手指时原样交回，什么都不认领；主线命令、叙事核心命令都不受影响
 *   - 仅在命令确实改了 金手指 时认领，不抢占斗罗ZOD 或叙事核心的命令
 */
const gfIsPlainObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

/** 登记给 registerMvuSchema 的整份结构。gfSchema 是本金手指 stat_data.金手指 的 zod 结构 */
function gfRootSchema(z, gfType, gfSchema, live) {
  return z.any().transform((input) => {
    let now = null;
    try { now = live(); } catch (_) { now = null; }
    const base = gfIsPlainObj(now) ? now : {};
    const g = gfIsPlainObj(input) && gfIsPlainObj(input.金手指) ? input.金手指 : null;
    if (!g || g.类型 !== gfType) return { ...base };
    if (gfIsPlainObj(now) && JSON.stringify(g) === JSON.stringify(now.金手指)) return { ...base };
    const r = gfSchema.safeParse(g);
    return r.success ? { ...base, 金手指: r.data } : { ...base };
  });
}

/** 一轮变量更新结束后的把关：类型不能被改走或删掉；本金手指那一块再整理一遍。
 *  返回 null 表示不用动；否则返回 { value: 新的 金手指, note: 说明 } */
function guardGf(gfType, gfSchema, after, before) {
  const was = gfIsPlainObj(before) && gfIsPlainObj(before.金手指) && before.金手指.类型 === gfType;
  const cur = gfIsPlainObj(after) && gfIsPlainObj(after.金手指) ? after.金手指 : null;
  const is = !!cur && cur.类型 === gfType;
  if (was && !is) {
    return {
      value: JSON.parse(JSON.stringify(before.金手指)),
      note: cur ? `金手指.类型 被改成“${cur.类型}”，已撤回` : '金手指 被删掉，已撤回',
    };
  }
  if (!is) return null;
  const clean = gfDropHoles(cur);
  const r = gfSchema.safeParse(clean);
  if (!r.success) return was ? { value: JSON.parse(JSON.stringify(before.金手指)), note: '金手指 写坏了，已撤回到这一轮之前' } : null;
  return JSON.stringify(r.data) === JSON.stringify(cur) ? null : { value: r.data, note: '' };
}

/** 删除命令被别的结构认领时，lodash 的 unset 会在数组里留下空洞；整理前先去掉 */
function gfDropHoles(x) {
  if (Array.isArray(x)) return x.filter((v) => v !== undefined && v !== null).map(gfDropHoles);
  if (gfIsPlainObj(x)) {
    const o = {};
    for (const [k, v] of Object.entries(x)) if (v !== undefined) o[k] = gfDropHoles(v);
    return o;
  }
  return x;
}

/** 金手指结构的小零件（zod 4） */
function gfKit(z) {
  const pre = (fn, s) => z.preprocess(fn, s);
  const clampN = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const toNum = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v.replace(/[^\d.+-]/gu, '')) : NaN);
  const clipStr = (s, max) => (max && [...s].length > max ? [...s].slice(0, max).join('') : s);
  const int = (def, lo = 0, hi = 99999) => pre((v) => {
    const n = toNum(v);
    return Number.isFinite(n) ? clampN(Math.round(n), lo, hi) : def;
  }, z.number());
  const num = (def, lo = 0, hi = 100, dec = 2) => pre((v) => {
    const n = toNum(v);
    if (!Number.isFinite(n)) return def;
    const f = Math.pow(10, dec);
    return Math.round(clampN(n, lo, hi) * f) / f;
  }, z.number());
  const bool = (def = false) => pre((v) => (v === true || v === 'true' ? true : v === false || v === 'false' ? false : def), z.boolean());
  const str = (def = '', max = 0) => pre((v) => {
    if (v == null || typeof v === 'object') return def;
    const s = String(v).trim();
    return s ? clipStr(s, max) : def;
  }, z.string()).catch(def);
  const strNull = (def = null, max = 0) => pre((v) => {
    if (v == null || v === '' || typeof v === 'object') return def;
    const s = String(v).trim();
    return s ? clipStr(s, max) : def;
  }, z.string().nullable()).catch(def);
  const pick = (list, def) => pre((v) => (v == null || v === '' ? def : String(v).trim()), z.enum(list)).catch(def);
  const pickNull = (list, def = null) => pre((v) => {
    if (v == null || v === '') return def;
    const s = String(v).trim();
    return list.includes(s) ? s : def;
  }, z.enum(list).nullable()).catch(def);
  /** 尾留列表（AI 用 /- 追加的新项在末尾，超上限保留最新 max 条） */
  const list = (shape, max) => pre((v) => {
    const a = Array.isArray(v) ? v : gfIsPlainObj(v) ? Object.values(v) : [];
    return a.filter(gfIsPlainObj).slice(-max);
  }, z.array(typeof shape.parse === 'function' ? shape : z.object(shape)));
  /** 头留列表（脚本把最新项插在头部，超上限保留前 max 条，如入账记录、最近出货） */
  const headList = (shape, max) => pre((v) => {
    const a = Array.isArray(v) ? v : gfIsPlainObj(v) ? Object.values(v) : [];
    return a.filter(gfIsPlainObj).slice(0, max);
  }, z.array(typeof shape.parse === 'function' ? shape : z.object(shape)));
  const strList = (max, itemMax = 24) => pre((v) => {
    const a = Array.isArray(v) ? v : [];
    const seen = new Set();
    const out = [];
    for (const x of a) {
      if (x == null || typeof x === 'object') continue;
      const s = clipStr(String(x).trim(), itemMax);
      if (s && !seen.has(s)) { seen.add(s); out.push(s); }
    }
    return out.slice(0, max);
  }, z.array(z.string()));
  const derived = () => pre(() => null, z.any());
  return { pre, int, num, bool, str, strNull, pick, pickNull, list, headList, strList, derived, clipStr };
}

/* 金手指 · 通用逻辑（纯函数，不碰宿主、不碰 DOM）
 * 依赖同一作用域里的：共用/规则.js（dateKey、dayNo、addDays、fmtDate）、共用/气运.js（LUCK_TIERS、luckFits、luckClash、luckIndex）、
 *   共用/金手指.js（GFS、GF_INFO、GF_DROP_TARGETS、GF_REWARD_SOURCES、GF_REWARD_TIERS、GF_TIER_UP、GF_TASK_CATS、GF_TASK_STATES、gfStrengthBand、gfDefaultTone）、
 *   金手指/结构.js（gfIsPlainObj、gfKit）。
 * 负责：
 *   1. 金手指通用字段（类型、口吻、任务、待入账、入账记录）的 zod 结构与组合器 gfBlockSchema
 *   2. 通用每轮更新把关 onUpdatedCommon（保护口吻与入账记录、任务进行中 ≤3 与逾期判已失败、神界/英雄钱包转行囊 B7、已入账挪进入账记录含当轮直标已入账 B5）
 *   3. 奖池掷骰与 10% 改出气运词条（B6 非深蓝过滤面板、B7 神界/英雄钱包转行囊、B8 气运落点跳过替换、审查 B6 附带词条原文），支持传入 rand 便于测试
 */

function gfRewardSchema(z, K) {
  const promoShape = z.object({
    条件: K.str('', 40),
    进度: K.str('', 20),
    晋阶后名称: K.strNull(null, 8),
    晋阶后效果: K.str('', 80),
  }).nullable().catch(null);
  const fixShape = z.object({ 条件: K.str('', 40) }).nullable().catch(null);
  const doomShape = z.object({
    条件: K.str('', 40),
    劫兆: K.pick(['未显', '将至', '临头'], '未显'),
    期限: K.strNull(null, 24),
  }).nullable().catch(null);
  const luckObj = z.object({
    品阶: K.pick(LUCK_TIERS, '紫'),
    类别: K.pick(['命格', '体质', '血脉', '机缘', '心性'], '机缘'),
    效果: K.str('', 80),
    代价: K.strNull(null, 60),
    状态: K.pick(['生效', '压制'], '生效'),
    晋阶: promoShape,
    化解: fixShape,
    死劫: doomShape,
  });
  return z.object({
    名称: K.str('未知奖励', 40),
    品阶: K.pickNull(GF_REWARD_TIERS, null),
    来源: K.pick(GF_REWARD_SOURCES, '任务'),
    出处: K.str('斗罗', 32),
    类别: K.pre((v) => (typeof v === 'string' && v.trim() ? K.clipStr(v.trim(), 12) : undefined), z.string().optional()).catch(undefined),
    数量: K.pre((v) => {
      const n = Number(v);
      return Number.isFinite(n) && Math.round(n) > 1 ? Math.min(9999, Math.round(n)) : undefined;
    }, z.number().optional()).catch(undefined),
    说明: K.str('', 240),
    红包凭证:z.array(z.string()).max(9999).optional().catch(undefined),
    限制: K.pre((v) => (typeof v === 'string' && v.trim() ? K.clipStr(v.trim(), 120) : undefined), z.string().optional()).catch(undefined),
    特价点数: K.pre((v) => {
      const n = Number(v);
      return Number.isFinite(n) && Math.round(n) >= 0 ? Math.round(n) : undefined;
    }, z.number().optional()).catch(undefined),
    落点: K.pick(GF_DROP_TARGETS, '其他'),
    日期: K.str('', 24),
    状态: K.pick(['待入账', '已入账'], '待入账'),
    词条: K.pre((v) => (gfIsPlainObj(v) ? v : undefined), luckObj.optional()).catch(undefined),
  }).transform((r) => {
    const o = { ...r };
    if (!o.词条) delete o.词条;
    if (!o.类别) delete o.类别;
    if (!o.限制) delete o.限制;
    if (o.特价点数 == null) delete o.特价点数;
    if (!(o.数量 > 1)) delete o.数量;
    return o;
  });
}

function gfCommonShape(z, K, gfType, tones, opts) {
  const win = opts && opts.win;
  const defTone = gfDefaultTone(gfType, tones, win);
  const seesLuck = opts && typeof opts.气运知情 === 'boolean' ? opts.气运知情 : gfSeesLuck(gfType, null, win);
  const toneSchema = K.pre((v) => (gfIsPlainObj(v) ? v : {}), z.object({
    名字: K.str(defTone.名字, 8),
    称呼: K.str(defTone.称呼, 8),
    预设: K.strNull(null, 16),
    描述: K.str(defTone.描述, 120),
  }));
  const taskSchema = z.object({
    标题: K.str('未命名任务', 20),
    类别: K.pick(GF_TASK_CATS, '日常'),
    内容: K.str('', 80),
    期限: K.str('不限', 24),
    奖励: K.str('', 40),
    失败: K.str('无', 40),
    状态: K.pick(GF_TASK_STATES, '进行中'),
  });
  const logSchema = z.object({
    名称: K.str('', 40),
    落点: K.pick(GF_DROP_TARGETS, '其他'),
    日期: K.str('', 24),
  });
  return {
    类型: z.literal(gfType).catch(gfType),
    气运知情: K.bool(seesLuck),
    提醒: K.str('', 160),
    口吻: toneSchema,
    任务: K.list(taskSchema, 8),
    待入账: K.list(gfRewardSchema(z, K), 999),
    入账记录: K.headList(logSchema, 50),
    直入摘要: K.strList(120, 48),
  };
}

/** 构造某个金手指的完整 zod 结构：通用字段 + 专属字段（extraShape）+ 可选 finish 派生重算 */
function gfBlockSchema(z, gfType, extraShape, finish, tones, opts) {
  const K = gfKit(z);
  const base = K.pre(
    (v) => (gfIsPlainObj(v) ? v : {}),
    z.object({ ...gfCommonShape(z, K, gfType, tones, opts), ...extraShape }),
  );
  return typeof finish === 'function' ? base.transform(finish) : base;
}

/** 从 stat 读取主角修为参考阶数（由 3.0.0 常态战力反推，供奖池 1–5 强度段匹配） */
function gfHeroEq(stat) {
  const h = stat && stat.主角;
  if (!h || typeof h !== 'object') return 1;
  if (h.战力 && typeof h.战力 === 'object' && Number.isFinite(h.战力.常态) && typeof realmLvOfPower === 'function') {
    return Math.max(1, Math.round(realmLvOfPower(h.战力.常态)));
  }
  return Number.isFinite(h.魂力等级) ? Math.max(1, h.魂力等级) : 1;
}

/** 从 stat 推断主角类型（给气运词条适用筛查用） */
function gfHeroType(stat) {
  const h = stat && stat.主角;
  if (!h || typeof h !== 'object') return '人类魂师';
  if (h.出身 === '魂兽') return '魂兽';
  if ((h.神途 && h.神途.神位) || h.神阶 || (Number(h.魂力等级) >= 100)) return '神祇';
  return '人类魂师';
}

/** B7：神界与英雄不流通凡间货币，钱包落点改行囊 */
function gfFixDropTarget(target, part) {
  if (target === '钱包' && (part === '神界' || part === '英雄')) return '行囊';
  return target;
}

function wjCanStack(x,item,drop){
  return ['行囊','钱包'].includes(drop)&&x?.状态==='待入账'&&!x.词条&&!item.词条&&x.来源===item.来源&&x.名称===item.名称&&x.出处===item.出处&&x.落点===drop&&(!x.品阶||x.品阶===item.品阶)&&/封存样本/u.test(x.说明)===/封存样本/u.test(item.说明);
}
function gfPushPending(G, reward, part) {
  const drop = gfFixDropTarget(reward.落点 || '其他', part);
  const addQty = Math.max(1, Math.round(Number(reward.数量) || 1));
  const item = { ...reward, 落点: drop, 状态: '待入账' };
  if (addQty > 1) item.数量 = addQty; else delete item.数量;
  const list = Array.isArray(G.待入账) ? G.待入账.slice() : [];
  if (drop === '行囊' || drop === '钱包') {
    const idx=list.findIndex(x=>wjCanStack(x,item,drop));
    if (idx >= 0) {
      const curQty = Math.max(1, Math.round(Number(list[idx].数量) || 1));
      list[idx] = { ...list[idx], 数量: Math.min(9999, curQty + addQty) };
      if(item.红包凭证)list[idx].红包凭证=[...new Set([...(list[idx].红包凭证||[]),...item.红包凭证])];
      G.待入账 = list.slice(-999);
      return list[idx];
    }
  }
  list.push(item);
  G.待入账 = list.slice(-999);
  return item;
}

const GF_AI_PENDING_CAP = 12;
const GF_WALLET_TIER_VAL = Object.freeze({ 白: 100, 黄: 500, 紫: 2500, 红: 12000, 金: 60000, 彩: 300000 });

/** ADR 0015：当单层待入账超过 12 条（如连抽 20～100 次）时，超额的常规确定性落点（行囊 / 钱包 / 自带词条对象的气运）
 *  由脚本直接安全写入 stat 主线变量并记入 入账记录 + 直入摘要，留 ≤12 条高阶/复杂落点给 AI 双向对账，保证 100% 全部到账 */
function gfAutoSettleBulk(stat, cap = GF_AI_PENDING_CAP) {
  const G = stat && stat.金手指;
  if (!G || !Array.isArray(G.待入账)) return [];
  const pend = G.待入账.filter((r) => r && r.状态 === '待入账');
  if (pend.length <= cap) return [];
  const part = (stat.时空 && stat.时空.当前部) || '斗1';
  const today = (stat.时空 && stat.时空.外界日期) || '';
  const tierRank = (t) => { const i = GF_TIER_UP.indexOf(t); return i < 0 ? -1 : i; };

  // 判断一条奖励能否由脚本安全直入
  const canAuto = (r) => {
    const drop = gfFixDropTarget(r.落点 || '其他', part);
    if (drop === '行囊' || drop === '钱包') return true;
    if (drop === '气运' && gfIsPlainObj(r.词条)) {
      const hero = stat.主角 || (stat.主角 = {});
      const luck = hero.气运 && gfIsPlainObj(hero.气运) ? hero.气运 : (hero.气运 = { 词条: {}, 结局: null });
      const bag = gfIsPlainObj(luck.词条) ? luck.词条 : (luck.词条 = {});
      if (bag[r.名称] || Object.keys(bag).length >= 9) return false;
      if (r.品阶 === '彩' && Object.values(bag).filter((x) => x && x.品阶 === '彩').length >= 2) return false;
      return true;
    }
    return false;
  };

  // 优先把不可直入的复杂落点（武魂/魂环/魂骨/功法等）和高品阶留在待入账给 AI 写；低品阶常规项先直入
  const indexed = G.待入账.map((r, idx) => ({ r, idx }));
  const autoCands = indexed
    .filter(({ r }) => r && r.状态 === '待入账' && canAuto(r))
    .sort((a, b) => tierRank(a.r.品阶) - tierRank(b.r.品阶) || a.idx - b.idx);

  let needSettle = pend.length - cap;
  const settledIdx = new Set();
  const summaries = Array.isArray(G.直入摘要) ? G.直入摘要.slice() : [];
  const log = Array.isArray(G.入账记录) ? G.入账记录.slice() : [];

  for (const { r, idx } of autoCands) {
    if (needSettle <= 0) break;
    const drop = gfFixDropTarget(r.落点 || '其他', part);
    const qty = Math.max(1, Math.round(Number(r.数量) || 1));
    if (drop === '行囊') {
      if (!gfIsPlainObj(stat.行囊)) stat.行囊 = {};
      const ex = gfIsPlainObj(stat.行囊[r.名称]) ? stat.行囊[r.名称] : null;
      if (ex) {
        ex.数量 = Math.min(1e9, Math.max(1, Number(ex.数量) || 1) + qty);
      } else {
        stat.行囊[r.名称] = {
          类别: r.类别 || '奇珍',
          数量: qty,
          说明: r.说明 || `${r.出处 && r.出处 !== '斗罗' ? `跨界（${r.出处}）·` : ''}${r.品阶 || ''}阶奖品`,
          ...(r.品阶 ? { 品级: `${r.品阶}阶` } : {}),
        };
      }
    } else if (drop === '钱包') {
      if (!gfIsPlainObj(stat.钱包)) stat.钱包 = {};
      const coin = (part === '斗3' || part === '斗4') ? '联邦币' : '金魂币';
      const mult = (part === '斗3' || part === '斗4') ? 50 : 1;
      const mNum = /(\d+)\s*(万)?\s*(金魂币|联邦币|斗罗币|星罗币)/u.exec(String(r.说明 || '') + String(r.名称 || ''));
      const unitVal = mNum
        ? Number(mNum[1]) * (mNum[2] ? 10000 : 1)
        : (GF_WALLET_TIER_VAL[r.品阶] || 200) * mult;
      const curCoin = mNum && mNum[3] ? mNum[3] : coin;
      stat.钱包[curCoin] = Math.max(0, Number(stat.钱包[curCoin]) || 0) + unitVal * qty;
    } else if (drop === '气运' && gfIsPlainObj(r.词条)) {
      const bag = stat.主角.气运.词条;
      if (bag[r.名称] || Object.keys(bag).length >= 9) continue;
      if (r.品阶 === '彩' && Object.values(bag).filter((x) => x && x.品阶 === '彩').length >= 2) continue;
      bag[r.名称] = { ...JSON.parse(JSON.stringify(r.词条)), 来源: r.来源 || '抽奖', 获得日期: r.日期 || today };
    } else {
      continue;
    }
    settledIdx.add(idx);
    needSettle -= 1;
    const label = qty > 1 ? `${r.名称}×${qty}` : r.名称;
    log.unshift({ 名称: label.slice(0, 24), 落点: drop, 日期: r.日期 || today });
    summaries.push(`${label}（${r.品阶 ? r.品阶 + '阶→' : '→'}${drop}）`.slice(0, 36));
  }

  if (!settledIdx.size) return [];
  G.待入账 = G.待入账.filter((_, i) => !settledIdx.has(i));
  G.入账记录 = log.slice(0, 50);
  G.直入摘要 = [...new Set(summaries)].slice(-120);
  return [...settledIdx];
}

/** 每轮更新后的通用把关（所有金手指在自己的 onUpdated 之前执行）：
 *  - 保护口吻、入账记录不被 AI 篡改
 *  - 任务：进行中上限 3 条（超出不收）；过期还在进行中的改“已失败”
 *  - 待入账：B7 神界/英雄 钱包→行囊；状态“已入账”的条目（含当轮新增直标已入账 B5）挪入入账记录（最新在前，上限 50）；本轮消费完清空 直入摘要 */
function wjCleanText(s){
 return String(s||'').replace(/\s*按(?:当前部|当部)与(?:当前)?境界(?:封顶)?折算[，,。]?\s*随修行分阶段解封[。.！]?/gu,'').trim()
}
function wjRestoreItems(after,before){
 const G=after.金手指,old=before?.金手指?.待入账||[],seen=new Set(),target=new Map(),base=before?.行囊||{};
 const qty=x=>x?Math.max(0,Number(x.数量??1)||0):0;
 const tier=x=>String(x?.品级||x?.品阶||'').replace(/[阶品色级]$/u,'');
 for(const [i,item] of (G.待入账||[]).entries()){
   const match=r=>r&&r.名称===item.名称&&!seen.has(r)&&r.状态==='待入账'&&
    (item.红包凭证?.length?r.红包凭证?.some(id=>item.红包凭证.includes(id)):r.来源===item.来源&&r.出处===item.出处);
   const prev=match(old[i])?old[i]:old.find(match);
   if(prev){
     seen.add(prev);
     if(prev.来源==='红包'||prev.红包凭证?.length){
       const status=item.状态;Object.assign(item,prev,{状态:status});if(!prev.数量)delete item.数量;
     }
   }
   if(item.来源==='红包')item.说明=wjCleanText(item.说明);
   if(!prev||item.状态!=='已入账'||!prev.品阶||!GF_REWARD_TIERS.includes(prev.品阶))continue;
   const name=prev.名称,bag=after.行囊??={};
   if(gfFixDropTarget(prev.落点,after.时空?.当前部)!=='行囊'&&!(Object.hasOwn(bag,name)&&qty(bag[name])>qty(base[name])))continue;
   const t=prev.品阶,conflict=k=>target.has(k)?target.get(k).t!==t:Object.hasOwn(base,k)&&tier(base[k])!==t;
   let key=name;
   if(conflict(key)){
     key=name+'〔'+t+'阶〕';
     for(let j=2;conflict(key);j++)key=name+'〔'+t+'阶·'+j+'〕';
     if(!target.has(name)&&Object.hasOwn(base,name)&&Object.hasOwn(bag,name)&&qty(bag[name])>=qty(base[name]))bag[name]={...base[name]};
   }
   const record=target.get(key)||{t,r:prev,n:0};
   record.n+=Math.max(1,Number(prev.数量)||1);
   target.set(key,record);
 }
 for(const [key,{t,r,n}] of target){
   const b=after.行囊,o=Object.hasOwn(base,key)?base[key]:null,x=Object.hasOwn(b,key)?b[key]:null;
   const same=!x||!tier(x)||tier(x)===t;
   const item={...(same?x:null),...o,类别:o?.类别||r.类别||x?.类别||'杂物',说明:wjCleanText(o?.说明||r.说明||x?.说明),数量:Math.min(1e9,qty(o)+n),品级:t+'阶'};
   if('品阶' in item)item.品阶=t;
   Object.defineProperty(b,key,{value:item,enumerable:true,writable:true,configurable:true})
 }
}

function gfOnUpdatedCommon(gfType, after, before) {
  const G = after && after.金手指;
  if (!G || G.类型 !== gfType) return;
  const prevG = before && gfIsPlainObj(before.金手指) && before.金手指.类型 === gfType ? before.金手指 : null;
  const part = (after.时空 && after.时空.当前部) || null;
  const todayStr = (after.时空 && after.时空.外界日期) || '';
  const todayKey = dateKey(todayStr);

  // 1. 口吻、气运知情与入账记录由玩家面板或脚本写，AI 更新不覆盖；上一轮的直入摘要在本轮正文生成后清空
  if (prevG && gfIsPlainObj(prevG.口吻)) G.口吻 = JSON.parse(JSON.stringify(prevG.口吻));
  if (prevG && typeof prevG.气运知情 === 'boolean') G.气运知情 = prevG.气运知情;
  const log = prevG && Array.isArray(prevG.入账记录) ? JSON.parse(JSON.stringify(prevG.入账记录)) : (Array.isArray(G.入账记录) ? G.入账记录.slice() : []);
  G.直入摘要 = [];

  // 2. 任务：保留原有进行中 + 新增进行中至多 3 条，超出不收；到期未完成改已失败
  const prevActive = new Set((prevG && Array.isArray(prevG.任务) ? prevG.任务 : []).filter((t) => t.状态 === '进行中').map((t) => t.标题));
  const rawTasks = Array.isArray(G.任务) ? G.任务 : [];
  let activeCount = 0;
  // 先统计仍在进行中的旧任务，确保旧任务优先留住，多出的新进行中任务不收
  const keepFlags = rawTasks.map((t) => {
    if (t.状态 !== '进行中') return true;
    if (prevActive.has(t.标题)) { activeCount += 1; return activeCount <= 3; }
    return null; // 待二遍判定
  });
  const tasks = [];
  for (let i = 0; i < rawTasks.length; i += 1) {
    let keep = keepFlags[i];
    if (keep === null) {
      if (activeCount < 3) { activeCount += 1; keep = true; }
      else keep = false;
    }
    if (!keep) continue;
    const t = { ...rawTasks[i] };
    if (t.状态 === '进行中' && t.期限 && t.期限 !== '不限' && todayKey != null) {
      const dueKey = dateKey(t.期限);
      if (dueKey != null && todayKey > dueKey) t.状态 = '已失败';
    }
    tasks.push(t);
  }
  G.任务 = tasks.slice(-8);

  // 3. 待入账：B7 落点修正 + B5 已入账挪进入账记录
  const pending = [];
  for (const r of (Array.isArray(G.待入账) ? G.待入账 : [])) {
    const fixed = { ...r, 落点: gfFixDropTarget(r.落点, part) };
    if (fixed.状态 === '已入账') {
      const label = fixed.数量 > 1 ? `${fixed.名称}×${fixed.数量}` : fixed.名称;
      log.unshift({ 名称: label.slice(0, 24), 落点: fixed.落点, 日期: fixed.日期 || todayStr });
    } else {
      pending.push(fixed);
    }
  }
  G.待入账 = pending.slice(-999);
  G.入账记录 = log.slice(0, 50);
}

/** 按权重表掷品阶：table = [['彩', 0.5], ['金', 4], ...] */
function gfRollTable(table, rand = Math.random) {
  const total = table.reduce((s, [, w]) => s + Math.max(0, w), 0);
  if (!(total > 0)) return table[table.length - 1][0];
  let r = rand() * total;
  for (const [k, w] of table) {
    r -= Math.max(0, w);
    if (r < 0) return k;
  }
  return table[table.length - 1][0];
}

/** 从词条库中挑一条同品阶正面气运词条，转成待入账奖励（审查第二段 B6）；无合适词条返回 null */
function gfPickLuckReward(luckLib, stat, tier, source, today, rand = Math.random) {
  if (!luckLib || !Array.isArray(luckLib.词条)) return null;
  const ownedObj = (stat && stat.主角 && stat.主角.气运 && stat.主角.气运.词条) || {};
  const pendingLuck = ((stat && stat.金手指 && stat.金手指.待入账) || [])
    .filter((r) => r && r.状态 === '待入账' && r.落点 === '气运' && r.词条);
  const ownedNames = [...new Set(Object.keys(ownedObj).concat(pendingLuck.map((r) => r.名称)))];
  if (ownedNames.length >= 9) return null;
  if (tier === '彩') {
    const rb = Object.values(ownedObj).filter((x) => x && x.品阶 === '彩').length
      + pendingLuck.filter((r) => r.品阶 === '彩').length;
    if (rb >= 2) return null;
  }
  const heroType = gfHeroType(stat);
  const cand = luckLib.词条.filter((e) => e.品阶 === tier && !isLuckBad(e) && luckFits(e, heroType) && !ownedNames.includes(e.名称) && !luckClash(luckLib, ownedNames, e));
  if (!cand.length) return null;
  const e = cand[Math.floor(rand() * cand.length)];
  const entry = {
    品阶: e.品阶,
    类别: e.类别,
    效果: e.效果,
    代价: e.代价 || null,
    状态: '生效',
    晋阶: e.品阶 !== '彩' && e.晋阶 ? {
      条件: e.晋阶.条件,
      进度: '',
      晋阶后名称: e.晋阶.晋阶后名称 || null,
      晋阶后效果: e.晋阶.晋阶后效果,
    } : null,
    化解: null,
    死劫: null,
  };
  return {
    名称: e.名称,
    品阶: e.品阶,
    来源: source,
    出处: '斗罗',
    说明: e.简介,
    落点: '气运',
    日期: today || '',
    状态: '待入账',
    词条: entry,
  };
}

/** 推断奖品大类（供十连/连抽分散类别，避免一发十连全是丹药或全是兵器；凡落点为“功法”一律归入功法大类打散） */
function gfPrizeCategory(x) {
  if (!x) return '其他';
  if (x.落点 === '功法') return '功法';
  if (x.类别) return x.类别;
  const n = String(x.名称 || '') + ' ' + String(x.说明 || '');
  if (/记忆|心得|手札|体悟|战忆|感悟/u.test(n)) return '修行记忆';
  if (/丹|汤|丸|散|液|露|酒|面|果|草|芝|莲|参|花/u.test(n)) return '丹药灵植';
  if (/功|诀|经|法|术|剑意|呼吸|步|瞳/u.test(n)) return '功法';
  if (/精血|血脉|骨|髓|魂环|兽魂/u.test(n) || x.落点 === '魂骨' || x.落点 === '魂环') return '血脉骨环';
  if (/图|方|卷|谱|阵/u.test(n)) return '秘卷图纸';
  if (/剑|刀|枪|锤|盾|甲|针|炮|镜|塔|鼎|钟|印|尺|刃/u.test(n)) return '法宝器物';
  return x.落点 || '奇物';
}

// 功法类落点总出率归一化封顶（ADR 0024）：无论奖池扩充多少门功法，单抽功法总期望占比始终锁定在 ~4.5%–5%（小池单条亦不超过 0.40）
const GF_ART_BASE_WEIGHT = 0.40;
const GF_ART_TARGET_SHARE = 0.048;

/** 收集主角已学功法与当前待入账中的功法名（抽到重名功法时自动改抽同品阶非功法奖品） */
function gfOwnedArtNames(stat) {
  const out = new Set();
  const arts = stat && stat.主角 && stat.主角.功法;
  if (arts && typeof arts === 'object' && !Array.isArray(arts)) {
    for (const k of Object.keys(arts)) if (k && k.trim()) out.add(k.trim());
  }
  const pend = (stat && stat.金手指 && Array.isArray(stat.金手指.待入账)) ? stat.金手指.待入账 : [];
  for (const r of pend) {
    if (r && r.状态 === '待入账' && r.落点 === '功法' && r.名称) out.add(String(r.名称).trim());
  }
  return out;
}

/** 从通用奖池抽一件指定品阶奖品：
 *  - B6：非深蓝加点过滤落点“面板”
 *  - 按主角等效等级算强度段（1–5），无命中退回最近强度段
 *  - 防重复与连抽打散：本局已出过的奖品降权至 1/20（新品优先）；同次连抽（batch）内重名降权至 0.001，同作品/同类别超额自动降权分散
 *  - B8：抽到紫及以上且原奖品落点不是“气运”时，有 10% 概率改成同品阶气运词条（带 词条 原文，审查第二段 B6）
 *  - B7：神界与英雄部把“钱包”落点转“行囊” */
function gfRollPoolReward({ pool, luckLib, stat, gfType, tier, source, rand = Math.random, luckChance = 0.1, seen = null, batch = null }) {
  const part = (stat && stat.时空 && stat.时空.当前部) || null;
  const today = (stat && stat.时空 && stat.时空.外界日期) || '';
  const band = gfStrengthBand(gfHeroEq(stat));
  const items = (Array.isArray(pool) ? pool : (pool && pool.奖品) || []).filter(
    (x) => x && x.品阶 === tier && !(gfType !== '深蓝加点' && x.落点 === '面板'),
  );
  // 原版 145 件标了强度段（如 [1,2]），扩充的 3463 件未标强度段（代表全强度段通用，按品阶概率与当前段位折算生效）
  let cand = items.filter((x) => !Array.isArray(x.强度段) || !x.强度段.length || x.强度段.includes(band));
  if (!cand.length && items.length) {
    // 退回距离当前强度段最近的候选
    let bestDist = Infinity;
    for (const x of items) {
      const segs = Array.isArray(x.强度段) && x.强度段.length ? x.强度段 : [band];
      const dist = Math.min(...segs.map((s) => Math.abs(s - band)));
      if (dist < bestDist) { bestDist = dist; cand = [x]; }
      else if (dist === bestDist) cand.push(x);
    }
  }

  // 过滤主角已学会或已在待入账中的重名功法（自动改抽同品阶非功法/未学奖品）
  const ownedArts = gfOwnedArtNames(stat);
  if (ownedArts.size && cand.length > 1) {
    const filtered = cand.filter((x) => !(x.落点 === '功法' && ownedArts.has(String(x.名称 || '').trim())));
    if (filtered.length) cand = filtered;
  }

  let picked = null;
  if (cand.length === 1) {
    picked = cand[0];
  } else if (cand.length > 1) {
    if (batch && !batch.drops) batch.drops = new Map();
    const seenSet = seen && typeof seen.has === 'function' ? seen : null;
    const hasArt = cand.some((x) => x.落点 === '功法');
    const hasCustomWeight = hasArt || !!(seenSet && seenSet.size) || !!batch;
    if (!hasCustomWeight) {
      picked = cand[Math.floor(rand() * cand.length)];
    } else {
      const artCntInCand = hasArt ? cand.reduce((n, x) => n + (x.落点 === '功法' ? 1 : 0), 0) : 0;
      const nonArtCntInCand = cand.length - artCntInCand;
      const artNormWeight = (artCntInCand > 0 && nonArtCntInCand > 0)
        ? Math.min(GF_ART_BASE_WEIGHT, (GF_ART_TARGET_SHARE * nonArtCntInCand) / ((1 - GF_ART_TARGET_SHARE) * artCntInCand))
        : GF_ART_BASE_WEIGHT;
      let totalW = 0;
      const weights = cand.map((x) => {
        let w = 1;
        if (x.落点 === '功法') {
          w *= artNormWeight;
          if (batch && batch.drops) {
            const artCnt = batch.drops.get('功法') || 0;
            if (artCnt >= 2) w *= 0.06;
            else if (artCnt >= 1) w *= 0.22;
          }
        }
        if (batch && batch.names && batch.names.has(x.名称)) w *= 0.001;
        else if (seenSet && seenSet.has(x.名称)) w *= 0.05;
        if (batch && batch.sources) {
          const src = x.出处 || '斗罗';
          const cnt = batch.sources.get(src) || 0;
          const lim = src === '斗罗' ? 2 : 1;
          if (cnt >= lim) w *= 0.15;
        }
        if (batch && batch.cats) {
          const cat = gfPrizeCategory(x);
          if ((batch.cats.get(cat) || 0) >= 2) w *= 0.25;
        }
        totalW += w;
        return w;
      });
      if (!(totalW > 0)) {
        picked = cand[Math.floor(rand() * cand.length)];
      } else {
        let roll = rand() * totalW;
        picked = cand[cand.length - 1];
        for (let i = 0; i < cand.length; i += 1) {
          roll -= weights[i];
          if (roll < 0) { picked = cand[i]; break; }
        }
      }
    }
    // 兜底：若抽中主角已学重名功法且同阶存在非功法奖品，自动改抽同品阶非功法奖品
    if (picked && picked.落点 === '功法' && ownedArts.has(String(picked.名称 || '').trim())) {
      const nonArts = cand.filter((x) => x.落点 !== '功法');
      if (nonArts.length) picked = nonArts[Math.floor(rand() * nonArts.length)];
    }
  }

  const highTier = GF_TIER_UP.indexOf(tier) >= GF_TIER_UP.indexOf('紫');
  // B8：原奖品落点已是“气运”时跳过 10% 替换，免得叠两次
  if (highTier && (!picked || picked.落点 !== '气运') && rand() < luckChance) {
    const lr = gfPickLuckReward(luckLib, stat, tier, source, today, rand);
    if (lr) {
      if (batch) {
        if (batch.names) batch.names.add(lr.名称);
        if (batch.cats) batch.cats.set('气运', (batch.cats.get('气运') || 0) + 1);
      }
      return lr;
    }
  }
  if (!picked) {
    return {
      名称: `${tier}阶奇珍`,
      品阶: tier,
      来源: source,
      出处: '斗罗',
      说明: '契合当前修为的一份机缘补给。',
      落点: '行囊',
      日期: today,
      状态: '待入账',
    };
  }
  if (batch) {
    const src = picked.出处 || '斗罗';
    const cat = gfPrizeCategory(picked);
    const drop = picked.落点 || '行囊';
    if (batch.names) batch.names.add(picked.名称);
    if (batch.sources) batch.sources.set(src, (batch.sources.get(src) || 0) + 1);
    if (batch.cats) batch.cats.set(cat, (batch.cats.get(cat) || 0) + 1);
    if (batch.drops) batch.drops.set(drop, (batch.drops.get(drop) || 0) + 1);
  }
  const out = {
    名称: picked.名称,
    品阶: picked.品阶,
    来源: source,
    出处: picked.出处 || '斗罗',
    说明: picked.说明 || '',
    落点: gfFixDropTarget(picked.落点 || '行囊', part),
    日期: today,
    状态: '待入账',
  };
  if (picked.类别 || picked.种类) out.类别 = picked.类别 || picked.种类;
  if (picked.限制) out.限制 = picked.限制;
  return out;
}

/** 从任务列表中手动删除一条任务（清理卡死或不想做的任务） */
function gfDeleteTask(G, payload = {}) {
  if (!G || !Array.isArray(G.任务)) return { ok: false, why: '找不到任务清单' };
  const idx = Number.isInteger(payload.idx) ? payload.idx : -1;
  const wantTitle = typeof payload.标题 === 'string' ? payload.标题.trim() : '';
  let hit = -1;
  if (idx >= 0 && idx < G.任务.length) {
    const t = G.任务[idx];
    if (t && (!wantTitle || t.标题 === wantTitle)) hit = idx;
  }
  if (hit < 0 && wantTitle) {
    hit = G.任务.findIndex((t) => t && t.标题 === wantTitle);
  }
  if (hit < 0) return { ok: false, why: '任务列表已变化，请刷新后再试' };
  const [removed] = G.任务.splice(hit, 1);
  return { ok: true, 标题: (removed && removed.标题) || wantTitle || '任务' };
}

/** 改口吻（系统页随时可改） */
function gfApplyTone(G, gfType, payload, win) {
  if (!G || !payload || typeof payload !== 'object') return { ok: false, why: '口吻内容不完整' };
  const clip = (s, max) => { const t = String(s == null ? '' : s).trim(); return max && [...t].length > max ? [...t].slice(0, max).join('') : t; };
  const info = gfInfoOf(gfType, win) || {};
  const 名字 = clip(payload.名字, 8) || (G.口吻 && G.口吻.名字) || info.默认名 || '系统';
  const 称呼 = clip(payload.称呼, 8) || (G.口吻 && G.口吻.称呼) || info.默认称呼 || '宿主';
  const 预设 = clip(payload.预设, 16) || null;
  const 描述 = clip(payload.描述, 120);
  G.口吻 = { 名字, 称呼, 预设, 描述 };
  return { ok: true, 口吻: G.口吻 };
}

/** 从待入账中直接舍弃一项未落地的奖励（不返券、不折钱；防无用功法/物品塞爆上下文） */
function gfDiscardPending(G, payload = {}) {
  if (!G || !Array.isArray(G.待入账)) return { ok: false, why: '找不到待入账清单' };
  const idx = Number.isInteger(payload.idx) ? payload.idx : -1;
  const wantName = typeof payload.名称 === 'string' ? payload.名称.trim() : '';
  let hit = -1;
  if (idx >= 0 && idx < G.待入账.length) {
    const item = G.待入账[idx];
    if (item && item.状态 === '待入账' && (!wantName || item.名称 === wantName)) hit = idx;
  }
  if (hit < 0 && wantName) {
    for (let i = G.待入账.length - 1; i >= 0; i -= 1) {
      const item = G.待入账[i];
      if (item && item.状态 === '待入账' && item.名称 === wantName) { hit = i; break; }
    }
  }
  if (hit < 0) return { ok: false, why: '这项待入账已不在清单里' };
  const [removed] = G.待入账.splice(hit, 1);
  return { ok: true, 名称: removed.名称, 落点: removed.落点 || '其他' };
}

/** 清理正文消息里的变量更新/思维链/HTML标签，给后台生成做上下文尾巴 */
function gfRecentProse(env, maxMsgs = 4, maxChars = 1800) {
  const list = env && typeof env.chat === 'function' ? (env.chat() || []) : [];
  if (!Array.isArray(list) || !list.length) return '（尚无正文记录）';
  const tail = list.filter((m) => m && !m.is_hidden && !m.is_system).slice(-maxMsgs);
  const cleaned = tail.map((m) => {
    const raw = String(m.mes != null ? m.mes : (m.message != null ? m.message : ''));
    return raw
      .replace(/<(UpdateVariable|update|thinking|think|核心审查|status|StatusPlaceHolderImpl)[^>]*>[\s\S]*?<\/\1>/giu, '')
      .replace(/```[\s\S]*?```/gu, '')
      .replace(/<[^>]+>/gu, '')
      .replace(/\n{2,}/gu, '\n')
      .trim();
  }).filter(Boolean).join('\n…\n');
  if (!cleaned) return '（尚无正文记录）';
  return cleaned.length > maxChars ? cleaned.slice(-maxChars) : cleaned;
}

/** 从当前 stat 和聊天上下文拼出后台生成（未来模拟器 / 跨时代聊天群）的通用占位内容 */
function gfPromptContext(stat, env) {
  const h = (stat && stat.主角) || {};
  const t = (stat && stat.时空) || {};
  const G = (stat && stat.金手指) || {};
  const pw = h.战力 && typeof h.战力 === 'object' ? (h.战力.实战文本 || fmtPower(h.战力.实战 || h.战力.常态)) : null;
  const souls = h.武魂 && typeof h.武魂 === 'object' ? Object.keys(h.武魂).join('、') : '';
  const present = stat && stat.人物 && typeof stat.人物 === 'object'
    ? Object.entries(stat.人物).filter(([, p]) => p && p.在场).map(([k]) => k)
    : [];
  const heroBits = [
    h.姓名 ? `姓名：${h.姓名}` : '',
    t.当前部 ? `部：${t.当前部}` : '',
    t.外界日期 ? `外界日期：${t.外界日期}` : '',
    t.地点 ? `地点：${t.地点}` : '',
    h.出身 ? `出身：${h.出身}` : '',
    pw ? `实战战力：${pw}` : '',
    h.魂力等级 != null ? `魂力：${h.魂力等级}级` : '',
    souls ? `武魂：${souls}` : '',
    h.伤势 && h.伤势 !== '无' ? `伤势：${h.伤势}` : '',
    present.length ? `在场人物：${present.join('、')}` : '',
  ].filter(Boolean);

  const g0 = stat && stat.原作指导;
  const guideBits = [];
  if (t.当前幕) guideBits.push(`当前幕：${t.当前幕}`);
  if (g0 && typeof g0 === 'object') {
    if (g0.当前节点) guideBits.push(`当前节点：${g0.当前节点}`);
    if (g0.近期事件) guideBits.push(`近期事件：${g0.近期事件}`);
    if (g0.偏移) guideBits.push(`偏移：${g0.偏移}`);
  } else if (typeof g0 === 'string' && g0.trim()) {
    guideBits.push(g0.trim());
  }

  const nc = stat && stat.叙事核心;
  const coreText = nc && typeof nc === 'object' && nc.核心
    ? `${nc.核心}${nc.阶段 ? `（阶段：${nc.阶段}）` : ''}`
    : '无';

  const luckMap = (h.气运 && h.气运.词条 && typeof h.气运.词条 === 'object') ? h.气运.词条 : {};
  const luckList = Object.entries(luckMap).map(([nm, e]) => {
    if (!e || typeof e !== 'object') return nm;
    const dj = e.死劫 && e.死劫.劫兆 && e.死劫.劫兆 !== '未显' ? `［死劫：${e.死劫.劫兆}${e.死劫.期限 ? '，期限' + e.死劫.期限 : ''}］` : '';
    return `${nm}（${e.品阶 || ''}·${e.状态 || '生效'}）：${e.效果 || ''}${dj}`;
  });

  const tone = (G.口吻 && typeof G.口吻 === 'object') ? G.口吻 : {};
  const toneText = `名字：${tone.名字 || '系统'}；称呼：${tone.称呼 || '宿主'}${tone.预设 ? `；预设：${tone.预设}` : ''}${tone.描述 ? `；风格：${tone.描述}` : ''}`;

  return {
    主角摘要: heroBits.join('；') || '（无）',
    最近正文: gfRecentProse(env),
    原作指导: guideBits.join('；') || '（无特定原作节点）',
    叙事核心: coreText,
    气运: luckList.length ? luckList.join('；') : '无',
    口吻: toneText,
  };
}

/** 按键值表替换 {{占位}} */
function gfFillTemplate(tpl, map) {
  return String(tpl || '').replace(/\{\{([^{}]+)\}\}/gu, (m, k) => (Object.prototype.hasOwnProperty.call(map, k) ? String(map[k] == null ? '' : map[k]) : m));
}

/** 严格从后台生成文本中提取单个 JSON 对象（去思维链和代码围栏）；失败返回 null */
function gfParseJsonObject(raw) {
  let s = String(raw == null ? '' : raw)
    .replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/giu, '')
    .trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/iu.exec(s);
  if (fenced) s = fenced[1].trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    const obj = JSON.parse(s.slice(a, b + 1));
    return gfIsPlainObj(obj) ? obj : null;
  } catch (_) {
    return null;
  }
}

/* 金手指 · 跨时代聊天群（变量结构 + 防篡改/自动拉新 + 后台群聊生成 + 红包领取 + B4 提示词注入）
 * 规则：
 *   - 完整聊天记录与红包放小手机聊天变量（store.gfChat），不进 MVU；未启用小手机时用本脚本内存兜底
 *   - 威望 0–100，每次变动夹在 -15..+15，自动算五档（无人问津/初露锋芒/有点名气/群中高人/万古传说）
 *   - 万界群，旧名册在前，旧存档不重抽。
 *   - B4 提示词注入：把最近 6 条群消息与未领红包通过 injectPrompts（id: 'dl-gf-chat', depth: 2）注入正文，换聊天或卸载时 uninjectPrompts 清理
 *   - B6/B7：红包与待入账不含 面板 落点；神界/英雄部 钱包 自动改 行囊
 */
const GF_DEF = (() => {
  const INJECT_ID = 'dl-gf-chat';
  const ERAS = ['斗1', '斗2', '神界', '英雄', '斗3', '斗4'];
  const SPOILER_STATES = ['待应验', '已应验', '落空'];
  const clip = (s, max) => {
    const t = String(s == null ? '' : s).trim();
    return max && [...t].length > max ? [...t].slice(0, max).join('') : t;
  };
  const friendsPool = () => (typeof GF_FRIENDS !== 'undefined' && GF_FRIENDS && Array.isArray(GF_FRIENDS.群友) ? GF_FRIENDS.群友 : []);
  const friendMeta = (name) => [...friendsPool(),GF_FRIENDS.兼容阶段].find((f) => f && f.姓名 === name) || null;
function wjPower(p){
  const v=Math.round(Number(p)||0);
  return v>=1e8?(v/1e8).toLocaleString('en-US',{maximumFractionDigits:3})+'亿':v>=1e4?(v/1e4).toLocaleString('en-US',{maximumFractionDigits:2})+'万':v.toLocaleString('en-US')
}
  const HOME='斗罗大陆', maps=GF_FRIENDS.诸界, ranks=GF_FRIENDS.战力档;
  const index=new Map([...friendsPool(),GF_FRIENDS.兼容阶段].map(m=>[m.姓名,m]));
  const worldOf=f=>index.get(f?.姓名)?.世界||f?.世界||(ERAS.includes(f?.部)?HOME:f?.部)||HOME;
  const powerOf=f=>!f||worldOf(f)===HOME?0:index.get(f?.姓名)?.战力||Number(f?.战力)||0;
  const bound=(v,len=60)=>clip(String(v??'').replace(/[<>\r\n]/gu,' '),len);
  const keyOf=s=>{let n=2166136261; for(const c of s)n=Math.imul(n^c.codePointAt(0),16777619);return (n>>>0).toString(36)};
  const copy=x=>JSON.parse(JSON.stringify(x));
  const bad=why=>({ok:false,why});
  function mePower(S){
    const h=S?.主角,v=h?.战力,raw=Number(v?.实战??(typeof v==='number'?v:NaN));
    if(Number.isFinite(raw)&&raw>0)return raw;
    if(!h||(!Number.isFinite(h.魂力等级)&&!h.神阶&&!h.魂兽修为))return 0;
    try{const p=calcPersonPower(h,S.时空?.当前部).实战;return Number.isFinite(p)&&p>0?Math.max(p,Number(v?.常态)||0):0}catch{return 0}
  }
  const byName=(C,n)=>C.群友.find(f=>f.姓名===n);
  function stamp(f){
    const ref=index.get(f.姓名);
    const w=worldOf(f);
    const result={...f,世界:w,部:ref?.部||f.部||w,成员ID:ref?.成员ID||f.成员ID||('x'+keyOf(w+'|'+f.姓名)),战力:powerOf(f),群昵称:ref?.群昵称||f.群昵称||f.姓名};
    if(w===HOME){delete result.战力;delete result.界限}return result;
  }
  function fresh(f,date){
    const {姓名,部,时间点,处境,世界,成员ID,战力,群昵称}=f;
    const z={姓名,部,时间点,处境,世界,成员ID,战力,群昵称,世界线:'照原作走。',入群:date};
    if(!index.has(姓名)) for(const k of ['性格','习惯','专长','想知道','改命点','开场白','赠礼','界限','流速']) z[k]=f[k];
    return stamp(z);
  }
  function atlas(C,S){
    const a={...maps};
    if(S){const cap=homeLimit(S);a[HOME]={...maps[HOME],上限:cap,位格:GF_FRIENDS.档名[ranks.indexOf(cap)]}}
    for(const f of C.群友||[]) if(!Object.hasOwn(a,worldOf(f))&&ranks.includes(f.界限))a[worldOf(f)]={上限:f.界限,流速:f.流速||1,位格:GF_FRIENDS.档名[ranks.indexOf(f.界限)],委托:'护送'+f.姓名+'的同伴前往避难所'};
    return a;
  }
  function localTime(C,f,date){
    const days=v=>{const t=String(v||'').match(/(前?)(\d+)年(\d+)月(\d+)日/u);if(!t)return NaN;
      const year=(t[1]?-1:1)*Number(t[2]),month=Number(t[3]),y=year-Number(month<=2);
      return y*365+Math.floor(y/4)-Math.floor(y/100)+Math.floor(y/400)+Math.floor((153*((month+9)%12)+2)/5)+Number(t[4])};
    const since=f.入群?{day:f.入群,label:f.起算||'入群后'}:memberSince(getChat(W),f);
    if(!since||!Number.isFinite(days(date)-days(since.day)))return '入群时间待确认';
    const dt=Math.max(0,days(date)-days(since.day));
    const r=atlas(C)[worldOf(f)]?.流速||1;
    return r+'倍 · '+since.label+' '+Number((Math.floor(dt*r*24)/24).toFixed(2))+' 天';
  }
  function bio(C,f,date,S){
    const p={...f,...index.get(f.姓名)},w=worldOf(f);
    return [f.姓名+'（'+w+'，群昵称 '+(p.群昵称||f.姓名)+(w===HOME?'，'+f.部+'，同界仅可跨时代，神凡隔离':'，世界承载 '+wjPower(atlas(C,S)[w]?.上限)+'，战力 '+wjPower(powerOf(f)))+'，'+f.时间点+'，'+localTime(C,f,date)+'）',f.处境,p.性格,p.习惯,'诉求 '+p.想知道,'专长 '+p.专长,'转机 '+p.改命点,'赠礼参考 '+(p.红包?.map(a=>[a.名称,a.品阶+'阶',a.落点,a.说明].join('·')).join('；')||p.赠礼||'本界手信'),'当前分支 '+(f.世界线||'未偏移')].join('｜')
  }
  const strip=s=>String(s??'').replace(/<(think|thinking|analysis|UpdateVariable|status|核心审查|战斗审查|summary|摘要|备注|示例|example|details)(?:\s[^>]*)?>[\s\S]*?<\/\1>/giu,'').replace(/```[\s\S]*?```/g,'').replace(/<(?:think|thinking|analysis|UpdateVariable|status|核心审查|战斗审查|summary|摘要|示例|example|details)(?:\s[^>]*)?>[\s\S]*$/iu,'');
  function proseBody(s,strict=false){
    const clear=strip(s),parts=[...clear.matchAll(/<content(?:\s[^>]*)?>([\s\S]*?)<\/content>/giu)];
    return parts.length?parts.map(x=>x[1]).join('\n'):strict||/<content\b/iu.test(clear)?'':clear;
  }
  const actorPower=(S,n)=>n==='主角'?mePower(S):powerOf(byName(S.金手指.聊天群,n));
  const stages=['待接取','已接取','执行中','已完成','已撤回','已失败'];
  function eligible(C,S){
    const taken=new Set([...C.群友.map(f=>f.姓名),C.群名片,S.主角?.姓名]);
    if(taken.has('王冬儿'))taken.add('唐舞桐');if(taken.has('唐舞桐'))taken.add('王冬儿');
    return friendsPool().filter(f=>!taken.has(f.姓名));
  }
  async function extend(action,P,S,env){
    const C=S.金手指.聊天群,gc=getChat(env.W),today=S.时空?.外界日期||'';
    if(['发布委托','接取','出发','撤回','结算'].includes(action))return cross(action,P,S,env);
    if(action==='同步求援')return syncAid(S,P,env,today);
    if(action==='自动群聊')return {ok:true,auto:!!P.开启};
    if(action==='私聊'){
      const f=byName(C,P.姓名),s=bound(P.文本,300);
      if(!f||!s)return bad('请先选一位群友并填写私信。');
      const log=gc.privateLog?.[f.姓名]||[];
      const response=await env.generate([{role:'system',content:'你在单独私聊。以此群友第一人称答复，不替玩家发言，不在群内转发，不得在私聊中发奖、跨界或修改状态。只返回纯文本，不超过240字。\n'+bio(C,f,today,S)+'\n玩家名片 '+C.群名片+'｜'+C.人设+'\n仅你们可见的往来 '+JSON.stringify(log.slice(-14))},{role:'user',content:s}],{tag:'gf-dm'});
      const answer=bound(response?.text||'',360);
      return answer?{ok:true,dm:{who:f.姓名,ask:s,answer}}:bad('没有收到回复，请重试。');
    }
    if(action==='记事'){
      const t=bound(P.内容,140);
      if(!t||!['关系','承诺','交易','事件'].includes(P.类型))return bad('请填写要保留的群记忆。');
      return {ok:true,mem:[P.类型+'｜'+t]};
    }
    if(action==='遗忘'){
      const v=(gc.memoryKeys||[]).find(m=>m.id===P.id&&m.text===P.内容);
      return v&&(gc.memory||[]).includes(v.text)?{ok:true,forget:v}:bad('这条记忆已变化，请重新查看。');
    }
    if(!['邀请','补录'].includes(action))return null;
    if(C.群友.length>=12)return bad('群友已满12人，保留当前名单，暂停新增。');
    let pool=eligible(C,S);
    if(P.世界)pool=pool.filter(a=>a.世界===P.世界);
    let f;
    if(action==='邀请'){
      f=P.姓名==='唐舞桐'&&eligible(C,S).some(a=>a.姓名==='王冬儿')&&(!P.世界||P.世界===HOME)?GF_FRIENDS.兼容阶段:P.姓名?pool.find(a=>a.姓名===P.姓名):pool[Math.floor(Math.random()*pool.length)];
      if(!f)return bad('暂无符合条件的群友，或此人已经在群里。');
    }else{
      const n=bound(P.姓名,16),w=bound(P.世界,24),stage=bound(P.时间点,30),h=atlas(C);
      if(!n||!w||!stage||/[｜|@]/u.test(n+w)||[C.群名片,S.主角?.姓名,'主角','主角群名片','群主机器人',S.金手指.口吻?.名字,...Object.getOwnPropertyNames(Object.prototype)].includes(n)||Object.getOwnPropertyNames(Object.prototype).includes(w)||index.has(n)||byName(C,n))return bad('请填写未重名的群友、世界与阶段。已收录的人物请直接邀请。');
      if([...index.values()].some(a=>n===a.群昵称||a.姓名.length>1&&n.replace(/(?:全盛时期|全盛|巅峰|初期|晚年|时期|青年|少年|幼年|成年|·|（.*?）|\s)/gu,'')===a.姓名))return bad('该人物已有预设阶段，请从名册邀请。');
      const ceiling=h[w]?.上限||Number(P.界限),value=Number(P.战力);
      if(w===HOME&&!eras.includes(P.部))return bad('请选择斗罗人物入群时所在的时代。');
      if(w!==HOME&&(!ranks.includes(ceiling)||!ranks.includes(value)||value>ceiling))return bad('请先设定世界上限及匹配的阶段战力。');
      const response=await env.generate([{role:'system',content:'为指定的外界群友补充档案，按给定阶段，只输出一个JSON对象，必须含性格、习惯、专长、想知道、改命点、处境、开场白、赠礼，全部是简短中文字符串，不得拔高战力或代替玩家说话。'},{role:'user',content:JSON.stringify({姓名:n,世界:w,阶段:stage,...(w===HOME?{时代:P.部}:{战力:wjPower(value),界限:wjPower(ceiling)})})}],{tag:'gf-new'});
      const a=gfParseJsonObject(response?.text||'');
      const keys=['性格','习惯','专长','想知道','改命点','处境','开场白','赠礼'];
      if(!a||!keys.every(k=>typeof a[k]==='string'&&a[k].trim()))return bad('档案不完整，未邀请，请重试。');
      f={姓名:n,世界:w,部:w===HOME?P.部:w,群昵称:n,...(w===HOME?{}:{战力:value,界限:ceiling}),流速:h[w]?.流速||1,时间点:stage};
      for(const k of keys)f[k]=bound(a[k],60);
    }
    const who=fresh(f,today); C.群友.push(who);
    return {ok:true,note:'来自'+who.世界+'的'+who.姓名+'已入群。'+(who.世界===HOME?'同界仅能跨时代，神凡隔离。':'战力 '+wjPower(who.战力)+'，入群只开放交流。'),welcome:{who:who.姓名,era:who.世界,text:f.开场白}};
  }

  function readReceipt(input){
    const s=String(input||'').trim().replace(/\r/g,'');
    if(!s||/[<>]/u.test(s)||s.length>640)return null;
    let id='',status='',note='';
    const lines=s.split('\n').map(l=>l.trim()).filter(Boolean);
    if(lines.length===1){
      const a=s.split(/[|｜]/u).map(x=>x.trim());
      if(!/^(成功|失败)$/u.test(a[0]))id=a.shift()||'?';
      status=a.shift();note=a.join('，');
    }else{
      for(const l of lines){
        const m=l.match(/^(任务编号|委托编号|任务号|编号|任务ID|ID|状态|成败|结果|判定|任务结果|经过|简报|详情|说明|实际经过|具体结果|描述|回执|总结|结局)\s*[：:｜|=]\s*(.+)$/iu);
        if(!m)return null;
        if(/编号|任务号|ID/iu.test(m[1])){if(id)return null;id=m[2].trim()}
        else if(/状态|成败|结果|判定/u.test(m[1])&&m[1]!=='具体结果'){if(status)return null;status=m[2].trim()}
        else note+=(note?'，':'')+m[2].trim();
      }
    }
    if(id&&!/^WJ-[0-9A-Z]{6,32}$/iu.test(id)||!note.trim()||/WJ[-－]|(?:委托|任务)?编号\s*[:：|｜]/iu.test(note)||!/^(成功|失败)$/u.test(status))return null;
    return {编号:id.toUpperCase(),胜:status==='成功',简报:note.trim().slice(0,100)};
  }

  const difficulty=['日常','普通','高危','命运','世界','灭世'];
  const repGain=[1,2,3,5,8,12];
  const response=C=>[0,4e5,5e6,2.6e8,1e15][Math.min(4,Math.floor(Math.max(0,C.威望||0)/20))];
  const divine=p=>p==='神界'||p==='英雄';
  const eras=['斗1','斗2','斗3','斗4','神界','英雄'];
  function homeLimit(S,target=S?.时空?.当前部){
    if(divine(target))return 2e11;
    if(!target||target!==S?.时空?.当前部)return 2.6e8;
    const h=S.主角||{},seat=h.神途?.神位?.神阶||h.神阶||'';
    const v=GOD_BASE_POWER[seat]||({神级:8e8,真神:3e9,超神:1.2e10,主神:1.2e10})[seat]||0;
    const level=Number(h.魂力等级)||0;
    const lv=level>=150?2e11:level>=135?5e10:level>=120?1.2e10:level>=110?3e9:level>=100?8e8:0;
    return Math.max(2.6e8,v,lv);
  }
  function eraOf(S,n){return n==='主角'?S?.时空?.当前部:byName(S.金手指.聊天群,n)?.部}
  function ceilingFor(S,m){
    if(m.目标!==HOME)return atlas(S.金手指.聊天群,S)[m.目标]?.上限||0;
    const part=m.目标部||eraOf(S,m.委托人);
    return m.委托人==='主角'?homeLimit(S,part):divine(part)?2e11:2.6e8
  }
  const maxRisk=w=>[60,4e5,2.6e8,1.2e10,2e11].filter(l=>w.上限>l).length;
  function evaluate(w,text,hint){
    const suggested=difficulty.indexOf(hint);
    const plain=/(?:送|带|递|寄|捎|传).{0,8}(?:家书|信件|口信|封信|信$)|日常|买菜|问路|家宴|浇水|品茶|闲聊|寄信|修门|修补|扫地|家务|跑腿|打扫|采买|寻物|浇花|捡柴|做饭|找猫|采购|搬家|遛狗/u;
    const levels=[
      /灭世|宇宙(?:毁灭|崩塌|覆灭)|诸天(?:崩塌|毁灭|崩灭)|纪元覆灭|位面毁灭|世界毁灭|天地寂灭|万界浩劫|终焉大劫|全界覆灭/u,
      /世界存亡|世界危机|位面崩|守护全界|全球危机|界域崩|拯救世界|星球毁灭|界域大战|守护世界|世界大战|星海级危机/u,
      /覆灭宗门|命运转折|逆天改命|灭族|亡国|灭门|国运|拯救王国|种族存亡|终局决战|生死大劫|王朝覆灭/u,
      /击杀|追杀|兽潮|围攻|失控|血战|解救|禁地|伏击|生死|封号斗罗|讨伐|围困|被困|阻截|突围|强敌|暗杀|生还|救命|危机|拦截|险境|死战|攻城/u
    ];
    const at=levels.findIndex(re=>re.test(text));
    const i=at>=0?5-at:plain.test(text)||suggested===0?0:suggested>=2&&/救援|险|交战|敌|作战|战斗|灾|暴动|撤离|营救|入侵|追兵/u.test(text)?2:1;
    return Math.min(maxRisk(w),i);
  }
  function gate(S,m,n){
    const C=S.金手指.聊天群,member=byName(C,n);
    if(!m?.目标||n!=='主角'&&!member)return bad('请选择当前已入群的援手。');
    const who=byName(C,m.委托人);
    if(m.委托人!=='主角'&&!who)return bad('发起人不在群内。');
    const from=n==='主角'?HOME:worldOf(member);
    const dest=m.目标部||eraOf(S,m.委托人);
    if(m.目标===HOME&&m.委托人==='主角'&&dest!==S.时空?.当前部)return bad('发起委托的时代已经改变，请撤回后重新发布。');
    if(n===m.委托人)return bad('不能接取自己的委托。');
    if(from===HOME&&m.目标===HOME){
      const start=eraOf(S,n);
      if(!eras.includes(start)||!eras.includes(dest))return bad('缺少出发或目标时代，请先确认群友阶段。');
      const isGod=n==='主角'&&(!!S.主角?.神途?.神位?.神阶||homeLimit(S)>=8e8);
      if(divine(start)!==divine(dest)||isGod&&!divine(dest))return bad('神凡隔离，神不能进入凡界，凡人不能进入神界。');
      if(start===dest)return bad('同一时代不需要跨时代通道。');
      if(m.委托人==='主角'&&!response(C))return bad('群威望不足20，暂时无人回应。');
      return {ok:true,era:true,from:start,to:dest,why:start+' → '+dest+' · 同界跨时代'};
    }
    if(from===HOME&&n!=='主角')return bad('斗罗群友只可跨时代，不能前往异界。');
    if(from===m.目标)return bad('本次为跨界委托，请选择来自其他世界的援手。');
    const ceiling=ceilingFor(S,m),p=actorPower(S,n);
    if(!ceiling||!ranks.includes(m.限额)||!p)return bad('世界或战力资料不完整，暂不能降临。');
    const reach=m.委托人==='主角'?response(C):Infinity;
    if(!reach)return bad('威望未满20，暂无群友愿意跨界赴援。');
    const cap=Math.min(ceiling,m.限额,reach);
    if(p>cap)return bad(n+'战力 '+wjPower(p)+'，超过'+m.目标+'本次上限 '+wjPower(cap)+'（'+(cap===ceiling?'世界承载':cap===m.限额?'委托限额':'威望响应')+'）。只能在群内交流，不能降临或借分身代打。');
    return {ok:true,cap,p}
  }
  function jobText(S){
    const C=S.金手指.聊天群,m=oldTask(C.跨界,ctx()?.chat||[]);
    if(!m?.目标)return '尚无获准跨界者，群内邀请仅连通聊天，禁止直接降临、投影或代打。';
    const v=gate(S,m,m.援手);
    const active=m.状态==='执行中'&&v.ok,num=m.编号?m.编号+'｜':'';
    return [num+m.状态+'｜'+(m.难度||'原委托')+'｜'+m.委托人+'请求前往'+m.目标+'，'+m.事项,v.era?v.why+'，援手 '+m.援手:'目标时代 '+(m.目标部||m.目标)+'，外界援手上限 '+wjPower(ceilingFor(S,m))+'，委托限额 '+wjPower(m.限额)+(m.委托人==='主角'?'，威望响应上限 '+wjPower(Math.min(response(C),homeLimit(S))):'')+'，援手 '+(m.援手||'未选')+(v.ok?'，战力 '+wjPower(v.p):''),active?'只许可该援手真身行动，受限于任务时空，结束即返回，不改主线时空变量。任务明确解决后在正文单独一行写 <跨界结果>'+num+'成功｜实际经过</跨界结果> 或 <跨界结果>'+num+'失败｜实际经过</跨界结果>，照抄编号，由玩家回手机结算，禁止手工发奖。':'无人获准降临，超限不可压级、投影或借物代打。',m.结果||''].join('；');
  }
  // 群友只能发起请求。所有跨界操作仍然由玩家通过原委托流程确认。
  const openJob=m=>!!m&&stages.slice(0,3).includes(m.状态);
  const emergencyText='群友可依各自时间、性格和当前世界线主动求助，不必等玩家询问。只有真实发生、尚未解除且需要跨界援手的生死危机，才由已入群的当事人立即用第一人称在群内单独发一条「[求援]地点、眼前致命威胁、需要的援助」。勿把设定里的未来危机当作现状，闲聊不必强造危机，转述、演习、预言、已脱险、同一事件的后续不重复发单。求援只是待接取，不能替玩家接单、跨界或结算。';
  function alarm(text){
    const raw=String(text||'').trim();
    if(!raw||/^[【\[](红包|摘录|引用|剧透)[】\]]/u.test(raw))return '';
    const tag=raw.match(/^[【\[](?:紧急求援|生死求援|求援|紧急求救|求救)[】\]]\s*[：:｜|]?\s*/u),s=raw.slice(tag?.[0].length||0).trim();
    if(!s||/不用(?:来|救|求|援)|别来|不必(?:来|救|求|援)|无需|不需要|不是真|不会死|已经?(?:安全|没事|脱险|解除|得救|获救|逃脱|摆脱|脱离)|危机(?:已经?)?解除|没有危险|并无危险|虚惊|开玩笑|演习|假如|如果|假设|万一|要是|预言|剧透|转述|曾经|当年|上次|昨天|过往|当时|那时候|回想|[他她]说|(?:听说|据说)|请问.{0,7}怎么办/u.test(s))return '';
    const danger=/追杀|围杀|围攻|绝境|伏击|垂死|瀕死|濒死|要死|快死|必死|将死|致命|重伤|性命|命悬|生死|命在旦夕|被困|突围|走火入魔|撑不住|撑不了|活不下去|撑不过|血流不止|灭门|屠城|兽潮|劫杀|杀阵|中毒|剧毒|殒命|没命|身死|来不及了|杀我|没法活|断气|丧命|魂飞魄散|力竭|灭世|崩塌/u;
    const appeal=/救命|救救我|快救我|救我|求救|求援|快来|谁能来|谁来|来人|来救|来援|支援|帮我突围|接应|援手|援助/u;
    if(!tag&&(!danger.test(s)||!appeal.test(s)||!/(?:我|在下|本座|老夫|贫道|贫僧|救命|我们)/u.test(s)||/[“「『]/u.test(s)))return '';
    if(tag&&!danger.test(s)&&/(?:送信|浇水|家书|闲聊|喝茶|喝酒|跑腿|买菜|找猫|切磋|开会)/u.test(s))return '';
    return bound(s,96);
  }
  function publishAid(S,r,day){
    const C=S.金手指.聊天群;
    const ret=issue(S,r.委托人,r.事项,null,day,r.难度,r.紧急);
    if(!ret.ok)return ret;
    Object.assign(C.跨界,{来源:r.来源,紧急:!!r.紧急});
    return ret;
  }
  function promoteAid(S,day){
    const C=S.金手指.聊天群;
    while(!openJob(C.跨界)&&C.候援?.length){
      const r=C.候援.shift();
      if(publishAid(S,r,day).ok)return ' 新委托待接取：'+r.委托人+' · '+C.跨界.目标+'。';
    }
    return '';
  }
  function receiveAid(S,requests,day){
    const C=S.金手指.聊天群,notes=[];
    for(const r of requests.sort((a,b)=>Number(b.紧急)-Number(a.紧急))){
      if(!byName(C,r.委托人)||!r.事项||!r.来源||C.求援回执?.includes(r.来源))continue;
      C.求援回执=[...(C.求援回执||[]),r.来源].slice(-180);
      const same=m=>m&&m.委托人===r.委托人&&(m.事项===r.事项||m.紧急&&r.紧急);
      if(openJob(C.跨界)&&same(C.跨界)||(C.候援||[]).some(same))continue;
      if(openJob(C.跨界)){
        const q=C.候援??=[];
        if(q.length<100){q.push(r);q.sort((a,b)=>Number(b.紧急)-Number(a.紧急));notes.push(r.委托人+'的'+(r.紧急?'紧急求援':'委托')+'正在等候，当前委托不变。')}
        continue;
      }
      const ret=publishAid(S,r,day);if(ret.ok)notes.push(ret.note);
    }
    return notes.join(' ');
  }
  function backgroundAid(S,rows,rq,day){
    const aid=[],C=S.金手指.聊天群;
    for(const x of rows){
      if(x.kind!=='msg')continue;
      const explicit=rq?.委托人===x.who&&typeof rq.事项==='string'?bound(rq.事项.trim(),100):'';
      const help=alarm(x.text);
      if(!help&&!explicit)continue;
      if(!help&&/不用救|不必求援|已(?:经)?脱险|已(?:经)?获救|解除危机|危机解除|演习|只是玩笑/u.test(x.text))continue;
      const what=help||explicit,source='bg_'+keyOf([day,x.who,what].join('|'));
      const r={来源:source,委托人:x.who,事项:what,难度:help?'高危':bound(rq?.难度||'',12),紧急:!!help};
      const idx=aid.findIndex(a=>a.委托人===x.who);
      if(idx<0)aid.push(r);else if(help)aid[idx]=r;else continue;
      x.求援源=source;
    }
    return receiveAid(S,aid,day);
  }
  let helpTimer=0;
  function scheduleAid(W,C,chat,visible,requests){
    const gone=m=>m?.来源?.startsWith('ps_')&&!visible.has(m.来源);
    const current=chat.at(-1),id=currentChatId(W),fp=fingerprint(current);
    const lost=openJob(C.跨界)&&C.跨界.状态!=='执行中'&&gone(C.跨界);
    if(!lost&&!(C.候援||[]).some(gone)&&!requests.some(a=>!C.求援回执?.includes(a.来源)))return;
    W.clearTimeout(helpTimer);
    const run=async(attempt=0)=>{
      if(destroyed||id!==currentChatId(W)||!active()||fp!==fingerprint(ctx()?.chat?.at(-1)))return;
      const retry=()=>{if(attempt<24)helpTimer=W.setTimeout(()=>run(attempt+1),250)};
      if(writing||disabledReason()||latestAiFloor()?.floor!==chat.length-1){retry();return}
      const valid=new Set(visible);
      const r=await W.__DL_GF_跨时代聊天群__?.act('同步求援',{valid,requests,fp});
      if(!r?.ok&&r?.why!=='没有新请求')retry();
    };
    helpTimer=W.setTimeout(run,190);
  }
  function syncAid(S,P,env,today){
    if(!(P.valid instanceof Set)||fingerprint(env.chat().at(-1))!==P.fp)return bad('没有新请求');
    const C=S.金手指.聊天群,old=JSON.stringify(C);
    const gone=m=>m?.来源?.startsWith('ps_')&&!P.valid.has(m.来源);
    if(C.候援)C.候援=C.候援.filter(x=>!gone(x));
    if(openJob(C.跨界)&&C.跨界.状态!=='执行中'&&gone(C.跨界))delete C.跨界;
    if(C.求援回执)C.求援回执=C.求援回执.filter(x=>!x.startsWith('ps_')||P.valid.has(x));
    promoteAid(S,today);
    receiveAid(S,P.requests.filter(r=>P.valid.has(r.来源)),today);
    return old===JSON.stringify(C)?bad('没有新请求'):{ok:true};
  }

  function issue(S,n,text,amount,day,hint,urgent=false){
    const C=S.金手指.聊天群;
    if(C.跨界&&stages.slice(0,3).includes(C.跨界.状态))return bad('先结束当前委托。');
    const f=byName(C,n),target=n==='主角'?HOME:f&&worldOf(f),w=atlas(C,S)[target];
    const dest=target===HOME?eraOf(S,n):'';
    const cap=target===HOME&&n!=='主角'?(divine(dest)?2e11:2.6e8):w?.上限;
    if(target===HOME&&!eras.includes(dest))return bad('缺少目标时代。');
    if(!w?.上限)return bad('委托人不在群里或没有世界资料。');
    if(n==='主角'&&!response(C))return bad('威望未满20，暂无群友愿意跨界赴援。');
    const task=bound(String(text||'').trim()||w.委托,100),r=urgent?Math.max(Math.min(2,maxRisk(w)),evaluate(w,task,hint)):evaluate(w,task,hint);
    const p=powerOf(f),steps=[8,60,300,3200,32000,4e5,5e6,9e7,2.6e8,8e8,3e9,1.2e10,2e11,5e11,1e13,1e15],rank=Math.max(0,steps.findLastIndex(x=>x<=p));
    const usual=[300,4e5,9e7,3e9,2e11,1e15][r];
    const adjusted=f?steps[Math.min(steps.length-1,rank+1+Math.min(2,r))]:Infinity;
    const limit=amount==null||amount===''?(target===HOME?cap:Math.min(cap,usual,adjusted)):Number(amount);
    if(!ranks.includes(limit)||limit>cap)return bad('委托限额不可超过目标世界上限。');
    const id='WJ-'+Date.now().toString(36).toUpperCase()+Math.random().toString(36).slice(2,6).toUpperCase();
    C.跨界={编号:id,难度:difficulty[r],委托人:n,目标:target,目标部:dest,事项:task,状态:stages[0],援手:'',限额:limit,发起:day,起始:0,锚点:'',结果:''};
    return {ok:true,note:n+'发布了前往'+target+'的'+difficulty[r]+'委托「'+task+'」（限额 '+wjPower(limit)+'）'};
  }
  const fingerprint=x=>x?keyOf([x.send_date??'',x.extra?.gen_id??'',x.is_user?'u':'a',x.swipe_id||0,x.mes??x.message??''].join('|')):'';
  function resultOf(m,chat){
    if(!m||m.状态!=='执行中')return null;
    const pos=m.锚点?chat.reduce((out,x,i)=>{if((!m.出发时间||String(x?.send_date)===m.出发时间)&&fingerprint(x)===m.锚点)out.push(i);return out},[]):[];
    const anchor=pos.length===1?pos[0]:-1;
    let fallback=null,ambiguous=false;
    for(let i=chat.length-1;i>anchor;i--){
      const x=chat[i];
      if(!x||x.is_user||x.is_system||x.is_hidden||['user','system'].includes(x.role))continue;
      const task=floorTask(x);
      if(task&&((task.编号&&task.编号!==m.编号)||task.状态!=='执行中'||!sameTask(task,m))){ambiguous=true;continue}
      const body=proseBody(x.mes??x.message,true);
      const tags=[...body.matchAll(/^[ \t]*<跨界结果\s*>([\s\S]*?)<\/跨界结果\s*>[ \t]*\r?$/gmu)];
      const list=tags.map(t=>readReceipt(t[1]));
      const matched=list.filter(r=>r?.编号&&r.编号===m.编号);
      if(matched.length)return matched.length===1?matched[0]:null;
      if(!tags.length)continue;
      if(anchor>=0&&tags.length===1&&list[0]&&!list[0].编号&&!fallback)fallback=list[0];
      else ambiguous=true;
    }
    return ambiguous?null:fallback;
  }
  function thankYou(C,m,w){
    const r=m.紧急?Math.max(Math.min(2,maxRisk(w)),evaluate(w,m.事项,m.难度)):evaluate(w,m.事项,m.难度),band=GF_TIER_UP.slice(r,r+2);
    const personal=index.get(m.委托人)?.红包||[];
    const fit=x=>band.includes(x.品阶);
    const pick=a=>a.length?a[parseInt(keyOf((m.编号||m.事项)+m.援手),36)%a.length]:null;
    let prize=pick(personal.filter(fit));
    if(!prize){
      // 委托人没有这一档礼物时，由当地人用本界物产回礼，不挪借别人的私藏。
      const mat=w.特产||bound(m.目标,10)+'工坊';
      const forms=[
        ['书签','行囊','正面刻下平安归来的日期，背面留着受助者的谢词，可作与当地人相认的信物。'],
        ['罗盘','行囊','盘沿标出本次委托途经的地标，可在故地重访时辨认方向。'],
        ['护腕','行囊','夹层能分散一次正面撞击，受损后须请当地工匠修补。'],
        ['观心镜','精神力','静坐时观照镜中残留的险境，复盘当时的抉择以抵御相似的恐惧。'],
        ['守界阵图','领域','将本界守军的防线缩成一方护阵，须按自身修为逐一激活阵眼。'],
        ['界源印','功法','灾劫消退后才留下的一道法则印痕。先悟如何维系自身力量的循环，再推演重建之道。']
      ];
      const [suffix,drop,detail]=forms[r];
      prize={名称:mat+suffix,品阶:band[0],落点:drop,说明:'「'+bound(m.事项,32)+'」结束后，'+m.目标+'的受助者以'+mat+'制成。'+detail};
    }
    return {item:adaptGift({...prize,出处:m.目标}),gain:repGain[r]};
  }
  function cross(action,P,S,env){
    const G=S.金手指,C=G.聊天群,m=C.跨界,day=S.时空?.外界日期||'';
    if(action==='发布委托')return issue(S,P.委托人,P.事项,P.限额,day,P.难度);
    if(!m||!stages.slice(0,3).includes(m.状态))return bad('没有待处理的委托。');
    if(action==='撤回'){m.状态='已撤回';return {ok:true,note:'已撤回委托，所有通道关闭。'+promoteAid(S,day)}}
    const n=action==='接取'?P.援手:m.援手,check=gate(S,m,n);
    if(!check.ok)return check;
    if(action==='接取'&&m.状态===stages[0]){m.状态=stages[1];m.援手=n;return {ok:true,note:n+'接下委托，等待出发。'}}
    if(action==='出发'&&m.状态===stages[1]){
      const chat=env.chat();m.状态=stages[2];m.起始=chat.length;m.锚点=fingerprint(chat.at(-1));m.出发时间=String(chat.at(-1)?.send_date||'').slice(0,96);
      if(!m.编号)m.编号='WJ-'+Date.now().toString(36).toUpperCase();
      return {ok:true,note:n+'已前往'+m.目标+(check.era?' · '+check.why:'，战力 '+wjPower(check.p)+' / '+wjPower(check.cap))+'。在正文推进委托。'}
    }
    if(action!=='结算'||m.状态!==stages[2])return bad('委托状态已经变化，请刷新。');
    const end=resultOf(m,env.chat());
    if(!end)return bad('尚未找到可核对的正文回执。请在正文补写本次任务编号和结果。');
    let bonus='';
    if(end.胜){
      const {item,gain}=thankYou(C,m,atlas(C,S)[m.目标]);
      const award=enqueue(G,{...item,来源:'任务',日期:day},S.时空?.当前部);
      if(!award.ok)return award;
      const delta=Math.min(100-C.威望,gain);C.威望+=delta;C.威望档=gfPrestigeTier(C.威望);
      const f=byName(C,m.委托人);
      if(f)f.世界线=bound(end.简报,100);
      bonus=' 威望 +'+delta+'，'+item.品阶+'阶「'+item.名称+'」待入账。';
    }
    m.状态=end.胜?'已完成':'已失败';m.结果=end.简报;
    return {ok:true,note:n+'已返回，委托'+m.状态+'。'+end.简报+bonus+promoteAid(S,day)};
  }

  function memberSince(gc,f){
    const valid=d=>/前?\d+年\d+月\d+日/u.test(d||'');
    if(valid(f.入群))return {day:f.入群,label:f.起算||'入群后'};
    const cached=gc.joinDates?.[f.姓名];
    if(cached?.day)return cached;
    const list=(gc.msgs||[]).filter(m=>valid(m.date));
    const joined=list.find(m=>m.kind==='bot'&&(
      m.text?.includes('「'+f.姓名+'」')&&m.text.includes('加入本群')||
      m.text?.includes('的'+f.姓名+'已入群')||
      m.text?.split('当前在线群友：')[1]?.split(/[、。]/u).includes(f.姓名)));
    if(joined)return {day:joined.date,label:'入群后'};
    const seen=list.find(m=>m.who===f.姓名);
    return seen?{day:seen.date,label:'首条记录起'}:null;
  }
  function memoryRows(gc){
    const prev=new Map((gc.memoryKeys||[]).map(m=>[m.text,m.id]));
    return [...new Set(gc.memory||[])].slice(-120).map(text=>({text,id:prev.get(text)||'mem'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,10)}));
  }
  function floorTask(x){
    return (x?.variables?.[x.swipe_id||0]?.stat_data||x?.variables?.stat_data)?.金手指?.聊天群?.跨界;
  }
  const sameTask=(a,b)=>['发起','委托人','目标','事项','援手','起始'].every(k=>a?.[k]===b?.[k]);
  function oldTask(m,chat){
    if(!m||m.编号||m.状态!=='执行中')return m;
    const id='WJ-OLD'+keyOf([m.目标,m.发起,m.委托人,m.事项,m.起始,m.援手].join('|')).padStart(7,'0').toUpperCase();
    let anchor='',stopped=false;
    for(const x of chat){
      const t=floorTask(x);
      if(!t)continue;
      if(t.状态!=='执行中'||t.编号||!sameTask(t,m)){if(anchor)stopped=true;continue}
      if(stopped){anchor='';break}
      if(!anchor)anchor=fingerprint(x);
    }
    return {...m,编号:id,锚点:anchor};
  }
  function migrateChat(S,W){
    const gc=getChat(W),updates={},C=S.金手指.聊天群;
    for(const f of C.群友||[]){
      if(f.入群&&/年\d+月\d+日/u.test(f.入群)||gc.joinDates?.[f.姓名]?.day)continue;
      const base=memberSince(gc,f)||{day:S.时空?.外界日期,label:'迁移起算'};
      if(base.day)updates[f.姓名]=base;
    }
    const fix=(gc.memory||[]).length!==(gc.memoryKeys||[]).length||(gc.memory||[]).some((v,i)=>v!==gc.memoryKeys?.[i]?.text);
    const stale=(gc.packets||[]).some(p=>p.说明&&wjCleanText(p.说明)!==p.说明);
    if(Object.keys(updates).length||fix||stale)mutateChat(W,g=>{
      if(stale)for(const p of g.packets||[]){p.说明=wjCleanText(p.说明);p.祝福=wjCleanText(p.祝福)}
      g.joinDates={...g.joinDates,...updates};
      if(fix){g.memoryKeys=memoryRows(g);g.memory=g.memoryKeys.map(a=>a.text)}
    });
  }
  function migrateStat(S,W){
    const C=S.金手指.聊天群,gc=getChat(W);
    for(const f of C.群友){
      const v=memberSince(gc,f);
      if(v){f.入群=v.day;f.起算=v.label}
    }
    if(C.跨界)C.跨界=oldTask(C.跨界,ctx()?.chat||[]);
  }

  function enqueue(G,item,part){
    const drop=gfFixDropTarget(item.落点,part);
    const old=(G.待入账||[]).find(x=>wjCanStack(x,item,drop));
    if(old?Number(old.数量||1)+Number(item.数量||1)>9999:(G.待入账||[]).length>=999)
      return bad(old?'该物品已叠满，请先处理待入账。':'待入账已满，请先结算，奖励仍保留。');
    return {ok:true,奖励:gfPushPending(G,item,part)};
  }
  function adaptGift(pk){
    pk.说明=bound(wjCleanText(pk.说明),200);
        return pk;
  }
  function intervention(text){
    // 在动作所属的短句内判断否定，转折后的新承诺单独检查。
    const action=/(?:真身|化身|分身|投影|本体|法身|神念|英灵|本尊).{0,10}?(?:跨界|越界|穿界|降临|降世|下界|显化|实体化|进入|入界|出手|战斗|参战|附体|助阵|代打|助战|出战|护主|斩杀|杀敌|召唤|支援|降下|降到|莅临)|(?:召唤|召来|招来|派出|召出|降下|唤出|召请|召入|召回).{0,10}?(?:真身|化身|分身|投影|本体|法身|神念|英灵|本尊|代打|降临)|夺舍|附身|代打|借体参战|越界召唤|跨界出手|远程出手|替你(?:参战|战斗|杀敌)|(?:直赐|赐予|赋予|授予|直接获得|直接继承|赐下|赠送|赐封|赐给|赐|直授).{0,8}?神位|(?:立地|直接|瞬间|立刻)成神/gu;
    const neg=/(?:不(?:含|带|得|能|可|附|会|许|用|准|支持|涉及|存在|允许|提供|具备|是|予|再|作|做|触发|发生|召唤|直接|用于|代打|附身|降临|跨界|授予|赐)|无(?:法|须|权)?(?!敌|极|尽|双|上|名|条件|限|需|视|论|数)|非(?!凡)|没有|禁止|并非|免疫|防止|避免|抵抗|阻止|抵御|阻断|拒绝|防御|防|抗|不能用于|仅记录|仅记载|严禁|杜绝)/u;
    for(const part of String(text||'').replace(/(?:无须|无需|不必|不受|无视|不需|没有任何限制|无法阻止|不可阻挡|无条件)/gu,'').split(/[，,。；;！？!?\n]|但是|但|却|而是|仍可|反而|同时|并且|另可|还能|也可|并可|仍能|亦可/u)){
      for(const m of part.matchAll(action)){
        const lead=part.slice(0,m.index),after=part.slice(m.index+m[0].length);
        if(neg.test(lead.slice(-16))||neg.test(m[0])||/不$/u.test(lead))continue;
        if(/^(?:无效|被禁止|不可用|已封禁|已失效|之力已被封印|防护|抗性|防御|免疫|辨识|检测|原理|记录|图谱|示意图)/u.test(after))continue;
        return true;
      }
    }
    return false;
  }
  function packetPolicy(pk,f,S){
    if(!pk||!f)return null;
    pk.出处=worldOf(f);
    const trusted=index.get(f.姓名)?.红包?.find(x=>x.名称===pk.名称);
    if(trusted)return adaptGift({...pk,...trusted,出处:worldOf(f),祝福:bound(trusted.说明,40)});
    if(intervention(pk.名称)||intervention(pk.说明)||intervention(pk.祝福)){
      pk.落点='行囊';
      pk.说明='【封存样本】原记载「'+bound(pk.说明,155)+'」仅供研究，原效果一律禁用，不得降临、附身、代打或授予神位。';
      pk.祝福='封存样本 · '+pk.名称;
      return pk;
    }
    return adaptGift(pk);
  }

  const sig=(who,s)=>String(who)+'|'+String(s).trim().replace(/[\s，。！？、,.!?]+/gu,'');
  function applyExtra(gc,res,stat){
    const day=stat.时空?.外界日期||'',tm=nowHm(),C=stat.金手指.聊天群;
    const add=(kind,who,text,era)=>gc.msgs.push({id:'wd'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),kind,who,text,era,date:day,tm});
    if(res.note)add('bot',stat.金手指.口吻?.名字||'群主机器人',res.note,'');
    if(res.welcome)add('msg',res.welcome.who,res.welcome.text,res.welcome.era);
    if(res.dm){
      gc.privateLog??={};
      const a=res.dm;
      gc.privateLog[a.who]=[...(gc.privateLog[a.who]||[]),{我:a.ask,回复:a.answer,日期:day,时间:tm}].slice(-80);
    }
    if(res.auto!=null)gc.auto=res.auto;
    if(res.消息)gc.lastError="";const mem=[...(res.mem||[])];
    if(res.note)mem.push('事件｜'+res.note);
    if(res.发包)mem.push('交易｜赠给'+res.发包.目标+'：'+res.发包.名称+'×'+res.发包.数量);
    if(res.奖励&&res.id)mem.push('交易｜收下'+res.群友+'的'+res.奖励.名称);
    for(const s of res.世界线更新||[])mem.push('事件｜'+s.姓名+'：'+s.世界线);
    if(mem.length||res.forget){
      let rows=memoryRows(gc);
      if(res.forget)rows=rows.filter(m=>!(m.id===res.forget.id&&m.text===res.forget.text));
      gc.memoryKeys=rows;
      gc.memory=[...new Set([...rows.map(a=>a.text),...mem.map(x=>bound(x,150))])].slice(-120);
      gc.memoryKeys=memoryRows(gc);
    }
    archive(gc,gc.msgs,gc.packets);
    gc.msgs=gc.msgs.slice(-200);gc.packets=gc.packets.slice(0,24);
  }
  function groupCast(C,gc,text,focus){
    const a=[...C.群友],selected=new Set();
    const add=n=>{if(n&&byName(C,n))selected.add(n)};
    add(focus);
    for(const f of a)if(text?.includes(f.姓名))add(f.姓名);
    for(const m of (gc.msgs||[]).slice(-4).reverse())if(selected.size<3)add(m.who);
    const count=Math.min(a.length,Math.max(3,selected.size+2,3+Math.floor(Math.random()*8)));
    for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
    for(const f of a)if(selected.size<count)add(f.姓名);
    return Array.from(selected).slice(0,10).map(n=>byName(C,n));
  }
  function speaker(C,s,bot){
    s=s.trim().replace(/^(?:【摘录】|\[摘录\]|【新增】|\[新增\])/u,'').replace(/[（(]主角[）)]$/u,'');
    if(s==='主角群名片'||s==='主角'||s===C.群名片)return ['me',C.群名片||'主角'];
    if(s===bot||s==='群主机器人')return ['bot',bot];
    const f=byName(C,s)||C.群友.find(a=>a.姓名+'·'+worldOf(a)===s||a.姓名+'·'+a.部===s||a.群昵称===s||index.get(a.姓名)?.群昵称===s);
    return f?['msg',f.姓名,f]:[];
  }
  function proseLines(raw){
    const blocks=proseBody(raw).matchAll(/<群消息(?:\s[^>]*)?>([\s\S]*?)<\/群消息>/gu);
    return [...blocks].flatMap(b=>b[1].split(/\n|<br\s*\/?>/iu)).map(x=>x.trim()).filter(Boolean);
  }
  function archive(g,msgs,packets){
    g.storySeen??={};g.archivedPk??={};
    for(const m of msgs.slice(0,-200))if(m.fromStory)g.storySeen[m.id]=m.packetId||1;
    for(const p of packets.slice(24))if(p.fromStory)g.archivedPk[p.id]=1;
  }
  let merging=false;
  function mergeProse(stat,W){
    if(merging)return;
    merging=true;
    try{reconcile(stat,W)}finally{merging=false}
  }
  function reconcile(stat,W){
    const api=W?.__DL_PHONE__?.gfChat;if(!api||api.ready&&!api.ready())return;
    const gc=getChat(W),C=stat.金手指.聊天群,chat=W.SillyTavern?.getContext()?.chat;
    if(!Array.isArray(chat)||W.document.body?.dataset.generating==='true')return;
    const live=gc.msgs||[],packs=gc.packets||[],bot=stat.金手指.口吻?.名字||'群主机器人';
    const old=new Map(live.filter(m=>m.fromStory).map(m=>[m.id,m]));
    const op=new Map(packs.map(p=>[p.id,p]));
    const native=new Set(live.filter(m=>!m.fromStory).map(m=>sig(m.who,m.text)));
    const tokens=new Map();
    const rows=new Map(),pkNext=[],signatures=new Map(),validAid=new Set(),alarms=[];
    const seen=gc.storySeen||{},taken=new Set(C.已领凭证||[]);
    const managed=gc.storyClaim||{};
    const claimDiff=p=>!!managed[p.id]&&!!p.已领!==taken.has(p.id);
    const latestDate=stat.时空?.外界日期||'';
    for(let i=0;i<chat.length;i++){
      const m=chat[i];if(!m||m.is_user||m.is_system||m.is_hidden||m.role==='user'||m.role==='system')continue;
      const raw=String(m.mes??m.message??'');
      const lines=proseLines(raw.includes('<群消息')?raw:String(m.extra?.display_text||''));
      const ord=new Map(),occ=new Map();
      const baseToken=String(m.send_date||m.extra?.gen_id||('f'+fingerprint(m)));
      const dup=tokens.get(baseToken)||0;tokens.set(baseToken,dup+1);
      const token=baseToken+(dup?'#'+dup:'');
      for(const line of lines){
        if(/^(?:【摘录】|\[摘录\]|摘录[｜|]|引用[｜|])/u.test(line))continue;
        const split=line.match(/^(.{1,52}?)[｜|:：]\s*(.+)$/u);
        if(!split)continue;
        const [kind,who,f]=speaker(C,split[1],bot);
        const words=bound(split[2],450);if(!kind||!words)continue;
        const pk=words.match(/^[\[【]红包[\]】]\s*(.+)$/u);
        const compare=sig(who,words),explicit=/^(?:【新增】|\[新增\])/u.test(line);
        if(!pk&&!explicit&&(native.has(compare)||(signatures.get(compare)??-10)>=i-4))continue;
        signatures.set(compare,i);
        const nth=ord.get(compare)||0;ord.set(compare,nth+1);
        const id='ps_'+keyOf(token+'|'+(m.swipe_id||0)+'|'+nth+'|'+who+'|'+words);
        const nameKey=pk?sig(who,pk[1].split(/[｜|]/u)[0]):'';
        const order=occ.get(nameKey)||0;if(pk)occ.set(nameKey,order+1);
        if(rows.has(id))continue;
        if(kind==='msg'&&!pk){
          const help=alarm(words);
          if(help){
            validAid.add(id);
            if(i===chat.length-1)alarms.push({来源:id,委托人:who,事项:help,难度:'高危',紧急:true});
          }
        }
        if(!old.has(id)&&seen[id]){
          const saved=op.get(seen[id]);
          if(saved&&saved.fromStory)pkNext.unshift(saved);
          continue;
        }
        const row=old.get(id)||{id,kind,who,era:f?worldOf(f):'',text:words,tm:nowHm(),date:latestDate,fromStory:true};
        if(pk){
          const [name,tier,drop,...desc]=pk[1].split(/[｜|]/gu).map(s=>s.trim());
          if(name&&kind==='msg'){
            const legacy='pk_'+keyOf(token+'|'+(m.swipe_id||0)+'|'+sig(who,name));
            const prior=op.get(legacy);
            const known=!order&&(prior?prior.sourceText===words:taken.has(legacy)||gc.archivedPk?.[legacy]);
            const pid=row.packetId||(known?legacy:'pk_'+keyOf('row|'+id+'|'+who+'|'+words));
            if(gc.archivedPk?.[pid]){rows.set(id,row);continue;}
            const gift=op.get(pid)?.sourceText===words?op.get(pid):packetPolicy(sanitizePacket({名称:name,品阶:tier,说明:desc.join('，')||'来自'+worldOf(f)+'的随身礼物。',落点:drop},who,stat.时空?.当前部,latestDate),f,stat);
            if(!gift){rows.set(id,row);continue;}
            gift.id=pid;gift.fromStory=true;gift.sourceText=words;if(!op.has(pid)||!managed[pid]&&taken.has(pid))gift.已领=taken.has(pid);
            row.packetId=pid;pkNext.unshift(gift);
          }
        }
        rows.set(id,row);
      }
    }
    scheduleAid(W,C,chat,validAid,alarms);
    const extras=[...rows.values()].filter(m=>!old.has(m.id));
    const removed=[...old.keys()].filter(id=>!rows.has(id));
    const arrivals=pkNext.filter(p=>!op.has(p.id)||op.get(p.id).sourceText!==p.sourceText);
    const valid=new Set(pkNext.map(p=>p.id));
    if(!extras.length&&!removed.length&&!arrivals.length&&!packs.some(p=>claimDiff(p)||p.fromStory&&!valid.has(p.id)))return;
    const opened=api.isVisible();
    mutateChat(W,g=>{
      g.storySeen??={};
      let diff=0;
      const kept=live.filter(m=>{if(!m.fromStory||rows.has(m.id))return true;if(m.kind!=='me'&&m.wasNew)diff--;return false});
      for(const x of extras)if(x.kind!=='me'&&!opened){x.wasNew=true;diff++}
      const all=kept.concat(extras);

      g.msgs=all.slice(-200);
      const freshPk=arrivals.concat(packs.filter(p=>!p.fromStory||valid.has(p.id)&&!arrivals.some(x=>x.id===p.id)));
      for(const p of freshPk)if(managed[p.id])p.已领=taken.has(p.id);
      archive(g,all,freshPk);
      g.packets=freshPk.slice(0,24);
      g.unread=opened?0:Math.max(0,(g.unread||0)+diff);
    });
  }
  let autoTimer=0,activeKey='';
  function onEvent(k,W){
    if(k==='CHAT_CHANGED'){W.clearTimeout(helpTimer);activeKey='';pendingInvites=[];W.clearTimeout(autoTimer);return}
    if(k!=='MESSAGE_RECEIVED'&&k!=='GENERATION_ENDED')return;
    if(!active()||writing)return;
    const chat=ctx()?.chat||[],last=chat[chat.length-1];
    if(!last||last.is_user||last.is_system)return;
    const id=currentChatId(W),key=id+'|'+chat.length+'|'+(last.send_date||last.swipe_id||0);
    if(key===activeKey)return;
    activeKey=key;
    W.clearTimeout(autoTimer);
    autoTimer=W.setTimeout(async()=>{
      if(destroyed||id!==currentChatId(W)||!active()||key!==activeKey||writing||disabledReason()||last!==(ctx()?.chat||[]).at(-1))return;
      const gc=getChat(W);
      if(gc.auto===false||gc.autoFloor===key||!W.__DL_PHONE__?.gfChat?.ready?.())return;
      const turn=(gc.autoTick||0)+1;
      mutateChat(W,g=>{g.autoFloor=key;g.autoTick=turn});
      if(turn%3===0&&!proseLines(last.mes||'').length){
        const res=await W.__DL_GF_跨时代聊天群__.act('活跃',{自动:true});
        if(!res.ok&&id===currentChatId(W)&&key===activeKey)mutateChat(W,g=>{g.lastError=bound(res.why,90)});
      }
    },1800);
  }
  function profileView(S){
    const C=S.金手指.聊天群,g=getChat(W),a=atlas(C,S),day=S.时空?.外界日期||'';
    const roster=eligible(C,S).map(f=>[f.世界,f.姓名,f.战力,f.时间点,f.性格,f.专长,f.部]);
    const alternate=roster.some(x=>x[1]==='王冬儿')?GF_FRIENDS.兼容阶段:null;
    const people=C.群友.map(f=>{const r=index.get(f.姓名)||f;return {...stamp(f),时钟:localTime(C,f,day),性格:r.性格,习惯:r.习惯,专长:r.专长,想知道:r.想知道,赠礼:r.红包?.map(x=>x.名称+'（'+x.品阶+'·'+x.落点+'）').join('、')||r.赠礼}});
    const job=oldTask(C.跨界,ctx()?.chat||[]),checks={};
    if(job)for(const n of ['主角',...C.群友.map(f=>f.姓名)])checks[n]=gate(S,job,n);
    return copy({response:Math.min(response(C),homeLimit(S)),prestige:C.威望,difficulty,memory:g.memoryKeys||[],people,roster,alternate,worlds:a,ranks,labels:GF_FRIENDS.档名,checks,job,homeLimit:homeLimit(S),targetCap:job?ceilingFor(S,job):0,part:S.时空?.当前部,waiting:C.候援||[],hero:mePower(S),end:resultOf(job,ctx()?.chat||[]),auto:g.auto!==false});
  }


  // ── 兜底内存群聊库（当未启用斗罗小手机或离线测试时使用） ──
  const memByChat = new Map();
  let lastInjectSig = '';
  let injected = false;
  let pendingInvites = [];

  function currentChatId(W) {
    try {
      const c = W && W.SillyTavern && W.SillyTavern.getContext && W.SillyTavern.getContext();
      return String((c && (c.getCurrentChatId ? c.getCurrentChatId() : c.chatId)) || 'default');
    } catch (_) { return 'default'; }
  }
  function blankChat() { return { msgs: [], packets: [], unread: 0, seeded: false }; }
  function getChat(W) {
    try {
      const api = W && W.__DL_PHONE__ && W.__DL_PHONE__.gfChat;
      if (api && typeof api.get === 'function') {
        const g = api.get();
        if (g && typeof g === 'object') return g;
      }
    } catch (_) { /* 退回内存 */ }
    const cid = currentChatId(W);
    if (!memByChat.has(cid)) memByChat.set(cid, blankChat());
    return memByChat.get(cid);
  }
  function mutateChat(W, fn) {
    try {
      const api = W && W.__DL_PHONE__ && W.__DL_PHONE__.gfChat;
      if (api && typeof api.sync === 'function') {
        api.sync(fn);
        return;
      }
    } catch (_) { /* 退回内存 */ }
    const g = getChat(W);
    fn(g);
  }
  function nowHm() {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function seedIfNeeded(stat, W) {
    const G = stat && stat.金手指;
    const C = G && G.聊天群;
    if (!C || !Array.isArray(C.群友) || !C.群友.length) return;
    const cur = getChat(W);
    if (cur.seeded || (cur.msgs && cur.msgs.length)) return;
    const bot = (G.口吻 && G.口吻.名字) || '群主机器人';
    const today = (stat.时空 && stat.时空.外界日期) || '';
    const hm = nowHm();
    mutateChat(W, (gc) => {
      if (gc.seeded || gc.msgs.length) return;
      gc.seeded = true;
      let seq = 1;
      const nid = () => `gc_${Date.now().toString(36)}_${seq++}`;
      gc.msgs.push({ id: nid(), kind: 'bot', who: bot, text: `欢迎「${C.群名片 || '神秘群友'}」加入「${C.群名}」。当前在线群友：${C.群友.map((f) => f.姓名).join('、')}。`, tm: hm, date: today });
      for (const f of C.群友) {
        const meta = friendMeta(f.姓名);
        if (meta && meta.开场白) {
          gc.msgs.push({ id: nid(), kind: 'msg', who: f.姓名, era: worldOf(f), text: meta.开场白, tm: hm, date: today });
        }
      }
    });
  }

  // ── B4 提示词注入：把最近 6 条群消息和未领红包带给正文模型 ──
  function buildInjectText(stat, W) {
    const G = stat && stat.金手指;
    if (!G || G.类型 !== '跨时代聊天群' || !G.聊天群) return '';
    const C = G.聊天群;
    const gc = getChat(W);
    const msgs = (Array.isArray(gc.msgs) ? gc.msgs : [])
      .filter((m) => m && (m.kind === 'me' || m.kind === 'msg' || m.kind === 'shift'))
      .slice(-12);
    const unclaimed = (Array.isArray(gc.packets) ? gc.packets : []).filter((p) => p && !p.已领);

    const lines=['【万界聊天群】'+C.群名+' · 玩家群名片 '+C.群名片+' · 威望 '+C.威望+'。仅主角知情。群友来自各自世界，私信保密。群内新发言独立行用 <群消息> 包围，每行全名｜内容；原样回放在发言人前加【摘录】，不能把旧话再当新消息。',jobText(stat),'群记忆 '+(gc.memory||[]).slice(-8).join('；'),'最近入群及活跃者（世界、战力） '+[...new Set([C.跨界?.委托人,C.跨界?.援手,...msgs.map(m=>m.who),...C.群友.slice(-8).map(f=>f.姓名)])].map(n=>byName(C,n)).filter(Boolean).map(f=>f.姓名+'·'+worldOf(f)+' '+(worldOf(f)===HOME?f.部:wjPower(powerOf(f)))+' · '+f.时间点+' · '+localTime(C,f,stat.时空?.外界日期)+' · '+f.处境+(f.世界线?' · '+f.世界线:'')).join('、')];
    lines.push(emergencyText,'斗罗本界群友没有预设战力，只可同一界面跨时代，不可跨界，凡界与神界不得互通。异界来援受目标界承载、任务限额和主角求援威望限制。当前斗罗异界援手承载 '+wjPower(homeLimit(stat))+'。');
    if(C.候援?.length)lines.push('等候求援（尚未接取） '+C.候援.map(r=>r.委托人+'：'+r.事项).join('；'));
    if (msgs.length) {
      lines.push('最近消息：');
      for (const m of msgs) {
        const tag = m.kind === 'me' ? `${C.群名片 || '主角'}（主角）` : m.kind === 'shift' ? `世界线变动·${m.who}` : `${m.who}${m.era ? '·' + m.era : ''}`;
        const sp = m.sentPacket;
        const body = sp
          ? `[发出红包·${sp.目标 === '拼手气' ? '拼手气' : '致' + sp.目标}] ${sp.名称}${sp.数量 > 1 ? '×' + sp.数量 : ''}${sp.重本源 ? '（重本源）' : ''}｜${m.text || ''}`
          : String(m.text || '');
        lines.push(`- ${tag}：${body.slice(0, 120)}`);
      }
    }
    if (unclaimed.length) {
      lines.push('尚未领取的红包（需玩家点领后进待入账）：');
      for (const p of unclaimed.slice(0, 4)) {
        lines.push(`- ${p.群友}：${p.名称}（${p.品阶 || '白'}阶｜${p.落点}｜${p.说明}）`);
      }
    }
    return lines.join('\n');
  }

  function syncInject(stat, W) {
    const text = buildInjectText(stat, W);
    if (text === lastInjectSig) return;
    try {
      if (injected && typeof uninjectPrompts === 'function') uninjectPrompts([INJECT_ID]);
    } catch (_) { /* 尚未注入 */ }
    injected = false;
    lastInjectSig = text;
    if (!text) return;
    try {
      if (typeof injectPrompts === 'function') {
        injectPrompts([{ id: INJECT_ID, position: 'in_chat', depth: 2, role: 'system', content: text, should_scan: false }]);
        injected = true;
      }
    } catch (e) { console.warn('[斗罗金手指·跨时代聊天群] 提示词注入失败', e); }
  }

  function clearInject() {
    try {
      if (injected && typeof uninjectPrompts === 'function') uninjectPrompts([INJECT_ID]);
    } catch (_) { /* 已撤 */ }
    injected = false;
    lastInjectSig = '';
  }

  // ── 变量结构 ──
  function schema(z, K, tones) {
    const friendShape = {
      姓名:K.str('',16), 部:K.str('斗1',24), 世界:K.str('',24), 成员ID:K.str('',32), 战力:z.number().min(0).max(1e15).optional().catch(undefined), 群昵称:K.str('',24),
      时间点:K.str('',36),处境:K.str('',80),世界线:K.str('',120),入群:K.str('',24),起算:K.str('',12),
      ...Object.fromEntries(['性格','习惯','专长','想知道','改命点','开场白','赠礼'].map(k=>[k,z.string().max(150).optional().catch(undefined)])),
      界限:z.number().optional().catch(undefined),流速:z.number().optional().catch(undefined),





    };
    const spoilerShape = {
      群友: K.str('', 16),
      内容: K.str('', 40),
      状态: K.pick(SPOILER_STATES, '待应验'),
    };
    const chatShape = K.pre((v) => (gfIsPlainObj(v) ? v : {}), z.object({
      群名: K.str('万载斗罗听道群', 12),
      群名片: K.str('', 12),
      人设: K.str('', 60),
      威望: K.int(20, 0, 100),
      威望档: K.derived(),
      群友:K.list(friendShape,100), 已领凭证:K.strList(3000,80),
      求援回执:K.strList(180,64),
      候援:K.list(z.object({来源:K.str('',64),委托人:K.str('',16),事项:K.str('',100),难度:K.str('',12),紧急:z.boolean().catch(false)}),100),
      跨界:z.object({目标部:K.str('',12),来源:K.str('',64),紧急:z.boolean().catch(false),编号:K.str('',64),难度:K.str('',12),锚点:K.str('',100),出发时间:K.str('',96),委托人:K.str('',16),目标:K.str('',24),事项:K.str('',100),状态:K.pick(stages,'已撤回'),援手:K.str('',16),限额:K.int(0,0,1e15),发起:K.str('',24),起始:K.int(0,0,1e8),结果:K.str('',100)}).optional().catch(undefined),
      剧透: K.list(spoilerShape, 12),
      已传功法: K.strList(120, 32),
    })).transform((c) => ({ ...c, 群友:c.群友.map(stamp), 威望档: gfPrestigeTier(c.威望) }));
    return gfBlockSchema(z, '跨时代聊天群', { 聊天群: chatShape }, null, tones);
  }

  // ── 每轮把关 + B4 自动拉新 ──
  function pickInvite(existing, preferPart, rand = Math.random) {
    const have = new Set(existing.map((f) => f && f.姓名));
    
    if(preferPart?.主角?.姓名)have.add(preferPart.主角.姓名);
    if(preferPart?.金手指?.聊天群?.群名片)have.add(preferPart.金手指.聊天群.群名片);
    if(have.has('王冬儿'))have.add('唐舞桐');if(have.has('唐舞桐'))have.add('王冬儿');
    const pool=friendsPool().filter(f=>!have.has(f.姓名));
    if (!pool.length) return null;
    const same=pool.filter(f=>!existing.some(a=>worldOf(a)===f.世界));
    const cand = same.length ? same : pool;
    return cand[Math.floor(rand() * cand.length)];
  }

  function onUpdated(after, before, opts = {}) {
    const G = after && after.金手指;
    if (!G || G.类型 !== '跨时代聊天群' || !gfIsPlainObj(G.聊天群)) return;
    const C = G.聊天群;
    const prevG = before && gfIsPlainObj(before.金手指) && before.金手指.类型 === '跨时代聊天群' ? before.金手指 : null;
    const prevC = prevG && gfIsPlainObj(prevG.聊天群) ? prevG.聊天群 : null;
    const todayStr = (after.时空 && after.时空.外界日期) || '';
    const part = (after.时空 && after.时空.当前部) || null;

    // 1. 保护脚本/玩家维护的聊天群字段不被 AI 篡改
    if (prevC) {
      C.群名 = prevC.群名;
      C.群名片 = prevC.群名片;
      C.人设 = prevC.人设;
      C.威望 = prevC.威望;
      C.群友 = JSON.parse(JSON.stringify(Array.isArray(prevC.群友) ? prevC.群友 : []));
      C.剧透 = JSON.parse(JSON.stringify(Array.isArray(prevC.剧透) ? prevC.剧透 : []));
      C.已传功法 = Array.isArray(prevC.已传功法) ? prevC.已传功法.slice() : [];
      C.候援=copy(prevC.候援||[]);C.求援回执=[...(prevC.求援回执||[])];
      C.已领凭证=[...(prevC.已领凭证||[])]; if(prevC.跨界)C.跨界=copy(prevC.跨界);else delete C.跨界;
    }

    // 跨部与首度完成主线可邀请新的世界。新档开局仅保留四位初始群友。
    let invites = 0;
    if (prevC && before && before.时空 && before.时空.当前部 && part && before.时空.当前部 !== part) {
      invites += 1;
    }
    if (prevG) {
      const prevDoneMain = new Set((Array.isArray(prevG.任务) ? prevG.任务 : [])
        .filter((t) => t && t.类别 === '主线' && t.状态 === '已完成')
        .map((t) => t.标题));
      for (const t of (Array.isArray(G.任务) ? G.任务 : [])) {
        if (t && t.类别 === '主线' && t.状态 === '已完成' && !prevDoneMain.has(t.标题)) {
          invites += 1;
        }
      }
    }
    const rand = typeof opts.rand === 'function' ? opts.rand : Math.random;
    for (let i = 0; i < invites && C.群友.length < 12; i += 1) {
      const f = pickInvite(C.群友, after, rand);
      if (!f) break;
      const entry=fresh(f,todayStr);







      C.群友.push(entry);
      pendingInvites.push({ friend: entry, openLine: f.开场白 || '' });
    }
    C.群友=C.群友.map(stamp);
    C.威望档 = gfPrestigeTier(C.威望);
  }

  // ── 主角可发红包物品/本源/功法枚举与扣减 ──
  function collectSendableItems(stat) {
    const out = { 财物器物: [], 自身本源: [], 功法感悟: [] };
    if (!gfIsPlainObj(stat)) return out;
    const H = gfIsPlainObj(stat.主角) ? stat.主角 : {};
    const C = stat.金手指 && gfIsPlainObj(stat.金手指.聊天群) ? stat.金手指.聊天群 : {};
    const sentSet = new Set(Array.isArray(C.已传功法) ? C.已传功法 : []);

    // 1. 财物器物：行囊（含本源奇物/仙草/丹药/材料等）、钱包、魂导器、定装炮弹、已装魂骨、神器
    if (gfIsPlainObj(stat.行囊)) {
      for (const [k, v] of Object.entries(stat.行囊)) {
        if (!k || !gfIsPlainObj(v)) continue;
        const maxN = Math.trunc(Number(v.数量 == null ? 1 : v.数量));
        if (!(maxN > 0)) continue;
        const desc = [v.品级, v.年限 ? `${v.年限}年` : '', v.说明].filter(Boolean).join('｜') || `${v.类别 || '行囊'}物品`;
        out.财物器物.push({ key: `bag:${k}`, tab: '财物器物', 子类: v.类别 || '行囊', 名称: k, 原名: k, 最大数量: maxN, 单位: '件', 说明: clip(desc, 60) });
      }
    }
    if (gfIsPlainObj(stat.钱包)) {
      for (const [k, v] of Object.entries(stat.钱包)) {
        const amt = Math.trunc(Number(v));
        if (!k || !(amt > 0)) continue;
        out.财物器物.push({ key: `coin:${k}`, tab: '财物器物', 子类: '货币', 名称: k, 原名: k, 最大数量: amt, 单位: k, 说明: '主角随身货币资财' });
      }
    }
    if (gfIsPlainObj(H.装备)) {
      if (gfIsPlainObj(H.装备.魂导器)) {
        for (const [k, v] of Object.entries(H.装备.魂导器)) {
          if (!k || !gfIsPlainObj(v)) continue;
          out.财物器物.push({ key: `gear:${k}`, tab: '财物器物', 子类: '魂导器', 名称: k, 原名: k, 最大数量: 1, 单位: '件', 说明: clip(`${v.等级 || 1}级${v.大类 || ''}魂导器｜${v.用途 || '实战器物'}`, 60) });
        }
      }
      if (gfIsPlainObj(H.装备.定装炮弹)) {
        for (const [k, v] of Object.entries(H.装备.定装炮弹)) {
          if (!k || !gfIsPlainObj(v)) continue;
          const maxN = Math.trunc(Number(v.数量 == null ? 1 : v.数量));
          if (!(maxN > 0)) continue;
          out.财物器物.push({ key: `shell:${k}`, tab: '财物器物', 子类: '定装炮弹', 名称: k, 原名: k, 最大数量: maxN, 单位: '枚', 说明: `${v.等级 || 1}级定装魂导炮弹` });
        }
      }
    }
    if (gfIsPlainObj(H.魂骨)) {
      for (const [slot, v] of Object.entries(H.魂骨)) {
        if (!slot || !gfIsPlainObj(v) || !v.名称) continue;
        out.财物器物.push({ key: `bone:${slot}`, tab: '财物器物', 子类: '魂骨', 名称: v.名称, 原名: slot, 最大数量: 1, 单位: '块', 说明: clip(`自剥${slot}魂骨${v.年限 ? '·' + v.年限 + '年' : ''}`, 60) });
      }
    }
    if (H.神途 && gfIsPlainObj(H.神途.神器)) {
      for (const [k, v] of Object.entries(H.神途.神器)) {
        if (!k || !gfIsPlainObj(v)) continue;
        out.财物器物.push({ key: `art:${k}`, tab: '财物器物', 子类: '神器', 名称: k, 原名: k, 最大数量: 1, 单位: '件', 说明: clip(v.说明 || '主角所持神器', 60) });
      }
    }

    // 2. 自身本源：血脉精血、武魂本源、神力/魂力本源、精神本源、魂兽生命本源、诸天猎场世界本源
    if (gfIsPlainObj(H.血脉)) {
      for (const [k, v] of Object.entries(H.血脉)) {
        if (!k || !gfIsPlainObj(v)) continue;
        out.自身本源.push({
          key: `origin:blood:${k}`, tab: '自身本源', 子类: '血脉本源', 名称: `${k}本源精血`, 原名: k, 最大数量: 1, 单位: '滴',
          说明: clip(`${v.源位 || '真脉'}·浓度${v.浓度 ?? 50}%｜${v.天赋 || '蕴含自身血脉本源之力'}`, 60), 可重本源: true,
        });
      }
    }
    if (gfIsPlainObj(H.武魂)) {
      for (const [k, v] of Object.entries(H.武魂)) {
        if (!k || !gfIsPlainObj(v)) continue;
        out.自身本源.push({
          key: `origin:soul:${k}`, tab: '自身本源', 子类: '武魂本源', 名称: `${k}本源烙印`, 原名: k, 最大数量: 1, 单位: '道',
          说明: clip(`${v.品质 || '普通'}·${v.形态 || '武魂'}本源气息与法则烙印`, 60), 可重本源: true,
        });
      }
    }
    if (H.姓名 || Object.keys(H).length) {
      if (H.神阶 || (H.神途 && H.神途.神位)) {
        const godNm = (H.神途 && H.神途.神位 && H.神途.神位.神名) || H.神阶 || '神祇';
        out.自身本源.push({
          key: 'origin:power:divine', tab: '自身本源', 子类: '神力本源', 名称: `${godNm}一缕神力本源`, 原名: godNm, 最大数量: 1, 单位: '缕',
          说明: '凝练自身精纯神力与神则真意，可护身伐髓或洗礼群友根基', 可重本源: true,
        });
      } else {
        out.自身本源.push({
          key: 'origin:power:soul', tab: '自身本源', 子类: '魂力本源', 名称: '自身精纯魂力本源', 原名: '魂力', 最大数量: 1, 单位: '缕',
          说明: `凝练${H.魂力等级 || 10}级精纯魂力本源赠予群友温养经脉`, 可重本源: true,
        });
      }
      out.自身本源.push({
        key: 'origin:spirit', tab: '自身本源', 子类: '精神本源', 名称: '识海精神本源灵光', 原名: '精神力', 最大数量: 1, 单位: '缕',
        说明: `分出识海精神本源灵光（精神力${(H.精神力 && H.精神力.点数) || 100}）助群友稳固神魂`, 可重本源: true,
      });
      if (H.出身 === '魂兽' && Number(H.修为年限) >= 1000) {
        out.自身本源.push({
          key: 'origin:beast', tab: '自身本源', 子类: '魂兽本源', 名称: `${H.种族 || '魂兽'}生命本源精粹`, 原名: H.种族 || '魂兽', 最大数量: 1, 单位: '团',
          说明: `凝练${H.修为年限}年魂兽生命本源精粹`, 可重本源: true,
        });
      }
    }
    if (stat.叙事核心 && stat.叙事核心.核心 === '诸天猎场' && Number(stat.叙事核心.本源) >= 1) {
      const wMax = Math.trunc(Number(stat.叙事核心.本源));
      out.自身本源.push({
        key: 'origin:world', tab: '自身本源', 子类: '世界本源', 名称: '诸天猎场·世界本源', 原名: '世界本源', 最大数量: wMax, 单位: '点',
        说明: '诸天猎场凝练的世界本源，可洗练根骨、逆补缺憾', 可重本源: false,
      });
    }

    // 3. 功法感悟：功法、自创魂技、领域、天赋能力（手抄拓印，不删主角原项，每门限传 1 次防刷分）
    const addKnow = (dict, prefix, sub, wrapName, fallback) => {
      if (!gfIsPlainObj(dict)) return;
      for (const [k, v] of Object.entries(dict)) {
        if (!k || !gfIsPlainObj(v)) continue;
        const d = [v.类别, v.熟练度, v.层数, v.层次, v.效果].filter(Boolean).join('｜') || fallback;
        out.功法感悟.push({
          key: `know:${prefix}:${k}`, tab: '功法感悟', 子类: sub, 名称: wrapName(k), 原名: k, 最大数量: 1, 单位: '份',
          说明: clip(d, 60), 已传: sentSet.has(k),
        });
      }
    };
    addKnow(H.功法, 'art', '功法手札', (k) => `《${k}》手抄孤本`, '主角亲录修炼功法心诀');
    addKnow(H.自创魂技, 'self', '招式感悟', (k) => `「${k}」创招玉简`, '主角自创魂技的运力真解');
    addKnow(H.领域, 'domain', '领域感悟', (k) => `「${k}」领域拓印`, '主角对自身领域的法则感悟');
    addKnow(H.天赋能力, 'talent', '天赋心得', (k) => `「${k}」天赋心得`, '主角对自身天赋能力的运用法门');
    return out;
  }

  function applySentPacketCost(stat, C, item, qty, heavy) {
    const H = gfIsPlainObj(stat.主角) ? stat.主角 : (stat.主角 = {});
    const k = item.原名;
    if (item.key.startsWith('bag:')) {
      if (stat.行囊 && gfIsPlainObj(stat.行囊[k])) {
        const rem = Math.trunc(Number(stat.行囊[k].数量 == null ? 1 : stat.行囊[k].数量)) - qty;
        if (rem <= 0) delete stat.行囊[k];
        else stat.行囊[k].数量 = rem;
      }
      return `行囊扣除「${k}」×${qty}`;
    }
    if (item.key.startsWith('coin:')) {
      if (stat.钱包 && k in stat.钱包) {
        const rem = Math.trunc(Number(stat.钱包[k]) || 0) - qty;
        if (rem <= 0) delete stat.钱包[k];
        else stat.钱包[k] = rem;
      }
      return `钱包扣除 ${qty} ${k}`;
    }
    if (item.key.startsWith('gear:')) {
      if (H.装备 && H.装备.魂导器) delete H.装备.魂导器[k];
      return `赠出魂导器「${k}」`;
    }
    if (item.key.startsWith('shell:')) {
      if (H.装备 && H.装备.定装炮弹 && H.装备.定装炮弹[k]) {
        const rem = Math.trunc(Number(H.装备.定装炮弹[k].数量) || 1) - qty;
        if (rem <= 0) delete H.装备.定装炮弹[k];
        else H.装备.定装炮弹[k].数量 = rem;
      }
      return `赠出「${k}」×${qty}`;
    }
    if (item.key.startsWith('bone:')) {
      if (H.魂骨) delete H.魂骨[k];
      return `剥离${k}魂骨「${item.名称}」相赠`;
    }
    if (item.key.startsWith('art:')) {
      if (H.神途 && H.神途.神器) delete H.神途.神器[k];
      return `赠出神器「${k}」`;
    }
    if (item.key === 'origin:world') {
      if (stat.叙事核心) stat.叙事核心.本源 = Math.max(0, Math.trunc(Number(stat.叙事核心.本源) || 0) - qty);
      return `消耗世界本源 ${qty} 点`;
    }
    if (item.key.startsWith('origin:')) {
      if (!gfIsPlainObj(H.资源)) H.资源 = { 气血: 100, 魂力: 100, 精神: 100 };
      const ratio = heavy ? 0.5 : 0.7;
      H.资源.气血 = Math.max(10, Math.round((Number(H.资源.气血) || 100) * ratio));
      H.资源.魂力 = Math.max(10, Math.round((Number(H.资源.魂力) || 100) * ratio));
      H.资源.精神 = Math.max(10, Math.round((Number(H.资源.精神) || 100) * ratio));
      if (!gfIsPlainObj(H.生效状态)) H.生效状态 = {};
      H.生效状态.本源亏空 = {
        类型: '限制',
        数值: heavy ? -12 : -4,
        剩余: heavy ? '斗罗历七日内温养可复' : '斗罗历三日内调息可复',
        来源: `凝练「${item.名称}」发群红包`,
      };
      let extraCost = '气血/魂力/精神暂耗三成，挂三日「本源亏空」';
      if (heavy) {
        if (item.key.startsWith('origin:blood:') && H.血脉 && H.血脉[k]) {
          H.血脉[k].浓度 = Math.max(5, Math.round((Number(H.血脉[k].浓度) || 50) - 10));
          extraCost = `倾注核心精血，「${k}」血脉浓度永久 -10，挂七日「本源亏空」`;
        } else if (item.key === 'origin:beast' && Number(H.修为年限) >= 1000) {
          H.修为年限 = Math.max(100, Math.round(Number(H.修为年限) * 0.95));
          extraCost = '倾注生命核心本源，魂兽修为年限永久折损 5%，挂七日「本源亏空」';
        } else if (item.key === 'origin:spirit' && H.精神力 && Number(H.精神力.点数) > 20) {
          H.精神力.点数 = Math.max(10, Math.round(Number(H.精神力.点数) * 0.92));
          extraCost = '倾注识海核心本源，精神力点数永久折损 8%，挂七日「本源亏空」';
        } else if (Number(H.魂力等级) > 11) {
          H.魂力等级 = Math.max(1, Math.trunc(Number(H.魂力等级)) - 1);
          extraCost = '倾注核心修为本源，魂力等级永久 -1，挂七日「本源亏空」';
        } else {
          extraCost = '倾注核心本源，气血/魂力/精神折半并挂七日重度「本源亏空」';
        }
      }
      return extraCost;
    }
    if (item.key.startsWith('know:')) {
      if (!Array.isArray(C.已传功法)) C.已传功法 = [];
      if (!C.已传功法.includes(k)) {
        C.已传功法.push(clip(k, 32));
        if (C.已传功法.length > 120) C.已传功法.splice(0, C.已传功法.length - 120);
      }
      return `手抄拓印「${k}」（自身保留原功法，本门群内限传一回）`;
    }
    return '已发出';
  }

  // ── 互动操作：发言 / 活跃 / 领红包 / 发红包 ──
  function sanitizePacket(raw, sender, part, todayStr) {
    if (!gfIsPlainObj(raw) || !String(raw.名称 || '').trim()) return null;
    const rawDrop = String(raw.落点 || '行囊').trim();
    const safeDrop = (rawDrop === '面板' || !GF_DROP_TARGETS.includes(rawDrop)) ? '行囊' : gfFixDropTarget(rawDrop, part);
    const grade=String(raw.品阶||raw.品级||'').trim().replace(/[阶品色级]$/u,'');const tier=GF_REWARD_TIERS.includes(grade)?grade:'黄';
    const meta = friendMeta(sender);
    return {
      id: `pk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      群友: sender,
      封: (meta && meta.封口) || '散修',
      祝福: clip(raw.祝福 || raw.说明 || raw.名称, 40),
      名称: clip(raw.名称, 20),
      品阶: tier,
      出处: meta?.世界||HOME,
      说明: clip(raw.说明 || '群友隔空相赠之物。', 175),
      落点: safeDrop,
      日期: todayStr,
      已领: false,
    };
  }

  async function act(action, payload, stat, env) {
    const G = stat && stat.金手指;
    const C = G && G.聊天群;
    if (!C) return { ok: false, why: '找不到跨时代聊天群数据' };
    const part = (stat.时空 && stat.时空.当前部) || null;
    const todayStr = (stat.时空 && stat.时空.外界日期) || '';
    const W = env && env.W;
    C.群友=(C.群友||[]).map(stamp);
    if(!W?.__DL_PHONE__?.gfChat?.ready?.())return bad('请先加载配套小手机，或稍候再试。');
    migrateStat(stat,W);
    const extra=await extend(action,payload,stat,env);if(extra)return extra;

    if (action === '领红包') {
      const gc = getChat(W);
      let pk = null;
      if (payload && payload.id && Array.isArray(gc.packets)) {
        pk = gc.packets.find((p) => p && p.id === payload.id) || null;
      }

      if (!pk) return { ok: false, why: '找不到这个红包' };
      if (pk.已领) return { ok: false, why: '这个红包已经领过了' };
      if((C.已领凭证||[]).includes(pk.id))return bad('这个红包已经领过了。');C.已领凭证=[pk.id,...(C.已领凭证||[])].slice(0,3000);
      const rawDrop = String(pk.落点 || '行囊').trim();
      const safeDrop = (rawDrop === '面板' || !GF_DROP_TARGETS.includes(rawDrop)) ? '行囊' : gfFixDropTarget(rawDrop, part);
      const reward = enqueue(G, {
        名称: (/封存样本/u.test(pk.说明)?'封存·':'')+clip(pk.名称,20) || '群友红包',
        品阶: GF_REWARD_TIERS.includes(pk.品阶) ? pk.品阶 : '黄',
        来源: '红包',红包凭证:[pk.id],
        出处: pk.出处||HOME,
        说明: clip(wjCleanText(pk.说明), 240),
        落点: safeDrop,
        日期: todayStr || pk.日期 || '',
      }, part);
      if(!reward.ok)return reward; return { ok: true, id: pk.id || null, 奖励: reward.奖励, 群友: pk.群友 || '' };
    }

    if (action !== '发言' && action !== '活跃' && action !== '发红包') return { ok: false, why: `不支持的操作：${action}` };
    const isSendPk = action === '发红包';
    let sendItem = null, sendQty = 1, sendTarget = '拼手气', sendWish = '', sendHeavy = false;
    if (isSendPk) {
      if (!Array.isArray(C.群友) || !C.群友.length) return { ok: false, why: '群里还没有群友，暂时没法发红包' };
      const all = collectSendableItems(stat);
      const flat = [...all.财物器物, ...all.自身本源, ...all.功法感悟];
      const wantKey = String((payload && payload.key) || '').trim();
      sendItem = flat.find((x) => x.key === wantKey) || null;
      if (!sendItem) return { ok: false, why: '找不到要塞进红包的物品或本源（可能已被消耗）' };
      if (sendItem.已传) return { ok: false, why: `「${sendItem.原名 || sendItem.名称}」已在群里传授过，同一门功法感悟限发一回` };
      const reqQty = payload && payload.数量 != null ? Math.trunc(Number(payload.数量)) : 1;
      if (!(reqQty >= 1)) return { ok: false, why: '红包数量至少为 1' };
      if (reqQty > (sendItem.最大数量 || 1)) return { ok: false, why: `数量不足：当前最多可发 ${sendItem.最大数量}${sendItem.单位 || '件'}` };
      sendQty = reqQty;
      const rawTarget = clip(payload && payload.目标, 16) || '拼手气';
      if (rawTarget !== '拼手气' && !C.群友.some((f) => f && f.姓名 === rawTarget)) {
        return { ok: false, why: `「${rawTarget}」不在当前群友名单中` };
      }
      sendTarget = rawTarget;
      sendWish = clip(payload && payload.寄语, 40) || '一点心意，助道友破局';
      sendHeavy = !!(payload && payload.重本源 && sendItem.可重本源);
    }
    const isSpeak = action === '发言';
    const userText = isSpeak ? clip(payload && payload.文本, 200) : '';
    const isSpoiler = isSpeak && !!(payload && payload.剧透);
    if (isSpeak && !userText) return { ok: false, why: '还没写要说的话' };

    const gc = getChat(W);
    const recentMsgs = (Array.isArray(gc.msgs) ? gc.msgs : [])
      .filter((m) => m && (m.kind === 'me' || m.kind === 'msg' || m.kind === 'bot' || m.kind === 'shift'))
      .slice(-10)
      .map((m) => `${m.kind === 'me' ? (C.群名片 || '主角') : (m.who || '系统')}：${m.sentPacket ? `[发出红包：${m.sentPacket.名称}] ${m.text}` : m.text}`)
      .join('\n') || '（暂无群聊记录）';

    const selected=groupCast(C,gc,userText, isSendPk?sendTarget:null);
    const friendsText=selected.map(f=>bio(C,f,todayStr,stat)).join('\n');




    const spoilersText = (C.剧透 || []).length
      ? C.剧透.map((s) => `${s.群友}：${s.内容}（${s.状态}）`).join('；')
      : '无';

    const pkActionDesc = isSendPk
      ? `【主角发出${sendTarget === '拼手气' ? '群内拼手气红包' : `专属红包（指定群友：${sendTarget}）`}】红包物品：${sendItem.名称}${sendQty > 1 ? ` ×${sendQty}${sendItem.单位 || ''}` : ''}（类别：${sendItem.子类}${sendHeavy ? '｜主角倾注自身核心重本源凝成，价值极重' : ''}｜效用说明：${sendItem.说明}）｜红包寄语：「${sendWish}」。请让${sendTarget === '拼手气' ? '群内最契合或手最快的一位群友抢到拆开，其余群友围观惊叹' : `「${sendTarget}」拆开专属红包并郑重回应，其余群友旁观议论`}；按宝物/本源/功法价值与对拆包人处境的帮助上调威望变化（高阶奇珍或重本源可加 6～15），若足以改易其异时空命运则输出世界线更新，若受恩极重可由该群友回赠 1 个符合其时代身家的谢礼红包。`
      : '';

    const baseCtx = gfPromptContext(stat, env);
    const tpl=(typeof GF_PROMPT_CHAT==='string'?GF_PROMPT_CHAT:'')+'\n'+emergencyText+' 生死求援时在消息内容开头写[求援]，同时填写委托；当事人可凭世界线主动发起普通委托，日常不必每轮发。其他人不得代为发布。等候者：'+((C.候援||[]).map(x=>x.委托人).join('、')||'无');
    const prompt = gfFillTemplate(tpl, {
      ...baseCtx,
      群友: friendsText,
      群记忆:(gc.memory||[]).slice(-16).join('；')||'无', 跨界进度:jobText(stat),
      最近群聊: recentMsgs,
      群名片: C.群名片 || '神秘群友',
      人设: C.人设 || '（未设）',
      威望: `${C.威望}（${C.威望档}）`,
      剧透: spoilersText,
      主角发言: isSendPk ? pkActionDesc : (isSpeak ? `${isSpoiler ? '【主角标记剧透】' : ''}${userText}` : ''),
    });

    let res;
    try {
      res = await env.generate([
        { role: 'system', content: prompt },
        { role: 'user', content: isSendPk ? `主角（${C.群名片 || '神秘群友'}）向群内发出了红包「${sendItem.名称}${sendQty > 1 ? ' ×' + sendQty : ''}」（${sendTarget === '拼手气' ? '群内拼手气' : '指定给 ' + sendTarget}），寄语：${sendWish}。请生成群友拆包反应 JSON。` : (isSpeak ? `主角（${C.群名片 || '神秘群友'}）在群里发言：${userText}` : '请生成本轮群内主动活跃或旧剧透后续，只输出一个合法 JSON 对象。') },
      ], { tag: 'gf-chat' });
    } catch (e) {
      return { ok: false, why: `群聊后台生成失败或超时：${(e && e.message) || e}` };
    }

    const rawText = typeof res === 'string' ? res : (res && res.text) || '';
    const parsed = gfParseJsonObject(rawText);
    if (!parsed || !Array.isArray(parsed.消息)) {
      return { ok: false, why: '群聊返回格式不对（未拿到 JSON 消息数组），可重试' };
    }
    parsed.消息=parsed.消息.filter(a=>a&&typeof a.内容==='string'&&a.内容.trim()&&selected.some(f=>f.姓名===String(a.发言||'').trim()));
    if(!parsed.消息.length)return bad('没有收到本轮群友的有效回复，未扣除物品。');
    if(isSendPk&&sendTarget!=='拼手气'&&!parsed.消息.slice(0,10).some(a=>a.发言===sendTarget))return bad('指定群友尚未接收，未扣除物品。');
    let sentPacket = null;
    if (isSendPk && sendItem) {
      const costNote = applySentPacketCost(stat, C, sendItem, sendQty, sendHeavy);
      sentPacket = {
        id: `spk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        名称: sendItem.名称,
        数量: sendQty,
        单位: sendItem.单位 || '件',
        子类: sendItem.子类,
        目标: sendTarget,
        寄语: sendWish,
        重本源: sendHeavy,
        代价说明: costNote,
      };
    }

    const botName = (G.口吻 && G.口吻.名字) || '群主机器人';
    const joinedByName = new Map(selected.map((f) => [f.姓名, f]));
    const cleanMsgs = [];
    let newPacket = null;
    for (const item of parsed.消息) {
      if (!gfIsPlainObj(item)) continue;
      const who = clip(item.发言, 16);
      const text = clip(item.内容, 240);
      if (!who || !text) continue;
      const isBot = who === botName || who === '群主机器人';
      const f = joinedByName.get(who);
      if (!isBot && !f) continue; // 拦截未入群/外书人物
      let pk = null;
      if (!isBot && item.红包) {
        pk = packetPolicy(sanitizePacket(item.红包, who, part, todayStr),f,stat);
        if (pk) newPacket = pk;
      }
      cleanMsgs.push({
        kind: isBot ? 'bot' : 'msg',
        who: isBot ? botName : who,
        era: f ? worldOf(f) : '',
        text,
        packet: pk,
      });
      if (cleanMsgs.length >= 10) break;
    }

    // 威望变化夹在 -15..15
    const previous=C.威望||0;let delta = Math.max(-15, Math.min(15, Math.trunc(Number(parsed.威望变化) || 0)));
    C.威望 = Math.max(0, Math.min(100, (C.威望 || 0) + delta));
    delta=C.威望-previous;
    C.威望档 = gfPrestigeTier(C.威望);

    // 剧透更新（上限 12）
    const spList = Array.isArray(C.剧透) ? C.剧透.slice() : [];
    const cleanSpoilers = [];
    let addedPendingSpoiler = false;
    for (const s of (Array.isArray(parsed.剧透更新) ? parsed.剧透更新 : [])) {
      if (!gfIsPlainObj(s)) continue;
      const who = clip(s.群友, 16);
      const content = clip(s.内容, 40);
      const st = SPOILER_STATES.includes(s.状态) ? s.状态 : '待应验';
      if (!who || !content || !joinedByName.has(who)) continue;
      const idx = spList.findIndex((x) => x.群友 === who && x.内容 === content);
      if (idx >= 0) spList[idx] = { 群友: who, 内容: content, 状态: st };
      else {
        spList.push({ 群友: who, 内容: content, 状态: st });
        if (st === '待应验') addedPendingSpoiler = true;
      }
      cleanSpoilers.push({ 群友: who, 内容: content, 状态: st });
    }
    if (isSpoiler && !addedPendingSpoiler && C.群友.length) {
      const hitFriend = C.群友.find((f) => userText.includes(f.姓名)) || C.群友[0];
      const auto = { 群友: hitFriend.姓名, 内容: clip(userText.replace(/^@\S+\s*/u, ''), 40), 状态: '待应验' };
      spList.push(auto);
      cleanSpoilers.push(auto);
    }
    C.剧透 = spList.slice(-12);

    // 世界线更新
    const cleanShifts = [];
    for (const w of (Array.isArray(parsed.世界线更新) ? parsed.世界线更新 : [])) {
      if (!gfIsPlainObj(w)) continue;
      const who = clip(w.姓名, 16);
      const wl = clip(w.世界线, 60);
      const f = joinedByName.get(who);
      if (!f || !wl || f.世界线 === wl) continue;
      f.世界线 = wl;
      cleanShifts.push({ 姓名: who, 世界线: wl });
    }
    const mem=(Array.isArray(parsed.记忆)?parsed.记忆:[]).filter(v=>typeof v==='string'&&/^(关系|承诺|交易|事件)[｜|].+/u.test(v)).slice(-4);
    const aidNote=backgroundAid(stat,cleanMsgs,parsed.委托,todayStr);
    return {
      ok:true,mem,note:aidNote||undefined,
      userText,
      isSpoiler,
      发包: sentPacket,
      消息: cleanMsgs,
      威望变化: delta,
      威望: C.威望,
      威望档: C.威望档,
      剧透更新: cleanSpoilers,
      世界线更新: cleanShifts,
      新红包: newPacket,
      via: (res && res.via) || 'tavern',
    };
  }

  function afterAct(action, res, stat, ctx) {
    const W = ctx && ctx.W;
    const todayStr = (stat && stat.时空 && stat.时空.外界日期) || '';
    const hm = nowHm();
    if(!['发言','活跃','发红包','领红包'].includes(action)){
      mutateChat(W,g=>applyExtra(g,res,stat));syncInject(stat,W);return;
    }
    if (action === '领红包') {
      if (res && res.id) {
        mutateChat(W, (gc) => {
          const pk = (gc.packets || []).find((p) => p && p.id === res.id);
          if(pk){pk.已领=true;gc.storyClaim??={};gc.storyClaim[pk.id]=true;applyExtra(gc,res,stat);}
        });
      }
      syncInject(stat, W);
      return;
    }
    if (action === '发言' || action === '活跃' || action === '发红包') {
      seedIfNeeded(stat, W);
      mutateChat(W, (gc) => {
        gc.seeded = true;
        let seq = 1;
        const nid = () => `gc_${Date.now().toString(36)}_${seq++}`;
        if (action === '发言' && res.userText) {
          gc.msgs.push({
            id: nid(), kind: 'me', who: (stat.金手指.聊天群 && stat.金手指.聊天群.群名片) || '神秘群友',
            text: res.userText, tm: hm, date: todayStr,
            spoiler: !!res.isSpoiler, spoilerState: res.isSpoiler ? '待应验' : null,
          });
        } else if (action === '发红包' && res.发包) {
          gc.msgs.push({
            id: nid(), kind: 'me', who: (stat.金手指.聊天群 && stat.金手指.聊天群.群名片) || '神秘群友',
            text: res.发包.寄语 || `发出红包：${res.发包.名称}`, tm: hm, date: todayStr,
            sentPacket: res.发包,
          });
        }
        for (const m of (res.消息 || [])) {
          if (m.packet) {
            gc.packets.unshift(m.packet);

          }
          gc.msgs.push({
            id: nid(), kind: m.kind, who: m.who, era: m.era || '',
            text: m.text, 求援源:m.求援源, tm: hm, date: todayStr, packetId: m.packet ? m.packet.id : null,
          });
        }
        for (const sh of (res.世界线更新 || [])) {
          gc.msgs.push({
            id: nid(), kind: 'shift', who: sh.姓名, text: sh.世界线, tm: hm, date: todayStr,
          });
        }
        applyExtra(gc,res,stat);
        // 如果小手机聊天群页当前没开着，累计未读
        try {
          const openGc = W && W.__DL_PHONE__ && W.__DL_PHONE__.gfChat && typeof W.__DL_PHONE__.gfChat.isVisible === 'function' && W.__DL_PHONE__.gfChat.isVisible();
          if (!openGc) gc.unread = (gc.unread || 0) + (res.消息 || []).length;
        } catch (_) { /* ignore */ }
      });
      syncInject(stat, W);
    }
  }

  function onSync(stat, ctx) {
    const W = ctx && ctx.W;
    if (!stat || !stat.金手指 || stat.金手指.类型 !== '跨时代聊天群') {
      clearInject();
      return;
    }
    if(!W.__DL_PHONE__?.gfChat?.ready?.()){clearInject();return;}
    migrateChat(stat,W);
    seedIfNeeded(stat,W);
    mergeProse(stat,W);
    if (pendingInvites.length) {
      const list = pendingInvites.splice(0);
      const bot = (stat.金手指.口吻 && stat.金手指.口吻.名字) || '群主机器人';
      const todayStr = (stat.时空 && stat.时空.外界日期) || '';
      const hm = nowHm();
      mutateChat(W, (gc) => {
        let seq = 1;
        const nid = () => `gc_${Date.now().toString(36)}_inv${seq++}`;
        for (const inv of list) {
          gc.msgs.push({ id: nid(), kind: 'bot', who: bot, text: `新群友「${inv.friend.姓名}」（${worldOf(inv.friend)}）已加入本群！`, tm: hm, date: todayStr });
          if (inv.openLine) gc.msgs.push({ id: nid(), kind: 'msg', who: inv.friend.姓名, era: worldOf(inv.friend), text: inv.openLine, tm: hm, date: todayStr });
          gc.unread = (gc.unread || 0) + 1;
        }
      });
    }
    syncInject(stat, W);
  }

  function onDestroy() {
    clearInject();
    W.clearTimeout(helpTimer);W.clearTimeout(autoTimer);
  }

  function pageData() {
    return { friends: [...friendsPool(),GF_FRIENDS.兼容阶段].map((f) => ({ 姓名: f.姓名, 部: f.部, 封口: f.封口, 世界:f.世界, 战力:f.战力 })) };
  }

  function bridge({ W, latestStat }) {
    return {
      chatState: () => getChat(W),
      inspect:()=>{const s=latestStat();return s?.金手指?.类型==='跨时代聊天群'?profileView(s):null},
      power:n=>index.get(n)?.战力,
      buildInject: (stat) => buildInjectText(stat, W),
      sendableItems: (stat) => collectSendableItems(stat || (typeof latestStat === 'function' ? latestStat() : null)),
    };
  }

  return { onEvent, schema, onUpdated, act, afterAct, onSync, onDestroy, pageData, bridge, collectSendableItems };
})();

const GF_PAGE = "/* 金手指 · 主页面代码的共用部分（状态栏系统页外壳 + 正文 <系统> 六皮标签）\n * build.py 把 本文件 + 页面/<类型>.js 拼起来，末尾加一句 return DLGF_PAGE_<类型>(GF, INFO, BRIDGE, DLGF_SHARED(GF, INFO, BRIDGE))，\n * 整段由金手指脚本在主页面里用 new Function('GF', 'INFO', 'BRIDGE', 代码) 执行。\n * 视觉红线：无朱砂主色、无大圆角（≤4px）、无 emoji 图标、无远程资源、三档动效（full / reduced→lite / off）+ prefers-reduced-motion。\n */\nfunction DLGF_SHARED(GF, INFO, BRIDGE) {\n  const esc = (s) => String(s == null ? '' : s).replace(/[&<>\"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[c]));\n  const TIER = ['彩', '金', '红', '紫', '黄', '白'];\n  const SYS_KEY = { 未来模拟器: 'sim', 深蓝加点: 'pts', 诸天代打: 'hero', 签到打卡: 'sign', 抽奖: 'gacha', 跨时代聊天群: 'chat' };\n  const gfOf = (st) => (st && st.金手指 && typeof st.金手指 === 'object' ? st.金手指 : null);\n  const mine = (st) => { const g = gfOf(st); return !!g && g.类型 === GF; };\n\n  function dayNo(s) {\n    const m = /(前)?(\\d{1,9})年(\\d{1,2})月(\\d{1,2})日/u.exec(String(s || ''));\n    if (!m) return null;\n    const y0 = (m[1] ? -1 : 1) * Number(m[2]), mo = Number(m[3]), d = Number(m[4]);\n    const y = y0 - (mo <= 2 ? 1 : 0), era = Math.floor(y / 400), yoe = y - era * 400;\n    const doy = Math.floor((153 * ((mo + 9) % 12) + 2) / 5) + d - 1;\n    return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;\n  }\n  const daysTo = (from, to) => { const a = dayNo(from), b = dayNo(to); return a == null || b == null ? null : b - a; };\n  const short = (s) => { const m = /(\\d{1,2})月(\\d{1,2})日/u.exec(String(s || '')); return m ? `${m[1].padStart(2, '0')}.${m[2].padStart(2, '0')}` : '—'; };\n  const year = (s) => { const m = /(前)?(\\d{1,9})年/u.exec(String(s || '')); return m ? (m[1] ? '前' : '') + m[2] : '—'; };\n  const tierIn = (text) => { const m = /([彩金红紫黄白])阶/u.exec(String(text || '')); return m ? m[1] : null; };\n\n  function motionOf(kit) {\n    const raw = (kit && kit.motion) || (document.documentElement.dataset.dlMotion) || 'full';\n    if (raw === 'off') return 'off';\n    try { if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'off'; } catch (_) { /* ignore */ }\n    return raw === 'reduced' || raw === 'lite' ? 'lite' : 'full';\n  }\n  const still = (kit) => motionOf(kit) !== 'full';\n\n  function frag(html) {\n    const t = document.createElement('template');\n    t.innerHTML = String(html || '').trim();\n    return t.content.firstElementChild;\n  }\n\n  function typeIn(el, text, kit, speed = 26) {\n    if (!el) return;\n    if (el._typing) { clearInterval(el._typing); el._typing = null; }\n    const s = String(text || '');\n    if (still(kit)) { el.innerHTML = `<q>${esc(s)}</q>`; return; }\n    let i = 0;\n    const q = document.createElement('q');\n    const cur = document.createElement('i');\n    cur.className = 'cur';\n    el.replaceChildren(q, cur);\n    el._typing = setInterval(() => {\n      if (!el.isConnected) { clearInterval(el._typing); el._typing = null; return; }\n      i += 1;\n      q.textContent = s.slice(0, i);\n      if (i >= s.length) {\n        clearInterval(el._typing); el._typing = null;\n        setTimeout(() => { if (cur.isConnected) cur.remove(); }, 1600);\n      }\n    }, speed);\n  }\n\n  function roll(el, to, kit, ms = 700) {\n    if (!el) return;\n    let tn = [...el.childNodes].find((n) => n.nodeType === 3);\n    if (!tn) tn = el.insertBefore(document.createTextNode(''), el.firstChild);\n    const from = Number(el.dataset.v != null ? el.dataset.v : parseFloat(tn.textContent)) || 0;\n    el.dataset.v = String(to);\n    if (still(kit) || from === to) { tn.textContent = String(to); return; }\n    const t0 = performance.now();\n    const step = () => {\n      if (!el.isConnected) return;\n      const p = Math.min(1, (performance.now() - t0) / ms);\n      tn.textContent = String(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))));\n      if (p < 1) setTimeout(step, 16);\n    };\n    step();\n  }\n\n  function burst(host, x, y, colors, kit, n = 18, spread = 90) {\n    if (still(kit) || !host || !host.isConnected) return;\n    const cols = colors && colors.length ? colors : ['#fff'];\n    for (let i = 0; i < n; i += 1) {\n      const s = document.createElement('i');\n      s.className = 'jp-spark';\n      s.style.left = x + 'px';\n      s.style.top = y + 'px';\n      s.style.setProperty('--c', cols[i % cols.length]);\n      host.appendChild(s);\n      const a = Math.random() * Math.PI * 2;\n      const r = spread * (0.4 + Math.random() * 0.8);\n      if (s.animate) {\n        s.animate([\n          { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },\n          { transform: `translate(calc(-50% + ${Math.cos(a) * r}px), calc(-50% + ${Math.sin(a) * r}px)) scale(.2)`, opacity: 0 },\n        ], { duration: 700 + Math.random() * 500, easing: 'cubic-bezier(.2,.7,.2,1)' }).onfinish = () => s.remove();\n      } else {\n        setTimeout(() => s.remove(), 400);\n      }\n    }\n  }\n\n  function toast(root, msg) {\n    if (!root) return;\n    root.querySelectorAll('.jp-toast').forEach((t) => t.remove());\n    const t = document.createElement('div');\n    t.className = 'jp-toast';\n    t.setAttribute('role', 'status');\n    t.textContent = String(msg || '');\n    root.appendChild(t);\n    setTimeout(() => { if (t.isConnected) t.remove(); }, 2700);\n  }\n\n  const disabled = (kit) => (BRIDGE && typeof BRIDGE.disabled === 'function' ? BRIDGE.disabled(kit) : '');\n  const act = (action, payload, opts) => (BRIDGE && typeof BRIDGE.act === 'function'\n    ? BRIDGE.act(action, payload, opts)\n    : Promise.resolve({ ok: false, why: '金手指写入桥不可用' }));\n  const syncBar = () => { if (BRIDGE && typeof BRIDGE.syncBar === 'function') BRIDGE.syncBar(); };\n\n  function lockBanner(reason) {\n    return reason ? `<div class=\"jp-lock\" role=\"note\">${esc(reason)}</div>` : '';\n  }\n\n  function caveat(extra) {\n    const text = extra || '面板操作写入最新 AI 楼层；重新生成或右滑这一层时，本层做过的签到、抽奖、加点等操作会一并撤销。';\n    return `<p class=\"jp-caveat\">${esc(text)}</p>`;\n  }\n\n  // ── 页头（含随时改口吻入口） ──\n  function head(G, o, kit) {\n    const tone = (G && G.口吻) || {};\n    const lock = disabled(kit);\n    return `<header class=\"jp-hd\">\n      <div class=\"jp-mark\" aria-hidden=\"true\">${o.mark || ''}</div>\n      <div class=\"jp-nm\"><b>${esc(tone.名字 || o.名字 || INFO.默认名 || '系统')}</b><span>${esc(G.类型)}${tone.预设 ? ' · ' + esc(tone.预设) : ' · 自定口吻'}</span><button type=\"button\" class=\"jp-tone-btn\" data-tone-toggle ${lock ? 'disabled' : ''}>改口吻</button></div>\n      <div class=\"jp-hs\">${(o.stats || []).map((s) => `<div><b data-k=\"${esc(s.k)}\">${esc(s.v)}${s.u ? `<small>${esc(s.u)}</small>` : ''}</b><span>${esc(s.label)}</span></div>`).join('')}</div>\n      <p class=\"jp-say\" aria-live=\"polite\"></p>\n    </header><div class=\"jp-tone\" data-part=\"tone\" hidden></div>`;\n  }\n\n  function bindToneEditor(root, G, kit) {\n    let curG = G;\n    root._syncSharedG = (nextG) => { if (nextG) curG = nextG; };\n    const notifyStat = (stat, action, extra) => {\n      if (stat && stat.金手指) curG = stat.金手指;\n      if (typeof root._onStatUpdate === 'function') root._onStatUpdate(stat, { action, ...(extra || {}) });\n      try {\n        if (typeof CustomEvent === 'function' && root.dispatchEvent) {\n          root.dispatchEvent(new CustomEvent('dl-gf-stat', { detail: { action, stat, ...(extra || {}) } }));\n        }\n      } catch (_) { /* ignore */ }\n    };\n    if (root && root.classList && root.classList.contains('jp-in')) {\n      const kids = root.children ? root.children.length : 0;\n      const waitMs = still(kit) ? 0 : (560 + Math.max(0, kids - 1) * 60);\n      if (waitMs <= 0) root.classList.remove('jp-in');\n      else setTimeout(() => { if (root && root.classList) root.classList.remove('jp-in'); }, waitMs);\n    }\n    const btn = root.querySelector('[data-tone-toggle]');\n    const box = root.querySelector('[data-part=\"tone\"]');\n    if (btn && box) {\n      const isChat = (curG && curG.类型 === '跨时代聊天群') || !!(INFO && INFO.口吻预设 === '群主机器人');\n      const presets = Array.isArray(INFO && INFO.口吻预设)\n        ? INFO.口吻预设\n        : ((BRIDGE && BRIDGE.tones && (isChat ? BRIDGE.tones.群主机器人 : BRIDGE.tones.系统)) || []);\n      let open = false;\n      function renderBox() {\n        if (!open) { box.hidden = true; box.replaceChildren(); return; }\n        const tone = (curG && curG.口吻) || {};\n        box.hidden = false;\n        box.innerHTML = `<div class=\"jp-tone-in\">\n          <div class=\"jp-tone-row\">\n            <label><span>${isChat ? '机器人名' : '系统名'}</span><input type=\"text\" data-tk=\"名字\" maxlength=\"8\" value=\"${esc(tone.名字 || '')}\"></label>\n            <label><span>称呼${isChat ? '群友' : '你'}</span><input type=\"text\" data-tk=\"称呼\" maxlength=\"8\" value=\"${esc(tone.称呼 || '')}\"></label>\n          </div>\n          ${presets.length ? `<div class=\"jp-tone-pre\">${presets.map((p, i) => `<button type=\"button\" data-tp=\"${i}\" aria-pressed=\"${String(tone.预设 === p.预设)}\">${esc(p.预设)}</button>`).join('')}</div>` : ''}\n          <label class=\"jp-tone-desc\"><span>性格与说话方式</span><textarea data-tk=\"描述\" maxlength=\"120\" rows=\"2\">${esc(tone.描述 || '')}</textarea></label>\n          <div class=\"jp-tone-acts\">\n            <button type=\"button\" class=\"jp-btn\" data-tone-cancel>取消</button>\n            <button type=\"button\" class=\"jp-btn pri\" data-tone-save>保存口吻</button>\n          </div>\n        </div>`;\n        let curPreset = tone.预设 || null;\n        const nmIn = box.querySelector('[data-tk=\"名字\"]');\n        const callIn = box.querySelector('[data-tk=\"称呼\"]');\n        const descIn = box.querySelector('[data-tk=\"描述\"]');\n        box.querySelectorAll('[data-tp]').forEach((b) => b.addEventListener('click', () => {\n          const p = presets[Number(b.dataset.tp)];\n          if (!p) return;\n          curPreset = p.预设;\n          nmIn.value = (isChat ? p.名字 : p.自称) || nmIn.value;\n          callIn.value = p.称呼 || callIn.value;\n          descIn.value = p.描述 || '';\n          box.querySelectorAll('[data-tp]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));\n        }));\n        descIn.addEventListener('input', () => {\n          curPreset = null;\n          box.querySelectorAll('[data-tp]').forEach((x) => x.setAttribute('aria-pressed', 'false'));\n        });\n        box.querySelector('[data-tone-cancel]').addEventListener('click', () => { open = false; renderBox(); });\n        box.querySelector('[data-tone-save]').addEventListener('click', async () => {\n          const r = await act('改口吻', { 名字: nmIn.value, 称呼: callIn.value, 预设: curPreset, 描述: descIn.value }, { deferRefresh: true });\n          if (!r.ok) { toast(root, r.why || '没存上'); return; }\n          if (r.stat && r.stat.金手指) {\n            curG = r.stat.金手指;\n            const t2 = curG.口吻 || {};\n            const nmEl = root.querySelector('.jp-nm b');\n            const subEl = root.querySelector('.jp-nm span');\n            if (nmEl) nmEl.textContent = t2.名字 || INFO.默认名 || '系统';\n            if (subEl) subEl.textContent = `${curG.类型}${t2.预设 ? ' · ' + t2.预设 : ' · 自定口吻'}`;\n            notifyStat(r.stat, '改口吻');\n          }\n          open = false;\n          renderBox();\n          toast(root, '口吻已更新，下一轮正文起生效');\n        });\n      }\n      btn.addEventListener('click', () => {\n        if (btn.disabled) return;\n        open = !open;\n        renderBox();\n      });\n    }\n    // 全金手指通用：待入账卡片的“舍弃/不学”与任务卡片的“两步确认删除”委托监听（走局部 swap，不触发整页重挂丢滚动）\n    if (!root.__dlLedgerBound) {\n      root.__dlLedgerBound = true;\n      root.addEventListener('click', async (e) => {\n        const tkDel = e.target && e.target.closest ? e.target.closest('[data-tk-del]') : null;\n        if (tkDel && !tkDel.disabled) {\n          const lock = disabled(kit);\n          if (lock) { toast(root, lock); return; }\n          const wrap = tkDel.closest('[data-tk-ctrl]');\n          if (!wrap) return;\n          const step = tkDel.dataset.tkDel;\n          if (step === 'arm') {\n            root.querySelectorAll('[data-tk-confirm]:not([hidden])').forEach((c) => {\n              c.hidden = true;\n              const arm = c.parentElement && c.parentElement.querySelector('[data-tk-del=\"arm\"]');\n              if (arm) arm.hidden = false;\n            });\n            tkDel.hidden = true;\n            const boxC = wrap.querySelector('[data-tk-confirm]');\n            if (boxC) boxC.hidden = false;\n            return;\n          }\n          if (step === 'cancel') {\n            const boxC = wrap.querySelector('[data-tk-confirm]');\n            if (boxC) boxC.hidden = true;\n            const arm = wrap.querySelector('[data-tk-del=\"arm\"]');\n            if (arm) arm.hidden = false;\n            return;\n          }\n          if (step === 'ok') {\n            tkDel.disabled = true;\n            const idx = Number(wrap.dataset.tkIdx);\n            const title = wrap.dataset.tkTitle || '';\n            const r = await act('删除任务', { idx: Number.isInteger(idx) ? idx : -1, 标题: title }, { deferRefresh: true });\n            if (!r.ok) {\n              tkDel.disabled = false;\n              toast(root, r.why || '删除任务失败');\n              return;\n            }\n            toast(root, `已删除任务「${r.标题 || title}」`);\n            if (r.stat && r.stat.金手指) {\n              swap(root, 'tasks', tasks(r.stat.金手指, r.stat, kit));\n              notifyStat(r.stat, '删除任务', { idx: Number.isInteger(idx) ? idx : -1, 标题: r.标题 || title });\n            }\n          }\n          return;\n        }\n        const dropBtn = e.target && e.target.closest ? e.target.closest('[data-drop-pending]') : null;\n        if (!dropBtn || dropBtn.disabled) return;\n        const lock = disabled(kit);\n        if (lock) { toast(root, lock); return; }\n        const rawIdx = Number(dropBtn.dataset.dropIdx);\n        const name = dropBtn.dataset.dropName || '';\n        dropBtn.disabled = true;\n        const r = await act('舍弃待入账', { idx: Number.isInteger(rawIdx) ? rawIdx : -1, 名称: name }, { deferRefresh: true });\n        if (!r.ok) {\n          dropBtn.disabled = false;\n          toast(root, r.why || '舍弃失败');\n          return;\n        }\n        toast(root, `已舍弃「${r.名称 || name}」`);\n        if (r.stat && r.stat.金手指) {\n          swap(root, 'ledger', ledger(r.stat.金手指, 0));\n          notifyStat(r.stat, '舍弃待入账', { idx: Number.isInteger(rawIdx) ? rawIdx : -1, 名称: r.名称 || name });\n        }\n      });\n    }\n  }\n\n  // ── 任务（支持全金手指通用两步确认手动删除） ──\n  function tasks(G, S, kit) {\n    const list = Array.isArray(G.任务) ? G.任务 : [];\n    const on = list.filter((t) => t.状态 === '进行中').length;\n    const today = S && S.时空 && S.时空.外界日期;\n    const lock = disabled(kit);\n    return `<section class=\"jp-sec\" data-part=\"tasks\"><h5 class=\"jp-st\">任务<em>进行中 ${on}/3</em></h5>\n      ${list.length ? `<div class=\"jp-tks\">${list.map((t, idx) => {\n        const d = t.期限 === '不限' ? null : daysTo(today, t.期限);\n        const due = t.期限 === '不限' ? '不限期' : d == null ? short(t.期限) : d < 0 ? '已过期' : d === 0 ? '今日截止' : `剩 ${d} 天`;\n        const tier = tierIn(t.奖励);\n        return `<article class=\"jp-tk\" data-c=\"${esc(t.类别)}\" data-s=\"${esc(t.状态)}\">\n          <span class=\"jp-tk-k\">${esc(t.类别)}</span>\n          <div class=\"jp-tk-b\">\n            <div class=\"jp-tk-t\"><b>${esc(t.标题)}</b>${t.状态 === '进行中' ? `<time data-k=\"${d != null && d <= 1 ? 'soon' : ''}\">${esc(due)}</time>` : ''}</div>\n            <p class=\"jp-tk-c\">${esc(t.内容)}</p>\n            <div class=\"jp-tk-f\"><span class=\"g\"${tier ? ` data-tier=\"${tier}\"` : ''}>${esc(t.奖励)}</span>${t.失败 && t.失败 !== '无' ? `<span class=\"l\">${esc(t.失败)}</span>` : ''}<span class=\"jp-tk-del\" data-tk-ctrl data-tk-idx=\"${idx}\" data-tk-title=\"${esc(t.标题)}\"><button type=\"button\" class=\"jp-rw-drop\" data-tk-del=\"arm\" ${lock ? 'disabled' : ''}>删除</button><span data-tk-confirm hidden><button type=\"button\" class=\"jp-rw-drop\" data-tk-del=\"ok\" ${lock ? 'disabled' : ''}>确认删除</button><button type=\"button\" class=\"jp-rw-drop\" data-tk-del=\"cancel\">取消</button></span></span></div>\n          </div>\n          ${t.状态 !== '进行中' ? `<span class=\"jp-tk-stamp\">${t.状态 === '已完成' ? '完成' : '失败'}</span>` : ''}\n        </article>`;\n      }).join('')}</div>` : `<p class=\"jp-none\">${esc((G.口吻 && G.口吻.名字) || '系统')}还没发任务。</p>`}\n    </section>`;\n  }\n\n  // ── 待入账 ──\n  function rewardCard(r, cls = '', opts = null) {\n    const cross = r.出处 && r.出处 !== '斗罗';\n    const qty = Number(r.数量) > 1 ? ` ×${Math.round(Number(r.数量))}` : '';\n    const canDrop = !!(opts && opts.canDrop && r.状态 === '待入账');\n    const dropLabel = r.落点 === '功法' ? '不学/舍弃' : '舍弃';\n    return `<article class=\"jp-rw ${cls}\"${r.品阶 ? ` data-tier=\"${esc(r.品阶)}\"` : ''}>\n      <div class=\"jp-rw-h\">${r.品阶 ? `<span class=\"jp-rw-t\">${esc(r.品阶)}</span>` : ''}<b>${esc(r.名称)}${esc(qty)}</b>${cross ? `<span class=\"jp-rw-x\">${r.彩蛋 ? '彩蛋 · ' : '跨界 · '}${esc(r.出处)}</span>` : ''}</div>\n      ${r.说明 ? `<p>${esc(r.说明)}</p>` : ''}\n      <div class=\"jp-rw-f\"><span class=\"to\">${esc(r.落点 || '其他')}</span><span>${esc(r.来源 || '')} · ${short(r.日期)}</span>${r.状态 === '待入账' ? '<span class=\"wait\">等正文入账</span>' : ''}${canDrop ? `<button type=\"button\" class=\"jp-rw-drop\" data-drop-pending=\"1\" data-drop-idx=\"${opts.rawIdx}\" data-drop-name=\"${esc(r.名称)}\" title=\"直接从待入账移除（不返券不折钱）\">${dropLabel}</button>` : ''}</div>\n    </article>`;\n  }\n\n  function ledger(G, freshCount = 0) {\n    // 待入账按时间追加在末尾，显示时最新排最前；保留原数组下标供精准舍弃\n    const raw = Array.isArray(G.待入账) ? G.待入账 : [];\n    const list = [];\n    for (let i = raw.length - 1; i >= 0; i -= 1) {\n      if (raw[i] && raw[i].状态 === '待入账') list.push({ r: raw[i], rawIdx: i });\n    }\n    const log = Array.isArray(G.入账记录) ? G.入账记录 : [];\n    const autoList = Array.isArray(G.直入摘要) ? G.直入摘要 : [];\n    return `<section class=\"jp-sec\" data-part=\"ledger\"><h5 class=\"jp-st\">待入账<em>${list.length} 件待落地${autoList.length ? ` · 本层已直入 ${autoList.length} 件` : ''}</em></h5>\n      ${autoList.length ? `<p class=\"jp-none\" style=\"margin-bottom:8px;color:var(--ok)\">已自动入袋（已在背包/钱包/气运生效，下轮正文顺带概括）：${esc(autoList.slice(-12).join('、'))}${autoList.length > 12 ? ` 等 ${autoList.length} 件` : ''}</p>` : ''}\n      ${list.length ? `<div class=\"jp-lg\">${list.map((it, i) => rewardCard(it.r, i < freshCount ? 'new' : '', { canDrop: true, rawIdx: it.rawIdx })).join('')}</div>` : '<p class=\"jp-none\">没有等着入账的东西。</p>'}\n      ${log.length ? `<ol class=\"jp-log\">${log.slice(0, 8).map((x) => `<li><b>${esc(x.名称)}</b><span>→ ${esc(x.落点)}</span><time>${short(x.日期)}</time></li>`).join('')}</ol>` : ''}\n    </section>`;\n  }\n\n  function swap(root, part, html) {\n    const old = root.querySelector(`[data-part=\"${part}\"]`);\n    const nu = frag(html);\n    if (nu && typeof nu.setAttribute === 'function') nu.setAttribute('data-swapped', '1');\n    if (old && nu) old.replaceWith(nu);\n    return nu;\n  }\n\n  function dockMark(sys, iconPath, inner, k, title, kit, tab) {\n    const el = frag(`<button type=\"button\" class=\"jp-dk\" data-sys=\"${esc(sys)}\" data-k=\"${esc(k || '')}\" title=\"${esc(title || '')}\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"square\" aria-hidden=\"true\">${iconPath}</svg>${inner}</button>`);\n    if (kit && typeof kit.open === 'function' && tab) el.addEventListener('click', () => kit.open(tab));\n    return el;\n  }\n\n  // ── 正文块头解析（契约 §3） ──\n  const BLOCK_META_KEYS = new Set(['类别', '标题', '人物', '出处', '阶段']);\n  function parseBlock(inner) {\n    const lines = String(inner == null ? '' : inner).replace(/^\\n+|\\n+$/gu, '').split('\\n');\n    const meta = {};\n    let i = 0;\n    for (; i < lines.length; i += 1) {\n      const m = /^\\s*([^｜|\\s]{1,6})[｜|](.*)$/u.exec(lines[i]);\n      if (!m || !BLOCK_META_KEYS.has(m[1])) break;\n      meta[m[1]] = m[2].trim();\n    }\n    return { meta, body: lines.slice(i).join('\\n').trim() };\n  }\n\n  // ── 正文 <系统> 块渲染器（六个金手指共用，按 金手指.类型 换皮） ──\n  const systemBlock = {\n    render(seg, kit) {\n      const { meta, body } = parseBlock(seg.inner);\n      const st = kit && kit.env && kit.env.stat;\n      const G = (st && st.金手指) || { 类型: GF, 口吻: { 名字: INFO.默认名 } };\n      const key = (INFO && INFO.key) || SYS_KEY[G.类型] || 'sim';\n      const tone = G.口吻 || {};\n      const cat = meta.类别 || '提示';\n      const t = kit && typeof kit.playAt === 'function' ? kit.playAt() : null;\n      const attrs = {\n        class: 'sx qt-sx' + (t != null ? ' in' : ''),\n        'data-sys': key,\n        'data-cat': cat,\n        style: t != null ? { '--gf-t': `-${t.toFixed(2)}s` } : null,\n      };\n      const lines = body ? body.split('\\n').filter((l) => l.trim()) : [];\n      return kit.h('section', attrs,\n        kit.h('div', { class: 'sx-hd' },\n          kit.h('span', { class: 'sx-ding', text: key === 'chat' ? '群公告' : '叮' }),\n          kit.h('span', { class: 'sx-nm', text: tone.名字 || G.类型 || '系统' }),\n          kit.h('span', { class: 'sx-k', text: cat })),\n        meta.标题 ? kit.h('h5', { class: 'qt-sx-t', text: meta.标题 }) : null,\n        lines.map((l) => kit.h('p', { class: 'sx-line' }, kit.sub ? kit.sub(l) : l)));\n    },\n  };\n\n  // ── 共用样式（自带 @property --qa、品阶色、系统色、关键帧、.jp 外壳与 <系统> 六皮） ──\n  const CSS = `\n@property --qa{syntax:'<angle>';inherits:false;initial-value:0deg}\n@keyframes qyHue{to{--qa:360deg}}\n@keyframes qyShine{0%{background-position:130% 0}55%,100%{background-position:-130% 0}}\n@keyframes sxBlink{50%{opacity:0}}\n@keyframes sxIn{from{opacity:0;transform:translateY(8px)}}\n@keyframes sxScan{to{top:110%}}\n@keyframes sxGlitch{0%{opacity:0;clip-path:inset(40% 0 52% 0);transform:translateX(-6px)}20%{opacity:1;clip-path:inset(10% 0 70% 0);transform:translateX(5px)}40%{clip-path:inset(60% 0 10% 0);transform:translateX(-3px)}60%{clip-path:inset(0 0 30% 0)}80%,100%{clip-path:inset(0);transform:none}}\n@keyframes sxFlowY{to{background-position:0 14px}}\n@keyframes sxRoll{from{transform:translateY(70%);opacity:0}}\n@keyframes sxTurn{to{transform:rotate(405deg)}}\n@keyframes sxStamp{0%{transform:rotate(-10deg) scale(2.4);opacity:0}60%{transform:rotate(-10deg) scale(.92);opacity:1}100%{transform:rotate(-10deg) scale(1)}}\n@keyframes sxSweep{40%,100%{transform:translateX(100%)}}\n@keyframes jpRise{from{opacity:0;transform:translateY(10px)}}\n@keyframes jpPulse{50%{opacity:.2}}\n@keyframes jpDrop{0%{opacity:0;transform:translateY(-16px) scale(1.04);filter:brightness(2.2)}60%{opacity:1}100%{filter:none}}\n@keyframes jpToast{0%{opacity:0;transform:translate(-50%,10px)}12%,82%{opacity:1;transform:translate(-50%,0)}100%{opacity:0;transform:translate(-50%,-6px)}}\n@keyframes jpSpin{to{transform:rotate(360deg)}}\n\n:is(.jp,.jp-dk,.sx)[data-sys=\"sim\"]{--s1:#5FE3F0;--s2:#04141c;--sg:rgba(95,227,240,.45);--s3:#FF4D6A}\n:is(.jp,.jp-dk,.sx)[data-sys=\"pts\"]{--s1:#4C9BFF;--s2:#030b1c;--sg:rgba(76,155,255,.45);--s3:#9FF3FF}\n:is(.jp,.jp-dk,.sx)[data-sys=\"hero\"]{--s1:#B994FF;--s2:#0b0718;--sg:rgba(185,148,255,.45);--s3:#FFD36B}\n:is(.jp,.jp-dk,.sx)[data-sys=\"sign\"]{--s1:#E6B562;--s2:#140c04;--sg:rgba(230,181,98,.45);--s3:#FFF0C2}\n:is(.jp,.jp-dk,.sx)[data-sys=\"gacha\"]{--s1:#FFB341;--s2:#0d0a12;--sg:rgba(255,179,65,.42);--s3:#D96BFF}\n:is(.jp,.jp-dk,.sx)[data-sys=\"chat\"]{--s1:#7CF5C8;--s2:#061412;--sg:rgba(124,245,200,.4);--s3:#D8C39A}\n${INFO && INFO.key && !SYS_KEY[GF] && Array.isArray(INFO.色) ? `:is(.jp,.jp-dk,.sx)[data-sys=\"${String(INFO.key).replace(/[^a-z0-9-]/g, '')}\"]{--s1:${INFO.色[0] || '#5FE3F0'};--s2:${INFO.色[1] || '#04141c'};--sg:color-mix(in srgb,${INFO.色[0] || '#5FE3F0'} 45%,transparent);--s3:${INFO.色[2] || '#FFD36B'}}` : ''}\n\n#dl-root .jp [data-tier=\"白\"]{--c1:#F4F1EA;--c2:#A9A291;--cg:rgba(244,241,234,.28)}\n#dl-root .jp [data-tier=\"黄\"]{--c1:#FFF066;--c2:#C9A818;--cg:rgba(255,240,102,.38)}\n#dl-root .jp [data-tier=\"紫\"]{--c1:#C3A2F2;--c2:#4E2585;--cg:rgba(176,138,224,.44)}\n#dl-root .jp [data-tier=\"红\"]{--c1:#F0565E;--c2:#7A111B;--cg:rgba(224,71,79,.5)}\n#dl-root .jp [data-tier=\"金\"]{--c1:#FFAE34;--c2:#9E5608;--cg:rgba(255,174,52,.55)}\n#dl-root .jp [data-tier=\"彩\"]{--c1:#7CE8FF;--c2:#C97BFF;--cg:rgba(124,232,255,.48);--rb:linear-gradient(98deg,#FF6B8B 0%,#FFB84D 24%,#5CE6A0 50%,#4DC9FF 76%,#C97BFF 100%);--rb-tx:linear-gradient(95deg,#FF85A1 0%,#FFD166 26%,#6FF2B3 52%,#66D9FF 78%,#D896FF 100%)}\n#dl-root .jp [data-tier=\"纪念\"]{--c1:#FF8AD8;--c2:#9B5DE5;--cg:rgba(255,138,216,.42);--rb:linear-gradient(98deg,#FF7EB3 0%,#FFB86C 52%,#C98BFF 100%);--rb-tx:linear-gradient(95deg,#FF94C2 0%,#FFD08A 52%,#D8A6FF 100%)}\n#dl-root .jp [data-tier=\"厄\"]{--c1:#A49FB1;--c2:#0A090D;--cg:rgba(0,0,0,.9)}\n#dl-root .jp [data-tier=\"绝\"]{--c1:#E0263B;--c2:#060509;--cg:rgba(150,10,26,.6)}\n\n#dl-root .jp{--tx:#E8ECF2;--tx2:#A9B0BF;--tx3:#687084;--ln:color-mix(in srgb,var(--s1) 16%,transparent);--ln2:color-mix(in srgb,var(--s1) 32%,transparent);--ok:#7BE0A6;--bad:#FF7A86;--warn:#FFC15A;--serif:\"Noto Serif SC\",\"Source Han Serif SC\",\"Songti SC\",\"STSong\",\"SimSun\",serif;--sans:\"Noto Sans SC\",system-ui,-apple-system,\"PingFang SC\",\"Microsoft YaHei\",sans-serif;--mono:\"JetBrains Mono\",\"Cascadia Mono\",Consolas,ui-monospace,monospace;--ease:cubic-bezier(.2,.7,.2,1);--snap:cubic-bezier(.7,0,.2,1);container:jp/inline-size;position:relative;isolation:isolate;min-height:100%;color:var(--tx);background:var(--s2);font:13.5px/1.65 var(--sans);overflow-x:clip;border:1px solid var(--ln)}\n#dl-root .jp *,#dl-root .jp *::before,#dl-root .jp *::after{box-sizing:border-box}\n#dl-root .jp button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}\n#dl-root .jp :focus-visible{outline:1px solid var(--s1);outline-offset:2px}\n#dl-root .jp p{margin:0}#dl-root .jp h4,#dl-root .jp h5{margin:0}\n#dl-root .jp.jp-in>:not([data-swapped]){animation:jpRise .55s var(--ease) both;animation-delay:calc(var(--i,0) * 60ms)}\n\n#dl-root .jp-lock{padding:8px 16px;font:600 12px/1.5 var(--sans);color:var(--warn);background:rgba(255,193,90,.09);border-bottom:1px solid rgba(255,193,90,.28)}\n#dl-root .jp-caveat{padding:10px 20px 14px;font:11.5px/1.55 var(--sans);color:var(--tx3);border-top:1px solid var(--ln)}\n\n#dl-root .jp-hd{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:4px 16px;align-items:center;padding:18px 20px 16px;border-bottom:1px solid var(--ln);overflow:hidden}\n#dl-root .jp-hd::before{content:\"\";position:absolute;inset:0;z-index:-1;background:radial-gradient(80% 140% at 0% 0%,color-mix(in srgb,var(--s1) 18%,transparent),transparent 60%)}\n#dl-root .jp-mark{grid-row:span 2;width:54px;height:54px;color:var(--s1);filter:drop-shadow(0 0 10px var(--sg))}\n#dl-root .jp-mark svg{width:100%;height:100%;overflow:visible}\n#dl-root .jp-nm{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 10px;min-width:0}\n#dl-root .jp-nm b{font:900 22px/1.1 var(--serif);letter-spacing:.16em;color:#fff;text-shadow:0 0 18px var(--sg)}\n#dl-root .jp-nm span{font:600 10.5px/1 var(--mono);letter-spacing:.2em;color:color-mix(in srgb,var(--s1) 75%,#fff)}\n#dl-root .jp .jp-tone-btn{padding:2px 8px;font:600 11px/1.5 var(--sans);color:var(--s1);border:1px solid var(--ln2);background:color-mix(in srgb,var(--s1) 8%,transparent)}\n#dl-root .jp .jp-tone-btn:hover:not([disabled]){border-color:var(--s1)}\n#dl-root .jp .jp-tone-btn[disabled]{opacity:.38;cursor:not-allowed}\n#dl-root .jp-say{grid-column:2/4;min-height:1.65em;color:var(--tx2);font-size:13px}\n#dl-root .jp-say q{quotes:\"「\" \"」\";color:var(--tx)}\n#dl-root .jp-say .cur{display:inline-block;width:.45em;height:1em;margin-left:2px;vertical-align:-.12em;background:var(--s1);animation:sxBlink 1s steps(1) infinite}\n#dl-root .jp-hs{grid-row:1;grid-column:3;display:flex;gap:18px}\n#dl-root .jp-hs div{text-align:right}\n#dl-root .jp-hs b{display:block;font:700 22px/1 var(--mono);color:var(--s1);text-shadow:0 0 12px var(--sg);font-variant-numeric:tabular-nums}\n#dl-root .jp-hs b small{font-size:12px;color:var(--tx3);margin-left:2px}\n#dl-root .jp-hs span{font:600 10px/1.9 var(--mono);letter-spacing:.2em;color:var(--tx3)}\n\n#dl-root .jp-tone{padding:12px 20px 14px;background:rgba(0,0,0,.32);border-bottom:1px solid var(--ln)}\n#dl-root .jp-tone-in{display:flex;flex-direction:column;gap:10px}\n#dl-root .jp-tone-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}\n#dl-root .jp-tone label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--tx2)}\n#dl-root .jp-tone input,#dl-root .jp-tone textarea{width:100%;padding:7px 10px;font:13px/1.5 var(--sans);color:var(--tx);background:#05060a;border:1px solid var(--ln2);outline:none;border-radius:0}\n#dl-root .jp-tone input:focus,#dl-root .jp-tone textarea:focus{border-color:var(--s1)}\n#dl-root .jp-tone-pre{display:flex;flex-wrap:wrap;gap:6px}\n#dl-root .jp .jp-tone-pre button{padding:4px 10px;font:600 12px/1.4 var(--serif);color:var(--tx2);border:1px solid var(--ln2);background:rgba(255,255,255,.02)}\n#dl-root .jp .jp-tone-pre button[aria-pressed=\"true\"]{color:var(--s2);background:var(--s1);border-color:var(--s1)}\n#dl-root .jp-tone-acts{display:flex;justify-content:flex-end;gap:8px}\n#dl-root .jp .jp-tone-acts .jp-btn{min-height:34px;padding:0 14px;font-size:12px}\n\n#dl-root .jp-sec{position:relative;padding:16px 20px}\n#dl-root .jp-sec+.jp-sec{border-top:1px solid var(--ln)}\n#dl-root .jp-st{display:flex;align-items:center;gap:10px;margin:0 0 12px;font:700 11px/1 var(--mono);letter-spacing:.3em;color:color-mix(in srgb,var(--s1) 80%,#fff)}\n#dl-root .jp-st::before{content:\"\";width:14px;height:2px;background:var(--s1);box-shadow:0 0 6px var(--s1)}\n#dl-root .jp-st::after{content:\"\";flex:1;height:1px;background:linear-gradient(90deg,var(--ln2),transparent)}\n#dl-root .jp-st em{order:2;font-style:normal;font-weight:500;letter-spacing:.12em;color:var(--tx3)}\n#dl-root .jp-none{color:var(--tx3);font-size:12.5px}\n\n#dl-root .jp .jp-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:40px;padding:0 18px;font:700 13px/1 var(--serif);letter-spacing:.2em;color:var(--s1);border:1px solid var(--ln2);background:color-mix(in srgb,var(--s1) 6%,transparent);clip-path:polygon(7px 0,100% 0,100% calc(100% - 7px),calc(100% - 7px) 100%,0 100%,0 7px);transition:background .25s,border-color .25s,color .25s,transform .15s}\n#dl-root .jp .jp-btn:hover:not([disabled]){border-color:var(--s1);background:color-mix(in srgb,var(--s1) 14%,transparent)}\n#dl-root .jp .jp-btn:active:not([disabled]){transform:translateY(1px)}\n#dl-root .jp .jp-btn.pri{color:var(--s2);background:linear-gradient(100deg,color-mix(in srgb,var(--s1) 80%,#fff),var(--s1));border-color:transparent;box-shadow:0 0 18px var(--sg)}\n#dl-root .jp .jp-btn[disabled]{opacity:.38;cursor:not-allowed;filter:saturate(.3)}\n#dl-root .jp .jp-btn svg{width:15px;height:15px}\n#dl-root .jp .jp-seg{display:inline-flex;border:1px solid var(--ln2)}\n#dl-root .jp .jp-seg button{padding:7px 14px;font:600 12px/1 var(--serif);letter-spacing:.16em;color:var(--tx2);transition:background .25s,color .25s}\n#dl-root .jp .jp-seg button[aria-pressed=\"true\"]{color:var(--s2);background:var(--s1)}\n#dl-root .jp-chip{display:inline-flex;align-items:center;gap:5px;padding:2px 7px;font:600 11px/1.5 var(--mono);letter-spacing:.06em;color:var(--tx2);border:1px solid var(--ln2)}\n#dl-root .jp-chip[data-tier]{color:var(--c1);border-color:color-mix(in srgb,var(--c1) 45%,transparent);background:color-mix(in srgb,var(--c1) 8%,transparent)}\n#dl-root .jp-chip[data-tier=\"彩\"]{border-color:transparent;border-image:var(--rb) 1;background:linear-gradient(98deg,rgba(255,107,139,.15),rgba(255,184,77,.12) 25%,rgba(92,230,160,.12) 50%,rgba(77,201,255,.15) 75%,rgba(201,123,255,.17));color:#8BE9FF;font-weight:700}\n#dl-root .jp-chip[data-tier=\"彩\"]>span{display:inline-block;background:var(--rb-tx);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent}\n#dl-root .jp-chip[data-tier=\"纪念\"]{border-color:transparent;border-image:var(--rb) 1;background:linear-gradient(98deg,rgba(255,126,179,.15),rgba(255,184,108,.12) 52%,rgba(201,139,255,.16));color:#FF94C2;font-weight:700}\n#dl-root .jp-chip[data-tier=\"纪念\"]>span{display:inline-block;background:var(--rb-tx);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent}\n\n#dl-root .jp-tks{display:grid;gap:8px}\n#dl-root .jp-tk{--kc:var(--tx3);position:relative;display:grid;grid-template-columns:26px minmax(0,1fr);background:rgba(255,255,255,.025);border:1px solid var(--ln);overflow:hidden;transition:border-color .3s,background .3s}\n#dl-root .jp-tk[data-c=\"主线\"]{--kc:var(--s1)}\n#dl-root .jp-tk[data-c=\"突发\"]{--kc:#FF9A3D}\n#dl-root .jp-tk:hover{border-color:var(--ln2);background:rgba(255,255,255,.04)}\n#dl-root .jp-tk-k{display:grid;place-items:center;writing-mode:vertical-rl;font:800 11px/1 var(--serif);letter-spacing:.4em;color:var(--s2);background:var(--kc)}\n#dl-root .jp-tk[data-c=\"日常\"] .jp-tk-k{color:var(--tx2);background:rgba(255,255,255,.06)}\n#dl-root .jp-tk[data-c=\"突发\"] .jp-tk-k{background:repeating-linear-gradient(-45deg,#FF9A3D 0 6px,#E07A1C 6px 12px)}\n#dl-root .jp-tk-b{padding:9px 12px 10px;min-width:0}\n#dl-root .jp-tk-t{display:flex;align-items:baseline;gap:10px}\n#dl-root .jp-tk-t b{font:700 14px/1.4 var(--serif);letter-spacing:.06em}\n#dl-root .jp-tk-t time{margin-left:auto;flex:none;font:600 11px/1 var(--mono);color:var(--tx3)}\n#dl-root .jp-tk-t time[data-k=\"soon\"]{color:var(--warn)}\n#dl-root .jp-tk-c{margin-top:3px;color:var(--tx2);font-size:12.5px}\n#dl-root .jp-tk-f{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin-top:7px;font-size:11.5px;color:var(--tx3)}\n#dl-root .jp-tk-f .g{color:var(--tx)}#dl-root .jp-tk-f .g[data-tier]{color:var(--c1)}#dl-root .jp-tk-f .g[data-tier=\"彩\"]{display:inline-block;background:var(--rb-tx);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;font-weight:700}#dl-root .jp-tk-f .g::before{content:\"奖 \";color:var(--kc);-webkit-text-fill-color:var(--kc);font-family:var(--mono)}\n#dl-root .jp-tk-f .l::before{content:\"罚 \";color:var(--bad);font-family:var(--mono)}\n#dl-root .jp-tk-del{margin-left:auto;display:inline-flex;align-items:center;gap:4px}\n#dl-root .jp-tk[data-s=\"已完成\"],#dl-root .jp-tk[data-s=\"已失败\"]{opacity:.55}\n#dl-root .jp-tk[data-s=\"已完成\"] .jp-tk-t b{text-decoration:line-through;text-decoration-color:color-mix(in srgb,var(--ok) 70%,transparent)}\n#dl-root .jp-tk[data-s=\"已失败\"] .jp-tk-t b{text-decoration:line-through;text-decoration-color:var(--bad)}\n#dl-root .jp-tk-stamp{position:absolute;right:12px;bottom:6px;padding:1px 6px;font:900 13px/1.3 var(--serif);letter-spacing:.3em;border:2px solid;transform:rotate(-8deg);opacity:.9}\n#dl-root .jp-tk[data-s=\"已完成\"] .jp-tk-stamp{color:var(--ok)}#dl-root .jp-tk[data-s=\"已失败\"] .jp-tk-stamp{color:var(--bad)}\n\n#dl-root .jp-lg{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px}\n#dl-root .jp-rw{position:relative;padding:10px 12px 10px 15px;border:1px solid color-mix(in srgb,var(--c1,#888) 30%,transparent);background:linear-gradient(100deg,color-mix(in srgb,var(--c1,#888) 13%,transparent),transparent 70%),rgba(0,0,0,.25);overflow:hidden}\n#dl-root .jp-rw[data-tier=\"彩\"]{border-color:transparent;border-image:var(--rb) 1;background:linear-gradient(100deg,rgba(255,107,139,.11),rgba(77,201,255,.10) 42%,rgba(201,123,255,.11) 70%,transparent 88%),rgba(0,0,0,.28)}\n#dl-root .jp-rw::before{content:\"\";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--c1,#888);box-shadow:0 0 10px var(--c1,#888)}\n#dl-root .jp-rw[data-tier=\"彩\"]::before{background:linear-gradient(180deg,#FF6B8B,#FFB84D,#5CE6A0,#4DC9FF,#C97BFF);box-shadow:0 0 10px rgba(124,232,255,.55)}\n#dl-root .jp-rw[data-tier=\"金\"]::after,#dl-root .jp-rw[data-tier=\"彩\"]::after{content:\"\";position:absolute;inset:0;background:linear-gradient(110deg,transparent 40%,rgba(255,240,190,.16) 50%,transparent 60%);background-size:250% 100%;animation:qyShine 4.4s var(--ease) infinite;pointer-events:none}\n#dl-root .jp-rw-h{display:flex;align-items:center;gap:8px;flex-wrap:wrap}\n#dl-root .jp-rw-h b{font:700 14.5px/1.35 var(--serif);color:#fff}\n#dl-root .jp-rw-t{flex:none;padding:1px 5px;font:800 10.5px/1.4 var(--mono);color:#0b0c10;background:var(--c1,#888)}\n#dl-root :is([data-tier=\"彩\"],[data-tier=\"纪念\"]) .jp-rw-t,#dl-root .jp-rw-t:is([data-tier=\"彩\"],[data-tier=\"纪念\"]){background:var(--rb);color:#0b0c10}\n#dl-root .jp-rw-x{margin-left:auto;flex:none;padding:1px 6px;font:700 10.5px/1.4 var(--mono);letter-spacing:.08em;color:var(--s3);border:1px solid color-mix(in srgb,var(--s3) 55%,transparent);text-shadow:0 0 6px var(--s3)}\n#dl-root .jp-rw p{margin-top:4px;color:var(--tx2);font-size:12px}\n#dl-root .jp-rw-f{display:flex;align-items:center;gap:10px;margin-top:7px;font:600 10.5px/1 var(--mono);color:var(--tx3);letter-spacing:.06em;flex-wrap:wrap}\n#dl-root .jp-rw-f .to{color:var(--tx)}#dl-root .jp-rw-f .to::before{content:\"→ \";color:var(--c1,#888)}\n#dl-root .jp-rw-f .wait{margin-left:auto;display:inline-flex;align-items:center;gap:5px;color:var(--warn)}\n#dl-root .jp-rw-f .wait::before{content:\"\";width:5px;height:5px;background:var(--warn);animation:jpPulse 1.4s ease-in-out infinite}\n#dl-root .jp-rw-drop{margin-left:4px;padding:2px 8px;border:1px solid rgba(255,110,120,.42);border-radius:999px;background:rgba(255,90,95,.1);color:#ff9aa2;font:600 10.5px/1.35 var(--mono);cursor:pointer;transition:background .15s,border-color .15s,color .15s}\n#dl-root .jp-rw-drop:hover:not([disabled]){background:rgba(255,90,95,.24);border-color:rgba(255,110,120,.78);color:#ffd6da}\n#dl-root .jp-rw-drop[disabled]{opacity:.45;cursor:not-allowed}\n#dl-root .jp-rw.new{animation:jpDrop .7s var(--snap) both}\n#dl-root .jp-log{display:grid;gap:2px;margin-top:10px;padding:0;margin-bottom:0;font-size:12px;color:var(--tx3)}\n#dl-root .jp-log li{display:flex;gap:10px;list-style:none}\n#dl-root .jp-log b{font-weight:500;color:var(--tx2)}#dl-root .jp-log time{margin-left:auto;font-family:var(--mono)}\n\n#dl-root .jp-toast{position:absolute;left:50%;bottom:14px;z-index:30;max-width:calc(100% - 32px);padding:9px 16px;font:600 13px/1.4 var(--serif);letter-spacing:.06em;color:var(--s2);background:var(--s1);box-shadow:0 0 24px var(--sg);transform:translateX(-50%);animation:jpToast 2.6s var(--ease) both;pointer-events:none}\n#dl-root .jp-spark{position:absolute;z-index:25;width:4px;height:4px;background:var(--c,#fff);box-shadow:0 0 6px var(--c,#fff);pointer-events:none}\n\n#dl-root .jp-dk{display:inline-flex;align-items:center;gap:5px;padding:2px 6px;font:700 12px/1 ui-monospace,Consolas,monospace;color:var(--s1);font-variant-numeric:tabular-nums;background:transparent;border:0;cursor:pointer;white-space:nowrap}\n#dl-root .jp-dk svg{width:15px;height:15px;flex:none;filter:drop-shadow(0 0 4px var(--sg))}\n#dl-root .jp-dk small{font-weight:500;color:var(--dl-ink3,#7a8090)}\n#dl-root .jp-dk[data-k=\"dim\"]{color:var(--dl-ink3,#7a8090)}\n#dl-root .jp-dk[data-k=\"hot\"] svg{animation:jpPulse 1.6s ease-in-out infinite}\n#dl-root .jp-dk .dot{width:6px;height:6px;background:var(--s3);box-shadow:0 0 6px var(--s3)}\n\n/* ── 正文 <系统> 标签六套皮肤 ── */\n[data-dlp-theme] .sx{position:relative;max-width:560px;margin:16px auto;padding:14px 18px 16px;font:14.5px/1.75 var(--dlp-sans,system-ui,sans-serif);color:#E8ECF2;background:var(--s2);border:1px solid color-mix(in srgb,var(--s1) 45%,transparent);isolation:isolate;overflow:hidden;--dlp-on:#E8ECF2;--dlp-on2:#A9B0BF}\n[data-dlp-theme] .sx-hd{display:flex;align-items:center;gap:10px;margin-bottom:8px}\n[data-dlp-theme] .sx-ding{font:900 15px/1 var(--dlp-serif,serif);letter-spacing:.3em;color:var(--s1)}\n[data-dlp-theme] .sx-nm{font:700 13px/1 var(--dlp-serif,serif);letter-spacing:.2em;color:#fff}\n[data-dlp-theme] .sx-k{margin-left:auto;padding:4px 8px;font:600 11px/1 ui-monospace,Consolas,monospace;letter-spacing:.2em;color:var(--s2);background:var(--s1)}\n[data-dlp-theme] .qt-sx-t{margin:0 0 4px;font:800 15px/1.4 var(--dlp-serif,serif);letter-spacing:.1em;color:#fff}\n[data-dlp-theme] .qt-sx[data-cat=\"警告\"] .sx-k{background:#FF7A86!important;color:#1a0508!important}\n[data-dlp-theme] .qt-sx[data-cat=\"任务失败\"] .sx-k{background:#6f7689!important;color:#fff!important}\n[data-dlp-theme] .sx-line{margin:4px 0 0;min-height:1.5em}\n[data-dlp-theme] .sx.in{animation:sxIn .7s var(--gf-t,0s) cubic-bezier(.7,0,.2,1) both}\n[data-dlp-theme] .sx[data-sys=\"sim\"]{background:linear-gradient(180deg,rgba(8,40,52,.9),rgba(3,16,22,.94)),var(--s2);border-color:rgba(95,227,240,.55);box-shadow:0 0 24px rgba(95,227,240,.16),inset 0 0 30px rgba(95,227,240,.08)}\n[data-dlp-theme] .sx[data-sys=\"sim\"]::before{content:\"\";position:absolute;inset:0;z-index:-1;background:repeating-linear-gradient(0deg,rgba(95,227,240,.06) 0 1px,transparent 1px 3px)}\n[data-dlp-theme] .sx[data-sys=\"sim\"]::after{content:\"\";position:absolute;left:0;right:0;top:-30%;height:30%;background:linear-gradient(180deg,transparent,rgba(95,227,240,.14),transparent);animation:sxScan 3.2s linear infinite;pointer-events:none}\n[data-dlp-theme] .sx[data-sys=\"sim\"] .sx-nm::before{content:\"◇ \";color:var(--s1)}\n[data-dlp-theme] .sx[data-sys=\"sim\"].in{animation:sxGlitch .6s var(--gf-t,0s) steps(6) both}\n[data-dlp-theme] .sx[data-sys=\"pts\"]{padding-left:26px;background:linear-gradient(100deg,rgba(10,36,84,.95),rgba(3,11,28,.96));border-color:rgba(76,155,255,.5);font-family:ui-monospace,Consolas,monospace;font-size:13.5px}\n[data-dlp-theme] .sx[data-sys=\"pts\"]::before{content:\"\";position:absolute;left:9px;top:12px;bottom:12px;width:4px;background:repeating-linear-gradient(180deg,var(--s1) 0 3px,transparent 3px 7px);opacity:.7;animation:sxFlowY 1.2s linear infinite}\n[data-dlp-theme] .sx[data-sys=\"pts\"] .sx-ding{font-family:ui-monospace,Consolas,monospace;letter-spacing:.1em}\n[data-dlp-theme] .sx[data-sys=\"hero\"]{background:radial-gradient(60% 90% at 85% 0%,rgba(185,148,255,.28),transparent 70%),radial-gradient(1px 1px at 20% 30%,#fff8,transparent),radial-gradient(1px 1px at 70% 60%,#fff6,transparent),radial-gradient(1px 1px at 40% 80%,#fff7,transparent),linear-gradient(180deg,#120b26,#07040f);border:1px solid rgba(255,211,107,.45);border-top:2px solid var(--s3)}\n[data-dlp-theme] .sx[data-sys=\"hero\"] .sx-ding{color:var(--s3)}\n[data-dlp-theme] .sx[data-sys=\"hero\"] .sx-k{background:linear-gradient(90deg,var(--s3),var(--s1))}\n[data-dlp-theme] .sx[data-sys=\"hero\"]::after{content:\"\";position:absolute;right:-40px;top:-40px;width:120px;height:120px;border:1px solid rgba(255,211,107,.25);transform:rotate(45deg);box-shadow:0 0 0 10px rgba(185,148,255,.06),0 0 0 22px rgba(185,148,255,.04);animation:sxTurn 18s linear infinite;z-index:-1}\n[data-dlp-theme] .sx[data-sys=\"sign\"]{background:linear-gradient(135deg,rgba(230,181,98,.10),transparent 40%),linear-gradient(180deg,#24160a,#130b04);border:1px solid #8a6328;box-shadow:inset 0 0 0 3px #130b04,inset 0 0 0 4px rgba(230,181,98,.5)}\n[data-dlp-theme] .sx[data-sys=\"sign\"] .sx-ding,[data-dlp-theme] .sx[data-sys=\"sign\"] .sx-nm{color:var(--s3)}\n[data-dlp-theme] .sx[data-sys=\"sign\"] .sx-k{color:#2a1808;background:linear-gradient(180deg,#F4D28E,#B9852F)}\n[data-dlp-theme] .sx[data-sys=\"sign\"]::after{content:\"签\";position:absolute;right:14px;bottom:10px;z-index:-1;display:grid;place-items:center;width:46px;height:46px;font:900 26px/1 var(--dlp-serif,serif);color:rgba(230,181,98,.22);border:2px solid rgba(230,181,98,.22);transform:rotate(-10deg)}\n[data-dlp-theme] .sx[data-sys=\"sign\"].in::after{animation:sxStamp .7s .25s cubic-bezier(.7,0,.2,1) both}\n[data-dlp-theme] .sx[data-sys=\"gacha\"]{padding-top:18px;background:linear-gradient(180deg,#1a1222,#0b0810);border-color:rgba(255,179,65,.4)}\n[data-dlp-theme] .sx[data-sys=\"gacha\"]::before{content:\"\";position:absolute;left:0;right:0;top:0;height:4px;background:linear-gradient(90deg,#F4F1EA 0 16.6%,#FFF066 0 33.3%,#C3A2F2 0 50%,#F0565E 0 66.6%,#FFAE34 0 83.3%,transparent 0),conic-gradient(from var(--qa,0deg),#FF6B8B,#FFB84D,#5CE6A0,#4DC9FF,#C97BFF,#FF6B8B);animation:qyHue 4s linear infinite}\n[data-dlp-theme] .sx[data-sys=\"gacha\"]::after{content:\"\";position:absolute;inset:0;z-index:-1;background:linear-gradient(100deg,transparent 35%,rgba(255,236,190,.12),transparent 65%);transform:translateX(-100%);animation:sxSweep 3.4s cubic-bezier(.2,.7,.2,1) infinite}\n[data-dlp-theme] .sx[data-sys=\"chat\"]{background:linear-gradient(180deg,#0c201d,#061210);border-color:rgba(124,245,200,.4);border-left:3px solid var(--s1)}\n[data-dlp-theme] .sx[data-sys=\"chat\"] .sx-ding{font-size:13px;letter-spacing:.1em}\n\n@container jp (max-width:560px){\n  #dl-root .jp-hd{grid-template-columns:auto minmax(0,1fr);padding:14px 16px 12px}\n  #dl-root .jp-hs{grid-column:1/-1;grid-row:auto;justify-content:flex-start;gap:22px;padding-top:6px}\n  #dl-root .jp-hs div{text-align:left}\n  #dl-root .jp-say{grid-column:1/-1}\n  #dl-root .jp-mark{width:44px;height:44px;grid-row:span 1}\n  #dl-root .jp-nm b{font-size:19px}\n  #dl-root .jp-sec{padding:14px 16px}\n  #dl-root .jp-lg{grid-template-columns:1fr}\n  #dl-root .jp-st{flex-wrap:wrap;row-gap:5px;white-space:nowrap}\n  #dl-root .jp-st em{order:3;flex:1 0 100%;padding-left:24px;font-size:10px;letter-spacing:.06em;white-space:normal}\n  #dl-root .jp-tone-row{grid-template-columns:1fr}\n}\n#dl-root[data-motion=\"off\"] .jp *,#dl-root[data-motion=\"off\"] .jp *::before,#dl-root[data-motion=\"off\"] .jp *::after,#dl-root[data-motion=\"off\"] .jp-dk svg,[data-dlp-motion=\"off\"] .sx,[data-dlp-motion=\"off\"] .sx *,[data-dlp-motion=\"off\"] .sx::before,[data-dlp-motion=\"off\"] .sx::after{animation:none!important;transition:none!important}\n#dl-root[data-motion=\"reduced\"] .jp-rw::after,#dl-root[data-motion=\"reduced\"] .jp-say .cur,#dl-root[data-motion=\"reduced\"] .jp-dk[data-k=\"hot\"] svg,[data-dlp-motion=\"reduced\"] .sx::before,[data-dlp-motion=\"reduced\"] .sx::after{animation:none!important}\n@media (prefers-reduced-motion:reduce){#dl-root .jp *,#dl-root .jp *::before,#dl-root .jp *::after,#dl-root .jp-dk svg,[data-dlp-theme] .sx,[data-dlp-theme] .sx *,[data-dlp-theme] .sx::before,[data-dlp-theme] .sx::after{animation:none!important;transition:none!important}}\n`;\n\n  return {\n    GF, INFO, BRIDGE, CSS, TIER, esc, gfOf, mine, dayNo, daysTo, short, year, tierIn,\n    motionOf, still, frag, typeIn, roll, burst, toast, disabled, act, syncBar,\n    lockBanner, caveat, head, bindToneEditor, tasks, rewardCard, ledger, swap, dockMark,\n    parseBlock, systemBlock,\n  };\n}\n\n/* 金手指 · 跨时代聊天群 · 状态栏系统页 + <系统> 与 <群消息> 正文标签 */\nfunction DLGF_PAGE_跨时代聊天群(GF, INFO, BRIDGE, U) {\n  const iconPath = '<path d=\"M4 5h16v11H9l-5 4z\"/><path d=\"M8 9.5h8M8 12.5h5\"/>';\n  const mark = `<svg viewBox=\"-30 -30 60 60\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.3\">\n    <path d=\"M-22-18h34v24h-18l-10 8v-8h-6z\"/><path d=\"M-6-6h34v24h-6v8l-10-8h-18z\" opacity=\".55\"/>\n    <circle cx=\"-12\" cy=\"-6\" r=\"1.6\" fill=\"currentColor\"/><circle cx=\"-5\" cy=\"-6\" r=\"1.6\" fill=\"currentColor\"/><circle cx=\"2\" cy=\"-6\" r=\"1.6\" fill=\"currentColor\"/>\n  </svg>`;\n  const ERA = { 斗1: '羊皮纸', 斗2: '魂导刻纹', 神界: '神界', 英雄: '神界', 斗3: '全息', 斗4: '星舰' };\n  const SEAL = {\n    武魂殿: { c1: '#F2CE6B', c2: '#2a1838', svg: '<path d=\"M0-13v26M-5-7h10\" stroke-width=\"2\"/><path d=\"M-3-4C-10-8-14-4-15 2c4-2 7-2 9 0M3-4C10-8 14-4 15 2c-4-2-7-2-9 0\" stroke-width=\"1.3\"/>' },\n    史莱克: { c1: '#7CF5C8', c2: '#0c2a22', svg: Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * Math.PI * 2 - Math.PI / 2; return `<circle cx=\"${(Math.cos(a) * 9).toFixed(1)}\" cy=\"${(Math.sin(a) * 9).toFixed(1)}\" r=\"2.2\" fill=\"currentColor\" stroke=\"none\"/>`; }).join('') + '<circle r=\"4\" stroke-width=\"1.4\"/>' },\n    唐门: { c1: '#9FB4FF', c2: '#141a33', svg: '<path d=\"M0-13L3-3 13 0 3 3 0 13-3 3-13 0-3-3Z\" stroke-width=\"1.3\"/><circle r=\"2.2\" fill=\"currentColor\" stroke=\"none\"/>' },\n    天斗皇室: { c1: '#E8C670', c2: '#241c0d', svg: '<path d=\"M-11 8L-13-5-5 1 0-10 5 1 13-5 11 8Z\" stroke-width=\"1.4\"/><path d=\"M-11 11h22\" stroke-width=\"1.4\"/>' },\n    星罗皇室: { c1: '#D8B4E2', c2: '#201228', svg: '<polygon points=\"0,-13 4,-4 13,-4 6,2 9,12 0,6 -9,12 -6,2 -13,-4 -4,-4\" stroke-width=\"1.3\"/>' },\n    传灵塔: { c1: '#6FE8F5', c2: '#0b242c', svg: '<path d=\"M0-13L8-3H-8Z M-10 3H10 M-7 3L-9 11H9L7 3\" stroke-width=\"1.4\"/>' },\n    本体宗: { c1: '#F0A868', c2: '#29170b', svg: '<polygon points=\"0,-13 11,-6 11,6 0,13 -11,6 -11,-6\" stroke-width=\"1.5\"/><circle r=\"4\" stroke-width=\"1.4\"/>' },\n    圣灵教: { c1: '#C98AE8', c2: '#1f0e29', svg: '<path d=\"M6-11A12 12 0 1 0 6 11A9 9 0 1 1 6-11Z\" stroke-width=\"1.4\"/><circle cx=\"-4\" cy=\"0\" r=\"2\" fill=\"currentColor\" stroke=\"none\"/>' },\n    神界: { c1: '#F5DF8E', c2: '#1e1a0c', svg: '<circle r=\"6\" stroke-width=\"1.4\"/><path d=\"M0-14v4M0 10v4M-14 0h4M10 0h4M-10-10l3 3M7 7l3 3M10-10l-3 3M-7 7l-3 3\" stroke-width=\"1.3\"/>' },\n    散修: { c1: '#C8C2B0', c2: '#1d1c19', svg: '<path d=\"M-11 4a5 5 0 0 1 1-10 6 6 0 0 1 11-1 4 4 0 0 1 1 8H-11Z\" stroke-width=\"1.4\"/>' },\n  };\n\n  function chatState() {\n    try {\n      if (BRIDGE && BRIDGE.extra && typeof BRIDGE.extra.chatState === 'function') {\n        const s = BRIDGE.extra.chatState();\n        if (s && typeof s === 'object') return s;\n      }\n    } catch (_) { /* ignore */ }\n    return { msgs: [], packets: [], unread: 0 };\n  }\n\n  function friendSeal(name) {\n    const list = (BRIDGE && BRIDGE.data && BRIDGE.data.friends) || [];\n    const hit = list.find((f) => f && f.姓名 === name);\n    return (hit && hit.封口) || '散修';\n  }\n\n  function overviewHtml(C, G, unread) {\n    const tick = [20, 40, 60, 80];\n    return `<section class=\"jp-sec ch-ov\" data-part=\"ov\">\n      <div class=\"ch-gp\"><span class=\"ch-gp-k\">群</span><b>${U.esc(C.群名)}</b><button type=\"button\" class=\"jp-btn pri ch-open\">打开群聊${unread ? `<i class=\"ch-badge\">${unread}</i>` : ''}</button></div>\n      <div class=\"ch-me\"><span class=\"ch-me-k\">你的群名片</span><b>${U.esc(C.群名片 || '未设名片')}</b><p>${U.esc(C.人设 || '暂未写人设。')}</p></div>\n      <div class=\"ch-pr\"><div class=\"ch-pr-h\"><span>威望</span><b data-k=\"pr\">${C.威望}</b><em>${U.esc(C.威望档)}</em></div>\n        <div class=\"ch-pr-bar\" style=\"--p:${C.威望}%\"><i></i>${tick.map((t) => `<s style=\"left:${t}%\"></s>`).join('')}</div>\n        <p>剧透应验涨威望，落空掉威望；一次最多 ±15。群主机器人：${U.esc((G.口吻 && G.口吻.名字) || '群主机器人')}（${U.esc((G.口吻 && G.口吻.预设) || '自定')}）</p></div>\n    </section>`;\n  }\n\n  function sendableOf(stat) {\n    try {\n      if (BRIDGE && BRIDGE.extra && typeof BRIDGE.extra.sendableItems === 'function') {\n        const r = BRIDGE.extra.sendableItems(stat);\n        if (r && typeof r === 'object') return r;\n      }\n    } catch (_) { /* ignore */ }\n    return { 财物器物: [], 自身本源: [], 功法感悟: [] };\n  }\n\nfunction wjPower(p){\n  const v=Math.round(Number(p)||0);\n  return v>=1e8?(v/1e8).toLocaleString('en-US',{maximumFractionDigits:3})+'亿':v>=1e4?(v/1e4).toLocaleString('en-US',{maximumFractionDigits:2})+'万':v.toLocaleString('en-US')\n}\n  function packetsHtml(packets, msgs, C, stat, lock) {\n    const pend=(stat?.金手指?.待入账||[]).filter(r=>r.状态!=='已入账'&&r.来源==='红包');\n    const list = (Array.isArray(packets)?packets:[]).filter(p=>p&&(!p.已领||pend.some(r=>r.红包凭证?.includes(p.id)||!r.红包凭证?.length&&r.名称===p.名称&&r.品阶===p.品阶&&(!p.出处||p.出处===r.出处))));\n    const sentList = (Array.isArray(msgs) ? msgs : []).filter((m) => m && m.sentPacket).slice(-6).reverse();\n    const items = sendableOf(stat);\n    const tabs = [['财物器物', '财物器物'], ['自身本源', '自身本源'], ['功法感悟', '功法感悟']];\n    const friends = Array.isArray(C.群友) ? C.群友 : [];\n    return `<section class=\"jp-sec\" data-part=\"pk\">\n      <div class=\"ch-pk-hd\"><h5 class=\"jp-st\">红包<em>收群友红包进待入账 · 亦可将自身器物、本源或功法塞包赠群友</em></h5>\n        <button type=\"button\" class=\"jp-btn pri ch-red-btn\" ${lock || !friends.length ? 'disabled' : ''}>发红包</button></div>\n      <div class=\"ch-send\" hidden>\n        <div class=\"ch-send-tabs\" role=\"tablist\">${tabs.map(([k, lb], idx) => `<button type=\"button\" class=\"ch-stab${idx === 0 ? ' on' : ''}\" data-rtab=\"${k}\">${lb} <small>${(items[k] || []).length}</small></button>`).join('')}</div>\n        <div class=\"ch-send-body\">\n          <label class=\"ch-sf\"><span>选择要塞进红包之物</span><select data-rk=\"item\"></select></label>\n          <p class=\"ch-sdesc\" data-rk=\"desc\"></p>\n          <div class=\"ch-srow\">\n            <label class=\"ch-sf ch-sqty\" hidden><span>数量</span><input type=\"number\" min=\"1\" max=\"1\" value=\"1\" data-rk=\"qty\"/></label>\n            <label class=\"ch-sf\"><span>发给谁</span><select data-rk=\"target\">\n              <option value=\"拼手气\">群内拼手气（手快/契合者得）</option>\n              ${friends.map((f) => `<option value=\"${U.esc(f.姓名)}\">专属 · ${U.esc(f.姓名)}（${U.esc(f.世界||'斗罗大陆')}）</option>`).join('')}\n            </select></label>\n          </div>\n          <label class=\"ch-sheavy\" hidden><input type=\"checkbox\" data-rk=\"heavy\"/><span>倾注核心本源（永久折损部分血脉浓度/修为，换取逆天改命奇效与重谢）</span></label>\n          <label class=\"ch-sf\"><span>红包寄语（≤40 字）</span><input type=\"text\" maxlength=\"40\" placeholder=\"一点心意，助道友破局\" data-rk=\"wish\"/></label>\n          <div class=\"ch-sact\">\n            <button type=\"button\" class=\"jp-btn pri ch-send-go\">塞入红包并发出</button>\n            <button type=\"button\" class=\"jp-btn ch-send-cancel\">收起</button>\n          </div>\n        </div>\n      </div>\n      ${list.length ? `<div class=\"ch-pk\">${list.map((p) => {\n        const s = SEAL[p.封] || SEAL[friendSeal(p.群友)] || SEAL.散修;\n        const done = !!p.已领;\n        return `<button type=\"button\" class=\"ch-env${done ? ' open' : ''}\" data-pk-id=\"${U.esc(p.id)}\" style=\"--e1:${s.c1};--e2:${s.c2}\" ${done || lock ? 'disabled' : ''} aria-label=\"${done ? '已领取' : '领取'} ${U.esc(p.群友)} 的红包 · ${U.esc(p.名称)}\">\n          <span class=\"ch-env-body\"><span class=\"ch-env-from\">${U.esc(p.群友)}</span><span class=\"ch-env-msg\">${U.esc(p.名称)}</span></span>\n          <span class=\"ch-env-flap\"></span>\n          <span class=\"ch-env-seal\"><svg viewBox=\"-16 -16 32 32\" fill=\"none\" stroke=\"currentColor\">${s.svg}</svg></span>\n          <span class=\"ch-env-in\" data-tier=\"${U.esc(p.品阶 || '黄')}\"><i>${U.esc(p.品阶 || '黄')}</i><b>${U.esc(p.名称)}</b></span>\n          <span class=\"ch-env-st\">${done ? '已领取' : '领取'}</span>\n        </button>`;\n      }).join('')}</div>` : '<p class=\"jp-none\">群里暂时没人发红包。点右上「发红包」或打开小手机和群友互动吧。</p>'}\n      ${sentList.length ? `<div class=\"ch-sent-list\"><h6>你发出的红包</h6><ul>${sentList.map((m) => {\n        const sp = m.sentPacket;\n        return `<li><b>${U.esc(sp.名称)}${sp.数量 > 1 ? ` ×${sp.数量}` : ''}</b><span>${sp.目标 === '拼手气' ? '拼手气' : `致 ${U.esc(sp.目标)}`} · ${U.esc(sp.子类)}${sp.重本源 ? ' · 重本源' : ''}</span><small>${U.esc(sp.代价说明 || '')}</small></li>`;\n      }).join('')}</ul></div>` : ''}</section>`;\n  }\n\n  function friendsHtml(C) {\n    const list = Array.isArray(C.群友) ? C.群友 : [];\n    return `<section class=\"jp-sec\" data-part=\"fr\"><h5 class=\"jp-st\">群友<em>${list.length}/12 · 满 12 人暂停拉新</em></h5>\n      <div class=\"ch-fr\">${list.map((f) => {\n        const moved = f.世界线 && f.世界线 !== '照原作走。' && f.世界线 !== '照原作走';\n        return `<article class=\"ch-f\" data-era=\"${U.esc(f.部)}\"${moved ? ' data-moved=\"1\"' : ''}>\n          <i class=\"ch-f-tx\" aria-hidden=\"true\"></i>\n          <header><b>${U.esc(f.姓名)}</b><span>${U.esc(f.世界||\"斗罗大陆\")} · ${U.esc((f.世界||\"斗罗大陆\")===\"斗罗大陆\"?f.部:\"战力 \"+wjPower(BRIDGE.data.friends.find(v=>v.姓名===f.姓名)?.战力||f.战力))}</span></header>\n          <p class=\"ch-f-t\">${U.esc(f.时间点)}</p>\n          <p class=\"ch-f-s\">${U.esc(f.处境)}</p>\n          <p class=\"ch-f-w\"><span>${moved ? '世界线已偏移' : '世界线'}</span>${U.esc(f.世界线)}</p>\n        </article>`;\n      }).join('')}</div></section>`;\n  }\n\n  function spoilersHtml(C) {\n    const list = Array.isArray(C.剧透) ? C.剧透 : [];\n    return `<section class=\"jp-sec\" data-part=\"sp\"><h5 class=\"jp-st\">剧透账<em>${list.length}/12</em></h5>\n      ${list.length ? `<ol class=\"ch-sp\">${list.map((s) => `<li data-s=\"${U.esc(s.状态)}\"><b>${U.esc(s.群友)}</b><p>${U.esc(s.内容)}</p><span>${U.esc(s.状态)}</span></li>`).join('')}</ol>` : '<p class=\"jp-none\">还没剧透过。</p>'}</section>`;\n  }\n\n  function say(G, packets) {\n    const C = G.聊天群, c = (G.口吻 && G.口吻.称呼) || '群友们';\n    const n = (packets || []).filter((p) => p && !p.已领).length;\n    return n ? `${c}，群里有 ${n} 个红包还没领。` : `${c}，「${C.群名}」今天也很热闹。`;\n  }\n\n  function page(stat, kit) {\n    const G = U.gfOf(stat);\n    if (!G || !G.聊天群) return U.frag('<div class=\"jp\" data-sys=\"chat\"><p class=\"jp-none\">当前楼层没有跨时代聊天群数据。</p></div>');\n    const C = G.聊天群, lock = U.disabled(kit);\n    const gc = chatState();\n    const unread = Number(gc.unread) || 0;\n    const packets = Array.isArray(gc.packets) ? gc.packets : [];\n    const el = U.frag(`<div class=\"jp jp-in\" data-sys=\"chat\">\n      ${U.head(G, { mark, stats: [{ k: 'n', v: (C.群友 || []).length, u: '/12', label: '群友' }, { k: 'un', v: unread, label: '未读' }] }, kit)}\n      ${U.lockBanner(lock)}\n      ${overviewHtml(C, G, unread)}\n      ${packetsHtml(packets, gc.msgs, C, stat, lock)}\n      ${friendsHtml(C)}\n      ${spoilersHtml(C)}\n      ${U.tasks(G, stat)}\n      ${U.ledger(G)}\n      ${U.caveat('群聊记录存在斗罗小手机的本聊天数据里；领红包、威望、剧透与群友变更写入最新 AI 楼层，重新生成或右滑该层时这些变量变动会一并撤销。')}\n    </div>`);\n    [...el.children].forEach((c, i) => c.style.setProperty('--i', i));\n    U.bindToneEditor(el, G, kit);\n\n    let curRedTab = '财物器物';\n    function syncRedForm() {\n      const box = el.querySelector('.ch-send');\n      if (!box || box.hidden) return;\n      const items = sendableOf(stat);\n      const list = items[curRedTab] || [];\n      box.querySelectorAll('.ch-stab').forEach((b) => b.classList.toggle('on', b.dataset.rtab === curRedTab));\n      const sel = box.querySelector('[data-rk=\"item\"]');\n      if (!sel) return;\n      if (!list.length) {\n        sel.innerHTML = '<option value=\"\">（当前分类暂无可塞入红包的物品）</option>';\n      } else {\n        sel.innerHTML = list.map((it) => `<option value=\"${U.esc(it.key)}\" ${it.已传 ? 'disabled' : ''}>[${U.esc(it.子类)}] ${U.esc(it.名称)}${it.最大数量 > 1 ? `（库存 ${it.最大数量}${U.esc(it.单位 || '')}）` : ''}${it.已传 ? ' · 已传过' : ''}</option>`).join('');\n        const firstAvail = list.find((x) => !x.已传);\n        if (firstAvail) sel.value = firstAvail.key;\n      }\n      syncRedItem();\n    }\n    function syncRedItem() {\n      const box = el.querySelector('.ch-send');\n      if (!box) return;\n      const items = sendableOf(stat);\n      const list = items[curRedTab] || [];\n      const sel = box.querySelector('[data-rk=\"item\"]');\n      const it = list.find((x) => x.key === (sel && sel.value)) || null;\n      const desc = box.querySelector('[data-rk=\"desc\"]');\n      const qtyWrap = box.querySelector('.ch-sqty');\n      const qtyIn = box.querySelector('[data-rk=\"qty\"]');\n      const heavyWrap = box.querySelector('.ch-sheavy');\n      const heavyIn = box.querySelector('[data-rk=\"heavy\"]');\n      const goBtn = box.querySelector('.ch-send-go');\n      if (!it || it.已传) {\n        if (desc) desc.textContent = curRedTab === '财物器物' ? '行囊、钱包、魂导器、魂骨或神器里有东西后即可塞入红包。' : curRedTab === '功法感悟' ? '学会功法、自创魂技、领域或天赋能力后可手抄相赠（每门限传一次）。' : '当前无可凝聚本源。';\n        if (qtyWrap) qtyWrap.hidden = true;\n        if (heavyWrap) heavyWrap.hidden = true;\n        if (goBtn) goBtn.disabled = true;\n        return;\n      }\n      const ruleHint = curRedTab === '财物器物'\n        ? '发出后立即从对应行囊/钱包/装备中扣除。'\n        : curRedTab === '功法感悟'\n          ? '手抄拓印相赠，不损自身原功法，每门限传一回。'\n          : it.key === 'origin:world'\n            ? '发出后直接扣除对应世界本源点数。'\n            : '默认轻度损耗（气血/魂力/精神暂耗三成并挂三日亏空）；勾选「倾注核心本源」将永久折损部分根基换取改命奇效。';\n      if (desc) desc.textContent = `${it.说明} ｜ ${ruleHint}`;\n      if (qtyWrap && qtyIn) {\n        qtyWrap.hidden = !(it.最大数量 > 1);\n        qtyIn.max = String(it.最大数量 || 1);\n        qtyIn.value = '1';\n      }\n      if (heavyWrap && heavyIn) {\n        heavyWrap.hidden = !it.可重本源;\n        heavyIn.checked = false;\n      }\n      if (goBtn) goBtn.disabled = false;\n    }\n    el.addEventListener('change', (e) => {\n      if (e.target.matches('[data-rk=\"item\"]')) syncRedItem();\n    });\n\n    el.addEventListener('click', async (e) => {\n      if (e.target.closest('.ch-open')) {\n        const ok = BRIDGE && typeof BRIDGE.openPhone === 'function' && BRIDGE.openPhone('gfchat');\n        if (!ok) U.toast(el, '请先启用「斗罗小手机」脚本，即可打开跨时代聊天群');\n        return;\n      }\n      if (e.target.closest('.ch-red-btn')) {\n        const box = el.querySelector('.ch-send');\n        if (box) { box.hidden = !box.hidden; if (!box.hidden) syncRedForm(); }\n        return;\n      }\n      if (e.target.closest('.ch-send-cancel')) {\n        const box = el.querySelector('.ch-send');\n        if (box) box.hidden = true;\n        return;\n      }\n      const rtab = e.target.closest('.ch-stab');\n      if (rtab) {\n        curRedTab = rtab.dataset.rtab || '财物器物';\n        syncRedForm();\n        return;\n      }\n      const sendGo = e.target.closest('.ch-send-go');\n      if (sendGo && !sendGo.disabled && !lock) {\n        const box = el.querySelector('.ch-send');\n        const key = (box.querySelector('[data-rk=\"item\"]') || {}).value || '';\n        const qty = Number((box.querySelector('[data-rk=\"qty\"]') || {}).value || 1);\n        const target = (box.querySelector('[data-rk=\"target\"]') || {}).value || '拼手气';\n        const wish = ((box.querySelector('[data-rk=\"wish\"]') || {}).value || '').trim();\n        const heavy = !!((box.querySelector('[data-rk=\"heavy\"]') || {}).checked);\n        if (!key) return;\n        sendGo.disabled = true;\n        sendGo.textContent = '群友拆包中…';\n        const res = await U.act('发红包', { key, 数量: qty, 目标: target, 寄语: wish, 重本源: heavy });\n        if (!res || !res.ok) {\n          sendGo.disabled = false;\n          sendGo.textContent = '塞入红包并发出';\n          U.toast(el, (res && res.why) || '发红包失败');\n          return;\n        }\n        U.toast(el, `红包「${res.发包.名称}」已发出${res.威望变化 ? `，威望 ${res.威望变化 > 0 ? '+' : ''}${res.威望变化}` : ''}${res.新红包 ? `，收到回礼「${res.新红包.名称}」！` : ''}`);\n        return;\n      }\n      const envBtn = e.target.closest('.ch-env');\n      if (!envBtn || envBtn.disabled || lock) return;\n      envBtn.disabled = true;\n      const res = await U.act('领红包', { id: envBtn.dataset.pkId }, { deferRefresh: true });\n      if (!res || !res.ok) {\n        envBtn.disabled = false;\n        U.toast(el, (res && res.why) || '领取失败');\n        return;\n      }\n      envBtn.classList.add('open');\n      const stEl = envBtn.querySelector('.ch-env-st');\n      if (stEl) stEl.textContent = '已领取';\n      if (!U.still(kit)) {\n        const h = el.getBoundingClientRect(), b = envBtn.getBoundingClientRect();\n        U.burst(el, b.left - h.left + b.width / 2, b.top - h.top + 20, [getComputedStyle(envBtn).getPropertyValue('--e1').trim(), '#fff'], kit, 18, 86);\n      }\n      if (res.stat && res.stat.金手指) {\n        G.待入账 = res.stat.金手指.待入账;\n        G.入账记录 = res.stat.金手指.入账记录;\n        if (typeof el._syncSharedG === 'function') el._syncSharedG(G);\n      }\n      setTimeout(() => {\n        if (!el.isConnected) return;\n        U.swap(el, 'ledger', U.ledger(G));\n        U.syncBar();\n      }, U.still(kit) ? 0 : 750);\n      U.toast(el, `领到「${res.奖励.名称}」，已入待入账`);\n      U.typeIn(el.querySelector('.jp-say'), `${(G.口吻 && G.口吻.称呼) || '群友们'}，${res.群友 || '群友'}的红包已收进待入账。`, kit);\n    });\n    setTimeout(() => U.typeIn(el.querySelector('.jp-say'), say(G, packets), kit), 160);\n    return el;\n  }\n\n  function dock(stat, kit) {\n    const G = U.gfOf(stat);\n    if (!G || !G.聊天群) return null;\n    const gc = chatState();\n    const unread = Number(gc.unread) || 0;\n    const pkCount = (Array.isArray(gc.packets) ? gc.packets : []).filter((p) => p && !p.已领).length;\n    const hot = unread > 0 || pkCount > 0;\n    return U.dockMark('chat', iconPath, `${unread || ''}${hot ? '<i class=\"dot\"></i>' : ''}`, hot ? 'hot' : 'dim',\n      `跨时代聊天群 · 未读 ${unread}${pkCount ? ` · ${pkCount} 个红包` : ''}`, kit, INFO.页签);\n  }\n\n  function readReceipt(input){\n    const s=String(input||'').trim().replace(/\\r/g,'');\n    if(!s||/[<>]/u.test(s)||s.length>640)return null;\n    let id='',status='',note='';\n    const lines=s.split('\\n').map(l=>l.trim()).filter(Boolean);\n    if(lines.length===1){\n      const a=s.split(/[|｜]/u).map(x=>x.trim());\n      if(!/^(成功|失败)$/u.test(a[0]))id=a.shift()||'?';\n      status=a.shift();note=a.join('，');\n    }else{\n      for(const l of lines){\n        const m=l.match(/^(任务编号|委托编号|任务号|编号|任务ID|ID|状态|成败|结果|判定|任务结果|经过|简报|详情|说明|实际经过|具体结果|描述|回执|总结|结局)\\s*[：:｜|=]\\s*(.+)$/iu);\n        if(!m)return null;\n        if(/编号|任务号|ID/iu.test(m[1])){if(id)return null;id=m[2].trim()}\n        else if(/状态|成败|结果|判定/u.test(m[1])&&m[1]!=='具体结果'){if(status)return null;status=m[2].trim()}\n        else note+=(note?'，':'')+m[2].trim();\n      }\n    }\n    if(id&&!/^WJ-[0-9A-Z]{6,32}$/iu.test(id)||!note.trim()||/WJ[-－]|(?:委托|任务)?编号\\s*[:：|｜]/iu.test(note)||!/^(成功|失败)$/u.test(status))return null;\n    return {编号:id.toUpperCase(),胜:status==='成功',简报:note.trim().slice(0,100)};\n  }\n\n  const crossResultBlock={\n    render(seg,kit){\n      const r=readReceipt(seg?.inner),s=kit?.env?.stat||kit?.stat||kit?.S;\n      const m=s?.金手指?.聊天群?.跨界;\n      const mismatch=r?.编号&&m?.编号&&m.编号!==r.编号;\n      const title=!seg?.closed?'正在接收回执':!r?'回执待核对':r.胜?'委托成功':'委托失败';\n      const color=r?.胜?'#7cf5c8':'#f2c984';\n      const hint=!r?'请核对任务编号、结果和经过。':mismatch?'编号与当前委托不同':!r.编号?'未附编号，请在小手机核对出发记录。':'请在小手机查看结算状态。';\n      return U.frag(`<section class=\"qt-chat wj-receipt\" style=\"border-left:3px solid ${color};padding:12px 16px;overflow-wrap:anywhere\"><header><b>跨界回执</b><span>${U.esc(r?.编号||'')}</span></header><strong style=\"color:${color}\">${title}</strong><p>${U.esc(r?.简报||String(seg?.inner||'').trim().slice(0,160))}</p><small>${hint}</small></section>`);\n    },\n  };\n\n  // ── 正文块：<群消息> ──\n  const groupMsgBlock = {\n    render(seg, kit) {\n      const st = (kit && ((kit.env && kit.env.stat) || kit.stat || kit.S)) || {};\n      const C = (st.金手指 && st.金手指.聊天群) || { 群友: [], 群名: '跨时代聊天群', 群名片: '' };\n      const lines = String((seg && seg.inner) || '').split('\\n').map(l=>l.trim().replace(/^(?:【摘录】|【新增】|\\[摘录\\]|\\[新增\\]|摘录[｜|]|引用[｜|])/u,'')).filter(Boolean);\n      const friends = Array.isArray(C.群友) ? C.群友 : [];\n      const eraOf = (n) => {\n        const hit = friends.find((f) => f && f.姓名 === n);\n      if (hit) return hit.世界 || '斗罗大陆';\n        const m = ((BRIDGE && BRIDGE.data && BRIDGE.data.friends) || []).find((f) => f && f.姓名 === n);\n      return m?.世界||'';\n      };\n      return U.frag(`<section class=\"qt-chat\">\n        <header><i aria-hidden=\"true\"></i><b>${U.esc(C.群名 || '跨时代聊天群')}</b><span>${lines.length} 条</span></header>\n        ${lines.map((l) => {\n          const [whoRaw, ...rest] = l.split(/[｜|:：]/u);\n          const who = String(whoRaw || '').trim();\n          const said = rest.join('｜').trim();\n          const me = Boolean(C.群名片 && who === C.群名片) || who === '主角群名片';\n          const era = me ? '' : eraOf(who);\n          const pk = /^[\\[【]红包[\\]】]/u.exec(said);\n          const sealObj = SEAL[friendSeal(who)] || SEAL.散修;\n          return `<div class=\"qt-msg${me ? ' me' : ''}\" data-era=\"${U.esc(era)}\">\n            <span class=\"who\">${U.esc(who)}${era ? `<small>${U.esc(era)}</small>` : ''}</span>\n            ${pk\n              ? `<span class=\"pk\" style=\"--e1:${sealObj.c1};--e2:${sealObj.c2}\"><i aria-hidden=\"true\"></i><b>${U.esc(said.replace(/^[\\[【]红包[\\]】]\\s*/u,'').split('｜')[0])}</b><small>红包 · 在小手机核对领取状态</small></span>`\n              : `<span class=\"bb\">${U.esc(said)}</span>`}\n          </div>`;\n        }).join('')}\n      </section>`);\n    },\n  };\n\n  const pageCss = `\n#dl-root .jp[data-sys=\"chat\"]{background:radial-gradient(70% 50% at 0% 0%,rgba(124,245,200,.10),transparent 60%),linear-gradient(180deg,#081816,#040b0a)}\n#dl-root .ch-ov{display:grid;grid-template-columns:1.1fr 1fr;gap:14px 24px}\n#dl-root .ch-gp{grid-column:1/-1;display:flex;align-items:center;gap:12px}\n#dl-root .ch-gp-k{display:grid;place-items:center;width:30px;height:30px;font:900 15px/1 var(--serif);color:#061412;background:#7CF5C8;box-shadow:0 0 14px rgba(124,245,200,.5)}\n#dl-root .ch-gp b{font:900 22px/1.1 var(--serif);letter-spacing:.14em;color:#fff}\n#dl-root .ch-open{margin-left:auto}\n#dl-root .ch-badge{display:inline-grid;place-items:center;min-width:18px;height:18px;margin-left:4px;padding:0 4px;font:700 11px/1 var(--mono);font-style:normal;background:#D8C39A;color:#1a140a}\n#dl-root .ch-me{padding:10px 12px;border:1px solid var(--ln2);background:rgba(124,245,200,.04)}\n#dl-root .ch-me-k{font:600 10px/1 var(--mono);letter-spacing:.24em;color:var(--tx3)}\n#dl-root .ch-me b{display:block;margin-top:4px;font:800 16px/1.3 var(--serif);color:#7CF5C8}\n#dl-root .ch-me p{margin-top:4px;font-size:12.5px;color:var(--tx2)}\n#dl-root .ch-pr-h{display:flex;align-items:baseline;gap:10px}\n#dl-root .ch-pr-h span{font:600 10px/1 var(--mono);letter-spacing:.24em;color:var(--tx3)}\n#dl-root .ch-pr-h b{font:800 30px/1 var(--mono);color:#7CF5C8;text-shadow:0 0 14px rgba(124,245,200,.5)}\n#dl-root .ch-pr-h em{font:700 13px/1 var(--serif);font-style:normal;letter-spacing:.2em;color:#D8C39A}\n#dl-root .ch-pr-bar{position:relative;height:8px;margin:10px 0 8px;background:rgba(255,255,255,.06)}\n#dl-root .ch-pr-bar i{position:absolute;left:0;top:0;bottom:0;width:var(--p);background:linear-gradient(90deg,#2a7a62,#7CF5C8);box-shadow:0 0 10px rgba(124,245,200,.5)}\n#dl-root .ch-pr-bar s{position:absolute;top:-3px;bottom:-3px;width:1px;background:rgba(255,255,255,.25)}\n#dl-root .ch-pr p{font-size:11.5px;color:var(--tx3)}\n#dl-root .ch-fr{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px}\n#dl-root .ch-f{position:relative;isolation:isolate;padding:12px 14px;min-height:150px;border:1px solid rgba(255,255,255,.1);overflow:hidden}\n#dl-root .ch-f-tx{position:absolute;inset:0;z-index:-1}\n#dl-root .ch-f header{display:flex;align-items:baseline;justify-content:space-between;gap:8px}\n#dl-root .ch-f header b{font:900 17px/1.2 var(--serif);letter-spacing:.1em}\n#dl-root .ch-f header span{font:600 10px/1 var(--mono);letter-spacing:.12em}\n#dl-root .ch-f-t{margin-top:2px;font:600 11px/1.4 var(--mono)}\n#dl-root .ch-f-s{margin-top:6px;font-size:12.5px;line-height:1.6}\n#dl-root .ch-f-w{margin-top:8px;padding-top:6px;font-size:12px;line-height:1.55;border-top:1px dashed}\n#dl-root .ch-f-w span{display:block;font:700 10px/1.6 var(--mono);letter-spacing:.2em}\n#dl-root .ch-f[data-era=\"斗1\"]{color:#3b2a14;border-color:#8a6a3a}\n#dl-root .ch-f[data-era=\"斗1\"] .ch-f-tx{background:radial-gradient(120% 80% at 20% 10%,#efe0bd,#d8bf8c 70%,#b89458);box-shadow:inset 0 0 24px rgba(90,60,20,.45)}\n#dl-root .ch-f[data-era=\"斗1\"] header span,#dl-root .ch-f[data-era=\"斗1\"] .ch-f-t{color:#7a5a2a}#dl-root .ch-f[data-era=\"斗1\"] .ch-f-w{border-color:rgba(90,60,20,.35)}\n#dl-root .ch-f[data-era=\"斗2\"]{color:#d8e2ea;border-color:#5a6a78}\n#dl-root .ch-f[data-era=\"斗2\"] .ch-f-tx{background:repeating-linear-gradient(90deg,transparent 0 22px,rgba(150,200,240,.08) 22px 23px),repeating-linear-gradient(0deg,transparent 0 22px,rgba(150,200,240,.06) 22px 23px),linear-gradient(160deg,#3a4652,#1a2028)}\n#dl-root .ch-f[data-era=\"斗2\"] .ch-f-tx::after{content:\"\";position:absolute;right:8px;top:8px;width:46px;height:46px;border:1px solid rgba(150,200,240,.3);border-radius:50%;box-shadow:inset 0 0 0 6px rgba(26,32,40,.9),inset 0 0 0 7px rgba(150,200,240,.25)}\n#dl-root .ch-f[data-era=\"斗2\"] header span,#dl-root .ch-f[data-era=\"斗2\"] .ch-f-t{color:#8fb8d8}#dl-root .ch-f[data-era=\"斗2\"] .ch-f-w{border-color:rgba(150,200,240,.3)}\n#dl-root .ch-f[data-era=\"神界\"],#dl-root .ch-f[data-era=\"英雄\"]{color:#f5ebd0;border-color:rgba(245,223,142,.48)}\n#dl-root .ch-f[data-era=\"神界\"] .ch-f-tx,#dl-root .ch-f[data-era=\"英雄\"] .ch-f-tx{background:radial-gradient(80% 70% at 80% 10%,rgba(245,223,142,.2),transparent 65%),linear-gradient(160deg,#262014,#0e0b06)}\n#dl-root .ch-f[data-era=\"神界\"] header span,#dl-root .ch-f[data-era=\"神界\"] .ch-f-t,#dl-root .ch-f[data-era=\"英雄\"] header span,#dl-root .ch-f[data-era=\"英雄\"] .ch-f-t{color:#F5DF8E}\n#dl-root .ch-f[data-era=\"神界\"] .ch-f-w,#dl-root .ch-f[data-era=\"英雄\"] .ch-f-w{border-color:rgba(245,223,142,.32)}\n#dl-root .ch-f[data-era=\"斗3\"]{color:#dffaff;border-color:rgba(95,227,240,.5)}\n#dl-root .ch-f[data-era=\"斗3\"] .ch-f-tx{background:repeating-linear-gradient(0deg,rgba(95,227,240,.07) 0 1px,transparent 1px 3px),linear-gradient(160deg,rgba(20,70,90,.8),rgba(4,20,28,.95))}\n#dl-root .ch-f[data-era=\"斗3\"] .ch-f-tx::after{content:\"\";position:absolute;left:0;right:0;height:40%;top:-40%;background:linear-gradient(180deg,transparent,rgba(95,227,240,.14),transparent);animation:sxScan 4s linear infinite}\n#dl-root .ch-f[data-era=\"斗3\"] header span,#dl-root .ch-f[data-era=\"斗3\"] .ch-f-t{color:#5FE3F0}#dl-root .ch-f[data-era=\"斗3\"] .ch-f-w{border-color:rgba(95,227,240,.3)}\n#dl-root .ch-f[data-era=\"斗4\"]{color:#e6e9ff;border-color:rgba(140,150,255,.45)}\n#dl-root .ch-f[data-era=\"斗4\"] .ch-f-tx{background:radial-gradient(1px 1px at 20% 30%,#fff,transparent),radial-gradient(1px 1px at 70% 20%,#fff9,transparent),radial-gradient(1px 1px at 50% 80%,#fffa,transparent),linear-gradient(115deg,transparent 60%,rgba(140,150,255,.18) 61%,transparent 62%),linear-gradient(160deg,#141a3a,#05060f)}\n#dl-root .ch-f[data-era=\"斗4\"] header span,#dl-root .ch-f[data-era=\"斗4\"] .ch-f-t{color:#9aa4ff}#dl-root .ch-f[data-era=\"斗4\"] .ch-f-w{border-color:rgba(140,150,255,.3)}\n#dl-root .ch-f[data-moved] .ch-f-w span{color:#FF9A6B}\n#dl-root .ch-f[data-era=\"斗1\"][data-moved] .ch-f-w span{color:#a8401c}\n#dl-root .ch-f[data-moved]::after{content:\"\";position:absolute;left:0;right:0;bottom:0;height:2px;background:repeating-linear-gradient(90deg,#FF9A6B 0 6px,transparent 6px 10px);animation:chShift 1.2s linear infinite}\n@keyframes chShift{to{background-position:10px 0}}\n#dl-root .ch-sp{display:grid;gap:5px;margin:0;padding:0;list-style:none}\n#dl-root .ch-sp li{display:grid;grid-template-columns:70px 1fr auto;gap:12px;align-items:center;padding:7px 10px;background:rgba(255,255,255,.025);border-left:2px solid var(--sc,#888)}\n#dl-root .ch-sp li[data-s=\"待应验\"]{--sc:#FFC15A}#dl-root .ch-sp li[data-s=\"已应验\"]{--sc:#7BE0A6}#dl-root .ch-sp li[data-s=\"落空\"]{--sc:#6f7689}\n#dl-root .ch-sp b{font:700 13px var(--serif);color:#fff}#dl-root .ch-sp p{font-size:12.5px;color:var(--tx2)}\n#dl-root .ch-sp span{padding:2px 7px;font:800 11px/1.4 var(--serif);letter-spacing:.16em;color:var(--sc);border:1.5px solid var(--sc);transform:rotate(-4deg)}\n#dl-root .ch-sp li[data-s=\"落空\"] p{text-decoration:line-through;text-decoration-color:#6f7689}\n#dl-root .ch-pk-hd{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px}\n#dl-root .ch-pk-hd .jp-st{margin-bottom:0}\n#dl-root .ch-red-btn{background:linear-gradient(135deg,#d93b44,#9e1b24)!important;border-color:#f2ce6b!important;color:#fff6dc!important}\n#dl-root .ch-send{margin-bottom:14px;padding:12px 14px;border:1px solid rgba(242,206,107,.42);background:linear-gradient(170deg,rgba(54,14,20,.65),rgba(12,10,14,.92))}\n#dl-root .ch-send-tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}\n#dl-root .ch-stab{padding:5px 11px;font:700 12px/1.2 var(--serif);color:var(--tx2);background:rgba(255,255,255,.04);border:1px solid var(--ln2);cursor:pointer}\n#dl-root .ch-stab small{font:600 10.5px/1 var(--mono);color:var(--tx3)}\n#dl-root .ch-stab.on{color:#220a0d;background:#F2CE6B;border-color:#F2CE6B}\n#dl-root .ch-stab.on small{color:#4a1a1f}\n#dl-root .ch-send-body{display:grid;gap:9px}\n#dl-root .ch-srow{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}\n#dl-root .ch-sf{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--tx2)}\n#dl-root .ch-sf select,#dl-root .ch-sf input{height:34px;padding:0 9px;font:13px/1.3 var(--sans,sans-serif);color:#fff;background:#0a0d12;border:1px solid var(--ln2)}\n#dl-root .ch-sdesc{margin:0;padding:6px 9px;font-size:12px;line-height:1.5;color:#f3dfb6;background:rgba(242,206,107,.07);border-left:2px solid #F2CE6B}\n#dl-root .ch-sheavy{display:flex;align-items:flex-start;gap:7px;padding:6px 9px;font-size:12px;line-height:1.45;color:#ffb4bc;background:rgba(217,59,68,.12);border:1px solid rgba(217,59,68,.4);cursor:pointer}\n#dl-root .ch-sact{display:flex;gap:8px;margin-top:2px}\n#dl-root .ch-sent-list{margin-top:12px;padding-top:10px;border-top:1px dashed var(--ln2)}\n#dl-root .ch-sent-list h6{margin:0 0 6px;font:700 11.5px/1.2 var(--mono);letter-spacing:.16em;color:var(--tx3)}\n#dl-root .ch-sent-list ul{display:grid;gap:5px;margin:0;padding:0;list-style:none}\n#dl-root .ch-sent-list li{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;padding:6px 9px;font-size:12px;background:rgba(217,59,68,.08);border-left:2px solid #F2CE6B}\n#dl-root .ch-sent-list li b{color:#ffe7a8;font-family:var(--serif)}\n#dl-root .ch-sent-list li span{color:var(--tx2);font-size:11.5px}\n#dl-root .ch-sent-list li small{flex:1 1 100%;color:var(--tx3);font-size:11px}\n#dl-root .ch-pk{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}\n#dl-root .ch-env{position:relative;height:178px;padding:0;text-align:left;perspective:600px;overflow:visible}\n#dl-root .ch-env-body{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:flex-end;padding:12px 14px;background:linear-gradient(170deg,var(--e2),#060608);border:1px solid color-mix(in srgb,var(--e1) 55%,transparent);box-shadow:inset 0 0 0 3px #060608,inset 0 0 0 4px color-mix(in srgb,var(--e1) 30%,transparent)}\n#dl-root .ch-env-from{font:900 16px/1.2 var(--serif);color:var(--e1)}\n#dl-root .ch-env-msg{margin-top:5px;font-size:14px;line-height:1.4;color:var(--tx);padding-right:34px;overflow-wrap:anywhere;white-space:normal}#dl-root .ch-env.open .ch-env-msg{display:none}#dl-root .ch-env-in b{overflow-wrap:anywhere;white-space:normal}\n#dl-root .ch-env-flap{position:absolute;left:0;right:0;top:0;height:62px;z-index:2;background:linear-gradient(180deg,color-mix(in srgb,var(--e2) 70%,#000),var(--e2));clip-path:polygon(0 0,100% 0,100% 30%,50% 100%,0 30%);border-top:1px solid var(--e1);transform-origin:50% 0;transition:transform .6s cubic-bezier(.2,.7,.2,1)}\n#dl-root .ch-env-seal{position:absolute;left:50%;top:44px;z-index:3;display:grid;place-items:center;width:38px;height:38px;margin-left:-19px;color:var(--e2);background:radial-gradient(circle at 35% 30%,#fff8,transparent 50%),var(--e1);border-radius:50%;box-shadow:0 0 0 3px color-mix(in srgb,var(--e1) 40%,transparent),0 0 16px var(--e1);transition:transform .5s,opacity .5s}\n#dl-root .ch-env-seal svg{width:26px;height:26px}\n#dl-root .ch-env:not(.open):hover .ch-env-seal{transform:scale(1.08) rotate(-8deg)}\n#dl-root .ch-env-in{position:absolute;left:12px;right:12px;top:14px;z-index:1;display:flex;flex-direction:column;gap:2px;padding:8px 10px;background:#0b0b10;border:1px solid var(--c1);box-shadow:0 0 14px var(--cg);opacity:0;transform:translateY(20px);transition:transform .7s .25s cubic-bezier(.2,.7,.2,1),opacity .4s .25s}\n#dl-root .ch-env-in[data-tier=\"彩\"]{border-color:transparent;border-image:var(--rb) 1}\n#dl-root .ch-env-in i{font:800 10px/1 var(--mono);font-style:normal;color:var(--c1)}\n#dl-root .ch-env-in[data-tier=\"彩\"] i{align-self:flex-start;background:var(--rb-tx);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent}\n#dl-root .ch-env-in b{font:700 13px/1.35 var(--serif);color:#fff}\n#dl-root .ch-env-st{position:absolute;right:10px;bottom:10px;z-index:3;font:700 11px/1 var(--mono);letter-spacing:.2em;color:var(--e1)}\n#dl-root .ch-env.open .ch-env-flap{transform:rotateX(180deg);opacity:.18}\n#dl-root .ch-env.open .ch-env-seal{opacity:0;transform:translateY(-10px) scale(.5)}\n#dl-root .ch-env.open .ch-env-in{opacity:1;transform:none;z-index:3}\n#dl-root .ch-env.open .ch-env-st{color:var(--tx3)}\n/* 正文块 <群消息> */\n.qt-chat{margin:18px auto;max-width:540px;padding:12px 14px 14px;background:linear-gradient(180deg,#0c201d,#061210);border:1px solid rgba(124,245,200,.3);font-family:\"Noto Sans SC\",\"Microsoft YaHei\",sans-serif}\n.qt-chat header{display:flex;align-items:center;gap:8px;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid rgba(124,245,200,.15)}\n.qt-chat header i{width:8px;height:8px;background:#7CF5C8;box-shadow:0 0 8px #7CF5C8;transform:rotate(45deg)}\n.qt-chat header b{font:800 14px/1 \"Noto Serif SC\",\"Songti SC\",serif;letter-spacing:.14em;color:#fff}\n.qt-chat header span{margin-left:auto;font:600 11px/1 Consolas,monospace;color:#6aa894}\n.qt-msg{display:flex;flex-direction:column;align-items:flex-start;margin-top:8px}\n.qt-msg.me{align-items:flex-end}\n.qt-msg .who{margin-bottom:3px;font:600 11.5px/1 sans-serif;color:#8fb8ab}\n.qt-msg .who small{margin-left:6px;font:600 10px Consolas,monospace;color:#5c7d73}\n.qt-msg .bb{max-width:86%;padding:7px 11px;font-size:14px;line-height:1.6;color:#1f1a12;background:#e6dcc6;border:1px solid rgba(0,0,0,.2);word-break:break-word}\n.qt-msg[data-era=\"斗1\"] .bb{background:radial-gradient(120% 100% at 20% 10%,#f2e4c2,#d9c08e);color:#3b2a14}\n.qt-msg[data-era=\"斗2\"] .bb{background:linear-gradient(160deg,#46525e,#232a33);color:#dfe8ef;border-color:#6a7a88}\n.qt-msg[data-era=\"神界\"] .bb,.qt-msg[data-era=\"英雄\"] .bb{background:linear-gradient(160deg,#2a2314,#120e07);color:#f5ebd0;border-color:rgba(245,223,142,.48)}\n.qt-msg[data-era=\"斗3\"] .bb{background:linear-gradient(160deg,rgba(30,90,110,.85),rgba(6,26,34,.95));color:#dffaff;border-color:rgba(95,227,240,.5);box-shadow:0 0 10px rgba(95,227,240,.2)}\n.qt-msg[data-era=\"斗4\"] .bb{background:linear-gradient(160deg,#1b2250,#090b1c);color:#e6e9ff;border-color:rgba(140,150,255,.5)}\n.qt-msg.me .bb{color:#061412;background:#7CF5C8;border-color:transparent}\n.qt-msg .pk{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;align-items:center;min-width:220px;max-width:92%;padding:9px 12px;background:linear-gradient(160deg,var(--e2,#2a1838),#0d0812);border:1px solid var(--e1,#D8C39A);box-shadow:inset 0 0 0 3px #0d0812,inset 0 0 0 4px color-mix(in srgb,var(--e1,#D8C39A) 35%,transparent)}\n.qt-msg .pk i{grid-row:span 2;width:26px;height:26px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff8,transparent 50%),var(--e1,#D8C39A);box-shadow:0 0 10px var(--e1,#D8C39A)}\n.qt-msg .pk b{font:700 13px/1.4 \"Noto Serif SC\",\"Songti SC\",serif;color:#fff}\n.qt-msg .pk small{font:500 10.5px/1.3 Consolas,monospace;color:var(--e1,#D8C39A)}\n@container jp (max-width:560px){\n#dl-root .ch-ov{grid-template-columns:1fr}\n#dl-root .ch-gp b{font-size:18px}\n#dl-root .ch-fr,#dl-root .ch-pk{grid-template-columns:1fr}\n#dl-root .ch-sp li{grid-template-columns:1fr auto;gap:2px 10px}#dl-root .ch-sp p{grid-column:1/-1;grid-row:2}\n}\n#dl-root:is([data-motion=\"reduced\"],[data-motion=\"off\"]) .ch-f-tx::after,#dl-root:is([data-motion=\"reduced\"],[data-motion=\"off\"]) .ch-f[data-moved]::after{animation:none!important}\n@media (prefers-reduced-motion:reduce){#dl-root .ch-f-tx::after,#dl-root .ch-f[data-moved]::after{animation:none!important}}\n`;\n\n  return {\n    css: U.CSS + pageCss,\n    blocks: { 系统: U.systemBlock, 群消息: groupMsgBlock, 跨界结果: crossResultBlock },\n    bar: { tab: INFO.页签, iconPath, when: U.mine, page, dock },\n  };\n}\n\nreturn DLGF_PAGE_跨时代聊天群(GF, INFO, BRIDGE, DLGF_SHARED(GF, INFO, BRIDGE));";
/* 斗罗金手指·<类型>（酒馆助手脚本，模块方式加载）
 * build.py 在本段之前注入：
 *   import registerMvuSchema、GF（本金手指类型名）、共用/规则.js、共用/气运.js（+按需 气运词条库.js）、
 *   共用/金手指.js、共用/金手指数据/口吻预设.js（+按需奖池/名单等）、
 *   金手指/结构.js、金手指/通用.js、金手指/类型/<类型>.js（GF_DEF）、GF_PAGE（主页面代码，字符串）。
 * 六个金手指脚本一直开着，但只有“自己的”聊天才有动作（设计决定 §24、ADR 0008）：
 *   变量：结构一直登记着，只认 金手指.类型 等于本类型的数据，所以开局落笔写进去的那一刻就能接住；
 *         每轮更新结束再把关一次（类型不能改走或删掉，通用任务/待入账/入账记录校验，再交给 GF_DEF.onUpdated）。
 *   写入：前端面板的互动操作统一走本脚本的 act()，直接写最新 AI 楼层的 stat_data.金手指（D4）。
 *         查看历史快照、AI 生成中、已结局时一律拒绝写入。
 *   显示：当前聊天的金手指是本类型时，把块标签和状态栏页签登记到主页面，否则撤掉。
 *   世界书：金手指条目的开关由斗罗剧情窗口与开局统一写，这里不碰世界书。
 */
const NAME = `斗罗金手指·${GF}`;
const W = (() => { try { if (window.parent && window.parent !== window && window.parent.document) return window.parent; } catch (_) { /* 跨域时退回本窗口 */ } return window; })();
const D = W.document;
const GLOBAL = '__DL_GF_' + GF + '__';
const EVENTS = {
  CHAT_CHANGED: 'chat_id_changed', MESSAGE_RECEIVED: 'message_received', MESSAGE_SENT: 'message_sent', MESSAGE_SWIPED: 'message_swiped',
  MESSAGE_EDITED: 'message_edited', MESSAGE_UPDATED: 'message_updated', MESSAGE_DELETED: 'message_deleted',
  GENERATION_STARTED: 'generation_started', GENERATION_ENDED: 'generation_ended', GENERATION_STOPPED: 'generation_stopped',
};
const OPENING_KEY = '斗罗开局';

const stops = [];
function listen(name, fn) {
  if (!name) return;
  try {
    const r = eventOn(name, fn);
    stops.push(typeof r === 'function' ? r : r && typeof r.stop === 'function' ? () => r.stop() : () => {});
  } catch (e) { console.warn(`[${NAME}] 监听 ${name} 失败`, e); }
}
const on = (key, fn) => listen((window.tavern_events || W.tavern_events || {})[key] || EVENTS[key], fn);

// ───────── 变量结构 ─────────
const gfSchema = GF_DEF.schema(z, gfKit(z), typeof GF_TONES !== 'undefined' ? GF_TONES : null);
let liveVars = null;
const rootSchema = gfRootSchema(z, GF, gfSchema, () => (liveVars && liveVars.stat_data) || null);
function registerSchema() {
  try {
    const reg = W.__DL_EXT_SCHEMAS__ || (W.__DL_EXT_SCHEMAS__ = { core: {}, gf: {} });
    if (reg && reg.gf) reg.gf[GF] = gfSchema;
  } catch (_) { /* ignore */ }
  try { window.registerVariableSchema = undefined; } catch (_) {
    try { Object.defineProperty(window, 'registerVariableSchema', { value: undefined, configurable: true, writable: true }); } catch (__) { /* 只影响变量管理器显示 */ }
  }
  listen('mag_variable_initialized', (vars) => { liveVars = vars; });
  listen('mag_command_parsed_for_zod', (vars) => { liveVars = vars; });
  registerMvuSchema(rootSchema);
  listen('mag_variable_initialized', () => { liveVars = null; });
  listen('mag_command_parsed_for_zod', () => { liveVars = null; });
}

function guard(vars, before) {
  const after = vars && vars.stat_data;
  if (!after || typeof after !== 'object') return;
  const beforeStat = before && before.stat_data;
  const r = guardGf(GF, gfSchema, after, beforeStat);
  if (r) {
    after.金手指 = r.value;
    if (r.note) console.warn(`[${NAME}] ${r.note}`);
  }
  if (after.金手指 && after.金手指.类型 === GF) {
    const keep = JSON.parse(JSON.stringify(after.金手指));
    try {
      wjRestoreItems(after,beforeStat);
      gfOnUpdatedCommon(GF, after, beforeStat);
      if (typeof GF_DEF.onUpdated === 'function') GF_DEF.onUpdated(after, beforeStat);
      const r2 = gfSchema.safeParse(after.金手指);
      after.金手指 = r2.success ? r2.data : keep;
    } catch (e) {
      after.金手指 = keep;
      console.error(`[${NAME}] 金手指更新处理出错，变量保持原样`, e);
    }
  }
}

// ───────── 读/写最新 AI 楼层变量（D4） ─────────
const ctx = () => { try { return W.SillyTavern && W.SillyTavern.getContext ? W.SillyTavern.getContext() : null; } catch (_) { return null; } };
const mvu = () => window.Mvu || W.Mvu || null;
function openingRecord() {
  try { const v = getVariables({ type: 'chat' }); const r = v && v[OPENING_KEY]; return r && typeof r === 'object' ? r : null; } catch (_) { return null; }
}
function latestAiFloor() {
  const c = ctx(), list = c && Array.isArray(c.chat) ? c.chat : [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const m = list[i];
    if (!m || m.is_user || m.is_system) continue;
    try {
      const M = mvu();
      const v = M && typeof M.getMvuData === 'function'
        ? M.getMvuData({ type: 'message', message_id: i })
        : getVariables({ type: 'message', message_id: i });
      if (v && v.stat_data && typeof v.stat_data === 'object' && Object.keys(v.stat_data).length) {
        return { floor: i, data: v, stat: v.stat_data };
      }
    } catch (_) { /* 这一层没有变量 */ }
  }
  return null;
}
function latestStat() {
  const hit = latestAiFloor();
  return hit ? hit.stat : null;
}
const active = () => chatGf(openingRecord(), latestStat()) === GF;

function disabledReason(kit) {
  if (kit && kit.floor != null) return '正在查看历史快照，切回最新楼层后再操作';
  try {
    if (W.DLStatusBar && W.DLStatusBar.state && W.DLStatusBar.state.floor != null) return '正在查看历史快照，切回最新楼层后再操作';
  } catch (_) { /* 无状态栏 */ }
  if (D && D.body && D.body.dataset && D.body.dataset.generating === 'true') return 'AI 正在生成，等本轮写完后再操作';
  if (D && D.documentElement && D.documentElement.hasAttribute('data-dlc-ended')) return '此局已终，不再操作';
  return '';
}

async function writeFloor(floor, data) {
  const M = mvu();
  if (M && typeof M.replaceMvuData === 'function') {
    await M.replaceMvuData(data, { type: 'message', message_id: floor });
    return;
  }
  if (typeof replaceVariables === 'function') {
    await replaceVariables(data, { type: 'message', message_id: floor });
    return;
  }
  throw new Error('找不到 Mvu.replaceMvuData 或 replaceVariables');
}

function syncBar() {
  try { if (W.__DL_BAR__ && typeof W.__DL_BAR__.refresh === 'function') W.__DL_BAR__.refresh(0); } catch (_) { /* 状态栏未挂载 */ }
}

/** 后台生成桥（D5）：优先借用斗罗小手机的接口配置，未启用小手机时退回酒馆主模型 generateRaw */
async function backgroundGenerate(messages, opts = {}) {
  try {
    const ph = W.__DL_PHONE__;
    if (ph && typeof ph.generate === 'function') {
      return await ph.generate(messages, opts);
    }
  } catch (e) {
    if (e && e.fromPhoneApi) throw e;
  }
  if (typeof generateRaw === 'function') {
    const out = await generateRaw({
      ordered_prompts: messages,
      should_stream: false,
      ...(opts.max_tokens ? { max_tokens: opts.max_tokens } : {}),
    });
    return { text: String(out || ''), via: 'tavern' };
  }
  throw new Error('当前环境没有可用的后台生成接口（既未启用斗罗小手机，也找不到 generateRaw）');
}

let writing = false;
async function act(action, payload, opts = {}) {
  if (destroyed) return { ok: false, why: '金手指脚本已卸载' };
  if (!active()) return { ok: false, why: '当前聊天未启用此金手指' };
  const why = disabledReason();
  if (why) return { ok: false, why };
  if (writing) return { ok: false, why: '上一次操作还在写入，稍等一下' };
  const hit = latestAiFloor();
  if (!hit || !hit.stat || !hit.stat.金手指 || hit.stat.金手指.类型 !== GF) {
    return { ok: false, why: '最新 AI 楼层里找不到当前金手指变量' };
  }
  const captured=ctx()?.getCurrentChatId?.()||ctx()?.chatId||'', prior=ctx()?.chat?.[hit.floor],sw=prior?.swipe_id,txt=prior?.mes;
  writing = true;
  try {
    const next = JSON.parse(JSON.stringify(hit.data));
    const stat = next.stat_data;
    let res;
    if (action === '改口吻') {
      res = gfApplyTone(stat.金手指, GF, payload);
    } else if (action === '舍弃待入账') {
      res = gfDiscardPending(stat.金手指, payload);
    } else if (action === '删除任务') {
      res = gfDeleteTask(stat.金手指, payload);
    } else if (typeof GF_DEF.act === 'function') {
      res = await GF_DEF.act(action, payload || {}, stat, {
        generate: backgroundGenerate,
        chat: () => { const c = ctx(); return c && Array.isArray(c.chat) ? c.chat : []; },
        record: openingRecord,
        W, D,
      });
    } else {
      res = { ok: false, why: `不支持的操作：${action}` };
    }
    if (!res || !res.ok) return res || { ok: false, why: '操作未生效' };
    if(destroyed||!active()||disabledReason()||(ctx()?.getCurrentChatId?.()||ctx()?.chatId||'')!==captured||ctx()?.chat?.[hit.floor]!==prior||sw!==prior?.swipe_id||txt!==prior?.mes||latestAiFloor()?.floor!==hit.floor||JSON.stringify(latestAiFloor()?.stat)!==JSON.stringify(hit.stat))return {ok:false,why:'存档或楼层已经变化，本次未写入。'};
    const parsed = gfSchema.safeParse(stat.金手指);
    if (!parsed.success) return { ok: false, why: '写入结果未通过结构校验' };
    stat.金手指 = parsed.data;
    await writeFloor(hit.floor, next);
    if((ctx()?.getCurrentChatId?.()||ctx()?.chatId||'')!==captured||ctx()?.chat?.[hit.floor]!==prior)return {ok:false,why:'已切换聊天，请返回原聊天查看。'};
    try{W.__DL_PHONE__?.gfChat?.stat?.(stat)}catch{}
    if (typeof GF_DEF.afterAct === 'function') {
      try { GF_DEF.afterAct(action, res, stat, { W, D, floor: hit.floor }); } catch (e) { console.warn(`[${NAME}] 写入后同步出错`, e); }
    }
    if (!opts.deferRefresh) syncBar();
    return { ...res, ok: true, stat, floor: hit.floor };
  } catch (e) {
    console.error(`[${NAME}] 操作 ${action} 失败`, e);
    return { ok: false, why: `操作失败：${(e && e.message) || e}` };
  } finally {
    writing = false;
  }
}

// ───────── 主页面：块标签、状态栏页签 ─────────
let mounted = null;
function registry(key) {
  const m = W[key];
  if (m && typeof m.get === 'function' && typeof m.set === 'function') return m;
  return (W[key] = new W.Map());
}
const changed = () => { try { W.dispatchEvent(new W.Event('dl-ext-changed')); } catch (_) { /* 主页面已关 */ } };

function makeBridge() {
  return {
    act,
    syncBar,
    disabled: disabledReason,
    tones: typeof GF_TONES !== 'undefined' ? GF_TONES : null,
    data: typeof GF_DEF.pageData === 'function' ? GF_DEF.pageData() : null,
    extra: typeof GF_DEF.bridge === 'function' ? GF_DEF.bridge({ W, D, latestStat, syncBar }) : null,
    openPhone(app, opts) {
      try {
        if (W.__DL_PHONE__ && typeof W.__DL_PHONE__.openApp === 'function') { W.__DL_PHONE__.openApp(app, opts); return true; }
        if (W.DLPhone && typeof W.DLPhone.open === 'function') { W.DLPhone.open(); return true; }
      } catch (e) { console.warn(`[${NAME}] 打开小手机失败`, e); }
      return false;
    },
    hasPhoneApi() { return !!(W.__DL_PHONE__ && typeof W.__DL_PHONE__.generate === 'function'); },
  };
}

function mount() {
  const spec = new W.Function('GF', 'INFO', 'BRIDGE', GF_PAGE)(GF, GF_INFO[GF], makeBridge()) || {};
  const style = D.createElement('style');
  style.id = 'dl-gf-style-' + GF;
  style.textContent = spec.css || '';
  const old = D.getElementById(style.id);
  if (old) old.remove();
  D.head.appendChild(style);
  const blocks = registry('__DL_PROSE_BLOCKS__'), bar = registry('__DL_BAR_EXT__');
  const tags = [];
  for (const [tag, r] of Object.entries(spec.blocks || {})) { blocks.set(tag, r); tags.push([tag, r]); }
  if (spec.bar) bar.set('gf:' + GF, spec.bar);
  mounted = { spec, tags, style };
  changed();
}

function apply(stat, spec) {
  const sp = spec || (mounted && mounted.spec);
  if (sp && typeof sp.apply === 'function') {
    try { sp.apply(stat, D); } catch (e) { console.error(`[${NAME}] 页面状态没更新`, e); }
  }
  if (typeof GF_DEF.onSync === 'function') {
    try { GF_DEF.onSync(stat, { mounted: !!mounted, W, D }); } catch (e) { console.warn(`[${NAME}] 同步钩子出错`, e); }
  }
}

function unmount() {
  if (!mounted) return;
  const { spec, tags, style } = mounted;
  mounted = null;
  apply(null, spec);
  try {
    const blocks = W.__DL_PROSE_BLOCKS__, bar = W.__DL_BAR_EXT__;
    for (const [tag, r] of tags) if (blocks && blocks.get(tag) === r) blocks.delete(tag);
    if (bar && bar.get('gf:' + GF) === spec.bar) bar.delete('gf:' + GF);
    style.remove();
  } catch (_) { /* 主页面已关 */ }
  changed();
}

let timer = 0;
function refresh() {
  W.clearTimeout(timer);
  timer = W.setTimeout(() => {
    if (destroyed) return;
    const want = active();
    if (want && !mounted) mount();
    else if (!want && mounted) unmount();
    const stat = mounted ? latestStat() : null;
    apply(stat);
  }, 120);
}

// ───────── 启动与收尾 ─────────
let destroyed = false;
function destroy() {
  if (destroyed) return;
  destroyed = true;
  W.clearTimeout(timer);
  for (const s of stops.splice(0)) { try { s(); } catch (_) { /* 已注销 */ } }
  if (typeof GF_DEF.onDestroy === 'function') {
    try { GF_DEF.onDestroy({ W, D }); } catch (_) { /* 已清理 */ }
  }
  unmount();
  try { if (W.__DL_EXT_SCHEMAS__ && W.__DL_EXT_SCHEMAS__.gf && W.__DL_EXT_SCHEMAS__.gf[GF] === gfSchema) delete W.__DL_EXT_SCHEMAS__.gf[GF]; } catch (_) { /* ignore */ }
  try { if (W[GLOBAL] && W[GLOBAL].destroy === destroy) delete W[GLOBAL]; } catch (_) { /* 主页面已关 */ }
}
function start() {
  try { if (W[GLOBAL] && typeof W[GLOBAL].destroy === 'function') W[GLOBAL].destroy(); } catch (_) { /* 旧实例已失效 */ }
  W[GLOBAL] = {
    destroy, refresh, act,
    extra: typeof GF_DEF.bridge === 'function' ? GF_DEF.bridge({ W, D, latestStat, syncBar }) : null,
    status: () => ({ 金手指: GF, 当前聊天: chatGf(openingRecord(), latestStat()), 显示中: !!mounted }),
  };
  registerSchema();
  for (const k of Object.keys(EVENTS)) on(k, () => {
    refresh();
    GF_DEF.onEvent(k,W);
    if ((k === 'GENERATION_STARTED' || k === 'GENERATION_STOPPED') && mounted) {
      W.setTimeout(() => {
        try {
          const sb = W.DLStatusBar;
          if (sb && sb.state && sb.state.open && sb.state.page === (GF_INFO[GF] && GF_INFO[GF].页签)) sb.render();
        } catch (_) { /* 无状态栏 */ }
      }, 60);
    }
  });
  Promise.resolve(typeof waitGlobalInitialized === 'function' ? waitGlobalInitialized('Mvu') : null).then(() => {
    const M = window.Mvu || W.Mvu;
    if (destroyed || !M || !M.events) return;
    listen(M.events.VARIABLE_UPDATE_ENDED, (vars, before) => { guard(vars, before); refresh(); });
  }, () => {});
  const onGfChatEvt = () => {
    if (destroyed || !mounted) return;
    const stat = latestStat();
    apply(stat);
    syncBar();
  };
  if (GF === '跨时代聊天群') {
    try { W.addEventListener('dl-gfchat-changed', onGfChatEvt); stops.push(() => W.removeEventListener('dl-gfchat-changed', onGfChatEvt)); } catch (_) { /* ignore */ }
    W.addEventListener('wj-phone-ready',refresh);stops.push(()=>W.removeEventListener('wj-phone-ready',refresh));
  }
  if (typeof GF_DEF.beforeGeneration === 'function') {
    const evGen = (window.tavern_events || W.tavern_events || {}).GENERATION_AFTER_COMMANDS || 'GENERATION_AFTER_COMMANDS';
    listen(evGen, async (type, _opts, dryRun) => {
      if (destroyed || dryRun || type === 'quiet' || type === 'impersonate' || type === 'regenerate' || type === 'swipe' || !active() || writing) return;
      await GF_DEF.beforeGeneration({
        W, D,
        async settleBeforeSend(mutator) {
          if (writing) return;
          const hit = latestAiFloor();
          if (!hit || !hit.stat || !hit.stat.金手指 || hit.stat.金手指.类型 !== GF) return;
          writing = true;
          try {
            const next = JSON.parse(JSON.stringify(hit.data));
            const changedItems = mutator(next.stat_data);
            if (Array.isArray(changedItems) && changedItems.length) {
              const parsed = gfSchema.safeParse(next.stat_data.金手指);
              if (parsed.success) next.stat_data.金手指 = parsed.data;
              await writeFloor(hit.floor, next);
              syncBar();
            }
          } catch (e) { console.warn(`[${NAME}] 发送前入账预处理失败`, e); }
          finally { writing = false; }
        },
      });
    });
  }
  if (typeof GF_DEF.onWorldbookUpdated === 'function') {
    const evWb = (window.tavern_events || W.tavern_events || {}).WORLDINFO_UPDATED || 'worldinfo_updated';
    listen(evWb, () => { if (!destroyed) GF_DEF.onWorldbookUpdated(); });
  }
  refresh();
}
$(() => {
  try {
    start();
    window.addEventListener('pagehide', destroy, { once: true });
  } catch (e) { console.error(`[${NAME}] 启动失败`, e); }
});

// 斗罗远程正文结束
