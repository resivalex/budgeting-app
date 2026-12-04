import csv
import io
import pycouchdb
import pycouchdb.exceptions

COLUMNS = [
    "datetime",
    "account_from",
    "account_to",
    "category",
    "amount",
    "currency",
    "payee",
    "comment",
    "bucket_from",
    "bucket_to",
]


class CsvExporting:
    def __init__(self, url):
        self.__server = pycouchdb.Server(url)

    def perform(self):
        db = _get_or_create_database(self.__server, "budgeting")
        account_id_to_name = _load_account_id_to_name_map(db)
        bucket_id_to_name = _load_bucket_id_to_name_map(db)
        transactions = [
            doc["doc"] for doc in db.all()
            if doc["doc"].get("kind") == "transaction" and doc["doc"]["_id"].startswith("tx:")  # skip review: drafts
        ]
        return _to_csv(transactions, account_id_to_name, bucket_id_to_name)


def _to_csv(transactions, account_id_to_name, bucket_id_to_name):
    rows = []
    for record in transactions:
        account_from = record.get("account_from", "")
        account_to = record.get("account_to", "")
        bucket_from = record.get("bucket_from", "default")
        bucket_to = record.get("bucket_to", "default")
        rows.append({
            "datetime": record.get("datetime", ""),
            "account_from": account_id_to_name.get(account_from, account_from),
            "account_to": account_id_to_name.get(account_to, account_to),
            "category": record.get("category", ""),
            "amount": record.get("amount", ""),
            "currency": record.get("currency", ""),
            "payee": record.get("counterparty", ""),
            "comment": record.get("comment", ""),
            "bucket_from": bucket_id_to_name.get(bucket_from, bucket_from),
            "bucket_to": bucket_id_to_name.get(bucket_to, bucket_to),
        })

    rows.sort(key=lambda r: r["datetime"], reverse=True)

    stream = io.StringIO()
    writer = csv.DictWriter(stream, fieldnames=COLUMNS, lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return stream.getvalue()


def _load_account_id_to_name_map(db):
    try:
        doc = db.get("cfg:account_properties")
    except pycouchdb.exceptions.NotFound:
        return {}
    accounts = doc.get("value", {}).get("accounts", [])
    return {a["id"]: a["name"] for a in accounts if "id" in a and "name" in a}


def _load_bucket_id_to_name_map(db):
    try:
        doc = db.get("cfg:buckets")
    except pycouchdb.exceptions.NotFound:
        return {}
    buckets = doc.get("value", {}).get("buckets", [])
    return {b["id"]: b["name"] for b in buckets if "id" in b and "name" in b}


def _get_or_create_database(server, db_name):
    if db_name not in server:
        server.create(db_name)
    return server.database(db_name)


def _demo():
    # empty -> header row only
    assert _to_csv([], {}, {}) == ",".join(COLUMNS) + "\n"

    accounts = {"a1": "Cash", "a2": "Card"}
    txs = [
        {"kind": "transaction", "datetime": "2023-01-01T00:00", "account_from": "a1",
         "amount": 10, "counterparty": "Shop"},
        {"kind": "transaction", "datetime": "2023-03-01T00:00", "account_to": "a2",
         "amount": 20},
    ]
    out = _to_csv(txs, accounts, {})
    lines = out.splitlines()
    assert lines[0] == ",".join(COLUMNS)
    # sorted datetime-descending: March row before January row
    assert lines[1].startswith("2023-03-01T00:00,")
    assert lines[2].startswith("2023-01-01T00:00,")
    # id->name resolution + counterparty->payee mapping, unknown bucket falls back to "default"
    assert "Cash" in lines[2] and "Shop" in lines[2] and ",default,default" in lines[2]
    print("ok")


if __name__ == "__main__":
    _demo()
