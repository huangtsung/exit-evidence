# Clock order | 報價次序顛倒

Rule SEQUENCE • fallback chronology

Under this toy protocol, an alternate request is eligible for review only after a matching no-route response and at most 2,000 ms later. A response that happens to arrive late does not fix an early request. Compare the request time with the rejection time. Even a timely quote still needs a separate simulated fill.

主路徑還沒回報失敗，備選報價就已經發出。先等主路徑明確回報找不到路徑，再於 2 秒內重查同量報價。

主路徑在第 6,100 毫秒才失敗，備選請求在第 5,700 毫秒就已發出。早了 400 毫秒，不能事後拿來補成交。
