# Fallback deadline | 備選請求期限

After a matching no-route response, the alternate request must arrive strictly later and within the inclusive limit below. Use the request time, even if the quote arrives later.

主路徑回報無路徑後才能發出備選請求。以下毫秒上限包含邊界，以請求時間為準。

```json
{"version":"v1","fallbackWindowMs":2000}
```
