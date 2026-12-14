<!-- strikepoint-v1 %7B%22title%22%3A%22Cloud%2DBased%20Honeypot%20Deployment%20and%20Threat%20Analysis%22%2C%22summary%22%3A%22How%20to%20isolate%20a%20cloud%20sensor%20and%20check%20for%20duplicate%20log%20entries%20before%20counting%20connections.%22%2C%22author%22%3A%22Strikepoint%20Labs%22%2C%22type%22%3A%22Honeypot%20research%22%2C%22category%22%3A%22Cloud%20security%22%2C%22tags%22%3A%5B%22Honeypots%22%2C%22Telemetry%22%2C%22Cloud%22%5D%2C%22sections%22%3A%5B%22Strikepoint%20Labs%22%2C%22Threat%20Hunting%22%5D%2C%22confidence%22%3A%22Unassessed%22%2C%22tlp%22%3A%22TLP%3ACLEAR%22%2C%22featured%22%3Afalse%2C%22example%22%3Atrue%2C%22art%22%3A%22cloud%22%2C%22iocs%22%3A%5B%5D%2C%22techniques%22%3A%5B%5D%2C%22files%22%3A%5B%5D%2C%22date%22%3A%22%22%2C%22revision%22%3A%22%22%7D -->
## Research Question

Which event fields would let a reviewer distinguish repeated connections from duplicate log delivery? This project outline contains no observed traffic.

## Deployment and Isolation

Document tenancy, network boundaries, outbound restrictions and retention. Use an isolated environment and synthetic credentials.

```network
Isolated sensor -> Log collector -> Review queue
Log collector -> Restricted archive
```

## Telemetry Review

> [!HYPOTHESIS] Repeated event IDs may indicate duplicate delivery. Compare source timestamps with ingestion timestamps before counting events.

```sql
SELECT event_id, COUNT(*) AS copies
FROM lab_events
GROUP BY event_id
HAVING COUNT(*) > 1;
```

## Limitations

This example query assumes a unique source event ID. Without that guarantee, duplicates require additional review. A sensor records only what reaches its own interface.
