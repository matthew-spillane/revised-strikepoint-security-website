<!-- strikepoint-v1 %7B%22title%22%3A%22WebRTC%20Network%20Traffic%20and%20Communication%20Architecture%20Analysis%22%2C%22summary%22%3A%22Compare%20a%20packet%20capture%20with%20the%20selected%20WebRTC%20candidate%20pair%20to%20distinguish%20direct%20and%20relayed%20media.%22%2C%22author%22%3A%22Strikepoint%20Labs%22%2C%22type%22%3A%22Digital%20forensics%22%2C%22category%22%3A%22Network%20traffic%22%2C%22tags%22%3A%5B%22WebRTC%22%2C%22Packet%20analysis%22%2C%22Privacy%22%5D%2C%22sections%22%3A%5B%22Investigations%22%2C%22Strikepoint%20Labs%22%5D%2C%22confidence%22%3A%22Unassessed%22%2C%22tlp%22%3A%22TLP%3ACLEAR%22%2C%22featured%22%3Afalse%2C%22example%22%3Atrue%2C%22art%22%3A%22network%22%2C%22iocs%22%3A%5B%5D%2C%22techniques%22%3A%5B%5D%2C%22files%22%3A%5B%5D%2C%22date%22%3A%22%22%2C%22revision%22%3A%22%22%7D -->
## Scope

Use two systems under your control. Record consent, software versions, collection times and the boundaries of the capture. No communication platform was tested for this example.

## Candidate media paths

```network
Peer A -> Peer B
Peer A -> TURN relay -> Peer B
```

## Artifact Review

| Question | Evidence to retain |
| --- | --- |
| Which path was selected? | Selected candidate pair and timestamps |
| Did the path change? | Session event log and packet metadata |
| Who had access to the capture? | Custody and redaction record |

> [!ASSESSMENT] A capture at one endpoint cannot establish how another system stores data.

## References

[IETF RFC 8445 — Interactive Connectivity Establishment](https://www.rfc-editor.org/rfc/rfc8445)
