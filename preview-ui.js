// Saved examples only. Independent of the editable question and its matcher.
;(() => {
  const select = $('previewSelect');
  const result = $('previewResult');
  const reasons = {
    short: t('too short', '太短'),
    stopword: t('stopword', '停用詞'),
    duplicate: t('duplicate', '重複詞')
  };
  const tips = {
    short: t('費用 means “fees”. These two characters were dropped before lookup. Try the quoted version next.',
      '「費用」只有兩個字，搜尋前就被略過了。下一例加上雙引號，看看有什麼不同。'),
    quoted: t('Quotes kept the phrase. It occurs inside longer expressions here, with no whole-phrase match.',
      '雙引號讓「費用」保留下來。這份資料裡它都出現在更長的詞組中，無法獨立命中。'),
    full: t('The complete Chinese heading matches the card for unknown fees.',
      '用完整的中文標題查詢，就能找到費用不完整的規則卡。'),
    filtered: t('After lowercasing and filtering, this has the same search plan as unknown fees.',
      '轉成小寫並略過停用詞和重複詞後，查詢計畫與 unknown fees 相同。'),
    'or-short': t('OR changes the mode to any. Only the quoted phrase survives, and it still has no hits.',
      'OR 改用任一詞符合的模式。只有加引號的詞留下，仍然查無結果。'),
    any: t('OR asks for either phrase. Compare the next example with OR removed.',
      'OR 讓任一片語命中就能找到卡片。切到下一例，看看移除 OR 後有什麼差別。'),
    partial: t('No card contains both phrases. Search fell back to partial and returned the same cards as OR.',
      '沒有卡片同時符合兩個片語。實際查詢改採部分命中，找到的卡片和使用 OR 時相同。')
  };
  const term = item => item.phrase ? '"' + item.text + '"' : item.text;
  const list = items => items.join(' · ') || t('None', '無');
  for (const row of previewData.cases) {
    const option = make('option', row.query);
    option.value = row.id;
    select.append(option);
  }
  function display() {
    const {id, query, preview, search, receipt} = previewData.cases.find(row => row.id === select.value);
    result.replaceChildren(make('strong', query, 'mono'), make('p', tips[id], 'small'));
    function line(label, value) {
      const item = make('div');
      item.append(make('b', label + '  ', 'small'), make('span', value));
      result.append(item);
    }
    line(t('Kept', '保留'), list(preview.terms.map(term)));
    line(t('Dropped', '略過'), list(preview.dropped.map(item => term(item) + ' (' + reasons[item.reason] + ')')));
    line(t('Preview → match', '預覽模式 → 查詢結果'), preview.mode + ' → ' + search.match);
    const names = search.hits.map(hit => t(catalog[hit.card].en, catalog[hit.card].zh));
    line(t('Cards', '命中規則卡') + ' (' + names.length + ')', list(names));
    $('previewRoots').textContent = [
      'commit ' + previewData.source.commit,
      'stateRoot ' + previewData.pin.stateRoot,
      'plan.mode ' + receipt.mode,
      'planRoot ' + receipt.planRoot,
      'resultRoot ' + receipt.resultRoot,
      'authorizationRoot ' + receipt.authorizationRoot
    ].join('\n');
  }
  select.addEventListener('change', display);
  display();
})();
