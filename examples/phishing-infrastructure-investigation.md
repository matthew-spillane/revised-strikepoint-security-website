<!-- strikepoint-v1 %7B%22title%22%3A%22Phishing%20Infrastructure%20Investigation%22%2C%22summary%22%3A%22What%20email%20headers%2C%20redirects%2C%20and%20DNS%20records%20can%20tell%20us%20about%20a%20suspicious%20link%2C%20and%20where%20the%20evidence%20stops.%22%2C%22author%22%3A%22Strikepoint%20Labs%22%2C%22type%22%3A%22Phishing%20investigation%22%2C%22category%22%3A%22Phishing%22%2C%22tags%22%3A%5B%22Email%20security%22%2C%22DNS%22%2C%22OSINT%22%5D%2C%22sections%22%3A%5B%22Investigations%22%2C%22Threat%20Intelligence%22%5D%2C%22confidence%22%3A%22Unassessed%22%2C%22tlp%22%3A%22TLP%3ACLEAR%22%2C%22featured%22%3Atrue%2C%22example%22%3Atrue%2C%22art%22%3A%22phishing%22%2C%22iocs%22%3A%5B%7B%22type%22%3A%22Domain%22%2C%22value%22%3A%22portal.example.org%22%2C%22confidence%22%3A%22Unassessed%22%2C%22observed%22%3A%222026%2D01%2D04%22%2C%22source%22%3A%22Documentation%20example%22%2C%22notes%22%3A%22Reserved%20domain.%20Do%20not%20block.%22%7D%2C%7B%22type%22%3A%22IPv4%22%2C%22value%22%3A%22192.0.2.10%22%2C%22confidence%22%3A%22Unassessed%22%2C%22observed%22%3A%222026%2D01%2D04%22%2C%22source%22%3A%22Documentation%20example%22%2C%22notes%22%3A%22Synthetic%20address%20only.%22%7D%5D%2C%22techniques%22%3A%5B%7B%22id%22%3A%22T1566.002%22%2C%22name%22%3A%22Spearphishing%20Link%22%2C%22notes%22%3A%22Illustrative%20mapping%20only.%20Confirm%20delivery%20evidence%20before%20applying%20this%20label.%22%7D%5D%2C%22files%22%3A%5B%5D%2C%22date%22%3A%22%22%2C%22revision%22%3A%22%22%7D -->
## Executive Summary

This example uses reserved names and documentation addresses. It describes a reporting method. No message was collected and no infrastructure was identified as malicious.

## Message evidence

Preserve the original message and note who supplied it. Record the visible sender separately from the envelope sender and authentication results.

| Artifact | Record | Important limitation |
| --- | --- | --- |
| Header | Receiving system and time | Sender-provided fields can be inaccurate |
| Link | Original destination | A visible label may differ from the destination |
| DNS record | Source and observation time | Shared hosting can explain overlap |

## Evidence timeline

```timeline
Intake | Preserve the message and redact personal information.
Review | Compare trusted header fields with mail gateway records.
Assessment | Record missing evidence and alternative explanations.
```

## Infrastructure Analysis

> [!HYPOTHESIS] Two messages might use the same landing page. Compare independently recorded destinations before grouping them.

> [!UNVERIFIED] A shared hosting provider alone does not establish a relationship between senders.

## Detection Opportunities

Review mail gateway records for the documented destination, then compare activity against expected business use.

## References

[MITRE ATT&CK — Spearphishing Link](https://attack.mitre.org/techniques/T1566/002/)
