// v1.9 날 유형별 축소 채점 (순수 함수). DOM·저장소 접근 금지.
// 버전 정의 dayTypes = { core: [항목id], types: { 유형: { label, all?, extra?, remove?, guide? } } }
// 하루 기록 pre = { 항목id: true } : 프리셋이 넣은 "–" 표시. 사용자가 직접 누른 값에는 없다.
import { clone } from './format.js';

// 앱의 날 유형(순서·기본 이름). dayTypes의 label이 있으면 그 이름을 쓴다.
export const DAYTYPES = [['weekday', '평일'], ['weekend', '주말'], ['family', '가족·행사'], ['trip', '출장·여행']];
// 설정 모드 표의 유형 열 순서
export const SPECIAL_TYPES = ['weekend', 'trip', 'family'];

export const hasDayTypes = (V) => !!(V && V.dayTypes && typeof V.dayTypes === 'object' && V.dayTypes.types && typeof V.dayTypes.types === 'object');
export const isSpecial = (d) => !!(d && d.type && d.type !== 'weekday');
const itemIds = (V) => ((V && V.virtues) || []).flatMap((v) => (v.items || []).map((i) => i.id));
const arr = (x) => (Array.isArray(x) ? x : []);

// 날 유형 이름: 버전 정의의 label → 앱 기본 이름
export function typeLabel(V, type) {
  const t = hasDayTypes(V) && V.dayTypes.types[type];
  const l = t && String(t.label ?? '').trim();
  if (l) return l;
  const f = DAYTYPES.find(([k]) => k === type);
  return f ? f[1] : String(type ?? '');
}

// 그 유형의 채점 대상 항목 id(버전 항목 순서). all이면 전 항목, 아니면 core + extra − remove.
// dayTypes가 없거나 그 유형 정의가 없으면 전 항목. 정의에 있지만 버전에 없는 id는 무시한다.
export function scopeOf(V, type) {
  const ids = itemIds(V);
  if (!hasDayTypes(V)) return ids;
  const t = V.dayTypes.types[type];
  if (!t || t.all) return ids;
  const inc = new Set([...arr(V.dayTypes.core), ...arr(t.extra)]);
  for (const r of arr(t.remove)) inc.delete(r);
  return ids.filter((id) => inc.has(id));
}
// 축소 채점인 날인지(대상이 전 항목이 아님)
export const isReduced = (V, type) => hasDayTypes(V) && scopeOf(V, type).length < itemIds(V).length;

// 그 유형의 항목 가이드 문구(없으면 '')
export function guideOf(V, type, id) {
  const t = hasDayTypes(V) && V.dayTypes.types[type];
  const g = t && t.guide && t.guide[id];
  return g ? String(g).trim() : '';
}

// 하루 기록 d를 고쳐 프리셋을 적용한다(편집 함수 안에서 쓰는 판).
// 1) 지난 프리셋을 걷는다: pre 표시 항목은 m에서 지우고 pre도 지운다.
// 2) 새 유형의 대상 밖 항목 중 m에 값이 없는 것만 m="na", pre=true.
// 3) 사용자가 직접 누른 값(pre 없는 m)은 그대로. type도 함께 바꾼다.
export function presetInto(d, V, type = d.type) {
  d.type = type;
  d.m = d.m && typeof d.m === 'object' ? d.m : {};
  for (const id of Object.keys(d.pre || {})) delete d.m[id];
  delete d.pre;
  if (!isReduced(V, type)) return d;
  const inc = new Set(scopeOf(V, type)), pre = {};
  for (const id of itemIds(V)) if (!inc.has(id) && !d.m[id]) { d.m[id] = 'na'; pre[id] = true; }
  if (Object.keys(pre).length) d.pre = pre;
  return d;
}
// 순수 판: 새 기록을 돌려준다
export const applyPreset = (day, V, type) => presetInto(clone(day || {}), V, type);

// 사용자가 그 항목을 직접 누르면 프리셋 표시를 지운다(그날만 예외로 포함)
export function dropPre(d, id) {
  if (!d.pre || !d.pre[id]) return d;
  delete d.pre[id];
  if (!Object.keys(d.pre).length) delete d.pre;
  return d;
}

// 사용자가 넣은 m(프리셋 "–" 제외)이 있는지: 기록한 날 판정용
export function userMarks(d) {
  const pre = (d && d.pre) || {};
  return Object.keys((d && d.m) || {}).filter((id) => !pre[id]);
}

// 새 날 기록(토·일이면 주말 + 주말 프리셋)
export function blankDayOf(date, V, wd) {
  const d = { date, v: V ? V.id : null, type: (wd === 0 || wd === 6) ? 'weekend' : 'weekday', m: {}, b: {}, bt: {}, p: {}, tAdj: 0, tOverride: null, kcal: null, steps: null, weight: null, drink: null, memo: '', line: '' };
  if (V && d.type !== 'weekday') presetInto(d, V);
  return d;
}

// 설정 모드 [날 유형별 채점 켜기]: 평일 = 전 항목, 나머지 유형은 코어 비어 있음
export function emptyDayTypes() {
  return { core: [], types: { weekday: { label: '평일', all: true }, weekend: { label: '주말' }, trip: { label: '출장·여행' }, family: { label: '가족·행사' } } };
}

// 저장 모양 정리: 버전에 없는 id·빈 목록·빈 가이드는 남겨도 되지만, 겹침(코어인데 extra, 코어 아닌데 remove)은 걷는다
export function tidyDayTypes(V) {
  if (!hasDayTypes(V)) return V;
  const dt = V.dayTypes, core = new Set(arr(dt.core));
  dt.core = [...core];
  for (const [k, t] of Object.entries(dt.types)) {
    if (!t || typeof t !== 'object') { delete dt.types[k]; continue; }
    if (t.all) continue;
    if (t.extra !== undefined) { t.extra = [...new Set(arr(t.extra).filter((id) => !core.has(id)))]; if (!t.extra.length) delete t.extra; }
    if (t.remove !== undefined) { t.remove = [...new Set(arr(t.remove).filter((id) => core.has(id)))]; if (!t.remove.length) delete t.remove; }
    if (t.guide && typeof t.guide === 'object') {
      for (const [id, g] of Object.entries(t.guide)) if (!String(g ?? '').trim()) delete t.guide[id];
      if (!Object.keys(t.guide).length) delete t.guide;
    } else delete t.guide;
  }
  return V;
}
