# Repeated ID | 同一憑證重複出現

Rule DUPLICATE • duplicate ticket

IDs are globally unique in this toy ledger. Build a count across the whole batch before totaling anything. Quarantine every record sharing an ID, even if the first copy looks complete. Compare original issuer revisions and obtain one unambiguous source before rerunning.

同一識別碼出現在多筆資料，不能確定哪筆正確。暫停所有涉及的紀錄，查明來源再決定保留哪筆。

同一張賣單分別寫 25 元和 28 元時，兩筆都要待核。調換顯示順序不應改變結果。
