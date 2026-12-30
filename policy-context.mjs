// SPDX-License-Identifier: Apache-2.0
// Read only unambiguous, explicitly stated request offsets. A timing check
// answers one necessary condition, never whether a sale happened.
export function timingContext(question, chosen, policies) {
  const text = question.normalize('NFKC').toLowerCase().replaceAll('−','-').replace(/\s+/g,' ');
  const versions = new Set();
  // Expand comparisons before counting aliases. Otherwise 新舊版 also matches 舊版.
  if (/\bboth (?:policies|versions)\b|兩版|兩個版本|新舊版|舊新版/.test(text)) {
    versions.add('v1'); versions.add('v2');
  }
  const add = n => versions.add('v'+({一:1,二:2,兩:2,one:1,two:2}[n]??n));
  for (const m of text.matchAll(/(?:\b(?:v(?:ersion)?\.?|policy)|版本|版號|政策) ?[:#]? ?([一二三四五六七八九十百零兩〇]+|\d+(?:\.\d+)*(?:[-_]?[a-z]\w*)?)/gu)) add(m[1]);
  for (const m of text.matchAll(/(?:第 ?)?([一二三四五六七八九十百零〇]+|\d+(?:\.\d+)*) ?版/gu)) add(m[1]);
  for (const m of text.matchAll(/\b(?:version|policy) (one|two|three|four|five|six|seven|eight|nine|ten)\b/g)) add(m[1]);
  if (/\b(?:first|original|old) (?:policy|version)\b|舊版|初版/.test(text)) versions.add('v1');
  if (/\b(?:second|new) (?:policy|version)\b|新版/.test(text)) versions.add('v2');
  const ambiguous=/\b(?:except|excluding|not) (?:the )?(?:v|policy|old|new)|(?:排除|除了|不是|不要用|不適用|非) ?(?:第|v|版本|新版|舊版)/.test(text)
    || /\b(?:third|fourth|fifth|unknown|\d+(?:th|rd)) (?:policy|version)\b|\bv(?!s\b)(?:[a-z]|next|[iv]+|[-_]\d+)\b|\bversion (?:[a-z]|unknown|next|beta)\b|未知版/.test(text);
  if (ambiguous || [...versions].some(x=>!['v1','v2'].includes(x)) || (chosen && !['v1','v2'].includes(chosen))) {
    return {status:'clarify', reason:'unknown-version', versions:[]};
  }
  if (chosen && versions.size && !versions.has(chosen)) {
    return {status:'clarify', reason:'version-conflict', versions:[]};
  }
  const source=versions.size?'question':chosen?'selection':'default';
  if (!versions.size) versions.add(chosen || 'v1');
  const found=[...text.matchAll(/([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(毫秒|秒|milliseconds?\b|ms\b|seconds?\b|secs?\b|s\b)/g)];
  let delayMs=null;
  if(found.length===1) {
    const m=found[0], msUnit=/^(?:毫秒|ms|millisecond)/.test(m[2]);
    const left=text.slice(0,m.index), right=text.slice(m.index+m[0].length);
    // The offset must be relative to the failed route, not a clock time,
    // an arbitrary wait, or the time of the response.
    const anchored=/^ after (?:the |a )?(?:(?:primary|main)(?: route)? (?:was |is )?)?(?:reject(?:ed|ion|s)?|fail(?:ed|ure|s)?|timeout|timed out|no[- ]route)\b/.test(right)
      || /\b(?:reject(?:ed|ion|s)?|fail(?:ed|ure|s)?|timeout|timed out|no[- ]route)\b[^.?!]{0,40}$/.test(left) &&
         (/^ later\b/.test(right) || /\bafter [^.?!]{0,48}$/.test(left))
      || /(?:失敗|拒絕|超時|逾時|無路徑)(?:之?後|[ ,]|等|等待|延遲|隔|了|再|過|才|於)*$/.test(left)
         && (/(?:後|等|隔|延遲|過)[^。?!]{0,16}$/.test(left) || /^ ?(?:後|才|再)/.test(right));
    const uncertain=/\b(?:before|within|earlier|threshold|about|around|roughly|approximately|approx|nearly|almost|between|at most|at least|more than|less than|up to|under|over|not|by)\b|arriv|respond|receiv|response|deadline (?:of|is)|到達|收到|回來|以內|之前|上限|回覆|回應|超過|約|至少|至多|左右|大概|大於|小於|不到|[<>≤≥~≈±]/u.test(text)
      || /[.\d:/+-]$|\d ?(?:[-,–—+或到至/]|or|and|to) ?$|\de$|[+-] $/u.test(left) || /^ ?(?:內|以上|以下|多|半|\+|-|到\d)/.test(right);
    const parts=m[1].replaceAll(',','').split('.');
    const whole=Number(parts[0]);
    const fraction=parts[1]||'';
    const ms=msUnit?whole:whole*1000+(m[1].startsWith('-')?-1:1)*Number(fraction.padEnd(3,'0'));
    if (anchored && !uncertain && fraction.length<=(msUnit?0:3) && Number.isSafeInteger(ms)) delayMs=ms;
  }
  const checks=[...versions].map(version=>{
    const policy=policies[version];
    if (!policy || policy.version!==version || typeof policy.receiptId!=='string' || !policy.receiptId.trim() ||
        !Number.isSafeInteger(policy.fallbackWindowMs) || policy.fallbackWindowMs<=0 || policy.fallbackWindowMs>60_000) throw Error('Missing policy');
    return {version,limitMs:policy.fallbackWindowMs,receiptId:policy.receiptId,
      withinWindow:delayMs===null?null:delayMs>0&&delayMs<=policy.fallbackWindowMs};
  });
  return {status:'timing-only',source,delayMs,versions:[...versions],checks};
}
