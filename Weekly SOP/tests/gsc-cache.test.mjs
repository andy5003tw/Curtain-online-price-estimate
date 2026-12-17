import assert from 'node:assert/strict';
import {test} from 'node:test';
import {sameSettlement,settlement,withSettlement} from '../lib/weekly-cache.mjs';

test('keeps a verified common period while updating assessment of the individual Web and AI dates',()=>{
  const previous={
    source:'api',end:'2026-12-13',webEnd:'2026-12-13',aiEnd:'2026-12-13',lastSunday:'2026-12-13',
    datasets:[{id:'saved'}],analysisNotes:['缺少前期'],
    notes:['一般搜尋：日期證據舊','缺少前期'],
  };
  const probe=settlement({...previous,webEnd:'2026-12-14',notes:['一般搜尋：日期證據新','隨機舊報告內容']});
  assert.equal(sameSettlement(settlement(previous),probe),false);
  assert.equal(sameSettlement(probe,{...probe}),true);
  const updated=withSettlement(previous,probe);
  assert.equal(updated.webEnd,'2026-12-14');
  assert.equal(updated.end,previous.end);
  assert.strictEqual(updated.datasets,previous.datasets);
  assert.strictEqual(updated.analysisNotes,previous.analysisNotes);
  assert.deepEqual(updated.notes,['一般搜尋：日期證據新',
    '一般搜尋可證實已結算至 2026-12-14，生成式 AI 可證實已結算至 2026-12-13。本批採用 2026-12-13（PT）。','缺少前期']);
  assert.strictEqual(withSettlement(previous,{...probe,end:'2026-12-14'}),previous);
  assert.equal(settlement({...previous,end:'2026-12-14'}),null);
});
