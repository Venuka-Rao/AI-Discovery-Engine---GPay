import sqlite3
from pathlib import Path

root = Path(__file__).resolve().parents[1]
c = sqlite3.connect(root / "private" / "runs.sqlite")
print("records", c.execute("select count(*) from records").fetchone()[0])
print(
    "funnel",
    dict(
        c.execute(
            "select decision, count(*) from dispositions "
            "where rules_version='historical_v1' group by decision"
        )
    ),
)
print("denied", c.execute("select count(*) from approvals where status='denied'").fetchone()[0])
print("baseline", (root / "private" / "research.sqlite").exists())
c.close()
